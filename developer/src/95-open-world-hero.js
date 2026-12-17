// ---- v0.99.166 The new hero and people (the owner, 17 December 2026: "better sprites" in the new HD look, idle and walking animations, walking in
// all 8 directions, and a lantern like a traveller's: drawn at dusk with a little animation, the night's light coming from it in your hand, put
// away in the morning).
// - Each figure is built from simple rounded shapes in three dimensions (a head with its hair, a scarf, a body with a belt and a trim, a skirt,
//   a cape, arms with hands, legs with boots, and the lantern), lit from the upper left like the map's sun, and turned into pixels: each pixel
//   takes one of four shades of its colour, then the edge gets a dark line in a shade of what it borders, and a step inside the figure (an arm
//   in front of the body) a softer one. So every direction of the eight is the same figure turned, and the walk swings real legs and arms.
// - 18 to 20 pixels tall on the map's 16-pixel tiles, so they fit the world (the owner: not too tall); the feet on the tile's foot, in a 22 x 26 frame.
// - The owner's second steer: Adventures of Elliot as the reference (its general look only): big heads with big eyes, strong shapes from hair, hoods
//   and hats, soft shading. FIG_STYLES holds the four looks offered (A hooded, B wide-brim hat, C bold ink outline, D storybook); FIG_STYLE is the one in use.
// - The palette letters are the outfits' own (h hair, f skin, k eyes, r clothes, R trim, b boots); the trousers, the cape and the shades are
//   worked out from them, so every outfit and every townsperson gets them.
// - Standing still you breathe (the body dips a pixel and rises) and blink now and then; walking is an eight-frame cycle: a stride, passing,
//   the other stride, passing, the body dipping on each stride and the arms swinging against the legs.
// - The lantern hangs at your belt by day. When the dark is a third of the way in, you unhook it, lift it, strike a spark and hold it out:
//   from then on your light is the lantern's, where your hand is, swaying as you walk. In the morning you lift it, blow it out (a puff of
//   smoke) and hang it back. The Lantern from Thraben's shop is brass and lights further (as before: 86 against 50). Calm motion skips the
//   animation. Indoors it stays at your belt.
const HERO2_W = 22, HERO2_H = 26, HERO2_FOOT = 24, HERO2_DX = 8 - 11, HERO2_DY = 15 - 25;   // the frame (a figure is 18 to 20 pixels tall), and where it sits on your tile
const FIG_YAW = { s: 0, se: 45, e: 90, ne: 135, n: 180, nw: 225, w: 270, sw: 315 };
const FIG_LIGHT = (() => { const v = [-0.55, 0.7, 0.55], n = Math.hypot(...v); return v.map(x => x / n); })(), FIG_TILT = 0.2;   // the light from the upper left; the camera looks down a little
// the looks to choose from (the owner's pick decides): proportions in pixels, eyes, hair, what is on the head, shading and outline
const FIG_STYLES = {
  A: { name: 'Hooded wanderer', leg: 4.2, torso: 4.6, head: 4.7, tw: 2.7, eyes: 'big', hair: 'tufts', top: 'hood', shades: 4, dither: false, line: -0.62, inner: true, scarf: false },
  B: { name: 'Wide-brim traveller', leg: 4.0, torso: 4.4, head: 4.6, tw: 2.6, eyes: 'big', hair: 'tufts', top: 'hat', shades: 5, dither: true, line: -0.6, inner: true, scarf: true },
  C: { name: 'Bold adventurer', leg: 4.4, torso: 4.6, head: 4.9, tw: 2.8, eyes: 'big', hair: 'spiky', top: null, shades: 3, dither: false, line: 'ink', inner: true, scarf: true },
  D: { name: 'Storybook', leg: 4.6, torso: 5.0, head: 4.4, tw: 2.6, eyes: 'soft', hair: 'tufts', top: null, shades: 5, dither: true, line: -0.4, inner: false, scarf: true, longcape: true },
};
let FIG_STYLE = 'A';
// the frame: o = { pose 'walk' (ph 0-7) or standing (low: breathing out, blink), lamp: { at 'hip' | 'chest' | 'hold', lit, spark, puff 1-2 }, long }
const HERO2_CV = new Map();
function hero2Frame(pal, face, o) {
  o = o || {}; const L = o.lamp;
  const key = [FIG_STYLE, pal.r, pal.h, pal.f, pal.R, pal.b, pal.k, pal.brass ? 1 : 0, face, o.pose === 'walk' ? o.ph % 8 : 'i', o.low ? 1 : 0, o.blink ? 1 : 0, L ? [L.at, L.lit ? 1 : 0, L.spark ? 1 : 0, L.puff || 0].join('.') : '', o.long ? 1 : 0, o.top || ''].join('|');
  let cv = HERO2_CV.get(key); if (!cv) { cv = figRender(pal, face, o, FIG_STYLES[FIG_STYLE] || FIG_STYLES.A); if (HERO2_CV.size > 2000) HERO2_CV.clear(); HERO2_CV.set(key, cv); } return cv;
}
function figRender(pal, face, o, S) {
  const W = HERO2_W, H = HERO2_H, sh = townShade, yaw = (FIG_YAW[face] || 0) * Math.PI / 180, walk = o.pose === 'walk', cyc = walk ? (o.ph % 8) / 8 : 0, a = walk ? Math.sin(cyc * Math.PI * 2) : 0;
  const B = walk ? -Math.abs(Math.sin(cyc * Math.PI * 2)) * 0.6 : o.low ? -0.45 : 0, Lm = o.lamp, top = o.top !== undefined ? o.top : S.top;
  const C = { h: pal.h || '#5a3a24', f: pal.f || '#f1c9a0', r: pal.r || '#3d5ea8', R: pal.R || '#e3b95c', b: pal.b || '#4a2f1b', k: pal.k || '#1a1424', m: pal.m || '#b5615a' };
  Object.assign(C, { p: sh(C.b, 0.3), c: sh(C.r, -0.35), l: '#5a3a20', L: '#d8b050', n: pal.brass ? '#b08030' : '#45404e', glass: '#8fa4b4', w: '#ffffff', i: pal.i || '#3a5a9a', blush: '#e8988a', hat: pal.hat || sh(C.b, 0.12) });
  const P = [], add = (c, r, mat, rot) => P.push({ c, r, mat, rot });
  const rotX = (v, ang, piv) => { const y = v[1] - piv[1], z = v[2] - piv[2], cs = Math.cos(ang), sn = Math.sin(ang); return [v[0], piv[1] + y * cs - z * sn, piv[2] + y * sn + z * cs]; };
  const hip = S.leg + 1.2, neck = hip + S.torso, HR = S.head, hc = [0, neck + HR * 0.82 + B, 0.2], tw = S.tw;
  for (const sd of [-1, 1]) { const rot = walk ? { ang: sd * a * 0.6, piv: [sd * 1.2, hip + B, 0] } : null;   // the legs swing from the hips
    add([sd * 1.2, hip * 0.55 + B, 0], [1.05, hip * 0.5, 1.15], 'p', rot); add([sd * 1.2, 1.15 + B, 0.4], [1.25, 1.15, 1.6], 'b', rot); }
  add([0, hip + 0.3 + B, 0], [tw + 0.3, 1.7, tw * 0.8], 'hem'); add([0, hip + S.torso * 0.5 + B, 0], [tw, S.torso * 0.55, tw * 0.72], 'torso');
  add([0, hip + S.torso * 0.5 + (S.longcape ? -1 : 0.2) + B, -tw * 0.62], [tw + 0.5, S.torso * (S.longcape ? 0.95 : 0.7), 0.7], 'cape');
  if (S.scarf) add([0, neck - 0.2 + B, 0.1], [tw * 0.8, 0.85, tw * 0.75], 'R');
  const holds = Lm && Lm.at !== 'hip';
  for (const sd of [-1, 1]) { const ang = (walk && !(holds && sd === 1) ? -sd * a * 0.55 : 0) + (holds && sd === 1 ? (Lm.at === 'chest' ? -1.25 : -0.35) : 0), piv = [sd * (tw + 0.7), neck - 0.6 + B, 0], rot = ang ? { ang, piv } : null;   // the arms swing against the legs
    add([sd * (tw + 0.75), neck - S.torso * 0.42 + B, 0], [0.95, S.torso * 0.42, 1.0], 'r', rot); add([sd * (tw + 0.8), neck - S.torso * 0.85 + B, 0.1], [0.9, 0.9, 0.9], 'f', rot); }
  add(hc, [HR, HR * 0.98, HR * 0.92], 'head');
  const T = (x, y, z, r, m) => add([hc[0] + x * HR, hc[1] + y * HR, hc[2] + z * HR], [r * HR, r * HR, r * HR], m || 'h');
  if (top !== 'hood') add([hc[0], hc[1] + HR * 0.22, hc[2] - HR * 0.18], [HR * 1.06, HR * 0.95, HR * 1.02], 'hair');
  if (S.hair === 'tufts' && top !== 'hood') { for (const [x, y, z, r] of [[-0.55, 0.5, 0.72, 0.3], [-0.12, 0.62, 0.8, 0.3], [0.32, 0.56, 0.78, 0.28], [0.66, 0.38, 0.62, 0.26], [0.0, 1.0, -0.15, 0.3], [-0.55, 0.2, -0.85, 0.32], [0.55, 0.2, -0.85, 0.32], [0, 0.05, -1.0, 0.3], [-0.95, 0.0, -0.1, 0.26], [0.95, 0.0, -0.1, 0.26]]) T(x, y, z, r); }
  if (S.hair === 'spiky') { for (const [x, y, z, r] of [[-0.5, 0.55, 0.72, 0.28], [0, 0.66, 0.8, 0.3], [0.45, 0.55, 0.72, 0.28], [-0.35, 1.08, 0.1, 0.3], [0.35, 1.1, -0.05, 0.3], [0, 1.2, -0.4, 0.3], [-0.7, 0.75, -0.5, 0.3], [0.7, 0.75, -0.5, 0.3], [-0.6, 0.2, -0.9, 0.3], [0.6, 0.2, -0.9, 0.3], [0, 0.4, -1.05, 0.32]]) T(x, y, z, r); }
  if (o.long) add([hc[0], hc[1] - HR * 0.5, hc[2] - HR * 0.4], [HR * 0.95, HR * 0.9, HR * 0.5], 'hairback');
  if (top === 'hood') { add([hc[0], hc[1] + HR * 0.12, hc[2] - HR * 0.12], [HR * 1.17, HR * 1.12, HR * 1.12], 'hood'); for (const [x, y, z, r] of [[-0.4, 0.42, 0.78, 0.3], [0.05, 0.5, 0.84, 0.3], [0.45, 0.4, 0.76, 0.28]]) T(x, y, z, r); }
  if (top === 'hat') { add([hc[0], hc[1] + HR * 0.55, hc[2]], [HR * 1.7, HR * 0.16, HR * 1.7], 'hat'); add([hc[0], hc[1] + HR * 0.86, hc[2] - HR * 0.05], [HR * 0.92, HR * 0.68, HR * 0.92], 'crown'); }
  if (Lm) { const at = Lm.at === 'hold' ? [tw + 1.9, hip - 1.8 + (walk ? a * 0.4 : 0), 2.0] : Lm.at === 'chest' ? [1.6, neck - 2.2, 3.4] : [tw + 0.6, hip - 0.6, 0.8];   // in your hand, held up before you, or at your belt
    add([at[0], at[1] + 1.2 + B, at[2]], [1.15, 1.45, 1.15], Lm.lit ? 'glow' : 'glass'); add([at[0], at[1] + 2.8 + B, at[2]], [1.05, 0.4, 1.05], 'n'); add([at[0], at[1] - 0.35 + B, at[2]], [1.0, 0.35, 1.0], 'n'); }
  const up = [0, Math.cos(FIG_TILT), -Math.sin(FIG_TILT)], dir = [0, -Math.sin(FIG_TILT), -Math.cos(FIG_TILT)], cy = Math.cos(yaw), sy = Math.sin(yaw);
  const toLocal = v => [v[0] * cy - v[2] * sy, v[1], v[0] * sy + v[2] * cy], rdW = toLocal(dir);
  const buf = new Array(W * H).fill(null), dep = new Float32Array(W * H).fill(1e9); let gx = 0, gy = 0, gn = 0;
  const K = S.shades, ramp = K === 3 ? [-0.38, 0, 0.18] : K === 4 ? [-0.42, -0.2, 0, 0.2] : [-0.45, -0.28, -0.1, 0.06, 0.22];
  for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
    const sx = px + 0.5 - W / 2, sv = HERO2_FOOT - (py + 0.5), o0 = toLocal([sx - dir[0] * 40, sv * up[1] - dir[1] * 40, sv * up[2] - dir[2] * 40]);
    let best = 1e9, hit = null;
    for (const p of P) {
      let ro = o0, rd = rdW; if (p.rot) { ro = rotX(ro, -p.rot.ang, p.rot.piv); rd = rotX(rd, -p.rot.ang, [0, 0, 0]); }
      const q = [(ro[0] - p.c[0]) / p.r[0], (ro[1] - p.c[1]) / p.r[1], (ro[2] - p.c[2]) / p.r[2]], d = [rd[0] / p.r[0], rd[1] / p.r[1], rd[2] / p.r[2]];
      const A = d[0] * d[0] + d[1] * d[1] + d[2] * d[2], Bq = 2 * (q[0] * d[0] + q[1] * d[1] + q[2] * d[2]), D = Bq * Bq - 4 * A * (q[0] * q[0] + q[1] * q[1] + q[2] * q[2] - 1);
      if (D < 0) continue;
      for (const t of [(-Bq - Math.sqrt(D)) / (2 * A), (-Bq + Math.sqrt(D)) / (2 * A)]) { if (t <= 0 || t >= best) continue;
        const u = [q[0] + d[0] * t, q[1] + d[1] * t, q[2] + d[2] * t], mat = figMat(p.mat, u, o, S); if (!mat) continue;
        let n = [u[0] / p.r[0], u[1] / p.r[1], u[2] / p.r[2]]; if (p.rot) n = rotX(n, p.rot.ang, [0, 0, 0]);
        n = [n[0] * cy + n[2] * sy, n[1], -n[0] * sy + n[2] * cy]; const nn = Math.hypot(n[0], n[1], n[2]);
        best = t; hit = { mat, n: [n[0] / nn, n[1] / nn, n[2] / nn] }; break; } }
    if (!hit) continue; const i = py * W + px; dep[i] = best;
    if (hit.mat === 'glow') { buf[i] = Math.abs(hit.n[2]) > 0.5 ? '#fff6c8' : '#ffc860'; gx += px; gy += py; gn++; continue; }
    if (hit.mat === 'w' || hit.mat === 'k' || hit.mat === 'i' || hit.mat === 'blush' || hit.mat === 'm') { buf[i] = C[hit.mat]; continue; }   // the face's marks are flat
    const n = hit.n, lam = Math.max(0, n[0] * FIG_LIGHT[0] + n[1] * FIG_LIGHT[1] + n[2] * FIG_LIGHT[2]), rim = (1 - Math.max(0, -(n[0] * dir[0] + n[1] * dir[1] + n[2] * dir[2]))) ** 3;
    const v = Math.max(0, Math.min(0.999, (lam * 0.8 + 0.25 + rim * 0.15 - 0.2) / 0.85)), f = v * K, j = S.dither ? Math.min(K - 1, Math.floor(f + ((px + py) % 2 ? 0.25 : -0.25))) : Math.floor(f);
    buf[i] = sh(C[hit.mat] || hit.mat, ramp[Math.max(0, j)]);
  }
  const out = buf.slice();   // the outline, and (some looks) a soft line where one part stands in front of another
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x;
    if (!buf[i]) { for (const [a2, b2] of [[0, 1], [-1, 0], [1, 0], [0, -1]]) { const X = x + a2, Y = y + b2; if (X >= 0 && Y >= 0 && X < W && Y < H && buf[Y * W + X]) { out[i] = S.line === 'ink' ? '#1c1626' : sh(buf[Y * W + X], S.line); break; } } continue; }
    if (S.inner) for (const [a2, b2] of [[0, -1], [-1, 0]]) { const X = x + a2, Y = y + b2; if (X >= 0 && Y >= 0 && buf[Y * W + X] && dep[Y * W + X] < dep[i] - 2) { out[i] = sh(buf[i], -0.3); break; } } }
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const ctx = cv.getContext('2d');
  for (let i = 0; i < out.length; i++) if (out[i]) { ctx.fillStyle = out[i]; ctx.fillRect(i % W, Math.floor(i / W), 1, 1); }
  if (Lm && Lm.at !== 'hip') { const g = gn ? [gx / gn + 0.5, gy / gn + 0.5] : [W / 2 + 3, 16], px = (x, y, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), 1, 1); };
    if (Lm.spark) for (const [a2, b2] of [[0, -3], [0, 3], [-3, 0], [3, 0], [-2, -2], [2, 2]]) px(g[0] - 0.5 + a2, g[1] - 0.5 + b2, '#fff6c8');   // the spark
    if (Lm.puff) { px(g[0] - 0.5, g[1] - 3 - Lm.puff, '#c4ccd4'); if (Lm.puff > 1) { px(g[0] + 0.5, g[1] - 6, '#a8b0b8'); px(g[0] - 1.5, g[1] - 7, '#8a9098'); } }   // a puff of smoke
    cv.lampXY = g; }
  return cv;
}
// what a part shows where the ray meets it (u: the point on its unit sphere, in its own space; +z its front, +y up)
function figMat(m, u, o, S) {
  if (m === 'head') {
    for (const sx of [-0.4, 0.4]) { const ex = (u[0] - sx) / (S.eyes === 'soft' ? 0.15 : 0.19), ey = (u[1] + 0.08) / (o.blink ? 0.06 : S.eyes === 'soft' ? 0.2 : 0.27);
      if (u[2] > 0.4 && Math.abs(ex) <= 1 && Math.abs(ey) <= 1) { if (o.blink || S.eyes === 'soft') return 'k'; return ey > 0.35 ? 'k' : ex * (sx < 0 ? 1 : -1) < -0.1 && ey > -0.3 ? 'w' : 'i'; } }   // the eyes: a dark lid, the iris and a glint
    if (u[2] > 0.4 && Math.abs(Math.abs(u[0]) - 0.6) < 0.13 && u[1] < -0.3 && u[1] > -0.48 && S.eyes !== 'soft') return 'blush';
    if (u[1] > 0.5 - Math.max(0, -u[2]) * 1.3 - (Math.abs(u[0]) > 0.62 && u[2] < 0.15 ? 0.25 : 0)) return 'h';   // the hairline: lower at the back and the sides
    if (u[2] > 0.78 && Math.abs(u[0]) < 0.08 && u[1] < -0.5 && u[1] > -0.62) return 'm';
    return 'f'; }
  if (m === 'hair') return u[1] > 0.25 || u[2] < -0.35 ? 'h' : null;
  if (m === 'hairback') return u[2] < 0.2 ? 'h' : null;
  if (m === 'hood') return u[2] < 0.42 - Math.max(0, -u[1]) * 0.3 && u[1] > -0.85 ? 'c' : null;
  if (m === 'crown') return u[1] > -0.35 ? (u[1] < -0.1 ? 'R' : 'hat') : null;
  if (m === 'torso') { if (u[1] < -0.55 && u[1] > -0.88) return u[2] > 0.5 && Math.abs(u[0]) < 0.28 ? 'L' : 'l'; return u[2] > 0.3 && Math.abs(u[0]) < 0.22 ? 'R' : 'r'; }   // the belt and its buckle, the trim
  if (m === 'hem') return u[1] < 0.3 ? (u[1] < -0.55 ? 'R' : 'r') : null;
  if (m === 'cape') return u[2] < 0.1 && u[1] > -0.85 ? (u[1] < -0.68 ? 'R' : 'c') : null;
  return m;
}
// a figure in a square canvas, for a portrait (the menu, the wardrobe, a secret character's window)
function hero2Portrait(pal, k, face) { k = k || 1; const s = 26, cv = document.createElement('canvas'); cv.width = cv.height = s * k; const ctx = cv.getContext('2d'); ctx.imageSmoothingEnabled = false; ctx.drawImage(hero2Frame(pal, face || 's', {}), 2 * k, 0, HERO2_W * k, HERO2_H * k); return cv; }
// ---- walking in 8 directions
const OW_DIR8 = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0], 'up-left': [-1, -1], 'up-right': [1, -1], 'down-left': [-1, 1], 'down-right': [1, 1] };
const OW_FACE = { up: 'n', down: 's', left: 'w', right: 'e', 'up-left': 'nw', 'up-right': 'ne', 'down-left': 'sw', 'down-right': 'se' };
const owDirOf = (ax, ay) => (ay < 0 ? 'up' : ay > 0 ? 'down' : '') + (ax && ay ? '-' : '') + (ax < 0 ? 'left' : ax > 0 ? 'right' : '') || null;
const owDir4 = d => d && d.includes('-') ? d.split('-')[1] : d;   // a diagonal faces its side: using, talking and the rest go that way
// the keys held together make the way you walk (up and right: up-right)
function owHeldDir(keys) { let ax = 0, ay = 0; for (const k of keys) { const v = OW_DIR8[k]; if (v) { ax += v[0]; ay += v[1]; } } return owDirOf(Math.sign(ax), Math.sign(ay)); }
// the next step from (x, y) going dir: a diagonal step needs both tiles beside it clear (no cutting corners); with one of them blocked you slide
// along the other; straight into something you bump it. { to, dir, diag } or { bump } or {}
function owPlanStep(solid, x, y, dir) {
  const [ax, ay] = OW_DIR8[dir] || [0, 0];
  if (!ax || !ay) return solid(x + ax, y + ay) ? { bump: [x + ax, y + ay] } : { to: [x + ax, y + ay], dir };
  const h = !solid(x + ax, y), v = !solid(x, y + ay);
  if (h && v && !solid(x + ax, y + ay)) return { to: [x + ax, y + ay], dir, diag: true };
  if (h) return { to: [x + ax, y], dir: ax < 0 ? 'left' : 'right' };
  if (v) return { to: [x, y + ay], dir: ay < 0 ? 'up' : 'down' };
  return {};
}
// the eight neighbours for walking a path (a diagonal only where both tiles beside it are clear)
function owPathNext(solid, x, y) {
  const out = []; for (const [ax, ay] of Object.values(OW_DIR8)) { if (ax && ay && (solid(x + ax, y) || solid(x, y + ay))) continue; out.push([x + ax, y + ay]); } return out;
}
// how you look this frame: your facing, walking or standing, and the lantern
const OW_LAMP_MS = 1300;
function owHeroLook(r, st, ts, indoors) {
  const still = owStill(), face = r.face || OW_FACE[r.dir] || 's', o = {};
  if (r.moving) { const k = Math.min(1, (ts - r.moving.t0) / (r.moving.ms || r.ms || 150)); o.pose = 'walk'; o.ph = Math.floor((((r.stepN || 0) % 2) + k) * 4) % 8; }
  else if (!still) { const t = ts + (r.seed || 0); o.low = t % 2600 > 1500 ? 1 : 0; o.blink = t % 4300 < 140 ? 1 : 0; }
  const want = !indoors && owDark(st.clock) >= 0.34;
  if (!r.lamp) r.lamp = { out: want, t0: -1e9 };   // already dark when you arrive: it is already lit
  const Lm = r.lamp; if (want !== Lm.out && ts - Lm.t0 > OW_LAMP_MS) { Lm.out = want; Lm.t0 = ts; }
  const k = still ? 1 : Math.min(1, (ts - Lm.t0) / OW_LAMP_MS); let light;
  if (Lm.out) { if (k < 0.2) { o.lamp = { at: 'hip' }; light = 0; } else if (k < 0.45) { o.lamp = { at: 'chest' }; light = 0; } else if (k < 0.55) { o.lamp = { at: 'chest', lit: 1, spark: 1 }; light = 0.35; }
    else if (k < 0.75) { o.lamp = { at: 'chest', lit: 1 }; light = 1 + 0.3 * Math.sin((k - 0.55) / 0.2 * Math.PI); } else { o.lamp = { at: 'hold', lit: 1 }; light = 1; } }
  else if (k < 0.25) { o.lamp = { at: 'chest', lit: 1 }; light = 1; } else if (k < 0.5) { o.lamp = { at: 'chest', puff: 1 }; light = Math.max(0, 1 - (k - 0.25) / 0.15); }
  else if (k < 0.7) { o.lamp = { at: 'chest', puff: 2 }; light = 0; } else { o.lamp = { at: 'hip' }; light = 0; }
  return { face, o, light };
}
// draw yourself (and your shadow) with your tile's corner at (hx, hy); keeps where the lantern's light is (r.lampAt: [x, y, strength]) for owLights
const OW_SH_FIG = new WeakMap();
function owDrawHero2(ctx, r, st, hx, hy, ts, pal, indoors) {
  const { face, o, light } = owHeroLook(r, st, ts, indoors), p = st.lantern ? Object.assign({}, pal, { brass: 1 }) : pal, cv = hero2Frame(p, face, o), dx = hx + HERO2_DX, dy = hy + HERO2_DY;
  if (owLightLive()) owDrawFigureShadow(ctx, st, r.G, cv, dx, dy); else { ctx.fillStyle = '#00000040'; ctx.fillRect(hx + 3, hy + 13, 10, 3); }
  ctx.drawImage(cv, dx, dy);
  if (light > 0.04 && cv.lampXY) { const [lx, ly] = cv.lampXY; r.lampAt = [dx + lx, dy + ly, light]; } else r.lampAt = null; r.lampOff = !r.lampAt;
  return cv;
}
// a figure's own shadow, cast from its frame by the sun (as the hero's always was: src/95-open-world-light.js), kept for each frame and sun step
function owDrawFigureShadow(ctx, st, G, cv, dx, dy) {
  if (!owLightLive()) return; const a = G ? owShadowAlpha(st, G) : 1 - owDark(st.clock) * 0.78; if (a <= 0.02) return; const sun = owSun(st.clock);
  let m = OW_SH_FIG.get(cv); if (!m) OW_SH_FIG.set(cv, m = new Map()); let s = m.get(sun.step);
  if (s === undefined) { const W = cv.width, H = cv.height, d = cv.getContext('2d').getImageData(0, 0, W, H).data, M = new Uint8Array(W * H), hgt = new Int16Array(W * H).fill(-1);
    for (let i = 0; i < M.length; i++) M[i] = d[i * 4 + 3] > 0 ? 1 : 0;
    let foot = -1; for (let y = H - 1; y >= 0 && foot < 0; y--) for (let x = 0; x < W; x++) if (M[y * W + x]) { foot = y; break; }
    for (let i = 0; i < M.length; i++) if (M[i]) { const hh = foot - Math.floor(i / W); if (hh >= 0) hgt[i] = Math.round(hh * 0.9); }
    const dw = W + 32, dh = H + 16, L = new Uint8Array(dw * dh); owCastInto({ M, hgt }, W, H, sun, L, dw, dh, -16, -8); s = L.some(v => v) ? owLevelsCanvas(L, dw, dh) : null; m.set(sun.step, s); }
  if (s) { ctx.save(); ctx.globalAlpha = a; ctx.imageSmoothingEnabled = false; ctx.drawImage(s, dx - 16, dy - 8); ctx.restore(); }
}
// the people: each stands, breathes and blinks in their own time, and turns to look at you when you come near
function owPersonLook(seed, x, y, ts) {
  const r = owRun || townRun, still = owStill(), t = ts + seed * 997; let face = 's';
  if (r && Math.abs(r.x - x) <= 3 && Math.abs(r.y - y) <= 3 && (r.x !== x || r.y !== y)) { const dx = r.x - x, dy = r.y - y, ax = Math.abs(dy) > 2 * Math.abs(dx) ? 0 : Math.sign(dx), ay = Math.abs(dx) > 2 * Math.abs(dy) ? 0 : Math.sign(dy); face = OW_FACE[owDirOf(ax, ay)] || 's'; }
  return { face, o: still ? {} : { low: t % 2900 > 1700 ? 1 : 0, blink: t % 5100 < 140 ? 1 : 0 } };
}
// the clear circle the light layer cuts round your light: the lantern's (with its strength), none while it is dark, or round you (riding, the trail)
const owLampCut = (r, round) => r.lampAt ? r.lampAt : r.lampOff ? null : round;
