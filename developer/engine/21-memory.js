// The game's memory (design: "Added after the design test"): the log of what happened, who can see each card,
// and remembered objects (last known information lives in g.lki, written by E.remember).
(function (E) {
  'use strict';

  // Every event goes into the log, by turn and step, and is checked for triggered abilities at once (603.2).
  E.logEvent = (g, ev, held) => {   // held: a list to keep the event in; whoever passes it calls E.matchTriggers once everything about it is done
    ev.seq = ++g.seq; ev.turn = g.turn.n; ev.step = g.turn.step; ev.active = g.turn.active;
    if (g.batch != null) ev.batch = g.batch;   // things that happen at the same time, for "whenever one or more ..." (603.2c)
    g.log.push(ev);
    if (ev.to === 'battlefield' || ev.type === 'control' || ev.type === 'phaseIn') E.checkBlessing(g);   // at once, before triggers are checked (702.131b, d)
    if (held) held.push(ev); else if (E.matchTriggers) E.matchTriggers(g, ev);
    return ev;
  };

  // Events of a type this turn (or in the whole game with all = true) that pass a test.
  E.events = (g, type, test, all) => g.log.filter(e => e.type === type && (all || e.turn === g.turn.n) && (!test || test(e)));

  // Who can see what (400.2): public zones are seen by everyone; a card in a hidden zone only by the players in its `seen` list.
  E.PUBLIC_ZONES = ['battlefield', 'stack', 'exile', 'graveyard', 'command'];
  E.canSee = (g, p, id) => { const o = g.obj[id]; if (!o) return false; if (E.PUBLIC_ZONES.includes(o.zone) && !o.faceDown) return true; return o.seen.includes(p); };

  // Reveal (701.20): every player sees the cards. Look at: only that player does.
  E.reveal = (g, ids, by) => { const all = g.players.map(p => p.id); for (const id of ids) { const o = g.obj[id]; for (const p of all) if (!o.seen.includes(p)) o.seen.push(p); } E.logEvent(g, { type: 'reveal', ids: ids.slice(), cards: ids.map(id => g.obj[id].card), by }); };
  E.lookAt = (g, p, ids) => { for (const id of ids) { const o = g.obj[id]; if (!o.seen.includes(p)) o.seen.push(p); } E.logEvent(g, { type: 'look', player: p, ids: ids.slice() }); };

  // The game as one player may know it: hidden cards they can't see show only that a card is there.
  // A computer opponent and every other player get only this view, never the full state.
  E.viewFor = (g, p) => {
    const v = E.clone(Object.assign({}, g, { cards: null })), keep = new Set(); v.cards = Object.assign({}, g.cards);   // a full copy: what is hidden is taken out of it
    for (const id in v.obj) {
      const o = v.obj[id];
      if (E.canSee(g, p, +id)) { keep.add(o.card); continue; }
      v.obj[id] = { id: o.id, zone: o.zone, owner: o.owner, controller: o.controller, hidden: true };
    }
    for (const name in v.cards) if (!keep.has(name) && !v.log.some(e => e.type === 'move' && E.PUBLIC_ZONES.includes(e.to) && e.card === name)) delete v.cards[name];
    v.log = v.log.map(e => (e.type === 'move' && !E.PUBLIC_ZONES.includes(e.from) && !E.PUBLIC_ZONES.includes(e.to) && !(e.to === 'hand' && e.owner === p) ? Object.assign({}, e, { card: null }) : e));
    for (const id in v.lki) if (!E.PUBLIC_ZONES.includes(v.lki[id].zone) && !(v.lki[id].zone === 'hand' && v.lki[id].owner === p)) v.lki[id] = { id: +id, hidden: true };
    v.seed = null;   // the random numbers to come are no one's to know
    return v;
  };
})(ENGINE);
