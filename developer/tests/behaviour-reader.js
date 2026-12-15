// The reader of the card-behaviour sweep (behaviour.js): what a rules text must do to a fixed board, worked out WITHOUT any of the app's code.
// A card is judged only when every sentence of its text is one of the wordings below; one unknown word and the card is left out.
// The board (all real cards): your battlefield, hand, graveyard and library are the same for every card. The opponent's side is not tracked by the app.
const BOARD = {
  battlefield: [   // name, types, colours, mana value, P, T, keywords, tapped
    { n: 'Grizzly Bears', t: 'creature', s: 'bear', c: 'G', mv: 2, p: 2, d: 2, k: [] },
    { n: 'Ornithopter', t: 'artifact creature', s: 'thopter', c: '', mv: 0, p: 0, d: 2, k: ['flying'] },
    { n: 'Colossal Dreadmaw', t: 'creature', s: 'dinosaur', c: 'G', mv: 6, p: 6, d: 6, k: ['trample'] },
    { n: 'Wind Drake', t: 'creature', s: 'drake', c: 'U', mv: 3, p: 2, d: 2, k: ['flying'], tap: true },
    { n: 'Walking Corpse', t: 'creature', s: 'zombie', c: 'B', mv: 2, p: 2, d: 2, k: [] },
    { n: 'Sol Ring', t: 'artifact', s: '', c: '', mv: 1, k: [] },
    { n: 'Propaganda', t: 'enchantment', s: '', c: 'U', mv: 3, k: [] },
    { n: 'Jace Beleren', t: 'legendary planeswalker', s: 'jace', c: 'U', mv: 3, loy: 3, k: [] },
    { n: 'Forest', t: 'basic land', s: 'forest', c: '', mv: 0, k: [] }, { n: 'Island', t: 'basic land', s: 'island', c: '', mv: 0, k: [] },
    { n: 'Swamp', t: 'basic land', s: 'swamp', c: '', mv: 0, k: [] }, { n: 'Mountain', t: 'basic land', s: 'mountain', c: '', mv: 0, k: [] },
    { n: 'Plains', t: 'basic land', s: 'plains', c: '', mv: 0, k: [] }, { n: 'Evolving Wilds', t: 'land', s: '', c: '', mv: 0, k: [] }],
  hand: ['Lightning Bolt', 'Elvish Mystic', 'Sea Gate Oracle', 'Wastes'],
  graveyard: [{ n: 'Llanowar Elves', t: 'creature', s: 'elf druid', c: 'G', mv: 1 }, { n: 'Giant Growth', t: 'instant', s: '', c: 'G', mv: 1 }, { n: 'Divination', t: 'sorcery', s: '', c: 'U', mv: 3 },
    { n: 'Darksteel Ingot', t: 'artifact', s: '', c: '', mv: 3 }, { n: 'Pacifism', t: 'enchantment', s: 'aura', c: 'W', mv: 2 }, { n: 'Terramorphic Expanse', t: 'land', s: '', c: '', mv: 0 }, { n: 'Chandra Nalaar', t: 'legendary planeswalker', s: 'chandra', c: 'R', mv: 5 }],
  // the top of the library first
  library: ['Elvish Visionary', 'Wall of Omens', 'Shock', 'Hill Giant', 'Serra Angel', 'Gray Ogre', 'Opt', 'Air Elemental', 'Craw Wurm', 'Plains', 'Forest', 'Island', 'Swamp', 'Mountain', 'Mind Stone', 'Oblivion Ring', 'Snow-Covered Forest', 'Forest', 'Island', 'Swamp', 'Mountain', 'Plains', 'Giant Spider', 'Raise Dead', 'Holy Strength', 'Kraken Hatchling', 'Runeclaw Bear', 'Goblin Piker', 'Merfolk of the Pearl Trident', 'Pearled Unicorn'],
};
const NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const num = w => (w == null ? null : /^\d+$/.test(w) ? +w : NUM[w.toLowerCase()] || null);
const N = '(a|an|one|two|three|four|five|six|seven|eight|nine|ten|\\d+)';
const KWS = 'flying|first strike|double strike|deathtouch|haste|hexproof|indestructible|lifelink|menace|reach|trample|vigilance|shroud|fear|intimidate|shadow|horsemanship|skulk|defender';
const KWLIST = `(?:${KWS})(?:(?:, | and |, and )(?:${KWS}))*`;
const kws = s => (s ? s.split(/, and | and |, /).map(x => x.trim()).filter(Boolean) : []);
const COL = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };

// "nonland permanent with mana value 2 or less you control" => a test on one of the things above, or null when a word is not known
function phrase(raw) {
  let s = raw.trim().toLowerCase(), ctrl = null; const tests = [];
  s = s.replace(/ (you control|an opponent controls|you don't control|your opponents control)$/, (_, w) => { ctrl = w === 'you control' ? 'you' : 'opp'; return ''; });
  const pt = []; const take = (re, f) => { const m = re.exec(s); if (m) { s = (s.slice(0, m.index) + s.slice(m.index + m[0].length)).trim(); (/power|toughness/.test(m[0]) || !/mana value/.test(m[0]) ? pt : tests).push(f(m)); return true; } return false; };
  const cmp = (v, n, d) => (v === undefined ? false : d === 'less' ? v <= n : d === 'greater' ? v >= n : v === n);
  take(/ with (power|toughness|mana value) (\d+)(?: or (less|greater))?$/, m => x => cmp(m[1] === 'power' ? x.p : m[1] === 'toughness' ? x.d : x.mv, +m[2], m[3]));
  take(new RegExp(` with (${KWS})$`), m => x => (x.k || []).includes(m[1])); take(new RegExp(` without (${KWS})$`), m => x => !(x.k || []).includes(m[1]));
  if (/ (?:with|without|that|from|of|in|enchanted|equipped) /.test(' ' + s + ' ')) return null;
  const one = w => { const parts = w.split(' '), fs = [];
    for (let i = 0; i < parts.length; i++) { const q = parts[i], last = i === parts.length - 1;
      if (COL[q]) fs.push(x => x.c.includes(COL[q])); else if (/^non/.test(q)) { const r = q.slice(3).replace(/^-/, ''); if (COL[r]) fs.push(x => !x.c.includes(COL[r])); else if (['land', 'creature', 'artifact', 'enchantment', 'basic', 'legendary'].includes(r)) fs.push(x => !x.t.split(' ').includes(r)); else if (r === 'token') fs.push(() => true); else return null; }
      else if (q === 'tapped') fs.push(x => !!x.tap); else if (q === 'untapped') fs.push(x => !x.tap); else if (q === 'colorless') fs.push(x => !x.c); else if (q === 'multicolored') fs.push(x => x.c.length > 1);
      else if (['basic', 'legendary', 'artifact', 'creature', 'enchantment', 'land', 'planeswalker'].includes(q)) fs.push(x => x.t.split(' ').includes(q));
      else if (['instant', 'sorcery'].includes(q)) fs.push(x => x.t.split(' ').includes(q)); else if (q === 'permanent' && last) fs.push(x => !/instant|sorcery/.test(x.t));
      else if (/^(?:forest|island|swamp|mountain|plains|zombie|elf|goblin|bear|dinosaur|drake|thopter)$/.test(q)) fs.push(x => x.s.split(' ').includes(q)); else return null; }
    return fs.length ? x => fs.every(f => f(x)) : null; };
  const words = s.replace(/, or /g, ' or ').replace(/, /g, ' or ').split(' or ');
  // "nonblack artifact or creature": an adjective of the first noun only is ambiguous to read, so those are left out
  if (words.length > 1 && words.some(w => w.split(' ').length > 1)) return null;
  const alts = words.map(one); if (alts.some(a => !a)) return null;
  const crea = words.map(w => /creature|permanent/.test(w) || !/\b(?:artifact|enchantment|land|planeswalker)\b/.test(w)), mixed = crea.some(Boolean);
  return { ctrl, test: x => tests.every(f => f(x)) && alts.some((a, i) => a(x) && (mixed && !crea[i] ? true : pt.every(f => f(x)))) };
}
// A target among the things on the board. The first legal one is chosen (the opponent's side is not tracked, so "you don't control" has no tracked target).
function perms(e, raw, o) {
  const other = /^(?:another|other) /.test(raw); const ph = phrase(raw.replace(/^(?:another|other) /, '')); if (!ph) return null;
  const legal = ph.ctrl === 'opp' ? [] : e.b.filter(x => !x.gone && ph.test(x)); e.offers.push({ zone: 'battlefield', names: legal.map(x => x.n), opp: ph.ctrl !== 'you', self: !other && ph.ctrl !== 'opp' && !!(e.selfTypes || e.selfPay) && ph.test(e.selfTypes || e.selfPay), ctrl: ph.ctrl });
  const alive = (o && o.prefer && legal.find(o.prefer)) || legal[0] || null; e.last = alive; e.lastT = true; if (alive) e.want.push(alive.n); else if (ph.ctrl === 'you') return null; else e.want.push('*opp'); return { x: alive };
}
const die = x => { x.gone = 'graveyard'; }, hurt = (x, n) => { if (x.loy !== undefined) { x.loy -= n; if (x.loy <= 0) die(x); } else { x.dmg = (x.dmg || 0) + n; if (x.dmg >= x.d + (x.dt || 0)) die(x); } };
const pump = (x, p, d) => { x.dp = (x.dp || 0) + p; x.dt = (x.dt || 0) + d; if (x.d + x.dt <= 0 || (x.dmg || 0) >= x.d + x.dt) die(x); };
const drawN = (e, n) => { e.hand += n; e.lib -= n; }, each = (e, raw, f) => { const ph = phrase(raw.replace(/s$/, '').replace(/s (with|you control|without)/, ' $1').replace(/ies$/, 'y')); if (!ph || ph.ctrl === 'opp') return false; e.b.filter(x => !x.gone && ph.test(x)).forEach(f); if (e.selfTypes && ph.test(e.selfTypes)) return false; return true; };

// ---- the wordings: [family name, the whole sentence, what it does]. Return false when the sentence turns out not to have one clear meaning.
const S = [
  ['draw N', `^(?:you )?draw ${N} cards?$`, (e, m) => drawN(e, num(m[1]))],
  ['gain N life', '^you gain (\\d+) life$', (e, m) => { e.life += +m[1]; }],
  ['lose N life', '^you lose (\\d+) life$', (e, m) => { e.life -= +m[1]; }],
  ['draw N and lose/gain life', `^(?:you )?draw ${N} cards? and (?:you )?(lose|gain) (\\d+) life$`, (e, m) => { drawN(e, num(m[1])); e.life += (m[2] === 'lose' ? -1 : 1) * +m[3]; }],
  ['each opponent loses N life', '^(each|target) opponent loses (\\d+) life$', (e, m) => { if (m[1].toLowerCase() === 'target') e.player = 'Opponent'; e.opp -= +m[2]; }],
  ['each opponent loses, you gain', '^(each|target) opponent loses (\\d+) life and you gain (\\d+) life$', (e, m) => { if (m[1].toLowerCase() === 'target') e.player = 'Opponent'; e.opp -= +m[2]; e.life += +m[3]; }],
  ['each player loses N life', '^each player loses (\\d+) life$', (e, m) => { e.opp -= +m[1]; e.life -= +m[1]; }],
  ['target player draws N', `^target player draws ${N} cards?$`, (e, m) => { e.player = 'You'; drawN(e, num(m[1])); }],
  ['target player gains N life', '^target player gains (\\d+) life$', (e, m) => { e.player = 'You'; e.life += +m[1]; }],
  ['target player loses N life', '^target player loses (\\d+) life$', (e, m) => { e.player = 'Opponent'; e.opp -= +m[1]; }],
  ['target player mills N', `^target player mills ${N} cards?$`, (e, m) => { e.player = 'You'; e.lib -= num(m[1]); e.gy += num(m[1]); }],
  ['target player discards N', `^target player discards ${N} cards?$`, (e, m) => { e.player = 'You'; if (num(m[1]) > e.handNow + e.hand) return false; e.hand -= num(m[1]); e.gy += num(m[1]); }],
  ['each player discards / draws', `^each player (draws|discards) ${N} cards?$`, (e, m) => { const n = num(m[2]); if (m[1] === 'draws') drawN(e, n); else { if (n > e.handNow + e.hand) return false; e.hand -= n; e.gy += n; } }],
  ['discard N', `^(?:then )?discard ${N} cards?$`, (e, m) => { const n = num(m[1]); if (n > e.handNow + e.hand) return false; e.hand -= n; e.gy += n; }],
  ['draw N, then discard M', `^(?:you )?draw ${N} cards?, then discard ${N} cards?$`, (e, m) => { drawN(e, num(m[1])); e.hand -= num(m[2]); e.gy += num(m[2]); }],
  ['discard N, then draw M', `^discard ${N} cards?, then draw ${N} cards?$`, (e, m) => { e.hand -= num(m[1]); e.gy += num(m[1]); drawN(e, num(m[2])); }],
  ['mill N', `^(?:you )?mill ${N} cards?$`, (e, m) => { e.lib -= num(m[1]); e.gy += num(m[1]); }],
  ['each player mills N', `^each player mills ${N} cards?$`, (e, m) => { e.lib -= num(m[1]); e.gy += num(m[1]); }],
  ['scry N', '^scry (\\d+)$', e => { e.scry = true; }],
  ['scry N, then draw', `^scry (\\d+), then draw ${N} cards?$`, (e, m) => { e.scry = true; drawN(e, num(m[2])); }],
  ['surveil N', '^surveil (\\d+)$', (e, m) => { e.surveil = (e.surveil || 0) + +m[1]; }],
  ['add mana', '^add ((?:\\{[WUBRGC]\\})+)$', (e, m) => { for (const x of m[1].match(/[WUBRGC]/gi)) e.mana[x.toUpperCase()] = (e.mana[x.toUpperCase()] || 0) + 1; }],
  ['damage to target', '^~ deals (\\d+) damage to target ([^.]+)$', (e, m) => { if (/player|opponent/.test(m[2])) { if (!/^(?:player|opponent|opponent or planeswalker|player or planeswalker)$/.test(m[2])) return false; e.player = 'Opponent'; e.opp -= +m[1]; return; } const r = perms(e, m[2]); if (!r) return false; if (r.x) hurt(r.x, +m[1]); }],
  ['damage to any target', '^~ deals (\\d+) damage to any target$', (e, m) => { e.offers.push({ zone: 'battlefield', names: e.b.filter(x => !x.gone && /creature|planeswalker/.test(x.t)).map(x => x.n), opp: true, self: !!(e.selfTypes || e.selfPay) && /creature|planeswalker/.test((e.selfTypes || e.selfPay).t), any: true }); const x = e.b.find(y => !y.gone && /creature/.test(y.t)); e.last = x; e.lastT = true; e.want.push(x.n); hurt(x, +m[1]); }],
  // v0.99.140 one sentence, several recipients: "4 damage to any target and 2 damage to you", "2 damage to target creature and 2 damage to target player" (all dealt at once)
  ['damage to target and to you', '^~ deals (\\d+) damage to (any target|target creature) and (\\d+) damage to you$', (e, m) => { if (/^any/.test(m[2])) { if (RX.find(r => r[0] === 'damage to any target')[2](e, [0, m[1]]) === false) return false; } else { const r = perms(e, 'creature'); if (!r) return false; if (r.x) hurt(r.x, +m[1]); } e.life -= +m[3]; }],
  ['damage to two targets', '^~ deals (\\d+) damage to target creature and (\\d+) damage to target (?:player|opponent)(?: or planeswalker)?$', (e, m) => { const r = perms(e, 'creature'); if (!r) return false; if (r.x) hurt(r.x, +m[1]); e.player = 'Opponent'; e.opp -= +m[2]; }],
  ['damage to a creature and its controller', "^~ deals (\\d+) damage to target creature and (\\d+) damage to (?:that creature's|its) controller$", (e, m) => { const r = perms(e, 'creature'); if (!r || !r.x) return false; hurt(r.x, +m[1]); e.life -= +m[2]; }],
  ['do it to two targets', '^(destroy|exile|tap|untap) target ([^.,]+?) and target ([^.,]+)$', (e, m) => { const go = raw => { const r = perms(e, raw); if (!r) return false; const x = r.x, v = m[1].toLowerCase(); if (x) { if (v === 'destroy') { if (!(x.k || []).includes('indestructible')) die(x); } else if (v === 'exile') x.gone = 'exile'; else x.tap = v === 'tap'; } return true; }; return go(m[2]) && go(m[3]) ? undefined : false; }],
  ['empower Jace', '^empower jace (\\d+)$', (e, m) => { const j = e.tokens.find(t => t.name === 'jace'); if (j) j.loy += +m[1]; else e.tokens.push({ n: 1, name: 'jace', loy: +m[1] }); }],
  ['damage to each creature', '^~ deals (\\d+) damage to each (creature[^.]*)$', (e, m) => each(e, m[2], x => hurt(x, +m[1]))],
  ['damage to each opponent', '^~ deals (\\d+) damage to each opponent$', (e, m) => { e.opp -= +m[1]; }],
  ['damage to target and life', '^~ deals (\\d+) damage to target ([^.]+) and you gain (\\d+) life$', (e, m) => { if (/player|opponent/.test(m[2])) return false; const r = perms(e, m[2]); if (!r) return false; if (r.x) hurt(r.x, +m[1]); e.life += +m[3]; }],
  ['destroy target', '^destroy target ([^.]+)$', (e, m) => { const r = perms(e, m[1]); if (!r) return false; if (r.x) die(r.x); }],
  ['exile target', '^exile target ([^.]+)$', (e, m) => { if (/ card|graveyard|spell|player/.test(m[1])) return false; const r = perms(e, m[1]); if (!r) return false; if (r.x) r.x.gone = 'exile'; }],
  ['bounce target', "^return target ([^.]+) to its owner's hand$", (e, m) => { if (/ card|spell/.test(m[1])) return false; const r = perms(e, m[1]); if (!r) return false; if (r.x) r.x.gone = 'hand'; }],
  ['target on top of library', "^put target ([^.]+) on top of its owner's library$", (e, m) => { if (/ card|spell/.test(m[1])) return false; const r = perms(e, m[1]); if (!r) return false; if (r.x) r.x.gone = 'library'; }],
  ['tap / untap target', '^(tap|untap) target ([^.]+)$', (e, m) => { const tap = m[1].toLowerCase() === 'tap'; const r = perms(e, m[2], { prefer: x => !!x.tap !== tap }); if (!r) return false; if (r.x) r.x.tap = tap; }],
  ['target gets +X/+X', `^target (creature[^.]*?|[a-z]+ creature[^.]*?) gets ([+-]\\d+)/([+-]\\d+)(?: and gains (${KWLIST}))? until end of turn$`, (e, m) => { const r = perms(e, m[1]); if (!r) return false; if (r.x) { pump(r.x, +m[2], +m[3]); r.x.gk = (r.x.gk || []).concat(kws(m[4])); } }],
  ['target gains keyword', `^target (creature[^.]*?|[a-z]+ creature[^.]*?|permanent you control) gains (${KWLIST}) until end of turn$`, (e, m) => { const r = perms(e, m[1]); if (!r) return false; if (r.x) r.x.gk = (r.x.gk || []).concat(kws(m[2])); }],
  ['creatures you control get +X/+X', `^creatures you control get ([+-]\\d+)/([+-]\\d+)(?: and gain (${KWLIST}))? until end of turn$`, (e, m) => { e.b.filter(x => !x.gone && /creature/.test(x.t)).forEach(x => { pump(x, +m[1], +m[2]); x.gk = (x.gk || []).concat(kws(m[3])); }); e.selfPump = true; }],
  ['creatures you control gain keyword', `^creatures you control gain (${KWLIST}) until end of turn$`, (e, m) => { e.b.filter(x => !x.gone && /creature/.test(x.t)).forEach(x => { x.gk = (x.gk || []).concat(kws(m[1])); }); }],
  ['all creatures get -X/-X', '^all creatures get ([+-]\\d+)/([+-]\\d+) until end of turn$', (e, m) => { if (e.selfTypes) return false; e.b.filter(x => !x.gone && /creature/.test(x.t)).forEach(x => pump(x, +m[1], +m[2])); }],
  ['counters on target', `^put ${N} ([+-]1/[+-]1) counters? on target ([^.]+)$`, (e, m) => { const r = perms(e, m[3]); if (!r) return false; const n = num(m[1]) * (m[2][0] === '-' ? -1 : 1); if (r.x) { if (r.x.p === undefined) return false; pump(r.x, n, n); r.x.ctr = (r.x.ctr || 0) + n; } }],
  ['counters on each creature', `^put ${N} \\+1/\\+1 counters? on each (other )?creature you control$`, (e, m) => { if (e.selfTypes && !m[2]) return false; e.b.filter(x => !x.gone && /creature/.test(x.t)).forEach(x => { pump(x, num(m[1]), num(m[1])); x.ctr = (x.ctr || 0) + num(m[1]); }); e.tokens.filter(t => t.p !== undefined).forEach(t => { t.p += num(m[1]); t.d += num(m[1]); }); }],
  ['destroy all', '^destroy all ([^.]+)$', (e, m) => each(e, m[1], x => die(x))],
  ['exile all', '^exile all ([^.]+)$', (e, m) => (/graveyard|card/.test(m[1]) ? false : each(e, m[1], x => { x.gone = 'exile'; }))],
  ['bounce all', "^return all ([^.]+) to their owners' hands$", (e, m) => each(e, m[1], x => { x.gone = 'hand'; })],
  ['create creature tokens', `^create ${N} (tapped )?(\\d+)/(\\d+) ([a-z ]+?) (?:artifact )?creature tokens?(?: with (${KWLIST}))?$`, (e, m) => { e.tokens.push({ n: num(m[1]), p: +m[3], d: +m[4], k: kws(m[6]), tap: !!m[2] }); }],
  ['create Treasure / Food / Clue / Blood / Map', `^create ${N} (tapped )?(treasure|food|clue|blood|map|powerstone) tokens?$`, (e, m) => { e.tokens.push({ n: num(m[1]), name: m[3], tap: !!m[2] || m[3] === 'powerstone' }); }],
  ['investigate', '^investigate( twice)?$', (e, m) => { e.tokens.push({ n: m[1] ? 2 : 1, name: 'clue' }); }],
  ['graveyard to hand', '^return target ([a-z ]*?)card from your graveyard to your hand$', (e, m) => { const r = grave(e, m[1]); if (!r) return false; r.gone = 'hand'; }],
  ['graveyard to battlefield', '^return target ([a-z ]*?card(?: with mana value \\d+(?: or less)?)?) from your graveyard to the battlefield( tapped)?$', (e, m) => { const mv = / with mana value (\d+)( or less)?/.exec(m[1]); const r = grave(e, m[1].replace(/card.*$/, ''), mv && (x => (mv[2] ? x.mv <= +mv[1] : x.mv === +mv[1]))); if (!r || /aura|planeswalker/.test(r.s + r.t)) return false; r.gone = 'battlefield'; r.tap = !!m[2]; }],
  ['graveyard to top of library', '^put target ([a-z ]*?)card from your graveyard on top of your library$', (e, m) => { const r = grave(e, m[1]); if (!r) return false; r.gone = 'library'; }],
  ['search basic land', '^search your library for (?:(a)|up to (one|two|three)) basic land cards?, (?:reveal (?:it|that card|those cards|them), )?put (?:it|that card|them|those cards) (into your hand|onto the battlefield)( tapped)?, then shuffle$', (e, m) => { const n = num(m[1] || m[2]); e.lib -= n; if (/hand/.test(m[3])) e.hand += n; else e.lands = { n, tap: !!m[4] }; e.pickLib = /^(?:Forest|Island|Swamp|Mountain|Plains|Snow-Covered Forest)$/.source; }],
  ['sacrifice a creature', '^(?:each player sacrifices|target player sacrifices|sacrifice) (a|an) (creature|artifact|enchantment|land|permanent)(?: of their choice)?$', (e, m, s) => { if (/^target/i.test(s)) e.player = 'You'; if (e.selfTypes) return false; e.sac = (e.sac || []).concat(m[2]); }],
  ['untap / tap it', '^(untap|tap) (?:it|that creature|that permanent)$', (e, m) => { if (!e.lastT) return false; if (e.last && !e.last.gone) e.last.tap = /^tap/i.test(m[1]); }],
  ['it gains a keyword', `^(?:it|that creature) gains (${KWLIST}) until end of turn$`, (e, m) => { if (!e.lastT) return false; if (e.last && !e.last.gone) e.last.gk = (e.last.gk || []).concat(kws(m[1])); }],
  ['its controller gains / loses N life', '^its controller (gains|loses) (\\d+) life$', (e, m) => { if (!e.lastT) return false; if (e.last) e.life += (m[1] === 'gains' ? 1 : -1) * +m[2]; }],
  ['its controller draws N', `^its controller draws ${N} cards?$`, (e, m) => { if (!e.lastT) return false; if (e.last) drawN(e, num(m[1])); }],
  ['gain life equal to its ...', "^you gain life equal to (?:its|that creature's|that permanent's) (power|toughness|mana value)$", (e, m) => { if (!e.lastT || !e.last) return false; const x = e.last, v = m[1] === 'mana value' ? x.mv : m[1] === 'power' ? x.p : x.d; if (v === undefined || x.dp || x.dt) return false; e.life += v; }],
  ['gain N life for each', '^you gain (\\d+) life for each ([^.]+) you control$', (e, m) => { const k = count(e, m[2]); if (k === null) return false; e.life += +m[1] * k; }],
  ['draw for each', '^draw a card for each ([^.]+) you control$', (e, m) => { const k = count(e, m[1]); if (k === null || k > 25) return false; drawN(e, k); }],
  ['target gets +X/+X for each', '^target creature gets ([+-]\\d+)/([+-]\\d+) until end of turn for each ([^.]+) you control$', (e, m) => { const k = count(e, m[3]); if (k === null) return false; const t = perms(e, 'creature'); if (t.x) pump(t.x, +m[1] * k, +m[2] * k); }],
  ['damage to target equal to the number of', '^~ deals damage to target creature equal to the number of ([^.]+) you control$', (e, m) => { const k = count(e, m[1].replace(/s$/, '')); if (k === null) return false; const t = perms(e, 'creature'); if (t.x) hurt(t.x, k); }],
  ['untap / tap all', '^(untap|tap) all ([^.]+)$', (e, m) => each(e, m[2], x => { x.tap = /^tap/i.test(m[1]); })],
  ['impulse', `^look at the top ${N} cards of your library\\|put one of (?:them|those cards) into your hand and the rest (on the bottom of your library(?: in (?:any|a random) order)?|into your graveyard)$`, (e, m) => { const n = num(m[1]); e.hand++; e.lib--; if (/graveyard/.test(m[2])) { e.lib -= n - 1; e.gy += n - 1; } }],
  ['tutor to hand', '^search your library for an? ((?:creature|artifact|enchantment|land|instant|sorcery|instant or sorcery|artifact or creature|artifact or enchantment|planeswalker|basic [a-z]+)? ?)card, (?:reveal (?:it|that card), )?put (?:it|that card) into your hand, then shuffle$', (e, m) => { if (/planeswalker/.test(m[1])) return false; e.hand++; e.lib--; }],
  ['exile a graveyard card', '^exile target ([a-z ]*?)card from (?:a|your) graveyard$', (e, m) => { const t = grave(e, m[1]); if (!t) return false; t.gone = 'exile'; e.offers[e.offers.length - 1].opp = true; }],
  ['may X; if you do, Y', '^you may (sacrifice an? (?:creature|artifact|enchantment|land|permanent)|discard a card|pay \\d+ life)\\|if you do, (.+)$', (e, m) => { const a = RX.find(([, re]) => re.test(m[1])), b = RX.find(([, re]) => re.test(m[2])), pay = /^pay (\d+) life$/i.exec(m[1]); if ((!a && !pay) || !b) return false; if (pay) e.life -= +pay[1]; else if (a[2](e, a[1].exec(m[1]), m[1]) === false) return false; return b[2](e, b[1].exec(m[2]), m[2]); }],
  // v0.99.140 colours (CR 105.2): how many there are among your permanents, and a permanent that becomes another colour
  ['for each color among', `^(?:you )?(?:draw a card|gain (\\d+) life) for each color among (permanents|creatures) you control$`, (e, m) => { const all = e.b.concat(e.selfTypes ? [e.selfTypes] : []).filter(x => !x.gone && (/^p/.test(m[2]) || /creature/.test(x.t))), n = new Set(all.map(x => x.c || '').join('').split('')).size; if (m[1]) e.life += +m[1] * n; else drawN(e, n); }],
  ['target becomes a color', '^target (creature|permanent) becomes (white|blue|black|red|green|all colors|colorless)(?: until end of turn)?$', (e, m) => { const r = perms(e, m[1]); if (!r) return false; if (r.x) r.x.col = /^all/.test(m[2]) ? 'WUBRG' : COL[m[2].toLowerCase()] || ''; }],
  ["can't be regenerated (rider)", "^(?:it|they) can't be regenerated$", () => {}],
  ["can't be countered (rider)", "^this spell can't be countered$", () => {}],
];
// how many of these you control, or null when the words are not known
function count(e, words) { const w = words.trim().replace(/s$/, ''); if (/ and | or |other|different|card/.test(' ' + w + ' ')) return null; const ph = phrase(w); if (!ph || ph.ctrl) return null; if (e.selfTypes && ph.test(e.selfTypes)) return null; const hit = e.b.filter(x => !x.gone && ph.test(x)); return hit.some(x => /land/.test(x.t)) ? null : hit.length; }
function grave(e, words, more) { const w = words.trim(), ph = w ? phrase(w) : { test: () => true }; if (!ph) return null; const legal = e.g.filter(x => !x.gone && ph.test(x) && (!more || more(x))); if (!legal.length) return null; e.offers.push({ zone: 'graveyard', names: legal.map(x => x.n) }); e.want.push(legal[0].n); return legal[0]; }
const RX = S.filter(s => s[1]).map(([n, r, f]) => [n, new RegExp(r, 'i'), f]);

// the sentences of an effect, applied in order (608.2c)
function effect(tx, e, fams) {
  tx = tx.replace(/\. (If you do, )/g, '|$1').replace(/(look at the top \w+ cards of your library)\. (Put one )/gi, '$1|$2');   // two sentences that are one instruction
  const parts = tx.trim().replace(/\.$/, '').split(/\. |\.\n|\n/).map(x => x.trim()).filter(Boolean); if (!parts.length) return false;
  for (let s of parts) { s = s.replace(/^then /i, '').replace(/^(?:~'s owner) .*/, 'XX');
    const r = RX.find(([, re]) => re.test(s)); if (!r) { const two = /^(.+?),? and (you (?:draw|gain|lose) .+)$/i.exec(s); if (two && !/\btarget\b.*\btarget\b/i.test(s)) { for (const q of [two[1], two[2]]) { const z = RX.find(([, re]) => re.test(q)); if (!z || z[2](e, z[1].exec(q), q) === false) return false; fams.push(z[0]); } continue; } return false; }
    if (r[2](e, r[1].exec(s), s) === false) return false; fams.push(r[0]); }
  return true;
}
const clone = o => JSON.parse(JSON.stringify(o));
const fresh = self => ({ b: clone(BOARD.battlefield), g: clone(BOARD.graveyard), hand: 0, lib: 0, gy: 0, life: 0, opp: 0, mana: {}, tokens: [], offers: [], want: [], handNow: BOARD.hand.length, selfTypes: self || null, selfPay: null });
const NEWCOMER = { n: 'Runeclaw Bear', t: 'creature', s: 'bear', c: 'G', mv: 2, p: 2, d: 2, k: [] };   // the creature that enters for "Whenever another creature enters"
const LINE_OK = new RegExp(`^(?:${KWS}|cycling [^ ]+|flashback [^ ]+|convoke|delve|storm|rebound|retrace|~ enters tapped|\\{t\\}: add \\{[wubrgc]\\}(?: or \\{[wubrgc]\\})?)(?:, (?:${KWS}))*\\.?$`, 'i');
// One card: how it is played (cast; or it enters, dies, or its ability is activated), and what must have changed afterwards. null = not judged.
function read(c) {
  const ty = c.type_line || ''; let tx = (c.oracle_text || '').replace(/’/g, "'").replace(/\([^)]*\)/g, '').replace(/ +\n/g, '\n').replace(/ {2,}/g, ' ').trim(); if (!tx || /\/\//.test(ty)) return null;
  const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); tx = tx.replace(new RegExp(esc(c.name), 'g'), '~'); if (/,/.test(c.name)) tx = tx.replace(new RegExp(`\\b${esc(c.name.split(',')[0])}\\b`, 'g'), '~');
  tx = tx.replace(/\b[Tt]his (?:creature|artifact|enchantment|land|permanent|card)\b/g, '~');
  let lines = tx.split('\n').map(x => x.trim()).filter(Boolean); const fams = [], done = (ctx, e, o) => Object.assign({ name: c.name, tx: c.oracle_text, ctx, fams, e }, o);
  if (/\b(?:Instant|Sorcery)\b/.test(ty)) { if (/\bLesson|Arcane\b/.test('')) return null;
    lines = lines.filter(l => !/^(?:cycling|flashback|convoke|delve|retrace|this spell can't be countered|split second)\b[^.]*\.?$/i.test(l)); if (!lines.length || !c.mana_cost || /\{X\}|\/P\}/.test(c.mana_cost)) return null;
    const e = fresh(null); let addl = null; const a = /^As an additional cost to cast this spell, (sacrifice (?:a|an) (creature|artifact|enchantment|land|permanent)|discard (a|two) cards?|pay (\d+) life)\.$/i.exec(lines[0]);
    if (a) { lines.shift(); fams.push('additional cost: ' + a[1].replace(/\d+|two/, 'N')); if (a[2]) e.sac = [a[2]]; else if (a[3]) { e.hand -= num(a[3]); e.gy += num(a[3]); } else e.life -= +a[4]; addl = a[1]; }
    if (/^Choose (?:one|one or both|one or more|two)\s+\u2014$/i.test(lines[0] || '') && lines.length > 2 && lines.slice(1).every(l => /^\u2022 /.test(l))) { const out = []; if (/^Choose two/i.test(lines[0])) return null;
      lines.slice(1).forEach((l, i) => { const e2 = fresh(null), f2 = fams.slice(); Object.assign(e2, { sac: e.sac && e.sac.slice(), hand: e.hand, gy: e.gy, life: e.life }); if (effect(l.replace(/^\u2022 (?:[A-Z][^.]{0,30} \u2014 )?/, ''), e2, f2)) out.push({ name: c.name, tx: c.oracle_text, ctx: 'mode', fams: f2, e: e2, modes: [i], tag: ' (mode ' + (i + 1) + ')' }); }); return out.length ? out : null; }
    if (!lines.length || !effect(lines.join('\n'), e, fams)) return null; return done('spell', e); }
  if (!/\b(?:Creature|Artifact|Enchantment|Land)\b/.test(ty) || /\b(?:Aura|Equipment|Vehicle|Saga|Class|Case|Room|Background|Planeswalker|Battle|Siege)\b/.test(ty)) return null;
  const trig = lines.filter(l => !LINE_OK.test(l)); if (trig.length !== 1) return null;
  const self = { n: c.name, t: ty.split(' — ')[0].toLowerCase(), s: (ty.split(' — ')[1] || '').toLowerCase(), c: (c.colors || []).join(''), mv: c.cmc || 0, p: /^\d+$/.test(c.power || '') ? +c.power : undefined, d: /^\d+$/.test(c.toughness || '') ? +c.toughness : undefined, k: (c.keywords || []).map(x => x.toLowerCase()) };
  if (/creature/.test(self.t) && (self.p === undefined || self.d === undefined)) return null;
  const l = trig[0].replace(/^[A-Z][A-Za-z' ]+ — (?=When|At )/, ''); let m = /^When ~ (enters|dies), (.+)$/i.exec(l) || /^(Whenever another creature (?:you control )?enters|At the beginning of your upkeep|At the beginning of your end step|At the beginning of combat on your turn), (.+)$/i.exec(l);
  if (m) { const ctx = /^enters$|^dies$/.test(m[1]) ? m[1] : /another/i.test(m[1]) ? 'another creature enters' : /upkeep/i.test(m[1]) ? 'upkeep' : /end step/i.test(m[1]) ? 'end step' : 'combat', e = fresh(ctx === 'dies' ? null : self);
    if (ctx === 'another creature enters') e.b.push(clone(NEWCOMER));
    let bodyTx = m[2].replace(/\bit deals\b/i, '~ deals'); if (/^if |\bif you do\b.*\bif you do\b/i.test(bodyTx)) return null;
    if (/^you may\b/i.test(bodyTx) && !/\. If you do, /i.test(bodyTx)) { bodyTx = bodyTx.replace(/^you may have (target player|target opponent|each opponent) (draw|lose|mill|discard|gain)\b/i, (_, w, v) => w + ' ' + v + 's').replace(/^you may have (?:~|it) deal\b/i, '~ deals').replace(/^you may (gain|lose) /i, 'you $1 ').replace(/^you may /i, ''); fams.push('you may'); if (/^(?:pay|cast|play|have|choose|look|reveal|sacrifice|discard)\b/i.test(bodyTx)) return null; }
    if (/^you may draw [^.]+\. If you do, discard /i.test(bodyTx)) { bodyTx = bodyTx.replace(/^you may /i, '').replace(/\. If you do, /i, ', then '); fams.push('you may'); }
    if (!effect(bodyTx, e, fams)) return null; return done(ctx, e); }
  m = /^((?:\{T\}|(?:\{[WUBRGC\d]+\})+(?:, \{T\})?)?(?:(?:, )?[Ss]acrifice ~)?): (.+)$/.exec(l); if (m && m[1] && !/^add\b/i.test(m[2]) && !/activate/i.test(m[2])) { const sac = /sacrifice/i.test(m[1]), e = fresh(sac ? null : self); if (sac) e.selfPay = self; if (!effect(m[2], e, fams)) return null; e.selfTap = /\{T\}/.test(m[1]) && !sac; e.selfSac = sac; return done(sac ? 'sacrifice this' : 'activated', e); }
  return null;
}

// ---- runs in the page: plays each card and reports every difference between the game and the expected changes
const page = `window.__BOARD = ${JSON.stringify({ battlefield: BOARD.battlefield.map(x => [x.n, !!x.tap]), hand: BOARD.hand, graveyard: BOARD.graveyard.map(x => x.n), library: BOARD.library })};
window.__sweep = async jobs => { const d = __d, s = d.state, X = __live, W = ms => new Promise(r => setTimeout(r, ms)), B = window.__BOARD, out = [];
  if (s.phase === 'pregame') d.finishPregame(); window.__noGameEnd = true; d.settings.teaching.stackGuidance = false; if (d.settings.anim) d.settings.anim.on = false; if (d.settings.sound) d.settings.sound.on = false;
  const findC = X('findCard'), destroy = X('destroyPerm'), enterB = X('enterBattlefield'), activate = X('activateAbility'), hasKw = X('hasKw');
  const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(), mk = n => Object.assign(d.newCard(n), { id: s.nextId++ });
  for (const j of jobs) { const bad = [], seenWin = [];
    try {
      document.querySelectorAll('.backdrop, .rngstage, .lethal').forEach(x => x.remove()); document.getElementById('modalRoot').innerHTML = '';
      for (const z of ['stack', 'battlefield', 'graveyard', 'exile', 'hand', 'library', 'command', 'pendingTriggers', 'fx', 'delayed', 'costMods', 'log', 'dmgHistory']) if (Array.isArray(s[z])) s[z].length = 0;
      s.resolving = null; s.resolvingAb = null; s.discarding = 0; s.life = 20; s.oppLife = 20; s.turn = 5; s.step = d.STEPS.findIndex(x => x.id === 'main1'); s.phase = 'play'; s.gs = {}; s.spellsCast = { turn: 5, n: 0 }; s.over = false; s.combat = { attackers: [], blockers: {}, declared: false, dealt: false };
      s.manaPool = { W: 20, U: 20, B: 20, R: 20, G: 20, C: 20 };
      const byName = {}, G = {};
      for (const [n, tap] of B.battlefield) { const c = mk(n); enterB(c, { from: 'hand', quiet: true }); c.tapped = tap; c.enteredTurn = 1; byName[n] = c.id; }
      s.pendingTriggers.length = 0; s.stack.length = 0; document.getElementById('modalRoot').innerHTML = '';
      for (const n of B.graveyard) { const c = mk(n); s.graveyard.push(c); G[n] = c.id; } for (const n of B.hand) s.hand.push(mk(n)); for (const n of B.library) s.library.push(mk(n));
      const me = mk(j.name); d.render();
      const want = j.e.want.slice(), offers = j.e.offers.slice(), sacs = (j.e.sac || []).slice();
      const pt0 = {}; for (const n in byName) { const f = findC(byName[n]); if (f && X('permTypeInfo')(f.card).types.has('creature')) { const r = d.ptCalc(f.card); pt0[n] = [r.p, r.t]; } }
      const before = { hand: s.hand.length, lib: s.library.length, gy: s.graveyard.length, ex: s.exile.length, mana: Object.assign({}, s.manaPool) }, startIds = new Set([...s.battlefield, ...s.graveyard, ...s.hand, ...s.library].map(c => c.id));
      let stuck = null, idle = 0, hpTries = 0;
      const drive = async () => { for (let k = 0; k < 90; k++) { await W(k < 3 ? 12 : 22); const bd = top();
        if (bd) { idle = 0; const title = (bd.querySelector('h2, h3, header') || bd).textContent.trim().slice(0, 70), btns = [...bd.querySelectorAll('button')].filter(x => !x.disabled), txt = b => b.textContent.trim(); bd.__n = (bd.__n || 0) + 1; if (bd.__n === 1) seenWin.push(title);
          if (bd.__n > 14) { stuck = title; bd.remove(); continue; }
          const rows = [...bd.querySelectorAll('.tg-row')];
          if (rows.length && !bd.__t) { bd.__t = 1; const heads = [...bd.querySelectorAll('.tg-head')]; const groups = []; let g = null; const read = () => { groups.length = 0; for (const el of bd.querySelectorAll('.tg-head, .tg-row')) { if (el.matches('.tg-head')) groups.push(g = []); else g.push(el); } }; read(); const ng = groups.length;
            for (let gi = 0; gi < ng; gi++) { read(); const gr = groups[gi]; const names = gr.map(r => (r.querySelector('.nm') || r).childNodes[0].textContent.trim()); let w = null;
              const players = names.filter(n => n === 'You' || n === 'Opponent'), perms = names.filter(n => n !== 'You' && n !== 'Opponent' && !/not tracked here/.test(n));
              const of = offers.shift();
              if (of) { w = want.shift(); const exp = of.names.concat(of.self ? [j.name] : []).sort().join(', '), got = perms.slice().sort().join(', '); if (exp !== got) bad.push('offers targets [' + got + '] but the text allows [' + exp + ']'); if (!of.any && of.zone === 'battlefield' && players.length) bad.push('offers a player as a target'); }
              else if (j.e.player) w = j.e.player;
              if (w === '*opp') w = names.find(n => /not tracked here/.test(n));
              const ix = names.indexOf(w); if (ix < 0) { if (w) bad.push('cannot choose ' + w + ' (offered: ' + names.join(', ').slice(0, 90) + ')'); else if (names.length) bad.push('asks for a target the text does not have'); const r = gr[0]; if (r) (r.querySelector('button') || r).click(); }
              else (gr[ix].querySelector('button') || gr[ix]).click(); }
            await W(10); const cf = [...bd.querySelectorAll('button')].find(x => /^Confirm/.test(txt(x)) && !x.disabled); if (cf) cf.click(); continue; }
          { const pay = btns.find(x => /^Pay and (?:cast|activate)/.test(txt(x))); if (pay) { pay.click(); continue; } }
          { const dec = btns.find(x => /^(Decline|Don't$)/.test(txt(x))), yes = dec && btns.find(x => x !== dec && !/^(Cancel|Close|✕|×|No$|Neither)/.test(txt(x)) && txt(x).length > 3); if (yes) { yes.click(); continue; } }
          if (/: (Delve|Convoke|Improvise)/.test(title)) { const n0 = btns.find(x => x.classList.contains('primary')) || btns[btns.length - 1]; n0.click(); continue; }
          if (/sacrifice/i.test(title) && !bd.__s) { bd.__s = 1; const f = [...bd.querySelectorAll('.frow, .row, label, .pk')].find(x => !x.classList.contains('off') && !j.e.want.some(w => x.textContent.includes(w)) && B.battlefield.some(y => x.textContent.includes(y[0]))); if (f) { (f.querySelector('button:not([disabled]), input') || f).click(); await W(10); const cf = [...document.querySelectorAll('#modalRoot .backdrop:last-child button')].find(x => /^(Confirm|Sacrifice|OK|Done)/.test(txt(x)) && !/nothing/.test(txt(x)) && !x.disabled && !x.closest('.frow, .row')); if (cf) cf.click(); continue; } }
          { const st = /([0-9]+) of (?:up to )?([0-9]+) chosen/.exec(bd.textContent); if (st && +st[1] < +st[2]) { const f = [...bd.querySelectorAll('.frow.on:not(.picked)')][0]; if (f) { f.click(); continue; } } }
          const go = btns.find(x => /^(Ask every time|Pay and cast|Pay and activate|Continue|Confirm targets|Confirm|Put on the stack|Done|Finish|OK|Discard|Sacrifice|Sacrifice it|Keep on top|Choose|Put into hand|Put onto the battlefield|Yes)\\b/.test(txt(x)) && !/nothing/.test(txt(x)) && !x.closest('.frow, .row')) || btns.find(x => x.classList.contains('primary') && txt(x) !== 'Cancel' && !x.closest('.frow, .row'));
          if (go && bd.__n > 1 || go && !bd.querySelector('.frow, .row, .pk, .cardpick')) { go.click(); continue; }
          const pickB = [...bd.querySelectorAll('.frow, .row, .pk, .cardpick, label')].filter(x => !x.__c && !/not tracked/.test(x.textContent)); const p0 = pickB[0];
          if (p0) { p0.__c = 1; const q = p0.querySelector('button:not([disabled]), input') || p0; q.click(); continue; }
          if (go) { go.click(); continue; } if (btns.length) { btns[btns.length - 1].click(); continue; } bd.remove(); stuck = title; continue; }
        if (s.discarding > 0) { idle = 0; const sel = X('bottomSel'), hp = X('handPick'); sel.clear(); for (const c of s.hand) { if (sel.size >= s.discarding) break; if (c.id !== me.id && !(hp && hp.ok && !hp.ok(c))) sel.add(c.id); } X('confirmDiscard')(); await W(10); if (s.discarding > 0 && ++hpTries > 6) { stuck = 'choose cards from your hand'; s.discarding = 0; } continue; }
        if (s.pendingTriggers.length) { idle = 0; d.flushTriggers(); continue; } if (s.stack.length) { idle = 0; d.resolveTopOfStack(); continue; }
        const away = !['battlefield', 'hand', 'stack', 'graveyard', 'exile', 'library'].some(z => s[z].some(c => c.id === me.id));   // still resolving (a step waits for the one before it)
        if (++idle > (away ? 40 : j.fams.some(x => /if you do/.test(x)) ? 16 : 2)) break; } };   // "if you do" is done a moment after the choice
      if (j.ctx === 'spell' || j.ctx === 'mode') { s.hand.push(me); before.hand++; d.render(); d.castSpell(me.id, true, j.modes); }
      else if (j.ctx === 'enters') { enterB(me, { from: 'stack' }); }
      else if (/^(?:upkeep|end step|combat|another creature enters)$/.test(j.ctx)) { enterB(me, { from: 'hand', quiet: true }); me.enteredTurn = 1; s.pendingTriggers.length = 0; await W(5);
        if (j.ctx === 'another creature enters') { const nc = mk('Runeclaw Bear'); byName['Runeclaw Bear'] = nc.id; pt0['Runeclaw Bear'] = [2, 2]; startIds.add(nc.id); enterB(nc, { from: 'stack' }); }
        else { const want = { upkeep: 'upkeep', 'end step': 'end', combat: 'begin_combat' }[j.ctx]; s.step = d.STEPS.findIndex(x => x.id === want); X('fireTrigger')('step', { id: d.STEPS[s.step].id }); } }
      else if (j.ctx === 'dies') { enterB(me, { from: 'hand', quiet: true }); me.enteredTurn = 1; await W(5); destroy(me, 'the sweep'); }
      else if (j.ctx === 'activated' || j.ctx === 'sacrifice this') { enterB(me, { from: 'hand', quiet: true }); me.enteredTurn = 1; me.tapped = false; d.render(); activate(me.id, false, 0); }
      await drive(); const zoneOf = id => { for (const z of ['battlefield', 'hand', 'stack', 'graveyard', 'exile', 'library']) if (s[z].some(c => c.id === id)) return z; return 'nowhere'; };
      // ---- compare
      const e = j.e, meZ = zoneOf(me.id), played = j.ctx === 'spell' || j.ctx === 'mode' || j.ctx === 'dies' || j.ctx === 'sacrifice this' ? ['graveyard'] : ['battlefield']; if (stuck) bad.push('a window was left open: ' + stuck);
      if (!played.includes(meZ)) bad.push('the card itself ended in ' + meZ);
      let dh = e.hand, dl = e.lib, dg = e.gy + (meZ === 'graveyard' ? 1 : 0), dx = 0; const tokensOf = s.battlefield.filter(c => !startIds.has(c.id) && c.id !== me.id);
      // sacrifices: any one permanent of the right type may go
      const left = new Set(); for (const kind of sacs) { const x = e.b.find(y => !y.gone && !left.has(y.n) && (kind === 'permanent' || y.t.split(' ').includes(kind)) && zoneOf(byName[y.n]) === 'graveyard') || e.b.find(y => y.gone === 'graveyard' && !left.has(y.n) && (kind === 'permanent' || y.t.split(' ').includes(kind)) && zoneOf(byName[y.n]) === 'graveyard'); if (x) { left.add(x.n); x.gone = 'graveyard'; } else bad.push('no ' + kind + ' was sacrificed'); }
      for (const x of e.b) { const id = byName[x.n], z = zoneOf(id), w = x.gone || 'battlefield'; if (z !== w) { bad.push(x.n + ' is in ' + z + ', should be in ' + w); } if (w === 'hand') dh++; else if (w === 'graveyard') dg++; else if (w === 'exile') dx++; else if (w === 'library') dl++;
        if (z === 'battlefield' && w === 'battlefield') { const c = findC(id).card; if (!!c.tapped !== !!x.tap) bad.push(x.n + (c.tapped ? ' is tapped' : ' is untapped'));
          if (pt0[x.n]) { const r = d.ptCalc(c), ep = pt0[x.n][0] + (x.dp || 0), et = pt0[x.n][1] + (x.dt || 0); if (r.p !== ep || r.t !== et) bad.push(x.n + ' is ' + r.p + '/' + r.t + ', should be ' + ep + '/' + et); if ((c.dmg || 0) !== (x.dmg || 0)) bad.push(x.n + ' has ' + (c.dmg || 0) + ' damage, should have ' + (x.dmg || 0)); const ct = c.counters && typeof c.counters === 'object' ? (c.counters.plus || 0) - (c.counters.minus || 0) : +c.counters || 0; if (ct !== (x.ctr || 0)) bad.push(x.n + ' has ' + ct + ' +1/+1 counters, should have ' + (x.ctr || 0)); }
          for (const k of x.gk || []) if (!hasKw(c, k)) bad.push(x.n + ' did not gain ' + k); if (x.loy !== undefined && c.loyalty !== x.loy) bad.push(x.n + ' has loyalty ' + c.loyalty + ', should have ' + x.loy);
          { const cw = x.col === undefined ? x.c : x.col, cg = X('effColors')(c).join(''); if ([...cw].sort().join('') !== [...cg].sort().join('')) bad.push(x.n + ' is ' + (cg || 'colorless') + ', should be ' + (cw || 'colorless')); } } }
      for (const x of e.g) { if (!x.gone) continue; const z = zoneOf(G[x.n]); if (z !== x.gone) bad.push(x.n + ' is in ' + z + ', should be in ' + x.gone); dg--; if (x.gone === 'hand') dh++; if (x.gone === 'library') dl++; if (x.gone === 'battlefield' && z === 'battlefield' && x.tap && !findC(G[x.n]).card.tapped) bad.push(x.n + ' should be tapped'); }
      if (e.surveil) { const moved = s.graveyard.length - before.gy - dg; if (moved > 0 && moved <= e.surveil) { dg += moved; dl -= moved; } }
      const spent = j.ctx === 'spell' || j.ctx === 'mode' ? 1 : 0; dh -= spent;
      const num = (what, got, exp) => { if (got !== exp) bad.push(what + ' changed by ' + got + ', should be ' + exp); };
      num('hand', s.hand.length - before.hand, dh); num('library', s.library.length - before.lib, dl); num('graveyard', s.graveyard.length - before.gy, dg); num('exile', s.exile.length - before.ex, dx); num('your life', s.life - 20, e.life); num('opponent life', s.oppLife - 20, e.opp);
      let nt = tokensOf.filter(c => c.token); for (const t of e.tokens) { const fit = nt.filter(c => (t.name ? new RegExp(t.name, 'i').test(c.name) : (r => r.p === t.p && r.t === t.d)(d.ptCalc(c))) && (t.k || []).every(k => hasKw(c, k)) && !!c.tapped === !!t.tap && (t.loy === undefined || c.loyalty === t.loy)); if (fit.length < t.n) bad.push('made ' + fit.length + ' of ' + t.n + ' ' + (t.name || t.p + '/' + t.d + (t.k && t.k.length ? ' ' + t.k.join('/') : '')) + ' tokens (on the battlefield: ' + (nt.map(c => c.name + (c.tapped ? ' tapped' : '')).join(', ') || 'none') + ')'); const use = new Set(fit.slice(0, t.n)); nt = nt.filter(c => !use.has(c)); } if (nt.length) bad.push('extra tokens: ' + nt.map(c => c.name).join(', '));
      const lands = tokensOf.filter(c => !c.token); if (e.lands) { const l = s.battlefield.filter(c => startIds.has(c.id) && !Object.values(byName).includes(c.id)); if (l.length !== e.lands.n || l.some(c => !!c.tapped !== e.lands.tap)) bad.push('put ' + l.length + ' lands onto the battlefield' + (l.some(c => c.tapped) ? ' tapped' : '') + ', should be ' + e.lands.n + (e.lands.tap ? ' tapped' : '')); }
      if (j.ctx === 'activated' && meZ === 'battlefield' && e.selfTap && !me.tapped) bad.push('its {T} cost did not tap it');
      for (const k in e.mana) if (!((s.manaPool[k] || 0) > 0)) bad.push('no ' + k + ' mana was added');
      if (offers.length && !(j.ctx !== 'spell' && j.ctx !== 'mode' && offers.every(o => o.names.length === 1 && !o.opp)) && !bad.length) bad.push('never asked for a target (' + offers.length + ' expected)');
      out.push({ name: j.name, bad, log: bad.length ? s.log.slice(-8).map(l => String(l).slice(0, 150)).concat(seenWin.length ? ['WINDOWS: ' + seenWin.join(' > ')] : []) : undefined });
    } catch (err) { out.push({ name: j.name, bad: ['threw: ' + String(err && err.message).slice(0, 120)] }); } }
  return out; };`;
module.exports = { read, page, BOARD };
if (require.main === module) {   // node behaviour-reader.js: how many cards each wording covers
  const A = JSON.parse(require('fs').readFileSync(require('path').join(__dirname, 'behaviour-cards.json'), 'utf8')), by = new Map(); let n = 0;
  const fam = new Map(); for (const c of A) { if (c.layout !== 'normal' || c.card_faces) continue; for (const j of [].concat(read(c) || [])) { n++; by.set(j.ctx, (by.get(j.ctx) || 0) + 1); for (const f of j.fams) fam.set(f, (fam.get(f) || 0) + 1); } }
  console.log(n, 'cards and modes judged', JSON.stringify([...by])); console.log([...fam].sort((a, b) => b[1] - a[1]).map(([k, v]) => v + ' ' + k).join(', '));
}
