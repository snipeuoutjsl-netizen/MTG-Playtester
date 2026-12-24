// ---- v0.99.99 The Library, redesigned: a clean screen instead of the 3D room.
// A top bar (title, tools, settings), a sidebar with your collection (add a deck, all decks / favourites, Standard / Commander,
// recently opened, every deck with its colours) and the selected deck's page: its profile, mana curve, featured cards, the
// librarian's notes and everything you can do with it. (v0.99.112 the old 3D room has been removed.)
const LIB_FAV_KEY = 'mtgpt.favDecks', LIB_RECENT_KEY = 'mtgpt.recentDecks';
let libSel = null, libFilter = 'all', libQuery = '';
function libFavs() { return lsGet(LIB_FAV_KEY, []) || []; }
function libToggleFav(n) { const f = libFavs(), i = f.indexOf(n); if (i >= 0) f.splice(i, 1); else f.push(n); lsSet(LIB_FAV_KEY, f); }
function libRecent() { return (lsGet(LIB_RECENT_KEY, []) || []).filter(n => loadDecks()[n]); }
function libTouch(n) { if (!n) return; const r = (lsGet(LIB_RECENT_KEY, []) || []).filter(x => x !== n); r.unshift(n); lsSet(LIB_RECENT_KEY, r.slice(0, 8)); }
const LIB_COLN = { W: 'White', U: 'Blue', B: 'Black', R: 'Red', G: 'Green' };
function libColorName(cols) { if (!cols.length) return 'Colorless'; if (cols.length === 1) return 'Mono ' + LIB_COLN[cols[0]]; if (cols.length >= 4) return cols.length === 5 ? 'Five color' : 'Four color';
  const g = { 'WU': 'Azorius', 'UB': 'Dimir', 'BR': 'Rakdos', 'RG': 'Gruul', 'WG': 'Selesnya', 'WB': 'Orzhov', 'UR': 'Izzet', 'BG': 'Golgari', 'WR': 'Boros', 'UG': 'Simic',
    'WUB': 'Esper', 'UBR': 'Grixis', 'BRG': 'Jund', 'WRG': 'Naya', 'WUG': 'Bant', 'WBG': 'Abzan', 'WUR': 'Jeskai', 'UBG': 'Sultai', 'WBR': 'Mardu', 'URG': 'Temur' };
  const k = 'WUBRG'.split('').filter(c => cols.includes(c)).join(''); return g[k] || cols.join('');
}
function libPips(cols, cls) { return h('span', { class: 'lib-pips ' + (cls || '') }, (cols.length ? cols : ['C']).map(c => h('i', { class: 'lib-pip', style: `background:${c === 'C' ? '#b9b0a0' : WUBRG_COL['WUBRG'.indexOf(c)]}`, title: LIB_COLN[c] || 'Colorless' }))); }
function libAgo(t) { if (!t) return null; const d = Math.max(0, Math.round((Date.now() - t) / 86400000)); return d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`; }
function drawLibraryScreen(el) {
  try { const n = packBackPay(); if (n) setTimeout(() => toast('Packs for your solved puzzles', `You had solved ${n} puzzle${n === 1 ? '' : 's'} before packs existed: ${n} pack${n === 1 ? ' was' : 's were'} added. Open them from Packs.`), 600); } catch (e) {}   // v0.99.108
  const decks = loadDecks(), mode = gameMode(), inMode = decksInMode(decks, mode).sort((x, y) => x.localeCompare(y)), favs = libFavs(), cur = currentDeckName();
  if (libSel && (!decks[libSel] || !inMode.includes(libSel))) libSel = null;   // v0.99.108 no deck picked = the shelf of deck boxes
  const shown = inMode.filter(n => (libFilter !== 'fav' || favs.includes(n)) && (!libQuery || n.toLowerCase().includes(libQuery.toLowerCase())));
  const inGame = !!(state && state.deckName), redraw = () => drawLibraryScreen(el);
  el.classList.remove('v2', 'v3', 'portrait'); el.classList.add('lib2');
  const btn = (text, fn, cls, title) => h('button', { class: 'lib-btn ' + (cls || ''), text, title: title || '', onclick: fn });
  // top bar
  const helpMenu = () => { const m = modal('Help', { width: 380 }); m.el.classList.add('lib-menu');
    for (const [t, fn] of [['Rules & help', () => openWelcome()], ['How cards are read', () => { try { $('#btnReading').click(); } catch (e) {} }], [`What’s new (v${APP_VERSION})`, () => { try { $('#btnVersion').click(); } catch (e) {} }], ['Accessibility', () => { openSettings(); setTimeout(() => { const b = document.querySelector('.settabbtn[data-k=a11y]'); if (b) b.click(); }, 30); }], ['Goldfish table report', () => openDeckScanReport()]])
      m.body.append(h('button', { class: 'lib-menu-row', text: t, onclick: () => { m.close(); fn(); } })); };
  const top = h('header', { class: 'lib-top' },
    h('div', { class: 'lib-brand' }, (() => { const x = h('span', { class: 'lib-logo', 'aria-hidden': 'true' }); x.innerHTML = HALL_LOGO; return x; })(),
      h('span', { class: 'lib-title', text: 'Library of Alexandria' }), h('span', { class: 'lib-sub', text: 'Goldfishing archive' })),
    h('nav', { class: 'lib-nav', 'aria-label': 'Library tools' },
      (() => { const n = packsToOpen(); const b = btn('Packs', () => openPackScreen(), 'link lib-packs', n ? `You have ${n} pack${n === 1 ? '' : 's'} to open` : 'Open packs you earned by winning games and solving puzzles'); if (n) b.append(h('i', { class: 'lib-badge', text: String(n) })); return b; })(),   // v0.99.106
      btn('Town', () => openTown(), 'link lib-town', 'Alexandria Town: walk to the Card Shop, spend the coins you earn on packs'),   // v0.99.125
      btn('Life tracker', () => openLifeTracker(), 'link lib-life', 'Life totals, dice, coin and tokens for games with real cards'),   // v0.99.122
      btn('Puzzles', () => openPuzzles(), 'link', 'Win-this-turn puzzles, and moments saved from your games'),
      btn('Hand lab', () => openHandLab(libSel || cur), 'link', 'Draw thousands of opening hands for a deck'),
      btn('Wishlist', () => openWishlist(), 'link', 'Cards you want, with the art you want'),
      btn('Help', helpMenu, 'link'),
      btn('Settings', () => openSettings(), 'link'),
      libUpdateBtn(),   // v0.99.103 always: the version (click to check) or "Update to v…"
      inGame ? btn('Back to the table', () => closeHall(true), 'ghost lib-close', 'Return to the game in progress (Esc)') : null));
  // sidebar
  const modeTab = (k, lab, n) => h('button', { class: 'lib-side-row' + (mode === k ? ' on' : ''), onclick: () => { if (mode === k) return; setGameMode(k); libSel = null; const first = decksInMode(loadDecks(), k).sort((x, y) => x.localeCompare(y))[0]; lsSet('mtgpt.current', first || ''); refreshDeckSelect(); redraw(); } }, h('span', { text: lab }), h('em', { text: String(n) }));
  const deckRow = n => { let cols = []; try { cols = deckColorsOf(parseDeck(decks[n].text)); } catch (e) { cols = []; }
    return h('button', { class: 'lib-deck-row' + (n === libSel ? ' on' : '') + (n === cur ? ' cur' : ''), title: n, onclick: () => { libSel = n; if (libFilter === 'collection') libFilter = 'all'; redraw(); } }, libPips(cols, 'sm'), h('span', { class: 'lib-deck-nm', text: n }), favs.includes(n) ? h('i', { class: 'lib-star', text: '★' }) : null); };
  const recent = libRecent().filter(n => inMode.includes(n)).slice(0, 3);
  const search = h('input', { class: 'lib-search', type: 'search', placeholder: `Search ${inMode.length} deck${inMode.length === 1 ? '' : 's'}`, value: libQuery, 'aria-label': 'Search your decks' });
  search.addEventListener('input', () => { libQuery = search.value; const list = el.querySelector('.lib-decklist'); if (list) { const sh = inMode.filter(n => (libFilter !== 'fav' || favs.includes(n)) && (!libQuery || n.toLowerCase().includes(libQuery.toLowerCase()))); list.replaceChildren(...(sh.length ? sh.map(deckRow) : [h('div', { class: 'lib-empty-s', text: 'No deck matches.' })])); } });
  const startChk = h('label', { class: 'lib-chk' }, h('input', { type: 'checkbox', checked: lsGet(HALL_KEY, true) !== false, onchange: e => lsSet(HALL_KEY, e.target.checked) }), h('span', { text: 'Open the Library when the app starts' }));
  const side = h('aside', { class: 'lib-side', 'aria-label': 'Your collection' },
    h('div', { class: 'lib-cap', text: 'Your collection' }),
    btn('＋  Add a deck', () => openDeckEditor(mode === 'commander' ? { blank: true, text: 'Commander\n1 \n\nDeck\n' } : { blank: true }), 'add', 'Paste a list or load a file'),
    h('button', { class: 'lib-side-row' + (libFilter === 'all' ? ' on' : ''), onclick: () => { libFilter = 'all'; libSel = null; redraw(); } }, h('span', { text: '◈  All decks' }), h('em', { text: String(inMode.length) })),
    h('button', { class: 'lib-side-row' + (libFilter === 'fav' ? ' on' : ''), onclick: () => { libFilter = 'fav'; libSel = null; redraw(); } }, h('span', { text: '★  Favorites' }), h('em', { text: String(inMode.filter(n => favs.includes(n)).length) })),
    h('button', { class: 'lib-side-row lib-coll-row' + (libFilter === 'collection' ? ' on' : ''), onclick: () => { libFilter = 'collection'; redraw(); } }, h('span', { text: '▣  Archive' }), h('em', { text: String(new Set([...deckCardIndex().keys(), ...Object.values(collState().cards).map(e => e.n)]).size) })),   // v0.99.106 every card in your decks and from packs
    FEATURES.commander ? h('div', { class: 'lib-cap', text: 'Formats' }) : null,
    FEATURES.commander ? modeTab('standard', '◌  Decks', decksInMode(decks, 'standard').length) : null,
    FEATURES.commander ? modeTab('commander', '◌  Commander', decksInMode(decks, 'commander').length) : null,
    h('div', { class: 'lib-cap', text: libFilter === 'fav' ? 'Favorites' : 'Decks' }), search,
    h('div', { class: 'lib-decklist' }, ...(shown.length ? shown.map(deckRow) : [h('div', { class: 'lib-empty-s', text: inMode.length ? (libFilter === 'fav' ? 'No favorites yet: star a deck on its page.' : 'No deck matches.') : 'No decks yet.' })])),
    h('div', { class: 'lib-local' }, h('b', { text: 'Local library' }), h('span', { text: `${Object.keys(decks).length} deck${Object.keys(decks).length === 1 ? '' : 's'} · ${archiveLine().replace(/^The Archive holds /, 'card data: ').replace(/\.$/, '')}` }), startChk,
      h('button', { class: 'lib-btn link small lib-backup', type: 'button', text: lsGet('mtgpt.lastBackup', 0) ? 'Backup and restore' : 'Back up your library', title: 'Save your decks, Archive, packs and settings to one file, or restore them', onclick: () => openBackupWindow() }), h('button', { class: 'lib-btn link small lib-backup', type: 'button', text: 'Goldfish table report', title: 'Read every card in every deck and list what the app does not fully handle: copy it into a chat or save it as a file', onclick: () => openDeckScanReport() })));   // v0.99.109
  // main: the selected deck
  const main = h('main', { class: 'lib-main' });
  if (libFilter === 'collection') main.append(...collectionPage(redraw).filter(Boolean));   // v0.99.106
  else if (!libSel && inMode.length) main.append(...libShelf(libFilter === 'fav' ? inMode.filter(n => favs.includes(n)) : inMode, { cur, favs, decks, mode, inGame, fav: libFilter === 'fav', pick: n => { libSel = n; redraw(); } }));   // v0.99.108
  else if (!libSel) {
    main.append(h('div', { class: 'lib-emptystate' }, h('div', { class: 'lib-crumb', text: mode === 'commander' ? 'Commander' : 'Decks' }),
      h('h1', { class: 'lib-h1', text: 'Your library is empty' }), h('p', { class: 'lib-tag', text: mode === 'commander' ? 'Import a Commander deck: put your commander under a “Commander” heading.' : 'Import a deck list to start goldfishing.' }),
      btn('＋  Add a deck', () => openDeckEditor(mode === 'commander' ? { blank: true, text: 'Commander\n1 \n\nDeck\n' } : { blank: true }), 'gold big')));
  } else {
    const dk = decks[libSel], deck = parseDeck(dk.text), cols = deckColorsOf(deck), sm = deckSummary(deck), notes = deckNotes(libSel) || {};
    const mainN = sum(deck.main), sideN = sum(deck.side), lands = sm.types.Land || 0, nonland = deck.main.filter(x => !isLandName(x.name));
    const mvSum = nonland.reduce((a, x) => { const i = cardInfo(x.name); return a + (i ? mvOf(i) : 0) * x.qty; }, 0), mvN = nonland.reduce((a, x) => a + x.qty, 0);
    const avg = mvN ? (mvSum / mvN).toFixed(2) : '–', idx = inMode.indexOf(libSel) + 1;
    const peak = sm.curve.indexOf(Math.max(...sm.curve)), curveNote = mvN ? `Most spells cost ${peak === 6 ? '6 or more' : peak} mana.` : 'No spells with a mana cost yet.';
    const typeLine = Object.entries(sm.types).filter(e => e[1] && e[0] !== 'Land').map(([k, n]) => `${n} ${n === 1 ? k.toLowerCase() : k === 'Sorcery' ? 'sorceries' : k.toLowerCase() + 's'}`).join(', ');
    const fav = favs.includes(libSel), isCur = libSel === cur;
    const playChk = document.getElementById('chkPlay'), onPlay = playChk ? playChk.checked : true;
    main.append(
      h('div', { class: 'lib-head' },
        h('div', { class: 'lib-head-t' },
          h('div', { class: 'lib-crumb' }, h('button', { class: 'lib-crumb-back', type: 'button', title: 'Back to all your decks', onclick: () => { libSel = null; redraw(); } }, `← ${libFilter === 'fav' ? 'Favorites' : mode === 'commander' ? 'Commander' : 'Decks'}`), `  /  Deck ${String(idx).padStart(2, '0')} of ${inMode.length}${isCur ? '  ·  in use' : ''}`),
          h('h1', { class: 'lib-h1' }, h('span', { text: libSel }), h('button', { class: 'lib-fav' + (fav ? ' on' : ''), text: fav ? '★' : '☆', title: fav ? 'Remove from favorites' : 'Add to favorites', 'aria-pressed': String(fav), onclick: () => { libToggleFav(libSel); redraw(); } })),
          h('p', { class: 'lib-tag', text: `${libColorName(cols)}${typeLine ? ' · ' + typeLine : ''}.` })),
        libBoxEl(libSel, deck, cols),   // v0.99.101 the deck in its 3D box: click to open it and lay the cards out
        h('div', { class: 'lib-head-go' },
          btn('▶  Begin goldfish', () => { libTouch(libSel); beginWith(libSel); }, 'gold big', 'Shuffle up and draw an opening hand with this deck'),
          h('label', { class: 'lib-chk small' }, h('input', { type: 'checkbox', checked: onPlay, onchange: e => { if (playChk) { playChk.checked = e.target.checked; playChk.dispatchEvent(new Event('change')); } } }), h('span', { text: 'I go first (on the play)' })),
          btn('Play a full game', () => openFullGame(libSel), 'ghost big', 'A whole game by the full rules, against one to three computer opponents'),
          inGame ? btn(`Continue: ${state.deckName}`, () => closeHall(true), 'ghost', 'Back to the game in progress (Esc)') : null)),
      h('section', { class: 'lib-panel lib-profile', 'aria-label': 'Deck profile' },
        h('div', { class: 'lib-cap', text: 'Deck profile' }),
        h('div', { class: 'lib-stats' },
          h('div', { class: 'lib-stat' }, h('b', { text: `${mainN} cards` }), h('span', { text: 'Main' })),
          h('div', { class: 'lib-stat' }, h('b', { text: String(sideN) }), h('span', { text: dk.sb ? 'Sideboard (swapped in)' : 'Sideboard' })),
          h('div', { class: 'lib-stat' }, h('b', { text: avg }), h('span', { text: 'Avg. mana value' })),
          h('div', { class: 'lib-stat' }, h('b', { text: String(lands) }), h('span', { text: 'Lands' })),
          h('div', { class: 'lib-stat col' }, h('div', { class: 'lib-stat-c' }, libPips(cols), h('span', { text: libColorName(cols).toUpperCase() })), h('span', { class: 'lib-muted', text: notes.last ? `Last played · ${libAgo(notes.last)}` : 'Not played yet' })))),
      h('div', { class: 'lib-row-h' }, h('div', { class: 'lib-cap', text: 'Deck at a glance' }), btn('Edit deck list  ↗', () => { lsSet('mtgpt.current', libSel); refreshDeckSelect(); openDeckEditor(); }, 'link small')),
      h('div', { class: 'lib-grid' },
        h('section', { class: 'lib-panel lib-curve' }, h('div', { class: 'lib-ph' }, h('h2', { text: 'Mana curve' }), h('span', { class: 'lib-muted small', text: `${mainN} CARDS` })),
          h('div', { class: 'lib-bars', role: 'img', 'aria-label': 'Mana curve: ' + sm.curve.map((n, i) => `${n} at ${i === 6 ? '6+' : i}`).join(', ') },
            ...sm.curve.map((n, i) => h('div', { class: 'lib-bar' }, h('b', { text: n ? String(n) : '' }), h('i', { style: `height:${Math.round(100 * n / Math.max(1, ...sm.curve))}%` }), h('span', { text: i === 6 ? '6+' : String(i) })))),
          h('p', { class: 'lib-note-i', text: curveNote })),
        h('section', { class: 'lib-panel lib-feat' }, h('div', { class: 'lib-ph' }, h('h2', { text: 'Featured entries' })), h('div', { class: 'lib-cap sub', text: 'The cards that shape the plan' }),
          sm.top.length ? h('div', { class: 'lib-feat-list' }, ...sm.top.slice(0, 5).map(x => { const i = cardInfo(x.name), ty = ((i && i.t) || '').split(' // ')[0].replace(/ —.*$/, '');
            return h('div', { class: 'lib-feat-row' }, h('i', { class: 'lib-feat-ic', text: '✦' }), h('span', { class: 'lib-feat-nm' }, h('b', { text: x.name }), ty ? h('em', { text: ty }) : null), h('span', { class: 'lib-feat-q', text: x.qty + '×' })); }))
            : h('p', { class: 'lib-muted', text: 'No spells in this list yet.' }))),
      h('section', { class: 'lib-callout' }, h('div', { class: 'lib-callout-t' }, h('div', { class: 'lib-cap', text: 'Librarian’s note' }), libraryNotesEl(libSel)),
        h('div', { class: 'lib-actions' },
          btn('Deck report', () => openDeckReport(libSel), 'ghost small', 'Which cards are ready for a full game, and what the others are missing'),
          btn('Deck stats', () => openStats(libSel), 'ghost small', 'Every card by type and mana value, the curve, colours and lands'),
          btn('Sideboard' + (sideN ? ` (${sideN})` : ''), () => openSideboarding(libSel, redraw), 'ghost small', 'Swap cards between your main deck and sideboard'),
          btn('Hand lab', () => openHandLab(libSel), 'ghost small', 'Opening hands for this deck'),
          btn('Card art & printings', () => openCustomArt(libSel, redraw), 'ghost small'),
          btn('Box art', () => openDeckArtPicker(libSel, redraw), 'ghost small'),
          btn('Buy this deck', () => openBuyDeck(Object.assign({}, deck, { name: libSel })), 'ghost small', 'Open TCGplayer with this list ready'),
          btn('Delete', () => confirmDeleteDeck(libSel, () => { libSel = null; redraw(); }), 'ghost small danger', 'Remove this deck from your library')))
    );
  }
  el.replaceChildren(h('div', { class: 'lib-app' }, top, h('div', { class: 'lib-body' }, side, main)));
  try { const on = el.querySelector('.lib-decklist .lib-deck-row.on'); if (on) on.scrollIntoView({ block: 'nearest' }); } catch (e) { /* scrolling only */ }
}

// v0.99.108 The shelf: with no deck picked, All decks (or Favorites) shows every deck as its floating 3D deck box, the decks you played
// most recently first. The boxes get smaller as there are more of them, and the page scrolls when they don't fit. Clicking a box opens
// that deck's page; All decks (or the ← Decks link on the page) comes back here.
function libShelf(names, o) {
  const rec = libRecent(), order = [...rec.filter(n => names.includes(n)), ...names.filter(n => !rec.includes(n))];
  const size = order.length <= 4 ? 'lg' : order.length <= 10 ? 'md' : 'sm';
  const items = order.map((n, i) => { let deck, cols = []; try { deck = parseDeck(o.decks[n].text); cols = deckColorsOf(deck); } catch (e) { deck = { main: [], side: [] }; }
    const notes = deckNotes(n) || {}, recent = rec.indexOf(n);
    const label = h('span', { class: 'lib-shelf-lab' }, h('b', { text: n }), h('span', { class: 'lib-shelf-sub' }, libPips(cols, 'sm'), h('span', { text: [n === o.cur ? 'in use' : '', recent >= 0 && recent < 4 ? (notes.last ? `played ${libAgo(notes.last).toLowerCase()}` : 'recent') : '', o.favs.includes(n) ? '★' : ''].filter(Boolean).join(' · ') })));
    const el = libBoxEl(n, deck, cols, { onPick: () => o.pick(n), label }); el.classList.add('lib-shelf-box'); el.style.setProperty('--d', `${(i % 7) * -0.6}s`); return el; });
  const nDecks = order.length;
  return [
    h('div', { class: 'lib-head' },
      h('div', { class: 'lib-head-t' },
        h('div', { class: 'lib-crumb', text: o.fav ? 'Favorites' : o.mode === 'commander' ? 'Commander' : 'Decks' }),
        h('h1', { class: 'lib-h1', text: o.fav ? 'Your favorites' : 'Your decks' }),
        h('p', { class: 'lib-tag', text: nDecks ? `${nDecks} deck${nDecks === 1 ? '' : 's'}, most recently played first. Pick a box to see the deck.` : 'No favorites yet: star a deck on its page.' })),
      o.inGame ? h('div', { class: 'lib-head-go' }, h('button', { class: 'lib-btn ghost', text: `Continue: ${state.deckName}`, title: 'Back to the game in progress (Esc)', onclick: () => closeHall(true) })) : null),
    nDecks ? h('div', { class: 'lib-shelf ' + size }, items) : null];
}
