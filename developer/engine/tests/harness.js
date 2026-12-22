// Loads the new engine in Node and gives the tests small helpers. Card text comes from the local card data (never committed):
// developer/tests/behaviour-cards.json (made by build-behaviour.py), or the file named in CARDS.
const fs = require('fs'), path = require('path'), vm = require('vm');
const dir = path.join(__dirname, '..');

function loadEngine() {
  const code = fs.readdirSync(dir).filter(f => /^\d.*\.js$/.test(f)).sort().map(f => fs.readFileSync(path.join(dir, f), 'utf8')).join('\n');
  const ctx = { structuredClone, console };
  vm.createContext(ctx); vm.runInContext(code + '\n;this.ENGINE = ENGINE;', ctx, { filename: 'engine.js' });
  return ctx.ENGINE;
}
const E = loadEngine();

const cardFile = process.env.CARDS || path.join(dir, '..', 'tests', 'behaviour-cards.json');
if (!fs.existsSync(cardFile)) { console.log('Card data is missing: ' + cardFile + '\nRun build-behaviour.py (see developer/tests/README.md), or set CARDS.'); process.exit(1); }
// A name can appear twice: the card and a token printing of it (e.g. Llanowar Elves). The card itself wins.
const RAW = new Map();
for (const c of JSON.parse(fs.readFileSync(cardFile, 'utf8'))) if (!RAW.has(c.name) || (RAW.get(c.name).layout === 'token' && c.layout !== 'token')) RAW.set(c.name, c);
// A double-faced or preparation card is known by its front name too (the lists of played cards name only the front).
for (const c of [...RAW.values()]) if (['transform', 'modal_dfc', 'prepare'].includes(c.layout)) { const n = c.name.split(' // ')[0]; if (!RAW.has(n)) RAW.set(n, c); }
const DEFS = {};
const def = name => { if (!DEFS[name]) { const raw = RAW.get(name); if (!raw) throw new Error('not a real card in the data: ' + name); DEFS[name] = E.cardDef(raw); } return DEFS[name]; };

// A game in a set position. spec: { p0: { hand, battlefield, library, graveyard, life }, p1: {...}, active, step, turn }.
// Permanents put on the battlefield this way have been there since before this turn.
function game(spec = {}) {
  const names = new Set();
  for (const p of ['p0', 'p1', 'p2', 'p3']) for (const z of ['hand', 'battlefield', 'library', 'graveyard', 'exile']) for (const n of ((spec[p] || {})[z] || [])) names.add(n);
  const defs = {}; for (const n of names) defs[n] = def(n);
  const count = spec.players || (spec.p3 ? 4 : spec.p2 ? 3 : 2);
  const g = E.newGame({ players: Array.from({ length: count }, (_, i) => ({ name: 'P' + i, deck: [] })), defs, seed: spec.seed || 7, shuffle: false });
  g.turn.n = spec.turn || 2; g.turn.active = spec.active || 0; g.turn.step = spec.step || 'main'; g.turn.phase = spec.step === 'main' || !spec.step ? 'main1' : null;
  g.turn.stepIndex = E.STEPS.findIndex(s => s[1] === g.turn.step); g.turn.priority = g.turn.active;
  g.players.forEach(p => { p.lastTurnStart = g.turn.n; });
  for (let i = 0; i < count; i++) {
    const ps = spec['p' + i] || {};
    if (ps.life != null) g.players[i].life = ps.life;
    for (const z of ['library', 'hand', 'graveyard', 'exile', 'battlefield']) for (const n of ps[z] || []) {
      const id = E.makeObject(g, { card: n, owner: i, zone: z }); g.obj[id].controlSince = 0; g.obj[id].enteredTurn = 0;
      if (z === 'battlefield' && E.baseChars(g, g.obj[id]).loyalty != null) g.obj[id].counters.loyalty = E.baseChars(g, g.obj[id]).loyalty;   // as if it had entered (306.5b)
      if (z === 'battlefield') for (const a of E.baseChars(g, g.obj[id]).abilities) if (a.kind === 'static' && a.entersWith && a.entersWith.n && typeof a.entersWith.n === 'number') g.obj[id].counters[a.entersWith.kind] = a.entersWith.n;
    }
  }
  return g;
}

// Finds an object by card name (and owner / zone).
const find = (g, name, owner, zone) => { const o = Object.values(g.obj).find(x => (x.card === name || (x.token && x.token.name === name)) && (owner == null || x.owner === owner) && (!zone || x.zone === zone)); if (!o) throw new Error('no ' + name + (zone ? ' in ' + zone : '')); return o.id; };
const ids = (g, zone, owner) => E.zoneList(g, zone, owner).slice();
const names = (g, zone, owner) => E.zoneList(g, zone, owner).map(id => g.obj[id].card || (g.obj[id].token && g.obj[id].token.name));

// A player who answers by a script: answers[type] is a value or a function (g, request) => value. Mana is paid with E.planPayment unless given.
// Priority: pass unless a `priority` function says otherwise.
function player(answers = {}) {
  return (g, q) => {
    const a = answers[q.type];
    if (typeof a === 'function') return a(g, q);
    if (a !== undefined) return a;
    if (q.type === 'pay' || q.type === 'payOptional') { const plan = E.planPayment(g, q.who, q.cost, q.purpose, q.keep); if (q.type === 'payOptional') return { pay: false }; return plan; }
    if (q.type === 'priority') return { act: 'pass' };
    if (q.type === 'mulligan') return false;
    if (q.type === 'yesNo') return true;
    if (q.type === 'orderTriggers') return null;
    if (q.type === 'declareAttackers' || q.type === 'declareBlockers') return [];
    if (q.type === 'chooseCards') return q.from.slice(0, q.min);
    if (q.type === 'chooseReplacement') return q.options[0];
    if (q.type === 'chooseColor') return q.options[0];
    throw new Error('the script has no answer for ' + q.type + ' (player ' + q.who + ')');
  };
}

// Records every request made, for checks on who was asked.
function recorder(deciders, log) { const out = {}; for (const k in deciders) out[k] = (g, q) => { log.push(q); return deciders[k](g, q); }; return out; }

// Casts a card from hand (the first face unless given; alt = an alternative cost such as 'evoke') and lets every player pass until the stack is empty.
function castAndResolve(g, p, name, d, face = 0, alt = null, zone = 'hand') {
  return castId(g, p, find(g, name, p, zone), d, face, alt);
}
function castId(g, p, id, d, face = 0, alt = null) {
  g.turn.priority = p;   // as if the player holds priority now
  const r = E.run(g, E.cast(g, p, id, face, alt), d);
  if (!r.ok) throw new Error('cast refused: ' + r.why);
  E.run(g, E.priority(g), d);
  return r;
}
// Runs the steps of the current turn from index `from` to `to` (E.STEPS), as playTurn does.
function steps(g, from, to, d) {
  for (let k = from; k <= to && !g.over; k++) {
    const [phase, step] = E.STEPS[k];
    g.turn.phase = phase; g.turn.step = step; g.turn.stepIndex = k;
    if ((step === 'declare blockers' || step === 'combat damage') && (!g.combat || !g.combat.attackers.length)) continue;
    E.run(g, E.runStep(g, phase, step, k), d); E.emptyPools(g);
  }
  if (to >= E.STEPS.length - 1) g.combat = null;
}

let pass = 0, fail = 0; const failures = [];
async function T(rule, name, fn) {
  try { await fn(); pass++; console.log('PASS  ' + rule.padEnd(12) + name); }
  catch (e) { fail++; failures.push(rule + ' ' + name); console.log('FAIL  ' + rule.padEnd(12) + name + '\n        -> ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n           ') : e)); }
}
const eq = (a, b, what) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x !== y) throw new Error((what ? what + ': ' : '') + 'expected ' + y + ', got ' + x); };
const ok = (v, what) => { if (!v) throw new Error(what || 'expected true'); };
const done = () => ({ pass, fail, failures });

module.exports = { E, def, game, find, ids, names, player, recorder, castAndResolve, castId, steps, T, eq, ok, done, RAW };
