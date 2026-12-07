// ---------------------------------------------------------------- v0.99.133 copies of permanent spells (CR 707.10f, 608.3f), Casualty X (702.153a),
// and damage replacement effects read from real cards (CR 614.1a, 701.10g, 616.1): "If [a source] would deal [combat] damage [to ...], it deals
// double / triple / that much damage plus N instead." Hooks: makeSpellCopies (src/08), resolveTopOfStack (src/09), casualtyOptional (src/42),
// runCast / applyCostInfo (src/08), dealDamageTo and targeted damage (src/09), dealCombatDamage (src/18), mass damage (src/85), effectOptionsBase (src/04).

// ---- a copy of a permanent spell becomes a token as it resolves. It is not "created" (608.3f): no token-doubling replacement, no "whenever you create a token".
function resolvePermanentCopy(c) {
  const info = cardInfo(c.name); if (!info) { log(`${c.name} (copy): its card data could not be read; put the token onto the battlefield by hand`); render(); return; }
  const def = copyOfCardDef(Object.assign({ n: c.name }, info), { notLegendary: !!c.copyNotLegendary });
  const t = newCard(def.name, { token: true, tk: { pt: def.pt, subs: [...def.subs], col: [...def.col], tx: def.tx, types: [...def.types], type: def.type, legendary: !!def.legendary } });
  t.id = state.nextId++; t.copyOfSpell = true; if (c.copyLoyalty != null) t.loyalty = c.copyLoyalty;
  enterBattlefield(t, { from: 'effect', logMsg: `Resolved ${c.name} (a copy): it becomes a token as it enters (rule 608.3f)${c.copyNotLegendary ? ', and it is not legendary' : ''}${c.copyLoyalty != null ? `, with starting loyalty ${c.copyLoyalty}` : ''}` });
  render(); flushTriggers();
}

// ---- Casualty X (Ob Nixilis, the Adversary): choose X as you cast it, then sacrifice a creature with power X or greater (601.2b, 601.2h, 702.153a)
function casualtyXOptional(line, c) {
  const m = line.match(/^Casualty X\.?\s*(.*)$/i); if (!m) return null;
  const rest = m[1] || '', cs = parseCostComps('Sacrifice a creature', c.name).map(k => Object.assign(k, { casualtyX: true }));
  return { label: 'Casualty X', mana: '', comps: cs, casualty: 'X', casualtyX: true, copyNotLegendary: /\bthe copy isn'?t legendary\b/i.test(rest), copyLoyaltyX: /\bstarting loyalty X\b/i.test(rest) };
}
function casualtyXChoose(c, cb) {
  const pw = state.battlefield.filter(x => !x.opp && permTypeInfo(x).types.has('creature')).map(x => Math.max(0, ptCalc(x).p));
  if (!pw.length) { toast('Casualty X', 'You control no creature to sacrifice.'); return; }
  const max = Math.min(20, Math.max(...pw)), m = modal(`${c.name}: casualty X`, { width: 520, sticky: true, onCancel: () => {} });
  m.body.append(h('div', { class: 'psub', text: `Choose X. You then sacrifice a creature with power X or greater, and the copy uses this X (rule 702.153a). Your creatures' greatest power is ${max}.` }));
  const row = h('div', { class: 'mana-choice' }); for (let x = max; x >= 0; x--) row.append(h('button', { class: x === max ? 'primary' : '', text: 'X = ' + x, onclick: () => { m.close(); cb(x); } })); m.body.append(row);
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }));
}

// ---- damage replacement effects (614.1a, 701.10g)
const DMG_REP_RE = /^(?:[A-Z][A-Za-z' ]+ — )?(?:as long as ([^,]+), )?(?:if|each time) (.+?) would deal (combat |noncombat )?damage(?: this turn)?(?: to (.+?))?(?: this turn)?, it deals (double that damage|twice that much damage|triple that damage|three times that much damage|that much damage plus (\d+|an?|one|two|three|four|five))(?: to that [a-z ]+?)? instead\.?$/i;
function dmgRepParse(line) {
  const m = String(line || '').replace(/’/g, "'").trim().match(DMG_REP_RE); if (!m) return null;
  const k = /^(?:double|twice)/i.test(m[5]) ? { kind: 'mult', k: 2 } : /^(?:triple|three times)/i.test(m[5]) ? { kind: 'mult', k: 3 } : { kind: 'plus', k: numw(m[6]) };
  return Object.assign({ cond: m[1] || '', src: m[2], combat: (m[3] || '').trim().toLowerCase(), to: (m[4] || '').trim(), line: line.trim() }, k);
}
// every replacement in force: your permanents' rules text, plus "this turn" ones made by spells and abilities (state.fx kind 'dmgrep')
function dmgReps() {
  if (!state) return []; const out = [];
  for (const p of state.battlefield) { if (p.opp) continue; const tx = cardText(p); if (!tx || !/would deal/i.test(tx)) continue;
    for (const raw of tx.replace(/\([^)]*\)/g, '').split('\n')) { const line = raw.replace(selfNameRe(p.name), '~').trim(); if (/^[IVX]+(?:, [IVX]+)* —/.test(line)) continue; const r = dmgRepParse(line); if (r) out.push(Object.assign(r, { p })); } }   // a Saga chapter is a triggered ability, not a static one; "that entered this turn" (Neriv) is part of the static ability
  for (const e of state.fx || []) if (e.kind === 'dmgrep' && e.line) { const r = dmgRepParse(e.line); if (r) out.push(Object.assign(r, { p: { id: null, name: e.srcName || 'An effect' } })); }
  return out;
}
const DMG_COL = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
function dmgSrcColors(s) { try { return s.card ? (onBattlefield(s.card) ? effColors(s.card) : printedColors(s.card)) : s.name ? printedColors({ name: s.name }) : []; } catch (e) { return []; } }
function dmgAdjOk(adj, s) {
  let a = adj.trim(); if (!a) return true;
  if (/\bnoncreature\b/.test(a)) { if (s.creature) return false; a = a.replace(/\bnoncreature\b/, '').trim(); }
  const col = Object.keys(DMG_COL).filter(w => new RegExp('\\b' + w + '\\b').test(a)); if (col.length && !col.some(w => dmgSrcColors(s).includes(DMG_COL[w]))) return false;
  a = a.replace(/\b(?:white|blue|black|red|green)\b/g, '').trim();
  if (/^instant or sorcery$/.test(a)) { const t = s.card ? permTypeInfo(s.card).types : new Set(); return t.has('instant') || t.has('sorcery'); }
  return !a;
}
function dmgSrcOk(rep, s) {
  const ph = String(rep.src).toLowerCase().trim(), p = rep.p;
  if (/^(?:~|this (?:creature|permanent|source|enchantment|artifact|planeswalker))$/.test(ph)) return !!s.card && p.id != null && s.card.id === p.id;
  if (/^(?:enchanted|equipped) creature$/.test(ph)) return !!s.card && p.att != null && p.att === s.card.id;
  return ph.split(/,? or (?=an? )/).some(alt0 => {
    let a = alt0.replace(/^an? /, '');
    if (/^another /.test(a)) { if (s.card && p.id != null && s.card.id === p.id) return false; a = a.slice(8); }
    if (/ you control\b/.test(a)) { if (!s.mine) return false; a = a.replace(/ you control\b/, ''); }
    if (/ that entered (?:the battlefield )?this turn$/.test(a)) { if (!(s.card && onBattlefield(s.card) && s.card.enteredTurn === state.turn)) return false; a = a.replace(/ that entered (?:the battlefield )?this turn$/, ''); }
    a = a.trim();
    if (/\bsource$/.test(a)) return dmgAdjOk(a.replace(/\s*source$/, ''), s);
    if (/\bspell$/.test(a)) return !!s.spell && dmgAdjOk(a.replace(/\s*spell$/, ''), s);
    if (!s.card || s.spell) return false;   // "a creature you control", "a Wizard you control", "a red planeswalker you control": a permanent
    try { return cardMatchesFilter(s.card, parseCostFilter(a), null); } catch (e) { return false; }
  });
}
function dmgToOk(rep, r) {
  const to = String(rep.to || '').toLowerCase().trim(); if (!to || /^a permanent or player$/.test(to)) return true;
  return to.split(/,? or |, /).some(alt0 => {
    const a = alt0.trim().replace(/^(?:an?|the) /, '');
    if (/^(?:player)$/.test(a)) return r.kind === 'player';
    if (/^opponent$/.test(a)) return r.kind === 'player' && r.who === 'opp';
    if (/^you$/.test(a)) return r.kind === 'player' && r.who === 'you';
    if (/^permanent an opponent controls$/.test(a)) return r.kind === 'perm' && r.who === 'opp';
    if (/^permanent$/.test(a)) return r.kind === 'perm';
    if (/^(creature|planeswalker|battle)$/.test(a)) return r.kind === 'perm' && (r.who === 'opp' && !r.card ? a === 'creature' : !!r.card && permTypeInfo(r.card).types.has(a));
    return false;   // "the chosen player", "enchanted player": not followed here
  });
}
// s = { card, name, spell, creature, combat, mine }; r = { kind: 'player'|'perm', who: 'you'|'opp', card }. Returns the damage after replacement.
function dmgReplaced(s, n, r) {
  if (!state || !(n > 0)) return n;
  const reps = dmgReps().filter(rep => (!rep.combat || (rep.combat === 'combat') === !!s.combat) && dmgToOk(rep, r) && dmgSrcOk(rep, s) && (!rep.cond || (() => { try { return evalCond(rep.cond, rep.p) === true; } catch (e) { return false; } })()));
  if (!reps.length) return n;
  const M = reps.filter(x => x.kind === 'mult').reduce((a, x) => a * x.k, 1), P = reps.filter(x => x.kind === 'plus').reduce((a, x) => a + x.k, 0), res = n * M + P;
  const who = r.kind === 'player' ? (r.who === 'opp' ? 'your opponent' : 'you') : (r.card ? r.card.name : 'a permanent');
  log(`${s.name || 'Damage'}: ${n} damage to ${who} becomes ${res} (${reps.map(x => x.p.name).join(', ')}, rule 614.1a)${M > 1 && P > 0 ? `. Both kinds apply: ${r.who === 'opp' ? 'your opponent' : 'you'} choose${r.who === 'opp' ? 's' : ''} the order (rule 616.1e); the smaller result (${res}, multiplied first) is used, the other order gives ${(n + P) * M}` : ''}`);
  return res;
}
// the source of noncombat damage named srcName: the spell or ability being resolved, else a permanent of that name
function dmgSrcOf(srcName) {
  const o = typeof resolvingObj !== 'undefined' ? resolvingObj : null;
  if (o && (o.sourceName === srcName || o.name === srcName)) {
    if (o.spellCard) return { card: o.spellCard, name: srcName, spell: true, creature: false, combat: false, mine: !o.spellCard.opp };
    const f = o.sourceId != null ? findCard(o.sourceId) : null; if (f) return { card: f.card, name: srcName, spell: false, creature: permTypeInfo(f.card).types.has('creature'), combat: false, mine: !f.card.opp };
  }
  const p = state.battlefield.find(x => x.name === srcName);
  return p ? { card: p, name: srcName, spell: false, creature: permTypeInfo(p).types.has('creature'), combat: false, mine: !p.opp } : { card: null, name: srcName, spell: false, creature: false, combat: false, mine: !/opponent/i.test(String(srcName)) };
}
// "If a source you control would deal damage this turn, it deals double that damage instead." (Insult, I Call for Slaughter): in force until end of turn
function dmgRepEffect(tx, srcN) {
  const s = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(); if (!/\bthis turn\b/i.test(s)) return null;
  const r = dmgRepParse(s); if (!r) return null;
  return { full: true, label: `Until end of turn: ${s.replace(/\.$/, '')}`, fn: () => { addFx({ kind: 'dmgrep', line: s, srcName: srcN }); log(`${srcN}: until end of turn, ${s.charAt(0).toLowerCase() + s.slice(1)} (rule 614.1a)`); render(); } };
}
// the card reader (src/37): a damage replacement line on a permanent is carried out by the app
function dmgRepLineNote(stripped, cardName) {
  const s = String(stripped || '').replace(/’/g, "'").trim(), r = dmgRepParse(s); if (!r || /^[IVX]+(?:, [IVX]+)* \u2014/.test(s)) return null;
  const what = r.kind === 'mult' ? (r.k === 2 ? 'doubled' : 'tripled') : `increased by ${r.k}`;
  return { kind: 'static', st: 'ok', note: `Replacement effect (rules 614.1a, 701.10g): while this is on the battlefield, damage from ${r.src.replace(/~/g, cardName)}${r.to ? ' to ' + r.to : ''} is ${what}${r.combat ? ` (${r.combat} damage only)` : ''}. The app applies it to combat damage, burn and damage to creatures.` };
}
