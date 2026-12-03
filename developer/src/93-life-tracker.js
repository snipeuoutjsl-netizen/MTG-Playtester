// ---- v0.99.122 Life tracker: a table tool for games played with real cards. It is separate from the goldfish game: it keeps its own saved state
// (localStorage 'mtgpt.lifeTracker') and opening it never touches a game in progress.
//  - Each player has a panel. The device lies flat on the table (the far row of panels faces the far seats) or stands upright (every panel faces
//    you), and "Arrange seats" turns any seat a quarter at a time or swaps two seats.
//  - Life: tap the right half for +1 and the left half for -1, or hold for 10 at a time; the change shows for a moment. The scroll wheel also works.
//  - Counters: poison (ten or more loses, rule 704.5c), commander damage from each opponent (21 or more from one commander loses, 903.10a; it is
//    damage, so it also costs that much life, 120.3a), commander tax (903.8), energy (107.14), experience, the monarch (726) and the initiative
//    (727), each held by one player at a time. A player at 0 or less life loses (704.5a). A player who has lost is greyed out, not removed.
//  - Tokens a player forgot to bring: picked from the app's token list and shown with the game's token pictures, with a count and counters.
//  - Dice and the coin are the app's (705, 706): the result comes from the browser's cryptographic random source before the animation starts.
// Every control is a button, so touch (phones and touch-screen laptops), mouse, pen and keyboard all work.
const LT_KEY = 'mtgpt.lifeTracker', LT_PREF = 'mtgpt.lifeTrackerSetup';
const LT_COLORS = ['#7F77DD', '#1D9E75', '#D85A30', '#D4537E', '#378ADD', '#BA7517'];
const LT_SVG = {
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  crown: '<path d="M3 19h18M4 19 3 8l5 4 4-7 4 7 5-4-1 11z"/>',
  init: '<path d="M6 21V10a6 6 0 0 1 12 0v11M3 21h18M12 21v-6"/>',
  poison: '<path d="M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z"/>',
  energy: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  dice: '<rect x="4" y="4" width="16" height="16" rx="3"/><circle cx="9" cy="9" r="1.2" fill="currentColor"/><circle cx="15" cy="15" r="1.2" fill="currentColor"/><circle cx="15" cy="9" r="1.2" fill="currentColor"/><circle cx="9" cy="15" r="1.2" fill="currentColor"/>',
  more: '<circle cx="5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="19" cy="12" r="1.6" fill="currentColor"/>',
  turn: '<path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z"/>'
};
const ltIcon = (k, cls) => { const s = h('span', { class: 'lt-ic ' + (cls || ''), 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${LT_SVG[k]}</svg>`; return s; };
let LT = null, ltUndo = [], ltArrange = false, ltSwapSel = -1, ltWake = null, ltPrevFocus = null, ltRO = null;
const ltBurst = {};
function ltLoad() { const g = lsGet(LT_KEY, null); return g && g.v === 1 && Array.isArray(g.players) && g.players.length >= 2 ? g : null; }
function ltSave() { if (LT) lsSet(LT_KEY, LT); }
function ltSnap() { if (!LT) return; ltUndo.push(JSON.stringify(LT)); if (ltUndo.length > 80) ltUndo.shift(); }
function ltLog(text) { if (!LT) return; LT.log.unshift({ t: Date.now(), text }); if (LT.log.length > 120) LT.log.length = 120; }
function ltStartLife(fmt) { return fmt === 'cmdr' ? 40 : 20; }
// A new game. Seats are the panel positions; LT.seats[k] is the player sitting there and LT.rots[k] the way that seat's panel faces.
function ltNewGame(o) {
  const n = Math.max(2, Math.min(4, +o.n || 2)), fmt = o.fmt === 'cmdr' ? 'cmdr' : '60', start = Math.max(1, Math.min(999, +o.start || ltStartLife(fmt))), layout = o.layout === 'upright' ? 'upright' : 'flat';
  const players = Array.from({ length: n }, (_, i) => ({ name: String((o.names || [])[i] || '').trim().slice(0, 24) || `Player ${i + 1}`, color: (o.colors || [])[i] || LT_COLORS[i], life: start, poison: 0, energy: 0, exp: 0, tax: 0, cmd: Array(n).fill(0), tokens: [] }));
  LT = { v: 1, fmt, start, n, layout, seats: players.map((_, i) => i), rots: ltDefaultRots(n, layout), monarch: -1, init: -1, day: '', log: [], players };
  ltUndo = []; ltLog(`New game: ${n} players, ${fmt === 'cmdr' ? 'Commander' : '60-card'}, ${start} life`); ltSave();
}
// Flat on the table: the far row faces the far seats (turned 180°). Upright: every panel faces you.
function ltDefaultRots(n, layout) { if (layout !== 'flat') return Array(n).fill(0); const top = n === 3 ? 1 : n === 4 ? 2 : 1; return Array.from({ length: n }, (_, k) => (k < top ? 180 : 0)); }
// Grid shape for the screen's shape: [columns, rows, the first cell spans the full width]
function ltGrid(n, layout, wide) {
  if (layout === 'flat') return n === 2 ? [1, 2, false] : n === 3 ? [2, 2, true] : [2, 2, false];
  if (n === 4) return [2, 2, false];
  return wide ? [n, 1, false] : [1, n, false];
}
// Why a player has lost (704.5a, 704.5c, 903.10a), or ''.
function ltOut(i) {
  const p = LT.players[i]; if (!p) return '';
  if (p.life <= 0) return `${p.life} life`;
  if (p.poison >= 10) return `${p.poison} poison counters`;
  if (LT.fmt === 'cmdr') { const j = p.cmd.findIndex(x => x >= 21); if (j >= 0) return `21 commander damage from ${LT.players[j].name}`; }
  return '';
}
// ---- screen wake lock: the device doesn't sleep while the tracker is open
async function ltWakeOn() { try { if (!ltWake && 'wakeLock' in navigator && document.visibilityState === 'visible') { ltWake = await navigator.wakeLock.request('screen'); ltWake.addEventListener('release', () => { ltWake = null; }); } } catch (e) { ltWake = null; } }
function ltWakeOff() { try { if (ltWake) ltWake.release(); } catch (e) { /* already released */ } ltWake = null; }
document.addEventListener('visibilitychange', () => { if (document.getElementById('ltRoot') && document.visibilityState === 'visible') ltWakeOn(); });
// ---- open and close
function openLifeTracker() {
  if (document.getElementById('ltRoot')) return;
  ltPrevFocus = document.activeElement;
  try { toggleUtilityMenu(false); } catch (e) { /* no top-bar menus */ }
  const root = h('div', { id: 'ltRoot', class: 'lt', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Life tracker' });
  document.body.append(root); document.body.classList.add('lt-on');
  if (window.ResizeObserver) { ltRO = new ResizeObserver(() => ltPlaceHub()); ltRO.observe(root); }   // iOS can settle on a new size after its resize event
  LT = LT || ltLoad(); ltArrange = false; ltSwapSel = -1;
  if (LT) ltDrawTable(); else ltDrawSetup();
  ltWakeOn();
}
function closeLifeTracker() {
  for (const k of Object.keys(ltBurst)) ltFlush(+k);
  ltSave(); ltWakeOff();
  if (ltRO) { ltRO.disconnect(); ltRO = null; }
  const r = document.getElementById('ltRoot'); if (r) r.remove(); document.body.classList.remove('lt-on');
  try { if (ltPrevFocus && ltPrevFocus.focus) ltPrevFocus.focus(); } catch (e) { /* the element is gone */ }
}
const ltRoot = () => document.getElementById('ltRoot');
// ---- setup: format, players, starting life, how the screen sits, names
function ltDrawSetup() {
  const root = ltRoot(); if (!root) return;
  const pref = Object.assign({ fmt: '60', n: 2, layout: (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820) ? 'flat' : 'upright', names: [] }, lsGet(LT_PREF, {}) || {});
  let fmt = pref.fmt, n = pref.n, layout = pref.layout, start = pref.start && pref.fmt === fmt ? pref.start : ltStartLife(fmt);
  const names = [0, 1, 2, 3].map(i => h('input', { type: 'text', maxlength: 24, value: pref.names[i] || '', placeholder: `Player ${i + 1}`, 'aria-label': `Name of player ${i + 1}` }));
  const body = h('div', { class: 'lt-setup-body' }), lifeOut = h('b', { class: 'lt-start' });
  const seg = (items, cur, pick) => h('div', { class: 'lt-seg', role: 'radiogroup' }, ...items.map(([v, lab, sub]) => h('button', { class: 'lt-segb' + (v === cur ? ' on' : ''), role: 'radio', 'aria-checked': v === cur ? 'true' : 'false', onclick: () => pick(v) }, h('span', { text: lab }), sub ? h('small', { text: sub }) : null)));
  const draw = () => {
    lifeOut.textContent = String(start);
    body.replaceChildren(
      h('div', { class: 'lt-q', text: 'Format' }), seg([['60', '60-card', '20 life'], ['cmdr', 'Commander', '40 life, commander damage']], fmt, v => { fmt = v; start = ltStartLife(v); draw(); }),
      h('div', { class: 'lt-q', text: 'Players' }), seg([[2, '2'], [3, '3'], [4, '4']], n, v => { n = v; draw(); }),
      h('div', { class: 'lt-q', text: 'Starting life' }), h('div', { class: 'lt-step' }, h('button', { text: '−5', 'aria-label': 'Starting life minus 5', onclick: () => { start = Math.max(1, start - 5); draw(); } }), h('button', { text: '−1', 'aria-label': 'Starting life minus 1', onclick: () => { start = Math.max(1, start - 1); draw(); } }), lifeOut, h('button', { text: '+1', 'aria-label': 'Starting life plus 1', onclick: () => { start = Math.min(999, start + 1); draw(); } }), h('button', { text: '+5', 'aria-label': 'Starting life plus 5', onclick: () => { start = Math.min(999, start + 5); draw(); } })),
      h('div', { class: 'lt-q', text: 'Screen' }), seg([['flat', 'Flat on the table', 'each side faces its players'], ['upright', 'Upright', 'laptop or a stand: all face you']], layout, v => { layout = v; draw(); }),
      h('div', { class: 'lt-q', text: 'Names (optional)' }), h('div', { class: 'lt-names' }, ...names.slice(0, n).map((inp, i) => h('label', { class: 'lt-namerow' }, h('i', { class: 'lt-dot', style: `background:${LT_COLORS[i]}` }), inp))));
  };
  const go = () => { const nm = names.map(x => x.value); lsSet(LT_PREF, { fmt, n, layout, start, names: nm }); ltNewGame({ fmt, n, layout, start, names: nm }); ltDrawTable(); };
  const card = h('div', { class: 'lt-setup' },
    h('div', { class: 'lt-setup-head' }, ltIcon('heart', 'big'), h('div', null, h('h2', { text: 'Life tracker' }), h('p', { text: 'For games with real cards: set your phone or laptop on the table.' })), h('button', { class: 'lt-x', 'aria-label': 'Close the life tracker', text: '×', onclick: closeLifeTracker })),
    body,
    h('div', { class: 'lt-setup-foot' }, LT ? h('button', { text: 'Back to the game', onclick: () => ltDrawTable() }) : null, h('button', { class: 'primary', text: 'Start', onclick: go })));
  root.replaceChildren(h('div', { class: 'lt-setup-wrap' }, card)); draw();
  setTimeout(() => { const b = card.querySelector('.primary'); if (b) b.focus(); }, 30);
}
// ---- the table
function ltDrawTable() {
  const root = ltRoot(); if (!root || !LT) return;
  const wide = innerWidth >= innerHeight, [cols, rows, span] = ltGrid(LT.n, LT.layout, wide);
  const grid = h('div', { class: 'lt-grid' + (ltArrange ? ' arranging' : ''), style: `grid-template-columns:repeat(${cols},minmax(0,1fr));grid-template-rows:repeat(${rows},minmax(0,1fr))` });
  LT.seats.forEach((pi, k) => { const cell = ltPanel(pi, k); if (span && k === 0) cell.style.gridColumn = '1 / -1'; grid.append(cell); });
  const hubPos = LT.layout === 'upright' && LT.n === 3 ? (wide ? 'left:33.333%' : 'top:33.333%') : '';   // three in a row: the button sits between the first two panels, not on the middle one's life
  const hub = h('button', { class: 'lt-hub' + (ltArrange ? ' done' : ''), style: hubPos, 'aria-label': ltArrange ? 'Done arranging seats' : 'Tools: dice, coin, who goes first, undo, seats', onclick: () => { if (ltArrange) { ltArrange = false; ltSwapSel = -1; ltDrawTable(); } else ltHubMenu(); } }, ltArrange ? h('span', { class: 'lt-hubtxt', text: 'Done' }) : ltIcon(LT.day === 'night' ? 'moon' : LT.day === 'day' ? 'sun' : 'dice'));
  root.replaceChildren(grid, hub); ltPlaceHub();
}
// Phone fix after v0.99.131: the tools button sits where the panels meet, in a round hole cut out of them, and whatever of a panel's would be under
// it (the … button, the name, the counters) moves out of the hole: across a 2×2 table it hid a player's … button. The button was
// also centred on the whole screen, safe areas included, so on a phone it sat low of where the panels meet.
function ltPlaceHub() {
  const root = ltRoot(), grid = root && root.querySelector('.lt-grid'), hub = root && root.querySelector('.lt-hub'); if (!grid || !hub || !LT) return;
  const cells = [...grid.querySelectorAll('.lt-cell')]; if (!cells.length) return;
  // Everything is measured in the table's own pixels, from its top left corner. The accessibility "Interface size" zooms the whole page
  // (src/74-accessibility.js), and the browser then gives on-screen sizes larger than the pixels left, top and the hole are set in: at 105 %
  // the button sat 5 % of the way further from the corner than where the panels meet, below and right of it, and the holes missed it.
  const rr = root.getBoundingClientRect(), z = rr.width / (parseFloat(getComputedStyle(root).width) || rr.width) || 1;
  const rs = cells.map(c => { const b = c.getBoundingClientRect(), left = (b.left - rr.left) / z - root.clientLeft, top = (b.top - rr.top) / z - root.clientTop;
    return { left, top, width: b.width / z, height: b.height / z, right: left + b.width / z, bottom: top + b.height / z }; });
  let x = (Math.min(...rs.map(r => r.left)) + Math.max(...rs.map(r => r.right))) / 2, y = (Math.min(...rs.map(r => r.top)) + Math.max(...rs.map(r => r.bottom))) / 2;
  if (LT.layout === 'upright' && LT.n === 3 && rs.length > 1) { if (rs[1].left >= rs[0].right - 1) x = (rs[0].right + rs[1].left) / 2; else y = (rs[0].bottom + rs[1].top) / 2; }   // between the first two panels
  hub.style.left = x + 'px'; hub.style.top = y + 'px';
  const R = ltArrange ? 0 : Math.max(hub.offsetWidth, hub.offsetHeight) / 2 + 6;   // the hole: the button and a gap round it as wide as the gap between panels
  cells.forEach((cell, k) => ltHole(cell, rs[k], x, y, R));
}
function ltHole(cell, cr, x, y, R) {
  const face = cell.querySelector('.lt-face'), more = face && face.querySelector('.lt-more'), head = face && face.querySelector('.lt-head'), foot = face && face.querySelector('.lt-foot');
  for (const e of [more, head, foot]) if (e) { e.style.transform = ''; e.style.left = ''; e.style.right = ''; }
  const cx = x - cr.left, cy = y - cr.top, hit = R > 0 && cx > -R && cx < cr.width + R && cy > -R && cy < cr.height + R;
  cell.classList.toggle('holed', hit); if (!hit) return;
  cell.style.setProperty('--hx', cx.toFixed(1) + 'px'); cell.style.setProperty('--hy', cy.toFixed(1) + 'px'); cell.style.setProperty('--hr', R.toFixed(1) + 'px');
  if (!face) return;
  // the hole's centre on the panel's face, which is turned (data-rot) inside the cell
  const a = (+cell.dataset.rot || 0) * Math.PI / 180, fw = face.offsetWidth, fh = face.offsetHeight, dx = cx - cr.width / 2, dy = cy - cr.height / 2;
  const hx = fw / 2 + dx * Math.cos(a) + dy * Math.sin(a), hy = fh / 2 - dx * Math.sin(a) + dy * Math.cos(a), Rc = R + 4;
  const reach = (t, b) => { const d = hy < t ? t - hy : hy > b ? hy - b : 0; return d >= Rc ? -1 : Math.sqrt(Rc * Rc - d * d); };   // the hole's half-width across a band of the face
  if (more) { const l = more.offsetLeft, t = more.offsetTop, w = more.offsetWidth, ht = more.offsetHeight, ex = hx < l ? l - hx : hx > l + w ? hx - l - w : 0;
    if (ex < Rc && reach(t, t + ht) >= 0) { const k = Math.sqrt(Rc * Rc - ex * ex); more.style.transform = `translateY(${Math.round(hy <= t + ht / 2 ? hy + k - t : hy - k - t - ht)}px)`; } }
  for (const band of [head, foot]) if (band) for (let pass = 0; pass < 2; pass++) {   // twice: counters that wrap make the band taller
    const t = band.offsetTop, b = t + band.offsetHeight, k = reach(t, b); if (k < 0) break;
    const kids = [...band.children].filter(e => e.offsetWidth); if (!kids.length) break;
    const l0 = band.offsetLeft + Math.min(...kids.map(e => e.offsetLeft)), r0 = band.offsetLeft + Math.max(...kids.map(e => e.offsetLeft + e.offsetWidth));
    if (hx + k <= l0 || hx - k >= r0) break;
    if (hx < fw / 4) band.style.left = Math.round(hx + k + 4) + 'px';             // a hole at a corner: the row starts past it, or ends before it
    else if (hx > fw * 3 / 4) band.style.right = Math.round(fw - hx + k + 4) + 'px';
    else { const ex = hx < l0 ? l0 - hx : hx > r0 ? hx - r0 : 0, ky = Math.sqrt(Math.max(0, Rc * Rc - ex * ex));   // in the middle of an edge: the row moves off that edge
      band.style.transform = `translateY(${Math.round(hy <= (t + b) / 2 ? hy + ky - t : hy - ky - b)}px)`; break; }
  }
}
function ltRefresh() { if (ltRoot() && LT) ltDrawTable(); }
window.addEventListener('resize', () => { if (ltRoot() && LT && ltRoot().querySelector('.lt-grid')) { if (ltRoot().querySelector('.lt-sheet')) ltPlaceHub(); else ltDrawTable(); } });
function ltPanel(i, k) {
  const p = LT.players[i], rot = LT.rots[k] || 0, out = ltOut(i);
  const cell = h('div', { class: 'lt-cell' + (out ? ' out' : '') + (ltSwapSel === k ? ' sel' : ''), 'data-rot': String(rot), 'data-p': String(i), 'data-k': String(k), style: `--pc:${p.color}` });
  const face = h('div', { class: 'lt-face', role: 'group', 'aria-label': `${p.name}: ${p.life} life` });
  const half = (dir) => { const b = h('button', { class: 'lt-half ' + (dir > 0 ? 'lt-plus' : 'lt-minus'), 'aria-label': `${p.name}: ${dir > 0 ? 'gain' : 'lose'} 1 life (hold for 10)` }, h('span', { text: dir > 0 ? '+' : '−' })); ltPress(b, i, dir); return b; };
  const marks = h('span', { class: 'lt-marks' }, LT.monarch === i ? ltIcon('crown', 'gold') : null, LT.init === i ? ltIcon('init', 'gold') : null);
  const chips = h('div', { class: 'lt-chips' });
  const chip = (cls, kids, title) => h('button', { class: 'lt-chip ' + cls, title, 'aria-label': title, onclick: () => ltEditPlayer(i) }, ...kids);
  if (p.poison) chips.append(chip('poison', [ltIcon('poison'), h('b', { text: String(p.poison) })], `${p.name}: ${p.poison} poison`));
  if (LT.fmt === 'cmdr') LT.players.forEach((q, j) => { if (j !== i && (p.cmd[j] || LT.n <= 4)) chips.append(chip('cmd' + (p.cmd[j] ? '' : ' zero'), [h('i', { class: 'lt-dot', style: `background:${q.color}` }), h('b', { text: String(p.cmd[j] || 0) })], `${p.name}: ${p.cmd[j] || 0} commander damage from ${q.name}`)); });
  if (LT.fmt === 'cmdr' && p.tax) chips.append(chip('tax', [h('span', { text: 'Tax' }), h('b', { text: '{' + 2 * p.tax + '}' })], `${p.name}: commander cast ${p.tax} time${p.tax === 1 ? '' : 's'} from the command zone, tax {${2 * p.tax}}`));
  if (p.energy) chips.append(chip('energy', [ltIcon('energy'), h('b', { text: String(p.energy) })], `${p.name}: ${p.energy} energy`));
  if (p.exp) chips.append(chip('exp', [h('span', { text: 'XP' }), h('b', { text: String(p.exp) })], `${p.name}: ${p.exp} experience`));
  const toks = p.tokens.length ? h('div', { class: 'lt-toks' }, ...p.tokens.map((t, ti) => ltTokThumb(i, ti))) : null;
  face.append(half(-1), half(1),
    h('div', { class: 'lt-head' }, h('i', { class: 'lt-dot' }), h('span', { class: 'lt-name', text: p.name }), marks),
    h('div', { class: 'lt-life' }, h('span', { class: 'lt-num', text: String(p.life) }), h('span', { class: 'lt-delta' })),
    h('div', { class: 'lt-foot' }, chips, toks),
    h('button', { class: 'lt-more', 'aria-label': `${p.name}: counters, tokens and name`, onclick: () => ltEditPlayer(i) }, ltIcon('more')),
    out ? h('div', { class: 'lt-outb', text: 'Out: ' + out }) : null);
  face.addEventListener('wheel', e => { if (ltArrange) return; e.preventDefault(); const now = Date.now(); if (now - (face._w || 0) < 60) return; face._w = now; ltChange(i, e.deltaY < 0 ? 1 : -1); }, { passive: false });
  if (ltArrange) face.append(h('div', { class: 'lt-arr' },
    h('button', { class: 'lt-arrb', 'aria-label': `Turn ${p.name}'s panel a quarter`, onclick: e => { e.stopPropagation(); LT.rots[k] = ((LT.rots[k] || 0) + 90) % 360; ltSave(); ltDrawTable(); } }, ltIcon('turn'), h('span', { text: 'Turn' })),
    h('button', { class: 'lt-arrb' + (ltSwapSel === k ? ' on' : ''), 'aria-label': ltSwapSel === k ? 'Cancel the swap' : ltSwapSel >= 0 ? `Swap with ${p.name}` : `Move ${p.name} to another seat`, onclick: e => { e.stopPropagation(); ltSwapTap(k); } }, h('span', { text: ltSwapSel === k ? 'Cancel' : ltSwapSel >= 0 ? 'Swap here' : 'Move' }))));
  cell.append(face);
  return cell;
}
function ltSwapTap(k) {
  if (ltSwapSel < 0) { ltSwapSel = k; ltDrawTable(); return; }
  if (ltSwapSel !== k) { const a = LT.seats[ltSwapSel]; LT.seats[ltSwapSel] = LT.seats[k]; LT.seats[k] = a; ltLog(`${LT.players[LT.seats[k]].name} and ${LT.players[LT.seats[ltSwapSel]].name} swapped seats`); ltSave(); }
  ltSwapSel = -1; ltDrawTable();
}
// Tap = 1, hold = 10 at a time. Pointer events cover touch, mouse and pen; a keyboard press is a click with no pointer.
function ltPress(el, i, dir) {
  let t = null, rep = null, held = false, down = false;
  const stop = () => { clearTimeout(t); clearInterval(rep); t = rep = null; down = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', e => { if (e.button > 0 || ltArrange) return; e.preventDefault(); try { el.setPointerCapture(e.pointerId); } catch (x) { /* not capturable */ } held = false; down = true; el.classList.add('down');
    t = setTimeout(() => { held = true; ltChange(i, dir * 10); rep = setInterval(() => ltChange(i, dir * 10), 600); }, 500); });
  el.addEventListener('pointerup', () => { if (!down) return; const was = held; stop(); if (!was) ltChange(i, dir); });
  el.addEventListener('pointercancel', stop);
  el.addEventListener('click', e => { if (e.detail === 0 && !ltArrange) ltChange(i, dir); });
  el.addEventListener('contextmenu', e => e.preventDefault());
}
// A life change. Changes close together are one step: one undo, one history line, and the running total shown next to the life.
function ltChange(i, d) {
  const p = LT && LT.players[i]; if (!p || !d) return;
  if (!ltBurst[i]) { ltSnap(); ltBurst[i] = { from: p.life, sum: 0, t: null }; }
  const b = ltBurst[i]; p.life += d; b.sum += d; clearTimeout(b.t); b.t = setTimeout(() => ltFlush(i), 1600);
  ltSave(); ltUpdate(i);
}
function ltFlush(i) { const b = ltBurst[i]; if (!b) return; clearTimeout(b.t); delete ltBurst[i]; const p = LT && LT.players[i]; if (p && b.sum) ltLog(`${p.name}: ${b.from} → ${p.life} life`); ltSave(); ltUpdate(i); }
function ltUpdate(i) {
  const root = ltRoot(); if (!root) return; const cell = root.querySelector(`.lt-cell[data-p="${i}"]`); if (!cell) return;
  const p = LT.players[i], b = ltBurst[i], out = ltOut(i);
  const num = cell.querySelector('.lt-num'), was0 = num.textContent; num.textContent = String(p.life);
  if (was0 !== num.textContent && num.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) num.animate([{ transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 170, easing: 'ease-out' });   // a small pop as the life changes
  const dl = cell.querySelector('.lt-delta'); dl.textContent = b && b.sum ? (b.sum > 0 ? '+' + b.sum : '−' + -b.sum) : ''; dl.classList.toggle('neg', !!(b && b.sum < 0));
  cell.querySelector('.lt-face').setAttribute('aria-label', `${p.name}: ${p.life} life`);
  const was = cell.classList.contains('out'); cell.classList.toggle('out', !!out);
  let ob = cell.querySelector('.lt-outb'); if (out) { if (!ob) { ob = h('div', { class: 'lt-outb' }); cell.querySelector('.lt-face').append(ob); } ob.textContent = 'Out: ' + out; } else if (ob) ob.remove();
  if (!!out !== was && out) ltLog(`${p.name} is out: ${out}`);
}
// ---- sheets: a window inside the tracker, turned to face the player it is for
function ltSheet(rot, title, build) {
  const root = ltRoot(); if (!root) return null;
  const close = () => { sh.remove(); };
  const card = h('div', { class: 'lt-card', role: 'dialog', 'aria-label': title });
  const sh = h('div', { class: 'lt-sheet', 'data-rot': String(rot || 0), onclick: e => { if (e.target === sh) close(); } }, card);
  card.append(h('div', { class: 'lt-card-head' }, h('b', { text: title }), h('button', { class: 'lt-x', 'aria-label': 'Close', text: '×', onclick: close })));
  const body = h('div', { class: 'lt-card-body' }); card.append(body); build(body, close);
  root.append(sh); setTimeout(() => { const f = card.querySelector('.lt-card-body button, .lt-card-body input'); if (f) f.focus(); }, 30);
  return { el: sh, body, close };
}
const ltSeatRot = i => LT.rots[LT.seats.indexOf(i)] || 0;
function ltStepRow(label, val, on, opts) {
  const o = opts || {};
  return h('div', { class: 'lt-row' }, h('span', { class: 'lt-row-l' }, ...(Array.isArray(label) ? label : [label])),
    h('div', { class: 'lt-step' }, ...(o.big ? [h('button', { text: '−' + o.big, 'aria-label': `${o.name || ''} minus ${o.big}`, onclick: () => on(-o.big) })] : []),
      h('button', { text: '−', 'aria-label': `${o.name || ''} minus 1`, onclick: () => on(-1) }), h('b', { class: 'lt-val', text: String(val) }), h('button', { text: '+', 'aria-label': `${o.name || ''} plus 1`, onclick: () => on(1) }),
      ...(o.big ? [h('button', { text: '+' + o.big, 'aria-label': `${o.name || ''} plus ${o.big}`, onclick: () => on(o.big) })] : [])));
}
// A player's counters, tokens, name and colour
function ltEditPlayer(i) {
  if (ltArrange) return; ltFlush(i);
  const p = LT.players[i];
  const s = ltSheet(ltSeatRot(i), p.name, (body) => {
    const redraw = () => { ltSave(); body.replaceChildren(...rowsFor()); ltRefreshBehind(); };
    const set = (fn) => { ltSnap(); fn(); redraw(); };
    const rowsFor = () => {
      const out = [];
      const nm = h('input', { type: 'text', maxlength: 24, value: p.name, 'aria-label': 'Name' }); nm.addEventListener('change', () => set(() => { p.name = nm.value.trim().slice(0, 24) || p.name; s.el.querySelector('.lt-card-head b').textContent = p.name; }));
      out.push(h('div', { class: 'lt-row' }, h('span', { class: 'lt-row-l', text: 'Name' }), nm));
      out.push(h('div', { class: 'lt-row' }, h('span', { class: 'lt-row-l', text: 'Colour' }), h('div', { class: 'lt-swatches' }, ...LT_COLORS.map(c => h('button', { class: 'lt-sw' + (c === p.color ? ' on' : ''), style: `background:${c}`, 'aria-label': 'Colour ' + c, onclick: () => set(() => { p.color = c; }) })))));
      out.push(ltStepRow('Life', p.life, d => set(() => { ltLog(`${p.name}: ${p.life} → ${p.life + d} life`); p.life += d; }), { big: 5, name: 'Life' }));
      out.push(ltStepRow([ltIcon('poison'), h('span', { text: ' Poison' })], p.poison, d => set(() => { p.poison = Math.max(0, p.poison + d); }), { name: 'Poison' }));
      if (LT.fmt === 'cmdr') {
        out.push(h('div', { class: 'lt-sub', text: 'Commander damage taken (it also costs that much life; 21 from one commander loses)' }));
        LT.players.forEach((q, j) => { if (j === i) return; out.push(ltStepRow([h('i', { class: 'lt-dot', style: `background:${q.color}` }), h('span', { text: ' from ' + q.name })], p.cmd[j] || 0, d => set(() => { const v = Math.max(0, (p.cmd[j] || 0) + d), dd = v - (p.cmd[j] || 0); if (!dd) return; p.cmd[j] = v; p.life -= dd; ltLog(`${p.name}: ${dd > 0 ? dd + ' commander damage from ' + q.name : 'commander damage from ' + q.name + ' corrected by ' + dd} (${p.life} life)`); }), { name: 'Commander damage from ' + q.name })); });
        out.push(ltStepRow([h('span', { text: `Commander tax {${2 * p.tax}}` })], p.tax, d => set(() => { p.tax = Math.max(0, p.tax + d); }), { name: 'Times the commander was cast' }));
      }
      out.push(ltStepRow([ltIcon('energy'), h('span', { text: ' Energy' })], p.energy, d => set(() => { p.energy = Math.max(0, p.energy + d); }), { name: 'Energy' }));
      out.push(ltStepRow('Experience', p.exp, d => set(() => { p.exp = Math.max(0, p.exp + d); }), { name: 'Experience' }));
      const tog = (key, label, icon) => h('button', { class: 'lt-tog' + (LT[key] === i ? ' on' : ''), 'aria-pressed': LT[key] === i ? 'true' : 'false', onclick: () => set(() => { LT[key] = LT[key] === i ? -1 : i; ltLog(LT[key] === i ? `${p.name} ${key === 'monarch' ? 'became the monarch' : 'took the initiative'}` : `${p.name} is no longer ${key === 'monarch' ? 'the monarch' : 'holding the initiative'}`); }) }, ltIcon(icon), h('span', { text: label }));
      out.push(h('div', { class: 'lt-row lt-togs' }, tog('monarch', 'Monarch', 'crown'), tog('init', 'Initiative', 'init')));
      out.push(h('div', { class: 'lt-sub', text: 'Tokens' }));
      out.push(h('div', { class: 'lt-toklist' }, ...p.tokens.map((t, ti) => ltTokThumb(i, ti, () => { s.close(); })), h('button', { class: 'lt-addtok', onclick: () => { s.close(); ltPickToken(i); } }, h('span', { text: '+ Add a token' }))));
      return out;
    };
    body.append(...rowsFor());
  });
}
function ltRefreshBehind() { const root = ltRoot(); if (!root) return; const sheets = [...root.querySelectorAll('.lt-sheet')]; const grid = root.querySelector('.lt-grid'), hub = root.querySelector('.lt-hub'); if (grid) grid.remove(); if (hub) hub.remove(); ltDrawTableKeep(sheets); }
function ltDrawTableKeep(sheets) { ltDrawTable(); const root = ltRoot(); for (const s of sheets) root.append(s); }
// ---- tokens: the game's token list and pictures
function ltTokDef(t) { return { name: t.name, pt: t.pt || '', col: t.col || [], types: t.types || [], subs: t.subs || [], type: t.type || '' }; }
function ltTokPT(t) { if (!t.pt) return ''; const [a, b] = String(t.pt).split('/'), pa = parseInt(a, 10), pb = parseInt(b, 10); if (isNaN(pa) || isNaN(pb)) return t.pt; const d = (t.plus || 0) - (t.minus || 0); return `${pa + d}/${pb + d}`; }
function ltTokThumb(i, ti, before) {
  const t = LT.players[i].tokens[ti], art = (() => { try { return tokenArtFor({ name: t.name, tk: ltTokDef(t) }); } catch (e) { return null; } })();
  const badge = [t.n > 1 ? '×' + t.n : '', (t.plus || 0) - (t.minus || 0) ? (((t.plus || 0) - (t.minus || 0)) > 0 ? '+' : '') + ((t.plus || 0) - (t.minus || 0)) : ''].filter(Boolean).join(' ');
  return h('button', { class: 'lt-tok' + (art ? '' : ' noart') + (t.tapped ? ' tapped' : ''), style: art ? `background-image:url("${art.front}")` : '', title: `${t.name}${t.pt ? ' ' + ltTokPT(t) : ''}`, 'aria-label': `${t.name} token${t.n > 1 ? ', ' + t.n : ''}`, onclick: e => { e.stopPropagation(); if (before) before(); ltTokenView(i, ti); } },
    art ? null : h('span', { class: 'lt-tok-nm', text: t.name }), badge ? h('i', { class: 'lt-tok-b', text: badge }) : null);
}
function ltPickToken(i) {
  let all = []; try { all = tokenGlossaryEntries(); } catch (e) { all = []; }
  ltSheet(ltSeatRot(i), `${LT.players[i].name}: add a token`, (body, close) => {
    const q = h('input', { type: 'search', placeholder: 'Search tokens: Treasure, Soldier, 1/1 Spirit…', 'aria-label': 'Search tokens' });
    const grid = h('div', { class: 'lt-tokgrid' }); let shown = 48;
    const draw = () => {
      const f = all.filter(d => !q.value.trim() || (d.name + ' ' + (d.type || '') + ' ' + (d.pt || '') + ' ' + (d.tx || '')).toLowerCase().includes(q.value.trim().toLowerCase())), vis = f.slice(0, shown);
      try { loadTokenImgs(vis.map(d => d.name)).then(nn => { if (nn) draw(); }).catch(() => {}); } catch (e) { /* no stored pictures */ }
      grid.replaceChildren(...vis.map(d => { const art = (() => { try { return tokenArtFor({ name: d.name, tk: d }); } catch (e) { return null; } })();
        return h('button', { class: 'lt-tokpick', onclick: () => { ltSnap(); const p = LT.players[i], ex = p.tokens.find(t => tokKey(t.name) === tokKey(d.name) && (t.pt || '') === (d.pt || '') && !t.plus && !t.minus && !t.tapped); if (ex) ex.n++; else p.tokens.push(Object.assign(ltTokDef(d), { n: 1, plus: 0, minus: 0, tapped: 0 })); ltLog(`${p.name}: made a ${d.name} token`); ltSave(); close(); ltDrawTable(); } },
          h('span', { class: 'lt-tokart' + (art ? '' : ' noart'), style: art ? `background-image:url("${art.front}")` : '' }, art ? null : h('span', { text: d.name })), h('span', { class: 'lt-tokcap', text: d.name + (d.pt ? ' ' + d.pt : '') })); }),
        ...(f.length > shown ? [h('button', { class: 'lt-more-toks', text: `Show more (${f.length - shown})`, onclick: () => { shown += 48; draw(); } })] : []));
    };
    q.addEventListener('input', () => { shown = 48; draw(); });
    body.append(q, grid); draw();
  });
}
function ltTokenView(i, ti) {
  const p = LT.players[i], t = p.tokens[ti]; if (!t) return;
  ltSheet(ltSeatRot(i), t.name, (body, close) => {
    const draw = () => {
      const art = (() => { try { return tokenArtFor({ name: t.name, tk: ltTokDef(t) }); } catch (e) { return null; } })();
      const set = fn => { ltSnap(); fn(); ltSave(); draw(); ltRefreshBehind(); };
      body.replaceChildren(
        h('div', { class: 'lt-tokbig' + (art ? '' : ' noart') + (t.tapped ? ' tapped' : ''), style: art ? `background-image:url("${art.front}")` : '' }, art ? null : h('span', { text: t.name }), t.pt ? h('b', { class: 'lt-tokpt', text: ltTokPT(t) }) : null),
        ltStepRow('How many', t.n, d => set(() => { t.n = Math.max(1, t.n + d); t.tapped = Math.min(t.tapped || 0, t.n); }), { name: 'How many' }),
        ltStepRow('+1/+1 counters', t.plus || 0, d => set(() => { t.plus = Math.max(0, (t.plus || 0) + d); }), { name: '+1/+1 counters' }),
        ltStepRow('−1/−1 counters', t.minus || 0, d => set(() => { t.minus = Math.max(0, (t.minus || 0) + d); }), { name: '-1/-1 counters' }),
        ltStepRow('Tapped', t.tapped || 0, d => set(() => { t.tapped = Math.max(0, Math.min(t.n, (t.tapped || 0) + d)); }), { name: 'Tapped' }),
        h('div', { class: 'lt-row' }, h('button', { class: 'danger', text: 'Remove this token', onclick: () => { ltSnap(); p.tokens.splice(ti, 1); ltLog(`${p.name}: removed ${t.name}`); ltSave(); close(); ltDrawTable(); } }),
          art && art.generic && typeof downloadTokenArt === 'function' ? h('button', { text: 'Get the official picture', title: 'Downloads it from Scryfall (needs the internet)', onclick: () => { try { downloadTokenArt([ltTokDef(t)], st => { if (st === 'done') draw(); }); setTimeout(draw, 2500); } catch (e) { /* offline */ } } }) : null));
    };
    draw();
  });
}
// ---- the center menu
function ltHubMenu() {
  ltSheet(0, 'Table tools', (body, close) => {
    const big = (icon, text, fn, cls) => h('button', { class: 'lt-tool ' + (cls || '') }, icon ? ltIcon(icon) : null, h('span', { text }));
    const b = (icon, text, fn, cls) => { const x = big(icon, text, fn, cls); x.addEventListener('click', fn); return x; };
    const n = h('select', { 'aria-label': 'How many dice' }, ...[1, 2, 3, 4, 5, 6].map(v => h('option', { value: v, text: v + (v === 1 ? ' die' : ' dice') })));
    const roll = s => { close(); rollDiceUI(s, +n.value, (r, tot) => { ltLog(`Rolled ${+n.value > 1 ? n.value : 'a '}d${s}: ${+n.value > 1 ? r.join(' + ') + ' = ' + tot : tot}`); ltSave(); }, true); };
    body.append(
      h('div', { class: 'lt-tools' },
        b('dice', 'Who goes first', () => { close(); ltFirstPlayer(); }, 'wide'),
        b(null, 'Flip a coin', () => { close(); flipCoinUI(heads => { ltLog(`Coin flip: ${heads ? 'heads' : 'tails'}`); ltSave(); }, true); }),
        b(null, 'Roll a d6', () => roll(6)), b(null, 'Roll a d20', () => roll(20))),
      h('div', { class: 'lt-row lt-dicerow' }, n, ...[4, 8, 10, 12, 100].map(s => h('button', { text: 'd' + s, onclick: () => roll(s) }))),
      h('div', { class: 'lt-tools' },
        b(null, ltUndo.length ? 'Undo' : 'Undo (nothing yet)', () => { ltUndoLast(); close(); }),
        b(LT.day === 'night' ? 'moon' : 'sun', LT.day === 'day' ? 'Day: make it night' : LT.day === 'night' ? 'Night: make it day' : 'Start day and night', () => { ltSnap(); LT.day = LT.day === 'day' ? 'night' : 'day'; ltLog(`It became ${LT.day}`); ltSave(); close(); ltDrawTable(); }),
        b('turn', 'Arrange seats', () => { close(); ltArrange = true; ltSwapSel = -1; ltDrawTable(); }),
        b(null, 'History', () => { close(); ltHistory(); }),
        b(null, 'Reset life', () => { close(); ltSnap(); for (const p of LT.players) { p.life = LT.start; p.poison = p.energy = p.exp = p.tax = 0; p.cmd = Array(LT.n).fill(0); p.tokens = []; } LT.monarch = LT.init = -1; LT.day = ''; ltLog(`Game reset: everyone at ${LT.start} life`); ltSave(); ltDrawTable(); }),
        b(null, 'New game', () => { close(); ltDrawSetup(); }),
        b(null, 'Exit the life tracker', () => { close(); closeLifeTracker(); }, 'wide')));
  });
}
function ltUndoLast() {
  for (const k of Object.keys(ltBurst)) { clearTimeout(ltBurst[k].t); delete ltBurst[k]; }
  const s = ltUndo.pop(); if (!s) return; try { LT = JSON.parse(s); } catch (e) { return; } ltSave(); ltDrawTable();
}
function ltHistory() {
  ltSheet(0, 'History', body => {
    const fmt = t => { const d = new Date(t); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); };
    body.append(...(LT.log.length ? LT.log.map(e => h('div', { class: 'lt-hist' }, h('span', { class: 'lt-hist-t', text: fmt(e.t) }), h('span', { text: e.text }))) : [h('p', { text: 'Nothing has happened yet.' })]));
  });
}
// Who goes first (103.1): the result is picked first, then the panels light up in turn and stop on it.
function ltFirstPlayer() {
  const root = ltRoot(); if (!root || !LT) return;
  const win = rngInt(LT.n) - 1, cells = LT.seats.map(pi => root.querySelector(`.lt-cell[data-p="${pi}"]`)), k0 = LT.seats.indexOf(win);
  const quick = typeof animOn === 'function' && !animOn('dice'), steps = quick ? 0 : 2 * LT.n + ((k0 - 2 * LT.n) % LT.n + LT.n) % LT.n;   // two rounds, then on to the winner: at most about 1.5 s
  let s = 0;
  const done = () => { cells.forEach(c => c && c.classList.remove('lt-pick')); const c = cells[k0]; if (c) c.classList.add('lt-pick', 'lt-won');
    const ban = h('div', { class: 'lt-banner', 'data-rot': String(LT.rots[k0] || 0) }, h('span', { text: `${LT.players[win].name} goes first` })); root.append(ban);
    ltLog(`${LT.players[win].name} goes first`); ltSave(); setTimeout(() => { ban.remove(); if (c) c.classList.remove('lt-pick', 'lt-won'); }, 2600); };
  const tick = () => { cells.forEach(c => c && c.classList.remove('lt-pick')); const c = cells[s % LT.n]; if (c) c.classList.add('lt-pick'); if (s >= steps) { done(); return; } s++; setTimeout(tick, 60 + 12 * s); };
  if (!steps) done(); else tick();
}
// While the tracker is open no key reaches the game's shortcuts (D draws, U untaps ...). Stopping the event here keeps its default action, so
// typing a name and pressing a button with Enter or Space still work. Escape closes the top window, then leaves "Arrange seats".
document.addEventListener('keydown', e => {
  const root = ltRoot(); if (!root) return;
  e.stopPropagation();
  if (e.key !== 'Escape') return;
  const sh = [...root.querySelectorAll('.lt-sheet')].pop(); if (sh) { sh.remove(); e.preventDefault(); return; }
  if (ltArrange) { ltArrange = false; ltSwapSel = -1; ltDrawTable(); e.preventDefault(); }
}, true);
{ const b = document.getElementById('btnLife'); if (b) b.addEventListener('click', () => openLifeTracker()); }
