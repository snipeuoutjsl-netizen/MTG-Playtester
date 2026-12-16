// ---- v0.99.158 Weather, foil creatures and boss banners (the owner: "make it better").
// - Weather: each land has its own (rain, snow, a sandstorm, fog, falling leaves, petals on the wind, ash), chosen afresh each day, so the
//   same land can be clear one day and wet the next; Thraben is always foggy at night. It is drawn over the map (a tint and falling pieces),
//   its sign is beside the time in the bar, and fog and snow hide you a little: wild creatures find you less often in them.
// - Foil creatures: now and then the strongest creature of a wild fight is a foil, shimmering like a foil card. It is +1/+1, and beating it
//   pays three times the coins, twice the experience, an Elixir, and its card when it is one the Wilds can use. The Bestiary marks the ones you
//   have beaten (in the save: foils, their names).
// - Banners: a boss, a legend or the Spirit Dragon is announced with its name across the screen, and a sting.
const OW_WEATHER = { X: [['rain', 0.2]], G: [['leaves', 0.45], ['rain', 0.25]], B: [['fog', 0.55], ['rain', 0.3]], U: [['rain', 0.35]], W: [['rain', 0.15]], F: [['snow', 0.85]],   // v0.99.159 no snow on the Sunlit Plains (the owner: "make sure where things are placed make sense")
 
  R: [['ash', 0.5]], A: [['ash', 0.4]], K: [['sand', 0.4]], P: [['sand', 0.2]], M: [['rain', 0.4], ['fog', 0.25]], Q: [['rain', 0.25]], O: [['petals', 0.45]], J: [['rain', 0.2]] };
const OW_WX = { rain: ['Rain', '☂'], snow: ['Snow', '❄'], sand: ['A sandstorm', '≋'], fog: ['Fog', '▒'], leaves: ['Falling leaves', '❦'], petals: ['Petals on the wind', '✿'], ash: ['Ash on the wind', '∴'] };
function owWeather(st, id) {
  if (id === 'M' && owIsNight(st)) return 'fog';
  const T = OW_WEATHER[id] || [], r = wwHash(st.day, id.charCodeAt(0), 61); let acc = 0; for (const [k, p] of T) { acc += p; if (r < acc) return k; } return '';
}
const owWeatherHere = st => (st.dg || st.room) ? '' : owWeather(st, wwRegionAt(st.x, st.y).id);
const owWeatherOdds = st => ({ fog: 0.7, snow: 0.8, sand: 0.85 })[owWeatherHere(st)] || 1;
function owWeatherTag(st) { const k = owWeatherHere(st); return k ? ` ${OW_WX[k][1]}` : ''; }
function owDrawWeather(ctx, r, st, ox, oy, ts) {
  if (r.G.dg || r.G.inside) return;
  const kind = owWeather(st, wwRegionAt(r.x, r.y).id); if (r.wx !== kind) { r.wx = kind; r.wxT = ts; } if (!kind) return;
  const fade = Math.min(1, (ts - (r.wxT || 0)) / 1500), W = r.vw * TS, H = r.vh * TS, still = owStill(), t = still ? 0 : ts, wrap = (v, m) => ((v % m) + m) % m;
  ctx.save();
  const tint = { rain: ['#1a2440', 0.16], snow: ['#e8f0ff', 0.1], sand: ['#c8a060', 0.2], fog: ['#c8ccd8', 0.2], ash: ['#3a2a2a', 0.12] }[kind];
  if (tint) { ctx.globalAlpha = tint[1] * fade; ctx.fillStyle = tint[0]; ctx.fillRect(0, 0, W, H); }
  if (kind === 'fog') { ctx.fillStyle = '#e4e8f2'; for (let k = 0; k < 6; k++) { const y = wrap(k * H / 6 + t * 0.004 - oy * 0.5, H + 30) - 15, a = 0.07 + 0.05 * Math.sin(t / 2400 + k * 1.7);
    ctx.globalAlpha = Math.max(0, a) * fade; ctx.fillRect(0, Math.round(y), W, 10 + (k % 3) * 4); } }
  if (still) { ctx.restore(); return; }
  const N = { rain: 80, snow: 60, sand: 70, leaves: 14, petals: 18, ash: 34 }[kind] || 0, leafCol = ['#c86a28', '#8aa040', '#d8a038'], petalCol = ['#ffb0d0', '#fff0f6', '#ffc8e0'];
  for (let i = 0; i < N; i++) {
    const a = wwHash(i, 3, 71), b = wwHash(i, 5, 72), c = wwHash(i, 7, 73); let x, y;
    if (kind === 'rain') { x = wrap(a * W - t * 0.09 - ox, W); y = wrap(b * H + t * (0.32 + c * 0.12) - oy, H); ctx.globalAlpha = (0.35 + c * 0.3) * fade; ctx.fillStyle = '#b8ccff'; ctx.fillRect(x, y, 1, 2); ctx.fillRect(x - 1, y + 2, 1, 2); ctx.fillRect(x - 2, y + 4, 1, 2); continue; }
    if (kind === 'snow') { x = wrap(a * W + Math.sin(t / 700 + i) * 4 - t * 0.008 - ox, W); y = wrap(b * H + t * (0.02 + c * 0.025) - oy, H); ctx.globalAlpha = (0.6 + c * 0.4) * fade; ctx.fillStyle = '#ffffff'; const s = c < 0.3 ? 2 : 1; ctx.fillRect(x, y, s, s); continue; }
    if (kind === 'sand') { x = wrap(a * W + t * (0.22 + c * 0.16) - ox, W); y = wrap(b * H + t * 0.02 - oy, H); ctx.globalAlpha = (0.35 + c * 0.35) * fade; ctx.fillStyle = c < 0.5 ? '#e8c890' : '#c8a060'; ctx.fillRect(x, y, 3, 1); continue; }
    if (kind === 'ash') { x = wrap(a * W + Math.sin(t / 900 + i) * 5 - ox, W); y = wrap(b * H - t * (0.012 + c * 0.012) - oy, H); ctx.globalAlpha = (0.4 + c * 0.4) * fade; ctx.fillStyle = c < 0.25 ? '#ff8a3a' : '#8a8080'; ctx.fillRect(x, y, 1, 1); continue; }
    // leaves and petals: slow, swaying, turning over
    x = wrap(a * W + Math.sin(t / 800 + i * 2) * 9 + t * 0.012 - ox, W); y = wrap(b * H + t * (0.018 + c * 0.014) - oy, H);
    const col = kind === 'leaves' ? leafCol[i % 3] : petalCol[i % 3], flip = Math.floor(t / 300 + i) % 2;
    ctx.globalAlpha = 0.85 * fade; ctx.fillStyle = col; if (flip) ctx.fillRect(x, y, 2, 1); else ctx.fillRect(x, y, 1, 2);
  }
  ctx.restore();
}
// ---- foils
const OW_FOIL_ODDS = 1 / 40, OW_FOIL_NIGHT = 1 / 24;
function owFoilStart(D, S) {
  const f = D.foes[0]; if (!S.foil || !f) return;
  f.foil = true; f.pp = (f.pp || 0) + 1; f.pt = (f.pt || 0) + 1;
  wildsLog(D, `✦ A foil ${f.name}! It shimmers, and it is stronger (+1/+1). Beat it for treasure.`); sgJingle('foil');
}
// the treasure: its card (when the Wilds use it) and an Elixir. Returns what to say
function owFoilWon(st, S) {
  const n = S.foes[0]; if (!st.foils.includes(n)) st.foils.push(n); st.bag.elixir = (st.bag.elixir || 0) + 1;
  return `✦ The foil ${n} leaves treasure: an Elixir${WILDS_CARDS[n] ? `, and its card: ${owGainCard(n, 'a foil card you already have')}` : '.'}`;
}
// ---- boss banners
function owBossIntro(S) {
  const root = document.getElementById('wildsRoot'); if (!root) return;
  const kind = S.world === 'shrine' ? 'THE FINAL TRIAL' : S.world === 'legend' ? 'LEGEND' : S.world === 'rival' ? 'A DUELIST CHALLENGES YOU' : S.world === 'beast' ? 'A GREAT BEAST' : 'BOSS';   // v0.99.159
  const el = h('div', { class: 'ow-intro' + (S.world === 'shrine' ? ' gold' : S.world === 'legend' ? ' legend' : ''), role: 'status', 'aria-live': 'polite' },
    h('span', { class: 'ow-intro-k', text: kind }), h('b', { text: S.banner || S.foes[0] }), h('span', { class: 'ow-intro-w', text: S.world === 'rival' ? wildsList(S.foes) : S.name }));
  root.append(el); sgJingle('boss'); setTimeout(() => el.classList.add('out'), owStill() ? 1200 : 2000); setTimeout(() => el.remove(), owStill() ? 1300 : 2600);
}
