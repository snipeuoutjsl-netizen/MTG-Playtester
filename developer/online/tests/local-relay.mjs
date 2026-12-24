// Runs the relay (relay/worker.mjs, unchanged) on this computer, for the tests:  node local-relay.mjs [port]
// It stands in for the parts of Cloudflare the relay uses. Like Cloudflare, it puts a room to sleep when nothing is happening: here after a few
// thousandths of a second, so anything the relay kept only in memory is soon lost. Commands on stdin: "tap" prints everything passed on, "cut" drops every line.
import http from 'node:http';
import { createHash } from 'node:crypto';
import { registerHooks } from 'node:module';

globalThis.DurableObjectForTests = class { constructor(ctx, env) { this.ctx = ctx; this.env = env; } };
registerHooks({ resolve: (s, c, next) => (s === 'cloudflare:workers' ? { url: 'data:text/javascript,export const DurableObject = globalThis.DurableObjectForTests;', shortCircuit: true } : next(s, c)) });
globalThis.WebSocketRequestResponsePair = class { constructor(a, b) { this.request = a; this.response = b; } };
const Real = globalThis.Response;
globalThis.Response = class extends Real { constructor(body, init = {}) { super(body, init.status === 101 ? {} : init); this.upgrade = init.webSocket; } };
globalThis.WebSocketPair = class { constructor() { const b = new Side(); this[0] = { other: b }; this[1] = b; } };

const seen = []; let tap = false; const lines = new Set();
class Side {   // the relay's end of one connection
  constructor() { this.note = null; this.open = true; }
  serializeAttachment(x) { const s = JSON.stringify(x); if (s.length > 2048) throw new Error('too long to keep'); this.note = s; }
  deserializeAttachment() { return this.note == null ? null : JSON.parse(this.note); }
  send(t) { if (!this.open) throw new Error('closed'); if (tap) seen.push(t); this.sock.write(frame(1, Buffer.from(t))); }
  close(code = 1000, why = '') { if (!this.open) return; this.open = false; const b = Buffer.alloc(2); b.writeUInt16BE(code); this.sock.write(frame(8, Buffer.concat([b, Buffer.from(why)]))); setTimeout(() => this.sock.destroy(), 2000).unref(); this.room.gone(this); }
}
const frame = (op, b) => { const n = b.length, h = n < 126 ? Buffer.from([128 | op, n]) : n < 65536 ? Buffer.from([128 | op, 126, n >> 8, n & 255]) : Buffer.alloc(10); if (n >= 65536) { h[0] = 128 | op; h[1] = 127; h.writeBigUInt64BE(BigInt(n), 2); } return Buffer.concat([h, b]); };

const { default: worker, Room } = await import('../relay/worker.mjs');
class Place {   // one room
  constructor() {
    const all = this.all = new Set(), store = new Map(); let last = Promise.resolve();
    this.ctx = { acceptWebSocket: ws => { ws.room = this; all.add(ws); }, getWebSockets: () => [...all], setWebSocketAutoResponse: p => { this.auto = p; },
      storage: { get: async k => store.get(k), put: async (k, v) => { store.set(k, v); }, setAlarm: async () => {}, deleteAll: async () => store.clear() } };
    let awake = null, tired; this.wake = f => (last = last.then(() => { clearTimeout(tired); tired = setTimeout(() => { awake = null; }, 5); return f(awake = awake || new Room(this.ctx, {})); }).catch(e => console.error('RELAY ERROR ' + e.stack)));
  }
  gone(ws) { this.all.delete(ws); }
  fetch(req) { return new Promise(res => this.wake(async r => res(await r.fetch(req)))); }
}
const places = new Map(), env = { ORIGINS: 'https://app.example', ROOMS: { idFromName: n => n, get: n => { if (!places.has(n)) places.set(n, new Place()); return places.get(n); } } };

const server = http.createServer(async (q, s) => { const r = await worker.fetch(new Request('http://x' + q.url, { headers: q.headers }), env); s.writeHead(r.status); s.end(await r.text()); });
server.on('upgrade', async (q, sock) => {
  const h = {}; for (const k of ['upgrade', 'origin']) if (q.headers[k]) h[k] = q.headers[k];
  const r = await worker.fetch({ url: 'http://x' + q.url, headers: new Headers(h) }, env);
  if (!r.upgrade) { sock.end('HTTP/1.1 ' + r.status + ' No\r\nContent-Length: 0\r\n\r\n'); return; }
  const ws = r.upgrade.other, room = ws.room; ws.sock = sock; sock.setNoDelay(true); lines.add(sock);
  sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64') + '\r\n\r\n');
  let buf = Buffer.alloc(0), parts = [];
  const end = clean => { lines.delete(sock); if (!room.all.has(ws)) return; room.wake(async x => { await x.webSocketClose(ws, clean ? 1000 : 1006, '', clean); ws.open = false; room.gone(ws); }); };
  sock.on('error', () => {}); sock.on('close', () => end(false));
  sock.on('data', d => {
    buf = Buffer.concat([buf, d]);
    for (;;) {
      if (buf.length < 2) return; let n = buf[1] & 127, i = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); i = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); i = 10; }
      if (buf.length < i + 4 + n) return; const mask = buf.subarray(i, i + 4), b = Buffer.from(buf.subarray(i + 4, i + 4 + n)); for (let j = 0; j < n; j++) b[j] ^= mask[j & 3];
      const op = buf[0] & 15, fin = buf[0] & 128; buf = buf.subarray(i + 4 + n);
      if (op === 8) { end(true); sock.end(ws.open ? frame(8, b) : undefined); return; } if (op === 9) { sock.write(frame(10, b)); continue; } if (op === 10) continue;
      parts.push(b); if (!fin) continue; const text = Buffer.concat(parts).toString(); parts = [];
      if (room.auto && text === room.auto.request) { sock.write(frame(1, Buffer.from(room.auto.response))); continue; }
      if (tap) seen.push(text); room.wake(x => (room.all.has(ws) ? x.webSocketMessage(ws, text) : null));
    }
  });
});
server.listen(+process.argv[2] || 0, '127.0.0.1', () => console.log('ready ' + server.address().port));
process.on('message', m => { if (m === 'tap') tap = true; else if (m === 'seen') process.send(seen.splice(0)); else if (m === 'cut') { for (const s of lines) s.destroy(); process.send('cut'); } });
process.on('disconnect', () => process.exit());
