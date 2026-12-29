// More of Magic's wordings for the translator (70-translator.js), chosen by how much the cards that use them are played. Each is a way of saying something,
// never a card: every card that says it the same way is read. The same rule holds as everywhere: a sentence that isn't read to its last word leaves the card unread.
(function (E) {
  'use strict';
  const G = E.grammar, { number: N, first, save, restore, reach, newTarget, subtypeWord, TYPE_WORD, typeGroup, controlled, qualities, cardQuality, controlCond, turnCond, mvSuffix, eachGroup, allGroup, objectRef, playerRef, quantity, counterKind, manaSymbols, thatOne,
    keywordPart, keywordList, quoted, tokenDesc, clause, condition, cost, forEach, lineAbility, CLAUSES, STATICS, MORE } = G, W = G.words;
  const anyW = (s, i, list) => { for (const w of list) { const j = W(s, i, w); if (j >= 0) return j; } return -1; };   // the first of these that is there
  const count = (s, i) => { const n = N(s, i); return n && typeof n.v === 'number' ? n : null; };
  const isA = (s, i) => s.t[i] === 'a' || s.t[i] === 'an';
  const thing = tg => !!tg && !tg.card && !tg.spell;
  const plural = (s, tg) => /s$/.test(s.t[tg.i - 1] || '');
  const dot = (s, i) => W(s, i, '.');
  const obj = (s, i) => { const o = objectRef(s, i); return o && o.kind === 'obj' ? o : null; };
  // "G cards" after a number: "two basic land cards", "a creature card", "cards"
  function cardsOf(s, i) {
    if (s.t[i] === 'card' || s.t[i] === 'cards') return { v: {}, i: reach(s, i + 1) };
    const tg = typeGroup(s, i, { and: true }); if (!tg || tg.spell || tg.permanent) return null; const j = tg.card ? tg.i : anyW(s, tg.i, ['cards', 'card']); if (j < 0) return null;
    const m = mvSuffix(s, j, tg.v); if (!m) return null; const grp = Object.assign({}, m.v), e = qualities(s, m.i, grp), ch = W(s, e, 'of the chosen type'); if (ch >= 0) grp.chosenType = true; return { v: grp, i: ch >= 0 ? ch : e };
  }
  // "a creature", "two lands", "another permanent", with what else is asked of them
  function someOf(s, i) {
    const other = s.t[i] === 'another', n = other ? { v: 1, i: reach(s, i + 1) } : count(s, i); if (!n) return null; let j = n.i, more = other; if (!other && s.t[j] === 'other') { more = true; j = reach(s, j + 1); }
    const tg = typeGroup(s, j); if (!thing(tg)) return null; const grp = Object.assign({}, tg.v, more ? { other: true } : {}); j = qualities(s, tg.i, grp); return { v: grp, n: n.v, i: j };
  }
  // Who does it: "draw", "you draw", "<player> draws", and "draws" again for the player just named. { who, i }
  function doer(s, i, verb, verbs) {
    let j = W(s, i, verb); if (j < 0) j = W(s, i, 'you ' + verb); if (j >= 0) return { who: 'you', i: j };
    if (s.implied && (j = W(s, i, verbs)) >= 0) return { who: s.implied, i: j };
    const k = save(s), p = playerRef(s, i); j = p && p.v !== 'you' ? W(s, p.i, p.they ? verb : verbs) : -1; if (j < 0) { restore(s, k); return null; } return { who: p.v, i: j };   // a player it tried in vain isn't a target
  }
  const single = who => who !== 'each opponent' && who !== 'each player';
  const said = (s, who) => { if (who !== 'you') { s.implied = who; if (single(who)) s.lastPlayer = who; } };

  // ---------- amounts ----------
  const ITS = { power: 'powerOf', toughness: 'toughnessOf', 'mana value': 'manaValueOf' };
  MORE.quantity.push(
    (s, i) => {   // "its toughness", "that creature's power", "that card's mana value", "the sacrificed creature's power", "~'s power"
      for (const k in ITS) {
        let j = W(s, i, 'its ' + k); if (j >= 0) return s.lastObj ? { v: { [ITS[k]]: s.lastObj }, i: j } : null;
        if (s.t[i] === 'that' && s.lastObj && /^[a-z]+'s$/.test(s.t[i + 1] || '')) { const w = s.t[i + 1].slice(0, -2); const o = thatOne(s, w); if (o && (TYPE_WORD(w) || ['card', 'permanent'].includes(w)) && (j = W(s, i + 2, k)) >= 0) return { v: { [ITS[k]]: o }, i: j }; }
        if (s.t[i] === 'the' && s.t[i + 1] === 'sacrificed' && /^[a-z]+'s$/.test(s.t[i + 2] || '') && (j = W(s, i + 3, k)) >= 0) return { v: { [ITS[k]]: 'sacrificed' }, i: j };
        if ((j = W(s, i, '~\'s ' + k)) >= 0) return { v: { [ITS[k]]: 'self' }, i: j };
      }
      return null;
    },
    (s, i) => { const j = anyW(s, i, ['the total life lost this way', 'the life lost this way']); return j < 0 ? null : { v: { lifeLost: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'that much'); return j < 0 || !s.thatMany ? null : { v: s.thatMany, i: j }; },
    (s, i) => { const j = W(s, i, 'your life total'); return j < 0 ? null : { v: { lifeOf: 'you' }, i: j }; },
    (s, i) => { const j = W(s, i, 'the number of opponents you have'); return j < 0 ? null : { v: { opponentCount: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'the number of creatures that died this turn'); return j < 0 ? null : { v: { diedThisTurn: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'the number of spells you\'ve cast this turn'); return j < 0 ? null : { v: { castThisTurn: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'the greatest number of cards a player discarded this way'); return j < 0 ? null : { v: { mostDiscarded: true }, i: j }; },
    (s, i) => { let j = W(s, i, 'the number of cards in'); if (j < 0) return null; const p = whoseHand(s, j); return p ? { v: { handOf: p.v }, i: p.i } : null; },
    (s, i) => { const j = W(s, i, 'the number of colors in your commander\'s color identity'); return j < 0 ? null : { v: { identityColors: true }, i: j }; },
    // "the greatest power among creatures you control", "the total power of creatures you control"
    (s, i) => { for (const k of ['power', 'toughness', 'mana value']) { const j = W(s, i, 'the greatest ' + k + ' among'); if (j < 0) continue; const g = groupOf(s, j); return g ? { v: { greatest: { all: g.v, of: k === 'mana value' ? 'manaValue' : k } }, i: g.i } : null; } return null; },
    (s, i) => { const j = W(s, i, 'the total power of'), g = j < 0 ? null : groupOf(s, j); return g ? { v: { totalPower: g.v }, i: g.i } : null; },
    (s, i) => { const j = W(s, i, 'the number of colors among'), g = j < 0 ? null : groupOf(s, j); return g ? { v: { colorsAmong: g.v }, i: g.i } : null; },
    (s, i) => { const j = W(s, i, 'the number of basic land types among'), g = j < 0 ? null : groupOf(s, j); return g ? { v: { landTypesAmong: g.v }, i: g.i } : null; },   // domain
    // "the number of creature cards in your graveyard", "the number of cards in all graveyards"
    (s, i) => { const j = W(s, i, 'the number of'), c = j < 0 ? null : cardsOf(s, j), y = c ? yardOf(s, c.i) : null; return y ? { v: { yard: { who: y.v, group: c.v } }, i: y.i } : null; }
  );
  const whoseHand = (s, i) => { let j; if ((j = W(s, i, 'target opponent\'s hand')) >= 0) return { v: newTarget(s, { kind: 'player', opponent: true }), i: j }; if ((j = W(s, i, 'target player\'s hand')) >= 0) return { v: newTarget(s, { kind: 'player' }), i: j };
    if (s.lastPlayer && (j = anyW(s, i, ['that player\'s hand', 'their hand'])) >= 0) return { v: s.lastPlayer, i: j }; if ((j = W(s, i, 'your hand')) >= 0) return { v: 'you', i: j }; return null; };
  const yardOf = (s, i) => { let j; if ((j = W(s, i, 'in your graveyard')) >= 0) return { v: 'you', i: j }; if ((j = W(s, i, 'in all graveyards')) >= 0) return { v: 'all', i: j }; if ((j = W(s, i, 'in your opponents\' graveyards')) >= 0) return { v: 'each opponent', i: j }; return null; };
  // A group named in the plural, wherever its things are controlled: "creatures you control", "other creatures you control", "lands your opponents control"
  function groupOf(s, i) { const other = s.t[i] === 'other', tg = typeGroup(s, other ? reach(s, i + 1) : i, { and: true }); if (!thing(tg)) return null; const c = controlled(s, tg.i, tg.v), m = mvSuffix(s, c.i, c.v); return m ? { v: other ? Object.assign({}, m.v, { other: true }) : m.v, i: m.i } : null; }

  // What stands after "for each"
  MORE.each.push(
    (s, i) => { const c = cardsOf(s, i); if (!c) return null; let j = W(s, c.i, 'in your hand'); if (j >= 0 && !Object.keys(c.v).length) return { v: { handSize: true }, i: j }; const h = s.t[c.i] === 'in' && !Object.keys(c.v).length ? whoseHand(s, reach(s, c.i + 1)) : null; if (h) return { v: { handOf: h.v }, i: h.i }; const y = yardOf(s, c.i); return y ? { v: { yard: { who: y.v, group: c.v } }, i: y.i } : null; },
    (s, i) => { const j = W(s, i, 'opponent you have'); if (j >= 0) return { v: { opponentCount: true }, i: j }; const o = W(s, i, 'opponent'); return o >= 0 && (s.t[o] === '.' || s.t[o] == null) ? { v: { opponentCount: true }, i: o } : null; },
    (s, i) => { const k = counterKind(s.t[i]), j = k ? W(s, i + 1, 'counter on ~') : -1; return j < 0 ? null : { v: { countersOnSelf: k }, i: j }; },
    (s, i) => { const j = anyW(s, i, ['time ~ was kicked', 'time it was kicked']); return j < 0 ? null : { v: { timesKicked: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'creature that died this turn'); return j < 0 ? null : { v: { diedThisTurn: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'color among'), g = j < 0 ? null : groupOf(s, j); return g ? { v: { colorsAmong: g.v }, i: g.i } : null; },
    (s, i) => { const j = W(s, i, 'basic land type among'), g = j < 0 ? null : groupOf(s, j); return g ? { v: { landTypesAmong: g.v }, i: g.i } : null; }
  );

  // ---------- conditions ----------
  const say = (text, v) => (s, i) => { const j = W(s, i, text); return j < 0 ? null : { v: E.clone(v), i: j }; };
  MORE.condition.push(
    say('it\'s your turn', { yourTurn: true }), say('it\'s not your turn', { yourTurn: false }), say('it isn\'t your turn', { yourTurn: false }),
    say('you\'re the monarch', { monarchYou: true }), say('you attacked this turn', { youAttacked: true }), say('a creature died this turn', { creatureDied: true }), say('you created a token this turn', { tokenMade: true }),
    say('an opponent lost life this turn', { lostLife: 'opponent' }), say('you had a land enter the battlefield under your control this turn', { landEntered: true }), say('an opponent has more cards in hand than you', { moreCardsThanYou: true }),
    say('you cast it from your hand', { youCast: 'self', from: 'hand' }), say('~ is tapped', { selfTapped: true }), say('~ is untapped', { selfTapped: false }), say('you control your commander', { control: { group: { commander: true, owner: 'you' }, min: 1, max: null } }),
    (s, i) => { const j = W(s, i, 'you cast it'); if (j < 0 || s.t[j] === 'from' || s.t[j] === 'using') return null; return { v: { youCast: s.lastObj === 'eventObject' && !s.diedSelf ? 'eventObject' : 'self' }, i: j }; },
    (s, i) => { const j = W(s, i, 'you have'), n = j < 0 ? null : count(s, j); if (!n) return null; let e;
      if ((e = W(s, n.i, 'or more opponents')) >= 0) return { v: { opponentsMin: n.v }, i: e };
      if ((e = W(s, n.i, 'or more life')) >= 0) return { v: { lifeMin: n.v }, i: e }; if ((e = W(s, n.i, 'or less life')) >= 0) return { v: { lifeMax: n.v }, i: e };
      if ((e = W(s, n.i, 'or more cards in hand')) >= 0) return { v: { handMin: n.v }, i: e }; if ((e = W(s, n.i, 'or fewer cards in hand')) >= 0) return { v: { handMax: n.v }, i: e }; return null; },
    (s, i) => { let j = W(s, i, 'there are'); const lead = j >= 0; if (!lead) j = i; const n = count(s, j), m = n ? W(s, n.i, 'or more') : -1, c = m >= 0 ? cardsOf(s, m) : null; if (!c) return null; const e = W(s, c.i, lead ? 'in your graveyard' : 'are in your graveyard'); return e < 0 ? null : { v: { yardMin: n.v, group: c.v }, i: e }; },
    (s, i) => { const j = W(s, i, '~ has'), n = j < 0 ? null : count(s, j), m = n ? W(s, n.i, 'or more') : -1, k = m >= 0 ? counterKind(s.t[m]) : null, e = k ? W(s, m + 1, 'counters on it') : -1; return e < 0 ? null : { v: { selfCounters: k, min: n.v }, i: e }; },
    (s, i) => { const j = W(s, i, 'it had no'), k = j < 0 ? null : counterKind(s.t[j]), e = k ? W(s, j + 1, 'counters on it') : -1; return e < 0 || s.lastObj !== 'eventObject' ? null : { v: { hadNo: k }, i: e }; },
    (s, i) => { const j = W(s, i, 'an opponent controls more'), tg = j < 0 ? null : typeGroup(s, j), e = thing(tg) ? W(s, tg.i, 'than you') : -1; return e < 0 ? null : { v: { opponentControlsMore: tg.v }, i: e }; },
    (s, i) => { const j = W(s, i, 'an opponent controls'); if (j < 0 || !isA(s, j)) return null; const tg = typeGroup(s, reach(s, j + 1)); return thing(tg) ? { v: { opponentControls: tg.v }, i: tg.i } : null; },
    (s, i) => { const j = W(s, i, 'creatures you control have total power'), n = j < 0 ? null : count(s, j), e = n ? W(s, n.i, 'or greater') : -1; return e < 0 ? null : { v: { totalPowerMin: n.v }, i: e }; },
    (s, i) => { const j = W(s, i, 'you\'ve cast'), n = j < 0 ? null : count(s, j), e = n ? W(s, n.i, 'or more spells this turn') : -1; return e < 0 ? null : { v: { castCount: n.v }, i: e }; },
    (s, i) => { const j = W(s, i, 'you\'ve drawn'), n = j < 0 ? null : count(s, j), e = n ? W(s, n.i, 'or more cards this turn') : -1; return e < 0 ? null : { v: { drewCount: n.v }, i: e }; },
    // "it's a creature card", "it's a land card", "that card is a land card"
    (s, i) => { const j = anyW(s, i, ['it\'s', 'that card is', 'it was']); if (j < 0 || !isA(s, j) || !s.lastObj || s.t[i] === 'it' ) return null; const c = cardsOf(s, reach(s, j + 1)); return c ? { v: { isA: s.lastObj, group: c.v }, i: c.i } : null; }
  );

  // ---------- keywords (702) ----------
  // Carried out by name: in combat (60-turns.js) or as the triggered ability the keyword stands for (42-triggers.js).
  E.KEYWORDS.push('shadow', 'horsemanship', 'fear', 'intimidate', 'skulk', 'exalted', 'extort', 'undying', 'persist', 'battle cry');
  const landcycle = (s, i, group) => { const m = manaSymbols(s, i); return m ? { v: { kind: 'activated', name: 'landcycling', zone: 'hand', cost: { tap: false, mana: m.v, discardSelf: true }, effect: [{ t: 'search', who: 'you', n: 1, group, bind: 'found' }, { t: 'reveal', what: { bound: 'found' } }, { t: 'toHand', what: { bound: 'found' } }, { t: 'shuffle', who: 'you' }], targets: [], mana: false }, i: m.i } : null; };
  MORE.keyword.push(
    say('changeling', { kind: 'static', name: 'changeling', cda: true, layers: [{ layer: '4', self: true, op: { allCreatureTypes: true } }] }),   // 702.73a
    say('storm', { kind: 'keyword', name: 'storm' }), say('cascade', { kind: 'keyword', name: 'cascade' }),
    // Crew N (702.122a): "Tap any number of other untapped creatures you control with total power N or more: This permanent becomes an artifact creature until end of turn."
    (s, i) => { const j = W(s, i, 'crew'), n = j < 0 ? null : count(s, j); return n ? { v: { kind: 'activated', name: 'crew', cost: { tap: false, mana: null, crew: n.v }, effect: [{ t: 'continuous', what: 'self', layers: [{ layer: '4', op: { addTypes: ['artifact', 'creature'] } }], duration: 'eot' }], targets: [], mana: false }, i: n.i } : null; },
    (s, i) => { const j = W(s, i, 'multikicker'), m = j < 0 ? null : manaSymbols(s, j); return m ? { v: { kind: 'keyword', name: 'multikicker', cost: { mana: m.v } }, i: m.i } : null; },   // 702.33c
    (s, i) => { const j = W(s, i, 'overload'), m = j < 0 ? null : manaSymbols(s, j); return m ? { v: { kind: 'keyword', name: 'overload', cost: { mana: m.v } }, i: m.i } : null; },   // 702.96; its "each" text is worked out below
    // Typecycling (702.29e)
    (s, i) => { const j = W(s, i, 'basic landcycling'); return j < 0 ? null : landcycle(s, j, { types: ['land'], supertypes: ['basic'] }); },
    (s, i) => { const m = /^([a-z]+)cycling$/.exec(s.t[i] || ''); if (!m || m[1] === 'land') return null; const t = subtypeWord(m[1]); return t ? landcycle(s, reach(s, i + 1), { subtypes: [t] }) : null; },
    // Ward with a cost of life (702.21a)
    (s, i) => { const j = W(s, i, 'ward — pay'), n = j < 0 ? null : count(s, j), e = n ? W(s, n.i, 'life') : -1; return e < 0 ? null : { v: { kind: 'triggered', name: 'ward', trigger: { on: 'becomesTarget', self: true, of: 'spellOrAbility', byOpponent: true }, effect: [{ t: 'unless', payer: 'eventPlayer', cost: { life: n.v }, body: [{ t: 'counter', what: 'eventObject' }] }], targets: [] }, i: e }; },
    // "protection from each color", "protection from creatures", "protection from multicolored" (702.16)
    (s, i) => { let j = W(s, i, 'protection from'); if (j < 0) return null; const e = W(s, j, 'each color'); if (e >= 0) return { v: { kind: 'keyword', name: 'protection', from: { colors: E.COLORS.slice() } }, i: e };
      const mc = W(s, j, 'multicolored'); if (mc >= 0) return { v: { kind: 'keyword', name: 'protection', from: { group: { colorCount: 'multi' } } }, i: mc }; if (E.COLOR_WORDS[s.t[j]] || s.t[j] === 'everything') return null;
      const tg = typeGroup(s, j); return thing(tg) && plural(s, tg) && !tg.permanent ? { v: { kind: 'keyword', name: 'protection', from: { group: tg.v } }, i: tg.i } : null; },
    // Annihilator N (702.86a): "Whenever this creature attacks, defending player sacrifices N permanents."
    (s, i) => { const j = W(s, i, 'annihilator'), n = j < 0 ? null : count(s, j); return n ? { v: { kind: 'triggered', name: 'annihilator', trigger: { on: 'attacks', self: true }, effect: [{ t: 'sacrificeChoose', who: 'defendingPlayer', group: {}, n: n.v }], targets: [] }, i: n.i } : null; },
    // Afterlife N (702.135a): 1/1 white and black Spirits with flying when it dies
    (s, i) => { const j = W(s, i, 'afterlife'), n = j < 0 ? null : count(s, j); return n ? { v: { kind: 'triggered', name: 'afterlife', trigger: { on: 'leaves', self: true, to: 'graveyard', dies: true }, effect: [{ t: 'createToken', n: n.v, token: E.tokenDef({ types: ['creature'], subtypes: ['Spirit'], colors: ['W', 'B'], power: 1, toughness: 1, abilities: [{ kind: 'keyword', name: 'flying' }] }), bind: 'created' }], targets: [] }, i: n.i } : null; }
  );

  // ---------- costs ----------
  MORE.cost.push(
    (s, i, c) => { const j = W(s, i, 'remove'), n = j < 0 ? null : count(s, j), k = n ? counterKind(s.t[n.i]) : null, e = k ? W(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' from ~') : -1; return e < 0 || c.removeCounters ? null : { v: { removeCounters: { kind: k, n: n.v } }, i: e }; },
    (s, i) => { const j = W(s, i, 'exile ~ from your hand'); return j < 0 ? null : { v: { exileHand: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'exile ~'); return j < 0 || s.t[j] === 'from' ? null : { v: { exileField: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'return ~ to its owner\'s hand'); return j < 0 ? null : { v: { returnSelf: true }, i: j }; },
    (s, i, c) => { const j = W(s, i, 'sacrifice'), x = j < 0 || c.sacrifice || c.sacrificeSelf ? null : someOf(s, j); if (!x || s.t[j] === 'x') return null; return { v: Object.assign({ sacrifice: x.v }, x.n > 1 ? { sacrificeN: x.n } : {}), i: x.i }; },
    (s, i, c) => { const j = W(s, i, 'tap'), n = j < 0 || c.tapOther ? null : count(s, j), u = n && n.v > 1 ? W(s, n.i, 'untapped') : -1, tg = u < 0 ? null : typeGroup(s, u), e = thing(tg) ? W(s, tg.i, 'you control') : -1; return e < 0 ? null : { v: { tapOther: tg.v, tapN: n.v }, i: e }; },
    (s, i, c) => { const j = W(s, i, 'discard'), n = j < 0 || c.discard ? null : count(s, j), x = n ? cardsOf(s, n.i) : null; if (!x || (n.v === 1 && !Object.keys(x.v).length)) return null; return { v: Object.assign({ discard: n.v }, Object.keys(x.v).length ? { discardGroup: x.v } : {}), i: x.i }; },
    (s, i) => { const j = W(s, i, 'pay life equal to the number of colors in your commanders\' color identity'); return j < 0 ? null : { v: { life: { identityColors: true } }, i: j }; }
  );
  // "~ costs {1} less to cast for each instant and sorcery card in your graveyard", "... if you control a Wizard", "... {X} less to cast, where X is ..."
  MORE.less.push((s, i, verb) => {
    const m = manaSymbols(s, i); if (!m || m.v.length !== 1) return null; let j = W(s, m.i, 'less ' + verb), e; if (j < 0) return null;
    if (m.v[0] === 'X') { e = W(s, j, ', where x is'); const q = e < 0 ? null : quantity(s, e); return q && !q.v.x ? { v: { n: 1, times: q.v }, i: q.i } : null; } if (!/^\d+$/.test(m.v[0])) return null;
    if ((e = W(s, j, 'for each')) >= 0) { const q = first(s, e, MORE.each); return q ? { v: { n: +m.v[0], times: q.v }, i: q.i } : null; }
    if ((e = W(s, j, 'if')) >= 0 && W(s, e, 'it targets') < 0) { const q = condition(s, e); return q && !q.v.did && !q.v.revealed ? { v: { n: +m.v[0], cond: q.v }, i: q.i } : null; }
    return null;
  });

  // ---------- triggers ----------
  const PHASES = [['at the beginning of your upkeep', 'upkeep', 'you'], ['at the beginning of each player\'s upkeep', 'upkeep', null], ['at the beginning of each upkeep', 'upkeep', null], ['at the beginning of each player\'s draw step', 'draw', null], ['at the beginning of each combat', 'beginning of combat', null],
    ['at the beginning of each player\'s end step', 'end', null], ['at the beginning of each opponent\'s end step', 'end', 'opponent'], ['at the beginning of the end step', 'end', null], ['at the beginning of your precombat main phase', 'main', 'you', 'main1'], ['at the beginning of your first main phase', 'main', 'you', 'main1'],
    ['at the beginning of your postcombat main phase', 'main', 'you', 'main2'], ['at the beginning of your second main phase', 'main', 'you', 'main2']];
  // What an object can do that triggers: the words for one object, for several, the trigger, and what "it" then means
  const VERBS = [
    ['enters or attacks', 'enter or attack', [{ on: 'enters' }, { on: 'attacks' }]], ['enters or dies', 'enter or die', [{ on: 'enters' }, { on: 'leaves', to: 'graveyard', dies: true }]], ['attacks or blocks', 'attack or block', [{ on: 'attacks' }, { on: 'blocks' }]], ['blocks or becomes blocked', null, [{ on: 'blocks' }, { on: 'becomesBlocked' }]],
    ['enters', 'enter', [{ on: 'enters' }]], ['dies', 'die', [{ on: 'leaves', to: 'graveyard', dies: true }]], ['attacks alone', null, [{ on: 'attacks', alone: true }]], ['attacks', 'attack', [{ on: 'attacks' }]], ['blocks', 'block', [{ on: 'blocks' }]], ['becomes blocked', null, [{ on: 'becomesBlocked' }]],
    ['becomes tapped', 'become tapped', [{ on: 'tapped' }]], ['leaves the battlefield', 'leave the battlefield', [{ on: 'leaves' }]], ['is put into a graveyard from the battlefield', 'are put into a graveyard from the battlefield', [{ on: 'leaves', to: 'graveyard' }]],
    ['deals combat damage to a player', 'deal combat damage to a player', [{ on: 'dealsDamage', to: 'player', combat: true }]], ['deals combat damage to an opponent', 'deal combat damage to an opponent', [{ on: 'dealsDamage', to: 'opponent', combat: true }]], ['deals combat damage to a creature', null, [{ on: 'dealsDamage', to: 'creature', combat: true }]],
    ['deals damage to a player', 'deal damage to a player', [{ on: 'dealsDamage', to: 'player' }]], ['deals damage to an opponent', 'deal damage to an opponent', [{ on: 'dealsDamage', to: 'opponent' }]], ['deals damage to a creature', null, [{ on: 'dealsDamage', to: 'creature' }]], ['deals damage', null, [{ on: 'dealsDamage' }]], ['is dealt damage', null, [{ on: 'isDealtDamage' }]]
  ];
  const PLAYERS = [['you', 'you'], ['an opponent', 'opponent'], ['a player', null]];
  const ORDINAL = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
  const ends = (s, i) => s.t[i] === ',' || (s.t[i] === 'and' && ['when', 'whenever', 'at'].includes(s.t[i + 1]));
  MORE.trigger.push(
    (s, i) => { for (const [w, step, whose, phase] of PHASES) { const j = W(s, i, w); if (j < 0) continue; if (whose !== 'you') s.lastPlayer = 'activePlayer'; return { v: Object.assign({ on: 'step', step }, whose ? { whose } : {}, phase ? { phase } : {}), i: j }; } return null; },
    (s, i) => {   // "whenever equipped creature attacks", "whenever ~ or another creature you control dies", "whenever one or more creatures you control deal combat damage to a player"
      if (s.t[i] !== 'when' && s.t[i] !== 'whenever') return null; let j = i + 1, e, subs, batch = false;
      const grp = k => { const tg = typeGroup(s, k); if (!thing(tg)) return null; return controlled(s, tg.i, tg.v); };
      if ((e = W(s, j, '~ or another')) >= 0) { const c = grp(e); if (!c) return null; subs = [{ self: true }, { group: Object.assign({}, c.v, { other: true }) }]; j = c.i; }
      else if ((e = W(s, j, '~')) >= 0) { subs = [{ self: true }]; j = e; }
      else if ((e = anyW(s, j, ['enchanted', 'equipped'])) >= 0) { if (s.t[e] !== 'permanent' && !TYPE_WORD(s.t[e])) return null; subs = [{ group: { attachedBySrc: true } }]; j = reach(s, e + 1); }
      else if ((e = W(s, j, 'one or more')) >= 0) { const other = s.t[e] === 'other', c = grp(other ? reach(s, e + 1) : e); if (!c) return null; subs = [{ group: Object.assign({}, c.v, other ? { other: true } : {}) }]; batch = true; j = c.i; }
      else if (isA(s, j) || s.t[j] === 'another') { const other = s.t[j] === 'another', c = grp(reach(s, j + 1)); if (!c) return null; subs = [{ group: Object.assign({}, c.v, other ? { other: true } : {}) }]; j = c.i; }
      else return null;
      for (const [one, many, list] of VERBS) {
        const w = batch ? many : one; if (!w || (e = W(s, j, w)) < 0) continue; let turn = null; const t = W(s, e, 'during your turn'); if (t >= 0) { turn = 'you'; e = t; } if (!ends(s, e)) continue;
        const damage = list[0].on === 'dealsDamage', out = [].concat(...subs.map(x => list.map(v => Object.assign({}, v, E.clone(x), turn ? { turn } : {}, batch ? { batch: true } : {}, batch && damage && list[0].to !== 'creature' ? { perPlayer: true } : {}))));
        if (batch && list.length > 1) return null; const only = subs.length === 1 && subs[0].self;
        if (batch) s.lastObj = null; else if (damage && list[0].to === 'creature') { s.lastObj = null; s.trigObj = 'eventObject'; } else if (damage) s.lastObj = only ? 'self' : 'eventSource'; else if (!only || list.some(v => v.dies)) { s.lastObj = 'eventObject'; if (!only) s.trigObj = 'eventObject'; } if (only && list.some(v => v.dies)) { if (list.length > 1) return null; s.diedSelf = true; }
        if (list[0].dies && !batch && !only && subs.length === 1 && subs[0].group && subs[0].group.controller === 'opponent') s.lastPlayer = { controllerOf: 'eventObject' }; if (list[0].on === 'becomesTarget') s.lastPlayer = 'eventPlayer';
        if (damage || list[0].on === 'isDealtDamage') { if (!batch) s.thatMany = { eventAmount: true }; if (list[0].to === 'player' || list[0].to === 'opponent') s.lastPlayer = 'eventPlayer'; }
        return { v: out.length === 1 ? out[0] : { on: 'any', of: out }, i: e };
      }
      return null;
    },
    // Casting: "whenever you cast a spell", "whenever you cast or copy an instant or sorcery spell", "whenever an opponent casts a noncreature spell", "whenever an opponent casts their first noncreature spell each turn"
    (s, i) => {
      const w = W(s, i, 'whenever'); if (w < 0) return null; let p = null, j, copy = false;
      for (const [text, by] of PLAYERS) if ((j = W(s, w, text + (by === 'you' ? ' cast' : ' casts'))) >= 0) { p = by || 'any'; if (by === 'you' && (copy = W(s, j, 'or copy') >= 0)) j = W(s, j, 'or copy'); break; }
      if (!p) return null; const v = { on: 'cast', by: p }; if (copy) v.orCopy = true; let nth = 0;
      const own = anyW(s, j, ['your', 'their']); if (own >= 0) { nth = ORDINAL[s.t[own]]; if (!nth) return null; j = reach(s, own + 1); } else if (isA(s, j)) j = reach(s, j + 1); else return null;
      let g = {}; if (s.t[j] === 'spell') j = reach(s, j + 1); else { const tg = typeGroup(s, j); if (!tg || !tg.spell) return null; g = tg.v; j = tg.i; }
      const m = mvSuffix(s, j, g); if (!m) return null; g = m.v; j = m.i; if (Object.values(g).some(x => x && x.x)) return null;
      if (nth) { j = W(s, j, 'each turn'); if (j < 0) return null; v.nth = nth; if (Object.keys(g).length) v.nthOf = g; } else if (Object.keys(g).length) v.spell = { group: g };
      const y = W(s, j, 'during your turn'); if (y >= 0) { v.turn = 'you'; j = y; } else { const o = W(s, j, 'during an opponent\'s turn'); if (o >= 0) { v.turn = 'opponent'; j = o; } }
      s.lastObj = s.thatSpell = 'eventObject'; if (p !== 'you') s.lastPlayer = 'eventPlayer'; return { v, i: j };
    },
    // What players do: draw, gain or lose life, discard, sacrifice, play a land, create a token
    (s, i) => {
      const w = W(s, i, 'whenever'); if (w < 0) return null; let e;
      for (const [text, who] of PLAYERS) {
        const j = W(s, w, text); if (j < 0) continue; const you = who === 'you', x = you ? '' : 's', put = Object.assign({}, who ? { who } : { who: 'any' }), then = v => { if (!you) s.lastPlayer = 'eventPlayer'; return v; };
        if ((e = W(s, j, 'draw' + x)) >= 0) { let k = W(s, e, 'a card'), nth = 0; if (k < 0) { const o = anyW(s, e, ['your', 'their']); nth = o < 0 ? 0 : ORDINAL[s.t[o]]; k = nth ? W(s, o + 1, 'card each turn') : -1; } return k < 0 ? null : then({ v: Object.assign({ on: 'draws' }, put, nth ? { nth } : {}), i: k }); }
        if ((e = W(s, j, 'gain' + x + ' life')) >= 0) { s.thatMany = { eventAmount: true }; return then({ v: Object.assign({ on: 'gainsLife' }, put), i: e }); }
        if ((e = W(s, j, 'lose' + x + ' life')) >= 0) { s.thatMany = { eventAmount: true }; return then({ v: Object.assign({ on: 'losesLife' }, put), i: e }); }
        if ((e = W(s, j, 'discard' + x)) >= 0) { if (!isA(s, e)) return null; const c = cardsOf(s, reach(s, e + 1)); if (!c) return null; s.lastObj = 'eventObject'; return then({ v: Object.assign({ on: 'discards' }, put, Object.keys(c.v).length ? { group: c.v } : {}), i: c.i }); }
        if ((e = W(s, j, 'sacrifice' + x)) >= 0) { const c = someOf(s, e); if (!c || c.n !== 1) return null; return then({ v: Object.assign({ on: 'sacrifices' }, put, { group: c.v }), i: c.i }); }
        if ((e = W(s, j, 'play' + x + ' a land')) >= 0) return then({ v: Object.assign({ on: 'playsLand' }, put), i: e });
        if (you && (e = W(s, j, 'create a token')) >= 0) { s.lastObj = 'eventObject'; return { v: { on: 'createsToken' }, i: e }; }
        if (you && (e = W(s, j, 'create one or more tokens')) >= 0) return { v: { on: 'createsToken', batch: true }, i: e };
      }
      return null;
    }
  );

  // ---------- clauses ----------
  const PT = /^([+-]?)(x|\d+)\/([+-]?)(x|\d+)$/;
  // "+3/+3" -> a change of 3 and 3; "+X/+X", "-X/-X", "+X/+0" -> that much times X
  function change(w) {
    const m = PT.exec(w || ''); if (!m || !m[1] || !m[3]) return null; const v = (sg, n) => (sg === '-' ? -1 : 1) * n; if (m[2] !== 'x' && m[4] !== 'x') return { mod: [v(m[1], +m[2]), v(m[3], +m[4])] };
    if ((m[2] !== 'x' && +m[2]) || (m[4] !== 'x' && +m[4])) return null; return { modX: [m[2] === 'x' ? v(m[1], 1) : 0, m[4] === 'x' ? v(m[3], 1) : 0] };
  }
  // "gets +3/+3 and gains trample until end of turn", for one object or several (many). Something it "gets" must be in it: "gains haste" alone is read elsewhere.
  function pump(s, i, what, many) {
    const layers = []; let j = i, e, got = false;
    for (;;) {
      if ((e = W(s, j, many ? 'get' : 'gets')) >= 0) { const op = change(s.t[e]); if (!op || got) return null; got = true; layers.push({ layer: '7c', op }); j = reach(s, e + 1); }
      else if ((e = W(s, j, many ? 'gain' : 'gains')) >= 0) { const kl = keywordList(s, e); if (!kl) return null; layers.push({ layer: '6', op: { addAbilities: kl.v } }); j = kl.i; }
      else if ((e = W(s, j, many ? 'lose all abilities' : 'loses all abilities')) >= 0) { layers.unshift({ layer: '6', op: { loseAll: true } }); j = e; }
      else if ((e = W(s, j, (many ? 'have' : 'has') + ' base power and toughness')) >= 0) { const m = PT.exec(s.t[e] || ''); if (!m || m[1] || m[3] || m[2] === 'x' || m[4] === 'x' || got) return null; got = true; layers.push({ layer: '7b', op: { pt: [+m[2], +m[4]] } }); j = reach(s, e + 1); }
      else return null;
      if (s.t[j] === 'and' && /^(gets?|gains?|has|have)$/.test(s.t[j + 1] || '')) { j = reach(s, j + 1); continue; } if (s.t[j] === ',' && (e = W(s, j + 1, 'and')) >= 0) { j = e; continue; } break;
    }
    let duration = s.duration || null; if ((e = W(s, j, 'until end of turn')) >= 0) { duration = 'eot'; j = e; } else if ((e = W(s, j, 'until your next turn')) >= 0) { duration = 'yourNextTurn'; j = e; }
    return got && duration ? { v: [{ t: 'continuous', what, layers, duration }], i: j } : null;
  }
  // "all creatures", "each creature you control", "creatures you control", "other Elves you control"
  function several(s, i) {
    const a = allGroup(s, i); if (a) return { v: a.v.all, i: a.i, many: true }; const e = eachGroup(s, i); if (e) return { v: e.v.all, i: e.i, many: false };
    const other = s.t[i] === 'other', tg = typeGroup(s, other ? reach(s, i + 1) : i, { and: true }); if (!thing(tg)) return null; const c = controlled(s, tg.i, tg.v); return { v: other ? Object.assign({}, c.v, { other: true }) : c.v, i: c.i, many: true };
  }
  const CANT = [['can\'t attack or block', ['cantAttack', 'cantBlock']], ['can\'t be blocked', ['cantBeBlocked']], ['can\'t block', ['cantBlock']], ['can\'t attack', ['cantAttack']]];
  const inCard = (s, i) => anyW(s, i, ['put them', 'put it', 'put that card', 'put those cards', 'put the card']);
  const toYourHand = (s, i) => anyW(s, i, ['into your hand', 'into their hand']);

  // Read before the sentence is taken for a permission or a "you may ..."
  MORE.clause.push(
    (s, i) => { const j = W(s, i, 'you may play'); if (j < 0) return null; let n = 1, e = W(s, j, 'an additional land this turn'); if (e < 0) { const k = W(s, j, 'up to'), c = count(s, k >= 0 ? k : j); if (!c) return null; n = c.v; e = W(s, c.i, 'additional lands this turn'); } return e < 0 ? null : { v: [{ t: 'playerEffect', who: 'you', effect: { extraLands: n }, duration: 'eot' }], i: e }; },
    (s, i) => { const j = W(s, i, 'you may choose new targets for'); if (j < 0) return null; const o = obj(s, j); return o ? { v: [{ t: 'retarget', what: o.v }], i: o.i } : null; },
    // "you may reveal a creature card from among them and put it into your hand", "put up to two creature cards from among them onto the battlefield"
    (s, i) => {
      if (!s.looked) return null; let j = W(s, i, 'you may'); const may = j >= 0; if (!may) j = i; let reveal = false, e = W(s, j, 'reveal'); if (e >= 0) { reveal = true; j = e; } else { j = W(s, j, 'put'); if (j < 0) return null; }
      let n = 1, up = may; e = W(s, j, 'up to'); if (e >= 0) { up = true; j = e; } const any = W(s, j, 'any number of'); if (any >= 0) { n = 99; up = true; j = any; } else { const c = count(s, j); if (!c) return null; n = c.v; j = c.i; } if (!may && !up && !reveal) return null;
      const c = cardsOf(s, j); if (!c) return null; j = anyW(s, c.i, ['from among them', 'from among those cards']); if (j < 0) return null; let to = null, tapped = false;
      if (reveal) { j = W(s, j, 'and'); j = j < 0 ? -1 : inCard(s, j); if (j < 0) return null; }
      if ((e = W(s, j, 'into your hand')) >= 0) { to = 'hand'; j = e; } else if ((e = W(s, j, 'onto the battlefield')) >= 0) { to = 'battlefield'; j = e; if ((e = W(s, j, 'tapped')) >= 0) { tapped = true; j = e; } } else return null;
      s.lastObj = { bound: 'picked' }; return { v: [Object.assign({ t: 'lookedPick', from: 'looked', group: c.v, n, upTo: up, reveal, to, bind: 'picked' }, tapped ? { tapped } : {})], i: j };
    }
  );

  // These win over the ones in 70-translator.js, which would stop short in the same words.
  CLAUSES.unshift(
    (s, i) => { const o = obj(s, i); if (!o) return null; const r = pump(s, o.i, o.v, false); if (!r || (r.v[0].layers.length === 1 && r.v[0].layers[0].op.mod && r.v[0].duration === 'eot')) return null; s.lastObj = o.v; return r; },
    (s, i) => { const g = several(s, i); if (!g) return null; const r = pump(s, g.i, { all: g.v }, g.many); if (!r) return null; return r; },
    // "~ deals 3 damage to target creature and 2 damage to you", "~ deals 2 damage to each creature and each player", "target creature you control deals damage equal to its power to target creature you don't control"
    (s, i) => {
      let j = W(s, i, '~ deals'), from = null; if (j < 0) { if (s.insteadIt) return null; const o = obj(s, i); if (!o || (j = W(s, o.i, 'deals')) < 0) return null; if (o.v !== 'self' && !(o.v === 'eventObject' && s.diedSelf)) { from = o.v; s.lastObj = o.v; } }
      let n, e = W(s, j, 'damage equal to'); if (e >= 0) { const q = quantity(s, e); if (!q) return null; n = q.v; j = W(s, q.i, 'to'); } else { const a = W(s, j, 'that much'), k = a >= 0 ? (s.thatMany ? { v: s.thatMany, i: a } : null) : N(s, j); if (!k) return null; n = k.v; j = W(s, k.i, 'damage to'); }
      if (j < 0) return null; const out = []; for (;;) { const d = destination(s, j); if (!d) return null; out.push(Object.assign({ t: 'damage', n, to: d.v }, from ? { from } : {})); j = d.i; if (s.t[j] === 'and' && (d2 => d2 && (s.t[d2.i] == null || ['.', ',', 'and', 'instead'].includes(s.t[d2.i])))(destination(Object.assign({}, s, { specs: [] }), j + 1))) {   // not "and you gain 2 life"
        j = reach(s, j + 1); continue; } break; }
      if (from && from.target && s.t[i] === 'it') { const p = n && (n.powerOf || (n.twice && n.twice.powerOf)); if (!p || p.target !== from.target) { if (!s.isSpell) return null; for (const d of out) delete d.from; from = null; } }   // "Return target creature to its owner's hand. If this spell was kicked, it deals 2 damage": the spell does
      else if (!from && out.length === 1) return null; s.lastDamage = null; s.moreDamage = !from; return { v: out, i: j };
    },
    (s, i) => { if (s.t[i - 1] !== 'and' || !(s.lastDamage || s.moreDamage)) return null; const n = N(s, i), j = n ? W(s, n.i, 'damage to') : -1; if (j < 0) return null; const d = destination(s, j); return d ? { v: [{ t: 'damage', n: n.v, to: d.v }], i: d.i } : null; },
    // tokens: "create a tapped Treasure token", "create that many 1/1 ...", "create a Food token or a Treasure token", "create a token that's a copy of ~, except it isn't legendary"
    (s, i) => {
      const w = doer(s, i, 'create', 'creates'); if (!w) return null; let j = w.i, n = null, e; if ((e = W(s, j, 'that many')) >= 0) { if (!s.thatMany) return null; n = { v: s.thatMany, i: e }; } else if ((e = W(s, j, 'a number of')) >= 0) n = { v: 'equal', i: e }; else n = N(s, j); if (!n) return null; j = n.i;
      const tapped = W(s, j, 'tapped') >= 0; if (tapped) j = W(s, j, 'tapped'); const who = w.who === 'you' ? {} : { who: w.who };
      if ((e = W(s, j, 'token that\'s a copy of')) >= 0 && n.v === 1 && !tapped && w.who === 'you') { const o = obj(s, e), x = o ? W(s, o.i, ', except') : -1, y = x < 0 ? -1 : anyW(s, x, ['it isn\'t legendary', 'the token isn\'t legendary']); if (y < 0) return null; j = y; const ex = { notLegendary: true }, h = W(s, j, 'and it has'); if (h >= 0) { const kl = keywordList(s, h); if (!kl) return null; ex.addAbilities = kl.v; j = kl.i; } s.lastObj = { bound: 'created' }; return { v: [{ t: 'createCopyToken', of: o.v === 'eventObject' && s.diedSelf ? 'self' : o.v, except: ex, bind: 'created' }], i: j }; }
      const d = tokenDesc(s, j); if (!d) return null; j = d.i;
      if (s.t[j] === 'or' && isA(s, j + 1) && n.v === 1 && !tapped && w.who === 'you') { const d2 = tokenDesc(s, reach(s, j + 2)); if (!d2) return null; s.lastObj = { bound: 'created' }; return { v: [{ t: 'createTokenChoice', tokens: [d.v, d2.v] }], i: d2.i }; }
      if (n.v === 'equal') { e = W(s, j, 'equal to'); const q = e < 0 ? null : quantity(s, e); if (!q) return null; n = { v: q.v }; j = q.i; } else if (!tapped && w.who === 'you' && s.t[i] !== 'you' && typeof n.v === 'number') return null; else if (!tapped && n.v.x) return null;
      s.lastObj = { bound: 'created' }; return { v: [Object.assign({ t: 'createToken', n: n.v, token: d.v, bind: 'created' }, tapped ? { tapped: true } : {}, who)], i: j };
    },
    // mana: "add {W}, {U}, or {B}", "add {R}{R}, {R}{W}, or {W}{W}", "add three mana of any one color", "add one mana of any color that a land an opponent controls could produce"
    (s, i) => {
      const j = W(s, i, 'add'); if (j < 0) return null; let e; const m = manaSymbols(s, j);
      if (m) { const list = [m.v]; let k = m.i; while (s.t[k] === ',' && manaSymbols(s, k + 1)) { const x = manaSymbols(s, k + 1); list.push(x.v); k = x.i; } if (list.length < 2 || (e = W(s, k, ', or')) < 0) return null; const l = manaSymbols(s, e); if (!l) return null; list.push(l.v); if (list.some(x => x.some(y => !/^[WUBRGC]$/.test(y)))) return null; return { v: [{ t: 'addMana', oneOf: list.every(x => x.length === 1) ? list.map(x => x[0]) : list }], i: l.i }; }
      const n = N(s, j); if (!n) return null;
      if ((e = W(s, n.i, 'mana of any one color')) >= 0) return { v: [{ t: 'addMana', anyColor: n.v, same: true }], i: e };
      if ((e = W(s, n.i, 'mana in any combination of colors')) >= 0) return { v: [{ t: 'addMana', anyColor: n.v }], i: e };
      if (n.v !== 1) return null; if ((e = W(s, n.i, 'mana of the chosen color')) >= 0) return { v: [{ t: 'addMana', anyColor: 1, from: { chosen: true } }], i: e };
      for (const [w, type] of [['mana of any color that a', false], ['mana of any type that a', true]]) if ((e = W(s, n.i, w)) >= 0) { const tg = typeGroup(s, e), c = thing(tg) ? controlled(s, tg.i, tg.v) : null, k = c ? W(s, c.i, 'could produce') : -1; return k < 0 ? null : { v: [Object.assign({ t: 'addMana', anyColor: 1, from: { couldProduce: c.v } }, type ? { anyType: true } : {})], i: k }; }
      if ((e = W(s, n.i, 'mana of any color among')) >= 0) { const g = groupOf(s, e); return g ? { v: [{ t: 'addMana', anyColor: 1, from: { colorsAmong: g.v } }], i: g.i } : null; }
      return null;
    },
    (s, i) => { const j = W(s, i, 'for each color among'), g = j < 0 ? null : groupOf(s, j), e = g ? W(s, g.i, ', add one mana of that color') : -1; return e < 0 ? null : { v: [{ t: 'addMana', eachColor: { colorsAmong: g.v } }], i: e }; },
    // "put a +1/+1 counter on each of up to two target creatures", "put that many +1/+1 counters on ~", "put a number of +1/+1 counters on ~ equal to ..."
    (s, i) => {
      const j = W(s, i, 'put'); if (j < 0) return null; let n, e, eq = false; if ((e = W(s, j, 'that many')) >= 0) { if (!s.thatMany) return null; n = { v: s.thatMany, i: e }; } else if ((e = W(s, j, 'a number of')) >= 0) { eq = true; n = { v: null, i: e }; } else n = N(s, j); if (!n) return null;
      const kind = counterKind(s.t[n.i]); if (!kind) return null; e = W(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' on'); if (e < 0) return null; const of = W(s, e, 'each of'); if (of < 0 && !eq && (typeof n.v === 'number' || n.v.x)) return null;
      const g = of >= 0 ? null : eachGroup(s, e), o = g || obj(s, of >= 0 ? of : e); if (!o) return null; if (!g) s.lastObj = o.v; let k = o.i; if (eq) { k = W(s, k, 'equal to'); const q = k < 0 ? null : quantity(s, k); if (!q) return null; n = { v: q.v }; k = q.i; } return { v: [{ t: 'putCounters', n: n.v, kind, on: o.v }], i: k };
    },
    // drawing, gaining, losing and discarding, in the words the first grammar doesn't have
    (s, i) => {
      const w = doer(s, i, 'draw', 'draws'); if (!w) return null; let j; if ((j = W(s, w.i, 'cards equal to')) >= 0) { const q = quantity(s, j); if (!q) return null; said(s, w.who); return { v: [{ t: 'draw', who: w.who, n: q.v }], i: q.i }; }
      if ((j = W(s, w.i, 'up to')) >= 0) { const n = count(s, j), e = n ? W(s, n.i, 'cards') : -1; return e < 0 ? null : { v: [{ t: 'drawUpTo', who: w.who, n: n.v }], i: e }; }
      if ((j = W(s, w.i, 'that many cards')) >= 0 && s.thatMany && !s.thatMany.count && single(w.who)) return { v: [{ t: 'draw', who: w.who, n: s.thatMany }], i: j }; return null;
    },
    (s, i) => {
      for (const [a, b, t] of [['gain', 'gains', 'gainLife'], ['lose', 'loses', 'loseLife']]) {
        const w = doer(s, i, a, b); if (!w) continue; const much = W(s, w.i, 'that much life'); if (much >= 0) { if (!s.thatMany) return null; said(s, w.who); return { v: [{ t, who: w.who, n: s.thatMany }], i: much }; }
        let e = W(s, w.i, 'life equal to'); if (e >= 0) { const q = quantity(s, e); if (!q) return null; said(s, w.who); return { v: [{ t, who: w.who, n: q.v }], i: q.i }; }
        const n = N(s, w.i); e = n ? W(s, n.i, 'life') : -1; if (e < 0) return null; said(s, w.who); return { v: [{ t, who: w.who, n: n.v }], i: e };
      }
      return null;
    },
    (s, i) => {
      const w = doer(s, i, 'discard', 'discards'); if (!w) return null; const h = W(s, w.i, w.who === 'you' ? 'your hand' : 'their hand'); if (h >= 0) { said(s, w.who); s.thatMany = single(w.who) ? { discardedCount: true } : null; return { v: [{ t: 'discardHand', who: w.who }], i: h }; }
      const n = count(s, w.i), e = n ? W(s, n.i, n.v === 1 ? 'card' : 'cards') : -1; if (e < 0) return null; const r = W(s, e, 'at random'); if (r >= 0) { said(s, w.who); return { v: [{ t: 'discardRandom', who: w.who, n: n.v }], i: r }; }
      if (w.who === 'you' || W(s, e, 'unless') >= 0) return null; said(s, w.who); s.thatMany = null; return { v: [{ t: 'discardChoose', who: w.who, min: n.v, max: n.v, bind: 'discarded' }], i: e };
    },
    // "each opponent sacrifices a creature of their choice", "sacrifice two lands"
    (s, i) => { const w = doer(s, i, 'sacrifice', 'sacrifices'); if (!w) return null; const x = someOf(s, w.i); if (!x || (w.who === 'you' && x.n === 1)) return null; let j = x.i; const c = W(s, j, 'of their choice'); if (c >= 0) j = c; said(s, w.who); return { v: [Object.assign({ t: 'sacrificeChoose', group: x.v }, w.who === 'you' ? {} : { who: w.who }, x.n > 1 ? { n: x.n } : {})], i: j }; }
  );
  // Where damage can go: a group, an object, a player
  function destination(s, i) { const g = eachGroup(s, i); if (g) return g; const k = save(s), o = objectRef(s, i); if (o) { if (o.kind === 'obj') s.lastObj = o.v; else s.lastPlayer = o.v; return o; } restore(s, k); const p = playerRef(s, i); if (p && single(p.v)) s.lastPlayer = p.v; return p; }

  CLAUSES.push(
    // Searching (701.23)
    (s, i) => {
      let j = W(s, i, 'search your library for'), who = 'you', e; if (j < 0 && s.subject) { j = W(s, i, 'search their library for'); who = s.subject; } if (j < 0) return null;
      const step = { t: 'search', who, n: 1, group: {}, bind: 'found' }; let many = false;
      if (isA(s, j)) { const q = cardQuality(s, j); if (!q) return null; step.group = q.v; const g = Object.assign({}, q.v); j = qualities(s, q.i, g); step.group = g; }
      else { const u = W(s, j, 'up to'); if (u < 0) return null; const n = N(s, u); if (!n) return null; const c = cardsOf(s, n.i); if (!c) return null; Object.assign(step, { n: n.v, group: c.v, upTo: true }); j = c.i; many = true; if ((e = W(s, j, 'that share a land type')) >= 0) { step.share = true; j = e; } }
      const out = [step], what = { bound: 'found' }; s.lastObj = what; let done = false, shown = false;
      for (;;) {   // what is done with what was found
        let k = W(s, j, ', and'); if (k < 0) k = W(s, j, ','); if (k < 0) k = W(s, j, 'and'); if (k < 0) break;
        if (!shown && !done && (e = anyW(s, k, ['reveal it', 'reveal them', 'reveal that card', 'reveal those cards'])) >= 0) { out.push({ t: 'reveal', what }); shown = true; j = e; continue; }
        if (done) break;
        if (many && (e = W(s, k, 'put one onto the battlefield')) >= 0) { const t = W(s, e, 'tapped'), h = W(s, t >= 0 ? t : e, 'and the other into your hand'); if (h < 0 || step.n !== 2) return null; out.push({ t: 'splitFound', what, tapped: t >= 0 }); done = true; j = h; continue; }
        const p = inCard(s, k); if (p < 0) break;
        if ((e = W(s, p, 'onto the battlefield')) >= 0) { const t = W(s, e, 'tapped'); out.push({ t: 'putOntoBattlefield', what, under: who === 'you' ? 'you' : 'owner', tapped: t >= 0 }); j = t >= 0 ? t : e; } else if ((e = toYourHand(s, p)) >= 0) { out.push({ t: 'toHand', what }); j = e; } else if ((e = W(s, p, 'into your graveyard')) >= 0) { out.push({ t: 'toGraveyard', what }); j = e; } else return null;
        done = true;
      }
      if (!done) { e = anyW(s, j, [', then shuffle and put that card on top', ', then shuffle and put the card on top']); if (e < 0) return null; const o = W(s, e, 'of your library'); out.push({ t: 'shuffleThenTop', who, what }); return { v: out, i: o >= 0 ? o : e }; }
      return { v: out, i: j };
    },
    // Putting something onto the battlefield: "put target creature card from a graveyard onto the battlefield under your control", "put it onto the battlefield tapped"
    (s, i) => {
      const w = doer(s, i, 'put', 'puts'); if (!w) return null; const o = obj(s, w.i); if (!o || o.v === 'self') return null; let j = W(s, o.i, 'onto the battlefield'), under = w.who === 'you' && !s.subject ? 'you' : 'owner', e, tapped = false; if (j < 0) return null;
      if ((e = W(s, j, 'tapped')) >= 0) { tapped = true; j = e; } if ((e = W(s, j, 'under your control')) >= 0) { if (under !== 'you') return null; j = e; } else if ((e = anyW(s, j, ['under its owner\'s control', 'under their owners\' control'])) >= 0) { under = 'owner'; j = e; }
      s.lastObj = o.v; return { v: [Object.assign({ t: 'putOntoBattlefield', what: o.v, under }, tapped ? { tapped } : {})], i: j };
    },
    (s, i) => {   // "put a land card from your hand onto the battlefield tapped"
      const j = W(s, i, 'put'); if (j < 0) return null; let up = false, k = W(s, j, 'up to'); if (k >= 0) up = true; else k = j; const n = N(s, k), c = n ? cardsOf(s, n.i) : null; let e = c ? W(s, c.i, 'from your hand onto the battlefield') : -1; if (e < 0) return null;
      const t = W(s, e, 'tapped'); s.lastObj = { bound: 'put' }; return { v: [Object.assign({ t: 'putFromHand', who: 'you', group: c.v, bind: 'put' }, n.v !== 1 ? { n: n.v } : {}, up ? { upTo: true } : {}, t >= 0 ? { tapped: true } : {})], i: t >= 0 ? t : e };
    },
    // "return a creature card from your graveyard to your hand" (chosen as it resolves), "return ~ from your graveyard to the battlefield tapped"
    (s, i) => {
      const j = W(s, i, 'return'); if (j < 0) return null; let e = W(s, j, '~ from your graveyard to'); if (e >= 0) { let k = anyW(s, e, ['your hand', 'its owner\'s hand']); s.fromYard = true; if (k >= 0) return { v: [{ t: 'bounce', what: 'self' }], i: k }; k = W(s, e, 'the battlefield'); if (k < 0) return null; const t = W(s, k, 'tapped'); return { v: [Object.assign({ t: 'putOntoBattlefield', what: 'self', under: 'owner' }, t >= 0 ? { tapped: true } : {})], i: t >= 0 ? t : k }; }
      let up = false, k = W(s, j, 'up to'); if (k >= 0) up = true; else k = j; const n = N(s, k), c = n ? cardsOf(s, n.i) : null; e = c ? W(s, c.i, 'from your graveyard to') : -1; if (e < 0) return null; let to = 'hand', h = W(s, e, 'your hand'), t = -1; if (h < 0) { to = 'battlefield'; h = W(s, e, 'the battlefield'); if (h < 0) return null; t = W(s, h, 'tapped'); if (t >= 0) h = t; }
      s.lastObj = { bound: 'returned' }; return { v: [Object.assign({ t: 'returnChoose', group: c.v, to, bind: 'returned' }, n.v !== 1 ? { n: n.v } : {}, up ? { upTo: true } : {}, t >= 0 ? { tapped: true } : {})], i: h };
    },
    // "return all attacking creatures to their owner's hand", "return a land you control to its owner's hand"
    (s, i) => {
      const j = W(s, i, 'return'); if (j < 0) return null; const g = allGroup(s, j) || eachGroup(s, j); if (g) { const e = anyW(s, g.i, ['to their owner\'s hand', 'to their owners\' hands', 'to its owner\'s hand']); return e < 0 ? null : { v: [{ t: 'bounce', what: g.v }], i: e }; }
      const x = someOf(s, j), c = x ? W(s, x.i, 'you control to its owner\'s hand') : -1; return c < 0 || x.n !== 1 ? null : { v: [{ t: 'bounceChoose', group: x.v }], i: c };
    },
    // Into the library: on top, on the bottom, shuffled in
    (s, i) => { const j = W(s, i, 'put'), o = j < 0 ? null : obj(s, j); if (!o) return null; for (const where of ['top', 'bottom']) { const e = W(s, o.i, 'on ' + (where === 'top' ? 'top' : 'the bottom') + ' of'), k = e < 0 ? -1 : anyW(s, e, ['its owner\'s library', 'their owner\'s library', 'their owners\' libraries']); if (k >= 0) { s.lastObj = o.v; return { v: [{ t: 'toLibrary', what: o.v, where }], i: k }; } } return null; },
    (s, i) => { const j = W(s, i, 'shuffle'), o = j < 0 ? null : obj(s, j), e = o ? anyW(s, o.i, ['into its owner\'s library', 'into their owner\'s library', 'into their owners\' libraries']) : -1; return e < 0 ? null : { v: [{ t: 'toLibrary', what: o.v, shuffle: true }], i: e }; },
    (s, i) => { const j = W(s, i, 'the owner of'), o = j < 0 ? null : obj(s, j), e = o ? W(s, o.i, 'shuffles it into their library') : -1; if (e < 0) return null; s.lastObj = o.v; s.implied = s.lastPlayer = { ownerOf: o.v }; return { v: [{ t: 'toLibrary', what: o.v, shuffle: true }], i: e }; },
    (s, i) => { const w = doer(s, i, 'shuffle', 'shuffles'); if (!w) return null; const y = w.who === 'you' ? 'your' : 'their', a = W(s, w.i, y + ' hand and graveyard into ' + y + ' library'), b = a < 0 ? W(s, w.i, y + ' graveyard into ' + y + ' library') : -1; if (a < 0 && b < 0) return null; said(s, w.who); return { v: [{ t: 'shuffleIn', who: w.who, zones: a >= 0 ? ['hand', 'graveyard'] : ['graveyard'] }], i: Math.max(a, b) }; },
    // Showing and sorting the top of a library
    (s, i) => {
      const w = doer(s, i, 'reveal', 'reveals'); if (!w) return null; const y = w.who === 'you' ? 'your' : 'their'; let n = 1, e = W(s, w.i, 'the top card of ' + y + ' library'); if (e < 0) { const k = W(s, w.i, 'the top'), c = k < 0 ? null : N(s, k); if (!c) return null; n = c.v; e = W(s, c.i, 'cards of ' + y + ' library'); } if (e < 0 || !single(w.who)) return null;
      said(s, w.who); s.lastObj = { bound: 'looked' }; s.looked = w.who === 'you'; s.revealed = true; return { v: [{ t: 'revealTop', who: w.who, n, bind: 'looked' }], i: e };
    },
    (s, i) => { if (!s.looked) return null; const j = anyW(s, i, ['put them back in any order', 'put them back on top of your library in any order', 'put the rest back in any order', 'put the rest back on top of your library in any order']); return j < 0 ? null : { v: [{ t: 'reorderTop', from: 'looked' }], i: j }; },
    (s, i) => { if (!s.looked) return null; for (const [w, to] of [['put the rest into your graveyard', 'graveyard'], ['put the rest on the bottom of your library in any order', 'bottom'], ['put the rest into your hand', 'hand'], ['exile the rest', 'exile'], ['the rest into your graveyard', 'graveyard']]) { const j = W(s, i, w); if (j >= 0) return { v: [{ t: 'lookedRest', from: 'looked', to }], i: j }; } return null; },
    // "put one of them into your hand and the rest into your graveyard"
    (s, i) => { if (!s.looked) return null; const j = W(s, i, 'put'), n = j < 0 ? null : count(s, j), e = n ? anyW(s, n.i, ['of them into your hand and the rest into your graveyard', 'of those cards into your hand and the rest into your graveyard']) : -1; return e < 0 ? null : { v: [{ t: 'lookedPick', from: 'looked', group: {}, n: n.v, upTo: false, reveal: false, to: 'hand', bind: 'picked' }, { t: 'lookedRest', from: 'looked', to: 'graveyard' }], i: e }; },
    // Fighting, blocking and untapping
    (s, i) => { const o = obj(s, i), j = o ? W(s, o.i, 'fights') : -1; if (j < 0) return null; const b = obj(s, j); return b ? { v: [{ t: 'fight', a: o.v, b: b.v }], i: b.i } : null; },
    (s, i) => {
      const o = obj(s, i); if (!o) return null; for (const [w, rules] of CANT) for (const u of ['this turn', 'until your next turn']) { const j = W(s, o.i, w + ' ' + u); if (j >= 0) { s.lastObj = o.v; return { v: [{ t: 'ruleOn', what: o.v, rules, duration: u === 'this turn' ? 'eot' : 'yourNextTurn' }], i: j }; } }
      let j = anyW(s, o.i, ['doesn\'t untap during its controller\'s next untap step', 'don\'t untap during their controller\'s next untap step', 'don\'t untap during their controllers\' next untap steps']); if (j >= 0) { s.lastObj = o.v; return { v: [{ t: 'ruleOn', what: o.v, rules: ['doesntUntap'], duration: null }], i: j }; }
      j = W(s, o.i, 'attacks this turn if able'); if (j >= 0) { s.lastObj = o.v; return { v: [{ t: 'ruleOn', what: o.v, rules: ['mustAttack'], duration: 'eot' }], i: j }; } return null;
    },
    (s, i) => { const g = several(s, i); if (!g || !g.many) return null; for (const [w, rules] of CANT) { const j = W(s, g.i, w + ' this turn'); if (j >= 0) return { v: rules.map(rule => ({ t: 'ruleEffect', effect: { rule, group: g.v }, duration: 'eot' })), i: j }; } return null; },
    (s, i) => { const j = W(s, i, 'untap up to'), n = j < 0 ? null : N(s, j), tg = n ? typeGroup(s, n.i) : null; if (!thing(tg)) return null; const c = controlled(s, tg.i, tg.v); return { v: [{ t: 'untapChoose', n: n.v, group: c.v }], i: c.i }; },
    say2('prevent all combat damage that would be dealt this turn', { t: 'noCombatDamage' }), say2('proliferate', { t: 'proliferate' }), say2('populate', { t: 'populate' }), say2('investigate', () => ({ t: 'createToken', n: 1, token: E.predefinedToken('Clue'), bind: 'created' })), say2('take an extra turn after this one', { t: 'extraTurn', who: 'you' }),
    (s, i) => { const p = playerRef(s, i), j = p ? W(s, p.i, p.v === 'you' ? 'lose the game' : 'loses the game') : -1; return j < 0 ? null : { v: [{ t: 'loseGame', who: p.v }], i: j }; },
    (s, i) => { const p = playerRef(s, i), j = p && p.v !== 'you' ? W(s, p.i, 'takes an extra turn after this one') : -1; return j < 0 ? null : { v: [{ t: 'extraTurn', who: p.v }], i: j }; },
    (s, i) => { const o = obj(s, i), j = o ? W(s, o.i, 'connives') : -1; if (j < 0) return null; s.lastObj = o.v; return { v: [{ t: 'connive', what: o.v }], i: j }; },
    (s, i) => { const j = W(s, i, 'bolster'), n = j < 0 ? null : count(s, j); return n ? { v: [{ t: 'bolster', n: n.v }], i: n.i } : null; },
    (s, i) => { const j = W(s, i, 'monstrosity'), n = j < 0 ? null : N(s, j); return n ? { v: [{ t: 'monstrosity', n: n.v }], i: n.i } : null; },
    (s, i) => { const j = W(s, i, 'choose new targets for'), o = j < 0 ? null : obj(s, j); return o ? { v: [{ t: 'retarget', what: o.v }], i: o.i } : null; },
    (s, i) => { const j = W(s, i, 'copy'), o = j < 0 ? null : obj(s, j); if (!o || o.v === 'self') return null; const e = W(s, o.i, '. you may choose new targets for the copy'); return { v: [Object.assign({ t: 'copySpell', what: o.v }, e >= 0 ? { newTargets: true } : {})], i: e >= 0 ? e : o.i }; },   // 707.10c
    (s, i) => { const j = W(s, i, 'gain control of'), o = j < 0 ? null : obj(s, j); if (!o) return null; const e = W(s, o.i, 'until end of turn'); if (e < 0 && W(s, o.i, 'for as long as') >= 0) return null; s.lastObj = o.v; const d = e >= 0 ? 'eot' : s.duration; return { v: [Object.assign({ t: 'gainControl', what: o.v }, d ? { duration: d } : {})], i: e >= 0 ? e : o.i }; },
    (s, i) => { const j = W(s, i, 'double the number of'), k = j < 0 ? null : counterKind(s.t[j]), e = k ? W(s, j + 1, 'counters on') : -1; if (e < 0) return null; const g = eachGroup(s, e), o = g || obj(s, e); return o ? { v: [{ t: 'doubleCounters', kind: k, what: o.v }], i: o.i } : null; }
  );
  function say2(text, step) { return (s, i) => { const j = W(s, i, text); return j < 0 ? null : { v: [typeof step === 'function' ? step() : E.clone(step)], i: j }; }; }

  // ---------- static abilities ----------
  // Keywords and quoted abilities a group is given: "flying and ward {2}", "haste", "\"{T}: Add {G}.\""
  const GIVEN = a => a.kind === 'keyword' ? E.KEYWORDS.includes(a.name) || a.name === 'protection' || a.name === 'landwalk' : ['ward', 'annihilator', 'afterlife'].includes(a.name);
  function given(s, i) {
    const out = []; let j = i;
    for (;;) { const q = quoted(s, j), k = q || keywordPart(s, j); if (!k || (!q && !GIVEN(k.v))) return out.length ? { v: out, i: j, short: true } : null; out.push(k.v); j = k.i; if (q) { if (s.t[j] === '.') return { v: out, i: j }; }
      let e = W(s, j, ', and'); if (e < 0) e = s.t[j] === ',' ? j + 1 : W(s, j, 'and'); if (e >= 0) { const q2 = s.t[e] === '"', k2 = q2 ? null : keywordPart(Object.assign({}, s, { specs: [] }), e); if (q2 || (k2 && GIVEN(k2.v))) { j = reach(s, e); continue; } } return { v: out, i: j }; }
  }
  // What a condition may ask while characteristics are being worked out: nothing that needs those characteristics itself.
  const STEADY = ['control', 'yourTurn', 'opponentsMin', 'lifeMin', 'lifeMax', 'handMin', 'handMax', 'yardMin', 'selfTapped', 'selfCounters', 'monarchYou', 'blessing', 'graveyardTypesMin', 'gainedLife', 'castCount', 'drewCount', 'youAttacked'];
  const steady = c => Object.keys(c).some(k => STEADY.includes(k)) && Object.keys(c).every(k => STEADY.includes(k) || ['group', 'min'].includes(k));
  const STEADYQ = ['count', 'handSize', 'handOf', 'yard', 'countersOnSelf', 'greatest', 'opponentCount', 'lifeOf', 'diedThisTurn', 'graveyardTypes', 'cardTypesInGraveyards', 'librarySize', 'colorsAmong', 'landTypesAmong', 'castThisTurn'];
  const steadyQ = q => typeof q === 'object' && Object.keys(q).every(k => STEADYQ.includes(k)) && !JSON.stringify(q).includes('"target"');
  const RULES = [['can\'t attack or block', ['cantAttack', 'cantBlock']], ['can\'t be blocked', ['cantBeBlocked']], ['can\'t block', ['cantBlock']], ['can\'t attack', ['cantAttack']], ['attacks each combat if able', ['mustAttack']], ['attack each combat if able', ['mustAttack']]];
  // "<something> gets +1/+1, has flying and can't be blocked [as long as ...]": what it says about one object or a group, for as long as it's there
  function about(s) {
    let i = 0, cond = null, e;
    if ((e = W(s, 0, 'as long as')) >= 0) { const c = condition(s, e), k = c && steady(c.v) ? W(s, c.i, ',') : -1; if (k < 0) return null; cond = c.v; i = k; } else if ((e = W(s, 0, 'during your turn ,')) >= 0) { cond = { yourTurn: true }; i = e; }
    let who, j, many = false; if ((e = W(s, i, '~')) >= 0) { who = null; j = e; } else if ((e = anyW(s, i, ['enchanted', 'equipped'])) >= 0) { const t = TYPE_WORD(s.t[e]); if (!t && s.t[e] !== 'permanent') return null; who = Object.assign({ attachedBySrc: true }, t ? { types: [t] } : {}); j = reach(s, e + 1); }
    else { const g = several(s, i); if (!g) return null; who = g.v; j = g.i; many = g.many; }
    const at = who ? { affects: who } : { self: true }, layers = [], rules = {}, on = who || { self: true }; let any = false;
    for (;;) {
      if ((e = W(s, j, many ? 'get' : 'gets')) >= 0) { const op = change(s.t[e]); if (!op || !op.mod) return null; j = reach(s, e + 1); const f = W(s, j, 'for each'); if (f >= 0) { const q = forEach(s, f); if (!q || !steadyQ(q.v)) return null; op.by = q.v; j = q.i; } layers.push(Object.assign({ layer: '7c' }, at, { op })); }
      else if ((e = W(s, j, many ? 'have' : 'has')) >= 0) { const g = given(s, e); if (!g || g.short) return null; layers.push(Object.assign({ layer: '6' }, at, { op: { addAbilities: g.v } })); j = g.i; }
      else { const r = RULES.find(x => (e = W(s, j, x[0])) >= 0); if (!r) return null; if (W(s, e, 'by') >= 0 || W(s, e, 'except') >= 0 || W(s, e, 'unless') >= 0) return null; for (const k of r[1]) rules[k] = on; j = e; }
      any = true; let k = W(s, j, ', and'); if (k < 0) k = s.t[j] === ',' ? j + 1 : W(s, j, 'and'); if (k >= 0 && /^(gets?|has|have|can't|attacks?)$/.test(s.t[k] || '')) { j = reach(s, k); continue; } break;
    }
    if (!cond && (e = W(s, j, 'as long as')) >= 0) { const c = condition(s, e); if (!c || !steady(c.v)) return null; cond = c.v; j = c.i; }
    if (s.t[j] === '.') j = reach(s, j + 1); else if (s.t[j - 1] !== '"') return null;
    if (!any || (cond && Object.keys(rules).length)) return null; if (cond) for (const L of layers) L.cond = cond;
    return { v: Object.assign({ kind: 'static' }, layers.length ? { layers } : {}, rules), i: j };
  }
  // Spells of a kind that someone casts: "Artifact spells you cast", "Creature spells you cast of the chosen type", "Spells your opponents cast", "Noncreature spells"
  function spellsOf(s, i) {
    let g = {}, j; if (s.t[i] === 'spells') j = reach(s, i + 1); else { const tg = typeGroup(s, i, { and: true }); if (!tg || !tg.spell) return null; g = Object.assign({}, tg.v); j = tg.i; } let by = null, e; if ((e = W(s, j, 'you cast')) >= 0) { by = 'you'; j = e; } else if ((e = W(s, j, 'your opponents cast')) >= 0) { by = 'opponent'; j = e; }
    const m = mvSuffix(s, j, g); if (!m) return null; g = Object.assign({}, m.v); return { v: g, by, i: qualities(s, m.i, g) };
  }
  const fixed = (key, v) => ({ kind: 'static', [key]: v });
  const line = (text, v) => (s, i) => { const j = W(s, i, text); return j < 0 ? null : { v: Object.assign({ kind: 'static' }, E.clone(v)), i: j }; };
  STATICS.push(
    line('you have no maximum hand size .', { noMaxHand: true }), line('you may play an additional land on each of your turns .', { extraLands: 1 }), line('you may play two additional lands on each of your turns .', { extraLands: 2 }),
    line('players can\'t gain life .', { cantGainLife: 'any' }), line('your opponents can\'t gain life .', { cantGainLife: 'opponent' }), line('as ~ enters , choose a color .', { asEnters: 'color' }),
    line('~ is the chosen type in addition to its other types .', { layers: [{ layer: '4', self: true, op: { chosenCreatureType: true } }] }), line('~ doesn\'t untap during your untap step .', { doesntUntap: { self: true } }), line('untap all permanents you control during each other player\'s untap step .', { untapInOthers: { controller: 'you' } }),
    line('if one or more +1/+1 counters would be put on a creature you control , that many plus one +1/+1 counters are put on it instead .', { replace: { ev: 'counters', kind: '+1/+1', group: { types: ['creature'], controller: 'you' }, plus: 1 } }),
    line('if one or more tokens would be created under your control , twice that many of those tokens are created instead .', { replace: { ev: 'tokens', yours: true, times: 2 } }),
    (s, i) => { const j = anyW(s, i, ['enchanted creature doesn\'t untap during its controller\'s untap step .', 'enchanted permanent doesn\'t untap during its controller\'s untap step .']); return j < 0 ? null : { v: fixed('doesntUntap', { attachedBySrc: true }), i: j }; },
    // "~ enters tapped unless you have two or more opponents."
    (s, i) => { const j = W(s, i, '~ enters tapped unless'), c = j < 0 ? null : condition(s, j); if (!c || c.v.did || c.v.revealed || c.v.kicked) return null; const e = dot(s, c.i); return e < 0 ? null : { v: fixed('entersTapped', { unless: c.v }), i: e }; },
    // "As ~ enters, you may reveal an Island or Swamp card from your hand. If you don't, ~ enters tapped."
    (s, i) => { const j = W(s, i, 'as ~ enters , you may reveal'), q = j < 0 ? null : cardQuality(s, j), e = q ? anyW(s, q.i, ['from your hand . if you don\'t , ~ enters tapped .', 'from your hand . if you don\'t , it enters tapped .']) : -1; return e < 0 ? null : { v: fixed('entersTapped', { unlessReveal: q.v }), i: e }; },
    // "Each land is a Swamp in addition to its other land types." (305.7: it keeps what it has)
    (s, i) => { const g = several(s, i); if (!g) return null; let j = W(s, g.i, g.many ? 'are' : 'is'); if (j < 0) return null; if (isA(s, j)) j = reach(s, j + 1); const w = s.t[j], t = subtypeWord(w) || G.SUBTYPE_PLURAL[w]; if (!t) return null; const land = E.LAND_TYPES.includes(t); j = reach(s, j + 1);
      const e = anyW(s, j, land ? ['in addition to its other land types .', 'in addition to their other land types .', 'in addition to its other types .', 'in addition to their other types .'] : ['in addition to its other types .', 'in addition to their other types .']); return e < 0 ? null : { v: { kind: 'static', layers: [{ layer: '4', affects: g.v, op: { addSubtypes: [t] } }] }, i: e }; },
    (s, i) => (i === 0 ? about(s) : null),
    // "~ can't be blocked by creatures with power 2 or less.", "~ can't be blocked except by artifact creatures."
    (s, i) => { let who = { self: true }, j = W(s, i, '~ can\'t be blocked'); if (j < 0) { j = anyW(s, i, ['equipped creature can\'t be blocked', 'enchanted creature can\'t be blocked']); if (j < 0) return null; who = { attachedBySrc: true }; } const x = W(s, j, 'except by'), b = x >= 0 ? x : W(s, j, 'by'), g = b < 0 ? null : groupOf(s, b), e = g ? dot(s, g.i) : -1; return e < 0 || W(s, g.i - 2, 'or more creatures') >= 0 ? null : { v: fixed('blockedOnlyBy', { group: who, by: x >= 0 ? g.v : { not: g.v } }), i: e }; },
    // cheaper and dearer spells (601.2f)
    (s, i) => {
      const g = spellsOf(s, i); if (!g) return null; let j = W(s, g.i, 'cost'); const m = j < 0 ? null : manaSymbols(s, j); if (!m || m.v.length !== 1 || !/^\d+$/.test(m.v[0])) return null; const n = +m.v[0], less = W(s, m.i, 'less to cast .'), more = W(s, m.i, 'more to cast .');
      if (less >= 0) return g.by === 'you' ? { v: fixed('spellsCostLess', { group: g.v, n }), i: less } : null; if (more < 0 || g.by === 'you') return null; return { v: fixed('spellsCostMore', Object.assign({ group: g.v, n }, g.by === 'opponent' ? { opponents: true } : {})), i: more };
    },
    (s, i) => { const g = spellsOf(s, i), j = g && g.by === 'you' ? W(s, g.i, 'can\'t be countered .') : -1; if (j >= 0) return { v: fixed('yoursCantBeCountered', Object.assign({}, g.v, { controller: 'you' })), i: j }; const tg = typeGroup(s, i), e = tg && tg.spell ? W(s, tg.i, 'you control can\'t be countered .') : -1; return e < 0 ? null : { v: fixed('yoursCantBeCountered', Object.assign({}, tg.v, { controller: 'you' })), i: e }; },
    // "Creatures can't attack you unless their controller pays {2} for each creature they control that's attacking you." (508.1h)
    (s, i) => { let j = W(s, i, 'creatures can\'t attack you'), walkers = false; if (j < 0) return null; const w = W(s, j, 'or planeswalkers you control'); if (w >= 0) { walkers = true; j = w; } j = W(s, j, 'unless their controller pays'); const m = j < 0 ? null : manaSymbols(s, j); if (!m || m.v.length !== 1 || !/^\d+$/.test(m.v[0])) return null;
      const e = walkers ? W(s, m.i, 'for each of those creatures .') : W(s, m.i, 'for each creature they control that\'s attacking you .'); return e < 0 ? null : { v: fixed('attackTax', Object.assign({ n: +m.v[0] }, walkers ? { walkers } : {})), i: e }; },
    (s, i) => { const g = several(s, i), j = g && g.many && g.v.controller === 'opponent' ? W(s, g.i, 'enter tapped .') : -1; return j < 0 ? null : { v: fixed('othersEnterTapped', g.v), i: j }; },
    // "Whenever enchanted land is tapped for mana, its controller adds an additional {G}.": a mana ability (605.1b), so it adds its mana at once
    (s, i) => {
      let j = W(s, i, 'whenever'), group, you = false, e; if (j < 0) return null; if ((e = W(s, j, 'enchanted land is tapped for mana , its controller adds')) >= 0) { group = { attachedBySrc: true }; j = e; }
      else if ((e = W(s, j, 'you tap')) >= 0 && isA(s, e)) { const tg = typeGroup(s, reach(s, e + 1)), k = thing(tg) ? W(s, tg.i, 'for mana , add') : -1; if (k < 0) return null; group = tg.v; you = true; j = k; } else if (isA(s, j)) { const tg = typeGroup(s, reach(s, j + 1)), k = thing(tg) ? W(s, tg.i, 'is tapped for mana , its controller adds') : -1; if (k < 0) return null; group = tg.v; j = k; } else return null;
      e = W(s, j, 'an additional'); if (e < 0) return null; const m = manaSymbols(s, e); let effect, k; if (m && m.v.every(x => /^[WUBRGC]$/.test(x))) { effect = [{ t: 'addMana', mana: m.v }]; k = m.i; } else { k = W(s, e, 'one mana of any color'); if (k < 0) return null; effect = [{ t: 'addMana', anyColor: 1 }]; }
      k = dot(s, k); return k < 0 ? null : { v: fixed('manaBonus', Object.assign({ group, effect }, you ? { you } : {})), i: k };
    },
    // "~'s power and toughness are each equal to the number of creatures you control." (604.3)
    (s, i) => { const j = W(s, i, '~\'s power and toughness are each equal to'), q = j < 0 ? null : quantity(s, j), e = q && steadyQ(q.v) ? dot(s, q.i) : -1; return e < 0 ? null : { v: { kind: 'static', cda: true, layers: [{ layer: '7a', self: true, op: { pt: [q.v, q.v] } }] }, i: e }; },
    // entering with counters: "for each ...", "equal to ...", "where X is ...", "if ~ was kicked"
    (s, i) => {
      const kick = W(s, i, 'if ~ was kicked , it enters with'), j = kick >= 0 ? kick : W(s, i, '~ enters with'); if (j < 0) return null; const eq = W(s, j, 'a number of'), n = eq >= 0 ? { v: null, i: eq } : N(s, j); if (!n) return null; const kind = counterKind(s.t[n.i]), e = kind ? W(s, n.i + 1, (n.v === 1 ? 'counter' : 'counters') + ' on it') : -1; if (e < 0) return null; let amount = n.v, k = e, f;
      if (eq >= 0) { f = W(s, k, 'equal to'); const q = f < 0 ? null : quantity(s, f); if (!q) return null; amount = q.v; k = q.i; } else if ((f = W(s, k, 'for each')) >= 0) { const q = forEach(s, f); if (!q || typeof n.v !== 'number') return null; amount = n.v === 1 ? q.v : { times: [n.v, q.v] }; k = q.i; } else if ((f = W(s, k, ', where x is')) >= 0) { const q = quantity(s, f); if (!q || !n.v || !n.v.x || q.v.x) return null; amount = q.v; k = q.i; } else if (kick < 0) return null;
      if (kick >= 0) { if (typeof amount !== 'number') return null; amount = { times: [amount, { timesKicked: true }] }; } k = dot(s, k); return k < 0 ? null : { v: fixed('entersWith', { kind, n: amount }), i: k };
    },
    // 118.8: "As an additional cost to cast ~, sacrifice an artifact or creature.", "... pay X life.", "... sacrifice a creature or pay {3}."
    (s, i) => {
      let j = W(s, i, 'as an additional cost to cast ~ ,'); if (j < 0) return null; const oneOf = [];
      for (;;) {
        let e, c = null; if ((e = W(s, j, 'sacrifice')) >= 0) { const x = someOf(s, e); if (!x) return null; c = Object.assign({ sacrifice: x.v }, x.n > 1 ? { sacrificeN: x.n } : {}); j = x.i; } else if ((e = W(s, j, 'discard')) >= 0) { const n = count(s, e), x = n ? cardsOf(s, n.i) : null; if (!x) return null; c = Object.assign({ discard: n.v }, Object.keys(x.v).length ? { discardGroup: x.v } : {}); j = x.i; }
        else if ((e = W(s, j, 'pay')) >= 0) { const m = manaSymbols(s, e); if (m) { if (m.v.includes('X')) return null; c = { mana: m.v }; j = m.i; } else { const n = N(s, e), l = n ? W(s, n.i, 'life') : -1; if (l < 0) return null; c = { life: n.v }; j = l; } } else return null;
        oneOf.push(c); if (s.t[j] === 'or') { j = reach(s, j + 1); continue; } break;
      }
      j = dot(s, j); return j < 0 || (oneOf.length > 1 && oneOf.some(c => c.life && c.life.x)) ? null : { v: fixed('additionalCost', { oneOf }), i: j };
    },
    // 118.9: "You may pay 1 life and exile a blue card from your hand rather than pay ~'s mana cost.", "If you control a Swamp, you may pay 4 life rather than ..."
    (s, i) => {
      let j = i, cond = null, e = W(s, i, 'if'); if (e >= 0) { const c = condition(s, e), k = c && !c.v.did && !c.v.revealed ? W(s, c.i, ',') : -1; if (k < 0) return null; cond = c.v; j = k; } j = W(s, j, 'you may'); if (j < 0) return null; const c = { mana: null };
      for (;;) {
        if ((e = W(s, j, 'pay')) >= 0) { const m = manaSymbols(s, e); if (m) { if (c.mana || m.v.includes('X')) return null; c.mana = m.v; j = m.i; } else { const n = count(s, e), l = n ? W(s, n.i, 'life') : -1; if (l < 0 || c.life) return null; c.life = n.v; j = l; } }
        else if ((e = W(s, j, 'exile')) >= 0) { const n = count(s, e), x = n ? cardsOf(s, n.i) : null, h = x ? W(s, x.i, 'from your hand') : -1; if (h < 0 || c.exileFromHand) return null; c.exileFromHand = { group: x.v, n: n.v }; j = h; }
        else if ((e = W(s, j, 'sacrifice')) >= 0) { const x = someOf(s, e); if (!x || c.sacrifice) return null; c.sacrifice = x.v; if (x.n > 1) c.sacrificeN = x.n; j = x.i; }
        else if ((e = W(s, j, 'return')) >= 0) { const x = someOf(s, e), h = x ? anyW(s, x.i, ['you control to their owner\'s hand', 'you control to its owner\'s hand']) : -1; if (h < 0 || c.returnGroup) return null; c.returnGroup = x.v; c.returnN = x.n; j = h; } else return null;
        if (s.t[j] === 'and') { j = reach(s, j + 1); continue; } break;
      }
      j = W(s, j, 'rather than pay ~\'s mana cost .'); return j < 0 ? null : { v: fixed('altCost', Object.assign({ cost: c }, cond ? { cond } : {})), i: j };
    }
  );

  // ---------- the second batch, in order of how much the cards are played ----------
  MORE.given.push((s, i) => { const k = keywordPart(s, i); return k && GIVEN(k.v) && !E.KEYWORDS.includes(k.v.name) ? k : null; });   // "gains flying and protection from red", "creatures you control have ward {1}"
  const equipOf = (cost, group) => ({ kind: 'activated', name: 'equip', cost: { tap: false, mana: cost }, sorcery: true, effect: [{ t: 'attach', what: 'self', to: { target: 't1' } }], targets: [{ id: 't1', filter: { kind: 'permanent', group: Object.assign({ types: ['creature'] }, group, { controller: 'you' }) }, min: 1, max: 1 }], mana: false });
  MORE.keyword.push(
    say('convoke', { kind: 'keyword', name: 'convoke' }),   // 702.51
    // "Equip legendary creature {3}", "Equip Knight {2}", "Equip commander {3}" (702.6c)
    (s, i) => { let j = W(s, i, 'equip'); if (j < 0) return null; const c = W(s, j, 'commander'); let g = null; if (c >= 0) { g = { commander: true }; j = c; } else { const tg = typeGroup(s, j); if (!thing(tg)) return null; g = tg.v; j = tg.i; } const m = manaSymbols(s, j); return m ? { v: equipOf(m.v, g), i: m.i } : null; },
    // Cumulative upkeep [cost] (702.24a)
    (s, i) => {
      let j = W(s, i, 'cumulative upkeep'); if (j < 0) return null; const m = manaSymbols(s, j); let cost, e; if (m) { if (m.v.some(x => !/^(\d+|[WUBRGC])$/.test(x))) return null; cost = { mana: m.v }; j = m.i; } else { e = W(s, j, '— pay'); const n = e < 0 ? null : count(s, e), l = n ? W(s, n.i, 'life') : -1; if (l < 0) return null; cost = { life: n.v }; j = l; }
      return { v: { kind: 'triggered', name: 'cumulative upkeep', trigger: { on: 'step', step: 'upkeep', whose: 'you' }, effect: [Object.assign({ t: 'cumulativeUpkeep' }, cost)], targets: [] }, i: j };
    }
  );
  MORE.quantity.push(
    (s, i) => {   // "the number of artifacts and enchantments your opponents control", "the number of creatures you control of the chosen type"
      const j = W(s, i, 'the number of'), tg = j < 0 ? null : typeGroup(s, j, { and: true }); if (!thing(tg) || !plural(s, tg)) return null; const c = controlled(s, tg.i, tg.v); if (!c.v.controller) return null; let k = c.i; const e = W(s, k, 'of the chosen type'); if (e >= 0) { c.v.chosenType = true; k = e; } else if (JSON.stringify(typeGroup(s, j)) === JSON.stringify(tg)) return null; return { v: { count: { all: c.v } }, i: k };
    }
  );
  MORE.each.push((s, i) => { const j = anyW(s, i, ['spell you\'ve cast this turn', 'spell you cast this turn']); return j < 0 ? null : { v: { castThisTurn: true }, i: j }; });
  const colorsOr = (s, i) => { const l = []; let j = i; for (;;) { const c = E.COLOR_WORDS[s.t[j]]; if (!c) return l.length ? { v: l, i: j } : null; l.push(c); j = reach(s, j + 1); if (s.t[j] === 'or' && E.COLOR_WORDS[s.t[j + 1]]) j = reach(s, j + 1); } };
  MORE.condition.push(
    (s, i) => { const j = W(s, i, 'you control'), n = j < 0 ? null : count(s, j), o = n ? W(s, n.i, 'or more') : -1, tg = o < 0 ? null : typeGroup(s, o), e = thing(tg) ? W(s, tg.i, 'with different names') : -1; return e < 0 ? null : { v: { differentNames: tg.v, min: n.v }, i: e }; },
    (s, i) => { const j = W(s, i, 'an opponent has cast a'), c = j < 0 ? null : colorsOr(s, j), e = c ? W(s, c.i, 'spell this turn') : -1; return e < 0 ? null : { v: { opponentCast: { colors: c.v } }, i: e }; },
    (s, i) => { const j = anyW(s, i, ['it\'s', 'it is']), c = j < 0 || !s.lastObj ? null : colorsOr(s, j); return c && c.v.length === 1 && s.t[c.i - 2] !== 'or' ? { v: { isA: s.lastObj, group: { colors: c.v } }, i: c.i } : null; }
  );
  VERBS.push(['attacks or becomes the target of a spell', null, [{ on: 'attacks' }, { on: 'becomesTarget', of: 'spell' }]], ['becomes the target of a spell or ability an opponent controls', null, [{ on: 'becomesTarget', byOpponent: true }]], ['becomes the target of a spell or ability', null, [{ on: 'becomesTarget' }]], ['becomes the target of a spell', null, [{ on: 'becomesTarget', of: 'spell' }]]);
  MORE.trigger.push(
    (s, i) => { const j = anyW(s, i, ['when ~ enters untapped', 'whenever ~ enters untapped']); return j < 0 ? null : { v: { on: 'enters', self: true, untapped: true }, i: j }; },
    (s, i) => { const j = W(s, i, 'whenever you create or sacrifice a token'); return j < 0 ? null : { v: { on: 'any', of: [{ on: 'createsToken' }, { on: 'sacrifices', who: 'you', group: { isToken: true } }] }, i: j }; },
    (s, i) => { let j = W(s, i, 'whenever you cast a'); if (j < 0) return null; const tg = typeGroup(s, j), e = tg && tg.spell ? W(s, tg.i, 'of the chosen type') : -1; if (e < 0) return null; s.lastObj = s.thatSpell = 'eventObject'; return { v: { on: 'cast', by: 'you', spell: { group: Object.assign({}, tg.v, { chosenType: true }) } }, i: e }; }
  );
  // "Each creature you control gets a counter. Those creatures gain ...": the same ones, if what was done can't have changed which they are
  const sameAfter = g => g && Object.keys(g).every(k => ['types', 'anyType', 'subtypes', 'supertypes', 'controller', 'other', 'withCounter', 'counter', 'counters', 'hasCounter'].includes(k));
  const ALONE = ['draw', 'gainLife', 'loseLife', 'scry', 'surveil', 'mill'];
  const PAYER = ['if the player doesn\'t ,', 'if that player doesn\'t ,', 'if they don\'t ,'];
  MORE.clause.push(
    (s, i) => { const j = W(s, i, 'you may cast spells this turn as though they had flash'); return j < 0 ? null : { v: [{ t: 'playerEffect', who: 'you', effect: { flashFor: {} }, duration: 'eot' }], i: j }; },
    (s, i) => { const j = W(s, i, 'sacrifice it unless it escaped'); return j < 0 ? null : { v: [{ t: 'if', cond: { not: { escaped: true } }, body: [{ t: 'sacrifice', what: 'self' }] }], i: j }; },   // 702.139c
    // "that player may pay {2}. If the player doesn't, you create a Treasure token."
    (s, i) => {
      const p = playerRef(s, i); if (!p || p.v === 'you' || !single(p.v)) return null; let j = W(s, p.i, 'may pay'); if (j < 0) return null; const m = manaSymbols(s, j); let cost; if (m) { if (m.v.includes('X')) return null; cost = { mana: m.v }; j = m.i; } else { const n = count(s, j), l = n ? W(s, n.i, 'life') : -1; if (l < 0) return null; cost = { life: n.v }; j = l; }
      j = W(s, j, '.'); j = j < 0 ? -1 : anyW(s, j, PAYER); if (j < 0) return null; const b = clause(s, j); return b ? { v: [{ t: 'unless', payer: p.v, cost, body: b.v }], i: b.i } : null;
    }
  );
  CLAUSES.unshift(
    // How long comes last: "you gain protection from everything until your next turn", "your life total can't change until your next turn"
    (s, i) => { if (s.duration) return null; for (const [w, effect] of [['you gain protection from everything', { protection: 'everything' }], ['your life total can\'t change', { lifeCantChange: true }]]) { const j = W(s, i, w); if (j < 0) continue; const a = W(s, j, 'until your next turn'), b = anyW(s, j, ['until end of turn', 'this turn']); if (a < 0 && b < 0) return null; return { v: [{ t: 'playerEffect', who: 'you', effect, duration: a >= 0 ? 'yourNextTurn' : 'eot' }], i: a >= 0 ? a : b }; } return null; },
    (s, i) => { const j = W(s, i, 'your opponents can\'t cast spells this turn'); return j < 0 ? null : { v: [{ t: 'playerEffect', who: 'each opponent', effect: { cantCast: true }, duration: 'eot' }], i: j }; },
    (s, i) => { const j = W(s, i, 'spells you control can\'t be countered this turn'); return j < 0 ? null : { v: [{ t: 'playerEffect', who: 'you', effect: { spellsSafe: true }, duration: 'eot' }], i: j }; },
    // "Choose a color. Add an amount of mana of that color equal to your devotion to that color."
    (s, i) => { const j = W(s, i, 'choose a color . add an amount of mana of that color equal to'); if (j < 0) return null; const d = W(s, j, 'your devotion to that color'); if (d >= 0) return { v: [{ t: 'addMana', chooseColor: { devotion: 'chosen' } }], i: d }; const q = quantity(s, j); return q && !q.v.x ? { v: [{ t: 'addMana', chooseColor: q.v }], i: q.i } : null; },
    // "Change the target of target spell or ability with a single target." (115.7a)
    (s, i) => { let j = W(s, i, 'change the target of'); if (j < 0) return null; const o = obj(s, j); if (!o || !o.v.target) return null; const e = W(s, o.i, 'with a single target'), sp = s.specs.find(x => x.id === o.v.target); if (e < 0 || !sp || !['stack', 'spell'].includes(sp.filter.kind)) return null; sp.filter = Object.assign({}, sp.filter, { single: true }); return { v: [{ t: 'retarget', what: o.v, must: true }], i: e }; },
    (s, i) => { const o = obj(s, i); if (!o) return null; const j = anyW(s, o.i, ['gains protection from the color of your choice until end of turn', 'gain protection from the color of your choice until end of turn']); if (j < 0) return null; s.lastObj = o.v; return { v: [{ t: 'grantProtection', what: o.v, duration: 'eot' }], i: j }; },
    // "Those creatures gain indestructible until end of turn."
    (s, i) => {
      let j = anyW(s, i, ['those creatures', 'those permanents']), what = null; if (j >= 0) what = s.lastGroup && s.lastGroup.all ? s.lastGroup : s.counted && sameAfter(s.counted.all) ? s.counted : null; else if ((j = W(s, i, 'they')) >= 0) what = s.lastObj && s.lastObj.bound === 'created' ? s.lastObj : null; if (!what) return null;
      const r = pump(s, j, what, true); if (r) return r; const e = W(s, j, 'gain'), kl = e < 0 ? null : keywordList(s, e); if (!kl) return null; let k = W(s, kl.i, 'until end of turn'), d = 'eot'; if (k < 0) { k = W(s, kl.i, 'until your next turn'); d = 'yourNextTurn'; } return k < 0 ? null : { v: [{ t: 'continuous', what, layers: [{ layer: '6', op: { addAbilities: kl.v } }], duration: d }], i: k };
    },
    (s, i) => { const j = W(s, i, 'each creature deals'), n = j < 0 ? null : count(s, j), e = n ? W(s, n.i, 'damage to its controller') : -1; return e < 0 ? null : { v: [{ t: 'eachHitsController', group: { types: ['creature'] }, n: n.v }], i: e }; },
    // "You and target opponent each draw a card."
    (s, i) => { const j = W(s, i, 'you and'), p = j < 0 ? null : playerRef(s, j), e = p && p.v !== 'you' && single(p.v) ? W(s, p.i, 'each') : -1; if (e < 0) return null; const c = clause(s, e); if (!c || !c.v.length || c.v.some(x => !ALONE.includes(x.t) || (x.who && x.who !== 'you'))) return null; s.lastPlayer = p.v; return { v: c.v.concat(c.v.map(x => Object.assign(E.clone(x), { who: p.v }))), i: c.i }; },
    (s, i) => { const j = W(s, i, 'shuffle ~ into its owner\'s library'); return j < 0 ? null : { v: [{ t: 'toLibrary', what: 'self', shuffle: true }], i: j }; },
    (s, i) => { if (!s.isSpell && i !== 0 && s.t[i - 1] !== 'and' && s.t[i - 1] !== ',' && s.t[i - 1] !== '.') return null; const j = W(s, i, 'you untap all'); return j < 0 ? null : clause(s, j - 2); },
    (s, i) => { const j = W(s, i, 'for each'), tg = j < 0 ? null : typeGroup(s, j, { each: true }); if (j < 0) return null; let g = null, k; const t = W(s, j, 'token you control'); if (t < 0) return null; g = { isToken: true, controller: 'you' }; k = W(s, t, ', create a token that\'s a copy of that permanent'); return k < 0 ? null : { v: [{ t: 'createCopyToken', each: true, of: { all: g }, bind: 'created' }], i: k }; },
    // "Creatures your opponents control attack this turn if able."
    (s, i) => { const g = several(s, i); if (!g || !g.many) return null; const j = W(s, g.i, 'attack this turn if able'); return j < 0 ? null : { v: [{ t: 'ruleEffect', effect: { rule: 'mustAttack', group: g.v }, duration: 'eot' }], i: j }; },
    // "Put all creature cards from all graveyards onto the battlefield under your control.", "Return all creature cards from your graveyard to the battlefield."
    (s, i) => {
      const put = W(s, i, 'put all'), ret = put >= 0 ? -1 : W(s, i, 'return all'); if (put < 0 && ret < 0) return null; const c = cardsOf(s, put >= 0 ? put : ret); if (!c || !Object.keys(c.v).length) return null; const all = W(s, c.i, 'from all graveyards'), mine = W(s, c.i, 'from your graveyard'), e = all >= 0 ? all : mine; if (e < 0) return null;
      let j = W(s, e, put >= 0 ? 'onto the battlefield' : 'to the battlefield'); if (j < 0) { j = mine >= 0 && ret >= 0 ? W(s, e, 'to your hand') : -1; return j < 0 ? null : { v: [{ t: 'bounce', what: { inGraveyards: c.v, whose: 'you' } }], i: j }; } const t = W(s, j, 'tapped'); if (t >= 0) j = t; let under = 'owner', u = W(s, j, 'under your control'); if (u >= 0) { under = 'you'; j = u; } else if ((u = W(s, j, 'under their owners\' control')) >= 0) j = u; else if (all >= 0) return null;
      s.lastObj = { bound: 'put' }; return { v: [Object.assign({ t: 'putOntoBattlefield', what: Object.assign({ inGraveyards: c.v }, all >= 0 ? {} : { whose: 'you' }), under, bind: 'put' }, t >= 0 ? { tapped: true } : {})], i: j };
    },
    (s, i) => { const j = W(s, i, 'each player exiles all creature cards from their graveyard , then sacrifices all creatures they control , then puts all cards they exiled this way onto the battlefield'); return j < 0 ? null : { v: [{ t: 'livingDeath' }], i: j }; },
    // "put target artifact card from your graveyard on top of your library"
    (s, i) => { const j = W(s, i, 'put'), o = j < 0 ? null : obj(s, j), sp = o && o.v.target ? s.specs.find(x => x.id === o.v.target) : null; if (!sp || sp.filter.kind !== 'card' || sp.filter.owner !== 'you') return null; for (const where of ['top', 'bottom']) { const e = W(s, o.i, (where === 'top' ? 'on top' : 'on the bottom') + ' of your library'); if (e >= 0) { s.lastObj = o.v; return { v: [{ t: 'toLibrary', what: o.v, where }], i: e }; } } return null; },
    (s, i) => { const o = W(s, i, 'attach it to'), t = o < 0 || !s.lastObj && !s.selfEnters ? null : obj(s, o); return t && t.v.target ? { v: [{ t: 'attach', what: s.lastObj && s.lastObj !== t.v ? s.lastObj : 'self', to: t.v }], i: t.i } : null; },
    // "you may reveal it and put it into your hand"
    (s, i) => { const o = W(s, i, 'reveal it and put it into your hand'); return o < 0 || !s.lastObj ? null : { v: [{ t: 'reveal', what: s.lastObj }, { t: 'toHand', what: s.lastObj }], i: o }; }
  );

  // "triggers an additional time" (603.2d)
  function causing(s, i, verb) { if (!isA(s, i)) return null; if (s.t[i + 1] === 'permanent') { const e = W(s, reach(s, i + 2), verb); return e < 0 ? null : { v: {}, i: e }; } const tg = typeGroup(s, reach(s, i + 1)); if (!thing(tg)) return null; const c = controlled(s, tg.i, tg.v), e = W(s, c.i, verb); return e < 0 ? null : { v: c.v, i: e }; }
  STATICS.unshift(
    (s, i) => {
      let j = W(s, i, 'if'); if (j < 0) return null;
      for (const [verb, kind] of [['entering causes', 'enters'], ['dying causes', 'dies']]) { const c = causing(s, j, verb), e = c ? W(s, c.i, 'a triggered ability of a permanent you control to trigger , that ability triggers an additional time .') : -1; if (e >= 0) return { v: fixed('extraTrigger', { cause: kind, by: c.v, of: { controller: 'you' } }), i: e }; }
      j = W(s, j, 'a triggered ability of'); if (j < 0) return null; const other = s.t[j] === 'another'; if (!other && !isA(s, j)) return null; let g, k = reach(s, j + 1); if (s.t[k] === 'permanent') { g = {}; k = reach(s, k + 1); } else { const tg = typeGroup(s, k); if (!thing(tg)) return null; g = tg.v; k = tg.i; }
      const c = controlled(s, k, g); if (c.v.controller !== 'you') return null; g = Object.assign({}, c.v, other ? { other: true } : {}); k = c.i; const t = W(s, k, 'of the chosen type'); if (t >= 0) { g.chosenType = true; k = t; } const e = anyW(s, k, ['triggers , it triggers an additional time .', 'triggers , that ability triggers an additional time .']); return e < 0 ? null : { v: fixed('extraTrigger', { of: g }), i: e };
    },
    (s, i) => { let g, j; const p = W(s, i, 'permanents entering'); if (p >= 0) { g = {}; j = p; } else { const tg = typeGroup(s, i, { and: true }); if (!thing(tg) || !plural(s, tg)) return null; g = tg.v; j = W(s, tg.i, 'entering'); if (j < 0) return null; } const a = W(s, j, 'don\'t cause abilities to trigger .'), b = W(s, j, 'don\'t cause abilities of permanents your opponents control to trigger .'); return a < 0 && b < 0 ? null : { v: fixed(b >= 0 ? 'foesEnterTriggers' : 'noEnterTriggers', g), i: a >= 0 ? a : b }; },
    // "If one or more +1/+1 counters would be put on a creature you control, twice that many +1/+1 counters are put on that creature instead." (614)
    (s, i) => {
      let j = W(s, i, 'if one or more +1/+1 counters would be put on a'); if (j < 0) return null; const what = s.t[j], tg = what === 'permanent' ? { v: {}, i: reach(s, j + 1) } : typeGroup(s, j); if (what !== 'permanent' && !thing(tg)) return null; const c = controlled(s, tg.i, tg.v); if (c.v.controller !== 'you') return null; j = W(s, c.i, ','); if (j < 0) return null;
      const a = W(s, j, 'twice that many +1/+1 counters are put on'), b = W(s, j, 'that many plus one +1/+1 counters are put on'), k = a >= 0 ? a : b; if (k < 0) return null; const e = anyW(s, k, ['that ' + what + ' instead .', 'it instead .']); return e < 0 ? null : { v: { kind: 'static', replace: Object.assign({ ev: 'counters', kind: '+1/+1', group: c.v }, a >= 0 ? { times: 2 } : { plus: 1 }) }, i: e };
    },
    line('spells you control can\'t be countered .', { yoursCantBeCountered: { controller: 'you' } }),
    line('during your turn , your opponents can\'t cast spells or activate abilities of artifacts , creatures , or enchantments .', { opponentsCantCastYourTurn: true, opponentsCantActivateYourTurn: { anyType: ['artifact', 'creature', 'enchantment'] } }),
    line('if you would draw a card while your library has no cards in it , you win the game instead .', { winOnEmptyDraw: true }),
    line('you may play lands from your graveyard .', { landsFromGraveyard: true }),
    line('lands you control are every basic land type in addition to their other types .', { layers: [{ layer: '4', affects: { types: ['land'], controller: 'you' }, op: { addSubtypes: ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest'] } }] }),
    line('untap ~ during each other player\'s untap step .', { untapInOthers: { self: true } }),
    (s, i) => { const j = W(s, i, 'untap all'), tg = j < 0 ? null : typeGroup(s, j, { and: true }), c = thing(tg) ? controlled(s, tg.i, tg.v) : null, e = c && c.v.controller === 'you' ? W(s, c.i, 'during each other player\'s untap step .') : -1; return e < 0 ? null : { v: fixed('untapInOthers', c.v), i: e }; },
    // "You may cast spells as though they had flash.", "You may cast creature spells as though they had flash."
    (s, i) => { const j = W(s, i, 'you may cast'); if (j < 0) return null; let g = {}, k; if (s.t[j] === 'spells') k = reach(s, j + 1); else { const tg = typeGroup(s, j, { and: true }); if (!tg || !tg.spell) return null; g = tg.v; k = tg.i; } const e = W(s, k, 'as though they had flash .'); return e < 0 ? null : { v: fixed('flashFor', g), i: e }; },
    // "Creature spells of the chosen type cost {2} less to cast.": whoever casts them
    (s, i) => { const tg = typeGroup(s, i, { and: true }); if (!tg || !tg.spell) return null; const e = W(s, tg.i, 'of the chosen type cost'), m = e < 0 ? null : manaSymbols(s, e), k = m && m.v.length === 1 && /^\d+$/.test(m.v[0]) ? W(s, m.i, 'less to cast .') : -1; return k < 0 ? null : { v: fixed('spellsCostLess', { group: Object.assign({}, tg.v, { chosenType: true }), n: +m.v[0], any: true }), i: k }; },
    // "~'s power is equal to the number of creatures you control." (604.3)
    (s, i) => { const j = W(s, i, '~\'s power is equal to'), q = j < 0 ? null : quantity(s, j), e = q && steadyQ(q.v) ? dot(s, q.i) : -1; return e < 0 ? null : { v: { kind: 'static', cda: true, layers: [{ layer: '7a', self: true, op: { pt: [q.v, null] } }] }, i: e }; }
  );
  // What a doing named, for "those creatures" and "the chosen cards"
  { const at = CLAUSES.slice(); CLAUSES.length = 0; for (const f of at) CLAUSES.push((s, i) => { const r = f(s, i); if (r) for (const x of r.v) if (['exileTop', 'revealTop', 'lookTop'].includes(x.t) && s.lastObj && s.lastObj.bound) s.lastCard = s.lastObj; else if (x.t === 'exile' && x.what === 'self') s.lastCard = null; else if (x.t === 'putCounters' && x.on && x.on.all && sameAfter(x.on.all)) s.lastGroup = x.on; else if (x.t === 'draw' && x.n && x.n.count && x.n.count.all && sameAfter(x.n.count.all)) s.lastGroup = x.n.count; return r; }); }

  // A battle needs defense counters, a protector and attacks against it (310), which aren't built: it stays unread, whatever its text says.
  MORE.finish.push(({ face, unread, gaps }) => { if (/\bBattle\b/.test(face.typeLine || face.type_line || '') || (face.types || []).includes('battle')) { unread.push('Battle: defense and its protector'); gaps.push({ kind: 'keyword', name: 'Battle', line: 'Battle', tokens: null, far: 0 }); } });
  // Overload (702.96a-b): "You may choose to pay [cost] rather than pay this spell's mana cost" and "If you chose to pay this spell's overload cost, change its text by replacing all instances of the word 'target' with the word 'each.'"
  MORE.finish.push(({ lines, abilities, unread, gaps }) => {
    const k = abilities.find(a => a.kind === 'keyword' && a.name === 'overload'); if (!k) return;
    let sp = null, bad = false; for (const l of lines) { if (/^overload/i.test(l)) continue; const r = lineAbility(E.tokenize(l.replace(/\btarget\b/gi, 'each')), true, null); if (!r.spell || r.spell.targets.length) { bad = true; break; } sp = sp ? E.mergeSpell(sp, r.spell) : r.spell; }
    if (bad || !sp) { if (!unread.length) { unread.push('Overload: its text with "each" for "target"'); gaps.push({ kind: 'keyword', name: 'Overload', line: 'Overload', tokens: null, far: 0 }); } return; } k.ability = sp;
  });
})(ENGINE);
