// Runs every check, fast: the rules checks (cr-rules.js) split into SHARDS groups that run side by side, each in its own browser, and the phone checks
// (mobile.js) beside them. The same tests as a plain run, in the same order in the report.   Run:  cd tests && python inject.py && node run-checks.js
// The sample of the card-behaviour sweep (behaviour.js: real cards are played and what they do is compared with their text) runs after them (beside them it slowed the timed checks).
// SHARDS (default: by the number of processors, up to 9), NO_MOBILE=1 to skip the phone checks. Exit code 1 if anything fails.
const { spawn } = require('child_process');
const fs = require('fs'), path = require('path'), N = +(process.env.SHARDS || Math.max(3, Math.min(9, Math.round(require('os').cpus().length / 1.8)))), dir = __dirname, t0 = Date.now(), has = f => fs.existsSync(path.join(dir, f));
// v0.99.141 the groups are cut so that each takes about as long: how long every test took last time is kept in check-times.json (only on this computer; a new test counts as 1.5 s)
const TIMES = path.join(dir, 'check-times.json'), times = (() => { try { return JSON.parse(fs.readFileSync(TIMES, 'utf8')); } catch (e) { return {}; } })();
const ranges = (() => { const src = fs.readFileSync(path.join(dir, 'cr-rules.js'), 'utf8'), ms = [...src.matchAll(/^  await T\((?:'((?:[^'\\]|\\.)*)'|"([^"]*)")/gm)].map((m, i) => times[i + ' ' + (m[1] || m[2])] || times[m[1] || m[2]] || 1500), fit = cap => { const out = []; let a = 0, sum = 0; ms.forEach((x, i) => { if (sum + x > cap && i > a) { out.push([a, i]); a = i; sum = 0; } sum += x; }); out.push([a, ms.length]); return out; };
  let lo = Math.max(...ms), hi = ms.reduce((a, x) => a + x, 0); while (hi - lo > 100) { const mid = (lo + hi) / 2; if (fit(mid).length <= N) hi = mid; else lo = mid; } return fit(hi); })();
const run = (args, env) => new Promise(res => { const p = spawn(process.execPath, args, { cwd: dir, env: Object.assign({}, process.env, env) }); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => res({ code, out })); });
(async () => {
  const jobs = []; for (let i = 0; i < ranges.length; i++) jobs.push(run(['cr-rules.js'], { SHARD: i + '/' + ranges.length, RANGE: ranges[i].join('-') })); const G = ranges.length;
  if (!process.env.NO_MOBILE) jobs.push(run(['mobile.js'], {}));
  const need = (f, args, env, how) => (has(f) ? run(args, env) : Promise.resolve({ code: 1, out: `${f} is missing: ${how} (see README.md)` }));
  const res = await Promise.all(jobs); const tR = Date.now(); let bad = 0;
  const [sw, lords, costs, engine] = await Promise.all([need('behaviour-sample.json', ['behaviour.js'], { SAMPLE: '1', SHARDS: '5', ONLY: '' }, 'run build-behaviour.py, then build-behaviour-sample.js'),
    need('lords-cards.json', ['lords.js'], {}, 'run build-behaviour.py, then FULL=1 node lords.js'),   // every card that gives a group a bonus (v0.99.140)
    need('costs-jobs.json', ['costs.js'], { SAMPLE: '1', FAM: '', CARD: '' }, 'run build-behaviour.py, then FULL=1 node costs.js'),   // what cards cost to cast (v0.99.141)
    need('behaviour-cards.json', [path.join('..', 'engine', 'tests', 'run.js')], {}, 'run build-behaviour.py')]);   // the new rules engine (developer/engine)
  const full = await need('behaviour-cards.json', ['full-game.js'], {}, 'run build-behaviour.py');   // v0.99.174 whole games against the computer, played by clicking (after the others: they need the processor)
  const tests = [];
  res.slice(0, G).forEach((r, i) => { const m = r.out.match(/^SHARDJSON (.*)$/m); if (!m) { bad++; console.log('Group ' + i + ' of the rules checks stopped:\n' + r.out.slice(-3000)); return; } tests.push(...JSON.parse(m[1])); for (const l of r.out.split('\n')) if (/PAGEERROR/.test(l)) console.log('group ' + i + ': ' + l); });
  tests.sort((a, b) => a.k - b.k);
  console.log('\nRULES CHECK (Comprehensive Rules, 6 November 2026)\n');
  for (const t of tests) console.log((t.ok ? 'PASS' : 'FAIL') + '  CR ' + t.rule.padEnd(14) + t.name + (t.ok ? '' : '\n        -> ' + t.why));
  const pass = tests.filter(t => t.ok).length; console.log('\n' + pass + '/' + tests.length + ' pass'); if (pass !== tests.length) bad++;
  // every test must have run: a test placed below the groups' stop line in cr-rules.js would be skipped without this (v0.99.138)
  if (!process.env.ONLY) { const all = (require('fs').readFileSync(require('path').join(dir, 'cr-rules.js'), 'utf8').match(/^  await T\(/gm) || []).length, ran = new Set(tests.map(t => t.k)), miss = []; for (let k = 0; k < all; k++) if (!ran.has(k)) miss.push(k);
    if (miss.length) { bad++; console.log(`NOT RUN: ${miss.length} of the ${all} rules checks didn't run (test numbers ${miss.slice(0, 20).join(', ')}): move them above the SHARDJSON line in cr-rules.js`); } }
  console.log('\nSlowest tests:'); for (const t of tests.slice().sort((a, b) => b.ms - a.ms).slice(0, 12)) console.log('  ' + (t.ms / 1000).toFixed(1).padStart(5) + 's  ' + t.rule);
  if (!process.env.NO_MOBILE) { const m = res[G].out.split('\n').filter(l => /^(PASS|FAIL)|\d+\/\d+ pass/.test(l)); console.log('\nPHONE CHECKS\n' + m.filter(l => /^FAIL|pass$/.test(l)).join('\n')); if (!/^(\d+)\/\1 pass/m.test(res[G].out)) bad++; }
  { const l = sw.out.split('\n').filter(x => x.trim()); console.log('\nCARD BEHAVIOUR (sample)\n' + (sw.code ? l.slice(-40) : l.slice(-1)).join('\n')); if (sw.code) bad++; }
  { const l = lords.out.split('\n').filter(x => x.trim()); console.log('\nGROUP BONUSES\n' + (lords.code ? l.slice(-40) : l.slice(-1)).join('\n')); if (lords.code) bad++; }
  { const l = costs.out.split('\n').filter(x => x.trim()); console.log('\nWHAT SPELLS COST\n' + (costs.code ? l.slice(-40) : l.slice(-1)).join('\n')); if (costs.code) bad++; }
  { const l = engine.out.split('\n').filter(x => x.trim()); console.log('\nNEW ENGINE\n' + (engine.code ? l.filter(x => /^FAIL|->|pass \(/.test(x)).slice(-40) : l.slice(-1)).join('\n')); if (engine.code) bad++; }
  { const l = full.out.split('\n').filter(x => x.trim()); console.log('\nFULL GAME\n' + (full.code ? l.slice(-40) : l.slice(-1)).join('\n')); if (full.code) bad++; }
  if (!process.env.ONLY && tests.length) { try { fs.writeFileSync(TIMES, JSON.stringify(Object.fromEntries(tests.map(t => [t.k + ' ' + t.rule, t.ms])))); } catch (e) { /* only the timing */ } }
  console.log('\nWall time ' + Math.round((Date.now() - t0) / 1000) + 's (rules ' + Math.round((tR - t0) / 1000) + 's, ' + G + ' groups' + (process.env.NO_MOBILE ? '' : ' and the phone checks') + ' side by side)');
  process.exitCode = bad ? 1 : 0;
})();
