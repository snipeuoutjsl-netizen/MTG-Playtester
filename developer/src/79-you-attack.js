// ---- v0.99.124 "Whenever you attack" (CR 508.3c, 508.3d): it triggers once, when you declare one or more attackers (not for a creature put onto the
// battlefield attacking, 508.3a). The words after it narrow it, read here as a grammar rather than card by card:
//   Whenever you attack[ a player | an opponent | a player or planeswalker][ with <how many> <which creatures>][ while <condition>],
//   <how many>: one/two/three/four/five or more, at least N, exactly N;  <which>: creatures, other creatures, legendary creatures, non-X creatures,
//   a subtype or several ("Elves", "Goblins and/or Orcs"), "with flying" (any keyword), "with power N or greater/less", "with counters on them",
//   "that have <keyword>";  "with creatures with total power N or greater";  "while creatures you control have total power N or greater".
// In a goldfish game every attack is at your opponent, so "a player" always holds. A wording outside this grammar (your commander, enchanted player,
// the player with the initiative, "and whenever a God dies") is left unrecognised rather than guessed.
const YA_NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6 };
function yaKindTest(kind) {
  let k = String(kind || '').trim(), other = false; const quals = [];
  if (/^other /.test(k)) { other = true; k = k.slice(6); }
  let m;
  while ((m = /\s+(with (?:power|toughness) (\d+) or (greater|less)|with counters on them|with ([a-z][a-z ]*?)|that have ([a-z][a-z ]*?))$/.exec(k))) {
    if (m[2]) { const stat = /toughness/.test(m[1]) ? 't' : 'p', n = +m[2], ge = m[3] === 'greater'; quals.push(c => { const v = ptCalc(c)[stat]; return ge ? v >= n : v <= n; }); }
    else if (/counters on them/.test(m[1])) quals.push(c => counterCount(c) > 0);
    else { const kw = (m[4] || m[5] || '').trim(); if (!kw) return null; quals.push(c => hasKw(c, kw)); }
    k = k.slice(0, m.index).trim();
  }
  let base;
  if (/^creatures?$/.test(k)) base = () => true;
  else if (/^legendary creatures?$/.test(k)) base = c => { try { return permTypeInfo(c).legendary; } catch (e) { return false; } };
  else if ((m = /^non-([a-z]+) creatures?$/.exec(k))) { const sub = singularWord(m[1]); base = c => { try { return !permTypeInfo(c).subs.has(sub); } catch (e) { return false; } }; }
  else {
    const subs = k.split(/\s+(?:and\/or|or|and)\s+|,\s*/).map(w => singularWord(w.trim())).filter(Boolean);
    if (!subs.length || !subs.every(w => isKnownSubtype(w))) return null;
    base = c => { try { const ti = permTypeInfo(c); return subs.some(w => ti.subs.has(w)) || (ti.changeling && CREATURE_TYPES.some(x => x.toLowerCase() === w)); } catch (e) { return false; } };
  }
  return (c, src) => { if (other && src && c.id === src.id) return false; let cr = false; try { cr = permTypeInfo(c).types.has('creature'); } catch (e) { cr = false; } return cr && base(c) && quals.every(q => q(c)); };
}
// -> { test(src, attackers) } for a "whenever you attack" condition (lower case), { unsupported: true } for one outside the grammar, null otherwise
function youAttackTrigger(cond) {
  const m = /^whenever you attack(?: (?:a player|an opponent|a player or planeswalker))?(?: with (.+?))?(?: while (.+?))?$/.exec(cond); if (!m) return null;
  const withP = m[1] || '', whileP = m[2] || '';
  let pick = null, k;
  if (!withP) pick = () => true;
  else if ((k = /^creatures with total power (\d+) or greater$/.exec(withP))) { const n = +k[1]; pick = (src, atk) => atk.reduce((a, c) => a + Math.max(0, ptCalc(c).p), 0) >= n; }
  else if ((k = /^(one|two|three|four|five|six) or more (.+)$/.exec(withP)) || (k = /^at least (one|two|three|four|five|six) (.+)$/.exec(withP))) { const n = YA_NUM[k[1]], kt = yaKindTest(k[2]); if (!kt) return { unsupported: true }; pick = (src, atk) => atk.filter(c => kt(c, src)).length >= n; }
  else if ((k = /^exactly (one|two|three|four|five|six) (.+)$/.exec(withP))) { const n = YA_NUM[k[1]], kt = yaKindTest(k[2]); if (!kt) return { unsupported: true }; pick = (src, atk) => atk.filter(c => kt(c, src)).length === n; }
  else return { unsupported: true };
  let hold = () => true;
  if (whileP) { if ((k = /^creatures you control have total power (\d+) or greater$/.exec(whileP))) { const n = +k[1]; hold = () => state.battlefield.filter(c => !c.opp && (() => { try { return permTypeInfo(c).types.has('creature'); } catch (e) { return false; } })()).reduce((a, c) => a + Math.max(0, ptCalc(c).p), 0) >= n; } else return { unsupported: true }; }
  return { test: (src, atk) => !!(atk && atk.length) && pick(src, atk || []) && hold() };
}
