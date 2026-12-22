// The table: one shared game with a referee (design: "two players, or four in Commander, share one game, and one rules engine referees it.
// Each hand and library stays hidden from the others"). The table holds the only real game. A seat sends answers and gets back its own view.
// How the messages travel between devices is not decided here: everything a seat sends or receives is plain data.
(function (E) {
  'use strict';

  // What one seat is sent: the game as that player may know it, with nothing that could give a hidden card away, not even its number.
  // since: only what happened after this event (seq), so a seat doesn't get the whole history each time.
  E.tableView = (g, seat, since = 0) => {
    const v = E.viewFor(g, seat);
    v.known = Object.keys(v.cards).sort(); delete v.cards;   // names only: each device has its own card data
    for (const pl of v.players) pl.zones.library = pl.zones.library.map(id => { if (!v.obj[id].hidden) return id; delete v.obj[id]; return null; });
    for (const id in v.lki) if (v.lki[id].hidden) delete v.lki[id];
    v.log = v.log.filter(e => e.seq > since).map(e => {
      if (e.type === 'look' && e.player !== seat) return Object.assign({}, e, { ids: null, n: e.ids.length });
      if (e.type === 'move' && e.from === 'library') return Object.assign({}, e, { oldId: null });
      return e.type === 'move' && e.to === 'library' && e.card == null ? Object.assign({}, e, { newId: null }) : e;
    });
    v.commanders = E.commanderView(g);   // each one's place, tax and damage dealt; everyone knows these (903)
    delete v.replacementsUsed; delete v.seed; delete v.refusal;
    return v;
  };

  // seats: [{ name, deck: [card names], kind: 'person' | 'computer' }]. A game of Commander has format: 'commander', and each seat its commanders: [card names].
  E.table = (setup, defs) => {
    const edh = setup.format === 'commander';
    const s = { seats: setup.seats.map(x => Object.assign({ name: x.name, deck: x.deck.slice(), kind: x.kind === 'computer' ? 'computer' : 'person' }, edh ? { commanders: (x.commanders || []).slice() } : {})), seed: setup.seed == null ? 1 : setup.seed, first: setup.first || 0, life: setup.life || (edh ? 40 : 20) };
    if (edh) for (const x of s.seats) { const wrong = E.commanderProblems(x, defs); if (wrong.length) throw E.fail(x.name + ': ' + wrong.join('; ')); }   // 903.5
    for (const x of s.seats) for (const n of x.deck.concat(x.commanders || [])) if (!defs[n] || !defs[n].playable) throw E.fail('the engine can\'t play ' + n + ' yet');   // a card is played in full or not at all
    return start(s, defs, []);
  };
  // A game goes on from its answers: played again from the start they always lead to the same place.
  E.resumeTable = (saved, defs) => start(E.clone(saved.setup), defs, E.clone(saved.answers));

  function start(setup, defs, answers) {
    let g, gen, q, error = null, tryFrom = null, computers, leaving;
    const log = [];   // [seat, kind of request, answer], or [seat, 'concede']

    const whole = function* () { yield* E.startGame(g, setup.first); while (!g.over) yield* E.playTurn(g); };
    const deal = () => {
      g = E.newGame({ players: setup.seats, defs, seed: setup.seed, life: setup.life }); gen = whole(); leaving = new Set();
      computers = setup.seats.map((x, i) => (x.kind === 'computer' ? E.opponent(i) : null)); q = gen.next().value;
    };
    // Goes to the next request, or to the end of the game. A player who has conceded leaves as soon as no spell or ability is half done.
    const go = ans => {
      let r = gen.next(ans);
      for (;;) {
        if (g.over || r.done) { q = null; return; }
        if (r.value.type === 'priority' && leaving.size) { for (const p of leaving) E.playerLoses(g, p, 'conceded'); leaving.clear(); if (g.over) { q = null; return; } if (!g.players[r.value.who].lost) r.value.options = E.actions(g, r.value.who); }
        if (!leaving.has(r.value.who) && !g.players[r.value.who].lost) { q = r.value; return; }
        r = gen.next(E.quickAnswer(g, r.value));   // the rest of what they had begun is finished for them
      }
    };
    const concede = seat => {
      if (E.livePlayers(g).length <= 2) { E.playerLoses(g, seat, 'conceded'); q = null; return; }   // 104.3a
      leaving.add(seat);
      if (q.who === seat && q.type !== 'priority') go(E.quickAnswer(g, q)); else if (q.type === 'priority') { for (const p of leaving) E.playerLoses(g, p, 'conceded'); leaving.clear(); if (q.who === seat) go({ act: 'pass' }); else q.options = E.actions(g, q.who); }
    };
    const replay = list => {
      deal(); log.length = 0; tryFrom = null;
      for (const [seat, kind, ans] of list) {
        if (kind === 'concede') { concede(seat); log.push([seat, kind]); continue; }
        if (!q || q.who !== seat || q.type !== kind) throw E.fail('this game was saved by another version of the engine and can\'t go on');
        if (kind === 'priority') tryFrom = ans && ans.act !== 'pass' ? log.length : null;
        log.push([seat, kind, ans]); go(E.clone(ans));
      }
    };

    // Gives one answer. A refused one leaves the game exactly as it was before the player began that action.
    const give = (seat, ans) => {
      const at = log.length, kind = q.type;
      if (kind === 'priority') tryFrom = ans && ans.act !== 'pass' ? at : null;
      log.push([seat, kind, ans]);
      try { go(E.clone(ans)); } catch (e) {   // the answer broke a rule (an illegal block, the wrong number of cards): back to where it was asked
        const why = e.engine ? e.message : 'that isn\'t an answer to ' + kind; replay(log.slice(0, at)); return { ok: false, why };
      }
      if (g.refusal) {   // the engine undid a play that couldn't be finished; what was answered on the way is forgotten too
        const why = g.refusal; delete g.refusal; if (tryFrom != null) log.length = tryFrom; tryFrom = null; return { ok: false, why };
      }
      return { ok: true };
    };
    const playComputers = () => {
      while (q && computers[q.who]) {
        const seat = q.who, asked = q; let ans; try { ans = computers[seat](g, q); } catch (e) { ans = E.quickAnswer(g, q); }
        const r = give(seat, plain(ans)); if (!r.ok && q && asked.type !== 'priority' && q.type === asked.type && q.who === seat) { const r2 = give(seat, plain(E.quickAnswer(g, q))); if (!r2.ok) throw E.fail('the computer has no answer to ' + q.type + ': ' + r2.why); }
      }
    };
    const plain = x => (x === undefined ? null : JSON.parse(JSON.stringify(x)));
    const tooBig = (x, deep = 0) => (typeof x === 'number' ? !(Math.abs(x) <= 1e6) : x && typeof x === 'object' ? deep > 6 || Object.keys(x).length > 500 || Object.values(x).some(y => tooBig(y, deep + 1)) : typeof x === 'string' && x.length > 300);

    const table = {
      // Whose answer the game waits for, or null when it is over.
      get waitingFor() { return q ? q.who : null; },
      get over() { return g.over; }, get winner() { return g.winner; },
      // What a seat sees: its view, and the request when it is the one asked. The others are only told who is deciding.
      view(seat, since) {
        if (!setup.seats[seat]) throw E.fail('no such seat');
        const mine = q && q.who === seat; let ask = null; if (mine) { ask = plain(Object.assign({}, q, { at: undefined })); }
        return { seat, game: E.tableView(g, seat, since), waitingFor: q ? q.who : null, ask };
      },
      // A seat's answer: { ok: true }, or { ok: false, why } with the game unchanged.
      answer(seat, reply) {
        if (!q) return { ok: false, why: 'the game is over' };
        if (q.who !== seat) return { ok: false, why: 'it isn\'t your decision now' };
        let ans; try { ans = plain(reply); } catch (e) { return { ok: false, why: 'that isn\'t an answer' }; }
        if (tooBig(ans) || (q.type === 'chooseNumber' && q.max == null && ans > 1000)) return { ok: false, why: 'that isn\'t an answer to ' + q.type };
        const r = give(seat, ans); playComputers(); return r;
      },
      // 104.3a: a player may concede at any time, and leaves the game.
      concede(seat) {
        if (!q || !g.players[seat] || g.players[seat].lost || leaving.has(seat)) return { ok: false, why: 'you aren\'t in the game' };
        if (tryFrom != null && q.type !== 'priority') { const list = log.slice(0, tryFrom); replay(list); }   // a spell half cast is taken back first
        concede(seat); log.push([seat, 'concede']); tryFrom = null; playComputers(); return { ok: true };
      },
      // Everything needed to go on later or on another device (plain data; it holds every card, so it stays with the referee).
      save: () => plain({ setup, answers: log }),
      game: () => g, request: () => q   // for the referee and the tests only, never sent to a seat
    };
    replay(answers); playComputers();
    return table;
  }
})(ENGINE);
