// ---- v0.99.154 Towns, and buildings you can walk into (the owner, 16 December 2026: "Make the map significantly larger with more towns. Extra
// characters and secrets ... Building interiors, more items ... Try and keep things parallel to the mtg universe").
// Five of the six new lands (src/95-open-world-lands.js) have a town after a plane of Magic: Benalia, Kinsbaile, Sea Gate, Thraben and Naktamun.
// On a land's map: R a building (its roof, and its front wall on the bottom row), d a door (walk in), w a well, l a lamp post (it lights up at
// night), m a market stall (the town's shop), q a statue (read like a sign; in the Hedron Fields, a hedron), c crates, j a boat.
// Each door opens the next of its land's rooms, left to right and top to bottom. A room's map comes from its kind (OW_ROOM_MAPS): # wall,
// . floor, r rug, E the way out (you come in standing just above it), N its people in order, k a counter (you talk across it), b a bed, t a table,
// h shelves (a room's books are read from them), f a fireplace, p a plant, c a barrel, C a chest (if the room has one, else a barrel), o an
// altar, u a horse.
// People can have a role: inn (rest for coins, like the camp), shop (Potions, Elixirs and Repels at Alexandria's prices), heal (your life back,
// for nothing). In the save: room (the room you are in, as land + number, e.g. 'J0') and rchests (the rooms whose chest you opened).
const OW_ROOM_MAPS = {
  inn: ['#############', '#hh.f...#b.b#', '#...N...#...#', '#kkkkk..#.p.#', '#.......##.##', '#.t.t.......#', '#.t.t...N...#', '#p.........p#', '######E######'],
  shop: ['#############', '#hhhh.f.hhhh#', '#...........#', '#....N......#', '#.kkkkkkkkk.#', '#...........#', '#c.p.....p.C#', '######E######'],
  house: ['###########', '#hh.f..b.b#', '#.........#', '#..t...N..#', '#..t......#', '#p.......C#', '#####E#####'],
  hall: ['###############', '#p...p.o.p...p#', '#......N......#', '#......r......#', '#.tt.ttrtt.tt.#', '#......r......#', '#.tt.ttrtt.tt.#', '#......r......#', '#hh...Nr.....p#', '#......r......#', '#######E#######'],
  tower: ['#########', '#h..f..h#', '#.......#', '#...N...#', '#.t.....#', '#C.....p#', '####E####'],
  stable: ['#############', '#u#u#u#u#..C#', '#.#.#.#.#...#', '#...........#', '#.....N.....#', '#p.........c#', '######E######'],
  archive: ['#############', '#hhhh.f.hhhh#', '#...........#', '#.hh.hh.hh..#', '#..........N#', '#.t.t..N.t..#', '#...........#', '######E######'],
};
// how each town builds: walls, roofs, trim, doors (flat: flat roofs with a parapet; round: thatch with round corners; timber: framed walls)
const OW_TOWN = {
  J: { wall: '#e8e0d0', roof: '#4a6a9a', roof2: '#6a8ac0', trim: '#b8ac98', door: '#6a4a2a' },
  O: { wall: '#d8c08a', roof: '#c89a3a', roof2: '#e8c060', trim: '#8a6a3a', door: '#6a4a2a', round: true },
  Q: { wall: '#f0ece4', roof: '#2f8a9a', roof2: '#5ab8c8', trim: '#c0bcb4', door: '#3a5a7a' },
  M: { wall: '#8a7a6e', roof: '#4a4658', roof2: '#6a6680', trim: '#3a2a22', door: '#3a2418', timber: true },
  K: { wall: '#e8c890', roof: '#d8b070', roof2: '#f0d8a0', trim: '#3a6ab0', door: '#6a4a2a', flat: true },
};
// inside: walls, floor, rug and the wood of the counters and tables
const OW_ROOM_STYLE = {
  J: { wall: '#d8d0c0', floor: '#8a6a44', rug: '#3a5a9a', wood: '#6a4a2a' }, O: { wall: '#c8a870', floor: '#b89a5a', rug: '#8a4a2a', wood: '#7a5228' },
  Q: { wall: '#e8e4dc', floor: '#7a8a9a', rug: '#2f8a9a', wood: '#6a4a2a' }, M: { wall: '#5a4a46', floor: '#6a5040', rug: '#7a2a3a', wood: '#3a2418' },
  K: { wall: '#e0c088', floor: '#d8b878', rug: '#2a6ab0', wood: '#8a5a2a' },
};
const OW_ROOM_SOLID = '#kbthfpcCouN', OW_ROOM_USE = 'NkChbfou', OW_INN_PRICE = 10;
const owRoom = id => { const L = id && WW_LANDS[id[0]]; return L && L.rooms && L.rooms[+id.slice(1)] || null; };
// the grid of a room: its map, its people by place, and the chest left as a barrel when the room has none
function owRoomGrid(id) {
  const R = owRoom(id), g = OW_ROOM_MAPS[R.kind].map(r => r.split('')), npcs = {}; let n = 0;
  g.forEach((row, y) => row.forEach((c, x) => { if (c === 'N') { const p = R.npcs[n++]; if (p) npcs[x + ',' + y] = p; else row[x] = '.'; } else if (c === 'C' && !R.chest) row[x] = 'c'; }));
  return { g, w: g[0].length, h: g.length, dg: null, inside: id, room: R, npcs, W: wwWorld() };
}
function owRoomStart(id) { const m = OW_ROOM_MAPS[owRoom(id).kind]; for (let y = 0; y < m.length; y++) { const x = m[y].indexOf('E'); if (x >= 0) return [x, y - 1]; } return [1, 1]; }
// where a room's door is on the map, and the room behind a door
const owRoomDoor = id => (wwWorld().rdoors[id] || WW_ARRIVE).slice();
const owOutside = st => st.room ? owRoomDoor(st.room) : st.dg ? wwDoorAt(st.dg.id) : [st.x, st.y];   // where you are on the map, even indoors
const owHereLand = st => st.room ? st.room[0] : st.dg ? st.dg.id : wwRegionAt(st.x, st.y).id;
function owEnterRoom(st, x, y) {
  const id = wwWorld().doorAt[x + ',' + y]; if (!id) return false;
  st.room = id; [st.x, st.y] = owRoomStart(id); st.dir = 'up'; owSave(st); owView(); owSay(owRoom(id).name + '.'); return true;
}
function owLeaveRoom(st) { const [dx, dy] = owRoomDoor(st.room); st.room = null; st.x = dx; st.y = dy + 1; st.dir = 'down'; owSave(st); owView(); }
// ---- inside: what is in front of you
function owRoomBump(G, st, x, y, t) {
  const R = G.room, low = s => s.charAt(0).toLowerCase() + s.slice(1);
  if (t === 'N') { const p = G.npcs[x + ',' + y]; if (p) owTalk(p, G.inside); return !!p; }
  if (t === 'k') {   // a counter: whoever stands behind it
    const [ax, ay] = owRun ? TOWN_DIRS[owRun.dir] : [0, -1];
    for (const [a, b] of [[ax, ay], [ax * 2, ay * 2], [0, -1], [-1, -1], [1, -1], [-2, -1], [2, -1], [0, -2], [-1, -2], [1, -2]]) { const p = G.npcs[(x + a) + ',' + (y + b)]; if (p) { owTalk(p, G.inside); return true; } }
    owSay('A counter, worn smooth by elbows.'); return true;
  }
  if (t === 'C') { owRoomChest(G.inside); return true; }
  if (t === 'h') { const B = R.books || []; if (!B.length) { owSay('Shelves of jars, rope, candles and old books.'); return true; } const k = (owRoomBump.read = ((owRoomBump.read || 0) + 1)) % B.length; owSay(B[k]); return true; }
  if (t === 'b') { owSay(R.kind === 'inn' ? 'A bed. Ask the innkeeper for one.' : 'Somebody’s bed. Better not.'); return true; }
  if (t === 'f') { owSay('The fire crackles. You warm your hands a moment.'); return true; }
  if (t === 'o') { owSay('An altar. Candles burn on it, and someone has left flowers.'); return true; }
  if (t === 'u') { owSay(['A horse. It looks at you, then at your pockets, hoping for an apple.', 'This one stamps and snorts. It does not like strangers.', 'A tall grey. It lets you stroke its nose.'][(x + y) % 3]); return true; }
  return false;
}
// someone to talk to: what they say, and what they do (rest at the inn, buy, be healed)
function owTalk(p, room, land) {
  const q = owQuestFor(p, land || (room || '')[0]); if (q && owQuestTalk(p, q)) return;   // v0.99.156 work for you (src/95-open-world-quests.js)
  if (p.role === 'inn') return owInnDlg(p, room);
  if (p.role === 'shop') return owShopDlg(p, land || (room || 'J')[0]);
  if (p.role === 'heal') return owHealDlg(p);
  if (p.role === 'stable') return owMountDlg(p);   // v0.99.155 mounts and curios (src/95-open-world-wonders.js)
  if (p.role === 'curio') return owCurioMaster(p);
  wildsDialog(p.name, p.lines, [{ text: 'Thanks', primary: true }], null, true);
}
function owInnDlg(p, room) {
  const st = owState(), e = owExp(st), coins = townState().coins, price = owInnPrice(), can = coins >= price;   // v0.99.159 free from Hero up
  const rest = night => () => { if (townState().coins < price) return; const t = townState(); t.coins -= price; t.log.unshift({ at: Date.now(), text: `A night at ${owRoom(room).name} (-${price} coins)` }); townSave(t);
    owStop(); owRest(night); owView(); owSay(`You sleep till ${night ? 'night' : 'morning'}. Life full, every card back, mana 1, and the springs flow again.`); };
  wildsDialog(p.name, p.lines.concat([`${price ? `A room costs ${price} coins (you have ${coins})` : `For the ${owTitle(st)}, the room is free`}: like the camp, it brings your life to full, every card back, your mana to 1 and the springs back. Now: ${owTimeText(st)}, life ${e.life}/${e.max}, cards ${e.avail}/${e.deckN}.`]),
    [{ text: `Sleep till morning (${price})`, primary: true, disabled: !can, title: can ? '' : `You need ${price - coins} more coins`, fn: rest(false) }, { text: `Sleep till night (${price})`, disabled: !can, fn: rest(true) },
     { text: 'Change your deck', fn: () => wildsDeckDlg('') }, { text: 'Hire a companion', fn: () => owAllyDlg() }], null, false);
}
function owShopDlg(p, land) {
  const st = owState(), coins = townState().coins, buy = (ok, said) => () => { if (ok()) { owHud(); owSay(said); } owShopDlg(p, land); };
  const more = owShopMore(land).map(b => Object.assign({}, b, { fn: () => { b.fn(); owShopDlg(p, land); } }));   // v0.99.155 bait, Lotus Petals, the Lantern
  wildsDialog(p.name, p.lines.concat([`You have ${coins} coins. In your bag: ${st.bag.potion} Potion${st.bag.potion === 1 ? '' : 's'}, ${st.bag.elixir} Elixir${st.bag.elixir === 1 ? '' : 's'}, ${st.bag.repel} Repel${st.bag.repel === 1 ? '' : 's'}${st.bag.petal ? `, ${st.bag.petal} Lotus Petal${st.bag.petal === 1 ? '' : 's'}` : ''}; ${townState().bait} bait.`]),
    [{ text: `A Potion (${OW_POTION_PRICE})`, primary: true, disabled: coins < OW_POTION_PRICE, title: `+${OW_POTION_LIFE} life, in or out of a fight`, fn: buy(() => owBuyItem('potion'), 'A Potion, in your bag.') },
     { text: `An Elixir (${OW_ELIXIR_PRICE})`, disabled: coins < OW_ELIXIR_PRICE, title: 'One used card back to your deck', fn: buy(() => owBuyItem('elixir'), 'An Elixir, in your bag.') },
     { text: `${OW_REPEL_PACK} Repels (${OW_REPEL_PRICE})`, disabled: coins < OW_REPEL_PRICE, title: `Each keeps wild creatures away for ${OW_REPEL_STEPS} steps`, fn: buy(owBuyRepel, `${OW_REPEL_PACK} Repels, in your bag.`) }, ...more], null, false);
}
function owHealDlg(p) {
  const st = owState(), e = owExp(st), hurt = e.life < e.max;
  wildsDialog(p.name, p.lines.concat([hurt ? `Your life comes back to full (${e.life} of ${e.max} now). Your used cards stay used: for those, rest at an inn or a camp.` : 'You are not hurt: your life is full.']),
    [{ text: hurt ? 'Be healed' : 'Thank them', primary: true, fn: () => { if (!hurt) return; const s = owState(); s.life = owExp(s).max; owSave(s); owHud(); owSay(`Life ${s.life} of ${s.life}.`); } }], null, false);
}
function owRoomChest(id) {
  const st = owState(), R = owRoom(id); if (!R || !R.chest) return;
  if (st.rchests.includes(id)) { owSay('The chest is empty: you took what was in it.'); return; }
  st.rchests.push(id); const c = R.chest, got = [];
  for (const [k, one, many] of [['potion', 'a Potion', 'Potions'], ['elixir', 'an Elixir', 'Elixirs'], ['repel', 'a Repel', 'Repels']]) if (c[k]) { st.bag[k] += c[k]; got.push(c[k] > 1 ? c[k] + ' ' + many : one); }
  owSave(st); if (c.coins) { try { townEarn(c.coins, `found a chest in ${R.name}`); } catch (e) { /* no town */ } got.push(c.coins + ' coins'); }
  const text = c.card ? owGainCard(c.card, `found a chest in ${R.name}`) : '';
  wildsDialog('A chest!', [got.length ? `Inside: ${wildsList(got)}.` : '', text ? `And a card: ${text}` : ''].filter(Boolean), [{ text: 'Take it', primary: true }], c.card ? h('div', { class: 'wm-foes' }, owCardEl(c.card)) : null, true); owHud();
}
// ---- on the map: a statue is read, a stall is the town's shop, a well and a boat say something
function owTownBump(G, st, x, y, t) {
  const id = wwRegionAt(x, y).id, L = WW_LANDS[id] || {};
  if (t === 'q') { owSay(G.W.signs[x + ',' + y] || 'A statue, weathered smooth.'); return true; }
  if (t === 'm') { const shop = (L.rooms || []).flatMap(R => R.npcs).find(p => p.role === 'shop'); if (shop) { owShopDlg({ name: 'A market stall', lines: [`"Same as ${shop.name.replace(/^The /, 'the ')} sells, and no need to go in."`] }, id); return true; } owSay('A market stall, closed for now.'); return true; }
  if (t === 'w') { owSay(id === 'K' ? 'A fountain fed by the Luxa. The water is cold and sweet.' : 'A well. You drop a pebble and count: four, five… splash.'); return true; }
  if (t === 'j') { owSay('A fishing boat, pulled up and tied fast.'); return true; }
  if (t === 'R') { owSay('A wall. The door is round the front.'); return true; }
  return false;
}
// ---- drawing the town tiles on the map (from owDrawTile, src/95-open-world-map.js). k: the helpers there
function owDrawTownTile(ctx, G, st, t, x, y, px, py, ts, k) {
  const { rect, ground, water, P, id, nb, sh } = k, B = (G.style && G.style(x, y)) || OW_TOWN[id] || OW_TOWN.J,   // v0.99.164 G.style: Alexandria's buildings each have their own colours
    isB = c => c === 'R' || c === 'd', night = owIsNight(st);
  const pave = () => { const c = sh(P.road, 0.05); rect(c, 0, 0, 16, 16); rect(sh(c, -0.16), 0, 15, 16, 1); rect(sh(c, -0.16), 15, 0, 1, 16); rect(sh(c, 0.14), 0, 0, 15, 1); };
  const under = () => [nb(-1, 0), nb(1, 0), nb(0, -1), nb(0, 1)].filter(c => c === '_').length >= 2 ? pave() : ground();
  const front = (door) => {   // the front wall of a building
    rect(B.wall, 0, 0, 16, 16); rect(sh(B.wall, -0.22), 0, 14, 16, 2); rect(sh(B.wall, 0.12), 0, 0, 16, 1);
    if (B.timber) { rect(B.trim, 0, 0, 16, 1); rect(B.trim, 0, 0, 1, 14); rect(B.trim, 15, 0, 1, 14); if (!door) { rect(B.trim, 1, 1, 3, 1); rect(B.trim, 12, 1, 3, 1); } }
    if (B.flat) { rect(B.trim, 0, 2, 16, 1); }
    if (!isB(nb(-1, 0))) rect(sh(B.wall, -0.3), 0, 0, 1, 16); if (!isB(nb(1, 0))) rect(sh(B.wall, -0.3), 15, 0, 1, 16);
    if (door) return;
    const lit = night && wwHash(x, y, 63) < 0.75;
    rect(B.trim, 4, 4, 8, 7); rect(lit ? '#ffd86a' : sh(B.roof, -0.35), 5, 5, 6, 5); rect(B.trim, 7, 5, 2, 5); rect(B.trim, 5, 7, 6, 1); rect(sh(B.wall, -0.15), 3, 11, 10, 1);
    if (!lit) rect('#ffffff60', 5, 5, 2, 1);
  };
  if (t === 'R') {
    if (!isB(nb(0, 1))) { front(false); return true; }
    ground();
    if (B.flat) { rect(B.roof, 0, 0, 16, 16); for (let k2 = 0; k2 < 4; k2++) rect(sh(B.roof, -0.06), (k2 * 5 + y * 3) % 16, k2 * 4 + 1, 3, 1); if (!isB(nb(0, -1))) { rect(B.roof2, 0, 0, 16, 3); rect(B.trim, 0, 3, 16, 1); } if (!isB(nb(-1, 0))) rect(B.roof2, 0, 0, 2, 16); if (!isB(nb(1, 0))) rect(sh(B.roof, -0.25), 14, 0, 2, 16); return true; }
    const top = !isB(nb(0, -1)), l = !isB(nb(-1, 0)), r = !isB(nb(1, 0)), eave = !isB(nb(0, 2)) && isB(nb(0, 1));
    rect(B.roof, 0, 0, 16, 16); for (let k2 = 0; k2 < 4; k2++) { rect(sh(B.roof, -0.16), 0, k2 * 4 + 3, 16, 1); rect(sh(B.roof, -0.1), ((k2 + x) % 2) * 6 + 3, k2 * 4, 1, 3); rect(sh(B.roof, -0.1), ((k2 + x) % 2) * 6 + 9, k2 * 4, 1, 3); }
    if (top) { rect(B.roof2, 0, 0, 16, 3); rect(sh(B.roof2, 0.25), 0, 0, 16, 1); }
    if (eave) rect(sh(B.roof, -0.38), 0, 14, 16, 2);
    if (l) rect(sh(B.roof, -0.28), 0, 0, 2, 16); if (r) rect(sh(B.roof, -0.28), 14, 0, 2, 16);
    if (B.round) { ctx.save(); ctx.beginPath(); ctx.rect(px, py, 16, 16); ctx.clip(); if (l && top) { rect(P.g, 0, 0, 4, 2); rect(P.g, 0, 2, 2, 2); } if (r && top) { rect(P.g, 12, 0, 4, 2); rect(P.g, 14, 2, 2, 2); } ctx.restore(); }
    if (top && !l && !r && wwHash(x, y, 61) < 0.35) {   // a chimney, smoking
      rect('#6a5a50', 6, -3, 4, 7); rect('#8a7a70', 6, -3, 4, 1); if (!owStill()) for (let k2 = 0; k2 < 3; k2++) { const f = ((ts / 900 + k2 / 3 + wwHash(x, y, 62)) % 1); rect(`rgba(220,220,230,${(0.5 * (1 - f)).toFixed(2)})`, 7 + Math.round(Math.sin(f * 6 + k2) * 2), -5 - Math.round(f * 12), 3, 2); }
    }
    return true;
  }
  if (t === 'd') {
    front(true); rect(sh(B.door, -0.3), 3, 3, 10, 13); rect(B.door, 4, 4, 8, 12); rect(sh(B.door, 0.18), 5, 5, 2, 10); rect('#ffd447', 10, 10, 1, 2);
    if (night) { rect('#ffd86a', 4, 4, 8, 1); }
    const kind = G.regAt ? null : (owRoom(wwWorld().doorAt[x + ',' + y]) || {}).kind, icon = { inn: ['#c84a3a', '#ffd447'], shop: ['#3a8a4a', '#8ff0a0'], hall: ['#ffd447', '#fff4d6'], stable: ['#8a5a2a', '#d8d0c0'], archive: ['#3a5a9a', '#f4e8c0'] }[kind];
    if (icon) { rect('#3a2a1a', -1, 1, 1, 5); rect(icon[0], -4, 2, 4, 5); rect(icon[1], -3, 3, 2, 2); }   // a hanging sign beside the door
    return true;
  }
  if (t === 'w') { under(); if (id === 'K') { rect('#c8a870', 1, 6, 14, 9); rect('#e8d0a0', 2, 5, 12, 2); rect('#3f8fd0', 3, 7, 10, 6); rect('#e8d0a0', 7, 1, 2, 8); const f = Math.floor(ts / 200) % 3; rect('#bfe8ff', 6 + f, 2, 1, 2); rect('#bfe8ff', 9 - f, 3, 1, 2); return true; }
    rect('#5a5664', 2, 6, 12, 9); rect('#8a8a96', 2, 5, 12, 3); rect('#2a4a7a', 4, 8, 8, 4); rect('#6a4220', 2, 0, 1, 7); rect('#6a4220', 13, 0, 1, 7); rect('#8a5a2a', 1, 0, 14, 2); rect('#3a2a1a', 7, 2, 1, 6); return true; }
  if (t === 'l') { under(); rect('#00000030', 5, 14, 6, 2); rect('#2a2a34', 7, 5, 2, 10); rect('#2a2a34', 5, 13, 6, 2); rect('#2a2a34', 4, 0, 8, 6); rect(night ? '#ffe08a' : '#c8c0a0', 5, 1, 6, 4); if (night) rect('#fff8d0', 7, 2, 2, 2); return true; }
  if (t === 'm') { under(); const a = id === 'K' ? '#3a6ab0' : id === 'M' ? '#6a2a3a' : '#c84a3a'; rect('#5a3a1a', 2, 6, 1, 9); rect('#5a3a1a', 13, 6, 1, 9); for (let k2 = 0; k2 < 4; k2++) rect(k2 % 2 ? '#f4ecd8' : a, k2 * 4, 1, 4, 5); rect(sh(a, -0.3), 0, 6, 16, 1);
    rect('#8a5a2a', 1, 10, 14, 4); rect('#a87a4a', 1, 10, 14, 1); for (const [gx, c] of [[3, '#d23a3a'], [6, '#5ad04a'], [9, '#ffd447'], [12, '#9a7ac0']]) rect(c, gx, 8, 2, 2); return true; }
  if (t === 'q') { under();
    if (id === 'P') { const bob = owStill() ? 0 : Math.round(Math.sin(ts / 600 + x) * 1.5); rect('#00000030', 4, 14, 8, 2); for (let j = 0; j < 12; j++) { const w = Math.max(1, Math.round(5 - Math.abs(j - 6) * 0.8)); rect(j < 6 ? '#c8b890' : '#a89878', 8 - w, 1 + j + bob, w * 2, 1); } rect('#8ff0ff', 7, 6 + bob, 2, 2); return true; }
    const c = id === 'K' ? '#e8c060' : '#a8a4b4', d = sh(c, -0.25); rect(sh(c, -0.35), 3, 12, 10, 4); rect(c, 4, 12, 8, 1);
    if (id === 'M') { rect(c, 6, 3, 4, 9); rect(sh(c, 0.2), 7, 1, 2, 3); rect(d, 1, 4, 5, 5); rect(d, 10, 4, 5, 5); rect(sh(c, 0.3), 11, 0, 1, 7); return true; }   // Avacyn, wings and spear
    if (id === 'K') { rect(c, 6, 2, 4, 10); rect(sh(c, 0.25), 6, 0, 4, 3); rect('#3a6ab0', 6, 1, 4, 1); rect(d, 4, 4, 2, 4); rect(d, 10, 4, 2, 4); return true; }   // a god of Amonkhet
    rect(c, 6, 3, 4, 9); rect(sh(c, 0.2), 6, 1, 4, 3); rect(d, 10, 0, 1, 8); rect(d, 9, 3, 3, 1); return true; }   // a knight, sword raised
  if (t === 'c') { under(); rect('#00000030', 2, 14, 12, 2); rect('#7a5228', 2, 6, 7, 8); rect('#a07038', 2, 6, 7, 1); rect('#5a3a18', 5, 6, 1, 8); rect('#8a5a2a', 9, 3, 5, 11); rect('#a87a4a', 9, 3, 5, 1); rect('#3a3a44', 9, 6, 5, 1); rect('#3a3a44', 9, 11, 5, 1); return true; }
  if (t === 'j') { water(); const bob = owStill() ? 0 : Math.round(Math.sin(ts / 500 + x) * 1); rect('#4a2a14', 1, 9 + bob, 14, 4); rect('#7a4a24', 2, 8 + bob, 12, 2); rect('#f4ecd8', 7, 1 + bob, 1, 8); rect('#f4ecd8', 8, 2 + bob, 5, 5); rect('#d8d0c0', 8, 6 + bob, 5, 1); return true; }
  return false;
}
// ---- drawing a room (from owDrawTile)
const OW_HORSE = { cv: null };
function owDrawRoomTile(ctx, G, st, t, x, y, px, py, ts, R, rect) {
  const S = OW_ROOM_STYLE[G.inside[0]] || OW_ROOM_STYLE.J, kind = G.room.kind, sh = townShade, at = (a, b) => (G.g[y + b] || [])[x + a] || '#', night = owIsNight(st);
  const floor = () => {
    if (kind === 'stable') { rect('#c8a860', 0, 0, 16, 16); for (let k = 0; k < 4; k++) rect('#a88a48', Math.floor(R(k) * 14), Math.floor(R(k + 5) * 14), 3, 1); return; }
    if (kind === 'hall') { const c = (x + y) % 2 ? S.floor : sh(S.floor, 0.12); rect(c, 0, 0, 16, 16); rect(sh(c, -0.12), 0, 15, 16, 1); rect(sh(c, -0.12), 15, 0, 1, 16); return; }
    rect(S.floor, 0, 0, 16, 16); for (let k = 0; k < 4; k++) rect(sh(S.floor, -0.12), 0, k * 4 + 3, 16, 1); rect(sh(S.floor, -0.18), ((y % 2) * 7 + 4), 0, 1, 16); if (R(1) < 0.3) rect(sh(S.floor, 0.1), Math.floor(R(2) * 12), Math.floor(R(3) * 3) * 4, 3, 1);
  };
  if (t === '#') {
    const face = y + 1 < G.h && at(0, 1) !== '#';
    if (face) { const w = kind === 'stable' ? '#8a5a2a' : S.wall; rect(w, 0, 0, 16, 16); rect(sh(w, 0.12), 0, 0, 16, 1); rect(S.wood, 0, 10, 16, 1); rect(sh(w, -0.15), 0, 11, 16, 5);
      if (kind === 'stable') for (let k = 0; k < 3; k++) rect(sh(w, -0.2), 0, k * 4 + 1, 16, 1);
      else if (y === 0 && x % 4 === 2 && at(-1, 0) === '#' && at(1, 0) === '#') { rect(S.wood, 4, 2, 8, 7); rect(night ? '#1a2048' : '#9fd3ff', 5, 3, 6, 5); rect(S.wood, 7, 3, 2, 5); if (night) rect('#fff4d6', 9, 4, 1, 1); }
      return; }
    rect('#1c1618', 0, 0, 16, 16); const rim = sh(S.wall, -0.4);
    if (at(-1, 0) !== '#' && at(-1, 0) !== undefined) rect(rim, 0, 0, 3, 16); if (at(1, 0) !== '#') rect(rim, 13, 0, 3, 16); if (at(0, -1) !== '#' && y > 0) rect(rim, 0, 0, 16, 3);
    return;
  }
  if (t === 'E') { rect(night ? '#1a2048' : '#f4e8c0', 3, 0, 10, 16); rect(S.wood, 2, 0, 1, 16); rect(S.wood, 13, 0, 1, 16); rect(sh(S.rug, -0.15), 4, 0, 8, 4); return; }
  floor();
  if (t === 'r') { rect(S.rug, 1, 0, 14, 16); rect(sh(S.rug, 0.25), 3, 0, 1, 16); rect(sh(S.rug, 0.25), 12, 0, 1, 16); if (at(0, -1) !== 'r') rect(sh(S.rug, 0.25), 1, 1, 14, 1); if (at(0, 1) !== 'r') rect(sh(S.rug, 0.25), 1, 14, 14, 1); return; }
  if (t === 'N') { const p = G.npcs[x + ',' + y]; if (p) { const bob = owStill() ? 0 : Math.floor(Math.abs(Math.sin(ts / 500 + x)) * 1.5); rect('#00000040', 3, 13, 10, 3); { const cv = owFolk(p.name, G.inside[0], ts, x, y); if (cv.ss) hero2Put(ctx, cv, px + HERO2_DX, py + HERO2_DY); else ctx.drawImage(cv, px, py - 1 - bob, 16, 16); } owDrawQuestMark(ctx, px, py, owQuestMark(p, G.inside[0], st), ts); } return; }
  if (t === 'k') { rect(S.wood, 0, 3, 16, 12); rect(sh(S.wood, 0.3), 0, 3, 16, 3); rect(sh(S.wood, -0.2), 0, 14, 16, 1); if (at(-1, 0) !== 'k') rect(sh(S.wood, -0.3), 0, 3, 1, 12); if (at(1, 0) !== 'k') rect(sh(S.wood, -0.3), 15, 3, 1, 12); if (R(4) < 0.3) { rect('#e8e0d0', 6, 1, 3, 3); rect('#c8a060', 7, 2, 1, 1); } return; }
  if (t === 'b') { rect(S.wood, 2, 0, 12, 16); rect('#f4ecd8', 3, 2, 10, 12); rect('#ffffff', 4, 2, 8, 3); rect(S.rug, 3, 7, 10, 8); rect(sh(S.rug, 0.2), 3, 7, 10, 1); return; }
  if (t === 't') { rect('#00000030', 2, 13, 12, 2); rect(S.wood, 2, 4, 12, 8); rect(sh(S.wood, 0.25), 2, 4, 12, 2); rect(sh(S.wood, -0.25), 3, 12, 2, 3); rect(sh(S.wood, -0.25), 11, 12, 2, 3); if (R(5) < 0.5) { rect('#e8e0d0', 6, 5, 3, 3); } else { rect('#fff4d6', 9, 2, 1, 3); if (!owStill()) rect('#ffd447', 9, 1 - (Math.floor(ts / 200) % 2), 1, 1); } return; }
  if (t === 'h') { rect('#4a2e14', 0, 0, 16, 16); for (let k = 0; k < 3; k++) { rect('#2a1a0a', 1, k * 5 + 4, 14, 1); for (let j = 0; j < 6; j++) if (R(10 + k * 6 + j) < 0.8) rect(['#c84a3a', '#3a6ab0', '#5a8a3a', '#d8b060', '#7a4a8a'][Math.floor(R(30 + k * 6 + j) * 5)], 2 + j * 2, k * 5 + 1, 2, 3); } return; }
  if (t === 'f') { rect('#7a7686', 0, 0, 16, 16); rect('#9a96a6', 0, 0, 16, 2); rect('#1a1010', 3, 6, 10, 10); const f = owStill() ? 0 : Math.floor(ts / 150) % 2; rect('#ff8a3a', 5, 10 + f, 6, 5 - f); rect('#ffd447', 7, 8 + f, 2, 5); rect('#5a3a24', 4, 14, 8, 2); return; }
  if (t === 'p') { rect('#a0603a', 5, 10, 6, 6); rect('#c0804a', 5, 10, 6, 1); rect('#3f8a35', 3, 3, 10, 7); rect('#5fa548', 5, 2, 4, 4); rect('#2f6b2a', 7, 6, 2, 4); return; }
  if (t === 'c') { rect('#00000030', 3, 13, 10, 3); rect('#7a5228', 4, 3, 8, 12); rect('#9a7040', 4, 3, 8, 2); rect('#3a3a44', 4, 6, 8, 1); rect('#3a3a44', 4, 11, 8, 1); return; }
  if (t === 'C') { const open = st.rchests.includes(G.inside); rect('#3a2410', 2, 6, 12, 9); rect(open ? '#2a1a0a' : '#a0703c', 3, 7, 10, 7); if (open) rect('#a0703c', 2, 3, 12, 3); else { rect('#c8904c', 3, 7, 10, 2); rect('#ffd447', 7, 9, 2, 3); } return; }
  if (t === 'o') { rect('#d8d0c0', 1, 5, 14, 10); rect('#f4ecd8', 1, 5, 14, 2); rect(S.rug, 4, 7, 8, 8); for (const cx of [3, 12]) { rect('#fff4d6', cx, 1, 1, 4); if (!owStill()) rect(Math.floor(ts / 180 + cx) % 2 ? '#ffd447' : '#ff8a3a', cx, 0, 1, 1); } return; }
  if (t === 'u') { if (!OW_HORSE.cv) OW_HORSE.cv = wildsSpriteCv({ name: 'horse', col: ['W'], ty: 'Creature — Horse' }); ctx.drawImage(OW_HORSE.cv, px, py, 16, 16); return; }
}
// the people of the Open World: drawn like you (the hero's sprite), each with their own hair, skin and clothes from their name; a knight, a
// priest or a cathar dresses for it, a geist is pale and see-through, and a boggart is a goblin
const OW_FOLK_CV = new Map();
// v0.99.166 drawn with the new figure (src/95-open-world-hero.js): some have long hair; each breathes and blinks in their own time and turns to
// look at you when you come near (ts, x, y: this frame, and where they stand). A boggart is still a goblin.
function owFolk(name, land, ts, x, y) {
  const key = name + '|' + land; let F = OW_FOLK_CV.get(key);
  if (!F) { F = owFolkMake(name, land, key); OW_FOLK_CV.set(key, F); } if (F.cv) return F.cv;
  const { face, o } = ts == null ? { face: 's', o: {} } : owPersonLook(F.seed, x, y, ts), cv = hero2Frame(F.pal, face, Object.assign(o, { long: F.long, top: F.top, hair: F.hair, sword: F.top === 'helm' }));
  if (!F.ghost) return cv; let g = OW_FOLK_GHOST.get(cv); if (!g) { g = document.createElement('canvas'); g.width = cv.width; g.height = cv.height; g.ss = cv.ss; const c = g.getContext('2d'); c.globalAlpha = 0.72; c.drawImage(cv, 0, 0); OW_FOLK_GHOST.set(cv, g); } return g;
}
const OW_FOLK_GHOST = new WeakMap();
function owFolkMake(name, land, key) {
  let hsh = 7; for (const ch of name) hsh = (hsh * 31 + ch.charCodeAt(0)) >>> 0;
  const cv = document.createElement('canvas'); cv.width = cv.height = 16; const ctx = cv.getContext('2d');
  if (/boggart/i.test(name)) { townSprite(ctx, WILDS_SPRITES.goblin, { o: '#141020', b: '#7a5a2a', d: '#4a3418', l: '#a88a4a', k: '#101018', w: '#f8f4ff', y: '#ffd447', r: '#d23a3a', f: '#8ab04a' }, 0, 0, 1, false); return { cv }; }
  const pick = (L, k) => L[(hsh >>> k) % L.length];
  const pal = { h: pick(['#5a3a24', '#2a1a10', '#c8a060', '#8a3a1a', '#e8e0d0', '#1a1424'], 0), f: pick(['#f1c9a0', '#e0b088', '#b88058', '#8a5a38'], 3), k: '#1a1424', m: '#b5615a',
    r: pick(['#3a5a9a', '#8a3a3a', '#3a7a4a', '#7a5a2a', '#5a3a7a', '#2f8a9a', '#a07a2a', '#4a4a5a'], 6), R: pick(['#e3b95c', '#e8e0d0', '#c8c8d4', '#d8a878'], 9), b: '#4a2f1b' };
  if (/knight|squire|guard|cathar|borderguard/i.test(name)) Object.assign(pal, { r: '#a8a8b8', R: land === 'M' ? '#5a1a2a' : land === 'K' ? '#3a6ab0' : '#ffd447', b: '#5a5a6a' });
  else if (/priest|vizier|cenn/i.test(name)) Object.assign(pal, { r: '#e8e0d0', R: land === 'K' ? '#3a6ab0' : '#c8963a' });
  else if (/initiate/i.test(name)) Object.assign(pal, { r: '#e8d8a8', R: '#3a6ab0', h: '#1a1424' });
  else if (/kithkin/i.test(name)) Object.assign(pal, { h: '#c8a060', r: '#6a8a3a' });
  const ghost = /geist|voice/i.test(name); if (ghost) Object.assign(pal, { h: '#c8d8f0', f: '#e8f0ff', r: '#a8c0e8', R: '#e8f0ff', b: '#a8c0e8', m: '#8aa0c8' });
  const top = /knight|squire|guard|borderguard/i.test(name) ? 'helm' : /farmer|fisher|ferry/i.test(name) ? 'straw' : /trapper|forester|explorer|cathar|hunter/i.test(name) ? 'hood' : undefined;   // headwear by trade
  return { pal, ghost, long: (hsh >>> 12) % 3 === 0, seed: hsh % 97, top, hair: pick(['tufts', 'tufts', 'spiky'], 15) };
}
