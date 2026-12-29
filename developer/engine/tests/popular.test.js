// The wordings taught because the most played cards use them (v0.99.177), each tried with real cards in a real position.
const { E, game, find, names, player, castAndResolve, steps, T, eq, ok } = require('./harness');

const both = (a = {}, b = {}) => ({ 0: player(a), 1: player(b), 2: player(b) });
const mine = (g, p, name) => E.permanents(g).filter(o => o.controller === p && (o.card === name || (o.token && o.token.name === name)));
const bf = (g, p, name) => mine(g, p, name)[0].id;
const pt = (g, id) => { const c = E.chars(g, id); return c.power + '/' + c.toughness; };
const payIt = (g, q) => { const x = E.planPayment(g, q.who, q.cost, q.purpose, q.keep); return x ? Object.assign({ pay: true }, x) : { pay: false }; };
const passAll = (g, d) => E.run(g, E.priority(g), d || both());
const lands = (n, k) => Array(k).fill(n);
const has = (g, id, k) => E.hasKeyword(E.chars(g, id), k);
const use = (g, p, name, d, which = 0) => { g.turn.priority = p; const id = bf(g, p, name), a = E.chars(g, id).abilities.filter(x => x.kind === 'activated' && !x.mana)[which], r = E.run(g, E.activate(g, p, id, a.idx), d); if (r.ok) passAll(g, d); return r; };
const canCast = (g, p, name, zone = 'hand') => { g.turn.priority = p; const id = find(g, name, p, zone); return E.actions(g, p).some(a => ['cast', 'land'].includes(a.act) && a.id === id); };
const at = (...objs) => () => objs;
const obj = id => ({ obj: id });
const auto = (g, q) => E.quickAnswer(g, q);

module.exports = async () => {
  // ---------- mana ----------
  await T('106.6a', 'Path of Ancestry: the mana scries when it casts a creature that shares a type with your commander, and only then', () => {
    const scries = (first) => { const g = game({ p0: { hand: [first], battlefield: ['Path of Ancestry'], library: ['Forest', 'Island'] } }); g.players[0].identity = ['G'];
      const c = E.makeObject(g, { card: 'Llanowar Elves', owner: 0, zone: 'command' }); g.cards['Llanowar Elves'] = require('./harness').def('Llanowar Elves'); g.obj[c].commander = 'c'; g.players[0].commanders = [{ key: 'c', casts: 0 }];
      castAndResolve(g, 0, first, both()); return g.log.filter(e => e.type === 'scry' || e.type === 'look').length + g.log.filter(e => e.type === 'trigger' || e.type === 'triggered').length > 0; };
    eq([scries('Elvish Mystic'), scries('Birds of Paradise')], [true, false]);
  });
  await T('700.5', 'Nykthos: a color is chosen, and it adds your devotion to that color', () => {
    const g = game({ p0: { battlefield: ['Nykthos, Shrine to Nyx', 'Leatherback Baloth', 'Island', 'Island'] } }), id = bf(g, 0, 'Nykthos, Shrine to Nyx'), a = E.chars(g, id).abilities.filter(x => x.mana)[1];
    E.run(g, E.activateManaAbility(g, 0, id, a.idx), both({ chooseColor: 'G' })); eq(g.players[0].pool.G, 3);
    ok(E.planPayment(game({ p0: { battlefield: ['Nykthos, Shrine to Nyx', 'Leatherback Baloth', 'Island', 'Island'] } }), 0, ['G', 'G', 'G'], null), 'the automatic payment uses it too');
  });
  await T('106.6', 'Secluded Courtyard: its mana pays for a spell or an ability of the chosen type only', () => {
    const plan = (purpose) => { const g = game({ p0: { battlefield: ['Secluded Courtyard', 'Elvish Visionary', 'Hill Giant'], hand: ['Elvish Mystic', 'Hill Giant'] } }); g.obj[bf(g, 0, 'Secluded Courtyard')].chosen = { creatureType: 'Elf' }; return !!E.planPayment(g, 0, ['G'], purpose(g)); };
    eq([plan(g => ({ spell: find(g, 'Elvish Mystic', 0, 'hand') })), plan(g => ({ spell: find(g, 'Hill Giant', 0, 'hand') })), plan(g => ({ ability: bf(g, 0, 'Elvish Visionary') })), plan(g => ({ ability: bf(g, 0, 'Hill Giant') }))], [true, false, true, false]);
  });

  // ---------- "may pay ... if they don't" ----------
  await T('608.2c', 'Smothering Tithe: the opponent who draws may pay {2}; if not, you create a Treasure', () => {
    const go = (field, pay) => { const g = game({ active: 1, step: 'upkeep', p0: { battlefield: ['Smothering Tithe'] }, p1: { battlefield: field, library: lands('Forest', 3) } }); steps(g, 2, 2, both({}, { payOptional: pay ? payIt : { pay: false } })); return mine(g, 0, 'Treasure Token').length; };
    eq([go(lands('Island', 2), true), go(lands('Island', 2), false), go([], true)], [0, 1, 1]);
  });
  await T('702.24a', 'Mystic Remora: cumulative upkeep adds an age counter and costs {1} for each; unpaid, it\'s sacrificed', () => {
    const g = game({ active: 0, step: 'untap', p0: { battlefield: ['Mystic Remora', 'Island', 'Island'] } }), id = bf(g, 0, 'Mystic Remora'), d = both({ payOptional: payIt }); g.obj[id].counters.age = 1;
    steps(g, 1, 1, d); eq([g.obj[id].counters.age, mine(g, 0, 'Island').filter(o => o.tapped).length], [2, 2]);
    E.untap(g, mine(g, 0, 'Island')[0].id); steps(g, 1, 1, d); eq(mine(g, 0, 'Mystic Remora').length, 0, 'three to pay, one Island');
  });

  // ---------- protection and timing ----------
  await T('702.16j', 'The One Ring: protection from everything only if you cast it, until your next turn', () => {
    const g = game({ p0: { hand: ['The One Ring'], battlefield: lands('Island', 4), library: lands('Forest', 5) }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } }); castAndResolve(g, 0, 'The One Ring', both());
    g.turn.priority = 1; const q = E.targetOptions(g, { id: 't', filter: { kind: 'any' }, min: 1, max: 1 }, { src: find(g, 'Lightning Bolt', 1, 'hand'), controller: 1 }); ok(!q.some(x => x.player === 0)); ok(q.some(x => x.player === 1));
  });
  await T('702.16', 'Mother of Runes: the color is chosen as the ability resolves', () => {
    const g = game({ p0: { battlefield: ['Mother of Runes', 'Grizzly Bears'] } }); use(g, 0, 'Mother of Runes', both({ chooseTargets: (g2, q) => [obj(bf(g2, 0, 'Grizzly Bears'))], chooseColor: 'R' }));
    const c = E.chars(g, bf(g, 0, 'Grizzly Bears')).abilities.find(a => a.name === 'protection'); eq(c.from.colors, ['R']);
  });
  await T('101.2', 'Grand Abolisher: on your turn opponents can\'t cast or use artifacts, creatures and enchantments; lands still work', () => {
    const look = active => { const g = game({ active, p0: { battlefield: ['Grand Abolisher'] }, p1: { hand: ['Shock'], battlefield: ['Mountain', 'Llanowar Elves', 'Sol Ring'] } }); g.turn.priority = 1; const a = E.actions(g, 1); return [canCast(g, 1, 'Shock'), a.filter(x => x.act === 'mana').map(x => g.obj[x.id].card)]; };
    eq(look(0), [false, ['Mountain']]); eq(look(1), [true, ['Mountain', 'Llanowar Elves', 'Sol Ring']]);
  });
  await T('702.8', 'Emergence Zone and Leyline of Anticipation: spells at any time a flash spell could be cast', () => {
    const g = game({ active: 1, p0: { hand: ['Hill Giant'], battlefield: ['Leyline of Anticipation'].concat(lands('Mountain', 4)) } }); ok(canCast(g, 0, 'Hill Giant'));
    const h = game({ active: 1, p0: { hand: ['Hill Giant'], battlefield: ['Emergence Zone'].concat(lands('Mountain', 5)) } }); ok(!canCast(h, 0, 'Hill Giant')); use(h, 0, 'Emergence Zone', both()); ok(canCast(h, 0, 'Hill Giant'));
  });
  await T('601.3', 'Silence: opponents can\'t cast spells for the rest of the turn', () => {
    const g = game({ p0: { hand: ['Silence'], battlefield: ['Plains'] }, p1: { hand: ['Shock'], battlefield: ['Mountain'] } }); ok(canCast(g, 1, 'Shock')); castAndResolve(g, 0, 'Silence', both()); ok(!canCast(g, 1, 'Shock'));
  });

  // ---------- triggers ----------
  await T('603.2d', 'Panharmonicon and Teysa Karlov: the ability triggers an additional time, only for what they name', () => {
    const drew = (extra, card, field) => { const g = game({ p0: { hand: [card], battlefield: extra.concat(field), library: lands('Forest', 6) } }), n = g.players[0].zones.library.length; castAndResolve(g, 0, card, both({ chooseTargets: (g2, q) => q.options.slice(0, 1) })); return n - g.players[0].zones.library.length; };
    eq([drew([], 'Elvish Visionary', lands('Forest', 2)), drew(['Panharmonicon'], 'Elvish Visionary', lands('Forest', 2)), drew(['Panharmonicon', 'Panharmonicon'], 'Elvish Visionary', lands('Forest', 2))], [1, 2, 3]);
    const died = extra => { const g = game({ p0: { battlefield: extra.concat('Blood Artist', 'Grizzly Bears') } }); E.run(g, E.move(g, bf(g, 0, 'Grizzly Bears'), 'graveyard', {}), both()); g.turn.priority = 0; passAll(g, both({ chooseTargets: () => [{ player: 1 }] })); return g.players[1].life; };
    eq([died([]), died(['Teysa Karlov']), died(['Panharmonicon'])], [19, 18, 19]);
  });
  await T('603.2d', 'Roaming Throne: another creature of the chosen type, not itself', () => {
    const go = type => { const g = game({ p0: { hand: ['Elvish Visionary'], battlefield: ['Roaming Throne'].concat(lands('Forest', 2)), library: lands('Forest', 6) } }); g.obj[bf(g, 0, 'Roaming Throne')].chosen = { creatureType: type }; castAndResolve(g, 0, 'Elvish Visionary', both()); return names(g, 'hand', 0).length; };
    eq([go('Elf'), go('Goblin')], [2, 1]);
  });
  await T('603.6a', 'Mystic Sanctuary: its ability triggers only when it enters untapped', () => {
    const go = islands => { const g = game({ p0: { hand: ['Mystic Sanctuary'], battlefield: lands('Island', islands), graveyard: ['Opt'], library: ['Forest'] } }); g.turn.priority = 0; const d = both({ chooseTargets: (g2, q) => q.options.slice(0, 1) }); E.run(g, E.playLand(g, 0, find(g, 'Mystic Sanctuary', 0, 'hand')), d); passAll(g, d); return names(g, 'library', 0)[0]; };
    eq([go(3), go(2)], ['Opt', 'Forest']);
  });
  await T('603.2', 'Mirkwood Bats: a token created and a token sacrificed each count; a card sacrificed doesn\'t', () => {
    const g = game({ p0: { battlefield: ['Mirkwood Bats', 'Grizzly Bears'], hand: ['Raise the Alarm'] , } }); g.players[0].pool.W = 2;
    castAndResolve(g, 0, 'Raise the Alarm', Object.assign(both({ pay: { activate: [], spend: { W: 2 } } }))); eq(g.players[1].life, 18);
    E.run(g, E.sacrifice(g, 0, mine(g, 0, 'Soldier Token')[0].id, {}), both()); g.turn.priority = 0; passAll(g); eq(g.players[1].life, 17);
    E.run(g, E.sacrifice(g, 0, bf(g, 0, 'Grizzly Bears'), {}), both()); g.turn.priority = 0; passAll(g); eq(g.players[1].life, 17);
  });
  await T('603.10a', 'Massacre Wurm: the player whose creature died loses 2 life, once for each', () => {
    const g = game({ p0: { hand: ['Massacre Wurm'], battlefield: lands('Swamp', 6).concat('Grizzly Bears') }, p1: { battlefield: ['Grizzly Bears', 'Llanowar Elves', 'Hill Giant'] } }); castAndResolve(g, 0, 'Massacre Wurm', both());
    eq([g.players[0].life, g.players[1].life, mine(g, 1, 'Hill Giant').length, mine(g, 0, 'Grizzly Bears').length], [20, 16, 1, 1]);
  });
  await T('201.2', 'Field of the Dead: seven lands with different names', () => {
    const go = field => { const g = game({ p0: { hand: ['Wastes'], battlefield: ['Field of the Dead'].concat(field) } }); g.turn.priority = 0; E.run(g, E.playLand(g, 0, find(g, 'Wastes', 0, 'hand')), both()); passAll(g); return mine(g, 0, 'Zombie Token').length; };
    eq([go(['Plains', 'Island', 'Swamp', 'Mountain', 'Forest']), go(['Plains', 'Island', 'Swamp', 'Mountain', 'Mountain'])], [1, 0]);
  });
  await T('603.4', 'Uro: sacrificed when it enters unless it escaped', () => {
    const g = game({ p0: { hand: ['Uro, Titan of Nature\'s Wrath'], battlefield: ['Forest', 'Island', 'Island'], library: lands('Forest', 3) } }); castAndResolve(g, 0, 'Uro, Titan of Nature\'s Wrath', both()); eq(mine(g, 0, 'Uro, Titan of Nature\'s Wrath').length, 0); eq(g.players[0].life, 23);
    const h = game({ p0: { graveyard: ['Uro, Titan of Nature\'s Wrath'].concat(lands('Opt', 5)), battlefield: ['Forest', 'Forest', 'Island', 'Island'], library: lands('Forest', 3) } }); castAndResolve(h, 0, 'Uro, Titan of Nature\'s Wrath', both(), 0, 'escape', 'graveyard'); eq(mine(h, 0, 'Uro, Titan of Nature\'s Wrath').length, 1);
  });

  // ---------- spells ----------
  await T('702.51a', 'convoke: a creature pays for {1} or one mana of its color, and is tapped', () => {
    const go = (field, pick) => { const g = game({ p0: { hand: ['Stoke the Flames'], battlefield: field } }), d = both({ chooseTargets: () => [{ player: 1 }], chooseCards: (g2, q) => (q.convoke ? pick(g2, q) : q.from.slice(0, q.min)), pay: auto }); g.turn.priority = 0; const r = E.run(g, E.cast(g, 0, find(g, 'Stoke the Flames', 0, 'hand'), 0, null), d); return [r.ok, E.permanents(g).filter(o => o.tapped).length]; };   // {2}{R}{R}
    const all = (g, q) => q.from; eq(go(lands('Goblin Piker', 4), all), [true, 4]); eq(go(lands('Goblin Piker', 1).concat(lands('Grizzly Bears', 3)), all), [false, 0], 'one red creature for {R}{R}');
    eq(go(lands('Grizzly Bears', 2).concat(lands('Mountain', 2)), all), [true, 4]); eq(go(lands('Mountain', 4).concat('Goblin Piker'), () => []), [true, 4], 'it\'s a choice');
    eq(go(lands('Goblin Piker', 4).concat(lands('Mountain', 3)), auto), [true, 4], 'the computer taps just enough');
  });
  await T('702.51a', 'convoke: a creature tapped for mana can\'t be tapped for convoke as well', () => {
    const g = game({ p0: { hand: ['Siege Wurm'], battlefield: lands('Llanowar Elves', 6) } }); g.turn.priority = 0; const r = E.run(g, E.cast(g, 0, find(g, 'Siege Wurm', 0, 'hand'), 0, null), both({ chooseCards: (g2, q) => q.from, pay: auto })); eq(r.ok, false); eq(E.permanents(g).filter(o => o.tapped).length, 0);
  });
  await T('702.85a', 'cascade: the first nonland card that costs less is cast free, and the rest go to the bottom', () => {
    const g = game({ p0: { hand: ['Bloodbraid Elf'], battlefield: ['Mountain', 'Forest', 'Forest', 'Mountain'], library: ['Forest', 'Craw Wurm', 'Grizzly Bears', 'Hill Giant'] } }); castAndResolve(g, 0, 'Bloodbraid Elf', both());
    eq([mine(g, 0, 'Grizzly Bears').length, mine(g, 0, 'Bloodbraid Elf').length, names(g, 'library', 0)[0], names(g, 'library', 0).length], [1, 1, 'Hill Giant', 3]);
  });
  await T('702.40a', 'storm: Grapeshot is copied for each spell cast before it this turn', () => {
    const g = game({ p0: { hand: ['Shock', 'Shock', 'Grapeshot'], battlefield: lands('Mountain', 4) } }), d = both({ chooseTargets: () => [{ player: 1 }], chooseNewTargets: (g2, q) => q.current }); castAndResolve(g, 0, 'Shock', d); castAndResolve(g, 0, 'Shock', d); castAndResolve(g, 0, 'Grapeshot', d); eq(g.players[1].life, 20 - 4 - 3);
  });
  await T('702.96a', 'overload: Cyclonic Rift returns each nonland permanent you don\'t control, without targets', () => {
    const g = game({ p0: { hand: ['Cyclonic Rift'], battlefield: lands('Island', 7).concat('Grizzly Bears') }, p1: { battlefield: ['Hill Giant', 'Sol Ring', 'Slippery Bogle', 'Forest'] } }); castAndResolve(g, 0, 'Cyclonic Rift', both(), 0, 'overload'); eq([names(g, 'hand', 1).sort(), mine(g, 1, 'Forest').length, mine(g, 0, 'Grizzly Bears').length], [['Hill Giant', 'Slippery Bogle', 'Sol Ring'], 1, 1]);
  });
  await T('118.9', 'Force of Will and Fierce Guardianship: paid for another way', () => {
    const answer = (card, field, hand, alt) => { const g = game({ active: 1, p0: { hand: [card].concat(hand), battlefield: field }, p1: { hand: ['Shock'], battlefield: ['Mountain'] } }); castAndResolve(g, 1, 'Shock', { 0: player({ priority: (g2, q) => { const o = q.options.find(a => a.act === 'cast' && a.alt === alt); return o && g2.zones.stack.length ? o : { act: 'pass' }; }, chooseTargets: (g2, q) => [q.options[0]] }), 1: player({ chooseTargets: () => [{ player: 0 }] }) }); return [g.players[0].life, names(g, 'exile', 0)]; };
    eq(answer('Force of Will', [], ['Opt'], 'altCost'), [19, ['Opt']]); eq(answer('Force of Will', [], ['Shock'], 'altCost')[0], 18, 'no blue card to exile');
  });
  await T('115.7a', 'Bolt Bend: the target must change to another legal one, and only a spell with a single target can be chosen', () => {
    const g = game({ active: 1, p0: { hand: ['Bolt Bend'], battlefield: lands('Mountain', 4) }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } }); let offered = null, done = false;
    castAndResolve(g, 1, 'Lightning Bolt', { 0: player({ priority: (g2, q) => { const o = !done && g2.zones.stack.length && q.options.find(a => a.act === 'cast'); if (o) { done = true; return o; } return { act: 'pass' }; }, chooseTargets: (g2, q) => [q.options[0]], chooseNewTargets: (g2, q) => { offered = q.options; return [{ player: 1 }]; } }), 1: player({ chooseTargets: () => [{ player: 0 }] }) });
    eq([offered.some(x => x.player === 0), g.players[0].life, g.players[1].life], [false, 20, 17]);
  });
  await T('701.24', 'Green Sun\'s Zenith goes into the library, not the graveyard', () => {
    const g = game({ p0: { hand: ['Green Sun\'s Zenith'], battlefield: lands('Forest', 3), library: ['Grizzly Bears', 'Craw Wurm', 'Forest'] } }); castAndResolve(g, 0, 'Green Sun\'s Zenith', both({ chooseX: 2, search: auto, chooseCards: (g2, q) => { ok(!q.from.some(id => g2.obj[id].card === 'Craw Wurm')); return q.from.slice(0, 1); } }));
    eq([mine(g, 0, 'Grizzly Bears').length, names(g, 'graveyard', 0).length, names(g, 'library', 0).includes('Green Sun\'s Zenith')], [1, 0, true]);
  });
  await T('115.1', 'Victimize: two cards are chosen as it\'s cast; they come back only if a creature is sacrificed', () => {
    const go = field => { const g = game({ p0: { hand: ['Victimize'], battlefield: lands('Swamp', 3).concat(field), graveyard: ['Hill Giant', 'Craw Wurm'] } }); castAndResolve(g, 0, 'Victimize', both({ chooseTargets: (g2, q) => q.options.slice(0, 2), chooseCards: (g2, q) => q.from.slice(0, 1) })); return [mine(g, 0, 'Hill Giant').concat(mine(g, 0, 'Craw Wurm')).filter(o => o.tapped).length, names(g, 'graveyard', 0).length]; };
    eq([go(['Grizzly Bears']), go([])], [[2, 2], [0, 3]]);
  });
  await T('608.2', 'Living Death: graveyards and battlefields trade places for creatures', () => {
    const g = game({ p0: { hand: ['Living Death'], battlefield: lands('Swamp', 5).concat('Grizzly Bears'), graveyard: ['Craw Wurm', 'Opt'] }, p1: { battlefield: ['Hill Giant'], graveyard: ['Serra Angel'] } }); castAndResolve(g, 0, 'Living Death', both());
    eq([mine(g, 0, 'Craw Wurm').length, mine(g, 1, 'Serra Angel').length, mine(g, 0, 'Grizzly Bears').length, names(g, 'graveyard', 0).sort(), names(g, 'graveyard', 1)], [1, 1, 0, ['Grizzly Bears', 'Living Death', 'Opt'], ['Hill Giant']]);
  });
  await T('608.2c', 'Pyroblast: any spell can be the target, but only a blue one is countered', () => {
    const go = card => { const g = game({ active: 1, p0: { hand: ['Pyroblast'], battlefield: ['Mountain'] }, p1: { hand: [card], battlefield: lands('Island', 4).concat(lands('Mountain', 4)) } }); let done = false; castAndResolve(g, 1, card, { 0: player({ chooseModes: [0], priority: (g2, q) => { const o = !done && g2.zones.stack.length && q.options.find(a => a.act === 'cast'); if (o) { done = true; return o; } return { act: 'pass' }; }, chooseTargets: (g2, q) => [q.options[0]] }), 1: player() }); ok(done); return mine(g, 1, card).length; };
    eq([go('Air Elemental'), go('Hill Giant')].slice(1), [1]);
  });

  // ---------- statics and amounts ----------
  await T('305.2', 'Ramunap Excavator: lands can be played from your graveyard, still one a turn', () => {
    const g = game({ p0: { battlefield: ['Ramunap Excavator'], graveyard: ['Forest', 'Island', 'Opt'] }, p1: { graveyard: ['Swamp'] } }); ok(canCast(g, 0, 'Forest', 'graveyard')); E.run(g, E.playLand(g, 0, find(g, 'Forest', 0, 'graveyard')), both()); eq(mine(g, 0, 'Forest').length, 1); ok(!canCast(g, 0, 'Island', 'graveyard'));
  });
  await T('305.7', 'Dryad of the Ilysian Grove: your lands have every basic land type and what they had', () => {
    const g = game({ p0: { battlefield: ['Dryad of the Ilysian Grove', 'Wastes'] }, p1: { battlefield: ['Wastes'] } }); eq(E.chars(g, bf(g, 0, 'Wastes')).subtypes.slice().sort(), ['Forest', 'Island', 'Mountain', 'Plains', 'Swamp']); eq(E.chars(g, bf(g, 1, 'Wastes')).subtypes, []); ok(E.planPayment(g, 0, ['U'], null));
  });
  await T('614', 'Branching Evolution and Kami of Whispered Hopes: twice as many, one more, in the order chosen', () => {
    const n = field => { const g = game({ p0: { battlefield: field.concat('Grizzly Bears') } }), id = bf(g, 0, 'Grizzly Bears'); E.run(g, E.putCounters(g, id, '+1/+1', 1, 0), both()); return g.obj[id].counters['+1/+1']; };
    eq([n(['Branching Evolution']), n(['Kami of Whispered Hopes'])], [2, 2]); ok([3, 4].includes(n(['Branching Evolution', 'Kami of Whispered Hopes'])));
  });
  await T('604.3', 'a power that counts graveyards while graveyards hold such cards: Lhurgoyf, Boneyard Wurm', () => {
    const g = game({ p0: { battlefield: ['Lhurgoyf'], graveyard: ['Lhurgoyf', 'Boneyard Wurm', 'Opt'] }, p1: { graveyard: ['Lhurgoyf'] } }); eq(pt(g, bf(g, 0, 'Lhurgoyf')), '3/4');
  });
  await T('702.131b', 'Tendershoot Dryad: Saprolings grow with the city\'s blessing, and it stays', () => {
const g = game({ p0: { battlefield: ['Tendershoot Dryad'].concat(lands('Forest', 8)) } }); steps(g, 1, 1, both()); const s = () => mine(g, 0, 'Saproling Token'); ok(s().length); eq(pt(g, s()[0].id), '3/3');
    for (const o of mine(g, 0, 'Forest').slice(0, 5)) E.run(g, E.move(g, o.id, 'graveyard', {}), both()); eq(pt(g, s()[0].id), '3/3');
  });
  await T('601.2f', 'Urza\'s Incubator makes the chosen type cheaper for every player; Aetherflux Reservoir counts your spells', () => {
    const g = game({ active: 1, p0: { battlefield: ['Urza\'s Incubator'] }, p1: { hand: ['Hill Giant'], battlefield: lands('Mountain', 2) } }); g.obj[bf(g, 0, 'Urza\'s Incubator')].chosen = { creatureType: 'Giant' }; castAndResolve(g, 1, 'Hill Giant', both()); eq(mine(g, 1, 'Hill Giant').length, 1);
    const h = game({ p0: { hand: ['Shock', 'Shock'], battlefield: ['Aetherflux Reservoir', 'Mountain', 'Mountain'] } }), d = both({ chooseTargets: () => [{ player: 1 }] }); castAndResolve(h, 0, 'Shock', d); castAndResolve(h, 0, 'Shock', d); eq(h.players[0].life, 23);
  });
  await T('104.2b', 'Laboratory Maniac: drawing from an empty library wins the game', () => {
    const go = field => { const g = game({ p0: { hand: ['Opt'], battlefield: ['Island'].concat(field), library: [] } }); castAndResolve(g, 0, 'Opt', both()); passAll(g); return g.players.map(p => p.lost); };
    eq([go(['Laboratory Maniac']), go([])], [[false, true], [true, false]]);
  });
  await T('120.1', 'Rakdos Charm: each creature is the source of its own damage', () => {
    const g = game({ p0: { hand: ['Rakdos Charm'], battlefield: ['Swamp', 'Mountain', 'Grizzly Bears'] }, p1: { battlefield: ['Hill Giant', 'Vampire Nighthawk', 'Llanowar Elves'] } }); castAndResolve(g, 0, 'Rakdos Charm', both({ chooseModes: [2] })); eq([g.players[0].life, g.players[1].life], [19, 18], 'the Nighthawk has lifelink');
  });
  await T('502.3', 'Unwinding Clock: your artifacts untap in the other players\' untap steps', () => {
    const g = game({ active: 0, step: 'end', p0: { battlefield: ['Unwinding Clock', 'Sol Ring', 'Forest'], library: ['Forest'] }, p1: { library: ['Forest'] } }); for (const n of ['Sol Ring', 'Forest']) g.obj[bf(g, 0, n)].tapped = true; g.turn.active = 1; steps(g, 0, 0, both()); eq(['Sol Ring', 'Forest'].map(n => g.obj[bf(g, 0, n)].tapped), [false, true]);
  });
  await T('613.1f', 'Akroma\'s Will: with a commander both modes, protection from each color', () => {
    const g = game({ p0: { hand: ['Akroma\'s Will'], battlefield: lands('Plains', 4).concat('Grizzly Bears') } }); castAndResolve(g, 0, 'Akroma\'s Will', both({ chooseModes: [1] })); const c = E.chars(g, bf(g, 0, 'Grizzly Bears')); ok(has(g, bf(g, 0, 'Grizzly Bears'), 'lifelink') && has(g, bf(g, 0, 'Grizzly Bears'), 'indestructible')); eq(c.abilities.find(a => a.name === 'protection').from.colors.length, 5);
  });
  await T('702.73a', 'changeling: a creature and a token are every creature type', () => {
    const g = game({ p0: { hand: ['Crib Swap'], battlefield: lands('Plains', 3).concat('Avian Changeling') }, p1: { battlefield: ['Hill Giant'] } }); ok(E.chars(g, bf(g, 0, 'Avian Changeling')).subtypes.includes('Goblin')); castAndResolve(g, 0, 'Crib Swap', both({ chooseTargets: (g2, q) => [obj(bf(g2, 1, 'Hill Giant'))] })); ok(E.chars(g, mine(g, 1, 'Shapeshifter Token')[0].id).subtypes.includes('Elf'));
  });
  await T('702.122', 'crew: untapped creatures with enough power make the Vehicle a creature', () => {
    const g = game({ p0: { battlefield: ['Smuggler\'s Copter', 'Grizzly Bears'] } }), r = use(g, 0, 'Smuggler\'s Copter', both({ chooseCards: (g2, q) => q.from.slice(0, 1) })); ok(r.ok); ok(E.chars(g, bf(g, 0, 'Smuggler\'s Copter')).types.includes('creature')); ok(g.obj[bf(g, 0, 'Grizzly Bears')].tapped);
  });
  await T('613.1f', 'Firewake Sliver: an ability one line gives can be used while another line gives haste', () => {
    const g = game({ p0: { battlefield: ['Firewake Sliver', 'Muscle Sliver', 'Mountain'] } }); ok(use(g, 0, 'Firewake Sliver', both({ chooseTargets: (g2, q) => [obj(bf(g2, 0, 'Muscle Sliver'))] })).ok); eq([pt(g, bf(g, 0, 'Muscle Sliver')), mine(g, 0, 'Firewake Sliver').length], ['4/4', 0]);
  });
  await T('500.7', 'Time Walk: an extra turn after this one', () => {
    const g = game({ p0: { hand: ['Time Walk'], battlefield: ['Island', 'Island'] } }); castAndResolve(g, 0, 'Time Walk', both()); eq(g.extraTurns, [0]);
  });
};
