// The game state: players, zones and objects (400, 109). Plain data only.
(function (E) {
  'use strict';
  const PLAYER_ZONES = ['library', 'hand', 'graveyard'], SHARED_ZONES = ['battlefield', 'stack', 'exile', 'command'];
  E.HIDDEN_ZONES = ['library', 'hand'];   // 400.2

  // players: [{ name, deck: [card names] }], defs: { name: card definition from E.cardDef }.
  // Commander (903): each player also names commanders: [card names], and starts at 40 life (903.7).
  E.newGame = ({ players, defs, seed = 1, life = null, shuffle = true }) => {
    const variant = players.some(p => p.commanders); if (life == null) life = variant ? 40 : 20;
    const g = {
      seed, nextId: 1, ts: 0, seq: 0, cards: {}, obj: {}, lki: {}, log: [], effects: [], delayed: [], pending: [], permissions: [], replacementsUsed: [], untils: [], monarch: null,
      zones: { battlefield: [], stack: [], exile: [], command: [] },
      players: players.map((p, i) => ({ id: i, name: p.name || 'Player ' + (i + 1), life, poison: 0, energy: 0, zones: { library: [], hand: [], graveyard: [] },
        pool: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, special: [], blessing: false, landsThisTurn: 0, lastTurnStart: 0, lost: false, drewFromEmpty: false, maxHand: 7, mulligans: 0 })),
      turn: { n: 0, active: 0, phase: null, step: null, priority: null, stepIndex: -1, firstStrikeStep: false },
      combat: null, over: false, winner: null
    };
    for (const name in defs) g.cards[name] = defs[name];
    if (variant) E.placeCommanders(g, players);
    players.forEach((p, i) => { for (const name of p.deck || []) E.makeObject(g, { card: name, owner: i, zone: 'library' }); if (shuffle) E.shuffle(g, g.players[i].zones.library); });
    return g;
  };

  E.zoneList = (g, zone, owner) => (PLAYER_ZONES.includes(zone) ? g.players[owner].zones[zone] : g.zones[zone]);
  E.def = (g, o) => (o.token ? o.token : g.cards[o.card]);
  E.opponents = (g, p) => g.players.filter(q => q.id !== p && !q.lost).map(q => q.id);
  E.livePlayers = g => g.players.filter(p => !p.lost).map(p => p.id);
  // APNAP order (101.4): the active player, then the others in turn order.
  E.apnap = g => { const n = g.players.length, out = []; for (let i = 0; i < n; i++) { const p = (g.turn.active + i) % n; if (!g.players[p].lost) out.push(p); } return out; };

  // A new object in a zone (top of a library = index 0). Who can see it starts from the zone (400.2): a hand is seen by its owner, a library by no one.
  E.makeObject = (g, { card, owner, zone, token = null, controller, position, face = 0 }) => {
    const id = g.nextId++, o = { id, card, token, face, owner, controller: controller != null ? controller : owner, zone, tapped: false, counters: {}, damage: 0,
      deathtouched: false, ts: ++g.ts, controlSince: g.turn.n, enteredTurn: g.turn.n, attachedTo: null, seen: E.seenOnEntry(g, zone, owner), phasedOut: false };
    g.obj[id] = o;
    const list = E.zoneList(g, zone, owner);
    if (position === 'top') list.unshift(id);
    else if (typeof position === 'number') list.splice(position, 0, id);
    else list.push(id);
    return id;
  };

  E.seenOnEntry = (g, zone, owner) => (zone === 'library' ? [] : zone === 'hand' ? [owner] : g.players.map(p => p.id));

  // Moves an object without replacement effects (those are in E.move). The object becomes a new object (400.7):
  // the old id is retired, and what it looked like just before is kept as last known information (608.2h, 113.7a).
  E.moveRaw = (g, id, to, opts = {}) => {
    const o = g.obj[id]; if (!o) throw E.fail('no object ' + id);
    E.remember(g, id);
    const from = o.zone, fromList = E.zoneList(g, from, o.owner);
    fromList.splice(fromList.indexOf(id), 1);
    delete g.obj[id];
    if (o.token && to !== 'battlefield' && from === 'battlefield') { /* a token that leaves the battlefield still moves, then ceases to exist (111.7, 704.5d) */ }
    const nid = E.makeObject(g, { card: o.card, token: o.token, owner: o.owner, zone: to, controller: opts.controller != null ? opts.controller : (to === 'battlefield' || to === 'stack' ? o.controller : o.owner),
      position: opts.position === 'top' ? 'top' : opts.position === 'bottom' ? undefined : opts.position, face: opts.face != null ? opts.face : 0 });
    const n = g.obj[nid];
    if (o.commander != null) { n.commander = o.commander; if (to === 'graveyard' || to === 'exile') n.justLeft = true; }   // 903.3, 903.9a
    if (to === 'battlefield' && opts.tapped) n.tapped = true;
    if (opts.chosen) n.chosen = E.clone(opts.chosen);   // what was chosen as it entered: a card name, a land type (607.2d)
    if (from === 'battlefield') g.effects = g.effects.filter(e => !(e.duration && e.duration.whileOn === id));   // "for as long as ~ remains on the battlefield" (611.2b)
    if (opts.copy) n.copy = E.clone(opts.copy);   // entering as a copy (707.5)
    if (opts.cast && (to === 'stack' || to === 'battlefield')) n.cast = E.clone(opts.cast);   // what was paid to cast it, which the permanent can know (400.7d)
    if (to === 'battlefield' && opts.attachTo) n.attachedTo = opts.attachTo;   // an Aura enters attached (303.4)
    if (opts.x != null && (to === 'stack' || to === 'battlefield')) n.x = opts.x;
    if (to === 'battlefield' && opts.bestowed) n.bestowed = true;   // a bestowed Aura spell becomes a bestowed Aura (702.103b)
    if (from === 'stack' && to === 'battlefield') for (const e of g.effects) if (e.ids && e.ids.includes(id)) e.ids = e.ids.concat(nid);   // what an effect gave the spell stays with the permanent it becomes (400.7a)
    E.logEvent(g, { type: 'move', from, to, oldId: id, newId: nid, card: o.card, token: !!o.token, owner: o.owner, controller: o.controller, cause: opts.cause || null }, to === 'battlefield' && from !== 'battlefield' ? opts.held : null);
    return nid;
  };

  // Last known information: the object as it last existed in a zone, including its characteristics then (608.2h).
  E.remember = (g, id) => {
    const o = g.obj[id];
    g.lki[id] = { id, card: o.card, token: o.token, owner: o.owner, controller: o.controller, zone: o.zone, counters: Object.assign({}, o.counters), tapped: o.tapped,
      chars: E.chars(g, id), turn: g.turn.n, x: o.x, castFace: o.castFace, face: o.face, cast: o.cast ? E.clone(o.cast) : null, targets: o.targets ? E.clone(o.targets) : null, modes: o.modes ? o.modes.slice() : null, divide: o.divide ? E.clone(o.divide) : null, ability: o.ability ? true : undefined,
      attachedTo: o.attachedTo, phasedOut: o.phasedOut, commander: o.commander, copy: o.copy ? E.clone(o.copy) : null, chosen: o.chosen ? E.clone(o.chosen) : null };
  };

  // An object now, or how it last was if it has left its zone.
  E.lookup = (g, id) => (g.obj[id] ? Object.assign({}, g.obj[id], { chars: E.chars(g, id), gone: false }) : g.lki[id] ? Object.assign({}, g.lki[id], { gone: true }) : null);

  // Permanents that exist for the game: a phased-out permanent is treated as though it doesn't exist (702.26b).
  E.permanents = g => g.zones.battlefield.map(id => g.obj[id]).filter(o => !o.phasedOut);
})(ENGINE);
