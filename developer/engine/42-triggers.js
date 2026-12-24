// Triggered abilities (603): they trigger when an event happens and go on the stack the next time a player would receive priority.
(function (E) {
  'use strict';

  // Does a trigger condition match an event? src is the ability's source (its id), you its controller.
  E.triggerMatches = (g, t, ev, src, you) => {
    switch (t.on) {
      case 'enters': return ev.type === 'move' && ev.to === 'battlefield' && (t.self ? ev.newId === src : true)
        && (!t.group || (!!g.obj[ev.newId] && E.inGroup(g, Object.assign({}, E.chars(g, ev.newId), { id: ev.newId, controller: g.obj[ev.newId].controller }), t.group, { src, controller: you }))) && !entersQuietly(g, ev.newId);
      case 'leaves': return ev.type === 'move' && ev.from === 'battlefield' && (!t.to || (Array.isArray(t.to) ? t.to.includes(ev.to) : ev.to === t.to)) && (t.self ? ev.oldId === src : t.obj != null ? ev.oldId === t.obj : true) && (!t.dies || diedAsCreature(g, ev))
        && (!t.group || (l => !!(l && l.chars) && E.inGroup(g, Object.assign({}, l.chars, { id: ev.oldId, controller: l.controller }), t.group, { src, controller: you }))(g.lki[ev.oldId]));   // "dies": a creature put into a graveyard from the battlefield (700.4)
      case 'cast': {
        if (ev.type !== 'cast') return false;
        if (t.self) return ev.id === src;   // "When you cast this spell"
        if (t.by === 'opponent' && ev.player === you) return false;
        if (t.by === 'you' && ev.player !== you) return false;
        if (t.nth && E.events(g, 'cast', e => e.player === ev.player).length !== t.nth) return false;   // "your second spell each turn"
        if (t.spell && t.spell.group && !E.inGroup(g, Object.assign({}, E.chars(g, ev.id), { id: ev.id, controller: ev.player }), t.spell.group, { src, controller: you })) return false;
        if (t.spell && t.spell.mvEqualsCounters) { const o = g.obj[src]; if (!o || ev.manaValue !== (o.counters[t.spell.mvEqualsCounters] || 0)) return false; }
        return true;
      }
      case 'step': return ev.type === 'step' && ev.step === t.step && (t.whose !== 'you' || ev.active === you) && (t.whose !== 'opponent' || ev.active !== you) && (!t.nextTurn || ev.turn > t.afterTurn);   // "the next turn's upkeep"
      case 'mainPhase': return ev.type === 'step' && ev.step === 'main' && ev.active === you;
      // "becomes the target of a spell (or ability)" (603.2e): once per spell or ability, however many times it targets the object
      case 'sacrifices': { if (ev.type !== 'sacrifice' || ev.player !== you) return false; const l = g.lki[ev.oldId]; return !!l && E.inGroup(g, Object.assign({}, l.chars, { id: ev.oldId, controller: l.controller }), t.group, { src, controller: you }); }
      // "whenever a creature you control or a creature spell you control becomes the target of a spell or ability an opponent controls"
      case 'yourCreatureTargeted': { if (ev.type !== 'targeted' || ev.byController === you) return false; const o = ev.target.obj != null ? g.obj[ev.target.obj] : null; return !!o && o.controller === you && ['battlefield', 'stack'].includes(o.zone) && E.chars(g, o.id).types.includes('creature'); }
      case 'becomesTarget': return ev.type === 'targeted' && ev.target.obj === src && (t.of !== 'spell' || ev.bySpell) && (!t.byOpponent || ev.byController !== you);
      case 'dealsCombatDamage': return ev.type === 'damage' && ev.combat && ev.src === src && (t.to !== 'player' || ev.to.player != null)
        && (t.to !== 'playerOrPlaneswalker' || ev.to.player != null || (l => !!(l && l.chars.types.includes('planeswalker')))(E.lookup(g, ev.to.obj)));
      // "whenever an opponent draws a card except the first one they draw in each of their draw steps"
      case 'draws': return ev.type === 'draw' && (t.who !== 'opponent' || (ev.player !== you && E.opponents(g, you).includes(ev.player))) && !(t.exceptFirstInDrawStep && ev.inDrawStep && ev.nthInStep === 1);
      // "whenever an instant or sorcery card leaves your graveyard": looks back at the card as it was there (603.10a)
      case 'leavesZone': {
        if (ev.type !== 'move' || ev.from !== t.from || (t.cardsOnly && ev.token) || (t.owner === 'you' && ev.owner !== you)) return false;
        const l = g.lki[ev.oldId]; return !t.group || (!!l && E.inGroup(g, l.chars, t.group, { src, controller: you }));
      }
      case 'attacks': return ev.type === 'attacks' && (t.self ? ev.id === src : true) && (!t.firstEachTurn || E.events(g, 'attacks', e => e.id === ev.id).length === 1);
      case 'youAttack': return ev.type === 'youAttack' && ev.player === you;   // once for each declaration, however many attack (508.3d)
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
  E.KEYWORD_TRIGGERS = {
    prowess: { kind: 'triggered', name: 'prowess', trigger: { on: 'cast', by: 'you', spell: { group: { notTypes: ['creature'] } } }, effect: [{ t: 'continuous', what: 'self', layers: [{ layer: '7c', op: { mod: [1, 1] } }], duration: 'eot' }], targets: [] }
  };

  const diedAsCreature = (g, ev) => { const l = g.lki[ev.oldId]; return !!(l && l.chars && l.chars.types.includes('creature')); };

  // Called for every event as it's logged (603.2).
  E.matchTriggers = (g, ev) => E.steady(g, () => matchTriggers(g, ev));   // it only notes what triggers
  const matchTriggers = (g, ev) => {
    if (ev.type === 'replaced' || ev.type === 'mana' || ev.type === 'look') return;
    const sources = [];
    if (g.zones.battlefield.length) { const all = E.allChars(g); for (const o of E.permanents(g)) sources.push({ id: o.id, controller: o.controller, abilities: all[o.id].abilities }); }
    // "When you cast this spell" works on the stack (113.6)
    if (ev.type === 'cast' && g.obj[ev.id]) { const own = E.chars(g, ev.id).abilities.filter(a => a.kind === 'triggered' && a.trigger.on === 'cast' && a.trigger.self); if (own.length) sources.push({ id: ev.id, controller: ev.player, abilities: own }); }
    // Leaves-the-battlefield abilities look back in time (603.10a): the object that left, and others that left with it, still count.
    if (ev.type === 'move' && ev.from === 'battlefield') { const l = g.lki[ev.oldId]; if (l && !sources.some(s => s.id === ev.oldId)) sources.push({ id: ev.oldId, controller: l.controller, abilities: l.chars.abilities, gone: true }); for (const x of g.leftTogether || []) if (!sources.some(s => s.id === x.id)) sources.push(Object.assign({ gone: true }, x)); }
    // "Whenever you sacrifice a permanent" looks back too: the permanent sacrificed can be the source itself (603.10a).
    if (ev.type === 'sacrifice') { const l = g.lki[ev.oldId]; if (l && !sources.some(s => s.id === ev.oldId)) sources.push({ id: ev.oldId, controller: l.controller, abilities: l.chars.abilities, gone: true }); }
    for (const s of sources) for (const a0 of s.abilities) {
      const a = a0.kind === 'keyword' && E.KEYWORD_TRIGGERS[a0.name] || a0;   // each instance of such a keyword triggers separately
      if (a.kind !== 'triggered' || !E.triggerMatches(g, a.trigger, ev, s.id, s.controller)) continue;
      if (s.gone && !(a.trigger.on === 'any' ? a.trigger.of : [a.trigger]).some(t => ['leaves', 'sacrifices'].includes(t.on) && E.triggerMatches(g, t, ev, s.id, s.controller))) continue;
      if (a.ifCond && !E.condition(g, { src: s.id, controller: s.controller, bound: {}, event: eventFacts(ev) }, a.ifCond)) continue;   // intervening "if" (603.4)
      if (a.trigger.batch && ev.batch != null) { const k = s.id + ':' + a0.idx; if (g.batched.includes(k)) continue; g.batched.push(k); }   // "one or more": once for everything that happens at the same time
      g.pending.push({ src: s.id, controller: s.controller, ability: a, event: eventFacts(ev), srcLki: E.lookup(g, s.id) });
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
    if (ev.type === 'damage') { if (ev.to.player != null) f.player = ev.to.player; f.srcRef = { obj: ev.src }; }   // "that player" = the player dealt damage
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
