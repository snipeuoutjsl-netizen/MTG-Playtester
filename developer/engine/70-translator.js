// The translator (design: "How a card becomes actions"): Split the text into abilities, Read each against Magic's vocabulary and grammar,
// Check that every word is accounted for, Build the game actions. It is rules we write, not an AI model: the same text always gives the same result.
// A sentence the grammar can't read in full is returned in `unread` and the card is not played.
(function (E) {
  'use strict';

  // ---------- Split ----------
  // Reminder text has no rules meaning (207.2). A card's own name in its text means that object (201.5); so do "this creature" and the like.
  const SELF_WORDS = /\bthis (creature|artifact|enchantment|aura|saga|card|spell|land|permanent|token|planeswalker|battle)\b/gi;
  E.prepareText = (text, names) => {
    let t = String(text || '').replace(/\s*\([^()]*\)/g, '');
    for (const n of names.filter(Boolean).sort((a, b) => b.length - a.length)) t = t.split(n).join('~');
    t = t.replace(SELF_WORDS, '~').replace(/−/g, '-');
    return t.split('\n').map(l => l.trim()).filter(Boolean);
  };
  E.tokenize = line => (line.toLowerCase().match(/\{[^}]+\}|~'s|~|[+-]?\d+\/[+-]?\d+|[+-]\d+|[a-z0-9'’-]+|[.,:;—•"]/g) || []).map(w => w.replace(/’/g, '\''));

  // ---------- small parsing helpers (ordered choice, like a PEG) ----------
  const NUMS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
  function S(tokens) { return { t: tokens, far: 0, nextTarget: 1, lastObj: null, lastPlayer: null, lastGroup: null, specs: [], mode: null }; }
  const reach = (s, i) => { if (i > s.far) s.far = i; return i; };
  // words("deals damage to") at i: returns the index after them, or -1
  function words(s, i, str) { const ws = str.split(' '); for (let k = 0; k < ws.length; k++) { if (s.t[i + k] !== ws[k]) return -1; reach(s, i + k + 1); } return i + ws.length; }
  // A failed alternative leaves nothing behind: targets it made and what "it" / "that player" meant are put back.
  const save = s => ({ specs: s.specs.length, nextTarget: s.nextTarget, lastObj: s.lastObj, lastPlayer: s.lastPlayer, lastGroup: s.lastGroup, revealed: s.revealed, chosen: s.chosen });
  const restore = (s, k) => { s.specs.length = k.specs; s.nextTarget = k.nextTarget; s.lastObj = k.lastObj; s.lastPlayer = k.lastPlayer; s.lastGroup = k.lastGroup; s.revealed = k.revealed; s.chosen = k.chosen; };
  function first(s, i, fns) { for (const f of fns) { const k = save(s), r = f(s, i); if (r) return r; restore(s, k); } return null; }
  function number(s, i) { const w = s.t[i]; if (w == null) return null; if (/^\d+$/.test(w)) return { v: +w, i: reach(s, i + 1) }; if (NUMS[w] != null) return { v: NUMS[w], i: reach(s, i + 1) }; if (w === 'x') return { v: { x: true }, i: reach(s, i + 1) }; return null; }
  const newTarget = (s, filter, min = 1, max = 1, extra = {}) => { const id = 't' + s.nextTarget++; s.specs.push(Object.assign({ id, filter, min, max }, s.mode != null ? { mode: s.mode } : {}, extra)); return { target: id }; };

  // ---------- types and groups ----------
  const TYPE_WORD = w => { const x = w.replace(/s$/, ''); return E.CARD_TYPES.includes(x) ? x : x === 'sorcerie' ? 'sorcery' : null; };
  const SUBTYPE_PLURAL = { mountains: 'Mountain', islands: 'Island', plains: 'Plains', swamps: 'Swamp', forests: 'Forest' };

  // "creatures", "nonbasic lands", "non-Aura enchantment", "instant or sorcery card", "nonland card"
  function typeGroup(s, i) {
    const grp = {}; let j = i;
    for (;;) {
      const w = s.t[j]; if (w == null) break;
      if (w === 'nonbasic') { (grp.notSupertypes = grp.notSupertypes || []).push('basic'); j = reach(s, j + 1); continue; }
      if (w === 'basic' || w === 'legendary') { (grp.supertypes = grp.supertypes || []).push(w); j = reach(s, j + 1); continue; }
      if (/^non-?[a-z]+$/.test(w)) { const base = w.replace(/^non-?/, ''); const ty = TYPE_WORD(base); if (ty) (grp.notTypes = grp.notTypes || []).push(ty); else (grp.notSubtypes = grp.notSubtypes || []).push(base[0].toUpperCase() + base.slice(1)); j = reach(s, j + 1); continue; }
      break;
    }
    if ((s.t[j] === 'card' || s.t[j] === 'cards') && j > i) return { v: grp, i: reach(s, j + 1), card: true };   // "nonland card"
    const t1 = s.t[j] && TYPE_WORD(s.t[j]);
    if (!t1) return null;
    j = reach(s, j + 1);
    if (s.t[j] === 'or' && s.t[j + 1] && TYPE_WORD(s.t[j + 1])) { grp.anyType = [t1, TYPE_WORD(s.t[j + 1])]; j = reach(s, j + 2); }
    else grp.types = [t1];
    return { v: grp, i: j };
  }

  // "your opponents control" / "you control" / "an opponent controls"
  function controlled(s, i, grp) {
    let j;
    if ((j = words(s, i, 'your opponents control')) >= 0 || (j = words(s, i, 'an opponent controls')) >= 0) return { v: Object.assign({}, grp, { controller: 'opponent' }), i: j };
    if ((j = words(s, i, 'you control')) >= 0) return { v: Object.assign({}, grp, { controller: 'you' }), i: j };
    return { v: grp, i };
  }

  // ---------- object and player phrases ----------
  // Returns { v: reference, i, kind: 'obj'|'player' } and remembers it for later "it", "its", "that player".
  function objectRef(s, i) {
    let j;
    if ((j = words(s, i, 'any target')) >= 0) return { v: newTarget(s, { kind: 'any' }), i: j, kind: 'obj' };
    if ((j = words(s, i, 'target spell')) >= 0) return { v: newTarget(s, { kind: 'spell' }), i: j, kind: 'obj' };
    if ((j = words(s, i, 'target player')) >= 0) return { v: newTarget(s, { kind: 'player' }), i: j, kind: 'player' };
    if ((j = words(s, i, 'target opponent')) >= 0) return { v: newTarget(s, { kind: 'player', opponent: true }), i: j, kind: 'player' };
    if ((j = words(s, i, 'target')) >= 0) {
      const tg = typeGroup(s, j);
      if (tg && !tg.card && !tg.v.anyType && !['instant', 'sorcery'].includes(tg.v.types[0])) { const c = controlled(s, tg.i, tg.v); return { v: newTarget(s, { kind: 'permanent', group: c.v }), i: c.i, kind: 'obj' }; }
      if ((j = words(s, j, 'permanent')) >= 0) return { v: newTarget(s, { kind: 'permanent' }), i: j, kind: 'obj' };
      return null;
    }
    if ((j = words(s, i, 'that spell')) >= 0 && s.lastObj) return { v: s.lastObj, i: j, kind: 'obj' };
    if ((j = words(s, i, 'it')) >= 0 && s.lastObj) return { v: s.lastObj, i: j, kind: 'obj' };
    if ((j = words(s, i, '~')) >= 0) return { v: 'self', i: j, kind: 'obj' };
    return null;
  }
  function playerRef(s, i) {
    let j;
    if ((j = words(s, i, 'you')) >= 0) return { v: 'you', i: j };
    if ((j = words(s, i, 'that player')) >= 0 && s.lastPlayer) return { v: s.lastPlayer, i: j };
    if ((j = words(s, i, 'its controller')) >= 0 && s.lastObj) return { v: { controllerOf: s.lastObj }, i: j };
    if ((j = words(s, i, 'each opponent')) >= 0) return { v: 'each opponent', i: j };
    if ((j = words(s, i, 'each player')) >= 0) return { v: 'each player', i: j };
    const o = objectRef(s, i); if (o && o.kind === 'player') return { v: o.v, i: o.i };
    return null;
  }
  // "all creatures your opponents control", "all creatures"
  function allGroup(s, i) {
    let j = words(s, i, 'all'); if (j < 0) return null;
    const tg = typeGroup(s, j); if (!tg) return null;
    const c = controlled(s, tg.i, tg.v);
    return { v: { all: c.v }, i: c.i };
  }

  // ---------- quantities ----------
  function quantity(s, i) {
    let j;
    if ((j = words(s, i, 'its power')) >= 0 && s.lastObj) return { v: { powerOf: s.lastObj }, i: j };
    if ((j = words(s, i, 'that spell\'s mana value')) >= 0 && s.lastObj) return { v: { manaValueOf: s.lastObj }, i: j };
    if ((j = words(s, i, 'the number of card types among cards in all graveyards')) >= 0) return { v: { cardTypesInGraveyards: true }, i: j };
    if ((j = words(s, i, 'the number of')) >= 0) { const k = s.t[j]; const e = words(s, j + 1, 'counters on ~'); if (k && e >= 0) return { v: { countersOnSelf: k }, i: e }; }
    return null;
  }

  // ---------- mana ----------
  function manaSymbols(s, i) { const out = []; let j = i; while (s.t[j] && /^\{([WUBRGC]|\d+|X)\}$/i.test(s.t[j])) { out.push(s.t[j].slice(1, -1).toUpperCase()); j = reach(s, j + 1); } return out.length ? { v: out, i: j } : null; }

  // ---------- clauses (one action each) ----------
  const CLAUSES = [
    // "~ deals 3 damage to any target" / "deals 2 damage divided as you choose among one or two targets"
    (s, i) => {
      let j = words(s, i, '~ deals'); if (j < 0) return null;
      const n = number(s, j); if (!n) return null;
      j = words(s, n.i, 'damage'); if (j < 0) return null;
      let k = words(s, j, 'divided as you choose among one or two targets');
      if (k >= 0) { const t = newTarget(s, { kind: 'any' }, 1, 2, { divide: n.v }); s.lastObj = t; return { v: [{ t: 'damage', n: n.v, to: t, divided: true }], i: k }; }
      k = words(s, j, 'to'); if (k < 0) return null;
      const o = objectRef(s, k); if (!o) return null; if (o.kind === 'obj') s.lastObj = o.v; else s.lastPlayer = o.v;
      return { v: [{ t: 'damage', n: n.v, to: o.v }], i: o.i };
    },
    (s, i) => { const j = words(s, i, 'counter'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'counter', what: o.v }], i: o.i }; },
    (s, i) => { let j = words(s, i, 'return'); if (j < 0) return null; const o = objectRef(s, j); if (!o) return null; j = words(s, o.i, 'to its owner\'s hand'); if (j < 0) return null; s.lastObj = o.v; return { v: [{ t: 'bounce', what: o.v }], i: j }; },
    (s, i) => { const j = words(s, i, 'tap'); if (j < 0) return null; const a = allGroup(s, j); if (a) { s.lastGroup = a.v; return { v: [{ t: 'tap', what: a.v }], i: a.i }; } const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'tap', what: o.v }], i: o.i }; },
    (s, i) => { const j = words(s, i, 'destroy'); if (j < 0) return null; const a = allGroup(s, j); if (a) { s.lastGroup = a.v; return { v: [{ t: 'destroy', what: a.v }], i: a.i }; } const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'destroy', what: o.v }], i: o.i }; },
    // "They can't be regenerated." after a destroy (701.19)
    (s, i) => { const j = words(s, i, 'they can\'t be regenerated'); if (j < 0 || !s.lastGroup) return null; return { v: [{ t: '_noRegen' }], i: j }; },
    (s, i) => { const j = words(s, i, 'exile all graveyards'); return j < 0 ? null : { v: [{ t: 'exileGraveyards', whose: 'all' }], i: j }; },
    (s, i) => { const j = words(s, i, 'exile'); if (j < 0) return null; const o = objectRef(s, j); if (!o || o.kind !== 'obj') return null; s.lastObj = o.v; return { v: [{ t: 'exile', what: o.v }], i: o.i }; },
    // "draw a card", "draw three cards", "<player> draws ..."
    (s, i) => {
      let who = 'you', j = words(s, i, 'draw');
      if (j < 0) { const p = playerRef(s, i); if (!p) return null; j = words(s, p.i, 'draws'); if (j < 0) return null; who = p.v; }
      const n = number(s, j); if (!n) return null;
      const k = words(s, n.i, n.v === 1 ? 'card' : 'cards'); if (k < 0) return null;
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
    // "add {G}", "add an amount of {C} equal to <quantity>"
    (s, i) => {
      let j = words(s, i, 'add'); if (j < 0) return null;
      const m = manaSymbols(s, j); if (m && !m.v.includes('X')) return { v: [{ t: 'addMana', mana: m.v }], i: m.i };
      j = words(s, j, 'an amount of'); if (j < 0) return null;
      const k = manaSymbols(s, j); if (!k || k.v.length !== 1) return null;
      const e = words(s, k.i, 'equal to'); if (e < 0) return null;
      const q = quantity(s, e); if (!q) return null;
      return { v: [{ t: 'addMana', kind: k.v[0], amount: q.v }], i: q.i };
    },
    // "Target player reveals their hand."
    (s, i) => { const p = playerRef(s, i); if (!p) return null; const j = words(s, p.i, 'reveals their hand'); if (j < 0) return null; s.lastPlayer = p.v; s.revealed = true; return { v: [{ t: 'revealHand', who: p.v }], i: j }; },
    // "You choose a nonland card from it." (it = the revealed hand)
    (s, i) => {
      let j = words(s, i, 'you choose a'); if (j < 0) j = words(s, i, 'you choose an'); if (j < 0 || !s.revealed) return null;
      const tg = typeGroup(s, j); let grp = null, k;
      if (tg && tg.card) { grp = tg.v; k = tg.i; } else if (tg) { grp = tg.v; k = words(s, tg.i, 'card'); } else k = words(s, j, 'card');
      if (k < 0) return null;
      k = words(s, k, 'from it'); if (k < 0) return null;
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

  // A clause, or "you may <clause>", or "<clause> unless <player> pays <mana>"
  function clause(s, i) {
    let j = words(s, i, 'you may');
    if (j >= 0) { const k = save(s), c = clause(s, j); if (!c) { restore(s, k); return null; } const u = unlessTail(s, c.i); const body = [{ t: 'may', who: 'you', body: c.v }]; return u ? { v: [{ t: 'unless', payer: u.payer, cost: { mana: u.mana }, body }], i: u.i } : { v: body, i: c.i }; }
    const r = first(s, i, CLAUSES); if (!r) return null;
    const u = unlessTail(s, r.i);
    return u ? { v: [{ t: 'unless', payer: u.payer, cost: { mana: u.mana }, body: r.v }], i: u.i } : r;
  }
  function unlessTail(s, i) {
    let j = words(s, i, 'unless'); if (j < 0) return null;
    const p = playerRef(s, j); if (!p) return null;
    j = words(s, p.i, 'pays'); if (j < 0) return null;
    const m = manaSymbols(s, j); if (!m) return null;
    return { payer: p.v, mana: m.v, i: m.i };
  }

  // A sentence: clauses joined by ", then", ending with "." — or a delayed trigger "At the beginning of your next main phase, <clauses>." (603.7)
  function sentence(s, i) {
    let j = words(s, i, 'at the beginning of your next main phase ,');
    if (j >= 0) { const b = clauses(s, j); if (!b) return null; return { v: [{ t: 'delayed', trigger: { on: 'nextMainPhase' }, body: b.v }], i: b.i }; }
    return clauses(s, i);
  }
  function clauses(s, i) {
    const out = []; let j = i;
    for (;;) {
      const c = clause(s, j); if (!c) return null;
      out.push(...c.v);
      j = c.i;
      const k = words(s, j, ', then'); if (k >= 0) { j = k; continue; }
      const a = words(s, j, 'and'); if (a >= 0 && clause(Object.assign({}, s, { specs: [] }), a)) { j = a; continue; }
      break;
    }
    if (s.t[j] === '.') j = reach(s, j + 1);
    return { v: out, i: j };
  }
  // Sentences until the end of the line. The '_noRegen' marker may refer back to an earlier sentence.
  function effectLine(s, i) {
    const out = []; let j = i;
    while (j < s.t.length) {
      const r = sentence(s, j); if (!r) return null;
      for (const step of r.v) {
        if (step.t !== '_noRegen') { out.push(step); continue; }
        const d = out.slice().reverse().find(x => x.t === 'destroy'); if (!d) return null;   // "They can't be regenerated." needs the destroy it speaks of
        d.noRegen = true;
      }
      j = r.i;
    }
    return { v: out, i: j };
  }

  // ---------- costs ----------
  function cost(s, i) {
    const c = { tap: false, mana: null }; let j = i, any = false;
    for (;;) {
      if (s.t[j] === '{t}') { c.tap = true; j = reach(s, j + 1); any = true; }
      else { const m = manaSymbols(s, j); if (!m) break; c.mana = (c.mana || []).concat(m.v); j = m.i; any = true; }
      if (s.t[j] === ',') { j = reach(s, j + 1); continue; }
      break;
    }
    return any && s.t[j] === ':' ? { v: c, i: j + 1 } : null;
  }

  // ---------- triggers ----------
  function trigger(s, i) {
    let j;
    if ((j = words(s, i, 'when ~ enters ,')) >= 0) return { v: { on: 'enters', self: true }, i: j };
    if ((j = words(s, i, 'whenever an opponent casts a spell ,')) >= 0) { s.lastPlayer = 'eventPlayer'; s.lastObj = 'eventObject'; return { v: { on: 'cast', by: 'opponent' }, i: j }; }
    if ((j = words(s, i, 'whenever a player casts a spell with mana value equal to')) >= 0) {
      const q = quantity(s, j); if (!q || !q.v.countersOnSelf) return null;
      const k = words(s, q.i, ','); if (k < 0) return null;
      s.lastPlayer = 'eventPlayer'; s.lastObj = 'eventObject';
      return { v: { on: 'cast', by: 'any', spell: { mvEqualsCounters: q.v.countersOnSelf } }, i: k };
    }
    if ((j = words(s, i, 'when ~ is put into a graveyard from the battlefield ,')) >= 0) return { v: { on: 'leaves', self: true, to: 'graveyard' }, i: j };
    if ((j = words(s, i, 'at the beginning of your upkeep ,')) >= 0) return { v: { on: 'step', step: 'upkeep', whose: 'you' }, i: j };
    return null;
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
    // 614.1c: "~ enters with X charge counters on it."
    (s, i) => {
      let j = words(s, i, '~ enters with'); if (j < 0) return null;
      const n = number(s, j); if (!n) return null;
      const kind = s.t[n.i]; if (!kind || !/^[a-z+\-/0-9]+$/.test(kind)) return null;
      j = words(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' on it .'); if (j < 0) return null;
      return { v: { kind: 'static', entersWith: { kind, n: n.v } }, i: j };
    },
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

  // Keywords the rules core carries out so far (702). Any other keyword leaves the card unread.
  E.KEYWORDS = ['flying', 'reach', 'flash', 'haste', 'vigilance', 'trample', 'lifelink', 'deathtouch', 'first strike', 'double strike', 'defender', 'indestructible', 'hexproof', 'shroud'];
  function keywordLine(tokens) {
    const parts = tokens.join(' ').split(' , '), out = [];
    for (const p of parts) { if (!E.KEYWORDS.includes(p)) return null; out.push({ kind: 'keyword', name: p }); }
    return out;
  }

  // ---------- one face ----------
  E.translateFace = (face, def) => {
    const names = [face.name, def.name];
    if (face.supertypes.includes('legendary') && face.name.includes(',')) names.push(face.name.split(',')[0]);   // a legendary card's short name means the card too (201.5c)
    const lines = E.prepareText(face.text, names), abilities = [], unread = [], notes = [];
    const isSpell = face.types.includes('instant') || face.types.includes('sorcery');
    let spell = null;
    for (let li = 0; li < lines.length; li++) {
      const line = lines[li], tk = E.tokenize(line);
      const kw = keywordLine(tk); if (kw) { abilities.push(...kw); continue; }
      // modal: "Choose two —" with its bullet lines (700.2)
      const mm = /^choose (one|two|three) —$/i.exec(line);
      if (mm) {
        const n = NUMS[mm[1].toLowerCase()], modes = [], s = S([]); let bad = false;
        while (li + 1 < lines.length && lines[li + 1].startsWith('•')) {
          li++; s.t = E.tokenize(lines[li].replace(/^•\s*/, '')); s.far = 0; s.mode = modes.length; s.lastObj = null;
          const r = effectLine(s, 0); if (!r) { unread.push(unreadText(lines[li], s)); bad = true; continue; }
          modes.push(r.v);
        }
        if (!bad) {
          const ab = { kind: isSpell ? 'spell' : 'static', effect: [{ t: 'modal', n, modes }], targets: s.specs };
          if (isSpell) { spell = mergeSpell(spell, ab); } else unread.push(line);
        }
        continue;
      }
      const s = S(tk);
      // activated ability: "<cost>: <effect>" (602.1)
      const c = cost(s, 0);
      if (c) {
        const r = effectLine(s, c.i);
        if (r) { const mana = r.v.length > 0 && r.v.every(x => x.t === 'addMana') && !s.specs.length; abilities.push({ kind: 'activated', cost: c.v, effect: r.v, targets: s.specs, mana }); continue; }
        unread.push(unreadText(line, s)); continue;
      }
      const t = trigger(s, 0);
      if (t) {
        const r = effectLine(s, t.i);
        if (r) { abilities.push({ kind: 'triggered', trigger: t.v, effect: r.v, targets: s.specs }); continue; }
        unread.push(unreadText(line, s)); continue;
      }
      if (isSpell) {
        const r = effectLine(s, 0);
        if (r) { spell = mergeSpell(spell, { kind: 'spell', effect: r.v, targets: s.specs }); continue; }
        unread.push(unreadText(line, s)); continue;
      }
      const st = first(s, 0, STATICS);
      if (st && st.i === tk.length) { abilities.push(st.v); continue; }
      unread.push(unreadText(line, s));
    }
    if (spell) abilities.unshift(spell);
    return { abilities, unread, notes };
  };

  // Two lines of one spell (e.g. Ice: "Tap target permanent." "Draw a card.") are one spell ability; target ids are renumbered so they stay apart.
  function mergeSpell(a, b) {
    if (!a) return b;
    const shift = a.targets.length, rename = {};
    b.targets.forEach((t, k) => { rename[t.id] = 't' + (shift + k + 1); });
    const re = x => JSON.parse(JSON.stringify(x), (key, v) => (key === 'target' && rename[v] ? rename[v] : v));
    return { kind: 'spell', effect: a.effect.concat(re(b.effect)), targets: a.targets.concat(b.targets.map(t => Object.assign({}, t, { id: rename[t.id] }))) };
  }

  // The words from where the grammar stopped: what the card asks for that isn't built yet.
  function unreadText(line, s) {
    const at = Math.min(s.far, s.t.length - 1);
    return at <= 0 ? line : line + '  [stopped at: "' + s.t.slice(Math.max(0, at - 1), at + 6).join(' ') + '"]';
  }
})(ENGINE);
