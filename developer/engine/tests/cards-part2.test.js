// The 14 design-test cards the rules core refused until part 2 (approved 16 December 2026), each played by real-card tests against its Oracle
// text, the Comprehensive Rules and the official rulings. The card text itself is read from the local card data; comments here paraphrase it.
const { E, game, find, names, player, recorder, castAndResolve, castId, steps, T, eq, ok } = require('./harness');

const both = (a = {}, b = {}) => ({ 0: player(a), 1: player(b) });
const lands = (land, n) => Array(n).fill(land);
const bf = (g, name, owner) => find(g, name, owner, 'battlefield');
const counters = (g, id, kind) => (g.obj[id].counters[kind] || 0);
const pt = (g, id) => { const c = E.chars(g, id); return [c.power, c.toughness]; };
// Priority script: the first time `who` gets priority with `when` true, take `act` (a function of the game); otherwise pass.
const once = (when, act) => { let done = false; return (g, q) => { if (!done && when(g, q)) { done = true; return act(g, q); } return { act: 'pass' }; }; };
const stackTop = g => g.zones.stack[g.zones.stack.length - 1];

module.exports = async () => {
  // ---------------- Bonecrusher Giant // Stomp: an adventurer card (716) ----------------
  await T('Bonecrusher Giant', 'Stomp resolves into exile, and the Giant can then be cast from exile, but not Stomp again (716.3d)', () => {
    const g = game({ p0: { hand: ['Bonecrusher Giant // Stomp'], battlefield: lands('Mountain', 5) } });
    castAndResolve(g, 0, 'Bonecrusher Giant // Stomp', both({ chooseTargets: [{ player: 1 }] }), 1);
    eq(g.players[1].life, 18);
    const card = find(g, 'Bonecrusher Giant // Stomp', 0, 'exile');
    g.turn.priority = 0;
    const opts = E.actions(g, 0).filter(a => a.act === 'cast' && a.id === card);
    eq(opts.map(a => a.face), [0], 'from exile only the creature can be cast');
    castId(g, 0, card, both());
    const giant = bf(g, 'Bonecrusher Giant // Stomp', 0);
    eq(E.chars(g, giant).name, 'Bonecrusher Giant'); eq(pt(g, giant), [4, 3]);
  });
  await T('Bonecrusher Giant', 'as Stomp on the stack it has only Stomp\'s characteristics: an instant with mana value 2 (716.3b, 716.4)', () => {
    const g = game({ p0: { hand: ['Bonecrusher Giant // Stomp'], battlefield: lands('Mountain', 2) } });
    const inHand = E.chars(g, find(g, 'Bonecrusher Giant // Stomp', 0, 'hand'));
    eq([inHand.name, inHand.manaValue, inHand.types], ['Bonecrusher Giant', 3, ['creature']]);
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, 'Bonecrusher Giant // Stomp', 0, 'hand'), 1), both({ chooseTargets: [{ player: 1 }] }));
    const c = E.chars(g, r.id);
    eq([c.name, c.manaValue, c.types, c.subtypes], ['Stomp', 2, ['instant'], ['Adventure']]);
  });
  await T('Bonecrusher Giant', 'a countered Stomp goes to the graveyard, not exile (716.3d)', () => {
    const g = game({ p0: { hand: ['Bonecrusher Giant // Stomp'], battlefield: lands('Mountain', 2) }, p1: { hand: ['Counterspell'], battlefield: lands('Island', 2) } });
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, 'Bonecrusher Giant // Stomp', 0, 'hand'), 1), both({ chooseTargets: [{ player: 1 }] }));
    E.run(g, E.priority(g), both({}, { priority: once(g2 => g2.zones.stack.length === 1, g2 => ({ act: 'cast', id: find(g2, 'Counterspell', 1, 'hand') })), chooseTargets: [{ obj: r.id }] }));
    eq(names(g, 'graveyard', 0), ['Bonecrusher Giant // Stomp']); eq(g.zones.exile.length, 0); eq(g.permissions.length, 0);
  });
  await T('Bonecrusher Giant', 'when a spell targets it, it deals 2 damage to that spell\'s controller; an ability targeting it doesn\'t (603.2e)', () => {
    const g = game({ p0: { battlefield: ['Bonecrusher Giant // Stomp'] }, p1: { hand: ['Lightning Bolt', 'Orcish Bowmasters'], battlefield: lands('Swamp', 2).concat(['Mountain']) }, active: 1 });
    castAndResolve(g, 1, 'Orcish Bowmasters', both({}, { chooseTargets: g2 => [{ obj: bf(g2, 'Bonecrusher Giant // Stomp', 0) }] }));
    eq(g.players[1].life, 20, 'an ability targeting it doesn\'t trigger it');
    eq(g.obj[bf(g, 'Bonecrusher Giant // Stomp', 0)].damage, 1);
    castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: g2 => [{ obj: bf(g2, 'Bonecrusher Giant // Stomp', 0) }] }));
    eq(g.players[1].life, 18, 'the Bolt\'s controller took 2 (the trigger resolves before the Bolt)');
    eq(names(g, 'graveyard', 0), ['Bonecrusher Giant // Stomp']);
  });
  await T('Bonecrusher Giant', 'after Stomp, damage isn\'t prevented by protection (615.12), but a life total that can\'t change stays (119.8)', () => {
    const g = game({ p0: { hand: ['Bonecrusher Giant // Stomp'], battlefield: lands('Mountain', 2).concat(['Grizzly Bears']) }, p1: { hand: ['Teferi\'s Protection'], battlefield: lands('Plains', 3), library: ['Island'] } });
    // Teferi's Protection is cast in response to Stomp; Stomp's target (the player) is then illegal, but the Bears' damage later isn't prevented
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, 'Bonecrusher Giant // Stomp', 0, 'hand'), 1), both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    E.run(g, E.priority(g), both({}, { priority: once(g2 => g2.zones.stack.length === 1, g2 => ({ act: 'cast', id: find(g2, 'Teferi\'s Protection', 1, 'hand') })) }));
    ok(r.ok); eq(names(g, 'graveyard', 0), ['Grizzly Bears'], 'Stomp killed the Bears');
    const bolt = E.makeObject(g, { card: 'Grizzly Bears', owner: 0, zone: 'battlefield' });
    E.run(g, E.dealDamage(g, bolt, { player: 1 }, 2, { combat: true }), both());
    ok(E.events(g, 'damage', e => e.to.player === 1).length === 1, 'the damage was dealt, not prevented');
    ok(!E.events(g, 'prevented').length, 'nothing was prevented');
    eq(g.players[1].life, 20, 'the life total can\'t change');
  });

  // ---------------- Phantasmal Image: entering as a copy (707.5, 707.9) ----------------
  await T('Phantasmal Image', 'enters as a copy of a creature, an Illusion too, with the sacrifice ability; a spell targeting it makes it go first', () => {
    const g = game({ p0: { hand: ['Phantasmal Image'], battlefield: lands('Island', 2) }, p1: { hand: ['Lightning Bolt'], battlefield: ['Grizzly Bears', 'Mountain'] } });
    castAndResolve(g, 0, 'Phantasmal Image', both({ chooseCards: (g2, q) => [bf(g2, 'Grizzly Bears', 1)] }));
    const img = g.zones.battlefield.find(id => g.obj[id].card === 'Phantasmal Image'), c = E.chars(g, img);
    eq([c.name, c.subtypes, c.power, c.toughness, c.colors], ['Grizzly Bears', ['Bear', 'Illusion'], 2, 2, ['G']]);
    eq(c.manaValue, 2, 'the copy has the copied mana cost');
    g.turn.active = 1;
    castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: () => [{ obj: img }] }));
    eq(names(g, 'graveyard', 0), ['Phantasmal Image']);
    ok(E.events(g, 'fizzle').length === 1, 'the Bolt had no legal target left');
    eq(names(g, 'graveyard', 1), ['Lightning Bolt']);
  });
  await T('Phantasmal Image', 'if it copies nothing it is a 0/0 Illusion and dies (704.5f)', () => {
    const g = game({ p0: { hand: ['Phantasmal Image'], battlefield: lands('Island', 2) }, p1: { battlefield: ['Grizzly Bears'] } });
    castAndResolve(g, 0, 'Phantasmal Image', both({ yesNo: false }));
    eq(names(g, 'graveyard', 0), ['Phantasmal Image']);
  });
  await T('Phantasmal Image', 'copying an Image that copies the Bears gives the Bears again, with the exceptions (707.9b)', () => {
    const g = game({ p0: { hand: ['Phantasmal Image', 'Phantasmal Image'], battlefield: lands('Island', 4) }, p1: { battlefield: ['Grizzly Bears'] } });
    const imgs = g.players[0].zones.hand.slice();
    castId(g, 0, imgs[0], both({ chooseCards: g2 => [bf(g2, 'Grizzly Bears', 1)] }));
    const first = g.zones.battlefield.find(id => g.obj[id].card === 'Phantasmal Image');
    castId(g, 0, imgs[1], both({ chooseCards: () => [first] }));
    const second = g.zones.battlefield.find(id => g.obj[id].card === 'Phantasmal Image' && id !== first), c = E.chars(g, second);
    eq([c.name, c.subtypes], ['Grizzly Bears', ['Bear', 'Illusion']]);
    eq(c.abilities.filter(a => a.kind === 'triggered' && a.trigger.on === 'becomesTarget').length, 2, 'both exceptions\' abilities');
  });

  // ---------------- Oko, Thief of Crowns: loyalty abilities (606) ----------------
  await T('Oko, Thief of Crowns', 'enters with 4 loyalty; +2 makes a Food and is the one loyalty ability this turn (606.3)', () => {
    const g = game({ p0: { hand: ['Oko, Thief of Crowns'], battlefield: ['Forest', 'Island', 'Island'] } });
    castAndResolve(g, 0, 'Oko, Thief of Crowns', both());
    const oko = bf(g, 'Oko, Thief of Crowns', 0);
    eq(counters(g, oko, 'loyalty'), 4);
    g.turn.priority = 0;
    const plus2 = E.chars(g, oko).abilities.find(a => a.kind === 'activated' && a.cost.loyalty === 2);
    ok(E.actions(g, 0).some(a => a.act === 'activate' && a.id === oko), 'Oko\'s abilities are offered');
    const r = E.run(g, E.activate(g, 0, oko, plus2.idx), both()); ok(r.ok, r.why);
    eq(counters(g, oko, 'loyalty'), 6, 'the cost was paid on activation');
    ok(!E.actions(g, 0).some(a => a.act === 'activate' && a.id === oko), 'a second loyalty ability is offered');
    E.run(g, E.priority(g), both());
    const food = bf(g, 'Food Token', 0), fc = E.chars(g, food);
    eq([fc.types, fc.subtypes, fc.colors], [['artifact'], ['Food'], []]);
  });
  await T('Oko, Thief of Crowns', 'loyalty abilities only at sorcery speed (606.3)', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns'] }, active: 1 });
    g.turn.priority = 0;
    ok(!E.actions(g, 0).some(a => a.act === 'activate'), 'offered on the opponent\'s turn');
  });
  await T('Oko, Thief of Crowns', 'the Food: {2}, {T}, sacrifice it: gain 3 life', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns', 'Forest', 'Forest'] } });
    const oko = bf(g, 'Oko, Thief of Crowns', 0), plus2 = E.chars(g, oko).abilities.find(a => a.cost && a.cost.loyalty === 2);
    E.run(g, E.activate(g, 0, oko, plus2.idx), both()); E.run(g, E.priority(g), both());
    const food = bf(g, 'Food Token', 0), ab = E.chars(g, food).abilities.find(a => a.kind === 'activated');
    const r = E.run(g, E.activate(g, 0, food, ab.idx), both()); ok(r.ok, r.why);
    ok(!g.obj[food], 'the Food was sacrificed as a cost');
    E.run(g, E.priority(g), both());
    eq(g.players[0].life, 23);
  });
  await T('Oko, Thief of Crowns', '+1: an artifact or creature loses all abilities and is a 3/3 green Elk creature, for good (613.1)', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns'] }, p1: { battlefield: ['Tarmogoyf', 'Serra Angel'] } });
    g.players[1].zones.graveyard.push(E.makeObject(g, { card: 'Serra Angel', owner: 1, zone: 'graveyard' }));
    const oko = bf(g, 'Oko, Thief of Crowns', 0), plus1 = E.chars(g, oko).abilities.find(a => a.cost && a.cost.loyalty === 1);
    E.run(g, E.activate(g, 0, oko, plus1.idx), both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] })); E.run(g, E.priority(g), both());
    const angel = E.chars(g, bf(g, 'Serra Angel', 1));
    eq([angel.types, angel.subtypes, angel.colors, angel.power, angel.toughness], [['creature'], ['Elk'], ['G'], 3, 3]);
    ok(!E.hasKeyword(angel, 'flying') && !E.hasKeyword(angel, 'vigilance'), 'it kept an ability');
    g.turn.n += 2; g.players.forEach(p => { p.lastTurnStart = g.turn.n; });
    eq(E.chars(g, bf(g, 'Serra Angel', 1)).power, 3, 'the effect has no end');
  });
  await T('Oko, Thief of Crowns', '+1 on a Food makes it an Elk that is no longer an artifact (205.1a)', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns'] } });
    const oko = bf(g, 'Oko, Thief of Crowns', 0), abs = E.chars(g, oko).abilities;
    E.run(g, E.activate(g, 0, oko, abs.find(a => a.cost && a.cost.loyalty === 2).idx), both()); E.run(g, E.priority(g), both());
    g.turn.n += 2; g.players.forEach(p => { p.lastTurnStart = g.turn.n; });
    E.run(g, E.activate(g, 0, oko, abs.find(a => a.cost && a.cost.loyalty === 1).idx), both({ chooseTargets: g2 => [{ obj: bf(g2, 'Food Token', 0) }] })); E.run(g, E.priority(g), both());
    const elk = E.chars(g, bf(g, 'Food Token', 0));
    eq([elk.types, elk.subtypes, elk.power, elk.toughness], [['creature'], ['Elk'], 3, 3]);
    ok(!elk.abilities.some(a => a.kind === 'activated'), 'the Food ability stayed');
  });
  await T('Oko, Thief of Crowns', '-5: exchange control of your artifact or creature and an opponent\'s creature with power 3 or less (701.12)', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns', 'Llanowar Elves'] }, p1: { battlefield: ['Grizzly Bears', 'Serra Angel'] } });
    const oko = bf(g, 'Oko, Thief of Crowns', 0); g.obj[oko].counters.loyalty = 5;
    const minus5 = E.chars(g, oko).abilities.find(a => a.cost && a.cost.loyalty === -5);
    let offered;
    const r = E.run(g, E.activate(g, 0, oko, minus5.idx), both({ chooseTargets: (g2, q) => q.spec === 't1' ? [{ obj: bf(g2, 'Llanowar Elves', 0) }] : (offered = q.options, [{ obj: bf(g2, 'Grizzly Bears', 1) }]) }));
    ok(r.ok, r.why);
    ok(!offered.some(x => x.obj === bf(g, 'Serra Angel', 1)), 'a 4-power creature was offered');
    E.run(g, E.priority(g), both());
    eq(g.obj[bf(g, 'Grizzly Bears', 1)].controller, 0); eq(g.obj[bf(g, 'Llanowar Elves', 0)].controller, 1);
    ok(!g.obj[oko], 'Oko with 0 loyalty went to the graveyard (704.5i)');
    ok(!E.canAttack(g, g.obj[bf(g, 'Grizzly Bears', 1)]), 'the new creature can attack this turn (302.6)');
  });
  await T('Oko, Thief of Crowns', 'a loyalty ability can\'t be activated without enough loyalty (606.6)', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns', 'Llanowar Elves'] }, p1: { battlefield: ['Grizzly Bears'] } });
    const oko = bf(g, 'Oko, Thief of Crowns', 0), minus5 = E.chars(g, oko).abilities.find(a => a.cost && a.cost.loyalty === -5);
    ok(!E.actions(g, 0).some(a => a.act === 'activate' && a.id === oko && a.idx === minus5.idx), 'offered with 4 loyalty');
    eq(E.run(g, E.activate(g, 0, oko, minus5.idx), both()).ok, false);
  });
  await T('Oko, Thief of Crowns', 'Doubling Season: Oko enters with 8 loyalty, but +2 adds only 2 (a cost isn\'t an effect)', () => {
    const g = game({ p0: { hand: ['Oko, Thief of Crowns'], battlefield: ['Doubling Season', 'Forest', 'Island', 'Island'] } });
    castAndResolve(g, 0, 'Oko, Thief of Crowns', both());
    const oko = bf(g, 'Oko, Thief of Crowns', 0); eq(counters(g, oko, 'loyalty'), 8);
    E.run(g, E.activate(g, 0, oko, E.chars(g, oko).abilities.find(a => a.cost && a.cost.loyalty === 2).idx), both());
    eq(counters(g, oko, 'loyalty'), 10);
  });

  // ---------------- Snapcaster Mage: flash and a granted flashback (702.34) ----------------
  await T('Snapcaster Mage', 'gives an instant in your graveyard flashback for its mana cost; cast that way it is exiled afterwards', () => {
    const g = game({ p0: { hand: ['Snapcaster Mage'], graveyard: ['Lightning Bolt'], battlefield: lands('Island', 2).concat(['Mountain']) } });
    castAndResolve(g, 0, 'Snapcaster Mage', both({ chooseTargets: g2 => [{ obj: find(g2, 'Lightning Bolt', 0, 'graveyard') }] }));
    const bolt = find(g, 'Lightning Bolt', 0, 'graveyard');
    g.turn.priority = 0;
    const opt = E.actions(g, 0).find(a => a.act === 'cast' && a.id === bolt);
    eq(opt && opt.alt, 'flashback');
    castId(g, 0, bolt, both({ chooseTargets: [{ player: 1 }] }), 0, 'flashback');
    eq(g.players[1].life, 17); eq(names(g, 'graveyard', 0), []); eq(g.zones.exile.map(id => g.obj[id].card), ['Lightning Bolt']);
  });
  await T('Snapcaster Mage', 'the flashback lasts until end of turn', () => {
    const g = game({ p0: { hand: ['Snapcaster Mage'], graveyard: ['Lightning Bolt'], battlefield: lands('Island', 2).concat(['Mountain']) }, p1: { library: lands('Island', 3) } });
    castAndResolve(g, 0, 'Snapcaster Mage', both({ chooseTargets: g2 => [{ obj: find(g2, 'Lightning Bolt', 0, 'graveyard') }] }));
    steps(g, 10, 11, both());
    g.turn.active = 0; g.turn.n += 2; g.turn.step = 'main'; g.turn.phase = 'main1'; g.turn.priority = 0;
    ok(!E.actions(g, 0).some(a => a.act === 'cast'), 'flashback still offered after the turn');
  });
  await T('Snapcaster Mage', 'a flashback spell that is countered is exiled too (702.34a)', () => {
    const g = game({ p0: { hand: ['Snapcaster Mage'], graveyard: ['Lightning Bolt'], battlefield: lands('Island', 2).concat(['Mountain']) }, p1: { hand: ['Counterspell'], battlefield: lands('Island', 2) } });
    castAndResolve(g, 0, 'Snapcaster Mage', both({ chooseTargets: g2 => [{ obj: find(g2, 'Lightning Bolt', 0, 'graveyard') }] }));
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, 'Lightning Bolt', 0, 'graveyard'), 0, 'flashback'), both({ chooseTargets: [{ player: 1 }] }));
    E.run(g, E.priority(g), both({}, { priority: once(g2 => g2.zones.stack.length === 1, g2 => ({ act: 'cast', id: find(g2, 'Counterspell', 1, 'hand') })), chooseTargets: [{ obj: r.id }] }));
    eq(g.players[1].life, 20); eq(g.zones.exile.map(id => g.obj[id].card), ['Lightning Bolt']); eq(names(g, 'graveyard', 0), []);
  });
  await T('Snapcaster Mage', 'a split card\'s flashback cost is the mana cost of the half being cast (709.3, ruling)', () => {
    const g = game({ p0: { hand: ['Snapcaster Mage'], graveyard: ['Fire // Ice'], battlefield: lands('Island', 4) }, p1: { battlefield: ['Grizzly Bears'], library: ['Island'] } });
    castAndResolve(g, 0, 'Snapcaster Mage', both({ chooseTargets: g2 => [{ obj: find(g2, 'Fire // Ice', 0, 'graveyard') }] }));
    const card = find(g, 'Fire // Ice', 0, 'graveyard');
    g.turn.priority = 0;
    eq(E.actions(g, 0).filter(a => a.act === 'cast' && a.id === card).map(a => [a.face, a.alt]), [[0, 'flashback'], [1, 'flashback']], 'either half');
    let cost; castId(g, 0, card, both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 1) }], pay: (g2, q) => { cost = q.cost; return E.planPayment(g2, 0, q.cost); } }), 1, 'flashback');
    eq(cost, ['1', 'U']); ok(g.obj[bf(g, 'Grizzly Bears', 1)].tapped);
  });
  await T('Snapcaster Mage', 'it has flash, and can only target an instant or sorcery card in its controller\'s graveyard', () => {
    const g = game({ p0: { hand: ['Snapcaster Mage'], graveyard: ['Grizzly Bears', 'Lightning Bolt'], battlefield: lands('Island', 2) }, p1: { graveyard: ['Counterspell'] }, active: 1 });
    g.turn.priority = 0;
    ok(E.actions(g, 0).some(a => a.act === 'cast' && a.id === find(g, 'Snapcaster Mage', 0, 'hand')), 'flash: castable on the opponent\'s turn');
    let options; castAndResolve(g, 0, 'Snapcaster Mage', both({ chooseTargets: (g2, q) => { options = q.options; return [q.options[0]]; } }));
    eq(options.map(r => g.obj[r.obj].card), ['Lightning Bolt']);
  });

  // ---------------- Delver of Secrets: a transforming double-faced card (712, 701.27) ----------------
  const upkeep = (g, d) => steps(g, 1, 1, d);
  await T('Delver of Secrets', 'reveals an instant from the top and transforms: a 3/2 flier whose mana value is still 1 (712.8, 712.6d)', () => {
    const g = game({ p0: { battlefield: ['Delver of Secrets // Insectile Aberration'], library: ['Lightning Bolt', 'Island'] } });
    upkeep(g, both());
    const d = bf(g, 'Delver of Secrets // Insectile Aberration', 0), c = E.chars(g, d);
    eq([c.name, c.power, c.toughness, c.manaValue], ['Insectile Aberration', 3, 2, 1]); ok(E.hasKeyword(c, 'flying'));
    eq(g.players[0].zones.library.map(id => g.obj[id].card), ['Lightning Bolt', 'Island'], 'the card stays on top');
  });
  await T('Delver of Secrets', 'a land on top, or not revealing, leaves it untransformed', () => {
    const g = game({ p0: { battlefield: ['Delver of Secrets // Insectile Aberration'], library: ['Island', 'Lightning Bolt'] } });
    upkeep(g, both());
    eq(E.chars(g, bf(g, 'Delver of Secrets // Insectile Aberration', 0)).name, 'Delver of Secrets');
    const g2 = game({ p0: { battlefield: ['Delver of Secrets // Insectile Aberration'], library: ['Lightning Bolt'] } });
    upkeep(g2, both({ yesNo: false }));
    eq(E.chars(g2, bf(g2, 'Delver of Secrets // Insectile Aberration', 0)).name, 'Delver of Secrets');
  });
  await T('Delver of Secrets', 'it is cast front face up and enters that way (712.8)', () => {
    const g = game({ p0: { hand: ['Delver of Secrets // Insectile Aberration'], battlefield: ['Island'] } });
    eq(E.actions(g, 0).filter(a => a.act === 'cast').map(a => a.face), [0]);
    castAndResolve(g, 0, 'Delver of Secrets // Insectile Aberration', both());
    eq(pt(g, bf(g, 'Delver of Secrets // Insectile Aberration', 0)), [1, 1]);
  });

  // ---------------- Ragavan, Nimble Pilferer: combat damage triggers, a cast permission, dash (702.109) ----------------
  const attackWith = name => ({ declareAttackers: (g, q) => [{ id: find(g, name, 0, 'battlefield'), defender: { player: 1 } }] });
  await T('Ragavan', 'combat damage to a player: a Treasure, their top card exiled, and it may be cast this turn', () => {
    const g = game({ p0: { battlefield: ['Ragavan, Nimble Pilferer', 'Mountain'] }, p1: { library: ['Lightning Bolt', 'Island'] } });
    steps(g, 4, 9, both(attackWith('Ragavan, Nimble Pilferer')));
    eq(g.players[1].life, 18);
    ok(bf(g, 'Treasure Token', 0) != null);
    const bolt = find(g, 'Lightning Bolt', 1, 'exile');
    g.turn.priority = 0;
    ok(E.actions(g, 0).some(a => a.act === 'cast' && a.id === bolt), 'the exiled card can be cast');
    castId(g, 0, bolt, both({ chooseTargets: [{ player: 1 }] }));
    eq(g.players[1].life, 15); eq(names(g, 'graveyard', 1), ['Lightning Bolt'], 'it goes to its owner\'s graveyard');
  });
  await T('Ragavan', 'the Treasure taps and is sacrificed for one mana of any color', () => {
    const g = game({ p0: { battlefield: ['Ragavan, Nimble Pilferer'] }, p1: { library: ['Island', 'Island'] } });
    steps(g, 4, 9, both(attackWith('Ragavan, Nimble Pilferer')));
    const t = bf(g, 'Treasure Token', 0), ab = E.chars(g, t).abilities.find(a => a.kind === 'activated');
    ok(ab.mana, 'a mana ability (605.1a)');
    E.run(g, E.activateManaAbility(g, 0, t, ab.idx), both({ chooseColor: 'U' }));
    eq(g.players[0].pool.U, 1); ok(!g.obj[t]);
  });
  await T('Ragavan', 'an exiled land can\'t be played, and the permission ends with the turn', () => {
    const g = game({ p0: { battlefield: ['Ragavan, Nimble Pilferer'] }, p1: { library: ['Island', 'Island'] } });
    steps(g, 4, 9, both(attackWith('Ragavan, Nimble Pilferer')));
    const land = find(g, 'Island', 1, 'exile'); g.turn.priority = 0;
    ok(!E.actions(g, 0).some(a => a.id === land), 'the exiled land can be played');
    steps(g, 10, 11, both());
    eq(g.permissions.length, 0);
  });
  await T('Ragavan', 'dash: cast for {1}{R}, it has haste and returns to its owner\'s hand at the next end step', () => {
    const g = game({ p0: { hand: ['Ragavan, Nimble Pilferer'], battlefield: lands('Mountain', 2) }, p1: { library: ['Island', 'Island'] } });
    const card = find(g, 'Ragavan, Nimble Pilferer', 0, 'hand');
    eq(E.actions(g, 0).filter(a => a.act === 'cast' && a.id === card).map(a => a.alt), [null, 'dash']);
    let cost; castAndResolve(g, 0, 'Ragavan, Nimble Pilferer', both({ pay: (g2, q) => { cost = q.cost; return E.planPayment(g2, 0, q.cost); } }), 0, 'dash');
    eq(cost, ['1', 'R']);
    const rag = bf(g, 'Ragavan, Nimble Pilferer', 0);
    ok(E.hasKeyword(E.chars(g, rag), 'haste')); ok(E.canAttack(g, g.obj[rag]));
    eq(E.chars(g, rag).manaValue, 1, 'its mana value is still 1');
    steps(g, 4, 11, both(attackWith('Ragavan, Nimble Pilferer')));
    eq(g.players[1].life, 18); eq(names(g, 'hand', 0), ['Ragavan, Nimble Pilferer']);
  });
  await T('Ragavan', 'cast normally it has no haste and stays', () => {
    const g = game({ p0: { hand: ['Ragavan, Nimble Pilferer'], battlefield: ['Mountain'] } });
    castAndResolve(g, 0, 'Ragavan, Nimble Pilferer', both());
    const rag = bf(g, 'Ragavan, Nimble Pilferer', 0);
    ok(!E.hasKeyword(E.chars(g, rag), 'haste')); steps(g, 10, 11, both()); ok(g.obj[rag], 'it left');
  });

  // ---------------- Orcish Bowmasters: two trigger conditions, amass (701.47) ----------------
  await T('Orcish Bowmasters', 'enters: 1 damage to any target, then amass Orcs 1 makes a 0/0 Orc Army with a +1/+1 counter', () => {
    const g = game({ p0: { hand: ['Orcish Bowmasters'], battlefield: lands('Swamp', 2) } });
    castAndResolve(g, 0, 'Orcish Bowmasters', both({ chooseTargets: [{ player: 1 }] }));
    eq(g.players[1].life, 19);
    const army = bf(g, 'Orc Army Token', 0), c = E.chars(g, army);
    eq([c.subtypes, c.colors, c.power, c.toughness], [['Orc', 'Army'], ['B'], 1, 1]);
  });
  await T('Orcish Bowmasters', 'not the first card an opponent draws in their draw step, but each other card they draw', () => {
    const g = game({ p0: { battlefield: ['Orcish Bowmasters'] }, p1: { hand: ['Brainstorm'], battlefield: ['Island'], library: lands('Island', 6) }, active: 1 });
    steps(g, 2, 2, both({ chooseTargets: [{ player: 1 }] }));
    eq(g.players[1].life, 20, 'the first draw in the draw step triggered it');
    castAndResolve(g, 1, 'Brainstorm', both({ chooseTargets: [{ player: 1 }] }, { chooseCards: (g2, q) => q.from.slice(0, 2) }));
    eq(g.players[1].life, 17, 'three draws, three triggers');
    eq(counters(g, bf(g, 'Orc Army Token', 0), '+1/+1'), 3, 'one Army gets every counter');
  });
  await T('Orcish Bowmasters', 'an opponent\'s first draw outside their draw step triggers it', () => {
    const g = game({ p0: { battlefield: ['Orcish Bowmasters'] }, p1: { library: lands('Island', 2) } });
    E.run(g, E.draw(g, 1, 1), both()); E.run(g, E.priority(g), both({ chooseTargets: [{ player: 1 }] }));
    eq(g.players[1].life, 19);
  });
  await T('Orcish Bowmasters', 'amass with an Army already there: the counter goes on it, no new token', () => {
    const g = game({ p0: { hand: ['Orcish Bowmasters', 'Orcish Bowmasters'], battlefield: lands('Swamp', 4) } });
    const [a, b] = g.players[0].zones.hand.slice();
    castId(g, 0, a, both({ chooseTargets: [{ player: 1 }] })); castId(g, 0, b, both({ chooseTargets: [{ player: 1 }] }));
    eq(g.zones.battlefield.filter(id => g.obj[id].token).length, 1); eq(pt(g, bf(g, 'Orc Army Token', 0)), [2, 2]);
  });
  await T('Orcish Bowmasters', 'it has flash', () => {
    const g = game({ p0: { hand: ['Orcish Bowmasters'], battlefield: lands('Swamp', 2) }, active: 1 });
    g.turn.priority = 0; ok(E.actions(g, 0).some(a => a.act === 'cast'));
  });

  // ---------------- Fable of the Mirror-Breaker: a Saga (715) that becomes a creature, and copy tokens (707.2) ----------------
  await T('Fable of the Mirror-Breaker', 'chapter I as it enters: a 2/2 red Goblin Shaman token that makes a Treasure when it attacks', () => {
    const g = game({ p0: { hand: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki'], battlefield: lands('Mountain', 3) } });
    castAndResolve(g, 0, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', both());
    const fable = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0);
    eq(counters(g, fable, 'lore'), 1);
    const gob = bf(g, 'Goblin Shaman Token', 0), c = E.chars(g, gob);
    eq([c.types, c.subtypes, c.colors, c.power, c.toughness], [['creature'], ['Goblin', 'Shaman'], ['R'], 2, 2]);
    g.turn.n += 2; g.players.forEach(p => { p.lastTurnStart = g.turn.n; });
    steps(g, 4, 9, both(attackWith('Goblin Shaman Token')));
    ok(bf(g, 'Treasure Token', 0) != null); eq(g.players[1].life, 18);
  });
  await T('Fable of the Mirror-Breaker', 'chapter II after the draw step: discard up to two, draw that many (703.4f)', () => {
    const g = game({ p0: { battlefield: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki'], hand: ['Island', 'Island', 'Lightning Bolt'], library: ['Mountain', 'Mountain', 'Mountain'] } });
    steps(g, 3, 3, both({ chooseCards: (g2, q) => q.from.filter(id => g2.obj[id].card === 'Island') }));
    eq(counters(g, bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0), 'lore'), 2);
    eq(names(g, 'graveyard', 0), ['Island', 'Island']); eq(names(g, 'hand', 0).sort(), ['Lightning Bolt', 'Mountain', 'Mountain']);
  });
  await T('Fable of the Mirror-Breaker', 'chapter III: exiled and returned transformed, a new object that can\'t tap yet (712.11, 400.7)', () => {
    const g = game({ p0: { battlefield: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki'] } });
    const fable = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0); g.obj[fable].counters.lore = 2;
    steps(g, 3, 3, both());
    const kiki = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0), c = E.chars(g, kiki);
    ok(kiki !== fable, 'the same object');
    eq([c.name, c.types, c.power, c.toughness, c.manaValue], ['Reflection of Kiki-Jiki', ['enchantment', 'creature'], 2, 2, 3]);
    eq(counters(g, kiki, 'lore'), 0, 'counters stayed');
    ok(!E.actions(g, 0).some(a => a.act === 'activate' && a.id === kiki), 'summoning sick, {T} offered');
  });
  await T('Fable of the Mirror-Breaker', 'a Saga with as many lore counters as its last chapter is sacrificed once that chapter has left the stack (704.5s)', () => {
    const g = game({ p0: { battlefield: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki'], hand: ['Island'] } });
    const fable = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0);
    // a chapter ability on the stack holds it there: no sacrifice yet
    E.run(g, E.putCounters(g, fable, 'lore', 2, 0, false, { notEffect: true }), both());
    E.run(g, E.flushTriggers(g), both()); E.run(g, E.stateBasedActions(g), both());
    ok(g.obj[fable], 'sacrificed with chapter III still on the stack');
  });
  await T('Reflection of Kiki-Jiki', '{1},{T}: a hasty token copy of another nonlegendary creature you control, sacrificed at the next end step', () => {
    const g = game({ p0: { battlefield: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Grizzly Bears', 'Isamaru, Hound of Konda', 'Mountain'] }, p1: { library: ['Island'] } });
    const k = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0); g.obj[k].face = 1;
    const ab = E.chars(g, k).abilities.find(a => a.kind === 'activated');
    let options;
    const r = E.run(g, E.activate(g, 0, k, ab.idx), both({ chooseTargets: (g2, q) => { options = q.options; return [{ obj: bf(g2, 'Grizzly Bears', 0) }]; } }));
    ok(r.ok, r.why);
    eq(options.map(x => g.obj[x.obj].card), ['Grizzly Bears'], 'only another nonlegendary creature you control');
    E.run(g, E.priority(g), both());
    const tok = g.zones.battlefield.find(id => g.obj[id].token), c = E.chars(g, tok);
    eq([c.name, c.power, c.toughness], ['Grizzly Bears', 2, 2]); ok(E.hasKeyword(c, 'haste')); ok(E.canAttack(g, g.obj[tok]));
    steps(g, 10, 10, both());
    ok(!g.obj[tok], 'the token is still there after the end step');
  });
  await T('Reflection of Kiki-Jiki', 'with Doubling Season it makes two copies, and both are sacrificed (ruling)', () => {
    const g = game({ p0: { battlefield: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Grizzly Bears', 'Doubling Season', 'Mountain'] } });
    const k = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0); g.obj[k].face = 1;
    E.run(g, E.activate(g, 0, k, E.chars(g, k).abilities.find(a => a.kind === 'activated').idx), both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    E.run(g, E.priority(g), both());
    eq(g.zones.battlefield.filter(id => g.obj[id].token).length, 2);
    steps(g, 10, 10, both());
    eq(g.zones.battlefield.filter(id => g.obj[id].token).length, 0);
  });
  await T('Reflection of Kiki-Jiki', 'a copy of a token copies the original token as it was made (707.2)', () => {
    const g = game({ p0: { battlefield: ['Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Mountain'] } });
    const fable = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0);
    const gob = E.def(g, g.obj[fable]).faces[0].abilities.find(a => a.trigger && a.trigger.on === 'chapter').effect[0].token;
    E.run(g, E.createTokens(g, 0, gob, 1), both());
    g.obj[fable].face = 1;
    const k = fable, tokId = bf(g, 'Goblin Shaman Token', 0);
    E.run(g, E.activate(g, 0, k, E.chars(g, k).abilities.find(a => a.kind === 'activated').idx), both({ chooseTargets: () => [{ obj: tokId }] }));
    E.run(g, E.priority(g), both());
    const copies = g.zones.battlefield.filter(id => g.obj[id].token && id !== tokId), c = E.chars(g, copies[0]);
    eq([c.name, c.subtypes, c.power], ['Goblin Shaman Token', ['Goblin', 'Shaman'], 2]);
    ok(c.abilities.some(a => a.kind === 'triggered' && a.trigger.on === 'attacks'), 'the Treasure ability was copied');
  });

  // ---------------- Solitude: evoke (702.74), an "up to one" target, lifelink ----------------
  await T('Solitude', 'cast for its mana cost: exiles another creature, whose controller gains life equal to its power', () => {
    const g = game({ p0: { hand: ['Solitude'], battlefield: lands('Plains', 5) }, p1: { battlefield: ['Serra Angel'] } });
    castAndResolve(g, 0, 'Solitude', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] }));
    eq(g.zones.exile.map(id => g.obj[id].card), ['Serra Angel']); eq(g.players[1].life, 24);
    const s = E.chars(g, bf(g, 'Solitude', 0)); ok(E.hasKeyword(s, 'lifelink')); eq([s.power, s.toughness], [3, 2]);
  });
  await T('Solitude', 'evoke: exile a white card from hand instead of paying mana; it enters, exiles, and is sacrificed', () => {
    const g = game({ p0: { hand: ['Solitude', 'Swords to Plowshares', 'Lightning Bolt'] }, p1: { battlefield: ['Grizzly Bears'] } });
    const sol = find(g, 'Solitude', 0, 'hand');
    eq(E.actions(g, 0).filter(a => a.act === 'cast' && a.id === sol).map(a => a.alt), [null, 'evoke'], 'its mana cost or evoke');
    let pool; castAndResolve(g, 0, 'Solitude', both({ chooseCards: (g2, q) => { pool = q.from.map(id => g2.obj[id].card); return [q.from[0]]; }, chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 1) }] }), 0, 'evoke');
    eq(pool, ['Swords to Plowshares'], 'only a white card can pay');
    eq(names(g, 'graveyard', 0), ['Solitude']);
    eq(g.zones.exile.map(id => g.obj[id].card).sort(), ['Grizzly Bears', 'Swords to Plowshares']);
    eq(g.players[1].life, 22);
  });
  await T('Solitude', 'evoke isn\'t offered without another white card in hand; its mana value is 5 when evoked (ruling)', () => {
    const g = game({ p0: { hand: ['Solitude', 'Lightning Bolt'] } });
    ok(!E.actions(g, 0).some(a => a.act === 'cast' && a.alt === 'evoke'), 'offered without a white card to exile');
    eq(E.run(g, E.cast(g, 0, find(g, 'Solitude', 0, 'hand'), 0, 'evoke'), both()).ok, false);
    const g2 = game({ p0: { hand: ['Solitude', 'Solitude'] } });
    g2.turn.priority = 0;
    const r = E.run(g2, E.cast(g2, 0, g2.players[0].zones.hand[0], 0, 'evoke'), both());
    ok(r.ok, r.why); eq(E.chars(g2, r.id).manaValue, 5);
  });
  await T('Solitude', 'evoked, the controller can let the exile ability resolve before the sacrifice (ruling)', () => {
    const g = game({ p0: { hand: ['Solitude', 'Swords to Plowshares'] }, p1: { battlefield: ['Grizzly Bears'] } });
    const asked = [];
    castAndResolve(g, 0, 'Solitude', recorder(both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 1) }], orderTriggers: (g2, q) => { const i = q.names.findIndex(n => /evoke/.test(n)); return i === 0 ? [0, 1] : [1, 0]; } }), asked), 0, 'evoke');
    ok(asked.some(q => q.type === 'orderTriggers' && q.count === 2), 'the two enter triggers were ordered by their controller');
    eq(g.zones.exile.map(id => g.obj[id].card).sort(), ['Grizzly Bears', 'Swords to Plowshares']);
  });
  await T('Solitude', '"up to one other target creature": it can target nothing, and not itself', () => {
    const g = game({ p0: { hand: ['Solitude'], battlefield: lands('Plains', 5) } });
    let q0; castAndResolve(g, 0, 'Solitude', both({ chooseTargets: (g2, q) => { q0 = q; return []; } }));
    eq(q0.min, 0); eq(q0.options.length, 0); ok(bf(g, 'Solitude', 0) != null);
  });

  // ---------------- Murktide Regent: delve (702.66) and counters for what it exiled ----------------
  const delvePay = pick => (g, q) => { const ids = pick(g, q), left = q.cost.slice(); let n = ids.length; const rest = []; for (const s of left) { if (/^\d+$/.test(s) && n) { const k = Math.min(n, +s); n -= k; if (+s - k) rest.push(String(+s - k)); } else rest.push(s); } return Object.assign(E.planPayment(g, q.who, rest), { delve: ids }); };
  await T('Murktide Regent', 'delve pays generic mana with graveyard cards; it enters with a counter for each instant and sorcery exiled', () => {
    const g = game({ p0: { hand: ['Murktide Regent'], battlefield: lands('Island', 3), graveyard: ['Lightning Bolt', 'Counterspell', 'Island', 'Grizzly Bears', 'Brainstorm'] } });
    castAndResolve(g, 0, 'Murktide Regent', both({ pay: delvePay(g2 => g2.players[0].zones.graveyard.slice(0, 4)) }));
    const m = bf(g, 'Murktide Regent', 0);
    eq(counters(g, m, '+1/+1'), 2, 'Lightning Bolt and Counterspell'); eq(pt(g, m), [5, 5]);
    eq(names(g, 'graveyard', 0), ['Brainstorm']); eq(g.zones.exile.length, 4);
    ok(E.hasKeyword(E.chars(g, m), 'flying'));
    eq(E.chars(g, m).manaValue, 7, 'delve doesn\'t change its mana value');
  });
  await T('Murktide Regent', 'whenever an instant or sorcery card leaves your graveyard it gets a counter; other cards don\'t count', () => {
    const g = game({ p0: { hand: ['Treasure Cruise'], battlefield: ['Murktide Regent'].concat(lands('Island', 8)), graveyard: ['Lightning Bolt', 'Island'], library: lands('Island', 3) } });
    const m = bf(g, 'Murktide Regent', 0);
    castAndResolve(g, 0, 'Treasure Cruise', both({ pay: delvePay(g2 => g2.players[0].zones.graveyard.slice(0, 2)) }));
    eq(counters(g, m, '+1/+1'), 1);
  });
  await T('Murktide Regent', 'delve can\'t pay coloured mana or more than the generic part', () => {
    const g = game({ p0: { hand: ['Murktide Regent'], battlefield: lands('Island', 1), graveyard: lands('Island', 7) } });
    g.turn.priority = 0;
    const r = E.run(g, E.cast(g, 0, find(g, 'Murktide Regent', 0, 'hand')), both({ pay: (g2, q) => ({ delve: g2.players[0].zones.graveyard.slice(0, 6), activate: [], spend: {} }) }));
    eq(r.ok, false); eq(names(g, 'hand', 0), ['Murktide Regent'], 'the cast was undone');
  });
  await T('Murktide Regent', 'with 7 cards to delve and {U}{U} it can be cast', () => {
    const g = game({ p0: { hand: ['Murktide Regent'], battlefield: lands('Island', 2), graveyard: lands('Island', 5) } });
    ok(E.actions(g, 0).some(a => a.act === 'cast'), 'it isn\'t offered');
    castAndResolve(g, 0, 'Murktide Regent', both({ pay: delvePay(g2 => g2.players[0].zones.graveyard.slice()) }));
    eq(pt(g, bf(g, 'Murktide Regent', 0)), [3, 3]);
  });

  // ---------------- Teferi's Protection: life can't change, protection from everything, phasing (702.26, 702.16j) ----------------
  await T('Teferi\'s Protection', 'your permanents phase out, you can\'t be targeted, your life can\'t change, and the card is exiled', () => {
    const g = game({ p0: { hand: ['Teferi\'s Protection'], battlefield: lands('Plains', 3).concat(['Grizzly Bears']) }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    castAndResolve(g, 0, 'Teferi\'s Protection', both());
    eq(E.permanents(g).filter(o => o.controller === 0).length, 0, 'phased out');
    eq(g.zones.exile.map(id => g.obj[id].card), ['Teferi\'s Protection']);
    g.turn.priority = 1;
    let opts; E.run(g, E.cast(g, 1, find(g, 'Lightning Bolt', 1, 'hand')), both({}, { chooseTargets: (g2, q) => { opts = q.options; return [q.options[0]]; } }));
    ok(!opts.some(r => r.player === 0), 'the protected player could be targeted');
    ok(!opts.some(r => r.obj != null && g.obj[r.obj].controller === 0), 'a phased-out permanent could be targeted');
    E.loseLife(g, 0, 5); eq(g.players[0].life, 20, 'life was lost');
    E.gainLife(g, 0, 5); eq(g.players[0].life, 20, 'life was gained');
  });
  await T('Teferi\'s Protection', 'combat damage to you is prevented; at your next turn the effects end and your permanents phase in before untapping', () => {
    const g = game({ p0: { hand: ['Teferi\'s Protection'], battlefield: lands('Plains', 3).concat(['Grizzly Bears']), library: lands('Plains', 3) }, p1: { battlefield: ['Serra Angel'], library: lands('Island', 3) } });
    castAndResolve(g, 0, 'Teferi\'s Protection', both());
    E.run(g, E.playTurn(g), both({}, { declareAttackers: g2 => [{ id: bf(g2, 'Serra Angel', 1), defender: { player: 0 } }] }));
    eq(g.players[0].life, 20, 'the combat damage wasn\'t prevented');
    ok(E.events(g, 'prevented', null, true).length >= 1);
    eq(g.turn.active, 1);
    E.run(g, E.playTurn(g), both());
    eq(g.turn.active, 0);
    eq(E.permanents(g).filter(o => o.controller === 0).length, 4, 'phased in');
    ok(!E.permanents(g).some(o => o.controller === 0 && o.tapped), 'they untapped');
    ok(!g.effects.some(e => e.player === 0), 'the player effects ended');
  });
  await T('Teferi\'s Protection', 'an Aura on a permanent that phases out phases out and back in with it, still attached (702.26g)', () => {
    const g = game({ p0: { hand: ['Teferi\'s Protection', 'Rancor'], battlefield: lands('Plains', 3).concat(['Forest', 'Grizzly Bears']), library: lands('Plains', 3) }, p1: { library: lands('Island', 3) } });
    castAndResolve(g, 0, 'Rancor', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    castAndResolve(g, 0, 'Teferi\'s Protection', both());
    const rancor = find(g, 'Rancor', 0, 'battlefield');
    ok(g.obj[rancor].phasedOut && g.obj[rancor].phasedIndirect != null, 'phased out indirectly');
    g.turn.n++; g.turn.active = 1; E.run(g, E.playTurn(g), both());
    eq(g.obj[rancor].attachedTo, { obj: bf(g, 'Grizzly Bears', 0) }); eq(pt(g, bf(g, 'Grizzly Bears', 0)), [4, 2]);
  });

  // ---------------- Thassa's Oracle: devotion (700.5) and winning the game (104.2b) ----------------
  await T('Thassa\'s Oracle', 'with devotion to blue at least the cards left in the library, its controller wins', () => {
    const g = game({ p0: { hand: ['Thassa\'s Oracle'], battlefield: lands('Island', 2), library: ['Island', 'Island'] } });
    castAndResolve(g, 0, 'Thassa\'s Oracle', both());
    ok(g.over && g.players[1].lost && !g.players[0].lost, 'the game wasn\'t won');
  });
  await T('Thassa\'s Oracle', 'otherwise: look at the top X, one may go on top and the rest go to the bottom in a random order', () => {
    const g = game({ p0: { hand: ['Thassa\'s Oracle'], battlefield: lands('Island', 2), library: ['Lightning Bolt', 'Counterspell', 'Plains', 'Forest'] } });
    castAndResolve(g, 0, 'Thassa\'s Oracle', both({ chooseCards: (g2, q) => q.from.filter(id => g2.obj[id].card === 'Counterspell') }));
    ok(!g.over);
    const lib = g.players[0].zones.library.map(id => g.obj[id].card);
    eq(lib.slice(0, 3), ['Counterspell', 'Plains', 'Forest']); eq(lib[3], 'Lightning Bolt');
  });
  await T('Thassa\'s Oracle', 'devotion counts only colored symbols in mana costs of your permanents (700.5)', () => {
    const g = game({ p0: { battlefield: ['Thassa\'s Oracle', 'Murktide Regent', 'Snapcaster Mage', 'Island'] }, p1: { battlefield: ['Phantasmal Image'] } });
    eq(E.quantity(g, { controller: 0 }, { devotion: ['U'] }), 5);
  });
  await T('Thassa\'s Oracle', 'with an empty library and devotion 0 its controller still wins (ruling)', () => {
    const g = game({ p0: { battlefield: ['Thassa\'s Oracle'] } });
    const o = bf(g, 'Thassa\'s Oracle', 0);
    E.run(g, E.move(g, o, 'graveyard', {}), both());
    const ab = E.def(g, g.obj[find(g, 'Thassa\'s Oracle', 0, 'graveyard')]).faces[0].abilities.find(a => a.kind === 'triggered');
    E.run(g, E.doEffect(g, { src: o, controller: 0, bound: {}, targets: {}, startSeq: g.seq }, ab.effect), both());
    ok(g.players[1].lost);
  });

  // ---------------- Rancor: an Aura (303.4) that returns to hand ----------------
  await T('Rancor', 'targets a creature as it is cast and enters attached: +2/+0 and trample (608.3c)', () => {
    const g = game({ p0: { hand: ['Rancor'], battlefield: ['Forest', 'Grizzly Bears'] } });
    castAndResolve(g, 0, 'Rancor', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    const b = bf(g, 'Grizzly Bears', 0); eq(pt(g, b), [4, 2]); ok(E.hasKeyword(E.chars(g, b), 'trample'));
    eq(g.obj[find(g, 'Rancor', 0, 'battlefield')].attachedTo, { obj: b });
  });
  await T('Rancor', 'put into a graveyard from the battlefield, it returns to its owner\'s hand', () => {
    const g = game({ p0: { hand: ['Rancor'], battlefield: ['Forest', 'Grizzly Bears'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    castAndResolve(g, 0, 'Rancor', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    g.turn.active = 1;
    castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    eq(names(g, 'graveyard', 0), ['Grizzly Bears']); eq(names(g, 'hand', 0), ['Rancor']);
  });
  await T('Rancor', 'if its target is gone it doesn\'t resolve and goes to the graveyard, and doesn\'t return (608.2b)', () => {
    const g = game({ p0: { hand: ['Rancor'], battlefield: ['Forest', 'Grizzly Bears'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Mountain'] } });
    g.turn.priority = 0;
    E.run(g, E.cast(g, 0, find(g, 'Rancor', 0, 'hand')), both({ chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    E.run(g, E.priority(g), both({}, { priority: once(g2 => g2.zones.stack.length === 1, g2 => ({ act: 'cast', id: find(g2, 'Lightning Bolt', 1, 'hand') })), chooseTargets: g2 => [{ obj: bf(g2, 'Grizzly Bears', 0) }] }));
    eq(names(g, 'graveyard', 0).sort(), ['Grizzly Bears', 'Rancor']);
  });
  await T('Rancor', 'it can\'t be cast with no creature to target', () => {
    const g = game({ p0: { hand: ['Rancor'], battlefield: ['Forest'] } });
    ok(!E.actions(g, 0).some(a => a.act === 'cast') || !E.run(g, E.cast(g, 0, find(g, 'Rancor', 0, 'hand')), both()).ok);
    eq(names(g, 'hand', 0), ['Rancor']);
  });
  await T('Rancor', 'an Aura that is no longer attached to a legal object goes to the graveyard (704.5m), and returns', () => {
    const g = game({ p0: { hand: ['Rancor'], battlefield: ['Forest', 'Llanowar Elves'] }, p1: { battlefield: ['Oko, Thief of Crowns'] } });
    castAndResolve(g, 0, 'Rancor', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Llanowar Elves', 0) }] }));
    eq(pt(g, bf(g, 'Llanowar Elves', 0)), [3, 1]);
    // the creature leaves the battlefield, so Rancor is attached to nothing
    E.run(g, E.move(g, bf(g, 'Llanowar Elves', 0), 'hand', {}), both()); E.run(g, E.priority(g), both());
    eq(names(g, 'hand', 0).sort(), ['Llanowar Elves', 'Rancor']);
  });

  // ---------------- Palace Jailer: the monarch (726) and "until" (610.3) ----------------
  await T('Palace Jailer', 'you become the monarch and an opponent\'s creature is exiled', () => {
    const g = game({ p0: { hand: ['Palace Jailer'], battlefield: lands('Plains', 4) }, p1: { battlefield: ['Serra Angel'] } });
    castAndResolve(g, 0, 'Palace Jailer', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] }));
    eq(g.monarch, 0); eq(g.zones.exile.map(id => g.obj[id].card), ['Serra Angel']);
  });
  await T('Palace Jailer', 'the monarch draws at the beginning of their end step', () => {
    const g = game({ p0: { hand: ['Palace Jailer'], battlefield: lands('Plains', 4), library: ['Island'] }, p1: { battlefield: ['Serra Angel'] } });
    castAndResolve(g, 0, 'Palace Jailer', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] }));
    steps(g, 10, 10, both()); eq(names(g, 'hand', 0), ['Island']);
  });
  await T('Palace Jailer', 'an opponent\'s creature deals combat damage to the monarch: they become the monarch and the creature returns (610.3c)', () => {
    const g = game({ p0: { hand: ['Palace Jailer'], battlefield: lands('Plains', 4) }, p1: { battlefield: ['Serra Angel', 'Grizzly Bears'] } });
    castAndResolve(g, 0, 'Palace Jailer', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] }));
    g.turn.active = 1; g.turn.n++; g.players[1].lastTurnStart = g.turn.n;
    steps(g, 4, 9, both({ declareBlockers: [] }, { declareAttackers: g2 => [{ id: bf(g2, 'Grizzly Bears', 1), defender: { player: 0 } }] }));
    eq(g.monarch, 1);
    const angel = bf(g, 'Serra Angel', 1); eq(g.obj[angel].controller, 1, 'it returns under its owner\'s control');
  });
  await T('Palace Jailer', 'the Jailer leaving doesn\'t return the creature; a token exiled this way is gone for good (ruling)', () => {
    const g = game({ p0: { hand: ['Palace Jailer'], battlefield: lands('Plains', 4).concat(['Mountain']) , library: ['Island'] }, p1: { hand: ['Lightning Bolt'], battlefield: ['Serra Angel', 'Mountain'] } });
    castAndResolve(g, 0, 'Palace Jailer', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] }));
    g.turn.active = 1; castAndResolve(g, 1, 'Lightning Bolt', both({}, { chooseTargets: g2 => [{ obj: bf(g2, 'Palace Jailer', 0) }] }));
    eq(names(g, 'graveyard', 0), ['Palace Jailer']); eq(g.zones.exile.map(id => g.obj[id].card), ['Serra Angel']);
  });
  await T('Palace Jailer', 'if an opponent becomes the monarch before the exile ability resolves, nothing is exiled (610.3b)', () => {
    const g = game({ p0: { hand: ['Palace Jailer'], battlefield: lands('Plains', 4) }, p1: { battlefield: ['Serra Angel'] } });
    // with both enter abilities on the stack, the opponent becomes the monarch (as if by an instant) before either resolves
    castAndResolve(g, 0, 'Palace Jailer', both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }],
      priority: once(g2 => g2.zones.stack.length === 2, g2 => { E.run(g2, E.becomeMonarch(g2, 1), both()); return { act: 'pass' }; }) }));
    ok(bf(g, 'Serra Angel', 1) != null, 'the creature was exiled anyway');
  });

  // ---------------- What the board shows: always the values now, after every effect (613) ----------------
  await T('board view', 'a "*" power and toughness shows its number: Tarmogoyf on the battlefield and in hand (604.3)', () => {
    const g = game({ p0: { battlefield: ['Tarmogoyf'], hand: ['Tarmogoyf'], graveyard: ['Lightning Bolt', 'Grizzly Bears'] } });
    const v = E.view(g, bf(g, 'Tarmogoyf', 0)), h = E.view(g, find(g, 'Tarmogoyf', 0, 'hand'));
    eq([v.power, v.toughness, v.ptText, v.printed.power], [2, 3, '2/3', '*']); ok(v.changed.pt, 'a worked-out "*" is marked');
    eq(h.ptText, '2/3');
  });
  await T('board view', '"in addition to its other types": Opalescence makes an enchantment show as Enchantment Creature 2/2', () => {
    const g = game({ p0: { battlefield: ['Opalescence', 'Rest in Peace'] } });
    const v = E.view(g, bf(g, 'Rest in Peace', 0));
    eq([v.typeLine, v.ptText, v.changed.types], ['Enchantment Creature', '2/2', true]);
    eq(E.view(g, bf(g, 'Opalescence', 0)).typeLine, 'Enchantment', 'Opalescence itself is not changed');
  });
  await T('board view', 'Oko\'s +1: the board shows a green Elk Creature 3/3 with no abilities, not the printed card', () => {
    const g = game({ p0: { battlefield: ['Oko, Thief of Crowns'] }, p1: { battlefield: ['Serra Angel'] } });
    const oko = bf(g, 'Oko, Thief of Crowns', 0);
    E.run(g, E.activate(g, 0, oko, E.chars(g, oko).abilities.find(a => a.cost && a.cost.loyalty === 1).idx), both({ chooseTargets: g2 => [{ obj: bf(g2, 'Serra Angel', 1) }] })); E.run(g, E.priority(g), both());
    const v = E.view(g, bf(g, 'Serra Angel', 1));
    eq([v.name, v.typeLine, v.colors, v.ptText, v.keywords], ['Serra Angel', 'Creature — Elk', ['G'], '3/3', []]);
    eq([v.changed.types, v.changed.colors, v.changed.pt], [true, true, true]);
    eq(E.view(g, oko).loyalty, 5, 'Oko shows its loyalty counters');
  });
  await T('board view', 'a copy shows what it copies: Phantasmal Image as Grizzly Bears, a Bear Illusion 2/2', () => {
    const g = game({ p0: { hand: ['Phantasmal Image'], battlefield: lands('Island', 2) }, p1: { battlefield: ['Grizzly Bears'] } });
    castAndResolve(g, 0, 'Phantasmal Image', both({ chooseCards: g2 => [bf(g2, 'Grizzly Bears', 1)] }));
    const v = E.view(g, g.zones.battlefield.find(id => g.obj[id].card === 'Phantasmal Image'));
    eq([v.name, v.typeLine, v.ptText, v.copy, v.changed.name], ['Grizzly Bears', 'Creature — Bear Illusion', '2/2', true, true]);
  });
  await T('board view', 'counters, Auras and the face that is up all show: Murktide, Rancor, Insectile Aberration, Reflection of Kiki-Jiki', () => {
    const g = game({ p0: { battlefield: ['Murktide Regent', 'Delver of Secrets // Insectile Aberration', 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 'Forest'], hand: ['Rancor'] } });
    const m = bf(g, 'Murktide Regent', 0); g.obj[m].counters['+1/+1'] = 2;
    castAndResolve(g, 0, 'Rancor', both({ chooseTargets: () => [{ obj: m }] }));
    const mv = E.view(g, m); eq([mv.ptText, mv.counters['+1/+1']], ['7/5', 2]); ok(mv.keywords.includes('trample') && mv.keywords.includes('flying'));
    const d = bf(g, 'Delver of Secrets // Insectile Aberration', 0); g.obj[d].face = 1;
    const dv = E.view(g, d); eq([dv.name, dv.typeLine, dv.ptText, dv.manaValue, dv.printed.name], ['Insectile Aberration', 'Creature — Human Insect', '3/2', 1, 'Insectile Aberration']);
    const k = bf(g, 'Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', 0); g.obj[k].face = 1;
    eq(E.view(g, k).typeLine, 'Enchantment Creature — Goblin Shaman');
  });
  await T('board view', '"becomes an artifact creature" keeps its other types and subtypes (205.1b); an Orc Army that amasses Zombies shows both (701.47a)', () => {
    const g = game({ p0: { battlefield: ['Grizzly Bears'] } });
    const b = bf(g, 'Grizzly Bears', 0);
    E.run(g, E.doEffect(g, { src: b, controller: 0, bound: {}, targets: {}, startSeq: g.seq }, [{ t: 'continuous', what: 'self', layers: [{ layer: '4', op: { addTypes: ['artifact', 'creature'] } }, { layer: '7b', op: { pt: [4, 5] } }], duration: 'eot' }]), both());
    eq([E.view(g, b).typeLine, E.view(g, b).ptText], ['Artifact Creature — Bear', '4/5']);
    const g2 = game({ p0: { hand: ['Orcish Bowmasters'], battlefield: lands('Swamp', 2) } });
    castAndResolve(g2, 0, 'Orcish Bowmasters', both({ chooseTargets: [{ player: 1 }] }));
    const army = bf(g2, 'Orc Army Token', 0);
    E.run(g2, E.doEffect(g2, { src: army, controller: 0, bound: {}, targets: {}, startSeq: g2.seq }, [{ t: 'amass', subtype: 'Zombie', n: 1 }]), both());
    eq([E.view(g2, army).typeLine, E.view(g2, army).ptText], ['Creature — Orc Army Zombie', '2/2']);
  });
  await T('board view', 'until-end-of-turn changes go back at cleanup, and the board shows the printed values again (514.2)', () => {
    const g = game({ p0: { battlefield: ['Grizzly Bears'] } });
    const b = bf(g, 'Grizzly Bears', 0);
    E.run(g, E.doEffect(g, { src: b, controller: 0, bound: {}, targets: {}, startSeq: g.seq }, [{ t: 'continuous', what: 'self', layers: [{ layer: '7b', op: { pt: [4, 5] } }], duration: 'eot' }]), both());
    eq(E.view(g, b).ptText, '4/5');
    steps(g, 11, 11, both());
    const v = E.view(g, b); eq([v.ptText, v.changed.pt], ['2/2', false]);
  });
};
