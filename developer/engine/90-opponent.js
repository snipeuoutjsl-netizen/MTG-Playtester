// The computer opponent (design: "plays its own deck by the same rules as you. It follows written strategy rules, not an AI model").
// It answers the same requests a person does, so it can't do anything a person couldn't. It knows only what that player may know (E.imagine).
// How it decides: it tries each legal play on a copy of the game as it knows it, lets the rules core carry it out, and scores the board with
// the written values below. So it plays any card the engine can play, with nothing written for a single card.
(function (E) {
  'use strict';

  // ---- what it knows ----
  const FACE = { name: 'Unknown card', cost: null, typeLine: '', supertypes: [], types: [], subtypes: [], colors: [], power: null, toughness: null, loyalty: null, text: '', abilities: [], unread: [], notes: [] };
  const UNKNOWN = { name: 'Unknown card', layout: 'normal', faces: [FACE], playable: false, unread: [] };
  const HIDDEN = '?';

  // The game as player p can picture it: cards they can't see are blank. They know their own deck, so the cards of it they haven't seen
  // are put in their library in an order that says nothing about the real one.
  E.imagine = (g, p) => {
    // Only the last turns' history is needed, so only that is copied; every card shown to everyone earlier is still known.
    const recent = g.turn.n - 2, lki = {}; for (const id in g.lki) if (!(g.lki[id].turn < recent)) lki[id] = g.lki[id];
    const v = E.viewFor(Object.assign({}, g, { log: g.log.filter(e => e.turn > recent || e.type === 'turn'), lki }), p); v.cards[HIDDEN] = UNKNOWN; v.seed = 1;
    for (const e of g.log) if (e.type === 'move' && e.card && E.PUBLIC_ZONES.includes(e.to) && !v.cards[e.card] && g.cards[e.card]) v.cards[e.card] = g.cards[e.card];
    for (const id in v.lki) { const l = v.lki[id]; if (l.hidden) v.lki[id] = { id: +id, card: HIDDEN, token: null, counters: {}, owner: 0, controller: 0, zone: 'library', turn: v.turn.n, chars: E.clone(FACE) }; }
    for (const id in v.obj) if (v.obj[id].hidden) v.obj[id] = Object.assign({ card: HIDDEN, token: null, face: 0, tapped: false, counters: {}, damage: 0, deathtouched: false, ts: 0, controlSince: 0, enteredTurn: 0, attachedTo: null, seen: [], phasedOut: false }, v.obj[id]);
    const mine = g.players[p].zones.library.filter(id => v.obj[id].card === HIDDEN), names = mine.map(id => g.obj[id].card).sort();
    let k = 7; for (let i = names.length - 1; i > 0; i--) { k = (k * 48271) % 2147483647; const j = k % (i + 1); [names[i], names[j]] = [names[j], names[i]]; }
    mine.forEach((id, i) => { v.obj[id].card = names[i]; v.cards[names[i]] = g.cards[names[i]]; });
    return v;
  };

  // ---- what things are worth ----
  const CARD = 2.5;
  const has = (c, k) => E.hasKeyword(c, k), is = (c, t) => c.types.includes(t);
  function creatureWorth(c) {
    const P = Math.max(0, c.power || 0), T = c.toughness || 0; if (T <= 0) return 0;
    let v = 1.4 + P * 1.1 + T * 0.6;
    if (has(c, 'flying')) v += 0.3 + P * 0.35;
    if (has(c, 'trample')) v += P * 0.15;
    if (has(c, 'double strike')) v += P * 0.8; else if (has(c, 'first strike')) v += 0.3 + P * 0.1;
    if (has(c, 'lifelink')) v += 0.3 + P * 0.35;
    if (has(c, 'menace')) v += P * 0.25;
    for (const [k, n] of [['deathtouch', 1.2], ['vigilance', 0.3], ['reach', 0.2], ['haste', 0.1], ['hexproof', 0.6], ['shroud', 0.5], ['indestructible', 1.5]]) if (has(c, k)) v += n;
    if (has(c, 'defender')) v -= 0.3 + P * 0.9;
    return v + Math.min(1.5, 0.5 * c.abilities.filter(a => a.kind !== 'keyword' && !a.mana).length) + (c.abilities.some(a => a.mana) ? 0.8 : 0);
  }
  function permanentWorth(o, c, landsBefore = 0) {
    let v = 0;
    if (is(c, 'creature')) v = creatureWorth(c);
    else if (is(c, 'planeswalker')) v = 3 + 0.9 * (o.counters.loyalty || 0);
    else if (is(c, 'land')) v = (landsBefore < 7 ? 3 : 1.5) + 0.1 * c.abilities.filter(a => a.kind === 'activated').length;
    else if (o.attachedTo && c.subtypes.includes('Aura')) v = 0.6;   // what it does shows on what it's attached to
    else v = (o.token ? 1 : 1.8) + 0.7 * Math.min(6, c.manaValue || 0);
    if (is(c, 'land') && is(c, 'creature')) v += 2;
    if (o.tapped) v -= 0.05;
    if (o.counters.stun) v -= 0.5 * Math.min(3, o.counters.stun);
    return v;
  }
  // Life matters more the less there is of it.
  const lifeWorth = n => (n <= 0 ? -200 : 6 * Math.sqrt(n));

  // The whole game for player p. Effects that end this turn don't count: a creature that is big only until end of turn hasn't gained anything.
  E.gameValue = (g, p) => {   // (what is still needed is worked out below, on a game that stands still)
    if (g.over) return g.winner === p ? 1e6 : g.winner == null ? 0 : -1e6;
    if (g.players[p].lost) return -1e6;
    const eff = g.effects, brief = eff.some(e => e.duration === 'eot');
    if (brief) g.effects = eff.filter(e => e.duration !== 'eot');
    const all = E.allChars(g); g.effects = eff;
    let v = 0;
    for (const pl of g.players) {
      const sign = pl.id === p ? 1 : -1; if (pl.lost) { if (sign < 0) v += 300; continue; }
      let mine = lifeWorth(pl.life), lands = 0;
      const hits = Object.values(pl.commanderDamage || {}); if (hits.length) mine = lifeWorth(Math.min(pl.life, (21 - Math.max(...hits)) * 40 / 21));   // 21 from one commander is a loss, whatever the life total
      if (pl.commanders) for (const id of g.zones.command) if (g.obj[id].commander != null && g.obj[id].owner === pl.id) mine += Math.max(0.5, 3 - 0.5 * E.commanderTax(g, id));   // it can still be cast
      for (const o of E.permanents(g)) if (o.controller === pl.id) { const c = all[o.id]; mine += permanentWorth(o, c, lands); if (is(c, 'land')) lands++; }
      for (const id of pl.zones.hand) { const o = g.obj[id], land = o.card !== HIDDEN && is(E.baseChars(g, o), 'land'); mine += land && lands > 5 ? 1.2 : CARD; }
      if (pl.zones.library.length < 4) mine -= 4 * (4 - pl.zones.library.length);
      if (g.monarch === pl.id) mine += 3;
      if (pl.blessing) mine += 0.5;
      mine += 0.3 * Math.min(8, pl.energy || 0);
      v += sign * mine;
    }
    return v;
  };

  // How much a card in a hand, library or graveyard is wanted now.
  function cardWorth(g, p, id) {
    const o = g.obj[id]; if (!o || o.card === HIDDEN) return 2;
    const c = E.chars(g, id);
    if (o.zone === 'battlefield') return permanentWorth(o, c);
    const pl = g.players[p], lands = E.permanents(g).filter(x => x.controller === p && is(E.chars(g, x.id), 'land')).length, held = pl.zones.hand.filter(x => g.obj[x].card !== HIDDEN && is(E.baseChars(g, g.obj[x]), 'land')).length;
    if (is(c, 'land')) return lands + held < 3 ? 6 : lands + held < 5 ? 3.5 : 1;
    const mv = c.manaValue || 0, body = is(c, 'creature') ? creatureWorth(c) * 0.5 : 1.5;
    return 1.5 + body + Math.min(mv, 6) * 0.3 - Math.max(0, mv - lands - 2) * 0.7;
  }

  // ---- quick answers, by rules of thumb (used inside look-ahead, and wherever looking ahead isn't needed) ----
  const HARM = ['damage', 'destroy', 'exile', 'counter', 'tap', 'loseLife', 'mill', 'sacrificeOne', 'discard', 'discardChoose', 'exileGraveyards'];
  const harmful = steps => (steps || []).some(s => HARM.includes(s.t) || (s.t === 'putCounters' && (s.kind === '-1/-1' || s.kind === 'stun')) || (s.t === 'continuous' && (s.layers || []).some(l => l.op && l.op.mod && (l.op.mod[0] < 0 || l.op.mod[1] < 0))) || (s.t === 'may' && harmful(s.body)) || (s.t === 'bounce'));
  const topAbility = g => { const o = g.obj[g.zones.stack[g.zones.stack.length - 1]]; return o ? { o, ab: o.ability || E.spellAbility(g, o) } : null; };
  const refWorth = (g, p, r) => (r.player != null ? 4 : cardWorth(g, p, r.obj));
  const ownerOf = (g, r) => (r.player != null ? r.player : g.obj[r.obj].controller);

  function quickTargets(g, q) {
    const p = q.who, top = topAbility(g), hurt = q.spec === 'enchant' ? false : top ? harmful(top.ab.effect) : true;
    const known = new Map(q.options.map(r => [r, (ownerOf(g, r) === p) === hurt ? -refWorth(g, p, r) : refWorth(g, p, r)])), score = r => known.get(r);
    const list = q.options.slice().sort((a, b) => score(b) - score(a)), out = [];
    for (const r of list) { if (out.length >= q.max || (out.length >= q.min && score(r) < 0)) break; out.push(r); }
    return out;
  }

  const LEAST = /^(discard|sacrifice|exile to|exile from your|exile one you|tap to pay|return to its owner|put on the bottom|the creature that gets the -1|collect evidence)/;
  function quickCards(g, q) {
    const p = q.who, known = new Map(q.from.map(id => [id, q.keepType || /^(legend|keep)/.test(q.why) ? permanentWorth(g.obj[id], E.chars(g, id)) : cardWorth(g, p, id)])), w = id => known.has(id) ? known.get(id) : cardWorth(g, p, id), up = q.from.slice().sort((a, b) => w(a) - w(b)), down = up.slice().reverse();
    if (q.power) { const out = []; let sum = 0; for (const id of q.from.slice().sort((a, b) => (E.chars(g, a).power || 0) - (E.chars(g, b).power || 0)).reverse()) { if (sum >= q.power) break; out.push(id); sum += E.chars(g, id).power || 0; } return out; }   // crew
    if (q.share && q.max > 1) { let best = []; for (const t of E.LAND_TYPES) { const l = down.filter(id => E.chars(g, id).subtypes.includes(t)).slice(0, q.max); if (l.length > best.length) best = l; } return best.length ? best : down.slice(0, 1); }   // two lands that share a type
    if (/^untap/.test(q.why)) return down.filter(id => g.obj[id].controller === p && g.obj[id].tapped).slice(0, q.max);
    if (q.orOne && q.orOne.length) return [q.orOne.slice().sort((a, b) => w(a) - w(b))[0]];   // one card of the kind that's enough
    if (q.total && q.total.atLeast != null) { const out = []; let sum = 0; for (const id of up.slice().sort((a, b) => E.chars(g, b).manaValue - E.chars(g, a).manaValue)) { if (sum >= q.total.atLeast) break; out.push(id); sum += E.chars(g, id).manaValue; } return out; }
    if (q.total != null) { const out = []; let left = q.total; for (const id of down) { const mv = E.chars(g, id).manaValue; if (out.length < q.max && mv <= left) { out.push(id); left -= mv; } } return out; }
    if (q.typesMin) { const out = [], seen = new Set(), add = id => { out.push(id); for (const t of E.chars(g, id).types) seen.add(t); }; for (const id of up) if (seen.size < q.typesMin && E.chars(g, id).types.some(t => !seen.has(t))) add(id); for (const id of up) if (out.length < q.min && !out.includes(id)) add(id); return out; }
    if (/^scry: put on the bottom|^surveil: put/.test(q.why)) return q.from.filter(id => w(id) < 2);
    if (/first one on top/.test(q.why)) return q.max < q.from.length ? up.slice(0, q.max).reverse() : down;   // some of a hand (the least wanted), or all of the cards in an order
    if (/last one lowest/.test(q.why) && q.min === q.max) return down;
    if (LEAST.test(q.why)) return up.slice(0, q.min);
    return down.slice(0, q.max);
  }

  // Damage split over several targets: enough to kill each in turn, the rest on the last.
  function quickDivide(g, q) {
    let left = q.n; const out = q.among.map(ref => ({ ref, n: 1 })); left -= out.length;
    for (const d of out) { const need = d.ref.player != null ? 99 : Math.max(1, (E.chars(g, d.ref.obj).toughness || 1) - (g.obj[d.ref.obj].damage || 0)); const more = Math.min(left, need - 1); d.n += more; left -= more; }
    out[out.length - 1].n += left; return out;
  }
  function quickDamage(g, q) {
    let left = q.n; const out = q.blockers.map((id, i) => { const n = Math.min(left, q.lethal[i]); left -= n; return { ref: { obj: id }, n }; });
    if (left && q.trample) { const a = g.combat.attackers.find(x => x.id === q.attacker); out.push({ ref: a.defender, n: left }); } else if (left) out[out.length - 1].n += left;
    return out;
  }

  // Paying: ordinary mana first, then other help (delve, improvise, 2 life for a Phyrexian symbol).
  function plan(g, q) {
    if (q.convoke) {   // the creatures tapped pay their part first; they can't be tapped for mana too
      const ways = E.convokeCosts(g, q.cost, q.convoke), h = E.fork(g); for (const id of q.convoke) h.obj[id].tapped = true;
      for (let w = 0; w < ways.length; w++) { const pay = ways[w].length ? plan(h, Object.assign({}, q, { cost: ways[w], convoke: null, phyrexian: ways[w].filter(s => /\/P$/.test(s)).length })) : { activate: [], spend: {} }; if (pay) return Object.assign(pay, { convokeWay: w }); } return null;
    }
    const p = q.who, cost = q.cost, less = (list, k) => { const out = []; for (const s of list) { if (/^\d+$/.test(s) && k) { const m = Math.min(k, +s); k -= m; if (+s - m) out.push(String(+s - m)); } else out.push(s); } return out; };
    const lives = q.phyrexian || 0;
    for (let k = 0; k <= lives; k++) {
      if (k && !(g.players[p].life > 2 * k + 4)) break;
      let c = cost.slice(); for (let i = 0; i < k; i++) c.splice(c.findIndex(s => /\/P$/.test(s)), 1);
      const extra = k ? { phyrexianLife: k } : {};
      if (q.delve) { const n = Math.min(q.delve.max, q.delve.from.length), pay = E.planPayment(g, p, less(c, n), q.purpose, q.keep); if (pay) return Object.assign(pay, extra, { delve: q.delve.from.slice().sort((a, b) => cardWorth(g, p, a) - cardWorth(g, p, b)).slice(0, n) }); continue; }
      const pay = E.planPayment(g, p, c, q.purpose, q.keep); if (pay) return Object.assign(pay, extra);
      if (q.improvise) for (let n = 1; n <= Math.min(q.improvise.max, q.improvise.from.length); n++) { const pay2 = E.planPayment(g, p, less(c, n), q.purpose); if (!pay2) continue; const tapped = new Set(pay2.activate.map(a => a.id)), help = q.improvise.from.filter(id => !tapped.has(id)).slice(0, n); if (help.length === n) return Object.assign(pay2, extra, { improvise: help }); }
    }
    return null;
  }

  // Blocks: take the good fights, trade when it's worth it, and throw a creature in front only to stay alive.
  function fight(g, aId, bIds) {   // does the attacker die, and which blockers do?
    const a = E.chars(g, aId), left = id => Math.max(0, (E.chars(g, id).toughness || 0) - (g.obj[id].damage || 0)), solid = c => has(c, 'indestructible');
    const quick = c => has(c, 'first strike') || has(c, 'double strike'), pow = c => Math.max(0, c.power || 0);
    const lethal = (from, to, id) => pow(from) > 0 && !solid(to) && !E.hasProtection(g, { obj: id }, { src: from.id }) && (has(from, 'deathtouch') || pow(from) >= left(id));
    let need = 0; const bs = bIds.map(id => ({ id, c: Object.assign({}, E.chars(g, id), { id }) })), ac = Object.assign({}, a, { id: aId });
    let power = pow(a); const dead = [];
    for (const b of bs) if (lethal(ac, b.c, b.id)) { const cost = has(a, 'deathtouch') ? 1 : left(b.id); if (cost <= power) { power -= cost; dead.push(b.id); } }
    const strikes = bs.filter(b => !(quick(a) && !quick(b.c) && dead.includes(b.id)));   // killed before it hits back
    if (!solid(a)) for (const b of strikes) if (!E.hasProtection(g, { obj: aId }, { src: b.id })) need += has(b.c, 'deathtouch') && pow(b.c) ? 99 : pow(b.c);
    const dies = need > 0 && need >= left(aId);
    const early = dies && bs.some(b => quick(b.c)) && !quick(a) && bs.filter(b => quick(b.c)).reduce((s, b) => s + (has(b.c, 'deathtouch') ? 99 : pow(b.c)), 0) >= left(aId);
    return { dies, dead: early ? [] : dead };
  }
  function quickBlocks(g, q) {
    const p = q.who, worth = id => creatureWorth(E.chars(g, id)), power = id => Math.max(0, E.chars(g, id).power || 0) * (has(E.chars(g, id), 'double strike') ? 2 : 1);
    const free = new Set(q.options), out = [], att = q.attackers.slice().sort((a, b) => worth(b) - worth(a)), atPlayer = new Set(g.combat.attackers.filter(a => a.defender.player === p).map(a => a.id)), blocked = new Set();
    const can = (a, b) => !E.cantBlock(g, p, a, b), put = (a, bs) => { for (const b of bs) { free.delete(b); out.push({ id: b, blocks: a }); } blocked.add(a); };
    for (const a of att) {
      const menace = has(E.chars(g, a), 'menace'), list = [...free].filter(b => can(a, b)), groups = menace ? [] : list.map(b => [b]);
      for (let i = 0; i < list.length && i < 6; i++) for (let j = i + 1; j < list.length && j < 6; j++) groups.push([list[i], list[j]]);
      let best = null;
      for (const bs of groups) { const f = fight(g, a, bs), gain = (f.dies ? worth(a) : 0) - f.dead.reduce((s, b) => s + worth(b), 0) + power(a) * 0.35 - (bs.length - 1) * 0.6; if (gain > 0.4 && (!best || gain > best.gain) && (f.dies || !f.dead.length)) best = { bs, gain }; }
      if (best) put(a, best.bs);
    }
    const coming = () => q.attackers.filter(a => atPlayer.has(a) && !blocked.has(a)).reduce((s, a) => s + power(a), 0);
    for (const a of q.attackers.slice().sort((x, y) => power(y) - power(x))) {
      if (coming() < g.players[p].life) break; if (blocked.has(a) || !atPlayer.has(a)) continue;
      const list = [...free].filter(b => can(a, b)).sort((x, y) => worth(x) - worth(y)), n = has(E.chars(g, a), 'menace') ? 2 : 1; if (list.length >= n) put(a, list.slice(0, n));
    }
    return out;
  }

  const wantedColors = (g, p) => { const n = { W: 0, U: 0, B: 0, R: 0, G: 0 }; for (const id of g.players[p].zones.hand) { const c = g.obj[id].card !== HIDDEN && E.baseChars(g, g.obj[id]).cost; for (const s of c || []) for (const k of E.COLORS) if (s.includes(k)) n[k]++; } return n; };

  // An answer to any request, always a legal one.
  E.quickAnswer = (g, q) => (q.type === 'priority' ? { act: 'pass' } : E.steady(g, () => quickAnswer(g, q)));
  const quickAnswer = (g, q) => {
    const p = q.who, pl = g.players[p];
    switch (q.type) {
      case 'priority': return { act: 'pass' };
      case 'mulligan': { const hand = pl.zones.hand, n = hand.filter(id => is(E.baseChars(g, g.obj[id]), 'land')).length; return q.mulligans < 2 && (n < 2 || n > 5); }
      case 'yesNo': { if (q.commander) return q.commander !== 'hand'; const life = /pay (\d+) life/.exec(q.why); return life ? pl.life > +life[1] + 6 : true; }
      case 'pay': return plan(g, q);
      case 'payOptional': { const x = plan(g, q); return x ? Object.assign({ pay: true }, x) : { pay: false }; }
      case 'chooseTargets': return quickTargets(g, q);
      case 'chooseNewTargets': { const t = quickTargets(g, Object.assign({}, q, { min: q.current.length, max: q.current.length })); return t.length === q.current.length ? t : q.current; }
      case 'chooseCards':
        if (q.convoke) {   // as few creatures as it takes, the least useful ones first
          const list = q.from.slice().sort((a, b) => cardWorth(g, q.who, a) - cardWorth(g, q.who, b));
          for (let n = 0; n <= q.max; n++) for (const some of n ? [list.slice(0, n), list.filter(id => E.chars(g, id).colors.length).concat(list.filter(id => !E.chars(g, id).colors.length)).slice(0, n)] : [[]]) if (plan(g, { who: q.who, type: 'pay', cost: q.convoke.cost, purpose: { spell: q.convoke.spell }, convoke: some.length ? some : null })) return some; return [];
        }
        return quickCards(g, q);
      case 'chooseModes': return q.legal.slice(0, q.count);
      case 'chooseColor': { const n = wantedColors(g, p); return q.options.slice().sort((a, b) => (n[b] || 0) - (n[a] || 0))[0]; }
      case 'chooseOption': {
        const known = pl.zones.hand.concat(pl.zones.library, E.permanents(g).filter(o => o.controller === p).map(o => o.id)).filter(id => g.obj[id].card !== HIDDEN);
        if (q.options.length > 20) { const n = {}; for (const id of known) for (const t of E.baseChars(g, g.obj[id]).subtypes) if (q.options.includes(t)) n[t] = (n[t] || 0) + 1; const best = Object.keys(n).sort((a, b) => n[b] - n[a])[0]; return best || q.options[0]; }   // the creature type it has most of
        if (q.options.every(t => E.BASIC_LAND_MANA[t])) { const n = wantedColors(g, p); return q.options.slice().sort((a, b) => n[E.BASIC_LAND_MANA[b]] - n[E.BASIC_LAND_MANA[a]])[0]; }
        return q.options[0];
      }
      case 'chooseNumber': return q.max == null ? 0 : q.max;
      case 'chooseX': return q.max != null ? Math.min(3, Math.max(0, q.max - 8)) : q.cost ? mostX(g, q.who, q.cost) : 0;
      case 'chooseCost': return q.payable.slice().sort((a, b) => (q.options[a].life ? (pl.life > 8 ? 0 : 2) : 1) - (q.options[b].life ? (pl.life > 8 ? 0 : 2) : 1))[0];
      case 'chooseReplacement': return q.options[0];
      case 'chooseDefender': return q.options.slice().sort((a, b) => (a.player != null ? g.players[a.player].life : 99) - (b.player != null ? g.players[b.player].life : 99))[0];
      case 'chooseName': {   // the best card it has seen another player use, else any card it knows
        const fits = n => n !== HIDDEN && n !== 'Unknown card' && (!q.land || g.cards[n].faces.some(f => is(f, 'land'))), seen = Object.values(g.obj).filter(o => o.owner !== p && o.card && o.card !== HIDDEN && g.cards[o.card]).sort((a, b) => cardWorth(g, p, b.id) - cardWorth(g, p, a.id)).map(o => o.card);
        return seen.find(fits) || Object.keys(g.cards).find(fits) || (q.land ? 'Island' : 'Lightning Bolt');
      }
      case 'orderTriggers': return null;
      case 'divide': return quickDivide(g, q);
      case 'assignCombatDamage': return quickDamage(g, q);
      case 'declareAttackers': return [];
      case 'declareBlockers': return quickBlocks(g, q);
      default: throw E.fail('the opponent has no rule for ' + q.type);
    }
  };

  // ---- looking ahead ----
  // Everyone answers by the rules of thumb; first answers one player's choices another way. A runaway chain is cut off.
  function crowd(first) { let n = 0; return { any: (g, q) => { if (++n > 400) throw E.fail('too long'); const a = first ? first(g, q) : undefined; return a === undefined ? E.quickAnswer(g, q) : a; } }; }

  // Lets the stack resolve, and a combat already begun run through its damage.
  const passing = f => { const was = E.passing; E.passing = true; try { return f(); } finally { E.passing = was; } };
  const settle = (s, first) => passing(() => resolveAll(s, first));
  function resolveAll(s, first) {
    const d = crowd(first), at = s.turn.stepIndex;
    E.run(s, E.priority(s), d);
    if (s.combat && s.combat.attackers.length) for (let k = at + 1; k <= 7 && !s.over; k++) {
      if (E.STEPS[k][0] !== 'combat') break;
      [s.turn.phase, s.turn.step] = E.STEPS[k]; s.turn.stepIndex = k;
      E.run(s, E.runStep(s, s.turn.phase, s.turn.step, k), d);
    }
  }
  // Each decision gets a fixed number of tries, shared out between the plays it could make, so it always answers in good time.
  const TRIES = 260;
  const attempt = (mem, f) => { if (++mem.looks > mem.limit) return null; try { return f(); } catch (e) { if (!e.engine) { mem.errors.push(e); } return null; } };

  // The score after player p gives one answer to a request made while something on the stack resolves: the step is carried out again with it, then the rest.
  function answerValue(mem, im, q, ans) {
    return attempt(mem, () => {
      const s = E.fork(im), ctx = E.clone(q.at.ctx), rest = ctx.rest || []; ctx.rest = []; let used = false;
      const top = s.zones.stack[s.zones.stack.length - 1], first = (g2, q2) => { if (!used && q2.type === q.type && q2.who === q.who) { used = true; return ans; } return undefined; };
      E.run(s, E.doEffect(s, ctx, [q.at.step].concat(rest)), crowd(first));
      if (top != null && s.obj[top] && s.obj[top].zone === 'stack') { s.zones.stack.splice(s.zones.stack.indexOf(top), 1); E.remember(s, top); delete s.obj[top]; }
      settle(s); return E.gameValue(s, q.who);
    });
  }
  // The best of several answers; `usual` wins ties.
  function best(answers, value, usual) { let top = null; for (const a of answers) { const v = value(a); if (v != null && (!top || v > top.v + (a === usual ? -0.01 : 0.01))) top = { a, v }; } return top; }

  // Two cards or permanents that are the same in every way that matters are one choice, not two.
  function sameness(g, id) {
    const o = g.obj[id]; if (o.card === HIDDEN) return 'x' + id;
    const worn = E.permanents(g).some(x => x.attachedTo && x.attachedTo.obj === id), named = g.effects.some(e => e.ids && e.ids.includes(id)) || (g.combat && (g.combat.attackers.some(a => a.id === id || a.blockedBy.length) || g.combat.blockers.length));
    return worn || named || o.attachedTo ? 'x' + id : JSON.stringify([o.zone, o.card || (o.token && o.token.name), o.owner, o.controller, o.face, o.tapped, o.damage, o.counters, o.controlSince === g.turn.n, o.loyaltyTurn, o.copy && o.copy.name, o.chosen]);
  }
  function distinct(list, key) { const seen = new Set(); return list.filter(x => { const k = key(x); if (seen.has(k)) return false; seen.add(k); return true; }); }

  // Targets of the spell or ability on top of the stack: each choice is tried by resolving it.
  function smartTargets(mem, im, q) {
    const top = topAbility(im); if (!top || q.spec === 'enchant') return quickTargets(im, q);
    const value = list => attempt(mem, () => {
      const s = E.fork(im), o = s.obj[top.o.id]; o.targets = Object.assign({}, o.targets, { [q.spec]: list });
      const spec = (top.ab.targets || []).find(t => t.id === q.spec); if (spec && spec.divide != null && list.length) o.divide = Object.assign({}, o.divide, { [q.spec]: list.length === 1 ? [{ ref: list[0], n: spec.divide }] : quickDivide(s, { n: spec.divide, among: list }) });
      s.turn.priority = q.who; settle(s); return E.gameValue(s, q.who);
    });
    const spec = (top.ab.targets || []).find(t => t.id === q.spec) || {}, clash = (list, r) => list.some(x => E.sameRef(x, r)) || (spec.perController && r.obj != null && list.some(x => ownerOf(im, x) === ownerOf(im, r)));
    const order = quickTargets(im, Object.assign({}, q, { min: q.options.length, max: q.options.length })), options = (q.max === 1 ? distinct(order, r => (r.player != null ? 'p' + r.player : sameness(im, r.obj))) : order).slice(0, 12);
    if (q.min === q.options.length) return order;
    let list = [], v = q.min ? -Infinity : value([]); if (v == null) v = -Infinity;
    while (list.length < q.max) {
      let top2 = null; for (const r of options) if (!clash(list, r)) { const x = value(list.concat(r)); if (x != null && (!top2 || x > top2.v + 0.01)) top2 = { r, v: x }; }
      if (!top2 || (list.length >= q.min && top2.v <= v + 0.05)) break;
      list = list.concat(top2.r); v = top2.v; if (list.length >= 5) break;
    }
    if (list.length < q.min) for (const r of order) if (list.length < q.min && !clash(list, r)) list.push(r);
    return list;
  }

  function smartModes(mem, im, q) {
    const top = topAbility(im), combos = []; if (!top) return q.legal.slice(0, q.count);
    const grow = (list, from) => { if (list.length >= q.count) combos.push(list); if (list.length < q.max) for (let i = from; i < q.legal.length; i++) grow(list.concat(q.legal[i]), i + 1); }; grow([], 0);
    const base = top.o.ability ? [] : (E.chars(im, top.o.id).cost || []), payable = q.costs ? combos.filter(l => E.planPayment(im, q.who, E.withX(base, top.o.x || 0).concat(...l.map(m => q.costs[m])), { spell: top.o.id })) : combos;
    const list = (payable.length ? payable : combos).slice(0, 24);
    const got = best(list, l => attempt(mem, () => {
      const s = E.fork(im), o = s.obj[top.o.id]; let used = false;
      const ok = E.run(s, E.chooseModesAndTargets(s, o, top.ab, q.who, { src: o.ability ? o.ability.src : o.id, event: o.ability && o.ability.event }), crowd((g2, q2) => { if (!used && q2.type === 'chooseModes') { used = true; return l; } return q2.type === 'chooseTargets' && q2.options.length < 8 ? smartTargets(mem, g2, q2) : undefined; }));
      if (!ok) return null; s.turn.priority = q.who; settle(s); return E.gameValue(s, q.who) - (q.costs ? 0.02 * l.length : 0);
    }), list[0]);
    return got ? got.a : list[0];
  }

  // Any other choice, made with the game as player p can see it. hints: what was decided when the play was picked.
  function decide(mem, im, q, hints) {
    const quick = () => E.quickAnswer(im, q), judge = answers => { const u = answers[0], b = q.at ? best(answers, a => answerValue(mem, im, q, a), u) : null; return b ? b.a : u; };
    if (q.type === 'chooseTargets') return smartTargets(mem, im, q);
    if (q.type === 'chooseModes') return smartModes(mem, im, q);
    if (q.type === 'chooseX' && q.max != null) { const n = Math.min(q.max - 1, 8); return n > 0 ? judge([...new Set([1, 2, 3, 5, n])].filter(x => x <= n)) : 0; }   // life for X
    if (q.type === 'chooseX') return q.cost ? quick() : hints.x != null ? hints.x : 0;
    if (q.commander) return quick();   // to the command zone rather than a graveyard, exile or the library; a hand is better still
    if (q.type === 'yesNo' && (q.kicker || q.optionalCost)) return hints.extra != null ? hints.extra : false;
    if (q.type === 'chooseNumber') return !q.at ? (hints.times || 0) : judge([...new Set([q.max, 0, Math.ceil(q.max / 2)])]);
    if (q.type === 'yesNo') return q.at ? judge([true, false]) : quick();
    if (q.type === 'payOptional') { const pay = quick(); return pay.pay && q.at ? judge([{ pay: false }, pay]) : pay; }
    if (q.type === 'chooseOption' && q.at && q.options.length <= 6) return judge([quick()].concat(q.options.filter(x => x !== quick())));
    if (q.type === 'chooseCards' && q.at && q.max === 1 && q.from.length > 1 && q.from.length <= 40 && !/^(scry|surveil)/.test(q.why)) {
      const u = quick(), order = quickCards(im, Object.assign({}, q, { min: 1 })), rest = q.from.slice().sort((a, b) => cardWorth(im, q.who, b) - cardWorth(im, q.who, a)).slice(0, 8);
      return judge([u].concat([...new Set(order.concat(rest))].filter(id => !(u.length === 1 && u[0] === id)).map(id => [id]), q.min === 0 && u.length ? [[]] : []));
    }
    return quick();
  }

  // ---- what to play ----
  // One play carried out on a copy: its score once everything has resolved, or null if it can't be done.
  function playValue(mem, im, p, act, hints, notes) {
    return attempt(mem, () => {
      const s = E.fork(im); s.turn.priority = p;
      const first = (g2, q2) => {
        if (q2.who !== p) return undefined;
        if (notes) { if (q2.type === 'chooseX') notes.x = maxX(g2, p); if (q2.kicker || q2.optionalCost) notes.extra = true; if (q2.type === 'chooseNumber' && q2.max == null) notes.times = true; }
        if (['chooseX', 'chooseNumber', 'chooseModes'].includes(q2.type) || q2.kicker || q2.optionalCost || (q2.type === 'chooseTargets' && q2.spec !== 'enchant')) return decide(mem, g2, q2, hints);
        return undefined;
      };
      if (act.act === 'land') E.run(s, E.playLand(s, p, act.id, act.face || 0), crowd());
      else { const r = E.run(s, act.act === 'cast' ? E.cast(s, p, act.id, act.face || 0, act.alt || null) : E.activate(s, p, act.id, act.idx), crowd(first)); if (!r.ok) return null; }
      settle(s); return { v: E.gameValue(s, p), s };
    });
  }
  // The largest X that can be paid for the spell on top of the stack.
  function mostX(g, p, cost, spell) { for (let x = 12; x > 0; x--) if (E.planPayment(g, p, E.withX(cost, x), spell != null ? { spell } : null)) return x; return 0; }
  function maxX(g, p) { const o = g.obj[g.zones.stack[g.zones.stack.length - 1]], cost = E.chars(g, o.id).cost || []; return mostX(g, p, cost, o.id); }

  function bestWay(mem, im, p, act) {
    const notes = {}, tries = []; let top = null; const go = h => { const r = playValue(mem, im, p, act, h, notes); if (r && (!top || r.v > top.v + 0.01)) top = Object.assign(r, { hints: h }); };
    go({});
    if (notes.x) for (const x of [...new Set([notes.x, notes.x - 1, 3, 2, 1])].filter(k => k > 0 && k <= notes.x)) tries.push({ x });
    if (notes.extra) tries.push({ extra: true }, ...tries.map(t => Object.assign({ extra: true }, t)));
    if (notes.times) tries.push({ times: 1 }, { times: 2 }, { times: 3 });
    for (const h of tries) go(h);
    return top;
  }

  // Could the mana for it be found at all? Only a clear no counts: a cost that something may lower, or that more than mana can pay, is tried.
  E.affordable = (g, p, act) => affordable(g, p, act);
  // Can the spell being cast be paid for with this added to its cost (a kicker)? Only a sure no is a no: where a cost can change, the player is asked.
  E.affordableWith = (g, p, id, more) => {
    const o = g.obj[id], f = E.def(g, o).faces[o.castFace || 0]; if (!f.cost || (o.cast && o.cast.alt) || f.cost.concat(more).some(s => /\/P$/.test(s)) || f.abilities.some(a => a.costLess || a.name === 'delve' || a.name === 'improvise' || a.name === 'convoke') || E.staticsWith(g, 'firstSpellCostsLess').length || E.staticsWith(g, 'spellsCostLess').length || E.staticsWith(g, 'costLess').length) return true;
    return g.players[p].special.length > 0 || E.permanents(g).some(x => x.controller === p && E.def(g, x).faces.some(y => y.abilities.some(a => a.mana && a.effect.some(e => e.spec)))) || E.couldPay(g, p, E.withX(f.cost, 0).concat(more), { spell: id });
  };
  function affordable(g, p, act) {
    if (act.act === 'activate') { const a = E.chars(g, act.id).abilities.find(x => x.idx === act.idx); return !a || a.costLess || !a.cost.mana || E.couldPay(g, p, E.withX(a.cost.mana, 0), { ability: act.id }, a.cost.tap ? act.id : null); }
    const f = E.def(g, g.obj[act.id]).faces[act.face || 0]; if (act.alt || !f.cost) return true;
    if (f.cost.some(s => /\/P$/.test(s)) || f.abilities.some(a => a.costLess || a.name === 'delve' || a.name === 'improvise' || a.name === 'convoke') || E.staticsWith(g, 'firstSpellCostsLess').length || E.staticsWith(g, 'spellsCostLess').length) return true;
    return g.players[p].special.length > 0 || E.permanents(g).some(o => o.controller === p && E.def(g, o).faces.some(x => x.abilities.some(a => a.mana && a.effect.some(e => e.spec)))) || E.couldPay(g, p, E.withX(f.cost, 0).concat(E.commanderTax(g, act.id) ? [String(E.commanderTax(g, act.id))] : []));
  }
  const myCreatures = (g, p) => E.permanents(g).filter(o => o.controller === p && is(E.chars(g, o.id), 'creature'));
  function isQuick(g, act) {   // could it wait for another player's turn?
    const c = act.act === 'cast' ? E.def(g, g.obj[act.id]).faces[act.face || 0] : null;
    if (c) return is(c, 'instant') || c.abilities.some(a => a.kind === 'keyword' && a.name === 'flash');
    const a = E.chars(g, act.id).abilities.find(x => x.idx === act.idx); return !!a && !a.sorcery && a.cost.loyalty == null && !is(E.chars(g, act.id), 'land');
  }

  function choosePlay(mem, g, q) {
    const p = q.who, pass = { act: 'pass' }, t = g.turn, mine = t.active === p, stack = g.zones.stack;
    if (stack.length && g.obj[stack[stack.length - 1]].controller === p) return pass;   // let it resolve
    const main = mine && t.step === 'main' && !stack.length;
    const moment = stack.length || main || (t.phase === 'combat' && ['declare attackers', 'declare blockers'].includes(t.step) && g.combat && g.combat.attackers.length) || (!mine && t.step === 'end');
    if (!moment) return pass;
    const used = k => mem.uses[k] || 0, key = a => [a.act, a.id, a.idx, a.face, a.alt].join(':'), acts = q.options.filter(a => (a.act === 'land' || a.act === 'cast' || a.act === 'activate') && used(key(a)) < 4);
    if (!acts.length || mem.count > 60) return pass;
    const im = E.imagine(g, p); im.turn.priority = p;
    const base = attempt(mem, () => { const s = E.fork(im); settle(s); return { v: E.gameValue(s, p), s }; }); if (!base) return pass;
    const say = (a, h) => { mem.count++; mem.uses[key(a)] = used(key(a)) + 1; mem.hints = h || {}; return a; };

    const lands = acts.filter(a => a.act === 'land');
    if (lands.length) {   // a land first: the one that helps cast what's in hand
      const need = wantedColors(im, p), havePart = new Set(); for (const o of E.permanents(im)) if (o.controller === p) for (const a of E.chars(im, o.id).abilities) if (a.mana) for (const e of a.effect) for (const k of (e.mana || []).concat(e.oneOf || [], e.anyColor ? E.anyColors(im, p, e) : [])) havePart.add(k);
      const score = a => { const r = playValue(mem, im, p, a, {}); if (!r) return -99; const o = E.permanents(r.s).find(x => x.controller === p && !im.obj[x.id]), makes = new Set(); if (o) for (const ab of E.chars(r.s, o.id).abilities) if (ab.mana) for (const e of ab.effect) for (const k of (e.mana || []).concat(e.oneOf || [], e.anyColor ? E.COLORS : [])) makes.add(k); let s = r.v; for (const k of makes) s += (need[k] ? 0.3 * Math.min(4, need[k]) : 0) + (need[k] && !havePart.has(k) ? 1.5 : 0); return s + (o && !o.tapped ? 0.4 : 0); };
      const b = best(lands, score, null); if (b && b.v > base.v - 6) return say(b.a);
    }
    const attackers = main && t.phase === 'main1' ? myCreatures(im, p).filter(o => E.canAttack(im, o)).length : 0, foes = s => myCreatures(s, 0).concat(...im.players.slice(1).map(x => myCreatures(s, x.id))).filter(o => o.controller !== p && !o.tapped).length;
    const near = im.players.some(x => x.id !== p && !x.lost && x.life <= 6);
    const list = E.steady(im, () => distinct(acts.filter(a => a.act !== 'land').map(a => ({ a, quick: isQuick(im, a) })).filter(x => !(main && x.quick && !near && !(t.phase === 'main1' && attackers)) && affordable(im, p, x.a)), x => [x.a.act, x.a.idx, x.a.face, x.a.alt, sameness(im, x.a.id)].join('|')));
    let top = null; const share = Math.max(12, Math.floor((TRIES - mem.looks) / Math.max(1, list.length)));
    for (const { a, quick } of list) {
      mem.looks = 0; mem.limit = share;
      const r = bestWay(mem, im, p, a); if (!r) continue;
      const gain = r.v - base.v, wins = r.v > 1e5;
      if (gain < (a.act === 'activate' ? 0.25 : 0.15)) continue;
      // On its own turn, a permanent with flash waits for another player's turn, and a card that counters spells waits for a spell while another player has cards.
      if (!wins && a.act === 'cast' && quick) { const f = E.def(im, im.obj[a.id]).faces[a.face || 0], held = im.players.some(x => x.id !== p && !x.lost && x.zones.hand.length); if ((mine && !stack.length && !is(f, 'instant')) || (!stack.length && held && f.abilities.some(k => (k.targets || []).some(s => s.filter && s.filter.kind === 'spell')))) continue; }
      if (main && !wins) {
        if (quick && !(t.phase === 'main1' && attackers && foes(r.s) < foes(base.s) && gain > 1)) continue;   // instants wait for the other players' turns, unless one clears the way for an attack
        if (attackers && a.act === 'cast' && is(E.def(im, im.obj[a.id]).faces[a.face || 0], 'creature') && !E.def(im, im.obj[a.id]).faces[a.face || 0].abilities.some(k => k.name === 'haste')) continue;   // creatures that can't attack yet come after combat, so blockers have less to go on
      }
      if (!top || gain > top.gain + 0.01) top = { a, gain, hints: r.hints };
    }
    return top ? say(top.a, top.hints) : pass;
  }

  // ---- combat ----
  // What the other players' creatures could do on their next turn to what is left untapped.
  const danger = (s, p) => E.steady(s, () => worstHit(s, p));
  function worstHit(s, p) {
    if (s.over) return 0;
    const home = myCreatures(s, p).filter(o => !o.tapped); let worst = 0;
    for (const e of E.opponents(s, p)) {
      const hits = myCreatures(s, e).filter(o => !has(E.chars(s, o.id), 'defender') && !o.counters.stun).map(o => E.chars(s, o.id)).sort((a, b) => (b.power || 0) - (a.power || 0)); let walls = home.map(o => E.chars(s, o.id)), dmg = 0;
      for (const h of hits) { const i = walls.findIndex(w => !has(h, 'flying') || has(w, 'flying') || has(w, 'reach')); if (i >= 0) walls = walls.filter((_, k) => k !== i); else dmg += Math.max(0, h.power || 0); }
      worst += dmg;
    }
    const life = s.players[p].life; return worst >= life ? 60 : worst * (life - worst < 8 ? 0.6 : 0.25);
  }
  // How long the board has stood still: 0 while permanents die or players take combat damage, up to 1 when neither has happened for several rounds.
  function stalled(g) {
    let last = 0; for (let i = g.log.length - 1; i >= 0; i--) { const e = g.log[i]; if (e.type === 'lose' || (e.type === 'damage' && e.combat && e.to.player != null) || (e.type === 'move' && e.from === 'battlefield' && e.to === 'graveyard')) { last = e.turn; break; } }
    const round = E.livePlayers(g).length; return Math.max(0, Math.min(1, (g.turn.n - Math.max(last, 5 * round) - round) / (4 * round)));
  }
  function chooseAttack(mem, g, q) {
    const p = q.who, im = E.imagine(g, p), still = stalled(g);
    // When nothing happens for rounds, waiting is worth less: what the attack does to the others counts for more, and the counterattack for less.
    const force = (s, who) => (s.players[who].lost ? 0 : lifeWorth(s.players[who].life) + myCreatures(s, who).reduce((n, o) => n + creatureWorth(E.chars(s, o.id)), 0)), before = still ? E.opponents(im, p).map(x => [x, E.steady(im, () => force(im, x))]) : [];
    const value = list => attempt(mem, () => {
      const s = E.fork(im); s.combat = { attackers: [], blockers: [] }; s.turn.priority = p; E.setAttack(s, list, q.options, q.defenders); settle(s);
      const d = danger(s, p), hurt = still && !s.over ? E.steady(s, () => before.reduce((n, [x, f]) => n + f - force(s, x), 0)) : 0;
      return E.gameValue(s, p) - (d >= 60 ? d : d * (1 - 0.7 * still)) + still * hurt;
    });
    let bestList = [], v = value([]); if (v == null) return [];
    for (const d of q.defenders.slice().sort((a, b) => (a.player != null ? im.players[a.player].life : 0) - (b.player != null ? im.players[b.player].life : 0))) {
      const order = q.options.slice().sort((a, b) => (E.chars(im, b).power || 0) - (E.chars(im, a).power || 0)).slice(0, 12), taken = new Set(bestList.map(a => a.id));
      const all = bestList.concat(q.options.filter(id => !taken.has(id)).map(id => ({ id, defender: d }))), va = value(all);
      let list = bestList, lv = v;
      const add = () => { for (const id of order) { if (list.some(a => a.id === id)) continue; const more = list.concat({ id, defender: d }), x = value(more); if (x != null && x > lv + 0.05) { list = more; lv = x; } } };
      add();
      // One attacker alone may do nothing against a good blocker where several together get through: the strongest two, three and so on are tried as a group.
      const fresh = order.filter(id => !taken.has(id)); let group = null;
      for (const n of [2, 3, 4, 6, 8, 12]) if (n <= fresh.length) { const l = bestList.concat(fresh.slice(0, n).map(id => ({ id, defender: d }))), x = value(l); if (x != null && x > (group ? group.x : lv) + 0.05) group = { l, x }; }
      if (group) { list = group.l; lv = group.x; add(); }
      if (va != null && va > lv + 0.05) {   // everyone together, then leave home those that needn't go
        list = all; lv = va; for (const id of order.slice().reverse()) { if (taken.has(id)) continue; const fewer = list.filter(a => a.id !== id), x = value(fewer); if (x != null && x > lv + 0.05) { list = fewer; lv = x; } }
      }
      if (lv > v) { bestList = list; v = lv; }
    }
    return bestList;
  }
  function chooseBlocks(mem, g, q) {
    const p = q.who, im = E.imagine(g, p);
    const value = list => attempt(mem, () => passing(() => {
      const s = E.fork(im); let used = false; s.combat.blockers = []; for (const a of s.combat.attackers) { a.blockedBy = []; a.blocked = false; }
      E.run(s, E.runStep(s, 'combat', 'declare blockers', s.turn.stepIndex), crowd((g2, q2) => { if (!used && q2.type === 'declareBlockers' && q2.who === p) { used = true; return list; } return undefined; }));
      s.turn.step = 'combat damage'; s.turn.stepIndex = 7; if (s.combat && s.combat.attackers.length && !s.over) E.run(s, E.runStep(s, 'combat', 'combat damage', 7), crowd());
      return E.gameValue(s, p);
    }));
    let list = E.steady(im, () => quickBlocks(im, q)), v = value(list), none = value([]); if (v == null || (none != null && none > v)) { list = []; v = none; }
    for (let round = 0, tries = 0; round < 3 && tries < 60; round++) {
      let better = null;
      for (const b of q.options) for (const a of [null].concat(q.attackers)) {
        if (++tries > 60) break; const now = list.find(x => x.id === b); if ((now ? now.blocks : null) === a || (a != null && E.cantBlock(im, p, a, b))) continue;
        const l = list.filter(x => x.id !== b).concat(a == null ? [] : [{ id: b, blocks: a }]), x = value(l); if (x != null && x > (better ? better.v : v == null ? -Infinity : v) + 0.05) better = { l, v: x };
      }
      if (!better) break; list = better.l; v = better.v;
    }
    return v == null ? [] : list;
  }

  // The computer opponent for one seat: a decider for E.run. opts.look: false = rules of thumb only (much faster, much weaker).
  E.opponent = (p, opts = {}) => {
    const mem = { turn: -1, count: 0, looks: 0, limit: TRIES, uses: {}, hints: {}, errors: [] };
    const answer = (g, q) => {
      if (q.who !== p) throw E.fail('this opponent plays seat ' + p);
      mem.looks = 0; mem.limit = TRIES;
      if (mem.turn !== g.turn.n) { mem.turn = g.turn.n; mem.count = 0; mem.uses = {}; }
      if (q.type === 'priority') { mem.hints = {}; return opts.look === false ? { act: 'pass' } : choosePlay(mem, g, q); }
      if (q.type === 'declareAttackers') return chooseAttack(mem, g, q);
      if (q.type === 'declareBlockers') return chooseBlocks(mem, g, q);
      return decide(mem, E.imagine(g, p), q, mem.hints);
    };
    answer.errors = mem.errors;   // faults met while looking ahead (the checks want none)
    return answer;
  };
})(ENGINE);
