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
    for (const w of words) { const l = w.toLowerCase(); if (E.CARD_TYPES.includes(l)) out.types.push(l); else if (l !== 'token') out.supertypes.push(l); }
    return out;
  };

  // A face's color comes from its mana cost and color indicator (202.2, 204). Wizards' data gives a face its own colors when the faces
  // differ (a back face's color indicator); otherwise the face's own mana cost decides, and a face with neither has the card's colors.
  const faceColors = (f, raw, cost) => (Array.isArray(f.colors) ? E.COLORS.filter(c => f.colors.includes(c))
    : cost ? E.costColors(cost) : raw && Array.isArray(raw.colors) ? E.COLORS.filter(c => raw.colors.includes(c)) : []);

  const faceOf = (f, raw) => {
    const tl = E.parseTypeLine(f.type_line), cost = E.parseCost(f.mana_cost);
    return {
      name: f.name, cost, typeLine: f.type_line, supertypes: tl.supertypes, types: tl.types, subtypes: tl.subtypes,
      colors: faceColors(f, raw, cost),
      power: f.power != null ? f.power : null, toughness: f.toughness != null ? f.toughness : null, loyalty: f.loyalty != null ? f.loyalty : null,
      text: f.oracle_text || ''
    };
  };

  E.manaSymbolBuilt = sym => /^(\d+|X|[WUBRGC])$/.test(sym) || /^[WUBRG]\/[WUBRG]$/.test(sym) || /^[WUBRG]\/P$/.test(sym);   // Phyrexian: its color or 2 life (107.4f)

  // One card from Scryfall's Oracle data. The translator reads each face; a face it can't fully read carries `unread` (the words it couldn't place).
  E.cardDef = raw => {
    const faces = raw.card_faces && raw.card_faces.length ? raw.card_faces.map(f => faceOf(f, raw)) : [faceOf(raw, null)];
    const def = { name: raw.name, layout: raw.layout || 'normal', faces };
    for (const f of faces) {
      const r = E.translateFace(f, def);
      f.abilities = r.abilities; f.unread = r.unread; f.gaps = r.gaps; f.notes = r.notes;
      // 107.4: the mana symbols that can be paid so far are {W}{U}{B}{R}{G}{C}, generic, {X}, two-colour hybrid and Phyrexian {B/P}. A cost with another symbol
      // (Phyrexian {U/P}, monocoloured hybrid {2/W}, snow {S} ...) would offer only some of its ways to pay, so the card isn't played.
      for (const sym of f.cost || []) if (!E.manaSymbolBuilt(sym)) { f.unread.push('the mana symbol {' + sym + '} in its cost (not built yet)'); f.gaps.push({ kind: 'mana', name: '{' + sym + '}' }); }
    }
    def.playable = faces.every(f => !f.unread.length) && E.layoutKnown(def);
    def.unread = [].concat(...faces.map(f => f.unread.map(u => (faces.length > 1 ? f.name + ': ' : '') + u)));
    if (!E.layoutKnown(def)) def.unread.unshift('card layout "' + def.layout + '" is not built yet');
    return def;
  };

  // Layouts the Casting part knows: split cards (709), adventurers (716) and transforming double-faced cards (712).
  // Modal double-faced cards, flip cards, meld and the rest come later.
  // Modal double-faced cards are played with either face (712.8), a Saga frame is an ordinary card, and a preparation card has a prepare spell in its inset (723).
  E.LAYOUTS = ['normal', 'split', 'token', 'adventure', 'transform', 'saga', 'modal_dfc', 'prepare'];
  E.layoutKnown = def => E.LAYOUTS.includes(def.layout);
  E.isDoubleFaced = def => !!def && def.layout === 'transform';   // 712.1

  // ---- tokens (111) ----
  // A token's definition is the "text" the effect that makes it gives it (111.3), read by the same translator as a card's.
  // 111.4: unless the effect names it, a token's name is its subtypes plus the word "Token".
  E.tokenDef = spec => {
    const face = { name: spec.name || spec.subtypes.join(' ') + ' Token', cost: null, typeLine: '', supertypes: (spec.supertypes || []).slice(), types: spec.types.slice(),
      subtypes: spec.subtypes.slice(), colors: E.COLORS.filter(c => (spec.colors || []).includes(c)), power: spec.power != null ? String(spec.power) : null,
      toughness: spec.toughness != null ? String(spec.toughness) : null, loyalty: null, text: spec.text || '' };
    const def = { name: face.name, layout: 'token', faces: [face] };
    if (spec.abilities) { face.abilities = E.clone(spec.abilities); face.unread = []; face.notes = []; }
    else { const r = E.translateFace(face, def); face.abilities = r.abilities; face.unread = r.unread; face.notes = r.notes; }
    def.playable = !face.unread.length; def.unread = face.unread.slice();
    return def;
  };

  // Predefined tokens (111.10): the rules give their characteristics and text. Only those the translator reads in full are listed;
  // a card that makes any other one isn't read (it is never made halfway).
  const PREDEFINED = {
    Treasure: { types: ['artifact'], subtypes: ['Treasure'], text: '{T}, Sacrifice this token: Add one mana of any color.' },   // 111.10a
    Food: { types: ['artifact'], subtypes: ['Food'], text: '{2}, {T}, Sacrifice this token: You gain 3 life.' },   // 111.10b
    Gold: { types: ['artifact'], subtypes: ['Gold'], text: 'Sacrifice this token: Add one mana of any color.' },   // 111.10c
    Walker: { name: 'Walker', types: ['creature'], subtypes: ['Zombie'], colors: ['B'], power: 2, toughness: 2 },   // 111.10d
    Map: { types: ['artifact'], subtypes: ['Map'], text: '{1}, {T}, Sacrifice this token: Target creature you control explores. Activate only as a sorcery.' },
    Lander: { types: ['artifact'], subtypes: ['Lander'], text: '{2}, {T}, Sacrifice this token: Search your library for a basic land card, put it onto the battlefield tapped, then shuffle.' },
    Mutagen: { types: ['artifact'], subtypes: ['Mutagen'], text: '{1}, {T}, Sacrifice this token: Put a +1/+1 counter on target creature. Activate only as a sorcery.' },
    Clue: { types: ['artifact'], subtypes: ['Clue'], text: '{2}, Sacrifice this token: Draw a card.' }   // 111.10f
  };
  const predefinedCache = {};
  E.predefinedToken = name => {
    if (!PREDEFINED[name]) return null;
    if (!predefinedCache[name]) predefinedCache[name] = E.tokenDef(PREDEFINED[name]);
    return predefinedCache[name].playable ? E.clone(predefinedCache[name]) : null;
  };
})(ENGINE);
