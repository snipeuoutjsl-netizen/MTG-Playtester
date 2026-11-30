// ---- v0.99.92 Polish: attack arrows and damage numbers in combat, a celebration on a win, sounds for each Library room,
// and a few things on the desk in each room. All of it is drawn and synthesised by the app (no images, no audio files) and all of
// it steps aside when motion is reduced or sound is off.
function polishMotion() { try { return !(reducedMotion() || document.body.classList.contains('a11y-calm') || animOn('ui') === false); } catch (e) { return true; } }
// combat (v0.99.94 refined): each attacker lunges toward your opponent, a thin arrow with a soft trail runs to their life total,
// and as it lands the life box flashes and the damage number pops out of it (one after another, not on top of the cards)
function combatFx(hits) {
  if (!polishMotion() || !hits || !hits.length) return;
  const box = document.querySelector('#oppBox'), num = document.querySelector('#oppNum'), tgt = num || box, tr = tgt && tgt.getBoundingClientRect(), br = box ? box.getBoundingClientRect() : tr; if (!tr || !tr.width) return;
  const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'cbfx'); svg.setAttribute('width', innerWidth); svg.setAttribute('height', innerHeight);
  svg.innerHTML = '<defs><marker id="cbHead" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse"><path d="M0 1 L10 5 L0 9 z" fill="#ff5a36"/></marker></defs>';
  document.body.append(svg);
  const tx = tr.left + tr.width / 2, ty = tr.top + tr.height / 2, step = 140; let i = 0;
  for (const { id, dmg } of hits) {
    const el = document.querySelector(`#mat .card[data-id="${id}"]`); if (!el) continue; const r = el.getBoundingClientRect();
    const sx = r.left + r.width / 2, sy = r.top + r.height * .25, ex = tx + (i % 3 - 1) * 6, ey = tr.bottom + 2, mx = (sx + ex) / 2 + (sx < ex ? -40 : 40), my = Math.min(sy, ey) - 50, delay = i * step;
    const d = `M${sx} ${sy} Q${mx} ${my} ${ex} ${ey}`;
    const g = document.createElementNS(NS, 'linearGradient'); g.id = 'cbGrad' + i; g.setAttribute('gradientUnits', 'userSpaceOnUse'); g.setAttribute('x1', sx); g.setAttribute('y1', sy); g.setAttribute('x2', ex); g.setAttribute('y2', ey);
    g.innerHTML = '<stop offset="0" stop-color="#ffd27a" stop-opacity=".35"/><stop offset=".5" stop-color="#ffb04a"/><stop offset="1" stop-color="#ff4b2b"/>'; svg.querySelector('defs').append(g);
    const trail = document.createElementNS(NS, 'path'), p = document.createElementNS(NS, 'path'); trail.setAttribute('d', d); p.setAttribute('d', d);
    trail.setAttribute('class', 'cb-trail'); trail.setAttribute('stroke', `url(#cbGrad${i})`); p.setAttribute('class', 'cb-arrow'); p.setAttribute('stroke', `url(#cbGrad${i})`); p.setAttribute('marker-end', 'url(#cbHead)');
    svg.append(trail, p); const len = p.getTotalLength();
    for (const x of [p, trail]) { x.style.strokeDasharray = len; x.style.strokeDashoffset = len; x.style.setProperty('--len', len); x.style.animationDelay = `${delay}ms, ${delay + 750}ms`; }
    // the attacker leans in toward the target
    const dx = ex - sx, dy = ey - sy, dl = Math.hypot(dx, dy) || 1;
    setTimeout(() => { el.style.setProperty('--lx', (dx / dl * 12).toFixed(1) + 'px'); el.style.setProperty('--ly', (dy / dl * 12).toFixed(1) + 'px'); el.classList.remove('cb-lunge'); void el.offsetWidth; el.classList.add('cb-lunge'); setTimeout(() => el.classList.remove('cb-lunge'), 420); }, delay);
    // impact: the life box flashes and one running total pops below the life number (−2, then −4 …), never numbers on top of each other
    const sub = hits.slice(0, i + 1).reduce((a, x) => a + x.dmg, 0);
    setTimeout(() => { if (box) { box.classList.remove('cb-hit'); void box.offsetWidth; box.classList.add('cb-hit'); setTimeout(() => box.classList.remove('cb-hit'), 480); }
      let n = document.getElementById('cbTotal'); if (n) n.remove(); n = h('div', { id: 'cbTotal', class: 'cb-num', text: '\u2212' + sub, style: `left:${tx}px;top:${br.bottom + 20}px` }); document.body.append(n); setTimeout(() => n.remove(), 1200);
      try { sfx('hit'); } catch (e) {} }, delay + 400);
    i++;
  }
  setTimeout(() => svg.remove(), 1300 + i * step);
}
// a win: gold confetti over the lethal message
function winConfetti() {
  if (!polishMotion()) return;
  const box = h('div', { class: 'confetti', 'aria-hidden': 'true' }); const cols = ['#f0d48c', '#e3b95c', '#fff1bd', '#ff9d6e', '#8fd3ff', '#b4f0a0'];
  for (let k = 0; k < 90; k++) box.append(h('i', { style: `left:${Math.random() * 100}%;--dx:${(Math.random() - .5) * 220}px;--r:${(Math.random() - .5) * 900}deg;--d:${(1.6 + Math.random() * 1.6).toFixed(2)}s;--w:${(Math.random() * .5).toFixed(2)}s;background:${cols[k % cols.length]};width:${5 + Math.random() * 6}px;height:${8 + Math.random() * 8}px` }));
  document.body.append(box); setTimeout(() => box.remove(), 3800);
}
function ambPlaying() { return ambNodes.length > 0 && !!ambTimer; }
