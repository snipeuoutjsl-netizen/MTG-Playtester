// The release bar: the 100 most played cards in Standard and in Modern (../top-cards.js). Each card counts as proven only when a test here
// (or in cards.test.js / cards-part2.test.js) plays it and the result matches its Oracle text and the Comprehensive Rules.
// The engine learns wordings and rules, never single cards: a family of cards that share a wording is tested card by card.
const { E, def, game, find, names, player, castAndResolve, castId, steps, T, eq, ok } = require('./harness');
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

  // ---------- batch 3: costs, dies, kicker, "instead", rebound ----------
  const actIdx = (g, id, pred = () => true) => E.chars(g, id).abilities.find(a => a.kind === 'activated' && pred(a)).idx;
  const activate = (g, p, id, d) => { g.turn.priority = p; const r = E.run(g, E.activate(g, p, id, actIdx(g, id, a => !a.mana)), d); ok(r.ok, 'activation refused: ' + r.why); E.run(g, E.priority(g), d); return r; };
  // The next turn begins (player p's) and its upkeep is run, as playTurn does.
  const upkeepOf = (g, p, d) => { g.turn.n++; g.turn.active = p; g.players[p].lastTurnStart = g.turn.n; E.logEvent(g, { type: 'turn', player: p }); const k = E.STEPS.findIndex(x => x[1] === 'upkeep'); steps(g, k, k, d); };
  const payWithLife = k => (g2, q) => Object.assign(E.planPayment(g2, q.who, q.cost.filter(x => !/\/P$/.test(x)).concat(q.cost.filter(x => /\/P$/.test(x)).slice(k))), { phyrexianLife: k });
  const payIt = (g2, q) => Object.assign({ pay: true }, E.planPayment(g2, q.who, q.cost));

  await C('Goblin Bombardment', '"Sacrifice a creature:" a cost paid by sacrificing one you choose (601.2h); without a creature it can\'t be activated', () => {
    const g0 = game({ p0: { battlefield: ['Goblin Bombardment'] } });
    ok(!E.actions(g0, 0).some(a => a.act === 'activate'), 'activated with no creature to sacrifice');
    const g = game({ p0: { battlefield: ['Goblin Bombardment', 'Llanowar Elves', 'Tarmogoyf'] } });
    let offered;
    activate(g, 0, find(g, 'Goblin Bombardment', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }], chooseCards: (g2, q) => { offered = q.from.map(x => g2.obj[x].card).sort(); return [find(g2, 'Llanowar Elves', 0, 'battlefield')]; } }));
    eq(offered, ['Llanowar Elves', 'Tarmogoyf']); eq(names(g, 'graveyard', 0), ['Llanowar Elves']); eq(g.players[1].life, 19);
  });
  await C('Umbral Collar Zealot', '"Sacrifice another creature or artifact": not itself, not a land; then surveil 1', () => {
    const g = game({ p0: { battlefield: ['Umbral Collar Zealot', 'Llanowar Elves', 'Tormod\'s Crypt', 'Swamp'], library: ['Opt', 'Brainstorm'] } });
    let offered, step = 0;
    activate(g, 0, find(g, 'Umbral Collar Zealot', 0, 'battlefield'), both({ chooseCards: (g2, q) => { step++; if (step === 1) { offered = q.from.map(x => g2.obj[x].card).sort(); return [find(g2, 'Tormod\'s Crypt', 0, 'battlefield')]; } return q.from.slice(); } }));
    eq(offered, ['Llanowar Elves', 'Tormod\'s Crypt']); eq(names(g, 'graveyard', 0).sort(), ['Opt', 'Tormod\'s Crypt']); eq(names(g, 'library', 0), ['Brainstorm']);
  });
  await C('Greedy Freebooter', 'when it dies: scry 1 and create a Treasure token (700.4); exiled, it doesn\'t die', () => {
    const g = game({ p0: { battlefield: ['Greedy Freebooter'], library: ['Opt', 'Brainstorm'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    castId(g, 1, find(g, 'Lightning Bolt', 1, 'hand'), both({ chooseCards: (g2, q) => q.from.slice() }, { chooseTargets: [{ obj: find(g, 'Greedy Freebooter', 0, 'battlefield') }] }));
    eq(names(g, 'graveyard', 0), ['Greedy Freebooter']); eq(E.permanents(g).filter(o => o.controller === 0).length, 1, 'only the Treasure'); ok(E.permanents(g).some(o => o.controller === 0 && o.token && o.token.name === 'Treasure Token'), 'no Treasure');
    eq(names(g, 'library', 0), ['Brainstorm', 'Opt'], 'scry put Opt on the bottom');
    const g2 = game({ p0: { battlefield: ['Greedy Freebooter'] }, p1: { hand: ['Celestial Purge'], battlefield: lands('Plains', 2) } });
    castId(g2, 1, find(g2, 'Celestial Purge', 1, 'hand'), both({}, { chooseTargets: [{ obj: find(g2, 'Greedy Freebooter', 0, 'battlefield') }] }));
    eq(E.permanents(g2).filter(o => o.controller === 0).length, 0, 'a Treasure came from an exiled creature');
  });
  await C('Tormod\'s Crypt', '{T}, sacrifice it: exile target player\'s graveyard', () => {
    const g = game({ p0: { battlefield: ['Tormod\'s Crypt'], graveyard: ['Opt'] }, p1: { graveyard: ['Lightning Bolt', 'Forest'] } });
    activate(g, 0, find(g, 'Tormod\'s Crypt', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }] }));
    eq(names(g, 'exile', 1).sort(), ['Forest', 'Lightning Bolt']); eq(names(g, 'graveyard', 0).sort(), ['Opt', 'Tormod\'s Crypt']);
  });
  await C('Nihil Spellbomb', 'exiles target player\'s graveyard; when it goes to a graveyard from the battlefield you may pay {B}, and if you do you draw', () => {
    const g = game({ p0: { battlefield: ['Nihil Spellbomb', 'Swamp'], library: ['Opt'] }, p1: { graveyard: ['Lightning Bolt'] } });
    activate(g, 0, find(g, 'Nihil Spellbomb', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }], payOptional: payIt }));
    eq(names(g, 'exile', 1), ['Lightning Bolt']); eq(names(g, 'hand', 0), ['Opt'], 'paid {B}, drew');
    const g2 = game({ p0: { battlefield: ['Nihil Spellbomb', 'Swamp'], library: ['Opt'] } });
    activate(g2, 0, find(g2, 'Nihil Spellbomb', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }] }));
    eq(names(g2, 'hand', 0), [], 'drew without paying');
  });
  await C('Mishra\'s Bauble', 'you look at the top card of target player\'s library; you draw at the beginning of the next turn\'s upkeep, not before', () => {
    const g = game({ p0: { battlefield: ['Mishra\'s Bauble'], library: ['Opt'] }, p1: { library: ['Tarmogoyf'] } });
    const top = find(g, 'Tarmogoyf', 1, 'library');
    activate(g, 0, find(g, 'Mishra\'s Bauble', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }] }));
    ok(g.obj[top].seen.includes(0), 'you didn\'t see it'); eq(names(g, 'hand', 0), [], 'drew at once');
    upkeepOf(g, 1, both()); eq(names(g, 'hand', 0), ['Opt'], 'drew in the next turn\'s upkeep');
  });
  await C('Burst Lightning', 'kicker is a choice made as it is cast (601.2b); kicked it deals 4 instead of 2 to the same target', () => {
    const g = game({ p0: { hand: ['Burst Lightning'], battlefield: lands('Mountain', 5) } });
    castAndResolve(g, 0, 'Burst Lightning', both({ yesNo: false, chooseTargets: [{ player: 1 }] })); eq(g.players[1].life, 18);
    const g2 = game({ p0: { hand: ['Burst Lightning'], battlefield: lands('Mountain', 5) } });
    castAndResolve(g2, 0, 'Burst Lightning', both({ yesNo: true, chooseTargets: [{ player: 1 }] })); eq(g2.players[1].life, 16); eq(onField(g2, 0).length, 5);
    ok(E.permanents(g2).filter(o => o.tapped).length === 5, 'the kicker cost wasn\'t paid');
    const g3 = game({ p0: { hand: ['Burst Lightning'], battlefield: ['Mountain'] } });
    g3.turn.priority = 0; ok(!E.run(g3, E.cast(g3, 0, find(g3, 'Burst Lightning', 0, 'hand')), both({ yesNo: true, chooseTargets: [{ player: 1 }] })).ok, 'kicked without the mana');
  });
  await C('Consult the Star Charts', 'look at the top X cards (X = lands you control); one into your hand, two if kicked; the rest on the bottom in a random order', () => {
    const lib = ['Opt', 'Brainstorm', 'Tarmogoyf', 'Negate', 'Annul'];
    const g = game({ p0: { hand: ['Consult the Star Charts'], battlefield: lands('Island', 3), library: lib } });
    let seen;
    castAndResolve(g, 0, 'Consult the Star Charts', both({ yesNo: false, chooseCards: (g2, q) => { seen = q.from.map(x => g2.obj[x].card); return [find(g2, 'Brainstorm', 0, 'library')]; } }));
    eq(seen, ['Opt', 'Brainstorm', 'Tarmogoyf']); eq(names(g, 'hand', 0), ['Brainstorm']); eq(names(g, 'library', 0).slice(0, 2), ['Negate', 'Annul']); eq(names(g, 'library', 0).slice(2).sort(), ['Opt', 'Tarmogoyf']);
    const g2 = game({ p0: { hand: ['Consult the Star Charts'], battlefield: lands('Island', 4), library: lib } });
    castAndResolve(g2, 0, 'Consult the Star Charts', both({ yesNo: true, chooseCards: (g3, q) => { eq(q.from.length, 4, 'four lands, four cards'); eq(q.min, 2); return q.from.slice(1, 3); } }));
    eq(names(g2, 'hand', 0).sort(), ['Brainstorm', 'Tarmogoyf']); eq(names(g2, 'library', 0)[0], 'Annul');
  });
  await C('Orim\'s Chant', 'target player can\'t cast spells this turn; kicked, creatures can\'t attack this turn either', () => {
    const g = game({ p0: { hand: ['Orim\'s Chant'], battlefield: lands('Plains', 2).concat(['Leatherback Baloth']) }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    ok(E.castOptions(g, 1).length === 1, 'Bolt can be cast before');
    castAndResolve(g, 0, 'Orim\'s Chant', both({ yesNo: false, chooseTargets: [{ player: 1 }] }));
    eq(E.castOptions(g, 1).length, 0, 'player 1 can still cast'); ok(E.canAttack(g, g.obj[find(g, 'Leatherback Baloth', 0, 'battlefield')]), 'unkicked, creatures can\'t attack');
    const g2 = game({ p0: { hand: ['Orim\'s Chant'], battlefield: lands('Plains', 2).concat(['Leatherback Baloth']) } });
    castAndResolve(g2, 0, 'Orim\'s Chant', both({ yesNo: true, chooseTargets: [{ player: 1 }] }));
    ok(!E.canAttack(g2, g2.obj[find(g2, 'Leatherback Baloth', 0, 'battlefield')]), 'kicked, a creature could attack');
    ok(g2.effects.filter(e => e.cantCast || e.rule === 'cantAttack').every(e => e.duration === 'eot'), 'the effects last only this turn');
  });
  await C('Fatal Push', 'destroys a creature with mana value 2 or less; with revolt, 4 or less instead (checked as it resolves)', () => {
    const mk = () => game({ p0: { hand: ['Fatal Push'], battlefield: ['Swamp', 'Tormod\'s Crypt'] }, p1: { battlefield: ['Tarmogoyf', 'Leatherback Baloth', 'Lowland Giant', 'Spined Wurm'] } });
    const push = (g, name) => castAndResolve(g, 0, 'Fatal Push', both({ chooseTargets: [{ obj: find(g, name, 1, 'battlefield') }] }));
    let g = mk(); push(g, 'Tarmogoyf'); eq(names(g, 'graveyard', 1), ['Tarmogoyf']);
    g = mk(); push(g, 'Leatherback Baloth'); eq(names(g, 'graveyard', 1), [], 'mana value 3 without revolt');
    g = mk(); activate(g, 0, find(g, 'Tormod\'s Crypt', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }] })); push(g, 'Lowland Giant'); eq(names(g, 'graveyard', 1), ['Lowland Giant'], 'revolt');
    g = mk(); activate(g, 0, find(g, 'Tormod\'s Crypt', 0, 'battlefield'), both({ chooseTargets: [{ player: 1 }] })); push(g, 'Spined Wurm'); eq(names(g, 'graveyard', 1), [], 'mana value 5');
  });
  await C('Test of Courage', 'choose one: exile target card from a graveyard and gain 2 life; or destroy target artifact or enchantment with mana value 3 or less (the modes\' names are flavor words, 207.2d)', () => {
    const g = game({ p0: { hand: ['Test of Courage'], battlefield: ['Forest'] }, p1: { graveyard: ['Lightning Bolt'] } });
    castAndResolve(g, 0, 'Test of Courage', both({ chooseModes: [0], chooseTargets: [{ obj: find(g, 'Lightning Bolt', 1, 'graveyard') }] }));
    eq(names(g, 'exile', 1), ['Lightning Bolt']); eq(g.players[0].life, 22);
    const g2 = game({ p0: { hand: ['Test of Courage'], battlefield: ['Forest'] }, p1: { battlefield: ['Rest in Peace', 'Mox Opal', 'Tarmogoyf', 'Blood Moon'] } });
    let offered;
    castAndResolve(g2, 0, 'Test of Courage', both({ chooseModes: [1], chooseTargets: (g3, q) => { offered = q.options.map(x => g3.obj[x.obj].card).sort(); return [{ obj: find(g3, 'Rest in Peace', 1, 'battlefield') }]; } }));
    eq(offered, ['Blood Moon', 'Mox Opal', 'Rest in Peace']); eq(names(g2, 'exile', 1), ['Rest in Peace'], 'its own replacement exiles it as it would go to the graveyard (614.1a)');
  });
  await C('Daydream', 'exile your creature, then return that card with a +1/+1 counter on it: a new object (400.7), damage gone; flashback {2}{W}', () => {
    const g = game({ p0: { hand: ['Daydream'], battlefield: ['Plains', 'Leatherback Baloth'], graveyard: [] } });
    const old = find(g, 'Leatherback Baloth', 0, 'battlefield'); g.obj[old].damage = 2;
    castAndResolve(g, 0, 'Daydream', both({ chooseTargets: [{ obj: old }] }));
    const nb = find(g, 'Leatherback Baloth', 0, 'battlefield'); ok(nb !== old, 'the same object'); eq(g.obj[nb].counters['+1/+1'], 1); eq(g.obj[nb].damage, 0); eq(names(g, 'graveyard', 0), ['Daydream']);
    const g2 = game({ p0: { battlefield: lands('Plains', 3).concat(['Leatherback Baloth']), graveyard: ['Daydream'] } });
    ok(E.castOptions(g2, 0).some(a => a.alt === 'flashback'), 'no flashback');
    castAndResolve(g2, 0, 'Daydream', both({ chooseTargets: [{ obj: find(g2, 'Leatherback Baloth', 0, 'battlefield') }] }), 0, 'flashback', 'graveyard');
    eq(names(g2, 'exile', 0), ['Daydream']);
  });
  await C('Ephemerate', 'flickers your creature (its enters ability triggers again); rebound: exiled, cast again for free at your next upkeep, then to the graveyard (702.88a)', () => {
    const g = game({ p0: { hand: ['Ephemerate'], battlefield: ['Plains', 'Orcish Bowmasters'] } });
    const tg = (g2, q) => (q.filter.kind === 'any' ? [{ player: 1 }] : [{ obj: find(g2, 'Orcish Bowmasters', 0, 'battlefield') }]);
    castAndResolve(g, 0, 'Ephemerate', both({ chooseTargets: tg }));
    eq(g.players[1].life, 19, 'Bowmasters entered again'); eq(names(g, 'exile', 0), ['Ephemerate']); eq(names(g, 'graveyard', 0), []);
    upkeepOf(g, 1, both({ chooseTargets: tg })); eq(names(g, 'exile', 0), ['Ephemerate'], 'cast in an opponent\'s upkeep');
    upkeepOf(g, 0, both({ chooseTargets: tg, yesNo: true }));
    eq(g.players[1].life, 18, 'rebound cast'); eq(names(g, 'graveyard', 0), ['Ephemerate']); eq(names(g, 'exile', 0), []);
    const g2 = game({ p0: { battlefield: ['Plains', 'Orcish Bowmasters'], graveyard: ['Ephemerate'] } });
    ok(!E.castOptions(g2, 0).length, 'cast from the graveyard');
  });
  await C('Mox Opal', 'metalcraft (an ability word, 207.2c): taps for any color only while you control three or more artifacts, itself included', () => {
    const g = game({ p0: { battlefield: ['Mox Opal', 'Tormod\'s Crypt'] } });
    eq(colorsFrom(g, 0, find(g, 'Mox Opal', 0, 'battlefield')), [], 'two artifacts');
    const g2 = game({ p0: { battlefield: ['Mox Opal', 'Tormod\'s Crypt', 'Mishra\'s Bauble'] } });
    eq(colorsFrom(g2, 0, find(g2, 'Mox Opal', 0, 'battlefield')), ['B', 'G', 'R', 'U', 'W']);
  });
  await C('Starting Town', 'enters untapped on your first, second or third turn of the game, tapped after; {T}, pay 1 life: any color', () => {
    const mk = n => { const g = game({ p0: { hand: ['Starting Town'] } }); for (let k = 0; k < n; k++) E.logEvent(g, { type: 'turn', player: 0 }); return g; };
    let g = mk(3); ok(!g.obj[playLand(g, 0, 'Starting Town', both())].tapped, 'tapped on turn 3');
    g = mk(4); ok(g.obj[playLand(g, 0, 'Starting Town', both())].tapped, 'untapped on turn 4');
    g = mk(1); const t = playLand(g, 0, 'Starting Town', both()); eq(colorsFrom(g, 0, t), ['B', 'C', 'G', 'R', 'U', 'W']);
  });
  await C('Dismember', 'each {B/P} is paid with {B} or 2 life (107.4f); target creature gets -5/-5 until end of turn', () => {
    const g = game({ p0: { hand: ['Dismember'], battlefield: ['Swamp'] }, p1: { battlefield: ['Spined Wurm'] } });
    castAndResolve(g, 0, 'Dismember', both({ pay: payWithLife(2), chooseTargets: [{ obj: find(g, 'Spined Wurm', 1, 'battlefield') }] }));
    eq(g.players[0].life, 16); eq(names(g, 'graveyard', 1), ['Spined Wurm']);
    const g2 = game({ p0: { hand: ['Dismember'], battlefield: lands('Swamp', 3) }, p1: { battlefield: ['Spined Wurm'] } });
    castAndResolve(g2, 0, 'Dismember', both({ chooseTargets: [{ obj: find(g2, 'Spined Wurm', 1, 'battlefield') }] }));
    eq(g2.players[0].life, 20); eq(names(g2, 'graveyard', 1), ['Spined Wurm']); eq(E.manaValue(def('Dismember').faces[0].cost), 3);
    const g3 = game({ p0: { hand: ['Dismember'], battlefield: ['Swamp'], life: 3 } });
    g3.turn.priority = 0; ok(!E.run(g3, E.cast(g3, 0, find(g3, 'Dismember', 0, 'hand')), both({ pay: payWithLife(2), chooseTargets: (g4, q) => q.options.slice(0, 1) })).ok, 'paid 4 life with 3');
  });

  // ---------- batch 4: alternative and additional costs, converge, energy, prowess, delirium ----------
  const cardsOf = (g, q) => q.from.map(x => g.obj[x].card).sort();
  // Player `by` casts a spell and leaves it on the stack.
  const castOnly = (g, by, name, d, alt = null) => { g.turn.priority = by; const r = E.run(g, E.cast(g, by, find(g, name, by, 'hand'), 0, alt), d); ok(r.ok, name + ' cast refused: ' + r.why); return r.id; };

  await C('Force of Negation', 'on another player\'s turn, exiling a blue card from hand pays for it (118.9); counters a noncreature spell and exiles it; not on your own turn', () => {
    const mk = active => game({ active, p0: { hand: ['Force of Negation', 'Opt', 'Lightning Bolt'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    const g = mk(1), bolt = castOnly(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ player: 0 }] }));
    let offered; const d = both({ chooseTargets: [{ obj: bolt }], chooseCards: (g2, q) => { offered = cardsOf(g2, q); return q.from.slice(0, 1); } });
    castOnly(g, 0, 'Force of Negation', d, 'altCost'); E.run(g, E.priority(g), d);
    eq(offered, ['Opt'], 'blue cards only'); eq(names(g, 'exile').sort(), ['Lightning Bolt', 'Opt'], 'the countered spell is exiled too'); eq(g.players[0].life, 20);
    ok(!E.castOptions(mk(0), 0).some(a => a.alt === 'altCost'), 'the other cost was offered on your own turn');
  });
  await C('Force of Vigor', 'the same cost with a green card; destroys up to two target artifacts and/or enchantments', () => {
    const g = game({ active: 1, p0: { hand: ['Force of Vigor', 'Llanowar Elves'] }, p1: { battlefield: ['Mox Opal', 'Blood Moon', 'Tarmogoyf', 'Springleaf Drum'] } });
    let offered; const d = both({ chooseTargets: (g2, q) => { offered = q.options.map(x => g2.obj[x.obj].card).sort(); eq([q.min, q.max], [0, 2]); return ['Mox Opal', 'Blood Moon'].map(n => ({ obj: find(g2, n, 1, 'battlefield') })); } });
    castOnly(g, 0, 'Force of Vigor', d, 'altCost'); E.run(g, E.priority(g), d);
    eq(offered, ['Blood Moon', 'Mox Opal', 'Springleaf Drum']); eq(names(g, 'graveyard', 1).sort(), ['Blood Moon', 'Mox Opal']); eq(names(g, 'exile', 0), ['Llanowar Elves']);
  });
  await C('Bitter Triumph', 'costs a discarded card or 3 life on top of its mana (118.8), your choice; with neither it can\'t be cast', () => {
    const mk = (hand, life) => game({ p0: { hand: ['Bitter Triumph'].concat(hand), battlefield: lands('Swamp', 2), life }, p1: { battlefield: ['Spined Wurm'] } });
    const d = pick => both({ chooseCost: pick, chooseTargets: (g2, q) => q.options.slice(0, 1) });
    let g = mk(['Opt'], 20); castAndResolve(g, 0, 'Bitter Triumph', d(0)); eq(g.players[0].life, 20); eq(names(g, 'graveyard', 0).sort(), ['Bitter Triumph', 'Opt']); eq(names(g, 'graveyard', 1), ['Spined Wurm']);
    g = mk(['Opt'], 20); castAndResolve(g, 0, 'Bitter Triumph', d(1)); eq(g.players[0].life, 17); eq(names(g, 'hand', 0), ['Opt']);
    eq(E.castOptions(mk([], 2), 0).length, 0, 'no other card and 2 life');
  });
  const tapFor = (g, src, pick) => { let offered; const m = E.manaAbilities(g, 0).find(x => x.id === src); if (!m) return null; E.run(g, E.activateManaAbility(g, 0, src, m.idx, 'U'), both({ chooseCards: (g2, q) => { offered = cardsOf(g2, q); return [find(g2, pick, 0, 'battlefield')]; } })); return offered; };
  await C('Springleaf Drum', '{T}, tap an untapped creature: one mana of any color; a creature that just came under your control will do (302.6)', () => {
    const g = game({ p0: { battlefield: ['Springleaf Drum', 'Tarmogoyf', 'Forest'] } }), goyf = find(g, 'Tarmogoyf', 0, 'battlefield'); g.obj[goyf].controlSince = 99;
    eq(tapFor(g, find(g, 'Springleaf Drum', 0, 'battlefield'), 'Tarmogoyf'), ['Tarmogoyf']); ok(g.obj[goyf].tapped, 'the creature isn\'t tapped'); eq(g.players[0].pool.U, 1);
    const g2 = game({ p0: { battlefield: ['Springleaf Drum', 'Forest'] } }); eq(tapFor(g2, find(g2, 'Springleaf Drum', 0, 'battlefield')), null, 'without a creature');
  });
  await C('Gene Pollinator', '{T}, tap another untapped permanent: one mana of any color; it can\'t tap itself for both', () => {
    const g = game({ p0: { battlefield: ['Gene Pollinator', 'Forest'] } });
    eq(tapFor(g, find(g, 'Gene Pollinator', 0, 'battlefield'), 'Forest'), ['Forest']); eq(g.players[0].pool.U, 1); ok(g.obj[find(g, 'Forest', 0, 'battlefield')].tapped, 'Forest untapped');
    const g2 = game({ p0: { battlefield: ['Gene Pollinator'] } }); eq(tapFor(g2, find(g2, 'Gene Pollinator', 0, 'battlefield')), null, 'alone');
  });
  await C('Prismatic Ending', 'converge: exiles the permanent only if its mana value is at most the number of colors of mana spent', () => {
    const run = (field, x, target) => { const g = game({ p0: { hand: ['Prismatic Ending'], battlefield: field }, p1: { battlefield: ['Tarmogoyf', 'Leatherback Baloth', 'Forest'] } }); castAndResolve(g, 0, 'Prismatic Ending', both({ chooseX: x, chooseTargets: (g2, q) => { ok(!q.options.some(o => g2.obj[o.obj].card === 'Forest'), 'a land was offered'); return [{ obj: find(g2, target, 1, 'battlefield') }]; } })); return names(g, 'exile', 1); };
    eq(run(['Plains', 'Island'], 1, 'Tarmogoyf'), ['Tarmogoyf'], 'two colors'); eq(run(['Plains', 'Plains'], 1, 'Tarmogoyf'), [], 'one color, X = 1'); eq(run(['Plains', 'Island'], 1, 'Leatherback Baloth'), [], 'mana value 3');
  });
  await C('Together as One', 'X = colors of mana spent (colorless doesn\'t count): target player draws X, X damage to any target, you gain X', () => {
    const g = game({ p0: { hand: ['Together as One'], battlefield: ['Plains', 'Island', 'Swamp', 'Wastes', 'Wastes', 'Wastes'], library: ['Opt', 'Negate', 'Annul', 'Duress'] } });
    castAndResolve(g, 0, 'Together as One', both({ chooseTargets: (g2, q) => [{ player: q.filter.kind === 'any' ? 1 : 0 }] }));
    eq(names(g, 'hand', 0).length, 3); eq(g.players[1].life, 17); eq(g.players[0].life, 23);
  });
  await C('Unholy Heat', '2 damage; with delirium (four card types among cards in your graveyard) 6 instead', () => {
    const run = gy => { const g = game({ p0: { hand: ['Unholy Heat'], battlefield: ['Mountain'], graveyard: gy }, p1: { battlefield: ['Spined Wurm'] } }); const w = find(g, 'Spined Wurm', 1, 'battlefield'); castAndResolve(g, 0, 'Unholy Heat', both({ chooseTargets: [{ obj: w }] })); return g.obj[w] ? g.obj[w].damage : 'dead'; };
    eq(run(['Opt', 'Duress', 'Forest']), 2, 'three types'); eq(run(['Opt', 'Duress', 'Forest', 'Tarmogoyf']), 'dead', 'four types, 6 damage to a 5/4');
  });
  await C('Day of Black Sun', 'creatures with mana value X or less lose all abilities, then those creatures are destroyed: an indestructible one too', () => {
    const g = game({ p0: { hand: ['Day of Black Sun'], battlefield: lands('Swamp', 4) }, p1: { battlefield: ['Tarmogoyf', 'Llanowar Elves', 'Leatherback Baloth', 'Mox Opal'] } });
    g.effects.push({ layer: '6', ids: [find(g, 'Llanowar Elves', 1, 'battlefield')], op: { addAbilities: [{ kind: 'keyword', name: 'indestructible' }] }, ts: ++g.ts });
    castAndResolve(g, 0, 'Day of Black Sun', both({ chooseX: 2 })); eq(names(g, 'graveyard', 1).sort(), ['Llanowar Elves', 'Tarmogoyf']); eq(onField(g, 1), ['Leatherback Baloth', 'Mox Opal']);
  });
  await C('Galvanic Discharge', 'you get {E}{E}{E}, then may pay any amount of {E}; that much damage to the target (107.14)', () => {
    const run = pay => { const g = game({ p0: { hand: ['Galvanic Discharge'], battlefield: ['Mountain'] }, p1: { battlefield: ['Spined Wurm'] } }); const w = find(g, 'Spined Wurm', 1, 'battlefield'); castAndResolve(g, 0, 'Galvanic Discharge', both({ chooseTargets: [{ obj: w }], chooseNumber: (g2, q) => { eq([q.min, q.max], [0, 3]); return pay; } })); return [g.obj[w].damage, g.players[0].energy]; };
    eq(run(3), [3, 0]); eq(run(0), [0, 3]); eq(run(1), [1, 2]);
  });
  await C('Wrath of the Skies', 'X energy, pay any amount of all you have; destroys artifacts, creatures and enchantments with mana value up to the amount paid', () => {
    const g = game({ p0: { hand: ['Wrath of the Skies'], battlefield: lands('Plains', 3) }, p1: { battlefield: ['Mox Opal', 'Tarmogoyf', 'Blood Moon', 'Leatherback Baloth', 'Oko, Thief of Crowns', 'Forest'] } }); g.players[0].energy = 1;
    castAndResolve(g, 0, 'Wrath of the Skies', both({ chooseX: 1, chooseNumber: (g2, q) => { eq(q.max, 2, 'X plus what you had'); return 2; } }));
    eq(names(g, 'graveyard', 1).sort(), ['Mox Opal', 'Tarmogoyf']); eq(onField(g, 1), ['Blood Moon', 'Forest', 'Leatherback Baloth', 'Oko, Thief of Crowns']); eq(g.players[0].energy, 0);
  });
  await C('Jeskai Revelation', 'returns a spell or a permanent to hand, 4 damage, two Monks with prowess (702.108), draw two, gain 4', () => {
    const lands7 = lands('Island', 4).concat(['Mountain', 'Plains', 'Plains']);
    const g = game({ active: 1, p0: { hand: ['Jeskai Revelation', 'Opt'], battlefield: lands7.concat(['Island']), library: ['Negate', 'Annul', 'Duress'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain', 'Tarmogoyf'] } });
    const bolt = castOnly(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ player: 0 }] }));
    const d = both({ chooseTargets: (g2, q) => { if (q.filter.kind === 'any') return [{ player: 1 }]; ok(q.options.some(o => o.obj === bolt) && q.options.some(o => g2.obj[o.obj].card === 'Tarmogoyf'), 'spells and permanents'); return [{ obj: bolt }]; } });
    castOnly(g, 0, 'Jeskai Revelation', d); E.run(g, E.priority(g), d);
    eq(names(g, 'hand', 1), ['Lightning Bolt']); eq(g.players[1].life, 16); eq(g.players[0].life, 24); eq(names(g, 'hand', 0).sort(), ['Annul', 'Negate', 'Opt']);
    const monks = E.permanents(g).filter(o => o.controller === 0 && o.token); eq(monks.length, 2);
    castOnly(g, 0, 'Opt', both()); E.run(g, E.priority(g), both()); eq(monks.map(o => [E.chars(g, o.id).power, E.chars(g, o.id).toughness]), [[2, 2], [2, 2]], 'prowess on a noncreature spell');
    const g2 = game({ p0: { hand: ['Llanowar Elves'], battlefield: ['Forest'] } }); E.run(g2, E.createTokens(g2, 0, def('Jeskai Revelation').faces[0].abilities[0].effect.find(x => x.t === 'createToken').token, 1), both());
    castAndResolve(g2, 0, 'Llanowar Elves', both()); const m = E.permanents(g2).find(o => o.token); eq(E.chars(g2, m.id).power, 1, 'prowess on a creature spell');
  });
  await C('Psychic Frog', 'draws on combat damage to a player or a planeswalker; discard a card: a +1/+1 counter; exile three cards from your graveyard: flying this turn', () => {
    const g = game({ p0: { battlefield: ['Psychic Frog'], hand: ['Opt'], graveyard: ['Negate', 'Annul'], library: ['Duress', 'Meltdown'] }, p1: { battlefield: ['Oko, Thief of Crowns', 'Spined Wurm'] } });
    const f = find(g, 'Psychic Frog', 0, 'battlefield'), idx = k => E.chars(g, f).abilities.find(a => a.kind === 'activated' && a.cost[k]).idx;
    const act = k => { g.turn.priority = 0; const r = E.run(g, E.activate(g, 0, f, idx(k)), both()); if (r.ok) E.run(g, E.priority(g), both()); return r.ok; };
    ok(!act('exileGraveyard'), 'exiled three cards from two'); ok(act('discard'), 'discard'); eq(g.obj[f].counters['+1/+1'], 1); eq(names(g, 'graveyard', 0).length, 3);
    ok(act('exileGraveyard'), 'exile three'); ok(E.hasKeyword(E.chars(g, f), 'flying'), 'no flying'); eq(names(g, 'exile', 0).length, 3);
    const hit = to => { const n = names(g, 'hand', 0).length; E.run(g, E.dealDamage(g, f, to, 1, { combat: true }), both()); E.run(g, E.priority(g), both()); return names(g, 'hand', 0).length - n; };
    eq(hit({ player: 1 }), 1, 'player'); eq(hit({ obj: find(g, 'Oko, Thief of Crowns', 1, 'battlefield') }), 1, 'planeswalker'); eq(hit({ obj: find(g, 'Spined Wurm', 1, 'battlefield') }), 0, 'creature');
  });
  await C('Endurance', 'enters: up to one target player puts their whole graveyard on the bottom of their library; evoke by exiling a green card, then sacrificed (702.74)', () => {
    const g = game({ p0: { hand: ['Endurance', 'Llanowar Elves'] }, p1: { graveyard: ['Lightning Bolt', 'Forest', 'Opt'], library: ['Negate'] } });
    castAndResolve(g, 0, 'Endurance', both({ chooseTargets: (g2, q) => { eq([q.min, q.max], [0, 1]); return [{ player: 1 }]; } }), 0, 'evoke');
    eq(names(g, 'graveyard', 1), []); eq(names(g, 'library', 1)[0], 'Negate'); eq(names(g, 'library', 1).slice(1).sort(), ['Forest', 'Lightning Bolt', 'Opt']); eq(names(g, 'exile', 0), ['Llanowar Elves']); eq(names(g, 'graveyard', 0), ['Endurance']);
    const g2 = game({ p0: { hand: ['Endurance'], battlefield: lands('Forest', 3) }, p1: { graveyard: ['Opt'] } });
    castAndResolve(g2, 0, 'Endurance', both({ chooseTargets: [] })); eq(names(g2, 'graveyard', 1), ['Opt'], 'no target chosen'); ok(onField(g2, 0).includes('Endurance'), 'it was sacrificed without evoke');
  });

  // ---------- batch 5: abilities from hand and graveyard, cost reductions, improvise, mill, "don't cause abilities to trigger" ----------
  // Activates the ability `pick` finds on a card in any zone and lets it resolve. Returns whether it could be activated.
  const useAbility = (g, p, id, pick, d) => { g.turn.priority = p; const a = E.chars(g, id).abilities.find(x => x.kind === 'activated' && pick(x)); const r = E.run(g, E.activate(g, p, id, a.idx), d); if (r.ok) E.run(g, E.priority(g), d); return r.ok; };
  const offers = (g, p, id) => { g.turn.priority = p; return E.actions(g, p).filter(a => a.id === id && a.act !== 'cast' && a.act !== 'land').length; };
  // A player who records each cost they're asked to pay.
  const costs = (list, more = {}) => Object.assign({ pay: (g, q) => { list.push(q.cost.join('')); return E.planPayment(g, q.who, q.cost); } }, more);

  await C('Torpor Orb', 'creatures entering don\'t cause abilities to trigger, their own or others\'; other permanents entering still do', () => {
    const run = orb => { const g = game({ p0: { hand: ['Dark Matter Manipulator'], battlefield: ['Swamp'], library: lands('Opt', 4) }, p1: { battlefield: orb ? ['Torpor Orb'] : [] } }); castAndResolve(g, 0, 'Dark Matter Manipulator', both()); return names(g, 'graveyard', 0).length; };
    eq(run(false), 3, 'without the Orb'); eq(run(true), 0, 'with the Orb');
    const g = game({ p0: { hand: ['Endurance', 'Llanowar Elves'], battlefield: ['Torpor Orb'] } });
    castAndResolve(g, 0, 'Endurance', both(), 0, 'evoke'); ok(onField(g, 0).includes('Endurance'), 'evoke\'s own trigger is stopped too, so it stays');
  });
  await C('Doorkeeper Thrull', 'artifacts and creatures entering don\'t cause abilities to trigger, itself included; flash and flying', () => {
    const g = game({ p0: { hand: ['Dark Matter Manipulator'], battlefield: ['Swamp', 'Doorkeeper Thrull'], library: lands('Opt', 4) } });
    castAndResolve(g, 0, 'Dark Matter Manipulator', both()); eq(names(g, 'graveyard', 0), []);
    const c = E.chars(g, find(g, 'Doorkeeper Thrull', 0, 'battlefield')); ok(E.hasKeyword(c, 'flying') && E.hasKeyword(c, 'flash')); eq([c.power, c.toughness], [1, 2]);
    const st = E.staticsWith(g, 'noEnterTriggers')[0].v; ok(E.inGroup(g, { types: ['artifact'] }, st, {}) && !E.inGroup(g, { types: ['enchantment'] }, st, {}), 'artifacts too, enchantments not');
  });
  await C('Clarion Conqueror', 'activated abilities of artifacts, creatures and planeswalkers can\'t be activated, mana abilities included; lands\' and cards\' in hand can', () => {
    const g = game({ p0: { battlefield: ['Clarion Conqueror', 'Llanowar Elves', 'Forest', 'Mox Opal', 'Oko, Thief of Crowns'], hand: ['Street Wraith'], library: ['Opt'] } });
    eq(E.manaAbilities(g, 0).map(m => g.obj[m.id].card), ['Forest']); for (const n of ['Llanowar Elves', 'Oko, Thief of Crowns']) eq(offers(g, 0, find(g, n, 0, 'battlefield')), 0, n);
    const oko = find(g, 'Oko, Thief of Crowns', 0, 'battlefield'); ok(!useAbility(g, 0, oko, a => a.cost.loyalty != null, both()), 'a loyalty ability was activated');
    ok(useAbility(g, 0, find(g, 'Street Wraith', 0, 'hand'), a => a.name === 'cycling', both()), 'cycling a creature card isn\'t an ability of a creature');
  });
  await C('Street Wraith', 'cycling—pay 2 life (702.29): discard it, draw a card, only from hand; swampwalk (702.14)', () => {
    const g = game({ p0: { hand: ['Street Wraith'], library: ['Opt'] } }), w = find(g, 'Street Wraith', 0, 'hand');
    eq(offers(g, 0, w), 1); ok(useAbility(g, 0, w, a => a.name === 'cycling', both())); eq(g.players[0].life, 18); eq(names(g, 'graveyard', 0), ['Street Wraith']); eq(names(g, 'hand', 0), ['Opt']);
    const g1 = game({ p0: { hand: ['Street Wraith'], life: 1, library: ['Opt'] } }); eq(offers(g1, 0, find(g1, 'Street Wraith', 0, 'hand')), 0, '1 life');
    const block = land => { const g2 = game({ p0: { battlefield: ['Street Wraith'] }, p1: { battlefield: [land, 'Spined Wurm'] } }), a = find(g2, 'Street Wraith', 0, 'battlefield'), b = find(g2, 'Spined Wurm', 1, 'battlefield'); eq(offers(g2, 0, a), 0, 'cycling from the battlefield');
      try { steps(g2, E.STEPS.findIndex(s => s[1] === 'declare attackers'), E.STEPS.findIndex(s => s[1] === 'declare blockers'), both({ declareAttackers: [{ id: a, defender: { player: 1 } }] }, { declareBlockers: [{ id: b, blocks: a }] })); return true; } catch (e) { if (!e.engine) throw e; return false; } };
    ok(block('Forest'), 'blocked without a Swamp'); ok(!block('Swamp'), 'blocked by a player with a Swamp'); ok(!block('Watery Grave'), 'a nonbasic Swamp counts');
  });
  await C('Otawara, Soaring City', 'channel from hand: discard it, return the target to its owner\'s hand; {1} less for each legendary creature you control; also a land for {U}', () => {
    const run = field => { const paid = [], g = game({ p0: { hand: ['Otawara, Soaring City'], battlefield: lands('Island', 4).concat(field) }, p1: { battlefield: ['Tarmogoyf', 'Forest'] } });
      ok(useAbility(g, 0, find(g, 'Otawara, Soaring City', 0, 'hand'), a => a.zone === 'hand', both(costs(paid, { chooseTargets: (g2, q) => { ok(!q.options.some(o => g2.obj[o.obj].card === 'Forest'), 'a land was offered'); return [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }]; } }))));
      eq(names(g, 'hand', 1), ['Tarmogoyf']); eq(names(g, 'graveyard', 0), ['Otawara, Soaring City']); return paid[0]; };
    eq(run([]), '3U'); eq(run(['Ragavan, Nimble Pilferer', 'Llanowar Elves']), '2U', 'one legendary creature');
    const g = game({ p0: { battlefield: ['Otawara, Soaring City'] } }), o = find(g, 'Otawara, Soaring City', 0, 'battlefield'); eq(colorsFrom(g, 0, o), ['U']); ok(!useAbility(g, 0, o, a => a.zone === 'hand', both()), 'channel from the battlefield');
  });
  await C('Boseiju, Who Endures', 'channel: destroys an opponent\'s artifact, enchantment or nonbasic land; that player may get a land with a basic land type', () => {
    const run = yes => { const g = game({ p0: { hand: ['Boseiju, Who Endures'], battlefield: ['Forest', 'Forest', 'Mox Opal'] }, p1: { battlefield: ['Mox Opal', 'Wastes', 'Tarmogoyf', 'Forest'], library: ['Wastes', 'Steam Vents', 'Opt'] } });
      let offered, found;
      ok(useAbility(g, 0, find(g, 'Boseiju, Who Endures', 0, 'hand'), a => a.zone === 'hand', both({ chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card); return q.options.slice(0, 1); } }, { yesNo: yes, chooseCards: (g2, q) => { found = cardsOf(g2, q); return q.from.slice(0, 1); } })));
      eq(offered, ['Mox Opal'], 'not your own, not basic lands, not creatures'); eq(names(g, 'graveyard', 1), ['Mox Opal']); return [found, onField(g, 1).includes('Steam Vents')]; };
    eq(run(true), [['Steam Vents'], true]); eq(run(false), [null, false]);
    const g = game({ p0: { hand: ['Boseiju, Who Endures'], battlefield: lands('Forest', 2) }, p1: { battlefield: ['Steam Vents', 'Blood Moon'] } }); let n = 0;
    useAbility(g, 0, find(g, 'Boseiju, Who Endures', 0, 'hand'), a => a.zone === 'hand', both({ chooseTargets: (g2, q) => { n = q.options.length; return q.options.slice(0, 1); } }, { yesNo: false })); eq(n, 2, 'a nonbasic land and an enchantment');
  });
  await C('Seasoned Pyromancer', 'discard two, then draw two; a 1/1 red Elemental for each nonland card discarded; from the graveyard {3}{R}{R}: two more', () => {
    const run = hand => { const g = game({ p0: { hand: ['Seasoned Pyromancer'].concat(hand), battlefield: lands('Mountain', 3), library: ['Annul', 'Negate', 'Duress'] } }); castAndResolve(g, 0, 'Seasoned Pyromancer', both()); return [names(g, 'hand', 0), E.permanents(g).filter(o => o.token).length]; };
    eq(run(['Opt', 'Forest']), [['Annul', 'Negate'], 1]); eq(run([]), [['Annul', 'Negate'], 0], 'an empty hand still draws two');
    const g = game({ p0: { graveyard: ['Seasoned Pyromancer'], battlefield: lands('Mountain', 5) } }), s = find(g, 'Seasoned Pyromancer', 0, 'graveyard'); eq(offers(g, 0, s), 1);
    ok(useAbility(g, 0, s, a => a.cost.exileSelf, both())); eq(names(g, 'exile', 0), ['Seasoned Pyromancer']); const t = E.permanents(g).filter(o => o.token).map(o => E.chars(g, o.id)); eq(t.map(c => [c.power, c.toughness, c.colors.join(), c.subtypes.join()]), [[1, 1, 'R', 'Elemental'], [1, 1, 'R', 'Elemental']]);
  });
  await C('Mystical Dispute', 'costs {2} less if it targets a blue spell (601.2f); counters unless its controller pays {3}', () => {
    const run = (spell, land, target) => { const paid = [], g = game({ active: 1, p0: { hand: ['Mystical Dispute'], battlefield: lands('Island', 3) }, p1: { hand: [spell], battlefield: [land] } }); const id = castOnly(g, 1, spell, both({}, { chooseTargets: target })), d = both(costs(paid, { chooseTargets: [{ obj: id }] })); castOnly(g, 0, 'Mystical Dispute', d); E.run(g, E.priority(g), d); eq(names(g, 'graveyard', 1), [spell]); eq(g.players[0].life, 20); return paid[0]; };
    eq(run('Opt', 'Island', []), 'U', 'a blue spell'); eq(run('Lightning Bolt', 'Mountain', [{ player: 0 }]), '2U', 'a red spell');
  });
  await C('Obsidian Charmaw', 'costs {1} less for each land your opponents control that could produce {C} (106.7); destroys an opponent\'s nonbasic land', () => {
    const paid = [], g = game({ p0: { hand: ['Obsidian Charmaw'], battlefield: lands('Mountain', 3).concat(['Wastes']) }, p1: { battlefield: ['Wastes', 'Wastes', 'Steam Vents', 'Forest'] } }); g.obj[find(g, 'Wastes', 1, 'battlefield')].tapped = true; let offered;
    castAndResolve(g, 0, 'Obsidian Charmaw', both(costs(paid, { chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card); return q.options; } })));
    eq(paid[0], '1RR', 'two Wastes, one of them tapped; not your own'); eq(offered, ['Steam Vents']); eq(names(g, 'graveyard', 1), ['Steam Vents']); ok(E.hasKeyword(E.chars(g, find(g, 'Obsidian Charmaw', 0, 'battlefield')), 'flying'));
  });
  await C('Metallic Rebuke', 'improvise: untapped artifacts can be tapped for {1} each, generic mana only (702.126); counters unless {3} is paid', () => {
    const run = (arts, n) => { const g = game({ active: 1, p0: { hand: ['Metallic Rebuke'], battlefield: ['Island'].concat(arts) }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } }); const id = castOnly(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ player: 0 }] })); let req;
      const d = both({ chooseTargets: [{ obj: id }], pay: (g2, q) => { req = q; return Object.assign(E.planPayment(g2, 0, ['U']) || {}, { improvise: q.improvise.from.slice(0, n) }); } }); g.turn.priority = 0; const r = E.run(g, E.cast(g, 0, find(g, 'Metallic Rebuke', 0, 'hand'), 0, null), d); if (r.ok) E.run(g, E.priority(g), d); return [r.ok, req.improvise.max, E.permanents(g).filter(o => o.controller === 0 && o.tapped).length, g.players[0].life]; };
    eq(run(['Torpor Orb', 'Ghost Vacuum'], 2), [true, 2, 3, 20]); eq(run(['Torpor Orb', 'Ghost Vacuum'], 1), [false, 2, 0, 20], 'one artifact short'); eq(run(['Torpor Orb', 'Ghost Vacuum', 'Damping Sphere'], 3)[0], false, 'an artifact can\'t pay {U}');
  });
  await C('Dark Matter Manipulator', 'enters: mill three (701.17); +2/+0 for every seven cards in your graveyard', () => {
    const pt = n => { const g = game({ p0: { battlefield: ['Dark Matter Manipulator'], graveyard: lands('Opt', n) }, p1: { graveyard: lands('Opt', 9) } }), c = E.chars(g, find(g, 'Dark Matter Manipulator', 0, 'battlefield')); return [c.power, c.toughness]; };
    eq(pt(6), [1, 2]); eq(pt(7), [3, 2]); eq(pt(13), [3, 2]); eq(pt(14), [5, 2]);
    const g = game({ p0: { hand: ['Dark Matter Manipulator'], battlefield: ['Swamp'], library: ['Opt', 'Negate'] } }); castAndResolve(g, 0, 'Dark Matter Manipulator', both()); eq(names(g, 'graveyard', 0).sort(), ['Negate', 'Opt'], 'as many as there are'); ok(!g.over, 'milling an empty library isn\'t a loss');
  });
  await C('Practiced Offense', '+1/+1 counter on each creature target player controls; target creature gains the one you choose until end of turn; flashback {1}{W}', () => {
    const run = (zone, alt, pick) => { const paid = [], g = game({ p0: { [zone]: ['Practiced Offense'], battlefield: lands('Plains', 3).concat(['Llanowar Elves', 'Spined Wurm']) }, p1: { battlefield: ['Tarmogoyf'] } }), e = find(g, 'Llanowar Elves', 0, 'battlefield');
      castAndResolve(g, 0, 'Practiced Offense', both(costs(paid, { chooseTargets: (g2, q) => (q.filter.kind === 'player' ? [{ player: 0 }] : [{ obj: e }]), chooseOption: (g2, q) => { eq(q.options, ['double strike', 'lifelink']); return pick; } })), 0, alt, zone);
      eq(E.permanents(g).map(o => o.counters['+1/+1'] || 0).reduce((a, b) => a + b), 2); eq(g.obj[find(g, 'Tarmogoyf', 1, 'battlefield')].counters['+1/+1'], undefined); const c = E.chars(g, e); eq(['double strike', 'lifelink'].filter(k => E.hasKeyword(c, k)), [pick]); return [paid[0], g.zones.exile.length]; };
    eq(run('hand', null, 'lifelink'), ['2W', 0]); eq(run('graveyard', 'flashback', 'double strike'), ['1W', 1]);
  });
  await C('Emry, Lurker of the Loch', 'affinity for artifacts (702.41); mill four; {T}: cast target artifact card from your graveyard this turn, paying its cost', () => {
    const paid = [], g = game({ p0: { hand: ['Emry, Lurker of the Loch'], battlefield: ['Island', 'Mox Opal', 'Springleaf Drum', 'Forest'], library: ['Torpor Orb', 'Opt', 'Negate', 'Annul', 'Duress'] } });
    castAndResolve(g, 0, 'Emry, Lurker of the Loch', both(costs(paid))); eq(paid[0], 'U', '{2} less for two artifacts'); eq(names(g, 'graveyard', 0).length, 4);
    const e = find(g, 'Emry, Lurker of the Loch', 0, 'battlefield'), orb = find(g, 'Torpor Orb', 0, 'graveyard'), castable = () => { g.turn.priority = 0; return E.castOptions(g, 0).some(a => a.id === orb); };
    ok(!castable(), 'before the ability'); g.obj[e].controlSince = 0; let offered; ok(useAbility(g, 0, e, a => a.cost.tap, both({ chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card); return q.options; } }))); eq(offered, ['Torpor Orb']); ok(castable(), 'after it');
    g.obj[find(g, 'Island', 0, 'battlefield')].tapped = false; castId(g, 0, orb, both(costs(paid))); eq(paid[1], '2'); ok(onField(g, 0).includes('Torpor Orb'));
  });
  await C('High Noon', 'no player can cast more than one spell each turn, counting spells cast before it came; {4}{R}, sacrifice it: 5 damage to any target', () => {
    const g = game({ p0: { hand: ['Lightning Bolt', 'High Noon', 'Opt'], battlefield: ['Mountain', 'Plains', 'Plains', 'Island'] }, p1: { hand: ['Opt', 'Annul'], battlefield: lands('Island', 2) } });
    castAndResolve(g, 0, 'High Noon', both()); g.turn.priority = 0; eq(E.castOptions(g, 0).length, 0, 'High Noon was the one spell'); castOnly(g, 1, 'Opt', both()); E.run(g, E.priority(g), both()); g.turn.priority = 1; eq(E.castOptions(g, 1).length, 0);
    const g2 = game({ p0: { battlefield: lands('Mountain', 5).concat(['High Noon']) } }); ok(useAbility(g2, 0, find(g2, 'High Noon', 0, 'battlefield'), a => a.cost.sacrificeSelf, both({ chooseTargets: [{ player: 1 }] }))); eq(g2.players[1].life, 15); eq(names(g2, 'graveyard', 0), ['High Noon']);
  });
  await C('Vexing Bauble', 'counters a spell if no mana was spent to cast it (603.4), anyone\'s; {1}, {T}, sacrifice it: draw a card', () => {
    const run = (alt, field) => { const g = game({ p0: { hand: ['Endurance', 'Llanowar Elves'], battlefield: field }, p1: { battlefield: ['Vexing Bauble'] } }); castAndResolve(g, 0, 'Endurance', both({ chooseTargets: [] }), 0, alt); return [names(g, 'graveyard', 0), g.log.filter(e => e.type === 'move' && e.to === 'battlefield').length]; };
    eq(run('evoke', []), [['Endurance'], 0], 'evoked: countered'); eq(run(null, lands('Forest', 3)), [[], 1], 'paid with mana: resolves');
    const g = game({ p0: { battlefield: ['Vexing Bauble', 'Forest'], library: ['Opt'] } }); ok(useAbility(g, 0, find(g, 'Vexing Bauble', 0, 'battlefield'), a => a.cost.sacrificeSelf, both())); eq(names(g, 'hand', 0), ['Opt']); eq(names(g, 'graveyard', 0), ['Vexing Bauble']);
  });
  await T('613.6', 'an ability lost in an earlier layer does nothing later: Dark Matter Manipulator and Tarmogoyf without their abilities', () => {
    const g = game({ p0: { battlefield: ['Dark Matter Manipulator', 'Tarmogoyf'], graveyard: lands('Opt', 7) } }), a = find(g, 'Dark Matter Manipulator', 0, 'battlefield'), b = find(g, 'Tarmogoyf', 0, 'battlefield');
    g.effects.push({ layer: '6', ids: [a, b], op: { loseAll: true }, ts: ++g.ts }); eq([a, b].map(i => [E.chars(g, i).power, E.chars(g, i).toughness]), [[1, 2], [0, 1]], 'a "*" that is gone counts as 0 (208.2a)');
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
