// Triggered abilities (603): they trigger when an event happens and go on the stack the next time a player would receive priority.
(function (E) {
  'use strict';

  // Does a trigger condition match an event? src is the ability's source (its id), you its controller.
  const whoIs = (g, who, p, you) => !who || who === 'any' || (who === 'you' ? p === you : p !== you && E.opponents(g, you).includes(p));
  // The object of an event as it is now, or as it last was, in the group a trigger names?
  const fitsGroup = (g, id, group, src, you) => { const l = E.lookup(g, id); return !!l && !!l.chars && E.inGroup(g, Object.assign({}, l.chars, { id, controller: l.controller }), group, { src, controller: you }); };
  const whose = (g, t, you) => !t.turn || (t.turn === 'you' ? g.turn.active === you : g.turn.active !== you);   // "during your turn"
  E.triggerMatches = (g, t, ev, src, you) => {
    if (!whose(g, t, you)) return false;
    switch (t.on) {
      case 'enters': return ev.type === 'move' && ev.to === 'battlefield' && (t.self ? ev.newId === src : true) && (!t.untapped || !(g.obj[ev.newId] || {}).tapped)
        && (!t.group || (!!g.obj[ev.newId] && E.inGroup(g, Object.assign({}, E.chars(g, ev.newId), { id: ev.newId, controller: g.obj[ev.newId].controller }), t.group, { src, controller: you }))) && !entersQuietly(g, ev.newId);
      case 'leaves': return ev.type === 'move' && ev.from === 'battlefield' && (!t.to || (Array.isArray(t.to) ? t.to.includes(ev.to) : ev.to === t.to)) && (t.self ? ev.oldId === src : t.obj != null ? ev.oldId === t.obj : true) && (!t.dies || diedAsCreature(g, ev))
        && (!t.group || (l => !!(l && l.chars) && E.inGroup(g, Object.assign({}, l.chars, { id: ev.oldId, controller: l.controller }), t.group, { src, controller: you }))(g.lki[ev.oldId]));   // "dies": a creature put into a graveyard from the battlefield (700.4)
      case 'cast': {
        if (ev.type !== 'cast' && !(t.orCopy && ev.type === 'copySpell')) return false;
        if (t.self) return ev.id === src;   // "When you cast this spell"
        if (t.by === 'opponent' && ev.player === you) return false;
        if (t.by === 'you' && ev.player !== you) return false;
        const kind = e => !t.nthOf || (l => !!l && !!l.chars && E.inGroup(g, Object.assign({}, l.chars, { id: e.id, controller: e.player }), t.nthOf, { src, controller: you }))(E.lookup(g, e.id));   // "their first noncreature spell each turn"
        if (t.nth && (!kind(ev) || E.events(g, 'cast', e => e.player === ev.player && kind(e)).length !== t.nth)) return false;   // "your second spell each turn"
        if (t.from && ev.from !== t.from) return false;
        if (t.spell && t.spell.group && !E.inGroup(g, Object.assign({}, E.chars(g, ev.id), { id: ev.id, controller: ev.player }), t.spell.group, { src, controller: you })) return false;
        if (t.spell && t.spell.mvEqualsCounters) { const o = g.obj[src]; if (!o || ev.manaValue !== (o.counters[t.spell.mvEqualsCounters] || 0)) return false; }
        return true;
      }
      case 'step': return ev.type === 'step' && ev.step === t.step && (t.whose !== 'you' || ev.active === you) && (t.whose !== 'opponent' || ev.active !== you) && (!t.nextTurn || ev.turn > t.afterTurn) && (!t.phase || ev.phase === t.phase) && (!t.after || ev.turn > t.afterTurn || ev.stepIndex > t.afterStepIndex);   // "the next turn's upkeep"
      case 'mainPhase': return ev.type === 'step' && ev.step === 'main' && ev.active === you;
      // "becomes the target of a spell (or ability)" (603.2e): once per spell or ability, however many times it targets the object
      case 'sacrifices': { if (ev.type !== 'sacrifice' || !whoIs(g, t.who || 'you', ev.player, you) || (t.group.other && ev.oldId === src)) return false; const l = g.lki[ev.oldId]; return !!l && E.inGroup(g, Object.assign({}, l.chars, { id: ev.oldId, controller: l.controller }), t.group, { src, controller: you }); }
      // "whenever a creature you control or a creature spell you control becomes the target of a spell or ability an opponent controls"
      case 'yourCreatureTargeted': { if (ev.type !== 'targeted' || ev.byController === you) return false; const o = ev.target.obj != null ? g.obj[ev.target.obj] : null; return !!o && o.controller === you && ['battlefield', 'stack'].includes(o.zone) && E.chars(g, o.id).types.includes('creature'); }
      case 'becomesTarget': return ev.type === 'targeted' && (t.group ? ev.target.obj != null && fitsGroup(g, ev.target.obj, t.group, src, you) : ev.target.obj === src) && (t.of !== 'spell' || ev.bySpell) && (!t.byOpponent || ev.byController !== you);
      case 'dealsCombatDamage': return ev.type === 'damage' && ev.combat && ev.src === src && (t.to !== 'player' || ev.to.player != null)
        && (t.to !== 'playerOrPlaneswalker' || ev.to.player != null || (l => !!(l && l.chars.types.includes('planeswalker')))(E.lookup(g, ev.to.obj)));
      // "whenever an opponent draws a card except the first one they draw in each of their draw steps"
      case 'draws': return ev.type === 'draw' && (t.who !== 'you' || ev.player === you) && (!t.nth || ev.nth === t.nth) && (t.who !== 'opponent' || (ev.player !== you && E.opponents(g, you).includes(ev.player))) && !(t.exceptFirstInDrawStep && ev.inDrawStep && ev.nthInStep === 1);
      // "whenever an instant or sorcery card leaves your graveyard": looks back at the card as it was there (603.10a)
      case 'leavesZone': {
        if (ev.type !== 'move' || ev.from !== t.from || (t.cardsOnly && ev.token) || (t.owner === 'you' && ev.owner !== you)) return false;
        const l = g.lki[ev.oldId]; return !t.group || (!!l && E.inGroup(g, l.chars, t.group, { src, controller: you }));
      }
      case 'attacks': return ev.type === 'attacks' && (t.self ? ev.id === src : true) && (!t.group || fitsGroup(g, ev.id, t.group, src, you)) && (!t.you || ev.defender.player === you) && (!t.alone || g.combat.attackers.length === 1) && (!t.firstEachTurn || E.events(g, 'attacks', e => e.id === ev.id).length === 1);
      case 'youAttack': return ev.type === 'youAttack' && ev.player === you;   // once for each declaration, however many attack (508.3d)
      case 'blocks': return ev.type === 'blocks' && (t.self ? ev.id === src : fitsGroup(g, ev.id, t.group, src, you));
      case 'becomesBlocked': return ev.type === 'blocked' && (t.self ? ev.id === src : fitsGroup(g, ev.id, t.group, src, you));   // 509.3c: once, however many block it
      // Damage dealt by an object: { to: 'player' | 'opponent' | 'creature', combat }
      case 'dealsDamage': return ev.type === 'damage' && (!t.combat || ev.combat) && (t.to === 'player' ? ev.to.player != null : t.to === 'opponent' ? ev.to.player != null && ev.to.player !== you
        : t.to === 'creature' || t.to === 'planeswalker' ? ev.to.obj != null && fitsGroup(g, ev.to.obj, { types: [t.to] }, src, you) : true) && (t.self ? ev.src === src : fitsGroup(g, ev.src, t.group, src, you));
      case 'isDealtDamage': return ev.type === 'damage' && ev.to.obj != null && (t.self ? ev.to.obj === src : fitsGroup(g, ev.to.obj, t.group, src, you));
      case 'gainsLife': return ev.type === 'lifegain' && whoIs(g, t.who, ev.player, you);
      case 'losesLife': return ev.type === 'lifeloss' && whoIs(g, t.who, ev.player, you);
      case 'discards': return ev.type === 'discard' && whoIs(g, t.who, ev.player, you) && (!t.group || (!!g.obj[ev.newId] && E.inGroup(g, Object.assign({}, E.chars(g, ev.newId), { id: ev.newId }), t.group, { src, controller: you })));
      case 'tapped': return ev.type === 'tap' && (t.self ? ev.id === src : fitsGroup(g, ev.id, t.group, src, you));   // "becomes tapped": for any reason
      case 'createsToken': return ev.type === 'move' && !!ev.created && ev.controller === you && (!t.group || fitsGroup(g, ev.newId, t.group, src, you));
      case 'playsLand': return ev.type === 'playLand' && whoIs(g, t.who, ev.player, you);
      case 'counterRemoved': return ev.type === 'countersRemoved' && ev.id === src && ev.n > 0 && ev.kind === t.kind && (!t.last || ev.before === ev.n);
      case 'searches': return ev.type === 'search' && ev.player !== you && (ev.of == null || ev.of === ev.player);   // "an opponent searches their library"
      case 'countersPut': return ev.type === 'counters' && ev.kind === t.kind && ev.id === src;
      // "cards are put into your graveyard from anywhere" is never a leaves-the-battlefield ability (603.6c)
      case 'toYourGraveyard': {
        if (ev.type !== 'move' || ev.to !== 'graveyard' || ev.owner !== you || ev.token || !g.obj[ev.newId]) return false;
        if (t.whileCounter && !(g.obj[src] && g.obj[src].counters[t.whileCounter] > 0)) return false;
        return !t.group || E.inGroup(g, Object.assign({}, E.chars(g, ev.newId), { id: ev.newId }), t.group, { src, controller: you });
      }
      // A chapter ability (715.2b): lore counters went from fewer than N to at least N.
      case 'chapter': return ev.type === 'counters' && ev.kind === 'lore' && ev.id === src && t.n.some(N => ev.before < N && ev.before + ev.n >= N);
      case 'any': return t.of.some(x => E.triggerMatches(g, x, ev, src, you));
      default: return false;
    }
  };

  // "Creatures entering don't cause abilities to trigger.": judged as the permanent is on the battlefield, with it and anything that entered with it there
  const entersQuietly = (g, id) => { const st = E.staticsWith(g, 'noEnterTriggers'); if (!st.length || !g.obj[id]) return false; const c = Object.assign({}, E.chars(g, id), { id, controller: g.obj[id].controller }); return st.some(x => E.inGroup(g, c, x.v, x)); };

  // Keywords that are triggered abilities. Prowess (702.108a): "Whenever you cast a noncreature spell, this creature gets +1/+1 until end of turn."
  const died = (kind) => ({ kind: 'triggered', trigger: { on: 'leaves', self: true, to: 'graveyard', dies: true }, ifCond: { hadNo: kind }, effect: [{ t: 'putOntoBattlefield', what: 'eventObject', under: 'owner', counters: [{ kind, n: 1 }] }], targets: [] });
  E.KEYWORD_TRIGGERS = {
    // Exalted (702.83a): "Whenever a creature you control attacks alone, that creature gets +1/+1 until end of turn."
    exalted: { kind: 'triggered', name: 'exalted', trigger: { on: 'attacks', alone: true, group: { types: ['creature'], controller: 'you' } }, effect: [{ t: 'continuous', what: 'eventObject', layers: [{ layer: '7c', op: { mod: [1, 1] } }], duration: 'eot' }], targets: [] },
    // Extort (702.101a): "Whenever you cast a spell, you may pay {W/B}. If you do, each opponent loses 1 life and you gain life equal to the total life lost this way."
    extort: { kind: 'triggered', name: 'extort', trigger: { on: 'cast', by: 'you' }, effect: [{ t: 'mayPay', who: 'you', mana: ['W/B'] }, { t: 'if', cond: { did: true }, body: [{ t: 'loseLife', who: 'each opponent', n: 1 }, { t: 'gainLife', who: 'you', n: { lifeLost: true } }] }], targets: [] },
    undying: Object.assign(died('+1/+1'), { name: 'undying' }),   // 702.93a
    persist: Object.assign(died('-1/-1'), { name: 'persist' }),   // 702.79a
    // Battle cry (702.91a): "Whenever this creature attacks, each other attacking creature gets +1/+0 until end of turn."
    'battle cry': { kind: 'triggered', name: 'battle cry', trigger: { on: 'attacks', self: true }, effect: [{ t: 'continuous', what: { all: { types: ['creature'], attacking: true, other: true } }, layers: [{ layer: '7c', op: { mod: [1, 0] } }], duration: 'eot' }], targets: [] },
    // Storm (702.40a): "When you cast this spell, copy it for each other spell that was cast before it this turn. If the spell has any targets, you may choose new targets for any of the copies."
    storm: { kind: 'triggered', name: 'storm', trigger: { on: 'cast', self: true }, effect: [{ t: 'copySpell', what: 'self', times: { castBefore: true }, newTargets: true }], targets: [] },
    // Cascade (702.85a): "When you cast this spell, exile cards from the top of your library until ..."
    cascade: { kind: 'triggered', name: 'cascade', trigger: { on: 'cast', self: true }, effect: [{ t: 'cascade' }], targets: [] },
    prowess: { kind: 'triggered', name: 'prowess', trigger: { on: 'cast', by: 'you', spell: { group: { notTypes: ['creature'] } } }, effect: [{ t: 'continuous', what: 'self', layers: [{ layer: '7c', op: { mod: [1, 1] } }], duration: 'eot' }], targets: [] }
  };

  const diedAsCreature = (g, ev) => { const l = g.lki[ev.oldId]; return !!(l && l.chars && l.chars.types.includes('creature')); };

  // How many times an ability of a permanent triggers (603.2d): "that ability triggers an additional time", "Permanents entering don't cause abilities of permanents your opponents control to trigger."
  function triggersFor(g, ev, s, l) {
    const came = ev.type === 'move' && ev.to === 'battlefield' ? ev.newId : null, died = ev.type === 'move' && ev.from === 'battlefield' && ev.to === 'graveyard' ? ev.oldId : null, chars = Object.assign({}, l.chars, { id: s.id, controller: s.controller });
    if (came != null && E.staticsWith(g, 'foesEnterTriggers').some(x => x.controller !== s.controller && fitsGroup(g, came, x.v, x.src, x.controller))) return 0;
    let n = 1;
    for (const x of E.staticsWith(g, 'extraTrigger')) {
      if (!E.inGroup(g, chars, x.v.of, { src: x.src, controller: x.controller })) continue;
      if (x.v.cause === 'enters' && !(came != null && fitsGroup(g, came, x.v.by, x.src, x.controller))) continue;
      if (x.v.cause === 'dies') { const d = died != null ? g.lki[died] : null; if (!d || !E.inGroup(g, Object.assign({}, d.chars, { id: died, controller: d.controller }), x.v.by, { src: x.src, controller: x.controller })) continue; }
      n++;
    }
    return n;
  }

  // Called for every event as it's logged (603.2).
  E.matchTriggers = (g, ev) => E.steady(g, () => matchTriggers(g, ev));   // it only notes what triggers
  const matchTriggers = (g, ev) => {
    if (ev.type === 'replaced' || ev.type === 'mana' || ev.type === 'look' || ev.type === 'tappedForMana') return;
    const sources = [];
    if (g.zones.battlefield.length) { const all = E.allChars(g); for (const o of E.permanents(g)) sources.push({ id: o.id, controller: o.controller, abilities: all[o.id].abilities }); }
    // "When you cast this spell" works on the stack (113.6)
    if (ev.type === 'cast' && g.obj[ev.id]) { const own = E.chars(g, ev.id).abilities.filter(a => { const x = (a.kind === 'keyword' && E.KEYWORD_TRIGGERS[a.name]) || a; return x.kind === 'triggered' && x.trigger.on === 'cast' && x.trigger.self; }); if (own.length) sources.push({ id: ev.id, controller: ev.player, abilities: own }); }
    // Leaves-the-battlefield abilities look back in time (603.10a): the object that left, and others that left with it, still count.
    if (ev.type === 'move' && ev.from === 'battlefield') { const l = g.lki[ev.oldId]; if (l && !sources.some(s => s.id === ev.oldId)) sources.push({ id: ev.oldId, controller: l.controller, abilities: l.chars.abilities, gone: true }); for (const x of g.leftTogether || []) if (!sources.some(s => s.id === x.id)) sources.push(Object.assign({ gone: true }, x)); }
    // "Whenever you sacrifice a permanent" looks back too: the permanent sacrificed can be the source itself (603.10a).
    if (ev.type === 'sacrifice') { const l = g.lki[ev.oldId]; if (l && !sources.some(s => s.id === ev.oldId)) sources.push({ id: ev.oldId, controller: l.controller, abilities: l.chars.abilities, gone: true }); }
    for (const s of sources) for (const a0 of s.abilities) {
      const a = a0.kind === 'keyword' && E.KEYWORD_TRIGGERS[a0.name] || a0;   // each instance of such a keyword triggers separately
      if (a.kind !== 'triggered' || !E.triggerMatches(g, a.trigger, ev, s.id, s.controller)) continue;
      if (s.gone && !(a.trigger.on === 'any' ? a.trigger.of : [a.trigger]).some(t => ['leaves', 'sacrifices'].includes(t.on) && E.triggerMatches(g, t, ev, s.id, s.controller))) continue;
      if (a.ifCond && !E.condition(g, { src: s.id, controller: s.controller, bound: {}, event: eventFacts(ev) }, a.ifCond)) continue;   // intervening "if" (603.4)
      if (a.once) { const k = s.id + ':' + a0.idx; g.once = g.once || {}; if (g.once[k] === g.turn.n) continue; g.once[k] = g.turn.n; }   // "This ability triggers only once each turn." (603.2h)
      if (a.trigger.batch && ev.batch != null) { const k = s.id + ':' + a0.idx + (a.trigger.perPlayer ? ':' + ev.to.player : ''); if (g.batched.includes(k)) continue; g.batched.push(k); }   // "one or more": once for everything that happens at the same time
      const l = E.lookup(g, s.id), times = l && l.zone === 'battlefield' ? triggersFor(g, ev, s, l) : 1;
      for (let n = 0; n < times; n++) g.pending.push({ src: s.id, controller: s.controller, ability: a, event: eventFacts(ev), srcLki: E.lookup(g, s.id) });
    }
    // The monarch's two triggered abilities have no source and are controlled by the monarch when they trigger (726.2).
    if (g.monarch != null) {
      if (ev.type === 'step' && ev.step === 'end' && ev.active === g.monarch)
        g.pending.push({ src: null, controller: g.monarch, ability: { kind: 'triggered', name: 'the monarch draws', effect: [{ t: 'draw', who: 'you', n: 1 }], targets: [] }, event: eventFacts(ev), srcLki: null });
      if (ev.type === 'damage' && ev.combat && ev.to.player === g.monarch) { const l = E.lookup(g, ev.src); if (l && l.chars && l.chars.types.includes('creature'))
        g.pending.push({ src: null, controller: g.monarch, ability: { kind: 'triggered', name: 'a creature\'s controller becomes the monarch', effect: [{ t: 'becomeMonarch', who: { controllerOf: 'eventSource' } }], targets: [] }, event: eventFacts(ev), srcLki: null }); }
    }
    // Delayed triggered abilities trigger only once (603.7b).
    for (const d of g.delayed.slice()) {
      const t = d.trigger;
      const ok = t.on === 'nextMainPhase' ? ev.type === 'step' && ev.step === 'main' && ev.active === d.controller && ev.seq > 0 && !(ev.turn === t.afterTurn && ev.stepIndex <= t.afterStepIndex)
        : E.triggerMatches(g, t, ev, d.src, d.controller);
      if (!ok) continue;
      if (!d.repeat) g.delayed.splice(g.delayed.indexOf(d), 1);   // "Whenever you attack this turn" keeps working until the turn ends
      g.pending.push({ src: d.src, controller: d.controller, ability: { kind: 'triggered', name: 'delayed', effect: d.effect, trigger: t, delayed: true }, event: eventFacts(ev), srcLki: d.srcLki, targets: d.targets, bound: d.bound, createdSeq: d.createdSeq });
    }
  };

  function eventFacts(ev) {
    const f = { type: ev.type, seq: ev.seq };
    if (ev.player != null) f.player = ev.player;
    if (ev.type === 'cast') { f.player = ev.player; f.objRef = { obj: ev.id }; }
    if (ev.newId != null) f.objRef = { obj: ev.newId };
    if (ev.oldId != null) f.oldRef = { obj: ev.oldId };
    if (ev.type === 'attacks' || ev.type === 'blocks' || ev.type === 'blocked' || ev.type === 'tap' || ev.type === 'copySpell' || ev.type === 'counters' || ev.type === 'countersRemoved') f.objRef = { obj: ev.id };
    if (ev.defending != null) f.defending = ev.defending;   // 508.5: the player it attacks, or whose planeswalker it attacks
    if (ev.n != null) f.n = ev.n;   // "that much", "that many"
    if (ev.type === 'damage') { if (ev.to.obj != null) f.objRef = { obj: ev.to.obj }; if (ev.to.player != null) f.player = ev.to.player; f.srcRef = { obj: ev.src }; }   // "that player" = the player dealt damage
    if (ev.type === 'targeted') { f.objRef = { obj: ev.by }; f.player = ev.byController; }   // "that spell" = the spell that targeted
    return f;
  }

  // Puts waiting triggered abilities on the stack (603.3b): the active player's first, each player ordering their own.
  E.flushTriggers = function* (g) {
    let any = false;
    while (g.pending.length) {
      const waiting = g.pending.splice(0);
      for (const p of E.apnap(g)) {
        let mine = waiting.filter(w => w.controller === p);
        if (mine.length > 1) {
          const order = yield { who: p, type: 'orderTriggers', count: mine.length, names: mine.map(w => abilityName(g, w)) };
          const ord = Array.isArray(order) ? order : mine.map((_, i) => i);
          if (new Set(ord).size !== mine.length || ord.some(i => !(i >= 0 && i < mine.length))) throw E.fail('put the abilities in an order');
          mine = ord.map(i => mine[i]);
        }
        for (const w of mine) { yield* E.putTriggerOnStack(g, w); any = true; }
      }
    }
    return any;
  };

  function abilityName(g, w) { const l = w.srcLki; return l && l.chars ? l.chars.name + (w.ability.name ? ' (' + w.ability.name + ')' : '') : w.ability.name || 'ability'; }

  E.putTriggerOnStack = function* (g, w) {
    const id = E.makeObject(g, { card: w.srcLki ? w.srcLki.card : null, owner: w.controller, zone: 'stack' });
    const o = g.obj[id];
    o.ability = { kind: 'triggered', name: abilityName(g, w), said: w.ability.said, src: w.src, effect: w.ability.effect, targets: w.ability.targets, event: w.event, srcLki: w.srcLki,
      ifCond: w.ability.ifCond || null, chapter: !!(w.ability.trigger && w.ability.trigger.on === 'chapter'), delayed: !!w.ability.delayed, createdSeq: w.createdSeq != null ? w.createdSeq : null };
    // 107.3m: X in an enters ability is the X of the spell that became the permanent
    const entersSelf = t => !!t && (t.on === 'any' ? t.of.some(entersSelf) : t.on === 'enters' && !!t.self);
    if (w.x != null) o.x = w.x; else if (entersSelf(w.ability.trigger) && w.srcLki && w.srcLki.x != null) o.x = w.srcLki.x;
    o.bound = E.clone(w.bound || {}); o.madeSeq = g.seq; o.triggeredSeq = w.event && w.event.seq != null ? w.event.seq : g.seq;   // put on the stack (701.27g) / triggered (610.3b)
    if (w.targets) { o.targets = w.targets; o.fixedTargets = true; }
    else {
      const ok = yield* E.chooseModesAndTargets(g, o, w.ability, w.controller, { src: w.src, event: w.event });
      if (!ok) { g.zones.stack.splice(g.zones.stack.indexOf(id), 1); delete g.obj[id]; E.logEvent(g, { type: 'triggerRemoved', why: 'no legal targets', src: w.src }); return; }   // 603.3d
    }
    E.logEvent(g, { type: 'trigger', id, src: w.src, controller: w.controller });
    if (!o.fixedTargets) E.logTargeted(g, o, false);
  };

  // "Becomes the target" events (603.2e): one for each different object or player a spell or ability targets, as it is cast, activated or put on the stack.
  E.logTargeted = (g, o, bySpell) => {
    const seen = [];
    for (const k in o.targets || {}) for (const r of o.targets[k]) if (!seen.some(x => E.sameRef(x, r))) seen.push(r);
    for (const r of seen) E.logEvent(g, { type: 'targeted', target: r, by: o.id, byController: o.controller, bySpell });
  };
})(ENGINE);
