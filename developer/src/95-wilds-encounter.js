// ---- v0.99.160 the way into a fight, in the manner of the old handheld RPGs (our own look and sound). The battle starts at once, under a cover:
// a picture of the screen you were on flashes twice, black bars sweep across it from both sides while a short rising sting plays
// (src/96-game-music.js sgEncounter; darker for a boss), and the bars slide away to show the battle. With calm mode or reduced motion there are no
// flashes: the cover fades out. Taps on the cover do nothing, so nothing in the battle is chosen before you can see it.
let wildsTransT = 0;
const wildsCalm = () => document.body.classList.contains('a11y-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
function wildsEncounter(kind, go) {
  const root = document.getElementById('wildsRoot'); if (!root) { go(); return; }
  const calm = wildsCalm(), ms = calm ? 300 : 880, bars = Array.from({ length: 8 }, (_, k) => h('i', { style: `--k:${k}` }));
  let snap = null;   // the screen you were on: the biggest canvas (the Open World's map or the trail's), copied where it stood
  try {
    const cv = [...root.querySelectorAll('canvas')].sort((a, b) => b.clientWidth * b.clientHeight - a.clientWidth * a.clientHeight)[0], rr = root.getBoundingClientRect();
    if (cv && cv.width && cv.height) { const r = cv.getBoundingClientRect(); snap = h('canvas', { class: 'wd-snap', width: cv.width, height: cv.height, style: `left:${r.left - rr.left}px;top:${r.top - rr.top}px;width:${r.width}px;height:${r.height}px` }); snap.getContext('2d').drawImage(cv, 0, 0); }
  } catch (e) { snap = null; }
  go();
  const r = document.getElementById('wildsRoot'); if (!r) return; const box = document.getElementById('wdBox'); if (box) box.style.setProperty('--in', (ms / 1000).toFixed(2) + 's');   // they walk in as the bars open
  const cover = h('div', { class: 'wd-trans' + (calm ? ' calm' : '') + (kind === 'boss' ? ' boss' : ''), 'aria-hidden': 'true' }, snap, ...bars); r.append(cover);
  wildsTransT = Date.now() + ms; sgTransit = wildsTransT + 120; try { sgEncounter(kind); sgMusicTick(); } catch (e) { /* no sound */ }
  setTimeout(() => { wildsTransT = 0; cover.classList.add('open'); setTimeout(() => cover.remove(), calm ? 420 : 520); }, ms);
}
// a fight is on its way in: another can't start over it
const wildsComing = () => wildsTransT > Date.now() && !!wildsDuel && (wildsDuel.phase === 'main' || wildsDuel.phase === 'block');
