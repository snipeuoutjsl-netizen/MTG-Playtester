// The shared game: one referee, several seats, nothing hidden given away, illegal answers refused, and games that can be saved and gone on with.
const { E, def, RAW, T, eq, ok } = require('./harness');
const { deckOf, defsOf } = require('./opponent.test.js');

const str = x => JSON.stringify(x);
const newTable = (seed, kinds) => { const decks = kinds.map((_, i) => deckOf(seed * 31 + i)); return E.table({ seats: kinds.map((kind, i) => ({ name: 'P' + i, deck: decks[i], kind })), seed }, defsOf(decks)); };
// A light player: plays its lands, casts what it can pay for (each card once a turn), attacks with everything.
function simple(p) {
  let turn = -1, tried = new Set();
  return (g, q) => {
    if (turn !== g.turn.n) { turn = g.turn.n; tried = new Set(); }
    if (q.type === 'declareAttackers') return q.options.map(id => ({ id, defender: q.defenders[0] }));
    if (q.type !== 'priority' || g.zones.stack.length || g.turn.active !== p) return E.quickAnswer(g, q);
    const a = q.options.find(o => o.act === 'land') || q.options.find(o => (o.act === 'cast' || o.act === 'activate') && !tried.has(o.id)); if (a) tried.add(a.id); return a || { act: 'pass' };
  };
}
// Stand-ins for people: they answer through the table only, as text, the way a message would carry it.
function people(t, seats, before, steps = 1e5) {
  const who = Object.fromEntries(seats.map(s => [s, simple(s)])); let n = 0;
  while (t.waitingFor != null && n++ < steps) { const s = t.waitingFor; if (before) before(s, n); if (t.waitingFor !== s) continue; const r = t.answer(s, JSON.parse(str(who[s](t.game(), t.request())))); if (!r.ok && t.request().type !== 'priority') throw new Error(t.request().type + ': ' + r.why); }
  return n;
}
// The same game with the cards a seat can't see swapped around, and those in the libraries in another order.
function disguise(g, seat) {
  const s = E.fork(g);
  for (const pl of s.players) for (const z of ['hand', 'library']) { const hid = pl.zones[z].filter(id => !s.obj[id].seen.includes(seat)), was = hid.map(id => s.obj[id].card); hid.forEach((id, i) => { s.obj[id].card = was[(i + 1) % was.length]; });
    if (z === 'library') { const spots = pl.zones.library.map((id, i) => (hid.includes(id) ? i : -1)).filter(i => i >= 0), ids = spots.map(i => pl.zones.library[i]).reverse(); spots.forEach((at, i) => { pl.zones.library[at] = ids[i]; }); } }
  return s;
}

module.exports = async () => {
  await T('two people', 'they play one game to its end, each answering only their own requests', () => {
    const t = newTable(3, ['person', 'person']);
    const n = people(t, [0, 1], s => { const v = t.view(s), o = t.view(1 - s); if (!v.ask || o.ask || o.waitingFor !== s) throw new Error('the wrong seat was asked'); if (t.answer(1 - s, { act: 'pass' }).ok) throw new Error('a seat answered for the other'); });
    ok(t.over && n > 50, 'not over after ' + n + ' answers'); eq(t.answer(0, { act: 'pass' }).ok, false);
  });

  await T('400.2', 'what a seat is sent never depends on a hidden card: not its name, its number or its place in a library', () => {
    const t = newTable(4, ['person', 'person']); let n = 0;
    people(t, [0, 1], (s, k) => {
      if (k % 5) return; for (const seat of [0, 1]) { const a = str(E.tableView(t.game(), seat)), b = str(E.tableView(disguise(t.game(), seat), seat)); n++; if (a !== b) { let i = 0; while (a[i] === b[i]) i++; throw new Error('seat ' + seat + ' could tell: ' + a.slice(Math.max(0, i - 90), i + 60)); } }
      for (const seat of [0, 1]) for (const e of E.tableView(t.game(), seat).log) if (e.type === 'move' && ((e.from === 'library' && e.oldId != null) || (e.owner !== seat && ['library', 'hand'].includes(e.from) && ['library', 'hand'].includes(e.to) && e.card != null))) throw new Error('the history gives a card away: ' + str(e));
      const v = t.view(s); for (const id of v.ask.from || []) if (!E.canSee(t.game(), s, id)) throw new Error('asked about a card it can\'t see: ' + v.ask.why);
      if (v.ask.at) throw new Error('the request carries the engine\'s own notes');
    }, 400);
    ok(n > 60, 'only ' + n + ' views');
  });

  await T('illegal answers', 'each one is refused, says why, and leaves the game exactly as it was', () => {
    const t = newTable(6, ['person', 'person']); let refused = 0, n = 0; const junk = [{ act: 'cast', id: 99999 }, { act: 'land', id: 1 }, { act: 'fly' }, 'hello', 7, [{ id: 99999, blocks: 99998 }], [{ id: 99999, defender: { player: 0 } }], [1, 1, 1], { __proto__: 1, x: { y: 1e99 } }, [[[[[[[[[1]]]]]]]]]];
    people(t, [0, 1], s => { if (n++ % 4 || refused > 45) return; const type = t.request().type, bad = junk[(n >> 2) % junk.length], half = t.save().answers.length, was = str(t.game()), r = t.answer(s, bad);
      if (r.ok) { if (type === 'priority') throw new Error('took ' + str(bad)); return; } refused++; if (!r.why) throw new Error('no reason given');
      if (t.save().answers.length === half && str(t.game()) !== was) throw new Error(type + ' was changed by ' + str(bad)); }, 260);
    ok(refused > 25, 'only ' + refused + ' were tried');
  });

  await T('601.2', 'a spell begun and not finished is taken back, and the player may do something else', () => {
    const deck = Array(20).fill('Mountain').concat(Array(20).fill('Lightning Bolt')), t = E.table({ seats: [{ name: 'A', deck }, { name: 'B', deck }], seed: 5 }, defsOf([deck]));
    while (!(t.waitingFor === 0 && t.request().type === 'priority' && t.request().options.some(o => o.act === 'cast'))) { const q = t.request(), land = q.type === 'priority' && q.options.find(o => o.act === 'land'); t.answer(q.who, land || E.quickAnswer(t.game(), q)); }
    const was = str(t.game()), cast = t.request().options.find(o => o.act === 'cast'), length = t.save().answers.length;
    t.answer(0, cast); eq(t.request().type, 'chooseTargets'); t.answer(0, [{ player: 1 }]); eq(t.request().type, 'pay'); const r = t.answer(0, null);
    eq([r.ok, t.request().type, t.save().answers.length, str(t.game()) === was], [false, 'priority', length, true]); eq(t.answer(0, { act: 'pass' }).ok, true);
  });

  await T('save', 'a saved game goes on from the very same place, and ends the same way', () => {
    const t = newTable(8, ['person', 'computer']); people(t, [0], null, 60); const saved = JSON.parse(str(t.save())), again = E.resumeTable(saved, defsOf(saved.setup.seats.map(x => x.deck)));
    eq(str(again.game()) === str(t.game()), true, 'the game'); eq(str(again.view(0)) === str(t.view(0)), true, 'the view');
    people(again, [0]); ok(again.over, 'the game didn\'t end');
    const broken = JSON.parse(str(saved)); broken.answers[10][1] = 'chooseColor'; let why = ''; try { E.resumeTable(broken, defsOf(saved.setup.seats.map(x => x.deck))); } catch (e) { why = e.message; } ok(/another version/.test(why), why);
  });

  await T('104.3a', 'a player may concede at any moment: the other wins, and in a game of four the rest play on', () => {
    const t = newTable(3, ['person', 'person']); people(t, [0, 1], null, 30); eq(t.concede(1).ok, true); eq([t.over, t.winner, t.concede(0).ok], [true, 0, false]);
    const f = newTable(12, ['person', 'person', 'person', 'person']); people(f, [0, 1, 2, 3], null, 60); const p = f.waitingFor; eq(f.concede(p).ok, true); ok(!f.over && f.waitingFor !== p && f.game().players[p].lost, 'seat ' + p + ' is still in');
    let n = 0; const saved = f.save(); people(f, [0, 1, 2, 3], s => { n++; if (s === p) throw new Error('someone who left was asked'); }, 80); ok(n > 40);
    eq(E.resumeTable(saved, defsOf(saved.setup.seats.map(x => x.deck))).game().players[p].lost, true);
  });

  await T('No guessing', 'a deck with a card the engine can\'t read in full is turned away by name', () => {
    const odd = [...RAW.keys()].find(n => RAW.get(n).layout === 'normal' && !def(n).playable), deck = ['Forest', odd]; let why = ''; try { E.table({ seats: [{ name: 'A', deck }, { name: 'B', deck }] }, defsOf([deck])); } catch (e) { why = e.message; } ok(why.includes(deck[1]), why);
  });
};
module.exports.simple = simple; module.exports.newTable = newTable; module.exports.people = people; module.exports.disguise = disguise;
