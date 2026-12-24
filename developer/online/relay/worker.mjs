// The relay: passes messages between the devices in one room. It runs on Cloudflare Workers, one Durable Object for each room.
// It never sees a game: what it passes on is encrypted by the devices (online.js), and it isn't told the room's code, only a number made from it.
//
// A device opens /room/<32 hex digits> and first says who it is: {"join":"host","key":"..."} or {"join":"guest"}.
// The first host's key belongs to the room from then on, so nobody else can take the host's place.
//   guest -> relay {k} or {d}            relay -> host  {from, k} or {from, d}, and {in: id}, {out: id}
//   host  -> relay {to, k, for} or {to, d}    relay -> guest {k, for} or {d}, and {host: true | false}
// "ping" is answered with "pong" without waking the room, which costs nothing.
import { DurableObject } from 'cloudflare:workers';

const SOCKETS = 12, FROM_HOST = 1 << 20, FROM_GUEST = 1 << 16, DAYS = 7;
const RATE = { host: { burst: 300, each: 60 }, guest: { burst: 60, each: 15 } };   // messages at once, and each second after that
const say = (ws, m) => { try { ws.send(JSON.stringify(m)); } catch (e) { /* it has just left */ } };
const random = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');
const digest = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), b => b.toString(16).padStart(2, '0')).join('');

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env); this.used = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }
  // The room can be put to sleep between messages, so who is who is kept on the sockets, not here.
  who(ws) { return ws.deserializeAttachment() || {}; }
  others(ws, role) { return this.ctx.getWebSockets().filter(x => x !== ws && this.who(x).role === role); }

  async fetch() {
    if (this.ctx.getWebSockets().length >= SOCKETS) return new Response('This room is full.', { status: 503 });
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1]); pair[1].serializeAttachment({ role: null, id: random() });
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  tooFast(ws, me) {
    const r = RATE[me.role] || RATE.guest, now = Date.now(), u = this.used.get(me.id) || { left: r.burst, at: now };
    u.left = Math.min(r.burst, u.left + (now - u.at) / 1000 * r.each) - 1; u.at = now; this.used.set(me.id, u); return u.left < 0;
  }

  async webSocketMessage(ws, text) {
    const me = this.who(ws); let m;
    if (me.gone) return;
    if (typeof text !== 'string' || text.length > (me.role === 'host' ? FROM_HOST : FROM_GUEST)) return this.end(ws, 1009, 'That message is too long.');
    if (this.tooFast(ws, me)) return this.end(ws, 1008, 'Too many messages.');
    try { m = JSON.parse(text); } catch (e) { m = null; }
    if (!m || typeof m !== 'object') return this.end(ws, 1008, 'That is not a message.');
    if (!me.role) return this.join(ws, me, m);
    const part = {}; for (const x of ['k', 'd', 'for']) if (typeof m[x] === 'string') part[x] = m[x];
    if (me.role === 'host') { const to = this.others(ws, 'guest').find(x => this.who(x).id === m.to); if (to) say(to, part); }
    else for (const host of this.others(ws, 'host')) say(host, Object.assign({ from: me.id }, part));
  }

  async join(ws, me, m) {
    if (m.join === 'guest') {
      ws.serializeAttachment(Object.assign(me, { role: 'guest' })); const host = this.others(ws, 'host');
      say(ws, { joined: 'guest', host: host.length > 0 }); for (const h of host) say(h, { in: me.id }); return;
    }
    if (m.join !== 'host' || typeof m.key !== 'string' || m.key.length < 20) return this.end(ws, 1008, 'That is not a way to join.');
    const key = await digest(m.key), owner = await this.ctx.storage.get('host');
    if (owner && owner !== key) return this.end(ws, 4003, 'Another device is hosting this room.');
    if (!owner) await this.ctx.storage.put('host', key);
    await this.ctx.storage.setAlarm(Date.now() + DAYS * 864e5);
    for (const old of this.others(ws, 'host')) this.end(old, 4001, 'This game was opened somewhere else.');
    ws.serializeAttachment(Object.assign(me, { role: 'host' }));
    const guests = this.others(ws, 'guest'); say(ws, { joined: 'host', guests: guests.map(x => this.who(x).id) }); for (const g of guests) say(g, { host: true });
  }

  end(ws, code, why) { this.left(ws); try { ws.close(code, why); } catch (e) { /* already closed */ } }
  left(ws) {
    const me = this.who(ws); if (me.gone) return;
    ws.serializeAttachment(Object.assign({}, me, { role: null, gone: true })); this.used.delete(me.id);
    if (me.role === 'guest') for (const h of this.others(ws, 'host')) say(h, { out: me.id });
    if (me.role === 'host' && !this.others(ws, 'host').length) for (const g of this.others(ws, 'guest')) say(g, { host: false });
  }
  async webSocketClose(ws) { this.end(ws, 1000, ''); }
  async webSocketError(ws) { this.end(ws, 1011, ''); }

  // A room nobody has used for a week is forgotten.
  async alarm() { if (this.ctx.getWebSockets().length) await this.ctx.storage.setAlarm(Date.now() + DAYS * 864e5); else await this.ctx.storage.deleteAll(); }
}

export default {
  async fetch(req, env) {
    const m = /^\/room\/([0-9a-f]{32})$/.exec(new URL(req.url).pathname);
    if (!m) return new Response('MTG Playtester relay', { status: 404 });
    if ((req.headers.get('Upgrade') || '').toLowerCase() !== 'websocket') return new Response('This address is for the app.', { status: 426 });
    // Only the app's own pages: the web app, the desktop app (a file has the origin "null" or "file://"), and this computer for tests.
    const from = req.headers.get('Origin'), known = (env.ORIGINS || '').split(' ');
    if (from && from !== 'null' && from !== 'file://' && !known.includes(from) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(from)) return new Response('Not from here.', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  }
};
