// ---- v0.99.124 Meld (701.42, 713), as the Comprehensive Rules (6 November 2026) define it:
//  - There are seven meld pairs (713.2). One card of each pair has the ability that melds them: "... you both own and control [it] and a [type] named
//    [partner], exile them, then meld them into [result]" (Mishra: "If ~ and a creature named [partner] are attacking, and you both own and control them").
//  - To meld, both cards are exiled and put onto the battlefield as ONE permanent with their back faces up and combined (701.42a, 713.6). It has only
//    the combined face's characteristics, and its mana value is the sum of the two front faces (713.5c). Tokens and cards that aren't the two halves
//    of one pair can't be melded: they stay where they are (701.42b, 701.42c).
//  - When a melded permanent leaves the battlefield, one permanent leaves and two cards go to the new zone (713.8); an effect that finds it there
//    finds both cards (713.8c). Its "dies" and "leaves" abilities see the melded permanent (603.10a).
// Which card is the partner and what they become comes from 713.2's list. The engine shortens a legendary card's name to the part before the comma,
// so "meld them into Mishra, Lost to Phyrexia" would otherwise read as the card itself. WHEN they meld is read from the card's own text.
const MELD_PAIRS = [
  ['Midnight Scavengers', 'Graf Rats', 'Chittering Host'],
  ['Hanweir Garrison', 'Hanweir Battlements', 'Hanweir, the Writhing Township'],
  ['Bruna, the Fading Light', 'Gisela, the Broken Blade', 'Brisela, Voice of Nightmares'],
  ['Phyrexian Dragon Engine', 'Mishra, Claimed by Gix', 'Mishra, Lost to Phyrexia'],
  ['The Mightstone and Weakstone', 'Urza, Lord Protector', 'Urza, Planeswalker'],
  ['Argoth, Sanctum of Nature', 'Titania, Voice of Gaea', 'Titania, Gaea Incarnate'],
  ["Fang, Fearless l'Cie", "Vanille, Cheerful l'Cie", 'Ragnarok, Divine Deliverance'],
];
const meldKey = n => norm(String(n || '').split(' // ')[0].replace(/[’]/g, "'"));
function meldPairOf(name) {
  const n = meldKey(name);
  for (const p of MELD_PAIRS) { if (meldKey(p[0]) === n) return { self: p[0], partner: p[1], result: p[2], parts: [p[0], p[1]] }; if (meldKey(p[1]) === n) return { self: p[1], partner: p[0], result: p[2], parts: [p[0], p[1]] }; }
  return null;
}
const isMeldResult = name => MELD_PAIRS.some(p => meldKey(p[2]) === meldKey(name));
// A permanent you own and control (the goldfish board is yours unless marked as the opponent's) with that name, not a token (701.42b). The name may be
// cut at a comma by a reader that splits on commas ("named Bruna" for "Bruna, the Fading Light"), so a name that is the start of a real one up to its
// comma matches too.
function meldFind(name, type, not) {
  const want = meldKey(name); if (!want || !state) return null;
  return state.battlefield.find(c => !c.token && !c.opp && !c.meld && (!not || c.id !== not.id) && (() => { const k = meldKey(c.name); return k === want || k.startsWith(want + ','); })()
    && (!type || type === 'permanent' || (() => { try { return permTypeInfo(c).types.has(type); } catch (e) { return false; } })())) || null;
}
// The meld conditions, for evalCond (src/63). t is in lower case; g is the card the ability belongs to. null = not one of these.
function meldCondValue(t, g) {
  if (!state) return null;
  const selfOf = who => /^(?:~|this (?:creature|land|artifact|permanent))$/.test(who.trim()) ? (g && state.battlefield.find(x => x.id === g.id && !x.token && !x.opp)) || (g ? meldFind(g.name) : null) : meldFind(who);
  let m = /^you both own and control (.+?) and (?:a|an) (creature|land|artifact|permanent) named (.+)$/.exec(t);
  if (m) { const a = selfOf(m[1]); return !!(a && meldFind(m[3], m[2], a)); }
  m = /^(.+?) and a creature named (.+?) are attacking, and you both own and control them$/.exec(t);
  if (m) { const a = selfOf(m[1]), b = a && meldFind(m[2], 'creature', a), atk = new Set(((state.combat && state.combat.attackers) || []).map(x => x && x.id !== undefined ? x.id : x)); return !!(a && b && atk.has(a.id) && atk.has(b.id)); }
  return null;
}
// "exile them, then meld them into [result]" in an ability's text: the meld, after the rest of the ability, with its condition checked as it resolves.
function meldOptions(tx, obj) {
  if (!state || !obj) return null;
  const t = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  const mm = /\bexile them, then meld them into [^.]+\.?(?:\s*It enters tapped and attacking\.?)?/i.exec(t); if (!mm) return null;
  const f = obj.sourceId != null ? findCard(obj.sourceId) : null, srcCard = f ? f.card : null, srcName = String(obj.sourceName || (srcCard && srcCard.name) || '').split(' // ')[0];
  const pair = meldPairOf(srcCard ? srcCard.name : srcName), attacking = /it enters tapped and attacking/i.test(mm[0]);
  // the condition and the optional payment that lead into it
  const lead = /(?:^|[.,;]\s*)if (.+?),\s*(?:you may pay ((?:\{[^}]+\})+)\.\s*if you do,\s*)?exile them, then meld them into/i.exec(t.slice(0, mm.index + 40));
  const cond = lead && !/^you (?:do|don'?t)$/i.test(lead[1].trim()) ? lead[1] : '', pay = lead && lead[2] ? lead[2] : ((/you may pay ((?:\{[^}]+\})+)\.\s*if you do,\s*exile them, then meld them into/i.exec(t) || [])[1] || '');   // "If you do" is the payment's own gate (Vanille), not a condition
  const restText = (lead ? t.slice(0, lead.index + (/^[.,;]/.test(lead[0]) ? 1 : 0)) : t.slice(0, mm.index)).trim();
  const sub = Object.assign({}, obj, { _noRemCheck: true });
  let restOpts = []; if (restText && !/^if\b/i.test(restText)) { try { restOpts = visibleOptions(effectOptions(restText, sub)).filter(o => o && typeof o.fn === 'function' && !o.special); } catch (e) { restOpts = []; } }
  const run = () => {
    if (!pair) { log(`${srcName}: only the two cards of a meld pair can be melded, so nothing happens (rule 701.42b)`); return; }
    if (cond) { let v = null; try { v = evalCond(cond, srcCard || { name: srcName }); } catch (e) { v = null; }
      if (v === false) { log(`${srcName}: it is not true that ${cond}, so nothing is exiled or melded`); return; }
      if (v === null) { log(`${srcName}: do by hand (the app can't check "${cond}"): exile them, then meld them into ${pair.result}`); toast('Do by hand', `${srcName}: if ${cond}, exile them and meld them into ${pair.result}.`); return; } }
    meldRun(srcCard, pair, attacking, srcName);
  };
  const label = pair ? `${cond ? 'If ' + cond.replace(/~/g, srcName) + ': ' : ''}exile ${pair.self} and ${pair.partner}, then meld them into ${pair.result}${attacking ? ' (tapped and attacking)' : ''}` : 'Meld: this card has no meld pair (nothing happens)';
  // "you may pay [cost]. If you do, ..." (Vanille) is a choice: pay and meld, or don't. Otherwise the meld simply happens, after the rest of the ability.
  if (pay) return [{ full: true, final: true, label: `Pay ${pay}: ${label}`, covers: [mm[0]], fn: () => payManaThen(srcCard, pay, `${srcName}: meld`, run) },
    { full: true, final: true, label: `Don't pay ${pay}`, fn: () => log(`${srcName}: ${pay} not paid, so they are not melded`) }];
  return restOpts.concat([{ full: !restText, label, covers: [mm[0]], fn: run }]);
}
// v0.99.133 the melded card is never in a deck list, so without a full card file its data and picture were never downloaded: the meld made a blank
// card (no types, no power, no loyalty). Its data is fetched first when it is missing, then the cards meld, and its picture follows.
function meldRun(srcCard, pair, attacking, srcName) {
  const go = () => { meldRunNow(srcCard, pair, attacking, srcName); meldPicture(pair.result); };
  if (cardInfo(pair.result) || typeof fetchScryfallCard !== 'function' || (typeof navigator !== 'undefined' && navigator.onLine === false)) { go(); return; }
  log(`${srcName}: getting ${pair.result}'s card data (it is not in your deck list, so it was not downloaded with the deck)`);
  fetchScryfallCard(pair.result).then(card => { if (card) { setMeta(card, pair.result); try { saveMeta(); } catch (e) { /* kept in memory */ } } }).catch(() => { log(`${srcName}: ${pair.result}'s card data could not be fetched; it is shown by name only`); }).finally(go);
}
function meldPicture(name) { try { if (showImages && !IMG.has(imgKey(name)) && !imgJob.running) { imgMissing.delete(imgKey(name)); downloadImages([name]); } } catch (e) { /* the picture is decoration */ } }
function meldRunNow(srcCard, pair, attacking, srcName) {
  const a = srcCard && state.battlefield.find(x => x.id === srcCard.id && !x.token && !x.opp), b = meldFind(pair.partner, null, a);
  if (!a || !b) { log(`${srcName}: ${!a ? srcName : 'a ' + pair.partner} is not on the battlefield under your control, so nothing is exiled or melded (rule 701.42c)`); render(); return; }
  snap();
  const ids = [a.id, b.id];
  snapMuted = true; try { simultaneously(() => { for (const id of ids) moveCard(id, 'exile'); }); } finally { snapMuted = false; }
  const cards = ids.map(id => state.exile.find(x => x.id === id));
  if (cards.some(x => !x)) { log(`${srcName}: the two cards were not both exiled, so they are not melded (rule 701.42c)`); render(); return; }
  for (const c of cards) state.exile.splice(state.exile.indexOf(c), 1);
  const m = newCard(pair.result); m.id = state.nextId++; m.counters = { plus: 0, minus: 0 }; m.meld = pair.parts.slice();
  enterBattlefield(m, Object.assign({ from: 'exile', logMsg: `${srcName}: ${pair.parts.join(' and ')} were exiled and melded into ${pair.result}, one permanent (rule 701.42)${attacking ? ', tapped and attacking' : ''}` }, attacking ? { tapped: true } : {}));
  if (attacking) { m.tapped = true; if (state.combat) state.combat.attackers = (state.combat.attackers || []).concat([m.id]); }   // put onto the battlefield attacking: never declared, so "whenever attacks" doesn't trigger (508.4)
  render(); flushTriggers();
}
// 713.8 A melded permanent that left the battlefield is two cards in its new zone: c becomes the first, and the second is put next to it.
function meldSplit(c, zone) {
  const parts = c && c.meld; if (!parts || !parts.length) return; delete c.meld;
  const was = c.name; c.name = parts[0];
  const arr = state[zone] || state.graveyard, i = arr.indexOf(c);
  const nc = newCard(parts[1]); nc.id = state.nextId++; nc.counters = { plus: 0, minus: 0 };
  if (i >= 0) arr.splice(i + 1, 0, nc); else arr.push(nc);
  c.meldMate = nc.id;
  log(`${was} left the battlefield: one permanent, two cards (${parts[0]} and ${parts[1]}) put into ${zone === 'hand' ? 'your hand' : zone === 'library' ? 'your library' : 'the ' + zone} (rule 713.8)`);
}
