// ---------------------------------------------------------------- v0.99.132 named keywords, release B1: keyword actions read from real cards
// Behold (CR 701.4), forage (701.61), waterbend (701.67) and blight (701.68), as costs and as effects; "if this spell's additional cost was paid"
// and "if a [quality] was beheld"; a random discard after a draw (701.9b); shuffles caused by a spell or ability (701.24, Psychogenic Probe);
// "Exile this artifact" as a cost (701.13a). Hooks: parseCostComps / compCands / compsFeasible / gatherCosts / applyPicks / additionalCosts /
// castRoutes / runCast (src/08), parseAbilityCost / activatedAbilitiesFor / activateAbility (src/19), effectOptionsBase / effectOptionsInner (src/04),
// the spell's text as it resolves (src/09), shuffleLib (src/65).

// ---- cost parts (src/08 parseCostComps calls this for a part it does not read itself)
function b4bCostPart(part, nameRe) {
  let m; const p = String(part || '').trim();
  // 701.4a "Behold a [quality]": reveal a [quality] card from your hand or choose a [quality] permanent you control. "Behold three Elementals" (Kindle the Inner Flame).
  if ((m = p.match(/^behold (a|an|one|two|three|four|five|\d+) (.+?)(?: and exile (?:it|them))?$/i))) return { k: 'behold', n: numw(m[1]), q: m[2].trim(), f: parseCostFilter(m[2]), exile: / and exile (?:it|them)$/i.test(p), text: p.replace(/^b/, 'B') };
  if (/^forage$/i.test(p)) return { k: 'forage', n: 1, text: 'Forage' };   // 701.61a: exile three cards from your graveyard or sacrifice a Food
  if ((m = p.match(/^waterbend \{(\d+)\}$/i))) return { k: 'mana', mana: `{${m[1]}}`, wb: +m[1], text: p.replace(/^w/, 'W') };   // 701.67a: pay it; each generic mana may be paid by tapping an untapped artifact or creature you control
  if (/^exile (?:this (?:artifact|creature|enchantment|land|permanent)|~)$/i.test(p) || (nameRe && new RegExp('^Exile (?:' + nameRe + ')$', 'i').test(p))) return { k: 'exileSelf', text: p };
  return null;
}
// "behold a Kithkin and exile it" is split at "and exile": put it back together (Champion of the Clachan)
function b4bMergeCosts(out) {
  for (let i = out.length - 1; i > 0; i--) if (out[i].k === 'other' && /^exile (?:it|them)$/i.test(out[i].text || '') && out[i - 1].k === 'behold') { out[i - 1].exile = true; out[i - 1].text += ' and exile it'; out.splice(i, 1); }
  return out;
}
const wbOf = comps => (comps || []).reduce((a, k) => a + (k.wb || 0), 0);
function beholdCands(f, srcId, taken) {
  if (!state) return [];
  const ok = c => !(taken && taken.has(c.id)) && cardMatchesFilter(c, f, srcId);
  return state.hand.filter(c => c.id !== srcId && ok(c)).concat(state.battlefield.filter(c => !c.opp && ok(c)));
}
const isFood = c => { try { return permTypeInfo(c).subs.has('food'); } catch (e) { return false; } };
function forageWays(srcId, taken) {
  const t = taken || new Set();
  const gy = state.graveyard.filter(c => c.id !== srcId && !t.has(c.id)), foods = state.battlefield.filter(c => !c.opp && !t.has(c.id) && isFood(c));
  return { gy, foods, ok: gy.length >= 3 || foods.length > 0 };
}
const FORAGE_GY = { k: 'exile', zone: 'graveyard', n: 3, forage: true, text: 'Forage: exile three cards from your graveyard' };
const FORAGE_FOOD = { k: 'sac', n: 1, forage: true, text: 'Forage: sacrifice a Food' };
// Choose HOW to forage, then which cards. cb({comp, ids}); nothing changes until the picks are applied.
function forageChoose(srcName, srcId, taken, cb) {
  const w = forageWays(srcId, taken);
  if (!w.ok) { toast(`${srcName}: can't forage`, 'You have no Food and fewer than three cards in your graveyard (rule 701.61a).'); return false; }
  const viaGy = () => { if (w.gy.length === 3) { cb({ comp: FORAGE_GY, ids: w.gy.map(c => c.id) }); return; } pickCardsModal(`${srcName}: forage`, 'Choose three cards in your graveyard to exile (rule 701.61a).', w.gy, 3, ids => cb({ comp: FORAGE_GY, ids }), 'exile'); };
  const viaFood = () => { if (w.foods.length === 1) { cb({ comp: FORAGE_FOOD, ids: [w.foods[0].id] }); return; } pickCardsModal(`${srcName}: forage`, 'Choose a Food to sacrifice (rule 701.61a).', w.foods, 1, ids => cb({ comp: FORAGE_FOOD, ids }), 'sacrifice'); };
  if (!w.foods.length) { viaGy(); return true; }
  if (w.gy.length < 3) { viaFood(); return true; }
  const m = modal(`${srcName}: forage`, { width: 520, sticky: true, onCancel: () => {} });
  m.body.append(h('div', { class: 'psub', text: 'To forage, exile three cards from your graveyard or sacrifice a Food (rule 701.61a). Choose one.' }));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { text: 'Exile three cards from your graveyard', onclick: () => { m.close(); viaGy(); } }), h('button', { class: 'primary', text: 'Sacrifice a Food', onclick: () => { m.close(); viaFood(); } }));
  return true;
}
// applyPicks (src/08) calls this for a pick it does not apply itself
function b4bApplyPick(src, p, id, f) {
  const nm = f.card.name;
  if (p.comp.k === 'behold') {
    log(`${src.name}: beheld ${nm} (${f.zone === 'hand' ? 'revealed from your hand' : 'chosen on the battlefield'}, rule 701.4a)`);
    (src.beheld = src.beheld || []).push({ name: nm, q: p.comp.q });   // the spell (or the permanent whose ability it is) remembers what was beheld (701.4b)
    if (p.comp.exile) { log(`${src.name}: exiled ${nm} (the beheld card)`); (state.beheldExile = state.beheldExile || []).push({ srcId: src.id, cardId: id, name: nm }); moveCard(id, 'exile'); }
    return true;
  }
  if (p.comp.k === 'waterbend') { f.card.tapped = true; log(`${src.name}: tapped ${nm} to pay {1} of the waterbend cost (rule 701.67a)`); return true; }
  return false;
}
function b4bAfterPicks(src, picks) {
  if (picks.some(p => p.comp.forage)) { log(`${src.name}: foraged (rule 701.61a)`); fireTrigger('forage', {}); }
}
function b4bWaterbent(src) { fireTrigger('waterbend', {}); log(`${src.name}: waterbend cost paid (rule 701.67c)`); }
// ---- waterbend: tap untapped artifacts and creatures you control to pay for up to N generic mana of the waterbend cost (701.67a-b)
function waterbendCands(skipId) { return state ? state.battlefield.filter(x => !x.opp && !x.tapped && x.id !== skipId && (() => { const t = permTypeInfo(x).types; return t.has('artifact') || t.has('creature'); })()) : []; }
function waterbendStep(src, mana, wbN, skipId, cb) {
  if (!wbN || !mana) { cb(mana, []); return; }
  const maxN = Math.min(wbN, manaCostParts(mana).generic), cands = waterbendCands(skipId);
  if (!maxN || !cands.length) { cb(mana, []); return; }
  const m = modal(`${src.name}: waterbend`, { width: 600, sticky: true, onCancel: () => {} });
  const sel = new Set(), rows = h('div', { class: 'prelist' }), left = h('div', { class: 'psub' });
  const upd = () => { left.replaceChildren('Cost still to pay in mana: ', symbols(reduceGenericBy(mana, sel.size)) || 'nothing'); cands.forEach((x, i) => rows.children[i].classList.toggle('sel', sel.has(x.id))); };
  cands.forEach(x => { const row = h('div', { class: 'row' }, h('span', { class: 'nm', text: x.name }), h('span', { class: 'muted small', text: permTypeInfo(x).types.has('creature') ? 'creature' : 'artifact' }));
    row.addEventListener('click', () => { if (sel.has(x.id)) sel.delete(x.id); else if (sel.size < maxN) sel.add(x.id); upd(); }); rows.append(row); });
  m.body.append(h('div', { class: 'psub', text: `Waterbend {${wbN}}: for each generic mana in it you may tap an untapped artifact or creature you control instead of paying that mana (rule 701.67a). Up to ${maxN} can help here.` }), left, rows);
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Continue', onclick: () => { const ids = [...sel]; m.close(); cb(reduceGenericBy(mana, ids.length), ids.length ? [{ comp: { k: 'waterbend' }, ids }] : []); } }));
  upd();
}
const wbReduced = (mana, wbN, skipId) => wbN ? reduceGenericBy(mana, Math.min(wbN, waterbendCands(skipId).length)) : mana;

// ---- Molten Exhale: "You may cast this spell as though it had flash if you behold a Dragon as an additional cost to cast it." (701.4a + 702.8)
function beholdFlashInfo(c) {
  const m = String(cardText(c) || '').replace(/’/g, "'").replace(/[ \t]*\([^)]*\)/g, '').match(/^You may cast this spell as though it had flash if you behold (a|an) (.+?) as an additional cost to cast it\.?$/im);
  return m ? { q: m[2], comp: { k: 'behold', n: 1, q: m[2], f: parseCostFilter(m[2]), text: `Behold ${m[1]} ${m[2]}` } } : null;
}
function beholdFlashOk(c) { const bi = beholdFlashInfo(c); return !!bi && beholdCands(bi.comp.f, c.id).length > 0; }
function beholdFlashRoute(c) { const bi = beholdFlashInfo(c); return bi ? { kind: 'beholdflash', label: `Normal cost + additional cost: behold ${/^[aeiou]/i.test(bi.q) ? 'an' : 'a'} ${bi.q} (cast it as though it had flash)`, comps: [bi.comp] } : null; }

// ---- "If this spell's additional cost was paid, ..." / "If a Dragon was beheld, ..." (601.2b, 701.4b): read as the spell resolves
function beheldMatch(c, q) { return (c.beheld || []).some(b => !q || String(b.q || '').toLowerCase().replace(/s$/, '') === String(q).toLowerCase().replace(/s$/, '') || filterMatches(q, { name: b.name })); }
function b4bPaidText(tx, c) {
  let t = String(tx || ''); if (!c || !/\badditional cost was paid\b|\bwas beheld\b|\bwas bargained\b/i.test(t)) return t;
  const condV = cond => /was bargained/i.test(cond) ? !!c.bargained : /additional cost was paid/i.test(cond) ? !!c.addPaid : (q => beheldMatch(c, q))((cond.match(/^an? (.+?) was beheld$/i) || [])[1]);
  const COND = "(this spell's additional cost was paid|this spell was bargained|an? [A-Za-z ]+? was beheld)";   /* v0.99.147 bargain (702.166c) */
  const sents = t.split(/(?<=\.)\s+/); const out = [];
  for (const s of sents) {
    let m;
    if ((m = s.match(new RegExp('^(.*?\\bdeals? )(\\d+)( damage to (?:that|the) \\w+) instead if ' + COND + '\\.$', 'i')))) {   // Cinder Strike: "It deals 4 damage to that creature instead if this spell's additional cost was paid."
      if (condV(m[4]) && out.length) out[out.length - 1] = out[out.length - 1].replace(/\bdeals? (\d+) damage/i, x => x.replace(/\d+/, m[2]));
      continue; }
    if ((m = s.match(new RegExp('^If ' + COND + ', (.+)$', 'i')))) {
      const on = condV(m[1]); let rest = m[2].trim();
      if (!on) continue;
      const inst = /^instead\s+/i.test(rest) || /\s+instead\.$/i.test(rest);
      rest = rest.replace(/^instead\s+/i, '').replace(/\s+instead\.$/i, '.'); rest = rest.charAt(0).toUpperCase() + rest.slice(1);
      if (inst && out.length) {   // the earlier sentence is replaced: the same action with the new number (Burning Curiosity), else the whole sentence
        const prev = out[out.length - 1], NUMW = /\b(?:a|an|one|two|three|four|five|six|seven|eight|nine|ten|\d+)\b|\{\d+\}/i, pn = prev.match(NUMW), rn = rest.match(NUMW);
        if (pn && rn && prev.split(/\s+/)[0].toLowerCase() === rest.split(/\s+/)[0].toLowerCase()) out[out.length - 1] = prev.replace(NUMW, rn[0]); else out[out.length - 1] = rest;
      } else out.push(rest);
      continue; }
    out.push(s);
  }
  return out.join(' ');
}

// ---- effects: forage, blight, behold (single-sentence actions, src/04 effectOptionsBase)
function b4bActionEffect(tx, srcN, obj) {
  if (!state) return null;
  const s = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').trim(); let m;
  if (/^(?:you may )?forage\.?$/i.test(s)) return { full: true, label: 'Forage (exile three cards from your graveyard or sacrifice a Food)', fn: () => { forageChoose(srcN, null, null, pk => { snap(); applyPicks({ id: obj && obj.sourceId, name: srcN }, [pk]); render(); flushTriggers(); }); } };
  if ((m = s.match(/^(?:you may )?blight (a|an|one|two|three|four|five|\d+)\.?$/i))) { const n = numw(m[1]); return { full: true, label: `Blight ${n} (put ${n === 1 ? 'a' : n} -1/-1 counter${n === 1 ? '' : 's'} on a creature you control)`, cant: blightCant(n), fn: () => blightNow(srcN, n, obj) }; }
  if ((m = s.match(/^(target opponent|each opponent) blights (a|an|one|two|three|\d+)\.?$/i))) { const n = numw(m[2]); return { full: true, label: `Your opponent blights ${n} (puts ${n === 1 ? 'a' : n} -1/-1 counter${n === 1 ? '' : 's'} on a creature they control): apply it at the table`, fn: () => log(`${srcN}: your opponent blights ${n}: they put ${n} -1/-1 counter${n === 1 ? '' : 's'} on a creature they control (rule 701.68a; apply it at the table)`) }; }
  if ((m = s.match(/^(?:you may )?behold (a|an) (.+?)\.?$/i))) { const q = m[2]; return { full: true, label: `Behold ${m[1]} ${q} (reveal a ${q} card from your hand or choose a ${q} you control)`, cant: beholdCands(parseCostFilter(q), obj && obj.sourceId).length ? '' : `you have no ${q} card in your hand and control no ${q}`, fn: () => beholdNow(srcN, q, obj) }; }
  return null;
}
function blightCant(n) { return state && state.battlefield.some(c => !c.opp && permTypeInfo(c).types.has('creature')) ? '' : `you control no creature, so you can't blight ${n} (rule 701.68b)`; }
function blightNow(src, n, obj) {
  const cr = state.battlefield.filter(c => !c.opp && permTypeInfo(c).types.has('creature'));
  if (!cr.length) { log(`${src}: you control no creature, so you can't blight ${n} (rule 701.68b)`); return; }
  const go = id => { const f = findCard(id); if (!f) return; snap(); addCounter(id, n, 'minus'); if (obj) obj.blightedId = id; log(`${src}: blight ${n}: put ${n} -1/-1 counter${n === 1 ? '' : 's'} on ${f.card.name} (rule 701.68a)`); render(); flushTriggers(); };
  if (cr.length === 1) go(cr[0].id); else pickCardsModal(`${src}: blight ${n}`, `Choose a creature you control to put ${n} -1/-1 counter${n === 1 ? '' : 's'} on (rule 701.68a).`, cr, 1, ids => go(ids[0]), 'blight');
}
function beholdNow(src, q, obj) {
  const cands = beholdCands(parseCostFilter(q), obj && obj.sourceId);
  if (!cands.length) { log(`${src}: you have no ${q} card in your hand and control no ${q}, so you can't behold one (rule 701.4a)`); return; }
  const go = id => { const f = findCard(id); if (!f) return; state.actSeq = (state.actSeq || 0) + 1; if (obj) (obj.beheld = obj.beheld || []).push({ name: f.card.name, q }); log(`${src}: beheld ${f.card.name} (${f.zone === 'hand' ? 'revealed from your hand' : 'chosen on the battlefield'}, rule 701.4a)`); render(); };
  if (cands.length === 1) go(cands[0].id); else pickCardsModal(`${src}: behold a ${q}`, `Reveal a ${q} card from your hand or choose a ${q} you control (rule 701.4a).`, cands, 1, ids => go(ids[0]), 'behold');
}
// "You may [action]. If you don't, [effect]." (Gutsplitter Gang): declining is a choice with its own result, not a skipped trigger (608.2c)
function ifYouDontOptions(tx, obj) {
  if (!state) return null;
  const sents = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().split(/(?<=\.)\s+/);
  if (sents.length !== 2 || !/^you may\b/i.test(sents[0])) return null; const m = sents[1].match(/^If you don'?t, (.+)$/i); if (!m) return null;
  const src = (obj && obj.sourceName) || 'Ability', a = b4bActionEffect(sents[0], src, obj); if (!a) return null;
  const bO = effectOptionsBase(m[1].charAt(0).toUpperCase() + m[1].slice(1), obj).filter(o => typeof o.fn === 'function' && !o.hidden); if (bO.length !== 1) return null;
  const b = bO[0], verb = sents[0].replace(/^you may /i, '').replace(/\.$/, '');
  const out = [];
  if (!a.cant) out.push({ full: true, final: true, label: a.label, fn: a.fn });
  out.push({ full: true, final: true, label: `Don't ${verb}${a.cant ? ` (${a.cant})` : ''}: ${String(b.label).replace(/^./, x => x.toLowerCase())}`, fn: () => { log(`${src}: you didn't ${verb}`); b.fn(); } });
  return out;
}
// Triggers that say "you may" are optional unless not doing it has its own result ("If you don't, ...").
const mayOpt = e => /\byou may\b/i.test(e || '') && !/\bif you don'?t\b/i.test(e || '');

// ---- Champion of the Clachan: "When this creature leaves the battlefield, return the exiled card to its owner's hand." (the card beheld and exiled as it was cast, 607.2a)
function beheldReturnOptions(tx, obj) {
  if (!/^return the exiled card to its owner'?s hand\.?$/i.test(String(tx || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()) || !obj || obj.sourceId == null) return null;
  const src = obj.sourceName || 'Ability', recs = (state.beheldExile || []).filter(r => r.srcId === obj.sourceId);
  if (!recs.length) return null;
  return [{ full: true, label: `Return ${recs.map(r => r.name).join(', ')} from exile to your hand`, fn: () => { snap(); for (const r of recs) { const f = findCard(r.cardId); if (f && f.zone === 'exile') { moveCard(r.cardId, 'hand'); log(`${src}: returned ${r.name} from exile to your hand`); } else log(`${src}: ${r.name} is no longer in exile, so it stays where it is`); } state.beheldExile = (state.beheldExile || []).filter(r => r.srcId !== obj.sourceId); render(); } }];
}

// ---- Psychogenic Probe: "Whenever a spell or ability causes a player to shuffle their library, ..." (701.24e/f: it triggers even for a library of 0 or 1 card, once per shuffle)
const SHUFFLE_TRIG_RE = /^whenever a spell or ability causes (?:a player|you|its controller) to shuffle (?:their|your|his or her) library$/;
