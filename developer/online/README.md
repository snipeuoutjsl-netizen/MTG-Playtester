# Playing over the internet

Connects the devices of up to four players to one shared game (`E.table`, see `../engine/README.md`). Not in the app yet.

- **The host's device holds the game.** Every other device is sent only what its player may see, and only what changed since the last time.
- **A relay passes the messages on**, so it works from any network. It can't read them, and nothing about a game is kept there.
- **A room code** (ten letters and numbers) is all the players share. No accounts.

## Files
- `online.js`: `ONLINE.host(...)` and `ONLINE.join(...)`. It knows nothing about the rules or the screen, runs in any current browser and in Node, and needs a secure page (https, localhost or the desktop app).
- `relay/worker.mjs`, `relay/wrangler.toml`: the relay, for Cloudflare Workers with one Durable Object for each room.
- `tests/run.js`: the checks (`node developer/online/tests/run.js`). They run the relay's own code on this computer (`tests/local-relay.mjs`) and play real games through it.

## What keeps it private and fair
- The room's number and the key check are made from the code (PBKDF2). The relay is only told the number.
- Host and guest agree on new keys for every connection (ECDH), so guests can't read each other's messages and old ones can't be sent again (AES-GCM with a counter).
- Each seat has its own key. A device that comes back shows it to get its seat, and nobody else can take that seat.
- The room belongs to the first host's key. Answers for another seat, or about something already decided, are refused or ignored.
- **The limit:** the host's device holds every hand and library, so a host who changes the app could look. Only a referee on a server would prevent that.

## When something drops
- A lost line is tried again by itself. The guest gets its whole view and its request again.
- When the host is gone the guests wait. `host.save()` holds the whole game; `ONLINE.host({ saved, resume })` goes on with it, in the same room.
- The host can take a player who won't be back out of the game (`remove`, a concession).

## Putting the relay online
Needs a Cloudflare account; the free plan is enough. Then, in `developer/online/relay`: `npx wrangler login` and `npx wrangler deploy`. It prints the address; use it with `wss://` as `url`.

The free plan (checked 2026-12-23) allows 100,000 requests a day. 20 incoming messages count as one, outgoing ones are free. When that runs out, the relay stops until midnight UTC; it doesn't cost money. Limits per room: 12 connections, 64 KB for a guest's message, 1 MB for the host's, and a rate limit for each connection.
