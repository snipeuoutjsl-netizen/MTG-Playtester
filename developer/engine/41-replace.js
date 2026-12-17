// Replacement effects (614, 616) and moving objects between zones with them applied.
(function (E) {
  'use strict';

  // Replacement effects that could apply to an event now: from static abilities of permanents (614.1) and from resolved effects.
  function candidates(g, ev) {
    const out = [], all = E.allChars(g);
    for (const o of E.permanents(g)) for (const a of all[o.id].abilities) if (a.kind === 'static' && a.replace && fits(g, a.replace, ev, o, all)) out.push({ key: o.id + ':' + a.idx, r: a.replace, src: o.id, controller: o.controller });
    return out;
  }

  function fits(g, r, ev, srcObj, all) {
    if (r.ev !== ev.type) return false;
    const you = srcObj.controller;
    if (ev.type === 'move') {
      if (r.to && ev.to !== r.to) return false;
      if (r.cardsOnly && ev.token) return false;   // a token isn't a card (111.1)
      if (r.ownerOpponent && ev.owner === you) return false;
      return true;
    }
    if (ev.type === 'tokens') return !r.yours || ev.player === you;
    if (ev.type === 'counters') { const c = all[ev.id] || E.chars(g, ev.id); return !!c && (!r.onYourPermanent || (c.controller === you && (g.obj[ev.id].zone === 'battlefield'))); }
    if (ev.type === 'damage') return false;
    return false;
  }

  function apply(r, ev) {
    const n = Object.assign({}, ev);
    if (r.moveTo) n.to = r.moveTo;
    if (r.times) n.n = ev.n * r.times;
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

  // Moves objects at the same time (e.g. "Destroy all creatures"): every abilities that looks back sees them all leave together (603.10a).
  E.moveTogether = function* (g, ids, to, opts = {}) {
    const plans = [];
    for (const id of ids) {
      const o = g.obj[id]; if (!o) continue;
      let ev = { type: 'move', id, from: o.zone, to, token: !!o.token, owner: o.owner, controller: o.controller };
      ev = yield* E.replaceEvent(g, ev);
      if (ev) plans.push(ev);
    }
    const leaving = plans.filter(p => p.from === 'battlefield').map(p => p.id);
    g.leftTogether = leaving.map(id => ({ id, abilities: E.chars(g, id).abilities, controller: g.obj[id].controller }));
    const out = [];
    for (const p of plans) {
      const nid = E.moveRaw(g, p.id, p.to, Object.assign({}, opts, { cause: opts.cause }));
      out.push(nid);
    }
    g.leftTogether = null;
    for (const nid of out) if (g.obj[nid] && g.obj[nid].zone === 'battlefield') yield* E.entering(g, nid, opts);
    return out;
  };

  // What happens as a permanent enters (614.1c, 614.12): counters it enters with. A planeswalker enters with its printed loyalty (306.5b).
  E.entering = function* (g, id, opts = {}) {
    const o = g.obj[id], c = E.chars(g, id);
    if (c.types.includes('planeswalker') && c.loyalty != null) yield* E.putCounters(g, id, 'loyalty', c.loyalty, o.controller, true);
    for (const a of c.abilities) if (a.kind === 'static' && a.entersWith) {
      const n = E.quantity(g, { src: id, controller: o.controller, x: opts.x != null ? opts.x : o.x }, a.entersWith.n);
      if (n > 0) yield* E.putCounters(g, id, a.entersWith.kind, n, o.controller, true);
    }
  };
})(ENGINE);
