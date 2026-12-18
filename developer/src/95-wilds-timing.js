// ---- v0.99.170 timed hits (the owner: "I like the press A for extra or less damage idea as well"): as a hit lands, press A (Space or Enter, or tap
// the battle scene) at the right moment. Your creature's attack deals 1 more; an enemy's hit on you deals 1 less. A shrinking ring on the one about to
// be hit shows when. The moment is about a tenth of a second either side of the hit; a press too early or too late is a miss, and each hit can be
// tried once. The rules decide every hit first; a good press then adds the 1 (through the same damage rules, so it can finish a creature) or gives
// back 1 life (not after a blow has already beaten you). Off with "Timed hits: Off" in the Open World's menu, and with calm motion (nothing moves to
// time against).
const WD_TIME_WIN = 110, WD_TIME_EARLY = 220, WD_TIME_LATE = 150;   // ms: how close counts; how long before the first and after the last hit a press counts
const wildsTimedOn = () => settings.wdTimed !== false;
// the moments to press for this drawing of the battle (from wildsMotion): each hit that one of your creatures lands, or that an enemy lands on you
function wildsTimedSet(D, list) {
  D.timing = []; if (!wildsTimedOn() || !list.length) return;
  const now = performance.now(), toYou = (D.hits || []).filter(x => x.id === 'you' && !x.heal && x.n > 0); let k = 0;
  for (const w of list) {
    const from = wildsFind(D, w.from) || (D.fell || []).map(f => f.c).find(c => c.id === w.from), mine = from && !from.foe;
    if (mine && w.to !== 'you') D.timing.push({ at: now + w.t * 1000, kind: 'strike', from: w.from, to: w.to });
    else if (from && from.foe && w.to === 'you') { const hit = toYou[k++]; if (hit) D.timing.push({ at: now + w.t * 1000, kind: 'guard', from: w.from, to: 'you', n: hit.n }); }
  }
  if (D.timing.length && !settings.wdTimedTip) { settings.wdTimedTip = true; saveSettings(); wildsLog(D, 'Tip: press A (or Space, or tap the scene) just as a hit lands: your creature deals 1 more, an enemy deals 1 less to you.'); }
}
// a press: true if it was taken as a timed press (so it does nothing else)
function wildsTimedPress() {
  const D = wildsDuel; if (!D || !D.timing || !D.timing.length || D.phase === 'won' || D.phase === 'lost') return false;
  const now = performance.now(), open = D.timing.filter(w => !w.used); if (!open.length) return false;
  const first = Math.min(...open.map(w => w.at)), last = Math.max(...open.map(w => w.at)); if (now < first - WD_TIME_EARLY || now > last + WD_TIME_LATE) return false;
  const w = open.sort((a, b) => Math.abs(a.at - now) - Math.abs(b.at - now))[0]; w.used = true;
  const stage = document.querySelector('#wdBox .wd-stage'), el = id => stage && (id === 'you' ? stage.querySelector('.wd-hero') : stage.querySelector(`[data-id="${id}"]`));
  const pop = (id, t, cls) => { const e = el(id); if (e) e.append(h('span', { class: 'wd-pop wd-tpop ' + cls, style: '--k:0;--hd:0s', text: t })); };
  if (Math.abs(now - w.at) > WD_TIME_WIN) { pop(w.to, now < w.at ? 'Too soon' : 'Too late', 'miss'); return true; }
  if (w.kind === 'guard') {
    if (D.phase === 'lost') return true;
    D.life += 1; wildsLog(D, 'You brace in time: 1 less damage.'); pop('you', 'Guard! +1', 'good');
    const e = el('you'); if (e) { const L = e.querySelector('.wd-life'); if (L) L.textContent = `♥ ${D.life}`; const b = e.querySelector('.wd-lifebar i'); if (b) b.style.width = Math.max(0, Math.min(100, Math.round(D.life / (D.maxLife || 20) * 100))) + '%'; e.setAttribute('aria-label', `You, ${D.life} life`); }
  } else {
    const a = wildsFind(D, w.from) || (D.fell || []).map(f => f.c).find(c => c.id === w.from), b = D.foes.find(c => c.id === w.to);
    if (!b) { pop(w.to, 'Nice!', 'good'); return true; }   // it fell to the hit itself
    wildsDeal(D, a, b, 1); D.hits = D.hits.filter(x => !(x.id === b.id && x.n === 1)); pop(b.id, 'Critical! +1', 'good');
    const e = el(b.id); if (e) { const hp = Math.max(0, wHPMax(b) - b.dmg), bar = e.querySelector('.wd-hp i'), n = e.querySelector('.wd-hpn'); if (bar) bar.style.width = Math.round(hp / Math.max(1, wHPMax(b)) * 100) + '%'; if (n) n.textContent = String(hp); }
    if (wDead(b)) { wildsSweep(D); setTimeout(() => { if (wildsDuel === D) wildsRender(); }, 450); }
  }
  try { sgJingle('parry'); } catch (e) { /* no sound */ }
  return true;
}
// the keys and taps (the A button: src/97-gamepad.js)
document.addEventListener('keydown', e => { if ((e.key === ' ' || e.key === 'Enter') && !e.repeat && wildsDuel && wildsTimedPress()) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
let wdTimedSwallow = 0;
document.addEventListener('pointerdown', e => { if (e.isTrusted && e.target && e.target.closest && e.target.closest('#wdBox .wd-stage') && wildsTimedPress()) wdTimedSwallow = performance.now(); }, true);
document.addEventListener('click', e => { if (wdTimedSwallow && performance.now() - wdTimedSwallow < 600) { wdTimedSwallow = 0; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
