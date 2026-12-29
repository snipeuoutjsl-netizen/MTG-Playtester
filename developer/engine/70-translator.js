// The translator (design: "How a card becomes actions"): Split the text into abilities, Read each against Magic's vocabulary and grammar,
// Check that every word is accounted for, Build the game actions. It is rules we write, not an AI model: the same text always gives the same result.
// A sentence the grammar can't read in full is returned in `unread` and the card is not played.
(function (E) {
  'use strict';

  // ---------- Split ----------
  // Reminder text has no rules meaning (207.2). A card's own name in its text means that object (201.5); so do "this creature" and the like.
  const SELF_WORDS = /\bthis (creature|artifact|equipment|enchantment|aura|saga|card|spell|land|permanent|token|planeswalker|battle|vehicle|spacecraft|mount|siege|class|case|planet|room)\b/gi;
  E.prepareText = (text, names) => {
    let t = String(text || '').replace(/\s*\([^()]*\)/g, '');
    // Inside a quoted ability that something else gains, "this creature" is that other object and the card's own name is still this card (201.5a), so the two
    // must not be read as the same thing.
    const own = names.filter(Boolean).sort((a, b) => b.length - a.length);
    t = t.split('"').map((part, k) => { for (const n of own) part = part.split(n).join(k % 2 ? 'the-card-itself' : '~'); return part; }).join('"');
    t = t.replace(SELF_WORDS, '~').replace(/−/g, '-');
    return t.split('\n').map(l => l.trim()).filter(Boolean);
  };
  E.TOKEN = /\{[^}]+\}|~'s|~|[+-]?\d+\/[+-]?\d+|[+-]?(?:x|\d+)\/[+-]?(?:x|\d+)(?![a-z0-9])|[+-]\d+|[a-z0-9'’-]+|[.,:;—•"]/g;
  E.tokenize = line => (line.toLowerCase().match(E.TOKEN) || []).map(w => w.replace(/’/g, '\''));

  // ---------- small parsing helpers (ordered choice, like a PEG) ----------
  const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function S(tokens) { return { t: tokens, onlyIf: null, subject: null, far: 0, nextTarget: 1, lastObj: null, trigObj: null, lastPlayer: null, lastGroup: null, thatSpell: null, thatMany: null, looked: false, specs: [], mode: null, duration: null }; }
  const reach = (s, i) => { if (i > s.far) s.far = i; return i; };
  // words("deals damage to") at i: returns the index after them, or -1
  function words(s, i, str) { const ws = str.split(' '); for (let k = 0; k < ws.length; k++) { if (s.t[i + k] !== ws[k]) return -1; reach(s, i + k + 1); } return i + ws.length; }
  // A failed alternative leaves nothing behind: targets it made and what "it" / "that player" meant are put back.
  const KEEP = ['nextTarget', 'lastObj', 'lastPlayer', 'lastGroup', 'revealed', 'chosen', 'thatSpell', 'thatMany', 'looked', 'duration', 'lastDamage', 'implied', 'they', 'found', 'trigObj', 'chose', 'lastCard'];
  const save = s => { const k = { specs: s.specs.length }; for (const f of KEEP) k[f] = s[f]; return k; };
  const restore = (s, k) => { s.specs.length = k.specs; for (const f of KEEP) s[f] = k[f]; };
  function first(s, i, fns) { for (const f of fns) { const k = save(s), r = f(s, i); if (r) return r; restore(s, k); } return null; }
  function number(s, i) { const w = s.t[i]; if (w == null) return null; if (/^\d+$/.test(w)) return { v: +w, i: reach(s, i + 1) }; if (NUMS[w] != null) return { v: NUMS[w], i: reach(s, i + 1) }; if (w === 'x') return { v: { x: true }, i: reach(s, i + 1) }; return null; }
  const newTarget = (s, filter, min = 1, max = 1, extra = {}) => {
    // "another target creature" after a target of the same spell, ability or mode: a different one from those (115.3). With no target before it, "another" means not the source.
    const id = 't' + s.nextTarget++, before = filter.group && filter.group.other ? s.specs.filter(t => t.mode === (s.mode != null ? s.mode : undefined) && t.filter.kind === filter.kind).map(t => t.id) : [];
    if (before.length) { filter = Object.assign({}, filter, { group: Object.assign({}, filter.group) }); delete filter.group.other; extra = Object.assign({ notSame: before }, extra); }
    s.specs.push(Object.assign({ id, filter, min, max }, s.mode != null ? { mode: s.mode } : {}, extra)); return { target: id }; };
  const cap = w => w.split('-').map(x => x[0].toUpperCase() + x.slice(1)).join('-');
  // A word read as a subtype must be one (205.3): "Goblin", "Aura", "Treasure". Anything else leaves the phrase unread.
  const subtypeWord = w => { const c = w && /^[a-z][a-z'’-]*$/.test(w) ? cap(w) : null; return c && E.subtypeSet(c) ? c : null; };

  // ---------- types and groups ----------
  const TYPE_WORD = w => { if (!w) return null; const x = w.replace(/s$/, ''); return E.CARD_TYPES.includes(x) ? x : x === 'sorcerie' ? 'sorcery' : null; };
  const SUPERTYPES = ['basic', 'legendary', 'snow', 'world'];
  const SUBTYPE_PLURAL = { mountains: 'Mountain', islands: 'Island', plains: 'Plains', swamps: 'Swamp', forests: 'Forest' };

  // "creatures", "nonbasic lands", "non-Aura enchantment", "instant or sorcery card", "nonland card", "white card", "permanents"
  function typeGroup(s, i, opts = {}) {
    const grp = {}; let j = i;
    for (;;) {
      const w = s.t[j]; if (w == null) break;
      if (E.COLOR_WORDS[w]) { (grp.colors = grp.colors || []).push(E.COLOR_WORDS[w]); j = reach(s, j + 1); if (s.t[j] === 'or' && E.COLOR_WORDS[s.t[j + 1]]) j = reach(s, j + 1); continue; }   // "black or red": either color
      if (w === 'colorless') { grp.colorless = true; j = reach(s, j + 1); continue; }
      if (w === 'commander' || w === 'commanders') {   // "commander creatures", "commander spells"; on its own, a permanent that is a commander (903.3d)
        grp.commander = true; j = reach(s, j + 1); if (!TYPE_WORD(s.t[j]) && !/^(spells?|cards?|permanents?)$/.test(s.t[j] || '')) return { v: grp, i: j, permanent: true }; continue;
      }
      if (w === 'noncommander') { grp.not = { commander: true }; j = reach(s, j + 1); continue; }
      if (w === 'attacking' && s.t[j + 1] === 'or' && s.t[j + 2] === 'blocking') { grp.inCombat = true; j = reach(s, j + 3); continue; }
      if (w === 'attacking') { grp.attacking = true; j = reach(s, j + 1); continue; }
      if (w === 'blocking') { grp.blocking = true; j = reach(s, j + 1); continue; }
      if (w === 'tapped' || w === 'untapped') { grp.tapped = w === 'tapped'; j = reach(s, j + 1); continue; }
      if (w === 'multicolored' || w === 'monocolored') { grp.colorCount = w === 'multicolored' ? 'multi' : 'mono'; j = reach(s, j + 1); continue; }   // 105.2
      if (w === 'token' || w === 'tokens') { grp.isToken = true; return { v: grp, i: reach(s, j + 1), permanent: true }; }   // "tokens you control"
      if (w === 'nonbasic') { (grp.notSupertypes = grp.notSupertypes || []).push('basic'); j = reach(s, j + 1); continue; }
      if (SUPERTYPES.includes(w)) { (grp.supertypes = grp.supertypes || []).push(w); j = reach(s, j + 1); continue; }
      if (/^non-?[a-z]+$/.test(w)) {   // "nonland", "nonlegendary", "nonblack", "nontoken", "non-Aura"; any other word isn't read
        const base = w.replace(/^non-?/, ''), ty = TYPE_WORD(base);
        if (ty) (grp.notTypes = grp.notTypes || []).push(ty);
        else if (SUPERTYPES.includes(base)) (grp.notSupertypes = grp.notSupertypes || []).push(base);
        else if (E.COLOR_WORDS[base]) (grp.notColors = grp.notColors || []).push(E.COLOR_WORDS[base]);
        else if (base === 'token') grp.notToken = true;
        else if (E.subtypeSet(cap(base))) (grp.notSubtypes = grp.notSubtypes || []).push(cap(base));
        else break;
        j = reach(s, j + 1);
        if (s.t[j] === ',' && /^non-?[a-z]+$/.test(s.t[j + 1] || '')) j = reach(s, j + 1);   // "noncreature, nonland card": both
        continue;
      }
      break;
    }
    if ((s.t[j] === 'card' || s.t[j] === 'cards') && j > i) return { v: grp, i: reach(s, j + 1), card: true };   // "nonland card", "white card"
    if (s.t[j] === 'permanent' && /^(cards?|spells?)$/.test(s.t[j + 1] || '')) { grp.anyType = E.PERMANENT_TYPES.slice(); return Object.assign({ v: grp, i: reach(s, j + 2) }, /^c/.test(s.t[j + 1]) ? { card: true } : { spell: true }); }   // "permanent card": one with a permanent type (110.4a-b)
    if (s.t[j] === 'permanent' || s.t[j] === 'permanents') return { v: grp, i: reach(s, j + 1), permanent: true };
    if ((s.t[j] === 'spell' || s.t[j] === 'spells') && j > i) return { v: grp, i: reach(s, j + 1), spell: true };   // "noncreature spell", "red or green spell"
    const t1 = TYPE_WORD(s.t[j]);
    if (!t1) {   // a subtype: "Equipment", "Goblin creature", "Equipment, instant, or sorcery card"
      const sw = w => subtypeWord(w) || (w && /[a-z]s$/.test(w) ? subtypeWord(w.slice(0, -1)) || (/ves$/.test(w) ? subtypeWord(w.slice(0, -3) + 'f') : /ies$/.test(w) ? subtypeWord(w.slice(0, -3) + 'y') : null) : null);   // "Cats", "Elves", "Allies"
      const q1 = w => (TYPE_WORD(w) ? { types: [TYPE_WORD(w)] } : sw(w) ? { subtypes: [sw(w)] } : null);
      if (!sw(s.t[j])) return null;
      const list = [q1(s.t[j])]; j = reach(s, j + 1); let k = j;
      while (s.t[k] === ',' && q1(s.t[k + 1])) { list.push(q1(s.t[k + 1])); k += 2; }
      if (s.t[k] === ',' && s.t[k + 1] === 'or' && q1(s.t[k + 2])) { list.push(q1(s.t[k + 2])); k += 3; }
      else if (list.length === 1 && s.t[k] === 'or' && q1(s.t[k + 1])) { list.push(q1(s.t[k + 1])); k += 2; }
      else if (list.length > 1) return null;
      if (list.length > 1) { grp.anyOf = list; j = reach(s, k); }
      else { grp.subtypes = list[0].subtypes; const ty = TYPE_WORD(s.t[j]); if (ty) { grp.types = [ty]; j = reach(s, j + 1); } }
      if (s.t[j] === 'card' || s.t[j] === 'cards') return { v: grp, i: reach(s, j + 1), card: true };
      if (s.t[j] === 'spell' || s.t[j] === 'spells') return { v: grp, i: reach(s, j + 1), spell: true };
      if (s.t[j] === 'token' || s.t[j] === 'tokens') { grp.isToken = true; j = reach(s, j + 1); }
      return { v: grp, i: j };
    }
    j = reach(s, j + 1);
    // "instant or sorcery"; "instant and sorcery card" in "for each instant and sorcery card" means the same set of cards
    if ((s.t[j] === 'or' || (opts.and && s.t[j] === 'and')) && TYPE_WORD(s.t[j + 1])) { grp.anyType = [t1, TYPE_WORD(s.t[j + 1])]; j = reach(s, j + 2); }
    else if (s.t[j] === 'and' && s.t[j + 1] === 'or' && TYPE_WORD(s.t[j + 2])) { grp.anyType = [t1, TYPE_WORD(s.t[j + 2])]; j = reach(s, j + 3); }   // "artifacts and/or enchantments"
    else if (s.t[j] === ',' && TYPE_WORD(s.t[j + 1])) {   // "creature, enchantment, or planeswalker": any of them ("each artifact, creature, and enchantment" too)
      const list = [t1]; let k = j;
      while (s.t[k] === ',' && TYPE_WORD(s.t[k + 1])) { list.push(TYPE_WORD(s.t[k + 1])); k += 2; }
      if (s.t[k] === ',' && (s.t[k + 1] === 'or' || (opts.each && s.t[k + 1] === 'and')) && TYPE_WORD(s.t[k + 2])) { list.push(TYPE_WORD(s.t[k + 2])); grp.anyType = list; j = reach(s, k + 3); }
      else {   // "artifact, enchantment, or nonbasic land": the last one has a quality of its own
        const last = s.t[k] === ',' && s.t[k + 1] === 'or' && !Object.keys(grp).length ? typeGroup(s, k + 2) : null;
        if (last && last.v.types && !last.card && !last.spell && !last.permanent) { grp.anyOf = list.map(t => ({ types: [t] })).concat(last.v); j = last.i; } else grp.types = [t1];
      }
    }
    else grp.types = [t1];
    if (s.t[j] === 'spell' || s.t[j] === 'spells') return { v: grp, i: reach(s, j + 1), spell: true };
    if (s.t[j] === 'token' || s.t[j] === 'tokens') { grp.isToken = true; j = reach(s, j + 1); }   // "creature tokens you control"
    return { v: grp, i: j };
  }
  const allPermanentTypes = grp => [].concat(grp.types || [], grp.anyType || [], ...(grp.anyOf || []).map(x => x.types || [])).every(t => E.PERMANENT_TYPES.includes(t));

  // "your opponents control" / "you control" / "an opponent controls", then what else is asked of them ("with power 3 or less", "with flying", "of the chosen type")
  function controlled(s, i, grp) {
    let j, out = Object.assign({}, grp), k = qualities(s, i, out);
    if ((j = words(s, k, 'your opponents control')) >= 0 || (j = words(s, k, 'an opponent controls')) >= 0 || (j = words(s, k, 'you don\'t control')) >= 0) { out.controller = 'opponent'; k = j; }
    else if ((j = words(s, k, 'you control')) >= 0) { out.controller = 'you'; k = j; }
    else if ((j = words(s, k, 'you own')) >= 0) { out.owner = 'you'; k = j; }   // 108.3
    else if (s.lastPlayer != null && !out.controllerIs && ((j = words(s, k, 'that player controls')) >= 0 || (s.they && (j = words(s, k, 'they control')) >= 0))) { out.controllerIs = s.lastPlayer; k = j; }
    else if ((j = words(s, k, 'on the battlefield')) >= 0) k = j;   // a permanent is on the battlefield anyway (110.1)
    return { v: out, i: qualities(s, k, out) };
  }
  // "with power 3 or less", "with toughness 4 or greater", "with flying", "without flying", "with a +1/+1 counter on it", "of the chosen type". Adds to grp; returns where it stopped.
  function qualities(s, i, grp) {
    const own = Object.assign({}, grp), k = qualities1(s, i, grp), added = ['keyword', 'powerMin', 'powerMax', 'toughnessMin', 'toughnessMax', 'not'].filter(x => grp[x] !== own[x]);
    // "artifact, enchantment, or creature with flying": the flying is asked of the creature only
    if (added.length && Array.isArray(grp.anyType) && grp.anyType.length > 1) {
      const list = grp.anyType; if (list[list.length - 1] !== 'creature' || grp.anyOf) { for (const x of Object.keys(grp)) delete grp[x]; Object.assign(grp, own); return i; }
      const last = { types: ['creature'] }; for (const x of added) { last[x] = grp[x]; if (own[x] === undefined) delete grp[x]; else grp[x] = own[x]; } delete grp.anyType; grp.anyOf = list.slice(0, -1).map(t => ({ types: [t] })).concat(last);
    }
    return k;
  }
  function qualities1(s, i, grp) {
    let k = i;
    for (;;) {
      let j, hit = false;
      for (const [w, key] of [['with power', 'power'], ['with toughness', 'toughness']]) if ((j = words(s, k, w)) >= 0) {
        const n = number(s, j); if (!n || typeof n.v !== 'number') continue;
        const less = words(s, n.i, 'or less'), more = words(s, n.i, 'or greater');
        if (less >= 0 && grp[key + 'Max'] == null) { grp[key + 'Max'] = n.v; k = less; hit = true; } else if (more >= 0 && grp[key + 'Min'] == null) { grp[key + 'Min'] = n.v; k = more; hit = true; }
      }
      if (hit) continue;
      if ((j = words(s, k, 'of the chosen type')) >= 0 && !grp.chosenType) { grp.chosenType = true; k = j; continue; }
      if (((j = words(s, k, 'with a')) >= 0 || (j = words(s, k, 'with an')) >= 0) && !grp.hasCounter) { const kind = counterKind(s.t[j]), e = kind ? Math.max(words(s, j + 1, 'counter on it'), words(s, j + 1, 'counter on them')) : -1; if (e >= 0) { grp.hasCounter = kind; k = e; continue; } }
      if ((j = words(s, k, 'with')) >= 0 && !grp.keyword) { const w = E.KEYWORDS.find(x => x !== 'delve' && words(s, j, x) >= 0), e = w ? words(s, j, w) : -1; if (e >= 0 && s.t[e] !== 'and' && s.t[e] !== ',' && s.t[e] !== 'or') { grp.keyword = w; k = e; continue; } }
      if ((j = words(s, k, 'without')) >= 0 && !grp.not) { const w = E.KEYWORDS.find(x => words(s, j, x) >= 0); if (w) { grp.not = { keyword: w }; k = words(s, j, w); continue; } }
      return k;
    }
  }

  // "a Mountain or Plains card", "an Island or a Swamp", "a Plains or an Island": land or other subtypes joined by "or" (205.3)
  function subtypeAlt(s, i) {
    const out = []; let j = i;
    for (;;) {
      if (s.t[j] === 'a' || s.t[j] === 'an') j = reach(s, j + 1);
      const st = subtypeWord(s.t[j]) || SUBTYPE_PLURAL[s.t[j]]; if (!st) return null;
      out.push(st); j = reach(s, j + 1);
      if (s.t[j] === 'or' && (subtypeWord(s.t[j + 1]) || s.t[j + 1] === 'a' || s.t[j + 1] === 'an')) { j = reach(s, j + 1); continue; }
      break;
    }
    return { v: { anySubtype: out }, i: j };
  }
  // A card a search looks for: "a basic land card", "a Mountain or Plains card", "an instant card" (701.23)
  // "a basic Plains card or a creature card with mana value 1 or less": either one
  function cardQuality(s, i) {
    const a = cardQuality1(s, i); if (!a || s.t[a.i] !== 'or' || !['a', 'an'].includes(s.t[a.i + 1])) return a;
    const b = cardQuality1(s, a.i + 1); return b ? { v: { anyOf: [a.v, b.v] }, i: reach(s, b.i) } : null;
  }
  function cardQuality1(s, i) {
    let j = words(s, i, 'a'); if (j < 0) j = words(s, i, 'an'); if (j < 0) return null;
    if (s.t[j] === 'card') return { v: {}, i: reach(s, j + 1) };   // any card
    const sa = subtypeAlt(s, j); if (sa) { const k = words(s, sa.i, 'card'); if (k >= 0) return { v: sa.v, i: k }; }
    const tg = typeGroup(s, j); if (!tg) return null;
    const k = tg.card ? tg.i : words(s, tg.i, 'card'); if (k < 0) return null;
    const b = words(s, k, 'with a basic land type'); if (b >= 0) return { v: Object.assign({}, tg.v, { anySubtype: Object.keys(E.BASIC_LAND_MANA) }), i: b };   // 305.6
    const mc = words(s, k, 'with mana cost');   // "with mana cost {0} or {1}"
    if (mc >= 0) { const costs = []; let e = mc; for (;;) { const m = manaSymbols(s, e); if (!m) return null; costs.push(m.v); e = m.i; if (s.t[e] !== 'or') break; e = reach(s, e + 1); } return { v: Object.assign({}, tg.v, { manaCosts: costs }), i: e }; }
    return mvSuffix(s, k, tg.v);
  }
  // "you control two or more other lands", "you control two or fewer other lands", "you control a basic land", "you control a Plains or an Island"
  function controlCond(s, i) {
    let j = words(s, i, 'you control'); if (j < 0) return null;
    const mine = words(s, j, 'your commander'); if (mine >= 0) return { v: { control: { group: { commander: true, owner: 'you' }, min: 1, max: null } }, i: mine };
    let min = 1, max = null, other = false;
    const n = number(s, j);
    if (n && typeof n.v === 'number' && s.t[n.i] === 'or' && (s.t[n.i + 1] === 'more' || s.t[n.i + 1] === 'fewer')) { if (s.t[n.i + 1] === 'more') min = n.v; else { min = 0; max = n.v; } j = reach(s, n.i + 2); }
    else if (s.t[j] !== 'a' && s.t[j] !== 'an') return null;
    let e = words(s, j, 'other'); if (e >= 0) { other = true; j = e; }
    let grp;
    const sa = (s.t[j] === 'a' || s.t[j] === 'an') ? subtypeAlt(s, j) : null;
    if (sa) { grp = Object.assign({ types: ['land'] }, sa.v); j = sa.i; if (grp.anySubtype.some(t => !E.LAND_TYPES.includes(t))) delete grp.types; }
    else { if (s.t[j] === 'a' || s.t[j] === 'an') j = reach(s, j + 1); const tg = typeGroup(s, j); if (!tg || tg.card) return null; grp = tg.v; j = qualities(s, tg.i, grp); }
    if (other) grp.other = true;
    return { v: { control: { group: grp, min, max } }, i: j };
  }

  // "it's your first, second, or third turn of the game": the player's first N turns, and it is their turn
  function turnCond(s, i) {
    let j = words(s, i, 'it\'s your'); if (j < 0) return null;
    const ORD = ['first', 'second', 'third', 'fourth', 'fifth'], seen = [];
    for (;;) {
      const k = ORD.indexOf(s.t[j]); if (k < 0) return null; seen.push(k + 1); j = reach(s, j + 1);
      if (s.t[j] === ',') j = reach(s, j + 1);
      if (s.t[j] === 'or') { j = reach(s, j + 1); continue; }
      if (ORD.includes(s.t[j])) continue;
      break;
    }
    j = words(s, j, 'turn of the game'); if (j < 0) return null;
    if (seen.some((n, k) => n !== k + 1)) return null;
    return { v: { yourTurnMax: seen.length }, i: j };
  }

  // "with mana value 2", "with mana value 4 or greater", "with mana value X or less" (202.3)
  function mvSuffix(s, i, grp) {
    let j = words(s, i, 'with mana value less than or equal to');   // an amount worked out as it resolves
    if (j >= 0) { const q = quantity(s, j); return q ? { v: Object.assign({}, grp, { manaValueMax: q.v }), i: q.i } : null; }
    j = words(s, i, 'with mana value equal to'); if (j >= 0) { const q = quantity(s, j); return q ? { v: Object.assign({}, grp, { manaValueEq: q.v }), i: q.i } : null; }
    j = words(s, i, 'with mana value'); if (j < 0) return { v: grp, i };
    const n = number(s, j); if (!n) return null; j = n.i; const out = Object.assign({}, grp);
    if (words(s, j, 'or greater') >= 0) { out.manaValueMin = n.v; j = words(s, j, 'or greater'); }
    else if (words(s, j, 'or less') >= 0) { out.manaValueMax = n.v; j = words(s, j, 'or less'); }
    else out.manaValueEq = n.v;
    return { v: out, i: j };
  }
  // "each artifact with mana value X or less", "each creature you control" (a group, not targets)
  function eachGroup(s, i) {
    let j = words(s, i, 'each'); if (j < 0) return null;
    const other = s.t[j] === 'other'; if (other) j = reach(s, j + 1);   // "each other creature you control": not the source
    const tg = typeGroup(s, j, { each: true }); if (!tg || tg.card || tg.spell) return null;
    const tp = words(s, tg.i, 'target player controls'); if (tp >= 0) return { v: { all: Object.assign({}, tg.v, { controllerIs: newTarget(s, { kind: 'player' }) }) }, i: tp };   // "each creature target player controls"
    const c = controlled(s, tg.i, tg.v);
    const m = mvSuffix(s, c.i, c.v); if (!m) return null;
    return { v: { all: other ? Object.assign({}, m.v, { other: true }) : m.v }, i: m.i };
  }

  // ---------- object and player phrases ----------
  // Returns { v: reference, i, kind: 'obj'|'player' } and remembers it for later "it", "its", "that player".
  // What "that creature" is. After cards were milled, looked at or revealed, a permanent's noun means the permanent chosen before ("Choose target creature. Mill four cards, then that creature gets -1/-1").
  function thatOne(s, noun) {
    if (/^cards?$/.test(noun) && s.lastObj === 'self' && s.lastCard) return s.lastCard;   // "exile the top card ... ~ gets +X/+0, where X is that card's mana value"
    if (!/^cards?$/.test(noun) && s.trigObj && (s.lastObj == null || s.lastObj === 'self')) return s.trigObj;   // a card never calls itself "that creature"
    if (!/^cards?$/.test(noun) && s.lastObj === 'self') return null;
    const b = s.lastObj && s.lastObj.bound; if (/^cards?$/.test(noun) || (b !== 'milled' && b !== 'looked')) return s.lastObj;
    const t = s.specs.filter(x => ['permanent', 'any'].includes(x.filter.kind)).pop(); return t ? { target: t.id } : b === 'milled' ? null : s.lastObj;
  }
  function objectRef(s, i) {
    let j, k = i, min = 1, max = 1, other = false, counted = false;
    if ((j = words(s, k, 'up to')) >= 0) { const tm = words(s, j, 'that many'), n = tm >= 0 ? (s.thatMany ? { v: s.thatMany, i: tm } : null) : number(s, j); if (!n) return null; min = 0; max = n.v; k = n.i; counted = true; }
    if (!counted) {   // "two target creatures", "one or two target creatures", "any number of target creatures" (115.1)
      const n = number(s, k), any = words(s, k, 'any number of'), two = words(s, k, 'one or two'), at = x => s.t[x] === 'target' || (s.t[x] === 'other' && s.t[x + 1] === 'target');
      if (any >= 0 && at(any)) { min = 0; max = 99; k = any; counted = true; } else if (two >= 0 && at(two)) { max = 2; k = two; counted = true; }
      else if (n && typeof n.v === 'number' && n.v > 1 && at(n.i)) { min = max = n.v; k = n.i; counted = true; }
    }
    if ((j = words(s, k, 'another')) >= 0) { other = true; k = j; }
    else if ((j = words(s, k, 'other')) >= 0) { other = true; k = j; }
    if ((j = words(s, k, 'any target')) >= 0 && !other) return { v: newTarget(s, { kind: 'any' }, min, max), i: j, kind: 'obj' };
    if (!other && s.t[k] === 'target') {   // "target instant spell, sorcery spell, or triggered ability", "target triggered ability or colorless spell"
      const k0 = save(s), spells = [], abil = []; let e = reach(s, k + 1), good = false;
      for (;;) {
        const w = words(s, e, 'triggered ability'), w2 = words(s, e, 'activated ability'), w3 = words(s, e, 'activated or triggered ability');
        if (w3 >= 0) { abil.push('activated', 'triggered'); e = w3; } else if (w2 >= 0) { abil.push('activated'); e = w2; } else if (w >= 0) { abil.push('triggered'); e = w; } else if (s.t[e] === 'spell' && (s.t[e + 1] === ',' || s.t[e + 1] === 'or')) { spells.push({}); e = reach(s, e + 1); } else { const tg = typeGroup(s, e); if (!tg || !tg.spell) break; spells.push(tg.v); e = tg.i; }
        good = true;
        if (s.t[e] === ',' && s.t[e + 1] === 'or') { e = reach(s, e + 2); good = false; continue; }
        if ((s.t[e] === ',' || s.t[e] === 'or') && (words(s, e + 1, 'triggered ability') >= 0 || words(s, e + 1, 'activated ability') >= 0 || (typeGroup(s, e + 1) || {}).spell)) { e = reach(s, e + 1); good = false; continue; }
        break;
      }
      if (good && abil.length) return { v: newTarget(s, Object.assign({ kind: 'stack', ability: abil }, spells.length ? { spells: { anyOf: spells } } : {}), min, max), i: e, kind: 'obj' };
      if (good && spells.length > 1) return { v: newTarget(s, { kind: 'spell', group: { anyOf: spells } }, min, max), i: e, kind: 'obj' };   // "target creature spell or planeswalker spell"
      restore(s, k0);
    }
    // "target spell or nonland permanent an opponent controls": one target phrase, so the opponent controls it whichever it is
    if ((j = words(s, k, 'target spell or')) >= 0 && !other) { const tg = typeGroup(s, j); if (tg && tg.permanent && JSON.stringify(tg.v) === '{"notTypes":["land"]}') { const c = controlled(s, tg.i, tg.v); return { v: newTarget(s, { kind: 'spellOrPermanent', group: c.v }, min, max), i: c.i, kind: 'obj' }; } }
    if ((j = words(s, k, 'target spell or permanent')) >= 0 && !other) return { v: newTarget(s, { kind: 'spellOrPermanent' }, min, max), i: j, kind: 'obj' };
    if ((j = words(s, k, 'target spell')) >= 0 && !other && !(s.t[j] === 'or' && s.t[j + 1] === 'ability')) { const m = mvSuffix(s, j, {}); if (!m) return null; return { v: newTarget(s, Object.assign({ kind: 'spell' }, Object.keys(m.v).length ? { group: m.v } : {}), min, max), i: m.i, kind: 'obj' }; }
    if ((j = words(s, k, 'target spell or ability')) >= 0 && !other) return { v: newTarget(s, { kind: 'stack', ability: ['activated', 'triggered'], spells: {} }, min, max), i: j, kind: 'obj' };
    if ((j = words(s, k, 'target player or planeswalker')) >= 0 && !other) return { v: newTarget(s, { kind: 'playerOrPlaneswalker' }, min, max), i: j, kind: 'obj' };
    if ((j = words(s, k, 'target opponent or planeswalker')) >= 0 && !other) return { v: newTarget(s, { kind: 'playerOrPlaneswalker', opponent: true }, min, max), i: j, kind: 'obj' };
    if ((j = words(s, k, 'target player')) >= 0 && !other) return { v: newTarget(s, { kind: 'player' }, min, max), i: j, kind: 'player' };
    if ((j = words(s, k, 'target opponent')) >= 0 && !other) return { v: newTarget(s, { kind: 'player', opponent: true }, min, max), i: j, kind: 'player' };
    if ((j = words(s, k, 'target')) >= 0) {
      const tg = typeGroup(s, j) || (s.t[j] === 'card' || s.t[j] === 'cards' ? { v: {}, i: reach(s, j + 1), card: true } : null);   // "target card in a graveyard"
      if (tg && tg.spell) { const y = words(s, tg.i, 'you don\'t control'), m = y >= 0 ? { v: Object.assign({}, tg.v, { controller: 'opponent' }), i: y } : mvSuffix(s, tg.i, tg.v); if (!m || other) return null; return { v: newTarget(s, { kind: 'spell', group: m.v }, min, max), i: m.i, kind: 'obj' }; }   // "target noncreature spell"
      if (tg && (tg.card || s.t[tg.i] === 'card' || (counted && s.t[tg.i] === 'cards'))) {   // "target instant or sorcery card in your graveyard"
        let e = tg.card ? tg.i : reach(s, tg.i + 1), owner = null, m;
        { const mv = mvSuffix(s, e, tg.v); if (!mv) return null; tg.v = mv.v; e = mv.i; }   // "target creature card with mana value 3 or less from your graveyard"
        if ((m = words(s, e, 'in your graveyard')) >= 0 || (m = words(s, e, 'from your graveyard')) >= 0) owner = 'you';
        else if ((m = words(s, e, 'in an opponent\'s graveyard')) >= 0 || (m = words(s, e, 'from an opponent\'s graveyard')) >= 0) owner = 'opponent';
        else if ((m = words(s, e, 'in a graveyard')) < 0 && (m = words(s, e, 'from a graveyard')) < 0 && (m = words(s, e, 'from graveyards')) < 0) return null;
        const but = words(s, m, 'other than a basic land card'); if (but >= 0) { m = but; tg.v = Object.assign({}, tg.v, { not: { types: ['land'], supertypes: ['basic'] } }); }
        return { v: newTarget(s, { kind: 'card', zone: 'graveyard', owner, group: Object.assign(other ? { other: true } : {}, tg.v) }, min, max), i: m, kind: 'obj' };
      }
      if (tg && (tg.permanent || allPermanentTypes(tg.v))) { const tp = s.lastPlayer != null ? words(s, tg.i, 'that player controls') : -1, c = tp >= 0 ? { v: Object.assign({}, tg.v, { controllerIs: s.lastPlayer }), i: tp } : controlled(s, tg.i, tg.v), m = mvSuffix(s, c.i, c.v); if (!m) return null; if (other) m.v.other = true; const t = newTarget(s, { kind: 'permanent', group: m.v }, min, max); if (m.v.controller === 'opponent') s.lastPlayer = { controllerOf: t }; return { v: t, i: m.i, kind: 'obj' }; }   // "an opponent controls. That player ..."
      return null;
    }
    if (counted || other) return null;
    for (const w of ['the chosen cards', 'the chosen card', 'the chosen creatures', 'the chosen creature', 'the chosen permanents', 'the chosen permanent']) if (s.chose && (j = words(s, i, w)) >= 0) return { v: s.chose, i: j, kind: 'obj' };
    if ((j = words(s, i, 'that spell')) >= 0 && (s.thatSpell || s.lastObj)) return { v: s.thatSpell || s.lastObj, i: j, kind: 'obj' };
    if ((j = words(s, i, 'enchanted')) >= 0 || (j = words(s, i, 'equipped')) >= 0) { if (s.t[j] === 'permanent' || TYPE_WORD(s.t[j]) || subtypeWord(s.t[j])) return { v: 'host', i: reach(s, j + 1), kind: 'obj' }; return null; }   // what the source is attached to (303.4b, 301.5a)
    if ((s.lastObj || s.trigObj) && (s.t[i] === 'that' || s.t[i] === 'those')) { const w = s.t[i + 1], many = s.t[i] === 'those', one = TYPE_WORD(w) || (['permanent', 'card', 'creature', 'token'].includes((w || '').replace(/s$/, '')) ? w : null); const o = one && many === /s$/.test(w) ? thatOne(s, w) : null; if (o) return { v: o, i: reach(s, i + 2), kind: 'obj' }; if (one) return null; }   // "that land", "those cards"
    if (s.t[i] === 'it' && s.t[i - 1] === 'and' && s.t[i - 2] === '~') return { v: 'self', i: reach(s, i + 1), kind: 'obj' };   // "sacrifice ~ and it deals 3 damage"
    for (const w of ['that creature', 'that card', 'that permanent', 'it', 'them']) if ((j = words(s, i, w)) >= 0 && s.lastObj) return { v: s.lastObj, i: j, kind: 'obj' };
    if ((j = words(s, i, '~')) >= 0 || (j = words(s, i, 'him')) >= 0 || (j = words(s, i, 'her')) >= 0) return { v: 'self', i: j, kind: 'obj' };   // a card speaks of itself as "him" or "her"
    return null;
  }
  function playerRef(s, i) {
    let j;
    if ((j = words(s, i, 'you')) >= 0) return { v: 'you', i: j };
    if ((j = words(s, i, 'that player')) >= 0 && s.lastPlayer) return { v: s.lastPlayer, i: j };
    if ((j = words(s, i, 'that spell\'s controller')) >= 0 && (s.thatSpell || s.lastObj)) return { v: { controllerOf: s.thatSpell || s.lastObj }, i: j };
    for (const w of ['creature', 'permanent']) if ((j = words(s, i, 'that ' + w + '\'s controller')) >= 0) { const o = thatOne(s, w); if (o) return { v: { controllerOf: o }, i: j }; }
    if ((j = words(s, i, 'its controller')) >= 0 && s.lastObj) return { v: { controllerOf: s.lastObj }, i: j };
    if (s.t[i] === 'that' && s.lastObj && /^[a-z]+'s$/.test(s.t[i + 1] || '') && TYPE_WORD(s.t[i + 1].slice(0, -2)) && (j = words(s, i + 2, 'controller')) >= 0) return { v: { controllerOf: s.lastObj }, i: j };   // "that land's controller"
    if (((j = words(s, i, 'its owner')) >= 0 || (j = words(s, i, 'that card\'s owner')) >= 0 || (j = words(s, i, 'that creature\'s owner')) >= 0) && s.lastObj) return { v: { ownerOf: s.lastObj }, i: j };
    if ((j = words(s, i, 'they')) >= 0 && s.lastPlayer && s.lastPlayer !== 'you') return { v: s.lastPlayer, i: j, they: true };   // "an opponent draws a card, they lose 2 life"
    if ((j = words(s, i, 'the player')) >= 0 && s.lastPlayer && s.lastPlayer !== 'you') return { v: s.lastPlayer, i: j };
    if ((j = words(s, i, 'defending player')) >= 0) return { v: 'defendingPlayer', i: j };
    if ((j = words(s, i, 'each other player')) >= 0) return { v: 'each opponent', i: j };
    if ((j = words(s, i, 'each opponent')) >= 0) return { v: 'each opponent', i: j };
    if ((j = words(s, i, 'each player')) >= 0) return { v: 'each player', i: j };
    const o = objectRef(s, i); if (o && o.kind === 'player') return { v: o.v, i: o.i };
    return null;
  }
  // "your library", "that player's library", "target player's library"
  function possessive(s, i) {
    let j;
    if ((j = words(s, i, 'your')) >= 0) return { v: 'you', i: j };
    if ((j = words(s, i, 'that player\'s')) >= 0 && s.lastPlayer) return { v: s.lastPlayer, i: j };
    if ((j = words(s, i, 'any number of target players\'')) >= 0) return { v: newTarget(s, { kind: 'player' }, 0, 99), i: j, plural: true };
    if ((j = words(s, i, 'target opponent\'s')) >= 0) return { v: newTarget(s, { kind: 'player', opponent: true }), i: j };
    if ((j = words(s, i, 'target player\'s')) >= 0) return { v: newTarget(s, { kind: 'player' }), i: j };
    return null;
  }
  // "all creatures your opponents control", "all other creatures", "all creatures with mana value 3 or less"
  function allGroup(s, i) {
    let j = words(s, i, 'all'); if (j < 0) return null;
    const other = s.t[j] === 'other'; if (other) j = reach(s, j + 1);
    const tg = typeGroup(s, j, { and: true, each: true }); if (!tg || tg.card || tg.spell) return null;
    const c = controlled(s, tg.i, tg.v), m = mvSuffix(s, c.i, c.v); if (!m) return null;
    return { v: { all: other ? Object.assign({}, m.v, { other: true }) : m.v }, i: m.i };
  }

  // ---------- quantities ----------
  function quantity(s, i) { for (const f of MORE.quantity) { const k = save(s), r = f(s, i); if (r) return r; restore(s, k); } return quantity0(s, i); }
  // What other files add to the grammar (72-wordings.js): tried first, in the order they were added.
  const MORE = { given: [], quantity: [], condition: [], trigger: [], keyword: [], cost: [], less: [], clause: [], finish: [] };
  function quantity0(s, i) {
    let j;
    if ((j = words(s, i, 'twice')) >= 0) { const q = quantity(s, j); return q ? { v: { twice: q.v }, i: q.i } : null; }
    if ((j = words(s, i, 'its power')) >= 0 && s.lastObj) return { v: { powerOf: s.lastObj }, i: j };
    if ((j = words(s, i, 'that spell\'s mana value')) >= 0 && (s.thatSpell || s.lastObj)) return { v: { manaValueOf: s.thatSpell || s.lastObj }, i: j };
    if ((j = words(s, i, 'the number of card types among cards in all graveyards')) >= 0) return { v: { cardTypesInGraveyards: true }, i: j };
    if ((j = words(s, i, 'the number of card types among cards in your graveyard')) >= 0) return { v: { graveyardTypes: true }, i: j };
    if ((j = words(s, i, 'the number of cards in your hand')) >= 0) return { v: { handSize: true }, i: j };
    if ((j = words(s, i, 'the number of permanents you\'ve sacrificed this turn')) >= 0) return { v: { sacrificed: true }, i: j };
    if ((j = words(s, i, 'the number of cards in your library')) >= 0) return { v: { librarySize: 'you' }, i: j };
    if ((j = words(s, i, 'your devotion to')) >= 0) { const c = E.COLOR_WORDS[s.t[j]]; if (c) return { v: { devotion: [c] }, i: reach(s, j + 1) }; }   // 700.5
    if ((j = words(s, i, 'that many')) >= 0 && s.thatMany) return { v: s.thatMany, i: j };
    if ((j = words(s, i, 'the amount of {e} paid this way')) >= 0) return { v: { energyPaid: true }, i: j };
    if ((j = words(s, i, 'the number of colors of mana spent to cast ~')) >= 0) return { v: { colorsSpent: true }, i: j };   // converge
    if ((j = words(s, i, 'x')) >= 0) return { v: { x: true }, i: j };
    if ((j = words(s, i, 'the number of')) >= 0) {   // "the number of lands you control"
      const tg = typeGroup(s, j);
      if (tg && !tg.card && !tg.spell && /s$/.test(s.t[tg.i - 1])) { const c = controlled(s, tg.i, tg.v); if (c.v.controller || c.v.controllerIs || words(s, c.i - 3, 'on the battlefield') >= 0) return { v: { count: { all: c.v } }, i: c.i }; }
    }
    if ((j = words(s, i, 'the number of')) >= 0) { const k = s.t[j]; const e = words(s, j + 1, 'counters on ~'); if (k && e >= 0) return { v: { countersOnSelf: k }, i: e }; }
    return null;
  }

  // ---------- counters ----------
  // 122.1: some kinds of counter carry rules of their own. The rules core carries out +1/+1 and -1/-1 (613.4c, 704.5q), loyalty (306, 606) and lore (715);
  // a counter with rules not built yet (keyword counters, shield, stun, finality, defense, hone, poison, rad, other +X/+Y) leaves the card unread.
  // A counter with no rules meaning of its own (charge, time, oil ...) is only counted.
  const COUNTERS_NOT_BUILT = ['shield', 'defense', 'hone', 'poison', 'rad', 'decayed', 'exalted', 'shadow', 'first', 'double'];
  const counterKind = w => (!w || COUNTERS_NOT_BUILT.includes(w) || (/^[+-]\d+\/[+-]\d+$/.test(w) && w !== '+1/+1' && w !== '-1/-1') || !/^([+-]\d+\/[+-]\d+|[a-z][a-z-]*)$/.test(w) ? null : w);

  // ---------- mana ----------
  function manaSymbols(s, i) { const out = []; let j = i; while (s.t[j] && /^\{([WUBRGC]|\d+|X|[WUBRG2]\/[WUBRG])\}$/i.test(s.t[j])) { out.push(s.t[j].slice(1, -1).toUpperCase()); j = reach(s, j + 1); } return out.length ? { v: out, i: j } : null; }

  // ---------- keywords (702) ----------
  // Keywords the rules core carries out so far. Any other keyword leaves the card unread.
  E.KEYWORDS = ['flying', 'reach', 'flash', 'haste', 'vigilance', 'trample', 'lifelink', 'deathtouch', 'first strike', 'double strike', 'defender', 'indestructible', 'hexproof', 'shroud', 'delve', 'prowess', 'menace', 'ascend'];
  // One keyword, with its cost or quality where it has one: "Dash {1}{R}", "Evoke—Exile a white card from your hand", "Enchant creature", "Flashback {2}{R}".
  function keywordPart(s, i) {
    for (const k of E.KEYWORDS) { const j = words(s, i, k); if (j >= 0) return { v: { kind: 'keyword', name: k }, i: j }; }
    { const r = first(s, i, MORE.keyword); if (r) return r; }
    let j;
    for (const k of ['dash', 'flashback', 'kicker', 'warp', 'replicate']) if ((j = words(s, i, k)) >= 0) { const m = manaSymbols(s, j); if (m) return { v: { kind: 'keyword', name: k, cost: { mana: m.v } }, i: m.i }; }   // kicker: 702.33
    // Ward (702.21a): "Whenever this permanent becomes the target of a spell or ability an opponent controls, counter it unless that player pays [cost]."
    if ((j = words(s, i, 'ward')) >= 0) { const m = manaSymbols(s, j); return m ? { v: { kind: 'triggered', name: 'ward', trigger: { on: 'becomesTarget', self: true, of: 'spellOrAbility', byOpponent: true }, effect: [{ t: 'unless', payer: 'eventPlayer', cost: { mana: m.v }, body: [{ t: 'counter', what: 'eventObject' }] }], targets: [] }, i: m.i } : null; }
    // "Protection from black and from red" (702.16g)
    if ((j = words(s, i, 'protection from')) >= 0) {
      const all = words(s, j, 'everything'); if (all >= 0) return { v: { kind: 'keyword', name: 'protection', from: 'everything' }, i: all };
      const colors = []; for (;;) { const c = E.COLOR_WORDS[s.t[j]]; if (!c) return null; colors.push(c); j = reach(s, j + 1); const e = words(s, j, 'and from'); if (e < 0) break; j = e; }
      return { v: { kind: 'keyword', name: 'protection', from: { colors } }, i: j };
    }
    if ((j = words(s, i, 'bestow')) >= 0) {   // 702.103
      if (s.t[j] === '—') j = reach(s, j + 1); const m = manaSymbols(s, j); if (!m) return null; const e = words(s, m.i, ', collect evidence'), n = e >= 0 ? number(s, e) : null; if (e >= 0 && (!n || typeof n.v !== 'number')) return null;
      return { v: { kind: 'keyword', name: 'bestow', cost: Object.assign({ mana: m.v }, n ? { evidence: n.v } : {}) }, i: n ? n.i : m.i };
    }
    // Equip (702.6a): "[Cost]: Attach this permanent to target creature you control. Activate only as a sorcery."
    if ((j = words(s, i, 'equip')) >= 0) { const m = manaSymbols(s, j); return m ? { v: { kind: 'activated', name: 'equip', cost: { tap: false, mana: m.v }, sorcery: true, effect: [{ t: 'attach', what: 'self', to: { target: 't1' } }], targets: [{ id: 't1', filter: { kind: 'permanent', group: { types: ['creature'], controller: 'you' } }, min: 1, max: 1 }], mana: false }, i: m.i } : null; }
    if ((j = words(s, i, 'fuse')) >= 0) return { v: { kind: 'keyword', name: 'fuse' }, i: j };   // 702.102
    if ((j = words(s, i, 'bargain')) >= 0) return { v: { kind: 'static', name: 'bargain', optionalCost: { sacrifice: { anyOf: [{ types: ['artifact'] }, { types: ['enchantment'] }, { isToken: true }] } } }, i: j };   // 702.166
    if ((j = words(s, i, 'web-slinging')) >= 0) { const m = manaSymbols(s, j); return m ? { v: { kind: 'keyword', name: 'web-slinging', cost: { mana: m.v, returnTapped: true } }, i: m.i } : null; }   // 702.188
    if ((j = words(s, i, 'escape —')) >= 0) {   // 702.139
      const m = manaSymbols(s, j); let e = m ? words(s, m.i, ', exile') : -1; if (e < 0) return null;
      const any = words(s, e, 'any number of other cards from your graveyard with'); let n = number(s, any >= 0 ? any : e); if (!n || typeof n.v !== 'number') return null;
      e = words(s, n.i, any >= 0 ? 'or more card types among them' : 'other cards from your graveyard'); if (e < 0) return null;
      return { v: { kind: 'keyword', name: 'escape', cost: { mana: m.v, escape: any >= 0 ? { types: n.v } : { n: n.v } } }, i: e };
    }
    if ((j = words(s, i, 'sunburst')) >= 0) return { v: { kind: 'static', name: 'sunburst', entersWith: { kind: 'sunburst', n: { colorsSpent: true } } }, i: j };   // 702.44
    if ((j = words(s, i, 'mobilize')) >= 0) {   // 702.181a: tapped and attacking 1/1 red Warriors, sacrificed at the beginning of the next end step
      const n = number(s, j); if (!n || typeof n.v !== 'number') return null;
      return { v: { kind: 'triggered', name: 'mobilize', trigger: { on: 'attacks', self: true }, targets: [], effect: [{ t: 'createToken', n: n.v, tapped: true, attacking: true, bind: 'created', token: E.tokenDef({ types: ['creature'], subtypes: ['Warrior'], colors: ['R'], power: 1, toughness: 1, abilities: [] }) },
        { t: 'delayed', trigger: { on: 'step', step: 'end' }, body: [{ t: 'sacrifice', what: { bound: 'created' } }] }] }, i: n.i };
    }
    if ((j = words(s, i, 'improvise')) >= 0) return { v: { kind: 'keyword', name: 'improvise' }, i: j };   // 702.126
    for (const ty of Object.keys(E.BASIC_LAND_MANA)) if ((j = words(s, i, ty.toLowerCase() + 'walk')) >= 0) return { v: { kind: 'keyword', name: 'landwalk', landType: ty }, i: j };   // 702.14
    if ((j = words(s, i, 'affinity for')) >= 0) { const tg = typeGroup(s, j); return tg && !tg.card && !tg.spell ? { v: { kind: 'static', costLess: { n: 1, times: { count: { all: Object.assign({}, tg.v, { controller: 'you' }) } } }, name: 'affinity' }, i: tg.i } : null; }   // 702.41
    if ((j = words(s, i, 'cycling')) >= 0) {   // 702.29a: "[Cost], Discard this card: Draw a card.", from your hand
      let c = null; const m = manaSymbols(s, j); if (m) c = { cost: { mana: m.v }, i: m.i };
      else { const e = words(s, j, '— pay'), n = e >= 0 ? number(s, e) : null, l = n && typeof n.v === 'number' ? words(s, n.i, 'life') : -1; if (l >= 0) c = { cost: { mana: null, life: n.v }, i: l }; }
      return c ? { v: { kind: 'activated', name: 'cycling', zone: 'hand', cost: Object.assign({ tap: false, discardSelf: true }, c.cost), effect: [{ t: 'draw', who: 'you', n: 1 }], targets: [], mana: false }, i: c.i } : null;
    }
    if ((j = words(s, i, 'rebound')) >= 0) return { v: { kind: 'keyword', name: 'rebound' }, i: j };   // 702.88
    if ((j = words(s, i, 'evoke')) >= 0) {   // 702.74a
      const m = manaSymbols(s, j); if (m) return { v: { kind: 'keyword', name: 'evoke', cost: { mana: m.v } }, i: m.i };
      let e = words(s, j, '— exile'); if (e < 0) return null;
      const n = number(s, e); if (!n || typeof n.v !== 'number') return null;
      const tg = typeGroup(s, n.i); if (!tg || !tg.card) return null;
      e = words(s, tg.i, 'from your hand'); if (e < 0) return null;
      return { v: { kind: 'keyword', name: 'evoke', cost: { mana: null, exileFromHand: { group: tg.v, n: n.v } } }, i: e };
    }
    if ((j = words(s, i, 'enchant')) >= 0) {   // 702.5a
      const pl = words(s, j, 'player'); if (pl >= 0) return { v: { kind: 'keyword', name: 'enchant', filter: { kind: 'player' } }, i: pl };
      const tg = typeGroup(s, j); if (!tg || tg.card || !(tg.permanent || allPermanentTypes(tg.v))) return null;
      const c = controlled(s, tg.i, tg.v);
      return { v: { kind: 'keyword', name: 'enchant', filter: { kind: 'permanent', group: c.v } }, i: c.i };
    }
    return null;
  }
  function keywordLine(tokens) {
    const s = S(tokens), out = []; let j = 0;
    for (;;) {
      const k = keywordPart(s, j); if (!k) return null;
      out.push(k.v); j = k.i;
      if (s.t[j] === ',') { j++; continue; }
      if (s.t[j] === '.') j++;
      break;
    }
    return j === tokens.length ? out : null;
  }
  // "haste", "flying and trample", "haste, trample" after "has" / "it has" / "with"
  function keywordList(s, i) {
    const out = []; let j = i;
    for (;;) {
      let hit = null; for (const k of E.KEYWORDS) { const e = words(s, j, k); if (e >= 0) { hit = { k, e }; break; } }
      if (!hit) { const x = first(s, j, MORE.given); if (x) { out.push(x.v); j = x.i; if (s.t[j] === ',' && s.t[j + 1] === 'and') { j = reach(s, j + 2); continue; } if (s.t[j] === 'and' && keywordList(Object.assign({}, s, { specs: [] }), j + 1)) { j = reach(s, j + 1); continue; } } break; }
      if (hit.k === 'delve') break;
      out.push({ kind: 'keyword', name: hit.k }); j = hit.e;
      if (s.t[j] === ',' && s.t[j + 1] !== 'then') { j = reach(s, j + 1); if (s.t[j] === 'and') j = reach(s, j + 1); continue; }
      if (s.t[j] === 'and') { const e = j + 1; if (E.KEYWORDS.some(k => words(Object.assign({}, s), e, k) >= 0) || first(Object.assign({}, s, { specs: [] }), e, MORE.given)) { j = reach(s, e); continue; } }
      break;
    }
    return out.length ? { v: out, i: j } : null;
  }
  // A quoted ability that something gains or a token has: "When this creature becomes the target of a spell or ability, sacrifice it."
  function quoted(s, i) {
    if (s.t[i] !== '"' && s.t[i] !== '\'') return null;   // a quote inside a quote uses single marks
    const end = s.t.indexOf(s.t[i], i + 1); if (end < 0) return null;
    const inner = s.t.slice(i + 1, end), r = lineAbility(inner, false);
    if (!r.ability) return null;
    reach(s, end + 1);
    return { v: r.ability, i: end + 1 };
  }

  // "a 2/2 red Goblin Shaman creature token", "a Treasure token", "two 1/1 white Soldier creature tokens with flying"
  function tokenDesc(s, i) {
    let j = i, pt = null; const colors = [], sub = [], types = [];
    // predefined tokens (111.10)
    if (s.t[j] && /^[a-z]+$/.test(s.t[j]) && (s.t[j + 1] === 'token' || s.t[j + 1] === 'tokens')) { const def = E.predefinedToken(cap(s.t[j])); if (def) return { v: def, i: reach(s, j + 2) }; }
    if (s.t[j] && /^\d+\/\d+$/.test(s.t[j])) { pt = s.t[j].split('/').map(Number); j = reach(s, j + 1); }
    for (;;) { const w = s.t[j]; if (E.COLOR_WORDS[w]) { colors.push(E.COLOR_WORDS[w]); j = reach(s, j + 1); continue; } if (w === 'and' && E.COLOR_WORDS[s.t[j + 1]]) { j = reach(s, j + 1); continue; } if (w === 'colorless') { j = reach(s, j + 1); continue; } break; }
    while (subtypeWord(s.t[j])) { sub.push(subtypeWord(s.t[j])); j = reach(s, j + 1); }
    while (TYPE_WORD(s.t[j]) && E.PERMANENT_TYPES.includes(TYPE_WORD(s.t[j]))) { types.push(TYPE_WORD(s.t[j])); j = reach(s, j + 1); }
    if (!types.length || (s.t[j] !== 'token' && s.t[j] !== 'tokens')) return null;
    j = reach(s, j + 1);
    if (types.includes('creature') !== !!pt) return null;   // a creature token has power and toughness; a noncreature one doesn't
    const abilities = [];
    let w = words(s, j, 'with');
    if (w >= 0) {
      const q = quoted(s, w), ch = words(s, w, 'changeling');
      if (q) { abilities.push(q.v); j = q.i; }
      else if (ch >= 0) { abilities.push({ kind: 'static', name: 'changeling', cda: true, layers: [{ layer: '4', self: true, op: { allCreatureTypes: true } }] }); j = ch; }   // 702.73a, a token's own (604.3)
      else { const kl = keywordList(s, w); if (!kl) return null; abilities.push(...kl.v); j = kl.i; }
    }
    return { v: E.tokenDef({ types, subtypes: sub, colors, power: pt ? pt[0] : null, toughness: pt ? pt[1] : null, abilities }), i: j };
  }

  // "a green Elk creature with base power and toughness 3/3" (205.1a), "an Illusion in addition to its other types" (205.1b)
  function becomesDesc(s, i) {
    let j = words(s, i, 'a'); if (j < 0) j = words(s, i, 'an'); if (j < 0) return null;
    const colors = [], sub = [], types = [], gains = []; let pt = null, e;
    if (/^\d+\/\d+$/.test(s.t[j] || '')) { pt = s.t[j].split('/').map(Number); j = reach(s, j + 1); }
    while (E.COLOR_WORDS[s.t[j]]) { colors.push(E.COLOR_WORDS[s.t[j]]); j = reach(s, j + 1); if (s.t[j] === 'and' && E.COLOR_WORDS[s.t[j + 1]]) j = reach(s, j + 1); }
    while (subtypeWord(s.t[j])) { sub.push(subtypeWord(s.t[j])); j = reach(s, j + 1); }
    while (TYPE_WORD(s.t[j])) { types.push(TYPE_WORD(s.t[j])); j = reach(s, j + 1); }
    if ((e = words(s, j, 'with base power and toughness')) >= 0 && s.t[e] && /^\d+\/\d+$/.test(s.t[e])) { pt = s.t[e].split('/').map(Number); j = reach(s, e + 1); }
    else if (pt && (e = words(s, j, 'with')) >= 0) { const q = quoted(s, e), kl = q ? null : keywordList(s, e); if (q) { gains.push(q.v); j = q.i; } else if (kl) { gains.push(...kl.v); j = kl.i; } else return null; }
    let addition = false;
    if ((e = words(s, j, 'in addition to its other types')) >= 0) { addition = true; j = e; }
    if (!types.length && !sub.length) return null;
    const layers = [];
    if (addition) { if (types.length) layers.push({ layer: '4', op: { addTypes: types } }); if (sub.length) layers.push({ layer: '4', op: { addSubtypes: sub } }); }
    // 205.1b: "becomes an artifact creature" keeps every earlier type and subtype; "[creature types] artifact creature" replaces only the creature types
    else if (types.length === 2 && types[0] === 'artifact' && types[1] === 'creature') layers.push({ layer: '4', op: Object.assign({ addTypes: types }, sub.length ? { setSubtypes: sub } : {}) });
    else { if (!types.length) return null; layers.push({ layer: '4', op: Object.assign({ setTypes: types }, sub.length ? { setSubtypes: sub } : {}) }); }   // 205.1a
    if (colors.length) layers.push({ layer: '5', op: { setColors: E.COLORS.filter(c => colors.includes(c)) } });
    if (gains.length) layers.push({ layer: '6', op: { addAbilities: gains } });
    if (pt) layers.push({ layer: '7b', op: { pt } });
    return { v: layers, i: j };
  }

  // Is that a card in your graveyard (so "to your hand" is its owner's hand)?
  const yoursInYard = (s, v) => { const t = v && v.target ? s.specs.find(x => x.id === v.target) : null; return !!t && t.filter.kind === 'card' && t.filter.zone === 'graveyard' && t.filter.owner === 'you'; };

  // ---------- clauses (one action each) ----------
  const CLAUSES = [
    // "~ deals 3 damage to any target" / "deals 2 damage divided as you choose among one or two targets" / "deals 2 damage to that spell's controller"
    (s, i) => {
      let j = words(s, i, '~ deals'); const it = j < 0; if (it) j = words(s, i, 'it deals'); if (j < 0) return null;
      const tm = words(s, j, 'that much'), n = tm >= 0 ? (s.thatMany ? { v: s.thatMany, i: tm } : null) : number(s, j); if (!n) return null;
      j = words(s, n.i, 'damage'); if (j < 0) return null;
      // "If ~ was kicked, it deals 4 damage instead.": the same source and the same target as the damage it replaces (614.1a)
      if (s.t[j] === 'instead' && s.lastDamage) return { v: [{ t: 'damage', n: n.v, to: s.lastDamage }], i: j };
      if (it && s.lastObj && s.lastObj !== 'self' && !s.insteadIt) return null;   // "it" is the source itself only when nothing else was named
      let k = words(s, j, 'divided as you choose among one or two targets');
      if (k >= 0) { const t = newTarget(s, { kind: 'any' }, 1, 2, { divide: n.v }); s.lastObj = t; s.lastDamage = null; return { v: [{ t: 'damage', n: n.v, to: t, divided: true }], i: k }; }
      k = words(s, j, 'to'); if (k < 0) return null;
      const all = eachGroup(s, k); if (all) { s.lastDamage = null; return { v: [{ t: 'damage', n: n.v, to: all.v }], i: all.i }; }   // "to each creature"
      const o = objectRef(s, k);
      if (o) { if (o.kind === 'obj') s.lastObj = o.v; else s.lastPlayer = o.v; s.lastDamage = o.v; return { v: [{ t: 'damage', n: n.v, to: o.v }], i: o.i }; }
      const p = playerRef(s, k); if (!p) return null; s.lastPlayer = p.v; s.lastDamage = p.v;
      return { v: [{ t: 'damage', n: n.v, to: p.v }], i: p.i };
    },
    // "~ deals damage equal to that spell's mana value to any target"
    (s, i) => {
      let j = words(s, i, '~ deals damage equal to'); if (j < 0) j = words(s, i, 'he deals damage equal to'); if (j < 0) j = words(s, i, 'she deals damage equal to'); if (j < 0) return null;
      const q = quantity(s, j); if (!q) return null; j = words(s, q.i, 'to'); if (j < 0) return null;
      const o = objectRef(s, j) || playerRef(s, j); if (!o) return null; if (o.kind === 'obj') s.lastObj = o.v; else s.lastPlayer = o.v; s.lastDamage = o.v;
      return { v: [{ t: 'damage', n: q.v, to: o.v }], i: o.i };
    },
    (s, i) => { const j = words(s, i, 'if a permanent dealt damage by ~ would die this turn , exile it instead'); return j < 0 ? null : { v: [{ t: 'ruleEffect', effect: { rule: 'exileIfDies' }, duration: 'eot' }], i: j }; },
    (s, i) => { let j = words(s, i, 'copy it for each time you\'ve cast your commander from the command zone this game'); return j < 0 || s.lastObj !== 'self' ? null : { v: [{ t: 'copySpell', what: 'self', times: { commanderCasts: true } }], i: j }; },
    (s, i) => { const j = words(s, i, 'put your commander into your hand from the command zone'); return j < 0 ? null : { v: [{ t: 'commanderToHand' }], i: j }; },
    (s, i) => { const j = words(s, i, 'copy ~'); return j < 0 ? null : { v: [{ t: 'copySpell', what: 'self' }], i: j }; },   // 707.10
    (s, i) => { const j = words(s, i, 'exile a card from an opponent\'s graveyard'); if (j < 0) return null; s.lastObj = { bound: 'named' }; return { v: [{ t: 'exileFromGraveyard', bind: 'named' }], i: j }; },
    // "Return up to two creature cards with total mana value 4 or less from your graveyard to the battlefield."
    (s, i) => {
      let j = words(s, i, 'return up to'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null;
      const tg = typeGroup(s, n.i); if (!tg) return null; j = tg.card ? tg.i : words(s, tg.i, 'cards'); if (j < 0 || (j = words(s, j, 'with total mana value')) < 0) return null;
      const t = number(s, j); if (!t || typeof t.v !== 'number') return null; j = words(s, t.i, 'or less from your graveyard to the battlefield'); if (j < 0) return null;
      return { v: [{ t: 'returnTotal', max: n.v, group: tg.v, total: t.v }], i: j };
    },
    // "It's still a land." (205.1b), about the change just made
    (s, i) => { const j = words(s, i, 'it\'s still a land'); return j < 0 ? null : { v: [{ t: '_stillLand' }], i: j }; },
    (s, i) => { const j = words(s, i, 'the next spell you cast this turn can\'t be countered'); return j < 0 ? null : { v: [{ t: 'playerEffect', who: 'you', effect: { nextSpellSafe: true }, duration: 'eot' }], i: j }; },
    (s, i) => { let j = words(s, i, 'choose a card name'), land = false; if (j < 0) { j = words(s, i, 'choose a land card name'); land = true; } return j < 0 ? null : { v: [{ t: 'chooseName', land }], i: j }; },   // 201.4
    (s, i) => { const o = objectRef(s, i); if (!o || o.kind !== 'obj') return null; const j = words(s, o.i, 'explores'); if (j < 0) return null; s.lastObj = o.v; return { v: [{ t: 'explore', what: o.v }], i: j }; },   // 701.44
    // "Look at target opponent's hand." "(You may) choose a nonland card from it." "That player exiles that card, then draws a card."
    (s, i) => { let j = words(s, i, 'look at'); if (j < 0) return null; const p = possessive(s, j); if (!p) return null; j = words(s, p.i, 'hand'); if (j < 0) return null; s.lastPlayer = p.v; s.revealed = 'hand'; return { v: [{ t: 'lookHand', who: p.v }], i: j }; },
    (s, i) => { let j = words(s, i, 'choose a'); if (j < 0 || s.revealed !== 'hand') return null; const tg = typeGroup(s, j); if (!tg || !tg.card) return null; j = words(s, tg.i, 'from it'); if (j < 0) return null; s.chosen = true; return { v: [{ t: 'chooseCard', chooser: 'you', fromHandOf: s.lastPlayer, group: tg.v, bind: 'chosen', setsDid: true }], i: j }; },
    (s, i) => { if (!s.chosen) return null; const p = playerRef(s, i); if (!p) return null; const j = words(s, p.i, 'exiles that card'); if (j < 0) return null; s.implied = p.v; return { v: [{ t: 'exile', what: { bound: 'chosen' } }], i: j }; },
    // "Search its owner's graveyard, hand, and library for any number of cards with the same name as that card and exile them. Then that player shuffles."
    (s, i) => { const j = words(s, i, 'search its owner\'s graveyard , hand , and library for any number of cards with ' + (words(s, i + 15, 'that name') >= 0 ? 'that name' : 'the same name as that card') + ' and exile them'); if (j < 0 || !s.lastObj) return null; s.lastPlayer = { ownerOf: s.lastObj }; return { v: [{ t: 'searchExile', like: s.lastObj }], i: j }; },
    (s, i) => { const p = playerRef(s, i); if (!p || p.v === 'you') return null; const j = words(s, p.i, 'shuffles'); if (j >= 0) s.implied = p.v; return j < 0 ? null : { v: [{ t: 'shuffle', who: p.v }], i: j }; },
    (s, i) => { const j = words(s, i, 'attach ~ to'); if (j < 0) return null; const o = objectRef(s, j); return o && o.kind === 'obj' ? { v: [{ t: 'attach', what: 'self', to: o.v }], i: o.i } : null; },   // 701.3
    (s, i) => { const j = words(s, i, 'untap'); if (j < 0) return null; const a = allGroup(s, j); if (a) return { v: [{ t: 'untap', what: a.v }], i: a.i }; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'untap', what: o.v }], i: o.i }; },
    // "remove a counter from her", "remove a +1/+1 counter from ~"
    (s, i) => {
      let j = words(s, i, 'remove'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null; j = n.i; let kind = null;
      if (s.t[j] !== 'counter') { kind = counterKind(s.t[j]); if (!kind) return null; j = reach(s, j + 1); } else if (n.v !== 1) return null;
      j = words(s, j, (n.v === 1 ? 'counter' : 'counters') + ' from'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null;
      return { v: [{ t: 'removeCounters', what: o.v, kind, n: n.v }], i: o.i };
    },
    (s, i) => { const j = words(s, i, 'adapt'), n = j < 0 ? null : number(s, j); return n && typeof n.v === 'number' ? { v: [{ t: 'adapt', n: n.v }], i: n.i } : null; },   // 701.46
    (s, i) => { const j = words(s, i, 'earthbend'), n = j < 0 ? null : number(s, j); return n && typeof n.v === 'number' ? { v: [{ t: 'earthbend', n: n.v, what: newTarget(s, { kind: 'permanent', group: { types: ['land'], controller: 'you' } }) }], i: n.i } : null; },   // 701.66
    (s, i) => { const j = words(s, i, 'its owner puts it on their choice of the top or bottom of their library'); return j < 0 || !s.lastObj ? null : { v: [{ t: 'topOrBottom', what: s.lastObj }], i: j }; },
    (s, i) => { const j = words(s, i, 'after this phase , there is an additional combat phase'); if (j < 0) return null; const m = words(s, j, 'followed by an additional main phase'); return { v: [{ t: 'extraPhase', phases: m >= 0 ? ['combat', 'main2'] : ['combat'] }], i: m >= 0 ? m : j }; },   // 500.8
    // "put a creature card exiled with ~ onto the battlefield under your control with a finality counter on it" (607.2a)
    (s, i) => {
      let j = words(s, i, 'put'); if (j < 0) return null; const each = s.t[j] === 'each'; if (!each && s.t[j] !== 'a' && s.t[j] !== 'an') return null;
      const tg = typeGroup(s, reach(s, j + 1)); if (!tg) return null; j = tg.card ? tg.i : words(s, tg.i, 'card'); if (j < 0 || (j = words(s, j, 'exiled with ~ onto the battlefield under your control')) < 0) return null;
      let counters = null; const w = words(s, j, 'with'); if (w >= 0) { const n = number(s, w), kind = n && typeof n.v === 'number' ? counterKind(s.t[n.i]) : null; j = kind ? words(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' on it') : -1; if (j < 0) return null; counters = [{ kind, n: n.v }]; }
      s.lastObj = { bound: 'put' };
      return { v: (each ? [] : [{ t: 'chooseExiled', group: tg.v, bind: 'picked' }]).concat(Object.assign({ t: 'putOntoBattlefield', what: each ? { exiledWith: tg.v } : { bound: 'picked' }, under: 'you', bind: 'put' }, counters ? { counters } : {})), i: j };
    },
    // "Each of them is a 1/1 Spirit in addition to its other types."
    (s, i) => { const j = words(s, i, 'each of them is'); if (j < 0 || !s.lastObj) return null; const d = becomesDesc(s, j); return d ? { v: [{ t: 'continuous', what: s.lastObj, layers: d.v, duration: null }], i: d.i } : null; },
    // "Creatures you control get +1/+0 until end of turn.", "Permanents your opponents control lose hexproof and indestructible until end of turn." (the objects are fixed now, 611.2c)
    (s, i) => {
      const tg = typeGroup(s, i); if (!tg || tg.card || tg.spell || !/s$/.test(s.t[tg.i - 1])) return null; const c = controlled(s, tg.i, tg.v); let j = c.i, e; const layers = [];
      if ((e = words(s, j, 'get')) >= 0 && /^[+-]\d+\/[+-]\d+$/.test(s.t[e] || '')) { layers.push({ layer: '7c', op: { mod: s.t[e].split('/').map(Number) } }); j = reach(s, e + 1); if ((e = words(s, j, 'and gain')) >= 0) { const kl = keywordList(s, e); if (!kl) return null; layers.push({ layer: '6', op: { addAbilities: kl.v } }); j = kl.i; } }
      else if ((e = words(s, j, 'gain')) >= 0 || (e = words(s, j, 'lose')) >= 0) { const lose = s.t[e - 1] === 'lose', kl = keywordList(s, e); if (!kl) return null; layers.push({ layer: '6', op: lose ? { loseKeywords: kl.v.map(x => x.name) } : { addAbilities: kl.v } }); j = kl.i; }
      else return null;
      let duration = s.duration; if ((e = words(s, j, 'until end of turn')) >= 0) { duration = 'eot'; j = e; }
      return duration ? { v: [{ t: 'continuous', what: { all: c.v }, layers, duration }], i: j } : null;
    },
    // "For each opponent, return up to one target artifact or creature that player controls to its owner's hand."
    (s, i) => {
      let j = words(s, i, 'for each opponent ,'); if (j < 0) return null; const verb = s.t[j]; if (!['return', 'destroy', 'exile'].includes(verb)) return null;
      j = words(s, reach(s, j + 1), 'up to one target'); if (j < 0) return null; const tg = typeGroup(s, j); if (!tg || tg.card || tg.spell || !(tg.permanent || allPermanentTypes(tg.v))) return null;
      j = words(s, tg.i, 'that player controls'); if (j < 0 || (verb === 'return' && (j = words(s, j, 'to its owner\'s hand')) < 0)) return null;
      const l = verb === 'exile' ? words(s, j, 'until ~ leaves the battlefield') : -1; if (l >= 0) j = l;
      const t = newTarget(s, { kind: 'permanent', group: Object.assign({}, tg.v, { controller: 'opponent' }) }, 0, { opponents: true }, { perController: true }); s.lastObj = t;
      return { v: [Object.assign({ t: verb === 'return' ? 'bounce' : verb, what: t }, l >= 0 ? { until: { leavesSelf: true } } : {})], i: j };
    },
    (s, i) => { const j = words(s, i, 'for each token you control that entered this turn , create a token that\'s a copy of it'); if (j < 0) return null; s.lastObj = { bound: 'created' }; return { v: [{ t: 'createCopyToken', each: true, of: { all: { isToken: true, controller: 'you', enteredThisTurn: true } }, bind: 'created' }], i: j }; },
    (s, i) => {   // "exile all cards that are black or red from all graveyards"
      let j = words(s, i, 'exile all cards that are'); if (j < 0) return null; const colors = [];
      for (;;) { const c = E.COLOR_WORDS[s.t[j]]; if (!c) return null; colors.push(c); j = reach(s, j + 1); if (s.t[j] !== 'or') break; j = reach(s, j + 1); }
      j = words(s, j, 'from all graveyards'); return j < 0 ? null : { v: [{ t: 'exile', what: { inGraveyards: { colors } } }], i: j };
    },
    (s, i) => { const j = words(s, i, '~ becomes prepared'); return j < 0 ? null : { v: [{ t: 'prepare', what: 'self' }], i: j }; },   // 723.3a
    (s, i) => { const j = words(s, i, 'exile'), n = j < 0 ? null : number(s, j), k = n && typeof n.v === 'number' ? words(s, n.i, (n.v === 1 ? 'card' : 'cards') + ' from your graveyard') : -1; return k < 0 ? null : { v: [{ t: 'exileFromYours', n: n.v }], i: k }; },
    (s, i) => {   // "each opponent chooses an artifact, a creature, an enchantment, and a planeswalker from among the nonland permanents they control, then sacrifices the rest"
      let j = words(s, i, 'each opponent chooses'); if (j < 0) return null; const types = [];
      for (;;) { if (s.t[j] !== 'a' && s.t[j] !== 'an') return null; const t = TYPE_WORD(s.t[j + 1]); if (!t) return null; types.push(t); j = reach(s, j + 2); if (s.t[j] !== ',') break; j = reach(s, j + 1); if (s.t[j] === 'and') j = reach(s, j + 1); }
      j = words(s, j, 'from among the nonland permanents they control , then sacrifices the rest'); return j < 0 ? null : { v: [{ t: 'keepOneOfEach', who: 'each opponent', types, group: { notTypes: ['land'] } }], i: j };
    },
    (s, i) => { const j = words(s, i, 'damage can\'t be prevented this turn'); return j < 0 ? null : { v: [{ t: 'noPrevent' }], i: j }; },   // 615.12
    (s, i) => { const j = words(s, i, 'counter'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'counter', what: o.v }], i: o.i }; },
    // "return <it> to its owner's hand", "return it to the battlefield transformed under your control"
    (s, i) => {
      let j = words(s, i, 'return'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null;
      let k = -1; for (const w of ['to its owner\'s hand', 'to their owner\'s hand', 'to their owners\' hands']) if (k < 0) k = words(s, o.i, w); if (k < 0 && yoursInYard(s, o.v)) k = words(s, o.i, 'to your hand'); if (k >= 0) { s.lastObj = o.v; return { v: [{ t: 'bounce', what: o.v }], i: k }; }
      k = words(s, o.i, 'to the battlefield'); if (k < 0) return null;
      let transformed = false, under = 'owner', tapped = false, e; if ((e = words(s, k, 'tapped')) >= 0) { tapped = true; k = e; }
      if ((e = words(s, k, 'transformed')) >= 0) { transformed = true; k = e; }
      if ((e = words(s, k, 'under your control')) >= 0) { under = 'you'; k = e; } else if ((e = words(s, k, 'under its owner\'s control')) >= 0 || (e = words(s, k, 'under their owners\' control')) >= 0 || (e = words(s, k, 'under their owner\'s control')) >= 0 || (e = words(s, k, 'under his owner\'s control')) >= 0 || (e = words(s, k, 'under her owner\'s control')) >= 0) k = e;
      let counters = null;   // "with a +1/+1 counter on it": it enters with it (614.1c)
      if ((e = words(s, k, 'with')) >= 0) { const n = number(s, e); const kind = n && typeof n.v === 'number' ? counterKind(s.t[n.i]) : null; const f = kind ? words(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' on it') : -1; if (f < 0) return null; counters = [{ kind, n: n.v }]; k = f; }
      s.lastObj = o.v;
      return { v: [Object.assign({ t: 'putOntoBattlefield', what: o.v, transformed, under }, tapped ? { tapped } : {}, counters ? { counters } : {})], i: k };
    },
    (s, i) => { const j = words(s, i, 'tap'); if (j < 0) return null; const a = allGroup(s, j); if (a) { s.lastGroup = a.v; return { v: [{ t: 'tap', what: a.v }], i: a.i }; } const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'tap', what: o.v }], i: o.i }; },
    (s, i) => { const j = words(s, i, 'destroy'); if (j < 0) return null; const a = allGroup(s, j) || eachGroup(s, j); if (a) { s.lastGroup = a.v; return { v: [{ t: 'destroy', what: a.v }], i: a.i }; } const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'destroy', what: o.v }], i: o.i }; },
    // "They can't be regenerated." after a destroy (701.19)
    (s, i) => { const j = words(s, i, 'they can\'t be regenerated'); if (j < 0 || !s.lastGroup) return null; return { v: [{ t: '_noRegen' }], i: j }; },
    (s, i) => { let j = words(s, i, 'it can\'t be regenerated'); if (j < 0) j = words(s, i, 'a creature destroyed this way can\'t be regenerated'); return j < 0 ? null : { v: [{ t: '_noRegen' }], i: j }; },
    (s, i) => { const j = words(s, i, 'exile all graveyards'); return j < 0 ? null : { v: [{ t: 'exileGraveyards', whose: 'all' }], i: j }; },
    // "Choose target creature or planeswalker.": only the target; later sentences say what happens to it
    (s, i) => { const j = words(s, i, 'choose'); if (j < 0 || (s.t[j] !== 'target' && s.t[j] !== 'up' && !(number(s, j) && s.t[j + 1] === 'target'))) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = s.chose = o.v; return { v: [], i: o.i }; },
    // Energy (107.14, 122.1): "you get {E}{E}{E}", "you get X {E}" ("you may pay any amount of {E}" is read in clause())
    (s, i) => {
      let j = words(s, i, 'you get'); if (j < 0) j = words(s, i, 'get'); if (j < 0) return null;   // "you gain 1 life and get {E}"
      const x = words(s, j, 'x {e}'); if (x >= 0) return { v: [{ t: 'getEnergy', who: 'you', n: { x: true } }], i: x };
      let n = 0; while (s.t[j] === '{e}') { n++; j = reach(s, j + 1); } return n ? { v: [{ t: 'getEnergy', who: 'you', n }], i: j } : null;
    },
    // "mill three cards", "target player mills four cards" (701.17)
    (s, i) => {
      let who = 'you', j = words(s, i, 'mill');
      if (j < 0) { const p = playerRef(s, i); if (!p || p.v === 'you') return null; j = words(s, p.i, 'mills'); if (j < 0) return null; who = p.v; }
      const n = number(s, j), k = n ? words(s, n.i, n.v === 1 ? 'card' : 'cards') : -1; if (k < 0) return null;
      s.lastObj = { bound: 'milled' }; if (who !== 'you') s.lastPlayer = who;
      return { v: [{ t: 'mill', who, n: n.v, bind: 'milled' }], i: k };
    },
    // "For each nonland card discarded this way, create a 1/1 red Elemental creature token."
    (s, i) => {
      let j = words(s, i, 'for each'); if (j < 0 || !s.thatMany || !s.thatMany.count || s.thatMany.count.bound !== 'discarded') return null;
      const tg = typeGroup(s, j); if (!tg) return null;
      j = words(s, tg.i, tg.card ? 'discarded this way ,' : 'card discarded this way ,'); if (j < 0) return null;
      const c = clause(s, j); if (!c || c.v.length !== 1 || c.v[0].t !== 'createToken' || c.v[0].n !== 1) return null;
      return { v: [Object.assign({}, c.v[0], { n: { countIn: 'discarded', group: tg.v } })], i: c.i };
    },
    // "Target creature gains your choice of double strike or lifelink until end of turn."
    (s, i) => {
      const o = objectRef(s, i); if (!o || o.kind !== 'obj') return null;
      let j = words(s, o.i, 'gains your choice of'); if (j < 0) return null;
      const list = [];
      for (;;) { const k = E.KEYWORDS.find(w => words(s, j, w) >= 0); if (!k) return null; list.push(k); j = words(s, j, k); if (s.t[j] === ',') { j = reach(s, j + 1); if (s.t[j] === 'or') j = reach(s, j + 1); continue; } if (s.t[j] === 'or') { j = reach(s, j + 1); continue; } break; }
      let duration = s.duration || null; const e = words(s, j, 'until end of turn'); if (e >= 0) { duration = 'eot'; j = e; }
      if (list.length < 2) return null; s.lastObj = o.v;
      return { v: [{ t: 'grantChoice', what: o.v, options: list, duration }], i: j };
    },
    // "Each creature with mana value X or less loses all abilities until end of turn." "Destroy those creatures.": the same creatures (611.2c)
    (s, i) => { const g = eachGroup(s, i); if (!g) return null; const j = words(s, g.i, 'loses all abilities until end of turn'); if (j < 0) return null; s.lastGroup = { bound: 'affected' }; return { v: [{ t: 'continuous', what: g.v, layers: [{ layer: '6', op: { loseAll: true } }], duration: 'eot', bind: 'affected' }], i: j }; },
    (s, i) => { const j = words(s, i, 'destroy those creatures'); return j < 0 || !s.lastGroup ? null : { v: [{ t: 'destroy', what: s.lastGroup }], i: j }; },
    // "Up to one target player puts all the cards from their graveyard on the bottom of their library in a random order."
    (s, i) => { const p = playerRef(s, i); if (!p || p.v === 'you') return null; const j = words(s, p.i, 'puts all the cards from their graveyard on the bottom of their library in a random order'); if (j < 0) return null; s.lastPlayer = p.v; return { v: [{ t: 'graveyardToBottom', who: p.v }], i: j }; },
    // "Exile target player's graveyard."
    (s, i) => { const j = words(s, i, 'exile'); if (j < 0) return null; const p = possessive(s, j); if (!p) return null; const k = words(s, p.i, p.plural ? 'graveyards' : 'graveyard'); if (k < 0) return null; s.lastPlayer = p.v; return { v: [{ t: 'exileGraveyards', whose: p.v }], i: k }; },
    // "Target creature gets -5/-5 until end of turn." (layer 7c)
    (s, i) => {
      const o = objectRef(s, i); if (!o || o.kind !== 'obj') return null;
      let j = words(s, o.i, 'gets'); if (j < 0 || !/^[+-]\d+\/[+-]\d+$/.test(s.t[j] || '')) return null;
      const [p, t] = s.t[j].split('/').map(Number); j = reach(s, j + 1);
      let duration = s.duration || null, e; if ((e = words(s, j, 'until end of turn')) >= 0) { duration = 'eot'; j = e; }
      s.lastObj = o.v;
      return { v: [{ t: 'continuous', what: o.v, layers: [{ layer: '7c', op: { mod: [p, t] } }], duration }], i: j };
    },
    // "Target player can't cast spells this turn." / "Creatures can't attack this turn."
    (s, i) => { const p = playerRef(s, i); if (!p) return null; const j = words(s, p.i, 'can\'t cast spells this turn'); if (j < 0) return null; s.lastPlayer = p.v; return { v: [{ t: 'playerEffect', who: p.v, effect: { cantCast: true }, duration: 'eot' }], i: j }; },
    (s, i) => { const j = words(s, i, 'creatures can\'t attack this turn'); return j < 0 ? null : { v: [{ t: 'ruleEffect', effect: { rule: 'cantAttack', group: { types: ['creature'] } }, duration: 'eot' }], i: j }; },
    // "Put one of those cards into your hand." / "Put the rest on the bottom of your library in a random order."
    (s, i) => { if (!s.looked) return null; let j = words(s, i, 'put'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null; j = words(s, n.i, 'of those cards into your hand'); if (j < 0) return null; return { v: [{ t: 'putLookedHand', from: 'looked', toHand: n.v, rest: null }], i: j }; },
    (s, i) => { if (!s.looked) return null; const j = words(s, i, 'put the rest on the bottom of your library in a random order'); return j < 0 ? null : { v: [{ t: 'putLooked', from: 'looked', top: 0 }], i: j }; },
    // "exile the top card of that player's library", "exile the top two cards of your library"
    (s, i) => {
      let j = words(s, i, 'exile the top'), n = 1; if (j < 0) return null;
      const num = number(s, j); if (num && typeof num.v === 'number' && num.v > 1) { n = num.v; j = num.i; }
      j = words(s, j, n === 1 ? 'card of' : 'cards of'); if (j < 0) return null;
      const p = possessive(s, j); if (!p) return null;
      j = words(s, p.i, 'library'); if (j < 0) return null;
      s.lastObj = { bound: 'exiled' };
      return { v: [{ t: 'exileTop', who: p.v, n, bind: 'exiled' }], i: j };
    },
    // "exile target creature", "exile ~", "exile target creature an opponent controls until an opponent becomes the monarch" (610.3)
    (s, i) => {
      const j = words(s, i, 'exile'); if (j < 0) return null; { const a = allGroup(s, j) || eachGroup(s, j); if (a) { s.lastGroup = a.v; return { v: [{ t: 'exile', what: a.v }], i: a.i }; } } const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v;
      const u = words(s, o.i, 'until an opponent becomes the monarch');
      if (u >= 0) return { v: [{ t: 'exile', what: o.v, until: { monarch: 'opponent' } }], i: u };
      const l = words(s, o.i, 'until ~ leaves the battlefield'); if (l >= 0) return { v: [{ t: 'exile', what: o.v, until: { leavesSelf: true } }], i: l };
      return { v: [{ t: 'exile', what: o.v }], i: o.i };
    },
    (s, i) => { const j = words(s, i, 'sacrifice'); if (j < 0 || !['a', 'an', 'another'].includes(s.t[j])) return null; const tg = typeGroup(s, reach(s, j + 1)); if (!tg || tg.card || tg.spell) return null; return { v: [{ t: 'sacrificeChoose', group: Object.assign({}, tg.v, s.t[j] === 'another' ? { other: true } : {}) }], i: tg.i }; },
    (s, i) => { const j = words(s, i, 'sacrifice'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; return { v: [{ t: 'sacrifice', what: o.v }], i: o.i }; },   // 701.21
    // "create a Food token", "create a 2/2 red Goblin Shaman creature token with "...""
    (s, i) => {
      let j = words(s, i, 'create'), who = null; if (j < 0) { const p = playerRef(s, i); j = p && p.v !== 'you' ? words(s, p.i, 'creates') : -1; if (j < 0) return null; who = p.v; }
      const n = number(s, j); if (!n) return null;
      let k = words(s, n.i, 'token that\'s a copy of');   // 707.2, 707.9
      if (k >= 0 && n.v === 1) {
        const o = who ? null : objectRef(s, k); if (!o || o.kind !== 'obj') return null;
        let e = o.i, except = null;
        const x = words(s, e, ', except it has'); if (x >= 0) { const kl = keywordList(s, x); if (!kl) return null; except = { addAbilities: kl.v }; e = kl.i; }
        const of = o.v === 'eventObject' && s.diedSelf ? 'self' : o.v; s.lastObj = { bound: 'created' };
        return { v: [{ t: 'createCopyToken', of, except, bind: 'created' }], i: e };
      }
      const d = tokenDesc(s, n.i); if (!d) return null; let e = d.i, extra = {}, count = n.v;
      const ta = words(s, e, n.v === 1 ? 'that\'s tapped and attacking' : 'that are tapped and attacking'); if (ta >= 0) { extra = { tapped: true, attacking: true }; e = ta; }   // 508.4
      const fe = n.v === 1 ? words(s, e, 'for each') : -1;   // "create a Mutagen token for each +1/+1 counter on it"
      if (fe >= 0) { const kind = counterKind(s.t[fe]), k2 = kind && s.lastObj ? words(s, fe + 1, 'counter on it') : -1; if (k2 < 0) { s.lastObj = { bound: 'created' }; return { v: [Object.assign({ t: 'createToken', n: count, token: d.v, bind: 'created' }, extra, who ? { who } : {})], i: e }; } count = { countersOf: s.lastObj === 'eventObject' ? 'eventOld' : s.lastObj, kind }; e = k2; }
      s.lastObj = { bound: 'created' };
      return { v: [Object.assign({ t: 'createToken', n: count, token: d.v, bind: 'created' }, extra, who ? { who } : {})], i: e };
    },
    // "<object> gains flashback until end of turn" (the flashback cost comes in the next sentence), "<object> gains haste until end of turn"
    (s, i) => {
      const o = objectRef(s, i); if (!o || o.kind !== 'obj') return null;
      let j = words(s, o.i, 'gains'); if (j < 0) return null;
      let abs, e;
      if ((e = words(s, j, 'flashback')) >= 0) { abs = [{ kind: 'keyword', name: 'flashback', cost: null }]; j = e; }
      else { const q = quoted(s, j), kl = q ? { v: [q.v], i: q.i } : keywordList(s, j); if (!kl) return null; abs = kl.v; j = kl.i; }
      let duration = s.duration || null;   // "Until end of turn, <object> gains ..." or "... gains ... until end of turn"
      if ((e = words(s, j, 'until end of turn')) >= 0) { duration = 'eot'; j = e; }
      s.lastObj = o.v;
      return { v: abs.map(a => ({ t: 'grant', what: o.v, ability: a, duration })), i: j };
    },
    // "The flashback cost is equal to its mana cost." gives the flashback just granted its cost
    (s, i) => { const j = words(s, i, 'the flashback cost is equal to its mana cost'); return j < 0 ? null : { v: [{ t: '_flashbackCostIsManaCost' }], i: j }; },
    // "<object> loses all abilities and becomes a green Elk creature with base power and toughness 3/3", "<object> becomes ..."
    (s, i) => {
      const o = objectRef(s, i); if (!o || o.kind !== 'obj') return null;
      let j = o.i, layers = [], e;
      let becomes = true;
      if ((e = words(s, j, 'loses all abilities')) >= 0) { layers.push({ layer: '6', op: { loseAll: true } }); j = e; const b = words(s, j, 'and becomes'); if (b >= 0) j = b; else becomes = false; }
      else if ((e = words(s, j, 'becomes')) >= 0) j = e; else return null;
      if (becomes) { const d = becomesDesc(s, j); if (!d) return null; layers = layers.concat(d.v); j = d.i; }
      let duration = s.duration || null;
      if ((e = words(s, j, 'until end of turn')) >= 0) { duration = 'eot'; j = e; }
      else if ((e = words(s, j, 'for as long as ~ remains on the battlefield')) >= 0) { duration = 'whileSelf'; j = e; }
      s.lastObj = o.v;
      return { v: [{ t: 'continuous', what: o.v, layers, duration }], i: j };
    },
    // "exchange control of <object> and <object>" (701.12)
    (s, i) => {
      let j = words(s, i, 'exchange control of'); if (j < 0) return null;
      const a = objectRef(s, j); if (!a || a.kind !== 'obj') return null;
      j = words(s, a.i, 'and'); if (j < 0) return null;
      const b = objectRef(s, j); if (!b || b.kind !== 'obj') return null;
      return { v: [{ t: 'exchangeControl', a: a.v, b: b.v }], i: b.i };
    },
    // "look at the top card of your library", "look at the top X cards of your library, where X is your devotion to blue"
    (s, i) => {
      let j = words(s, i, 'look at the top'); if (j < 0) return null;
      let n = 1, e;
      if ((e = words(s, j, 'card of')) >= 0) j = e;
      else { const num = number(s, j); if (!num) return null; n = num.v; j = words(s, num.i, 'cards of'); if (j < 0) return null; }
      const p = possessive(s, j); if (!p) return null;   // "your library", "target player's library"
      j = words(s, p.i, 'library'); if (j < 0) return null;
      let defineX = null;
      if ((e = words(s, j, ', where x is')) >= 0) { const q = quantity(s, e); if (!q || q.v.x) return null; defineX = q.v; j = q.i; }
      if (n && n.x && !defineX) return null;
      s.lastObj = { bound: 'looked' }; s.looked = p.v === 'you';
      return { v: [{ t: 'lookTop', who: p.v, n, defineX, bind: 'looked' }], i: j };
    },
    // "Put up to one of them on top of your library and the rest on the bottom of your library in a random order."
    (s, i) => {
      if (!s.looked) return null;
      let j = words(s, i, 'put up to'); if (j < 0) return null;
      const n = number(s, j); if (!n || typeof n.v !== 'number') return null;
      j = words(s, n.i, 'of them on top of your library and the rest on the bottom of your library in a random order'); if (j < 0) return null;
      return { v: [{ t: 'putLooked', from: 'looked', top: n.v }], i: j };
    },
    (s, i) => { const j = words(s, i, 'reveal'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.revealed = true; return { v: [{ t: 'reveal', what: o.v, bind: 'revealed' }], i: o.i }; },
    (s, i) => { const j = words(s, i, 'transform'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; return { v: [{ t: 'transform', what: o.v }], i: o.i }; },   // 701.27
    // "amass Orcs 1" (701.47)
    (s, i) => {
      const j = words(s, i, 'amass'); if (j < 0) return null;
      const w = s.t[j], sub = w && /s$/.test(w) ? subtypeWord(w.replace(/s$/, '')) || subtypeWord(w.replace(/es$/, '')) : null; if (!sub) return null;   // "Orcs", "Zombies"
      const n = number(s, j + 1); if (!n || typeof n.v !== 'number') return null;
      return { v: [{ t: 'amass', subtype: sub, n: n.v }], i: n.i };
    },
    // "scry 2" (701.22)
    (s, i) => { const p = playerRef(s, i); if (!p || p.v === 'you') return null; const j = words(s, p.i, 'scries'), n = j < 0 ? null : number(s, j); if (!n) return null; s.lastPlayer = s.implied = p.v; return { v: [{ t: 'scry', who: p.v, n: n.v }], i: n.i }; },   // "target player scries X, then draws a card"
    (s, i) => { const y = words(s, i, 'you scry'), j = y >= 0 ? y : words(s, i, 'scry'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null; return { v: [{ t: 'scry', who: 'you', n: n.v }], i: n.i }; },
    // "Put one of them into your hand and the other on the bottom of your library." / "Put two of them into your hand and the rest on the bottom of your library in any order."
    (s, i) => {
      if (!s.looked) return null;
      let j = words(s, i, 'put'); if (j < 0) return null;
      const n = number(s, j); if (!n || typeof n.v !== 'number') return null;
      j = words(s, n.i, 'of them into your hand and the'); if (j < 0) return null;
      const rest = s.t[j]; if (rest !== 'other' && rest !== 'rest') return null;
      let e = words(s, j + 1, 'on the bottom of your library'); if (e < 0) return null;
      const a = words(s, e, 'in any order'); if (a >= 0) e = a;
      return { v: [{ t: 'putLookedHand', from: 'looked', toHand: n.v, rest: 'bottom' }], i: e };
    },
    // "Target opponent exiles a creature they control and their graveyard." (the player chooses; the creature isn't targeted)
    (s, i) => {
      const p = playerRef(s, i); if (!p || p.v === 'you') return null;
      let j = words(s, p.i, 'exiles a'); if (j < 0) j = words(s, p.i, 'exiles an'); if (j < 0) return null;
      const tg = typeGroup(s, j); if (!tg || tg.card || tg.spell) return null;
      j = words(s, tg.i, 'they control'); if (j < 0) return null;
      let gy = false; const e = words(s, j, 'and their graveyard'); if (e >= 0) { gy = true; j = e; }
      s.lastPlayer = p.v;
      return { v: [{ t: 'playerExiles', who: p.v, group: tg.v, graveyard: gy }], i: j };
    },
    // "If that spell is countered this way, exile it instead of putting it into its owner's graveyard." (No More Lies)
    (s, i) => { const j = words(s, i, 'if that spell is countered this way , exile it instead of putting it into its owner\'s graveyard'); return j < 0 ? null : { v: [{ t: '_counteredExile' }], i: j }; },
    // "surveil 1" (701.25)
    (s, i) => { const j = words(s, i, 'surveil'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null; return { v: [{ t: 'surveil', who: 'you', n: n.v }], i: n.i }; },
    // "search your library for a Mountain or Plains card, put it onto the battlefield" (701.23), with "then shuffle" as its own clause
    (s, i) => {
      let j = words(s, i, 'search your library for'), who = 'you'; if (j < 0 && s.subject) { j = words(s, i, 'search their library for'); who = s.subject; } if (j < 0) return null;
      const q = cardQuality(s, j); if (!q) return null;
      const out = [{ t: 'search', who, n: 1, group: q.v, bind: 'found' }]; j = q.i; s.lastObj = { bound: 'found' };
      let e = words(s, j, ', put it onto the battlefield');
      if (e >= 0) { let tapped = false; const t = words(s, e, 'tapped'); if (t >= 0) { tapped = true; e = t; } out.push({ t: 'putOntoBattlefield', what: { bound: 'found' }, under: who === 'you' ? 'you' : 'owner', tapped }); return { v: out, i: e }; }
      e = words(s, j, ', reveal it , put it into your hand'); if (e >= 0) { out.push({ t: 'reveal', what: { bound: 'found' } }, { t: 'toHand', what: { bound: 'found' } }); return { v: out, i: e }; }
      e = words(s, j, ', put it into your graveyard'); if (e >= 0) { out.push({ t: 'toGraveyard', what: { bound: 'found' } }); return { v: out, i: e }; }
      e = words(s, j, ', put it into your hand'); if (e >= 0) { out.push({ t: 'toHand', what: { bound: 'found' } }); return { v: out, i: e }; }
      return null;
    },
    (s, i) => { let j = words(s, i, 'shuffle'); if (j < 0) return null; const e = words(s, j, 'your library'); if (e >= 0) j = e; return { v: [{ t: 'shuffle', who: s.subject || 'you' }], i: j }; },   // 701.24
    (s, i) => { const j = words(s, i, 'you win the game'); return j < 0 ? null : { v: [{ t: 'win', who: 'you' }], i: j }; },   // 104.2b
    (s, i) => { const j = words(s, i, 'you become the monarch'); return j < 0 ? null : { v: [{ t: 'becomeMonarch', who: 'you' }], i: j }; },   // 726
    // "discard up to two cards", "discard a card", "discard two cards"
    (s, i) => {
      let j = words(s, i, 'discard'); if (j < 0) return null;
      let min, max, e;
      if ((e = words(s, j, 'up to')) >= 0) { const n = number(s, e); if (!n || typeof n.v !== 'number') return null; min = 0; max = n.v; j = n.i; }
      else { const n = number(s, j); if (!n || typeof n.v !== 'number') return null; min = max = n.v; j = n.i; }
      e = words(s, j, max === 1 && min === 1 ? 'card' : 'cards'); if (e < 0) return null;
      s.thatMany = { count: { bound: 'discarded' } };
      let orOne = null, u = words(s, e, 'unless you discard');   // "unless you discard an instant or sorcery card or a creature card with flying"
      if (u >= 0) {
        const list = [];
        for (;;) { if (s.t[u] !== 'a' && s.t[u] !== 'an') return null; const tg = typeGroup(s, reach(s, u + 1)); if (!tg) return null; u = tg.card ? tg.i : words(s, tg.i, 'card'); if (u < 0) return null; let v = tg.v; const w = words(s, u, 'with'); if (w >= 0) { const kl = keywordList(s, w); if (!kl || kl.v.length !== 1) return null; v = Object.assign({}, v, { keyword: kl.v[0].name }); u = kl.i; } list.push(v); if (s.t[u] === 'or') { u = reach(s, u + 1); continue; } break; }
        orOne = { anyOf: list }; e = u;
      }
      return { v: [Object.assign({ t: 'discardChoose', who: 'you', min, max, bind: 'discarded' }, orOne ? { orOne } : {})], i: e };
    },
    // "put a +1/+1 counter on ~"
    (s, i) => {
      let j = words(s, i, 'put'); if (j < 0) return null;
      const n = number(s, j); if (!n) return null;
      const list = []; let q = n;   // "two +1/+1 counters and a flying counter"
      for (;;) {
        const kind = counterKind(s.t[q.i]); if (!kind) return null; list.push({ n: q.v, kind });
        j = words(s, q.i + 1, q.v === 1 ? 'counter' : 'counters'); if (j < 0) return null;
        const a = words(s, j, 'and'), q2 = a >= 0 ? number(s, a) : null; if (!q2) break; q = q2;
      }
      j = words(s, j, 'on'); if (j < 0) return null; const steps = on => list.map(x => ({ t: 'putCounters', n: x.n, kind: x.kind, on }));
      const eg = eachGroup(s, j); if (eg) return { v: steps(eg.v), i: eg.i };   // "on each creature you control"
      const et = words(s, j, 'each of them'); if (et >= 0) return s.lastObj ? { v: steps(s.lastObj), i: et } : null;
      const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v;
      return { v: steps(o.v), i: o.i };
    },
    // "All permanents you control phase out." (702.26)
    (s, i) => {
      const a = allGroup(s, i); let what, j;
      if (a) { what = a.v; j = a.i; } else { const o = objectRef(s, i); if (!o || o.kind !== 'obj') return null; what = o.v; j = o.i; }
      const sp = !a && what.target ? s.specs.find(x => x.id === what.target) : null, e = words(s, j, a || (sp && sp.max !== 1) ? 'phase out' : 'phases out'); if (e < 0) return null;
      return { v: [{ t: 'phaseOut', what }], i: e };
    },
    // "your life total can't change" (119.7-8), "you gain protection from everything" (702.16j)
    (s, i) => { const j = words(s, i, 'your life total can\'t change'); return j < 0 ? null : { v: [{ t: 'playerEffect', who: 'you', effect: { lifeCantChange: true }, duration: s.duration }], i: j }; },
    (s, i) => { const j = words(s, i, 'you gain protection from everything'); return j < 0 ? null : { v: [{ t: 'playerEffect', who: 'you', effect: { protection: 'everything' }, duration: s.duration }], i: j }; },
    // "draw a card", "draw three cards", "draw that many cards", "<player> draws ..."
    (s, i) => {
      let who = 'you', j = words(s, i, 'draw'); if (j < 0) j = words(s, i, 'you draw');
      if (j < 0 && s.implied && (j = words(s, i, 'draws')) >= 0) who = s.implied;   // "that player ..., then draws a card"
      if (j < 0) { const p = playerRef(s, i); if (!p) return null; j = words(s, p.i, 'draws'); if (j < 0) return null; who = p.v; }
      { const h = words(s, j, 'half x cards , rounded down'); if (h >= 0) return { v: [{ t: 'draw', who, n: { half: { x: true } } }], i: h }; }
      let n = number(s, j), q = null;
      if (!n) { q = quantity(s, j); if (!q || !q.v.count) return null; const k = words(s, q.i, 'cards'); if (k < 0) return null; return { v: [{ t: 'draw', who, n: q.v }], i: k }; }
      const k = words(s, n.i, n.v === 1 ? 'card' : 'cards'); if (k < 0) return null;
      const h = n.v === 1 ? words(s, k, 'for each card exiled from their hand this way') : -1; if (h >= 0) return { v: [{ t: 'draw', who, n: { exiledFromHand: true } }], i: h };
      if (who !== 'you') s.implied = s.lastPlayer = who;   // "target player draws two cards and loses 2 life"
      return { v: [{ t: 'draw', who, n: n.v }], i: k };
    },
    // "<player> gains N life", "<player> gains life equal to <quantity>", "you lose 2 life"
    (s, i) => {
      const p = playerRef(s, i); if (!p) return null;
      let j = words(s, p.i, p.v === 'you' ? 'gain' : 'gains'), t = 'gainLife';
      if (j < 0) { j = words(s, p.i, p.v === 'you' ? 'lose' : 'loses'); t = 'loseLife'; }
      if (j < 0) return null;
      let k = words(s, j, 'life equal to');
      if (k >= 0) { const q = quantity(s, k); if (!q) return null; return { v: [{ t, who: p.v, n: q.v }], i: q.i }; }
      const n = number(s, j); if (!n) return null; k = words(s, n.i, 'life'); if (k < 0) return null;
      return { v: [{ t, who: p.v, n: n.v }], i: k };
    },
    // "add {G}", "add an amount of {C} equal to <quantity>", "add one mana of any color"
    (s, i) => {
      let j = words(s, i, 'add'); if (j < 0) return null;
      const m = manaSymbols(s, j);
      if (m && m.v.length === 1 && s.t[m.i] === 'or') { const m2 = manaSymbols(s, m.i + 1); if (!m2 || m2.v.length !== 1 || /^(\d+|X)$/.test(m2.v[0]) || /^(\d+|X)$/.test(m.v[0])) return null; return { v: [{ t: 'addMana', oneOf: [m.v[0], m2.v[0]] }], i: m2.i }; }   // "Add {U} or {B}." (106.1)
      if (m && m.v.some(x => x.includes('/'))) return null;
      if (m && !m.v.includes('X')) return { v: [{ t: 'addMana', mana: m.v }], i: m.i };
      const any = words(s, j, 'one mana of any color'), idc = any >= 0 ? words(s, any, 'in your commander\'s color identity') : -1; if (idc >= 0) return { v: [{ t: 'addMana', anyColor: 1, identity: true }], i: idc };   // 903.4f
      if (any >= 0) return { v: [{ t: 'addMana', anyColor: 1 }], i: any };
      j = words(s, j, 'an amount of'); if (j < 0) return null;
      const k = manaSymbols(s, j); if (!k || k.v.length !== 1) return null;
      const e = words(s, k.i, 'equal to'); if (e < 0) return null;
      const q = quantity(s, e); if (!q) return null;
      return { v: [{ t: 'addMana', kind: k.v[0], amount: q.v }], i: q.i };
    },
    // "Target player reveals their hand."
    (s, i) => { const p = playerRef(s, i); if (!p) return null; const j = words(s, p.i, 'reveals their hand'); if (j < 0) return null; s.lastPlayer = p.v; s.revealed = 'hand'; return { v: [{ t: 'revealHand', who: p.v }], i: j }; },
    // "You choose a nonland card from it." (it = the revealed hand)
    (s, i) => {
      let j = words(s, i, 'you choose a'); if (j < 0) j = words(s, i, 'you choose an'); if (j < 0 || s.revealed !== 'hand') return null;
      const tg = typeGroup(s, j); let grp = null, k;
      if (tg && tg.card) { grp = tg.v; k = tg.i; } else if (tg) { grp = tg.v; k = words(s, tg.i, 'card'); } else k = words(s, j, 'card');
      if (k < 0) return null;
      k = words(s, k, 'from it'); if (k < 0) return null;
      if (words(s, k, 'with mana value') >= 0) { const m = mvSuffix(s, k, grp || {}); if (!m) return null; grp = m.v; k = m.i; }
      s.chosen = true;
      return { v: [{ t: 'chooseCard', chooser: 'you', fromHandOf: s.lastPlayer, group: grp, bind: 'chosen' }], i: k };
    },
    (s, i) => { const p = playerRef(s, i); if (!p || !s.chosen) return null; const j = words(s, p.i, 'discards that card'); if (j < 0) return null; return { v: [{ t: 'discard', who: p.v, what: { bound: 'chosen' } }], i: j }; },
    // "put two cards from your hand on top of your library in any order"
    (s, i) => {
      let j = words(s, i, 'put'); if (j < 0) return null;
      const n = number(s, j); if (!n) return null;
      j = words(s, n.i, 'cards from your hand on top of your library in any order'); if (j < 0) return null;
      return { v: [{ t: 'handToLibrary', who: 'you', n: n.v, where: 'top' }], i: j };
    }
  ];

  // A clause, a permission ("you may cast that card"), "you may <clause>", or "<clause> unless <player> pays <mana>"
  function clause(s, i) {
    { const r = first(s, i, MORE.clause); if (r) return r; }   // what 72-wordings.js reads before anything else
    { const f = words(s, i, 'you may cast sorcery spells as though they had flash'); if (f >= 0) return s.duration ? { v: [{ t: 'playerEffect', who: 'you', effect: { sorceryFlash: true }, duration: s.duration }], i: f } : null; }
    let j = words(s, i, 'you may cast'), play = false; if (j < 0 && (j = words(s, i, 'you may play')) >= 0) play = true;   // "play": lands too (701.18)
    if (j >= 0) {   // a permission, not a choice made now: it needs a duration (from "Until end of turn," or "this turn")
      const o = objectRef(s, j);
      if (o && o.kind === 'obj') { let k = o.i, d = s.duration; const t = words(s, k, 'this turn'); if (t >= 0) { d = 'eot'; k = t; } if (d) return { v: [Object.assign({ t: 'permitCast', what: o.v, duration: d }, play ? { play } : {})], i: k }; }
      return null;
    }
    // "Its controller may search their library ..., then shuffle.": another player's optional action; the rest of the sentence is part of it
    { const k0 = save(s), p = playerRef(s, i); let hit = false; if (p && p.v !== 'you') { const m = words(s, p.i, 'may'); if (m >= 0) { hit = true; const k = save(s), before = s.subject; // "each opponent may ...": each of them is asked, and what follows is about the one who was (608.2d, 101.4)
      const many = p.v === 'each opponent' || p.v === 'each player', who = many ? 'thatPlayer' : p.v; if (many) s.lastPlayer = 'thatPlayer'; s.subject = who; const b = clauses(s, m); s.subject = before; if (!b || b.instead) { restore(s, k); return null; }
      // "Its controller may draw up to two cards at the beginning of the next turn's upkeep.": asked then, not now
      { const theirs = x => { if (!x || typeof x !== 'object') return; for (const k in x) if (k === 'who' && x[k] === 'you') x[k] = who; else if (k !== 'ability' && k !== 'token') theirs(x[k]); }; if (/"who":"you"/.test(JSON.stringify(b.v)) && s.t.slice(i, b.i).includes('you')) return null; theirs(b.v); }   // "each player may scry 1": the one who may is the one who does it
      const late = b.v.length === 1 && b.v[0].t === 'delayed', ask = late ? [Object.assign({}, b.v[0], { body: [{ t: 'may', who, body: b.v[0].body }] })] : [{ t: 'may', who, body: b.v }]; return { v: many ? [{ t: 'forPlayers', who: p.v, body: ask }] : ask, i: b.i }; } } if (!hit) restore(s, k0); }
    { const e = words(s, i, 'you may pay any amount of {e}'); if (e >= 0) { s.thatMany = { energyPaid: true }; return { v: [{ t: 'payEnergyAny', who: 'you' }], i: e }; } }   // 107.14
    { const e = words(s, i, 'you may pay'); let k = e, n = 0; while (e >= 0 && s.t[k] === '{e}') { n++; k = reach(s, k + 1); } if (n) return { v: [{ t: 'mayPayEnergy', n }], i: k }; }   // "you may pay {E}{E}{E}"
    { const m0 = words(s, i, 'you may pay'), m = m0 >= 0 ? manaSymbols(s, m0) : null; 
      if (m) {   // "you may pay {1} and sacrifice an artifact": both, or neither
        const e = s.t[m.i] === 'and' ? clause(s, m.i + 1) : null; if (s.t[m.i] === 'and' && !(e && e.v.every(x => x.t === 'exileFromYours' || x.t === 'sacrificeChoose'))) return null;
        return { v: [Object.assign({ t: 'mayPay', who: 'you', mana: m.v }, e ? { and: e.v } : {})], i: e ? e.i : m.i };
      } }   // "you may pay {B}. If you do, ..."
    j = words(s, i, 'you may');
    if (j >= 0) { const k = save(s), c = clause(s, j); if (!c) { restore(s, k); return null; }
      for (;;) {   // "you may exile ~, then return it ...": the rest of what you may do
        let e = words(s, c.i, ', then'); if (e < 0 && s.t[c.i] === 'and' && s.t[c.i + 1] !== 'you') e = c.i + 1; if (e < 0) break;
        const k2 = save(s), c2 = clause(s, e); if (!c2) { restore(s, k2); break; } c.v = c.v.concat(c2.v); c.i = c2.i;
      }
      const u = unlessTail(s, c.i); const body = [{ t: 'may', who: 'you', body: c.v }]; return u ? { v: [{ t: 'unless', payer: u.payer, cost: u.cost, body }], i: u.i } : { v: body, i: c.i }; }
    let r = first(s, i, CLAUSES); if (!r) return null;
    { const f = words(s, r.i, 'for each'), k = save(s), q = f >= 0 ? forEach(s, f) : null, v = q ? scaled(r.v, q.v) : null; if (v) r = { v, i: q.i }; else restore(s, k); }   // "draw a card for each creature you control"
    // "Destroy target creature if it has mana value 2 or less.": checked as it resolves
    { const e = words(s, r.i, 'if it has mana value'); if (e >= 0 && s.lastObj) { const n = number(s, e), k = n && typeof n.v === 'number' ? words(s, n.i, 'or less') : -1; if (k < 0) return null; r = { v: [{ t: 'if', cond: { manaValueOf: s.lastObj, max: n.v }, body: r.v }], i: k }; } }
    { const e = words(s, r.i, 'if its mana value is less than or equal to'); if (e >= 0) { const q = s.lastObj ? quantity(s, e) : null; if (!q) return null; r = { v: [{ t: 'if', cond: { manaValueOf: s.lastObj, max: q.v }, body: r.v }], i: q.i }; } }
    // "Counter target spell if it's blue.", "Draw a card if you control a Wizard.": the last words of the sentence, about this one instruction
    if (s.t[i - 1] !== 'and') { const e = words(s, r.i, 'if'), k = save(s), c = e >= 0 ? condition(s, e) : null; if (c && s.t[c.i] === '.' && !c.v.did && !c.v.revealed) r = { v: [{ t: 'if', cond: c.v, body: r.v }], i: c.i }; else restore(s, k); }
    const u = unlessTail(s, r.i);
    return u ? { v: [{ t: 'unless', payer: u.payer, cost: u.cost, body: r.v }], i: u.i } : r;
  }
  // What is counted after "for each": as an amount. More of them come from MORE.each.
  MORE.each = [];
  function forEach(s, i) {
    const r = first(s, i, MORE.each); if (r) return r;
    const other = s.t[i] === 'other', tg = typeGroup(s, other ? reach(s, i + 1) : i); if (!tg || tg.card || tg.spell) return null;
    const c = controlled(s, tg.i, tg.v), m = mvSuffix(s, c.i, c.v); if (!m) return null;
    s.counted = { all: other ? Object.assign({}, m.v, { other: true }) : m.v }; return { v: { count: s.counted }, i: m.i };
  }
  // One action done that many times over: "you gain 2 life for each ..." is 2 x the number. Only for an action whose amount is a plain number.
  const AMOUNT = { draw: 'n', damage: 'n', gainLife: 'n', loseLife: 'n', createToken: 'n', putCounters: 'n', mill: 'n', getEnergy: 'n' };
  function scaled(steps, q) {
    const st = steps[steps.length - 1]; if (!st || steps.length > 1) return null;
    const by = n => (n === 1 ? q : { times: [n, q] });
    if (AMOUNT[st.t]) return typeof st[AMOUNT[st.t]] === 'number' && !st.divided ? [Object.assign({}, st, { [AMOUNT[st.t]]: by(st[AMOUNT[st.t]]) })] : null;
    if (st.t === 'addMana' && st.mana && !st.spec) { const k = st.mana[0]; return st.mana.every(x => x === k) ? [{ t: 'addMana', kind: k, amount: by(st.mana.length) }] : null; }
    if (st.t === 'continuous' && st.layers.length === 1 && st.layers[0].op.mod && !st.layers[0].op.by) return [Object.assign({}, st, { layers: [{ layer: '7c', op: { mod: st.layers[0].op.mod, times: q } }] })];
    return null;
  }
  function unlessTail(s, i) {
    let j = words(s, i, 'unless'); if (j < 0) return null;
    const p = playerRef(s, j); if (!p) return null;
    j = words(s, p.i, p.v === 'you' || p.they ? 'pay' : 'pays'); if (j < 0) return null;
    const m = manaSymbols(s, j); if (m) return { payer: p.v, cost: { mana: m.v }, i: m.i };
    const n = number(s, j), l = n && typeof n.v === 'number' ? words(s, n.i, 'life') : -1; return l >= 0 ? { payer: p.v, cost: { life: n.v }, i: l } : null;   // "unless that player pays 3 life"
  }

  // Conditions of "If ..., ..." sentences
  function condition(s, i) { for (const f of MORE.condition) { const k = save(s), r = f(s, i); if (r) return r; restore(s, k); } return condition0(s, i); }
  function condition0(s, i) {
    let j;
    if ((j = words(s, i, 'you do')) >= 0) return { v: { did: true }, i: j };
    if (((j = words(s, i, 'a')) >= 0 || (j = words(s, i, 'an')) >= 0) && s.revealed === true) {
      const tg = typeGroup(s, j); if (tg) { const k = words(s, tg.card ? tg.i : tg.i, tg.card ? 'is revealed this way' : 'card is revealed this way'); if (k >= 0) return { v: { revealed: tg.v }, i: k }; }
    }
    if ((j = words(s, i, 'there are')) >= 0) { const n = number(s, j), e = n && typeof n.v === 'number' ? words(s, n.i, 'or more card types among cards in your graveyard') : -1; if (e >= 0) return { v: { graveyardTypesMin: n.v }, i: e }; }   // delirium
    if ((j = words(s, i, '~ was bargained')) >= 0 || (j = words(s, i, '~\'s additional cost was paid')) >= 0 || (j = words(s, i, 'evidence was collected')) >= 0) return { v: { extraPaid: true }, i: j };
    if ((j = words(s, i, 'you\'ve cast another spell this turn')) >= 0) return { v: { castAnother: true }, i: j };
    { const m = manaSymbols(s, i), e = m && m.v.every(x => E.COLORS.includes(x)) ? words(s, m.i, 'was spent to cast it') : -1; if (e >= 0) { const n = {}; for (const x of m.v) n[x] = (n[x] || 0) + 1; return { v: { manaSpent: n }, i: e }; } }
    if ((j = words(s, i, 'a permanent was returned this way')) >= 0) return { v: { returned: true }, i: j };
    if ((j = words(s, i, 'no mana was spent to cast it')) >= 0 && s.lastObj) return { v: { noManaSpent: s.lastObj }, i: j };
    if ((j = words(s, i, '~ was kicked')) >= 0) return { v: { kicked: true }, i: j };   // 702.33d
    if ((j = words(s, i, 'a permanent left the battlefield under your control this turn')) >= 0) return { v: { permanentLeftYours: true }, i: j };
    if ((j = words(s, i, 'x is')) >= 0) { const n = number(s, j), e = n && typeof n.v === 'number' ? words(s, n.i, 'or more') : -1; if (e >= 0) return { v: { ge: [{ x: true }, n.v] }, i: e }; }
    if ((j = words(s, i, 'you gained life this turn')) >= 0) return { v: { gainedLife: true }, i: j };
    if ((j = words(s, i, 'you have the city\'s blessing')) >= 0) return { v: { blessing: true }, i: j };
    if ((j = words(s, i, '~ isn\'t a creature')) >= 0) { s.lastObj = 'self'; return { v: { notOfType: 'creature' }, i: j }; }
    { const k0 = save(s), cc = controlCond(s, i); if (cc) { const e = words(s, cc.i, 'other than ~'); if (e >= 0) { cc.v.control.group.other = true; return { v: cc.v, i: e }; } return cc; } restore(s, k0); }   // "you control a red permanent other than ~"
    if ((j = words(s, i, 'it isn\'t a token')) >= 0) return { v: { notToken: true }, i: j };
    if ((j = words(s, i, 'you have no cards in hand')) >= 0) return { v: { handMax: 0 }, i: j };
    if ((j = words(s, i, 'x is greater than or equal to')) >= 0) { const q = quantity(s, j); if (q) return { v: { ge: [{ x: true }, q.v] }, i: q.i }; }
    return null;
  }

  // A sentence: clauses joined by ", then", ending with "." — with a lead-in ("At the beginning of your next main phase,", "Until end of turn,",
  // "Until your next turn,", "If ...,", "Then") or a delayed ending ("... at the beginning of the next end step.").
  function sentence(s, i) {
    let j = words(s, i, 'at the beginning of your next main phase ,');
    if (j >= 0) { const b = clauses(s, j); if (!b) return null; return { v: [{ t: 'delayed', trigger: { on: 'nextMainPhase' }, body: b.v }], i: b.i }; }   // 603.7
    // "When you do, ..." / "When you discard one or more nonland cards this way, ..." (603.12): the rest of the paragraph is the reflexive ability, with targets of its own
    {
      let k = words(s, i, 'when you do ,'), cond = null, many = s.thatMany;
      if (k < 0 && (j = words(s, i, 'when you discard one or more')) >= 0) { const tg = typeGroup(s, j), e = tg && tg.card ? words(s, tg.i, 'this way ,') : -1; if (e >= 0 && s.thatMany) { k = e; many = { countIn: 'discarded', group: tg.v }; cond = { ge: [many, 1] }; } }
      if (k >= 0) {
        const s2 = S(s.t); for (const f of ['lastObj', 'trigObj', 'lastPlayer', 'thatSpell']) s2[f] = s[f]; s2.thatMany = many; s2.nextTarget = s.nextTarget;   // its own targets get names of their own, so "it" can still be the target chosen before
        const outer = (x, specs) => { if (!x || typeof x !== 'object') return x; if (Array.isArray(x)) return x.map(y => outer(y, specs)); if (x.target && Object.keys(x).length === 1 && !specs.some(t => t.id === x.target)) return { bound: 'was_' + x.target }; const o = {}; for (const k in x) o[k] = outer(x[k], specs); return o; };
        let ifCond = null; const f = words(s2, k, 'if'); if (f >= 0) { const q = condition(s2, f), e = q ? words(s2, q.i, ',') : -1; if (e < 0) return null; ifCond = q.v; k = e; }
        const r = effectLine(s2, k); reach(s, s2.far); if (!r || s2.onlyIf || s2.costLess || s2.sorcery || s2.once) return null;
        return { v: [Object.assign({ t: 'reflexive', ability: Object.assign({ kind: 'triggered', name: 'when you do', trigger: { on: 'reflexive' }, effect: outer(r.v, s2.specs), targets: s2.specs }, ifCond ? { ifCond } : {}) }, cond ? { cond } : {})], i: r.i };
      }
      if ((k = words(s, i, 'whenever you attack this turn ,')) >= 0) {   // a delayed triggered ability that can trigger more than once (603.7b)
        const s2 = S(s.t), r = effectLine(s2, k); reach(s, s2.far); if (!r || s2.specs.length || s2.onlyIf || s2.costLess || s2.sorcery || s2.once) return null;
        return { v: [{ t: 'delayed', trigger: { on: 'youAttack' }, repeat: 'eot', body: r.v }], i: r.i };
      }
    }
    if ((j = words(s, i, 'activate only if')) >= 0) { const c = condition(s, j); if (!c || c.v.did || c.v.revealed) return null; let k = c.i; if (s.t[k] === '.') k = reach(s, k + 1); return { v: [{ t: '_onlyIf', cond: c.v }], i: k }; }   // 602.5b
    // "Spend this mana only to cast ..." and what the mana does when it's spent (106.6)
    if ((j = words(s, i, 'spend this mana only to cast')) >= 0) {
      if (s.t[j] === 'a' || s.t[j] === 'an') j = reach(s, j + 1); const tg = typeGroup(s, j, { and: true }); if (!tg || !tg.spell) return null; const only = Object.assign({}, tg.v), spec = { only }; j = tg.i; let e;
      if ((e = words(s, j, 'of the chosen type')) >= 0) { only.chosenType = true; j = e; }
      if ((e = words(s, j, ', and that spell can\'t be countered')) >= 0) { spec.rider = { cantBeCountered: true }; j = e; }
      if ((e = words(s, j, 'or activate an ability of a')) >= 0 || (e = words(s, j, 'or activate an ability of an')) >= 0) { const g2 = typeGroup(s, e), k = g2 && !g2.card && !g2.spell ? words(s, g2.i, 'source') : -1; if (k < 0) return null; spec.orAbility = Object.assign({}, g2.v); j = k; if ((e = words(s, j, 'of the chosen type')) >= 0) { spec.orAbility.chosenType = true; j = e; } }
      j = words(s, j, '.'); return j < 0 ? null : { v: [{ t: '_manaSpec', spec }], i: j };
    }
    if ((j = words(s, i, 'when that mana is spent to cast a creature spell that shares a creature type with your commander ,')) >= 0) {   // 106.6a
      const c = clause(s, j); if (!c || s.specs.length) return null; let k = c.i; if (s.t[k] === '.') k = reach(s, k + 1); return { v: [{ t: '_manaSpec', spec: { rider: { group: { types: ['creature'] }, sharesTypeWithCommander: true, effect: c.v } } }], i: k };
    }
    if ((j = words(s, i, 'if any of that mana is spent on a')) >= 0) {
      const tg = typeGroup(s, j); if (!tg || !tg.spell) return null; const e = words(s, tg.i, ', it gains'), kl = e >= 0 ? keywordList(s, e) : null; j = kl ? words(s, kl.i, 'until end of turn .') : -1;
      return j < 0 ? null : { v: [{ t: '_manaSpec', spec: { rider: { group: tg.v, gains: kl.v } } }], i: j };
    }
    if ((j = words(s, i, 'this ability triggers only once each turn')) >= 0) { if (s.t[j] === '.') j = reach(s, j + 1); return { v: [{ t: '_once' }], i: j }; }   // 603.2h
    if ((j = words(s, i, 'activate only once each turn')) >= 0) { if (s.t[j] === '.') j = reach(s, j + 1); return { v: [{ t: '_once' }], i: j }; }   // 602.5b
    if ((j = words(s, i, 'activate only as a sorcery')) >= 0) { if (s.t[j] === '.') j = reach(s, j + 1); return { v: [{ t: '_sorcery' }], i: j }; }   // 602.5d
    if ((j = words(s, i, 'this ability costs')) >= 0) { const c = costsLess(s, j, 'to activate'); if (!c) return null; let k = c.i; if (s.t[k] === '.') k = reach(s, k + 1); return { v: [{ t: '_costLess', less: c.v }], i: k }; }   // 602.2b, 601.2f
    if ((j = words(s, i, 'then')) >= 0) i = j;
    const dur = [['until end of turn ,', 'eot'], ['until the end of your next turn ,', 'endYourNextTurn'], ['until your next turn ,', 'yourNextTurn']];
    // every action under the lead-in must be one that lasts for that time; anything else isn't read (no duration is ever dropped)
    for (const [w, d] of dur) if ((j = words(s, i, w)) >= 0) {
      const before = s.duration; s.duration = d; const b = clauses(s, j); s.duration = before;
      return b && !b.instead && b.v.every(st => ['grant', 'continuous', 'playerEffect', 'permitCast', 'setX'].includes(st.t)) && b.v.some(st => st.t !== 'setX') ? b : null;
    }
    if ((j = words(s, i, 'if')) >= 0) {   // an "If ...," sentence; one that changes an earlier sentence ("If that spell is countered this way, ...") is a clause of its own
      const k0 = save(s), c = condition(s, j), k = c ? words(s, c.i, ',') : -1;
      const ins = c && k >= 0 ? words(s, k, 'instead') : -1;   // "If ~ was bargained, instead it deals 3 damage to that permanent and you scry 1."
      if (ins >= 0) { s.insteadIt = true; const b = clauses(s, ins); s.insteadIt = false; return b && !b.instead ? { v: [{ t: '_instead', cond: c.v, body: b.v }], i: b.i } : null; }
      if (c && k >= 0) { const b = clauses(s, k); if (!b) return null; if (b.instead) return b.instead.cond ? null : { v: [{ t: '_instead', cond: c.v, body: b.v }], i: b.i }; return { v: [{ t: 'if', cond: c.v, body: b.v }], i: b.i }; }
      restore(s, k0);
    }
    const b = clauses(s, i);
    if (b && b.instead) return b.instead.cond ? { v: [{ t: '_instead', cond: b.instead.cond, body: b.v }], i: b.i } : null;   // "... instead if <condition>."
    return b;
  }
  function clauses(s, i) {
    const out = [], before = s.lastObj; let j = i;
    for (;;) {
      const c = clause(s, j); if (!c) return null;
      out.push(...c.v);
      j = c.i;
      const k = words(s, j, ', then'); if (k >= 0) { j = k; continue; }
      const a = words(s, j, 'and'); if (a >= 0 && clause(Object.assign({}, s, { specs: [] }), a)) { j = a; continue; }
      const cm = s.t[j] === ',' ? (s.t[j + 1] === 'and' ? j + 2 : j + 1) : -1;   // "A, B, and C": one after the other, in the order written (608.2c)
      if (cm > 0 && clause(Object.assign({}, s, { specs: [] }), cm)) { j = reach(s, cm); continue; }
      break;
    }
    { const w = words(s, j, ', where x is'); if (w >= 0) { const now = s.lastObj; if (now && now.bound === 'created') s.lastObj = before;   // "create X tokens, where X is its power": not the tokens this makes
      const q = quantity(s, w); if (!q || q.v.x) return null; s.lastObj = now;
      // an X in what can be targeted ("up to X target creatures", "with mana value X or less") is needed as the targets are chosen, before anything resolves
      const put = x => { for (const k in x) if (x[k] && typeof x[k] === 'object') { if (x[k].x === true) x[k] = E.clone(q.v); else put(x[k]); } }; if (JSON.stringify(s.specs).includes('"x":true')) { if (JSON.stringify(q.v).includes('"target"')) return null; put(s.specs); }
      out.unshift({ t: 'setX', n: q.v }); j = q.i; } }
    // "... instead" / "... instead if <condition>": this sentence replaces the one before it (614.1a); effectLine puts them together
    let instead = null;
    { const w = words(s, j, 'instead'); if (w >= 0) { j = w; instead = {}; const f = words(s, j, 'if'); if (f >= 0) { const c = condition(s, f); if (!c) return null; instead.cond = c.v; j = c.i; } } }
    let body = out, d;
    if ((d = words(s, j, 'at the beginning of the next end step')) >= 0) { body = [{ t: 'delayed', trigger: { on: 'step', step: 'end' }, body: out }]; j = d; }   // a delayed triggered ability (603.7), e.g. "Sacrifice it at the beginning of the next end step."
    else if ((d = words(s, j, 'at the beginning of the next turn\'s upkeep')) >= 0) { body = [{ t: 'delayed', trigger: { on: 'step', step: 'upkeep', nextTurn: true }, body: out }]; j = d; }
    if (s.t[j] === '.') j = reach(s, j + 1);
    return { v: body, i: j, instead };
  }
  // Sentences until the end of the line. Some sentences change an earlier one ("They can't be regenerated.", "The flashback cost is ...", 608.2c).
  // prior: the steps of the spell's earlier lines, so a sentence can change the one before it across lines (s.lastStart says where that one starts).
  function effectLine(s, i, prior) {
    const out = prior ? prior.slice() : []; let j = i, lastStart = prior ? s.lastStart || 0 : 0;
    while (j < s.t.length) {
      const r = sentence(s, j); if (!r) return null;
      const start = out.length;
      for (const step of r.v) {
        // "If ~ was kicked, it deals 4 damage instead.": one effect or the other as it resolves (614.1a)
        if (step.t === '_instead') { if (lastStart >= out.length) return null; const prev = out.splice(lastStart); if (/"bound":"(found|put|looked|picked)"/.test(JSON.stringify(step.body)) && !/"bind":"(found|put|looked|picked)"/.test(JSON.stringify([step.body, out]))) return null; out.push({ t: 'if', cond: step.cond, body: step.body, else: prev }); continue; }
        if (step.t === '_counteredExile') { const find2 = list => { for (let k = list.length - 1; k >= 0; k--) { const x = list[k]; if (x.t === 'counter') return x; if (x.body) { const y = find2(x.body); if (y) return y; } } return null; }; const c = find2(out); if (!c || c.exileInstead) return null; c.exileInstead = true; continue; }
        if (step.t === '_manaSpec') { const m = out[out.length - 1]; if (!m || m.t !== 'addMana') return null; m.spec = Object.assign({}, m.spec, step.spec); continue; }
        if (step.t === '_sorcery') { s.sorcery = true; continue; }
        if (step.t === '_once') { s.once = true; continue; }
        if (step.t === '_stillLand') { let c = out[out.length - 1]; if (c && c.t === 'if' && !c.else) c = c.body[c.body.length - 1]; const L = c && c.t === 'continuous' ? c.layers.find(x => x.op.setTypes) : null; if (!L) return null; L.op.addTypes = L.op.setTypes; delete L.op.setTypes; continue; }
        if (step.t === '_costLess') { if (s.costLess) return null; s.costLess = step.less; continue; }
        if (step.t === '_onlyIf') { if (s.onlyIf) return null; s.onlyIf = step.cond; continue; }
        if (step.t === '_noRegen') { const d = out.slice().reverse().find(x => x.t === 'destroy'); if (!d) return null; d.noRegen = true; continue; }
        if (step.t === '_flashbackCostIsManaCost') { const gr = out.slice().reverse().find(x => x.t === 'grant' && x.ability.name === 'flashback' && x.ability.cost == null); if (!gr) return null; gr.ability.cost = 'manaCost'; continue; }
        out.push(step);
      }
      if (out.length > start) lastStart = start;
      j = r.i;
    }
    s.lastStart = lastStart;
    // "gains flashback" needs its cost: without one the ability isn't read (702.34a)
    const open = JSON.stringify(out).includes('"name":"flashback","cost":null');
    return open ? null : { v: out, i: j };
  }

  // "{2} less to cast if it targets a blue spell", "{1} less to activate for each legendary creature you control" (601.2f): v = { n, times, ifTargets }
  function costsLess(s, i, verb) {
    { const r = first(s, i, MORE.less.map(f => (a, b) => f(a, b, verb))); if (r) return r; }
    const m = manaSymbols(s, i); if (!m || m.v.length !== 1 || !/^\d+$/.test(m.v[0])) return null;
    let j = words(s, m.i, 'less ' + verb); if (j < 0) return null;
    const out = { n: +m.v[0] }; let e;
    if ((e = words(s, j, 'if it targets a')) >= 0 || (e = words(s, j, 'if it targets an')) >= 0) { const tg = typeGroup(s, e); if (!tg || tg.card) return null; out.ifTargets = Object.assign({}, tg.v, { zone: tg.spell ? 'stack' : 'battlefield' }); return { v: out, i: tg.i }; }
    if ((e = words(s, j, 'for each')) >= 0) {
      const tg = typeGroup(s, e); if (!tg || tg.card || tg.spell) return null; const c = controlled(s, tg.i, tg.v);
      const p = words(s, c.i, 'that could produce'); if (p >= 0) { const k = manaSymbols(s, p); if (!k || k.v.length !== 1 || /^(\d+|X)$/.test(k.v[0])) return null; out.times = { couldProduce: k.v[0], among: { all: c.v } }; return { v: out, i: k.i }; }
      out.times = { count: { all: c.v } }; return { v: out, i: c.i };
    }
    return null;
  }

  // ---------- costs ----------
  // "{2}, {T}, Sacrifice ~:" — or a loyalty cost "+2:", "-5:", "0:" (606.4)
  function cost(s, i) {
    if (s.t[i] && /^([+-]\d+|0)$/.test(s.t[i]) && s.t[i + 1] === ':') return { v: { tap: false, mana: null, loyalty: +s.t[i] }, i: reach(s, i + 2) };
    const c = { tap: false, mana: null }; let j = i, any = false;
    for (;;) {
      let e;
      const more = first(s, j, MORE.cost.map(f => (a, b) => f(a, b, c)));
      if (more) { Object.assign(c, more.v); j = more.i; any = true; }
      else if (s.t[j] === '{t}') { c.tap = true; j = reach(s, j + 1); any = true; }
      else if ((e = words(s, j, 'sacrifice ~')) >= 0) { c.sacrificeSelf = true; j = e; any = true; }
      else if ((e = words(s, j, 'sacrifice')) >= 0 && ['a', 'an', 'another'].includes(s.t[e])) {   // "Sacrifice a creature", "Sacrifice another creature or artifact" (a cost, 601.2h)
        const other = s.t[e] === 'another', tg = typeGroup(s, reach(s, e + 1)); if (!tg || tg.card || tg.spell || c.sacrifice) break;
        c.sacrifice = Object.assign({}, tg.v, other ? { other: true } : {}); j = tg.i; any = true;
      }
      else if ((e = words(s, j, 'exert ~')) >= 0) { c.exert = true; j = e; any = true; }   // 701.43
      else if ((e = words(s, j, 'discard ~')) >= 0) { c.discardSelf = true; j = e; any = true; }   // only from your hand (113.6m)
      else if ((e = words(s, j, 'exile ~ from your graveyard')) >= 0) { c.exileSelf = true; j = e; any = true; }   // only from your graveyard
      else if ((e = words(s, j, 'discard a card')) >= 0) { c.discard = 1; j = e; any = true; }   // "Discard a card:"
      else if ((e = words(s, j, 'exile')) >= 0 && number(s, e) && words(s, number(s, e).i, 'cards from your graveyard') >= 0) { const n = number(s, e); if (typeof n.v !== 'number') break; c.exileGraveyard = n.v; j = words(s, n.i, 'cards from your graveyard'); any = true; }
      else if ((e = words(s, j, 'tap an untapped')) >= 0) { const tg = typeGroup(s, e), k = tg && !tg.card && !tg.spell ? words(s, tg.i, 'you control') : -1; if (k < 0) break; c.tapOther = tg.v; j = k; any = true; }   // "Tap an untapped creature you control"
      else if ((e = words(s, j, 'pay')) >= 0 && number(s, e) && words(s, number(s, e).i, 'life') >= 0) { const n = number(s, e); if (typeof n.v !== 'number') break; c.life = n.v; j = words(s, n.i, 'life'); any = true; }
      else { const m = manaSymbols(s, j); if (!m) break; c.mana = (c.mana || []).concat(m.v); j = m.i; any = true; }
      if (s.t[j] === ',') { j = reach(s, j + 1); continue; }
      break;
    }
    return any && s.t[j] === ':' ? { v: c, i: j + 1 } : null;
  }

  // ---------- triggers ----------
  // One trigger condition. Several can share one ability: "When ~ enters and whenever an opponent draws a card ...," (603.1)
  function triggerCond(s, i) {
    let j;
    if ((j = words(s, i, 'whenever ~ enters or attacks')) >= 0) return { v: { on: 'any', of: [{ on: 'enters', self: true }, { on: 'attacks', self: true }] }, i: j };
    if ((j = words(s, i, 'whenever you attack ,')) >= 0) return { v: { on: 'youAttack' }, i: j - 1 };   // 508.3d
    if ((j = words(s, i, 'whenever you cast your second spell each turn')) >= 0) { s.lastObj = s.thatSpell = 'eventObject'; return { v: { on: 'cast', by: 'you', nth: 2 }, i: j }; }
    if ((j = words(s, i, 'whenever an opponent searches their library')) >= 0) { s.lastPlayer = 'eventPlayer'; return { v: { on: 'searches' }, i: j }; }
    for (const [w, step, whose] of [['at the beginning of combat on your turn', 'beginning of combat', 'you'], ['at the beginning of your end step', 'end', 'you'], ['at the beginning of your draw step', 'draw', 'you'], ['at the beginning of each opponent\'s draw step', 'draw', 'opponent'], ['at the beginning of each opponent\'s upkeep', 'upkeep', 'opponent'], ['at the beginning of each end step', 'end', null]])
      if ((j = words(s, i, w)) >= 0) { if (whose === 'opponent') s.lastPlayer = 'activePlayer'; return { v: Object.assign({ on: 'step', step }, whose ? { whose } : {}), i: j }; }
    if ((j = words(s, i, 'whenever one or more')) >= 0) {
      const kind = counterKind(s.t[j]), c = kind ? words(s, j + 1, 'counters are put on ~') : -1; if (c >= 0) return { v: { on: 'countersPut', kind }, i: c };
      { const o = words(s, j, 'other'), tg = typeGroup(s, o >= 0 ? o : j); if (tg && !tg.card && !tg.spell) { const c2 = controlled(s, tg.i, tg.v), e = words(s, c2.i, 'die'); if (e >= 0) return { v: { on: 'leaves', to: 'graveyard', dies: true, batch: true, group: Object.assign({}, c2.v, o >= 0 ? { other: true } : {}) }, i: e }; } }   // "whenever one or more other Cats you control die"
      let k = words(s, j, 'permanent cards'), group = k >= 0 ? { anyType: E.PERMANENT_TYPES } : null; if (k < 0) { const tg = typeGroup(s, j); if (tg && tg.card) { k = tg.i; group = tg.v; } }
      if (k >= 0 && (k = words(s, k, 'are put into your graveyard from anywhere')) >= 0) { const v = { on: 'toYourGraveyard', group, batch: true }, w = words(s, k, 'while ~ has a'); if (w >= 0) { const wk = counterKind(s.t[w]), e = wk ? words(s, w + 1, 'counter on it') : -1; if (e < 0) return null; v.whileCounter = wk; k = e; } return { v, i: k }; }
      return null;
    }
    // "whenever a creature you control with a +1/+1 counter on it leaves the battlefield" (looks back, 603.10a)
    if ((j = words(s, i, 'whenever a')) >= 0 || (j = words(s, i, 'whenever another')) >= 0) {
      const other = s.t[j - 1] === 'another', tg = typeGroup(s, j);
      if (tg && !tg.card && !tg.spell) { const c = controlled(s, tg.i, tg.v), k = c.v.hasCounter ? words(s, c.i, 'leaves the battlefield') : -1; if (k >= 0) { s.lastObj = 'eventObject'; return { v: { on: 'leaves', group: Object.assign({}, c.v, other ? { other: true } : {}) }, i: k }; } }
    }
    if ((j = words(s, i, 'when ~ enters')) >= 0 || (j = words(s, i, 'whenever ~ enters')) >= 0) return { v: { on: 'enters', self: true }, i: j };
    if ((j = words(s, i, 'when you cast ~')) >= 0) return { v: { on: 'cast', self: true }, i: j };
    // "whenever another creature you control with flying enters"
    for (const [w, other] of [['whenever another', true], ['whenever a', false], ['whenever an', false]]) if ((j = words(s, i, w)) >= 0) {
      const tg = typeGroup(s, j); if (!tg || tg.card || tg.spell) continue; const c = controlled(s, tg.i, tg.v); let k = c.i, v = Object.assign({}, c.v, other ? { other: true } : {});
      const f = words(s, k, 'with'), kl = f >= 0 ? keywordList(s, f) : null; if (kl && kl.v.length === 1) { v.keyword = kl.v[0].name; k = kl.i; }
      k = words(s, k, 'enters'); if (k >= 0) { s.lastObj = 'eventObject'; return { v: { on: 'enters', group: v }, i: k }; }
    }
    if ((j = words(s, i, 'when ~ enter ,')) >= 0) return { v: { on: 'enters', self: true }, i: j - 1 };   // a plural name
    if ((j = words(s, i, 'whenever you cast a')) >= 0 || (j = words(s, i, 'whenever you cast an')) >= 0) { const tg = typeGroup(s, j); if (tg && tg.spell) { s.lastObj = s.thatSpell = 'eventObject'; return { v: { on: 'cast', by: 'you', spell: { group: tg.v } }, i: tg.i }; } }
    if ((j = words(s, i, 'whenever you sacrifice a token')) >= 0) return { v: { on: 'sacrifices', group: { isToken: true } }, i: j };
    if ((j = words(s, i, 'whenever you sacrifice a')) >= 0 || (j = words(s, i, 'whenever you sacrifice an')) >= 0) { const tg = typeGroup(s, j); if (tg && !tg.card && !tg.spell) return { v: { on: 'sacrifices', group: tg.v }, i: tg.i }; }
    if ((j = words(s, i, 'whenever a creature you control or a creature spell you control becomes the target of a spell or ability an opponent controls')) >= 0) return { v: { on: 'yourCreatureTargeted' }, i: j };
    if ((j = words(s, i, 'whenever an opponent casts a spell')) >= 0) { s.lastPlayer = 'eventPlayer'; s.lastObj = 'eventObject'; return { v: { on: 'cast', by: 'opponent' }, i: j }; }
    if ((j = words(s, i, 'whenever a player casts a spell ,')) >= 0) { s.lastPlayer = 'eventPlayer'; s.lastObj = 'eventObject'; return { v: { on: 'cast', by: 'any' }, i: j - 1 }; }
    if ((j = words(s, i, 'whenever a player casts a spell with mana value equal to')) >= 0) {
      const q = quantity(s, j); if (!q || !q.v.countersOnSelf) return null;
      s.lastPlayer = 'eventPlayer'; s.lastObj = 'eventObject';
      return { v: { on: 'cast', by: 'any', spell: { mvEqualsCounters: q.v.countersOnSelf } }, i: q.i };
    }
    // 400.7e: "it" is the card in the graveyard it went to
    if ((j = words(s, i, 'when ~ is put into a graveyard from the battlefield')) >= 0) { s.lastObj = 'eventObject'; return { v: { on: 'leaves', self: true, to: 'graveyard' }, i: j }; }
    if ((j = words(s, i, 'when ~ dies')) >= 0 || (j = words(s, i, 'whenever ~ dies')) >= 0) { s.lastObj = 'eventObject'; s.diedSelf = true; return { v: { on: 'leaves', self: true, to: 'graveyard', dies: true }, i: j }; }   // 700.4
    if ((j = words(s, i, 'at the beginning of your upkeep')) >= 0) return { v: { on: 'step', step: 'upkeep', whose: 'you' }, i: j };
    // "becomes the target of a spell (or ability)" (603.2e); "that spell" is the spell that targeted it, "it" the object itself
    for (const w of ['when', 'whenever']) {
      if ((j = words(s, i, w + ' ~ becomes the target of a spell or ability')) >= 0) { s.lastObj = 'self'; s.thatSpell = 'eventObject'; return { v: { on: 'becomesTarget', self: true, of: 'spellOrAbility' }, i: j }; }
      if ((j = words(s, i, w + ' ~ becomes the target of a spell')) >= 0) { s.lastObj = 'self'; s.thatSpell = 'eventObject'; return { v: { on: 'becomesTarget', self: true, of: 'spell' }, i: j }; }
    }
    if ((j = words(s, i, 'whenever ~ deals combat damage to a player or planeswalker')) >= 0) return { v: { on: 'dealsCombatDamage', to: 'playerOrPlaneswalker' }, i: j };
    if ((j = words(s, i, 'whenever ~ deals combat damage to a player')) >= 0) { s.lastPlayer = 'eventPlayer'; return { v: { on: 'dealsCombatDamage', to: 'player' }, i: j }; }
    if ((j = words(s, i, 'whenever ~ attacks')) >= 0) { const f = words(s, j, 'for the first time each turn'); return { v: Object.assign({ on: 'attacks', self: true }, f >= 0 ? { firstEachTurn: true } : {}), i: f >= 0 ? f : j }; }
    if ((j = words(s, i, 'whenever an opponent draws a card')) >= 0) {
      const e = words(s, j, 'except the first one they draw in each of their draw steps');
      s.lastPlayer = 'eventPlayer';
      return { v: { on: 'draws', who: 'opponent', exceptFirstInDrawStep: e >= 0 }, i: e >= 0 ? e : j };
    }
    // "whenever an instant or sorcery card leaves your graveyard"
    if ((j = words(s, i, 'whenever a')) >= 0 || (j = words(s, i, 'whenever an')) >= 0) {
      const tg = typeGroup(s, j);
      if (tg) { const k = tg.card ? tg.i : words(s, tg.i, 'card'); if (k >= 0) { const e = words(s, k, 'leaves your graveyard'); if (e >= 0) return { v: { on: 'leavesZone', from: 'graveyard', owner: 'you', cardsOnly: true, group: tg.v }, i: e }; } }
    }
    return null;
  }
  function trigger(s, i) {
    const conds = []; let j = i;
    for (;;) {
      const k0 = save(s), done = r => r && (s.t[r.i] === ',' || (s.t[r.i] === 'and' && ['when', 'whenever', 'at'].includes(s.t[r.i + 1])));
      let c = triggerCond(s, j); if (!done(c)) { restore(s, k0); c = null; for (const f of MORE.trigger) { const r = f(s, j); if (done(r)) { c = r; break; } restore(s, k0); } }
      if (!c) return null;
      conds.push(c.v); j = c.i;
      if (s.t[j] === 'and' && ['when', 'whenever', 'at'].includes(s.t[j + 1])) { j = reach(s, j + 1); continue; }
      break;
    }
    const k = words(s, j, ','); if (k < 0) return null;
    if (s.lastObj == null && conds.every(c => c.self || (c.on === 'any' && c.of.every(x => x.self)))) s.lastObj = 'self';   // "When ~ enters, it ..."
    return { v: conds.length === 1 ? conds[0] : { on: 'any', of: conds }, i: k };
  }

  // ---------- static abilities and replacement effects ----------
  const STATICS = [
    // 604.3: "~'s power is equal to <quantity> and its toughness is equal to that number plus 1."
    (s, i) => {
      let j = words(s, i, '~\'s power is equal to'); if (j < 0) return null;
      const q = quantity(s, j); if (!q) return null;
      j = words(s, q.i, 'and its toughness is equal to that number plus'); if (j < 0) return null;
      const n = number(s, j); if (!n) return null;
      j = words(s, n.i, '.'); if (j < 0) return null;
      return { v: { kind: 'static', cda: true, layers: [{ layer: '7a', op: { pt: [q.v, { plus: [q.v, n.v] }] } }] }, i: j };
    },
    // 305.7: "Nonbasic lands are Mountains."
    (s, i) => {
      const tg = typeGroup(s, i); if (!tg || !tg.v.types || tg.v.types[0] !== 'land') return null;
      let j = words(s, tg.i, 'are'); if (j < 0) return null;
      const st = SUBTYPE_PLURAL[s.t[j]]; if (!st) return null; j = reach(s, j + 1);
      j = words(s, j, '.'); if (j < 0) return null;
      return { v: { kind: 'static', layers: [{ layer: '4', affects: tg.v, op: { setLandTypes: [st] } }] }, i: j };
    },
    // "Each other non-Aura enchantment is a creature in addition to its other types and has base power and base toughness each equal to its mana value."
    (s, i) => {
      let j = words(s, i, 'each other'); if (j < 0) return null;
      const tg = typeGroup(s, j); if (!tg) return null;
      j = words(s, tg.i, 'is a creature in addition to its other types and has base power and base toughness each equal to its mana value .'); if (j < 0) return null;
      const grp = Object.assign({ other: true }, tg.v);
      return { v: { kind: 'static', layers: [{ layer: '4', affects: grp, op: { addTypes: ['creature'] } }, { layer: '7b', affects: grp, op: { basePtFromManaValue: true } }] }, i: j };
    },
    // "Enchanted creature gets +2/+0 and has trample." (layers 6 and 7c), "Creatures you control get +1/+1."
    (s, i) => {
      let j = words(s, i, 'enchanted creature'), grp, plural = false; if (j < 0) j = words(s, i, 'equipped creature');   // 301.5a
      if (j >= 0) grp = { attachedBySrc: true, types: ['creature'] };
      else { const tg = typeGroup(s, i); if (!tg || tg.card || !tg.v.types || tg.v.types[0] !== 'creature' || s.t[tg.i - 1] !== 'creatures') return null; const c = controlled(s, tg.i, tg.v); grp = c.v; j = c.i; plural = true; }
      const layers = []; let e;
      if ((e = words(s, j, plural ? 'get' : 'gets')) >= 0 && s.t[e] && /^[+-]\d+\/[+-]\d+$/.test(s.t[e])) {
        const [p, t] = s.t[e].split('/').map(Number); layers.push({ layer: '7c', affects: grp, op: { mod: [p, t] } }); j = reach(s, e + 1);
        if ((e = words(s, j, 'and')) >= 0) j = e; else j = -j - 1;
      }
      if (j >= 0) { const h = words(s, j, plural ? 'have' : 'has'); if (h < 0) return null; const q = quoted(s, h); if (q) { layers.push({ layer: '6', affects: grp, op: { addAbilities: [q.v] } }); return { v: { kind: 'static', layers }, i: s.t[q.i] === '.' ? reach(s, q.i + 1) : q.i }; } const kl = keywordList(s, h); if (!kl) return null; layers.push({ layer: '6', affects: grp, op: { addAbilities: kl.v } }); j = kl.i; }
      else j = -j - 1;
      if (!layers.length) return null;
      e = words(s, j, '.'); if (e < 0) return null;
      return { v: { kind: 'static', layers }, i: e };
    },
    // "Creatures entering don't cause abilities to trigger."
    (s, i) => { const tg = typeGroup(s, i, { and: true }); if (!tg || tg.card || tg.spell) return null; const j = words(s, tg.i, 'entering don\'t cause abilities to trigger .'); return j < 0 ? null : { v: { kind: 'static', noEnterTriggers: tg.v }, i: j }; },
    // "Activated abilities of artifacts, creatures, and planeswalkers can't be activated." (602.5; permanents only, mana abilities too)
    (s, i) => { const k = words(s, i, 'activated abilities of'); if (k < 0) return null; const tg = typeGroup(s, k, { each: true, and: true }); if (!tg || tg.card || tg.spell) return null; const j = words(s, tg.i, 'can\'t be activated .'); return j < 0 ? null : { v: { kind: 'static', cantActivate: { group: tg.v } }, i: j }; },
    (s, i) => { const j = words(s, i, 'each opponent can cast spells only any time they could cast a sorcery .'); return j < 0 ? null : { v: { kind: 'static', opponentsSorceryTiming: true }, i: j }; },
    (s, i) => { let j = words(s, i, 'as long as ~ is untapped , each spell that would cost less than'); if (j < 0) return null; const a = number(s, j), k = a ? words(s, a.i, 'mana to cast costs') : -1, b = k >= 0 ? number(s, k) : null; if (!b || typeof b.v !== 'number' || a.v !== b.v) return null; j = words(s, b.i, 'mana to cast .'); return j < 0 ? null : { v: { kind: 'static', spellsCostAtLeast: b.v }, i: j }; },
    (s, i) => { const j = words(s, i, 'if a land is tapped for two or more mana , it produces {c} instead of any other type and amount .'); return j < 0 ? null : { v: { kind: 'static', dampLands: true }, i: j }; },
    (s, i) => { const j = words(s, i, 'each spell a player casts costs {1} more to cast for each other spell that player has cast this turn .'); return j < 0 ? null : { v: { kind: 'static', spellsCostMore: { group: {}, n: 1, perOtherSpell: true } }, i: j }; },
    (s, i) => { const j = words(s, i, 'creature cards in graveyards and libraries can\'t enter the battlefield .'); return j < 0 ? null : { v: { kind: 'static', cagedCreatures: true }, i: j }; },
    (s, i) => { const j = words(s, i, 'players can\'t cast spells from graveyards or libraries .'); return j < 0 ? null : { v: { kind: 'static', noCastFromGraveyard: true }, i: j }; },
    (s, i) => { let j = words(s, i, 'as long as you have'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null; j = words(s, n.i, 'or fewer cards in hand , if you would draw one or more cards , you draw that many cards plus one instead .'); return j < 0 ? null : { v: { kind: 'static', drawPlusOne: { handMax: n.v } }, i: j }; },
    (s, i) => {   // "The first non-Lemur creature spell with flying you cast during each of your turns costs {1} less to cast."
      let j = words(s, i, 'the first'); if (j < 0) return null; const tg = typeGroup(s, j); if (!tg || !tg.spell) return null; j = tg.i; let v = tg.v;
      const w = words(s, j, 'with'); if (w >= 0) { const kl = keywordList(s, w); if (!kl || kl.v.length !== 1) return null; v = Object.assign({}, v, { keyword: kl.v[0].name }); j = kl.i; }
      j = words(s, j, 'you cast during each of your turns costs'); if (j < 0) return null; const m = manaSymbols(s, j); if (!m || m.v.length !== 1 || !/^\d+$/.test(m.v[0])) return null;
      j = words(s, m.i, 'less to cast .'); return j < 0 ? null : { v: { kind: 'static', firstSpellCostsLess: { group: v, n: +m.v[0] } }, i: j };
    },
    // "As an additional cost to cast ~, you may blight 2." / "... you may collect evidence 6."
    (s, i) => { let j = words(s, i, 'as an additional cost to cast ~ , you may'), e; if (j < 0) return null; const b = words(s, j, 'blight'), v = words(s, j, 'collect evidence'); e = Math.max(b, v); if (e < 0) return null; const n = number(s, e); if (!n || typeof n.v !== 'number') return null; j = words(s, n.i, '.'); return j < 0 ? null : { v: { kind: 'static', optionalCost: b >= 0 ? { blight: n.v } : { evidence: n.v } }, i: j }; },
    // Chosen names and types: "As ~ enters, choose a card name." and the abilities that use the choice (607.2d)
    (s, i) => { const j = words(s, i, 'as ~ enters , choose a card name .'); return j < 0 ? null : { v: { kind: 'static', asEnters: 'cardName' }, i: j }; },
    (s, i) => { let j = words(s, i, 'as ~ enters , choose a basic land type . then you may pay'); if (j < 0) return null; const n = number(s, j); if (!n || typeof n.v !== 'number') return null; j = words(s, n.i, 'life . if you don\'t , it enters tapped .'); return j < 0 ? null : { v: { kind: 'static', asEnters: 'basicLandType', entersTapped: { unlessPayLife: n.v } }, i: j }; },
    (s, i) => { const j = words(s, i, '~ is the chosen type .'); return j < 0 ? null : { v: { kind: 'static', layers: [{ layer: '4', self: true, op: { chosenLandType: true } }] }, i: j }; },
    (s, i) => { const j = words(s, i, 'activated abilities of sources with the chosen name can\'t be activated unless they\'re mana abilities .'); return j < 0 ? null : { v: { kind: 'static', cantActivate: { group: { chosenName: true }, anyZone: true, exceptMana: true } }, i: j }; },
    (s, i) => { let j = words(s, i, 'spells with the chosen name cost'); if (j < 0) return null; const m = manaSymbols(s, j); if (!m || m.v.length !== 1 || !/^\d+$/.test(m.v[0])) return null; j = words(s, m.i, 'more to cast .'); return j < 0 ? null : { v: { kind: 'static', spellsCostMore: { group: { chosenName: true }, n: +m.v[0] } }, i: j }; },
    (s, i) => { let j = words(s, i, 'lands with the chosen name have'); if (j < 0) return null; const q = quoted(s, j); if (!q) return null; j = s.t[q.i] === '.' ? reach(s, q.i + 1) : q.i; return { v: { kind: 'static', layers: [{ layer: '6', affects: { types: ['land'], chosenName: true }, op: { addAbilities: [q.v] } }] }, i: j }; },
    (s, i) => { const j = words(s, i, 'your opponents can\'t cast spells during your turn .'); return j < 0 ? null : { v: { kind: 'static', opponentsCantCastYourTurn: true }, i: j }; },
    // "Each player can't cast more than one spell each turn."
    (s, i) => { const k = words(s, i, 'each player can\'t cast more than'); if (k < 0) return null; const n = number(s, k); if (!n || typeof n.v !== 'number') return null; const j = words(s, n.i, (n.v === 1 ? 'spell' : 'spells') + ' each turn .'); return j < 0 ? null : { v: { kind: 'static', spellLimit: n.v }, i: j }; },
    // "~ costs {2} less to cast if it targets a blue spell." (601.2f)
    (s, i) => { let j = words(s, i, '~ costs'); if (j < 0) return null; const c = costsLess(s, j, 'to cast'); if (!c) return null; j = words(s, c.i, '.'); return j < 0 ? null : { v: { kind: 'static', costLess: c.v }, i: j }; },
    (s, i) => { const j = words(s, i, 'as ~ enters , choose a creature type .'); return j < 0 ? null : { v: { kind: 'static', asEnters: 'creatureType' }, i: j }; },
    (s, i) => { const j = words(s, i, '~ enters prepared .'); return j < 0 ? null : { v: { kind: 'static', entersPrepared: true }, i: j }; },
    (s, i) => { const j = words(s, i, 'you may cast ~ from your graveyard using its bestow ability .'); return j < 0 ? null : { v: { kind: 'static', bestowFromGraveyard: true }, i: j }; },
    // "If a black or red permanent, spell, or card not on the battlefield would be put into a graveyard, exile it instead."
    (s, i) => {
      let j = words(s, i, 'if a'); if (j < 0) j = words(s, i, 'if an'); if (j < 0) return null; const colors = [];
      for (;;) { const c = E.COLOR_WORDS[s.t[j]]; if (!c) return null; colors.push(c); j = reach(s, j + 1); if (s.t[j] !== 'or') break; j = reach(s, j + 1); }
      j = words(s, j, 'permanent , spell , or card not on the battlefield would be put into a graveyard , exile it instead .'); return j < 0 ? null : { v: { kind: 'static', replace: { ev: 'move', to: 'graveyard', moveTo: 'exile', group: { colors } } }, i: j };
    },
    // "~ gets +1/+1 for each artifact you control." (layer 7c)
    (s, i) => {
      let j = words(s, i, '~ gets'); if (j < 0 || !/^[+-]\d+\/[+-]\d+$/.test(s.t[j] || '')) return null; const mod = s.t[j].split('/').map(Number); j = words(s, reach(s, j + 1), 'for each'); if (j < 0) return null;
      const other = s.t[j] === 'other', tg = typeGroup(s, other ? reach(s, j + 1) : j); if (!tg || tg.card || tg.spell) return null; const c = controlled(s, tg.i, tg.v); j = words(s, c.i, '.'); if (j < 0) return null;
      return { v: { kind: 'static', layers: [{ layer: '7c', self: true, op: { mod, by: { count: { all: Object.assign({}, c.v, other ? { other: true } : {}) } } } }] }, i: j };
    },
    // "~ gets +2/+0 for every seven cards in your graveyard." (layer 7c)
    (s, i) => {
      let j = words(s, i, '~ gets'); if (j < 0 || !/^[+-]\d+\/[+-]\d+$/.test(s.t[j] || '')) return null;
      const mod = s.t[j].split('/').map(Number); j = words(s, reach(s, j + 1), 'for every'); if (j < 0) return null;
      const n = number(s, j); if (!n || typeof n.v !== 'number' || n.v < 2) return null;
      j = words(s, n.i, 'cards in your graveyard .'); if (j < 0) return null;
      return { v: { kind: 'static', layers: [{ layer: '7c', self: true, op: { mod, by: { per: [{ graveyardSize: 'you' }, n.v] } } }] }, i: j };
    },
    // 614.1c: "~ enters with X charge counters on it.", "~ enters with a +1/+1 counter on it for each instant and sorcery card exiled with it."
    (s, i) => {
      let j = words(s, i, '~ enters with'); if (j < 0) return null;
      const n = number(s, j); if (!n) return null;
      const kind = counterKind(s.t[n.i]); if (!kind) return null;
      j = words(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' on'); if (j < 0 || !['it', 'him', 'her'].includes(s.t[j])) return null; j = reach(s, j + 1);
      let amount = n.v, e;
      if ((e = words(s, j, 'for each')) >= 0 && n.v === 1) {
        const tg = typeGroup(s, e, { and: true }); if (!tg) return null;
        const k = words(s, tg.card ? tg.i : tg.i, tg.card ? 'exiled with it' : 'card exiled with it'); if (k < 0) return null;
        amount = { exiledWith: tg.v }; j = k;
      }
      j = words(s, j, '.'); if (j < 0) return null;
      return { v: { kind: 'static', entersWith: { kind, n: amount } }, i: j };
    },
    // 707.5: "You may have ~ enter as a copy of any creature on the battlefield, except it's an Illusion in addition to its other types and it has "...""
    (s, i) => {
      let j = words(s, i, 'you may have ~ enter as a copy of any'), optional = true;
      if (j < 0) return null;
      const tg = typeGroup(s, j); if (!tg || tg.card) return null;
      j = words(s, tg.i, 'on the battlefield'); let zone = null; if (j < 0) { j = words(s, tg.i, 'card in a graveyard'); if (j < 0) return null; zone = 'graveyard'; }
      const except = {}; let e;
      if ((e = words(s, j, ', except')) >= 0) {
        j = e;
        for (;;) {
          let k;
          if ((k = words(s, j, 'his name is ~')) >= 0 || (k = words(s, j, 'her name is ~')) >= 0 || (k = words(s, j, 'its name is ~')) >= 0) { except.keepName = true; j = k; }
          else if (['it\'s a', 'it\'s an', 'he\'s a', 'he\'s an', 'she\'s a', 'she\'s an'].some(w => (k = words(s, j, w)) >= 0)) {
            // "it's an Illusion" (a subtype) or "it's an artifact" (a card type), in addition to its other types (707.9b)
            if (/^\d+\/\d+$/.test(s.t[k] || '')) { except.pt = s.t[k].split('/').map(Number); k = reach(s, k + 1); }   // 707.9b
            const subs = [], types = []; while (s.t[k] && s.t[k] !== 'in') { if (TYPE_WORD(s.t[k])) types.push(TYPE_WORD(s.t[k])); else if (subtypeWord(s.t[k]) && !types.length) subs.push(subtypeWord(s.t[k])); else return null; k = reach(s, k + 1); }
            let m = -1; for (const w of ['its', 'his', 'her']) if (m < 0) m = words(s, k, 'in addition to ' + w + ' other types'); if (m < 0 || (!subs.length && !types.length)) return null;
            if (subs.length) except.addSubtypes = (except.addSubtypes || []).concat(subs);
            if (types.length) except.addTypes = (except.addTypes || []).concat(types);
            j = m;
          } else if ((k = words(s, j, 'it has')) >= 0) {
            const q = quoted(s, k);
            if (q) { except.addAbilities = (except.addAbilities || []).concat([q.v]); j = q.i; }
            else { const kl = keywordList(s, k); if (!kl) return null; except.addAbilities = (except.addAbilities || []).concat(kl.v); j = kl.i; }
          } else return null;
          if ((k = words(s, j, 'and')) >= 0) { j = k; continue; }
          break;
        }
      }
      if (s.t[j] === '.') j = reach(s, j + 1);
      let thenExile = false; if (zone && (e = words(s, j, 'when you do , exile that card .')) >= 0) { thenExile = true; j = e; }
      return { v: { kind: 'static', entersAsCopy: Object.assign({ optional, of: tg.v, except }, zone ? { zone } : {}, thenExile ? { thenExile } : {}) }, i: j };
    },
    // 614.1c: "~ enters tapped." and "~ enters tapped unless you control two or more other lands."
    (s, i) => {
      let j = words(s, i, '~ enters tapped'); if (j < 0) return null;
      let unless = null; const u = words(s, j, 'unless');
      if (u >= 0) { const c = controlCond(s, u) || turnCond(s, u); if (!c) return null; unless = c.v; j = c.i; }
      j = words(s, j, '.'); if (j < 0) return null;
      return { v: { kind: 'static', entersTapped: unless ? { unless } : {} }, i: j };
    },
    // 614.12: "As ~ enters, you may pay 2 life. If you don't, it enters tapped."
    (s, i) => {
      let j = words(s, i, 'as ~ enters , you may pay'); if (j < 0) return null;
      const n = number(s, j); if (!n || typeof n.v !== 'number') return null;
      j = words(s, n.i, 'life . if you don\'t , it enters tapped .'); if (j < 0) return null;
      return { v: { kind: 'static', entersTapped: { unlessPayLife: n.v } }, i: j };
    },
    // 118.9: "If it's not your turn, you may exile a blue card from your hand rather than pay ~'s mana cost."
    (s, i) => {
      let j = words(s, i, 'if it\'s not your turn , you may exile a'); if (j < 0) return null;
      const tg = typeGroup(s, j); if (!tg || !tg.card) return null;
      j = words(s, tg.i, 'from your hand rather than pay ~\'s mana cost .'); if (j < 0) return null;
      return { v: { kind: 'static', altCost: { cond: { notYourTurn: true }, cost: { mana: null, exileFromHand: { group: tg.v, n: 1 } } } }, i: j };
    },
    // "If you control a commander, you may cast ~ without paying its mana cost." (118.9)
    (s, i) => {
      let j = words(s, i, 'if'); const c = j >= 0 ? controlCond(s, j) : null; if (!c) return null;
      j = words(s, c.i, ', you may cast ~ without paying its mana cost .'); return j < 0 ? null : { v: { kind: 'static', altCost: { cond: c.v, cost: { mana: [] } } }, i: j };
    },
    // 118.8: "As an additional cost to cast ~, discard a card or pay 3 life."
    (s, i) => {
      let j = words(s, i, 'as an additional cost to cast ~ ,'); if (j < 0) return null;
      const oneOf = [];
      for (;;) {
        let e;
        if ((e = words(s, j, 'discard a card')) >= 0) oneOf.push({ discard: 1 });
        else if ((e = words(s, j, 'pay')) >= 0) { const n = number(s, e); if (!n || typeof n.v !== 'number') return null; e = words(s, n.i, 'life'); if (e < 0) return null; oneOf.push({ life: n.v }); }
        else return null;
        j = e; if (s.t[j] === 'or') { j = reach(s, j + 1); continue; }
        break;
      }
      j = words(s, j, '.'); return j < 0 ? null : { v: { kind: 'static', additionalCost: { oneOf } }, i: j };
    },
    (s, i) => { const j = words(s, i, '~ can\'t be countered .'); return j < 0 ? null : { v: { kind: 'static', cantBeCountered: true }, i: j }; },   // 101.2: the spell isn't countered by anything that tries
    // 103.6: "If ~ is in your opening hand, you may begin the game with it on the battlefield."
    (s, i) => { const j = words(s, i, 'if ~ is in your opening hand , you may begin the game with it on the battlefield .'); return j < 0 ? null : { v: { kind: 'static', openingHand: true }, i: j }; },
    // 614.1a: "If a card or token would be put into a graveyard from anywhere, exile it instead." / "...into an opponent's graveyard..."
    (s, i) => {
      let j = words(s, i, 'if a card'), cardsOnly = true, ownerOpponent = false;
      if (j < 0) return null;
      const k = words(s, j, 'or token'); if (k >= 0) { cardsOnly = false; j = k; }
      let m = words(s, j, 'would be put into a graveyard from anywhere ,');
      if (m < 0) { m = words(s, j, 'would be put into an opponent\'s graveyard from anywhere ,'); ownerOpponent = true; }
      if (m < 0) return null;
      m = words(s, m, 'exile it instead .'); if (m < 0) return null;
      return { v: { kind: 'static', replace: { ev: 'move', to: 'graveyard', moveTo: 'exile', cardsOnly, ownerOpponent } }, i: m };
    },
    // Doubling Season's two lines (614.1a)
    (s, i) => { const j = words(s, i, 'if an effect would create one or more tokens under your control , it creates twice that many of those tokens instead .'); return j < 0 ? null : { v: { kind: 'static', replace: { ev: 'tokens', yours: true, times: 2 } }, i: j }; },
    (s, i) => { const j = words(s, i, 'if an effect would put one or more counters on a permanent you control , it puts twice that many of those counters on that permanent instead .'); return j < 0 ? null : { v: { kind: 'static', replace: { ev: 'counters', onYourPermanent: true, times: 2 } }, i: j }; }
  ];

  // ---------- one line: a keyword line, an activated, triggered or static ability, or a spell's text ----------
  // Returns { ability } or { spell } or { fail: s } (s holds how far the grammar got).
  // What a spell's earlier lines leave for its next line: its steps, targets and what "it" and "that player" mean.
  const CARRY = KEEP.concat(['lastStart']);
  const LIBRARY = ['draw', 'mill', 'scry', 'surveil', 'search', 'searchExile', 'explore', 'exileTop', 'putLooked', 'putLookedHand', 'handToLibrary', 'topOrBottom', 'graveyardToBottom', 'shuffle'];
  const movesLibrary = steps => (steps || []).some(x => LIBRARY.includes(x.t) || (x.t !== 'delayed' && (movesLibrary(x.body) || movesLibrary(x.else))));   // what a delayed ability does later isn't this ability's doing
  function lineAbility(tk, isSpell, carry) {
    const kw = keywordLine(tk); if (kw) return { abilities: kw, ability: kw.length === 1 ? kw[0] : null };
    const s = S(tk);
    const c = cost(s, 0);   // activated ability: "<cost>: <effect>" (602.1)
    if (c) {
      const r = effectLine(s, c.i); if (!r) return { fail: s };
      const mana = r.v.some(x => x.t === 'addMana') && !s.specs.length && c.v.loyalty == null && !movesLibrary(r.v);   // 605.1a: it adds mana, has no target, isn't a loyalty ability and moves no card to or from a library (other effects may come with it)
      return { ability: Object.assign({ kind: 'activated', cost: c.v, effect: r.v, targets: s.specs, mana }, s.onlyIf ? { onlyIf: s.onlyIf } : {}, s.costLess ? { costLess: s.costLess } : {}, s.sorcery ? { sorcery: true } : {}, s.once ? { once: true } : {}, c.v.discardSelf || c.v.exileHand ? { zone: 'hand' } : c.v.exileSelf || s.fromYard ? { zone: 'graveyard' } : {}) };
    }
    const t = trigger(s, 0);
    if (t) {
      // an intervening "if" (603.4): "Whenever ..., if ..., ..." is checked as it would trigger and again as it resolves
      let at = t.i, ifCond = null; const f = words(s, t.i, 'if');
      if (f >= 0) { const k0 = save(s), q = condition(s, f), k = q ? words(s, q.i, ',') : -1; if (k >= 0 && !q.v.did && !q.v.revealed) { ifCond = q.v; at = k; } else restore(s, k0); }
      const r = effectLine(s, at); if (!r || s.onlyIf || s.costLess || s.sorcery) return { fail: s };
      if (s.fromYard && !(t.v.on === 'leaves' && t.v.self)) return { fail: s };   // an ability that would have to work from the graveyard (113.6m): only its own death trigger is read so far
      return { ability: Object.assign({ kind: 'triggered', trigger: t.v, effect: r.v, targets: s.specs }, ifCond ? { ifCond } : {}, s.once ? { once: true } : {}) };
    }
    if (isSpell) {
      s.isSpell = true; if (carry) { for (const f of CARRY) s[f] = carry[f]; s.specs = carry.specs.map(x => Object.assign({}, x)); s.far = 0; }
      const r = effectLine(s, 0, carry ? carry.effect : null);
      if (r && !s.onlyIf && !s.costLess && !s.sorcery && !s.once) { const next = { effect: r.v, specs: s.specs }; for (const f of CARRY) next[f] = s[f]; return { spell: { kind: 'spell', effect: r.v, targets: s.specs }, carry: next }; } const s2 = S(tk), st2 = first(s2, 0, STATICS); if (st2 && st2.i === tk.length && (st2.v.cantBeCountered || st2.v.spellToo || st2.v.altCost || st2.v.additionalCost || st2.v.optionalCost || st2.v.costLess)) return { ability: st2.v }; return { fail: s }; }
    const st = first(s, 0, STATICS);
    if (st && st.i === tk.length) return { ability: st.v };
    return { fail: s };
  }

  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7 };
  // The ability words of 207.2c (Comprehensive Rules, 6 November 2026). Each is only a label before an ability.
  E.ABILITY_WORDS = ['adamant', 'addendum', 'alliance', 'battalion', 'battlefront', 'bloodrush', 'celebration', 'channel', 'chroma', 'cohort', 'constellation', 'converge', 'council\'s dilemma',
    'coven', 'delirium', 'descend 4', 'descend 8', 'disappear', 'domain', 'eerie', 'eminence', 'enrage', 'fateful hour', 'fathomless descent', 'federation', 'ferocious', 'flurry', 'formidable',
    'grandeur', 'hellbent', 'heroic', 'imprint', 'infusion', 'inspired', 'join forces', 'kinship', 'landfall', 'lieutenant', 'magecraft', 'metalcraft', 'morbid', 'opus', 'pack tactics', 'paradox',
    'parley', 'radiance', 'raid', 'rally', 'renew', 'repartee', 'revolt', 'rulebreaker', 'secret council', 'seek out', 'spell mastery', 'strange new worlds', 'strive', 'survival', 'sweep',
    'tempting offer', 'threshold', 'undergrowth', 'valiant', 'vivid', 'void', 'will of the council'];
  const ABILITY_WORD = new RegExp('^(?:' + E.ABILITY_WORDS.join('|') + ')\\s+—\\s+', 'i');

  // A flavor word before a triggered ability (207.2d): "Wasp's Sting — When ...". The keywords written the same way do have a meaning, so they stay.
  const FLAVOR_WORD = /^(?!(?:solved|to solve|max speed|visit|prize|boast|exhaust|forecast|power-up|teamwork|companion|cycling|choose|[ivx, ]+|\d)[^—]*—)[A-Z][^—{.:•"]*? — (?=(?:When|Whenever|At|You may have) )/i;

  // The shorter names a legendary card uses for itself (201.5c): two or more words of its name, in order ("Captain Kirk" on Captain James T. Kirk).
  function shortNames(name, text) {
    const ws = name.split(/\s+/), out = new Set();
    for (let a = 0; a < ws.length; a++) for (let b = a + 1; b < ws.length; b++) { const n = ws[a] + ' ' + ws[b]; if (n !== name && !name.includes(n) && new RegExp('(^|[^A-Za-z])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![A-Za-z])').test(text)) out.add(n); }
    // "Loran" on Loran of the Third Path, "Kutzil" on Kutzil, Malamet Exemplar: the first word, if it can't be read as anything else
    const one = /^([A-Z][\w'’-]+) (of|the) /.exec(name); if (one && !/^(The|A|An)$/.test(one[1]) && !subtypeWord(one[1].toLowerCase()) && !TYPE_WORD(one[1].toLowerCase()) && new RegExp('(^|[^A-Za-z])' + one[1] + '(?![A-Za-z])').test(text)) out.add(one[1]);
    return [...out];
  }

  // "Sacrifice this Saga. If you do, ...", "surveil 4. When you do, ..." (608.2c, 603.12): the action before records whether it happened.
  const RECORDS = ['exile', 'bounce', 'sacrifice', 'surveil', 'discardChoose', 'createToken', 'createCopyToken', 'putFromHand', 'returnChoose', 'lookedPick', 'tap', 'mill', 'putOntoBattlefield', 'attach'];
  function markDone(x) {
    if (!x || typeof x !== 'object') return;
    if (Array.isArray(x)) x.forEach((step, i) => {
      if (i && step && ((step.t === 'if' && step.cond && step.cond.did) || (step.t === 'reflexive' && !step.cond))) {
        let p = x[i - 1]; while (p && (p.t === 'if' || p.t === 'may') && p.body && p.body.length) p = p.body[p.body.length - 1];
        if (p && RECORDS.includes(p.t)) p.setsDid = true;
        if (p && step.t === 'reflexive' && (p.t === 'createCopyToken' ? !p.each : p.t === 'createToken' && p.n === 1)) step.perToken = true;
      }
    });
    for (const k of Object.keys(x)) markDone(x[k]);
  }

  // ---------- one face ----------
  E.translateFace = (face, def) => {
    const names = [face.name, def.name];
    if (face.supertypes.includes('legendary') && face.name.includes(',')) names.push(face.name.split(',')[0]);   // a legendary card's short name means the card too (201.5c)
    if (face.supertypes.includes('legendary')) names.push(...shortNames(face.name, face.text || ''));
    const lines = E.prepareText(face.text, names), abilities = [], unread = [], gaps = [], notes = [], miss = (line, s) => { unread.push(s ? unreadText(line, s) : line); gaps.push({ line, tokens: s ? s.t : null, far: s ? s.far : 0 }); };   // gaps: the same, for the deck report (71-gaps.js)
    const isSpell = face.types.includes('instant') || face.types.includes('sorcery');
    const isSaga = face.subtypes.includes('Saga');
    let spell = null, carry = null, said = '', told = 0;
    const tell = () => { for (; told < abilities.length; told++) if (!abilities[told].said) abilities[told].said = said; };   // each ability keeps its line of text, for the players to read ("~" is the card)
    for (let li = 0; li < lines.length; li++) {
      tell(); said = lines[li];
      const pre = E.deckAbility(lines[li]); if (pre) { abilities.push(...pre); continue; }   // partner and the like (702.124)
      const line = lines[li].replace(ABILITY_WORD, '').replace(FLAVOR_WORD, '');   // ability words and flavor words have no rules meaning (207.2c-d)
      // modal: "Choose two —" with its bullet lines (700.2)
      // "Choose one —", "Choose one or both —", and after a trigger or a cost: "Whenever ~ attacks, choose one —", "..., choose one. If you have no cards in hand, choose one or more instead."
      const mm = /^(?:(.+[,:]) )?choose (one or both|one or more|one|two|three)(?: —|\. If (.+), choose one or more instead\.|\. If (.+) as you cast ~, you may choose both instead\.)$/i.exec(line), orBoth = /^choose one\. if ~'s additional cost was paid, choose both instead\.$/i.test(line);
      const priced = isSpell ? /^(spree|tiered)$/i.exec(line) : null;   // each mode has its own additional cost: "+ {1} — ..." (702.172), "• Fira — {2} — ..." (702.183)
      if (mm || orBoth || priced) {
        const word = mm ? mm[2].toLowerCase() : 'one', n = NUMS[word] || 1, modes = [], say = [], costs = []; let s = S([]), bad = false, head = null, instead = null;
        if (mm && mm[1]) {   // the trigger or the cost before it
          s = S(E.tokenize(mm[1])); const t = isSpell ? null : trigger(s, 0), c = isSpell || t ? null : cost(s, 0);
          if (t && t.i === s.t.length) head = { kind: 'triggered', trigger: t.v }; else if (c && c.i === s.t.length) head = { kind: 'activated', cost: c.v, mana: false }; else { miss(line, s); bad = true; }
        } else if (mm && !isSpell) { miss(line); bad = true; }
        if (mm && (mm[3] || mm[4])) { const s2 = S(E.tokenize(mm[3] || mm[4])), q = condition(s2, 0); if (q && q.i === s2.t.length && !q.v.did && !q.v.revealed) instead = { cond: q.v, n: 1 }; else { miss(line, s2); bad = true; } }
        const known = {}; for (const f of ['lastObj', 'lastPlayer', 'thatSpell', 'thatMany']) known[f] = s[f];
        while (li + 1 < lines.length && /^[•+]/.test(lines[li + 1])) {
          li++; let text = lines[li].replace(/^[•+]\s*/, '');
          if (priced) { const cm = /^(?:[^—{]*? — )?((?:\{[^}]+\})+) — (.*)$/.exec(text); if (!cm) { miss(lines[li]); bad = true; continue; } costs.push(cm[1].match(/[^{}]+/g)); text = cm[2]; }
          s.t = E.tokenize(text.replace(ABILITY_WORD, '').replace(/^[A-Z][^—{.]*? — (?!\{)/, '')); s.far = 0; s.mode = modes.length; Object.assign(s, known);   // a mode's name is a flavor word (207.2d)
          s.once = s.sorcery = false; s.onlyIf = s.costLess = null; const r = effectLine(s, 0); if (!r || s.once || s.sorcery || s.onlyIf || s.costLess) { miss(lines[li], s); bad = true; continue; }
          modes.push(r.v); say.push(lines[li].replace(/^[•+]\s*/, ''));
        }
        if (!bad) {
          if (instead) instead.max = modes.length;
          const ab = { kind: 'spell', effect: [Object.assign({ t: 'modal', n, modes, say }, instead ? { instead } : {}, word === 'one or both' ? { max: 2 } : word === 'one or more' ? { max: modes.length } : {}, orBoth ? { nPaid: 2 } : {}, priced ? { costs, max: /spree/i.test(line) ? modes.length : 1 } : {})], targets: s.specs };
          if (isSpell) { spell = mergeSpell(spell, ab); carry = null; } else abilities.push(Object.assign(ab, head));
        }
        continue;
      }
      // chapter abilities of a Saga: "I — ...", "I, II — ..." (715.2)
      const ch = isSaga && /^([IVX]+(?:\s*,\s*[IVX]+)*)\s+—\s+(.*)$/.exec(line);
      if (ch) {
        const ns = ch[1].split(/\s*,\s*/).map(r => ROMAN[r.toLowerCase()]);
        const s = S(E.tokenize(ch[2])), r = ns.every(Boolean) ? effectLine(s, 0) : null;
        if (r && !s.once && !s.sorcery && !s.onlyIf && !s.costLess) abilities.push({ kind: 'triggered', trigger: { on: 'chapter', n: ns }, effect: r.v, targets: s.specs });
        else miss(line, s);
        continue;
      }
      const r = lineAbility(E.tokenize(line), isSpell, isSpell ? carry : null);
      if (r.abilities && isSpell && r.abilities.some(a => a.name === 'ascend')) { miss(line); continue; }   // on an instant or sorcery it's an instruction (702.131a), not built yet
      if (r.abilities) { abilities.push(...r.abilities); continue; }
      if (r.spell) { if (r.carry && (!spell || carry)) { spell = r.spell; carry = r.carry; } else { spell = mergeSpell(spell, r.spell); carry = null; } continue; }
      if (r.ability) { abilities.push(r.ability); continue; }
      miss(line, r.fail);
    }
    tell(); if (spell) abilities.unshift(spell);
    for (const fn of MORE.finish) fn({ face, names, lines, abilities, unread, gaps, isSpell });
    // Evoke's second ability (702.74a): "When this permanent enters, if its evoke cost was paid, its controller sacrifices it."
    if (abilities.some(a => a.kind === 'keyword' && a.name === 'evoke'))
      abilities.push({ kind: 'triggered', trigger: { on: 'enters', self: true }, ifCond: { evoked: true }, effect: [{ t: 'sacrifice', what: 'self', byController: true }], targets: [], name: 'evoke' });
    // Replicate's second ability (702.56a)
    if (abilities.some(a => a.kind === 'keyword' && a.name === 'replicate')) abilities.push({ kind: 'triggered', trigger: { on: 'cast', self: true }, ifCond: { replicated: true }, effect: [{ t: 'copySpell', what: 'self', times: { replicated: true }, newTargets: true }], targets: [], name: 'replicate' });
    // 715.3a: a Saga without read ahead enters with a lore counter.
    if (isSaga && abilities.some(a => a.kind === 'triggered' && a.trigger.on === 'chapter')) abilities.push({ kind: 'static', entersWith: { kind: 'lore', n: 1 }, intrinsic: 'saga' });
    // An Aura needs its enchant ability to be cast or enter (303.4a); without one it isn't read.
    if (face.subtypes.includes('Aura') && !abilities.some(a => a.kind === 'keyword' && a.name === 'enchant') && !unread.length) { unread.push('an Aura without an enchant ability it can read'); gaps.push({ kind: 'aura' }); };
    markDone(abilities);
    return { abilities, unread, gaps, notes };
  };

  // Two lines of one spell (e.g. Ice: "Tap target permanent." "Draw a card.") are one spell ability; target ids are renumbered so they stay apart.
  function mergeSpell(a, b) {
    if (!a) return b;
    const shift = a.targets.length, rename = {};
    b.targets.forEach((t, k) => { rename[t.id] = 't' + (shift + k + 1); });
    const re = x => JSON.parse(JSON.stringify(x), (key, v) => (key === 'target' && rename[v] ? rename[v] : v));
    return { kind: 'spell', effect: a.effect.concat(re(b.effect)), targets: a.targets.concat(b.targets.map(t => Object.assign({}, t, { id: rename[t.id] }))) };
  }

  E.grammar = { S, words, number, first, save, restore, reach, newTarget, cap, subtypeWord, TYPE_WORD, SUBTYPE_PLURAL, typeGroup, controlled, qualities, subtypeAlt, cardQuality, cardQuality1, controlCond, turnCond, mvSuffix, eachGroup, objectRef, playerRef, possessive, allGroup,
    quantity, counterKind, manaSymbols, keywordPart, keywordList, quoted, tokenDesc, becomesDesc, clause, clauses, condition, sentence, effectLine, costsLess, cost, triggerCond, forEach, scaled, lineAbility, allPermanentTypes, thatOne, CLAUSES, STATICS, MORE, LIBRARY };
  E.mergeSpell = mergeSpell;
  E.keywordLine = keywordLine;
  E.shortNames = shortNames;

  // The words from where the grammar stopped: what the card asks for that isn't built yet.
  function unreadText(line, s) {
    if (!s) return line;
    const at = Math.min(s.far, s.t.length - 1);
    return at <= 0 ? line : line + '  [stopped at: "' + s.t.slice(Math.max(0, at - 1), at + 6).join(' ') + '"]';
  }
})(ENGINE);
