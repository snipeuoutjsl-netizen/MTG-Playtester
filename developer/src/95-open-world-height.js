// ---- v0.99.169 height (the owner: "We need to find a way to add verticality to the game as well so it doesn't feel so flat"), drawn by hand for each
// land since v0.99.173 (the owner: "If were adding cliffs or height it needs to fit into the world. Not just placed randomly"; before that a
// generator put blocks wherever they closed no path). How the high ground is laid out, so the next land fits in with it:
//  - It belongs to something: the ridge the wood grows on, the hill a keep stands on, a mesa, the wall a foundry stands behind. It runs back (north) to
//    the land's own trees, rocks or sea, so what you see of it is its front.
//  - A cliff ends in trees, rocks, water or the land's edge, never in the open. A field, a lake or a yard is all on one level.
//  - A road climbs straight up it, the full width of the road; water comes over it as a fall into the water below; the way to a door has its stairs.
//  - Flat country stays flat: the fen, the towns.
// OW_HGT: per land, blocks of [level, first column, last column, first row, last row]; the highest that covers a tile counts. Under the south edge of
// high ground as many rows as it is levels high become its face: '^' cliff (solid), '/' stairs where the map has a road, '|' a fall where it has water,
// or in the plains ')' a grassy bank you can hop down (walk into it from above) but not climb. Trees and buildings there stay as they are.
// You change level only on stairs (straight up or down), by hopping a bank, or through a way that opens in a cliff (cracked rock).
const OW_FACES = '^/)|';
const OW_HGT = {
  X: [[1, 18, 29, 2, 7]],                                                             // the Shrine of Five on its terrace
  G: [[1, 0, 17, 0, 6], [1, 18, 29, 0, 5]],                                                         // the wooded ridge; the river falls from it by the Hollow Oak
  W: [[1, 0, 16, 0, 4], [1, 17, 29, 0, 5]],                                           // the upland Sunspire Keep looks out from
  R: [[1, 0, 29, 0, 14], [1, 0, 7, 0, 15], [1, 26, 29, 0, 15], [3, 0, 8, 0, 5], [3, 9, 11, 0, 4], [2, 18, 19, 0, 0], [2, 20, 29, 0, 1]],                        // a pass between a high mesa and the crater's rim; the south a step down
  B: [[1, 18, 25, 0, 5], [1, 26, 29, 0, 4]],                                                          // the crypt's mound, over the bog
  U: [[1, 20, 28, 4, 5], [1, 21, 27, 3, 6], [1, 23, 26, 3, 7]],                       // the grotto's island, a rock in the sea
  F: [[1, 0, 16, 0, 12], [1, 17, 21, 0, 11], [1, 22, 29, 0, 12], [2, 0, 29, 0, 5], [2, 0, 6, 0, 7], [2, 22, 29, 0, 7], [3, 0, 29, 0, 3]],   // up past the tarn and the snowfield to the Frozen Hall
  A: [[2, 0, 29, 0, 4]],                                                              // the Foundry's yard behind its wall, over the oil
  P: [[1, 0, 4, 0, 7], [1, 5, 17, 0, 6], [1, 18, 24, 0, 4], [1, 25, 29, 0, 3]],                                           // the escarpment, with the camp in its lee
};
// stone: the rock of its cliffs; lip: the grass (or snow) along the top; bank: grassy banks rather than cliffs; sea: its cliffs stand in the sea
const OW_HGT_STYLE = {
  X: { stone: '#8a8694' }, W: { bank: 1 }, B: { stone: '#565044' }, G: { stone: '#6a6a5a' }, U: { stone: '#a8946e', sea: 1 }, R: { stone: '#6a4438' },
  F: { stone: '#7c8494', lip: '#e8eff6' }, A: { stone: '#6e5a4a', wall: 1 }, Z: { stone: '#5a5080' }, P: { stone: '#9a9284' },
};
const owHgt = (G, x, y) => { const H = G && !G.dg && !G.inside && G.W && G.W.hgt; return H && x >= 0 && y >= 0 && x < WW_W && y < WW_H ? H[y * WW_W + x] : 0; };
// how much lower a tile beside this one is (0 if it is in another land: each land's levels are its own)
const owHgtDrop = (G, x, y, a, b) => Math.floor(x / WW_RW) !== Math.floor((x + a) / WW_RW) || Math.floor(y / WW_RH) !== Math.floor((y + b) / WW_RH) ? 0 : owHgt(G, x, y) - owHgt(G, x + a, y + b);
// is a step from one tile to the next (side by side or corner to corner) blocked by a change of level? Stairs join the levels straight up and down.
const OW_HGT_WAYS = '/voxgi';   // (a way that opens in a cliff's face is a way through it: shut, it is solid anyway)
function owHgtStep(W, fx, fy, tx, ty) {
  if (Math.floor(fx / WW_RW) !== Math.floor(tx / WW_RW) || Math.floor(fy / WW_RH) !== Math.floor(ty / WW_RH)) return false;
  const H = W.hgt, a = H[fy * WW_W + fx], b = H[ty * WW_W + tx]; if (a === b) return false;
  return !(fx === tx && (OW_HGT_WAYS.includes(W.g[fy][fx]) || OW_HGT_WAYS.includes(W.g[ty][tx])));
}
const owHgtBlocks = (G, fx, fy, tx, ty) => !!(G && !G.dg && !G.inside && G.W && G.W.hgt) && tx >= 0 && ty >= 0 && tx < WW_W && ty < WW_H && fx >= 0 && fy >= 0 && fx < WW_W && fy < WW_H && owHgtStep(G.W, fx, fy, tx, ty);
// the levels, and the faces under them
function wwHeights(W) {
  W.hgt = new Int8Array(WW_W * WW_H); const g = W.g, H = W.hgt;
  for (const reg of WILDS_REGIONS) { const blocks = OW_HGT[reg.id]; if (!blocks) continue; const x0 = reg.cell[0] * WW_RW, y0 = reg.cell[1] * WW_RH, S = OW_HGT_STYLE[reg.id] || {};
    for (const [lv, a, b, c, d] of blocks) for (let y = c; y <= d; y++) for (let x = a; x <= b; x++) { const k = (y0 + y) * WW_W + x0 + x; H[k] = Math.max(H[k], lv); }
    for (let x = x0; x < x0 + WW_RW; x++) for (let y = y0; y < y0 + WW_RH - 1; y++) { const drop = H[y * WW_W + x] - H[(y + 1) * WW_W + x];
      for (let k = 1; k <= drop && y + k < y0 + WW_RH; k++) { const c = g[y + k][x]; g[y + k][x] = '=_'.includes(c) ? '/' : c === '~' ? (S.sea ? '^' : '|') : '.,*'.includes(c) ? (S.bank ? ')' : '^') : c; }
      if (drop > 0) y += drop; } }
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
  if (S.wall) { for (let i = 0; i < 16; i += 8) { rect(sh(stone, -0.3), i, 0, 1, 16); rect(sh(stone, 0.22), i + 3, 5, 1, 1); rect(sh(stone, 0.22), i + 3, 12, 1, 1); } rect(sh(stone, -0.34), 0, 8, 16, 1); }   // plates and rivets
  if (!OW_FACES.includes(nb(0, 1))) rect('#00000047', 0, 14, 16, 2);
  if (S.sea && nb(0, 1) === '~') { const w = still ? 0 : Math.floor(ts / 400 + x) % 3; rect(sh(P.wa, -0.1), 0, 14, 16, 2); rect('#dff2f8', 0, 13, 16, 1); for (let i = 0; i < 4; i++) rect('#ffffff', (i * 4 + w) % 15, 12 + (i + w) % 2, 2, 1); }   // surf at its foot
}
// drawn over each tile once it is drawn: the shadow a face casts onto the ground below it, and on raised ground its light and its edges
function owDrawHgt(ctx, G, x, y, px, py) {
  if (!G || G.dg || G.inside || !G.W || !G.W.hgt) return;
  const t = owTile(G, x, y), up = owTile(G, x, y - 1), rect = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(px + a, py + b, w, hh); };
  if (!OW_FACES.includes(t) && OW_FACES.includes(up)) { const bank = up === ')', k = bank ? 0.2 : up === '|' ? 0.16 : 0.34, n = bank ? 5 : 10; for (let i = 0; i < n; i++) rect(`rgba(20,16,40,${(k * (1 - i / n)).toFixed(3)})`, 0, i, 16, 1); }
  const h = owHgt(G, x, y), id = wwRegionAt(x, y).id, S = OW_HGT_STYLE[id] || {}, stone = S.stone || '#6e6252', sh = townShade;
  if (id === 'Z' && t === '~' && up !== '~' && up !== 'T' && up !== 'B' && y % WW_RH) {   // the Rift's islands float: the rock under each hangs over the void
    const deep = i => 7 + Math.floor(wwHash(x * 16 + i, y, 9) * 5) - (owTile(G, x - 1, y - 1) === '~' ? Math.max(0, 6 - i) : 0) - (owTile(G, x + 1, y - 1) === '~' ? Math.max(0, i - 9) : 0);
    for (let i = 0; i < 16; i++) { const d = Math.max(2, deep(i)); rect(sh(stone, -0.12 - 0.1 * (i % 3)), i, 0, 1, d); rect(sh(stone, -0.5), i, Math.floor(d * 0.6), 1, d - Math.floor(d * 0.6)); } rect(sh(stone, 0.3), 0, 0, 16, 1); }
  if (!OW_FACES.includes(t) && owHgtDrop(G, x, y, -1, 0) < 0 && !OW_FACES.includes(owTile(G, x - 1, y))) for (let i = 0; i < 6; i++) rect(`rgba(20,16,40,${(0.3 * (1 - i / 6)).toFixed(3)})`, i, 0, 1, 16);   // raised ground to the west shades this tile
  if (h <= 0 || OW_FACES.includes(t)) return;
  const low = (a, b) => owHgtDrop(G, x, y, a, b) > 0 && !OW_FACES.includes(owTile(G, x + a, y + b));
  rect(`rgba(255,236,190,${(0.03 * h).toFixed(2)})`, 0, 0, 16, 16);   // a level up catches more light
  if (OW_TREEY.includes(t) && !'RP'.includes(id)) return;   // trees hide the edge they stand on
  if (low(0, -1)) { rect('#1c1a2299', 0, 0, 16, 1); rect('#ffffff3a', 0, 1, 16, 1); }   // the back edge
  if (low(-1, 0)) { for (let j = 0; j < 16; j += 2) { const d = 3 + Math.floor(wwHash(x, y * 8 + j, 3) * 2); rect(sh(stone, j % 4 ? 0.04 : -0.08), 0, j, d, 2); rect('#ffffff30', d, j, 1, 2); } rect(sh(stone, -0.3), 0, 0, 1, 16); }   // the sides: a strip of rock
  if (low(1, 0)) { for (let j = 0; j < 16; j += 2) { const d = 3 + Math.floor(wwHash(x, y * 8 + j, 4) * 2); rect(sh(stone, j % 4 ? -0.24 : -0.34), 16 - d, j, d, 2); } rect(sh(stone, -0.5), 15, 0, 1, 16); }
  if (OW_FACES.includes(owTile(G, x, y + 1)) && owHgtDrop(G, x, y, 0, 1) > 0) rect('#fff4c855', 0, 15, 16, 1);   // the lip above a face catches the light
}
