// ---- v0.99.120 Transform (701.27) and double-faced cards (712), as the Comprehensive Rules (6 November 2026) define them:
//  - A permanent that transforms is the same object; effects on it keep applying (701.27c, 712.15). transformPerm counts its transformations
//    (c.tfN) and fires "Whenever this creature transforms (into [face])" (701.27f). An ability of a permanent that transforms it does so only if it
//    hasn't transformed since the ability went on the stack (701.27g): stack objects carry tfAt.
//  - While its back face is up it has only the back face's characteristics, with the front face's mana value (712.6d, 202.3b); with no mana cost
//    of its own its colours come from its colour indicator (204). In every other zone it has only its front face (712.6a).
//  - "Exile [it], then return it to the battlefield transformed under [your / its owner's] control": the card leaves and comes back as a NEW object
//    (400.7): no counters, untapped, a new id, summoning sick. It enters with its back face up (712.11a). A card that isn't a transforming
//    double-faced card, or whose back face is an instant or sorcery, stays in exile (712.11a, 712.11b). A Saga whose final chapter returns it
//    transformed is therefore no longer that Saga, and 715.4 doesn't sacrifice the new permanent.
// ---- "A. B. Then if [condition], C, D, and E." (608.2c): the instructions happen in the order written, so the earlier sentences happen first and the
// condition is checked when the text reaches it, with what they did (Treasure Map: the third landmark counter is put on before the check). Only if it
// holds do C, D and E happen, in order. "Remove those counters" removes the counters the condition named. A condition the engine can't evaluate is
// left to you, and nothing after it is done (no guessing); a final part that says "you may" is left to the readers that ask.
function thenIfOptions(tx, obj) {
  if (!state || !obj || obj.sourceId == null) return null;
  const clean = String(tx || '').replace(/\s*\((?:[^()"]|"[^"]*")*\)/g, '').replace(/\s+/g, ' ').trim();
  const sents = clean.split(/(?<=[.!?])\s+/).filter(Boolean), k = sents.length - 1;
  const m = k > 0 ? /^Then if ([^,]+), (.+?)\.?$/i.exec(sents[k]) : null; if (!m || /\byou may\b/i.test(m[2])) return null;
  const cond = m[1], src = String(obj.sourceName || 'It').split(' // ')[0], sub = Object.assign({}, obj, { _noRemCheck: true });
  const single = s => { let o = []; try { o = visibleOptions(effectOptions(s, sub)).filter(x => x && typeof x.fn === 'function' && !x.special); } catch (e) { o = []; } return o.length === 1 ? o[0] : null; };
  const before = sents.slice(0, k).map(s => ({ s, o: single(s) })); if (before.some(b => !b.o)) return null;   // every earlier sentence is one understood step
  const cm = /\b(\w+) or more ([a-z+\/0-9-]+) counters on (?:it|~|this \w+)$/i.exec(cond), ckey = cm ? (/^\+1\/\+1$/.test(cm[2]) ? 'plus' : /^-1\/-1$/.test(cm[2]) ? 'minus' : cm[2].toLowerCase()) : null;
  const clauses = m[2].split(/,\s*(?:and\s+|then\s+)?|\s+and\s+(?=(?:create|put|draw|transform|untap|tap|remove|return|exile|sacrifice|you)\b)/i).map(x => x.trim()).filter(Boolean);
  const parts = clauses.map(c => {
    if (/^remove those counters$/i.test(c)) return ckey ? { s: c, o: { label: `Remove those ${cm[2]} counters`, fn: () => { const f = findCard(obj.sourceId); if (!f) return; const n = counterCount(f.card, ckey); if (n) { addCounter(f.card.id, -n, ckey, true); log(`${src}: removed ${n} ${cm[2]} counter${n === 1 ? '' : 's'}`); } } } } : { s: c, o: null };
    return { s: c, o: single(c.charAt(0).toUpperCase() + c.slice(1) + '.') };
  });
  if (parts.some(p => !p.o)) return null;
  const label = before.map(b => b.o.label).concat(`then, if ${cond}: ${parts.map(p => p.o.label.replace(/^./, ch => ch.toLowerCase())).join(', ')}`).join('; ');
  return [{ full: true, covers: sents, label, fn: () => {
    const check = { opt: { label: `Check: ${cond}`, fn: () => {
      const f = findCard(obj.sourceId); let v = null; try { v = evalCond(cond, f ? f.card : null); } catch (e) { v = null; }
      if (v === true) { log(`${src}: ${cond}, so the rest happens`); runChain(parts.map(p => ({ opt: p.o, text: p.s, needs: false })), src, document.querySelectorAll('.modal').length); }
      else if (v === false) log(`${src}: it is not true that ${cond}, so the rest does nothing`);
      else { log(`${src}: do by hand (the app can't check "${cond}"): ${m[2]}`); toast('Do by hand', `${src}: if ${cond}, ${m[2]}.`); } } }, text: sents[k], needs: false };
    runChain(before.map(b => ({ opt: b.o, text: b.s, needs: false })).concat(check), src, document.querySelectorAll('.modal').length);
  } }];
}
function exileReturnTransformed(id, src, cb) { flickerRun([id], src, { transformed: true }, cb); }
// ---- v0.99.120 Flicker: "Exile [target creature you control / ~], then return it to the battlefield [tapped] [transformed] under its owner's control
// [with a +1/+1 counter on it]" (Ephemerate, Cloudshift, Soulherder, Restoration Angel ...). Each card that comes back is a NEW object (400.7): a new
// id, no counters or damage, untapped unless the text says tapped, front face up unless it says transformed (712.11), and its enters-the-battlefield
// abilities trigger. Anything that referred to the old object (an evoke "sacrifice it" trigger, a delayed trigger) no longer finds it. A token
// exiled this way ceases to exist (111.7) and doesn't come back. The cards exiled together return together.
function flickerRun(ids, src, o, cb) {
  const name = String(src).split(' // ')[0], back = [];
  snap();
  for (const id of ids) {
    const f = findCard(id); if (!f || f.zone !== 'battlefield') { log(`${name}: that permanent is no longer on the battlefield, so it isn't exiled and doesn't return`); continue; }
    const nm = String(f.card.name).split(' // ')[0]; moveCard(id, 'exile');
    const card = state.exile.find(x => x.id === id);
    if (!card) { log(`${name}: ${nm} was exiled; a token ceases to exist in exile, so it doesn't return (rule 111.7)`); continue; }
    back.push(card);
    if (card.meldMate) { const mate = state.exile.find(x => x.id === card.meldMate); delete card.meldMate; if (mate) back.push(mate); }   // v0.99.124 713.8c: a melded permanent comes back as both of its cards
  }
  for (const card of back) {
    const i = state.exile.indexOf(card); if (i < 0) continue;
    if (o.transformed) {
      const p = faceParent(card), bk = p && p.fc && p.fc[1];
      if (!bk || p.mdfc || p.kind) { log(`${name}: ${card.name} isn't a transforming double-faced card, so it stays in exile (rule 712.11a)`); continue; }
      if (/\b(?:Instant|Sorcery)\b/.test(bk.t || '')) { log(`${name}: its back face is an instant or sorcery, so it stays in exile (rule 712.11b)`); continue; }
    }
    state.exile.splice(i, 1); if (o.transformed) setFace(card, 1);
    card.id = state.nextId++; card.counters = { plus: o.plus || 0, minus: 0 }; card.tapped = false; delete card.dmg; delete card.tfN; delete card.evoked;   // a new object (400.7)
    enterBattlefield(card, Object.assign({ from: 'exile', logMsg: `${name}: ${card.name} was exiled and returned to the battlefield${o.tapped ? ' tapped' : ''}${o.transformed ? ' transformed' : ''}${o.plus ? ` with ${o.plus} +1/+1 counter${o.plus === 1 ? '' : 's'}` : ''} (a new object, rule 400.7)` }, o.tapped ? { tapped: true } : {}));
  }
  render(); if (cb) cb();
}
