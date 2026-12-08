// ---- v0.99.118 Keyword batch 3 (part 2): keyword actions. Each is read from the action itself (never from its reminder text) and does what the
// Comprehensive Rules (effective 6 November 2026) say it means:
//  Explore (701.44a): the permanent's controller reveals the top card of their library. A land card goes into their hand; otherwise the exploring
//    permanent gets a +1/+1 counter and the revealed card may go into the graveyard. It explores even if some of that was impossible (701.44b);
//    a permanent that has left the battlefield still explores, by its last known information (701.44c).
//  Connive / connive N (701.50a, 701.50d): draw N cards, discard N cards, then a +1/+1 counter on the conniving permanent for each nonland card
//    discarded. Connive 0 is no connive event (701.50e).
//  Support N (701.41a): on a permanent "Put a +1/+1 counter on each of up to N other target creatures", on an instant or sorcery "... up to N
//    target creatures".
//  Fight (701.14): each creature deals damage equal to its power to the other (701.14a), not combat damage (701.14d). If either is no longer on the
//    battlefield or no longer a creature, or is an illegal target, neither deals damage (701.14b). A creature that fights itself deals it twice its
//    power (701.14c). The damage follows the source's abilities: deathtouch (702.2b, 704.5h), lifelink (702.15b), wither and infect (702.80a,
//    702.90c: -1/-1 counters instead of damage).
//  Learn (701.48a): "You may discard a card. If you do, draw a card. If you didn't discard a card, you may reveal a Lesson card you own from outside
//    the game and put it into your hand." Outside the game is your sideboard here.
//  Delayed "When this creature dies this turn, ..." (603.7a): created as the ability resolves. It refers to that object, which can die only once
//    (a card that returns is a new object, 400.7); it affects the card only while it is still in the graveyard (603.7c).
const KWA_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
function kwaNum(w, obj) { const k = String(w || '').toLowerCase(); if (k in KWA_NUM) return KWA_NUM[k]; if (/^\d+$/.test(k)) return +k; if (k === 'x' && obj && obj.xValue !== undefined) return +obj.xValue; return null; }
// Support N by its definition (701.41a). A permanent's ability says "other"; an instant's or sorcery's does not.
function kwActionExpand(tx, onPermanent) {
  return String(tx == null ? '' : tx).replace(/\b(s)upport (\w+)\b/gi, (all, s, n) => {
    if (kwaNum(n) === null && n.toUpperCase() !== 'X') return all;
    return `${s === 'S' ? 'P' : 'p'}ut a +1/+1 counter on each of up to ${n.toLowerCase() === 'x' ? 'X' : n.toLowerCase()} ${onPermanent ? 'other ' : ''}target creatures`;
  });
}
// A card in a library, hand or graveyard has only its front face's characteristics (712.8a): is it a land card / a Lesson card?
function frontTypeOf(c) { const i = c && !c.token ? cardInfo(c.faceOf || c.name) : null; return String((i && i.t) || '').split(' // ')[0]; }
const isLandCard = c => /\bLand\b/.test(frontTypeOf(c)) || (!frontTypeOf(c) && isLandName(c.name));
const isLessonCard = c => /—.*\bLesson\b/.test(frontTypeOf(c));
// Who does it: the source ("it", "~", "this creature", "he", "she") or the permanent chosen as the target.
const faceNm = n => String(n || '').split(' // ')[0];   // a double-faced permanent is called by the face that is up
function kwaActor(subj, obj) {
  const s = String(subj || '').trim();
  if (/^(?:it|~|he|she|this creature)$/i.test(s)) return obj && obj.sourceId != null ? { id: obj.sourceId, name: faceNm(obj.sourceName) || 'It' } : null;
  if (/^(?:up to one )?target\b/i.test(s)) { const tg = ((obj && obj.targets) || []).find(t => t.kind === 'perm' && !t.gone); if (tg) return { id: tg.id, name: faceNm(tg.name) };
    return ((obj && obj.targets) || []).some(t => t.kind === 'opp') ? { opp: true, name: 'the creature you chose' } : { none: true }; }
  return null;
}
const kwaLki = a => { const f = a && a.id != null ? findCard(a.id) : null; return f ? f.card : { id: a ? a.id : -1, name: a ? a.name : '' }; };
const kwaOnBf = id => { const f = findCard(id); return f && f.zone === 'battlefield' ? f.card : null; };

// ---- Explore (701.44)
function exploreRun(actor, times, cb) {
  let left = times;
  const one = () => {
    if (left-- <= 0) { render(); if (cb) cb(); return; }
    const lki = kwaLki(actor), top = state.library[0];
    const done = (land, revealed) => { fireTrigger('explore', { card: lki, land, revealed }); render(); one(); };
    if (!top) { log(`${actor.name} explores: your library is empty, so nothing is revealed (it still explores, rule 701.44b)`); done(false, null); return; }
    snap();
    if (isLandCard(top)) { state.library.shift(); state.hand.push(top); log(`${actor.name} explores: revealed ${top.name}, a land card, and put it into your hand`); done(true, top); return; }
    const p = kwaOnBf(actor.id); if (p) addCounter(p.id, 1, 'plus');
    log(`${actor.name} explores: revealed ${top.name}, not a land card${p ? `; ${p.name} gets a +1/+1 counter` : ` (${actor.name} is no longer on the battlefield, so it gets no counter)`}`);
    const m = modal(`${actor.name} explores`, { width: 480, sticky: true, noClose: true });
    m.body.append(h('div', { class: 'psub', text: `You revealed ${top.name}. It is not a land card, so ${p ? `${p.name} got a +1/+1 counter` : 'the exploring permanent would get a +1/+1 counter'}. You may put ${top.name} into your graveyard, or leave it on top of your library (rule 701.44a).` }));
    m.foot.append(
      h('button', { text: `Put ${top.name} into your graveyard`, onclick: () => { m.close(); const i = state.library.indexOf(top); if (i >= 0) { state.library.splice(i, 1); gyPush(top, 'library'); } log(`${actor.name} explores: ${top.name} put into your graveyard`); done(false, top); } }),
      h('button', { class: 'primary', text: `Leave ${top.name} on top`, onclick: () => { m.close(); log(`${actor.name} explores: ${top.name} stays on top of your library`); done(false, top); } }));
    try { showPreview(top); } catch (e) { /* preview only */ }
  };
  one();
}
// ---- Connive / connive N (701.50)
function conniveRun(actor, n, cb) {
  if (!(n > 0)) { log(`${actor.name} connives 0: no connive event happens (rule 701.50e)`); if (cb) cb(); return; }
  const lki = kwaLki(actor); snap(); drawCards(n); render();
  const fin = k => { const p = kwaOnBf(actor.id); if (k > 0 && p) addCounter(p.id, k, 'plus');
    log(`${actor.name} connived${n > 1 ? ' ' + n : ''}: ${k} nonland card${k === 1 ? '' : 's'} discarded${k > 0 ? (p ? `, ${k} +1/+1 counter${k === 1 ? '' : 's'} on ${p.name}` : `; ${actor.name} is no longer on the battlefield, so no counter`) : ''}`);
    fireTrigger('connive', { card: lki }); render(); if (cb) cb(); };
  if (!state.hand.length) { fin(0); return; }
  pickFromHand({ n, title: actor.name, verb: 'discard', choose: true, note: `Connive${n > 1 ? ' ' + n : ''} (rule 701.50): discard ${n === 1 ? 'a card' : n + ' cards'}. For each nonland card discarded, ${actor.name} gets a +1/+1 counter.`,
    done: ids => { let k = 0; for (const id of ids || []) { const c = state.hand.find(x => x.id === id); if (!c) continue; if (!isLandCard(c)) k++; moveCard(c.id, 'graveyard'); } fin(k); } });
}
// ---- Learn (701.48)
function learnRun(src, cb) {
  const lessons = (state.sideboard || []).filter(isLessonCard);
  const m = modal(`${src}: learn`, { width: 520, sticky: true, noClose: true }), fin = () => { render(); if (cb) cb(); };
  m.body.append(h('div', { class: 'psub', text: 'Learn (rule 701.48a): you may discard a card; if you do, draw a card. If you didn\'t discard a card, you may reveal a Lesson card you own from outside the game (your sideboard) and put it into your hand.' }));
  if (!lessons.length) m.body.append(h('div', { class: 'muted small', text: 'Your sideboard has no Lesson card.' }));
  m.foot.append(
    h('button', { text: 'Discard a card, then draw a card', disabled: !state.hand.length, onclick: () => { m.close();
      pickFromHand({ n: 1, title: src, verb: 'discard', choose: true, note: 'Learn: discard a card. If you do, you draw a card.', done: ids => { const c = state.hand.find(x => x.id === (ids || [])[0]); if (!c) { log(`${src}: learn, nothing discarded`); fin(); return; } snap(); moveCard(c.id, 'graveyard'); drawCards(1); log(`${src}: learn, discarded ${c.name} and drew a card`); fin(); } }); } }),
    h('button', { text: 'Put a Lesson into your hand', disabled: !lessons.length, onclick: () => { m.close();
      openPickCards({ title: `${src}: learn`, cards: lessons, min: 0, max: 1, nothing: 'Choose nothing', note: 'Reveal a Lesson card you own from outside the game (your sideboard) and put it into your hand.', done: picked => {
        const x = picked && picked[0], i = x ? state.sideboard.findIndex(y => y.id === (x.id ?? x)) : -1; if (i < 0) { log(`${src}: learn, nothing done`); fin(); return; }
        snap(); const [card] = state.sideboard.splice(i, 1); state.hand.push(card); log(`${src}: learn, revealed ${card.name} from outside the game and put it into your hand`); fin(); } }); } }),
    h('button', { class: 'primary', text: 'Do nothing', onclick: () => { m.close(); log(`${src}: learn, nothing done`); fin(); } }));
}
// ---- Damage one creature deals to another outside combat (a fight): prevention, deathtouch, lifelink, wither, infect
function creatureDamage(src, tgt, n) {
  if (!(n > 0) || !tgt) return 0;
  n = preventDamage(tgt.id, n, src.name); if (!(n > 0)) return 0;
  if (hasKw(src, 'wither') || hasKw(src, 'infect')) { addCounter(tgt.id, n, 'minus'); log(`${faceNm(src.name)}: ${n} damage to ${faceNm(tgt.name)} as -1/-1 counters (${hasKw(src, 'infect') ? 'infect, rule 702.90c' : 'wither, rule 702.80a'})`); }
  else { tgt.dmg = (tgt.dmg || 0) + n; if (!tgt.dmgBy || tgt.dmgBy.turn !== state.turn) tgt.dmgBy = { turn: state.turn, srcs: [] }; tgt.dmgBy.srcs.push(src.name); log(`${faceNm(src.name)}: ${n} damage to ${faceNm(tgt.name)} (${tgt.dmg} marked this turn)`); }
  if (hasKw(src, 'deathtouch')) tgt.dtHit = true;   // destroyed by the next state-based action check (704.5h)
  fireTrigger('damaged', { card: tgt, amount: n, src: src.name, combat: false });   // v0.99.127 "whenever ~ is dealt damage"
  if (hasKw(src, 'lifelink')) changeLife(n, true);
  return n;
}
function fightRun(aId, bId, src, cb) {
  const a = kwaOnBf(aId), b = kwaOnBf(bId), cr = x => x && permTypeInfo(x).types.has('creature');
  if (!cr(a) || !cr(b)) { log(`${src}: no fight, ${!cr(a) ? (a ? faceNm(a.name) + ' is not a creature' : 'the first creature is gone') : (b ? faceNm(b.name) + ' is not a creature' : 'the other creature is gone')}, so neither deals damage (rule 701.14b)`); render(); if (cb) cb(); return; }
  snap(); const pa = Math.max(0, ptCalc(a).p), pb = Math.max(0, ptCalc(b).p);   // both powers before any damage: the damage is dealt at the same time (701.14a)
  if (a.id === b.id) { log(`${src}: ${faceNm(a.name)} fights itself and deals itself twice its power (rule 701.14c)`); creatureDamage(a, a, 2 * pa); }
  else { log(`${src}: ${faceNm(a.name)} (power ${pa}) fights ${faceNm(b.name)} (power ${pb})`); creatureDamage(a, b, pa); creatureDamage(b, a, pb); }
  fireTrigger('fight', { cards: a.id === b.id ? [a] : [a, b] });
  render(); if (cb) cb();   // state-based actions (lethal damage, deathtouch) are checked once the whole ability has resolved (CR 704.3)
}
// ---- A delayed "When this creature dies this turn" (603.7): it triggers once, if that creature dies this turn
function delayedDiesFor(d) {
  const L = (state && state.delayedDies) || []; const due = L.filter(x => x.id === d.id && x.turn === state.turn);
  state.delayedDies = L.filter(x => x.turn === state.turn && !due.includes(x));
  return due;
}

// The reader: one option per sentence it carries out.
function kwActionOptions3(tx, obj, opts) {
  if (!state || !obj) return;
  const src = String(obj.sourceName || 'It').split(' // ')[0], nameRe = obj.sourceName ? selfNameRe(obj.sourceName) : null;   // a double-faced card is called by the face that is up
  const clean = String(tx || '').replace(/\s*\((?:[^()"]|"[^"]*")*\)/g, '').replace(/\s+/g, ' ').trim();
  const sents = clean.split(/(?<=[.!?])\s+/).map(x => x.trim()).filter(Boolean), alone = sents.length === 1;
  const push = (s, label, run) => opts.push({ full: alone, covers: [s], label, fn: () => run(null), then: cb => run(cb) });
  for (const s of sents) {
    const t = (nameRe ? s.replace(nameRe, '~') : s).replace(/^then,?\s+/i, '').replace(/\.$/, '');
    let m;
    // explore: "it explores", "~ explores, then it explores again", "it explores X times", "target creature you control explores"
    if ((m = /^(.+?) explores(?:,? then (?:it|~|he|she) explores again| (\w+) times?)?$/i.exec(t))) {
      const who = kwaActor(m[1], obj), n = /again$/i.test(t) ? 2 : m[2] ? kwaNum(m[2], obj) : 1;
      if (!who || n === null) continue;
      if (who.none) { push(s, `${m[1]} explores: no target was chosen, nothing happens`, cb => { log(`${src}: no target, nothing explores`); if (cb) cb(); }); continue; }
      if (who.opp) { push(s, `The creature you chose on your opponent's side explores (do it at the real table)`, cb => { log(`${src}: the opponent's creature explores (their library is not tracked here)`); if (cb) cb(); }); continue; }
      push(s, `${who.name} explores${n > 1 ? ` ${n} times` : ''} (reveal the top card: a land goes to your hand, otherwise a +1/+1 counter and you may put the card into your graveyard)`, cb => exploreRun(who, n, cb));
      continue;
    }
    // connive: "it connives", "target creature you control connives", "connives X" (X already worked out), "connive N"
    if ((m = /^(.+?) connives?(?: (\w+))?$/i.exec(t)) && !/\bmay\b|\bhave\b/i.test(m[1])) {
      const who = kwaActor(m[1].replace(/^(?:each of \w+ )/i, ''), obj), n = m[2] ? kwaNum(m[2], obj) : 1;
      if (!who || n === null) continue;
      if (who.none) { push(s, `${m[1]} connives: no target was chosen, nothing happens`, cb => { log(`${src}: no target, nothing connives`); if (cb) cb(); }); continue; }
      if (who.opp) continue;
      push(s, `${who.name} connives${n > 1 ? ' ' + n : ''} (draw ${n === 1 ? 'a card' : n + ' cards'}, then discard ${n === 1 ? 'a card' : n + ' cards'}; a +1/+1 counter for each nonland card discarded)`, cb => conniveRun(who, n, cb));
      continue;
    }
    // fight
    // fight: "~ fights another target creature you control", "he fights up to one other target creature", "target creature you control fights
    // target creature you don't control", "that creature fights up to one other target creature", "two target creatures fight each other"
    { let A = null, B = null; const tg = obj.targets || [];
      if ((m = /^(?:~|it|he|she) fights (?:up to one )?(?:(?:another|other|one other) )?target creature\b/i.exec(t))) { A = obj.sourceId != null ? { id: obj.sourceId, name: src } : null; B = tg[0] || null; }
      else if ((m = /^(?:that creature|target creature(?: you control)?) fights (?:up to one )?(?:(?:another|other|one other) )?target creature\b/i.exec(t)) || (m = /^(?:two )?target creatures (?:you control )?fight each other$/i.exec(t))) { A = tg[0] || null; B = tg[1] || null; }
      if (m) {
        if (tg.some(x => x.kind === 'opp')) { push(s, 'A creature on your opponent\'s side fights: do it at the real table', cb => { log(`${src}: a fight with your opponent's creature is done at the real table (their permanents are not tracked here)`); if (cb) cb(); }); continue; }
        if (!A || !B || A.gone || B.gone || A.kind === 'player' || B.kind === 'player') { push(s, 'No fight: a creature is missing or no longer a legal target, so neither deals damage (rule 701.14b)', cb => { log(`${src}: no fight (rule 701.14b)`); if (cb) cb(); }); continue; }
        const an = faceNm((kwaOnBf(A.id) || {}).name || A.name || src), bn = faceNm((kwaOnBf(B.id) || {}).name || B.name);
        push(s, `${an} fights ${bn} (each deals damage equal to its power to the other)`, cb => fightRun(A.id, B.id, src, cb));
        continue;
      } }
    // learn
    if (/^learn$/i.test(t)) { push(s, 'Learn (discard a card to draw a card, or put a Lesson from outside the game into your hand)', cb => learnRun(src, cb)); continue; }
    // a delayed "When this creature dies this turn, ..." (603.7)
    if ((m = /^when (?:~|it|he|she|this creature) dies this turn, (.+)$/i.exec(t)) && obj.sourceId != null) {
      const eff = m[1].replace(/~/g, src) + '.';
      push(s, `Set up: when ${src} dies this turn, ${m[1].replace(/~/g, src)}`, cb => { (state.delayedDies || (state.delayedDies = [])).push({ id: obj.sourceId, turn: state.turn, text: eff, srcName: src }); log(`${src}: a delayed trigger is set up: when it dies this turn, ${eff} (rule 603.7)`); if (cb) cb(); });
      continue;
    }
    // v0.99.120 flicker: "Exile target creature you control, then return it to the battlefield under its owner's control" (Ephemerate, Cloudshift ...)
    // and "Exile ~, then return it to the battlefield transformed under your control" (Saga final chapters, Sheoldred, Vorinclex, Tamiyo ...)
    if ((m = /^(?:you may )?exile (~|it|him|her|(?:up to (?:one|two|three) |another |one |two )?(?:other )?target [^,]+?), then return (?:it|him|her|that card|them|those cards) to the battlefield( tapped)?( transformed| converted)?( tapped)? under (?:its owner's|his owner's|her owner's|their owners?'?s?|your) control( with an? \+1\/\+1 counter on (?:it|each of them))?$/i.exec(t))) {
      const self = /^(?:~|it|him|her)$/i.test(m[1]), o = { tapped: !!(m[2] || m[4]), transformed: !!m[3], word: /converted/i.test(m[3] || '') ? 'converted' : 'transformed', plus: m[5] ? 1 : 0 };   // v0.99.134 "converted" (701.28a) returns it the same way
      const ids = self ? (obj.sourceId != null ? [obj.sourceId] : []) : (obj.targets || []).filter(x => x.kind === 'perm' && !x.gone).map(x => x.id);
      const opp = !self && (obj.targets || []).some(x => x.kind === 'opp');
      if (!self && !ids.length && !opp) { push(s, 'No target was chosen: nothing is exiled', cb => { log(`${src}: no target, nothing is exiled`); if (cb) cb(); }); continue; }
      if (opp && !ids.length) { push(s, "Exile and return the permanent you chose on your opponent's side (at the real table)", cb => { log(`${src}: the opponent's permanent is exiled and returned at the real table (their permanents are not tracked here)`); if (cb) cb(); }); continue; }
      const who = self ? src : (obj.targets || []).filter(x => ids.includes(x.id)).map(x => String(x.name).split(' // ')[0]).join(' and ');
      push(s, `Exile ${who}, then return ${ids.length > 1 ? 'them' : 'it'} to the battlefield${o.tapped ? ' tapped' : ''}${o.transformed ? ' ' + o.word : ''}${o.plus ? ' with a +1/+1 counter' : ''}`, cb => flickerRun(ids, src, o, cb));
      opts[opts.length - 1].flicker = true;   // effectOptions drops a bare "Exile [the same target]" another reader made of the first half
      continue;
    }
    // "return it to the battlefield transformed under your control" (the card a delayed trigger is about)
    if ((m = /^return (?:it|~|him|her|this card) to the battlefield (transformed|converted) under (?:your|its owner's) control$/i.exec(t)) && obj.sourceId != null && !obj.craft) {   // v0.99.134 "converted" (Optimus Prime) follows the transform rules (701.28a, 701.28h)
      const wd = m[1].toLowerCase(), cr = wd === 'converted' ? '701.28' : '701.27';
      push(s, `Return ${src} to the battlefield ${wd}`, cb => {
        const zone = 'graveyard', i = state.graveyard.findIndex(x => x.id === obj.sourceId);
        if (i < 0) { log(`${src}: the card is no longer in your graveyard, so it does not return (rule 603.7c)`); if (cb) cb(); return; }
        const card = state[zone][i], p = faceParent(card), back = p && p.fc && p.fc[1];
        if (!back) { log(`${src}: not a double-faced card, so it can't return ${wd}: it stays in your ${zone} (rule ${cr}d)`); if (cb) cb(); return; }
        if (/\b(?:Instant|Sorcery)\b/.test(back.t || '')) { log(`${src}: its back face is an instant or sorcery, so it stays in your ${zone} (rule ${wd === 'converted' ? '701.28h' : '701.27j'})`); if (cb) cb(); return; }
        snap(); state[zone].splice(i, 1); setFace(card, 1);
        enterBattlefield(card, { from: zone, logMsg: `${src}: returned to the battlefield ${wd} into ${card.name}` }); render(); if (cb) cb(); });
      continue;
    }
  }
}
