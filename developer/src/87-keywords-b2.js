// v0.99.150 keywords, batch 2 (Comprehensive Rules, 6 November 2026): Conspire (702.78), Skulk (702.118), Assist (702.132), Demonstrate (702.144),
// Freerunning (702.173), Max Speed and Start Your Engines! (702.178, 702.179), Sneak (702.190) and Teamwork (702.194).
// Each one uses the engine's own pieces: optional additional costs (additionalCosts), the copy trigger of replicate and casualty (special 'storm'),
// the alternative-cost table (ALT_KW), ninjutsu's unblocked attackers, the practice opponent's blocking rules and the card-text filters (cardText).

// ---- Conspire (702.78a): "As an additional cost to cast this spell, you may tap two untapped creatures you control that each share a color with it"
// and "When you cast this spell, if its conspire cost was paid, copy it. If the spell has any targets, you may choose new targets for the copy."
// Each instance is paid and triggers on its own (702.78b).
function conspireOffer(c) {
  const f = parseCostFilter('untapped creature'), cols = (() => { try { return effColors(c); } catch (e) { return []; } })();
  for (const a of f.alts) a.colors = cols.slice();
  const text = 'Tap two untapped creatures you control that share a color with it';
  return { label: 'Conspire — tap two untapped creatures you control that share a color with it', mana: '', comps: cols.length ? [{ k: 'tapOther', n: 2, f, text }] : [{ k: 'other', text: text + ' (it has no color, so no creature shares one)' }], conspire: true };
}
function conspireOnCast(c) {
  const n = c.conspiredN || 0; if (!n || c.copy) return; delete c.conspiredN;
  for (let i = 0; i < n; i++) state.stack.push({ ability: true, trigger: true, special: 'storm', id: state.nextId++, name: `${c.name} — conspire`, sourceId: c.id, sourceName: c.name, spellId: c.id, n: 1, text: 'Conspire — when you cast this spell, if its conspire cost was paid, copy it. If the spell has any targets, you may choose new targets for the copy (rule 702.78a).' });
  log(`${c.name}: its conspire cost was paid, so a copy is created when the trigger resolves`);
}

// ---- Teamwork N (702.194a): "As an additional cost to cast this spell, you may tap any number of creatures you control with total power N or more."
// "If this spell was cast using teamwork" (702.194b) is read as the spell resolves, like "if it was bargained".
function teamworkOffer(n) {
  return { label: `Teamwork ${n} — tap any number of untapped creatures you control with total power ${n} or more`, mana: '', comps: [{ k: 'tapPower', n: 1, need: n, f: parseCostFilter('untapped creature'), text: `Tap untapped creatures you control with total power ${n} or more` }], teamwork: true };
}
const tapPowerOf = x => { try { return Math.max(0, ptCalc(x).p); } catch (e) { return 0; } };
function tapPowerCands(comp, taken) { return state.battlefield.filter(x => !x.opp && !x.tapped && !taken.has(x.id) && permTypeInfo(x).types.has('creature')); }
function tapPowerFeasible(comp, taken) { const cs = tapPowerCands(comp, taken); return cs.reduce((a, x) => a + tapPowerOf(x), 0) >= comp.need ? '' : `${comp.text} (your untapped creatures have ${cs.reduce((a, x) => a + tapPowerOf(x), 0)} power in all)`; }
function tapPowerPick(src, comp, taken, done) {
  const cands = tapPowerCands(comp, taken);
  openPickCards({ title: `${src.name}: teamwork`, note: `Tap any number of untapped creatures you control with total power ${comp.need} or more (rule 702.194a). Summoning-sick creatures can be tapped this way.`, cards: cands, min: 1, max: cands.length,
    done: picked => { const ids = (picked || []).map(x => x.id), p = (picked || []).reduce((a, x) => a + tapPowerOf(x), 0);
      if (p < comp.need) { toast('Not enough power', `Those creatures have ${p} power in all; teamwork ${comp.need} needs ${comp.need} or more.`); tapPowerPick(src, comp, taken, done); return; }
      done(ids); } });
}

// ---- Assist (702.132a): if the total cost has a generic part, another player may pay some of that generic mana before you pay the rest.
function assistFor(c) { return !!c && /^Assist\b/im.test(String(cardText(c) || '').replace(/\([^)]*\)/g, '')); }
function genericOf(mana) { return (String(mana || '').match(/\{(\d+)\}/g) || []).reduce((a, s) => a + +s.slice(1, -1), 0); }
function assistChoose(c, mana, cb) {
  const max = genericOf(mana); if (!max) { cb(0); return; }
  const m = modal(`${c.name}: assist`, { width: 440, sticky: true });
  let k = 0; const num = h('b', { class: 'cost-n', text: '0', 'aria-live': 'polite' });
  const st = d => { k = Math.max(0, Math.min(max, k + d)); num.textContent = String(k); minus.disabled = k <= 0; plus.disabled = k >= max; };
  const minus = h('button', { class: 'amt-btn cost-step', text: '−', title: 'One less', onclick: () => st(-1) }), plus = h('button', { class: 'amt-btn cost-step', text: '+', title: 'One more', onclick: () => st(1) });
  m.body.append(h('div', { class: 'psub', text: `Another player may pay for some of the generic mana in this spell's total cost (${mana}), before you pay the rest (rule 702.132a). How much do they pay?` }),
    h('div', { class: 'amt-step' }, minus, num, plus), h('div', { class: 'muted small', text: `Up to ${max}. The app does not track the other player's mana: they pay it from their own.` }));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Continue', onclick: () => { m.close(); cb(k); } }));
  st(0);
}

// ---- Demonstrate (702.144a): "When you cast this spell, you may copy it. If you do, choose an opponent to also copy it. Players may choose new
// targets for their copies." Your opponent's copy is theirs: it resolves as an opponent's spell, whose effects you apply at the table.
function demonstrateFor(c) { return !!c && /^Demonstrate\b/im.test(String(cardText(c) || '').replace(/\([^)]*\)/g, '')); }
function demonstrateOnCast(c) {
  if (!demonstrateFor(c) || c.copy) return;
  state.stack.push({ ability: true, trigger: true, special: 'demonstrate', id: state.nextId++, name: `${c.name} — demonstrate`, sourceId: c.id, sourceName: c.name, spellId: c.id, text: 'Demonstrate — when you cast this spell, you may copy it. If you do, choose an opponent to also copy it. Players may choose new targets for their copies (rule 702.144a).' });
}
function demonstrateResolve(obj, done) {
  const sp = state.stack.find(x => x.id === obj.spellId);
  if (!sp) { log(`${obj.sourceName}: the spell is no longer on the stack, so nothing is copied`); render(); if (done) done(); return; }
  appAsk(`${obj.sourceName}: demonstrate`, `Copy ${sp.name}? If you do, your opponent also copies it.`, 'Copy it', false, "Don't copy").then(yes => {
    if (!yes) { log(`${obj.sourceName}: demonstrate, you don't copy it (so your opponent doesn't either)`); render(); if (done) done(); return; }
    makeSpellCopies(sp.id, 1, `${obj.sourceName} (demonstrate)`);
    const oc = JSON.parse(JSON.stringify(sp)); oc.id = state.nextId++; oc.copy = true; oc.opp = true; delete oc.targets; delete oc.target; delete oc.gyExile;
    state.stack.push(oc); state.priority = { active: true, passed: false };
    log(`${obj.sourceName}: your opponent also copies it. Their copy is their spell: they choose its targets, and you apply what it does to them at the table (rule 702.144a)`);
    render(); if (done) done();
  });
}

// ---- Freerunning (702.173a): cast for the freerunning cost if a player was dealt combat damage this turn by a creature that, as it dealt that
// damage, was an Assassin creature or a commander you controlled.
function noteFreerun(cards) {
  const hit = (cards || []).filter(Boolean).find(d => d.isCommander || permTypeInfo(d).subs.has('assassin') || /\bchangeling\b/i.test(cardText(d) || ''));
  if (hit) state.freerunTurn = { turn: state.turn, name: hit.name };
}
function freerunWhy() { const f = state.freerunTurn; return f && f.turn === state.turn ? '' : 'no Assassin or commander you controlled has dealt combat damage to a player this turn'; }

// ---- Sneak (702.190): any time you could cast an instant during your declare blockers step, you may cast it by paying the sneak cost and returning
// an unblocked creature you control to its owner's hand instead of its mana cost. A permanent spell cast this way enters tapped and attacking.
function sneakComps() { return [{ k: 'bounce', n: 1, f: parseCostFilter('creature'), unblocked: true, text: 'Return an unblocked attacking creature you control to its owner\'s hand' }]; }
function sneakInfo(c) { return !!c && !c.fromGy && !c.fromExile && /^Sneak\s+\{/im.test(String(cardText(c) || '').replace(/\([^)]*\)/g, '')); }
function sneakWhy() {
  if (!state || state.phase !== 'play') return 'start a game first';
  if (!STEPS[state.step] || STEPS[state.step].id !== 'block') return 'only during your declare blockers step';
  if (!unblockedAttackers().length) return 'you have no unblocked attacking creature to return to your hand';
  return '';
}
function sneakOk(c) { return sneakInfo(c) && !sneakWhy() && altCostsFor(c).some(a => a.kind === 'sneak'); }
function sneakEnters(c) {
  if (!c.sneaked) return; delete c.sneaked;
  const cb = state.combat; if (!cb || !cb.declared) { log(`${c.name}: cast with sneak, but combat is over, so it isn't attacking`); return; }
  cb.attackers = (cb.attackers || []).concat([c.id]);   // attacking without being declared as an attacker: "whenever ~ attacks" does not trigger (CR 508.4)
  log(`${c.name}: cast with sneak, it entered tapped and attacking (rule 702.190b)`);
}

// ---- Start Your Engines! and Max Speed (702.179, 702.178). A player has no speed until a rule or effect gives one (702.179b); for effects a player
// with no speed has speed 0 (702.179f).
function speedNow() { const gs = state && state.gs; return gs && gs.speed !== undefined ? gs.speed : null; }
const speedVal = () => speedNow() || 0;
// 702.179a: a state-based action. If you control a permanent with start your engines! and have no speed, your speed becomes 1.
function speedSBA() {
  if (!state || state.phase !== 'play') return; const gs = state.gs || (state.gs = {}); if (gs.speed !== undefined) return;
  const src = state.battlefield.find(c => !c.opp && /^Start your engines!/im.test(String(cardText(c) || '')));
  if (!src) return; gs.speed = 1; log(`${src.name}: start your engines! You have no speed, so your speed becomes 1 (rule 702.179a)`);
}
// 702.179d: an inherent triggered ability with no source: "Whenever one or more opponents lose life during your turn, if your speed is less than 4,
// your speed increases by 1. This ability triggers only once each turn." The app's game turns are yours; the practice opponent's turn happens between them.
function speedOnOppLoss() {
  const s = speedNow(); if (s === null || s < 1 || s >= 4 || state.phase !== 'play' || state.speedTrig === state.turn) return;
  state.speedTrig = state.turn;
  state.stack.push({ ability: true, trigger: true, special: 'speed', id: state.nextId++, name: 'Speed', sourceId: null, sourceName: 'Your speed', text: 'Whenever one or more opponents lose life during your turn, if your speed is less than 4, your speed increases by 1. This ability triggers only once each turn (rule 702.179d).' });
  state.priority = { active: true, passed: false };
  log(`Your opponent lost life during your turn: your speed trigger goes on the stack (speed ${s})`);
}
function speedResolve(done) {
  const gs = state.gs || (state.gs = {}), s = gs.speed || 0;
  if (s >= 4) log('Speed: your speed is already 4, so it does nothing (rule 603.4)');
  else { gs.speed = s + 1; log(`Your speed increases to ${gs.speed}${gs.speed === 4 ? ': max speed (rule 702.179e)' : ''}`); if (gs.speed === 4) toast('Max speed', 'Your speed is 4. "Max speed" abilities now work.'); }
  render(); if (done) done();
}
// 702.178a: "Max speed — [ability]" means "As long as you have max speed, this object has [ability]." Outside a game the text is left as printed.
const MAXSPEED_RE = /^Max speed\s*[—-]\s*(.+)$/i;
function speedText(c, txt) {
  if (!txt || !/^Max speed\s*[—-]/im.test(txt) || !state || state.phase !== 'play') return txt;
  const max = speedVal() >= 4 && !(c && c.opp);
  return String(txt).split('\n').map(l => { const m = MAXSPEED_RE.exec(l.trim()); return m ? (max ? m[1] : null) : l; }).filter(l => l !== null).join('\n');
}
