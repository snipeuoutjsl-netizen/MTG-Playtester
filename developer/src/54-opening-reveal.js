// ---------------------------------------------------------------- v0.96.26 opening-hand reveal (Chancellor-style cards), read from the rules text
// "You may reveal this card from your opening hand. If you do, <a delayed triggered ability>." The pre-game screen offers a Reveal button for each such
// card (taken before the first turn, CR 103.6), and revealing it creates the delayed triggered ability (603.7), which triggers once, at its time.
// v0.99.123 every timing real cards print (before, only "at the beginning of your first upkeep" was read, so Chancellor of the Dross did nothing):
//   at the beginning of the first upkeep, X     the first upkeep of the game: your opponent's when you are on the draw, before your first turn
//                                               (Chancellor of the Dross, the Forge, the Spires; Providence)
//   at the beginning of your first upkeep, X    your own first upkeep (Devourer of Destiny); also written "X at the beginning of your first upkeep"
//                                               (Sphinx of Foresight)
//   at the beginning of your first main phase of the game, X    (Chancellor of the Tangle)
//   when each opponent casts their first spell of the game, X  (Chancellor of the Annex): a goldfish opponent casts no spells, so it never triggers
const OPEN_REVEAL_RE = /^You may reveal ~ from your opening hand\. If you do, (.+)$/i;
const OPEN_WHEN = {
  'first-upkeep': 'at the beginning of the first upkeep',
  'your-upkeep': 'at the beginning of your first upkeep',
  main1: 'at the beginning of your first main phase of the game',
  'opp-first-spell': 'when each opponent casts their first spell of the game',
  '': 'at a time the app does not read',
};
function openingReveal(c) {
  if (!c || c.token) return null;
  for (const ln of selfTxt(c).split('\n')) {
    const m = ln.trim().match(OPEN_REVEAL_RE); if (!m) continue;
    const body = m[1].trim(); let when = '', text = body, k;
    if ((k = /^at the beginning of (your|the) first upkeep(?: of the game)?, (.+)$/i.exec(body))) { when = k[1].toLowerCase() === 'your' ? 'your-upkeep' : 'first-upkeep'; text = k[2]; }
    else if ((k = /^(.+?),? at the beginning of (your|the) first upkeep(?: of the game)?\.?$/i.exec(body))) { when = k[2].toLowerCase() === 'your' ? 'your-upkeep' : 'first-upkeep'; text = k[1] + '.'; }
    else if ((k = /^at the beginning of your first (?:precombat )?main phase(?: of the game)?, (.+)$/i.exec(body))) { when = 'main1'; text = k[1]; }
    else if ((k = /^when each opponent casts their first spell of the game, (.+)$/i.exec(body))) { when = 'opp-first-spell'; text = k[1]; }
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return { text, when, timing: OPEN_WHEN[when] || OPEN_WHEN[''], upkeep: when === 'your-upkeep' || when === 'first-upkeep' };
  }
  return null;
}
function pregameReveal(id) {
  if (!state || state.phase !== 'pregame') return; const f = findCard(id); if (!f || f.zone !== 'hand') return;
  const r = openingReveal(f.card); if (!r || f.card.revealedOpening) return;
  snap(); f.card.revealedOpening = true;
  const note = r.when === 'opp-first-spell' ? ' A goldfish opponent casts no spells, so here it never triggers; at a real table it does.' : r.when === 'first-upkeep' && !state.onPlay ? ' You are on the draw, so that is your opponent\'s first upkeep, before your first turn.' : r.when === '' ? ' The app does not read when this happens: do it by hand.' : '';
  log(`Pre-game: revealed ${f.card.name} from your opening hand; ${r.timing}: ${r.text}${note}`); render();
}
// The revealed cards whose delayed trigger happens now. kind: 'first-upkeep' (the game's first upkeep, whoever's it is), 'your-upkeep', 'main1'.
// Each triggers once (603.7c): the mark is removed as it triggers. A card that has left your hand still triggers: it was revealed.
function openingRevealDue(kind) { return !!state && [...state.hand, ...state.battlefield, ...state.graveyard, ...state.exile, ...state.library].some(c => c.revealedOpening && (openingReveal(c) || {}).when === kind); }
function openingRevealTriggers(kind, oppUpkeep) {
  if (!state) return;
  for (const c of [...state.hand, ...state.battlefield, ...state.graveyard, ...state.exile, ...state.library]) {
    if (!c.revealedOpening) continue; const r = openingReveal(c); if (!r || r.when !== kind) continue;
    delete c.revealedOpening;
    state.pendingTriggers.push({ kind: 'ability', cardId: c.id, cardName: c.name, special: 'openingReveal', text: `Opening-hand reveal — ${r.timing.charAt(0).toUpperCase() + r.timing.slice(1)}, ${r.text.charAt(0).toLowerCase() + r.text.slice(1)}`, effect: r.text,
      why: `You revealed ${c.name} from your opening hand${oppUpkeep ? '; you are on the draw, so the first upkeep of the game is your opponent\'s, before your first turn' : ''}.` });
  }
}
// The first upkeep of the game: yours on the play; on the draw it is your opponent's, before your first turn begins. The app plays that upkeep
// (turn 0) only when something triggers in it, then starts your turn 1 (autoResumeTurn, src/12).
function startFirstTurn() {
  if (state && !state.onPlay && openingRevealDue('first-upkeep')) {
    state.turn = 0; state.oppUpkeepNow = 1; state.preTurn = true;
    log("Your opponent's first upkeep (you are on the draw): your revealed cards trigger");
    openingRevealTriggers('first-upkeep', true); render(); flushTriggers(); return;
  }
  startTurn();
}
// "Look at the top four cards of your library. You may put one of those cards back on top of your library. Exile the rest."
function openingRevealEffect(obj, done) {
  const m = String(obj.effect || obj.text).match(/look at the top (\w+) cards? of your library\. You may put one of those cards back on top of your library\. Exile the rest/i); if (!m) return false;
  const n = wordN(m[1]), top = state.library.slice(0, n); if (!top.length) { log(`${obj.cardName || obj.sourceName}: your library is empty`); if (done) done(); return true; }
  openPickCards({ title: `${obj.cardName || obj.sourceName}: put one back on top`, cards: top, max: 1, min: 0, note: `Look at the top ${top.length}. You may put one back on top of your library; the rest are exiled.`, done: picked => {
    snap(); const keep = picked && picked[0] ? picked[0].id : null;
    for (const c of top) { if (c.id === keep) continue; const i = state.library.findIndex(x => x.id === c.id); if (i >= 0) { const [x] = state.library.splice(i, 1); state.exile.push(x); } }
    log(`${obj.cardName || obj.sourceName}: ${keep ? 'one card stays on top, ' : ''}${top.length - (keep ? 1 : 0)} exiled`); render(); if (done) done(); } });
  return true;
}
