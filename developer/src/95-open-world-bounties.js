// ---- Bounties: hunts for one strong creature of the Open World, posted on the quest board in town (townBoard, src/93-town.js) once the north gate is open.
//  - Who is hunted: hunts in WW_LANDS (src/95-open-world-lands.js), two real creatures a land, with lives and company. Only lands you have walked in are
//    posted (the Deepwood from the start: it is the first land to go to).
//  - The board holds at most OW_HUNTS bounties, taken ones included. New ones come after you rest at the camp and with each new day out there (fresh).
//    You can give a bounty you took back.
//  - A bounty says where its creature was last seen. Once you take it, the creature stands there on the wild ground, the Map marks the place, and it waits
//    until you beat it. Some come out only at night: by day nothing is there.
//  - Beating it pays the bounty's coins at once, and about one bounty in three also gives the creature's card. Whether it does is written on the board.
// In the world's save: hunts ({ n: the creature, x, y, coins, card, on: taken }) and fresh (new ones are due).
const OW_HUNTS = 2, OW_HUNT_CARD = 1 / 3;
// every creature a bounty can be for: { name, lives, escort, night, land }
let owHuntCache = null;
function owHuntAll() { return owHuntCache || (owHuntCache = WILDS_REGIONS.flatMap(r => (WW_LANDS[r.id].hunts || []).map(x => Object.assign({ land: r.id }, x)))); }
const owHuntOf = n => owHuntAll().find(x => x.name === n) || null;
// the hunts of a save, without any that no longer make sense (a name that is gone, a place that is not wild ground of its land)
function owHuntClean(v) {
  const out = []; for (const b of Array.isArray(v) ? v : []) { if (!b) continue; const B = owHuntOf(b.n), x = Math.floor(+b.x), y = Math.floor(+b.y); if (!B || out.some(o => o.n === b.n) || !(x >= 0 && y >= 0 && x < WW_W && y < WW_H)) continue;
    if (wwWorld().g[y][x] === ',' && wwRegionAt(x, y).id === B.land) out.push({ n: b.n, x, y, coins: Math.max(0, Math.floor(+b.coins) || 0), card: !!b.card, on: !!b.on }); }
  return out.slice(0, OW_HUNTS);
}
// the hunted creature that stands on a tile right now (one that comes out at night is not there by day; it never appears on top of you)
function owHuntAt(st, x, y) { for (const b of st.hunts || []) if (b.on && b.x === x && b.y === y && owHuntOut(st, b) && !(owRun && owRun.x === x && owRun.y === y)) return b; return null; }
const owHuntOut = (st, b) => !(owHuntOf(b.n) || {}).night || owIsNight(st);
// ---- new bounties
// the tiles you can walk to from where you come in, with the ways that are open to you
function owReach(st) {
  const s = Object.assign({}, st, { dg: null, hunts: [] }), G = owGrid(s), seen = new Set([WW_ARRIVE.join()]), q = [WW_ARRIVE];
  while (q.length) { const [x, y] = q.pop(); for (const [a, b] of Object.values(TOWN_DIRS)) { const k = (x + a) + ',' + (y + b); if (x + a < 0 || y + b < 0 || x + a >= G.w || y + b >= G.h || seen.has(k) || owSolid(G, s, x + a, y + b) || owHgtBlocks(G, x, y, x + a, y + b)) continue; seen.add(k); q.push([x + a, y + b]); } }
  return seen;
}
// where in a land a creature can stand: wild ground you can reach with open ground all round it, so it never closes a way
function owHuntSpots(land, reach) {
  const r = wwLand(land), g = wwWorld().g, out = [], x0 = r.cell[0] * WW_RW, y0 = r.cell[1] * WW_RH;
  for (let y = y0 + 1; y < y0 + WW_RH - 1; y++) for (let x = x0 + 1; x < x0 + WW_RW - 1; x++) if (g[y][x] === ',' && [-1, 0, 1].every(a => [-1, 0, 1].every(b => reach.has((x + a) + ',' + (y + b))))) out.push([x, y]);
  return out;
}
// the same, away from the bounties already on the board
const owHuntFree = (land, reach, keep) => owHuntSpots(land, reach).filter(([x, y]) => keep.every(b => Math.abs(b.x - x) + Math.abs(b.y - y) > 3));
const owHuntOpen = (st, land) => st.seen.includes(land) || land === 'G';
// the board's bounties, with new ones when they are due: those you took stay, the others make room. Creatures you have not beaten yet come first, and
// the two are from different lands when they can be
function owHuntBoard() {
  const st = owState(); if (!st.fresh) return st;
  const keep = st.hunts.filter(b => b.on), reach = owReach(st);
  while (keep.length < OW_HUNTS) {
    let pool = owHuntAll().filter(x => owHuntOpen(st, x.land) && !keep.some(b => b.n === x.name) && owHuntFree(x.land, reach, keep).length); if (!pool.length) break;
    const away = pool.filter(x => !keep.some(b => owHuntOf(b.n).land === x.land)); if (away.length) pool = away;
    const unmet = pool.filter(x => !(st.book[x.name] > 0)); if (unmet.length && Math.random() < 0.7) pool = unmet;
    const B = pool[Math.floor(Math.random() * pool.length)], spots = owHuntFree(B.land, reach, keep), [x, y] = spots[Math.floor(Math.random() * spots.length)], tier = wwLand(B.land).tier;
    keep.push({ n: B.name, x, y, coins: 25 + 15 * tier + 5 * Math.floor(Math.random() * 3), card: Math.random() < OW_HUNT_CARD, on: false });
  }
  st.hunts = keep; st.fresh = false; owSave(st); return st;
}
// where it was last seen: the side of the land, and the nearest thing you would know
function owHuntWhere(b) {
  const B = owHuntOf(b.n), r = wwLand(B.land), W = wwWorld(), lx = b.x - r.cell[0] * WW_RW, ly = b.y - r.cell[1] * WW_RH, low = s => s.replace(/^The /, 'the ');
  const ns = ly < 7 ? 'north' : ly >= 13 ? 'south' : '', we = lx < 10 ? 'west' : lx >= 20 ? 'east' : '', side = ns && we ? `${ns}-${we}` : ns || we || 'middle';
  const near = [[W.doors[r.id], low((WILDS_DUNGEONS[r.id] || {}).name || '')], [W.springs[r.id], 'the revival spring'], [W.ways[r.id], 'the waystone']].filter(m => m[0]).map(([at, t]) => [Math.hypot(at[0] - b.x, at[1] - b.y), t]).sort((p, q) => p[0] - q[0])[0];
  return `Last seen in the ${r.ground} in the ${side} of ${low(r.name)}${near && near[0] <= 10 ? `, not far from ${near[1]}` : ''}.${B.night ? ' It comes out only at night.' : ''}`;
}
const owHuntPay = b => `Pays ${b.coins} coins${b.card ? ' and its card' : ''}.`;
function owHuntTake(n, on) {
  const st = owState(), b = st.hunts.find(x => x.n === n); if (!b) return false; b.on = on; if (on) owMeet(st, [n]); owSave(st); return true;
}
// ---- the bounties on the quest board: added under the day's quests
function owBountyPanel() {
  const st = owHuntBoard(), rows = st.hunts.map(b => { const B = owHuntOf(b.n), f = WILDS_FOES[b.n], land = wwLand(B.land);
    return h('div', { class: 'bn-row' + (b.on ? ' on' : ''), 'data-hunt': b.n }, wildsSpriteCv({ name: b.n, foe: true, col: f.col, ty: f.ty }),
      h('div', { class: 'bn-text' }, h('b', { text: b.n }), h('span', { class: 'ow-stars', text: WW_STARS(land.tier) }), h('p', { text: owHuntWhere(b) }), h('p', { class: 'bn-pay', text: owHuntPay(b) + (b.on ? ' It is on your Map.' : '') })),
      h('button', { class: 'town-btn' + (b.on ? '' : ' primary'), 'aria-label': `${b.on ? 'Give back' : 'Take'} the bounty on ${b.n}`, text: b.on ? 'Give back' : 'Take it', onclick: () => {
        owHuntTake(b.n, !b.on); townSay(b.on ? `You pin the bounty on ${b.n} back on the board.` : `${b.n}: the place is on your Map in the Open World.`);
        townBoard(); setTimeout(() => { const x = [...document.querySelectorAll('#townRoot .bn-row')].find(e => e.dataset.hunt === b.n); if (x) x.querySelector('button').focus(); }, 45); } })); });
  return h('div', { class: 'bn-box' }, h('div', { class: 'bn-head' }, h('b', { text: 'Bounties in the Open World' }), h('button', { class: 'town-btn', text: 'Bestiary', title: 'What you know of the creatures out there', onclick: () => owBook() })),
    h('p', { class: 'bn-note', text: rows.length ? 'Find the creature and beat it: the coins are yours at once. New bounties come after you rest at the camp, or with the next day out there.' : 'Nothing is posted now. New bounties come after you rest at the camp, or with the next day out there.' }), ...rows);
}
// ---- out in the world
function owHuntDlg(b) {
  const B = owHuntOf(b.n), st = owState(), tier = wwLand(B.land).tier, foes = [B.name].concat(B.escort); owMeet(st, foes); owSave(st);
  wildsDialog(`Bounty: ${B.name}`, [`This is the one on the poster${B.escort.length ? `, with ${wildsList(B.escort)}` : ''}.${B.lives > 1 ? ` It has ${B.lives} lives and rises again with no damage each time it falls.` : ''}`, `${owHuntPay(b)} You can walk away and come back: it stays here${B.night ? ', by night' : ''}.`],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: 'hunt-' + B.land, name: B.name, foes, lives: B.lives, boss: B.lives > 1, world: 'hunt', land: B.land, tier, scene: OW_SCENE[B.land], night: owIsNight(owState()) }) }],
    h('div', { class: 'wm-foes' }, ...foes.map((n, k) => wildsFoeCard(n, k === 0 ? B.lives : 1))));
}
// a bounty is beaten: it leaves the board and the map. What it pays, and the text about its card
function owHuntWon(st, n) {
  const b = st.hunts.find(x => x.n === n); st.hunts = st.hunts.filter(x => x !== b); if (!b) return { coins: 0, extra: '' };
  return { coins: b.coins, extra: b.card ? `The bounty on ${n} is yours, and so is ${owGainCard(n, 'won a bounty')}` : `The bounty on ${n} is yours.` };
}
// the hunted creatures in view: the creature itself (before the dark is drawn), then a mark over it that shows in the dark
function owDrawHunts(ctx, r, st, ox, oy, ts, mark) {
  if (r.G.dg || r.G.inside) return; for (const b of st.hunts) { if (!owHuntAt(st, b.x, b.y)) continue; const px = b.x * TS - ox, py = b.y * TS - oy, bob = Math.floor(Math.abs(Math.sin(ts / 400 + b.x)) * 2); if (px < -24 || py < -24 || px > r.vw * TS + 8 || py > r.vh * TS + 16) continue;
    if (!mark) { ctx.fillStyle = '#00000040'; ctx.fillRect(px + 1, py + 13, 14, 3); ctx.drawImage(owSprite(b.n), px - 4, py - 8 - bob, 24, 24); }
    else { ctx.fillStyle = '#000'; ctx.fillRect(px + 5, py - 17 - bob, 6, 10); ctx.fillStyle = '#ff9af0'; ctx.fillRect(px + 7, py - 16 - bob, 2, 5); ctx.fillRect(px + 7, py - 10 - bob, 2, 2); } }
}
