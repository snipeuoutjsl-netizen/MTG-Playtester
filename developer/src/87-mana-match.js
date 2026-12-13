// ---------------------------------------------------------------- v0.99.140 paying a cost: which mana pays which symbol (CR 601.2h, 107.4)
// Every symbol that needs a certain kind of mana is matched with the floating mana and the mana sources all at once, so {G/W}{G/U} is paid with Plains and Island
// as well as with two Forests. (Each hybrid symbol used to settle on the first of its colours that any land could make, so Leyline of the Guildpact asked for
// four green mana.) Floating mana is used first. A Phyrexian symbol takes 2 life, and a {2/W} symbol two mana, only where the coloured mana is missing or is
// needed for the rest of the cost. {S} is paid with mana from a snow source (107.4h): state.poolSnow lists the floating mana that came from one.
const isSnowPerm = c => { try { return permTypeInfo(c).types.has('snow'); } catch (e) { return false; } };
function normPoolSnow() {   // never more of a colour than the pool holds: mana that left the pool takes its snow with it
  const pool = (state && state.manaPool) || {}, out = {}; for (const col of (state && state.poolSnow) || []) out[col] = Math.min((out[col] || 0) + 1, pool[col] || 0);
  if (state && state.poolSnow && state.poolSnow.length) state.poolSnow = Object.entries(out).flatMap(([k, n]) => Array(n).fill(k)); return out;
}
// pips: [{ opts: colours that can pay it, snow, alt: '' (must be paid with mana) | 'life' | 'two' }]. units: [{ col, snow }] floating, then [{ src }] sources.
function matchCost(pips, units, nPool, fits) {
  const unitOf = new Map(), pipOf = new Map();   // pip -> unit, unit -> pip
  const aug = (pi, lim, seen) => { for (let u = 0; u < lim; u++) { if (seen.has(u) || !fits(pips[pi], units[u])) continue; seen.add(u); if (!pipOf.has(u) || aug(pipOf.get(u), lim, seen)) { pipOf.set(u, pi); unitOf.set(pi, u); return true; } } return false; };
  for (const must of [true, false]) { const idx = pips.map((_, i) => i).filter(i => !pips[i].alt === must); for (const lim of [nPool, units.length]) for (const i of idx) if (!unitOf.has(i)) aug(i, lim, new Set()); if (must && idx.some(i => !unitOf.has(i))) return null; }
  return { unitOf, pipOf };
}
function manaPaymentAllocation(parts, pool, sources, chosen) {
  const p = { W: pool.W || 0, U: pool.U || 0, B: pool.B || 0, R: pool.R || 0, G: pool.G || 0, C: pool.C || 0 };
  const isLive = state && pool === state.manaPool, rs = isLive ? poolRSplit(PAY_CTX) : { blocked: {}, allowed: {} };   // v0.99.73 restricted mana that cannot pay for this is set aside
  for (const k of Object.keys(rs.blocked)) p[k] = Math.max(0, p[k] - rs.blocked[k]);
  const p0 = Object.assign({}, p), snow = isLive ? normPoolSnow() : {};
  const avail = (chosen ? [...chosen] : sources.map((_, i) => i)).sort((a, b) => (sources[a].sac ? 1 : 0) - (sources[b].sac ? 1 : 0));   // v0.99.32 lands and rocks before anything that must be sacrificed
  const pips = parts.colors.map(col => ({ opts: [col], alt: '' }));
  for (const hs of parts.hyb || []) pips.push({ opts: hs.opts, snow: hs.sym === 'S', alt: hs.two ? 'two' : hs.phy ? 'life' : '' });
  const baseGeneric = parts.generic + (parts.hyb ? 0 : parts.flexible.length);
  const units = []; for (const k of Object.keys(p)) { const ns = Math.min(snow[k] || 0, p[k]), cap = pips.length; for (let i = 0; i < Math.min(p[k] - ns, cap); i++) units.push({ col: k }); for (let i = 0; i < Math.min(ns, cap); i++) units.push({ col: k, snow: true }); }
  const nPool = units.length; for (const si of avail) units.push({ src: si });
  const fits = (pip, u) => u.src === undefined ? (pip.snow ? !!u.snow : pip.opts.includes(u.col)) : pip.snow ? isSnowPerm(sources[u.src].card) : pip.opts.some(o => sources[u.src].colors.has(o));   // v0.99.32 CR 107.4c: {C} is paid only with colourless mana
  const back = () => { if (!isLive) return; const ru = { _ctx: PAY_CTX }; for (const k of Object.keys(p0)) { const usedK = p0[k] - p[k]; if (usedK > 0 && rs.allowed[k]) ru[k] = Math.min(usedK, rs.allowed[k]); } POOL_RUSE = ru; for (const k of Object.keys(rs.blocked)) p[k] += rs.blocked[k]; };
  const m = matchCost(pips, units, nPool, fits);
  if (!m) { back(); return { ok: false, pool: p, used: [], poolUsed: 0, needLands: pips.length + baseGeneric, life: 0 }; }
  const { unitOf, pipOf } = m, left = Object.values(p).reduce((a, b) => a + b, 0); let generic, life;
  for (;;) {   // what the symbols left over cost; if the generic part can't be paid, a Phyrexian symbol paid with mana takes life instead (107.4f)
    generic = baseGeneric; life = 0; pips.forEach((x, i) => { if (!unitOf.has(i)) { if (x.alt === 'two') generic += 2; else life += 2; } });
    const fromPool = [...pipOf.keys()].filter(u => u < nPool).length; if (generic <= left - fromPool + avail.length - (pipOf.size - fromPool)) break;
    const swap = pips.map((_, i) => i).filter(i => pips[i].alt === 'life' && unitOf.has(i)).pop(); if (swap === undefined || life + 2 > (state ? state.life : 0)) break;
    pipOf.delete(unitOf.get(swap)); unitOf.delete(swap);
  }
  if (life > (state ? state.life : 0)) { back(); return { ok: false, pool: p, used: [], poolUsed: 0, needLands: pips.length + baseGeneric, life: 0 }; }   // CR 119.4: you can pay life only if your life total is at least that much
  const used = []; let snowUsed = []; LAND_PAY_COLS = new Map(); PAY_SLOTS = new Map();
  for (const [u, pi] of pipOf) { const x = units[u]; if (x.src === undefined) { p[x.col]--; if (x.snow) snowUsed.push(x.col); } else { used.push(x.src); const s = sources[x.src]; paySlotNote(s); if (s && s.card && s.xslot === undefined) LAND_PAY_COLS.set(s.card.id, pips[pi].opts.find(o => s.colors.has(o)) || [...s.colors][0]); } }
  const nLands = used.length;
  for (const k of Object.keys(p)) { const use = Math.min(generic, p[k]); p[k] -= use; generic -= use; }
  const poolUsed = Object.keys(p).reduce((a, k) => a + p0[k] - p[k], 0);
  if (life) Object.defineProperty(p, '_life', { value: life, enumerable: false, writable: true, configurable: true });   // paid by whoever spends this pool: see settlePhyrexianLife
  const spare = avail.filter(i => !used.includes(i)).sort((a, b) => ((sources[a].sac ? 1 : 0) - (sources[b].sac ? 1 : 0)) || (sources[a].colors.size - sources[b].colors.size));
  for (const i of spare) { if (generic <= 0) break; used.push(i); paySlotNote(sources[i]); generic--; }
  if (snowUsed.length) Object.defineProperty(p, '_snow', { value: snowUsed, enumerable: false, writable: true, configurable: true });   // taken off state.poolSnow when this is paid
  back();
  return { ok: generic <= 0, life, pool: p, used, poolUsed, needLands: nLands + Math.max(0, generic) };
}
function settleSnowPool() {   // the snow mana that paid for {S} has left the pool
  const u = state && state.manaPool && state.manaPool._snow; if (!u || !state.poolSnow) return; state.manaPool._snow = null;
  for (const col of u) { const i = state.poolSnow.indexOf(col); if (i >= 0) state.poolSnow.splice(i, 1); }
}
// Convoke (702.51a): each creature you tap pays for one mana of a colour it has, or for {1}. When a creature can pay for more than one symbol of the cost, the one
// is taken that leaves a cost your lands can pay. Null when there is nothing to choose.
function convokeReduce(cost, cards) {
  const p = manaCostParts(cost), pays = (x, cc) => String(x).split('/').some(y => cc.includes(y)), cs = cards.map(c => effColors(c)), n0 = p.generic;
  const str = (g, sy) => (g ? `{${g}}` : '') + sy.map(x => `{${x}}`).join(''), seen = new Set(); let first = null, tries = 0, srcs = null;
  const good = r => manaPaymentAllocation(manaCostParts(r), (state && state.manaPool) || {}, srcs || (srcs = manaSources()), null).ok;
  const go = (i, g, sy) => { const key = i + '|' + g + '|' + sy.join(); if (seen.has(key) || tries > 60) return null; seen.add(key);
    if (i >= cs.length) { const r = str(g, sy); if (first === null) first = r; tries++; return good(r) ? r : null; }
    const opts = [...new Set(sy.filter(x => pays(x, cs[i])))]; for (const x of opts) { const k = sy.indexOf(x), r = go(i + 1, g, sy.filter((_, j) => j !== k)); if (r !== null) return r; }
    if (g > 0) { const r = go(i + 1, g - 1, sy); if (r !== null) return r; } return opts.length || g > 0 ? null : go(i + 1, g, sy); };
  const r = go(0, n0, p.colors.concat(p.flexible)); return r !== null ? r : first;
}
