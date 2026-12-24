// The computer opponent: it answers every request legally, knows only what its player may know, and makes sound plays. Real cards only.
const fs = require('fs'), path = require('path');
const { E, def, RAW, game, find, names, player, T, eq, ok } = require('./harness');

const BASICS = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
const cards = (n, name) => Array(n).fill(name);

// Two-color decks of real cards the engine reads in full: 24 lands and 36 others, picked by a seed.
const NAMES = [...RAW.keys()].filter(n => RAW.get(n).layout !== 'token' && n === RAW.get(n).name && !Object.values(BASICS).includes(n));
const reads = n => { let d; try { d = def(n); } catch (e) { return false; } return d.playable && !d.faces[0].types.includes('land'); };
const colorsOf = n => E.COLORS.filter(k => def(n).faces.some(f => (f.cost || []).some(s => s.includes(k))));
function deck(rnd) {
  const ks = E.COLORS.slice(), a = ks.splice(rnd(5), 1)[0], b = ks.splice(rnd(4), 1)[0], out = [];
  while (out.length < 36) { const n = NAMES[rnd(NAMES.length)]; if (reads(n) && colorsOf(n).every(k => k === a || k === b)) out.push(n); }   // only what is drawn gets translated
  for (let i = 0; i < 24; i++) out.push(BASICS[i % 2 ? a : b]);
  return out;
}
function newGame(seed, players) {
  let s = seed * 7919; const rnd = n => { s = (s * 48271) % 2147483647; return s % n; }, decks = Array.from({ length: players }, () => deck(rnd)), defs = {};
  for (const d of decks) for (const n of d) defs[n] = def(n);
  return E.newGame({ players: decks.map((d, i) => ({ name: 'P' + i, deck: d })), defs, seed });
}
function playOut(g, seats, turns) { E.run(g, E.startGame(g, 0), seats); E.run(g, E.playGame(g, turns), seats); }
const faults = seats => Object.values(seats).flatMap(o => (o.errors || []).map(e => e.message));

// What the opponent does with priority in a set position: the plays it makes until it passes, by card name.
function plays(g, p) {
  const op = E.opponent(p), out = [], other = player();
  E.run(g, E.priority(g), Object.fromEntries(g.players.map(x => [x.id, (g2, q) => { if (x.id !== p) return other(g2, q); const a = op(g2, q); if (q.type === 'priority' && a.act !== 'pass') out.push(a.act + ' ' + g2.obj[a.id].card); return a; }])));
  eq(op.errors.map(e => e.message), []); return out;
}
const attack = (g, p) => { const q = { who: p, type: 'declareAttackers', options: E.permanents(g).filter(o => o.controller === p && E.canAttack(g, o)).map(o => o.id), defenders: E.opponents(g, p).map(x => ({ player: x })) }; g.turn.step = 'declare attackers'; g.turn.phase = 'combat'; g.turn.stepIndex = E.STEPS.findIndex(s => s[1] === 'declare attackers'); return E.opponent(p)(g, q).map(a => g.obj[a.id].card); };
function block(g, p, attackers) {
  g.turn.step = 'declare blockers'; g.turn.phase = 'combat'; g.turn.stepIndex = E.STEPS.findIndex(s => s[1] === 'declare blockers'); g.combat = { attackers: [], blockers: [] };
  const all = attackers.map(id => ({ id, defender: { player: p } })); E.setAttack(g, all, attackers, [{ player: p }]);
  const mine = E.permanents(g).filter(o => o.controller === p && !o.tapped && E.chars(g, o.id).types.includes('creature')).map(o => o.id);
  return E.opponent(p)(g, { who: p, type: 'declareBlockers', attackers, options: mine }).map(b => g.obj[b.id].card + ' > ' + g.obj[b.blocks].card);
}

// part: 'four' = the long game of four players, 'rest' = everything else (run.js runs them side by side)
module.exports = async part => {
  if (part !== 'four') await most(); if (part !== 'rest') await four();
};
async function four() {
  await T('game of four', 'four opponents play one game to its end', () => {
    const g = newGame(9, 4), seats = Object.fromEntries([0, 1, 2, 3].map(i => [i, E.opponent(i)])); playOut(g, seats, 100);
    eq(faults(seats), []); ok(g.over, 'the game didn\'t end by turn ' + g.turn.n);
  });
}
async function most() {
  await T('requests', 'it has an answer for every kind of request the engine can make', () => {
    const dir = path.join(__dirname, '..'), src = f => fs.readFileSync(path.join(dir, f), 'utf8'), files = fs.readdirSync(dir).filter(f => /^\d.*\.js$/.test(f) && !/^90/.test(f));
    const asked = new Set(); for (const f of files) for (const m of src(f).matchAll(/who(?:: [\w.\[\]() ]+)?, type: '(\w+)'/g)) asked.add(m[1]);
    ok(asked.size > 20, 'found only ' + asked.size + ' kinds'); const mine = src('90-opponent.js');
    eq([...asked].filter(t => !mine.includes("case '" + t + "'")), []);
  });

  for (const seed of [1, 2, 3, 4]) await T('game ' + seed, 'two opponents with decks of real cards play a whole game to its end', () => {
    const g = newGame(seed, 2), seats = { 0: E.opponent(0), 1: E.opponent(1) }; playOut(g, seats, 60);
    eq(faults(seats), []); ok(g.over, 'the game didn\'t end by turn ' + g.turn.n);
  });
  await T('400.2', 'it can\'t peek: with other cards in another player\'s hand and in the libraries, it pictures the same game and decides the same', () => {
    const g = newGame(5, 2), a = E.opponent(0), b = E.opponent(0), other = E.opponent(1); let n = 0; const strip = x => JSON.stringify(x);
    const watch = (g2, q) => {
      const s = E.fork(g2), swap = ids => { const hid = ids.filter(id => !s.obj[id].seen.includes(0)), was = hid.map(id => s.obj[id].card); hid.forEach((id, i) => { s.obj[id].card = was[(i + 1) % was.length]; }); };
      swap(s.players[1].zones.hand.concat(s.players[1].zones.library)); swap(s.players[0].zones.library);
      const see = [strip(E.imagine(g2, 0)), strip(E.imagine(s, 0))]; if (see[0] !== see[1]) { let i = 0; while (see[0][i] === see[1][i]) i++; throw new Error('it sees a hidden card: ' + see[0].slice(i - 80, i + 60)); }
      const x = a(g2, q), y = b(s, Object.assign({}, q)); n++; if (strip(x) !== strip(y)) throw new Error('turn ' + g2.turn.n + ' ' + q.type + ': ' + strip(x) + ' or ' + strip(y)); return x;
    };
    playOut(g, { 0: watch, 1: other }, 16); ok(n > 50, 'only ' + n + ' decisions');
  });

  await T('mulligan', 'it keeps a hand with a fair number of lands and sends back one with none, or nothing else', () => {
    const ask = hand => E.opponent(0)(game({ p0: { hand } }), { who: 0, type: 'mulligan', mulligans: 0 });
    eq([ask(cards(7, 'Lightning Bolt')), ask(cards(7, 'Mountain')), ask(cards(3, 'Mountain').concat(cards(4, 'Lightning Bolt')))], [true, true, false]);
  });
  await T('land', 'it plays the land that lets it cast what it holds', () => {
    const g = game({ p0: { hand: ['Forest', 'Island', 'Counterspell'], battlefield: ['Island'], library: cards(9, 'Island') }, p1: { library: cards(9, 'Forest') } });
    eq(plays(g, 0), ['land Island']);
  });
  await T('put back', 'told to put two cards from its hand on its library, it keeps what it needs (Brainstorm)', () => {
    const g = game({ p0: { hand: ['Brainstorm', 'Serra Angel', 'Forest'], battlefield: ['Island', ...cards(7, 'Plains')], library: ['Forest', 'Forest', 'Forest', 'Island'] }, p1: { library: cards(9, 'Forest') } });
    const op = E.opponent(0); E.run(g, E.cast(g, 0, find(g, 'Brainstorm', 0, 'hand')), { any: op }); E.run(g, E.resolveTop(g), { any: op });
    eq(names(g, 'hand', 0).sort(), ['Forest', 'Forest', 'Serra Angel']); eq(names(g, 'library', 0), ['Forest', 'Forest', 'Island']);
  });
  await T('develop', 'it casts a creature it can pay for', () => {
    const g = game({ p0: { hand: ['Grizzly Bears'], battlefield: cards(2, 'Forest'), library: cards(9, 'Forest') }, p1: { library: cards(9, 'Forest') } });
    eq(plays(g, 0), ['cast Grizzly Bears']);
  });
  await T('lethal', 'it burns the player when that wins, whatever else could be hit', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'], library: cards(9, 'Mountain') }, p1: { life: 3, battlefield: ['Serra Angel', 'Llanowar Elves'], library: cards(9, 'Forest') } });
    plays(g, 0); ok(g.over && g.winner === 0, 'the game goes on');
  });
  await T('removal', 'it aims removal at the best creature it can kill, at the end of the other player\'s turn', () => {
    const g = game({ active: 1, step: 'end', p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'], library: cards(9, 'Mountain') }, p1: { battlefield: ['Llanowar Elves', 'Hill Giant', 'Serra Angel'], library: cards(9, 'Forest') } });
    plays(g, 0); eq(names(g, 'battlefield').filter(n => n !== 'Mountain').sort(), ['Llanowar Elves', 'Serra Angel']);
  });
  await T('counter', 'it counters a spell that matters', () => {
    const g = game({ active: 1, p0: { hand: ['Counterspell'], battlefield: cards(2, 'Island'), library: cards(9, 'Island') }, p1: { hand: ['Serra Angel'], battlefield: cards(5, 'Plains'), library: cards(9, 'Plains') } });
    E.run(g, E.cast(g, 1, find(g, 'Serra Angel', 1, 'hand')), { any: player() }); eq(plays(g, 0), ['cast Counterspell']); eq(names(g, 'graveyard', 1), ['Serra Angel']);
  });
  await T('attack', 'it attacks when nothing can block well, and stays home when it would only lose its creature', () => {
    const at = theirs => attack(game({ p0: { battlefield: ['Hill Giant'], library: cards(9, 'Forest') }, p1: { battlefield: theirs, library: cards(9, 'Forest') } }), 0);
    eq([at([]), at(['Serra Angel'])], [['Hill Giant'], []]);
  });
  await T('all in', 'it attacks with everything when that wins the game', () => {
    const g = game({ p0: { life: 1, battlefield: cards(3, 'Grizzly Bears'), library: cards(9, 'Forest') }, p1: { life: 4, battlefield: ['Serra Angel'], library: cards(9, 'Forest') } });
    eq(attack(g, 0), cards(3, 'Grizzly Bears'));
  });
  // Both boards are ones where trying creatures one at a time attacked with nothing.
  await T('wall', 'one good blocker doesn\'t keep the others at home: creatures that do nothing alone attack together', () => {
    const g = game({ p0: { life: 40, battlefield: cards(2, 'Craw Wurm').concat('Hill Giant', 'Grizzly Bears'), library: cards(9, 'Forest') }, p1: { life: 40, battlefield: ['Darksteel Myr', 'Hill Giant', 'Hill Giant'], library: cards(9, 'Forest') } });
    eq(attack(g, 0), ['Craw Wurm', 'Craw Wurm']);
  });
  await T('standstill', 'it waits while waiting is safer, but not for ever: after many turns in which nothing died and no one was hit, it attacks', () => {
    const at = turn => attack(game({ turn, p0: { battlefield: cards(2, 'Centaur Courser').concat('Craw Wurm', 'Hill Giant', 'Hill Giant'), library: cards(9, 'Forest') }, p1: { battlefield: ['Darksteel Myr', 'Giant Spider', 'Hill Giant', 'Wall of Stone'], library: cards(9, 'Forest') } }), 0).length;
    eq([at(2), at(60) > 2], [0, true]);
  });
  await T('big board', 'one check of a board with many permanents and Auras works the board out a fixed number of times, not once for each permanent', () => {
    const count = n => {
      const g = game({ p0: { battlefield: cards(n, 'Grizzly Bears').concat(cards(3, 'Holy Strength')) }, p1: {} }), bear = find(g, 'Grizzly Bears'); for (const o of E.permanents(g)) if (o.card === 'Holy Strength') o.attachedTo = { obj: bear };
      let k = 0; const was = E.steadyChars; E.steadyChars = (g2, make) => was(g2, () => { k++; return make(); }); try { E.run(g, E.stateBasedActions(g), { any: player() }); } finally { E.steadyChars = was; } return k;
    };
    eq(count(60), count(5)); ok(count(60) <= 3, count(60) + ' times');
  });
  await T('block', 'it takes a good block, turns down a bad one, and gives up a creature only to stay alive', () => {
    const at = (life, mine, theirs) => { const g = game({ active: 1, p0: { life, battlefield: mine, library: cards(9, 'Forest') }, p1: { battlefield: [theirs], library: cards(9, 'Forest') } }); return block(g, 0, [find(g, theirs, 1, 'battlefield')]); };
    eq([at(20, ['Hill Giant'], 'Grizzly Bears'), at(20, ['Grizzly Bears'], 'Hill Giant'), at(3, ['Grizzly Bears'], 'Hill Giant')], [['Hill Giant > Grizzly Bears'], [], ['Grizzly Bears > Hill Giant']]);
  });
}

// Decks for other tests
module.exports.deckOf = seed => { let s = seed * 7919 + 1; return deck(n => { s = (s * 48271) % 2147483647; return s % n; }); };
module.exports.defsOf = decks => { const out = {}; for (const d of decks) for (const n of d) out[n] = def(n); return out; };
