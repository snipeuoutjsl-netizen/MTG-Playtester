// ---- v0.99.139 "target <what>": the whole phrase decides what can be chosen (CR 115.1, 601.2c). Found by the card-behaviour sweep (tests/behaviour.js):
// only the card type was read, so "target white creature", "target creature with power 3 or less", "target artifact, creature, or enchantment", "target
// Zombie" and "target artifact creature" offered the wrong things. One reader for permanents and one for cards in a graveyard:
//  - what it is:   types, subtypes ("Zombie"), supertypes, colours, and their "non" forms; "artifact creature" is both, "artifact or creature" is either
//  - lists:        "artifact, creature, or enchantment"; "nonartifact, nonblack creature" (both); "attacking or blocking creature" (either)
//  - with/without: power, toughness, mana value, keywords, counters;  that's: a colour, tapped, enchanted ...;  dealt damage / entered this turn
// A part it cannot check (with lesser power ...) is named in the target window instead of being skipped without a word.
const NPH_TYPES = new Set(['artifact', 'creature', 'enchantment', 'land', 'planeswalker', 'battle', 'permanent']);
const NPH_STATE = /^(?:tapped|untapped|attacking|blocking|blocked|unblocked|token|nontoken)$/;
const NPH_ADJ = /^(?:tapped|untapped|attacking|blocking|blocked|unblocked|token|nontoken|legendary|basic|snow|white|blue|black|red|green|colorless|multicolored|monocolored|historic|enchanted|equipped|modified|face-down|nonattacking|nonblocking|other|another)$/;
const NPH_COLOR = /^(?:white|blue|black|red|green|colorless|multicolored|monocolored)$/;
const NPH_KW = 'flying|first strike|double strike|deathtouch|haste|hexproof|indestructible|lifelink|menace|reach|trample|vigilance|shroud|fear|intimidate|shadow|horsemanship|skulk|defender|infect|wither|flash|banding|changeling|prowess|toxic|protection';
const nphSing = w => { const s = w.toLowerCase(); return NPH_TYPES.has(s) ? s : singularWord(s); };
function nphNon(w) { const m = /^non-?([a-z-]+)$/i.exec(w); if (!m) return null; const r = m[1].toLowerCase(); return NPH_TYPES.has(r) || /^(?:token|basic|legendary|snow|white|blue|black|red|green)$/.test(r) || massSubtype(r) ? r : null; }
// Reads the phrase right after "target". Returns { alts, quals, ctrl, text, len, unread }, or null when it does not begin with something on the battlefield (a spell, a card, a player).
function nphScan(rest) {
  const T = String(rest || ''); let pos = 0, commit = 0; const alts = []; let cur = { adj: [], nouns: [], subs: [], player: '' }, orNext = false;
  const has = a => a.nouns.length || a.subs.length || a.player || a.adj.some(g => g.length === 1 && (g[0] === 'token')), close = () => { if (has(cur)) alts.push(cur); cur = { adj: [], nouns: [], subs: [], player: '' }; orNext = false; };
  for (let guard = 0; guard < 40; guard++) {
    const m = /^\s*([A-Za-z][A-Za-z'-]*)/.exec(T.slice(pos)); if (!m) break;
    let raw = m[1], end = pos + m[0].length; const poss = /'s?$/.test(raw); if (poss) { end -= raw.length - raw.replace(/'s?$/, '').length; raw = raw.replace(/'s?$/, ''); }   // "target creature's power": the target is the creature
    const w = raw.toLowerCase(); let took = true;
    if (/^(?:cards?|spells?|abilit(?:y|ies)|planeswalker's)$/.test(w)) return null;
    if (/^(?:players?|opponents?)$/.test(w)) cur.player = w.startsWith('opp') ? 'opponent' : 'player';
    else if (NPH_ADJ.test(w) || /^tokens$/.test(w) || nphNon(w)) { if (has(cur) && !/^tokens?$/.test(w)) took = false; else { const a = w === 'tokens' ? 'token' : w; if (orNext && cur.adj.length) cur.adj[cur.adj.length - 1].push(a); else cur.adj.push([a]); orNext = false; } }
    else if (NPH_TYPES.has(nphSing(w))) { if (cur.player) took = false; else cur.nouns.push(nphSing(w)); }
    else if (/^[A-Z]/.test(raw) && massSubtype(singularWord(w))) { if (cur.player || cur.nouns.length) took = false; else cur.subs.push(singularWord(w)); }
    else took = false;
    if (!took) break;
    pos = end; if (has(cur)) commit = pos; if (poss) break;
    // a comma or "or": the next word must go on with the phrase, or the phrase ended before it
    const s = /^\s*,\s*(and\/or|or|and)?\s*|^\s+(and\/or|or)\s+/.exec(T.slice(pos)); if (!s || !s[0].trim()) continue;
    const nx = /^([A-Za-z][A-Za-z'-]*)/.exec(T.slice(pos + s[0].length)), nw = nx && nx[1].toLowerCase(), isOr = !!(s[1] || s[2]);
    if (!nw || !(NPH_ADJ.test(nw) || nphNon(nw) || NPH_TYPES.has(nphSing(nw)) || /^(?:players?|opponents?)$/.test(nw) || (/^[A-Z]/.test(nx[1]) && massSubtype(singularWord(nw))))) break;
    if (has(cur)) close(); else if (isOr) { if (cur.adj.length > 1) cur.adj = [cur.adj.flat()]; orNext = true; }   // "white, blue, or black creature"
    pos += s[0].length;
  }
  close(); if (!alts.length || !commit) return null;
  // "tapped artifact or creature": a state in front of the first noun is about every noun that has none of its own
  if (alts.length > 1) { const lead = alts[0].adj.filter(g => g.every(a => NPH_STATE.test(a) || NPH_COLOR.test(a))); for (const a of alts.slice(1)) if (!a.adj.length && !a.player) a.adj = lead.slice(); }
  let core = T.slice(0, commit); const out = { alts, quals: [], ctrl: 'any', text: core.trim(), core: core.trim(), len: commit, unread: '' };
  pos = commit; const take = re => { const m = re.exec(T.slice(pos)); if (m) { pos += m[0].length; return m; } return null; };
  for (let guard = 0; guard < 12; guard++) { let m;
    if ((m = take(/^\s+you (?:control|own)\b/i))) { out.ctrl = 'you'; continue; }
    if ((m = take(/^\s+(?:an opponent controls|you don't (?:control|own)|your opponents? controls?|opponents? controls?|an opponent owns|defending player controls|each opponent controls)\b/i))) { out.ctrl = 'opp'; continue; }
    if ((m = take(/^\s+of (?:their|your|an opponent's) choice\b/i))) continue;
    if ((m = take(/^\s+other than (?:~|this [a-z]+)(?![a-z'])/i))) { out.other = true; continue; }
    if ((m = take(/^\s+(?:that player controls|they control|that opponent controls|target (?:player|opponent) controls)\b/i))) continue;
    if ((m = take(/^\s+with (power or toughness|total power and toughness|power|toughness|mana value) (\d+)(?: or (less|greater|more))?(?=[\s.,;]|$)/i))) { out.quals.push({ k: m[1].toLowerCase(), n: +m[2], op: m[3] ? (/less/i.test(m[3]) ? 'le' : 'ge') : 'eq' }); continue; }
    if ((m = take(new RegExp('^\\s+(with|without) ((?:' + NPH_KW + ')(?:(?:, (?:or |and )?| or | and )(?:' + NPH_KW + '))*)(?=[\\s.,;]|$)', 'i')))) { out.quals.push({ k: 'kw', not: /out/i.test(m[1]), any: /\bor\b/i.test(m[2]), list: m[2].toLowerCase().split(/, (?:or |and )?| or | and /).map(x => x.trim()).filter(Boolean) }); continue; }
    if ((m = take(/^\s+with (?:a|an|one or more) ((?:[+-]\d\/[+-]\d|[a-z]+) )?counters? on (?:it|them)\b/i))) { out.quals.push({ k: 'counter', kind: (m[1] || '').trim().toLowerCase() }); continue; }
    if ((m = take(/^\s+that(?:'s| is| are|'re) (not )?(one or more colors|white|blue|black|red|green|colorless|multicolored|monocolored|tapped|untapped|attacking|enchanted|equipped|modified)(?: or (white|blue|black|red|green|equipped|enchanted|blocking))?\b/i))) { out.quals.push({ k: 'is', not: !!m[1], list: [m[2].toLowerCase(), m[3] && m[3].toLowerCase()].filter(Boolean) }); continue; }
    if ((m = take(/^\s+that(?:'s| is)(n't| not)? (?:an? )([A-Z][a-z-]+)(?: or (?:an? )?([A-Z][a-z-]+))?\b/)) && massSubtype(m[2].toLowerCase())) { out.quals.push({ k: 'sub', not: !!m[1], list: [m[2], m[3]].filter(Boolean).map(x => x.toLowerCase()) }); continue; }
    if ((m = take(/^\s+that (?:was|were|has been|have been) dealt damage this turn\b/i))) { out.quals.push({ k: 'damaged' }); continue; }
    if ((m = take(/^\s+that entered(?: the battlefield)?(?: under your control)? this turn\b/i))) { out.quals.push({ k: 'entered' }); continue; }
    break;
  }
  { const u = /^\s+(?:that|with|without|of|named|attached to|blocking|blocked by|other than|not|enchanted by)\b[^.,;]*?(?=\s+(?:to|gets?|gains?|and|until|onto|unless|if|then|deals?|can't|doesn't|loses?|becomes?|from|on)\b|[.,;]|$)/i.exec(T.slice(pos)); if (u) { out.unread = u[0].trim(); pos += u[0].length; } }
  out.len = pos; out.text = T.slice(0, pos).replace(/\s+/g, ' ').trim(); return out;
}
function nphAdjOk(c, w, ti) {
  const id = c.id, atk = () => !!(state.combat && (state.combat.attackers || []).includes(id)), blk = () => { const b = (state.combat && state.combat.blockers) || {}; const v = b[id]; return Array.isArray(v) ? v.length > 0 : !!v; };
  if (NPH_COLOR.test(w)) { const cs = nphColors(c); return w === 'monocolored' ? cs.size === 1 : colorWordOk(w, cs); }
  switch (w) {
    case 'tapped': return !!c.tapped; case 'untapped': return !c.tapped; case 'attacking': return atk(); case 'blocking': return !!c.blocking; case 'blocked': return atk() && blk(); case 'unblocked': return atk() && !blk();
    case 'face-down': return isFaceDown(c); case 'nonattacking': return !atk(); case 'nonblocking': return !c.blocking; case 'token': return !!c.token; case 'nontoken': return !c.token; case 'legendary': case 'basic': case 'snow': return ti.types.has(w) || new RegExp('\\b' + w + '\\b', 'i').test(permTypeLine(c));
    case 'historic': return ti.types.has('artifact') || /\bLegendary\b/i.test(permTypeLine(c)) || ti.subs.has('saga');
    case 'enchanted': return nphAttached(c, 'aura'); case 'equipped': return nphAttached(c, 'equipment'); case 'modified': return nphAttached(c, 'aura') || nphAttached(c, 'equipment') || nphCounter(c, '');
    case 'other': case 'another': return true;   // the source itself is left out by the caller (it knows which permanent that is)
    default: { const r = nphNon(w); if (!r) return true; if (NPH_TYPES.has(r)) return !ti.types.has(r); if (r === 'token') return !c.token; if (NPH_COLOR.test(r)) return !colorWordOk(r, nphColors(c)); if (/^(?:basic|legendary|snow)$/.test(r)) return !new RegExp('\\b' + r + '\\b', 'i').test(permTypeLine(c)); return !nphSub(ti, r); }
  }
}
function nphColors(c) { const ov = ovrOf(c); if (c.token || c.prototyped || (ov && ov.colors)) return cardColorSet(c); try { return new Set(effColors(c)); } catch (e) { return cardColorSet(c); } }
function nphSub(ti, w) { return ti.subs.has(w) || (ti.changeling && CREATURE_TYPES.some(x => x.toLowerCase() === w)); }
function nphAttached(c, sub) { return !!state && state.battlefield.some(a => a.att === c.id && permTypeInfo(a).subs.has(sub)); }
function nphCounter(c, kind) { const k = c.counters && typeof c.counters === 'object' ? c.counters : { plus: +c.counters || 0 }; if (kind === '+1/+1') return (k.plus || 0) > 0; if (kind === '-1/-1') return (k.minus || 0) > 0; if (kind) return (k[kind] || 0) > 0; return Object.entries(k).some(([a, v]) => a !== 'minusApplied' && typeof v === 'number' && v > 0) || (c.loyalty || 0) > 0; }
const nphCmp = (v, q) => (q.op === 'le' ? v <= q.n : q.op === 'ge' ? v >= q.n : v === q.n);
function nphQualOk(c, q, ti) {
  let ok = true;
  if (q.k === 'mana value') ok = nphCmp(isFaceDown(c) ? 0 : permMV(c), q);
  else if (/power|toughness/.test(q.k)) { const r = ptCalc(c); ok = !!r && (q.k === 'power' ? nphCmp(r.p, q) : q.k === 'toughness' ? nphCmp(r.t, q) : q.k === 'power or toughness' ? nphCmp(r.p, q) || nphCmp(r.t, q) : nphCmp(r.p + r.t, q)); }
  else if (q.k === 'kw') { const f = k => (k === 'protection' || k === 'toxic' ? new RegExp('\\b' + k + '\\b', 'i').test(cardText(c) || '') : hasKw(c, k)); ok = q.any ? q.list.some(f) : q.not ? q.list.some(f) : q.list.every(f); }
  else if (q.k === 'counter') ok = nphCounter(c, q.kind);
  else if (q.k === 'is') ok = q.list.some(w => (w === 'one or more colors' ? nphColors(c).size > 0 : nphAdjOk(c, w, ti)));
  else if (q.k === 'sub') ok = q.list.some(w => nphSub(ti, w));
  else if (q.k === 'damaged') ok = !!(c.dmgBy && c.dmgBy.turn === state.turn);
  else if (q.k === 'entered') ok = c.enteredTurn === state.turn;
  return q.not ? !ok : ok;
}
// Does this permanent fit the phrase? "artifact, enchantment, or creature with flying": flying (like power and toughness) is only about the creature.
function nphMatch(c, F) {
  const ti = permTypeInfo(c), creatureish = a => a.nouns.includes('creature') || a.nouns.includes('permanent') || (!a.nouns.length), some = F.alts.some(creatureish);
  return F.alts.some(a => !a.player && a.nouns.every(n => n === 'permanent' || ti.types.has(n)) && a.subs.every(s => nphSub(ti, s)) && a.adj.every(g => g.some(w => nphAdjOk(c, w, ti)))
    && F.quals.every(q => (/^(?:power|toughness|total|kw)/.test(q.k) && some && !creatureish(a) ? true : nphQualOk(c, q, ti))));
}
// "instant or sorcery card with mana value 3 or less": a card in a graveyard (or another zone). Returns { alts: [[words]], quals, unread }.
function gyPhrase(words, after) {
  const w = String(words || '').toLowerCase().replace(/\b(?:another|other)\b/g, ' ').replace(/\s+/g, ' ').trim(), alts = !w ? [[]] : w.split(/\s*,\s*(?:and\/or |or |and )?|\s+(?:and\/or|or)\s+/).map(x => x.trim().split(/\s+/).filter(Boolean)).filter(a => a.length), quals = []; let unread = '';
  if (alts.length > 1 && alts.slice(0, -1).every(a => a.length === 1 && (NPH_COLOR.test(a[0]) || /^non/.test(a[0]))) && alts[alts.length - 1].length > 1) { const tail = alts[alts.length - 1].slice(1); for (const a of alts.slice(0, -1)) a.push(...tail); }   // "white or blue creature card"
  let a = String(after || '').trim().replace(/\s+/g, ' '), m;
  while (a) { if ((m = /^with (power|toughness|mana value) (\d+)(?: or (less|greater|more))?\s*/i.exec(a))) quals.push({ k: m[1].toLowerCase(), n: +m[2], op: m[3] ? (/less/i.test(m[3]) ? 'le' : 'ge') : 'eq' }); else { unread = a; break; } a = a.slice(m[0].length); }
  return { alts, quals, unread };
}
function gyPhraseOk(card, g) {
  const t = frontType(card) || '', info = cardInfo(card.name) || {}, [pw, tf] = String(info.pt || '').split('/').map(Number);
  const one = w => { if (NPH_COLOR.test(w)) { const cs = cardColorSet(card); return w === 'monocolored' ? cs.size === 1 : colorWordOk(w, cs); } if (w === 'permanent') return !/\b(?:Instant|Sorcery)\b/.test(t); if (w === 'historic') return /\b(?:Legendary|Artifact|Saga)\b/.test(t);
    const n = /^non-?(.+)$/.exec(w); if (n) return !one(n[1]); return new RegExp('\\b' + singularWord(w).replace(/[^a-z'-]/g, '') + '\\b', 'i').test(t) || (massSubtype(w) && kwLine(info.tx, 'changeling')); };
  return g.alts.some(a => a.every(one)) && g.quals.every(q => nphCmp(q.k === 'mana value' ? mvOf(info) : q.k === 'power' ? pw : tf, q));
}
