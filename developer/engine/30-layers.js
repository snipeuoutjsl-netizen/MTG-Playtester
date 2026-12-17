// Characteristics and continuous effects in layers (613).
(function (E) {
  'use strict';
  const num = v => (v == null || v === '' || /\*/.test(String(v)) ? null : +v);

  // What a card says before any effect (the copiable values, 707.2). A split card outside the stack has both halves' characteristics (709.4);
  // on the stack only the half being cast (709.3).
  E.baseChars = (g, o) => {
    if (o.ability) return { name: o.ability.name, names: [], cost: null, manaValue: 0, colors: [], types: [], supertypes: [], subtypes: [], power: null, toughness: null, loyalty: null, abilities: [] };   // 113.7
    const def = E.def(g, o);
    if (def.layout === 'split' && o.zone !== 'stack') {
      const fs = def.faces, cost = [].concat(...fs.map(f => f.cost || []));
      return { name: fs.map(f => f.name).join(' // '), names: fs.map(f => f.name), cost, manaValue: E.manaValue(cost), colors: E.COLORS.filter(c => fs.some(f => f.colors.includes(c))),
        types: [...new Set([].concat(...fs.map(f => f.types)))], supertypes: [], subtypes: [...new Set([].concat(...fs.map(f => f.subtypes)))], power: null, toughness: null, loyalty: null, abilities: [] };
    }
    const f = def.faces[o.zone === 'stack' && o.castFace != null ? o.castFace : o.face || 0];
    return { name: f.name, names: [f.name], cost: f.cost, manaValue: E.manaValue(f.cost, o.zone === 'stack' ? o.x : 0), colors: f.colors.slice(), types: f.types.slice(),
      supertypes: f.supertypes.slice(), subtypes: f.subtypes.slice(), power: num(f.power), toughness: num(f.toughness), loyalty: num(f.loyalty),
      abilities: f.abilities.map((a, i) => Object.assign({ idx: i }, a)) };
  };

  const LAYERS = ['1', '2', '3', '4', '5', '6', '7a', '7b', '7c', '7d'];

  // Every continuous effect that applies now: static abilities of permanents on the battlefield (611.3) and effects from resolved spells and abilities (611.2).
  E.continuousEffects = g => {
    const out = [];
    for (const o of E.permanents(g)) {
      const abs = E.baseChars(g, o).abilities;
      for (const a of abs) if (a.kind === 'static' && a.layers) for (const L of a.layers) out.push(Object.assign({ src: o.id, controller: o.controller, ts: o.ts, cda: !!a.cda }, L));
    }
    for (const e of g.effects) out.push(e);
    return out;
  };

  // All characteristics of one object. Battlefield objects go through every layer together, since an effect's set of objects is fixed
  // when it starts to apply (613.6). A characteristic-defining ability works in every zone (604.3).
  E.chars = (g, id) => {
    const o = g.obj[id]; if (!o) return g.lki[id] ? g.lki[id].chars : null;
    if (o.zone !== 'battlefield' || o.phasedOut) return applyLayers(g, [o], E.ownCdas(g, o))[o.id];
    return applyLayers(g, E.permanents(g), E.continuousEffects(g).concat(...E.permanents(g).map(p => E.ownCdas(g, p))))[o.id];
  };
  E.allChars = g => applyLayers(g, E.permanents(g), E.continuousEffects(g).concat(...E.permanents(g).map(p => E.ownCdas(g, p))));

  E.ownCdas = (g, o) => { const out = []; for (const a of E.baseChars(g, o).abilities) if (a.kind === 'static' && a.cda) for (const L of a.layers) out.push(Object.assign({ src: o.id, controller: o.controller, ts: 0, cda: true, self: true }, L)); return out; };

  function applyLayers(g, objs, effects) {
    const w = {};
    for (const o of objs) w[o.id] = Object.assign(E.baseChars(g, o), { id: o.id, controller: o.controller, owner: o.owner, zone: o.zone, counters: o.counters, token: !!o.token });
    const sets = new Map();
    for (const L of LAYERS) {
      const here = effects.filter(e => e.layer === L).sort((a, b) => (b.cda - a.cda) || (a.ts - b.ts));   // CDAs first (613.3), then timestamp order (613.7)
      for (const e of here) {
        let ids = sets.get(e);
        if (!ids) { ids = e.self ? [e.src] : e.ids ? e.ids.filter(i => w[i]) : Object.keys(w).map(Number).filter(i => E.inGroup(g, w[i], e.affects, { src: e.src, controller: e.controller }, w)); sets.set(e, ids); }
        for (const i of ids) if (w[i]) applyOp(g, w[i], e, w);
      }
      if (L === '4') for (const i in w) addIntrinsic(w[i]);
      if (L === '7c') for (const i in w) { const c = w[i].counters || {}, d = (c['+1/+1'] || 0) - (c['-1/-1'] || 0); if (d && w[i].power != null) { w[i].power += d; w[i].toughness += d; } }
    }
    return w;
  }

  // A land with a basic land type has that type's mana ability (305.6).
  function addIntrinsic(c) {
    if (!c.types.includes('land')) return;
    for (const t of c.subtypes) if (E.BASIC_LAND_MANA[t] && !c.abilities.some(a => a.intrinsic === t))
      c.abilities.push({ kind: 'activated', mana: true, intrinsic: t, cost: { tap: true, mana: null }, effect: [{ t: 'addMana', mana: [E.BASIC_LAND_MANA[t]] }], idx: 'land-' + t });
  }

  function applyOp(g, c, e, w) {
    const op = e.op;
    if (op.addTypes) for (const t of op.addTypes) if (!c.types.includes(t)) c.types.push(t);
    if (op.setLandTypes) {   // 305.7: the old land types and the abilities from the land's rules text go; the new types' mana abilities come with them
      c.subtypes = c.subtypes.filter(s => !E.LAND_TYPES.includes(s)).concat(op.setLandTypes);
      c.abilities = [];
    }
    if (op.loseAll) c.abilities = [];
    if (op.addAbilities) c.abilities.push(...op.addAbilities);
    if (op.pt) { c.power = E.quantity(g, { src: e.src, controller: e.controller, w }, op.pt[0]); c.toughness = E.quantity(g, { src: e.src, controller: e.controller, w }, op.pt[1]); }
    if (op.basePtFromManaValue) { c.power = c.manaValue; c.toughness = c.manaValue; }
    if (op.mod && c.power != null) { c.power += op.mod[0]; c.toughness += op.mod[1]; }
    if (op.switchPt && c.power != null) [c.power, c.toughness] = [c.toughness, c.power];
  }

  E.LAND_TYPES = ['Cave', 'Desert', 'Forest', 'Gate', 'Island', 'Lair', 'Locus', 'Mine', 'Mountain', 'Plains', 'Planet', 'Power-Plant', 'Sphere', 'Swamp', 'Tower', 'Town', 'Urza’s'];   // 205.3i

  // Does an object (its characteristics c) belong to a group such as { types: ['creature'], controller: 'opponent' }?
  E.inGroup = (g, c, grp, ctx, w) => {
    if (!grp) return false;
    if (grp.other && c.id === ctx.src) return false;
    if (grp.self) return c.id === ctx.src;
    if (grp.types && !grp.types.every(t => c.types.includes(t))) return false;
    if (grp.anyType && !grp.anyType.some(t => c.types.includes(t))) return false;
    if (grp.notTypes && grp.notTypes.some(t => c.types.includes(t))) return false;
    if (grp.notSubtypes && grp.notSubtypes.some(t => c.subtypes.includes(t))) return false;
    if (grp.supertypes && !grp.supertypes.every(t => c.supertypes.includes(t))) return false;
    if (grp.notSupertypes && grp.notSupertypes.some(t => c.supertypes.includes(t))) return false;
    if (grp.controller === 'you' && c.controller !== ctx.controller) return false;
    if (grp.controller === 'opponent' && (c.controller === ctx.controller)) return false;
    if (grp.zone && c.zone !== grp.zone) return false;
    if (grp.manaValueMax != null && c.manaValue > grp.manaValueMax) return false;
    if (grp.powerMax != null && (c.power == null || c.power > grp.powerMax)) return false;
    return true;
  };
})(ENGINE);
