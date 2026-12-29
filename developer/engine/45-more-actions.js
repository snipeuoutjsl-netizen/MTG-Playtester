// More game actions, amounts and conditions, for the wordings read in 72-wordings.js. The same rules as 40-actions.js: one definition of each, used by every card.
(function (E) {
  'use strict';
  const ids = (g, ctx, r) => E.objIds(g, ctx, r);
  // A card outside the battlefield, asked for its kind. While a power that counts graveyards is being worked out (Lhurgoyf), a card there counts as it is printed, or two such cards would ask each other forever.
  let counting = 0;
  const cardIn = (g, id, group, ctx) => {
    if (!group || !Object.keys(group).length) return true; const o = g.obj[id];
    if (counting > 1) { const f = E.copiableFace(g, o); return E.inGroup(g, Object.assign({}, f, { manaValue: f.cost ? E.manaValue(f.cost) : 0, id, controller: o.controller }), group, ctx); }
    counting++; try { return E.inGroup(g, Object.assign({}, E.chars(g, id), { id, controller: o.controller }), group, ctx); } finally { counting--; }
  };
  // The permanents of a group, as they are by now while the layers are being worked through (613)
  const among = (g, ctx, group) => (ctx.w && (o => !o || o.zone === 'battlefield')(g.obj[ctx.src]) ? Object.values(ctx.w).filter(c => E.inGroup(g, c, group, ctx, ctx.w)) : E.refs(g, ctx, { all: group }).map(r => E.chars(g, r.obj)));
  const known = (g, ctx, r) => { const x = E.refsKnown(g, ctx, r)[0]; if (!x || x.obj == null) return null; const old = r === 'eventObject' && ctx.event && ctx.event.oldRef ? g.lki[ctx.event.oldRef.obj] : null; return old && old.zone === 'battlefield' ? old : E.lookup(g, x.obj); };   // as it last was (608.2h)
  const refList = (g, ctx, r) => (r && r.target ? (ctx.targets || {})[r.target] || [] : E.refs(g, ctx, r));

  // ---- amounts ----
  E.QUANTITIES = {
    lifeLost: (g, ctx) => ctx.lifeLost || 0,   // "the life lost this way"
    eventAmount: (g, ctx) => (ctx.event && ctx.event.n) || 0,   // "that much", "that many": what the event was about
    opponentCount: (g, ctx) => E.opponents(g, ctx.controller).length,
    lifeOf: (g, ctx, q) => { const p = E.players(g, ctx, q.lifeOf)[0]; return p == null ? 0 : Math.max(0, g.players[p].life); },
    handOf: (g, ctx, q) => E.players(g, ctx, q.handOf).reduce((n, p) => n + g.players[p].zones.hand.length, 0),
    // cards of a kind in graveyards: { who: whose, group }
    yard: (g, ctx, q) => [].concat(...(q.yard.who === 'all' ? g.players.map(p => p.id) : E.players(g, ctx, q.yard.who)).map(p => g.players[p].zones.graveyard)).filter(id => !g.obj[id].token && cardIn(g, id, q.yard.group, ctx)).length,
    // the greatest power, toughness or mana value among a group (0 if there are none)
    greatest: (g, ctx, q) => { const l = among(g, ctx, q.greatest.all); return Math.max(0, ...l.map(c => c[q.greatest.of] || 0)); },
    totalPower: (g, ctx, q) => E.refs(g, ctx, { all: q.totalPower }).reduce((n, r) => n + (E.chars(g, r.obj).power || 0), 0),
    colorsAmong: (g, ctx, q) => { const l = among(g, ctx, q.colorsAmong); return E.COLORS.filter(c => l.some(x => x.colors.includes(c))).length; },
    landTypesAmong: (g, ctx, q) => { const l = among(g, ctx, q.landTypesAmong); return Object.keys(E.BASIC_LAND_MANA).filter(t => l.some(x => x.subtypes.includes(t))).length; },   // domain
    identityColors: (g, ctx) => (g.players[ctx.controller].identity || []).length,
    timesKicked: (g, ctx) => { const l = E.lookup(g, ctx.src); return Number((l && l.cast && l.cast.kicked) || 0); },   // 702.33e
    castBefore: (g, ctx) => { const e = g.log.find(x => x.type === 'cast' && x.id === ctx.src); return e ? E.events(g, 'cast', x => x.seq < e.seq).length : 0; },   // storm: every player's spells this turn (702.40a)
    castThisTurn: (g, ctx) => E.events(g, 'cast', e => e.player === ctx.controller).length,
    diedThisTurn: g => E.events(g, 'move', e => e.from === 'battlefield' && e.to === 'graveyard' && (l => !!(l && l.chars && l.chars.types.includes('creature')))(g.lki[e.oldId])).length,
    mostDiscarded: (g, ctx) => Math.max(0, ...Object.values(ctx.discarded || {})),
    discardedCount: (g, ctx) => { const v = Object.values(ctx.discarded || {}); return v.reduce((a, b) => a + b, 0); },
    movedCount: (g, ctx, q) => (ctx.bound[q.movedCount] || []).length,
    halfUp: (g, ctx, q) => Math.ceil(E.quantity(g, ctx, q.halfUp) / 2),
    minus: (g, ctx, q) => E.quantity(g, ctx, q.minus[0]) - E.quantity(g, ctx, q.minus[1])
  };

  // ---- conditions ----
  const theirs = (g, ctx, who) => (who === 'you' ? [ctx.controller] : E.opponents(g, ctx.controller));
  E.CONDITIONS = {
    escaped: (g, ctx) => { const l = E.lookup(g, ctx.src); return !!(l && l.cast && l.cast.alt === 'escape'); },   // 702.139c
    differentNames: (g, ctx, c) => new Set(E.refs(g, ctx, { all: Object.assign({}, c.differentNames, { controller: 'you' }) }).map(r => E.chars(g, r.obj).name).filter(Boolean)).size >= c.min,   // an object without a name shares none (201.2)
    opponentCast: (g, ctx, c) => { const o = E.opponents(g, ctx.controller); return E.events(g, 'cast', e => o.includes(e.player)).some(e => { const l = E.lookup(g, e.id); return !!l && E.inGroup(g, Object.assign({}, l.chars, { id: e.id, controller: e.player }), c.opponentCast, ctx); }); },
    yourTurn: (g, ctx, c) => (g.turn.active === ctx.controller) === c.yourTurn,
    opponentsMin: (g, ctx, c) => E.opponents(g, ctx.controller).length >= c.opponentsMin,
    lifeMin: (g, ctx, c) => g.players[ctx.controller].life >= c.lifeMin,
    lifeMax: (g, ctx, c) => g.players[ctx.controller].life <= c.lifeMax,
    handMin: (g, ctx, c) => g.players[ctx.controller].zones.hand.length >= c.handMin,
    yardMin: (g, ctx, c) => g.players[ctx.controller].zones.graveyard.filter(id => cardIn(g, id, c.group, ctx)).length >= c.yardMin,
    // "if you cast it": it was cast, by you (a copy of a spell isn't cast)
    youCast: (g, ctx, c) => { const l = c.youCast === 'eventObject' ? known(g, ctx, 'eventObject') : E.lookup(g, ctx.src); return !!(l && l.cast && l.cast.from) && l.controller === ctx.controller && (!c.from || l.cast.from === c.from); },
    selfTapped: (g, ctx, c) => { const o = g.obj[ctx.src] || g.lki[ctx.src]; return !!o && !!o.tapped === c.selfTapped; },
    selfCounters: (g, ctx, c) => { const o = g.obj[ctx.src] || g.lki[ctx.src]; return !!o && (o.counters[c.selfCounters] || 0) >= (c.min || 1); },
    hadNo: (g, ctx, c) => { const l = ctx.event && ctx.event.oldRef ? g.lki[ctx.event.oldRef.obj] : null; return !!l && !(l.counters[c.hadNo] > 0); },   // undying, persist: "if it had no +1/+1 counters on it"
    // "if it's a creature card", "if that card is a land card"
    isA: (g, ctx, c) => { const l = refList(g, ctx, c.isA)[0], x = l && l.obj != null ? E.lookup(g, g.obj[l.obj] ? l.obj : E.follow(g, ctx, l.obj)) : null; return !!x && !!x.chars && E.inGroup(g, Object.assign({}, x.chars, { id: x.id, controller: x.controller }), c.group, ctx); },
    creatureDied: g => E.QUANTITIES.diedThisTurn(g) > 0,   // morbid
    youAttacked: (g, ctx) => E.events(g, 'attacks', e => e.player === ctx.controller).length > 0,   // raid
    tokenMade: (g, ctx) => E.events(g, 'move', e => e.created && e.controller === ctx.controller).length > 0,
    lostLife: (g, ctx, c) => { const w = theirs(g, ctx, c.lostLife); return E.events(g, 'lifeloss', e => w.includes(e.player)).length > 0; },
    landEntered: (g, ctx) => E.events(g, 'move', e => e.to === 'battlefield' && e.controller === ctx.controller && !!g.obj[e.newId] && E.chars(g, e.newId).types.includes('land')).length > 0,
    opponentControlsMore: (g, ctx, c) => { const n = p => E.refs(g, Object.assign({}, ctx, { controller: p }), { all: Object.assign({}, c.opponentControlsMore, { controller: 'you' }) }).length, mine = n(ctx.controller); return E.opponents(g, ctx.controller).some(p => n(p) > mine); },
    moreCardsThanYou: (g, ctx) => E.opponents(g, ctx.controller).some(p => g.players[p].zones.hand.length > g.players[ctx.controller].zones.hand.length),
    opponentControls: (g, ctx, c) => E.refs(g, ctx, { all: Object.assign({}, c.opponentControls, { controller: 'opponent' }) }).length > 0,
    totalPowerMin: (g, ctx, c) => E.refs(g, ctx, { all: { types: ['creature'], controller: 'you' } }).reduce((n, r) => n + (E.chars(g, r.obj).power || 0), 0) >= c.totalPowerMin,
    castCount: (g, ctx, c) => E.events(g, 'cast', e => e.player === ctx.controller).length >= c.castCount,
    drewCount: (g, ctx, c) => E.events(g, 'draw', e => e.player === ctx.controller).length >= c.drewCount,
    monarchYou: (g, ctx) => g.monarch === ctx.controller
  };

  // ---- actions ----
  const pick = function* (who, from, min, max, why, extra) { return from.length && max ? E.checkPick(yield Object.assign({ who, type: 'chooseCards', from, min: Math.min(min, from.length), max: Math.min(max, from.length), why }, extra || {}), from, Math.min(min, from.length), Math.min(max, from.length)) : []; };
  const handPool = (g, p, group, ctx) => g.players[p].zones.hand.filter(id => cardIn(g, id, group, ctx));
  const yardPool = (g, p, group, ctx) => g.players[p].zones.graveyard.filter(id => !g.obj[id].token && cardIn(g, id, group, ctx));
  Object.assign(E.CAN_START, {
    putFromHand: (g, ctx, s) => { const p = E.players(g, ctx, s.who)[0]; return p != null && handPool(g, p, E.fixGroup(g, ctx, s.group), ctx).length > 0; },
    returnChoose: (g, ctx, s) => yardPool(g, ctx.controller, E.fixGroup(g, ctx, s.group), ctx).length > 0,
    lookedPick: (g, ctx, s) => (ctx.bound[s.from] || []).some(r => g.obj[r.obj] && cardIn(g, r.obj, s.group, ctx))
  });

  Object.assign(E.ACTIONS, {
    // "each opponent may ...", in turn order: the body is carried out for each of them
    forPlayers: function* (g, ctx, s) { const who = E.players(g, ctx, s.who), before = ctx.thatPlayer; for (const p of E.apnap(g).filter(x => who.includes(x))) { ctx.thatPlayer = p; yield* E.doEffect(g, ctx, s.body); } ctx.thatPlayer = before; },

    // Cultivate: "put one onto the battlefield tapped and the other into your hand". With one card found, it goes onto the battlefield.
    splitFound: function* (g, ctx, s) {
      const l = ids(g, ctx, s.what); if (!l.length) return; const p = ctx.controller, first = l.length > 1 ? yield* pick(p, l, 1, 1, 'put onto the battlefield') : l;
      yield* E.moveTogether(g, first, 'battlefield', { cause: ctx.src, controller: p, tapped: !!s.tapped }); yield* E.moveTogether(g, l.filter(id => !first.includes(id)), 'hand', { cause: ctx.src });
    },
    // "then shuffle and put that card on top": it isn't shuffled in, and whoever knew it still does
    shuffleThenTop: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who)[0]; if (p == null) return; const lib = g.players[p].zones.library, l = ids(g, ctx, s.what).filter(id => lib.includes(id)), seen = l.map(id => g.obj[id].seen.slice());
      E.shuffleLibrary(g, p); for (const id of l) lib.splice(lib.indexOf(id), 1); lib.unshift(...l); l.forEach((id, i) => { g.obj[id].seen = seen[i]; }); if (l.length) E.logEvent(g, { type: 'arrangeLibrary', player: p, top: l.length, bottom: 0 });
    },
    // "put ~ on top of its owner's library", "on the bottom of its owner's library", "shuffle it into its owner's library"
    toLibrary: function* (g, ctx, s) {
      const l = ids(g, ctx, s.what), owners = [...new Set(l.map(id => g.obj[id].owner))]; if (s.shuffle && !l.length) for (const p of E.players(g, ctx, { ownerOf: s.what })) E.shuffleLibrary(g, p);   // the library is shuffled even if it isn't there any more (701.24d)
      const own = {}; for (const id of l) own[id] = g.obj[id].owner;
      for (const p of E.apnap(g).filter(x => owners.includes(x))) {
        const mine = l.filter(id => own[id] === p), order = mine.length > 1 && !s.shuffle ? yield* pick(p, mine, mine.length, mine.length, 'the order in your library, the first one on top', { ordered: true }) : mine;
        for (const id of s.where === 'bottom' ? order : order.slice().reverse()) yield* E.move(g, id, 'library', { position: s.where === 'bottom' ? 'bottom' : 'top', cause: ctx.src }); if (s.shuffle) E.shuffleLibrary(g, p);
      }
    },
    // "put them back in any order": the cards looked at go back on top as the player likes
    reorderTop: function* (g, ctx, s) {
      const p = ctx.controller, from = (ctx.bound[s.from] || []).map(r => r.obj).filter(id => g.obj[id] && g.obj[id].zone === 'library'); if (from.length < 2) return; const lib = g.players[g.obj[from[0]].owner].zones.library;
      const order = yield* pick(p, from, from.length, from.length, 'put back on top, the first one on top', { ordered: true }); for (const id of from) lib.splice(lib.indexOf(id), 1); lib.unshift(...order);
    },
    // "You may reveal a creature card from among them and put it into your hand.": up to that many of the cards looked at
    lookedPick: function* (g, ctx, s) {
      const p = ctx.controller, pool = (ctx.bound[s.from] || []).map(r => r.obj).filter(id => g.obj[id] && g.obj[id].zone === 'library' && cardIn(g, id, s.group, ctx)), max = E.quantity(g, ctx, s.n);
      const l = yield* pick(p, pool, s.upTo ? 0 : max, max, s.to === 'battlefield' ? 'put onto the battlefield' : 'put into your hand'); ctx.did = l.length > 0; if (!l.length) return;
      if (s.reveal) E.reveal(g, l, p); const nids = yield* E.moveTogether(g, l, s.to, s.to === 'battlefield' ? { cause: ctx.src, controller: p, tapped: !!s.tapped } : { cause: ctx.src }); if (s.bind) ctx.bound[s.bind] = nids.filter(id => id != null).map(id => ({ obj: id }));
    },
    // "Put the rest into your graveyard." / "... on the bottom of your library in any order."
    lookedRest: function* (g, ctx, s) {
      const p = ctx.controller, rest = (ctx.bound[s.from] || []).map(r => r.obj).filter(id => g.obj[id] && g.obj[id].zone === 'library'); if (!rest.length) return;
      if (s.to === 'graveyard' || s.to === 'hand' || s.to === 'exile') { yield* E.moveTogether(g, rest, s.to, { cause: ctx.src }); return; }
      const lib = g.players[g.obj[rest[0]].owner].zones.library, order = rest.length > 1 ? yield* pick(p, rest, rest.length, rest.length, 'the order on the bottom (the last one lowest)', { ordered: true }) : rest;
      for (const id of rest) lib.splice(lib.indexOf(id), 1); lib.push(...order); E.logEvent(g, { type: 'arrangeLibrary', player: p, top: 0, bottom: order.length });
    },
    // "reveals the top card of their library", "Reveal the top five cards of your library."
    revealTop: function* (g, ctx, s) { const out = []; for (const p of E.players(g, ctx, s.who)) { const l = g.players[p].zones.library.slice(0, Math.max(0, E.quantity(g, ctx, s.n))); if (l.length) E.reveal(g, l, p); out.push(...l); } ctx.bound[s.bind] = out.map(id => ({ obj: id })); ctx.bound.revealed = ctx.bound[s.bind]; },
    // "You may put a land card from your hand onto the battlefield."
    putFromHand: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who)[0]; ctx.did = false; if (p == null) return; const max = E.quantity(g, ctx, s.n || 1), l = yield* pick(p, handPool(g, p, E.fixGroup(g, ctx, s.group), ctx), s.upTo ? 0 : 1, max, 'put onto the battlefield');
      const nids = yield* E.moveTogether(g, l, 'battlefield', { cause: ctx.src, controller: p, tapped: !!s.tapped }); ctx.bound.put = nids.filter(id => id != null).map(id => ({ obj: id })); ctx.did = ctx.bound.put.length > 0;
    },
    // "return a creature card from your graveyard to your hand": chosen as it resolves, not targeted
    returnChoose: function* (g, ctx, s) {
      const p = ctx.controller, max = E.quantity(g, ctx, s.n || 1), l = yield* pick(p, yardPool(g, p, E.fixGroup(g, ctx, s.group), ctx), s.upTo ? 0 : max, max, s.to === 'hand' ? 'return to your hand' : 'return to the battlefield');
      const nids = yield* E.moveTogether(g, l, s.to, s.to === 'battlefield' ? { cause: ctx.src, controller: p, tapped: !!s.tapped } : { cause: ctx.src }); ctx.bound.returned = nids.filter(id => id != null).map(id => ({ obj: id })); ctx.did = ctx.bound.returned.length > 0;
    },
    // "return a land you control to its owner's hand"
    bounceChoose: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who || 'you')[0]; ctx.did = false; if (p == null) return; const pool = E.refs(g, Object.assign({}, ctx, { controller: p }), { all: Object.assign({}, s.group, { controller: 'you' }) }).map(r => r.obj), n = Math.min(pool.length, E.quantity(g, ctx, s.n || 1));
      const l = yield* pick(p, pool, n, n, 'return to its owner\'s hand'); yield* E.moveTogether(g, l, 'hand', { cause: ctx.src }); ctx.did = l.length > 0;
    },
    // "Untap up to three lands.": any on the battlefield, not targeted
    untapChoose: function* (g, ctx, s) { const l = yield* pick(ctx.controller, E.refs(g, ctx, { all: s.group }).map(r => r.obj), 0, E.quantity(g, ctx, s.n), 'untap'); for (const id of l) E.untap(g, id); },
    // Discarding a whole hand, or at random (701.9b)
    discardHand: function* (g, ctx, s) { ctx.discarded = {}; const own = E.startBatch(g); for (const p of E.players(g, ctx, s.who)) { const l = g.players[p].zones.hand.slice(); ctx.discarded[p] = l.length; yield* discardAll(g, ctx, p, l); } E.endBatch(g, own); ctx.did = Object.values(ctx.discarded).some(n => n > 0); },
    discardRandom: function* (g, ctx, s) { ctx.discarded = {}; for (const p of E.players(g, ctx, s.who)) { const l = E.shuffle(g, g.players[p].zones.hand.slice()).slice(0, E.quantity(g, ctx, s.n)); ctx.discarded[p] = l.length; yield* discardAll(g, ctx, p, l); } },
    // "Each player shuffles their hand and graveyard into their library, then draws seven cards."
    shuffleIn: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) { const pl = g.players[p]; yield* E.moveTogether(g, [].concat(...s.zones.map(z => pl.zones[z])), 'library', { cause: ctx.src }); E.shuffleLibrary(g, p); } },
    drawUpTo: function* (g, ctx, s) { const p = E.players(g, ctx, s.who)[0]; if (p == null) return; const n = yield { who: p, type: 'chooseNumber', min: 0, max: s.n, why: 'how many cards to draw' }; if (!(Number.isInteger(n) && n >= 0 && n <= s.n)) throw E.fail('draw from 0 to ' + s.n); yield* E.draw(g, p, n); },
    // "Target creature can't be blocked this turn.", "It doesn't untap during its controller's next untap step.": on those objects only (611.2c)
    ruleOn: function* (g, ctx, s) { const l = ids(g, ctx, s.what).filter(id => g.obj[id].zone === 'battlefield'); if (l.length) for (const rule of s.rules) g.effects.push({ rule, ids: l.slice(), duration: E.durationOf(ctx, s.duration, g), ts: ++g.ts, src: ctx.src, controller: ctx.controller }); },
    noCombatDamage: function* (g, ctx) { g.effects.push({ rule: 'noCombatDamage', duration: 'eot', ts: ++g.ts, src: ctx.src }); },   // "Prevent all combat damage that would be dealt this turn." (615.1)
    // Fight (701.14): each deals damage equal to its power to the other, if both are creatures still there
    fight: function* (g, ctx, s) {
      const a = ids(g, ctx, s.a)[0], b = ids(g, ctx, s.b)[0], ok = id => id != null && g.obj[id].zone === 'battlefield' && E.chars(g, id).types.includes('creature'); if (!ok(a) || !ok(b)) return;
      const pa = E.chars(g, a).power || 0, pb = E.chars(g, b).power || 0; if (a === b) { yield* E.dealDamage(g, a, { obj: a }, 2 * pa, {}); return; }   // 701.14c
      yield* E.dealDamage(g, a, { obj: b }, pa, {}); yield* E.dealDamage(g, b, { obj: a }, pb, {});
    },
    // Proliferate (701.34a): any number of permanents and players that have a counter get another of each kind they have
    proliferate: function* (g, ctx) {
      const p = ctx.controller, has = o => Object.values(o.counters).some(n => n > 0), opts = E.permanents(g).filter(has).map(o => ({ obj: o.id })).concat(g.players.filter(x => !x.lost && (x.poison > 0 || x.energy > 0)).map(x => ({ player: x.id }))); let list = [];
      if (opts.length) { const ans = yield { who: p, type: 'chooseTargets', spec: 'proliferate', filter: { kind: 'any' }, min: 0, max: opts.length, options: opts, why: 'proliferate: what gets another counter of each kind it has (not targeted)' }; list = (Array.isArray(ans) ? ans : []).filter((r, i, l) => opts.some(x => E.sameRef(x, r)) && l.findIndex(x => E.sameRef(x, r)) === i); }
      for (const r of list) { if (r.player != null) { const pl = g.players[r.player]; if (pl.poison > 0) { pl.poison++; E.logEvent(g, { type: 'poison', player: r.player, n: 1 }); } if (pl.energy > 0) { pl.energy++; E.logEvent(g, { type: 'energy', player: r.player, n: 1 }); } } else for (const k of Object.keys(g.obj[r.obj].counters)) if (g.obj[r.obj].counters[k] > 0) yield* E.putCounters(g, r.obj, k, 1, p); }
      E.logEvent(g, { type: 'proliferate', player: p });
    },
    // "You may choose new targets for target spell or ability." (115.7d)
    retarget: function* (g, ctx, s) { for (const id of ids(g, ctx, s.what)) if (g.obj[id].zone === 'stack') yield* newTargets(g, ctx.controller, id, s.must); },
    // "gains protection from the color of your choice" (702.16): chosen as it resolves
    grantProtection: function* (g, ctx, s) { if (!ids(g, ctx, s.what).length) return; const c = yield { who: ctx.controller, type: 'chooseColor', options: E.COLORS.slice(), why: 'the color it gets protection from' }; if (!E.COLORS.includes(c)) throw E.fail('choose a color'); yield* E.ACTIONS.grant(g, ctx, { what: s.what, ability: { kind: 'keyword', name: 'protection', from: { colors: [c] } }, duration: s.duration }); },
    // Cumulative upkeep (702.24a): an age counter, then its cost for each of them, or it's sacrificed
    cumulativeUpkeep: function* (g, ctx, s) { const o = g.obj[ctx.src]; if (!o || o.zone !== 'battlefield') return; yield* E.putCounters(g, o.id, 'age', 1, ctx.controller); const n = o.counters.age || 0; yield* E.ACTIONS.unless(g, ctx, { payer: 'you', cost: s.life ? { life: s.life * n } : { mana: [].concat(...Array(n).fill(s.mana)) }, body: [{ t: 'sacrifice', what: 'self' }] }); },
    // "create a Food token or a Treasure token"
    createTokenChoice: function* (g, ctx, s) { const names = s.tokens.map(t => t.faces[0].subtypes[0]), k = yield { who: ctx.controller, type: 'chooseOption', options: names, why: 'the token to create' }; if (!names.includes(k)) throw E.fail('choose one of the tokens'); ctx.bound.created = (yield* E.createTokens(g, ctx.controller, s.tokens[names.indexOf(k)], 1, {})).map(id => ({ obj: id })); },
    // Connive (701.50a): draw a card, then discard a card; if a nonland card was discarded, a +1/+1 counter on it
    connive: function* (g, ctx, s) {
      for (const id of ids(g, ctx, s.what)) { const p = g.obj[id].controller; yield* E.draw(g, p, 1); const l = yield* pick(p, g.players[p].zones.hand.slice(), 1, 1, 'discard'); const land = l.length && E.chars(g, l[0]).types.includes('land'); yield* discardAll(g, ctx, p, l); if (l.length && !land && g.obj[id] && g.obj[id].zone === 'battlefield') yield* E.putCounters(g, id, '+1/+1', 1, p); E.logEvent(g, { type: 'connive', player: p, id }); }
    },
    // Populate (701.36a): a copy of a creature token you control
    populate: function* (g, ctx) { const l = yield* pick(ctx.controller, E.refs(g, ctx, { all: { types: ['creature'], isToken: true, controller: 'you' } }).map(r => r.obj), 1, 1, 'the token to copy'); if (l.length) { const f = E.copiableFace(g, g.obj[l[0]]); yield* E.createTokens(g, ctx.controller, { name: f.name, layout: 'token', faces: [f], playable: true, copy: true }, 1, {}); } },
    // Bolster N (701.39a): the creature you control with the least toughness
    bolster: function* (g, ctx, s) { const l = E.refs(g, ctx, { all: { types: ['creature'], controller: 'you' } }).map(r => r.obj), t = id => E.chars(g, id).toughness, least = Math.min(...l.map(t)), can = l.filter(id => t(id) === least), k = yield* pick(ctx.controller, can, 1, 1, 'the creature that gets the +1/+1 counters'); if (k.length) yield* E.putCounters(g, k[0], '+1/+1', E.quantity(g, ctx, s.n), ctx.controller); },
    // Monstrosity N (701.37a)
    monstrosity: function* (g, ctx, s) { const o = g.obj[ctx.src]; if (!o || o.zone !== 'battlefield' || o.monstrous) return; o.monstrous = true; yield* E.putCounters(g, o.id, '+1/+1', E.quantity(g, ctx, s.n), ctx.controller); E.logEvent(g, { type: 'monstrous', id: o.id }); },
    // Control of a permanent for good (611.2a), or until end of turn. Handing it back when the turn ends is in 60-turns.js.
    gainControl: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who || 'you')[0]; if (p == null) return;
      for (const id of ids(g, ctx, s.what)) { const o = g.obj[id]; if (o.zone === 'stack' && !s.duration) { o.controller = p; continue; } if (o.zone !== 'battlefield') continue;   // a spell: what it becomes enters under that player's control (112.2, 110.2a)
        if (s.duration) g.effects.push({ rule: 'controlUntil', ids: [id], back: o.controller, to: p, duration: E.durationOf(ctx, s.duration, g), ts: ++g.ts, src: ctx.src }); E.setController(g, id, p); }
    },
    // "take an extra turn after this one" (500.7)
    extraTurn: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) (g.extraTurns = g.extraTurns || []).push(p); },
    // Cascade (702.85a): exile cards from the top until a nonland card that costs less; you may cast it free; the rest go on the bottom in a random order
    cascade: function* (g, ctx) {
      const p = ctx.controller, l = E.lookup(g, ctx.src), less = l ? l.chars.manaValue : 0, out = []; let hit = null;
      while (hit == null && g.players[p].zones.library.length) { const nid = yield* E.move(g, g.players[p].zones.library[0], 'exile', { cause: ctx.src }); if (nid == null || !g.obj[nid] || g.obj[nid].zone !== 'exile') break; out.push(nid); const c = E.chars(g, nid); if (!c.types.includes('land') && c.manaValue < less) hit = nid; }
      if (hit != null) yield* E.ACTIONS.castFree(g, Object.assign({}, ctx, { bound: { hit: [{ obj: hit }] } }), { what: { bound: 'hit' }, may: true, manaValueBelow: less });
      const rest = E.shuffle(g, out.filter(id => g.obj[id] && g.obj[id].zone === 'exile')); for (const id of rest) yield* E.move(g, id, 'library', { position: 'bottom', cause: ctx.src });
    },
    // "double the number of +1/+1 counters on it" (701.10e): that many more
    doubleCounters: function* (g, ctx, s) { for (const id of ids(g, ctx, s.what)) { const n = g.obj[id].counters[s.kind] || 0; if (n) yield* E.putCounters(g, id, s.kind, n, ctx.controller); } },
    // "Each creature deals 1 damage to its controller.": each one is the source of its own damage, all at once
    eachHitsController: function* (g, ctx, s) { const own = E.startBatch(g), l = E.refs(g, ctx, { all: s.group }).map(r => [r.obj, g.obj[r.obj].controller]); for (const [id, p] of l) yield* E.dealDamage(g, id, { player: p }, s.n); E.endBatch(g, own); },
    // "Each player exiles all creature cards from their graveyard, then sacrifices all creatures they control, then puts all cards they exiled this way onto the battlefield."
    livingDeath: function* (g, ctx) {
      const kind = id => E.chars(g, id).types.includes('creature'), cards = [].concat(...E.apnap(g).map(p => g.players[p].zones.graveyard.filter(kind))), out = (yield* E.moveTogether(g, cards, 'exile', { cause: ctx.src })).filter(id => g.obj[id] && g.obj[id].zone === 'exile');
      const all = E.refs(g, ctx, { all: { types: ['creature'] } }).map(r => r.obj), own = E.startBatch(g); for (const id of all) if (g.obj[id]) yield* E.sacrifice(g, g.obj[id].controller, id, {}); E.endBatch(g, own);
      yield* E.ACTIONS.putOntoBattlefield(g, Object.assign({}, ctx, { bound: { back: out.map(id => ({ obj: id })) } }), { what: { bound: 'back' }, under: 'owner' });
    },
    loseGame: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) E.playerLoses(g, p, 'effect'); }
  });

  function* discardAll(g, ctx, p, l) { const own = E.startBatch(g); for (const id of l) { const card = g.obj[id].card, nid = yield* E.move(g, id, 'graveyard', { cause: ctx.src }); E.logEvent(g, { type: 'discard', player: p, newId: nid, card }); } E.endBatch(g, own); }

  // 115.7d: any number of the targets may be changed; each new one must be legal, and the rest stay as they are.
  function* newTargets(g, p, id, must) {
    const o = g.obj[id], ab = o.ability || E.spellAbility(g, o), of = { src: o.ability ? o.ability.src : id, controller: o.controller, event: o.ability ? o.ability.event : null, bound: o.bound || {}, x: o.x };
    for (const spec of ab.targets || []) {
      const now = (o.targets || {})[spec.id] || []; if (!now.length) continue;
      const apart = (spec.notSame || []).concat((ab.targets || []).filter(t => (t.notSame || []).includes(spec.id)).map(t => t.id)), taken = [].concat(...apart.map(k => o.targets[k] || []));
      const options = E.targetOptions(g, spec, of).filter(x => !taken.some(t => E.sameRef(t, x))), others = options.filter(x => !now.some(t => E.sameRef(t, x))); if (must && !others.length) continue; const ans = yield Object.assign({ who: p, type: 'chooseNewTargets', spec: spec.id, filter: spec.filter, current: now, options: must ? others : options }, must ? { must } : {});   // 115.7a: "change the target" means a different one, if there is one
      if (must && Array.isArray(ans) && ans.some(r => now.some(t => E.sameRef(t, r)))) throw E.fail('choose a different target');
      if (!Array.isArray(ans)) continue;
      if (ans.length !== now.length || ans.some((r, i) => !E.sameRef(r, now[i]) && !options.some(x => E.sameRef(x, r))) || ans.some((r, i) => ans.findIndex(x => E.sameRef(x, r)) !== i)) throw E.fail('choose legal new targets, or keep the old ones');
      if (o.divide && o.divide[spec.id]) o.divide[spec.id].forEach(d => { const k = now.findIndex(x => E.sameRef(x, d.ref)); if (k >= 0) d.ref = ans[k]; }); o.targets[spec.id] = ans;
    }
    E.logTargeted(g, o, !o.ability);
  }
})(ENGINE);
