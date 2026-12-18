// ---- v0.99.151 game controllers (the Gamepad API) for the whole app: a handheld's built-in controls (a Retroid, an Ayn, a Steam Deck in its
// browser), or an Xbox, PlayStation or other pad. Nothing to set up: press a button and it works. It takes over from the side game's own
// controller loop (v0.99.138, src/95-wilds-controls.js, which keeps the keyboard).
//  - The D-pad or the left stick moves a yellow highlight to the nearest thing you can press in that direction: buttons, cards, the piles, list
//    rows, a battle's commands and creatures. Only what is on top can be reached (padReach): an element counts when one of its own points is the
//    topmost thing on screen, so a window, a menu or an overlapping card hides what is under it. Something scrolled out of view in a list that
//    is on top counts too, and is scrolled into view when the highlight gets there.
//  - A presses it; on a card, two presses in a row are a double tap (cast it from your hand, tap it on the battlefield). B is Escape: it closes
//    the top window or menu, cancels a choice, goes back (in a battle: from a list to the commands, then asks whether to run).
//  - On the table: X opens the highlighted card's menu (a right click), Y draws, Start goes to the next phase, Select opens the gear menu,
//    L1 undoes and R1 untaps everything (the keyboard's D, Space, Ctrl+Z and U).
//  - In a battle (the Wilds, the Open World): X ends your turn (or finishes blocking), Y drinks a Potion (Open World).
//  - Walking (Alexandria Town, the Open World): the D-pad and the stick walk, A looks at or uses what is in front of you, B leaves. In town
//    Start opens Places. On the Open World map X opens Items, Y your deck, Select the map and Start the Bestiary.
//  - The right stick scrolls. A slider (Interface size) moves with left and right while it is highlighted.
//  - Settings → Accessibility → "Nintendo-style buttons" swaps A with B and X with Y, for pads whose confirm button is on the right.
//  - When the app moves the focus itself (a battle drawn again, a window that opens on its main button), the highlight goes with it.
// Chrome on Android hands a controller's buttons to the page only while the page is reading gamepads; until then B can act as the phone's Back
// button and leave the app. So the page asks for gamepads as soon as it loads and listens for one from the start.
const PAD = { under: null, on: false, raf: 0, prev: [], dir: null, dirT: 0, walkDir: null, walker: null, walked: false, cur: null, key: null, rect: null, lastA: { id: null, t: 0 }, fixT: 0, miss: 0, find: false, seen: false, setting: false };
const PAD_DEAD = 0.5, PAD_FIRST = 380, PAD_REPEAT = 110;
const PAD_SEL = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [tabindex]:not([tabindex="-1"]), [role=button], .card[data-id], .stack[data-open], .frow, .sk-head';
const PAD_TEXT = 'textarea, input:not([type]), input[type=text], input[type=search], input[type=number], input[type=email], input[type=url], input[type=password], input[type=tel]';
function padPads() { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(p => p && p.connected !== false); } catch (e) { return []; } }
// the buttons held on every pad together (standard mapping: 0 A, 1 B, 2 X, 3 Y, 4 L1, 5 R1, 8 Select, 9 Start, 12-15 the D-pad), and the sticks
function padRead() {
  const s = { b: [], ax: [0, 0, 0, 0] };
  for (const p of padPads()) {
    p.buttons.forEach((b, i) => { if (b && (b.pressed || b.value > 0.5)) s.b[i] = true; });
    p.axes.forEach((v, i) => { if (Math.abs(v) > Math.abs(s.ax[i] || 0)) s.ax[i] = v; });
    if (p.mapping !== 'standard' && p.axes.length >= 8) { const x = p.axes[6], y = p.axes[7]; if (y < -0.5) s.b[12] = true; if (y > 0.5) s.b[13] = true; if (x < -0.5) s.b[14] = true; if (x > 0.5) s.b[15] = true; }   // some pads put the D-pad on axes 6 and 7
  }
  if (padSwapped()) { [s.b[0], s.b[1]] = [s.b[1], s.b[0]]; [s.b[2], s.b[3]] = [s.b[3], s.b[2]]; }
  return s;
}
function padSwapped() { try { return !!a11y().padSwap; } catch (e) { return false; } }
function padDirOf(s) {
  if (s.b[12]) return 'up'; if (s.b[13]) return 'down'; if (s.b[14]) return 'left'; if (s.b[15]) return 'right';
  const x = s.ax[0] || 0, y = s.ax[1] || 0; if (Math.max(Math.abs(x), Math.abs(y)) < PAD_DEAD) return null;
  return Math.abs(x) > Math.abs(y) ? (x < 0 ? 'left' : 'right') : (y < 0 ? 'up' : 'down');
}
// v0.99.166 walking: the D-pad's two arrows together, or the stick in one of eight directions, walk diagonally
function padDir8Of(s) {
  const v = (s.b[13] ? 1 : 0) - (s.b[12] ? 1 : 0), u = (s.b[15] ? 1 : 0) - (s.b[14] ? 1 : 0); if (u || v) return owDirOf(u, v);
  const x = s.ax[0] || 0, y = s.ax[1] || 0; if (Math.max(Math.abs(x), Math.abs(y)) < PAD_DEAD) return null;
  const a = Math.round(Math.atan2(y, x) / (Math.PI / 4)), D = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]][(a + 8) % 8]; return owDirOf(D[0], D[1]);
}
// ---- the loop: runs while a pad is connected (it stops by itself when none is)
function padStart() {
  if (PAD.raf) return;
  const tick = ts => { PAD.raf = 0; if (!padPads().length) { padWalkStop(); return; } try { padPoll(ts); } catch (e) { /* keep reading the pad */ } PAD.raf = requestAnimationFrame(tick); };
  PAD.raf = requestAnimationFrame(tick);
}
function padPoll(ts) {
  const s = padRead(), was = PAD.prev, now = i => !!s.b[i] && !was[i]; PAD.prev = s.b;
  const d = padDirOf(s), walker = padWalker(), any = s.b.some(Boolean) || !!d;
  if (any) try { if (document.getElementById('wildsRoot')) wildsKeyNav = true; } catch (e) { /* no Wilds */ }   // a battle puts the focus back where you were after each move
  // the first press after a touch only brings the highlight back (it could be on something you can no longer see); walking just walks
  if (!PAD.on && any) { padMode(true); if (!walker) { if (!PAD.cur || !PAD.cur.isConnected || !padReach(PAD.cur, PAD.cur.getBoundingClientRect())) padFind(); PAD.dir = d; PAD.dirT = ts + PAD_FIRST; return; } }
  if (walker !== PAD.walker) { padWalkStop(); PAD.walker = walker; }
  if (walker) { const d8 = padDir8Of(s); if (d8 !== PAD.walkDir) { walker.walk(d8, PAD.walkDir); PAD.walkDir = d8; } PAD.dir = null; if (!PAD.walked) { PAD.walked = true; padForget(); } }
  else {
    if (PAD.walked) { PAD.walked = false; PAD.find = true; PAD.fixT = ts + 80; PAD.dir = d; PAD.dirT = ts + PAD_FIRST; }   // a window opened over the walking screen: highlight its main button (a direction still held from walking doesn't move it)
    if (d !== PAD.dir) { PAD.dir = d; if (d) { padMove(d); PAD.dirT = ts + PAD_FIRST; } }
    else if (d && ts >= PAD.dirT) { padMove(d); PAD.dirT = ts + PAD_REPEAT; }
  }
  const sx = s.ax[2] || 0, sy = s.ax[3] || 0; if (Math.abs(sx) > 0.25 || Math.abs(sy) > 0.25) padScroll(sx, sy);
  for (const [i, name] of PAD_BUTTONS) if (now(i)) padDo(name, walker);
  // the page drew the highlighted thing again: find it again; a window covered it (twice in a row, so a passing animation doesn't): its main button
  if (PAD.on && !walker && ts > PAD.fixT && (PAD.cur || PAD.find)) {
    PAD.fixT = ts + 200;
    if (PAD.find || !PAD.cur.isConnected) { PAD.find = false; PAD.miss = 0; padFind(); }
    else if (!padReach(PAD.cur, PAD.cur.getBoundingClientRect())) { if (++PAD.miss >= 2) { PAD.miss = 0; padFind(); } }
    else PAD.miss = 0;
  }
}
// what each button does: on a walking screen, in a battle, and everywhere else
const PAD_BUTTONS = [[0, 'A'], [1, 'B'], [2, 'X'], [3, 'Y'], [9, 'Start'], [8, 'Select'], [4, 'L1'], [5, 'R1']];
function padDo(name, walker) {
  const battle = !walker && padBattle();
  if (name === 'A') { if (walker) walker.use(); else if (battle && wildsTimedPress()) { /* v0.99.170 a timed hit */ } else padA(); }
  else if (name === 'B') { if (walker) walker.back(); else padKey('Escape'); }
  else if (name === 'X') { if (walker) walker.x(); else if (battle) padBattleKey('e'); else padX(); }
  else if (name === 'Y') { if (walker) walker.y(); else if (battle) padBattleKey('p'); else padTable('d'); }
  else if (name === 'Start') { if (walker) walker.start(); else if (battle) padBattleKey('b'); else if (document.querySelector('#wildsRoot .ow-menu')) owMenu(); else padTable(' '); }   // v0.99.160 in a battle: Best blocks   // v0.99.158 Start closes the Open World's menu too
  else if (name === 'Select') { if (walker) walker.select(); else if (battle) padBattleKey('l'); else padSettings(); }   // v0.99.160 in a battle: the log
  else if (name === 'L1') { if (walker) walker.l1(); else if (battle) padBattleList(-1); else padTable('z', true); }
  else if (name === 'R1') { if (walker) walker.r1(); else if (battle) padBattleList(1); else padTable('u'); }
}
// One press of a button or a direction, as the loop handles it, starting from what has the focus (the rules suite presses buttons with it)
function padPress(name) {
  const walker = padWalker(); if (!PAD.on) padMode(true);
  try { if (document.getElementById('wildsRoot')) wildsKeyNav = true; } catch (e) { /* no Wilds */ }
  const a = document.activeElement; if (!walker && a && a !== document.body && a !== PAD.cur && a.matches && a.matches(PAD_SEL)) padSet(a, false);
  if (PAD_ARROW[name]) { if (walker) { walker.walk(name, null); walker.walk(null, name); } else padMove(name); return; }
  padDo(name, walker);
}
function padMode(on) {
  PAD.on = on; document.body.classList.toggle('pad-on', on);
  if (on && PAD.cur && PAD.cur.isConnected) PAD.cur.classList.add('pad-cur'); else if (!on) padUnmark();
}
function padForget() { padUnmark(); PAD.cur = null; PAD.key = null; PAD.rect = null; PAD.under = null; }   // a new screen: start afresh
function padUnmark() { for (const e of document.querySelectorAll('.pad-cur')) e.classList.remove('pad-cur'); }
// ---- walking screens: the town and the Open World map, while no window is open. They read the arrow keys (held while the key is down), Enter
// and Escape, so the pad sends those.
const PAD_ARROW = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight' };
const padSend = (key, type) => document.dispatchEvent(new KeyboardEvent(type || 'keydown', { key, bubbles: true, cancelable: true }));
const padKeys = d => d ? d.split('-') : [];   // v0.99.166 a diagonal is two arrows held
const PAD_WALK = { walk(d, was) { const A = padKeys(was), B = padKeys(d); for (const k of A) if (!B.includes(k)) padSend(PAD_ARROW[k], 'keyup'); for (const k of B) if (!A.includes(k)) padSend(PAD_ARROW[k]); }, use() { padSend('Enter'); }, back() { padSend('Escape'); }, x() {}, y() {}, start() {}, select() {}, l1() {}, r1() {} };
const PAD_TOWN = Object.assign({}, PAD_WALK, { start() { townPlaces(); } });
// v0.99.170 laid out as in Pokémon (the owner: "A is to interact, B is to run, start brings up the menu, select brings up the map. X can also act as
// Start"): A looks and talks, hold B to run (src/95-open-world-life.js), Start or X the menu, Select the map, Y your items, L1 the Journal, R1 ride
const PAD_OW = Object.assign({}, PAD_WALK, { back() {}, x() { owMenu(); }, y() { owItems(); }, select() { owMapDlg(); }, start() { owMenu(); }, l1() { owJournal(); }, r1() { owRide(); } });   // v0.99.155 R1 ride; v0.99.156 L1 the Journal (the curios are in it)
function padWalker() {
  if (document.querySelector('#modalRoot > *')) return null;
  try {
    const t = document.getElementById('townRoot'); if (t && townRun && !t.querySelector('.town-dlg')) return PAD_TOWN;
    const w = document.getElementById('wildsRoot'); if (w && w.dataset.ow && owRun && !wildsDuel && !w.querySelector('.town-dlg')) return PAD_OW;
  } catch (e) { /* not loaded */ }
  return null;
}
function padWalkStop() { for (const k of padKeys(PAD.walkDir)) padSend(PAD_ARROW[k], 'keyup'); PAD.walkDir = null; }
// ---- battles: the Wilds' and the Open World's (src/94-wilds.js), while no window is open over them
function padBattle() { try { return !!(wildsDuel && document.getElementById('wdBox') && !document.querySelector('#wildsRoot .town-dlg')); } catch (e) { return false; } }
// v0.99.152 L1/R1 in a battle: the previous or next list of the phase's commands (Spells, Fight, Bag; or Block, Spells, Bag), with the highlight in it
function padBattleList(d) {
  const D = wildsDuel; if (!D || D.pend || (D.phase !== 'main' && D.phase !== 'block')) return;
  const ok = D.phase === 'block' ? ['block', 'spells', 'bag'] : ['spells', 'fight', 'bag'], v = wildsView(D), i = Math.max(0, ok.indexOf(v === 'foe' ? 'fight' : v));
  D.ui = ok[(i + d + ok.length) % ok.length]; D.sel = null; D.into = true; wildsRender(); padFind(); padBlip('menu');
}
// a soft blip as the highlight moves or presses, in the side games only (the card table has its own sounds)
function padBlip(k) { if (document.getElementById('wildsRoot') || document.getElementById('townRoot')) try { sfx(k, true); } catch (e) { /* no sound */ } }
function padBattleKey(k) { const a = document.activeElement; (a && a !== document.body ? a : document).dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })); }
// ---- what the highlight can reach
// one of the element's own points is the topmost thing on screen (a window, a menu or the next card in a fanned hand can hide the rest)
function padReach(el, r) {
  if (!el || !el.isConnected || r.width < 2 || r.height < 2) return false;
  for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.5], [0.85, 0.5], [0.5, 0.15], [0.5, 0.85], [0.1, 0.12], [0.9, 0.12]]) {
    const x = r.left + r.width * fx, y = r.top + r.height * fy; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const t = document.elementFromPoint(x, y); if (t && (t === el || el.contains(t))) return true;
  }
  return false;
}
function padScroller(el, memo) {
  for (let p = el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
    if (memo && memo.has(p)) return memo.get(p);
    const cs = getComputedStyle(p), ok = /(auto|scroll)/.test(cs.overflowY + ' ' + cs.overflowX) && (p.scrollHeight > p.clientHeight + 2 || p.scrollWidth > p.clientWidth + 2);
    if (ok) { if (memo) memo.set(p, p); return p; }
  }
  return null;
}
const padDisabled = el => el.disabled || el.getAttribute('aria-disabled') === 'true' || !!el.closest('[inert], fieldset[disabled]');
function padCands() {
  const out = [], memo = new Map(), shown = new Map();
  for (const el of document.querySelectorAll(PAD_SEL)) {
    if (padDisabled(el)) continue;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (padReach(el, r)) { out.push({ el, r }); continue; }
    // scrolled out of view in a list: reachable when the list itself is on top
    const sc = padScroller(el, memo); if (!sc) continue;
    const sr = sc.getBoundingClientRect();
    if (r.bottom > sr.top + 4 && r.top < sr.bottom - 4 && r.right > sr.left + 4 && r.left < sr.right - 4) continue;   // in view in its list, so something covers it
    if (!shown.has(sc)) shown.set(sc, padReach(sc, sr)); if (shown.get(sc)) out.push({ el, r, off: true });
  }
  const all = new Set(out.map(c => c.el));   // nothing inside a button
  return out.filter(c => { const p = c.el.parentElement && c.el.parentElement.closest('button, a[href], summary'); return !(p && all.has(p)); });
}
// The nearest one in a direction. What counts: the gap to it, how far its middle is, how far off to the side it is (three times), and how
// much of the current one's side it lines up with: from a life panel's "−", right is that panel's "+", not the small button at its corner.
function padBest(cands, from, d) {
  const cx = from.left + from.width / 2, cy = from.top + from.height / 2, horiz = d === 'left' || d === 'right'; let best = null, bs = Infinity;
  for (const c of cands) {
    const r = c.r, x = r.left + r.width / 2, y = r.top + r.height / 2;
    const along = d === 'right' ? x - cx : d === 'left' ? cx - x : d === 'down' ? y - cy : cy - y;
    if (along < 4) continue;
    const gap = Math.max(0, d === 'right' ? r.left - from.right : d === 'left' ? from.left - r.right : d === 'down' ? r.top - from.bottom : from.top - r.bottom);
    const side = horiz ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
    const lap = horiz ? Math.min(from.bottom, r.bottom) - Math.max(from.top, r.top) : Math.min(from.right, r.right) - Math.max(from.left, r.left);
    const line = Math.min(1, Math.max(0, lap) / Math.max(1, horiz ? from.height : from.width));
    const score = gap + along * 0.25 + side * 3 + (1 - line) * 150 + Math.abs(horiz ? y - cy : x - cx) * 0.1;
    if (score < bs) { bs = score; best = c; }
  }
  return best;
}
// where the highlight starts: what has the focus, else a window's main button, else whatever is nearest the middle of the screen
function padFirst(cands) {
  const a = document.activeElement, f = a && cands.find(c => c.el === a); if (f) return f;
  if (padBattle()) { const w = ['#wdBox .wd-card:not(.no)', '#wdBox .wd-list button:not([disabled]):not(.no)', '#wdBox .wd-chip:not([disabled])', '#wdBox .wd-cmdb[aria-pressed="true"]'];   // v0.99.152 in a battle: something to do, never End turn first
    for (const s of w) { const c = cands.find(x => x.el.matches(s)); if (c) return c; } }
  const p = cands.find(c => c.el.matches('.primary')); if (p) return p;
  let best = null, bs = Infinity; for (const c of cands) { if (c.off) continue; const dd = Math.hypot(c.r.left + c.r.width / 2 - innerWidth / 2, c.r.top + c.r.height / 2 - innerHeight / 2); if (dd < bs) { bs = dd; best = c; } }
  return best || cands[0];
}
function padKeyOf(el) {
  const q = (n, v) => `[${n}="${CSS.escape(v)}"]`, tag = el.tagName.toLowerCase();
  if (el.id) return { sel: '#' + CSS.escape(el.id) };
  for (const n of ['data-id', 'data-card', 'data-open', 'data-place', 'data-k', 'data-i', 'data-u', 'data-cmd', 'data-chip']) if (el.hasAttribute(n)) return { sel: tag + q(n, el.getAttribute(n)) };
  if (el.getAttribute('aria-label')) return { sel: tag + q('aria-label', el.getAttribute('aria-label')) };
  return { tag: el.tagName, text: (el.textContent || '').trim().slice(0, 80) };
}
// The highlighted thing was drawn again: what the page focused, if it moved the focus itself (a battle puts it where the next choice is); else
// the same one if it is still there (a card keeps its id); else the nearest. A window that opened on top starts at its own main button.
const padSame = el => { const k = PAD.key; return !!k && (k.sel ? el.matches(k.sel) : el.tagName === k.tag && (el.textContent || '').trim().slice(0, 80) === k.text); };
function padFind() {
  const cands = padCands(); if (!cands.length) { padUnmark(); PAD.cur = null; return null; }
  const k = PAD.key, covered = PAD.cur && PAD.cur.isConnected, a = document.activeElement; let hit = null;
  if (a && a !== document.body && a !== PAD.cur) hit = cands.find(c => c.el === a) || null;
  if (!hit && !covered && PAD.under) { hit = cands.find(c => c.el === PAD.under) || null; if (hit) PAD.under = null; }   // a window closed: back to what was under it
  if (!hit && !covered && k) hit = cands.find(c => padSame(c.el));
  if (!hit && !covered && PAD.rect) { const x = PAD.rect.left + PAD.rect.width / 2, y = PAD.rect.top + PAD.rect.height / 2; let bs = Infinity;
    for (const c of cands) { const dd = Math.hypot(c.r.left + c.r.width / 2 - x, c.r.top + c.r.height / 2 - y); if (dd < bs) { bs = dd; hit = c; } } }
  hit = hit || padFirst(cands); padSet(hit.el, false); return hit.el;
}
function padSet(el, scroll) {
  if (PAD.cur && PAD.cur !== el) { PAD.cur.classList.remove('pad-cur'); if (PAD.cur.isConnected && !PAD.cur.contains(el) && !padReach(PAD.cur, PAD.cur.getBoundingClientRect())) PAD.under = PAD.cur; }   // a window opened over it
  PAD.cur = el; PAD.key = padKeyOf(el); if (PAD.on) el.classList.add('pad-cur');
  // focus it (so a screen reader follows), but never a text box: that would open the on-screen keyboard; A does that
  const a = document.activeElement; PAD.setting = true;
  try {
    if (el.matches(PAD_TEXT) || !el.matches('a[href], button, input, select, textarea, summary, [tabindex]')) { if (a && a !== document.body && a !== el && !a.contains(el)) a.blur(); }
    else if (a !== el) el.focus({ preventScroll: true });
  } catch (e) { /* not focusable */ }
  PAD.setting = false;
  if (scroll !== false) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  PAD.rect = el.getBoundingClientRect();
}
// the page moved the focus itself (a window focuses its main button, a battle the next choice): the highlight goes with it
document.addEventListener('focusin', e => {
  if (!PAD.on || PAD.setting || padWalker()) return; const el = e.target;
  if (el && el !== PAD.cur && el.matches && el.matches(PAD_SEL) && !padDisabled(el)) padSet(el, false);
}, true);
function padMove(d) {
  const cands = padCands(); if (!cands.length) return;
  const cur = PAD.cur && cands.find(c => c.el === PAD.cur);
  if (!cur) { padFind(); return; }   // the first press shows where you are
  PAD.under = null;
  if (cur.el.matches('input[type=range]') && (d === 'left' || d === 'right')) { padRange(cur.el, d === 'right' ? 1 : -1); return; }
  const best = padBest(cands.filter(c => c.el !== cur.el && !c.el.contains(cur.el) && !cur.el.contains(c.el)), cur.r, d);
  if (best) { padSet(best.el); padBlip('menu'); return; }
  const se = document.scrollingElement, dy = d === 'down' ? 1 : d === 'up' ? -1 : 0, dx = d === 'right' ? 1 : d === 'left' ? -1 : 0;   // nothing further that way: the page scrolls
  if (se) se.scrollBy(dx * innerWidth * 0.6, dy * innerHeight * 0.6);
}
function padRange(el, k) { try { k > 0 ? el.stepUp() : el.stepDown(); } catch (e) { return; } el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }
function padScroll(sx, sy) {
  const at = PAD.cur && PAD.cur.isConnected ? PAD.cur : document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  const box = (at && padScroller(at)) || document.scrollingElement; if (box) box.scrollBy(sx * 14, sy * 14);
}
// ---- the buttons
function padMouse(el, type) {
  const r = el.getBoundingClientRect();
  el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, detail: type === 'dblclick' ? 2 : 1, button: type === 'contextmenu' ? 2 : 0 }));
}
function padA() {
  // Nothing highlighted yet, or a window opened over it: A only shows the highlight, it presses nothing. The page drew it again (a card
  // after the first of two presses): A presses the new one.
  let el = PAD.cur; if (!el) { padFind(); return; }
  if (!el.isConnected) { const k = PAD.key; el = padFind(); if (!el || !k || !(PAD.key && JSON.stringify(PAD.key) === JSON.stringify(k))) return; }
  else if (!padReach(el, el.getBoundingClientRect())) { padFind(); return; }
  if (el.matches('select')) { el.focus(); try { el.showPicker(); } catch (e) { el.click(); } return; }
  if (el.matches(PAD_TEXT)) { el.focus(); return; }   // the on-screen keyboard opens
  if (el.matches('.card[data-id]')) {
    const t = performance.now(), id = el.dataset.id, dbl = PAD.lastA.id === id && t - PAD.lastA.t < 500;
    PAD.lastA = dbl ? { id: null, t: 0 } : { id, t };
    padMouse(el, dbl ? 'dblclick' : 'click');
  } else { padBlip('pick'); el.click(); }
  PAD.find = !PAD.cur || !PAD.cur.isConnected; PAD.fixT = 0;   // what it did may have drawn the screen again
}
function padX() {
  const el = PAD.cur && PAD.cur.isConnected ? PAD.cur : null; if (!el || !el.matches('.card[data-id], #libstack')) return;
  padMouse(el, 'contextmenu');
  setTimeout(() => { const b = document.querySelector('#ctxMenu:not([hidden]) button, #libMenu button'); if (b) padSet(b); }, 40);
}
// a key for whatever handles it: Escape for the top window or screen (each has its own), the table's shortcuts only when the table is on top
function padKey(key, ctrl) {
  if (key === 'Escape' && padTopMenu()) { try { toggleUtilityMenu(false); } catch (e) { /* no menus */ } padFind(); return; }   // the top bar's menus don't answer Escape
  // a key typed in a form field is the field's own (the table ignores it), so B lets go of a highlighted checkbox or box first
  let a = document.activeElement; if (a && a !== document.body && a.matches('input, textarea, select')) { a.blur(); a = null; }
  const t = a && a !== document.body && a.isConnected ? a : document.body;
  t.dispatchEvent(new KeyboardEvent('keydown', { key, code: key === 'Escape' ? 'Escape' : '', bubbles: true, cancelable: true, ctrlKey: !!ctrl }));
  PAD.find = !PAD.cur || !PAD.cur.isConnected; PAD.fixT = 0;
}
function padOnTable() {
  if (typeof state === 'undefined' || !state || document.querySelector('#modalRoot > *')) return false;
  const m = document.getElementById('mat'); return !!m && padReach(m, m.getBoundingClientRect());
}
function padTable(key, ctrl) { if (!padOnTable()) return; const a = document.activeElement; if (a && a !== document.body && a.matches(PAD_TEXT)) a.blur(); padKey(key, ctrl); }
const padTopMenu = () => ['utilityMenu', 'gameMenu'].map(id => document.getElementById(id)).find(m => m && !m.hidden) || null;
// Select: the gear menu (Settings, card data, updates ...) opens with its first item highlighted; Select again closes it
function padSettings() {
  if (padTopMenu()) { toggleUtilityMenu(false); padFind(); return; }
  if (!padOnTable()) return; try { toggleUtilityMenu(true); } catch (e) { return; }
  const m = document.getElementById('utilityMenu'), first = m && [...m.querySelectorAll('button, a[href], [role=menuitem]')].find(b => !padDisabled(b) && b.getClientRects().length); if (first) padSet(first);
}
// ---- the first time a controller is used: what its buttons do
function padHello() {
  const host = ['townRoot', 'wildsRoot', 'ltRoot'].map(id => document.getElementById(id)).find(Boolean) || document.body;
  const old = document.getElementById('padTip'); if (old) old.remove();
  const A = 'A', B = 'B', X = 'X', Y = 'Y';   // v0.99.152 as printed on the pad: the swap setting makes the printed A choose, wherever it is
  const what = padWalker() === PAD_OW ? `D-pad or stick: walk · ${A}: look, talk or fish · hold ${B}: run · Start or ${X}: the menu · ${Y}: items · Select: map · L1: Journal · R1: ride. In a battle, ${A} as a hit lands: 1 more damage, or 1 less to you. In a window: the D-pad moves, ${A} presses, ${B} goes back.`
    : padWalker() ? `D-pad or stick: walk · ${A}: look or go in · ${B}: leave · Start: places (in town). In a window: the D-pad moves, ${A} presses, ${B} goes back.`
    : padBattle() ? `D-pad or stick: move · ${A}: choose · ${B}: back · ${X}: end turn · ${Y}: Potion · L1/R1: switch list · Start: best blocks · Select: battle log`
    : !padOnTable() ? `D-pad or stick: move · ${A}: press · ${B}: back · right stick: scroll`
    : `D-pad or stick: move · ${A}: press (twice on a card: play or tap) · ${B}: back · ${X}: card menu · ${Y}: draw · Start: next phase · Select: settings · L1: undo · R1: untap all`;
  const tip = h('div', { id: 'padTip', role: 'status' }, h('b', { text: '🎮 Controller ready' }), h('span', { text: what }),
    h('span', { class: 'pad-tip-small', text: 'A and B the wrong way round? Settings → Accessibility → Nintendo-style buttons.' }));
  host.append(tip); setTimeout(() => tip.classList.add('on'), 20); setTimeout(() => { tip.classList.remove('on'); setTimeout(() => tip.remove(), 400); }, 7000);
}
window.addEventListener('gamepadconnected', () => { padStart(); if (!PAD.seen) { PAD.seen = true; padMode(true); padHello(); } });
window.addEventListener('gamepaddisconnected', () => { if (!padPads().length) { padWalkStop(); padMode(false); } });
// touching the screen or clicking hides the highlight (it comes back with the next press on the pad)
document.addEventListener('pointerdown', e => { if (e.isTrusted && PAD.on) padMode(false); }, true);
// a pad already in use when the page loads, or one the browser reports late
padPads(); if (padPads().length) padStart();
setInterval(() => { if (!PAD.raf && padPads().length) padStart(); }, 1000);
