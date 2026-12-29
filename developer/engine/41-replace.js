// Replacement effects (614, 616) and moving objects between zones with them applied.
(function (E) {
  'use strict';

  // Replacement effects that could apply to an event now: from static abilities of permanents (614.1) and from resolved effects.
  function candidates(g, ev) {
    if (ev.type === 'damage') return [];   // no replacement of damage is built yet (see fits)
    const out = [], all = E.allChars(g);
    for (const o of E.permanents(g)) for (const a of all[o.id].abilities) if (a.kind === 'static' && a.replace && fits(g, a.replace, ev, o, all)) out.push({ key: o.id + ':' + a.idx, r: a.replace, src: o.id, controller: o.controller });
    // "If a permanent dealt damage by ~ would die this turn, exile it instead."
    if (ev.type === 'move' && ev.from === 'battlefield' && ev.to === 'graveyard') for (const e of g.effects) if (e.rule === 'exileIfDies' && E.events(g, 'damage', d => d.src === e.src && d.to.obj === ev.id).length) out.push({ key: 'exileIfDies:' + e.ts, r: { ev: 'move', moveTo: 'exile' }, src: e.src, controller: e.controller });
    if (ev.type === 'move' && ev.from === 'battlefield' && ev.to === 'graveyard') { const o = g.obj[ev.id]; if (o && o.counters.finality > 0) out.push({ key: 'finality:' + ev.id, r: { ev: 'move', moveTo: 'exile' }, src: ev.id, controller: o.controller }); }   // 122.1h
    // Flashback (702.34a): "If the flashback cost was paid, exile this card instead of putting it anywhere else any time it would leave the stack."
    if (ev.type === 'move' && ev.from === 'stack' && ev.to !== 'exile') { const o = g.obj[ev.id]; if (o && o.cast && o.cast.alt === 'flashback') out.push({ key: 'flashback:' + ev.id, r: { ev: 'move', moveTo: 'exile' }, src: ev.id, controller: o.controller }); }
    return out;
  }

  function fits(g, r, ev, srcObj, all) {
    if (r.ev !== ev.type) return false;
    const you = srcObj.controller;
    if (ev.type === 'move') {
      if (r.to && ev.to !== r.to) return false;
      if (r.cardsOnly && ev.token) return false;   // a token isn't a card (111.1)
      if (r.ownerOpponent && ev.owner === you) return false;
      if (r.group && !E.inGroup(g, Object.assign({}, E.chars(g, ev.id), { id: ev.id }), r.group, { src: srcObj.id, controller: you })) return false;   // as it is where it's leaving from
      return true;
    }
    if (ev.type === 'tokens') return !r.yours || ev.player === you;
    if (ev.type === 'counters') { if (ev.notEffect && !r.any) return false; const c = all[ev.id] || E.chars(g, ev.id); if (r.kind && ev.kind !== r.kind) return false; if (r.group && !(c && E.inGroup(g, Object.assign({}, c, { id: ev.id, controller: g.obj[ev.id].controller }), r.group, { src: srcObj.id, controller: you }))) return false; return !!c && (!r.onYourPermanent || (c.controller === you && (g.obj[ev.id].zone === 'battlefield'))); }
    if (ev.type === 'damage') return false;
    return false;
  }

  function apply(r, ev) {
    const n = Object.assign({}, ev);
    if (r.moveTo) n.to = r.moveTo;
    if (r.times) n.n = ev.n * r.times;
    if (r.plus) n.n = ev.n + r.plus;
    return n;
  }

  // The player affected (or the controller of the affected object) picks the order when several apply (616.1); each applies once (614.5, 616.1f).
  E.replaceEvent = function* (g, ev) {
    const used = new Set();
    for (;;) {
      const apps = candidates(g, ev).filter(c => !used.has(c.key));
      if (!apps.length) return ev;
      let pick = apps[0];
      if (apps.length > 1) {
        const who = ev.player != null ? ev.player : ev.id != null && g.obj[ev.id] ? (ev.type === 'move' ? g.obj[ev.id].owner : g.obj[ev.id].controller) : ev.to && ev.to.player != null ? ev.to.player : g.turn.active;
        const key = yield { who, type: 'chooseReplacement', options: apps.map(a => a.key), event: ev.type };
        pick = apps.find(a => a.key === key); if (!pick) throw E.fail('pick one of the replacement effects');
      }
      used.add(pick.key);
      ev = apply(pick.r, ev);
      E.logEvent(g, { type: 'replaced', by: pick.src, event: ev.type });
    }
  };

  // Moves one object with replacement effects applied. Returns its new id (or null if it didn't move).
  E.move = function* (g, id, to, opts = {}) { const ids = yield* E.moveTogether(g, [id], to, opts); return ids[0] != null ? ids[0] : null; };

  // Events that happen at the same time share a batch number, so "whenever one or more ..." triggers once for them (603.2c).
  E.startBatch = g => { if (g.batch != null) return false; g.batch = ++g.seq; g.batched = []; return true; };
  E.endBatch = (g, own) => { if (own) g.batch = null; };

  // Moves objects at the same time (e.g. "Destroy all creatures"): every abilities that looks back sees them all leave together (603.10a).
  E.moveTogether = function* (g, ids, to, opts = {}) {
    const plans = [];
    for (const id of ids) {
      const o = g.obj[id]; if (!o) continue;
      if (o.token && !['battlefield', 'stack'].includes(o.zone)) continue;   // a token that has left the battlefield can't move again or come back (111.8)
      if (to === 'battlefield' && !o.token && ['graveyard', 'library'].includes(o.zone) && E.chars(g, id).types.includes('creature') && E.staticsWith(g, 'cagedCreatures').length) continue;   // "Creature cards in graveyards and libraries can't enter the battlefield."
      if (to === 'battlefield' && E.baseChars(g, Object.assign({}, o, { zone: 'battlefield', face: opts.face || 0 })).types.some(t => t === 'instant' || t === 'sorcery')) continue;   // 400.4a: it stays where it is
      let ev = { type: 'move', id, from: o.zone, to, token: !!o.token, owner: o.owner, controller: o.controller };
      ev = yield* E.replaceEvent(g, ev);
      if (!ev) continue;
      ev.to = yield* E.commanderInstead(g, id, ev.to);   // 903.9b
      if (ev.to === 'battlefield') { const ok = yield* asItEnters(g, ev, opts); if (!ok) continue; }
      plans.push(ev);
    }
    const leaving = plans.filter(p => p.from === 'battlefield').map(p => p.id);
    g.leftTogether = leaving.map(id => ({ id, abilities: E.chars(g, id).abilities, controller: g.obj[id].controller }));
    const out = [], held = [], own = E.startBatch(g);   // held: what entered. It triggers abilities only once all of it is there with its counters (603.6a, 614.12)
    for (const p of plans) {
      const extra = p.to === 'battlefield' ? { copy: p.copy || null, chosen: p.chosen || null, attachTo: p.attachTo || opts.attachTo || null, tapped: !!(p.tapped || opts.tapped) } : { copy: null, attachTo: null };
      const nid = E.moveRaw(g, p.id, p.to, Object.assign({}, opts, extra, { cause: opts.cause, held }));
      out.push(nid);
      // "You may have ~ enter as a copy of ... When you do, exile that card." (603.12)
      if (p.copied != null && g.obj[nid]) g.pending.push({ src: nid, controller: g.obj[nid].controller, ability: { kind: 'triggered', name: 'when you do', trigger: { on: 'reflexive' }, effect: [{ t: 'exile', what: { bound: 'copied' } }], targets: [] }, event: null, srcLki: E.lookup(g, nid), bound: { copied: [{ obj: p.copied }] } });
    }
    g.leftTogether = null;
    for (const nid of out) if (g.obj[nid] && g.obj[nid].zone === 'battlefield') yield* E.entering(g, nid, opts);
    for (const e of held) E.matchTriggers(g, e);
    E.endBatch(g, own);
    if (leaving.length && g.untils.some(u => leaving.includes(u.event.leaves))) yield* E.checkUntils(g, { left: leaving });   // "until ~ leaves the battlefield" (610.3)
    return out;
  };

  // Choices made as a permanent is about to enter (614.12a): "enter as a copy of" (707.5) and what an Aura will enchant (303.4f-g).
  // Returns false when the object doesn't move after all.
  function* asItEnters(g, ev, opts) {
    const o = g.obj[ev.id], who = opts.controller != null ? opts.controller : o.controller;
    const probe = Object.assign({}, o, { zone: 'battlefield', face: opts.face || 0, copy: null }), base = E.baseChars(g, probe);
    const copyAb = base.abilities.find(a => a.kind === 'static' && a.entersAsCopy);
    if (copyAb) {
      const c = copyAb.entersAsCopy, all = E.allChars(g);
      const choices = c.zone === 'graveyard' ? [].concat(...g.players.map(p => p.zones.graveyard)).filter(x => x !== ev.id && E.inGroup(g, Object.assign({}, E.chars(g, x), { id: x }), c.of, { src: ev.id, controller: who }))
        : E.permanents(g).filter(p => E.inGroup(g, all[p.id], c.of, { src: ev.id, controller: who }, all)).map(p => p.id);
      if (choices.length && (!c.optional || (yield { who, type: 'yesNo', why: 'enter as a copy of a creature', id: ev.id }))) {
        const pick = E.checkPick(yield { who, type: 'chooseCards', from: choices, min: 1, max: 1, why: 'the creature to copy' }, choices, 1, 1);
        ev.copy = E.applyCopyExceptions(E.copiableFace(g, g.obj[pick[0]]), c.except && c.except.keepName ? Object.assign({}, c.except, { name: base.name }) : c.except); if (c.thenExile) ev.copied = pick[0];
      }
    }
    // Its own "as it enters" and "enters tapped" text counts only if it would have it on the battlefield, with every effect already there (614.12): not under Blood Moon.
    let mine = ev.copy ? ev.copy.abilities : base.abilities;
    if (mine.some(a => a.kind === 'static' && (a.asEnters || a.entersTapped)) && (E.permanents(g).length || g.effects.length)) mine = wouldHave(g, ev, who, opts);
    // "As ~ enters, choose a card name / a basic land type." (614.12a)
    for (const a of mine) if (a.kind === 'static' && a.asEnters) {
      if (a.asEnters === 'cardName') ev.chosen = Object.assign({}, ev.chosen, { name: yield* E.askName(g, who, false) });
      else if (a.asEnters === 'creatureType') { const all2 = E.SUBTYPE_SETS.creature.slice(), t = yield { who, type: 'chooseOption', options: all2, why: 'choose a creature type', id: ev.id }; if (!all2.includes(t)) throw E.fail('choose a creature type'); ev.chosen = Object.assign({}, ev.chosen, { creatureType: t }); }
      else if (a.asEnters === 'color') { const t = yield { who, type: 'chooseColor', options: E.COLORS.slice(), why: 'choose a color', id: ev.id }; if (!E.COLORS.includes(t)) throw E.fail('choose a color'); ev.chosen = Object.assign({}, ev.chosen, { color: t }); }
      else { const opts2 = Object.keys(E.BASIC_LAND_MANA), t = yield { who, type: 'chooseOption', options: opts2, why: 'choose a basic land type', id: ev.id }; if (!opts2.includes(t)) throw E.fail('choose a basic land type'); ev.chosen = Object.assign({}, ev.chosen, { landType: t }); }
    }
    // 614.1c, 614.12: "enters tapped", "enters tapped unless ...", "As ~ enters, you may pay 2 life. If you don't, it enters tapped."
    // The condition is checked and the choice made as it is about to enter, by the player who will control it.
    for (const a of mine) if (a.kind === 'static' && a.entersTapped) {
      const r = a.entersTapped; let tapped = true;
      if (r.unless) tapped = !E.condition(g, { src: ev.id, controller: who, bound: {}, entering: true }, r.unless);
      if (r.unlessPayLife != null && E.canPayLife(g, who, r.unlessPayLife) && (yield { who, type: 'yesNo', why: 'pay ' + r.unlessPayLife + ' life so it enters untapped', id: ev.id })) { E.payLife(g, who, r.unlessPayLife); tapped = false; }
      // "As ~ enters, you may reveal an Island or Swamp card from your hand. If you don't, ~ enters tapped."
      if (r.unlessReveal) { const pool = g.players[who].zones.hand.filter(id => id !== ev.id && E.inGroup(g, Object.assign({}, E.chars(g, id), { id }), r.unlessReveal, { controller: who })); if (pool.length) { const pick = E.checkPick(yield { who, type: 'chooseCards', from: pool, min: 0, max: 1, why: 'reveal so it enters untapped' }, pool, 0, 1); if (pick.length) { E.reveal(g, pick, who); tapped = false; } } }
      if (tapped) ev.tapped = true;
    }
    // "Creatures your opponents control enter tapped." (614.1c): as it would be on the battlefield
    if (E.mustEnterTapped(g, Object.assign({}, base, ev.copy ? { types: ev.copy.types, subtypes: ev.copy.subtypes, supertypes: ev.copy.supertypes || [], colors: ev.copy.colors } : {}, { id: ev.id, controller: who }))) ev.tapped = true;
    const kinds = ev.copy ? ev.copy.subtypes : base.subtypes;
    if (kinds.includes('Aura') && !opts.attachTo) {
      const enchant = (ev.copy ? ev.copy.abilities : base.abilities).find(a => a.kind === 'keyword' && a.name === 'enchant');
      const options = enchant ? E.enchantOptions(g, enchant, who, ev.id) : [];
      if (!options.length) { if (ev.from === 'stack') ev.to = 'graveyard'; else return false; return true; }   // 303.4g
      const pick = yield { who, type: 'chooseTargets', spec: 'enchant', filter: enchant.filter, min: 1, max: 1, options, why: 'what it will enchant (not targeted)' };
      const ref = (Array.isArray(pick) ? pick : []).find(r => options.some(x => E.sameRef(x, r)));
      if (!ref) throw E.fail('choose what the Aura will enchant');
      ev.attachTo = ref;
    }
    return true;
  }

  E.mustEnterTapped = (g, c) => E.staticsWith(g, 'othersEnterTapped').some(x => E.inGroup(g, c, x.v, x));

  // The abilities a permanent about to enter would have on the battlefield: tried on a copy of the game.
  function wouldHave(g, ev, who, opts) {
    const im = E.clone(g), o = im.obj[ev.id], from = E.zoneList(im, o.zone, o.owner), at = from.indexOf(o.id); if (at >= 0) from.splice(at, 1);
    Object.assign(o, { zone: 'battlefield', controller: who, face: opts.face || 0, copy: ev.copy ? E.clone(ev.copy) : null, attachedTo: null, counters: {}, damage: 0 }); im.zones.battlefield.push(o.id);
    return E.chars(im, o.id).abilities;
  }

  // What an Aura could enchant (702.5): objects or players that match its enchant ability; "enchant" isn't targeting, so hexproof doesn't matter.
  E.enchantOptions = (g, enchant, controller, auraId) => E.steady(g, () => enchantOptions(g, enchant, controller, auraId));
  const enchantOptions = (g, enchant, controller, auraId) => {
    const out = [], f = enchant.filter;
    if (f.kind === 'player') { for (const pl of g.players) if (!pl.lost && !E.hasProtection(g, { player: pl.id }, { src: auraId }) && !(f.opponent && pl.id === controller)) out.push({ player: pl.id }); return out; }
    const all = E.allChars(g);
    for (const o of E.permanents(g)) if (o.id !== auraId && E.inGroup(g, Object.assign({}, all[o.id], { id: o.id, controller: o.controller }), f.group || {}, { src: auraId, controller }, all) && !E.hasProtection(g, { obj: o.id }, { src: auraId })) out.push({ obj: o.id });
    return out;
  };

  // What happens as a permanent enters (614.1c, 614.12): counters it enters with. A planeswalker enters with its printed loyalty (306.5b).
  // A permanent spell cast for its dash cost makes its delayed triggered ability now (608.3g, 702.109a).
  E.entering = function* (g, id, opts = {}) {
    const o = g.obj[id], c = E.chars(g, id);
    if (o.cast && o.cast.alt === 'dash' && c.abilities.some(a => a.kind === 'keyword' && a.name === 'dash'))
      g.delayed.push({ id: 'd' + (++g.seq), createdSeq: g.seq, trigger: { on: 'step', step: 'end', afterTurn: g.turn.n, afterStepIndex: g.turn.stepIndex }, effect: [{ t: 'bounce', what: { bound: 'dashed' } }],
        controller: o.controller, src: id, srcLki: E.lookup(g, id), targets: {}, bound: { dashed: [{ obj: id }] }, madeTurn: g.turn.n });
    if (o.cast && o.cast.alt === 'warp' && c.abilities.some(a => a.kind === 'keyword' && a.name === 'warp'))   // 702.185a
      g.delayed.push({ id: 'd' + (++g.seq), createdSeq: g.seq, trigger: { on: 'step', step: 'end', afterTurn: g.turn.n, afterStepIndex: g.turn.stepIndex }, effect: [{ t: 'warpExile', what: { bound: 'warped' } }],
        controller: o.controller, src: id, srcLki: E.lookup(g, id), targets: {}, bound: { warped: [{ obj: id }] }, madeTurn: g.turn.n });
    if (c.types.includes('planeswalker') && c.loyalty != null) yield* E.putCounters(g, id, 'loyalty', c.loyalty, o.controller, true);
    for (const w of opts.withCounters || []) yield* E.putCounters(g, id, w.kind, w.n, o.controller, true);   // "return it to the battlefield with a +1/+1 counter on it" (614.1c)
    if (c.abilities.some(a => a.kind === 'static' && a.entersPrepared)) E.prepare(g, id);   // "~ enters prepared." (723.3a)
    for (const a of c.abilities) if (a.kind === 'static' && a.entersWith) {
      const n = E.quantity(g, { src: id, controller: o.controller, x: opts.x != null ? opts.x : o.x }, a.entersWith.n);
      if (n > 0) yield* E.putCounters(g, id, a.entersWith.kind === 'sunburst' ? (c.types.includes('creature') ? '+1/+1' : 'charge') : a.entersWith.kind, n, o.controller, true);
    }
  };
})(ENGINE);
