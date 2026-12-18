// ---- v0.99.125 Alexandria Town: an original 8-bit town you walk around, a side game inside the app. Release 1: the town, coins and the Card Shop.
//  - Coins are play money: 100 to start, 25 for your first visit each day, 50 for each game you win, 100 for each puzzle you solve for the first
//    time. The Card Shop sells packs for 100 coins; a bought pack goes into the same pack bank as earned ones (src/99-packs.js) and opens on the
//    pack screen, its cards going to your collection.
//  - Places: the Library (your decks), the Card Shop, the Tavern (puzzles and the practice opponent), and since v0.99.126 the pier (fishing), the
//    Trader's stall (buys fish and spare cards) and the quest board (three quests a day); since v0.99.128 the east gate leads to the Wilds
//    (src/94-wilds.js). Your Home opens in a later release.
//  - Everything is drawn here from pixel maps (no outside art). Arrow keys or WASD walk, Enter or Space uses a door; on touch screens tap where to
//    walk (or use the pad) and tap a door to go in. While the town is open no key reaches the game behind it.
const TOWN_KEY = 'mtgpt.town', TOWN_PACK_PRICE = 100, TOWN_BAIT = 8, TOWN_BAIT_PACK = 5, TOWN_BAIT_PRICE = 15;   // v0.99.136 TOWN_BAIT is what a new player starts with; more is bought at the Card Shop (Supplies)
const TOWN_W = 26, TOWN_H = 18, TS = 16;
function townState() { const v = lsGet(TOWN_KEY, null) || {}; return { coins: Number.isFinite(+v.coins) ? Math.max(0, +v.coins) : 100, days: +v.days || 0, lastDay: v.lastDay || '', x: Number.isFinite(+v.x) ? +v.x : 13, y: Number.isFinite(+v.y) ? +v.y : 8, dir: v.dir || 'down', log: Array.isArray(v.log) ? v.log.slice(0, 40) : [], bait: Number.isFinite(+v.bait) ? +v.bait : TOWN_BAIT, baitDay: v.baitDay || '', basket: v.basket && typeof v.basket === 'object' ? v.basket : {}, fish: v.fish && typeof v.fish === 'object' ? v.fish : {}, quests: v.quests && typeof v.quests === 'object' ? v.quests : null,
  outfits: ['traveler'].concat(Array.isArray(v.outfits) ? v.outfits.filter(id => id !== 'traveler' && TOWN_OUTFITS.some(o => o.id === id)) : []), outfit: TOWN_OUTFITS.some(o => o.id === v.outfit) && (v.outfit === 'traveler' || (Array.isArray(v.outfits) && v.outfits.includes(v.outfit))) ? v.outfit : 'traveler' }; }
function townSave(t) { lsSet(TOWN_KEY, t); }
// Coins for things done anywhere in the app (a won game, a first puzzle solve). Shown in the town's log.
function townEarn(n, why) { const t = townState(); t.coins += n; t.log.unshift({ at: Date.now(), text: `+${n} coins: ${why}` }); townSave(t); try { log(`Alexandria Town: +${n} coins (${why})`); } catch (e) { /* no game log */ } townHud(); return t.coins; }
// ---- the map. Tiles: T tree, . grass, , flowers, = path, ~ water, P pier, F fountain; buildings sit on top as rectangles with one door each.
const TOWN_PLACES = [
  { id: 'library', name: 'The Library', x: 2, y: 2, w: 7, h: 4, door: [5, 5], wall: '#c9b08a', roof: '#6b3b2a', trim: '#e3c27a', icon: 'book' },
  { id: 'tavern', name: 'The Tavern', x: 10, y: 2, w: 6, h: 4, door: [13, 5], wall: '#b98a5a', roof: '#3f5f8a', trim: '#f0d080', icon: 'mug' },
  { id: 'shop', name: 'The Card Shop', x: 18, y: 2, w: 6, h: 4, door: [20, 5], wall: '#e7dcc4', roof: '#a83a3a', trim: '#ffd447', icon: 'card' },
  { id: 'home', name: 'Your Home', x: 2, y: 11, w: 5, h: 3, door: [4, 13], wall: '#d8c2a0', roof: '#4f7a3a', trim: '#e3c27a', icon: 'heart', soon: 'Your Home opens in a later update: your binder, playmats and sleeves.' },
  { id: 'trader', name: "The Trader's stall", x: 10, y: 12, w: 3, h: 2, door: [11, 12], wall: '#a57a4c', roof: '#d9a62e', trim: '#f4e3b0', icon: 'coin', stall: true },
  { id: 'board', name: 'Quest board', x: 16, y: 8, w: 1, h: 1, door: [16, 8], wall: '#7a5228', roof: '#7a5228', trim: '#f4e3b0', board: true },
  { id: 'wilds', name: 'The Wilds', x: TOWN_W - 1, y: 7, w: 1, h: 1, door: [TOWN_W - 1, 7], wall: '#5a3a1a', roof: '#7a5228', trim: '#3f8a35', gate: true },   // v0.99.128 the east gate (src/94-wilds.js)
  { id: 'world', name: 'The Open World', x: 17, y: 0, w: 1, h: 1, door: [17, 0], wall: '#5a5660', roof: '#3a3f5a', trim: '#e3b95c', gate: true, north: true },   // v0.99.136 the north gate (src/95-open-world.js): open once the Wilds are cleared
];
function townMap() {
  const g = Array.from({ length: TOWN_H }, (_, y) => Array.from({ length: TOWN_W }, (_, x) => (x === 0 || y === 0 || x === TOWN_W - 1 || y === TOWN_H - 1) ? 'T' : '.'));
  const set = (x, y, c) => { if (x > 0 && y > 0 && x < TOWN_W - 1 && y < TOWN_H - 1) g[y][x] = c; };
  for (let x = 1; x < TOWN_W - 1; x++) set(x, 7, '=');
  for (const p of TOWN_PLACES) if (p.door[1] < 7) set(p.door[0], 6, '=');
  for (let y = 8; y <= 11; y++) set(11, y, '=');
  for (let y = 8; y <= 14; y++) set(8, y, '=');
  for (let x = 4; x <= 8; x++) set(x, 14, '=');
  for (let x = 16; x <= 24; x++) for (let y = 11; y <= 16; y++) set(x, y, (x + y) % 7 === 0 && y === 11 ? '.' : '~');
  for (let y = 8; y <= 10; y++) set(19, y, '=');
  for (let y = 11; y <= 14; y++) set(19, y, 'P');
  set(13, 9, 'F'); set(14, 9, 'F'); set(13, 10, 'F'); set(14, 10, 'F');
  for (const [x, y] of [[1, 9], [2, 8], [9, 9], [15, 14], [8, 16], [3, 16], [22, 8], [24, 9], [10, 9]]) set(x, y, ',');
  for (const [x, y] of [[1, 15], [2, 16], [6, 16], [12, 16], [14, 15], [24, 1], [1, 1], [9, 1]]) set(x, y, 'T');
  g[7][TOWN_W - 1] = '=';   // the path runs out through the east gate to the Wilds
  for (let y = 1; y < 7; y++) g[y][17] = '='; g[0][17] = '=';   // v0.99.136 and north, between the Tavern and the Card Shop, to the Open World
  return g;
}
const TOWN_GRID = townMap();
function townPlaceAt(x, y) { return TOWN_PLACES.find(p => x >= p.x && x < p.x + p.w && y >= p.y && y < p.y + p.h) || null; }
function townDoorAt(x, y) { return TOWN_PLACES.find(p => p.door[0] === x && p.door[1] === y) || (x === 19 && y === 14 ? { id: 'pier', name: 'The pier' } : null); }
function townSolid(x, y) {
  if (x < 0 || y < 0 || x >= TOWN_W || y >= TOWN_H) return true;
  const t = TOWN_GRID[y][x]; if (t === 'T' || t === '~' || t === 'F') return true;
  if (TOWN_LAMPS.some(([a, b]) => a === x && b === y)) return true;   // v0.99.164 the lamps
  const p = townPlaceAt(x, y); return !!p && !(p.door[0] === x && p.door[1] === y);
}
// ---- pixel art: sprites are rows of palette letters
const TOWN_HERO = {
  down: [['....hhhh....', '...hhhhhh...', '..hhffffhh..', '..hffkffkh..', '...ffffff...', '....fmmf....', '..rrrRRrrr..', '.rrrrRRrrrr.', '.frrrRRrrrf.', '..rrrRRrrr..', '..rrr..rrr..', '..bb....bb..'], ['....hhhh....', '...hhhhhh...', '..hhffffhh..', '..hffkffkh..', '...ffffff...', '....fmmf....', '..rrrRRrrr..', '.rrrrRRrrrr.', '.frrrRRrrrf.', '..rrrRRrrr..', '..rrr..rrr..', '...bb..bb...']],
  up: [['....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '...hhhhhh...', '....ffff....', '..rrrrrrrr..', '.rrrrrrrrrr.', '.frrrrrrrrf.', '..rrrrrrrr..', '..rrr..rrr..', '..bb....bb..'], ['....hhhh....', '...hhhhhh...', '..hhhhhhhh..', '..hhhhhhhh..', '...hhhhhh...', '....ffff....', '..rrrrrrrr..', '.rrrrrrrrrr.', '.frrrrrrrrf.', '..rrrrrrrr..', '..rrr..rrr..', '...bb..bb...']],
  side: [['....hhhh....', '...hhhhhh...', '...hhffffh..', '...hhfkffk..', '....ffffff..', '.....ffmf...', '...rrRRrr...', '..rrrRRrrr..', '..rfrRRrrr..', '...rrRRrr...', '...rr..rr...', '...bb..bb...'], ['....hhhh....', '...hhhhhh...', '...hhffffh..', '...hhfkffk..', '....ffffff..', '.....ffmf...', '...rrRRrr...', '..rrrRRrrr..', '..rfrRRrrr..', '...rrRRrr...', '....rrrr....', '....bbbb....']],
};
const TOWN_HERO_PAL = { h: '#5a3a24', f: '#f1c9a0', k: '#1a1424', m: '#b5615a', r: '#3d5ea8', R: '#e3b95c', b: '#4a2f1b' };
// v0.99.129 outfits, sold at the Card Shop and worn in town, on the Wilds trail and in its battles. Each recolours the hero's hair or hood (h), clothes
// (r), trim (R) and boots (b), never the skin. The planeswalker ones are our own pixel takes on their colours, credited "Inspired by".
const TOWN_OUTFITS = [
  { id: 'traveler', name: "Traveller's tunic", by: '', price: 0, pal: {} },
  { id: 'mind', name: "Mind mage's cloak", by: 'Jace Beleren', price: 150, pal: { h: '#2a4a8a', r: '#1f3f7a', R: '#c8d4e8', b: '#2a2a3a' } },
  { id: 'pyro', name: "Pyromancer's coat", by: 'Chandra Nalaar', price: 150, pal: { h: '#e0562a', r: '#a82a1e', R: '#ffb43a', b: '#3a2418' } },
  { id: 'necro', name: "Necromancer's gown", by: 'Liliana Vess', price: 150, pal: { h: '#1a1424', r: '#3a2a4a', R: '#8a7aaa', b: '#141018' } },
  { id: 'beast', name: "Beast caller's furs", by: 'Garruk Wildspeaker', price: 150, pal: { h: '#2a1a10', r: '#4a5a2a', R: '#8a6a3a', b: '#3a2a1a' } },
  { id: 'animist', name: "Animist's leaf cloak", by: 'Nissa Revane', price: 150, pal: { h: '#3a8a4a', r: '#2f6b3a', R: '#a8d46a', b: '#4a3a2a' } },
  { id: 'mane', name: 'Golden mane mantle', by: 'Ajani Goldmane', price: 150, pal: { h: '#f0d8a0', r: '#e8dcb8', R: '#c8963a', b: '#6a4a2a' } },
  { id: 'sun', name: "Sun knight's armour", by: 'Gideon Jura', price: 250, pal: { h: '#3a2a1a', r: '#c8c8d4', R: '#ffd447', b: '#6a6a7a' } },
  { id: 'time', name: "Timeweaver's robe", by: 'Teferi', price: 250, pal: { h: '#e8e0c8', r: '#f4ecd8', R: '#4a88d0', b: '#8a6a3a' } },
  { id: 'vamp', name: "Vampire lord's coat", by: 'Sorin Markov', price: 250, pal: { h: '#e8e8f0', r: '#5a1a2a', R: '#c8c8d4', b: '#1a1418' } },
];
function townHeroPal(id) { const o = TOWN_OUTFITS.find(x => x.id === (id || townState().outfit)) || TOWN_OUTFITS[0]; return Object.assign({}, TOWN_HERO_PAL, o.pal); }
const TOWN_KEEPER = ['.....wwwww......', '....wwwwwww.....', '...wwffffffw....', '...wffkffkffw...', '...wffffffffw...', '....ffmmmmff....', '.....ffffff.....', '...aaaaaaaaaa...', '..aaaaYYaaaaaa..', '..aaaaYYaaaaaa..', '..ffaaaaaaaaff..', '..ffaaaaaaaaff..', '...aaaaaaaaaa...'];
const TOWN_KEEPER_PAL = { w: '#d8d8e0', f: '#e8b88a', k: '#1a1424', m: '#9a4f4a', a: '#2f7a5a', Y: '#ffd447' };
const TOWN_ICONS = {
  book: ['.bbbbbb.', 'bwwwwwwb', 'bwbbbbwb', 'bwwwwwwb', 'bwbbbbwb', 'bwwwwwwb', '.bbbbbb.'],
  mug: ['.wwwww..', '.yyyyyw.', '.yyyyy.w', '.yyyyy.w', '.yyyyyw.', '.yyyyy..', '..yyy...'],
  card: ['.kkkkk..', 'kyyyyyk.', 'kyrrryk.', 'kyrrryk.', 'kyyyyyk.', 'kyyyyyk.', '.kkkkk..'],
  heart: ['.rr.rr..', 'rrrrrrr.', 'rrrrrrr.', '.rrrrr..', '..rrr...', '...r....', '........'],
  coin: ['..yyy...', '.yyyyy..', 'yyykyyy.', 'yykkkyy.', 'yyykyyy.', '.yyyyy..', '..yyy...'],
};
const TOWN_ICON_PAL = { b: '#3a2a1a', w: '#fff4d6', y: '#ffd447', r: '#d23a3a', k: '#5a3a10' };
function townSprite(ctx, rows, pal, x, y, s, flip) {
  rows.forEach((row, j) => { for (let i = 0; i < row.length; i++) { const c = pal[row.charAt(i)]; if (!c) continue; ctx.fillStyle = c; ctx.fillRect(x + (flip ? row.length - 1 - i : i) * s, y + j * s, s, s); } });
}
let townRand = 1;
const townR = () => { townRand = (townRand * 16807) % 2147483647; return townRand / 2147483647; };
function townTile(ctx, t, x, y) {
  const px = x * TS, py = y * TS;
  const grass = () => { ctx.fillStyle = '#5fa548'; ctx.fillRect(px, py, TS, TS); for (let k = 0; k < 6; k++) { ctx.fillStyle = townR() < 0.5 ? '#4f9a3c' : '#77bb5a'; ctx.fillRect(px + Math.floor(townR() * 15), py + Math.floor(townR() * 15), 1, 2); } };
  if (t === '.' || t === ',') { grass(); if (t === ',') for (let k = 0; k < 4; k++) { ctx.fillStyle = ['#ffd447', '#ff7fa8', '#ffffff', '#b58cff'][k]; ctx.fillRect(px + 2 + Math.floor(townR() * 11), py + 2 + Math.floor(townR() * 11), 2, 2); } }
  else if (t === '=') { ctx.fillStyle = '#d9b779'; ctx.fillRect(px, py, TS, TS); for (let k = 0; k < 4; k++) { ctx.fillStyle = '#c4a062'; ctx.fillRect(px + Math.floor(townR() * 14), py + Math.floor(townR() * 14), 2, 1); } }
  else if (t === 'T') { grass(); ctx.fillStyle = '#6b4423'; ctx.fillRect(px + 6, py + 10, 4, 6); ctx.fillStyle = '#2f6b2a'; ctx.fillRect(px + 2, py + 2, 12, 9); ctx.fillRect(px + 4, py, 8, 12); ctx.fillStyle = '#3f8a35'; ctx.fillRect(px + 4, py + 2, 5, 4); }
  else if (t === '~') { ctx.fillStyle = '#2f6fb5'; ctx.fillRect(px, py, TS, TS); }
  else if (t === 'P') { ctx.fillStyle = '#2f6fb5'; ctx.fillRect(px, py, TS, TS); ctx.fillStyle = '#a0703c'; ctx.fillRect(px + 1, py, 14, TS); ctx.fillStyle = '#7a5228'; for (let k = 0; k < 4; k++) ctx.fillRect(px + 1, py + k * 4 + 3, 14, 1); }
  else if (t === 'F') { ctx.fillStyle = '#d9b779'; ctx.fillRect(px, py, TS, TS); }
}
function townDrawBuilding(ctx, p) {
  const x = p.x * TS, y = p.y * TS, w = p.w * TS, h = p.h * TS;
  if (p.gate && p.north) {   // v0.99.136 the north gate: stone posts and an arch; barred until the Wilds are cleared
    ctx.fillStyle = p.wall; ctx.fillRect(x, y, 3, 16); ctx.fillRect(x + 13, y, 3, 16); ctx.fillStyle = p.roof; ctx.fillRect(x - 1, y, 18, 3); ctx.fillStyle = p.trim; ctx.fillRect(x + 7, y + 1, 2, 2);
    let open = false; try { open = owUnlocked(); } catch (e) { open = false; }
    if (!open) { ctx.fillStyle = '#3a2a1a'; for (let k = 0; k < 4; k++) ctx.fillRect(x + 4 + k * 2.5, y + 3, 1, 13); ctx.fillRect(x + 3, y + 8, 10, 1); }
    return;
  }
  if (p.gate) {   // a wooden gate over the path, with a green pennant
    ctx.fillStyle = p.wall; ctx.fillRect(x + 1, y - 9, 3, 25); ctx.fillRect(x + 12, y - 9, 3, 25); ctx.fillStyle = p.roof; ctx.fillRect(x - 1, y - 11, 18, 4); ctx.fillStyle = '#00000040'; ctx.fillRect(x - 1, y - 8, 18, 1);
    ctx.fillStyle = p.trim; ctx.fillRect(x + 6, y - 7, 5, 3); ctx.fillRect(x + 6, y - 4, 3, 2); return;
  }
  if (p.board) {   // a notice board on two posts, with papers pinned to it
    ctx.fillStyle = '#5a3a1a'; ctx.fillRect(x + 3, y + 6, 2, 10); ctx.fillRect(x + 11, y + 6, 2, 10); ctx.fillStyle = '#8a5a2a'; ctx.fillRect(x + 1, y + 1, 14, 9); ctx.fillStyle = '#f4e3b0'; ctx.fillRect(x + 3, y + 3, 4, 5); ctx.fillRect(x + 9, y + 2, 4, 4); ctx.fillStyle = '#ffd447'; ctx.fillRect(x + 10, y + 7, 3, 2); return;
  }
  if (p.stall) {
    ctx.fillStyle = p.wall; ctx.fillRect(x + 2, y + 10, w - 4, h - 10);
    for (let i = 0; i < w; i += 8) { ctx.fillStyle = (i / 8) % 2 ? p.roof : p.trim; ctx.fillRect(x + i, y + 2, 8, 9); }
    ctx.fillStyle = '#5a3a1a'; ctx.fillRect(x + 2, y + 10, 2, h - 10); ctx.fillRect(x + w - 4, y + 10, 2, h - 10);
  } else {
    ctx.fillStyle = '#00000040'; ctx.fillRect(x + 3, y + h - 2, w, 3);
    ctx.fillStyle = p.wall; ctx.fillRect(x, y + Math.round(h * 0.4), w, h - Math.round(h * 0.4));
    ctx.fillStyle = p.roof; for (let k = 0; k < Math.round(h * 0.45); k++) ctx.fillRect(x - 2 + Math.max(0, 6 - k), y + k, w + 4 - 2 * Math.max(0, 6 - k), 1);
    ctx.fillStyle = '#00000030'; for (let k = 2; k < Math.round(h * 0.45); k += 3) ctx.fillRect(x, y + k, w, 1);
    ctx.fillStyle = p.trim; ctx.fillRect(x, y + Math.round(h * 0.4), w, 2);
    for (let wx = x + 6; wx < x + w - 10; wx += 22) { if (Math.abs(wx + 4 - (p.door[0] * TS + 8)) < 14) continue; ctx.fillStyle = '#3a2a1a'; ctx.fillRect(wx, y + h - 26, 10, 10); ctx.fillStyle = '#9fd3ff'; ctx.fillRect(wx + 1, y + h - 25, 8, 8); ctx.fillStyle = '#ffffff90'; ctx.fillRect(wx + 2, y + h - 24, 3, 3); }
  }
  const dx = p.door[0] * TS, dy = p.door[1] * TS;
  if (!p.stall) { ctx.fillStyle = '#4a2c14'; ctx.fillRect(dx + 3, dy + 2, 10, 14); ctx.fillStyle = '#6b4423'; ctx.fillRect(dx + 4, dy + 3, 8, 13); ctx.fillStyle = '#ffd447'; ctx.fillRect(dx + 10, dy + 9, 1, 2); }
  const ic = TOWN_ICONS[p.icon]; if (ic) { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(dx - 1, dy - 13, 18, 11); ctx.fillStyle = '#f4e3b0'; ctx.fillRect(dx, dy - 12, 16, 9); townSprite(ctx, ic, TOWN_ICON_PAL, dx + 4, dy - 12, 1); }
}
// v0.99.164 Alexandria in the Open World's look (the owner: the town is rebuilt with the new code, its shadows, light and nights). The town keeps its
// own map, places and doors; it is drawn with the Open World's tiles (src/95-open-world-map.js) as a small land of its own: its houses built of
// roof and wall tiles in each place's colours, lamps along the roads, the pier as planks, the fountain on a paved square. The time of day is the
// Open World's clock (src/95-open-world-night.js): it moves only out there, so the town shows the hour you came back at.
const TOWN_LAMPS = [[9, 6], [16, 6], [15, 10], [20, 8], [7, 13]];
const townIsHouse = p => !p.stall && !p.board && !p.gate;
let TOWN_OW = null;
function townOwGrid() {
  if (TOWN_OW) return TOWN_OW;
  const g = TOWN_GRID.map(row => row.map(c => ({ ',': '*', P: 'B', F: '_' })[c] || c));
  for (const p of TOWN_PLACES) if (townIsHouse(p)) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) g[y][x] = p.door[0] === x && p.door[1] === y ? 'd' : 'R';
  for (const [x, y] of TOWN_LAMPS) g[y][x] = 'l';
  const style = (x, y) => { const p = townPlaceAt(x, y); return p && townIsHouse(p) ? { wall: p.wall, roof: p.roof, roof2: townShade(p.roof, 0.24), trim: townShade(p.wall, -0.4), door: '#6a4a2a' } : null; };
  return (TOWN_OW = { g, w: TOWN_W, h: TOWN_H, dg: null, inside: null, regAt: () => 'J', style, W: { signs: {}, npcs: {}, caches: {}, legends: {} } });
}
// the town's clock: the Open World's
const townClock = () => { try { return owState(); } catch (e) { return { clock: 60, ways: [], revived: [], bosses: [], legends: [], caches: [] }; } };
// the town drawn into ctx. bare: the ground alone (no houses, trees, lamps or anything standing), for the shadows
function townPaint(ctx, st, ts, bare) {
  const G = townOwGrid(), g = bare ? G.g.map(row => row.map(c => OW_CASTERS.includes(c) ? '.' : c)) : G.g, B = Object.assign({}, G, { g });
  for (let y = 0; y < TOWN_H; y++) for (let x = 0; x < TOWN_W; x++) owDrawTile(ctx, B, st, x, y, x * TS, y * TS, ts);
  if (bare) return;
  townFountain(ctx, ts);
  for (const p of TOWN_PLACES) if (townIsHouse(p)) { const ic = TOWN_ICONS[p.icon], dx = p.door[0] * TS, dy = p.door[1] * TS; if (ic) { ctx.fillStyle = '#3a2a1a'; ctx.fillRect(dx - 1, dy - 13, 18, 11); ctx.fillStyle = '#f4e3b0'; ctx.fillRect(dx, dy - 12, 16, 9); townSprite(ctx, ic, TOWN_ICON_PAL, dx + 4, dy - 12, 1); } }
    else townDrawBuilding(ctx, p);
  ctx.fillStyle = '#5a3a1a'; ctx.fillRect(19 * TS + 7, 10 * TS - 2, 2, 5); ctx.fillStyle = '#7a5228'; ctx.fillRect(19 * TS + 2, 10 * TS - 7, 12, 7); ctx.fillStyle = '#f4e3b0'; ctx.fillRect(19 * TS + 3, 10 * TS - 6, 10, 5);   // the pier's sign
}
// the fountain on the square: a stone basin, a column, and water that rises and falls
function townFountain(ctx, ts) {
  const x = 13 * TS, y = 9 * TS, r = (c, a, b, w, hh) => { ctx.fillStyle = c; ctx.fillRect(x + a, y + b, w, hh); }, f = owStill() ? 0 : Math.floor(ts / 300) % 2;
  r('#6a6a78', 2, 4, 28, 26); r('#9a9aa8', 2, 4, 28, 3); r('#b8b8c4', 3, 4, 26, 1); r('#5a5a68', 2, 28, 28, 2);
  r('#3f7fc5', 5, 8, 22, 18); r('#5a9ae0', 7, 10, 7, 1); r('#5a9ae0', 17, 20, 7, 1); r('#2f6fb5', 5, 24, 22, 2);
  r('#8a8a96', 14, 6, 4, 18); r('#b8b8c4', 14, 6, 1, 18); r('#a8a8b4', 12, 4, 8, 3);
  r(f ? '#9fd3ff' : '#cfe9ff', 15, 0 - f, 2, 4); r('#cfe9ff', 12 - f, 4, 1, 2); r('#cfe9ff', 19 + f, 4, 1, 2);
}
// the still picture of the town (what is drawn every frame on top of it: the water, the smoke, the fountain's spray and you)
let townBg = null;
function townBackground(st) {
  st = st || townClock(); const night = owIsNight(st); let open = false; try { open = owUnlocked(); } catch (e) { open = false; }
  if (townBg && townBg._open === open && townBg._night === night) return townBg;
  const c = document.createElement('canvas'); c.width = TOWN_W * TS; c.height = TOWN_H * TS; townPaint(c.getContext('2d'), st, 0, false);
  c._open = open; c._night = night; return (townBg = c);
}
// the town's shadows: everything standing casts its own shape; houses and trees as solid blocks (src/95-open-world-light.js)
function townShadows(ctx, st) {
  const G = townOwGrid(), W = TOWN_W * TS, H = TOWN_H * TS, bg = townBackground(st);
  owSceneShadows(ctx, 'town|' + bg._open + '|' + bg._night, st.clock, () => {
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, later = mk(), bare = mk();
    townPaint(later.getContext('2d'), st, 1337, false); townPaint(bare.getContext('2d'), st, 0, true);
    const vol = new Uint8Array(W * H), allow = new Uint8Array(W * H), mark = (x, y, v) => { if (x < 0 || y < 0 || x >= TOWN_W || y >= TOWN_H) return; for (let b = 0; b < TS; b++) { const i = (y * TS + b) * W + x * TS; allow.fill(1, i, i + TS); if (v) vol.fill(v, i, i + TS); } };
    for (let y = 0; y < TOWN_H; y++) for (let x = 0; x < TOWN_W; x++) { const t = G.g[y][x]; if (OW_CASTERS.includes(t)) { mark(x, y, OW_VOLUME[t] || 0); mark(x, y - 1, 0); } }
    for (const p of TOWN_PLACES) if (!townIsHouse(p)) for (let y = p.y - 1; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) mark(x, y, 0);
    for (const [x, y] of [[13, 9], [14, 9], [13, 10], [14, 10], [19, 9], [19, 10]]) mark(x, y, 0);
    return { real: bg, later, bare: [bare], vol, allow };
  });
}
// ---- the screen
let townRun = null;
function openTown() {
  if (document.getElementById('townRoot')) return;
  try { toggleUtilityMenu(false); } catch (e) { /* no menus */ }
  const t = townState(), today = townToday();
  if (t.lastDay !== today) { t.lastDay = today; t.days++; t.coins += 25; t.log.unshift({ at: Date.now(), text: `+25 coins: your visit on day ${t.days}` }); }
  if (townSolid(t.x, t.y)) { t.x = 13; t.y = 7; }
  townSave(t);
  const cv = h('canvas', { class: 'town-cv', width: TOWN_W * TS * owSS(), height: TOWN_H * TS * owSS(), 'aria-label': 'The town of Alexandria: use the arrow keys to walk' });
  const labels = h('div', { class: 'town-labels' }, ...TOWN_PLACES.map(p => h('button', { class: 'town-lab' + (p.soon ? ' soon' : ''), 'data-place': p.id, style: `left:${((p.x + p.w / 2) / TOWN_W) * 100}%;top:${((p.north ? p.y + 1.05 : p.y - 0.15) / TOWN_H) * 100}%`, text: p.name, onclick: () => townWalkTo(p.door[0], p.door[1], true) })),
    h('button', { class: 'town-lab', 'data-place': 'pier', style: `left:${(19.5 / TOWN_W) * 100}%;top:${(15 / TOWN_H) * 100}%`, text: 'The pier', onclick: () => townWalkTo(19, 14, true) }));
  const stage = h('div', { class: 'town-stage' }, cv, labels);
  const pad = h('div', { class: 'town-pad', 'aria-label': 'Walk' }, ...[['up', '▲'], ['left', '◀'], ['right', '▶'], ['down', '▼']].map(([d, s]) => { const b = h('button', { class: 'town-pb ' + d, 'aria-label': 'Walk ' + d, text: s }); townHold(b, d); return b; }),
    h('button', { class: 'town-pb act', 'aria-label': 'Go in', text: 'A', onclick: () => townUse() }));
  const root = h('div', { id: 'townRoot', class: 'town', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Alexandria Town' },
    h('div', { class: 'town-hud' }, h('b', { class: 'town-title', text: 'Alexandria Town' }), h('span', { class: 'town-coins', id: 'townCoins' }), h('span', { class: 'town-day', id: 'townDay' }),
      dkTab(), h('button', { class: 'town-btn', text: 'Places', onclick: townPlaces }), h('button', { class: 'town-btn', text: 'Leave town', onclick: closeTown })),
    h('div', { class: 'town-view' }, stage), pad, h('div', { class: 'town-say', id: 'townSay', 'aria-live': 'polite' }));
  document.body.append(root); document.body.classList.add('town-on');
  setTimeout(() => owTitleCard(document.getElementById('townRoot'), 'Alexandria', 'The town at the start of every road'), 250);   // v0.99.166 its title card
  townRun = { x: t.x, y: t.y, fx: t.x, fy: t.y, dir: t.dir, step: 0, moving: null, path: [], held: null, raf: 0, last: 0, cv, view: root.querySelector('.town-view'), stage, follow: false, pal: townHeroPal(), G: townOwGrid(), vw: TOWN_W, vh: TOWN_H };
  townLayout(); requestAnimationFrame(townLayout); window.addEventListener('resize', townSettle); document.addEventListener('visibilitychange', townSettle);
  if (window.ResizeObserver) { townRun.ro = new ResizeObserver(() => townLayout()); townRun.ro.observe(townRun.view, { box: 'border-box' }); }
  cv.addEventListener('click', e => { const r = cv.getBoundingClientRect(); const tx = Math.floor((e.clientX - r.left) / r.width * TOWN_W), ty = Math.floor((e.clientY - r.top) / r.height * TOWN_H); const door = townDoorAt(tx, ty) || (townPlaceAt(tx, ty) ? (() => { const p = townPlaceAt(tx, ty); return { door: p.door }; })() : null); if (door && door.door) townWalkTo(door.door[0], door.door[1], true); else if (townDoorAt(tx, ty)) townWalkTo(tx, ty, true); else townWalkTo(tx, ty, false); });
  townHud(); townSay(`Welcome to Alexandria. You have ${t.coins} coins. Walk to a door to go in.`);
  const loop = ts => { if (!townRun) return; townStep(ts); townDraw(ts); if (townRun) townRun.raf = requestAnimationFrame(loop); };   // v0.99.166 a step can leave town
  townRun.raf = requestAnimationFrame(loop);
}
function closeTown() {
  if (townRun) { cancelAnimationFrame(townRun.raf); if (townRun.ro) townRun.ro.disconnect(); const t = townState(); t.x = townRun.x; t.y = townRun.y; t.dir = townRun.dir; townSave(t); }
  townRun = null; window.removeEventListener('resize', townSettle); document.removeEventListener('visibilitychange', townSettle); clearTimeout(townSettle.t); const r = document.getElementById('townRoot'); if (r) r.remove(); document.body.classList.remove('town-on');
}
// An upright phone: the town fills the screen's height and the view follows you, as phone games do; elsewhere the whole town fits.
// The upright layout (html.portrait-ui) always follows: iOS can report a size mid-change (coming back to the app, rotating) that looks
// wider than tall, and the town then stayed small with an empty screen under it.
// Phone fix after v0.99.131: the town is sized here from the room its view really has, not from 100vh in the stylesheet: an iPhone home-screen app
// with the solid status bar reports 100vh wrongly, and the sideways town came out squashed or missing. A following view starts the
// town at its left edge (a centred town that is wider than the screen cannot be scrolled to its left part, so you walked off screen).
function townLayout() {
  const r = townRun; if (!r) return; const v = r.view, st = r.stage, vw = v.clientWidth, vh = v.clientHeight;
  const bd = (parseFloat(getComputedStyle(st).borderLeftWidth) || 0) * 2;
  const room = () => { const cs = getComputedStyle(v); return [vw - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), vh - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)]; };
  const upright = (vw < vh || document.documentElement.classList.contains('portrait-ui')) && vw < 760 && vh > 60;
  v.classList.toggle('follow', upright); let [cw, ch] = room();
  const tall = Math.max(0, ch - bd) * TOWN_W / TOWN_H + bd;   // the town's width when it fills the view's height
  r.follow = upright && tall > cw + 1;
  if (upright && !r.follow) { v.classList.remove('follow'); [cw, ch] = room(); }
  const width = Math.max(bd, Math.floor(r.follow ? tall : Math.min(cw, tall, 1180)));
  st.style.width = width + 'px'; st.style.height = Math.floor((width - bd) * TOWN_H / TOWN_W + bd) + 'px';
  if (!r.follow) v.scrollLeft = 0;
}
// a resize or a return to the app: lay out now, and again once iOS has settled on the new size
function townSettle() { townLayout(); clearTimeout(townSettle.t); townSettle.t = setTimeout(townLayout, 350); }
function townHud() { const t = townState(), c = document.getElementById('townCoins'), d = document.getElementById('townDay'); if (c) c.textContent = `● ${t.coins} coins`; if (d) d.textContent = `Day ${t.days}`; }
function townSay(text) { const s = document.getElementById('townSay'); if (s) { s.textContent = text; s.classList.add('on'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('on'), 4200); } }
// ---- moving: one tile at a time, 150 ms each; a held key or pad button keeps walking
const TOWN_DIRS = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
function townTry(dir) {
  const r = townRun; if (!r || r.moving || document.querySelector('#townRoot .town-dlg')) return false;
  const plan = owPlanStep(townSolid, r.x, r.y, dir);   // v0.99.166 8 directions (src/95-open-world-hero.js)
  r.face = OW_FACE[dir]; r.dir = owDir4(dir); if (!plan.to) return false;
  const [nx, ny] = plan.to; if (!plan.diag) { r.face = OW_FACE[plan.dir]; r.dir = plan.dir; }
  r.moving = { from: [r.x, r.y], to: [nx, ny], t0: performance.now(), ms: plan.diag ? 212 : 150 }; r.stepN = (r.stepN || 0) + 1; r.x = nx; r.y = ny; return true;
}
function townStep(ts) {
  const r = townRun; if (!r) return;
  if (r.moving) { const k = Math.min(1, (ts - r.moving.t0) / (r.moving.ms || 150)); r.fx = r.moving.from[0] + (r.moving.to[0] - r.moving.from[0]) * k; r.fy = r.moving.from[1] + (r.moving.to[1] - r.moving.from[1]) * k; r.step = k < 0.5 ? 1 : 0;
    if (k >= 1) { r.moving = null; r.fx = r.x; r.fy = r.y; const door = townDoorAt(r.x, r.y); if (door && !r.path.length) { townEnter(door); return; } } }
  if (!r.moving) { if (r.path.length) { const [nx, ny] = r.path.shift(); const dir = owDirOf(Math.sign(nx - r.x), Math.sign(ny - r.y)); if (!dir || !townTry(dir)) r.path = []; } else if (r.held) townTry(r.held); }
}
function townDraw(ts) {
  const r = townRun; if (!r) return; const ctx = r.cv.getContext('2d'), st = townClock(), G = r.G; ctx.imageSmoothingEnabled = false;
  r.cv.ss = r.cv.width / (TOWN_W * TS); ctx.setTransform(r.cv.ss, 0, 0, r.cv.ss, 0, 0);   // v0.99.166 drawn in map pixels at the canvas's density
  ctx.drawImage(townBackground(st), 0, 0);
  // what moves: the water and the chimneys' smoke (v0.99.164 drawn with the Open World's tiles), the fountain's spray
  for (let y = 0; y < TOWN_H; y++) for (let x = 0; x < TOWN_W; x++) { const t = G.g[y][x]; if (t === '~' || (t === 'R' && G.g[y - 1] && !'Rd'.includes(G.g[y - 1][x]))) owDrawTile(ctx, G, st, x, y, x * TS, y * TS, ts); }
  townFountain(ctx, ts);
  townShadows(ctx, st);
  const frames = TOWN_HERO[r.dir === 'left' || r.dir === 'right' ? 'side' : r.dir], fr = frames[r.moving ? r.step : 0], hx = Math.round(r.fx * TS), hy = Math.round(r.fy * TS), pal = r.pal || TOWN_HERO_PAL;
  owDrawHero2(ctx, r, st, hx, hy, ts, pal, false);   // v0.99.166 the new sprite, its animations and the lantern (src/95-open-world-hero.js)
  owDrawDark(ctx, r, st, 0, 0, ts);   // with the lighting off, the night as the Open World draws it
  const o = owHdCanvas(r); if (o) owLightLayer(o, r.cv, { key: 'town', ox: 0, oy: 0, out: true, clock: st.clock, ts, water: (x, y) => (G.g[y] || [])[x] === '~', tree: (x, y) => (G.g[y] || [])[x] === 'T',
    lights: () => owLights(r, st, 0, 0), lantern: owLampCut(r, [hx + 8, hy + 8]) }, ts);
  if (r.follow) { const sw = r.stage.offsetWidth; r.view.scrollLeft = Math.max(0, Math.min(sw - r.view.clientWidth, (r.fx + 0.5) / TOWN_W * sw - r.view.clientWidth / 2)); }
}
function townHold(btn, dir) {
  const start = e => { e.preventDefault(); if (!townRun) return; townRun.path = []; townRun.held = dir; townTry(dir); };
  const stop = () => { if (townRun && townRun.held === dir) townRun.held = null; };
  btn.addEventListener('pointerdown', start); btn.addEventListener('pointerup', stop); btn.addEventListener('pointercancel', stop); btn.addEventListener('pointerleave', stop);
}
// Walk to a tile along the shortest path (breadth-first over walkable tiles); a door at the end is used on arrival.
function townWalkTo(tx, ty, door) {
  const r = townRun; if (!r) return; const key = (x, y) => y * TOWN_W + x, prev = new Map([[key(r.x, r.y), null]]), q = [[r.x, r.y]];
  while (q.length) { const [x, y] = q.shift(); if (x === tx && y === ty) break; for (const [nx, ny] of owPathNext(townSolid, x, y)) { const k = key(nx, ny); if (prev.has(k) || townSolid(nx, ny)) continue; prev.set(k, [x, y]); q.push([nx, ny]); } }
  if (!prev.has(key(tx, ty))) { townSay('You can’t walk there.'); return; }
  const path = []; let cur = [tx, ty]; while (cur && !(cur[0] === r.x && cur[1] === r.y)) { path.unshift(cur); cur = prev.get(key(cur[0], cur[1])); }
  r.path = path; r.held = null;
  if (!path.length && door) { const d = townDoorAt(r.x, r.y); if (d) townEnter(d); }
}
function townUse() { const r = townRun; if (!r) return; const d = townDoorAt(r.x, r.y); if (d) { townEnter(d); return; } const [ax, ay] = TOWN_DIRS[r.dir], f = townDoorAt(r.x + ax, r.y + ay); if (f) townWalkTo(r.x + ax, r.y + ay, true); else townSay('Walk up to a door and press A (or Enter) to go in.'); }
// ---- inside the places
// extra (v0.99.129): more content under the text, such as a list to choose from; the box then scrolls when it is taller than the screen
function townDialog(title, art, lines, buttons, extra) {
  const root = document.getElementById('townRoot'); if (!root) return null;
  const old = root.querySelector('.town-dlg'); if (old) old.remove();
  const close = () => dlg.remove();
  const dlg = h('div', { class: 'town-dlg' + (extra ? ' town-dlg-big' : ''), role: 'dialog', 'aria-label': title }, h('div', { class: 'town-box' },
    h('div', { class: 'town-box-head' }, art || null, h('div', null, h('b', { text: title }), ...lines.map(l => h('p', { text: l })))), extra || null,
    h('div', { class: 'town-box-btns' }, ...buttons.map(b => h('button', { class: 'town-btn' + (b.primary ? ' primary' : ''), text: b.text, disabled: !!b.disabled, title: b.title || '', onclick: () => { if (b.close !== false) close(); b.fn && b.fn(); } })), h('button', { class: 'town-btn', text: 'Leave', onclick: close }))));
  root.append(dlg); setTimeout(() => { const f = dlg.querySelector('.town-btn.primary:not([disabled])') || dlg.querySelector('.town-btn:not([disabled])'); if (f) f.focus(); }, 30);   // v0.99.138 never a greyed-out button
  return dlg;
}
function townKeeperArt() { const c = document.createElement('canvas'); c.width = 64; c.height = 52; c.className = 'town-keeper'; const ctx = c.getContext('2d'); townSprite(ctx, TOWN_KEEPER, TOWN_KEEPER_PAL, 0, 0, 4); return c; }
function townEnter(place) {
  if (!place) return;
  if (place.soon) { townSay(place.soon); townDialog(place.name, null, [place.soon], []); return; }
  if (place.id === 'library') { townDialog('The Library', null, ['Your decks are kept here. Go in to pick a deck and goldfish it.'], [{ text: 'Go in', primary: true, fn: () => { closeTown(); try { openHall(); } catch (e) { /* no Library screen */ } } }]); return; }
  if (place.id === 'tavern') { townDialog('The Tavern', null, ['Players gather here for puzzles and practice games. A puzzle you solve for the first time pays 100 coins; a game you win pays 50.'], [{ text: 'Puzzles', primary: true, fn: () => { closeTown(); try { openPuzzles(); } catch (e) { /* no puzzles */ } } }]); return; }
  if (place.id === 'shop') { townShop(); return; }
  if (place.id === 'pier') { townFish(); return; }
  if (place.id === 'trader') { townTrader(); return; }
  if (place.id === 'board') { townBoard(); return; }
  if (place.id === 'wilds') { townWildsGate(); return; }
  if (place.id === 'world') { townWorldGate(); return; }   // v0.99.136 src/95-open-world.js
}
function townShop() {
  const t = townState(), bank = (() => { try { return packsToOpen(); } catch (e) { return 0; } })();
  const can = t.coins >= TOWN_PACK_PRICE;
  townDialog('The Card Shop', townKeeperArt(), [`"Welcome in! Packs are ${TOWN_PACK_PRICE} coins each. Every one is 15 cards from a real set. I also have cards for the Wilds, and outfits."`, `You have ${t.coins} coins${bank ? ` and ${bank} pack${bank === 1 ? '' : 's'} to open` : ''}.`],
    [{ text: `Buy a pack (${TOWN_PACK_PRICE})`, primary: true, disabled: !can, title: can ? '' : `You need ${TOWN_PACK_PRICE - t.coins} more coins`, close: false, fn: townBuyPack },
      { text: bank ? `Open my packs (${bank})` : 'Open my packs', disabled: !bank, fn: () => { closeTown(); try { openPackScreen(); } catch (e) { /* no pack screen */ } } },
      { text: 'Wilds cards', close: false, fn: () => wildsShopDlg() }, { text: 'Outfits', close: false, fn: townOutfits }, { text: 'Supplies', close: false, fn: townSupplies }]);
}
// v0.99.136 Supplies: things to use, bought with coins (bait for the pier)
function townSupplies() {
  const t = townState(), can = t.coins >= TOWN_BAIT_PRICE, canR = t.coins >= OW_REPEL_PRICE, bag = (() => { try { return owState().bag; } catch (e) { return { repel: 0, potion: 0, elixir: 0 }; } })(), reps = bag.repel;
  const canP = t.coins >= OW_POTION_PRICE, canE = t.coins >= OW_ELIXIR_PRICE, world = owUnlocked();   // v0.99.138 Potions and Elixirs for the Open World
  townDialog('Supplies', townKeeperArt(), [`"Bait for the pier: ${TOWN_BAIT_PACK} for ${TOWN_BAIT_PRICE} coins. Each cast uses one. And Repels for the Open World: ${OW_REPEL_PACK} for ${OW_REPEL_PRICE} coins. One keeps wild creatures away for ${OW_REPEL_STEPS} steps.${world ? ` A Potion, ${OW_POTION_PRICE} coins, gives back ${OW_POTION_LIFE} life; an Elixir, ${OW_ELIXIR_PRICE}, brings back every use of one card.` : ''}"`, `You have ${t.bait} bait, ${reps} Repel${reps === 1 ? '' : 's'}${world ? `, ${bag.potion} Potion${bag.potion === 1 ? '' : 's'}, ${bag.elixir} Elixir${bag.elixir === 1 ? '' : 's'}` : ''} and ${t.coins} coins.`],
    [{ text: `Buy ${TOWN_BAIT_PACK} bait (${TOWN_BAIT_PRICE})`, primary: true, disabled: !can, title: can ? '' : `You need ${TOWN_BAIT_PRICE - t.coins} more coins`, close: false, fn: () => { const u = townState(); if (u.coins < TOWN_BAIT_PRICE) return; u.coins -= TOWN_BAIT_PRICE; u.bait += TOWN_BAIT_PACK; u.log.unshift({ at: Date.now(), text: `Bought ${TOWN_BAIT_PACK} bait (-${TOWN_BAIT_PRICE} coins)` }); townSave(u); townHud(); townSay(`${TOWN_BAIT_PACK} bait: you have ${u.bait} now.`); townSupplies(); } },
      { text: `Buy ${OW_REPEL_PACK} Repels (${OW_REPEL_PRICE})`, disabled: !canR, title: canR ? '' : `You need ${OW_REPEL_PRICE - t.coins} more coins`, close: false, fn: () => { if (owBuyRepel()) { townHud(); townSay(`${OW_REPEL_PACK} Repels: use them from Items in the Open World.`); townSupplies(); } } },
      ...(world ? [{ text: `Buy a Potion (${OW_POTION_PRICE})`, disabled: !canP, title: canP ? '' : `You need ${OW_POTION_PRICE - t.coins} more coins`, close: false, fn: () => { if (owBuyItem('potion')) { townHud(); townSay('A Potion: drink it from Items in the Open World, or in a fight.'); townSupplies(); } } },
        { text: `Buy an Elixir (${OW_ELIXIR_PRICE})`, disabled: !canE, title: canE ? '' : `You need ${OW_ELIXIR_PRICE - t.coins} more coins`, close: false, fn: () => { if (owBuyItem('elixir')) { townHud(); townSay('An Elixir: use it from Items in the Open World.'); townSupplies(); } } }] : []),
      { text: 'Back to the shop', close: false, fn: townShop }]);
}
// ---- the outfit rack at the Card Shop: buy an outfit once, then wear any outfit you have
function townOutfitArt(o) { const c = hero2Portrait(townHeroPal(o.id)); c.className = 'wo-art'; return c; }   // v0.99.166 the new figure
function townBuyOutfit(id) {
  const o = TOWN_OUTFITS.find(x => x.id === id), t = townState(); if (!o) return 'there is no such outfit';
  if (t.outfits.includes(id)) return `you have the ${o.name} already`;
  if (t.coins < o.price) return `you need ${o.price - t.coins} more coins`;
  t.coins -= o.price; t.outfits.push(id); t.outfit = id; t.log.unshift({ at: Date.now(), text: `-${o.price} coins: bought the ${o.name}` }); townSave(t);
  if (townRun) townRun.pal = townHeroPal(id); townHud(); return '';
}
function townWear(id) { const t = townState(); if (!t.outfits.includes(id)) return false; t.outfit = id; townSave(t); if (townRun) townRun.pal = townHeroPal(id); return true; }
function townOutfits() {
  const coinsP = h('p', { class: 'ws-coins' }), grid = h('div', { class: 'wo-grid' });
  const item = o => { const t = townState(), have = t.outfits.includes(o.id), on = t.outfit === o.id, poor = t.coins < o.price;
    return h('div', { class: 'wo-item' + (on ? ' on' : ''), 'data-outfit': o.id }, townOutfitArt(o), h('b', { text: o.name }), h('span', { class: 'wo-by', text: o.by ? `Inspired by ${o.by}` : 'Your first outfit' }),
      h('button', { class: 'town-btn' + (have && !on ? ' primary' : ''), text: on ? 'Wearing' : have ? 'Wear' : `Buy ${o.price}`, disabled: on || (!have && poor), title: !have && poor ? `You need ${o.price - t.coins} more coins` : '', onclick: () => pick(o) })); };
  const fill = () => { grid.replaceChildren(...TOWN_OUTFITS.map(item)); coinsP.textContent = `You have ${townState().coins} coins. An outfit is yours for good once bought; wear it in town and in the Wilds.`; };
  const pick = o => { const t = townState(); if (t.outfits.includes(o.id)) { townWear(o.id); townSay(`You put on the ${o.name}.`); } else { const why = townBuyOutfit(o.id); townSay(why ? why.charAt(0).toUpperCase() + why.slice(1) + '.' : `"It suits you!" You bought and put on the ${o.name}.`); } fill(); const b = grid.querySelector(`.wo-item[data-outfit="${o.id}"] button`); (b && !b.disabled ? b : grid.querySelector('button:not([disabled])') || grid).focus(); };
  fill();
  townDialog('Outfits', townKeeperArt(), ['"Dress the part! Some of these are cut after famous planeswalkers\' colours."'], [{ text: 'Back to the counter', close: false, fn: townShop }], h('div', { class: 'ws-body' }, coinsP, grid));
}
function townBuyPack() {
  const t = townState(); if (t.coins < TOWN_PACK_PRICE) { townSay(`You need ${TOWN_PACK_PRICE - t.coins} more coins.`); return false; }
  t.coins -= TOWN_PACK_PRICE; t.log.unshift({ at: Date.now(), text: `-${TOWN_PACK_PRICE} coins: bought a pack` }); townSave(t);
  try { earnPack('bought at the Card Shop in Alexandria Town'); } catch (e) { /* no packs */ }
  townQuest('buy');
  townHud(); townSay(`"Thanks! Your pack is with your others." You have ${t.coins} coins left.`); townShop(); return true;
}
function townPlaces() {
  townDialog('Places', null, ['Where to? You walk there yourself.'], TOWN_PLACES.concat([{ id: 'pier', name: 'The pier', door: [19, 14] }]).map(p => ({ text: p.name, fn: () => townWalkTo(p.door[0], p.door[1], true) })));
}
// While the town is open, its keys move you and no key reaches the game's shortcuts (D draws, U untaps ...). Default actions are kept, so a
// focused button still presses with Enter or Space.
document.addEventListener('keydown', e => {
  if (!document.getElementById('townRoot') || !townRun) return;
  e.stopPropagation();
  const dlg = document.querySelector('#townRoot .town-dlg');
  if (e.key === 'Escape') { e.preventDefault(); if (dlg) dlg.remove(); else closeTown(); return; }
  if (dlg && (e.key === ' ' || e.key === 'Enter') && !(e.target && e.target.closest && e.target.closest('button'))) { const fa = dlg.querySelector('.town-fishact'); if (fa && !fa.disabled) { e.preventDefault(); fa.click(); return; } }   // v0.99.136 fishing by keyboard
  if (dlg) return;
  const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' };
  if (map[e.key]) { e.preventDefault(); const r = townRun; r.path = []; r.keys = (r.keys || []).filter(k => k !== map[e.key]).concat(map[e.key]); r.held = owHeldDir(r.keys); if (r.held) townTry(r.held); return; }   // v0.99.166 two keys together: a diagonal
  if ((e.key === 'Enter' || e.key === ' ') && !(e.target && e.target.closest && e.target.closest('button'))) { e.preventDefault(); townUse(); }
}, true);
document.addEventListener('keyup', e => { if (!townRun) return; const map = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', w: 'up', s: 'down', a: 'left', d: 'right', W: 'up', S: 'down', A: 'left', D: 'right' }; if (map[e.key]) { townRun.keys = (townRun.keys || []).filter(k => k !== map[e.key]); townRun.held = owHeldDir(townRun.keys); } }, true);
{ const b = document.getElementById('btnTown'); if (b) b.addEventListener('click', () => { try { toggleUtilityMenu(false); } catch (e) { /* no menus */ } openTown(); }); }
// ---- v0.99.126 town release 2: fishing at the pier, the Trader, the quest board
const townToday = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };   // v0.99.136 your local day, not the UTC one
const TOWN_FISH = [
  { id: 'sunfish', name: 'Plains Sunfish', r: 'common', v: 6, col: '#f4e3b0', w: 12 }, { id: 'bluegill', name: 'Island Bluegill', r: 'common', v: 6, col: '#5a9ae0', w: 12 },
  { id: 'catfish', name: 'Swamp Catfish', r: 'common', v: 7, col: '#7a6a8a', w: 12 }, { id: 'trout', name: 'Mountain Trout', r: 'common', v: 7, col: '#d9774a', w: 12 },
  { id: 'pike', name: 'Forest Pike', r: 'common', v: 7, col: '#5aa04a', w: 12 }, { id: 'perch', name: 'Moonlit Perch', r: 'uncommon', v: 16, col: '#c9d6ff', w: 13 },
  { id: 'carp', name: 'Glimmer Carp', r: 'uncommon', v: 18, col: '#ffb347', w: 12 }, { id: 'eel', name: 'Storm Eel', r: 'rare', v: 40, col: '#7df0ff', w: 5 },
  { id: 'koi', name: 'Silver Koi', r: 'rare', v: 45, col: '#e8e8f0', w: 5 }, { id: 'leviathan', name: 'Golden Leviathan', r: 'mythic', v: 120, col: '#ffd447', w: 2 },
  { id: 'chest', name: 'a sealed pack', r: 'treasure', v: 0, col: '#a0703c', w: 3 },
];
const TOWN_REEL = { common: { speed: 0.6, zone: 0.3 }, uncommon: { speed: 0.8, zone: 0.25 }, rare: { speed: 1.05, zone: 0.2 }, mythic: { speed: 1.4, zone: 0.15 }, treasure: { speed: 0.7, zone: 0.26 } };   // v0.99.136 slower and wider (owner: the timing felt wrong)
const TOWN_FISH_ART = ['.....ff.....', 't...bbbbb...', 'tt.bbbbbbwb.', '.ttbbbbbbbkb', 'tt.bbllllbb.', 't...bbbbb...', '......f.....'];
const TOWN_CHEST_ART = ['.kkkkkkkk.', 'kyyyyyyyyk', 'kbbbbbbbbk', 'kbbbyybbbk', 'kbbbbbbbbk', 'kkkkkkkkkk'];
// A fish in its own colour: darker fins and tail, a lighter belly, an eye near the nose. The chest is the sealed-pack catch.
function townShade(hex, k) { const n = parseInt(hex.slice(1), 16), m = v => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k))); return '#' + [n >> 16, (n >> 8) & 255, n & 255].map(v => m(v).toString(16).padStart(2, '0')).join(''); }
function townFishArt(f, s) {
  const c = document.createElement('canvas'); c.width = 12 * s; c.height = 7 * s; c.className = 'town-fishart'; const ctx = c.getContext('2d');
  if (f.id === 'chest') townSprite(ctx, TOWN_CHEST_ART, { k: '#3a2410', y: '#ffd447', b: '#a0703c' }, s, s / 2, s);
  else townSprite(ctx, TOWN_FISH_ART, { b: f.col, l: townShade(f.col, 0.45), t: townShade(f.col, -0.35), f: townShade(f.col, -0.35), w: '#ffffff', k: '#101018' }, 0, 0, s);
  return c;
}
function townRollFish() { let r = Math.random() * TOWN_FISH.reduce((a, f) => a + f.w, 0); for (const f of TOWN_FISH) { r -= f.w; if (r <= 0) return f; } return TOWN_FISH[0]; }
function townBaitToday(t) { return t; }   // v0.99.136 no daily refill: bait is bought at the Card Shop (Supplies)
// Fishing: cast, wait for the bite and hook it while the bobber is under, then press while the needle is in the green zone: three hits before two
// misses lands it. Rarer fish swim faster and leave a smaller zone. Eight bait a day; the catch goes in your basket for the Trader.
let townFishRun = null;
// v0.99.155 o: the same game somewhere else (the Open World's fishing spots, src/95-open-world-wonders.js): dialog(intro) makes its window,
// roll() picks the fish, land(F, setIdle) may take the catch first (true: handled), say, where (for a pack), calm and noBait (the idle lines)
function townFish(o) {
  o = o || {}; const t = townBaitToday(townState()); townSave(t);
  const cv = h('canvas', { class: 'town-fishcv', width: 192, height: 96 }), status = h('p', { class: 'town-fishmsg' }), act = h('button', { class: 'town-btn primary town-fishact' });
  const caught = Object.values(t.fish).reduce((a, b) => a + b, 0), kinds = Object.keys(t.fish).length;
  const intro = `Cast your line, wait for a bite and hook it, then reel it in with good timing. ${caught ? `Caught so far: ${caught} (${kinds} kind${kinds === 1 ? '' : 's'}).` : ''}`;
  const dlg = o.dialog ? o.dialog(intro) : townDialog('The pier', null, [intro], []);
  if (!dlg) return;
  dlg.querySelector('.town-box-head').after(h('div', { class: 'town-fishbox' }, cv, status));
  const btns = dlg.querySelector('.town-box-btns'); btns.prepend(act);
  const F = townFishRun = { phase: 'idle', cv, status, act, t0: 0, bite: 0, fish: null, zone: 0.5, hits: 0, miss: 0, raf: 0, dlg, o };
  const setIdle = msg => { const s = townState(); F.phase = 'idle'; F.fish = null; F.pause = 0; act.textContent = s.bait ? `Cast your line (${s.bait} bait left)` : 'Out of bait'; act.disabled = !s.bait; act.classList.remove('waiting'); status.textContent = msg || (s.bait ? o.calm || 'The water is calm.' : o.noBait || 'Buy more bait at the Card Shop (Supplies).'); };
  act.addEventListener('click', () => {
    const now = performance.now();
    if (F.phase === 'idle') { const s = townState(); if (!s.bait) return; s.bait--; townSave(s); F.phase = 'wait'; F.t0 = now; F.bite = now + 1500 + Math.random() * 3000; act.textContent = 'Waiting\u2026'; act.classList.add('waiting'); status.textContent = 'Waiting for a bite\u2026 hook it when the bobber dips.'; return; }
    if (F.phase === 'wait') { setIdle('Too soon: the fish swam off.'); return; }
    if (F.phase === 'bite') { F.phase = 'reel'; F.fish = (o.roll || townRollFish)(); F.t0 = now; F.hits = 0; F.miss = 0; F.zone = 0.2 + Math.random() * 0.6; act.textContent = 'Reel!'; status.textContent = `Hooked${F.fish.id === 'chest' ? ' something heavy' : ` a${/^[AEIOU]/.test(F.fish.r) || /^[aeiou]/.test(F.fish.r) ? 'n' : ''} ${F.fish.r} fish`}! Press Reel when the needle is in the green: 3 good reels before 2 misses.`; return; }
    if (F.phase === 'reel') {
      if (F.pause && now < F.pause) return;   // the short pause after a reel: the needle stands still so you see where it stopped
      const rr = TOWN_REEL[F.fish.r], pos = townNeedle(F, now);
      F.stopAt = pos; F.pause = now + 350; F.t0 += 350;   // the needle waits where it stopped, then goes on from there
      if (Math.abs(pos - F.zone) <= rr.zone / 2 + 0.01) { F.hits++; F.flash = 'hit'; let z; do { z = 0.15 + Math.random() * 0.7; } while (Math.abs(z - pos) < 0.2); F.zone = z; status.textContent = F.hits >= 3 ? '' : `Good reel! ${3 - F.hits} more.`; } else { F.miss++; F.flash = 'miss'; status.textContent = F.miss >= 2 ? '' : 'Missed! One more miss and it gets away.'; }
      if (F.hits >= 3) townLand(F, setIdle); else if (F.miss >= 2) setIdle('It got away.');
    }
  });
  setIdle();
  const loop = now => { if (!townFishRun || townFishRun !== F || !F.dlg.isConnected) { townFishRun = null; return; }
    if (F.phase === 'wait' && now >= F.bite) { F.phase = 'bite'; F.t0 = now; status.textContent = 'A bite! Hook it now!'; act.textContent = 'Hook it!'; act.classList.remove('waiting'); }
    if (F.phase === 'bite' && now - F.t0 > 1300) setIdle('Too slow: it got away.');
    townFishDraw(F, now); F.raf = requestAnimationFrame(loop); };
  F.raf = requestAnimationFrame(loop);
  setTimeout(() => act.focus(), 40);
}
function townNeedle(F, now) { if (F.pause && now < F.pause && F.stopAt != null) return F.stopAt; const sp = TOWN_REEL[F.fish.r].speed, x = ((now - F.t0) / 1000 * sp) % 2; return x < 1 ? x : 2 - x; }
function townLand(F, setIdle) {
  const o = F.o || {}, say = o.say || townSay; if (o.land && o.land(F, setIdle)) return;
  const s = townState(), f = F.fish;
  if (f.id === 'chest') { try { earnPack(o.where || 'fished up at the pier in Alexandria Town'); } catch (e) { /* no packs */ } s.log.unshift({ at: Date.now(), text: 'Fished up a sealed pack' }); townSave(s); townQuest('fish'); setIdle('You fished up a sealed pack! It is with your other packs.'); say('A sealed pack, from the bottom of the water!'); return; }
  s.basket[f.id] = (s.basket[f.id] || 0) + 1; s.fish[f.id] = (s.fish[f.id] || 0) + 1; townSave(s); townQuest('fish');
  setIdle(`You caught a${/^[AEIOU]/i.test(f.name) ? 'n' : ''} ${f.name}! (${f.r}, the Trader pays ${f.v} coins)`);
  const art = townFishArt(f, 4); F.status.prepend(art);
}
function townFishDraw(F, now) {
  const ctx = F.cv.getContext('2d'); ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#2f6fb5'; ctx.fillRect(0, 0, 192, 96); ctx.fillStyle = '#5a9ae0'; for (let k = 0; k < 9; k++) ctx.fillRect((k * 37 + Math.floor(now / 60)) % 200 - 8, 10 + (k * 23) % 60, 8, 1);
  ctx.fillStyle = '#a0703c'; ctx.fillRect(0, 70, 40, 26); ctx.fillStyle = '#7a5228'; for (let k = 0; k < 4; k++) ctx.fillRect(0, 74 + k * 6, 40, 1);
  const dip = F.phase === 'bite' ? 4 : 0, bob = Math.round(Math.sin(now / 300) * 1.5), bx = 120, by = 40 + bob + dip;
  ctx.strokeStyle = '#f4ecd8'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(30, 62); ctx.lineTo(bx, by); ctx.stroke();
  if (F.phase !== 'idle') { ctx.fillStyle = '#ffffff'; ctx.fillRect(bx - 2, by - 4, 4, 3); ctx.fillStyle = '#d23a3a'; ctx.fillRect(bx - 2, by - 1, 4, 3); }
  if (F.phase === 'bite') { ctx.fillStyle = '#ffd447'; ctx.fillRect(bx + 6, by - 14, 2, 7); ctx.fillRect(bx + 6, by - 5, 2, 2); }
  if (F.phase === 'reel' && F.fish) {
    const sz = { common: 1, uncommon: 1.3, rare: 1.6, mythic: 2, treasure: 1.4 }[F.fish.r] || 1; ctx.fillStyle = '#10204080'; ctx.fillRect(bx - 8 * sz + Math.round(Math.sin(now / 180) * 6), by + 10, 16 * sz, 5 * sz);
    const rr = TOWN_REEL[F.fish.r], X = 16, Wd = 160, Y = 82; ctx.fillStyle = '#0a0a18'; ctx.fillRect(X - 2, Y - 2, Wd + 4, 12); ctx.fillStyle = '#3a2140'; ctx.fillRect(X, Y, Wd, 8);
    ctx.fillStyle = '#3fd47a'; ctx.fillRect(X + Math.round((F.zone - rr.zone / 2) * Wd), Y, Math.round(rr.zone * Wd), 8);
    if (F.pause && now < F.pause) { ctx.fillStyle = F.flash === 'hit' ? '#7dff9a80' : '#ff5a5a80'; ctx.fillRect(X - 2, Y - 2, Wd + 4, 12); }
    ctx.fillStyle = '#ffffff'; ctx.fillRect(X + Math.round(townNeedle(F, now) * Wd) - 1, Y - 2, 3, 12);
    for (let k = 0; k < 3; k++) { ctx.fillStyle = k < F.hits ? '#ffd447' : '#3a3f4c'; ctx.fillRect(150 + k * 12, 6, 8, 8); }
  }
}
// The Trader buys the fish in your basket and spare cards: copies beyond four of a card in your collection (src/99-packs.js), the least valuable
// copies first, so your foils stay. Selling cards asks first and lists exactly what goes.
const TOWN_CARD_PRICE = { common: 2, uncommon: 5, rare: 15, mythic: 30, special: 15, bonus: 15, land: 1 };
const townCardPrice = (r, foil) => (TOWN_CARD_PRICE[r] || 2) * (foil ? 3 : 1);
function townSpares() {
  let coll = { cards: {} }; try { coll = collState(); } catch (e) { /* no collection */ }
  const byName = new Map(); for (const [k, e] of Object.entries(coll.cards || {})) { if (!byName.has(e.n)) byName.set(e.n, []); byName.get(e.n).push([k, e]); }
  const out = [];
  for (const [n, list] of byName) {
    const copies = []; for (const [k, e] of list) { for (let i = 0; i < (e.c || 0); i++) copies.push({ k, foil: false, r: e.r }); for (let i = 0; i < (e.f || 0); i++) copies.push({ k, foil: true, r: e.r }); }
    const extra = copies.length - 4; if (extra <= 0) continue;
    copies.sort((a, b) => townCardPrice(a.r, a.foil) - townCardPrice(b.r, b.foil));
    for (const cp of copies.slice(0, extra)) out.push({ k: cp.k, foil: cp.foil, name: n, price: townCardPrice(cp.r, cp.foil) });
  }
  return out;
}
function townTrader() {
  const t = townState(), fishList = Object.entries(t.basket).filter(([, n]) => n > 0).map(([id, n]) => ({ f: TOWN_FISH.find(x => x.id === id), n })).filter(x => x.f);
  const fishCoins = fishList.reduce((a, x) => a + x.f.v * x.n, 0), spares = townSpares(), spareCoins = spares.reduce((a, x) => a + x.price, 0);
  townDialog("The Trader's stall", null, ['"Fresh fish and spare cards, I buy both. I only take cards you have more than four of."',
    fishList.length ? `Your basket: ${fishList.map(x => `${x.f.name} \u00d7${x.n}`).join(', ')} (${fishCoins} coins).` : 'Your basket is empty: fish at the pier.',
    spares.length ? `Spare cards: ${spares.length} cop${spares.length === 1 ? 'y' : 'ies'} beyond four of a card (${spareCoins} coins).` : 'No spare cards: you have four or fewer of every card.'],
    [{ text: `Sell my fish (+${fishCoins})`, primary: !!fishList.length, disabled: !fishList.length, close: false, fn: () => { const s = townState(); s.coins += fishCoins; s.basket = {}; s.log.unshift({ at: Date.now(), text: `+${fishCoins} coins: sold fish to the Trader` }); townSave(s); townQuest('sell'); townHud(); townSay(`"Fine fish!" +${fishCoins} coins.`); townTrader(); } },
      { text: `Sell spare cards (+${spareCoins})\u2026`, disabled: !spares.length, fn: () => townSellSpares(spares, spareCoins) }]);
}
function townSellSpares(spares, coins) {
  const groups = new Map(); for (const x of spares) groups.set(x.name + (x.foil ? ' (foil)' : ''), (groups.get(x.name + (x.foil ? ' (foil)' : '')) || 0) + 1);
  const list = [...groups].map(([n, c]) => `${n} \u00d7${c}`);
  townDialog('Sell spare cards?', null, [`These ${spares.length} cards leave your collection for ${coins} coins. You keep four of each card.`, list.slice(0, 12).join(', ') + (list.length > 12 ? `, and ${list.length - 12} more` : '')],
    [{ text: `Sell for ${coins} coins`, primary: true, fn: () => {
      const coll = collState(); for (const x of spares) { const e = coll.cards[x.k]; if (!e) continue; if (x.foil) e.f = Math.max(0, (e.f || 0) - 1); else e.c = Math.max(0, (e.c || 0) - 1); if (!e.c && !e.f) delete coll.cards[x.k]; }
      lsSet(COLL_KEY, coll); const s = townState(); s.coins += coins; s.log.unshift({ at: Date.now(), text: `+${coins} coins: sold ${spares.length} spare cards` }); townSave(s); townQuest('sell'); townHud(); townSay(`"Pleasure doing business." +${coins} coins.`); townTrader(); } }]);
}
// Three quests a day, the same for everyone on that date, filled by playing anywhere in the app; claim the coins at the quest board.
const TOWN_QUESTS = [
  { id: 'win', text: 'Win a game', n: 1, coins: 60 }, { id: 'puzzle', text: 'Solve a puzzle', n: 1, coins: 50 }, { id: 'cast', text: 'Cast 5 spells', n: 5, coins: 40 },
  { id: 'instant', text: 'Cast an instant', n: 1, coins: 30 }, { id: 'attack', text: 'Attack 3 times', n: 3, coins: 40 }, { id: 'cycle', text: 'Cycle a card', n: 1, coins: 30 },
  { id: 'lifegain', text: 'Gain life', n: 1, coins: 30 }, { id: 'draw', text: 'Draw 10 cards', n: 10, coins: 30 }, { id: 'fish', text: 'Catch 3 fish', n: 3, coins: 40 },
  { id: 'sell', text: 'Sell something to the Trader', n: 1, coins: 30 }, { id: 'buy', text: 'Buy a pack at the Card Shop', n: 1, coins: 30 },
  { id: 'wilds', text: 'Win a fight in the Wilds', n: 1, coins: 40 },
];
function townQuestsToday(t) {
  const day = townToday(); if (t.quests && t.quests.day === day && Array.isArray(t.quests.list)) return t.quests;
  let seed = 0; for (const ch of day) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647; const pool = TOWN_QUESTS.map(q => q.id), pick = [];
  while (pick.length < 3 && pool.length) { seed = (seed * 16807 + 11) % 2147483647; pick.push(pool.splice(seed % pool.length, 1)[0]); }
  t.quests = { day, list: pick.map(id => ({ id, p: 0, claimed: false })) }; return t.quests;
}
function townQuest(id, n) {
  if (!TOWN_QUESTS.some(q => q.id === id)) return; const t = townState(), fresh = !(t.quests && t.quests.day === townToday()), qs = townQuestsToday(t);
  let done = null, moved = false; for (const q of qs.list) { const def = TOWN_QUESTS.find(x => x.id === q.id); if (q.id !== id || q.claimed || q.p >= def.n) continue; q.p = Math.min(def.n, q.p + (n || 1)); moved = true; if (q.p >= def.n) done = def; }
  if (moved || fresh) townSave(t);   // most game events match none of today's three quests: no write then
  if (done) { try { log(`Alexandria Town: quest done, "${done.text}" (claim ${done.coins} coins at the quest board)`); } catch (e) { /* no game log */ } townSay(`Quest done: ${done.text}! Claim it at the quest board.`); }
}
// Events from the game (src/88 memOnEvent) that count toward quests
function townQuestEvent(ev, ctx) {
  try {
    if (ev === 'cast') { townQuest('cast'); const c = ctx && ctx.card; if (c && !c.token && /\bInstant\b/.test(String((cardInfo(c.name) || {}).t || '').split(' // ')[0])) townQuest('instant'); }
    else if (ev === 'cycle') townQuest('cycle'); else if (ev === 'attack' && ctx && ctx.cards && ctx.cards.length) townQuest('attack'); else if (ev === 'lifegain') townQuest('lifegain'); else if (ev === 'draw') townQuest('draw');
  } catch (e) { /* quests only */ }
}
function townBoard() {
  const t = townState(), qs = townQuestsToday(t); townSave(t);
  const rows = qs.list.map(q => { const def = TOWN_QUESTS.find(x => x.id === q.id); return { q, def }; });
  const dlg = townDialog('Quest board', null, ['Three new quests every day. Play anywhere in the app to fill them, then claim the coins here.'], rows.filter(({ q, def }) => !q.claimed && q.p >= def.n).map(({ q, def }) => ({ text: `Claim ${def.coins}: ${def.text}`, primary: true, close: false, fn: () => { const s = townState(), sq = townQuestsToday(s).list.find(x => x.id === q.id); if (!sq || sq.claimed) return; sq.claimed = true; s.coins += def.coins; s.log.unshift({ at: Date.now(), text: `+${def.coins} coins: quest "${def.text}"` }); townSave(s); townHud(); townSay(`Quest reward: +${def.coins} coins.`); townBoard(); } })));
  if (!dlg) return;
  if (owUnlocked()) { dlg.classList.add('town-dlg-big'); dlg.querySelector('.town-box-btns').before(owBountyPanel()); }   // bounties in the Open World (src/95-open-world-bounties.js)
  dlg.querySelector('.town-box-head').after(h('div', { class: 'town-quests' }, ...rows.map(({ q, def }) => h('div', { class: 'town-quest' + (q.claimed ? ' claimed' : q.p >= def.n ? ' done' : '') },
    h('span', { class: 'town-qtext', text: (q.claimed ? '\u2713 ' : '') + def.text }), h('span', { class: 'town-qbar' }, h('i', { style: `width:${Math.round(q.p / def.n * 100)}%` })), h('span', { class: 'town-qn', text: q.claimed ? 'claimed' : `${q.p}/${def.n} \u00b7 ${def.coins} coins` })))));
}
