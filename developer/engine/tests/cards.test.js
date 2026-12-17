// The 32 real cards of the design test (16 December 2026), each played by the rules core and checked against its Oracle text and the rules.
// A card the translator can't fully read must be refused with the words it couldn't read, never half-played.
const { E, def, game, find, names, player, recorder, castAndResolve, T, eq, ok } = require('./harness');

const DESIGN_TEST = ['Lightning Bolt', 'Llanowar Elves', 'Counterspell', 'Thoughtseize', 'Swords to Plowshares', 'Brainstorm', 'Wrath of God', 'Cryptic Command', 'Fire // Ice',
  'Bonecrusher Giant // Stomp', 'Tarmogoyf', 'Blood Moon', 'Phantasmal Image', 'Rest in Peace', 'Doubling Season', 'Oko, Thief of Crowns', 'Snapcaster Mage',
  'Delver of Secrets // Insectile Aberration', 'Ragavan, Nimble Pilferer', 'Orcish Bowmasters', 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Solitude', 'Murktide Regent',
  'Chalice of the Void', 'Teferi\'s Protection', 'Mana Drain', 'Leyline of the Void', 'Rhystic Study', 'Thassa\'s Oracle', 'Rancor', 'Palace Jailer', 'Opalescence'];
// The cards the rules core plays in full so far. Every other card in the list must be refused.
const PLAYS = ['Lightning Bolt', 'Llanowar Elves', 'Counterspell', 'Thoughtseize', 'Swords to Plowshares', 'Brainstorm', 'Wrath of God', 'Cryptic Command', 'Fire // Ice', 'Tarmogoyf',
  'Blood Moon', 'Rest in Peace', 'Doubling Season', 'Chalice of the Void', 'Mana Drain', 'Leyline of the Void', 'Rhystic Study', 'Opalescence'];

const both = (a = {}, b = {}) => ({ 0: player(a), 1: player(b) });
const lands = (land, n) => Array(n).fill(land);

module.exports = async () => {
  await T('design test', DESIGN_TEST.length + ' cards: ' + PLAYS.length + ' play in full, the rest are refused with their unread words', () => {
    eq(DESIGN_TEST.length, 32);
    for (const n of DESIGN_TEST) {
      const d = def(n), should = PLAYS.includes(n);
      if (should && !d.playable) throw new Error(n + ' should play but is refused: ' + d.unread.join(' | '));
      if (!should && d.playable) throw new Error(n + ' plays, but the rules core doesn\'t carry it out yet');
      if (!should && !d.unread.length) throw new Error(n + ' is refused without saying which words');
    }
  });
  await T('design test', 'a refused card can\'t be cast (never half-played)', () => {
    const g = game({ p0: { hand: ['Solitude'], battlefield: lands('Plains', 5) } });
    ok(!E.actions(g, 0).some(a => a.act === 'cast'), 'Solitude offered');
  });

  // Lightning Bolt: 3 damage to any target (115.4).
  await T('Lightning Bolt', 'deals 3 damage to a player', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: [{ player: 1 }] }));
    eq(g.players[1].life, 17); eq(names(g, 'graveyard', 0), ['Lightning Bolt']);
  });
  await T('Lightning Bolt', 'kills a creature (704.5g), and "any target" can\'t be a land (115.4)', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { battlefield: ['Tarmogoyf', 'Forest'] } });
    let seen;
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: (g2, q) => { seen = q.options; return [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }]; } }));
    ok(!seen.some(r => r.obj === find(g, 'Forest', 1)), 'a land was offered as a target');
    eq(names(g, 'graveyard', 1), ['Tarmogoyf']);
  });

  // Llanowar Elves: a creature's mana ability (605) and summoning sickness (302.6).
  await T('Llanowar Elves', 'can\'t tap for mana the turn it arrives (302.6), can the next turn', () => {
    const g = game({ p0: { hand: ['Llanowar Elves'], battlefield: ['Forest'] } });
    castAndResolve(g, 0, 'Llanowar Elves', both());
    const elf = find(g, 'Llanowar Elves', 0, 'battlefield');
    ok(!E.manaAbilities(g, 0).some(m => m.id === elf), 'summoning sick elf taps');
    g.turn.n += 2; g.players[0].lastTurnStart = g.turn.n;
    ok(E.manaAbilities(g, 0).some(m => m.id === elf), 'the elf can\'t tap on the next turn');
    E.run(g, E.activateManaAbility(g, 0, elf, 0), both()); eq(g.players[0].pool.G, 1);
  });

  // Counterspell: countering a target spell (701.6).
  await T('Counterspell', 'counters a spell: it goes to its owner\'s graveyard and does nothing (701.6)', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { hand: ['Counterspell'], battlefield: lands('Island', 2) } });
    const bolt = E.run(g, E.cast(g, 0, find(g, 'Lightning Bolt', 0, 'hand')), both({ chooseTargets: [{ player: 1 }] })).id;
    let once = false;
    E.run(g, E.priority(g), both({}, { priority: (g2, q) => { if (once) return { act: 'pass' }; once = true; return { act: 'cast', id: find(g2, 'Counterspell', 1, 'hand') }; }, chooseTargets: [{ obj: bolt }] }));
    eq(g.players[1].life, 20); eq(names(g, 'graveyard', 0), ['Lightning Bolt']); eq(names(g, 'graveyard', 1), ['Counterspell']);
  });

  // Thoughtseize: reveal, the caster chooses a nonland card, that player discards it, the caster loses 2 life.
  await T('Thoughtseize', 'the hand is revealed to everyone, the caster chooses a nonland card, and loses 2 life', () => {
    const g = game({ p0: { hand: ['Thoughtseize'], battlefield: ['Swamp'] }, p1: { hand: ['Forest', 'Tarmogoyf', 'Counterspell'] } });
    let who, offered;
    castAndResolve(g, 0, 'Thoughtseize', both({ chooseTargets: [{ player: 1 }], chooseCards: (g2, q) => { who = q.who; offered = q.from.map(id => g2.obj[id].card).sort(); return [find(g2, 'Counterspell', 1, 'hand')]; } }));
    eq(who, 0, 'who chooses'); eq(offered, ['Counterspell', 'Tarmogoyf'], 'only nonland cards offered');
    eq(names(g, 'hand', 1).sort(), ['Forest', 'Tarmogoyf']); eq(names(g, 'graveyard', 1), ['Counterspell']); eq(g.players[0].life, 18);
    ok(E.canSee(g, 0, find(g, 'Forest', 1, 'hand')), 'the revealed hand stays known to the caster');
  });

  // Swords to Plowshares: exile, then life equal to the power the creature last had (608.2h).
  await T('Swords to Plowshares', 'its controller gains life equal to the power it had on the battlefield (608.2h)', () => {
    const g = game({ p0: { hand: ['Swords to Plowshares'], battlefield: ['Plains'] }, p1: { battlefield: ['Tarmogoyf'], graveyard: ['Forest', 'Lightning Bolt'] } });
    eq(E.chars(g, find(g, 'Tarmogoyf', 1, 'battlefield')).power, 2);
    castAndResolve(g, 0, 'Swords to Plowshares', both({ chooseTargets: (g2) => [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }] }));
    eq(names(g, 'exile'), ['Tarmogoyf']); eq(g.players[1].life, 22);
  });

  // Brainstorm: draw, then cards from hand on top of the library in the order the player picks (401.4).
  await T('Brainstorm', 'draws three, then the player puts two back in the order they choose', () => {
    const g = game({ p0: { hand: ['Brainstorm'], battlefield: ['Island'], library: ['Forest', 'Mountain', 'Plains', 'Swamp'] } });
    castAndResolve(g, 0, 'Brainstorm', both({ chooseCards: (g2, q) => [find(g2, 'Plains', 0, 'hand'), find(g2, 'Forest', 0, 'hand')] }));
    eq(names(g, 'hand', 0), ['Mountain']); eq(names(g, 'library', 0), ['Plains', 'Forest', 'Swamp']);
  });

  // Wrath of God: destroying a group at once (701.8), with "can't be regenerated" (701.19).
  await T('Wrath of God', 'destroys every creature on both sides at once, and they can\'t be regenerated', () => {
    const g = game({ p0: { hand: ['Wrath of God'], battlefield: lands('Plains', 4).concat(['Llanowar Elves']) }, p1: { battlefield: ['Tarmogoyf', 'Llanowar Elves'] } });
    castAndResolve(g, 0, 'Wrath of God', both());
    eq(g.zones.battlefield.map(id => g.obj[id].card).filter(n => n !== 'Plains'), []);
    ok(def('Wrath of God').faces[0].abilities[0].effect[0].noRegen, 'can\'t be regenerated is lost');
  });

  // Cryptic Command: choose two of four modes (700.2).
  await T('Cryptic Command', 'counter target spell and draw a card', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] }, p1: { hand: ['Cryptic Command'], battlefield: lands('Island', 4), library: ['Forest'] } });
    const bolt = E.run(g, E.cast(g, 0, find(g, 'Lightning Bolt', 0, 'hand')), both({ chooseTargets: [{ player: 1 }] })).id;
    let once = false;
    E.run(g, E.priority(g), both({}, { priority: (g2) => { if (once) return { act: 'pass' }; once = true; return { act: 'cast', id: find(g2, 'Cryptic Command', 1, 'hand') }; }, chooseModes: [0, 3], chooseTargets: [{ obj: bolt }] }));
    eq(g.players[1].life, 20); eq(names(g, 'hand', 1), ['Forest']); eq(names(g, 'graveyard', 0), ['Lightning Bolt']);
  });
  await T('Cryptic Command', 'return a permanent to its owner\'s hand and tap all creatures your opponents control', () => {
    const g = game({ p0: { hand: ['Cryptic Command'], battlefield: lands('Island', 4).concat(['Llanowar Elves']) }, p1: { battlefield: ['Tarmogoyf', 'Llanowar Elves', 'Blood Moon'] } });
    castAndResolve(g, 0, 'Cryptic Command', both({ chooseModes: [1, 2], chooseTargets: (g2) => [{ obj: find(g2, 'Blood Moon', 1, 'battlefield') }] }));
    eq(names(g, 'hand', 1), ['Blood Moon']);
    ok(g.obj[find(g, 'Tarmogoyf', 1, 'battlefield')].tapped && g.obj[find(g, 'Llanowar Elves', 1, 'battlefield')].tapped, 'opponent\'s creatures untapped');
    ok(!g.obj[find(g, 'Llanowar Elves', 0, 'battlefield')].tapped, 'its controller\'s own creature was tapped');
  });
  await T('Cryptic Command', 'choosing one mode, or the same mode twice, is refused and the cast is undone (700.2d)', () => {
    const g = game({ p0: { hand: ['Cryptic Command'], battlefield: lands('Island', 4) } });
    const before = JSON.stringify(g);
    eq(E.run(g, E.cast(g, 0, find(g, 'Cryptic Command', 0, 'hand')), both({ chooseModes: [3] })).ok, false);
    eq(E.run(g, E.cast(g, 0, find(g, 'Cryptic Command', 0, 'hand')), both({ chooseModes: [3, 3] })).ok, false);
    eq(JSON.stringify(g), before, 'the game changed');
  });

  // Fire // Ice: a split card (709). Each half is cast on its own; outside the stack it has both halves' characteristics.
  await T('Fire // Ice', 'in hand it has both halves\' mana cost: mana value 4, red and blue (709.4)', () => {
    const g = game({ p0: { hand: ['Fire // Ice'] } });
    const c = E.chars(g, find(g, 'Fire // Ice', 0, 'hand'));
    eq(c.manaValue, 4); eq(c.colors, ['U', 'R']);
  });
  await T('Fire // Ice', 'Fire divides 2 damage between two targets, at least 1 each (601.2d)', () => {
    const g = game({ p0: { hand: ['Fire // Ice'], battlefield: lands('Mountain', 2) }, p1: { battlefield: ['Llanowar Elves', 'Tarmogoyf'] } });
    castAndResolve(g, 0, 'Fire // Ice', both({ chooseTargets: (g2) => [{ obj: find(g2, 'Llanowar Elves', 1, 'battlefield') }, { player: 1 }], divide: (g2, q) => q.among.map(r => ({ ref: r, n: 1 })) }), 0);
    eq(names(g, 'graveyard', 1), ['Llanowar Elves']); eq(g.players[1].life, 19); eq(names(g, 'graveyard', 0), ['Fire // Ice']);
  });
  await T('Fire // Ice', 'Ice taps a permanent and draws a card; on the stack it has only Ice\'s mana value (709.3)', () => {
    const g = game({ p0: { hand: ['Fire // Ice'], battlefield: lands('Island', 2), library: ['Plains'] }, p1: { battlefield: ['Tarmogoyf'] } });
    let mv;
    const r = E.run(g, E.cast(g, 0, find(g, 'Fire // Ice', 0, 'hand'), 1), both({ chooseTargets: (g2) => [{ obj: find(g2, 'Tarmogoyf', 1, 'battlefield') }] }));
    mv = E.chars(g, r.id).manaValue; E.run(g, E.priority(g), both());
    eq(mv, 2); ok(g.obj[find(g, 'Tarmogoyf', 1, 'battlefield')].tapped); eq(names(g, 'hand', 0), ['Plains']);
  });

  // Tarmogoyf: a characteristic-defining ability (604.3) that counts card types in all graveyards.
  await T('Tarmogoyf', 'is 0/1 with empty graveyards, and counts each card type once across all graveyards', () => {
    const g = game({ p0: { battlefield: ['Tarmogoyf'] } });
    const goyf = find(g, 'Tarmogoyf', 0, 'battlefield');
    eq([E.chars(g, goyf).power, E.chars(g, goyf).toughness], [0, 1]);
    const g2 = game({ p0: { battlefield: ['Tarmogoyf'], graveyard: ['Forest', 'Lightning Bolt'] }, p1: { graveyard: ['Counterspell', 'Llanowar Elves', 'Fire // Ice'] } });
    const c = E.chars(g2, find(g2, 'Tarmogoyf', 0, 'battlefield')); eq([c.power, c.toughness], [3, 4]);   // land, instant, creature
  });
  await T('Tarmogoyf', 'the ability works in every zone: in hand too (604.3)', () => {
    const g = game({ p0: { hand: ['Tarmogoyf'], graveyard: ['Rest in Peace'] } });
    eq(E.chars(g, find(g, 'Tarmogoyf', 0, 'hand')).power, 1);
  });

  // Blood Moon: setting a land's type (305.7) in layer 4.
  await T('Blood Moon', 'a nonbasic land becomes a Mountain: its own abilities go and it taps for {R}; basic lands don\'t change', () => {
    const g = game({ p0: { battlefield: ['Blood Moon', 'Island'] }, p1: { battlefield: ['Ancient Tomb'] } });
    const tomb = E.chars(g, find(g, 'Ancient Tomb', 1, 'battlefield'));
    eq(tomb.subtypes, ['Mountain']); eq(tomb.abilities.map(a => a.intrinsic || 'own'), ['Mountain']);
    eq(E.chars(g, find(g, 'Island', 0, 'battlefield')).subtypes, ['Island']);
  });

  // Rest in Peace: an enters trigger and a replacement effect (614.1a).
  await T('Rest in Peace', 'exiles all graveyards when it enters', () => {
    const g = game({ p0: { hand: ['Rest in Peace'], battlefield: lands('Plains', 2), graveyard: ['Forest'] }, p1: { graveyard: ['Counterspell', 'Tarmogoyf'] } });
    castAndResolve(g, 0, 'Rest in Peace', both());
    eq(g.players.map(p => p.zones.graveyard.length), [0, 0]); eq(g.zones.exile.length, 3);
  });
  await T('Rest in Peace', 'an instant that resolves and a creature that dies are exiled instead', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Rest in Peace', 'Mountain'] }, p1: { battlefield: ['Llanowar Elves'] } });
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: (g2) => [{ obj: find(g2, 'Llanowar Elves', 1, 'battlefield') }] }));
    eq(g.players.map(p => p.zones.graveyard.length), [0, 0]); eq(g.zones.exile.map(id => g.obj[id].card).sort(), ['Lightning Bolt', 'Llanowar Elves']);
  });

  // Doubling Season: two replacement effects.
  await T('Doubling Season', 'doubles counters a permanent you control enters with (Chalice X=1 gets 2), not an opponent\'s', () => {
    const g = game({ p0: { hand: ['Chalice of the Void'], battlefield: ['Doubling Season', 'Island', 'Island'] }, p1: { hand: ['Chalice of the Void'], battlefield: ['Island', 'Island', 'Island', 'Island'] } });
    castAndResolve(g, 0, 'Chalice of the Void', both({ chooseX: 1 }));
    eq(g.obj[find(g, 'Chalice of the Void', 0, 'battlefield')].counters.charge, 2);
    g.turn.active = 1; g.turn.priority = 1;
    castAndResolve(g, 1, 'Chalice of the Void', both({}, { chooseX: 2 }));   // X=1 would be countered: its mana value 2 matches the first Chalice's two counters
    eq(g.obj[find(g, 'Chalice of the Void', 1, 'battlefield')].counters.charge, 2);
  });
  await T('Doubling Season', 'an effect that would create tokens under your control creates twice as many (111, 614.1a)', () => {
    const g = game({ p0: { battlefield: ['Doubling Season'] } });
    const food = { name: 'Food', faces: [{ name: 'Food', cost: null, types: ['artifact'], supertypes: [], subtypes: ['Food'], colors: [], power: null, toughness: null, loyalty: null, abilities: [] }], layout: 'token', playable: true };
    E.run(g, E.createTokens(g, 0, food, 1), both()); eq(names(g, 'battlefield', 0).filter(n => n === 'Food').length, 2);
    E.run(g, E.createTokens(g, 1, food, 1), both()); eq(g.zones.battlefield.filter(id => g.obj[id].controller === 1).length, 1);
  });

  // Chalice of the Void: X in a cost (107.3), entering with counters (614.1c), and a cast trigger that counters spells with that mana value.
  await T('Chalice of the Void', 'costs {X}{X}: X=1 costs two mana and enters with one counter', () => {
    const g = game({ p0: { hand: ['Chalice of the Void'], battlefield: ['Island', 'Island'] } });
    castAndResolve(g, 0, 'Chalice of the Void', both({ chooseX: 1 }));
    eq(g.obj[find(g, 'Chalice of the Void', 0, 'battlefield')].counters.charge, 1);
    ok(g.zones.battlefield.filter(id => g.obj[id].card === 'Island').every(id => g.obj[id].tapped), 'it didn\'t cost two');
  });
  await T('Chalice of the Void', 'counters a spell with mana value 1 cast by any player, but not one with mana value 2', () => {
    const g = game({ p0: { battlefield: ['Chalice of the Void'] }, p1: { hand: ['Lightning Bolt', 'Tarmogoyf'], battlefield: ['Mountain', 'Forest', 'Forest'] } });
    g.obj[find(g, 'Chalice of the Void', 0, 'battlefield')].counters.charge = 1; g.turn.active = 1; g.turn.priority = 1;
    castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ player: 0 }] }));
    eq(g.players[0].life, 20, 'the Bolt wasn\'t countered'); eq(names(g, 'graveyard', 1), ['Lightning Bolt']);
    castAndResolve(g, 1, 'Tarmogoyf', both());
    eq(names(g, 'battlefield', 1).filter(n => n === 'Tarmogoyf'), ['Tarmogoyf'], 'a mana value 2 spell was countered');
  });

  // Mana Drain: counter, then a delayed trigger at the beginning of your next main phase (603.7) that remembers the spell's mana value.
  await T('Mana Drain', 'adds {C} equal to the countered spell\'s mana value at the beginning of its controller\'s next main phase', () => {
    const g = game({ turn: 2, active: 1, p0: { hand: ['Mana Drain'], battlefield: lands('Island', 2), library: ['Plains'] }, p1: { hand: ['Tarmogoyf'], battlefield: ['Forest', 'Forest'] } });
    const goyf = E.run(g, E.cast(g, 1, find(g, 'Tarmogoyf', 1, 'hand')), both()).id;
    let once = false;
    E.run(g, E.priority(g), both({ priority: (g2) => { if (once) return { act: 'pass' }; once = true; return { act: 'cast', id: find(g2, 'Mana Drain', 0, 'hand') }; }, chooseTargets: [{ obj: goyf }] }));
    eq(names(g, 'graveyard', 1), ['Tarmogoyf']);
    let poolAtMain = null;
    const d = both({ priority: (g2) => { if (g2.turn.step === 'main' && g2.turn.phase === 'main1' && !g2.zones.stack.length && poolAtMain == null) poolAtMain = g2.players[0].pool.C; return { act: 'pass' }; } });
    g.turn.step = 'end'; g.turn.stepIndex = 10;
    E.run(g, E.playTurn(g), d);
    eq(poolAtMain, 2);
  });

  // Leyline of the Void: may begin the game on the battlefield (103.6); only cards going to an opponent's graveyard are exiled.
  await T('Leyline of the Void', 'begins the game on the battlefield from the opening hand', () => {
    const g = E.newGame({ players: [{ deck: Array(7).fill('Leyline of the Void').concat(Array(10).fill('Swamp')) }, { deck: Array(20).fill('Island') }], defs: { 'Leyline of the Void': def('Leyline of the Void'), Swamp: def('Swamp'), Island: def('Island') }, seed: 3, shuffle: false });
    E.run(g, E.startGame(g, 0), both());
    eq(g.zones.battlefield.length, 7);
  });
  await T('Leyline of the Void', 'an opponent\'s card is exiled instead of going to their graveyard; its controller\'s own card isn\'t', () => {
    const g = game({ p0: { hand: ['Lightning Bolt'], battlefield: ['Leyline of the Void', 'Mountain'] }, p1: { battlefield: ['Llanowar Elves'] } });
    castAndResolve(g, 0, 'Lightning Bolt', both({ chooseTargets: (g2) => [{ obj: find(g2, 'Llanowar Elves', 1, 'battlefield') }] }));
    eq(names(g, 'graveyard', 0), ['Lightning Bolt']); eq(g.zones.exile.map(id => g.obj[id].card), ['Llanowar Elves']);
  });

  // Rhystic Study: the opponent who cast the spell is asked to pay {1}; if they don't, its controller may draw.
  await T('Rhystic Study', 'the caster is asked to pay {1}; when they don\'t, Rhystic Study\'s controller may draw', () => {
    const g = game({ p0: { battlefield: ['Rhystic Study'], library: ['Plains'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain', 'Mountain'] }, active: 1 });
    g.turn.priority = 1; const asked = [];
    castAndResolve(g, 1, 'Lightning Bolt', recorder(both({}, { chooseTargets: [{ player: 0 }], payOptional: { pay: false } }), asked));
    eq(asked.find(q => q.type === 'payOptional').who, 1, 'who was asked to pay');
    eq(names(g, 'hand', 0), ['Plains']);
  });
  await T('Rhystic Study', 'when the caster pays {1}, nothing is drawn', () => {
    const g = game({ p0: { battlefield: ['Rhystic Study'], library: ['Plains'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain', 'Mountain'] }, active: 1 });
    g.turn.priority = 1;
    castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: [{ player: 0 }], payOptional: (g2, q) => Object.assign({ pay: true }, E.planPayment(g2, 1, q.cost)) }));
    eq(names(g, 'hand', 0), []); eq(g.players[0].life, 17);
  });

  // Opalescence: layer 4 (a type is added) and layer 7b (base power and toughness) (613.1d, 613.4b)
  await T('Opalescence', 'each other non-Aura enchantment is a creature with power and toughness equal to its mana value', () => {
    const g = game({ p0: { battlefield: ['Opalescence', 'Rest in Peace', 'Doubling Season'] } });
    const rip = E.chars(g, find(g, 'Rest in Peace', 0, 'battlefield')), ds = E.chars(g, find(g, 'Doubling Season', 0, 'battlefield')), op = E.chars(g, find(g, 'Opalescence', 0, 'battlefield'));
    eq([rip.types, rip.power, rip.toughness], [['enchantment', 'creature'], 2, 2]); eq([ds.power, ds.toughness], [5, 5]); eq(op.types, ['enchantment']);
  });
};
