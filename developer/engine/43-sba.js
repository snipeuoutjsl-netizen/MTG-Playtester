// State-based actions (704): checked whenever a player would receive priority, all at once, again until none happen (704.3).
(function (E) {
  'use strict';

  E.stateBasedActions = function* (g) {
    let any = false;
    for (;;) {
      const did = yield* once(g);
      if (!did) return any;
      any = true;
      if (g.over) return any;
    }
  };

  function* once(g) {
    let did = false;
    // 704.5a life 0 or less, 704.5b drew from an empty library, 704.5c ten poison counters
    for (const p of g.players) if (!p.lost && (p.life <= 0 || p.drewFromEmpty || p.poison >= 10 || E.commanderLethal(p))) { E.playerLoses(g, p.id, p.life <= 0 ? 'life' : p.drewFromEmpty ? 'empty library' : p.poison >= 10 ? 'poison' : 'commander damage'); did = true; }
    if (g.over) return true;
    if (g.leftGame) { const left = g.leftGame; g.leftGame = null; if (g.untils.some(u => left.includes(u.event.leaves))) { yield* E.checkUntils(g, { left }); did = true; } }
    // 704.5d a token not on the battlefield, 704.5e a copy of a spell not on the stack
    for (const id of Object.keys(g.obj).map(Number)) { const o = g.obj[id]; if (o.token && o.zone !== 'battlefield' && o.zone !== 'stack' && !E.prepareCopyStays(g, o)) { E.zoneList(g, o.zone, o.owner).splice(E.zoneList(g, o.zone, o.owner).indexOf(id), 1); delete g.obj[id]; did = true; } }
    let all = E.allChars(g); const blessed = g.players.map(p => p.blessing).join(); E.checkBlessing(g, all); if (g.players.map(p => p.blessing).join() !== blessed) all = E.allChars(g);   // what depends on the city's blessing changes at once
    const dies = [], pwDies = [], legends = {};
    for (const o of E.permanents(g)) {
      const c = all[o.id];
      if (c.types.includes('creature')) {
        if (c.toughness != null && c.toughness <= 0) dies.push(o.id);   // 704.5f
        else if (c.toughness != null && (o.damage >= c.toughness && o.damage > 0 || o.deathtouched && o.damage > 0) && !E.hasKeyword(c, 'indestructible')) dies.push(o.id);   // 704.5g, 704.5h (destroyed)
      }
      if (c.types.includes('planeswalker') && !(o.counters.loyalty > 0)) pwDies.push(o.id);   // 704.5i
      if (c.supertypes.includes('legendary')) { const k = o.controller + '|' + c.name; (legends[k] = legends[k] || []).push(o.id); }
    }
    // 704.5m: an Aura attached to an illegal object or player, or to nothing, goes to its owner's graveyard (303.4c-d)
    const auras = E.permanents(g).filter(o => all[o.id].subtypes.includes('Aura') && all[o.id].types.includes('enchantment')), fits = E.steady(g, () => new Map(auras.map(o => { const k = all[o.id].abilities.find(a => a.kind === 'keyword' && a.name === 'enchant'); return [o.id, k && o.attachedTo ? E.enchantOptions(g, k, o.controller, o.id) : []]; })), all);
    for (const o of auras) {
      const c = all[o.id];
      const enchant = c.abilities.find(a => a.kind === 'keyword' && a.name === 'enchant');
      const at = o.attachedTo;
      let legal = !!(at && enchant) && !c.types.includes('creature');
      if (legal && at.obj != null) { const t = g.obj[at.obj]; legal = !!t && t.zone === 'battlefield' && t.id !== o.id && fits.get(o.id).some(r => r.obj === t.id); }
      if (legal && at.player != null) legal = fits.get(o.id).some(r => r.player === at.player);
      if (!legal && o.bestowed) { o.bestowed = false; o.attachedTo = null; E.logEvent(g, { type: 'unattach', id: o.id }); did = true; }   // 702.103f: it stays, as a creature again
      else if (!legal) dies.push(o.id);
    }
    // 704.5n, 704.5p: an Equipment attached to something it can't equip, or any other permanent that isn't an Aura, becomes unattached and stays
    for (const o of E.permanents(g)) if (o.attachedTo && !all[o.id].subtypes.includes('Aura') && !E.canEquip(g, o.id, o.attachedTo, all)) { o.attachedTo = null; E.logEvent(g, { type: 'unattach', id: o.id }); did = true; }
    // 704.5s: a Saga with at least as many lore counters as its final chapter number, and no chapter ability of it waiting or on the stack, is sacrificed
    const sagas = [];
    for (const o of E.permanents(g)) {
      const c = all[o.id], chapters = c.abilities.filter(a => a.kind === 'triggered' && a.trigger.on === 'chapter');
      if (!c.subtypes.includes('Saga') || !chapters.length) continue;
      const final = Math.max(...[].concat(...chapters.map(a => a.trigger.n)));   // 715.2d
      const waiting = g.pending.some(w => w.src === o.id && w.ability.trigger && w.ability.trigger.on === 'chapter') || g.zones.stack.some(id => g.obj[id].ability && g.obj[id].ability.chapter && g.obj[id].ability.src === o.id);
      if ((o.counters.lore || 0) >= final && !waiting) sagas.push(o.id);
    }
    // 704.5q: +1/+1 and -1/-1 counters on the same permanent cancel out
    for (const o of E.permanents(g)) { const a = o.counters['+1/+1'] || 0, b = o.counters['-1/-1'] || 0; if (a && b) { const n = Math.min(a, b); o.counters['+1/+1'] -= n; o.counters['-1/-1'] -= n; did = true; } }
    const toGrave = [...new Set(dies.concat(pwDies))];
    // 704.5j legend rule: the controller keeps one of each name
    for (const k in legends) if (legends[k].length > 1) {
      const p = +k.split('|')[0], keep = yield { who: p, type: 'chooseCards', from: legends[k], min: 1, max: 1, why: 'legend rule: keep one' };
      const ids = E.checkPick(keep, legends[k], 1, 1);
      for (const id of legends[k]) if (id !== ids[0] && !toGrave.includes(id)) toGrave.push(id);
    }
    if (toGrave.length || sagas.length) {
      // all at once (704.3); a sacrificed Saga is still put into the graveyard at the same time
      yield* E.moveTogether(g, toGrave.concat(sagas.filter(id => !toGrave.includes(id))), 'graveyard', { cause: 'sba' });
      for (const id of sagas) E.logEvent(g, { type: 'sacrifice', player: (g.lki[id] || {}).controller, oldId: id, sba: true });
      return true;   // what this put into a graveyard counts from the next check on (704.3)
    }
    if (g.variant === 'commander' && (yield* E.commandersHome(g))) did = true;   // 704.6d
    return did;
  }

  // A player who loses leaves the game (104.3, 800.4a). With one player left, that player wins (104.2a).
  E.playerLoses = (g, p, why) => {
    const pl = g.players[p]; if (pl.lost) return;
    pl.lost = true; E.logEvent(g, { type: 'lose', player: p, why });
    if (g.monarch === p) E.monarchLeft(g);   // 726.4
    if (E.livePlayers(g).length > 1) {   // 800.4a: everything they own leaves the game, in every zone
      const gone = g.zones.battlefield.filter(id => g.obj[id].owner === p && !g.obj[id].phasedOut).map(id => g.obj[id]);
      for (const o of Object.values(g.obj)) if (o.owner === p) { if (['battlefield', 'stack'].includes(o.zone)) E.remember(g, o.id); const list = E.zoneList(g, o.zone, p), at = list.indexOf(o.id); if (at >= 0) list.splice(at, 1); delete g.obj[o.id]; }
      // then effects that gave them control of something end, abilities they control on the stack cease to exist, and what they still control is exiled
      for (const id of g.zones.battlefield) { const o = g.obj[id]; if (o.controller === p && o.enteredFor != null && o.enteredFor !== p && !g.players[o.enteredFor].lost) { o.controller = o.enteredFor; o.controlSince = g.turn.n; } }
      for (const id of g.zones.stack.slice()) if (g.obj[id].controller === p) { if (g.obj[id].ability) { E.remember(g, id); g.zones.stack.splice(g.zones.stack.indexOf(id), 1); delete g.obj[id]; } else E.moveRaw(g, id, 'exile', { cause: 'player left' }); }
      for (const o of gone) E.logEvent(g, { type: 'move', from: 'battlefield', to: 'outside', oldId: o.id, newId: null, card: o.card, token: !!o.token, owner: o.owner, controller: o.controller, cause: 'player left' });   // leaving the game is leaving the battlefield (603.6c)
      g.leftGame = (g.leftGame || []).concat(gone.map(o => o.id), g.zones.battlefield.filter(id => g.obj[id].controller === p));   // for "until ~ leaves the battlefield" (610.3)
      for (const id of g.zones.battlefield.slice()) if (g.obj[id].controller === p) E.moveRaw(g, id, 'exile', { cause: 'player left' });
    }
    const left = E.livePlayers(g);
    if (left.length <= 1) { g.over = true; g.winner = left.length ? left[0] : null; E.logEvent(g, { type: 'gameOver', winner: g.winner }); }
  };
  E.playerWins = (g, p) => { for (const q of g.players) if (q.id !== p && !q.lost) E.playerLoses(g, q.id, 'another player won'); };
})(ENGINE);
