// v0.99.141 Kicker (CR 702.33), one reader for what "If this spell was kicked, ..." does to the rest of the text:
//   "... , it also deals 4 damage to target player"            is done after the rest (an addition)
//   "... instead", "instead ..."                                takes the place of the sentence before it: Rite of Replication makes five tokens, not one and then nothing
//   "that creature gets -5/-5 until end of turn instead"        is about the same target, so that sentence gets the new words (it used to be applied on top: -7/-7)
// The kicker is chosen before the targets (601.2b comes before 601.2c), so when the kick changes what can be targeted, or how many modes, the app asks for it first (Bloodchief's Thirst, Comet Storm).
const KICK_SAYS = /^(?:then )?if (?:this spell|it|that spell|~|he|she|this (?:creature|permanent|artifact|enchantment|land|planeswalker)) was kicked, (.+?)\.?$/i;
const KICK_N = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
function applyKickedInstead(tx, kicked, kicks) {
  let t = String(tx || ''); if (!/\bwas kicked\b/i.test(t)) return t;
  if (kicks !== undefined) t = t.replace(/\s*If (?:this spell|it|that spell|~) was kicked with its ((?:\{[^}]+\})+) kicker, ([^.]+\.)/gi, (all, k, rest) => (kicks || []).includes(k) ? ' ' + rest.charAt(0).toUpperCase() + rest.slice(1) : '');   // 702.33f (Illuminate)
  const n = kicks ? kicks.length : kicked ? 1 : 0;   // "Choose any target, then choose another target for each time this spell was kicked. ~ deals X damage to each of them." (Comet Storm)
  t = t.replace(/\bChoose (any target|target ([^.,]+?)), then choose another target(?: [^.,]+?)? for each time (?:this spell|it|~) was kicked\. ([^.]*?)\beach of them\./i, (all, one, what, act) => n ? `${act}each of ${KICK_N[n + 1] || n + 1} ${what ? `target ${plural(what)}` : 'targets'}.` : `${act}${one}.`);
  return t.split('\n').map(line => {
    if (!/\bwas kicked, /i.test(line)) return line; const out = [];
    for (const s of line.split(/(?<=\.)\s+/)) {
      const m = KICK_SAYS.exec(s.trim()); if (!m || /^(?:you may )?choose (?:any number|both|two|three)\b/i.test(m[1])) { out.push(s); continue; }
      if (!kicked) continue; const rest = m[1], cap = x => x.charAt(0).toUpperCase() + x.slice(1);
      if (!/\binstead\b/i.test(rest) || /\bwould\b[^.]*\binstead$/i.test(rest)) { out.push(cap(rest) + '.'); continue; }   // "if it would die this turn, exile it instead" is a replacement of its own (Scorching Lava)
      kickInstead(out, rest.replace(/^instead,? /i, '').replace(/,? instead(?: of one| of putting them into your hand)?$/i, ''), / instead of one$/i.test(rest));
    }
    return out.join(' ');
  }).join('\n').trim();
}
function plural(w) { return w.replace(/^(.*?)([a-z]+)( (?:you|an opponent|with|without|that|from)\b.*)?$/i, (all, a, b, c) => a + b + 's' + (c || '')); }
// out: the sentences so far; r: what happens instead
function kickInstead(out, r, ofOne) {
  const cap = x => x.charAt(0).toUpperCase() + x.slice(1), swap = (re, f) => { for (let i = out.length - 1; i >= 0; i--) if (re.test(out[i])) { out[i] = out[i].replace(re, f); return true; } return false; };
  let m;
  if ((m = /^(?:it|~|this spell) deals? (\d+|X) damage(?: to (?:it|that [a-z]+(?: or [a-z]+)?)(?: and the damage can't be prevented)?)?$/i.exec(r)) && swap(/\b(deals? )(?:\d+|X)( damage)\b/i, (a, x, y) => x + m[1] + y)) return;
  if ((m = /^prevent the next (\d+) damage\b/i.exec(r)) && swap(/\b(prevent the next )\d+( damage)\b/i, (a, x, y) => x + m[1] + y)) return;
  if ((m = /^(?:destroy|counter|exile) that [a-z]+ if its mana value is (\d+) or less$/i.exec(r)) && swap(/\b(if its mana value is )\d+( or less)\b/i, (a, x, y) => x + m[1] + y)) return;
  if ((m = /^create (\w+) of (?:those|them|these) tokens$/i.exec(r))) {
    if (swap(/\bcreate a token that's a copy of\b/i, () => `Create ${m[1]} tokens that are copies of`)) return;
    if (swap(/\b(create )(?:an?|one|two|three|four|five|six|seven|eight|\d+)( [^.]*?\b)(tokens?)\b/i, (a, x, y) => x + m[1] + y + 'tokens')) return;
  }
  if (ofOne && swap(/\bfor an? basic land card\b(.*)$/i, (a, tail) => 'for up to two basic land cards' + tail.replace(/\breveal it, put it\b/i, 'reveal them, put them').replace(/\bput (?:it|that card)\b/i, 'put them'))) return;
  const prev = out.pop(); if (prev === undefined) { out.push(cap(r) + '.'); return; }
  if ((m = /^(?:that|those) (?:creatures?|players?|permanents?|lands?|opponents?) (.+)$/i.exec(r))) {   // the same creature or player: its sentence gets the new words
    const sj = /^(it|(?:.*?\b)?(?:target|creatures|each|all|any number of)\b.*?) (?:gets?|gains?|has|have|discards?|mills?|loses?|sacrifices?|can't|phases?)\b/i.exec(prev); if (sj) { out.push(cap(`${sj[1]} ${m[1]}.`)); return; } }
  if (/\bthat (?:card|permanent|creature|artifact|spell|land)\b/i.test(r)) { const np = /\b(?:return|exile|destroy|put|counter|tap|untap|choose) ((?:up to \w+ )?(?:another )?target .+?)(?= to (?:its|your|their|the)\b| onto\b| on the\b|\.?$)/i.exec(prev); if (np) { out.push(cap(r.replace(/\bthat (?:card|permanent|creature|artifact|spell|land)\b/i, () => np[1])) + '.'); return; } }
  out.push(cap(r.replace(/^it (?=deals?\b)/i, '~ ')) + '.');
}
// ---- the kicker, asked before the targets
function plannedKicks(c) { if (!c || !c.kickPlan || !c.kickPlan.length) return []; const ks = additionalCosts(c).optional.filter(o => o.kicker); return c.kickPlan.map(i => ks[i]).filter(Boolean); }
function kickPlanText(tx, c) { const ks = plannedKicks(c); return applyKickedInstead(tx, ks.length > 0, ks.map(k => k.mana || k.label)); }
function kickPlanMana(c) { return plannedKicks(c).map(k => k.mana || '').join(''); }
// The kickers to ask about first, or null when the kick changes neither the targets nor the number of modes
function kickFirst(c) {
  const ft = frontType(c), tx = cardText(c); if (!/\b(?:Instant|Sorcery)\b/.test(ft || '') || !/\bwas kicked\b/i.test(tx || '')) return null;
  const ks = additionalCosts(c).optional.filter(o => o.kicker); if (!ks.length) return null;
  if (/\bwas kicked, choose (?:any number|both|two|three)\b/i.test(tx)) return ks;
  const sig = list => JSON.stringify(parseTargetSpecs(applyKickedInstead(tx, list.length > 0, list.map(k => k.mana || k.label)))); return sig([]) === sig(ks) ? null : ks;
}
function openKickChoice(c, ks, cb) {
  const ec = effectiveCost(c), base = costWithX(ec.base, 0), can = list => manaFeasible(c, costTotal(base + list.map(k => k.mana || '').join(''), ec));
  const m = modal(`Cast ${c.name}: kick it?`, { width: 520, sticky: true, onCancel: () => { delete c.kickPlan; } }), pick = plan => { c.kickPlan = plan; m.close(); cb(); };
  const says = [...String(cardText(c)).matchAll(/[^.\n]*\bwas kicked\b[^.]*\./gi)].map(x => x[0].trim()).join(' ');
  m.body.append(h('div', { class: 'psub' }, `${ks[0].multi ? 'Multikicker' : 'Kicker'} `, ks[0].mana ? symbols(ks[0].mana) : ks[0].label.replace(/^Kicker\s*—\s*/, ''), ' is an extra cost you may pay. It changes what this spell does, so it is chosen before the targets (rule 601.2b).'), h('div', { class: 'costnote', text: says }));
  m.foot.append(h('button', { text: 'Cancel', onclick: () => { delete c.kickPlan; m.close(); } }));
  if (ks[0].multi) {
    let k = 0; const num = h('b', { class: 'cost-n', text: '0', 'aria-live': 'polite' }), step = d => { k = Math.max(0, k + d); num.textContent = String(k); minus.disabled = k <= 0; plus.disabled = k >= 8 || !can(Array(k + 1).fill(ks[0])); };
    const minus = h('button', { class: 'amt-btn cost-step', text: '−', title: 'One less', onclick: () => step(-1) }), plus = h('button', { class: 'amt-btn cost-step', text: '+', title: 'One more', onclick: () => step(1) }); step(0);
    m.body.append(h('div', { class: 'teachopt' }, h('span', { class: 'cost-amt' }, minus, num, plus), h('span', { text: 'times kicked' })));
    m.foot.append(h('button', { class: 'primary', text: 'Continue', onclick: () => pick(Array(k).fill(0)) })); return;
  }
  const ok = can([ks[0]]); if (!ok) m.body.append(h('div', { class: 'muted small', text: 'You do not have enough mana to kick it now.' }));
  m.foot.append(h('button', { text: "Don't kick", onclick: () => pick([]) }));
  const kb = h('button', { class: 'primary', text: 'Kick it', onclick: () => pick([0]) }); kb.disabled = !ok; m.foot.append(kb);
}
