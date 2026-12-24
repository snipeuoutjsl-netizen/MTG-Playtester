// What the screen shows and asks, for whole games: a stand-in person who sees only E.screen, against the computer.
const { E, def, T, eq, ok } = require('./harness'), { deckOf, defsOf } = require('./opponent.test.js'), { commanderDeck, defsFor } = require('./commander.test.js');
const str = JSON.stringify;
// Answers from the screen alone, the way a person clicks: legal choices only, no look at the game.
function clicker(seed) {
  let s = seed; const r = n => (s = s * 48271 % 2147483647) % n, some = (l, n) => { const a = l.slice(), o = []; while (o.length < n && a.length) o.push(a.splice(r(a.length), 1)[0]); return o; }; let turn = 0, used = {};
  return c => {
    const q = c.ask; if (c.turn.n !== turn) { turn = c.turn.n; used = {}; }
    switch (q.type) {
      case 'priority': { const a = q.actions.filter(x => x.ok && !x.mana && !((used[str(x.do)] || 0) > 1)); const x = a.find(y => y.do.act === 'land') || (a.length && a[r(a.length)]); if (!x) return { act: 'pass' }; used[str(x.do)] = (used[str(x.do)] || 0) + 1; return x.do; }
      case 'mulligan': return false; case 'yesNo': return !r(2); case 'chooseTargets': return some(q.options, Math.max(q.min, r(q.max + 1))); case 'chooseNewTargets': return q.current;
      case 'chooseCards': return some(q.from, Math.max(q.min, Math.min(q.max, r(q.from.length + 1)))); case 'chooseModes': return some(q.modes.filter(m => m.ok).map(m => m.i), q.count);
      case 'chooseX': return r((q.most || 0) + 1); case 'chooseNumber': return q.min; case 'chooseCost': return q.choices.find(x => x.ok).i; case 'chooseReplacement': return q.choices[0].i; case 'chooseColor': case 'chooseOption': return q.options[r(q.options.length)];
      case 'declareAttackers': return q.options.filter(() => r(2)).map(id => ({ id, defender: q.places[r(q.places.length)].ref })); case 'declareBlockers': return [];
      case 'chooseDefender': return q.options[0]; case 'orderTriggers': return q.names.map((_, i) => i); case 'assignCombatDamage': return q.start; case 'divide': return q.among.map((ref, i) => ({ ref, n: i ? 1 : q.n - q.among.length + 1 })); case 'payOptional': return { pay: false };
      case 'chooseName': return 'Forest'; default: throw new Error('no way to answer ' + q.type);
    }
  };
}
function run(setup, defs, seed, ms, each) {
  const solo = E.solo(setup, defs), who = clicker(seed), t0 = Date.now(), n = { asks: 0, no: 0, lines: 0, types: {} }; let tries = 0;
  while (Date.now() - t0 < ms) {
    const r = solo.step(); if (r === 'over') break; if (r === 'more') continue;
    const c = solo.screen(); n.asks++; n.types[c.ask.type] = 1; n.lines += c.log.length; if (each) each(c, solo); let a = who(c); if (tries > 3 && c.ask.type === 'priority') a = { act: 'pass' };
    if (solo.answer(a).ok) tries = 0; else { n.no++; if (++tries > 40) throw new Error('stuck at ' + c.ask.type + ' ' + str(c.ask).slice(0, 300)); }
  }
  n.over = solo.over; n.solo = solo; return n;
}
module.exports = async () => {
  await T('words', 'every ability button says what the card says, and modes keep their words', () => {
    const line = (n, k) => def(n).faces[0].abilities.filter(a => a.kind === k).map(a => a.said); eq(line('Llanowar Elves', 'activated'), ['{T}: Add {G}.']); ok(line('Serra Angel', 'keyword').every(Boolean));
    const m = def('Cryptic Command').faces[0].abilities[0].effect[0].say; eq([m.length, /^Counter target spell/.test(m[0])], [4, true]);
  });
  await T('whole games', 'a person who only sees the screen can answer everything it asks; every card shown has a name, and hidden ones have none', () => {
    const types = {}; let asks = 0, no = 0, over = 0;
    for (let i = 1; i <= 6; i++) {
      const decks = [deckOf(i * 17), deckOf(i * 17 + 1)], n = run({ seats: decks.map((deck, k) => ({ name: 'P' + k, deck, kind: k ? 'computer' : 'person' })), seed: i }, defsOf(decks), i, 6000, (c, solo) => {
        const g = solo.table.game(); JSON.stringify(c);
        for (const id in c.cards) { const x = c.cards[id], o = g.obj[id]; if (!o) continue; if (o.zone === 'hand' && o.owner !== 0 && !o.seen.includes(0) && !x.hidden) throw new Error('a hidden card is shown'); if (!x.hidden && !x.name) throw new Error('a card without a name'); }
        if (!c.ask.title && c.ask.type !== 'priority') throw new Error('no question for ' + c.ask.type); if (/undefined|\[object/.test(str(c.ask) + str(c.log))) throw new Error('bad words: ' + (/.{40}(undefined|\[object).{20}/.exec(str(c.ask) + str(c.log)) || [])[0]);
        for (const p of c.players) for (const id of p.battlefield) if (c.cards[id].power != null && c.cards[id].ptText !== E.view(g, id).ptText) throw new Error('the wrong size is shown');
      }); asks += n.asks; no += n.no; over += n.over ? 1 : 0; Object.assign(types, n.types);
    }
    ok(over >= 4, over + ' of 6 games ended'); ok(asks > 150, asks + ' questions'); ok(no < asks / 4, no + ' of ' + asks + ' refused'); ok(Object.keys(types).length >= 5, str(types));
  });
  await T('auto pass', 'the person is asked only when there is something to do, and never misses the first main phase or a block', () => {
    const decks = [deckOf(5), deckOf(6)], seen = {}; const n = run({ seats: decks.map((deck, k) => ({ name: 'P' + k, deck, kind: k ? 'computer' : 'person' })), seed: 3 }, defsOf(decks), 3, 6000, c => {
      if (c.ask.type !== 'priority') return; if (c.turn.active === 0 && c.turn.phase === 'main1') seen[c.turn.n] = 1; else if (!c.ask.actions.some(a => a.ok && !a.mana)) throw new Error('asked with nothing to do in ' + c.turn.step);
    }); const turns = n.solo.table.game().log.filter(e => e.type === 'turn' && e.player === 0).map(e => e.turn); ok(turns.slice(0, -1).every(t => seen[t]), 'a main phase was skipped');
  });
  await T('save', 'a game against the computer goes on from a save at the same question', () => {
    const decks = [deckOf(8), deckOf(9)], defs = defsOf(decks), solo = E.solo({ seats: decks.map((deck, k) => ({ name: 'P' + k, deck, kind: k ? 'computer' : 'person' })), seed: 4 }, defs), who = clicker(2);
    for (let i = 0; i < 12;) { const r = solo.step(); if (r === 'over') break; if (r === 'ask') { solo.answer(who(solo.screen())); i++; } } while (solo.step() === 'more'); const a = solo.screen(), b = E.solo(null, defs, JSON.parse(str(solo.save()))); eq(b.step(), solo.over ? 'over' : 'ask'); const c = b.screen(); for (const x of [a, c]) { delete x.log; delete x.moved; delete x.undone; } ok(str(a) === str(c), 'the screens differ');
  });
  await T('commander', 'four players: command zone, tax and damage are on the screen', () => {
    const d = [1, 2, 3, 4].map(i => commanderDeck(i + 40)); let shown = 0; run({ format: 'commander', seats: d.map((x, k) => Object.assign({ name: 'P' + k, kind: k ? 'computer' : 'person' }, x)), seed: 2 }, defsFor(d), 7, 5000, c => { eq(c.players.length, 4); if (c.players.every(p => p.commanders && p.commanders.length)) shown++; }); ok(shown > 3);
  });
  await T('taken back', 'a play that can\'t be paid for is taken back, its lines leave the log and the reason is given; a kicker that can\'t be paid isn\'t offered', () => {
    const deck = [].concat(Array(30).fill('Mountain'), Array(30).fill('Burst Lightning')), solo = E.solo({ seats: [{ name: 'P0', deck, kind: 'person' }, { name: 'P1', deck: Array(60).fill('Island'), kind: 'computer' }], seed: 5, first: 0 }, defsOf([deck, ['Island']]));
    let log = [], cast = 0, kick = 0, landed = 0; const see = () => { const c = solo.screen(); if (c.undone != null) log = log.filter(l => l.seq <= c.undone); log.push(...c.log); return c; };
    for (let i = 0; i < 400 && cast < 2; i++) { const r = solo.step(); if (r === 'over') break; if (r === 'more') continue; const c = see(), q = c.ask;
      if (q.type === 'mulligan') solo.answer(false); else if (q.type === 'priority') { const land = q.actions.find(a => a.do.act === 'land'), bolt = q.actions.find(a => a.do.act === 'cast' && a.ok); if (land) { landed++; solo.answer(land.do); } else if (bolt) solo.answer(bolt.do); else solo.answer({ act: 'pass' }); }
      else if (q.type === 'yesNo') { if (landed < 5) kick++; solo.answer(false); } else if (q.type === 'chooseTargets') { cast++; solo.answer([{ player: 1 }]); } else if (q.type === 'chooseCards') solo.answer(q.from.slice(0, q.min)); else solo.answer([]); }
    eq([cast, kick], [2, 0]);
    // the same spell with a target that isn't legal: refused, and the log holds only what really happened
    for (let i = 0; i < 400; i++) { const r = solo.step(); if (r === 'over') throw new Error('over'); if (r === 'more') continue; const c = see(), q = c.ask; if (q.type === 'chooseTargets') { const no = solo.answer([{ obj: 99999 }]); ok(!no.ok && no.why, 'not refused'); see(); break; } const bolt = q.type === 'priority' && q.actions.find(a => a.do.act === 'cast' && a.ok); if (bolt) solo.answer(bolt.do); else if (q.type === 'priority') { const land = q.actions.find(a => a.do.act === 'land'); solo.answer(land ? land.do : { act: 'pass' }); } else if (q.type === 'chooseCards') solo.answer(q.from.slice(0, q.min)); else solo.answer(q.type === 'yesNo' ? false : []); }
    const real = solo.table.view(0, 0), all = E.screen(real, defsOf([deck, ['Island']])).log.map(l => l.text); eq(log.map(l => l.text), all);
  });
};
