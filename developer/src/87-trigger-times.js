// ---- v0.99.143 A card's own short name, and "that ability triggers an additional time" (CR 603.2d)
// 201.5c: the text of a legendary card may call it by a shortened version of its name. The text decides which part that is: "Dr. Crusher" (Dr. Beverly
// Crusher), "Karn" (Karn Liberated), "Captain Kirk" (Captain James T. Kirk), "General Kudro" (General Kudro of Drannith). A part that is a creature type, a
// keyword or part of another name ("Sliver creatures", "Marit Lage", "named Ajani's Pridemate") is not one.
const SN_TITLE = /^(?:Dr\.|Captain|Commander|Lieutenant|Ensign|Admiral|Doctor|Professor|Agent|Sergeant|Colonel|Major)$/;
const SN_NOT = /^(?:The|A|An|Flash|Haste|Mutagen|Treasure|Food|Clue|Storm|Station|Green|Blue|Red|White|Black|Cat|Will|When|Whenever|Each|Create|Put|Draw|Exile|Return|Target|You|Your|If|At)$/;
const SN_CACHE = new Map();
const snEsc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function selfShorts(full) {
  const f = String(full || '').split(' // ')[0]; if (SN_CACHE.has(f)) return SN_CACHE.get(f);
  const out = [], base = f.split(',')[0].trim(); if (f.includes(',')) out.push(base); else if (/^[A-Z][\w'’-]+ (?:the|of the) /.test(f)) out.push(f.split(' ')[0]);
  const info = cardInfo(f), W = base.split(' ');
  if (W.length > 1 && info && info.tx && /\bLegendary\b/.test(info.t || '')) {
    const tx = [f, ...out].sort((a, b) => b.length - a.length).reduce((t, s) => t.split(s).join('~'), String(info.tx)), cands = [];
    for (let i = W.length - 1; i > 0; i--) if (!/^(?:of|the|and|&|da|de)$/i.test(W[i - 1])) cands.push(W.slice(0, i).join(' '));
    if (W.length > 2 && SN_TITLE.test(W[0])) cands.push(W[0] + ' ' + W[W.length - 1]);
    for (const s of cands) {
      if (SN_NOT.test(s) || SN_TITLE.test(s) || CREATURE_TYPES.includes(s)) continue;
      if (new RegExp('(?<!\\b(?:named|the|of) )(?<![\\w\'’-])' + snEsc(s) + '(?![\\w-])(?! [A-Z])(?![\'’]s [A-Z])(?! planeswalker)').test(tx)) { out.push(s); break; }
    }
  }
  const r = out.filter(s => s.length > 2); if (info) SN_CACHE.set(f, r); return r;
}
// the part of a pattern that matches the card's full or short name; "a token named Ajani's Pridemate" and "Jace planeswalkers" are other things
function selfNamePart(full) { const f = String(full || '').split(' // ')[0], s = selfShorts(f); return '(?:' + [snEsc(f), ...s.map(x => '(?<!\\bnamed )' + snEsc(x) + '(?![\\w-]| planeswalker)')].join('|') + ')'; }

// ---- "triggers an additional time". Each line says whose ability it is, and often what must have made it trigger. Several such permanents add up (two
// Panharmonicons: three times); none of them affects another. The ability is not copied: it triggers that many times, so each one is chosen for separately.
const TT_LINE = /^(?:As long as ([^,]+), )?if (?:(.+?) causes )?a triggered ability of (.+?)(?: to trigger| triggers)(?: while ([^,]+))?, (?:that ability|it) triggers an additional time\.?$/i;
const TT_ROOM = /^Room abilities of dungeons you own trigger an additional time\.?$/i;
// "a Shaman or another Wizard you control", "an artifact or creature", "a creature you control with power 2 or less": alternatives, or null when a word is not understood
function ttPhrase(text) {
  let t = String(text || '').trim(); const notOwn = / you control but don't own$/i.test(t); if (notOwn) t = t.replace(/ but don't own$/i, '');
  const chosen = / of the chosen type$/i.test(t); if (chosen) t = t.replace(/ of the chosen type$/i, '');
  const you = /\byou control\b/i.test(t), out = [];
  for (const part of t.split(/ or (?=(?:an?|another) )/i)) {
    const m = /^(an?|another) (.+)$/i.exec(part.trim()); if (!m) return null; const other = /^another$/i.test(m[1]);
    if (/\bspell\b/i.test(m[2])) { const p = ccPhrase(m[2].replace(/ you control\b/i, '')); if (!p) return null; out.push({ spell: p.test }); continue; }
    const F = nphScan(m[2]); if (!F || F.unread || F.len < m[2].length || F.alts.some(a => a.player)) return null; out.push({ F, other });
  }
  return { out, you, chosen, notOwn };
}
const ttFits = (P, c, g) => !(P.you && c.opp) && !(P.notOwn && !c.notOwned) && !(P.chosen && !(g.chosen && (permTypeInfo(c).subs.has(String(g.chosen).toLowerCase()) || permTypeInfo(c).changeling))) && P.out.some(p => p.F && !(p.other && c.id === g.id) && nphMatch(c, p.F));
function ttCause(text) {
  const t = String(text).trim(); let m;
  if (/^you gaining life$/i.test(t)) return ev => ev === 'lifegain';
  if (/^a player drawing a card$/i.test(t)) return ev => ev === 'draw' || ev === 'oppdraw';
  if (/^turning a face-down permanent face up$/i.test(t)) return ev => ev === 'faceup';
  if (/^you casting or copying an instant or sorcery spell$/i.test(t)) return (ev, ctx) => (ev === 'cast' || ev === 'copyspell') && !!ctx.card && filterMatches('instant or sorcery spell', ctx.card);
  if (!(m = /^(.+?) (entering(?: or leaving)?(?: the battlefield)?|dying|attacking|dealing combat damage to a player|being dealt damage)$/i.exec(t))) return null;
  const P = ttPhrase(m[1]), how = m[2].toLowerCase(); if (!P) return null;
  const is = (c, g) => !!c && ttFits(P, c, g);
  if (how === 'attacking') return (ev, ctx, g) => ev === 'attack' && (ctx.cards || []).some(c => is(c, g));
  if (/^dealing/.test(how)) return (ev, ctx, g) => ev === 'combatdmg' && ctx.to !== 'creature' && is(ctx.card, g);
  if (/^being/.test(how)) return (ev, ctx, g) => ev === 'damaged' && is(ctx.card, g);
  if (how === 'dying') return (ev, ctx, g) => ttDying(ev, ctx) && is(ctx.card, g);
  const leave = /leaving/.test(how);
  return (ev, ctx, g) => (ev === 'etb' || ev === 'enters' || (leave && (ev === 'leaves' || ttDying(ev, ctx)))) && is(ctx.card, g);
}
// "dies", "is put into a graveyard from the battlefield" and "leaves the battlefield" (by dying) are all caused by its death; sacrificing is what made it die, not its death
let ttDied = null;
function ttDying(ev, ctx) { return ev === 'dies' || (ev === 'gyenter' && ctx.from === 'battlefield') || (ev === 'leaves' && !!ctx.card && ttDied === ctx.card.id); }
const TT_CACHE = new Map();
// what such a line says: { room } or { cond, cause, who }, or null when it is another line (or a part of it is not understood)
function ttRead(line) {
  const L = String(line || '').replace(/[’]/g, "'").replace(/\s*\([^)]*\)\s*$/, '').trim(); if (TT_CACHE.has(L)) return TT_CACHE.get(L);
  let r = null; const m = TT_LINE.exec(L);
  if (TT_ROOM.test(L)) r = { room: true };
  else if (m) {
    const w = m[3].trim(), cause = m[2] ? ttCause(m[2]) : () => true; let who = null, mt;
    if (/^equipped creature$/i.test(w)) who = (src, g) => g.att === src.id || (src._hostOf || []).includes(g.id);   // (as it dies, what was attached to it)
    else if (/^~ or an Equipment attached to it$/i.test(w)) who = (src, g) => src.id === g.id || (src.att === g.id && permTypeInfo(src).subs.has('equipment'));
    else if (/^~ or an emblem you own$/i.test(w)) who = (src, g) => src.id === g.id || (state.emblems || []).includes(src);
    else if ((mt = ttPhrase(w))) who = (src, g, sp) => (sp ? mt.out.some(p => p.spell && p.spell(src)) : !(state.emblems || []).includes(src) && ttFits(mt, src, g));
    if (who && cause) r = { cond: m[1] || m[4] || '', cause, who };
  }
  TT_CACHE.set(L, r); return r;
}
const TT_GIVES = /^(Equipped creature|Enchanted creature|Commander creatures you own) ha(?:s|ve) "(.+)"\.?$/i;   // the ability is the other permanent's
const ttHas = tx => /\btriggers? an additional time\b/i.test(tx || '');
// the lines in force now: [{ g, r }]. A permanent that left in the same event still counts (603.10a: Teysa Karlov and another creature dying together).
let ttGone = [];
function ttLines(ev) {
  const gone = /^(?:dies|leaves|gyenter|sacrificed)$/.test(ev || '') ? ttGone : [];
  const out = [], bf = state.battlefield.filter(c => !c.opp);
  for (const g of bf.concat(gone.filter(c => !bf.some(x => x.id === c.id)))) {
    const tx = cardText(g); if (!ttHas(tx)) continue;
    for (const raw of String(tx).replace(selfNameRe(selfNm(g)), '~').split('\n')) {
      if (!ttHas(raw)) continue; const q = TT_GIVES.exec(raw.trim().replace(/[“”]/g, '"'));
      const r = ttRead(q ? q[2] : raw.trim()), host = !q ? g : /^commander/i.test(q[1]) ? bf.find(c => (c.isCmd || c.commander) && permTypeInfo(c).types.has('creature')) : bf.find(c => c.id === g.att); if (r && host) out.push({ g: host, from: g, r });
    }
  }
  return out;
}
// how many more times the ability of `src` triggers because of this event; `names` gets the permanents that say so
function ttExtra(src, t, ev, ctx, names) {
  if (!state || !src || src.opp) return 0; const ls = ttLines(ev), links = state.battlefield.filter(c => c.tapped && c.ttLink && c.ttLink.id === src.id); if (!ls.length && !links.length) return 0;
  const sp = !!(t && t.ev === 'cast-self'), here = state.battlefield.some(c => c.id === src.id) || (state.emblems || []).includes(src), left = /^(?:dies|leaves|gyenter|sacrificed)$/.test(ev) && !(t && t.zone === 'graveyard');
  if (!sp && !here && !left) return 0;   // an ability of a card in a graveyard, hand or exile is not a permanent's
  let n = links.length; for (const c of links) names.push(c.name);
  for (const { g, from, r } of ls) {
    if (r.room) continue; let ok = false;
    try { ok = (!r.cond || ttCond(r.cond, g)) && r.who(src, g, sp) && !!r.cause(ev, ctx || {}, g); } catch (e) { ok = false; }
    if (ok) { n++; names.push(from.name); }
  }
  return n;
}
function ttCond(cond, g) { if (/^(?:~|it) is equipped$/i.test(cond)) return nphAttached(g, 'equipment'); return evalCond(cond, g) === true; }
const ttWhy = name => ` ${name}: it triggers an additional time (CR 603.2d).`;
// a triggered ability queued outside fireTrigger (a chapter, a Room door, exploit ...): as many times as it triggers
function ttPush(src, ev, ctx, obj) {
  if (!state) return; state.pendingTriggers.push(obj); const names = []; ttExtra(src, null, ev, ctx, names);
  for (const nm of names) state.pendingTriggers.push(Object.assign({}, obj, { why: (obj.why || '') + ttWhy(nm) }));
}
const ttRooms = () => (state ? ttLines().filter(x => x.r.room).map(x => x.from.name) : []);
// kept up to date by fireTrigger (src/04): what died, what left during this event, and "for as long as ~ remains tapped"
function ttNote(ev, ctx) {
  const c = ctx && ctx.card; if (ttGone.length && !(state && state.trigHold > 0)) ttGone = ttGone.filter(x => c && x.id === c.id);
  if (!c) return;
  if (ev === 'dies') ttDied = c.id; else if ((ev === 'etb' || ev === 'enters') && ttDied === c.id) ttDied = null;
  if ((ev === 'dies' || ev === 'leaves') && ttHas(cardText(c)) && !ttGone.some(x => x.id === c.id)) ttGone.push(c);
  if ((ev === 'untapped' || ev === 'leaves') && c.ttLink) delete c.ttLink;
}
// "Whenever ~ is dealt damage, it deals that much damage to any target", "Whenever you gain life, draw that many cards": the number is the event's, and it is known as the
// ability triggers. Only where the sentence has no other amount before it ("discard any number of cards, then draw that many"), and not for "one or more", where the app sees each part by itself.
const TT_NW = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
function ttAmount(t, ev, ctx) {
  const tx = t.effect, n = ctx && ctx.amount; if (!/\bthat (?:much|many)\b/i.test(tx || '') || !(n > 0) || t.batch || !/^(?:damaged|combatdmg|lifegain|lifeloss|opplifeloss)$/.test(ev) || /\bexcess\b|\bone or more\b/i.test(t.cond || '')) return tx;
  const k = tx.search(/\.(?:\s|$)/), first = k < 0 ? tx : tx.slice(0, k), rest = k < 0 ? '' : tx.slice(k), before = first.slice(0, first.search(/\bthat (?:much|many)\b/i));
  if (/\b(?:any number|pay|discards?|sacrifices?|roll|reveals?|chooses?|\d+|X)\b/i.test(before)) return tx;
  return first.replace(/\bthat much (damage|life)\b/gi, n + ' $1').replace(/\bthat many\b/gi, TT_NW[n] || String(n)) + rest;
}
// "Whenever a creature you control attacks, it gets +2/+2", "Whenever another creature you control enters, put a +1/+1 counter on that creature", "Whenever equipped creature
// deals combat damage, put a +1/+1 counter on it": "it" is the creature the event was about, not the permanent with the ability (608.2c). The sentence is then read as that creature's.
// Whole effects read here (effectOptions asks first). Each returns its one option, or null.
function ttWhole(tx, obj) {
  const t = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').trim(), src = obj.sourceName || 'It'; let m;
  const one = (label, fn) => [{ full: true, label, fn }], here = id => { const f = findCard(id); return f && f.zone === 'battlefield' ? f.card : null; };
  // Shared Animosity
  if (obj._it && (m = /^it gets \+(\d+)\/\+(\d+) until end of turn for each other attacking creature that shares a creature type with it\.?$/i.exec(t))) return one(src + ' gets +' + m[1] + '/+' + m[2] + ' for each other attacking creature that shares a creature type with it', () => {
    const me = here(obj.sourceId); if (!me) return;
    const ty = c => { const ti = permTypeInfo(c); return { all: ti.changeling, set: new Set([...ti.subs].filter(x => CREATURE_TYPES.some(q => q.toLowerCase() === x))) }; }, a = ty(me);
    const n = ((state.combat && state.combat.attackers) || []).filter(id => id !== me.id).map(id => state.battlefield.find(c => c.id === id)).filter(c => { if (!c) return false; const b = ty(c); return (a.all && (b.all || b.set.size > 0)) || (b.all && a.set.size > 0) || [...a.set].some(x => b.set.has(x)); }).length;
    snap(); log(src + ': ' + n + ' other attacking creature' + (n === 1 ? ' shares' : 's share') + ' a creature type with it'); if (n) addTempPT(me.id, n * +m[1], n * +m[2], { srcName: src }); render(); });
  // Juniper Order Ranger: one on the creature that entered, one on itself
  if (obj.otherId != null && (m = new RegExp('^put ' + PLS_N + ' \\+1/\\+1 counters? on that creature and ' + PLS_N + ' \\+1/\\+1 counters? on (?:~|this creature|' + selfNamePart(obj.sourceName) + ')\\.?$', 'i').exec(t))) { const p = wnum(m[1]), q = wnum(m[2]);
    return one('Put ' + plsS(p, '+1/+1 counter') + ' on that creature and ' + plsS(q, '+1/+1 counter') + ' on ' + src, () => { snap(); simultaneously(() => { if (here(obj.otherId)) addCounter(obj.otherId, p, 'plus'); if (here(obj.sourceId)) addCounter(obj.sourceId, q, 'plus'); }); render(); }); }
  // Lwaxana Troi
  if (/^(?:Choose another target creature you control\. )?For as long as (?:~|this \w+|.{3,40}?) remains tapped, if a triggered ability of that creature triggers, that ability triggers an additional time\.?$/i.test(t)) { const g = (obj._all || obj.targets || []).find(x => x.kind === 'perm');
    return one('Triggered abilities of ' + (g ? g.name : 'that creature') + ' trigger an additional time for as long as ' + src + ' stays tapped', () => { const me = here(obj.sourceId); if (!me || !me.tapped || !g) { log(src + ': it is no longer tapped, so nothing happens'); return; } snap(); me.ttLink = { id: g.id }; log(src + ': triggered abilities of ' + g.name + ' trigger an additional time for as long as ' + src + ' stays tapped'); render(); }); }
  return null;
}
const TT_IT = /^(?:you may )?(?:put [^.]*?\bcounters? on (?:it|that creature)(?![\w'’])|(?:it|that creature) (?:gets|gains|loses|deals)\b)/i;
function ttIt(tx, obj) {
  { const w = ttWhole(tx, obj); if (w) return w; }
  const t = String(tx || '').trim(); if (obj.otherId === obj.sourceId || !TT_IT.test(t) || /~|\bthis (?:creature|permanent|artifact|enchantment|aura|equipment|land|planeswalker|vehicle)\b/i.test(t.replace(/\([^)]*\)/g, ''))) return null;
  if (/^[^.]*\btarget\b[^.]*\b(?:it|that creature)\b/i.test(t)) return null;
  const f = findCard(obj.otherId); if (f && f.zone === 'stack') return null; const nm = f ? f.card.name : 'that creature';
  if ((!f || f.zone !== 'battlefield') && !/^(?:it|that creature) deals\b/i.test(t)) return [{ full: true, label: nm + ' is no longer on the battlefield, so nothing happens to it', fn: () => log((obj.sourceName || 'The ability') + ': ' + nm + ' is no longer on the battlefield') }];
  if (!f) return null;
  const own = nm.split(' // ')[0], pow = Math.max(0, powerOf(f.card).n || 0), k = t.search(/\b(?:it|that creature)\b/i);
  return effectOptions(t.slice(0, k) + t.slice(k).replace(/^that creature/i, w => (w[0] === 'T' ? 'It' : 'it')).replace(/^it deals damage equal to its power to\b/i, 'It deals ' + pow + ' damage to'), Object.assign({}, obj, { _it: true, sourceId: f.card.id, sourceName: own }));
}
// Storied (CR 702.195): once you control three or more artifacts, Sagas and/or legendary permanents, you have an enduring story for the rest of the game
function storyCheck() {
  if (!state || state.enduring || state.phase !== 'play') return;
  const g = state.battlefield.find(c => !c.opp && kwLine(cardText(c) || '', 'storied')); if (!g) return;
  const n = state.battlefield.filter(c => { if (c.opp) return false; const ti = permTypeInfo(c); return ti.types.has('artifact') || ti.subs.has('saga') || /\bLegendary\b/i.test(permTypeLine(c)); }).length;
  if (n >= 3) { state.enduring = true; log(`${g.name}: storied. You have an enduring story for the rest of the game (CR 702.195a)`); toast('You have an enduring story', `${g.name}: you control three or more artifacts, Sagas and legendary permanents. It lasts for the rest of the game.`); render(); }
}
// Anchor words (CR 614.12c): "As ~ enters, choose Khans or Dragons." Only the ability after the word you chose is in its text.
const ANCHOR_RE = /^As .{2,60}? enters(?: the battlefield)?, choose ([A-Z][\w' -]*?) or ([A-Z][\w' -]*?)\.?$/m;
function anchorWords(c) { const m = ANCHOR_RE.exec(cardTextRaw(c) || ''); return m && new RegExp('^• ' + snEsc(m[1]) + ' — ', 'm').test(cardTextRaw(c)) ? [m[1], m[2]] : null; }
const anchorSplit = tx => /^• [A-Z][\w' -]* — /m.test(tx || '') && ANCHOR_RE.test(tx);
const anchorLines = tx => (anchorSplit(tx) ? tx.replace(/^• [A-Z][\w' -]*? — /gm, '') : tx);   // for the card reader: two separate abilities
function anchorText(c, tx) {
  if (!anchorSplit(tx)) return tx; if (!state || !state.battlefield.includes(c)) return anchorLines(tx); const ws = anchorWords(c); if (!ws) return tx;
  return tx.split('\n').map(l => { const m = /^• ([A-Z][\w' -]*?) — (.+)$/.exec(l.trim()); return m && ws.includes(m[1]) ? (norm(c.chosen || '') === norm(m[1]) ? m[2] : null) : l; }).filter(l => l !== null).join('\n');
}
// "Put a loyalty counter on ~." (Ajani Resolute), and Lwaxana Troi's link to the creature it chose
PLS_GAP.push(
  { re: new RegExp('^put ' + PLS_N + ' loyalty counters? on (?:~|it|this planeswalker)$', 'i'), make: (m, src, obj) => { const n = wnum(m[1]); return { label: `Put ${plsS(n, 'loyalty counter')} on ${src}`, run: next => { const f = findCard(obj.sourceId); if (f && f.zone === 'battlefield') { addCounter(f.card.id, n, 'loyalty'); render(); flushTriggers(); } else log(`${src} is no longer on the battlefield`); next(); } }; } },
);
