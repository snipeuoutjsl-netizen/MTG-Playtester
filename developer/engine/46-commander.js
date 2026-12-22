// The Commander variant (903), from the Comprehensive Rules of 6 November 2026. Being a commander belongs to the card, not to the object:
// o.commander is its key (owner and number), kept as it changes zones and never copied (903.3).
(function (E) {
  'use strict';
  const BASIC = E.BASIC_LAND_MANA, noReminder = t => String(t || '').replace(/\([^()]*\)/g, '');
  const has = (def, re) => def.faces.some(f => noReminder(f.text).split('\n').some(l => re.test(l.trim())));

  // ---- deck construction (903.3-903.5, 702.124) ----
  // 903.4: the colors of the mana symbols in its cost and rules text, and those its color indicator or a characteristic-defining ability gives it.
  // Every face counts (903.4d-e); reminder text doesn't (903.4c).
  E.colorIdentity = def => {
    const out = new Set();
    for (const f of def.faces) {
      const text = noReminder(f.text), symbols = (f.cost || []).concat((text.match(/\{[^}]+\}/g) || []).map(x => x.slice(1, -1)));
      for (const s of symbols) for (const k of s.split('/')) if (E.COLORS.includes(k)) out.add(k);
      if (!/doesn't affect its color identity/.test(text)) for (const k of f.colors) out.add(k);
    }
    return E.COLORS.filter(k => out.has(k));
  };
  const landColors = def => [...new Set([].concat(...def.faces.map(f => f.subtypes.filter(t => BASIC[t]).map(t => BASIC[t]))))];
  const isBackground = d => d.faces[0].supertypes.includes('legendary') && d.faces[0].subtypes.includes('Background') && d.faces[0].types.includes('enchantment');
  // 903.3, 903.3a: a legendary creature, Vehicle, or Spacecraft with a power and toughness, or a card that says it can be your commander.
  E.canCommand = d => {
    const f = d.faces[0]; if (has(d, / can be your commander\.$/)) return true;
    return f.supertypes.includes('legendary') && (f.types.includes('creature') || f.subtypes.includes('Vehicle') || (f.subtypes.includes('Spacecraft') && f.power != null));
  };
  // 702.124: two commanders need the same partner ability to allow it; different ones can't be combined (702.124f).
  const partnerText = d => { for (const f of d.faces) for (const l of noReminder(f.text).split('\n')) { const m = /^Partner—(.+)$/.exec(l.trim()); if (m) return m[1].trim().toLowerCase(); } return null; };
  const partnerWith = d => { for (const f of d.faces) for (const l of noReminder(f.text).split('\n')) { const m = /^Partner with (.+)$/.exec(l.trim()); if (m) return m[1].trim(); } return null; };
  const isDoctor = d => { const f = d.faces[0], t = f.typeLine.split('—')[1]; return f.supertypes.includes('legendary') && f.types.includes('creature') && !!t && /^\s*Time Lord Doctor\s*$/.test(t.split('//')[0]); };
  E.canPartner = (a, b) => {
    const plain = d => has(d, /^Partner$/), named = (x, y) => { const n = partnerWith(x); return !!n && (n === y.name || n === y.faces[0].name); };
    if (plain(a) && plain(b)) return true;
    if (partnerText(a) && partnerText(a) === partnerText(b)) return true;
    if (named(a, b) && named(b, a)) return true;
    const one = (x, y) => (has(x, /^Choose a Background$/i) && isBackground(y)) || (has(x, /^Doctor's companion$/i) && isDoctor(y));
    return one(a, b) || one(b, a);
  };
  // What is wrong with a Commander deck, in words; an empty list means it's legal. deck: the other cards.
  E.commanderProblems = ({ commanders, deck }, defs) => {
    const out = [], cs = commanders.map(n => defs[n]), all = commanders.concat(deck), unknown = all.filter(n => !defs[n]); if (unknown.length) return ['unknown cards: ' + [...new Set(unknown)].join(', ')];
    if (!cs.length) out.push('the deck has no commander (903.3)');
    if (cs.length > 2) out.push('a deck can have two commanders at most (702.124g)');
    const paired = cs.length === 2 && E.canPartner(cs[0], cs[1]);
    if (cs.length === 2 && !paired) out.push(cs.map(d => d.name).join(' and ') + ' can\'t be commanders together (702.124)');
    for (const d of cs) if (!E.canCommand(d) && !(paired && isBackground(d))) out.push(d.name + ' can\'t be a commander (903.3)');
    if (all.length !== 100) out.push('a Commander deck has exactly 100 cards with its commander; this one has ' + all.length + ' (903.5a)');
    const count = {}; for (const n of all) count[n] = (count[n] || 0) + 1;
    const most = d => { if (d.faces[0].supertypes.includes('basic') && d.faces[0].types.includes('land')) return Infinity; if (has(d, /^A deck can have any number of cards named /)) return Infinity; for (const [w, n] of [['seven', 7], ['nine', 9]]) if (has(d, new RegExp('^A deck can have up to ' + w + ' cards named '))) return n; return 1; };
    for (const n in count) if (count[n] > most(defs[n])) out.push(count[n] + ' copies of ' + n + ': only ' + most(defs[n]) + ' allowed (903.5b)');
    const mine = new Set([].concat(...cs.map(E.colorIdentity))), off = n => E.colorIdentity(defs[n]).concat(landColors(defs[n])).some(k => !mine.has(k));   // 903.5c-d
    const wrong = [...new Set(deck)].filter(off); if (cs.length && wrong.length) out.push('outside the commander\'s color identity: ' + wrong.join(', ') + ' (903.5c)');
    return out;
  };

  // The lines that work before the game begins, as abilities that do nothing during it. "Partner with" also has an ability of its own (702.124j).
  E.deckAbility = line => {
    const l = line.trim().replace(/\.$/, ''); let m;
    if (/^(Partner|Choose a Background|Doctor's companion)$/i.test(l) || /^Partner—(Character select|Father & son|Friends forever|Survivors)$/i.test(l)) return [{ kind: 'keyword', name: 'partner', of: l }];
    if (/^~ can be your commander$/i.test(l)) return [{ kind: 'keyword', name: 'can be your commander' }];
    if (/^A deck can have (any number of|up to (seven|nine)) cards named ~$/i.test(l)) return [{ kind: 'keyword', name: 'deck limit' }];
    if ((m = /^Partner with (.+)$/.exec(l))) return [{ kind: 'keyword', name: 'partner', of: l }, { kind: 'triggered', name: 'partner with', trigger: { on: 'enters', self: true }, targets: [{ id: 't1', filter: { kind: 'player' }, min: 1, max: 1 }],
      effect: [{ t: 'may', who: { target: 't1' }, why: 'search your library for ' + m[1], body: [{ t: 'search', who: { target: 't1' }, n: 1, group: { named: m[1] }, bind: 'found' }, { t: 'reveal', what: { bound: 'found' } }, { t: 'toHand', what: { bound: 'found' } }, { t: 'shuffle', who: { target: 't1' } }] }] }];
    return null;
  };

  // ---- the game ----
  // 903.6: each player's commanders start face up in the command zone. 903.4a: color identity is settled before the game begins.
  E.placeCommanders = (g, players) => {
    g.variant = 'commander';
    players.forEach((p, i) => {
      const pl = g.players[i], names = p.commanders || []; pl.commanders = []; pl.commanderDamage = {}; pl.identity = names.length ? E.COLORS.filter(k => names.some(n => E.colorIdentity(g.cards[n]).includes(k))) : null;
      names.forEach((name, k) => { const key = i + '-' + k, id = E.makeObject(g, { card: name, owner: i, zone: 'command' }); g.obj[id].commander = key; pl.commanders.push({ key, name, casts: 0 }); });
    });
  };
  E.commanderOf = (g, key) => { for (const p of g.players) for (const c of p.commanders || []) if (c.key === key) return c; return null; };
  // 903.8: {2} more for each time this player has cast it from the command zone before.
  E.commanderTax = (g, id) => { const o = g.obj[id], c = o && o.commander != null && o.zone === 'command' ? E.commanderOf(g, o.commander) : null; return c ? 2 * c.casts : 0; };

  // 903.9b: a commander that would be put into its owner's hand or library may go to the command zone instead.
  E.commanderInstead = function* (g, id, to) {
    const o = g.obj[id]; if (!o || o.commander == null || o.zone === 'command' || (to !== 'hand' && to !== 'library')) return to;
    return (yield { who: o.owner, type: 'yesNo', why: 'put your commander ' + E.def(g, o).name + ' into the command zone instead of your ' + to, id, commander: to }) ? 'command' : to;
  };
  // 903.9a, 704.6d: a commander put into a graveyard or exile since the last check may be put into the command zone by its owner.
  E.commandersHome = function* (g) {
    let did = false;
    for (const p of E.apnap(g)) for (const o of Object.values(g.obj)) if (o.owner === p && o.justLeft) {
      delete o.justLeft; if (!['graveyard', 'exile'].includes(o.zone)) continue;
      if (yield { who: p, type: 'yesNo', why: 'put your commander ' + E.def(g, o).name + ' into the command zone', id: o.id, commander: o.zone }) { yield* E.move(g, o.id, 'command', { cause: 'sba' }); did = true; }
    }
    return did;
  };
  // 903.10a, 704.6c: 21 or more combat damage from the same commander.
  E.commanderHit = (g, player, src, n) => { const c = src ? src.commander : null; if (c == null) return; const d = g.players[player].commanderDamage; if (d) d[c] = (d[c] || 0) + n; };
  E.commanderLethal = pl => Object.values(pl.commanderDamage || {}).some(n => n >= 21);

  // What everyone may see about each player's commanders: where each is, what it costs more, and the damage each player has taken from it.
  E.commanderView = g => (g.variant !== 'commander' ? null : g.players.map(pl => pl.commanders.map(c => {
    const o = Object.values(g.obj).find(x => x.commander === c.key);
    return { name: c.name, owner: pl.id, zone: o ? (['hand', 'library'].includes(o.zone) ? 'hidden' : o.zone) : null, casts: c.casts, tax: 2 * c.casts, damage: g.players.map(q => (q.commanderDamage[c.key] || 0)) };
  })));
})(ENGINE);
