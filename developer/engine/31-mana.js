// Mana: pools (106), mana abilities (605) and paying a mana cost (601.2g-h, 118).
(function (E) {
  'use strict';
  const KEYS = ['W', 'U', 'B', 'R', 'G', 'C'];

  // Mana that can be spent only on some things, or that does something when it's spent (106.6), is kept apart in `special`: { s, spec: { only, rider }, src }.
  E.addMana = (g, p, symbols, src, spec) => {
    if (g.manaHold) { g.manaHold.push(...symbols); if (spec) g.manaHoldSpec = spec; return; }
    for (const s of symbols) if (spec) g.players[p].special.push({ id: ++g.seq, s, spec: E.clone(spec), src }); else g.players[p].pool[s]++;
    E.logEvent(g, { type: 'mana', player: p, mana: symbols.slice(), src });
  };
  // Can this mana be spent on that? purpose: { spell: its id } while a spell is being cast.
  E.manaFits = (g, p, m, purpose) => {
    const only = m.spec && m.spec.only; if (!only) return true;
    const o = purpose && purpose.spell != null ? g.obj[purpose.spell] : null;
    return !!o && E.inGroup(g, Object.assign({}, E.chars(g, o.id), { id: o.id, controller: p }), only, { src: m.src, controller: p });
  };
  // What happens when mana with an extra effect is spent on a spell (106.6): "that spell can't be countered", "it gains haste until end of turn".
  function manaSpentOn(g, p, m, purpose) {
    const r = m.spec && m.spec.rider, o = r && purpose && purpose.spell != null ? g.obj[purpose.spell] : null; if (!o) return;
    if (r.group && !E.inGroup(g, Object.assign({}, E.chars(g, o.id), { id: o.id, controller: p }), r.group, { src: m.src, controller: p })) return;
    if (r.cantBeCountered) o.cantBeCountered = true;
    if (r.gains) g.effects.push({ layer: '6', ids: [o.id], op: { addAbilities: E.clone(r.gains) }, duration: 'eot', ts: ++g.ts, src: m.src, controller: p });
  }
  E.emptyPools = g => { for (const p of g.players) { for (const k of KEYS) p.pool[k] = 0; p.special = []; } };   // 106.4
  E.poolTotal = pool => KEYS.reduce((a, k) => a + pool[k], 0);

  // Does `spend` (amounts of each kind of mana) pay exactly these symbols? Colored symbols need their color, {C} colorless mana,
  // a hybrid symbol either of its halves, generic symbols any mana (107.4, 118.3).
  E.costSatisfied = (symbols, spend) => {
    const left = Object.assign({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, spend);
    let generic = 0; const hybrid = [];
    for (const s of symbols || []) {
      if (/^\d+$/.test(s)) generic += +s;
      else if (s === 'X') continue;
      else if (KEYS.includes(s)) { if (left[s] <= 0) return false; left[s]--; }
      else if (s.includes('/')) hybrid.push(s.split('/'));
      else return false;   // a symbol not built yet (snow, Phyrexian): never paid by guessing
    }
    const tryHybrid = (i, l) => {
      if (i === hybrid.length) return E.poolTotal(l) === generic;
      for (const h of hybrid[i]) {
        if (/^\d+$/.test(h)) { const t = +h; /* {2/W}: two generic */ const l2 = Object.assign({}, l); let need = t, ok = true; for (const k of KEYS) { const u = Math.min(need, l2[k]); l2[k] -= u; need -= u; } if (need) ok = false; if (ok && tryHybrid(i + 1, l2)) return true; continue; }
        if (l[h] > 0) { const l2 = Object.assign({}, l); l2[h]--; if (tryHybrid(i + 1, l2)) return true; }
      }
      return false;
    };
    return tryHybrid(0, left);
  };

  // The total cost with X as a number (107.3a): {X} becomes that much generic mana.
  E.withX = (symbols, x) => [].concat(...(symbols || []).map(s => (s === 'X' ? (x ? [String(x)] : []) : [s])));

  // A cost reduction takes away generic mana only (118.7c); n more than there is leaves none.
  E.lessGeneric = (symbols, n) => { let left = n; const out = []; for (const s of symbols || []) { if (/^\d+$/.test(s) && left > 0) { const k = Math.min(left, +s); left -= k; if (+s - k) out.push(String(+s - k)); } else out.push(s); } return out; };
  // How much a "costs {N} less" ability takes off: { n, times: per how many, ifTargets: only with such a target }.
  E.costReduction = (g, ctx, less) => {
    if (less.ifTargets && !Object.values(ctx.targets || {}).some(rs => rs.some(r => { const o = r.obj != null ? g.obj[r.obj] : null; return o && E.inGroup(g, Object.assign({}, E.chars(g, o.id), { id: o.id, controller: o.controller, zone: o.zone }), less.ifTargets, ctx); }))) return 0;
    return less.n * (less.times ? E.quantity(g, ctx, less.times) : 1);
  };

  // Mana abilities a player could activate now: activated abilities that add mana, have no target and aren't loyalty abilities (605.1a).
  E.manaAbilities = (g, p) => {
    const out = [], all = E.allChars(g);
    for (const o of E.permanents(g)) {
      if (o.controller !== p) continue;
      const c = all[o.id];
      c.abilities.forEach(a => { if (a.kind === 'activated' && a.mana && E.activationAllowed(g, o, a) && E.canPayNonMana(g, o, c, a.cost)) out.push({ id: o.id, idx: a.idx, ability: a }); });
    }
    return out;
  };

  // A mana ability is activated and resolves at once, without the stack (605.3).
  // choice: the mana's color when the ability lets its controller choose ("Add {U} or {B}"), given with the payment instead of asked later.
  E.activateManaAbility = function* (g, p, id, idx, choice) {
    const o = g.obj[id], c = E.chars(g, id), a = c.abilities.find(x => x.idx === idx);
    if (!o || o.controller !== p || !a || !a.mana) throw E.fail('not a mana ability you can activate');
    if (!E.activationAllowed(g, o, a)) throw E.fail('it can\'t be activated now (602.5b)');
    if (!E.canPayNonMana(g, o, c, a.cost)) throw E.fail('its cost can\'t be paid');
    const srcLki = E.lookup(g, id);
    if (a.cost.mana && !(yield* E.payMana(g, p, a.cost.mana, { keep: a.cost.tap ? id : null }))) throw E.fail('the cost wasn\'t paid');   // a mana cost in a mana ability's cost (605.3b, 602.2b)
    if (g.obj[id] !== o || !E.canPayNonMana(g, o, c, a.cost)) throw E.fail('its cost can\'t be paid');   // what was tapped or sacrificed for the mana can't pay again
    yield* E.payNonMana(g, p, o, a.cost);
    // "If a land is tapped for two or more mana, it produces {C} instead of any other type and amount." (106.12: tapped for mana = {T} is in the cost)
    const damp = !!a.cost.tap && c.types.includes('land') && E.staticsWith(g, 'dampLands').length > 0; if (damp) g.manaHold = [];
    yield* E.doEffect(g, { src: id, controller: p, srcLki, targets: {}, bound: {}, manaChoice: choice }, a.effect);
    if (damp) { const made = g.manaHold, spec = g.manaHoldSpec; delete g.manaHold; delete g.manaHoldSpec; if (made.length) E.addMana(g, p, made.length >= 2 ? ['C'] : made, id, spec); }
  };

  // {T} and other costs that aren't mana. A creature's {T} ability needs it to have been under its controller's control since their turn began (302.6).
  // Sacrificing the source as a cost needs it on the battlefield (701.21a). A negative loyalty cost needs that many loyalty counters (606.6).
  E.canPayNonMana = (g, o, c, cost) => {
    if (cost.tap && (o.tapped || (c.types.includes('creature') && !E.hasKeyword(c, 'haste') && !(o.controlSince < g.players[o.controller].lastTurnStart)))) return false;
    if (cost.discardSelf && o.zone !== 'hand') return false;
    if (cost.exileSelf && o.zone !== 'graveyard') return false;
    if (cost.sacrificeSelf && (o.zone !== 'battlefield' || o.phasedOut)) return false;
    if (cost.loyalty != null && cost.loyalty < 0 && (o.counters.loyalty || 0) < -cost.loyalty) return false;
    if (cost.life != null && !E.canPayLife(g, o.controller, cost.life)) return false;
    if (cost.sacrifice && !E.sacrificeChoices(g, o, cost.sacrifice).length) return false;
    if (cost.tapOther && !tapChoices(g, o, cost).length) return false;
    if (cost.discard && g.players[o.controller].zones.hand.length < cost.discard) return false;
    if (cost.exileGraveyard && g.players[o.controller].zones.graveyard.length < cost.exileGraveyard) return false;
    return true;
  };
  // 119.4: a player can pay life only if their life total is at least that much; paying it is losing it. 119.8: not while their life total can't change.
  E.canPayLife = (g, p, n) => n <= 0 || (g.players[p].life >= n && !E.lifeCantChange(g, p));
  E.payLife = (g, p, n) => { if (!E.canPayLife(g, p, n)) throw E.fail('you can\'t pay ' + n + ' life'); E.loseLife(g, p, n); E.logEvent(g, { type: 'payLife', player: p, n }); };
  // "Tap an untapped creature you control": this isn't {T}, so a creature that just came under your control can be tapped (302.6). Not the source when {T} taps it too.
  const tapChoices = (g, o, cost) => E.sacrificeChoices(g, o, cost.tapOther).filter(id => !g.obj[id].tapped && !(cost.tap && id === o.id));
  // "Sacrifice a creature", "Sacrifice another creature or artifact": permanents its controller controls in the group ("another": not the source).
  E.sacrificeChoices = (g, o, grp) => { const all = E.allChars(g); return E.permanents(g).filter(x => x.controller === o.controller && E.inGroup(g, Object.assign({}, all[x.id], { id: x.id, controller: x.controller }), grp, { src: o.id, controller: o.controller }, all)).map(x => x.id); };
  // 602.5b: "Activate only if ..." is checked as the ability is activated. An ability works only in its zone (113.6): the battlefield, or the hand for cycling and channel.
  // A "can't be activated" effect names permanents, or sources with a chosen name wherever they are, sometimes leaving mana abilities alone.
  E.activationAllowed = (g, o, a) => o.zone === (a.zone || 'battlefield') && (!a.sorcery || E.sorceryTime(g, o.controller))
    && !E.staticsWith(g, 'cantActivate').some(x => (x.v.anyZone || o.zone === 'battlefield') && !(x.v.exceptMana && a.mana) && E.inGroup(g, Object.assign({}, E.chars(g, o.id), { id: o.id, controller: o.controller }), x.v.group, x)) && activationCond(g, o, a);
  const activationCond = (g, o, a) => !a.onlyIf || E.condition(g, { src: o.id, controller: o.controller, bound: {} }, a.onlyIf);
  E.payNonMana = function* (g, p, o, cost) {
    if (cost.tapOther) { const pool = tapChoices(g, o, cost), pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'tap to pay the cost' }, pool, 1, 1); g.obj[pick[0]].tapped = true; E.logEvent(g, { type: 'tap', id: pick[0], cost: true }); }
    if (cost.discard) yield* E.discardCost(g, p, cost.discard);
    if (cost.exileGraveyard) { const n = cost.exileGraveyard, pool = g.players[p].zones.graveyard.slice(), pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: n, max: n, why: 'exile to pay the cost' }, pool, n, n); yield* E.moveTogether(g, pick, 'exile', { cause: 'cost' }); }
    if (cost.tap) { o.tapped = true; E.logEvent(g, { type: 'tap', id: o.id, cost: true }); }
    if (cost.exert) (o.exerted = o.exerted || []).push(p);   // 701.43a: it won't untap during that player's next untap step
    if (cost.life != null) E.payLife(g, p, cost.life);
    // 606.4: put on or remove loyalty counters. They are a cost, not an effect, so effects that change what an effect puts don't apply (Doubling Season's ruling).
    if (cost.loyalty != null && cost.loyalty > 0) yield* E.putCounters(g, o.id, 'loyalty', cost.loyalty, p, false, { notEffect: true });
    if (cost.loyalty != null && cost.loyalty < 0) E.removeCounters(g, o.id, 'loyalty', -cost.loyalty);
    if (cost.discardSelf) { const card = o.card, nid = yield* E.move(g, o.id, 'graveyard', { cause: 'cost' }); E.logEvent(g, { type: 'discard', player: p, newId: nid, card }); }
    if (cost.exileSelf) yield* E.move(g, o.id, 'exile', { cause: 'cost' });
    if (cost.sacrificeSelf) yield* E.sacrifice(g, p, o.id, { cost: true });
    if (cost.sacrifice) { const pool = E.sacrificeChoices(g, o, cost.sacrifice); const pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'sacrifice to pay the cost' }, pool, 1, 1); yield* E.sacrifice(g, p, pick[0], { cost: true }); }
  };

  // Discarding as a cost (701.9): the player picks cards from their hand.
  E.discardCost = function* (g, p, n) {
    const pool = g.players[p].zones.hand.slice(), pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: n, max: n, why: 'discard to pay the cost' }, pool, n, n);
    for (const id of pick) { const card = g.obj[id].card, nid = yield* E.move(g, id, 'graveyard', { cause: 'cost' }); E.logEvent(g, { type: 'discard', player: p, newId: nid, card }); }
  };

  // Pays mana symbols from a player's pool with the amounts the player chose to spend.
  // Special mana that fits is spent first; the player can name exactly which of it to spend instead (pick: its ids).
  E.spendMana = (g, p, symbols, spend, purpose, pick) => {
    const pl = g.players[p], pool = pl.pool, fits = pl.special.filter(m => (!pick || pick.includes(m.id)) && E.manaFits(g, p, m, purpose)), used = [];
    if (pick && fits.length !== new Set(pick).size) return false;
    for (const k of KEYS) { const mine = fits.filter(m => m.s === k).slice(0, spend[k] || 0); if (pick && mine.length !== fits.filter(m => m.s === k).length) return false; used.push(...mine); if ((spend[k] || 0) - mine.length > pool[k]) return false; }
    if (!E.costSatisfied(symbols, spend)) return false;
    for (const k of KEYS) pool[k] -= (spend[k] || 0) - used.filter(m => m.s === k).length;
    pl.special = pl.special.filter(m => !used.includes(m));
    for (const m of used) manaSpentOn(g, p, m, purpose);
    return true;
  };

  // A simple payment plan, used by test players and the computer opponent: which mana abilities to activate and what to spend.
  // It only uses abilities that add one fixed mana symbol.
  // keep: a permanent whose own {T} is part of the cost being paid, so it isn't tapped for this mana.
  E.planPayment = (g, p, symbols, purpose, keep) => E.steady(g, () => planPayment(g, p, symbols, purpose, keep));
  const planPayment = (g, p, symbols, purpose, keep) => {
    // Sources that cost only {T} and add one mana: a fixed one, one of two ("{U} or {B}") or any color. Those with fewer choices are used first.
    const makes = m => { const e = m.ability.effect[0]; return e.mana ? [e.mana[0]] : e.oneOf ? e.oneOf.slice() : e.anyColor === 1 ? E.anyColors(g, p, e) : []; };
    const pool = Object.assign({}, g.players[p].pool), sources = E.manaAbilities(g, p).filter(m => m.id !== keep && m.ability.effect.length === 1 && m.ability.effect[0].t === 'addMana' && E.manaFits(g, p, { spec: m.ability.effect[0].spec, src: m.id }, purpose) && !m.ability.cost.exert && m.ability.cost.tap && !m.ability.cost.mana && m.ability.cost.life == null && !m.ability.cost.sacrificeSelf && !m.ability.cost.sacrifice && !m.ability.cost.tapOther && !m.ability.cost.discard && !m.ability.cost.exileGraveyard && makes(m).length)
      .sort((a, b) => makes(a).length - makes(b).length);
    for (const m of g.players[p].special) if (E.manaFits(g, p, m, purpose)) pool[m.s]++;
    const used = new Set(), activate = [], spend = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
    const take = want => {
      if (pool[want] > 0) { pool[want]--; spend[want]++; return true; }
      const s = sources.find(m => !used.has(m.id) && makes(m).includes(want));
      if (!s) return false; used.add(s.id); activate.push(Object.assign({ id: s.id, idx: s.idx }, makes(s).length > 1 ? { color: want } : {})); spend[want]++; return true;
    };
    let generic = 0;
    for (const sym of symbols || []) { if (/^\d+$/.test(sym)) generic += +sym; else if (KEYS.includes(sym)) { if (!take(sym)) return null; } else if (sym.includes('/')) { if (!sym.split('/').some(h => KEYS.includes(h) && take(h))) return null; } else if (sym !== 'X') return null; }
    for (let i = 0; i < generic; i++) {
      const k = KEYS.find(k2 => pool[k2] > 0);
      if (k) { pool[k]--; spend[k]++; continue; }
      const s = sources.find(m => !used.has(m.id)); if (!s) return null;
      const k2 = makes(s)[0]; used.add(s.id); activate.push(Object.assign({ id: s.id, idx: s.idx }, makes(s).length > 1 ? { color: k2 } : {})); spend[k2]++;
    }
    return { activate, spend };
  };

  // "any color", or "any color in your commander's color identity": none without a commander, or when it is colorless (903.4f)
  E.anyColors = (g, p, e) => (e.identity ? (g.players[p].identity || []).slice() : E.COLORS.slice());

  E.hasKeyword = (c, k) => c.abilities.some(a => a.kind === 'keyword' && a.name === k);
})(ENGINE);
