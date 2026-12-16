// ---- v0.99.138 keyboard and game controller for the side game (Alexandria Town, the Wilds, the Open World): no mouse needed.
//  - Walking (town and Open World): the arrow keys or WASD; Enter or Space looks at or uses what is in front of you (src/93-town.js, src/95-open-world.js).
//  - Windows, menus, the Wilds trail and battles: the arrow keys move to the nearest button, card or creature that way; Enter or Space presses it;
//    Escape goes back (closes a window, drops a choice; in a battle with nothing to drop it asks whether to run).
//  - Battles: E ends your turn (or finishes blocking), P drinks a Potion (Open World). On the Open World map: I opens Items, C your deck, M the map, B the Bestiary.
//  - A game controller: src/97-gamepad.js (v0.99.151). It walks as the arrow keys do; in a battle X is E and Y is P; on the map X is I, Y is C,
//    Select is M and Start is B.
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
  if (battle && !dlg) { if (k === 'e') { e.preventDefault(); sgClick('#wdEnd') || sgClick('#wdDone'); } else if (k === 'p') { e.preventDefault(); if (wildsDuel.stop && wildsDuel.stop.world) owBattlePotion(); } else if (k === 'l') { e.preventDefault(); wildsToggleLog(); } else if (k === 'i') { e.preventDefault(); wildsPanelToggle('bag'); } else if (k === 'b') { e.preventDefault(); wildsUseBestBlocks(); } return; }
  if (root.dataset.ow && !wildsDuel && !scope) { if (k === 'i') { e.preventDefault(); owItems(); } else if (k === 'c') { e.preventDefault(); wildsDeckDlg(owDeckLock()); } else if (k === 'm') { e.preventDefault(); owMapDlg(); } else if (k === 'b') { e.preventDefault(); owBook(); } else if (k === 'r') { e.preventDefault(); owRide(); } else if (k === 'j') { e.preventDefault(); owJournal(); } }   // v0.99.155 R: ride or get down; v0.99.156 J: the Journal
}, true);
// The game controller: src/97-gamepad.js (v0.99.151) runs the whole app's, this side game included: it walks with the arrow keys above, and
// moves a highlight between buttons, cards and creatures everywhere else.
