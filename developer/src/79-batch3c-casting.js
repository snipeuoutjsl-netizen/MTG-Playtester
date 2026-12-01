// ---- v0.99.119 Keyword batch 3 (part 2, casting keywords), as the Comprehensive Rules (effective 6 November 2026) define them:
//  Cleave [cost] (702.148a): "You may cast this spell by paying [cost] rather than paying its mana cost" and "If this spell's cleave cost was paid,
//    change its text by removing all text found within square brackets in the spell's rules text." Chosen before targets (601.2b), like overload.
//    When the cleave cost isn't paid, the words in brackets are read as printed (the brackets are only marks).
//  Gift a [something] (702.174): "As an additional cost to cast this spell, you may choose an opponent" (the gift is promised). On an instant or
//    sorcery the gift happens before the spell's other effects (702.174j); on a permanent it is "When this permanent enters, if its gift cost was
//    paid, [effect]" (702.174b). The effects are defined in 702.174d-i. Text that applies only if the gift was promised, and its targets, are used
//    only then (702.174m). The opponent's cards and tokens are not tracked here, so the gift itself is done at the real table.
//  [Quality] offering (702.48a): "As an additional cost to cast this spell, you may sacrifice a [quality] permanent. If you chose to pay the
//    additional cost, this spell's total cost is reduced by the sacrificed permanent's mana cost, and you may cast this spell any time you could cast
//    an instant." The reduction follows 702.48c and 118.7.
//  Escape (702.138): a spell or permanent "escaped" if it was cast from a graveyard with escape (702.138b). "[This permanent] escapes with [counters]"
//    means "If this permanent escaped, it enters with [those counters]" (702.138c).

// ---- Cleave
const hasCleave = tx => /^Cleave\b/im.test(String(tx || ''));
function cleaveText(tx, cleaved) {
  const t = String(tx == null ? '' : tx); if (!hasCleave(t)) return t;
  const body = t.split('\n').filter(l => !/^Cleave\b/i.test(l.trim())).join('\n');
  return cleaved ? body.replace(/\s*\[[^\]]*\]/g, '').replace(/ +([.,;:])/g, '$1').replace(/\n{2,}/g, '\n').trim() : body.replace(/[[\]]/g, '');
}

// ---- Gift
const GIFT_EFFECTS = {   // 702.174d-i
  'a food': 'Your opponent creates a Food token', 'a card': 'Your opponent draws a card', 'a tapped fish': 'Your opponent creates a tapped 1/1 blue Fish creature token',
  'an extra turn': 'Your opponent takes an extra turn after this one', 'a treasure': 'Your opponent creates a Treasure token', 'an octopus': 'Your opponent creates an 8/8 blue Octopus creature token'
};
function giftInfo(c) {
  const tx = String((c && cardText(c)) || '').replace(/\([^)]*\)/g, ''); const m = /^Gift (an? [^\n.]+?)\s*$/im.exec(tx); if (!m) return null;
  const what = m[1].trim(), eff = GIFT_EFFECTS[what.toLowerCase()] || null;
  return { what, eff, label: `Gift ${what}` };
}
function giftLine(line, promised) {   // one line of rules text as it reads with the gift promised or not
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), out = [];
  for (const s0 of String(line).split(/(?<=\.)\s+/)) { const s = s0.trim(); let m;
    if ((m = /^If the gift was promised, instead (.+)$/i.exec(s)) || (m = /^If the gift was promised, (.+?) instead\.?$/i.exec(s))) { if (promised) { out.pop(); out.push(cap(m[1].replace(/\.?$/, '.'))); } continue; }
    if ((m = /^If the gift was promised, (.+)$/i.exec(s))) { if (promised) out.push(cap(m[1])); continue; }
    if ((m = /^If the gift wasn't promised, (.+)$/i.exec(s))) { if (!promised) out.push(cap(m[1])); continue; }
    out.push(s0);
  }
  return out.join(' ');
}
function giftText(tx, promised) {
  const t = String(tx == null ? '' : tx); if (!/^Gift\b/im.test(t)) return t;
  return t.split('\n').filter(l => !/^Gift\b/i.test(l.trim())).map(l => giftLine(l, promised)).filter(l => l.trim()).join('\n');
}
// The text the card reader checks: a Cleave card read normally (the brackets are only marks), a Gift card with the gift promised (every effect
// it can have). The keyword lines themselves stay.
function readerText(tx) {
  let t = String(tx == null ? '' : tx);
  if (hasCleave(t)) t = t.split('\n').map(l => (/^Cleave\b/i.test(l.trim()) ? l : l.replace(/[[\]]/g, ''))).join('\n');
  if (/^Gift\b/im.test(t)) t = t.split('\n').map(l => (/^Gift\b/i.test(l.trim()) ? l : giftLine(l, true))).join('\n');
  return t;
}
// The gift is promised (or not) as the spell is cast, before its targets (601.2b, 702.174m).
function openGiftChoice(c, gi, cb) {
  const m = modal(`Cast ${c.name}: promise a gift?`, { width: 520, sticky: true, onCancel: () => { delete c.giftChoice; } });
  const pick = v => { c.giftChoice = v; m.close(); cb(); };
  m.body.append(h('div', { class: 'psub', text: `${gi.label} (rule 702.174): as an additional cost you may choose an opponent. If you do, the gift is promised: ${gi.eff ? gi.eff.replace(/^Your opponent/, 'your opponent').toLowerCase() : 'they get the gift the card names'}${/^(?:Instant|Sorcery)/.test(frontType(c)) ? ' before the spell\'s other effects' : ' when it enters'}, and everything the card says "if the gift was promised" happens.` }));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => { delete c.giftChoice; m.close(); } }), h('button', { text: "Don't promise", onclick: () => pick(false) }), h('button', { class: 'primary', text: 'Promise the gift', onclick: () => pick(true) }));
}
function giftGive(c, gi) {   // the opponent's side is not tracked: say what they get
  const eff = (gi && gi.eff) || `Your opponent gets the gift (${gi ? gi.what : 'see the card'})`;
  log(`${c.name}: gift — ${eff.charAt(0).toLowerCase() + eff.slice(1)} (rule 702.174; your opponent's cards are not tracked here, so do it at the real table)`); toast(`${c.name}: gift`, `${eff}. Do it at the real table.`);
}
KW_EFFECTS['gift'] = obj => [{ full: true, label: `Gift: ${(obj.giftEff || 'your opponent gets the gift').replace(/^Your/, 'your')}`, fn: () => { const f = findCard(obj.sourceId); giftGive(f ? f.card : { name: obj.sourceName }, giftInfo(f ? f.card : null)); } }];
function giftEnters(c) {   // 702.174b: "When this permanent enters, if its gift cost was paid, [effect]"
  const gi = giftInfo(c); if (!gi || !c.giftPromised) return;
  queueTrigger({ kind: 'ability', cardId: c.id, cardName: c.name, special: 'kw', kw: 'gift', giftEff: gi.eff, n: 0, optional: false, text: `${gi.label} (keyword, CR 702.174b): when this permanent enters, if its gift cost was paid, ${gi.eff ? gi.eff.toLowerCase().replace(/^your opponent/, 'the chosen player') : 'the chosen player gets the gift'}.`, effect: gi.eff ? gi.eff + '.' : 'The chosen player gets the gift.', why: `You promised the gift as you cast ${c.name}.` });
}

// ---- Offering
function offeringInfo(c) { const tx = String((c && cardText(c)) || '').replace(/\([^)]*\)/g, ''); const m = /^([A-Z][A-Za-z'-]+(?: [A-Z][A-Za-z'-]+)?) offering\s*$/m.exec(tx); return m ? { quality: m[1], q: m[1].toLowerCase() } : null; }
function offeringCands(c) {
  const oi = offeringInfo(c); if (!oi || !state) return [];
  return state.battlefield.filter(x => { if (x.id === c.id || x.opp) return false; const ti = permTypeInfo(x); return ti.subs.has(oi.q) || ti.subs.has(oi.q.replace(/s$/, '')) || (ti.changeling && CREATURE_TYPES.some(t => t.toLowerCase() === oi.q)); });
}
// A cost reduced by a permanent's mana cost (702.48c + 118.7): generic reduces generic; a colored or colorless symbol reduces that type, and any
// excess reduces generic (118.7b-d); a hybrid symbol reduces the half the payer picks, here the half that reduces more (118.7e); Phyrexian reduces
// its color (118.7f); snow reduces generic (118.7g).
function reduceByManaCost(mana, by) {
  const p = manaCostParts(mana), q = manaCostParts(by), cols = p.colors.slice(); let g = p.generic, excess = q.generic;
  const take = sym => { const i = cols.indexOf(sym); if (i >= 0) { cols.splice(i, 1); return true; } return false; };
  for (const sym of q.colors) if (!take(sym)) excess++;
  for (const hb of q.hyb) {
    if (hb.sym === 'S') { excess++; continue; }
    if (hb.phy) { if (!take(hb.opts[0])) excess++; continue; }
    const hit = hb.opts.find(o => cols.includes(o)); if (hit) { take(hit); continue; }
    excess += hb.two ? 2 : 1;
  }
  g = Math.max(0, g - excess);
  return (g ? `{${g}}` : '') + cols.map(x => `{${x}}`).join('') + p.flexible.map(x => `{${x}}`).join('') || '{0}';
}
const permManaCost = x => (x && !x.token ? String((cardInfo(x.faceOf || x.name) || {}).mc || '').split(' // ')[0] : '');
function offeringOk(c) { return !!offeringInfo(c) && offeringCands(c).length > 0; }
function offeringBestMana(c, mana) { const cs = offeringCands(c); if (!cs.length) return mana; let best = mana; for (const x of cs) { const r = reduceByManaCost(mana, permManaCost(x)); if (symCmc(r) < symCmc(best)) best = r; } return best; }

// ---- Escape: "escapes with" counters become "enters with" when it escaped (702.138c)
function escapeCountersText(c, tx) {
  if (!c || !c.escaped) return tx;
  const m = /(?:^|\n|\.\s+)(?:~|it|this creature) escapes with ((?:an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\d+) (?:\+1\/\+1|[a-z]+) counters? on it)( instead)?\./i.exec(tx); if (!m) return tx;
  const t2 = m[2] ? tx.replace(/\benters(?: the battlefield)? with [^.]*?counters? on it\.?/i, '') : tx;
  const W = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
  const what = m[1].replace(/^(\w+)/, w => (/^\d+$/.test(w) ? w : String(W[w.toLowerCase()] || w)));
  return `~ enters with ${what}.\n` + t2;
}
