// ---- The Bestiary: every creature of the Open World, a page for each land (the Bestiary button, B on the keyboard, Start or the right bumper on a controller).
//  - A creature is on the page of its home land: where it lives on the wild ground (by day, then by night), or else where it is hunted, a legend, a boss
//    or a guard. The pages are read from the lands and dungeons, so a creature added there is on its page by itself.
//  - Not met: a dark outline, and what kind of meeting it takes. Met (a fight began, or you walked up to it): its picture and its name. Beaten (a fight
//    it was in was won): its power and toughness, abilities, home land, where it is found and what it drops.
//  - When every creature of a page is beaten, the page pays coins and a pack, once (OW_PAGE_PAY).
// In the world's save: book (creature -> fights won against it, 0 = only met) and pages (lands whose page has paid). A save from before the Bestiary
// gets the guards, bosses and legends it has beaten, as those may never come back (owBookSeed).
const OW_PAGE_PAY = tier => 100 + 25 * tier;
const OW_ROLE = { wild: 'on the wild ground', night: 'on the wild ground, only at night', hunt: 'a bounty', legend: 'a legend', boss: 'a dungeon’s boss', escort: 'with a dungeon’s boss', guard: 'guards a dungeon', shrine: 'at the Shrine' };
const owLow = s => String(s).replace(/^The /, 'the ');
// every creature: { n, land: its home, at: [[role, land], ...] }, home page by home page
let owBeastCache = null;
function owBeasts() {
  if (owBeastCache) return owBeastCache;
  const M = new Map(), lands = WILDS_REGIONS.slice().sort((a, b) => a.tier - b.tier), add = (n, role, land) => { let e = M.get(n); if (!e) M.set(n, e = { n, land, at: [] }); if (!e.at.some(a => a[0] === role && a[1] === land)) e.at.push([role, land]); };
  for (const r of lands) (r.pool || []).forEach(p => add(p[0], 'wild', r.id));
  for (const r of lands) owNightOnly(r).forEach(n => add(n, 'night', r.id));
  for (const b of owHuntAll()) add(b.name, 'hunt', b.land);
  for (const r of lands) { const L = WW_LANDS[r.id].legend; if (L) add(L.name, 'legend', r.id); }
  for (const r of lands) { const D = WILDS_DUNGEONS[r.id]; if (D) add(D.boss, 'boss', r.id); }
  for (const r of lands) { const D = WILDS_DUNGEONS[r.id]; if (D) { D.guards.flat().forEach(n => add(n, 'guard', r.id)); D.escort.forEach(n => add(n, 'escort', r.id)); } }
  [WILDS_SHRINE.boss].concat(WILDS_SHRINE.escort).forEach(n => add(n, 'shrine', 'X'));
  const rank = e => ['wild', 'night', 'guard', 'escort', 'boss', 'legend', 'hunt', 'shrine'].indexOf(e.at[0][0]);
  return (owBeastCache = [...M.values()].sort((a, b) => rank(a) - rank(b)));
}
const owPage = land => owBeasts().filter(e => e.land === land);
// what the save knows: met and beaten
function owBookClean(v) { const out = {}; if (v && typeof v === 'object' && !Array.isArray(v)) for (const n in v) if (WILDS_FOES[n]) out[n] = Math.max(0, Math.floor(+v[n]) || 0); return out; }
function owMeet(st, names) { for (const n of names || []) if (WILDS_FOES[n] && st.book[n] == null) st.book[n] = 0; }
// a fight is won: its creatures are beaten. The ones beaten for the first time
function owBeat(st, names) { const first = []; for (const n of new Set(names || [])) { if (!WILDS_FOES[n]) continue; if (!(st.book[n] > 0)) first.push(n); st.book[n] = (st.book[n] || 0) + 1; } return first; }
function owBookSeed(v) {
  const st = { book: {} }, has = (a, id) => Array.isArray(a) && a.includes(id);
  for (const [id, D] of Object.entries(WILDS_DUNGEONS)) { D.guards.slice(0, Math.max(0, +(v.guards && v.guards[id]) || 0)).forEach(g => owBeat(st, g)); if (has(v.bosses, id)) owBeat(st, [D.boss].concat(D.escort)); }
  for (const [id, L] of Object.entries(WW_LANDS)) if (L.legend && has(v.legends, id)) owBeat(st, [L.legend.name].concat(L.legend.escort));
  if (has(v.bosses, 'S')) owBeat(st, [WILDS_SHRINE.boss].concat(WILDS_SHRINE.escort));
  for (const n in st.book) st.book[n] = 1; return st.book;
}
// a page: how many are beaten, and whether its reward is waiting
function owPageState(st, land) { const L = owPage(land), n = L.filter(e => st.book[e.n] > 0).length; return { L, n, of: L.length, full: n === L.length, paid: st.pages.includes(land), due: n === L.length && !st.pages.includes(land) }; }
const owPagesDue = st => WILDS_REGIONS.filter(r => owPageState(st, r.id).due).map(r => r.id);
function owPagePay(land) {
  const st = owState(), P = owPageState(st, land); if (!P.due) return 0; const r = wwLand(land), coins = OW_PAGE_PAY(r.tier); st.pages.push(land); owSave(st);
  try { townEarn(coins, `the Bestiary’s page of ${owLow(r.name)} is complete`); } catch (e) { /* no town */ } try { earnPack(`completed ${owLow(r.name)} in the Bestiary`); } catch (e) { /* no packs */ }
  return coins;
}
// ---- what it says of a creature
// what it drops where it is found (the numbers are the ones the fights use: OW_DROPS)
function owBeastDrops(e) {
  const pct = v => v >= 1 ? '' : ` ${Math.round(v * 100)}%`, out = [], roles = new Set(e.at.map(a => a[0])), land = wwLand(e.land), nightly = roles.has('night') || (land.night && land.night.pool.some(p => p[0] === e.n));
  const bag = k => { const P = OW_DROPS[k]; return P.potion >= 1 ? 'a Potion and an Elixir' : `a Potion${pct(P.potion)}, an Elixir${pct(P.elixir)}`; }, colour = land.colour ? `, a ${land.colour} card${pct(OW_DROPS.wild.card)}` : '';
  if (roles.has('wild')) out.push(`By day: ${bag('wild')}${colour}.`);
  if (nightly) out.push(`At night: ${bag('night')}, ${roles.has('night') ? 'its own card' : 'the card of a creature of the night'}${pct(OW_DROPS.night.card)}.`);
  if (roles.has('hunt')) out.push(`As a bounty: its coins, sometimes its card, ${bag('hunt')}.`);
  if (roles.has('legend')) out.push('As a legend: its card and a pack the first time, a Potion and an Elixir.');
  if (roles.has('boss')) out.push(`As a boss: ${land.colour ? `the ${land.colour} emblem` : 'its card'} and a pack the first time, a Potion and an Elixir.`);
  if (!out.length && roles.has('guard')) out.push(`As a guard: ${bag('guard')}.`);
  if (!out.length) out.push(roles.has('shrine') ? 'Two packs the first time, 2 Potions and 2 Elixirs.' : 'A Potion and an Elixir, with the boss it stands by.');
  return out;
}
const owBeastWhere = e => e.at.map(([role, land]) => { const L = owLow(wwLand(land).name), D = owLow((WILDS_DUNGEONS[land] || {}).name || '');
  return role === 'wild' ? `the wild ground of ${L}` : role === 'night' ? `the wild ground of ${L}, only at night` : role === 'guard' ? `a guard in ${D}` : role === 'boss' ? `the boss of ${D}` : role === 'escort' ? `beside the boss of ${D}` : role === 'legend' ? `a legend of ${L}` : role === 'hunt' ? `on a bounty in ${L}` : 'at the Shrine of Five'; });
// its picture as a dark outline: the shape filled in, with a lighter edge so it shows on the page
function owShade(cv) {
  const ctx = cv.getContext('2d'), im = ctx.getImageData(0, 0, 16, 16), d = im.data, on = (x, y) => x >= 0 && y >= 0 && x < 16 && y < 16 && d[(y * 16 + x) * 4 + 3] > 0, edge = [];
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) if (on(x, y)) edge.push([x, y, !(on(x - 1, y) && on(x + 1, y) && on(x, y - 1) && on(x, y + 1))]);
  for (const [x, y, e] of edge) { ctx.fillStyle = e ? '#5a5284' : '#100d20'; ctx.fillRect(x, y, 1, 1); } return cv;
}
function owBeastPic(e, known) { const f = WILDS_FOES[e.n], cv = wildsSpriteCv({ name: e.n, foe: true, col: f.col, ty: f.ty }); return known ? cv : owShade(cv); }
// ---- the screen
let owBookLand = '';   // the page it was left on
function owBook(land) {
  const root = sgRoot(); if (!root) return null; const old = root.querySelector('.town-dlg'); if (old) old.remove();
  const st0 = owState(), knownLand = (st, r) => st.seen.includes(r.id) || r.colour || r.id === 'X', order = WILDS_REGIONS.slice().sort((a, b) => a.tier - b.tier), here = st0.dg ? st0.dg.id : st0.room ? st0.room[0] : wwRegionAt(owRun ? owRun.x : st0.x, owRun ? owRun.y : st0.y).id;
  owBookLand = land || (root.dataset.ow && here !== 'X' ? here : owBookLand || 'G'); let pick = '';   // out in the world it opens at the land you are in
  const total = h('span', { class: 'bk-total', 'aria-live': 'polite' }), chips = h('div', { class: 'ws-chips bk-chips', role: 'group', 'aria-label': 'Lands' }), bar = h('i'), line = h('span', { class: 'bk-line' }), claim = h('button', { class: 'town-btn primary bk-claim', onclick: () => { const c = owPagePay(owBookLand); draw(); if (c) { note.textContent = `+${c} coins and a pack: open it at the Card Shop in town.`; if (owRun) owHud(); } const f = chips.querySelector('.on'); if (f) f.focus(); } });
  const note = h('p', { class: 'bk-note', 'aria-live': 'polite' }), grid = h('div', { class: 'bk-grid', role: 'group', 'aria-label': 'Creatures' }), card = h('div', { class: 'bk-card', 'aria-live': 'polite' });
  // the creature chosen on the page: what you know of it
  const show = n => {
    const st = owState(), e = owBeasts().find(x => x.n === n); if (!e) return; pick = n; for (const b of grid.children) b.classList.toggle('on', b.dataset.n === n);
    const met = st.book[n] != null, won = st.book[n] || 0, f = WILDS_FOES[n], row = (k, v) => h('p', null, h('b', { text: k + ' ' }), v);
    card.replaceChildren(h('div', { class: 'bk-pic' }, owBeastPic(e, met)), h('div', { class: 'bk-facts' }, h('b', { class: 'bk-name', text: met ? n : 'Not met yet' }),
      ...(won ? [h('p', { class: 'bk-pt', text: `${f.p}/${f.t}${f.kw.length ? ' · ' + f.kw.join(', ') : ''}` }), h('p', { class: 'bk-ty', text: f.ty }), row('Home:', wwLand(e.land).name), row('Found:', owBeastWhere(e).join('; ') + '.'), row('Drops:', owBeastDrops(e).join(' ')), h('p', { class: 'bk-ty', text: `Fights won against it: ${won}.` })]
        : [h('p', { text: met ? 'You have met it. Beat it to learn its power, its abilities and what it drops.' : `Found: ${OW_ROLE[e.at[0][0]]}.` })])));
  };
  const draw = () => {
    const st = owState(), P = owPageState(st, owBookLand), r = wwLand(owBookLand), all = owBeasts();
    total.textContent = `${all.filter(e => st.book[e.n] > 0).length} of ${all.length} beaten`; note.textContent = '';
    chips.replaceChildren(...order.map(x => { const Q = owPageState(st, x.id), name = knownLand(st, x) ? x.name.replace(/^The /, '') : '???';
      return h('button', { class: 'town-btn ws-chip' + (x.id === owBookLand ? ' on' : '') + (Q.due ? ' due' : ''), 'data-land': x.id, 'aria-pressed': x.id === owBookLand ? 'true' : 'false', 'aria-label': `${name === '???' ? 'A land you have not seen' : x.name}: ${Q.n} of ${Q.of} beaten${Q.due ? ', its reward is waiting' : ''}`, text: `${Q.due ? '! ' : Q.paid ? '✓ ' : ''}${name} ${Q.n}/${Q.of}`, onclick: () => { owBookLand = x.id; pick = ''; draw(); const b = chips.querySelector('.on'); if (b) { b.focus(); b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } grid.scrollTop = 0; } }); }));
    bar.style.width = Math.round(P.n / P.of * 100) + '%'; const pay = `${OW_PAGE_PAY(r.tier)} coins and a pack`;
    line.textContent = P.paid ? `This page is complete, and paid ${pay}.` : P.full ? 'This page is complete!' : `${P.n} of ${P.of} beaten. Beat them all for ${pay}.`;
    claim.hidden = !P.due; claim.textContent = `Claim ${pay}`;
    grid.replaceChildren(...P.L.map(e => { const met = st.book[e.n] != null, won = st.book[e.n] > 0;
      return h('button', { class: 'bk-cell' + (won ? ' won' : met ? ' met' : ''), 'data-n': e.n, 'aria-label': met ? `${e.n}${won ? ', beaten' : ', met'}` : `Not met yet: ${OW_ROLE[e.at[0][0]]}`, onclick: () => show(e.n), onfocus: () => show(e.n) }, owBeastPic(e, met), h('span', { text: met ? e.n : '???' })); }));
    show(pick || P.L[0].n);
  };
  const dlg = h('div', { class: 'town-dlg bk-dlg', role: 'dialog', 'aria-label': 'Bestiary' }, h('div', { class: 'town-box bk-box' },
    h('div', { class: 'dk-top' }, h('b', { class: 'dk-title', text: 'Bestiary' }), total, h('button', { class: 'town-btn primary dk-done', text: 'Done', onclick: () => dlg.remove() })),
    chips, h('div', { class: 'bk-prog' }, h('div', { class: 'dk-bar' }, bar), line, claim), note, h('div', { class: 'bk-cols' }, grid, card)));
  draw(); root.append(dlg); setTimeout(() => { const f = !claim.hidden ? claim : grid.querySelector('.on') || grid.firstChild; if (f) f.focus({ preventScroll: true }); const c = chips.querySelector('.on'); if (c) c.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, 30);
  return dlg;
}
// the button on the Open World's bar, marked when a page's reward is waiting
function owBookTab() { return h('button', { class: 'town-btn bk-tab', id: 'owBookTab', text: 'Bestiary', title: 'The creatures you have met and beaten (B)', onclick: () => owBook() }); }
function owBookBadge(st) { const b = document.getElementById('owBookTab'); if (!b) return; const due = owPagesDue(st).length > 0; b.classList.toggle('due', due); b.setAttribute('aria-label', due ? 'Bestiary: a reward is waiting' : 'Bestiary'); }
