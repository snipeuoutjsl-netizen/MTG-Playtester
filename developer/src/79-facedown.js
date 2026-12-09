// ---- v0.99.135 Face-down permanents (708) for Cloak (701.58), Manifest (701.40) and Manifest dread (701.62), as the Comprehensive Rules
// (6 November 2026) define them:
//  - To cloak a card, turn it face down: "a 2/2 face-down creature card with ward {2}, no name, no subtypes, and no mana cost", then put it onto the
//    battlefield face down (701.58a). To manifest is the same without ward (701.40a). Manifest dread: look at the top two cards of your library,
//    manifest one, then put the other into your graveyard (701.62a). Several cards from one library are cloaked or manifested one at a time (e).
//  - Its characteristics are only those (708.2), so the engine gives a face-down card a stand-in card record (FD_RECS, src/02): everything that reads
//    a permanent's text, types, colour, power and toughness or mana value reads the face-down values. The real card is kept in c.fd.real.
//  - You may look at a face-down permanent you control (708.5): its tooltip names the card.
//  - Turning it face up is a special action any time you have priority (116.2b): show that the card is a creature card and pay its mana cost (b), or
//    use its morph, megamorph or disguise cost (c, d; 702.37e, 702.168d). A non-creature card or one with no mana cost can't be turned up that way.
//    An instant or sorcery that an effect would turn face up is revealed and stays face down (g). Turned face up, it is the same permanent (counters,
//    attachments and damage stay) with its real characteristics, and "When this creature is turned face up" abilities trigger.
//  - When it leaves the battlefield it is revealed (708.9) and is its real card in the new zone; its leave-the-battlefield abilities look back at it
//    as it was, a face-down 2/2 with no abilities (603.10a), so the real card's "When this creature dies" doesn't trigger.
const FD_KINDS = {
  cloak: { name: 'Face-down creature (cloaked)', tx: 'Ward {2}', cr: '701.58', verb: 'cloak', past: 'cloaked' },
  manifest: { name: 'Face-down creature (manifested)', tx: '', cr: '701.40', verb: 'manifest', past: 'manifested' },
};
for (const k in FD_KINDS) { const K = FD_KINDS[k]; FD_RECS.set(norm(K.name), { name: K.name, n: K.name, t: 'Creature', pt: '2/2', tx: K.tx, mc: '', cmc: 0, col: [], lo: 'normal', fdown: k }); }
const isFaceDown = c => !!(c && c.fd);
function fdTitle(c) {
  const K = FD_KINDS[c.fd.kind] || FD_KINDS.manifest;
  return `Face-down 2/2 creature${K.tx ? ' with ward {2}' : ''} (${K.past}, rule ${K.cr}). Only you can look at it: ${String(c.fd.real).split(' // ')[0]} (rule 708.5). Right-click it to turn it face up.`;
}
// Put cards onto the battlefield face down, one at a time (701.58e, 701.40e). Each card is taken from whatever zone it is in now.
function fdPut(cards, kind, src, o) {
  o = o || {}; const K = FD_KINDS[kind], ids = [];
  for (const card of cards) {
    const f = card && findCard(card.id); if (!f || f.zone === 'battlefield') continue;
    const [c] = state[f.zone].splice(f.idx, 1); if (!c) continue;
    for (const k of ['xValue', 'target', 'targets', 'dmg', 'modes', 'modeTexts', 'castFrom', 'fromGy', 'fromExile', 'kicked', 'evoked', 'exiledWith', 'meldMate', 'faceDown', 'hiddenBy']) delete c[k];
    if (c.faceOf) { c.name = c.faceOf; delete c.faceOf; delete c.face; }   // a double-faced card is turned face down whole (712.14)
    c.fd = { kind, real: c.name }; c.name = K.name; c.counters = { plus: 0, minus: 0 }; c.tapped = false;
    enterBattlefield(c, { from: f.zone, tapped: !!o.tapped, logMsg: `${src}: ${K.past} a card from your ${f.zone === 'library' ? 'library' : f.zone} — it is a face-down 2/2 creature${K.tx ? ' with ward {2}' : ''} (rule ${K.cr}a)${o.tapped ? ', tapped' : ''}` });
    ids.push(c.id);
  }
  render(); flushTriggers(); return ids;
}
// The ways to turn a face-down permanent face up (special actions, 116.2b)
function fdUpWays(c) {
  if (!isFaceDown(c)) return [];
  const K = FD_KINDS[c.fd.kind] || FD_KINDS.manifest, info = cardInfo(c.fd.real), out = [];
  const tl = String((info && info.t) || '').split(' // ')[0], mc = String((info && info.mc) || '').split(' // ')[0], creature = /\bCreature\b/.test(tl);
  if (creature && mc) out.push({ how: 'mana', cost: mc, label: `Turn face up: pay its mana cost ${mc} (rule ${K.cr}b)` });
  else out.push({ how: 'cant', label: `Can't be turned face up for a mana cost: ${String(c.fd.real).split(' // ')[0]} ${creature ? 'has no mana cost' : "isn't a creature card"} (rule ${K.cr}b)` });
  for (const raw of String((info && info.tx) || '').split('\n')) { const m = /^(Disguise|Morph|Megamorph)\s+((?:\{[^}]+\})+)\s*(?:\(|$)/.exec(raw.trim()); if (m) out.push({ how: m[1].toLowerCase(), cost: m[2], label: `Turn face up for its ${m[1].toLowerCase()} cost ${m[2]} (rules ${K.cr}${m[1] === 'Disguise' ? 'd, 702.168d' : 'c, 702.37e'})` }); }
  return out;
}
function fdMenuItems(c) {
  if (!isFaceDown(c) || c.opp) return [];
  return fdUpWays(c).map(w => w.how === 'cant' ? { label: w.label, fn: () => toast("Can't turn it face up", w.label) } : { label: w.label, fn: () => fdTurnUpPaid(c.id, w) });
}
function fdTurnUpPaid(id, w) {
  const f = findCard(id); if (!f || f.zone !== 'battlefield' || !isFaceDown(f.card)) return;
  payManaThen(f.card, w.cost, `Turn ${String(f.card.fd.real).split(' // ')[0]} face up`, () => fdTurnUp(f.card, '', w.how));
}
// Turn it face up (paid, or by an effect: how = 'effect'). The same permanent, now with its real characteristics.
function fdTurnUp(c, src, how) {
  if (!isFaceDown(c)) return false;
  const K = FD_KINDS[c.fd.kind] || FD_KINDS.manifest, real = String(c.fd.real), nm = real.split(' // ')[0], info = cardInfo(real), tl = String((info && info.t) || '').split(' // ')[0];
  if (/\b(?:Instant|Sorcery)\b/.test(tl)) { log(`${src ? src + ': ' : ''}the face-down permanent is ${nm}, an instant or sorcery card: it is revealed and stays face down (rule ${K.cr}g)`); toast('Stays face down', `${nm} is an instant or sorcery card, so it is revealed and stays face down.`); return false; }
  snap(); c.name = real; delete c.fd; state.actSeq = (state.actSeq || 0) + 1;
  log(`${src ? src + ': ' : ''}${nm} was turned face up${how === 'mana' ? ' for its mana cost' : how === 'effect' ? '' : ` for its ${how} cost`} (rule ${how === 'mana' ? K.cr + 'b' : how === 'effect' ? '708.8' : how === 'disguise' ? '702.168d' : '702.37e'}); it is the same permanent`);
  if (how === 'megamorph') addCounter(c.id, 1, 'plus');   // 702.37b
  fireTrigger('faceup', { card: c });
  render(); flushTriggers(); return true;
}
// It leaves the battlefield: revealed (708.9), and its real card in the new zone. Its leave abilities look back at the face-down permanent (603.10a).
function fdLeave(c) {
  if (!isFaceDown(c)) return;
  c._fdLki = c.name; const real = c.fd.real; delete c.fd; c.name = real;
  log(`The face-down permanent leaving the battlefield is revealed: ${String(real).split(' // ')[0]} (rule 708.9)`);
}
function fdLkiCtx(ev, ctx) {
  if ((ev !== 'dies' && ev !== 'leaves') || !ctx || !ctx.card || !ctx.card._fdLki) return ctx;
  const real = ctx.card, lki = Object.assign({}, real, { name: real._fdLki }); if (ev === 'leaves') delete real._fdLki;
  return Object.assign({}, ctx, { card: lki });
}
// ---------------------------------------------------------------- the readers
const FD_NUM = w => /^(a|an|one)$/i.test(w) ? 1 : numw(w);
function fdActionEffect(tx, srcN, obj) {
  if (!state || !obj) return null;
  const s = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/\s*Activate (?:this ability )?only [^.]*\.?$/i, ''), src = String(srcN || 'It').split(' // ')[0]; let m;
  const top = n => state.library.slice(0, n);
  // "Cloak / Manifest the top card (the top N cards) of your library." (Ransom Note, Veiled Ascension, Soul Summons)
  if ((m = /^(?:you may )?(cloak|manifest) the top (card|two cards|three cards|\d+ cards) of your library\.?$/i.exec(s))) {
    const kind = m[1].toLowerCase(), n = m[2] === 'card' ? 1 : FD_NUM(m[2].split(' ')[0]);
    return { full: true, label: `${kind === 'cloak' ? 'Cloak' : 'Manifest'} the top ${n === 1 ? 'card' : n + ' cards'} of your library (face-down 2/2${kind === 'cloak' ? ' with ward {2}' : ''})`, fn: () => { if (!state.library.length) { log(`${src}: your library is empty, so nothing is ${FD_KINDS[kind].past}`); return; } fdPut(top(n), kind, src); } };
  }
  // "cloak the top card of your library, then attach this Equipment to it." (Cryptic Coat)
  if ((m = /^cloak the top card of your library, then attach (?:this equipment|~|this aura) to it\.?$/i.exec(s)) && obj.sourceId != null) {
    return { full: true, label: `Cloak the top card of your library, then attach ${src} to it`, fn: () => { if (!state.library.length) { log(`${src}: your library is empty, so nothing is cloaked`); return; } const ids = fdPut(top(1), 'cloak', src); const f = findCard(obj.sourceId); if (ids[0] && f && f.zone === 'battlefield') attachTo(obj.sourceId, ids[0], src); else if (ids[0]) log(`${src}: it is no longer on the battlefield, so it isn't attached`); } };
  }
  // "Cloak a card from your hand." (Vannifar, Evolved Enigma)
  if ((m = /^(cloak|manifest) (a|one) card from your hand\.?$/i.exec(s))) {
    const kind = m[1].toLowerCase();
    return { full: true, label: `${kind === 'cloak' ? 'Cloak' : 'Manifest'} a card from your hand`, fn: () => { if (!state.hand.length) { log(`${src}: your hand is empty, so nothing is ${FD_KINDS[kind].past}`); return; } if (state.hand.length === 1) { fdPut([state.hand[0]], kind, src); return; } pickCardsModal(`${src}: ${kind} a card from your hand`, `It goes onto the battlefield face down as a 2/2 creature${kind === 'cloak' ? ' with ward {2}' : ''} (rule ${FD_KINDS[kind].cr}a).`, state.hand.slice(), 1, ids => { const f = findCard(ids[0]); if (f) fdPut([f.card], kind, src); }, kind); } };
  }
  // "Look at the top five cards of your library, cloak two of them, and put the rest on the bottom of your library in a random order." (Hide in Plain Sight)
  if ((m = /^look at the top (\w+) cards of your library, (cloak|manifest) (\w+) of them, and put the rest on the bottom of your library in a random order\.?$/i.exec(s))) {
    const look = FD_NUM(m[1]), kind = m[2].toLowerCase(), k = FD_NUM(m[3]);
    return { full: true, label: `Look at the top ${look} cards of your library, ${kind} ${k} of them, and put the rest on the bottom in a random order`, fn: () => {
      const seen = top(look); if (!seen.length) { log(`${src}: your library is empty`); return; }
      const done = ids => { const pick = seen.filter(c => ids.includes(c.id)); fdPut(pick, kind, src); const rest = seen.filter(c => !ids.includes(c.id) && state.library.includes(c)); for (const c of rest) state.library.splice(state.library.indexOf(c), 1); for (let i = rest.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [rest[i], rest[j]] = [rest[j], rest[i]]; } state.library.push(...rest); log(`${src}: put ${rest.length} card${rest.length === 1 ? '' : 's'} on the bottom of your library in a random order`); render(); };
      if (seen.length <= k) { done(seen.map(c => c.id)); return; }
      pickCardsModal(`${src}: ${kind} ${k} of them`, `Choose ${k} of the top ${seen.length} cards of your library to put onto the battlefield face down as 2/2 creatures${kind === 'cloak' ? ' with ward {2}' : ''}. The rest go to the bottom of your library in a random order.`, seen, k, done, kind); } };
  }
  // "Manifest dread." (701.62a), also "manifest dread twice"
  if ((m = /^(?:then )?manifest dread(?: (twice))?\.?$/i.exec(s))) {
    const times = m[1] ? 2 : 1;
    return { full: true, label: `Manifest dread${times === 2 ? ' twice' : ''}: look at the top two cards of your library, manifest one, put the other into your graveyard`, fn: () => fdDread(src, times), then: cb => fdDread(src, times, cb) };
  }
  // "Exile target nontoken creature you own and the top two cards of your library in a face-down pile, shuffle that pile, then cloak those cards. They enter tapped." (Become Anonymous)
  if ((m = /^exile target nontoken creature you own and the top (\w+) cards of your library in a face-down pile, shuffle that pile, then cloak those cards\. They enter tapped\.?$/i.exec(s))) {
    const n = FD_NUM(m[1]);
    return { full: true, label: `Exile the target creature and the top ${n} cards of your library, shuffle them, then cloak them tapped`, fn: () => {
      const tg = (obj.targets || []).find(t => t.kind === 'perm' && !t.gone), g = tg && findCard(tg.id), pile = [];
      if (g && g.zone === 'battlefield' && !g.card.token && !g.card.opp) { const id = g.card.id; moveCard(id, 'exile'); const x = state.exile.find(c => c.id === id); if (x) pile.push(x); }
      else log(`${src}: the target creature is gone, so only the library cards are cloaked`);
      pile.push(...top(n));
      for (let i = pile.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pile[i], pile[j]] = [pile[j], pile[i]]; }
      log(`${src}: ${pile.length} card${pile.length === 1 ? '' : 's'} in a face-down pile, shuffled`); fdPut(pile, 'cloak', src, { tapped: true }); } };
  }
  // "Turn target face-down creature face up." (Expose the Culprit)
  if (/^turn target face-down creature face up\.?$/i.test(s)) {
    return { full: true, label: 'Turn the target face-down creature face up', fn: () => { const tg = (obj.targets || []).find(t => t.kind === 'perm' && !t.gone), g = tg && findCard(tg.id); if (!g || g.zone !== 'battlefield') { log(`${src}: the target is gone`); return; } if (!isFaceDown(g.card)) { log(`${src}: ${g.card.name} isn't face down, so nothing happens`); return; } fdTurnUp(g.card, src, 'effect'); } };
  }
  return null;
}
function fdDread(src, times, cb) {
  let k = 0;
  const one = () => {
    if (k++ >= times) { fireTrigger('manifestdread', {}); render(); flushTriggers(); if (cb) cb(); return; }   // 701.62b: after the whole process
    const seen = state.library.slice(0, 2);
    if (!seen.length) { log(`${src}: manifest dread — your library is empty, so nothing is manifested (rule 701.62a)`); one(); return; }
    const done = id => { const keep = seen.find(c => c.id === id); if (keep) fdPut([keep], 'manifest', src); for (const c of seen) if (c !== keep && state.library.includes(c)) moveCard(c.id, 'graveyard'); log(`${src}: manifest dread — manifested one of the top ${seen.length} cards${seen.length > 1 ? ' and put the other into your graveyard' : ''} (rule 701.62a)`); one(); };
    if (seen.length === 1) { done(seen[0].id); return; }
    pickCardsModal(`${src}: manifest dread`, 'Look at the top two cards of your library. Choose one to manifest (it goes onto the battlefield face down as a 2/2 creature); the other goes into your graveyard (rule 701.62a).', seen, 1, ids => done(ids[0]), 'manifest');
  };
  one();
}
