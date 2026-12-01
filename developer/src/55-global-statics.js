// ---------------------------------------------------------------- v0.96.26 global static abilities of permanents, read from rules text
// Each is a short pattern for a whole FAMILY of cards (Oracle wording), checked against every permanent on the battlefield.
//  CR 508.1c-style attack restriction:  "Creatures with power greater than the number of cards in your hand can't attack."   (Ensnaring Bridge)
//  CR 603.2g (events that don't cause abilities to trigger):  "Creatures entering(?: the battlefield)? don't cause abilities to trigger."   (Torpor Orb)
//  CR 614.12 / 401.? zone restrictions:  "Creature cards in graveyards and libraries can't enter the battlefield." / "Players can't cast spells from graveyards or libraries."  (Grafdigger's Cage)
//  CR 614.1 replacement of mana loss:  "If you would lose unspent mana, that mana becomes colorless instead."   (Omnath, Locus of the Void)
//  CR 118.7 cost increase per spell cast:  "Each spell a player casts costs {1} more to cast for each other spell that player has cast this turn."   (Damping Sphere)
//  CR 614.12 enters untapped:  "Lands you control enter untapped." / "Permanents you control enter untapped."
function globalLines() {
  if (!state) return [];
  const out = [];
  for (const g of state.battlefield) { if (g.token) continue; const i = cardInfo(g.name); if (!i || !i.tx) continue;
    for (const ln of i.tx.replace(/\([^)]*\)/g, '').replace(/[’]/g, "'").split('\n')) out.push({ g, ln: ln.trim() }); }
  return out;
}
function globalHas(re) { return globalLines().find(x => re.test(x.ln)) || null; }
// Ensnaring Bridge family
function globalAttackBlock(c) {
  const cr = ptCalc(c);
  for (const { g, ln } of globalLines()) {
    let m = ln.match(/^Creatures with power greater than the number of cards in your hand can't attack\.?$/i);
    if (m && cr.p > state.hand.length) return `${g.name}: creatures with power greater than the number of cards in your hand (${state.hand.length}) can't attack.`;
    m = ln.match(/^Creatures with power (\d+) or (greater|less) can't attack\.?$/i);
    if (m && (m[2].toLowerCase() === 'greater' ? cr.p >= +m[1] : cr.p <= +m[1])) return `${g.name}: creatures with power ${m[1]} or ${m[2]} can't attack.`;
  }
  return '';
}
const torporOrbOn = c => !!c && ((/\bCreature\b/.test(frontType(c) || '') && !!globalHas(/^Creatures entering(?: the battlefield)? don't cause abilities to trigger\.?$/i)) || (/\b(?:Creature|Artifact)\b/.test(frontType(c) || '') && !!globalHas(/^Artifacts and creatures entering(?: the battlefield)? don't cause abilities to trigger\.?$/i)));   // v0.99.94 Doorkeeper Thrull
const cageBlocksEnter = (c, from) => (from === 'graveyard' || from === 'library') && !!c && /\bCreature\b/.test(frontType(c) || '') && globalHas(/^Creature cards in graveyards and libraries can't enter the battlefield\.?$/i);
const cageBlocksCast = () => !!globalHas(/^Players can't cast spells from graveyards or libraries\.?$/i);
const omnathColorless = () => !!globalHas(/^If you would lose unspent mana, that mana becomes colorless instead\.?$/i);
const landsEnterUntapped = c => !!c && !c.token && /\bLand\b/.test(frontType(c) || '') && !!globalHas(/^(?:Lands|Permanents) you control enter untapped\.?$/i);
function perSpellTaxAdj(c) {
  const out = []; if (!state || !c) return out; const n = spellsCastNow();
  for (const { g, ln } of globalLines()) { const m = ln.match(/^Each spell a player casts costs \{(\d+)\} more to cast for each other spell that player has cast this turn\.?$/i); if (m && n > 0) out.push({ src: g.name, dir: 'more', amt: +m[1] * n }); }
  return out;
}
const GLOBAL_STATIC_RES = [
  /^Creatures with power (?:greater than the number of cards in your hand|\d+ or (?:greater|less)) can't attack\.?$/i, /^Creatures entering(?: the battlefield)? don't cause abilities to trigger\.?$/i,
  /^Creature cards in graveyards and libraries can't enter the battlefield\.?$/i, /^Players can't cast spells from graveyards or libraries\.?$/i,
  /^If you would lose unspent mana, that mana becomes colorless instead\.?$/i, /^Each spell a player casts costs \{\d+\} more to cast for each other spell that player has cast this turn\.?$/i,
  /^(?:Lands|Permanents) you control enter untapped\.?$/i, /^~ can't be blocked by creatures with power \d+ or less\.?$/i];
const globalStaticLine = line => GLOBAL_STATIC_RES.some(re => re.test(String(line || '').trim().replace(/[\u2019]/g, "'")));

// CR 202.3: a spell's mana value, with X taken from the value chosen for it on the stack (CR 202.3e). "Whenever a player casts a spell with mana value equal to the number of charge counters on this artifact, counter that spell."
function spellMV(sp) {
  const info = sp && !sp.token ? cardInfo(sp.name) : null; if (!info) return 0; const mc = String(info.mc || '').split(' // ')[0], nx = (mc.match(/\{X\}/g) || []).length;
  if (!mc) return info.cmc || 0;   // v0.99.120 CR 202.3b: a transformed back face has no mana cost of its own and takes its front face's mana value (the card's cmc); a card with no mana cost at all has 0
  return symCmc(mc.replace(/\{X\}/g, '')) + nx * (sp.xValue || 0);
}
function castAnyOk(ca, sp, src) {
  if (!ca) return false; const mv = spellMV(sp);
  if (ca.counters) { const kk = ca.counters.toLowerCase() === '+1/+1' ? 'plus' : ca.counters.toLowerCase(); return mv === counterCount(src, kk); }
  if (ca.mv === null) return true;
  return ca.cmp === 'less' ? mv <= ca.mv : ca.cmp === 'greater' ? mv >= ca.mv : mv === ca.mv;
}

// CR 603.7: "At the beginning of your next precombat main phase, add an amount of {C} equal to that spell's mana value." (Mana Drain)
// A delayed triggered ability from the rules text: it is created when the effect resolves and fires in the next precombat main phase.
const DELAYED_MANA_RE = /at the beginning of your next (?:precombat )?main phase,? add (an amount of )?((?:\{[WUBRGC]\})+)(?: equal to that (?:spell|card)['\u2019]s mana value)?/i;
function delayedManaFromText(tx, mv, src) {
  const m = String(tx).replace(/\n/g, ' ').match(DELAYED_MANA_RE); if (!m) return false;
  const sy = m[2].match(/[WUBRGC]/g), per = /equal to that (?:spell|card)['\u2019]s mana value/i.test(m[0]), mana = {};
  for (const k of sy) mana[k] = (mana[k] || 0) + (per ? (m[1] ? mv : mv) : 1);
  if (!Object.values(mana).some(n => n > 0)) return false;
  addFx({ kind: 'delayed', when: 'main1', mana, text: `Add ${Object.entries(mana).map(([k, n]) => '{' + k + '}'.repeat(n)).join('')} to your mana pool.`, srcName: src || 'effect', srcId: null });
  log(`${src}: delayed trigger set — at the beginning of your next precombat main phase you add ${Object.entries(mana).map(([k, n]) => n + ' {' + k + '}').join(' ')}`);
  return true;
}
