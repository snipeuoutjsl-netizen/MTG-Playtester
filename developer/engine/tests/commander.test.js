// The Commander variant (903) in the new engine, rule by rule, with real cards.
const { E, def, RAW, game, find: findId, names, player, T, eq, ok } = require('./harness');
const find = (g, ...x) => g.obj[findId(g, ...x)];

// A set position with commanders: spec as for game(), and each player's commanders by name.
function edh(spec) {
  const g = game(spec), n = g.players.length, list = Array.from({ length: n }, (_, i) => ({ commanders: (spec['p' + i] || {}).commanders || [] }));
  for (const x of list) for (const c of x.commanders) g.cards[c] = def(c);
  E.placeCommanders(g, list); g.players.forEach((p, i) => { p.life = (spec['p' + i] || {}).life || 40; }); return g;
}
const seats = (g, answers = {}) => Object.fromEntries(g.players.map(p => [p.id, player(answers)]));
const castIt = (g, p, id, answers) => (g.turn.priority = p, E.run(g, E.cast(g, p, id, 0, null), seats(g, answers)));
const settle = (g, answers) => E.run(g, E.priority(g), seats(g, answers));
const sba = (g, answers) => E.run(g, E.stateBasedActions(g), seats(g, answers));
const move = (g, id, to, answers) => E.run(g, E.move(g, id, to, {}), seats(g, answers));
const options = (g, p) => { g.turn.priority = p; return E.actions(g, p); };
const mountains = n => Array(n).fill('Mountain'), KRENKO = 'Krenko, Mob Boss';

// A legal 100-card deck of cards the engine reads in full, picked by a seed.
const BASICS = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest' };
const legal = [...new Set(RAW.values())].filter(r => (r.legalities || {}).commander === 'legal' && RAW.get(r.name) === r).map(r => r.name);
function commanderDeck(seed, two = false) {   // two: a pair of partners
  let s = seed * 104729 + 7; const rnd = n => { s = (s * 48271) % 2147483647; return s % n; };
  const pick = good => { for (;;) { const n = legal[rnd(legal.length)]; const d = def(n); if (d.playable && good(d)) return d; } };
  const cmd = pick(d => E.canCommand(d) && E.colorIdentity(d).length && (!two || /^Partner( \(|$)/m.test(RAW.get(d.name).oracle_text || ''))), mate = two ? pick(d => d.name !== cmd.name && E.canPartner(cmd, d)) : null;
  const cs = mate ? [cmd, mate] : [cmd], id = E.COLORS.filter(k => cs.some(d => E.colorIdentity(d).includes(k))), deck = ['Command Tower', 'Sol Ring', 'Arcane Signet'];
  while (deck.length < 63) { const d = pick(x => !x.faces.some(f => f.types.includes('land')) && !cs.includes(x) && !deck.includes(x.name) && E.colorIdentity(x).every(k => id.includes(k))); deck.push(d.name); }
  while (deck.length < 100 - cs.length) deck.push(BASICS[id[deck.length % id.length]]);
  return { commanders: cs.map(d => d.name), deck };
}
const defsFor = decks => { const out = {}; for (const d of decks) for (const n of d.deck.concat(d.commanders)) out[n] = def(n); return out; };

async function rules() {
  await T('903.6-7', 'commanders start in the command zone and each player at 40 life', () => {
    const decks = [1, 2].map(n => commanderDeck(n)), g = E.newGame({ players: decks.map((d, i) => Object.assign({ name: 'P' + i }, d)), defs: defsFor(decks), seed: 3 });
    eq(g.players.map(p => p.life), [40, 40]); eq(g.zones.command.map(id => g.obj[id].card), decks.map(d => d.commanders[0])); eq(g.players.map(p => p.zones.library.length), [99, 99]);
  });
  await T('903.8', 'it is cast from the command zone, for {2} more each time after the first', () => {
    const g = edh({ p0: { commanders: [KRENKO], battlefield: mountains(6) } }); let id = find(g, KRENKO).id;
    ok(options(g, 0).some(a => a.act === 'cast' && a.id === id), 'not offered'); ok(!options(g, 1).some(a => a.id === id), 'offered to another player');
    ok(castIt(g, 0, id).ok); settle(g); eq(find(g, KRENKO).zone, 'battlefield'); eq(E.permanents(g).filter(o => o.tapped).length, 4);
    move(g, find(g, KRENKO).id, 'graveyard'); sba(g, { yesNo: true }); id = find(g, KRENKO).id; eq([g.obj[id].zone, E.commanderTax(g, id)], ['command', 2]);
    for (const o of E.permanents(g)) o.tapped = false; ok(castIt(g, 0, id).ok); eq(E.permanents(g).filter(o => o.tapped).length, 6); settle(g);
    move(g, find(g, KRENKO).id, 'exile'); sba(g, { yesNo: true }); id = find(g, KRENKO).id; eq(E.commanderTax(g, id), 4);
    for (const o of E.permanents(g)) o.tapped = false; eq(castIt(g, 0, id).ok, false); eq([find(g, KRENKO).zone, E.commanderTax(g, find(g, KRENKO).id)], ['command', 4]);
  });
  await T('903.8 hand', 'cast from the hand it costs no more, and doesn\'t count', () => {
    const g = edh({ p0: { commanders: [KRENKO], battlefield: mountains(4) } }); g.players[0].commanders[0].casts = 2; move(g, find(g, KRENKO).id, 'hand');
    ok(castIt(g, 0, find(g, KRENKO).id).ok); eq(g.players[0].commanders[0].casts, 2);
  });
  await T('704.6d', 'from a graveyard or exile its owner may put it back; asked once, and a creature that died did die', () => {
    for (const back of [false, true]) {
      const g = edh({ p0: { commanders: [KRENKO], battlefield: ['Infernal Scarring'], library: ['Mountain'] }, p1: { hand: ['Murder'], battlefield: Array(3).fill('Swamp') }, active: 1 }); let asked = 0;
      move(g, find(g, KRENKO).id, 'battlefield'); const id = find(g, KRENKO).id, a = { yesNo: (g2, q) => { if (q.commander) asked++; return back; }, chooseTargets: [{ obj: id }] }; find(g, 'Infernal Scarring').attachedTo = { obj: id };
      ok(castIt(g, 1, find(g, 'Murder').id, a).ok); settle(g, a); eq([find(g, KRENKO).zone, asked, names(g, 'hand', 0)], [back ? 'command' : 'graveyard', 1, ['Mountain']]); sba(g, a); eq(asked, 1);
    }
  });
  await T('903.9b', 'if it would go to a hand or library, the command zone instead; it never was in the hand', () => {
    for (const yes of [true, false]) {
      let g = edh({ p0: { commanders: [KRENKO] }, p1: { hand: ['Unsummon'], battlefield: ['Island'] }, active: 1 }); move(g, find(g, KRENKO).id, 'battlefield'); const a = { yesNo: yes, chooseTargets: [{ obj: find(g, KRENKO).id }] };
      ok(castIt(g, 1, find(g, 'Unsummon').id, a).ok); settle(g, a); eq(find(g, KRENKO).zone, yes ? 'command' : 'hand'); eq(g.log.some(e => e.type === 'move' && e.card === KRENKO && e.to === 'hand'), !yes);
      g = edh({ p0: { commanders: [KRENKO] } }); move(g, find(g, KRENKO).id, 'graveyard'); move(g, find(g, KRENKO).id, 'library', a); eq(find(g, KRENKO).zone, yes ? 'command' : 'library');
      if (!yes) for (const drawn of [false, true]) { const s = E.fork(g); E.run(s, E.draw(s, 0, 1), seats(s, { yesNo: drawn })); eq(find(s, KRENKO).zone, drawn ? 'command' : 'hand'); }
    }
  });
  await T('903.10a', '21 combat damage from one commander is a loss; other damage, and another commander\'s, count apart', () => {
    const g = edh({ p0: { commanders: [KRENKO] }, p1: { commanders: ['Isamaru, Hound of Konda'] }, p2: {} }); move(g, find(g, KRENKO).id, 'battlefield'); move(g, find(g, 'Isamaru, Hound of Konda').id, 'battlefield'); const k = find(g, KRENKO).id, i = find(g, 'Isamaru, Hound of Konda').id;
    const hit = (src, n, combat) => { E.run(g, E.dealDamage(g, src, { player: 2 }, n, combat ? { combat: true } : {}), seats(g)); g.players[2].life = 40; sba(g); };
    hit(k, 20, true); hit(i, 15, true); hit(k, 5, false); eq(g.players[2].lost, false); eq(E.commanderView(g)[0][0].damage, [0, 0, 20]);
    move(g, k, 'graveyard'); sba(g, { yesNo: true }); move(g, find(g, KRENKO).id, 'battlefield'); hit(find(g, KRENKO).id, 1, true); eq(g.players[2].lost, true);   // the same card, whatever object it is
  });
  await T('903.3', 'a copy of a commander isn\'t one, and the card stays one whoever controls it', () => {
    const g = edh({ p0: { commanders: [KRENKO], hand: [] }, p1: { hand: ['Clone', 'Act of Treason'], battlefield: Array(4).fill('Island').concat(mountains(3)) }, active: 1 }); move(g, find(g, KRENKO).id, 'battlefield'); const k = find(g, KRENKO).id, a = { chooseTargets: [{ obj: k }], chooseCards: [k], yesNo: true };
    ok(castIt(g, 1, find(g, 'Clone').id, a).ok); settle(g, a); const c = E.permanents(g).find(o => o.card === 'Clone'); if (c) eq([E.chars(g, c.id).name, E.view(g, c.id).commander], [KRENKO, false]);
    E.setController(g, k, 1); eq([E.view(g, k).commander, g.obj[k].controller], [true, 1]);
  });
  await T('103.5c', 'the first mulligan is free with three or more players, and not with two', () => {
    for (const n of [2, 3]) {
      const decks = Array.from({ length: n }, (_, i) => commanderDeck(i + 1)), g = E.newGame({ players: decks.map((d, i) => Object.assign({ name: 'P' + i }, d)), defs: defsFor(decks), seed: 5 });
      E.run(g, E.startGame(g, 0), seats(g, { mulligan: (g2, q) => q.mulligans < 1, chooseCards: (g2, q) => q.from.slice(0, q.min) })); eq(g.players.map(p => p.zones.hand.length), Array(n).fill(n > 2 ? 7 : 6));
    }
  });
  await T('800.4a', 'a player who leaves takes everything they own; what they took is given back, and what they still control is exiled', () => {
    const g = edh({ p0: { commanders: [KRENKO], battlefield: ['Grizzly Bears'], hand: ['Shock'], graveyard: ['Mountain'], library: ['Mountain'] }, p1: { battlefield: ['Llanowar Elves', 'Birds of Paradise'] }, p2: {} });
    const elf = find(g, 'Llanowar Elves').id, bear = find(g, 'Grizzly Bears').id; E.setController(g, elf, 0); E.setController(g, bear, 1);
    move(g, find(g, 'Birds of Paradise').id, 'graveyard'); E.run(g, E.move(g, find(g, 'Birds of Paradise').id, 'battlefield', { controller: 0 }), seats(g)); eq(find(g, 'Birds of Paradise').controller, 0);
    E.playerLoses(g, 0, 'conceded'); eq(Object.values(g.obj).filter(o => o.owner === 0).length, 0); eq(g.obj[elf].controller, 1); eq(find(g, 'Birds of Paradise').zone, 'exile'); eq(g.over, false);
  });
  await T('903.4', 'color identity: costs, rules text, every face, but no reminder text', () => {
    const id = n => E.colorIdentity(def(n)).join('');
    eq(['Krenko, Mob Boss', 'Sol Ring', 'Command Tower', 'Lightning Helix', 'Crypt Ghast', 'Memnarch', 'Kenrith, the Returned King', 'Dryad Arbor', 'Transguild Courier'].map(id), ['R', '', '', 'WR', 'B', 'U', 'WUBRG', 'G', 'WUBRG']);
  });
  await T('903.5', 'a deck that breaks a rule is refused with the reason; a legal one isn\'t', () => {
    const good = { commanders: [KRENKO], deck: Array(98).fill('Mountain').concat('Shock') }, all = { }; for (const n of ['Mountain', 'Island', 'Shock', 'Opt', 'Steam Vents', 'Sol Ring', 'Rat Colony', 'Lightning Bolt', KRENKO, 'Isamaru, Hound of Konda']) all[n] = def(n);
    const why = d => E.commanderProblems(Object.assign({}, good, d), all).join(' | '), swap = (...c) => ({ deck: Array(99 - c.length).fill('Mountain').concat(c) });
    eq(why({}), ''); ok(/903\.5a/.test(why({ deck: good.deck.slice(1) }))); ok(/903\.5b/.test(why(swap('Shock', 'Shock')))); ok(/Opt.*903\.5c/.test(why(swap('Opt')))); ok(/Steam Vents/.test(why(swap('Steam Vents')))); ok(/Island/.test(why(swap('Island'))));
    ok(/903\.3/.test(why({ commanders: ['Lightning Bolt'] }))); ok(/702\.124/.test(why({ commanders: [KRENKO, 'Isamaru, Hound of Konda'], deck: good.deck.slice(1) }))); ok(!/Rat Colony: only/.test(why(swap('Rat Colony', 'Rat Colony'))));
  });
  await T('702.124', 'partners: only the same kind goes together', () => {
    const can = (a, b) => E.canPartner(def(a), def(b));
    eq([can('Akiri, Line-Slinger', 'Silas Renn, Seeker Adept'), can('Akiri, Line-Slinger', KRENKO), can('Pir, Imaginative Rascal', 'Toothy, Imaginary Friend'), can('Pir, Imaginative Rascal', 'Akiri, Line-Slinger'), can('Wilson, Refined Grizzly', 'Raised by Giants'), can('Akiri, Line-Slinger', 'Raised by Giants')], [true, false, true, false, true, false]);
    const g = edh({ p0: { commanders: ['Akiri, Line-Slinger', 'Silas Renn, Seeker Adept'] } }); eq(g.players[0].identity.join(''), 'WUBR'); g.players[0].commanders[0].casts = 1; eq(g.zones.command.map(id => E.commanderTax(g, id)), [2, 0]);
  });
  await T('702.124j', 'partner with: as it enters, target player may search for the other', () => {
    const g = edh({ p0: { hand: ['Proud Mentor'], library: ['Mountain', 'Impetuous Protege', 'Mountain'], battlefield: Array(3).fill('Plains') } }), a = { yesNo: true, chooseTargets: [{ player: 0 }], chooseCards: (g2, q) => q.from };
    ok(castIt(g, 0, find(g, 'Proud Mentor').id, a).ok); settle(g, a); eq(find(g, 'Impetuous Protege').zone, 'hand');
  });

  await T('903.4f', 'Command Tower and Arcane Signet add only the commander\'s colors, and nothing without a commander', () => {
    const tap = (g, name) => { const o = find(g, name); o.tapped = false; let asked = null; const ab = E.chars(g, o.id).abilities.find(a => a.mana); E.run(g, E.activate(g, 0, o.id, ab.idx), seats(g, { chooseColor: (g2, q) => { asked = q.options; return q.options[0]; } })); return [asked && asked.join(''), Object.entries(g.players[0].pool).filter(x => x[1]).map(x => x[0]).join('')]; };
    eq(tap(edh({ p0: { commanders: ['Akiri, Line-Slinger'], battlefield: ['Command Tower'] } }), 'Command Tower')[0], 'WR'); eq(tap(edh({ p0: { commanders: [KRENKO], battlefield: ['Arcane Signet'] } }), 'Arcane Signet'), [null, 'R']);
    eq(tap(game({ p0: { battlefield: ['Command Tower'] } }), 'Command Tower'), [null, '']);
    const g = edh({ p0: { commanders: [KRENKO], hand: ['Shock', 'Opt'], battlefield: ['Command Tower'] } }); eq(options(g, 0).filter(a => a.act === 'cast').map(a => g.obj[a.id].card).filter(n => castable(g, n)), ['Shock']);
  });
  await T('Fierce Guardianship', 'free while its player controls a commander, even another player\'s', () => {
    for (const [mine, free] of [[true, true], [false, false]]) {
      const g = edh({ p0: { commanders: [KRENKO], hand: ['Deadly Rollick'] }, p1: { battlefield: ['Grizzly Bears'] } }); move(g, find(g, KRENKO).id, 'battlefield'); if (!mine) E.setController(g, find(g, KRENKO).id, 1);
      eq(options(g, 0).some(a => a.act === 'cast' && a.alt), free); if (!free) continue;
      const alt = options(g, 0).find(a => a.act === 'cast' && a.alt), t = { chooseTargets: [{ obj: find(g, 'Grizzly Bears').id }] }; ok(E.run(g, E.cast(g, 0, alt.id, 0, alt.alt), seats(g, t)).ok); settle(g, t); eq(find(g, 'Grizzly Bears').zone, 'exile');
    }
  });
  await T('Bastion Protector', 'commander creatures you control, not others', () => {
    const g = edh({ p0: { commanders: [KRENKO], battlefield: ['Bastion Protector', 'Grizzly Bears'] } }); move(g, find(g, KRENKO).id, 'battlefield'); const c = E.chars(g, find(g, KRENKO).id);
    eq([c.power, c.toughness, E.hasKeyword(c, 'indestructible'), E.chars(g, find(g, 'Grizzly Bears').id).power], [5, 5, true, 2]);
  });
  await T('Loyal Drake', '"your commander": the one you own, and only while you control it', () => {
    for (const mine of [true, false]) { const g = edh({ p0: { commanders: [KRENKO], battlefield: ['Loyal Drake'] } }); if (mine) move(g, find(g, KRENKO).id, 'battlefield'); const a = def('Loyal Drake').faces[0].abilities.find(x => x.ifCond); eq(!!E.condition(g, { controller: 0, src: find(g, 'Loyal Drake').id, bound: {} }, a.ifCond), mine); }
  });
  await T('Command Beacon', 'puts the commander into its owner\'s hand from the command zone', () => {
    const g = edh({ p0: { commanders: [KRENKO], battlefield: ['Command Beacon'] } }), o = find(g, 'Command Beacon'), ab = E.chars(g, o.id).abilities.find(a => a.kind === 'activated' && !a.mana);
    ok(E.run(g, E.activate(g, 0, o.id, ab.idx), seats(g)).ok); settle(g); eq([find(g, KRENKO).zone, names(g, 'graveyard', 0).join()], ['hand', 'Command Beacon']);
  });
  await T('201.5a', 'a quoted ability belongs to what gains it: a creature with Hermetic Study deals the damage itself', () => {
    const g = game({ p0: { hand: ['Hermetic Study'], battlefield: ['Grizzly Bears'].concat(Array(3).fill('Island')) } }), bear = find(g, 'Grizzly Bears').id, a = { chooseTargets: [{ obj: bear }] };
    ok(castIt(g, 0, find(g, 'Hermetic Study').id, a).ok); settle(g, a); const ab = E.chars(g, bear).abilities.find(x => x.kind === 'activated');
    ok(E.run(g, E.activate(g, 0, bear, ab.idx), seats(g, { chooseTargets: [{ player: 1 }] })).ok); settle(g); eq([g.players[1].life, g.obj[bear].tapped], [19, true]); eq(def('Trusty Boomerang').playable, false);
  });
  await T('table', 'a shared game of Commander: decks are checked, everyone sees tax and damage, and it can be saved', () => {
    const decks = [4, 5].map(n => commanderDeck(n)), defs = defsFor(decks), seat = (d, i) => Object.assign({ name: 'P' + i, kind: 'person' }, d);
    let why = ''; try { E.table({ format: 'commander', seats: [seat(decks[0], 0), seat({ commanders: decks[1].commanders, deck: decks[1].deck.slice(1) }, 1)] }, defs); } catch (e) { why = e.message; } ok(/^P1: .*exactly 100/.test(why), why);
    const t = E.table({ format: 'commander', seats: decks.map(seat), seed: 2 }, defs); for (let i = 0; i < 40 && !t.over; i++) t.answer(t.waitingFor, JSON.parse(JSON.stringify(E.quickAnswer(t.game(), t.request()))));
    const v = t.view(1).game; eq(v.players.map(p => p.life), [40, 40]); eq(v.commanders.map(l => [l[0].name, l[0].zone, l[0].tax]), decks.map(d => [d.commanders[0], 'command', 0]));
    eq(JSON.stringify(E.resumeTable(t.save(), defs).game()), JSON.stringify(t.game()));
  });
  await T('400.2', 'what a seat is sent in a Commander game never depends on a hidden card', () => {
    const { disguise, simple } = require('./table.test.js'), decks = [20, 21, 22].map((n, i) => commanderDeck(n, i === 0)), t = E.table({ format: 'commander', seats: decks.map((d, i) => Object.assign({ name: 'P' + i, kind: 'person' }, d)), seed: 6 }, defsFor(decks)), who = [0, 1, 2].map(simple); let n = 0;
    for (let k = 0; k < 900 && !t.over; k++) { if (k % 15 === 0) for (const seat of [0, 1, 2]) { n++; if (JSON.stringify(E.tableView(t.game(), seat)) !== JSON.stringify(E.tableView(disguise(t.game(), seat), seat))) throw new Error('seat ' + seat + ' could tell'); } t.answer(t.waitingFor, who[t.waitingFor](t.game(), t.request())); }
    ok(n > 60 && t.game().players.some(p => p.commanders.some(x => x.casts)), 'too little was played');
  });
  await T('opponent', 'it casts its commander, and again when it can pay the tax', () => {
    const g = edh({ p0: { commanders: [KRENKO], battlefield: mountains(4), library: mountains(9) }, p1: { library: mountains(9) } }), op = E.opponent(0), out = [];
    const watch = (g2, q) => { const a = op(g2, q); if (q.type === 'priority' && a.act !== 'pass') out.push(a.act + ' ' + g2.obj[a.id].card); return a; };
    E.run(g, E.priority(g), { 0: watch, 1: player() }); eq([out, op.errors.map(e => e.message)], [['cast ' + KRENKO], []]); out.length = 0;
    E.run(g, E.move(g, find(g, KRENKO).id, 'graveyard', {}), { 0: watch, 1: player() }); E.run(g, E.stateBasedActions(g), { 0: watch, 1: player() }); eq(find(g, KRENKO).zone, 'command');
    for (const o of E.permanents(g)) o.tapped = false; E.run(g, E.priority(g), { 0: watch, 1: player() }); eq(out, []);
  });
}
const castable = (g, n) => { const o = find(g, n); return !!E.planPayment(g, 0, def(n).faces[0].cost, { spell: o.id }); };

async function four() {
  await T('903 game of four', 'four opponents play one game of Commander to its end (from 12 life, to keep it short)', () => {
    const decks = [11, 12, 13, 14].map((n, i) => commanderDeck(n, i === 3)), g = E.newGame({ players: decks.map((d, i) => Object.assign({ name: 'P' + i }, d)), defs: defsFor(decks), seed: 8, life: 12 }), ops = Object.fromEntries([0, 1, 2, 3].map(i => [i, E.opponent(i)]));
    E.run(g, E.startGame(g, 0), ops); E.run(g, E.playGame(g, 160), ops);
    eq(Object.values(ops).flatMap(o => o.errors.map(e => e.message)), []); ok(g.over, 'the game didn\'t end by turn ' + g.turn.n); ok(g.players.some(p => p.commanders.some(c => c.casts > 0)), 'no commander was cast');
  });
}
module.exports = async part => { if (part !== 'four') await rules(); if (part !== 'rest') await four(); };
module.exports.commanderDeck = commanderDeck; module.exports.defsFor = defsFor;
