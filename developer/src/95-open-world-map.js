// ---- v0.99.140 The Open World's look and its Map.
// Drawing: every tile is drawn in code. A tile looks at its neighbours, so a field, a road, a lake or a building has one clean edge round it, and the
// marks on the ground, the rows of wheat and the waves follow the same pattern everywhere (they were scattered at random before).
// The Map (M, or the Map button): the lands you have seen, what is left in each, and, at a waystone or the camp, the way to any waystone you touched.
const OW_WATERY = '~Bbsjz', OW_ROADY = '=BEIrbd', OW_TREEY = 'Th';
const sh2 = (c, k) => townShade(c, k);
// ---- v0.99.167 a better look (the owner, 18 December 2026: "take a look at everything and make it better. Just all the visuals"; before that: "a
// darker theme for the world instead of so saturated", "we're also going to need to update the trees and more to fit the new art style").
// The lands' colours are graded once, a little darker and less saturated. Trees, pines and boulders are small pictures made once per land and
// kind (cached): clumps of leaves lit from the top left in four tones, hue-shifted like the figures (shadows cool, lights warm), with a leafy
// speckle and a soft outline; a tree reaches 4 pixels into the tile above, so a wood is rows of crowns overlapping like a real canopy.
const owHexRgb = c => { c = c.replace('#', ''); if (c.length === 3) c = c.split('').map(k => k + k).join(''); return [0, 2, 4].map(i => parseInt(c.slice(i, i + 2), 16)); };
const owRgbHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
const owMix = (a, b, t) => owRgbHex(owHexRgb(a).map((v, i) => v + (owHexRgb(b)[i] - v) * t));
function owGrade(c, sat, dark) { if (typeof c !== 'string' || c[0] !== '#' || c.length > 7) return c; const [r, g, b] = owHexRgb(c), l = r * 0.3 + g * 0.59 + b * 0.11;
  return owRgbHex([r, g, b].map(v => (v + (l - v) * sat) * dark)); }
const OW_ART = new Map();
// four tones from a land's two tree colours: deep (cool), dark, mid, light (warm)
function owTones(tr, tr2) { return [owMix(townShade(tr, -0.35), '#22203a', 0.3), tr, tr2, owMix(townShade(tr2, 0.22), '#fff0c0', 0.18)]; }
function owArtCv(key, w, h, paint) { let cv = OW_ART.get(key); if (cv) return cv; cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'), img = ctx.createImageData(w, h), px = new Array(w * h).fill(null);
  paint(px, w, h); for (let i = 0; i < px.length; i++) if (px[i]) { const [r, g, b] = owHexRgb(px[i]); img.data.set([r, g, b, 255], i * 4); }
  // a soft outline: the deepest tone darkened, on the outside of the shape (not at the canvas top, where the crown meets the tile above)
  const out = []; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { if (px[y * w + x]) continue; const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => (px[(y + b) * w + x + a] && x + a >= 0 && x + a < w) ? px[(y + b) * w + x + a] : null).find(Boolean); if (n) out.push([x, y, n]); }
  for (const [x, y, n] of out) { const [r, g, b] = owHexRgb(townShade(n, -0.55)); img.data.set([r, g, b, 200], (y * w + x) * 4); }
  ctx.putImageData(img, 0, 0); OW_ART.set(key, cv); return cv; }
const OW_LIGHT_DIR = [-0.5, -0.72, 0.48];
function owBall(px, w, h, cx, cy, rx, ry, tones, seed, flatTop) { const [lx, ly, lz] = OW_LIGHT_DIR;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { if (x < 0 || y < 0 || x >= w || y >= h) continue;
    const dx = (x + 0.5 - cx) / rx, dy = (y + 0.5 - cy) / ry, d2 = dx * dx + dy * dy; if (d2 > 1) continue; if (flatTop && dy < -0.55) continue;
    const nz = Math.sqrt(1 - d2), l = dx * lx + dy * ly + nz * lz, n = wwHash(x + seed, y * 3 + seed, 77);
    let t = l > 0.78 ? 3 : l > 0.42 ? 2 : l > 0.08 ? 1 : 0; if (n < 0.14 && t < 3) t++; else if (n > 0.88 && t > 0) t--;   // a leafy speckle
    px[y * w + x] = tones[t]; } }
// a broadleaf tree, 16 x 20 (its crown 4 pixels into the tile above): three or four clumps, the lower in front
function owTreeArt(id, v, tr, tr2) { return owArtCv('tree' + id + v, 16, 20, (px, w, h) => { const R = k => wwHash(v * 7 + 3, k, 191), s = Math.round(R(1) * 2) - 1, tint = R(8) < 0.5 ? '#8a9a3a' : '#2a5a5a', tk = R(9) * 0.16, T = owTones(owMix(tr, tint, tk), owMix(tr2, tint, tk)), big = 0.85 + R(10) * 0.25;
  const bark = ['#3a2618', '#5a3a22', '#7a5230']; for (let y = 13; y < 20; y++) for (let x = 7; x < 9; x++) px[y * w + x] = x === 7 ? bark[2] : bark[1]; px[19 * w + 6] = bark[0]; px[19 * w + 9] = bark[0]; px[16 * w + 8] = bark[0];
  const clumps = [[8 + s, 4.5 + R(2) + (1 - big) * 6, (4 + R(3)) * big, 3.8 * big], [8 + s, 8 + (1 - big) * 4, 7 * big, 5.6 * big], [4 + s, 10.5, (4.2 + R(4)) * big, 3.6], [12 + s, 10.5, (4.2 + R(5)) * big, 3.6]]; if (R(6) > 0.5) clumps.push([8 + s + (R(7) > 0.5 ? 2 : -2), 12, 4, 3]);
  for (const [cx, cy, rx, ry] of clumps.sort((a, b) => a[1] - b[1])) owBall(px, w, h, cx, cy, rx, ry, T, v * 13, false); }); }
// a pine with snow on each tier (the Frostfang Heights), 16 x 20
function owPineArt(id, v, tr, tr2, snow) { return owArtCv('pine' + id + v + (snow ? 's' : ''), 16, 20, (px, w, h) => { const T = owTones(tr, tr2), top = 1 + Math.round(wwHash(v, 1, 5) * 2);
  for (let y = 16; y < 20; y++) { px[y * w + 7] = '#6a4a30'; px[y * w + 8] = '#4a3020'; }
  const tiers = [[top, 4, 3], [top + 4, 6, 4], [top + 8, 7.5, 5]];
  for (const [y0, half, tall] of tiers) for (let y = y0; y < y0 + tall + 1; y++) { const k = (y - y0 + 1) / (tall + 1), hw = Math.max(0.6, half * k); for (let x = 0; x < w; x++) { const dx = x + 0.5 - 8; if (Math.abs(dx) > hw) continue;
      const side = dx / hw, n = wwHash(x + v, y, 9); let t = side < -0.35 ? 2 : side < 0.35 ? 1 : 0; if (y === y0 + tall) t = 0; if (n < 0.12 && t < 2) t++;
      px[y * w + x] = snow && (y === y0 || (y === y0 + 1 && Math.abs(dx) < hw - 1.5 && n > 0.4)) ? (side < 0.3 ? '#f4faff' : '#c8d8ec') : T[t]; } } }); }
// a boulder or two (the rocky lands), 16 x 18 (2 pixels into the tile above)
function owRockArt(id, v, c, c2) { return owArtCv('rock' + id + v, 16, 18, (px, w, h) => { const T = [owMix(townShade(c, -0.4), '#22203a', 0.25), c, c2, owMix(townShade(c2, 0.25), '#fff0d0', 0.15)], R = k => wwHash(v * 5 + 1, k, 61);
  const big = [7 + R(1) * 2, 11.5, 6.5, 5.2], small = R(2) > 0.4 ? [R(3) > 0.5 ? 13 : 3, 14.5, 3, 2.6] : null; owBall(px, w, h, ...big, T, v * 11, false); if (small) owBall(px, w, h, ...small, T, v * 17 + 3, false);
  for (let k = 0; k < 2; k++) { const x0 = Math.floor(4 + R(4 + k) * 7), y0 = Math.floor(9 + R(6 + k) * 4); for (let j = 0; j < 3; j++) { const i = (y0 + j) * w + x0 + (j > 1 ? 1 : 0); if (px[i]) px[i] = T[0]; } } }); }   // cracks
// soft patches of lighter and darker ground, from a value noise four tiles across, in 4-pixel blocks (runs of one tone drawn as one rect)
function owNoise(x, y) { const X = Math.floor(x / 4), Y = Math.floor(y / 4), fx = x / 4 - X, fy = y / 4 - Y, s = t => t * t * (3 - 2 * t), a = wwHash(X, Y, 31), b = wwHash(X + 1, Y, 31), c = wwHash(X, Y + 1, 31), d = wwHash(X + 1, Y + 1, 31);
  return a + (b - a) * s(fx) + (c - a) * s(fy) + (a - b - c + d) * s(fx) * s(fy); }
function owDrawTile(ctx, G, st, x, y, px, py, ts) {
  const t = owTile(G, x, y), R = k => wwHash(x, y, k), rect = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(px + a, py + b, w, hh); };
  if (G.dg) return owDrawDgTile(ctx, G, st, t, x, y, px, py, ts, R, rect);
  if (G.inside) return owDrawRoomTile(ctx, G, st, t, x, y, px, py, ts, R, rect);   // v0.99.154 inside a building (src/95-open-world-towns.js)
  const reg = G.regAt ? { id: G.regAt(x, y) } : wwRegionAt(x, y), id = reg.id,   // v0.99.164 G.regAt: a map of its own (Alexandria Town, the Wilds trail) picks its land's look
    P = OW_PAL[id] || OW_PAL.X, nb = (a, b) => owTile(G, x + a, y + b), sh = townShade, odd = (x + y) % 2;
  if (OW_FACES.includes(t) && G.W && G.W.hgt) return owDrawFace(ctx, G, x, y, px, py, t, ts, P, R);   // v0.99.169 a cliff, stairs, a waterfall or a bank (src/95-open-world-height.js)
  const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // a line along each side where the neighbour is not one of these (d: how deep), and the corners of a field rounded off
  const edge = (same, c, d, top) => sides.forEach(([a, b], k) => { if (same.includes(nb(a, b))) return; const n = k === 0 && top ? top : d; if (k === 0) rect(c, 0, 0, 16, n); else if (k === 1) rect(c, 16 - n, 0, n, 16); else if (k === 2) rect(c, 0, 16 - n, 16, n); else rect(c, 0, 0, n, 16); });
  const round = (same, c) => { const out = (a, b) => !same.includes(nb(a, b)); for (const [a, b, cx, cy] of [[-1, -1, 0, 0], [1, -1, 13, 0], [-1, 1, 0, 13], [1, 1, 13, 13]]) if (out(a, 0) && out(0, b)) { rect(c, cx, cy, 3, 3); rect(c, a < 0 ? 0 : 11, b < 0 ? 0 : 15, 5, 1); rect(c, a < 0 ? 0 : 15, b < 0 ? 0 : 11, 1, 5); } };
  const ground = c => { c = c || P.g; rect(c, 0, 0, 16, 16);
    { const lo = sh(c, -0.055), hi = sh(c, 0.05); for (let j = 0; j < 4; j++) { let run = null, from = 0; for (let i = 0; i <= 4; i++) { let tone = null; if (i < 4) { const n = owNoise(x + (i + 0.5) / 4, y + (j + 0.5) / 4) + (wwHash(x * 4 + i, y * 4 + j, 5) - 0.5) * 0.16; tone = n < 0.36 ? lo : n > 0.64 ? hi : null; }
      if (tone !== run) { if (run) rect(run, from * 4, j * 4, (i - from) * 4, 4); run = tone; from = i; } } } }   // v0.99.167 soft patches
    if (R(50) < 0.3) { const a = 2 + Math.floor(R(51) * 11), b = 3 + Math.floor(R(52) * 9); rect(sh(c, -0.14), a, b + 1, 1, 2); rect(sh(c, 0.12), a + 1, b, 1, 3); rect(sh(c, -0.08), a + 2, b + 1, 1, 2); }   // a few blades
    if (odd) { rect(sh(c, -0.07), 3, 4, 3, 1); rect(sh(c, 0.1), 11, 11, 2, 1); } else { rect(sh(c, 0.1), 9, 3, 2, 1); rect(sh(c, -0.07), 4, 12, 3, 1); } };
  const water = () => { rect(P.wa, 0, 0, 16, 16);
    if (id === 'F') { rect(sh(P.wa, 0.18), odd ? 2 : 8, 4, 6, 1); rect(P.wa2, odd ? 9 : 3, 11, 4, 1); }   // ice
    else if (id === 'Z') { for (let k = 0; k < 2; k++) { const tw = Math.floor(ts / 500 + R(7 + k) * 5) % 5; if (tw) rect(tw === 1 ? '#ffffff' : P.wa2, Math.floor(R(10 + k) * 15), Math.floor(R(20 + k) * 15), 1, 1); } }   // the void, with stars
    else { const w = Math.floor(ts / 500 + (x + y * 2) / 2) % 4; if (w < 2) { rect(P.wa2, 2 + w * 2, 5, 5, 1); rect(P.wa2, 9 - w, 11, 4, 1); } }
    edge(OW_WATERY, sh(id === 'Z' ? P.g : P.g, -0.3), 1, 3); };
  const road = () => { rect(P.road, 0, 0, 16, 16); rect(sh(P.road, -0.13), odd ? 3 : 10, 5, 2, 1); rect(sh(P.road, 0.12), odd ? 10 : 4, 11, 2, 1); edge(OW_ROADY + 'D', sh(P.road, -0.22), 1); };
  const stone = (c, a, b, w, hh) => { rect(c, a, b, w, hh); rect(sh(c, 0.25), a, b, w, 1); rect(sh(c, -0.3), a, b + hh - 1, w, 1); };
  const open = 'vioxgsbIr'.includes(t) && wwOpen(st, t);
  const sprite = (cv, big) => { const bob = Math.floor(Math.abs(Math.sin(ts / 400 + x)) * 2); rect('#00000040', 3, 13, 10, 3); if (big) ctx.drawImage(cv, px - 4, py - 8 - bob, 24, 24); else if (cv.ss) hero2Put(ctx, cv, px + HERO2_DX, py + HERO2_DY); else ctx.drawImage(cv, px, py - 1, 16, 16); };   // v0.99.166 the new figure: 18 x 21, feet on the tile's foot
  switch (t) {
    case '.': ground(); return;
    case '*': ground(); for (const [a, b, c] of [[3, 3, '#ffd447'], [11, 4, '#ff8ab8'], [6, 10, '#fff4d6'], [12, 12, '#b48aff']]) { rect(c, a - 1, b, 3, 1); rect(c, a, b - 1, 1, 3); rect('#3a7a2a', a, b + 2, 1, 2); } return;
    case ',': {
      rect(P.w, 0, 0, 16, 16);
      if (id === 'K') { rect(sh(P.w, 0.12), odd ? 1 : 5, 4, 9, 1); rect(sh(P.w, -0.12), odd ? 2 : 6, 5, 8, 1); rect(sh(P.w, 0.12), odd ? 7 : 2, 11, 8, 1); rect(sh(P.w, -0.12), odd ? 8 : 3, 12, 7, 1); }   // v0.99.154 dunes
      else if (id === 'W' || id === 'O') for (let k = 0; k < 4; k++) { rect(sh(P.w, -0.25), 1 + k * 4, 4, 1, 12); rect(P.tuft, k * 4, 1 + (k % 2), 3, 4); rect(sh(P.tuft, -0.18), 1 + k * 4, 1 + (k % 2), 1, 4); }   // rows of wheat
      else if (id === 'F') { rect(P.tuft, odd ? 1 : 7, 3, 7, 2); rect(sh(P.w, -0.14), odd ? 1 : 7, 5, 7, 1); rect(P.tuft, odd ? 8 : 2, 10, 6, 2); rect(sh(P.w, -0.14), odd ? 8 : 2, 12, 6, 1); }   // drifts of snow
      else if (id === 'A') { rect('#5a5048', 2, 3, 5, 3); rect(P.tuft, 3, 4, 2, 1); rect('#5a5048', 9, 9, 4, 4); rect(P.w, 10, 10, 2, 2); rect('#b8b4ac', odd ? 10 : 3, odd ? 3 : 11, 3, 1); }   // scrap
      else if (id === 'Z') { const gl = Math.floor(ts / 400 + x) % 3; for (const [a, b] of [[3, 4], [11, 3], [7, 10]]) { rect(P.tuft, a, b, 1, 4); rect(gl === a % 3 ? '#ffffff' : sh(P.tuft, 0.3), a, b, 1, 1); rect(sh(P.w, -0.25), a - 1, b + 4, 3, 1); } }   // shards
      else { const d = sh(P.w, -0.25), dk = sh(P.w, -0.4), lt = sh(P.tuft, 0.25); for (let k = 0; k < 4; k++) { const a = 1 + Math.floor(R(30 + k) * 13), b = 1 + Math.floor(R(40 + k) * 8), tall = 4 + Math.floor(R(45 + k) * 3);   // v0.99.167 tufts here and there, of different heights (in rows before)
        rect(dk, a - 1, b + tall - 1, 4, 1); rect(d, a - 1, b + 2, 1, tall - 2); rect(P.tuft, a, b, 1, tall); rect(lt, a, b, 1, 1); rect(sh(P.tuft, -0.12), a + 1, b + 1, 1, tall - 1); if (a < 14) rect(d, a + 2, b + 3, 1, tall - 3); } }
      round(',', P.g); edge(',', sh(P.w, -0.2), 1); return; }
    case '=': road(); return;
    case 'E': road(); rect('#5a3a24', 6, 3, 4, 8); rect('#5a3a24', 4, 9, 8, 2); rect('#fff4d6', 7, 12, 2, 2); return;
    case '_': { const c = id === 'X' ? '#a8a4b4' : sh(P.road, 0.05); rect(c, 0, 0, 16, 16); rect(sh(c, -0.16), 0, 15, 16, 1); rect(sh(c, -0.16), 15, 0, 1, 16); rect(sh(c, 0.14), 0, 0, 15, 1); return; }
    case '~': water(); return;
    case 'z': { water(); if (owStill()) { rect('#ffffff80', 4, 8, 8, 1); return; }   // v0.99.155 a fishing spot: rings spread where the fish are rising, and now and then one jumps
      for (let k = 0; k < 2; k++) { const f = (ts / 1600 + k / 2 + R(3)) % 1, w = Math.round(2 + f * 10), a = (0.85 * (1 - f)).toFixed(2); rect(`rgba(255,255,255,${a})`, 8 - (w >> 1), 8, w, 1); rect(`rgba(255,255,255,${a})`, 8 - (w >> 2), 6, w >> 1, 1); rect(`rgba(255,255,255,${a})`, 8 - (w >> 2), 10, w >> 1, 1); }
      const j = (ts / 3000 + R(4)) % 1; if (j < 0.16) { const q = j / 0.16, fx = 3 + Math.round(q * 9), fy = 7 - Math.round(Math.sin(q * Math.PI) * 6); rect('#c8d8e8', fx, fy, 3, 2); rect('#8aa0b8', fx - 1, fy + (q < 0.5 ? 1 : 0), 1, 1); }
      return; }
    case 'B': { water(); const up = nb(-1, 0) === '~' || nb(1, 0) === '~', c = id === 'Z' ? P.road : id === 'A' || id === 'R' ? '#8a8480' : '#8a5a2a', d = sh(c, -0.28);
      rect(c, 0, 0, 16, 16); for (let k = 0; k < 4; k++) if (up) rect(d, 0, k * 4 + 3, 16, 1); else rect(d, k * 4 + 3, 0, 1, 16);
      for (const [a, b] of sides) if (nb(a, b) === '~') { if (b < 0) rect(sh(c, -0.5), 0, 0, 16, 2); if (b > 0) rect(sh(c, -0.5), 0, 14, 16, 2); if (a < 0) rect(sh(c, -0.5), 0, 0, 2, 16); if (a > 0) rect(sh(c, -0.5), 14, 0, 2, 16); } return; }
    case 'b': water(); if (open) { for (const [a, b] of [[1, 2], [8, 5], [3, 10]]) stone('#b8b0a0', a, b, 7, 4); } else if (nb(0, 1) !== 'b' || nb(0, -1) !== 'b') { rect('#6a4220', 1, 2, 5, 9); rect('#8a5a2a', 2, 3, 3, 7); rect('#4a2a14', 9, 6, 4, 2); } else rect('#4a2a14', 6, 7, 3, 2); return;
    case 's': water(); if (open) stone('#b8b0a0', 2, 3, 12, 10); else { rect(sh(P.wa, 0.16), 4, 5, 8, 6); rect(sh(P.wa, 0.26), 5, 6, 4, 1); } return;
    case 'T': case 'h': {
      const wood = OW_TREEY.includes(nb(0, 1)) && OW_TREEY.includes(nb(0, -1)); ground(id === 'U' || id === 'Z' ? P.g : sh(P.g, wood ? -0.3 : -0.14));
      if (id === 'K' || id === 'Q') { rect('#8a6a3a', 7, 6, 2, 10); rect(sh('#8a6a3a', 0.2), 7, 6, 1, 10); rect(P.tr, 2, 2, 12, 3); rect(P.tr2, 4, 1, 8, 2); rect(P.tr, 1, 4, 3, 3); rect(P.tr, 12, 4, 3, 3); rect('#6a4a2a', 6, 5, 4, 2); if (id === 'K') rect('#c8a050', 3, 14, 10, 2); }   // v0.99.154 palms
      else if (id === 'R' || id === 'P') ctx.drawImage(owRockArt(id, Math.floor(R(1) * 5), P.tr, P.tr2), px, py - 2);   // v0.99.167 rounded boulders
      else if (id === 'A') { rect(P.tr, 1, 7, 14, 8); rect(P.tr2, 3, 3, 8, 6); rect('#c87a4a', 9, 8, 4, 3); rect('#b8b4ac', 4, 5, 3, 2); rect(sh(P.tr, -0.3), 1, 14, 14, 1); }
      else if (id === 'Z') { rect(P.tr, 3, 6, 10, 10); rect(P.tr2, 5, 1, 6, 12); rect(sh(P.tr2, 0.35), 6, 2, 2, 8); }
      else if (id === 'B' || id === 'M') { rect('#221c1a', 7, 4, 3, 12); rect('#221c1a', 3, 6, 4, 2); rect('#221c1a', 10, 8, 4, 1); rect('#221c1a', 3, 2, 1, 4); rect('#221c1a', 13, 5, 1, 3); rect(P.tr2, 1, 14, 14, 2); }
      else if (id === 'U') { rect('#7a5228', 7, 6, 2, 10); rect(P.tr2, 2, 3, 12, 3); rect(P.tr, 4, 1, 8, 3); rect(P.tr, 1, 5, 3, 2); rect(P.tr, 12, 5, 3, 2); }
      else if (id === 'F') ctx.drawImage(owPineArt(id, Math.floor(R(1) * 4), P.tr, P.tr2, true), px, py - 4);   // v0.99.167 pines with snow on each tier
      else ctx.drawImage(owTreeArt(id, Math.floor(R(1) * 10), P.tr, P.tr2), px, py - 4);   // v0.99.167 a crown of shaded clumps, into the tile above
      if (t === 'h') { rect(sh(P.g, -0.45), 5, 10, 6, 6); rect(sh(P.g, -0.2), 6, 14, 4, 2); } return; }   // a way between the trunks, if you look closely
    case 'S': ground(); rect('#5a3a1a', 7, 8, 2, 8); rect('#a0703c', 2, 2, 12, 6); rect('#7a5228', 2, 7, 12, 1); rect('#f4e3b0', 4, 4, 8, 1); return;
    case 'f': { ground(); const c = id === 'B' ? '#4a4450' : id === 'X' || id === 'W' ? '#8a5a2a' : '#6a5a4a', l = 'f'.includes(nb(-1, 0)), r = 'f'.includes(nb(1, 0)), v = nb(0, -1) === 'f' || nb(0, 1) === 'f';
      if (l || r || !v) { rect(c, l ? 0 : 6, 6, (r ? 16 : 10) - (l ? 0 : 6), 2); rect(c, l ? 0 : 6, 11, (r ? 16 : 10) - (l ? 0 : 6), 2); } if (v) { rect(c, 7, nb(0, -1) === 'f' ? 0 : 6, 2, nb(0, 1) === 'f' ? 16 : 10); } rect(sh(c, 0.2), 6, 3, 4, 12); rect(sh(c, -0.3), 6, 14, 4, 1); return; }
    case 'n': ground(); rect('#7a7a86', 4, 5, 8, 10); rect('#9a9aa6', 5, 3, 6, 3); rect('#4a4a56', 7, 6, 2, 5); rect('#4a4a56', 6, 7, 4, 1); rect(sh(P.g, -0.25), 3, 14, 10, 2); return;
    case 'p': { if ('_='.includes(nb(1, 0)) || '_='.includes(nb(-1, 0))) { const c = id === 'X' ? '#a8a4b4' : sh(P.road, 0.05); rect(c, 0, 0, 16, 16); } else ground(); const c = (OW_DG_PAL[id] || OW_DG_PAL.W).p; rect(sh(c, -0.2), 3, 12, 10, 4); rect(c, 4, 1, 8, 12); rect(sh(c, 0.25), 5, 1, 2, 11); rect(sh(c, -0.2), 3, 1, 10, 2); return; }
    case 'K': { const c = (OW_DG_PAL[id] || OW_DG_PAL.W).wall, up = nb(0, -1) === 'K'; rect(c, 0, 0, 16, 16); for (let k = 0; k < 4; k++) { rect(sh(c, -0.22), 0, k * 4 + 3, 16, 1); rect(sh(c, -0.22), ((k + x) % 2) * 8 + 3, k * 4, 1, 3); } if (!up) { rect(sh(c, 0.3), 0, 0, 16, 3); rect(sh(c, -0.3), 3, 0, 2, 2); rect(sh(c, -0.3), 11, 0, 2, 2); } return; }
    case 'D': { const c = (OW_DG_PAL[id] || OW_DG_PAL.W).wall, done = st.bosses.includes(id); rect(c, 0, 0, 16, 16); rect(sh(c, 0.3), 2, 1, 12, 15); rect('#141018', 4, 3, 8, 13); rect('#2a2430', 5, 5, 6, 11); rect(done ? '#5ad04a' : '#ffd447', 7, 9, 2, 2); return; }
    case 'C': ground(); rect('#a83a3a', 2, 4, 12, 11); rect('#c85a4a', 4, 2, 8, 3); rect('#3a1a14', 7, 8, 3, 7); return;
    case 'F': { ground(); rect('#5a3a24', 3, 12, 10, 2); const f = Math.floor(ts / 160) % 2; rect('#ff8a3a', 5, 7 + f, 6, 5 - f); rect('#ffd447', 7, 5 + f, 2, 5); return; }
    case 'V': { ground(); const dry = (st.revived || []).includes(id), f = Math.floor(ts / 300) % 3; rect('#7a7a86', 2, 6, 12, 9); rect('#9a9aa6', 3, 5, 10, 2); rect(dry ? '#4a4a56' : '#3f9fe0', 4, 7, 8, 5); if (!dry) { rect('#bfe8ff', 5 + f * 2, 8, 2, 1); rect('#e8fbff', 7, 2 + f, 2, 2); } return; }
    case 'Y': { ground(); const on = owWays(st).includes(id), p = Math.floor(ts / 250) % 4; rect('#5a5664', 2, 12, 12, 4); rect('#7a7686', 4, 1, 8, 12); rect('#9a96a6', 5, 1, 2, 11); rect(on ? (p < 2 ? '#8ff0ff' : '#4ac0e8') : '#4a4654', 7, 4, 2, 2); rect(on ? (p > 1 ? '#8ff0ff' : '#4ac0e8') : '#4a4654', 7, 8, 2, 2); return; }
    case 'N': { ground(); const who = G.W.npcs[x + ',' + y]; sprite(who ? owFolk(who.name, id, ts, x, y) : owPerson(id)); owDrawQuestMark(ctx, px, py, owQuestMark(who, id, st), ts); return; }   // v0.99.154 each person their own look (src/95-open-world-towns.js)
    case '$': { ground(); const got = (st.caches || []).includes(G.W.caches[x + ',' + y]); rect('#3a2410', 2, 6, 12, 9); rect(got ? '#2a1a0a' : '#a0703c', 3, 7, 10, 7); if (got) rect('#a0703c', 2, 3, 12, 3); else { rect('#c8904c', 3, 7, 10, 2); rect('#ffd447', 7, 9, 2, 3); } return; }
    case 'L': { ground(); const who = G.W.legends[x + ',' + y]; if (!(st.legends || []).includes(who)) sprite(owSprite(WW_LANDS[who].legend.name), true); return; }
    case 'H': { const c = '#a8a4b4'; rect(c, 0, 0, 16, 16); rect('#8a8a96', 2, 6, 12, 10); rect('#b8b8c4', 3, 4, 10, 3); WW_FIVE.forEach((k, i) => rect(st.bosses.includes(k) ? ({ W: '#fff4d6', U: '#5a9ae0', B: '#9a7ac0', R: '#ff6a3a', G: '#5ad04a' })[k] : '#3a3a44', 3 + i * 2, 9, 2, 2)); return; }
    // the ways that open later, shut and open
    case 'v': ground(); if (open) { rect('#2f5a24', 0, 10, 2, 6); rect('#2f5a24', 14, 10, 2, 6); } else { rect('#2f5a24', 0, 2, 16, 14); for (let k = 0; k < 4; k++) { rect('#5a8a3a', k * 4, 3 + (k % 2) * 5, 3, 2); rect('#d23a5a', k * 4 + 2, 9 - (k % 2) * 4, 1, 1); rect('#1f3a18', k * 4 + 1, 7, 1, 8); } } return;
    case 'i': road(); if (!open) { rect('#a8d8f0', 0, 0, 16, 16); rect('#e8f8ff', 2, 1, 3, 12); rect('#e8f8ff', 10, 4, 2, 10); rect('#6fa8cc', 7, 0, 1, 16); rect('#6fa8cc', 0, 14, 16, 2); } else { rect('#cfeaf8', 0, 12, 3, 4); rect('#cfeaf8', 13, 13, 3, 3); } return;
    case 'o': ground(); if (open) { rect(P.tr, 1, 12, 4, 3); rect(P.tr2, 11, 13, 4, 2); } else { rect(P.tr, 0, 2, 16, 14); rect(P.tr2, 2, 1, 12, 6); rect('#1c1410', 7, 2, 1, 5); rect('#1c1410', 8, 6, 1, 4); rect('#1c1410', 6, 9, 1, 6); rect('#1c1410', 9, 9, 4, 1); } return;
    case 'x': ground(); if (!open) { const f = Math.floor(ts / 300) % 3; rect('#0c0a14', 0, 0, 16, 16); rect('#2a2040', 2 + f * 2, 3, 6, 1); rect('#2a2040', 8 - f * 2, 9, 6, 1); rect('#3a2c58', 4 + f, 13, 5, 1); } return;
    case 'g': ground(); rect('#5a5664', 0, 1, 3, 15); rect('#5a5664', 13, 1, 3, 15); rect('#7a7686', 0, 0, 16, 2); if (!open) { for (let k = 0; k < 4; k++) rect('#2a2632', 4 + k * 2, 2, 1, 14); rect('#2a2632', 3, 8, 10, 1); rect('#9a7ac0', 7, 7, 2, 3); } return;
    case 'I': road(); if (!open) { rect('#4a4650', 0, 0, 16, 16); for (let k = 0; k < 4; k++) rect('#7a7684', k * 4 + 1, 0, 2, 16); rect('#2a2630', 0, 7, 16, 2); WW_FIVE.slice(0, 2).forEach((k, i) => rect(owEmblems(st) > i + (nb(-1, 0) === 'I' ? 2 : 0) ? '#ffd447' : '#1c1830', 4 + i * 6, 6, 3, 4)); } else if (nb(-1, 0) !== 'I') rect('#4a4650', 0, 0, 2, 16); else rect('#4a4650', 14, 0, 2, 16); return;
    case 'r': road(); if (!open) { const f = Math.floor(ts / 180) % 4; rect('#1a1438', 0, 0, 16, 16); rect('#6a4ad0', (f * 4 + 2) % 16, 0, 2, 16); rect('#b48aff', (f * 4 + 8) % 16, 2, 1, 12); } else rect('#b48aff', 0, 7, 16, 1); return;
    default: if (!owDrawTownTile(ctx, G, st, t, x, y, px, py, ts, { rect, ground, water, P, id, nb, sh })) ground();   // v0.99.154 the towns (src/95-open-world-towns.js)
  }
}
const OW_FOLK = new Map();
function owPerson(id) { if (!OW_FOLK.has(id)) OW_FOLK.set(id, wildsSpriteCv({ name: 'person', ty: 'Creature — Human', col: [{ G: 'G', R: 'R', W: 'W', B: 'B', U: 'U', F: 'U', A: 'R', Z: 'B', J: 'W', O: 'G', Q: 'U', P: 'R', M: 'B', K: 'R' }[id] || 'W'] })); return OW_FOLK.get(id); }
// ================================================================ waystones and the Map
// the waystones you can travel to: the Crossroads' always, the others once touched
const owWays = st => ['X'].concat((st.ways || []).filter(id => id !== 'X'));
function owWayDlg(id) {
  const st = owState(), isNew = !owWays(st).includes(id);
  if (isNew) { st.ways.push(id); owSave(st); owSay(`The waystone lights up: you can travel to ${wwLand(id).name.replace(/^The /, 'the ')} from any other waystone, or from the camp.`); }
  owMapDlg(true);
}
// next to a land's waystone, on a tile you can stand on
function owWaySpot(id) { const [x, y] = wwWorld().ways[id], st = owState(), G = owGrid(Object.assign({}, st, { dg: null })); for (const [a, b] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) if (!owSolid(G, st, x + a, y + b) && owTile(G, x + a, y + b) !== ',') return [x + a, y + b]; return [x, y + 1]; }
function owTravel(id) {
  const st = owState(); if (!owWays(st).includes(id) || st.dg || st.room || wildsDuel) return false;
  owStop(); const s = owState(); [s.x, s.y] = owWaySpot(id); s.dir = 'down'; s.safe = 0; if (!s.seen.includes(id)) s.seen.push(id); owSave(s); owView(); owSay(`You step out by the waystone in ${wwLand(id).name.replace(/^The /, 'the ')}.`); return true;
}
// what is left to do in a land, in a few words
function owLandLine(st, reg) {
  const L = WW_LANDS[reg.id], out = []; if (reg.town) out.push(`the town of ${reg.town} (${reg.plane})`); if (WILDS_DUNGEONS[reg.id]) out.push(`${WILDS_DUNGEONS[reg.id].name}: ${st.bosses.includes(reg.id) ? 'beaten' : 'not beaten yet'}`);
  if (reg.id === 'X') out.push(`Shrine: ${st.bosses.includes('S') ? 'the Spirit Dragon is beaten' : `${owEmblems(st)} of 5 emblems`}`);
  const keys = Object.keys(L.caches || {}); if (keys.length) out.push(`chests ${keys.filter(k => st.caches.includes(reg.id + k)).length} of ${keys.length}`);
  if (L.legend) out.push(st.legends.includes(reg.id) ? `${L.legend.name} joined you` : 'a legend still waits');
  for (const b of st.hunts) if (b.on && owHuntOf(b.n).land === reg.id) out.push(`bounty: ${b.n}${owHuntOf(b.n).night ? ' (comes out at night)' : ''}`); return out.join(' · ');
}
function owMapCanvas(st) {
  const k = 4, cv = h('canvas', { class: 'ow-mapcv', width: WW_W * k, height: WW_H * k, 'aria-label': 'Map of the Open World' }), ctx = cv.getContext('2d'), W = wwWorld(), at = owRun && !st.dg && !st.room ? [owRun.x, owRun.y] : owOutside(st);
  for (let y = 0; y < WW_H; y++) for (let x = 0; x < WW_W; x++) { const reg = wwRegionAt(x, y), P = OW_PAL[reg.id], t = W.g[y][x]; let c = P.g;
    if (!st.seen.includes(reg.id)) c = (Math.floor(x / 3) + Math.floor(y / 3)) % 2 ? '#17132a' : '#1c1830';
    else if (OW_FACES.includes(t)) c = t === '|' ? P.wa2 : t === '/' ? P.road : townShade((OW_HGT_STYLE[reg.id] || {}).stone || '#6e6252', t === ')' ? 0.1 : -0.2);   // v0.99.169
    else if ('~sbz'.includes(t)) c = t === 'z' ? '#8fd0ff' : P.wa; else if ('=EB_Ir'.includes(t)) c = t === 'B' ? '#8a5a2a' : P.road; else if ('Th'.includes(t)) c = P.tr; else if (t === ',') c = P.w; else if (t === 'K' || t === 'D') c = (OW_DG_PAL[reg.id] || OW_DG_PAL.W).wall; else if ('viogx'.includes(t) && !wwOpen(st, t)) c = P.tr; else if ('Rd'.includes(t)) c = (OW_TOWN[reg.id] || OW_TOWN.J).roof; else if ('qwlmc'.includes(t)) c = sh2(P.road, -0.1); else if (t === 'j') c = P.wa;
    ctx.fillStyle = c; ctx.fillRect(x * k, y * k, k, k); }
  const mark = (x, y, c, n) => { n = n || 8; ctx.fillStyle = '#000'; ctx.fillRect(x * k + 2 - n / 2 - 1, y * k + 2 - n / 2 - 1, n + 2, n + 2); ctx.fillStyle = c; ctx.fillRect(x * k + 2 - n / 2, y * k + 2 - n / 2, n, n); };
  for (const reg of WILDS_REGIONS) { if (!st.seen.includes(reg.id)) { ctx.fillStyle = '#6a5f94'; ctx.font = 'bold 28px monospace'; ctx.textAlign = 'center'; ctx.fillText('?', (reg.cell[0] + 0.5) * WW_RW * k, (reg.cell[1] + 0.5) * WW_RH * k + 10); continue; }
    if (W.doors[reg.id]) mark(...W.doors[reg.id], st.bosses.includes(reg.id) ? '#5ad04a' : '#ffd447'); if (owWays(st).includes(reg.id)) mark(...W.ways[reg.id], '#8ff0ff'); }
  mark(WW_CAMP[0] - 1, WW_CAMP[1], '#ff8a3a');
  { const cx = (WW_RW * 1.5) * k, cy = (WW_RH * 3.5) * k; ctx.fillStyle = '#e8e0d0'; ctx.fillRect(cx - 14, cy - 6, 28, 14); ctx.fillStyle = '#c84a3a'; for (const dx of [-14, -4, 6]) ctx.fillRect(cx + dx, cy - 12, 8, 6); ctx.fillStyle = '#6a4a2a'; ctx.fillRect(cx - 3, cy + 1, 6, 7);   // v0.99.154 Alexandria, south of the Crossroads
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px monospace'; ctx.textAlign = 'center'; ctx.fillText('Alexandria', cx, cy + 26); }
  for (const b of st.hunts) if (b.on) { mark(b.x, b.y, '#ff9af0', 12); ctx.fillStyle = '#000'; ctx.fillRect(b.x * k + 1, b.y * k - 2, 2, 5); ctx.fillRect(b.x * k + 1, b.y * k + 5, 2, 2); }   // a bounty you took: a pink mark with a !
  mark(at[0], at[1], '#ff3a5a', 10); return cv;
}
// travel: opened at a waystone or the camp, so each waystone you touched has a button
function owMapDlg(travel) {
  travel = travel === true; const st = owState(); if (owRun && !st.dg && !st.room) { st.x = owRun.x; st.y = owRun.y; } const here = st.dg ? '' : owHereLand(st), ways = owWays(st);
  const key = h('div', { class: 'ow-mapkey' }, ...[['#ff3a5a', 'you'], ['#ff8a3a', 'the camp'], ['#8ff0ff', 'a waystone'], ['#ffd447', 'a dungeon'], ['#5ad04a', 'a beaten dungeon']].concat(st.hunts.some(b => b.on) ? [['#ff9af0', 'a bounty']] : []).map(([c, t]) => h('span', null, h('i', { style: `background:${c}` }), t)));
  const rows = WILDS_REGIONS.filter(r => st.seen.includes(r.id) || r.opens || r.tier).slice().sort((a, b) => a.tier - b.tier).map(r => { const seen = st.seen.includes(r.id);
    return h('div', { class: 'ow-land' + (seen ? '' : ' unseen') + (r.id === here ? ' here' : '') }, h('div', null, h('b', { text: seen || r.colour ? r.name : 'A land you have not seen' }), r.tier ? h('span', { class: 'ow-stars', text: seen || r.colour ? WW_STARS(r.tier) : '' }) : null, h('p', { text: seen ? owLandLine(st, r) : r.opens ? `Opens ${r.opens}.` : 'Not seen yet.' })),
      travel && ways.includes(r.id) ? h('button', { class: 'town-btn ow-go', text: r.id === here ? 'You are here' : 'Travel', disabled: r.id === here, 'aria-label': `Travel to ${r.name}`, onclick: () => { const d = document.querySelector('#wildsRoot .town-dlg'); if (d) d.remove(); owTravel(r.id); } }) : null); });
  const gifts = WW_FIVE.filter(id => st.bosses.includes(id)).map(id => `${WW_GIFTS[id].name}: ${WW_GIFTS[id].text}`);
  const dlg = wildsDialog(travel ? 'Travel by waystone' : 'Map', [travel ? (ways.length > 1 ? 'Choose a waystone you have touched.' : 'Touch the waystone in another land, and you can travel there from here.') : 'To travel, open the map at a waystone or at the camp.', `${owTimeText(st)}. ${owTimeNext(st)}`, gifts.length ? `Your emblems: ${gifts.join('; ')}.` : '', owBeastMapLine(st)].filter(Boolean), [], h('div', { class: 'ow-mapbox' }, h('div', { class: 'ow-mapwrap' }, owMapCanvas(st), key), h('div', { class: 'ow-lands' }, ...rows)));
  if (dlg) dlg.classList.add('ow-mapdlg'); return dlg;
}
