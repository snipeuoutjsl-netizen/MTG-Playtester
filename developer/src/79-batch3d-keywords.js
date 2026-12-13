// ---- v0.99.130 Keyword batch 3 (part 2): Melee, Dethrone, Tribute, Champion, Partner, Companion. Each is read from the keyword itself (never from
// its reminder text) and does what the Comprehensive Rules (effective November 6, 2026) say it means:
//  Melee (702.121a, a triggered ability): "Whenever this creature attacks, it gets +1/+1 until end of turn for each opponent you attacked with a
//    creature this combat." Dethrone (702.105a): "Whenever this creature attacks the player with the most life or tied for most life, put a +1/+1
//    counter on this creature." Both are in KW_TRIGGERS (src/41); each instance triggers separately (702.121b, 702.105b), including an instance
//    another permanent or an effect gave the creature ("Other creatures you control have melee", "gains melee until end of turn").
//  Tribute N (702.104a, a static ability): "As this creature enters, choose an opponent. That player may put an additional N +1/+1 counters on it
//    as it enters." It is part of entering, so it does not use the stack, and it is decided before any "when this enters" ability is checked:
//    "if tribute wasn't paid" (702.104b) is an intervening "if" (603.4), so the ability does not trigger at all when tribute was paid.
//  Champion an [object] (702.72a, two triggered abilities): "When this permanent enters, sacrifice it unless you exile another [object] you control"
//    and "When this permanent leaves the battlefield, return the exiled card to the battlefield under its owner's control." They are linked (607.2k):
//    the second returns only the card the first exiled, when it resolves. A card exiled that way is "championed" (702.72c).
//  Partner (702.124): the five partner abilities let two legendary cards be your commanders; each has its own requirement and they can't be mixed
//    (702.124f). "Partner with [name]" is also "When this permanent enters, target player may search their library for a card named [name],
//    reveal it, put it into their hand, then shuffle" (702.124j).
//  Companion (702.139a): before the game you may reveal one card you own from outside the game whose companion condition your starting deck
//    fulfils. Once during the game, any time you have priority and the stack is empty, but only during a main phase of your turn, you may pay {3}
//    and put it into your hand: a special action, it doesn't use the stack (116.2g). The starting deck is the deck without the sideboard; in
//    Commander it still includes the commander (702.139b).

// ---- keywords that other permanents and effects can give (src/02 GRANTABLE reads "have <keyword>" and "gains <keyword> until end of turn")
for (const k of ['melee', 'dethrone', 'exalted', 'battle cry', 'mentor', 'training', 'riot']) if (!GRANTABLE.includes(k)) GRANTABLE.push(k);
// How many instances of a keyword a permanent has from something other than its own printed keyword lines: static abilities of other permanents
// (each source is one instance), its own conditional statics, effects ("gains melee until end of turn"), becoming something, soulbond.
function kwGrantCount(c, kw) {
  if (!state || !c) return 0; let n = 0;
  if (onBattlefield(c) && (permZone(c) === 'creatures' || ['indestructible', 'hexproof', 'shroud'].includes(kw))) {
    for (const e of statics()) {
      if (e.kind === 'cs' && e.g.id === c.id && e.kws.includes(kw) && csActive(e)) n++;
      else if (e.kind === 'cond' && e.g.id === c.id && e.kws.includes(kw) && condHolds2(e)) n++;
      else if (e.kind === 'kw' && e.subj.test(c) && e.items.some(it => it.kws.includes(kw) && condHolds(it.cond, c))) n++;
    }
  }
  n += (state.fx || []).filter(e => e.kind === 'kw' && e.targetId === c.id && e.kw === kw).length;
  if (c.becomes && (c.becomes.kws || []).includes(kw)) n++;
  if (sbKeywords(c).includes(kw)) n++;
  if (pairedKeywords(c).includes(kw)) n++;
  return n;
}
// The triggers of keywords a permanent was given (one per instance). Keywords with a number (annihilator 2) are only read from the card itself.
function kwGrantedTriggers(c) {
  const out = []; if (!state || !c || !onBattlefield(c)) return out;
  for (const k of KW_TRIGGERS) {
    if (!GRANTABLE.includes(k.kw)) continue;
    const n = kwGrantCount(c, k.kw); if (!n) continue;
    const from = kwGrant(c, k.kw) || 'an effect', kwName = k.kw.charAt(0).toUpperCase() + k.kw.slice(1);
    for (let i = 0; i < n; i++) out.push({ ev: k.ev, cond: k.cond, effect: k.text, line: `${kwName} (keyword, CR ${k.cr}, given by ${from}): ${k.text}`, filter: k.filter || '', optional: false, special: 'kw', kw: k.kw, n: 0, arg: '', test: k.test || null, from: 'given by ' + from });
  }
  return out;
}
// Melee: "for each opponent you attacked with a creature this combat". In a goldfish game you have one opponent and every attack is at that
// player (planeswalkers and battles of theirs are not tracked), so once you have declared attackers you attacked one opponent.
function meleeOpponents() { return state && state.combat && (state.combat.attackers || []).length ? 1 : 0; }

// ---- Tribute
function tributeNs(c) { if (!c || c.token) return []; return kwItems(cardText(c)).map(it => /^tribute (\d+)$/i.exec(it.trim())).filter(Boolean).map(m => +m[1]); }
let tributeOpen = false;   // while the choice is open nothing goes on the stack (src/07 resolvePendingTrigger): its abilities wait for it
function openTributeChoice(id, n) {
  const f = findCard(id); if (!f || f.zone !== 'battlefield') { if (state.pendingTriggers.length) resolvePendingTrigger(); return; }
  const c = f.card, s = n === 1 ? '' : 's', m = modal(`${c.name}: tribute ${n}`, { width: 500, sticky: true, noClose: true });
  tributeOpen = true;
  m.body.append(h('div', { class: 'psub', text: `Tribute ${n} (rule 702.104a): as ${c.name} enters, you choose an opponent, and that player may put ${n} additional +1/+1 counter${s} on it. Your opponent decides, so make the choice for them. This is part of it entering: it does not use the stack.` }));
  const done = paid => {   // the choice is recorded (and the waiting abilities checked) before the window closes, as closing it lets the queue run
    c.tributePaid = !!c.tributePaid || paid;
    if (paid) { addCounter(c.id, n, 'plus'); log(`${c.name}: your opponent paid tribute, so it entered with ${n} additional +1/+1 counter${s} (rule 702.104a)`); }
    else log(`${c.name}: your opponent didn't pay tribute (rule 702.104b: "tribute wasn't paid" is true)`);
    tributeRecheck(c); tributeOpen = false; m.close(); render(); if (state.pendingTriggers.length) resolvePendingTrigger();
  };
  m.foot.append(h('button', { text: `Opponent pays tribute (${n} +1/+1 counter${s})`, onclick: () => done(true) }),
    h('button', { class: 'primary', text: "Opponent doesn't pay tribute", onclick: () => done(false) }));
}
// CR 603.4: an ability with an intervening "if" only triggers if the condition is true when the event happens. The tribute choice is part of the
// creature entering, so its "when this enters, if tribute wasn't paid" ability waiting to go on the stack is checked again now that the choice is known.
function tributeRecheck(c) {
  const q = state.pendingTriggers;
  for (let i = q.length - 1; i >= 0; i--) { const t = q[i]; if (t.kind !== 'ability' || t.cardId !== c.id) continue;
    const ii = interveningIf(t.effect, c); if (ii && ii.value === false) { q.splice(i, 1); log(`${c.name}: its ability does not trigger, because ${ii.cond} is not true (CR 603.4)`); } }
}

// ---- Champion
KW_TRIGGERS.push(
  { cr: '702.72', kw: 'champion', ev: 'etb-self', cond: 'Champion: when this permanent enters', text: 'When this permanent enters, sacrifice it unless you exile another [object] you control.' },
  { cr: '702.72', kw: 'champion', as: 'champion-return', ev: 'leaves-self', cond: 'Champion: when this permanent leaves the battlefield', text: 'When this permanent leaves the battlefield, return the exiled card to the battlefield under its owner\'s control.' }
);
// "a Kithkin", "an Elemental", "a Treefolk or Warrior", "a creature": a card type or a subtype (a changeling has every creature type, 702.73a)
function champObject(phrase) {
  const p = String(phrase || '').trim().replace(/^(?:an?|another)\s+/i, ''), alts = p.split(/\s+or\s+/i).map(w => w.trim().toLowerCase()).filter(Boolean);
  const TYPES = ['creature', 'artifact', 'enchantment', 'land', 'planeswalker', 'battle', 'permanent'];
  const test = c => { let ti; try { ti = permTypeInfo(c); } catch (e) { return false; }
    return alts.some(w => TYPES.includes(w) ? ti.types.has(w) : ti.subs.has(w) || ti.subs.has(singularWord(w)) || (ti.changeling && CREATURE_TYPES.some(x => x.toLowerCase() === w))); };
  return { desc: p || 'permanent', test };
}
KW_EFFECTS['champion'] = obj => {
  const what = champObject(obj.arg), cands = state.battlefield.filter(c => c.id !== obj.sourceId && !c.opp && what.test(c));
  const opts = cands.map(c => ({ full: true, label: `Exile ${c.name}: ${obj.sourceName} champions it`, fn: () => championExile(obj, c.id) }));
  opts.push({ full: true, label: cands.length ? `Exile nothing: sacrifice ${obj.sourceName}` : `You control no other ${what.desc}: sacrifice ${obj.sourceName}`, fn: () => sacrificeIt(obj, `champion: no other ${what.desc} was exiled`) });
  return opts;
};
function championExile(obj, id) {
  const x = findCard(id); if (!x || x.zone !== 'battlefield') { log(`${obj.sourceName}: that permanent is gone, so nothing is exiled`); return; }
  const card = x.card, src = findCard(obj.sourceId), here = !!src && src.zone === 'battlefield';
  moveCard(id, 'exile'); log(`${obj.sourceName}: exiled ${card.name} (champion, rule 702.72a)`);
  if (!card.token) (state.championed = state.championed || []).push({ srcId: obj.sourceId, srcName: obj.sourceName, cardId: card.id, cardName: card.name });   // a token ceases to exist in exile (111.7)
  if (here) fireTrigger('championed', { card, champ: src.card });
}
KW_EFFECTS['champion-return'] = obj => {
  const recs = (state.championed || []).filter(e => e.srcId === obj.sourceId);
  if (!recs.length) return [{ full: true, label: `Nothing was exiled with ${obj.sourceName}: nothing returns`, fn: () => log(`${obj.sourceName}: left the battlefield, but no card was exiled with its champion ability, so nothing returns`) }];
  return [{ full: true, label: `Return ${recs.map(e => e.cardName).join(' and ')} to the battlefield under its owner's control`, fn: () => {
    state.championed = state.championed.filter(e => !recs.includes(e));
    for (const e of recs) { const i = state.exile.findIndex(c => c.id === e.cardId); if (i < 0) { log(`${obj.sourceName}: ${e.cardName} is no longer in exile, so it does not return`); continue; }
      const [c] = state.exile.splice(i, 1); c.counters = { plus: 0, minus: 0 };
      enterBattlefield(c, { from: 'exile', logMsg: `${obj.sourceName} left the battlefield: ${c.name} returns from exile under its owner's control (champion, rule 702.72a)` }); } } }];
};
// A permanent that enters is a new object (400.7): nothing is exiled "with" it yet.
function championForget(c) { if (state && state.championed && c) state.championed = state.championed.filter(e => e.srcId !== c.id); }

// ---- Partner
// The partner abilities a card has (reminder text is not rules text): partner, partner—[text], partner with [name], choose a Background, Doctor's companion.
function partnerAbilities(name) {
  const i = cardInfo(name), out = { plain: false, text: [], with: [], background: false, doctor: false }; if (!i || !i.tx) return out;
  for (const raw of String(i.tx).split('\n//\n')[0].replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").split('\n')) {
    const l = raw.trim().replace(/\.$/, ''); let m;
    if ((m = /^Partner\s*—\s*(.+)$/.exec(l))) out.text.push(m[1].trim());
    else if ((m = /^Partner with (.+)$/.exec(l))) out.with.push(m[1].trim());
    else if (/^Choose a Background$/i.test(l)) out.background = true;
    else if (/^Doctor's companion$/i.test(l)) out.doctor = true;
    else if (!/[.:]/.test(l) && l.split(/,\s*/).some(k => /^partner$/i.test(k.trim()))) out.plain = true;
  }
  return out;
}
const nameFrontType = name => String((cardInfo(name) || {}).t || '').split(' // ')[0];
const isLegendaryBackground = name => { const t = nameFrontType(name); return /\bLegendary\b/.test(t) && /\bEnchantment\b/.test(t) && /—.*\bBackground\b/.test(t); };
const isLoneDoctor = name => { const t = nameFrontType(name); return /\bLegendary\b/.test(t) && /\bCreature\b/.test(t) && /—\s*Time Lord Doctor\s*$/.test(t); };   // 702.124m: no other creature types
// CR 702.124: may these two cards be your two commanders? -> { ok, how } or { ok: false, why }
function commanderPair(a, b) {
  const A = partnerAbilities(a), B = partnerAbilities(b), ia = cardInfo(a), ib = cardInfo(b);
  if (!ia || !ib) return { ok: null, why: `${!ia ? a : b} is not in the card database, so the pair can't be checked.` };
  if (A.plain && B.plain) return { ok: true, how: 'both have partner (rule 702.124h)' };
  { const same = A.text.find(x => B.text.some(y => norm(y) === norm(x))); if (same) return { ok: true, how: `both have partner—${same} (rule 702.124i)` }; }
  if (A.with.some(n => norm(n) === norm(b)) && B.with.some(n => norm(n) === norm(a))) return { ok: true, how: 'each has "partner with" naming the other (rule 702.124j)' };
  if ((A.background && isLegendaryBackground(b)) || (B.background && isLegendaryBackground(a))) return { ok: true, how: 'choose a Background with a legendary Background enchantment (rule 702.124k)' };
  if ((A.doctor && isLoneDoctor(b) && /\bCreature\b/.test(nameFrontType(a))) || (B.doctor && isLoneDoctor(a) && /\bCreature\b/.test(nameFrontType(b)))) return { ok: true, how: "Doctor's companion with a Time Lord Doctor (rule 702.124m)" };
  const has = (n, P) => [P.plain ? 'partner' : '', ...P.text.map(x => 'partner—' + x), ...P.with.map(x => 'partner with ' + x), P.background ? 'choose a Background' : '', P.doctor ? "Doctor's companion" : ''].filter(Boolean).join(', ') || 'no partner ability';
  return { ok: false, why: `${a} (${has(a, A)}) and ${b} (${has(b, B)}) can't be your two commanders: each partner ability has its own requirement, and different ones can't be combined (rule 702.124f).` };
}
// CR 903.3 + 702.124k: a legendary creature, Vehicle or Spacecraft with power/toughness, a card that says it can be your commander, or a legendary
// Background enchantment next to a commander with "choose a Background". -> '' or the reason it can't be a commander
function commanderLegalWhy(name, other) {
  const i = cardInfo(name); if (!i) return ''; const t = nameFrontType(name), tx = String(i.tx || '').replace(/\([^)]*\)/g, ' ');
  if (/\bcan be your commander\b/i.test(tx)) return '';
  if (isLegendaryBackground(name)) return other && partnerAbilities(other).background ? '' : `${name} is a Background: it can be a commander only next to one with "choose a Background" (rule 702.124k).`;
  if (/\bLegendary\b/.test(t) && (/\bCreature\b/.test(t) || /\bVehicle\b/.test(t) || (/\bSpacecraft\b/.test(t) && /\d/.test(i.pt || '')))) return '';
  return `${name} is not a legal commander: it must be a legendary creature, Vehicle or Spacecraft with power and toughness, or say it can be your commander (rule 903.3).`;
}
KW_EFFECTS['partner with'] = obj => {   // the target player was chosen as it went on the stack (src/09-targeting)
  const nm = obj.arg, tg = (obj.targets || []).find(t => t && t.kind === 'player');
  if (tg && tg.id === 'opp') return [{ full: true, label: `Your opponent may search their library for a card named ${nm} (their library is not tracked here)`, fn: () => log(`${obj.sourceName}: partner with ${nm}, your opponent was the target and may search their library`) }];
  const se = searchEffect(`Search your library for a card named ${nm}, reveal it, put it into your hand, then shuffle.`, obj.sourceName, obj);
  return [
    { full: true, label: `Search your library for a card named ${nm}, reveal it, put it into your hand, then shuffle`, fn: () => { if (se) afterSettled(() => se.fn()); } },   // the search window opens once this one has closed
    { full: true, label: "Don't search (you may)", fn: () => log(`${obj.sourceName}: partner with ${nm}, you chose not to search`) }];
};
// How the card reader describes these keywords (src/37): they are rules the app carries out, not reminders.
function batch3dLineNote(stripped, cardName) {
  const s = String(stripped || '').replace(/’/g, "'").replace(/\.$/, '').trim(); let m;
  if ((m = /^Partner with (.+)$/.exec(s))) return { kind: 'keyword', st: 'ok', note: `Partner with (rule 702.124j): ${m[1]} and this card may be your two commanders if each names the other (the Commander deck check reads it), and when this enters, the target player may search their library for ${m[1]}, reveal it, put it into their hand and shuffle.` };
  if (/^Partner(?:\s*—\s*.+)?$/.test(s) || /^Choose a Background$/i.test(s) || /^Doctor's companion$/i.test(s)) return { kind: 'keyword', st: 'ok', note: 'Partner ability (rule 702.124): it lets two legendary cards be your commanders when both meet the same partner ability\'s requirement. The Commander deck check reads it; different partner abilities can\'t be combined (702.124f).' };
  if ((m = /^Companion\s*—\s*(.+)$/.exec(s))) { const known = companionCheck(m[1], [], 60).ok !== null || /\bhas an activated ability\b/.test(m[1]); return { kind: 'keyword', st: known ? 'ok' : 'part', note: known ? 'Companion (rule 702.139a): put it in your deck list\'s Companion section. If your starting deck fulfils the condition it is revealed outside the game before the game; once, in your main phase with an empty stack, click it to pay {3} and put it into your hand (a special action).' : 'Companion (rule 702.139a): the app does not read this condition, so it can\'t check it for you.' }; }
  if (/^Champion an? .+$/i.test(s)) return { kind: 'keyword', st: 'ok', note: 'Champion (rule 702.72a): when it enters you exile another permanent of that kind you control or sacrifice it; when it leaves the battlefield, that card returns.' };
  if (/^Tribute \d+$/i.test(s)) return { kind: 'keyword', st: 'ok', note: 'Tribute (rule 702.104a): as it enters, your opponent may put that many +1/+1 counters on it; you make the choice for them. "If tribute wasn\'t paid" is checked after that choice.' };
  return null;
}

// ---- Companion
function companionText(name) { const i = cardInfo(name); if (!i || !i.tx) return ''; const m = /^Companion\s*—\s*(.+?)\.?$/m.exec(String(i.tx).split('\n//\n')[0].replace(/\([^)]*\)/g, ' ')); return m ? m[1].trim() : ''; }
// The mana cost a card has in a library: a split card's is both halves combined (709.4); any other card with faces has its front face's (712.8a, 715.4).
function libraryManaCost(i) { if (!i) return ''; if (!i.fml) return i.mc || ''; return /^(?:split|aftermath)$/.test(i.lo || '') ? i.fml.join('') : (i.fml[0] || ''); }
const COMP_PERMANENT = /\b(?:Artifact|Creature|Enchantment|Land|Planeswalker|Battle)\b/;
// Does the card have an activated ability (602.1: "[Cost]: [Effect.]")? A loyalty ability is one (606), an activated keyword is one (equip, cycling ...),
// and a land with a basic land type has its intrinsic mana ability (305.6). Abilities in quotation marks belong to something else.
const ACT_KEYWORDS = /^(?:equip|fortify|reconfigure|crew|station|saddle|cycling|[a-z]+cycling|basic landcycling|transmute|ninjutsu|commander ninjutsu|unearth|encore|level up|reinforce|scavenge|outlast|embalm|eternalize|transfigure|aura swap|craft with|specialize)\b/i;
function hasActivatedAbility(name) {
  const i = cardInfo(name); if (!i) return null;
  if (/\bLand\b/.test(nameFrontType(name)) && /—.*\b(?:Plains|Island|Swamp|Mountain|Forest)\b/.test(nameFrontType(name))) return true;
  for (const raw of String(i.tx || '').split('\n//\n')[0].replace(/\([^)]*\)/g, ' ').replace(/"[^"]*"/g, '""').split('\n')) {
    const l = raw.trim(); if (!l) continue;
    const body = l.replace(/^[A-Z][A-Za-z' ]+ — /, '');   // an ability word is only a label (207.2c): "Channel — {1}{G}, Discard this card: ..."
    if (/^[+−-]?\d+:\s*\S/.test(body)) return true;   // a loyalty ability (606.3)
    if (!/^(?:when|whenever|at|if|as long as)\b/i.test(body) && /^[^:]*?(?:\{[^}]+\}|\b(?:sacrifice|discard|pay|tap|untap|exile|remove|return|put|reveal|collect|forage|exert|waterbend)\b)[^:]*:\s*\S/i.test(body)) return true;
    if (!/[.:]/.test(l) || /^[A-Za-z ]+(?:—| \{)/.test(l)) for (const it of l.split(/,\s*/)) if (ACT_KEYWORDS.test(it.trim())) return true;
  }
  return false;
}
// Read a companion condition against the starting deck (a list of card names, one per card). -> { ok: true|false|null, why }
// null = the condition, or a card in the deck, can't be read, so the app does not decide for you.
function companionCheck(cond, deck, minSize) {
  const c = String(cond || '').replace(/’/g, "'").replace(/\.$/, '').trim(), infos = deck.map(n => ({ n, i: cardInfo(n) }));
  const unknown = infos.filter(x => !x.i).map(x => x.n); if (unknown.length) return { ok: null, why: `these cards are not in the card database: ${[...new Set(unknown)].slice(0, 4).join(', ')}` };
  const mv = x => x.i.cmc || 0, isLand = x => /\bLand\b/.test(nameFrontType(x.n)), fail = (bad, what) => bad.length ? { ok: false, why: `${[...new Set(bad.map(x => x.n))].slice(0, 4).join(', ')} ${what}` } : { ok: true, why: '' };
  let m;
  if ((m = /^Your starting deck contains only cards with (even|odd) mana values( and land cards)?$/i.exec(c))) { const even = /even/i.test(m[1]); return fail(infos.filter(x => !(m[2] && isLand(x)) && (mv(x) % 2 === 0) !== even), `${m[2] ? "aren't lands and " : ''}have ${even ? 'an odd' : 'an even'} mana value`); }
  if ((m = /^Your starting deck contains only cards with mana value (\d+) or (greater|less)( and land cards)?$/i.exec(c))) { const k = +m[1], ge = /greater/i.test(m[2]); return fail(infos.filter(x => !(m[3] && isLand(x)) && (ge ? mv(x) < k : mv(x) > k)), `${m[3] ? "aren't lands and " : ''}have mana value ${ge ? 'less than' : 'greater than'} ${k}`); }
  if ((m = /^Your starting deck contains at least (\w+) cards more than the minimum deck size$/i.exec(c))) { const k = CS_NUM(m[1]); if (!(k >= 0)) return { ok: null, why: 'the number is not readable' }; return deck.length >= minSize + k ? { ok: true, why: '' } : { ok: false, why: `the deck has ${deck.length} cards; it needs at least ${minSize + k} (the minimum ${minSize} plus ${k})` }; }
  if (/^No card in your starting deck has more than one of the same mana symbol in its mana cost$/i.test(c)) return fail(infos.filter(x => { const syms = libraryManaCost(x.i).match(/\{[^}]+\}/g) || []; return new Set(syms).size !== syms.length; }), 'have more than one of the same mana symbol in their mana cost');
  if ((m = /^Each (nonland|permanent|creature|nonland permanent|instant and sorcery) card in your starting deck (.+)$/i.exec(c))) {
    const sub = m[1].toLowerCase(), pick = infos.filter(x => { const t = nameFrontType(x.n); return sub === 'nonland' ? !/\bLand\b/.test(t) : sub === 'permanent' ? COMP_PERMANENT.test(t) : sub === 'creature' ? /\bCreature\b/.test(t) : sub === 'nonland permanent' ? COMP_PERMANENT.test(t) && !/\bLand\b/.test(t) : /\b(?:Instant|Sorcery)\b/.test(t); });
    const p = m[2].toLowerCase(); let q;
    if ((q = /^has mana value (\d+) or (less|greater)$/.exec(p))) { const k = +q[1], le = q[2] === 'less'; return fail(pick.filter(x => le ? mv(x) > k : mv(x) < k), `have mana value ${le ? 'greater than' : 'less than'} ${k}`); }
    if (p === 'has a different name') { const seen = new Set(), dup = []; for (const x of pick) { const k = norm(x.n); if (seen.has(k)) dup.push(x); seen.add(k); } return fail(dup, 'appear more than once'); }
    if (p === 'has an activated ability') { const r = pick.map(x => ({ x, a: hasActivatedAbility(x.n) })); if (r.some(y => y.a === null)) return { ok: null, why: 'a card could not be read' }; return fail(r.filter(y => !y.a).map(y => y.x), 'have no activated ability'); }
    if (p === 'shares a card type') { const TY = ['artifact', 'creature', 'enchantment', 'instant', 'land', 'planeswalker', 'sorcery', 'battle', 'kindred']; const sets = pick.map(x => new Set(TY.filter(w => new RegExp('\\b' + w + '\\b', 'i').test(nameFrontType(x.n).split('—')[0])))); const common = TY.filter(w => sets.every(s => s.has(w))); return common.length || !pick.length ? { ok: true, why: '' } : { ok: false, why: 'its nonland cards have no card type in common' }; }
    if ((q = /^is an? (.+) card$/.exec(p))) { const subs = q[1].split(/,\s*(?:or\s+)?|\s+or\s+/).map(w => singularWord(w.trim())).filter(Boolean); if (!subs.every(w => isKnownSubtype(w))) return { ok: null, why: 'a type in the condition is not readable' };
      return fail(pick.filter(x => { const t = nameFrontType(x.n), have = new Set(((t.split('—')[1]) || '').toLowerCase().split(/\s+/).filter(Boolean)), chg = /^Changeling\b/im.test(String(cardInfo(x.n).tx || '').replace(/\([^)]*\)/g, '')); return !chg && !subs.some(w => have.has(w)); }), `are not ${q[1]}`); }
  }
  return { ok: null, why: 'the app does not read this condition' };
}
// Before the game (startGame): reveal the card from the deck's Companion section if the starting deck fulfils its condition.
function companionReveal(deck) {
  if (!state) return; state.companionId = null; state.companionUsed = false;
  const want = (deck.side || []).filter(x => x.comp).map(x => x.name); if (!want.length) return;
  const startDeck = []; for (const { qty, name } of deck.main) { const r = resolve(name); for (let i = 0; i < qty; i++) startDeck.push(r ? r.name : name); }
  const minSize = state.cmdMode ? 100 : 60;   // 100.2a constructed, 903.5a Commander
  for (const nm of want) {
    const c = state.sideboard.find(x => norm(x.name) === norm((resolve(nm) || { name: nm }).name)); if (!c) continue;
    const cond = companionText(c.name); if (!cond) { state.log.push(`Companion: ${c.name} has no companion ability, so it can't be your companion (rule 702.139a).`); continue; }
    const r = companionCheck(cond, startDeck, minSize);
    if (r.ok === true) { state.companionId = c.id; c.companion = true; state.log.push(`Companion: you revealed ${c.name} from outside the game ("${cond}" holds for your starting deck, rule 702.139a). Once during the game, in a main phase of your turn with an empty stack, you may pay {3} to put it into your hand.`); return; }
    state.log.push(`Companion: ${c.name} was not revealed, because ${r.ok === false ? 'your starting deck does not fulfil "' + cond + '": ' + r.why : 'the app can\'t check "' + cond + '" (' + r.why + ')'}.`);
  }
}
function companionCard() { return state && state.companionId != null ? state.sideboard.find(c => c.id === state.companionId) || null : null; }
function companionWhyNot() {
  if (state.companionUsed) return 'You already put your companion into your hand this game (once during the game).';
  if (state.oppUpkeepNow || state.oppTurnNow) return 'Only during a main phase of your turn.';
  if (!isMainPhase()) return 'Only during a main phase of your turn.';
  if (state.stack.length) return 'Only while the stack is empty.';
  if (holdForTriggers() || state.discarding) return 'Only when you have priority: finish what is waiting first.';
  return '';
}
// The special action (116.2g): pay {3}, put the companion into your hand. It doesn't use the stack and can't be responded to.
function companionAction() {
  const c = companionCard(); if (!c) return;
  const why = companionWhyNot(); if (why) { toast(`${c.name}: companion`, why); return; }
  payManaThen(c, '{3}', 'Pay and put it into your hand', () => {
    const i = state.sideboard.findIndex(x => x.id === c.id); if (i < 0) return;
    state.sideboard.splice(i, 1); state.hand.push(c); state.companionUsed = true;
    log(`${c.name}: paid {3} and put your companion into your hand (a special action: it doesn't use the stack, rule 702.139a / 116.2g)`);
  });
}
function companionRender() {
  const pile = document.getElementById('pile-companion'); if (!pile) return;
  const c = companionCard(); pile.hidden = !c; if (!c) return;
  const el = document.getElementById('top-companion'), st = document.getElementById('compStack');
  if (el && el.dataset.id !== String(c.id)) { el.dataset.id = String(c.id); el.className = 'stacktop'; el.replaceChildren(); const im = cardArt(c);
    if (im) { const img = h('img', { src: im.front, alt: c.name, draggable: 'false' }); img.addEventListener('error', () => img.replaceWith(h('div', { class: 'mini' }, h('b', { text: c.name })))); el.append(img); }
    else el.append(h('div', { class: 'mini' }, h('b', { text: c.name }))); el.onmouseenter = () => showPreview(c); }
  if (st) { const why = companionWhyNot(); st.title = `Companion: ${c.name} (outside the game). ${why || 'Click to pay {3} and put it into your hand (a special action, rule 702.139a).'}`; st.classList.toggle('comp-ready', !why); }
}
