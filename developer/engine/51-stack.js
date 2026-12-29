// Resolving the top object of the stack (608).
(function (E) {
  'use strict';

  E.resolveTop = function* (g) {
    const id = g.zones.stack[g.zones.stack.length - 1], o = g.obj[id];
    const isSpell = !o.ability; let c = E.chars(g, id);
    const ab = isSpell ? E.spellAbility(g, o) : o.ability;
    const ctx = { src: isSpell ? id : o.ability.src, controller: o.controller, srcLki: isSpell ? null : o.ability.srcLki, targets: o.targets || {}, modes: o.modes, x: o.x,
      divide: o.divide, bound: o.bound || {}, event: o.ability ? o.ability.event : null, madeSeq: o.madeSeq, triggeredSeq: o.triggeredSeq, sacrificed: o.sacrificed || (o.cast && o.cast.sacrificed) || [], delayed: !!(o.ability && o.ability.delayed), createdSeq: o.ability ? o.ability.createdSeq : null, startSeq: g.seq };
    E.logEvent(g, { type: 'resolve', id, card: o.card, ability: !isSpell });

    // 603.4: an intervening "if" is checked again; if it's no longer true the ability does nothing.
    if (!isSpell && o.ability.ifCond && !E.condition(g, ctx, o.ability.ifCond)) { g.zones.stack.splice(g.zones.stack.indexOf(id), 1); E.remember(g, id); delete g.obj[id]; return; }

    // 608.2b: targets are checked again. If every target is now illegal, the spell or ability doesn't resolve.
    const specs = ((ab && ab.targets) || []).filter(s => (s.mode == null || (o.modes || []).includes(s.mode)) && (ctx.targets[s.id] || []).length);
    ctx.legal = Object.assign({}, ctx.targets);   // what a delayed ability remembers isn't targeted (603.7c); real targets are checked again below
    for (const s of specs) ctx.legal[s.id] = ctx.targets[s.id].filter(r => E.targetLegal(g, s, r, { src: ctx.src, controller: ctx.controller, event: ctx.event, bound: ctx.bound, x: ctx.x }));
    let fizzle = specs.length && specs.every(s => !ctx.legal[s.id].length);
    if (fizzle && o.bestowed) { o.bestowed = false; fizzle = false; c = E.chars(g, id); }   // 702.103e: with an illegal target it resolves as a creature spell

    if (fizzle) E.logEvent(g, { type: 'fizzle', id, card: o.card });
    else if (ab && ab.effect) yield* E.doEffect(g, ctx, ab.effect);

    if (!g.obj[id]) return;   // the effect moved it (e.g. "Exile Teferi's Protection")
    if (!isSpell) { g.zones.stack.splice(g.zones.stack.indexOf(id), 1); E.remember(g, id); delete g.obj[id]; return; }
    if (!fizzle && E.PERMANENT_TYPES.some(t => c.types.includes(t))) {   // 608.3
      const aura = (ab.targets || []).find(s => s.aura);
      const attachTo = aura ? (ctx.legal[aura.id] || [])[0] : null;   // 608.3c: an Aura enters attached to what it targeted
      yield* E.move(g, id, 'battlefield', { x: o.x, controller: o.controller, cause: 'resolve', cast: o.cast, attachTo, face: o.castFace || 0, bestowed: !!o.bestowed });
      return;
    }
    // 716.3d: an Adventure that resolves is exiled instead, and its controller may cast the card from exile (not as an Adventure) while it stays there.
    if (!fizzle && o.cast && o.cast.adventure) {
      const nid = yield* E.move(g, id, 'exile', { cause: 'resolve' });
      if (nid != null && g.obj[nid] && g.obj[nid].zone === 'exile') g.permissions.push({ player: o.controller, ids: [nid], cast: true, noAdventure: true, duration: null, ts: ++g.ts });
      return;
    }
    // Rebound (702.88a): cast from your hand, it's exiled as it resolves, and at the beginning of your next upkeep you may cast it from exile without paying its mana cost.
    if (!fizzle && o.cast && o.cast.from === 'hand' && c.abilities.some(a => a.kind === 'keyword' && a.name === 'rebound')) {
      const nid = yield* E.move(g, id, 'exile', { cause: 'rebound' });
      if (nid != null && g.obj[nid] && g.obj[nid].zone === 'exile')
        g.delayed.push({ id: 'd' + (++g.seq), createdSeq: g.seq, trigger: { on: 'step', step: 'upkeep', whose: 'you', nextTurn: true, afterTurn: g.turn.n, afterStepIndex: g.turn.stepIndex },
          effect: [{ t: 'castFree', what: { bound: 'rebound' }, may: true }], controller: o.controller, src: nid, srcLki: E.lookup(g, nid), targets: {}, bound: { rebound: [{ obj: nid }] }, madeTurn: g.turn.n });
      return;
    }
    yield* E.move(g, id, 'graveyard', { cause: fizzle ? 'fizzle' : 'resolve' });   // 608.2n, or not resolving (608.2b)
  };
})(ENGINE);
