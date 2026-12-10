// ---- v0.99.138 keyboard and game controller for the side game (Alexandria Town, the Wilds, the Open World): no mouse needed.
//  - Walking (town and Open World): the arrow keys or WASD; Enter or Space looks at or uses what is in front of you (src/93-town.js, src/95-open-world.js).
//  - Windows, menus, the Wilds trail and battles: the arrow keys move to the nearest button, card or creature that way; Enter or Space presses it;
//    Escape goes back (closes a window, drops a choice; in a battle with nothing to drop it asks whether to run).
//  - Battles: E ends your turn (or finishes blocking), P drinks a Potion (Open World). On the Open World map: I opens Items, C your deck, M the map, B the Bestiary.
//  - A game controller (the browser's Gamepad API, standard layout): the d-pad or left stick is the arrow keys, A is Enter, B is Escape,
//    X is E in a battle (I on the map), Y is P in a battle (C on the map), View or the left bumper is M, Menu or the right bumper is B. Holding a direction repeats it in menus.
const SG_FOCUS = 'button:not([disabled]), [tabindex="0"], input:not([disabled]), select:not([disabled])';
const sgRoot = () => document.getElementById('wildsRoot') || document.getElementById('townRoot');
// where the arrow keys move the focus: an open window, a battle, or the Wilds trail map (null = the arrows walk instead)
function sgScope() {
  const root = sgRoot(); if (!root) return null;
  const dlg = [...root.querySelectorAll('.town-dlg')].pop(); if (dlg) return dlg;
  if (root.id === 'wildsRoot' && (wildsDuel || !root.dataset.ow)) return root;
  return null;
}
const sgSeen = el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
// move the focus to the nearest control in a direction (by where they are on screen)
function sgMove(dir) {
  const scope = sgScope(); if (!scope) return false;
  const all = [...scope.querySelectorAll(SG_FOCUS)].filter(sgSeen); if (!all.length) return true;
  const a = document.activeElement, cur = a && a !== scope && scope.contains(a) && sgSeen(a) ? a : null;
  if (!cur) { const f = scope.querySelector('.town-btn.primary:not([disabled])') || all[0]; f.focus(); return true; }
  const c = cur.getBoundingClientRect(), cx = c.left + c.width / 2, cy = c.top + c.height / 2; let best = null, bs = Infinity;
  for (const el of all) {
    if (el === cur) continue; const r = el.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
    const main = dir === 'right' ? dx : dir === 'left' ? -dx : dir === 'down' ? dy : -dy, side = dir === 'left' || dir === 'right' ? Math.abs(dy) : Math.abs(dx);
    if (main <= 2) continue;
    if (dir === 'left' || dir === 'right' ? side > main * 1.2 + Math.max(c.height, r.height) / 2 : side > main * 3 + Math.max(c.width, r.width) / 2) continue;   // only what lies that way
    const row = (dir === 'left' || dir === 'right') && side < Math.min(c.height, r.height) / 2;   // what is beside you in the same row goes before anything nearer in another row
    const sc = main + side * 2.5 - (row ? 1e5 : 0); if (sc < bs) { bs = sc; best = el; }
  }
  if (best) { best.focus(); try { best.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } catch (e) { /* old browser */ } }
  return true;
}
const SG_DIRS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
const sgClick = sel => { const b = document.querySelector(sel); if (b && !b.disabled) { b.click(); return true; } return false; };
document.addEventListener('keydown', e => {
  const root = sgRoot(); if (!root) return;
  if (e.key !== 'Escape' && e.key !== 'Tab') try { wildsKeyNav = true; } catch (x) { /* no Wilds */ }
  const t = e.target, typing = t && t.matches && t.matches('input, select, textarea');
  const scope = sgScope(), battle = !!(root.id === 'wildsRoot' && wildsDuel && document.getElementById('wdBox')), dlg = scope && scope.classList.contains('town-dlg');
  if (SG_DIRS[e.key] && scope && !typing) { e.preventDefault(); sgMove(SG_DIRS[e.key]); return; }
  if ((e.key === 'Enter' || e.key === ' ') && scope && !typing && !(t && t !== document.body && scope.contains(t))) { e.preventDefault(); sgMove('down'); return; }   // nothing chosen yet: choose the first
  if (e.ctrlKey || e.metaKey || e.altKey || typing) return;
  const k = e.key.length === 1 ? e.key.toLowerCase() : '';
  if (battle && !dlg) { if (k === 'e') { e.preventDefault(); sgClick('#wdEnd') || sgClick('#wdDone'); } else if (k === 'p') { e.preventDefault(); sgClick('#wdPotion'); } return; }
  if (root.dataset.ow && !wildsDuel && !scope) { if (k === 'i') { e.preventDefault(); owItems(); } else if (k === 'c') { e.preventDefault(); wildsDeckDlg(owDeckLock()); } else if (k === 'm') { e.preventDefault(); owMapDlg(); } else if (k === 'b') { e.preventDefault(); owBook(); } }
}, true);
// ---- the game controller: polled while the side game is open
const SG_PAD = { held: {}, next: {}, raf: 0 };
function sgSend(key, type) {
  // a key from the controller goes to what has the focus, or to the page when nothing in the side game has it (so A on the map uses what is in front of you)
  const a = document.activeElement, root = sgRoot(), on = a && a !== document.body && root && root.contains(a) && sgScope() && sgScope().contains(a);
  (on ? a : document).dispatchEvent(new KeyboardEvent(type || 'keydown', { key, bubbles: true, cancelable: true }));
}
function sgPadDown(k) {
  try { wildsKeyNav = true; } catch (x) { /* no Wilds */ }
  const battle = !!(wildsDuel && document.getElementById('wdBox'));
  if (k === 'M' || k === 'B') { if (!battle && !sgScope()) sgSend(k.toLowerCase()); return; }
  if (k === 'X' || k === 'Y') { sgSend(battle ? (k === 'X' ? 'e' : 'p') : (k === 'X' ? 'i' : 'c')); return; }
  if (k === 'Enter') {   // a key event made in code doesn't press a button by itself
    const a = document.activeElement, scope = sgScope();
    if (scope && a && scope.contains(a) && a.tagName === 'BUTTON') { a.click(); return; }
  }
  sgSend(k);
}
function sgPadLoop() {
  SG_PAD.raf = 0; if (!sgRoot()) { SG_PAD.held = {}; return; }
  const gp = navigator.getGamepads ? [...navigator.getGamepads()].find(Boolean) : null;
  if (gp) {
    const ax = gp.axes[0] || 0, ay = gp.axes[1] || 0, b = i => !!(gp.buttons[i] && gp.buttons[i].pressed), now = performance.now();
    const st = { ArrowUp: b(12) || ay < -0.5, ArrowDown: b(13) || ay > 0.5, ArrowLeft: b(14) || ax < -0.5, ArrowRight: b(15) || ax > 0.5, Enter: b(0), Escape: b(1), X: b(2), Y: b(3), M: b(8) || b(4), B: b(9) || b(5) };
    for (const [k, on] of Object.entries(st)) {
      const was = SG_PAD.held[k], dir = !!SG_DIRS[k];
      if (on && !was) { SG_PAD.held[k] = true; SG_PAD.next[k] = now + 380; sgPadDown(k); }
      else if (on && dir && sgScope() && now >= SG_PAD.next[k]) { SG_PAD.next[k] = now + 150; sgPadDown(k); }
      else if (!on && was) { SG_PAD.held[k] = false; if (dir) sgSend(k, 'keyup'); }
    }
  }
  SG_PAD.raf = requestAnimationFrame(sgPadLoop);
}
const sgPadStart = () => { if (!SG_PAD.raf && sgRoot() && navigator.getGamepads && [...navigator.getGamepads()].some(Boolean)) SG_PAD.raf = requestAnimationFrame(sgPadLoop); };
window.addEventListener('gamepadconnected', sgPadStart);
setInterval(sgPadStart, 1000);
