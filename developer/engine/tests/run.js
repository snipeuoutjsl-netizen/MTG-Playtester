// Runs the new engine's checks:  node developer/engine/tests/run.js
// The parts don't depend on each other, so each runs in a process of its own, side by side. One part alone: node run.js rules
const { spawn } = require('child_process');
const PARTS = {
  rules: [['RULES CORE (Comprehensive Rules)', './core.test.js'], ['THE 32 DESIGN-TEST CARDS', './cards.test.js'], ['THE 14 CARDS OF PART 2, MECHANIC BY MECHANIC', './cards-part2.test.js'], ['THE MOST PLAYED CARDS IN STANDARD AND MODERN', './top-cards.test.js'], ['PLAYED WRONGLY ONCE', './right-play.test.js'], ['POPULAR CARDS, WORDING BY WORDING', './popular.test.js']],
  sweep: [['EVERY CARD THE ENGINE READS', './sweep.test.js']],
  commander: [['COMMANDER (903)', './commander.test.js', 'rest']],
  commander4: [['COMMANDER, FOUR PLAYERS', './commander.test.js', 'four']],
  opponent: [['THE COMPUTER OPPONENT', './opponent.test.js', 'rest']],
  table: [['THE SHARED GAME', './table.test.js']],
  screen: [['WHAT THE SCREEN SHOWS AND ASKS', './screen.test.js']],
  four: [['THE COMPUTER OPPONENT, FOUR PLAYERS', './opponent.test.js', 'four']]
};
const one = process.argv[2];
(async () => {
  if (one) {
    const h = require('./harness');
    for (const [title, file, part] of PARTS[one]) { console.log('NEW ENGINE: ' + title + '\n'); await require(file)(part); console.log(''); }
    const r = h.done(); console.log('@' + JSON.stringify({ pass: r.pass, fail: r.fail, failures: r.failures }));
    return;
  }
  const t0 = Date.now();
  const runs = Object.keys(PARTS).map(p => new Promise(end => { let out = ''; const c = spawn(process.execPath, [__filename, p]); c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); c.on('close', () => end({ p, out })); }));
  let pass = 0, fail = 0; const failures = [];
  for (const run of runs) {
    const { p, out } = await run, at = out.lastIndexOf('\n@{'); console.log(at < 0 ? out : out.slice(0, at));
    if (at < 0) { fail++; failures.push(p + ' stopped before its end'); continue; }
    const r = JSON.parse(out.slice(at + 2)); pass += r.pass; fail += r.fail; failures.push(...r.failures);
  }
  console.log(pass + '/' + (pass + fail) + ' pass (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
  if (fail) console.log('Failing: ' + failures.join('; '));
  process.exitCode = fail ? 1 : 0;
})();
