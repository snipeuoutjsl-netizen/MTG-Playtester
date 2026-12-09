// ---- v0.99.139 plain sentences, one at a time, in the order printed (CR 608.2c), each with its own targets. Found by the card-behaviour sweep (tests/behaviour.js):
//  - sentences nothing carried out: "Put a -1/-1 counter on target creature." "Each player mills three cards." "Target player mills ten cards." "Discard a card." (from a
//    triggered or activated ability) "Each player / target player sacrifices a creature of their choice." "Put target card from your graveyard on top of your library."
//  - "Return target instant or sorcery card from your graveyard to your hand." from a triggered or activated ability asked again instead of using the target (601.2c, 608.2b)
//  - the same sentence printed three times (Seeds of Strength) was done once; "Destroy target creature. All creatures get -3/-3" gave -3/-3 to the target only
const PLS_N = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)';
const PLS_WHO = '(each player|each opponent|target player|target opponent|you)';
const plsWho = (w, obj) => { w = String(w || 'you').toLowerCase(); if (w === 'you') return { me: true }; if (w === 'each player') return { me: true, opp: true }; if (w === 'each opponent') return { opp: true }; const t = (obj.targets || [])[0]; if (!t) return { ask: true, opp: w === 'target opponent' }; return t.id === 'you' ? { me: true } : { opp: true }; };
const plsS = (n, w) => `${n === 1 ? (/^[aeiou]/i.test(w) ? 'an' : 'a') : n} ${w}${n === 1 ? '' : 's'}`;
// "creature", "nontoken creature", "artifact or creature", "creature or planeswalker": what a player sacrifices, or null when a word is not understood
function plsSacPhrase(tx) { const f = nphScan(' ' + tx); return f && !f.unread && f.ctrl === 'any' && f.len >= (' ' + tx).trimEnd().length && f.alts.every(a => !a.player) ? f : null; }
const PLS_GAP = [
  // counters that make a creature smaller (CR 122.1a, 122.3)
  { re: new RegExp('^put ' + PLS_N + ' -1/-1 counters? on (?:up to one )?(?:another )?target [^.]+$', 'i'), target: true, make: (m, src, obj) => { const n = wnum(m[1]), ts = obj.targets || []; return { label: ts.length ? ts.map(t => `Put ${plsS(n, '-1/-1 counter')} on ${t.name}`).join(', ') : `Put ${plsS(n, '-1/-1 counter')} on the target`, run: next => { for (const t of ts) { const c = t.kind === 'perm' && !t.gone ? (findCard(t.id) || {}).card : null; if (c) { addCounter(c.id, n, 'minus'); log(`${src}: put ${plsS(n, '-1/-1 counter')} on ${c.name}`); } else log(`${src}: ${plsS(n, '-1/-1 counter')} on ${t.name} (apply it at the table)`); } runToughnessSBA(); next(); } }; } },
  // milling (701.17)
  { re: new RegExp('^' + PLS_WHO + ' mills? ' + PLS_N + ' cards?$', 'i'), make: (m, src, obj) => { const w = plsWho(m[1], obj), n = wnum(m[2]); return { label: w.ask ? `Target player mills ${plsS(n, 'card')}` : w.me && w.opp ? `Each player mills ${plsS(n, 'card')}` : w.me ? `Mill ${plsS(n, 'card')}` : `Your opponent mills ${n === 1 ? 'a card' : n + ' cards'} (their library is not tracked in a goldfish game)`, run: next => { if (w.opp && !w.ask) log(`${src}: your opponent mills ${plsS(n, 'card')} (their library is not tracked here)`); if (w.me) { millCards(n); flushTriggers(); } next(); } }; } },
  // discarding (701.9)
  { re: new RegExp('^(?:(target player|target opponent|you) )?discards? ' + PLS_N + ' cards?$', 'i'), make: (m, src, obj) => { const w = plsWho(m[1], obj), n = wnum(m[2]); return { label: w.ask ? `Target player discards ${plsS(n, 'card')}` : w.me ? `Discard ${plsS(n, 'card')}` : `Your opponent discards ${plsS(n, 'card')}`, run: next => { if (!w.me) { log(`${src}: your opponent discards ${plsS(n, 'card')} (their hand is not tracked here)`); next(); return; }
    if (!state.hand.length) { log(`${src}: you have no cards to discard`); next(); return; } pickFromHand({ n, title: src, verb: 'discard', note: `${src}: discard ${plsS(n, 'card')}`, done: ids => { snap(); for (const id of ids) { const c = (findCard(id) || {}).card; if (c) { moveCard(id, 'graveyard'); log(`${src}: discarded ${c.name}`); } } render(); next(); } }); } }; } },
  // sacrificing (701.21): the player who sacrifices chooses
  { re: new RegExp('^(?:(each player|each opponent|target player|target opponent|you) )?sacrifices? ' + PLS_N + ' ([a-z ,-]+?)(?: of (?:their|your) choice)?$', 'i'), make: (m, src, obj) => { const f = plsSacPhrase(m[3]); if (!f || /^(?:another|other)\b/i.test(m[3])) return null; const w = plsWho(m[1], obj), n = wnum(m[2]), word = m[3].trim().replace(/s$/, '');
    return { label: w.ask ? `Target player sacrifices ${plsS(n, word)}` : w.me && w.opp ? `Each player sacrifices ${plsS(n, word)} (you choose yours)` : w.me ? `Sacrifice ${plsS(n, word)}` : `Your opponent sacrifices ${plsS(n, word)}`, run: next => { if (w.opp && !w.ask) log(`${src}: your opponent sacrifices ${plsS(n, word)} of their choice (their permanents are not tracked here)`); if (!w.me) { next(); return; }
      const cands = state.battlefield.filter(c => !c.opp && nphMatch(c, f)), k = Math.min(n, cands.length), go = picked => { snap(); simultaneously(() => { for (const c of picked) { log(`${src}: you sacrificed ${c.name}`); asSacrifice(c.id, () => leaveBattlefield(c, 'graveyard')); } }); render(); flushTriggers(); next(); };
      if (!k) { log(`${src}: you have no ${word} to sacrifice`); next(); return; } if (cands.length <= k) { go(cands); return; }
      openPickCards({ title: `${src}: sacrifice ${plsS(k, word)}`, note: `Choose ${plsS(k, word)} you control to sacrifice.`, cards: cands, max: k, min: k, done: go }); } }; } },
  // a target card in a graveyard goes where the sentence says
  { re: /^(?:return|put) (?:another )?target ((?:(?!\btarget\b)[^.])*?)cards?((?:\s+with\s+[^.]*?)?) (?:from|in) (your|a|any) graveyard (?:to|onto|on) (your hand|the battlefield(?: tapped)?(?: under your control)?|the top of your library|top of your library|the bottom of your library)$/i, target: true, make: (m, src, obj) => { const ts = (obj.targets || []).filter(t => t.kind === 'gy' || t.id === 'opp-gy'), where = m[4].toLowerCase(), hand = /hand/.test(where), bf = /battlefield/.test(where), tapped = /tapped/.test(where), bottom = /bottom/.test(where), to = hand ? 'your hand' : bf ? 'the battlefield' + (tapped ? ' tapped' : '') : bottom ? 'the bottom of your library' : 'the top of your library';
    return { label: ts.length ? ts.map(t => `Return ${t.name} from the graveyard to ${to}`).join(', ') : `Return the target card from the graveyard to ${to}`, run: next => { for (const t of ts) { const i = state.graveyard.findIndex(x => x.id === t.id); if (t.kind !== 'gy' || i < 0) { log(t.kind === 'gy' ? `${src}: ${t.name} is no longer in the graveyard, so nothing happens to it` : `${src}: ${t.name} (apply it at the table)`); continue; }
      const x = state.graveyard[i]; if (bf) { snap(); state.graveyard.splice(i, 1); x.counters = { plus: 0, minus: 0 }; enterBattlefield(x, { from: 'graveyard', tapped: tapped || undefined, logMsg: `${src}: returned ${x.name} from the graveyard to the battlefield${tapped ? ' tapped' : ''}` }); } else { moveCard(x.id, hand ? 'hand' : 'library', hand ? undefined : bottom ? 'bottom' : 'top'); log(`${src}: ${x.name} went from the graveyard to ${to}`); } } render(); flushTriggers(); next(); } }; } },
  // "You draw a card and gain 1 life." (the same player, two actions)
  { re: new RegExp('^you draw ' + PLS_N + ' cards? and (gain|lose) (\\d+) life$', 'i'), make: (m, src) => { const n = wnum(m[1]), g = /gain/i.test(m[2]), k = +m[3]; return { label: `Draw ${plsS(n, 'card')}; ${g ? 'gain' : 'lose'} ${k} life`, run: next => { snap(); const d = drawCards(n); log(`${src}: drew ${d}`); changeLife(g ? k : -k, g); render(); next(); } }; } },
];
// Sentences about the target of the sentence just before them: "Destroy target nonblack creature. It can't be regenerated. You gain life equal to its toughness." (Sever Soul),
// "Destroy target artifact or enchantment. Its controller gains 4 life." (Nature's Claim), "Target creature gets -1/-1 until end of turn. Tap that creature." (Stabbing Pain).
// What left the battlefield is remembered as it last existed there (CR 608.2h). ctx.last = the targets, ctx.lki = what they were.
const PLS_IT = "(?:it|that creature|that permanent|that artifact|that land|that enchantment)", PLS_ITS = "(?:its|that creature's|that permanent's|that artifact's|that card's|that enchantment's)";
const plsCap = (ctx) => { for (const t of ctx.last || []) if (t.kind === 'perm') { const c = (findCard(t.id) || {}); if (c.card && c.zone === 'battlefield') { const p = ptCalc(c.card) || {}; ctx.lki[t.id] = { p: p.p, t: p.t, mv: c.card.token ? 0 : ((cardInfo(c.card.name) || {}).cmc || 0), opp: !!c.card.opp }; } } };
const PLS_DEP = [
  { re: new RegExp('^you (gain|lose) life equal to ' + PLS_ITS + ' (power|toughness|mana value)$', 'i'), make: (m, src, ctx) => ({ label: `${/gain/i.test(m[1]) ? 'Gain' : 'Lose'} life equal to its ${m[2].toLowerCase()}`, run: next => { for (const t of ctx.last || []) { const l = ctx.lki[t.id]; if (!l) { log(`${src}: you ${m[1].toLowerCase()} life equal to the ${m[2].toLowerCase()} of ${t.name} (it is not tracked here: change your life yourself)`); continue; } const n = Math.max(0, /power/i.test(m[2]) ? l.p : /tough/i.test(m[2]) ? l.t : l.mv) || 0, g = /gain/i.test(m[1]); changeLife(g ? n : -n, g); log(`${src}: you ${g ? 'gain' : 'lose'} ${n} life (the ${m[2].toLowerCase()} of ${t.name})`); } next(); } }) },
  { re: new RegExp('^its controller (gains|loses) (\\d+) life$', 'i'), make: (m, src, ctx) => ({ label: `Its controller ${m[1].toLowerCase()} ${m[2]} life`, run: next => { const g = /gain/i.test(m[1]), n = +m[2]; for (const t of ctx.last || []) { const mine = t.kind === 'perm'; if (mine) changeLife(g ? n : -n, g); else changeOppLife(g ? n : -n); log(`${src}: ${mine ? 'you' : 'your opponent'} ${g ? 'gain' : 'lose'}${mine ? '' : 's'} ${n} life (the controller of ${t.name})`); } next(); } }) },
  { re: new RegExp('^its controller draws ' + PLS_N + ' cards?$', 'i'), make: (m, src, ctx) => ({ label: `Its controller draws ${plsS(wnum(m[1]), 'card')}`, run: next => { for (const t of ctx.last || []) { if (t.kind === 'perm') { snap(); log(`${src}: you drew ${drawCards(wnum(m[1]))} (you controlled ${t.name})`); } else log(`${src}: your opponent draws ${plsS(wnum(m[1]), 'card')} (their hand is not tracked here)`); } render(); next(); } }) },
  { re: new RegExp('^(tap|untap) ' + PLS_IT + '$', 'i'), make: (m, src, ctx) => ({ label: `${/^t/i.test(m[1]) ? 'Tap' : 'Untap'} ${ctx.last && ctx.last.length ? ctx.last.map(t => t.name).join(', ') : 'it'}`, run: next => { for (const t of ctx.last || []) { if (t.kind !== 'perm') { log(`${src}: ${m[1].toLowerCase()} ${t.name} (apply it at the table)`); continue; } if (/^t/i.test(m[1])) tapByEffect(t.id, src); else untapByEffect(t.id); } next(); } }) },
];
const plsDep = (s, src, ctx) => { const t = plsClean(s); for (const g of PLS_DEP) { const m = g.re.exec(t); if (m) return g.make(m, src, ctx); } return null; };
// "It gains reach until end of turn." after "Untap target creature.": the same sentence about the same target
const PLS_ITGETS = new RegExp('^' + PLS_IT + " ((?:gets? [+-]\\d+/[+-]\\d+|gains? [a-z ,]+?)(?: and gains? [a-z ,]+?)? until end of turn)$", 'i');
// "You may discard a card. If you do, draw two cards.": the second part happens only if the first one was done (CR 608.2c, 608.2d). What stands before them happens either way:
// "Tweeze deals 3 damage to any target. You may discard a card. If you do, draw a card." drew the card without asking.
function plsMay(u, src, sub) {
  const P = plsClean(u.P).replace(/^you may /i, ''), Q = plsClean(u.Q).replace(/^if you do, /i, ''); if (PLS_COND.test(Q) || /\b(?:it|that|those|them)\b/i.test(Q) || parseTargetSpecs(Q).length) return null;
  const cap = s => s[0].toUpperCase() + s.slice(1), low = s => s[0].toLowerCase() + s.slice(1), pay = /^pay (\d+) life$/i.exec(P), other = /^sacrifice /i.test(P);   // a sacrifice has its own chooser, which can also choose nothing (src/59-linked-effects.js)
   let p = null;
  if (pay) p = { label: cap(P), run: next => { if (state.life < +pay[1]) log(`${src}: you don't have ${pay[1]} life to pay (119.4)`); else changeLife(-+pay[1]); next(); } }; else if (!other) p = plsGap(cap(P), src, sub);
  if (!p) return null;
  const g = plsGap(cap(Q), src, sub); let os = []; if (!g) { try { os = visibleOptions(effectOptions(cap(Q) + '.', sub)); } catch (e) { return null; } if (!os.length || os.some(o => typeof o.fn !== 'function' || o.special || !o.label) || (os.length > 1 && !/\band\b|,/.test(Q))) return null; }
  const qLabel = g ? g.label : os.map(o => o.label).join('; ');
  return { label: `You may ${low(P)}; if you do, ${low(qLabel)}`, run: next => { appChoose(src, `You may ${low(P)}. If you do, ${low(Q)}.`, [cap(P), "Don't"]).then(i => { if (i !== 0) { log(`${src}: you chose not to ${low(P)}`); next(); return; }
    const before = stateSig(); p.run(() => { if (stateSig() === before) { log(`${src}: that was not done, so "if you do" does nothing (608.2c)`); next(); return; } if (g) g.run(next); else plsRunAll(os, next); }); }); } };
}
function plsRunAll(os, next) { let k = 0; const go = () => { if (k >= os.length) { next(); return; } const o = os[k++]; if (typeof o.then === 'function') o.then(() => { render(); go(); }); else { const base = document.querySelectorAll('.modal').length; o.fn(); let w = 0; const wait = () => { if (chainBusy(base) && ++w < 4000) setTimeout(wait, 120); else go(); }; if (chainBusy(base)) setTimeout(wait, 120); else go(); } }; go(); }
// Sentences that are one instruction together: a "you may" with its "if you do", "It can't be regenerated" with the destroying, and "Look at the top four cards" with where they go.
function plsUnits(sents) {
  const out = []; for (let i = 0; i < sents.length; i++) { const s = sents[i], t = plsClean(s);
    if (/^you may /i.test(t) && /^if you do, /i.test(sents[i + 1] || '')) { out.push({ s, may: true, P: s, Q: sents[++i], all: [s, sents[i]] }); continue; }
    if (out.length && NOREGEN_RIDER.test(t)) { const u = out[out.length - 1]; if (u.may) return null; u.s += ' ' + s; u.all.push(s); continue; }
    if (/^look at the top \w+ cards? of your library$/i.test(t)) { const all = [s]; while (/^(?:put|you may put|you may reveal) /i.test(sents[i + 1] || '')) all.push(sents[++i]); out.push({ s: all.join(' '), all, look: true }); continue; }
    out.push({ s, all: [s] }); }
  return out;
}
const plsClean = s => String(s || '').trim().replace(/^Then,?\s+/i, '').replace(/\.$/, '').trim();
const PLS_QUICK = /-1\/-1 counter|\bmills?\b|\bdiscards?\b|\bsacrifices?\b|\bgraveyard\b|\byou draw\b/i;
const PLS_TRY = /\b(?:its controller|life equal to|tap|untap|if you do|look at the top)\b/i;   // worth a look by the sentence reader although none of its own sentences is there
function plsGap(s, src, obj) { const t = plsClean(s); if (!PLS_QUICK.test(t)) return null; for (const g of PLS_GAP) { const m = g.re.exec(t); if (m) { const o = g.make(m, src, obj || {}); if (o) return o; } } return null; }
const PLS_COND = /\byou may\b|\bchoose\b|\bX\b|\bunless\b|\bif\b|\binstead\b|\bany number\b|\bthis way\b|\bthat many\b|\bwhenever\b|\bwhen\b|•/i;
const PLS_MASS = /^(?:all|each|other|creatures|lands|artifacts|nonland|nontoken)\b[^.]*\b(?:gets?|gains?)\b/i;
// The whole effect as steps, or null when this reader should not take it (a sentence that depends on another, a choice, or nothing here that the other readers miss).
function plainSequence(tx, obj) {
  if (!obj || obj._seq || obj.special || obj.kw || !state) return null;
  const clean = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').replace(/,\s+then\s+(?=(?:discard|mill|sacrifice)\b)/gi, '. Then ').trim(); if (!clean || clean.length > 600 || /["“]/.test(clean) || PLS_COND.test(clean.replace(/\byou may ((?:(?!\byou may\b)[^.])+)\. If you do, /gi, '$1. '))) return null;
  const sents0 = clean.split(/(?<=\.)\s+/).map(x => x.trim()).filter(Boolean); if (!sents0.length || sents0.length > 6) return null; const units = plsUnits(sents0); if (!units) return null; const sents = units.map(u => u.s), deps = units.map((u, i) => i > 0 && !u.may && (plsDep(u.s, '', {}) ? 'dep' : PLS_ITGETS.test(plsClean(u.s)) ? 'it' : ''));
  for (let i = 1; i < units.length; i++) if (deps[i]) { let k = i - 1; while (k > 0 && deps[k]) k--; const ls = parseTargetSpecs(sents[k]); if (deps[k] || units[k].may || ls.length !== 1 || /\btarget [^.]*\b(?:spells?|cards?|abilit(?:y|ies)|players?|opponents?)\b/i.test(sents[k]) || /\bcreate\b|\btwo target\b/i.test(sents[k])) return null; }
  const src = obj.sourceName || 'Ability', norm1 = sents.map(x => plsClean(x).toLowerCase()), gapAt = sents.map(x => plsGap(x, src, { targets: undefined }) !== null), dup = new Set(norm1).size < norm1.length, tgt = sents.map(x => parseTargetSpecs(x).length), mayAt = units.some((u, i) => u.may && (i > 0 || (plsMay(u, src, Object.assign({}, obj, { _seq: true })) && !parseDrawDiscard(u.all.join(' ')))));
  const mass = sents.length > 1 && tgt.some(n => n) && sents.some((x, i) => !tgt[i] && PLS_MASS.test(plsClean(x)));
  if (!gapAt.some(Boolean) && !dup && !mass && !mayAt && !deps.includes('dep') && !(sents.length > 1 && units.some(u => u.look))) return null;
  if (sents.slice(1).some((x, i) => !deps[i + 1] && !/^Then\b/i.test(x) && DEP_SENT.test(x)) || sents.some(x => /^then (?:it|that|those|they)\b/i.test(x))) return null;
  const steps = [], ctx = { last: null, lki: {} }; let si = 0, lastT = null;
  for (let i = 0; i < sents.length; i++) {
    if (deps[i] === 'dep') { const c2 = { last: lastT, lki: ctx.lki }; steps.push(plsDep(sents[i], src, c2)); continue; }
    if (deps[i] === 'it') { const t2 = 'Target creature ' + PLS_ITGETS.exec(plsClean(sents[i]))[1] + '.', live = lastT && lastT.filter(x => x.kind !== 'perm' || x.id !== undefined); let o2 = []; try { o2 = visibleOptions(effectOptions(t2, Object.assign({}, obj, { text: t2, targets: live ? live.map(x => Object.assign({}, x, { spec: 0 })) : undefined, _seq: true, _tgtAsked: true }))); } catch (e) { return null; } if (!o2.length || o2.some(o => typeof o.fn !== 'function' || /^remember\b/i.test(o.label))) return null; steps.push({ label: o2.map(o => o.label).join('; '), run: next => plsRunAll(o2, next) }); continue; }
    if (units[i].may) { const st = plsMay(units[i], src, Object.assign({}, obj, { targets: [], target: undefined, _seq: true, _tgtAsked: true })); if (st) { steps.push(st); continue; }
      let o3 = []; try { o3 = effectOptions(units[i].all.join(' '), Object.assign({}, obj, { text: units[i].all.join(' '), targets: [], target: undefined, _seq: true, _tgtAsked: true })).filter(o => !o.hidden); } catch (e) { return null; } if (!o3.length || o3.length > 2 || o3.some(o => typeof o.fn !== 'function' || o.special || !o.label) || (o3.length === 2 && !/^Decline\b/.test(o3[1].label))) return null;
      steps.push({ label: 'You may: ' + o3[0].label, run: next => { appChoose(src, units[i].all.join(' '), o3.map(o => o.label)).then(k => { if (k === null || !o3[k] || /^Decline\b/.test(o3[k].label)) { log(`${src}: declined`); next(); } else plsRunAll([o3[k]], next); }); } }); continue; }
    const t = plsClean(sents[i]) + '.', mine = obj.targets ? obj.targets.filter(x => x.spec === undefined ? tgt[i] > 0 : x.spec >= si && x.spec < si + tgt[i]).map(x => Object.assign({}, x, { spec: (x.spec || 0) - si })) : undefined; si += tgt[i];
    if (tgt[i]) lastT = mine || null;
    if (tgt[i] && mine && (!mine.length || mine.every(x => x.gone))) { steps.push({ label: '', run: next => { log(`${src}: "${t}" does nothing, its target is gone or was not chosen (608.2b)`); next(); } }); continue; }
    const sub = Object.assign({}, obj, { text: t, targets: mine, target: mine && mine[0] && mine[0].kind === 'player' ? mine[0].id : undefined, _seq: true, _tgtAsked: true }), g = plsGap(sents[i], src, sub); if (g) { steps.push(g); continue; }
    let os = []; try { os = visibleOptions(effectOptions(t[0].toUpperCase() + t.slice(1), sub)); } catch (e) { return null; }
    if (!os.length || os.some(o => typeof o.fn !== 'function' || o.special || !o.label || /^remember\b/i.test(o.label)) || (os.length > 1 && !/\band\b|,/.test(t))) return null;
    const myT = mine; steps.push({ label: os.map(o => o.label).join('; '), run: next => { if (myT && myT.length) { ctx.last = myT; plsCap(ctx); } plsRunAll(os, next); } });
  }
  const label = steps.map(x => x.label).filter(Boolean).map((l, i) => (i && /^(?:You may|Its controller|Draw|Discard|Mill|Sacrifice|Put|Return|Destroy|Exile|Create|Gain|Lose|Scry|Surveil|Tap|Untap|Deal|Each|Your|Target)\b/.test(l) ? l[0].toLowerCase() + l.slice(1) : l)).join(', then ') || 'Its targets are gone', run = cb => { let k = 0; const next = () => { if (k >= steps.length) { holdSBA(false); render(); flushTriggers(); if (cb) cb(); return; } steps[k++].run(next); }; if (steps.length > 1) holdSBA(true); next(); };
  return [{ excl: true, full: true, covers: sents0.slice(), label, waitThen: true, ownMay: units.some(u => u.may) || undefined, fn: () => run(null), then: run }];
}
// One of those sentences beside others that are read elsewhere ("Put a -1/-1 counter on target creature. If it dies this turn, ..."): added when nothing else in the list does it.
function plainExtras(tx, obj, res) {
  if (!obj || obj._seq || obj.special || obj.kw || !state || !PLS_QUICK.test(tx)) return [];
  const clean = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim(), sents = clean.split(/(?<=\.)\s+/).map(x => x.trim()).filter(Boolean); if (sents.length < 2 || /["\u201c\u2022]/.test(clean)) return [];
  const labs = res.map(o => String((o && (o.label || o.summary)) || '')).join(' | '), out = [], src = obj.sourceName || 'Ability'; let si = 0;
  sents.forEach((s, i) => { const n = parseTargetSpecs(s).length, at = si; si += n; if (PLS_COND.test(s) || (i && DEP_SENT.test(s)) || /\bfor each\b|\bequal to\b/i.test(s)) return;
    const mine = obj.targets ? obj.targets.filter(x => x.spec === undefined ? n > 0 : x.spec >= at && x.spec < at + n).map(x => Object.assign({}, x, { spec: (x.spec || 0) - at })) : undefined; if (n && mine && !mine.some(x => !x.gone)) return;
    const verb = /-1\/-1/.test(s) ? /-1\/-1/ : /\bmills?\b/i.test(s) ? /mill/i : /\bdiscards?\b/i.test(s) ? /discard/i : /\bsacrifices?\b/i.test(s) ? /sacrific/i : /\bgraveyard\b/i.test(s) ? /graveyard/i : /draw/i; if (verb.test(labs)) return;
    const g = plsGap(s, src, Object.assign({}, obj, { targets: mine })); if (g) out.push({ covers: [s], label: g.label, fn: () => g.run(() => {}), then: cb => g.run(cb) }); });
  return out;
}
// The lines of an instant or sorcery that are no part of what it does as it resolves: keyword abilities about casting it, and "can't be countered".
// They stood in front of the first real sentence ("Convoke Destroy all nontoken creatures."), so nothing read it (Hour of Reckoning, Supreme Verdict, Set Adrift).
const PLS_CAST_LINE = /^(?:(?:Convoke|Delve|Improvise|Split second|Devoid|Retrace|Assist|Undaunted|Storm|Gravestorm|Rebound|Jump-start)(?:, (?:convoke|delve|improvise|split second|devoid|retrace|storm|rebound))*|(?:Cycling|Basic landcycling|Flashback|Affinity for)\b[^.]*|(?:This spell|~|[A-Z][^.]{0,60}) can't be countered(?: by [^.]+)?)\.?$/i;
function resolvingText(tx) { const L = String(tx || '').split('\n'); if (L.length < 2) return tx; const keep = L.filter(l => !PLS_CAST_LINE.test(l.replace(/\([^)]*\)/g, '').replace(/’/g, "'").trim())); return keep.length ? keep.join('\n') : tx; }
