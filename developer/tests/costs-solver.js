// The payment solver of costs.js (v0.99.141): can this set of lands and floating mana pay this cost? Written from CR 107.4 and 601.2g-h, on purpose in another way than
// the app's (src/87-mana-match.js): it tries every way to pay the {2/W} and {W/P} symbols, then walks the lands one by one keeping every set of symbols that could be paid so far.
const BASIC = { W: 'Plains', U: 'Island', B: 'Swamp', R: 'Mountain', G: 'Forest', C: 'Wastes', S: 'Snow-Covered Forest' };
const DUAL = { WU: 'Tundra', UB: 'Underground Sea', BR: 'Badlands', RG: 'Taiga', GW: 'Savannah', WB: 'Scrubland', UR: 'Volcanic Island', BG: 'Bayou', RW: 'Plateau', GU: 'Tropical Island' };
const GIVES = {}; for (const [k, v] of Object.entries(BASIC)) GIVES[v] = k === 'S' ? 'GS' : k; for (const [k, v] of Object.entries(DUAL)) GIVES[v] = k;
const COL = ['W', 'U', 'B', 'R', 'G'], dualOf = (a, b) => DUAL[a + b] || DUAL[b + a];
// -> { syms: [{ o: what pays it, alt }], generic, x: how many {X} } or null when a symbol isn't one this reads
function parse(cost) { const out = { syms: [], generic: 0, x: 0 };
  for (const m of String(cost || '').matchAll(/\{([^}]+)\}/g)) { const t = m[1].toUpperCase(), p = t.split('/');
    if (/^\d+$/.test(t)) out.generic += +t; else if (t === 'X') out.x++; else if (p.every(q => /^[WUBRGCSP2]$/.test(q))) { const o = p.filter(q => q !== 'P' && q !== '2').join(''); if (!o) return null; out.syms.push({ o, alt: p.includes('P') ? 'life' : p.includes('2') ? 'two' : '' }); } else return null; }
  return out; }
const units = b => b.lands.map(n => GIVES[n] || '').concat(Object.entries(b.pool || {}).flatMap(([k, n]) => Array(n).fill(k)));
// the cheapest way in life to pay it, or null. extra: more generic mana (for X); only: what may pay that extra
function solve(q, us, life, extra = 0, only = '') { const alts = q.syms.map((s, i) => i).filter(i => q.syms[i].alt); let best = null;
  for (let m = 0; m < 1 << alts.length; m++) { let gen = q.generic + (only ? 0 : extra), lf = 0; const req = only ? Array(extra).fill(only) : []; q.syms.forEach((s, i) => { const k = alts.indexOf(i); if (k >= 0 && m >> k & 1) { if (s.alt === 'life') lf += 2; else gen += 2; } else req.push(s.o); });
    if (lf > life || (best !== null && lf >= best) || req.length + gen > us.length) continue; const full = (1 << req.length) - 1; let at = new Set([0]);
    for (const u of us) { const nx = new Set(at); for (const a of at) req.forEach((o, i) => { if (!(a >> i & 1) && [...u].some(c => o.includes(c))) nx.add(a | 1 << i); }); at = nx; if (at.has(full)) break; }
    if (at.has(full)) best = lf; }
  return best; }
function maxX(cost, b, only) { const q = parse(cost), us = units(b); let x = -1; while (x < 45 && solve(q, us, b.life || 20, (x + 1) * q.x, only) !== null) x++; return x; }
const pays = (cost, b) => solve(parse(cost), units(b), b.life || 20) !== null;
// the app's payment: the lands it taps must pay the cost, for no more life than needed, and with none to spare
function badPay(b, pay) { const q = parse(b.cost), pool = Object.entries(b.pool || {}).flatMap(([k, n]) => Array(n).fill(k)), L = pay.u.map(i => GIVES[b.lands[i]] || ''), need = solve(q, units(b), b.life || 20);
  if (pay.u.includes(-1)) return 'pays with something that is not one of the lands'; if (new Set(pay.u).size !== pay.u.length) return 'taps a land twice';
  if (solve(q, L.concat(pool), pay.life) === null) return `taps ${pay.u.map(i => b.lands[i]).join(', ') || 'nothing'} and pays ${pay.life} life, which does not pay ${b.cost}`;
  if (pay.life > need) return `pays ${pay.life} life where ${need} is enough`; for (let i = 0; i < L.length; i++) if (solve(q, L.filter((_, k) => k !== i).concat(pool), pay.life) !== null) return `taps ${pay.u.length} lands where fewer pay ${b.cost}`; return ''; }
const rng = name => { let s = 7; for (const ch of name) s = (s * 31 + ch.charCodeAt(0)) >>> 0; return n => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) % n; }; };
// nine sets of lands for a cost: ones that just pay it, ones a land short, with a wrong colour, with dual lands, at random, and with floating mana
function boards(cost, name, few) { const q = parse(cost), r = rng(name + cost), pick = a => a[r(a.length)], bas = () => BASIC[pick(COL)], out = [], n = q.syms.length + q.generic + (q.x ? r(5) : 0), gen = n - q.syms.length;
  const exact = (how, g) => q.syms.map(s => how(s.o)).concat(Array.from({ length: g }, bas)), first = o => BASIC[o[0]], any = o => BASIC[pick([...o])], dual = o => { const a = pick([...o]); return /[CS]/.test(a) ? BASIC[a] : dualOf(a, pick(COL.filter(x => x !== a))); };
  const mixed = k => Array.from({ length: k }, () => r(2) ? bas() : DUAL[pick(Object.keys(DUAL))]);
  out.push({ lands: exact(first, gen) }, { lands: exact(any, gen) });
  if (n) { const a = exact(any, gen); a.splice(r(a.length), 1); out.push({ lands: a }); }
  if (few) return out;
  if (q.syms.length) { const a = exact(any, gen), i = r(q.syms.length), off = COL.filter(x => !q.syms[i].o.includes(x)); a[i] = BASIC[pick(off)]; out.push({ lands: a }, { lands: exact(dual, gen) }, { lands: mixed(n) }, { lands: mixed(n + 1) }, { lands: Array(n + 1).fill(BASIC[pick(COL)]) }); }
  if (n) { const a = exact(any, gen), pool = {}, k = 1 + r(Math.min(3, a.length)); for (let i = 0; i < k; i++) { const g = GIVES[a.splice(r(a.length), 1)[0]][0]; pool[g] = (pool[g] || 0) + 1; } if (!a.includes(BASIC.S)) out.push({ lands: a, pool }); }
  if (q.syms.some(s => s.alt === 'life')) { const a = q.syms.filter(s => s.alt !== 'life').map(s => any(s.o)).concat(Array.from({ length: gen }, bas)); out.push({ lands: a }, { lands: a, life: 1 }); }
  return out; }
const say = b => { const k = new Map(); for (const x of b.lands) k.set(x, (k.get(x) || 0) + 1); const nm = e => typeof e === 'string' ? e : e.n; return [[...k].map(([a, n]) => (n > 1 ? n + ' ' : '') + a).join(', ') || 'no lands', b.pool ? 'floating ' + Object.entries(b.pool).map(([a, n]) => `{${a}}`.repeat(n)).join('') : '', b.bf && b.bf.length ? 'in play: ' + b.bf.map(nm).join(', ') : '', b.hand && b.hand.length ? 'in hand: ' + b.hand.map(nm).join(', ') : '', b.gy && b.gy.length ? 'in the graveyard: ' + b.gy.map(nm).join(', ') : '', b.life ? b.life + ' life' : ''].filter(Boolean).join('; '); };
module.exports = { parse, solve, units, maxX, pays, badPay, boards, say, rng, BASIC, DUAL, GIVES, COL };
