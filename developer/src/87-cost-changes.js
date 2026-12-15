// ---- v0.99.141 what changes the cost of a spell (CR 118.7, 601.2f), read from the cards' words. One reader for every wording, found by tests/costs.js, which puts every
// card with such a line on the table and compares what is asked for with what the rules say. Before this, a discount for a creature type ("Goblin spells you cast cost {1}
// less") did nothing at all, because only card types and colours were read.
//   permanents, emblems and effects that last:  "[Each] [first] <kind> spell[s] you cast <more about it> cost[s] {..} less|more to cast <for each ..., where X is ..., if ...>."
//   the spell's own words:                      "This spell costs {..} less to cast <for each ..., where X is ..., if ..., during your turn>."
//   the mana: generic reductions lower only the generic part (118.7a); coloured ones lower that colour first and the generic part by what is left (118.7b-c), unless the card says
//   "This effect reduces only the amount of colored mana you pay."  Increases first, then reductions (601.2f); additional costs like kicker are part of what is reduced.
// What the app can't work out (an untracked opponent's board, say) is never guessed: the cost stays as it is and the window says which line to check yourself.
const CCH_TYPES = new Set(['artifact', 'creature', 'enchantment', 'land', 'planeswalker', 'battle', 'instant', 'sorcery', 'permanent']);
const ccCap = s => String(s).replace(/[A-Za-z][A-Za-z'-]*/g, w => { const x = singularWord(w.toLowerCase()); return !CCH_TYPES.has(x) && !NPH_ADJ.test(x) && !/^(?:other|card|counter|with|and|or|you|your|that|this)$/.test(x) && massSubtype(x) ? w[0].toUpperCase() + w.slice(1) : w; });   // a lower-case phrase: creature types get their capital back, so the phrase reader sees them
// one word about a spell -> a test, or null when it isn't a word about what a card is
function ccWord(w0) {
  const w = w0.toLowerCase(), s = singularWord(w), neg = /^non-?([a-z'-]+)$/.exec(w); if (neg && !massSubtype(w)) { const f = ccWord(neg[1]); return f && (c => !f(c)); }
  if (NPH_COLOR.test(w)) return c => { const cs = cardColorSet(c); return w === 'monocolored' ? cs.size === 1 : colorWordOk(w, cs); };
  if (w === 'historic') return c => { const t = permTypeInfo(c); return t.types.has('artifact') || t.legendary || t.subs.has('saga'); };
  if (/^(?:legendary|basic|snow)$/.test(w)) return c => permTypeInfo(c).types.has(w);
  const ty = CCH_TYPES.has(w) ? w : CCH_TYPES.has(s) ? s : w === 'sorceries' ? 'sorcery' : ''; if (ty) return c => permTypeInfo(c).types.has(ty);
  if (massSubtype(s) || isKnownSubtype(s)) return c => nphSub(permTypeInfo(c), s); if (massSubtype(w)) return c => nphSub(permTypeInfo(c), w); return null;
}
// "artifact, instant, and sorcery", "Cleric, Rogue, Warrior, and Wizard", "red or green creature", "Colorless Eldrazi", "noncreature, nonland" -> { test, other } or null
function ccPhrase(text) {
  let t = String(text || '').replace(/\b(?:spells?|cards?)\b/gi, ' ').replace(/\s+/g, ' ').trim().replace(/^(?:each|an?|all|the)(?:\s+|$)/i, ''), other = false; if (/^(?:other|another)\b/i.test(t)) { other = true; t = t.replace(/^(?:other|another)\s*/i, ''); } if (!t) return { test: () => true, other };
  const alts = t.split(/\s*,\s*(?:and\/or\s+|and\s+|or\s+)?|\s+(?:and\/or|and|or)\s+/i).map(a => a.trim().split(/\s+/).filter(w => w && !/^(?:an?|each)$/i.test(w))).filter(a => a.length); if (!alts.length) return null;
  const isTy = w => CCH_TYPES.has(singularWord(w.toLowerCase())), last = alts[alts.length - 1];
  if (alts.length > 1 && last.length > 1 && last.some(isTy)) for (const a of alts.slice(0, -1)) if (a.every(w => NPH_COLOR.test(w.toLowerCase()) || /^non/i.test(w))) a.push(...last.filter(isTy));   // "red or green creature"
  const read = alts.map(a => a.map(ccWord)); if (read.some(a => a.some(f => !f))) return null;
  if (alts.length > 1 && alts.every(a => /^non/i.test(a[0]) && a.length === 1) && !/\bor\b/i.test(t)) { const fs = read.flat(); return { test: c => fs.every(f => f(c)), other }; }   // "noncreature, nonland": both
  return { test: c => read.some(a => a.every(f => f(c))), other };
}
const ccMV = c => (isFaceDown(c) ? 0 : spellMV(c)), ccPT = c => { const m = /^(-?\d+)\/(-?\d+)$/.exec(String((cardInfo(c.name) || {}).pt || '')); return m ? { p: +m[1], t: +m[2] } : { p: 0, t: 0 }; };
const ccHasKw = (c, k) => !!kwLine(cardText(c) || '', k) || hasKw(c, k);
// what comes after "spells": who casts it, from where, and what else must be true of it. Each entry adds a test (spell, the permanent with the line) or a mark.
const CC_MORE = [
  [/^(?:that )?you (?:cast|control)(?! but)\b/i, (m, r) => { r.who = 'you'; }], [/^(?:that )?your opponents cast\b/i, (m, r) => { r.who = 'opp'; }],
  [/^from (?:your graveyard or from exile|exile or from your graveyard)\b/i, (m, r) => r.tests.push(c => !!(c.fromGy || c.fromExile))], [/^from your graveyard\b/i, (m, r) => r.tests.push(c => !!c.fromGy)], [/^from exile\b/i, (m, r) => r.tests.push(c => !!c.fromExile)],
  [/^from anywhere other than your hand\b/i, (m, r) => r.tests.push(c => !!(c.fromGy || c.fromExile || c.fromCmd))], [/^from your hand\b/i, (m, r) => r.tests.push(c => !(c.fromGy || c.fromExile || c.fromCmd))],
  [/^of the chosen type\b/i, (m, r) => r.tests.push((c, g) => { const ch = String((g && g.chosen) || '').toLowerCase(), ti = permTypeInfo(c); return !!ch && (ti.types.has(ch) || nphSub(ti, ch)); })],
  [/^of the chosen colou?r\b/i, (m, r) => r.tests.push((c, g) => { const ch = String((g && g.chosen) || '').toLowerCase(); return !!ch && NPH_COLOR.test(ch) && colorWordOk(ch, cardColorSet(c)); })],
  [/^with the chosen name\b/i, (m, r) => r.tests.push((c, g) => !!(g && g.chosen) && norm(String(g.chosen)) === norm(String(c.name).split(' // ')[0]))],
  [/^with toughness greater than (?:its|their) power\b/i, (m, r) => r.tests.push(c => { const x = ccPT(c); return permTypeInfo(c).types.has('creature') && x.t > x.p; })],
  [/^with (power|toughness|mana value) (\d+) or (greater|less|more|fewer)\b/i, (m, r) => { const n = +m[2], up = /greater|more/i.test(m[3]), k = m[1].toLowerCase(); r.tests.push(c => { if (k !== 'mana value' && !permTypeInfo(c).types.has('creature')) return false; const v = k === 'mana value' ? ccMV(c) : k === 'power' ? ccPT(c).p : ccPT(c).t; return up ? v >= n : v <= n; }); }],
  [/^with \{X\} in (?:its|their) mana costs?/i, (m, r) => r.tests.push(c => /\{X\}/.test((cardInfo(c.name) || {}).mc || ''))],
  [new RegExp('^with (' + NPH_KW + '|cycling|mutate|suspend|morph)\\b', 'i'), (m, r) => r.tests.push(c => ccHasKw(c, m[1].toLowerCase()))],
  [/^that ha(?:ve|s) an Adventure\b/i, (m, r) => r.tests.push(c => { const p = halfParent(c) || cardInfo(c.name) || {}; return p.kind === 'adventure' && !p.omen; })],
  [/^that shares? a creature type with (?:this creature|~)/i, (m, r) => r.tests.push((c, g) => { const a = permTypeInfo(c), b = permTypeInfo(g); return a.types.has('creature') && ((a.changeling && b.subs.size > 0) || (b.changeling && a.subs.size > 0) || [...a.subs].some(x => b.subs.has(x))); })],
  [/^that targets? (.+)$/i, (m, r) => { r.target = m[1].trim(); }],
  [/^that(?:'s| is| are|'re) (.+?)(?= this turn|$)/i, (m, r) => { const f = ccPhrase(m[1]); if (f) r.tests.push(f.test); else r.unread = m[0]; }],
  [/^each turn\b|^during each of your turns\b/i, () => {}], [/^this turn\b/i, (m, r) => { r.temp = true; }]
];
const CC_LINE = /^(.*?)\bcosts? ((?:\{[^}]+\})+)\s+(less|more) to cast\b(.*)$/i, CC_READ = new Map();
// One sentence -> { own, who, nth, tests, target, conds, dir, gen, syms, x, each, amount, after, only, temp, cmd, unread } or null when it isn't about what a spell costs to cast
function ccRead(s0, next) {
  const key = s0 + '|' + (next || ''); if (CC_READ.has(key)) return CC_READ.get(key); let r = null; try { r = ccRead0(s0, next || ''); } catch (e) { r = null; } if (CC_READ.size > 4000) CC_READ.clear(); CC_READ.set(key, r); return r;
}
const BARGAIN_CUT_RE = /^This spell costs \{(\d+)\} less to cast if it's bargained\.?$/i;   // v0.99.147 Hamlet Glutton, Johann's Stopgap, Ice Out (src/87-keywords-b1.js)
function ccRead0(s0, next) {
  let s = String(s0).replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/\.$/, ''), m; const r = { text: s, own: false, who: '', nth: 0, tests: [], target: '', conds: [], each: '', amount: '', temp: false, cmd: false, unread: '' };
  if (BARGAIN_CUT_RE.test(s)) return null;   // v0.99.147 part of the bargain choice (src/87-keywords-b1.js), applied as the total cost is worked out (601.2f)
  if (/^(?:When|Whenever|At)\b|^[^"]{0,80}?:\s|^[−+-]?\d+:|^(?:[IVX]+(?:, [IVX]+)*) —|^•/.test(s)) return null;
  const flavor = /^([A-Z][^.:{}"—]{1,40}) — (?=[A-Z])/.exec(s); if (flavor && !/^Max speed$/.test(flavor[1])) s = s.slice(flavor[0].length);   // an ability word or flavor word means nothing for the rules (207.2c-d)
  if (/\bspells? cast this way\b|\bspells? (?:an opponent|that player) casts?\b|^(?:Those|That)\b|\byou cast this way\b|^It \b/i.test(s.split(/\bcosts? \{/)[0])) return null;
  if ((m = /^Max speed — /.exec(s))) { r.conds.push('you have max speed'); s = s.slice(m[0].length); }
  if ((m = /^As long as (?:~|this \w+) is in the command zone or on the battlefield, /i.exec(s))) { r.cmd = true; s = s.slice(m[0].length); }
  while ((m = /^(?:As long as|If) (.+?), (?=(?:this|~|each|other|the|[a-z ]*spells?)\b)/i.exec(s))) { r.conds.push(m[1]); s = s.slice(m[0].length); }
  if ((m = /^During your turn, /i.exec(s))) { r.conds.push("it's your turn"); s = s.slice(m[0].length); } if ((m = /^During turns other than yours, /i.exec(s))) { r.conds.push("it's not your turn"); s = s.slice(m[0].length); }
  m = CC_LINE.exec(s); if (!m) return null; let subj = m[1].trim(), tail = m[4].trim(); r.dir = m[3].toLowerCase(); r.x = /\{X\}/i.test(m[2]);
  const sy = m[2].toUpperCase().match(/\{[^}]+\}/g); r.gen = sy.filter(x => /^\{\d+\}$/.test(x)).reduce((a, x) => a + +x.slice(1, -1), 0); r.syms = sy.filter(x => !/^\{(?:\d+|X)\}$/.test(x)).map(x => x.slice(1, -1)); r.only = /^This effect reduces only the amount of (?:colored|white|blue|black|red|green) mana you pay/i.test(next);
  if (/^(?:this spell|~|this card)$/i.test(subj)) r.own = true;
  else { const q = /^(?:The (first|second|third|next)\s+)?(.*?)\bspells?\b\s*(?:and (.*?)\bspells?\b\s*)?(.*)$/i.exec(subj); if (!q) return null; r.nth = { first: 1, second: 2, third: 3, next: -1 }[(q[1] || '').toLowerCase()] || 0;
    const f = ccPhrase(q[3] !== undefined ? `${q[2].trim()} or ${q[3].trim()}` : q[2]); if (!f) r.unread = `${q[2]}spells`.trim(); else { r.kind = f.test; r.other = f.other; } let rest = q[4].trim();
    for (let i = 0; rest && i < 8; i++) { const e = CC_MORE.map(([re, fn]) => [re.exec(rest), fn]).find(x => x[0]); if (!e) { r.unread = r.unread || rest; break; } e[1](e[0], r); rest = rest.slice(e[0][0].length).trim(); } }
  // after "less to cast": how many times, what X is, and when
  tail = tail.replace(/^(?:,?\s*and (?:can't be countered|can be cast as though (?:it|they) had flash))$/i, '');
  for (let i = 0; tail && i < 5; i++) {
    if ((m = /^this turn\b\s*/i.exec(tail))) r.temp = true; else if ((m = /^until your next turn\b\s*/i.exec(tail))) r.temp = true;
    else if ((m = /^for each target$/i.exec(tail))) r.each = 'target'; else if ((m = /^for each (.+)$/i.exec(tail)) && !/\bthis way\b/i.test(tail)) r.each = m[1].trim();
    else if ((m = /^,? ?where X is (.+)$/i.exec(tail))) r.amount = m[1].trim(); else if ((m = /^(?:if|as long as) (.+)$/i.exec(tail))) r.conds.push(m[1].trim());
    else if ((m = /^during your (turn|end step)$/i.exec(tail))) r.conds.push(/end/i.test(m[1]) ? "it's your end step" : "it's your turn"); else if ((m = /^except during its controller's turn$/i.exec(tail))) r.conds.push("it's not your turn"); else { r.unread = r.unread || tail; break; }
    tail = tail.slice(m[0].length).trim(); }
  if (/^other spell that player has cast this turn$/i.test(r.each)) return null;   // Damping Sphere: src/55 perSpellTaxAdj
  if (r.x && !r.amount) r.unread = r.unread || 'X'; return r;
}
// every such sentence in a card's text; "costs {2} less to cast if A and {2} less to cast if B" and "It also costs ..." are two
function ccLines(tx, name) {
  const out = []; if (!tx || !/\bcosts? \{[^}]+\}[^.]*(?:less|more) to cast/i.test(tx)) return out; const T = String(tx).replace(/\([^)]*\)/g, '').replace(/"[^"]*"/g, '').replace(selfNameRe(name || ''), '~');
  for (const raw of T.split('\n')) { const ss = raw.trim().split(/(?<=\.)\s+/); ss.forEach((s, i) => { if (!/\bcosts? \{/i.test(s)) return; s = s.replace(/^It also costs\b/i, 'This spell costs'); const two = /^(This spell costs? (?:\{[^}]+\})+ less to cast .+?) and ((?:\{[^}]+\})+ less to cast .+)$/i.exec(s); for (const x of two ? [two[1], 'This spell costs ' + two[2]] : [s]) { const r = ccRead(x, ss[i + 1]); if (r) out.push(r); } }); }
  return out;
}
// ---- targets (601.2c: chosen before the cost is worked out). true / false, or null when the app can't see it and you have to say
function ccTargetOk(phrase, c, g) {
  const ts = (c && c.targets) || []; if (!ts.length) return false; const said = c.tgtSays && c.tgtSays[phrase.toLowerCase()]; let unknown = false;
  for (const t of ts) { const v = ccOneTarget(phrase, t, g, c); if (v) return true; if (v === null) unknown = true; } return unknown ? (said === undefined ? null : said) : false;
}
function ccOneTarget(phrase, t, g, c) {
  const p = phrase.replace(/^(?:one or more|an?)\s+/i, '').trim(); let m; const f = t.id !== undefined && findCard(t.id), card = f && f.card;
  if (/^(?:this (?:creature|permanent|artifact)|~)$/i.test(p)) return !!g && t.id === g.id; if (/^enchanted (?:creature|permanent)$/i.test(p)) return !!g && t.id === g.att; if (/^(?:enchanted player|you|you or a permanent you control)$/i.test(p)) return null;
  if ((m = /^(.*?)\bspell(?: or ability)?\b(.*)$/i.exec(p))) { if (t.kind !== 'spell' && t.kind !== 'ability') return false; if (m[2].trim()) return null; const k = ccPhrase(m[1]), sp = state.stack.find(x => x.id === t.id); return !k || !sp ? null : !sp.ability && k.test(sp); }
  if ((m = /^(.*?)\bcards?\b(.*)$/i.exec(p))) { if (t.kind !== 'gy' || !card) return false; const gp = gyPhrase(m[1], m[2].replace(/ in (?:your|a) graveyard$/i, '')); return gp.unread ? null : gyPhraseOk(card, gp); }
  if (t.kind === 'player' || t.kind === 'gy' || t.kind === 'spell' || t.kind === 'ability') return false; const F = nphScan(' ' + p); if (!F || F.len < (' ' + p).length || F.unread) return null;
  if (t.kind === 'perm' && card) return (F.ctrl === 'opp' ? !!card.opp : F.ctrl === 'you' ? !card.opp : true) && nphMatch(card, F); if (F.ctrl === 'you') return false;
  const sp = parseTargetSpecs(cardText(c))[t.spec || 0], bare = F.alts.length === 1 && !F.alts[0].adj.length && !F.alts[0].subs.length && !F.quals.length; return bare && sp && (F.alts[0].nouns[0] === 'permanent' || (sp.types.length === 1 && sp.types[0] === F.alts[0].nouns[0])) ? true : null;   // something of your opponent's, which the app doesn't follow
}
// ---- how many, and when
const ccDiff = a => new Set(a).size, ccGy = p => { const f = ccPhrase(p); return f ? state.graveyard.filter(x => !x.token && f.test(x)).length : null; };
function ccCount(p0, c, g) {
  const p = String(p0).trim(); let m; const ts = (c && c.targets) || [], mv = x => (cardInfo(x.name) || {}).cmc || 0;
  if (/^target$/i.test(p)) return ts.length; if (/^(?:creature|permanent|player) it targets$/i.test(p)) return ts.filter(t => (/^player/i.test(p) ? t.kind === 'player' : t.kind === 'perm' || t.kind === 'opp')).length; if (/^target beyond the first$/i.test(p)) return Math.max(0, ts.length - 1);
  if (/^opponent you have$/i.test(p)) return 1; if (/^opponent you(?:'re attacking| attacked this turn)$/i.test(p)) return /attacked/i.test(p) ? (memCount('attacked') > 0 ? 1 : 0) : ((state.combat && state.combat.attackers) || []).length ? 1 : 0;
  if ((m = /^creature in your party$/i.exec(p))) return partySize(); if (/^(?:experience counter you have)$/i.test(p)) { const gs = state.gs || state; return gs.exp || state.exp || 0; }
  if ((m = /^(.+?) counters? (?:on|among) (?:this \w+|~|it)$/i.exec(p))) return counterCount(g || c, m[1].toLowerCase());
  if ((m = /^(creature|permanent|artifact|nonland permanent) that died this turn$/i.exec(p))) return memThisTurn('died', x => /perm/i.test(m[1]) || new RegExp('\\b' + m[1] + '\\b', 'i').test(x.type)).length; if (/^creature (?:that attacked this turn|you attacked with this turn)$/i.test(p)) return memCount('attacked');
  if (/^card you(?:'ve| have) drawn this turn$/i.test(p)) return memCount('drawn'); if (/^1 life you gained this turn$/i.test(p)) return memCount('gained'); if (/^other spell cast this turn$|^spell you've cast this turn$/i.test(p)) return ccCastBefore(c, () => true);
  if ((m = /^(.+?) spell you(?:'ve| have) cast this turn$/i.exec(p))) { const f = ccPhrase(m[1]); return f && ccCastBefore(c, f.test); } if ((m = /^(?:other )?(.+?)(?: you(?:'ve| have))? sacrificed this turn$/i.exec(p))) { const f = /^permanent$/i.test(m[1]) ? { test: () => true } : ccPhrase(m[1]); return f && memThisTurn('sacked').filter(x => /^permanent$/i.test(m[1]) || x.type.toLowerCase().split(/[\s—]+/).some(w => m[1].toLowerCase().split(/\s+(?:or|and\/or)\s+/).includes(w))).length; }
  if (/^spell your opponents have cast this turn$/i.test(p)) return 0; if (/\byour opponents? (?:controls?|have|has)\b|\ban opponent\b|\battacking you$/i.test(p)) return null;
  if (/^attacking creature(?: you control)?$/i.test(p)) return ((state.combat && state.combat.attackers) || []).length; if (/^card type among cards in your graveyard$/i.test(p)) { const r = countExpr(p, g); return r && r.n; } if (/^basic land type among lands you control$/i.test(p)) return domainCount();
  if ((m = /^different mana value among (.*?)cards in your graveyard$/i.exec(p))) { const f = ccPhrase(m[1]); return f && ccDiff(state.graveyard.filter(x => f.test(x)).map(mv)); } if (/^card with the same name as that spell in your graveyard$/i.test(p)) return state.graveyard.filter(x => x.name === c.name).length;
  if ((m = /^(.+?) you control and each (.+?) in your graveyard$/i.exec(p))) { const a = ccCount(m[1] + ' you control', c, g), b = ccGy(m[2]); return a === null || b === null ? null : a + b; } if ((m = /^(.*?)cards? you own in exile and in your graveyard$/i.exec(p))) { const f = ccPhrase(m[1]); return f && state.graveyard.concat(state.exile).filter(x => !x.token && f.test(x)).length; }
  if ((m = /^(.*?)cards? in your graveyard$/i.exec(p))) return ccGy(m[1]); if (/^creature type among creatures you control$/i.test(p)) return ccDiff(state.battlefield.filter(x => !x.opp && permTypeInfo(x).types.has('creature')).flatMap(x => [...permTypeInfo(x).subs]));
  if ((m = /^(.+?) you control with (?:an? )?([a-z0-9+/-]+) counters? on it$/i.exec(p))) { const F = nphScan(' ' + m[1] + ' you control'); return F ? state.battlefield.filter(x => !x.opp && nphMatch(x, F) && nphCounter(x, m[2].toLowerCase())).length : null; }
  const n = nphCount(ccCap(p), g || c); if (n !== undefined) return n; const r = countForEach(p, g || c); if (r !== null && r !== undefined) return r; const e = countExpr(p, g || c); return e ? e.n : null;
}
function ccAmount(t0, c, g) {
  const t = String(t0).trim(); let m; if ((m = /^(?:this creature|~|it|equipped creature)'s (power|toughness)$/i.exec(t))) { const x = /^equipped/i.test(t) ? state.battlefield.find(y => y.id === (g && g.att)) : g; if (!x) return 0; const pt = ptCalc(x); return Math.max(0, /power/i.test(m[1]) ? pt.p : pt.t); }
  if ((m = /^the (greatest|total) mana value of a commander you own on the battlefield or in the command zone$/i.exec(t))) { const cs = (state.command || []).concat(state.battlefield.filter(x => x.isCmd || x.commander)); return cs.reduce((a, x) => Math.max(a, (cardInfo(x.name) || {}).cmc || 0), 0); }
  if ((m = /^the number of (.+)$/i.exec(t)) && !/differently named/i.test(t)) { const n = ccCount(m[1].replace(/^cards in/i, 'card in'), c, g); if (n !== null) return n; } const r = countExpr(t, g || c); return r ? r.n : null;
}
function ccCond(t0, c, g) {
  const t = String(t0).trim().replace(/\.$/, ''); let m; if ((m = /^it targets (.+)$/i.exec(t))) return ccTargetOk(m[1], c, g); if ((m = /^it has ([a-z]+)$/i.exec(t))) return ccHasKw(c, m[1].toLowerCase()); if (/^it's your end step$/i.test(t)) return /end/i.test(String(state.phase === 'play' ? state.step || '' : state.phase || ''));
  let v = null; try { v = evalCond(t, g && g.id !== c.id ? g : c); } catch (e) { v = null; } return v === undefined ? null : v;
}
// the spells cast this turn before this one that fit: "the first creature spell you cast each turn" (601.2i)
function ccCastBefore(c, test) { const L = state.castTypes && state.castTypes.turn === state.turn ? state.castTypes.list : [], i = L.findIndex(x => x.id === (c && c.id)); return (i < 0 ? L : L.slice(0, i)).filter(x => { try { return test(x.c || { name: '', id: x.id }); } catch (e) { return false; } }).length; }
function partySize() { const K = ['cleric', 'rogue', 'warrior', 'wizard'], cs = state.battlefield.filter(x => !x.opp && permTypeInfo(x).types.has('creature')).map(x => { const ti = permTypeInfo(x); return K.filter(k => nphSub(ti, k)); }).filter(a => a.length); let best = 0;   // 700.8: up to one of each, and a creature counts for one of its types only
  const go = (i, used) => { best = Math.max(best, used.size); if (i >= cs.length || best === 4) return; go(i + 1, used); for (const k of cs[i]) if (!used.has(k)) go(i + 1, new Set(used).add(k)); }; go(0, new Set()); return best; }
// One read line for one spell: { src, dir, gen, syms, only, why } when it applies, { src, unread } when the app can't tell, null when it doesn't apply
function ccApply(r, c, g, src) {
  if (!r.own) { const mine = !g || !g.opp; if (r.who === 'you' ? !mine : r.who === 'opp' ? mine : false) return null; if (r.kind && !r.kind(c)) return null; if (r.other && g && g.id === c.id) return null; if (r.tests.some(f => !f(c, g))) return null; }
  if (r.unread) return r.own || r.kind ? { src, unread: r.text } : null; if (r.target) { const v = ccTargetOk(r.target, c, g); if (v === null) return { src, unread: r.text }; if (!v) return null; }
  for (const k of r.conds) { const v = ccCond(k, c, g); if (v === null) return { src, unread: r.text }; if (!v) return null; }
  if (r.nth > 0) { const all = x => (!r.kind || r.kind(x)) && r.tests.every(f => { try { return f(x, g); } catch (e) { return false; } }); if (ccCastBefore(c, all) !== r.nth - 1) return null; }
  let n = 1; if (r.each) { n = ccCount(r.each, c, g); if (n === null || n === undefined) return { src, unread: r.text }; } let x = 0; if (r.x) { x = r.fixedX !== undefined ? r.fixedX : ccAmount(r.amount, c, g); if (x === null || x === undefined) return { src, unread: r.text }; }
  if (n <= 0) return null; const gen = (r.gen + x) * n, syms = Array.from({ length: n }, () => r.syms).flat(); if (!gen && !syms.length) return null;
  return { src, dir: r.dir, gen, syms, only: r.only, why: `${src} ${r.dir === 'more' ? '+' : '−'}${gen ? `{${gen}}` : ''}${syms.map(q => `{${q}}`).join('')}${r.each ? ` (${n} × ${r.each.replace(/ you control$/, '')})` : r.amount ? ` (${r.amount})` : ''}` };
}
function costChanges(c) { return c && c.id != null ? renderMemo('cc:' + c.id + ':' + c.name + ':' + ((c.targets || []).length) + ':' + JSON.stringify(c.tgtSays || 0), () => costChangesRaw(c)) : costChangesRaw(c); }
function costChangesRaw(c) {
  const out = []; if (!state || !c) return out; const put = (r, g, src) => { const x = ccApply(r, c, g, src); if (x) out.push(x); };
  if (c.fromCmd && (c.cmdCasts || 0) > 0) out.push({ src: 'Commander tax (CR 903.8)', dir: 'more', gen: 2 * c.cmdCasts, syms: [], why: `Commander tax (CR 903.8) +{${2 * c.cmdCasts}}` });
  const own = cardText(c); for (const r of ccLines(own, c.name)) if (r.own) put(r, c, 'This spell'); const one = (n, why) => { if (n) out.push({ src: why, dir: 'less', gen: n, syms: [], why: `${why} −{${n}}` }); };
  const T = own.replace(/\([^)]*\)/g, ''); if (/^Undaunted\s*$/im.test(T)) one(1, 'Undaunted (1 opponent)');   // 702.125a
  for (const m of T.matchAll(/(?:^|, )affinity for ([a-z][a-z' -]*?)\s*(?=$|,)/gim)) { const n = nphCount(ccCap(m[1]) + ' you control', c); if (n === null || n === undefined) out.push({ src: 'Affinity', unread: `Affinity for ${m[1]}` }); else one(n, `Affinity for ${m[1]}`); }   // 702.41a
  for (const g of state.battlefield) for (const r of ccLines(cardText(g), g.name)) if (!r.own && !r.temp) put(r, g, g.name); for (const g of (state.emblems || [])) for (const r of ccLines(cardText(g), g.name)) if (!r.own && !r.temp) put(r, g, g.name || 'Emblem');
  for (const g of (state.command || [])) if (g.id !== c.id) for (const r of ccLines(cardText(g), g.name)) if (r.cmd) put(r, g, g.name);   // eminence (Ability word): it works from the command zone too
  for (const e of (state.costFx || [])) if (e.until === 'next' ? state.turn <= e.turn + 1 : e.turn === state.turn) { const g = findCard(e.srcId); put(ccFxRead(e), (g && g.card) || null, e.src); }
  for (const k of (state.costMods || [])) { const f = ccPhrase(k.subj); if (k.amt > 0 && f && f.test(c)) out.push({ src: k.label, dir: k.dir, gen: k.amt, syms: [], why: `${k.label} ${k.dir === 'more' ? '+' : '−'}{${k.amt}}` }); }
  for (const a of perSpellTaxAdj(c)) out.push({ src: a.src, dir: a.dir, gen: a.amt, syms: [], why: `${a.src} +{${a.amt}}` }); return out;
}
// The total: the costs to pay, plus increases, minus reductions, then what sets a minimum (601.2f). `mana` is the mana cost or alternative cost with every additional cost already added.
function costTotal(mana, ec) {
  let g = 0; const rest = []; for (const x of String(mana || '').toUpperCase().match(/\{[^}]+\}/g) || []) { if (/^\{\d+\}$/.test(x)) g += +x.slice(1, -1); else rest.push(x.slice(1, -1)); }
  g += ec.add || 0; rest.push(...(ec.addSyms || []));
  for (const q of ec.cutSyms || []) { let i = rest.indexOf(q.s); if (i < 0) i = rest.findIndex(x => x.includes('/') && x.split('/').includes(q.s)); if (i >= 0) rest.splice(i, 1); else if (!q.only) g--; }   // 118.7b-c; a hybrid symbol is announced as that colour first (601.2b)
  g = Math.max(0, g - (ec.cut || 0)); if (ec.tri) { const n = rest.filter(x => x !== 'X').length; if (g + n < 3) g = 3 - n; }
  if (ec.anyColor && !rest.includes('X')) { const keep = rest.filter(x => !/^(?:[WUBRGC]|[WUBRGC2]\/[WUBRGC])$/.test(x)), n = rest.length - keep.length; if (n) { g += n; rest.length = 0; rest.push(...keep); } }   // 609.4b "spend mana as though it were mana of any color"
  return (g ? `{${g}}` : '') + rest.map(x => `{${x}}`).join('');
}
// ---- effects that last: "The next instant or sorcery spell you cast this turn costs {2} less to cast.", "Spells you cast this turn cost {1} less to cast."
const CC_FX = /^(?:until your next turn, )?[^.:"]*\bspells?\b[^.:"]*\bcosts? (?:\{[^}]+\})+\s+(?:less|more) to cast\b[^.:"]*$/i;
function ccFxOption(tx, src, obj) {
  const m = CC_FX.exec(String(tx).trim().replace(/\.$/, '')); if (!m) return null; let s = m[0].trim(); const long = /\buntil your next turn\b/i.test(s); if (!long && !/\bthis turn\b/i.test(s)) return null; s = s.replace(/^until your next turn, (.)/i, (x, a) => a.toUpperCase()).replace(/,? until your next turn\b/i, '').replace(/\bthat player casts?\b/i, 'your opponents cast');
  const g = obj && obj.sourceId !== undefined ? (findCard(obj.sourceId) || {}).card : null, r0 = ccRead(s.replace(/ as this ability resolves\b/i, '')); if (!r0 || r0.own || r0.unread) return null;
  return { label: s.replace(/^./, x => x.toUpperCase()), run: next => { const r = { ...r0, temp: false }; if (r.x) { const v = ccAmount(r0.amount, { id: -1, name: '' }, g); if (v === null) { log(`${src}: the app can't work out X for "${s}"; add it under "Cost effects on the table"`); next(); return; } r.fixedX = v; }
    snap(); (state.costFx = (state.costFx || []).filter(e => state.turn <= e.turn + (e.until === 'next' ? 1 : 0))).push({ turn: state.turn, until: long ? 'next' : 'turn', line: s, fixedX: r.fixedX, srcId: g ? g.id : -1, src }); log(`${src}: ${s}${r.fixedX !== undefined ? ` (X is ${r.fixedX})` : ''}`); render(); next(); } };
}
function ccFxRead(e) { const r = ccRead(String(e.line).replace(/ as this ability resolves\b/i, '')); return { ...r, temp: false, fixedX: e.fixedX }; }
// a spell was cast: "the next spell" effects it used are over
function costFxUsed(c) { if (!state || !state.costFx || !state.costFx.length) return; state.costFx = state.costFx.filter(e => { const r = ccFxRead(e); if (r.nth !== -1) return true; const g = (findCard(e.srcId) || {}).card || null; return !((!r.kind || r.kind(c)) && r.tests.every(f => f(c, g))); }); }
// what you have to say before the cost can be worked out: is the opponent's creature you target tapped? (asked once, as you pay)
function costAsks(c) {
  const out = [], add = p => { if (ccTargetOk(p, c, null) === null && !out.includes(p)) out.push(p); }; for (const r of ccLines(cardText(c), c.name)) if (r.own) for (const k of r.conds) { const m = /^it targets (.+)$/i.exec(k); if (m) add(m[1]); } return out;
}
