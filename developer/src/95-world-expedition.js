// ---- v0.99.138 The Open World as an expedition (the owner's design, 9 December 2026). Only out here: the Wilds trail stays fresh training.
//  - Your life carries over from fight to fight, and so does your mana level: a fight that ends at 5 mana means the next starts at 5 (full), still
//    growing by 1 a turn.
//  - Each card can be cast as many times as you have it in your deck, then it is used up. A creature that survives a fight comes back; one that
//    dies, and every spell cast, stays used.
//  - Campfires (the camp at the Crossroads) are permanent: resting there brings your life to full, every card back, mana back to 1, and fills the
//    revival springs again ("the world returns to its natural state"). Dungeon progress stays: guards, chests, bosses and emblems.
//  - Revival springs, one in each land, bring every used card back but leave your life and mana as they are. Each works once until you rest.
//  - Potions (+10 life) and Elixirs (one card's uses back) are sold at the Card Shop (Supplies) and dropped by enemies; a card can drop too.
//  - Wins give experience. Each level adds 2 to your maximum life and 4 to your deck capacity: a card costs 1, 2 or 3 capacity by how strong it is
//    (its price), a Power Nine card 6. A Wilds deck holds at most 28 cards (WILDS_DECK_MAX, src/94-wilds.js).
//  - Losing a fight: you wake at the camp in the morning, rested. Nothing else is lost.
//  - At the camp you choose to rest till morning or till night (src/95-open-world-night.js).
const OW_LEVELS = [0, 60, 150, 280, 450, 660, 910, 1200, 1530, 1900, 2320, 2790, 3310, 3880, 4500];   // the experience for levels 1 to 15 (v0.99.140: past 10)
const OW_POTION_LIFE = 10, OW_POTION_PRICE = 20, OW_ELIXIR_PRICE = 40;
function owLevel(xp) { let L = 1; for (let i = 1; i < OW_LEVELS.length; i++) if ((xp || 0) >= OW_LEVELS[i]) L = i + 1; return L; }
const owMaxLife = L => 20 + 2 * (L - 1), owCapacity = L => 32 + 4 * (L - 1);
// v0.99.140 for good, from the bosses of the lands that open later: the Heart of the Mountain (life) and the core of the Foundry (capacity)
const owBonus = (st, k) => WILDS_REGIONS.reduce((a, r) => a + (r.prize && r.prize[k] && (st.bosses || []).includes(r.id) ? r.prize[k] : 0), 0);
const owLifeBonus = st => owBonus(st, 'life') + owGearSum(st, 'life');   // v0.99.156 armour (src/95-open-world-quests.js)
const wildsWorth = n => wildsPrice(n) || WILDS_FOUND[n] || 0;   // a card that is found, not sold, still has a worth
function owCardCost(n) { if (WILDS_POWER9.has(n)) return 6; const p = wildsWorth(n); if (p >= 200 && WILDS_FOUND[n]) return 4; return p >= 100 ? 3 : p >= 50 ? 2 : 1; }
function owDeckCost(ws) { ws = ws || wildsState(); return Object.entries(ws.deck).reduce((a, [n, k]) => a + k * owCardCost(n), 0); }
// the expedition's numbers, with what is missing from an older save filled in
function owExp(st) {
  const L = owLevel(st.xp), max = owMaxLife(L) + owLifeBonus(st), ws = wildsState(), deckN = wildsDeckCards(ws).length;
  const used = Object.entries(st.used || {}).reduce((a, [n, k]) => a + Math.min(k, ws.deck[n] || 0), 0);
  return { L, max, life: st.life == null ? max : Math.max(1, Math.min(max, st.life)), mana: Math.max(1, Math.min(10, st.mana || 1)), deckN, avail: deckN - used, cap: owCapacity(L) + owBonus(st, 'cap'), cost: owDeckCost(ws), next: OW_LEVELS[L] || null };
}
// the cards left for a fight: your deck less the ones used since you last rested
function owAvailable(st) { const ws = wildsState(), out = []; for (const n of Object.keys(ws.deck)) { const k = Math.max(0, ws.deck[n] - ((st.used || {})[n] || 0)); for (let i = 0; i < k; i++) out.push(n); } return wildsShuffle(out); }
function owRest(night) { const st = owWake(owState(), night === true); st.life = owMaxLife(owLevel(st.xp)) + owLifeBonus(st); st.mana = 1; st.used = {}; st.revived = []; owSave(st); return st; }
// why your Wilds deck can't go into a fight out here ('' = it can)
function owDeckWhy() {
  const ws = wildsState(), n = wildsDeckCards(ws).length, st = owState(), e = owExp(st);
  if (n < WILDS_MIN_DECK) return `your Wilds deck needs at least ${WILDS_MIN_DECK} cards (it has ${n})`;
  if (n > WILDS_DECK_MAX) return `your Wilds deck holds at most ${WILDS_DECK_MAX} cards (it has ${n})`;
  if (e.cost > e.cap) return `your deck costs ${e.cost} capacity and at level ${e.L} you have ${e.cap}: take some cards out (stronger cards cost more)`;
  return '';
}
// ---- the camp, the springs, the items
function owCampDlg() {
  const st = owState(), e = owExp(st), ws = wildsState();
  const usedList = Object.entries(st.used || {}).filter(([n, k]) => k > 0 && ws.deck[n]).map(([n, k]) => `${n} ×${Math.min(k, ws.deck[n])}`);
  const rest = night => () => { owStop(); owRest(night); owView(); owSay(`You rest by the fire till ${night ? 'night' : 'morning'}. Life full, every card back, mana 1, and the springs flow again.`); };
  wildsDialog('The camp', [`A campfire${wwRegionAt(st.x, st.y).id === 'X' ? ' at the Crossroads' : `, in ${owLow(wwRegionAt(st.x, st.y).name)}`}. Resting here brings your life to full, every card back to your deck, your mana back to 1, and fills the revival springs again. Dungeon progress stays.`, 'You choose when to wake. By night stronger creatures are out, and they carry more.', `Now: ${owTimeText(st)}, life ${e.life}/${e.max}, cards ${e.avail}/${e.deckN}, mana ${e.mana}.${usedList.length ? ' Used: ' + usedList.join(', ') + '.' : ''}`],
    [{ text: 'Rest by the fire till morning', primary: true, fn: rest(false) }, { text: 'Rest by the fire till night', fn: rest(true) },
     { text: 'Change your deck', fn: () => wildsDeckDlg('') }, { text: 'Travel', title: 'Go to a waystone you have touched', fn: () => owMapDlg(true) }]);
}
function owSpringDlg(id) {
  const st = owState(), land = wwLand(id) || { name: 'this land' }, e = owExp(st);
  if ((st.revived || []).includes(id)) { wildsDialog('A revival spring', ['The spring is still. It flows again after you rest at a campfire.'], [{ text: 'Leave it', primary: true }]); return; }
  wildsDialog('A revival spring', [`The spring of ${land.name.replace(/^The /, 'the ')}: every card you have used comes back to your deck. Your life (${e.life}/${e.max}) and mana (${e.mana}) stay as they are.`, 'It works once until you rest at a campfire.'],
    [{ text: e.avail < e.deckN ? `Drink (${e.deckN - e.avail} card${e.deckN - e.avail === 1 ? '' : 's'} back)` : 'Drink (no card is used yet)', primary: true, disabled: e.avail >= e.deckN, fn: () => { const s = owState(); s.used = {}; (s.revived = s.revived || []).push(id); owSave(s); owHud(); owSay('The spring glows: every card is back in your deck.'); } }]);
}
function owItems() {
  const st = owState(), e = owExp(st), ws = wildsState(), used = Object.entries(st.used || {}).filter(([n, k]) => k > 0 && ws.deck[n]);
  const lines = [`Potions: ${st.bag.potion} (+${OW_POTION_LIFE} life; life ${e.life}/${e.max}). Elixirs: ${st.bag.elixir} (one card's uses back, here or in a fight). Repels: ${st.bag.repel}${st.repel ? ` (one working: ${st.repel} steps left)` : ''}.`,
    `Lotus Petals: ${st.bag.petal} (+1 mana for a turn, in a fight). Bait: ${townState().bait} (for the fishing spots).${st.lantern ? ' A Lantern lights your way at night.' : ''}`,   // v0.99.155
    `Curios: ${st.curios.length} of ${OW_CURIOS.length}.${st.mounts.length ? ` Mounts: ${st.mounts.map(m => OW_MOUNTS[m].short).join(', ')}${owRiding(st) ? ` (riding the ${OW_MOUNTS[st.riding].short})` : ''}.` : ''}`,
    'Buy more at the Card Shop in town (Supplies) and the shops of the towns out here. Enemies drop them too.'];
  const btns = [{ text: `Drink a Potion`, primary: true, disabled: !st.bag.potion || e.life >= e.max, fn: () => { const s = owState(), x = owExp(s); if (!s.bag.potion) return; s.bag.potion--; s.life = Math.min(x.max, x.life + OW_POTION_LIFE); owSave(s); owHud(); owSay(`A Potion: life ${s.life}/${x.max}.`); } },
    { text: 'Use an Elixir…', disabled: !st.bag.elixir || !used.length, close: false, fn: owElixirDlg },
    { text: st.repel ? 'Use another Repel' : 'Use a Repel', disabled: !st.bag.repel, fn: () => { const s = owState(); if (!s.bag.repel) return; s.bag.repel--; s.repel += OW_REPEL_STEPS; owSave(s); owHud(); owSay(`A Repel: no wild fights for ${s.repel} steps.`); } },
    { text: 'Curios…', close: false, fn: owCurios }, { text: `Gear… (${st.gear.length})`, close: false, fn: owGearDlg }];
  if (st.mounts.length) btns.push(owRiding(st) ? { text: 'Get down (R)', fn: () => owRide() } : { text: 'Ride (R)', disabled: !!(st.dg || st.room), title: st.dg || st.room ? 'Only outdoors' : '', fn: () => owRide() });
  wildsDialog('Items', lines, btns);
}
function owElixirDlg() {
  const st = owState(), ws = wildsState(), used = Object.entries(st.used || {}).filter(([n, k]) => k > 0 && ws.deck[n]);
  wildsDialog('Use an Elixir', ['Choose a card: all of its uses come back to your deck.'], used.map(([n, k]) => ({ text: `${n} (${Math.min(k, ws.deck[n])} used)`, fn: () => { const s = owState(); if (!s.bag.elixir) return; s.bag.elixir--; delete s.used[n]; owSave(s); owHud(); owSay(`An Elixir: ${n} is back in your deck.`); } })));
}
// a Potion in a fight (Open World fights only): no mana, no turn
function owBattlePotion() {
  const D = wildsDuel, st = owState(); if (!D || !D.stop || !D.stop.world || !st.bag.potion || D.phase === 'won' || D.phase === 'lost') return;
  const max = D.maxLife || 20; if (D.life >= max) { D.why = `Your life is full (${D.life}).`; wildsRender(); return; }
  st.bag.potion--; owSave(st); const was = D.life; D.life = Math.min(max, D.life + OW_POTION_LIFE); D.hits.push({ id: 'you', t: '+' + (D.life - was), heal: true }); wildsLog(D, `You drink a Potion: +${D.life - was} life.`); wildsRender();
}
// v0.99.165 an Elixir in a fight (Open World fights only; the owner: "in fights too"): no mana, no turn. Choose a card used on this expedition, before
// this fight or in it (its graveyard); every used copy of it is shuffled back into your library and it no longer counts as used, as an Elixir
// does out on the map
function owElixirPicks(D) {
  const st = owState(), ws = wildsState(), m = new Map();
  for (const [n, k] of Object.entries(st.used || {})) if (k > 0 && ws.deck[n]) m.set(n, Math.min(k, ws.deck[n]));
  for (const n of D.gy || []) if (ws.deck[n]) m.set(n, (m.get(n) || 0) + 1);
  return [...m.entries()];
}
function owBattleElixir(n) {
  const D = wildsDuel, st = owState(), ws = wildsState(); if (!D || !D.stop || !D.stop.world || !st.bag.elixir || D.phase === 'won' || D.phase === 'lost' || !ws.deck[n]) return;
  const before = Math.min((st.used || {})[n] || 0, ws.deck[n]); let k = 0; for (let i = D.gy.length - 1; i >= 0; i--) if (D.gy[i] === n) { D.gy.splice(i, 1); k++; }
  if (!before && !k) return;
  st.bag.elixir--; if (st.used) delete st.used[n]; owSave(st);
  for (let i = 0; i < before + k; i++) D.lib.push(n); wildsShuffle(D.lib); D.elixirPick = false;
  D.hits.push({ id: 'you', t: 'Elixir', heal: true }); wildsLog(D, `You drink an Elixir: ${before + k === 1 ? 'a' : before + k} ${n} ${before + k === 1 ? 'is' : 'are'} back in your library.`); wildsRender();
}
// ---- after a fight: experience, drops, what was used
const OW_XP = { wild: t => 5 * t, guard: t => 12 * t, boss: t => 50 * t, shrine: () => 300, legend: t => 35 * t, hunt: t => 25 * t, rival: t => 15 * t + 10, beast: t => 40 * t };   // v0.99.159 duelists and great beasts
// how often a win drops each thing (night: on the wild ground after dark). The Bestiary shows these same numbers
const OW_DROPS = { wild: { potion: 0.25, elixir: 0.08, card: 0.05 }, night: { potion: 0.4, elixir: 0.15, card: 0.12 }, guard: { potion: 0.5, elixir: 0.2 }, hunt: { potion: 0.5, elixir: 0.25 },
  boss: { potion: 1, elixir: 1 }, legend: { potion: 1, elixir: 1 }, shrine: { potion: 1, elixir: 1, n: 2 } };
function owDrops(S, st) {
  const R = Math.random, got = [];
  const add = (k, n) => { st.bag[k] = (st.bag[k] || 0) + n; got.push(n > 1 ? `${n} ${k === 'potion' ? 'Potions' : 'Elixirs'}` : k === 'potion' ? 'a Potion' : 'an Elixir'); }, card = n => got.push(`${/^[AEIOU]/.test(n) ? 'an' : 'a'} ${n} card (add it from Deck)`);
  const P = OW_DROPS[S.world === 'wild' && S.night ? 'night' : S.world] || OW_DROPS.wild;
  if (R() < P.potion) add('potion', P.n || 1); if (R() < P.elixir) add('elixir', P.n || 1);
  if (P.card && R() < P.card) { const land = wwLand(S.land), ws = wildsState(), dark = S.night && land ? owNightOnly(land).filter(n => S.foes.includes(n) && (ws.own[n] || 0) < wildsCap(n)) : [];
    if (dark.length) { const n = dark[Math.floor(R() * dark.length)]; ws.own[n] = (ws.own[n] || 0) + 1; wildsSave(ws); card(n); }   // a creature of the night: its own card
    else { const col = land && WW_COLOUR[land.id], pool = WILDS_SHOP.filter(([n, pr]) => pr <= 30 + 15 * (S.tier || 1) && !WILDS_POWER9.has(n) && (ws.own[n] || 0) < wildsCap(n) && (WILDS_CARDS[n] || {}).col && WILDS_CARDS[n].col.length === 1 && WILDS_CARDS[n].col[0] === col);
      if (pool.length) { const n = pool[Math.floor(R() * pool.length)][0]; ws.own[n] = (ws.own[n] || 0) + 1; wildsSave(ws); card(n); } } }
  return got;
}
// what this fight used: the cards in its graveyard (spells cast, creatures that died) and the Power Nine floating round you. A creature still
// standing, a card still in hand or library, comes back. (Timetwister shuffles the graveyard back into the library: those come back too.)
function owSpend(D, st) {
  const ws = wildsState(); st.used = st.used || {};
  for (const n of (D.gy || []).concat(D.relics || [])) if (ws.deck[n]) st.used[n] = Math.min(ws.deck[n], (st.used[n] || 0) + 1);
}
// a save from before the expedition: experience for what was already done (5 a win, a boss 50 a danger star, the shrine 300)
function owXpSeed(v) { const bosses = Array.isArray(v.bosses) ? v.bosses : []; return 5 * Math.max(0, Math.floor(+v.wins || 0)) + bosses.reduce((a, id) => a + (id === 'S' ? 300 : 50 * ((wwLand(id) || {}).tier || 0)), 0); }
// out on the map the deck can be looked at; it is changed at the camp (or in town), so a used card can't be swapped for a fresh one
const OW_DECK_LOCK = 'You have used cards on this expedition, so for now you can only look. Rest at a camp, or go back to town, to change your deck.';
// the expedition, told once (a new save, or one from before it), with two Potions and an Elixir to start
function owExpIntro() {
  const st = owState(); if (st.exp) return; st.exp = true; st.bag.potion += 2; st.bag.elixir += 1; owSave(st); owHud();
  const e = owExp(st);
  wildsDialog('An expedition', ['Out here your life and your mana carry on from fight to fight: a fight that ends at 5 mana means the next starts with 5.', 'Each card can be cast as many times as you have it in your deck, then it is used up. Creatures still standing when a fight ends come back.',
    'Rest at the camp by the campfire: life full, every card back, mana back to 1. A revival spring in each land brings every used card back once, until you rest.', `Wins give experience: each level adds life and deck capacity (stronger cards take more). You are level ${e.L}: life ${e.max}, capacity ${e.cap}.`, 'To start: 2 Potions (+10 life) and an Elixir (one card back). More at the Card Shop in town (Supplies), and enemies drop them.'],
    [{ text: 'Got it', primary: true }]);
}
// buying a Potion or an Elixir at the Card Shop (Supplies, src/93-town.js)
function owBuyItem(k) {
  const price = k === 'potion' ? OW_POTION_PRICE : k === 'petal' ? OW_PETAL_PRICE : OW_ELIXIR_PRICE, t = townState(); if (t.coins < price) return false;   // v0.99.155 and Lotus Petals
  t.coins -= price; t.log.unshift({ at: Date.now(), text: `Bought ${k === 'potion' ? 'a Potion' : k === 'petal' ? 'a Lotus Petal' : 'an Elixir'} (-${price} coins)` }); townSave(t);
  const s = owState(); s.bag[k] = (s.bag[k] || 0) + 1; owSave(s); return true;
}
