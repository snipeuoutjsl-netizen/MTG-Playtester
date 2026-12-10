// ---- v0.99.81 What happened this turn, and the conditions that ask about it
// One record per turn (state.mem, started by memNote in src/06) now also counts attacks, life gained and lost, cards drawn and spells warped.
// Every "this turn" condition is answered from it by turnCond(), which evalCond() (src/63) asks first. Nothing else should keep its own
// per-turn flag: add the event to memBump() at the one place it happens, and the condition here.
//   memBump('attacked', n)    fireTrigger('attack')      memBump('gained', n)  fireTrigger('lifegain')
//   memBump('lost', n)        fireTrigger('lifeloss')    memBump('drawn', 1)   fireTrigger('draw')
//   memBump('warped', 1)      a spell cast for its warp cost
//   memBump('discarded', 1)   fireTrigger('discard')     memBump('cycled', 1) + cycledIds   when the discard paid a cycling cost (v0.99.121)
// The same conditions drive: intervening "if" on triggered abilities (CR 603.4, checked when it triggers and again as it resolves),
// "enters with … counters if …" (Raid), "Activate only if …" (CR 602.5b) and "This spell costs {N} less to cast if …" (CR 601.2f).
function memCur() {
  if (!state) return null;
  let m = state.mem; if (!m || m.turn !== state.turn) m = state.mem = { turn: state.turn, entered: [], left: [], died: [] };
  for (const k of ['attacked', 'gained', 'lost', 'drawn', 'warped', 'cycled', 'discarded', 'gyleft']) if (typeof m[k] !== 'number') m[k] = 0;
  if (!m.cycledIds) m.cycledIds = [];
  return m;
}
function memBump(key, n) { const m = memCur(); if (m && n > 0) m[key] += n; }
function memCount(key) { const m = memCur(); return m ? (m[key] || 0) : 0; }
// fireTrigger() calls this first, so every event is counted once whichever card caused it
function memOnEvent(ev, ctx) {
  if (!state) return;
  if (ev === 'attack') memBump('attacked', ((ctx && ctx.cards) || []).length);
  else if (ev === 'lifegain') memBump('gained', +(ctx && ctx.amount) || 0);
  else if (ev === 'lifeloss') memBump('lost', +(ctx && ctx.amount) || 0);
  else if (ev === 'draw') memBump('drawn', 1);
  else if (ev === 'gyleave') memBump('gyleft', 1);
  else if (ev === 'sacrificed' && ctx && ctx.card) { const m = memCur(); if (!m.sacked) m.sacked = []; memNote('sacked', ctx.card); }   // v0.99.141
  try { if (typeof townQuestEvent === 'function') townQuestEvent(ev, ctx); } catch (e) { /* town quests only */ }   // v0.99.126 Alexandria Town's daily quests count what you do in games
  if (ev === 'discard') { memBump('discarded', 1); if (ctx && ctx.how === 'cycle') { memBump('cycled', 1); memCur().cycledIds.push(ctx.card && ctx.card.id); } }   // v0.99.121 a cycled card is also discarded (702.29a)
}
const isNonlandMem = x => !/\bLand\b/.test(x.type || '');
// A "this turn" condition in the card's words (lower case, no full stop) -> true / false, or null when it is not one of these.
function turnCond(t, g) {
  if (!state) return null;
  let m;
  if (/^you attacked (?:with (?:a|one or more) creatures? )?this turn$/.test(t)) return memCount('attacked') > 0;   // raid
  if (/^you cast (?:it|~|this (?:creature|artifact|enchantment|permanent|card))$/.test(t)) return g && g.enteredFrom ? g.enteredFrom === 'stack' : null;   // v0.99.86 The One Ring, Wildfire Eternal: "if you cast it" (CR 603.4)
  if ((m = t.match(/^you attacked with (\w+) or more creatures this turn$/))) { const k = CS_NUM(m[1]); return isNaN(k) ? null : memCount('attacked') >= k; }
  if (/^you(?:'ve| have)? not attacked this turn$|^you didn'?t attack this turn$/.test(t)) return memCount('attacked') === 0;
  if (/^a permanent (?:you controlled )?left the battlefield (?:under your control )?this turn$/.test(t)) return memThisTurn('left').length > 0;   // revolt
  if (/^a nonland permanent (?:you controlled )?left the battlefield (?:under your control )?this turn$/.test(t)) return memThisTurn('left', isNonlandMem).length > 0;
  if (/^a spell was warped this turn$/.test(t)) return memCount('warped') > 0;   // void: "… or a spell was warped this turn" is split on "or" by evalCond
  if (/^a creature died (?:under your control )?this turn$|^a creature you controlled died this turn$/.test(t)) return memThisTurn('died', x => /\bCreature\b/.test(x.type)).length > 0;   // morbid
  if (/^(?:a|another) creature entered the battlefield under your control this turn$|^(?:a|another) creature entered under your control this turn$/.test(t)) return memThisTurn('entered', x => /\bCreature\b/.test(x.type) && !(g && x.id === g.id && /^another/.test(t))).length > 0;
  if (/^(?:an|each|any) opponents? (?:lost life|has lost life|was dealt damage|has been dealt damage) this turn$/.test(t)) return state.oppLifeLostTurn === state.turn;   // bloodthirst-style
  if (/^you gained life this turn$|^you(?:'ve| have) gained life this turn$/.test(t)) return memCount('gained') > 0;
  if ((m = t.match(/^you(?:'ve| have)? gained (\w+) or more life this turn$/))) { const k = CS_NUM(m[1]); return isNaN(k) ? null : memCount('gained') >= k; }
  if (/^you lost life this turn$|^you(?:'ve| have) lost life this turn$/.test(t)) return memCount('lost') > 0;
  if ((m = t.match(/^you(?:'ve| have)? drawn (\w+) or more cards this turn$|^you drew (\w+) or more cards this turn$/))) { const k = CS_NUM(m[1] || m[2]); return isNaN(k) ? null : memCount('drawn') >= k; }
  if (/^you(?:'ve| have)? cast another spell this turn$/.test(t)) return spellsCastNow() >= 1 + (g && g._castCounted === state.turn ? 1 : 0);
  if (/^you(?:'ve| have)? cast (?:a|another) (?:noncreature|instant or sorcery|instant|sorcery|creature|artifact|enchantment) spell this turn$/.test(t)) { const q = t.match(/cast (a|another) (.+?) spell this turn$/), f = ccPhrase(q[2]); return f ? ccCastBefore(g, f.test) >= 1 : null; }   // v0.99.141 each spell cast this turn is remembered (src/32 noteCast)
  if (/^you(?:'ve| have)? sacrificed (?:an?|another) ([a-z ]+?)(?: this turn)$/.test(t)) { const w = t.match(/sacrificed (?:an?|another) ([a-z ]+?) this turn$/)[1]; return memThisTurn('sacked', x => w === 'permanent' || w.split(/ or /).some(k => new RegExp('\\b' + k + '\\b', 'i').test(x.type || ''))).length > 0; }   // v0.99.141
  if (/^one or more cards left your graveyard this turn$/.test(t)) return memCount('gyleft') > 0;   // v0.99.141
  if (/^you(?:'ve| have)? played a land this turn$/.test(t)) return (state.landsPlayed || 0) > 0;
  if ((m = t.match(/^you(?:'ve| have)? cycled (\w+) or more cards this turn$/))) { const k = CS_NUM(m[1]); return isNaN(k) ? null : memCount('cycled') >= k; }   // v0.99.121 Spellpyre Phoenix
  if (/^you(?:'ve| have)? cycled (?:a|another) card this turn$/.test(t)) return memCount('cycled') > 0;
  if (/^you(?:'ve| have)? (?:cycled or discarded|discarded) (?:a|another) card this turn$/.test(t)) return memCount('discarded') > 0;
  if (/^(?:~|this (?:land|creature|permanent|artifact|enchantment)) entered (?:the battlefield )?this turn$/.test(t)) return !!g && g.enteredTurn === state.turn;   // "Activate only if this land entered this turn"
  if ((m = t.match(/^(\w+) or more (nonland permanents|creatures|artifacts|lands|permanents) entered (?:the battlefield )?under your control this turn$/))) { const k = CS_NUM(m[1]); if (isNaN(k)) return null;
    const ty = { 'nonland permanents': x => isNonlandMem(x), creatures: x => /\bCreature\b/.test(x.type || ''), artifacts: x => /\bArtifact\b/.test(x.type || ''), lands: x => /\bLand\b/.test(x.type || ''), permanents: () => true }[m[2]];
    return memThisTurn('entered', ty).length >= k; }
  // coven: three or more creatures with different powers
  if (/^you control three or more creatures with different powers$/.test(t)) return new Set(state.battlefield.filter(c => permZone(c) === 'creatures').map(c => ptCalc(c).p)).size >= 3;
  return null;
}
// CR 603.4 an intervening "if": "When/Whenever/At …, if <condition>, <effect>". The effect text of a trigger then starts "if <condition>, ".
// Returns { cond, rest, value } or null. "If you do" / "If you don't" / "If it's …" that the app cannot read are left alone (value null).
function interveningIf(effect, g) {
  const m = /^if ([^,]+?), (.+)$/is.exec(String(effect || '').trim()); if (!m) return null;
  if (/^you (?:do|don'?t|can'?t|can)$/i.test(m[1].trim())) return null;
  let v = null; try { v = evalCond(m[1], g); } catch (e) { v = null; }
  return { cond: m[1], rest: m[2].charAt(0).toUpperCase() + m[2].slice(1), value: v };
}
// "enters with a +1/+1 counter on it if you attacked this turn" (Raid, Cindering Cutthroat): false -> no counters; unreadable -> counters, with a note
function etbCounterCondOk(c, tx) {
  const m = /\benters(?: the battlefield)? with [^.]*? counters? on it if ([^.]+)\./i.exec(tx); if (!m) return true;
  const v = evalCond(m[1], c);
  if (v === false) { log(`${c.name}: enters without counters (${m[1]}: not this turn)`); return false; }
  if (v === null) log(`${c.name}: enters with its counters; check yourself that ${m[1]}`);
  return true;
}
