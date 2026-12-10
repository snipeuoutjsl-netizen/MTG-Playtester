// v0.99.141 What every real card costs to cast (CR 601.2f-h, 107.4, 118). Leyline of the Guildpact could not be cast with the right lands, and no check noticed,
// because the card-behaviour sweep hands every card its mana. Here each card is put in hand with a set of lands and the app's answer ("can it be cast, and
// which lands pay?") is compared with a payment solver in this file that shares nothing with the app's.
//   mana        the printed cost of every card, and of each half of split, adventure and modal double-faced cards, with nine sets of lands and floating mana each;
//               for {X} costs the largest X; and the lands the app picks must pay the cost with none left over
// The families of costs-reader.js (additional costs, reductions, taxes, alternative costs) are checked the same way: each has boards where it applies and where it doesn't.
// Only wordings with one possible meaning are read; the rest are counted as left out, never guessed.
//   node costs.js                          a summary, then the failures grouped        FAM='mana|additional' node costs.js   only these families
//   CARD='Kitchen Finks' node costs.js     one card, with details                      SAMPLE=1 node costs.js                the small set run-checks.js uses
//   FULL=1 node costs.js                   also rebuilds the sample (costs-cards.json)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const file = f => path.join(__dirname, f), SAMPLE = process.env.SAMPLE, DATA = file(SAMPLE ? 'costs-cards.json' : 'behaviour-cards.json'), ALL = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const card = process.env.CARD ? new Set(process.env.CARD.split('|').map(s => s.toLowerCase())) : null, fam = process.env.FAM ? new RegExp('^(?:' + process.env.FAM + ')$') : null, SHARDS = +(process.env.SHARDS || 1);   // one browser does about 400 costs a second; several side by side are slower
const S = require('./costs-solver.js'), READ = require('./costs-reader.js'), JOBS = file('costs-jobs.json');

const jobs = SAMPLE ? JSON.parse(fs.readFileSync(JOBS, 'utf8')) : []; let left = 0; const leftOf = [];
if (!SAMPLE) { READ.setup(ALL); const seen = new Set(); for (const c of ALL) { if (seen.has(c.name) || c.set_type === 'funny' || /^(?:token|double_faced_token|emblem|front_card)$/.test(c.layout)) continue; seen.add(c.name); if (card && !card.has(c.name.toLowerCase()) && !c.name.toLowerCase().split(' // ').some(x => card.has(x))) continue;
  const js = READ.read(c); if (js.left) { left++; leftOf.push(c.name); } for (const j of js.jobs) if (!fam || fam.test(j.fam)) jobs.push(j); } }
if (process.env.LEFT) console.log('left out: ' + leftOf.join(' | '));
if (process.env.MAX) jobs.splice(0, jobs.length, ...jobs.filter((_, i) => i % Math.ceil(jobs.length / +process.env.MAX) === 0));   // an even pick of that many
if (!jobs.length) { console.log('COSTS: nothing to check'); process.exit(1); }

async function shard(list) { const b = await chromium.launch(), p = await (await b.newContext()).newPage(), out = []; await p.route(/^https?:\/\//, r => r.abort()); p.setDefaultTimeout(180000);
  await p.addInitScript(() => { try { localStorage.setItem('mtgpt.welcomeSeen', 'true'); localStorage.setItem('mtgpt.hallStart', 'false'); } catch (e) {} });
  await p.goto('file://' + __dirname + '/pt/index.html'); await p.setInputFiles('#fileCards', DATA); await p.waitForFunction(() => /Card data: [\d,]+/.test(document.querySelector('#dbStatus').textContent)); await p.waitForTimeout(300);
  await p.click('#overlay >> text=Import a deck'); await p.fill('.modal input[type=text]', 'L'); await p.fill('.modal textarea', '60 Forest'); await p.click('.modal footer >> text=Save', { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(300); await p.click('#btnNew', { timeout: 60000 }).catch(() => {}); await p.click('#overlay >> text=Keep', { timeout: 60000 }).catch(() => {}); await p.waitForFunction(() => !!__d.state); await p.waitForTimeout(500);
  await p.evaluate(() => { const d = __d, s = d.state, X = __live; s.phase = 'play'; s.step = X('MAIN1'); window.__noGameEnd = true; const F = {}; for (const n of ['castRoutes', 'manaPaymentAllocation', 'manaCostParts', 'manaSources', 'withCtx', 'maxXFor', 'withHalf', 'effectiveCost', 'additionalCosts', 'gyCastOptions', 'spellModal']) F[n] = X(n);
    const ids = {}, mk = (n, o) => Object.assign(d.newCard(n), { id: s.nextId++, counters: { plus: 0, minus: 0 }, enteredTurn: 1 }, o || {}), lands = {}, land = (n, i) => ((lands[n] = lands[n] || [])[i] = lands[n][i] || mk(n));
    const obj = e => typeof e === 'string' ? mk(e) : Object.assign(mk(e.n), e.set || {});
    const one = (j, b) => { for (const z of ['battlefield', 'hand', 'graveyard', 'exile', 'stack', 'fx', 'pendingTriggers']) if (Array.isArray(s[z])) s[z].length = 0; s.life = b.life || 20; s.manaPool = Object.assign({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, b.pool || {}); s.poolSnow = []; s.combat = null; s.mem = null; s.castTypes = null; s.spellsCast = null; s.costFx = []; s.emblems = [];
      const k = {}; const bl = b.lands.map(n => land(n, (k[n] = (k[n] || 0) + 1) - 1)); s.battlefield.push(...bl, ...(b.bf || []).map(obj)); s.graveyard.push(...(b.gy || []).map(obj)); const c = mk(j.name, b.set); if (j.gyk) { s.graveyard.push(c); const o = F.gyCastOptions(c).find(x => x.kind === j.gyk); s.graveyard.pop(); if (!o) return { r: [] }; c.fromGy = o; if (o.fi) d.setFace && d.setFace(c, o.fi); } s.hand.push(c, ...(b.hand || []).map(obj)); if (b.run) (0, eval)('(' + b.run + ')')(s, d, X, c);
      return F.withHalf(c, j.fi, () => { if (j.x) return { x: F.maxXFor(c) }; let ex = ''; if (j.opt) { const k = j.opt[0], md = /^(?:Entwine|Escalate)$/.test(k) ? F.spellModal(c) : null, w = md ? md[k.toLowerCase()] : (F.additionalCosts(c).optional.find(o => new RegExp('^' + k, 'i').test(o.label) && o.mana === j.opt[1]) || {}).mana; if (w !== j.opt[1]) return { r: [], no: k }; ex = w; }
        const rs = F.castRoutes(c, ex), r0 = rs.find(r => r.ok && (j.gyk || (j.alt ? r.alt && r.alt.kind === j.alt : !r.alt))), o = { r: rs.map(r => [(r.alt && r.alt.kind) || '', r.ok ? 1 : 0, r.mana || '', r.detail || '', r.label]) };
        if (r0 && !j.noPay) { const src = F.withCtx(c, F.manaSources), a = F.manaPaymentAllocation(F.manaCostParts(r0.mana), s.manaPool, src, null); o.pay = { u: a.used.map(i => bl.indexOf(src[i].card)), life: a.life || 0, pool: a.poolUsed || 0 }; } return o; }); };
    window.__costs = js => js.map(j => j.boards.map(b => { try { return one(j, b); } catch (e) { return { err: String(e.message).slice(0, 120) }; } })); });
  if (process.env.PROF) { const cdp = await p.context().newCDPSession(p); await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); p._cdp = cdp; }
  for (let i = 0; i < list.length; i += 400) { const part = list.slice(i, i + 400); if (process.env.PROF) console.log(i, Date.now() % 1e6); out.push(...await p.evaluate(js => window.__costs(js), part.map(j => ({ name: j.name, fi: j.fi, x: j.x, alt: j.alt, gyk: j.gyk, opt: j.opt, noPay: j.noPay, boards: j.boards.map(b => { const { exp, why, ...r } = b; return r; }) })))); }
  if (p._cdp) { const { profile } = await p._cdp.send('Profiler.stop'), self = new Map(), dt = profile.timeDeltas; profile.samples.forEach((id, i) => self.set(id, (self.get(id) || 0) + dt[i])); const by = new Map(); for (const n of profile.nodes) { const k = n.callFrame.functionName + ':' + n.callFrame.lineNumber; by.set(k, (by.get(k) || 0) + (self.get(n.id) || 0)); } console.log([...by].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => k + ' ' + Math.round(v / 1000) + ' ms').join(String.fromCharCode(10))); }
  await b.close(); return out; }

const judge = (j, b, r) => { if (r.err) return 'threw: ' + r.err;
  const on = ` with ${S.say(b)}`;
  if (j.x) return r.x === b.exp.x ? '' : `largest X is ${r.x}, should be ${b.exp.x}` + on;
  const rs = r.r.filter(q => j.gyk || (j.alt ? q[0] === j.alt : !q[0])); if (!rs.length) return b.exp.ok === false ? '' : `no ${j.gyk || j.alt || (j.opt && j.opt[0].toLowerCase()) || 'normal'} way to cast it` + on;
  const ok = rs.some(q => q[1]); if (ok !== b.exp.ok) return (ok ? 'can be cast and should not' : 'cannot be cast and should') + ` (${rs.map(q => q[2] + (q[3] ? ': ' + q[3] : '')).join(' or ')})` + on + (b.why ? `; ${b.why}` : '');
  if (ok && r.pay && b.cost !== undefined) { const bad = S.badPay(b, r.pay); if (bad) return bad + on; } return ''; };

(async () => { const t0 = Date.now(), n = Math.min(SHARDS, Math.ceil(jobs.length / 400)), res = new Array(jobs.length);
  await Promise.all(Array.from({ length: n }, async (_, i) => { const ix = jobs.map((_, k) => k).filter(k => k % n === i), r = await shard(ix.map(k => jobs[k])); r.forEach((x, k) => { res[ix[k]] = x; }); }));
  const byFam = new Map(), groups = new Map(); let bad = 0;
  jobs.forEach((j, i) => { const f = byFam.get(j.fam) || byFam.set(j.fam, [0, 0]).get(j.fam), w = j.boards.map((b, k) => judge(j, b, res[i][k])).filter(Boolean); f[1]++; if (!w.length) { f[0]++; if (card) console.log(`ok   ${j.name} [${j.fam}] ${j.tx}`); return; } bad++;
    if (card) { console.log(`FAIL ${j.name} [${j.fam}] ${j.tx}\n     ${w.join('\n     ')}`); return; } const key = j.fam + ' | ' + (j.key || j.tx); (groups.get(key) || groups.set(key, []).get(key)).push([j, w]); });
  for (const [k, v] of [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, +(process.env.TOP || 40))) console.log(`${String(v.length).padStart(4)}  ${k}\n        ${v.slice(0, 3).map(([j, w]) => (j.by ? j.by + ', casting ' : '') + j.name + (j.half ? ` (${j.half})` : '') + ': ' + w[0]).join('\n        ')}`);
  if (process.env.FULL && !card && !fam && !bad) {   // the sample: one printed cost in 40 and every third of the other wordings, with the cards they use
    const seen = new Map(), pick = jobs.filter((j, i) => { if (j.fam === 'mana') return i % 40 === 0; const k = j.fam + (j.key || ''), n = (seen.get(k) || 0) + 1; seen.set(k, n); return n === 1 || n % 12 === 0; }), need = new Set(pick.flatMap(j => [j.name, ...j.boards.flatMap(b => [...b.lands, ...(b.bf || []), ...(b.gy || []), ...(b.hand || [])].map(x => typeof x === 'string' ? x : x.n))]).concat(['Forest']));
    fs.writeFileSync(JOBS, JSON.stringify(pick)); fs.writeFileSync(file('costs-cards.json'), JSON.stringify(ALL.filter(c => need.has(c.name) || c.name.split(' // ').some(x => need.has(x))))); console.log('sample: ' + pick.length + ' costs, ' + need.size + ' cards'); }
  console.log(`\n${[...byFam].map(([k, v]) => `${k} ${v[0]}/${v[1]}`).join(', ')}`);
  console.log(`COSTS: ${jobs.length - bad}/${jobs.length} costs are right (${Math.round((Date.now() - t0) / 1000)} s; ${left} cards have a wording this check leaves out)`); process.exit(bad ? 1 : 0); })();
