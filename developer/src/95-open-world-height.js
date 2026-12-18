// ---- v0.99.169 height (the owner: "We need to find a way to add verticality to the game as well so it doesn't feel so flat"). The ten wild lands
// (not the towns) get raised ground: a plateau is a block of tiles one level up, and the row just under its south edge becomes its face, drawn
// standing up as in Pokémon: a cliff '^' (solid), stone stairs '/' where a road climbs it, a waterfall '|' where a river falls over it, or in the
// grassy lands a bank ')' you can hop down (walk into it from above) but not climb. You only change level on stairs (straight up or down) or by
// hopping a bank. A plateau is only kept if every two tiles you could walk between before (with the ways still shut, and with them all open) can
// still be walked between; if not, stairs are cut into its face, and if that is not enough it is not made. Nothing that stands where a plateau
// would touch it (a person, a sign, a chest, a door) is ever on its edge, so everything is still used from the same tiles.
const OW_FACES = '^/)|';
// n: plateaus wanted; lv2: one more level on top of one; ledge: grassy banks rather than cliffs; fall: its water (or lava) may fall over a cliff
// (not the ice of the Frostfang Heights or the void of the Rift); stone: the rock of its cliffs; lip: the grass (or snow) along a cliff's top
const OW_HGT_STYLE = {
  X: { n: 2, ledge: 1, fall: 1 }, W: { n: 3, ledge: 1, fall: 1 }, B: { n: 2, ledge: 1, stone: '#5a5040' },
  G: { n: 3, fall: 1, stone: '#5e6650' }, U: { n: 2, fall: 1, stone: '#a8946e' }, R: { n: 3, lv2: 1, fall: 1, stone: '#5a3e36' },
  F: { n: 3, lv2: 1, stone: '#7c8494', lip: '#e8eff6' }, A: { n: 3, stone: '#6e5a4a' }, Z: { n: 2, stone: '#4e4460' }, P: { n: 3, lv2: 1, fall: 1, stone: '#9a9284' },
};
const OW_HGT_EDGE = '.T*,=_~';   // what may stand on a plateau's edge, its face and beside it (a road may run alongside, but only climbs at the face)
const owHgt = (G, x, y) => { const H = G && !G.dg && !G.inside && G.W && G.W.hgt; return H && x >= 0 && y >= 0 && x < WW_W && y < WW_H ? H[y * WW_W + x] : 0; };
// is a step from one tile to the next (side by side or corner to corner) blocked by a change of level? Stairs join the levels straight up and down.
function owHgtStep(W, fx, fy, tx, ty) {
  const H = W.hgt, a = H[fy * WW_W + fx], b = H[ty * WW_W + tx]; if (a === b) return false;
  return !(fx === tx && (W.g[fy][fx] === '/' || W.g[ty][tx] === '/'));
}
const owHgtBlocks = (G, fx, fy, tx, ty) => !!(G && !G.dg && !G.inside && G.W && G.W.hgt) && tx >= 0 && ty >= 0 && tx < WW_W && ty < WW_H && fx >= 0 && fy >= 0 && fx < WW_W && fy < WW_H && owHgtStep(G.W, fx, fy, tx, ty);
// a tile you can stand on, as far as the map alone says (people who wander, hunted creatures and the like aside); open: every way that opens later open
const wwHgtSolid = (c, open) => 'T~KSCHFVYNfpn$Rwlmqcjz^|)'.includes(c) || (!open && 'vioxgsbIrL'.includes(c));
// which tiles of a land are joined to which (each gets the number of its group), walking in the four directions
function wwHgtGroups(W, x0, y0, open) {
  const L = new Int32Array(WW_RW * WW_RH).fill(-1), g = W.g; let n = 0;
  for (let j = 0; j < WW_RH; j++) for (let i = 0; i < WW_RW; i++) { if (L[j * WW_RW + i] >= 0 || wwHgtSolid(g[y0 + j][x0 + i], open)) continue;
    const q = [[i, j]]; L[j * WW_RW + i] = n;
    while (q.length) { const [a, b] = q.pop();
      for (const [p, s] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const c = a + p, d = b + s; if (c < 0 || d < 0 || c >= WW_RW || d >= WW_RH || L[d * WW_RW + c] >= 0) continue;
        if (wwHgtSolid(g[y0 + d][x0 + c], open) || owHgtStep(W, x0 + a, y0 + b, x0 + c, y0 + d)) continue; L[d * WW_RW + c] = n; q.push([c, d]); } }
    n++; }
  return L;
}
// nothing that was joined before is apart now (tiles that became a face aside)
function wwHgtKept(before, after, gone) {
  for (const open of [0, 1]) { const A = before[open], B = after[open], map = new Map();
    for (let k = 0; k < A.length; k++) { if (A[k] < 0 || gone.has(k)) continue; if (B[k] < 0) return false; const was = map.get(A[k]); if (was === undefined) map.set(A[k], B[k]); else if (was !== B[k]) return false; } }
  return true;
}
// try one plateau (seed picks its size and place); base: the level it stands on (1 for a second level on top of a first)
function wwPlateau(W, reg, S, x0, y0, seed, base) {
  const g = W.g, H = W.hgt, rnd = k => wwHash(seed, reg.cell[0] * 7 + reg.cell[1] * 3, k), ri = (k, a, b) => a + Math.floor(rnd(k) * (b - a + 1));
  const big = !base && seed % 400 < 200, w = base ? ri(1, 3, 6) : big ? ri(1, 6, 12) : ri(1, 4, 8), hh = base ? 2 : big ? ri(2, 4, S.lv2 ? 7 : 6) : ri(2, 3, 5);   // big ones first, then smaller if (WW_RW - 4 - w < 2 || WW_RH - 5 - hh < 2) return false;
  const px = x0 + ri(3, 2, WW_RW - 2 - w), py = y0 + ri(4, 2, WW_RH - 4 - hh);   // two tiles in from the land's edges, its face and the tile below it inside
  const top = [], bot = []; let t = 0, b = 0;   // the edges a little ragged: a column's top or bottom moves by a tile now and then
  for (let i = 0; i < w; i++) { if (i && rnd(10 + i) < 0.28) t = t ? 0 : 1; if (i && rnd(40 + i) < 0.28) b = b ? 0 : 1; top.push(py + t); bot.push(py + hh - 1 - b); }
  const inP = (x, y) => x >= px && x < px + w && y >= top[x - px] && y <= bot[x - px], cells = [], face = [], side = new Set(), at = (x, y) => y * WW_W + x;
  for (let i = 0; i < w; i++) { for (let y = top[i]; y <= bot[i]; y++) cells.push([px + i, y]); face.push([px + i, bot[i] + 1]); }
  const isFace = (x, y) => face.some(([a, b2]) => a === x && b2 === y), clear = (x, y) => H[at(x, y)] === base && !OW_FACES.includes(g[y][x]);
  let open = 0, trees = 0;
  for (const [x, y] of cells) { if (!clear(x, y)) return false; const c = g[y][x]; if (c !== 'T') open++; else trees++;
    for (const [a, b2] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b2; if (inP(X, Y)) continue; if (!OW_HGT_EDGE.includes(c)) return false; if (isFace(X, Y)) continue; side.add(at(X, Y)); if ('=_'.includes(c) && '=_'.includes(g[Y][X])) return false; } }
  if (open < cells.length * 0.4) return false;   // a plateau of forest would hardly show
  for (const k of side) { const x = k % WW_W, y = Math.floor(k / WW_W); if (!clear(x, y) || !OW_HGT_EDGE.includes(g[y][x])) return false; }
  let shows = 0, falls = 0; for (const [x, y] of face) { if (!clear(x, y) || !OW_HGT_EDGE.includes(g[y][x]) || !clear(x, y + 1) || isFace(x, y + 1)) return false; if (g[y][x] !== 'T') shows++; if (g[y][x] === '~') falls++; }
  if (shows < 3 || falls > (S.fall ? 2 : 0)) return false;   // a waterfall is a river's, not a lake's
  const near = (x, y) => W.keep.has(x + ',' + y); if (cells.some(([x, y]) => near(x, y)) || face.some(([x, y]) => near(x, y) || near(x, y + 1)) || [...side].some(k => near(k % WW_W, Math.floor(k / WW_W)))) return false;
  // keep track of what was there, to put it back
  const before = [wwHgtGroups(W, x0, y0, false), wwHgtGroups(W, x0, y0, true)], old = [], gone = new Set();
  const set = (x, y, c, v) => { old.push([x, y, g[y][x], H[at(x, y)]]); if (c) g[y][x] = c; H[at(x, y)] = v; };
  for (const [x, y] of cells) set(x, y, null, base + 1);
  for (const [x, y] of face) { const c = g[y][x], f = '=_'.includes(c) ? '/' : c === '~' ? '|' : S.ledge ? (c === 'T' ? null : ')') : '^'; set(x, y, f, base); if (f && f !== '/') gone.add((y - y0) * WW_RW + (x - x0)); }
  const ok = () => wwHgtKept(before, [wwHgtGroups(W, x0, y0, false), wwHgtGroups(W, x0, y0, true)], gone);
  // not joined? cut stairs into its face (in the middle first), up to three
  const can = face.filter(([x, y]) => '^)'.includes(g[y][x]) && !wwHgtSolid(g[y - 1][x], true) && !wwHgtSolid(g[y + 1][x], true) && inP(x, y - 1));
  can.sort((p, q) => Math.abs(p[0] - (px + w / 2)) - Math.abs(q[0] - (px + w / 2)));
  let good = ok();
  for (let i = 0; !good && i < Math.min(3, can.length); i++) { const [x, y] = can[i === 1 ? can.length - 1 : i === 2 ? 1 : 0]; g[y][x] = '/'; gone.delete((y - y0) * WW_RW + (x - x0)); good = ok(); }
  if (!good) { for (let i = old.length - 1; i >= 0; i--) { const [x, y, c, v] = old[i]; g[y][x] = c; H[at(x, y)] = v; } return false; }
  W.plateaus.push({ land: reg.id, x: px, y: py, w, h: hh, lv: base + 1 });
  return true;
}
function wwHeights(W) {
  W.hgt = new Int8Array(WW_W * WW_H); W.plateaus = []; W.keep = new Set();   // keep: the spots of curios and secret folk (no plateau comes near them)
  for (const L of [OW_CURIOS, OW_SECRETS]) for (const s of L) { const reg = s && s.land && s.at && wwLand(s.land); if (reg) W.keep.add((reg.cell[0] * WW_RW + s.at[0]) + ',' + (reg.cell[1] * WW_RH + s.at[1])); }
  for (const reg of WILDS_REGIONS) { const S = OW_HGT_STYLE[reg.id]; if (!S || reg.town) continue; const x0 = reg.cell[0] * WW_RW, y0 = reg.cell[1] * WW_RH;
    let made = 0; for (let a = 0; a < 400 && made < S.n; a++) if (wwPlateau(W, reg, S, x0, y0, a, 0)) made++;
    if (S.lv2) for (let a = 0; a < 300; a++) if (wwPlateau(W, reg, S, x0, y0, 1000 + a, 1)) break; }
}
// ---- drawing: a face stands up in its own tile (drawn instead of the tile)
function owDrawFace(ctx, G, x, y, px, py, t, ts, P, R) {
  const S = OW_HGT_STYLE[wwRegionAt(x, y).id] || {}, sh = townShade, stone = S.stone || '#6e6252', lip = S.lip || P.g, rect = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(px + a, py + b, w, hh); };
  const nb = (a, b) => owTile(G, x + a, y + b), still = typeof owStill === 'function' && owStill();
  if (t === ')') {   // a grassy bank: the ground below, the bank's lip and slope across its top
    rect(P.g, 0, 0, 16, 16); for (let i = 0; i < 3; i++) rect(sh(P.g, -0.1), Math.floor(R(60 + i) * 14), 10 + Math.floor(R(70 + i) * 5), 2, 1);
    rect(sh(P.g, -0.16), 0, 0, 16, 9); rect(sh(P.g, 0.12), 0, 0, 16, 2); rect(sh(P.g, -0.34), 0, 8, 16, 2);
    for (let i = 0; i < 6; i++) rect(sh(P.g, -0.06 - 0.06 * (i % 3)), Math.floor(R(80 + i) * 15), 2, 1, 2 + Math.floor(R(90 + i) * 5));
    rect('rgba(20,16,40,0.22)', 0, 10, 16, 2); rect('rgba(20,16,40,0.1)', 0, 12, 16, 2);
    if (!OW_FACES.includes(nb(-1, 0))) rect('#00000026', 0, 0, 1, 9); if (!OW_FACES.includes(nb(1, 0))) rect('#00000040', 15, 0, 1, 9);
    return;
  }
  if (t === '|') {   // falling water (lava in the Ember Peaks): streaks running down, foam where it lands
    rect(P.wa, 0, 0, 16, 16); const run = still ? 0 : ts / 55;
    for (let i = 0; i < 7; i++) { const lx = Math.floor(R(20 + i) * 15), o = Math.floor((run * (0.8 + R(30 + i) * 0.6) + R(40 + i) * 16) % 16); rect(P.wa2, lx, o, 1, 5); if (o > 11) rect(P.wa2, lx, 0, 1, o - 11); }
    rect(sh(P.wa2, 0.25), 0, 0, 16, 2); const foam = sh(P.wa2, 0.55); rect(foam, 0, 13, 16, 3);
    for (let i = 0; i < 4; i++) rect('#ffffff', 1 + Math.floor(R(50 + i) * 13), 12 + (Math.floor(run + i) % 2), 2, 2);
    return;
  }
  if (t === '/') {   // stone stairs
    rect(sh(stone, -0.35), 0, 0, 16, 16);
    for (let s = 0; s < 16; s += 4) { rect(sh(stone, 0.3), 1, s, 14, 1); rect(sh(stone, 0.08), 1, s + 1, 14, 2); rect(sh(stone, -0.28), 1, s + 3, 14, 1); }
    rect(sh(stone, -0.5), 0, 0, 1, 16); rect(sh(stone, -0.5), 15, 0, 1, 16); rect(sh(lip, -0.05), 0, 0, 16, 1);
    return;
  }
  // a cliff: layers of rock, a crack or two, the grass (or snow) of the top hanging over, darker towards its foot
  rect(stone, 0, 0, 16, 16);
  for (let s = 3; s < 15; s += 4) for (let i = 0; i < 16; i++) if (R(i * 16 + s) > 0.25) rect(sh(stone, s % 8 === 3 ? -0.18 : 0.1), i, s, 1, 1);
  for (let k = 0; k < 2; k++) { const cx = 2 + Math.floor(R(70 + k) * 12), cy = 4 + Math.floor(R(80 + k) * 7); rect(sh(stone, -0.38), cx, cy, 1, 3); rect(sh(stone, -0.38), cx + 1, cy + 2, 1, 2); }
  if (!OW_FACES.includes(nb(0, -1))) { rect(sh(lip, -0.06), 0, 0, 16, 2); for (let i = 0; i < 6; i++) rect(sh(lip, -0.1 - 0.06 * (i % 3)), Math.floor(R(90 + i) * 15), 2, 1, 1 + Math.floor(R(100 + i) * 4)); }
  for (let s = 0; s < 16; s += 2) rect(`rgba(10,8,24,${(0.2 * s / 16).toFixed(3)})`, 0, s, 16, 2);
  if (!OW_FACES.includes(nb(-1, 0))) rect('#ffffff1f', 0, 0, 1, 16); if (!OW_FACES.includes(nb(1, 0))) rect('#00000059', 14, 0, 2, 16);
  rect('#00000047', 0, 14, 16, 2);
}
// drawn over each tile once it is drawn: the shadow a face casts onto the ground below it, and on raised ground its light and its edges
function owDrawHgt(ctx, G, x, y, px, py) {
  if (!G || G.dg || G.inside || !G.W || !G.W.hgt) return;
  const t = owTile(G, x, y), up = owTile(G, x, y - 1), rect = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(px + a, py + b, w, hh); };
  if (!OW_FACES.includes(t) && OW_FACES.includes(up)) { const bank = up === ')', k = bank ? 0.2 : up === '|' ? 0.16 : 0.34, n = bank ? 5 : 10; for (let i = 0; i < n; i++) rect(`rgba(20,16,40,${(k * (1 - i / n)).toFixed(3)})`, 0, i, 16, 1); }
  const h = owHgt(G, x, y);
  if (!OW_FACES.includes(t) && owHgt(G, x - 1, y) > h && !OW_FACES.includes(owTile(G, x - 1, y))) for (let i = 0; i < 6; i++) rect(`rgba(20,16,40,${(0.3 * (1 - i / 6)).toFixed(3)})`, i, 0, 1, 16);   // raised ground to the west shades this tile
  if (h <= 0 || OW_FACES.includes(t)) return;
  const S = OW_HGT_STYLE[wwRegionAt(x, y).id] || {}, stone = S.stone || '#6e6252', sh = townShade, low = (a, b) => owHgt(G, x + a, y + b) < h && !OW_FACES.includes(owTile(G, x + a, y + b));
  rect(`rgba(255,236,190,${(0.09 * h).toFixed(2)})`, 0, 0, 16, 16);   // a level up catches more light
  if (low(0, -1)) { rect('#1c1a2299', 0, 0, 16, 1); rect('#ffffff3a', 0, 1, 16, 1); }   // the back edge
  if (low(-1, 0)) { rect(sh(stone, 0.05), 0, 0, 3, 16); rect(sh(stone, -0.25), 0, 0, 1, 16); rect('#ffffff30', 3, 0, 1, 16); }   // the sides: a strip of rock
  if (low(1, 0)) { rect(sh(stone, -0.3), 13, 0, 3, 16); rect(sh(stone, -0.5), 15, 0, 1, 16); }
  if (OW_FACES.includes(owTile(G, x, y + 1)) && owHgt(G, x, y + 1) < h) rect('#fff4c855', 0, 15, 16, 1);   // the lip above a face catches the light
}
