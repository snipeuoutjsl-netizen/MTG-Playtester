// A game for one person against computers, one step at a time, so a screen can show each thing as it happens. The table (95) is still the referee.
(function (E) {
  'use strict';
  // setup: as for E.table, with one seat of kind 'person'. saved: what save() gave. `how` (see E.autoAnswer) can be changed at any time.
  E.solo = (setup, defs, saved) => {
    const kinds = saved ? saved.kinds : setup.seats.map(s => s.kind), me = kinds.indexOf('person');
    const t = saved ? E.resumeTable(saved.table, defs) : E.table(Object.assign({}, setup, { seats: setup.seats.map(s => Object.assign({}, s, { kind: 'person' })) }), defs), computers = kinds.map((k, i) => (k === 'computer' ? E.opponent(i) : null));
    let seen = 0, held = false, undone = null;
    // A play that couldn't be finished was taken back: what happened since is gone from the game's log, so the screen has to forget it too.
    const back = r => { if (!r.ok) { const l = t.game().log, last = l.length ? l[l.length - 1].seq : 0; if (last < seen) { seen = last; undone = last; } } return r; };
    const plain = x => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
    const solo = {
      me, how: {}, get over() { return t.over; }, get waitingFor() { return t.waitingFor; },
      // Answers one request that isn't the person's to decide. 'ask': the person must answer now. 'over': the game has ended. 'more': go on.
      step() {
        const s = t.waitingFor; if (s == null) return 'over';
        if (s === me) { if (held) return 'ask'; const a = E.autoAnswer(t.view(me, 1e15), defs, solo.how); if (a === undefined) return 'ask'; const r = back(t.answer(me, a)); if (!r.ok) solo.why = r.why; return 'more'; }
        const q = t.request(); let a; try { a = computers[s](t.game(), q); } catch (e) { a = E.quickAnswer(t.game(), q); }
        const r = t.answer(s, plain(a)); if (!r.ok && t.waitingFor === s && q.type !== 'priority' && t.request().type === q.type) { const r2 = t.answer(s, plain(E.quickAnswer(t.game(), t.request()))); if (!r2.ok) throw E.fail('the computer has no answer to ' + q.type + ': ' + r2.why); }
        return 'more';
      },
      answer(reply) { if (t.waitingFor !== me) return { ok: false, why: 'it isn\'t your decision now' }; held = false; return back(t.answer(me, reply)); },
      concede: () => t.concede(me),
      // The screen now, with what happened since the last one.
      screen() { const v = t.view(me, seen), l = v.game.log; if (l.length) seen = l[l.length - 1].seq; const s = E.screen(v, defs); if (undone != null) { s.undone = undone; undone = null; } return s; },
      news: () => { const l = t.game().log; return l.length && l[l.length - 1].seq > seen; },
      save: () => ({ kinds, table: t.save() }), table: t
    };
    if (saved) held = true;   // a game that goes on waits for the person first
    return solo;
  };
})(ENGINE);
