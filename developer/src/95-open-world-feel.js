// ---- v0.99.157 The feel of the RPG (the owner: "make it better. Everything about the rpg portion").
// - The victory screen: what you won as chips, an experience bar that fills (and fills again on a level up, with a banner and a fanfare from
//   src/96-game-music.js), and how far the fight took your quests.
// - Livelier towns: hens, cats, dogs, goats, gulls, crows, crabs and an ibis wander near the townsfolk of the lands with towns, and scatter when
//   you come close; and now and then someone near you says something (a speech bubble), or snores at night.
// ---- the victory screen
function owXpSpan(xp) { const L = owLevel(xp), lo = OW_LEVELS[L - 1] || 0, hi = OW_LEVELS[L]; return { L, lo, hi, pct: hi ? Math.max(0, Math.min(100, Math.round((xp - lo) / (hi - lo) * 100))) : 100 }; }
const owXpText = (s, xp) => `Lv ${s.L}${s.hi ? ` · ${xp - s.lo}/${s.hi - s.lo}` : ' · the highest'}`;
// the quests this fight moved on: { text, ready }
function owQuestWin(st, D) {
  const foes = (D.stop && D.stop.foes) || [], land = D.stop && D.stop.land, out = [];
  for (const q of OW_QUESTS) { if ((st.quests[q.id] || [])[0] !== 'on') continue; const g = q.goal;
    if (!(g.beat && foes.includes(g.beat)) && !(g.legend && D.stop.world === 'legend' && land === g.legend)) continue;
    const [a, b] = owQuestCount(st, q); out.push(a >= b ? { text: `${q.title}: done! Go back to ${owQuestWhere(q)}.`, ready: true } : { text: `${q.title}: ${a} of ${b}.`, ready: false }); }
  return out;
}
function owWinPanel(D) {
  const R = D.reward || {}, st = owState(), xp1 = st.xp, xp0 = Math.max(0, xp1 - (R.xp || 0)), a = owXpSpan(xp0), b = owXpSpan(xp1), e = owExp(st), still = owStill();
  const fill = h('em', { style: `width:${a.pct}%` }), lab = h('span', { class: 'ow-xp-n', text: owXpText(a, xp0) });
  const card = (R.drops || []).find(d => /\(/.test(d));
  const chips = [h('span', { class: 'ow-chip coin', text: `● +${R.coins || 0}` }), h('span', { class: 'ow-chip xp', text: `+${R.xp || 0} EXP` }),
    ...(R.pack ? [h('span', { class: 'ow-chip pack', text: R.pack === 1 ? '+1 pack' : `+${R.pack} packs` })] : []), ...(R.drops || []).map(d => h('span', { class: 'ow-chip drop', text: d.replace(/ \(.*\)$/, '') }))];
  const up = R.up ? h('div', { class: 'ow-lvup' + (still ? ' on' : ''), role: 'status' }, h('b', { text: `LEVEL UP! Level ${R.up}` }), h('span', { text: `Life up to ${e.max} · deck capacity ${e.cap}` })) : null;
  const lines = [...owQuestWin(st, D).map(q => h('p', { class: 'ow-winq' + (q.ready ? ' ready' : ''), text: (q.ready ? '? ' : '') + q.text })),
    R.found && R.found.length ? h('p', { text: `New in the Bestiary: ${wildsList(R.found)}.${R.page && R.page.length ? ` The page of ${R.page.join(' and ')} is complete: open the Bestiary for its reward.` : ''}` }) : null,
    R.extra ? h('p', { text: R.extra }) : null, card ? h('p', { text: `Dropped ${card}.` }) : null,
    R.pack ? h('p', { text: `Open your ${R.pack === 1 ? 'pack' : 'packs'} at the Card Shop in town.` }) : null,
    h('p', { class: 'ow-winst', text: `Life ${e.life}/${e.max} · cards ${e.avail}/${e.deckN} · mana ${e.mana}` })];
  const box = h('div', { class: 'ow-winbox' }, h('div', { class: 'ow-chips' }, ...chips), h('div', { class: 'ow-xp' }, h('b', { text: 'EXP' }), h('i', null, fill), lab), up, ...lines);
  if (still) { fill.style.width = b.pct + '%'; lab.textContent = owXpText(b, xp1); return box; }
  setTimeout(() => {
    if (b.L > a.L) { fill.style.width = '100%';
      setTimeout(() => {   // after the fanfare's last note begins
        fill.style.transition = 'none'; fill.style.width = '0%'; void fill.offsetWidth; fill.style.transition = ''; fill.style.width = b.pct + '%'; lab.textContent = owXpText(b, xp1); if (up) up.classList.add('on'); sgJingle('level'); }, 2000); }
    else { fill.style.width = b.pct + '%'; lab.textContent = owXpText(b, xp1); }
  }, 300);
  return box;
}
// ---- critters in the towns' lands: kinds, by land
const OW_CRITTERS = { X: ['hen', 'hen'], J: ['dog', 'hen', 'cat', 'hen'], O: ['hen', 'goat', 'hen', 'goat'], Q: ['gull', 'crab', 'cat', 'gull'], M: ['crow', 'dog', 'crow', 'cat'], K: ['cat', 'ibis', 'cat'] };
const OW_CAT_COAT = { J: '#e08a3a', Q: '#8a8a94', M: '#2a2630', K: '#d8b878', X: '#e08a3a', O: '#e08a3a' };
let owCrit = null;
function owCritterList(r, st) {
  const G = r.G; if (G.dg || G.inside) return null;
  if (owCrit && owCrit.W === G.W) return owCrit.list;
  const W = G.W, list = [], ok = (x, y) => !owSolid(G, st, x, y) && !'~Bbsjz/'.includes(owTile(G, x, y));
  for (const [land, kinds] of Object.entries(OW_CRITTERS)) {
    let folk = Object.keys(W.npcs).map(k => k.split(',').map(Number)).filter(([x, y]) => wwRegionAt(x, y).id === land);
    folk = folk.concat(Object.entries(W.rdoors || {}).filter(([id]) => id[0] === land).map(([, at]) => [at[0], at[1] + 1]));   // and by the town's doors (some towns' people are all indoors)
    if (!folk.length) continue;
    kinds.forEach((kind, i) => { const [nx, ny] = folk[(i * 3) % folk.length]; let spot = null;
      for (let d = 1; d <= 3 && !spot; d++) for (const [a, b] of [[d, 0], [-d, 0], [0, d], [0, -d], [d, d], [-d, d], [d, -d], [-d, -d]]) if (!spot && ok(nx + a, ny + b) && !list.some(c => c.x === nx + a && c.y === ny + b)) spot = [nx + a, ny + b];
      if (spot) list.push({ kind, land, hx: spot[0], hy: spot[1], x: spot[0], y: spot[1], x0: spot[0], y0: spot[1], t0: 0, dur: 1, next: 800 + i * 700, flip: i % 2 === 1, hop: 0 }); });
  }
  owCrit = { W: G.W, list }; return list;
}
// a step: wander near home, or scatter from you
function owCritterMove(c, r, st, ts) {
  if (ts - c.t0 < c.dur || owStill()) return;
  const G = r.G, near = Math.abs(r.x - c.x) + Math.abs(r.y - c.y) <= 1, ok = (x, y) => !owSolid(G, st, x, y) && !'~Bbsjz/'.includes(owTile(G, x, y)) && owHgt(G, x, y) === owHgt(G, c.x, c.y) && !(x === r.x && y === r.y) && Math.abs(x - c.hx) <= 4 && Math.abs(y - c.hy) <= 3;
  if (!near && ts < c.next) return;
  const fly = c.kind === 'gull' || c.kind === 'crow', far = near && fly ? 2 : 1, dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => [c.x + a * far, c.y + b * far]).filter(([x, y]) => ok(x, y));
  if (!dirs.length) { c.next = ts + 1500; return; }
  const pick = near ? dirs.sort((p, q) => (Math.abs(q[0] - r.x) + Math.abs(q[1] - r.y)) - (Math.abs(p[0] - r.x) + Math.abs(p[1] - r.y)))[0] : dirs[Math.floor(Math.random() * dirs.length)];
  c.x0 = c.x; c.y0 = c.y; [c.x, c.y] = pick; if (pick[0] !== c.x0) c.flip = pick[0] < c.x0; c.t0 = ts;
  c.dur = near ? (fly ? 520 : 260) : c.kind === 'crab' ? 700 : 420; c.hop = near && fly ? 8 : near ? 3 : c.kind === 'hen' || c.kind === 'goat' ? 1 : 0;
  c.next = ts + c.dur + 1400 + Math.random() * 3200;
}
function owDrawCritters(ctx, r, st, ox, oy, ts) {
  const list = owCritterList(r, st); if (!list) return;
  for (const c of list) {
    owCritterMove(c, r, st, ts);
    const k = Math.min(1, (ts - c.t0) / c.dur), fx = c.x0 + (c.x - c.x0) * k, fy = c.y0 + (c.y - c.y0) * k, px = Math.round(fx * TS) - ox, py = Math.round(fy * TS) - oy;
    if (px < -16 || py < -16 || px > r.vw * TS + 16 || py > r.vh * TS + 16) continue;
    const lift = k < 1 ? Math.round(Math.sin(k * Math.PI) * c.hop) : 0, moving = k < 1, frame = moving ? Math.floor(ts / 90) % 2 : (Math.floor(ts / 700 + c.hx) % 5 === 0 ? 1 : 0);
    ctx.fillStyle = '#00000038'; ctx.fillRect(px + 4, py + 13, 8, 2);
    owCritterArt(ctx, c.kind, px, py - lift, c.flip, frame, moving, c.land);
  }
}
// v0.99.167 the dog is a black-and-tan chihuahua with a big head (the owner, 18 December 2026: "change the dog to a black and brown chihuahua ... With a
// big cute head", then "Make the size of the dog more proportional to other assets"): 9 pixels tall to the hero's 16, its head and ears five of them
const OW_CHI = ['.....K....K.', '.....KKKKKK.', '.....KWKKWK.', '.....TETTET.', '.K....TNNT..', '..KkkkKTT...', '...KKKKKT...', '...T.T.T.T..', '...t.t.t.t..'];
const OW_CHI_PAL = { K: '#221c22', k: '#3d3238', T: '#c98a4e', t: '#8e5a2c', E: '#0c0a0e', W: '#ffffff', N: '#0c0a0e' };
function owChihuahua(ctx, px, py, flip, frame, moving) { const g = OW_CHI.map(r => r.split(''));
  if (frame && !moving) { g[4][1] = '.'; g[4][2] = 'K'; }   // a wag
  if (frame && moving) for (const y of [7, 8]) { const a = g[y][3], b = g[y][9]; g[y][3] = '.'; g[y][4] = a; g[y][9] = '.'; g[y][8] = b; }   // a step
  g.forEach((r, y) => r.forEach((c, x) => { const col = OW_CHI_PAL[c]; if (!col) return; ctx.fillStyle = col; ctx.fillRect(px + (flip ? 13 - x : x + 2), py + 6 + y, 1, 1); })); }
// tiny pixel critters (16 by 16, feet at the bottom); flip: facing left; frame 1: pecking, stepping or a tail flick
function owCritterArt(ctx, kind, px, py, flip, frame, moving, land) {
  const R = (col, a, b, w, hh) => { ctx.fillStyle = col; ctx.fillRect(px + (flip ? 16 - a - w : a), py + b, w, hh); }, leg = moving && frame;
  if (kind === 'hen') { const dn = frame && !moving ? 2 : 0;
    R('#f4f0e8', 4, 8, 7, 5); R('#ddd6c8', 5, 10, 4, 2); R('#f4f0e8', 9, 5 + dn, 4, 4); R('#e03a3a', 10, 4 + dn, 2, 1); R('#f0a030', 13, 7 + dn, 2, 1); R('#1c1a22', 11, 6 + dn, 1, 1); R('#e03a3a', 12, 9 + dn, 1, 1);
    R('#f4f0e8', 3, 7, 2, 3); R('#f0a030', 6 + (leg ? 1 : 0), 13, 1, 2); R('#f0a030', 9 - (leg ? 1 : 0), 13, 1, 2); return; }
  if (kind === 'cat') { const C = OW_CAT_COAT[land] || '#e08a3a', D = townShade(C, -0.25);
    R(C, 3, 9, 8, 4); R(C, 10, 6, 4, 4); R(C, 10, 5, 1, 1); R(C, 13, 5, 1, 1); R('#9ff07a', 11, 7, 1, 1); R('#9ff07a', 13, 7, 1, 1); R(D, 4, 10, 1, 2); R(D, 7, 10, 1, 2);
    R(C, 2, frame ? 5 : 6, 1, frame ? 5 : 4); R(C, 1, frame ? 4 : 5, 1, 2); R(D, 4 + (leg ? 1 : 0), 13, 1, 2); R(D, 9 - (leg ? 1 : 0), 13, 1, 2); return; }
  if (kind === 'dog') { owChihuahua(ctx, px, py, flip, frame, moving); return; }   // v0.99.167 a black-and-tan chihuahua (the owner's ask)
  if (kind === 'goat') { const C = '#e8e0d0', D = '#a89a88', dn = frame && !moving ? 2 : 0;
    R(C, 3, 7, 9, 5); R(C, 10, 4 + dn, 4, 4); R(D, 10, 3 + dn, 1, 2); R(D, 12, 3 + dn, 1, 2); R('#1c1a22', 12, 5 + dn, 1, 1); R(C, 13, 8 + dn, 1, 2); R(C, 2, 6, 2, 2);
    R(D, 4 + (leg ? 1 : 0), 12, 1, 3); R(D, 6, 12, 1, 3); R(D, 9, 12, 1, 3); R(D, 11 - (leg ? 1 : 0), 12, 1, 3); return; }
  if (kind === 'gull' || kind === 'crow') { const gull = kind === 'gull', B = gull ? '#f4f4f0' : '#1c1a22', W = gull ? '#b8c0c8' : '#3a3644', K = gull ? '#f0c030' : '#5a5660', up = moving && frame;
    R(B, 5, 9, 6, 4); R(B, 10, 7, 3, 3); R(K, 13, 8, 2, 1); R(gull ? '#1c1a22' : '#e8e0d0', 11, 8, 1, 1); R(B, 3, 10, 2, 2);
    if (moving) { R(W, 5, up ? 5 : 8, 5, 2); R(W, 6, up ? 4 : 9, 3, 1); } else R(W, 6, 10, 4, 2);
    R(gull ? '#f0a030' : '#5a5660', 7, 13, 1, 2); R(gull ? '#f0a030' : '#5a5660', 9, 13, 1, 2); return; }
  if (kind === 'crab') { const C = '#d0482a', D = '#8a2a1a', s = frame ? 1 : 0;
    R(C, 4, 10, 8, 4); R(D, 5, 13, 6, 1); R('#1c1a22', 6, 9, 1, 1); R('#1c1a22', 9, 9, 1, 1); R(C, 2, 8 - s, 2, 2); R(C, 12, 8 + s - 1, 2, 2); R(D, 3, 13, 1, 2); R(D, 12, 13, 1, 2); return; }
  if (kind === 'ibis') { const W = '#f4f0e8', K = '#1c1a22', dn = frame && !moving ? 3 : 0;
    R(W, 4, 6, 7, 4); R(K, 3, 7, 2, 2); R(K, 10, 3 + dn, 1, 4); R(K, 10, 2 + dn, 3, 2); R(K, 13, 3 + dn, 1, 1); R(K, 14, 4 + dn, 1, 1); R(K, 15, 5 + dn, 1, 1);
    R('#c06040', 6 + (leg ? 1 : 0), 10, 1, 5); R('#c06040', 9 - (leg ? 1 : 0), 10, 1, 5); }
}
// ---- now and then, someone near you says something
const OW_CHATTER = { any: ['♪', '…', 'Hm?', 'Lovely day.', 'Hello!', '♪ ♫', 'Busy, busy.', 'Morning!'], night: ['zZ', 'Yawn…', 'Late, isn’t it?', 'zZz'],
  X: ['Safe travels!', 'Mind the grass.'], J: ['For the Families!', 'Serra watch over us.', 'Polish your armour!'], O: ['Seen my scarecrow?', 'Mind the boggarts!', 'Fresh bread!'],
  Q: ['Fair winds!', 'The hedrons hum.', 'Fish for sale!'], M: ['Did you hear that?', 'Silver keeps them off.', 'Lock your door.'], K: ['Hot one today.', 'Hydrate!', 'The trials begin soon.'],
  // v0.99.166 more to say: the lands that had nothing of their own, the hour, the weather
  G: ['The old trees remember.', 'Hush, the deer.'], R: ['Struck a good vein.', 'Mind the drop.'], W: ['Rain’s due.', 'Good soil, this.'], B: ['Ferry’s running.', 'River’s high.'],
  U: ['They’re biting today.', 'Smell that salt.'], F: ['Fresh tracks out there.', 'Wolves about.'], A: ['Gears and grease!', 'Built it myself.'], P: ['Ruins further on.', 'Found a map once.'],
  morning: ['Off to market.', 'Early start?', 'Fresh day.'], afternoon: ['Warm out.', 'Long road behind you?'], dusk: ['Getting dark.', 'Light your lantern, traveller.', 'Home before the moon.'],
  rain: ['This rain…', 'Good for the crops.', 'Soaked through.'], snow: ['Cold enough for you?', 'Mind the ice.'], fog: ['Can’t see a thing.', 'Stay on the road.'], sand: ['Sand in everything.'], ash: ['The air tastes of ash.'],
  any2: ['Off somewhere?', 'Good to see a new face.', 'Roads are busy today.', 'Safe roads to you.'] };
let owChat = null, owChatNext = 2500;
// v0.99.166 the bubble's own canvas when the lighting is off: the size of the map on screen, cleared each frame, the bubble written by owDrawChatHd
function owChatSharp(r) {
  let o = r.chatCv; if (!o || !o.isConnected) { o = r.chatCv = h('canvas', { class: 'ow-hd ow-chat', 'aria-hidden': 'true' }); r.cv.after(o); }
  const b = r.cv.getBoundingClientRect(), pb = r.cv.parentNode.getBoundingClientRect(), par = r.cv.parentNode, dpr = Math.min(1.5, devicePixelRatio || 1), W = Math.max(1, Math.round(b.width * dpr)), H = Math.max(1, Math.round(b.height * dpr));
  if (o.width !== W || o.height !== H) { o.width = W; o.height = H; }
  Object.assign(o.style, { display: 'block', left: (b.left - pb.left - par.clientLeft) + 'px', top: (b.top - pb.top - par.clientTop) + 'px', width: b.width + 'px', height: b.height + 'px' });
  o.getContext('2d').clearRect(0, 0, W, H); owDrawChatHd(o, W / (r.vw * TS), W, owChatView(r, o)); return true;
}
// the part of the map's canvas that is on screen, in the pixels of o (the canvas covers the screen, so an edge can fall off it)
function owChatView(r, o) {
  const b = r.cv.getBoundingClientRect(), f = o.width / Math.max(1, b.width), vw = document.documentElement.clientWidth || innerWidth, vh = document.documentElement.clientHeight || innerHeight;
  return [Math.max(0, -b.left) * f, Math.max(0, -b.top) * f, Math.min(b.width, vw - b.left) * f, Math.min(b.height, vh - b.top) * f];
}
function owDrawChatter(ctx, r, st, ox, oy, ts) {
  const G = r.G, npcs = G.inside ? G.npcs : G.dg ? null : G.W.npcs; if (!npcs) return;
  if (owChat && (ts > owChat.until || owChat.G !== G)) owChat = null;
  if (!owChat && ts > owChatNext) { owChatNext = ts + 3500 + Math.random() * 3500;
    const near = Object.entries(npcs).map(([k, p]) => [k.split(',').map(Number), p]).filter(([[x, y], p]) => Math.max(Math.abs(x - r.x), Math.abs(y - r.y)) <= 5 && !p.role && !owQuestMark(p, G.inside ? G.inside[0] : wwRegionAt(x, y).id, st))
      .concat(owWalkersHere(r).filter(w => ts - w.t0 >= w.dur && Math.max(Math.abs(w.x - r.x), Math.abs(w.y - r.y)) <= 5).map(w => [[w.x, w.y], { name: w.name }]));   // v0.99.168 and people out walking
    if (near.length) { const [[x, y]] = near[Math.floor(Math.random() * near.length)], land = G.inside ? G.inside[0] : wwRegionAt(x, y).id, night = owIsNight(st) && !G.inside;
      const wx = G.inside ? '' : owWeatherHere(st), pool = night ? OW_CHATTER.night.concat(OW_CHATTER[wx] || []) : OW_CHATTER.any.concat(OW_CHATTER.any2, OW_CHATTER[land] || [], OW_CHATTER[land] || [], owRenownChat(owState()), owRenownChat(owState()), OW_CHATTER[owHour(st.clock || 0)] || [], OW_CHATTER[wx] || [], OW_CHATTER[wx] || []); owChat = { G, x, y, text: pool[Math.floor(Math.random() * pool.length)], t0: ts, until: ts + 2800 }; } }
  if (r.chatCv) { if (owLightLive()) r.chatCv.style.display = 'none'; else if (!owChat) r.chatCv.getContext('2d').clearRect(0, 0, r.chatCv.width, r.chatCv.height); }
  if (!owChat) return;
  const px = owChat.x * TS - ox + 8, py = owChat.y * TS - oy - 6, k = Math.min(1, (ts - owChat.t0) / 140);
  owChat.hd = { px, py, k }; if (owLightLive()) return;   // v0.99.165 with the lighting on, the light layer writes it at the screen's own sharpness (owDrawChatHd)
  if (owChatSharp(r)) return;   // v0.99.166 with it off, the same parchment bubble on a sharp canvas of its own (the old one was a blurry monospace)
  ctx.save(); ctx.font = 'bold 7px monospace'; const w = Math.ceil(ctx.measureText(owChat.text).width) + 8, x = Math.max(1, Math.min(r.vw * TS - w - 1, Math.round(px - w / 2))), y = Math.round(py - 10 - (1 - k) * 3);
  ctx.globalAlpha = k; ctx.fillStyle = '#1c1830'; ctx.fillRect(x - 1, y - 1, w + 2, 11); ctx.fillStyle = '#fff8e8'; ctx.fillRect(x, y, w, 9); ctx.fillRect(px - 1, y + 9, 3, 2); ctx.fillStyle = '#1c1830'; ctx.fillRect(px, y + 11, 1, 1);
  ctx.fillStyle = '#1c1830'; ctx.textBaseline = 'top'; ctx.fillText(owChat.text, x + 4, y + 1); ctx.restore();
}
