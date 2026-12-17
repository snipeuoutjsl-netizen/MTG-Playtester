// ---- v0.99.153 The sky over the Open World: the shadows of clouds drifting over the ground, and birds crossing overhead (bats by night).
// Drawn on the map after you and before the dark of the night (owDraw), never in a dungeon or indoors. Calm motion (Settings, Accessibility) or a
// system's reduced motion leaves the birds out and holds the clouds still.
const OW_CLOUD_W = 320, OW_CLOUD_H = 240, OW_WIND = [0.006, 0.0025];   // a cloud to each 20 x 15 tiles (or none), and the wind in pixels a millisecond
const OW_CLOUDS = new Map();
// one cloud's shadow, drawn once at a quarter of its size (so its edge is in big pixels, like the rest of the map): a few overlapping round blobs
function owCloudShape(i, j) {
  const key = i + ',' + j; if (OW_CLOUDS.has(key)) return OW_CLOUDS.get(key); if (OW_CLOUDS.size > 200) OW_CLOUDS.clear();
  const R = k => wwHash(i * 7 + 3, j * 13 + 5, k), cv = document.createElement('canvas'), w = 34 + Math.floor(R(1) * 18), hh = 16 + Math.floor(R(2) * 8);
  cv.width = w; cv.height = hh; const ctx = cv.getContext('2d'); ctx.fillStyle = '#000';
  const blob = (cx, cy, rx, ry) => { for (let y = -ry; y <= ry; y++) { const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (ry * ry)))); ctx.fillRect(Math.round(cx - half), Math.round(cy + y), half * 2, 1); } };
  const n = 3 + Math.floor(R(3) * 3);
  for (let k = 0; k < n; k++) { const rx = 6 + Math.floor(R(10 + k) * 7), ry = 4 + Math.floor(R(20 + k) * 3); blob(rx + 1 + (w - 2 * rx - 2) * (k / Math.max(1, n - 1)), hh / 2 + (R(30 + k) - 0.5) * (hh - 2 * ry - 1), rx, ry); }
  OW_CLOUDS.set(key, cv); return cv;
}
const owStill = () => document.body.classList.contains('a11y-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches;
function owDrawSky(ctx, r, st, ox, oy, ts) {
  if (r.G.dg || r.G.inside) return;
  const W = r.vw * TS, H = r.vh * TS, still = owStill(), t = still ? 0 : ts, dark = owDark(st.clock), dX = t * OW_WIND[0], dY = t * OW_WIND[1];
  // the clouds: their shadows pass over everything on the ground, you included
  const a = owLightFull() ? 0 : 0.17 * (1 - dark * 0.85); if (a > 0.01) {   // v0.99.163 with Full lighting the light layer draws them soft-edged
    ctx.save(); ctx.globalAlpha = a; ctx.imageSmoothingEnabled = false;
    const i0 = Math.floor((ox - dX - 4 * 60) / OW_CLOUD_W), i1 = Math.floor((ox - dX + W) / OW_CLOUD_W), j0 = Math.floor((oy - dY - 4 * 30) / OW_CLOUD_H), j1 = Math.floor((oy - dY + H) / OW_CLOUD_H);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      if (wwHash(i, j, 91) > 0.62) continue; const cv = owCloudShape(i, j);
      const x = Math.round(i * OW_CLOUD_W + wwHash(i, j, 92) * (OW_CLOUD_W - cv.width * 4) + dX - ox), y = Math.round(j * OW_CLOUD_H + wwHash(i, j, 93) * (OW_CLOUD_H - cv.height * 4) + dY - oy);
      if (x > W || y > H || x + cv.width * 4 < 0 || y + cv.height * 4 < 0) continue; ctx.drawImage(cv, x, y, cv.width * 4, cv.height * 4);
    }
    ctx.restore();
  }
  if (still) return;
  // the birds: a flock now and then, crossing the view, with their shadows on the ground below them. v0.99.162 a flock's way is fixed over the ground
  // where it set off, so when the view scrolls as you walk the birds keep their place over the map instead of riding along with the view (the owner)
  const n = Math.floor(ts / 16000), R = k => wwHash(n, 77, k); if (R(1) > 0.6) return;
  const id = wwRegionAt(r.x, r.y).id, night = dark > 0.6; if (id === 'Z' && !night) return;   // nothing flies in the Rift by day
  const p = (ts % 16000) / 9000; if (p > 1) return;   // 9 seconds to cross, then the sky is empty until the next flock
  const F = r.flock && r.flock.n === n && r.flock.G === r.G ? r.flock : (r.flock = { n, G: r.G, ox, oy }), sx = F.ox - ox, sy = F.oy - oy;   // how far the view has moved since
  const fromLeft = R(2) < 0.5, y0 = H * (0.1 + R(3) * 0.6), y1 = y0 + (R(4) - 0.5) * H * 0.6, count = night ? 2 + Math.floor(R(5) * 3) : 3 + Math.floor(R(5) * 3);
  const col = night ? '#2a1a3a' : id === 'U' || id === 'F' ? '#f4f8ff' : id === 'A' ? '#1a1a1a' : '#3a2a24';
  const bird = (x, y, f, c) => { ctx.fillStyle = c; if (f) { ctx.fillRect(x - 2, y - 1, 1, 1); ctx.fillRect(x - 1, y, 1, 1); ctx.fillRect(x, y + 1, 1, 1); ctx.fillRect(x + 1, y, 1, 1); ctx.fillRect(x + 2, y - 1, 1, 1); } else { ctx.fillRect(x - 2, y, 2, 1); ctx.fillRect(x, y + 1, 1, 1); ctx.fillRect(x + 1, y, 2, 1); } };
  for (let k = 0; k < count; k++) {
    const lag = k * 0.035, q = Math.max(0, Math.min(1, p - lag * 0.4)), side = (k % 2 ? 1 : -1) * Math.ceil(k / 2);   // a V, the leader first
    let x = (fromLeft ? -20 + (W + 40) * q : W + 20 - (W + 40) * q) - (fromLeft ? 1 : -1) * Math.abs(side) * 7, y = y0 + (y1 - y0) * q + side * 5;
    if (night) { x += Math.sin(ts / 140 + k * 2) * 3; y += Math.cos(ts / 110 + k) * 3; }   // bats flutter
    x += sx; y += sy; if (x < -40 || x > W + 40 || y < -40 || y > H + 50) continue;
    const f = Math.floor(ts / (night ? 70 : 140) + k) % 2;
    bird(Math.round(x + 14), Math.round(y + 30), f, 'rgba(0,0,0,0.22)');   // its shadow, further down and to the side
    bird(Math.round(x), Math.round(y), f, col);
  }
}
