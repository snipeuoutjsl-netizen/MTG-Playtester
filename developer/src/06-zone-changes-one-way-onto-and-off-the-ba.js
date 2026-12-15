// ---------------------------------------------------------------- zone changes: ONE way onto and off the battlefield
// Whatever puts a permanent onto the battlefield (playing a land, a spell resolving, a fetch, a reanimation, a token,
// dragging a card by hand) goes through enterBattlefield(); whatever takes one off goes through leaveBattlefield().
// That is where "enters tapped", the shockland question, surveil lands, enters-the-battlefield triggers, landfall, the
// legend rule, replacement effects ("exile it instead"), dies/leaves triggers and the turn memory are handled, once.
function memNote(kind, c) {
  if (!state || !c) return;
  let m = state.mem; if (!m || m.turn !== state.turn) m = state.mem = { turn: state.turn, entered: [], left: [], died: [] };
  (m[kind] = m[kind] || []).push({ id: c.id, name: c.name, type: c.token ? (kind === 'sacked' ? 'Token ' + (permTypeLine(c) || 'Creature') : 'Token Creature') : (frontType(c) || ''), token: !!c.token });
}
// What happened this turn, e.g. memThisTurn('entered', x => /Creature/.test(x.type)).length
function memThisTurn(kind, pred) {
  const m = state && state.mem; if (!m || m.turn !== state.turn) return [];
  return (m[kind] || []).filter(pred || (() => true));
}
function enterBattlefield(c, o = {}) {
  if (!state || !c) return c;
  // o.from: 'hand' | 'stack' | 'library' | 'graveyard' | 'exile' | 'effect'   o.tapped: force tapped/untapped
  // o.logMsg: logged first   o.afterPlace(c): runs once it is on the battlefield, before any triggers (counters, flags)
  if (cageBlocksEnter(c, o.from)) { const g = globalHas(/^Creature cards in graveyards and libraries can't enter the battlefield\.?$/i); log(`${g.g.name}: ${c.name} can't enter the battlefield from your ${o.from}; it stays there`); toast("It can't enter", `${g.g.name}: creature cards in graveyards and libraries can't enter the battlefield.`); if (o.from === 'graveyard' && !state.graveyard.includes(c)) state.graveyard.push(c); else if (o.from === 'library' && !state.library.includes(c)) state.library.unshift(c); return c; }
  { const pr = priestExiles(c, o.from); if (pr) { log(`${pr.name}: ${c.name} would enter without being cast, so it is exiled instead`); toast('Exiled instead', `${pr.name}: a nontoken creature that would enter and wasn't cast is exiled instead.`); for (const z of ['hand', 'library', 'graveyard']) { const k = state[z].indexOf(c); if (k >= 0) state[z].splice(k, 1); } state.exile.push(c); render(); return c; } }
  c.counters = c.counters || { plus: 0, minus: 0 };
  c.enteredFrom = o.from || 'effect'; c.enteredCastFromGy = o.from === 'stack' && !!(c.fromGy || c.castFrom === 'graveyard');   // v0.99.45 "enters from your graveyard" (Prized Amalgam, Flayer of the Hatebound)
  c.echoDue = true;   // CR 702.30a echo: it came under your control since your last upkeep
  sfx(!c.token && isLandName(c.name) ? 'land' : 'enter');
  if (o.logMsg) log(o.logMsg);
  const et = o.tapped !== undefined ? { tapped: !!o.tapped, why: o.why || '' } : (c.token ? { tapped: false, why: '' } : etbTapped(c));
  if (et.tapped && o.tapped === undefined && landsEnterUntapped(c)) { et.tapped = false; et.why = ''; }
  c.ts = clrStamp(); state.battlefield.push(c);   // v0.99.140 its timestamp (613.7d)
  applyEtbTapped(c, et);
  const ask = entryChoice(c);   // v0.99.140 chosen before anything else looks at it (614.12a)
  etbCounters(c, !!ask);
  if (isSaga(c)) { try { sagaAdvance(c, true); } catch (e) { console.error(e); } }
  { const nr = riotCount(c); for (let k = 0; k < nr; k++) queueTrigger({ kind: 'riot', cardId: c.id }); }   // v0.99.116 CR 702.136a-b riot: a choice made as it enters for each instance, not a trigger (living weapon is a trigger now: src/79)
  for (const n of tributeNs(c)) queueTrigger({ kind: 'tribute', cardId: c.id, n });   // v0.99.130 CR 702.104a tribute: the opponent's choice as it enters, made before its "when this enters" abilities are checked (src/79-batch3d)
  championForget(c);   // v0.99.130 a new object: no card is exiled with it yet (400.7, 607.2k)
  if (isAuraCard(c) && !c.att && o.from !== 'effect') queueTrigger({ kind: 'attach', cardId: c.id });
  if (!c.token) { const tx0 = (cardText(c) || '').replace(/\u2019/g, "'"); let cm;
    if ((cm = tx0.match(/^If .+ would enter(?: the battlefield)?, you may discard an? ([a-z]+) card instead\./im))) queueTrigger({ kind: 'discardInstead', cardId: c.id, what: cm[1] });
 }
  if (ask) queueTrigger({ kind: 'choose', cardId: c.id, what: ask });   // (entryChoice: src/87-enters-with.js)
  memNote('entered', c);
  if (o.afterPlace) o.afterPlace(c);
  if (!c.prepared && prepSpellOf(c) && entersPrepared(c)) becomePrepared(c, 'it enters prepared');   // CR 723.3c
  if (ask) { c.enteredTurn = state.turn; c.entryWait = { hand: o.from === 'hand' }; return c; }   // the rest follows the choice (finishEntry)
  landEntryTriggers(c, o.from !== 'hand');   // a land you played can be taken back; one put there by an effect cannot
  permanentEntered(c);
  return c;
}
// v0.99.127 CR 701.21a: to sacrifice a permanent is to move it from the battlefield to its owner's graveyard (a replacement effect may send it elsewhere; it was
// still sacrificed). Every place the app sacrifices something runs the move inside asSacrifice, so "whenever you sacrifice ..." triggers (src/04-trigger-match.js).
const sacIds = new Set();
function asSacrifice(id, fn) { if (id === null || id === undefined) return fn(); sacIds.add(id); try { return fn(); } finally { sacIds.delete(id); } }
function leaveBattlefield(c, dest = 'graveyard', o = {}) {
  if (!state || !c) return null;
  if (sacIds.delete(c.id) && state.battlefield.some(x => x.id === c.id)) fireTrigger('sacrificed', { card: c });   // as it is sacrificed, while it still has its characteristics on the battlefield (CR 603.10a)
  const i = state.battlefield.findIndex(x => x.id === c.id);
  if (i >= 0) state.battlefield.splice(i, 1);
  c._wasAttacking = !!(state.combat && Array.isArray(state.combat.attackers) && state.combat.attackers.some(a => (a && a.id !== undefined ? a.id : a) === c.id)); delete c._tw;   // v0.99.127 "whenever an attacking creature dies" looks back (CR 603.10a)
  if (state.combat && Array.isArray(state.combat.attackers)) state.combat.attackers = state.combat.attackers.filter(a => (a && a.id !== undefined ? a.id : a) !== c.id);   // v0.99.124 CR 506.4: a permanent that leaves the battlefield is removed from combat
  memNote('left', c);
  if (c.pairedWith) unpairCard(c);
  fxOnLeave(c);
  c._hostOf = state.battlefield.filter(x => x.att === c.id).map(x => x.id);   // what was attached to it, for "whenever equipped creature dies"
  detachFrom(c);
  if (c.kicks && c.kicks.length) c.lastKicks = c.kicks; else delete c.lastKicks;   // v0.99.141 for an "if it was kicked" ability that resolves after it left (608.2h)
  for (const k of ['saddled', 'saddledBy', 'bargained', 'goadedTurn', 'noRegenTurn', 'becomes', 'basePT', 'tmp', 'tmpKw', 'exileAtEnd', 'overloaded', 'bestowed', 'bestowAura', 'mutating', 'replicateN', 'preAlt', 'miracleNow', 'blitzed', 'dashed', 'casualtyPaid', 'squadN', 'offspringPaid', 'impended', 'target', 'targets', 'dmg', 'xValue', 'modes', 'modeTexts', 'loyalty', 'evoked', 'kicked', 'kicks', 'gained', 'exiledWith', 'tributePaid', 'harnessed', 'colFx', 'ts', 'trigN', 'entryWait', 'xLoy']) delete c[k];
  c.lki = { plus: counterCount(c, 'plus'), minus: counterCount(c, 'minus') };   // last known information (CR 603.10a): persist and undying look at the counters it HAD
  c.tapped = false; c.counters = { plus: 0, minus: 0 }; c._noCtr = false;
  delete c.chosen;
  if (c.fd) fdLeave(c);   // v0.99.135 a face-down permanent is revealed and is its real card in the new zone (708.9)
  if (c.faceOf) { c.name = c.faceOf; delete c.faceOf; delete c.face; }   // a transformed card is its front face again in any other zone (rule 712.6a)
  if (c.origName) { c.name = c.origName; delete c.origName; }
  const _mp = c.mutParts ? c : null;
  if (dest === 'graveyard' && !c.dieExileTurn && (state.fx || []).some(e => e.kind === 'dieexile' && (!e.dealtBy || (c.dmgBy && c.dmgBy.turn === state.turn && c.dmgBy.srcs.includes(e.dealtBy)))) && permZone(c) === 'creatures') c.dieExileTurn = state.turn;   // v0.99.80 "If a creature would die this turn, exile it instead"
  if (c.dieExileTurn === state.turn && dest === 'graveyard') { log(`${c.name} would die, so it is exiled instead`); dest = 'exile'; }   // v0.99.68 "If that creature would die this turn, exile it instead" (CR 614.1a)
  delete c.dieExileTurn;
  if (c.exileInstead && dest !== 'exile') { log(`${c.name} would leave the battlefield, so it is exiled instead`); dest = 'exile'; }
  if (c.prepared) unprepare(c, 'it left the battlefield');   // CR 723.3c
  delete c.exileInstead; delete c.monstrous; delete c.exerted; delete c.classLevel; delete c.doors;   /* v0.99.103 a Room that comes back is a new object with both doors locked (CR 709.5e) */   // CR 400.7 + 717.2d: a Class that returns is a new object at level 1
    // CR 701.37b: monstrous lasts until it leaves the battlefield
  if (_mp) mutSpawnParts(c, dest);
  if (c.token) {   // a token that leaves the battlefield ceases to exist, but it did leave (and may have died)
    log(`Token ${c.name} left the battlefield`);
    if (dest === 'graveyard') { memNote('died', c); fireTrigger('dies', { card: c }); }
    fireTrigger('leaves', { card: c });
    return 'gone';
  }
  if (dest === 'graveyard') { const where = gyPush(c, 'battlefield'); if (where === 'graveyard') memNote('died', c); if (c.meld) meldSplit(c, where); return where; }   // v0.99.124 a melded permanent is two cards there (713.8)
  if (dest === 'exile') state.exile.push(c);
  else if (dest === 'hand') state.hand.push(c);
  else if (dest === 'library') { if (o.pos === 'bottom') state.library.push(c); else state.library.unshift(c); }
  else state[dest].push(c);
  fireTrigger('leaves', { card: c });
  if (c.meld) meldSplit(c, dest);   // v0.99.124 713.8: after its leave abilities saw the melded permanent
  return dest;
}
// Every card going to the graveyard goes through here so replacement effects can apply.
let discardHow = null, silentGy = false;
function gyPush(c, from) {
  if (c) { delete c.splicedTx; delete c.colFx; }
  if (c.gyExile) { delete c.gyExile; state.exile.push(c); log(`${c.faceOf || c.name} was cast from the graveyard, so it is exiled instead of going anywhere else`); if (from === 'battlefield') fireTrigger('leaves', { card: c }); if (c.half && from !== 'stack') restoreHalf(c); return 'exile'; }
  if (c.half && from !== 'stack') restoreHalf(c);
  if (c.exileInstead && from === 'battlefield') { delete c.exileInstead; delete c.exileAtEnd; state.exile.push(c); log(`${c.name} would leave the battlefield, so it is exiled instead`); fireTrigger('leaves', { card: c }); return 'exile'; }   // (leaveBattlefield normally handles this first)
  // v0.99.115 madness (CR 702.35a): a discarded card with madness is discarded into exile instead, and its trigger lets you cast it for its madness cost
  { const mad = from === 'hand' && !silentGy && !c.token ? madnessCost(c) : null;
    if (mad) { state.exile.push(c); c.madness = mad; log(`${c.name} was discarded into exile (madness ${mad})`); fireTrigger('discard', { card: c, how: discardHow || 'discard' });
      queueTrigger({ kind: 'ability', cardId: c.id, cardName: c.name, noYield: true, special: 'kw', kw: 'madness', n: 0, optional: false, why: `You discarded ${c.name}, which has madness (rule 702.35).`, text: `Madness (keyword, CR 702.35): you may cast ${c.name} by paying ${mad}. If you don't, it goes to your graveyard.`, effect: 'You may cast it for its madness cost.' });
      return 'exile'; } }
  const fx = staticFx();
  if (fx.gyExile && !(c.id === undefined)) {
    state.exile.push(c);
    log(`${c.name} would go to the graveyard, but ${fx.gyExile} exiles it instead`);
    toast('Exiled instead', `${fx.gyExile} replaces going to the graveyard.`);
    if (from === 'battlefield') fireTrigger('leaves', { card: c });
    return 'exile';
  }
  state.graveyard.push(c);
  if (from === 'battlefield') { fireTrigger('dies', { card: c }); fireTrigger('leaves', { card: c }); }
  if (!silentGy) { fireTrigger('gyenter', { card: c, from }); if (from === 'hand') fireTrigger('discard', { card: c, how: discardHow || 'discard' }); }
  return 'graveyard';
}


// v0.99.115 madness: the cost on the card, the offer when its trigger resolves, and the cast (it ignores the usual timing: CR 702.35a casts it as the trigger resolves)
function madnessCost(c) { const tx = String(cardText(c) || '').replace(/\([^)]*\)/g, ''); const m = tx.match(/^Madness\s+((?:\{[^}]+\})+)\s*$/im) || tx.match(/^Madness\s*[\u2014-]\s*(.+?)\.?$/im); return m ? m[1] : null; }
function madnessToGy(c) { const i = state.exile.indexOf(c); if (i >= 0) state.exile.splice(i, 1); delete c.madness; delete c.madnessCast; state.graveyard.push(c); log(`${c.name}: not cast for madness, so it goes to your graveyard`); render(); }
function madnessOffer(id) {
  const c = state.exile.find(x => x.id === id); if (!c || !c.madness) return;
  const m = modal(`Madness: cast ${c.name}?`, { width: 520, sticky: true, noClose: true });
  m.body.append(h('div', { class: 'psub', text: `You discarded ${c.name} into exile. You may cast it now by paying its madness cost, ${c.madness}, whatever the phase. If you don't, it goes to your graveyard.` }));
  m.foot.append(h('button', { text: 'Put it in my graveyard', onclick: () => { m.close(); madnessToGy(c); } }),
    h('button', { class: 'primary', text: `Cast it for ${c.madness}`, onclick: () => { m.close(); const i = state.exile.indexOf(c); if (i < 0) return; state.exile.splice(i, 1); c.fromExile = true; c.madnessCast = true; state.hand.push(c); state.halfChosen = c.id; castSpell(c.id); } }));
}
