// Plays every card the engine reads: cast (or played, with mana for everything), resolved, its abilities used, a turn cycle with an attack, then
// destroyed. It looks for errors inside the engine and for a game that can't be right. What the card should have done is meaning.js's job.
//   node developer/engine/tests/play-all.js            every card, side by side (about 2 minutes)
//   node developer/engine/tests/play-all.js 20         every 20th card
//   node developer/engine/tests/play-all.js "Card"     one card, with its log
const path = require('path'), { spawn } = require('child_process');
const KEYS = ['W', 'U', 'B', 'R', 'G', 'C'];

function sound(E, g, card) {   // what must hold in every game
  const out = [], seen = new Set();
  for (const z of ['battlefield', 'stack', 'exile']) for (const id of g.zones[z]) { if (!g.obj[id] || g.obj[id].zone !== z) out.push('an object in ' + z + ' that isn\'t there'); if (seen.has(id)) out.push('one object in two places'); seen.add(id); }
  for (const p of g.players) { for (const z of ['hand', 'library', 'graveyard']) for (const id of p.zones[z]) { if (!g.obj[id] || g.obj[id].zone !== z || g.obj[id].owner !== p.id) out.push('a card in ' + z + ' that isn\'t there'); if (seen.has(id)) out.push('one object in two places'); seen.add(id); }
    if (!Number.isInteger(p.life)) out.push('a life total of ' + p.life); for (const k of KEYS) if (!(p.pool[k] >= 0)) out.push('mana of ' + p.pool[k]); }
  for (const id in g.obj) if (!seen.has(+id) && g.obj[id].zone !== 'command') out.push('an object in no zone');
  const all = E.allChars(g); for (const o of E.permanents(g)) { const c = all[o.id]; if (c.types.includes('creature') && (!Number.isFinite(c.power) || !Number.isFinite(c.toughness))) out.push(c.name + ' is ' + c.power + '/' + c.toughness); for (const k in o.counters) if (!(o.counters[k] >= 0)) out.push('counters of ' + o.counters[k]); }
  return out;
}

function play(H, name, k) {
  const { E, game, find } = H, c = H.RAW.get(name), out = [], lands = ['Command Tower', 'Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Wastes'];
  const many = []; for (const l of lands.slice(1)) for (let i = 0; i < 6; i++) many.push(l);
  const side = ['Grizzly Bears', 'Hill Giant', 'Serra Angel', 'Glorious Anthem', 'Mox Opal'], lib = Array(12).fill('Forest').concat('Grizzly Bears', 'Shock', 'Opt', 'Plains', 'Island');
  const g = game({ seed: k + 1, turn: 3, p0: { hand: [name, 'Shock', 'Forest', 'Grizzly Bears'], battlefield: many.concat(side), library: lib, graveyard: ['Grizzly Bears', 'Shock', 'Forest'], life: 60 }, p1: { hand: ['Shock', 'Forest', 'Hill Giant'], battlefield: many.concat(side), library: lib, graveyard: ['Hill Giant', 'Opt'], life: 60 } });
  const casting = { done: false }; let asks = 0, uses = 0, mine = null;
  const answer = (g2, q) => {
    if (++asks > 3000) throw new Error('it never ends');
    switch (q.type) {
      case 'priority': { if (q.who !== 0 || uses > 6 || mine == null) return { act: 'pass' }; const a = q.options.find(o => o.act === 'activate' && (g2.obj[o.id] || {}).card === name && !(play.used || new Set()).has(o.idx) && E.affordable(g2, 0, o)); if (!a) return { act: 'pass' }; uses++; play.used.add(a.idx); return a; }
      case 'chooseX': return 2;
      case 'chooseTargets': { const n = Math.max(q.min, Math.min(q.max, 1)); return q.options.slice().sort((a, b) => (b.obj != null) - (a.obj != null)).slice(0, n); }
      case 'declareAttackers': return q.options && mine != null ? E.steady(g2, () => { const o = (q.options || []).find(x => (x.id != null ? x.id : x) === mine); return o != null ? [{ id: mine, defender: { player: 1 - q.who } }] : []; }) : [];
      case 'declareBlockers': return [];
      case 'yesNo': return true;
      case 'payOptional': { const x = E.planPayment(g2, q.who, q.cost, q.purpose, q.keep); return x ? Object.assign({ pay: true }, x) : { pay: false }; }
      case 'pay': { const x = E.quickAnswer(g2, q); if (!x && !casting.done) out.push('can\'t pay ' + q.cost.join(' ') + ' with six of each land'); return x; }
      default: return E.quickAnswer(g2, q);
    }
  };
  const d = { 0: answer, 1: answer }; play.used = new Set();
  const step = (what, fn) => { try { fn(); } catch (e) { if (!e.engine || /never ends/.test(e.message)) out.push(what + ': ' + e.message); else if (process.env.WHY) out.push('(' + what + ' refused: ' + e.message + ')'); } for (const s of sound(E, g, name)) out.push(what + ': ' + s); };
  const land = /land/i.test(c.type_line || '') && !c.mana_cost, id = find(g, name, 0, 'hand');
  let cast = true; g.turn.priority = 0;
  step('casting', () => { const r = E.run(g, land ? E.playLand(g, 0, id) : E.cast(g, 0, id, 0, null), d); if (r && r.ok === false) { cast = false; if (process.env.WHY) out.push('(not cast: ' + r.why + ')'); } });
  if (!cast) step('answering a spell', () => {   // a counterspell and the like: the other player casts a creature, an artifact or an instant first
    for (const first of ['Hill Giant', 'Shock', 'Sol Ring', 'Glorious Anthem']) {
      if (cast || g.over) break; g.cards[first] = H.def(first); const s = E.makeObject(g, { card: first, owner: 1, zone: 'hand' }); g.turn.active = 1; g.turn.step = 'main'; g.turn.phase = 'main1'; g.turn.priority = 1;
      const reply = (g2, q) => { if (q.type === 'priority' && !cast && g2.zones.stack.length) { const a = q.options.find(o => o.act === 'cast' && o.id === id); if (a) { cast = true; return a; } } return answer(g2, q); };
      const r = E.run(g, E.cast(g, 1, s, 0, null), { 0: reply, 1: answer }); if (r.ok) E.run(g, E.priority(g), { 0: reply, 1: answer });
    }
    g.turn.active = 0; g.turn.priority = 0;
  });
  casting.done = true;
  step('resolving', () => E.run(g, E.priority(g), d));
  const it = E.permanents(g).find(o => o.controller === 0 && o.card === name); if (it) { mine = it.id; step('using it', () => E.run(g, E.priority(g), d)); }
  for (const active of [1, 0]) if (!g.over) step('turn', () => { g.turn.n++; g.turn.active = active; g.players[active].lastTurnStart = g.turn.n; g.combat = null; play.used = new Set(); uses = 0; H.steps(g, 0, 11, d); });
  if (!g.over && mine != null && g.obj[mine]) { step('dying', () => { E.run(g, E.move(g, mine, 'graveyard', {}), d); g.turn.step = 'main'; g.turn.priority = 0; E.run(g, E.priority(g), d); }); }
  return { out: [...new Set(out)], cast, log: g.log };
}

async function all(every = 1) {
  const n = Math.max(2, Math.min(8, require('os').cpus().length - 2)), runs = Array.from({ length: n }, (_, i) => new Promise(end => { let o = ''; const c = spawn(process.execPath, [__filename, 'part', i, n, every]); c.stdout.on('data', x => { o += x; }); c.stderr.on('data', x => { o += x; }); c.on('close', () => end(o)); }));
  let played = 0, cast = 0; const bad = []; for (const r of runs) { const o = await r, m = /\n?@(\{.*\})\s*$/.exec(o); if (!m) { bad.push('a part stopped: ' + o.slice(-600)); continue; } const x = JSON.parse(m[1]); played += x.played; cast += x.cast; bad.push(...x.bad); }
  return { played, cast, bad };
}
module.exports = { all };

if (require.main === module) {
  const [a, i, n, every] = process.argv.slice(2);
  if (a === 'part') {
    const H = require('./harness'), names = [...H.RAW].filter(([k, c]) => k === c.name && !/token|emblem/.test(c.layout)).map(x => x[0]).filter((_, x) => x % (n * every) === +i * every);
    let played = 0, cast = 0; const bad = [];
    for (let k = 0; k < names.length; k++) { let d; try { d = H.def(names[k]); } catch (e) { continue; } if (d.playable === false || (d.unread || []).length) continue; played++; let r; try { r = play(H, names[k], k); } catch (e) { bad.push(names[k] + ': ' + e.message); continue; } if (r.cast) cast++; for (const o of r.out) bad.push(names[k] + ': ' + o); }
    console.log('\n@' + JSON.stringify({ played, cast, bad }));
  } else if (a && isNaN(a)) { process.env.WHY = '1'; const H = require('./harness'), r = play(H, a, 1); console.log(r.out.join('\n') || 'fine'); console.log(r.log.slice(-40).map(e => JSON.stringify(e)).join('\n').slice(0, 5000)); }
  else all(+a || 1).then(r => { console.log(r.played + ' cards played, ' + r.cast + ' of them cast or put into play, ' + r.bad.length + ' problems'); if (r.bad.length) { console.log('  ' + r.bad.slice(0, +process.env.MAX || 60).join('\n  ')); process.exitCode = 1; } });
}
