// The rules core, rule by rule, with real cards.
const { E, def, game, find, names, player, castAndResolve, T, eq, ok } = require('./harness');
const both = (a = {}, b = {}) => ({ 0: player(a), 1: player(b) });

module.exports = async () => {
  await T('400.7', 'an object that changes zones is a new object; the old one is remembered as it last was (608.2h)', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { battlefield: ['Llanowar Elves'] } });
    const elf = find(g, 'Llanowar Elves', 1, 'battlefield');
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: [{ obj: elf }] }));
    ok(!g.obj[elf], 'the old object still exists');
    eq([g.lki[elf].zone, g.lki[elf].chars.power], ['battlefield', 1]);
    const ev = g.log.find(e => e.type === 'move' && e.oldId === elf); ok(ev && g.obj[ev.newId].zone === 'graveyard');
  });

  await T('405.5', 'the stack resolves last in, first out', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'], life: 3 } });
    E.run(g, E.cast(g, 0, find(g, 'Lightning Bolt', 0, 'hand')), both({ chooseTargets: [{ player: 1 }] }));
    let once = false;
    E.run(g, E.priority(g), both({}, { priority: (g2) => { if (once) return { act: 'pass' }; once = true; return { act: 'cast', id: find(g2, 'Lightning Bolt', 1, 'hand') }; }, chooseTargets: [{ player: 0 }] }));
    eq(g.players[0].life, 17); ok(g.players[1].lost && g.winner === 0, 'player 1 should have lost after the first Bolt resolved');
  });

  await T('601.2', 'a cast that can\'t be paid is undone: the game is as it was', () => {
    const g = game({ p0: { hand: ['Counterspell'], battlefield: ['Island'] } });
    const before = JSON.stringify(g);
    g.zones.stack.length; const r = E.run(g, E.cast(g, 0, find(g, 'Counterspell', 0, 'hand')), both());
    eq(r.ok, false); eq(JSON.stringify(g), before);
  });

  await T('602.2b', 'what was tapped for mana can\'t be tapped again for the same ability\'s cost', () => {
    const at = (name, lands, other, careful) => { const g = game({ p0: { battlefield: [name].concat(other, Array(lands).fill('Forest')) }, p1: { battlefield: ['Hill Giant'] } }), id = find(g, name, 0, 'battlefield'), a = E.chars(g, id).abilities.find(x => x.kind === 'activated' && !x.mana);
      const greedy = (g2, q) => E.planPayment(g2, 0, q.cost, null, careful ? q.keep : null), pick = { chooseTargets: (g2, q) => q.options.filter(r => r.obj && g2.obj[r.obj].card === 'Hill Giant'), chooseCards: (g2, q) => q.from.slice(0, 1) };   // greedy: taps anything it can for mana
      return [E.run(E.fork(g), E.activate(g, 0, id, a.idx), both(Object.assign({ pay: greedy }, pick))).ok, E.permanents(g).filter(o => o.tapped).length]; };
    // {1}, {T}, Tap an untapped creature you control: the Elves can make the {1} or be tapped for the cost, not both
    eq([at('Selesnya Evangel', 0, ['Llanowar Elves']), at('Selesnya Evangel', 0, ['Llanowar Elves', 'Grizzly Bears'])], [[false, 0], [true, 3]]);
    // {7}, {T}, Sacrifice this artifact: its own {C} can't help pay
    eq([at('Unstable Obelisk', 6, [])[0], at('Unstable Obelisk', 7, [], true)[0]], [false, true]);
  });

  await T('608.2h', '"up to one target ... Its controller may ...": with no target chosen, no one is asked', () => {
    const go = theirs => { const g = game({ p0: { hand: ['White Orchid Phantom'], battlefield: ['Plains', 'Plains', 'Plains'], library: ['Plains'] }, p1: { battlefield: theirs, library: ['Forest', 'Forest'] } }), asked = [], see = p => (g2, q) => { if (q.type === 'yesNo') asked.push(q.who); return player({ chooseTargets: (g3, r) => r.options.slice(0, r.max), chooseCards: (g3, r) => r.from.slice(0, r.max) })(g2, q); }; castAndResolve(g, 0, 'White Orchid Phantom', { 0: see(0), 1: see(1) }); return [asked, names(g, 'battlefield').filter(n => n === 'Forest').length]; };
    eq([go(['Forest']), go(['Stomping Ground'])], [[[], 1], [[1], 1]]);
  });

  await T('601.2c', 'a spell with no legal target can\'t be cast; a spell can\'t target itself (115.5)', () => {
    const g = game({ p0: { hand: ['Counterspell'], battlefield: ['Island', 'Island'] } });
    eq(E.run(g, E.cast(g, 0, find(g, 'Counterspell', 0, 'hand')), both()).ok, false);
  });

  await T('608.2b', 'a spell whose only target became illegal doesn\'t resolve: it goes to the graveyard and does nothing', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { hand: ['Cryptic Command'], battlefield: ['Llanowar Elves', 'Island', 'Island', 'Island', 'Island'], library: ['Forest'] } });
    const elf = find(g, 'Llanowar Elves', 1, 'battlefield');
    E.run(g, E.cast(g, 0, find(g, 'Lightning Bolt', 0, 'hand')), both({ chooseTargets: [{ obj: elf }] }));
    let once = false;   // in response: return the Elves to hand (and draw)
    E.run(g, E.priority(g), both({}, { priority: (g2) => { if (once) return { act: 'pass' }; once = true; return { act: 'cast', id: find(g2, 'Cryptic Command', 1, 'hand') }; }, chooseModes: [1, 3], chooseTargets: [{ obj: elf }] }));
    eq(names(g, 'hand', 1).sort(), ['Forest', 'Llanowar Elves']); eq(names(g, 'graveyard', 0), ['Lightning Bolt']);
    ok(g.log.some(e => e.type === 'fizzle'), 'no record that the Bolt didn\'t resolve');
  });

  await T('117.3c', 'after casting a spell, its caster gets priority again', () => {
    const g = game({ p0: { hand: ['Lightning Bolt', 'Lightning Bolt'], battlefield: ['Mountain', 'Mountain'] } });
    let n = 0;
    E.run(g, E.priority(g), both({ priority: (g2, q) => { const c = q.options.find(o => o.act === 'cast'); if (c && n < 2) { n++; return c; } return { act: 'pass' }; }, chooseTargets: [{ player: 1 }] }));
    eq(g.players[1].life, 14);
  });

  await T('704.5a', 'a player at 0 life loses, and the other player wins (104.2a)', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { life: 3 } });
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: [{ player: 1 }] }));
    ok(g.over && g.winner === 0 && g.players[1].lost);
  });

  await T('704.5b', 'a player who drew from an empty library loses when state-based actions are checked', () => {
    const g = game({ p0: { hand: ['Brainstorm'], battlefield: ['Island'], library: ['Forest'] } });
    castAndResolve(g, 0, 'Brainstorm', both());
    ok(g.players[0].lost && g.winner === 1);
  });

  await T('704.5d', 'a token that leaves the battlefield ceases to exist', () => {
    const g = game({ p0: { hand: ['Wrath of God'], battlefield: ['Plains', 'Plains', 'Plains', 'Plains'] } });
    const t = { name: 'Goblin Shaman', faces: [{ name: 'Goblin Shaman', cost: null, types: ['creature'], supertypes: [], subtypes: ['Goblin', 'Shaman'], colors: ['R'], power: '2', toughness: '2', loyalty: null, abilities: [] }], layout: 'token', playable: true };
    E.run(g, E.createTokens(g, 0, t, 1), both());
    castAndResolve(g, 0, 'Wrath of God', both());
    ok(!Object.values(g.obj).some(o => o.token), 'the token is still somewhere');
  });

  await T('704.5j', 'legend rule: its controller keeps one of two legendary permanents with the same name', () => {
    const g = game({ p0: { library: ['Isamaru, Hound of Konda'] } });
    const raw = { name: 'Isamaru, Hound of Konda' };
    E.makeObject(g, { card: raw.name, owner: 0, zone: 'battlefield' }); E.makeObject(g, { card: raw.name, owner: 0, zone: 'battlefield' });
    E.run(g, E.stateBasedActions(g), both());
    eq(names(g, 'battlefield', 0).filter(n => n === raw.name).length, 1); eq(names(g, 'graveyard', 0), [raw.name]);
  });

  await T('302.6', 'a creature can\'t attack the turn it comes under its controller\'s control, unless it has haste', () => {
    const g = game({ p0: { hand: ['Llanowar Elves'], battlefield: ['Forest'] } });
    castAndResolve(g, 0, 'Llanowar Elves', both());
    ok(!E.canAttack(g, g.obj[find(g, 'Llanowar Elves', 0, 'battlefield')]));
  });

  await T('305.2', 'a player plays one land a turn, in a main phase with an empty stack', () => {
    const g = game({ p0: { hand: ['Forest', 'Island'] } });
    ok(E.actions(g, 0).some(a => a.act === 'land'));
    E.run(g, E.playLand(g, 0, find(g, 'Forest', 0, 'hand')), both());
    ok(!E.actions(g, 0).some(a => a.act === 'land'), 'a second land is offered');
  });

  await T('106.4', 'unused mana empties from the pool between steps', () => {
    const g = E.newGame({ players: [{ deck: Array(20).fill('Forest') }, { deck: Array(20).fill('Island') }], defs: { Forest: def('Forest'), Island: def('Island') }, shuffle: false });
    E.run(g, E.startGame(g, 0), both());
    let pool = null;
    E.run(g, E.playTurn(g), both({ priority: (g2, q) => {
      if (g2.turn.phase === 'main1' && q.options.some(o => o.act === 'land')) return q.options.find(o => o.act === 'land');
      if (g2.turn.phase === 'main1' && q.options.some(o => o.act === 'mana')) return q.options.find(o => o.act === 'mana');
      if (g2.turn.step === 'beginning of combat' && pool == null) pool = E.poolTotal(g2.players[0].pool);
      return { act: 'pass' };
    } }));
    eq(pool, 0);
  });

  await T('103.8a', 'the starting player skips the draw of their first turn in a two-player game', () => {
    const g = E.newGame({ players: [{ deck: Array(20).fill('Forest') }, { deck: Array(20).fill('Island') }], defs: { Forest: def('Forest'), Island: def('Island') }, shuffle: false });
    E.run(g, E.startGame(g, 0), both()); E.run(g, E.playTurn(g), both()); E.run(g, E.playTurn(g), both());
    eq([1, 2].map(t => E.events(g, 'draw', e => e.turn === t && e.inDrawStep, true).map(e => e.player)), [[], [1]]);
  });

  await T('103.5', 'London mulligan: draw seven again, then put one card on the bottom for each mulligan', () => {
    const g = E.newGame({ players: [{ deck: Array(20).fill('Forest') }, { deck: Array(20).fill('Island') }], defs: { Forest: def('Forest'), Island: def('Island') } });
    let m = 0;
    E.run(g, E.startGame(g, 0), both({ mulligan: () => (m++ < 2) }));
    eq(g.players[0].zones.hand.length, 5); eq(g.players[1].zones.hand.length, 7); eq(g.players[0].mulligans, 2);
  });

  await T('514.1', 'in the cleanup step the active player discards down to seven', () => {
    const g = game({ p0: { hand: Array(9).fill('Forest'), library: ['Forest'] }, p1: { library: ['Island'] } });
    g.turn.n = 1; g.turn.active = 1;
    E.run(g, E.playTurn(g), both());
    eq(g.players[0].zones.hand.length, 7); eq(g.players[0].zones.graveyard.length, 3);
  });

  await T('510.1', 'unblocked attackers deal damage to the player; blocked ones to the blocker and back', () => {
    const g = game({ turn: 1, active: 1, p0: { battlefield: ['Grizzly Bears', 'Llanowar Elves'], library: ['Forest'] }, p1: { battlefield: ['Llanowar Elves'] } });
    const bear = find(g, 'Grizzly Bears', 0, 'battlefield'), elf0 = find(g, 'Llanowar Elves', 0, 'battlefield'), elf1 = find(g, 'Llanowar Elves', 1, 'battlefield');
    E.run(g, E.playTurn(g), both({ declareAttackers: [{ id: bear, defender: { player: 1 } }, { id: elf0, defender: { player: 1 } }] }, { declareBlockers: [{ id: elf1, blocks: elf0 }] }));
    eq(g.players[1].life, 18); ok(!g.obj[elf0] && !g.obj[elf1], 'both Elves should have died'); ok(g.obj[bear], 'the Bears died');
  });

  await T('702.9b', 'a creature without flying or reach can\'t block a creature with flying', () => {
    const g = game({ turn: 1, active: 1, p0: { battlefield: ['Serra Angel'], library: ['Plains'] }, p1: { battlefield: ['Llanowar Elves'] } });
    const angel = find(g, 'Serra Angel', 0, 'battlefield'), elf = find(g, 'Llanowar Elves', 1, 'battlefield');
    let err = null;
    try { E.run(g, E.playTurn(g), both({ declareAttackers: [{ id: angel, defender: { player: 1 } }] }, { declareBlockers: [{ id: elf, blocks: angel }] })); } catch (e) { err = e; }
    ok(err && /flying/.test(err.message), 'the block was allowed');
  });

  await T('702.20b', 'vigilance: attacking doesn\'t tap Serra Angel, and it deals 4', () => {
    const g = game({ turn: 1, active: 1, p0: { battlefield: ['Serra Angel'], library: ['Plains'] } });
    const angel = find(g, 'Serra Angel', 0, 'battlefield'); let tappedInCombat = null;
    E.run(g, E.playTurn(g), both({ declareAttackers: [{ id: angel, defender: { player: 1 } }], priority: (g2) => { if (g2.turn.step === 'declare attackers' && tappedInCombat == null) tappedInCombat = g2.obj[angel].tapped; return { act: 'pass' }; } }));
    eq(g.players[1].life, 16); eq(tappedInCombat, false);
  });

  await T('510.4', 'first strike: Youthful Knight kills a blocking Grizzly Bears before it can deal damage back', () => {
    const g = game({ turn: 1, active: 1, p0: { battlefield: ['Youthful Knight'], library: ['Plains'] }, p1: { battlefield: ['Grizzly Bears'] } });
    const knight = find(g, 'Youthful Knight', 0, 'battlefield'), bear = find(g, 'Grizzly Bears', 1, 'battlefield');
    E.run(g, E.playTurn(g), both({ declareAttackers: [{ id: knight, defender: { player: 1 } }] }, { declareBlockers: [{ id: bear, blocks: knight }] }));
    ok(g.obj[knight] && !g.obj[bear], 'Youthful Knight should survive and the Bears die');
  });

  await T('400.2', 'a player\'s view hides the other hands and every library; the log doesn\'t name hidden cards', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], library: ['Forest'] }, p1: { hand: ['Counterspell'], library: ['Island', 'Tarmogoyf'] } });
    E.run(g, E.draw(g, 1, 1), both());
    const v = E.viewFor(g, 0);
    const p1hand = v.players[1].zones.hand.map(id => v.obj[id]);
    ok(p1hand.every(o => o.hidden && !o.card), 'the opponent\'s hand shows');
    ok(v.players[0].zones.library.every(id => v.obj[id].hidden), 'your own library shows');
    ok(v.players[0].zones.hand.every(id => v.obj[id].card === 'Lightning Bolt'), 'your own hand is hidden from you');
    ok(!v.cards.Counterspell && !v.cards.Tarmogoyf, 'the opponent\'s deck list shows');
    ok(v.log.filter(e => e.type === 'move').every(e => e.card == null), 'the draw names the card');
  });

  await T('614.5', 'each replacement effect applies once to an event; the affected player chooses which applies first (616.1)', () => {
    const g = game({ p0: { battlefield: ['Rest in Peace', 'Leyline of the Void', 'Mountain'], hand: ['Lightning Bolt'] }, p1: { battlefield: ['Llanowar Elves'] } });
    let asked = null;
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: (g2) => [{ obj: find(g2, 'Llanowar Elves', 1, 'battlefield') }] }, { chooseReplacement: (g2, q) => { asked = q; return q.options[1]; } }));
    ok(asked && asked.who === 1, 'the Elves\' owner should choose'); eq(g.zones.exile.map(id => g.obj[id].card).sort(), ['Lightning Bolt', 'Llanowar Elves']);
  });

  await T('603.3b', 'APNAP: the active player\'s triggered ability goes on the stack first, so the other player\'s resolves first', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Chalice of the Void', 'Mountain'] }, p1: { battlefield: ['Chalice of the Void'] } });
    const c0 = find(g, 'Chalice of the Void', 0, 'battlefield'), c1 = find(g, 'Chalice of the Void', 1, 'battlefield');
    g.obj[c0].counters.charge = 1; g.obj[c1].counters.charge = 1;
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: [{ player: 1 }] }));
    eq(g.log.filter(e => e.type === 'trigger').map(e => e.controller), [0, 1]);
    eq(g.log.find(e => e.type === 'countered').by, c1, 'player 1\'s Chalice should counter the Bolt');
    eq(g.players[1].life, 20);
  });

  await T('104.3', 'a full game between two simple players ends with a winner', () => {
    const deck = Array(20).fill('Mountain').concat(Array(20).fill('Lightning Bolt'));
    const g = E.newGame({ players: [{ deck }, { deck }], defs: { Mountain: def('Mountain'), 'Lightning Bolt': def('Lightning Bolt') }, seed: 11 });
    const simple = player({
      priority: (g2, q) => q.options.find(o => o.act === 'land') || q.options.find(o => o.act === 'cast' && E.planPayment(g2, q.who, def('Lightning Bolt').faces[0].cost)) || { act: 'pass' },
      chooseTargets: (g2, q) => [q.options.find(r => r.player != null && r.player !== q.who)]
    });
    E.run(g, E.startGame(g, 0), { 0: simple, 1: simple });
    E.run(g, E.playGame(g, 40), { 0: simple, 1: simple });
    ok(g.over && g.winner != null, 'no winner after 40 turns');
  });
};
