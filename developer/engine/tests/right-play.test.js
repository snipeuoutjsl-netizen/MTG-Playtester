// Cards that were read or played wrongly once (the audit of 2026-12-24), each for a cause shared by many cards. Real cards only.
const { E, game, find, names, player, castAndResolve, steps, T, eq, ok } = require('./harness');

const both = (a = {}, b = {}) => ({ 0: player(a), 1: player(b), 2: player(b) });
const mine = (g, p, name) => E.permanents(g).filter(o => o.controller === p && (o.card === name || (o.token && o.token.name === name)));
const bf = (g, p, name) => mine(g, p, name)[0].id;
const pt = (g, id) => { const c = E.chars(g, id); return c.power + '/' + c.toughness; };
const payIt = (g, q) => { const x = E.planPayment(g, q.who, q.cost, q.purpose, q.keep); return x ? Object.assign({ pay: true }, x) : { pay: false }; };
const passAll = (g, d) => E.run(g, E.priority(g), d || both());
const lands = (n, k) => Array(k).fill(n);

module.exports = async () => {
  // ---------- paying mana (601.2g-h, 605.3, 106) ----------
  const can = (field, cost) => { const g = game({ p0: { battlefield: field } }), plan = E.planPayment(g, 0, cost, null); if (plan) ok(E.run(g, E.payManaNow(g, 0, cost, plan, null), both()), 'the plan didn\'t pay ' + cost); return !!plan; };
  await T('601.2g', 'a payment uses every mana a source makes, pain lands, Signets, Talismans and any-color lands', () => {
    ok(can(['Sol Ring'], ['2'])); ok(can(['Sol Ring', 'Mountain', 'Mountain'], ['2', 'R', 'R'])); ok(!can(['Sol Ring', 'Mountain', 'Mountain'], ['5']));
    ok(can(['Ancient Tomb'], ['2'])); ok(can(['Sulfurous Springs'], ['R'])); ok(can(['Mana Confluence'], ['G'])); ok(can(['Underground River', 'Underground River'], ['U', 'U']));
    ok(can(['Azorius Signet', 'Swamp'], ['W', 'U'])); ok(!can(['Azorius Signet'], ['1'])); ok(!can(['Azorius Signet', 'Dimir Signet'], ['1'])); ok(can(['Talisman of Progress'], ['U']));
    ok(can(lands('Tundra', 3).concat('Island', 'Plains'), ['1', 'W', 'W', 'W', 'W'])); ok(!can(['Tundra', 'Tundra', 'Island'], ['W', 'W', 'W']));
    ok(can(lands('Forest', 10).concat('Island', 'Sol Ring', 'Azorius Signet', 'Mana Confluence', 'Tundra', 'Talisman of Progress'), ['12', 'W', 'W', 'W', 'W']), 'a big board');
  });
  await T('601.2g', 'life is paid for mana only when free mana isn\'t enough, and never the last of it', () => {
    const uses = (field, cost, life) => { const g = game({ p0: { battlefield: field, life: life || 20 } }), x = E.planPayment(g, 0, cost, null); return x && x.activate.map(a => g.obj[a.id].card).sort(); };
    eq(uses(['Mana Confluence', 'Mountain'], ['R']), ['Mountain']); eq(uses(['Sulfurous Springs', 'Mountain'], ['1', 'R']), ['Mountain', 'Sulfurous Springs']); eq(uses(['Mana Confluence'], ['R'], 1), null);
  });
  await T('stop', 'you are asked to respond when pain lands could pay for Counterspell, as with Islands', () => {
    const asked = land => { const g = game({ p0: { hand: ['Counterspell'], battlefield: [land, land] }, p1: { hand: ['Hill Giant'], battlefield: lands('Mountain', 4) }, active: 1 }); let n = 0;
      castAndResolve(g, 1, 'Hill Giant', { 0: (g2, q) => { if (q.type === 'priority') { const defs = g2.cards, v = { seat: 0, game: E.tableView(g2, 0, 0), waitingFor: 0, ask: JSON.parse(JSON.stringify(Object.assign({}, q, { at: undefined }))) }; if (E.autoAnswer(v, defs, {}) === undefined) n++; } return { act: 'pass' }; }, 1: player() }); return n > 0; };
    eq([asked('Island'), asked('Underground River'), asked('Mountain')], [true, true, false]);
  });
  await T('605.1a', 'an ability that moves a card from the library isn\'t a mana ability: Darkwater Egg, Chromatic Sphere; Barbed Sextant\'s draw comes later', () => {
    const isMana = n => { const g = game({ p0: { battlefield: [n] } }); return E.chars(g, bf(g, 0, n)).abilities.find(a => a.kind === 'activated').mana; };
    eq(['Darkwater Egg', 'Chromatic Sphere', 'Barbed Sextant', 'Prophetic Prism'].map(isMana), [false, false, true, true]);
  });

  // ---------- {X} in a cost paid as something resolves (107.3) ----------
  await T('107.3', '"unless its controller pays {X}": X is the spell\'s X (Syncopate, Overrule)', () => {
    const play = (spell, isl, x, spare, life) => { const g = game({ active: 1, p0: { hand: [spell], battlefield: isl }, p1: { hand: ['Hill Giant'], battlefield: lands('Mountain', 4 + spare) } }); let cost = null, done = false;
      castAndResolve(g, 1, 'Hill Giant', { 0: player({ chooseX: x, chooseTargets: (g2, q) => [q.options[0]], priority: (g2, q) => { const o = !done && q.options.find(a => a.act === 'cast'); if (o && g2.zones.stack.length) { done = true; return o; } return { act: 'pass' }; } }), 1: player({ payOptional: (g2, q) => { cost = q.cost.join(); return payIt(g2, q); } }) });
      return [cost, mine(g, 1, 'Hill Giant').length, life ? g.players[0].life : 0]; };
    eq(play('Syncopate', lands('Island', 4), 3, 0), ['3', 0, 0], 'can\'t pay 3'); eq(play('Syncopate', lands('Island', 4), 3, 3), ['3', 1, 0], 'pays 3');
    eq(play('Overrule', lands('Tundra', 5), 3, 0, true), ['3', 0, 23]);
  });
  await T('107.3', '"you may pay {X}{R}": the player picks X as the ability resolves (Flameblast Dragon)', () => {
    const g = game({ p0: { battlefield: ['Flameblast Dragon'].concat(lands('Mountain', 5)) } });
    steps(g, 5, 9, both({ declareAttackers: (g2, q) => [{ id: bf(g2, 0, 'Flameblast Dragon'), defender: { player: 1 } }], chooseTargets: () => [{ player: 1 }], chooseX: 4, payOptional: payIt }));
    eq(g.players[1].life, 20 - 5 - 4);
  });

  // ---------- "When you do" (603.12) ----------
  await T('603.12', '"When you do" looks at the action right before it: declining Lithobraking\'s sacrifice deals no damage', () => {
    const go = yes => { const g = game({ p0: { hand: ['Lithobraking'], battlefield: lands('Mountain', 3) }, p1: { battlefield: ['Grizzly Bears'] } }); castAndResolve(g, 0, 'Lithobraking', both({ yesNo: yes, chooseCards: (g2, q) => q.from.slice(0, 1) })); return mine(g, 1, 'Grizzly Bears').length; };
    eq([go(false), go(true)], [1, 0]);
  });

  await T('603.12', '"Create two tokens. When you do" triggers once: Faebloom Trick', () => {
    const g = game({ p0: { hand: ['Faebloom Trick'], battlefield: lands('Island', 3) }, p1: { battlefield: ['Hill Giant', 'Craw Wurm'] } }); let asked = 0;
    castAndResolve(g, 0, 'Faebloom Trick', both({ chooseTargets: (g2, q) => { asked++; return [q.options[0]]; } })); eq([asked, E.permanents(g).filter(o => o.token).length], [1, 2]);
  });

  // ---------- another target (115.3, 601.2c) ----------
  await T('115.3', '"another target creature" is a different one: Steal Strength needs two creatures, Mabel\'s Mettle can\'t pick one twice', () => {
    let why = null; const one = game({ p0: { hand: ['Steal Strength'], battlefield: ['Swamp', 'Swamp', 'Hill Giant'] } }); try { castAndResolve(one, 0, 'Steal Strength', both({ chooseTargets: (g, q) => [q.options[0]] })); } catch (e) { why = e.message; } ok(why, 'cast with one creature');
    const two = game({ p0: { hand: ['Steal Strength'], battlefield: ['Swamp', 'Swamp', 'Hill Giant'] }, p1: { battlefield: ['Craw Wurm'] } }), offered = [];
    castAndResolve(two, 0, 'Steal Strength', both({ chooseTargets: (g, q) => { offered.push(q.options.length); return [q.options[0]]; } })); eq(offered, [2, 1]); eq([pt(two, bf(two, 0, 'Hill Giant')), pt(two, bf(two, 1, 'Craw Wurm'))], ['4/4', '5/3']);
    const m = game({ p0: { hand: ['Mabel\'s Mettle'], battlefield: ['Plains', 'Plains', 'Hill Giant'] } }); castAndResolve(m, 0, 'Mabel\'s Mettle', both({ chooseTargets: (g, q) => q.options.slice(0, 1) })); eq(pt(m, bf(m, 0, 'Hill Giant')), '5/5');
  });

  // ---------- entering the battlefield (603.6a, 614.12) ----------
  await T('603.6a', 'permanents that enter together see each other: two Soul Wardens', () => {
    const g = game({ p0: { graveyard: ['Soul Warden', 'Soul Warden'] } }); E.run(g, E.moveTogether(g, g.players[0].zones.graveyard.slice(), 'battlefield', {}), both()); passAll(g); eq(g.players[0].life, 22);
  });
  await T('614.12', 'counters a creature enters with are there when abilities look at it: Marketwatch Phantom and Adaptive Shimmerer', () => {
    const flies = name => { const g = game({ p0: { battlefield: ['Marketwatch Phantom'], graveyard: [name] } }); E.run(g, E.move(g, find(g, name, 0, 'graveyard'), 'battlefield', {}), both()); passAll(g); return E.hasKeyword(E.chars(g, bf(g, 0, 'Marketwatch Phantom')), 'flying'); };
    eq([flies('Grizzly Bears'), flies('Adaptive Shimmerer'), flies('Hill Giant')], [true, false, false]);
  });
  await T('614.12', 'under Blood Moon, Steam Vents asks for no life and enters untapped', () => {
    const g = game({ p0: { battlefield: ['Blood Moon'], hand: ['Steam Vents'] } }); g.turn.priority = 0; let asked = 0; E.run(g, E.playLand(g, 0, find(g, 'Steam Vents', 0, 'hand')), both({ yesNo: () => { asked++; return false; } })); eq([asked, g.obj[bf(g, 0, 'Steam Vents')].tapped, g.players[0].life], [0, false, 20]);
  });
  await T('613.8', 'Blood Moon makes Multiversal Passage a Mountain, whichever is older', () => {
    const kind = field => { const g = game({ p0: { battlefield: field } }), id = bf(g, 0, 'Multiversal Passage'); g.obj[id].chosen = { landType: 'Island' }; return E.chars(g, id).subtypes.join(); };
    eq([kind(['Multiversal Passage']), kind(['Multiversal Passage', 'Blood Moon']), kind(['Blood Moon', 'Multiversal Passage'])], ['Island', 'Mountain', 'Mountain']);
  });
  await T('111.8', 'a token that has left the battlefield can\'t come back (Cloudshift)', () => {
    const g = game({ p0: { hand: ['Krenko\'s Command', 'Cloudshift'], battlefield: ['Mountain', 'Mountain', 'Plains'] } }); castAndResolve(g, 0, 'Krenko\'s Command', both()); const t = E.permanents(g).filter(o => o.token); eq(t.length, 2);
    castAndResolve(g, 0, 'Cloudshift', both({ chooseTargets: () => [{ obj: t[0].id }] })); eq(E.permanents(g).filter(o => o.token).length, 1);
  });

  // ---------- looking back (603.10a, 608.2h) ----------
  await T('608.2h', '"its power" of a creature that died is what it last was: Bottle Golems with Glorious Anthem', () => {
    const g = game({ p0: { battlefield: ['Bottle Golems', 'Glorious Anthem'] } }); E.run(g, E.move(g, bf(g, 0, 'Bottle Golems'), 'graveyard', {}), both()); passAll(g); eq(g.players[0].life, 24);
  });
  await T('608.2h', '"X is its power" and "that spell\'s mana value" aren\'t about the tokens being made: Stratagem Emulator, Spell Swindle', () => {
    const g = game({ p0: { battlefield: ['Stratagem Emulator'] } }), id = bf(g, 0, 'Stratagem Emulator'), n = E.chars(g, id).power; ok(n > 0); E.run(g, E.move(g, id, 'graveyard', {}), both()); passAll(g); eq(E.permanents(g).filter(o => o.token).length, n);
    const s = game({ active: 1, p0: { hand: ['Spell Swindle'], battlefield: lands('Island', 5) }, p1: { hand: ['Hill Giant'], battlefield: lands('Mountain', 4) } }); let done = false;
    castAndResolve(s, 1, 'Hill Giant', { 0: player({ chooseTargets: (g2, q) => [q.options[0]], priority: (g2, q) => { const o = !done && g2.zones.stack.length && q.options.find(a => a.act === 'cast'); if (o) { done = true; return o; } return { act: 'pass' }; } }), 1: player() }); eq(E.permanents(s).filter(o => o.token).length, 4);
  });
  await T('603.10a', '"Whenever you sacrifice a permanent" counts the source itself: Havoc Jester', () => {
    const g = game({ p0: { battlefield: ['Havoc Jester'] } }); E.run(g, E.sacrifice(g, 0, bf(g, 0, 'Havoc Jester'), {}), both()); passAll(g, both({ chooseTargets: () => [{ player: 1 }] })); eq(g.players[1].life, 19);
  });

  // ---------- combat and leaving players ----------
  await T('510.4', 'a creature that loses double strike after the first damage step deals no damage in the second: True Conviction', () => {
    const g = game({ p0: { battlefield: ['True Conviction', 'Grizzly Bears'] } }), d = both({ declareAttackers: () => [{ id: bf(g, 0, 'Grizzly Bears'), defender: { player: 1 } }], priority: (g2, q) => { if (g2.turn.step.includes('combat damage') && g2.players[1].life === 18 && mine(g2, 0, 'True Conviction').length) E.moveRaw(g2, bf(g2, 0, 'True Conviction'), 'graveyard'); return { act: 'pass' }; } });
    steps(g, 5, 9, d); eq([g.players[0].life, g.players[1].life], [22, 18]);
  });
  await T('800.4a', 'when a player leaves, "until ~ leaves the battlefield" ends and other players see their permanents leave', () => {
    const g = game({ p0: { battlefield: ['Craw Wurm'] }, p1: { hand: ['Fairgrounds Warden'], battlefield: lands('Plains', 3) }, p2: {}, active: 1 }); castAndResolve(g, 1, 'Fairgrounds Warden', both({}, { chooseTargets: (g2, q) => [q.options[0]] })); eq(names(g, 'exile', 0), ['Craw Wurm']);
    g.players[1].life = 0; g.turn.priority = 0; passAll(g); eq(mine(g, 0, 'Craw Wurm').length, 1);
  });
};
