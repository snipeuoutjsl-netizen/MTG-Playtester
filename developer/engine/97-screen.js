// What a player's device shows and asks. It works only from what a seat is sent (E.tableView) and the device's own card data, so it is the same
// for a game against the computer and a game over the internet. No drawing here: E.screen gives plain data that any screen can draw.
(function (E) {
  'use strict';

  const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s), low = s => (s ? s.charAt(0).toLowerCase() + s.slice(1) : s);
  const list = a => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
  const many = (n, w) => (n === 1 ? (/^[aeiou]/.test(w) ? 'an ' : 'a ') + w : n + ' ' + w + 's');

  // The view as a game the rules can look at: the device puts its own card data back in. Unknown cards stay unknown.
  E.viewGame = (v, defs) => {
    const cards = {}; for (const n of v.game.known) if (defs[n]) cards[n] = defs[n];
    return Object.assign({}, v.game, { cards, replacementsUsed: {}, players: v.game.players.map(p => Object.assign({}, p, { zones: Object.assign({}, p.zones, { library: p.zones.library.filter(id => id != null) }) })) });
  };
  const known = (g, id) => { const o = g.obj[id]; return !!o && !o.hidden && (!!o.token || !!g.cards[o.card] || !!o.ability); };
  const nameOf = (g, id) => {
    if (known(g, id)) return g.obj[id].ability ? g.obj[id].ability.name : E.chars(g, id).name;
    const l = g.lki[id]; return l && l.chars ? l.chars.name : l && l.card ? l.card : 'a card';
  };
  const words = (text, name) => (text || '').replace(/~/g, name || 'this');
  const refName = (g, r, me) => (r.player != null ? (r.player === me ? 'you' : g.players[r.player].name) : nameOf(g, r.obj));

  // ---- one card as the screen shows it
  const card = (g, id, all) => {
    const o = g.obj[id]; if (!known(g, id)) return { id, hidden: true, owner: o ? o.owner : null };
    if (o.ability) return { id, ability: true, name: o.ability.name, controller: o.controller, art: artOf(g, g.obj[o.ability.src] || g.lki[o.ability.src]), said: words(o.ability.said, nameOf(g, o.ability.src)) };
    const v = E.view(g, id), def = E.def(g, o), f = def.faces[typeof v.face === 'number' ? v.face : 0];
    const c = Object.assign(v, { art: artOf(g, o), text: f.text, printedCost: f.cost, double: def.layout === 'transform' || def.layout === 'modal_dfc' ? def.name : null });
    if (o.zone === 'battlefield') { const ch = all[id]; c.sick = c.types.includes('creature') && !c.tapped && o.controlSince >= g.players[o.controller].lastTurnStart && g.turn.n > 0 && !E.hasKeyword(ch, 'haste') && o.controlSince !== 0; if (o.chosen) c.chosen = Object.values(o.chosen).filter(x => typeof x === 'string').join(', '); }
    if (o.x != null && o.zone === 'stack') c.x = o.x;
    return c;
  };
  // Which picture: the card's name and which side, or a token's looks.
  const artOf = (g, o) => {
    if (!o) return null; const def = o.copy ? null : o.token || g.cards[o.card], name = o.copy ? (o.copy.name || (o.copy.faces && o.copy.faces[0].name)) : def ? def.name : o.card;
    if (o.token && !o.copy) { const f = o.token.faces[0]; return { token: true, name: f.name.replace(/ Token$/, ''), colors: f.colors, power: f.power, toughness: f.toughness, copyOf: o.token.copy ? f.name : null }; }
    return { name, back: !!def && ['transform', 'modal_dfc'].includes(def.layout) && (o.zone === 'stack' ? o.castFace : o.face) === 1 };
  };

  // ---- an action with priority, in words
  const costWords = c => { const out = []; if (!c) return ''; if (c.mana && c.mana.length) out.push(c.mana.map(x => '{' + x + '}').join('')); if (c.tap) out.push('{T}'); if (c.loyalty != null) out.push((c.loyalty > 0 ? '+' : '') + c.loyalty); return out.join(', '); };
  const ALT = { overload: 'Overload', dash: 'Dash', evoke: 'Evoke', bestow: 'Bestow', warp: 'Warp', 'web-slinging': 'Web-slinging', fuse: 'Fuse (both halves)', altCost: 'Alternative cost', flashback: 'Flashback', escape: 'Escape' };
  const actionWords = (g, a) => {
    if (a.act === 'pass') return 'Pass';
    const o = g.obj[a.id], def = E.def(g, o), f = def.faces[a.face || 0];
    if (a.act === 'land') return 'Play ' + f.name;
    if (a.act === 'cast') return (a.alt ? ALT[a.alt] || cap(a.alt) : 'Cast') + ' ' + (a.alt === 'fuse' ? def.name : a.alt ? '· ' + f.name : f.name);
    const c = E.chars(g, a.id), ab = c.abilities.find(x => x.idx === a.idx); if (!ab) return 'Use ' + c.name;
    if (ab.said) return words(ab.said, c.name);
    if (ab.mana) { const e = ab.effect[0] || {}, m = e.mana || e.oneOf; return '{T}: Add ' + (m ? m.map(x => '{' + x + '}').join(e.oneOf ? ' or ' : '') : 'one mana of any color') + '.'; }
    return costWords(ab.cost) + ': ' + cap(ab.name || 'use its ability');
  };

  // ---- what the player is asked
  const ASK = { mulligan: 'Keep this hand?', declareAttackers: 'Declare attackers', declareBlockers: 'Declare blockers', chooseTargets: 'Choose targets', chooseNewTargets: 'Choose new targets', chooseModes: 'Choose', chooseColor: 'Choose a color',
    chooseX: 'Choose X', chooseNumber: 'Choose a number', chooseCards: 'Choose cards', chooseCost: 'Choose how to pay', chooseName: 'Name a card', chooseOption: 'Choose one', chooseDefender: 'Choose what it attacks', chooseReplacement: 'Which happens first?',
    orderTriggers: 'Order your abilities', divide: 'Divide the damage or counters', assignCombatDamage: 'Assign combat damage', payOptional: 'Pay?', yesNo: 'Your choice', priority: '' };
  const costChoice = o => (o.life ? 'Pay ' + o.life + ' life' : o.mana ? 'Pay ' + o.mana.map(x => '{' + x + '}').join('') : o.sacrifice ? 'Sacrifice a permanent' : o.discard ? 'Discard a card' : o.exile || o.exileFrom ? 'Exile cards' : o.evidence ? 'Collect evidence' : o.blight ? 'Blight ' + o.blight : 'Pay the other cost');
  const ask = (g, q, me) => {
    const top = g.zones.stack.length ? g.zones.stack[g.zones.stack.length - 1] : null, srcId = q.id != null && known(g, q.id) ? q.id : q.type === 'priority' || /^declare|^mulligan|^assign/.test(q.type) ? null : top;
    const a = Object.assign({}, q, { title: ASK[q.type] || 'Your choice', detail: '', source: null }); delete a.purpose;
    if (srcId != null && known(g, srcId)) { const o = g.obj[srcId], n = nameOf(g, srcId); a.source = { id: srcId, name: n, said: o.ability ? words(o.ability.said, nameOf(g, o.ability.src)) : (E.def(g, o).faces[o.castFace === 1 ? 1 : 0] || {}).text || '' }; }
    if (q.why && q.type !== 'chooseModes') { const w = cap(words(q.why, a.source && a.source.name)); if (q.type === 'yesNo') a.title = w === 'May' ? 'Do you want to?' : w + '?'; else a.detail = w; }
    if (q.type === 'mulligan') a.detail = q.free ? 'Your first new hand is free.' : q.mulligans ? 'If you keep, ' + many(q.mulligans - (g.players.length > 2 ? 1 : 0), 'card') + ' from it ' + (q.mulligans - (g.players.length > 2 ? 1 : 0) === 1 ? 'goes' : 'go') + ' to the bottom of your library.' : 'A new hand has seven cards again, and one goes to the bottom of your library.';
    if (q.type === 'chooseModes') { a.title = 'Choose ' + (q.count === q.max || !q.max ? q.count : q.count + ' to ' + q.max); a.modes = Array.from({ length: q.of }, (_, i) => ({ i, ok: q.legal.includes(i), text: words((q.say || [])[i] || 'Option ' + (i + 1), a.source && a.source.name) })); }
    if (q.type === 'chooseTargets' || q.type === 'chooseNewTargets') { const lo = q.type === 'chooseNewTargets' ? q.current.length : q.min, hi = q.type === 'chooseNewTargets' ? q.current.length : q.max; a.min = lo; a.max = Math.min(hi, q.options.length); a.title = q.spec === 'enchant' ? 'What will it enchant?' : lo === hi ? 'Choose ' + many(lo, 'target') : lo ? 'Choose ' + lo + ' to ' + a.max + ' targets' : 'Choose up to ' + many(a.max, 'target').replace(/^an? /, 'one '); }
    if (q.type === 'chooseCards') { a.title = q.min === q.max ? 'Choose ' + many(q.min, 'card') : q.min ? 'Choose at least ' + q.min : 'Choose any you want' + (q.max < q.from.length ? ', up to ' + q.max : ''); }
    if (q.convoke) { a.title = 'Tap creatures to help pay?'; a.detail = 'Convoke: each one you tap pays for {1} or one mana of its color. Choose none to pay with mana only.'; }
    if (q.type === 'chooseCost') a.choices = q.options.map((o, i) => ({ i, ok: q.payable.includes(i), text: costChoice(o) }));
    if (q.type === 'chooseReplacement') a.choices = q.options.map(k => ({ i: k, ok: true, text: (/^(\w+):(\d+)/.test(k) ? cap(k.split(':')[0]) + ' (' + nameOf(g, +k.split(':')[1]) + ')' : nameOf(g, +k.split(':')[0])) }));
    if (q.type === 'chooseDefender' || q.type === 'declareAttackers') a.places = (q.defenders || q.options).map(r => ({ ref: r, text: refName(g, r, me) }));
    if (q.type === 'divide') a.shares = q.among.map(r => ({ ref: r, text: cap(refName(g, r, me)) }));
    if (q.type === 'assignCombatDamage') { a.detail = nameOf(g, q.attacker) + ' deals ' + q.n + '. ' + (q.trample ? 'Lethal damage must go to every blocker before the rest can go through.' : ''); const at = g.combat && g.combat.attackers.find(x => x.id === q.attacker); a.shares = q.blockers.map((id, i) => ({ ref: { obj: id }, text: nameOf(g, id), lethal: q.lethal[i] })).concat(q.trample && at ? [{ ref: at.defender, text: cap(refName(g, at.defender, me)) }] : []); a.start = E.quickAnswer(g, q); }
    if (q.type === 'payOptional') { a.title = cap(q.why.replace(/ or not$/, '')) + '?'; a.detail = ''; const y = E.quickAnswer(g, q); a.yes = y.pay ? y : null; }
    if (q.type === 'chooseX' && q.cost) { let x = 0; while (x < 60 && E.planPayment(g, me, E.withX(q.cost, x + 1), null)) x++; a.most = x; a.detail = 'You may pay ' + q.cost.map(s => '{' + s + '}').join('') + '.'; }
    else if (q.type === 'chooseX') { a.most = null; const o = top != null ? g.obj[top] : null; if (o && !o.ability) { const cost = E.chars(g, top).cost || []; if (cost.includes('X')) { let x = 0; while (x < 60 && E.planPayment(g, me, E.withX(cost, x + 1), { spell: top })) x++; a.most = x; } } }
    if (q.type === 'priority') { a.actions = q.options.filter(o => o.act !== 'pass').map(o => Object.assign({ do: o, id: o.id, mana: o.act === 'mana', text: actionWords(g, o) }, o.act === 'cast' || o.act === 'activate' ? { ok: E.affordable(g, me, o) } : { ok: true })); delete a.options; }
    return a;
  };

  // ---- the log, in sentences
  E.logWords = (g, e, me) => {
    const who = p => (p === me ? 'You' : g.players[p].name), v = (p, w, s) => who(p) + ' ' + (p === me ? w : s || (/(s|sh|ch|x)$/.test(w) ? w + 'es' : w + 's')), n = id => nameOf(g, id), to = r => refName(g, r, me);
    switch (e.type) {
      case 'turn': return { turn: true, player: e.player, text: (e.player === me ? 'Your turn' : g.players[e.player].name + '’s turn') + ' · ' + e.turn };
      case 'draw': return { player: e.player, text: v(e.player, 'draw') + ' ' + (e.player === me ? n(e.newId) : 'a card') };
      case 'playLand': return { player: e.player, text: v(e.player, 'play') + ' ' + n(e.id) };
      case 'move': {
        const c = e.card || (e.newId != null ? n(e.newId) : n(e.oldId));
        if (e.to === 'stack' && e.cause === 'cast') return { player: e.controller, big: true, text: v(g.obj[e.newId] ? g.obj[e.newId].controller : e.owner, 'cast', 'casts') + ' ' + c };
        if (e.created) return { player: e.controller, text: v(e.controller, 'create') + ' ' + n(e.newId) };
        if (e.from === 'battlefield' && e.to === 'graveyard') return { player: e.owner, text: n(e.oldId) + (((g.lki[e.oldId] || {}).chars || { types: [] }).types.includes('creature') ? ' dies' : ' goes to the graveyard') };
        if (e.from === 'battlefield' && e.to === 'hand') return { player: e.owner, text: n(e.oldId) + ' returns to its owner’s hand' };
        if (e.to === 'exile' && e.card) return { player: e.owner, text: c + ' is exiled' };
        if (e.from === 'graveyard' && e.to === 'battlefield') return { player: e.owner, text: c + ' returns to the battlefield' };
        if (e.from === 'graveyard' && e.to === 'hand' && e.card) return { player: e.owner, text: c + ' returns to ' + (e.owner === me ? 'your' : g.players[e.owner].name + '’s') + ' hand' };
        return null;
      }
      case 'activate': return { player: e.player, big: true, text: v(e.player, 'use') + ' ' + n(e.src) };
      case 'trigger': return { player: e.controller, big: true, text: n(e.src != null ? e.src : e.id) + ' triggers' };
      case 'attacks': return { player: e.player, text: n(e.id) + ' attacks ' + to(e.defender) };
      case 'blocks': return { text: n(e.id) + ' blocks ' + n(e.attacker) };
      case 'damage': return { text: n(e.src) + ' deals ' + e.n + ' damage to ' + to(e.to) };
      case 'prevented': return { text: 'Damage from ' + n(e.src) + ' is prevented' };
      case 'lifegain': return { player: e.player, text: v(e.player, 'gain') + ' ' + e.n + ' life' };
      case 'lifeloss': return e.fromDamage ? null : { player: e.player, text: v(e.player, 'lose') + ' ' + e.n + ' life' };
      case 'discard': return { player: e.player, text: v(e.player, 'discard') + ' ' + (e.card || 'a card') };
      case 'countered': return { text: (e.card || 'The spell') + ' is countered' };
      case 'fizzle': return { text: (e.card || 'The spell') + ' has no legal target left' };
      case 'counters': return e.entering && e.kind === 'loyalty' ? null : { text: n(e.id) + ' gets ' + many(e.n, e.kind + ' counter') };
      case 'sacrifice': return e.player != null ? { player: e.player, text: v(e.player, 'sacrifice') + ' ' + n(e.oldId) } : null;
      case 'scry': return { player: e.player, text: v(e.player, 'scry', 'scries') + ' ' + e.n };
      case 'surveil': return { player: e.player, text: v(e.player, 'surveil') + ' ' + e.n };
      case 'mill': return { player: e.player, text: v(e.player, 'mill') + ' ' + many(e.n, 'card') };
      case 'search': return { player: e.player, text: v(e.player, 'search') + ' ' + (e.player === me ? 'your' : 'their') + ' library' };
      case 'reveal': return e.cards && e.cards.length ? { text: list(e.cards) + (e.cards.length === 1 ? ' is' : ' are') + ' revealed' } : null;
      case 'transform': return { text: n(e.id) + ' transforms' };
      case 'control': return { player: e.to, text: v(e.to, 'gain') + ' control of ' + n(e.id) };
      case 'monarch': return { player: e.player, text: v(e.player, 'become') + ' the monarch' };
      case 'lose': return { player: e.player, big: true, text: v(e.player, 'lose') + ' the game (' + ({ life: 'no life left', poison: 'ten poison counters', 'empty library': 'no cards left to draw', 'commander damage': '21 damage from one commander' }[e.why] || e.why) + ')' };
      case 'gameOver': return { big: true, text: e.winner == null ? 'The game is a draw' : v(e.winner, 'win') + ' the game' };
      default: return null;
    }
  };

  // ---- the whole screen for one seat
  E.screen = (v, defs) => {
    const g = E.viewGame(v, defs), me = v.seat;
    return E.steady(g, () => {
      const all = E.allChars(g), cards = {}, add = id => { if (!cards[id]) cards[id] = card(g, id, all); return id; };
      const field = g.players.map(() => []); for (const id of g.zones.battlefield) { add(id); field[g.obj[id].controller].push(id); }
      const players = g.players.map(p => ({ id: p.id, name: p.name, me: p.id === me, life: p.life, poison: p.poison, energy: p.energy, lost: p.lost, blessing: p.blessing, monarch: g.monarch === p.id, hand: p.zones.hand.length, library: v.game.players[p.id].zones.library.length,
        graveyard: p.zones.graveyard.map(add), exile: g.zones.exile.filter(id => g.obj[id].owner === p.id).map(add), command: g.zones.command.filter(id => g.obj[id].owner === p.id).map(add), pool: Object.assign({}, p.pool), battlefield: field[p.id], commanders: v.game.commanders ? v.game.commanders[p.id] : null }));
      g.players[me].zones.hand.forEach(add);
      for (const id in g.obj) if (['hand', 'library'].includes(g.obj[id].zone) && known(g, id)) add(+id);   // cards that were revealed or looked at
      const stack = g.zones.stack.map(id => { add(id); const o = g.obj[id]; return { id, controller: o.controller, targets: [].concat(...Object.values(o.targets || {})).filter(r => r && (r.player != null || r.obj != null)) }; });
      const q = v.ask ? ask(g, v.ask, me) : null; if (q) for (const id of [].concat(q.from || [], q.blockers || [], q.attackers || [])) if (g.obj[id]) add(id);
      if (q && q.type === 'chooseTargets') for (const r of q.options) if (r.obj != null) add(r.obj);
      return { seat: me, over: g.over, winner: g.winner, turn: { n: g.turn.n, active: g.turn.active, phase: g.turn.phase, step: g.turn.step }, waitingFor: v.waitingFor, players, hand: g.players[me].zones.hand.slice(), stack, cards,
        combat: g.combat && g.turn.phase === 'combat' ? { attackers: g.combat.attackers.map(a => ({ id: a.id, defender: a.defender, blockedBy: a.blockedBy.slice() })) } : null, ask: q, log: v.game.log.map(e => { const w = E.logWords(g, e, me); return w && Object.assign(w, { seq: e.seq }); }).filter(Boolean), moved: v.game.log.filter(e => e.type === 'move' && e.newId != null).map(e => [e.oldId == null ? null : e.oldId, e.newId]) };
    });
  };

  // ---- what the device answers by itself, so the player is asked only when there is something to decide. Undefined: ask the player.
  // how: { stops: { mine: [steps], theirs: [steps] }, until: null | 'turn' (pass until the next turn), full: true (never pass by itself) }
  const COMBAT = ['declare attackers', 'declare blockers'];
  E.autoAnswer = (v, defs, how = {}) => {
    const q = v.ask; if (!q) return undefined; const g = E.viewGame(v, defs), me = v.seat;
    switch (q.type) {
      case 'pay': return E.quickAnswer(g, q) || { activate: [], spend: {} };   // it can't be paid: the engine takes the spell back
      case 'yesNo': return q.kicker && q.more && g.zones.stack.length && !E.affordableWith(g, me, g.zones.stack[g.zones.stack.length - 1], q.more) ? false : undefined;   // a kicker that can't be paid isn't offered
      case 'chooseX': return q.cost && !E.planPayment(g, me, E.withX(q.cost, 0), null) ? 0 : undefined;   // it can't be paid at all
      case 'orderTriggers': return new Set(q.names).size < 2 ? null : undefined;
      case 'chooseCards': if (!q.from.length) return []; return q.min === q.from.length && (!q.ordered || q.from.length === 1) ? q.from.slice() : undefined;
      case 'chooseTargets': return q.options.length ? undefined : [];
      case 'chooseModes': return q.legal.length === q.count && (!q.max || q.max === q.count) ? q.legal.slice() : undefined;
      case 'chooseOption': case 'chooseColor': return q.options.length === 1 ? q.options[0] : undefined;
      case 'declareAttackers': return how.until === 'turn' ? [] : undefined;
      case 'declareBlockers': return E.steady(g, () => q.options.some(b => q.attackers.some(a => !E.cantBlock(g, me, a, b)))) ? undefined : [];
      case 'priority': return wantsStop(g, q, me, how) ? undefined : { act: 'pass' };
      default: return undefined;
    }
  };
  const wantsStop = (g, q, me, how) => {
    if (how.full) return true;
    const t = g.turn, mine = t.active === me, stack = g.zones.stack, top = stack.length ? g.obj[stack[stack.length - 1]] : null;
    if (how.until === 'turn' && !(top && top.controller !== me && !mine)) { if (!top || top.controller === me) return false; }
    if (top && top.controller === me) return false;   // let it resolve
    const can = () => E.steady(g, () => q.options.some(a => a.act === 'land' || ((a.act === 'cast' || a.act === 'activate') && E.affordable(g, me, a))));
    if (top) return can();
    if (((how.stops || {})[mine ? 'mine' : 'theirs'] || []).includes(t.step === 'main' ? t.phase : t.step)) return true;
    if (mine) return t.phase === 'main1' || (t.phase === 'main2' && can()) || (COMBAT.includes(t.step) && !!g.combat && g.combat.attackers.length > 0 && can());
    return ((COMBAT.includes(t.step) && !!g.combat && g.combat.attackers.length > 0) || t.step === 'end') && can();
  };
})(ENGINE);
