// v0.99.147 keywords, batch 1: Harmonize (702.180), Bargain (702.166), Transmute (702.53), Forecast (702.57), Gravestorm (702.69),
// Saddle (702.171) and Recover (702.59). Each one uses the engine's own pieces: casting from the graveyard (gyCastOptions), optional
// additional costs (additionalCosts), hand abilities (like reinforce), the storm copy trigger, crew's creature picker, and graveyard triggers.

// ---- Harmonize (702.180a-b): cast it from your graveyard for its harmonize cost, tapping up to one untapped creature you control;
// the total cost is reduced by that creature's power, and the card is exiled when it leaves the stack (c.gyExile, like flashback).
function harmonizeCost(c) {
  for (const raw of String(cardText(c) || '').replace(/\([^)]*\)/g, '').split('\n')) { const m = raw.trim().match(/^Harmonize\s+((?:\{[^}]+\})+)\s*$/i); if (m) return m[1]; }
  return null;
}
function harmonizePick(c, cb) {
  const cands = state.battlefield.filter(x => !x.opp && !x.tapped && permTypeInfo(x).types.has('creature'));
  if (!cands.length) { cb(null); return; }
  openPickCards({ title: `${c.name}: harmonize`, note: 'You may tap one untapped creature you control. The total cost is reduced by an amount of generic mana equal to its power (rule 702.180a). Summoning-sick creatures can be tapped this way.', cards: cands, min: 0, max: 1,
    done: picked => { const x = picked && picked[0]; if (!x) { cb(null); return; } snap(); x.tapped = true; const p = crewPow(x); log(`${c.name}: harmonize, tapped ${x.name} (power ${p}), so the cost is ${p} less`); cb({ id: x.id, p }); } });
}
function harmonizeUndo(c) {   // the cast was abandoned: the creature tapped for it is untapped again (rule 601.2: an illegal or cancelled cast is reversed)
  const h0 = c && c.fromGy && c.fromGy.harm; if (!h0) return; const f = findCard(h0.id); if (f && f.zone === 'battlefield') f.card.tapped = false;
}

// ---- Bargain (702.166a-b): "As an additional cost to cast this spell, you may sacrifice an artifact, enchantment, or token."
function bargainCut(c) { for (const raw of String(cardText(c) || '').replace(/\u2019/g, "'").split('\n')) { const m = raw.trim().match(BARGAIN_CUT_RE); if (m) return +m[1]; } return 0; }
function bargainOffer(c) {
  const cut = bargainCut(c);
  return { label: 'Bargain \u2014 sacrifice an artifact, enchantment, or token' + (cut ? ` (the spell then costs {${cut}} less)` : ''), mana: '', comps: parseCostComps('Sacrifice an artifact, enchantment, or token', c.name), bargain: true, cut };
}

// ---- Hand abilities: Transmute (702.53a) and Forecast (702.57a-b)
function transmuteFor(c) {
  if (!c || c.token) return null;
  for (const raw of String(cardText(c) || '').replace(/\([^)]*\)/g, '').split('\n')) { const m = raw.trim().match(/^Transmute\s+((?:\{[^}]+\})+)\s*$/i); if (m) return { cost: m[1] }; }
  return null;
}
function forecastFor(c) {
  if (!c || c.token) return null;
  const nm = String((cardInfo(c.name) || {}).name || c.name).split(' // ')[0];
  for (const raw of String(cardText(c) || '').replace(/\([^)]*\)/g, '').split('\n')) {
    const m = raw.trim().match(/^Forecast\s*[—-]\s*((?:\{[^}]+\})+),\s*Reveal (?:this card|~|.+?) from your hand:\s*(.+?)\s*$/i);
    if (m) return { cost: m[1], effect: m[2].replace(selfNameRe(nm), '~') };
  }
  return null;
}
function forecastWhy(c) {
  if (!state || state.phase !== 'play' || state.step !== 1) return 'Forecast can be activated only during your upkeep (rule 702.57b).';
  if (c.forecastTurn === state.turn) return 'This card\'s forecast ability was already activated this turn (rule 702.57b: only once each turn).';
  if (holdForTriggers() || state.discarding) return 'Finish putting triggered abilities on the stack first.';
  return '';
}
function payHandAbility(c, cost, label, cb) {   // the normal mana payment, as reinforce does it
  if (!manaPaymentAllocation(manaCostParts(cost), state.manaPool || {}, manaSources(), null).ok) { toast('Not enough mana', `${label} costs ${cost}.`); return; }
  if (teach('stackGuidance')) { openManaPayment(c, ids => { snap(); tapManaIds(ids || []); cb(); }, cost, label); return; }
  const plan = manaPaymentAllocation(manaCostParts(cost), state.manaPool || {}, manaSources(), null);
  state.manaPool = plan.pool; snap(); tapManaIds(plan.used.map(i => manaSources()[i].card.id)); cb();
}
function transmuteCard(id) {
  const f = findCard(id); if (!f || f.zone !== 'hand') return; const c = f.card, tm = transmuteFor(c); if (!tm) return;
  if (!canPlaySorcerySpeedNow()) { toast('Not now', 'Transmute can be activated only as a sorcery: your main phase, with an empty stack (rule 702.53a).'); return; }
  const mv = mvOf(cardInfo(c.name));
  payHandAbility(c, tm.cost, `Transmute ${c.name}`, () => {
    if (!findCard(id) || findCard(id).zone !== 'hand') return;
    snapMuted = true; costHold = true; discardHow = 'transmute'; try { log(`${c.name}: transmute (${tm.cost}, discarded)`); moveCard(id, 'graveyard'); } finally { snapMuted = false; costHold = false; discardHow = null; }
    state.stack.push({ ability: true, id: state.nextId++, name: `${c.name} — transmute`, sourceId: null, sourceName: c.name, cost: 'Transmute ' + tm.cost, text: `Search your library for a card with mana value ${mv}, reveal it, put it into your hand, then shuffle.` });
    state.priority = { active: true, passed: false }; render(); openStack();
  });
}
function forecastCard(id) {
  const f = findCard(id); if (!f || f.zone !== 'hand') return; const c = f.card, fc = forecastFor(c); if (!fc) return;
  { const why = forecastWhy(c); if (why) { toast('Not now', why); return; } }
  const specs = parseTargetSpecs(fc.effect);
  const go = picked => payHandAbility(c, fc.cost, `Forecast ${c.name}`, () => {
    if (!findCard(id) || findCard(id).zone !== 'hand') return;
    c.forecastTurn = state.turn; log(`${c.name}: forecast (${fc.cost}), the card is revealed from your hand and stays there`);
    state.stack.push({ ability: true, id: state.nextId++, name: `${c.name} — forecast`, sourceId: c.id, sourceName: c.name, cost: 'Forecast — ' + fc.cost, text: fc.effect, targets: picked || undefined, _tgtAsked: !!picked });
    state.priority = { active: true, passed: false }; render(); openStack();
  });
  if (specs.length) chooseTargets(c.name, specs, picked => go(picked), { srcId: null, onCancel: () => {} }); else go(null);
}
function kwB1HandItems(c) {
  const out = [];
  { const tm = transmuteFor(c); if (tm) out.push({ label: `Transmute (${tm.cost})` + (canPlaySorcerySpeedNow() ? '' : ' — not now'), title: 'Pay the cost and discard this card: search your library for a card with the same mana value', fn: () => transmuteCard(c.id) }); }
  { const fc = forecastFor(c); if (fc) { const w = forecastWhy(c); out.push({ label: `Forecast (${fc.cost})` + (w ? ' — not now' : ''), title: w || `Reveal this card from your hand: ${fc.effect}`, fn: () => forecastCard(c.id) }); } }
  return out;
}
function kwB1HandReady(c) {
  { const tm = transmuteFor(c); if (tm && canPlaySorcerySpeedNow() && manaFeasible(c, tm.cost)) return `Transmute (${tm.cost}) can be activated now`; }
  { const fc = forecastFor(c); if (fc && !forecastWhy(c) && manaFeasible(c, fc.cost)) return `Forecast (${fc.cost}) can be activated now`; }
  return '';
}

// ---- Gravestorm (702.69a): "When you cast this spell, copy it for each permanent that was put into a graveyard from the battlefield this turn."
// Each instance triggers separately (702.69b). The count is the turn's record of permanents put into a graveyard from the battlefield.
function gravestormOnCast(c) {
  if (!c || c.copy) return;
  const k = String(cardText(c) || '').replace(/\([^)]*\)/g, '').split('\n').filter(l => /^gravestorm\s*$/i.test(l.trim())).length; if (!k) return;
  const n = memThisTurn('died').length;
  for (let i = 0; i < k; i++) {
    state.stack.push({ ability: true, trigger: true, special: 'storm', id: state.nextId++, name: `${c.name} — gravestorm`, sourceId: c.id, sourceName: c.name, spellId: c.id, n, text: `Gravestorm — copy ${c.name} for each permanent put into a graveyard from the battlefield this turn (${n}).` });
    log(`${c.name}: gravestorm triggers (${n} permanent${n === 1 ? '' : 's'} put into a graveyard from the battlefield this turn)`);
  }
}

// ---- Saddle (702.171a-c): "Tap any number of other untapped creatures you control with total power N or greater: This permanent becomes
// saddled until end of turn. Activate only as a sorcery." Saddled lasts until end of turn or until it leaves the battlefield (702.171b).
const isSaddled = c => !!(c && state && c.saddled === state.turn);
function saddlePick(mount, n, cb) {
  const cands = crewCands(mount), have = cands.reduce((a, x) => a + crewPow(x), 0);
  if (have < n) { toast('Cannot saddle', `${mount.name} needs other untapped creatures with total power ${n} or more (you have ${have}).`); return; }
  openPickCards({ title: `${mount.name}: Saddle ${n}`, note: `Tap any number of other untapped creatures you control with total power ${n} or more. Summoning-sick creatures can saddle.`, cards: cands, min: 1, max: cands.length,
    done: picked => { const sum = picked.reduce((a, x) => a + crewPow(x), 0);
      if (sum < n) { toast('Not enough power', `Those creatures have total power ${sum}; ${mount.name} needs ${n}.`); saddlePick(mount, n, cb); return; }
      snap(); for (const x of picked) x.tapped = true; mount.saddledBy = { turn: state.turn, ids: picked.map(x => x.id) };
      log(`${mount.name}: saddled by tapping ${picked.map(x => x.name).join(', ')} (total power ${sum})`); cb(); } });
}
function saddleOptions(tx, obj) {
  if (!state || !/^~ becomes saddled until end of turn\.?(?:\s*Activate only as a sorcery\.?)?$/i.test(String(tx || '').replace(selfNameRe((obj && obj.sourceName) || ''), '~').trim())) return null;
  const nm = (obj && obj.sourceName) || 'Mount';
  return [{ full: true, label: `${nm} becomes saddled until end of turn`, fn: () => { const f = obj && obj.sourceId != null ? findCard(obj.sourceId) : null; if (!f || f.zone !== 'battlefield') { log(`${nm} is no longer on the battlefield`); render(); return; }
    snap(); f.card.saddled = state.turn; log(`${nm} is saddled until end of turn (rule 702.171b)`); render(); } }];
}

// ---- Recover (702.59a): "When a creature is put into your graveyard from the battlefield, you may pay [cost]. If you do, return this card
// from your graveyard to your hand. Otherwise, exile this card." It works only while the card is in your graveyard.
function recoverOptions(obj) {
  const cost = String(obj.arg || '').trim(), nm = obj.sourceName || 'Recover', f = obj.sourceId != null ? findCard(obj.sourceId) : null;
  if (!f || f.zone !== 'graveyard') return [{ full: true, label: `${nm} is no longer in your graveyard: nothing happens`, fn: () => log(`${nm}: recover does nothing, the card left your graveyard`) }];
  const toHand = () => { const g = findCard(obj.sourceId); if (g && g.zone === 'graveyard') { moveCard(g.card.id, 'hand'); log(`${nm}: recovered, returned from your graveyard to your hand`); } render(); };
  const exile = () => { const g = findCard(obj.sourceId); if (g && g.zone === 'graveyard') { moveCard(g.card.id, 'exile'); log(`${nm}: recover was not paid, so it is exiled`); } render(); };
  if (/^pay half your life, rounded up\.?$/i.test(cost)) { const n = Math.ceil(Math.max(0, state.life) / 2);   // 119.4 + 107.1a: life paid as a cost, half rounded up
    return [{ full: true, must: true, label: `Pay ${n} life (half your life, rounded up): return ${nm} to your hand`, fn: () => { snap(); state.life -= n; log(`${nm}: paid ${n} life for recover`); toHand(); } }, { full: true, must: true, label: `Don't pay: exile ${nm}`, fn: exile }]; }
  if (!/^(?:\{[^}]+\})+$/.test(cost)) return [{ full: true, must: true, label: `I paid the recover cost (${cost}) by hand: return ${nm} to your hand`, fn: toHand }, { full: true, must: true, label: `Don't pay: exile ${nm}`, fn: exile }];
  return [{ full: true, must: true, label: `Pay ${cost}: return ${nm} to your hand`, fn: () => { if (!payManaThen(f.card, cost, `${nm}: recover ${cost}`, toHand)) exile(); } },
    { full: true, must: true, label: `Don't pay: exile ${nm}`, fn: exile }];   // 702.59a: one or the other
}

// ---- What the card reader says about these lines (src/37)
function kwB1LineNote(line, name) {
  if (BARGAIN_CUT_RE.test(line.replace(/\u2019/g, "'"))) return { kind: 'static', st: 'ok', note: 'Bargain discount (601.2f): when you choose to bargain as you cast it, the total cost is reduced.' };
  if (/^Recover\s*[\u2014-]\s*Pay half your life, rounded up\.?$/i.test(line)) return { kind: 'keyword', st: 'ok', note: 'Recover (702.59a): when a creature is put into your graveyard from the battlefield, you may pay half your life, rounded up, to return this card to your hand; otherwise it is exiled.' };
  if (/^Forecast\s*[—-]/i.test(line)) {
    const fc = forecastFor({ name }); if (!fc) return null; let ok = false; try { ok = !uncoveredClauses(fc.effect).length && recognizedEffects(fc.effect).length > 0; } catch (e) { ok = false; }
    return { kind: 'keyword', st: ok ? 'ok' : 'part', note: `Forecast (702.57): right-click the card in your hand during your upkeep (once each turn). The app pays the cost, the card is revealed and stays in your hand, and "${fc.effect}" goes on the stack${ok ? '' : ', but the app does not fully apply that effect: finish it by hand'}.` };
  }
  return null;
}
