// ---- Nights in the Open World: time passes as you walk there (not in town, and not in the Wilds trail).
//  - A day is OW_DAY steps long: morning, afternoon, dusk, then night from OW_NIGHT on. The clock and the day are in the world's save (clock, day);
//    a save from before nights starts in the morning of day 1. Steps inside a dungeon count too, though you only see the dark outside.
//  - By night the map is dark, with light round you, the camp's fire, the springs and the waystones you touched. The wild ground has the land's
//    stronger creatures and some that come out only then (night in WILDS_REGIONS, src/95-open-world-lands.js). A night win pays half as much
//    again, and drops more (OW_DROPS, src/95-world-expedition.js): a creature of the night can drop its own card, which no shop sells.
//  - Resting at the camp you choose to wake in the morning or at night. Losing a fight, you wake in the morning.
//  - Each rest and each new day puts new bounties on the quest board in town (src/95-open-world-bounties.js).
const OW_DAY = 360, OW_NOON = 100, OW_DUSK = 200, OW_NIGHT = 240, OW_DAWN = 345;
const owIsNight = st => (st.clock || 0) >= OW_NIGHT;
const owHour = c => c < OW_NOON ? 'morning' : c < OW_DUSK ? 'afternoon' : c < OW_NIGHT ? 'dusk' : 'night';
// how dark it is (0 = day, 1 = deep night)
function owDark(c) { c = c || 0; if (c < OW_DUSK) return 0; if (c < OW_NIGHT) return (c - OW_DUSK) / (OW_NIGHT - OW_DUSK); return c < OW_DAWN ? 1 : Math.max(0, (OW_DAY - c) / (OW_DAY - OW_DAWN)); }
// "Day 3, dusk", and what comes next
const owTimeText = st => `Day ${st.day}, ${owHour(st.clock)}`;
const owTimeNext = st => { const n = (owIsNight(st) ? OW_DAY : OW_NIGHT) - st.clock; return `${owIsNight(st) ? 'The sun rises' : 'Night falls'} in ${n} step${n === 1 ? '' : 's'}.`; };
// the creatures of a land that come out only at night
const owNightOnly = reg => reg.night ? reg.night.pool.map(p => p[0]).filter(n => !reg.pool.some(p => p[0] === n)) : [];
// a step: the clock moves on. True when the night begins or ends (what that says is owTurned)
function owTick(st) {
  const was = owIsNight(st); st.clock = (st.clock || 0) + 1;
  if (st.clock >= OW_DAY) { st.clock = 0; st.day++; st.fresh = true; }
  return was !== owIsNight(st);
}
// the night has just begun or ended: say so. The first night ever is explained in a window (true: the step stops there), unless the step
// ended on a door or a chest (busy)
function owTurned(st, busy) {
  if (!owIsNight(st)) { owSay(st.dg || st.room ? 'Outside, the sun comes up.' : 'The sun comes up. There are new bounties on the quest board in town.'); return false; }
  if (st.nights || busy) { owSay(st.dg || st.room ? 'Outside, night falls.' : 'Night falls. Stronger creatures come out, and they carry more.'); return false; }
  st.nights = true; owSave(st);
  wildsDialog('Night falls', ['By night the wild ground has stronger creatures, and some that come out only then. They pay more and drop more, and a creature of the night sometimes drops its own card.', 'Roads stay safe. The night passes as you walk; at the camp you can rest till morning, or till night.'], [{ text: 'Go on', primary: true }], null, true);
  return true;
}
// resting moves the clock to the next morning or the next nightfall
function owWake(st, night) { if (!night || owIsNight(st)) st.day++; st.clock = night ? OW_NIGHT : 0; st.fresh = true; return st; }
// ---- drawing the dark: over the finished map, in blocks of 4 pixels with rings of light, so it stays pixel art
const OW_LIGHT = { F: 66, V: 30, Y: 30, H: 34, D: 26, l: 44, d: 22, m: 18 };   // v0.99.154 the towns' lamps, doors and stalls
function owLights(r, st, ox, oy) {
  const R0 = st.lantern ? 86 : 50, L = r.lampAt ? [[r.lampAt[0], r.lampAt[1], R0 * Math.min(1.3, r.lampAt[2])]] : r.lampOff ? [] : [[Math.round(r.fx * TS) - ox + 8, Math.round(r.fy * TS) - oy + 8, R0]],   // v0.99.155 the Lantern; v0.99.166 its light is where it is, in your hand (none while it hangs dark at your belt)
    x0 = Math.floor(ox / TS) - 4, y0 = Math.floor(oy / TS) - 4;
  for (let y = y0; y <= y0 + r.vh + 9; y++) for (let x = x0; x <= x0 + r.vw + 9; x++) { const t = owTile(r.G, x, y), R = OW_LIGHT[t]; if (!R || x < 0 || y < 0) continue;
    const id = wwRegionAt(x, y).id; if ((t === 'V' && st.revived.includes(id)) || (t === 'Y' && !owWays(st).includes(id)) || (t === 'H' && owEmblems(st) < 5)) continue; L.push([x * TS - ox + 8, y * TS - oy + 8, R]); }
  for (const w of owWalkersHere(r)) if (w.lampAt) L.push([w.lampAt[0], w.lampAt[1], 38]);   // v0.99.168 townsfolk out at night carry lanterns
  return L;
}
function owDrawDark(ctx, r, st, ox, oy, ts) {
  const k = owDark(st.clock); if (k <= 0 || r.G.dg || r.G.inside || owLightLive()) return;   // v0.99.163 with the lighting on, the light layer lights the night
  const low = 1 - k, mix = (a, b) => Math.round(a * k + b * low), col = `${mix(8, 120)},${mix(12, 52)},${mix(52, 20)}`;   // a low sun is warm, the night is blue
  const W = r.vw * TS, H = r.vh * TS, q = 4, L = owLights(r, st, ox, oy), base = 0.66 * k, rings = [1, 0.74, 0.42, 0.1].map(a => `rgba(${col},${(base * a).toFixed(3)})`);
  for (let y = 0; y < H; y += q) { let from = 0, was = -1;
    for (let x = 0; x <= W; x += q) { let g = 0;
      if (x < W) for (const [lx, ly, R] of L) { const dx = x + q / 2 - lx, dy = y + q / 2 - ly; if (Math.abs(dx) > R || Math.abs(dy) > R) continue; const d = Math.sqrt(dx * dx + dy * dy) / R, n = d < 0.5 ? 3 : d < 0.76 ? 2 : d < 1 ? 1 : 0; if (n > g) g = n; } else g = -2;
      if (g !== was) { if (was >= 0) { ctx.fillStyle = rings[was]; ctx.fillRect(from, y, x - from, q); } was = g; from = x; } } }
  if (k > 0.6) for (let y = Math.floor(oy / TS); y <= Math.floor(oy / TS) + r.vh; y++) for (let x = Math.floor(ox / TS); x <= Math.floor(ox / TS) + r.vw; x++) {   // fireflies over the wild ground
    if (owTile(r.G, x, y) !== ',' || wwHash(x, y, 41) > 0.14) continue; const p = ts / 900 + wwHash(x, y, 42) * 6; if (Math.sin(p) < 0.2) continue;
    ctx.fillStyle = (OW_PAL[wwRegionAt(x, y).id] || OW_PAL.X).tuft; ctx.fillRect(Math.round(x * TS - ox + 8 + Math.sin(p * 0.7) * 5), Math.round(y * TS - oy + 5 + Math.cos(p * 0.5) * 3), 1, 1); }
}
// the battle backdrop by night: the same scene in the dark, with stars and a moon
function owNightScene(cv) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, hz = H * 0.42;
  ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#4a569a'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#5a5a9a'; ctx.fillRect(0, 0, W, Math.round(hz * 0.7)); ctx.globalCompositeOperation = 'source-over';
  for (let k = 0; k < W * hz / 90; k++) { ctx.fillStyle = wwHash(k, 3, 51) < 0.75 ? '#fff4d6' : '#9fd3ff'; ctx.fillRect(Math.floor(wwHash(k, 1, 52) * W), Math.floor(wwHash(k, 2, 53) * hz * 0.5), 1, 1); }
  const mx = Math.round(W * 0.8), my = Math.round(hz * 0.16); ctx.fillStyle = '#f4ecd8'; ctx.fillRect(mx + 1, my, 5, 7); ctx.fillRect(mx, my + 1, 7, 5); ctx.fillStyle = '#d8ccb0'; ctx.fillRect(mx + 2, my + 2, 2, 1); ctx.fillRect(mx + 4, my + 4, 1, 2);
}
