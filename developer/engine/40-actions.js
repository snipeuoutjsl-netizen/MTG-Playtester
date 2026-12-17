// Game actions: one definition of each, used by every card (design: "Game actions").
// An effect is a list of steps the translator built, e.g. [{ t: 'damage', n: 3, from: 'self', to: { target: 't1' } }].
// ctx = { src, controller, srcLki, targets: { t1: [refs] }, legal: { t1: [refs] }, modes, x, divide, bound: {}, event }.
// A ref is { obj: id } or { player: index }.
(function (E) {
  'use strict';

  // ---- references: which objects or players a phrase means ----
  E.refs = (g, ctx, r) => {
    if (r == null) return [];
    if (r === 'self') return [{ obj: ctx.src }];
    if (r === 'you') return [{ player: ctx.controller }];
    if (r === 'eventPlayer') return ctx.event && ctx.event.player != null ? [{ player: ctx.event.player }] : [];
    if (r === 'eventObject') return ctx.event && ctx.event.objRef ? [ctx.event.objRef] : [];
    if (r === 'each opponent') return E.opponents(g, ctx.controller).map(p => ({ player: p }));
    if (r === 'each player') return E.apnap(g).map(p => ({ player: p }));
    if (r.target) return (ctx.legal || ctx.targets || {})[r.target] || [];
    if (r.bound) return ctx.bound && ctx.bound[r.bound] ? ctx.bound[r.bound] : [];
    if (r.controllerOf) return E.refs(g, ctx, r.controllerOf).map(x => { const l = x.obj != null ? E.lookup(g, x.obj) : null; return l ? { player: l.controller } : x; });
    if (r.all) { const all = E.allChars(g); return E.permanents(g).filter(o => E.inGroup(g, all[o.id], r.all, { src: ctx.src, controller: ctx.controller }, all)).map(o => ({ obj: o.id })); }
    throw E.fail('unknown reference ' + JSON.stringify(r));
  };
  E.players = (g, ctx, r) => E.refs(g, ctx, r).filter(x => x.player != null).map(x => x.player);
  // For "that spell's" or "its" when the object may have moved: the object now, or its last known information (608.2h).
  E.refsKnown = (g, ctx, r) => { if (r && r.target) return ((ctx.targets || {})[r.target] || []); return E.refs(g, ctx, r); };

  // ---- quantities ----
  E.quantity = (g, ctx, q) => {
    if (typeof q === 'number') return q;
    if (q == null) return 0;
    if (q.x) return ctx.x || 0;
    if (q.plus) return E.quantity(g, ctx, q.plus[0]) + q.plus[1];
    if (q.powerOf || q.manaValueOf || q.toughnessOf) {
      const r = E.refsKnown(g, ctx, q.powerOf || q.manaValueOf || q.toughnessOf)[0]; if (!r || r.obj == null) return 0;
      const l = E.lookup(g, r.obj); if (!l) return 0;
      const v = q.powerOf ? l.chars.power : q.toughnessOf ? l.chars.toughness : l.chars.manaValue;
      return v || 0;
    }
    if (q.cardTypesInGraveyards) {   // "the number of card types among cards in all graveyards"
      const set = new Set();
      for (const p of g.players) for (const id of p.zones.graveyard) for (const t of E.baseChars(g, g.obj[id]).types) set.add(t);
      return set.size;
    }
    if (q.countersOnSelf) { const o = g.obj[ctx.src]; return o ? o.counters[q.countersOnSelf] || 0 : 0; }
    if (q.count) return E.refs(g, ctx, q.count).length;
    throw E.fail('unknown quantity ' + JSON.stringify(q));
  };

  // ---- targets (115) ----
  // Can `ref` be a target of `spec` for this source? Checked when targets are chosen (601.2c) and again on resolution (608.2b).
  E.targetLegal = (g, spec, ref, ctx) => {
    const f = spec.filter;
    if (ref.player != null) {
      const p = g.players[ref.player]; if (!p || p.lost) return false;
      if (f.kind === 'any' || f.kind === 'player') return !(f.opponent && ref.player === ctx.controller);
      return false;
    }
    const o = g.obj[ref.obj]; if (!o) return false;
    const c = E.chars(g, o.id);
    if (o.zone === 'battlefield' && o.controller !== ctx.controller && E.hasKeyword(c, 'hexproof')) return false;   // 702.11b
    if (o.zone === 'battlefield' && E.hasKeyword(c, 'shroud')) return false;   // 702.18a
    if (f.kind === 'any') return o.zone === 'battlefield' && (c.types.includes('creature') || c.types.includes('planeswalker') || c.types.includes('battle'));   // 115.4
    if (f.kind === 'spell') return o.zone === 'stack' && !o.ability;
    if (f.kind === 'permanent') return o.zone === 'battlefield' && (!f.group || E.inGroup(g, Object.assign({}, c, { id: o.id, controller: o.controller }), f.group, { src: ctx.src, controller: ctx.controller }));
    if (f.kind === 'card') return o.zone === f.zone && (!f.owner || (f.owner === 'you' ? o.owner === ctx.controller : o.owner !== ctx.controller)) && (!f.group || E.inGroup(g, c, f.group, ctx));
    return false;
  };

  // ---- running an effect ----
  E.doEffect = function* (g, ctx, steps) { for (const s of steps || []) { if (g.over) return; yield* E.step(g, ctx, s); } };

  E.step = function* (g, ctx, s) {
    const A = E.ACTIONS[s.t]; if (!A) throw E.fail('no game action "' + s.t + '"');
    yield* A(g, ctx, s);
  };

  E.ACTIONS = {
    damage: function* (g, ctx, s) {
      const n = E.quantity(g, ctx, s.n), from = ctx.src;
      if (s.divided) { const split = (ctx.divide || {})[s.to.target] || []; for (const d of split) if (E.refs(g, ctx, s.to).some(r => same(r, d.ref))) yield* E.dealDamage(g, from, d.ref, d.n, {}); return; }
      for (const r of E.refs(g, ctx, s.to)) yield* E.dealDamage(g, from, r, n, {});
    },
    counter: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.what)) yield* E.counterSpell(g, r.obj, ctx); },
    bounce: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.what)) if (r.obj != null && g.obj[r.obj]) yield* E.move(g, r.obj, 'hand', { cause: ctx.src }); },
    tap: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.what)) { const o = g.obj[r.obj]; if (o && !o.tapped) { o.tapped = true; E.logEvent(g, { type: 'tap', id: o.id }); } } },
    untap: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.what)) { const o = g.obj[r.obj]; if (o && o.tapped) { o.tapped = false; E.logEvent(g, { type: 'untap', id: o.id }); } } },
    draw: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) yield* E.draw(g, p, E.quantity(g, ctx, s.n)); },
    destroy: function* (g, ctx, s) {
      const rs = E.refs(g, ctx, s.what), ids = [];
      for (const r of rs) { const o = g.obj[r.obj]; if (o && o.zone === 'battlefield' && !E.hasKeyword(E.chars(g, o.id), 'indestructible')) ids.push(o.id); }   // 702.12b
      const moved = yield* E.moveTogether(g, ids, 'graveyard', { cause: ctx.src, destroy: true, noRegen: !!s.noRegen });   // 701.8; "can't be regenerated" (701.19)
      if (s.bind) ctx.bound[s.bind] = moved.map(id => ({ obj: id }));
    },
    exile: function* (g, ctx, s) { const ids = E.refs(g, ctx, s.what).map(r => r.obj).filter(id => id != null && g.obj[id]); yield* E.moveTogether(g, ids, 'exile', { cause: ctx.src }); },
    exileGraveyards: function* (g, ctx, s) {
      const whose = s.whose === 'all' ? g.players.map(p => p.id) : E.players(g, ctx, s.whose);
      yield* E.moveTogether(g, [].concat(...whose.map(p => g.players[p].zones.graveyard.slice())), 'exile', { cause: ctx.src });
    },
    gainLife: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) E.gainLife(g, p, E.quantity(g, ctx, s.n)); },
    loseLife: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) E.loseLife(g, p, E.quantity(g, ctx, s.n)); },
    addMana: function* (g, ctx, s) {
      if (s.mana) E.addMana(g, ctx.controller, s.mana, ctx.src);
      else { const n = E.quantity(g, ctx, s.amount); if (n > 0) E.addMana(g, ctx.controller, Array(n).fill(s.kind), ctx.src); }
    },
    revealHand: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) { const ids = g.players[p].zones.hand.slice(); E.reveal(g, ids, p); ctx.bound.revealed = ids.map(id => ({ obj: id })); ctx.bound.thatPlayer = [{ player: p }]; } },
    // "You choose a nonland card from it." The chooser is named on the request (who), so the right player is asked.
    chooseCard: function* (g, ctx, s) {
      const chooser = E.players(g, ctx, s.chooser)[0], owner = E.players(g, ctx, s.fromHandOf)[0];
      if (chooser == null || owner == null) return;
      const pool = g.players[owner].zones.hand.filter(id => !s.group || E.inGroup(g, E.chars(g, id), s.group, ctx));
      ctx.bound[s.bind] = [];
      if (!pool.length) return;
      const pick = yield { who: chooser, type: 'chooseCards', from: pool, min: s.min != null ? s.min : 1, max: s.max != null ? s.max : 1, why: s.why || 'choose' };
      ctx.bound[s.bind] = checkPick(pick, pool, s.min != null ? s.min : 1, s.max != null ? s.max : 1).map(id => ({ obj: id }));
    },
    discard: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.what)) if (g.obj[r.obj] && g.obj[r.obj].zone === 'hand') { const o = g.obj[r.obj]; const nid = yield* E.move(g, r.obj, 'graveyard', { cause: ctx.src }); E.logEvent(g, { type: 'discard', player: o.owner, newId: nid, card: o.card }); } },
    // "put two cards from your hand on top of your library in any order" (the player picks the cards and the order, 401.4)
    handToLibrary: function* (g, ctx, s) {
      for (const p of E.players(g, ctx, s.who)) {
        const hand = g.players[p].zones.hand.slice(), n = Math.min(E.quantity(g, ctx, s.n), hand.length); if (!n) continue;
        const pick = checkPick(yield { who: p, type: 'chooseCards', from: hand, min: n, max: n, ordered: true, why: 'put on top of your library, the first one on top' }, hand, n, n);
        for (let i = pick.length - 1; i >= 0; i--) yield* E.move(g, pick[i], 'library', { position: s.where === 'bottom' ? 'bottom' : 'top', cause: ctx.src });
      }
    },
    modal: function* (g, ctx, s) { for (const i of (ctx.modes || []).slice().sort((a, b) => a - b)) yield* E.doEffect(g, ctx, s.modes[i]); },   // the chosen modes, in the order they're printed
    may: function* (g, ctx, s) {
      const who = E.players(g, ctx, s.who || 'you')[0];
      const yes = yield { who, type: 'yesNo', why: s.why || 'may' };
      if (yes) yield* E.doEffect(g, ctx, s.body);
    },
    // "X unless that player pays {1}": the player who may pay decides first (118.12a).
    unless: function* (g, ctx, s) {
      const payer = E.players(g, ctx, s.payer)[0];
      let paid = false;
      if (payer != null) {
        const ans = yield { who: payer, type: 'payOptional', cost: s.cost.mana, why: 'pay ' + s.cost.mana.map(x => '{' + x + '}').join('') + ' or not' };
        if (ans && ans.pay) paid = yield* E.payManaNow(g, payer, s.cost.mana, ans);
      }
      if (!paid) yield* E.doEffect(g, ctx, s.body);
    },
    // A delayed triggered ability (603.7): made now, with what this effect remembers, and it triggers once.
    delayed: function* (g, ctx, s) {
      g.delayed.push({ id: 'd' + (++g.seq), trigger: Object.assign({}, s.trigger, { afterTurn: g.turn.n, afterStepIndex: g.turn.stepIndex }), effect: s.body, controller: ctx.controller, src: ctx.src, srcLki: ctx.srcLki,
        targets: E.clone(ctx.targets || {}), bound: E.clone(ctx.bound || {}), madeTurn: g.turn.n });
    },
    putCounters: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.on)) if (r.obj != null && g.obj[r.obj]) yield* E.putCounters(g, r.obj, s.kind, E.quantity(g, ctx, s.n), ctx.controller); },
    createToken: function* (g, ctx, s) { yield* E.createTokens(g, ctx.controller, s.token, E.quantity(g, ctx, s.n)); },
    sacrificeSelf: function* (g, ctx, s) { const o = g.obj[ctx.src]; if (o && o.zone === 'battlefield') yield* E.move(g, o.id, 'graveyard', { cause: ctx.src, sacrifice: true }); }
  };

  const same = (a, b) => (a.obj != null ? a.obj === b.obj : a.player === b.player);
  E.sameRef = same;
  function checkPick(pick, pool, min, max) {
    const ids = (pick || []).filter(id => pool.includes(id));
    if (new Set(ids).size !== ids.length || ids.length < Math.min(min, pool.length) || ids.length > max) throw E.fail('that choice isn\'t allowed (' + JSON.stringify(pick) + ')');
    return ids;
  }
  E.checkPick = checkPick;

  // ---- the actions themselves ----

  // Damage (120). Damage to a player is life loss, to a planeswalker removes loyalty, to a creature is marked on it. Lifelink: 702.15b.
  E.dealDamage = function* (g, srcId, ref, n, opts) {
    if (n <= 0) return;
    const src = E.lookup(g, srcId), sc = src ? src.chars : null;
    let ev = { type: 'damage', src: srcId, srcController: src ? src.controller : null, to: ref, n, combat: !!opts.combat };
    ev = yield* E.replaceEvent(g, ev); if (!ev || ev.n <= 0) return;
    if (ref.player != null) E.loseLife(g, ref.player, ev.n, true);
    else {
      const o = g.obj[ref.obj]; if (!o || o.zone !== 'battlefield') return;
      const c = E.chars(g, o.id);
      if (c.types.includes('planeswalker')) o.counters.loyalty = Math.max(0, (o.counters.loyalty || 0) - ev.n);
      if (c.types.includes('creature')) { o.damage += ev.n; if (sc && E.hasKeyword(sc, 'deathtouch')) o.deathtouched = true; }
    }
    E.logEvent(g, Object.assign({}, ev, { type: 'damage' }));
    if (sc && E.hasKeyword(sc, 'lifelink') && src.controller != null) E.gainLife(g, src.controller, ev.n);
  };

  E.gainLife = (g, p, n) => { if (n <= 0) return; g.players[p].life += n; E.logEvent(g, { type: 'lifegain', player: p, n }); };
  E.loseLife = (g, p, n, fromDamage) => { if (n <= 0) return; g.players[p].life -= n; E.logEvent(g, { type: 'lifeloss', player: p, n, fromDamage: !!fromDamage }); };

  // Drawing (121): one card at a time. Drawing from an empty library makes the player lose the next time state-based actions are checked (704.5b).
  E.draw = function* (g, p, n) {
    for (let i = 0; i < n; i++) {
      const lib = g.players[p].zones.library;
      if (!lib.length) { g.players[p].drewFromEmpty = true; E.logEvent(g, { type: 'drawEmpty', player: p }); continue; }
      const nth = E.events(g, 'draw', e => e.player === p).length + 1, inDrawStep = g.turn.step === 'draw' && g.turn.active === p;
      const nid = E.moveRaw(g, lib[0], 'hand', { cause: 'draw' });
      E.logEvent(g, { type: 'draw', player: p, newId: nid, nth, inDrawStep, nthInStep: inDrawStep ? E.events(g, 'draw', e => e.player === p && e.inDrawStep).length + 1 : 0 });
    }
  };

  // Countering (701.6): a spell goes to its owner's graveyard, an ability just stops existing.
  E.counterSpell = function* (g, id, ctx) {
    const o = g.obj[id]; if (!o || o.zone !== 'stack') return;
    E.logEvent(g, { type: 'countered', id, card: o.card, by: ctx && ctx.src });
    if (o.ability) { E.remember(g, id); g.zones.stack.splice(g.zones.stack.indexOf(id), 1); delete g.obj[id]; return; }
    yield* E.move(g, id, 'graveyard', { cause: ctx && ctx.src });
  };

  // Counters (122). Each kind is a name: '+1/+1', 'loyalty', 'charge' ...
  E.putCounters = function* (g, id, kind, n, by, entering) {
    let ev = { type: 'counters', id, kind, n, by, controller: g.obj[id].controller, entering: !!entering };
    ev = yield* E.replaceEvent(g, ev); if (!ev || ev.n <= 0) return;
    const o = g.obj[id]; o.counters[kind] = (o.counters[kind] || 0) + ev.n;
    E.logEvent(g, { type: 'counters', id, kind, n: ev.n, entering: !!entering });
  };

  // Tokens (111). A token's definition is plain data like a card's face.
  E.createTokens = function* (g, p, tokenDef, n) {
    let ev = { type: 'tokens', player: p, token: tokenDef, n };
    ev = yield* E.replaceEvent(g, ev); if (!ev || ev.n <= 0) return [];
    const ids = [];
    for (let i = 0; i < ev.n; i++) {
      const id = E.makeObject(g, { card: null, token: ev.token, owner: p, zone: 'battlefield' });
      ids.push(id); E.logEvent(g, { type: 'move', from: null, to: 'battlefield', newId: id, created: true, owner: p, controller: p, token: true });
    }
    return ids;
  };
})(ENGINE);
