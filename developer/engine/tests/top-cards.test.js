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

  // ---------- batch 2: spells ----------
  // Player 1 casts each spell in turn; player 0 answers with a counterspell. Returns { g, ids: spell ids by name, offered: names offered as targets }.
  const vsSpells = (counter, spells, opts = {}) => {
    const g = game({ active: 1, p0: { hand: [counter], battlefield: lands('Island', 3).concat(lands('Plains', 2)) }, p1: { hand: spells, battlefield: lands('Mountain', 4).concat(lands('Forest', 4), lands('Plains', 4), lands('Island', 4)), library: ['Opt'] } });
    const ids = {};
    for (const n of spells) { g.turn.priority = 1; const r = E.run(g, E.cast(g, 1, find(g, n, 1, 'hand')), both({}, { chooseTargets: [{ player: 0 }], chooseModes: [2, 3], chooseX: 1 })); ok(r.ok, n + ' cast refused: ' + r.why); ids[n] = r.id; }
    let offered;
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, counter, 0, 'hand')), both({ chooseTargets: (g2, q) => { offered = q.options.map(x => g2.obj[x.obj].card).sort(); return [{ obj: ids[opts.target || spells[spells.length - 1]] }]; } }));
    ok(r.ok, counter + ' cast refused: ' + r.why);
    return { g, ids, offered, resolve: (d1 = {}) => E.run(g, E.priority(g), both({}, d1)) };
  };
  // Can a counterspell target this spell? Player 1 casts it alone (so sorcery-speed spells can be cast); the counter's target spec is checked against it.
  const canTarget = (counter, spell) => {
    const g = game({ active: 1, p1: { hand: [spell], battlefield: lands('Mountain', 4).concat(lands('Forest', 4), lands('Plains', 4), lands('Island', 4)) } });
    g.turn.priority = 1; const r = E.run(g, E.cast(g, 1, find(g, spell, 1, 'hand')), both({}, { chooseTargets: [{ player: 0 }], chooseModes: [2, 3], chooseX: 1 })); ok(r.ok, spell + ' cast refused: ' + r.why);
    return E.targetLegal(g, def(counter).faces[0].abilities[0].targets[0], { obj: r.id }, { controller: 0, src: -1 });
  };
  const COUNTERS = [
    ['Annul', ['Rest in Peace'], ['Lightning Bolt', 'Tarmogoyf'], 'an artifact or enchantment spell'],
    ['Negate', ['Lightning Bolt', 'Rest in Peace', 'Wrath of God'], ['Tarmogoyf'], 'a noncreature spell'],
    ['Flashfreeze', ['Lightning Bolt', 'Tarmogoyf'], ['Brainstorm', 'Wrath of God'], 'a red or green spell'],
    ['Disdainful Stroke', ['Cryptic Command', 'Wrath of God'], ['Lightning Bolt', 'Tarmogoyf'], 'a spell with mana value 4 or greater'],
    ['Spell Snare', ['Tarmogoyf', 'Rest in Peace'], ['Lightning Bolt', 'Wrath of God', 'Cryptic Command'], 'a spell with mana value exactly 2']
  ];
  for (const [counter, legal, illegal, what] of COUNTERS) {
    await C(counter, 'targets ' + what + ' and nothing else (115.1), and counters it into its owner\'s graveyard (701.6)', () => {
      for (const sp of legal) ok(canTarget(counter, sp), counter + ' can\'t target ' + sp);
      for (const sp of illegal) ok(!canTarget(counter, sp), counter + ' could target ' + sp);
      const inst = legal.find(x => ['Lightning Bolt', 'Cryptic Command'].includes(x));
      if (inst) { const v = vsSpells(counter, [inst]); eq(v.offered, [inst]); v.resolve(); ok(names(v.g, 'graveyard', 1).includes(inst), inst + ' wasn\'t countered'); return; }
      // a sorcery-speed spell: player 1 casts it, player 0 counters it
      const t = legal[0], g = game({ active: 1, p0: { hand: [counter], battlefield: lands('Island', 2) }, p1: { hand: [t], battlefield: lands('Plains', 2).concat(lands('Forest', 2)) } });
      g.turn.priority = 1; const r = E.run(g, E.cast(g, 1, find(g, t, 1, 'hand')), both()); ok(r.ok, r.why);
      g.turn.priority = 0; const r2 = E.run(g, E.cast(g, 0, find(g, counter, 0, 'hand')), both({ chooseTargets: [{ obj: r.id }] })); ok(r2.ok, r2.why);
      E.run(g, E.priority(g), both()); eq(names(g, 'graveyard', 1), [t]); eq(onField(g, 1), lands('Forest', 2).concat(lands('Plains', 2)));
    });
  }
  await C('Spell Pierce', 'counters a noncreature spell unless its controller pays {2}; paid, the spell resolves (118.12)', () => {
    const v = vsSpells('Spell Pierce', ['Lightning Bolt']); v.resolve(); eq(names(v.g, 'graveyard', 1), ['Lightning Bolt']); eq(v.g.players[0].life, 20);
    const v2 = vsSpells('Spell Pierce', ['Lightning Bolt']);
    v2.resolve({ payOptional: (g2, q) => Object.assign({ pay: true }, E.planPayment(g2, 1, q.cost)) }); eq(v2.g.players[0].life, 17, 'paid, Bolt resolved');
  });
  await C('No More Lies', 'unless its controller pays {3}, the spell is countered and exiled instead of going to the graveyard (614.1a)', () => {
    const v = vsSpells('No More Lies', ['Lightning Bolt']); v.resolve(); eq(names(v.g, 'exile', 1), ['Lightning Bolt']); eq(names(v.g, 'graveyard', 1), []);
    const v2 = vsSpells('No More Lies', ['Lightning Bolt']); v2.resolve({ payOptional: (g2, q) => Object.assign({ pay: true }, E.planPayment(g2, 1, q.cost)) }); eq(v2.g.players[0].life, 17);
  });
  await C('Inevitable Defeat', 'can\'t be countered (Counterspell does nothing to it); exiles a nonland permanent, its controller loses 3 and you gain 3', () => {
    const g = game({ p0: { hand: ['Inevitable Defeat'], battlefield: ['Mountain', 'Plains', 'Swamp', 'Island'] }, p1: { hand: ['Counterspell'], battlefield: lands('Island', 2).concat(['Tarmogoyf']) } });
    let offered;
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, 'Inevitable Defeat', 0, 'hand')), both({ chooseTargets: (g2, q) => { offered = q.options.map(x => g2.obj[x.obj].card).sort(); return [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }]; } }));
    ok(r.ok, r.why); eq(offered, ['Tarmogoyf'], 'nonland permanents only');
    let once = false;
    E.run(g, E.priority(g), both({}, { priority: (g2, q) => { if (once) return { act: 'pass' }; once = true; return { act: 'cast', id: find(g2, 'Counterspell', 1, 'hand') }; }, chooseTargets: [{ obj: r.id }] }));
    eq(names(g, 'exile', 1), ['Tarmogoyf']); eq(g.players[1].life, 17); eq(g.players[0].life, 23); eq(names(g, 'graveyard', 1), ['Counterspell']);
  });
  await C('Opt', 'scry 1, then draw: a card put on the bottom isn\'t drawn (701.22)', () => {
    const g = game({ p0: { hand: ['Opt'], battlefield: ['Island'], library: ['Tarmogoyf', 'Lightning Bolt', 'Counterspell'] } });
    castAndResolve(g, 0, 'Opt', both({ chooseCards: (g2, q) => q.from.slice() }));
    eq(names(g, 'hand', 0), ['Lightning Bolt']); eq(names(g, 'library', 0), ['Counterspell', 'Tarmogoyf']);
    const g2 = game({ p0: { hand: ['Opt'], battlefield: ['Island'], library: ['Tarmogoyf', 'Lightning Bolt'] } });
    castAndResolve(g2, 0, 'Opt', both({ chooseCards: [] })); eq(names(g2, 'hand', 0), ['Tarmogoyf']);
  });
  await C('Preordain', 'scry 2 (any number to the bottom, the rest on top in any order), then draw', () => {
    const g = game({ p0: { hand: ['Preordain'], battlefield: ['Island'], library: ['Tarmogoyf', 'Lightning Bolt', 'Counterspell'] } });
    let step = 0;
    castAndResolve(g, 0, 'Preordain', both({ chooseCards: (g2, q) => { step++; if (step === 1) { eq(q.from.map(x => g2.obj[x].card), ['Tarmogoyf', 'Lightning Bolt'], 'looks at the top two'); return []; } return q.from.slice().reverse(); } }));
    eq(names(g, 'hand', 0), ['Lightning Bolt'], 'the order was chosen'); eq(names(g, 'library', 0), ['Tarmogoyf', 'Counterspell']);
  });
  await C('Sleight of Hand', 'look at the top two: one into your hand, the other on the bottom', () => {
    const g = game({ p0: { hand: ['Sleight of Hand'], battlefield: ['Island'], library: ['Tarmogoyf', 'Lightning Bolt', 'Counterspell'] } });
    castAndResolve(g, 0, 'Sleight of Hand', both({ chooseCards: (g2, q) => [q.from.find(x => g2.obj[x].card === 'Lightning Bolt')] }));
    eq(names(g, 'hand', 0), ['Lightning Bolt']); eq(names(g, 'library', 0), ['Counterspell', 'Tarmogoyf']);
  });
  await C('Stock Up', 'look at the top five: two into your hand, the rest on the bottom in any order', () => {
    const lib = ['Tarmogoyf', 'Lightning Bolt', 'Counterspell', 'Brainstorm', 'Opt', 'Negate'];
    const g = game({ p0: { hand: ['Stock Up'], battlefield: lands('Island', 3), library: lib } });
    let step = 0;
    castAndResolve(g, 0, 'Stock Up', both({ chooseCards: (g2, q) => { step++; if (step === 1) { eq(q.from.length, 5); return q.from.filter(x => ['Brainstorm', 'Opt'].includes(g2.obj[x].card)); } return q.from.slice().reverse(); } }));
    eq(names(g, 'hand', 0).sort(), ['Brainstorm', 'Opt']); eq(names(g, 'library', 0), ['Negate', 'Counterspell', 'Lightning Bolt', 'Tarmogoyf']);
  });
  await C('Duress', 'target opponent reveals their hand; you choose a noncreature, nonland card; they discard it', () => {
    const g = game({ p0: { hand: ['Duress'], battlefield: ['Swamp'] }, p1: { hand: ['Forest', 'Tarmogoyf', 'Counterspell', 'Rest in Peace'] } });
    let offered, tg;
    castAndResolve(g, 0, 'Duress', both({ chooseTargets: (g2, q) => { tg = q.options; return [{ player: 1 }]; }, chooseCards: (g2, q) => { offered = q.from.map(x => g2.obj[x].card).sort(); return [find(g2, 'Counterspell', 1, 'hand')]; } }));
    eq(tg, [{ player: 1 }], 'only an opponent'); eq(offered, ['Counterspell', 'Rest in Peace']); eq(names(g, 'graveyard', 1), ['Counterspell']);
  });
  await C('Inquisition of Kozilek', 'you choose a nonland card with mana value 3 or less', () => {
    const g = game({ p0: { hand: ['Inquisition of Kozilek'], battlefield: ['Swamp'] }, p1: { hand: ['Forest', 'Tarmogoyf', 'Cryptic Command', 'Oko, Thief of Crowns'] } });
    let offered;
    castAndResolve(g, 0, 'Inquisition of Kozilek', both({ chooseTargets: [{ player: 1 }], chooseCards: (g2, q) => { offered = q.from.map(x => g2.obj[x].card).sort(); return [find(g2, 'Oko, Thief of Crowns', 1, 'hand')]; } }));
    eq(offered, ['Oko, Thief of Crowns', 'Tarmogoyf']); eq(names(g, 'graveyard', 1), ['Oko, Thief of Crowns']);
  });
  await C('Celestial Purge', 'exiles a black or red permanent only', () => {
    const g = game({ p0: { hand: ['Celestial Purge'], battlefield: lands('Plains', 2) }, p1: { battlefield: ['Tarmogoyf', 'Orcish Bowmasters', 'Ragavan, Nimble Pilferer', 'Swamp'] } });
    let offered;
    castAndResolve(g, 0, 'Celestial Purge', both({ chooseTargets: (g2, q) => { offered = q.options.map(x => g2.obj[x.obj].card).sort(); return [{ obj: find(g2, 'Ragavan, Nimble Pilferer', 1, 'battlefield') }]; } }));
    eq(offered, ['Orcish Bowmasters', 'Ragavan, Nimble Pilferer'], 'a land has no color'); eq(names(g, 'exile', 1), ['Ragavan, Nimble Pilferer']);
  });
  await C('Erode', 'destroys a creature or planeswalker; its controller may find a basic land, tapped, then shuffle; if they don\'t search, no shuffle', () => {
    const g = game({ p0: { hand: ['Erode'], battlefield: ['Plains'] }, p1: { battlefield: ['Tarmogoyf'], library: ['Stomping Ground', 'Forest', 'Opt'] } });
    let who, offered;
    castAndResolve(g, 0, 'Erode', both({ chooseTargets: [{ obj: find(g, 'Tarmogoyf', 1, 'battlefield') }] }, { yesNo: (g2, q) => { who = q.who; return true; }, chooseCards: (g2, q) => { offered = q.from.map(x => g2.obj[x].card); return q.from.slice(0, 1); } }));
    eq(who, 1, 'its controller decides'); eq(offered, ['Forest'], 'basic lands only'); eq(names(g, 'graveyard', 1), ['Tarmogoyf']);
    const f = find(g, 'Forest', 1, 'battlefield'); ok(g.obj[f].tapped && g.obj[f].controller === 1, 'the land'); eq(E.events(g, 'shuffle').length, 1);
    const g2 = game({ p0: { hand: ['Erode'], battlefield: ['Plains'] }, p1: { battlefield: ['Tarmogoyf'], library: ['Forest'] } });
    castAndResolve(g2, 0, 'Erode', both({ chooseTargets: [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }] }, { yesNo: false }));
    eq(E.events(g2, 'shuffle').length, 0); eq(names(g2, 'library', 1), ['Forest']);
  });
  await C('Strategic Betrayal', 'the opponent chooses a creature they control (not targeted, so hexproof doesn\'t stop it) and exiles it with their graveyard', () => {
    const g = game({ p0: { hand: ['Strategic Betrayal'], battlefield: lands('Swamp', 2) }, p1: { battlefield: ['Tarmogoyf', 'Orcish Bowmasters'], graveyard: ['Lightning Bolt', 'Forest'] } });
    g.effects.push({ layer: '6', ids: [find(g, 'Tarmogoyf', 1, 'battlefield')], op: { addAbilities: [{ kind: 'keyword', name: 'hexproof' }] }, ts: ++g.ts });
    let who;
    castAndResolve(g, 0, 'Strategic Betrayal', both({ chooseTargets: [{ player: 1 }] }, { chooseCards: (g2, q) => { who = q.who; return [find(g2, 'Tarmogoyf', 1, 'battlefield')]; } }));
    eq(who, 1); eq(names(g, 'exile', 1).sort(), ['Forest', 'Lightning Bolt', 'Tarmogoyf']); eq(onField(g, 1), ['Orcish Bowmasters']);
  });
  await C('Meltdown', 'destroys each artifact with mana value X or less (X fixed as it resolves), and only artifacts', () => {
    const g = game({ p0: { hand: ['Meltdown'], battlefield: lands('Mountain', 3) }, p1: { battlefield: ['Trinisphere', 'Damping Sphere', 'Tormod\'s Crypt', 'Tarmogoyf'] } });
    castAndResolve(g, 0, 'Meltdown', both({ chooseX: 2 }));
    eq(names(g, 'graveyard', 1).sort(), ['Damping Sphere', 'Tormod\'s Crypt']); eq(onField(g, 1), ['Tarmogoyf', 'Trinisphere']);
  });
  await C('Abandoned Air Temple', 'enters tapped unless you control a basic land; {3}{W},{T}: a +1/+1 counter on each creature you control, not on others', () => {
    const g = game({ p0: { hand: ['Abandoned Air Temple'], battlefield: ['Stomping Ground'] } });
    ok(g.obj[playLand(g, 0, 'Abandoned Air Temple', both())].tapped, 'untapped without a basic land');
    const g2 = game({ p0: { hand: ['Abandoned Air Temple'], battlefield: lands('Plains', 4).concat(['Tarmogoyf', 'Llanowar Elves']) }, p1: { battlefield: ['Orcish Bowmasters'] } });
    const t = playLand(g2, 0, 'Abandoned Air Temple', both()); ok(!g2.obj[t].tapped, 'tapped with a basic land');
    g2.turn.priority = 0; const r = E.run(g2, E.activate(g2, 0, t, 2), both()); ok(r.ok, r.why); E.run(g2, E.priority(g2), both());
    eq(g2.obj[find(g2, 'Tarmogoyf', 0, 'battlefield')].counters['+1/+1'], 1); eq(g2.obj[find(g2, 'Llanowar Elves', 0, 'battlefield')].counters['+1/+1'], 1);
    eq(g2.obj[find(g2, 'Orcish Bowmasters', 1, 'battlefield')].counters['+1/+1'] || 0, 0);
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
