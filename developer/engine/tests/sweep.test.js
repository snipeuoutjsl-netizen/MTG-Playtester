// Every card the engine reads: its reading against the stored list and against its own text (readings.js, meaning.js), and played (play-all.js).
const { T, ok } = require('./harness');
module.exports = async () => {
  const { readAll, compare } = require('./readings');
  const now = readAll(), d = compare(now.out), n = Object.keys(now.out).length;
  await T('readings', n + ' cards read in full, each as stored (node developer/engine/tests/readings.js shows the differences)', () => ok(!d.lost.length && !d.differ.length && !d.gained.length && !d.printed.length,
    'no longer read: ' + (d.lost.slice(0, 8).join('; ') || 'none') + '. Read differently: ' + (d.differ.slice(0, 8).join('; ') || 'none') + '. Newly read: ' + d.gained.length + '. Text changed: ' + d.printed.length));
  await T('meaning', 'every reading says what the card says', () => ok(!now.suspect.length, now.suspect.length + ': ' + now.suspect.slice(0, 6).join(' | ')));
  const { E, RAW, def } = require('./harness'), wrong = []; let k = 0, seen = 0;
  for (const [n, c] of RAW) {
    if (n !== c.name || /token|emblem/.test(c.layout) || k++ % 8) continue; const d = E.cardDef(c), g = E.gapsOf(d); if (d.playable) { if (g.length) wrong.push(n + ' is read, but has a cause'); continue; } seen++;
    const text = [c.oracle_text || ''].concat((c.card_faces || []).map(f => f.oracle_text || '')).join('\n').replace(/\s*\([^()]*\)/g, '');
    if (!g.length) wrong.push(n + ' has no cause'); for (const x of g) if (x.parts && !text.includes(x.parts.join(''))) wrong.push(n + ': "' + x.parts.join('') + '" is not printed on it');
  }
  await T('causes', seen + ' cards that are not read in full each say why, in their own printed words', () => ok(seen > 1000 && !wrong.length, wrong.slice(0, 6).join(' | ')));
  await T('causes', 'a keyword, a mana symbol, a kind of card and the place in a sentence are told apart', () => {
    const is = (n, ...want) => { const got = E.gapsOf(def(n)).map(x => x.kind + ':' + (x.name || (x.parts && x.parts[1]) || '')); ok(want.every(w => got.includes(w)), n + ': ' + got.join(', ')); };
    is('Gravel Slinger', 'keyword:Morph'); is('Spectral Procession', 'mana:{2/W}'); is('Nirkana Cutthroat', 'layout:leveler'); is('Lavinia, Foil to Conspiracy', 'words:during an opponent\'s turn'); is('Graveyard Trespasser // Graveyard Glutton', 'keyword:Daybound', 'keyword:Nightbound');
  });
  const r = await require('./play-all').all(+process.env.PLAY_EVERY || 12);
  await T('playing', r.played + ' of them played through without an error (all: node developer/engine/tests/play-all.js)', () => ok(r.played > 0 && !r.bad.length, r.bad.slice(0, 6).join(' | ')));
};
