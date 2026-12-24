// ---- v0.99.176 The deck report: which cards of a deck the rules engine can play in a full game, and for the others the printed words it stopped at.
// It opens when a deck is added in the Library, and when an edit there brings in a card that isn't ready. At the goldfish table a short message says it,
// so nothing stands between saving a deck and starting a game with it. The causes come from the engine (engine/71-gaps.js), read in the
// same worker as a full game; nothing leaves the device except the usual card data lookup for a name the app doesn't know.
const DR_LAYOUT = { class: 'Class cards', case: 'Case cards', leveler: 'Leveler cards', flip: 'Flip cards', meld: 'Meld cards', mutate: 'Cards with mutate', prototype: 'Prototype cards', battle: 'Battles', host: 'Host cards', augment: 'Augment cards' };
function drCause(g) {   // the short name of what is missing
  return g.kind === 'keyword' ? 'Keyword: ' + g.name : g.kind === 'layout' ? (DR_LAYOUT[g.name] || 'Card layout: ' + g.name.replace(/_/g, ' ')) : g.kind === 'mana' ? 'Mana symbol ' + g.name : g.kind === 'aura' ? 'What this Aura enchants' : 'Wording';
}
// { name, total, ready, commander, short, edh: [problems], cards: [{ qty, name, gaps }], nodata: [{ qty, name, why }] }
async function deckReport(name, o = {}) {
  let d = fgDeck('own', name); if (!d) return null; const why = {};
  if (d.missing.length && o.fetch) {
    let i = 0; for (const n of d.missing) {
      if (navigator.onLine === false) { why[n] = 'no card data, and you are offline'; continue; }
      if (o.say) o.say(`Getting card data ${++i} of ${d.missing.length}…`);
      try { const c = await fetchScryfallCard(n); if (c) setMeta(c, n); else why[n] = 'no card has this name'; } catch (e) { why[n] = 'the card data could not be loaded'; }
      await sleep(100);
    }
    saveMeta(); d = fgDeck('own', name); if (!d) return null;
  }
  const qty = new Map(), nodata = new Map(); for (const l of parseDeck(loadDecks()[name].text).main) { const c = resolve(l.name), m = c && c.t ? qty : nodata, k = c && c.t ? c.name : l.name; m.set(k, (m.get(k) || 0) + l.qty); }
  const r = await fgCheck(d), cards = r.bad.map(b => ({ qty: qty.get(b.name) || 1, name: b.name, gaps: b.gaps })).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name)), no = [...nodata].map(([n, q]) => ({ qty: q, name: n, why: why[n] || 'no card data yet' }));
  const total = d.deck.length + d.commanders.length + no.reduce((a, x) => a + x.qty, 0), off = cards.concat(no).reduce((a, x) => a + x.qty, 0);
  return { name, total, ready: total - off, commander: d.commanders.length > 0, short: !d.commanders.length && total < 40, edh: no.length ? r.edh.filter(x => !/exactly 100/.test(x)) : r.edh, cards, nodata: no };
}
const drOk = r => r.ready === r.total && !r.edh.length && !r.short;
const drClean = x => x.replace(/ \([\d.a-z]+\)$/, '');
function drText(r) {
  const out = [`Deck report: ${r.name}`, `${r.ready} of ${r.total} cards ready for a full game (version ${APP_VERSION})`];
  if (r.short) out.push('A full game needs at least 40 cards.'); for (const x of r.edh) out.push('Commander rules: ' + drClean(x));
  for (const c of r.cards) { out.push('', `${c.qty}x ${c.name}`); for (const g of c.gaps) out.push('  ' + drCause(g) + (g.parts ? ': ' + (g.kind === 'words' && g.parts[1] ? `${g.parts[0]}>>${g.parts[1]}<<${g.parts[2]}` : g.parts.join('')) : '')); }
  if (r.nodata.length) out.push('', ...r.nodata.map(x => `${x.qty}x ${x.name}: ${x.why}`)); return out.join('\n');
}
async function drCopy(txt) { try { await navigator.clipboard.writeText(txt); toast('Copied', 'The report is on your clipboard. Paste it into a chat.'); } catch (e) { toast('Could not copy', 'The app is not allowed to use the clipboard here.'); } }
const drMeter = (n, of) => h('div', { class: 'dr-meter' + (n === of ? ' full' : ''), role: 'img', 'aria-label': `${n} of ${of} ready` }, h('i', { style: `width:${of ? Math.round(1000 * n / of) / 10 : 0}%` }));
function drGap(g) {
  const p = g.parts; return h('div', { class: 'dr-gap' }, h('span', { class: 'dr-kind' }, symbols(drCause(g))),
    p ? h('p', null, g.face ? h('em', { text: g.face + ': ' }) : null, symbols(p[0]), p[1] ? h('mark', null, symbols(p[1])) : null, symbols(p[2])) : g.face ? h('p', null, h('em', { text: g.face })) : null);
}
function openDeckReport(name, given) {
  const m = modal('Deck report', { width: 640 }); m.el.classList.add('dr');
  const say = t => m.body.replaceChildren(h('p', { class: 'muted', role: 'status', text: t }));
  const draw = r => {
    if (!m.el.isConnected) return; if (!r) { m.close(); return; } const left = r.total - r.ready, only = r.cards.length + r.nodata.length;
    m.body.replaceChildren(h('div', { class: 'dr-head' }, h('h3', { text: r.name }), h('p', { class: 'dr-n' }, h('b', { text: String(r.ready) }), ` of ${r.total} cards ready for a full game`), drMeter(r.ready, r.total),
      h('p', { class: drOk(r) ? 'fg-ok' : 'muted', text: drOk(r) ? '✓ Every card is read in full. This deck can play a full game.' : left ? `${left === 1 ? '1 card can’t' : left + ' cards can’t'} be played yet${only < left ? ` (${only} different)` : ''}. A card is played by its full rules or not at all. The goldfish table still takes the whole deck.` : 'Every card is read in full.' })));
    if (r.short) m.body.append(h('p', { class: 'bad', text: `This deck has ${r.total} cards. A full game needs at least 40.` }));
    if (r.edh.length) m.body.append(h('h4', { text: 'Commander rules' }), h('ul', { class: 'dr-edh' }, r.edh.map(x => h('li', { text: drClean(x) }))));
    if (r.cards.length) m.body.append(h('h4', { text: 'Not ready yet' }), r.cards.some(c => c.gaps.some(g => g.kind === 'words' && g.parts[1])) ? h('p', { class: 'muted small' }, 'The ', h('mark', { text: 'marked words' }), ' are where the rules engine stopped reading.') : null,
      h('div', { class: 'dr-list' }, r.cards.map(c => h('section', { class: 'dr-card' }, h('h5', null, h('span', { class: 'dr-q', text: c.qty + '×' }), c.name), c.gaps.map(drGap)))));
    if (r.nodata.length) m.body.append(h('h4', { text: 'No card data' }), h('ul', { class: 'dr-edh' }, r.nodata.map(x => h('li', { text: `${x.qty}× ${x.name}: ${x.why}` }))));
    m.foot.replaceChildren(h('button', { text: 'All decks', title: 'Every deck, and what holds them back most', onclick: () => { m.close(); openDeckReports(); } }), h('button', { text: 'Copy report', onclick: () => drCopy(drText(r)) }),
      drOk(r) ? h('button', { class: 'primary', text: 'Play a full game', onclick: () => { m.close(); openFullGame(r.name); } }) : h('button', { class: 'primary', text: 'Close', onclick: () => m.close() }));
  };
  if (given) { draw(given); return; }
  say('Reading the cards…'); deckReport(name, { fetch: true, say: t => { if (m.el.isConnected) say(t); } }).then(draw).catch(e => { if (m.el.isConnected) m.body.replaceChildren(h('p', { class: 'bad', text: e.reason || e.message })); });
}
// What the decks are missing, counted over all of them: { cause, decks, cards, alone (cards with no other cause) }, the most useful first.
function drCauses(reports) {
  const by = new Map(); for (const r of reports) for (const c of r.cards) { const keys = new Set(c.gaps.map(g => g.key)); for (const g of c.gaps) { let e = by.get(g.key); if (!e) by.set(g.key, e = { g, decks: new Set(), cards: new Set(), alone: new Set() }); e.decks.add(r.name); e.cards.add(c.name); if (keys.size === 1) e.alone.add(c.name); } }
  return [...by.values()].map(e => ({ g: e.g, decks: e.decks.size, cards: [...e.cards].sort(), alone: e.alone.size })).sort((a, b) => b.alone - a.alone || b.cards.length - a.cards.length || b.decks - a.decks || a.g.key.localeCompare(b.g.key));
}
const drCauseText = g => (g.kind === 'words' ? '“' + (g.parts[1] || g.parts[0]).trim() + '”' : drCause(g));
function openDeckReports(only) {
  const m = modal('Deck report', { width: 640 }); m.el.classList.add('dr'); const names = (only || Object.keys(loadDecks())).slice().sort((a, b) => a.localeCompare(b)), plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (!names.length) { m.body.append(h('p', { class: 'muted', text: 'You have no decks yet.' })); return; }
  m.body.append(h('p', { class: 'muted', role: 'status', text: 'Reading the cards…' }));
  (async () => {
    const rs = []; for (const n of names) { const r = await deckReport(n); if (!m.el.isConnected) return; if (r) rs.push(r); }
    const okN = rs.filter(drOk).length, causes = drCauses(rs).slice(0, 10); rs.sort((a, b) => drOk(b) - drOk(a) || b.ready / (b.total || 1) - a.ready / (a.total || 1) || a.name.localeCompare(b.name));
    m.body.replaceChildren(h('div', { class: 'dr-head' }, h('p', { class: 'dr-n' }, h('b', { text: String(okN) }), ` of ${plural(rs.length, 'deck')} ready for a full game`)),
      h('div', { class: 'dr-decks' }, rs.map(r => h('button', { type: 'button', class: 'dr-deck', onclick: () => { m.close(); openDeckReport(r.name); } }, h('span', { text: r.name }), h('b', { text: `${r.ready} of ${r.total}` }), drMeter(r.ready, r.total)))));
    if (causes.length) m.body.append(h('h4', { text: 'What holds these decks back most' }), h('ol', { class: 'dr-causes' }, causes.map(c => h('li', null, h('b', null, symbols(drCauseText(c.g))), h('span', { class: 'muted small', title: c.cards.join(', '), text: `${plural(c.cards.length, 'card')} in ${plural(c.decks, 'deck')}${c.alone ? `, the only thing missing on ${c.alone}` : ''}` })))));
    m.foot.append(h('button', { text: 'Copy report', onclick: () => drCopy([`${okN} of ${rs.length} decks ready for a full game (version ${APP_VERSION})`].concat(drCauses(rs).map(c => `${drCauseText(c.g)}: ${c.cards.join(', ')}`), rs.filter(r => !drOk(r)).map(r => '\n' + drText(r))).join('\n')) }), h('button', { class: 'primary', text: 'Close', onclick: () => m.close() }));
  })().catch(e => { if (m.el.isConnected) m.body.replaceChildren(h('p', { class: 'bad', text: e.reason || e.message })); });
}
// After decks were saved. before: the list as it was, for an edited deck: the same unread cards aren't reported twice.
let drSaves = 0;
async function deckReportAfterSave(names, before) {
  const my = ++drSaves;   // looking up a card can take a while: a report that a newer save has overtaken isn't shown
  try {
    if (!cardCount) return;   // no card data loaded yet: the report is on the deck's page
    const rs = []; for (const n of names) { const r = await deckReport(n, { fetch: names.length === 1 }); if (my !== drSaves) return; if (r) rs.push(r); } if (!rs.length) return;
    const known = new Set((before ? parseDeck(before).main : []).map(l => { const c = resolve(l.name); return c ? c.name : l.name; })), news = rs.some(r => r.cards.concat(r.nodata).some(c => !known.has(c.name)));
    const busy = !hallOpen() || !!document.querySelector('#modalRoot .backdrop') || !!FG;
    if (before && !news) return;
    if (busy) toast('Deck report', rs.length === 1 ? `${rs[0].ready} of ${rs[0].total} cards are ready for a full game. More on the deck’s page in the Library.` : `${rs.filter(drOk).length} of ${rs.length} decks are ready for a full game.`);
    else if (rs.length === 1) openDeckReport(rs[0].name, rs[0]); else openDeckReports(names);
  } catch (e) { console.error('deck report:', e); }
}
