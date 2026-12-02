// ---- v0.99.121 Cycling and typecycling (702.29), as the Comprehensive Rules (6 November 2026) define them:
//  - "Cycling [cost]" means "[Cost], Discard this card: Draw a card." It works only while the card is in your hand, any time you have priority (702.29a).
//  - "[Type]cycling [cost]" means "[Cost], Discard this card: Search your library for a [type] card, reveal it, and put it into your hand. Then shuffle
//    your library." The type can be a subtype, card type, supertype or a combination (702.29e): Islandcycling, basic landcycling, Wizardcycling,
//    artifact landcycling. One line can hold several ("Islandcycling {2}, swampcycling {2}"): each is a separate ability.
//  - Typecycling abilities are cycling abilities and their costs are cycling costs (702.29f): "whenever you cycle", "can't cycle", cost changes to
//    cycling and "a card with cycling" all include them. A permanent can also give cards in your hand cycling ("Each land card in your hand has cycling {R}").
//  - "When you cycle this card" means "when you discard this card to pay the cost of a cycling ability" (702.29c). It can't trigger from the battlefield,
//    so it works from the zone the card went to (113.6k), and it goes on the stack above the cycling ability, so it resolves first.
//    "Cycles or discards" triggers once for a cycled card (702.29d).
const CYCLE_HEAD = "([A-Za-z][A-Za-z'-]*(?: [a-z][a-z'-]*)?)?";
const CYCLE_MANA_RE = new RegExp('^' + CYCLE_HEAD + 'cycling\\s+((?:\\{[^}]+\\})+)$', 'i');
const CYCLE_DASH_RE = new RegExp('^' + CYCLE_HEAD + 'cycling\\s*[\\u2014\\u2013]\\s*(.+?)\\.?$', 'i');
const CYCLE_GRANT_RE = /^Each ([A-Za-z' -]+?) card in (?:your|each player's) hand has ([a-z ]*?)cycling ((?:\{[^}]+\})+)\.?$/i;
const CYCLE_GRANT_ALL_RE = /^Cards in (?:your|each player's) hand have ([a-z ]*?)cycling ((?:\{[^}]+\})+)\.?$/i;
const CYCLE_CUT_RE = /^Cycling abilities you activate cost ((?:\{\d+\})+) less to activate\.?$/i;
const CYCLE_ZERO_FIRST_RE = /^You may pay \{0\} rather than pay the cycling cost of the first card you cycle each turn\.?$/i;
const CYCLE_ZERO_HAND_RE = /^As long as you have (\w+) or more cards in hand, you may pay \{0\} rather than pay cycling costs\.?$/i;
const CYCLE_CANT_RE = /^Players can't cycle cards\.?$/i;
const TYPE_WORDS_LOWER = /^(?:artifact|battle|creature|enchantment|instant|kindred|land|planeswalker|sorcery|tribal|basic|legendary|ongoing|snow|world|historic|permanent)$/i;
// "basic land" -> "a basic land card"; "island" -> "an Island card" (Oracle capitalises subtypes and writes card types and supertypes in lower case)
function cycleTypeText(type) {
  const w = String(type || '').trim().split(/\s+/).map(x => TYPE_WORDS_LOWER.test(x) ? x.toLowerCase() : x.charAt(0).toUpperCase() + x.slice(1).toLowerCase()).join(' ');
  return (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w + ' card';
}
function cycleSearchText(type) { return `Search your library for ${cycleTypeText(type)}, reveal it, put it into your hand, then shuffle.`; }
// Every cycling ability the card has right now: printed (any zone, 702.29b) and, while it is in your hand, given by a permanent.
// Each is { type ('' for plain cycling), label, comps (the cost), mana, granted (the permanent that gives it), text (what it does) }.
function cyclingAbilities(c) {
  if (!c || c.token) return [];
  const out = [], seen = new Set();
  const push = (type, mana, other, granted) => {
    type = String(type || '').trim().toLowerCase();
    const head = type ? type.charAt(0).toUpperCase() + type.slice(1) + 'cycling' : 'Cycling', label = mana ? `${head} ${mana}` : `${head} — ${other}`;
    if (seen.has(label.toLowerCase())) return; seen.add(label.toLowerCase());
    out.push({ type, head, cost: mana || other, label, comps: mana ? [{ k: 'mana', mana }] : parseCostComps(other, String(c.name).split(' // ')[0]), mana: mana || '', granted: granted || '', text: type ? cycleSearchText(type) : 'Draw a card.' });
  };
  for (const raw of String(cardText(c) || '').replace(/\([^)]*\)/g, '').split('\n')) {
    const line = raw.trim(); if (!/cycling/i.test(line)) continue;
    let m = CYCLE_DASH_RE.exec(line); if (m) { push(m[1], '', m[2]); continue; }
    if (/\.\s*$/.test(line)) continue;   // a sentence about cycling, not a keyword line
    for (const part of line.split(/,\s*/)) if ((m = CYCLE_MANA_RE.exec(part.trim()))) push(m[1], m[2]);
  }
  if (state && state.hand.some(x => x.id === c.id)) for (const g of state.battlefield) {
    for (const raw of String(cardText(g) || '').replace(/\([^)]*\)/g, '').replace(/[’]/g, "'").split('\n')) {
      const ln = raw.trim(); let m;
      if ((m = CYCLE_GRANT_RE.exec(ln)) && descMatchesCard(`a ${m[1]} card`, c.name)) push(m[2], m[3], '', g.name);
      else if ((m = CYCLE_GRANT_ALL_RE.exec(ln))) push(m[1], m[2], '', g.name);
    }
  }
  return out;
}
const hasCycling = c => !!c && !c.token && cyclingAbilities({ name: c.name }).length > 0;   // "a card with cycling" finds typecycling too (702.29f)
// Cost changes (702.29f, 601.2f). A reduction of generic mana only reduces the generic part (118.7a); X is chosen first (107.3a).
function cycleCostCut() {
  let n = 0; const src = [];
  for (const { g, ln } of globalLines()) { const m = CYCLE_CUT_RE.exec(ln); if (m) { n += (m[1].match(/\{(\d+)\}/g) || []).reduce((a, x) => a + parseInt(x.slice(1), 10), 0); src.push(g.name); } }
  return { n, src };
}
function cycleZeroSource() {   // the permanent that lets you pay {0} rather than the cycling cost right now, or ''
  for (const { g, ln } of globalLines()) {
    if (CYCLE_ZERO_FIRST_RE.test(ln) && memCount('cycled') === 0) return g.name;
    const m = CYCLE_ZERO_HAND_RE.exec(ln); if (m && state.hand.length >= CS_NUM(m[1])) return g.name;   // the card being cycled is still in your hand as the cost is determined
  }
  return '';
}
function cycleBlocked() { const x = globalHas(CYCLE_CANT_RE); return x ? `${x.g.name}: players can't cycle cards` : ''; }
function cyclingCostNow(ab, x, zero) {   // -> the mana to pay for this activation
  if (zero) return '';
  let mana = manaOf(ab.comps); if (/\{X\}/i.test(mana)) mana = costWithX(mana, x || 0);
  const cut = cycleCostCut(); if (cut.n && mana) mana = reduceGenericBy(mana, cut.n);
  return mana;
}
function cycleMaxX(ab) { const pool = (state && state.manaPool) || {}; let best = -1; for (let x = 0; x <= 40; x++) { if (manaPaymentAllocation(manaCostParts(cyclingCostNow(ab, x)), pool, manaSources(), null).ok) best = x; else break; } return best; }
function cycledThisTurn() { const m = memCur(); return m ? (m.cycledIds || []).slice() : []; }
// Activating a cycling ability: choose {0} instead if a permanent allows it, choose X, pay, discard the card (the cost: "cycle" triggers), then the
// ability goes on the stack. Its "when you cycle this card" triggers go on above it.
function cycleCard(id, k) {
  const f = findCard(id); if (!f || f.zone !== 'hand') return;
  const c = f.card, ab = cyclingAbilities(c)[k || 0]; if (!ab) return;
  if (!state || state.phase !== 'play' || holdForTriggers() || state.discarding || state.step === 0 || state.step === CLEANUP) { toast('Cannot cycle now', 'You can cycle when you have priority (not during untap or cleanup).'); return; }
  { const why = cycleBlocked(); if (why) { toast("Can't cycle", `${why}. That includes typecycling (rule 702.29f).`); return; } }
  const rest0 = ab.comps.filter(q => q.k !== 'mana' && q.k !== 'other');
  const pay = (zero, x) => {
    const rest = zero ? [] : rest0, mana = cyclingCostNow(ab, x, zero);
    { const why = compsFeasible(rest, id); if (why) { toast('Cannot pay the cost', why); return; } }
    if (mana && !manaPaymentAllocation(manaCostParts(mana), state.manaPool || {}, manaSources(), null).ok) { toast('Cannot cycle', 'Not enough mana.'); return; }
    gatherCosts(c, rest, picks => {
      const finish = ids => {
        if (!findCard(id) || findCard(id).zone !== 'hand') return;
        snap(); tapManaIds(ids || []);
        applyCostPicks(c, picks, rest.filter(q => q.k === 'life').reduce((a, q) => a + q.n, 0));
        const what = ab.type ? ab.head : 'cycling', cut = !zero && cycleCostCut();
        snapMuted = true; costHold = true; discardHow = 'cycle';
        try {
          log(`${c.name}: ${ab.type ? 'used ' + what : 'cycled'} (${zero ? `paid {0} instead, ${zero}` : ab.label + (x !== undefined ? `, X = ${x}` : '') + (cut && cut.n ? `, ${cut.src.join(', ')}: {${cut.n}} less` : '')})${ab.granted ? ` — given by ${ab.granted}` : ''}`);
          moveCard(id, 'graveyard');
          fireTrigger('cycle', { card: c, x });
        } finally { snapMuted = false; costHold = false; discardHow = null; }
        state.stack.push({ ability: true, id: state.nextId++, name: `${c.name} — ${what}`, sourceId: null, sourceName: c.name, cost: ab.label, text: ab.text, cycling: ab.type || true });
        state.priority = { active: true, passed: false };
        render(); openStack(); flushTriggers();
      };
      if (!mana) { finish([]); return; }
      if (teach('stackGuidance')) { openManaPayment(c, finish, mana, ab.type ? `Pay and use ${ab.head.toLowerCase()}` : 'Pay and cycle'); return; }
      const plan = manaPaymentAllocation(manaCostParts(mana), state.manaPool || {}, manaSources(), null);
      state.manaPool = plan.pool; finish(plan.used.map(i => manaSources()[i].card.id));
    });
  };
  const withX = zero => {
    if (zero || !/\{X\}/i.test(manaOf(ab.comps))) { pay(zero, zero && /\{X\}/i.test(manaOf(ab.comps)) ? 0 : undefined); return; }   // paying {0} instead: the cost paid has no X, so X is 0 (107.3b)
    const max = cycleMaxX(ab); if (max < 0) { toast('Cannot cycle', 'You cannot pay even the fixed part of the cost (X = 0).'); return; }
    const m = modal(`${c.name}: choose X`, { width: 460, sticky: true, onCancel: () => {} });
    const inp = h('input', { type: 'number', min: 0, max, value: max, style: 'width:80px;font-size:18px' }), total = h('div', { class: 'psub' });
    const val = () => Math.max(0, Math.min(max, parseInt(inp.value, 10) || 0));
    const upd = () => total.replaceChildren('Total cost with X = ', h('b', { text: String(val()) }), ': ', symbols(cyclingCostNow(ab, val())) || 'no mana'); inp.addEventListener('input', upd); upd();
    m.body.append(h('div', { class: 'psub', text: `X is chosen as you activate the ability (rule 107.3a). With your current mana, X can be at most ${max}.` }), h('div', { class: 'row' }, h('span', { class: 'nm', text: 'Value of X' }), inp), total);
    m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: ab.type ? 'Pay' : 'Cycle', onclick: () => { const x = val(); m.close(); pay('', x); } }));
  };
  const zs = cycleZeroSource();
  if (!zs) { withX(''); return; }
  const m = modal(`${c.name}: ${ab.label}`, { width: 480, sticky: true, onCancel: () => {} });
  m.body.append(h('div', { class: 'psub', text: `${zs} lets you pay {0} rather than pay the cycling cost (an alternative cost: you still discard the card).` }));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { text: `Pay ${ab.cost}`, onclick: () => { m.close(); withX(''); } }), h('button', { class: 'primary', text: `Pay {0} (${zs})`, onclick: () => { m.close(); withX(zs); } }));
}
// The hand menu: one entry per cycling ability.
function cycleMenuItems(c) {
  const blocked = cycleBlocked();
  return cyclingAbilities(c).map((ab, k) => {
    const cost = ab.cost || 'free';
    const label = ab.type ? `${ab.head} (${cost}) — find ${cycleTypeText(ab.type)}` : `Cycle (${cost})`;
    return { label: label + (blocked ? ' — not now' : ''), title: blocked || (ab.type ? `Pay the cost and discard this card: ${ab.text}` : 'Pay the cost and discard this card: draw a card') + (ab.granted ? ` (given by ${ab.granted})` : ''), fn: () => cycleCard(c.id, k) };
  });
}
// Parsing of the cycling trigger conditions (lower case, the card's name already replaced by ~). parseTriggers (src/04) asks this first.
function cycleTrigger(cond) {
  const self = '(?:~|this card)';
  if (new RegExp(`^when(?:ever)? you cycle ${self}$`).test(cond)) return { ev: 'cycle-self' };   // 702.29c
  if (new RegExp(`^when(?:ever)? you cast or cycle ${self}$`).test(cond)) return { ev: 'cast-self', extra: [{ ev: 'cycle-self' }] };   // Warped Tusker: two trigger conditions (113.6k)
  if (new RegExp(`^when(?:ever)? you cycle ${self} and when (?:~|this \\w+) dies$`).test(cond)) return { ev: 'cycle-self', extra: [{ ev: 'dies-self' }] };   // the Sojourners
  if (new RegExp(`^whenever you cycle ${self} or cycle another card while (?:~|this \\w+) is on the battlefield$`).test(cond)) return { ev: 'cycle-self', extra: [{ ev: 'discard', cyc: true, another: true }] };   // Astral Drift
  if (/^whenever (?:a player|any player) cycles (?:a|another) card$/.test(cond)) return { ev: 'discard', cyc: true, another: /another/.test(cond) };   // in a goldfish game only you cycle
  return null;
}
// The card model (src/37): lines about cycling that the app carries out.
function cycleLineNote(line) {
  const s = String(line || '').trim().replace(/[’]/g, "'");
  if (CYCLE_DASH_RE.test(s) || (!/\.\s*$/.test(s) && s.split(/,\s*/).some(p => CYCLE_MANA_RE.test(p.trim())))) {
    const parts = []; let m;
    if ((m = CYCLE_DASH_RE.exec(s))) parts.push(m[1] || ''); else for (const p of s.split(/,\s*/)) if ((m = CYCLE_MANA_RE.exec(p.trim()))) parts.push(m[1] || '');
    const types = parts.map(t => t.trim().toLowerCase());
    if (types.every(t => !t)) return 'Cycling (702.29a): right-click the card in your hand and choose Cycle. The app pays the cost, discards the card (cycle and discard abilities trigger) and puts "draw a card" on the stack.';
    return `Typecycling (702.29e): right-click the card in your hand and choose ${types.filter(Boolean).map(t => t.charAt(0).toUpperCase() + t.slice(1) + 'cycling').join(' or ')}. The app pays the cost, discards the card (it counts as cycling, 702.29f) and puts "search your library for ${types.filter(Boolean).map(cycleTypeText).join(' / ')}, reveal it, put it into your hand, then shuffle" on the stack.`;
  }
  if (CYCLE_GRANT_RE.test(s) || CYCLE_GRANT_ALL_RE.test(s)) return 'Gives cycling (613.1f): while this is on the battlefield, each matching card in your hand has that ability; it appears in the card’s right-click menu.';
  if (CYCLE_CUT_RE.test(s)) return 'Cycling cost reduction (702.29f, 118.7a): the app takes it off the generic part of every cycling and typecycling cost you pay.';
  if (CYCLE_ZERO_FIRST_RE.test(s) || CYCLE_ZERO_HAND_RE.test(s)) return 'Alternative cycling cost (702.29f, 118.9): when it applies, the app asks whether to pay {0} instead (you still discard the card).';
  if (CYCLE_CANT_RE.test(s)) return "Can't cycle (702.29f, 101.2): while this is on the battlefield the app refuses every cycling and typecycling ability.";
  return null;
}
