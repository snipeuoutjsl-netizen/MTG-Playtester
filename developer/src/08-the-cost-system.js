// ---------------------------------------------------------------- the cost system (v0.46)
// One model for what it costs to cast a spell or activate an ability (rules 601.2b-h):
//   1. choose HOW to pay: the normal cost, an alternative cost (evoke, "exile a blue card from your hand"...), optional extras (kicker)
//   2. work out the total: printed cost + increases (Thalia) - reductions (Goblin Electromancer, "costs {2} less for each...")
//   3. choose what pays the non-mana parts (which creature to sacrifice, which card to discard...)
//   4. Delve / Convoke / Improvise: cards that pay part of the mana
//   5. pay the mana (floating mana first, then lands)
// Nothing changes in the game until every choice is made; cancelling at any window leaves the game untouched.
const numw = w => (String(w).toLowerCase() === 'another' ? 1 : numOf(w));
const PICK_KINDS = ['sac', 'discard', 'exile', 'tapOther', 'bounce', 'blight', 'reveal', 'behold', 'forage', 'tapPower'];   // v0.99.150 teamwork (702.194a)   // v0.99.132 behold (701.4a), forage (701.61a)

function splitCostParts(t) {
  return String(t || '').replace(/’/g, "'").replace(/\.$/, '')
    .split(/,\s*(?![^{]*\})|\s+and\s+(?=(?:exile|discard|sacrifice|tap|return|pay|remove)\b)/i)
    .map(x => (x || '').trim().replace(/^and\s+/i, '')).filter(Boolean)
    .reduce((a, x) => { const prev = a[a.length - 1];   // v0.99.147 "Sacrifice an artifact, enchantment, or token" (Bargain, 702.166a) is one cost with a list of nouns, not three costs
      if (prev && /^[a-z]/.test(x) && !/^(?:(?:and\/)?or\s+)?(?:pay|sacrifice|discard|exile|reveal|tap|untap|return|remove|put|mill|blight|behold|forage|collect|waterbend|draw|lose|create)\b/i.test(x) && /^(?:sacrifice|exile|discard|return|reveal|tap|untap)\s+(?:an?|another|one|two|three|\d+)\s/i.test(prev) && /^(?:(?:and\/)?or\s+)?(?:an?\s+)?[a-z-]+$/i.test(x)) a[a.length - 1] = prev + ', ' + x; else a.push(x); return a; }, []);
}
// "blue card", "creature or artifact", "another creature", "untapped Elf", "land card" -> a filter object
function parseCostFilter(phrase) {
  let s = String(phrase || '').toLowerCase().replace(/\b(?:you control|from your hand|from your graveyard|in your graveyard|on the battlefield)\b/g, ' ').replace(/\bcards?\b/g, ' ').trim();
  const f = { alts: [], other: false, untapped: false, text: String(phrase || '').trim() };
  { const pw = s.match(/\bwith power (\d+) or greater\b/); if (pw) { f.minPower = +pw[1]; s = s.replace(pw[0], ' ').trim(); } }   // v0.96.2 casualty
  if (/\b(?:another|other)\b/.test(s)) { f.other = true; s = s.replace(/\b(?:another|other)\b/g, ' '); }
  if (/\buntapped\b/.test(s)) { f.untapped = true; s = s.replace(/\buntapped\b/g, ' '); }
  // v0.99.53 words inside one alternative all apply (CR 205.2/205.4: "artifact creature" is both, "nontoken creature" excludes tokens);
  // "or" separates alternatives, and an alternative with only adjectives takes the type of the last one ("a red or green creature")
  const SUPERS = ['basic', 'legendary', 'snow', 'world'];
  for (const part of s.split(/\s+(?:and\/)?or\s+|,\s*(?:(?:and\/)?or\s+)?/)) {   // "creatures and/or lands" is either (v0.99.141)
    const a = { types: [], colors: [], subs: [], nonland: false, notTypes: [], token: null, colorless: false, multicolored: false, tapped: false };
    for (const w0 of part.trim().split(/\s+/)) {
      if (!w0 || w0 === 'a' || w0 === 'an' || w0 === 'one') continue;
      const w = singularWord(w0); let m;
      if (w === 'nonland') a.nonland = true;
      else if (w === 'nontoken') a.token = false;
      else if (w === 'token') a.token = true;
      else if (w === 'colorless') a.colorless = true;
      else if (w === 'multicolored') a.multicolored = true;
      else if (w === 'tapped') a.tapped = true;
      else if ((m = w.match(/^non-?(creature|artifact|enchantment|planeswalker|battle|legendary|basic|snow)$/))) a.notTypes.push(m[1]);
      else if (COLOR_LETTER[w]) a.colors.push(COLOR_LETTER[w]);
      else if (TYPE_WORDS.includes(w) || w === 'instant' || w === 'sorcery' || SUPERS.includes(w)) a.types.push(w);
      else a.subs.push(w);
    }
    f.alts.push(a);
  }
  { const last = [...f.alts].reverse().find(a => a.types.length || a.subs.length);
    if (last) for (const a of f.alts) if (a !== last && !a.types.length && !a.subs.length && a.token !== true) {   /* v0.99.147 "token" is a noun: "an artifact, enchantment, or token" (Bargain) */ a.types = last.types.slice(); a.subs = last.subs.slice(); } }
  if (!f.alts.length) f.alts.push({ types: [], colors: [], subs: [], nonland: false });
  return f;
}
function cardMatchesFilter(c, f, srcId) {
  if (f.other && c.id === srcId) return false;
  if (f.untapped && c.tapped) return false;
  if (f.minPower && ptCalc(c).p < f.minPower) return false;
  const p = permTypeInfo(c), cols = effColors(c);
  return f.alts.some(a => (!a.types.length || a.types.every(t => p.types.has(t))) && (!a.colors.length || a.colors.some(x => cols.includes(x)))
    && (!a.subs.length || a.subs.some(sb => p.subs.has(sb))) && (!a.nonland || !p.types.has('land'))
    && !(a.notTypes || []).some(t => p.types.has(t)) && (a.token == null || !!c.token === a.token)
    && (!a.colorless || !cols.length) && (!a.multicolored || cols.length > 1) && (!a.tapped || !!c.tapped));
}
// Parse a cost string ("{2}, {T}, Sacrifice a creature") into components.
function parseCostComps(text, short) {
  const nameRe = String(short || '~').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const out = [];
  for (const part of splitCostParts(text)) {
    let m;
    if (/^\{T\}$/i.test(part)) out.push({ k: 'tap' });
    else if (/^(?:\{[^}]+\})+$/.test(part)) out.push({ k: 'mana', mana: part });
    else if (new RegExp('^Sacrifice (?:' + nameRe + '|this \\w+|~|it)$', 'i').test(part)) out.push({ k: 'sacSelf' });
    else if ((m = part.match(new RegExp('^Remove (a|an|one|two|three|\\d+) (\\+1/\\+1|[\\u2212-]1/[\\u2212-]1) counters? from (?:' + nameRe + '|this \\w+|~|it)$', 'i')))) out.push({ k: 'removeCounter', n: numw(m[1]), kind: /^\+/.test(m[2]) ? 'plus' : 'minus' });
    else if ((m = part.match(/^Pay (\d+) life$/i))) out.push({ k: 'life', n: +m[1] });
    else if (/^Pay X life$/i.test(part)) out.push({ k: 'life', n: 0, x: true, text: part });
    else if ((m = part.match(/^Pay life equal to (.+)$/i)) && (() => { try { return countExpr(m[1]); } catch (e) { return null; } })()) { const ex = m[1]; out.push({ k: 'life', get n() { const r = countExpr(ex); return r ? r.n : 0; }, text: part }); }   // v0.99.145 War Room   // v0.99.144 Toxic Deluge: X is chosen as it is cast
    else if ((m = part.match(/^Pay ((?:\{[^}]+\})+)$/i))) out.push({ k: 'mana', mana: m[1] });   // v0.99.121 "you may pay {0} rather than pay this spell's mana cost" (Mindbreak Trap)
    else if ((m = part.match(/^Have (?:an opponent|target opponent|each other player|each opponent) gain (\d+) life$/i))) out.push({ k: 'oppLife', n: +m[1], text: part });   // v0.99.121 Invigorate, Reverent Silence (one opponent in a goldfish game)
    else if ((m = part.match(/^Discard (a|an) (.+?) card and another card$/i))) { out.push({ k: 'discard', n: 1, f: parseCostFilter(m[2]), text: `Discard ${m[1]} ${m[2]} card` }); out.push({ k: 'discard', n: 1, f: parseCostFilter('card'), text: 'Discard another card' }); }   // v0.99.121 Foil: two cards, one of them of that kind
    else if ((m = part.match(/^Exile (a|an) (.*?)\s*card with mana value X from your hand$/i))) out.push({ k: 'exile', n: 1, zone: 'hand', f: parseCostFilter(m[2] || 'card'), text: part, xMV: true });   // v0.99.121 Sickening Shoal: X is the exiled card's mana value
    else if ((m = part.match(/^Sacrifice (a|an|another|one|two|three|four|five|six|\d+) (.+)$/i))) out.push({ k: 'sac', n: numw(m[1]), f: parseCostFilter((/^another$/i.test(m[1]) ? 'another ' : '') + m[2]), text: part });
    else if (/^Discard (?:this card|~|it)$/i.test(part) || new RegExp('^Discard ' + nameRe + '$', 'i').test(part)) out.push({ k: 'discardSelf' });
    else if ((m = part.match(/^Discard (a|an|one|two|three|\d+) cards? at random$/i))) out.push({ k: 'discard', n: numw(m[1]), f: parseCostFilter('card'), text: part, random: true });   // v0.99.141 Sonic Burst
    else if ((m = part.match(/^Discard (a|an|one|two|three|four|five|\d+) (.+?)s?$/i))) out.push({ k: 'discard', n: numw(m[1]), f: parseCostFilter(m[2]), text: part });
    else if ((m = part.match(/^Exile (a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+) (.*?)\s*cards? from your (graveyard|hand)$/i))) out.push({ k: 'exile', n: numw(m[1]), zone: m[3].toLowerCase(), f: parseCostFilter(m[2]), text: part });
    else if ((m = part.match(/^Exile (a|an|another|one|two|three|\d+) (.+?) you control$/i))) out.push({ k: 'exile', n: numw(m[1]), zone: 'battlefield', f: parseCostFilter((/^another$/i.test(m[1]) ? 'another ' : '') + m[2]), text: part });   // v0.99.134 "Exile a creature you control" (The Soul Stone): a permanent you control, chosen as you pay (602.2b)
    else if ((m = part.match(/^Tap (a|an|one|two|three|four|five|six|\d+) untapped (.+?)(?: you control)?$/i))) out.push({ k: 'tapOther', n: numw(m[1]), f: parseCostFilter('untapped ' + m[2]), text: part });
    else if ((m = part.match(/^Return (a|an|one|two|three|four|five|\d+) (.+?) you control to (?:its|their) owner'?s? hand$/i))) out.push({ k: 'bounce', n: numw(m[1]), f: parseCostFilter(m[2]), text: part });
    else if ((m = part.match(/^Blight (a|an|one|two|three|\d+)$/i))) out.push({ k: 'blight', n: 1, cnt: numw(m[1]), f: parseCostFilter('creature'), text: part });   // v0.86: put N -1/-1 counters on a creature you control
    else if ((m = part.match(/^Reveal (a|an|one|two|three|\d+) (.+?) cards? from your hand$/i))) out.push({ k: 'reveal', n: numw(m[1]), f: parseCostFilter(m[2]), text: part });   // v0.86
    else if ((m = part.match(/^Mill (a|an|one|two|three|\d+) cards?$/i))) out.push({ k: 'mill', n: numw(m[1]), text: part });   // v0.99.117 paid by the app; not more than the library holds (CR 701.17b)
    else out.push(b4bCostPart(part, nameRe) || { k: 'other', text: part });   // v0.99.132 behold, forage, waterbend, "Exile this artifact" (src/79-batch4b-actions.js)
  }
  return b4bMergeCosts(out);
}
const manaOf = comps => comps.filter(k => k.k === 'mana').map(k => k.mana).join('');

// ---- cards that can pay for a component
function compCands(comp, srcId, taken) {
  const ok = c => !taken.has(c.id) && cardMatchesFilter(c, comp.f, srcId);
  switch (comp.k) {
    case 'sac': return state.battlefield.filter(ok);
    case 'bounce': return comp.unblocked ? unblockedAttackers().filter(ok) : state.battlefield.filter(ok);   // v0.99.150 sneak returns an unblocked attacker (702.190a)
    case 'tapPower': return tapPowerCands(comp, taken);
    case 'tapOther': return state.battlefield.filter(c => !c.tapped && ok(c));
    case 'discard': case 'reveal': return state.hand.filter(c => c.id !== srcId && ok(c));
    case 'blight': return state.battlefield.filter(c => !taken.has(c.id) && permTypeInfo(c).types.has('creature'));
    case 'exile': return comp.zone === 'battlefield' ? state.battlefield.filter(c => !c.opp && ok(c)) : (comp.zone === 'hand' ? state.hand : state.graveyard).filter(c => c.id !== srcId && ok(c));
    case 'behold': return beholdCands(comp.f, srcId, taken);   // v0.99.132 a card in your hand or a permanent you control
    case 'forage': { const w = forageWays(srcId, taken); return w.foods.concat(w.gy.length >= 3 ? w.gy : []); }
  }
  return [];
}
// '' when every component can be paid right now, otherwise a plain-words reason.
function compsFeasible(comps, srcId) {
  if (!state) return '';
  const taken = new Set(); let life = 0;
  for (const comp of comps) {
    if (comp.k === 'life') life += comp.x ? 0 : comp.n;
    else if (PICK_KINDS.includes(comp.k)) {
      const c = compCands(comp, srcId, taken);
      if (comp.k === 'forage' && !c.length) return 'Forage (you have no Food and fewer than three cards in your graveyard)';
      if (comp.k === 'tapPower') { const w = tapPowerFeasible(comp, taken); if (w) return w; continue; }
      if (c.length < comp.n) return `${comp.text} (you do not have ${comp.n === 1 ? 'one' : comp.n} to use)`;
      c.slice(0, comp.n).forEach(x => taken.add(x.id));
    }
  }
  if (life && lifeLocked()) return `Pay ${life} life (your life total can't change, so you can't pay life: rule 119.8)`;   // v0.99.146
  if (life && state.life < life) return `Pay ${life} life (you have ${state.life})`;
  return '';
}

// ---- cost increases and reductions from permanents (Thalia, Goblin Electromancer, Sphere of Resistance...)
// (read in src/87-cost-changes.js; tests/costs.js checks every wording)
// Returns { base, cost, reduced, increased, why, add, cut, addSyms, cutSyms, unread } for a card in the current game.
function effectiveCost(c) {
  const i = c && cardInfo(c.name);
  const base = i && i.mc ? i.mc.split(' // ')[0] : '';
  const out = { base, cost: base, reduced: 0, increased: false, why: '', add: 0, cut: 0, addSyms: [], cutSyms: [], unread: [] };
  if (!state || !c) return out;
  const notes = [];
  for (const x of costChanges(c)) {
    if (x.unread) { out.unread.push((x.src === 'This spell' ? '' : x.src + ': ') + x.unread.replace(/~/g, c.name)); continue; }
    if (x.dir === 'more') { out.add += x.gen; out.addSyms.push(...x.syms); } else { out.cut += x.gen; out.cutSyms.push(...x.syms.map(s => ({ s, only: x.only }))); }
    notes.push(x.why);
  }
  if (c.fromGy && c.fromGy.harm && c.fromGy.harm.p > 0) { out.cut += c.fromGy.harm.p; notes.push(`Harmonize: ${c.fromGy.harm.p} less (the tapped creature's power, rule 702.180a)`); }   // v0.99.147
  out.tri = trinisphereOn(); out.anyColor = !!c.anyColorSpend;   // v0.99.25 Opposition Agent (609.4b)
  if (!base) return out;
  out.cost = costTotal(base, out); const net = symCmc(out.cost) - symCmc(base);
  if (out.tri && symCmc(costTotal(base, { ...out, tri: false })) < 3) notes.push('Trinisphere: each spell costs at least {3}');
  if (out.anyColor && out.cost !== costTotal(base, { ...out, anyColor: false })) notes.push('You may spend mana as though it were mana of any colour (CR 609.4b)');
  out.reduced = Math.abs(net); out.increased = net > 0; out.why = notes.join('; ');
  return out;
}
// The same total adjustments applied to an alternative cost.
function trinisphereOn() { return !!state && state.battlefield.some(x => !x.tapped && !x.token && /each spell that would cost less than three mana to cast costs three mana to cast/i.test(((cardInfo(x.name) || {}).tx || '').replace(/\s+/g, ' '))); }
const taxed = (mana, ec) => costTotal(mana, ec);

// ---- alternative and additional costs, read from the card's text
function altCostsFor(c) {
  const tx = cardText(c).replace(/\([^)]*\)/g, '').replace(/’/g, "'"), out = []; let m;
  for (const raw of tx.split('\n')) {
    const line = raw.trim();
    { const ak = altKwLine(line, c); if (ak) { out.push(ak); continue; } }
    { const mt = mtmteAlt(line, c); if (mt) { out.push(mt); continue; } }   // v0.99.134 CR 702.162a More Than Meets the Eye   // v0.96.2 blitz, dash, spectacle, surge
    if ((m = line.match(/^Prototype\s+((?:\{[^}]+\})+)\s*[\u2014-]\s*(\d+)\/(\d+)\s*$/i))) { out.push({ kind: 'prototype', label: `Prototype (${m[2]}/${m[3]})`, mana: m[1], comps: [], pt: `${m[2]}/${m[3]}` }); continue; }   // v0.99.115 CR 702.160: its own mana cost, colour and size
    if ((m = line.match(/^Cleave\s+((?:\{[^}]+\})+)\s*$/i))) { out.push({ kind: 'cleave', cr: '702.148', label: 'Cleave', mana: m[1], comps: [] }); continue; }   // v0.99.119 CR 702.148a
    if ((m = line.match(/^([A-Z][A-Za-z'-]+(?: [A-Z][A-Za-z'-]+)?) offering\s*$/))) {   // v0.99.119 CR 702.48a: sacrifice a [quality] permanent; the cost is reduced by its mana cost, and it may be cast as an instant
      const q = m[1], cands = offeringCands(c);
      out.push({ kind: 'offering', cr: '702.48', label: `${q} offering — sacrifice a ${q}`, mana: String((cardInfo(c.name) || {}).mc || '').split(' // ')[0], comps: parseCostComps(`Sacrifice a ${q}`, c.name).map(x => Object.assign(x, { offering: true })), offering: q, test: () => (cands.length ? '' : `you control no ${q}`), cond: '', note: `The cost is reduced by the sacrificed ${q}'s mana cost.` });
      continue; }
    if ((m = line.match(/^Evoke\s+((?:\{[^}]+\})+)\s*$/i))) out.push({ kind: 'evoke', label: 'Evoke', mana: m[1], comps: [] });
    else if ((m = line.match(/^Warp\s+((?:\{[^}]+\})+)\s*$/i))) out.push({ kind: 'warp', label: 'Warp', mana: m[1], comps: [] });
    else if ((m = line.match(/^Warp\s*[\u2014-]\s*(.+?)\.?$/i))) { const cs = parseCostComps(m[1], c.name); out.push({ kind: 'warp', label: 'Warp \u2014 ' + m[1].replace(/\.$/, ''), mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana') }); }
    else if ((m = line.match(/^Evoke—(.+?)\.?$/i))) { const cs = parseCostComps(m[1], c.name); out.push({ kind: 'evoke', label: 'Evoke — ' + m[1].replace(/\.$/, ''), mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana') }); }
    else if ((m = line.match(/(?:^|\.\s+)(?:(If [^,]+),\s*)?you may ((?:pay|exile|discard|sacrifice|tap|return)\b[^.]*?) rather than pay (?:this spell's|its) mana cost/i))) {
      const cs = parseCostComps(m[2], c.name);
      out.push({ kind: 'alt', label: m[2].charAt(0).toUpperCase() + m[2].slice(1), cond: m[1] || '', mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana') });
    }
    else if ((m = line.match(/^(If [^,]+),\s*rather than pay (?:this spell's|its) mana cost,\s*you may (.+?)\.?$/i))) {   // v0.99.121 the same alternative cost, other word order (Invigorate, Reverent Silence)
      const cs = parseCostComps(m[2], c.name);
      out.push({ kind: 'alt', label: m[2].charAt(0).toUpperCase() + m[2].slice(1), cond: m[1], mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana') });
    }
    else if ((m = line.match(/^(?:(If [^,]+),\s*)?you may cast (?:this spell|~) without paying its mana cost\.?$/i))) out.push({ kind: 'alt', label: 'Without paying its mana cost', cond: m[1] || '', mana: '', comps: [] });   // v0.99.121 CR 118.9 (Mogg Salvage)
  }
  out.push(...altKwExtra(c));
  return out;
}
function additionalCosts(c) {
  const tx = cardText(c).replace(/\([^)]*\)/g, '').replace(/’/g, "'"), req = { mana: '', comps: [] }, optional = []; let m;
  for (const raw of tx.split('\n')) {
    const line = raw.trim();
    { const co = casualtyOptional(line, c); if (co) { optional.push(co); continue; } }   // v0.96.2
    if ((m = line.match(/^Squad\s+((?:\{[^}]+\})+)\s*$/i))) { optional.push({ label: 'Squad', mana: m[1], comps: [], replicate: true, squad: true }); continue; }   // v0.96.22 CR 702.157
    if ((m = line.match(/^Offspring\s+((?:\{[^}]+\})+)\s*$/i))) { optional.push({ label: 'Offspring', mana: m[1], comps: [], offspring: true }); continue; }   // CR 702.175
    if ((m = line.match(/^Replicate\s+((?:\{[^}]+\})+)\s*$/i))) { optional.push({ label: 'Replicate', mana: m[1], comps: [], replicate: true }); continue; }   // v0.96.3
    if ((m = line.match(/^As an additional cost to cast this spell, (you may )?(.+?)\.?$/i))) {
      // v0.99.36 CR 601.2b: "discard a card or pay {5}" (Lightning Axe) is ONE additional cost with a choice: you pick which to pay as you cast it.
      // Split on "or" only when every side is a cost the app understands ("sacrifice an artifact or creature" stays one cost: "creature" alone is not a cost).
      const parseSide = t => { const tt = t.trim().replace(/^pay (?=(?:\{[^}]+\})+$)/i, ''); const cs = parseCostComps(tt, c.name); return { label: t.trim(), mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana'), wb: wbOf(cs), ok: cs.length > 0 && cs.every(k => k.k !== 'other') }; };
      const VB = '(?=(?:pay|sacrifice|discard|exile|reveal|tap|return|blight|behold|mill|waterbend|forage|collect|put|remove|\\{)\\b|\\{)', sides = m[1] ? [] : new RegExp('\\s+or\\s+' + VB, 'i').test(m[2]) ? m[2].split(new RegExp('(?:,\\s*|\\s+)or\\s+' + VB + '|,\\s*' + VB, 'i')).map(parseSide) : [];   // v0.99.141 "sacrifice an artifact or creature or pay {3}", "sacrifice a creature, discard a card, or pay 4 life"
      if (sides.length > 1 && sides.every(x => x.ok)) { req.choice = sides.map(({ label, mana, comps, wb }) => ({ label, mana, comps, wb })); continue; }
      const cs = parseCostComps(m[2].replace(/^pay (?=(?:\{[^}]+\})+$)/i, ''), c.name), mana = manaOf(cs), rest = cs.filter(k => k.k !== 'mana');
      if (m[1]) optional.push({ label: m[2], mana, comps: rest, wb: wbOf(cs), addCost: true }); else { req.mana += mana; req.comps.push(...rest); req.wb = (req.wb || 0) + wbOf(cs); }   // v0.99.132 waterbend, and "you may" additional costs are remembered as paid
    } else if ((m = line.match(/^Buyback\s+((?:\{[^}]+\})+)\s*$/i))) optional.push({ label: 'Buyback', mana: m[1], comps: [], buyback: true });   // v0.99.115 CR 702.27
    else if ((m = line.match(/^Buyback\s*[\u2014-]\s*(.+?)\.?$/i))) { const cs = parseCostComps(m[1], c.name); optional.push({ label: 'Buyback \u2014 ' + m[1], mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana'), buyback: true }); }
    else if ((m = line.match(/^Kicker\s+((?:\{[^}]+\})+)\s*$/i))) optional.push({ label: 'Kicker', mana: m[1], comps: [], kicker: true });
    else if ((m = line.match(/^Kicker\s+((?:\{[^}]+\})+) and\/or ((?:\{[^}]+\})+)\s*$/i))) for (const k of [m[1], m[2]]) optional.push({ label: 'Kicker ' + k, mana: k, comps: [], kicker: true });   // v0.99.141 702.33b
    else if ((m = line.match(/^Multikicker\s+((?:\{[^}]+\})+)\s*$/i))) optional.push({ label: 'Multikicker', mana: m[1], comps: [], replicate: true, kicker: true, multi: true });   // v0.99.141 702.33c: any number of times
    else if (/^Bargain\s*$/i.test(line)) optional.push(bargainOffer(c));   // v0.99.147 CR 702.166a
    else if (/^Conspire\s*$/i.test(line)) optional.push(conspireOffer(c));   // v0.99.150 CR 702.78a
    else if ((m = line.match(/^Teamwork (\d+)\s*$/i))) optional.push(teamworkOffer(+m[1]));   // v0.99.150 CR 702.194a
    else if ((m = line.match(/^Kicker—(.+?)\.?$/i))) { const cs = parseCostComps(m[1], c.name); optional.push({ label: 'Kicker — ' + m[1], mana: manaOf(cs), comps: cs.filter(k => k.k !== 'mana'), kicker: true }); }
  }
  for (const o of spliceOffers(c)) optional.push(o);   // v0.98.3 Splice (CR 702.47)
  return { req, optional };
}
// Every way this card can be cast right now: { label, mana, comps, alt, ok, why, detail }
function castRoutes(c, extra, extraComps) {
  const ec = effectiveCost(c), ad = additionalCosts(c), alts = altCostsFor(c).filter(a => !(a.kind === 'warp' && c.fromExile));   // warp is a from-hand cost only
  const mk = (label, mana, alt, cond, ch) => {
    const comps = ad.req.comps.concat(alt ? alt.comps : [], ch ? ch.comps : [], (extraComps || []).filter(k => k.k !== 'mana'));   // v0.99.121 escalate costs that aren't mana (702.120a) are additional costs of every route
    const wb = (ad.req.wb || 0) + ((ch && ch.wb) || 0);   // v0.99.132 701.67a
    const raw = mana + (extra || '') + ad.req.mana + (ch ? ch.mana : ''), r = { wb, raw, ec, label: ch ? `${label} \u2014 additional cost: ${ch.label}` : label, mana: costTotal(raw, ec), comps, alt, cond: cond || '', ok: true, why: '', detail: '', addChoice: ch ? ch.label : '' };
    const cw = compsFeasible(comps.filter(k => k.k !== 'other'), c.id);
    const altWhy = alt && alt.test ? alt.test(c) : '';
    // v0.99.121 CR 118.9 + 601.2b: "If [condition], you may [cost] rather than pay this spell's mana cost" can be used only while the condition is true
    // (Force of Negation: "If it's not your turn"). A condition the app can't check is left to you, and the menu says so.
    const condTxt = alt && !alt.test && /^if\s/i.test(cond || '') ? String(cond).replace(/^if\s+/i, '').trim() : '', condV = condTxt ? (() => { try { return evalCond(condTxt, c); } catch (e) { return null; } })() : true;
    if (condV === null) r.condNote = `only if ${condTxt} (the app can't check this)`;
    if (altWhy) { r.ok = false; r.why = 'condition'; r.detail = altWhy; }
    else if (condV === false) { r.ok = false; r.why = 'condition'; r.detail = `only if ${condTxt}`; }
    else if (cw) { r.ok = false; r.why = 'additional'; r.detail = cw; }
    else if (!manaFeasible(c, alt && alt.reduceBySac ? reduceGenericBy(r.mana, bestSacMV()) : alt && alt.offering ? offeringBestMana(c, r.mana) : assistFor(c) ? reduceGenericBy(wbReduced(r.mana, r.wb), 99) : wbReduced(r.mana, r.wb))) {   // v0.99.150 assist: another player may pay the generic part
      const total = manaTotal() + withCtx(c, manaSources).length; r.ok = false;
      r.why = total < symCmc(r.mana) ? 'amount' : 'color'; r.detail = r.why === 'amount' ? 'not enough mana' : 'not the right colours of mana';
    }
    return r;
  };
  const chs = ad.req.choice && ad.req.choice.length ? ad.req.choice : [null];   // one way to cast per choice of additional cost (CR 601.2b; it applies to flashback too)
  if (c.madnessCast && c.madness) { const a = { kind: 'madness', label: `Madness ${c.madness}`, mana: c.xPlan !== undefined ? costWithX(c.madness, c.xPlan) : c.madness, comps: [] }; return chs.map(ch => mk(a.label, a.mana, a, '', ch)); }   // v0.99.115
  if (c.fromGy) { const a = { kind: 'flashback', label: c.fromGy.label, mana: c.xPlan !== undefined ? costWithX(c.fromGy.mana, c.xPlan) : c.fromGy.mana, comps: c.fromGy.comps || [] }; return chs.map(ch => mk(a.label, a.mana, a, '', ch)); }
  const routes = [], base = c.xPlan !== undefined ? costWithX(ec.base, c.xPlan) : ec.base;   // v0.99.141 the X chosen for it
  for (const ch of chs) routes.push(mk(alts.length || ad.optional.length || ch ? 'Normal cost' : 'Cast', base, null, '', ch));
  for (const a of alts) for (const ch of chs) routes.push(mk(a.label, a.mana || '', a, a.cond, ch));
  { const bf = c.fromGy || c.fromExile ? null : beholdFlashRoute(c); if (bf) for (const ch of chs) routes.push(mk(bf.label, base, bf, '', ch)); }   // v0.99.132 Molten Exhale: its own cost plus the behold
  // v0.99.45 CR 118.9 + 601.2f: a permanent that lets you cast spells from your hand "without paying their mana costs" (Omniscience) is another way to cast them.
  { const fp = c.fromGy || c.fromExile ? null : freeCastPermission(c); if (fp) for (const ch of chs) routes.push(mk(`Without paying its mana cost (${fp})`, '', { kind: 'free', label: `Without paying its mana cost (${fp})`, mana: '', comps: [] }, '', ch)); }
  // v0.99.64 CR 118.9: a permanent that offers another cost for spells you cast (As Foretold: "Once each turn, you may pay {0} rather than pay the mana cost
  // for a spell you cast with mana value X or less …"). A card with no mana cost has mana value 0, so this is a way to cast Living End or Ancestral Vision (CR 118.6, 202.3a).
  if (!c.fromGy) for (const g of grantedAltCosts(c)) for (const ch of chs) { const r = mk(g.label, g.mana || '', { kind: 'granted', label: g.label, mana: g.mana, comps: [], onPay: g.onPay }, '', ch); if (g.why) { r.ok = false; r.why = 'condition'; r.detail = g.why; } routes.push(r); }
  // CR 118.6: a card with no mana cost (Ancestral Vision, Lotus Bloom, Living End) can't be cast by paying its mana cost; only suspend or another effect casts it.
  if (noManaCost(c)) for (const r of routes) if (!r.alt) { r.ok = false; r.why = 'nocost'; r.detail = 'it has no mana cost, so it cannot be cast normally (CR 118.6)' + (suspendFor(c) ? '; suspend it instead' : ''); }
  const lim = routeLimits(c, routes); return lim.length ? lim : routes;
}
function noManaCost(c) { const i = c && !c.token ? cardInfo(c.name) : null; return !!i && !i.land && !String(i.mc || '').split(' // ')[0].trim() && !/\bLand\b/.test(frontType(c) || ''); }
// Alternative costs offered by your permanents for the spells you cast, read from their text:
// "[Once each turn, ]you may pay {COST} rather than pay the mana cost for [a|the first] [<type>] spell[s] you cast [from your hand] [each turn] [with mana value N or less | with mana value X or less, where X is the number of <kind> counters on <this permanent>]."
function grantedAltCosts(c) {
  const out = []; if (!state || !c || isLandName(c.name)) return out;
  const own = cardInfo(c.name) || {}, mv = +own.cmc || 0, ty = frontType(c) || '';
  if (!noManaCost(c) && symCmc(String(own.mc || '').split(' // ')[0]) === 0) return out;   // a {0} spell gains nothing from another {0} cost
  for (const p of state.battlefield) { if (p.opp) continue; const tx = (cardText(p) || '').replace(/\([^)]*\)/g, '');
    for (const raw of tx.split('\n')) { const line = raw.trim().replace(/’/g, "'"); const m = line.match(/^(once each turn, )?you may pay ((?:\{[^}]+\})+) rather than pay the mana cost for (?:a |an |the first )?(.+?)\.?$/i); if (!m) continue;
      let rest = m[3]; const once = !!m[1] || /\bthe first\b/i.test(line) || /\beach turn\b/i.test(rest);
      const fm = rest.match(/^(.*?)\s*spells? you cast\b/i); if (!fm) continue;
      const filt = fm[1].trim().toLowerCase(); rest = rest.slice(fm[0].length);
      if (/\bfrom your hand\b/i.test(rest) && (c.fromExile || c.fromGy)) continue;
      if (filt && !(filterMatches(filt, c) || new RegExp('\\b' + filt.replace(/s$/, ''), 'i').test(ty))) continue;
      let lim = Infinity, limTxt = '';
      const lm = rest.match(/with mana value (\d+|x) or less(?:, where x is the number of ([+\-\w\/]+) counters on (?:this \w+|~|it|[A-Z][^.,]*))?/i);
      if (lm) { if (/^x$/i.test(lm[1])) { const kind = (lm[2] || '').toLowerCase(), key = kind === '+1/+1' ? 'plus' : kind === '-1/-1' ? 'minus' : kind; lim = (p.counters && +p.counters[key]) || 0; limTxt = `: mana value ${lim} or less, from its ${lim} ${kind} counter${lim === 1 ? '' : 's'}`; } else { lim = +lm[1]; limTxt = `: mana value ${lim} or less`; } }
      else if (/\bwith\b|\bif\b/i.test(rest.replace(/\b(?:from your hand|each turn|this turn)\b/gi, ''))) continue;   // a condition the app does not read: no button rather than a wrong one
      let why = '';
      if (mv > lim) why = `${p.name} allows mana value ${lim} or less; ${c.name} has mana value ${mv}`;
      else if (once && p.altCostTurn === state.turn) why = `${p.name} was already used this turn`;
      const pid = p.id;
      out.push({ label: `Pay ${m[2]} instead \u2014 ${p.name}${limTxt}`, mana: m[2] === '{0}' ? '' : m[2], why, onPay: () => { const f = findCard(pid); if (f && once) f.card.altCostTurn = state.turn; log(`${c.name}: cast by paying ${m[2]} rather than its mana cost (${p.name}${once ? ', once each turn' : ''})`); } });
    } }
  return out;
}
function freeCastPermission(c) {
  if (!state) return null;
  if (state.freeHand && state.freeHand.id === c.id && state.freeHand.turn === state.turn && state.hand.some(x => x.id === c.id)) return state.freeHand.src;   // v0.99.144 "you may cast a spell ... from your hand without paying its mana cost" (608.2g) const ty = frontType(c) || '';
  for (const p of state.battlefield) { if (p.opp) continue; const tx = cardText(p) || ''; let m;
    for (const line of tx.split('\n')) if ((m = line.trim().match(/^you may cast (?:(.+?) )?spells from your hand without paying their mana costs\.?$/i))) { const f = (m[1] || '').toLowerCase(); if (!f || filterMatches(f.replace(/s$/, ''), c) || new RegExp('\\b' + f.replace(/s$/, ''), 'i').test(ty)) return p.name; } }
  return null;
}
// v0.99.45 Hogaak: "You can't spend mana to cast this spell." The whole cost must be paid by convoke, delve and the like (CR 601.2g-h).
const noManaSpend = c => /\byou can'?t spend mana to cast this spell\b/i.test(cardText(c) || '');
function manaFeasible(c, mana) {
  let cost = mana || '';
  for (const k of reducerKinds(c)) cost = reduceCost(cost, k, reducerCands(k));
  if (noManaSpend(c)) return symCmc(mergeGeneric(cost)) === 0 && !/\{[WUBRGCSP]/i.test(cost);
  return manaPaymentAllocation(manaCostParts(cost), (state && state.manaPool) || {}, withCtx(c, manaSources), null).ok;
}

// ---- Delve, Convoke, Improvise
function reducerKinds(c) { const tx = cardText(c), k = []; for (const w of ['delve', 'convoke', 'improvise']) if (kwLine(tx, w)) k.push(w); return k; }
function reducerCands(kind) {
  if (!state) return [];
  if (kind === 'delve') return state.graveyard.slice();
  if (kind === 'convoke') return state.battlefield.filter(x => !x.tapped && permTypeInfo(x).types.has('creature'));
  return state.battlefield.filter(x => !x.tapped && permTypeInfo(x).types.has('artifact'));
}
function reduceCost(cost, kind, cards) {
  if (kind === 'convoke') return convokeReduce(cost, cards);   // v0.99.140
  const p = manaCostParts(cost); let g = p.generic; const cols = p.colors.slice(), flex = p.flexible.slice();
  for (const card of cards) {
    if (kind === 'convoke') { const cc = effColors(card), ix = cols.findIndex(x => cc.includes(x)); if (ix >= 0) { cols.splice(ix, 1); continue; }
      const fx = flex.findIndex(x => String(x).split('/').some(y => cc.includes(y))); if (fx >= 0) { flex.splice(fx, 1); continue; } }   // CR 702.51a: a creature pays one mana of a colour it has, so a black or green creature pays {B/G}
    if (g > 0) g--;
  }
  return (g ? `{${g}}` : '') + cols.map(x => `{${x}}`).join('') + flex.map(x => `{${x}}`).join('');
}
const costKey = s => JSON.stringify(manaCostParts(s));
const REDUCER_TEXT = {
  delve: 'Delve: exile cards from your graveyard. Each card exiled pays for {1} of the generic cost.',
  convoke: 'Convoke: tap untapped creatures you control. Each one pays for {1}, or for one mana of a colour it shares with the cost.',
  improvise: 'Improvise: tap untapped artifacts you control. Each one pays for {1} of the generic cost.'
};
function openReducer(c, kind, mana, cands, cb) {
  const m = modal(`${c.name}: ${kind[0].toUpperCase() + kind.slice(1)}`, { width: 600, sticky: true, onCancel: () => {} });
  const sel = new Set(), rows = h('div', { class: 'prelist' }), left = h('div', { class: 'psub' });
  const chosen = () => cands.filter(x => sel.has(x.id));
  const upd = () => { left.replaceChildren('Cost still to pay in mana: ', symbols(reduceCost(mana, kind, chosen())) || 'nothing'); cands.forEach((x, i) => rows.children[i].classList.toggle('sel', sel.has(x.id))); };
  cands.forEach(x => {
    const row = h('div', { class: 'row' }, h('span', { class: 'nm', text: x.name }), h('span', { class: 'muted small', text: kind === 'delve' ? '' : (permTypeInfo(x).types.has('creature') ? effColors(x).join('') || 'colourless' : 'artifact') }));
    row.addEventListener('click', () => {
      if (sel.has(x.id)) sel.delete(x.id);
      else if (costKey(reduceCost(mana, kind, chosen())) !== costKey(reduceCost(mana, kind, chosen().concat([x])))) sel.add(x.id);   // ignore picks that would pay for nothing
      upd();
    });
    rows.append(row);
  });
  m.body.append(h('div', { class: 'psub', text: REDUCER_TEXT[kind] }), left, rows, teach('costGuidance') ? h('div', { class: 'muted small', text: 'Choosing none is fine. Cards you pick are exiled or tapped as you cast the spell, before you pay the remaining mana.' }) : null);
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Continue', onclick: () => { const ids = chosen(); m.close(); cb(reduceCost(mana, kind, ids), ids.map(x => x.id)); } }));
  upd();
}
function runReducers(c, mana, kinds, cb, picks) {
  picks = picks || [];
  if (!kinds.length || !mana || !/\{/.test(mana)) { cb(mana, picks); return; }
  const kind = kinds[0], rest = kinds.slice(1), cands = reducerCands(kind);
  if (!cands.length || costKey(reduceCost(mana, kind, cands)) === costKey(mana)) { runReducers(c, mana, rest, cb, picks); return; }
  openReducer(c, kind, mana, cands, (m2, ids) => runReducers(c, m2, rest, cb, ids.length ? picks.concat([{ comp: { k: kind }, ids }]) : picks));
}

// ---- choosing the cards that pay a cost
function pickCardsModal(title, intro, cands, n, cb, verb) {
  if (verb === 'discard' && cands.length && cands.every(x => state.hand.some(c => c.id === x.id))) {   // v0.90.1: discard costs are chosen in the hand zone
    const okIds = new Set(cands.map(x => x.id)); pickFromHand({ n, title: String(title).split(':')[0], verb, note: 'This is part of the cost.', ok: c => okIds.has(c.id), choose: true, cancel: true, done: cb }); return;
  }
  const m = modal(title, { width: 600, sticky: true, onCancel: () => {} });
  const sel = new Set(), rows = h('div', { class: 'prelist' }), go = h('button', { class: 'primary', text: 'Confirm', disabled: true });
  const upd = () => { cands.forEach((x, i) => rows.children[i].classList.toggle('sel', sel.has(x.id))); go.disabled = sel.size !== n; go.textContent = `Confirm (${sel.size}/${n})`; };
  cands.forEach(x => {
    const i = x.token ? null : cardInfo(x.name);
    const row = h('div', { class: 'row' }, h('span', { class: 'nm', text: x.name + (x.tapped ? ' (tapped)' : '') }), h('span', { class: 'muted small', text: x.token ? 'Token' : (i && i.t) || '' }));
    row.addEventListener('click', () => { if (sel.has(x.id)) sel.delete(x.id); else if (n === 1) { sel.clear(); sel.add(x.id); } else if (sel.size < n) sel.add(x.id); upd(); });
    rows.append(row);
  });
  go.addEventListener('click', () => { const ids = [...sel]; m.close(); cb(ids); });
  m.body.append(h('div', { class: 'psub', text: intro }), rows);
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), go);
  upd();
}
// Ask for every non-mana choice, one after another. cb(picks) gets [{comp, ids}]. Nothing is changed yet.
function gatherCosts(src, comps, cb) {
  const need = comps.filter(k => PICK_KINDS.includes(k.k));
  if (!need.length) { cb([]); return; }
  const picks = [], taken = new Set(); let ix = 0;
  const VERB = { sac: 'sacrifice', discard: 'discard', exile: 'exile', tapOther: 'tap', bounce: 'return to your hand', blight: 'put the -1/-1 counters on', reveal: 'reveal', behold: 'behold' };
  const next = () => {
    if (ix >= need.length) { cb(picks); return; }
    const comp = need[ix++], cands = compCands(comp, src.id, taken);
    const done = ids => { ids.forEach(x => taken.add(x)); picks.push({ comp, ids }); next(); };
    if (comp.k === 'tapPower') { tapPowerPick(src, comp, taken, done); return; }   // v0.99.150 teamwork: any number, total power N or more
    if (comp.k === 'forage') { forageChoose(src.name, src.id, taken, pk => { pk.ids.forEach(x => taken.add(x)); picks.push(pk); next(); }); return; }   // v0.99.132 701.61a: three graveyard cards or a Food
    if (cands.length < comp.n) { toast('Cannot pay the cost', comp.text); return; }
    if (cands.length === comp.n) { done(cands.map(x => x.id)); return; }
    if (comp.random) { const a = cands.slice(), ids = []; while (ids.length < comp.n) ids.push(a.splice(Math.floor(Math.random() * a.length), 1)[0].id); done(ids); return; }   // v0.99.141 "discard a card at random"
    pickCardsModal(`${src.name}: ${comp.text}`, `Choose ${comp.n} to ${VERB[comp.k]}. This is part of the cost, so it happens as you ${src.ability ? 'activate the ability' : 'cast the spell'}, before it goes on the stack.`, cands, comp.n, done, comp.k);
  };
  next();
}
let snapMuted = false, costHold = false;
// Do the payments. One undo step covers the whole cast; triggers they cause wait until the spell is on the stack.
function applyPicks(src, picks) {
  if (src && picks.some(p => p.comp && p.comp.k === 'sac')) src.sacLki = [];   // v0.99.135 this payment's sacrificed permanents (608.2h)
  for (const p of picks) for (const id of p.ids) {
    const f = findCard(id); if (!f) continue;
    const nm = f.card.name;
    switch (p.comp.k) {
      case 'sac': log(`${src.name}: sacrificed ${nm} as a cost`); { let lk = null; try { const pc = ptCalc(f.card); lk = { name: nm, p: pc.p, t: pc.t, mv: f.card.token ? 0 : ((cardInfo(f.card.name) || {}).cmc || 0) }; } catch (e) { lk = null; } if (lk && src) (src.sacLki = src.sacLki || []).push(lk); } asSacrifice(id, () => moveCard(id, 'graveyard')); break;
      case 'discard': log(`${src.name}: discarded ${nm} as a cost`); moveCard(id, 'graveyard'); break;
      case 'exile': log(`${src.name}: exiled ${nm} ${p.comp.zone === 'battlefield' ? '(a permanent you controlled)' : 'from your ' + p.comp.zone} as a cost`); (src.exiledWith = src.exiledWith || []).push({ name: nm }); moveCard(id, 'exile'); break;
      case 'delve': log(`${src.name}: delved ${nm} (exiled from your graveyard)`); (src.exiledWith = src.exiledWith || []).push({ name: nm }); moveCard(id, 'exile'); break;
      case 'tapOther': case 'convoke': case 'improvise': case 'tapPower': f.card.tapped = true; log(`${src.name}: tapped ${nm} as a cost${p.comp.k === 'tapOther' ? '' : p.comp.k === 'tapPower' ? ' (teamwork)' : ' (' + p.comp.k + ')'}`); break;
      case 'bounce': log(`${src.name}: returned ${nm} to your hand as a cost`); moveCard(id, 'hand'); break;
      case 'blight': addCounter(id, p.comp.cnt || 1, 'minus'); log(`${src.name}: blight ${p.comp.cnt || 1} — put ${p.comp.cnt || 1} -1/-1 counter${(p.comp.cnt || 1) === 1 ? '' : 's'} on ${nm}`); break;
      case 'reveal': log(`${src.name}: revealed ${nm} from your hand as a cost (it stays in your hand)`); break;
      default: b4bApplyPick(src, p, id, f);   // v0.99.132 behold, waterbend
    }
  }
  b4bAfterPicks(src, picks);   // v0.99.132 "whenever you forage"
}
function applyCostInfo(c, ci) {
  snapMuted = true; costHold = true;
  try {
    delete c.addPaid; delete c.beheld; delete c.kicked; delete c.kicks; delete c.bargained; delete c.teamwork; delete c.conspiredN; delete c.sneaked;   // v0.99.132 what this cast paid, fresh each time it is cast
    if (ci.life) { state.life -= ci.life; log(`${c.name}: paid ${ci.life} life as a cost`); }
    if (ci.oppLife) { state.oppLife = (state.oppLife ?? 20) + ci.oppLife; log(`${c.name}: your opponent gained ${ci.oppLife} life as the cost`); }   // v0.99.121 Invigorate
    applyPicks(c, ci.picks || []);
    if (ci.alt === 'warp') { c.warped = true; memBump('warped', 1); log(`${c.name}: cast for its warp cost (exiled at the next end step)`); }
    if (ci.alt === 'blitz') c.blitzed = true;
    if (ci.alt === 'dash') c.dashed = true;
    if (ci.casualty) { c.casualtyPaid = true; if (ci.casualtyMods) c.casualtyMods = ci.casualtyMods; }
    if (ci.replicate) c.replicateN = ci.replicate;
    if (ci.splice && ci.splice.length) spliceApply(c, ci.splice);
    if (ci.squad) { c.squadN = ci.squad; log(`${c.name}: squad cost paid ${ci.squad} time${ci.squad === 1 ? '' : 's'}`); }
    if (ci.offspring) { c.offspringPaid = true; log(`${c.name}: offspring cost paid`); }
    if (ci.buyback) { c.buybackPaid = true; log(`${c.name}: buyback cost paid (it returns to your hand as it resolves)`); }
    if (ci.alt === 'impending') c.impended = true;
    if (ci.alt === 'prototype') { const pa = altCostsFor(c).find(a => a.kind === 'prototype'); if (pa) { c.prototyped = { pt: pa.pt, mana: pa.mana }; log(`${c.name}: cast prototyped (${pa.mana}, ${pa.pt})`); } }
    if (ci.alt === 'overload') c.overloaded = true;
    if (ci.alt === 'mtmte') mtmteCast(c);   // v0.99.134 CR 702.162a: cast converted
    if (ci.alt === 'cleave') c.cleaved = true;   // v0.99.119 CR 702.148a: the words in square brackets are removed as it resolves
    if (ci.alt === 'bestow') c.bestowed = true;
    if (ci.alt === 'mutate') c.mutating = true;
    if (ci.evoked) { c.evoked = true; log(`${c.name}: cast for its evoke cost`); }
    else if (ci.alt === 'offering') log(`${c.name}: its offering was paid (an additional cost, CR 702.48a)`);   // v0.99.119
    else if (ci.alt && ci.alt !== 'beholdflash' && ci.alt !== 'mtmte') log(`${c.name}: cast using an alternative cost (${ci.label})`);
    if (ci.addPaid) { c.addPaid = true; log(`${c.name}: its optional additional cost was paid`); }   // v0.99.132 "if this spell's additional cost was paid"
    if (ci.bargained) { c.bargained = true; log(`${c.name}: bargained (rule 702.166b)`); }   // v0.99.147
    if (ci.teamwork) { c.teamwork = true; log(`${c.name}: cast using teamwork (rule 702.194b)`); }   // v0.99.150
    if (ci.conspired) c.conspiredN = ci.conspired;   // v0.99.150 702.78a: one copy trigger for each conspire paid
    if (ci.alt === 'sneak') c.sneaked = true;   // v0.99.150 702.190b
    if (ci.assist) log(`${c.name}: assist, another player paid {${ci.assist}} of its generic mana (rule 702.132a)`);
    if (ci.wb) b4bWaterbent(c);   // v0.99.132 701.67c
    if (ci.kickCosts && ci.kickCosts.length) { c.kicked = true; c.kicks = ci.kickCosts.slice(); log(`${c.name}: kicked${c.kicks.length > 1 ? ` ${c.kicks.length} times` : ''}${new Set(c.kicks).size > 1 || /and\/or/.test(cardText(c)) ? ` (${c.kicks.join(', ')})` : ''}`); }
  } finally { snapMuted = false; costHold = false; }
}
function applyCostPicks(src, picks, life) {
  snapMuted = true; costHold = true;
  try { if (life) { state.life -= life; log(`${src.name}: paid ${life} life as a cost`); } applyPicks(src, picks || []); }
  finally { snapMuted = false; costHold = false; }
}

// ---- casting: choose how to pay, then pay
function startCast(c, reopen, modes, md) {
  { const q = costAsks(c)[0]; if (q && state) { appAsk(c.name, `Its cost depends on this: is what it targets ${/^an? /i.test(q) ? q : 'a ' + q}?`, 'Yes', false, 'No').then(v => { if (!findCard(c.id)) return; (c.tgtSays = c.tgtSays || {})[q.toLowerCase()] = !!v; startCast(c, reopen, modes, md); }); return; } }   // v0.99.141 an opponent's permanents aren't followed
  const extra = md && modes ? modalCost(md, modes) : '';
  const routes = castRoutes(c, extra, md && modes ? modalCostComps(md, modes) : []), planned = plannedKicks(c), opts = additionalCosts(c).optional.filter(o => !(o.kicker && c.kickPlan !== undefined)); delete c.kickPlan;   // v0.99.141 the kicker chosen before the targets
  if (!routes.some(r => r.ok)) {
    const r0 = routes[0];
    toast('Cannot cast this spell', r0.why === 'condition' ? `You cannot use that way of casting it: ${r0.detail}.` : r0.why === 'additional' ? `You cannot pay the additional cost: ${r0.detail}.` : r0.why === 'color' ? 'You do not have the right colours of mana.' : 'Not enough mana (floating mana plus untapped lands).');
    return;
  }
  const go = (route, kicks) => runCast(c, reopen, modes, route, planned.concat(kicks));
  if (routes.length > 1 || opts.length) { openCostChooser(c, routes, opts, go); return; }
  go(routes[0], []);
}
function openCostChooser(c, routes, opts, go) {
  const m = modal(`Cast ${c.name}: how do you pay?`, { width: 640, sticky: true, onCancel: () => { if (state.freeHand && state.freeHand.id === c.id) state.freeHand = null; delete c.preAlt; delete c.wantAlt; delete c.miracleNow; delete c.giftChoice; delete c.kickPlan; delete c.targets; delete c.tgtSays; delete c.xPlan; } });
  const reps = {};
  let sel = routes.findIndex(r => r.ok); const kicks = new Set();
  const list = h('div', { class: 'prelist' }), ec = effectiveCost(c);
  const draw = () => {
    list.replaceChildren(...routes.map((r, i) => {
      const row = h('div', { class: 'row' + (i === sel ? ' sel' : '') + (r.ok ? '' : ' dim') },
        h('span', { class: 'nm' }, r.label, ' ', r.mana ? symbols(r.mana) : ''),
        h('span', { class: 'muted small', text: r.ok ? (r.condNote ? `Only if: ${r.cond.replace(/^If /i, '')} (the app can't check this; use it only if it's true)` : r.cond ? `Only if: ${r.cond.replace(/^If /i, '')} (true now)` : '') : `Cannot use: ${r.detail}` }));
      if (r.ok) row.addEventListener('click', () => { sel = i; draw(); });
      return row;
    }));
  };
  m.body.append(h('div', { class: 'psub', text: 'Choose how to pay for this spell.' }), list);
  if (ec.why) m.body.append(h('div', { class: 'costnote' }, 'Total cost is already adjusted: ', ec.why));
  if (ec.unread.length) m.body.append(h('div', { class: 'costnote' }, 'The app can\'t work this one out, so check it yourself: ', ec.unread.join('; ')));
  opts.forEach((o, i) => {
    if (o.replicate) { let k = 0; const num = h('b', { class: 'cost-n', text: '0', 'aria-live': 'polite' }), st = d => { k = Math.max(0, Math.min(20, k + d)); reps[i] = k; num.textContent = String(k); minus.disabled = k <= 0; plus.disabled = k >= 20; }, minus = h('button', { class: 'amt-btn cost-step', text: '−', title: 'One less', onclick: () => st(-1) }), plus = h('button', { class: 'amt-btn cost-step', text: '+', title: 'One more', onclick: () => st(1) }); st(0); m.body.append(h('div', { class: 'teachopt' }, h('span', { class: 'cost-amt' }, minus, num, plus), h('span', null, h('b', { text: 'Optional: ' + (o.label || 'Replicate') + ' ' }), symbols(o.mana), h('span', { class: 'muted small', text: o.kicker ? ' pay it any number of times' : o.squad ? ' pay it any number of times; a copy enters for each' : ' pay it any number of times; copy the spell for each' })))); return; }
    const cb = h('input', { type: 'checkbox' });
    cb.addEventListener('change', () => { if (cb.checked) kicks.add(i); else kicks.delete(i); });
    m.body.append(h('label', { class: 'teachopt' }, cb, h('span', null, h('b', { text: 'Optional: ' + o.label + ' ' }), o.mana ? symbols(o.mana) : '', h('span', { class: 'muted small', text: o.comps.length ? ' ' + o.comps.map(k => k.text || '').join(', ') : '' }))));
  });
  if (teach('costGuidance')) m.body.append(h('div', { class: 'muted small', style: 'margin-top:8px' },
    'Casting order (rule 601.2): you choose modes and targets, then HOW to pay (normal cost, an alternative cost instead of the mana cost, optional extras like kicker), then the game adds cost increases and subtracts reductions to get the total, then you pay it. Alternative costs still get taxes added (Thalia makes Force of Will cost {1} more even when you pitch a card).'));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Continue', onclick: () => {
    if (sel < 0 || !routes[sel].ok) return;
    m.close(); go(routes[sel], [...kicks].map(i => opts[i]).concat(...Object.entries(reps).map(([i, n]) => Array(n).fill(opts[+i]))));
  } }));
  draw();
}
function runCast(c, reopen, modes, route, kicks) {
  const id = c.id; let raw = route.raw; const comps = route.comps.slice(), kicked = [];
  for (const k of kicks) { if (k.mana) raw += k.mana; comps.push(...k.comps); kicked.push(k.label); }
  let mana = kicks.some(k => k.mana) ? costTotal(raw, route.ec) : route.mana;
  { const cut = kicks.reduce((a, k) => a + (k.cut || 0), 0); if (cut) mana = costTotal(raw, Object.assign({}, route.ec, { cut: (route.ec.cut || 0) + cut })); }   // v0.99.147 "This spell costs {2} less to cast if it's bargained" (Hamlet Glutton)   // v0.99.141 kicker and the like are part of the total that discounts and taxes change (601.2f)
  const wbN = (route.wb || 0) + kicks.reduce((a, k) => a + (k.wb || 0), 0);   // v0.99.132 the waterbend part of the cost (701.67b)
  { const cx = kicks.find(k => k.casualtyX);   // v0.99.133 Casualty X: X is chosen first (601.2b), then a creature with power X or greater is sacrificed (601.2h, 702.153a)
    if (cx && !route._cx) { casualtyXChoose(c, X => runCast(c, reopen, modes, Object.assign({}, route, { _cx: { X, copyNotLegendary: !!cx.copyNotLegendary, copyLoyalty: cx.copyLoyaltyX ? X : undefined } }), kicks)); return; }
    if (route._cx) { for (let i = 0; i < comps.length; i++) if (comps[i].casualtyX) comps[i] = Object.assign({}, comps[i], { f: Object.assign({}, comps[i].f, { minPower: route._cx.X }), text: `Sacrifice a creature with power ${route._cx.X} or greater` }); log(`${c.name}: casualty X, X = ${route._cx.X}`); } }
  if (assistFor(c) && genericOf(mana) > 0 && route._as === undefined) { assistChoose(c, mana, N => runCast(c, reopen, modes, Object.assign({}, route, { _as: N }), kicks)); return; }   // v0.99.150 assist (702.132a): after the total cost is known (601.2f), before it is paid
  if (route._as) mana = reduceGenericBy(mana, route._as);
  const why = compsFeasible(comps.filter(k => k.k !== 'other'), id);
  if (why) { toast('Cannot pay the cost', why); return; }
  if (!manaFeasible(c, route.alt && route.alt.offering ? offeringBestMana(c, mana) : route.alt && route.alt.reduceBySac ? reduceGenericBy(mana, bestSacMV()) : wbReduced(mana, wbN))) { toast('Cannot cast this spell', 'Not enough mana for that way of paying.'); return; }   // v0.99.119 the sacrifice reduces the cost (offering 702.48c, emerge 702.119a), so check the reduced cost
  const manual = comps.filter(k => k.k === 'other').map(k => k.text);
  gatherCosts(c, comps, picks => {
    let manaE = mana;
    if (route.alt && route.alt.offering) { const sp = picks.find(p => p.comp.offering); const sc = sp && findCard(sp.ids[0]); const by = sc ? permManaCost(sc.card) : ''; manaE = reduceByManaCost(mana, by); log(`${c.name}: ${route.alt.offering} offering, sacrificing ${sc ? sc.card.name : 'nothing'}${by ? ` reduces the cost by ${by}` : ' (it has no mana cost)'} (CR 702.48c)`); }   // v0.99.119
    if (route.alt && route.alt.reduceBySac) { const sp = picks.find(p => p.comp.emerge); const sc = sp && findCard(sp.ids[0]); const mv = sc && !sc.card.token ? (cardInfo(sc.card.name) || {}).cmc || 0 : 0; manaE = reduceGenericBy(mana, mv); log(`${c.name}: emerge, ${sc ? sc.card.name : 'the sacrificed creature'} has mana value ${mv}, so the cost is reduced by ${mv}`); }
    waterbendStep(c, manaE, wbN, null, (manaW, wpicks) => runReducers(c, manaW, reducerKinds(c), (mana2, rpicks0) => { const rpicks = wpicks.concat(rpicks0);   // v0.99.132 waterbend first, then delve / convoke / improvise
      const ci = { picks: picks.concat(rpicks), life: comps.filter(x => x.k === 'life').reduce((a, x) => a + (x.x ? (c.xPlan || 0) : x.n), 0), oppLife: comps.filter(x => x.k === 'oppLife').reduce((a, x) => a + x.n, 0), alt: route.alt ? route.alt.kind : null, label: route.label, kicked, casualty: kicks.some(k => k.casualty), kickCosts: kicks.filter(k => k.kicker).map(k => k.mana || k.label), replicate: kicks.filter(k => k.replicate && !k.squad && !k.kicker).length, squad: kicks.filter(k => k.squad).length, offspring: kicks.some(k => k.offspring), buyback: kicks.some(k => k.buyback), evoked: !!(route.alt && route.alt.kind === 'evoke'), splice: kicks.filter(k => k.splice).map(k => k.splice), wb: wbN, addPaid: kicks.some(k => k.addCost), bargained: kicks.some(k => k.bargain), teamwork: kicks.some(k => k.teamwork), conspired: kicks.filter(k => k.conspire).length, assist: route._as || 0, casualtyMods: route._cx ? { copyNotLegendary: route._cx.copyNotLegendary, copyLoyalty: route._cx.copyLoyalty } : null };
      const xMV = (() => { const xp = picks.find(p => p.comp.xMV); const xf = xp && findCard(xp.ids[0]); return xf ? mvOf(cardInfo(xf.card.name)) : undefined; })();   // v0.99.121 Sickening Shoal: X is the exiled card's mana value (107.3c)
      const finish = ids => { if (route.alt && route.alt.onPay) route.alt.onPay(); commitSpellToStack(id, ids, reopen, xMV !== undefined ? xMV : c.xPlan, modes, ci); if (manual.length) toast('Other costs', `Pay the rest of the cost yourself: ${manual.join(', ')}.`); };
      const full = mergeGeneric(mana2);
      if (noManaSpend(c) && (symCmc(full) > 0 || /\{[WUBRGCSP]/i.test(full))) { toast("You can't spend mana on this spell", `${c.name} must be paid for entirely by tapping creatures (convoke) and exiling cards from your graveyard (delve). ${full} is still unpaid, so it is not cast.`); return; }
      if ((!route.alt && !effectiveCost(c).base) || (symCmc(full) === 0 && !/\{[WUBRGCXSP]/i.test(full))) { finish([]); return; }
      if (teach('stackGuidance')) { openManaPayment(c, finish, full); return; }
      const busy = new Set(rpicks.flatMap(p => p.ids)), srcs0 = manaSources().filter(x => !busy.has(x.card.id));   // v0.99.132 a permanent tapped to help pay can't also tap for mana
      const plan = manaPaymentAllocation(manaCostParts(full), state.manaPool || {}, srcs0, null);
      if (!plan.ok) { toast('Cannot cast this spell', 'Not enough mana.'); return; }
      state.manaPool = plan.pool;
      finish(plan.used.map(i => srcs0[i].card.id));
    }));
  });
}

// ---- cycling and typecycling (from hand, any time you have priority): read and activated in src/79-cycling.js (CR 702.29)
function cyclingFor(c) { return cyclingAbilities(c)[0] || null; }
// ---- suspend (v0.55, rule 702.62): exile from hand with N time counters; remove one each upkeep; cast it free when the last is gone
function suspendFor(c) {
  const tx = cardText(c).replace(/\([^)]*\)/g, ''); let m;
  for (const raw of tx.split('\n')) if ((m = raw.trim().match(/^Suspend\s+(\d+)\s*[—–-]\s*((?:\{[^}]+\})+)/i))) return { n: +m[1], cost: m[2] };
  return null;
}
function suspendCard(id) {
  const f = findCard(id); if (!f || f.zone !== 'hand') return;
  const su = suspendFor(f.card); if (!su) return; const c = f.card;
  if (!canCastNow(c)) { toast('Cannot suspend now', 'You may suspend a card any time you could begin to cast it: instants and flash cards at any time you have priority, everything else in your main phase with an empty stack.'); return; }
  if (!manaPaymentAllocation(manaCostParts(su.cost), state.manaPool || {}, manaSources(), null).ok) { toast('Cannot suspend', 'Not enough mana for the suspend cost.'); return; }
  const finish = ids => {
    if (!findCard(id)) return;
    snap(); tapManaIds(ids || []);
    snapMuted = true; try { moveCard(id, 'exile'); } finally { snapMuted = false; }
    const g = findCard(id); if (g) g.card.timeCounters = su.n;
    log(`${c.name}: suspended — exiled with ${su.n} time counter${su.n === 1 ? '' : 's'} (suspend cost ${su.cost})`);
    toast(`${c.name} suspended`, `It has ${su.n} time counter${su.n === 1 ? '' : 's'}. At the beginning of each of your upkeeps one is removed; when the last is gone you cast it for free${/Creature/.test(frontType(c) || '') ? ' and it has haste' : ''}.`);
    render();
  };
  if (teach('stackGuidance')) { openManaPayment(c, finish, su.cost, 'Pay and suspend'); return; }
  const plan = manaPaymentAllocation(manaCostParts(su.cost), state.manaPool || {}, manaSources(), null);
  state.manaPool = plan.pool; finish(plan.used.map(i => manaSources()[i].card.id));
}
function suspendUpkeep() {   // upkeep: every suspended card in exile gets its "remove a time counter" trigger (always, even with prompts off: it is game state)
  if (!state) return;
  for (const c of state.exile) if (c.timeCounters > 0) state.pendingTriggers.push({ kind: 'ability', cardId: c.id, cardName: c.name, special: 'suspendTick', optional: false,
    text: `Suspend — At the beginning of your upkeep, if ${c.name} is suspended, remove a time counter from it (${c.timeCounters} now).`, effect: 'Remove a time counter.', why: 'A suspended card in exile loses a time counter at the start of each of your upkeeps.' });
}
function suspendCastFree(id, done, label) {
  const f = findCard(id); if (!f || f.zone !== 'exile') { if (done) done(); return; }
  const c = f.card, md = spellModal(c);
  const fail = why => { log(`${c.name}: could not be cast (${why}); it stays in exile`); toast('Not cast', `${c.name} could not be cast (${why}), so it stays in exile with no time counters (rule 702.62).`); if (done) done(); };
  const go = modes => {
    const ft = frontType(c), castText = giftText(cleaveText(kwActionExpand(md && modes ? modalText(md, modes) : cardText(c), false), false), false);   // v0.99.118 an instant's or sorcery's "support N" (701.41a); v0.99.119 cast without its cleave cost or a gift
    const specs = (!ft || /\b(?:Instant|Sorcery)\b/.test(ft)) ? parseTargetSpecs(applyKickedInstead(castText, false)) : [];
    const put = picked => {
      const g = findCard(id); if (!g || g.zone !== 'exile') { if (done) done(); return; }
      snap(); state.exile.splice(g.idx, 1); const cc = g.card; delete cc.timeCounters;
      if (picked) { cc.targets = picked; const gy = picked.find(t => t.kind === 'gy'); if (gy && RETURN_RE.test(cardText(cc).replace(/\n/g, ' '))) cc.target = { id: gy.id, name: gy.name }; else delete cc.target; } else { delete cc.targets; delete cc.target; }
      if (modes && md) { cc.modes = modes; cc.modeTexts = modes.map(i => md.modes[i].text); }
      const inf = cardInfo(cc.name); if (inf && /\{X\}/.test(inf.mc || '')) cc.xValue = 0;
      if (/\bCreature\b/.test(frontType(cc) || '')) cc.suspHaste = true;
      sfx('cast'); noteCast(cc); state.stack.push(cc); state.priority = { active: true, passed: false };
      log(`${label || 'Suspend'}: cast ${cc.name} from exile without paying its mana cost${cc.targets && cc.targets.length ? ' targeting ' + cc.targets.map(t => t.name).join(', ') : ''}`);
      fireTrigger('cast', { card: cc }); render();
      if (done) done();
      if (!state.pendingTriggers.length) openStack();
    };
    if (specs.length) chooseTargets(c.name, specs, put, { srcId: null, srcCard: c, onCancel: () => fail('no target was chosen') }); else put(null);
  };
  if (md) openModeChoice(c.name, md, go, '0'); else go(undefined);
}
// ---- v0.94.7 Ninjutsu (CR 702.49): "Ninjutsu {cost} (Return an unblocked attacker you control to hand and pay the cost: put this card onto the battlefield from your hand tapped and attacking.)"
// Activated from your hand once blockers have been declared, while you control an unblocked attacker. The returned creature is a cost; the ability then goes on the stack.
function ninjutsuFor(c) {
  if (!c || c.token) return null;
  for (const raw of cardText(c).replace(/\([^)]*\)/g, '').split('\n')) { const m = raw.trim().match(/^Ninjutsu\s+((?:\{[^}]+\})+)\s*$/i); if (m) return { cost: m[1], label: 'Ninjutsu ' + m[1] }; }
  return null;   // Commander ninjutsu is not handled
}
function unblockedAttackers() {
  const cb = state && state.combat; if (!cb || !cb.declared) return [];
  const blocked = new Set(Object.values(cb.blockers || {}).filter(Boolean).map(Number));
  return (cb.attackers || []).map(a => a.id ?? a).filter(id => !blocked.has(+id)).map(id => (findCard(id) || {}).card).filter(c => c && findCard(c.id).zone === 'battlefield');
}
function ninjutsuWhy(c) {
  if (!state || state.phase !== 'play') return 'Start a game first.';
  if (!['block', 'damage', 'end_combat'].includes(STEPS[state.step].id)) return 'Ninjutsu can be activated after blockers are declared (the declare blockers step, up to the end of combat).';
  if (!unblockedAttackers().length) return 'You need an unblocked attacker you control to return to your hand.';
  if (splitSecondOn()) return 'A spell with split second is on the stack.';
  return '';
}
function activateNinjutsu(id) {
  const f = findCard(id); if (!f || f.zone !== 'hand') return;
  const nj = ninjutsuFor(f.card); if (!nj) return;
  const why = ninjutsuWhy(f.card); if (why) { toast('Cannot use ninjutsu now', why); return; }
  if (!manaPaymentAllocation(manaCostParts(nj.cost), state.manaPool || {}, manaSources(), null).ok) { toast('Cannot use ninjutsu', 'Not enough mana for ' + nj.cost + '.'); return; }
  const cands = unblockedAttackers(), c = f.card;
  pickCardsModal(`${c.name}: ninjutsu`, 'Choose an unblocked attacker you control to return to your hand. This is part of the cost.', cands, 1, ids => {
    const back = findCard(ids[0]); if (!back || back.zone !== 'battlefield') return;
    const finish = used => {
      if (!findCard(id) || !findCard(ids[0])) return;
      snap(); tapManaIds(used || []);
      const rc = findCard(ids[0]).card; log(`${c.name}: ninjutsu (${nj.cost}), returned ${rc.name} to hand`);
      state.combat.attackers = (state.combat.attackers || []).filter(a => (a.id ?? a) !== rc.id);
      moveCard(rc.id, 'hand');
      state.stack.push({ ability: true, special: 'ninjutsu', ninjId: c.id, id: state.nextId++, name: `${c.name} \u2014 ninjutsu`, sourceId: null, sourceName: c.name, cost: nj.label, text: `Put ${c.name} onto the battlefield from your hand tapped and attacking.` });
      state.priority = { active: true, passed: false };
      render(); openStack();
    };
    if (teach('stackGuidance')) { openManaPayment(c, finish, nj.cost, 'Pay and use ninjutsu'); return; }
    const plan = manaPaymentAllocation(manaCostParts(nj.cost), state.manaPool || {}, manaSources(), null);
    state.manaPool = plan.pool; finish(plan.used.map(i => manaSources()[i].card.id));
  });
}

// ---- cost effects on the table that the app cannot see (an opponent's Thalia, a Sphere of Resistance...)
const COST_PRESETS = [
  ['Noncreature spells cost {1} more (Thalia, Vryn Wingmare, Thorn of Amethyst)', 'more', 1, 'noncreature'],
  ['All spells cost {1} more (Sphere of Resistance)', 'more', 1, ''],
  ['Creature spells cost {1} more', 'more', 1, 'creature'],
  ['Nonartifact spells cost {1} more (Lodestone Golem)', 'more', 1, 'nonartifact'],
  ['Your spells cost {1} less (any effect)', 'less', 1, '']
];
function openCostFx() {
  if (!state) { toast('Start a game first', 'These effects belong to the current game.'); return; }
  const m = modal('Cost effects on the table', { width: 640 });
  const list = h('div', { class: 'prelist' });
  const draw = () => {
    state.costMods = state.costMods || [];
    list.replaceChildren(...(state.costMods.length ? state.costMods.map((x, i) => h('div', { class: 'row' }, h('span', { class: 'nm', text: x.label }), h('button', { text: 'Remove', onclick: () => { snap(); state.costMods.splice(i, 1); draw(); render(); } }))) : [h('div', { class: 'muted small', text: 'None active. Your own permanents (Thalia, Goblin Electromancer...) are read from the board automatically; use this for cards the app cannot see, like an opponent’s.' })]));
  };
  m.body.append(h('div', { class: 'psub', text: 'Add an effect that changes what your spells cost. It stays until you remove it.' }),
    ...COST_PRESETS.map(([label, dir, amt, subj]) => h('div', { class: 'row' }, h('span', { class: 'nm', text: label }), h('button', { text: 'Add', onclick: () => { snap(); state.costMods = state.costMods || []; state.costMods.push({ label: label.replace(/ \(.*\)$/, ''), dir, amt, subj }); log(`Cost effect added: ${label}`); draw(); render(); } }))),
    h('div', { class: 'ptitle', style: 'margin-top:10px', text: 'Active' }), list);
  m.foot.append(h('button', { class: 'primary', text: 'Close', onclick: () => m.close() }));
  draw();
}

// ---- paying costs: floating mana is always spent first, lands only cover what is left
// (which mana pays which symbol: src/87-mana-match.js)
function openManaPayment(c, done, costOverride, verb, skipId) {
  const ec = effectiveCost(c), mc = costOverride !== undefined ? costOverride : ec.cost;
  const parts = manaCostParts(mc), sources = withCtx(c, manaSources).filter(x => x.card.id !== skipId);   // a {T} ability cannot also tap its own source for mana
  const pool = state && state.manaPool ? state.manaPool : { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
  if (!sources.length && manaTotal() === 0 && mc && symCmc(mc) > 0) { toast('No mana available', 'You cannot pay this spell’s cost.'); return; }
  const m = modal(`Pay ${c.name}`, { width: 620, sticky: true });
  const auto = withCtx(c, () => manaPaymentAllocation(parts, pool, sources, null));
  let chosen = new Set(auto.ok ? auto.used : []);
  const status = h('div', { class: 'small muted' });
  const poolEl = h('div', { class: 'mana-payment-pool' });
  const rows = h('div', { class: 'prelist' });
  const pay = h('button', { class: 'primary', text: verb || 'Pay and cast', disabled: true });
  const refresh = () => {
    const result = withCtx(c, () => manaPaymentAllocation(parts, pool, sources, chosen));
    const poolText = manaTotal() ? Object.entries(pool).filter(([, n]) => n).map(([k, n]) => `${n}${k}`).join(' · ') : 'empty';
    poolEl.replaceChildren(h('span', { class: 'mana-payment-label', text: 'Floating' }), h('span', { class: 'mana-payment-value', text: poolText }),
      h('span', { class: 'muted small', text: result.poolUsed ? ` · ${result.poolUsed} will be spent from the pool first` : ' · spent automatically first' }));
    const lands = result.ok ? result.used.length : chosen.size;
    status.replaceChildren(h('b', { text: result.ok ? (lands ? `Cost covered: ${result.poolUsed} floating + ${lands} land${lands === 1 ? '' : 's'}` : 'Cost covered by floating mana, no lands need tapping') : 'Choose lands for the rest of the cost' }));
    for (let i = 0; i < sources.length; i++) rows.children[i].classList.toggle('sel', chosen.has(i));
    pay.disabled = !result.ok;
  };
  sources.forEach((src, i) => {
    const label = [...src.colors].join('') || 'C';
    const row = h('div', { class: 'row' }, h('span', { class: 'nm' }, src.card.name + (src.of > 1 ? ` (mana ${src.slot + 1} of ${src.of})` : '') + (src.sac ? ' (sacrificed)' : '')), h('span', { class: 'muted small', text: label }));
    row.addEventListener('click', () => { if (chosen.has(i)) chosen.delete(i); else chosen.add(i); refresh(); });
    rows.append(row);
  });
  pay.addEventListener('click', () => {
    const result = withCtx(c, () => manaPaymentAllocation(parts, pool, sources, chosen));
    if (!result.ok) return;
    m.close();
    state.manaPool = result.pool;
    done(result.used.map(i => sources[i].card.id));
  });
  const costLine = h('div', { class: 'psub' }, 'Cost: ', mc ? symbols(mc) : 'no mana',
    ec.reduced && mc === ec.cost ? h('span', { class: 'muted small' }, ' (printed ', symbols(ec.base), `, ${ec.increased ? 'increased' : 'reduced'} by ${ec.reduced}: ${ec.why})`) : ec.why && mc !== ec.cost ? h('span', { class: 'muted small' }, ` (${ec.why} applied)`) : '');
  m.body.append(costLine, poolEl, status, rows,
    h('div', { class: 'muted small', style: 'margin-top:8px' }, 'Floating mana is spent first; lands are pre-selected only for what the pool cannot cover. Click lands to change the selection.'));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), pay);
  refresh();
}
function settlePhyrexianLife() {   // CR 107.4f: a Phyrexian symbol paid with life: 2 life per symbol, taken when the cost is paid
  const pl = state && state.manaPool && state.manaPool._life; if (!pl) return;
  state.manaPool._life = 0; state.life -= pl; log(`Phyrexian mana: paid ${pl} life instead of coloured mana → ${state.life}`);
}
function tapManaIds(manaIds){
  settlePhyrexianLife(); settleSnowPool(); consumePoolR();
  const used=new Map(); for(const mid of manaIds) used.set(mid,(used.get(mid)||0)+1);
  const sacs=[];
  for(const [mid,n0] of used){const mf=findCard(mid); const keys=PAY_SLOTS.get(mid), n=keys?keys.filter(k=>k==='b').length||(keys.length?0:n0):n0;   // v0.99.144 the extra mana (src/87-mana-abilities.js) is not its own mana
    if(mf&&mf.zone==='battlefield'){const rr=!isLandName(mf.card.name)&&rockInfo(mf.card); if(rr&&rr.sac){ if(rr.tap) mf.card.tapped=true; sacs.push([mf.card,rr]); if(rr.fixed&&n<rockFixed(mf.card,rr).length){ rockFixed(mf.card,rr).slice(n).forEach(col=>addFloatingMana(col)); } if(rr.tap) manaTapPaid(mf.card,keys||null,null); continue; }
    mf.card.tapped=true; mf.card.mt={cols:[],spent:true,life:0}; fireTrigger('tapmana',{card:mf.card}); if(PAY_CTX && !state.battlefield.includes(PAY_CTX)) spentTrigFire(mf.card, PAY_CTX);   // v0.99.145 Path of Ancestry: its mana is spent on this spell
    if(isLandName(mf.card.name)){ const lm=landMulti(mf.card); if(lm){ applyLandCost(mf.card,{dmg:lm.dmg,life:lm.life}); if(n<lm.fixed.length){ if(lm.only){ lm.fixed.slice(n).forEach(col=>addFloatingMana(col,1,lm.only)); log(`${mf.card.name}: ${lm.fixed.length-n} unused mana floats (spend it only to ${lm.only})`); } else { lm.fixed.slice(n).forEach(col=>addFloatingMana(col)); log(`${mf.card.name}: ${lm.fixed.length-n} unused mana floats`); } } } else applyLandCost(mf.card,landColorCost(mf.card,LAND_PAY_COLS.has(mid)?LAND_PAY_COLS.get(mid):null)); }
    const r=!isLandName(mf.card.name)&&rockInfo(mf.card);   // a multi-mana rock taps once: unused mana floats
    if(r&&r.fixed&&n<rockFixed(mf.card,r).length){ const fx=rockFixed(mf.card,r); fx.slice(n).forEach(col=>addFloatingMana(col)); log(`${mf.card.name}: ${fx.length-n} unused mana floats`); }
    if(isLandName(mf.card.name)||(r&&r.tap)) manaTapPaid(mf.card,keys||null,LAND_PAY_COLS.get(mid)||null); }}
  LAND_PAY_COLS = new Map(); PAY_SLOTS = new Map();
  for(const [c,rr] of sacs) manaSacrifice(c,rr);   // after every source has paid, so a dies trigger cannot change the payment
}
function commitSpellToStack(id,manaIds=[],reopen=true,x,modes,ci){
  const f=findCard(id); if(!f||f.zone!=='hand'||isLandName(f.card.name))return;
  const fromC=centerOf(`#row-hand .card[data-id="${id}"]`); noteFlightFrom(id,`#row-hand .card[data-id="${id}"]`);
  snap(); const [c]=state.hand.splice(f.idx,1); sfx('cast'); spotlight(c,'cast',fromC);
  spentTrigOnCast(c); state.halfChosen=null; state.freeHand=null; delete c.preAlt; delete c.wantAlt; delete c.miracleNow; delete c.tgtSays; delete c.xPlan; delete c.kickPlan; let gyLeft=false; const castFrom0=c.fromGy?'graveyard':c.fromExile?'exile':c.fromCmd?'command zone':'hand';
  if(c.giftChoice!==undefined){ if(c.giftChoice){ c.giftPromised=true; log(`${c.name}: the gift is promised to your opponent (CR 702.174k)`); } delete c.giftChoice; }   // v0.99.119
  if(c.fromGy){ if(c.fromGy.kind==='escape') c.escaped=true;   /* v0.99.119 CR 702.138b: it escaped */ if(c.fromGy.kind==='warp') c.warped=true; else if(c.fromGy.kind!=='escape'&&c.fromGy.kind!=='static'&&c.fromGy.kind!=='retrace') c.gyExile=true;   /* retrace: back to the graveyard, so it can be retraced again */ log(`${c.faceOf||c.name}: cast from the graveyard (${c.fromGy.kind})`); delete c.fromGy; gyLeft=true; }
  if(c.prepCopy!==undefined){ const pf=findCard(c.prepCopy); if(pf&&pf.card.prepared){ delete pf.card.prepared; log(`${pf.card.name}: cast its prepared spell, so it is no longer prepared (CR 723.3c + 601.2i)`); } }
  if(c.fromExile){ delete c.fromExile; delete c.mayPlayTurn; delete c.mayPlayUntil; delete c.mayCastOnly; delete c.warpExile; delete c.plotted; delete c.foretold; const wasAdv=c.onAdv; delete c.onAdv; log(`${c.name}: cast from exile${wasAdv?' (it was on an adventure)':''}`); }
  if(c.fromCmd){ delete c.fromCmd; c.cmdCasts=(c.cmdCasts||0)+1; log(`${c.name}: cast from the command zone (cast ${c.cmdCasts} time${c.cmdCasts===1?'':'s'}; it will cost {${2*c.cmdCasts}} more next time)`); }
  c.castFrom=castFrom0;   // v0.86: "if this spell wasn't cast from your hand"
  if(x!==undefined){ c.xValue=x; log(`${c.name}: X = ${x}`); }
  if(modes){ const md=spellModal(c); if(md){ c.modes=modes; c.modeTexts=modes.map(i=>md.modes[i].text); log(`${c.name}: chosen ${md.spree?'extras':'modes'}: ${c.modeTexts.join(' | ')}`); } }
  noteUncounterableMana(c, manaIds);
  { const pool0 = Object.values(state.manaPool || {}).reduce((s, v) => s + (v || 0), 0); withCtx(c,()=>tapManaIds(manaIds)); const pool1 = Object.values(state.manaPool || {}).reduce((s, v) => s + (v || 0), 0); c.manaSpent = manaIds.length > 0 || pool1 < pool0; }   // CR 601.2h: was any mana spent on it?
  if(ci) applyCostInfo(c,ci);
  noteCast(c); state.stack.push(c); state.priority={active:true,passed:false}; if(gyLeft) fireTrigger('gyleave',{card:c,to:'stack'});
  log(`Cast ${c.name}${c.targets&&c.targets.length?' targeting '+c.targets.map(t=>t.name).join(', '):''} — put it on the stack`); fireTrigger('cast',{card:c}); stormOnCast(c); gravestormOnCast(c); casualtyOnCast(c); replicateOnCast(c); conspireOnCast(c); demonstrateOnCast(c); render();
  if(state.pendingTriggers.length) resolvePendingTrigger(); else if(reopen)openStack();
}
// ---- v0.91.0 copies of spells and Storm (rules 707.10, 702.40)
// A copy of an instant or sorcery spell is put on the stack (it is not cast, so it does not count for Storm), resolves like the original and then
// ceases to exist: it never reaches the graveyard.
function makeSpellCopies(spellId, n, srcName, mods) {
  const i = state.stack.findIndex(x => x.id === spellId); if (i < 0) { log(`${srcName || 'Copy'}: the spell is no longer on the stack, so nothing is copied`); return 0; }
  const orig = state.stack[i]; if ((orig.ability && !orig.pw) || orig.opp) {   /* v0.99.140 a loyalty ability on the stack can be copied too (707.10) */ log(`${srcName || 'Copy'}: only your own spells are copied here`); return 0; }   // v0.99.133 a permanent spell is copied too: the copy becomes a token as it resolves (707.10f, 608.3f)
  for (let k = 0; k < n; k++) {
    const cp = JSON.parse(JSON.stringify(orig)); cp.id = state.nextId++; cp.copy = true; delete cp.gyExile; cp.castFrom = orig.castFrom; if (mods) Object.assign(cp, mods);   // v0.99.133 "The copy isn't legendary and has starting loyalty X"
    state.stack.push(cp); if (!orig.pw) fireTrigger('copyspell', { card: cp });   // v0.99.143 "whenever you cast or copy" (magecraft): once for each copy
  }
  state.priority = { active: true, passed: false };
  const copies = state.stack.filter(x => x.copy && x.id > orig.id).slice(-n);
  log(`${srcName || 'Copy'}: ${n} cop${n === 1 ? 'y' : 'ies'} of ${orig.name} put on the stack.`);
  // v0.91.3 rule 707.10c: you may choose new targets for each copy. Ask one copy at a time; closing the window keeps the original's targets.
  const specs = (orig.targets && orig.targets.length) ? parseTargetSpecs(String((orig.pw ? orig.text : applyKickedInstead(cardText(orig), !!orig.kicked, orig.kicks || [])) || '')) : [];
  if (specs.length && copies.length) {
    const ask = k => {
      if (k >= copies.length) { render(); return; }
      const cp = copies[k];
      chooseTargets(`${orig.name} (copy ${k + 1} of ${copies.length}): new target`, specs, picked => {
        cp.targets = picked; delete cp.target; if (picked[0] && picked[0].kind === 'player') cp.target = picked[0].id;
        log(`${orig.name} (copy ${k + 1}): now targets ${picked.map(t => t.name).join(', ')}`); ask(k + 1);
      }, { srcId: orig.id, onCancel: () => { log(`${orig.name} (copy ${k + 1}): keeps the original's targets`); ask(k + 1); } });
    };
    setTimeout(() => ask(0), 0);
  }
  return n;
}
function stormOnCast(c) {
  const tx = String(cardText(c) || '');
  if (c.copy || !tx.split('\n').some(l => /^storm\b/i.test(l.trim().replace(/\([^)]*\)/g, '')))) return;
  const n = Math.max(0, spellsCastNow() - 1);
  state.stack.push({ ability: true, trigger: true, special: 'storm', id: state.nextId++, name: `${c.name} \u2014 storm`, sourceId: c.id, sourceName: c.name, spellId: c.id, n, text: `Storm \u2014 copy ${c.name} for each spell cast before it this turn (${n}).` });
  log(`${c.name}: storm triggers (${n} spell${n === 1 ? '' : 's'} cast before it this turn)`);
}
function passPriority(){
  if(!state||!state.stack.length)return;
  state.priority.passed=true;
  log('Passed priority');
  resolveTopOfStack();
}

// ---- X spells: X is chosen as the spell is cast; every {X} in the cost is paid with X generic mana.
function costWithX(cost, x) {
  const n = (cost.match(/\{X\}/g) || []).length;
  const rest = cost.replace(/\{X\}/g, '');
  return n && x ? rest + `{${n * x}}` : rest;
}
// Largest X you can pay right now (-1 when even X = 0 cannot be paid).
function maxXFor(c) { return withCtx(c, () => maxXFor0(c)); }
function xBaseCost(c, ec) { return c && c.fromGy && /\{X\}/i.test(c.fromGy.mana || '') ? c.fromGy.mana : c && c.madnessCast && /\{X\}/i.test(c.madness || '') ? c.madness : ec.base; }   // v0.99.147 the cost X is part of: a cost from the graveyard (harmonize, flashback) or madness, not the printed mana cost (601.2b, 601.2f)
function maxXFor0(c) {
  const ec = effectiveCost(c), q = additionalCosts(c).req, more = !!(q.mana || q.choice || q.comps.length), was = c.xPlan, base = xBaseCost(c, ec) + kickPlanMana(c); let best = -1;
  const can = x => { if (!more) return manaFeasible(c, costTotal(costWithX(base, x), ec)); c.xPlan = x; return castRoutes(c).some(r => (!r.alt || c.fromGy || c.madnessCast) && r.ok); };   // v0.99.141 with its additional costs
  try { for (let x = 0; x <= 40; x++) { if (can(x)) best = x; else if (x >= ec.cut) break; } } finally { if (was === undefined) delete c.xPlan; else c.xPlan = was; }   // a discount can pay for a part of X
  return best;
}
function castXSpell(c, reopen, modes, md) {
  const id = c.id, ec = effectiveCost(c), max = maxXFor(c);
  if (max < 0) { toast('Cannot cast this spell', 'You cannot pay even the fixed part of the cost (X = 0).'); return; }
  const count = (xBaseCost(c, ec).match(/\{X\}/g) || []).length;
  const m = modal(`${c.name}: choose X`, { width: 480, sticky: true, onCancel: () => { delete c.kickPlan; } });
  const inp = h('input', { type: 'number', min: 0, max, value: max, style: 'width:80px;font-size:18px' });
  const total = h('div', { class: 'psub' });
  const upd = () => { const x = Math.max(0, Math.min(max, parseInt(inp.value, 10) || 0)); total.replaceChildren('Total cost with X = ', h('b', { text: String(x) }), ': ', symbols(costTotal(costWithX(xBaseCost(c, ec) + kickPlanMana(c), x), ec)) || 'no mana'); };
  inp.addEventListener('input', upd); upd();
  m.body.append(
    h('div', { class: 'psub', text: `X is chosen as you cast the spell.${count > 1 ? ` This card has ${count} {X} symbols, so each point of X costs ${count} mana.` : ''} With your current mana, X can be at most ${max}.` }),
    h('div', { class: 'row' }, h('span', { class: 'nm', text: 'Value of X' }), inp),
    total,
    teach('rulesHints') ? h('div', { class: 'muted small', text: 'On the stack X is the number you choose. Once the permanent is on the battlefield, X is 0 for its abilities, except enter-the-battlefield effects, which remember the X you chose.' }) : null);
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Cast', onclick: () => {
    const x = Math.max(0, Math.min(max, parseInt(inp.value, 10) || 0));
    m.close();
    c.xPlan = x; withCtx(c, () => startCast(c, reopen, modes, md));   // v0.99.67 the chosen modes travel with every way of paying
  } }));
}
function castSpell(id,reopen=true,modes) {
  const f0=findCard(id); return withCtx(f0&&f0.card,()=>castSpell0(id,reopen,modes));
}
function castSpell0(id,reopen=true,modes) {
  const f=findCard(id); if(!f||f.zone!=='hand'||isLandName(f.card.name)) return;
  { const ho=halfOptions(f.card);
    if(ho.length && state.halfChosen!==id){
      const go=o=>{ const g=findCard(id); if(!g||g.zone!=='hand') return; state.halfChosen=id; if(o.fi!==null) castAsHalf(g.card,o.fi); castSpell(id,reopen,modes); };
      if(ho.length===1) go(ho[0]); else if(canCastNow(f.card)||ho.some(o=>withHalf(f.card,o.fi,()=>canCastNow(f.card)))) openHalfChooser(f.card,ho,go);
      else toast(state.stack.length ? 'Stack is active' : 'Wrong phase', state.stack.length ? 'Only instants and cards with flash can be cast while the stack is active.' : 'This card can only be cast during your main phase, unless it has flash.');
      return; } }
  if(noManaCost(f.card) && !castRoutes(f.card).some(r=>r.ok)) {   // v0.99.45 CR 118.6: nothing lets it be cast, so the click suspends it when it can be suspended
    const su=suspendFor(f.card); if(su){ suspendCard(id); return; }
    toast('No mana cost', `${f.card.name} has no mana cost, so it can't be cast unless an effect lets you cast it without paying its mana cost (CR 118.6).`); return;
  }
  if(!canCastNow(f.card)) {
    toast(state.stack.length ? 'Stack is active' : 'Wrong phase',
      state.stack.length ? 'Only instants and cards with flash can be cast while the stack is active.' :
      'This card can only be cast during your main phase, unless it has flash.');
    return;
  }
  { const pa=preAltKinds(f.card); if(pa.length && f.card.preAlt===undefined){ openPreAlt(f.card,pa,()=>castSpell(id,reopen,modes)); return; } }
  { const gi=giftInfo(f.card); if(gi && f.card.giftChoice===undefined){ openGiftChoice(f.card,gi,()=>castSpell(id,reopen,modes)); return; } }   // v0.99.119 CR 702.174a: promised (or not) as it is cast, before targets (702.174m)
  if(f.card.kickPlan===undefined){ const ks=kickFirst(f.card); if(ks){ openKickChoice(f.card,ks,()=>castSpell(id,reopen,modes)); return; } }   // v0.99.141 CR 601.2b: the kicker before the targets when it changes them (src/87-kicker.js)
  let md=spellModal(f.card); if(md && md.upgrade && /\bwas kicked\b/i.test(md.upgrade.cond) && f.card.kickPlan!==undefined) md=Object.assign({},md,{upgrade:Object.assign({},md.upgrade,{known:f.card.kickPlan.length>0})});
  if(md && modes===undefined){ openModeChoice(f.card.name, md, idxs=>castSpell(id,reopen,idxs), effectiveCost(f.card).cost); return; }
  { const ft=frontType(f.card), castText=kickPlanText(kwActionExpand(md&&modes?modalText(md,modes):cardText(f.card),false),f.card);   // v0.99.118 an instant's or sorcery's "support N" (701.41a)
    const castText1=giftText(cleaveText(castText,f.card.preAlt==='cleave'),!!f.card.giftChoice);   // v0.99.119 targets of the text it will have: cleaved (702.148a), gift promised or not (702.174m)
    const castText2=f.card.preAlt==='overload'?overloadText(castText1):castText1;
    const specs=f.card.preAlt==='bestow'?parseTargetSpecs('Bestow: attach to target creature.'):f.card.preAlt==='mutate'?parseTargetSpecs('Mutate: merge with target nonhuman creature you control.'):(!ft||/\b(?:Instant|Sorcery)\b/.test(ft))?parseTargetSpecs(castText2):[];
    if(specs.length){
      if(targetChosenFor!==id){
        chooseTargets(f.card.name,specs,picked=>{ const g=findCard(id); if(!g||g.zone!=='hand') return;
          g.card.targets=picked; const gy=picked.find(t=>t.kind==='gy');
          if(gy&&RETURN_RE.test(cardText(g.card).replace(/\n/g,' '))) g.card.target={id:gy.id,name:gy.name}; else delete g.card.target;
          targetChosenFor=id; castSpell(id,reopen,modes); },{srcId:null,srcCard:f.card,onCancel:()=>{ delete f.card.kickPlan; delete f.card.giftChoice; }});
        return; }
      targetChosenFor=null;
    } else { delete f.card.targets; delete f.card.target; } }
  if(/\{X\}/.test(xBaseCost(f.card,effectiveCost(f.card))) && !f.card.wantAlt){ castXSpell(f.card,reopen,modes,md); return; }
  if(lifeXCost(f.card) && !f.card.wantAlt){ castLifeX(f.card,()=>{ const g=findCard(id); if(g&&g.zone==='hand') withCtx(g.card,()=>startCast(g.card,reopen,modes,md)); }); return; }   // v0.99.144 "pay X life" (src/87-top-cards.js)   // v0.99.121 an alternative cost chosen from the hand menu is paid by its own route (Sickening Shoal); X is then 0 unless that cost defines it (107.3b, 107.3c)
  delete f.card.xPlan; startCast(f.card,reopen,modes,md);
}
