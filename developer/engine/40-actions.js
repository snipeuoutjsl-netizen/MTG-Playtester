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
    if (r.player != null) return [{ player: r.player }];
    if (r === 'you') return [{ player: ctx.controller }];
    if (r === 'eventPlayer') return ctx.event && ctx.event.player != null ? [{ player: ctx.event.player }] : [];
    if (r === 'host') { const o = g.obj[ctx.src] || g.lki[ctx.src]; return o && o.attachedTo ? [o.attachedTo] : []; }   // "enchanted creature", "equipped creature"
    if (r === 'defendingPlayer') return ctx.event && ctx.event.defending != null ? [{ player: ctx.event.defending }] : [];   // 508.5
    if (r === 'sacrificed') return (ctx.sacrificed || []).map(id => ({ obj: id }));   // "the sacrificed creature"
    if (r === 'activePlayer') return [{ player: g.turn.active }];
    if (r === 'eventObject') return ctx.event && ctx.event.objRef ? [ctx.event.objRef] : [];
    if (r === 'eventOld') return ctx.event && ctx.event.oldRef ? [ctx.event.oldRef] : [];   // the object as it was before the event moved it
    if (r.exiledWith) return g.zones.exile.filter(id => g.obj[id].exiledBy === ctx.src && E.inGroup(g, Object.assign({}, E.chars(g, id), { id }), r.exiledWith, ctx)).map(id => ({ obj: id }));   // "exiled with ~" (607.2a)
    if (r === 'eventSource') return ctx.event && ctx.event.srcRef ? [ctx.event.srcRef] : [];
    if (r === 'each opponent') return E.opponents(g, ctx.controller).map(p => ({ player: p }));
    if (r === 'each player') return E.apnap(g).map(p => ({ player: p }));
    if (r.target) return (ctx.legal || ctx.targets || {})[r.target] || [];
    if (r.inGraveyards) return [].concat(...g.players.filter(p => !r.whose || p.id === ctx.controller).map(p => p.zones.graveyard)).filter(id => E.inGroup(g, Object.assign({}, E.chars(g, id), { id }), r.inGraveyards, ctx)).map(id => ({ obj: id }));   // "all cards that are black or red from all graveyards"
    if (r.bound) return ctx.bound && ctx.bound[r.bound] ? ctx.bound[r.bound] : [];
    if (r.ownerOf) return E.refs(g, ctx, r.ownerOf).map(x => { const l = x.obj != null ? E.lookup(g, x.obj) : null; return l ? { player: l.owner } : x; });
    if (r === 'thatPlayer') return ctx.thatPlayer != null ? [{ player: ctx.thatPlayer }] : [];   // the one being asked, in "each opponent may ..."
    // "its controller" of something that died: who controlled it last on the battlefield (608.2h)
    if (r.controllerOf === 'eventObject' && ctx.event && ctx.event.oldRef) { const l = g.lki[ctx.event.oldRef.obj]; if (l && l.zone === 'battlefield') return [{ player: l.controller }]; }
    if (r.controllerOf) return E.refs(g, ctx, r.controllerOf).map(x => { const l = x.obj != null ? E.lookup(g, x.obj) : null; return l ? { player: l.controller } : x; });
    if (r.all) {   // a group; an amount in it such as "mana value X or less" is fixed now (608.2h)
      const all = E.allChars(g), grp = E.fixGroup(g, ctx, r.all); if (!grp) return [];
      return E.permanents(g).filter(o => E.inGroup(g, Object.assign({}, all[o.id], { id: o.id, controller: o.controller }), grp, { src: ctx.src, controller: ctx.controller }, all)).map(o => ({ obj: o.id }));
    }
    throw E.fail('unknown reference ' + JSON.stringify(r));
  };
  // Amounts and players a group names ("mana value X or less", "that player controls") as they are now. null: that player isn't there.
  E.fixGroup = (g, ctx, group) => {
    const grp = Object.assign({}, group);
    for (const k of ['manaValueMax', 'manaValueMin', 'manaValueEq', 'powerMax', 'powerMin']) if (grp[k] != null && typeof grp[k] === 'object') grp[k] = E.quantity(g, ctx, grp[k]);
    if (grp.controllerIs != null && typeof grp.controllerIs !== 'number') { const p = E.players(g, ctx, grp.controllerIs)[0]; if (p == null) return null; grp.controllerIs = p; }   // "each creature target player controls"
    return grp;
  };
  // A cost paid while something resolves, with its {X} as the number it is by then (107.3). {0} when nothing is left to pay.
  const xIn = (mana, x) => { const c = E.withX(mana, x); return c.length ? c : ['0']; };
  E.players = (g, ctx, r) => E.refs(g, ctx, r).filter(x => x.player != null).map(x => x.player);
  // For "that spell's" or "its" when the object may have moved: the object now, or its last known information (608.2h).
  E.refsKnown = (g, ctx, r) => { if (r && r.target) return ((ctx.targets || {})[r.target] || []); return E.refs(g, ctx, r); };

  // 400.7j: when an effect moves an object to a public zone, later parts of the same effect can find the new object.
  // (Information such as "its power" still comes from the object as it last was, 608.2h.)
  E.follow = (g, ctx, id) => {
    for (let n = 0; n < 20 && !g.obj[id]; n++) {
      let found = null;
      for (let k = g.log.length - 1; k >= 0 && g.log[k].seq > (ctx.startSeq || 0); k--) { const e = g.log[k]; if (e.type === 'move' && e.oldId === id) { found = e; break; } }
      if (!found || !E.PUBLIC_ZONES.includes(found.to)) return id;
      id = found.newId;
    }
    return id;
  };
  const objIds = (g, ctx, r) => E.refs(g, ctx, r).filter(x => x.obj != null).map(x => E.follow(g, ctx, x.obj)).filter(id => g.obj[id]);

  // ---- quantities ----
  E.quantity = (g, ctx, q) => {
    if (typeof q === 'number') return q;
    if (q == null) return 0;
    if (q.x) return ctx.x || 0;
    if (q.plus) return E.quantity(g, ctx, q.plus[0]) + q.plus[1];
    if (q.powerOf || q.manaValueOf || q.toughnessOf) {
      const of = q.powerOf || q.manaValueOf || q.toughnessOf, r = E.refsKnown(g, ctx, of)[0]; if (!r || r.obj == null) return 0;
      // "When ~ dies, ... its power": as it last was on the battlefield, not the card in the graveyard (608.2h)
      const old = of === 'eventObject' && ctx.event && ctx.event.oldRef ? g.lki[ctx.event.oldRef.obj] : null, l = old && old.zone === 'battlefield' ? old : E.lookup(g, r.obj); if (!l) return 0;
      const v = q.powerOf ? l.chars.power : q.toughnessOf ? l.chars.toughness : l.chars.manaValue;
      return v || 0;
    }
    if (q.cardTypesInGraveyards) {   // "the number of card types among cards in all graveyards"
      const set = new Set();
      for (const p of g.players) for (const id of p.zones.graveyard) for (const t of E.baseChars(g, g.obj[id]).types) set.add(t);
      return set.size;
    }
    if (q.half) return Math.floor(E.quantity(g, ctx, q.half) / 2);   // "half X, rounded down"
    if (q.times) return q.times[0] * E.quantity(g, ctx, q.times[1]);   // "2 life for each ..."
    if (E.QUANTITIES) for (const k in q) if (E.QUANTITIES[k]) return E.QUANTITIES[k](g, ctx, q);
    if (q.handSize) return g.players[ctx.controller].zones.hand.length;
    if (q.opponents) return E.opponents(g, ctx.controller).length;
    if (q.sacrificed) return E.events(g, 'sacrifice', e => e.player === ctx.controller).length;   // "the number of permanents you've sacrificed this turn"
    if (q.countersOf) { const r = E.refsKnown(g, ctx, q.countersOf)[0], l = r && r.obj != null ? g.obj[r.obj] || g.lki[r.obj] : null; return l ? l.counters[q.kind] || 0 : 0; }
    if (q.twice) return 2 * E.quantity(g, ctx, q.twice);
    if (q.graveyardTypes) { const set = new Set(); for (const id of g.players[ctx.controller].zones.graveyard) for (const t of E.baseChars(g, g.obj[id]).types) set.add(t); return set.size; }
    if (q.countersOnSelf) { const o = g.obj[ctx.src] || g.lki[ctx.src]; return o ? o.counters[q.countersOnSelf] || 0 : 0; }
    if (q.count && q.count.all && ctx.w && (o => !o || o.zone === 'battlefield')(g.obj[ctx.src])) return Object.values(ctx.w).filter(c => E.inGroup(g, c, q.count.all, ctx, ctx.w)).length;   // counted while the layers are being applied
    if (q.count) return E.refs(g, ctx, q.count).length;
    if (q.countIn) return (ctx.bound[q.countIn] || []).filter(r => { const l = E.lookup(g, r.obj); return l && E.inGroup(g, l.chars, q.group, ctx); }).length;   // "for each nonland card discarded this way"
    if (q.exiledFromHand) return ctx.exiledFromHand || 0;
    if (q.per) return Math.floor(E.quantity(g, ctx, q.per[0]) / q.per[1]);   // "for every seven ..."
    if (q.graveyardSize) return g.players[ctx.controller].zones.graveyard.length;
    // "each land your opponents control that could produce {C}" (106.7): what its mana abilities would add, whatever they cost or whether they can be activated
    if (q.couldProduce) {
      return E.refs(g, ctx, q.among).filter(r => E.couldProduce(g, g.obj[r.obj]).has(q.couldProduce)).length;
    }
    // Devotion (700.5): mana symbols of the color among the mana costs of permanents the player controls; hybrid and Phyrexian symbols count.
    if (q.devotion) { let n = 0; const all = E.allChars(g); for (const o of E.permanents(g)) if (o.controller === ctx.controller) for (const sym of all[o.id].cost || []) if (q.devotion.some(c => sym.split('/').includes(c))) n++; return n; }
    if (q.librarySize) { const p = E.players(g, ctx, q.librarySize)[0]; return p == null ? 0 : g.players[p].zones.library.length; }
    // "for each instant and sorcery card exiled with it": the cards exiled to pay for the spell this permanent was (400.7d, 400.7j), still in exile
    if (q.exiledWith) { const o = g.obj[ctx.src]; return ((o && o.cast && o.cast.exiled) || []).filter(id => g.obj[id] && g.obj[id].zone === 'exile' && E.inGroup(g, E.chars(g, id), q.exiledWith, ctx)).length; }
    if (q.commanderCasts) return (g.players[ctx.controller].commanders || []).reduce((n, c) => n + c.casts, 0);   // both commanders count (702.124e)
    if (q.replicated) { const l = E.lookup(g, ctx.src); return (l && l.cast && l.cast.replicated) || 0; }
    if (q.energyPaid) return ctx.energyPaid || 0;
    if (q.colorsSpent) { const l = E.lookup(g, ctx.src), sp = (l && l.cast && l.cast.spent) || {}; return E.COLORS.filter(c => sp[c] > 0).length; }   // converge: colors of mana, not colorless
    throw E.fail('unknown quantity ' + JSON.stringify(q));
  };

  // ---- targets (115) ----
  // Can `ref` be a target of `spec` for this source? Checked when targets are chosen (601.2c) and again on resolution (608.2b).
  E.targetLegal = (g, spec, ref, ctx) => E.steady(g, () => targetLegal(g, spec, ref, ctx));
  const targetLegal = (g, spec, ref, ctx) => {
    const f = spec.filter.group ? Object.assign({}, spec.filter, { group: E.fixGroup(g, ctx, spec.filter.group) }) : spec.filter; if (spec.filter.group && !f.group) return false;
    if (ref.player != null) {
      const p = g.players[ref.player]; if (!p || p.lost) return false;
      if (E.hasProtection(g, ref, ctx)) return false;   // 702.16b
      if (f.kind === 'any' || f.kind === 'player' || f.kind === 'playerOrPlaneswalker') return !(f.opponent && ref.player === ctx.controller);
      return false;
    }
    const o = g.obj[ref.obj]; if (!o || o.phasedOut) return false;   // 702.26b
    const c = E.chars(g, o.id);
    if (o.zone === 'battlefield' && E.hasProtection(g, ref, ctx)) return false;   // 702.16b
    if (o.zone === 'battlefield' && o.controller !== ctx.controller && E.hasKeyword(c, 'hexproof')) return false;   // 702.11b
    if (o.zone === 'battlefield' && E.hasKeyword(c, 'shroud')) return false;   // 702.18a
    if (f.kind === 'any') return o.zone === 'battlefield' && (c.types.includes('creature') || c.types.includes('planeswalker') || c.types.includes('battle'));   // 115.4
    if (f.kind === 'playerOrPlaneswalker') return o.zone === 'battlefield' && c.types.includes('planeswalker');
    if (f.kind === 'spell') return o.zone === 'stack' && !o.ability && (!f.group || E.inGroup(g, Object.assign({}, c, { id: o.id, controller: o.controller }), f.group, { src: ctx.src, controller: ctx.controller }));
    // "target instant spell, sorcery spell, or triggered ability"
    if (f.kind === 'stack' && f.single && [].concat(...Object.values(o.targets || {})).length !== 1) return false;   // "with a single target"
    if (f.kind === 'stack') return o.zone === 'stack' && (o.ability ? (f.ability || []).includes(o.ability.kind) : !!f.spells && E.inGroup(g, Object.assign({}, c, { id: o.id, controller: o.controller }), f.spells, { src: ctx.src, controller: ctx.controller }));
    if (f.kind === 'spellOrPermanent') return (o.zone === 'battlefield' || (o.zone === 'stack' && !o.ability)) && (!f.group || E.inGroup(g, Object.assign({}, c, { id: o.id, controller: o.controller }), f.group, { src: ctx.src, controller: ctx.controller }));
    if (f.kind === 'permanent') return o.zone === 'battlefield' && (!f.group || E.inGroup(g, Object.assign({}, c, { id: o.id, controller: o.controller }), f.group, { src: ctx.src, controller: ctx.controller }));
    if (f.kind === 'card') return o.zone === f.zone && !o.token && (!f.owner || (f.owner === 'you' ? o.owner === ctx.controller : o.owner !== ctx.controller)) && (!f.group || E.inGroup(g, c, f.group, ctx));
    return false;
  };

  // ---- running an effect ----
  // ctx.rest is what is still to come, so whoever answers a choice can work out where each answer leads.
  E.CAN_START = {};   // what "you may ..." needs before it is worth asking (45-more-actions.js)
  E.doEffect = function* (g, ctx, steps) {
    const list = steps || [], outer = ctx.rest || [];
    for (let i = 0; i < list.length && !g.over; i++) { ctx.rest = list.slice(i + 1).concat(outer); yield* E.step(g, ctx, list[i]); }
    ctx.rest = outer;
  };

  E.step = function* (g, ctx, s) {
    const A = E.ACTIONS[s.t]; if (!A) throw E.fail('no game action "' + s.t + '"');
    // A choice made while an effect is carried out says which part of which effect it belongs to (at).
    const it = A(g, ctx, s); let r = it.next();
    while (!r.done) { if (r.value && !r.value.at) r.value.at = { ctx, step: s }; r = it.next(yield r.value); }
  };

  E.ACTIONS = {
    damage: function* (g, ctx, s) {
      const n = E.quantity(g, ctx, s.n), from = s.from ? (E.refsKnown(g, ctx, s.from)[0] || {}).obj : ctx.src; if (from == null) return;   // "target creature you control deals damage equal to its power to ..."
      if (s.divided) { const split = (ctx.divide || {})[s.to.target] || []; for (const d of split) if (E.refs(g, ctx, s.to).some(r => same(r, d.ref))) yield* E.dealDamage(g, from, d.ref, d.n, {}); return; }
      for (const r of E.refs(g, ctx, s.to)) yield* E.dealDamage(g, from, r, n, {});
    },
    counter: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.what)) yield* E.counterSpell(g, r.obj, ctx, { exileInstead: !!s.exileInstead }); },
    bounce: function* (g, ctx, s) { const back = (yield* E.moveTogether(g, objIds(g, ctx, s.what).filter(id => ['battlefield', 'graveyard', 'exile', 'stack'].includes(g.obj[id].zone)), 'hand', { cause: ctx.src })).filter(id => id != null).map(id => ({ obj: id })); ctx.bound.returned = back; if (s.setsDid) ctx.did = back.length > 0; },
    tap: function* (g, ctx, s) { if (s.setsDid) ctx.did = false; for (const r of E.refs(g, ctx, s.what)) { const o = g.obj[r.obj]; if (o && !o.tapped) { o.tapped = true; if (s.setsDid) ctx.did = true; E.logEvent(g, { type: 'tap', id: o.id }); } } },
    untap: function* (g, ctx, s) { for (const id of objIds(g, ctx, s.what)) E.untap(g, id); },
    // Attaching an Equipment (or Aura) (701.3)
    attach: function* (g, ctx, s) { const t = E.refs(g, ctx, s.to).find(r => r.obj != null); if (s.setsDid) ctx.did = false; if (t) for (const id of objIds(g, ctx, s.what)) { E.attach(g, id, t); if (s.setsDid && (g.obj[id].attachedTo || {}).obj === t.obj) ctx.did = true; } },
    // "remove a counter from ~", "remove a +1/+1 counter from ~": with no kind named, the player picks one of the kinds there
    removeCounters: function* (g, ctx, s) {
      ctx.did = false;
      for (const id of objIds(g, ctx, s.what)) {
        const kinds = Object.keys(g.obj[id].counters).filter(k => g.obj[id].counters[k] > 0 && (!s.kind || k === s.kind)); if (!kinds.length) continue;
        const k = kinds.length === 1 ? kinds[0] : yield { who: ctx.controller, type: 'chooseOption', options: kinds, why: 'the counter to remove', id }; if (!kinds.includes(k)) throw E.fail('choose one of its counters');
        E.removeCounters(g, id, k, s.n || 1); ctx.did = true;
      }
    },
    // "When you do, ...": a reflexive triggered ability (603.12), whose targets are chosen as it goes on the stack. It remembers what this effect knows.
    reflexive: function* (g, ctx, s) {
      const does = s.cond ? E.condition(g, ctx, s.cond) : ctx.did;
      const times = !does ? 0 : s.perToken ? (ctx.bound.created || []).length : 1;   // "create a token. When you do": once for each token made (Ajani, Nacatl Avenger's ruling); "create two tokens. When you do": once
      if (s.ability.ifCond && !E.condition(g, ctx, s.ability.ifCond)) return;   // an "if" right after "When you do," is checked as it would trigger (603.4)
      const before = {}; for (const id of Object.keys(ctx.targets || {})) before['was_' + id] = ((ctx.legal || ctx.targets)[id] || []).map(r => (r.obj != null ? { obj: E.follow(g, ctx, r.obj) } : r));   // the targets chosen before, wherever they are now
      for (let k = 0; k < times; k++) g.pending.push({ src: ctx.src, controller: ctx.controller, ability: E.clone(s.ability), event: ctx.event, srcLki: ctx.srcLki || E.lookup(g, ctx.src), bound: Object.assign(E.clone(ctx.bound || {}), before), x: ctx.x });
    },
    // "you may pay {E}{E}{E}" (107.14)
    mayPayEnergy: function* (g, ctx, s) {
      const pl = g.players[ctx.controller]; ctx.did = false; if ((pl.energy || 0) < s.n) return;
      if (yield { who: pl.id, type: 'yesNo', why: 'pay ' + '{E}'.repeat(s.n) }) { pl.energy -= s.n; ctx.did = true; E.logEvent(g, { type: 'energy', player: pl.id, n: -s.n }); }
    },
    // "~ becomes prepared" (723.3a)
    prepare: function* (g, ctx, s) { for (const id of objIds(g, ctx, s.what)) E.prepare(g, id); },
    // "exile eight cards from your graveyard": all of them or none
    exileFromYours: function* (g, ctx, s) { const pool = g.players[ctx.controller].zones.graveyard.slice(); ctx.did = false; if (pool.length < s.n) return; yield* E.moveTogether(g, checkPick(yield { who: ctx.controller, type: 'chooseCards', from: pool, min: s.n, max: s.n, why: 'exile from your graveyard' }, pool, s.n, s.n), 'exile', { cause: ctx.src }); ctx.did = true; },
    // "Each opponent chooses an artifact, a creature, ... from among the nonland permanents they control, then sacrifices the rest." In turn order, each knowing the choices before
    // theirs; one permanent can be chosen for more than one of its types; then everything not chosen is sacrificed at the same time.
    keepOneOfEach: function* (g, ctx, s) {
      const who = E.players(g, ctx, s.who), rest = [];
      for (const p of E.apnap(g).filter(x => who.includes(x))) {
        const all = E.allChars(g), mine = E.permanents(g).filter(o => o.controller === p && E.inGroup(g, Object.assign({}, all[o.id], { id: o.id, controller: p }), s.group, ctx, all)).map(o => o.id), keep = new Set();
        for (const t of s.types) { const pool = mine.filter(id => all[id].types.includes(t)); if (pool.length) keep.add(checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'keep: ' + t, keepType: t }, pool, 1, 1)[0]); }
        rest.push(...mine.filter(id => !keep.has(id)).map(id => ({ id, p })));
      }
      yield* E.moveTogether(g, rest.map(x => x.id), 'graveyard', { cause: ctx.src }); for (const x of rest) E.logEvent(g, { type: 'sacrifice', player: x.p, oldId: x.id });
    },
    // Adapt N (701.46a)
    adapt: function* (g, ctx, s) { const o = g.obj[ctx.src]; if (o && o.zone === 'battlefield' && !(o.counters['+1/+1'] > 0)) yield* E.putCounters(g, o.id, '+1/+1', s.n, ctx.controller); },
    // Earthbend N (701.66a): the land is a 0/0 creature with haste too, for as long as it's there (611.2a), and comes back tapped when it dies or is exiled
    earthbend: function* (g, ctx, s) {
      for (const r of E.refs(g, ctx, s.what)) {
        const o = g.obj[r.obj]; if (!o || o.zone !== 'battlefield') continue; const ts = ++g.ts, base = { ids: [o.id], duration: null, ts, src: ctx.src, controller: ctx.controller };
        g.effects.push(Object.assign({}, base, { layer: '4', op: { addTypes: ['creature'] } }), Object.assign({}, base, { layer: '6', op: { addAbilities: [{ kind: 'keyword', name: 'haste' }] } }), Object.assign({}, base, { layer: '7b', op: { pt: [0, 0] } }));
        yield* E.putCounters(g, o.id, '+1/+1', s.n, ctx.controller);
        g.delayed.push({ id: 'd' + (++g.seq), createdSeq: g.seq, trigger: { on: 'leaves', obj: o.id, to: ['graveyard', 'exile'] }, effect: [{ t: 'putOntoBattlefield', what: 'eventObject', under: 'you', tapped: true }], controller: ctx.controller, src: ctx.src, srcLki: ctx.srcLki, targets: {}, bound: {}, madeTurn: g.turn.n });
      }
    },
    // "Its owner puts it on their choice of the top or bottom of their library."
    topOrBottom: function* (g, ctx, s) {
      for (const id of objIds(g, ctx, s.what)) { const o = g.obj[id], k = yield { who: o.owner, type: 'chooseOption', options: ['top', 'bottom'], why: 'where it goes in your library', id }; if (k !== 'top' && k !== 'bottom') throw E.fail('choose top or bottom'); yield* E.move(g, id, 'library', { position: k, cause: ctx.src }); }
    },
    // "put a creature card exiled with ~ onto the battlefield": its controller picks one as it resolves
    chooseExiled: function* (g, ctx, s) { const pool = E.refs(g, ctx, { exiledWith: s.group }).map(r => r.obj); ctx.bound[s.bind] = pool.length ? checkPick(yield { who: ctx.controller, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'put onto the battlefield' }, pool, 1, 1).map(id => ({ obj: id })) : []; },
    // "After this phase, there is an additional combat phase." (500.8)
    extraPhase: function* (g, ctx, s) { (g.extraPhases = g.extraPhases || []).push({ after: g.turn.phase, phases: s.phases.slice() }); },
    draw: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) yield* E.draw(g, p, E.quantity(g, ctx, s.n)); },
    destroy: function* (g, ctx, s) {
      const rs = E.refs(g, ctx, s.what), ids = [];
      for (const r of rs) { const o = g.obj[r.obj]; if (o && o.zone === 'battlefield' && !E.hasKeyword(E.chars(g, o.id), 'indestructible')) ids.push(o.id); }   // 702.12b
      const moved = yield* E.moveTogether(g, ids, 'graveyard', { cause: ctx.src, destroy: true, noRegen: !!s.noRegen });   // 701.8; "can't be regenerated" (701.19)
      if (s.bind) ctx.bound[s.bind] = moved.map(id => ({ obj: id }));
    },
    exile: function* (g, ctx, s) {
      let ids = objIds(g, ctx, s.what);
      // 610.3a-b: "exile ... until <event>": if the event already happened after this was cast or triggered, the object doesn't move.
      if (s.until && E.untilAlreadyHappened(g, ctx, s.until)) ids = [];
      const moved = yield* E.moveTogether(g, ids, 'exile', { cause: ctx.src });
      for (const id of moved) if (g.obj[id] && g.obj[id].zone === 'exile') g.obj[id].exiledBy = ctx.src;   // for "exiled with ~"
      if (s.until) for (const id of moved) if (g.obj[id] && g.obj[id].zone === 'exile') g.untils.push({ id, event: s.until.leavesSelf ? { leaves: ctx.src } : s.until, controller: ctx.controller, returnTo: 'battlefield' });
      if (s.bind) ctx.bound[s.bind] = moved.filter(id => g.obj[id]).map(id => ({ obj: id }));
      if (s.setsDid) ctx.did = moved.some(id => id != null);   // for "If you do" (608.2c)
    },
    exileGraveyards: function* (g, ctx, s) {
      const whose = s.whose === 'all' ? g.players.map(p => p.id) : E.players(g, ctx, s.whose);
      yield* E.moveTogether(g, [].concat(...whose.map(p => g.players[p].zones.graveyard.slice())), 'exile', { cause: ctx.src });
    },
    gainLife: function* (g, ctx, s) { const n = E.quantity(g, ctx, s.n); for (const p of E.players(g, ctx, s.who)) E.gainLife(g, p, n); },
    loseLife: function* (g, ctx, s) { let sum = 0; for (const p of E.players(g, ctx, s.who)) { const was = g.players[p].life; E.loseLife(g, p, E.quantity(g, ctx, s.n)); sum += was - g.players[p].life; } ctx.lifeLost = sum; },   // "the life lost this way"

    addMana: function* (g, ctx, s) {
      if (s.mana) E.addMana(g, ctx.controller, s.mana, ctx.src, s.spec);
      else if (s.oneOf && Array.isArray(s.oneOf[0])) {   // "Add {U}{U}, {U}{R}, or {R}{R}."
        const names = s.oneOf.map(x => x.join('')); let c = ctx.manaChoice; if (!names.includes(c)) { const show = s.oneOf.map(x => x.map(k => '{' + k + '}').join('')), pick = yield { who: ctx.controller, type: 'chooseOption', options: show, why: 'the mana it adds', mana: true }; c = names[show.indexOf(pick)]; }
        if (c == null) throw E.fail('choose the mana it adds'); E.addMana(g, ctx.controller, s.oneOf[names.indexOf(c)], ctx.src, s.spec);
      }
      else if (s.eachColor) { const l = E.anyColors(g, ctx.controller, { from: s.eachColor }, ctx.src); if (l.length) E.addMana(g, ctx.controller, l, ctx.src, s.spec); }   // "For each color among permanents you control, add one mana of that color."
      else if (s.chooseColor) {   // "Choose a color. Add an amount of mana of that color equal to ..."
        const c = E.COLORS.includes(ctx.manaChoice) ? ctx.manaChoice : yield { who: ctx.controller, type: 'chooseColor', options: E.COLORS.slice(), why: 'the color of the mana' }; if (!E.COLORS.includes(c)) throw E.fail('choose a color');
        const n = E.quantity(g, ctx, s.chooseColor.devotion ? { devotion: [c] } : s.chooseColor); if (n > 0) E.addMana(g, ctx.controller, Array(n).fill(c), ctx.src, s.spec);
      }
      else if (s.anyColor && s.same) {   // "Add three mana of any one color."
        const n = E.quantity(g, ctx, s.anyColor), can = E.anyColors(g, ctx.controller, s, ctx.src); if (n <= 0 || !can.length) return;
        const c = can.includes(ctx.manaChoice) ? ctx.manaChoice : can.length === 1 ? can[0] : yield { who: ctx.controller, type: 'chooseColor', options: can.slice(), why: 'the color of the mana' }; if (!can.includes(c)) throw E.fail('choose one of ' + can.join(', '));
        E.addMana(g, ctx.controller, Array(n).fill(c), ctx.src, s.spec);
      }
      else if (s.oneOf) {   // "Add {U} or {B}": its controller picks one as it resolves (106.1, 605.3)
        let c = ctx.manaChoice;
        if (!s.oneOf.includes(c)) c = yield { who: ctx.controller, type: 'chooseColor', options: s.oneOf.slice(), why: 'the mana it adds' };
        if (!s.oneOf.includes(c)) throw E.fail('choose one of ' + s.oneOf.join(' or '));
        E.addMana(g, ctx.controller, [c], ctx.src, s.spec);
      }
      else if (s.anyColor && s.anyColor === 1 && E.anyColors(g, ctx.controller, s, ctx.src).includes(ctx.manaChoice)) E.addMana(g, ctx.controller, [ctx.manaChoice], ctx.src, s.spec);
      else if (s.anyColor) {   // "Add one mana of any color": the player picks the color as the ability resolves (106.1b, 608.2d)
        const can = E.anyColors(g, ctx.controller, s, ctx.src), many = E.quantity(g, ctx, s.anyColor);
        for (let k = 0; k < many && can.length; k++) {
          const c = can.length === 1 ? can[0] : yield { who: ctx.controller, type: 'chooseColor', options: can.slice(), why: 'the color of the mana' };
          if (!can.includes(c)) throw E.fail('choose one of ' + can.join(', '));
          E.addMana(g, ctx.controller, [c], ctx.src, s.spec);
        }
      }
      else { const n = E.quantity(g, ctx, s.amount); if (n > 0) E.addMana(g, ctx.controller, Array(n).fill(s.kind), ctx.src, s.spec); }
    },
    revealHand: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) { const ids = g.players[p].zones.hand.slice(); E.reveal(g, ids, p); ctx.bound.revealed = ids.map(id => ({ obj: id })); ctx.bound.thatPlayer = [{ player: p }]; } },
    // "You choose a nonland card from it." The chooser is named on the request (who), so the right player is asked.
    chooseCard: function* (g, ctx, s) {
      const chooser = E.players(g, ctx, s.chooser)[0], owner = E.players(g, ctx, s.fromHandOf)[0];
      if (s.setsDid) ctx.did = false;
      if (chooser == null || owner == null) return;
      const pool = g.players[owner].zones.hand.filter(id => !s.group || E.inGroup(g, E.chars(g, id), s.group, ctx));
      ctx.bound[s.bind] = [];
      if (!pool.length) return;
      const pick = yield { who: chooser, type: 'chooseCards', from: pool, min: s.min != null ? s.min : 1, max: s.max != null ? s.max : 1, why: s.why || 'choose' };
      ctx.bound[s.bind] = checkPick(pick, pool, s.min != null ? s.min : 1, s.max != null ? s.max : 1).map(id => ({ obj: id }));
      if (s.setsDid) ctx.did = ctx.bound[s.bind].length > 0;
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
      const who = E.players(g, ctx, s.who || 'you')[0], b0 = s.body[0];
      if (who == null || g.players[who].lost) { ctx.did = false; return; }   // "Its controller may ..." with no target chosen, or that player has left: no one to choose (608.2h, 800.4)
      if (b0 && b0.t === 'removeCounters' && !objIds(g, ctx, b0.what).some(id => Object.keys(g.obj[id].counters).some(k => g.obj[id].counters[k] > 0 && (!b0.kind || k === b0.kind)))) { ctx.did = false; return; }   // there's nothing to remove
      if (b0 && b0.t === 'exileFromYours' && g.players[ctx.controller].zones.graveyard.length < b0.n) { ctx.did = false; return; }
      if (b0 && b0.t === 'sacrificeChoose' && !b0.who && !E.sacrificeChoices(g, { id: ctx.src, controller: ctx.controller }, b0.group).length) { ctx.did = false; return; }
      if (b0 && E.CAN_START[b0.t] && !E.CAN_START[b0.t](g, ctx, b0)) { ctx.did = false; return; }   // nothing there to do it with
      if (b0 && b0.t === 'discardChoose' && b0.min && !g.players[who].zones.hand.length) { ctx.did = false; return; }
      const yes = yield { who, type: 'yesNo', why: s.why || 'may' };
      ctx.did = !!yes;   // for "If you do" (608.2c)
      if (yes) yield* E.doEffect(g, ctx, s.body);
    },
    // "X unless that player pays {1}": the player who may pay decides first (118.12a).
    unless: function* (g, ctx, s) {
      const payer = E.players(g, ctx, s.payer)[0];
      let paid = false;
      if (payer != null) {
        if (s.cost.life) paid = E.canPayLife(g, payer, s.cost.life) && !!(yield { who: payer, type: 'yesNo', why: 'pay ' + s.cost.life + ' life', payLife: s.cost.life });   // "unless that player pays 2 life"
        if (s.cost.life && paid) E.payLife(g, payer, s.cost.life);
        const n = s.cost.n != null ? E.quantity(g, ctx, s.cost.n) : ctx.x || 0;   // "unless that player pays {X}, where X is ..."
        if (s.cost.mana) { const cost = xIn(s.cost.mana, n), ans = yield { who: payer, type: 'payOptional', cost, why: 'pay ' + cost.map(x => '{' + x + '}').join('') + ' or not' };
          if (ans && ans.pay) paid = yield* E.payManaNow(g, payer, cost, ans); }
      }
      if (!paid) yield* E.doEffect(g, ctx, s.body);
    },
    // A delayed triggered ability (603.7): made now, with what this effect remembers, and it triggers once.
    delayed: function* (g, ctx, s) {
      // "Return that card ... at the beginning of the next end step": the effect that made it moved the card, so it remembers the new object now (400.7j).
      // If that object later changes zones again, the delayed ability can't find it (400.7).
      const followed = refs => { const out = {}; for (const k in refs || {}) out[k] = refs[k].map(r => (r.obj != null ? { obj: E.follow(g, ctx, r.obj) } : r)); return out; };
      g.delayed.push({ id: 'd' + (++g.seq), createdSeq: g.seq, trigger: Object.assign({}, s.trigger, { afterTurn: g.turn.n, afterStepIndex: g.turn.stepIndex }), effect: frozen(g, ctx, s.body), repeat: s.repeat || null, controller: ctx.controller, src: ctx.src, srcLki: ctx.srcLki,
        targets: followed(ctx.legal || ctx.targets), bound: followed(ctx.bound), madeTurn: g.turn.n });
    },
    putCounters: function* (g, ctx, s) { for (const r of E.refs(g, ctx, s.on)) if (r.obj != null && g.obj[r.obj]) yield* E.putCounters(g, r.obj, s.kind, E.quantity(g, ctx, s.n), ctx.controller); },
    createToken: function* (g, ctx, s) { const whom = s.who ? E.players(g, ctx, s.who) : [ctx.controller], ids = [], n = E.quantity(g, ctx, s.n); for (const who of whom) ids.push(...(yield* E.createTokens(g, who, s.token, n, { tapped: s.tapped, attacking: s.attacking }))); if (s.bind) ctx.bound[s.bind] = ids.map(id => ({ obj: id })); if (s.setsDid) ctx.did = ids.length > 0; },
    // "Create a token that's a copy of <object>, except it has haste" (707.2, 707.9a): the token's printed values are the object's copiable values now.
    createCopyToken: function* (g, ctx, s) {
      if (s.each) {   // "for each token you control that entered this turn, create a token that's a copy of it": which ones is fixed first
        const faces = E.refs(g, ctx, s.of).map(r => E.copiableFace(g, g.obj[r.obj])), made = [], held = [], own = E.startBatch(g);
        for (const f of faces) made.push(...(yield* E.createTokens(g, ctx.controller, { name: f.name, layout: 'token', faces: [f], playable: true, copy: true }, 1, { held })));
        for (const e of held) E.matchTriggers(g, e); E.endBatch(g, own); if (s.bind) ctx.bound[s.bind] = made.map(id => ({ obj: id })); if (s.setsDid) ctx.did = made.length > 0; return;
      }
      const r = E.refs(g, ctx, s.of).find(x => x.obj != null && (g.obj[x.obj] || s.of === 'self' || (s.of === 'eventObject' && ctx.event && ctx.event.oldRef))); if (!r) {   // "~ dies ... a copy of it": as it last existed (608.2h)
        if (s.bind) ctx.bound[s.bind] = []; if (s.setsDid) ctx.did = false; return; }
      const was = s.of === 'eventObject' && ctx.event && ctx.event.oldRef ? g.lki[ctx.event.oldRef.obj] : null;   // "whenever a creature dies, create a copy of it": as it was on the battlefield
      const face = E.copiableFace(g, was && was.zone === 'battlefield' ? was : g.obj[r.obj] || g.lki[r.obj]);
      applyExcept(face, s.except);
      const ids = yield* E.createTokens(g, ctx.controller, { name: face.name, layout: 'token', faces: [face], playable: true, copy: true }, 1);
      if (s.bind) ctx.bound[s.bind] = ids.map(id => ({ obj: id })); if (s.setsDid) ctx.did = ids.length > 0;
    },
    // 701.21a: only the permanent's controller can sacrifice it. "its controller sacrifices it" names that player.
    sacrifice: function* (g, ctx, s) {
      if (s.setsDid) ctx.did = false;
      for (const id of objIds(g, ctx, s.what)) { const o = g.obj[id]; const who = s.byController ? o.controller : ctx.controller; if (o.zone === 'battlefield' && o.controller === who) { yield* E.sacrifice(g, who, id, {}); if (s.setsDid) ctx.did = true; } }
    },
    sacrificeSelf: function* (g, ctx, s) { const o = g.obj[ctx.src]; if (o && o.zone === 'battlefield') yield* E.sacrifice(g, o.controller, o.id, {}); },
    // "Damage can't be prevented this turn." (615.12)
    noPrevent: function* (g, ctx, s) { g.effects.push({ rule: 'noPrevent', duration: 'eot', ts: ++g.ts, src: ctx.src }); },
    // "exile the top card of that player's library" — face up, so everyone sees it (406.3)
    exileTop: function* (g, ctx, s) {
      const out = [];
      for (const p of E.players(g, ctx, s.who)) { const ids = g.players[p].zones.library.slice(0, E.quantity(g, ctx, s.n)); out.push(...(yield* E.moveTogether(g, ids, 'exile', { cause: ctx.src }))); }
      if (s.bind) ctx.bound[s.bind] = out.filter(id => g.obj[id]).map(id => ({ obj: id }));
    },
    // "Until end of turn, you may cast that card." A permission tied to that object: it ends if the card changes zones (400.7).
    permitCast: function* (g, ctx, s) {
      const ids = objIds(g, ctx, s.what); if (!ids.length) return;
      g.permissions.push({ player: ctx.controller, ids, cast: true, play: !!s.play, duration: duration(ctx, s.duration, g), ts: ++g.ts });
    },
    // "<object> gains <ability> until end of turn" (layer 6, 613.1f), on that object only (611.2c).
    grant: function* (g, ctx, s) {
      const ids = objIds(g, ctx, s.what); if (!ids.length) return;
      g.effects.push({ layer: '6', ids, op: { addAbilities: [E.clone(s.ability)] }, duration: duration(ctx, s.duration, g), ts: ++g.ts, src: ctx.src, controller: ctx.controller });
    },
    // A continuous effect from a resolving spell or ability (611.2): the objects it affects are fixed now (611.2c); no duration = for the rest of the game (611.2a).
    continuous: function* (g, ctx, s) {
      if (s.duration === 'whileSelf' && !(g.obj[ctx.src] && g.obj[ctx.src].zone === 'battlefield')) return;   // it had already left: the effect does nothing (611.2b)
      const ids = objIds(g, ctx, s.what).filter(id => g.obj[id].zone === 'battlefield'); if (s.bind) ctx.bound[s.bind] = ids.map(id => ({ obj: id })); if (!ids.length) return;
      const ts = ++g.ts;
      for (const L0 of s.layers) {
        const L = E.clone(L0);   // "+X/+X", "+1/+1 for each ...": the number is worked out once, as this resolves (608.2h)
        if (L.op.times) { const n = E.quantity(g, ctx, L.op.times); L.op = { mod: L.op.mod.map(x => (x ? x * n : 0)) }; }
        if (L.op.modX) { const n = E.quantity(g, ctx, L.op.n != null ? L.op.n : { x: true }); L.op = { mod: L.op.modX.map(x => (x ? x * n : 0)) }; }
        if (L.op.pt) L.op = { pt: L.op.pt.map(x => E.quantity(g, ctx, x)) };
        g.effects.push(Object.assign({ ids, duration: duration(ctx, s.duration, g), ts, src: ctx.src, controller: ctx.controller }, L));
      }
    },
    // 701.12: control of two permanents is exchanged only if the whole exchange can happen; with one controller it does nothing.
    exchangeControl: function* (g, ctx, s) {
      const a = objIds(g, ctx, s.a), b = objIds(g, ctx, s.b);
      if (a.length !== 1 || b.length !== 1) return;
      const oa = g.obj[a[0]], ob = g.obj[b[0]];
      if (oa.zone !== 'battlefield' || ob.zone !== 'battlefield' || oa.controller === ob.controller) return;
      const ca = oa.controller, cb = ob.controller;
      E.setController(g, oa.id, cb); E.setController(g, ob.id, ca);
    },
    // "look at the top N cards of your library" (only that player sees them). "where X is <amount>" fixes X now (608.2h, 611.2d).
    lookTop: function* (g, ctx, s) {
      if (s.defineX) ctx.x = E.quantity(g, ctx, s.defineX);
      const p = E.players(g, ctx, s.who)[0]; if (p == null) return;
      const ids = g.players[p].zones.library.slice(0, Math.max(0, E.quantity(g, ctx, s.n)));
      if (ids.length) E.lookAt(g, ctx.controller, ids);   // the ability's controller looks, at their own library or another player's
      ctx.bound[s.bind] = ids.map(id => ({ obj: id }));
    },
    reveal: function* (g, ctx, s) { const ids = objIds(g, ctx, s.what).filter(id => g.obj[id]); if (ids.length) E.reveal(g, ids, ctx.controller); if (s.bind) ctx.bound[s.bind] = ids.map(id => ({ obj: id })); },
    // "Put up to one of them on top of your library and the rest on the bottom of your library in a random order." The cards stay in the
    // library, so they aren't new objects; the chosen one goes on top, the others under everything in a random order.
    putLooked: function* (g, ctx, s) {
      const p = ctx.controller, lib = g.players[p].zones.library;
      const looked = (ctx.bound[s.from] || []).map(r => r.obj).filter(id => lib.includes(id));
      if (!looked.length) return;
      const top = s.top ? E.checkPick(yield { who: p, type: 'chooseCards', from: looked, min: 0, max: Math.min(s.top, looked.length), why: 'put on top of your library' }, looked, 0, Math.min(s.top, looked.length)) : [];
      const rest = E.shuffle(g, looked.filter(id => !top.includes(id)));
      for (const id of looked) lib.splice(lib.indexOf(id), 1);
      lib.unshift(...top); lib.push(...rest);
      E.logEvent(g, { type: 'arrangeLibrary', player: p, top: top.length, bottom: rest.length });
    },
    if: function* (g, ctx, s) { if (E.condition(g, ctx, s.cond)) yield* E.doEffect(g, ctx, s.body); else if (s.else) yield* E.doEffect(g, ctx, s.else); },   // "... instead" keeps the other effect in else
    // "you may pay {B}. If you do, ..." (the payment is made as the ability resolves; "If you do" means it was paid)
    mayPay: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who || 'you')[0]; let paid = false; ctx.did = false;
      // "you may pay {1} and sacrifice an artifact": one choice, open only to a player who can do both
      if (s.and && p != null && s.and.some(b => (b.t === 'exileFromYours' ? g.players[p].zones.graveyard.length < b.n : !E.sacrificeChoices(g, { id: ctx.src, controller: p }, b.group).length))) return;
      if (p != null) {
        // "you may pay {X}" where nothing has said what X is: the player chooses it as they pay (107.3f), and the rest of the ability uses it
        if (s.mana.includes('X') && ctx.x == null) { const x = yield { who: p, type: 'chooseX', cost: s.mana, why: 'choose X' }; if (!(Number.isInteger(x) && x >= 0)) throw E.fail('X must be a whole number'); ctx.x = x; }
        const cost = xIn(s.mana, ctx.x || 0), ans = yield { who: p, type: 'payOptional', cost, why: 'pay ' + cost.map(x => '{' + x + '}').join('') + ' or not' }; if (ans && ans.pay) paid = yield* E.payManaNow(g, p, cost, ans);
      }
      ctx.did = !!paid; if (paid && s.and) yield* E.doEffect(g, ctx, s.and);
    },
    setX: function* (g, ctx, s) { ctx.x = E.quantity(g, ctx, s.n); },   // "where X is ...", worked out as it resolves (608.2h)
    getEnergy: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) { const n = E.quantity(g, ctx, s.n); g.players[p].energy = (g.players[p].energy || 0) + n; E.logEvent(g, { type: 'energy', player: p, n }); } },
    // "you may pay any amount of {E}" (107.14): the player names the amount, up to what they have
    payEnergyAny: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who)[0], max = g.players[p].energy || 0;
      const n = max ? yield { who: p, type: 'chooseNumber', min: 0, max, why: 'pay any amount of {E}' } : 0;
      if (!(Number.isInteger(n) && n >= 0 && n <= max)) throw E.fail('pay from 0 to ' + max + ' {E}');
      g.players[p].energy = max - n; ctx.energyPaid = n; if (n) E.logEvent(g, { type: 'energy', player: p, n: -n });
    },
    graveyardToBottom: function* (g, ctx, s) {   // the whole graveyard, in a random order no one knows
      for (const p of E.players(g, ctx, s.who)) for (const id of E.shuffle(g, g.players[p].zones.graveyard.slice())) yield* E.move(g, id, 'library', { position: 'bottom', cause: ctx.src });
    },
    // "sacrifice another creature or artifact": the player picks one they control (701.21); "If you do" means one was sacrificed
    sacrificeChoose: function* (g, ctx, s) {
      // "Each opponent sacrifices a creature of their choice.": each picks in turn order, then all of them are sacrificed at the same time (101.4)
      const all = [], who = s.who ? E.players(g, ctx, s.who) : [ctx.controller]; ctx.did = false; ctx.sacrificed = [];
      for (const p of E.apnap(g).filter(x => who.includes(x))) {
        const pool = E.sacrificeChoices(g, { id: ctx.src, controller: p }, E.fixGroup(g, ctx, s.group)), n = Math.min(pool.length, s.n != null ? E.quantity(g, ctx, s.n) : 1); if (!n) continue;
        all.push(...checkPick(yield { who: p, type: 'chooseCards', from: pool, min: s.upTo ? 0 : n, max: n, why: 'sacrifice' }, pool, s.upTo ? 0 : n, n).map(id => ({ id, p })));
      }
      if (!all.length) return; if (all.length === 1) { ctx.did = (yield* E.sacrifice(g, all[0].p, all[0].id, {})) != null; ctx.sacrificed = [all[0].id]; return; }
      const news = yield* E.moveTogether(g, all.map(x => x.id), 'graveyard', { cause: 'sacrifice' }); all.forEach((x, i) => E.logEvent(g, { type: 'sacrifice', player: x.p, oldId: x.id, newId: news[i] })); ctx.did = true; ctx.sacrificed = all.map(x => x.id);
    },
    lookHand: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) E.lookAt(g, ctx.controller, g.players[p].zones.hand.slice()); },
    // "choose a card name" (201.4): kept on the permanent whose ability it is
    chooseName: function* (g, ctx, s) { const o = g.obj[ctx.src], n = yield* E.askName(g, ctx.controller, s.land); if (o) o.chosen = Object.assign({}, o.chosen, { name: n }); },
    // Explore (701.44a): reveal the top card; a land goes to hand, otherwise a +1/+1 counter and the card may go to the graveyard
    explore: function* (g, ctx, s) {
      for (const r of E.refs(g, ctx, s.what)) {
        const l = E.lookup(g, r.obj); if (!l) continue; const p = l.controller, top = g.players[p].zones.library[0];
        if (top != null) E.reveal(g, [top], p);
        if (top != null && E.chars(g, top).types.includes('land')) yield* E.move(g, top, 'hand', { cause: ctx.src });
        else {
          if (g.obj[r.obj] && g.obj[r.obj].zone === 'battlefield') yield* E.putCounters(g, r.obj, '+1/+1', 1, p);
          if (top != null && (yield { who: p, type: 'yesNo', why: 'put ' + g.obj[top].card + ' into your graveyard', explore: true })) yield* E.move(g, top, 'graveyard', { cause: ctx.src });
        }
        E.logEvent(g, { type: 'explore', id: r.obj, player: p });
      }
    },
    // "Search its owner's graveyard, hand, and library for any number of cards with the same name as that card and exile them."
    searchExile: function* (g, ctx, s) {
      const r = E.refs(g, ctx, s.like)[0], l = r ? E.lookup(g, r.obj) : null; if (!l) return;
      const z = g.players[l.owner].zones, same = id => (E.chars(g, id).names || []).some(n => (l.chars ? l.chars.names || [l.chars.name] : E.chars(g, r.obj).names).includes(n));
      E.lookAt(g, ctx.controller, z.hand.concat(z.library));
      const pool = z.graveyard.concat(z.hand, z.library).filter(same), pick = pool.length ? checkPick(yield { who: ctx.controller, type: 'chooseCards', from: pool, min: 0, max: pool.length, why: 'exile any number of them' }, pool, 0, pool.length) : [];
      E.logEvent(g, { type: 'search', player: ctx.controller, of: l.owner, found: pick.length }); ctx.exiledFromHand = pick.filter(id => g.obj[id].zone === 'hand').length;
      yield* E.moveTogether(g, pick, 'exile', { cause: ctx.src });
    },
    toGraveyard: function* (g, ctx, s) { yield* E.moveTogether(g, objIds(g, ctx, s.what), 'graveyard', { cause: ctx.src }); },
    // "exile a card from an opponent's graveyard": you pick it as this resolves; it isn't targeted
    exileFromGraveyard: function* (g, ctx, s) {
      const pool = [].concat(...E.opponents(g, ctx.controller).map(p => g.players[p].zones.graveyard)); ctx.bound[s.bind] = []; if (!pool.length) return;
      const pick = checkPick(yield { who: ctx.controller, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'exile from a graveyard' }, pool, 1, 1), nid = yield* E.move(g, pick[0], 'exile', { cause: ctx.src }); if (nid != null) ctx.bound[s.bind] = [{ obj: nid }];
    },
    // "Return up to two creature cards with total mana value 4 or less from your graveyard to the battlefield." (not targeted)
    returnTotal: function* (g, ctx, s) {
      const mv = id => E.chars(g, id).manaValue, pool = g.players[ctx.controller].zones.graveyard.filter(id => E.inGroup(g, E.chars(g, id), s.group, ctx) && mv(id) <= s.total); if (!pool.length) return;
      const pick = checkPick(yield { who: ctx.controller, type: 'chooseCards', from: pool, min: 0, max: Math.min(s.max, pool.length), total: s.total, why: 'return to the battlefield' }, pool, 0, s.max);
      if (pick.reduce((a, id) => a + mv(id), 0) > s.total) throw E.fail('their total mana value must be ' + s.total + ' or less');
      yield* E.moveTogether(g, pick, 'battlefield', { cause: ctx.src, controller: ctx.controller });
    },
    // Copying a spell (707.10); "for each time its replicate cost was paid"
    copySpell: function* (g, ctx, s) { for (const r of E.refsKnown(g, ctx, s.what)) { const n = s.times ? E.quantity(g, ctx, s.times) : 1; for (let i = 0; i < n; i++) yield* E.copySpell(g, ctx.controller, r.obj, !!s.newTargets); } },
    // Warp (702.185a): exile the permanent; its owner may cast it from exile once this turn is over
    warpExile: function* (g, ctx, s) {
      for (const id of objIds(g, ctx, s.what)) if (g.obj[id].zone === 'battlefield') { const nid = yield* E.move(g, id, 'exile', { cause: ctx.src }); if (nid != null && g.obj[nid] && g.obj[nid].zone === 'exile' && !g.obj[nid].token) g.permissions.push({ player: g.obj[nid].owner, ids: [nid], cast: true, afterTurn: g.turn.n, duration: null, ts: ++g.ts }); }
    },
    // Mill N (701.17a): the top N cards of the library go to the graveyard, all at once; as many as there are.
    mill: function* (g, ctx, s) {
      const out = [];
      for (const p of E.players(g, ctx, s.who)) { const ids = g.players[p].zones.library.slice(0, Math.max(0, E.quantity(g, ctx, s.n))); if (!ids.length) continue; const moved = yield* E.moveTogether(g, ids, 'graveyard', { cause: ctx.src }); out.push(...moved); E.logEvent(g, { type: 'mill', player: p, n: moved.length }); }
      if (s.bind) ctx.bound[s.bind] = out.filter(id => g.obj[id]).map(id => ({ obj: id })); if (s.setsDid) ctx.did = out.length > 0;
    },
    // "gains your choice of double strike or lifelink": chosen as it resolves (608.2d)
    grantChoice: function* (g, ctx, s) {
      if (!objIds(g, ctx, s.what).length) return;
      const k = yield { who: ctx.controller, type: 'chooseOption', options: s.options.slice(), why: 'the ability it gains' };
      if (!s.options.includes(k)) throw E.fail('choose one of ' + s.options.join(' or '));
      yield* E.ACTIONS.grant(g, ctx, { what: s.what, ability: { kind: 'keyword', name: k }, duration: s.duration });
    },
    // A rule for the game that lasts a while, such as "Creatures can't attack this turn."
    ruleEffect: function* (g, ctx, s) { g.effects.push(Object.assign({ duration: duration(ctx, s.duration, g), ts: ++g.ts, src: ctx.src, controller: ctx.controller }, E.clone(s.effect))); },
    // Rebound (702.88a): "you may cast this card from exile without paying its mana cost", as the delayed ability resolves (608.2g: timing is ignored).
    castFree: function* (g, ctx, s) {
      for (const id of objIds(g, ctx, s.what)) {
        if (!g.obj[id] || g.obj[id].zone !== 'exile') continue;
        if (s.may && !(yield { who: ctx.controller, type: 'yesNo', why: 'cast ' + g.obj[id].card + ' without paying its mana cost', id })) continue;
        // a card with another half, an Adventure or a second face: either one, if the spell it makes is cheap enough (702.85a, 709.3)
        const def = E.def(g, g.obj[id]), ways = def.faces.map((f, k) => k).filter(k => (k === 0 || ['split', 'adventure', 'modal_dfc'].includes(def.layout)) && !def.faces[k].types.includes('land') && !(s.manaValueBelow != null && E.manaValue(def.faces[k].cost || []) >= s.manaValueBelow)); let face = ways[0]; if (face == null) continue;
        if (ways.length > 1) { const names = ways.map(k => def.faces[k].name), pick = yield { who: ctx.controller, type: 'chooseOption', options: names, why: 'which part of the card to cast', id }; if (!names.includes(pick)) throw E.fail('choose a part of the card'); face = ways[names.indexOf(pick)]; }
        yield* E.cast(g, ctx.controller, id, face, 'free', { duringResolution: true });
      }
    },
    transform: function* (g, ctx, s) { for (const id of objIds(g, ctx, s.what)) E.transform(g, id, ctx); },
    // Amass [subtype] N (701.47a)
    amass: function* (g, ctx, s) {
      const p = ctx.controller, armies = () => E.permanents(g).filter(o => o.controller === p && E.chars(g, o.id).types.includes('creature') && E.chars(g, o.id).subtypes.includes('Army')).map(o => o.id);
      if (!armies().length) yield* E.createTokens(g, p, E.tokenDef({ types: ['creature'], subtypes: [s.subtype, 'Army'], colors: ['B'], power: 0, toughness: 0, abilities: [] }), 1);
      const list = armies(); if (!list.length) return;
      const pick = list.length === 1 ? list : E.checkPick(yield { who: p, type: 'chooseCards', from: list, min: 1, max: 1, why: 'the Army that gets the counters' }, list, 1, 1);
      const army = pick[0];
      yield* E.putCounters(g, army, '+1/+1', E.quantity(g, ctx, s.n), p);
      if (g.obj[army] && !E.chars(g, army).subtypes.includes(s.subtype)) g.effects.push({ layer: '4', ids: [army], op: { addSubtypes: [s.subtype] }, ts: ++g.ts, src: ctx.src, controller: p });
      E.logEvent(g, { type: 'amass', player: p, id: army });
    },
    win: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) { E.playerWins(g, p); return; } },   // 104.2b
    // "discard up to two cards" / "discard a card": the player picks from their own hand (701.9)
    discardChoose: function* (g, ctx, s) {
      const who = E.players(g, ctx, s.who); if (who.length > 1) { const all = []; for (const q of who) { yield* E.ACTIONS.discardChoose(g, ctx, Object.assign({}, s, { who: { player: q } })); all.push(...(ctx.bound[s.bind] || [])); } if (s.bind) ctx.bound[s.bind] = all; if (s.setsDid) ctx.did = all.length > 0; return; }
      const p = who[0]; if (p == null) return;
      const hand = g.players[p].zones.hand.slice(), most = E.quantity(g, ctx, s.max), max = Math.min(most, hand.length), min = Math.min(E.quantity(g, ctx, s.min), hand.length);
      // "discard two cards unless you discard an instant or sorcery card": that many, or one card of that kind
      const fits = id => E.inGroup(g, Object.assign({}, E.chars(g, id), { id }), s.orOne, ctx), one = s.orOne ? hand.filter(fits) : [], low = one.length ? Math.min(1, min) : min;
      const pick = max ? E.checkPick(yield Object.assign({ who: p, type: 'chooseCards', from: hand, min: low, max, why: 'discard' }, s.orOne ? { orOne: one } : {}), hand, low, max) : [];
      if (pick.length < min && !pick.some(id => one.includes(id))) throw E.fail('discard ' + min + ' cards, or one of the kind that\'s enough');
      const out = [], own = E.startBatch(g);
      for (const id of pick) { const card = g.obj[id].card, nid = yield* E.move(g, id, 'graveyard', { cause: ctx.src }); out.push(nid); E.logEvent(g, { type: 'discard', player: p, newId: nid, card }); }
      E.endBatch(g, own);
      if (s.bind) ctx.bound[s.bind] = pick.map(id => ({ obj: id }));
      if (s.setsDid) ctx.did = pick.length > 0;
    },
    becomeMonarch: function* (g, ctx, s) { const p = E.players(g, ctx, s.who)[0]; if (p != null) yield* E.becomeMonarch(g, p); },
    // "return it to the battlefield transformed under your control" (712.11a): a card that isn't double-faced stays where it is.
    putOntoBattlefield: function* (g, ctx, s) {
      const ids = objIds(g, ctx, s.what).filter(id => { const def = E.def(g, g.obj[id]); return !(s.transformed && (!E.isDoubleFaced(def) || def.faces[1].types.some(t => t === 'instant' || t === 'sorcery'))); });   // 712.11a-b
      const opts = who => ({ cause: ctx.src, controller: who, face: s.transformed ? 1 : 0, tapped: !!s.tapped, withCounters: s.counters || null }), moved = [];
      if (s.under === 'you') moved.push(...(yield* E.moveTogether(g, ids, 'battlefield', opts(ctx.controller))));   // all at once
      else for (const id of ids) moved.push(yield* E.move(g, id, 'battlefield', opts(g.obj[id].owner)));
      if (s.bind) ctx.bound[s.bind] = moved.filter(id => id != null && g.obj[id] && g.obj[id].zone === 'battlefield').map(id => ({ obj: id })); if (s.setsDid) ctx.did = moved.some(id => id != null && g.obj[id] && g.obj[id].zone === 'battlefield');
    },
    // Scry N (701.22a): look at the top N cards, put any number of them on the bottom in any order and the rest on top in any order.
    scry: function* (g, ctx, s) {
      for (const p of E.players(g, ctx, s.who)) {
        const lib = g.players[p].zones.library, ids = lib.slice(0, Math.max(0, E.quantity(g, ctx, s.n))); if (!ids.length) continue;
        E.lookAt(g, p, ids);
        const bottom = checkPick(yield { who: p, type: 'chooseCards', from: ids, min: 0, max: ids.length, ordered: true, why: 'scry: put on the bottom, in this order (the last one lowest)' }, ids, 0, ids.length);
        const rest = ids.filter(id => !bottom.includes(id));
        const top = rest.length > 1 ? checkPick(yield { who: p, type: 'chooseCards', from: rest, min: rest.length, max: rest.length, ordered: true, why: 'scry: the rest go on top, the first one on top' }, rest, rest.length, rest.length) : rest;
        for (const id of ids) lib.splice(lib.indexOf(id), 1);
        lib.unshift(...top); lib.push(...bottom);
        E.logEvent(g, { type: 'scry', player: p, n: ids.length, bottom: bottom.length });
      }
    },
    // "Put one of them into your hand and the other on the bottom of your library": the player picks; the rest go to the bottom in the order they choose (401.4).
    putLookedHand: function* (g, ctx, s) {
      const p = ctx.controller, lib = g.players[p].zones.library;
      const looked = (ctx.bound[s.from] || []).map(r => r.obj).filter(id => lib.includes(id)); if (!looked.length) return;
      const n = Math.min(s.toHand, looked.length);
      const hand = checkPick(yield { who: p, type: 'chooseCards', from: looked, min: n, max: n, why: 'put into your hand' }, looked, n, n);
      const rest = looked.filter(id => !hand.includes(id));
      if (!s.rest) { for (const id of hand) yield* E.move(g, id, 'hand', { cause: ctx.src }); return; }   // the rest stay where they are until a later sentence moves them
      const order = rest.length > 1 ? checkPick(yield { who: p, type: 'chooseCards', from: rest, min: rest.length, max: rest.length, ordered: true, why: 'the order on the bottom (the last one lowest)' }, rest, rest.length, rest.length) : rest;
      for (const id of hand) yield* E.move(g, id, 'hand', { cause: ctx.src });
      for (const id of order) { lib.splice(lib.indexOf(id), 1); lib.push(id); }
      if (order.length) E.logEvent(g, { type: 'arrangeLibrary', player: p, top: 0, bottom: order.length });
    },
    // "Target opponent exiles a creature they control and their graveyard": that player chooses the creature (not targeted); all of it is exiled at once.
    playerExiles: function* (g, ctx, s) {
      for (const p of E.players(g, ctx, s.who)) {
        const all = E.allChars(g), pool = E.permanents(g).filter(o => o.controller === p && E.inGroup(g, Object.assign({}, all[o.id], { id: o.id, controller: o.controller }), s.group, { src: ctx.src, controller: p }, all)).map(o => o.id);
        const pick = pool.length ? checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'exile one you control' }, pool, 1, 1) : [];
        yield* E.moveTogether(g, pick.concat(s.graveyard ? g.players[p].zones.graveyard.slice() : []), 'exile', { cause: ctx.src });
      }
    },
    // Surveil N (701.25a): look at the top N cards, put any number of them into the graveyard and the rest back on top in any order.
    surveil: function* (g, ctx, s) {
      if (s.setsDid) ctx.did = E.quantity(g, ctx, s.n) > 0;   // surveil 0 isn't surveilling (701.25c)
      for (const p of E.players(g, ctx, s.who)) {
        const lib = g.players[p].zones.library, ids = lib.slice(0, Math.max(0, E.quantity(g, ctx, s.n))); if (!ids.length) continue;
        E.lookAt(g, p, ids);
        const toGy = checkPick(yield { who: p, type: 'chooseCards', from: ids, min: 0, max: ids.length, why: 'surveil: put into your graveyard' }, ids, 0, ids.length);
        const rest = ids.filter(id => !toGy.includes(id));
        const order = rest.length > 1 ? checkPick(yield { who: p, type: 'chooseCards', from: rest, min: rest.length, max: rest.length, ordered: true, why: 'surveil: the rest go back on top, the first one on top' }, rest, rest.length, rest.length) : rest;
        if (toGy.length) yield* E.moveTogether(g, toGy, 'graveyard', { cause: ctx.src });
        for (const id of order) lib.splice(lib.indexOf(id), 1);
        lib.unshift(...order);
        E.logEvent(g, { type: 'surveil', player: p, n: ids.length, toGraveyard: toGy.length });
      }
    },
    // Searching (701.23): the player looks through the whole library. A card with a stated quality may go unfound even if it's there (701.23b).
    search: function* (g, ctx, s) {
      const p = E.players(g, ctx, s.who)[0]; ctx.bound[s.bind] = []; if (p == null) return;
      const lib = g.players[p].zones.library; E.lookAt(g, p, lib.slice());
      const pool = lib.filter(id => E.inGroup(g, Object.assign({}, E.chars(g, id), { id }), s.group || {}, ctx)), max = Math.min(E.quantity(g, ctx, s.n), pool.length), min = s.upTo || Object.keys(s.group || {}).length ? 0 : max;   // a card with no stated quality must be found (701.23d)
      const pick = max ? checkPick(yield { who: p, type: 'chooseCards', from: pool, min, max, why: 'search your library', share: s.share || undefined }, pool, min, max) : [];
      if (s.share && pick.length > 1 && !E.LAND_TYPES.some(t => pick.every(id => E.chars(g, id).subtypes.includes(t)))) throw E.fail('they must share a land type');
      ctx.bound[s.bind] = pick.map(id => ({ obj: id }));
      E.logEvent(g, { type: 'search', player: p, found: pick.length });
    },
    // "Put your commander into your hand from the command zone." With two there, its owner picks (702.124e).
    commanderToHand: function* (g, ctx) {
      const p = ctx.controller, ids = g.zones.command.filter(id => g.obj[id].commander != null && g.obj[id].owner === p); if (!ids.length) return;
      const pick = ids.length > 1 ? checkPick(yield { who: p, type: 'chooseCards', from: ids, min: 1, max: 1, why: 'put into your hand' }, ids, 1, 1) : ids; yield* E.move(g, pick[0], 'hand', { cause: ctx.src });
    },
    shuffle: function* (g, ctx, s) { for (const p of E.players(g, ctx, s.who)) E.shuffleLibrary(g, p); },
    toHand: function* (g, ctx, s) { for (const id of objIds(g, ctx, s.what)) yield* E.move(g, id, 'hand', { cause: ctx.src }); },
    phaseOut: function* (g, ctx, s) { for (const id of objIds(g, ctx, s.what)) E.phaseOut(g, id, false); },
    // "your life total can't change", "you gain protection from everything" (119.7-8, 702.16j)
    playerEffect: function* (g, ctx, s) {
      for (const p of E.players(g, ctx, s.who)) g.effects.push(Object.assign({ player: p, duration: duration(ctx, s.duration, g), ts: ++g.ts, src: ctx.src }, E.clone(s.effect)));
    }
  };

  // How long an effect lasts: 'eot' (until end of turn, 514.2), 'yourNextTurn' (until its controller's next turn begins) or for the rest of the game.
  // 'endYourNextTurn' (until the end of their next turn) and 'whileSelf' (for as long as the source remains on the battlefield).
  function duration(ctx, d, g) { return d === 'endYourNextTurn' ? { endOfTurnOf: ctx.controller, after: g.turn.n } : d === 'whileSelf' ? { whileOn: ctx.src } : d === 'yourNextTurn' ? { untilTurnOf: ctx.controller } : d || null; }
  // The exceptions of a copy effect become part of the copy's copiable values (707.9a-b).
  function applyExcept(face, ex) {
    if (!ex) return face;
    if (ex.name) face.name = ex.name;
    if (ex.pt) { face.power = String(ex.pt[0]); face.toughness = String(ex.pt[1]); face.abilities = face.abilities.filter(a => !(a.cda && a.layers.some(L => L.layer === '7a'))); }   // an ability that defines them isn't copied (707.9d)
    if (ex.addSubtypes) for (const t of ex.addSubtypes) if (!face.subtypes.includes(t)) face.subtypes.push(t);
    if (ex.addTypes) for (const t of ex.addTypes) if (!face.types.includes(t)) face.types.push(t);
    if (ex.notLegendary) face.supertypes = face.supertypes.filter(t => t !== 'legendary');   // "except it isn't legendary"
    if (ex.addAbilities) face.abilities.push(...E.clone(ex.addAbilities));
    return face;
  }
  // "Its controller ... at the beginning of the next end step": who that is is settled now, while it can still be seen (608.2h).
  function frozen(g, ctx, x) {
    if (!x || typeof x !== 'object') return x; if (Array.isArray(x)) return x.map(y => frozen(g, ctx, y));
    if (x.controllerOf || x.ownerOf) { const p = E.players(g, ctx, x)[0]; return p != null ? { player: p } : x; }
    const out = {}; for (const k in x) out[k] = x[k] === 'thatPlayer' && ctx.thatPlayer != null ? { player: ctx.thatPlayer } : frozen(g, ctx, x[k]); return out;
  }
  E.applyCopyExceptions = applyExcept;
  E.durationOf = duration; E.objIds = objIds;

  // Conditions in "If ..." sentences.
  E.condition = (g, ctx, c) => {
    if (c.not) return !E.condition(g, ctx, c.not);
    if (c.both) return c.both.every(x => E.condition(g, ctx, x));
    if (E.CONDITIONS) for (const k in c) if (E.CONDITIONS[k]) return E.CONDITIONS[k](g, ctx, c);
    if (c.did) return !!ctx.did;
    if (c.revealed) return (ctx.bound.revealed || []).some(r => { const l = E.lookup(g, r.obj); return l && E.inGroup(g, l.chars, c.revealed, ctx); });
    if (c.ge) return E.quantity(g, ctx, c.ge[0]) >= E.quantity(g, ctx, c.ge[1]);
    // "you control two or more other lands", "you control a Plains or an Island": counted among the permanents its controller controls now
    if (c.control) {
      const k = c.control; if (ctx.w) { const n = Object.values(ctx.w).filter(x => x.controller === ctx.controller && E.inGroup(g, x, k.group, ctx, ctx.w)).length; return n >= k.min && (k.max == null || n <= k.max); }   // asked while the layers are being applied
      const all = E.allChars(g);
      const n = E.permanents(g).filter(o => o.controller === ctx.controller && E.inGroup(g, Object.assign({}, all[o.id], { id: o.id, controller: o.controller }), k.group, ctx, all)).length;
      return n >= k.min && (k.max == null || n <= k.max);
    }
    if (c.noManaSpent) { const r = E.refs(g, ctx, c.noManaSpent)[0], l = r ? E.lookup(g, r.obj) : null; return !!l && !Object.values((l.cast && l.cast.spent) || {}).some(n => n > 0); }   // paying life or exiling cards isn't spending mana
    if (c.returned) return (ctx.bound.returned || []).length > 0;   // "If a permanent was returned this way"
    if (c.extraPaid) { const l = E.lookup(g, ctx.src); return !!(l && l.cast && l.cast.extraPaid); }   // bargain, blight, collect evidence
    if (c.replicated) { const l = E.lookup(g, ctx.src); return !!(l && l.cast && l.cast.replicated > 0); }
    if (c.manaSpent) { const l = E.lookup(g, ctx.src), sp = (l && l.cast && l.cast.spent) || {}; return Object.keys(c.manaSpent).every(k => (sp[k] || 0) >= c.manaSpent[k]); }   // "if {U}{U} was spent to cast it"
    if (c.gainedLife) return E.events(g, 'lifegain', e => e.player === ctx.controller).length > 0;   // "if you gained life this turn"
    if (c.blessing) { if (!ctx.w) E.checkBlessing(g); return g.players[ctx.controller].blessing; }
    if (c.notOfType) { const l = E.lookup(g, ctx.src); return !!l && !l.chars.types.includes(c.notOfType); }   // "if ~ isn't a creature"
    if (c.notToken) { const l = E.lookup(g, ctx.src); return !!l && !l.token; }
    if (c.handMax != null) return g.players[ctx.controller].zones.hand.length <= c.handMax;
    if (c.castAnother) return E.events(g, 'cast', e => e.player === ctx.controller && e.id !== ctx.src).length > 0;
    if (c.evoked) { const l = E.lookup(g, ctx.src); return !!(l && l.cast && l.cast.alt === 'evoke'); }   // 702.74a
    if (c.kicked) { const l = E.lookup(g, ctx.src); return !!(l && l.cast && l.cast.kicked); }   // 702.33d
    // "if it has mana value 2 or less": the object as it is now, or as it last existed (608.2h)
    if (c.manaValueOf) { const r = E.refs(g, ctx, c.manaValueOf).find(x => x.obj != null); const l = r ? E.lookup(g, E.follow(g, ctx, r.obj)) : null; return !!l && l.chars.manaValue <= E.quantity(g, ctx, c.max); }
    if (c.notYourTurn) return g.turn.active !== ctx.controller;
    if (c.graveyardTypesMin != null) { const set = new Set(); for (const id of g.players[ctx.controller].zones.graveyard) for (const t of E.baseChars(g, g.obj[id]).types) set.add(t); return set.size >= c.graveyardTypesMin; }   // delirium
    // Revolt: "a permanent left the battlefield under your control this turn"
    if (c.permanentLeftYours) return E.events(g, 'move', e => e.from === 'battlefield' && e.controller === ctx.controller).length > 0;
    // "it's your first, second, or third turn of the game"
    if (c.yourTurnMax != null) return g.turn.active === ctx.controller && E.events(g, 'turn', e => e.player === ctx.controller, true).length <= c.yourTurnMax;
    throw E.fail('unknown condition ' + JSON.stringify(c));
  };

  // A card name (201.4): the player names any card; if a kind is asked for, a card the game knows must be of that kind.
  E.askName = function* (g, p, land) {
    const n = yield { who: p, type: 'chooseName', land: !!land, why: land ? 'choose a land card name' : 'choose a card name' };
    const d = typeof n === 'string' ? g.cards[n] : null;
    if (typeof n !== 'string' || !n.trim() || (land && d && !d.faces.some(f => f.types.includes('land')))) throw E.fail(land ? 'choose the name of a land card' : 'choose a card name');
    return n;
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

  // Shuffling (701.24): the library is put in a random order, so no one knows where any card in it is any more.
  E.shuffleLibrary = (g, p) => { const lib = g.players[p].zones.library; E.shuffle(g, lib); for (const id of lib) g.obj[id].seen = []; E.logEvent(g, { type: 'shuffle', player: p }); };

  // Damage (120). Damage to a player is life loss, to a planeswalker removes loyalty, to a creature is marked on it. Lifelink: 702.15b.
  E.dealDamage = function* (g, srcId, ref, n, opts = {}) {
    if (n <= 0) return;
    const all = E.allChars(g), src = E.steady(g, () => E.lookup(g, srcId), all), sc = src ? src.chars : null;
    let ev = { type: 'damage', src: srcId, srcController: src ? src.controller : null, to: ref, n, combat: !!opts.combat };
    ev = yield* E.replaceEvent(g, ev); if (!ev || ev.n <= 0) return;
    // Prevention (615): protection prevents the damage (702.16e) unless damage can't be prevented (615.12).
    if (E.steady(g, () => E.hasProtection(g, ref, { src: srcId, srcLki: src }), all) && !E.damageCantBePrevented(g)) { E.logEvent(g, { type: 'prevented', src: srcId, to: ref, n: ev.n, combat: ev.combat }); return; }
    if (ref.player != null) { E.loseLife(g, ref.player, ev.n, true); if (ev.combat) E.commanderHit(g, ref.player, src, ev.n); }
    else {
      const o = g.obj[ref.obj]; if (!o || o.zone !== 'battlefield') return;
      const c = all[o.id] || E.chars(g, o.id);
      if (c.types.includes('planeswalker')) o.counters.loyalty = Math.max(0, (o.counters.loyalty || 0) - ev.n);
      if (c.types.includes('creature')) { o.damage += ev.n; if (sc && E.hasKeyword(sc, 'deathtouch')) o.deathtouched = true; }
    }
    E.logEvent(g, Object.assign({}, ev, { type: 'damage' }));
    if (sc && E.hasKeyword(sc, 'lifelink') && src.controller != null) E.gainLife(g, src.controller, ev.n);
  };

  // A player whose life total can't change neither gains nor loses life (119.7, 119.8).
  E.gainLife = (g, p, n) => { if (n <= 0 || E.lifeCantChange(g, p) || E.cantGainLife(g, p)) return; g.players[p].life += n; E.logEvent(g, { type: 'lifegain', player: p, n }); };
  E.loseLife = (g, p, n, fromDamage) => { if (n <= 0 || E.lifeCantChange(g, p)) return; g.players[p].life -= n; E.logEvent(g, { type: 'lifeloss', player: p, n, fromDamage: !!fromDamage }); };

  // Sacrifice (701.21a): its controller moves it from the battlefield to its owner's graveyard.
  E.sacrifice = function* (g, p, id, opts) {
    const o = g.obj[id]; if (!o || o.zone !== 'battlefield' || o.controller !== p) return null;
    const nid = yield* E.move(g, id, 'graveyard', { cause: opts.cause || 'sacrifice', sacrifice: true });
    E.logEvent(g, { type: 'sacrifice', player: p, oldId: id, newId: nid, cost: !!opts.cost });
    return nid;
  };

  // Drawing (121): one card at a time. Drawing from an empty library makes the player lose the next time state-based actions are checked (704.5b).
  E.draw = function* (g, p, n) {
    // "As long as you have one or fewer cards in hand, if you would draw one or more cards, you draw that many cards plus one instead." (614.1a)
    if (n > 0) for (const x of E.staticsWith(g, 'drawPlusOne')) if (x.controller === p && g.players[p].zones.hand.length <= x.v.handMax) n++;
    for (let i = 0; i < n; i++) {
      const lib = g.players[p].zones.library;
      if (!lib.length && E.staticsWith(g, 'winOnEmptyDraw').some(x => x.controller === p)) { E.playerWins(g, p); return; }   // "If you would draw a card while your library has no cards in it, you win the game instead."
      if (!lib.length) { g.players[p].drewFromEmpty = true; E.logEvent(g, { type: 'drawEmpty', player: p }); continue; }
      const nth = E.events(g, 'draw', e => e.player === p).length + 1, inDrawStep = g.turn.step === 'draw' && g.turn.active === p;
      const nid = E.moveRaw(g, lib[0], yield* E.commanderInstead(g, lib[0], 'hand'), { cause: 'draw' });
      E.logEvent(g, { type: 'draw', player: p, newId: nid, nth, inDrawStep, nthInStep: inDrawStep ? E.events(g, 'draw', e => e.player === p && e.inDrawStep).length + 1 : 0 });
    }
  };

  // Countering (701.6): a spell goes to its owner's graveyard, an ability just stops existing.
  // "If that spell is countered this way, exile it instead ..." (opts.exileInstead). A spell that "can't be countered" stays on the stack (101.2).
  E.counterSpell = function* (g, id, ctx, opts = {}) {
    const o = g.obj[id]; if (!o || o.zone !== 'stack') return;
    if (!o.ability && (o.cantBeCountered || g.effects.some(e => e.spellsSafe && e.player === o.controller) || E.chars(g, id).abilities.some(a => a.kind === 'static' && a.cantBeCountered) || E.staticsWith(g, 'yoursCantBeCountered').some(x => E.inGroup(g, Object.assign({}, E.chars(g, id), { id, controller: o.controller }), x.v, x)))) { E.logEvent(g, { type: 'notCountered', id, by: ctx && ctx.src }); return; }
    E.logEvent(g, { type: 'countered', id, card: o.card, by: ctx && ctx.src });
    if (o.ability) { E.remember(g, id); g.zones.stack.splice(g.zones.stack.indexOf(id), 1); delete g.obj[id]; return; }
    yield* E.move(g, id, opts.exileInstead ? 'exile' : 'graveyard', { cause: ctx && ctx.src });
  };

  // A copy of a spell (707.10): put on the stack, not cast, with the same choices; no mana was spent on it. If the spell has left the stack, it is copied as it last was there.
  // A copy of a permanent spell becomes a token as it resolves (608.3f); any other copy stops existing when it leaves the stack (704.5e).
  E.copySpell = function* (g, p, id, newTargets) {
    const o = g.obj[id] || g.lki[id]; if (!o || o.zone !== 'stack' || o.ability) return null;
    const nid = E.makeObject(g, { card: null, token: E.clone(o.token || g.cards[o.card]), owner: p, controller: p, zone: 'stack' }), c = g.obj[nid];
    Object.assign(c, { castFace: o.castFace, x: o.x, modes: o.modes ? o.modes.slice() : undefined, targets: E.clone(o.targets || {}), divide: o.divide ? E.clone(o.divide) : undefined, bound: {}, madeSeq: g.seq,
      cast: Object.assign({}, E.clone(o.cast || {}), { from: null, spent: {}, exiled: [] }) });
    if (newTargets) for (const spec of (E.spellAbility(g, c).targets || [])) {   // 707.10c: any of the targets may be changed, not how many
      const now = c.targets[spec.id] || []; if (!now.length) continue;
      const apart = (spec.notSame || []).concat((E.spellAbility(g, c).targets || []).filter(t => (t.notSame || []).includes(spec.id)).map(t => t.id)), taken = [].concat(...apart.map(k => c.targets[k] || []));   // "another target" stays another
      const options = E.targetOptions(g, spec, { src: nid, controller: p }).filter(x => !taken.some(t => same(t, x))), ans = yield { who: p, type: 'chooseNewTargets', spec: spec.id, filter: spec.filter, current: now, options };
      if (!Array.isArray(ans)) continue;
      if (ans.length !== now.length || ans.some((r, i) => !same(r, now[i]) && !options.some(x => same(x, r))) || ans.some((r, i) => ans.findIndex(x => same(x, r)) !== i)) throw E.fail('choose legal new targets, or keep the old ones');
      if (c.divide && c.divide[spec.id]) c.divide[spec.id].forEach((d, i) => { d.ref = ans[now.findIndex(x => same(x, d.ref))] || d.ref; });
      c.targets[spec.id] = ans;
    }
    E.logEvent(g, { type: 'copySpell', player: p, id: nid, of: id }); E.logTargeted(g, c, true);
    return nid;
  };

  // Counters (122). Each kind is a name: '+1/+1', 'loyalty', 'charge' ...
  // opts.notEffect: counters put on as a cost or a turn-based action, which "if an effect would put counters" doesn't change.
  E.putCounters = function* (g, id, kind, n, by, entering, opts = {}) {
    let ev = { type: 'counters', id, kind, n, by, controller: g.obj[id].controller, entering: !!entering, notEffect: !!opts.notEffect };
    ev = yield* E.replaceEvent(g, ev); if (!ev || ev.n <= 0) return;
    const o = g.obj[id], before = o.counters[kind] || 0; o.counters[kind] = before + ev.n;
    (o.counterTs = o.counterTs || {})[kind] = ++g.ts;   // every counter of that kind gets the new timestamp (613.7c)
    E.logEvent(g, { type: 'counters', id, kind, n: ev.n, before, entering: !!entering });
  };
  E.removeCounters = (g, id, kind, n) => { const o = g.obj[id], before = o.counters[kind] || 0, k = Math.min(before, n); o.counters[kind] = before - k; E.logEvent(g, { type: 'countersRemoved', id, kind, n: k, before }); };

  // Untapping (701.26b): with a stun counter on it, one is removed instead (122.1d).
  E.untap = (g, id) => { const o = g.obj[id]; if (!o || o.zone !== 'battlefield' || !o.tapped) return; if (o.counters.stun > 0) { E.removeCounters(g, id, 'stun', 1); return; } o.tapped = false; E.logEvent(g, { type: 'untap', id }); };

  // Can this Equipment be attached to that object (301.5, 702.16d)? It must be a creature, not the Equipment itself; an Equipment that is a creature can't equip (301.5c).
  E.canEquip = (g, id, ref, all) => {
    const o = g.obj[id], t = ref && ref.obj != null ? g.obj[ref.obj] : null; if (!o || !t || o.zone !== 'battlefield' || t.zone !== 'battlefield' || t.id === id || o.phasedOut !== t.phasedOut) return false;
    const c = all ? all[id] : E.chars(g, id), tc = all ? all[t.id] : E.chars(g, t.id);
    return !!c && !!tc && c.subtypes.includes('Equipment') && !c.types.includes('creature') && tc.types.includes('creature') && !E.hasProtection(g, ref, { src: id });
  };
  // Attach (701.3): to something it can't be attached to, or already is, nothing happens (701.3b); otherwise it gets a new timestamp (701.3c).
  E.attach = (g, id, ref) => { const o = g.obj[id]; if (!E.canEquip(g, id, ref) || (o.attachedTo && o.attachedTo.obj === ref.obj)) return false; o.attachedTo = { obj: ref.obj }; o.ts = ++g.ts; E.logEvent(g, { type: 'attach', id, to: ref.obj }); return true; };

  // Tokens (111). A token's definition is plain data like a card's face.
  // opts.tapped / opts.attacking: tokens that enter tapped and attacking; their controller picks what each attacks (508.4). They didn't "attack" (508.4a).
  E.createTokens = function* (g, p, tokenDef, n, opts = {}) {
    let ev = { type: 'tokens', player: p, token: tokenDef, n };
    ev = yield* E.replaceEvent(g, ev); if (!ev || ev.n <= 0) return [];
    const ids = [], held = opts.held || [], own = E.startBatch(g);   // they all enter at the same time, and each sees the others (603.6a)
    for (let i = 0; i < ev.n; i++) {
      const id = E.makeObject(g, { card: null, token: E.clone(ev.token), owner: p, zone: 'battlefield' });
      if (opts.tapped || E.mustEnterTapped(g, Object.assign({}, E.baseChars(g, g.obj[id]), { id, controller: p }))) g.obj[id].tapped = true;
      if (opts.attacking && g.combat && g.turn.active === p) {
        const to = E.defenders(g, p), pick = to.length > 1 ? yield { who: p, type: 'chooseDefender', options: to, id, why: 'what the token attacks' } : to[0];
        if (!to.some(d => pick && same(d, pick))) throw E.fail('choose what the token attacks');
        g.combat.attackers.push({ id, defender: pick, blockedBy: [] });
      }
      ids.push(id); E.logEvent(g, { type: 'move', from: null, to: 'battlefield', newId: id, created: true, owner: p, controller: p, token: true }, held);
    }
    for (const id of ids) yield* E.entering(g, id, {});   // "enters with" abilities and a planeswalker's loyalty work for tokens too (614.1c, 306.5b)
    if (!opts.held) for (const e of held) E.matchTriggers(g, e);
    E.endBatch(g, own); return ids;
  };
})(ENGINE);
