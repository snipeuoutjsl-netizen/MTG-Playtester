// ---- v0.99.174 A full game against the computer, on the new rules engine (developer/engine, built in as ENGINE_CODE).
// The goldfish table is untouched: this is its own screen (#fg) with its own saved game. The engine runs in a background worker, so the screen stays
// smooth while the computer thinks. The worker holds the game; the screen is only sent what your seat may know (E.screen) and sends back answers.
// Every value on a card here is the engine's value now, never the printed one. A deck with a card the engine can't read in full isn't played.
const FG_KEY = 'mtgpt.fullGame', FG_PREF = 'mtgpt.fullGamePref';
// Ready-made decks: names only, every card checked to be read in full (tests/full-game.js).
const FG_DECKS = {
  'Goblins': { cols: ['R'], text: "4 Raging Goblin|4 Fanatical Firebrand|4 Mogg Fanatic|4 Foundry Street Denizen|4 Goblin Instigator|4 Goblin Cratermaker|3 Goblin Gang Leader|2 Krenko, Mob Boss|2 Siege-Gang Commander|4 Lightning Bolt|4 Burst Lightning|21 Mountain" },
  'Knights and Angels': { cols: ['W'], text: "4 Savannah Lions|4 Elite Vanguard|4 White Knight|4 Knight of Meadowgrain|4 Precinct Captain|3 Attended Knight|3 Banisher Priest|3 Serra Angel|3 Honor of the Pure|4 Swords to Plowshares|2 History of Benalia|22 Plains" },
  'Wild Growth': { cols: ['G'], text: "4 Llanowar Elves|4 Elvish Mystic|4 Kalonian Tusker|4 Garruk's Companion|4 Leatherback Baloth|4 Elvish Visionary|3 Lys Alana Huntmaster|3 Great Sable Stag|3 Colossal Dreadmaw|4 Rancor|2 Overrun|21 Forest" },
  'Tides and Tempests': { cols: ['U'], text: "4 Delver of Secrets|4 Spellstutter Sprite|4 Man-o'-War|3 Serendib Efreet|4 Tempest Djinn|3 Mulldrifter|2 Mahamoti Djinn|4 Counterspell|3 Essence Scatter|3 Vapor Snag|4 Opt|22 Island" },
  'Shadows': { cols: ['B'], text: "4 Diregraf Ghoul|4 Typhoid Rats|4 Black Knight|4 Vampire Nighthawk|3 Nantuko Shade|3 Dread Shade|3 Grave Titan|4 Thoughtseize|4 Doom Blade|3 Go for the Throat|2 Read the Bones|22 Swamp" },
  'Krenko’s Mob': { cols: ['R'], cmd: 'Krenko, Mob Boss', text: "1 Raging Goblin|1 Fanatical Firebrand|1 Mogg Fanatic|1 Foundry Street Denizen|1 Goblin Instigator|1 Goblin Cratermaker|1 Goblin Gang Leader|1 Siege-Gang Commander|1 Beetleback Chief|1 Goblin Trailblazer|1 Goblin Balloon Brigade|1 Goblin Berserker|1 Goblin Bully|1 Goblin Cavaliers|1 Goblin Chariot|1 Goblin Commando|1 Goblin Digging Team|1 Goblin Dynamo|1 Goblin General|1 Goblin Hero|1 Goblin Lookout|1 Goblin Masons|1 Goblin Mountaineer|1 Goblin Piker|1 Goblin Replica|1 Goblin Roughrider|1 Goblin Settler|1 Goblin Sky Raider|1 Goblin Sledder|1 Goblin Soothsayer|1 Goblin Striker|1 Bloodmark Mentor|1 Boggart Brute|1 Guttersnipe|1 Kiki-Jiki, Mirror Breaker|1 Goblin Bombardment|1 Goblin Surprise|1 Goblin Rally|1 Goblin Offensive|1 Hordeling Outburst|1 Krenko's Command|1 Dragon Fodder|1 Impact Tremors|1 Lightning Bolt|1 Burst Lightning|1 Lightning Strike|1 Fiery Cannonade|1 Flame Slash|1 Faithless Looting|1 Sol Ring|1 Arcane Signet|1 Mind Stone|1 Commander's Sphere|1 Thran Dynamo|1 Hedron Archive|1 Lightning Greaves|1 Swiftfoot Boots|1 Bonesplitter|1 Loxodon Warhammer|1 Goblin Burrows|1 Forgotten Cave|1 Command Tower|37 Mountain" },
  'Talrand’s Tempest': { cols: ['U'], cmd: 'Talrand, Sky Summoner', text: "1 Opt|1 Consider|1 Preordain|1 Brainstorm|1 Serum Visions|1 Gitaxian Probe|1 Think Twice|1 Counterspell|1 Mana Leak|1 Essence Scatter|1 Negate|1 Cancel|1 Exclude|1 Dissolve|1 Dissipate|1 Spell Pierce|1 Swan Song|1 An Offer You Can't Refuse|1 Dispel|1 Syncopate|1 Condescend|1 Fierce Guardianship|1 Mana Drain|1 Force of Negation|1 Unsummon|1 Vapor Snag|1 Into the Roil|1 Blink of an Eye|1 Boomerang|1 Repulse|1 Divination|1 Concentrate|1 Tidings|1 Treasure Cruise|1 Foresee|1 Thirst for Knowledge|1 Glimmer of Genius|1 Careful Study|1 Thought Scour|1 Snapcaster Mage|1 Murmuring Mystic|1 Murktide Regent|1 Wind Drake|1 Azure Drake|1 Mahamoti Djinn|1 Mulldrifter|1 Man-o'-War|1 Aether Adept|1 Serendib Efreet|1 Tempest Djinn|1 Spellseeker|1 Talrand's Invocation|1 Sol Ring|1 Arcane Signet|1 Mind Stone|1 Commander's Sphere|1 Thran Dynamo|1 Hedron Archive|1 Worn Powerstone|1 Lightning Greaves|1 Swiftfoot Boots|1 Command Tower|37 Island" }
};
let FG = null;

// ---- the app's card data as the engine reads it
function fgRaw(c) {
  const num = pt => { const l = /^Loyalty (.+)$/.exec(pt || ''), m = /^([^/]+)\/(.+)$/.exec(pt || ''); return l ? { loyalty: l[1] } : m ? { power: m[1], toughness: m[2] } : {}; };
  // the app's card data names the layout of two-faced cards only; the others are known by what is printed: a Class or Case type line, level symbols, prototype, mutate
  const tx = c.tx || '', printed = /— .*\bClass\b/.test(c.t || '') ? 'class' : /— .*\bCase\b/.test(c.t || '') ? 'case' : /^LEVEL \d/m.test(tx) ? 'leveler' : /^Prototype \{/m.test(tx) ? 'prototype' : /^Mutate \{/m.test(tx) ? 'mutate' : 'normal';
  const lo = meldPairOf(c.name) || isMeldResult(c.name) ? 'meld' : c.lo || printed;   // meld isn't built in the engine yet, so those cards are refused
  if (!c.fc) return Object.assign({ name: c.name, layout: lo, mana_cost: c.mc || '', type_line: c.t || '', oracle_text: c.tx || '', colors: c.col || [], cmc: c.cmc }, num(c.pt));
  return { name: c.name, layout: lo, cmc: c.cmc, card_faces: c.fc.map((f, i) => Object.assign({ name: f.name, mana_cost: f.mc || '', type_line: f.t || '', oracle_text: f.tx || '', colors: c.kind === 'prepare' && i ? faceCostCols(f.mc) : f.col || [] }, num(f.pt))) };
}
// A deck as the engine takes it: { name, deck: [names], commanders: [names], missing: [names the app has no data for] }
function fgDeck(kind, name) {
  let list;
  if (kind === 'ready') { const d = FG_DECKS[name]; if (!d) return null; list = d.text.split('|').map(l => { const m = /^(\d+) (.+)$/.exec(l); return { qty: +m[1], name: m[2] }; }); if (d.cmd) list.unshift({ qty: 1, name: d.cmd, cmd: true }); }
  else { const d = loadDecks()[name]; if (!d) return null; list = parseDeck(d.text).main; }
  const deck = [], commanders = [], missing = [];
  for (const l of list) { const c = resolve(l.name); if (!c || !c.t) { missing.push(l.name); continue; } for (let i = 0; i < l.qty; i++) (l.cmd ? commanders : deck).push(c.name); }
  return { name, deck, commanders, missing: [...new Set(missing)] };
}
async function fgFetchMissing(names, say) {
  if (!names.length) return; if (navigator.onLine === false) throw new Error('You are offline, and the app has no card data for ' + names.slice(0, 3).join(', ') + (names.length > 3 ? ' and more' : '') + '.');
  let i = 0; for (const n of names) { say(`Getting card data ${++i} of ${names.length}…`); const c = await fetchScryfallCard(n); if (!c) throw new Error('No card is called “' + n + '”. Check the spelling in the deck list.'); setMeta(c, n); await sleep(100); } saveMeta();
}

// ---- the runner: the engine's side of the screen. It runs in the worker, or on the page if a worker can't start. post(message) answers the screen.
function fgRunner(E, post) {
  let solo = null, defs = {}, timer = null, waiting = false, turn = 0;
  const load = cards => { for (const c of cards) if (!defs[c.name]) defs[c.name] = E.cardDef(c); };
  const finger = () => { const g = solo.table.game(); return JSON.stringify([g.turn.n, g.turn.step, g.zones.battlefield.length, g.players.map(p => [p.life, p.zones.library.length, p.zones.hand.map(id => g.obj[id].card)])]); };
  const fail = e => post({ t: 'error', why: String((e && e.message) || e) });
  const go = () => {
    clearTimeout(timer); if (!solo || waiting) return; const t0 = Date.now();
    try {
      for (;;) {
        const r = solo.step(), n = solo.table.game().turn.n; if (n !== turn) { turn = n; if (solo.how.until) solo.how = Object.assign({}, solo.how, { until: null }); }
        if (r === 'more') {
          if (solo.news()) { const s = solo.screen(); if (s.log.length) { waiting = true; post({ t: 'screen', s }); return; } }
          if (Date.now() - t0 > 40) { timer = setTimeout(go, 0); return; }   // let the screen's messages in
          continue;
        }
        const s = solo.screen(), why = solo.why; solo.why = null; post({ t: 'screen', s, why, asks: r === 'ask', save: r === 'ask' && s.ask.type === 'priority' ? { game: solo.save(), finger: finger() } : null }); return;
      }
    } catch (e) { fail(e); }
  };
  return m => {
    try {
      if (m.t === 'check') { load(m.cards); post({ t: 'checked', id: m.id, bad: m.cards.filter(c => !defs[c.name].playable).map(c => ({ name: c.name, why: defs[c.name].unread[0] || '', gaps: E.gapsOf(defs[c.name]) })), edh: m.commanders ? E.commanderProblems({ commanders: m.commanders, deck: m.deck }, defs) : [] }); }
      else if (m.t === 'start') { load(m.cards); solo = E.solo(m.setup, defs, m.saved ? m.saved.game : undefined); solo.how = m.how || {}; turn = solo.table.game().turn.n; waiting = false; if (m.saved && finger() !== m.saved.finger) { solo = null; throw new Error('this game was saved by an earlier version of the rules engine and can’t go on'); } go(); }
      else if (!solo) return;
      else if (m.t === 'next') { waiting = false; go(); }
      else if (m.t === 'how') solo.how = m.how;
      else if (m.t === 'answer') { if (m.how) solo.how = m.how; const r = solo.answer(m.reply); if (!r.ok) { const s = solo.screen(); post({ t: 'screen', s, asks: true, why: r.why }); } else go(); }
      else if (m.t === 'concede') { solo.concede(); waiting = false; go(); }
    } catch (e) { if (m.t === 'check') post({ t: 'checked', id: m.id, error: String((e && e.message) || e) }); else fail(e); }
  };
}
let fgLink = null;   // { send(message), on: handler } — one engine for the setup window and the game
function fgEngine() {
  if (fgLink) return fgLink;
  const link = { on: null, send: null }, got = m => { if (link.on) link.on(m); };
  const here = () => { const E = ENGINE_CODE(), run = fgRunner(E, m => setTimeout(() => got(m), 0)); link.send = m => setTimeout(() => run(m), 0); };
  try {
    const url = URL.createObjectURL(new Blob([`'use strict';\nconst run = (${fgRunner})((${ENGINE_CODE})(), m => postMessage(m));\nonmessage = e => run(e.data);`], { type: 'text/javascript' })), w = new Worker(url);
    let alive = false; const early = [];
    w.onmessage = e => { alive = true; got(e.data); }; link.send = m => { if (!alive) early.push(m); w.postMessage(m); };
    w.onerror = e => { if (alive) return got({ t: 'error', why: e.message || 'the engine stopped' }); w.terminate(); here(); early.splice(0).forEach(m => link.send(m)); };
    link.stop = () => w.terminate();
  } catch (e) { here(); }
  return (fgLink = link);
}
function fgEngineStop() { if (fgLink && fgLink.stop) fgLink.stop(); fgLink = null; }
let fgCheckId = 0; const fgChecks = new Map();
function fgCheck(d) {
  const e = fgEngine(), id = ++fgCheckId, names = [...new Set(d.commanders.concat(d.deck))]; e.on = fgHeard;
  return new Promise((res, rej) => { fgChecks.set(id, r => (r.error ? rej(new Error(r.error)) : res(r))); e.send({ t: 'check', id, cards: names.map(n => fgRaw(resolve(n))), deck: d.deck, commanders: d.commanders.length ? d.commanders : null }); });
}
function fgHeard(m) {
  if (m.t === 'checked') { const f = fgChecks.get(m.id); fgChecks.delete(m.id); if (f) f(m); return; }
  if (m.t === 'error') { console.error('full game:', m.why); if (FG) fgBroke(m.why); return; }
  if (m.t === 'screen' && FG) fgArrive(m);
}

// ---- setting up a game
function openFullGame(deckName) {
  const saved = lsGet(FG_KEY, null), pref = lsGet(FG_PREF, {}) || {};
  const m = modal('Play a full game', { width: 620 }); m.el.classList.add('fg-setup');
  const mine = h('select', { 'aria-label': 'Your deck' }), nOpp = h('select', { 'aria-label': 'Opponents' }), oppBox = h('div', { class: 'fg-opps-pick' }), first = h('select', { 'aria-label': 'Who goes first' });
  const status = h('div', { class: 'fg-status', role: 'status' }), start = h('button', { class: 'primary', text: 'Start game' });
  const decks = loadDecks(), names = Object.keys(decks).sort((a, b) => a.localeCompare(b));
  const fill = (sel, edh, any) => {
    const was = sel.value; sel.replaceChildren(); if (any) sel.append(h('option', { value: '*', text: 'Any ready-made deck' }));
    const own = names.filter(n => edh === null || deckIsCommander(decks[n]) === edh), ready = Object.keys(FG_DECKS).filter(n => edh === null || !!FG_DECKS[n].cmd === edh);
    const group = (t, kind, l) => { if (l.length) sel.append(h('optgroup', { label: t }, l.map(n => h('option', { value: kind + ':' + n, text: n + (edh === null && (kind === 'ready' ? FG_DECKS[n].cmd : deckIsCommander(decks[n])) ? ' (Commander)' : '') })))); };
    if (any) { group('Ready-made decks', 'ready', ready); group('Your decks', 'own', own); } else { group('Your decks', 'own', own); group('Ready-made decks', 'ready', ready); }
    if ([...sel.options].some(o => o.value === was)) sel.value = was;
  };
  fill(mine, null); if (deckName && decks[deckName]) mine.value = 'own:' + deckName; else if (pref.mine && [...mine.options].some(o => o.value === pref.mine)) mine.value = pref.mine;
  for (const n of [1, 2, 3]) nOpp.append(h('option', { value: String(n), text: n === 1 ? '1 computer opponent' : n + ' computer opponents' }));
  for (const [v, t] of [['random', 'Decided at random'], ['me', 'You go first'], ['them', 'An opponent goes first']]) first.append(h('option', { value: v, text: t }));
  const pick = v => { const i = v.indexOf(':'); return fgDeck(v.slice(0, i), v.slice(i + 1)); }, isEdh = () => { const v = mine.value; if (v.startsWith('ready:')) return !!FG_DECKS[v.slice(6)].cmd; return deckIsCommander(decks[v.slice(4)]); };
  let turnNo = 0, edhWas = null;
  const oppRows = () => {
    const edh = isEdh(); if (edhWas !== edh) { nOpp.value = String(edh ? pref.oppEdh || 3 : pref.opp || 1); edhWas = edh; } const n = +nOpp.value;
    while (oppBox.children.length > n) oppBox.lastChild.remove(); while (oppBox.children.length < n) { const s = h('select', { 'aria-label': 'Deck of opponent ' + (oppBox.children.length + 1), onchange: look }); oppBox.append(h('label', { class: 'fg-row1' }, h('span', { text: n === 1 && !oppBox.children.length ? 'Its deck' : 'Opponent ' + (oppBox.children.length + 1) }), s)); }
    for (const [i, r] of [...oppBox.children].entries()) { r.firstChild.textContent = n === 1 ? 'Its deck' : 'Opponent ' + (i + 1); fill(r.lastChild, edh, true); }
  };
  // Every deck in the game is read by the engine before it can start.
  const ready = async (d, own) => {
    if (d.missing.length) { await fgFetchMissing(d.missing, t => { status.replaceChildren(h('span', { class: 'muted', text: t })); }); const v = own; d = pick(v); if (d.missing.length) throw new Error('No card data for ' + d.missing.join(', ')); }
    const n = d.deck.length + d.commanders.length; if (!d.commanders.length && n < 40) return { d, short: n }; return Object.assign({ d }, await fgCheck(d));
  };
  const chosen = () => [mine.value].concat([...oppBox.querySelectorAll('select')].map(s => s.value).filter(v => v !== '*'));
  async function look() {
    const my = ++turnNo; start.disabled = true; status.replaceChildren(h('span', { class: 'muted', text: 'Reading the cards…' }));
    const out = [];
    try {
      for (const v of [...new Set(chosen())]) {
        const r = await ready(pick(v), v); if (my !== turnNo) return; const nm = v.slice(v.indexOf(':') + 1);
        if (r.short != null) out.push(h('div', { class: 'fg-bad' }, h('b', { text: nm }), ` has ${r.short} cards. A deck needs at least 40.`));
        else if (r.bad.length) out.push(h('div', { class: 'fg-bad' }, h('b', { text: nm }), ` can’t be played yet: the rules engine doesn’t read ${r.bad.length === 1 ? 'this card' : 'these ' + r.bad.length + ' cards'} in full.`, h('ul', null, r.bad.map(x => h('li', { text: x.name }))), v.startsWith('own:') ? h('button', { class: 'dr-open', text: 'See why', onclick: () => openDeckReport(nm) }) : null));
        else if (r.edh.length) out.push(h('div', { class: 'fg-bad' }, h('b', { text: nm }), ' isn’t a legal Commander deck.', h('ul', null, r.edh.map(x => h('li', { text: x.replace(/ \([\d.a-z]+\)$/, '') })))));
      }
    } catch (e) { if (my !== turnNo) return; out.push(h('div', { class: 'fg-bad', text: e.reason || e.message })); }
    if (out.length) { status.replaceChildren(...out, h('div', { class: 'muted small', text: 'A card is played by its full rules or not at all. More cards are added with each update; the ready-made decks always work.' })); return; }
    status.replaceChildren(h('span', { class: 'fg-ok', text: '✓ Every card is read in full.' })); start.disabled = false;
  }
  mine.addEventListener('change', () => { oppRows(); look(); }); nOpp.addEventListener('change', () => { oppRows(); look(); });
  start.addEventListener('click', async () => {
    start.disabled = true; const edh = isEdh(), vals = [...oppBox.querySelectorAll('select')].map(s => s.value);
    lsSet(FG_PREF, Object.assign({}, lsGet(FG_PREF, {}), { mine: mine.value }, edh ? { oppEdh: vals.length } : { opp: vals.length }));
    const pool = shuffle(Object.keys(FG_DECKS).filter(n => !!FG_DECKS[n].cmd === edh && 'ready:' + n !== mine.value)), opp = vals.map(v => (v === '*' ? 'ready:' + (pool.length ? pool[(vals.indexOf(v) + pool.length) % pool.length] : mine.value.slice(6)) : v));
    vals.forEach((v, i) => { if (v === '*' && pool.length) opp[i] = 'ready:' + pool[i % pool.length]; });
    try {
      const ds = []; for (const v of [mine.value].concat(opp)) { const r = await ready(pick(v), v); if (r.bad && r.bad.length) throw new Error('The rules engine can’t read ' + r.bad[0].name + ' yet.'); ds.push(r.d); }
      const seat = first.value === 'random' ? rnd(ds.length) : first.value === 'me' ? 0 : 1 + rnd(ds.length - 1);
      const seats = ds.map((d, i) => Object.assign({ name: i ? (ds.length === 2 ? 'Computer' : 'Computer ' + i) : 'You', deck: d.deck, kind: i ? 'computer' : 'person' }, edh ? { commanders: d.commanders } : {}));
      m.close(); fgBegin({ setup: Object.assign({ seats, seed: 1 + rnd(2147483000), first: seat }, edh ? { format: 'commander' } : { life: 20 }), decks: ds.map(d => d.name), own: mine.value.startsWith('own:') ? mine.value.slice(4) : null });
    } catch (e) { status.replaceChildren(h('div', { class: 'fg-bad', text: e.reason || e.message })); start.disabled = false; }
  });
  m.body.append(
    h('p', { class: 'psub', text: 'A whole game by the full rules: the stack, combat, blocks and all. The computer plays its own deck and can’t see your hand.' }),
    h('label', { class: 'fg-row1' }, h('span', { text: 'Your deck' }), mine), h('label', { class: 'fg-row1' }, h('span', { text: 'Against' }), nOpp), oppBox, h('label', { class: 'fg-row1' }, h('span', { text: 'First turn' }), first), status);
  if (saved && saved.run) m.foot.append(h('button', { text: `Continue: ${saved.decks[0]}, turn ${saved.turn}`, onclick: () => { m.close(); fgBegin(saved); } }));
  m.foot.append(start); oppRows(); look();
}

// ---- the game screen
const FG_STEPS = [['upkeep', 'Upkeep'], ['draw', 'Draw'], ['main1', 'Main 1'], ['beginning of combat', 'Combat'], ['declare attackers', 'Attack'], ['declare blockers', 'Block'], ['combat damage', 'Damage'], ['main2', 'Main 2'], ['end', 'End']];
const fgStepKey = t => (t.step === 'main' ? t.phase : t.step);
function fgBegin(o) {
  const pref = lsGet(FG_PREF, {}) || {};
  FG = { o, s: null, asks: false, tiles: new Map(), sel: [], ref: null, log: [], lib: {}, life: {}, how: { stops: pref.stops || { mine: [], theirs: [] }, until: null }, speed: pref.speed || 'normal', busy: true, hide: false, pics: new Set() };
  try { toggleUtilityMenu(false); toggleGameMenu(false); } catch (e) { /* no menus */ }
  const el = h('section', { id: 'fg', class: 'fg', 'aria-label': 'Full game' }); document.body.insertBefore(el, $('#modalRoot')); document.body.classList.add('fg-on');
  el.append(h('header', { class: 'fg-top' }, h('button', { class: 'fg-menu', text: '☰', title: 'Game menu', 'aria-label': 'Game menu', onclick: fgMenu }), h('div', { class: 'fg-turn' }), h('div', { class: 'fg-steps' }), h('button', { class: 'fg-logbtn', text: 'Log', onclick: () => el.classList.toggle('side-open') })),
    h('div', { class: 'fg-table' }, h('div', { class: 'fg-foes' }), h('div', { class: 'fg-mine' }), h('div', { class: 'fg-bar' }), h('div', { class: 'fg-handrow' })),
    h('aside', { class: 'fg-side' }, h('div', { class: 'fg-peek' }), h('div', { class: 'fg-stack' }), h('div', { class: 'fg-log', role: 'log', 'aria-label': 'What happened' })),
    h('div', { class: 'fg-lines', 'aria-hidden': 'true' }), h('div', { class: 'fg-panel', hidden: true }), h('div', { class: 'fg-flash', hidden: true }));
  el.querySelector('.fg-bar').append(h('div', { class: 'fg-say' }, h('b', { text: 'Shuffling up…' })));
  el.addEventListener('click', fgClicked); el.addEventListener('pointerover', fgOver); el.addEventListener('pointermove', fgTilt); el.addEventListener('contextmenu', e => { const t = e.target.closest('.fgc'); if (t) { e.preventDefault(); fgBig(+t.dataset.id); } }); fgHold(el);
  window.addEventListener('keydown', fgKey, true); window.addEventListener('resize', fgResize);
  const names = [...new Set([].concat(...o.setup.seats.map(s => s.deck.concat(s.commanders || []))))];
  loadCachedImages(names).then(n => { if (n) fgDraw(); if (autoImages && showImages) { downloadImages(names).then(() => fgDraw()); clearInterval(FG && FG.imgT); if (FG) FG.imgT = setInterval(() => { if (!FG) return; if (imgJob.running) fgDraw(); else { clearInterval(FG.imgT); } }, 2500); } }).catch(() => {});
  const e = fgEngine(); e.on = fgHeard;
  fgNeedData(names).then(() => e.send({ t: 'start', setup: o.setup, saved: o.run || null, cards: names.map(n => fgRaw(resolve(n))), how: FG.how })).catch(err => fgBroke(err.message));
}
async function fgNeedData(names) { await fgFetchMissing(names.filter(n => !resolve(n)), t => fgSay(t)); }
function fgClose() {
  if (!FG) return; clearTimeout(FG.t); clearInterval(FG.imgT); window.removeEventListener('keydown', fgKey, true); window.removeEventListener('resize', fgResize);
  const el = $('#fg'); if (el) el.remove(); document.body.classList.remove('fg-on'); FG = null; fgEngineStop();
  if (hallOpen()) drawHall(); else render();
}
function fgBroke(why) {
  const o = FG.o; const m = modal('The game can’t go on', { width: 460, sticky: true, noClose: true });
  m.body.append(h('p', { text: 'Something went wrong in the rules engine: ' + why + '.' }), h('p', { class: 'muted', text: o.run || FG.saved ? 'You can go back to the last point the game was saved, or leave.' : 'You can start a new game.' }));
  if (FG.saved) m.foot.append(h('button', { text: 'Go back to the last save', onclick: () => { m.close(); const s = lsGet(FG_KEY, null); fgClose(); if (s) fgBegin(s); } }));
  m.foot.append(h('button', { class: 'primary', text: 'Leave', onclick: () => { m.close(); if (!FG.saved) lsSet(FG_KEY, null); fgClose(); } }));
}
// A new screen has come. What the opponent does is shown one thing at a time.
function fgArrive(m) {
  const s = m.s, first = !FG.s; FG.asks = !!m.asks; FG.busy = !m.asks && !s.over; if (s.undone != null) FG.log = FG.log.filter(l => l.seq <= s.undone); for (const l of s.log) FG.log.push(l); if (FG.log.length > 400) FG.log.splice(0, FG.log.length - 400);
  const same = FG.s && FG.s.ask && s.ask && m.why; if (!same) { FG.sel = []; FG.ref = null; FG.hide = false; } FG.s = s;
  if (m.save) { FG.saved = true; lsSet(FG_KEY, { setup: FG.o.setup, decks: FG.o.decks, own: FG.o.own, turn: s.turn.n, run: m.save }); }
  const out = s.players[s.seat].lost && !s.over; if (s.over || out) { lsSet(FG_KEY, null); FG.saved = false; }
  fgSound(s.log); fgDraw(first); if (m.why) fgFlash(m.why.charAt(0).toUpperCase() + m.why.slice(1) + '.');
  if (s.log.some(l => l.turn) && !s.over) { const t = s.log.find(l => l.turn); fgBanner(t.text); }
  if (!m.asks && !s.over) { const big = s.log.some(l => l.big && l.player !== s.seat), some = s.log.some(l => l.player !== s.seat && !l.turn), k = (FG.speed === 'fast' ? .4 : 1) * (out ? .5 : 1); clearTimeout(FG.t); FG.t = setTimeout(() => fgEngine().send({ t: 'next' }), (big ? 1100 : some ? 420 : 160) * k); }
  if (s.over) setTimeout(fgOver2, reducedMotion() ? 0 : 900);
  if (out && !FG.out) { FG.out = true; const w = FG.log.filter(l => l.player === s.seat && / the game \(/.test(l.text)).pop(), m = modal('You’re out of the game', { width: 420 }); m.body.append(h('p', { text: (w ? w.text : 'You lost') + '. The others play on.' })); m.foot.append(h('button', { text: 'Keep watching', onclick: () => m.close() }), h('button', { class: 'primary', text: 'Leave', onclick: () => { m.close(); fgClose(); } })); }
}
function fgSound(log) { const t = log.map(l => l.text).join(' | '); if (/ casts? /.test(t)) sfx('cast', true); else if (/ damage to /.test(t)) sfx('hit', true); else if (/ draws? /.test(t)) sfx('draw', true); }
function fgAnswer(reply, how) {
  if (!FG || !FG.asks) return; FG.asks = false; FG.busy = true; fgPanel(null); fgEngine().send(Object.assign({ t: 'answer', reply }, how ? { how: FG.how } : {})); FG.sel = []; fgBar(); fgMarks();
  clearTimeout(FG.think); FG.think = setTimeout(() => { if (FG && FG.busy) fgBar(); }, 700);
}
function fgSay(t) { const b = $('#fg .fg-bar'); if (b) b.replaceChildren(h('div', { class: 'fg-say' }, h('b', { text: t }))); }
function fgFlash(t) { const el = $('#fg .fg-flash'); if (!el) return; el.textContent = t; el.hidden = false; clearTimeout(FG.flashT); FG.flashT = setTimeout(() => { el.hidden = true; }, 3200); }
function fgBanner(t) { const el = $('#fg'); if (!el || reducedMotion()) return; const b = h('div', { class: 'fg-banner', text: t }); el.append(b); setTimeout(() => b.remove(), 1300); }

// ---- cards
function fgPic(c) {
  if (!showImages || !c.art) return null;
  if (c.art.token) {
    if (c.art.copyOf) return imgFor(c.art.copyOf, null);
    const n = c.art.name; if (!FG.pics.has(n)) { FG.pics.add(n); loadTokenImgs([n]).then(k => { if (k) fgDraw(); else if (autoImages) downloadTokenArt([{ name: n, pt: c.art.power != null ? c.art.power + '/' + c.art.toughness : '', col: c.art.colors || [], types: (c.types || []).map(fgCap), subs: c.subtypes || [], type: 'Token ' + (c.typeLine || '') }]).then(() => fgDraw()); }).catch(() => {}); }
    return tokenArtFor({ token: true, name: n, tk: { name: n, pt: c.art.power != null ? c.art.power + '/' + c.art.toughness : '', col: c.art.colors || [], types: (c.types || []).map(fgCap), subs: c.subtypes || [], type: 'Token ' + (c.typeLine || '') } });
  }
  const im = imgFor(c.art.name, FG.o.own); return im && c.art.back && im.back ? { front: im.back } : im;
}
const fgCap = w => w.charAt(0).toUpperCase() + w.slice(1);
const fgCost = c => (c ? c.map(x => '{' + x + '}').join('') : '');
function fgFace(c) { const im = fgPic(c); if (im && im.front) { const i = h('img', { src: im.front, alt: c.name, draggable: 'false' }); i.addEventListener('error', () => i.replaceWith(fgPlain(c))); return i; } return fgPlain(c); }
function fgPlain(c) { const col = (c.colors || []).length > 1 ? 'M' : (c.colors || [])[0] || 'C'; return h('div', { class: 'fg-plain c-' + col }, h('b', { text: c.name }), h('span', { class: 'fg-pcost' }, symbols(fgCost(c.cost))), h('i', { text: c.typeLine || (c.ability ? 'Ability' : '') }), h('p', null, symbols(c.said || c.text || ''))); }
// One card's element: kept while the card is on the screen, so it can move and turn.
function fgTile(id, extra) {
  const c = FG.s.cards[id], sig = JSON.stringify([c.name, c.art, c.ptText, c.damage, c.counters, c.loyalty, c.sick, c.changed, c.text, showImages, c.commander, c.hidden, !!(fgPic(c) || {}).front, c.x, c.chosen, c.said]);
  let t = FG.tiles.get(id);
  if (!t) { t = h('button', { class: 'fgc', type: 'button' }); t.dataset.id = id; FG.tiles.set(id, t); }
  if (t.sig !== sig) {
    t.sig = sig; const inner = h('span', { class: 'fg-in' }); t.replaceChildren(inner);
    if (c.hidden) inner.append(h('span', { class: 'cardback' }));
    else {
      inner.append(fgFace(c)); const cn = Object.entries(c.counters || {}).filter(x => x[1] > 0 && x[0] !== 'loyalty');
      if (cn.length) inner.append(h('span', { class: 'fg-cn' }, cn.map(([k, n]) => h('i', { text: (n > 1 ? n + '× ' : '') + k, title: n + ' ' + k + ' counter' + (n > 1 ? 's' : '') }))));
      if (c.ptText && !c.ability) { const p = c.printed || {}, up = Number(c.power) + Number(c.toughness) - Number(p.power) - Number(p.toughness); inner.append(h('span', { class: 'fg-pt' + (c.changed && c.changed.pt ? (up < 0 ? ' down' : ' up') : '') }, c.ptText, c.damage ? h('u', { text: '−' + c.damage, title: c.damage + ' damage' }) : null)); }
      if (c.loyalty != null && !c.ability) inner.append(h('span', { class: 'fg-pt loy', text: String(c.loyalty) }));
      if (c.sick) inner.append(h('span', { class: 'fg-sick', text: 'z', title: 'Came this turn: can’t attack or use {T} yet' }));
      if (c.commander) inner.append(h('span', { class: 'fg-crown', text: '♛', title: 'Commander' }));
      if (c.x != null) inner.append(h('span', { class: 'fg-x', text: 'X = ' + c.x }));
    }
  }
  const nm = c.hidden ? 'A hidden card' : c.name + (c.ptText ? ', ' + c.ptText : '') + (c.tapped ? ', tapped' : ''); t.setAttribute('aria-label', nm); t.classList.toggle('tapped', !!c.tapped); t.classList.toggle('phased', !!c.phasedOut); t.className = t.className.replace(/ x-\S+/g, '') + (extra ? ' x-' + extra : '');
  return t;
}

// ---- drawing
function fgDraw(first) {
  if (!FG || !FG.s) return; const s = FG.s, el = $('#fg'); if (!el) return;
  const move = !first && !reducedMotion(), was = new Map(), tapWas = new Map(); if (move) for (const [id, t] of FG.tiles) if (t.isConnected) { was.set(id, t.getBoundingClientRect()); tapWas.set(id, t.wasTapped); }
  const me = s.players[s.seat], foes = s.players.filter(p => p.id !== s.seat), after = s.players.filter(p => p.id > s.seat), before = s.players.filter(p => p.id < s.seat), order = after.concat(before);
  el.querySelector('.fg-turn').replaceChildren(h('b', { text: !s.turn.n ? 'Opening hands' : s.turn.active === s.seat ? 'Your turn' : s.players[s.turn.active].name + '’s turn' }), h('span', { text: s.turn.n ? 'Turn ' + s.turn.n : s.turn.active === s.seat ? 'You go first' : s.players[s.turn.active].name + ' goes first' })); el.classList.toggle('my-turn', s.turn.active === s.seat);
  const side = s.turn.active === s.seat ? 'mine' : 'theirs', key = fgStepKey(s.turn);
  el.querySelector('.fg-steps').replaceChildren(...FG_STEPS.map(([k, t]) => { const on = (FG.how.stops[side] || []).includes(k); return h('button', { type: 'button', class: 'fg-step' + (k === key ? ' now' : '') + (on ? ' stop' : ''), text: t, 'aria-pressed': String(on), title: (on ? 'You always stop here' : 'Click to always stop here') + (side === 'mine' ? ' in your turns' : ' in opponents’ turns'), onclick: () => fgStop(side, k) }); }));
  el.querySelector('.fg-foes').replaceChildren(...order.map(p => fgSeat(p))); el.querySelector('.fg-foes').dataset.n = foes.length;
  el.querySelector('.fg-mine').replaceChildren(fgField(me, false));
  const q = FG.asks ? s.ask : null, acts = q && q.type === 'priority' ? q.actions : [], off = [...new Set((me.command || []).concat(acts.filter(a => !a.mana && a.ok && s.cards[a.id] && !['hand', 'battlefield'].includes(s.cards[a.id].zone)).map(a => a.id)))];
  el.querySelector('.fg-handrow').replaceChildren(fgWho(me), h('div', { class: 'fg-hand' }, off.map(id => { const t = fgTile(id, 'off'); t.title = { command: 'In the command zone', graveyard: 'In your graveyard', exile: 'In exile' }[s.cards[id].zone] || ''; return t; }), off.length ? h('span', { class: 'fg-gap' }) : null, s.hand.map(id => fgTile(id, 'hand'))));
  el.querySelector('.fg-stack').replaceChildren(...(s.stack.length ? [h('div', { class: 'fg-cap', text: s.stack.length === 1 ? 'On the stack' : 'The stack: the top one happens first' })] : []), ...s.stack.slice().reverse().map(x => h('div', { class: 'fg-sk' }, fgTile(x.id, 'stk'), h('div', { class: 'fg-sk-t' }, h('b', { text: s.cards[x.id].name }), h('span', { class: 'muted', text: s.players[x.controller].me ? 'You' : s.players[x.controller].name }), x.targets.length ? h('span', { text: '→ ' + x.targets.map(r => (r.player != null ? (r.player === s.seat ? 'you' : s.players[r.player].name) : (s.cards[r.obj] || {}).name || 'a card')).join(', ') }) : null)))); el.classList.toggle('has-stack', !!s.stack.length);
  const lg = el.querySelector('.fg-log'), n = FG.log.length; if (lg.dataset.n !== String(n) || first) { lg.dataset.n = n; lg.replaceChildren(...FG.log.slice(-160).map(l => h('div', { class: (l.turn ? 'fg-lt' : 'fg-ll') + (l.player === s.seat ? ' me' : ''), text: l.text }))); lg.scrollTop = lg.scrollHeight; }
  for (const [id, t] of FG.tiles) if (!t.isConnected) { if (!s.cards[id]) FG.tiles.delete(id); }
  fgFit(); fgBar(); fgAskPanel(); fgMarks(); if (FG.peek && s.cards[FG.peek]) fgPeek(FG.peek); else fgPeek(null);
  if (move) fgMoves(was, tapWas); for (const t of FG.tiles.values()) t.wasTapped = t.classList.contains('tapped');
}
function fgWho(p) {
  const s = FG.s, was = FG.life[p.id], d = was == null ? 0 : p.life - was; FG.life[p.id] = p.life; const chip = (n, t, ids, cls) => h('button', { type: 'button', class: 'fg-chip ' + (cls || ''), title: t, 'aria-label': t + ': ' + n, onclick: ids ? e => { e.stopPropagation(); fgPile(p, t, ids); } : null, disabled: !ids }, h('i', { text: t }), h('b', { text: String(n) }));
  const pool = Object.entries(p.pool || {}).filter(x => typeof x[1] === 'number' && x[1] > 0);
  const el = h('div', { class: 'fg-who' + (p.lost ? ' lost' : '') + (s.turn.active === p.id ? ' act' : '') + (s.waitingFor === p.id && !p.me ? ' think' : ''), 'data-player': p.id, role: 'button', tabindex: '-1', 'aria-label': p.name + ', ' + p.life + ' life' },
    h('div', { class: 'fg-nm' }, h('b', { text: p.name }), p.monarch ? h('span', { class: 'fg-mon', text: '♛', title: 'The monarch' }) : null), h('div', { class: 'fg-life' }, String(p.life), d ? h('em', { class: d > 0 ? 'up' : 'down', text: (d > 0 ? '+' : '−') + Math.abs(d) }) : null),
    h('div', { class: 'fg-chips' }, p.me ? null : chip(p.hand, 'Hand'), chip(p.library, 'Library'), chip(p.graveyard.length, 'Graveyard', p.graveyard), p.exile.length ? chip(p.exile.length, 'Exile', p.exile) : null, !p.me && p.command.length ? chip(p.command.length, 'Command', p.command) : null,
      p.poison ? h('span', { class: 'fg-chip bad', title: 'Ten poison counters lose the game' }, h('i', { text: 'Poison' }), h('b', { text: String(p.poison) })) : null, p.energy ? h('span', { class: 'fg-chip' }, h('i', { text: 'Energy' }), h('b', { text: String(p.energy) })) : null));
  const hurt = []; for (const q of s.players) for (const c of q.commanders || []) if (c.damage[p.id]) hurt.push(c.name.split(',')[0] + ' ' + c.damage[p.id] + '/21'); if (hurt.length) el.append(h('div', { class: 'fg-cd', title: '21 combat damage from one commander loses the game', text: hurt.join(' · ') }));
  const tax = (p.commanders || []).filter(c => c.tax); if (tax.length) el.append(h('div', { class: 'fg-cd', title: 'Casting a commander again costs {2} more for each time before', text: 'Commander tax ' + tax.map(c => '+' + c.tax).join(', ') }));
  if (pool.length) el.append(h('div', { class: 'fg-pool', title: 'Mana you have made and not spent' }, symbols(pool.map(([k, n]) => ('{' + k + '}').repeat(Math.min(n, 8)) + (n > 8 ? '×' + n : '')).join(''))));
  return el;
}
function fgSeat(p) { return h('div', { class: 'fg-seat' + (p.lost ? ' lost' : '') }, fgWho(p), fgField(p, true)); }
// A player's board: creatures nearest the middle, lands and the rest behind. What is attached lies tucked under what it's attached to.
function fgField(p, foe) {
  const s = FG.s, C = s.cards, on = id => C[id].attachedTo != null && C[C[id].attachedTo] && C[C[id].attachedTo].zone === 'battlefield', all = [].concat(...s.players.map(x => x.battlefield));
  const free = p.battlefield.filter(id => !on(id)), front = free.filter(id => C[id].types.includes('creature')), back = free.filter(id => !C[id].types.includes('creature'));
  const lands = back.filter(id => C[id].types.includes('land')), rest = back.filter(id => !C[id].types.includes('land')), under = id => [].concat(...all.filter(x => C[x].attachedTo === id && on(x)).map(x => under(x).concat(x)));
  const same = id => { const c = C[id]; return [c.name, c.tapped, c.ptText, JSON.stringify(c.counters), c.damage, c.sick].join('|'); };
  const row = (ids, cls) => { const sorted = ids.slice().sort((a, b) => (cls === 'front' ? 0 : same(a).localeCompare(same(b)))), out = []; if (cls === 'front') { const seen = new Map(); for (const id of ids) { const k = same(id); if (!seen.has(k)) seen.set(k, []); seen.get(k).push(id); } sorted.length = 0; for (const l of seen.values()) sorted.push(...l); }
    let last = null, k0 = 0; for (const id of sorted) { const u = under(id); for (const x of u) out.push(fgTile(x, 'under')); const k = same(id), pile = !u.length && last === k && (C[id].token || C[id].types.includes('land')); k0 = pile ? k0 + 1 : 0; const t = fgTile(id, pile ? 'pile' : ''); t.style.zIndex = pile && C[id].tapped ? 200 - k0 : pile ? '' : C[id].tapped ? 200 : ''; out.push(t); last = u.length ? null : k; } return h('div', { class: 'fg-row ' + cls }, out); };
  const f = row(front, 'front'), b = h('div', { class: 'fg-rowb' }, row(lands, 'lands'), rest.length ? row(rest, 'rest') : null); return h('div', { class: 'fg-field' }, foe ? [b, f] : [f, b]);
}
// Cards are as large as their row allows; a full row overlaps them.
function fgFit() {
  const el = $('#fg'); if (!el) return; const R = 7 / 5;
  for (const row of el.querySelectorAll('.fg-row, .fg-hand')) {
    const hand = row.classList.contains('fg-hand'), box = row.getBoundingClientRect(), W = row.clientWidth - 8, H = row.clientHeight - (hand ? 6 : 8), kids = [...row.children].filter(k => k.classList.contains('fgc')); if (!kids.length || W <= 0 || !box.width) continue;
    const units = kids.reduce((a, k) => a + (k.classList.contains('x-pile') ? .26 : k.classList.contains('x-under') ? .3 : k.classList.contains('tapped') ? R : 1), 0), gap = 6, solid = kids.filter(k => !/ x-(pile|under)/.test(k.className)).length;
    let cw = Math.min(H / R, (W - gap * solid) / units), lap = 0; const least = Math.min(H / R, hand ? 74 : 52); if (cw < least) { cw = least; lap = Math.max(0, (units * cw + gap * solid - W) / Math.max(1, solid - 1)); } row.style.setProperty('--cw', Math.floor(cw) + 'px'); row.style.setProperty('--lap', Math.min(cw * .85, lap).toFixed(1) + 'px');
  }
}
function fgResize() { clearTimeout(FG && FG.rz); if (FG) FG.rz = setTimeout(() => { if (FG) { fgFit(); fgLines(); } }, 80); }
function fgMoves(was, tapWas) {
  const s = FG.s, from = new Map(); for (const [a, b] of s.moved || []) if (a != null && was.has(a)) from.set(b, was.get(a));
  for (const [id, t] of FG.tiles) {
    if (!t.isConnected) continue; let a = was.get(id) || from.get(id); const c = s.cards[id]; const b = t.getBoundingClientRect();
    if (!a && c && (s.moved || []).some(m => m[1] === id)) { const w = document.querySelector(`#fg .fg-who[data-player="${c.controller != null ? c.controller : c.owner}"]`); if (w) a = w.getBoundingClientRect(); }
    if (!a) continue; const dx = a.left + a.width / 2 - b.left - b.width / 2, dy = a.top + a.height / 2 - b.top - b.height / 2; if (Math.abs(dx) + Math.abs(dy) > 3) wa(t, [{ transform: `translate(${dx}px,${dy}px)`, zIndex: 50 }, { transform: 'none', zIndex: 50 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.3,1)' });
    const tap = t.classList.contains('tapped'); if (tapWas.get(id) != null && tapWas.get(id) !== tap && t.firstChild) wa(t.firstChild, [{ transform: tap ? 'none' : 'rotate(90deg)' }, { transform: tap ? 'rotate(90deg)' : 'none' }], { duration: 200, easing: 'ease-out' });
  }
}

// ---- what can be clicked now, and the lines of combat and targets
const fgSame = (a, b) => (a.player != null ? a.player === b.player : a.obj != null && a.obj === b.obj);
const fgOnTable = r => r.player != null || ['battlefield', 'stack'].includes((FG.s.cards[r.obj] || {}).zone);
function fgMarks() {
  if (!FG || !FG.s) return; const s = FG.s, q = FG.asks ? s.ask : null, can = new Set(), who = new Set(), sel = new Set();
  if (q) {
    if (q.type === 'priority') for (const a of q.actions) if (a.ok && !a.mana) can.add(a.id);
    if (q.type === 'chooseTargets' || q.type === 'chooseNewTargets') { for (const r of q.options) if (r.player != null) who.add(r.player); else can.add(r.obj); for (const r of FG.sel) if (r.player != null) who.add('s' + r.player); else sel.add(r.obj); }
    if (q.type === 'chooseCards') { q.from.forEach(id => can.add(id)); FG.sel.forEach(id => sel.add(id)); }
    if (q.type === 'declareAttackers') { q.options.forEach(id => can.add(id)); FG.sel.forEach(a => sel.add(a.id)); if (q.places.length > 1) for (const p of q.places) if (p.ref.player != null) who.add(p.ref.player); else can.add(p.ref.obj); if (FG.ref && q.places.length > 1) { if (FG.ref.player != null) who.add('s' + FG.ref.player); else sel.add(FG.ref.obj); } }
    if (q.type === 'declareBlockers') { q.options.forEach(id => can.add(id)); if (FG.ref) { sel.add(FG.ref); q.attackers.forEach(id => can.add(id)); } FG.sel.forEach(b => sel.add(b.id)); }
  }
  const atk = new Set((s.combat ? s.combat.attackers : []).map(a => a.id));
  for (const [id, t] of FG.tiles) { t.classList.toggle('can', can.has(id)); t.classList.toggle('sel', sel.has(id)); t.classList.toggle('atk', atk.has(id)); }
  for (const w of document.querySelectorAll('#fg .fg-who')) { const p = +w.dataset.player; w.classList.toggle('can', who.has(p)); w.classList.toggle('sel', who.has('s' + p)); w.tabIndex = who.has(p) ? 0 : -1; }
  fgLines();
}
function fgLines() {
  const el = $('#fg .fg-lines'); if (!el || !FG.s) return; const s = FG.s, q = FG.asks ? s.ask : null, base = $('#fg').getBoundingClientRect(), out = [];
  const at = r => { const t = r.player != null ? document.querySelector(`#fg .fg-who[data-player="${r.player}"] .fg-life`) : FG.tiles.get(r.obj); if (!t || !t.isConnected) return null; const b = t.getBoundingClientRect(); return b.width ? [b.left + b.width / 2 - base.left, b.top + b.height / 2 - base.top] : null; };
  const line = (a, b, cls) => { const p = at(a), z = at(b); if (!p || !z) return; const mx = (p[0] + z[0]) / 2 + (z[1] - p[1]) * .12, my = (p[1] + z[1]) / 2 - Math.abs(z[0] - p[0]) * .12; out.push(`<path class="${cls}" d="M${p[0].toFixed(0)} ${p[1].toFixed(0)}Q${mx.toFixed(0)} ${my.toFixed(0)} ${z[0].toFixed(0)} ${z[1].toFixed(0)}" marker-end="url(#fgA-${cls})"/>`); };
  if (s.combat) for (const a of s.combat.attackers) { if (a.blockedBy.length) for (const b of a.blockedBy) line({ obj: b }, { obj: a.id }, 'blk'); else line({ obj: a.id }, a.defender, 'atk'); }
  if (q && q.type === 'declareAttackers') for (const a of FG.sel) line({ obj: a.id }, a.defender, 'atk'); if (q && q.type === 'declareBlockers') for (const b of FG.sel) line({ obj: b.id }, { obj: b.blocks }, 'blk');
  for (const x of s.stack) for (const r of x.targets) line({ obj: x.id }, r, 'tgt'); if (q && /^choose(New)?Targets$/.test(q.type) && s.stack.length) for (const r of FG.sel) line({ obj: q.source && FG.tiles.has(q.source.id) ? q.source.id : s.stack[s.stack.length - 1].id }, r, 'tgt');
  const mk = c => `<marker id="fgA-${c}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path class="${c} hd" d="M0 0L10 5L0 10z"/></marker>`; el.innerHTML = out.length ? `<svg width="100%" height="100%"><defs>${['atk', 'blk', 'tgt'].map(mk).join('')}</defs>${out.join('')}</svg>` : '';
}

// ---- the bar: what you're asked, and its buttons
const fgBtn = (t, fn, cls, title) => h('button', { type: 'button', class: cls || '', text: t, title: title || '', onclick: fn });
function fgBar() {
  const el = $('#fg .fg-bar'); if (!el || !FG.s) return; const s = FG.s, q = FG.asks ? s.ask : null, say = (t, d) => h('div', { class: 'fg-say' }, h('b', null, symbols(t)), d ? h('span', null, symbols(d)) : null), btns = [];
  if (s.over) { el.replaceChildren(say(s.winner == null ? 'The game is a draw' : s.winner === s.seat ? 'You win' : s.players[s.winner].name + ' wins'), h('div', { class: 'fg-btns' }, fgBtn('Result', fgOver2, 'primary'))); return; }
  if (s.players[s.seat].lost) { el.replaceChildren(say('You’re out of the game', 'You’re watching the others play on.'), h('div', { class: 'fg-btns' }, fgBtn('Leave', fgClose, 'primary'))); return; }
  if (!q) { const w = s.waitingFor != null && s.waitingFor !== s.seat ? s.players[s.waitingFor].name + ' is thinking…' : 'Playing on…'; el.replaceChildren(say(w), h('div', { class: 'fg-btns' })); el.classList.add('wait'); return; }
  el.classList.remove('wait'); let t = q.title, d = q.detail || (q.source && q.source.said) || ''; const tx = $('#fg'); if (tx) tx.classList.toggle('low', s.players[s.seat].life <= 5);
  if (q.source && q.title) t = q.source.name + ': ' + (q.title.charAt(0).toLowerCase() + q.title.slice(1));
  const list = (min, max, val, verb) => { const n = FG.sel.length; btns.push(Object.assign(fgBtn(max === min && max === 1 ? verb : `${verb}${n ? ' (' + n + ')' : min === 0 ? ' none' : ''}`, () => fgAnswer(val()), 'primary'), { disabled: n < min || n > max })); };
  switch (q.type) {
    case 'priority': {
      const mine = s.turn.active === s.seat, top = s.stack.length, m2 = s.turn.phase === 'main2' || s.turn.phase === 'ending', any = q.actions.some(a => a.ok && !a.mana);
      if (top) { const x = s.stack[top - 1], c = s.cards[x.id]; t = `${s.players[x.controller].me ? 'Your ' : s.players[x.controller].name + '’s '}${c.name}`; d = any ? 'You can respond, or let it happen.' : ''; btns.push(fgBtn('OK, let it happen', () => fgAnswer({ act: 'pass' }), 'primary')); }
      else { t = mine ? (s.turn.phase === 'main1' ? 'Your main phase' : m2 ? 'Your second main phase' : 'Your ' + (FG_STEPS.find(x => x[0] === fgStepKey(s.turn)) || [0, 'turn'])[1].toLowerCase() + ' step') : s.players[s.turn.active].name + ': ' + (FG_STEPS.find(x => x[0] === fgStepKey(s.turn)) || [0, 'turn'])[1].toLowerCase();
        if (s.turn.phase === 'main2' && mine) t = 'Your second main phase'; if (s.turn.step === 'end') t = mine ? 'The end of your turn' : 'The end of ' + s.players[s.turn.active].name + '’s turn'; d = any ? 'Glowing cards can be played or used.' : 'Nothing you can do now.';
        const main1 = mine && s.turn.phase === 'main1'; btns.push(fgBtn(main1 ? 'To combat' : mine && s.turn.phase === 'main2' ? 'End turn' : 'Go on', () => fgAnswer({ act: 'pass' }), 'primary', 'Space')); if (main1) btns.unshift(fgBtn('End turn', () => { FG.how = Object.assign({}, FG.how, { until: 'turn' }); fgAnswer({ act: 'pass' }, true); FG.how = Object.assign({}, FG.how, { until: null }); }, '', 'Skip combat and the rest of your turn')); }
      break;
    }
    case 'chooseTargets': case 'chooseNewTargets': { const min = q.min, max = q.max; if (q.type === 'chooseNewTargets') btns.push(fgBtn('Keep the same', () => fgAnswer(q.current))); if (!(min === 1 && max === 1)) list(min, max, () => FG.sel.slice(), 'Done'); break; }
    case 'chooseCards': list(q.min, q.max, () => FG.sel.slice(), 'Done'); if (FG.hide) btns.unshift(fgBtn('Show the cards', () => { FG.hide = false; fgAskPanel(); fgBar(); })); break;
    case 'declareAttackers': {
      const ref = FG.ref || (FG.ref = q.places[0].ref), pl = q.places.find(p => fgSame(p.ref, ref)); d = q.places.length > 1 ? `Click your creatures to attack ${pl ? pl.text : ''}, or click another player first.` : 'Click the creatures that attack.';
      btns.push(fgBtn('All attack', () => { FG.sel = q.options.map(id => FG.sel.find(a => a.id === id) || { id, defender: ref }); fgBar(); fgMarks(); }), fgBtn(FG.sel.length ? 'Attack (' + FG.sel.length + ')' : 'No attack', () => fgAnswer(FG.sel.slice()), 'primary')); break;
    }
    case 'declareBlockers': d = FG.ref ? 'Now click the attacker it blocks.' : 'Click your creature, then the attacker it blocks.'; btns.push(fgBtn(FG.sel.length ? 'Block (' + FG.sel.length + ')' : 'No blocks', () => fgAnswer(FG.sel.slice()), 'primary')); break;
    case 'mulligan': btns.push(fgBtn('New hand', () => fgAnswer(true)), fgBtn('Keep', () => fgAnswer(false), 'primary')); break;
    case 'yesNo': btns.push(fgBtn('No', () => fgAnswer(false)), fgBtn('Yes', () => fgAnswer(true), 'primary')); break;
    case 'payOptional': btns.push(fgBtn('Don’t pay', () => fgAnswer({ pay: false })), Object.assign(fgBtn(q.yes ? 'Pay' : 'Can’t pay', () => fgAnswer(q.yes), 'primary'), { disabled: !q.yes })); break;
    default: if (FG.hide) btns.push(fgBtn('Show the choice', () => { FG.hide = false; fgAskPanel(); fgBar(); }, 'primary'));
  }
  el.replaceChildren(say(t, d.length > 220 ? d.slice(0, 217) + '…' : d), h('div', { class: 'fg-btns' }, btns));
}

// ---- choices that need more than the table: a panel over it, which can be put aside to look
function fgPanel(kids) { const p = $('#fg .fg-panel'); if (!p) return; if (!kids) { p.hidden = true; p.replaceChildren(); return; } p.hidden = false; p.replaceChildren(...kids); }
function fgAskPanel() {
  const s = FG.s, q = FG.asks ? s.ask : null; if (!q || FG.hide) return fgPanel(null);
  const aside = h('button', { type: 'button', class: 'fg-aside', text: 'Look at the table', onclick: () => { FG.hide = true; fgPanel(null); fgBar(); } });
  const head = (t, d) => h('div', { class: 'fg-ph' }, h('div', null, h('b', null, symbols(t)), d ? h('p', null, symbols(d)) : null), aside), src = q.source ? q.source.name + ': ' : '', low = t => (src ? t.charAt(0).toLowerCase() + t.slice(1) : t);
  const cards = (ids, on, pick) => h('div', { class: 'fg-cards' }, ids.map(id => { const c = s.cards[id]; const i = on.indexOf(id), b = h('button', { type: 'button', class: 'fg-pk' + (i >= 0 ? ' sel' : ''), 'aria-pressed': String(i >= 0), 'aria-label': c && c.name, onclick: () => pick(id), 'data-peek': id }, c && !c.hidden ? fgFace(c) : h('span', { class: 'cardback' }), i >= 0 && q.ordered ? h('em', { text: String(i + 1) }) : null); return b; }));
  const opts = (l, cls) => h('div', { class: 'fg-opts ' + (cls || '') }, l.map(x => Object.assign(h('button', { type: 'button', class: x.sel ? 'sel' : '', onclick: x.go }, x.sym ? symbols(x.sym) : null, h('span', null, symbols(x.text))), { disabled: x.ok === false })));
  const step = (o) => { const num = h('b', { class: 'fg-num' }), set = v => { o.v = Math.max(o.min, Math.min(o.max == null ? 1e6 : o.max, v)); num.textContent = String(o.v); dn.disabled = o.v <= o.min; up.disabled = o.max != null && o.v >= o.max; if (o.on) o.on(); }, dn = h('button', { type: 'button', class: 'amt-btn', text: '−', 'aria-label': 'One less', onclick: () => set(o.v - 1) }), up = h('button', { type: 'button', class: 'amt-btn', text: '+', 'aria-label': 'One more', onclick: () => set(o.v + 1) }); set(o.v); o.set = set; return h('div', { class: 'amt-step' }, dn, num, up); };
  const done = (t, fn) => h('div', { class: 'fg-pf' }, fgBtn(t || 'Done', fn, 'primary'));
  if (q.type === 'chooseCards') {
    const tog = id => { const i = FG.sel.indexOf(id); if (i >= 0) FG.sel.splice(i, 1); else { if (q.max === 1) FG.sel = []; if (FG.sel.length < q.max) FG.sel.push(id); } fgAskPanel(); fgBar(); fgMarks(); };
    const table = q.from.every(id => fgOnTable({ obj: id })) && !q.ordered; if (table) return fgPanel(null);   // they're on the table: click them there
    const f = done(q.min === 0 && !FG.sel.length ? 'None' : 'Done', () => fgAnswer(FG.sel.slice())); f.firstChild.disabled = FG.sel.length < q.min || FG.sel.length > q.max;
    return fgPanel([head(src + low(q.title), [q.detail, q.ordered && q.max > 1 ? 'The numbers show the order.' : ''].filter(Boolean).join('. ')), cards(q.from, FG.sel, tog), f]);
  }
  if ((q.type === 'chooseTargets' || q.type === 'chooseNewTargets') && !q.options.every(fgOnTable)) { const ids = q.options.filter(r => r.obj != null).map(r => r.obj); return fgPanel([head(src + low(q.title), ''), cards(ids, FG.sel.map(r => r.obj), id => fgTarget({ obj: id }))]); }
  if (q.type === 'chooseModes') { const tog = i => { const k = FG.sel.indexOf(i); if (k >= 0) FG.sel.splice(k, 1); else if (FG.sel.length < (q.max || q.count)) FG.sel.push(i); else if ((q.max || q.count) === 1) FG.sel = [i]; if (q.count === 1 && (q.max || 1) === 1) return fgAnswer(FG.sel.slice()); fgAskPanel(); };
    const f = done('Done', () => fgAnswer(FG.sel.slice().sort((a, b) => a - b))); f.firstChild.disabled = FG.sel.length < q.count; return fgPanel([head(src + low(q.title), ''), opts(q.modes.map(m => ({ text: m.text, ok: m.ok, sel: FG.sel.includes(m.i), go: () => tog(m.i) }))), q.count === 1 && (q.max || 1) === 1 ? h('span') : f]); }
  if (q.type === 'chooseColor') { const N = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green', C: 'Colorless' }; return fgPanel([head(src + low(q.title), q.detail), opts(q.options.map(c => ({ sym: '{' + c + '}', text: ' ' + (N[c] || c), go: () => fgAnswer(c) })), 'row')]); }
  if (q.type === 'chooseOption') return fgPanel([head(src + low(q.title), q.detail), opts(q.options.map(c => ({ text: typeof c === 'string' ? fgCap(c) : c && c.name ? c.name : JSON.stringify(c), go: () => fgAnswer(c) })))]);
  if (q.type === 'chooseCost' || q.type === 'chooseReplacement') return fgPanel([head(src + low(q.title), q.detail), opts(q.choices.map(c => ({ text: c.text, ok: c.ok, go: () => fgAnswer(c.i) })))]);
  if (q.type === 'chooseDefender') return fgPanel([head(src + low(q.title), q.detail), opts(q.places.map(p => ({ text: fgCap(p.text), go: () => fgAnswer(p.ref) })))]);
  if (q.type === 'chooseX' || q.type === 'chooseNumber') { const o = { v: q.type === 'chooseX' ? q.most || 0 : q.min || 0, min: q.min || 0, max: q.type === 'chooseX' ? q.most : q.max }; return fgPanel([head(src + low(q.title), q.type === 'chooseX' && q.most != null ? 'You can pay for up to ' + q.most + '.' : q.detail), step(o), done('Done', () => fgAnswer(o.v))]); }
  if (q.type === 'divide' || q.type === 'assignCombatDamage') {
    const cb = q.type !== 'divide', st = q.shares.map((x, i) => ({ v: cb ? ((q.start || []).find(y => fgSame(y.ref, x.ref)) || { n: 0 }).n : i ? 1 : q.n - q.shares.length + 1, min: cb ? 0 : 1, max: q.n })), left = h('div', { class: 'amt-line' }), f = done('Done', () => fgAnswer(q.shares.map((x, i) => ({ ref: x.ref, n: st[i].v })).filter(x => x.n)));
    const sum = () => { const n = q.n - st.reduce((a, x) => a + x.v, 0); left.textContent = n ? (n > 0 ? n + ' left to give' : -n + ' too many') : 'All ' + q.n + ' given'; f.firstChild.disabled = !!n; }; const rows = q.shares.map((x, i) => h('div', { class: 'fg-share' }, h('span', { text: x.text }), x.lethal != null ? h('i', { class: 'muted', text: 'lethal: ' + x.lethal }) : null, step(st[i]))); st.forEach(x => { x.on = sum; }); sum(); return fgPanel([head(src + low(q.title), q.detail), ...rows, left, f]);
  }
  if (q.type === 'orderTriggers') { const left = q.names.map((n, i) => i).filter(i => !FG.sel.includes(i)); if (!left.length) return fgAnswer(FG.sel.slice().reverse());   // the last one put on the stack happens first
    return fgPanel([head('Which happens first?', 'They all trigger at once. Choose them in the order they should happen.'), FG.sel.length ? h('p', { class: 'muted', text: FG.sel.map((i, k) => k + 1 + '. ' + q.names[i]).join('   ') }) : h('span'), opts(left.map(i => ({ text: q.names[i], go: () => { FG.sel.push(i); if (left.length === 2) FG.sel.push(left.find(x => x !== i)); fgAskPanel(); } })))]); }
  if (q.type === 'chooseName') { const inp = h('input', { type: 'text', placeholder: 'Card name', 'aria-label': 'Card name', list: 'fgNames' }), go = () => { const c = resolve(inp.value.trim()); if (!c) return fgFlash('No card is called “' + inp.value.trim() + '”.'); fgAnswer(c.name); }; const all = [...new Set([].concat(...FG.o.setup.seats.map(x => x.deck)))].sort(); inp.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
    return fgPanel([head(src + low(q.title), q.detail), inp, h('datalist', { id: 'fgNames' }, all.map(n => h('option', { value: n }))), done('Name it', go)]); }
  return fgPanel(null);
}

// ---- clicks
function fgClicked(e) {
  if (!FG || !FG.s || FG.held) { if (FG) FG.held = false; return; } const t = e.target.closest('.fgc'), w = !t && e.target.closest('.fg-who'); if (!t && !w) { if (!e.target.closest('.fg-peek, .fg-pop')) fgPop(null); return; }
  const q = FG.asks ? FG.s.ask : null, id = t ? +t.dataset.id : null, r = t ? { obj: id } : { player: +w.dataset.player }; fgPop(null);
  if (!q) { if (t) fgPeek(id, true); return; }
  if (q.type === 'priority' && t) { const l = q.actions.filter(a => a.id === id && a.ok), real = l.filter(a => !a.mana); if (!l.length) { const no = q.actions.filter(a => a.id === id); if (no.length) fgFlash('You can’t pay for that now.'); return fgPeek(id, true); } if (real.length === 1 && l.length === 1) return fgAnswer(real[0].do); return fgPop(t, l); }
  if (q.type === 'chooseTargets' || q.type === 'chooseNewTargets') { if (q.options.some(o => fgSame(o, r))) return fgTarget(r); return t && fgPeek(id, true); }
  if (q.type === 'chooseCards' && t && q.from.includes(id)) { const i = FG.sel.indexOf(id); if (i >= 0) FG.sel.splice(i, 1); else { if (q.max === 1) FG.sel = []; if (FG.sel.length < q.max) FG.sel.push(id); } fgAskPanel(); fgBar(); return fgMarks(); }
  if (q.type === 'declareAttackers') { const pl = q.places.find(p => fgSame(p.ref, r)); if (pl && q.places.length > 1) { FG.ref = pl.ref; fgBar(); return fgMarks(); } if (t && q.options.includes(id)) { const i = FG.sel.findIndex(a => a.id === id); if (i >= 0) FG.sel.splice(i, 1); else FG.sel.push({ id, defender: FG.ref || q.places[0].ref }); fgBar(); return fgMarks(); } }
  if (q.type === 'declareBlockers' && t) { if (q.options.includes(id)) { const i = FG.sel.findIndex(b => b.id === id); if (i >= 0) { FG.sel.splice(i, 1); FG.ref = null; } else FG.ref = FG.ref === id ? null : id; if (FG.ref && q.attackers.length === 1) { FG.sel.push({ id: FG.ref, blocks: q.attackers[0] }); FG.ref = null; } fgBar(); return fgMarks(); } if (q.attackers.includes(id) && FG.ref) { FG.sel.push({ id: FG.ref, blocks: id }); FG.ref = null; fgBar(); return fgMarks(); } }
  if (t) fgPeek(id, true);
}
function fgTarget(r) {
  const q = FG.s.ask; if (q.min === 1 && q.max === 1) return fgAnswer([r]); const i = FG.sel.findIndex(x => fgSame(x, r)); if (i >= 0) FG.sel.splice(i, 1); else if (FG.sel.length < q.max) FG.sel.push(r); if (FG.sel.length === q.max && q.min === q.max) return fgAnswer(FG.sel.slice()); fgAskPanel(); fgBar(); fgMarks();
}
// The little menu of a card with more than one thing to do.
function fgPop(t, acts) {
  const old = $('#fg .fg-pop'); if (old) old.remove(); if (!t) return; const b = t.getBoundingClientRect(), base = $('#fg').getBoundingClientRect();
  const p = h('div', { class: 'fg-pop', role: 'menu' }, h('b', { text: FG.s.cards[+t.dataset.id].name }), acts.map(a => h('button', { type: 'button', role: 'menuitem', onclick: e => { e.stopPropagation(); fgPop(null); fgAnswer(a.do); } }, symbols(a.text)))); $('#fg').append(p);
  const w = p.offsetWidth, hh = p.offsetHeight; p.style.left = Math.max(8, Math.min(base.width - w - 8, b.left - base.left + b.width / 2 - w / 2)) + 'px'; p.style.top = (b.top - base.top - hh - 8 > 8 ? b.top - base.top - hh - 8 : Math.min(base.height - hh - 8, b.bottom - base.top + 8)) + 'px'; const f = p.querySelector('button'); if (f) f.focus();
}
function fgOver(e) { if (e.pointerType === 'touch') return; const t = e.target.closest('.fgc, [data-peek]'); if (t) fgPeek(+(t.dataset.id || t.dataset.peek)); }
function fgTilt(e) { if (e.pointerType === 'touch' || reducedMotion()) return; const t = e.target.closest('.fgc'); if (FG.lean && FG.lean !== t) { FG.lean.style.removeProperty('--rx'); FG.lean.style.removeProperty('--ry'); } FG.lean = t; if (!t || t.classList.contains('tapped')) return; const b = t.getBoundingClientRect(); t.style.setProperty('--ry', ((e.clientX - b.left) / b.width - .5) * 16 + 'deg'); t.style.setProperty('--rx', (.5 - (e.clientY - b.top) / b.height) * 12 + 'deg'); }
function fgHold(el) {   // press and hold shows the card large on a touch screen
  let t = null, x = 0, y = 0; const stop = () => { clearTimeout(t); t = null; };
  el.addEventListener('pointerdown', e => { if (FG) FG.held = false; if (e.pointerType !== 'touch') return; const c = e.target.closest('.fgc, [data-peek]'); if (!c) return; x = e.clientX; y = e.clientY; stop(); t = setTimeout(() => { if (!FG) return; FG.held = true; fgBig(+(c.dataset.id || c.dataset.peek)); }, 420); });
  el.addEventListener('pointermove', e => { if (t && Math.hypot(e.clientX - x, e.clientY - y) > 10) stop(); }); el.addEventListener('pointerup', stop); el.addEventListener('pointercancel', stop);
}
// What a card is now, in words
function fgAbout(c) {
  const kw = (c.keywords || []).filter(k => !new RegExp('\\b' + k + '\\b', 'i').test(c.text || '')), cn = Object.entries(c.counters || {}).filter(x => x[1] > 0 && x[0] !== 'loyalty'), host = c.attachedTo != null && FG.s.cards[c.attachedTo];
  return [h('div', { class: 'fg-an' }, h('b', { text: c.name }), h('span', null, symbols(fgCost(c.cost)))), h('div', { class: 'fg-at', text: c.typeLine || 'Ability' }), h('p', { class: 'fg-ax' }, symbols((c.said || c.text || '').replace(/\n/g, '\n\n'))), kw.length ? h('div', { class: 'fg-kw', text: 'Also has: ' + kw.join(', ') }) : null,
    h('div', { class: 'fg-now' }, c.ptText ? h('b', { text: c.ptText }) : null, c.loyalty != null ? h('b', { text: 'Loyalty ' + c.loyalty }) : null, c.damage ? h('span', { text: c.damage + ' damage' }) : null, cn.map(([k, n]) => h('span', { text: n + ' ' + k + ' counter' + (n > 1 ? 's' : '') })), host ? h('span', { text: 'On ' + host.name }) : null, c.chosen ? h('span', { text: 'Chosen: ' + c.chosen }) : null)].filter(Boolean);
}
function fgPeek(id) { const el = $('#fg .fg-peek'); if (!el) return; const c = id != null && FG.s.cards[id]; if (!c || c.hidden) { if (id == null && !el.childElementCount) el.append(h('p', { class: 'muted', text: matchMedia('(pointer: coarse)').matches ? 'Tap a card to see it here, or hold it to see it large.' : 'Point at a card to see it here.' })); return; } FG.peek = id; el.replaceChildren(h('div', { class: 'fg-pkim' }, fgFace(c)), h('div', { class: 'fg-pkt' }, fgAbout(c))); }
function fgBig(id) { const c = FG.s.cards[id]; if (!c || c.hidden) return; const m = modal(c.name, { width: 520 }); m.el.classList.add('fg-bigm'); m.body.append(h('div', { class: 'fg-big' }, h('div', { class: 'fg-pkim' }, fgFace(c)), h('div', { class: 'fg-pkt' }, fgAbout(c)))); }
function fgPile(p, t, ids) {
  const m = modal(`${p.me ? 'Your' : p.name + '’s'} ${t.toLowerCase()}`, { width: 720 }), s = FG.s, q = FG.asks && s.ask.type === 'priority' ? s.ask : null; if (!ids.length) m.body.append(h('p', { class: 'muted', text: 'Empty.' }));
  m.body.append(h('div', { class: 'fg-cards' }, ids.slice().reverse().map(id => { const c = s.cards[id], a = q ? q.actions.filter(x => x.id === id && x.ok && !x.mana) : []; return h('div', { class: 'fg-pcol' }, h('button', { type: 'button', class: 'fg-pk' + (a.length ? ' can' : ''), 'aria-label': c.name, onclick: () => fgBig(id) }, fgFace(c)), a.map(x => fgBtn(x.text.length > 40 ? 'Use it' : x.text, () => { m.close(); fgAnswer(x.do); }, 'primary small', x.text))); })));
}
function fgStop(side, k) { const st = { mine: FG.how.stops.mine.slice(), theirs: FG.how.stops.theirs.slice() }, i = st[side].indexOf(k); if (i >= 0) st[side].splice(i, 1); else st[side].push(k); FG.how = Object.assign({}, FG.how, { stops: st }); lsSet(FG_PREF, Object.assign({}, lsGet(FG_PREF, {}), { stops: st })); fgEngine().send({ t: 'how', how: FG.how }); fgDraw(); }
function fgKey(e) {
  if (!FG || document.querySelector('#modalRoot .backdrop')) return; const inp = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName); if (inp) { e.stopPropagation(); return; }
  if (e.key === ' ' || (e.key === 'Enter' && !e.target.closest('button'))) { e.preventDefault(); e.stopPropagation(); if (e.repeat) return; const b = document.querySelector('#fg .fg-panel:not([hidden]) .fg-pf .primary') || document.querySelector('#fg .fg-bar .primary'); if (b && !b.disabled) b.click(); }
  else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if ($('#fg .fg-pop')) fgPop(null); else if (FG.sel.length || FG.ref) { FG.sel = []; FG.ref = null; fgDraw(); } else fgMenu(); } else if (e.key !== 'Tab' && e.key !== 'Enter') e.stopPropagation();
}
function fgMenu() {
  const m = modal('Full game', { width: 420 }), line = (t, fn, cls) => h('button', { type: 'button', class: 'fg-mline ' + (cls || ''), text: t, onclick: fn });
  m.body.append(line('Back to the game', () => m.close(), 'primary'), line('Computer’s speed: ' + (FG.speed === 'fast' ? 'fast' : 'normal'), e => { FG.speed = FG.speed === 'fast' ? 'normal' : 'fast'; lsSet(FG_PREF, Object.assign({}, lsGet(FG_PREF, {}), { speed: FG.speed })); e.target.textContent = 'Computer’s speed: ' + FG.speed; }), line('How the stops work', () => { m.close(); fgHelp(); }),
    line(FG.s && !FG.s.over ? 'Save and leave' : 'Leave', () => { m.close(); fgClose(); }), FG.s && !FG.s.over ? line('Concede', () => { m.close(); const c = modal('Concede this game?', { width: 380 }); c.foot.append(h('button', { text: 'Keep playing', onclick: () => c.close() }), h('button', { class: 'danger', text: 'Concede', onclick: () => { c.close(); clearTimeout(FG.t); fgEngine().send({ t: 'concede' }); } })); }, 'danger') : null);
}
function fgHelp() {
  const m = modal('How the stops work', { width: 520 }); m.body.append(h('p', { text: 'The game stops for you when there is something to decide: your main phase, attacks, blocks, and whenever an opponent’s spell or ability is waiting and you have something you can pay for.' }), h('p', { text: 'It passes for you when you can’t do anything. To always stop at a step, click its name at the top; a dot marks it. Your turns and your opponents’ turns have their own stops.' }),
    h('p', { text: 'Lands are tapped for you when you pay for something. To choose the mana yourself, click your lands first.' }), h('p', { class: 'muted', text: 'Space presses the main button. Right-click a card, or press and hold it on a phone, to see it large.' }));
}
function fgOver2() {
  if (!FG || !FG.s || !FG.s.over || document.querySelector('.fg-end')) return; const s = FG.s, won = s.winner === s.seat, m = modal(s.winner == null ? 'A draw' : won ? 'You win!' : s.players[s.winner].name + ' wins', { width: 420 }); m.el.classList.add('fg-end'); sfx(won ? 'win' : 'resolve', true); const why = FG.log.filter(l => / the game \(/.test(l.text)).slice(-3).map(l => l.text + '.');
  m.body.append(...why.map(t => h('p', { text: t })), h('p', { class: 'muted', text: 'Turn ' + s.turn.n + '. ' + s.players.map(p => p.name + ': ' + p.life + ' life').join(', ') + '.' })); const own = FG.o.own; m.foot.append(h('button', { text: 'Look at the table', onclick: () => m.close() }), h('button', { text: 'Leave', onclick: () => { m.close(); fgClose(); } }), h('button', { class: 'primary', text: 'Play again', onclick: () => { m.close(); fgClose(); openFullGame(own); } }));
}
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('#btnFullGame'); if (!b) return; toggleGameMenu(false); openFullGame(currentDeckName()); });
