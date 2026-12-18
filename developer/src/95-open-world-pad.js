// ---- v0.99.171 your own controller buttons in the Open World (the owner: "Or even user assigned buttons in the options"). Each of the pad's ten
// buttons does one thing on the map; Menu → Controller buttons changes them (◂ ▸ on a row), and Reset puts back the Pokémon-style layout of
// v0.99.170. Some button always looks and talks, and some button always opens the menu, so you can't lock yourself out. Saved in settings.owPad
// (button number → action); in windows and battles the buttons keep their usual jobs. The Nintendo-style swap (Settings → Accessibility) still
// swaps A with B and X with Y underneath, so "A" here is always the button printed A.
const OW_PAD_BTNS = [[0, 'A'], [1, 'B'], [2, 'X'], [3, 'Y'], [4, 'L1'], [5, 'R1'], [6, 'L2'], [7, 'R2'], [9, 'Start'], [8, 'Select']];
const OW_PAD_ACTS = [['use', 'Look, talk, fish'], ['run', 'Run (hold)'], ['menu', 'The menu'], ['map', 'The map'], ['items', 'Items'], ['deck', 'Your deck'], ['journal', 'Journal'], ['ride', 'Ride'], ['none', 'Nothing']];
const OW_PAD_DEF = { 0: 'use', 1: 'run', 2: 'menu', 3: 'items', 4: 'journal', 5: 'ride', 6: 'deck', 7: 'run', 8: 'map', 9: 'menu' };
function owPadMap() { const m = Object.assign({}, OW_PAD_DEF, (settings && settings.owPad) || {}); const v = Object.values(m); return v.includes('use') && v.includes('menu') ? m : Object.assign({}, OW_PAD_DEF); }
const owPadName = i => (OW_PAD_BTNS.find(b => b[0] === +i) || [0, '?'])[1];
const owPadAct = a => (OW_PAD_ACTS.find(x => x[0] === a) || [a, a])[1];
// a press on the map (from padDo); the hold to run is read each step (owPadHeld, src/95-open-world-life.js)
function owPadDo(name) {
  const i = (OW_PAD_BTNS.find(b => b[1] === name) || [-1])[0]; if (i < 0) return;
  const a = owPadMap()[i];
  if (a === 'use') padSend('Enter');
  else if (a === 'menu') owMenu();
  else if (a === 'map') owMapDlg();
  else if (a === 'items') owItems();
  else if (a === 'deck') wildsDeckDlg(owDeckLock());
  else if (a === 'journal') owJournal();
  else if (a === 'ride') owRide();
}
function owPadHeld(act) {
  try { if (!padPads().length) return false; const s = padRead(), m = owPadMap(); return Object.keys(m).some(i => m[i] === act && s.b[+i]); } catch (e) { return false; }
}
// the controller tip's line for the map
function owPadTip() {
  const m = owPadMap(), by = a => OW_PAD_BTNS.filter(b => m[b[0]] === a).map(b => b[1]).join(' or ');
  const parts = OW_PAD_ACTS.filter(a => a[0] !== 'none' && by(a[0])).map(([a, t]) => `${a === 'run' ? 'hold ' : ''}${by(a)}: ${a === 'run' ? 'run' : t.replace(/^The /, 'the ').replace(/^Your /, 'your ').replace(/^Look, talk, fish$/, 'look, talk or fish')}`);
  return `D-pad or stick: walk · ${parts.join(' · ')}. In a battle, A as a hit lands: 1 more damage, or 1 less to you. In a window: the D-pad moves, A presses, B goes back. Menu → Controller buttons changes them.`;
}
// Menu → Controller buttons
function owPadDlg(msg) {
  const m = owPadMap(), ids = OW_PAD_ACTS.map(a => a[0]);
  const set = (i, d) => {
    const n = Object.assign({}, m), was = n[i]; n[i] = ids[(ids.indexOf(was) + d + ids.length) % ids.length];
    for (const must of ['use', 'menu']) if (!Object.values(n).includes(must)) { owPadDlg(`Some button has to ${must === 'use' ? 'look and talk' : 'open the menu'}: give it to another button first.`); return; }
    settings.owPad = n; saveSettings(); owPadDlg();
    const f = document.querySelector(`.ow-pad-row[data-b="${i}"] .ow-pad-${d < 0 ? 'prev' : 'next'}`); if (f) setTimeout(() => f.focus(), 40);
  };
  const rows = OW_PAD_BTNS.map(([i, name]) => h('div', { class: 'ow-gear-slot ow-pad-row', 'data-b': String(i) },
    h('b', { text: name }),
    h('div', { class: 'ow-gear-btns' },
      h('button', { class: 'town-btn ow-pad-prev', text: '◂', 'aria-label': `${name}: the action before`, onclick: () => set(i, -1) }),
      h('span', { class: 'ow-pad-act', text: owPadAct(m[i]) }),
      h('button', { class: 'town-btn ow-pad-next', text: '▸', 'aria-label': `${name}: the next action`, onclick: () => set(i, 1) }))));
  const changed = OW_PAD_BTNS.some(([i]) => m[i] !== OW_PAD_DEF[i]);
  wildsDialog('Controller buttons', [msg || 'What each button does while you walk the Open World. In windows and battles they keep their usual jobs.'],
    [{ text: 'Reset', disabled: !changed, close: false, title: 'Back to A look, B run, Start or X the menu, Select the map', fn: () => { delete settings.owPad; saveSettings(); owPadDlg('Back to the usual buttons.'); } }],
    h('div', { class: 'ow-gear ow-pad' }, ...rows));
}
