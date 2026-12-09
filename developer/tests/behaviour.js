// Card-behaviour sweep: plays real cards and checks what they DO, not only how the app reads them.
// Witherbloom Charm was "understood" and still did the wrong thing; this finds that kind of mistake for every card with the same wording.
//
// How it works: a small reader in this file, separate from the app's, turns a rules text into the changes the Comprehensive Rules ask for
// ("Draw two cards." = hand +2, library -2). Only wordings with one possible meaning are read; every other card is left out, never guessed.
// The card is then played through the app's real path (cast, choose targets, resolve) on a fixed board, and the WHOLE game is compared:
// anything that changed and should not have is a failure too. The targets the app offers are compared with the ones the text allows.
//
//   python build-behaviour.py C:/path/oracle-cards.jsonl.gz behaviour-cards.json     (once, or after a new card file)
//   python inject.py && node behaviour.js                    every family; a summary, then each failing wording with example cards
//   ONLY='destroy' node behaviour.js                         only wordings (families) that match
//   CARD='Divination|Night\'s Whisper' node behaviour.js     only these cards, with details
//   LAST=1 node behaviour.js                                 only the cards that failed last time
//   MAX=40 node behaviour.js                                 at most 40 cards of each wording (default: all)
//   SAMPLE=1 node behaviour.js                               the small sample kept in behaviour-sample.json (run-checks.js runs it every time)
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const SHARDS = +(process.env.SHARDS || 4), MAX = +(process.env.MAX || 0), VERB = !!process.env.CARD;
const DATA = path.join(__dirname, process.env.SAMPLE ? 'behaviour-sample.json' : 'behaviour-cards.json'), ALL = JSON.parse(fs.readFileSync(DATA, 'utf8'));
const R = require('./behaviour-reader.js');

// ---- which cards, and what each should do
const only = process.env.ONLY ? new RegExp(process.env.ONLY, 'i') : null, card = process.env.CARD ? new Set(process.env.CARD.split('|').map(s => s.toLowerCase())) : null;
const LAST = path.join(__dirname, 'behaviour-result.json'), again = process.env.LAST ? new Set(JSON.parse(fs.readFileSync(LAST, 'utf8')).filter(x => x.bad.length).map(x => x.name)) : null;
const seen = new Set(), jobs = [], per = new Map();
for (const c of ALL) {
  if (c.layout !== 'normal' || c.card_faces || seen.has(c.name)) continue; seen.add(c.name);
  if (card && !card.has(c.name.toLowerCase())) continue; if (again && !again.has(c.name)) continue;
  const js = [].concat(R.read(c) || []); if (!js.length) { if (card) console.log(`${c.name}: not a wording this sweep judges`); continue; }
  for (const j of js) { if (only && !j.fams.some(f => only.test(f))) continue;
  const key = j.ctx + ' | ' + j.fams.join(' + '); j.key = key; if (MAX && (per.get(key) || 0) >= MAX) continue; per.set(key, (per.get(key) || 0) + 1);
  jobs.push(j); }
}
console.log(`${jobs.length} cards to play, ${per.size} different wordings`);

async function shard(list) {
  const b = await chromium.launch(), p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(), out = [];
  await p.route(/^https?:\/\//, r => r.abort()); p.setDefaultTimeout(120000); let perr = ''; p.on('pageerror', e => { perr = perr || e.message; }); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { try { localStorage.setItem('mtgpt.welcomeSeen', 'true'); localStorage.setItem('mtgpt.hallStart', 'false'); } catch (e) {} });
  await p.goto('file://' + __dirname + '/pt/index.html'); await p.setInputFiles('#fileCards', DATA);
  await p.waitForFunction(() => /Card data: [\d,]+/.test(document.querySelector('#dbStatus').textContent)); await p.waitForTimeout(400);
  await p.click('#overlay >> text=Import a deck'); await p.fill('.modal input[type=text]', 'Sweep'); await p.fill('.modal textarea', '20 Forest\n20 Island\n20 Swamp'); await p.click('.modal footer >> text=Save').catch(() => {}); await p.waitForTimeout(400);
  await p.click('#btnNew').catch(() => {}); await p.click('#overlay >> text=Keep').catch(() => {}); await p.waitForTimeout(1200);
  await p.evaluate(R.page);   // installs window.__sweep
  for (let i = 0; i < list.length; i += 10) { const part = list.slice(i, i + 10); perr = '';
    let r; try { r = await p.evaluate(js => window.__sweep(js), part); } catch (e) { r = part.map(j => ({ name: j.name, bad: ['threw: ' + String(e.message).split('\n')[0]] })); }
    r.forEach((x, k) => out.push(Object.assign(x, { key: part[k].key, tx: part[k].tx, tag: part[k].tag || '', perr }))); }
  await b.close(); return out;
}
(async () => { const t0 = Date.now(), n = Math.min(SHARDS, Math.max(1, Math.ceil(jobs.length / 10)));
  const res = (await Promise.all(Array.from({ length: n }, (_, i) => shard(jobs.filter((_, k) => k % n === i))))).flat();
  const bad = res.filter(x => x.bad.length), groups = new Map();
  for (const x of bad) { const k = x.key + ' => ' + x.bad.map(s => s.replace(/\d+/g, '#')).join('; ').slice(0, 140); (groups.get(k) || groups.set(k, []).get(k)).push(x); }
  if (VERB) for (const x of res) console.log(`${x.bad.length ? 'FAIL' : 'ok  '} ${x.name}${x.tag}  [${x.key}]${x.bad.length ? '\n     ' + x.bad.join('\n     ') + '\n     log: ' + (x.log || []).slice(-6).join(' / ') : ''}${x.perr ? '\n     page error: ' + x.perr : ''}`);
  if (!VERB && !process.env.SAMPLE) fs.writeFileSync(LAST, JSON.stringify(res));
  if (!VERB) for (const [k, v] of [...groups].sort((a, b) => b[1].length - a[1].length).slice(0, +(process.env.TOP || 40))) console.log(`${String(v.length).padStart(4)}  ${k}\n        ${v.slice(0, 4).map(x => x.name + x.tag).join(', ')}`);
  console.log(`\nBEHAVIOUR: ${res.length - bad.length}/${res.length} cards do what their text says (${per.size} wordings, ${Math.round((Date.now() - t0) / 1000)} s)${groups.size ? `; ${groups.size} kinds of failure` : ''}`);
  process.exit(bad.length ? 1 : 0); })();
