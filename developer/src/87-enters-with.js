// ---------------------------------------------------------------- v0.99.140 "Each other creature you control enters with an additional +1/+1 counter on it"
// Replacement effects of OTHER permanents that change how a permanent enters (CR 614.1c, 614.12), tokens included: Metallic Mimic, Renata, Deanna Troi, Giada,
// Arlinn, Voice of the Pack, Vampire Socialite, Dearly Departed (from the graveyard) ... The number can be counted ("for each Angel you already control") and the
// line can have a condition. What the permanent itself chooses as it enters is chosen first (614.12a): a second Metallic Mimic that names the type of the first
// is that type as it enters, so it gets the counter.
const XC_LINE = /^(?:As long as (.+?), )?(?:(?:each other|each|other) )?([^,.]*?\b(?:you control|you cast from exile)\b[^,.]*?) enters?(?: the battlefield)? with (an?|two|three|four|five|\d+) additional (X )?(\+1\/\+1|-1\/-1|[a-z]+) counters? on (?:it|them)(?: (for each|if its mana value is) ([^.]+?))?(?:, where X is the number of \+1\/\+1 counters on this creature)?\.(?: Otherwise, it enters with (two|three|\d+) additional \+1\/\+1 counters on it\.)?$/i;
const XC_MEMO = new Map();
function xcLines(g) {
  const tx = String(cardText(g) || ''); if (!/\badditional\b/i.test(tx) || !/\benters?\b/i.test(tx)) return [];
  if (!XC_MEMO.has(tx)) { if (XC_MEMO.size > 600) XC_MEMO.clear(); XC_MEMO.set(tx, tx.replace(/[\u2019]/g, "'").replace(/\u2212/g, '-').split('\n').map(l => XC_LINE.exec(l.replace(/\s*\([^)]*\)\s*$/, '').trim())).filter(Boolean)); }
  return XC_MEMO.get(tx);
}
function xcSubject(raw, g) {   // "creature you control that has an Adventure"
  const m = /^(.+?) that has an adventure$/i.exec(raw.trim()); let s = null; try { s = parseSubject(m ? m[1] : raw, g); } catch (e) { s = null; } if (!s) return null; if (!m) return c => s.test(c);
  return c => s.test(c) && /\/\/.*\bAdventure\b/.test((cardInfo(c.faceOf || c.name) || {}).t || '');
}
function xcCount(phrase, c, g) {   // how many, as it enters: the permanent itself isn't there yet. null: not a count the app knows
  let m; const ph = phrase.trim(), was = state.battlefield;
  if (/^lands? that entered the battlefield under your control this turn$/i.test(ph)) return memThisTurn('entered', x => /\bLand\b/.test(x.type) && x.id !== c.id).length;
  if (/^creatures? that died under your control this turn$/i.test(ph)) return memThisTurn('died', x => /\bCreature\b/.test(x.type)).length;
  if (/\bspent to cast\b/i.test(ph)) return null;
  state.battlefield = was.filter(x => x !== c);
  try { if ((m = /^(.+?) you already control$/i.exec(ph))) { const s = parseSubject(m[1] + ' you control', g); return s ? state.battlefield.filter(x => s.test(x)).length : null; }
    if (!countPhraseKnown(ph) && !/^opponents? who lost life this turn$/i.test(ph)) return null; const n = countForEach(ph, g); return typeof n === 'number' ? n : null; } catch (e) { return null; } finally { state.battlefield = was; }
}
function entryExtras(c) {   // kind of counter -> how many more it enters with
  const out = {}; if (!state || !c) return out;
  const add = (g, ln, inGy) => { const [, cond, subj, num, isX, kind0, how, ph, els] = ln;
    if (cond && /\bis in your graveyard$/i.test(cond) !== !!inGy) return; if (!cond && inGy) return;
    const t = xcSubject(subj, g); if (!t || !t(c)) return; if (/you cast from exile/i.test(subj)) return;
    if (cond && !inGy) { let v = null; try { v = evalCond(cond, g); } catch (e) { v = null; } if (v === null) { log(`${g.name}: "${ln[0]}" \u2014 the app can't check this, so add the counter by hand if it applies`); return; } if (!v) return; }
    let n = isX ? counterCount(g, 'plus') : /^an?$/i.test(num) ? 1 : wordN(num); const kind = kind0.toLowerCase();
    if (/^for each$/i.test(how || '')) { const k = xcCount(ph, c, g); if (k === null) { log(`${g.name}: ${c.name} enters with ${n === 1 ? 'a' : n} ${kind} counter${n === 1 ? '' : 's'} for each ${ph}: the app can't count that, so add them by hand`); return; } n *= k; }
    else if (how) { const mm = /^(\d+) or less$/i.exec(ph); if (!mm) return; if (!(mvOf(cardInfo(c.name) || {}) <= +mm[1])) n = els ? wordN(els) : 0; }
    if (!n) return; const key = kind === '+1/+1' ? 'plus' : kind === '-1/-1' ? 'minus' : kind; out[key] = (out[key] || 0) + n; log(`${c.name} enters with ${n === 1 ? 'an additional' : n + ' additional'} ${kind} counter${n === 1 ? '' : 's'} (${g.name})`); };
  for (const g of state.battlefield) if (g.id !== c.id) for (const ln of xcLines(g)) add(g, ln, false);   // its own ability for a group of permanents doesn't apply to itself as it enters (614.12)
  for (const g of state.graveyard) for (const ln of xcLines(g)) add(g, ln, true);
  return out;
}
function putEntryExtras(c, ex) {   // a loyalty counter is put on with the planeswalker's own (306.5b, permanentEntered)
  for (const [key, n] of Object.entries(ex)) { if (!n) continue; if (key === 'loyalty') { if (c.loyalty === undefined) c.xLoy = (c.xLoy || 0) + n; continue; }
    if (typeof c.counters === 'number') c.counters = { plus: c.counters, minus: 0 }; c.counters = c.counters || { plus: 0, minus: 0 }; c.counters[key] = (c.counters[key] || 0) + adjustCounterAdd(c, key, n, false); }
}
// "As this creature enters, choose a creature type." (614.12a: chosen before it enters.) What other permanents do as it enters and what triggers on it entering wait for the choice.
function entryChoice(c) {
  { const ws = anchorWords(c); if (ws) return ws.join('|'); }   // v0.99.143 "choose Khans or Dragons" (src/87-trigger-times.js)
  const m = String(cardText(c) || '').replace(/\u2019/g, "'").match(/^As .+? enters(?: the battlefield)?(?: tapped)?, choose an? ([^.\n]+)\./im); return m && !/\bfrom among\b/i.test(m[1]) ? m[1].trim().toLowerCase() : '';
}
function finishEntry(c) {
  const w = c && c.entryWait; if (!w) return; delete c.entryWait; if (!state.battlefield.some(x => x.id === c.id)) return;
  putEntryExtras(c, entryExtras(c)); landEntryTriggers(c, !w.hand); permanentEntered(c);
}
// What the card reader says about such a line: ['ok' | 'part', note], or null when it is not one.
function xcNote(line, info) {
  const L = line.replace(/[\u2019]/g, "'").trim(), g = { name: info.name, id: -1 };
  if (/^.+? is the chosen type in addition to its other types\.?$/i.test(L)) return ['ok', 'Static ability (CR 613.1d): it is the type you chose, as well as its own, wherever the app looks at creature types.'];
  if (ttHas(L)) { const q = TT_GIVES.exec(L.replace(/[“”]/g, '"')), r = ttRead((q ? q[2] : L).replace(/^• [A-Z][\w' -]* — /, '').replace(selfNameRe(info.name), '~')); if (r) return ['ok', 'Static ability (CR 603.2d): the ability is put on the stack one more time.']; }
  const ln = XC_LINE.exec(L.replace(/\s*\([^)]*\)\s*$/, '')); if (!ln || !xcSubject(ln[2], g) || /you cast from exile/i.test(ln[2])) return null;
  if (/^for each$/i.test(ln[6] || '') && /\bspent to cast\b/i.test(ln[7])) return ['part', 'Replacement effect (CR 614.1c): the app does not track which mana paid for a spell, so add these counters by hand.'];
  return ['ok', 'Replacement effect (CR 614.1c, 614.12): the app puts the additional counters on as the permanent enters, tokens included.'];
}
