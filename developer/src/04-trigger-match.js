// ---------------------------------------------------------------- v0.99.127 what a trigger read by its grammar (src/04-trigger-grammar.js) means in a game
// The game reports events through fireTrigger(ev, ctx) (src/04). A trigger read by the grammar lists the events it listens for (t.on) and a
// match(src, ev, ctx) that returns one reason per time it triggers (several for "Whenever a creature you control attacks" with three attackers,
// CR 603.2c; once for "one or more"). An event the game does not produce yet is named in t.gNote and never fires: the card says so instead of
// silently doing nothing.
const TG_LOOKBACK = new Set(['dies', 'leaves', 'sacrificed']);   // CR 603.10a: leaves-the-battlefield abilities look back in time
function tgCoreOk(core, c, src) {
  let ti; try { ti = permTypeInfo(c); } catch (e) { return false; }
  const subOk = w => ti.subs.has(w) || (ti.changeling && CREATURE_TYPES.some(x => x.toLowerCase() === w));
  const cs = (() => { try { return cardColorSet(c); } catch (e) { return new Set(); } })();
  for (const n of core.nots) if (ti.types.has(n) || subOk(n) || (TG_COLORS.includes(n) && colorWordOk(n, cs))) return false;
  if (core.colors.length && !(core.anyOr ? core.colors.some(w => colorWordOk(w, cs)) : core.colors.every(w => colorWordOk(w, cs)))) return false;
  const att = () => state.battlefield.filter(x => x.att === c.id);
  for (const a of core.adjs) {
    if (a === 'nontoken' && c.token) return false; if (a === 'token' && !c.token) return false;
    if (a === 'legendary' && !ti.legendary) return false; if (a === 'nonlegendary' && ti.legendary) return false;
    if (a === 'basic' && !ti.basic) return false; if (a === 'nonbasic' && ti.basic) return false; if (a === 'snow' && !ti.types.has('snow')) return false;
    if (a === 'historic' && !(ti.legendary || ti.types.has('artifact') || ti.subs.has('saga'))) return false;   // CR 700.6
    if (a === 'modified' && !(counterCount(c) > 0 || att().some(x => { const s = permTypeInfo(x).subs; return s.has('equipment') || (s.has('aura') && !x.opp); }))) return false;   // CR 700.9
    if (a === 'attacking' && !(c._wasAttacking || (state.combat && (state.combat.attackers || []).some(x => (x && x.id !== undefined ? x.id : x) === c.id)))) return false;
    if (a === 'blocking') return false; if (a === 'face-down' && !c.fd) return false;   // v0.99.135 face-down permanents (src/79-facedown.js)
    if (a === 'tapped' && !c.tapped) return false; if (a === 'untapped' && c.tapped) return false;
    if (a === 'equipped' && !att().some(x => permTypeInfo(x).subs.has('equipment'))) return false;
    if (a === 'enchanted' && !att().some(x => permTypeInfo(x).subs.has('aura'))) return false;
    if (a === 'outlaw' && !['assassin', 'mercenary', 'pirate', 'rogue', 'warlock'].some(subOk)) return false;   // CR 700.15
  }
  for (const n of core.nouns) { if (n === 'token' && !c.token) return false; if (n === 'commander' && !c.isCommander) return false; if (n === 'spell' && !c._asSpell) return false; }
  const want = [...core.types.map(t => ['t', t]), ...core.subs.map(s => ['s', s])];
  if (!want.length) return true;
  const has = ([k, w]) => k === 't' ? ti.types.has(w) : subOk(w);
  return core.anyOr ? want.some(has) : want.every(has);
}
function tgObjOk(np, src, obj) {
  if (!np || !obj) return false;
  if (np.kind === 'self') return obj.id === src.id;
  if (np.kind === 'host') return (src.att !== undefined && src.att === obj.id) || (obj._hostOf || []).includes(src.id);
  if (np.kind !== 'object') return false;
  if (np.other && obj.id === src.id) return false;
  if (np.ctrl === 'you' && obj.opp) return false; if (np.ctrl === 'opp' && !obj.opp) return false;
  return tgCoreOk(np.core, obj, src) && np.quals.every(q => q(obj, src));
}
const tgAlts = (text, card) => { const a = String(text || '').split(/ (?:or|and\/or) (?=(?:~|another\b|equipped\b|enchanted\b|this\b|one or more\b|an?\b))/).map(x => tgNP(x, card)); return a.some(x => !x) ? null : a; };
const tgOppTurn = () => !!(state && (state.oppUpkeepNow || state.oppTurnNow));
// the 1/1 the practice opponent blocks with (src/97): a colorless 1/1 creature with no creature types and no abilities
const TG_PRACTICE_BLOCKER = { id: -7, name: 'Practice blocker', token: true, tk: { types: ['Creature'], pt: '1/1' }, opp: true };
function tgSpellObj(name, type) { return Object.assign({}, cardInfo(name) ? { name } : { name: name || '', token: true, tk: { types: [type || 'Instant'] } }, { id: -8, opp: true, _asSpell: true }); }
// -> the triggers for one condition; one entry per verb (the second and later are `extra`: alternatives of one ability, like CR 113.6k)
function gramTriggers(g, card) {
  const mk = (o) => Object.assign({ gram: true, g, on: [], match: null, gNote: '' }, o);
  if (!g || g.kind === 'unknown') return [];
  if (g.kind === 'at') {
    if (g.next || g.thisTurn || g.whose === 'this') return [mk({ ev: 'g:delayed', gNote: 'a delayed trigger: the spell or ability that creates it sets it up (CR 603.7)' })];
    const steps = g.step === 'main' ? ['main1', 'main2'] : [g.step];
    if (g.whose === 'you') return steps.map((s, i) => mk({ ev: 'step:' + s, extra: i > 0 }));
    if (g.whose === 'each') return steps.map((s, i) => mk({ ev: 'step:' + s, each: s === 'upkeep', extra: i > 0, gPart: s === 'upkeep' ? '' : "it triggers on your turn; your opponent's turn is not played step by step here" }));
    if (g.whose === 'opp') return [mk({ ev: g.step === 'upkeep' ? 'opp-step:upkeep' : 'g:opp-step', gNote: g.step === 'upkeep' ? '' : "your opponent's turn is not played step by step here" })];
    return [mk({ ev: 'g:step', gNote: 'it happens on the turn of a player the app does not follow' })];
  }
  if (g.kind === 'state') {
    if (g.test === 'other') return [mk({ ev: 'g:state', gNote: 'a state trigger (CR 603.8) the app does not check yet' })];
    return [mk({ ev: 'g:state', stateTest: g.test === 'control-no' ? (src) => !state.battlefield.some(x => !x.opp && !(g.other && x.id === src.id) && tgCoreOk(g.core, x, src)) : () => !state.battlefield.some(x => tgCoreOk(g.core, x)) })];
  }
  return g.verbs.map((vb, i) => Object.assign(mk(tgVerbTrigger(g, vb, card)), { extra: i > 0 }));
}
const TG_PAST = { 'face-up': 'was turned face up', enter: 'entered', die: 'died', leave: 'left the battlefield', 'to-gy': 'was put into your graveyard', 'leave-gy': 'left your graveyard', tapped: 'became tapped', untapped: 'became untapped', blocked: 'became blocked', 'tap-mana': 'was tapped for mana', 'dealt-damage': 'was dealt damage', 'deal-damage': 'dealt combat damage' };
// one verb of an event condition -> { ev, on, match, batch, lookBack, gNote | gPart }
function tgVerbTrigger(g, vb, card) {
  const subj = g.subj, mods = g.mods, v = vb.v, players = subj.filter(s => s.kind === 'player'), objs = subj.filter(s => s.kind !== 'player');
  const none = note => ({ ev: 'g:' + v, gNote: note || 'the app does not follow this event yet' });
  if (mods.thisTurn || mods.exiled || mods.craft || mods.emerge || mods.yourMain) return none('it is set up by another effect or depends on something the app does not follow');
  if (subj.some(s => s.kind === 'thing' || s.kind === 'haunt')) return none();
  const batch = subj.some(s => s.batch);
  const turnOk = () => (!mods.yourTurn || !tgOppTurn()) && (!mods.oppTurn || tgOppTurn());
  const first = (src, key) => { if (!mods.firstEachTurn) return true; const k = (src._gFirst = src._gFirst && src._gFirst.turn === state.turn ? src._gFirst : { turn: state.turn, seen: {} }); if (k.seen[key]) return false; k.seen[key] = true; return true; };
  const subjOk = (src, o) => objs.some(np => tgObjOk(np, src, o));
  const self = objs.some(s => s.kind === 'self');
  // an event about one object (ctx.card), the subject being that object
  const objEvent = (on, extra) => ({ ev: 'g:' + v, on: [on], batch, match: (src, ev, ctx) => {
    const o = ctx.card; if (!o || !turnOk() || !subjOk(src, o) || (extra && !extra(src, o, ctx))) return null;
    if (!first(src, v)) return null; return [`${o.name || 'It'} ${TG_PAST[v] || v}.`]; } });
  switch (v) {
    case 'enter': {
      if (players.length) return none();
      const c = vb.comp; let ex = null;
      if (c === 'tapped') ex = (s, o) => !!o.tapped; else if (c === 'untapped') ex = (s, o) => !o.tapped; else if (c === 'under your control') ex = (s, o) => !o.opp;
      else if (/^from (?:your|a) graveyard$/.test(c)) ex = (s, o) => o.enteredFrom === 'graveyard' || !!o.enteredCastFromGy; else if (c) return none(`"enters ${c}" is a detail the app does not check yet`);
      return objEvent('etb', ex);
    }
    case 'die': case 'leave': { if (players.length) return none(); const r = objEvent(v === 'die' ? 'dies' : 'leaves'); r.lookBack = self; return r; }
    case 'to-gy': {
      if (players.length || !/^(?:anywhere|your hand|your library)$/.test(vb.from || 'anywhere')) return none();
      return objEvent('gyenter', (s, o, ctx) => vb.from === 'anywhere' || (vb.from === 'your hand' && ctx.from === 'hand') || (vb.from === 'your library' && ctx.from === 'library'));
    }
    case 'leave-gy': if (vb.whose !== 'your' || players.length) return none("your opponent's graveyard is not followed card by card here"); return objEvent('gyleave');
    case 'tapped': case 'untapped': if (players.length) return none(); return objEvent(v);
    case 'face-up': if (players.length) return none(); return objEvent('faceup');   // v0.99.135 "When this creature is turned face up" (708.8)
    case 'blocked': {
      if (players.length) return none();
      let by = null; if (vb.by) { by = tgAlts(vb.by, card); if (!by) return none(`blocked by "${vb.by}" is a description the app does not read yet`); }
      return objEvent('blocked', (s, o, ctx) => !by || by.some(np => tgObjOk(np, s, ctx.by || TG_PRACTICE_BLOCKER)));
    }
    case 'block': return none("your creatures don't block here: the practice opponent's attacks are not made with creatures you can see");
    case 'tap-mana': {
      if (!players.length) return objEvent('tapmana');
      if (players.some(p => p.who === 'opp')) return none("your opponent's lands are not followed here");
      const ob = tgAlts(vb.obj, card); if (!ob) return none();
      return { ev: 'g:' + v, on: ['tapmana'], batch, match: (src, ev, ctx) => ctx.card && ob.some(np => tgObjOk(np, src, ctx.card)) && turnOk() && first(src, v) ? [`You tapped ${ctx.card.name} for mana.`] : null };
    }
    case 'dealt-damage': {
      if (vb.by) return none(`damage "by ${vb.by}" is a detail the app does not check yet`);
      const cmb = vb.combat, cOk = ctx => !cmb || (cmb === 'combat') === !!ctx.combat;
      if (players.length) { if (!players.every(p => p.who === 'you')) return none('damage to your opponent is not followed as an event here');
        return { ev: 'g:' + v, on: ['damaged'], match: (src, ev, ctx) => ctx.player === 'you' && cOk(ctx) && turnOk() && first(src, v) ? [`You were dealt ${ctx.amount || ''} damage.`.replace(/\s+/g, ' ')] : null }; }
      return objEvent('damaged', (s, o, ctx) => cOk(ctx));
    }
    case 'deal-damage': {
      if (players.length) return none();
      const to = vb.to; let toOk;
      if (vb.combat === 'noncombat') return none('noncombat damage is not followed source by source yet');
      if (!to) toOk = () => true;
      else if (/^(?:a player|an opponent|one of your opponents|defending player|a player or battle|a player or planeswalker|an opponent or planeswalker|one or more players|your opponents|that player)$/.test(to)) toOk = ctx => ctx.to !== 'creature';
      else if (/^(?:a creature|one or more creatures)$/.test(to)) toOk = ctx => ctx.to === 'creature';
      else return none(`damage to "${to}" is not followed as an event here`);
      const r = objEvent('combatdmg', (s, o, ctx) => toOk(ctx));
      if (vb.combat !== 'combat') r.gPart = 'combat damage only: damage it deals in other ways is not followed source by source yet';
      return r;
    }
    case 'attack': {
      const comp = vb.comp || ''; let compOk, m;
      if (!comp || /^(?:a player|an opponent|one of your opponents|a player or planeswalker|one of your opponents or a planeswalker an opponent controls|an opponent or a planeswalker an opponent controls)$/.test(comp)) compOk = () => true;
      else if (comp === 'alone') compOk = atk => atk.length === 1;
      else if (comp === 'the player with the most life or tied for most life') compOk = () => state.oppLife >= state.life;
      else if ((m = comp.match(/^with (one|two|three|four|five) or more creatures$/))) { const n = TG_NUM[m[1]]; compOk = atk => atk.length >= n; }
      else if (/\byou\b|planeswalker you control/.test(comp)) return none("creatures attacking you are not followed here: the practice opponent's attacks are not made with creatures you can see");
      else return none(`"attacks ${comp}" is a detail the app does not check yet`);
      if (players.length) { if (!players.every(p => p.who === 'you' || p.who === 'any')) return none();
        return { ev: 'g:' + v, on: ['attack'], match: (src, ev, ctx) => { const atk = ctx.cards || []; return atk.length && compOk(atk) && turnOk() ? ['You attacked.'] : null; } }; }
      const minN = vb.withOthers ? vb.withOthers + 1 : 0;
      return { ev: 'g:' + v, on: ['attack'], batch, match: (src, ev, ctx) => {
        const atk = ctx.cards || []; if (!atk.length || !compOk(atk) || !turnOk() || (minN && atk.length < minN)) return null;
        const hit = atk.filter(a => subjOk(src, a)); if (!hit.length) return null;
        const minQ = Math.max(0, ...objs.map(np => np.min || 0)); if (minQ && hit.length < minQ) return null;
        if (batch || minQ) return [`${hit.map(a => a.name).join(', ')} attacked.`];
        return hit.map(a => ({ why: `${a.name} attacked.`, id: a.id })); } };   // once for each attacker, and "it" is that creature
    }
    case 'cast': {
      if (objs.length) return none();
      const sp = tgAlts(vb.obj, card); if (!sp || sp.some(np => np.kind !== 'object' || !np.core.nouns.includes('spell'))) return none(`casting "${vb.obj}" is a description the app does not read yet`);
      const you = players.some(p => p.who === 'you' || p.who === 'any'), opp = players.some(p => p.who === 'opp' || p.who === 'any');
      return { ev: 'g:' + v, on: [...(you ? ['cast'] : []), ...(opp ? ['oppcast'] : [])], match: (src, ev, ctx) => {
        if (ev === 'cast' && !ctx.card) return null;
        const o = ev === 'oppcast' ? tgSpellObj(ctx.name, ctx.type) : Object.assign({}, ctx.card, { _asSpell: true, opp: false });
        if (!sp.some(np => tgCoreOk(np.core, o, src) && np.quals.every(q => q(o, src))) || !turnOk() || !first(src, v)) return null;
        return [ev === 'oppcast' ? `Your opponent cast ${ctx.name}.` : `You cast ${o.name}.`]; } };
    }
    case 'draw': {
      if (objs.length) return none();
      const om = /^(?:a card|one or more cards|cards)$/.test(vb.obj), nm = vb.obj.match(/^(?:your|their) (first|second|third|fourth|fifth) card (?:each turn|in a turn|this turn|during (?:your|their) turn)$/);
      if (!om && !nm) return none(`drawing "${vb.obj}" is a detail the app does not check yet`);
      const you = players.some(p => p.who === 'you' || p.who === 'any'), opp = players.some(p => p.who === 'opp' || p.who === 'any');
      if (nm && opp) return none("your opponent's draws are not counted card by card here");
      return { ev: 'g:' + v, on: [...(you ? ['draw'] : []), ...(opp ? ['oppdraw'] : [])], match: (src, ev) => {
        if (!turnOk()) return null; if (nm && memCount('drawn') !== TG_ORD[nm[1]]) return null; if (!first(src, v)) return null;
        return [ev === 'oppdraw' ? 'Your opponent drew a card.' : nm ? `You drew your ${nm[1]} card this turn.` : 'You drew a card.']; } };
    }
    case 'discard': {
      if (objs.length || !players.every(p => p.who === 'you' || p.who === 'any')) return none("your opponent's hand is not followed card by card here");
      const ob = tgAlts(vb.obj, card); if (!ob) return none(`discarding "${vb.obj}" is a description the app does not read yet`);
      return { ev: 'g:' + v, on: ['discard'], batch: ob.some(n => n.batch), match: (src, ev, ctx) => ctx.card && ob.some(np => tgObjOk(np, src, ctx.card)) && turnOk() && first(src, v) ? [`You discarded ${ctx.card.name}.`] : null };
    }
    case 'sacrifice': {
      if (objs.length || !players.every(p => p.who === 'you' || p.who === 'any')) return none("your opponent's sacrifices are not followed here");
      const ob = tgAlts(vb.obj, card); if (!ob) return none(`sacrificing "${vb.obj}" is a description the app does not read yet`);
      return { ev: 'g:' + v, on: ['sacrificed'], lookBack: ob.some(n => n.kind === 'self'), batch: ob.some(n => n.batch), match: (src, ev, ctx) => ctx.card && ob.some(np => tgObjOk(np, src, ctx.card)) && turnOk() && first(src, v) ? [`You sacrificed ${ctx.card.name}.`] : null };
    }
    case 'lifegain': case 'lifeloss': case 'lifegain-or-loss': {
      if (objs.length || !players.every(p => p.who === 'you' || p.who === 'any')) return none("your opponent's life total is not followed as an event here");
      const on = v === 'lifegain' ? ['lifegain'] : v === 'lifeloss' ? ['lifeloss'] : ['lifegain', 'lifeloss'];
      return { ev: 'g:' + v, on, match: (src, ev, ctx) => turnOk() && first(src, v) ? [`You ${ev === 'lifegain' ? 'gained' : 'lost'} ${ctx.amount || ''} life.`.replace(/\s+/g, ' ')] : null };
    }
    case 'play': {
      if (objs.length || !players.every(p => p.who === 'you' || p.who === 'any')) return none("your opponent's land plays are not followed here");
      const ob = tgAlts(vb.obj, card); if (!ob || ob.some(np => np.kind !== 'object' || !np.core.types.includes('land'))) return none(`playing "${vb.obj}" is a description the app does not read yet`);
      return { ev: 'g:' + v, on: ['playland'], match: (src, ev, ctx) => ctx.card && ob.some(np => tgObjOk(np, src, ctx.card)) && turnOk() && first(src, v) ? [`You played ${ctx.card.name}.`] : null };
    }
    case 'counter-put': {
      const cn = vb.what ? tgNP(vb.what, card) : subj.find(s => s.kind === 'counter');
      if (!cn || cn.kind !== 'counter' || (vb.what && !players.every(p => p.who === 'you' || p.who === 'any'))) return none();
      const on = tgAlts(vb.on, card); if (!on) return none(`counters put on "${vb.on}" is a description the app does not read yet`);
      const key = cn.ctype ? counterKey(cn.ctype) : '';
      return { ev: 'g:' + v, on: ['counters'], match: (src, ev, ctx) => {
        if (!ctx.card || !(ctx.n > 0) || (key && ctx.type !== key) || !on.some(np => tgObjOk(np, src, ctx.card)) || !turnOk()) return null;
        if (cn.nth) { const b = ctx.before || 0; if (!(b < cn.nth && b + ctx.n >= cn.nth)) return null; }
        if (!first(src, v)) return null;
        const msg = `${ctx.n} ${cn.ctype || ''} counter${ctx.n === 1 ? '' : 's'} put on ${ctx.card.name}.`.replace(/\s+/g, ' ');
        return cn.batch || cn.nth || !cn.ctype ? [msg] : Array.from({ length: ctx.n }, () => msg); } };   // "a +1/+1 counter is put on" triggers once per counter
    }
    case 'loyalty': {   // v0.99.140 "Whenever you activate a loyalty ability [of a Chandra planeswalker / of enchanted planeswalker]"
      if (objs.length || !players.every(p => p.who === 'you' || p.who === 'any')) return none("your opponent's loyalty abilities are not followed here");
      const ob = vb.obj ? tgAlts(vb.obj, card) : null; if (vb.obj && !ob) return none(`a loyalty ability of "${vb.obj}" is a description the app does not read yet`);
      return { ev: 'g:loyalty', on: ['loyalty'], match: (src, ev, ctx) => ctx.card && (!ob || ob.some(np => tgObjOk(np, src, ctx.card))) && turnOk() && first(src, v) ? [`You activated a loyalty ability of ${ctx.card.name}.`] : null };
    }
    case 'exploit': return { ev: 'g:exploit', handled: 'Exploit (CR 702.110b): the app puts this on the stack when the creature exploits a creature' };
    case 'unlock': return { ev: 'g:unlock', handled: 'Room (CR 709.5): the app puts this on the stack when the door unlocks' };
  }
  return none();
}
// called by fireTrigger (src/04) for every event: the triggers read by the grammar that listen for it
function gramFire(ev, ctx, bf, add) {
  if (!state) return;
  const cands = new Map(); for (const c of bf) cands.set(c.id, c);
  const lbCard = TG_LOOKBACK.has(ev) && ctx.card && ctx.card.id !== undefined ? ctx.card : null;
  if (lbCard && !cands.has(lbCard.id)) cands.set(lbCard.id, lbCard);
  for (const c of cands.values()) for (const t of parseTriggers(c)) {
    if (!t.gram || !t.on || !t.on.includes(ev)) continue;
    if (!state.battlefield.some(x => x.id === c.id) && !(lbCard && lbCard.id === c.id) && t.zone !== 'graveyard') continue;
    let rs = null; try { rs = t.match(c, ev, ctx); } catch (e) { rs = null; }
    if (!rs || !rs.length) continue;
    for (const r of rs) { const why = r && r.why || r;
      if (t.batch && state.pendingTriggers.some(p => p.cardId === c.id && p.text === t.line && p.gEv === ev)) break;
      const n0 = state.pendingTriggers.length; add(c, t, why, lbCard && lbCard.id === c.id); for (let k = n0; k < state.pendingTriggers.length; k++) { const q = state.pendingTriggers[k]; q.gEv = ev; if (r && r.id !== undefined && r.id !== c.id) q.otherId = r.id; }
    }
  }
}
// "becomes tapped / untapped" and state triggers (CR 603.8): checked whenever the table is drawn
function gramWatch() {
  if (!state || !state.battlefield || state.phase !== 'play') return false;
  const n0 = state.pendingTriggers.length, evs = [];
  for (const c of state.battlefield) { const tp = !!c.tapped; if (c._tw === undefined) c._tw = tp; else if (c._tw !== tp) { c._tw = tp; evs.push([tp ? 'tapped' : 'untapped', c]); } }
  for (const [e, c] of evs) fireTrigger(e, { card: c });
  for (const c of state.battlefield) for (const t of parseTriggers(c)) {
    if (!t.gram || !t.stateTest) continue;
    if (!t.stateTest(c)) continue;
    const queued = state.pendingTriggers.some(p => p.cardId === c.id && p.text === t.line) || state.stack.some(s => (s.sourceId === c.id || s.cardId === c.id) && s.text === t.line);
    if (!queued) ttPush(c, 'state', {}, { kind: 'ability', cardId: c.id, cardName: c.name, text: t.line, effect: t.effect, special: null, optional: t.optional, why: `State trigger (CR 603.8): "${t.cond.replace(/^When(?:ever)? /i, '').replace(/~/g, c.name)}" is true now.` });
  }
  return state.pendingTriggers.length > n0;
}
