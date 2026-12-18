// ---- v0.99.163 Light over the Open World (the owner: "a slightly more detailed almost HD-2D style, with better shadows, particle effects, lighting";
// after the example: "the shadows need a little more pixilation ... Those shadows look like ovals. Let's put a lot of effort into the shadowing").
// Two parts, both only outdoors in the Open World (a dungeon or a room gets the glow and colour only):
// 1. Pixel shadows, drawn into the map's own canvas (so they have its big pixels) after the ground and before anyone walking on it. Every
//    house, tree, well, waystone, lamp, sign, stall and statue casts the shadow of its own shape: its silhouette is found by drawing its tile and
//    the bare ground under it and keeping the pixels that differ; each pixel's height is how far it stands above the object's foot in its column;
//    the shadow is that silhouette laid on the ground, flipped, squashed and leaning away from the sun. The sun moves through the day: shadows fall
//    to the west in the morning, short at noon, long to the east at dusk, and faint under the moon. A shadow has a lighter rim, a dark contact
//    line where the object meets the ground, and never darkens the object itself. You cast one too. Computed once for each 16 x 16 tiles and each
//    step of the sun, then reused.
// 2. A light layer over the map at the screen's full resolution: soft cloud shadows, a gentle glow on bright things, warm light from the sun's
//    side and soft shafts of light, glints on water, drifting motes, falling leaves and fireflies, the lamps, fires and your lantern lighting
//    the night smoothly, a slight blur at the top and bottom of the view, and colour grading.
// The Start menu's Lighting command picks Full, Simple (shadows, night lights and water glints only) or Off (the old look). Calm motion
// (Settings, Accessibility) or a system's reduced motion keeps the light still: no particles, flicker or glints. If the light layer is too
// slow on a device it eases itself to Simple for the session.
const OW_SH_CHUNK = 16, OW_SH_CAP = 26, OW_SH_TINT = [16, 22, 58];
const OW_SH = { masks: new Map(), imgs: new Map(), old: new Map(), key: '', hero: new Map() };
const OW_CASTERS = 'TthKSCHFVYNfn$RwlmqcdLDEp';   // the things standing on the ground (water, boats and fishing spots are left out)
// the solid things, by their height in pixels: they stand in three dimensions, so their sides and backs, though out of sight, cast shadow too
// (the owner). Their whole footprint is swept along the sun's way by their height. Everything else (lamps, signs, wells, statues, people) is thin,
// and casts the shape it shows.
const OW_VOLUME = { R: 22, d: 22, H: 24, K: 18, D: 18, T: 14, h: 14 };
const owLightMode = () => { const m = settings.owLight; return m === 'simple' || m === 'off' ? m : 'full'; };
const owLightLive = () => owLightMode() !== 'off';
const OW_LIGHT_NAMES = { full: 'Full', simple: 'Simple', off: 'Off' };
// the sun: f runs from 0 at dawn to 1 at dusk; sx and sy are how far a pixel of height 1 throws its shadow across and down
function owSun(clock) {
  let c = clock || 0; if (c >= OW_DAWN) c -= OW_DAY; const f = Math.max(0, Math.min(1, (c + 15) / (OW_NIGHT + 15))), low = Math.abs(f - 0.5) * 2;
  const step = Math.round(f * 24), g = step / 24, lo = Math.abs(g - 0.5) * 2;   // in 25 steps, so the shadows are reused
  return { f, step, sx: (g - 0.5) * 1.7, sy: 0.28 + 0.4 * lo, low };
}
// is this tile something standing on the ground?
function owCasts(G, st, x, y) {
  const t = owTile(G, x, y); if (OW_CASTERS.includes(t)) return true;
  if ('vioxgsbIr'.includes(t)) return !wwOpen(st, t) && 'vgIx'.includes(t);   // closed gates, vines and barriers; ice and water ways are flat
  return false;
}
// what the shadows depend on besides the map: what has opened, been taken or beaten, and the night (lamps and windows)
const owShadowKey = (st, G) => [G.dg || '', G.inside ? 'in' : '', (st.ways || []).join(), (st.revived || []).join(), (st.legends || []).join(), (st.bosses || []).join(), (st.caches || []).length, owIsNight(st) ? 1 : 0].join('|');
// the silhouettes of a chunk of 16 x 16 tiles: a mask of the standing pixels with a margin round it, and each pixel's height above its foot
function owShadowMask(G, st, ci, cj) {
  const k = ci + ',' + cj; if (OW_SH.masks.has(k)) return OW_SH.masks.get(k);
  const N = OW_SH_CHUNK, tx0 = ci * N - 2, ty0 = cj * N - 2, TW = N + 4, TH = N + 6, W = TW * TS, H = TH * TS;
  const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, real = mk(), later = mk(), bare = [mk(), mk(), mk()], ts = 0;
  const rc = real.getContext('2d'), lc = later.getContext('2d'), bc = bare.map(c => c.getContext('2d')), vol = new Uint8Array(W * H); let any = false;
  for (let y = ty0; y < ty0 + TH; y++) for (let x = tx0; x < tx0 + TW; x++) {
    if (x < 0 || y < 0 || x >= G.w || y >= G.h || !owCasts(G, st, x, y)) continue; any = true; const px = (x - tx0) * TS, py = (y - ty0) * TS, row = G.g[y], was = row[x];
    const vh = OW_VOLUME[owTile(G, x, y)] || 0; if (vh) for (let b = 0; b < TS; b++) vol.fill(vh, (py + b) * W + px, (py + b) * W + px + TS);
    try { owDrawTile(rc, G, st, x, y, px, py, ts); owDrawTile(lc, G, st, x, y, px, py, 1337); ['.', '_', '='].forEach((g, i) => { row[x] = g; owDrawTile(bc[i], G, st, x, y, px, py, ts); }); } catch (e) { /* drawn as far as it went */ } finally { row[x] = was; }
  }
  const m = any ? owMaskFrom(real, later, bare, vol, W, H) : { M: new Uint8Array(W * H), hgt: new Int16Array(W * H).fill(-1), vol, W, H };
  m.any = any; OW_SH.masks.set(k, m); if (OW_SH.masks.size > 48) OW_SH.masks.delete(OW_SH.masks.keys().next().value); return m;
}
// a mask of standing pixels from a picture drawn at two moments and the same place drawn bare (one or more kinds of ground). allow (optional): a
// Uint8Array of the pixels that may stand (the rest is ground, whatever it looks like)
function owMaskFrom(real, later, bare, vol, W, H, allow) {
  const M = new Uint8Array(W * H), hgt = new Int16Array(W * H).fill(-1);
  {
    const a = real.getContext('2d').getImageData(0, 0, W, H).data, a2 = later.getContext('2d').getImageData(0, 0, W, H).data, b = bare.map(c => c.getContext('2d').getImageData(0, 0, W, H).data);
    // a standing pixel: drawn the same at two moments (no smoke, flame or glow) and different from every kind of bare ground
    for (let i = 0, p = 0; i < M.length; i++, p += 4) { if ((allow && !allow[i]) || !a[p + 3] || a2[p] !== a[p] || a2[p + 1] !== a[p + 1] || a2[p + 2] !== a[p + 2]) continue; let same = false; for (const d of b) if (d[p] === a[p] && d[p + 1] === a[p + 1] && d[p + 2] === a[p + 2]) { same = true; break; } if (!same) M[i] = 1; }
    // from the bottom up: a pixel's height is how far above its foot it stands, the lowest standing pixel below it in its column, across gaps of up
    // to 6 pixels (a well's roof stands on its posts); a column that runs off the bottom has no foot here
    for (let x = 0; x < W; x++) { let foot = -1, gap = 0;
      for (let y = H - 1; y >= 0; y--) { const i = y * W + x; if (!M[i]) { if (foot >= 0 && ++gap > 6) foot = -1; continue; } gap = 0; if (foot < 0) foot = y === H - 1 ? 1e6 : y; const hh = foot - y; if (foot < 1e6 && hh <= OW_SH_CAP) hgt[i] = hh; } }
  }
  return { M, hgt, vol, W, H, any: true };
}
// lay the shadows on the ground: levels 1 rim, 2 shadow, 3 the contact line under a foot. m: mask, heights and volumes (W x H), into dst (dw x dh),
// whose (0, 0) is (ox, oy) in the mask. A solid thing's shadow falls on the ground and on thin things beside it, never on solid things (a wood's
// trees don't shade each other); a thin thing's shadow falls on the ground only
function owCastInto(m, W, H, sun, dst, dw, dh, ox, oy) {
  const { M, hgt, vol } = m;
  const put = (X, Y, lv, solid) => { const dx = X - ox, dy = Y - oy; if (dx < 0 || dy < 0 || dx >= dw || dy >= dh) return;
    if (X >= 0 && Y >= 0 && X < W && Y < H) { const q = Y * W + X; if (M[q] && (!solid || (vol && vol[q]))) return; } const j = dy * dw + dx; if (dst[j] < lv) dst[j] = lv; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (!M[i]) continue; const v = vol ? vol[i] : 0;
    if (v) { for (let t = 1; t <= v; t++) put(x + Math.round(t * sun.sx), y + Math.round(t * sun.sy), 2, true); if (!(y + 1 < H && M[i + W])) put(x, y + 1, 3, true); continue; }
    const hh = hgt[i]; if (hh < 0) continue; const foot = y + hh;
    put(x + Math.round(hh * sun.sx), foot + 1 + Math.round(hh * sun.sy), 2, false);
    if (hh === 0 && !(foot + 1 < H && M[(foot + 1) * W + x])) put(x, foot + 1, 3, false); }
  for (let y = 0; y < dh; y++) for (let x = 0; x < dw; x++) { const j = y * dw + x; if (dst[j] !== 2) continue;   // the rim: a shadow pixel beside bare ground
    const open = (a, b) => { if (a < 0 || b < 0 || a >= dw || b >= dh) return false; if (dst[b * dw + a]) return false; const X = a + ox, Y = b + oy; return !(X >= 0 && Y >= 0 && X < W && Y < H && M[Y * W + X]); };
    if (open(x - 1, y) || open(x + 1, y) || open(x, y - 1) || open(x, y + 1)) dst[j] = 1; }
}
const OW_SH_ALPHA = [0, 0.72, 1, 1.3];
function owLevelsCanvas(L, w, h) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const ctx = cv.getContext('2d'), im = ctx.createImageData(w, h), d = im.data;
  for (let j = 0; j < L.length; j++) if (L[j]) { const p = j * 4; d[p] = OW_SH_TINT[0]; d[p + 1] = OW_SH_TINT[1]; d[p + 2] = OW_SH_TINT[2]; d[p + 3] = Math.min(255, Math.round(OW_SH_ALPHA[L[j]] * 120)); }
  ctx.putImageData(im, 0, 0); return cv;
}
// a chunk's shadows for one step of the sun. budget: how many chunks may still be worked out this frame (one, so walking never stutters); while a
// chunk waits its turn, its shadows from the nearest step of the sun already worked out stand in
function owShadowChunk(G, st, ci, cj, sun, budget) {
  const k = ci + ',' + cj + ',' + sun.step; if (OW_SH.imgs.has(k)) return OW_SH.imgs.get(k);
  if (budget && budget.n <= 0) { for (const pool of [OW_SH.imgs, OW_SH.old]) for (let d = 0; d <= 24; d++) for (const s2 of d ? [sun.step - d, sun.step + d] : [sun.step]) { const k2 = ci + ',' + cj + ',' + s2; if (pool.has(k2)) return pool.get(k2); } return null; }
  if (budget) budget.n--;
  const m = owShadowMask(G, st, ci, cj), n = OW_SH_CHUNK * TS; let cv = null;
  if (m.any) { const L = new Uint8Array(n * n); owCastInto(m, m.W, m.H, sun, L, n, n, 2 * TS, 2 * TS); if (L.some(v => v)) cv = owLevelsCanvas(L, n, n); }
  OW_SH.imgs.set(k, cv); if (OW_SH.imgs.size > 96) OW_SH.imgs.delete(OW_SH.imgs.keys().next().value); return cv;
}
// how dark the shadows are: full by day, faint under the moon, none in a dungeon or a room
const owShadowAlpha = (st, G) => G.dg || G.inside ? 0 : 1 - owDark(st.clock) * 0.78;
// the map's shadows (from owDraw, after the ground and before anyone on it)
function owDrawShadows(ctx, r, st, ox, oy) {
  if (!owLightLive()) return; const G = r.G, a = owShadowAlpha(st, G); if (a <= 0.02) return;
  const key = owShadowKey(st, G); if (key !== OW_SH.key || OW_SH.G !== G) { OW_SH.old = OW_SH.G === G ? OW_SH.imgs : new Map(); OW_SH.key = key; OW_SH.G = G; OW_SH.masks.clear(); OW_SH.imgs = new Map(); }   // what was there stands in while the new shadows are worked out
  const sun = owSun(st.clock), n = OW_SH_CHUNK * TS, W = r.vw * TS, H = r.vh * TS, budget = { n: OW_SH.imgs.size || OW_SH.old.size ? 1 : 99 };   // the first time, all at once
  ctx.save(); ctx.globalAlpha = a; ctx.imageSmoothingEnabled = false;
  for (let cj = Math.floor(oy / n); cj <= Math.floor((oy + H) / n); cj++) for (let ci = Math.floor(ox / n); ci <= Math.floor((ox + W) / n); ci++) {
    if (ci < 0 || cj < 0 || ci * n >= G.w * TS || cj * n >= G.h * TS) continue; const cv = owShadowChunk(G, st, ci, cj, sun, budget); if (cv) ctx.drawImage(cv, ci * n - ox, cj * n - oy); }
  ctx.restore();
}
// the shadows of a still scene (Alexandria Town, the Wilds trail), worked out from the whole picture: make() gives { real, later, bare, vol, allow }.
// The mask is kept per key (what the scene shows), the shadows per key and step of the sun
function owSceneShadows(ctx, key, clock, make) {
  if (!owLightLive()) return; const a = 1 - owDark(clock) * 0.78; if (a <= 0.02) return;
  const S = OW_SH.scene || (OW_SH.scene = new Map()); let e = S.get(key);
  if (!e) { const q = make(), W = q.real.width, H = q.real.height; e = { m: owMaskFrom(q.real, q.later, q.bare, q.vol, W, H, q.allow), imgs: new Map() }; S.set(key, e); if (S.size > 8) S.delete(S.keys().next().value); }
  const sun = owSun(clock); let cv = e.imgs.get(sun.step);
  if (cv === undefined) { const { m } = e, L = new Uint8Array(m.W * m.H); owCastInto(m, m.W, m.H, sun, L, m.W, m.H, 0, 0); cv = L.some(v => v) ? owLevelsCanvas(L, m.W, m.H) : null; e.imgs.set(sun.step, cv); }
  if (cv) { ctx.save(); ctx.globalAlpha = a; ctx.imageSmoothingEnabled = false; ctx.drawImage(cv, 0, 0); ctx.restore(); }
}
// your own shadow, from the frame you are drawn with (from owDraw, just before you)
function owDrawHeroShadow(ctx, r, st, hx, hy, fr, pal, flip) {
  if (!owLightLive()) return; const a = r.G ? owShadowAlpha(st, r.G) : 1 - owDark(st.clock) * 0.78; if (a <= 0.02) return; const sun = owSun(st.clock), k = [r.dir, r.moving ? r.step : 0, flip ? 1 : 0, sun.step].join();
  let s = OW_SH.hero.get(k);
  if (s === undefined) { const W = 16, H = 16, c = document.createElement('canvas'); c.width = W; c.height = H; townSprite(c.getContext('2d'), fr, pal, 2, 2, 1, flip);
    const d = c.getContext('2d').getImageData(0, 0, W, H).data, M = new Uint8Array(W * H), hgt = new Int16Array(W * H).fill(-1); for (let i = 0; i < M.length; i++) M[i] = d[i * 4 + 3] > 0 ? 1 : 0;
    let foot = -1; for (let y = H - 1; y >= 0 && foot < 0; y--) for (let x = 0; x < W; x++) if (M[y * W + x]) { foot = y; break; }
    for (let i = 0; i < M.length; i++) if (M[i]) { const hh = foot - Math.floor(i / W); if (hh >= 0) hgt[i] = Math.round(hh * 0.9); }
    const dw = 48, dh = 32, L = new Uint8Array(dw * dh); owCastInto({ M, hgt }, W, H, sun, L, dw, dh, -16, -8);
    s = L.some(v => v) ? owLevelsCanvas(L, dw, dh) : null; OW_SH.hero.set(k, s); if (OW_SH.hero.size > 80) OW_SH.hero.clear(); }
  if (s) { ctx.save(); ctx.globalAlpha = a; ctx.imageSmoothingEnabled = false; ctx.drawImage(s, hx - 16, hy - 8); ctx.restore(); }
}
// ---- the light layer. Blurs are made by drawing small and scaling up smoothly (fast everywhere, Safari included); glows are drawn once and reused.
const OW_HD = { pools: {}, slow: 0, eased: false, bufs: {}, spr: {} };   // pools: each scene's motes and leaves, on its own map
const owLightFull = () => owLightMode() === 'full' && !OW_HD.eased;
function owHdBuf(k, W, H) { let c = OW_HD.bufs[k]; if (!c) c = OW_HD.bufs[k] = document.createElement('canvas'); W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H)); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } return c; }
// a round glow of one colour, or the cut-out a light makes in the dark: 64 pixels across, drawn once
function owGlow(k, stops) {
  if (OW_HD.spr[k]) return OW_HD.spr[k]; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, col] of stops) g.addColorStop(at, col); x.fillStyle = g; x.fillRect(0, 0, 64, 64); return (OW_HD.spr[k] = c);
}
const owGlowOf = rgb => owGlow('g' + rgb, [[0, `rgba(${rgb},1)`], [0.25, `rgba(${rgb},0.45)`], [1, `rgba(${rgb},0)`]]);
const owCutGlow = () => owGlow('cut', [[0, 'rgba(0,0,0,1)'], [0.45, 'rgba(0,0,0,0.75)'], [1, 'rgba(0,0,0,0)']]);
const owLampGlow = () => owGlow('lamp', [[0, 'rgba(255,150,60,1)'], [0.5, 'rgba(255,120,50,0.35)'], [1, 'rgba(255,110,40,0)']]);
// a soft copy of a canvas: drawn at 1/f of its size, then (when it is drawn back up) smoothed
function owSoft(k, src, W, H, f) { const h1 = owHdBuf(k + '1', W / 2, H / 2), x1 = h1.getContext('2d'); x1.imageSmoothingEnabled = true; x1.globalCompositeOperation = 'copy'; x1.drawImage(src, 0, 0, h1.width, h1.height);
  const h2 = owHdBuf(k + '2', W / f, H / f), x2 = h2.getContext('2d'); x2.imageSmoothingEnabled = true; x2.globalCompositeOperation = 'copy'; x2.drawImage(h1, 0, 0, h2.width, h2.height); return h2; }
// the canvas over the map, the size of the map on screen
function owHdCanvas(r) {
  let o = r.hd; if (!owLightLive()) { if (o) o.style.display = 'none'; return null; }
  if (!o || !o.isConnected) { o = r.hd = h('canvas', { class: 'ow-hd', 'aria-hidden': 'true' }); r.cv.after(o); }
  const b = r.cv.getBoundingClientRect(), pb = r.cv.parentNode.getBoundingClientRect(), touch = matchMedia('(pointer: coarse)').matches, dpr = Math.min(touch ? 1 : 1.5, devicePixelRatio || 1);
  const W = Math.max(1, Math.round(b.width * dpr)), H = Math.max(1, Math.round(b.height * dpr)); if (o.width !== W || o.height !== H) { o.width = W; o.height = H; }
  const par = r.cv.parentNode; Object.assign(o.style, { display: 'block', left: (b.left - pb.left - par.clientLeft) + 'px', top: (b.top - pb.top - par.clientTop) + 'px',   // inside the frame's border (the town's and the trail's)
    width: b.width + 'px', height: b.height + 'px' }); return o;
}
// the Open World's light layer: what it lights, in the map's own pixels (ox, oy: the view's corner on the map)
function owDrawLight(r, st, ts) {
  const o = owHdCanvas(r); if (!o) return; const G = r.G, [cx, cy] = owCam(r), ox = Math.round(cx * TS), oy = Math.round(cy * TS), out = !G.dg && !G.inside;
  owLightLayer(o, r.cv, { key: 'ow:' + (G.dg || (G.inside ? 'in' : 'out')), ox, oy, out, clock: st.clock, ts,
    water: (x, y) => '~z'.includes(owTile(G, x, y)), tree: (x, y) => out && OW_TREEY.includes(owTile(G, x, y)),
    lights: () => owLights(r, st, ox, oy), lantern: owLampCut(r, [r.fx * TS - ox + 8, r.fy * TS - oy + 8]), grey: out && ['rain', 'snow', 'fog', 'sand', 'ash'].includes(owWeatherHere(st)) }, ts);
  owDrawChatHd(o, o.width / (r.cv.width / (r.cv.ss || 1)), o.width, owChatView(r, o));
}
// what a person says, written sharp over the light layer (in the map's pixels it was too small to read under the light): a storybook serif on
// parchment, in a brown frame, with a tail down to whoever speaks (the owner's pick, 17 December 2026)
function owDrawChatHd(o, S, vw, view) {   // view: [x0, y0, x1, y1], the part on screen (v0.99.166: it was kept inside the canvas, which can be wider than the screen)
  const V = view || [0, 0, vw, o.height];
  const C = owChat && owChat.hd; if (!C) return; owChat.hd = null; const c = o.getContext('2d'), f = Math.max(14, Math.round(5.4 * S)), pad = Math.round(f * 0.62), u = Math.max(1, Math.round(f / 13));
  c.save(); c.globalCompositeOperation = 'source-over'; c.globalAlpha = C.k; c.font = `italic 600 ${f}px 'Palatino Linotype', 'Book Antiqua', Palatino, Georgia, serif`; c.textBaseline = 'middle';
  const w = Math.ceil(c.measureText(owChat.text).width) + pad * 2, hh = Math.round(f * 1.55), px = Math.round(C.px * S), x = Math.max(V[0] + 6 * u, Math.min(V[2] - w - 6 * u, Math.round(px - w / 2))), y = Math.max(V[1] + 6 * u, Math.round(C.py * S - hh - 9 * u - (1 - C.k) * 3 * S));
  // v0.99.166 (the owner: the back a little see-through, not the words, and a thinner dark border): the bubble and its tail are one shape, filled
  // with parchment at 80%, then edged in brown and a thin dark line
  const tx = Math.max(x + 10 * u, Math.min(x + w - 10 * u, px)), shape = () => { const r0 = 5 * u, y1 = y + hh; c.beginPath(); c.moveTo(x + r0, y); c.arcTo(x + w, y, x + w, y1, r0); c.arcTo(x + w, y1, x, y1, r0);
    c.lineTo(tx + 6 * u, y1); c.lineTo(px, y1 + 8 * u); c.lineTo(tx - 6 * u, y1); c.arcTo(x, y1, x, y, r0); c.arcTo(x, y, x + w, y, r0); c.closePath(); };
  c.save(); c.translate(2 * u, 3 * u); c.fillStyle = 'rgba(0,0,0,0.18)'; shape(); c.fill(); c.restore();   // a faint shadow
  const g = c.createLinearGradient(0, y, 0, y + hh); g.addColorStop(0, 'rgba(251,241,216,0.8)'); g.addColorStop(1, 'rgba(239,220,174,0.8)'); c.fillStyle = g; shape(); c.fill();   // the parchment
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(28,24,48,0.85)'; c.lineWidth = 3 * u; shape(); c.stroke(); c.strokeStyle = '#7a5428'; c.lineWidth = 1.6 * u; shape(); c.stroke();   // the thin dark edge, the brown frame inside it
  c.fillStyle = '#2c1d0e'; c.fillText(owChat.text, x + pad, y + hh / 2 + u); c.restore();
}
// the light layer over any pixel scene (the Open World, Alexandria Town, the Wilds trail). o: the layer's canvas, laid over base (the scene's
// canvas, its pixels at TS a tile). V: { key (its own motes and leaves), ox, oy (the corner of base on the map, in pixels), out (outdoors), clock,
// ts, water(x, y), tree(x, y) (by tile), lights() ([x, y, R] in base's pixels), lantern ([x, y], or none) }.
// Everything here is placed on the map, not on the screen: motes, fireflies, leaves, shafts of light, cloud shadows and glints stay where they
// are as the view moves past them (the owner: they moved with the screen, as the birds did)
function owLightLayer(o, base, V, ts) {
  const t0 = performance.now(), W = o.width, H = o.height, Wb = base.width / (base.ss || 1), Hb = base.height / (base.ss || 1), S = W / Wb, T = TS * S, { ox, oy, out } = V;
  const k = out ? owDark(V.clock) : 0, day = 1 - k, sun = owSun(V.clock), still = owStill(), full = owLightFull(), grey = !!V.grey;   // grey: rain, snow, fog, sand or ash: no sun to speak of
  const c = o.getContext('2d'); c.globalCompositeOperation = 'source-over'; c.globalAlpha = 1; c.imageSmoothingEnabled = false; c.drawImage(base, 0, 0, W, H); c.imageSmoothingEnabled = true;
  const P = (x, y) => [(x - ox) * S, (y - oy) * S], x0 = Math.floor(ox / TS) - 1, y0 = Math.floor(oy / TS) - 1, x1 = Math.ceil((ox + Wb) / TS) + 1, y1 = Math.ceil((oy + Hb) / TS) + 1;
  const pool = OW_HD.pools[V.key] || (OW_HD.pools[V.key] = { parts: [], leaves: [], t: ts }), dt = Math.min(0.1, Math.max(0, (ts - pool.t) / 1000)); pool.t = ts;
  // the clouds' shadows, soft-edged (in Full the map draws none of its own): drawn small, then scaled up smoothly
  if (full && out && !grey && day > 0.05) { const t = still ? 0 : ts, dX = t * OW_WIND[0], dY = t * OW_WIND[1], q = 1 / 8, C = owHdBuf('cl', Wb * q, Hb * q), cc = C.getContext('2d');
    cc.clearRect(0, 0, C.width, C.height); cc.imageSmoothingEnabled = true; cc.fillStyle = '#000';
    const i0 = Math.floor((ox - dX - 240) / OW_CLOUD_W), i1 = Math.floor((ox - dX + Wb) / OW_CLOUD_W), j0 = Math.floor((oy - dY - 120) / OW_CLOUD_H), j1 = Math.floor((oy - dY + Hb) / OW_CLOUD_H);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { if (wwHash(i, j, 91) > 0.62) continue; const cv = owCloudShape(i, j);
      cc.drawImage(cv, (i * OW_CLOUD_W + wwHash(i, j, 92) * (OW_CLOUD_W - cv.width * 4) + dX - ox) * q, (j * OW_CLOUD_H + wwHash(i, j, 93) * (OW_CLOUD_H - cv.height * 4) + dY - oy) * q, cv.width * 4 * q, cv.height * 4 * q); }
    c.save(); c.globalAlpha = 0.2 * day; c.drawImage(C, 0, 0, W, H); c.restore(); }
  // richer colour and contrast (the picture laid over itself in soft light), and a gentle glow on bright things
  if (full) { const sm = owSoft('bl', o, W, H, 6); c.save(); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = k > 0.5 ? 0.15 : 0.32; c.drawImage(o, 0, 0); c.globalCompositeOperation = 'screen'; c.globalAlpha = 0.09 * day + 0.08; c.drawImage(sm, 0, 0, W, H); c.restore(); }
  // the day's light: warm from the sun's side, cooler away from it, and soft shafts of light standing on the ground here and there, leaning away
  // from the sun; each one brightens and fades slowly, as the clouds pass
  if (full && out && day > 0) { const east = sun.sx < 0, sx = east ? W : 0, g = c.createLinearGradient(sx, 0, W - sx, H);
    g.addColorStop(0, `rgba(255,${Math.round(214 - sun.low * 40)},${Math.round(150 - sun.low * 50)},${(0.42 * day).toFixed(3)})`); g.addColorStop(1, `rgba(90,110,170,${(0.18 * day).toFixed(3)})`);
    c.save(); c.globalCompositeOperation = 'soft-light'; c.globalAlpha = grey ? 0.35 : 1; c.fillStyle = g; c.fillRect(0, 0, W, H); c.restore();
    if (!grey) { const q = 1 / 4, B = owHdBuf('sf', W * q, H * q), bc = B.getContext('2d'), Q = q * S, CW = 150, CH = 120, lean = -sun.sx * 0.5; let any = false;   // soft shafts of light: drawn small, then scaled up smoothly, so they have no edges
      bc.clearRect(0, 0, B.width, B.height);
      for (let j = Math.floor(oy / CH) - 1; j <= Math.floor((oy + Hb) / CH) + 3; j++) for (let i = Math.floor(ox / CW) - 2; i <= Math.floor((ox + Wb) / CW) + 2; i++) {
        if (wwHash(i, j, 201) > 0.3) continue; const fx = i * CW + wwHash(i, j, 202) * CW, fy = j * CH + wwHash(i, j, 203) * CH, len = 200 + wwHash(i, j, 204) * 120, bw = 10 + wwHash(i, j, 205) * 10;
        const br = still ? 0.75 : 0.5 + 0.5 * Math.sin(ts / 6400 + wwHash(i, j, 206) * 6.3), a = 0.11 * day * br; if (a < 0.008) continue;
        const bx = (fx - ox) * Q, by = (fy - oy) * Q, tx = (fx + len * lean - ox) * Q, ty = (fy - len - oy) * Q, w2 = bw * Q;
        const gg = bc.createLinearGradient(tx, ty, bx, by); gg.addColorStop(0, `rgba(255,240,205,${a.toFixed(3)})`); gg.addColorStop(0.6, `rgba(255,240,205,${(a * 0.6).toFixed(3)})`); gg.addColorStop(1, 'rgba(255,240,205,0)');
        bc.fillStyle = gg; bc.beginPath(); bc.moveTo(tx - w2 / 2, ty); bc.lineTo(tx + w2 / 2, ty); bc.lineTo(bx + w2, by); bc.lineTo(bx - w2, by); bc.fill(); any = true; }
      if (any) { const sm = owSoft('sf2', B, B.width, B.height, 3); c.save(); c.globalCompositeOperation = 'screen'; c.drawImage(sm, 0, 0, W, H); c.restore(); } }
  }
  // glints on the water: small stars of light that come and go
  if (out && !still) { const gl = owGlowOf('255,255,240'); c.save(); c.globalCompositeOperation = 'lighter';
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { if (!V.water(x, y)) continue; const ph = (ts / 1400 + wwHash(x, y, 70) * 9) % 4; if (ph > 1) continue;
      const [px, py] = P((x + wwHash(x, y, 72)) * TS, (y + wwHash(x, y, 74)) * TS), s = Math.sin(ph * Math.PI) * T * 0.09; c.globalAlpha = 0.5 * (day * 0.8 + 0.2); c.drawImage(gl, px - s * 1.6, py - s * 1.6, s * 3.2, s * 3.2);
      c.globalAlpha = 0.8 * day + 0.1; c.fillStyle = '#ffffff'; c.fillRect(px - s, py - 0.6 * S, s * 2, 1.2 * S); c.fillRect(px - 0.6 * S, py - s, 1.2 * S, s * 2); }
    c.restore(); }
  // the night: a cool dark, lit smoothly by the lamps, fires and doors and by your lantern
  if (k > 0) { const D = owHdBuf('d', W / 2, H / 2), d = D.getContext('2d'), cut = owCutGlow(), lamp = owLampGlow();   // at half size: it is soft anyway, and a quarter of the memory
    d.setTransform(1, 0, 0, 1, 0, 0); d.globalCompositeOperation = 'copy'; d.fillStyle = `rgba(10,16,52,${(0.78 * k).toFixed(3)})`; d.fillRect(0, 0, D.width, D.height); d.globalCompositeOperation = 'destination-out'; d.setTransform(D.width / W, 0, 0, D.height / H, 0, 0);
    const L = V.lights().map(([lx, ly, R]) => [lx * S, ly * S, R * S * 1.25]), fl = (x, y) => still ? 1 : 1 + Math.sin(ts / 90 + x) * 0.03 + Math.sin(ts / 37 + y) * 0.02;
    for (const [lx, ly, R] of V.lantern ? L.concat([[V.lantern[0] * S, V.lantern[1] * S, T * 2.2 * (V.lantern[2] == null ? 1 : Math.min(1.3, V.lantern[2]))]]) : L) { const R2 = R * fl(lx, ly); d.drawImage(cut, lx - R2, ly - R2, R2 * 2, R2 * 2); }
    d.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(D, 0, 0, W, H); c.save(); c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.2 * k;
    for (const [lx, ly, R] of L) c.drawImage(lamp, lx - R * 0.8, ly - R * 0.8, R * 1.6, R * 1.6);
    c.restore(); }
  // motes of pollen by day, fireflies by night: each floats in its own place on the map, drifts on the wind, and fades in and out where it is
  if (full && out && !still && !grey) { const night = k > 0.4, n = night ? 46 : 30, M = 24, wx = OW_WIND[0] * 1000 * 0.5, wy = OW_WIND[1] * 1000 * 0.5, now = ts / 1000;
    const born = q => { q.x = ox - M + Math.random() * (Wb + 2 * M); q.y = oy - M + Math.random() * (Hb + 2 * M); q.age = 0; q.life = 4 + Math.random() * 6; q.p = Math.random() * 9; q.s = 0.5 + Math.random() * 0.9; q.night = night; q.warm = Math.random() < 0.2; return q; };
    while (pool.parts.length < n) { const q = born({}); q.age = Math.random() * q.life; pool.parts.push(q); } pool.parts.length = n;
    c.save(); c.globalCompositeOperation = 'lighter';
    for (const q of pool.parts) { q.age += dt;
      if (q.night) { q.x += (Math.sin(now * 0.7 + q.p) * 7 + wx * 0.3) * dt; q.y += (Math.cos(now * 0.9 + q.p * 2) * 5) * dt; }   // a firefly wanders
      else { q.x += (wx + Math.sin(now * 0.5 + q.p) * 3) * dt; q.y += (wy - 2.5) * dt; }   // a mote drifts and rises a little
      if (q.age > q.life || q.night !== night || q.x < ox - M || q.x > ox + Wb + M || q.y < oy - M || q.y > oy + Hb + M) { born(q); continue; }
      const env = Math.sin(Math.PI * q.age / q.life), tw = q.night ? Math.max(0, Math.sin(now * 2.4 + q.p * 3)) : 0.6 + 0.4 * Math.sin(now * 2 + q.p * 3), rad = T * 0.12 * q.s * (q.night ? 1.8 : 1);
      const [X, Y] = P(q.x, q.y); c.globalAlpha = (q.night ? 0.95 : 0.5) * env * tw; c.drawImage(owGlowOf(q.night ? (q.warm ? '255,170,70' : '200,255,140') : '255,246,210'), X - rad, Y - rad, rad * 2, rad * 2); }
    c.restore();
    // leaves fall from the trees in view: from a canopy to the ground beside it, swaying and drifting on the wind, then lie a moment and fade
    if (day > 0.2 && pool.leaves.length < 10 && Math.random() < dt * 3) for (let tries = 0; tries < 6; tries++) { const tx = x0 + Math.floor(Math.random() * (x1 - x0)), ty = y0 + Math.floor(Math.random() * (y1 - y0));
      if (!V.tree(tx, ty)) continue; pool.leaves.push({ x: tx * TS + 3 + Math.random() * 10, y: ty * TS + 2 + Math.random() * 5, fall: 9 + Math.random() * 14, v: 6 + Math.random() * 5, p: Math.random() * 6, rest: 0,
        c: ['#c8762a', '#e0a040', '#7aa03a', '#a85a2a', '#5f9a3a'][Math.floor(Math.random() * 5)] }); break; }
    pool.leaves = pool.leaves.filter(l => l.rest < 1.6 && l.x > ox - 60 && l.x < ox + Wb + 60 && l.y > oy - 60 && l.y < oy + Hb + 60);
    for (const l of pool.leaves) { if (l.fall > 0) { const d2 = l.v * dt; l.fall -= d2; l.y += d2; l.x += (wx * 0.6 + Math.sin(ts / 600 + l.p) * 7) * dt; } else l.rest += dt;
      const [X, Y] = P(l.x, l.y); c.save(); c.translate(X, Y); c.rotate(l.fall > 0 ? Math.sin(ts / 380 + l.p) * 1.1 : 0.3); c.globalAlpha = 0.9 * (day * 0.7 + 0.3) * (l.fall > 0 ? 1 : 1 - l.rest / 1.6);
      c.fillStyle = l.c; c.fillRect(-S * 1.2, -S * 0.6, S * 2.4, S * 1.2); c.restore(); } }
  // depth: the top and bottom of the view soften like a lens focused on the middle; then a vignette
  if (full) { const sm = owSoft('ts', o, W, H, 5), sh = sm.height / H, n = 10, band = H * 0.25;   // the soft copy laid over each band in strips that fade towards the middle
    c.save(); c.imageSmoothingEnabled = true;
    for (let i = 0; i < n; i++) { const y = band * i / n, hh = band / n + 1, al = 1 - i / n; c.globalAlpha = al; c.drawImage(sm, 0, y * sh, sm.width, hh * sh, 0, y, W, hh); c.drawImage(sm, 0, (H - y - hh) * sh, sm.width, hh * sh, 0, H - y - hh, W, hh); }
    c.restore();
    c.save(); c.globalCompositeOperation = 'multiply'; const v = c.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.72); v.addColorStop(0, '#ffffff'); v.addColorStop(1, k > 0 ? '#3c3c6e' : '#cdbeaf'); c.fillStyle = v; c.fillRect(0, 0, W, H); c.restore(); }
  // too slow here: ease to Simple for this session (a phone or a small handheld)
  if (full) { const ms = performance.now() - t0; OW_HD.slow = ms > 14 ? OW_HD.slow + 1 : Math.max(0, OW_HD.slow - 2); if (OW_HD.slow > 90) { OW_HD.eased = true; OW_HD.pools = {}; } }
}
// the Start menu's Lighting command: Full, Simple, Off, and round again
function owLightCycle() {
  const order = ['full', 'simple', 'off'], next = order[(order.indexOf(owLightMode()) + 1) % 3]; settings.owLight = next; saveSettings(); OW_HD.eased = false; OW_HD.slow = 0; OW_SH.masks.clear(); OW_SH.imgs.clear(); OW_SH.old.clear();
  owSay(next === 'full' ? 'Lighting: Full. Shadows, light, glints, motes and leaves.' : next === 'simple' ? 'Lighting: Simple. Shadows and the light of lamps at night, nothing more.' : 'Lighting: Off. The map as it was drawn first.');
  return next;
}
