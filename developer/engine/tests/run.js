// Runs the new engine's checks:  node developer/engine/tests/run.js
const h = require('./harness');
(async () => {
  const t0 = Date.now();
  console.log('NEW ENGINE: RULES CORE (Comprehensive Rules, ' + h.E.CR_DATE + ')\n');
  await require('./core.test.js')();
  console.log('\nNEW ENGINE: THE 32 DESIGN-TEST CARDS\n');
  await require('./cards.test.js')();
  console.log('\nNEW ENGINE: THE 14 CARDS OF PART 2, MECHANIC BY MECHANIC\n');
  await require('./cards-part2.test.js')();
  console.log('\nNEW ENGINE: THE MOST PLAYED CARDS IN STANDARD AND MODERN\n');
  await require('./top-cards.test.js')();
  const r = h.done();
  console.log('\n' + r.pass + '/' + (r.pass + r.fail) + ' pass (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)');
  if (r.fail) console.log('Failing: ' + r.failures.join('; '));
  process.exitCode = r.fail ? 1 : 0;
})();
