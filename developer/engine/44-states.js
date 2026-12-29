// Game-wide states and status changes: protection and prevention (702.16, 615), life totals that can't change (119.7-8), control changes,
// transforming (701.27), phasing (702.26), the monarch (726), "until" effects (610.3) and effects that last until a player's next turn.
(function (E) {
  'use strict';

  // Effects on players are kept with the other continuous effects in g.effects, as { player, ... }.
  const playerEffects = (g, p) => g.effects.filter(e => e.player === p);
  E.lifeCantChange = (g, p) => playerEffects(g, p).some(e => e.lifeCantChange);
  E.cantCast = (g, p) => playerEffects(g, p).some(e => e.cantCast)
    || E.staticsWith(g, 'spellLimit').some(x => E.events(g, 'cast', e => e.player === p).length >= x.v);   // "can't cast more than one spell each turn": the whole turn counts, also before it was there
    // "Target player can't cast spells this turn." (lands can still be played)

  // "Each opponent can cast spells only any time they could cast a sorcery."
  E.sorcerySpeedOnly = (g, p) => E.staticsWith(g, 'opponentsSorceryTiming').some(x => x.controller !== p);
  E.sorceryFlash = (g, p) => playerEffects(g, p).some(e => e.sorceryFlash);   // "you may cast sorcery spells as though they had flash"
  // "Your opponents can't cast spells during your turn."
  const cantCastBase = E.cantCast; E.cantCast = (g, p) => cantCastBase(g, p) || E.staticsWith(g, 'opponentsCantCastYourTurn').some(x => x.controller !== p && g.turn.active === x.controller);

  // "During your turn, your opponents can't ... activate abilities of artifacts, creatures, or enchantments."
  E.cantActivateNow = (g, o) => E.staticsWith(g, 'opponentsCantActivateYourTurn').some(x => x.controller !== o.controller && g.turn.active === x.controller && E.inGroup(g, Object.assign({}, E.chars(g, o.id), { id: o.id, controller: o.controller }), x.v, x));
  // "You may cast creature spells as though they had flash."
  E.flashFor = (g, p, id, f) => { const c = Object.assign({}, E.chars(g, id), f ? { types: f.types, subtypes: f.subtypes, colors: f.colors } : {}, { id, controller: p }); return playerEffects(g, p).some(e => e.flashFor && E.inGroup(g, c, e.flashFor, { controller: p })) || E.staticsWith(g, 'flashFor').some(x => x.controller === p && E.inGroup(g, c, x.v, x)); };

  // How many lands a player may play this turn (305.2): one, and one more for each "additional land".
  E.landsAllowed = (g, p) => 1 + E.staticsWith(g, 'extraLands').filter(x => x.controller === p && g.turn.active === p).reduce((n, x) => n + x.v, 0) + playerEffects(g, p).reduce((n, e) => n + (e.extraLands || 0), 0);
  // "Players can't gain life.", "Your opponents can't gain life this turn." (119.7)
  E.cantGainLife = (g, p) => E.staticsWith(g, 'cantGainLife').some(x => x.v === 'any' || (x.v === 'opponent' ? x.controller !== p : x.controller === p)) || playerEffects(g, p).some(e => e.cantGainLife);
  E.noMaxHand = (g, p) => E.staticsWith(g, 'noMaxHand').some(x => x.controller === p) || playerEffects(g, p).some(e => e.noMaxHand);   // 402.2

  // Ascend on a permanent (702.131b): with ten or more permanents you get the city's blessing at once, for the rest of the game.
  E.checkBlessing = (g, all = null) => {
    for (const p of g.players) if (!p.blessing && !p.lost) { const mine = E.permanents(g).filter(o => o.controller === p.id); if (mine.length >= 10 && mine.some(o => E.hasKeyword((all = all || E.allChars(g))[o.id], 'ascend'))) { p.blessing = true; E.logEvent(g, { type: 'blessing', player: p.id }); } }
  };

  // Prepared (723.3): the permanent's controller makes a copy of its prepare spell in exile, which stays there while the permanent is on the battlefield and prepared.
  E.prepare = (g, id) => {
    const o = g.obj[id]; if (!o || o.zone !== 'battlefield' || o.phasedOut || o.prepared) return; const sp = E.baseChars(g, o).prepare; if (!sp) return;
    o.prepared = true; prepareCopy(g, o, sp); E.logEvent(g, { type: 'prepared', id });
  };
  function prepareCopy(g, o, sp) { const cid = E.makeObject(g, { card: null, token: { name: sp.name, layout: 'token', faces: [E.clone(sp)], playable: true }, owner: o.controller, zone: 'exile' }); g.obj[cid].prepareFor = o.id; }
  E.prepareCopyStays = (g, o) => { const p = o.prepareFor != null && o.zone === 'exile' ? g.obj[o.prepareFor] : null; return !!p && p.zone === 'battlefield' && !p.phasedOut && !!p.prepared; };

  // Protection (702.16) from everything (702.16j) or from colors: q is 'everything' or { colors }. ctx.src is the spell, or the source of the ability or damage.
  // A player or permanent with protection can't be targeted (702.16b) and damage to it is prevented (702.16e).
  E.protections = (g, ref) => {
    if (ref.player != null) return playerEffects(g, ref.player).filter(e => e.protection).map(e => e.protection);
    const o = g.obj[ref.obj]; if (!o || o.zone !== 'battlefield') return [];
    return E.chars(g, o.id).abilities.filter(a => a.kind === 'keyword' && a.name === 'protection').map(a => a.from);
  };
  E.hasProtection = (g, ref, ctx) => {
    const qs = E.protections(g, ref); if (!qs.length) return false; if (qs.includes('everything')) return true;
    const l = ctx && ctx.src != null ? E.lookup(g, ctx.src) : ctx && ctx.srcLki, c = l && l.chars; return !!c && qs.some(q => (q.colors && q.colors.some(k => c.colors.includes(k))) || (q.group && E.inGroup(g, Object.assign({}, c, { id: ctx.src }), q.group, ctx)));
  };
  E.damageCantBePrevented = g => g.effects.some(e => e.rule === 'noPrevent');   // 615.12

  // A control change (layer 2, 613.1b). The permanent hasn't been under its new controller's control since their turn began (302.6).
  E.setController = (g, id, p) => {
    const o = g.obj[id]; if (!o || o.controller === p) return;
    const from = o.controller; if (o.enteredFor == null) o.enteredFor = from; o.controller = p;   // enteredFor: who controls it once every such effect ends (800.4a)
    o.controlSince = g.turn.n; o.ts = ++g.ts;
    if (g.combat) { g.combat.attackers = g.combat.attackers.filter(a => a.id !== id); g.combat.blockers = g.combat.blockers.filter(b => b.id !== id); }   // 506.4
    E.logEvent(g, { type: 'control', id, from, to: p });
  };

  // Transform (701.27): only a double-faced permanent turns over, and not into an instant or sorcery face (701.27d-e). It stays the same object (701.27c).
  // 701.27g: an ability of the permanent transforms it only if it hasn't transformed since the ability was put on the stack (a delayed
  // triggered ability: since it was created).
  E.transform = (g, id, ctx) => {
    const o = g.obj[id]; if (!o || o.zone !== 'battlefield' || o.phasedOut) return false;
    const def = E.def(g, o); if (!E.isDoubleFaced(def) || o.copy) return false;
    const to = o.face ? 0 : 1;
    if (def.faces[to].types.some(t => t === 'instant' || t === 'sorcery')) return false;
    const since = ctx && ctx.src === id ? (ctx.delayed ? ctx.createdSeq : ctx.madeSeq) : null;
    if (since != null && o.transformedSeq != null && o.transformedSeq > since) return false;
    o.face = to; o.transformedSeq = g.seq + 1;
    E.logEvent(g, { type: 'transform', id, face: to });
    return true;
  };

  // Phasing (702.26). A permanent phases out directly; Auras and Equipment attached to it phase out indirectly with it (702.26g).
  // Phasing doesn't move anything, so nothing leaves or enters the battlefield (702.26d). A permanent that phases out leaves combat (702.26b).
  E.phaseOut = (g, id, indirectHost) => {
    const o = g.obj[id]; if (!o || o.zone !== 'battlefield' || o.phasedOut) return;
    o.phasedOut = true; o.phasedOutBy = o.controller; o.phasedIndirect = indirectHost || null;
    if (g.combat) { g.combat.attackers = g.combat.attackers.filter(a => a.id !== id); g.combat.blockers = g.combat.blockers.filter(b => b.id !== id); for (const a of g.combat.attackers) a.blockedBy = a.blockedBy.filter(b => b !== id); }
    E.logEvent(g, { type: 'phaseOut', id, indirect: !!indirectHost });
    for (const aid of g.zones.battlefield) { const a = g.obj[aid]; if (!a.phasedOut && a.attachedTo && a.attachedTo.obj === id) E.phaseOut(g, aid, id); }
  };
  // 502.1: in the untap step, the permanents that phased out under the active player's control phase in, and with them what phased out indirectly (702.26g-i).
  E.phaseInFor = (g, p) => {
    const direct = g.zones.battlefield.filter(id => { const o = g.obj[id]; return o.phasedOut && !o.phasedIndirect && o.phasedOutBy === p; });
    const back = new Set(direct);
    let grew = true;
    while (grew) { grew = false; for (const id of g.zones.battlefield) { const o = g.obj[id]; if (o.phasedOut && o.phasedIndirect && back.has(o.phasedIndirect) && !back.has(id)) { back.add(id); grew = true; } } }
    for (const id of back) { const o = g.obj[id]; o.phasedOut = false; o.phasedOutBy = null; o.phasedIndirect = null; if (o.prepared) { const sp = E.baseChars(g, o).prepare; if (sp && !Object.values(g.obj).some(x => x.prepareFor === id)) prepareCopy(g, o, sp); } E.logEvent(g, { type: 'phaseIn', id }); }
  };

  // The monarch (726). One player at a time (726.3); becoming the monarch can return cards exiled "until an opponent becomes the monarch" (610.3).
  E.becomeMonarch = function* (g, p) {
    if (g.players[p].lost || g.monarch === p) return;
    g.monarch = p;
    E.logEvent(g, { type: 'monarch', player: p });
    yield* E.checkUntils(g, { monarch: p });
  };
  // 726.4: if the monarch leaves the game, the active player becomes the monarch, or the next player in turn order who can.
  E.monarchLeft = g => {
    const n = g.players.length;
    for (let i = 0; i < n; i++) { const q = (g.turn.active + i) % n; if (!g.players[q].lost) { g.monarch = q; E.logEvent(g, { type: 'monarch', player: q }); return; } }
    g.monarch = null;
  };

  // "until <event>" (610.3): when the event happens, the object returns to the zone it came from, under its owner's control (610.3c).
  // This is a one-shot effect right after the event, not a triggered ability. An object that has left exile since stays where it is (400.7).
  const untilMatches = (g, u, ev) => !!((u.event.leaves != null && (ev.left || []).includes(u.event.leaves)) || u.event.monarch === 'opponent' && ev.monarch != null && ev.monarch !== u.controller);
  E.checkUntils = function* (g, ev) {
    for (const u of g.untils.slice()) {
      if (!untilMatches(g, u, ev)) continue;
      g.untils.splice(g.untils.indexOf(u), 1);
      const o = g.obj[u.id];
      if (o && o.zone === 'exile') yield* E.move(g, u.id, u.returnTo, { cause: 'until', controller: o.owner });
    }
    g.untils = g.untils.filter(u => g.obj[u.id] && g.obj[u.id].zone === 'exile');
  };
  // 610.3a-b: if the event already happened after the spell was put on the stack or the ability triggered, the object isn't exiled at all.
  E.untilAlreadyHappened = (g, ctx, until) => (until.leavesSelf ? !(g.obj[ctx.src] && g.obj[ctx.src].zone === 'battlefield') : false) || g.log.some(e => e.seq > (ctx.triggeredSeq != null ? ctx.triggeredSeq : ctx.madeSeq || 0) && e.type === 'monarch' && until.monarch === 'opponent' && e.player !== ctx.controller);

  // Effects that last "until your next turn" end as that player's next turn begins. A player who has left the game: as their turn would have begun (800.4m).
  E.endEffectsAtTurnStart = (g, prevActive, active) => {
    const n = g.players.length, ending = new Set();
    for (let i = 1; i <= n; i++) { const q = (prevActive + i) % n; ending.add(q); if (q === active) break; }
    const keep = e => !(e.duration && e.duration.untilTurnOf != null && ending.has(e.duration.untilTurnOf));
    g.effects = g.effects.filter(keep); g.permissions = g.permissions.filter(keep);
  };
})(ENGINE);
