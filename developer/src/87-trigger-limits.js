// ---- v0.99.140 How often a triggered ability may trigger or be used (CR 603.2h)
//  - "This ability triggers only once each turn." / "only twice each turn" / "only once.": the count belongs to that object and that ability. It is taken as the
//    ability triggers, and a permanent that leaves and comes back is a new object (400.7), so it starts again.
//  - "Do this only once each turn." (603.2h): the ability triggers only if its controller has not yet taken the action this turn. Declining is not taking it, so it can
//    trigger again; two already on the stack still do it only once.
const LIM_RE = /\s*\b(Do this|This ability triggers) only (once|twice)( each turn)?\.(?=\s|$)/i;
const LIM_ALL = new RegExp(LIM_RE.source, 'gi');
const limText = tx => String(tx || '').replace(LIM_ALL, '').trim();   // what the ability does, without the sentence that limits it
function trigLimitOf(t) {
  const m = LIM_RE.exec(String((t && t.effect) || '').replace(/\([^)]*\)/g, ' ')); if (!m) return null;
  return { act: /^do/i.test(m[1]), n: /twice/i.test(m[2]) ? 2 : 1, turn: !!m[3], key: String(t.line || t.effect).slice(0, 200) };
}
function limUsed(c, lim) { const r = c && c.trigN && c.trigN[lim.key]; return r && (!lim.turn || r.turn === state.turn) ? r.n : 0; }
function limCount(c, lim, by) { if (!c) return; const n = limUsed(c, lim); c.trigN = Object.assign({}, c.trigN, { [lim.key]: { turn: state.turn, n: Math.max(0, n + by) } }); }
// may it trigger now? (counts it when the limit is on triggering)
function limAllows(src, t) {
  const lim = trigLimitOf(t); if (!lim) return { lim: undefined, ok: true };
  if (limUsed(src, lim) < lim.n) { if (!lim.act) limCount(src, lim, 1); return { lim, ok: true }; }
  const k = `${state.turn}|${src.id}|${lim.key}`; if (limAllows.said !== k) { limAllows.said = k; log(`${src.name}: ${lim.act ? 'you have already done this' : 'this ability has already triggered'}${lim.turn ? ' this turn' : ''}, so it does not trigger again${lim.act ? ' (rule 603.2h)' : ''}`); }
  return { lim, ok: false };
}
// as such an ability resolves: true when it may do its effect. `done` is wrapped so that an effect you declined is not counted as done.
function limResolve(obj, done) {
  const lim = obj && obj.lim; if (!lim || !lim.act || obj._limOk) return { ok: true, done };
  const f = findCard(obj.sourceId), c = f && f.card; if (!c) return { ok: true, done };
  if (limUsed(c, lim) >= lim.n) return { ok: false, done };
  obj._limOk = true; limCount(c, lim, 1); const before = chainSig(), base = document.querySelectorAll('.modal').length;
  return { ok: true, done: () => { if (chainSig() === before && !chainBusy(base)) limCount(c, lim, -1); if (done) done(); } };
}
// ---- "You may …" (CR 603.5): whether you do it is asked as the ability resolves. What it does, once you say yes, is the same sentence without "may": these are the
// wordings whose readers only knew the plain sentence.
//  - "you may gain 1 life" (Soul's Attendant), "you may lose 1 life"
//  - "you may draw a card. If you do, discard a card." (608.2c): drawing costs nothing, so "if you do" is the next step of the same effect (Stadium Tidalmage, Mask of Memory)
function mayPlain(tx) {
  return String(tx)
    .replace(/\b(you) may (gain|lose) (?=[^.]*\blife\b)/gi, '$1 $2 ')
    .replace(/\byou may have (it|~|this \w+) deal (?=[^.]*\bdamage\b)/gi, (_, w) => `${/^this/i.test(w) ? w : '~'} deals `)
    .replace(/\byou may have (target player|target opponent|that player|each opponent) (lose|gain|draw|discard|mill|sacrifice)\b/gi, '$1 $2s')
    .replace(/\byou may (draw (?:a card|(?:\d+|one|two|three|four|X) cards))\. If you do, (discard (?:a card|(?:\d+|one|two|three) cards|your hand)[^.]*)\./gi, 'you may $1, then $2.');
}
//  - everything else: "you may destroy target artifact or enchantment" (Reclamation Sage), "you may tap target creature", "you may put a +1/+1 counter on target creature".
//    A sentence followed by "If you do" or "When you do" keeps its "may": the next one depends on it, and its own reader asks (src/59-linked-effects.js).
const MAY_SENT = /(^|[.,]\s+|\bthen )you may (?!have\b|cast\b|play\b|pay\b|choose\b|look\b|reveal\b|spend\b|activate\b)([a-z]+ [^.]*(?:\.|$))(?!\s*(?:If|When) you do\b)/gi;
function mayStrip(tx) { return String(tx).replace(MAY_SENT, (_, pre, rest) => pre + (pre === '' || /\.\s*$/.test(pre) ? rest.charAt(0).toUpperCase() + rest.slice(1) : rest)); }
function mayBetter(a, b) {   // the plain reading only when it keeps everything the printed one gave (Spelunking's "then you may put a land card …" has a reader of its own) and adds to it
  const real = L => L.filter(o => o && !o.hidden && !/^Remember\b/.test(o.label || '')), A = real(a), B = real(b), lb = new Set(B.map(o => o.label || o.summary));
  return B.length > A.length && A.every(o => lb.has(o.label || o.summary)) ? b : a;
}
