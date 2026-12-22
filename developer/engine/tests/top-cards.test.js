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
    for (const c of opts) { const g2 = E.clone(g); E.run(g2, E.activateManaAbility(g2, p, id, m.idx, c), both({ chooseColor: c })); for (const k of ['W', 'U', 'B', 'R', 'G', 'C']) if (g2.players[p].pool[k] || g2.players[p].special.some(m => m.s === k)) out.add(k); }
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

  // ---------- batch 6: exile until, "play that card", chosen names and types, creature lands, explore, tokens ----------
  // Runs the active player's combat up to blockers with these attackers (each attacks player 1 unless told otherwise).
  const attackWith = (g, list, d = {}, e = {}) => steps(g, E.STEPS.findIndex(s => s[1] === 'declare attackers'), E.STEPS.findIndex(s => s[1] === 'declare attackers'), both(Object.assign({ declareAttackers: list.map(id => ({ id, defender: { player: 1 } })) }, d), e));
  const endStep = (g, d = both()) => { const k = E.STEPS.findIndex(s => s[1] === 'end'); steps(g, k, k, d); };
  const cleanup = g => { const k = E.STEPS.findIndex(s => s[1] === 'cleanup'); steps(g, k, k, both()); };
  const killIt = (g, id) => { E.run(g, E.move(g, id, 'graveyard', {}), both()); E.run(g, E.priority(g), both()); };
  const canPlay = (g, p, id) => { g.turn.priority = p; return E.castOptions(g, p).some(a => a.id === id); };
  const nextTurnOf = (g, p) => { g.turn.n++; g.turn.active = p; g.turn.step = 'main'; g.players[p].landsThisTurn = 0; };
  const stealTop = (name, start) => {   // the exiled card can be played until the end of your next turn, and not after
    const g = start(), id = find(g, name, 0, 'exile');
    ok(canPlay(g, 0, id), 'this turn'); cleanup(g); nextTurnOf(g, 1); cleanup(g); nextTurnOf(g, 0); ok(canPlay(g, 0, id), 'your next turn'); cleanup(g); nextTurnOf(g, 1); nextTurnOf(g, 0); ok(!canPlay(g, 0, id), 'the turn after that');
  };

  await C('Cori Mountain Monastery', 'enters tapped unless you control a Plains or an Island; {3}{R}, {T}: exile the top card, play it until the end of your next turn (lands too)', () => {
    const enters = land => { const g = game({ p0: { hand: ['Cori Mountain Monastery'], battlefield: [land] } }); return g.obj[playLand(g, 0, 'Cori Mountain Monastery', both())].tapped; }; eq([enters('Forest'), enters('Plains'), enters('Steam Vents')], [true, false, false]);
    const start = top => () => { const g = game({ p0: { battlefield: ['Cori Mountain Monastery'].concat(lands('Mountain', 4)), library: [top, 'Opt'] } }); ok(useAbility(g, 0, find(g, 'Cori Mountain Monastery', 0, 'battlefield'), a => a.cost.mana, both())); return g; };
    stealTop('Lightning Bolt', start('Lightning Bolt')); stealTop('Forest', start('Forest'));
  });
  await C('Thor, God of Thunder', 'enters: exile an Equipment, instant or sorcery card from your graveyard and play it until the end of your next turn; noncreature spells deal their mana value', () => {
    let offered; const start = () => { const g = game({ p0: { hand: ['Thor, God of Thunder'], battlefield: lands('Mountain', 5), graveyard: ['Lightning Bolt', 'Shadowspear', 'Mox Opal', 'Llanowar Elves'] }, p1: { graveyard: ['Opt'] } });
      castAndResolve(g, 0, 'Thor, God of Thunder', both({ chooseTargets: (g2, q) => { offered = cardsOf(g2, { from: q.options.map(o => o.obj) }); return [{ obj: find(g2, 'Lightning Bolt', 0, 'graveyard') }]; } })); return g; };
    stealTop('Lightning Bolt', start); eq(offered, ['Lightning Bolt', 'Shadowspear']);
    const g = game({ p0: { battlefield: ['Thor, God of Thunder', 'Forest', 'Island', 'Island', 'Island'], hand: ['Force of Negation', 'Llanowar Elves', 'Blood Moon', 'Opt'] } }), d = both({ chooseTargets: [{ player: 1 }] });
    castAndResolve(g, 0, 'Llanowar Elves', d); eq(g.players[1].life, 20, 'a creature spell'); castAndResolve(g, 0, 'Opt', d); eq(g.players[1].life, 19, 'Opt, mana value 1');
  });
  await C('Seam Rip', 'exiles an opponent\'s nonland permanent with mana value 2 or less until it leaves; it comes back at once (610.3), or never goes if Seam Rip already left', () => {
    const g = game({ p0: { hand: ['Seam Rip'], battlefield: ['Plains', 'Mox Opal'] }, p1: { battlefield: ['Tarmogoyf', 'Leatherback Baloth', 'Forest'] } }); let offered;
    castAndResolve(g, 0, 'Seam Rip', both({ chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card); return q.options; } })); eq(offered, ['Tarmogoyf']); eq(names(g, 'exile'), ['Tarmogoyf']);
    killIt(g, find(g, 'Seam Rip', 0, 'battlefield')); eq(names(g, 'exile'), []); ok(onField(g, 1).includes('Tarmogoyf'));
    const g2 = game({ p0: { hand: ['Seam Rip'], battlefield: ['Plains'] }, p1: { battlefield: ['Tarmogoyf'] } }); let gone = false;
    castAndResolve(g2, 0, 'Seam Rip', { 0: player({ chooseTargets: (g3, q) => q.options }), 1: player({ priority: g3 => { if (!gone && g3.zones.stack.some(i => g3.obj[i].ability)) { gone = true; E.run(g3, E.move(g3, find(g3, 'Seam Rip', 0, 'battlefield'), 'graveyard', {}), both()); } return { act: 'pass' }; } }) }); ok(gone); ok(onField(g2, 1).includes('Tarmogoyf'), 'exiled for good');
  });
  await C('The Wondrous Wasp', 'enters: tap up to one target creature; it has no abilities for as long as the Wasp remains', () => {
    const g = game({ p0: { hand: ['The Wondrous Wasp'], battlefield: lands('Island', 2) }, p1: { battlefield: ['Llanowar Elves'] } }), e = find(g, 'Llanowar Elves', 1, 'battlefield');
    castAndResolve(g, 0, 'The Wondrous Wasp', both({ chooseTargets: (g2, q) => { eq([q.min, q.max], [0, 1]); return [{ obj: e }]; } })); ok(g.obj[e].tapped); eq(E.chars(g, e).abilities.length, 0); cleanup(g); eq(E.chars(g, e).abilities.length, 0, 'not just this turn');
    const w = find(g, 'The Wondrous Wasp', 0, 'battlefield'), c = E.chars(g, w); ok(E.hasKeyword(c, 'flash') && E.hasKeyword(c, 'flying')); killIt(g, w); eq(E.chars(g, e).abilities.length, 1, 'after the Wasp left');
  });
  await C('Nurturing Pixie', 'returns up to one other non-Faerie, nonland permanent you control; a +1/+1 counter only if one was returned', () => {
    const run = take => { let offered; const g = game({ p0: { hand: ['Nurturing Pixie'], battlefield: ['Plains', 'Mox Opal'] }, p1: { battlefield: ['Tarmogoyf'] } }); castAndResolve(g, 0, 'Nurturing Pixie', both({ chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card); return take ? q.options : []; } })); return [offered, names(g, 'hand', 0), g.obj[find(g, 'Nurturing Pixie', 0, 'battlefield')].counters['+1/+1'] || 0]; };
    eq(run(true), [['Mox Opal'], ['Mox Opal'], 1], 'not itself (a Faerie), lands or other players\' permanents'); eq(run(false), [['Mox Opal'], [], 0]);
  });
  await C('Thraben Charm', 'damage equal to twice your creatures; or destroy an enchantment; or exile any number of target players\' graveyards', () => {
    const run = (mode, targets) => { const g = game({ p0: { hand: ['Thraben Charm'], battlefield: ['Plains', 'Plains', 'Llanowar Elves'], graveyard: ['Opt'] }, p1: { battlefield: ['Spined Wurm', 'Blood Moon', 'Mox Opal'], graveyard: ['Annul'] } }); castAndResolve(g, 0, 'Thraben Charm', both({ chooseModes: [mode], chooseTargets: targets })); return g; };
    let g = run(0, g2 => [{ obj: find(g2, 'Spined Wurm', 1, 'battlefield') }]); eq(g.obj[find(g, 'Spined Wurm', 1, 'battlefield')].damage, 2);
    g = run(1, (g2, q) => { eq(q.options.length, 1); return q.options; }); eq(names(g, 'graveyard', 1).sort(), ['Annul', 'Blood Moon']);
    g = run(2, [{ player: 0 }, { player: 1 }]); eq(names(g, 'exile').sort(), ['Annul', 'Opt']); g = run(2, [{ player: 1 }]); eq(names(g, 'exile'), ['Annul']); g = run(2, []); eq(names(g, 'exile'), [], 'no players');
  });
  await C('Restless Reef', 'enters tapped; becomes a 4/4 blue and black Shark with deathtouch until end of turn, still a land (205.1b); attacks: target player mills four', () => {
    const g0 = game({ p0: { hand: ['Restless Reef'] } }); ok(g0.obj[playLand(g0, 0, 'Restless Reef', both())].tapped);
    const g = game({ p0: { battlefield: ['Restless Reef', 'Island', 'Island', 'Swamp', 'Swamp'] }, p1: { library: lands('Opt', 6) } }), r = find(g, 'Restless Reef', 0, 'battlefield'); eq(colorsFrom(g, 0, r), ['B', 'U']);
    ok(useAbility(g, 0, r, a => a.cost.mana, both(costs([], { pay: (g2, q) => { const ps = E.permanents(g2).filter(o => o.id !== r && o.controller === 0); return { activate: ps.map(o => ({ id: o.id, idx: E.manaAbilities(g2, 0).find(m => m.id === o.id).idx })), spend: { W: 0, U: 2, B: 2, R: 0, G: 0, C: 0 } }; } }))));
    let c = E.chars(g, r); eq([c.power, c.toughness, c.types.slice().sort(), c.colors.slice().sort(), c.subtypes], [4, 4, ['creature', 'land'], ['B', 'U'], ['Shark']]); ok(E.hasKeyword(c, 'deathtouch')); eq(colorsFrom(g, 0, r), ['B', 'U'], 'it keeps its mana ability');
    attackWith(g, [r], { chooseTargets: [{ player: 1 }] }); eq(names(g, 'graveyard', 1).length, 4); cleanup(g); c = E.chars(g, r); eq([c.types, c.power], [['land'], null]);
  });
  await C('Salt Vampire', 'you look at target opponent\'s hand (no one else does) and may choose a nonland card: they exile it, then draw', () => {
    const run = yes => { let offered; const g = game({ p0: { hand: ['Salt Vampire'], battlefield: lands('Swamp', 2) }, p1: { hand: ['Opt', 'Forest'], library: ['Negate'] } }); castAndResolve(g, 0, 'Salt Vampire', both({ chooseTargets: (g2, q) => { eq(q.options, [{ player: 1 }]); return q.options; }, yesNo: yes, chooseCards: (g2, q) => { offered = cardsOf(g2, q); return q.from.slice(0, 1); } })); ok(g.obj[find(g, 'Forest', 1, 'hand')].seen.includes(0), 'it wasn\'t seen'); ok(!g.log.some(e => e.type === 'reveal'), 'it was revealed'); return [offered || null, names(g, 'exile'), names(g, 'hand', 1).sort()]; };
    eq(run(true), [['Opt'], ['Opt'], ['Forest', 'Negate']]); eq(run(false), [null, [], ['Forest', 'Opt']]);
  });
  await C('Steamcore Scholar', 'draw two, then discard two cards, or just one instant, sorcery or creature card with flying', () => {
    const run = (hand, pick) => { const g = game({ p0: { hand: ['Steamcore Scholar'].concat(hand), battlefield: lands('Island', 3), library: ['Forest', 'Swamp', 'Plains'] } }); let refused = false; try { castAndResolve(g, 0, 'Steamcore Scholar', both({ chooseCards: g2 => pick.map(n => find(g2, n, 0, 'hand')) })); } catch (e) { if (!e.engine) throw e; refused = true; } return refused ? 'refused' : names(g, 'graveyard', 0).sort(); };
    eq(run(['Opt'], ['Opt']), ['Opt']); eq(run(['The Wondrous Wasp'], ['The Wondrous Wasp']), ['The Wondrous Wasp']); eq(run(['Opt'], ['Forest', 'Swamp']), ['Forest', 'Swamp'], 'two others are fine too'); eq(run(['Opt', 'Llanowar Elves'], ['Llanowar Elves']), 'refused', 'one creature without flying'); eq(run([], ['Forest', 'Swamp']), ['Forest', 'Swamp']);
  });
  await C('Surrak, Elusive Hunter', 'draw when a creature or creature spell of yours is targeted by an opponent\'s spell or ability; can\'t be countered; trample', () => {
    const g = game({ active: 1, p0: { battlefield: ['Surrak, Elusive Hunter', 'Llanowar Elves', 'Mox Opal'], library: ['Opt', 'Negate'] }, p1: { hand: ['Lightning Bolt', 'Lightning Bolt'], battlefield: lands('Mountain', 2) } });
    castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ obj: find(g, 'Llanowar Elves', 0, 'battlefield') }] })); eq(names(g, 'hand', 0), ['Opt']); castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ player: 0 }] })); eq(names(g, 'hand', 0), ['Opt'], 'you as the target');
    const g2 = game({ p0: { hand: ['Lightning Bolt', 'Surrak, Elusive Hunter'], battlefield: ['Mountain', 'Forest', 'Forest', 'Forest', 'Surrak, Elusive Hunter', 'Llanowar Elves'], library: ['Opt'] }, p1: { hand: ['Counterspell'], battlefield: lands('Island', 2) } });
    castAndResolve(g2, 0, 'Lightning Bolt', both({ chooseTargets: [{ obj: find(g2, 'Llanowar Elves', 0, 'battlefield') }] })); eq(names(g2, 'hand', 0), ['Surrak, Elusive Hunter'], 'your own spell');
    const s = castOnly(g2, 0, 'Surrak, Elusive Hunter', both()); castOnly(g2, 1, 'Counterspell', both({}, { chooseTargets: [{ obj: s }] })); E.run(g2, E.priority(g2), both()); ok(names(g2, 'hand', 0).includes('Opt'), 'a creature spell'); ok(!names(g2, 'graveyard', 0).includes('Surrak, Elusive Hunter') || onField(g2, 0).includes('Surrak, Elusive Hunter'), 'countered');
  });
  await C('Pithing Needle', 'as it enters choose a card name (201.4): that name\'s activated abilities can\'t be activated anywhere, except mana abilities', () => {
    const run = name => { const g = game({ p0: { hand: ['Pithing Needle'], battlefield: ['Forest'] }, p1: { battlefield: ['Oko, Thief of Crowns', 'Boseiju, Who Endures', 'Forest', 'Forest', 'Vexing Bauble'], hand: ['Boseiju, Who Endures'] } }); castAndResolve(g, 0, 'Pithing Needle', both({ chooseName: name })); g.turn.active = 1; return ['Oko, Thief of Crowns', 'Vexing Bauble'].map(n => offers(g, 1, find(g, n, 1, 'battlefield'))).concat(offers(g, 1, find(g, 'Boseiju, Who Endures', 1, 'hand')), offers(g, 1, find(g, 'Boseiju, Who Endures', 1, 'battlefield'))); };
    eq(run('Oko, Thief of Crowns'), [0, 1, 1, 1]); eq(run('Boseiju, Who Endures'), [2, 1, 0, 1], 'channel from hand stops, its mana ability doesn\'t'); eq(run('Opt'), [2, 1, 1, 1]);
  });
  await C('Disruptor Flute', 'flash; spells with the chosen name cost {3} more, whoever casts them; its activated abilities stop unless they\'re mana abilities', () => {
    const paid = [], g = game({ active: 1, p0: { hand: ['Disruptor Flute'], battlefield: lands('Island', 2) }, p1: { hand: ['Opt', 'Annul'], battlefield: lands('Island', 6).concat(['Vexing Bauble']) } }); castAndResolve(g, 0, 'Disruptor Flute', both({ chooseName: 'Opt' }));
    castOnly(g, 1, 'Opt', both({}, costs(paid))); E.run(g, E.priority(g), both()); eq(paid, ['U3']); g.obj[find(g, 'Disruptor Flute', 0, 'battlefield')].chosen = { name: 'Vexing Bauble' }; eq(offers(g, 1, find(g, 'Vexing Bauble', 1, 'battlefield')), 0);
  });
  await C('Petrified Hamlet', 'enters: choose a land card name; those lands also have "{T}: Add {C}." and can only use mana abilities', () => {
    const g = game({ p0: { hand: ['Petrified Hamlet'], battlefield: ['Cori Mountain Monastery', 'Mountain'] }, p1: { battlefield: ['Cori Mountain Monastery'].concat(lands('Mountain', 5)) } }), id = playLand(g, 0, 'Petrified Hamlet', both({ chooseName: 'Cori Mountain Monastery' })); eq(colorsFrom(g, 0, id), ['C']);
    for (const p of [0, 1]) eq(colorsFrom(g, p, find(g, 'Cori Mountain Monastery', p, 'battlefield')), ['C', 'R']); g.turn.priority = 1; eq(E.actions(g, 1).filter(a => a.act === 'activate').length, 0); eq(colorsFrom(g, 0, find(g, 'Mountain', 0, 'battlefield')), ['R']);
    let refused = false; const g2 = game({ p0: { hand: ['Petrified Hamlet', 'Opt'] } }); try { playLand(g2, 0, 'Petrified Hamlet', both({ chooseName: 'Opt' })); } catch (e) { if (!e.engine) throw e; refused = true; } ok(refused, 'a card that isn\'t a land');
  });
  await C('Multiversal Passage', 'choose a basic land type as it enters: it is that type and taps for its color (305.6); pay 2 life or it enters tapped', () => {
    for (const [t, c] of [['Island', 'U'], ['Forest', 'G']]) for (const pay of [true, false]) { const g = game({ p0: { hand: ['Multiversal Passage'] } }), id = playLand(g, 0, 'Multiversal Passage', both({ chooseOption: t, yesNo: pay })); eq([E.chars(g, id).subtypes, colorsFrom(g, 0, id), g.obj[id].tapped, g.players[0].life], pay ? [[t], [c], false, 18] : [[t], [], true, 20]); if (!pay) { g.obj[id].tapped = false; eq(colorsFrom(g, 0, id), [c]); } }
  });
  await C('Get Lost', 'destroys a creature, enchantment or planeswalker; its controller creates two Maps: {1}, {T}, sacrifice: a creature explores (701.44), only as a sorcery', () => {
    const g = game({ p0: { hand: ['Get Lost'], battlefield: lands('Plains', 2) }, p1: { battlefield: ['Tarmogoyf', 'Llanowar Elves', 'Forest', 'Forest', 'Mox Opal'], library: ['Wastes', 'Opt', 'Negate'] } }); let n;
    castAndResolve(g, 0, 'Get Lost', both({ chooseTargets: (g2, q) => { n = q.options.length; return [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }]; } })); eq(n, 2); const maps = E.permanents(g).filter(o => o.token); eq(maps.map(o => [o.controller, E.chars(g, o.id).subtypes[0]]), [[1, 'Map'], [1, 'Map']]);
    const e = find(g, 'Llanowar Elves', 1, 'battlefield'), use = (k, yes) => useAbility(g, 1, maps[k].id, () => true, both({}, { chooseTargets: [{ obj: e }], yesNo: yes })); eq(offers(g, 1, maps[0].id), 0, 'on another player\'s turn'); g.turn.active = 1;
    ok(use(0, true)); eq([names(g, 'hand', 1), g.obj[e].counters['+1/+1'] || 0], [['Wastes'], 0], 'a land goes to hand'); ok(use(1, true)); eq([names(g, 'graveyard', 1).includes('Opt'), g.obj[e].counters['+1/+1']], [true, 1]); eq(names(g, 'library', 1), ['Negate']);
  });
  await C('Biotech Specialist', 'enters: a Lander token ({2}, {T}, sacrifice: a basic land enters tapped); whenever you sacrifice an artifact, 2 damage to target opponent', () => {
    const g = game({ p0: { hand: ['Biotech Specialist'], battlefield: ['Mountain', 'Forest', 'Forest', 'Forest'], library: ['Steam Vents', 'Swamp', 'Opt'] } }), d = both({ chooseTargets: [{ player: 1 }], chooseCards: (g2, q) => q.from.slice(0, 1) }); castAndResolve(g, 0, 'Biotech Specialist', d);
    const t = E.permanents(g).find(o => o.token); eq(E.chars(g, t.id).subtypes, ['Lander']); ok(useAbility(g, 0, t.id, () => true, d)); eq(g.players[1].life, 18); ok(g.obj[find(g, 'Swamp', 0, 'battlefield')].tapped); E.run(g, E.sacrifice(g, 0, find(g, 'Forest', 0, 'battlefield'), {}), d); E.run(g, E.priority(g), d); eq(g.players[1].life, 18, 'a land isn\'t an artifact');
  });
  await C('Mistrise Village', 'enters tapped unless you control a Mountain or a Forest; {U}, {T}: the next spell you cast this turn can\'t be countered, only that one', () => {
    const enters = land => { const g = game({ p0: { hand: ['Mistrise Village'], battlefield: [land] } }); return g.obj[playLand(g, 0, 'Mistrise Village', both())].tapped; }; eq([enters('Island'), enters('Forest')], [true, false]);
    const g = game({ p0: { hand: ['Llanowar Elves', 'Gene Pollinator'], battlefield: ['Mistrise Village', 'Island', 'Forest', 'Forest'] }, p1: { hand: ['Counterspell', 'Counterspell'], battlefield: lands('Island', 4) } }); ok(useAbility(g, 0, find(g, 'Mistrise Village', 0, 'battlefield'), a => a.cost.mana, both()));
    for (const n of ['Llanowar Elves', 'Gene Pollinator']) { const s = castOnly(g, 0, n, both()); castOnly(g, 1, 'Counterspell', both({}, { chooseTargets: [{ obj: s }] })); E.run(g, E.priority(g), both()); } ok(onField(g, 0).includes('Llanowar Elves')); eq(names(g, 'graveyard', 0), ['Gene Pollinator'], 'the second spell');
  });
  await C('Surgical Extraction', 'pay {B} or 2 life; a card in a graveyard that isn\'t a basic land: exile any number of that name from graveyard, hand and library, then shuffle', () => {
    const g = game({ p0: { hand: ['Surgical Extraction'] }, p1: { graveyard: ['Opt', 'Forest', 'Steam Vents'], hand: ['Opt', 'Negate'], library: ['Opt', 'Annul', 'Opt'] } }); let offered, from;
    castAndResolve(g, 0, 'Surgical Extraction', both({ pay: payWithLife(1), chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card).sort(); return [{ obj: find(g2, 'Opt', 1, 'graveyard') }]; }, chooseCards: (g2, q) => { from = [q.from.length, q.min]; return q.from; } }));
    eq(offered, ['Opt', 'Steam Vents']); eq(from, [4, 0]); eq(g.players[0].life, 18); eq(names(g, 'exile'), lands('Opt', 4)); eq([names(g, 'hand', 1), names(g, 'library', 1)], [['Negate'], ['Annul']]); ok(g.log.some(e => e.type === 'shuffle' && e.player === 1));
  });
  await C('Engineered Explosives', 'sunburst (702.44): a charge counter for each color of mana spent; {2}, sacrifice: destroy each nonland permanent with that mana value', () => {
    const g = game({ p0: { hand: ['Engineered Explosives'], battlefield: ['Island', 'Forest', 'Wastes', 'Wastes', 'Wastes', 'Llanowar Elves'] }, p1: { battlefield: ['Tarmogoyf', 'Mox Opal', 'Leatherback Baloth', 'Forest'] } });
    castAndResolve(g, 0, 'Engineered Explosives', both({ chooseX: 3, pay: (g2, q) => { const p = E.planPayment(g2, 0, ['U', 'G', '1']); eq(q.cost, ['3']); return p; } })); const x = find(g, 'Engineered Explosives', 0, 'battlefield'); eq(g.obj[x].counters, { charge: 2 }, 'two colors, and colorless doesn\'t count');
    E.permanents(g).forEach(o => { if (o.card === 'Wastes') o.tapped = false; }); ok(useAbility(g, 0, x, () => true, both())); eq(names(g, 'graveyard', 1), ['Tarmogoyf']); eq(onField(g, 0).includes('Llanowar Elves'), true);
  });
  await C('The Sackville-Bagginses', 'enters: you may sacrifice another creature or artifact for a card and a Treasure; whenever you sacrifice a token, target opponent loses 1 life', () => {
    const run = (field, yes) => { const g = game({ p0: { hand: ['The Sackville-Bagginses'], battlefield: lands('Swamp', 2).concat(field), library: ['Opt'] } }); castAndResolve(g, 0, 'The Sackville-Bagginses', both({ yesNo: yes, chooseTargets: [{ player: 1 }] })); return g; };
    let g = run(['Mox Opal'], true); eq([names(g, 'graveyard', 0), names(g, 'hand', 0), g.players[1].life], [['Mox Opal'], ['Opt'], 20], 'the Mox isn\'t a token'); const t = E.permanents(g).find(o => o.token); ok(t, 'no Treasure');
    E.run(g, E.activateManaAbility(g, 0, t.id, E.chars(g, t.id).abilities[0].idx, 'B'), both()); E.run(g, E.priority(g), both({ chooseTargets: [{ player: 1 }] })); eq(g.players[1].life, 19); g = run([], true); eq(names(g, 'hand', 0), [], 'nothing to sacrifice'); g = run(['Mox Opal'], false); eq(names(g, 'hand', 0), []);
  });
  await C('Voice of Victory', 'mobilize 2 (702.181): two tapped and attacking 1/1 red Warriors, sacrificed at the next end step; opponents can\'t cast spells during your turn', () => {
    const g = game({ p0: { battlefield: ['Voice of Victory'], hand: ['Opt'] }, p1: { hand: ['Opt'], battlefield: ['Island'] } }), v = find(g, 'Voice of Victory', 0, 'battlefield'); g.turn.priority = 1; eq(E.castOptions(g, 1).length, 0); g.turn.active = 1; eq(E.castOptions(g, 1).length, 1); g.turn.active = 0; g.turn.priority = 0; eq(E.castOptions(g, 0).length, 1);
    attackWith(g, [v]); const t = E.permanents(g).filter(o => o.token); eq(t.map(o => { const c = E.chars(g, o.id); return [c.power, c.toughness, c.colors[0], c.subtypes[0], o.tapped]; }), Array(2).fill([1, 1, 'R', 'Warrior', true])); eq(g.combat.attackers.length, 3); eq(g.log.filter(e => e.type === 'attacks').length, 1, 'the tokens didn\'t attack (508.4a)');
    steps(g, E.STEPS.findIndex(s => s[1] === 'declare blockers'), E.STEPS.findIndex(s => s[1] === 'combat damage'), both()); eq(g.players[1].life, 17); endStep(g); eq(E.permanents(g).filter(o => o.token).length, 0);
  });

  // ---------- batch 7: optional extra costs, priced modes, warp, escape, fuse, copies of spells, and rules that change costs and timing ----------
  // Whether this player could cast that card now (in the given way).
  const canCast = (g, p, id, alt) => { g.turn.priority = p; return E.castOptions(g, p).some(a => a.act === 'cast' && a.id === id && (alt === undefined || (a.alt || null) === alt)); };
  const manaIn = list => list.map(c => c.split('').reduce((a, x) => a + (/\d/.test(x) ? +x : 1), 0));   // how much mana each recorded cost was (every number in one is a single digit)
  const bfOf = (g, p, name) => E.permanents(g).filter(o => o.controller === p && E.chars(g, o.id).name === name);

  await C('Quantum Riddler', 'warp (702.185): cast for {1}{U}, exiled at the next end step, castable from exile only on a later turn; with one or fewer cards in hand you draw one more', () => {
    const paid = [], g = game({ p0: { hand: ['Quantum Riddler'], battlefield: lands('Island', 7), library: lands('Opt', 9) } }); castAndResolve(g, 0, 'Quantum Riddler', both(costs(paid)), 0, 'warp'); eq(paid, ['1U']);
    eq(names(g, 'hand', 0).length, 2, 'one card drawn, plus one'); E.run(g, E.draw(g, 0, 1), both()); eq(names(g, 'hand', 0).length, 3, 'with two cards in hand');
    endStep(g); eq(names(g, 'exile'), ['Quantum Riddler']); const id = find(g, 'Quantum Riddler', 0, 'exile'); g.turn.step = 'main'; E.permanents(g).forEach(o => { o.tapped = false; }); ok(!canCast(g, 0, id), 'on the same turn'); cleanup(g);
    nextTurnOf(g, 1); ok(!canCast(g, 0, id), 'a creature on another player\'s turn'); nextTurnOf(g, 0); ok(canCast(g, 0, id, null)); ok(!canCast(g, 0, id, 'warp'), 'warp works only from your hand'); castId(g, 0, id, both(costs(paid))); eq(paid[1], '3UU'); endStep(g); ok(onField(g, 0).includes('Quantum Riddler'), 'it left again');
    const g2 = game({ p0: { hand: ['Quantum Riddler'], battlefield: lands('Island', 5), library: lands('Opt', 9) } }); castAndResolve(g2, 0, 'Quantum Riddler', both()); endStep(g2); ok(onField(g2, 0).includes('Quantum Riddler'), 'cast for its mana cost it stays');
    const g3 = game({ p0: { battlefield: ['Quantum Riddler'], library: lands('Opt', 9) }, p1: { library: lands('Opt', 9) } }); E.run(g3, E.draw(g3, 0, 3), both()); E.run(g3, E.draw(g3, 1, 1), both()); eq([names(g3, 'hand', 0).length, names(g3, 'hand', 1).length], [4, 1], 'that many plus one, and only for you');
  });
  await C('Starfield Shepherd', 'enters: search for a basic Plains or a creature card with mana value 1 or less, reveal it, take it, shuffle; warp {1}{W}', () => {
    const run = pick => { let offered; const g = game({ p0: { hand: ['Starfield Shepherd'], battlefield: lands('Plains', 2), library: ['Plains', 'Hallowed Fountain', 'Llanowar Elves', 'Wind Drake', 'Mox Opal', 'Island', 'Memnite'] } }); castAndResolve(g, 0, 'Starfield Shepherd', both({ chooseCards: (g2, q) => { offered = [cardsOf(g2, q), q.min]; return pick ? [find(g2, pick, 0, 'library')] : []; } }), 0, 'warp'); return [offered, names(g, 'hand', 0), g]; };
    let r = run('Llanowar Elves'); eq(r[0], [['Llanowar Elves', 'Memnite', 'Plains'], 0]); eq(r[1], ['Llanowar Elves']); ok(r[2].log.some(e => e.type === 'reveal') && r[2].log.some(e => e.type === 'shuffle')); endStep(r[2]); eq(names(r[2], 'exile'), ['Starfield Shepherd']); r = run(null); eq(r[1], [], 'you may fail to find (701.23b)');
  });
  await C('Momo, Friendly Flier', 'the first non-Lemur creature spell with flying in each of your turns costs {1} less; another flier entering gives Momo +1/+1 until end of turn', () => {
    const paid = [], g = game({ p0: { hand: ['Llanowar Elves', 'Storm Crow', 'Wind Drake'], battlefield: ['Momo, Friendly Flier', 'Forest'].concat(lands('Island', 6)) } }), m = find(g, 'Momo, Friendly Flier', 0, 'battlefield'), pt = () => { const c = E.chars(g, m); return [c.power, c.toughness]; };
    castAndResolve(g, 0, 'Llanowar Elves', both(costs(paid))); eq(pt(), [1, 1], 'a creature without flying'); castAndResolve(g, 0, 'Wind Drake', both(costs(paid))); eq(pt(), [2, 2]); castAndResolve(g, 0, 'Storm Crow', both(costs(paid))); eq(manaIn(paid), [1, 2, 2], 'only the first flier'); eq(pt(), [3, 3]); cleanup(g); eq(pt(), [1, 1]);
    const paid2 = [], g2 = game({ p0: { hand: ['Momo, Friendly Flier', 'Wind Drake'], battlefield: ['Momo, Friendly Flier', 'Plains', 'Island', 'Island', 'Island'] } }); castOnly(g2, 0, 'Momo, Friendly Flier', both(costs(paid2))); g2.zones.stack.length = 0; castOnly(g2, 0, 'Wind Drake', both(costs(paid2))); eq(manaIn(paid2), [1, 2], 'a Lemur isn\'t the first one');
  });
  await C('Sage of the Skies', 'when you cast it, if you cast another spell this turn, copy it: the copy resolves first and becomes a token (608.3f), and wasn\'t cast', () => {
    const run = first => { const g = game({ p0: { hand: ['Opt', 'Sage of the Skies'], battlefield: ['Island', 'Plains', 'Plains', 'Plains'], library: lands('Forest', 3) }, p1: { hand: ['Opt'], battlefield: ['Island'], library: ['Forest'] } }); if (first != null) { g.turn.priority = first; castAndResolve(g, first, 'Opt', both()); } castAndResolve(g, 0, 'Sage of the Skies', both()); return g; };
    const g = run(0), s = bfOf(g, 0, 'Sage of the Skies'); eq(s.map(o => !!o.token).sort(), [false, true]); for (const o of s) { const c = E.chars(g, o.id); eq([c.power, c.toughness], [2, 3]); ok(E.hasKeyword(c, 'flying') && E.hasKeyword(c, 'lifelink')); }
    eq(g.log.filter(e => e.type === 'cast').length, 2, 'the copy was cast'); eq(bfOf(run(null), 0, 'Sage of the Skies').length, 1, 'the first spell'); eq(bfOf(run(1), 0, 'Sage of the Skies').length, 1, 'another player\'s spell');
  });
  await C('Consign to Memory', 'counters a triggered ability or a colorless spell; replicate {1}: a copy for each time it was paid, with new targets if you like (702.56a, 707.10c)', () => {
    const run = times => { let offered, cast = false; const paid = [], g = game({ p0: { hand: ['Consign to Memory'], battlefield: lands('Island', 3) }, p1: { hand: ['Biotech Specialist', 'Biotech Specialist'] }, active: 1 });
      E.run(g, E.moveTogether(g, g.players[1].zones.hand.slice(), 'battlefield', {}), both());
      E.run(g, E.priority(g), both(costs(paid, { chooseNumber: times, priority: g2 => { if (!cast && g2.zones.stack.length === 2) { cast = true; return { act: 'cast', id: find(g2, 'Consign to Memory', 0, 'hand') }; } return { act: 'pass' }; },
        chooseTargets: (g2, q) => { offered = q.options.length; return [q.options[0]]; }, chooseNewTargets: (g2, q) => [q.options.find(o => o.obj !== q.current[0].obj)] }))); ok(cast); return [offered, manaIn(paid), E.permanents(g).filter(o => o.token).length]; };
    eq(run(0), [2, [1], 1], 'one countered'); eq(run(1), [2, [2], 0], 'the copy countered the other');
    const g = game({ active: 1, p0: { hand: ['Consign to Memory'], battlefield: ['Island'] }, p1: { hand: ['Mox Opal', 'Opt'], battlefield: ['Island'], library: lands('Forest', 3) } }), consign = find(g, 'Consign to Memory', 0, 'hand'); castOnly(g, 1, 'Opt', both()); g.turn.priority = 0; ok(!E.run(g, E.cast(g, 0, consign), both({ chooseNumber: 0, chooseTargets: (g2, q) => q.options.slice(0, 1) })).ok, 'a blue spell was a legal target');
    E.run(g, E.priority(g), both()); const mox = castOnly(g, 1, 'Mox Opal', both()); castAndResolve(g, 0, 'Consign to Memory', both({ chooseNumber: 0, chooseTargets: [{ obj: mox }] })); ok(names(g, 'graveyard', 1).includes('Mox Opal')); ok(!onField(g, 1).includes('Mox Opal'));
  });
  await C('Spider-Sense', 'counters an instant, a sorcery or a triggered ability; web-slinging {U}: also return a tapped creature you control to its owner\'s hand (702.188)', () => {
    const mk = (spell, field, tap) => { const g = game({ active: 1, p0: { hand: ['Spider-Sense'], battlefield: field }, p1: { hand: [spell], battlefield: ['Island', 'Mountain', 'Mountain', 'Mountain'], library: lands('Forest', 3) } }); if (tap) g.obj[find(g, 'Llanowar Elves', 0, 'battlefield')].tapped = true; return g; };
    let g = mk('Opt', ['Island', 'Island'], false), s = castOnly(g, 1, 'Opt', both()); castAndResolve(g, 0, 'Spider-Sense', both({ chooseTargets: (g2, q) => { eq(q.options, [{ obj: s }]); return q.options; } })); eq(names(g, 'graveyard', 1), ['Opt']); eq(names(g, 'library', 1).length, 3, 'Opt still resolved');
    g = mk('Opt', ['Island', 'Llanowar Elves'], true); s = castOnly(g, 1, 'Opt', both()); const paid = []; castAndResolve(g, 0, 'Spider-Sense', both(costs(paid, { chooseTargets: [{ obj: s }], chooseCards: (g2, q) => { eq(cardsOf(g2, q), ['Llanowar Elves']); return q.from; } })), 0, 'web-slinging'); eq([paid, names(g, 'hand', 0), names(g, 'library', 1).length], [['U'], ['Llanowar Elves'], 3]);
    g = mk('Opt', ['Island', 'Llanowar Elves'], false); castOnly(g, 1, 'Opt', both()); ok(!canCast(g, 0, find(g, 'Spider-Sense', 0, 'hand'), 'web-slinging'), 'an untapped creature');
    g = mk('Blood Moon', ['Island', 'Island'], false); castOnly(g, 1, 'Blood Moon', both()); g.turn.priority = 0; const r = E.run(g, E.cast(g, 0, find(g, 'Spider-Sense', 0, 'hand')), both({ chooseTargets: (g2, q) => q.options.slice(0, 1) })); ok(!r.ok, 'an enchantment spell was a legal target');
  });
  await C('Deceit', 'enters: with {U}{U} spent, bounce up to one other nonland permanent; with {B}{B} spent, take a nonland card from an opponent\'s hand; evoke {U/B}{U/B}', () => {
    const run = (field, alt, pay) => { const g = game({ p0: { hand: ['Deceit'], battlefield: field }, p1: { battlefield: ['Tarmogoyf', 'Forest'], hand: ['Opt', 'Forest'] } });
      castAndResolve(g, 0, 'Deceit', both({ pay: (g2, q) => E.planPayment(g2, 0, pay), chooseTargets: (g2, q) => { if (q.options[0].player != null) return [{ player: 1 }]; eq(q.options.map(o => g2.obj[o.obj].card), ['Tarmogoyf']); return q.options; }, chooseCards: (g2, q) => { eq(cardsOf(g2, q), ['Opt']); return q.from; } }), 0, alt); return [names(g, 'hand', 1).sort(), names(g, 'graveyard', 1), onField(g, 0).includes('Deceit')]; };
    const all = ['Island', 'Island', 'Swamp', 'Swamp', 'Wastes', 'Wastes'];
    eq(run(all, null, ['U', 'U', 'B', 'B', '2'])[2], true); eq(run(all, null, ['U', 'U', 'B', 'B', '2'])[1], ['Opt'], 'both colors twice'); eq(run(lands('Island', 6), null, ['U', 'U', '4']), [['Forest', 'Opt', 'Tarmogoyf'], [], true]);
    eq(run(lands('Swamp', 2), 'evoke', ['B', 'B']), [['Forest'], ['Opt'], false], 'evoked, then sacrificed (702.74a)'); eq(run(['Island', 'Swamp'], 'evoke', ['U', 'B']), [['Forest', 'Opt'], [], false], 'one of each does neither');
  });
  await C('Fire Magic', 'tiered (702.183): choose one mode and pay its own cost: 1, 2 or 3 damage to each creature', () => {
    [[0, 1, 1], [1, 3, 2], [2, 6, 3]].forEach(([mode, cost, dmg]) => { const paid = [], g = game({ p0: { hand: ['Fire Magic'], battlefield: lands('Mountain', 6).concat('Leatherback Baloth') }, p1: { battlefield: ['Spined Wurm'] } }); castAndResolve(g, 0, 'Fire Magic', both(costs(paid, { chooseModes: (g2, q) => { eq([q.count, q.max], [1, 1]); return [mode]; } })));
      eq(manaIn(paid), [cost]); eq([g.obj[find(g, 'Leatherback Baloth', 0, 'battlefield')].damage, g.obj[find(g, 'Spined Wurm', 1, 'battlefield')].damage], [dmg, dmg]); eq(g.players.map(p => p.life), [20, 20]); });
    const g = game({ p0: { hand: ['Fire Magic'], battlefield: ['Mountain'] } }); g.turn.priority = 0; ok(!E.run(g, E.cast(g, 0, find(g, 'Fire Magic', 0, 'hand')), both({ chooseModes: [1] })).ok, 'a mode it couldn\'t pay for');
  });
  await C('Lively Dirge', 'spree (702.172): one or both modes, each with its cost: a card from library to graveyard; up to two creature cards of total mana value 4 or less return', () => {
    const run = (modes, pick) => { const paid = [], g = game({ p0: { hand: ['Lively Dirge'], battlefield: lands('Swamp', 5), library: ['Tarmogoyf', 'Forest', 'Opt'], graveyard: ['Llanowar Elves', 'Wind Drake', 'Spined Wurm', 'Mox Opal'] } }); let offered;
      g.turn.priority = 0; const r = E.run(g, E.cast(g, 0, find(g, 'Lively Dirge', 0, 'hand')), both(costs(paid, { chooseModes: modes }))); let bad = false; try { E.run(g, E.priority(g), both({ chooseCards: (g2, q) => { if (/library/.test(q.why)) return [find(g2, 'Tarmogoyf', 0, 'library')]; offered = cardsOf(g2, q); return pick.map(n => find(g2, n, 0, 'graveyard')); } })); } catch (e) { if (!e.engine) throw e; bad = true; }
      return { cost: manaIn(paid), offered, bad, field: onField(g, 0).filter(n => n !== 'Swamp'), gy: names(g, 'graveyard', 0).sort(), shuffled: g.log.some(e => e.type === 'shuffle') }; };
    let r = run([0], []); eq([r.cost, r.gy.includes('Tarmogoyf'), r.shuffled], [[3], true, true]); r = run([1], ['Llanowar Elves', 'Wind Drake']); eq([r.cost, r.offered, r.field], [[4], ['Llanowar Elves', 'Wind Drake'], ['Llanowar Elves', 'Wind Drake']], 'total 4');
    r = run([0, 1], ['Tarmogoyf', 'Llanowar Elves']); eq([r.cost, r.offered, r.field], [[5], ['Llanowar Elves', 'Tarmogoyf', 'Wind Drake'], ['Llanowar Elves', 'Tarmogoyf']], 'the card it just put there'); ok(run([0, 1], ['Tarmogoyf', 'Wind Drake']).bad, 'total 5');
  });
  await C('Nethergoyf', 'its power is the card types in your graveyard, toughness that plus 1, in every zone (208.2a, 604.3); escape {2}{B}, exiling other cards with four or more types (702.139)', () => {
    const gy = ['Lightning Bolt', 'Mox Opal', 'Llanowar Elves', 'Forest', 'Blood Moon', 'Thoughtseize'], pt = (g, id) => { const c = E.chars(g, id); return [c.power, c.toughness]; };
    const g = game({ p0: { hand: ['Nethergoyf'], battlefield: ['Nethergoyf'], graveyard: ['Lightning Bolt', 'Opt', 'Mox Opal'] }, p1: { graveyard: ['Forest'] } }); eq(pt(g, find(g, 'Nethergoyf', 0, 'battlefield')), [2, 3], 'only your graveyard'); eq(pt(g, find(g, 'Nethergoyf', 0, 'hand')), [2, 3], 'in hand');
    const run = pick => { const paid = [], g2 = game({ p0: { graveyard: ['Nethergoyf'].concat(gy), battlefield: lands('Swamp', 3) } }); g2.turn.priority = 0; const id = find(g2, 'Nethergoyf', 0, 'graveyard'); const r = E.run(g2, E.cast(g2, 0, id, 0, 'escape'), both(costs(paid, { chooseCards: (g3, q) => { ok(!q.from.includes(id), 'it could exile itself'); return pick.map(n => find(g3, n, 0, 'graveyard')); } }))); if (!r.ok) return 'refused'; E.run(g2, E.priority(g2), both()); return [paid, names(g2, 'exile').sort(), pt(g2, find(g2, 'Nethergoyf', 0, 'battlefield'))]; };
    eq(run(gy.slice(0, 4)), [['2B'], gy.slice(0, 4).sort(), [2, 3]], 'an enchantment and a sorcery remain'); eq(run(gy.slice(0, 3)), 'refused', 'three types'); const g3 = game({ p0: { graveyard: ['Nethergoyf', 'Forest', 'Opt', 'Mox Opal'], battlefield: lands('Swamp', 3) } }); ok(!canCast(g3, 0, find(g3, 'Nethergoyf', 0, 'graveyard')), 'not enough types there');
  });
  await C('Pyrrhic Strike', 'destroy an artifact or enchantment, or a creature with mana value 3 or greater; blight 2 (two -1/-1 counters on a creature you control) for both', () => {
    const run = (field, pay, modes) => { let asked = false, count; const g = game({ p0: { hand: ['Pyrrhic Strike'], battlefield: lands('Plains', 3).concat(field) }, p1: { battlefield: ['Mox Opal', 'Spined Wurm', 'Tarmogoyf'], graveyard: ['Opt'] } });
      castAndResolve(g, 0, 'Pyrrhic Strike', both({ yesNo: () => { asked = true; return pay; }, chooseModes: (g2, q) => { count = q.count; return modes; }, chooseCards: (g2, q) => q.from.slice(0, 1), chooseTargets: (g2, q) => { const o = q.options.map(x => g2.obj[x.obj].card); ok(!o.includes('Tarmogoyf'), 'mana value 2'); return [q.options[o.includes('Spined Wurm') ? o.indexOf('Spined Wurm') : o.indexOf('Mox Opal')]]; } })); return { asked, count, gy: names(g, 'graveyard', 1).sort(), g }; };
    let r = run(['Leatherback Baloth'], false, [0]); eq([r.asked, r.count, r.gy], [true, 1, ['Mox Opal', 'Opt']]);
    r = run(['Leatherback Baloth'], true, [0, 1]); eq([r.count, r.gy, r.g.obj[find(r.g, 'Leatherback Baloth', 0, 'battlefield')].counters['-1/-1']], [2, ['Mox Opal', 'Opt', 'Spined Wurm'], 2]);
    r = run([], true, [1]); eq([r.asked, r.count, r.gy], [false, 1, ['Opt', 'Spined Wurm']], 'no creature to blight');
  });
  await C('Requiting Hex', 'destroys a creature with mana value 2 or less; with blight 1 paid you gain 2 life', () => {
    const run = pay => { const g = game({ p0: { hand: ['Requiting Hex'], battlefield: ['Swamp', 'Leatherback Baloth'] }, p1: { battlefield: ['Wind Drake', 'Storm Crow'] } }); let offered; castAndResolve(g, 0, 'Requiting Hex', both({ yesNo: pay, chooseCards: (g2, q) => q.from.slice(0, 1), chooseTargets: (g2, q) => { offered = q.options.map(o => g2.obj[o.obj].card); return q.options.slice(0, 1); } })); return [offered, names(g, 'graveyard', 1), g.players[0].life, g.obj[find(g, 'Leatherback Baloth', 0, 'battlefield')].counters['-1/-1'] || 0]; };
    eq(run(true), [['Storm Crow'], ['Storm Crow'], 22, 1]); eq(run(false), [['Storm Crow'], ['Storm Crow'], 20, 0]);
  });
  await C('Torch the Tower', 'bargain (702.166): 2 damage, or 3 and scry 1 if you sacrificed an artifact, enchantment or token; what it damaged is exiled if it would die this turn', () => {
    const run = (pay, field = ['Mox Opal', 'Llanowar Elves']) => { let pool, asked = false; const g = game({ p0: { hand: ['Torch the Tower'], battlefield: ['Mountain'].concat(field), library: ['Opt', 'Forest'] }, p1: { battlefield: ['Leatherback Baloth'] } }); let scry = false; castAndResolve(g, 0, 'Torch the Tower', both({ yesNo: () => { asked = true; return pay; }, scry: (g2, q) => { scry = true; return { bottom: [], top: q.cards || q.from }; }, chooseCards: (g2, q) => { if (/bargain/.test(q.why)) pool = cardsOf(g2, q); return q.from.slice(0, q.max ? 1 : 0); }, chooseTargets: g2 => [{ obj: find(g2, 'Leatherback Baloth', 1, 'battlefield') }] })); return { g, pool, asked, damage: g.obj[find(g, 'Leatherback Baloth', 1, 'battlefield')].damage, scry: scry || g.log.some(e => e.type === 'scry') }; };
    let r = run(true); eq([r.pool, r.damage, r.scry, names(r.g, 'graveyard', 0).sort()], [['Mox Opal'], 3, true, ['Mox Opal', 'Torch the Tower']]); r = run(false); eq([r.damage, r.scry], [2, false]); killIt(r.g, find(r.g, 'Leatherback Baloth', 1, 'battlefield')); eq([names(r.g, 'exile'), names(r.g, 'graveyard', 1)], [['Leatherback Baloth'], []]);
    r = run(false); cleanup(r.g); nextTurnOf(r.g, 1); killIt(r.g, find(r.g, 'Leatherback Baloth', 1, 'battlefield')); eq(names(r.g, 'graveyard', 1), ['Leatherback Baloth'], 'the next turn'); ok(!run(true, []).asked, 'nothing to sacrifice');
  });
  await C('Trinisphere', 'while untapped, a spell that would cost less than three mana costs three, after every other change (601.2f); more expensive ones don\'t change', () => {
    const cost = (name, field, tapped) => { const paid = [], g = game({ active: 1, p0: { battlefield: ['Trinisphere'] }, p1: { hand: [name], battlefield: field } }); if (tapped) g.obj[find(g, 'Trinisphere', 0, 'battlefield')].tapped = true; castOnly(g, 1, name, both({}, costs(paid))); return paid; };
    const isl = lands('Island', 6); eq(cost('Opt', isl), ['U2']); eq(manaIn(cost('Mox Opal', isl)), [3]); eq(manaIn(cost('Storm Crow', isl)), [3]); eq(manaIn(cost('Quantum Riddler', isl)), [5]); eq(cost('Opt', isl, true), ['U'], 'tapped'); eq(manaIn(cost('Opt', isl.concat('Damping Sphere'))), [3], 'its first spell');
  });
  await C('Damping Sphere', 'a land tapped for two or more mana makes {C} instead; each spell costs {1} more for each other spell that player cast this turn', () => {
    const tap = (land, sphere) => { const g = game({ p0: { battlefield: [land] }, p1: { battlefield: sphere ? ['Damping Sphere'] : [] } }), id = find(g, land, 0, 'battlefield'); E.run(g, E.activateManaAbility(g, 0, id, E.manaAbilities(g, 0).find(m => m.id === id).idx, null), both()); const p = g.players[0].pool; return [['W', 'U', 'B', 'R', 'G', 'C'].map(k => p[k] || 0).join(''), g.players[0].life]; };
    eq(tap('Ancient Tomb', false), ['000002', 18]); eq(tap('Ancient Tomb', true), ['000001', 18], 'the damage still happens'); eq(tap('Island', true), ['010000', 20], 'one mana isn\'t changed');
    const paid = [], g = game({ p0: { hand: ['Opt', 'Annul', 'Lightning Bolt'], battlefield: ['Damping Sphere', 'Mountain'].concat(lands('Island', 6)), library: lands('Opt', 3) }, p1: { hand: ['Opt'], battlefield: lands('Island', 2), library: lands('Opt', 3) } });
    castAndResolve(g, 0, 'Opt', both(costs(paid))); castAndResolve(g, 0, 'Lightning Bolt', both(costs(paid, { chooseTargets: [{ player: 1 }] }))); castAndResolve(g, 1, 'Opt', both({}, costs(paid))); eq(manaIn(paid), [1, 2, 1], 'the other player\'s count is their own');
  });
  await C('Grafdigger\'s Cage', 'creature cards in graveyards and libraries can\'t enter the battlefield, and players can\'t cast spells from there', () => {
    const run = cage => { const g = game({ p0: { hand: ['Lively Dirge'], battlefield: lands('Swamp', 4), graveyard: ['Llanowar Elves'] }, p1: { battlefield: cage ? ["Grafdigger's Cage"] : [] } }); castAndResolve(g, 0, 'Lively Dirge', both({ chooseModes: [1], chooseCards: (g2, q) => q.from.slice(0, 1) })); return names(g, 'graveyard', 0).includes('Llanowar Elves'); }; eq([run(false), run(true)], [false, true]);
    const flash = cage => { const g = game({ p0: { battlefield: lands('Mountain', 3), graveyard: ['Faithless Looting'] }, p1: { battlefield: cage ? ["Grafdigger's Cage"] : [] } }); return canCast(g, 0, find(g, 'Faithless Looting', 0, 'graveyard')); }; eq([flash(false), flash(true)], [true, false]);
    const g = game({ p0: { hand: ['Ephemerate', 'Storm Crow'], battlefield: ['Plains', 'Plains', 'Island', 'Island', "Grafdigger's Cage"] } }); castAndResolve(g, 0, 'Storm Crow', both()); castAndResolve(g, 0, 'Ephemerate', both({ chooseTargets: g2 => [{ obj: find(g2, 'Storm Crow', 0, 'battlefield') }] })); ok(onField(g, 0).includes('Storm Crow'), 'from hand and from exile are fine');
  });
  await C('Teferi, Time Raveler', 'opponents cast spells only when they could cast a sorcery; +1: until your next turn you may cast sorceries as though they had flash; -3: bounce up to one and draw', () => {
    const g = game({ p0: { hand: ['Preordain', 'Wind Drake'], battlefield: ['Teferi, Time Raveler'].concat(lands('Island', 4)), library: lands('Opt', 5) }, p1: { hand: ['Opt'], battlefield: ['Island', 'Tarmogoyf'] } }), t = find(g, 'Teferi, Time Raveler', 0, 'battlefield'), opt = find(g, 'Opt', 1, 'hand'), pre = find(g, 'Preordain', 0, 'hand'); eq(g.obj[t].counters.loyalty, 4);
    ok(!canCast(g, 1, opt), 'on your turn'); ok(useAbility(g, 0, t, a => a.cost.loyalty === 1, both())); eq(g.obj[t].counters.loyalty, 5); cleanup(g); nextTurnOf(g, 1); ok(canCast(g, 1, opt), 'its own main phase'); ok(canCast(g, 0, pre), 'a sorcery on their turn'); ok(!canCast(g, 0, find(g, 'Wind Drake', 0, 'hand')), 'a creature isn\'t a sorcery');
    const s = castOnly(g, 0, 'Preordain', both()); ok(s); ok(!canCast(g, 1, opt), 'with a spell on the stack');
    const g2 = game({ p0: { battlefield: ['Teferi, Time Raveler'], library: ['Opt', 'Annul'] }, p1: { battlefield: ['Tarmogoyf', 'Forest', 'Mox Opal'] } }), t2 = find(g2, 'Teferi, Time Raveler', 0, 'battlefield'); let n; ok(useAbility(g2, 0, t2, a => a.cost.loyalty === -3, both({ chooseTargets: (g3, q) => { n = [q.options.length, q.min]; return [{ obj: find(g3, 'Tarmogoyf', 1, 'battlefield') }]; } }))); eq([n, names(g2, 'hand', 1), names(g2, 'hand', 0), g2.obj[t2].counters.loyalty], [[2, 0], ['Tarmogoyf'], ['Opt'], 1]);
  });
  await C('Wear // Tear', 'Wear destroys an artifact, Tear an enchantment; fused from your hand it does both, for both costs (702.102)', () => {
    const mk = zone => game({ p0: { [zone]: ['Wear // Tear'], battlefield: ['Mountain', 'Mountain', 'Plains'] }, p1: { battlefield: ['Mox Opal', 'Blood Moon', 'Tarmogoyf'] } });
    const run = (face, alt) => { const paid = [], n = [], g = mk('hand'); castAndResolve(g, 0, 'Wear // Tear', both(costs(paid, { chooseTargets: (g2, q) => { n.push(q.options.length); return q.options; } })), face, alt); return [manaIn(paid), n, names(g, 'graveyard', 1).sort(), names(g, 'graveyard', 0)]; };
    eq(run(0, null), [[2], [1], ['Mox Opal'], ['Wear // Tear']]); eq(run(1, null), [[1], [1], ['Blood Moon'], ['Wear // Tear']]); eq(run(0, 'fuse'), [[3], [1, 1], ['Blood Moon', 'Mox Opal'], ['Wear // Tear']]);
    const g = mk('graveyard'), id = find(g, 'Wear // Tear', 0, 'graveyard'); g.permissions.push({ player: 0, ids: [id], cast: true, duration: null, ts: ++g.ts }); ok(canCast(g, 0, id, null)); ok(!canCast(g, 0, id, 'fuse'), 'fuse works only from your hand');
  });


  // ---------- batch 8: equip, "whenever you attack", "when you do", counters that do something ----------
  const stepOf = (g, name, d = both()) => { const k = E.STEPS.findIndex(s => s[1] === name); steps(g, k, k, d); };
  const pt = (g, id) => { const c = E.chars(g, id); return c.power + '/' + c.toughness; };
  const has = (g, id, k) => E.hasKeyword(E.chars(g, id), k);
  const bf = (g, p, name) => find(g, name, p, 'battlefield');
  const put = (g, id, kind, n) => E.run(g, E.putCounters(g, id, kind, n, g.obj[id].controller), both());
  const at = pick => ({ chooseTargets: (g2, q) => [].concat(pick(g2, q)).map(id => (id && id.player != null ? id : { obj: id })) });
  const isEquip = a => a.name === 'equip';

  await C('Shadowspear', 'equipped creature gets +1/+1, trample and lifelink; {1}: opponents\' permanents lose hexproof and indestructible this turn; equip {2} at sorcery speed (702.6a, 301.5)', () => {
    const g = game({ p0: { battlefield: ['Shadowspear', 'Grizzly Bears', 'Storm Crow'].concat(lands('Wastes', 6)) }, p1: { battlefield: ['Darksteel Myr', 'Gladecover Scout', 'Hill Giant'] } }), s = bf(g, 0, 'Shadowspear'), b = bf(g, 0, 'Grizzly Bears'), c = bf(g, 0, 'Storm Crow'); let n;
    ok(useAbility(g, 0, s, isEquip, both(at((g2, q) => { n = q.options.length; return b; })))); eq(n, 2, 'only creatures you control can be targeted'); eq([pt(g, b), has(g, b, 'trample'), has(g, b, 'lifelink')], ['3/3', true, true]);
    ok(useAbility(g, 0, s, isEquip, both(at(() => c)))); eq([pt(g, b), pt(g, c), has(g, b, 'lifelink')], ['2/2', '2/3', false], 'it moved');
    const m = bf(g, 1, 'Darksteel Myr'), sc = bf(g, 1, 'Gladecover Scout'); ok(has(g, m, 'indestructible') && has(g, sc, 'hexproof')); ok(useAbility(g, 0, s, a => !isEquip(a), both())); ok(!has(g, m, 'indestructible') && !has(g, sc, 'hexproof')); cleanup(g); ok(has(g, m, 'indestructible') && has(g, sc, 'hexproof'), 'only this turn');
    killIt(g, c); eq([g.obj[s].zone, g.obj[s].attachedTo], ['battlefield', null], 'it stays when the creature dies (704.5n)');
    const g2 = game({ step: 'upkeep', p0: { battlefield: ['Shadowspear', 'Grizzly Bears', 'Wastes', 'Wastes'] } }); ok(!useAbility(g2, 0, bf(g2, 0, 'Shadowspear'), isEquip, both(at(() => bf(g2, 0, 'Grizzly Bears')))), 'not in the upkeep');
  });
  await C('Cori-Steel Cutter', 'your second spell each turn makes a 1/1 white Monk with prowess that you may attach it to; equipped: +1/+1, trample, haste; equip {1}{R}', () => {
    const mk = () => game({ p0: { hand: ['Shock', 'Shock', 'Shock'], battlefield: ['Cori-Steel Cutter'].concat(lands('Mountain', 5)) } }), face = at(() => ({ player: 1 }));
    const g = mk(), e = bf(g, 0, 'Cori-Steel Cutter'), d = both(face); castAndResolve(g, 0, 'Shock', d); eq(bfOf(g, 0, 'Monk Token').length, 0, 'not the first'); castAndResolve(g, 0, 'Shock', d);
    const m = bfOf(g, 0, 'Monk Token')[0].id; eq([g.obj[e].attachedTo.obj, pt(g, m), has(g, m, 'haste'), has(g, m, 'trample'), has(g, m, 'prowess'), E.chars(g, m).colors.join('')], [m, '2/2', true, true, true, 'W']);
    castAndResolve(g, 0, 'Shock', d); eq([bfOf(g, 0, 'Monk Token').length, pt(g, m)], [1, '3/3'], 'not the third; prowess');
    const g2 = mk(), d2 = both(Object.assign({ yesNo: false }, face)); castAndResolve(g2, 0, 'Shock', d2); castAndResolve(g2, 0, 'Shock', d2); const m2 = bfOf(g2, 0, 'Monk Token')[0].id; eq([g2.obj[bf(g2, 0, 'Cori-Steel Cutter')].attachedTo, pt(g2, m2)], [null, '1/1']);
    const paid = []; ok(useAbility(g2, 0, bf(g2, 0, 'Cori-Steel Cutter'), isEquip, both(costs(paid, at(() => m2))))); eq([paid, pt(g2, m2)], [['1R'], '2/2']);
  });
  await C('Obsessive Pursuit', 'enters and your upkeep: lose 1 life, make a Clue; whenever you attack: X +1/+1 counters on an attacker, X the permanents you\'ve sacrificed this turn, lifelink with 3 or more', () => {
    const run = n => {
      const g = game({ p0: { hand: ['Obsessive Pursuit'], battlefield: ['Grizzly Bears', 'Hill Giant'].concat(lands('Swamp', 2), lands('Wastes', 6)), library: lands('Opt', 9) } }); castAndResolve(g, 0, 'Obsessive Pursuit', both()); eq([g.players[0].life, bfOf(g, 0, 'Clue Token').length], [19, 1]);
      upkeepOf(g, 0, both()); upkeepOf(g, 0, both()); eq([g.players[0].life, bfOf(g, 0, 'Clue Token').length], [17, 3]); for (const o of E.permanents(g)) o.tapped = false;
      for (let i = 0; i < n; i++) ok(useAbility(g, 0, bfOf(g, 0, 'Clue Token')[0].id, () => true, both()));
      const b = bf(g, 0, 'Grizzly Bears'); let opts; attackWith(g, [b], at((g2, q) => { opts = q.options.length; return b; })); eq(opts, 1, 'only an attacking creature'); return [pt(g, b), has(g, b, 'lifelink')];
    };
    eq([run(0), run(2), run(3)], [['2/2', false], ['4/4', false], ['5/5', true]]);
  });
  await C('Guide of Souls', 'another creature entering: 1 life and {E}; whenever you attack you may pay {E}{E}{E}; when you do, two +1/+1 counters and a flying counter on an attacker, which becomes an Angel too', () => {
    const g = game({ p0: { hand: ['Memnite', 'Memnite', 'Ornithopter'], battlefield: ['Guide of Souls', 'Grizzly Bears'] } }), b = bf(g, 0, 'Grizzly Bears'); castAndResolve(g, 0, 'Memnite', both()); castAndResolve(g, 0, 'Memnite', both()); eq([g.players[0].life, g.players[0].energy], [22, 2]);
    const g1 = E.clone(g); let asked = 0; attackWith(g1, [b], { yesNo: () => { asked++; return true; } }); eq([asked, pt(g1, b)], [0, '2/2'], 'two energy isn\'t enough');
    castAndResolve(g, 0, 'Ornithopter', both()); const g2 = E.clone(g); attackWith(g2, [b], { yesNo: false }); eq([g2.players[0].energy, pt(g2, b)], [3, '2/2'], 'may');
    attackWith(g, [b], at(() => b)); eq([g.players[0].energy, pt(g, b), has(g, b, 'flying'), g.obj[b].counters.flying, E.chars(g, b).subtypes], [0, '4/4', true, 1, ['Bear', 'Angel']]); cleanup(g); ok(has(g, b, 'flying') && E.chars(g, b).subtypes.includes('Angel'), 'it lasts');
  });
  await C('Dalkovan Encampment', 'tapped unless you control a Swamp or Mountain; {2}{W}, {T}: whenever you attack this turn, two 1/1 red Warriors enter tapped and attacking, sacrificed at the next end step', () => {
    const land = l => { const g = game({ p0: { hand: ['Dalkovan Encampment'], battlefield: [l] } }), id = playLand(g, 0, 'Dalkovan Encampment', both()); return [g.obj[id].tapped, colorsFrom(Object.assign(g, {}), 0, id).join('')]; }; eq([land('Plains')[0], land('Swamp'), land('Mountain')], [true, [false, 'W'], [false, 'W']]);
    const g = game({ p0: { battlefield: ['Dalkovan Encampment', 'Grizzly Bears'].concat(lands('Plains', 3)) } }), b = bf(g, 0, 'Grizzly Bears'); ok(useAbility(g, 0, bf(g, 0, 'Dalkovan Encampment'), a => !a.mana, both()));
    const g2 = E.clone(g); attackWith(g, [b], { chooseDefender: (g3, q) => q.options[0] }); const w = bfOf(g, 0, 'Warrior Token'); eq([w.length, w.every(o => o.tapped), g.combat.attackers.length, pt(g, w[0].id), E.chars(g, w[0].id).colors.join('')], [2, true, 3, '1/1', 'R']); endStep(g); eq(bfOf(g, 0, 'Warrior Token').length, 0);
    cleanup(g2); nextTurnOf(g2, 0); attackWith(g2, [b]); eq(bfOf(g2, 0, 'Warrior Token').length, 0, 'only this turn');
  });
  await C('Guiding Hydra', 'enters with X +1/+1 counters; at the beginning of combat on your turn you may remove one to put one on each other creature you control', () => {
    const g = game({ p0: { hand: ['Guiding Hydra'], battlefield: ['Grizzly Bears', 'Storm Crow'].concat(lands('Plains', 3)) }, p1: { battlefield: ['Hill Giant'] } }); castAndResolve(g, 0, 'Guiding Hydra', both({ chooseX: 2 })); const h = bf(g, 0, 'Guiding Hydra'); eq(pt(g, h), '3/2');
    const all = () => [h, bf(g, 0, 'Grizzly Bears'), bf(g, 0, 'Storm Crow'), bf(g, 1, 'Hill Giant')].map(id => pt(g, id)); stepOf(g, 'beginning of combat', both({ yesNo: false })); eq(all(), ['3/2', '2/2', '1/2', '3/3']); stepOf(g, 'beginning of combat'); eq(all(), ['2/1', '3/3', '2/3', '3/3']);
    g.obj[h].counters['+1/+1'] = 0; g.obj[h].damage = 0; const g2 = game({ p0: { hand: ['Guiding Hydra'], battlefield: ['Grizzly Bears'] } }); eq(g2.obj[bf(g2, 0, 'Grizzly Bears')].counters['+1/+1'] || 0, 0);
    const g3 = game({ active: 1, p0: { battlefield: ['Guiding Hydra', 'Grizzly Bears'] } }); put(g3, bf(g3, 0, 'Guiding Hydra'), '+1/+1', 1); stepOf(g3, 'beginning of combat'); eq(pt(g3, bf(g3, 0, 'Grizzly Bears')), '2/2', 'only on your turn');
  });
  await C('Leatherhead, Swamp Stalker', 'trample, enters with a hexproof counter; combat damage to a player: you may remove a counter; when you do, destroy an artifact or enchantment that player controls', () => {
    const mk = () => { const g = game({ p0: { hand: ['Leatherhead, Swamp Stalker', 'Memnite'], battlefield: lands('Forest', 4).concat(['Mox Opal']) }, p1: { hand: ['Shock'], battlefield: ['Shadowspear', 'Blood Moon', 'Grizzly Bears', 'Mountain'] } }); castAndResolve(g, 0, 'Leatherhead, Swamp Stalker', both()); return g; };
    const g = mk(), l = bf(g, 0, 'Leatherhead, Swamp Stalker'); eq([g.obj[l].counters.hexproof, has(g, l, 'hexproof'), has(g, l, 'trample'), pt(g, l)], [1, true, true, '5/4']);
    ok(!E.targetLegal(g, { filter: { kind: 'permanent', group: { types: ['creature'] } } }, { obj: l }, { src: find(g, 'Shock', 1, 'hand'), controller: 1 }), 'opponents can\'t target it');
    const hit = (g2, d) => { const id = bf(g2, 0, 'Leatherhead, Swamp Stalker'); g2.obj[id].controlSince = 0; const k = E.STEPS.findIndex(s => s[1] === 'declare attackers'); steps(g2, k, k + 2, both(Object.assign({ declareAttackers: [{ id, defender: { player: 1 } }] }, d))); };
    let n; hit(g, at((g2, q) => { n = q.options.length; return bf(g2, 1, 'Blood Moon'); })); eq([n, g.players[1].life, names(g, 'graveyard', 1), has(g, l, 'hexproof')], [2, 15, ['Blood Moon'], false], 'only that player\'s');
    const g2 = mk(); hit(g2, { yesNo: false }); eq([names(g2, 'graveyard', 1), has(g2, bf(g2, 0, 'Leatherhead, Swamp Stalker'), 'hexproof')], [[], true]);
    const g3 = mk(); g3.obj[bf(g3, 0, 'Leatherhead, Swamp Stalker')].counters = {}; hit(g3, {}); eq(names(g3, 'graveyard', 1), [], 'no counter to remove');
  });
  await C('Moonshadow', 'menace; a 7/7 with six -1/-1 counters; loses one whenever one or more permanent cards are put into your graveyard, once for all at the same time (603.2c)', () => {
    const g = game({ p0: { hand: ['Moonshadow', 'Damnation'], battlefield: ['Swamp', 'Evolving Wilds'].concat(lands('Swamp', 4)), library: ['Opt', 'Grizzly Bears', 'Forest', 'Shock', 'Shock', 'Shock'] } }); castAndResolve(g, 0, 'Moonshadow', both()); const m = bf(g, 0, 'Moonshadow'); eq([pt(g, m), g.obj[m].counters['-1/-1'], has(g, m, 'menace')], ['1/1', 6, true]);
    const mill = n => { E.run(g, E.moveTogether(g, g.players[0].zones.library.slice(0, n), 'graveyard', {}), both()); E.run(g, E.priority(g), both()); }; mill(3); eq(pt(g, m), '2/2', 'two permanent cards at once: one counter'); mill(3); eq(pt(g, m), '2/2', 'no permanent card');
    const g2 = game({ p0: { battlefield: ['Moonshadow'] }, p1: { battlefield: ['Grizzly Bears', 'Hill Giant'] } }), a = bf(g2, 0, 'Moonshadow'), b1 = bf(g2, 1, 'Grizzly Bears'), b2 = bf(g2, 1, 'Hill Giant'), k = E.STEPS.findIndex(s => s[1] === 'declare attackers');
    const blockWith = list => { const h = E.clone(g2); try { steps(h, k, k + 1, both({ declareAttackers: [{ id: a, defender: { player: 1 } }] }, { declareBlockers: list.map(id => ({ id, blocks: a })) })); return h.combat.blockers.length; } catch (e) { return e.engine ? 'refused' : String(e); } }; eq([blockWith([b1]), blockWith([b1, b2])], ['refused', 2]);
    killIt(g2, b1); eq(pt(g2, a), '1/1', 'another player\'s graveyard');
  });
  await C('Seasoned Cryomancer', 'enters: draw two, discard two; when nonland cards are discarded this way, tap up to that many creatures and put a stun counter on each (122.1d); {3}{U}{U}, exile from graveyard: draw two', () => {
    const run = hand => {
      const g = game({ p0: { hand: ['Seasoned Cryomancer'].concat(hand), battlefield: lands('Island', 3), library: lands('Opt', 5) }, p1: { battlefield: ['Grizzly Bears', 'Hill Giant', 'Storm Crow'] } }); let max = null;
      castAndResolve(g, 0, 'Seasoned Cryomancer', both(Object.assign({ chooseCards: (g2, q) => q.from.filter(id => hand.includes(g2.obj[id].card)).slice(0, 2) }, { chooseTargets: (g2, q) => { max = q.max; return q.options.filter(r => g2.obj[r.obj].controller === 1).slice(0, q.max); } }))); return [g, max];
    };
    const [g, max] = run(['Shock', 'Annul']); eq(max, 2); const t = E.permanents(g).filter(o => o.controller === 1 && o.tapped); eq([t.length, t.every(o => o.counters.stun === 1), names(g, 'hand', 0)], [2, true, ['Opt', 'Opt']]);
    const unt = () => { g.turn.n++; g.turn.active = 1; stepOf(g, 'untap'); return t.map(o => [o.tapped, o.counters.stun || 0]); }; eq([unt(), unt()], [[[true, 0], [true, 0]], [[false, 0], [false, 0]]], 'a stun counter is removed instead of untapping');
    eq([run(['Shock', 'Forest'])[1], run(['Forest', 'Island'])[1]], [1, null], 'no trigger with no nonland card');
    const g2 = game({ p0: { battlefield: lands('Island', 5), graveyard: ['Seasoned Cryomancer'], library: lands('Opt', 3) } }); ok(useAbility(g2, 0, find(g2, 'Seasoned Cryomancer', 0, 'graveyard'), () => true, both())); eq([names(g2, 'hand', 0).length, names(g2, 'exile')], [2, ['Seasoned Cryomancer']]);
  });
  await C('Ba Sing Se', 'tapped unless you control a basic land; earthbend 2: a land you control is a 0/0 creature with haste and two +1/+1 counters, and returns tapped when it dies or is exiled (701.66a)', () => {
    const land = l => { const g = game({ p0: { hand: ['Ba Sing Se'], battlefield: [l] } }); return g.obj[playLand(g, 0, 'Ba Sing Se', both())].tapped; }; eq([land('Watery Grave'), land('Swamp')], [true, false]);
    for (const zone of ['graveyard', 'exile']) {
      const g = game({ p0: { battlefield: ['Ba Sing Se', 'Watery Grave'].concat(lands('Forest', 3)) } }), w = bf(g, 0, 'Watery Grave'); ok(useAbility(g, 0, bf(g, 0, 'Ba Sing Se'), a => !a.mana, both(at(() => w)))); const c = E.chars(g, w); eq([pt(g, w), c.types.slice().sort(), has(g, w, 'haste')], ['2/2', ['creature', 'land'], true]); cleanup(g); eq(pt(g, w), '2/2', 'it lasts');
      E.run(g, E.move(g, w, zone, {}), both()); E.run(g, E.priority(g), both()); const w2 = bf(g, 0, 'Watery Grave'); eq([g.obj[w2].tapped, E.chars(g, w2).types, g.obj[w2].counters], [true, ['land'], {}], zone);
    }
    const g = game({ step: 'upkeep', p0: { battlefield: ['Ba Sing Se'].concat(lands('Forest', 3)) } }); ok(!useAbility(g, 0, bf(g, 0, 'Ba Sing Se'), a => !a.mana, both(at(() => bf(g, 0, 'Forest')))), 'only as a sorcery');
  });
  await C('Emperor of Bones', 'beginning of combat: exile up to one card from a graveyard; adapt 2 (701.46a); counters put on it: an exiled creature card enters with a finality counter and haste, sacrificed at the next end step', () => {
    const g = game({ p0: { battlefield: ['Emperor of Bones'].concat(lands('Swamp', 4)) }, p1: { graveyard: ['Hill Giant', 'Shock'] } }), e = bf(g, 0, 'Emperor of Bones'), exile = n => stepOf(g, 'beginning of combat', both(at(g2 => find(g2, n, 1, 'graveyard')))); exile('Hill Giant'); exile('Shock'); eq(names(g, 'exile').sort(), ['Hill Giant', 'Shock']); g.turn.step = 'main'; g.turn.phase = 'main1';
    const adapt = () => useAbility(g, 0, e, a => !a.mana, both()); let from; g.turn.priority = 0; const a = E.chars(g, e).abilities.find(x => x.kind === 'activated'); ok(E.run(g, E.activate(g, 0, e, a.idx), both()).ok); E.run(g, E.priority(g), both({ chooseCards: (g2, q) => { from = q.from.map(x => g2.obj[x].card); return q.from.slice(0, 1); } }));
    const h = E.permanents(g).find(o => o.card === 'Hill Giant'); eq([pt(g, e), from, h.controller, h.owner, h.counters.finality, has(g, h.id, 'haste')], ['4/4', ['Hill Giant'], 0, 1, 1, true]);
    ok(adapt()); eq(pt(g, e), '4/4', 'adapt does nothing with a +1/+1 counter on it'); endStep(g); eq([E.permanents(g).some(o => o.card === 'Hill Giant'), names(g, 'exile').filter(n => n === 'Hill Giant').length, names(g, 'graveyard', 1)], [false, 1, []], 'finality: exiled instead (122.1h)');
  });
  await C('Ghost Vacuum', '{T}: exile a card from a graveyard; {6}, {T}, sacrifice: each creature card exiled with it enters under your control with a flying counter, a 1/1 Spirit too; only as a sorcery', () => {
    const g = game({ p0: { battlefield: ['Ghost Vacuum'].concat(lands('Wastes', 6)), graveyard: ['Grizzly Bears'] }, p1: { graveyard: ['Hill Giant', 'Shock'] } }), v = bf(g, 0, 'Ghost Vacuum'), first = a => !a.cost.sacrificeSelf;
    for (const [n, p] of [['Hill Giant', 1], ['Shock', 1], ['Grizzly Bears', 0]]) { ok(useAbility(g, 0, v, first, both(at(g2 => find(g2, n, p, 'graveyard'))))); g.obj[v].tapped = false; } eq(names(g, 'exile').length, 3);
    const g2 = E.clone(g); g2.turn.step = 'upkeep'; ok(!useAbility(g2, 0, v, a => a.cost.sacrificeSelf, both()), 'only as a sorcery'); ok(useAbility(g, 0, v, a => a.cost.sacrificeSelf, both()));
    const c = E.permanents(g).filter(o => ['Hill Giant', 'Grizzly Bears'].includes(o.card)); eq([c.length, c.every(o => o.controller === 0 && o.counters.flying === 1 && pt(g, o.id) === '1/1' && has(g, o.id, 'flying')), E.chars(g, c.find(o => o.card === 'Hill Giant').id).subtypes, names(g, 'exile')], [2, true, ['Giant', 'Spirit'], ['Shock']]);
  });
  await C('The Ooze', 'a creature you control with +1/+1 counters leaving: a Mutagen token for each; {T}: exile a card from a graveyard and make a Mutagen', () => {
    const g = game({ p0: { battlefield: ['The Ooze', 'Grizzly Bears', 'Storm Crow'] }, p1: { battlefield: ['Hill Giant'], graveyard: ['Shock'] } }), n = () => bfOf(g, 0, 'Mutagen Token').length; put(g, bf(g, 0, 'Grizzly Bears'), '+1/+1', 3); put(g, bf(g, 1, 'Hill Giant'), '+1/+1', 2);
    killIt(g, bf(g, 0, 'Storm Crow')); eq(n(), 0, 'no counter on it'); killIt(g, bf(g, 1, 'Hill Giant')); eq(n(), 0, 'not yours'); E.run(g, E.move(g, bf(g, 0, 'Grizzly Bears'), 'hand', {}), both()); E.run(g, E.priority(g), both()); eq(n(), 3, 'leaving counts, not only dying');
    ok(useAbility(g, 0, bf(g, 0, 'The Ooze'), () => true, both(at(g2 => find(g2, 'Shock', 1, 'graveyard'))))); eq([n(), names(g, 'exile')], [4, ['Shock']]);
  });
  await C('Subtlety', 'flash, flying; enters: up to one creature or planeswalker spell goes on the top or bottom of its owner\'s library, as they choose; evoke by exiling a blue card', () => {
    const run = (spell, land, where) => {
      const g = game({ active: 1, p0: { hand: ['Subtlety', 'Opt', 'Shock'] }, p1: { hand: [spell], battlefield: land, library: ['Wastes'] } }); castOnly(g, 1, spell, both()); let who, n; g.turn.priority = 0; ok(E.run(g, E.cast(g, 0, find(g, 'Subtlety', 0, 'hand'), 0, 'evoke'), both({ chooseCards: (g2, q) => { eq(q.from.map(x => g2.obj[x].card), ['Opt']); return q.from; } })).ok);
      const d = both({ chooseTargets: (g2, q) => { n = q.options.length; return q.options; } }, {}), opt = (g2, q) => { who = q.who; return where; }; E.run(g, E.priority(g), { 0: (g2, q) => (q.type === 'chooseOption' ? opt(g2, q) : d[0](g2, q)), 1: (g2, q) => (q.type === 'chooseOption' ? opt(g2, q) : d[1](g2, q)) }); return [n, who, names(g, 'library', 1), names(g, 'graveyard', 0)];
    };
    eq(run('Hill Giant', lands('Mountain', 4), 'top'), [1, 1, ['Hill Giant', 'Wastes'], ['Subtlety']]); eq(run('Teferi, Time Raveler', ['Plains', 'Island', 'Island'], 'bottom').slice(0, 3), [1, 1, ['Wastes', 'Teferi, Time Raveler']]);
    const g = game({ p0: { hand: ['Subtlety'], battlefield: lands('Island', 4) } }); castAndResolve(g, 0, 'Subtlety', both({ chooseTargets: [] })); const s = bf(g, 0, 'Subtlety'); eq([pt(g, s), has(g, s, 'flying'), has(g, s, 'flash')], ['3/3', true, true]);
  });
  await C('Sphinx of False Conclusions', 'attacks: draw, then discard; dies, if it isn\'t a token: a token that\'s a copy of it', () => {
    const g = game({ p0: { battlefield: ['Sphinx of False Conclusions'], library: ['Opt', 'Opt'], hand: ['Shock'] } }), s = bf(g, 0, 'Sphinx of False Conclusions'); attackWith(g, [s], { chooseCards: (g2, q) => [q.from.find(x => g2.obj[x].card === 'Shock')] }); eq([names(g, 'hand', 0), names(g, 'graveyard', 0)], [['Opt'], ['Shock']]);
    killIt(g, s); const t = bfOf(g, 0, 'Sphinx of False Conclusions'); eq([t.length, !!t[0].token, pt(g, t[0].id), has(g, t[0].id, 'flying'), has(g, t[0].id, 'flash')], [1, true, '4/2', true, true]); killIt(g, t[0].id); eq(bfOf(g, 0, 'Sphinx of False Conclusions').length, 0, 'the token makes no copy');
  });
  await C('Wan Shi Tong, Librarian', 'enters: X +1/+1 counters, then draw half X rounded down (X from the spell, 107.3m); an opponent searching their library: a counter and a card', () => {
    const g = game({ p0: { hand: ['Wan Shi Tong, Librarian'], battlefield: ['Evolving Wilds'].concat(lands('Island', 7)), library: ['Opt', 'Opt', 'Opt', 'Opt', 'Forest'] }, p1: { battlefield: ['Evolving Wilds'], library: ['Forest', 'Shock'] } }); castAndResolve(g, 0, 'Wan Shi Tong, Librarian', both({ chooseX: 5 })); const w = bf(g, 0, 'Wan Shi Tong, Librarian'), n = () => [pt(g, w), names(g, 'hand', 0).length]; eq([n(), has(g, w, 'flying'), has(g, w, 'vigilance')], [['6/6', 2], true, true]);
    const pick = { chooseCards: (g2, q) => q.from.slice(0, 1) }; ok(useAbility(g, 1, bf(g, 1, 'Evolving Wilds'), () => true, both(pick, pick))); eq(n(), ['7/7', 3]); ok(useAbility(g, 0, bf(g, 0, 'Evolving Wilds'), () => true, both(pick, pick))); eq(n(), ['7/7', 3], 'your own search doesn\'t count');
  });
  await C('Captain James T. Kirk', 'enters or attacks: choose one; with no cards in hand, one or more', () => {
    const run = (hand, modes, how) => {
      const g = game({ p0: { hand: ['Captain James T. Kirk'].concat(hand), battlefield: ['Grizzly Bears'].concat(lands('Mountain', 3)), library: lands('Opt', 3) } }); let q0; const d = { chooseModes: (g2, q) => { q0 = [q.count, q.max]; return modes; } };
      if (how === 'enter') castAndResolve(g, 0, 'Captain James T. Kirk', both(d)); else { E.run(g, E.move(g, find(g, 'Captain James T. Kirk', 0, 'hand'), 'battlefield', {}), both()); g.pending = []; const k = bf(g, 0, 'Captain James T. Kirk'); g.obj[k].controlSince = 0; attackWith(g, [k], d); }
      return [q0, names(g, 'hand', 0), names(g, 'graveyard', 0), bfOf(g, 0, 'Officer Token').length, pt(g, bf(g, 0, 'Grizzly Bears'))];
    };
    eq(run(['Shock'], [0], 'enter'), [[1, 1], ['Opt'], ['Shock'], 0, '2/2']); eq(run([], [1, 2], 'enter'), [[1, 3], [], [], 1, '3/2']); eq(run(['Shock'], [2], 'attack'), [[1, 1], ['Shock'], [], 0, '3/2']); eq(run([], [0, 1, 2], 'attack'), [[1, 3], ['Opt'], [], 1, '3/2']);
  });
  await C('Kozilek\'s Command', 'choose two: X Eldrazi Spawn for a player, a player scries X and draws, exile a creature with mana value X or less, exile up to X cards from graveyards', () => {
    const mk = () => game({ p0: { hand: ["Kozilek's Command"], battlefield: lands('Wastes', 4), library: ['Shock', 'Opt', 'Annul'] }, p1: { battlefield: ['Grizzly Bears', 'Hill Giant'], graveyard: ['Shock', 'Opt', 'Annul'] } });
    const g = mk(); castAndResolve(g, 0, "Kozilek's Command", both({ chooseX: 2, chooseModes: [0, 1], chooseTargets: [{ player: 0 }], chooseCards: (g2, q) => (/bottom/.test(q.why) && q.min === 0 ? q.from : q.from.slice(0, q.min)) })); const sp = bfOf(g, 0, 'Eldrazi Spawn Token'); eq([sp.length, pt(g, sp[0].id), E.chars(g, sp[0].id).colors.length, colorsFrom(g, 0, sp[0].id), names(g, 'hand', 0), names(g, 'library', 0)], [2, '0/1', 0, ['C'], ['Annul'], ['Shock', 'Opt']]);
    const g2 = mk(), n = []; castAndResolve(g2, 0, "Kozilek's Command", both({ chooseX: 2, chooseModes: [2, 3], chooseTargets: (g3, q) => { n.push([q.options.length, q.min, q.max]); return q.options.slice(0, q.max); } })); eq([n, names(g2, 'exile').sort(), names(g2, 'graveyard', 1).length, onField(g2, 1)], [[[1, 1, 1], [3, 0, 2]], ['Grizzly Bears', 'Opt', 'Shock'], 1, ['Hill Giant']], 'Hill Giant costs 4');
  });
  await C('Fear of Missing Out', 'enters: discard, then draw; first attack each turn with delirium: untap a creature and an additional combat phase follows this one (500.8)', () => {
    const run = (gy, both2) => {
      const g = game({ p0: { battlefield: ['Fear of Missing Out'], graveyard: gy, library: lands('Opt', 5) }, p1: { life: 20, library: lands('Opt', 5) } }), f = bf(g, 0, 'Fear of Missing Out'); g.turn.n = 1; let combats = 0, unt = 0;
      const d = both({ declareAttackers: (g2, q) => { combats++; return q.options.length ? [{ id: f, defender: { player: 1 } }] : []; }, chooseTargets: () => { unt++; return [{ obj: f }]; } }); g.turn.active = 1; E.run(g, E.playTurn(g), d); return [combats, unt, g.players[1].life, g.turn.active];
    };
    eq(run(['Shock', 'Opt', 'Grizzly Bears'])[0], 1, 'three types: no'); const r = run(['Shock', 'Preordain', 'Grizzly Bears', 'Mox Opal']); eq(r.slice(0, 3), [2, 1, 16], 'attacks twice, triggers once');
    const g = game({ p0: { hand: ['Fear of Missing Out', 'Shock'], battlefield: ['Mountain', 'Mountain'], library: ['Opt'] } }); castAndResolve(g, 0, 'Fear of Missing Out', both()); eq([names(g, 'hand', 0), names(g, 'graveyard', 0)], [['Opt'], ['Shock']]);
  });
  await C('Deadly Cover-Up', 'destroy all creatures; with evidence 6 collected: exile a card from an opponent\'s graveyard and any number with its name from its owner\'s graveyard, hand and library; they draw for each from hand', () => {
    const run = evidence => {
      const g = game({ p0: { hand: ['Deadly Cover-Up'], battlefield: ['Storm Crow'].concat(lands('Swamp', 5)), graveyard: ['Hill Giant', 'Hill Giant', 'Shock'] }, p1: { hand: ['Shock', 'Annul'], battlefield: ['Grizzly Bears'], graveyard: ['Shock', 'Shock'], library: ['Shock', 'Opt', 'Opt', 'Opt'] } });
      castAndResolve(g, 0, 'Deadly Cover-Up', both({ yesNo: evidence, chooseCards: (g2, q) => (q.total ? q.from.filter(x => g2.obj[x].card === 'Hill Giant') : /any number/.test(q.why) ? q.from : q.from.filter(x => g2.obj[x].card === 'Shock').slice(0, 1)) })); return [names(g, 'exile').sort(), names(g, 'graveyard', 1).sort(), names(g, 'hand', 1).sort(), names(g, 'library', 1).length, onField(g, 0).includes('Storm Crow')];
    };
    eq(run(false), [[], ['Grizzly Bears', 'Shock', 'Shock'], ['Annul', 'Shock'], 4, false]); eq(run(true), [['Hill Giant', 'Hill Giant', 'Shock', 'Shock', 'Shock', 'Shock'], ['Grizzly Bears'], ['Annul', 'Opt'], 2, false]);
  });
  await C('The Theorist, Jace Beleren', 'each opponent\'s draw step: you draw; +1: a 1/1 blue Illusion; -2: for each opponent, up to one artifact or creature to hand; -6: draw three, then X counters on each creature, X the cards in your hand', () => {
    const J = 'The Theorist, Jace Beleren', g = game({ p0: { battlefield: [J], library: lands('Opt', 9) }, p1: { battlefield: ['Hill Giant', 'Mox Opal', 'Blood Moon'], library: lands('Shock', 3) }, p2: { battlefield: ['Storm Crow', 'Memnite'], library: lands('Shock', 3) } }), j = bf(g, 0, J), d = a => ({ 0: player(a || {}), 1: player(), 2: player() });
    g.turn.active = 1; stepOf(g, 'draw', d()); eq([names(g, 'hand', 0).length, names(g, 'hand', 1).length], [1, 1]); g.turn.n++; g.turn.active = 0; stepOf(g, 'draw', d()); eq(names(g, 'hand', 0).length, 2, 'your own draw step: only your draw');
    g.turn.step = 'main'; g.turn.phase = 'main1'; const loy = (n, a) => { g.turn.n++; return useAbility(g, 0, j, x => x.cost.loyalty === n, d(a)); }; ok(loy(1)); const il = bfOf(g, 0, 'Illusion Token')[0].id; eq([pt(g, il), E.chars(g, il).colors, g.obj[j].counters.loyalty], ['1/1', ['U'], 4]);
    let n; const g2 = E.clone(g); g2.turn.n++; const two = useAbility(g2, 0, j, x => x.cost.loyalty === -2, d(at(g3 => [bf(g3, 1, 'Hill Giant'), bf(g3, 1, 'Mox Opal')]))); ok(!two, 'at most one for each opponent');
    ok(loy(-2, { chooseTargets: (g3, q) => { n = [q.options.length, q.min, q.max]; return [{ obj: bf(g3, 1, 'Hill Giant') }, { obj: bf(g3, 2, 'Storm Crow') }]; } })); eq([n, names(g, 'hand', 1).includes('Hill Giant'), names(g, 'hand', 2)], [[4, 0, 2], true, ['Storm Crow']]);
    g.obj[j].counters.loyalty = 6; ok(loy(-6)); eq([names(g, 'hand', 0).length, pt(g, il)], [5, '6/6']);
  });
  // ---------- batch 9: mana with strings attached, exert, ascend, protection from colors, bestow, preparation cards, modal double-faced cards ----------
  // Makes mana with one of a permanent's mana abilities.
  const makeMana = (g, p, id, pred, color) => { const m = E.manaAbilities(g, p).find(x => x.id === id && pred(x.ability)); ok(m, 'no such mana ability'); E.run(g, E.activateManaAbility(g, p, id, m.idx, color), both({ chooseColor: color }, { chooseColor: color })); };
  const special = a => !!a.effect[0].spec;
  const tryCast = (g, p, name, d = {}, face = 0, alt = null, zone = 'hand') => { g.turn.priority = p; return E.run(g, E.cast(g, p, find(g, name, p, zone), face, alt), both(d, d)); };
  const passAll = (g, d = both()) => E.run(g, E.priority(g), d);
  const target = pick => ({ chooseTargets: (g, q) => { const id = pick(g); return [id && id.player != null ? id : { obj: id }]; } });

  await C('Great Hall of the Biblioplex', '1 life: a color for instants and sorceries only; {5}: a 2/4 Wizard for the rest of the game, still a land, +1/+0 for each instant or sorcery', () => {
    const G = 'Great Hall of the Biblioplex', g = game({ p0: { hand: ['Shock', 'Ragavan, Nimble Pilferer'], battlefield: [G] }, p1: {} }), h = bf(g, 0, G);
    makeMana(g, 0, h, special, 'R'); eq([g.players[0].life, g.players[0].special.map(m => m.s), g.players[0].pool.R], [19, ['R'], 0]);
    ok(!tryCast(g, 0, 'Ragavan, Nimble Pilferer').ok, 'not for a creature spell'); eq(names(g, 'hand', 0).length, 2, 'the cast was taken back'); eq(g.players[0].special.length, 1, 'the mana is still there');
    ok(tryCast(g, 0, 'Shock', target(() => ({ player: 1 }))).ok); passAll(g); eq([g.players[1].life, g.players[0].special.length], [18, 0]);
    const g2 = game({ p0: { hand: ['Shock'], battlefield: [G].concat(lands('Mountain', 11)) }, p1: { battlefield: ['Hill Giant'] } }), k = bf(g2, 0, G); activate(g2, 0, k, both()); const c = E.chars(g2, k);
    eq([pt(g2, k), c.types.slice().sort(), c.subtypes], ['2/4', ['creature', 'land'], ['Wizard']]); const n = g2.effects.length; activate(g2, 0, k, both()); eq(g2.effects.length, n, 'it is a creature already');
    castAndResolve(g2, 0, 'Shock', both(target(() => ({ player: 1 })))); eq(pt(g2, k), '3/4'); cleanup(g2); eq(pt(g2, k), '2/4', 'only the +1/+0 ends');
  });
  await C('Cavern of Souls', 'choose a creature type; colored mana only for creature spells of that type, which can\'t be countered', () => {
    const run = (type, src) => {
      const g = game({ p0: { hand: ['Cavern of Souls', 'Ragavan, Nimble Pilferer', 'Goblin Piker'], battlefield: ['Mountain'] }, p1: { hand: ['Counterspell'], battlefield: ['Island', 'Island'] } }); let opts;
      const c = playLand(g, 0, 'Cavern of Souls', both({ chooseOption: (g2, q) => { opts = q.options; return type; } })); ok(opts.includes('Pirate') && opts.includes('Goblin') && !opts.includes('Artifact') && !opts.includes('Equipment'), 'creature types only');
      if (src === 'cavern') makeMana(g, 0, c, special, 'R'); else makeMana(g, 0, bf(g, 0, 'Mountain'), a => !special(a), 'R');
      if (type === 'Goblin') return tryCast(g, 0, 'Ragavan, Nimble Pilferer').ok;
      const r = tryCast(g, 0, 'Ragavan, Nimble Pilferer'); if (!r.ok) return false; const s = castOnly(g, 1, 'Counterspell', both({}, target(() => r.id))); ok(s != null); passAll(g); return onField(g, 0).includes('Ragavan, Nimble Pilferer');
    };
    eq(run('Pirate', 'cavern'), true, 'can\'t be countered'); eq(run('Pirate', 'mountain'), false, 'other mana: countered');
    const g = game({ p0: { hand: ['Cavern of Souls', 'Ragavan, Nimble Pilferer'] } }), c = playLand(g, 0, 'Cavern of Souls', both({ chooseOption: 'Goblin' })); makeMana(g, 0, c, special, 'R'); ok(!tryCast(g, 0, 'Ragavan, Nimble Pilferer').ok, 'not a Goblin');
    const g2 = game({ p0: { hand: ['Cavern of Souls'], battlefield: ['Shock'].slice(1) } }), c2 = playLand(g2, 0, 'Cavern of Souls', both({ chooseOption: 'Goblin' })); makeMana(g2, 0, c2, a => !special(a)); eq([g2.players[0].pool.C, g2.players[0].special.length], [1, 0], 'its colorless mana has no strings');
  });
  await C('Tablet of Discovery', 'enters: mill a card, you may play it this turn; {T}: {R}, or {R}{R} for instants and sorceries only', () => {
    const g = game({ p0: { hand: ['Tablet of Discovery'], battlefield: lands('Mountain', 4), library: ['Shock', 'Opt'] }, p1: {} }); castAndResolve(g, 0, 'Tablet of Discovery', both()); eq(names(g, 'graveyard', 0), ['Shock']); const s = find(g, 'Shock', 0, 'graveyard');
    ok(canCast(g, 0, s), 'this turn'); const later = E.clone(g); cleanup(later); nextTurnOf(later, 0); for (const o of E.permanents(later)) o.tapped = false; ok(!canCast(later, 0, s), 'not next turn');
    castAndResolve(g, 0, 'Shock', both(target(() => ({ player: 1 }))), 0, null, 'graveyard'); eq(g.players[1].life, 18);
    const g2 = game({ p0: { hand: ['Lightning Strike', 'Goblin Piker'], battlefield: ['Tablet of Discovery'] }, p1: {} }), t = bf(g2, 0, 'Tablet of Discovery'); makeMana(g2, 0, t, special); eq(g2.players[0].special.length, 2);
    ok(!tryCast(g2, 0, 'Goblin Piker').ok); ok(tryCast(g2, 0, 'Lightning Strike', target(() => ({ player: 1 }))).ok); passAll(g2); eq(g2.players[1].life, 17);
    const g3 = game({ p0: { battlefield: ['Tablet of Discovery'] } }); makeMana(g3, 0, bf(g3, 0, 'Tablet of Discovery'), a => !special(a)); eq(g3.players[0].pool.R, 1);
  });
  await C('Superior Spider-Man', 'may enter as a copy of a creature card in any graveyard, but named Superior Spider-Man, 4/4, and a Spider Human Hero too; then that card is exiled', () => {
    const S = 'Superior Spider-Man', mk = gy => game({ p0: { hand: [S], battlefield: ['Island', 'Swamp', 'Island', 'Island'], library: lands('Opt', 3) }, p1: { graveyard: gy } }), first1 = { chooseCards: (g, q) => q.from.slice(0, Math.max(1, q.min)) };
    const g = mk(['Shock', 'Vampire Nighthawk']); castAndResolve(g, 0, S, both(first1)); const c = E.chars(g, g.zones.battlefield.find(id => g.obj[id].card === S));
    eq([c.name, c.power, c.toughness, c.subtypes.slice().sort(), c.manaValue, c.colors], [S, 4, 4, ['Hero', 'Human', 'Shaman', 'Spider', 'Vampire'], 3, ['B']]); ok(E.hasKeyword(c, 'flying') && E.hasKeyword(c, 'lifelink') && E.hasKeyword(c, 'deathtouch')); eq([names(g, 'graveyard', 1), names(g, 'exile')], [['Shock'], ['Vampire Nighthawk']]);
    const g2 = mk(['Angel of Mercy']); castAndResolve(g2, 0, S, both(first1)); eq(g2.players[0].life, 23, 'the copy\'s own enters ability works');
    const g3 = mk(['Vampire Nighthawk']); castAndResolve(g3, 0, S, both({ yesNo: false, chooseCards: [] })); eq([pt(g3, bf(g3, 0, S)), has(g3, bf(g3, 0, S), 'flying'), names(g3, 'graveyard', 1)], ['4/4', false, ['Vampire Nighthawk']], 'declined');
    const g4 = mk(['Shock']); castAndResolve(g4, 0, S, both()); eq(onField(g4, 0).includes(S), true, 'nothing to copy');
  });
  await C('Urza\'s Saga', 'a land only; I: {T} for {C}; II: {2},{T} for a Construct as big as your artifacts; III: an artifact with mana cost {0} or {1} onto the battlefield, then it is sacrificed', () => {
    const U = 'Urza\'s Saga', g = game({ p0: { hand: [U], battlefield: ['Mox Opal', 'Island', 'Island'], library: ['Memnite', 'Sol Ring', 'Chalice of the Void', 'Shock', 'Tablet of Discovery'] } }); g.turn.priority = 0; eq(E.castOptions(g, 0).filter(a => a.id === find(g, U, 0, 'hand')).map(a => a.act), ['land']);
    const u = playLand(g, 0, U, both()); eq([colorsFrom(g, 0, u), offers(g, 0, u)], [['C'], 1]); put(g, u, 'lore', 1); passAll(g); eq(E.chars(g, u).abilities.filter(a => a.kind === 'activated').length, 2, 'it keeps both');
    ok(useAbility(g, 0, u, a => !a.mana, both())); const con = bfOf(g, 0, 'Construct Token')[0].id; eq([pt(g, con), E.chars(g, con).colors, E.chars(g, con).types.slice().sort()], ['2/2', [], ['artifact', 'creature']]);
    E.run(g, E.move(g, find(g, 'Sol Ring', 0, 'library'), 'battlefield', {}), both()); eq(pt(g, con), '3/3'); E.run(g, E.move(g, bf(g, 0, 'Sol Ring'), 'library', {}), both()); eq(pt(g, con), '2/2');
    let found; put(g, u, 'lore', 1); passAll(g, both({ chooseCards: (g2, q) => { found = cardsOf(g2, q); return q.from.filter(x => g2.obj[x].card === 'Memnite'); } })); eq([found, onField(g, 0).includes('Memnite'), pt(g, con), names(g, 'graveyard', 0)], [['Memnite', 'Sol Ring'], true, '3/3', [U]]);
  });
  await C('Arena of Glory', 'enters tapped without a Mountain; exert: {R}{R}, and a creature spell it helps pay for has haste; it stays tapped in your next untap step only', () => {
    const A = 'Arena of Glory', enter = field => { const g = game({ p0: { hand: [A], battlefield: field } }); return g.obj[playLand(g, 0, A, both())].tapped; }; eq([enter([]), enter(['Mountain'])], [true, false]);
    const g = game({ p0: { hand: ['Goblin Piker', 'Shock'], battlefield: [A, 'Mountain', 'Mountain'], library: lands('Opt', 5) }, p1: { library: lands('Opt', 5) } }), a = bf(g, 0, A);
    makeMana(g, 0, bf(g, 0, 'Mountain'), () => true); makeMana(g, 0, a, special); eq([g.players[0].special.length, g.players[0].pool.R], [2, 0], 'the {R} paid for it'); ok(tryCast(g, 0, 'Goblin Piker').ok); passAll(g); const p = bf(g, 0, 'Goblin Piker'); ok(has(g, p, 'haste')); cleanup(g); ok(!has(g, p, 'haste'), 'until end of turn');
    const untap = who => { g.turn.n++; g.turn.active = who; stepOf(g, 'untap'); return g.obj[a].tapped; }; eq([untap(1), untap(0), untap(1), untap(0)], [true, true, true, false]);
    const g2 = game({ p0: { hand: ['Goblin Piker'], battlefield: [A, 'Mountain', 'Mountain', 'Mountain'] } }); for (const id of g2.zones.battlefield.filter(x => g2.obj[x].card === 'Mountain').slice(0, 2)) makeMana(g2, 0, id, () => true); ok(tryCast(g2, 0, 'Goblin Piker').ok); passAll(g2); ok(!has(g2, bf(g2, 0, 'Goblin Piker'), 'haste'), 'other mana');
  });
  await C('Ocelot Pride', 'your end step, if you gained life: a 1/1 Cat, and with the city\'s blessing a copy of each token that entered this turn; the blessing lasts all game', () => {
    const O = 'Ocelot Pride', mk = n => game({ p0: { battlefield: [O].concat(lands('Plains', n)) }, p1: { battlefield: lands('Plains', 12) } }), cats = g => bfOf(g, 0, 'Cat Token').length, end = (g, gain) => { g.turn.n++; g.turn.active = 0; if (gain) E.gainLife(g, 0, 1); endStep(g); return cats(g); };
    const a = mk(3); eq([end(a, false), end(a, true), a.players[0].blessing], [0, 1, false]);
    const b = mk(8); eq([end(b, true), b.players[0].blessing, b.players[1].blessing], [2, true, false], 'the Cat is the tenth permanent'); eq(pt(b, bfOf(b, 0, 'Cat Token')[1].id), '1/1');
    for (const id of b.zones.battlefield.filter(x => b.obj[x].card === 'Plains' && b.obj[x].controller === 0)) E.run(b, E.move(b, id, 'graveyard', {}), both()); eq(end(b, true), 4, 'still blessed; only this turn\'s token is copied');
    const c = mk(8); E.gainLife(c, 0, 1); c.turn.active = 1; endStep(c); eq(cats(c), 0, 'not on another player\'s turn');
  });
  await C('Sanctifier en-Vec', 'protection from black and from red; enters: exile black and red cards from all graveyards; black and red objects are exiled instead of going to a graveyard', () => {
    const S = 'Sanctifier en-Vec', g = game({ p0: { hand: [S], battlefield: ['Plains', 'Plains'], graveyard: ['Shock', 'Opt'] }, p1: { graveyard: ['Doom Blade', 'Grizzly Bears'] } }); castAndResolve(g, 0, S, both()); eq([names(g, 'exile').sort(), names(g, 'graveyard', 0), names(g, 'graveyard', 1)], [['Doom Blade', 'Shock'], ['Opt'], ['Grizzly Bears']]);
    const g2 = game({ p0: { battlefield: [S, 'Hill Giant', 'Storm Crow'] }, p1: { hand: ['Lightning Bolt', 'Swords to Plowshares', 'Pyroclasm'], battlefield: ['Goblin Piker', 'Grizzly Bears', 'Mountain', 'Plains', 'Mountain', 'Mountain'] } }), s = bf(g2, 0, S), seen = {};
    const see = name => target(() => ({ player: 0 })) && ({ chooseTargets: (g3, q) => { seen[name] = q.options.some(o => o.obj === s); return [q.options.find(o => o.obj === bf(g3, 0, 'Hill Giant'))]; } });
    g2.turn.active = 1; castAndResolve(g2, 1, 'Lightning Bolt', both({}, see('red'))); eq([names(g2, 'exile').sort(), names(g2, 'graveyard', 0)], [['Hill Giant', 'Lightning Bolt'], []], 'both are red');
    castAndResolve(g2, 1, 'Swords to Plowshares', both({}, { chooseTargets: (g3, q) => { seen.white = q.options.some(o => o.obj === s); return [{ obj: bf(g3, 0, 'Storm Crow') }]; } })); eq(seen, { red: false, white: true }); eq(names(g2, 'graveyard', 1), ['Swords to Plowshares'], 'white: as usual');
    castAndResolve(g2, 1, 'Pyroclasm', both()); eq([onField(g2, 0), g2.obj[s].damage || 0, names(g2, 'graveyard', 1).includes('Grizzly Bears')], [[S], 0, true], 'red damage is prevented');
    const g3 = game({ p0: { battlefield: [S] }, p1: { battlefield: ['Goblin Piker', 'Grizzly Bears'] } }), s3 = bf(g3, 0, S), block = name => { const g4 = E.clone(g3); attackWith(g4, [s3]); try { stepOf(g4, 'declare blockers', both({}, { declareBlockers: [{ id: bf(g4, 1, name), blocks: s3 }] })); return true; } catch (e) { return !/protection/.test(e.message); } }; eq([block('Goblin Piker'), block('Grizzly Bears')], [false, true]);
  });
  await C('Detective\'s Phoenix', 'bestow for {R} and evidence 6: an Aura giving +2/+2, flying and haste, from hand or graveyard; it stays as a creature when it comes loose or its target is gone', () => {
    const P = 'Detective\'s Phoenix', G = 'Grizzly Bears', mk = (zone, gy = ['Hill Giant', 'Murder']) => game({ p0: { [zone]: zone === 'graveyard' ? [P].concat(gy) : [P], ...(zone === 'hand' ? { graveyard: gy } : {}), battlefield: [G, 'Mountain', 'Mountain', 'Mountain'] }, p1: { hand: ['Shock'], battlefield: ['Mountain'] } }), all = { chooseCards: (g, q) => q.from }, on = Object.assign({}, all, target(g => bf(g, 0, G)));
    const g0 = mk('hand'); castAndResolve(g0, 0, P, both()); eq([pt(g0, bf(g0, 0, P)), has(g0, bf(g0, 0, P), 'flying'), g0.obj[bf(g0, 0, P)].attachedTo || null], ['2/2', true, null]);
    for (const zone of ['hand', 'graveyard']) {
      const g = mk(zone); castAndResolve(g, 0, P, both(on), 0, 'bestow', zone); const p = bf(g, 0, P), b = bf(g, 0, G), c = E.chars(g, p); eq([c.types, c.subtypes, c.power, pt(g, b), has(g, b, 'flying'), has(g, b, 'haste'), names(g, 'exile').sort(), names(g, 'graveyard', 0)], [['enchantment'], ['Aura'], null, '4/4', true, true, ['Hill Giant', 'Murder'], []], zone);
      killIt(g, b); const c2 = E.chars(g, bf(g, 0, P)); eq([c2.types.slice().sort(), c2.subtypes, pt(g, p)], [['creature', 'enchantment'], ['Phoenix'], '2/2'], 'it stays');
    }
    const gy = mk('graveyard'), id = find(gy, P, 0, 'graveyard'); eq([canCast(gy, 0, id, 'bestow'), canCast(gy, 0, id, null)], [true, false], 'from the graveyard only with bestow'); const few = mk('graveyard', ['Hill Giant']); ok(!canCast(few, 0, find(few, P, 0, 'graveyard')), 'mana value 4 isn\'t enough, and it can\'t be its own evidence');
    const g = mk('hand'), sp = castOnly(g, 0, P, both(on), 'bestow'); ok(!E.chars(g, sp).types.includes('creature'), 'an Aura spell'); castOnly(g, 1, 'Shock', both({}, target(g2 => bf(g2, 0, G)))); passAll(g); eq([onField(g, 0).filter(x => x === P || x === G), pt(g, bf(g, 0, P))], [[P], '2/2'], 'its target died: a creature');
  });
  await C('Emeritus of Ideation', 'flying, ward {2}; enters prepared: its controller may cast a copy of Ancestral Recall from exile once; attacking and exiling eight cards prepares it again', () => {
    const M = 'Emeritus of Ideation', A = 'Ancestral Recall', me = target(() => ({ player: 0 })), copies = g => g.zones.exile.filter(id => g.obj[id].token), offer = (g, p) => { g.turn.priority = p; return E.castOptions(g, p).filter(a => copies(g).includes(a.id)).length; };
    const g = game({ p0: { hand: [M], battlefield: lands('Island', 7), library: lands('Opt', 9), graveyard: lands('Shock', 7) }, p1: { hand: ['Shock'], battlefield: ['Mountain', 'Mountain', 'Mountain', 'Island'], library: lands('Opt', 5) } }); g.turn.priority = 0; eq(E.castOptions(g, 0).filter(a => a.id === find(g, M, 0, 'hand')).length, 1, 'only the creature can be cast from hand');
    castAndResolve(g, 0, M, both()); const m = bf(g, 0, M); eq([copies(g).length, offer(g, 0), offer(g, 1), pt(g, m)], [1, 1, 0, '5/5']); passAll(g); eq(copies(g).length, 1, 'it stays in exile');
    const gone = E.clone(g); killIt(gone, m); eq(copies(gone).length, 0, 'the copy goes with it');
    castId(g, 0, copies(g)[0], both(me)); eq([names(g, 'hand', 0).length, !!g.obj[m].prepared, copies(g).length, names(g, 'graveyard', 0).length], [3, false, 0, 7]);
    g.obj[m].controlSince = 0; const no = E.clone(g); attackWith(no, [m]); eq(copies(no).length, 0, 'seven cards aren\'t enough'); E.makeObject(g, { card: 'Shock', owner: 0, zone: 'graveyard' }); attackWith(g, [m]); eq([copies(g).length, names(g, 'graveyard', 0).length, offer(g, 0) + (g.obj[m].prepared ? 1 : 0)], [1, 0, 2]);
    const ward = pays => { const g2 = game({ p0: { battlefield: [M] }, p1: { hand: ['Shock'], battlefield: lands('Mountain', 3) } }), m2 = bf(g2, 0, M); castAndResolve(g2, 1, 'Shock', both({}, Object.assign(target(() => m2), pays ? { payOptional: payIt } : {}))); return [g2.obj[m2].damage || 0, names(g2, 'graveyard', 1)]; }; eq([ward(false), ward(true)], [[0, ['Shock']], [2, ['Shock']]]);
  });
  await C('Sink into Stupor', 'either face: return a spell or nonland permanent an opponent controls to hand, or play the land, untapped for 3 life', () => {
    const S = 'Sink into Stupor', L = 'Soporific Springs', mk = () => game({ p0: { hand: [S], battlefield: ['Island', 'Island', 'Island', 'Storm Crow'] }, p1: { hand: ['Grizzly Bears'], battlefield: ['Hill Giant', 'Forest', 'Forest'] } });
    const g = mk(); let n; castAndResolve(g, 0, S, both({ chooseTargets: (g2, q) => { n = q.options.map(o => g2.obj[o.obj].card); return [{ obj: bf(g2, 1, 'Hill Giant') }]; } })); eq([n, names(g, 'hand', 1).sort(), names(g, 'graveyard', 0)], [['Hill Giant'], ['Grizzly Bears', 'Hill Giant'], [S]]);
    const g2 = mk(); g2.turn.active = 1; const sp = castOnly(g2, 1, 'Grizzly Bears', both()); castOnly(g2, 0, S, both(target(() => sp))); passAll(g2); eq([names(g2, 'hand', 1), onField(g2, 1)], [['Grizzly Bears'], ['Forest', 'Forest', 'Hill Giant']], 'the spell goes back');
    const g3 = mk(); g3.turn.priority = 0; const id = find(g3, S, 0, 'hand'); eq(E.castOptions(g3, 0).filter(a => a.id === id).map(a => a.act + (a.face || 0)).sort(), ['cast0', 'land1']);
    const land = pay => { const g4 = mk(); g4.turn.priority = 0; E.run(g4, E.playLand(g4, 0, id, 1), both({ yesNo: pay })); const l = g4.zones.battlefield.find(x => g4.obj[x].card === S), c = E.chars(g4, l); eq([c.name, c.types, c.manaValue, g4.players[0].landsThisTurn], [L, ['land'], 0, 1]); if (pay) eq(colorsFrom(g4, 0, l), ['U']); return [g4.obj[l].tapped, g4.players[0].life]; }; eq([land(true), land(false)], [[false, 17], [true, 20]]);
  });
  await C('Ajani, Nacatl Pariah', 'enters: a Cat Warrior; when other Cats you control die: exile and return transformed; +2: counters on Cats; 0: a Cat Warrior, and with another red permanent, damage equal to your creatures; -4: each opponent keeps one of each type', () => {
    const A = 'Ajani, Nacatl Pariah', W = 'Cat Warrior Token', g = game({ p0: { hand: [A], battlefield: ['Plains', 'Plains'], library: ['Goblin Piker', 'Doubling Season'] }, p1: { battlefield: ['Hill Giant', 'Grizzly Bears', 'Memnite', 'Mox Opal', 'Blood Moon', 'Forest', 'Forest'] } }); castAndResolve(g, 0, A, both()); const w = bfOf(g, 0, W)[0].id; eq(pt(g, w), '2/1');
    const no = E.clone(g); E.run(no, E.move(no, w, 'graveyard', {}), both()); passAll(no, both({ yesNo: false })); eq(E.chars(no, bf(no, 0, A)).name, A, 'you may');
    const wrath = E.clone(g); E.run(wrath, E.moveTogether(wrath, [w, bf(wrath, 0, A)], 'graveyard', {}), both()); passAll(wrath); eq([onField(wrath, 0), names(wrath, 'graveyard', 0)], [['Plains', 'Plains'], [A]], 'he died with it: he stays in the graveyard');
    killIt(g, w); const a = bf(g, 0, A); eq([E.chars(g, a).name, E.chars(g, a).types, g.obj[a].counters.loyalty, E.chars(g, a).manaValue], ['Ajani, Nacatl Avenger', ['planeswalker'], 3, 2]);
    const loy = (n, d = {}) => { g.turn.n++; return useAbility(g, 0, a, x => x.cost.loyalty === n, both(d)); }; let asked = 0; const hit = { chooseTargets: () => { asked++; return [{ player: 1 }]; } };
    ok(loy(0, hit)); eq([bfOf(g, 0, W).length, asked, g.players[1].life], [1, 0, 20], 'Ajani himself is red, but it must be another permanent'); ok(loy(2)); eq([pt(g, bfOf(g, 0, W)[0].id), g.obj[a].counters.loyalty], ['3/2', 5]);
    const enter = (g2, name) => E.run(g2, E.move(g2, find(g2, name, 0, 'library'), 'battlefield', {}), both()); enter(g, 'Goblin Piker'); const ds = E.clone(g); ok(loy(0, hit)); eq([asked, g.players[1].life], [1, 17], 'three creatures');
    enter(ds, 'Doubling Season'); ds.turn.n++; asked = 0; ok(useAbility(ds, 0, a, x => x.cost.loyalty === 0, both(hit))); eq([asked, ds.players[1].life, bfOf(ds, 0, W).length], [2, 12, 3], 'two tokens: it triggers for each, four creatures each time');
    const kept = []; g.turn.n++; ok(useAbility(g, 0, a, x => x.cost.loyalty === -4, both({}, { chooseCards: (g2, q) => { kept.push([q.keepType, cardsOf(g2, q)]); return q.from.filter(x => g2.obj[x].card === (q.keepType === 'enchantment' ? 'Blood Moon' : 'Memnite')); } })));
    eq([kept, onField(g, 1), names(g, 'graveyard', 1).sort(), g.obj[a].counters.loyalty], [[['artifact', ['Memnite', 'Mox Opal']], ['creature', ['Grizzly Bears', 'Hill Giant', 'Memnite']], ['enchantment', ['Blood Moon']]], ['Blood Moon', 'Forest', 'Forest', 'Memnite'], ['Grizzly Bears', 'Hill Giant', 'Mox Opal'], 1]);
  });
  await T('608.2c', '"If you do" and "When you do" after an action look at whether it happened; "pay {1} and ..." is one choice', () => {
    const enter = (g, name, d = {}) => { E.run(g, E.move(g, find(g, name, 0, 'hand'), 'battlefield', {}), both(d)); passAll(g, both(d)); return bf(g, 0, name); };
    const nurt = pick => { const g = game({ p0: { hand: ['Mirkwood Nurturer'], battlefield: ['Storm Crow'] } }), id = enter(g, 'Mirkwood Nurturer', { chooseTargets: () => (pick ? [{ obj: bf(g, 0, 'Storm Crow') }] : []) }); return [g.obj[id].counters['+1/+1'] || 0, names(g, 'hand', 0)]; }; eq([nurt(true), nurt(false)], [[1, ['Storm Crow']], [0, []]]);
    const de = game({ p0: { hand: ['Dream Eater'], library: lands('Opt', 5) }, p1: { battlefield: ['Hill Giant'] } }); enter(de, 'Dream Eater', target(g => bf(g, 1, 'Hill Giant'))); eq(names(de, 'hand', 1), ['Hill Giant'], 'surveil, then return it');
    const ifrit = hand => { const g = game({ p0: { hand: ['Founding of Omashu'].concat(hand), library: lands('Opt', 5) } }), id = enter(g, 'Founding of Omashu'); put(g, id, 'lore', 1); passAll(g); return names(g, 'hand', 0); }; eq([ifrit(['Shock']), ifrit([])], [['Opt'], []], 'nothing discarded: no card');
    const smelt = (pay, field) => { const g = game({ p0: { battlefield: ['Sokenzan Smelter', 'Mountain'].concat(field) } }); let asked = 0; stepOf(g, 'beginning of combat', both({ payOptional: (g2, q) => { asked++; return pay ? payIt(g2, q) : { pay: false }; } })); return [asked, bfOf(g, 0, 'Construct Token').length, onField(g, 0).includes('Mox Opal')]; };
    eq([smelt(true, ['Mox Opal']), smelt(false, ['Mox Opal']), smelt(true, [])], [[1, 1, false], [1, 0, true], [0, 0, false]]);
    const syl = (pay, gy) => { const g = game({ p0: { battlefield: ['Sylvia Tilly, Joy of Discovery', 'Mountain'], graveyard: gy } }), id = bf(g, 0, 'Sylvia Tilly, Joy of Discovery'); stepOf(g, 'beginning of combat', both(Object.assign(target(() => id), { payOptional: pay ? payIt : { pay: false } }))); return [g.obj[id].counters['+1/+1'] || 0, names(g, 'graveyard', 0).length]; };
    eq([syl(true, ['Shock']), syl(false, ['Shock']), syl(true, [])], [[1, 0], [0, 1], [0, 0]]);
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
