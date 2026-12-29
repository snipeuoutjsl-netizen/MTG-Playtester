// Starting the game (103), turns, steps and priority (500-514, 117), and combat (506-511).
(function (E) {
  'use strict';

  const next = (g, p) => { const n = g.players.length; for (let i = 1; i <= n; i++) { const q = (p + i) % n; if (!g.players[q].lost) return q; } return p; };

  // 103.5: opening hands of seven, with London mulligans (each player may shuffle back and draw seven again, then puts one card on the bottom for each mulligan).
  E.startGame = function* (g, first = 0) {
    g.turn.active = first; g.firstPlayer = first;
    for (const p of E.apnap(g)) yield* E.draw(g, p, 7);
    for (const p of E.apnap(g)) {
      let m = 0; const free = g.players.length > 2 ? 1 : 0;   // 103.5c: in a multiplayer game the first mulligan doesn't count
      while (m < 7 + free && (yield Object.assign({ who: p, type: 'mulligan', mulligans: m }, free && !m ? { free: true } : {}))) {
        m++;
        const pl = g.players[p];
        for (const id of pl.zones.hand.slice()) E.moveRaw(g, id, 'library', { cause: 'mulligan' });
        E.shuffle(g, pl.zones.library); yield* E.draw(g, p, 7);
      }
      const down = Math.max(0, m - free);
      if (down) {
        const hand = g.players[p].zones.hand.slice();
        const pick = E.checkPick(yield { who: p, type: 'chooseCards', from: hand, min: down, max: down, why: 'put on the bottom of your library' }, hand, down, down);
        for (const id of pick) E.moveRaw(g, id, 'library', { position: 'bottom', cause: 'mulligan' });
      }
      g.players[p].mulligans = m;
    }
    // 103.6: cards that may begin the game on the battlefield, in turn order, after mulligans
    for (const p of E.apnap(g)) for (const id of g.players[p].zones.hand.slice()) {
      if (!E.baseChars(g, g.obj[id]).abilities.some(a => a.kind === 'static' && a.openingHand)) continue;
      if (yield { who: p, type: 'yesNo', why: 'begin the game with ' + g.obj[id].card + ' on the battlefield', id }) yield* E.move(g, id, 'battlefield', { cause: 'opening hand' });
    }
    g.turn.n = 0;
  };

  E.playGame = function* (g, maxTurns = 50) { while (!g.over && g.turn.n < maxTurns) yield* E.playTurn(g); };

  E.playTurn = function* (g) {
    g.turn.n++;
    if (g.turn.n > 1) {
      // 500.7: extra turns come right after this one, the last one created first; then the turn order goes on from where it was
      const prev = g.turn.active, was = g.turn.order != null ? g.turn.order : prev; let extra = null; while (g.extraTurns && g.extraTurns.length && extra == null) { const q = g.extraTurns.pop(); if (!g.players[q].lost) extra = q; }
      if (extra != null) { if (g.turn.order == null) g.turn.order = prev; g.turn.active = extra; } else { g.turn.active = next(g, was); g.turn.order = null; } const n = g.players.length; E.endEffectsAtTurnStart(g, extra != null ? (extra + n - 1) % n : was, g.turn.active); }
    const ap = g.players[g.turn.active];
    ap.lastTurnStart = g.turn.n; for (const p of g.players) p.landsThisTurn = 0;
    E.logEvent(g, { type: 'turn', player: g.turn.active });
    g.extraPhases = [];
    for (let i = 0; i < E.STEPS.length && !g.over; i++) {
      yield* oneStep(g, i);
      if (!E.STEPS[i + 1] || E.STEPS[i + 1][0] !== E.STEPS[i][0]) yield* extraPhases(g, E.STEPS[i][0]);
    }
    g.combat = null;
  };
  function* oneStep(g, i) {
    const [phase, step] = E.STEPS[i];
    g.turn.phase = phase; g.turn.step = step; g.turn.stepIndex = i;
    if (step === 'declare blockers' || step === 'combat damage') if (!g.combat || !g.combat.attackers.length) return;   // 508.8
    yield* E.runStep(g, phase, step, i);
    E.emptyPools(g);   // 106.4
  }
  // Phases an effect added after this one: they come directly after it, the most recently added first (500.8).
  function* extraPhases(g, after) {
    while (!g.over) {
      const k = g.extraPhases.map(x => x.after).lastIndexOf(after); if (k < 0) return;
      for (const ph of g.extraPhases.splice(k, 1)[0].phases) { for (let i = 0; i < E.STEPS.length && !g.over; i++) if (E.STEPS[i][0] === ph) yield* oneStep(g, i); yield* extraPhases(g, ph); }
    }
  }

  E.runStep = function* (g, phase, step, i) {
    const ap = g.turn.active;
    if (step === 'untap') {   // 502: no player gets priority
      E.logEvent(g, { type: 'step', step, phase, stepIndex: i });
      E.phaseInFor(g, ap);   // 502.1 (no permanent has the phasing keyword yet, so nothing phases out here)
      // "~ doesn't untap during your untap step.", "Enchanted creature doesn't untap during its controller's untap step."
      const no = E.staticsWith(g, 'doesntUntap'), stay = no.length || g.effects.some(e => e.rule === 'doesntUntap') ? E.permanents(g).filter(o => o.controller === ap && (no.some(x => E.inGroup(g, Object.assign({}, E.chars(g, o.id), { id: o.id, controller: ap }), x.v, x)) || g.effects.some(e => e.rule === 'doesntUntap' && e.ids.includes(o.id)))).map(o => o.id) : [];
      for (const e of g.effects) if (e.rule === 'doesntUntap') e.ids = e.ids.filter(id => g.obj[id] && g.obj[id].controller !== ap);   // "during its controller's next untap step": this was that step
      g.effects = g.effects.filter(e => e.rule !== 'doesntUntap' || e.ids.length);
      for (const id of g.zones.battlefield) {   // an exerted permanent doesn't untap in the untap step of the player who exerted it (701.43a)
        const o = g.obj[id], ex = (o.exerted || []).includes(ap); if (ex) o.exerted = o.exerted.filter(x => x !== ap);
        if (!o.phasedOut && o.controller === ap && o.tapped && !ex && !stay.includes(id)) E.untap(g, id);
      }
      // "Untap all permanents you control during each other player's untap step."
      for (const x of E.staticsWith(g, 'untapInOthers')) if (x.controller !== ap) for (const o of E.permanents(g).filter(q => q.tapped && q.controller === x.controller && E.inGroup(g, Object.assign({}, E.chars(g, q.id), { id: q.id, controller: q.controller }), x.v, x))) E.untap(g, o.id);
      return;
    }
    if (step === 'cleanup') return yield* cleanup(g, i);
    E.logEvent(g, { type: 'step', step, phase, stepIndex: i });
    if (phase === 'main1') {   // 703.4f, 715.3c: a lore counter on each Saga with chapter abilities the active player controls (a turn-based action, not an effect)
      for (const o of E.permanents(g)) { const c = E.chars(g, o.id); if (o.controller === ap && c.subtypes.includes('Saga') && c.abilities.some(a => a.kind === 'triggered' && a.trigger.on === 'chapter')) yield* E.putCounters(g, o.id, 'lore', 1, ap, false, { notEffect: true }); }
    }
    if (step === 'draw') { if (!(g.turn.n === 1 && g.players.length === 2)) yield* E.draw(g, ap, 1); }   // 504.1, 103.8a
    if (step === 'declare attackers') yield* declareAttackers(g);
    if (step === 'declare blockers') yield* declareBlockers(g);
    if (step === 'combat damage') {
      const fs = E.steady(g, () => combatants(g).some(id => firstish(g, id)));
      if (fs) { yield* combatDamage(g, true); yield* E.priority(g); E.emptyPools(g); if (g.over) return; }   // 510.4
      yield* combatDamage(g, false);
    }
    yield* E.priority(g);
    if (step === 'end of combat') g.combat = null;   // 511.3
  };

  function* cleanup(g, i) {
    for (;;) {
      E.logEvent(g, { type: 'step', step: 'cleanup', phase: 'ending', stepIndex: i });
      const ap = g.players[g.turn.active], over = E.noMaxHand(g, ap.id) ? 0 : ap.zones.hand.length - ap.maxHand;   // 514.1
      if (over > 0) {
        const hand = ap.zones.hand.slice(), pick = E.checkPick(yield { who: ap.id, type: 'chooseCards', from: hand, min: over, max: over, why: 'discard down to ' + ap.maxHand }, hand, over, over);
        for (const id of pick) { const card = g.obj[id].card, nid = yield* E.move(g, id, 'graveyard', { cause: 'cleanup' }); E.logEvent(g, { type: 'discard', player: ap.id, newId: nid, card }); }
      }
      for (const id of g.zones.battlefield) { const o = g.obj[id]; o.damage = 0; o.deathtouched = false; }   // 514.2, phased-out permanents too
      const lasts = e => e.duration !== 'eot' && !(e.duration && e.duration.endOfTurnOf === g.turn.active && g.turn.n > e.duration.after);   // "until the end of your next turn": not the turn it was made in
      for (const e of g.effects) if (e.rule === 'controlUntil' && !lasts(e)) for (const id of e.ids) if (g.obj[id] && g.obj[id].zone === 'battlefield' && g.obj[id].controller === e.to && !g.players[e.back].lost) E.setController(g, id, e.back);   // borrowed "until end of turn"
      g.effects = g.effects.filter(lasts); g.permissions = g.permissions.filter(lasts); g.delayed = g.delayed.filter(d => d.repeat !== 'eot');
      // 514.3a: if state-based actions or triggers happen now, players get priority and there's another cleanup step
      const sba = yield* E.stateBasedActions(g); if (g.over) return;
      if (!sba && !g.pending.length) return;
      yield* E.priority(g); if (g.over) return;
    }
  }

  // Priority (117): before a player receives priority, state-based actions are checked and triggered abilities go on the stack (117.5).
  // When every player passes in a row, the top of the stack resolves (117.4) or, with an empty stack, the step ends.
  // E.passing: set while a copy of the game is played on with everyone passing, so what they could do needn't be worked out.
  E.passing = false;
  E.priority = function* (g) {
    let passes = 0, refused = 0;
    g.turn.priority = g.turn.active;
    for (;;) {
      for (;;) { const a = yield* E.stateBasedActions(g); if (g.over) return; const b = yield* E.flushTriggers(g); if (g.over) return; if (!a && !b) break; }
      if (g.players[g.turn.priority].lost) g.turn.priority = next(g, g.turn.priority);   // a player who has left the game doesn't get priority, and isn't counted as passing (800.4)
      const p = g.turn.priority, options = E.passing ? [{ act: 'pass' }] : E.actions(g, p);
      const ch = yield { who: p, type: 'priority', options };
      if (!ch || ch.act === 'pass') {
        if (++passes >= E.livePlayers(g).length) {
          if (!g.zones.stack.length) { g.turn.priority = null; return; }
          yield* E.resolveTop(g); passes = 0; g.turn.priority = g.turn.active; continue;   // 117.3b
        }
        g.turn.priority = next(g, p); continue;
      }
      let r = { ok: true };
      if (ch.act === 'cast') r = yield* E.cast(g, p, ch.id, ch.face || 0, ch.alt || null);
      else if (ch.act === 'activate' || ch.act === 'mana') r = yield* E.activate(g, p, ch.id, ch.idx);
      else if (ch.act === 'land') { const snap = E.fork(g); try { yield* E.playLand(g, p, ch.id, ch.face || 0); } catch (e) { if (!e.engine) throw e; E.restore(g, snap); r = { ok: false, why: e.message }; } }
      else r = { ok: false, why: 'unknown action' };
      if (!r.ok) { g.refusal = r.why; if (++refused > 20) throw E.fail('player ' + p + ' keeps choosing illegal actions: ' + r.why); continue; }
      passes = 0;   // 117.3c: the player who acted gets priority again
    }
  };

  // ---- combat ----
  const firstish = (g, id) => { const c = E.chars(g, id); return c && (E.hasKeyword(c, 'first strike') || E.hasKeyword(c, 'double strike')); };
  const combatants = g => (g.combat ? g.combat.attackers.map(a => a.id).concat(g.combat.blockers.map(b => b.id)) : []).filter(id => g.obj[id] && !g.obj[id].phasedOut);

  // 302.6: a creature can attack only if its controller has controlled it since their most recent turn began, or it has haste.
  // "Enchanted creature can't attack or block.", "~ can't block.": from permanents, and from effects that name the creatures themselves
  E.barred = (g, id, key, c = E.chars(g, id)) => E.staticsWith(g, key).some(x => E.inGroup(g, Object.assign({}, c, { id, controller: g.obj[id].controller }), x.v, x)) || g.effects.some(e => e.rule === key && (e.ids ? e.ids.includes(id) : key !== 'cantAttack' && !!e.group && E.inGroup(g, Object.assign({}, c, { id, controller: g.obj[id].controller }), e.group, { src: e.src, controller: e.controller })));
  E.canAttack = (g, o) => { const c = E.chars(g, o.id); return c.types.includes('creature') && !E.barred(g, o.id, 'cantAttack', c) && !g.effects.some(e => e.rule === 'cantAttack' && !!e.group && E.inGroup(g, Object.assign({}, c, { id: o.id, controller: o.controller }), e.group, { controller: o.controller })) && !o.tapped && !E.hasKeyword(c, 'defender') && (E.hasKeyword(c, 'haste') || o.controlSince < g.players[o.controller].lastTurnStart); };

  // What a player's creatures can attack: each opponent and the planeswalkers other players control (508.1b)
  E.defenders = (g, ap) => E.opponents(g, ap).map(p => ({ player: p })).concat(E.permanents(g).filter(o => o.controller !== ap && E.chars(g, o.id).types.includes('planeswalker')).map(o => ({ obj: o.id })));

  function* declareAttackers(g) {
    const ap = g.turn.active, can = E.permanents(g).filter(o => o.controller === ap && E.canAttack(g, o)).map(o => o.id);
    const defenders = E.defenders(g, ap);
    g.combat = { attackers: [], blockers: [] };
    if (!can.length) return;
    const must = E.mustAttack(g, can), ans = yield Object.assign({ who: ap, type: 'declareAttackers', options: can, defenders }, must.length ? { must } : {}), list = Array.isArray(ans) ? ans : [];
    if (must.some(id => !list.some(a => a.id === id) && defenders.some(d => !E.attackCost(g, [{ id, defender: d }])))) throw E.fail('a creature that attacks each combat if able has to attack');   // 508.1d: one that would cost mana to attack needn't
    const n = E.attackCost(g, list);   // 508.1h-i: a cost to attack is paid as attackers are declared; without it that attack isn't legal
    if (n) {
      const cost = [String(n)], pay = yield { who: ap, type: 'payOptional', cost, why: 'pay {' + n + '} to attack' };
      if (!(pay && pay.pay && (yield* E.payManaNow(g, ap, cost, pay)))) { const free = list.filter(a => !E.attackCost(g, [a])); E.setAttack(g, free, can, defenders); return; }   // not paid: only the attacks that cost nothing
    }
    E.setAttack(g, list, can, defenders);
  }
  // "Creatures can't attack you unless their controller pays {2} for each creature they control that's attacking you."
  E.attackCost = (g, list) => { const st = E.staticsWith(g, 'attackTax'); return list.reduce((n, a) => n + st.reduce((m, x) => m + (a.defender.player === x.controller || (x.v.walkers && a.defender.obj != null && g.obj[a.defender.obj].controller === x.controller) ? x.v.n : 0), 0), 0); };
  E.mustAttack = (g, can) => { const st = E.staticsWith(g, 'mustAttack'); return can.filter(id => { const c = Object.assign({}, E.chars(g, id), { id, controller: g.obj[id].controller }); return st.some(x => E.inGroup(g, c, x.v, x)) || g.effects.some(e => e.rule === 'mustAttack' && (e.ids ? e.ids.includes(id) : E.inGroup(g, c, e.group, { controller: e.controller }))); }); };
  E.setAttack = (g, list, can, defenders) => {
    const ap = g.turn.active;
    for (const a of list) {
      if (!can.includes(a.id) || !defenders.some(d => E.sameRef(d, a.defender)) || g.combat.attackers.some(x => x.id === a.id)) throw E.fail('illegal attack');
      g.combat.attackers.push({ id: a.id, defender: a.defender, blockedBy: [] });
    }
    for (const a of g.combat.attackers) { const o = g.obj[a.id]; if (!E.hasKeyword(E.chars(g, a.id), 'vigilance')) { o.tapped = true; E.logEvent(g, { type: 'tap', id: a.id, attack: true }); } }   // 508.1f
    const own = E.startBatch(g);   // they attack at the same time: "whenever one or more creatures you control attack"
    for (const a of g.combat.attackers) E.logEvent(g, { type: 'attacks', id: a.id, defender: a.defender, defending: a.defender.player != null ? a.defender.player : g.obj[a.defender.obj].controller, player: g.obj[a.id].controller });   // 508.3a
    E.endBatch(g, own);
    if (g.combat.attackers.length) E.logEvent(g, { type: 'youAttack', player: ap, n: g.combat.attackers.length });   // 508.3d
  };

  // Why a creature can't block an attacker, or null when it can. dp is the defending player.
  E.cantBlock = (g, dp, attacker, blocker) => {
    const ac = E.chars(g, attacker), bc = E.chars(g, blocker);
    if (E.barred(g, blocker, 'cantBlock', bc)) return 'that creature can\'t block';
    if (E.barred(g, attacker, 'cantBeBlocked', ac)) return 'that creature can\'t be blocked';
    if (E.hasKeyword(ac, 'shadow') !== E.hasKeyword(bc, 'shadow')) return 'only creatures with shadow can block, and be blocked by, creatures with shadow';   // 702.28b
    if (E.hasKeyword(ac, 'horsemanship') && !E.hasKeyword(bc, 'horsemanship')) return 'only a creature with horsemanship can block it';   // 702.31b
    if (E.hasKeyword(ac, 'fear') && !bc.types.includes('artifact') && !bc.colors.includes('B')) return 'only artifact and black creatures can block a creature with fear';   // 702.36b
    if (E.hasKeyword(ac, 'intimidate') && !bc.types.includes('artifact') && !bc.colors.some(k => ac.colors.includes(k))) return 'only artifact creatures and creatures that share a color can block a creature with intimidate';   // 702.13b
    if (E.hasKeyword(ac, 'skulk') && (bc.power || 0) > (ac.power || 0)) return 'a creature with greater power can\'t block a creature with skulk';   // 702.118b
    for (const x of E.staticsWith(g, 'blockedOnlyBy')) if (E.inGroup(g, Object.assign({}, ac, { id: attacker, controller: g.obj[attacker].controller }), x.v.group, x) && !E.inGroup(g, Object.assign({}, bc, { id: blocker, controller: dp }), x.v.by, x)) return 'that creature can\'t block it';   // "can't be blocked by creatures with power 2 or less"
    if (E.hasKeyword(ac, 'flying') && !E.hasKeyword(bc, 'flying') && !E.hasKeyword(bc, 'reach')) return 'that creature can\'t block a creature with flying';
    if (E.hasProtection(g, { obj: attacker }, { src: blocker })) return 'that creature has protection from the blocker';   // 702.16f
    const lw = ac.abilities.find(x => x.kind === 'keyword' && x.name === 'landwalk' && E.permanents(g).some(o => o.controller === dp && (c => c.types.includes('land') && c.subtypes.includes(x.landType))(E.chars(g, o.id))));
    return lw ? 'that creature can\'t be blocked: you control a ' + lw.landType : null;   // 702.14c
  };
  // 509.1: each defending player declares blockers. Flying: only creatures with flying or reach can block it (702.9b, 702.17b).
  function* declareBlockers(g) {
    for (const dp of E.opponents(g, g.turn.active)) {
      const att = g.combat.attackers.filter(a => g.obj[a.id] && !g.obj[a.id].phasedOut).filter(a => (a.defender.player === dp) || (a.defender.obj != null && g.obj[a.defender.obj] && g.obj[a.defender.obj].controller === dp));
      if (!att.length) continue;
      const all = E.allChars(g), mine = E.permanents(g).filter(o => o.controller === dp && !o.tapped && all[o.id].types.includes('creature')).map(o => o.id);
      if (!mine.length) continue;
      const ans = yield { who: dp, type: 'declareBlockers', attackers: att.map(a => a.id), options: mine };
      E.steady(g, () => { for (const b of Array.isArray(ans) ? ans : []) {   // they are all declared at once (509.1)
        const a = att.find(x => x.id === b.blocks);
        if (!a || !mine.includes(b.id) || g.combat.blockers.some(x => x.id === b.id)) throw E.fail('illegal block');
        const why = E.cantBlock(g, dp, a.id, b.id); if (why) throw E.fail(why);
        g.combat.blockers.push({ id: b.id, blocks: a.id }); a.blockedBy.push(b.id); a.blocked = true;
      } });
    }
    for (const a of g.combat.attackers) if (a.blockedBy.length === 1 && E.hasKeyword(E.chars(g, a.id), 'menace')) throw E.fail('a creature with menace can\'t be blocked except by two or more creatures');   // 702.111b
    for (const b of g.combat.blockers) E.logEvent(g, { type: 'blocks', id: b.id, attacker: b.blocks });
    for (const a of g.combat.attackers) if (a.blockedBy.length) E.logEvent(g, { type: 'blocked', id: a.id, by: a.blockedBy.slice() });
  }

  // 510.1-2: combat damage, all at once. In the first-strike step only first and double strikers deal damage; in the second, the rest and double strikers (510.4).
  function* combatDamage(g, firstStep) {
    const all = E.allChars(g), now = id => all[id] || E.chars(g, id);   // nothing changes until all of it is dealt
    const deals = id => { const c = now(id); if (!c) return false; const fs = E.hasKeyword(c, 'first strike'), ds = E.hasKeyword(c, 'double strike'); return firstStep ? fs || ds : ds || !g.combat.firstDone || !g.combat.hadFirst.includes(id); };   // 510.4: in the second step, those with double strike now, and those that had neither as the first step began
    if (firstStep) { g.combat.firstDone = true; g.combat.hadFirst = g.combat.attackers.concat(g.combat.blockers).map(x => x.id).filter(id => g.obj[id] && deals(id)); }
    const hits = [];
    for (const a of g.combat.attackers) {
      if (!g.obj[a.id] || !deals(a.id)) continue;
      const c = now(a.id), power = Math.max(0, c.power || 0); if (!power) continue;
      const blockers = a.blockedBy.filter(id => g.obj[id]);
      if (!a.blocked) { hits.push({ src: a.id, to: a.defender, n: power }); continue; }
      if (!blockers.length) { if (E.hasKeyword(c, 'trample')) hits.push({ src: a.id, to: a.defender, n: power }); continue; }   // 702.19d
      if (blockers.length === 1 && !E.hasKeyword(c, 'trample')) { hits.push({ src: a.id, to: { obj: blockers[0] }, n: power }); continue; }
      // 510.1c-d: the attacking player divides the damage; with trample, lethal damage to every blocker before any goes to the player (702.19b)
      const ans = yield { who: g.obj[a.id].controller, type: 'assignCombatDamage', attacker: a.id, blockers, n: power, trample: E.hasKeyword(c, 'trample'), lethal: blockers.map(id => lethalFor(g, id, c)) };
      const split = Array.isArray(ans) ? ans : [];
      if (split.reduce((s, d) => s + d.n, 0) !== power || split.some(d => d.n < 0)) throw E.fail('assign all of its damage');
      const toPlayer = split.filter(d => d.ref && d.ref.player != null).reduce((s, d) => s + d.n, 0);
      if (toPlayer && (!E.hasKeyword(c, 'trample') || blockers.some((id, i) => (split.find(d => d.ref && d.ref.obj === id) || { n: 0 }).n < lethalFor(g, id, c)))) throw E.fail('lethal damage must go to every blocker first');
      for (const d of split) if (d.n) hits.push({ src: a.id, to: d.ref, n: d.n });
    }
    for (const b of g.combat.blockers) {
      if (!g.obj[b.id] || !g.obj[b.blocks] || !deals(b.id)) continue;
      const p = Math.max(0, now(b.id).power || 0); if (p) hits.push({ src: b.id, to: { obj: b.blocks }, n: p });
    }
    if (g.effects.some(e => e.rule === 'noCombatDamage') && !E.damageCantBePrevented(g)) return;   // "Prevent all combat damage that would be dealt this turn."
    const own = E.startBatch(g);   // it is all dealt at the same time (510.2)
    for (const h of hits) if (h.to.player == null || !g.players[h.to.player].lost) yield* E.dealDamage(g, h.src, h.to, h.n, { combat: true });
    E.endBatch(g, own);
  }
  // Lethal damage counts damage already marked (702.19b), and 1 is lethal from a deathtouch source (702.2c).
  const lethalFor = (g, id, attackerChars) => { const c = E.chars(g, id), o = g.obj[id]; if (E.hasKeyword(attackerChars, 'deathtouch')) return 1; return Math.max(0, (c.toughness || 0) - o.damage); };
})(ENGINE);
