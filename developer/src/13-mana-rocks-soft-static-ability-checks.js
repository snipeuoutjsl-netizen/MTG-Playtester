// ---------------------------------------------------------------- mana rocks + soft static-ability checks
// A mana rock is a nonland permanent with a plain "{T}: Add ..." line. Supported: Add {C}. / Add {C}{C}. / Add {R} or {G}.
// / Add one mana of any color. / Add one mana of any color among legendary creatures and planeswalkers you control.
// Extra sentences like "Activate only if you control a Dragon." are checked softly (see staticCheck).
const ROCK_CACHE = new Map();
// v0.99.73 a mana ability given by another permanent: Cryptolith Rite ("Creatures you control have \"{T}: Add one mana of any color.\""), Citanul Hierophants ({G})
function grantedRock(c) {
  if (!state || !c || !state.battlefield.includes(c)) return null; let ti; try { ti = permTypeInfo(c); } catch (e) { return null; }
  for (const g of state.battlefield) { if (g === c && false) continue;
    for (const ln of String(cardText(g) || '').replace(/[\u201c\u201d]/g, '"').split('\n')) {
      if (/^Treasures you control have "\{T\}, Sacrifice this artifact: Add two mana of any one colou?r\."\.?$/i.test(ln.trim()) && ti.subs && ti.subs.has('treasure')) return { choice: ['W', 'U', 'B', 'R', 'G'], multi: 2, tap: true, sac: true, cond: null, granted: g.name };   // v0.99.144 Goldspan Dragon
      const m = /^(creatures|artifacts|creature tokens|artifact creatures) you control have "\{T\}: Add (one mana of any color|\{[WUBRGC]\})\."\.?$/i.exec(ln.trim()); if (!m) continue;
      const k = m[1].toLowerCase(), ok = k === 'creatures' ? ti.types.has('creature') : k === 'artifacts' ? ti.types.has('artifact') : k === 'creature tokens' ? ti.types.has('creature') && !!c.token : ti.types.has('creature') && ti.types.has('artifact');
      if (!ok) continue; const fx = /^\{([WUBRGC])\}$/.exec(m[2]);
      return fx ? { fixed: [fx[1]], tap: true, sac: false, cond: null, granted: g.name } : { choice: ['W', 'U', 'B', 'R', 'G'], tap: true, sac: false, cond: null, granted: g.name };
    } }
  return null;
}
function rockInfo(c) {
  if (!c || (!c.token && isLandName(c.name))) return null;
  { const own = rockInfo0(c); if (own && !(c.token && /treasure/i.test(c.name))) return own; const g = grantedRock(c); return g && (!own || (g.multi || 1) > (own.multi || 1)) ? g : own; }   // v0.99.144 a Treasure uses the better of its own ability and one it is given
}
function rockInfo0(c) {
  const tx = cardText(c);
  if (!tx) return null;
  const key = (c.token ? 'tok:' : '') + norm(c.name);
  if (ROCK_CACHE.has(key + '|' + tx.length + '|' + tx.slice(0, 40))) return ROCK_CACHE.get(key + '|' + tx.length + '|' + tx.slice(0, 40));
  let out = null;
  for (const line of tx.split('\n')) {
    const m = manaAmongLine(line.trim().replace(/^[A-Z][A-Za-z' ]+ \u2014 /, '')).match(/^([^:]+): Add (.+)$/);   // v0.95.2 ability words (Metalcraft \u2014, Threshold \u2014 ...) are just labels
    if (!m) continue;
    // v0.99.32 CR 605.1a: a mana ability is any activated ability that adds mana (no target, not loyalty). The app pays {T} and "Sacrifice this ..." itself,
    // so Treasure, Lotus Petal, Eldrazi Spawn/Scion and the like are mana sources too. Costs it cannot pay itself (mana, life, other permanents) stay manual.
    let comps; try { comps = parseCostComps(m[1].trim(), (cardInfo(c.name) || {}).name ? cardInfo(c.name).name.split(' // ')[0] : c.name); } catch (e) { comps = null; }
    if (!comps || !comps.length || !comps.every(k => k.k === 'tap' || k.k === 'sacSelf' || k.k === 'mana' || (k.k === 'sac' && k.n === 1)) || comps.filter(k => k.k === 'mana').length > 1 || comps.filter(k => k.k === 'sac').length > 1) continue;   // v0.99.144 one other permanent sacrificed (Ashnod's Altar)   // v0.99.73 a mana cost too (Signets: "{1}, {T}: Add {W}{B}"; Prophetic Prism)
    if (movesLibraryCard(m[1], m[2])) continue;   // v0.99.117 CR 605.1a: "Add {W}{U}. Draw a card." (Skycloud Egg) is no mana ability: it is activated through the stack, not used to pay
    const body = m[2];
    const first = body.split(/(?<=\.)\s+/)[0], rest = body.slice(first.length).trim();
    let r = null;
    let mm;
    if ((mm = first.match(/^((?:\{[WUBRGC]\})+)\.?$/))) r = { fixed: [...mm[1].matchAll(/\{([WUBRGC])\}/g)].map(x => x[1]) };
    else if ((mm = first.match(/^(\{[WUBRGC]\}(?:,? (?:or )?\{[WUBRGC]\})+)\.?$/))) r = { choice: [...mm[1].matchAll(/\{([WUBRGC])\}/g)].map(x => x[1]) };
    else if ((mm = manaAmong(first))) r = mm;   // v0.99.140 "one mana of any color among …", "for each color among …, add one mana of that color" (src/87-colors.js)
    else if ((mm = first.match(/^\{([WUBRGC])\} for each (.+?) you control\.?$/i))) r = { fixed: [mm[1]], per: mm[2] + ' you control' };
    else if ((mm = first.match(/^\{([WUBRGC])\} for each ([a-z]+) counter on (?:this \w+|~)\.?$/i))) r = { fixed: [mm[1]], perCtr: mm[2].toLowerCase() };   // v0.99.144 Everflowing Chalice (charge counters)   // CR 106.1: Elvish Archdruid, Gaea's Cradle style
    else if ((mm = first.match(/^(two|three|four|five) mana of any one color\.?$/i))) r = { choice: ['W', 'U', 'B', 'R', 'G'], multi: ({ two: 2, three: 3, four: 4, five: 5 })[mm[1].toLowerCase()] };   // Gilded Lotus
    else if (/^one mana of any color in your commander'?s colou?r identity\.?$/i.test(first)) r = { cmdId: true, choice: [] };   // v0.99.73 Arcane Signet (CR 903.4f: no commander, no mana)
    else if (/^one mana of any color\.?$/i.test(first)) r = { choice: ['W', 'U', 'B', 'R', 'G'] };
    else if (/^one mana of any of the exiled card'?s colou?rs?\.?$/i.test(first)) r = { exiled: true, choice: [] };   // v0.95.2 imprint (Chrome Mox)
    if (!r) continue;
    r.tap = comps.some(k => k.k === 'tap'); r.sac = comps.some(k => k.k === 'sacSelf'); { const so = comps.find(k => k.k === 'sac'); if (so) r.sacOther = so; } { const mc = comps.find(k => k.k === 'mana'); if (mc) r.payMana = mc.mana; }
    const cm = (rest + ' ' + first).replace(/\([^)]*\)/g, ' ').match(/Activate (?:this ability )?only ([^.]+)\./i);   // v0.99.117 never from reminder text (CR 207.2a)
    r.cond = cm ? cm[1].trim() : null;
    { const rs = (rest + ' ' + first).replace(/\s+/g, ' '); if (/this mana can'?t be spent to cast (?:a )?nonartifact spells?/i.test(rs)) r.noSpend = 'nonartifact'; const so = rs.match(/spend this mana only (?:to|on) ([^.]+)\./i); if (so) r.only = so[1].trim(); }   // CR 106.6 restrictions on what the mana may pay for (Powerstone, Mishra's Workshop style)
    out = r; break;
  }
  ROCK_CACHE.set(key + '|' + tx.length + '|' + tx.slice(0, 40), out);
  return out;
}
// v0.99.117 CR 605.1a (6 November 2026 edition): an activated ability is a mana ability only if "its cost and effect don't move any card to or
// from a library". Its own effect is what it does as it resolves: a draw in a delayed triggered ability it creates ("Draw a card at the beginning
// of the next turn's upkeep", Barbed Sextant) or in a triggered ability that follows ("When you do, mill two cards", "When you next cast a spell
// this turn, ...") is that triggered ability's effect, so it doesn't count.
function movesLibraryCard(cost, effect) {
  const own = String(effect || '').replace(/\([^)]*\)/g, ' ').replace(/[^.]*\bat the beginning of\b[^.]*\.?/gi, ' ').split(/(?:^|\.\s*)(?:When|Whenever)\b/)[0];
  const t = String(cost || '').replace(/\([^)]*\)/g, ' ') + ' : ' + own;
  return /\b(?:draws?|mills?)\b/i.test(t) || /\bsearch(?:es)? (?:your|their|its owner's|that player's|target player's) library\b/i.test(t)
    || /\b(?:on (?:the )?(?:top|bottom) of|into) (?:your|their|its owner's|that player's) library\b/i.test(t) || /\bfrom (?:the top of )?(?:your|their|that player's) library\b/i.test(t)
    || /\bexile the top\b[^.]*\blibrary\b/i.test(t);
}
// Soft check of a restriction phrase such as "if you control a Dragon" or "as a sorcery".
// Returns { ok: true | false | null (unknown), why }. Callers warn but let the player override.
const STEP_RESTRICTIONS = [
  [/^during your upkeep$/, ['upkeep'], 'during your upkeep'],
  [/^during your draw step$/, ['draw'], 'during your draw step'],
  [/^during your end step$/, ['end'], 'during your end step'],
  [/^during (?:the )?beginning of combat(?: on your turn)?$/, ['begin_combat'], 'during the beginning of combat'],
  [/^during (?:your )?combat before blockers are declared$|^before blockers are declared$|^during (?:your )?combat before (?:the )?declare blockers step$/, ['begin_combat', 'attack'], 'before blockers are declared'],
  [/^during (?:your )?combat$|^during combat on your turn$/, ['begin_combat', 'attack', 'block', 'damage', 'end_combat'], 'during combat'],
  [/^during (?:the |your )?declare attackers step$/, ['attack'], 'during the declare attackers step'],
  [/^during your main phase$|^during your turn's main phase$/, ['main1', 'main2'], 'during your main phase'],
  [/^during your turn before attackers are declared$/, ['upkeep', 'draw', 'main1', 'begin_combat'], 'before attackers are declared'],
  [/^during your turn after attackers (?:have been|are) declared$/, ['attack', 'block', 'damage', 'end_combat', 'main2', 'end'], 'after attackers are declared']
];
// Parse one "Activate only ..." phrase into a restriction record, or null when the app does not know it.
function parseRestrictionPart(p) {
  p = p.trim().replace(/[.]$/, ''); let m;
  if ((m = p.match(/^(if .+?) or (if .+)$/i))) { const a = parseRestrictionPart(m[1]), b = parseRestrictionPart(m[2]); if (a && b) return { kind: 'any', parts: [a, b], label: a.label + ' or ' + b.label }; }   // v0.99.71 "if this land entered this turn or if you control a basic land"
  if (/^if (?:~|this (?:land|creature|artifact|permanent)|it) entered (?:the battlefield )?this turn$/i.test(p)) return { kind: 'entered', label: 'if it entered this turn' };
  if (/^(?:as a sorcery|any time you could cast a sorcery)$/i.test(p)) return { kind: 'sorcery', label: 'as a sorcery (your main phase, empty stack)' };
  if (/^(?:as an instant|any time you could cast an instant)$/i.test(p)) return { kind: 'instant', label: 'as an instant (any time you have priority)' };   // v0.99.117 CR 602.5e: the timing rules for casting an instant
  if (/^if (?:this creature|~|it) attacked this turn$/i.test(p)) return { kind: 'attacked', label: 'if this creature attacked this turn' };   // CR 702.142a (boast)
  if (/^once each turn$/i.test(p)) return { kind: 'once', label: 'once each turn' };
  if (/^during your turn$/i.test(p)) return { kind: 'myturn', label: 'during your turn' };
  if (/^(?:during )?(?:an? opponent'?s turn|any other player'?s turn|the opponent'?s turn)$/i.test(p)) return { kind: 'oppturn', label: "during an opponent's turn" };
  for (const [re, steps, label] of STEP_RESTRICTIONS) if (re.test(p)) return { kind: 'steps', steps, label };
  if ((m = p.match(/^if you control (\w+) or more (.+)$/i)) && numOf(m[1])) return { kind: 'controln', n: numOf(m[1]), what: m[2], label: `if you control ${m[1]} or more ${m[2]}` };   // v0.95.2 metalcraft-style counts
  if ((m = p.match(/^if you control (?:an?|one or more) (.+)$/i))) return { kind: 'control', what: m[1], label: `if you control ${/^[aeiou]/i.test(m[1]) ? 'an' : 'a'} ${m[1]}` };
  if (/^if you have no cards in hand$/i.test(p)) return { kind: 'hand', max: 0, label: 'if you have no cards in hand' };
  if ((m = p.match(/^if you have (\w+) or (more|fewer) cards in (?:your )?(hand|graveyard)$/i))) return { kind: 'count', n: numOf(m[1]), more: /more/i.test(m[2]), zone: m[3].toLowerCase() === 'hand' ? 'hand' : 'graveyard', label: p };
  if ((m = p.match(/^if there are (\w+) or more cards in your graveyard$/i))) return { kind: 'count', n: numOf(m[1]), more: true, zone: 'graveyard', label: p };
  if ((m = p.match(/^if (.+)$/i))) return { kind: 'cond', cond: m[1], label: p };   // v0.99.81 any condition evalCond reads ("if a creature died this turn")
  return null;
}
function parseRestriction(cond) {
  const parts = String(cond || '').split(/\s+and\s+(?=only\b|once each turn|as a sorcery|during\b|if you\b)/i).map(x => x.replace(/^only\s+/i, '').trim()).filter(Boolean);
  return parts.map(p => ({ raw: p, rec: parseRestrictionPart(p) }));
}
function checkRestrictionPart(rec, card) {
  if (!state) return { ok: true, why: '' };
  const stepId = STEPS[state.step] && STEPS[state.step].id;
  switch (rec.kind) {
    case 'sorcery': return canPlaySorcerySpeedNow() ? { ok: true, why: '' } : { ok: false, why: 'This can only be activated at sorcery speed: your main phase with an empty stack.' };
    case 'myturn': return { ok: true, why: '' };
    case 'instant': return { ok: true, why: '' };   // CR 602.5e: an instant may be cast whenever you have priority, and activating already needs priority
    case 'cond': { let v = null; try { v = evalCond(rec.cond, card); } catch (e) { v = null; } return v === true ? { ok: true, why: '' } : v === false ? { ok: false, why: `Activate only ${rec.label}: not true right now.` } : { ok: null, why: `Restriction "Activate only ${rec.label}" could not be checked automatically. Make sure it is met.` }; }
    case 'any': { const rs = rec.parts.map(x => checkRestrictionPart(x, card)); if (rs.some(r => r.ok === true)) return { ok: true, why: '' }; if (rs.every(r => r.ok === false)) return { ok: false, why: 'Needs ' + rec.label + '.' }; return { ok: null, why: '' }; }
    case 'entered': return card && card.enteredTurn === state.turn ? { ok: true, why: '' } : { ok: false, why: 'It did not enter the battlefield this turn.' };
    case 'attacked': return card && state.combat && state.combat.declared && (state.combat.attackers || []).some(a => (a.id ?? a) === card.id) ? { ok: true, why: '' } : { ok: false, why: 'This creature has not attacked this turn.' };
    case 'oppturn': return { ok: false, why: "This can only be activated during an opponent's turn. A goldfish game only has your turns, so it is never available here." };
    case 'once': return card && state.usedAb && state.usedAb[card.id] ? { ok: false, why: 'This ability can only be activated once each turn, and you already did.' } : { ok: true, why: '' };
    case 'steps': return rec.steps.includes(stepId) ? { ok: true, why: '' } : { ok: false, why: `This can only be activated ${rec.label}. It is currently ${STEPS[state.step] ? STEPS[state.step].label : 'not a step'}.` };
    case 'hand': return state.hand.length <= rec.max ? { ok: true, why: '' } : { ok: false, why: `You must have no cards in hand (you have ${state.hand.length}).` };
    case 'count': { const n = state[rec.zone].length; const okc = rec.more ? n >= rec.n : n <= rec.n; return okc ? { ok: true, why: '' } : { ok: false, why: `Needs ${rec.n} or ${rec.more ? 'more' : 'fewer'} cards in your ${rec.zone}; you have ${n}.` }; }
    case 'controln': {
      const w = rec.what.replace(/s$/i, '').toLowerCase(), n = state.battlefield.filter(c => { const t = permTypeInfo(c); return t.types.has(w) || (t.subs && t.subs.has && t.subs.has(w)); }).length;
      return n >= rec.n ? { ok: true, why: '' } : { ok: false, why: `You control ${n} ${rec.what} (needs ${rec.n} or more).` };
    }
    case 'control': {
      const alts = rec.what.split(/\s+or\s+(?:an?\s+)?/i).map(x => x.trim()).filter(Boolean);
      const subs = alts.map(a => parseSubject(a + ' you control', { id: -1, name: '' }));
      const has = subs.every(Boolean) ? state.battlefield.some(c => subs.some(sj => sj.test(c))) : state.battlefield.some(c => {
        if (c.token) return false;
        const t = frontType(c), i = cardInfo(c.name), changeling = i && /\bchangeling\b/i.test(i.tx || '');
        return alts.some(alt => alt.split(/\s+/).every(w => new RegExp('\\b' + w.replace(/s$/i, '') + 's?\\b', 'i').test(t) || (changeling && /\bCreature\b/.test(t))));
      });
      return has ? { ok: true, why: '' } : { ok: false, why: `You do not control ${/^[aeiou]/i.test(rec.what) ? 'an' : 'a'} ${rec.what} (checked: permanents you control on the battlefield).` };
    }
  }
  return { ok: null, why: '' };
}
// Soft check of a restriction phrase such as "if you control a Dragon", "as a sorcery" or "once each turn".
// Returns { ok: true | false | null (unknown), why }. Callers warn but let the player override.
function staticCheck(cond, card) {
  if (!cond || !state) return { ok: true, why: '' };
  let unknown = null;
  for (const p of parseRestriction(cond)) {
    if (!p.rec) { unknown = unknown || { ok: null, why: `Restriction "Activate only ${p.raw}" could not be checked automatically. Make sure it is met.` }; continue; }
    const r = checkRestrictionPart(p.rec, card);
    if (r.ok === false) return r;
    if (r.ok === null) unknown = unknown || r;
  }
  return unknown || { ok: true, why: '' };
}
function markAbilityUsed(card) { if (!state || !card) return; state.usedAb = state.usedAb || {}; state.usedAb[card.id] = true; }
function rockColors(c) {
  const r = rockInfo(c); if (!r) return [];
  if (r.exiled) return (c.imprint && c.imprint.cols) || [];
  if (r.cmdId) return cmdIdentity();
  return [...new Set(r.fixed || r.choice)];
}
function rockStatus(c) {   // can this rock produce mana right now? (soft)
  const r = rockInfo(c); if (!r) return { ok: false, why: '' };
  if (r.tap && isSick(c)) return { ok: false, why: 'Summoning sickness: this creature came under your control this turn, so it cannot tap for mana (it has no haste).' };
  if (r.sacOther && !compCands(r.sacOther, c.id, new Set()).length) return { ok: false, why: `You have nothing to pay "${r.sacOther.text}" with.` };
  if (r.exiled && !rockColors(c).length) return { ok: false, why: `${c.name} has no exiled card with a colour (imprint), so it adds no mana.` };
  if (r.cmdId && !cmdIdentity().length) return { ok: false, why: 'You have no commander (or it has no colours), so this adds no mana (rule 903.4f).' };
  if ((r.among || r.each) && !rockColors(c).length) return { ok: false, why: `There are no colors among ${r.among || r.each}, so there is no mana to add.` };
  return r.cond ? staticCheck(r.cond, c) : { ok: true, why: '' };
}
function isManaPermanent(c) { return isLandName(c.name) || !!rockInfo(c); }
// v0.99.32 A mana source whose cost includes sacrificing itself: payments use it automatically (last), but a double-click or the tap toggle never sacrifices it by accident.
function isSacManaSource(c) { const r = !isLandName(c.name) && rockInfo(c); return !!(r && r.sac); }
function manaVerb(r) { return r.sac ? (r.tap ? 'tapped and sacrificed' : 'sacrificed') : r.tap ? 'tapped' : 'activated'; }
function manaSacrifice(c, r) {   // CR 602.2b / 601.2h: the sacrifice is part of the cost, so it happens as the mana is made; "dies"/"leaves" abilities trigger normally
  if (!r || !r.sac) return; const f = findCard(c.id); if (!f || f.zone !== 'battlefield') return;
  log(`${c.name}: sacrificed as part of a mana ability's cost (rule 605.3b: it does not use the stack)`); asSacrifice(f.card.id, () => leaveBattlefield(f.card, 'graveyard'));
}
function softWarn(title, msg, proceed) {
  const m = modal(title, { width: 480, sticky: true });
  m.body.append(h('div', { class: 'psub', text: msg }), h('div', { class: 'muted small', text: 'This check is a soft one: it can be wrong, so you may continue anyway.' }));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Do it anyway', onclick: () => { m.close(); proceed(); } }));
}
function tapRock(card) {
  const id = card.id, r = rockInfo(card);
  if (r && r.sacOther && !card._sacPicks) {   // v0.99.144 "Sacrifice a creature: Add {C}{C}" (Ashnod's Altar): choose what to sacrifice first; it is part of the cost (602.2b)
    const f0 = findCard(id); if (!f0 || f0.zone !== 'battlefield' || (r.tap && f0.card.tapped)) return;
    gatherCosts(f0.card, [r.sacOther], picks => { const g = findCard(id); if (!g || g.zone !== 'battlefield') return; g.card._sacPicks = picks; try { tapRock(g.card); } finally { delete g.card._sacPicks; } });
    return;
  }
  const sacPicks = card._sacPicks || null;
  if (r && r.payMana && !card._payingRock) {   // v0.99.73 pay the ability's own mana cost first (from your pool or other sources), then it makes its mana
    const f0 = findCard(id); if (!f0 || f0.zone !== 'battlefield' || (r.tap && f0.card.tapped)) return;
    payManaThen(f0.card, r.payMana, `${f0.card.name}: pay ${r.payMana}`, () => { const g = findCard(id); if (!g) return; g.card._payingRock = true; try { tapRock(g.card); } finally { delete g.card._payingRock; } });
    return;
  }
  const run = () => {
    const f = findCard(id); if (!f || f.zone !== 'battlefield' || (r.tap && f.card.tapped)) return;
    if (r.fixed) {
      const fx = rockFixed(f.card, r);   // counted when you tap
      snap(); if (sacPicks) applyPicks(f.card, sacPicks); if (r.tap) f.card.tapped = true; if (fx.length) noteManaTap(f.card, fx); markAbilityUsed(f.card); for (const col of fx) addFloatingMana(col, 1, r.only, f.card);
      log(`${f.card.name} ${manaVerb(r)} → floated ${fx.join('') || 'no mana'}`); if (r.tap) manaTapped(f.card, fx); manaSacrifice(f.card, r); render(); return;
    }
    const colors = rockColors(f.card);
    const use = colors.length ? colors : ['W', 'U', 'B', 'R', 'G'];
    openManaChoice(f.card, color => {
      if (!color) return;
      const g = findCard(id); if (!g || g.zone !== 'battlefield' || (r.tap && g.card.tapped)) return;
      const nm = r.multi || 1; snap(); if (sacPicks) applyPicks(g.card, sacPicks); if (r.tap) g.card.tapped = true; noteManaTap(g.card, Array(nm).fill(color)); markAbilityUsed(g.card); for (let k = 0; k < nm; k++) addFloatingMana(color, 1, r.only, g.card);
      log(`${g.card.name} ${manaVerb(r)} → floated ${color.repeat(nm)}`); if (r.tap) manaTapped(g.card, Array(nm).fill(color)); manaSacrifice(g.card, r); render();
    }, use);
  };
  const st = rockStatus(card);
  if (st.ok === true) run();
  else softWarn(`${card.name}: condition not met`, st.why, run);
}
function landManaColors(c) {
  if (c && !isLandName(c.name)) return rockColors(c);
  if (!c || !isLandName(c.name)) return [];
  const eff = effectiveLandTypes(c);
  // Blood Moon / Magus of the Moon overwrite nonbasic lands into Mountains,
  // so their old mana abilities no longer apply.
  if (eff.override) return grantedLandAny(c) ? MA_ANY.slice() : eff.types.includes('Mountain') ? ['R'] : [];
  const i = cardInfo(c.name), key = norm(c.name);
  // v0.99.102 the face that is up: a double-faced card's whole-card record lists the mana of both faces (a Pathway's front made both colours),
  // so its front face's own list is used; a back face (Soporific Springs, Azcanta) is its own record. With no list, the land's text is read.
  const src = i && i.fc && !i.kind && i.fc[0] && norm(i.name) === key ? i.fc[0] : i;
  let prod = (src && src.prod && src.prod.length) ? src.prod : BASIC_PRODUCES[key] || [];
  if (!prod.length) { const abs = landManaAbilities(c); prod = [...new Set(abs.flatMap(a => a.any ? ['W','U','B','R','G'] : a.per ? [a.per.col] : (a.fixed || a.choice || [])))]; }
  const out = new Set(prod.map(x=>String(x).toUpperCase()).filter(x=>/^[WUBRGC]$/.test(x)));
  for (const k of landBlockedColors(c)) out.delete(k);
  { const abs = landManaAbilities(c); if (abs.some(a => a.cmdId || a.among)) { const can = new Set(abs.flatMap(a => landAbUsable(a, c) ? abColors(a) : [])); for (const k of [...out]) if (!can.has(k)) out.delete(k); } }   // v0.99.71 a restricted ability (Verge lands) adds nothing while its condition is not met
  for (const t of eff.types) out.add(({Plains:'W',Island:'U',Swamp:'B',Mountain:'R',Forest:'G'})[t]);
  if (grantedLandAny(c)) MA_ANY.forEach(k => out.add(k));   // v0.99.144 Chromatic Lantern (613.1f)
  return [...out].filter(Boolean);
}
function openManaChoice(c, done, forced) {
  const colors = forced || landManaColors(c);
  if (!colors.length) { done(null); return; }
  if (colors.length === 1) { done(colors[0]); return; }
  const m = modal(`Float mana — ${c.name}`, {width:420, sticky:true});
  const choices = h('div',{class:'mana-choice'});
  const labels={W:'White',U:'Blue',B:'Black',R:'Red',G:'Green',C:'Colorless'};
  for (const color of colors) {
    choices.append(h('button',{class:'mana-choice-btn '+color,text:`${labels[color]} (${color})`,
      onclick:()=>{m.close();done(color);}}));
  }
  m.body.append(h('div',{class:'psub'},`Choose which mana ${c && isLandName(c.name) ? 'this land produces' : 'to add'}. It stays in your mana pool until the current step/phase ends.`),choices);
  m.foot.append(h('button',{text:'Cancel',onclick:()=>m.close()}));
}
function tapForMana(id) {
  const f=findCard(id);
  if (!f || f.zone !== 'battlefield' || f.card.tapped || !isManaPermanent(f.card)) return;
  if (!isLandName(f.card.name)) { tapRock(f.card); return; }
  { const lm=landMulti(f.card,true);
    if(lm){ snap(); f.card.tapped=true; noteManaTap(f.card,lm.fixed); fireTrigger('tapmana',{card:f.card}); for(const col of lm.fixed) addFloatingMana(col,1,lm.only,f.card); manaTapped(f.card,lm.fixed); applyLandCost(f.card,{dmg:lm.dmg,life:lm.life}); log(`${f.card.name} tapped → floated ${lm.fixed.join('')}`); if(lm.only) toast('Mana restriction',`Spend this mana only ${lm.only}. The app cannot track restricted mana in the pool, so keep to that yourself, or pay through the cast window, which enforces it.`); render(); return; } }
  const colors=landManaColors(f.card);
  if (!colors.length) { toast('No mana ability detected', `${f.card.name} has no recognized mana production entry.`); return; }
  openManaChoice(f.card, color=>{
    if (!color) return;
    const fresh=findCard(id);
    if (!fresh || fresh.zone!=='battlefield' || fresh.card.tapped) return;
    snap();
    fresh.card.tapped=true; noteManaTap(fresh.card,[color]); fireTrigger('tapmana',{card:fresh.card});
    { const ab=landColorAbility(fresh.card,color); addFloatingMana(color,1,ab&&ab.only,fresh.card); } spentTrigNote(fresh.card,color); manaTapped(fresh.card,[color]); applyLandCost(fresh.card,landColorCost(fresh.card,color));
    log(`${fresh.card.name} tapped → floated ${color}`);
    render();
  });
}
// v0.99.139 an effect taps it ("Tap target land.", "Tap all lands you control."): that is not tapping it for mana (CR 106.12, 701.26a), so no mana is made.
// "Whenever this land becomes tapped, ..." (City of Brass) still triggers: gramWatch (src/04-trigger-match.js) sees the change.
function tapByEffect(id, src) {
  const f = findCard(id); if (!f || f.zone !== 'battlefield' || f.card.tapped) return false; const c = f.card;
  snap(); c.tapped = true; log(`${c.name}: tapped${src ? ` by ${src}` : ''}`);
  render(); return true;
}
function toggleTap(id) {
  const f = findCard(id);
  if (!f || f.zone !== 'battlefield') return;
  if (!f.card.tapped && isManaPermanent(f.card) && !isSacManaSource(f.card)) { tapForMana(id); return; }
  if (f.card.tapped) {
    const uc = untapCheck(f.card);
    if (!uc.ok) { toast('It stays tapped', uc.why); return; }
    snap();
    f.card.tapped = false;
    if (uc.take) {
      const cols = Object.entries(uc.take).map(([k, n]) => n + k).join(' ');
      for (const [k, n] of Object.entries(uc.take)) state.manaPool[k] = Math.max(0, (state.manaPool[k] || 0) - n);
      if (f.card.mt && f.card.mt.life) { state.life += f.card.mt.life; log(`${f.card.name}: ${f.card.mt.life} life from the tap given back`); }
      log(`${f.card.name} untapped: ${cols} removed from the mana pool`);
    }
    delete f.card.mt; render(); return;
  }
  snap();
  f.card.tapped = true;
  render();
}

function addCounter(id,d,type='plus',manual) {
  const f=findCard(id); if(!f)return; snap();
  if(type==='loyalty' && isPlaneswalker(f.card)) {   // v0.95.0 a loyalty counter IS the planeswalker's loyalty (CR 306.5b), not a separate counter kind
    if(!manual && d>0 && state.battlefield.some(x=>x.id===id)) d=adjustCounterAdd(f.card,'loyalty',d,true);   // v0.99.140 614.1: effects that change how many counters are put on it
    const was=f.card.loyalty||0; f.card.loyalty=Math.max(0,was+d); log(`${f.card.name}: ${d>=0?'put '+d+' loyalty counter'+(d===1?'':'s')+' on it':'removed '+(-d)+' loyalty counter'+(d===-1?'':'s')} (loyalty now ${f.card.loyalty})`);
    if(!manual && d>0 && state.battlefield.some(x=>x.id===id)) fireTrigger('counters',{card:f.card,type:'loyalty',n:d,before:was});
    if(f.card.loyalty<=0) checkLoyalty(f.card); render(); flushTriggers(); return;
  }
  if(!manual && d>0 && state.battlefield.some(x=>x.id===id)) d=adjustCounterAdd(f.card,type,d,true);
  if(typeof f.card.counters==='number')f.card.counters={plus:f.card.counters,minus:0};
  f.card.counters=f.card.counters||{plus:0,minus:0};
  const before=f.card.counters[type]||0; f.card.counters[type]=Math.max(0,before+d);
  if(!manual && d>0 && state.battlefield.some(x=>x.id===id)) fireTrigger('counters',{card:f.card,type,n:d,before});   // v0.99.127 "whenever one or more +1/+1 counters are put on ..." (src/04-trigger-match.js)
  checkNoCounterTriggers(); render(); flushTriggers();
}

function changeLife(d, real) {   // real = life gained or lost by a card effect (manual +/- buttons do not trigger anything)
  try { if (d) recapNote('life', d); } catch (e) { /* recap only */ }
  if (!state) return;
  if (real && d && lifeLocked()) { log(`${lifeLocked().srcName}: your life total can't change, so it stays ${state.life} (rule 119.10)`); toast('Life total can\'t change', `${lifeLocked().srcName}: your life total can't change.`); render(); return; }   // v0.99.146 Teferi's Protection
  if (real && d > 0 && lifeGainBlocked()) { log(`Life gain prevented: ${lifeGainBlocked().g.name} says a player who would gain life gains no life instead`); toast('No life gained', `${lifeGainBlocked().g.name}: if a player would gain life, that player gains no life instead.`); render(); return; }
  snap();
  state.life += d;
  log(`Life ${d > 0 ? '+' : ''}${d} → ${state.life}`);
  if (real && d > 0) fireTrigger('lifegain', { amount: d });
  if (real && d < 0) fireTrigger('lifeloss', { amount: -d });
  render();
  if (real && d !== 0) flushTriggers();
}

