// The release bar: the 100 most played cards in Standard and in Modern (../top-cards.js). Each card counts as proven only when a test here
// (or in cards.test.js / cards-part2.test.js) plays it and the result matches its Oracle text and the Comprehensive Rules.
// The engine learns wordings and rules, never single cards: a family of cards that share a wording is tested card by card.
const { E, def, game, find, names, player, castAndResolve, T, eq, ok } = require('./harness');
const TOP = require('../top-cards.js');

const both = (a = {}, b = {}) => ({ 0: player(a), 1: player(b) });
const onField = (g, p) => E.permanents(g).filter(o => o.controller === p).map(o => o.card).sort();
const lands = (land, n) => Array(n).fill(land);
const tested = new Set();
// A test of one card: it is counted for that card once it passes.
const C = (card, name, fn) => T(card, name, async () => { await fn(); tested.add(card); });

// Cards proven by the design-test files (cards.test.js, cards-part2.test.js).
const PROVEN_ELSEWHERE = ['Lightning Bolt', 'Llanowar Elves', 'Thoughtseize', 'Blood Moon', 'Rest in Peace', 'Ragavan, Nimble Pilferer', 'Orcish Bowmasters', 'Solitude'];

// Plays a land from hand (305.1, 116.2a) and lets triggered abilities resolve.
const playLand = (g, p, name, d) => { g.turn.priority = p; E.run(g, E.playLand(g, p, find(g, name, p, 'hand')), d); E.run(g, E.priority(g), d); return find(g, name, p, 'battlefield'); };
// The colors of mana a permanent can make now, by activating each of its mana abilities in a copy of the game.
const colorsFrom = (g, p, id) => {
  const out = new Set();
  for (const m of E.manaAbilities(g, p).filter(x => x.id === id)) {
    const e = m.ability.effect[0], opts = e.mana ? [null] : e.oneOf ? e.oneOf : E.COLORS;
    for (const c of opts) { const g2 = E.clone(g); E.run(g2, E.activateManaAbility(g2, p, id, m.idx, c), both({ chooseColor: c })); for (const k of ['W', 'U', 'B', 'R', 'G', 'C']) if (g2.players[p].pool[k]) out.add(k); }
  }
  return [...out].sort();
};
const sorted = s => s.split('').sort();

module.exports = async () => {
  // ---------- shock lands: "As this land enters, you may pay 2 life. If you don't, it enters tapped." (614.12, 119.4) ----------
  const SHOCKS = { 'Hallowed Fountain': 'WU', 'Steam Vents': 'UR', 'Watery Grave': 'UB', 'Sacred Foundry': 'RW', 'Blood Crypt': 'BR', 'Stomping Ground': 'RG', 'Godless Shrine': 'WB', 'Breeding Pool': 'GU' };
  for (const [land, cols] of Object.entries(SHOCKS)) {
    await C(land, 'pay 2 life: enters untapped and taps for either of its colors (its land types, 305.6); don\'t: enters tapped', () => {
      const g = game({ p0: { hand: [land] } });
      const id = playLand(g, 0, land, both({ yesNo: true }));
      eq(g.players[0].life, 18, 'life after paying'); ok(!g.obj[id].tapped, 'it entered tapped after paying');
      eq(colorsFrom(g, 0, id), sorted(cols), 'its mana');
      const g2 = game({ p0: { hand: [land] } });
      const id2 = playLand(g2, 0, land, both({ yesNo: false }));
      eq(g2.players[0].life, 20); ok(g2.obj[id2].tapped, 'it entered untapped without paying');
      // 119.4: with 1 life the 2 life can't be paid, so no one is asked and it enters tapped
      const g3 = game({ p0: { hand: [land], life: 1 } });
      let asked = false; const id3 = playLand(g3, 0, land, both({ yesNo: () => { asked = true; return true; } }));
      ok(!asked && g3.obj[id3].tapped && g3.players[0].life === 1, 'paid life it didn\'t have');
    });
  }

  // ---------- Verges: "{T}: Add {B}. Activate only if you control an Island or a Swamp." (602.5b) ----------
  const VERGES = { 'Gloomlake Verge': ['U', 'B', 'Island'], 'Floodfarm Verge': ['W', 'U', 'Plains'], 'Riverpyre Verge': ['R', 'U', 'Mountain'], 'Sunbillow Verge': ['W', 'R', 'Plains'],
    'Blazemire Verge': ['B', 'R', 'Swamp'], 'Thornspire Verge': ['R', 'G', 'Forest'] };
  // [the color it always makes, the one it makes only with a land of the right type, a basic land of one of those types]
  const ALWAYS = { 'Gloomlake Verge': 'U', 'Floodfarm Verge': 'W', 'Riverpyre Verge': 'R', 'Sunbillow Verge': 'W', 'Blazemire Verge': 'B', 'Thornspire Verge': 'R' };
  for (const [land, [a, b, basic]] of Object.entries(VERGES)) {
    const always = ALWAYS[land], other = always === a ? b : a;
    await C(land, 'always taps for one color; the second ability only while you control a land of the right type (602.5b)', () => {
      const g = game({ p0: { battlefield: [land, 'Wastes'] } });
      eq(colorsFrom(g, 0, find(g, land, 0, 'battlefield')), [always], 'without the land type');
      const g2 = game({ p0: { battlefield: [land, basic] } });
      eq(colorsFrom(g2, 0, find(g2, land, 0, 'battlefield')), [always, other].sort(), 'with ' + basic);
      // a nonbasic land with that type counts too: it's the land type, not the name (305.6)
      const dual = Object.keys(SHOCKS).find(s => E.chars(game({ p0: { battlefield: [s] } }), 1).subtypes.includes(basic));
      const g3 = game({ p0: { battlefield: [land, dual] } });
      eq(colorsFrom(g3, 0, find(g3, land, 0, 'battlefield')), [always, other].sort(), 'with ' + dual);
      const v = find(g, land, 0, 'battlefield'), idx = E.chars(g, v).abilities.find(x => x.onlyIf).idx;
      let threw = false; try { E.run(g, E.activateManaAbility(g, 0, v, idx), both()); } catch (e) { threw = !!e.engine; }
      ok(threw && !g.obj[v].tapped, 'the restricted ability was activated anyway');
    });
  }

  // ---------- slow lands: "enters tapped unless you control two or more other lands" ----------
  const SLOW = { 'Shipwreck Marsh': 'UB', 'Stormcarved Coast': 'UR', 'Sundown Pass': 'RW', 'Shattered Sanctum': 'WB' };
  for (const [land, cols] of Object.entries(SLOW)) {
    await C(land, 'enters tapped with one other land, untapped with two (checked as it enters, 614.1c); taps for either color', () => {
      const g = game({ p0: { hand: [land], battlefield: ['Wastes'] } });
      ok(g.obj[playLand(g, 0, land, both())].tapped, 'untapped with one other land');
      const g2 = game({ p0: { hand: [land], battlefield: lands('Wastes', 2) } });
      const id = playLand(g2, 0, land, both());
      ok(!g2.obj[id].tapped, 'tapped with two other lands'); eq(colorsFrom(g2, 0, id), sorted(cols));
    });
  }
  // ---------- fast lands: "enters tapped unless you control two or fewer other lands" ----------
  const FAST = { 'Spirebluff Canal': 'UR', 'Blooming Marsh': 'BG' };
  for (const [land, cols] of Object.entries(FAST)) {
    await C(land, 'enters untapped with two other lands, tapped with three; taps for either color', () => {
      const g = game({ p0: { hand: [land], battlefield: lands('Wastes', 2) } });
      const id = playLand(g, 0, land, both()); ok(!g.obj[id].tapped, 'tapped with two other lands'); eq(colorsFrom(g, 0, id), sorted(cols));
      const g2 = game({ p0: { hand: [land], battlefield: lands('Wastes', 3) } });
      ok(g2.obj[playLand(g2, 0, land, both())].tapped, 'untapped with three other lands');
    });
  }

  // ---------- surveil lands: "This land enters tapped." "When this land enters, surveil 1." (701.25) ----------
  const SURVEIL = { 'Undercity Sewers': 'UB', 'Thundering Falls': 'UR', 'Elegant Parlor': 'RW', 'Meticulous Archive': 'WU', 'Raucous Theater': 'BR', 'Shadowy Backstreet': 'WB' };
  for (const [land, cols] of Object.entries(SURVEIL)) {
    await C(land, 'enters tapped, then surveil 1: the top card may go to the graveyard or stay on top', () => {
      const g = game({ p0: { hand: [land], library: ['Opt', 'Lightning Bolt'] } });
      let offered;
      const id = playLand(g, 0, land, both({ chooseCards: (g2, q) => { offered = q.from.map(x => g2.obj[x].card); return q.from.slice(); } }));
      ok(g.obj[id].tapped, 'it entered untapped'); eq(offered, ['Opt'], 'surveil looks at the top card only');
      eq(names(g, 'graveyard', 0), ['Opt']); eq(names(g, 'library', 0), ['Lightning Bolt']);
      const g2 = game({ p0: { hand: [land], library: ['Opt', 'Lightning Bolt'] } });
      playLand(g2, 0, land, both({ chooseCards: [] }));
      eq(names(g2, 'library', 0), ['Opt', 'Lightning Bolt'], 'kept on top'); ok(E.canSee(g2, 0, find(g2, 'Opt', 0, 'library')) && !E.canSee(g2, 1, find(g2, 'Opt', 0, 'library')), 'only its controller saw it');
      g2.obj[find(g2, land, 0, 'battlefield')].tapped = false; eq(colorsFrom(g2, 0, find(g2, land, 0, 'battlefield')), sorted(cols));
    });
  }

  // ---------- fetch lands: "{T}, Pay 1 life, Sacrifice this land: Search your library for a Mountain or Plains card, put it onto the battlefield, then shuffle." ----------
  const FETCH = { 'Arid Mesa': ['Mountain', 'Plains'], 'Flooded Strand': ['Plains', 'Island'], 'Marsh Flats': ['Plains', 'Swamp'], 'Polluted Delta': ['Island', 'Swamp'],
    'Bloodstained Mire': ['Swamp', 'Mountain'], 'Scalding Tarn': ['Island', 'Mountain'], 'Wooded Foothills': ['Mountain', 'Forest'], 'Misty Rainforest': ['Forest', 'Island'],
    'Verdant Catacombs': ['Swamp', 'Forest'], 'Windswept Heath': ['Forest', 'Plains'] };
  const ALL_BASICS = ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'];
  for (const [land, types] of Object.entries(FETCH)) {
    await C(land, 'pay 1 life and sacrifice it: find a card with either land type (a dual counts, 305.6) and put it onto the battlefield untapped, then shuffle (701.23, 701.24)', () => {
      const dual = Object.keys(SHOCKS).find(s => E.chars(game({ p0: { battlefield: [s] } }), 1).subtypes.includes(types[1]));
      const g = game({ p0: { battlefield: [land], library: ALL_BASICS.concat([dual, 'Opt']) } });
      const fetch = find(g, land, 0, 'battlefield');
      let offered;
      g.turn.priority = 0;
      const r = E.run(g, E.activate(g, 0, fetch, 0), both()); ok(r.ok, 'activation refused: ' + r.why);
      eq(g.players[0].life, 19, 'paid 1 life'); eq(names(g, 'graveyard', 0), [land], 'sacrificed as a cost');
      E.run(g, E.priority(g), both({ chooseCards: (g2, q) => { offered = q.from.map(x => g2.obj[x].card).sort(); return [q.from.find(x => g2.obj[x].card === dual)]; } }));
      eq(offered, types.concat([dual]).sort(), 'what the search could find');
      const got = find(g, dual, 0, 'battlefield'); ok(!g.obj[got].tapped, 'it was put onto the battlefield tapped');
      ok(E.events(g, 'shuffle').length === 1 && !E.canSee(g, 0, g.players[0].zones.library[0]), 'the library was shuffled and its order is unknown again');
      // 701.23b: a card with a stated quality may be left unfound
      const g2 = game({ p0: { battlefield: [land], library: [types[0]] } });
      g2.turn.priority = 0; E.run(g2, E.activate(g2, 0, find(g2, land, 0, 'battlefield'), 0), both()); E.run(g2, E.priority(g2), both({ chooseCards: [] }));
      eq(names(g2, 'library', 0), [types[0]]); eq(onField(g2, 0), []);
    });
  }

  // ---------- Fiery Islet: "{T}, Pay 1 life: Add {U} or {R}." "{1}, {T}, Sacrifice this land: Draw a card." ----------
  await C('Fiery Islet', 'pays 1 life for blue or red mana (the color chosen as it resolves); can\'t at 0 life; sacrifices to draw', () => {
    const g = game({ p0: { battlefield: ['Fiery Islet', 'Wastes'], library: ['Opt'] } });
    const id = find(g, 'Fiery Islet', 0, 'battlefield');
    E.run(g, E.activateManaAbility(g, 0, id, 0), both({ chooseColor: 'R' })); eq(g.players[0].pool.R, 1); eq(g.players[0].life, 19);
    const g0 = game({ p0: { battlefield: ['Fiery Islet'] } }); g0.players[0].life = 0;
    ok(!E.manaAbilities(g0, 0).length, 'paid life it didn\'t have (119.4)');
    const g2 = game({ p0: { battlefield: ['Fiery Islet', 'Wastes'], library: ['Opt'] } });
    g2.turn.priority = 0; const r = E.run(g2, E.activate(g2, 0, find(g2, 'Fiery Islet', 0, 'battlefield'), 1), both()); ok(r.ok, r.why);
    E.run(g2, E.priority(g2), both()); eq(names(g2, 'hand', 0), ['Opt']); eq(names(g2, 'graveyard', 0), ['Fiery Islet']); eq(g2.players[0].life, 20);
  });

  // ---------- spells and creatures the translator already read ----------
  await C('Sear', '4 damage to a creature or a planeswalker only, never a player (115.1)', () => {
    const g = game({ p0: { hand: ['Sear'], battlefield: lands('Mountain', 2) }, p1: { battlefield: ['Tarmogoyf', 'Oko, Thief of Crowns'] } });
    let offered;
    castAndResolve(g, 0, 'Sear', both({ chooseTargets: (g2, q) => { offered = q.options; return [{ obj: find(g2, 'Oko, Thief of Crowns', 1, 'battlefield') }]; } }));
    ok(!offered.some(r => r.player != null), 'a player was offered'); ok(offered.some(r => r.obj === find(g, 'Tarmogoyf', 1, 'battlefield')), 'a creature wasn\'t offered');
    eq(names(g, 'graveyard', 1), ['Oko, Thief of Crowns'], 'Oko had 4 loyalty');
  });
  await C('Day of Judgment', 'destroys all creatures, both players\', at once; an indestructible one stays (702.12b)', () => {
    const g = game({ p0: { hand: ['Day of Judgment'], battlefield: lands('Plains', 4).concat(['Llanowar Elves']) }, p1: { battlefield: ['Tarmogoyf', 'Forest'] } });
    castAndResolve(g, 0, 'Day of Judgment', both());
    eq(names(g, 'graveyard', 0).sort(), ['Day of Judgment', 'Llanowar Elves']); eq(names(g, 'graveyard', 1), ['Tarmogoyf']); eq(onField(g, 1), ['Forest']); eq(onField(g, 0), lands('Plains', 4));
    const g2 = game({ p0: { hand: ['Day of Judgment'], battlefield: lands('Plains', 4) }, p1: { battlefield: ['Tarmogoyf'] } });
    g2.effects.push({ layer: '6', ids: [find(g2, 'Tarmogoyf', 1, 'battlefield')], op: { addAbilities: [{ kind: 'keyword', name: 'indestructible' }] }, ts: ++g2.ts });
    castAndResolve(g2, 0, 'Day of Judgment', both()); eq(onField(g2, 1), ['Tarmogoyf']);
  });
  await C('Flashback', 'an instant or sorcery card in your graveyard gains flashback for its mana cost until end of turn; cast from there it is exiled (702.34a)', () => {
    const g = game({ p0: { hand: ['Flashback'], battlefield: lands('Mountain', 2), graveyard: ['Lightning Bolt', 'Tarmogoyf'] } });
    let offered;
    castAndResolve(g, 0, 'Flashback', both({ chooseTargets: (g2, q) => { offered = q.options.map(r => g2.obj[r.obj].card); return [{ obj: find(g2, 'Lightning Bolt', 0, 'graveyard') }]; } }));
    eq(offered, ['Lightning Bolt'], 'only an instant or sorcery card in your graveyard');
    const bolt = find(g, 'Lightning Bolt', 0, 'graveyard');
    ok(E.castOptions(g, 0).some(a => a.act === 'cast' && a.id === bolt && a.alt === 'flashback'), 'Bolt can\'t be cast with flashback');
    g.turn.priority = 0; const r = E.run(g, E.cast(g, 0, bolt, 0, 'flashback'), both({ chooseTargets: [{ player: 1 }] })); ok(r.ok, r.why);
    E.run(g, E.priority(g), both()); eq(g.players[1].life, 17); eq(names(g, 'exile', 0), ['Lightning Bolt']);
  });
  await C('Harbinger of the Seas', 'nonbasic lands are Islands: they lose their other land types and abilities and tap for blue; basics are untouched (305.7)', () => {
    const g = game({ p0: { battlefield: ['Harbinger of the Seas', 'Stomping Ground', 'Fiery Islet', 'Mountain'] } });
    eq(E.chars(g, find(g, 'Stomping Ground', 0, 'battlefield')).subtypes, ['Island']);
    eq(colorsFrom(g, 0, find(g, 'Stomping Ground', 0, 'battlefield')), ['U']); eq(colorsFrom(g, 0, find(g, 'Fiery Islet', 0, 'battlefield')), ['U']);
    eq(colorsFrom(g, 0, find(g, 'Mountain', 0, 'battlefield')), ['R']);
  });

  // ---------- the count ----------
  await T('top cards', 'every card counted as proven reads in full and was played by a test', () => {
    for (const n of PROVEN_ELSEWHERE) ok(def(n).playable, n + ' no longer reads in full');
    for (const n of tested) ok(def(n).playable, n + ' was tested but doesn\'t read in full');
  });
  const proven = new Set([...tested, ...PROVEN_ELSEWHERE]);
  const count = list => list.filter(c => proven.has(c[0])).length;
  console.log('        Proven so far (' + TOP.SOURCE + '): Standard ' + count(TOP.STANDARD) + '/' + TOP.STANDARD.length + ', Modern ' + count(TOP.MODERN) + '/' + TOP.MODERN.length +
    ', ' + TOP.ALL.filter(n => proven.has(n)).length + '/' + TOP.ALL.length + ' different cards');
  module.exports.proven = proven;
};
