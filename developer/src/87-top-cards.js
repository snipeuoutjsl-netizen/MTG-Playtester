// ---------------------------------------------------------------- v0.99.144 wordings from the most played cards
// "Draw cards equal to <amount>" (Rishkar's Expertise, Return of the Wildspeaker, Life's Legacy): counted as it resolves (608.2h) with the same reader
// as every other "equal to" amount (countExpr).
function drawEqualRead(tx) {
  const s = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(); let m;
  // "You may discard your hand. If you do, draw cards equal to …" (Narset, Jeskai Waymaster): the draw happens only if the hand is discarded (608.2c)
  if ((m = /(?:^|\.\s+)(you may )?discard your hand(?:\. If you do,|,? then) draw cards equal to ([^.]+?)\.?(?=$|\.)/i.exec(s))) return /\bopponent\b/i.test(m[2]) ? null : { expr: m[2].trim(), discard: true, may: !!m[1], said: m[0].replace(/^\.\s+/, '') };
  if (!(m = /(?:^|\.\s+)(?:Then )?(?:you )?draw cards equal to ([^.]+?)\.?(?=$|\.)/i.exec(s)) || /\bopponent\b/i.test(m[1])) return null;   // its own sentence: a condition before it ("If …, draw …") is not read here
  return { expr: m[1].trim(), said: m[0].replace(/^\.\s+/, '') };
}
function drawEqualOpt(de, obj, src) {
  const g = obj && obj.sourceId !== undefined ? ((findCard(obj.sourceId) || {}).card || null) : null;
  const cnt = () => { try { return countExpr(de.expr, g || { id: -1, name: src }); } catch (e) { return null; } };
  const n0 = cnt(), lead = de.discard ? 'Discard your hand, then draw' : 'Draw';
  return { label: n0 ? `${lead} ${n0.n} card${n0.n === 1 ? '' : 's'} (${n0.why})` : `${lead} cards equal to ${de.expr} (the app cannot count that: draw by hand)`, covers: String(de.said || '').split(/(?<=\.)\s+/).filter(Boolean),
    fn: () => { if (de.discard) { snap(); discardFromHand(state.hand.slice(), src); }   // the count is taken after the discard (608.2c: in order)
      const r = cnt(); if (!r) { toast('Count it yourself', `The app cannot count "${de.expr}". Draw the right number of cards by hand.`); render(); return; } if (!de.discard) snap(); const dd = drawCards(r.n); log(`${src}: drew ${dd} (${r.why})`); render(); } };
}
// "You may cast a spell with mana value 5 or less from your hand without paying its mana cost." (Rishkar's Expertise, Electrodominance with X, Kaho's
// "an instant or sorcery spell"). It is cast while the effect resolves (608.2g), so the permission is for that one card, now.
function freeHandRead(tx, obj) {
  const m = /\byou may cast (an? (?:([a-z ]+?) )?spell)(?: with mana value (\d+|X) or less| with mana value less than or equal to (\d+|X))? from your hand without paying its mana cost\b/i.exec(String(tx || ''));
  if (!m) return null; const kinds = m[2] ? m[2].toLowerCase().split(/ or |, /).map(x => x.trim()).filter(Boolean) : [];
  if (kinds.some(k => !/^(?:artifact|creature|enchantment|instant|sorcery|planeswalker|battle|kindred|noncreature|nonartifact|historic)$/.test(k))) return null;
  const mvw = m[3] || m[4]; let max = null;
  if (mvw) { if (/^\d+$/.test(mvw)) max = +mvw; else if (obj && obj.xValue !== undefined) max = +obj.xValue; else return null; }
  return { what: m[1], kinds, max };
}
function freeHandOk(fh, c) {
  if (!c || isLandName(c.name)) return false; const ty = (frontType(c) || '').toLowerCase();
  if (fh.max !== null && ((cardInfo(c.name) || {}).cmc || 0) > fh.max) return false;
  if (!fh.kinds.length) return true;
  return fh.kinds.some(k => k === 'noncreature' ? !/\bcreature\b/.test(ty) : k === 'nonartifact' ? !/\bartifact\b/.test(ty) : k === 'historic' ? /\b(?:artifact|legendary|saga)\b/.test(ty) : new RegExp('\\b' + k + '\\b').test(ty));
}
function freeHandOpt(fh, src) {
  return { label: `Cast ${fh.what}${fh.max !== null ? ` with mana value ${fh.max} or less` : ''} from your hand without paying its mana cost`, fn: () => {
    if (!state.hand.some(c => freeHandOk(fh, c))) { log(`${src}: no card in your hand can be cast this way`); toast('Nothing to cast', `No card in your hand is ${fh.what}${fh.max !== null ? ` with mana value ${fh.max} or less` : ''}.`); return; }
    pickFromHand({ n: 1, title: `${src}: cast a spell for free`, verb: 'cast', note: 'It is cast without paying its mana cost (rule 118.9). You may also choose none.', ok: c => freeHandOk(fh, c), choose: true, cancel: true,
      done: ids => { const id = ids && ids[0]; const f = id !== undefined && findCard(id); if (!f || f.zone !== 'hand') return;
        state.freeHand = { id, src, turn: state.turn }; f.card.wantAlt = 'free|' + `Without paying its mana cost (${src})`; castSpell(id); } });
  } };
}
// "As an additional cost to cast this spell, pay X life." (Toxic Deluge, Hatred, Snuff Out's kin): X is chosen as it is cast (107.3, 601.2b) with the life
// stepper, and that life is paid with the rest of the cost.
const lifeXCost = c => (additionalCosts(c).req.comps || []).some(k => k.k === 'life' && k.x);
function castLifeX(c, go) {
  const t = String(cardText(c) || '').replace(/\([^)]*\)/g, '').split('\n').filter(l => !/^As an additional cost/i.test(l.trim())).join(' ').slice(0, 140);
  askLifeAmount(c.name, v => `X = ${v}`, { note: `As an additional cost to cast ${c.name}, pay X life. X is the number you choose (rule 107.3), from 0 up to your life total.${t ? ' ' + t : ''}`, noneText: 'X = 0' })
    .then(v => { c.xPlan = v; go(); });
}
// "If you would create a Clue, Food, or Treasure token, instead create one of each." (Academy Manufactor, 614.1a). Each of these effects turns every
// one of those tokens into one of each, so with two of them one Treasure becomes three of each.
const OF_EACH_RE = /^If you would create an? ([A-Z]\w+), ([A-Z]\w+), or ([A-Z]\w+) token, instead create one of each\.?$/;
function ofEachSplit(d, n) {
  if (!state || !d || d._ofEach || n <= 0) return null; let set = null, k = 0;
  for (const g of state.battlefield) for (const ln of String(cardText(g) || '').replace(/\([^)]*\)/g, '').split('\n')) {
    const m = OF_EACH_RE.exec(ln.trim()); if (!m) continue; const s = [m[1], m[2], m[3]];
    if (!s.some(x => x.toLowerCase() === String(d.name).toLowerCase())) continue;
    if (set && s.join() !== set.join()) continue; set = s; k++;
  }
  if (!k) return null; const each = n * Math.pow(3, k - 1);
  log(`Replacement effect (rule 614.1a): instead of ${n} ${d.name} token${n === 1 ? '' : 's'}, ${each} of each: ${set.join(', ')}`);
  return set.map(nm => { const pre = TOKEN_PRE[nm.toLowerCase()]; const d2 = String(d.name).toLowerCase() === nm.toLowerCase() ? Object.assign({}, d) : { name: nm, pt: '', col: [], types: (pre && pre.types) || ['Artifact'], subs: [nm.toLowerCase()], tx: (pre && pre.tx) || '', type: 'Token Artifact \u2014 ' + nm }; d2._ofEach = true; return [d2, each]; });
}
// ---- v0.99.145
// "Choose a color. Add an amount of mana of that color equal to <amount>." (Nykthos, Shrine to Nyx and Nyx Lotus: your devotion to that color; Three Tree
// City: the creatures you control of the chosen type). A mana ability (605.1a): it is activated and resolves at once.
const CHOOSE_ADD_RE = /^Choose a colou?r\. Add an amount of mana of that colou?r equal to ([^.]+)\.?$/i;
function chooseAddOpt(tx, obj, src) {
  const m = CHOOSE_ADD_RE.exec(String(tx || '').replace(/\([^)]*\)/g, '').replace(/\s+/g, ' ').trim()); if (!m) return null;
  const g = obj && obj.sourceId !== undefined && obj.sourceId !== -1 ? ((findCard(obj.sourceId) || {}).card || null) : null;
  const amount = col => { const e = m[1].replace(/\bthat colou?r\b/i, COLOR_NAME[col] || 'that color'); try { return countExpr(e, g || undefined); } catch (err) { return null; } };
  return { label: `Choose a color and add mana of it equal to ${m[1]}`, covers: m[0].split(/(?<=\.)\s+/), fn: () => openManaChoice({ name: src }, col => { if (!col) return; const r = amount(col);
    if (!r) { toast('Count it yourself', `The app cannot count "${m[1]}". Add the mana by hand.`); return; } snap(); addFloatingMana(col, r.n, null, g); log(`${src}: added ${r.n} {${col}} (${r.why})`); render(); }, MA_ANY.slice()) };
}
// "Look at the top card of your library. If it's a creature card of the chosen type, you may reveal it and put it into your hand." (Herald's Horn, Gathering Stone)
const TOP_PEEK_RE = /\blook at the top card of your library\. If it's an? ([^.,]+?), you may reveal it and put it into your hand\.?(?:\s*If you don't put the card into your hand, you may put it into your graveyard\.?)?/i;
function topPeekOk(f, c, g) {
  if (!c) return false; const ti = permTypeInfo(c), words = f.toLowerCase().replace(/\bcard\b/g, ' ').trim();
  return words.split(/\s+or\s+/).some(alt => { let a = alt.trim(), sub = null;
    if (/\bof the chosen type$/.test(a)) { if (!g || !g.chosen) return false; sub = String(g.chosen).toLowerCase(); a = a.replace(/\s*of the chosen type$/, ''); }
    if (sub && !(ti.subs.has(sub) || /\bchangeling\b/i.test(cardText(c) || ''))) return false;
    return a.split(/\s+/).filter(Boolean).every(w => /^non/.test(w) ? !ti.types.has(w.slice(3)) && !ti.subs.has(w.slice(3)) : ti.types.has(w) || ti.subs.has(w)); });
}
function topPeekOpt(tx, obj, src) {
  const m = TOP_PEEK_RE.exec(String(tx || '').replace(/\([^)]*\)/g, '')); if (!m) return null;
  const g = obj && obj.sourceId !== undefined && obj.sourceId !== -1 ? ((findCard(obj.sourceId) || {}).card || null) : null;
  const gyToo = /into your graveyard/i.test(m[0]), toGy = async top => { if (!gyToo || state.library[0] !== top) return; const j = await appChoose(src, `You didn't put ${top.name} into your hand. You may put it into your graveyard.`, ['Put it into your graveyard', 'Leave it on top']); if (j === 0 && state.library[0] === top) { snap(); state.library.shift(); state.graveyard.push(top); log(`${src}: put ${top.name} into your graveyard`); render(); } };
  return { label: `Look at the top card of your library; if it's ${/^[aeiou]/i.test(m[1]) ? 'an' : 'a'} ${m[1]}, you may put it into your hand${gyToo ? ' (if you don\'t, you may put it into your graveyard)' : ''}`, covers: m[0].replace(/^look/, 'Look').split(/(?<=\.)\s+/).map(x => /\.$/.test(x) ? x : x + '.'), ownMay: true, fn: async () => {
    const top = state.library[0]; if (!top) { log(`${src}: your library is empty`); return; }
    if (!topPeekOk(m[1], top, g)) { log(`${src}: you look at the top card of your library (it stays there)`); await appChoose(src, `The top card of your library is ${top.name}. It isn't ${/^[aeiou]/i.test(m[1]) ? 'an' : 'a'} ${m[1]}${gyToo ? '' : ', so it stays on top'}.`, ['OK']); await toGy(top); return; }
    const i = await appChoose(src, `The top card of your library is ${top.name}, ${/^[aeiou]/i.test(m[1]) ? 'an' : 'a'} ${m[1]}. You may reveal it and put it into your hand.`, ['Put it into your hand', 'Leave it on top']);
    if (i === 0 && state.library[0] === top) { snap(); state.library.shift(); state.hand.push(top); log(`${src}: revealed ${top.name} and put it into your hand`); render(); } else { log(`${src}: ${top.name} stays on top of your library`); await toGy(top); } } };
}
// "Put your commander into your hand from the command zone." (Command Beacon)
function cmdToHandOpt(tx, src) {
  if (!/\bput your commander into your hand from the command zone\b/i.test(String(tx || ''))) return null;
  return { label: 'Put your commander into your hand from the command zone', fn: async () => {
    const cs = (state.command || []).filter(c => c.isCommander); if (!cs.length) { log(`${src}: your commander isn't in the command zone, so nothing happens`); toast(src, "Your commander isn't in the command zone."); return; }
    const k = cs.length === 1 ? 0 : await appChoose(src, 'Which commander do you put into your hand?', cs.map(c => c.name)); const c = cs[k]; if (!c) return;
    snap(); state.command.splice(state.command.indexOf(c), 1); state.hand.push(c); log(`${src}: put ${c.name} into your hand from the command zone (its commander tax stays, rule 903.8)`); render(); } };
}
// Mana Drain: "Counter target spell. At the beginning of your next main phase, add an amount of {C} equal to that spell's mana value." A delayed triggered
// ability (603.7) made as it resolves; it triggers as your next main phase begins.
function nextMainManaOpt(tx, obj, src) {
  if (!/\bAt the beginning of your next main phase, add an amount of \{C\} equal to that spell's mana value\b/i.test(String(tx || ''))) return null;
  const t = obj && Array.isArray(obj.targets) && obj.targets.find(x => x && x.kind !== 'player'), sp = t && (state.stack.find(x => x.id === t.id) || t);
  const mv = sp ? (sp.copy ? ((cardInfo(sp.name) || {}).cmc || 0) : sp.token ? 0 : ((cardInfo(sp.name) || {}).cmc || 0)) : 0;
  return { label: `At the beginning of your next main phase, add ${mv} {C}`, covers: ['At the beginning of your next main phase, add an amount of {C} equal to that spell\'s mana value.'], fn: () => { (state.delayedMana = state.delayedMana || []).push({ n: mv, src, srcId: obj.sourceId || null }); log(`${src}: at the beginning of your next main phase, you add ${mv} {C}`); } };
}
function delayedManaRun() {
  if (!state || !state.delayedMana || !state.delayedMana.length) return; const list = state.delayedMana; state.delayedMana = [];
  for (const e of list) { const tx = e.n ? `Add ${'{C}'.repeat(e.n)}.` : 'Add no mana.'; state.pendingTriggers.push({ kind: 'ability', cardId: e.srcId, cardName: e.src, text: `At the beginning of your next main phase, ${tx[0].toLowerCase() + tx.slice(1)}`, effect: tx, special: null, optional: false, why: `${e.src} made a delayed triggered ability as it resolved; your main phase has begun, so it triggers (rule 603.7).` }); }
}
// Path of Ancestry: "When that mana is spent to cast a creature spell that shares a creature type with your commander, scry 1." The ability triggers
// when the mana is spent (106.12 / 603.2), and goes on the stack above the spell.
const SPENT_RE = /\bWhen that mana is spent to cast a creature spell that shares a creature type with your commander, (.+?)\.?$/i;
function cmdSubs() { const out = new Set(); for (const z of ['command', 'battlefield', 'graveyard', 'exile', 'hand', 'library']) for (const c of (state && state[z]) || []) if (c.isCommander) { try { permTypeInfo(c).subs.forEach(x => out.add(x)); } catch (e) { /* no type line */ } } return out; }
function sharesCmdType(sp) { if (!sp) return false; let ti; try { ti = permTypeInfo(sp); } catch (e) { return false; } if (!ti.types.has('creature')) return false; const cs = cmdSubs(); if (!cs.size) return false;
  if (/\bchangeling\b/i.test(cardText(sp) || '')) return true; return [...ti.subs].some(x => cs.has(x)); }
function spentTrigOf(card) { const tx = String(cardText(card) || '').replace(/\([^)]*\)/g, ''); for (const ln of tx.split('\n')) { const m = SPENT_RE.exec(ln.trim().split(/(?<=\.)\s+/).slice(1).join(' ')); if (m) return m[1]; } return null; }
function spentTrigFire(card, sp) { const eff = spentTrigOf(card); if (!eff || !sharesCmdType(sp)) return;
  { const ef = eff[0].toUpperCase() + eff.slice(1) + '.'; state.pendingTriggers.push({ kind: 'ability', cardId: card.id, cardName: card.name, text: `When that mana is spent to cast a creature spell that shares a creature type with your commander, ${eff}.`, effect: ef, special: null, optional: false, why: `Mana from ${card.name} was spent to cast ${sp.name} (rule 603.2).` }); } log(`${card.name}: its mana was spent on ${sp.name}, a creature spell that shares a creature type with your commander, so its ability triggers`); }
// mana floated by hand: remembered until it is spent on a spell (or empties)
function spentTrigNote(card, col) { if (!spentTrigOf(card)) return; (state.spentMana = state.spentMana || []).push({ id: card.id, name: card.name, col, mark: (state.manaPool || {})[col] || 0 }); }
function spentTrigOnCast(sp) {
  if (!state || !state.spentMana || !state.spentMana.length) return; const keep = [];
  for (const e of state.spentMana) { const now = (state.manaPool || {})[e.col] || 0; if (now >= e.mark) { keep.push(e); continue; }
    const card = (findCard(e.id) || {}).card || { id: e.id, name: e.name };   // that mana was spent: the ability is the land's even if the land has left (it still triggers)
    if (sharesCmdType(sp) || now === 0) { spentTrigFire(card, sp); continue; } keep.push(Object.assign(e, { mark: now })); }
  state.spentMana = keep;
}
