// ---- v0.99.168 Better mechanics, part 1 (the owner, 18 December 2026: "Looks good now make it better. All the mechanics and make them all better").
// Running: hold Shift (or R2 on a controller) and you move at 1.6 times the speed; a walked path of 8 tiles or more runs by itself.
// Action hints: standing next to something you can use, facing it, a hint at the bottom says what A (Enter, or tapping the hint) will do.
// The quest tracker: your quests in progress, under the time, with how far along each is (or who to go back to).
// Walking townsfolk (the owner, earlier: "NPC's walking around the town to make it feel more lively ... Skyrim, Dragons Dogma, and Crimson
// Desert"): in each town a few people stroll its roads and squares, stop, look about, turn to you when you are close, say something now and
// then, and carry a lit lantern at night. They step aside if you walk into them; they never block your way.
const OW_RUN_K = 0.62;
function owRunning(r) {
  if (!r || r.rider) return false;
  if (r.shift) return true;
  if (r.path && r.path.length >= 8) return true;
  try { for (const gp of (navigator.getGamepads ? navigator.getGamepads() : [])) if (gp && (gp.buttons[1] && gp.buttons[1].pressed || gp.buttons[7] && gp.buttons[7].pressed)) return true; } catch (e) { /* no pads */ }   // v0.99.170 hold B to run (as in Pokémon), or R2
  return false;
}
// ---- action hints
const owHintName = s => String(s).replace(/^(A|An|The) /, m => m.toLowerCase());
function owHintAt(G, st, x, y) {
  const t = owTile(G, x, y);
  if (G.dg) { if (/[123]/.test(t) && !owGuardDown(st, G.dg, +t)) return 'Fight the guard'; if (t === 'B') return 'Face the boss'; return null; }
  if (G.inside) { if (t === 'N') { const p = G.npcs[x + ',' + y]; return p ? 'Talk to ' + owHintName(p.name) : null; } return { k: 'Talk across the counter', C: 'Open the chest', h: 'Look at the shelves', b: 'Look at the bed', E: null }[t] || null; }
  const sc = owSecretAt(st, x, y); if (sc) return 'Talk to ' + owHintName(sc.name || 'the traveller');
  if (t === 'N') { const p = G.W.npcs[x + ',' + y]; return p ? 'Talk to ' + owHintName(p.name) : null; }
  if (t === ',') return owHuntAt(st, x, y) ? 'Face the bounty' : null;
  if (t === 'L') return owSolid(G, st, x, y) ? 'Challenge the legend' : null;
  if ('vioxgsbIr'.includes(t)) return owSolid(G, st, x, y) ? 'Look' : null;
  if (t === '$') return (st.caches || []).includes(G.W.caches[x + ',' + y]) ? null : 'Search the cache';
  return { z: 'Fish', q: 'Look at the statue', m: 'Shop at the stall', w: 'Look in the well', j: 'Look at the boat', S: 'Read the sign', H: 'The Shrine of Five', C: 'Rest at the camp', F: 'Rest at the camp', V: 'The revival spring', Y: 'Touch the waystone' }[t] || null;
}
function owHintUpdate(r, st) {
  const el = document.getElementById('owHint'); if (!el) return;
  let text = null; if (!r.moving && !r.path.length && !document.querySelector('#wildsRoot .town-dlg')) { const [ax, ay] = TOWN_DIRS[r.dir] || [0, 1]; try { text = owHintAt(r.G, st, r.x + ax, r.y + ay); } catch (e) { text = null; } }
  const key = (typeof PAD !== 'undefined' && PAD.on) ? 'A' : matchMedia('(pointer: coarse)').matches ? '' : 'Enter', sig = text ? key + '|' + text : '';
  if (el.dataset.sig === sig) return; el.dataset.sig = sig; el.hidden = !text; if (!text) return;
  el.replaceChildren(...(key ? [h('b', { class: 'ow-hint-key', text: key })] : []), h('span', { text })); el.setAttribute('aria-label', text);
}
// ---- the quest tracker
function owTrackUpdate(st) {
  const el = document.getElementById('owTrack'); if (!el) return;
  const mine = OW_QUESTS.filter(q => (st.quests[q.id] || [])[0] === 'on').slice(0, 2);
  el.hidden = !mine.length; if (!mine.length) { el.replaceChildren(); return; }
  el.replaceChildren(...mine.map(q => { const [a, b] = owQuestCount(st, q), ready = owQuestReady(st, q);
    return h('div', { class: 'ow-track-q' + (ready ? ' ready' : '') }, h('b', { text: q.title }), h('span', { text: ready ? `Done: go back to ${owQuestWhere(q)}` : `${owGoalText(q).replace(/^./, c => c.toUpperCase())}${b > 1 ? ` ${a}/${b}` : ''}` })); }));
}
// ---- walking townsfolk
const OW_WALKERS = { J: ['A Benalish townsman', 'A Benalish townswoman', 'A squire on an errand'], O: ['A kithkin farmhand', 'A kithkin baker'], Q: ['A dockhand', 'A net mender'], M: ['A villager of Thraben', 'A cathar on patrol'], K: ['A water carrier', 'A spice merchant'] };
let owLife = null;
const owWalkOk = (G, st, land, x, y) => wwRegionAt(x, y).id === land && '.=_*'.includes(owTile(G, x, y)) && !owSolid(G, st, x, y);
function owWalkerList(r, st) {
  const G = r.G; if (G.dg || G.inside) return null; if (owLife && owLife.W === G.W) return owLife.list;
  const list = [], spots = {};
  for (const [land, names] of Object.entries(OW_WALKERS)) { const reg = WILDS_REGIONS.find(q => q.id === land); if (!reg) continue;
    const x0 = reg.cell[0] * WW_RW, y0 = reg.cell[1] * WW_RH, S = []; for (let y = y0; y < y0 + WW_RH; y++) for (let x = x0; x < x0 + WW_RW; x++) if ('=_'.includes(owTile(G, x, y)) && !owSolid(G, st, x, y)) S.push([x, y]);
    if (S.length < 4) continue; spots[land] = S;
    names.forEach((name, i) => { const s = S[Math.floor(wwHash(i * 5 + 1, land.charCodeAt(0), 3) * S.length)]; if (list.some(w => w.x === s[0] && w.y === s[1])) return;
      list.push({ land, name, x: s[0], y: s[1], x0: s[0], y0: s[1], t0: 0, dur: 1, path: [], wait: 600 + i * 900, stepN: 0, face: 's', seed: i * 37 + land.charCodeAt(0), stuck: 0 }); }); }
  owLife = { W: G.W, list, spots }; return list;
}
function owWalkPath(G, st, w, tx, ty) {
  const key = (x, y) => x + ',' + y, from = new Map([[key(w.x, w.y), null]]), q = [[w.x, w.y]];
  while (q.length && from.size < 2500) { const [x, y] = q.shift(); if (x === tx && y === ty) break;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + a, ny = y + b, k = key(nx, ny); if (from.has(k) || !owWalkOk(G, st, w.land, nx, ny)) continue; from.set(k, [x, y]); q.push([nx, ny]); } }
  if (!from.has(key(tx, ty))) return null; const path = []; for (let at = [tx, ty]; at && !(at[0] === w.x && at[1] === w.y); at = from.get(key(at[0], at[1]))) path.unshift(at); return path;
}
function owWalkerMove(w, r, st, ts, list) {
  if (ts - w.t0 < w.dur) return;
  const G = r.G;
  if (w.x === r.x && w.y === r.y) {   // you walked into them: they step aside
    const free = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [w.x + a, w.y + b]).filter(([x, y]) => owWalkOk(G, st, w.land, x, y) && !list.some(o => o !== w && o.x === x && o.y === y));
    if (free.length) { const [nx, ny] = free[0]; w.x0 = w.x; w.y0 = w.y; w.x = nx; w.y = ny; w.t0 = ts; w.dur = 300; w.stepN++; w.path = []; w.wait = ts + 1200; w.face = OW_FACE[owDirOf(nx - w.x0, ny - w.y0)] || w.face; }
    return; }
  if (owChat && owChat.x === w.x && owChat.y === w.y && ts < owChat.until) return;   // speaking: they stand still
  if (ts < w.wait) return;
  if (!w.path.length) { const S = owLife.spots[w.land].filter(([x, y]) => Math.abs(x - w.x) + Math.abs(y - w.y) <= 12 && (x !== w.x || y !== w.y)), to = S[Math.floor(Math.random() * S.length)];
    w.path = to ? owWalkPath(G, st, w, to[0], to[1]) || [] : []; if (!w.path.length) { w.wait = ts + 1500; return; } }
  const [nx, ny] = w.path[0];
  if ((nx === r.x && ny === r.y) || list.some(o => o !== w && o.x === nx && o.y === ny)) { w.wait = ts + 450; if (++w.stuck > 5) { w.path = []; w.stuck = 0; } return; }
  if (!owWalkOk(G, st, w.land, nx, ny)) { w.path = []; return; }
  w.stuck = 0; w.path.shift(); w.x0 = w.x; w.y0 = w.y; w.x = nx; w.y = ny; w.t0 = ts; w.dur = 560; w.stepN++; w.face = OW_FACE[owDirOf(nx - w.x0, ny - w.y0)] || w.face;
  if (!w.path.length) w.wait = ts + 560 + 1500 + Math.random() * 4000;
}
function owDrawWalkers(ctx, r, st, ox, oy, ts) {
  const list = owWalkerList(r, st); if (!list) return; const night = owDark(st.clock || 0) >= 0.34, still = owStill();
  for (const w of list) {
    if (!still) owWalkerMove(w, r, st, ts, list); w.lampAt = null;
    const k = Math.min(1, (ts - w.t0) / w.dur), moving = k < 1, px = Math.round((w.x0 + (w.x - w.x0) * k) * TS) - ox, py = Math.round((w.y0 + (w.y - w.y0) * k) * TS) - oy;
    if (px < -24 || py < -32 || px > r.vw * TS + 24 || py > r.vh * TS + 24) continue;
    const fk = w.name + '|' + w.land; let F = OW_FOLK_CV.get(fk); if (!F) { F = owFolkMake(w.name, w.land, fk); OW_FOLK_CV.set(fk, F); }
    let face = w.face; if (!moving) { const dx = r.x - w.x, dy = r.y - w.y; if ((dx || dy) && Math.max(Math.abs(dx), Math.abs(dy)) <= 2) face = OW_FACE[owDirOf(Math.sign(dx), Math.sign(dy))] || face; }
    const o = { long: F.long, top: F.top, hair: F.hair, sword: F.top === 'helm' };
    if (moving) { o.pose = 'walk'; o.ph = Math.floor(((w.stepN % 2) + k) * 4) % 8; } else if (!still) { const t = ts + w.seed * 97; o.low = t % 2600 > 1500 ? 1 : 0; o.blink = t % 4300 < 140 ? 1 : 0; }
    if (night) o.lamp = { at: 'hold', lit: 1 };
    const cv = hero2Frame(F.pal, face, o), dx = px + HERO2_DX, dy = py + HERO2_DY;
    if (owLightLive()) owDrawFigureShadow(ctx, st, r.G, cv, dx, dy); else { ctx.fillStyle = '#00000040'; ctx.fillRect(px + 3, py + 13, 10, 3); }
    hero2Put(ctx, cv, dx, dy); if (night && cv.lampXY) w.lampAt = [dx + cv.lampXY[0], dy + cv.lampXY[1]];
  }
}
const owWalkersHere = r => owLife && r && owLife.W === r.G.W && !r.G.dg && !r.G.inside ? owLife.list : [];
