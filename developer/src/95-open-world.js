// ---- v0.99.136 The Open World, past the north gate of Alexandria Town, which opens once the Wilds (the training grounds, src/94-wilds.js) are cleared.
// Built on the draft of 3 December (branch claude/blissful-hamilton-bp8gl8). The duel, the cards and the deck stay in src/94-wilds.js. The world:
//  - Six lands in a 3 x 2 grid, one for each colour of Magic and the Crossroads in the middle of the bottom row, where you arrive from town:
//        The Sunlit Plains (white)   The Tidewater Isles (blue)   The Gloomfen (black)
//        The Deepwood (green)        The Crossroads               The Ember Peaks (red)
//    Each is drawn in code from a fixed seed (wwBuild), so it is the same every visit: roads, the land's wild ground (ferns, ash, wheat, bog grass,
//    reeds), trees, rocks, water or lava, a signpost at each way in and the door of its dungeon. The bridge from the Crossroads to the isles is out.
//  - Roads are safe. A step on wild ground can start a fight with the land's creatures (after 3 safe steps, 1 in 8), harder the further you go:
//    green, then red, white, black and blue. A Repel (Supplies at the Card Shop) keeps them away for a number of steps.
//  - Each land has a dungeon: guards block its halls (2 or 3 fights), a chest holds a card of its colour, and its boss waits at the back. A boss's
//    first defeat gives the land's emblem; with all five the shrine at the Crossroads calls the Spirit Dragon.
//  - v0.99.138 an expedition (src/95-world-expedition.js): life, mana level and used cards carry over between fights; the camp rests you; a revival
//    spring in each land brings used cards back. Losing a fight: you wake at the camp, rested. Nothing else is lost.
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
  const springs = owPlaceSprings(g);   // v0.99.138 a revival spring in each land
  return { g, signs, springs };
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
// ================================================================ v0.99.136 playing the Open World
// Saved in 'mtgpt.world': where you are (x, y, dir; dg = inside a dungeon), safe (wild steps since the last fight), repel (steps left), bag.repel
// (Repels to use), bosses (lands whose boss you beat: their emblems; 'S' = the Shrine), chests (opened), guards (per land, how many guards beaten).
const OW_KEY = 'mtgpt.world', OW_SAFE = 3, OW_ODDS = 8, OW_REPEL_STEPS = 60, OW_REPEL_PACK = 3, OW_REPEL_PRICE = 30, OW_VW = 15, OW_VH = 11;
const OW_SCENE = { X: 0, G: 0, R: 4, W: 3, B: 2, U: 4, dungeon: 5, shrine: 6 };   // the battle backdrop for each land (WILDS_SCENES, src/94-wilds.js)
const OW_PAL = {
  X: { g: '#6aa84f', w: '#5a9a42', tr: '#2f6b2a', tr2: '#3f8a35', wa: '#2f6fb5', wa2: '#5a9ae0', road: '#c9a86a', tuft: '#ffd447' },
  G: { g: '#4f9a3a', w: '#3a7f2c', tr: '#1f5020', tr2: '#2f6b2a', wa: '#2f6fb5', wa2: '#5a9ae0', road: '#b8955a', tuft: '#8fd06a' },
  R: { g: '#8a6a4a', w: '#6e4e38', tr: '#5a4a44', tr2: '#7a6a60', wa: '#d8502a', wa2: '#ffb347', road: '#b0906a', tuft: '#3a2a24' },
  W: { g: '#b8c46a', w: '#c8b45a', tr: '#6a8a3a', tr2: '#8aaa4a', wa: '#3f7fc5', wa2: '#7ab0e8', road: '#d8c090', tuft: '#f4e3a0' },
  B: { g: '#4a5a46', w: '#3a4a38', tr: '#2a3428', tr2: '#3a4636', wa: '#35524f', wa2: '#6a8a7a', road: '#8a8070', tuft: '#7a9a6a' },
  U: { g: '#e0d49a', w: '#8aaa62', tr: '#3f8a35', tr2: '#5fa548', wa: '#2f6fb5', wa2: '#7ab8f0', road: '#c9b07a', tuft: '#5f8a3a' },
};
const OW_DG_PAL = { G: { wall: '#3a2a1a', floor: '#5a4a32', wa: '#2f6fb5', wa2: '#5a9ae0', p: '#6a4a24' }, R: { wall: '#3a2420', floor: '#5a3a2a', wa: '#d8502a', wa2: '#ffb347', p: '#ffb347' },
  W: { wall: '#8a8478', floor: '#c8bca0', wa: '#3f7fc5', wa2: '#7ab0e8', p: '#e8e0d0' }, B: { wall: '#2a2430', floor: '#3e3646', wa: '#35524f', wa2: '#6a8a7a', p: '#8a8a9a' }, U: { wall: '#2a4a5a', floor: '#4a7a7a', wa: '#2f6fb5', wa2: '#7ab8f0', p: '#9fe8ff' } };
const owNum = (v, d) => Number.isFinite(+v) ? +v : d;
function owState() {
  const v = lsGet(OW_KEY, null) || {}, lands = WILDS_REGIONS.filter(r => r.door).map(r => r.id), list = (a, ok) => Array.isArray(a) ? [...new Set(a.filter(ok))] : [];
  const dg = v.dg && WILDS_DUNGEONS[v.dg.id] ? { id: v.dg.id } : null, bagN = k => Math.max(0, owNum(v.bag && v.bag[k], 0));
  const used = {}; if (v.used && typeof v.used === 'object') for (const [n, k] of Object.entries(v.used)) if (WILDS_CARDS[n] && Math.floor(+k) > 0) used[n] = Math.floor(+k);
  return { x: owNum(v.x, WW_ARRIVE[0]), y: owNum(v.y, WW_ARRIVE[1]), dir: ['up', 'down', 'left', 'right'].includes(v.dir) ? v.dir : 'up', dg, safe: Math.max(0, owNum(v.safe, 0)), repel: Math.max(0, owNum(v.repel, 0)), bag: { repel: bagN('repel'), potion: bagN('potion'), elixir: bagN('elixir') },
    bosses: list(v.bosses, id => lands.includes(id) || id === 'S'), chests: list(v.chests, id => lands.includes(id)), guards: Object.fromEntries(lands.map(id => [id, Math.max(0, owNum(v.guards && v.guards[id], 0))])),
    wins: owNum(v.wins, 0), losses: owNum(v.losses, 0), seen: list(v.seen, id => WILDS_REGIONS.some(r => r.id === id)),
    // v0.99.138 the expedition: life (null = full), mana level, used cards, springs used since the last rest, experience, the intro seen
    life: v.life == null || !Number.isFinite(+v.life) ? null : Math.max(0, Math.floor(+v.life)), mana: Math.max(1, Math.min(10, Math.floor(owNum(v.mana, 1)))), used, revived: list(v.revived, id => lands.includes(id)),
    xp: v.xp == null ? owXpSeed(v) : Math.max(0, Math.floor(owNum(v.xp, 0))), exp: !!v.exp };
}
function owSave(s) { lsSet(OW_KEY, s); }
// the north gate opens once every stop of the Wilds (the training grounds) is cleared
function owUnlocked() { try { const st = wildsState(); return WILDS_TRAIL.every(s => st.cleared.includes(s.id)); } catch (e) { return false; } }
const owEmblems = st => WILDS_REGIONS.filter(r => r.door && st.bosses.includes(r.id)).length;
// ---- the grid you are on: the world, or a dungeon
function owGrid(st) {
  if (!st.dg) { const W = wwWorld(); return { g: W.g, w: WW_W, h: WW_H, dg: null, signs: W.signs }; }
  const D = WILDS_DUNGEONS[st.dg.id], g = D.map.map(r => r.split('')); return { g, w: g[0].length, h: g.length, dg: st.dg.id, D };
}
const owTile = (G, x, y) => x < 0 || y < 0 || x >= G.w || y >= G.h ? (G.dg ? '#' : 'T') : G.g[y][x];
const owGuardDown = (st, id, k) => (st.guards[id] || 0) >= k;
function owSolid(G, st, x, y) {
  const t = owTile(G, x, y);
  if (G.dg) return t === '#' || t === '~' || t === 'p' || t === 'B' || (/[123]/.test(t) && !owGuardDown(st, G.dg, +t));
  return 'T~KSCHFbV'.includes(t);
}
function owDgStart(id) { const m = WILDS_DUNGEONS[id].map; for (let y = 0; y < m.length; y++) { const x = m[y].indexOf('E'); if (x >= 0) return [x, y - 1]; } return [7, 11]; }
// ---- the screen
let owRun = null;
function openWorld() {
  if (document.getElementById('wildsRoot')) return;
  if (!owUnlocked()) { try { townWorldGate(); } catch (e) { /* no town */ } return; }
  try { closeTown(); } catch (e) { /* no town */ }
  try { toggleUtilityMenu(false); } catch (e) { /* no menus */ }
  document.body.append(h('div', { id: 'wildsRoot', class: 'town wilds ow', 'data-ow': '1', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'The Open World' })); document.body.classList.add('wilds-on');
  { const s = owState(); s.dg = null; [s.x, s.y] = WW_ARRIVE; s.dir = 'up'; s.safe = 0; owSave(s); }   // v0.99.139 you always come in by the gate, not where you last stood
  owView();
  const st = owState(); if (!st.seen.length) { st.seen.push('X'); owSave(st); wildsDialog('The Open World', ['Five lands lie round the Crossroads, one for each colour of Magic. Roads are safe; in the tall grass wild creatures can attack.', 'Each land has a dungeon with guards, a chest and a boss. A boss you beat gives its land’s emblem; with all five, the Shrine at the Crossroads calls the Spirit Dragon.', 'Losing a fight is no disaster: you wake at the camp (or outside the dungeon), with nothing lost. A Repel from the Card Shop (Supplies) keeps wild creatures away for a while.'], [{ text: 'Let’s go', primary: true, fn: owExpIntro }]); return; }
  owExpIntro();
}
// leaving puts you back in town just inside the north gate
function owClose(toTown) {
  owStop(); wildsDuel = null; const r = document.getElementById('wildsRoot'); if (r) r.remove(); document.body.classList.remove('wilds-on');
  if (toTown) { const t = townState(); t.x = 17; t.y = 1; t.dir = 'down'; townSave(t); try { openTown(); } catch (e) { /* no town */ } }
}
function owStop() { if (owRun) { cancelAnimationFrame(owRun.raf); const st = owState(); st.x = owRun.x; st.y = owRun.y; st.dir = owRun.dir; owSave(st); } owRun = null; }
function owSay(text) { wildsSay(text); }
function owPlaceName(st) { if (st.dg) return WILDS_DUNGEONS[st.dg.id].name; return wwRegionAt(st.x, st.y).name; }
function owHud() {
  const st = owState(), t = document.getElementById('owTitle'), c = document.getElementById('owCoins'), e = document.getElementById('owEmb');
  if (t) t.textContent = owPlaceName(st); if (c) c.textContent = `● ${townState().coins} coins`; if (e) e.textContent = `Emblems ${owEmblems(st)}/5${st.repel ? ` · Repel ${st.repel}` : ''}`;
  const x = document.getElementById('owStat'); if (x) { const p = owExp(st); x.textContent = `Lv ${p.L} · ♥ ${p.life}/${p.max} · Cards ${p.avail}/${p.deckN} · Mana ${p.mana}`; x.title = `Level ${p.L}${p.next ? ` (${st.xp}/${p.next} experience to the next)` : ' (the highest)'}. Life ${p.life} of ${p.max}. ${p.avail} of your ${p.deckN} cards are left to cast until you rest. Your mana level: the next fight starts with ${p.mana}.`; }
}
function owView() {
  const root = document.getElementById('wildsRoot'); if (!root) return; wildsDuel = null; if (owRun) { cancelAnimationFrame(owRun.raf); owRun = null; }   // the saved place is the one to show (a door or a stair may just have changed it)
  const up = (innerHeight > innerWidth * 1.15 || document.documentElement.classList.contains('portrait-ui')) && innerWidth < 760, vw = up ? OW_VH : OW_VW, vh = up ? OW_VW : OW_VH;
  const st = owState(), cv = h('canvas', { class: 'ow-cv', width: vw * TS, height: vh * TS, 'aria-label': 'The Open World: walk with the arrow keys' });
  const pad = h('div', { class: 'town-pad', 'aria-label': 'Walk' }, ...[['up', '▲'], ['left', '◀'], ['right', '▶'], ['down', '▼']].map(([d, s]) => { const b = h('button', { class: 'town-pb ' + d, 'aria-label': 'Walk ' + d, text: s }); owHold(b, d); return b; }),
    h('button', { class: 'town-pb act', 'aria-label': 'Look or use', text: 'A', onclick: () => owUse() }));
  root.replaceChildren(
    h('div', { class: 'town-hud' }, h('b', { class: 'town-title', id: 'owTitle' }), h('span', { class: 'town-coins', id: 'owCoins' }), h('span', { class: 'town-day', id: 'owEmb' }), h('span', { class: 'town-day ow-stat', id: 'owStat' }),
      h('button', { class: 'town-btn', text: 'Items', onclick: () => owItems() }), h('button', { class: 'town-btn', text: 'Deck', onclick: () => wildsDeckDlg(OW_DECK_LOCK) }), h('button', { class: 'town-btn', text: 'Back to town', onclick: () => owClose(true) })),
    h('div', { class: 'town-view ow-view' }, h('div', { class: 'ow-stage' + (up ? ' up' : '') }, cv)), pad, h('div', { class: 'town-say', id: 'wildsSay', 'aria-live': 'polite' }));
  owRun = { x: st.x, y: st.y, fx: st.x, fy: st.y, dir: st.dir, step: 0, moving: null, path: [], held: null, raf: 0, cv, pal: townHeroPal(), G: owGrid(st), after: null, vw, vh, up };
  if (owSolid(owRun.G, st, owRun.x, owRun.y)) { const [ax, ay] = st.dg ? owDgStart(st.dg.id) : WW_ARRIVE; owRun.x = owRun.fx = ax; owRun.y = owRun.fy = ay; }
  cv.addEventListener('click', e => { const r = owRun; if (!r) return; const b = cv.getBoundingClientRect(), cam = owCam(r), tx = Math.floor(cam[0] + (e.clientX - b.left) / b.width * r.vw), ty = Math.floor(cam[1] + (e.clientY - b.top) / b.height * r.vh); owWalkTo(tx, ty); });
  owHud();
  const loop = ts => { if (!owRun || owRun.cv !== cv) return; owStepFrame(ts); owDraw(ts); owRun.raf = requestAnimationFrame(loop); };
  owRun.raf = requestAnimationFrame(loop);
}
// ---- walking: a tile at a time (150 ms), like the town; walking into a sign, the shrine, the camp, a guard or a boss reads or uses it
function owTry(dir) {
  const r = owRun; if (!r || r.moving || wildsDuel || document.querySelector('#wildsRoot .town-dlg')) return false;
  r.dir = dir; const [ax, ay] = TOWN_DIRS[dir], nx = r.x + ax, ny = r.y + ay, st = owState();
  if (owSolid(r.G, st, nx, ny)) { r.held = null; owBump(nx, ny); return false; }
  r.moving = { from: [r.x, r.y], to: [nx, ny], t0: performance.now() }; r.x = nx; r.y = ny; return true;
}
function owStepFrame(ts) {
  const r = owRun; if (!r) return;
  if (r.moving) { const k = Math.min(1, (ts - r.moving.t0) / 150); r.fx = r.moving.from[0] + (r.moving.to[0] - r.moving.from[0]) * k; r.fy = r.moving.from[1] + (r.moving.to[1] - r.moving.from[1]) * k; r.step = k < 0.5 ? 1 : 0;
    if (k >= 1) { r.moving = null; r.fx = r.x; r.fy = r.y; if (owArrive(r.x, r.y)) return; } }
  if (!r.moving && owRun === r) { if (r.path.length) { const [nx, ny] = r.path.shift(); const dir = nx > r.x ? 'right' : nx < r.x ? 'left' : ny > r.y ? 'down' : 'up'; if (!owTry(dir)) r.path = []; } else if (r.after) { const [ax, ay] = r.after; r.after = null; r.dir = ax > r.x ? 'right' : ax < r.x ? 'left' : ay > r.y ? 'down' : 'up'; owBump(ax, ay); } else if (r.held) owTry(r.held); }
}
function owHold(btn, dir) {
  const start = e => { e.preventDefault(); if (!owRun) return; owRun.path = []; owRun.after = null; owRun.held = dir; owTry(dir); };
  const stop = () => { if (owRun && owRun.held === dir) owRun.held = null; };
  btn.addEventListener('pointerdown', start); btn.addEventListener('pointerup', stop); btn.addEventListener('pointercancel', stop); btn.addEventListener('pointerleave', stop);
}
// tap a tile to walk there (the shortest way); tap a sign, guard or boss to walk up to it and use it
function owWalkTo(tx, ty) {
  const r = owRun; if (!r || r.moving && r.path.length > 40) return; const st = owState(), G = r.G, key = (x, y) => y * G.w + x;
  let goal = [tx, ty], use = null;
  if (owSolid(G, st, tx, ty)) { use = [tx, ty]; goal = null; }
  const prev = new Map([[key(r.x, r.y), null]]), q = [[r.x, r.y]]; let found = null, n = 0;
  while (q.length && n++ < 4000) { const [x, y] = q.shift();
    if (goal ? x === goal[0] && y === goal[1] : Math.abs(x - use[0]) + Math.abs(y - use[1]) === 1) { found = [x, y]; break; }
    for (const [ax, ay] of Object.values(TOWN_DIRS)) { const nx = x + ax, ny = y + ay, k = key(nx, ny); if (nx < 0 || ny < 0 || nx >= G.w || ny >= G.h || prev.has(k) || owSolid(G, st, nx, ny)) continue; prev.set(k, [x, y]); q.push([nx, ny]); } }
  if (!found) { owSay('You can’t walk there.'); return; }
  const path = []; let cur = found; while (cur && !(cur[0] === r.x && cur[1] === r.y)) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
  r.path = path; r.held = null; r.after = use && 'SHCFbV123B'.includes(owTile(G, use[0], use[1])) ? use : null;
}
function owUse() { const r = owRun; if (!r) return; const [ax, ay] = TOWN_DIRS[r.dir]; if (!owBump(r.x + ax, r.y + ay)) owSay('Nothing here. Walk into a sign, the camp, a spring, a guard or a boss to use it.'); }
// the tile in front of you: signs, the shrine, the camp, the broken bridge; in a dungeon its guards and boss
function owBump(x, y) {
  const st = owState(), G = owRun ? owRun.G : owGrid(st), t = owTile(G, x, y);
  if (G.dg) { if (/[123]/.test(t) && !owGuardDown(st, G.dg, +t)) { owGuardDlg(G.dg, +t); return true; } if (t === 'B') { owBossDlg(G.dg); return true; } return false; }
  if (t === 'S') { owSay(G.signs[x + ',' + y] || 'A weathered signpost.'); return true; }
  if (t === 'H') { owShrineDlg(); return true; }
  if (t === 'C' || t === 'F') { owCampDlg(); return true; }
  if (t === 'V') { owSpringDlg(wwRegionAt(x, y).id); return true; }
  if (t === 'b') { owSay('The bridge is out. The far shore is the Tidewater Isles: go round by the Sunlit Plains or the Gloomfen.'); return true; }
  return false;
}
// a step ended on a tile: doors, the way back to town, chests, and the tall grass
function owArrive(x, y) {
  const r = owRun, st = owState(), G = r.G, t = owTile(G, x, y);
  st.x = x; st.y = y; st.dir = r.dir;
  if (!G.dg) {
    if (t === 'E') { owSave(st); owClose(true); return true; }
    if (t === 'D') { const reg = wwRegionAt(x, y); st.dg = { id: reg.id }; [st.x, st.y] = owDgStart(reg.id); st.dir = 'up'; owSave(st); owView(); owSay(`${WILDS_DUNGEONS[reg.id].name}: guards block the halls, and its boss waits at the back.`); return true; }
    const reg = wwRegionAt(x, y);
    if (!st.seen.includes(reg.id)) { st.seen.push(reg.id); owSay(reg.door ? `${reg.name}, the ${reg.colour} land. Danger ${'★'.repeat(reg.tier)}${'☆'.repeat(5 - reg.tier)}.` : reg.name); }
    if (r.lastReg && r.lastReg !== reg.id) owHud(); r.lastReg = reg.id;
    if (t === ',' && reg.tier > 0) {
      if (st.repel > 0) { st.repel--; if (!st.repel) owSay('The Repel wears off: wild creatures can find you again.'); owSave(st); owHud(); return false; }
      st.safe++; if (st.safe > OW_SAFE && Math.random() < 1 / OW_ODDS) { st.safe = 0; owSave(st); owEncounter(reg); return true; }
    }
    owSave(st); return false;
  }
  if (t === 'E') { const id = G.dg; st.dg = null; const [dx, dy] = wwDoorAt(id); st.x = dx; st.y = dy + 1; st.dir = 'down'; owSave(st); owView(); return true; }
  if (t === 'c' && !st.chests.includes(G.dg)) { owSave(st); owChest(G.dg); return false; }
  owSave(st); return false;
}
// ---- fights: the Wilds' duel (src/94-wilds.js) with a stop made here
function owPick(pool) { const total = pool.reduce((a, p) => a + p[1], 0); let r = Math.random() * total; for (const [n, w] of pool) { r -= w; if (r <= 0) return n; } return pool[0][0]; }
function owEncounter(reg) {
  const n = reg.group[0] + Math.floor(Math.random() * (reg.group[1] - reg.group[0] + 1)), foes = [];
  for (let i = 0; i < n; i++) foes.push(owPick(reg.pool));
  foes.sort((a, b) => (WILDS_FOES[b].p + WILDS_FOES[b].t) - (WILDS_FOES[a].p + WILDS_FOES[a].t));
  owFight({ id: 'wild-' + reg.id, name: reg.name, foes, world: 'wild', land: reg.id, tier: reg.tier, scene: OW_SCENE[reg.id] });
}
function owFight(S) {
  const why = owDeckWhy(); if (why) { owSay(why.charAt(0).toUpperCase() + why.slice(1) + '. Change it at the camp (or in town).'); return; }
  const st = owState(), e = owExp(st), cards = owAvailable(st);   // v0.99.138 only the cards not used since you last rested
  owStop(); const root = document.getElementById('wildsRoot'); if (!root) return;
  const fl = h('div', { class: 'ow-flash', 'aria-hidden': 'true' }); root.append(fl);
  setTimeout(() => { fl.remove(); if (!document.getElementById('wildsRoot')) return; const D = wildsStart(S, cards, { life: e.life, maxLife: e.max, max: e.mana }); if (D && !cards.length) wildsLog(D, 'Every card is used: rest at the camp or drink from a spring. Run if you can.'); wildsDuelView(); }, 520);
}
const owDungeonTier = id => (wwLand(id) || {}).tier || 1;
function owGuardDlg(id, k) {
  const D = WILDS_DUNGEONS[id], foes = D.guards[k - 1]; if (!foes) return;
  wildsDialog(`${D.name}: guard ${k} of ${D.guards.length}`, [`${wildsList(foes)} block${foes.length === 1 ? 's' : ''} the way on.`, `Beat them to pass (${15 + 5 * owDungeonTier(id)} coins).`],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: `guard-${id}-${k}`, name: `${D.name}: guard ${k}`, foes, world: 'guard', land: id, k, tier: owDungeonTier(id), scene: OW_SCENE.dungeon }) }],
    h('div', { class: 'wm-foes' }, ...foes.map(n => wildsFoeCard(n, 1))));
}
function owBossDlg(id) {
  const D = WILDS_DUNGEONS[id], st = owState(), first = !st.bosses.includes(id), foes = [D.boss].concat(D.escort), tier = owDungeonTier(id);
  wildsDialog(`${D.name}: ${D.boss}`, [`${D.boss} waits here with ${wildsList(D.escort)}. A boss: it has ${D.lives} lives and rises again with no damage each time it falls.`, first ? `Beat it for the ${wwLand(id).colour} emblem, ${60 + 20 * tier} coins and a pack.` : 'You have its emblem. A win again pays 20 coins.'],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: `boss-${id}`, name: D.name, foes, lives: D.lives, boss: true, world: 'boss', land: id, tier, scene: OW_SCENE.dungeon }) }],
    h('div', { class: 'wm-foes' }, ...foes.map((n, k) => wildsFoeCard(n, k === 0 ? D.lives : 1))));
}
function owShrineDlg() {
  const st = owState(), n = owEmblems(st), S = WILDS_SHRINE, foes = [S.boss].concat(S.escort), lands = WILDS_REGIONS.filter(r => r.door);
  const have = lands.map(r => `${st.bosses.includes(r.id) ? '◆' : '◇'} ${r.colour}`).join('   ');
  if (n < lands.length) { wildsDialog(S.name, ['Five empty sockets ring an old stone. Set an emblem in each and something ancient will answer.', `Emblems: ${have}`], [{ text: 'Leave it', primary: true }]); return; }
  const first = !st.bosses.includes('S');
  wildsDialog(S.name, [`All five emblems glow. ${S.boss}, the Spirit Dragon, answers with ${wildsList(S.escort)} (${S.lives} lives).`, first ? 'Beat it to be the Champion of the Open World: 300 coins and two packs.' : 'You are the Champion. A win again pays 50 coins.'],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: 'shrine', name: S.name, foes, lives: S.lives, boss: true, world: 'shrine', land: 'S', tier: 5, scene: OW_SCENE.shrine }) }],
    h('div', { class: 'wm-foes' }, ...foes.map((nm, k) => wildsFoeCard(nm, k === 0 ? S.lives : 1))));
}
function owChest(id) {
  const D = WILDS_DUNGEONS[id], card = D.chest, st = owState(), ws = wildsState(); if (st.chests.includes(id)) return;
  st.chests.push(id); owSave(st);
  if ((ws.own[card] || 0) < WILDS_MAX_COPIES) { ws.own[card] = (ws.own[card] || 0) + 1; wildsSave(ws); wildsDialog('A chest!', [`Inside: ${card}. It is in your Wilds cards now: add it to your deck from Deck.`], [{ text: 'Take it', primary: true }], h('div', { class: 'wm-foes' }, owCardEl(card))); }
  else { try { townEarn(25, `found a chest in ${D.name}`); } catch (e) { /* no town */ } wildsDialog('A chest!', [`Inside: ${card}, but you already have ${WILDS_MAX_COPIES}. The chest also holds 25 coins: you take those.`], [{ text: 'Take them', primary: true }]); owHud(); }
}
// one of your Wilds cards, shown like an enemy card: its picture, name and what it does
function owCardEl(name) { const c = WILDS_CARDS[name] || {}, r = wildsRead(name); return h('div', { class: 'wm-foe' }, wildsSpriteCv({ name, col: c.col || [], ty: c.t || 'Creature' }), h('b', { text: name }), h('span', { text: wildsCardText(r) })); }
// called by wildsEnd (src/94-wilds.js) when a fight out here ends
function owDuelEnd(D, won, why) {
  const S = D.stop, st = owState();
  if (!won) {   // v0.99.138 you wake at the camp, rested (dungeon progress stays)
    st.losses++; D.endWhy = why || 'You were beaten.'; wildsLog(D, D.endWhy);
    D.owWake = st.dg ? `You come to by the campfire at the Crossroads, far from ${WILDS_DUNGEONS[st.dg.id].name}. Its guards stay beaten.` : 'You wake up by the campfire at the Crossroads.';
    st.dg = null; st.x = WW_CAMP[0]; st.y = WW_CAMP[1]; st.dir = 'down'; st.safe = 0; owSave(st); owRest(); return;
  }
  st.wins++; const before = owExp(st); let coins = 0, pack = 0, extra = '';
  if (S.world === 'wild') coins = 6 + 4 * S.tier;
  else if (S.world === 'guard') { coins = 15 + 5 * S.tier; st.guards[S.land] = Math.max(st.guards[S.land] || 0, S.k); extra = S.k < WILDS_DUNGEONS[S.land].guards.length ? 'The way on is open.' : 'The way to the boss is open.'; }
  else if (S.world === 'boss') { const first = !st.bosses.includes(S.land); if (first) { st.bosses.push(S.land); coins = 60 + 20 * S.tier; pack = 1; extra = `You won the ${wwLand(S.land).colour} emblem: ${owEmblems(st)} of 5.${owEmblems(st) === 5 ? ' Take all five to the Shrine at the Crossroads.' : ''}`; } else coins = 20; }
  else if (S.world === 'shrine') { const first = !st.bosses.includes('S'); if (first) { st.bosses.push('S'); coins = 300; pack = 2; extra = 'The Spirit Dragon is beaten: you are the Champion of the Open World!'; } else coins = 50; }
  // v0.99.138 the expedition: life and mana level carry on, the cards cast are used (creatures still standing come back), experience, drops
  owSpend(D, st); if (Number.isFinite(D.life)) st.life = Math.max(1, Math.min(before.max, D.life)); if (Number.isFinite(D.max)) st.mana = Math.max(1, Math.min(10, D.max));
  const xp = (OW_XP[S.world] || OW_XP.wild)(S.tier || 1), L0 = before.L; st.xp += xp; const L1 = owLevel(st.xp), drops = owDrops(S, st);
  if (L1 > L0) st.life = Math.min(owMaxLife(L1), (st.life == null ? before.max : st.life) + owMaxLife(L1) - owMaxLife(L0));
  owSave(st); D.reward = { coins, pack, extra, xp, drops, up: L1 > L0 ? L1 : 0 };
  try { townEarn(coins, `won a fight in ${S.name} (the Open World)`); } catch (e) { /* no town */ }
  for (let k = 0; k < pack; k++) try { earnPack(`beat ${S.foes[0]} in the Open World`); } catch (e) { /* no packs */ }
  try { townQuest('wilds'); } catch (e) { /* no quests */ }
  wildsLog(D, `You win! +${coins} coins${pack ? ` and ${pack === 1 ? 'a pack' : pack + ' packs'}` : ''}.`);
}
function owEndDlg(D) {
  const R = D.reward || {}, e = owExp(owState());
  if (D.phase === 'won') wildsDialog('Victory!', [`+${R.coins} coins${R.pack ? ` and ${R.pack === 1 ? 'a pack' : R.pack + ' packs'}: open ${R.pack === 1 ? 'it' : 'them'} at the Card Shop in town` : ''}. +${R.xp || 0} experience.`, R.drops && R.drops.length ? `Dropped: ${wildsList(R.drops)}.` : '', R.extra,
    R.up ? `Level up! Level ${R.up}: life up to ${owMaxLife(R.up)}, deck capacity ${owCapacity(R.up)}.` : '', `Life ${e.life}/${e.max}, cards ${e.avail}/${e.deckN}, mana ${e.mana}.`].filter(Boolean), [{ text: 'Back to the map', primary: true, fn: owView }], null, true);
  else wildsDialog('Beaten', [D.endWhy || 'You were beaten.', D.owWake || '', 'You rested: life full, every card back, mana 1. Nothing else is lost.'].filter(Boolean), [{ text: 'Back to the map', primary: true, fn: owView }], null, true);
}
// running keeps what the fight cost: your life, your mana level, and the cards you cast (creatures still standing come back) (v0.99.138)
function owFlee() { wildsDialog('Run away?', ['You get away safely and this fight is over. Your life and mana stay as they are now, and the cards you cast stay used (creatures still standing come back).'], [{ text: 'Run', primary: true, fn: () => { const D = wildsDuel; if (D && D.stop && D.stop.world && D.phase !== 'won' && D.phase !== 'lost') { const st = owState(), e = owExp(st); owSpend(D, st); st.life = Math.max(1, Math.min(e.max, D.life)); st.mana = Math.max(1, Math.min(10, D.max)); owSave(st); } owView(); } }]); }
function owBuyRepel() { const t = townState(); if (t.coins < OW_REPEL_PRICE) return false; t.coins -= OW_REPEL_PRICE; t.log.unshift({ at: Date.now(), text: `Bought ${OW_REPEL_PACK} Repels (-${OW_REPEL_PRICE} coins)` }); townSave(t); const s = owState(); s.bag.repel += OW_REPEL_PACK; owSave(s); return true; }
// ---- the town's north gate (src/93-town.js)
function townWorldGate() {
  const st = wildsState(), done = WILDS_TRAIL.filter(s => st.cleared.includes(s.id)).length;
  if (!owUnlocked()) { townDialog('The north gate', null, ['The north gate is barred. Beyond it lies the Open World: five lands of Magic creatures, their dungeons and their bosses.', `The guards open it for anyone who has cleared the Wilds, the training grounds past the east gate: ${done} of ${WILDS_TRAIL.length} stops cleared.`], [{ text: 'Go to the Wilds', primary: true, fn: () => townWalkTo(TOWN_W - 1, 7, true) }]); return; }
  const w = owState(); townDialog('The Open World', null, ['Past the north gate lie five lands, one for each colour of Magic, round the Crossroads. Roads are safe; tall grass is where wild creatures attack.', `Emblems: ${owEmblems(w)} of 5.`], [{ text: 'Go through', primary: true, fn: openWorld }]);
}
// ---- drawing: the camera follows you; every tile is drawn in code (wwHash gives each tile its own details, the same every visit)
function owCam(r) { const G = r.G; return [Math.max(0, Math.min(G.w - r.vw, r.fx - (r.vw - 1) / 2)), Math.max(0, Math.min(G.h - r.vh, r.fy - (r.vh - 1) / 2))]; }
const OW_SPR = new Map();
function owSprite(name) { if (!OW_SPR.has(name)) { const f = WILDS_FOES[name] || { col: [], ty: 'Creature' }; OW_SPR.set(name, wildsSpriteCv({ name, foe: true, col: f.col, ty: f.ty })); } return OW_SPR.get(name); }
function owDraw(ts) {
  const r = owRun; if (!r) return; const ctx = r.cv.getContext('2d'), st = owState(), G = r.G, [cx, cy] = owCam(r), ox = Math.round(cx * TS), oy = Math.round(cy * TS);
  ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, r.vw * TS, r.vh * TS);
  for (let y = Math.floor(cy); y <= Math.ceil(cy + r.vh); y++) for (let x = Math.floor(cx); x <= Math.ceil(cx + r.vw); x++) if (x >= 0 && y >= 0 && x < G.w && y < G.h) owDrawTile(ctx, G, st, x, y, x * TS - ox, y * TS - oy, ts);
  const frames = TOWN_HERO[r.dir === 'left' || r.dir === 'right' ? 'side' : r.dir], fr = frames[r.moving ? r.step : 0], hx = Math.round(r.fx * TS) - ox, hy = Math.round(r.fy * TS) - oy;
  ctx.fillStyle = '#00000040'; ctx.fillRect(hx + 3, hy + 13, 10, 3);
  townSprite(ctx, fr, r.pal || TOWN_HERO_PAL, hx + 2, hy + 2, 1, r.dir === 'left');
  if (!G.dg && owTile(G, r.x, r.y) === ',' && wwRegionAt(r.x, r.y).tier > 0) { ctx.fillStyle = (OW_PAL[wwRegionAt(r.x, r.y).id] || OW_PAL.X).w; ctx.fillRect(hx + 2, hy + 11, 12, 5); }   // walking through the tall grass
}
function owDrawTile(ctx, G, st, x, y, px, py, ts) {
  const t = owTile(G, x, y), R = k => wwHash(x, y, k), rect = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(px + a, py + b, w, hh); };
  if (G.dg) return owDrawDgTile(ctx, G, st, t, x, y, px, py, ts, R, rect);
  const reg = wwRegionAt(x, y), P = OW_PAL[reg.id] || OW_PAL.X;
  const ground = () => { rect(P.g, 0, 0, 16, 16); if (R(1) < 0.55) rect(townShade(P.g, -0.08), Math.floor(R(2) * 12), Math.floor(R(3) * 12), 3, 2); if (R(4) < 0.35) rect(townShade(P.g, 0.12), Math.floor(R(5) * 13), Math.floor(R(6) * 13), 2, 1); };
  const water = () => { rect(P.wa, 0, 0, 16, 16); const w = Math.floor(ts / 450 + R(7) * 4) % 4; if (w < 2) { rect(P.wa2, 2 + w * 3, 5, 5, 1); rect(P.wa2, 8 - w, 11, 4, 1); } };
  if (t === '.') { ground(); return; }
  if (t === ',') { rect(P.w, 0, 0, 16, 16); for (let k = 0; k < 4; k++) { const a = 1 + Math.floor(R(10 + k) * 12), b = 2 + Math.floor(R(20 + k) * 10); rect(townShade(P.w, -0.22), a, b + 2, 1, 3); rect(P.tuft, a + 1, b, 1, 4); rect(townShade(P.w, 0.18), a + 2, b + 1, 1, 3); } return; }
  if (t === '=' || t === 'E') { rect(P.road, 0, 0, 16, 16); rect(townShade(P.road, -0.12), 0, 0, 16, 1); if (R(8) < 0.5) rect(townShade(P.road, -0.15), Math.floor(R(9) * 13), Math.floor(R(10) * 13), 2, 1); if (t === 'E') { rect('#5a3a24', 6, 3, 4, 8); rect('#5a3a24', 4, 9, 8, 2); rect('#fff4d6', 7, 12, 2, 2); } return; }
  if (t === '~') { water(); return; }
  if (t === 'B') { water(); rect('#8a5a2a', 0, 2, 16, 12); for (let k = 0; k < 4; k++) rect('#6a4220', 0, 4 + k * 3, 16, 1); return; }
  if (t === 'b') { water(); rect('#6a4220', 0, 3, 7, 10); rect('#8a5a2a', 1, 4, 5, 8); rect('#4a2a14', 9, 6, 3, 2); return; }
  if (t === 'T') { ground();
    if (reg.id === 'R') { rect(P.tr, 2, 5, 12, 10); rect(P.tr2, 4, 3, 8, 4); rect(townShade(P.tr2, 0.2), 5, 4, 3, 2); return; }   // a rock
    if (reg.id === 'B') { rect('#2a2420', 7, 4, 2, 12); rect('#2a2420', 3, 6, 4, 1); rect('#2a2420', 9, 8, 4, 1); rect('#2a2420', 4, 3, 1, 3); return; }   // a dead tree
    if (reg.id === 'U' && R(11) < 0.5) { rect('#7a5228', 7, 6, 2, 10); rect(P.tr2, 2, 3, 12, 3); rect(P.tr, 4, 1, 8, 3); return; }   // a palm
    rect('#4a3020', 7, 11, 2, 5); rect(P.tr, 2, 3, 12, 9); rect(P.tr, 4, 1, 8, 13); rect(P.tr2, 4, 3, 5, 4); rect(townShade(P.tr2, 0.15), 5, 4, 2, 2); return; }
  if (t === 'S') { ground(); rect('#5a3a1a', 7, 6, 2, 10); rect('#a0703c', 2, 2, 12, 6); rect('#7a5228', 2, 7, 12, 1); rect('#f4e3b0', 4, 4, 8, 1); return; }
  if (t === 'K') { ground(); rect('#5a5660', 0, 0, 16, 16); for (let k = 0; k < 4; k++) rect('#46424c', 0, k * 4 + 3, 16, 1); rect('#46424c', (y % 2) * 8 + 4, 0, 1, 16); return; }
  if (t === 'D') { rect('#5a5660', 0, 0, 16, 16); rect('#141018', 3, 3, 10, 13); rect('#141018', 4, 2, 8, 1); rect('#2a2430', 4, 4, 8, 12); rect('#ffd447', 7, 9, 2, 2); return; }
  if (t === 'C') { ground(); rect('#a83a3a', 2, 4, 12, 11); rect('#c85a4a', 4, 2, 8, 3); rect('#3a1a14', 7, 8, 3, 7); return; }
  if (t === 'F') { ground(); rect('#5a3a24', 3, 12, 10, 2); const f = Math.floor(ts / 160) % 2; rect('#ff8a3a', 5, 7 + f, 6, 5 - f); rect('#ffd447', 7, 5 + f, 2, 5); return; }
  if (t === 'V') { ground(); const dry = (st.revived || []).includes(reg.id), f = Math.floor(ts / 300 + R(7) * 3) % 3; rect('#7a7a86', 2, 6, 12, 9); rect('#9a9aa6', 3, 5, 10, 2); rect(dry ? '#4a4a56' : '#3f9fe0', 4, 7, 8, 5); if (!dry) { rect('#bfe8ff', 5 + f * 2, 8, 2, 1); rect('#e8fbff', 7, 2 + f, 2, 2); } return; }
  if (t === 'H') { ground(); rect('#8a8a96', 2, 6, 12, 10); rect('#b8b8c4', 3, 4, 10, 3); WILDS_REGIONS.filter(rr => rr.door).forEach((rr, k) => rect(st.bosses.includes(rr.id) ? ({ W: '#fff4d6', U: '#5a9ae0', B: '#9a7ac0', R: '#ff6a3a', G: '#5ad04a' })[rr.id] : '#3a3a44', 3 + k * 2, 9, 2, 2)); return; }
  ground();
}
function owDrawDgTile(ctx, G, st, t, x, y, px, py, ts, R, rect) {
  const P = OW_DG_PAL[G.dg] || OW_DG_PAL.G, floor = () => { rect(P.floor, 0, 0, 16, 16); if (R(1) < 0.4) rect(townShade(P.floor, -0.1), Math.floor(R(2) * 12), Math.floor(R(3) * 12), 3, 2); };
  if (t === '#') { rect(P.wall, 0, 0, 16, 16); rect(townShade(P.wall, 0.12), 0, 0, 16, 2); for (let k = 0; k < 3; k++) rect(townShade(P.wall, -0.2), 0, 5 + k * 5, 16, 1); rect(townShade(P.wall, -0.2), (y % 2) * 8 + 3, 0, 1, 16); return; }
  if (t === '~') { rect(P.wa, 0, 0, 16, 16); const w = Math.floor(ts / 400 + R(7) * 4) % 4; if (w < 2) rect(P.wa2, 3 + w * 3, 7, 5, 1); return; }
  floor();
  if (t === 'p') { if (G.dg === 'R') { rect('#5a4a44', 5, 8, 6, 8); const f = Math.floor(ts / 160) % 2; rect('#ff8a3a', 5, 4 + f, 6, 4); rect('#ffd447', 7, 3 + f, 2, 3); } else if (G.dg === 'B') { rect('#6a6a7a', 4, 4, 8, 12); rect('#8a8a9a', 5, 3, 6, 2); rect('#4a4a5a', 7, 6, 2, 5); rect('#4a4a5a', 5, 8, 6, 1); } else if (G.dg === 'U') { rect(P.p, 6, 3, 4, 13); rect('#ffffff', 7, 4, 1, 4); } else if (G.dg === 'W') { rect(P.p, 4, 1, 8, 15); rect(townShade(P.p, -0.15), 4, 1, 8, 2); rect(townShade(P.p, -0.15), 4, 13, 8, 3); } else { rect(P.p, 3, 9, 10, 7); rect(townShade(P.p, 0.2), 4, 9, 8, 2); } return; }
  if (t === 'c') { const open = st.chests.includes(G.dg); rect('#3a2410', 2, 6, 12, 9); rect(open ? '#2a1a0a' : '#a0703c', 3, 7, 10, 7); rect('#ffd447', 7, 9, 2, 2); if (open) rect('#a0703c', 2, 3, 12, 3); return; }
  if (t === 'E') { rect('#141018', 3, 2, 10, 14); for (let k = 0; k < 4; k++) rect(townShade(P.floor, 0.1 - k * 0.1), 3, 12 - k * 3, 10, 2); rect('#fff4d6', 7, 1, 2, 1); return; }
  if (/[123]/.test(t)) { if (!owGuardDown(st, G.dg, +t)) { const foes = WILDS_DUNGEONS[G.dg].guards[+t - 1] || []; if (foes[0]) ctx.drawImage(owSprite(foes[0]), px, py - Math.floor(Math.abs(Math.sin(ts / 300)) * 2), 16, 16); } return; }
  if (t === 'B') { const D = WILDS_DUNGEONS[G.dg], beaten = st.bosses.includes(G.dg); ctx.globalAlpha = beaten ? 0.55 : 1; ctx.drawImage(owSprite(D.boss), px - 4, py - 8 - (beaten ? 0 : Math.floor(Math.abs(Math.sin(ts / 400)) * 2)), 24, 24); ctx.globalAlpha = 1; return; }
}
window.addEventListener('resize', () => { const r = owRun; if (!r || wildsDuel) return; clearTimeout(owRun._rt); r._rt = setTimeout(() => { if (!owRun) return; const up = (innerHeight > innerWidth * 1.15 || document.documentElement.classList.contains('portrait-ui')) && innerWidth < 760; if (up !== owRun.up && !owRun.moving) { const st = owState(); st.x = owRun.x; st.y = owRun.y; st.dir = owRun.dir; owSave(st); owView(); } }, 250); });
// ---- keys: while the Open World map is up, the arrow keys / WASD walk and Enter or Space looks at or uses what is in front of you
document.addEventListener('keydown', e => {
  const root = document.getElementById('wildsRoot'); if (!root || !root.dataset.ow || !owRun || wildsDuel) return;
  if (root.querySelector('.town-dlg')) return;
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  if (map[e.key]) { e.preventDefault(); owRun.path = []; owRun.after = null; owRun.held = map[e.key]; owTry(map[e.key]); return; }
  if ((e.key === 'Enter' || e.key === ' ') && !(e.target && e.target.closest && e.target.closest('button'))) { e.preventDefault(); owUse(); }
}, true);
document.addEventListener('keyup', e => { if (!owRun) return; const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' }; if (map[e.key] && owRun.held === map[e.key]) owRun.held = null; }, true);
