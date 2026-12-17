// Triggered abilities (603): they trigger when an event happens and go on the stack the next time a player would receive priority.
(function (E) {
  'use strict';

  // Does a trigger condition match an event? src is the ability's source (its id), you its controller.
  E.triggerMatches = (g, t, ev, src, you) => {
    switch (t.on) {
      case 'enters': return ev.type === 'move' && ev.to === 'battlefield' && (t.self ? ev.newId === src : true);
      case 'leaves': return ev.type === 'move' && ev.from === 'battlefield' && (!t.to || ev.to === t.to) && (t.self ? ev.oldId === src : true);
      case 'cast': {
        if (ev.type !== 'cast') return false;
        if (t.by === 'opponent' && ev.player === you) return false;
        if (t.by === 'you' && ev.player !== you) return false;
        if (t.spell && t.spell.mvEqualsCounters) { const o = g.obj[src]; if (!o || ev.manaValue !== (o.counters[t.spell.mvEqualsCounters] || 0)) return false; }
        return true;
      }
      case 'step': return ev.type === 'step' && ev.step === t.step && (t.whose !== 'you' || ev.active === you) && (t.whose !== 'opponent' || ev.active !== you);
      case 'mainPhase': return ev.type === 'step' && ev.step === 'main' && ev.active === you;
      default: return false;
    }
  };

  // Called for every event as it's logged (603.2).
  E.matchTriggers = (g, ev) => {
    if (ev.type === 'replaced' || ev.type === 'mana' || ev.type === 'look') return;
    const sources = [];
    if (g.zones.battlefield.length) { const all = E.allChars(g); for (const o of E.permanents(g)) sources.push({ id: o.id, controller: o.controller, abilities: all[o.id].abilities }); }
    // Leaves-the-battlefield abilities look back in time (603.10a): the object that left, and others that left with it, still count.
    if (ev.type === 'move' && ev.from === 'battlefield') { const l = g.lki[ev.oldId]; if (l && !sources.some(s => s.id === ev.oldId)) sources.push({ id: ev.oldId, controller: l.controller, abilities: l.chars.abilities, gone: true }); for (const x of g.leftTogether || []) if (!sources.some(s => s.id === x.id)) sources.push(Object.assign({ gone: true }, x)); }
    for (const s of sources) for (const a of s.abilities) {
      if (a.kind !== 'triggered' || !E.triggerMatches(g, a.trigger, ev, s.id, s.controller)) continue;
      if (s.gone && a.trigger.on !== 'leaves') continue;
      g.pending.push({ src: s.id, controller: s.controller, ability: a, event: eventFacts(ev), srcLki: E.lookup(g, s.id) });
    }
    // Delayed triggered abilities trigger only once (603.7b).
    for (const d of g.delayed.slice()) {
      const t = d.trigger;
      const ok = t.on === 'nextMainPhase' ? ev.type === 'step' && ev.step === 'main' && ev.active === d.controller && ev.seq > 0 && !(ev.turn === t.afterTurn && ev.stepIndex <= t.afterStepIndex)
        : E.triggerMatches(g, t, ev, d.src, d.controller);
      if (!ok) continue;
      g.delayed.splice(g.delayed.indexOf(d), 1);
      g.pending.push({ src: d.src, controller: d.controller, ability: { kind: 'triggered', name: 'delayed', effect: d.effect, trigger: t }, event: eventFacts(ev), srcLki: d.srcLki, targets: d.targets, bound: d.bound });
    }
  };

  function eventFacts(ev) {
    const f = { type: ev.type, seq: ev.seq };
    if (ev.player != null) f.player = ev.player;
    if (ev.type === 'cast') { f.player = ev.player; f.objRef = { obj: ev.id }; }
    if (ev.newId != null) f.objRef = { obj: ev.newId };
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

  function abilityName(g, w) { const l = w.srcLki; return (l && l.chars ? l.chars.name : 'ability') + (w.ability.name ? ' (' + w.ability.name + ')' : ''); }

  E.putTriggerOnStack = function* (g, w) {
    const id = E.makeObject(g, { card: w.srcLki ? w.srcLki.card : null, owner: w.controller, zone: 'stack' });
    const o = g.obj[id];
    o.ability = { kind: 'triggered', name: abilityName(g, w), src: w.src, effect: w.ability.effect, targets: w.ability.targets, event: w.event, srcLki: w.srcLki };
    o.bound = w.bound || {};
    if (w.targets) { o.targets = w.targets; o.fixedTargets = true; }
    else {
      const ok = yield* E.chooseModesAndTargets(g, o, w.ability, w.controller, { src: w.src, event: w.event });
      if (!ok) { g.zones.stack.splice(g.zones.stack.indexOf(id), 1); delete g.obj[id]; E.logEvent(g, { type: 'triggerRemoved', why: 'no legal targets', src: w.src }); return; }   // 603.3d
    }
    E.logEvent(g, { type: 'trigger', id, src: w.src, controller: w.controller });
  };
})(ENGINE);
