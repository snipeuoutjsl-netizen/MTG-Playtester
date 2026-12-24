// Every card the engine reads: its reading against the stored list and against its own text (readings.js, meaning.js), and played (play-all.js).
const { T, ok } = require('./harness');
module.exports = async () => {
  const { readAll, compare } = require('./readings');
  const now = readAll(), d = compare(now.out), n = Object.keys(now.out).length;
  await T('readings', n + ' cards read in full, each as stored (node developer/engine/tests/readings.js shows the differences)', () => ok(!d.lost.length && !d.differ.length && !d.gained.length && !d.printed.length,
    'no longer read: ' + (d.lost.slice(0, 8).join('; ') || 'none') + '. Read differently: ' + (d.differ.slice(0, 8).join('; ') || 'none') + '. Newly read: ' + d.gained.length + '. Text changed: ' + d.printed.length));
  await T('meaning', 'every reading says what the card says', () => ok(!now.suspect.length, now.suspect.length + ': ' + now.suspect.slice(0, 6).join(' | ')));
  const r = await require('./play-all').all(+process.env.PLAY_EVERY || 12);
  await T('playing', r.played + ' of them played through without an error (all: node developer/engine/tests/play-all.js)', () => ok(r.played > 0 && !r.bad.length, r.bad.slice(0, 6).join(' | ')));
};
