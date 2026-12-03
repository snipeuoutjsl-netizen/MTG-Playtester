// ---- v0.99.132 The Wilds becomes an open world (the duel, the cards and the deck stay in src/94-wilds.js). Past the town's east gate:
//  - Six lands in a 3 x 2 grid, one for each colour of Magic and the Crossroads in the middle of the bottom row, where you arrive from town:
//        The Sunlit Plains (white)   The Tidewater Isles (blue)   The Gloomfen (black)
//        The Deepwood (green)        The Crossroads               The Ember Peaks (red)
//    Each is drawn in code from a fixed seed (wwBuild), so it is the same every visit: roads, the land's wild ground (ferns, ash, wheat, bog grass,
//    reeds), trees, rocks, water or lava, a signpost at each way in and the door of its dungeon. The bridge from the Crossroads to the isles is out.
//  - Roads are safe. A step on wild ground can start a fight with the land's creatures (after 3 safe steps, 1 in 8), harder the further you go:
//    green, then red, white, black and blue. A Repel (Supplies at the Card Shop) keeps them away for a number of steps.
//  - Each land has a dungeon: guards block its halls (2 or 3 fights), a chest holds a card of its colour, and its boss waits at the back. A boss's
//    first defeat gives the land's emblem; with all five the shrine at the Crossroads calls the Spirit Dragon.
//  - Losing a fight sends you back to the camp at the Crossroads (in a dungeon: back outside its door). Nothing else is lost.
//  - Walk with the arrow keys or WASD, the touch pad, a tap (you walk there along the shortest way) or a game controller (src: wwPad).
const WW_RW = 22, WW_RH = 16, WW_W = WW_RW * 3, WW_H = WW_RH * 2;
// tier: how hard the land's creatures are (and what a win there pays); hub: where its roads meet; door: its dungeon's door (the door faces down);
// group: how many creatures a wild fight has; pool: the creatures and how often each comes
const WILDS_REGIONS = [
  { id: 'X', name: 'The Crossroads', cell: [1, 1], tier: 0, seed: 11, hub: [11, 8] },
  { id: 'G', name: 'The Deepwood', colour: 'green', cell: [0, 1], tier: 1, seed: 23, hub: [11, 8], door: [4, 4], group: [1, 2],
    pool: [['Grizzly Bears', 4], ['Giant Spider', 2], ['Centaur Courser', 2], ['Kalonian Tusker', 1]] },
  { id: 'R', name: 'The Ember Peaks', colour: 'red', cell: [2, 1], tier: 2, seed: 37, hub: [11, 8], door: [17, 4], group: [2, 3],
    pool: [['Raging Goblin', 3], ['Goblin Trailblazer', 3], ['Gray Ogre', 2], ['Boggart Brute', 2], ['Hill Giant', 2], ['Spike Jester', 1], ['Lightning Elemental', 1]] },
  { id: 'W', name: 'The Sunlit Plains', colour: 'white', cell: [0, 0], tier: 3, seed: 41, hub: [11, 8], door: [4, 4], group: [2, 3],
    pool: [['Savannah Lions', 3], ['Elite Vanguard', 3], ['Glory Seeker', 2], ['Tundra Wolves', 2], ['Youthful Knight', 2], ['Mesa Unicorn', 2], ['Knight of Meadowgrain', 1]] },
  { id: 'B', name: 'The Gloomfen', colour: 'black', cell: [2, 0], tier: 4, seed: 53, hub: [11, 8], door: [17, 4], group: [2, 3],
    pool: [['Walking Corpse', 3], ['Gutter Skulk', 3], ['Bog Imp', 2], ['Child of Night', 2], ['Typhoid Rats', 2], ['Deathgaze Cockatrice', 1]] },
  { id: 'U', name: 'The Tidewater Isles', colour: 'blue', cell: [1, 0], tier: 5, seed: 67, hub: [11, 9], door: [11, 3], group: [2, 3],
    pool: [['Coral Merfolk', 3], ['Storm Crow', 3], ['Tolarian Scholar', 2], ['Wind Drake', 2], ['Moon Heron', 2], ['Air Elemental', 1]] },
];
const wwLand = id => WILDS_REGIONS.find(r => r.id === id);
const WW_COLOUR = { G: 'G', R: 'R', W: 'W', B: 'B', U: 'U' };
// the ways between lands (there is none between the Crossroads and the isles: its bridge is out)
const WW_LINKS = [['X', 'G'], ['X', 'R'], ['G', 'W'], ['R', 'B'], ['W', 'U'], ['U', 'B']];
// The dungeons, 15 x 13 tiles: # wall, . floor, ~ water or lava, p a pillar (a stump, a brazier, a column, a grave, a crystal), c the chest,
// 1 2 3 the guards in the order you meet them (each blocks the only way on), B the boss, E the way out (you come in standing just above it).
// guards: each guard's creatures; boss: the boss (lives: how often it rises again) with its escort; chest: the card the chest holds.
const WILDS_DUNGEONS = {
  G: { name: 'The Hollow Oak', boss: 'Colossal Dreadmaw', lives: 2, escort: ['Grizzly Bears'], chest: 'Leatherback Baloth',
    guards: [['Grizzly Bears', 'Grizzly Bears'], ['Centaur Courser', 'Giant Spider']],
    map: ['###############', '#####.....#####', '####...B...####', '#####.....#####', '#######2#######', '#c...##...#...#', '#....#.....#..#',
      '##..#...~...#.#', '#...#..~~~....#', '#.......~.....#', '#######1#######', '######...######', '#######E#######'] },
  R: { name: 'The Cinder Forge', boss: 'Volcanic Dragon', lives: 3, escort: ['Goblin Trailblazer', 'Raging Goblin'], chest: 'Flametongue Kavu',
    guards: [['Raging Goblin', 'Goblin Trailblazer', 'Gray Ogre'], ['Boggart Brute', 'Hill Giant']],
    map: ['###############', '#~~##.....##~~#', '#~###..B..###~#', '#~~##.....##~~#', '###~###2###~###', '#...~~...~~...#', '#.#..~~.~~..#.#',
      '#c#...~.~...#.#', '#.###.....###.#', '#.............#', '#######1#######', '#~~~~~...~~~~~#', '#######E#######'] },
  W: { name: 'Sunspire Keep', boss: 'Serra Angel', lives: 3, escort: ['Youthful Knight', 'Knight of Meadowgrain'], chest: 'Knight of Meadowgrain',
    guards: [['Elite Vanguard', 'Savannah Lions', 'Glory Seeker'], ['Mesa Unicorn', 'Tundra Wolves', 'Youthful Knight']],
    map: ['###############', '##p..p...p..p##', '##.....B.....##', '##p..p...p..p##', '#######2#######', '#...p.....p...#', '#.............#',
      '#.p.p.....p.p.#', '#c............#', '####.......####', '#######1#######', '#####p...p#####', '#######E#######'] },
  B: { name: 'The Gloom Crypt', boss: 'Vampire Nighthawk', lives: 4, escort: ['Typhoid Rats', 'Walking Corpse'], chest: 'Vampire Nighthawk',
    guards: [['Walking Corpse', 'Gutter Skulk', 'Typhoid Rats'], ['Bog Imp', 'Child of Night', 'Gutter Skulk'], ['Deathgaze Cockatrice', 'Walking Corpse']],
    map: ['###############', '#~~#.......#~~#', '#~~#...B...#~~#', '#~~##.....##~~#', '#######3#######', '#.p.p.....p.p.#', '#.............#',
      '#######2#######', '#c..p.....p...#', '#.............#', '#######1#######', '######...######', '#######E#######'] },
  U: { name: 'The Tidal Grotto', boss: 'Mahamoti Djinn', lives: 3, escort: ['Moon Heron', 'Wind Drake'], chest: 'Air Elemental',
    guards: [['Coral Merfolk', 'Storm Crow', 'Tolarian Scholar'], ['Wind Drake', 'Moon Heron'], ['Air Elemental', 'Storm Crow']],
    map: ['###############', '#~~~~.....~~~~#', '#~~~...B...~~~#', '#~~~~.....~~~~#', '#######3#######', '#c....~.~.....#', '#~~~..~.~..~~~#',
      '#.............#', '######~2~######', '#~...~...~...~#', '######~1~######', '######...######', '#######E#######'] },
};
// the shrine at the Crossroads: with all five emblems the Spirit Dragon comes
const WILDS_SHRINE = { name: 'The Shrine of Five', boss: 'Scion of Ugin', lives: 5, escort: ['Air Elemental', 'Serra Angel', 'Hill Giant'] };
const WW_CAMP = [WW_RW + 7, WW_RH + 11];          // where you wake up after losing (by the campfire at the Crossroads)
const WW_ARRIVE = [WW_RW + 11, WW_RH + 14];       // where you arrive from town (the road just inside the Crossroads' south edge)
// a small seeded random number generator (the same land every visit), and a hash for the details drawn on a tile
const wwRng = seed => { let s = seed % 2147483647 || 1; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const wwHash = (x, y, k) => { let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(k + 3, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// ---- the world's tiles: . ground, , wild ground (fights), = road, B bridge, ~ water (lava in the Ember Peaks, bog in the Gloomfen), T a tree, rock or
// bush, S a signpost, D a dungeon door with K its walls, C the tent and F the campfire at the camp, H the shrine, b the broken bridge, E the road to town
let wwWorldCache = null;
function wwWorld() { return wwWorldCache || (wwWorldCache = wwBuild()); }
function wwBuild() {
  const g = Array.from({ length: WW_H }, () => Array(WW_W).fill('T')), signs = {};
  for (const reg of WILDS_REGIONS) wwBuildLand(g, reg, signs);
  // the ways between two lands: a road through both lands' edges, three tiles wide (on the isles' water, a bridge one tile wide)
  for (const [a, b] of WW_LINKS) {
    const A = wwLand(a), B = wwLand(b), side = A.cell[1] === B.cell[1];
    for (const d of [-1, 0, 1]) for (const k of [0, 1]) {
      let x, y; if (side) { const L = A.cell[0] < B.cell[0] ? A : B; x = (L.cell[0] + 1) * WW_RW - 1 + k; y = L.cell[1] * WW_RH + 8 + d; }
      else { const T = A.cell[1] < B.cell[1] ? A : B; x = T.cell[0] * WW_RW + 11 + d; y = (T.cell[1] + 1) * WW_RH - 1 + k; }
      const c = g[y][x]; g[y][x] = d ? (c === '~' ? '~' : '.') : (c === '~' ? 'B' : '=');
    }
  }
  return { g, signs };
}
function wwBuildLand(g, reg, signs) {
  const rnd = wwRng(reg.seed), x0 = reg.cell[0] * WW_RW, y0 = reg.cell[1] * WW_RH, id = reg.id, isle = id === 'U';
  const inside = (x, y) => x > 0 && y > 0 && x < WW_RW - 1 && y < WW_RH - 1;
  const get = (x, y) => g[y0 + y][x0 + x], set = (x, y, c) => { if (x >= 0 && y >= 0 && x < WW_RW && y < WW_RH) g[y0 + y][x0 + x] = c; };
  const blobs = (n, r0, r1, c, on) => { for (let k = 0; k < n; k++) { const cx = 1 + rnd() * (WW_RW - 2), cy = 1 + rnd() * (WW_RH - 2), rr = r0 + rnd() * (r1 - r0);
    for (let y = Math.floor(cy - rr); y <= Math.ceil(cy + rr); y++) for (let x = Math.floor(cx - rr); x <= Math.ceil(cx + rr); x++)
      if (inside(x, y) && (x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= rr * rr && (!on || on.includes(get(x, y)))) set(x, y, c); } };
  for (let y = 0; y < WW_RH; y++) for (let x = 0; x < WW_RW; x++) set(x, y, inside(x, y) ? (isle ? '~' : '.') : (isle ? '~' : 'T'));
  if (id === 'X') { for (let x = 0; x < WW_RW; x++) set(x, 0, '~'); blobs(9, 0.6, 1.3, 'T', '.'); blobs(5, 1, 2, ',', '.'); }   // the Crossroads' "wild" ground is flowers: no fights there
  if (id === 'G') { blobs(15, 1.8, 3.2, ',', '.'); blobs(34, 0.7, 1.9, 'T', '.,'); blobs(2, 1, 1.6, '~', '.,'); }
  if (id === 'R') { blobs(13, 1.8, 3, ',', '.'); blobs(16, 0.7, 1.7, 'T', '.,'); blobs(7, 0.9, 2, '~', '.,'); }
  if (id === 'W') { blobs(19, 1.8, 3.4, ',', '.'); blobs(10, 0.5, 1.3, 'T', '.,'); blobs(2, 1, 1.7, '~', '.,'); }
  if (id === 'B') { blobs(15, 1.8, 3, ',', '.'); blobs(11, 1.1, 2.3, '~', '.,'); blobs(15, 0.5, 1.3, 'T', '.,'); }
  if (isle) { blobs(15, 1.6, 3.4, '.', '~'); blobs(9, 1.2, 2.4, ',', '.'); blobs(8, 0.4, 0.8, 'T', '.'); }
  // roads: from each way in to the hub, by a bend in the land's lower part (rows 6 to 13, clear of the dungeon's door)
  const hub = reg.hub, pave = (pts, wild) => { for (const [x, y] of pts) { const c = get(x, y); set(x, y, c === '~' || c === 'B' ? 'B' : wild ? ',' : '='); } };
  const line = (ax, ay, bx, by, hFirst) => { const out = []; let x = ax, y = ay; out.push([x, y]); const sx = () => { while (x !== bx) { x += Math.sign(bx - x); out.push([x, y]); } }, sy = () => { while (y !== by) { y += Math.sign(by - y); out.push([x, y]); } }; if (hFirst) { sx(); sy(); } else { sy(); sx(); } return out; };
  const ends = [];
  for (const [a, b] of WW_LINKS) { if (a !== id && b !== id) continue; const o = wwLand(a === id ? b : a);
    ends.push(o.cell[1] === reg.cell[1] ? (o.cell[0] < reg.cell[0] ? [1, 8, o] : [WW_RW - 2, 8, o]) : (o.cell[1] < reg.cell[1] ? [11, 1, o] : [11, WW_RH - 2, o])); }
  if (id === 'X') ends.push([11, WW_RH - 1, null], [11, 1, null]);
  for (const [ex, ey] of ends) { const mx = Math.max(2, Math.min(WW_RW - 3, Math.round((ex + hub[0]) / 2 + (rnd() - 0.5) * 6))), my = Math.max(6, Math.min(WW_RH - 3, Math.round((ey + hub[1]) / 2 + (rnd() - 0.5) * 6)));
    pave(line(ex, ey, mx, my, rnd() < 0.5)); pave(line(mx, my, hub[0], hub[1], rnd() < 0.5)); }
  // the dungeon's door, with a clearing in front; its path leaves the road for wild ground on the last 5 tiles
  if (reg.door) { const [dx, dy] = reg.door;
    for (let y = dy - 2; y <= dy + 1; y++) for (let x = dx - 2; x <= dx + 2; x++) if (inside(x, y)) set(x, y, '.');
    const pts = line(hub[0], hub[1], dx, dy + 1, rnd() < 0.5); pave(pts.slice(0, Math.max(1, pts.length - 5))); pave(pts.slice(Math.max(1, pts.length - 5)), true);
    for (const [x, y] of [[dx - 1, dy - 1], [dx, dy - 1], [dx + 1, dy - 1], [dx - 1, dy], [dx + 1, dy]]) set(x, y, 'K'); set(dx, dy, 'D'); }
  // the Crossroads: the road to town at its south edge, the camp, the shrine and the broken bridge north
  if (id === 'X') {
    for (let y = 9; y <= 13; y++) for (let x = 4; x <= 10; x++) set(x, y, '.');
    set(5, 10, 'C'); set(7, 12, 'F'); set(11, WW_RH - 1, 'E'); set(11, 0, 'b');
    for (let y = 3; y <= 7; y++) for (let x = 13; x <= 18; x++) set(x, y, '.');
    pave(line(hub[0], hub[1], 16, 6, true)); set(16, 5, 'H');
  }
  if (isle) set(11, WW_RH - 1, 'b');   // the other end of the broken bridge
  // a signpost by each way in, and by the town road and the broken bridge at the Crossroads
  const sign = (ex, ey, text) => { for (const [x, y] of [[ex + 1, ey - 1], [ex - 1, ey - 1], [ex + 1, ey + 1], [ex - 1, ey + 1], [ex + 2, ey - 1], [ex - 2, ey + 1]])
    if (inside(x, y) && !'=BDKSEHCFb'.includes(get(x, y))) { set(x, y, 'S'); signs[(x0 + x) + ',' + (y0 + y)] = text; return; } };
  const about = r => r.id === 'X' ? 'The Crossroads: the camp, the shrine and the road to Alexandria Town.' : `${r.name}, the ${r.colour} land. Danger: ${'★'.repeat(r.tier)}${'☆'.repeat(5 - r.tier)}. ${WILDS_DUNGEONS[r.id].name} lies somewhere within.`;
  for (const [ex, ey, o] of ends) if (o) sign(ex, ey, `This way: ${about(reg)}`);
  if (id === 'X') { sign(11, WW_RH - 2, 'South: Alexandria Town. West: the Deepwood, the green land, the place to start. East: the Ember Peaks.'); sign(11, 2, 'The bridge north to the Tidewater Isles is out. Go round by the Sunlit Plains or the Gloomfen.'); }
}
const wwRegionAt = (x, y) => WILDS_REGIONS.find(r => r.cell[0] === Math.floor(x / WW_RW) && r.cell[1] === Math.floor(y / WW_RH)) || WILDS_REGIONS[0];
const wwDoorAt = id => { const r = wwLand(id); return [r.cell[0] * WW_RW + r.door[0], r.cell[1] * WW_RH + r.door[1]]; };
