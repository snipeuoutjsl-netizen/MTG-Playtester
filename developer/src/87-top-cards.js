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
