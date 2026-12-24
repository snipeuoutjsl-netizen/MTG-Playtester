// What the engine reads on every card, kept as fingerprints (no card text), so a change to the translator that alters any card shows up.
//   node developer/engine/tests/readings.js            compare with the stored list: cards lost, read differently, or newly read
//   node developer/engine/tests/readings.js --show 40  also print the old and new reading (the old ones need the local copy that --update writes)
//   node developer/engine/tests/readings.js --update   store what is read now, after looking at the differences
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const FILE = path.join(__dirname, 'readings.json'), LOCAL = path.join(__dirname, '..', '..', 'tests', 'readings-full.json');   // LOCAL is git-ignored
const { E, RAW } = require('./harness');
const { problems } = require('./meaning');
const short = s => crypto.createHash('sha1').update(s).digest('base64').replace(/[+/=]/g, '').slice(0, 8);
const strip = x => JSON.stringify(x, (k, v) => (k === 'said' ? undefined : v));
const text = c => JSON.stringify([c.mana_cost, c.type_line, c.oracle_text, c.power, c.toughness, c.loyalty, (c.card_faces || []).map(f => [f.name, f.mana_cost, f.type_line, f.oracle_text, f.power, f.toughness, f.loyalty])]);

function readAll() {
  const out = {}, full = {}, suspect = []; let cards = 0;
  for (const [name, c] of RAW) {
    if (name !== c.name || /token|emblem/.test(c.layout)) continue;
    cards++; let d; try { d = E.cardDef(c); } catch (e) { continue; }
    if (d.playable === false || (d.unread && d.unread.length)) continue;
    const r = strip(d.faces.map(f => ({ name: f.name, cost: f.cost, types: [f.supertypes, f.types, f.subtypes], colors: f.colors, pt: [f.power, f.toughness, f.loyalty], abilities: f.abilities })));
    out[name] = short(text(c)) + short(r); full[name] = r;
    for (const p of problems(E, c, d)) suspect.push(name + ': ' + p);
  }
  return { cards, out, full, suspect };
}
// How it differs from the stored list. The first 8 letters stand for the card's own text, the rest for what was read from it.
function compare(out) {
  const was = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {}, lost = [], differ = [], printed = [], gained = [];
  for (const k of new Set(Object.keys(was).concat(Object.keys(out)))) {
    if (!out[k]) lost.push(k); else if (!was[k]) gained.push(k); else if (was[k] !== out[k]) (was[k].slice(0, 8) === out[k].slice(0, 8) ? differ : printed).push(k);
  }
  return { lost, differ, printed, gained };
}
module.exports = { readAll, compare };

if (require.main === module) {
  const args = process.argv.slice(2), now = readAll(), n = Object.keys(now.out).length;
  if (args.includes('--update')) {
    fs.writeFileSync(FILE, '{\n' + Object.keys(now.out).sort().map(k => JSON.stringify(k) + ':' + JSON.stringify(now.out[k])).join(',\n') + '\n}\n'); fs.writeFileSync(LOCAL, JSON.stringify(now.full));
    console.log('stored ' + n + ' readings');
  }
  const old = args.includes('--show') && fs.existsSync(LOCAL) ? JSON.parse(fs.readFileSync(LOCAL, 'utf8')) : {};
  const { lost, differ, printed, gained } = compare(now.out);
  const say = (t, l) => { if (l.length) console.log(t + ' (' + l.length + '): ' + l.slice(0, 40).join('; ') + (l.length > 40 ? ' ...' : '')); };
  console.log(n + ' of ' + now.cards + ' cards read in full'); say('NO LONGER READ', lost); say('READ DIFFERENTLY', differ); say('newly read', gained); say('the card\'s own text changed', printed);
  if (args.includes('--show')) for (const k of differ.slice(0, +args[args.indexOf('--show') + 1] || 20)) console.log('\n' + k + '\n  was ' + (old[k] || '(no local copy)') + '\n  now ' + now.full[k]);
  if (now.suspect.length) console.log('READINGS THAT DON\'T MATCH THE TEXT (' + now.suspect.length + ')\n  ' + now.suspect.slice(0, +process.env.MAX || 60).join('\n  '));
  if (lost.length || differ.length || gained.length || printed.length) console.log('Look at each difference, then store the new readings with --update.');
  process.exitCode = lost.length || differ.length || gained.length || printed.length || now.suspect.length ? 1 : 0;
}
