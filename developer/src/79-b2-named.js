// ---- v0.99.134 keyword actions Harness, Convert and Clash, with the keywords printed beside them (∞, Living metal, More Than Meets the Eye),
// as the Comprehensive Rules (6 November 2026) define them:
//  - 701.64a "Harness [this permanent]" means "If this permanent isn't harnessed, it becomes harnessed." 701.64b harnessed is a designation that
//    lasts until the permanent leaves the battlefield; it is not an ability and isn't copied. 702.186b "∞ — [Ability]" means "As long as this
//    permanent is harnessed, it has [ability]." So a ∞ line is part of what the permanent has only while it is harnessed (infText).
//  - 701.28a To convert a permanent, turn it so that its other face is up, following the transform rules 701.27a-g (701.28c-f): the same object;
//    only a double-faced permanent converts; never into an instant or sorcery face; an ability of the permanent converts it only if it hasn't
//    converted or transformed since the ability went on the stack. 701.27f: "transforms into" abilities trigger when it converts too.
//  - 702.161a Living metal: "During your turn, this permanent is an artifact creature in addition to its other types."
//  - 702.162a More Than Meets the Eye [cost]: "You may cast this card converted by paying [cost] rather than its mana cost" (an alternative cost).
//  - 701.30a To clash, a player reveals the top card of their library and may then put it on the bottom. 701.30b "Clash with an opponent" means
//    you and that opponent each clash. 701.30c the cards are revealed at the same time, the players decide in APNAP order, then the cards move.
//    701.30d a player wins if their card had a higher mana value than every other card revealed. The goldfish opponent's library isn't tracked,
//    so the app asks what they revealed (it never guesses who won).

// ---------------------------------------------------------------- Harness and ∞
function infText(c, tx) {
  tx = String(tx == null ? '' : tx); if (!/^\s*∞/m.test(tx)) return tx;
  const on = !!(c && c.harnessed && state && state.battlefield.includes(c));
  return tx.split('\n').filter(l => !/^\s*∞/.test(l) || on).map(l => l.replace(/^\s*∞\s*[—-]\s*/, '')).join('\n');
}
function infInfo(c, base) { if (!base || !base.tx || !/^\s*∞/m.test(base.tx)) return base; return Object.assign({}, base, { tx: infText(c, base.tx), ovr: true }); }
function harnessNow(id, src) {
  const f = findCard(id); if (!f || f.zone !== 'battlefield') { log(`${src}: it is no longer on the battlefield, so it can't become harnessed (rule 701.64b)`); return; }
  const c = f.card; if (c.harnessed) { log(`${src}: it is already harnessed, so nothing happens (rule 701.64a)`); return; }
  snap(); c.harnessed = true; state.actSeq = (state.actSeq || 0) + 1;
  log(`${src}: harnessed (rule 701.64a). Its ∞ ability is active as long as it stays on the battlefield (rule 702.186b)`); render(); flushTriggers();
}

// ---------------------------------------------------------------- Convert, Living metal, More Than Meets the Eye
function convertPerm(id, obj, src) {
  const f = findCard(id); src = String(src || '').split(' // ')[0];
  if (!f || f.zone !== 'battlefield') { log(`${src}: it is no longer on the battlefield, so it doesn't convert`); return false; }
  const c = f.card, nm = String(c.name).split(' // ')[0];
  if (!isTransformCard(c)) { log(`${nm} isn't a double-faced card, so it can't convert: nothing happens (rule 701.28d)`); return false; }
  const p = faceParent(c), to = c.face ? 0 : 1, face = p.fc[to];
  if (!face) return false;
  if (/\b(?:Instant|Sorcery)\b/.test(face.t || '')) { log(`${nm}: the face it would convert into is an instant or sorcery face, so nothing happens (rule 701.28e)`); return false; }
  if (obj && obj.tfAt !== undefined && (c.tfN || 0) !== obj.tfAt) { log(`${nm}: it has converted or transformed since this ability was put on the stack, so it doesn't convert again (rule 701.28f)`); return false; }
  snap(); setFace(c, to); c.tfN = (c.tfN || 0) + 1;   // the same object (701.28c); tfN counts its conversions and transformations (701.28f)
  log(`${nm} converted into ${String(c.name).split(' // ')[0]} (rule 701.28a)`);
  try { checkNoCounterTriggers(); } catch (e) { /* optional */ }
  fireTrigger('transformed', { card: c, converted: true });   // 701.27f: "transforms into" abilities trigger when it converts as well
  render(); return true;
}
// 702.161a: during your turn a permanent with living metal is an artifact creature as well. The goldfish game is your turn, except while the practice
// opponent takes its own (state.oppTurnNow).
function livingMetalOn(c) {
  if (!c || c.token || !state || state.oppTurnNow || !state.battlefield.includes(c)) return false;
  const i = cardInfo(c.name); return !!i && /^Living metal\b/im.test(String(i.tx || '').replace(/\([^)]*\)/g, ''));
}
function livingMetalType(c, t) {
  if (!t || /\bCreature\b/.test(t) || !livingMetalOn(c)) return t;
  return /\bArtifact\b/.test(t) ? t.replace(/\bArtifact\b/, 'Artifact Creature') : t.replace(/^((?:(?:Legendary|Snow) )*)/, '$1Artifact Creature ');
}
// 702.162a More Than Meets the Eye [cost]: an alternative cost that casts the card converted (its back face up, like a disturbed card, 702.146a)
function mtmteAlt(line, c) {
  const m = /^More Than Meets the Eye\s+((?:\{[^}]+\})+)\s*$/i.exec(line); if (!m) return null;
  const p = faceParent(c), bk = p && p.fc && p.fc[1]; if (!bk || p.mdfc || p.kind) return null;
  return { kind: 'mtmte', cr: '702.162', label: `More Than Meets the Eye: cast it converted (${String(bk.name).split(' // ')[0]})`, mana: m[1], comps: [] };
}
function mtmteCast(c) { if (setFace(c, 1)) log(`${c.faceOf || c.name}: cast converted for its More Than Meets the Eye cost, so the spell is ${c.name} (rule 702.162a)`); }

// ---------------------------------------------------------------- Clash
const CLASH_RE = /\bclash with (?:an opponent|defending player|target opponent|that player)\b/i;
const clashMV = c => { const i = c && cardInfo(c.name); return i ? (+i.cmc || 0) : 0; };
function clashRun(src, obj, cb) {
  const top = state.library[0], nm = top ? String(top.name).split(' // ')[0] : '', mv = top ? clashMV(top) : 0;
  const finish = (won, bottom) => {
    snap();
    if (top && bottom) { const i = state.library.indexOf(top); if (i >= 0) { state.library.splice(i, 1); state.library.push(top); } }
    state.actSeq = (state.actSeq || 0) + 1;
    log(`${src}: clash — you revealed ${top ? `${nm} (mana value ${mv})` : 'nothing (your library is empty)'}${top ? (bottom ? ' and put it on the bottom of your library' : ' and kept it on top') : ''}; you ${won ? 'won' : "didn't win"} the clash (rule 701.30)`);
    if (obj) obj.clashWon = won;
    fireTrigger('clash', { won, src });   // "Whenever you clash" triggers after the clash ends
    render(); cb(won);
  };
  if (!top) { finish(false, false); return; }   // 701.30d you revealed no card, so no card of yours has a higher mana value
  const pic = () => { try { const e = spotCardEl(top); e.classList.add('peek-card'); return e; } catch (e) { return h('div', { class: 'peek-card', text: nm }); } };
  const m1 = modal(`${src}: clash with an opponent`, { width: 480, sticky: true, noClose: true });
  m1.body.append(h('div', { class: 'peek-wrap' }, pic(), h('div', { class: 'peek-txt' }, h('b', { text: `You reveal ${nm}` }), h('div', { class: 'muted small', text: `Mana value ${mv}` }),
    h('div', { class: 'small', style: 'margin-top:8px', text: `Your opponent reveals the top card of their library at the same time. The app doesn't track your opponent's library, so tell it what they revealed. You win only if your card's mana value is higher than theirs (rule 701.30d).` }))));
  const ask2 = won => { m1.close();
    const m2 = modal(`${src}: where does ${nm} go?`, { width: 460, sticky: true, noClose: true });
    m2.body.append(h('div', { class: 'small', text: `You may put the card you revealed on the bottom of your library (rule 701.30a). You ${won ? 'won' : "didn't win"} this clash.` }));
    m2.foot.append(h('button', { text: 'Keep it on top', onclick: () => { m2.close(); finish(won, false); } }), h('button', { class: 'primary', text: 'Put it on the bottom', onclick: () => { m2.close(); finish(won, true); } })); };
  if (mv > 0) m1.foot.append(h('button', { text: `Mana value ${mv} or more (you don't win)`, onclick: () => ask2(false) }), h('button', { class: 'primary', text: `Mana value less than ${mv}, or no card (you win)`, onclick: () => ask2(true) }));
  else m1.foot.append(h('button', { class: 'primary', text: "A card (you don't win: 0 isn't higher)", onclick: () => ask2(false) }), h('button', { text: 'No card: their library is empty (you win)', onclick: () => ask2(true) }));
}
// One part of the clash ability, resolved like any text (targets were chosen when it was put on the stack). cb runs once its windows are done.
function clashPart(obj, text, tag, cb) {
  if (!text) { cb(); return; }
  const sub = Object.assign({}, obj, { text, modeSteps: null, _tgtAsked: true, _clashPart: true, name: `${obj.name || obj.sourceName || 'Ability'}${tag ? ' (' + tag + ')' : ''}` });
  const base = document.querySelectorAll('.modal').length;
  openAbilityEffect(sub, () => { render(); let w = 0; const go = () => { if (chainBusy(base) && ++w < 400) { setTimeout(go, 150); return; } cb(); }; go(); });
}
// "[A.] Clash with an opponent[, then B]. If you win, C. [Otherwise, D.] [E.]" in written order (608.2c): A, the clash, B, then C if you won or D if
// you didn't, then E. "If you win, repeat this process" does it all again; "If you win, you may [X] instead" lets the winner do X in place of B.
function clashOptions(tx, obj) {
  if (!state || !obj || obj._clashPart) return null;
  const t = String(tx || '').replace(/\s*\((?:[^()"]|"[^"]*")*\)/g, '').replace(/\s+/g, ' ').trim(); if (!CLASH_RE.test(t)) return null;
  const sents = t.split(/(?<=[.!?])\s+/).filter(Boolean), ci = sents.findIndex(x => CLASH_RE.test(x)); if (ci < 0) return null;
  const cm = /^(.*?)(?:,?\s*(?:and |then )+)?(you may )?clash with (?:an opponent|defending player|target opponent|that player)(?:,?\s*then (.+?))?\.?$/i.exec(sents[ci]); if (!cm) return null;
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1), src = String(obj.sourceName || obj.name || 'It').split(' // ')[0];
  const esc = String(src).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), selfExile = new RegExp('^Exile (?:~|' + esc + '|this spell)\\.$', 'i');
  const pre = sents.slice(0, ci).concat(cm[1] && cm[1].trim() ? [cap(cm[1].trim().replace(/,$/, '')) + '.'] : []).join(' ');
  const after = cm[3] ? cap(cm[3]) + '.' : '';
  let win = '', lose = ''; const rest = [];
  for (const x of sents.slice(ci + 1)) { let q; if ((q = /^If you win, (.+)$/i.exec(x))) win = q[1]; else if ((q = /^Otherwise, (.+)$/i.exec(x))) lose = q[1]; else if (!selfExile.test(x)) rest.push(x); }   // "Exile ~." happens as the spell leaves the stack (608.2n)
  const repeat = /^repeat this process\.?$/i.test(win), inst = !repeat && after && /^you may (.+?) instead\.?$/i.exec(win);
  // Which parts the engine can carry out: only those are claimed (covers), so a part it can't do stays "do by hand" (the card reader lists it,
  // and it is noted when the spell resolves) and is skipped as it resolves instead of being guessed.
  const sub0 = Object.assign({}, obj, { _clashPart: true, _noRemCheck: true });
  const readable = txt => { if (!txt) return true; try { const os = visibleOptions(effectOptions(txt, sub0)).filter(o => o && (typeof o.fn === 'function' || o.special)); if (!os.length) return false; if (os.some(o => o.full)) return true; return !uncoveredClauses(txt).filter(x => !gapCovered(x, os)).length; } catch (e) { return false; } };
  const okPre = readable(pre), okAfter = readable(after), okWin = repeat || (inst ? readable(cap(inst[1]).replace(/\bthat (creature|permanent|card)\b/i, 'target $1') + '.') : readable(win ? cap(win) : '')), okLose = readable(lose ? cap(lose) : ''), okRest = rest.map(x => readable(x));
  const covers = sents.filter((x, i) => i === ci ? true : i < ci ? okPre : /^If you win, /i.test(x) ? okWin : /^Otherwise, /i.test(x) ? okLose : selfExile.test(x) ? true : okRest[rest.indexOf(x)] !== false);
  const part = (ok, txt) => ok ? txt : '';
  const run = cb => {
    const seq = (parts, k, done) => { if (k >= parts.length) { done(); return; } parts[k](() => seq(parts, k + 1, done)); };
    const once = done => seq([
      n => clashPart(obj, part(okPre, pre), 'before the clash', n),
      n => clashRun(src, obj, won => {
        const steps = [];
        if (inst && won && okWin && okAfter) steps.push(m => { const alt = cap(inst[1]).replace(/\bthat (creature|permanent|card)\b/i, 'target $1') + '.';
          const mm = modal(`${src}: you won the clash`, { width: 460, sticky: true, noClose: true });
          mm.body.append(h('div', { class: 'small', text: `You may ${inst[1]} instead of: ${after.replace(/\.$/, '').toLowerCase()}.` }));
          mm.foot.append(h('button', { text: after.replace(/\.$/, ''), onclick: () => { mm.close(); clashPart(obj, after, 'after the clash', m); } }), h('button', { class: 'primary', text: cap(inst[1]) + ' instead', onclick: () => { mm.close(); clashPart(obj, alt, 'you won the clash', m); } })); });
        else steps.push(m => clashPart(obj, part(okAfter, after), 'after the clash', m));
        if (repeat) { if (won) steps.push(m => { log(`${src}: you won the clash, so the process repeats`); once(m); }); }
        else if (!inst) steps.push(m => clashPart(obj, won ? (win && okWin ? cap(win) : '') : (lose && okLose ? cap(lose) : ''), won ? 'you won the clash' : "you didn't win the clash", m));
        seq(steps, 0, n); }),
    ], 0, done);
    once(() => clashPart(obj, rest.filter((x, i) => okRest[i]).join(' '), 'after the clash', () => { render(); if (cb) cb(); }));
  };
  const label = `${pre ? pre.replace(/\.$/, '') + ', then c' : 'C'}lash with an opponent${after ? ', then ' + after.replace(/\.$/, '').replace(/^./, x => x.toLowerCase()) : ''}${win ? `; if you win, ${win.replace(/\.$/, '')}` : ''}${lose ? `; otherwise, ${lose.replace(/\.$/, '')}` : ''}`;
  return [{ full: covers.length === sents.length, excl: true, waitThen: true, ownMay: !cm[2], covers, label, fn: () => run(null), then: cb => run(cb) }];
}
// "Whenever you clash" / "Whenever you clash and win" / "Whenever you win a clash": "If you won, ..." in the effect is that clash's result.
function clashTrigEv(cond) { return /^whenever you clash$/.test(cond) ? 'clash' : /^whenever you (?:clash and win|win a clash)$/.test(cond) ? 'clash-win' : null; }
function clashWonText(tx, won) {
  return String(tx || '').replace(/(^|\.\s+)If you won, ([^.]+\.?)/gi, (all, pre, rest) => won ? pre + rest.charAt(0).toUpperCase() + rest.slice(1) : pre).replace(/\s+$/, '').trim();
}

// ---------------------------------------------------------------- the readers
// "Harness ~", "Convert ~" / "[A] and convert it", and a spell (or a card in your graveyard) returning itself to its owner's hand.
function b2ActionEffect(tx, srcN, obj) {
  if (!state || !obj) return null;
  const s = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/’/g, "'").replace(/\s+/g, ' ').trim().replace(/\s*Activate (?:this ability )?only [^.]*\.?$/i, ''), src = String(srcN || 'It').split(' // ')[0];   // "Activate only as a sorcery" limits when it is activated (602.5d); it is no effect
  const full = String(src).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), short = src.split(',')[0].replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const SELF = `(?:~|it|this (?:creature|permanent|artifact|vehicle|card)|${full}|${short})`; let m;
  if (new RegExp('^harness ' + SELF + '\\.?$', 'i').test(s) && obj.sourceId != null) return { full: true, label: `Harness ${src} (its ∞ ability is active while it stays on the battlefield)`, fn: () => harnessNow(obj.sourceId, src) };
  if (new RegExp('^(?:then )?convert ' + SELF + '\\.?$', 'i').test(s) && obj.sourceId != null) return { full: true, label: `Convert ${src} (turn it to its other face)`, fn: () => convertPerm(obj.sourceId, obj, src) };
  if ((m = new RegExp('^(.+?),? and convert ' + SELF + '\\.?$', 'i').exec(s)) && obj.sourceId != null) {
    const a = m[1].charAt(0).toUpperCase() + m[1].slice(1) + '.'; let ao = []; try { ao = effectOptionsBase(a, obj).filter(o => o && typeof o.fn === 'function' && !o.hidden && !o.special); } catch (e) { ao = []; }
    if (ao.length === 1) return { full: true, label: `${ao[0].label}, then convert ${src}`, fn: () => { ao[0].fn(); convertPerm(obj.sourceId, obj, src); } };
  }
  if ((m = new RegExp("^return " + SELF + " to its owner's hand\\.?$", 'i').exec(s))) {
    const sc = obj.spellCard || (state.resolving && String(state.resolving.name).split(' // ')[0] === src ? state.resolving : null);
    if (obj.sourceId === -1) return { full: true, label: `Return ${src} to its owner's hand`, fn: () => {} };   // the card reader (src/37) reading the card, no game object
    if (sc && obj.sourceId == null) return { full: true, label: `Return ${src} to its owner's hand (not the graveyard)`, fn: () => selfToHand(sc, src) };
    if (obj.sourceId != null) { const f = findCard(obj.sourceId); if (f && f.zone === 'graveyard') return { full: true, label: `Return ${src} from your graveyard to your hand`, fn: () => { const g = findCard(obj.sourceId); if (g && g.zone === 'graveyard') moveCard(obj.sourceId, 'hand'); else log(`${src}: it is no longer in your graveyard, so it stays where it is (rule 400.7)`); } }; }
  }
  return null;
}
// The resolving spell returns to its owner's hand as it finishes resolving (608.2n), instead of going to the graveyard
function selfToHand(sc, src) {
  if (sc.copy) { log(`${src}: a copy of a spell isn't a card, so it doesn't go to a hand; it ceases to exist (rule 707.10a)`); return; }
  if (state.resolving === sc || state.stack.includes(sc)) { sc.selfHand = true; return; }
  const f = findCard(sc.id); if (f && f.zone === 'graveyard') { moveCard(sc.id, 'hand'); log(`${src}: returned to your hand`); return; }
  log(`${src}: it is no longer where it was, so it doesn't return to your hand`);
}
function selfHandOnResolve(c) { if (!c || !c.selfHand) return null; delete c.selfHand; if (c.copy) return null; state.hand.push(c); log(`${c.name}: it returns to its owner's hand as it resolves`); return 'hand'; }
// How the app reads a ∞ line (src/37): the ability after the dash is the permanent's only while it is harnessed.
function b2LineNote(line) {
  if (/^\u221e\s*[\u2014-]/.test(String(line || '').trim())) return { kind: 'static', st: 'ok', note: '\u221e (rule 702.186b): the permanent has the ability after the dash only while it is harnessed (rule 701.64). Its own ability harnesses it, and it stays harnessed until it leaves the battlefield.' };
  return null;
}
