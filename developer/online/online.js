// Playing over the internet: connects the players' devices to one shared game.
// One device is the host. It holds the referee (E.table) and the only real game; every other device is a guest and is sent only what its
// player may see. They reach each other through a relay (relay/worker.mjs), which passes on messages it can't read.
// This file knows nothing about the rules or the screen: the host is given a function that makes the table, and both sides call `on`.
var ONLINE = {};
(function (O) {
  'use strict';
  const VERSION = 1, LETTERS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ', LENGTH = 10;   // no 0, 1, I or O, which look alike
  const FINAL = { 1008: 1, 1009: 1, 4001: 1, 4003: 1 };   // the relay closed the line for a reason that trying again won't change
  O.times = { beat: 20000, silent: 45000, retry: 500, longest: 15000 };
  const C = () => globalThis.crypto, bytes = n => C().getRandomValues(new Uint8Array(n)), utf = s => new TextEncoder().encode(s), noop = () => {};
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode.apply(null, u.subarray(i, i + 8192)); return btoa(s); };
  const un64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), hex = u => Array.from(u, b => b.toString(16).padStart(2, '0')).join('');
  const join = (...us) => { const r = new Uint8Array(us.reduce((n, u) => n + u.length, 0)); let i = 0; for (const u of us) { r.set(u, i); i += u.length; } return r; };
  const same = (a, b) => typeof a === 'string' && typeof b === 'string' && a.length === b.length && a === b;
  const inOrder = bad => { let last = Promise.resolve(); return f => (last = last.then(f).catch(bad)); };   // one thing after another, though each takes a moment
  const plain = x => (x === undefined ? null : JSON.parse(JSON.stringify(x)));

  // ---- the room's code: what one player reads out to the others
  O.newCode = () => { const s = Array.from(bytes(LENGTH), b => LETTERS[b & 31]).join(''); return s.slice(0, 5) + '-' + s.slice(5); };
  O.readCode = text => { const s = String(text == null ? '' : text).toUpperCase().replace(/[^A-Z0-9]/g, ''); return s.length === LENGTH && [...s].every(c => LETTERS.includes(c)) ? s.slice(0, 5) + '-' + s.slice(5) : null; };
  // The relay is told only `id`. `secret` proves to the other device that this one was given the code. Neither leads back to the code quickly.
  const secrets = async code => {
    const key = await C().subtle.importKey('raw', utf(code.replace('-', '')), 'PBKDF2', false, ['deriveBits']);
    const u = new Uint8Array(await C().subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: utf('mtg-playtester room 1'), iterations: 300000 }, key, 384));
    return { id: hex(u.subarray(0, 16)), secret: u.slice(16) };
  };

  // ---- one private channel between the host and one guest: new keys for every connection, so nothing old can be played back
  const newPair = async () => { const p = await C().subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, false, ['deriveBits']); return { p, pub: b64(new Uint8Array(await C().subtle.exportKey('raw', p.publicKey))) }; };
  const squeeze = async (u, how, most) => {
    const rd = new Blob([u]).stream().pipeThrough(new how('deflate-raw')).getReader(), parts = []; let n = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.length; if (n > most) { rd.cancel().catch(noop); throw new Error('too long'); } parts.push(value); }
    return join(...parts);
  };
  const channel = async (mine, theirs, secret, host, most) => {
    const pub = await C().subtle.importKey('raw', un64(theirs), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
    const raw = await C().subtle.deriveBits({ name: 'ECDH', public: pub }, mine.p.privateKey, 256), k = await C().subtle.importKey('raw', raw, 'HKDF', false, ['deriveBits']);
    const both = host ? theirs + '|' + mine.pub : mine.pub + '|' + theirs;
    const u = new Uint8Array(await C().subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: secret, info: utf('mtg-playtester channel 1|' + both) }, k, 512));
    const aes = (x, use) => C().subtle.importKey('raw', x, 'AES-GCM', false, [use]), [out, inn] = await Promise.all([aes(u.slice(host ? 32 : 0, host ? 64 : 32), 'encrypt'), aes(u.slice(host ? 0 : 32, host ? 32 : 64), 'decrypt')]);
    let sent = 0, got = 0; const iv = n => { const x = new Uint8Array(12); new DataView(x.buffer).setUint32(8, n); return x; };
    return {
      seal: async m => { const body = await squeeze(utf(JSON.stringify(m)), CompressionStream, 1 << 26); return b64(new Uint8Array(await C().subtle.encrypt({ name: 'AES-GCM', iv: iv(sent++) }, out, body))); },
      // A message that was changed, repeated, left out or made by someone without the code can't be opened.
      open: async d => { const body = new Uint8Array(await C().subtle.decrypt({ name: 'AES-GCM', iv: iv(got++) }, inn, un64(d))); return JSON.parse(new TextDecoder().decode(await squeeze(body, DecompressionStream, most))); }
    };
  };

  // ---- a line to the relay that comes back by itself after it drops
  const line = (url, id, hello, on) => {
    let ws = null, tries = 0, shut = false, timer = 0, beat = 0, heard = 0, asked = 0;
    const lost = (code, why) => {
      const was = ws; ws = null; clearInterval(beat); if (was) try { was.close(); } catch (e) { /* closing */ }
      if (shut) return;
      if (FINAL[code]) { shut = true; on.refused(why || 'The connection was refused.'); return; }
      on.down(); clearTimeout(timer); timer = setTimeout(open, Math.min(O.times.longest, O.times.retry * 2 ** tries++) * (0.75 + Math.random() / 2));
    };
    function open() {
      if (shut) return; let me; clearTimeout(timer);
      try { me = ws = new WebSocket(url.replace(/\/$/, '') + '/room/' + id); } catch (e) { shut = true; on.refused('The relay\'s address isn\'t right.'); return; }
      heard = asked = Date.now();
      me.onopen = () => { if (me === ws) me.send(JSON.stringify(hello)); };
      me.onmessage = ev => {
        if (me !== ws) return; heard = Date.now(); if (ev.data === 'pong') return;
        let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
        if (m.joined) tries = 0; on.message(m);
      };
      me.onclose = ev => { if (me === ws) lost(ev.code, ev.reason); };
      beat = setInterval(() => {   // a dead line often gives no sign, so ask now and then
        const now = Date.now(); if (now - asked > O.times.beat * 2) heard = now;   // this device was asleep or busy: ask again before giving up
        asked = now; if (now - heard > O.times.silent) lost(0); else if (me.readyState === 1) me.send('ping');
      }, O.times.beat);
    }
    open();
    return {
      send: m => { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; },
      close: () => { shut = true; clearTimeout(timer); clearInterval(beat); if (ws) try { ws.close(1000); } catch (e) { /* closing */ } ws = null; },
      wake: () => { if (!shut && !ws) { tries = 0; open(); } },   // the device is back online or on screen: don't wait for the next try
      drop: () => { if (ws) lost(0); }   // for the tests
    };
  };

  // ---- only what changed is sent. b is plain data; the result turns a into b
  const kind = x => (Array.isArray(x) ? 'list' : x && typeof x === 'object' ? 'thing' : 'value');
  O.diff = (a, b) => {
    const k = kind(b); if (k === 'value') return a === b ? null : { v: b };
    if (kind(a) !== k) return { v: b };
    const at = {}, gone = []; let n = 0;
    for (const x of Object.keys(b)) { if (!Object.prototype.hasOwnProperty.call(a, x)) { at[x] = { v: b[x] }; n++; continue; } const d = O.diff(a[x], b[x]); if (d) { at[x] = d; n++; } }
    if (k === 'thing') for (const x of Object.keys(a)) if (!Object.prototype.hasOwnProperty.call(b, x)) gone.push(x);
    if (!n && !gone.length && (k !== 'list' || a.length === b.length)) return null;
    const r = {}; if (n) r.at = at; if (gone.length) r.gone = gone; if (k === 'list' && a.length !== b.length) r.len = b.length; return r;
  };
  O.patch = (a, d) => {
    if (!d) return a; if ('v' in d) return d.v;
    const r = Array.isArray(a) ? a.slice() : Object.assign({}, a);
    if (d.len != null) r.length = d.len;
    for (const x of d.gone || []) delete r[x];
    for (const x of Object.keys(d.at || {})) { if (x === '__proto__') throw new Error('not a view'); r[x] = O.patch(r[x], d.at[x]); }
    return r;
  };

  const clean = (s, n) => Array.from(String(s == null ? '' : s)).filter(c => c >= ' ' && !/[\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/.test(c)).slice(0, n).join('').trim();
  const names = (x, most) => (Array.isArray(x) && x.length <= most && x.every(n => typeof n === 'string' && n.length <= 200) ? x.slice() : null);

  // ---- the host
  // o: { url, code?, me: { name, deck, commanders? }, seats (2 to 4), format?, start(seats) -> table, check?(seat) -> what is wrong with a deck,
  //      saved?, resume?(saved table) -> table, on: { lobby, view, refused, line, error } }
  O.host = async o => {
    const on = Object.assign({ lobby: noop, view: noop, refused: noop, line: noop, error: noop }, o.on), old = o.saved;
    const code = old ? old.code : o.code || O.newCode(), key = old ? old.key : hex(bytes(16)), { id, secret } = await secrets(code), format = old ? old.format : o.format || null;
    const seats = old ? plain(old.seats) : [Object.assign({ kind: 'host' }, seatOf(o.me))], most = old ? old.most : Math.max(2, Math.min(4, o.seats || 2));
    let table = old && old.table ? o.resume(old.table) : null, turn = old ? old.turn : 0, up = false, closed = false;
    const peers = new Map();   // by the relay's number for the guest's connection
    const at = seat => [...peers.values()].find(p => p.seat === seat);
    function seatOf(m) { return { name: clean(m.name, 24) || 'Player', deck: names(m.deck, 300) || [], commanders: names(m.commanders || [], 2) || [] }; }

    // Everything for one guest goes out in order. What can't be sent now is sent afresh when they are back.
    const tell = (p, m) => p.out(async () => { if (peers.get(p.id) === p && p.ch) wire.send({ to: p.id, d: await p.ch.seal(m) }); });
    const lobby = () => ({ t: 'lobby', format, most, begun: !!table, seats: seats.map((s, i) => ({ name: s.name, kind: s.kind, here: s.kind !== 'guest' || !!at(i) })) });
    const shareLobby = () => { const m = lobby(); on.lobby(m); for (const p of peers.values()) if (p.seat != null) tell(p, m); };
    const lastEvent = g => (g.log.length ? g.log[g.log.length - 1].seq : 0);
    function shareWith(p) {
      const v = plain(table.view(p.seat, p.seen)), log = v.game.log; delete v.game.log; if (log.length) p.seen = log[log.length - 1].seq;
      const d = O.diff(p.view, v); p.view = v; tell(p, { t: 'view', n: turn, d, log });
    }
    let shown = 0;
    const showMe = () => { const v = plain(table.view(0, shown)); if (v.game.log.length) shown = lastEvent(v.game); on.view(v); };
    const share = () => { turn++; for (const p of peers.values()) if (p.seat != null) shareWith(p); showMe(); };
    // Runs something on the table, and tells everyone how the game stands, whatever came of it.
    const act = f => { let r; try { r = f(); } catch (e) { on.error(e); r = { ok: false, why: 'That couldn\'t be done.' }; } return r; };

    const bye = (p, why) => { tell(p, { t: 'bye', why }); p.done = true; };
    function hello(p, m) {
      if (p.seat != null) return;
      if (m.v !== VERSION) return bye(p, 'This game was made with another version of the app. Update both and try again.');
      let i = m.token ? seats.findIndex(s => s.kind === 'guest' && same(s.token, m.token)) : -1;
      if (i >= 0) { const was = at(i); if (was) { bye(was, 'This seat was opened somewhere else.'); was.seat = null; } }
      else {
        if (table) return bye(p, 'The game has already begun.');
        if (seats.length >= most) return bye(p, 'Every seat is taken.');
        const s = seatOf(m), wrong = o.check ? o.check(s) : null; if (!s.deck.length || wrong) return bye(p, wrong || 'There is no deck.');
        i = seats.push(Object.assign({ kind: 'guest', token: hex(bytes(16)) }, s)) - 1;
      }
      p.seat = i; tell(p, { t: 'seat', seat: i, token: seats[i].token }); shareLobby();
      if (table) { p.seen = Number.isSafeInteger(m.seen) && m.seen > 0 ? m.seen : 0; p.view = null; shareWith(p); }
    }
    function got(p, m) {
      if (p.done || peers.get(p.id) !== p || !m || typeof m !== 'object') return;
      if (m.t === 'hello') return hello(p, m);
      if (p.seat == null) return;
      if (m.t === 'answer' && table) {
        if (m.n !== turn) return;   // about something that has already been decided; the newest view is on its way
        const r = act(() => table.answer(p.seat, m.reply)); if (!r.ok) tell(p, { t: 'no', why: r.why }); share();
      } else if ((m.t === 'concede' || m.t === 'leave') && table) { const r = act(() => table.concede(p.seat)); if (!r.ok) tell(p, { t: 'no', why: r.why }); share(); }
      else if (m.t === 'leave') { const i = p.seat; p.seat = null; unseat(i); }
    }
    function unseat(i) { seats.splice(i, 1); for (const q of peers.values()) if (q.seat > i) { q.seat--; tell(q, { t: 'seat', seat: q.seat, token: seats[q.seat].token }); } shareLobby(); }
    const away = p => { if (peers.get(p.id) !== p) return; peers.delete(p.id); if (p.seat != null) shareLobby(); };

    const wire = line(o.url, id, { join: 'host', key }, {
      down: () => { up = false; peers.clear(); on.line(false); shareLobby(); },
      refused: why => { up = false; closed = true; peers.clear(); on.refused(why); },
      message: m => {
        if (m.joined) { up = true; peers.clear(); on.line(true); shareLobby(); return; }
        if (m.out) { const p = peers.get(m.out); if (p) p.inn(() => away(p)); return; }   // after everything they sent before they went
        if (typeof m.from !== 'string') return;
        if (typeof m.k === 'string') {
          const was = peers.get(m.from); const p = { id: m.from, seat: null, view: null, seen: 0, out: inOrder(noop) }; p.inn = inOrder(() => { if (peers.get(p.id) === p) away(p); p.done = true; });
          peers.set(p.id, p); if (was && was.seat != null) shareLobby();
          p.inn(async () => { const mine = await newPair(); p.ch = await channel(mine, m.k, secret, true, 1 << 18); if (peers.get(p.id) === p) wire.send({ to: p.id, k: mine.pub, for: m.k }); });
        } else if (typeof m.d === 'string') { const p = peers.get(m.from); if (p) p.inn(async () => { if (p.ch) got(p, await p.ch.open(m.d)); }); }
      }
    });
    if (table) showMe();
    return {
      code, get connected() { return up; }, get begun() { return !!table; }, lobby,
      addComputer(s) { if (table || seats.length >= most) return false; seats.push(Object.assign({ kind: 'computer' }, seatOf(s))); shareLobby(); return true; },
      // Before the game this frees the seat. In a game it is a concession for a player who won't be back.
      remove(i) { if (!seats[i] || i === 0) return false; if (table) { const r = act(() => table.concede(i)); share(); return r.ok; } const p = at(i); if (p) { bye(p, 'The host removed you from the game.'); p.seat = null; } unseat(i); return true; },
      start() {
        if (table) return { ok: false, why: 'The game has already begun.' }; if (seats.length < 2) return { ok: false, why: 'There is nobody to play against yet.' };
        try { table = o.start(seats.map(s => ({ name: s.name, deck: s.deck, commanders: s.commanders, kind: s.kind === 'computer' ? 'computer' : 'person' }))); } catch (e) { return { ok: false, why: e.message }; }
        shareLobby(); share(); return { ok: true };
      },
      answer(reply) { if (!table) return { ok: false, why: 'The game hasn\'t begun.' }; const r = act(() => table.answer(0, reply)); share(); return r; },
      concede() { if (!table) return { ok: false, why: 'The game hasn\'t begun.' }; const r = act(() => table.concede(0)); share(); return r; },
      // Everything needed to go on after the app was closed. It holds every card and every seat's key, so it stays on this device.
      save: () => plain({ code, key, format, most, seats, turn, table: table ? table.save() : null }),
      close() { closed = true; wire.close(); }, wake: () => { if (!closed) wire.wake(); }, drop: wire.drop
    };
  };

  // ---- a guest
  // o: { url, code, me: { name, deck, commanders? }, saved?, on: { lobby, seat, view, no, refused, status } }
  // status: 'connecting', 'waiting' (the host isn't there) or 'connected'
  O.join = async o => {
    const on = Object.assign({ lobby: noop, seat: noop, view: noop, no: noop, refused: noop, status: noop }, o.on), code = O.readCode(o.saved ? o.saved.code : o.code);
    if (!code) throw new Error('That isn\'t a room code. It has ' + LENGTH + ' letters and numbers.');
    const { id, secret } = await secrets(code); let token = o.saved ? o.saved.token : null, seat = null, seen = 0, view = null, turn = 0, ch = null, mine = null, over = false, state = '';
    const status = s => { if (s !== state) { state = s; on.status(s); } }, stop = why => { if (over) return; over = true; ch = null; wire.close(); on.refused(why); };
    let out = inOrder(noop), inn = inOrder(noop);
    const tell = m => { const c = ch; if (!c) return false; out(async () => { if (c === ch) wire.send({ d: await c.seal(m) }); }); return true; };
    // A new channel, with a new key, each time this device or the host comes back.
    const greet = () => { ch = null; view = null; status('connecting'); const round = mine = {}; out = inOrder(noop); inn = inOrder(() => { if (mine === round && !over) wire.drop(); });
      inn(async () => { const p = await newPair(); if (mine === round) { round.pair = p; wire.send({ k: p.pub }); } }); };
    function got(m) {
      if (over || !m) return;
      if (m.t === 'seat') { seat = m.seat; token = m.token; status('connected'); on.seat(seat); }
      else if (m.t === 'lobby') on.lobby(m);
      else if (m.t === 'view') { view = O.patch(view, m.d); turn = m.n; if (m.log.length) seen = m.log[m.log.length - 1].seq; on.view(Object.assign({}, view, { game: Object.assign({}, view.game, { log: m.log }) })); }
      else if (m.t === 'no') on.no(String(m.why));
      else if (m.t === 'bye') stop(String(m.why));
    }
    const wire = line(o.url, id, { join: 'guest' }, {
      down: () => { ch = null; mine = null; status('connecting'); }, refused: why => { over = true; ch = null; on.refused(why); },
      message: m => {
        if (over) return;
        if (m.host === false) { ch = null; mine = null; status('waiting'); return; }
        if (m.host === true) return greet();
        const round = mine; if (!round) return;
        if (typeof m.k === 'string') inn(async () => { if (mine !== round || !round.pair || m.for !== round.pair.pub) return; const c = await channel(round.pair, m.k, secret, false, 1 << 25); if (mine !== round) return; ch = c; tell({ t: 'hello', v: VERSION, name: o.me && o.me.name, deck: o.me && o.me.deck, commanders: o.me && o.me.commanders, token, seen }); });
        else if (typeof m.d === 'string') inn(async () => { if (mine === round && ch) got(await ch.open(m.d)); });
      }
    });
    status('connecting');
    return {
      code, get seat() { return seat; }, get status() { return state; },
      // False when it couldn't be sent. The request comes again with the next view, so nothing is lost.
      answer: reply => tell({ t: 'answer', n: turn, reply }), concede: () => tell({ t: 'concede' }),
      // Before the game this gives up the seat; in a game it concedes. What was said is sent before the line closes.
      leave() { if (!tell({ t: 'leave' })) { over = true; wire.close(); return; } out(() => { over = true; wire.close(); }); },
      save: () => ({ code, token }),
      close() { over = true; wire.close(); }, wake: wire.wake, drop: wire.drop
    };
  };
  if (typeof module !== 'undefined') module.exports = O;
})(ONLINE);
