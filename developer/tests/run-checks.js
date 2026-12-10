// Runs every check, fast: the rules checks (cr-rules.js) split into SHARDS groups that run side by side, each in its own browser, and the phone checks
// (mobile.js) beside them. The same tests as a plain run, in the same order in the report.   Run:  cd tests && python inject.py && node run-checks.js
// The sample of the card-behaviour sweep (behaviour.js: real cards are played and what they do is compared with their text) runs after them (beside them it slowed the timed checks).
// SHARDS=4 (default), BLOCK=6 (neighbouring tests kept together), NO_MOBILE=1 to skip the phone checks. Exit code 1 if anything fails.
const { spawn } = require('child_process');
const N = +(process.env.SHARDS || 4), dir = __dirname, t0 = Date.now();
const run = (args, env) => new Promise(res => { const p = spawn(process.execPath, args, { cwd: dir, env: Object.assign({}, process.env, env) }); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => res({ code, out })); });
(async () => {
  const jobs = []; for (let i = 0; i < N; i++) jobs.push(run(['cr-rules.js'], { SHARD: i + '/' + N }));
  if (!process.env.NO_MOBILE) jobs.push(run(['mobile.js'], {}));
  const sample = require('fs').existsSync(require('path').join(dir, 'behaviour-sample.json')), sweep = () => sample ? run(['behaviour.js'], { SAMPLE: '1', SHARDS: '5', ONLY: '' }) : { code: 1, out: 'behaviour-sample.json is missing: run build-behaviour.py, then build-behaviour-sample.js (see README.md)' };
  const res = await Promise.all(jobs), sw = await sweep(), lords = ['lords-cards.json', 'behaviour-cards.json'].some(f => require('fs').existsSync(require('path').join(dir, f))) ? await run(['lords.js'], {}) : { code: 1, out: 'lords-cards.json is missing: run build-behaviour.py, then FULL=1 node lords.js (see README.md)' }; let bad = 0;   // lords.js: every card that gives a group a bonus (v0.99.140)
  const tests = [];
  res.slice(0, N).forEach((r, i) => { const m = r.out.match(/^SHARDJSON (.*)$/m); if (!m) { bad++; console.log('Group ' + i + ' of the rules checks stopped:\n' + r.out.slice(-3000)); return; } tests.push(...JSON.parse(m[1])); for (const l of r.out.split('\n')) if (/PAGEERROR/.test(l)) console.log('group ' + i + ': ' + l); });
  tests.sort((a, b) => a.k - b.k);
  console.log('\nRULES CHECK (Comprehensive Rules, 6 November 2026)\n');
  for (const t of tests) console.log((t.ok ? 'PASS' : 'FAIL') + '  CR ' + t.rule.padEnd(14) + t.name + (t.ok ? '' : '\n        -> ' + t.why));
  const pass = tests.filter(t => t.ok).length; console.log('\n' + pass + '/' + tests.length + ' pass'); if (pass !== tests.length) bad++;
  // every test must have run: a test placed below the groups' stop line in cr-rules.js would be skipped without this (v0.99.138)
  if (!process.env.ONLY) { const all = (require('fs').readFileSync(require('path').join(dir, 'cr-rules.js'), 'utf8').match(/^  await T\(/gm) || []).length, ran = new Set(tests.map(t => t.k)), miss = []; for (let k = 0; k < all; k++) if (!ran.has(k)) miss.push(k);
    if (miss.length) { bad++; console.log(`NOT RUN: ${miss.length} of the ${all} rules checks didn't run (test numbers ${miss.slice(0, 20).join(', ')}): move them above the SHARDJSON line in cr-rules.js`); } }
  console.log('\nSlowest tests:'); for (const t of tests.slice().sort((a, b) => b.ms - a.ms).slice(0, 12)) console.log('  ' + (t.ms / 1000).toFixed(1).padStart(5) + 's  ' + t.rule);
  if (!process.env.NO_MOBILE) { const m = res[N].out.split('\n').filter(l => /^(PASS|FAIL)|\d+\/\d+ pass/.test(l)); console.log('\nPHONE CHECKS\n' + m.filter(l => /^FAIL|pass$/.test(l)).join('\n')); if (!/^(\d+)\/\1 pass/m.test(res[N].out)) bad++; }
  { const l = sw.out.split('\n').filter(x => x.trim()); console.log('\nCARD BEHAVIOUR (sample)\n' + (sw.code ? l.slice(-40) : l.slice(-1)).join('\n')); if (sw.code) bad++; }
  { const l = lords.out.split('\n').filter(x => x.trim()); console.log('\nGROUP BONUSES\n' + (lords.code ? l.slice(-40) : l.slice(-1)).join('\n')); if (lords.code) bad++; }
  console.log('\nWall time ' + Math.round((Date.now() - t0) / 1000) + 's (' + N + ' groups' + (process.env.NO_MOBILE ? '' : ' and the phone checks') + ' side by side)');
  process.exitCode = bad ? 1 : 0;
})();
