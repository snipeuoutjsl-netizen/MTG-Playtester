// Checks playing over the internet:  node developer/online/tests/run.js
// Real devices are stood in for by separate connections; everything between them goes through the real relay code, run on this computer.
const { fork } = require('child_process'), path = require('path');
const O = require('../online.js'), h = require('../../engine/tests/harness.js'), { E, eq, ok } = h;
const { commanderDeck, defsFor } = require('../../engine/tests/commander.test.js'), { deckOf, defsOf } = require('../../engine/tests/opponent.test.js');
Object.assign(O.times, { retry: 30, longest: 300 });
const wait = ms => new Promise(r => setTimeout(r, ms)), str = x => JSON.stringify(x);
const until = async (f, what, ms = 15000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error('waited too long for ' + what); await wait(3); } };
// Every message that has set out has arrived when nothing new has come in for a moment.
let relay, url; const ask = m => new Promise(r => { relay.once('message', r); relay.send(m); });

const sides = [];
async function host(o) { const s = { views: 0, lobbies: [], errors: [] }; const a = await O.host(Object.assign({ url, on: { view: v => { s.view = v; s.views++; }, lobby: l => { s.lobby = l; s.lobbies.push(l); }, refused: w => { s.refused = w; }, error: e => s.errors.push(e) } }, o)); s.it = a; sides.push(a); await until(() => a.connected, 'the host'); return s; }
async function guest(o, want = true) { const s = { views: 0, no: [], states: [] }; const a = await O.join(Object.assign({ url, on: { view: v => { s.view = v; s.views++; }, lobby: l => { s.lobby = l; }, seat: n => { s.seat = n; }, no: w => s.no.push(w), refused: w => { s.refused = w; }, status: x => s.states.push(x) } }, o)); s.it = a; sides.push(a); if (want) await until(() => s.seat != null || s.refused, 'a seat'); return s; }
const closeAll = () => { for (const s of sides.splice(0)) s.close(); };

// Plays from what the device was sent, and nothing else: its view and its own card data.
function player(defs) {
  let turn = -1, tried = new Set();
  return v => {
    const g = Object.assign({}, v.game, { cards: defs, replacementsUsed: {}, players: v.game.players.map(p => Object.assign({}, p, { zones: Object.assign({}, p.zones, { library: p.zones.library.filter(id => id != null) }) })) }), q = v.ask;
    if (turn !== g.turn.n) { turn = g.turn.n; tried = new Set(); }
    if (q.type === 'declareAttackers') return q.options.map(id => ({ id, defender: q.defenders[0] }));
    if (q.type !== 'priority' || g.zones.stack.length || g.turn.active !== q.who) return E.quickAnswer(g, q);
    const a = q.options.find(x => x.act === 'land') || q.options.find(x => (x.act === 'cast' || x.act === 'activate') && !tried.has(x.id)); if (a) tried.add(a.id); return a || { act: 'pass' };
  };
}
let last;   // the newest table, to compare with; the devices never touch it
const setup = (n, seed, edh) => {
  const decks = Array.from({ length: n }, (_, i) => (edh ? commanderDeck(seed * 7 + i) : { deck: deckOf(seed * 31 + i) })), defs = edh ? defsFor(decks) : defsOf(decks.map(d => d.deck));
  return { defs, me: i => Object.assign({ name: 'P' + i }, decks[i]), rules: { seats: n, format: edh ? 'commander' : null, start: seats => (last = E.table(Object.assign({ seats, seed }, edh ? { format: 'commander' } : {}), defs)), resume: s => (last = E.resumeTable(s, defs)) } };
};
// Everyone answers their own requests as they come in, until the game is over or `steps` answers were given.
async function play(all, defs, { steps = 1e5, each, ms = 60000 } = {}) {
  const who = all.map(() => player(defs)), done = all.map(() => 0); let n = 0; const t0 = Date.now();
  while (n < steps && all.some(s => !s.view || s.view.game.over == null || !s.view.game.over)) {
    if (Date.now() - t0 > ms) throw new Error('the game stopped after ' + n + ' answers: ' + str(all.map(s => [s.refused, s.no.slice(-1), s.view && s.view.waitingFor, s.view && s.view.ask && s.view.ask.type])));
    let moved = false;
    for (let i = 0; i < all.length; i++) { const s = all[i]; if (!s.view || !s.view.ask || done[i] === s.views) continue; const at = s.views; if (s.it.answer(who[i](s.view)) !== false) { done[i] = at; n++; moved = true; if (each) await each(n); } }
    if (!moved) await wait(0);
  }
  return n;
}
const table = async (n, seed, edh, extra) => { const x = setup(n, seed, edh), a = await host(Object.assign({ me: x.me(0) }, x.rules, extra)); a.no = []; const all = [a]; for (let i = 1; i < n; i++) all.push(await guest({ code: a.it.code, me: x.me(i) })); return { x, all, a }; };
const sorted = x => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map(k => [k, sorted(x[k])])) : x);
const same = all => all.every(s => { const t = JSON.parse(str(last.view(s.view.seat, 1e9))), v = JSON.parse(str(s.view)); delete t.game.log; delete v.game.log; return str(sorted(t)) === str(sorted(v)); });

const part = process.argv[2], PARTS = ['two devices', 'four devices', 'dropped lines', 'host closed', 'guest closed', 'own seat only', 'rest'];
const T = (id, what, f) => ((PARTS.includes(id) ? id : 'rest') === part || id === 'relay' ? h.T(id, what, f) : null);
async function everything() {   // the parts don't depend on each other: a few at a time, each with a relay of its own
  const t0 = Date.now(), todo = PARTS.slice(); let pass = 0, fail = 0;
  const next = async () => { for (let p; (p = todo.shift());) { const c = fork(__filename, [p], { silent: true }); let out = ''; c.stdout.on('data', d => { out += d; }); c.stderr.on('data', d => { out += d; }); await new Promise(r => c.on('exit', r)); const m = /\n(\d+)\/(\d+) pass\s*$/.exec(out); console.log(out.replace(/\n\d+\/\d+ pass\s*$/, '')); if (m) { pass += +m[1]; fail += m[2] - m[1]; } else fail++; } };
  await Promise.all([next(), next(), next()]); console.log(pass + '/' + (pass + fail) + ' pass (' + ((Date.now() - t0) / 1000).toFixed(1) + 's)'); process.exit(fail ? 1 : 0);
}
(async () => {
  if (!part) return everything();
  relay = fork(path.join(__dirname, 'local-relay.mjs'), { silent: true }); let bad = ''; relay.stderr.on('data', d => { bad += d; });
  url = await new Promise(r => relay.stdout.once('data', d => r('ws://127.0.0.1:' + /ready (\d+)/.exec(d)[1])));

  await T('code', 'a room code can be typed in any way, and a wrong one is noticed', async () => {
    const c = O.newCode(); eq(O.readCode(' ' + c.toLowerCase().replace('-', ' ')), c); eq([O.readCode('ABC'), O.readCode('ABCDE-FGHI0'), O.readCode(null)], [null, null, null]); ok(new Set(Array.from({ length: 200 }, O.newCode)).size === 200);
  });
  await T('changes', 'sending only what changed always gives the same view', () => {
    let s = 5; const r = n => (s = s * 48271 % 2147483647) % n, make = d => { const k = r(d > 3 ? 4 : 7); return k < 1 ? null : k < 2 ? r(3) : k < 3 ? 'ab'[r(2)] : k < 4 ? !r(2) : k < 5 ? Array.from({ length: r(4) }, () => make(d + 1)) : Object.fromEntries(Array.from({ length: r(4) }, () => ['xyzv'[r(4)], make(d + 1)])); };
    for (let i = 0; i < 20000; i++) { const a = make(0), b = make(0), was = str(a), d = JSON.parse(str(O.diff(a, b))); const p = O.patch(a, d); if (str(sorted(p)) !== str(sorted(b)) || str(a) !== was) throw new Error(was + ' to ' + str(b) + ' gave ' + str(p)); }
  });
  await T('two devices', 'a whole game between two devices, each playing only from what it was sent; the relay sees no card, name or code', async () => {
    relay.send('tap'); const { x, all, a } = await table(2, 3); eq(a.lobby.seats.map(s => [s.name, s.here]), [['P0', true], ['P1', true]]); await until(() => all[1].lobby, 'the list of players'); ok(!str(all[1].lobby).includes('deck'));
    eq(a.it.start().ok, true); const n = await play(all, x.defs); ok(n > 50, n + ' answers'); await until(() => all.every(s => s.view.game.over), 'the end'); eq(all[1].view.game.winner, a.view.game.winner); 
    // the same players at one table, with nothing in between, play the very same game
    const t = E.table({ seats: [0, 1].map(i => Object.assign({ kind: 'person' }, x.me(i))), seed: 3 }, x.defs), who = [player(x.defs), player(x.defs)]; let no = 0; while (t.waitingFor != null) { const s = t.waitingFor; if (!t.answer(s, who[s](JSON.parse(str(t.view(s))))).ok && s) no++; }
    ok(str(t.save().answers) === str(last.save().answers), 'the game went another way'); eq(all[1].no.length, no);
    const seen = await ask('seen'), text = seen.join('\n'); ok(seen.length > n); for (const w of ['P0', 'P1', a.it.code, a.it.code.replace('-', ''), 'priority', ...Object.keys(x.defs)].filter(w => w.length > 3)) if (text.includes(w)) throw new Error('the relay saw ' + w);
    console.log('      ' + n + ' answers, ' + Math.round(text.length / 2 / seen.length) + ' characters a message on average'); closeAll();
  });
  await T('four devices', 'Commander for four: every device has exactly the view the referee gives its seat, whoever is deciding', async () => {
    const { x, all, a } = await table(4, 2, true); a.it.start(); let checked = 0;
    await play(all, x.defs, { steps: 400, each: async n => { if (n % 20) return; const t = Date.now(); while (!same(all)) { if (Date.now() - t > 5000) throw new Error('the views differ after ' + n + ' answers'); await wait(2); } checked++; } });
    ok(checked >= 15, checked + ' times'); closeAll();
  });
  await T('dropped lines', 'connections that drop in the middle of a game come back, and no answer is lost or counted twice', async () => {
    const run = async cut => { const { x, all, a } = await table(2, 5); a.it.start(); let cuts = 0; await play(all, x.defs, { each: async n => { if (!cut || n % 25) return; cuts++; if (n % 75 === 0) await ask('cut'); else if (n % 50 === 0) a.it.drop(); else all[1].it.drop(); } }); await until(() => all[1].view.game.over, 'the end'); const r = str(last.save().answers); closeAll(); return [r, cuts]; };
    const [calm, rough] = [await run(false), await run(true)]; ok(rough[1] >= 4, rough[1] + ' cuts'); ok(calm[0] === rough[0], 'the game went another way');
  });
  await T('host closed', 'the host closes the app and goes on later from the save; the guest waits, and keeps the seat', async () => {
    const { x, all, a } = await table(2, 6); a.it.start(); await play(all, x.defs, { steps: 60 }); const saved = JSON.parse(str(a.it.save())); a.it.close();
    await until(() => all[1].it.status === 'waiting', 'the guest to notice'); eq(all[1].it.answer({ act: 'pass' }), false);
    const b = await host(Object.assign({ saved }, x.rules)); b.no = []; await until(() => all[1].it.status === 'connected' && b.view && all[1].view && same([b, all[1]]), 'the guest');
    await play([b, all[1]], x.defs); ok(last.over); closeAll();
  });
  await T('guest closed', 'a guest who closes the app comes back to the same seat with the key it was given, and nobody else can take it', async () => {
    const { x, all, a } = await table(2, 7); a.it.start(); await play(all, x.defs, { steps: 40 }); const saved = all[1].it.save(); all[1].it.close(); await until(() => !a.lobby.seats[1].here, 'the host to notice');
    const stranger = await guest({ code: a.it.code, me: x.me(1) }); eq([stranger.seat, stranger.refused], [undefined, 'The game has already begun.']);
    const back = await guest({ saved, me: x.me(1) }); eq(back.seat, 1); await until(() => back.view, 'its view'); ok(a.lobby.seats[1].here); await play([a, back], x.defs); ok(last.over); closeAll();
  });
  await T('own seat only', 'a guest can\'t answer for another, answer late, or upset the host with nonsense', async () => {
    const { x, all, a } = await table(3, 8); a.it.start(); await play(all, x.defs, { steps: 30 }); await wait(200); await until(() => same(all), 'everyone'); const before = str(last.save()), w = last.waitingFor, other = all.find((s, i) => i && i !== w);
    other.it.answer({ act: 'pass' }); await until(() => other.no.length, 'a refusal'); eq(other.no, ['it isn\'t your decision now']); eq(str(last.save()), before);
    for (const m of [null, 'x', 7, [], { act: 'cast', id: 'nothing' }, { act: 'land', id: 99999 }, { __proto__: null, a: { b: { c: { d: { e: { f: { g: {} } } } } } } }]) { other.it.answer(m); if (all[w] !== a) { all[w].it.answer(m); } else a.it.answer(m); await wait(15); }
    eq(a.errors.length, 0); ok(!a.refused && all.every(s => !s.refused)); await play(all, x.defs, { steps: 20 }); closeAll();
  });
  await T('strangers', 'the wrong code finds nobody, a false host is turned away, and the room and its messages have limits', async () => {
    const { a } = await table(2, 9); const lone = await guest({ code: O.newCode(), me: { name: 'X', deck: ['Forest'] } }, false); await until(() => lone.it.status === 'waiting', 'an empty room');
    const third = await guest({ code: a.it.code, me: { name: 'X', deck: ['Forest'] } }); eq(third.refused, 'Every seat is taken.');
    const fake = {}; const f = await O.host({ url, code: a.it.code, me: { name: 'X', deck: ['Forest'] }, on: { refused: w => { fake.why = w; } } }); sides.push(f); await until(() => fake.why, 'the refusal'); eq(fake.why, 'Another device is hosting this room.'); ok(a.it.connected);
    const raw = (p, o) => new Promise(r => { const ws = new WebSocket(url + p, o), got = []; ws.onopen = () => r({ ws, got, closed: new Promise(c => { ws.onclose = e => c(e.code); }) }); ws.onerror = () => r(null); ws.onmessage = e => got.push(e.data); });
    eq(await raw('/room/xyz'), null); eq(await raw('/room/' + 'a'.repeat(32), { headers: { origin: 'https://elsewhere.example' } }), null);
    const at = '/room/' + 'b'.repeat(32); let s = await raw(at); s.ws.send('{"join":"guest"}'); s.ws.send('x'.repeat(70000)); eq(await s.closed, 1009); s = await raw(at); s.ws.send('{"join":"guest"}'); for (let i = 0; i < 90; i++) s.ws.send('{"d":"x"}'); eq(await s.closed, 1008);
    s = await raw(at); s.ws.send('nonsense'); eq(await s.closed, 1008); const many = []; for (let i = 0; i < 13; i++) many.push(await raw(at)); eq(many.filter(Boolean).length, 12); for (const m of many) if (m) m.ws.close(); closeAll();
  });
  await T('before the game', 'seats free up when someone leaves or is removed, a deck can be turned away, and names are cleaned', async () => {
    const x = setup(4, 10), a = await host(Object.assign({ me: x.me(0), check: s => (s.deck.includes('Bad') ? 'Your deck can\'t be played yet.' : null) }, x.rules)); eq(a.it.start().ok, false);
    const b = await guest({ code: a.it.code, me: Object.assign(x.me(1), { name: '\u202e<b>\n' + 'x'.repeat(50) }) }), c = await guest({ code: a.it.code, me: x.me(2) }), no = await guest({ code: a.it.code, me: { name: 'N', deck: ['Bad'] } }); eq(no.refused, 'Your deck can\'t be played yet.'); eq(a.lobby.seats[1].name, '<b>' + 'x'.repeat(21));
    b.it.leave(); await until(() => a.lobby.seats.length === 2 && c.seat === 1, 'the seat to free up'); a.it.remove(1); await until(() => c.refused, 'the removal'); eq(c.refused, 'The host removed you from the game.'); eq(a.lobby.seats.length, 1); closeAll();
  });
  await T('gone for good', 'a player who won\'t be back can be taken out of a game, and the others play on', async () => {
    const { x, all, a } = await table(3, 11); a.it.start(); await play(all, x.defs, { steps: 30 }); all[2].it.close(); await until(() => !a.lobby.seats[2].here, 'the host to notice'); eq(a.it.remove(2), true); ok(a.view.game.players[2].lost); await play(all.slice(0, 2), x.defs, { steps: 20 });
    all[1].it.leave(); await until(() => last.over, 'the concession of a player who leaves at once'); eq(last.winner, 0); closeAll();
  });
  await T('relay', 'nothing went wrong inside the relay', () => { eq(bad.replace(/.*(Warning|--trace).*\n/g, ''), ''); });
  closeAll(); relay.kill(); const r = h.done(); console.log(r.pass + '/' + (r.pass + r.fail) + ' pass'); process.exit(r.fail ? 1 : 0);
})().catch(e => { console.error(e); if (relay) relay.kill(); process.exit(1); });
