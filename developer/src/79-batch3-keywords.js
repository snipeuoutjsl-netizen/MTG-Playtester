// ---- v0.99.116 Keyword batch 3 (part 1). Each keyword is read from the keyword itself (never from its reminder text) and does what the
// Comprehensive Rules (effective November 6, 2026) say it means:
//  Living weapon (702.92a, a triggered ability): "When this Equipment enters, create a 0/0 black Phyrexian Germ creature token, then attach this
//    Equipment to it."
//  Afterlife N (702.135a, a triggered ability): "When this permanent is put into a graveyard from the battlefield, create N 1/1 white and black Spirit
//    creature tokens with flying." Each instance triggers separately (702.135b).
//  Riot (702.136a, a static ability): "You may have this permanent enter with an additional +1/+1 counter on it. If you don't, it gains haste."
//    The choice is made as it enters; nothing uses the stack. Each instance works separately (702.136b).
//  Backup N (702.165a, a triggered ability): "When this creature enters, put N +1/+1 counters on target creature. If that's another creature, it also
//    gains the non-backup abilities of this creature printed below this one until end of turn." Only printed abilities are granted (702.165c); a copy
//    keeps the printed order (702.165b).
//  Level up [cost] (702.87a, an activated ability): "[Cost]: Put a level counter on this permanent. Activate only as a sorcery." A leveler (711.2a-b)
//    has the base power and toughness and the abilities of the LEVEL striation its level counters reach; abilities before the first level symbol
//    always apply (711.4); with fewer level counters than the first N1, and in every other zone, it has its uppermost power/toughness (711.5-711.6).
//  Reconfigure [cost] (702.151a, two activated abilities): "[Cost]: Attach this permanent to another target creature you control. Activate only as a
//    sorcery" and "[Cost]: Unattach this permanent. Activate only if this permanent is attached to a creature and only as a sorcery." Attached to
//    another creature, the Equipment stops being a creature until it becomes unattached (702.151b).
//  Craft with [materials] [cost] (702.167a, an activated ability): "[Cost], Exile this permanent, Exile [materials] from among permanents you control
//    and/or cards in your graveyard: Return this card to the battlefield transformed under its owner's control. Activate only as a sorcery." The
//    permanent itself is exiled by "Exile this permanent", so it is never one of its own materials. Materials named by a type or subtype without the
//    word "card" are permanents or graveyard cards of it (702.167b); "cards" are cards in your graveyard (109.2).
KW_TRIGGERS.push(
  { cr: '702.92', kw: 'living weapon', ev: 'etb-self', cond: 'Living weapon: when this Equipment enters', text: 'When this Equipment enters, create a 0/0 black Phyrexian Germ creature token, then attach this Equipment to it.' },
  { cr: '702.135', kw: 'afterlife', ev: 'dies-self', cond: 'Afterlife: when this permanent is put into a graveyard from the battlefield', text: 'When this permanent is put into a graveyard from the battlefield, create N 1/1 white and black Spirit creature tokens with flying.' },
  { cr: '702.165', kw: 'backup', ev: 'etb-self', cond: 'Backup: when this creature enters', text: 'When this creature enters, put N +1/+1 counters on target creature. If that\'s another creature, it also gains the non-backup abilities of this creature printed below this one until end of turn.' }
);
// Living weapon: the Germ is created even if the Equipment has left the battlefield; it is attached only if the Equipment is still there.
KW_EFFECTS['living weapon'] = obj => [{ full: true, label: 'Create a 0/0 black Phyrexian Germ creature token, then attach this Equipment to it', fn: () => {
  const f = findCard(obj.sourceId), eq = f && f.zone === 'battlefield' ? f.card : null;
  if (eq) { livingWeapon(eq); return; }
  const g = newCard('Phyrexian Germ', { token: true, tk: { pt: '0/0', subs: ['phyrexian', 'germ'], col: ['B'], tx: '', types: ['Creature'], type: 'Token Creature — Phyrexian Germ', legendary: false } });
  g.id = state.nextId++; enterBattlefield(g, { from: 'effect', logMsg: `${obj.sourceName}: living weapon created a 0/0 black Phyrexian Germ token; ${obj.sourceName} is no longer on the battlefield, so nothing is attached` }); render(); } }];
const SPIRIT_AFTERLIFE = { name: 'Spirit', pt: '1/1', col: ['W', 'B'], types: ['Creature'], subs: ['spirit'], tx: 'Flying', type: 'Token Creature — Spirit' };
KW_EFFECTS['afterlife'] = obj => { const n = obj.n || 1; return [{ full: true, label: `Create ${n === 1 ? 'a' : n} 1/1 white and black Spirit creature token${n === 1 ? '' : 's'} with flying`, fn: () => makeTokensFromDef(SPIRIT_AFTERLIFE, n, `${obj.sourceName} (afterlife ${n})`) }]; };

// ---- Riot (a static ability: the choice is part of entering, like a shock land's life payment). Each instance works separately (702.136b):
// printed ones, one given by another permanent ("Other Spiders you control have riot"), and one an effect gave it.
function riotCount(c) {
  if (!c) return 0; let n = kwItems(cardText(c)).filter(it => /^riot$/i.test(it.trim())).length;
  if (kwGrant(c, 'riot')) n++; if (state && state.fx) n += state.fx.filter(e => e.kind === 'kw' && e.targetId === c.id && e.kw === 'riot').length;
  return n;
}
function openRiotChoice(id) {
  const f = findCard(id); if (!f || f.zone !== 'battlefield') { if (state.pendingTriggers.length) resolvePendingTrigger(); return; }
  const c = f.card, m = modal(`${c.name}: riot`, { width: 480, sticky: true, noClose: true });
  m.body.append(h('div', { class: 'psub', text: `Riot (rule 702.136a): you may have ${c.name} enter with an additional +1/+1 counter on it. If you don't, it gains haste. This is part of it entering, so it does not use the stack.` }));
  const done = () => { m.close(); render(); if (state.pendingTriggers.length) resolvePendingTrigger(); };
  m.foot.append(
    h('button', { text: 'Enter with a +1/+1 counter', onclick: () => { addCounter(c.id, 1, 'plus'); log(`${c.name}: riot, entered with a +1/+1 counter`); done(); } }),
    h('button', { class: 'primary', text: 'It gains haste', onclick: () => { addKwFx(c.id, 'haste', { until: 'manual', srcName: `${c.name} (riot)` }); log(`${c.name}: riot, it gains haste`); done(); } }));
}

// ---- Backup
// The non-backup abilities printed below the backup ability (702.165a): the printed text only, never abilities it gained (702.165c); a token
// copy has the same printed text in the same order (702.165b).
function backupLines(c) {
  const tx = !c ? '' : c.token ? (c.tk && c.tk.tx) || '' : ((cardInfo(c.faceOf || c.name) || {}).tx || ''); if (!tx) return [];
  const lines = String(tx).split('\n').map(l => l.replace(/\s*\([^)]*\)/g, '').trim()), at = lines.findIndex(l => /^backup \d+\b/i.test(l));
  return at < 0 ? [] : lines.slice(at + 1).filter(l => l && !/^backup \d+\b/i.test(l));
}
// A line that is only keywords ("Flying, first strike, lifelink") gives each keyword; any other line is granted as rules text until end of turn.
const kwOnlyLine = l => !/[.:"]/.test(l) && l.split(/,\s*/).every(k => GRANTABLE.includes(k.trim().toLowerCase()));
function grantUntilEot(id, lines, src) {
  for (const l of lines) {
    if (kwOnlyLine(l)) { for (const k of l.split(/,\s*/)) addKwFx(id, k.trim().toLowerCase(), { until: 'eot', srcName: src }); continue; }
    const f = findCard(id); if (!f || f.zone !== 'battlefield') return;
    snap(); addFx({ kind: 'text', targetId: id, text: l, srcName: src, until: 'eot' }); log(`${f.card.name} gains "${l}" until end of turn (${src})`);
  }
  render();
}
KW_EFFECTS['backup'] = obj => {
  const n = obj.n || 1, src = obj.sourceName, f = findCard(obj.sourceId), lines = backupLines(f ? f.card : null);
  const what = lines.join('; '), cn = `${n === 1 ? 'a' : n} +1/+1 counter${n === 1 ? '' : 's'}`;
  const tg = (obj.targets || [])[0];   // the target was chosen as the ability was put on the stack
  if (!tg) return [{ full: true, label: 'Backup has no target: nothing happens', fn: () => log(`${src}: backup had no target`) }];
  if (tg.kind !== 'perm') return [{ full: true, label: `${tg.name}: at the real table it gets ${cn}${what ? ` and gains ${what} until end of turn` : ''}`, fn: () => log(`${src}: backup ${n} on a creature your opponent controls (done at the real table)`) }];
  return [{ full: true, label: `Put ${cn} on ${tg.name}${tg.id !== obj.sourceId && what ? `; it gains ${what} until end of turn` : ''}`, fn: () => {
    const t = findCard(tg.id); if (!t || t.zone !== 'battlefield') { log(`${src}: the target is gone, backup does nothing`); return; }
    addCounter(t.card.id, n, 'plus'); log(`${src}: backup ${n} on ${t.card.name}`);
    if (t.card.id !== obj.sourceId && lines.length) grantUntilEot(t.card.id, lines, `${src} (backup)`);
  } }];
};
// Rules text granted until end of turn (backup): read as part of the permanent's text while the effect lasts.
function fxTextGrants(c) {
  if (!state || !state.fx || !state.fx.length || !c) return '';
  const g = state.fx.filter(e => e.kind === 'text' && e.targetId === c.id).map(e => e.text); return g.length ? g.join('\n') : '';
}

// ---- Level up / levelers (CR 711)
const LEVEL_LINE_RE = /^LEVEL (\d+)(?:-(\d+)|\+)$/;
function levelerSections(c) {
  const i = c && !c.token ? cardInfo(c.name) : null, tx = i && i.tx; if (!tx || !/^LEVEL \d+(?:-\d+|\+)$/m.test(tx)) return null;
  const secs = []; let cur = null;
  for (const raw of String(tx).split('\n')) { const line = raw.trim(), m = LEVEL_LINE_RE.exec(line);
    if (m) { cur = { lo: +m[1], hi: m[2] ? +m[2] : Infinity, pt: '', lines: [] }; secs.push(cur); continue; }
    if (cur && !cur.pt && !cur.lines.length && /^[\d*+-]+\/[\d*+-]+$/.test(line)) { cur.pt = line; continue; }
    if (cur) cur.lines.push(raw); }
  return secs.length ? { secs, printed: String(tx).split('\n').length } : null;
}
const levelOf = c => counterCount(c, 'level');
const levelerSection = c => { const st = levelerSections(c); if (!st) return null; const lv = levelOf(c); return { st, sec: st.secs.find(s => lv >= s.lo && lv <= s.hi) || null }; };
function levelerText(c, txt) {   // the printed lines above the first LEVEL line always count; a section's lines only while its level is reached
  if (!txt || !c || c.token || !/^LEVEL \d/m.test(txt)) return txt; const ls = levelerSection(c); if (!ls) return txt;
  const out = []; let cur = null, n = 0;
  for (const raw of String(txt).split('\n')) {
    n++; if (n > ls.st.printed) { out.push(raw); continue; }   // text it gained after the printed lines
    const m = LEVEL_LINE_RE.exec(raw.trim()); if (m) { cur = ls.st.secs.find(s => s.lo === +m[1]) || null; continue; }
    if (!cur) { out.push(raw); continue; }
    if (cur === ls.sec && raw.trim() !== cur.pt) out.push(raw);
  }
  return out.join('\n');
}
function levelerPT(c) { if (!c || c.token || !state) return ''; const ls = levelerSection(c); return ls && ls.sec ? ls.sec.pt : ''; }

// ---- Craft: every materials wording printed on a real Craft card is read as the rules say
const CRAFT_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
const CRAFT_CARD_TYPES = ['artifact', 'battle', 'creature', 'enchantment', 'instant', 'kindred', 'land', 'planeswalker', 'sorcery'];
const craftSing = w => w.replace(/ies$/, 'y').replace(/(?<!s)s$/, '');
const isCreatureTypeWord = w => CREATURE_TYPES.some(x => x.toLowerCase() === w);
function craftIs(x, w) {   // a card type or a subtype; a changeling has every creature type (CR 702.73a)
  const ti = permTypeInfo(x); if (ti.types.has(w) || ti.subs.has(w)) return true;
  return isCreatureTypeWord(w) && (ti.changeling || /\bchangeling\b/i.test(String(cardText(x) || '').replace(/\([^)]*\)/g, '')));
}
// "nonlands with activated abilities": an activated ability is written "[Cost]: [Effect]" (CR 602.1), mana abilities included. The keyword abilities
// rule 702 defines as activated abilities count too, also where no colon is printed: equip (702.6a), cycling and typecycling (702.29a), ninjutsu
// (702.49a), transmute (702.53a), forecast (702.57a), aura swap (702.65a), fortify (702.67a), transfigure (702.71a), reinforce (702.77a), unearth
// (702.84a), level up (702.87a), scavenge (702.97a), outlast (702.107a), crew (702.122a), embalm (702.128a), eternalize (702.129a), encore (702.141a),
// reconfigure (702.151a), craft (702.167a), saddle (702.171a), station (702.184a); the keywords of 702.142, 702.177 and 702.193 mark a "[Cost]: [Effect]"
// line, which the colon test already finds.
const KW_ACTIVATED = /^(?:equip|fortify|reconfigure|level up|crew|saddle|outlast|(?:commander )?ninjutsu|transmute|forecast|aura swap|scavenge|unearth|embalm|eternalize|encore|reinforce|transfigure|craft with|station|(?:\w+ )?\w*cycling)\b/i;
function hasActivatedAbility(x) {
  for (const raw of String(cardText(x) || '').split('\n')) { const l = raw.replace(/"[^"]*"/g, '').replace(/\([^)]*\)/g, '').trim(); if (!l) continue;
    if (KW_ACTIVATED.test(l) || /^(?:boast\s*—\s*)?[^:]+:/.test(l) && !/^(?:When|Whenever|At)\b/i.test(l) && !/^LEVEL\b/.test(l)) return true; }
  return false;
}
function craftAssign(words, cards) {   // each card counts as one of the named types, each type is used once
  if (!words.length) return !cards.length; const [w, ...rest] = words;
  return cards.some((c, i) => craftIs(c, w) && craftAssign(rest, cards.filter((_, j) => j !== i)));
}
function craftSpec(mat) {
  const m0 = String(mat || '').trim(), low = m0.toLowerCase(), num = w => CRAFT_NUM[w] || parseInt(w, 10) || 1; let m;
  const typed = (n, exact, w) => ({ min: n, max: exact ? n : 99, test: x => craftIs(x, w), ok: p => (exact ? p.length === n : p.length >= n) && p.every(x => craftIs(x, w)), need: m0 });
  if (low === 'one or more') return { min: 1, max: 99, test: () => true, ok: p => p.length >= 1, need: 'one or more' };
  if ((m = /^(one|two|three|four|five|six|\d+) that share a card type$/.exec(low))) { const n = num(m[1]); return { min: n, max: n, test: () => true, need: m0,
    ok: p => p.length === n && CRAFT_CARD_TYPES.some(t => p.every(x => permTypeInfo(x).types.has(t))) }; }
  if (/^(?:an? [a-z]+, )+(?:and )?an? [a-z]+$/.test(low)) { const ws = [...low.matchAll(/\ban? ([a-z]+)/g)].map(x => craftSing(x[1]));
    return { min: ws.length, max: ws.length, test: x => ws.some(w => craftIs(x, w)), ok: p => p.length === ws.length && craftAssign(ws, p), need: m0 }; }
  if ((m = /^(one|two|three|four|five|six|\d+) or more nonlands with activated abilities$/.exec(low))) { const n = num(m[1]), t = x => !permTypeInfo(x).types.has('land') && hasActivatedAbility(x);
    return { min: n, max: 99, test: t, ok: p => p.length >= n && p.every(t), need: m0 }; }
  if ((m = /^(one|two|three|four|five|six|\d+) or more (white|blue|black|red|green) instant and\/or sorcery cards$/.exec(low))) {
    const n = num(m[1]), col = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }[m[2]];
    const t = x => { const ti = permTypeInfo(x); return (ti.types.has('instant') || ti.types.has('sorcery')) && cardColorSet(x).has(col); };
    return { min: n, max: 99, test: t, ok: p => p.length >= n && p.every(t), need: m0, gyOnly: true }; }
  if ((m = /^(one|two|three|four|five|six|\d+) or more ([a-z]+)$/.exec(low))) return typed(num(m[1]), false, craftSing(m[2]));
  if ((m = /^(a|an|one|two|three|four|five|six|\d+) ([a-z]+)$/.exec(low))) return typed(num(m[1]), true, craftSing(m[2]));
  if ((m = /^([a-z]+)$/.exec(low))) return Object.assign(typed(1, true, craftSing(m[1])), { need: `${/^[aeiou]/.test(m[1]) ? 'an' : 'a'} ${m0}` });
  return null;   // a materials wording the engine does not read: craft is not offered (nothing is guessed)
}
function craftActivate(c, ab) {
  const spec = craftSpec(ab.craft), src = c.name.split(' // ')[0];
  if (!spec) { toast('Craft not supported', `${src}: the engine does not read "craft with ${ab.craft}" yet.`); log(`${src}: craft with ${ab.craft} is not read by the engine`); return; }
  const cands = (spec.gyOnly ? [] : state.battlefield.filter(x => x.id !== c.id && spec.test(x))).concat(state.graveyard.filter(x => spec.test(x)));
  if (cands.length < spec.min) { toast('Cannot craft', `${src} needs ${spec.need} from among permanents you control (other than ${src} itself) and/or cards in your graveyard.`); return; }
  if (ab.mana && !manaPaymentAllocation(manaCostParts(ab.mana), state.manaPool || {}, manaSources().filter(x => x.card.id !== c.id), null).ok) { toast('Cannot pay the cost', 'Not enough mana.'); return; }
  openPickCards({ title: `${src}: craft with ${ab.craft}`, cards: cands, min: 0, max: spec.max, nothing: 'Cancel',
    note: `Craft (rule 702.167a): exile ${src}, and exile ${spec.need} from among permanents you control and/or cards in your graveyard${ab.mana ? `, and pay ${ab.mana}` : ''}. ${src} then returns to the battlefield transformed.`,
    done: picked => {
      if (!picked.length) return;
      if (!spec.ok(picked)) { toast('Not the right materials', `Craft needs ${spec.need}.`); return; }
      const pay = () => {
        const g = findCard(c.id); if (!g || g.zone !== 'battlefield') return;
        const names = picked.map(x => x.name); markAbilityUsed(g.card);
        moveCard(c.id, 'exile'); for (const x of picked) moveCard(x.id, 'exile');
        const obj = { ability: true, id: state.nextId++, name: `${src} — ability`, sourceId: c.id, sourceName: src, cost: ab.cost, text: ab.effect, craft: true, craftedWith: names };
        state.stack.push(obj); state.priority = { active: true, passed: false };
        log(`Activated ${src}: ${ab.cost} — exiled ${src} and ${names.join(', ')} (craft); the ability is on the stack`); render(); openStack();
      };
      if (ab.mana) payManaThen(c, ab.mana, `Craft ${ab.mana}`, pay); else { snap(); pay(); }
    } });
}

// ---- Subtypes the card data knows (every word after the dash on a loaded card's type line, and every creature type): "for each Swamp you
// control" with no Swamps is 0, while a word that is no subtype stays unknown (nothing is guessed).
let _subtypeSet = null, _subtypeAt = -1;
function isKnownSubtype(w) {
  w = String(w || '').toLowerCase(); if (!w) return false;
  if (!_subtypeSet || _subtypeAt !== cardCount) { const st = new Set(CREATURE_TYPES.map(x => x.toLowerCase()));
    for (const v of CARDS.values()) for (const face of String((v && v.t) || '').split(' // ')) for (const x of (face.split('—')[1] || '').trim().split(/\s+/)) if (x) st.add(x.toLowerCase());
    _subtypeSet = st; _subtypeAt = cardCount; }
  return _subtypeSet.has(w) || _subtypeSet.has(w.replace(/s$/, ''));
}

// ---- The resolving abilities: level up, reconfigure's unattach, craft's return
function kwAbilityOptions(tx, obj) {
  if (!state || !obj || obj.sourceId == null) return null;
  const t = String(tx || '').trim(), src = obj.sourceName || 'It', self = selfNameRe(src).source, only = '(?:\\s*Activate only [^.]+\\.)?$';
  if (new RegExp('^put a level counter on (?:~|' + self + ')\\.' + only, 'i').test(t)) return [{ full: true, label: `Put a level counter on ${src}`, fn: () => {
    const f = findCard(obj.sourceId); if (!f || f.zone !== 'battlefield') { log(`${src}: no longer on the battlefield, so no level counter`); return; }
    addCounter(f.card.id, 1, 'level'); const ls = levelerSection(f.card); log(`${src} is now level ${levelOf(f.card)}${ls && ls.sec && ls.sec.pt ? ` (${ls.sec.pt})` : ''} (level up, CR 702.87a)`); render(); } }];
  if (new RegExp('^unattach (?:~|' + self + ')\\.' + only, 'i').test(t)) return [{ full: true, label: `Unattach ${src}: it is a creature again`, fn: () => {
    const f = findCard(obj.sourceId); if (!f || f.zone !== 'battlefield' || !f.card.att) { log(`${src}: not attached, nothing happens`); return; }
    unattach(f.card.id); log(`${src} is unattached and is a creature again (reconfigure, CR 702.151b)`); render(); } }];
  if (obj.craft && /^return (?:~|this card|.+?) to the battlefield transformed under its owner's control\./i.test(t)) {
    if (!state.exile.some(x => x.id === obj.sourceId)) return [{ full: true, label: `${src} is no longer in exile: nothing returns`, fn: () => log(`${src}: craft does nothing, the card left exile`) }];
    return [{ full: true, label: `Return ${src} to the battlefield transformed`, fn: () => {
      const k = state.exile.findIndex(x => x.id === obj.sourceId); if (k < 0) return; snap();
      const [card] = state.exile.splice(k, 1); setFace(card, 1); card.craftedWith = obj.craftedWith || [];
      enterBattlefield(card, { from: 'exile', logMsg: `${src}: returned to the battlefield transformed into ${card.name} (craft, CR 702.167a)` }); render(); flushTriggers(); } }];
  }
  return null;
}
