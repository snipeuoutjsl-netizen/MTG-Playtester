// ---------------------------------------------------------------- v0.99.127 the trigger reader: trigger conditions read by their grammar
// A triggered ability (CR 603.1) starts with "When", "Whenever" or "At", and its trigger condition runs to the first comma. parseTriggers
// (src/04-triggered-abilities.js) knows a list of fixed phrases; a condition that is not on the list is read here, by its grammar:
//   At <time>        "the beginning of [each | each of | the next] [your | each opponent's | each player's] <step or phase> [on <whose> turn]",
//                    "end of combat"                                                                       (CR 501-514, 603.2)
//   When/Whenever    <subject> <verb> [<complement>] [<modifier>]:   "another nontoken creature you control dies",
//                    "~ becomes blocked by a creature", "you sacrifice a Clue", "one or more +1/+1 counters are put on ~"  (an event, 603.2)
//                    <state>: "you control no Islands", "there are no creatures on the battlefield"           (a state trigger, 603.8)
// Subjects and objects are noun phrases: this object ("~", "this Case", or the card's name shortened, CR 201.5), what it is attached to
// ("equipped creature"), a player ("you", "an opponent", "a player"), or a description ("another nontoken creature you control with flying").
// Subjects joined by "or" ("~ or another creature you control") and verbs joined by "or" ("blocks or becomes blocked") are each the event.
// A word the reader does not know makes the whole condition unknown: nothing is guessed (an unknown trigger is shown as such, never fired).
const TG_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const TG_ORD = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10 };
const TG_POSS = "your|each opponent's|an opponent's|target opponent's|each player's|the active player's|enchanted player's|enchanted opponent's|the chosen player's|that player's|each other player's|its controller's|their";
function tgWhose(p) { if (!p) return 'each'; if (p === "opponent's") return 'opp'; if (p === "player's") return 'each'; if (p === 'your') return 'you'; if (/opponent|other player/.test(p)) return 'opp'; if (/each player|active player/.test(p)) return 'each'; if (/enchanted/.test(p)) return 'enchanted'; return 'other'; }
const TG_STEPS = [[/^upkeeps?$/, 'upkeep'], [/^draw steps?$/, 'draw'], [/^(?:precombat|first) main phases?$/, 'main1'], [/^(?:postcombat|second) main phases?$/, 'main2'], [/^main phases?$/, 'main'], [/^combat$/, 'begin_combat'], [/^end steps?$/, 'end'], [/^cleanup steps?$/, 'cleanup']];
function tgReadAt(s) {
  let m = s.match(/^end of combat(?: on (your|each opponent's|each player's) turn)?$/);
  if (m) return { kind: 'at', step: 'end_combat', whose: m[1] ? tgWhose(m[1]) : 'each' };
  m = s.match(new RegExp("^the beginning of (the next |your next |the |each of |each (?!opponent's |player's |other player's ))?(?:(" + TG_POSS + ") )?(.+?)(?: on (" + TG_POSS + ") turn)?(?: (of each turn|this turn|of the turn))?$"));
  if (!m) return null;
  const st = TG_STEPS.find(([re]) => re.test(m[3])); if (!st) return null;
  const pre = m[1] || '', whose = m[2] ? tgWhose(m[2]) : m[4] ? tgWhose(m[4]) : /each/.test(pre) ? 'each' : 'this';
  return { kind: 'at', step: st[1], whose, next: /next/.test(pre), thisTurn: m[5] === 'this turn' };
}
// ---- noun phrases
const TG_TYPES = ['creature', 'artifact', 'enchantment', 'land', 'planeswalker', 'battle', 'instant', 'sorcery', 'kindred'];
const TG_COLORS = ['white', 'blue', 'black', 'red', 'green', 'colorless', 'multicolored', 'monocolored', 'colored'];
const TG_ADJ = ['nontoken', 'token', 'legendary', 'nonlegendary', 'basic', 'nonbasic', 'snow', 'historic', 'modified', 'attacking', 'blocking', 'tapped', 'untapped', 'face-down', 'equipped', 'enchanted', 'outlaw'];
const TG_NOUN = ['permanent', 'card', 'spell', 'token', 'source', 'object', 'commander'];
function tgWordKind(w) {
  const s = singularWord(w);
  if (TG_TYPES.includes(s) || TG_TYPES.includes(w)) return 'type';
  if (/^non-?/.test(w) && (TG_TYPES.includes(singularWord(w.replace(/^non-?/, ''))) || TG_COLORS.includes(w.replace(/^non-?/, '')) || isKnownSubtype(singularWord(w.replace(/^non-?/, ''))))) return 'not';
  if (TG_COLORS.includes(w)) return 'color';
  if (TG_ADJ.includes(w)) return 'adj';
  if (TG_NOUN.includes(s) || TG_NOUN.includes(w)) return 'noun';
  if (isKnownSubtype(s) || isKnownSubtype(w)) return 'sub';
  if (w === 'or' || w === 'and' || w === 'and/or') return 'conj';
  return null;
}
// the core of an object phrase ("nontoken Elf or Warrior creature"): every word must be known, and something must name what it is
function tgCore(core) {
  const words = core.replace(/,/g, ' ').split(/\s+/).filter(Boolean); if (!words.length) return null;
  const out = { types: [], nots: [], colors: [], adjs: [], nouns: [], subs: [], anyOr: words.includes('or') || words.includes('and/or') };
  for (const [i, w] of words.entries()) {
    if (i === words.length - 1 && /^tokens?$/.test(w)) { out.nouns.push('token'); continue; }   // "a token you control": token names the thing (in "a token creature" it describes it)
    const k = tgWordKind(w); if (!k) return null;
    const s = singularWord(w);
    if (k === 'type') out.types.push(s); else if (k === 'not') out.nots.push(singularWord(w.replace(/^non-?/, ''))); else if (k === 'color') out.colors.push(w);
    else if (k === 'adj') out.adjs.push(w); else if (k === 'noun') out.nouns.push(s); else if (k === 'sub') out.subs.push(s);
  }
  if (!out.types.length && !out.nouns.length && !out.subs.length) return null;
  return out;
}
const TG_CTRL = [["you control but don't own", 'you'], ["you don't control", 'opp'], ['you control', 'you'], ['an opponent controls', 'opp'], ['your opponents control', 'opp'], ['a player controls', 'any'], ['you own', 'you'], ['an opponent owns', 'opp']];
// "with flying", "with power 2 or less", "with a +1/+1 counter on it", "other than ~", "that's enchanted or equipped"
function tgQual(q) {
  let m;
  if ((m = q.match(/^with (power|toughness|mana value) (\d+) or (greater|less|more|fewer)$/))) { const st = m[1], n = +m[2], ge = /greater|more/.test(m[3]); return (c) => { const v = st === 'mana value' ? ((cardInfo(c.name) || {}).cmc || 0) : st === 'power' ? ptCalc(c).p : ptCalc(c).t; return ge ? v >= n : v <= n; }; }
  if ((m = q.match(/^with (?:an?|one or more) ([+\-]\d\/[+\-]\d|[a-z]+) counters? on (?:it|them)$/))) { const k = m[1]; return c => counterCount(c, k) > 0; }
  if (/^with (?:a counter|counters) on (?:it|them)$/.test(q)) return c => counterCount(c) > 0;
  if (/^(?:each )?with power greater than (?:its|their) base power$/.test(q)) return c => { const i = cardInfo(c.name), b = i && i.pt ? parseInt(String(i.pt), 10) : NaN; return !isNaN(b) && ptCalc(c).p > b; };
  if ((m = q.match(/^with ([a-z][a-z ]*)$/)) && KW_ENFORCED.has(m[1])) { const kw = m[1]; return c => hasKw(c, kw); }
  if ((m = q.match(/^without ([a-z][a-z ]*)$/)) && KW_ENFORCED.has(m[1])) { const kw = m[1]; return c => !hasKw(c, kw); }
  if (/^other than ~$/.test(q)) return (c, src) => !src || c.id !== src.id;
  if (/^that(?:'s| is) enchanted or equipped$/.test(q)) return c => state.battlefield.some(x => x.att === c.id);
  return null;
}
function tgNP(np0, card) {
  const np = np0.trim(); let m;
  if (!np) return null;
  if (np === '~' || np === 'this ~' || /^this [a-z]+$/.test(np) || np === 'it') return { kind: 'self' };   // 'this ~': a card whose short name is its type (Case of the Lost Witness: "this Case", CR 201.5)
  if ((m = np.match(/^(equipped|enchanted) (creature|land|artifact|permanent|planeswalker|enchantment)$/))) return { kind: 'host', how: m[1], type: m[2] };
  if (np === 'enchanted player') return { kind: 'player', who: 'enchanted' };
  if (np === 'you') return { kind: 'player', who: 'you' };
  if (/^(?:an opponent|each opponent|one of your opponents|your opponents|one or more of your opponents|one or more opponents|target opponent|defending player)$/.test(np)) return { kind: 'player', who: 'opp' };
  if (/^(?:a player|any player|each player|players|one or more players|target player|the chosen player|that player|another player)$/.test(np)) return { kind: 'player', who: 'any' };
  if (np === 'your commander') return { kind: 'object', quant: 'a', ctrl: 'you', commander: true, core: { types: [], nots: [], colors: [], adjs: [], nouns: ['commander'], subs: [] }, quals: [] };
  if ((m = np.match(/^(a|an|one or more|the (\w+)) (\S+) counters?$/))) return { kind: 'counter', ctype: m[3], batch: m[1] === 'one or more', nth: m[2] ? TG_ORD[m[2]] || 0 : 0, last: m[2] === 'last' };
  if ((m = np.match(/^(a|an|one or more) counters?$/))) return { kind: 'counter', ctype: '', batch: m[1] === 'one or more' };
  // the card's own name, shortened (CR 201.5): "Kiora" for Kiora, the Rising Tide; "Captain Kirk" for Captain James T. Kirk
  if (card && card.name && !/^(?:a|an|another|one|two|three|the|each|all|any|other)\b/.test(np)) {
    const nw = new Set(norm(String(card.name).split(' // ')[0]).split(/[\s,.'’-]+/).filter(Boolean)), sw = norm(np).split(/[\s,.'’-]+/).filter(Boolean);
    if (sw.length && sw.every(w => nw.has(w))) return { kind: 'self' };
  }
  m = np.match(/^(another|other|one or more other|one or more|two or more|three or more|an?|each|the|all|any)\s+(.+)$/);
  const quant = m ? m[1] : '', o = { kind: 'object', quant, other: /other/.test(quant), batch: /or more/.test(quant), min: /^(two|three) or more/.test(quant) ? TG_NUM[quant.split(' ')[0]] : 0, ctrl: 'any', quals: [] };
  let rest = m ? m[2] : np;
  for (const [ph, who] of TG_CTRL) { const i = rest.indexOf(' ' + ph); if (i >= 0 && (rest.length === i + ph.length + 1 || rest[i + ph.length + 1] === ' ')) { o.ctrl = who; rest = (rest.slice(0, i) + rest.slice(i + ph.length + 1)).trim(); break; } }
  let q;
  while ((q = rest.match(/\s+((?:each )?with(?:out)? .+|other than ~|that(?:'s| is) .+)$/))) { const f = tgQual(q[1]); if (!f) return null; o.quals.push(f); rest = rest.slice(0, q.index).trim(); }
  if (/^other\s/.test(rest)) { o.other = true; rest = rest.slice(6); }
  if ((m = rest.match(/^(.+?) (?:in|from) (your|an opponent's|a) graveyard$/))) { o.gy = m[2]; rest = m[1]; }
  const core = tgCore(rest); if (!core) return null;
  o.core = core;
  return o;
}
// ---- verbs: each entry reads the words from the verb on and says which event it is
const TG_VSTART = /^(?:enters?|dies|die|(?:is|are|'re) (?:put|dealt|turned|tapped|returned|exiled|sacrificed|removed|milled)|leaves?|attacks?|blocks?|becomes?|deals?|casts?|copies|copy|draws?|discards?|sacrifices?|gains?|loses?|lose|cycles?|plays?|searches|search|puts?|taps?|explores?|connives?|fights?|mutates?|transforms?|exploits?|evolves?|trains?|crews?|saddles?|enlists?|phases|proliferate|scry|surveil|commits?|expend|rolls?|wins?|clash(?:es)?|faces?|tempts?|activates?|creates?|collects?|foretells?|discovers?|unlocks?|completes?|ventures?|finish|untaps?|shuffles?|chooses?|gets?|causes?|specializes?)\b/;
const TG_VERBS = [
  [/^enters?(?: the battlefield)?(.*)$/, m => ({ v: 'enter', comp: m[1].trim() })],
  [/^(?:dies|die)$/, () => ({ v: 'die' })],
  [/^(?:is|are) put into (?:a|your|an opponent's|its owner's|their owners'|a player's) graveyard(?: from (anywhere|the battlefield|your library|your hand|a library|anywhere other than the battlefield))?$/, m => ({ v: m[1] === 'the battlefield' ? 'die' : 'to-gy', from: m[1] || 'anywhere', anyGy: true })],
  [/^(?:leaves|leave) the battlefield$/, () => ({ v: 'leave' })],
  [/^(?:leaves|leave) (your|an opponent's|a player's) graveyard$/, m => ({ v: 'leave-gy', whose: m[1] })],
  [/^becomes? blocked(?: by (.+))?$/, m => ({ v: 'blocked', by: m[1] || '' })],
  [/^(?:blocks|block)(?: (.+))?$/, m => ({ v: 'block', comp: m[1] || '' })],
  [/^(?:attacks|attack)(?: (.+))?$/, m => ({ v: 'attack', comp: m[1] || '' })],
  [/^becomes? tapped$/, () => ({ v: 'tapped' })],
  [/^becomes? untapped$/, () => ({ v: 'untapped' })],
  [/^(?:is|are) tapped for mana$/, () => ({ v: 'tap-mana' })],
  [/^(?:taps|tap) (.+) for mana$/, m => ({ v: 'tap-mana', obj: m[1] })],
  [/^becomes? the target of (.+)$/, m => ({ v: 'targeted', comp: m[1] })],
  [/^(?:is|are|'re) dealt (combat |noncombat )?damage(?: by (.+))?$/, m => ({ v: 'dealt-damage', combat: (m[1] || '').trim(), by: m[2] || '' })],
  [/^(?:deals|deal) (combat |noncombat )?damage(?: to (.+?))?$/, m => ({ v: 'deal-damage', combat: (m[1] || '').trim(), to: m[2] || '' })],
  [/^(?:is|are) turned face up$/, () => ({ v: 'face-up' })],
  [/^(?:casts|cast) (.+)$/, m => ({ v: 'cast', obj: m[1] })],
  [/^(?:copies|copy) (.+)$/, m => ({ v: 'copy', obj: m[1] })],
  [/^(?:draws|draw) (.+)$/, m => ({ v: 'draw', obj: m[1] })],
  [/^(?:discards|discard) (.+)$/, m => ({ v: 'discard', obj: m[1] })],
  [/^(?:sacrifices|sacrifice) (.+)$/, m => ({ v: 'sacrifice', obj: m[1] })],
  [/^(?:is|are) sacrificed$/, () => ({ v: 'sacrificed' })],
  [/^(?:gains|gain) life$/, () => ({ v: 'lifegain' })],
  [/^(?:loses|lose) life$/, () => ({ v: 'lifeloss' })],
  [/^(?:gains|gain) or (?:loses|lose) life$/, () => ({ v: 'lifegain-or-loss' })],
  [/^(?:loses|lose) the game$/, () => ({ v: 'lose-game' })],
  [/^(?:cycles|cycle)(?: (.+))?$/, m => ({ v: 'cycle', obj: m[1] || '' })],
  [/^(?:plays|play) (.+)$/, m => ({ v: 'play', obj: m[1] })],
  [/^(?:is|are) put on (.+)$/, m => ({ v: 'counter-put', on: m[1] })],
  [/^(?:puts|put) (.+?) on (.+)$/, m => ({ v: 'counter-put', what: m[1], on: m[2] })],
  [/^(?:is|are) removed from (.+)$/, m => ({ v: 'counter-removed', from: m[1] })],
  [/^(?:is|are) (?:returned|exiled|milled)\b.*$/, m => ({ v: 'other', what: m[0] })],
  [/^(?:explores|explore|connives|connive|fights|fight|mutates|mutate|evolves|evolve|trains|train|specializes)$/, m => ({ v: 'kw-' + singularWord(m[0]).replace(/s$/, '') })],
  [/^(?:activates|activate) a loyalty ability(?: of (.+))?$/, m => ({ v: 'loyalty', obj: m[1] || '' })],   // v0.99.140 (606)
  [/^(?:exploits|exploit) (?:a creature|one or more creatures)$/, () => ({ v: 'exploit' })],
  [/^(?:you )?unlocks? this (?:door|room)$/, () => ({ v: 'unlock' })],
];
function tgVerb(vp) {
  if (/^gain or lose life$/.test(vp) || /^gains or loses life$/.test(vp)) return [{ v: 'lifegain-or-loss' }];
  const pieces = vp.split(/ or (?=(?:enters?|dies|die|attacks?|blocks?|becomes?|deals?|casts?|copies|draws?|discards?|sacrifices?|cycles?|plays?|transforms?|crews?|saddles?|leaves?)\b)/);
  const out = [];
  for (const p of pieces) { let r = null; for (const [re, fn] of TG_VERBS) { const m = p.match(re); if (m) { r = fn(m); break; } } if (!r) return null; out.push(r); }
  return out;
}
const TG_TAIL = [[/ for the first time each turn$/, 'firstEachTurn'], [/ during your turn$/, 'yourTurn'], [/ during (?:an|each) opponent's turn$/, 'oppTurn'], [/ during your main phase$/, 'yourMain'], [/ this turn$/, 'thisTurn'], [/ while (?:it's|~ is|this card is) exiled$/, 'exiled'], [/ while you're activating a craft ability$/, 'craft'], [/ while casting a spell with emerge$/, 'emerge']];
// The condition is cut at its first comma, which also cuts a list inside it ("Whenever another Frog, Rabbit, Raccoon, or Squirrel you control enters, ...").
// When the cut condition can't be read and ends in a type word, the list's items are taken back from the effect text, one at a time.
function tgReadCond(cond, effect, card) {
  const g = readTrigger(cond, card); if (g.kind !== 'unknown') return { g, cond, effect };
  const lw = w => !!w && ['type', 'not', 'color', 'adj', 'sub', 'noun'].includes(tgWordKind(w.toLowerCase()));
  if (!lw(String(cond).trim().split(' ').pop())) return { g, cond, effect };
  const parts = String(effect || '').split(/,\s*/);
  for (let k = 1; k < Math.min(parts.length, 7); k++) {
    const it = parts[k - 1].replace(/^(?:and|or|and\/or) /i, ''); if (!lw(it.split(' ')[0])) break;
    const c2 = cond + ', ' + parts.slice(0, k).join(', '), g2 = readTrigger(c2, card);
    if (g2.kind !== 'unknown') return { g: g2, cond: c2, effect: parts.slice(k).join(', ') };
    if (/ /.test(it)) break;   // an item of more than one word ends the list
  }
  return { g, cond, effect };
}
// cond: the condition up to the comma, with the card's own name already "~". -> structure, or { kind: 'unknown' }
function readTrigger(cond, card) {
  let s0 = String(cond || '').toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/g, ' ').trim().replace(/\byou're\b/g, 'you are');
  // a list inside the condition: "a Frog, Rabbit, or Squirrel" (or), "a nontoken, non-Angel creature" (and)
  if (s0.includes(',')) { s0 = s0.replace(/, (or|and\/or|and) /g, ' $1 '); s0 = / or | and\/or /.test(s0) ? s0.replace(/, /g, ' or ') : s0.replace(/, /g, ' '); }
  s0 = s0.replace(/^(when|whenever) combat damage is dealt to (.+)$/, '$1 a source deals combat damage to $2');
  const wm = s0.match(/^(when|whenever|at) (.+)$/); if (!wm) return { kind: 'unknown' };
  const word = wm[1]; let s = wm[2];
  if (word === 'at') { const a = tgReadAt(s); return a ? Object.assign(a, { word }) : { kind: 'unknown', word }; }
  const mods = {}; let hit = true;
  while (hit) { hit = false; for (const [re, k] of TG_TAIL) if (re.test(s)) { mods[k] = true; s = s.replace(re, ''); hit = true; } }
  let m;
  // state triggers (CR 603.8)
  if ((m = s.match(/^you control no (other )?(.+)$/))) { const core = tgCore(m[2]); return core ? { kind: 'state', word, test: 'control-no', core, other: !!m[1], mods } : { kind: 'unknown', word }; }
  if ((m = s.match(/^there are no (.+?) on the battlefield$/))) { const core = tgCore(m[1]); return core ? { kind: 'state', word, test: 'none-at-all', core, mods } : { kind: 'unknown', word }; }
  if (/^(?:you have|there are|~ has|an opponent controls|you control) /.test(s)) return { kind: 'state', word, test: 'other', mods };
  // "~ and at least two other creatures attack" (battalion), "~ and/or one or more other Vampires you control enter"
  if ((m = s.match(/^(.+?) and at least (one|two|three|four) other creatures? attack$/))) { const sj = tgNP(m[1], card); return sj ? { kind: 'event', word, subj: [sj], verbs: [{ v: 'attack', comp: '', withOthers: TG_NUM[m[2]] }], mods } : { kind: 'unknown', word }; }
  if (/^day becomes night or night becomes day$/.test(s)) return { kind: 'event', word, subj: [{ kind: 'thing', what: 'day' }], verbs: [{ v: 'daynight' }], mods };
  // find the verb: the first word where a verb starts and the words before it are a subject
  const words = s.split(' ');
  for (let i = 1; i < words.length; i++) {
    const rest = words.slice(i).join(' '); if (!TG_VSTART.test(rest)) continue;
    const subjText = words.slice(0, i).join(' ');
    const alts = subjText.split(/ (?:or|and\/or) (?=(?:~|another\b|(?:equipped|enchanted) [a-z]|this\b|your commander\b|one or more\b|an?\b))/).map(x => tgNP(x, card));
    if (alts.some(x => !x)) continue;
    const verbs = tgVerb(rest); if (!verbs) continue;
    return { kind: 'event', word, subj: alts, verbs, mods };
  }
  return { kind: 'unknown', word };
}
