// Casting (design: the sixth part): how each card may be cast or played, and the steps of casting a spell (601.2)
// and activating an ability (602.2). A choice that turns out illegal undoes the whole cast (601.2, 734).
(function (E) {
  'use strict';

  const isMain = g => g.turn.step === 'main';
  // Sorcery timing (307.1): your main phase, with the stack empty.
  E.sorceryTime = (g, p) => g.turn.active === p && isMain(g) && !g.zones.stack.length;

  const keyword = (abs, name) => (abs || []).find(a => a.kind === 'keyword' && a.name === name);

  // The faces a card may be cast with from where it is (601.3). Split cards: either half (709.3). Adventurers: the creature, or the Adventure
  // unless the permission says it can't be (716.3, 716.3d). A double-faced card is cast with its front face up (712.8).
  function castableFaces(def, perm) {
    if (def.layout === 'split' || def.layout === 'modal_dfc') return def.faces.map((_, i) => i);   // a modal double-faced card: either face (712.8b)
    if (def.layout === 'adventure') return perm && perm.noAdventure ? [0] : [0, 1];
    return [0];
  }

  // Can the non-mana part of an alternative cost be paid at all? (Evoke's "Exile a white card from your hand": a card other than this one.)
  function otherCostPayable(g, p, cost, selfId) {
    if (!cost) return false;
    if (cost.evidence) return g.players[p].zones.graveyard.filter(id => id !== selfId).reduce((a, id) => a + E.chars(g, id).manaValue, 0) >= cost.evidence;   // "Bestow—{R}, Collect evidence 6."
    if (cost.life && !E.canPayLife(g, p, cost.life)) return false;
    if (cost.sacrifice && E.sacrificeChoices(g, { id: selfId, controller: p }, cost.sacrifice).length < (cost.sacrificeN || 1)) return false;
    if (cost.returnGroup && groupYouControl(g, p, cost.returnGroup).length < cost.returnN) return false;
    if (cost.returnTapped) return tappedCreatures(g, p).length > 0;
    if (cost.escape) { const gy = g.players[p].zones.graveyard.filter(id => id !== selfId); return cost.escape.types ? typesAmong(g, gy) >= cost.escape.types : gy.length >= cost.escape.n; }
    if (!cost.exileFromHand) return true;
    return g.players[p].zones.hand.filter(id => id !== selfId && E.inGroup(g, E.chars(g, id), cost.exileFromHand.group, { controller: p })).length >= cost.exileFromHand.n;
  }

  const groupYouControl = (g, p, grp) => { const all = E.allChars(g); return E.permanents(g).filter(o => o.controller === p && E.inGroup(g, Object.assign({}, all[o.id], { id: o.id, controller: p }), grp, { controller: p }, all)).map(o => o.id); };
  const tappedCreatures = (g, p) => E.permanents(g).filter(o => o.controller === p && o.tapped && E.chars(g, o.id).types.includes('creature')).map(o => o.id);
  const typesAmong = (g, ids) => new Set([].concat(...ids.map(id => E.chars(g, id).types))).size;
  // An optional additional cost (601.2b): bargain (702.166), blight N, collect evidence N (701.59). Can it be paid?
  const evidenceOf = (g, p) => g.players[p].zones.graveyard.reduce((a, id) => a + E.chars(g, id).manaValue, 0);
  // 701.59a: exile cards with total mana value N or greater from your graveyard
  function* payEvidence(g, p, n) {
    const pool = g.players[p].zones.graveyard.slice(), pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: pool.length, total: { atLeast: n }, why: 'collect evidence ' + n }, pool, 1, pool.length);
    if (pick.reduce((a, id) => a + E.chars(g, id).manaValue, 0) < n) throw E.fail('exile cards with total mana value ' + n + ' or more');
    yield* E.moveTogether(g, pick, 'exile', { cause: 'cost' });
  }
  const optionalPayable = (g, p, sid, c) => (c.sacrifice ? E.sacrificeChoices(g, { id: sid, controller: p }, c.sacrifice).length > 0 : c.blight ? E.sacrificeChoices(g, { id: sid, controller: p }, { types: ['creature'] }).length > 0 : c.evidence ? evidenceOf(g, p) >= c.evidence : false);
  const staticWith = (f, k) => f.abilities.find(a => a.kind === 'static' && a[k]);
  // One part of an additional cost (118.8), e.g. "discard a card" or "pay 3 life". The spell itself is on the stack by then, so it can't be discarded.
  const addPayable = (g, p, c, selfId) => !(c.discard && E.discardChoices(g, p, c, selfId).length < c.discard) && !(typeof c.life === 'number' && !E.canPayLife(g, p, c.life))
    && !(c.sacrifice && E.sacrificeChoices(g, { id: selfId, controller: p }, c.sacrifice).length < (c.sacrificeN || 1));   // mana that is part of it is paid with the rest

  // Every way a player may cast or play a card now: { act:'cast', id, face, alt } where alt is null (its mana cost) or an alternative cost (118.9):
  // 'dash' (702.109), 'evoke' (702.74) or 'flashback' (702.34). Only one alternative cost per spell (118.9a).
  E.castOptions = (g, p) => {
    const out = [], pl = g.players[p];
    const seen = [];
    for (const id of pl.zones.hand) seen.push({ id, from: 'hand', perm: null });
    for (const id of pl.zones.graveyard) seen.push({ id, from: 'graveyard', perm: null });
    for (const perm of g.permissions) if (perm.player === p) for (const id of perm.ids) if (g.obj[id]) { const x = seen.find(y => y.id === id); if (!x) seen.push({ id, from: g.obj[id].zone, perm }); else if (!x.perm) x.perm = perm; }
    if (g.variant === 'commander') for (const id of g.zones.command) if (g.obj[id].owner === p && g.obj[id].commander != null) seen.push({ id, from: 'command', perm: null });   // 903.8
    // the copy of a prepared permanent's prepare spell: only the permanent's controller can cast it (723.3c)
    for (const id of g.zones.exile) if (E.prepareCopyStays(g, g.obj[id]) && g.obj[g.obj[id].prepareFor].controller === p) seen.push({ id, from: 'exile', perm: { cast: true } });
    const noCast = E.cantCast(g, p), slow = E.sorcerySpeedOnly(g, p), caged = E.staticsWith(g, 'noCastFromGraveyard').length > 0;
    const yardLands = E.staticsWith(g, 'landsFromGraveyard').some(x => x.controller === p);   // "You may play lands from your graveyard."
    for (const { id, from, perm } of seen) {
      const o = g.obj[id]; if (!o || (o.token && o.prepareFor == null)) continue;
      if (perm && perm.afterTurn != null && g.turn.n <= perm.afterTurn) continue;   // warp: "after the current turn has ended"
      const def = E.def(g, o);
      if (!def.playable) continue;   // a card the translator can't fully read is never played (design: "No guessing")
      for (const fi of castableFaces(def, perm)) {
        const f = def.faces[fi];
        if (f.types.includes('land')) {   // 305.2: one land a turn, at sorcery speed, from hand (or with permission to play it, 305.1)
          if ((from === 'hand' || (perm && perm.play) || (from === 'graveyard' && yardLands)) && E.sorceryTime(g, p) && pl.landsThisTurn < E.landsAllowed(g, p)) out.push(Object.assign({ act: 'land', id }, fi ? { face: fi } : {}));
          continue;
        }
        if (noCast || (caged && (from === 'graveyard' || from === 'library'))) continue;
        const quick = !slow && (f.types.includes('instant') || !!keyword(f.abilities, 'flash') || (f.types.includes('sorcery') && E.sorceryFlash(g, p)) || (!E.sorceryTime(g, p) && E.flashFor(g, p, id, f)));
        if (!quick && !E.sorceryTime(g, p)) continue;
        const add = staticWith(f, 'additionalCost'); if (add && !add.additionalCost.oneOf.some(c => addPayable(g, p, c, id))) continue;
        const ways = [];
        if (from === 'hand' || from === 'command' || perm) {
          if (f.cost) ways.push(null);   // a card with no mana cost can't be cast by paying it (118.6, 202.1b)
          const dash = keyword(f.abilities, 'dash'), evoke = keyword(f.abilities, 'evoke');
          if (dash) ways.push('dash');
          const bs = keyword(f.abilities, 'bestow'); if (bs && otherCostPayable(g, p, bs.cost, id)) ways.push('bestow');   // 702.103a
          if (keyword(f.abilities, 'overload')) ways.push('overload');   // 702.96a
          for (const k of ['warp', 'web-slinging']) if (from === 'hand' || (from === 'command' && k === 'web-slinging')) { const w = keyword(f.abilities, k); if (w && otherCostPayable(g, p, w.cost, id)) ways.push(k); }   // warp is only from the hand
          if (from === 'hand' && fi === 0 && def.layout === 'split' && def.faces.every(x => keyword(x.abilities, 'fuse'))) ways.push('fuse');   // 702.102: both halves, from your hand
          if (evoke && otherCostPayable(g, p, evoke.cost, id)) ways.push('evoke');
          const ac = staticWith(f, 'altCost'); if (ac && (!ac.altCost.cond || E.condition(g, { src: id, controller: p, bound: {} }, ac.altCost.cond)) && otherCostPayable(g, p, ac.altCost.cost, id)) ways.push('altCost');   // 118.9
        }
        if (from === 'graveyard') {   // flashback: from the graveyard, if the spell is an instant or sorcery (702.34a); its own or a granted one
          const fb = keyword(E.chars(g, id).abilities, 'flashback') || keyword(f.abilities, 'flashback');
          if (fb && (f.types.includes('instant') || f.types.includes('sorcery')) && flashbackCost(fb, f)) ways.push('flashback');
          const bs = keyword(f.abilities, 'bestow'); if (bs && staticWith(f, 'bestowFromGraveyard') && !ways.includes('bestow') && otherCostPayable(g, p, bs.cost, id)) ways.push('bestow');
          const esc = keyword(f.abilities, 'escape'); if (esc && otherCostPayable(g, p, esc.cost, id)) ways.push('escape');   // 702.139
        }
        for (const alt of ways) out.push({ act: 'cast', id, face: fi, name: f.name, alt });
      }
    }
    return out;
  };

  // A flashback cost: printed, or "equal to its mana cost" (the half being cast, for a split card). No mana cost = no flashback cost.
  function flashbackCost(fb, f) { return fb.cost === 'manaCost' ? (f.cost ? { mana: f.cost.slice() } : null) : fb.cost; }

  // What a player may do with priority now (117.1): play a land, cast spells, activate abilities, or pass.
  E.actions = (g, p) => E.steady(g, () => actions(g, p));
  const actions = (g, p) => {
    const out = [{ act: 'pass' }];
    if (g.turn.priority !== p) return out;
    out.push(...E.castOptions(g, p));
    const all = E.allChars(g);
    for (const o of E.permanents(g)) if (o.controller === p) for (const a of all[o.id].abilities)
      if (a.kind === 'activated' && E.activationAllowed(g, o, a) && E.canPayNonMana(g, o, all[o.id], a.cost) && (!a.sorcery || E.sorceryTime(g, p)) && loyaltyOk(g, p, o, a)) out.push({ act: a.mana ? 'mana' : 'activate', id: o.id, idx: a.idx });   // 605.3a
    // Abilities that work from the hand (cycling, channel) or the graveyard (113.6)
    for (const z of ['hand', 'graveyard']) for (const id of g.players[p].zones[z]) { const o = g.obj[id]; if (o.token || !E.def(g, o).playable) continue; const c = E.chars(g, id); for (const a of c.abilities) if (a.kind === 'activated' && a.zone === z && E.activationAllowed(g, o, a) && E.canPayNonMana(g, o, c, a.cost) && (!a.sorcery || E.sorceryTime(g, p))) out.push({ act: 'activate', id, idx: a.idx }); }
    return out;
  };

  // 606.3: a loyalty ability at sorcery speed, and only if no loyalty ability of that permanent was activated this turn.
  function loyaltyOk(g, p, o, a) { return a.cost.loyalty == null || (E.sorceryTime(g, p) && o.loyaltyTurn !== g.turn.n); }

  // Puts the state back as it was (when a cast or activation turns out to be illegal).
  E.restore = (g, snap) => { for (const k of Object.keys(g)) delete g[k]; Object.assign(g, E.fork(snap)); };

  E.playLand = function* (g, p, id, face = 0) {
    const pl = g.players[p];
    if (!E.castOptions(g, p).some(a => a.act === 'land' && a.id === id && (a.face || 0) === face)) throw E.fail('you can\'t play that land now');
    pl.landsThisTurn++;
    const nid = yield* E.move(g, id, 'battlefield', { cause: 'play', controller: p, face });   // a special action, no stack (116.2a)
    E.logEvent(g, { type: 'playLand', player: p, id: nid });
    return nid;
  };

  // The ability that makes a spell do something as it resolves: an instant's or sorcery's text, or an Aura's target (303.4a, 702.5a).
  E.spellAbility = (g, o) => {
    if (o.castFace === 'both') return E.mergeSpell(...E.def(g, o).faces.map(f => E.clone(f.abilities.find(a => a.kind === 'spell'))));   // a fused spell: the left half's instructions, then the right half's (702.102d)
    const c = E.chars(g, o.id), over = o.cast && o.cast.alt === 'overload' ? keyword(c.abilities, 'overload') : null, sp = over ? over.ability : c.abilities.find(a => a.kind === 'spell');   // overload: its text with "each" for "target" (702.96a-b)
    if (sp) return sp;
    const enchant = c.subtypes.includes('Aura') && keyword(c.abilities, 'enchant');
    if (enchant) return { kind: 'spell', effect: [], targets: [{ id: 'aura', filter: enchant.filter, min: 1, max: 1, aura: true }] };
    return { kind: 'spell', effect: [], targets: [] };
  };

  // 601.2a-i. Returns { ok, why } (when not ok the game is as it was).
  // opts.duringResolution: an effect lets the player cast it as it resolves (608.2g), so its timing and priority don't matter; 'free' casts it without paying its mana cost (118.9).
  E.cast = function* (g, p, id, face = 0, alt = null, opts = {}) {
    const snap = E.fork(g);
    try {
      const o0 = g.obj[id]; if (!o0) throw E.fail('no such card');
      const def = E.def(g, o0), f = def.faces[face], from = o0.zone;
      if (opts.duringResolution) { if (!def.playable || !f || f.types.includes('land') || E.cantCast(g, p) || E.sorcerySpeedOnly(g, p) || (['graveyard', 'library'].includes(from) && E.staticsWith(g, 'noCastFromGraveyard').length)) throw E.fail('you can\'t cast that'); }
      else if (!E.actions(g, p).some(a => a.act === 'cast' && a.id === id && a.face === face && (a.alt || null) === (alt || null))) throw E.fail('you can\'t cast ' + (f ? f.name : 'that') + (alt ? ' for its ' + alt + ' cost' : '') + ' now');
      const fb = alt === 'flashback' ? (keyword(E.chars(g, id).abilities, 'flashback') || keyword(f.abilities, 'flashback')) : null;
      // 601.2a: the card moves to the stack, with the face being cast up
      const sid = E.moveRaw(g, id, 'stack', { controller: p, cause: 'cast', cast: { alt, from, adventure: def.layout === 'adventure' && face === 1 } });
      const o = g.obj[sid]; o.castFace = alt === 'fuse' ? 'both' : face; o.controller = p; o.madeSeq = g.seq; if (alt === 'bestow') o.bestowed = true;   // it becomes an Aura as it's put on the stack (702.103b)
      // 601.2b: the cost to pay — the mana cost or one alternative cost (118.9)
      const cost = alt === 'free' ? { mana: [] } : alt === 'altCost' ? staticWith(f, 'altCost').altCost.cost : alt === 'fuse' ? { mana: [].concat(...def.faces.map(x => x.cost)) } : ['dash', 'bestow', 'evoke', 'warp', 'web-slinging', 'escape', 'overload'].includes(alt) ? keyword(f.abilities, alt).cost : alt === 'flashback' ? flashbackCost(fb, f) : { mana: f.cost };
      if (!cost) throw E.fail('it has no cost that can be paid');
      // 601.2b: kicker is an additional cost the player chooses to pay or not (702.33)
      const kick = keyword(f.abilities, 'kicker'), multi = keyword(f.abilities, 'multikicker'); let extra = []; const tax = from === 'command' ? E.commanderTax(snap, id) : 0;
      if (kick && (yield { who: p, type: 'yesNo', why: 'pay the kicker cost ' + kick.cost.mana.map(x => '{' + x + '}').join(''), kicker: true, more: kick.cost.mana.slice() })) { o.cast.kicked = true; extra = kick.cost.mana.slice(); }
      if (multi) { const n = yield { who: p, type: 'chooseNumber', min: 0, max: null, why: 'how many times to pay the multikicker cost' }; if (!(Number.isInteger(n) && n >= 0)) throw E.fail('choose a whole number'); if (n) { o.cast.kicked = n; for (let i = 0; i < n; i++) extra.push(...multi.cost.mana); } }   // 702.33c
      if (tax) extra.push(String(tax));   // 903.8: an additional cost, whichever way it's cast
      const rep = keyword(f.abilities, 'replicate');   // 702.56a: any number of times
      if (rep) { const n = yield { who: p, type: 'chooseNumber', min: 0, max: null, why: 'how many times to pay the replicate cost' }; if (!(Number.isInteger(n) && n >= 0)) throw E.fail('choose a whole number'); if (n) { o.cast.replicated = n; for (let i = 0; i < n; i++) extra.push(...rep.cost.mana); } }
      const opt = staticWith(f, 'optionalCost'), oc = opt && opt.optionalCost;
      if (oc && optionalPayable(g, p, sid, oc) && (yield { who: p, type: 'yesNo', why: oc.sacrifice ? 'bargain: sacrifice an artifact, enchantment or token' : oc.blight ? 'blight ' + oc.blight : 'collect evidence ' + oc.evidence, optionalCost: true })) o.cast.extraPaid = true;
      // An additional cost with a choice (601.2b, 118.8): the player says which way it will be paid
      const add = staticWith(f, 'additionalCost'); let addPick = null;
      if (add) {
        const all = add.additionalCost.oneOf, can = all.map((c, i) => i).filter(i => addPayable(g, p, all[i], sid)); if (!can.length) throw E.fail('its additional cost can\'t be paid');
        const i = can.length === 1 ? can[0] : yield { who: p, type: 'chooseCost', options: all, payable: can, why: 'the additional cost' };
        if (!can.includes(i)) throw E.fail('that cost can\'t be paid'); addPick = all[i];
        if (addPick.life && addPick.life.x) { const x = yield { who: p, type: 'chooseX', max: g.players[p].life, why: 'choose X: the life you pay' }; if (!(Number.isInteger(x) && x >= 0) || !E.canPayLife(g, p, x)) throw E.fail('choose how much life to pay, up to what you have'); o.x = x; }   // "pay X life"
        if (addPick.mana) extra.push(...addPick.mana);
      }
      if (cost.mana && cost.mana.includes('X')) {
        const x = yield { who: p, type: 'chooseX', why: 'choose X' };
        if (!(Number.isInteger(x) && x >= 0)) throw E.fail('X must be a whole number');
        o.x = x;
      }
      const spell = E.spellAbility(g, o);
      if (!(yield* E.chooseModesAndTargets(g, o, spell, p, { src: sid }))) throw E.fail('it has no legal targets');   // 601.2c
      const modal = (spell.effect || []).find(s => s.t === 'modal'); if (modal && modal.costs) for (const m of o.modes) extra.push(...modal.costs[m]);   // spree (702.172), tiered (702.183)
      let total = E.withX((cost.mana || []).concat(extra), o.x);   // 601.2f
      for (const x of E.staticsWith(g, 'spellsCostMore')) if ((!x.v.opponents || x.controller !== p) && E.inGroup(g, Object.assign({}, E.chars(g, sid), { id: sid, controller: p }), x.v.group, x)) { const n = x.v.n * (x.v.perOtherSpell ? E.events(g, 'cast', e => e.player === p).length : 1); if (n) total = total.concat(String(n)); }   // increases first, then reductions
      for (const x of E.staticsWith(g, 'firstSpellCostsLess')) {   // "The first ... spell you cast during each of your turns costs {1} less to cast."
        const fits = (id, c) => E.inGroup(g, Object.assign({}, c, { id, controller: p }), x.v.group, x);
        if (x.controller === p && g.turn.active === p && fits(sid, E.chars(g, sid)) && !E.events(g, 'cast', e => e.player === p && (l => l && fits(e.id, l.chars))(E.lookup(g, e.id))).length) total = E.lessGeneric(total, x.v.n);
      }
      for (const x of E.staticsWith(g, 'spellsCostLess')) if ((x.v.any || x.controller === p) && E.inGroup(g, Object.assign({}, E.chars(g, sid), { id: sid, controller: p }), x.v.group, x)) total = E.lessGeneric(total, x.v.n);   // "Artifact spells you cast cost {1} less to cast."
      for (const a of f.abilities) if (a.kind === 'static' && a.costLess) total = E.lessGeneric(total, E.costReduction(g, { src: sid, controller: p, targets: o.targets, bound: {} }, a.costLess));
      for (const x of E.staticsWith(g, 'spellsCostAtLeast')) if (!g.obj[x.src].tapped) { const n = total.reduce((a, s) => a + (/^\d+$/.test(s) ? +s : 1), 0); if (n < x.v) total = total.concat(String(x.v - n)); }   // after every other change (Trinisphere)
      // 601.2g-h: mana abilities, then the payment. Delve (702.66) lets cards from the graveyard pay generic mana.
      const delve = keyword(f.abilities, 'delve');
      let convoke = [];
      if (keyword(E.chars(g, sid).abilities, 'convoke') && total.length) {   // 702.51a: which untapped creatures help; each pays for {1} or one mana of its color
        const can = E.permanents(g).filter(x => x.controller === p && !x.tapped && E.chars(g, x.id).types.includes('creature')).map(x => x.id), max = Math.min(can.length, total.reduce((a, s) => a + (/^\d+$/.test(s) ? +s : 1), 0));
        if (max) convoke = E.checkPick(yield { who: p, type: 'chooseCards', from: can, min: 0, max, why: 'tap for convoke', convoke: { cost: total.slice(), spell: sid } }, can, 0, max);
      }
      const paid = yield* E.payMana(g, p, total, { convoke, delve: !!delve, improvise: !!keyword(f.abilities, 'improvise'), spell: sid });
      if (!paid) throw E.fail('the cost wasn\'t paid');
      if (paid.exiled) o.cast.exiled = paid.exiled;
      o.cast.spent = paid.spent || {};   // the mana spent to cast it, by color (converge)
      if (addPick && addPick.life) E.payLife(g, p, addPick.life.x ? o.x : addPick.life);
      if (addPick && addPick.discard) yield* E.discardCost(g, p, addPick.discard, E.discardChoices(g, p, addPick, sid));
      if (addPick && addPick.sacrifice) o.cast.sacrificed = yield* E.sacrificeCost(g, p, addPick.sacrifice, addPick.sacrificeN || 1, { id: sid });
      if (cost.life) E.payLife(g, p, cost.life);
      if (cost.sacrifice) o.cast.sacrificed = yield* E.sacrificeCost(g, p, cost.sacrifice, cost.sacrificeN || 1, { id: sid });
      if (cost.returnGroup) { const pool = groupYouControl(g, p, cost.returnGroup), n = cost.returnN; if (pool.length < n) throw E.fail('there isn\'t enough to return'); yield* E.moveTogether(g, E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: n, max: n, why: 'return to its owner\'s hand to pay the cost' }, pool, n, n), 'hand', { cause: 'cost' }); }
      if (o.cast.extraPaid) {
        if (oc.sacrifice || oc.blight) {
          const pool = E.sacrificeChoices(g, { id: sid, controller: p }, oc.sacrifice || { types: ['creature'] }); if (!pool.length) throw E.fail('the additional cost can\'t be paid');
          const pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: 1, why: oc.blight ? 'the creature that gets the -1/-1 counters' : 'sacrifice to bargain' }, pool, 1, 1);
          if (oc.blight) yield* E.putCounters(g, pick[0], '-1/-1', oc.blight, p, false, { notEffect: true }); else yield* E.sacrifice(g, p, pick[0], { cost: true });
        } else yield* payEvidence(g, p, oc.evidence);
      }
      if (cost.evidence) yield* payEvidence(g, p, cost.evidence);
      if (cost.returnTapped) { const pool = tappedCreatures(g, p); if (!pool.length) throw E.fail('you need a tapped creature to return'); const pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: 1, max: 1, why: 'return to its owner\'s hand to pay the cost' }, pool, 1, 1); yield* E.move(g, pick[0], 'hand', { cause: 'cost' }); }   // web-slinging
      if (cost.escape) {
        const pool = g.players[p].zones.graveyard.slice(), n = cost.escape.n || 1, max = cost.escape.n || pool.length, pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: n, max, typesMin: cost.escape.types, why: 'exile to escape' }, pool, n, max);
        if (pick.length < n || (cost.escape.types && typesAmong(g, pick) < cost.escape.types)) throw E.fail('exile cards with ' + cost.escape.types + ' or more card types among them');
        yield* E.moveTogether(g, pick, 'exile', { cause: 'cost' });
      }
      if (cost.exileFromHand) {   // evoke's "Exile a white card from your hand"
        const pool = g.players[p].zones.hand.filter(h => E.inGroup(g, E.chars(g, h), cost.exileFromHand.group, { controller: p }));
        const n = cost.exileFromHand.n;
        if (pool.length < n) throw E.fail('there aren\'t enough cards to exile');
        const pick = E.checkPick(yield { who: p, type: 'chooseCards', from: pool, min: n, max: n, why: 'exile to pay the cost' }, pool, n, n);
        const moved = yield* E.moveTogether(g, pick, 'exile', { cause: 'cost' });
        o.cast.exiled = (o.cast.exiled || []).concat(moved);
      }
      if (g.effects.some(e => e.player === p && e.nextSpellSafe)) { o.cantBeCountered = true; g.effects = g.effects.filter(e => !(e.player === p && e.nextSpellSafe)); }   // "The next spell you cast this turn can't be countered."
      if (from === 'command' && o.commander != null) E.commanderOf(g, o.commander).casts++;
      E.logEvent(g, Object.assign({ type: 'cast', player: p, id: sid, card: o.card, manaValue: E.chars(g, sid).manaValue, face, alt, from }, o.commander != null ? { commander: o.commander } : {}));   // 601.2i
      if (o0.prepareFor != null && g.obj[o0.prepareFor]) g.obj[o0.prepareFor].prepared = false;   // casting the copy: the permanent is no longer prepared (723.3c)
      E.logTargeted(g, o, true);
      return { ok: true, id: sid };
    } catch (e) { if (!e.engine) throw e; E.restore(g, snap); return { ok: false, why: e.message }; }
  };

  // 602.2: activating an activated ability.
  E.activate = function* (g, p, id, idx) {
    const snap = E.fork(g);
    try {
      const src = g.obj[id], c = E.chars(g, id), a = c.abilities.find(x => x.idx === idx);
      if (!a || a.kind !== 'activated' || src.controller !== p || src.phasedOut || !E.def(g, src).playable) throw E.fail('not an ability you can activate');
      if (!E.activationAllowed(g, src, a)) throw E.fail('it can\'t be activated now (602.5b)');
      if (a.mana) { yield* E.activateManaAbility(g, p, id, idx); return { ok: true }; }
      if (!loyaltyOk(g, p, src, a)) throw E.fail('a loyalty ability: once a turn, at sorcery speed (606.3)');
      const aid = E.makeObject(g, { card: src.card, owner: p, zone: 'stack' }), o = g.obj[aid];
      o.ability = { kind: 'activated', name: c.name, said: a.said, src: id, effect: a.effect, targets: a.targets, srcLki: E.lookup(g, id) };
      o.madeSeq = g.seq;
      if (!E.canPayNonMana(g, src, c, a.cost)) throw E.fail('its cost can\'t be paid');   // e.g. not enough loyalty (606.6)
      if (!(yield* E.chooseModesAndTargets(g, o, a, p, { src: id }))) throw E.fail('it has no legal targets');
      if (!E.canPayNonMana(g, src, c, a.cost)) throw E.fail('its cost can\'t be paid');
      const mana = a.costLess && a.cost.mana ? E.lessGeneric(a.cost.mana, E.costReduction(g, { src: id, controller: p, targets: o.targets, bound: {} }, a.costLess)) : a.cost.mana;
      if (mana && !(yield* E.payMana(g, p, mana, { keep: a.cost.tap ? id : null, ability: id }))) throw E.fail('the cost wasn\'t paid');
      if (g.obj[id] !== src || !E.canPayNonMana(g, src, c, a.cost)) throw E.fail('its cost can\'t be paid');   // what was tapped or sacrificed for the mana can't pay again (602.2b)
      o.ability.srcLki = E.lookup(g, id);   // as it was when the cost was paid (it may be sacrificed as part of the cost)
      if (a.cost.loyalty != null) src.loyaltyTurn = g.turn.n;
      if (a.once) (g.once = g.once || {})[id + ':' + idx] = g.turn.n;
      { const done = yield* E.payNonMana(g, p, src, a.cost); if (done.sacrificed.length) o.sacrificed = done.sacrificed; }
      E.logEvent(g, { type: 'activate', player: p, id: aid, src: id });
      E.logTargeted(g, o, false);
      return { ok: true, id: aid };
    } catch (e) { if (!e.engine) throw e; E.restore(g, snap); return { ok: false, why: e.message }; }
  };

  // Modes (601.2b, 700.2), targets (601.2c, 115) and how damage is divided (601.2d). Returns false when a required target can't be chosen.
  E.chooseModesAndTargets = function* (g, o, ab, p, extra) {
    o.targets = o.targets || {}; o.bound = o.bound || {};
    const modal = (ab.effect || []).find(s => s.t === 'modal'), ctx = { src: extra.src, controller: p, event: extra.event || null, bound: o.bound, x: o.x };
    if (modal) {
      const more = modal.instead && E.condition(g, ctx, modal.instead.cond) ? modal.instead : null;   // "If you have no cards in hand, choose one or more instead."
      const min = more ? more.n : modal.nPaid && o.cast && o.cast.extraPaid ? modal.nPaid : modal.n, max = Math.max(min, more ? more.max : modal.max || 0);   // "If this spell's additional cost was paid, choose both instead."; spree: one or more
      // a mode whose targets can't be chosen can't be chosen either (601.2c, 603.3c)
      const legal = modal.modes.map((_, i) => i).filter(i => (ab.targets || []).every(t => t.mode !== i || !t.min || E.targetOptions(g, t, ctx).length >= t.min)); if (legal.length < min) return false;
      const ans = yield Object.assign({ who: p, type: 'chooseModes', count: min, max, legal, of: modal.modes.length, why: 'choose ' + min + (max > min ? ' or more' : '') }, modal.say ? { say: modal.say } : {}, modal.costs ? { costs: modal.costs } : {});
      const ms = Array.isArray(ans) ? ans : [];
      if (ms.some(m => m >= 0 && m < modal.modes.length && !legal.includes(m))) throw E.fail('that mode has no legal targets');
      if (ms.length < min || ms.length > max || new Set(ms).size !== ms.length || ms.some(m => !(m >= 0 && m < modal.modes.length))) throw E.fail('choose ' + min + ' different modes');   // 700.2d
      o.modes = ms.slice().sort((a, b) => a - b);
    }
    for (const spec0 of ab.targets || []) {
      if (spec0.mode != null && !(o.modes || []).includes(spec0.mode)) continue;
      const spec = typeof spec0.max === 'object' && spec0.max ? Object.assign({}, spec0, { max: E.quantity(g, ctx, spec0.max) }) : spec0;   // "up to X target ...", "up to that many target ..."
      // "another target creature": not what this spell or ability already targets (115.3). And a choice that would leave a later "another target" with nothing isn't offered (601.2c).
      const apart = [].concat(...(spec.notSame || []).map(id => o.targets[id] || [])), later = (ab.targets || []).filter(t => t.min && (t.notSame || []).includes(spec0.id) && (t.mode == null || (o.modes || []).includes(t.mode))).map(t => ({ min: t.min, can: E.targetOptions(g, t, ctx) }));
      const options = E.targetOptions(g, spec, ctx).filter(r => !apart.some(x => E.sameRef(x, r)) && later.every(l => l.can.filter(x => !E.sameRef(x, r)).length >= l.min));
      if (options.length < spec.min) return false;
      const ans = yield { who: p, type: 'chooseTargets', spec: spec.id, filter: spec.filter, min: spec.min, max: spec.max, options };
      const pick = (Array.isArray(ans) ? ans : []).filter(r => options.some(x => E.sameRef(x, r)));
      if (pick.length < spec.min || pick.length > spec.max || pick.length !== (ans || []).length) throw E.fail('choose ' + spec.min + (spec.max > spec.min ? ' to ' + spec.max : '') + ' legal target(s)');
      if (spec.perController && new Set(pick.map(r => g.obj[r.obj].controller)).size !== pick.length) throw E.fail('at most one for each opponent');   // "For each opponent, ... up to one target ... that player controls"
      if (pick.some((r, i) => pick.findIndex(x => E.sameRef(x, r)) !== i)) throw E.fail('the same object or player can\'t be chosen twice for one "target"');   // 115.3
      o.targets[spec.id] = pick;
      if (spec.divide != null) {   // 601.2d: each target gets at least 1
        const n = spec.divide;
        let split = pick.length === 1 ? [{ ref: pick[0], n }] : yield { who: p, type: 'divide', n, among: pick };
        if (!Array.isArray(split) || split.length !== pick.length || split.some(d => !(d.n >= 1)) || split.reduce((a, d) => a + d.n, 0) !== n) throw E.fail('divide ' + n + ' among the targets, at least 1 each');
        o.divide = o.divide || {}; o.divide[spec.id] = split;
      }
    }
    return true;
  };

  // Every legal choice for a target: players, and objects in the zone the target asks for. A spell or ability never targets itself (115.5);
  // "another" or "other" also leaves out its source.
  E.targetOptions = (g, spec, ctx) => E.steady(g, () => targetOptions(g, spec, ctx));
  const targetOptions = (g, spec, ctx) => {
    const out = [];
    for (const pl of g.players) if (!pl.lost && E.targetLegal(g, spec, { player: pl.id }, ctx)) out.push({ player: pl.id });
    const zone = spec.filter.kind === 'spell' || spec.filter.kind === 'stack' ? 'stack' : spec.filter.kind === 'card' ? spec.filter.zone : 'battlefield';
    if (spec.filter.kind === 'spellOrPermanent') for (const id of g.zones.stack) if (id !== ctx.src && E.targetLegal(g, spec, { obj: id }, ctx)) out.push({ obj: id });
    const ids = zone === 'battlefield' || zone === 'stack' || zone === 'exile' ? g.zones[zone] : [].concat(...g.players.map(pl => pl.zones[zone]));
    for (const id of ids) if (id !== ctx.src || zone !== 'stack') if (   // a spell on the stack can't target itself (115.5); a permanent's ability can target that permanent
      E.targetLegal(g, spec, { obj: id }, ctx)) out.push({ obj: id });
    return out;
  };

  // What is left to pay for each way the creatures tapped for convoke can pay: one mana of one of their colors, or {1} (702.51a)
  E.convokeCosts = (g, symbols, ids) => {
    let ways = [symbols.slice()];
    for (const id of ids) {
      const colors = E.chars(g, id).colors, next = new Map();
      for (const w of ways) {
        w.forEach((s, k) => { if (colors.some(c => s.split('/').includes(c)) && !/^\d+$/.test(s)) { const l = w.slice(); l.splice(k, 1); next.set(l.slice().sort().join(), l); } });
        if (w.some(s => /^\d+$/.test(s) && +s > 0)) { const l = E.lessGeneric(w, 1); next.set(l.slice().sort().join(), l); }
      }
      ways = [...next.values()]; if (!ways.length) return [];
    }
    return ways;
  };
  // 601.2g-h: the player activates mana abilities and says what mana to spend. With delve, the answer may also name cards in their graveyard,
  // each paying {1} of the generic mana (702.66a); they are exiled as part of the payment. Returns false, or { exiled: [new ids] }.
  E.payMana = function* (g, p, symbols, opts = {}) {
    if ((!symbols || !symbols.length) && !opts.delve) return { exiled: [] };
    if (!symbols || !symbols.length) return { exiled: [] };
    const generic = symbols.filter(s => /^\d+$/.test(s)).reduce((a, s) => a + +s, 0);
    const req = { who: p, type: 'pay', cost: symbols.slice() }, purpose = opts.spell != null ? { spell: opts.spell } : opts.ability != null ? { ability: opts.ability } : null; if (purpose) req.purpose = purpose; if (opts.keep != null) req.keep = opts.keep;
    const phy = symbols.filter(s => /\/P$/.test(s)).length; if (phy) req.phyrexian = phy;   // the answer may say how many of them are paid with 2 life each (107.4f)
    if (opts.delve) req.delve = { max: generic, from: g.players[p].zones.graveyard.slice() };
    // Improvise (702.126a): each untapped artifact tapped for it pays {1} of the generic mana; it isn't tapped for mana, and it can be one that just came in
    const untapped = () => E.permanents(g).filter(o => o.controller === p && !o.tapped && E.chars(g, o.id).types.includes('artifact')).map(o => o.id);
    if (opts.improvise) req.improvise = { max: generic, from: untapped() };
    if (opts.convoke && opts.convoke.length) req.convoke = opts.convoke.slice();
    const ans = yield req;
    if (!ans) return false;
    let rest = symbols.slice(), delved = [];
    if (req.convoke) { const l = E.convokeCosts(g, rest, req.convoke)[ans.convokeWay || 0]; if (!l) throw E.fail('those creatures can\'t pay for that with convoke'); rest = l; if (ans.activate && ans.activate.some(a => req.convoke.includes(a.id) && (E.chars(g, a.id).abilities.find(x => x.idx === a.idx) || { cost: {} }).cost.tap)) throw E.fail('a creature tapped for mana can\'t also be tapped for convoke'); }
    if (opts.delve && ans.delve && ans.delve.length) {
      delved = ans.delve.slice();
      const gy = g.players[p].zones.graveyard;
      if (new Set(delved).size !== delved.length || delved.some(id => !gy.includes(id)) || delved.length > generic) throw E.fail('delve: exile up to ' + generic + ' different cards from your graveyard');
      let left = delved.length; rest = [];
      for (const s of symbols) { if (/^\d+$/.test(s) && left) { const k = Math.min(left, +s); left -= k; if (+s - k) rest.push(String(+s - k)); } else rest.push(s); }
    }
    let life = 0;
    if (ans.phyrexianLife) {
      const k = ans.phyrexianLife; if (!(Number.isInteger(k) && k > 0 && k <= phy)) throw E.fail('pay at most ' + phy + ' Phyrexian symbols with life');
      for (let n = 0; n < k; n++) rest.splice(rest.findIndex(s => /\/P$/.test(s)), 1);
      life = 2 * k; if (!E.canPayLife(g, p, life)) throw E.fail('you can\'t pay ' + life + ' life');   // 119.4
    }
    const help = (opts.improvise && ans.improvise) || [];
    if (help.length) { const left = rest.filter(s => /^\d+$/.test(s)).reduce((a, s) => a + +s, 0); if (help.length > left) throw E.fail('improvise: at most ' + left + ' artifacts'); rest = E.lessGeneric(rest, help.length); }
    if (!(yield* E.payManaNow(g, p, rest, ans, purpose))) return false;
    if (help.length) { const can = untapped(); if (new Set(help).size !== help.length || help.some(id => !can.includes(id))) throw E.fail('improvise: tap different untapped artifacts you control'); for (const id of help) { g.obj[id].tapped = true; E.logEvent(g, { type: 'tap', id, cost: true }); } }   // after mana abilities
    if (req.convoke) for (const id of req.convoke) { if (!g.obj[id] || g.obj[id].tapped) throw E.fail('convoke: tap untapped creatures you control'); g.obj[id].tapped = true; E.logEvent(g, { type: 'tap', id, cost: true }); }
    if (life) E.payLife(g, p, life);
    const exiled = delved.length ? yield* E.moveTogether(g, delved, 'exile', { cause: 'cost' }) : [];
    return { exiled, spent: Object.assign({}, ans.spend || {}) };
  };
  E.payManaNow = function* (g, p, symbols, ans, purpose) {
    if (!ans) return false;
    for (const m of ans.activate || []) yield* E.activateManaAbility(g, p, m.id, m.idx, m.color, m.spend);
    if (!symbols.length) return true;
    return E.spendMana(g, p, symbols, ans.spend || {}, purpose, ans.special);
  };
})(ENGINE);
