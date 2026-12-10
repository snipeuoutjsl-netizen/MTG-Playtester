// ---- v0.99.140 planeswalkers made and fed by effects: Empower Jace (CR 701.71) and the rules the cards around it use.
// The engine had no Empower Jace at all, and two wider gaps stood behind it: a token could not be a planeswalker (no loyalty, no loyalty abilities), and a
// permanent could not give your planeswalkers an ability. Everything here is read from the words on the cards, never from a card's name:
//  - "Empower Jace N" (701.71a): with no Jace planeswalker token under your control, create a blue one with 0 loyalty, "[−1]: Surveil 1" and "[−3]: Draw a card";
//    then choose a Jace planeswalker token you control and put N loyalty counters on it. N may be counted ("X, where X is ...").
//  - loyalty abilities given by other permanents: 'Planeswalkers you control have "[+1]: Add {R}."', 'Enchanted planeswalker has "..."' (113.10)
//  - when and how often they can be activated (606.3, and the cards that change it), "Whenever you activate a loyalty ability" (603.2)
//  - counters put on a planeswalker by an effect, as a cost, or as it enters (122.6, 306.5b), with what changes their number (614.1)
const LOY_LINE = /^\[?([+−–‒-]?)\s?(\d+|X)\]?:\s*(.+)$/;
function loyaltyFromText(tx, from) {
  const out = [];
  for (const line of String(tx || '').split('\n')) {
    const m = line.trim().match(LOY_LINE); if (!m) continue;
    const neg = /[−–‒-]/.test(m[1]), isX = m[2] === 'X', n = isX ? 0 : parseInt(m[2], 10); if (!m[1] && n !== 0) continue;
    out.push(Object.assign({ label: (neg ? '−' : m[1] === '+' ? '+' : '') + m[2], cost: isX ? 0 : (neg ? -n : n), neg, isX, text: m[3] }, from ? { from } : {}));
  }
  return out;
}
const loyPlain = tx => String(tx || '').replace(/’/g, "'").replace(/[“”]/g, '"').replace(/\s*\((?:[^()"]|"[^"]*")*\)/g, '');
const loySelf = (line, c) => { const nm = String(c.name || '').split(' // ')[0], esc = nm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), sh = nm.split(',')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return line.replace(new RegExp(`\\b(?:${esc}|${sh})(?![A-Za-z])`, 'g'), '~'); };
// 'Planeswalkers you control have "[0]: Proliferate" and "[−12]: ..."' -> the subject and the quoted loyalty abilities, or null
function loyaltyGrantLine(line) {
  const m = /^(Planeswalkers you control|Other planeswalkers you control|Each other planeswalker you control|Enchanted planeswalker) (?:have|has) (".+)$/i.exec(loyPlain(line).trim()); if (!m) return null;
  const qs = [...m[2].matchAll(/"([^"]+)"/g)].map(q => q[1]), abs = loyaltyFromText(qs.join('\n')); if (!abs.length || abs.length !== qs.length) return null;
  return { who: /^Enchanted/i.test(m[1]) ? 'host' : /other/i.test(m[1]) ? 'other' : 'all', text: qs.join('\n') };
}
const loyOwn = c => loyaltyFromText(cardText(c));
function loyGranted(c) {
  if (!state || c.opp || !state.battlefield.some(x => x.id === c.id)) return [];
  const out = [];
  for (const g of state.battlefield) { if (g.opp) continue; const tx = cardText(g); if (!tx || !/planeswalker/i.test(tx)) continue;
    for (const raw of tx.split('\n')) { const q = loyaltyGrantLine(raw);
      if (q) { if (q.who === 'host' ? g.att !== c.id : q.who === 'other' && g.id === c.id) continue; out.push(...loyaltyFromText(q.text, g.name)); continue; }
      const ln = loySelf(loyPlain(raw).trim(), g);
      if (/^Each other planeswalker you control has the loyalty abilities of ~\.?$/i.test(ln) && g.id !== c.id) out.push(...loyOwn(g).map(a => Object.assign({}, a, { from: g.name })));
      if (g.id === c.id && /^~ has all loyalty abilities of all other planeswalkers on the battlefield\.?$/i.test(ln)) for (const o of state.battlefield) if (o.id !== c.id && isPlaneswalker(o)) out.push(...loyOwn(o).map(a => Object.assign({}, a, { from: o.name }))); } }
  return out;
}
// ---- when and how often (606.3): once each turn, as a sorcery, unless a card says otherwise
const LOY_ALWAYS = [
  [/^You may activate loyalty abilities of (~|planeswalkers you control) on any player's turn any time you could cast an instant\.?$/i, 'flash', 'Its loyalty abilities can be activated any time you could cast an instant, on any turn.'],
  [/^As long as ~ entered this turn, you may activate (?:her|his|its|their) loyalty abilities any time you could cast an instant\.?$/i, 'flash-new', 'The turn it enters, its loyalty abilities can be activated any time you could cast an instant.'],
  [/^You may activate the loyalty abilities of (~|planeswalkers you control) twice each turn rather than only once\.?$/i, 'twice', 'Loyalty abilities can be activated twice each turn.'],
  [/^Planeswalkers you control aren't put into their owners' graveyards for having 0 loyalty\.?$/i, 'stay', 'Your planeswalkers stay on the battlefield with 0 loyalty.'],
  [/^Players can't activate planeswalkers' loyalty abilities\.?$/i, 'never', 'No loyalty ability can be activated while this is on the battlefield.'],
];
const loyStatic = line => { const t = loyPlain(line).trim(); for (const [re, kind, note] of LOY_ALWAYS) { const m = re.exec(t); if (m) return { kind, self: m[1] === '~' || kind === 'flash-new', note }; } return null; };
function loyRule(kind, c) {
  if (!state) return false;
  for (const g of [...state.battlefield, ...(state.emblems || [])]) { const tx = cardText(g) || (g.tk && g.tk.tx) || ''; if (!/loyalty/i.test(tx) || (g.opp && kind !== 'never')) continue;
    for (const raw of tx.split('\n')) { const s = loyStatic(loySelf(loyPlain(raw).trim(), g)); if (s && s.kind === kind && (!s.self || g.id === c.id)) return g.name || true; } }
  return false;
}
const loyTurn = (k, c) => { const l = state[k]; return !!l && l.turn === state.turn && (l.sub ? [].concat(l.sub).some(s => s === '*' || permTypeInfo(c).subs.has(s)) : true); };
function loyaltyTimingOk(c) {
  if (canPlaySorcerySpeedNow()) return true;
  const inst = loyRule('flash', c) || (loyRule('flash-new', c) && c.enteredTurn === state.turn) || loyTurn('loyFlash', c);
  return !!inst && state.phase === 'play' && !holdForTriggers() && !state.discarding && state.step !== 0 && state.step !== CLEANUP;
}
const loyaltyUsed = c => (c.loyUsed && c.loyUsed.turn === state.turn ? c.loyUsed.n : 0);
const loyaltyAllowed = c => (loyRule('twice', c) || loyTurn('loyTwice', c) ? 2 : 1) + (c.loyMore && c.loyMore.turn === state.turn ? c.loyMore.n : 0);
const loyaltyStays = c => !!loyRule('stay', c);
// "Activate only if there are twenty-five or more loyalty counters among Jaces you control.": checked as it is activated (602.5b)
function loyaltyCondBlock(c, ab) { const m = /\bActivate only if ([^.]+)\./i.exec(ab.text || ''); if (!m) return ''; return evalCond(m[1], c) === false ? `You can activate this only if ${m[1]}.` : ''; }
// What a loyalty ability does, without the sentence about when it may be activated
const loyaltyEffectText = t => String(t || '').replace(/\s*\bActivate only if [^.]+\./gi, '').trim();
// Conditions about loyalty (src/63 evalCond asks here)
function loyaltyCond(t, g) {
  let m;
  if ((m = /^you removed (\w+) or more loyalty counters to activate it$/.exec(t))) { const k = CS_NUM(m[1]); return isNaN(k) || !state.loyLast ? null : state.loyLast.removed >= k; }
  if ((m = /^there are ([\w-]+) or more loyalty counters among (?:([a-z]+?)s|planeswalkers) you control$/.exec(t))) { const k = loyNum(m[1]), sub = m[2]; return isNaN(k) ? null : state.battlefield.filter(c => !c.opp && isPlaneswalker(c) && (!sub || sub === 'planeswalker' || permTypeInfo(c).subs.has(sub))).reduce((a, c) => a + (c.loyalty || 0), 0) >= k; }
  const acts = state.loyActs && state.loyActs.turn === state.turn ? state.loyActs.n : 0;
  if (/^(?:you've|you have|you) activated a loyalty ability(?: of a planeswalker)? this turn$/.test(t)) return acts > 0;
  if (/^you (?:didn't|haven't) activated? a loyalty ability(?: of a planeswalker)? this turn$/.test(t)) return acts === 0;
  return null;
}
function loyNum(w) { const n = CS_NUM(w); if (!isNaN(n)) return n; const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50 }, [a, b] = String(w).toLowerCase().split('-'); return TENS[a] === undefined ? NaN : TENS[a] + (b ? CS_NUM(b) : 0); }
// ---- Empower Jace (701.71)
const JACE_TOKEN = { name: 'Jace', pt: '', col: ['U'], types: ['Planeswalker'], subs: ['jace'], type: 'Token Planeswalker — Jace', tx: '[−1]: Surveil 1.\n[−3]: Draw a card.', loyalty: 0 };
const jaceTokens = () => state.battlefield.filter(c => c.token && !c.opp && isPlaneswalker(c) && permTypeInfo(c).subs.has('jace'));
function empowerJace(n, src, next) {
  if (!state) return; n = Math.max(0, Math.floor(+n || 0)); snap();
  const held = sbaHold, put = c => { if (n > 0) addCounter(c.id, n, 'loyalty'); log(`${src}: empowered Jace ${n} (${c.name} has ${c.loyalty} loyalty)`); holdSBA(held); render(); flushTriggers(); if (next) next(); };
  holdSBA(true);   // the token has 0 loyalty until the counters are on it: both are one instruction, so nothing is checked between them (704.3)
  if (!jaceTokens().length) { log(`${src}: you control no Jace planeswalker token, so you create one`); simultaneously(() => makeTokensFromDef(JACE_TOKEN, 1, src)); }
  const js = jaceTokens(); if (js.length < 2) { if (js[0]) put(js[0]); else { holdSBA(held); if (next) next(); } return; }
  openPickCards({ title: `${src}: Empower Jace ${n}`, cards: js, min: 1, max: 1, note: `Choose which Jace gets ${n} loyalty counter${n === 1 ? '' : 's'}.`, done: p => { const x = (p || [])[0], c = js.find(j => j.id === (x && x.id !== undefined ? x.id : x)) || js[0]; put(c); } });
}
// "Empower Jace X, where X is the number of creatures exiled this way." / "If excess damage was dealt to that permanent this way, empower Jace X, where X is that excess damage."
const EMP_THIS_WAY = /^Empower Jace X, where X is the number of ([a-z ]+?)s? (exiled|destroyed|sacrificed) this way$/i;
const EMP_EXCESS = /^If excess damage was dealt to (?:that permanent|that creature|it) this way, empower Jace X, where X is that excess damage$/i;
const wayCount = w => +(state[{ exiled: 'wayExiled', destroyed: 'wayDestroyed', sacrificed: 'waySacrificed' }[w.toLowerCase()]] || 0);
PLS_GAP.push(
  { re: /^Empower Jace (\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten)$/i, make: (m, src) => { const n = /^\d+$/.test(m[1]) ? +m[1] : wnum(m[1]); return { label: `Empower Jace ${n}`, run: next => empowerJace(n, src, next) }; } },
  { re: EMP_THIS_WAY, make: (m, src) => ({ label: `Empower Jace X (the number of ${m[1]}s ${m[2]} this way)`, run: next => empowerJace(wayCount(m[2]), src, next) }) },
  { re: EMP_EXCESS, make: (m, src, obj) => ({ label: 'If excess damage was dealt, empower Jace that much', run: next => {
    const go = x => { if (!(x > 0)) { log(`${src}: no excess damage was dealt, so Jace is not empowered`); next(); return; } empowerJace(x, src, next); };
    const theirs = (obj._all || obj.targets || []).some(t => t.kind !== 'perm');   // a permanent across the table: only you can see how much was left over
    if (theirs) appAskNumber(`${src}: excess damage`, 'How much of the damage was more than needed (120.10)?', 0).then(v => go(Math.max(0, Math.floor(+v || 0)))); else go(state.wayExcess || 0); } }) },
  // "Until end of turn, you may activate loyalty abilities of Jace planeswalkers you control on any player's turn any time you could cast an instant."
  { re: /^Until end of turn, you may activate loyalty abilities of (?:([A-Z][a-z]+) )?planeswalkers you control on any player's turn any time you could cast an instant$/i, make: (m, src) => ({ label: `Until end of turn, activate loyalty abilities of your ${m[1] ? m[1] + ' ' : ''}planeswalkers any time you could cast an instant`, run: next => { snap(); state.loyFlash = { turn: state.turn, sub: [...(state.loyFlash && state.loyFlash.turn === state.turn ? state.loyFlash.sub : []), m[1] ? m[1].toLowerCase() : '*'] }; log(`${src}: this turn you may activate loyalty abilities of your ${m[1] ? m[1] + ' ' : ''}planeswalkers any time you could cast an instant`); render(); next(); } }) },
  { re: /^You may activate the loyalty abilities of planeswalkers you control twice this turn rather than only once$/i, make: (m, src) => ({ label: 'Activate loyalty abilities of your planeswalkers twice this turn', run: next => { snap(); state.loyTwice = { turn: state.turn }; log(`${src}: this turn you may activate the loyalty abilities of your planeswalkers twice`); render(); next(); } }) },
  { re: /^For each planeswalker you control, you may activate one of its loyalty abilities once this turn as though none of its loyalty abilities have been activated this turn$/i, make: (m, src) => ({ label: 'Each planeswalker you control can activate one more loyalty ability this turn', run: next => { snap(); for (const c of state.battlefield) if (!c.opp && isPlaneswalker(c)) c.loyMore = { turn: state.turn, n: (c.loyMore && c.loyMore.turn === state.turn ? c.loyMore.n : 0) + 1 }; log(`${src}: each planeswalker you control can activate one more loyalty ability this turn`); render(); next(); } }) },
  // "Put a loyalty counter on each planeswalker you control." / "Put two loyalty counters on target Jace planeswalker." / "... on a planeswalker you control."
  { re: new RegExp('^put ' + PLS_N + ' loyalty counters? on (each (?:other )?|an? (?:other )?)((?:[a-z]+ )?planeswalker|[a-z]+) you control$', 'i'), make: (m, src, obj) => { const n = wnum(m[1]), w = m[3].toLowerCase().split(' '), kinds = w.filter(x => x !== 'planeswalker'), all = /^each/i.test(m[2]), other = /other/i.test(m[2]);
    const list = () => state.battlefield.filter(c => !c.opp && isPlaneswalker(c) && !(other && obj.sourceId === c.id) && kinds.every(k => TG_COLORS.includes(k) ? colorWordOk(k, cardColorSet(c)) : permTypeInfo(c).subs.has(k)));
    if (kinds.some(k => !TG_COLORS.includes(k) && !/^[a-z]{3,}$/.test(k))) return null;
    return { label: `Put ${plsS(n, 'loyalty counter')} on ${all ? 'each' : 'a'} ${other ? 'other ' : ''}${m[3]} you control`, run: next => { const cs = list(); if (!cs.length) { log(`${src}: you control no ${other ? 'other ' : ''}${m[3]}`); next(); return; }
      const put = xs => { snap(); simultaneously(() => { for (const c of xs) addCounter(c.id, n, 'loyalty'); }); render(); flushTriggers(); next(); };
      if (all || cs.length === 1) { put(cs); return; } openPickCards({ title: `${src}: ${plsS(n, 'loyalty counter')}`, cards: cs, min: 1, max: 1, note: `Choose a ${m[3]} you control.`, done: p => put(cs.filter(c => (p || []).some(x => (x && x.id !== undefined ? x.id : x) === c.id))) }); } }; } },
  { re: new RegExp('^put ' + PLS_N + ' loyalty counters? on target (?:[a-z]+ )?planeswalker(?: you control)?$', 'i'), target: true, make: (m, src, obj) => { const n = wnum(m[1]), ts = obj.targets || []; return { label: `Put ${plsS(n, 'loyalty counter')} on ${ts.length ? ts.map(t => t.name).join(', ') : 'the target'}`, run: next => { for (const t of ts) { const c = t.kind === 'perm' && !t.gone && (findCard(t.id) || {}).card; if (c && isPlaneswalker(c)) addCounter(c.id, n, 'loyalty'); else log(`${src}: ${plsS(n, 'loyalty counter')} on ${t.name} (apply it at the table)`); } render(); flushTriggers(); next(); } }; } },
);
