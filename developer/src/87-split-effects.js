// ---- v0.99.140 one sentence that does its thing to several targets (CR 608.2c, 601.2c). Only the first part was carried out: Char never dealt its 2 damage to you, Arc Trail and
// Cone of Flame hit the first target only, and Decimate destroyed the artifact alone.
//  1. "[source] deals N damage to [A], M damage to [B] and K damage to [C]": every part, dealt at the same time (120.3, 120.4), each to its own recipient.
//  2. "Destroy target artifact and target enchantment." / "Return target permanent you control and target permanent you don't control to their owners' hands.":
//     one verb and a list of targets: it is done to each of them.
const SPLIT_RE = /^(.{1,80}?) deals? (\d+ damage to [^.]+?,? (?:and )?\d+ damage to [^.]+)\.?$/i;
function splitParts(sentence) {
  const m = SPLIT_RE.exec(String(sentence || '').replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').trim()); if (!m) return null;
  const out = [...m[2].matchAll(/(\d+) damage to (.+?)(?=,? (?:and )?\d+ damage to |$)/gi)].map(x => ({ n: +x[1], to: x[2].trim() })); return out.length > 1 ? out : null;
}
// T: the targets chosen for each "target" of the sentence, in order. null = a recipient this reader does not know (the sentence is then left to the other readers).
function splitDamage(sentence, src, obj, T) {
  const ps = splitParts(sentence); if (!ps) return null; let k = 0, last = null; const steps = [];
  for (const p of ps) { const to = p.to.toLowerCase(), specs = parseTargetSpecs('It deals 1 damage to ' + p.to + '.');
    const mass = /^each ([a-z ,-]+?)(?: (that player|target opponent|target player|that player or that planeswalker's controller) controls?)?$/.exec(to);
    if (mass && !/\btargets?$/.test(mass[1])) { const f = plsSacPhrase(mass[1].replace(/ you control$/, '')); if (!f) return null; let who = null; if (mass[2]) { if (/^target/.test(mass[2])) { who = T[k] || []; k++; last = who; } else who = last || []; } else if (specs.length) return null; steps.push({ n: p.n, text: p.to, mass: f, who, mine: / you control$/.test(mass[1]) }); continue; }
    if (specs.length) { if (specs.length > 1) return null; const ts = T[k] || []; k++; steps.push({ n: p.n, text: p.to, ts }); last = ts; continue; }
    if (to === 'you') { steps.push({ n: p.n, text: 'you', who: 'you' }); continue; }
    if (/^(?:itself|himself|herself|themselves|~)$/.test(to)) { if (obj.sourceId == null) return null; steps.push({ n: p.n, text: src, self: true }); continue; }
    if (/^(?:each opponent|that player's opponents?)$/.test(to)) { steps.push({ n: p.n, text: 'each opponent', who: 'opp' }); continue; }
    if (/^(?:(?:that (?:creature|permanent|planeswalker|land|artifact)'s|its) (?:controller|owner)|that player)$/.test(to) && last) { steps.push({ n: p.n, text: /controller|owner/.test(to) ? 'its controller' : 'that player', ctrl: last }); continue; }
    return null; }
  if (k !== T.length) return null;
  const plName = w => (w === 'you' ? 'you' : 'your opponent'), whoOf = t => (t.kind === 'player' ? t.id : t.kind === 'opp' ? 'opp' : (((findCard(t.id) || {}).card) || {}).opp ? 'opp' : 'you');
  const label = steps.map(x => `${x.n} damage to ${x.ts ? (x.ts.length ? x.ts.map(t => t.name).join(' and ') : 'no target') : x.text}`).join(', ').replace(/, ([^,]*)$/, ' and $1');
  return { label: `Deal ${label}`, run: next => {
    snap(); const hits = [], player = (w, n) => hits.push({ w, n }), add = n => { state.wayDamage = (state.wayDamage || 0) + n; };   // who is dealt what is settled before any of it is dealt: it all happens at once
    for (const x of steps) {
      if (x.ts) for (const t of x.ts) { if (t.kind === 'player') player(t.id, x.n); else if (t.kind === 'perm') { const c = !t.gone && (findCard(t.id) || {}).card; if (c) hits.push({ c, n: x.n }); } else log(`${src}: ${x.n} damage to ${t.name} (apply it at the table)`); }
      else if (x.self) { const f = findCard(obj.sourceId); if (f && f.zone === 'battlefield') hits.push({ c: f.card, n: x.n }); }
      else if (x.ctrl) for (const t of x.ctrl) player(whoOf(t), x.n);
      else if (x.mass) { const whos = x.who ? x.who.map(whoOf) : null; for (const c of state.battlefield.slice()) if (nphMatch(c, x.mass) && (!x.mine || !c.opp) && (!whos || whos.includes(c.opp ? 'opp' : 'you'))) hits.push({ c, n: x.n }); if (!whos || whos.includes('opp')) log(`${src}: ${x.n} damage to ${x.text} on your opponent's side (apply it at the table)`); }
      else player(x.who, x.n); }
    const held = sbaHold; holdSBA(true);
    simultaneously(() => { for (const q of hits) { if (q.c) { dealDamageTo(q.c, q.n, src); add(q.n); continue; }
      if (q.w === 'you') { const n = preventDamage('you', dmgReplaced(dmgSrcOf(src), q.n, { kind: 'player', who: 'you' }), src); if (n > 0) { changeLife(-n); add(n); } } else { const n = dmgReplaced(dmgSrcOf(src), q.n, { kind: 'player', who: 'opp' }); changeOppLife(-n); add(n); } log(`${src}: ${q.n} damage to ${plName(q.w)}`); } });
    holdSBA(held); render(); flushTriggers(); if (next) next(); } };
}
// A list of targets under one verb. The pieces are split only where the next piece starts with its own "target", so "Put a +1/+1 counter on target creature, two on another" is not one.
const LIST_VERB = /^(?:(?:when|whenever|if) [^,]+, )?(?:you may )?(?:destroy|exile|tap|untap|goad|return|regenerate)\b/i;
function targetList(sentence, n) {
  if (n < 2) return false; const s = String(sentence || '').replace(/’/g, "'").trim(); if (!LIST_VERB.test(s) || /\bthen\b/i.test(s)) return false;
  const ps = s.split(/(?:,\s*(?:and\s+)?|\s+and(?:\/or)?\s+)(?=(?:(?:up to (?:\w+)|any number of|one|two|three|another|other|a (?:second|third|fourth))\s+)*target\b)/i);
  return ps.length === n && ps.every((p, i) => (p.match(/\btarget\b/gi) || []).length === 1 && (i === 0 || !/\b(?:gets?|gains?|fights?|deals?|becomes?|loses?|draws?|discards?|puts?|phases?)\b/i.test(p)));
}
