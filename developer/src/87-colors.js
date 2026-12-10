// ---- v0.99.140 Colours: one reader for every question about an object's colour (CR 105, 202.2, 613.1e)
// The owner: "Karn, Gilded Guardian is not working with [Leyline of the Guildpact] on the field and an artifact in play. We need a way for the game to see
// that the Leyline is making all permanents all colors, in case another card needs it."
//  - effColors(c): the colours an object has NOW. First what it has by itself (baseColors: mana cost 202.2, colour indicator 204, token 111.4, devoid 702.114,
//    "~ is all colors" 604.3), then every effect that sets or adds colours, in timestamp order (613.7): statics ("Each nonland permanent you control is all
//    colors", "All creatures are black"), Auras ("Enchanted creature gets +3/+1 and is black") and "becomes red until end of turn".
//    cardColorSet, nphColors and printedColors all answer from it, so targeting, protection, triggers, costs, mana and counts agree.
//  - colorsAmong(group, src): which colours a group has ("other artifacts you control"). Every amount that counts them goes through it:
//    "draw a card for each color among …", "where X is the number of colors among …", "+1/+1 for each color among …", "costs {1} less for each color among …".
//  - "For each color among permanents you control, add one mana of that color" and "one mana of any color among legendary permanents you control".
//  - "Target permanent becomes blue until end of turn", "… becomes the color or colors of your choice", "… all colors", "… colorless".
const CLR_ALL = ['W', 'U', 'B', 'R', 'G'];
const CLR_WORD = '(?:all colou?rs|every colou?r|all five colou?rs|colou?rless|(?:white|blue|black|red|green)(?:(?:,? and |, )(?:white|blue|black|red|green))*)';
function clrRead(w) { w = String(w).toLowerCase(); return /\ball\b|every/.test(w) ? CLR_ALL.slice() : /colou?rless/.test(w) ? [] : CLR_ALL.filter(k => w.includes(COLOR_NAME[k])); }
const clrSay = cols => cols.length === 5 ? 'all colors' : cols.length ? cols.map(k => COLOR_NAME[k]).join(cols.length === 2 ? ' and ' : ', ') : 'colorless';
// a timestamp (613.7): a permanent gets one as it enters, an effect as it starts. A permanent without one is older than every effect; those keep their order on the table.
function clrStamp() { state.tsN = (state.tsN || 0) + 1; return state.tsN; }
const clrOrder = g => g.ts || (state.battlefield.findIndex(x => x.id === g.id) + 1) / 1e6;
const clrSym = mc => new Set((String(mc || '').match(/\{[^}]*\}/g) || []).join('').replace(/[^WUBRG]/g, '').split('').filter(Boolean));
const CLR_SELF = new Map();
function clrSelfLine(i, c) {   // "~ is all colors." / "~ is colorless.": a characteristic-defining ability works in every zone (604.3), and before any other effect (613.3)
  const tx = (i && i.tx) || ''; if (!/\b(?:Devoid|is (?:all|every|colou?rless|white|blue|black|red|green))\b/.test(tx)) return null;
  if (CLR_SELF.has(tx)) return CLR_SELF.get(tx); let out = null;
  for (const raw of tx.replace(/\([^)]*\)/g, '').split('\n')) { const ln = raw.trim().replace(selfNameRe(selfNm(c)), '~');
    if (/^Devoid\b/i.test(ln)) out = []; const m = new RegExp('^(?:~|this (?:creature|card|spell|artifact|permanent)) is (' + CLR_WORD + ')(?=\\.|$)', 'i').exec(ln); if (m) out = clrRead(m[1]); }
  CLR_SELF.set(tx, out); return out;
}
function baseColors(c) {
  if (!c) return [];
  if (c.token) { const tk = c.tk || {}; const s = clrSelfLine({ tx: tk.tx }, c); if (s) return s; return CLR_ALL.filter(k => String(tk.colors || tk.color || tk.col || '').toUpperCase().replace(/[^WUBRG]/g, '').includes(k)); }   // 111.4: the effect that makes a token gives it its colours
  if (c.prototyped) return CLR_ALL.filter(k => clrSym(c.prototyped.mana).has(k));   // 718.3b
  const i = cardInfo(c.name); if (!i) return [];
  { const s = clrSelfLine(i, c); if (s) return s; }
  const parts = String(i.mc || '').split(' // '), split = i.lo === 'split' && !(state && state.stack.some(x => x.id === c.id));   // 709.4: a split card has the colours of both halves, except on the stack
  if (!parts[0] && Array.isArray(i.col) && i.col.length) return CLR_ALL.filter(k => i.col.includes(k));   // 204: no mana cost, so the colour indicator
  const s = clrSym(split ? parts.join('') : parts[0]); return CLR_ALL.filter(k => s.has(k));
}
// Every effect on c's colours now, oldest first: [{ cols, add, ts, from }]
function colorFx(c) {
  if (!state || !c || inColorEval) return [];
  const bf = onBattlefield(c), stk = !bf && state.stack.some(x => x.id === c.id || (x.spellCard && x.spellCard.id === c.id)), L = []; inColorEval = true;
  try {
    for (const e of statics()) if (e.kind === 'color' && (bf ? e.subj.test(c) : e.off && e.off(c, stk))) L.push({ cols: e.colsFn ? e.colsFn() : e.cols, add: e.add, ts: clrOrder(e.g), from: e.g.name });
    if (bf) {
      if (c.ovr && c.ovr.colors) L.push({ cols: c.ovr.colors, add: false, ts: c.ovr.ts || 1e9, from: c.ovr.src || 'an effect' });
      for (const o of globalOvrFor(c)) if (o.colors) L.push({ cols: o.colors, add: false, ts: 0, from: 'an effect' });
      for (const a of state.battlefield) if (a.att === c.id) { const o = auraOvrOf(a); if (o && o.colors) L.push({ cols: o.colors, add: false, ts: clrOrder(a), from: a.name }); }
    }
    if (bf || stk) for (const e of c.colFx || []) if (e.turn === undefined || e.turn === state.turn) L.push(e);
  } finally { inColorEval = false; }
  return L.sort((a, b) => a.ts - b.ts);
}
function effColors(c) {
  let s = new Set(baseColors(c)); for (const e of colorFx(c)) { if (!e.add) s = new Set(); for (const k of e.cols) s.add(k); }
  return CLR_ALL.filter(k => s.has(k));
}
function cardColorSet(c) { return new Set(effColors(c)); }
// ---- static lines the general reader does not take: part of a longer sentence, a condition before it, or every zone
function colorStaticsOf(raw, g) {
  const L = String(raw).replace(/\([^)]*\)/g, '').replace(/’/g, "'").replace(/\s*"[^"]*"/g, ' ""').trim().replace(/\.$/, ''), out = []; let m;
  if (!/\b(?:is|are)\b/i.test(L)) return out;
  const C = '(' + CLR_WORD + ')( in addition to (?:its|their) other colou?rs)?(?=[,.]|$| and )', push = (subj, w, add, more) => out.push(Object.assign({ line: L, kind: 'color', g, subj, cols: clrRead(w), add: !!add || /\ball\b|every/i.test(w) }, more || {}));
  // "All cards that aren't on the battlefield, spells, and permanents are colorless." (Mycosynth Lattice) / "… are the chosen color in addition to their other colors." (Painter's Servant)
  if ((m = new RegExp('^All cards that aren\'t on the battlefield, spells, and permanents are (' + CLR_WORD + '|the chosen colou?r)( in addition to their other colou?rs)?$', 'i').exec(L))) {
    const ch = /chosen/i.test(m[1]); out.push({ line: L, kind: 'color', g, subj: { self: false, test: () => true }, off: () => true, cols: ch ? [] : clrRead(m[1]), colsFn: ch ? () => CLR_ALL.filter(k => COLOR_NAME[k] === String(g.chosen || '').toLowerCase()) : null, add: !!m[2] }); return out; }
  // "Nonland permanents you control are white. The same is true for spells you control and nonland cards you own that aren't on the battlefield." (Celestial Dawn)
  if ((m = new RegExp('^(.+?) are ' + C + '\\. The same is true for spells you control and nonland cards you own that aren\'t on the battlefield$', 'i').exec(L))) {
    const s = parseSubject(m[1], g); if (s) push(s, m[2], m[3], { off: c => !c.token && !isLandName(c.name) }); return out; }
  // "Enchanted creature gets +3/+1 and is black" (Sinister Strength)
  if ((m = new RegExp('^(?:enchanted|equipped) (?:creature|permanent|land|artifact)\\b(?:[^.]*?,? and)? is ' + C, 'i').exec(L))) { push({ self: false, attach: true, test: c => g.att === c.id }, m[1], m[2]); return out; }
  // "As long as enchanted creature is white, it gets +1/+1 and has lifelink." (Steel of the Godhead, Edge of the Divinity)
  if ((m = /^As long as (?:enchanted|equipped) (?:creature|permanent) is ((?:white|blue|black|red|green)(?: or (?:white|blue|black|red|green))?|multicolou?red|monocolou?red|colou?rless), it (.+)$/i.exec(L))) {
    const w = m[1].toLowerCase(), hit = cs => /^multi/.test(w) ? cs.length > 1 : /^mono/.test(w) ? cs.length === 1 : /^colou?rless/.test(w) ? !cs.length : clrRead(w).some(k => cs.includes(k)), subj = { self: false, attach: true, test: c => g.att === c.id && hit(effColors(c)) }; let q;
    for (const x of m[2].split(/\s+and\s+(?=gets?\b|has\b|can't\b)/i)) {
      if ((q = /^gets? ([+-]\d+)\/([+-]\d+)$/i.exec(x.trim()))) out.push({ line: L, kind: 'pt', g, subj, p: +q[1], t: +q[2], perFn: null, perText: '' });
      else if ((q = /^has ([a-z ,]+)$/i.exec(x.trim()))) { const kws = q[1].toLowerCase().split(/\s*(?:,|\band\b)\s*/).filter(k => GRANTABLE.includes(k)); if (kws.length) out.push({ line: L, kind: 'kw', g, subj, items: [{ kws, cond: null }] }); } }
    return out; }
  // "As long as there are seven or more cards in your graveyard, ~ gets +1/+1, is black, and has …" (Possessed Aven)
  if ((m = new RegExp('^(?:[A-Z][A-Za-z\' ]+ — )?As long as (.+?), (?:~|it|this \\w+) (?:[^.]*?,? )?is ' + C, 'i').exec(L))) { const cond = m[1]; push({ self: true, test: c => c.id === g.id && evalCond(cond, g) === true }, m[2], m[3]); return out; }
  return out;
}
// ---- the colours among a group: "permanents you control", "other artifacts you control", "legendary creatures and planeswalkers you control", "Allies you
// control", "legendary creature cards in your graveyard". null = the wording is not understood (never taken as 0).
function colorsAmong(group, src) {
  let g = String(group || '').replace(/’/g, "'").trim().replace(/[.,;]+$/, ''), m; const cols = new Set(), add = c => effColors(c).forEach(k => cols.add(k)), done = () => CLR_ALL.filter(k => cols.has(k));
  if (!g) return null; if (!state) return [];
  if ((m = /^(.+?) cards? in your graveyard$/i.exec(g))) { const ws = m[1].toLowerCase().split(/\s+/); for (const c of state.graveyard) { const ti = permTypeInfo(c); if (ws.every(w => w === 'permanent' ? !/\b(?:instant|sorcery)\b/i.test(frontType(c)) : ti.types.has(singularWord(w)) || ti.subs.has(singularWord(w)))) add(c); } return done(); }
  // "… among permanents you control and spells you've cast this turn" (First Family)
  if ((m = /^(.+?) and spells you(?:'ve| have) cast this turn$/i.exec(g))) { const a = colorsAmong(m[1], src); if (!a) return null; a.forEach(k => cols.add(k)); if (state.castCols && state.castCols.turn === state.turn) state.castCols.cols.forEach(k => cols.add(k)); return done(); }
  const yours = /\s+you control$/i.test(g), all = /^(?:all )?(?:nontoken )?permanents(?: on the battlefield)?$/i.test(g); if (!yours && !all) return null;
  g = g.replace(/\s+you control$/i, '').replace(/^all /i, '').replace(/ on the battlefield$/i, '');
  { const lm = /^((?:other |another )?(?:[a-z]+ )*?)([a-z]+) and ([a-z]+)$/i.exec(g); if (lm && lm[1].trim()) g = `${lm[1]}${lm[2]} and ${lm[1]}${lm[3]}`; }   // "legendary creatures and planeswalkers": both are legendary (205.4e)
  for (const part of g.split(/\s*,\s*(?:and )?|\s+and\s+/i).filter(Boolean)) {
    const other = /^(?:other|another)\s+/i.test(part), p = ' ' + part.replace(/^(?:other|another|nontoken other)\s+/i, ''), f = nphScan(p), one = /^ ([a-z'-]+)$/i.exec(p), sub = one ? singularWord(one[1]) : '', bad = !f || f.len < p.length || f.unread || f.alts.some(a => a.player); if (bad && !(sub && isKnownSubtype(sub))) return null;
    if (other && !(src && src.id != null)) return null;
    for (const c of state.battlefield) if (!c.opp && !(other && c.id === src.id) && (bad ? permTypeInfo(c).subs.has(sub) : nphMatch(c, f))) add(c);
  }
  return done();
}
const CLR_G = "((?:[a-z][a-z'-]*,? )*?(?:[a-z'-]+ you control(?: and spells you've cast this turn)?|[a-z'-]+ cards? in your graveyard|all permanents))(?=[.,]|$| and (?:you|that|each|then)\\b| until\\b)";
// the amount in a sentence of a spell or ability, counted as it resolves (608.2h): the text goes on to the readers with the number in it
function applyColorCount(tx, obj) {
  let T = String(tx || ''); if (!state || !/\bcolou?rs?\b/i.test(T)) return T;
  T = T.replace(/(?:, then|\. Then|\.) choose a colou?r\. (~|this \w+) becomes the chosen colou?r\b/i, '. $1 becomes the color of your choice');   // Puca's Eye
  if (/\bof that spell's colou?rs\b/i.test(T) && obj && (obj.spellId != null || obj.otherId != null)) {   // "put a +1/+1 counter on Ramos for each of that spell's colors", "draw a card for each of that spell's colors"
    const id = obj.spellId != null ? obj.spellId : obj.otherId, f = findCard(id), y = f ? f.card : state.stack.find(x => x.id === id), k = y ? effColors(y.spellCard || y).length : null;
    if (k !== null) T = T.replace(/\b(an?|one|two|three|\d+) ((?:\+1\/\+1 )?)(cards?|life|counters?)((?: on [^.,]+?)?) for each of that spell's colou?rs\b/gi, (all, a, p, w, on) => { const n = k * wnum(a); return `${n} ${p}${/life/i.test(w) ? 'life' : w.replace(/s$/i, '') + (n === 1 ? '' : 's')}${on}`; }); }
  // "return target permanent to its owner's hand if that permanent shares a color with the most common color among all permanents or a color tied for most common" (Barrin's Unmaking)
  { const sm = /,? if (?:that \w+|it) shares a colou?r with the most common colou?r among all permanents or a colou?r tied for most common/i.exec(T); const t = sm && obj && (obj.targets || []).find(x => x.kind === 'perm'), c = t && (findCard(t.id) || {}).card;
    if (sm && c) { const top = mostCommonColors(); if (effColors(c).some(k => top.includes(k))) T = T.replace(sm[0], ''); else T = `\u0003${c.name} doesn't share a color with the most common color (${clrSay(top)}), so nothing happens to it`; } }
  if (!/\bcolou?rs? among\b/i.test(T)) return T;
  T = T.replace(/^((?:other )?[a-z]+ creatures you control|creatures you control) (get [^.]*?)among those creatures\b/i, '$1 $2among $1');   // General Tazri
  const src = obj && obj.sourceId != null ? { id: obj.sourceId } : null, n = g => { const r = colorsAmong(g, src); return r ? r.length : null; };
  const sub = (re, f) => { T = T.replace(new RegExp(re, 'gi'), (...a) => { const r = f(...a); return r === null ? a[0] : r; }); };
  sub('for each colou?r among ' + CLR_G + ', add one mana of that colou?r', (all, g) => { const r = colorsAmong(g, src); return r === null ? null : r.length ? 'Add ' + r.map(k => `{${k}}`).join('') : 'Add no mana'; });
  sub(',? where X is the number of colou?rs among ' + CLR_G, (all, g) => { const k = n(g); if (k === null) return null; return '\u0002' + k + '\u0002'; });
  { const xm = /\u0002(\d+)\u0002/.exec(T); if (xm) T = T.replace(/\u0002\d+\u0002/g, '').replace(/(?<![{\w])X(?![\w}])/g, xm[1]); }
  sub('\\b(a|an|one|two|three|four|five|\\d+) (cards?|life)\\s+for each colou?r among ' + CLR_G, (all, a, w, g) => { const k = n(g); return k === null ? null : `${k * wnum(a)} ${/life/i.test(w) ? 'life' : k * wnum(a) === 1 ? 'card' : 'cards'}`; });
  sub('\\b(cards|life) equal to the number of colou?rs among ' + CLR_G, (all, w, g) => { const k = n(g); return k === null ? null : `${k} ${w}`; });
  sub('\\ba number of ([^.]+? tokens) equal to the number of colou?rs among ' + CLR_G, (all, w, g) => { const k = n(g); return k === null ? null : `${k} ${w}`; });
  sub('\\bthe number of colou?rs among ' + CLR_G, (all, g) => { const k = n(g); return k === null ? null : String(k); });
  return T;
}
// "Draw 0 cards", "Create 0 …": nothing happens, and the readers below would not know the number 0
function colorZeroOptions(tx, was, src) {
  if (String(tx).startsWith('\u0003')) { const why = String(tx).slice(1); return [{ full: true, covers: [String(tx), String(was)], label: why, fn: () => log(`${src || 'Effect'}: ${why}`) }]; }
  if (tx === was || !/\bcolou?rs? among\b/i.test(was)) return null; const t = String(tx).trim().replace(/^Vivid\s*—\s*/i, '');
  return /^(?:you )?(?:draw|gain|create|deals?|mill|add) (?:0 |no mana)[^.]*\.?$/i.test(t) ? [{ full: true, covers: [String(tx), String(was)], label: 'No colors to count, so nothing happens', fn: () => log(`${src || 'Ability'}: there are no colors to count, so nothing happens`) }] : null;
}
// ---- conditions: "there are five colors among permanents you control", "~ is blue", "enchanted creature is red", "green is the most common color among all permanents"
function mostCommonColors(nontoken) {
  const n = { W: 0, U: 0, B: 0, R: 0, G: 0 }; for (const c of state.battlefield) if (!(nontoken && c.token)) for (const k of effColors(c)) n[k]++;
  const top = Math.max(...Object.values(n)); return top ? CLR_ALL.filter(k => n[k] === top) : CLR_ALL.slice();
}
function colorCond(t, g) {
  let m; t = String(t).toLowerCase().trim();
  if ((m = /^there are (\w+)(?: or more)? colou?rs among (.+)$/.exec(t))) { const k = CS_NUM(m[1]), r = colorsAmong(m[2], g); return isNaN(k) || !r ? null : r.length >= k; }
  if ((m = new RegExp('^(?:(it|~|this \\w+)|(enchanted|equipped) \\w+)(?: is|\'s)(n\'t| not)? (multicolou?red|monocolou?red|' + CLR_WORD + '(?: or (?:white|blue|black|red|green))?)$').exec(t))) {
    const c = m[1] ? g : g && g.att != null ? (findCard(g.att) || {}).card : null; if (!c) return null; const cs = effColors(c), w = m[4];
    const v = /^multi/.test(w) ? cs.length > 1 : /^mono/.test(w) ? cs.length === 1 : /^colou?rless/.test(w) ? !cs.length : / or /.test(w) ? clrRead(w).some(k => cs.includes(k)) : clrRead(w).every(k => cs.includes(k)); return m[3] ? !v : v; }
  if ((m = /^(white|blue|black|red|green) is the most common colou?r among all permanents( or is tied for most common)?$/.exec(t))) { const r = mostCommonColors(), k = COLOR_LETTER[m[1]]; return m[2] ? r.includes(k) : r.length === 1 && r[0] === k; }
  return null;
}
// ---- effects that change a colour: "Target permanent becomes blue in addition to its other colors until end of turn." With no duration it stays (611.2a) while the
// object stays in its zone (400.7). A sentence that also does something else ("becomes green and gets +1/+0") gives that part back to the other readers.
function setColors(c, cols, o) {
  c.colFx = (c.colFx || []).concat({ cols: cols.slice(), add: !!o.add, ts: clrStamp(), turn: o.eot ? state.turn : undefined, from: o.src });
  log(`${o.src}: ${c.name} becomes ${clrSay(cols)}${o.add ? ' in addition to its other colors' : ''}${o.eot ? ' until end of turn' : ''}`);
}
const CLR_BECOME = new RegExp('\\bbecomes? (' + CLR_WORD + ')( in addition to (?:its|their) other colou?rs)?(?=[,.]|$| until| and )', 'i');
function colorChangeOptions(t, sents, obj, src, out, drop) {
  if (!state) return;
  sents.forEach((s0, i) => {
    const s = s0.trim().replace(/\.$/, ''), m = CLR_BECOME.exec(s.replace(/"[^"]*"/g, q => '"' + 'x'.repeat(q.length - 2) + '"')); if (!m || /^(?:if|when|whenever|as long as)\b/i.test(s)) return;
    const head = s.slice(0, m.index), self = /^(?:until end of turn, )?(?:you may have )?(?:~|this \w+\b)/i.test(head), tgt = /\btargets?\b/i.test(head), it = /^(?:until end of turn, )?(?:then )?(?:it|that \w+)\b/i.test(head); if (!self && !tgt && !it) return;
    const cols = clrRead(m[1]), add = !!m[2], eot = /\buntil end of turn\b/i.test(s), alone = /^(?:until end of turn, )?(?:you may have )?(?:~|this \w+|it|that \w+|[^,]*?\btargets?\b[^,]*?) $/i.test(head) && /^(?: until end of turn)?$/i.test(s.slice(m.index + m[0].length));
    const things = () => { const L = []; if (self) { const f = obj.sourceId != null && findCard(obj.sourceId); if (f && f.zone === 'battlefield') L.push(f.card); return L; }
      for (const x of obj.targets || []) { if (x.gone) continue; if (x.kind === 'perm') { const f = findCard(x.id); if (f && f.zone === 'battlefield') L.push(f.card); } else if (x.kind === 'spell' || x.kind === 'stack') { const y = state.stack.find(q => q.id === x.id); if (y) L.push(y.spellCard || y); } } return L; };
    const run = () => { const L = things(); if (!L.length) { log(`${src}: there is nothing it can change the color of${tgt ? ' here (an opponent\'s permanent is not tracked: apply it at the table)' : ''}`); return; } snap(); for (const c of L) setColors(c, cols, { add, eot, src }); render(); };
    const who = self ? src : it ? 'It' : 'The target', label = `${who} becomes ${clrSay(cols)}${add ? ' in addition to its other colors' : ''}${eot ? ' until end of turn' : ''}`;
    drop.push(new RegExp('^Remember \\([^)]*\\): [^"]*\\bbecomes? ' + CLR_WORD, 'i'));
    if (alone) { out.push({ covers: [s0], full: sents.length === 1, label, fn: run }); return; }
    // the rest of the sentence, without the colour: "Target creature gets +1/+0 until end of turn"
    const tail = s.slice(m.index + m[0].length), rest = (head + tail.replace(/^ until end of turn,? and\b/i, '')).replace(/,? and\s+(?=,|and\b|until|$)/i, ' ').replace(/\s*,\s*,?\s*(?:and )?(?=gains?\b|gets?\b|has\b|isn't\b)/i, ', and ').replace(/^([^,]*?\b(?:targets? [a-z ]+?|~|this \w+)),? and\s+(?=gets?|gains?|has|isn't|attacks)/i, '$1 ').replace(/\s+/g, ' ').trim() + '.';
    { const bp = /\bhas base power and toughness (\d+\/\d+)(?: until end of turn)?\.$/i.exec(rest); if (bp) { out.push({ covers: [s0], full: sents.length === 1, label: `${label}, with base power and toughness ${bp[1]}`, fn: () => { run(); for (const c of things()) { c.basePT = bp[1]; if (eot) addFx({ kind: 'delayed', when: 'end', action: 'unbase', targetId: c.id, targetName: c.name, text: `${c.name}: its base power and toughness go back to normal.`, srcName: src }); } render(); } }); return; } }   // Surge Engine
    let os = []; if (!obj._noClr) try { os = effectOptions(rest, Object.assign({}, obj, { _noClr: true, _noRemCheck: true })).filter(o => o && typeof o.fn === 'function' && !o.hidden && !/^Remember/.test(o.label || '')); } catch (e) { os = []; }
    out.push({ covers: os.length ? [s0] : [], label, fn: run }); for (const o of os) out.push(Object.assign({}, o, { covers: [s0], full: false }));
  });
}
// "the color or colors of your choice": one or more
function chooseColors(title, note, cb) {
  const on = new Set(), m = modal(title, { width: 420 }), ok = h('button', { class: 'primary', text: 'Confirm', disabled: true, onclick: () => { m.close(); cb(CLR_ALL.filter(k => on.has(k)).map(k => COLOR_NAME[k])); } });
  m.body.append(h('div', { class: 'psub', text: note }), h('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;margin-top:8px' }, ...CLR_ALL.map(k => h('button', { 'aria-pressed': 'false', text: COLOR_NAME[k].charAt(0).toUpperCase() + COLOR_NAME[k].slice(1), onclick: e => { const b = e.currentTarget; if (on.has(k)) on.delete(k); else on.add(k); b.setAttribute('aria-pressed', on.has(k) ? 'true' : 'false'); b.classList.toggle('primary', on.has(k)); ok.disabled = !on.size; } }))));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), ok);
}
// ---- mana: the colours are looked up as the ability is used (a getter: what the reader keeps is the wording, never the answer)
function manaAmongLine(line) { return String(line).replace(/: For each colou?r among ([^,]+), add one mana of that colou?r\.?/i, ': Add one mana of each color among $1.'); }
function manaAmong(first) {   // null, or { each } (one of every colour) / { among } (one, your choice)
  const m = /^(?:Add )?one mana of (each|any) colou?r among (.+?)\.?$/i.exec(String(first).trim()); if (!m) return null; const g = m[2], each = /each/i.test(m[1]);
  return Object.defineProperty(each ? { each: g } : { among: g }, each ? 'fixed' : 'choice', { enumerable: true, get: () => colorsAmong(g, null) || [] });
}
