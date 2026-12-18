// ---- v0.99.136 The Open World, past the north gate of Alexandria Town, which opens once the Wilds (the training grounds, src/94-wilds.js) are cleared.
// Built on the draft of 3 December (branch claude/blissful-hamilton-bp8gl8). The duel, the cards and the deck stay in src/94-wilds.js. The world:
//  - Fifteen lands in a 4 x 4 grid (v0.99.140, v0.99.154; their maps, people, chests and legends are in src/95-open-world-lands.js), 30 x 20 tiles each:
//        The Frostfang Heights       The Elder Rift              The Iron Barrens            The Sunscorched Desert (Naktamun)
//        The Sunlit Plains (white)   The Tidewater Isles (blue)  The Gloomfen (black)        The Moorland (Thraben)
//        The Deepwood (green)        The Crossroads              The Ember Peaks (red)       The Saltwind Coast (Sea Gate)
//        Benalia                     (forest: Alexandria)        The Goldmeadow (Kinsbaile)  The Hedron Fields
//    The towns of the last six have buildings you can walk into (src/95-open-world-towns.js).
//    You come in from town at the south of the Crossroads. The top row opens later: the heights with the red emblem, the barrens with four emblems,
//    the rift once the Spirit Dragon is beaten.
//  - Roads are safe. A step on wild ground can start a fight with the land's creatures (after 3 safe steps, 1 in 8), harder the further you go:
//    green, then red, white, black and blue. A Repel (Supplies at the Card Shop) keeps them away for a number of steps.
//  - Each land has a dungeon: guards block its halls (2 or 3 fights), a chest holds a card, and its boss waits at the back. The first defeat of a
//    boss of the five colours gives the land's emblem; with all five the shrine at the Crossroads calls the Spirit Dragon.
//  - v0.99.140 an emblem also opens ways on the map (WW_GIFTS): thorns, ice and cracked rock, shadow, grave gates, the tide. Behind them are chests and
//    the legends: real legendary creatures that fight once and join your cards. Waystones take you between the lands you have walked to (the Map).
//  - v0.99.138 an expedition (src/95-world-expedition.js): life, mana level and used cards carry over between fights; the camp rests you; a revival
//    spring in each land brings used cards back. Losing a fight: you wake at the camp, rested. Nothing else is lost.
//  - Time passes as you walk: nights (src/95-open-world-night.js). The creatures you meet go in the Bestiary (src/95-open-world-bestiary.js), and the
//    quest board in town posts bounties for some (src/95-open-world-bounties.js).
//  - Walk with the arrow keys or WASD, the touch pad, a tap (you walk there along the shortest way) or a game controller (src/95-wilds-controls.js).
const WW_W = WW_RW * 4, WW_H = WW_RH * 4;   // v0.99.154 four lands by four (the south-west corner, by Alexandria, is forest)
const wwLand = id => WILDS_REGIONS.find(r => r.id === id);
const WW_COLOUR = { G: 'G', R: 'R', W: 'W', B: 'B', U: 'U' };
const WW_FIVE = WILDS_REGIONS.filter(r => r.colour).map(r => r.id);   // the lands whose bosses hold the five emblems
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
  // v0.99.140 the lands that open later
  F: { name: 'The Frozen Hall', boss: 'The Lady of the Mountain', lives: 4, escort: ['Frost Ogre', 'Summit Prowler'], chest: 'Frost Ogre',
    guards: [['Balduvian Barbarians', 'Barbarian Horde', 'Icehide Golem'], ['Summit Prowler', 'Voiceless Spirit'], ['Frost Ogre', 'Thornhide Wolves']],
    map: ['###############', '##p..p...p..p##', '##.....B.....##', '##...........##', '#######3#######', '#~~~.......~~~#', '#~~.........~~#',
      '#######2#######', '#c.~~~...~~~..#', '#.............#', '#######1#######', '######...######', '#######E#######'] },
  A: { name: 'The Silent Foundry', boss: 'Iron Giant', lives: 4, escort: ['Gold-Forged Sentinel', 'Dancing Scimitar'], chest: 'Gold-Forged Sentinel',
    guards: [['Yotian Soldier', 'Anvilwrought Raptor', 'Alpha Myr'], ['Stone Golem', 'Snare Thopter', 'Memnite'], ['Obsianus Golem', 'Gold-Forged Sentinel']],
    map: ['###############', '#p.p.......p.p#', '#......B......#', '#p.p.......p.p#', '#######3#######', '#.............#', '#.~~~~...~~~~.#',
      '#.............#', '#######2#######', '#c........p...#', '#######1#######', '######...######', '#######E#######'] },
  Z: { name: 'The Heart of the Rift', boss: 'Fusion Elemental', lives: 5, escort: ['Archangel', 'Rorix Bladewing'], chest: 'Goliath Sphinx',
    guards: [['Vorstclaw', 'Nether Horror'], ['Goliath Sphinx', 'Kederekt Creeper'], ['Quilled Slagwurm', 'Brimstone Dragon']],
    map: ['###############', '#~~~.......~~~#', '#~~....B....~~#', '#~~~.......~~~#', '#######3#######', '#~~p.......p~~#', '#~~.........~~#',
      '#######2#######', '#~c.........~~#', '#~~p.......p~~#', '#######1#######', '######...######', '#######E#######'] },
};
// the shrine at the Crossroads: with all five emblems the Spirit Dragon comes
const WILDS_SHRINE = { name: 'The Shrine of Five', boss: 'Scion of Ugin', lives: 5, escort: ['Air Elemental', 'Serra Angel', 'Hill Giant'] };
const WW_CAMP = [WW_RW + 7, WW_RH * 2 + 14];          // where you wake up after losing (by the campfire at the Crossroads)
const WW_ARRIVE = [WW_RW + 14, WW_RH * 2 + 18];       // where you arrive from town (the road just inside the Crossroads' south edge)
// a hash for the details drawn on a tile (the same every visit)
const wwHash = (x, y, k) => { let h = Math.imul(x + 1, 374761393) ^ Math.imul(y + 7, 668265263) ^ Math.imul(k + 3, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// v0.99.166 a street lamp where people stand (the owner: "The towns should have street lamps where people stand"): beside each person outdoors in a
// town, unless a lamp is already within two tiles, on open grass (a tile with at least three open tiles around it) or at the dead end of a pier (a fisher
// at its end), so no way is ever closed
function owLampsByFolk(W) {
  const g = W.g, open = (x, y) => '.=,*'.includes((g[y] || [])[x] || 'T'), walk = (x, y) => '.=,*B'.includes((g[y] || [])[x] || 'T');
  for (const k of Object.keys(W.npcs)) { const [x, y] = k.split(',').map(Number); if (!wwRegionAt(x, y).town) continue;
    let near = false; for (let b = -2; b <= 2 && !near; b++) for (let a = -2; a <= 2; a++) if ((g[y + b] || [])[x + a] === 'l') { near = true; break; } if (near) continue;
    for (const [a, b] of [[-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, 1], [0, -1]]) { const X = x + a, Y = y + b, c = (g[Y] || [])[X]; if (Math.floor(X / WW_RW) !== Math.floor(x / WW_RW) || Math.floor(Y / WW_RH) !== Math.floor(y / WW_RH)) continue;
      const around = [[0, -1], [0, 1], [-1, 0], [1, 0]].map(([p, q]) => [X + p, Y + q]).filter(([p, q]) => p !== x || q !== y);
      if (c === '.' && around.filter(([p, q]) => open(p, q)).length >= 3 || c === 'B' && around.filter(([p, q]) => walk(p, q)).length <= 1) { g[Y][X] = 'l'; break; } } }
}
// ---- the world, put together once from the lands' maps. signs, npcs, caches and legends: what is at 'x,y'; springs, doors and ways (waystones): where
// each land's is. A chest's digit becomes '$' on the grid.
let wwWorldCache = null;
function wwWorld() { return wwWorldCache || (wwWorldCache = wwBuild()); }
function wwBuild() {
  const g = Array.from({ length: WW_H }, () => Array(WW_W).fill('T')), W = { g, signs: {}, npcs: {}, caches: {}, legends: {}, springs: {}, doors: {}, ways: {}, rdoors: {}, doorAt: {} };
  for (const reg of WILDS_REGIONS) { const L = WW_LANDS[reg.id], x0 = reg.cell[0] * WW_RW, y0 = reg.cell[1] * WW_RH; let s = 0, n = 0, d = 0;
    L.map.forEach((row, yy) => [...row].forEach((c, xx) => { const x = x0 + xx, y = y0 + yy, k = x + ',' + y; g[y][x] = c;
      if (c === 'S' || c === 'q') W.signs[k] = L.signs[s++]; else if (c === 'd' && L.rooms && L.rooms[d]) { const id = reg.id + d++; W.rdoors[id] = [x, y]; W.doorAt[k] = id; } else if (c === 'N') W.npcs[k] = L.npcs[n++]; else if (c === '1' || c === '2') { g[y][x] = '$'; W.caches[k] = reg.id + c; } else if (c === 'L') W.legends[k] = reg.id;
      else if (c === 'V') W.springs[reg.id] = [x, y]; else if (c === 'D') W.doors[reg.id] = [x, y]; else if (c === 'Y') W.ways[reg.id] = [x, y]; })); }
  owLampsByFolk(W);
  wwHeights(W);   // v0.99.169 raised ground (src/95-open-world-height.js)
  return W;
}
const wwRegionAt = (x, y) => WILDS_REGIONS.find(r => r.cell[0] === Math.floor(x / WW_RW) && r.cell[1] === Math.floor(y / WW_RH)) || WILDS_REGIONS[0];
const wwDoorAt = id => { const at = wwWorld().doors[id]; return at ? at.slice() : null; };   // v0.99.154 a land with no dungeon (a town land) has no door
// ---- v0.99.140 the ways that open as you go: is this tile open to you yet?
const wwGift = t => WW_FIVE.find(id => WW_GIFTS[id].tiles.includes(t));
function wwOpen(st, t) { if (t === 'I') return owEmblems(st) >= 4; if (t === 'r') return st.bosses.includes('S'); const id = wwGift(t); return !!id && st.bosses.includes(id); }
// what is said at a way that is still closed
function wwShut(st, t) {
  return { v: 'Thorns, thick as your arm, and still growing. The green emblem would make them part.', i: 'A wall of ice fills the pass. The red emblem could melt it.', o: 'The rock is cracked right through. The red emblem would bring it down.',
    x: 'A wall of shadow. Your hand goes in to the wrist and comes back cold. The white emblem could lift it.', g: 'A grave gate, with no lock and no handle. The black emblem could open it.',
    s: 'Something pale shows under the water: stones. The blue emblem commands the tide.', b: 'The bridge is out. Go round by the Sunlit Plains or the Gloomfen. With the blue emblem you could cross at low tide.',
    I: `The iron gate has four sockets. It opens for anyone with four emblems: you have ${owEmblems(st)}.`, r: 'The rift is sealed. It will open when the Spirit Dragon at the Shrine is beaten.' }[t] || '';
}
// ================================================================ v0.99.136 playing the Open World
// Saved in 'mtgpt.world': where you are (x, y, dir; dg = inside a dungeon), safe (wild steps since the last fight), repel (steps left), bag.repel
// (Repels to use), bosses (lands whose boss you beat: their emblems; 'S' = the Shrine), chests (opened), guards (per land, how many guards beaten).
const OW_KEY = 'mtgpt.world', OW_SAFE = 3, OW_ODDS = 8, OW_REPEL_STEPS = 60, OW_REPEL_PACK = 3, OW_REPEL_PRICE = 30, OW_VW = 15, OW_VH = 11;
const OW_SCENE = { X: 0, G: 0, R: 4, W: 3, B: 2, U: 4, F: 6, A: 4, Z: 6, J: 3, O: 11, Q: 7, P: 10, M: 9, K: 8, dungeon: 5, shrine: 6 };   // the battle backdrop for each land (WILDS_SCENES, src/94-wilds.js)
const OW_PAL = {
  X: { g: '#6aa84f', w: '#5a9a42', tr: '#2f6b2a', tr2: '#3f8a35', wa: '#2f6fb5', wa2: '#5a9ae0', road: '#c9a86a', tuft: '#ffd447' },
  G: { g: '#4f9a3a', w: '#3a7f2c', tr: '#1f5020', tr2: '#2f6b2a', wa: '#2f6fb5', wa2: '#5a9ae0', road: '#b8955a', tuft: '#8fd06a' },
  R: { g: '#8a6a4a', w: '#6e4e38', tr: '#5a4a44', tr2: '#7a6a60', wa: '#d8502a', wa2: '#ffb347', road: '#b0906a', tuft: '#3a2a24' },
  W: { g: '#b8c46a', w: '#c8b45a', tr: '#6a8a3a', tr2: '#8aaa4a', wa: '#3f7fc5', wa2: '#7ab0e8', road: '#d8c090', tuft: '#f4e3a0' },
  B: { g: '#4a5a46', w: '#3a4a38', tr: '#2a3428', tr2: '#3a4636', wa: '#35524f', wa2: '#6a8a7a', road: '#8a8070', tuft: '#7a9a6a' },
  U: { g: '#e0d49a', w: '#8aaa62', tr: '#3f8a35', tr2: '#5fa548', wa: '#2f6fb5', wa2: '#7ab8f0', road: '#c9b07a', tuft: '#5f8a3a' },
  F: { g: '#dfe8f2', w: '#c2d2e6', tr: '#3a5f5a', tr2: '#5a8a80', wa: '#7fb4d8', wa2: '#e8f6ff', road: '#a8a29a', tuft: '#ffffff' },
  A: { g: '#a08a70', w: '#8a6a4e', tr: '#5a5048', tr2: '#8a7a6c', wa: '#1c1a22', wa2: '#4a3f5e', road: '#b8b4ac', tuft: '#c87a4a' },
  Z: { g: '#8a84a8', w: '#6a5f94', tr: '#3a3458', tr2: '#5a5284', wa: '#0c0a1c', wa2: '#4a3f8a', road: '#d8d0f0', tuft: '#b48aff' },
  // v0.99.154 the six new lands
  J: { g: '#7ab04f', w: '#8ab85a', tr: '#2f6b2a', tr2: '#4f8a3a', wa: '#3f7fc5', wa2: '#7ab0e8', road: '#d0c8b4', tuft: '#f4e3a0' },
  O: { g: '#b8b450', w: '#d8c060', tr: '#4f7a2a', tr2: '#7aa83a', wa: '#3f8fd0', wa2: '#8ac8f0', road: '#d8b878', tuft: '#fff0a0' },
  Q: { g: '#e0d0a0', w: '#c8c080', tr: '#4f8a4a', tr2: '#7aa860', wa: '#2a7ac0', wa2: '#8ad0f4', road: '#c8b89a', tuft: '#8aa860' },
  P: { g: '#b09878', w: '#9a8a5a', tr: '#6a5a4a', tr2: '#8a7a68', wa: '#1c1a22', wa2: '#4a3f5e', road: '#c8b8a0', tuft: '#6a8a4a' },
  M: { g: '#6a7a5a', w: '#6a5a70', tr: '#2a3428', tr2: '#3a4636', wa: '#35524f', wa2: '#6a8a7a', road: '#8a8278', tuft: '#b88ac8' },
  K: { g: '#e8c890', w: '#dcb878', tr: '#4a8a3a', tr2: '#6aa84a', wa: '#2a7ac0', wa2: '#7ac0f0', road: '#d0b080', tuft: '#f4dca0' },
};
// v0.99.167 once, at load: every land's colours (not the water's sparkle) a fifth less saturated and 7% darker
for (const P of Object.values(OW_PAL)) for (const k of Object.keys(P)) P[k] = owGrade(P[k], k === 'wa2' || k === 'tuft' ? 0.12 : 0.2, k === 'wa2' ? 0.97 : 0.93);
const OW_DG_PAL = { G: { wall: '#3a2a1a', floor: '#5a4a32', wa: '#2f6fb5', wa2: '#5a9ae0', p: '#6a4a24' }, R: { wall: '#3a2420', floor: '#5a3a2a', wa: '#d8502a', wa2: '#ffb347', p: '#ffb347' },
  W: { wall: '#8a8478', floor: '#c8bca0', wa: '#3f7fc5', wa2: '#7ab0e8', p: '#e8e0d0' }, B: { wall: '#2a2430', floor: '#3e3646', wa: '#35524f', wa2: '#6a8a7a', p: '#8a8a9a' }, U: { wall: '#2a4a5a', floor: '#4a7a7a', wa: '#2f6fb5', wa2: '#7ab8f0', p: '#9fe8ff' },
  F: { wall: '#5a7088', floor: '#b8c8da', wa: '#7fb4d8', wa2: '#e8f6ff', p: '#e8f6ff' }, A: { wall: '#4a443e', floor: '#7a7268', wa: '#d8702a', wa2: '#ffb347', p: '#b8b4ac' }, Z: { wall: '#2a2448', floor: '#5a5284', wa: '#0c0a1c', wa2: '#6a5fb4', p: '#ffd447' },
  J: { wall: '#8a8478', floor: '#c8bca0', p: '#e8e0d0' }, O: { wall: '#6a4a2a', floor: '#b89a5a', p: '#a0703c' }, Q: { wall: '#8a8478', floor: '#c8bca0', p: '#e8e4dc' }, P: { wall: '#6a5a48', floor: '#a89878', p: '#a89878' }, M: { wall: '#3a3440', floor: '#5a5262', p: '#8a8a9a' }, K: { wall: '#a8885a', floor: '#e0c088', p: '#e8c890' } };
const owNum = (v, d) => Number.isFinite(+v) ? +v : d;
function owState() {
  const v = lsGet(OW_KEY, null) || {}, lands = Object.keys(WILDS_DUNGEONS), list = (a, ok) => Array.isArray(a) ? [...new Set(a.filter(ok))] : [];
  const dg = v.dg && WILDS_DUNGEONS[v.dg.id] ? { id: v.dg.id } : null, room = !dg && typeof v.room === 'string' && owRoom(v.room) ? v.room : null, bagN = k => Math.max(0, owNum(v.bag && v.bag[k], 0));
  const used = {}; if (v.used && typeof v.used === 'object') for (const [n, k] of Object.entries(v.used)) if (WILDS_CARDS[n] && Math.floor(+k) > 0) used[n] = Math.floor(+k);
  return { x: owNum(v.x, WW_ARRIVE[0]), y: owNum(v.y, WW_ARRIVE[1]), dir: ['up', 'down', 'left', 'right'].includes(v.dir) ? v.dir : 'up', dg, room, safe: Math.max(0, owNum(v.safe, 0)), repel: Math.max(0, owNum(v.repel, 0)), bag: { repel: bagN('repel'), potion: bagN('potion'), elixir: bagN('elixir'), petal: bagN('petal') },
    bosses: list(v.bosses, id => lands.includes(id) || id === 'S'), chests: list(v.chests, id => lands.includes(id)), guards: Object.fromEntries(lands.map(id => [id, Math.max(0, owNum(v.guards && v.guards[id], 0))])),
    wins: owNum(v.wins, 0), losses: owNum(v.losses, 0), seen: list(v.seen, id => WILDS_REGIONS.some(r => r.id === id)),
    // v0.99.138 the expedition: life (null = full), mana level, used cards, springs used since the last rest, experience, the intro seen
    life: v.life == null || !Number.isFinite(+v.life) ? null : Math.max(0, Math.floor(+v.life)), mana: Math.max(1, Math.min(10, Math.floor(owNum(v.mana, 1)))), used, revived: list(v.revived, id => lands.includes(id)),
    xp: v.xp == null ? owXpSeed(v) : Math.max(0, Math.floor(owNum(v.xp, 0))), exp: !!v.exp,
    // v0.99.140 caches: the chests opened on the map (land + digit); legends: the lands whose legend is beaten; ways: the waystones touched
    caches: list(v.caches, k => /^[A-Z][12]$/.test(k) && WW_LANDS[k[0]] && !!WW_LANDS[k[0]].caches[k[1]]), legends: list(v.legends, id => !!(WW_LANDS[id] && WW_LANDS[id].legend)), ways: list(v.ways, id => !!WW_LANDS[id]),
    // nights: the clock (steps since the morning), the day, whether the first night was explained; bounties: the board's and whether new ones are due;
    // the Bestiary: the creatures met (0) and beaten (how often), and the pages that paid their reward
    clock: Math.max(0, Math.min(OW_DAY - 1, Math.floor(owNum(v.clock, 0)))), day: Math.max(1, Math.floor(owNum(v.day, 1))), nights: !!v.nights, hunts: owHuntClean(v.hunts), fresh: v.fresh !== false,
    book: v.book == null ? owBookSeed(v) : owBookClean(v.book), pages: list(v.pages, id => WILDS_REGIONS.some(r => r.id === id)),
    rchests: list(v.rchests, id => !!(owRoom(id) && owRoom(id).chest)),   // v0.99.154 the rooms' chests you opened
    // v0.99.155 (src/95-open-world-wonders.js) curios found and the curio rewards paid, secret characters met, mounts owned and ridden, the lantern
    curios: list(v.curios, id => !!owCurio(id)), cpaid: list(v.cpaid, k => OW_CURIO_PAY.some(p => p[0] === k)), secrets: list(v.secrets, id => OW_SECRETS.some(x => x.id === id)),
    mounts: list(v.mounts, id => !!OW_MOUNTS[id]), riding: OW_MOUNTS[v.riding] ? v.riding : '', last: OW_MOUNTS[v.last] ? v.last : '', lantern: !!v.lantern, foils: list(v.foils, n => !!WILDS_FOES[n]),   // v0.99.158 the foil creatures beaten (src/95-open-world-weather.js)
    // v0.99.156 (src/95-open-world-quests.js) the quests taken and done, the gear owned and worn
    quests: owQuestClean(v.quests), gear: list(v.gear, id => !!OW_GEAR[id]), wear: owWearClean(v.wear, list(v.gear, id => !!OW_GEAR[id])),
    ...owHeroClean(v) };   // v0.99.159 renown, duelists, the hound, great beasts, a companion (src/95-open-world-heroes.js)
}
function owSave(s) { lsSet(OW_KEY, s); }
// the north gate opens once every stop of the Wilds (the training grounds) is cleared
function owUnlocked() { try { const st = wildsState(); return WILDS_TRAIL.every(s => st.cleared.includes(s.id)); } catch (e) { return false; } }
const owEmblems = st => WW_FIVE.filter(id => st.bosses.includes(id)).length;
// ---- the grid you are on: the world, or a dungeon
function owGrid(st) {
  if (st.room && !st.dg) return owRoomGrid(st.room);   // v0.99.154 inside a building (src/95-open-world-towns.js)
  if (!st.dg) { const W = wwWorld(); return { g: W.g, w: WW_W, h: WW_H, dg: null, signs: W.signs, W }; }
  const D = WILDS_DUNGEONS[st.dg.id], g = D.map.map(r => r.split('')); return { g, w: g[0].length, h: g.length, dg: st.dg.id, D };
}
const owTile = (G, x, y) => x < 0 || y < 0 || x >= G.w || y >= G.h ? (G.dg || G.inside ? '#' : 'T') : G.g[y][x];
const owGuardDown = (st, id, k) => (st.guards[id] || 0) >= k;
function owSolid(G, st, x, y) {
  const t = owTile(G, x, y);
  if (G.dg) return t === '#' || t === '~' || t === 'p' || t === 'B' || (/[123]/.test(t) && !owGuardDown(st, G.dg, +t));
  if (G.inside) return OW_ROOM_SOLID.includes(t);
  if (owSecretAt(st, x, y)) return true;   // v0.99.155 someone stands there (src/95-open-world-wonders.js)
  if (owHeroSolid(st, x, y)) return true;   // v0.99.159 a duelist, the stray hound, a great beast (src/95-open-world-heroes.js)
  if ('vioxgsbIr'.includes(t)) return !wwOpen(st, t);   // v0.99.140 the ways that open later
  if (t === 'L') return !st.legends.includes(G.W.legends[x + ',' + y]);
  if (t === ',') return !!owHuntAt(st, x, y);   // a hunted creature stands on the wild ground
  return 'T~KSCHFVYNfpn$Rwlmqcjz^|)'.includes(t);   // v0.99.169 and cliffs, waterfalls and banks (a bank is hopped down: owTry)   // v0.99.154 and the towns' buildings, wells, lamps, stalls, statues, crates and boats; v0.99.155 fishing spots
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
  { const s = owState(); s.dg = null; s.room = null; [s.x, s.y] = WW_ARRIVE; s.dir = 'up'; s.safe = 0; owSave(s); }   // v0.99.139 you always come in by the gate, not where you last stood
  owView();
  const st = owState(); if (!st.seen.length) { st.seen.push('X'); owSave(st); wildsDialog('The Open World', ['Five lands lie round the Crossroads, one for each colour of Magic, and more lie past those. Roads are safe; in the tall grass wild creatures can attack.', 'Each land has a dungeon with guards, a chest and a boss. A boss you beat gives its land’s emblem, and each emblem opens ways that were closed. With all five, the Shrine at the Crossroads calls the Spirit Dragon.', 'Losing a fight is no disaster: you wake at the camp (or outside the dungeon), with nothing lost. A Repel from the Card Shop (Supplies) keeps wild creatures away for a while.'], [{ text: 'Let’s go', primary: true, fn: owExpIntro }]); return; }
  owExpIntro();
}
// leaving puts you back in town just inside the north gate
function owClose(toTown) {
  owStop(); wildsDuel = null; const r = document.getElementById('wildsRoot'); if (r) r.remove(); document.body.classList.remove('wilds-on');
  if (toTown) { const t = townState(); t.x = 17; t.y = 1; t.dir = 'down'; townSave(t); try { openTown(); } catch (e) { /* no town */ } }
}
function owStop() { if (owRun) { cancelAnimationFrame(owRun.raf); const st = owState(); st.x = owRun.x; st.y = owRun.y; st.dir = owRun.dir; owSave(st); } owRun = null; }
function owSay(text) { wildsSay(text); }
function owPlaceName(st) { if (st.dg) return WILDS_DUNGEONS[st.dg.id].name; if (st.room) return owRoom(st.room).name; const reg = wwRegionAt(st.x, st.y); return reg.town && reg.town !== reg.name && owInTown(st.x, st.y) ? `${reg.town}, ${owLow(reg.name)}` : reg.name; }
// near a town's buildings (for the place's name)
function owInTown(x, y) { const g = wwWorld().g; for (let b = -3; b <= 3; b++) for (let a = -3; a <= 3; a++) { const t = (g[y + b] || [])[x + a]; if (t === 'R' || t === 'd') return true; } return false; }
// v0.99.166 coming into a town (the owner: "a pop up when entering a new area"): its name large across the middle of the screen, between two thin gold
// rules, with its plane and land under it; it fades in, stays a moment and fades out. Once each time you come in (not again for a minute).
const OW_CARD = { at: '', t: {} };
function owTownCard(st) {
  const reg = st.dg || st.room ? null : wwRegionAt(st.x, st.y), town = reg && reg.town && owInTown(st.x, st.y) ? reg.town : '';
  if (town === OW_CARD.at) return false; OW_CARD.at = town; if (!town || Date.now() - (OW_CARD.t[town] || 0) < 60000) return false;
  OW_CARD.t[town] = Date.now(); return owTitleCard(document.getElementById('wildsRoot'), town, [reg.plane, reg.name !== town ? reg.name : ''].filter(Boolean).join(' · '));
}
function owTitleCard(root, name, sub) {
  if (!root) return false; const old = root.querySelector('.ow-card'); if (old) old.remove();
  const el = h('div', { class: 'ow-card', role: 'status', 'aria-label': name + (sub ? ', ' + sub : '') }, h('i', { class: 'ow-card-rule' }), h('div', { class: 'ow-card-name', text: name }), sub ? h('div', { class: 'ow-card-sub', text: sub }) : null, h('i', { class: 'ow-card-rule' }));
  root.append(el); setTimeout(() => el.remove(), 4600); return true;
}
function owHud() {
  const st = owState(), t = document.getElementById('owTitle'), c = document.getElementById('owCoins'), e = document.getElementById('owEmb');
  const w = document.getElementById('owTime'); if (w) { w.textContent = owTimeText(st) + owWeatherTag(st); w.title = owTimeNext(st) + (owWeatherHere(st) ? ` ${OW_WX[owWeatherHere(st)][0]} here today.` : ''); w.classList.toggle('night', owIsNight(st)); } owQuestNotice(st); owTrackUpdate(st);   // v0.99.168 the quest tracker
  if (t) { const name = owPlaceName(st); if (t.textContent !== name) { t.textContent = name; const big = owTownCard(st); t.classList.remove('on'); if (!big) { void t.offsetWidth; t.classList.add('on'); clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('on'), 2600); } } }   // v0.99.158 the place's name shows for a moment (v0.99.166 a town gets its title card instead)
  const mb = document.getElementById('owMenuBtn'); if (mb) { const due = [owQuestsDue(st).length ? 'quests' : '', owPagesDue(st).length ? 'pages' : ''].filter(Boolean); mb.classList.toggle('due', due.length > 0); mb.dataset.due = due.join(' '); mb.setAttribute('aria-label', 'Menu' + (due.length ? ': ' + due.map(d => d === 'quests' ? 'a quest is ready to hand in' : 'a Bestiary reward is waiting').join(', ') : '')); }
  if (c) c.textContent = `● ${townState().coins} coins`; if (e) e.textContent = `Emblems ${owEmblems(st)}/5${st.repel ? ` · Repel ${st.repel}` : ''}`;
  const x = document.getElementById('owStat'); if (x) { const p = owExp(st); x.textContent = `Lv ${p.L} · ♥ ${p.life}/${p.max} · Cards ${p.avail}/${p.deckN} · Mana ${p.mana}`; x.title = `Level ${p.L}${p.next ? ` (${st.xp}/${p.next} experience to the next)` : ' (the highest)'}. Life ${p.life} of ${p.max}. ${p.avail} of your ${p.deckN} cards are left to cast until you rest. Your mana level: the next fight starts with ${p.mana}.`; }
}
// v0.99.158 the view takes the screen's shape (the owner: "Why isn't the game wide screen?"); v0.99.158 it fills the whole screen (src/95-open-world-menu.js):
// about 12 tiles tall (11 across when upright), each tile drawn at most 64 pixels, and as many tiles the other way as cover the screen
const owUp = () => (innerHeight > innerWidth * 1.15 || document.documentElement.classList.contains('portrait-ui')) && innerWidth < 760;
function owViewSize(up) {
  const W = Math.max(200, innerWidth), H = Math.max(160, innerHeight), t = Math.max(24, Math.min(64, Math.min(W, H) / (up ? 11 : 12)));
  return [Math.max(9, Math.min(34, Math.ceil(W / t))), Math.max(9, Math.min(30, Math.ceil(H / t)))];
}
function owView() {
  const root = document.getElementById('wildsRoot'); if (!root) return; wildsDuel = null; if (owRun) { cancelAnimationFrame(owRun.raf); owRun = null; }   // the saved place is the one to show (a door or a stair may just have changed it)
  const up = owUp(), [vw, vh] = owViewSize(up);
  const st = owState(), k = Math.max(innerWidth / (vw * TS), innerHeight / (vh * TS));   // v0.99.158 the canvas covers the screen (a sliver of a tile may fall off an edge)
  const cv = h('canvas', { class: 'ow-cv', width: vw * TS * owSS(), height: vh * TS * owSS(), style: `width:${Math.ceil(vw * TS * k)}px;height:${Math.ceil(vh * TS * k)}px`, 'aria-label': 'The Open World: walk with the arrow keys (hold Shift to run); Start or Esc for the menu' });
  const pad = h('div', { class: 'town-pad', 'aria-label': 'Walk' }, ...[['up', '▲'], ['left', '◀'], ['right', '▶'], ['down', '▼']].map(([d, s]) => { const b = h('button', { class: 'town-pb ' + d, 'aria-label': 'Walk ' + d, text: s }); owHold(b, d); return b; }),
    h('button', { class: 'town-pb act', 'aria-label': 'Look or use', text: 'A', onclick: () => owUse() }));
  root.replaceChildren(h('div', { class: 'ow-full' + (up ? ' up' : '') }, cv,
    h('div', { class: 'ow-hudl' }, h('span', { class: 'ow-hchip ow-stat', id: 'owStat' })),
    h('div', { class: 'ow-hudr' }, h('span', { class: 'ow-hchip ow-time', id: 'owTime' }), h('button', { class: 'ow-menu-btn', id: 'owMenuBtn', text: '☰ Menu', title: 'The menu (Start on a controller, Esc on a keyboard)', 'aria-label': 'Menu', onclick: () => owMenu() })),
    h('div', { class: 'ow-place', id: 'owTitle', role: 'status' }), h('div', { class: 'ow-track', id: 'owTrack', hidden: true, 'aria-label': 'Quests in progress' }), h('button', { class: 'ow-hint', id: 'owHint', hidden: true, onclick: () => owUse() }), pad, h('div', { class: 'town-say ow-say', id: 'wildsSay', 'aria-live': 'polite' })));
  owRun = { x: st.x, y: st.y, fx: st.x, fy: st.y, dir: st.dir, step: 0, moving: null, path: [], held: null, raf: 0, cv, pal: townHeroPal(), G: owGrid(st), after: null, vw, vh, up };
  owRun.ms = owStepMs(st, owRun.G);
  if (owSolid(owRun.G, st, owRun.x, owRun.y)) { const [ax, ay] = st.dg ? owDgStart(st.dg.id) : st.room ? owRoomStart(st.room) : WW_ARRIVE; owRun.x = owRun.fx = ax; owRun.y = owRun.fy = ay; }
  cv.addEventListener('click', e => { const r = owRun; if (!r) return; const b = cv.getBoundingClientRect(), cam = owCam(r), tx = Math.floor(cam[0] + (e.clientX - b.left) / b.width * r.vw), ty = Math.floor(cam[1] + (e.clientY - b.top) / b.height * r.vh); owWalkTo(tx, ty); });
  owHud();
  const loop = ts => { if (!owRun || owRun.cv !== cv) return; owStepFrame(ts); owDraw(ts); if (owRun && owRun.cv === cv) owRun.raf = requestAnimationFrame(loop); };   // v0.99.166 a step can leave the Open World (into a town): then stop
  owRun.raf = requestAnimationFrame(loop);
}
// ---- walking: a tile at a time (150 ms), like the town; walking into a sign, the shrine, the camp, a guard or a boss reads or uses it
function owTry(dir) {
  if (!OW_FACE[dir]) return false;   // v0.99.168 no direction: nothing (an undefined one used to break the drawing)
  const r = owRun; if (!r || r.moving || r.lock || wildsDuel || document.querySelector('#wildsRoot .town-dlg')) return false;   // v0.99.159 r.lock: a duelist is walking up to you
  const st = owState();
  if (dir === 'down' && owTile(r.G, r.x, r.y + 1) === ')' && owHgt(r.G, r.x, r.y) > owHgt(r.G, r.x, r.y + 1) && !owSolid(r.G, st, r.x, r.y + 2) && !owHgtBlocks(r.G, r.x, r.y + 1, r.x, r.y + 2)) {   // v0.99.169 hop down a bank, landing past it
    r.face = OW_FACE.down; r.dir = 'down'; r.moving = { from: [r.x, r.y], to: [r.x, r.y + 2], t0: performance.now(), ms: 330, hop: 1 }; r.stepN = (r.stepN || 0) + 1; owDogStep(r, st); r.y += 2; try { sgJingle('hop'); } catch (e) { /* no sound */ } return true;
  }
  const plan = owPlanStep((x, y) => owSolid(r.G, st, x, y) || owHgtBlocks(r.G, r.x, r.y, x, y), r.x, r.y, dir);   // v0.99.169 and a change of level (src/95-open-world-height.js)   // v0.99.166 8 directions (src/95-open-world-hero.js)
  r.face = OW_FACE[dir]; r.dir = owDir4(dir);
  if (plan.bump) { r.held = null; owBump(plan.bump[0], plan.bump[1]); return false; }
  if (!plan.to) return false;
  const [nx, ny] = plan.to; if (!plan.diag) { r.face = OW_FACE[plan.dir]; r.dir = plan.dir; }
  r.moving = { from: [r.x, r.y], to: [nx, ny], t0: performance.now(), ms: (r.ms || 150) * (plan.diag ? 1.41 : 1) * (owRunning(r) ? OW_RUN_K : 1) }; r.stepN = (r.stepN || 0) + 1; owDogStep(r, st); r.x = nx; r.y = ny; return true;   // v0.99.168 running (src/95-open-world-life.js)
}
function owStepFrame(ts) {
  const r = owRun; if (!r) return;
  if (r.moving) { const k = Math.min(1, (ts - r.moving.t0) / (r.moving.ms || r.ms || 150)); r.fx = r.moving.from[0] + (r.moving.to[0] - r.moving.from[0]) * k; r.fy = r.moving.from[1] + (r.moving.to[1] - r.moving.from[1]) * k; r.step = k < 0.5 ? 1 : 0; r.hopY = r.moving.hop ? -Math.round(Math.sin(Math.PI * k) * 9) : 0;   // v0.99.155 r.ms: faster on a mount (v0.99.158 this comment had swallowed the glide and the walking frames)
    if (k >= 1) { r.moving = null; r.fx = r.x; r.fy = r.y; r.hopY = 0; if (owArrive(r.x, r.y)) return; } }
  if (!r.moving && owRun === r) { if (r.path.length) { const [nx, ny] = r.path.shift(); const dir = owDirOf(Math.sign(nx - r.x), Math.sign(ny - r.y)); if (!dir || !owTry(dir)) r.path = []; } else if (r.after) { const [ax, ay] = r.after; r.after = null; r.dir = ax > r.x ? 'right' : ax < r.x ? 'left' : ay > r.y ? 'down' : 'up'; r.face = OW_FACE[r.dir]; owBump(ax, ay); } else if (r.held) owTry(r.held); }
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
  const prev = new Map([[key(r.x, r.y), null]]), q = [[r.x, r.y]], sol = (a, b) => a < 0 || b < 0 || a >= G.w || b >= G.h || owSolid(G, st, a, b); let found = null, n = 0;
  while (q.length && n++ < 4000) { const [x, y] = q.shift();
    if (goal ? x === goal[0] && y === goal[1] : Math.abs(x - use[0]) + Math.abs(y - use[1]) === 1) { found = [x, y]; break; }
    for (const [nx, ny] of owPathNext((a, b) => sol(a, b) || owHgtBlocks(G, x, y, a, b), x, y)) { const k = key(nx, ny); if (nx < 0 || ny < 0 || nx >= G.w || ny >= G.h || prev.has(k) || owHgtBlocks(G, x, y, nx, ny) || owSolid(G, st, nx, ny)) continue; if (!G.dg && !G.inside && G.g[ny][nx] === 'h' && G.g[r.y][r.x] !== 'h' && !(goal && goal[0] === nx && goal[1] === ny)) continue; prev.set(k, [x, y]); q.push([nx, ny]); } }
  if (!found) { owSay('You can’t walk there.'); return; }
  const path = []; let cur = found; while (cur && !(cur[0] === r.x && cur[1] === r.y)) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
  r.path = path; r.held = null; r.after = use && ((G.dg ? '123B' : G.inside ? OW_ROOM_USE : 'SHCFVYNL$vioxgsbIrqmwjz').includes(owTile(G, use[0], use[1])) || (!G.dg && !G.inside && (owHuntAt(st, use[0], use[1]) || owSecretAt(st, use[0], use[1])))) ? use : null;
}
function owUse() { const r = owRun; if (!r) return; const [ax, ay] = TOWN_DIRS[r.dir]; if (!owBump(r.x + ax, r.y + ay)) owSay('Nothing here. Walk into a sign, a person, a chest, a waystone, a spring or the camp to use it.'); }
// the tile in front of you: signs, the shrine, the camp, the broken bridge; in a dungeon its guards and boss
function owBump(x, y) {
  const st = owState(), G = owRun ? owRun.G : owGrid(st), t = owTile(G, x, y);
  if (G.dg) { if (/[123]/.test(t) && !owGuardDown(st, G.dg, +t)) { owGuardDlg(G.dg, +t); return true; } if (t === 'B') { owBossDlg(G.dg); return true; } return false; }
  if (G.inside) return owRoomBump(G, st, x, y, t);
  { const sc = owSecretAt(st, x, y); if (sc) { owSecretDlg(sc); return true; } }   // v0.99.155
  if (owHeroBump(st, x, y)) return true;   // v0.99.159
  if (t === 'z') { owFishSpot(x, y); return true; }
  if ('qmwjR'.includes(t)) return owTownBump(G, st, x, y, t);
  if (t === ',') { const b = owHuntAt(st, x, y); if (b) owHuntDlg(b); return !!b; }
  if (t === 'S') { owSay(G.signs[x + ',' + y] || 'A weathered signpost.'); return true; }
  if (t === 'H') { owShrineDlg(); return true; }
  if (t === 'C' || t === 'F') { owCampDlg(); return true; }
  if (t === 'V') { owSpringDlg(wwRegionAt(x, y).id); return true; }
  if (t === 'Y') { owWayDlg(wwRegionAt(x, y).id); return true; }
  if (t === 'N') { const p = G.W.npcs[x + ',' + y]; if (p) owTalk(p, null, wwRegionAt(x, y).id); return !!p; }   // v0.99.155 people on the map can sell things too
  if (t === '$') { owCache(G.W.caches[x + ',' + y]); return true; }
  if (t === 'L' && owSolid(G, st, x, y)) { owLegendDlg(G.W.legends[x + ',' + y]); return true; }
  if ('vioxgsbIr'.includes(t) && owSolid(G, st, x, y)) { owSay(wwShut(st, t)); return true; }
  return false;
}
// a step ended on a tile: doors, the way back to town, chests, and the tall grass
function owArrive(x, y) {
  const r = owRun, st = owState(), G = r.G, t = owTile(G, x, y);
  st.x = x; st.y = y; st.dir = r.dir;
  const hour = owHour(st.clock), turned = owTick(st); if (turned || hour !== owHour(st.clock)) { owSave(st); owHud(); }   // time passes as you walk
  if (turned && owTurned(st, 'EDcd'.includes(t))) return false;   // the first night is explained: nothing else happens on this step (a door or a chest goes first: the next night explains it)
  if (G.inside) { if (t === 'E') { owLeaveRoom(st); return true; } owSave(st); return false; }   // v0.99.154 inside a building: the door out
  if (!G.dg) {
    if (t === 'E') { owSave(st); owClose(true); return true; }
    if (t === 'd') return owEnterRoom(st, x, y);
    if (t === 'D') { const reg = wwRegionAt(x, y); st.dg = { id: reg.id }; [st.x, st.y] = owDgStart(reg.id); st.dir = 'up'; owSave(st); owView(); owSay(`${WILDS_DUNGEONS[reg.id].name}: guards block the halls, and its boss waits at the back.`); return true; }
    const reg = wwRegionAt(x, y);
    if (!st.seen.includes(reg.id)) { st.seen.push(reg.id); owSay(reg.tier ? `${reg.name}${reg.colour ? `, the ${reg.colour} land` : ''}. Danger ${WW_STARS(reg.tier)}.` : reg.name); }
    if (r.lastReg && r.lastReg !== reg.id) owHud(); r.lastReg = reg.id;
    { const f = owHeroArrive(st, x, y, reg); if (f === 'stop') return true; if (f === 'dug') { owSave(st); owHud(); return false; } }   // v0.99.159 (src/95-open-world-heroes.js)
    { const cu = owCurioAt(st, x, y); if (cu) { owSave(st); owFoundCurio(cu.id); return false; } }   // v0.99.155 a curio on the ground
    if (t === ',' && reg.tier > 0) {
      if (st.repel > 0) { st.repel--; if (!st.repel) owSay('The Repel wears off: wild creatures can find you again.'); owSave(st); owHud(); return false; }
      st.safe++; if (st.safe > OW_SAFE && Math.random() < owRideOdds(st) * owWeatherOdds(st) / OW_ODDS) {   // v0.99.155 on a mount: half as often (none on the pegasus)
      st.safe = 0; owSave(st); owEncounter(reg); return true; }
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
  const night = owIsNight(owState()) && !!reg.night, { group, pool } = night ? reg.night : reg, n = group[0] + Math.floor(Math.random() * (group[1] - group[0] + 1)), foes = [];
  for (let i = 0; i < n; i++) foes.push(owPick(pool));
  foes.sort((a, b) => (WILDS_FOES[b].p + WILDS_FOES[b].t) - (WILDS_FOES[a].p + WILDS_FOES[a].t));
  owFight({ id: 'wild-' + reg.id, name: reg.name + (night ? ', at night' : ''), foes, world: 'wild', land: reg.id, tier: reg.tier, scene: OW_SCENE[reg.id], night, foil: Math.random() < (night ? OW_FOIL_NIGHT : OW_FOIL_ODDS) });
}
function owFight(S) {
  if (wildsComing()) return;   // v0.99.160 one is already on its way in
  const why = owDeckWhy(); if (why) { owSay(why.charAt(0).toUpperCase() + why.slice(1) + '. Change it at the camp (or in town).'); return; }
  owStop(); const st = owState(), e = owExp(st), cards = owAvailable(st);   // v0.99.138 only the cards not used since you last rested
  owMeet(st, S.foes); owSave(st);   // the Bestiary: these creatures are met now
   const root = document.getElementById('wildsRoot'); if (!root) return;
  wildsEncounter(['boss', 'legend', 'shrine', 'beast'].includes(S.world) ? 'boss' : 'wild', () => { const D = wildsStart(S, cards, { life: e.life, maxLife: e.max, max: e.mana }); if (D) { D.gear = owGearFight(st); if (D.gear.mana) { D.mana += D.gear.mana; wildsLog(D, `Your Mind Stone: +${D.gear.mana} mana this turn.`); } owFoilStart(D, S); owAllyStart(D, S); } if (D && !cards.length) wildsLog(D, 'Every card is used: rest at the camp or drink from a spring. Run if you can.'); wildsDuelView(); if (['boss', 'legend', 'shrine', 'rival', 'beast'].includes(S.world)) owBossIntro(S); });   // v0.99.160 the way in: flashes, bars and a sting   // v0.99.158 its name across the screen
}
function owMetNow(foes) { const st = owState(); owMeet(st, foes); owSave(st); }   // you walked up to them: they are in the Bestiary
const owDungeonTier = id => (wwLand(id) || {}).tier || 1;
function owGuardDlg(id, k) {
  const D = WILDS_DUNGEONS[id], foes = D.guards[k - 1]; if (!foes) return; owMetNow(foes);
  wildsDialog(`${D.name}: guard ${k} of ${D.guards.length}`, [`${wildsList(foes)} block${foes.length === 1 ? 's' : ''} the way on.`, `Beat them to pass (${15 + 5 * owDungeonTier(id)} coins).`],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: `guard-${id}-${k}`, name: `${D.name}: guard ${k}`, foes, world: 'guard', land: id, k, tier: owDungeonTier(id), scene: OW_SCENE.dungeon }) }],
    h('div', { class: 'wm-foes' }, ...foes.map(n => wildsFoeCard(n, 1))));
}
function owBossDlg(id) {
  const D = WILDS_DUNGEONS[id], st = owState(), first = !st.bosses.includes(id), foes = [D.boss].concat(D.escort), tier = owDungeonTier(id), land = wwLand(id), prize = land.prize; owMetNow(foes);
  wildsDialog(`${D.name}: ${D.boss}`, [`${D.boss} waits here with ${wildsList(D.escort)}. A boss: it has ${D.lives} lives and rises again with no damage each time it falls.`, first ? `Beat it for ${prize ? `its card (${prize.card})` : `the ${land.colour} emblem`}, ${60 + 20 * tier} coins and a pack.` : `You have beaten it${prize ? '' : ' and have its emblem'}. A win again pays 20 coins.`],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: `boss-${id}`, name: D.name, foes, lives: D.lives, boss: true, world: 'boss', land: id, tier, scene: OW_SCENE.dungeon }) }],
    h('div', { class: 'wm-foes' }, ...foes.map((n, k) => wildsFoeCard(n, k === 0 ? D.lives : 1))));
}
function owShrineDlg() {
  const st = owState(), n = owEmblems(st), S = WILDS_SHRINE, foes = [S.boss].concat(S.escort), lands = WILDS_REGIONS.filter(r => r.colour);
  const have = lands.map(r => `${st.bosses.includes(r.id) ? '◆' : '◇'} ${r.colour}`).join('   ');
  if (n < lands.length) { wildsDialog(S.name, ['Five empty sockets ring an old stone. Set an emblem in each and something ancient will answer.', `Emblems: ${have}`], [{ text: 'Leave it', primary: true }]); return; }
  const first = !st.bosses.includes('S'); owMetNow(foes);
  wildsDialog(S.name, [`All five emblems glow. ${S.boss}, the Spirit Dragon, answers with ${wildsList(S.escort)} (${S.lives} lives).`, first ? 'Beat it to be the Champion of the Open World: 300 coins and two packs.' : 'You are the Champion. A win again pays 50 coins.'],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: 'shrine', name: S.name, foes, lives: S.lives, boss: true, world: 'shrine', land: 'S', tier: 5, scene: OW_SCENE.shrine }) }],
    h('div', { class: 'wm-foes' }, ...foes.map((nm, k) => wildsFoeCard(nm, k === 0 ? S.lives : 1))));
}
// ---- v0.99.140 a card found out here joins your cards; with as many as a deck can use already, it is worth 25 coins instead. The text that says so.
function owGainCard(card, where) {
  const ws = wildsState(); if ((ws.own[card] || 0) < wildsCap(card)) { ws.own[card] = (ws.own[card] || 0) + 1; wildsSave(ws); return `${card}. It is in your cards now: add it to your deck from Deck.`; }
  try { townEarn(25, where); } catch (e) { /* no town */ } return `${card}, but you already have ${wildsCap(card)}: you sell it for 25 coins.`;
}
// a chest on the map
function owCache(key) {
  const st = owState(); if (!key) return; if (st.caches.includes(key)) { owSay('The chest is empty: you were here before.'); return; }
  const c = WW_LANDS[key[0]].caches[key[1]], got = [], name = wwLand(key[0]).name; st.caches.push(key);
  for (const [k, one, many] of [['potion', 'a Potion', 'Potions'], ['elixir', 'an Elixir', 'Elixirs'], ['repel', 'a Repel', 'Repels']]) if (c[k]) { st.bag[k] += c[k]; got.push(c[k] > 1 ? c[k] + ' ' + many : one); }
  owSave(st); if (c.coins) { try { townEarn(c.coins, `found a chest in ${name}`); } catch (e) { /* no town */ } got.push(c.coins + ' coins'); }
  const text = c.card ? owGainCard(c.card, `found a chest in ${name}`) : '';
  wildsDialog('A chest!', [got.length ? `Inside: ${wildsList(got)}.` : '', text ? `${got.length ? 'And a card' : 'Inside, a card'}: ${text}` : ''].filter(Boolean), [{ text: 'Take it', primary: true }], c.card ? h('div', { class: 'wm-foes' }, owCardEl(c.card)) : null, true); owHud();
}
// a legend: a real legendary creature with lives and company, met once; beaten, its card is yours
function owLegendDlg(id) {
  const L = WW_LANDS[id] && WW_LANDS[id].legend; if (!L) return; const tier = wwLand(id).tier, foes = [L.name].concat(L.escort); owMetNow(foes);
  wildsDialog(L.name, [`A legend of ${wwLand(id).name.replace(/^The /, 'the ')}${L.escort.length ? `, with ${wildsList(L.escort)}` : ''}. It has ${L.lives} lives.`, `Beat it and its card is yours, with ${40 + 15 * tier} coins and a pack. It fights as long as you do: you can walk away and come back.`],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: 'legend-' + id, name: L.name, foes, lives: L.lives, boss: true, world: 'legend', land: id, tier, scene: OW_SCENE[id], night: owIsNight(owState()) }) }],
    h('div', { class: 'wm-foes' }, ...foes.map((n, k) => wildsFoeCard(n, k === 0 ? L.lives : 1))));
}
function owChest(id) {
  const D = WILDS_DUNGEONS[id], card = D.chest, st = owState(), ws = wildsState(); if (st.chests.includes(id)) return;
  st.chests.push(id); owSave(st);
  if ((ws.own[card] || 0) < WILDS_MAX_COPIES) { ws.own[card] = (ws.own[card] || 0) + 1; wildsSave(ws); wildsDialog('A chest!', [`Inside: ${card}. It is in your Wilds cards now: add it to your deck from Deck.`], [{ text: 'Take it', primary: true }], h('div', { class: 'wm-foes' }, owCardEl(card))); }
  else { try { townEarn(25, `found a chest in ${D.name}`); } catch (e) { /* no town */ } wildsDialog('A chest!', [`Inside: ${card}, but you already have ${WILDS_MAX_COPIES}. The chest also holds 25 coins: you take those.`], [{ text: 'Take them', primary: true }]); owHud(); }
}
// one of your Wilds cards, shown like an enemy card: its picture, name and what it does
function owCardEl(name) { const c = WILDS_CARDS[name] || {}, r = wildsRead(name); return h('div', { class: 'wm-foe' }, wildsSpriteCv({ name, col: c.col || [], ty: c.t || 'Creature' }), h('b', { text: name }), h('span', { text: wildsCardText(r) })); }
// the first defeat of a land's boss: one of the five emblems and its gift, or a later land's prize
function owPrize(id, st) {
  const land = wwLand(id), G = WW_GIFTS[id], n = owEmblems(st);
  if (!land.colour) return land.prize ? `${land.prize.text} You also won ${owGainCard(land.prize.card, 'beat a boss')}` : '';
  return `You won the ${land.colour} emblem: ${n} of 5. Its gift is ${G.name}: ${G.text}.${n === 4 ? ' The iron gate north of the Gloomfen will open for you.' : n === 5 ? ' Take all five to the Shrine at the Crossroads.' : ''}`;
}
// called by wildsEnd (src/94-wilds.js) when a fight out here ends
function owDuelEnd(D, won, why) {
  const S = D.stop, st = owState();
  if (!won) {   // v0.99.138 you wake at the camp, rested (dungeon progress stays)
    st.losses++; D.endWhy = why || 'You were beaten.'; wildsLog(D, D.endWhy);
    D.owWake = st.dg ? `You come to by the campfire at the Crossroads, far from ${WILDS_DUNGEONS[st.dg.id].name}. Its guards stay beaten.` : 'You wake up by the campfire at the Crossroads.';
    st.dg = null; st.room = null; st.x = WW_CAMP[0]; st.y = WW_CAMP[1]; st.dir = 'down'; st.safe = 0; owSave(st); owRest(); return;
  }
  st.wins++; const before = owExp(st); let coins = 0, pack = 0, extra = '';
  if (S.world === 'wild') coins = Math.round((6 + 4 * S.tier) * (S.night ? 1.5 : 1));
  else if (S.world === 'hunt') { const w = owHuntWon(st, S.foes[0]); coins = w.coins; extra = w.extra; }
  else if (S.world === 'guard') { coins = 15 + 5 * S.tier; st.guards[S.land] = Math.max(st.guards[S.land] || 0, S.k); extra = S.k < WILDS_DUNGEONS[S.land].guards.length ? 'The way on is open.' : 'The way to the boss is open.'; }
  else if (S.world === 'boss') { const first = !st.bosses.includes(S.land); if (first) { st.bosses.push(S.land); coins = 60 + 20 * S.tier; pack = 1; extra = owPrize(S.land, st); } else coins = 20; }
  else if (S.world === 'legend') { coins = 40 + 15 * S.tier; if (!st.legends.includes(S.land)) { st.legends.push(S.land); pack = 1; extra = `${S.foes[0]} bows, and joins you: ${owGainCard(S.foes[0], 'beat a legend')}`; } }
  else if (S.world === 'shrine') { const first = !st.bosses.includes('S'); if (first) { st.bosses.push('S'); coins = 300; pack = 2; extra = 'The Spirit Dragon is beaten: you are the Champion of the Open World! Far to the north, past the Tidewater Isles, something has come unsealed.'; } else coins = 50; }
  else if (S.world === 'rival') { const w = owRivalWon(st, S); coins = w.coins; extra = w.extra; }   // v0.99.159 (src/95-open-world-heroes.js)
  else if (S.world === 'beast') { const w = owBeastWon(st, S); coins = w.coins; pack = w.pack; extra = w.extra; }
  if (S.foil) { coins *= 3; extra = owFoilWon(st, S); }   // v0.99.158 a foil: treasure
  extra = [extra, owAllyAfter(D, st), owFameWin(st, S, pack)].filter(Boolean).join(' ');   // v0.99.159 your companion; renown
  // v0.99.138 the expedition: life and mana level carry on, the cards cast are used (creatures still standing come back), experience, drops
  owSpend(D, st); if (Number.isFinite(D.life)) st.life = Math.max(1, Math.min(before.max, D.life)); if (Number.isFinite(D.max)) st.mana = Math.max(1, Math.min(10, D.max));
  const pages = owPagesDue(st), found = owBeat(st, S.foes), page = owPagesDue(st).filter(id => !pages.includes(id)).map(id => owLow(wwLand(id).name));
  const xp = Math.round((OW_XP[S.world] || OW_XP.wild)(S.tier || 1) * (S.world === 'wild' && S.night ? 1.5 : 1) * (S.foil ? 2 : 1)), L0 = before.L; st.xp += xp; const L1 = owLevel(st.xp), drops = owDrops(S, st);
  if (L1 > L0) st.life = Math.min(owMaxLife(L1) + owLifeBonus(st), (st.life == null ? before.max : st.life) + owMaxLife(L1) - owMaxLife(L0));
  owSave(st); D.reward = { coins, pack, extra, xp, drops, up: L1 > L0 ? L1 : 0, found, page };
  try { townEarn(coins, `won a fight in ${S.name} (the Open World)`); } catch (e) { /* no town */ }
  for (let k = 0; k < pack; k++) try { earnPack(`beat ${S.foes[0]} in the Open World`); } catch (e) { /* no packs */ }
  try { townQuest('wilds'); } catch (e) { /* no quests */ }
  wildsLog(D, `You win! +${coins} coins${pack ? ` and ${pack === 1 ? 'a pack' : pack + ' packs'}` : ''}.`);
}
function owEndDlg(D) {
  if (D.phase === 'won') { wildsDialog('Victory!', [], [{ text: 'Back to the map', primary: true, fn: owView }], owWinPanel(D), true); sgJingle('win'); }   // v0.99.157 (src/95-open-world-feel.js)
  else { wildsDialog('Beaten', [D.endWhy || 'You were beaten.', D.owWake || '', 'You rested till morning: life full, every card back, mana 1. Nothing else is lost.'].filter(Boolean), [{ text: 'Back to the map', primary: true, fn: owView }], null, true); sgJingle('lose'); }
}

// running keeps what the fight cost: your life, your mana level, and the cards you cast (creatures still standing come back) (v0.99.138)
function owFlee() { wildsDialog('Run away?', ['You get away safely and this fight is over. Your life and mana stay as they are now, and the cards you cast stay used (creatures still standing come back).'], [{ text: 'Run', primary: true, fn: () => { const D = wildsDuel; if (D && D.stop && D.stop.world && D.phase !== 'won' && D.phase !== 'lost') { const st = owState(), e = owExp(st); owSpend(D, st); st.life = Math.max(1, Math.min(e.max, D.life)); st.mana = Math.max(1, Math.min(10, D.max)); owSave(st); } owView(); } }]); }
function owBuyRepel() { const t = townState(); if (t.coins < OW_REPEL_PRICE) return false; t.coins -= OW_REPEL_PRICE; t.log.unshift({ at: Date.now(), text: `Bought ${OW_REPEL_PACK} Repels (-${OW_REPEL_PRICE} coins)` }); townSave(t); const s = owState(); s.bag.repel += OW_REPEL_PACK; owSave(s); return true; }
// ---- the town's north gate (src/93-town.js)
function townWorldGate() {
  const st = wildsState(), done = WILDS_TRAIL.filter(s => st.cleared.includes(s.id)).length;
  if (!owUnlocked()) { townDialog('The north gate', null, ['The north gate is barred. Beyond it lies the Open World: five lands of Magic creatures, their dungeons and their bosses.', `The guards open it for anyone who has cleared the Wilds, the training grounds past the east gate: ${done} of ${WILDS_TRAIL.length} stops cleared.`], [{ text: 'Go to the Wilds', primary: true, fn: () => townWalkTo(TOWN_W - 1, 7, true) }]); return; }
  const w = owState(); townDialog('The Open World', null, ['Past the north gate lie five lands, one for each colour of Magic, round the Crossroads, and more lie past those. Roads are safe; tall grass is where wild creatures attack.', `Emblems: ${owEmblems(w)} of 5.${owWays(w).length > 1 ? ' Waystones take you back to the lands you have touched one in.' : ''}`], [{ text: 'Go through', primary: true, fn: openWorld }]);
}
// ---- drawing: the camera follows you; every tile is drawn in code (wwHash gives each tile its own details, the same every visit)
function owCam(r) { const G = r.G, c = (n, v, f) => n <= v ? (n - v) / 2 : Math.max(0, Math.min(n - v, f - (v - 1) / 2)); return [c(G.w, r.vw, r.fx), c(G.h, r.vh, r.fy)]; }   // v0.99.154 a room smaller than the view sits in its middle
const OW_SPR = new Map();
function owSprite(name) { if (!OW_SPR.has(name)) { const f = WILDS_FOES[name] || { col: [], ty: 'Creature' }; OW_SPR.set(name, wildsSpriteCv({ name, foe: true, col: f.col, ty: f.ty })); } return OW_SPR.get(name); }
function owDraw(ts) {
  const r = owRun; if (!r) return; const ctx = r.cv.getContext('2d'), st = owState(), G = r.G, [cx, cy] = owCam(r), ox = Math.round(cx * TS), oy = Math.round(cy * TS);
  r.cv.ss = r.cv.width / (r.vw * TS); ctx.setTransform(r.cv.ss, 0, 0, r.cv.ss, 0, 0);   // v0.99.166 drawn in map pixels at the canvas's density
  ctx.imageSmoothingEnabled = false; ctx.fillStyle = '#000'; ctx.fillRect(0, 0, r.vw * TS, r.vh * TS);
  for (let y = Math.floor(cy); y <= Math.ceil(cy + r.vh); y++) for (let x = Math.floor(cx); x <= Math.ceil(cx + r.vw); x++) if (x >= 0 && y >= 0 && x < G.w && y < G.h) { owDrawTile(ctx, G, st, x, y, x * TS - ox, y * TS - oy, ts); owDrawHgt(ctx, G, x, y, x * TS - ox, y * TS - oy); }   // v0.99.169 raised ground's light, edges and shadows
  owDrawShadows(ctx, r, st, ox, oy);   // v0.99.163 the shadows of everything standing on the ground (src/95-open-world-light.js)
  owDrawHunts(ctx, r, st, ox, oy, ts);
  const frames = TOWN_HERO[r.dir === 'left' || r.dir === 'right' ? 'side' : r.dir], fr = frames[r.moving ? r.step : 0], hx = Math.round(r.fx * TS) - ox, hy = Math.round(r.fy * TS) - oy;
  owDrawCritters(ctx, r, st, ox, oy, ts);   // v0.99.157 hens, cats and the rest (src/95-open-world-feel.js)
  owDrawWalkers(ctx, r, st, ox, oy, ts);   // v0.99.168 townsfolk out walking (src/95-open-world-life.js)
  owDrawWonders(ctx, r, st, ox, oy, ts);   // v0.99.155 curios glinting, secret characters (src/95-open-world-wonders.js)
  owDrawHeroes(ctx, r, st, ox, oy, ts);   // v0.99.159 duelists, the hound, a great beast, buried treasure (src/95-open-world-heroes.js)
  if (!owDrawRider(ctx, r, st, hx, hy, fr, r.pal || TOWN_HERO_PAL)) owDrawHero2(ctx, r, st, hx, hy, ts, r.pal || TOWN_HERO_PAL, !!G.inside);   // v0.99.166 the new sprite, its animations and the lantern
  else { r.lampAt = null; r.lampOff = false; }
  owHintUpdate(r, st);   // v0.99.168 the action hint (src/95-open-world-life.js)
  if (!G.dg && !G.inside && owTile(G, r.x, r.y) === ',' && wwRegionAt(r.x, r.y).tier > 0) { ctx.fillStyle = (OW_PAL[wwRegionAt(r.x, r.y).id] || OW_PAL.X).w; ctx.fillRect(hx + 2, hy + 11, 12, 5); }   // walking through the tall grass
  owDrawChatter(ctx, r, st, ox, oy, ts);   // v0.99.157 someone near you says something
  owDrawSky(ctx, r, st, ox, oy, ts);   // v0.99.153 cloud shadows and birds (src/95-open-world-sky.js)
  owDrawSweep(ctx, r, ts);   // v0.99.159 a great beast's shadow
  owDrawWeather(ctx, r, st, ox, oy, ts);   // v0.99.158 rain, snow and the rest (src/95-open-world-weather.js)
  owDrawDark(ctx, r, st, ox, oy, ts); owDrawHunts(ctx, r, st, ox, oy, ts, true);
  owDrawLight(r, st, ts);   // v0.99.163 the light layer over the map
}
// owDrawTile, which draws a tile of the map, is in src/95-open-world-map.js (v0.99.140)
function owDrawDgTile(ctx, G, st, t, x, y, px, py, ts, R, rect) {
  const P = OW_DG_PAL[G.dg] || OW_DG_PAL.G, floor = () => { rect(P.floor, 0, 0, 16, 16); if (R(1) < 0.4) rect(townShade(P.floor, -0.1), Math.floor(R(2) * 12), Math.floor(R(3) * 12), 3, 2); };
  if (t === '#') { rect(P.wall, 0, 0, 16, 16); rect(townShade(P.wall, 0.12), 0, 0, 16, 2); for (let k = 0; k < 3; k++) rect(townShade(P.wall, -0.2), 0, 5 + k * 5, 16, 1); rect(townShade(P.wall, -0.2), (y % 2) * 8 + 3, 0, 1, 16); return; }
  if (t === '~') { rect(P.wa, 0, 0, 16, 16); const w = Math.floor(ts / 400 + R(7) * 4) % 4; if (w < 2) rect(P.wa2, 3 + w * 3, 7, 5, 1); return; }
  floor();
  if (t === 'p') { if (G.dg === 'R') { rect('#5a4a44', 5, 8, 6, 8); const f = Math.floor(ts / 160) % 2; rect('#ff8a3a', 5, 4 + f, 6, 4); rect('#ffd447', 7, 3 + f, 2, 3); } else if (G.dg === 'B') { rect('#6a6a7a', 4, 4, 8, 12); rect('#8a8a9a', 5, 3, 6, 2); rect('#4a4a5a', 7, 6, 2, 5); rect('#4a4a5a', 5, 8, 6, 1); } else if (G.dg === 'U') { rect(P.p, 6, 3, 4, 13); rect('#ffffff', 7, 4, 1, 4); } else if ('WFAZ'.includes(G.dg)) { rect(P.p, 4, 1, 8, 15); rect(townShade(P.p, -0.15), 4, 1, 8, 2); rect(townShade(P.p, -0.15), 4, 13, 8, 3); } else { rect(P.p, 3, 9, 10, 7); rect(townShade(P.p, 0.2), 4, 9, 8, 2); } return; }
  if (t === 'c') { const open = st.chests.includes(G.dg); rect('#3a2410', 2, 6, 12, 9); rect(open ? '#2a1a0a' : '#a0703c', 3, 7, 10, 7); rect('#ffd447', 7, 9, 2, 2); if (open) rect('#a0703c', 2, 3, 12, 3); return; }
  if (t === 'E') { rect('#141018', 3, 2, 10, 14); for (let k = 0; k < 4; k++) rect(townShade(P.floor, 0.1 - k * 0.1), 3, 12 - k * 3, 10, 2); rect('#fff4d6', 7, 1, 2, 1); return; }
  if (/[123]/.test(t)) { if (!owGuardDown(st, G.dg, +t)) { const foes = WILDS_DUNGEONS[G.dg].guards[+t - 1] || []; if (foes[0]) ctx.drawImage(owSprite(foes[0]), px, py - Math.floor(Math.abs(Math.sin(ts / 300)) * 2), 16, 16); } return; }
  if (t === 'B') { const D = WILDS_DUNGEONS[G.dg], beaten = st.bosses.includes(G.dg); ctx.globalAlpha = beaten ? 0.55 : 1; ctx.drawImage(owSprite(D.boss), px - 4, py - 8 - (beaten ? 0 : Math.floor(Math.abs(Math.sin(ts / 400)) * 2)), 24, 24); ctx.globalAlpha = 1; return; }
}
window.addEventListener('resize', () => { const r = owRun; if (!r || wildsDuel) return; clearTimeout(owRun._rt); r._rt = setTimeout(() => { if (!owRun) return; const up = owUp(), [vw, vh] = owViewSize(up); if ((up !== owRun.up || vw !== owRun.vw || vh !== owRun.vh) && !owRun.moving) { const st = owState(); st.x = owRun.x; st.y = owRun.y; st.dir = owRun.dir; owSave(st); owView(); } }, 250); });
// ---- keys: while the Open World map is up, the arrow keys / WASD walk and Enter or Space looks at or uses what is in front of you
document.addEventListener('keydown', e => {
  if (owRun) owRun.shift = e.shiftKey;   // v0.99.168 Shift held: running
  const root = document.getElementById('wildsRoot'); if (!root || !root.dataset.ow || !owRun || wildsDuel) return;
  if (root.querySelector('.town-dlg')) return;
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  if (map[e.key]) { e.preventDefault(); const r = owRun; r.path = []; r.after = null; r.keys = (r.keys || []).filter(k => k !== map[e.key]).concat(map[e.key]); r.held = owHeldDir(r.keys); if (r.held) owTry(r.held); return; }   // v0.99.166 two keys together: a diagonal
  if ((e.key === 'Enter' || e.key === ' ') && !(e.target && e.target.closest && e.target.closest('button'))) { e.preventDefault(); owUse(); }
}, true);
document.addEventListener('keyup', e => { if (!owRun) return; owRun.shift = e.shiftKey; const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' }; if (map[e.key]) { owRun.keys = (owRun.keys || []).filter(k => k !== map[e.key]); owRun.held = owHeldDir(owRun.keys); } }, true);
window.addEventListener('blur', () => { for (const r of [owRun, townRun]) if (r) { r.keys = []; r.held = null; r.shift = false; } });   // v0.99.166 no key stays held while the window is away
