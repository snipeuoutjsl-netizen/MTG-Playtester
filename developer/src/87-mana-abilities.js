// ---------------------------------------------------------------- v0.99.144 mana abilities (CR 605, 106.12, 614)
// Triggered mana abilities (605.1b): "Whenever enchanted land is tapped for mana, its controller adds an additional {G}" (Wild Growth, Utopia Sprawl,
// Fertile Ground, Overgrowth), "Whenever you tap a Forest for mana, add an additional {G}" (Nissa, Who Shakes the World, Crypt Ghast's Swamps),
// "Whenever you tap a land for mana, add one mana of any type that land produced" (Zendikar Resurgent, Mirari's Wake, Mana Flare). They don't use
// the stack (605.4a): the mana is added at once, right after the mana ability that caused them.
// Replacement effects on the mana a permanent makes (106.12b, 614.1a): "If you tap a permanent for mana, it produces twice as much of that mana
// instead" (Mana Reflection), "three times as much" (Nyxbloom Ancient, Virtue of Strength for basic lands). Two of them apply one after the other.
// Mana abilities given to lands (Chromatic Lantern, Joiner Adept: "Lands you control have \"{T}: Add one mana of any color.\""), mana abilities with
// a sacrifice cost (Ashnod's Altar, Phyrexian Altar, Krark-Clan Ironworks) and mana counted from counters (Everflowing Chalice) are read here too.
const MA_ANY = ['W', 'U', 'B', 'R', 'G'];
const maSyms = s => [...String(s).matchAll(/\{([WUBRGC])\}/g)].map(x => x[1]);
const MA_WHO = '(?:its controller adds|that player adds|you add|add)';
// What one triggered mana ability adds, read from its effect; null when the effect is not a triggered mana ability.
function manaTrigRead(effect) {
  const e = String(effect || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().replace(/\.$/, ''); let m;
  if ((m = new RegExp('^' + MA_WHO + ' an additional ((?:\\{[WUBRGC]\\})+)$', 'i').exec(e))) return { fixed: maSyms(m[1]) };
  if (new RegExp('^' + MA_WHO + ' an additional one mana of the chosen colou?r$', 'i').test(e)) return { chosen: true };
  if (new RegExp('^' + MA_WHO + ' an additional one mana of any colou?r$', 'i').test(e)) return { any: 1 };
  if ((m = new RegExp('^' + MA_WHO + ' (two|three) additional mana in any combination of colou?rs$', 'i').exec(e))) return { any: m[1].toLowerCase() === 'two' ? 2 : 3 };
  if (new RegExp('^' + MA_WHO + ' one (?:additional )?mana of any type that land produced$', 'i').test(e)) return { same: true };
  return null;
}
const maChosen = src => { const w = String((src && src.chosen) || '').toLowerCase(); const k = Object.keys(COLOR_NAME).find(x => COLOR_NAME[x] === w); return k ? [k] : /^[WUBRG]$/.test(String(src && src.chosen)) ? [src.chosen] : []; };
// The triggered mana abilities that tapping this permanent for mana sets off: [{ src, t, r }]. Read with the same trigger grammar as every other
// trigger, but nothing is put on the stack.
function manaTrigsFor(card) {
  if (!state || !card) return []; const out = [];
  const bf = state.battlefield.concat(state.emblems || []);
  const take = (src, t) => { const r = manaTrigRead(t.effect); if (r) out.push({ src, t, r }); };
  try { gramFire('tapmana', { card, dry: true }, bf, (src, t) => take(src, t)); } catch (e) { /* a trigger the grammar can't match adds nothing */ }
  for (const t of parseTriggers(card)) if (t.ev === 'tap-self') take(card, t);
  return out;
}
// 614.1a / 106.12b: how many times as much mana tapping this permanent makes (1 when nothing changes it).
function manaMult(card) {
  if (!state || !card) return 1; let k = 1;
  for (const g of state.battlefield) for (const ln of String(cardText(g) || '').split('\n')) {
    const m = /^If you tap an? (permanent|land|basic land|creature|artifact) for mana, it produces (twice|three times) as much of that mana instead\.?$/i.exec(ln.trim()); if (!m) continue;
    const w = m[1].toLowerCase(); let ok = true;
    if (w !== 'permanent') { let ti = null; try { ti = permTypeInfo(card); } catch (e) { ti = null; }
      ok = w === 'land' ? isLandName(card.name) : w === 'basic land' ? isLandName(card.name) && !!ti && ti.types.has('basic') : !!ti && ti.types.has(w); }
    if (ok) k *= /twice/i.test(m[2]) ? 2 : 3;
  }
  return k;
}
// The extra mana tapping it makes, as a list of the colours each one may be: [['G'], ['W','U','B','R','G'], ...].
// cols: the mana its own ability made. With cols unknown (null), only mana whose colour doesn't depend on it is listed.
function manaExtras(card, cols) {
  const out = [], k = manaMult(card);
  if (k > 1) { if (!cols) return null; for (let i = 1; i < k; i++) for (const c of cols) out.push([c]); }
  for (const { src, r } of manaTrigsFor(card)) {
    if (r.fixed) r.fixed.forEach(c => out.push([c]));
    else if (r.chosen) { const ch = maChosen(src); if (ch.length) out.push(ch); }
    else if (r.any) for (let i = 0; i < r.any; i++) out.push(MA_ANY.slice());
    else if (r.same) { if (!cols) return null; const s = [...new Set(cols)]; if (s.length) out.push(s); }
  }
  return out;
}
// The mana its own ability makes when that is always the same (a Forest, a bounce land, Sol Ring); null when you choose.
function manaBaseFixed(card) {
  if (isLandName(card.name)) { const lm = landMulti(card); if (lm) return lm.fixed.slice(); const cols = landManaColors(card); return cols.length === 1 ? cols.slice() : null; }
  const r = rockInfo(card); if (!r) return null; if (r.fixed) return rockFixed(card, r); return null;
}
// Extra mana a payment can count on (manaSources): only when its colours are known before it is tapped.
function manaExtraSlots(card) {
  if (!state || !card) return []; const base = manaBaseFixed(card);
  const ex = manaExtras(card, base); return ex || [];
}
function maFloat(card, lists, why) {
  const fixed = lists.filter(l => l.length === 1).map(l => l[0]), pick = lists.filter(l => l.length > 1);
  for (const c of fixed) addFloatingMana(c, 1, null, card);
  if (fixed.length) log(`${card.name}: ${fixed.map(c => '{' + c + '}').join('')} more ${why}`);
  const next = i => { if (i >= pick.length) { render(); return; } openManaChoice(card, col => { if (col) { addFloatingMana(col, 1, null, card); log(`${card.name}: {${col}} more ${why}`); } next(i + 1); }, pick[i]); };
  if (pick.length) next(0);
}
const MA_WHY = '(rule 605.1b / 106.12b: added at once, without using the stack)';
// After a permanent is tapped for mana by hand: cols is the mana its ability made.
function manaTapped(card, cols) {
  if (!state || !card) return; const ex = manaExtras(card, cols || []);
  if (ex && ex.length) maFloat(card, ex, MA_WHY);
}
// After a payment tapped it: keys are the parts of its mana the payment used ('b' its own mana, 'x0', 'x1' ... the extra mana listed by manaExtraSlots).
// What the payment didn't use floats. A permanent whose extra mana wasn't counted on (its colour depends on what it made) makes it now.
function manaTapPaid(card, keys, paidCol) {
  if (!state || !card) return; const slots = manaExtraSlots(card);
  if (slots.length && keys) { const left = slots.filter((_, i) => !keys.includes('x' + i));
    if (isLandName(card.name) && !landMulti(card) && !keys.includes('b')) { const b = manaBaseFixed(card); if (b) left.unshift(b); }
    if (left.length) maFloat(card, left, MA_WHY + ', not needed for this payment, so it floats'); return; }
  const base = manaBaseFixed(card) || (paidCol ? [paidCol] : null); const ex = manaExtras(card, base || []);
  if (ex && ex.length) maFloat(card, ex, MA_WHY);
}
let PAY_SLOTS = new Map();   // card id -> the parts of its mana the last payment plan used
function paySlotNote(s) { if (!s || !s.card) return; const k = s.xslot !== undefined ? 'x' + s.xslot : 'b'; const a = PAY_SLOTS.get(s.card.id) || []; a.push(k); PAY_SLOTS.set(s.card.id, a); }
// A mana rock's own mana, counted when it is tapped: "{G} for each Elf you control", "{C} for each charge counter on this artifact".
function rockFixed(c, r) {
  if (!r || !r.fixed) return [];
  if (r.perCtr) { const n = (c.counters && typeof c.counters === 'object' && c.counters[r.perCtr]) || 0; return Array(n).fill(r.fixed[0]); }
  if (r.per) { const n = csCount(r.per, c) || 0; return Array(n).fill(r.fixed[0]); }
  return r.fixed;
}
// Mana abilities given to lands (613.1f): Chromatic Lantern, Joiner Adept.
const LAND_GRANT_RE = /^Lands you control have "\{T\}: Add one mana of any colou?r\."\.?$/i;
function grantedLandAny(c) {
  if (!state || !c || !isLandName(c.name) || !state.battlefield.includes(c)) return null;
  for (const g of state.battlefield) for (const ln of String(cardText(g) || '').replace(/[“”]/g, '"').split('\n')) if (LAND_GRANT_RE.test(ln.trim())) return g;
  return null;
}
// How the card reader describes these lines (src/37).
function manaLineNote(stripped) {
  const s = String(stripped).replace(/[“”]/g, '"').trim();
  if (LAND_GRANT_RE.test(s)) return 'Static ability (rule 613.1f): your lands also tap for one mana of any color, by hand and when you pay.';
  if (/^Treasures you control have "\{T\}, Sacrifice this artifact: Add two mana of any one colou?r\."\.?$/i.test(s)) return 'Static ability (rule 613.1f): each Treasure you control makes two mana of one color when you sacrifice it, by hand and when you pay.';
  if (/^(?:creatures|artifacts|creature tokens|artifact creatures) you control have "\{T\}: Add (?:one mana of any colou?r|\{[WUBRGC]\})\."\.?$/i.test(s)) return 'Static ability (rule 613.1f): the permanents it names tap for that mana, by hand and when you pay.';
  if (/^If you tap an? (?:permanent|land|basic land|creature|artifact) for mana, it produces (?:twice|three times) as much of that mana instead\.?$/i.test(s)) return 'Replacement effect (rule 106.12b, 614.1a): tapping one of them for mana makes that much more of the same mana, by hand and when you pay.';
  const m = /^(?:Whenever|When) [^,]+ (?:is|are) tapped for mana, (.+)$/i.exec(s) || /^(?:Whenever|When) (?:you|a player) taps? an? [^,]+ for mana, (.+)$/i.exec(s);
  if (m && manaTrigRead(m[1])) return 'Triggered mana ability (rule 605.1b): the mana is added at once when the land is tapped, without using the stack (605.4a), by hand and when you pay.';
  return null;
}
