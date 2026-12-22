// What the board shows for an object (owner's rule, 16 December 2026: "the board should always display its newest rulings").
// Every value comes from the object's characteristics now, after all continuous effects in layer order (613): a "*" power or toughness shows
// its number (604.3, layer 7a); "in addition to its other types", "becomes a 3/3 green Elk creature", copies (707), the face that is up (712),
// counters, Auras and anthems are all in it. The printed values are given too, so the board can mark what changed.
(function (E) {
  'use strict';

  const cap = w => w.charAt(0).toUpperCase() + w.slice(1);
  // 205.2: supertypes, card types, then a long dash and the subtypes ("Legendary Enchantment Creature — Goblin Shaman").
  // Card types in the order Oracle type lines use (Kindred Instant, Enchantment Artifact, Artifact Land, Land Creature, Enchantment Creature).
  const TYPE_ORDER = ['kindred', 'enchantment', 'artifact', 'land', 'planeswalker', 'creature', 'battle', 'instant', 'sorcery'];
  const SUPER_ORDER = ['basic', 'legendary', 'ongoing', 'snow', 'world'];
  const ordered = (list, order) => list.slice().sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99));
  E.typeLine = c => {
    const left = ordered(c.supertypes, SUPER_ORDER).map(cap).concat(ordered(c.types, TYPE_ORDER).map(cap)).join(' ');
    return c.subtypes.length ? left + ' — ' + c.subtypes.join(' ') : left;
  };
  const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  E.view = (g, id) => {
    const o = g.obj[id]; if (!o) return null;
    const c = E.chars(g, id);
    if (o.ability) return { id, zone: o.zone, ability: true, name: c.name, controller: o.controller };
    const def = E.def(g, o), fi = E.faceIndex(g, o), printed = def.faces[fi === 'both' ? 0 : fi];
    const printedTypeLine = fi === 'both' ? E.typeLine(E.baseChars(g, Object.assign({}, o, { copy: null }))) : E.typeLine(printed);
    const onBf = o.zone === 'battlefield';
    const v = {
      id, zone: o.zone, owner: o.owner, controller: o.controller, token: !!o.token, face: fi,
      name: c.name, typeLine: E.typeLine(c), supertypes: c.supertypes.slice(), types: c.types.slice(), subtypes: c.subtypes.slice(), colors: c.colors.slice(),
      manaValue: c.manaValue, cost: c.cost ? c.cost.slice() : null,
      power: c.power, toughness: c.toughness,
      // a planeswalker on the battlefield shows its loyalty counters (306.5b); elsewhere its printed loyalty
      loyalty: onBf && c.types.includes('planeswalker') ? (o.counters.loyalty || 0) : c.loyalty,
      keywords: c.abilities.filter(a => a.kind === 'keyword').map(a => a.name),
      counters: Object.assign({}, o.counters || {}),
      tapped: !!o.tapped, damage: o.damage || 0, phasedOut: !!o.phasedOut, attachedTo: o.attachedTo || null, copy: !!o.copy, commander: o.commander != null,
      printed: { name: printed.name, typeLine: printedTypeLine, power: printed.power, toughness: printed.toughness, loyalty: printed.loyalty, colors: printed.colors.slice() }
    };
    const num = x => (x == null || x === '' ? null : String(x));
    v.changed = {
      name: v.name !== printed.name && fi !== 'both',
      types: v.typeLine !== printedTypeLine,
      colors: !sameList(E.COLORS.filter(k => v.colors.includes(k)), E.COLORS.filter(k => printed.colors.includes(k))),
      // a "*" is always worked out, so it counts as shown-as-changed from the picture; otherwise compare with the printed numbers
      pt: v.power != null && (num(v.power) !== num(printed.power) || num(v.toughness) !== num(printed.toughness))
    };
    v.ptText = v.power != null ? v.power + '/' + v.toughness : null;
    return v;
  };
  // Every permanent as the board shows it, phased-out ones included (marked), in battlefield order.
  E.boardView = g => g.zones.battlefield.map(id => E.view(g, id));
})(ENGINE);
