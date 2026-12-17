// Casting (design: the sixth part): how each card may be cast or played, and the steps of casting a spell (601.2)
// and activating an ability (602.2). A choice that turns out illegal undoes the whole cast (601.2, 729).
(function (E) {
  'use strict';

  const isMain = g => g.turn.step === 'main';
  // Sorcery timing (307.1): your main phase, with the stack empty.
  E.sorceryTime = (g, p) => g.turn.active === p && isMain(g) && !g.zones.stack.length;

  // What a player may do with priority now (117.1): play a land, cast spells, activate abilities, or pass.
  E.actions = (g, p) => {
    const out = [{ act: 'pass' }];
    if (g.turn.priority !== p) return out;
    const pl = g.players[p];
    for (const id of pl.zones.hand) {
      const o = g.obj[id], def = E.def(g, o);
      if (!def.playable) continue;   // a card the translator can't fully read is never played (design: "No guessing")
      def.faces.forEach((f, fi) => {
        if (def.layout !== 'split' && fi > 0) return;
        if (f.types.includes('land')) { if (E.sorceryTime(g, p) && pl.landsThisTurn < 1) out.push({ act: 'land', id }); return; }   // 305.2
        const quick = f.types.includes('instant') || f.abilities.some(a => a.kind === 'keyword' && a.name === 'flash');
        if (quick || E.sorceryTime(g, p)) out.push({ act: 'cast', id, face: fi, name: f.name });
      });
    }
    const all = E.allChars(g);
    for (const o of E.permanents(g)) if (o.controller === p) for (const a of all[o.id].abilities)
      if (a.kind === 'activated' && E.canPayNonMana(g, o, all[o.id], a.cost) && (!a.sorcery || E.sorceryTime(g, p))) out.push({ act: a.mana ? 'mana' : 'activate', id: o.id, idx: a.idx });   // 605.3a
    return out;
  };

  // Puts the state back as it was (when a cast or activation turns out to be illegal).
  E.restore = (g, snap) => { for (const k of Object.keys(g)) delete g[k]; Object.assign(g, E.clone(snap)); };

  E.playLand = function* (g, p, id) {
    const pl = g.players[p];
    if (!E.sorceryTime(g, p) || pl.landsThisTurn >= 1 || !pl.zones.hand.includes(id)) throw E.fail('you can\'t play a land now');
    pl.landsThisTurn++;
    const nid = yield* E.move(g, id, 'battlefield', { cause: 'play' });   // a special action, no stack (116.2a)
    E.logEvent(g, { type: 'playLand', player: p, id: nid });
    return nid;
  };

  // 601.2a-i. Returns { ok, why } (when not ok the game is as it was).
  E.cast = function* (g, p, id, face = 0) {
    const snap = E.clone(g);
    try {
      const o0 = g.obj[id], def = E.def(g, o0), f = def.faces[face];
      if (!E.actions(g, p).some(a => a.act === 'cast' && a.id === id && a.face === face)) throw E.fail('you can\'t cast ' + f.name + ' now');
      const sid = E.moveRaw(g, id, 'stack', { controller: p, cause: 'cast' });   // 601.2a
      const o = g.obj[sid]; o.castFace = face; o.controller = p;
      const spell = f.abilities.find(a => a.kind === 'spell') || { effect: [], targets: [] };
      if (f.cost && f.cost.includes('X')) {   // 601.2b
        const x = yield { who: p, type: 'chooseX', why: 'choose X' };
        if (!(Number.isInteger(x) && x >= 0)) throw E.fail('X must be a whole number');
        o.x = x;
      }
      if (!(yield* E.chooseModesAndTargets(g, o, spell, p, { src: sid }))) throw E.fail('it has no legal targets');
      const total = E.withX(f.cost, o.x);   // 601.2f (cost changes aren't built yet: no card here has one)
      if (!(yield* E.payMana(g, p, total))) throw E.fail('the cost wasn\'t paid');   // 601.2g-h
      E.logEvent(g, { type: 'cast', player: p, id: sid, card: o.card, manaValue: E.chars(g, sid).manaValue, face });   // 601.2i
      return { ok: true, id: sid };
    } catch (e) { if (!e.engine) throw e; E.restore(g, snap); return { ok: false, why: e.message }; }
  };

  // 602.2: activating an activated ability.
  E.activate = function* (g, p, id, idx) {
    const snap = E.clone(g);
    try {
      const src = g.obj[id], c = E.chars(g, id), a = c.abilities.find(x => x.idx === idx);
      if (!a || a.kind !== 'activated' || src.controller !== p) throw E.fail('not an ability you can activate');
      if (a.mana) { yield* E.activateManaAbility(g, p, id, idx); return { ok: true }; }
      const aid = E.makeObject(g, { card: src.card, owner: p, zone: 'stack' }), o = g.obj[aid];
      o.ability = { kind: 'activated', name: c.name, src: id, effect: a.effect, targets: a.targets, srcLki: E.lookup(g, id) };
      if (!(yield* E.chooseModesAndTargets(g, o, a, p, { src: id }))) throw E.fail('it has no legal targets');
      if (!E.canPayNonMana(g, src, c, a.cost)) throw E.fail('its cost can\'t be paid');
      if (a.cost.mana && !(yield* E.payMana(g, p, a.cost.mana))) throw E.fail('the cost wasn\'t paid');
      yield* E.payNonMana(g, p, src, a.cost);
      E.logEvent(g, { type: 'activate', player: p, id: aid, src: id });
      return { ok: true, id: aid };
    } catch (e) { if (!e.engine) throw e; E.restore(g, snap); return { ok: false, why: e.message }; }
  };

  // Modes (601.2b, 700.2), targets (601.2c, 115) and how damage is divided (601.2d). Returns false when a required target can't be chosen.
  E.chooseModesAndTargets = function* (g, o, ab, p, extra) {
    o.targets = o.targets || {}; o.bound = o.bound || {};
    const modal = (ab.effect || []).find(s => s.t === 'modal');
    if (modal) {
      const ans = yield { who: p, type: 'chooseModes', count: modal.n, of: modal.modes.length, why: 'choose ' + modal.n };
      const ms = Array.isArray(ans) ? ans : [];
      if (ms.length !== modal.n || new Set(ms).size !== ms.length || ms.some(m => !(m >= 0 && m < modal.modes.length))) throw E.fail('choose ' + modal.n + ' different modes');   // 700.2d
      o.modes = ms.slice().sort((a, b) => a - b);
    }
    const ctx = { src: extra.src, controller: p };
    for (const spec of ab.targets || []) {
      if (spec.mode != null && !(o.modes || []).includes(spec.mode)) continue;
      const options = E.targetOptions(g, spec, ctx);
      if (options.length < spec.min) return false;
      const ans = yield { who: p, type: 'chooseTargets', spec: spec.id, filter: spec.filter, min: spec.min, max: spec.max, options };
      const pick = (Array.isArray(ans) ? ans : []).filter(r => options.some(x => E.sameRef(x, r)));
      if (pick.length < spec.min || pick.length > spec.max || pick.length !== (ans || []).length) throw E.fail('choose ' + spec.min + (spec.max > spec.min ? ' to ' + spec.max : '') + ' legal target(s)');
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

  // Every legal choice for a target: players, and objects in the zone the target asks for.
  E.targetOptions = (g, spec, ctx) => {
    const out = [];
    for (const pl of g.players) if (!pl.lost && E.targetLegal(g, spec, { player: pl.id }, ctx)) out.push({ player: pl.id });
    const zone = spec.filter.kind === 'spell' ? 'stack' : spec.filter.kind === 'card' ? spec.filter.zone : 'battlefield';
    const ids = zone === 'battlefield' || zone === 'stack' || zone === 'exile' ? g.zones[zone] : [].concat(...g.players.map(pl => pl.zones[zone]));
    for (const id of ids) if (id !== ctx.src || spec.canTargetSelf) if (E.targetLegal(g, spec, { obj: id }, ctx)) out.push({ obj: id });
    return out;
  };

  // 601.2g-h: the player activates mana abilities and says what mana to spend.
  E.payMana = function* (g, p, symbols) {
    if (!symbols || !symbols.length) return true;
    const ans = yield { who: p, type: 'pay', cost: symbols.slice() };
    return yield* E.payManaNow(g, p, symbols, ans);
  };
  E.payManaNow = function* (g, p, symbols, ans) {
    if (!ans) return false;
    for (const m of ans.activate || []) yield* E.activateManaAbility(g, p, m.id, m.idx);
    return E.spendMana(g, p, symbols, ans.spend || {});
  };
})(ENGINE);
