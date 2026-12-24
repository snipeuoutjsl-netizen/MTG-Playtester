// The full game against the computer (src/98-full-game.js), played in a real browser by clicking what a person would click: on a desktop window, a phone
// held sideways and a phone held upright. Run after inject.py:  node full-game.js   (SHOTS=<folder> saves pictures, GAMES=n plays n more whole games)
const fs = require('fs'), path = require('path'), os = require('os'), { chromium } = require('playwright');
const file = path.join(__dirname, 'behaviour-cards.json'); if (!fs.existsSync(file)) { console.log('behaviour-cards.json is missing: run build-behaviour.py (see README.md)'); process.exit(1); }
const src = fs.readFileSync(path.join(__dirname, '..', 'src', '98-full-game.js'), 'utf8'), want = new Set([...src.matchAll(/[|"]\d+ ([^|"]+)/g)].map(m => m[1]).concat([...src.matchAll(/cmd: '([^']+)'/g)].map(m => m[1]), ['Chaos Warp', 'Bruna, the Fading Light', 'Fire // Ice', 'Counterspell']));
const byName = new Map(); for (const c of JSON.parse(fs.readFileSync(file, 'utf8'))) { if (c.layout === 'token') continue; for (const n of [c.name, c.name.split(' // ')[0]]) if (want.has(n) && !byName.has(c.name)) byName.set(c.name, c); }
const cards = path.join(os.tmpdir(), 'full-game-cards-' + process.pid + '.json'); fs.writeFileSync(cards, JSON.stringify([...byName.values()]));
const SHOTS = process.env.SHOTS, res = [], ok = (n, c, why) => { res.push(!!c); console.log((c ? 'PASS  ' : 'FAIL  ') + n + (c ? '' : '\n        -> ' + why)); };
const VIEWS = {
  desktop: { viewport: { width: 1440, height: 860 } }, small: { viewport: { width: 1180, height: 700 } },
  sideways: { viewport: { width: 844, height: 390 }, screen: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' },
  upright: { viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' }
};
async function open(b, view) {
  const p = await (await b.newContext(VIEWS[view])).newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && /full game/.test(m.text())) p.errs.push(m.text()); });
  await p.route(/^https?:\/\//, r => r.abort()); await p.addInitScript(() => { try { localStorage.setItem('mtgpt.welcomeSeen', 'true'); } catch (e) { /* no storage */ } }); await p.goto('file://' + __dirname.replace(/\\/g, '/') + '/pt/index.html');
  await p.setInputFiles('#fileCards', cards); await p.waitForFunction(() => window.__live && __live('cardCount') > 100); await p.evaluate(() => { document.getElementById('modalRoot').replaceChildren(); }); return p;
}
const live = (p, code) => p.evaluate(c => window.__live(c), code);
async function begin(p, deck, o = {}) {
  await p.evaluate(() => __live('openFullGame')()); await p.selectOption('.fg-setup select[aria-label="Your deck"]', deck); if (o.opp) await p.selectOption('.fg-setup select[aria-label="Opponents"]', String(o.opp)); if (o.first) await p.selectOption('.fg-setup select[aria-label="Who goes first"]', o.first);
  if (o.speed) await p.evaluate(() => { const l = __live('lsSet'); l('mtgpt.fullGamePref', { speed: 'fast' }); });
  await p.waitForFunction(() => { const x = document.querySelector('.fg-setup footer .primary'); return x && !x.disabled; }, null, { timeout: 30000 }); await p.click('.fg-setup footer .primary'); await p.waitForSelector('#fg');
}
const state = p => p.evaluate(() => { const F = __live('FG'); if (!F || !F.s) return { none: true }; const s = F.s, q = F.asks ? s.ask : null, box = !!document.querySelector('#modalRoot .backdrop'); return { box, over: s.over, winner: s.winner, n: s.turn.n, active: s.turn.active, step: s.turn.step, seat: s.seat, ask: q && q.type, min: q && q.min, max: q && q.max, sel: F.sel.length, panel: !document.querySelector('#fg .fg-panel').hidden, flash: !document.querySelector('#fg .fg-flash').hidden && document.querySelector('#fg .fg-flash').textContent, stack: s.stack.length, foes: s.players.length - 1 }; });
// One decision, made with clicks on what is on the screen. mem remembers what was already tried this turn, so it doesn't use one ability for ever.
async function act(p, mem) {
  const s = await state(p); if (s.none || !s.ask) return s; if (mem.turn !== s.n) { mem.turn = s.n; mem.used = {}; } const primary = () => p.evaluate(() => { const b = document.querySelector('#fg .fg-panel:not([hidden]) .fg-pf .primary:not(:disabled)') || document.querySelector('#fg .fg-bar .primary:not(:disabled)'); if (b) b.click(); return !!b; });
  const tap = sel => p.evaluate(x => { const l = [...document.querySelectorAll(x)].filter(e => e.getBoundingClientRect().width > 0); if (l.length) l[Math.floor(Math.random() * l.length)].click(); return l.length; }, sel);
  if (s.ask === 'priority') {
    const id = await p.evaluate(used => { const F = __live('FG'), land = F.s.ask.actions.find(a => a.do.act === 'land'), l = land ? [land] : F.s.ask.actions.filter(a => a.ok && !a.mana && (used[a.id + a.text] || 0) < 2), a = l[Math.floor(Math.random() * l.length)]; if (!a) return null; const t = F.tiles.get(a.id); if (!t || !t.isConnected) return { gone: a.text }; return { id: a.id, text: a.text, key: a.id + a.text }; }, mem.used);
    if (id && id.gone) throw new Error('nothing to click for: ' + id.gone); if (!id || mem.no > 2) { mem.no = 0; await primary(); return s; } mem.used[id.key] = (mem.used[id.key] || 0) + 1;
    await p.evaluate(x => { document.querySelector(`#fg .fgc[data-id="${x.id}"]`).click(); const m = document.querySelector('#fg .fg-pop'); if (m) { const b = [...m.querySelectorAll('button')].find(y => !/^\s*T\s*: Add/.test(y.textContent)) || m.querySelector('button'); b.click(); } }, id); return s;
  }
  if (s.ask === 'chooseTargets' || s.ask === 'chooseNewTargets') { if (s.min === 0 || s.sel >= s.min) { if (await primary()) return s; } if (s.panel) await tap('#fg .fg-panel .fg-pk:not(.sel)'); else await tap('#fg .fgc.can:not(.sel), #fg .fg-who.can:not(.sel)'); return s; }
  if (s.ask === 'chooseCards') { if (s.sel < Math.max(s.min, s.min === 0 ? 1 : 0)) { if (await tap(s.panel ? '#fg .fg-panel .fg-pk:not(.sel)' : '#fg .fgc.can:not(.sel)')) return s; } await primary(); return s; }
  if (s.ask === 'declareAttackers') { if (!s.sel && Math.random() < .8) { await p.evaluate(() => { [...document.querySelectorAll('#fg .fg-bar button')].find(b => b.textContent === 'All attack').click(); }); } await primary(); return s; }
  if (s.ask === 'declareBlockers') { if (!mem.blocked) { mem.blocked = 1; await tap('#fg .fgc.can:not(.atk):not(.sel)'); await tap('#fg .fgc.atk.can'); } else mem.blocked = 0; if (mem.blocked === 0 || s.sel) { mem.blocked = 0; await primary(); } return s; }
  if (['chooseModes', 'chooseColor', 'chooseOption', 'chooseCost', 'chooseReplacement', 'chooseDefender', 'orderTriggers'].includes(s.ask)) { if (!await primary()) await tap('#fg .fg-panel .fg-opts button:not(:disabled):not(.sel)'); return s; }
  await primary(); return s;
}
async function play(p, ms, each) {
  const mem = { used: {}, no: 0 }, t0 = Date.now(), seen = {}; let s, last = '', still = Date.now(), n = 0;
  while (Date.now() - t0 < ms) {
    s = await act(p, mem); if (s.over) break; if (s.flash) mem.no++; if (s.ask) { seen[s.ask] = (seen[s.ask] || 0) + 1; n++; if (each) await each(s, n); }
    const k = [s.n, s.step, s.ask, s.sel, s.stack].join(); if (k !== last) { last = k; still = Date.now(); } else if (Date.now() - still > 25000) throw new Error('the game stands still at ' + JSON.stringify(s)); await p.waitForTimeout(s.ask ? 25 : 60);
  }
  return { s, seen, n, secs: Math.round((Date.now() - t0) / 1000) };
}
const shot = async (p, name) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, name + '.png') }); };
// Nothing that matters is cut off or lies outside the window.
const layout = p => p.evaluate(() => { const W = innerWidth, H = innerHeight, bad = []; for (const x of ['.fg-top', '.fg-foes', '.fg-mine', '.fg-bar', '.fg-hand']) { const r = document.querySelector('#fg ' + x).getBoundingClientRect(); if (r.left < -1 || r.top < -1 || r.right > W + 1 || r.bottom > H + 1 || r.width < 40 || r.height < 20) bad.push(x + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round) + ' of ' + W + 'x' + H); }
  for (const t of document.querySelectorAll('#fg .fg-row .fgc, #fg .fg-hand .fgc')) { const r = t.getBoundingClientRect(), f = t.parentElement.getBoundingClientRect(); if (r.left < f.left - 14 || r.right > f.right + 14) bad.push('a card sticks out of its row: ' + t.getAttribute('aria-label') + ' ' + [r.left - f.left, r.right - f.right].map(Math.round)); if (r.width < 30) bad.push('a card is ' + Math.round(r.width) + ' wide'); }
  for (const b of document.querySelectorAll('#fg .fg-bar button')) { const r = b.getBoundingClientRect(); if (b.scrollWidth > b.clientWidth + 2 || r.right > W || r.bottom > H) bad.push('button cut off: ' + b.textContent); } if (document.documentElement.scrollWidth > W + 1) bad.push('the page scrolls sideways'); return [...new Set(bad)].slice(0, 6); });

(async () => {
  const b = await chromium.launch(), only = process.env.ONLY, T = async (name, fn) => { if (only && !name.includes(only)) return; let p; try { await fn(async v => (p = await open(b, v))); if (p && p.errs.length) ok(name + ' (no errors)', false, p.errs.slice(0, 3).join(' | ')); } catch (e) { ok(name, false, e.message.split('\n')[0] + (p && p.errs.length ? ' | ' + p.errs[0] : '')); if (p) await shot(p, 'fail-' + name.replace(/\W+/g, '-')).catch(() => {}); } finally { if (p) await p.context().close(); } };
  const jobs = [
    () => T('setup', async open => {
      const p = await open('desktop'); const r = await p.evaluate(async () => { const D = __live('FG_DECKS'), out = []; for (const n in D) { const d = __live('fgDeck')('ready', n), c = d.missing.length ? null : await __live('fgCheck')(d); out.push([n, d.deck.length + d.commanders.length, d.missing.length, c ? c.bad.length + c.edh.length : 'no data']); } return out; });
      ok('setup: every ready-made deck has 60 or 100 cards, all read in full, and the Commander ones are legal', r.every(x => (x[1] === 60 || x[1] === 100) && !x[2] && x[3] === 0), JSON.stringify(r));
      await p.evaluate(() => { __live('saveDecks')({ Mine: { text: '56 Mountain\n4 Chaos Warp\n1 Bruna, the Fading Light' }, Small: { text: '10 Mountain' } }); __live('openFullGame')('Mine'); }); await p.waitForFunction(() => /can’t be played yet/.test(document.querySelector('.fg-status').textContent)); await shot(p, 'setup-refused');
      const t = await p.evaluate(() => [document.querySelector('.fg-status').textContent, document.querySelector('.fg-setup footer .primary').disabled]); ok('setup: a deck with cards the engine can’t read is refused, and they are named', /Chaos Warp/.test(t[0]) && /Bruna/.test(t[0]) && t[1], JSON.stringify(t));
      await p.selectOption('.fg-setup select[aria-label="Your deck"]', 'own:Small'); await p.waitForFunction(() => /needs at least 40/.test(document.querySelector('.fg-status').textContent)); ok('setup: a deck that is too small is refused', true);
    }),
    ...[['desktop', 'ready:Goblins', {}], ['sideways', 'ready:Shadows', {}], ['upright', 'ready:Wild Growth', {}]].map(([v, d, o]) => () => T('game ' + v, async open => {
      const p = await open(v), bad = []; let asked = 0; await begin(p, d, Object.assign({ first: 'me', speed: 1 }, o)); await p.waitForFunction(() => __live('FG') && __live('FG').asks); await p.waitForTimeout(400); await shot(p, v + '-0-mulligan');
      const r = await play(p, 150000, async (s, n) => { if (n % 12 === 0) { await p.waitForTimeout(380); bad.push(...(await layout(p))); } if (SHOTS && (n === 14 || n === 40 || (s.ask === 'declareBlockers' && !asked++))) await shot(p, v + '-' + n + '-' + s.ask); });
      await p.waitForTimeout(1100); await shot(p, v + '-end'); ok(`game ${v}: a whole game can be played by clicking (${r.n} decisions, turn ${r.s.n}, ${r.secs} s)`, r.s.over, JSON.stringify([r.s, r.seen])); ok(`game ${v}: everything stays inside the window`, !bad.length, [...new Set(bad)].slice(0, 4).join(' | '));
      ok(`game ${v}: the result is shown`, await p.evaluate(() => !!document.querySelector('.fg-end')), 'no result window');
    })),
    () => T('commander', async open => {
      const p = await open('desktop'), bad = []; await begin(p, 'ready:Krenko’s Mob', { first: 'me', opp: 3, speed: 1 }); await p.waitForFunction(() => __live('FG') && __live('FG').asks); const r = await play(p, 70000, async (s, n) => { if (n % 10 === 0) { await p.waitForTimeout(380); bad.push(...(await layout(p))); } if (SHOTS && n === 30) await shot(p, 'commander-30'); }); await shot(p, 'commander-end');
      const c = await p.evaluate(() => { const s = __live('FG').s; return [s.players.length, s.players.every(x => x.commanders && x.commanders.length === 1), document.querySelectorAll('#fg .fg-who').length]; }); ok(`commander: four players, each with a commander (turn ${r.s.n} after ${r.secs} s)`, c[0] === 4 && c[1] && c[2] === 4 && (r.s.over || r.s.n > 3), JSON.stringify([c, r.s])); ok('commander: everything stays inside the window', !bad.length, [...new Set(bad)].slice(0, 4).join(' | '));
    }),
    () => T('saved', async open => {
      const p = await open('desktop'); await begin(p, 'ready:Goblins', { first: 'me', speed: 1 }); await p.waitForFunction(() => __live('FG') && __live('FG').asks); const mem = { used: {}, no: 0 }; for (let i = 0; i < 400; i++) { const s = await act(p, mem); if (s.over || (s.n >= 4 && s.active === s.seat)) break; await p.waitForTimeout(40); }
      await p.waitForFunction(() => { const F = __live('FG'); return F.asks && F.s.ask.type === 'priority'; }, null, { timeout: 30000 }).catch(() => {}); const look = () => p.evaluate(() => { const s = __live('FG').s; return JSON.stringify([s.turn, s.players.map(x => [x.life, x.hand, x.library, x.battlefield.length]), s.hand.map(i => s.cards[i].name)]); }); const a = await look(); await p.evaluate(() => __live('fgClose')());
      ok('saved: leaving takes the game off the screen', await p.evaluate(() => !document.getElementById('fg') && !document.body.classList.contains('fg-on'))); await p.reload(); await p.waitForFunction(() => window.__live && __live('cardCount') > 100); await p.evaluate(() => { document.getElementById('modalRoot').replaceChildren(); __live('openFullGame')(); }); await p.click('.fg-setup footer button:has-text("Continue")'); await p.waitForFunction(() => __live('FG') && __live('FG').asks, null, { timeout: 30000 }); const z = await look(); ok('saved: after closing the app the game goes on where it was', a === z, a + '\n           ' + z);
      await p.keyboard.press('Escape'); await p.click('.modal button:has-text("Concede")'); await p.click('.modal footer button.danger'); await p.waitForFunction(() => __live('FG').s.over); await p.waitForTimeout(1100); const e = await p.evaluate(() => [__live('FG').s.winner, !!document.querySelector('.fg-end'), localStorage.getItem('mtgpt.fullGame')]); ok('saved: conceding ends the game, and nothing is left to continue', e[0] === 1 && e[1] && (e[2] === 'null' || e[2] == null), JSON.stringify(e));
    }),
    () => T('goldfish', async open => {
      const p = await open('desktop'); await p.evaluate(() => { __live('saveDecks')({ Mine: { text: '30 Mountain\n30 Lightning Bolt' } }); __live('lsSet')('mtgpt.current', 'Mine'); __live('refreshDeckSelect')(); __live('beginWith')('Mine'); }); await p.waitForTimeout(900); const look = () => p.evaluate(() => JSON.stringify([__d.state.hand.map(c => c.name), __d.state.library.length, __d.state.life])); const a = await look(); await begin(p, 'ready:Shadows', { speed: 1 }); await play(p, 6000); await p.evaluate(() => __live('fgClose')()); ok('goldfish: a goldfish game in progress is untouched by a full game', a === await look(), a);
    })
  ];
  for (let i = 0; i < +(process.env.GAMES || 0); i++) jobs.push(() => T('extra ' + i, async open => { const p = await open(['desktop', 'small', 'sideways', 'upright'][i % 4]), D = ['Goblins', 'Knights and Angels', 'Wild Growth', 'Tides and Tempests', 'Shadows'][i % 5]; await begin(p, 'ready:' + D, { speed: 1, opp: 1 + (i % 7 === 6 ? 1 : 0) }); const r = await play(p, 200000); ok(`extra ${i}: ${D}, ${r.n} decisions, turn ${r.s.n}, ${r.secs} s`, r.s.over, JSON.stringify([r.s, r.seen])); }));
  const N = +(process.env.AT_ONCE || 3); let k = 0; await Promise.all(Array.from({ length: N }, async () => { while (k < jobs.length) await jobs[k++](); }));
  await b.close(); fs.rmSync(cards, { force: true }); const n = res.filter(Boolean).length; console.log('\n' + n + '/' + res.length + ' pass'); process.exitCode = n === res.length ? 0 : 1;
})();
