// ---------------------------------------------------------------- planeswalkers
// v0.99.140 a token can be a planeswalker too (Jace, CR 701.71a; a token copy of a planeswalker, 707.2), and has its loyalty and loyalty abilities like any other
function isPlaneswalker(c) { return /\bPlaneswalker\b/.test(c && c.token ? permTypeLine(c) : frontType(c)); }
function pwAbilities(c) { return loyOwn(c).concat(loyGranted(c)); }   // its own, and the ones other permanents give it (src/87-loyalty.js)
function pwBlock(c, ab) {
  { const by = loyRule('never', c); if (by) return `${by}: players can't activate planeswalkers' loyalty abilities.`; }
  if (!loyaltyTimingOk(c)) return 'Loyalty abilities can only be activated in your main phase with an empty stack.';
  { const n = loyaltyAllowed(c); if (loyaltyUsed(c) >= n) return n === 1 ? 'You can activate only one loyalty ability per planeswalker each turn.' : `You have activated its loyalty abilities ${n} times this turn already.`; }
  if (ab.neg && !ab.isX && (c.loyalty || 0) < -ab.cost) return 'Not enough loyalty counters to pay this cost.';
  if (ab.isX && (c.loyalty || 0) < 1) return 'Not enough loyalty counters.';
  return loyaltyCondBlock(c, ab);
}
function checkLoyalty(c) {
  if (!state || sbaHold || !isPlaneswalker(c) || (c.loyalty || 0) > 0 || loyaltyStays(c)) return;   // v0.99.140 704.3: checked after the whole instruction; some planeswalkers stay at 0 loyalty
  const f = findCard(c.id);
  if (!f || f.zone !== 'battlefield') return;
  log(`${c.name} has 0 loyalty: put into the graveyard (state-based action)`);
  toast(`${c.name} dies`, 'A planeswalker with 0 loyalty counters is put into its owner’s graveyard.');
  leaveBattlefield(c, 'graveyard');
}
function adjustLoyalty(id, d) {
  const f = findCard(id); if (!f) return; snap();
  f.card.loyalty = Math.max(0, (f.card.loyalty || 0) + d);
  log(`${f.card.name}: loyalty ${d > 0 ? '+' : ''}${d} → ${f.card.loyalty}`);
  checkLoyalty(f.card); render(); flushTriggers();
}
function activatePW(c, ab, x, picked) {
  if (splitSecondOn()) { toast('Split second', 'Loyalty abilities cannot be activated while a spell with split second is on the stack.'); return; }
  // v0.99.68 CR 602.2b (601.2c): targets are chosen as the ability is activated, before the loyalty cost is paid; "up to one" may be none
  if (picked === undefined) { const specs = parseTargetSpecs(loyaltyEffectText(ab.text)); if (specs.length) { chooseTargets(`${c.name} (${ab.label})`, specs, p => activatePW(c, ab, x, p || []), { srcId: c.id, onCancel: () => {} }); return; } }
  snap();
  const before = c.loyalty || 0, delta = ab.isX ? -x : ab.cost > 0 ? adjustCounterAdd(c, 'loyalty', ab.cost, false) : ab.cost;   // the counters are the cost, not an effect: Doubling Season does not double them
  c.loyalty = Math.max(0, before + delta);
  c.loyUsed = { turn: state.turn, n: loyaltyUsed(c) + 1 }; state.loyActs = { turn: state.turn, n: (state.loyActs && state.loyActs.turn === state.turn ? state.loyActs.n : 0) + 1 }; state.loyLast = { id: c.id, removed: Math.max(0, -delta), added: Math.max(0, delta) };
  state.stack.push(Object.assign({ ability: true, pw: true, id: state.nextId++, name: `${c.name} (${ab.label})`, sourceId: c.id, sourceName: c.name, text: loyaltyEffectText(ab.text) }, picked !== undefined ? { targets: picked, target: picked[0] && picked[0].kind === 'player' ? picked[0].id : undefined } : {}));
  state.priority = { active: true, passed: false };
  log(`${c.name}: activated ${ab.isX ? '−' + x : ab.label} (loyalty now ${c.loyalty}); ability on the stack`);
  if (delta > 0) fireTrigger('counters', { card: c, type: 'loyalty', n: delta, before }); fireTrigger('loyalty', { card: c, removed: Math.max(0, -delta) });   // v0.99.140 "Whenever you activate a loyalty ability" / "put one or more loyalty counters on"
  checkLoyalty(c);
  render();
  openStack(); flushTriggers();
}
function openLoyalty(c) {
  if (!state || !isPlaneswalker(c)) return;
  const abs = pwAbilities(c);
  const m = modal(`${c.name}: loyalty ${c.loyalty ?? '?'}`, { width: 640, sticky: false });
  m.body.append(h('div', { class: 'psub', text: 'Loyalty abilities cost loyalty counters: + adds them, − removes them (you pay when you activate). Once per turn, only in your main phase with an empty stack, like a sorcery.' }));
  if (!abs.length) m.body.append(h('div', { class: 'muted', text: 'No loyalty abilities were found in the card text. Use the card menu to change loyalty by hand.' }));
  for (const ab of abs) {
    const why = pwBlock(c, ab);
    const xin = ab.isX ? h('input', { type: 'number', min: 1, max: c.loyalty || 1, value: 1, style: 'width:60px' }) : null;
    const go = h('button', { class: 'primary', text: 'Activate', disabled: !!why, title: why });
    go.addEventListener('click', () => { const x = xin ? Math.max(1, Math.min(parseInt(xin.value, 10) || 1, c.loyalty || 1)) : 0; m.close(); activatePW(c, ab, x); });
    m.body.append(h('div', { class: 'row pwrow' }, h('span', { class: 'pwcost', text: ab.label }), h('span', { class: 'nm' }, ab.text, ab.from ? h('span', { class: 'muted small', text: ` (from ${ab.from})` }) : ''), ...(xin ? [xin] : []), go),
      ...(why ? [h('div', { class: 'muted small', style: 'margin:-2px 0 6px 6px', text: why })] : []));
  }
  m.foot.append(h('button', { text: '−1 loyalty (damage)', onclick: () => { m.close(); adjustLoyalty(c.id, -1); } }), h('button', { text: '+1 loyalty', onclick: () => { m.close(); adjustLoyalty(c.id, 1); } }), h('button', { class: 'primary', text: 'Close', onclick: () => m.close() }));
}

function resolvePendingTrigger(){
  if (gameIsOver()) return;   // v0.99.71 the game is over: nothing more is put on the stack or resolved until you choose Keep playing
  if(!state||!state.pendingTriggers.length||legendOpen||tributeOpen)return;   // v0.99.130 nothing goes on the stack while the tribute choice (part of entering) is open
  if(state.pendingTriggers[0].kind==='ability'){
    const batch=[]; while(state.pendingTriggers.length && state.pendingTriggers[0].kind==='ability') batch.push(state.pendingTriggers.shift());
    openTriggerBatch(batch); return;
  }
  const t=state.pendingTriggers.shift();
  if(t.kind==='scry'||t.kind==='surveil') openScry(t.n,t.kind==='surveil',t.text);
  else if(t.kind==='shock') openShockChoice(t.cardId,t.fetched);
  else if(t.kind==='vesuva') openVesuva(t.cardId);
  else if(t.kind==='attach') openAttachChoice(t.cardId);
  else if(t.kind==='discardInstead') openDiscardInstead(t.cardId,t.what);
  else if(t.kind==='choose') openChoose(t.cardId,t.what);
  else if(t.kind==='riot') openRiotChoice(t.cardId);   // v0.99.116 CR 702.136a
  else if(t.kind==='tribute') openTributeChoice(t.cardId,t.n);   // v0.99.130 CR 702.104a
  else if(t.kind==='sagaSac') { state.sagaWait = (state.sagaWait || []).concat([t.cardId]); sagaCheck(); }
}
// v0.94.5 How much life the "you may pay N life; if you don't, it enters tapped" question costs (shocklands pay 2; the modal double-faced lands such as Soporific Springs pay 3). 0 = no such question.
function shockLife(c) {
  if (!c || c.token) return 0; if (SHOCKS.has(norm(c.name))) return 2;
  const m = /\byou may pay (\d+) life\.\s*if you don'?t,\s*(?:it|this land|[^.]*?) enters(?: the battlefield)? tapped/i.exec(cardText(c)); return m ? +m[1] : 0;
}
function shockLandChoice(c) { return shockLife(c) > 0; }
// Everything a land does as it enters the battlefield by any route (played, fetched, put there by an effect):
// the shockland question and "When this enters, surveil/scry N". Tapped-ness is decided by etbTapped().
function landEntryTriggers(c, fetched) {
  if(!state||!c||!isLandName(c.name)) return;
  { const lc=entersAsLandCopy(c); if(lc && (lc.from==='graveyard' ? state.graveyard.some(x=>isLandName(x.name)) : state.battlefield.some(x=>x.id!==c.id&&isLandName(x.name)))) queueTrigger({kind:'vesuva',cardId:c.id}); }
  if(shockLandChoice(c)) queueTrigger({kind:'shock',cardId:c.id,fetched:!!fetched});
  const etb=landETBTrigger(c); if(etb) ttPush(c,'etb',{card:c},etb);
}
function queueTrigger(t) { if(state && t) state.pendingTriggers.push(t); }
function resumePhase() {
  if(!state) return; state.phasePause=false;
  if(state.pendingTriggers.length) resolvePendingTrigger();
  else render();
}
// ---- contextual mana costs ("This spell costs {2} less to cast for each basic land type ...")
// "for each Locus on the battlefield" / "for each Goblin you control": permanents with that type or subtype. ctrl 'you' counts only yours
// (the app only tracks your side, so "on the battlefield" is your permanents too).
function countPermsOf(what) {
  const w = singularWord(String(what).trim().toLowerCase().replace(/^(?:other|another)\s+/, ''));
  if (!w || !state) return 0;
  return state.battlefield.filter(c => { const ti = permTypeInfo(c); return ti.subs.has(w) || ti.types.has(w); }).length;
}
// v0.95.3 One quantity reader for every "for each ..." / "equal to the number of ..." amount. It knows counters on the source ("burden counter on ~",
// "+1/+1 counter on it", "counter on this artifact") and falls back to countForEach for everything else, so each effect only asks eachQty(phrase, obj).
// Returns a number, or null when the wording is not understood (callers then say so instead of guessing 1).
function counterKey(k) { k = String(k || '').toLowerCase().replace(/\u2212/g, '-'); return k === '+1/+1' ? 'plus' : k === '-1/-1' ? 'minus' : k; }
function counterCount(c, kind) { if (!c) return 0; const cc = typeof c.counters === 'number' ? { plus: c.counters } : (c.counters || {}); if (!kind) return Object.values(cc).reduce((a, b) => a + (+b || 0), 0) + (c.loyalty || 0) * 0; return cc[counterKey(kind)] || 0; }
// v0.99.135 what a spell's or ability's cost sacrificed, as it last existed on the battlefield (608.2h): the spell card or the ability object keeps it
function sacLkiOf(obj) { const a = (obj && obj.spellCard && obj.spellCard.sacLki) || (obj && obj.sacLki) || null; return a && a.length ? a[0] : null; }
function eachQty(phrase, obj) {
  let p = String(phrase || '').trim().replace(/[.,;]+$/, '').replace(/\u2019/g, "'");
  { const sm = /^(?:the )?sacrificed (?:creature|artifact|permanent|land)'s (power|toughness|mana value)$/i.exec(p); if (sm) { const l = sacLkiOf(obj); return l ? (/power/i.test(sm[1]) ? l.p : /toughness/i.test(sm[1]) ? l.t : l.mv) : null; } }   // v0.99.135 608.2h
  const src = obj && obj.sourceId ? (findCard(obj.sourceId) || {}).card : null;
  if (src) { const nm = src.name.split(' // ')[0]; if (nm) p = p.split(nm).join('~'); }
  const m = p.match(/^(?:(\+1\/\+1|[\u2212-]1\/[\u2212-]1|[a-z][a-z'-]*) )?counters?(?: of any kind)? on (~|it|this [a-z]+|that [a-z]+)$/i);
  if (m) { if (!src) return 0; const kind = m[1] && !/^(?:a|an|the|each)$/i.test(m[1]) ? m[1] : ''; return counterCount(src, kind); }
  return countForEach(p, src);
}
// v0.99.139 "for each colorless creature you control", "for each other creature you control with power 4 or greater": the whole phrase is counted, not just its card type
// (Tomb of the Spirit Dragon counted every creature). undefined = not a phrase of this form, null = a part of it can't be checked.
function nphCount(phrase, src) {
  { const cm = /^(?:each )?colou?rs? among (.+)$/i.exec(String(phrase || '').trim()); if (cm) { const r = colorsAmong(cm[1], src); return r ? r.length : null; } }   // v0.99.140 src/87-colors.js
  const p = ' ' + String(phrase || '').trim().replace(/^(?:each|an?) /i, '').replace(/ on the battlefield$/i, ''), f = nphScan(p); if (!f || f.alts.some(a => a.player)) return undefined;
  if (f.len < p.length) return undefined; if (f.unread) return null; if (f.ctrl !== 'you' && !/ on the battlefield$/i.test(String(phrase).trim())) return f.ctrl === 'opp' ? null : undefined;
  const other = f.other || f.alts.some(a => a.adj.some(g => g.includes('other') || g.includes('another'))); if (other && !src) return undefined;
  return state.battlefield.filter(c => !c.opp && !(other && c.id === src.id) && nphMatch(c, f)).length;
}
// "draw a card for each ..." / "you lose 1 life for each ..." -> { n: per-step amount, what, total }
function forEachAmount(tx, verbRe, obj) {
  const m = String(tx || '').match(new RegExp('\\b' + verbRe + '\\s+(a|an|one|two|three|four|five|\\d+)\\s+(?:cards?|life)\\s+for each ([^.,;]+)', 'i')); if (!m) return null;
  const per = wnum(m[1]) || 1; return { per, what: m[2].trim(), now: () => { const q = eachQty(m[2], obj); return q === null ? null : per * q; } };
}
function countForEach(phrase, src) {
  if (!state) return 0;
  { const n = nphCount(phrase, src); if (n !== undefined) return n; }
  const t = phrase.toLowerCase();
  const bf = state.battlefield;
  const typeOf = c => (c.token ? permTypeLine(c) : (() => { const i = cardInfo(c.name); return i && i.t ? i.t.split(' // ')[0] : ''; })());   // v0.95.0 a token counts as what it is (an artifact creature token is an artifact)
  { const mm = t.match(/\b(white|blue|black|red|green|colorless) mana (?:in your (?:mana )?pool|you have)\b/); if (mm) return (state.manaPool || {})[{ white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G', colorless: 'C' }[mm[1]]] || 0; if (/\bmana in your (?:mana )?pool\b/.test(t)) return manaTotal(); }   // Omnath, Locus of Mana
  if (/^(?:each )?opponents? who (?:lost life|has lost life|was dealt damage|were dealt damage) this turn$/.test(t.trim())) return state.oppLifeLostTurn === state.turn ? 1 : 0;   // v0.99.76 Kaito, Bane of Nightmares (one opponent in a goldfish game)
  if (/^(?:each |an? )?(?:creature|permanent|artifact|enchantment|land|nonland permanent)s? destroyed this way$/.test(t.trim())) return state.wayDestroyed || 0;
  if (/^(?:each |an? )?(?:creature|permanent|artifact|enchantment|land|nonland permanent)s? exiled this way$/.test(t.trim()) && state.wayExiled) return state.wayExiled;   // v0.99.140 counted as "Exile all ..." resolves (src/67)
  if (/^(?:each |an? )?(?:creature|permanent|artifact|enchantment|land|nonland permanent)s? sacrificed this way$/.test(t.trim())) return state.waySacrificed || 0;   // v0.99.135 Plunge into Darkness (src/79-any-amount.js)   // v0.99.111 Fumigate
  if (/^(?:the number of )?times? (?:it|~|this \w+|he|she) was kicked$/.test(t.trim())) return src ? (src.kicks || []).length : null;   // v0.99.141 multikicker (702.33c-d)
  if (/basic land type/.test(t)) return domainCount();
  if (/^(?:the number of )?(?:attacking creatures|creatures attacking)(?: you control)?$/.test(t.trim())) { const ids = new Set(((state.combat && state.combat.attackers) || []).map(a => a && a.id !== undefined ? a.id : a)); return bf.filter(c => ids.has(c.id)).length; }   // v0.99.124 Mishra, Claimed by Gix: "where X is the number of attacking creatures"
  { const cd = t.trim().match(/^(?:each )?cards? you(?:'ve| have) (cycled or discarded|cycled|discarded) this turn$/); if (cd) return memCount(cd[1] === 'cycled' ? 'cycled' : 'discarded'); }   // v0.99.121 Hollow One (a cycled card is also discarded, 702.29a)
  if (/^(?:each )?cards? with (?:a )?cycling(?: abilit(?:y|ies))? in your graveyard$/.test(t.trim())) return state.graveyard.filter(hasCycling).length;   // v0.99.121 702.29f: typecycling counts (Vile Manifestation, Zenith Flare)
  if (/instant and sorcery card/.test(t) || /instant or sorcery card/.test(t)) return state.graveyard.filter(c => /\b(Instant|Sorcery)\b/.test(typeOf(c))).length;
  if (/card in your graveyard/.test(t)) return state.graveyard.length;
  // v0.96.10 CR 613.1d/205.1: count permanents by their CURRENT card types (type-changing effects and token types included), not by the printed type line
  const isType = (c, ty) => { try { return permTypeInfo(c).types.has(ty); } catch (e) { return new RegExp('\\b' + ty + '\\b', 'i').test(typeOf(c)); } };
  { const wk = t.match(/^(?:each |an? )?(creature|artifact|enchantment|permanent|land)s? you control with ([a-z ]+?)\.?$/);   // v0.99.119 "for each creature you control with flying" (Winged Portent): only those with the keyword
    if (wk) { const kw = wk[2].trim(); if (!GRANTABLE.includes(kw) && !/^(?:flying|reach|trample|haste|vigilance|deathtouch|lifelink|menace|defender|indestructible|hexproof|first strike|double strike)$/.test(kw)) return null; return bf.filter(c => (wk[1] === 'permanent' || isType(c, wk[1])) && hasKw(c, kw)).length; } }
  if (/creature (card )?you control(?! with)|creature on the battlefield(?! with)/.test(t)) return bf.filter(c => isType(c, 'creature')).length;   // v0.99.119 a "with ..." it can't read is not counted as every creature
  if (/artifact you control/.test(t)) return bf.filter(c => isType(c, 'artifact')).length;
  if (/enchantment you control/.test(t)) return bf.filter(c => isType(c, 'enchantment')).length;
  if (/land you control/.test(t)) return bf.filter(c => isLandName(c.name)).length;
  if (/card in your hand/.test(t)) return state.hand.length;
  { const m = t.match(/^(?:each |an? )?([a-z][a-z'-]*)(?: you control| on the battlefield)?\.?$/); if (m && m[1] !== 'card' && m[1] !== 'permanent') { const n = countPermsOf(m[1]); if (n || /locus|goblin|elf|zombie|spirit|treasure|clue|food|army|orc/.test(m[1]) || isKnownSubtype(m[1])) return n; } }   // v0.99.116 none of a real subtype is a real 0 (Lashwrithe with no Swamps)
  return null;   // unsupported wording
}
function symCmc(mc) {
  let n = 0, m; const re = /\{([^}]+)\}/g;
  while ((m = re.exec(mc || ''))) n += /^\d+$/.test(m[1]) ? +m[1] : (m[1].toUpperCase() === 'X' ? 0 : 1);
  return n;
}
