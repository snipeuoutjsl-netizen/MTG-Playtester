// Card definitions: the printed parts of a card (Wizards' Oracle data) and, for each face, the abilities the translator read from its text.
(function (E) {
  'use strict';

  // "{1}{U}{U}" -> ['1','U','U'] (107.4). null = no mana cost (202.1b).
  E.parseCost = s => (s == null || s === '' ? null : (s.match(/\{[^}]+\}/g) || []).map(x => x.slice(1, -1)));

  // Mana value (202.3): generic numbers count as their number, X as 0 (202.3e outside the stack), hybrid {2/W} as 2, every other symbol as 1.
  E.manaValue = (cost, x) => {
    if (!cost) return 0;
    let n = 0;
    for (const s of cost) {
      if (/^\d+$/.test(s)) n += +s;
      else if (s === 'X' || s === 'Y' || s === 'Z') n += x || 0;
      else if (/^2\//.test(s)) n += 2;
      else n += 1;
    }
    return n;
  };

  // Colors from a mana cost (202.2): each colored symbol, hybrid symbols both colors.
  E.costColors = cost => { const out = new Set(); for (const s of cost || []) for (const c of E.COLORS) if (s.split('/').includes(c)) out.add(c); return E.COLORS.filter(c => out.has(c)); };

  // "Legendary Creature — Elf Druid" -> supertypes, card types, subtypes (205).
  E.parseTypeLine = line => {
    const [left, right] = String(line || '').split(/\s+—\s+/), words = left.trim().split(/\s+/).filter(Boolean);
    const out = { supertypes: [], types: [], subtypes: right ? right.trim().split(/\s+/) : [] };
    for (const w of words) { const l = w.toLowerCase(); if (E.CARD_TYPES.includes(l)) out.types.push(l); else out.supertypes.push(l); }
    return out;
  };

  const faceOf = (f, fallback) => {
    const tl = E.parseTypeLine(f.type_line), cost = E.parseCost(f.mana_cost);
    return {
      name: f.name, cost, typeLine: f.type_line, supertypes: tl.supertypes, types: tl.types, subtypes: tl.subtypes,
      colors: cost ? E.costColors(cost) : (fallback && fallback.colors ? fallback.colors.slice() : []),
      power: f.power != null ? f.power : null, toughness: f.toughness != null ? f.toughness : null, loyalty: f.loyalty != null ? f.loyalty : null,
      text: f.oracle_text || ''
    };
  };

  // One card from Scryfall's Oracle data. The translator reads each face; a face it can't fully read carries `unread` (the words it couldn't place).
  E.cardDef = raw => {
    const faces = raw.card_faces && raw.card_faces.length ? raw.card_faces.map(f => faceOf(f, raw)) : [faceOf(raw)];
    const def = { name: raw.name, layout: raw.layout || 'normal', faces };
    for (const f of faces) {
      const r = E.translateFace(f, def);
      f.abilities = r.abilities; f.unread = r.unread; f.notes = r.notes;
    }
    def.playable = faces.every(f => !f.unread.length) && E.layoutKnown(def);
    def.unread = [].concat(...faces.map(f => f.unread.map(u => (faces.length > 1 ? f.name + ': ' : '') + u)));
    if (!E.layoutKnown(def)) def.unread.unshift('card layout "' + def.layout + '" is not built yet');
    return def;
  };

  // Layouts the Casting part knows how to cast so far (709 split cards). Adventurers (715), transforming (712), modal double-faced cards and the rest come next.
  E.LAYOUTS = ['normal', 'split', 'token'];
  E.layoutKnown = def => E.LAYOUTS.includes(def.layout);
})(ENGINE);
