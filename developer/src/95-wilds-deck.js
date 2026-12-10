// ---- v0.99.140 The Deck screen of the side game (the owner's request, 9 December 2026: "a tab at the top of the RPG screen that lets me edit my
// deck, showing the cards in the deck and the cards in colour order to add"). The Deck tab is on the bar at the top of the town, the Wilds and the
// Open World (and C on the keyboard, Y on a controller, on the Open World map).
//  - Two lists side by side (one above the other on an upright phone): your deck, by mana cost, and every RPG card you own, in colour order
//    (white, blue, black, red, green, two colours, colourless). Press a card on the right to put a copy in; press one on the left to take one out.
//  - Over them: the count, the Open World's deck capacity once the north gate is open, and how many cards there are at each mana cost.
//  - Three decks of the same cards to switch between; "Build it for me" fills the deck with the strongest cards that fit.
//  - Out on the Open World map the deck can be changed until the first card of the expedition is used; after that, at a camp or in town.
const DK_COLS = [['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['M', 'Two colours'], ['C', 'Colourless']];
const dkCol = r => r.col && r.col.length === 1 ? r.col[0] : r.col && r.col.length ? 'M' : 'C';
let dkPick = 'all';   // the colour shown on the right, kept while the game is open
// the tab on the top bar: how many cards are in the deck, marked when it can't fight
function dkTab(lockFn) {
  const n = wildsDeckCards().length, bad = !!wildsDeckShort(n);
  return h('button', { class: 'town-btn dk-tab' + (bad ? ' bad' : ''), title: 'See and change your RPG deck', 'aria-label': `Deck: ${n} cards`, onclick: () => wildsDeckDlg(lockFn ? lockFn() : '') }, 'Deck ', h('span', { class: 'dk-tabn', text: String(n) }));
}
function dkTabs() { const n = wildsDeckCards().length; for (const t of document.querySelectorAll('.dk-tab')) { t.classList.toggle('bad', !!wildsDeckShort(n)); t.setAttribute('aria-label', `Deck: ${n} cards`); t.querySelector('.dk-tabn').textContent = String(n); } }
// why the deck can't be changed right now on the Open World map ('' = it can)
function owDeckLock() { const st = owState(); return Object.values(st.used || {}).some(k => k > 0) || st.dg ? OW_DECK_LOCK : ''; }
// switch to another of the three decks; one that was never used starts as a copy of the deck you are looking at
function wildsDeckSlot(k) {
  const st = wildsState(); if (k === st.slot || !(k >= 0 && k < 3)) return false;
  const next = st.slots[k] || { ...st.deck }; st.slots[st.slot] = { ...st.deck }; st.slot = k; st.deck = next; st.slots[k] = { ...next }; wildsSave(st); return true;
}
// the strongest deck your cards make: the best cards first (by price), with few expensive ones, within the Open World's capacity once it is open
function wildsDeckAuto() {
  const st = wildsState(), cap = owUnlocked() ? owExp(owState()).cap : Infinity, all = [];
  for (const [n, k] of Object.entries(st.own)) { const r = wildsRead(n); if (r.ok) for (let i = 0; i < k; i++) all.push({ n, c: r.cost || 0, v: wildsWorth(n) || 10, cc: owCardCost(n), cr: r.kind === 'creature' }); }
  all.sort((a, b) => b.v - a.v || a.c - b.c || a.n.localeCompare(b.n));
  // at most five cards that cost 5 or more, and eight that cost 4 or more, so the first turns have something to do; at least half creatures
  const fill = size => { const out = []; let cost = 0, late = 0, big = 0, spells = 0; for (const x of all) { if (out.length >= size) break; if ((x.c >= 5 && big >= 5) || (x.c >= 4 && late >= 8) || (!x.cr && spells >= size / 2) || cost + x.cc + (size - out.length - 1) > cap) continue; out.push(x); cost += x.cc; if (x.c >= 5) big++; if (x.c >= 4) late++; if (!x.cr) spells++; } return out; };
  let best = []; for (let size = Math.min(WILDS_DECK_MAX, all.length); size >= WILDS_MIN_DECK && best.length < size; size--) { const t = fill(size); if (t.length > best.length) best = t; if (t.length >= size) break; }
  if (best.length < WILDS_MIN_DECK) { for (const x of all) { if (best.length >= WILDS_MIN_DECK) break; if (!best.includes(x)) best.push(x); } }
  st.deck = {}; for (const x of best) st.deck[x.n] = (st.deck[x.n] || 0) + 1; wildsSave(st); return best.length;
}
function wildsDeckDlg(lock) {
  lock = typeof lock === 'string' ? lock : ''; const root = sgRoot(); if (!root) return null;
  const old = root.querySelector('.town-dlg'); if (old) old.remove();
  const open = owUnlocked(), close = () => dlg.remove();
  const order = n => { const r = wildsRead(n); return [DK_COLS.findIndex(c => c[0] === dkCol(r)), r.cost || 0, n]; }, cmp = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1; return 0; };
  const byCost = n => { const [c, k, nm] = order(n); return [k, c, nm]; };
  const count = h('b', { class: 'wm-count', 'aria-live': 'polite' }), capTxt = h('span', { class: 'dk-captxt' }), bar = h('i'), capBox = h('div', { class: 'dk-cap' }, capTxt, h('div', { class: 'dk-bar' }, bar)), curve = h('div', { class: 'dk-curve', 'aria-hidden': 'true' });
  const inList = h('div', { class: 'dk-list dk-in', role: 'group', 'aria-label': 'In your deck' }), ownList = h('div', { class: 'dk-list dk-own', role: 'group', 'aria-label': 'Your cards' });
  const ownHead = h('b', { class: 'dk-h' }), note = h('p', { class: 'dk-note', text: lock });
  const stars = n => open ? h('span', { class: 'wm-capc', title: 'Deck capacity it takes in the Open World', text: `◆${owCardCost(n)}` }) : null;
  const inRow = n => { const r = wildsRead(n), k = wildsState().deck[n];
    return h('button', { class: 'dk-card wm-row ' + wildsColCls(r), 'data-card': n, title: `${n}: ${wildsCardText(r)}`, 'aria-label': lock ? `${n}, ${k} in the deck` : `${n}, ${k} in the deck. Take one out`, onclick: () => upd(n, -1) },
      h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('span', { class: 'wm-ct' }, h('b', { text: n })), stars(n), h('span', { class: 'wm-n', text: `×${k}` }), lock ? null : h('span', { class: 'dk-sign', 'aria-hidden': 'true', text: '−' })); };
  const ownRow = n => { const st = wildsState(), r = wildsRead(n), have = st.own[n] || 0, inD = st.deck[n] || 0, all = inD >= have, full = wildsDeckCards(st).length >= WILDS_DECK_MAX;
    return h('button', { class: 'dk-card wm-row ' + wildsColCls(r) + (all ? ' all' : ''), 'data-card': n, title: all ? `All of your ${n} are in the deck` : full ? `The deck is full (${WILDS_DECK_MAX})` : `Put a ${n} in the deck`, 'aria-disabled': lock || all || full ? 'true' : 'false', 'aria-label': `${n}: ${wildsCardText(r)}. ${inD} of ${have} in the deck`, onclick: () => upd(n, 1) },
      h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('span', { class: 'wm-ct' }, h('b', { text: n }), h('span', { text: wildsCardText(r) })), stars(n), h('span', { class: 'wm-n', text: `${inD} of ${have}` }), lock ? null : h('span', { class: 'dk-sign', 'aria-hidden': 'true', text: all ? '✓' : '+' })); };
  const chips = h('div', { class: 'ws-chips dk-chips', role: 'group', 'aria-label': 'Colours' });
  const slots = h('div', { class: 'dk-slots', role: 'group', 'aria-label': 'Which deck' });
  const draw = () => {
    const st = wildsState(), names = Object.keys(st.deck).sort((a, b) => cmp(byCost(a), byCost(b))), own = Object.keys(st.own).sort((a, b) => cmp(order(a), order(b))), n = wildsDeckCards(st).length, why = wildsDeckShort(n), keep = [inList.scrollTop, ownList.scrollTop];
    const cre = names.reduce((a, x) => a + (wildsRead(x).kind === 'creature' ? st.deck[x] : 0), 0);
    count.textContent = `In your deck: ${n} of at most ${WILDS_DECK_MAX} cards (${cre} creatures, ${n - cre} spells)` + (n < WILDS_MIN_DECK ? `. A deck needs ${WILDS_MIN_DECK} to fight` : ''); count.classList.toggle('bad', !!why);
    capBox.hidden = !open; if (open) { const e = owExp(owState()), over = e.cost > e.cap; capTxt.textContent = `◆ Open World capacity ${e.cost} of ${e.cap} (level ${e.L})${over ? ': too much, take some cards out' : ''}`; bar.style.width = Math.min(100, e.cost / e.cap * 100) + '%'; capBox.classList.toggle('bad', over); }
    const per = [0, 0, 0, 0, 0, 0, 0]; for (const x of names) per[Math.min(6, wildsRead(x).cost || 0)] += st.deck[x]; const top = Math.max(1, ...per);
    curve.replaceChildren(...per.map((k, i) => h('span', { title: `${k} card${k === 1 ? '' : 's'} with mana cost ${i}${i === 6 ? ' or more' : ''}` }, h('em', { text: k ? String(k) : '' }), h('i', { style: `height:${Math.round(k / top * 26)}px` }), h('u', { text: i === 6 ? '6+' : String(i) }))));
    inList.replaceChildren(...(names.length ? names.map(inRow) : [h('p', { class: 'dk-empty', text: 'Nothing yet. Press a card in your cards to put it in.' })]));
    const shown = own.filter(x => dkPick === 'all' || dkCol(wildsRead(x)) === dkPick), out = [];
    for (const [c, label] of DK_COLS) { const L = shown.filter(x => dkCol(wildsRead(x)) === c); if (L.length) out.push(h('div', { class: 'dk-colh c-' + c, text: label }), ...L.map(ownRow)); }
    ownList.replaceChildren(...(out.length ? out : [h('p', { class: 'dk-empty', text: 'You have no cards of this colour. The Card Shop in town sells them.' })]));
    ownHead.textContent = `Your cards (${own.reduce((a, x) => a + st.own[x], 0)})`;
    chips.replaceChildren(...[['all', 'All'], ...DK_COLS.filter(([c]) => own.some(x => dkCol(wildsRead(x)) === c))].map(([k, label]) => h('button', { class: 'town-btn ws-chip' + (k === dkPick ? ' on' : ''), 'data-col': k, 'aria-pressed': k === dkPick ? 'true' : 'false', text: label, onclick: () => { dkPick = k; draw(); const b = chips.querySelector(`[data-col="${k}"]`); if (b) b.focus(); ownList.scrollTop = 0; } })));
    slots.replaceChildren(...[0, 1, 2].map(k => h('button', { class: 'town-btn ws-chip' + (k === st.slot ? ' on' : ''), 'data-slot': String(k), 'aria-pressed': k === st.slot ? 'true' : 'false', disabled: !!lock, text: `Deck ${k + 1}`, title: st.slots[k] || k === st.slot ? '' : 'A new deck: it starts as a copy of this one', onclick: () => { wildsDeckSlot(k); after(); const b = slots.querySelector(`[data-slot="${k}"]`); if (b) b.focus(); } })));
    [inList.scrollTop, ownList.scrollTop] = keep;
  };
  const after = () => { draw(); const m = document.getElementById('wmDeck'); if (m) m.textContent = wildsDeckLine(wildsState()); dkTabs(); if (document.querySelector('#wildsRoot[data-ow]')) try { owHud(); } catch (e) { /* no world */ } };
  const upd = (n, d) => {
    if (lock) { note.classList.remove('flash'); void note.offsetWidth; note.classList.add('flash'); return; }
    const list = d > 0 ? ownList : inList, at = [...list.querySelectorAll('.dk-card')].findIndex(b => b.dataset.card === n);
    if (!wildsDeckSet(n, d)) return; after();
    const rows = [...list.querySelectorAll('.dk-card')], b = rows.find(x => x.dataset.card === n) || rows[Math.min(at, rows.length - 1)] || ownList.querySelector('.dk-card'); if (b) b.focus({ preventScroll: true });
  };
  const dlg = h('div', { class: 'town-dlg dk-dlg' + (lock ? ' locked' : ''), role: 'dialog', 'aria-label': 'Your RPG deck' }, h('div', { class: 'town-box dk-box' },
    h('div', { class: 'dk-top' }, h('b', { class: 'dk-title', text: 'Your RPG deck' }), slots,
      lock ? null : h('button', { class: 'town-btn dk-auto', text: 'Build it for me', title: 'Fill the deck with the strongest of your cards that fit', onclick: () => { wildsDeckAuto(); after(); } }),
      h('button', { class: 'town-btn primary dk-done', text: 'Done', onclick: close })),
    h('div', { class: 'dk-sum' }, h('div', { class: 'dk-nums' }, count, capBox, note), curve),
    h('div', { class: 'dk-cols' }, h('section', { class: 'dk-pane' }, h('b', { class: 'dk-h', text: 'In your deck' }), inList), h('section', { class: 'dk-pane' }, ownHead, chips, ownList)),
    h('p', { class: 'dk-foot', text: `Press a card to ${lock ? 'read it' : 'move one copy'}. ${WILDS_MIN_DECK} to ${WILDS_DECK_MAX} cards, up to ${WILDS_MAX_COPIES} of each (the Power Nine: 1). No lands: your mana grows by itself. Buy more at the Card Shop in town.` })));
  draw(); root.append(dlg); setTimeout(() => { const f = (lock ? null : ownList.querySelector('.dk-card[aria-disabled="false"]')) || dlg.querySelector('.dk-done'); if (f) f.focus({ preventScroll: true }); }, 30);
  return dlg;
}
