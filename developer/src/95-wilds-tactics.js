// ---- v0.99.160 battles, clearer (src/94-wilds.js). Nothing here changes how a fight goes: it reads the same steps wildsFight and
// wildsDoneBlocking use, on copies, to say before you choose what a fight, a block or a spell will do; what the enemies will hit you for;
// a "Best blocks" helper; when nothing is left to do this turn; and the whole battle log.

// one creature striking another, and the other striking back (when it can), step by step (first strike, then the rest), on copies:
// whether each one falls, and the health it keeps
function wildsOdds(a, b, back) {
  const dmg = { a: a.dmg, b: b.dmg }, dead = { a: !!a.dead, b: !!b.dead }, hp = k => (k === 'a' ? wT(a) : wT(b)) - dmg[k], down = k => dead[k] || hp(k) <= 0;
  for (const s of wildsSteps([a, b])) {
    const ev = [];
    if (!down('a') && !down('b') && wStrikes(a, s)) ev.push(['b', wP(a), wHas(a, 'deathtouch')]);
    if (back && !down('a') && !down('b') && wStrikes(b, s)) ev.push(['a', wP(b), wHas(b, 'deathtouch')]);
    for (const [k, n, dt] of ev) if (n > 0) { dmg[k] += n; if (dt) dead[k] = true; }
  }
  return { aDies: down('a'), bDies: down('b'), aHP: Math.max(0, hp('a')), bHP: Math.max(0, hp('b')) };
}
// your creature a fights the enemy b: good (b falls, a lives), trade (both fall), even (neither falls) or bad (a falls)
function wildsFightOdds(a, b) {
  const back = !(wHas(a, 'flying') && !wHas(b, 'flying') && !wHas(b, 'reach')), o = wildsOdds(a, b, back), life = b.lives > 1;
  let k, t;
  if (o.bDies && !o.aDies) { k = 'good'; t = life ? 'takes a life, and yours lives' : 'defeats it, and yours lives'; }
  else if (o.bDies) { k = 'trade'; t = life ? 'takes a life, but yours falls' : 'both fall'; }
  else if (o.aDies) { k = 'bad'; t = `yours falls; it keeps ${o.bHP} HP`; }
  else { k = 'even'; t = wP(a) ? `deals ${wP(a)}: it keeps ${o.bHP} HP` : 'deals no damage'; }
  if (!back) t += ' (it can’t strike back)';
  const s = k === 'good' ? (life ? 'takes a life' : 'defeats it') : k === 'trade' ? 'trade' : k === 'bad' ? 'yours falls' : wP(a) ? `${wP(a)} damage` : 'no damage';   // v0.99.161 short, for the scene
  return { k, t, s, o };
}
// the enemy to fight: the strongest one it beats and lives; else one it hurts and lives; else an even trade or better
function wildsBestFoe(D, a) {
  let best = null, bs = 0;
  for (const b of D.foes) {
    if (wDead(b)) continue; const { k } = wildsFightOdds(a, b), v = wP(b) * 3 + (b.boss ? 4 : 0);
    const s = k === 'good' ? 100 + v : k === 'even' && wP(a) ? 30 + Math.min(wP(a), wHP(b)) + v / 3 : k === 'trade' && wP(b) + wT(b) >= wP(a) + wT(a) ? 20 + v : 0;
    if (s > bs) { bs = s; best = b; }
  }
  return best;
}
// your creature c blocks the attacker a alone
function wildsBlockOdds(c, a) {
  const o = wildsOdds(a, c, true);
  if (o.aDies && !o.bDies) return { k: 'good', t: a.lives > 1 ? 'takes a life' : 'wins' };
  if (o.aDies) return { k: 'trade', t: 'trade' };
  if (!o.bDies) return { k: 'even', t: 'holds' };
  return { k: 'bad', t: 'falls' };
}
// what a spell's effect does to its target, for the list of targets
function wildsSpellOdds(f, c) {
  if (f.k === 'kill') return { k: c.foe ? 'good' : 'bad', t: c.lives > 1 ? 'takes a life' : f.exile ? 'exiles it' : 'destroys it' };   // (t is short enough for the scene)
  if (f.k !== 'dmg' || !f.n) return null;
  const hp = Math.max(0, wHP(c)); if (f.n >= hp) return { k: c.foe ? 'good' : 'bad', t: c.lives > 1 ? 'takes a life' : c.foe ? 'defeats it' : 'yours falls' };
  return { k: 'even', t: `${f.n} damage: it keeps ${hp - f.n} HP`, s: `${f.n} damage` };
}
// the enemies that will attack on their turn (all but defenders and those with no power), and for how much
const wildsWillAttack = (D, c) => !wDead(c) && !wHas(c, 'defender') && wP(c) > 0 && !(D.extra > 0);
const wildsThreat = D => D.foes.filter(c => wildsWillAttack(D, c)).reduce((s, c) => s + wP(c), 0);
// while they attack: the damage that gets through the blocks (a trampler's leftover too); first strikes that end an attacker early are not
// counted, so it is at most this
function wildsIncoming(D, blocks) {
  let n = 0; blocks = blocks || D.blocks;
  for (const id of D.attackers) {
    const a = D.foes.find(c => c.id === id); if (!a || wDead(a)) continue;
    const bl = (blocks[id] || []).map(x => D.mine.find(c => c.id === x)).filter(c => c && !c.tapped && !wDead(c));
    if (!bl.length) n += wP(a);
    else if (wHas(a, 'trample')) n += Math.max(0, wP(a) - bl.reduce((s, c) => s + (wHas(a, 'deathtouch') ? 1 : Math.max(1, wHP(c))), 0));
  }
  return n;
}
// Best blocks: a blocker that beats its attacker and lives; then one that just lives; then an even trade; and if the rest would still be your
// last life, your smallest creatures in front of the biggest attackers (two for menace). It only chooses: you can change any, then Done blocking.
function wildsBestBlocks(D) {
  const att = D.attackers.map(id => D.foes.find(c => c.id === id)).filter(a => a && !wDead(a)).sort((x, y) => wP(y) - wP(x));
  const free = new Set(D.mine.filter(c => !wDead(c) && !c.tapped)), open = new Set(att), blocks = {}, val = c => wP(c) + wT(c);
  const can = (c, a) => free.has(c) && !wildsCanBlock(D, c, a);
  const give = (a, L) => { blocks[a.id] = L.map(c => c.id); L.forEach(c => free.delete(c)); open.delete(a); };
  const pick = (a, want) => [...free].filter(c => can(c, a) && want(wildsOdds(a, c, true), c)).sort((x, y) => val(x) - val(y))[0];
  const single = att.filter(a => !wHas(a, 'menace'));
  for (const a of single) { const c = pick(a, o => o.aDies && !o.bDies); if (c) give(a, [c]); }
  for (const a of single.filter(a => open.has(a))) { const c = pick(a, o => !o.bDies); if (c) give(a, [c]); }
  for (const a of single.filter(a => open.has(a))) { const c = pick(a, (o, c) => o.aDies && val(c) <= val(a)); if (c) give(a, [c]); }
  for (const a of att) {
    if (wildsIncoming(D, blocks) < D.life) break; if (!open.has(a)) continue;
    const L = [...free].filter(c => can(c, a)).sort((x, y) => val(x) - val(y)), need = wHas(a, 'menace') ? 2 : 1;
    if (L.length >= need) give(a, L.slice(0, need));
  }
  return blocks;
}
function wildsUseBestBlocks() {
  const D = wildsDuel; if (!D || D.phase !== 'block' || D.pend) return false;
  const B = wildsBestBlocks(D), n = Object.values(B).reduce((s, L) => s + L.length, 0); D.blocks = B; D.sel = null;
  D.tip = n ? `Best blocks: ${n} blocker${n === 1 ? '' : 's'} chosen, ${wildsIncoming(D)} damage gets through. Change any you like, then Done blocking.` : 'No block helps here: let them through (Done blocking), or cast an instant.';
  wildsRender(); return true;
}
// nothing is left to do this turn: no card you can cast (counting the mana your creatures can still tap for), no creature ready to fight
function wildsIdle(D) {
  if (!D || D.phase !== 'main' || D.pend) return false;
  const pot = D.mine.filter(c => c.mana && !c.tapped && !wDead(c) && !(c.sick && !wHas(c, 'haste'))).reduce((s, c) => s + c.mana, 0), m = D.mana;
  D.mana = m + pot; let cast = false; try { cast = D.hand.some((n, i) => !wildsCanCast(D, i)); } finally { D.mana = m; }
  return !cast && !D.mine.some(c => !wDead(c) && !wildsCanFight(D, c));
}
// the line under the prompt about the enemies: what they will hit you for next, or what gets through your blocks now
function wildsDanger(D) {
  if (D.phase === 'main' && !D.pend) { const n = wildsThreat(D); return n ? `The enemies will attack for ${n} next${n >= D.life ? ': that would be your last life!' : '.'}` : ''; }
  if (D.phase === 'block') { const n = wildsIncoming(D); return n ? `${n} damage gets through${n >= D.life ? ': that would be your last life! Block more, or heal.' : ` (you’d have ${D.life - n} life left).`}` : 'Nothing gets through your blocks.'; }
  return '';
}
// the whole battle so far, newest first (tap the message window, Select on a controller, or L on a keyboard)
function wildsLogItems(D) { return D.log.length ? D.log.map(s => h('p', { class: 'wd-logl', text: s })) : [h('p', { class: 'wd-none', text: 'Nothing has happened yet.' })]; }
function wildsToggleLog() {
  const D = wildsDuel; if (!D || D.pend || (D.phase !== 'main' && D.phase !== 'block')) return false;
  D.ui = D.ui === 'log' ? null : 'log'; D.sel = null; wildsRender(); return true;
}
