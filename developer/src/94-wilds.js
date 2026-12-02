// ---- v0.99.128 The Wilds: a small turn-based card game past the east gate of Alexandria Town (src/93-town.js). It is a light side game with rules
// of its own, NOT the rules engine:
//  - A trail of seven stops; at each one real Magic creatures (drawn here as original pixel sprites) block the way. Beat every creature at a stop to
//    open the next one. A first win pays coins (the two bosses also give a pack); a win at a stop you already cleared pays 10 coins.
//  - A duel: you start at 20 life with 5 cards and 1 mana. Each later turn your mana grows by 1 (up to 10) and refills, and you draw a card; drawing
//    from an empty library loses. A card costs its mana value in any colours; lands are not used.
//  - Your turn: cast creatures, sorceries and instants, and send each ready creature to fight one enemy: both deal damage at once (first strike first;
//    a flyer fighting an enemy without flying or reach takes none back). Then every enemy without defender attacks you: block with untapped creatures
//    (flying, reach and menace work as in Magic), cast instants and flash creatures, and the rest hits you (trample carries over).
//  - Damage on enemies stays until they fall (their HP); damage on your creatures and "until end of turn" effects end at the end of each turn.
//  - Only cards whose whole rules text the Wilds reads go in a Wilds deck (wildsRead): the keywords below, damage, destroy/exile, +N/+N, life, draw,
//    +1/+1 counters, tokens, "When this creature enters, ..." and "{T}: Add ...". Anything else is left out, with the reason shown.
const WILDS_KEY = 'mtgpt.wilds', WILDS_MIN_DECK = 15;
const WILDS_KW = ['flying', 'reach', 'first strike', 'double strike', 'deathtouch', 'lifelink', 'trample', 'vigilance', 'haste', 'defender', 'menace', 'flash'];
// The creatures met on the trail with their real power, toughness, keywords, type line and colours (the rules suite checks them against the card
// data), so the Wilds works before any card data is loaded.
const WILDS_FOES = {
  'Grizzly Bears': { p: 2, t: 2, kw: [], ty: 'Creature — Bear', col: ['G'] },
  'Boros Recruit': { p: 1, t: 1, kw: ['first strike'], ty: 'Creature — Goblin Soldier', col: ['R', 'W'] },
  'Goblin Trailblazer': { p: 2, t: 1, kw: ['menace'], ty: 'Creature — Goblin Pirate', col: ['R'] },
  'Spike Jester': { p: 3, t: 1, kw: ['haste'], ty: 'Creature — Goblin Warrior', col: ['B', 'R'] },
  'Typhoid Rats': { p: 1, t: 1, kw: ['deathtouch'], ty: 'Creature — Rat', col: ['B'] },
  'Gutter Skulk': { p: 2, t: 2, kw: [], ty: 'Creature — Zombie Rat', col: ['B'] },
  'Hill Giant': { p: 3, t: 3, kw: [], ty: 'Creature — Giant', col: ['R'] },
  'Tundra Wolves': { p: 1, t: 1, kw: ['first strike'], ty: 'Creature — Wolf', col: ['W'] },
  'Wind Drake': { p: 2, t: 2, kw: ['flying'], ty: 'Creature — Drake', col: ['U'] },
  'Moon Heron': { p: 3, t: 2, kw: ['flying'], ty: 'Creature — Spirit Bird', col: ['U'] },
  'Craw Wurm': { p: 6, t: 4, kw: [], ty: 'Creature — Wurm', col: ['G'] },
  'Scion of Ugin': { p: 4, t: 4, kw: ['flying'], ty: 'Creature — Dragon Spirit', col: [] },
};
// The stops, in order. lives: the boss (the first creature) rises again with no damage each time it falls, until it has fallen that many times.
// at: where the stop sits on the 20 x 12 trail map.
const WILDS_TRAIL = [
  { id: 'edge', name: 'Forest edge', foes: ['Grizzly Bears', 'Grizzly Bears'], at: [2, 9] },
  { id: 'camp', name: 'Goblin camp', foes: ['Boros Recruit', 'Goblin Trailblazer', 'Spike Jester', 'Spike Jester'], at: [5, 6] },
  { id: 'bog', name: 'The bog', foes: ['Typhoid Rats', 'Typhoid Rats', 'Gutter Skulk', 'Gutter Skulk', 'Gutter Skulk'], at: [8, 9] },
  { id: 'hills', name: 'The hills', foes: ['Hill Giant', 'Hill Giant', 'Tundra Wolves', 'Tundra Wolves'], at: [11, 5] },
  { id: 'cliffs', name: 'The cliffs', foes: ['Wind Drake', 'Wind Drake', 'Moon Heron', 'Moon Heron'], at: [14, 8] },
  { id: 'den', name: "The wurm's den", foes: ['Craw Wurm', 'Grizzly Bears', 'Grizzly Bears'], lives: 3, boss: true, at: [16, 4] },
  { id: 'peak', name: 'Dragon peak', foes: ['Scion of Ugin', 'Wind Drake', 'Moon Heron'], lives: 3, boss: true, at: [18, 2] },
];
// The starter deck (real cards). Their Oracle data is kept here too (checked against the card data by the rules suite), so it plays with no card data.
const WILDS_STARTER = [['Savannah Lions', 2], ['Raging Goblin', 2], ['Grizzly Bears', 2], ['Typhoid Rats', 2], ['Wind Drake', 2], ['Giant Spider', 2], ['Serra Angel', 1],
  ['Llanowar Elves', 1], ['Lightning Bolt', 2], ['Shock', 2], ['Giant Growth', 2], ['Divination', 1], ['Murder', 1]];
const WILDS_CARDS = {
  'Savannah Lions': { t: 'Creature — Cat', mc: '{W}', cmc: 1, pt: '2/1', tx: '', col: ['W'] },
  'Raging Goblin': { t: 'Creature — Goblin Berserker', mc: '{R}', cmc: 1, pt: '1/1', tx: 'Haste (This creature can attack and {T} as soon as it comes under your control.)', col: ['R'] },
  'Grizzly Bears': { t: 'Creature — Bear', mc: '{1}{G}', cmc: 2, pt: '2/2', tx: '', col: ['G'] },
  'Typhoid Rats': { t: 'Creature — Rat', mc: '{B}', cmc: 1, pt: '1/1', tx: 'Deathtouch (Any amount of damage this deals to a creature is enough to destroy it.)', col: ['B'] },
  'Wind Drake': { t: 'Creature — Drake', mc: '{2}{U}', cmc: 3, pt: '2/2', tx: 'Flying', col: ['U'] },
  'Giant Spider': { t: 'Creature — Spider', mc: '{3}{G}', cmc: 4, pt: '2/4', tx: 'Reach (This creature can block creatures with flying.)', col: ['G'] },
  'Serra Angel': { t: 'Creature — Angel', mc: '{3}{W}{W}', cmc: 5, pt: '4/4', tx: 'Flying\nVigilance (Attacking doesn\'t cause this creature to tap.)', col: ['W'] },
  'Llanowar Elves': { t: 'Creature — Elf Druid', mc: '{G}', cmc: 1, pt: '1/1', tx: '{T}: Add {G}.', col: ['G'] },
  'Lightning Bolt': { t: 'Instant', mc: '{R}', cmc: 1, tx: 'Lightning Bolt deals 3 damage to any target.', col: ['R'] },
  'Shock': { t: 'Instant', mc: '{R}', cmc: 1, tx: 'Shock deals 2 damage to any target.', col: ['R'] },
  'Giant Growth': { t: 'Instant', mc: '{G}', cmc: 1, tx: 'Target creature gets +3/+3 until end of turn.', col: ['G'] },
  'Divination': { t: 'Sorcery', mc: '{2}{U}', cmc: 3, tx: 'Draw two cards.', col: ['U'] },
  'Murder': { t: 'Instant', mc: '{1}{B}{B}', cmc: 3, tx: 'Destroy target creature.', col: ['B'] },
};
function wildsState() { const v = lsGet(WILDS_KEY, null) || {}; return { cleared: Array.isArray(v.cleared) ? v.cleared.filter(id => WILDS_TRAIL.some(s => s.id === id)) : [], wins: +v.wins || 0, losses: +v.losses || 0, deck: typeof v.deck === 'string' ? v.deck : '' }; }
function wildsSave(s) { lsSet(WILDS_KEY, s); }
// ---- the card reader: a card is used only when every line of its rules text (reminder text aside) is understood
function wildsInfo(name) { let c = null; try { c = cardInfo(name); } catch (e) { c = null; } if (c && c.t) return c; const b = WILDS_CARDS[name]; return b ? Object.assign({ name }, b) : null; }
const WILDS_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const wildsN = s => /^\d+$/.test(s) ? +s : (WILDS_NUM[String(s).toLowerCase()] || 0);
const WILDS_TG = { 'any target': 'any', 'target creature': 'creature', 'target creature or planeswalker': 'creature', 'target creature you control': 'mine', "target creature you don't control": 'foe' };
const WILDS_COLW = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
// one sentence of an effect (without its full stop), or null when the Wilds doesn't read it
function wildsSentence(s) {
  let m;
  if ((m = /^~ deals (\d+) damage to (any target|target creature(?: or planeswalker| you control| you don't control)?|each creature)$/.exec(s))) return { k: 'dmg', n: +m[1], tg: m[2] === 'each creature' ? 'each' : WILDS_TG[m[2]] };
  if ((m = /^(Destroy|Exile) (target creature(?: you control| you don't control)?)$/.exec(s))) return { k: 'kill', exile: m[1] === 'Exile', tg: WILDS_TG[m[2]] };
  if ((m = /^(Target creature(?: you control| you don't control)?) gets ([+-]\d+)\/([+-]\d+) until end of turn$/.exec(s))) return { k: 'pump', p: +m[2], t: +m[3], tg: WILDS_TG[m[1].toLowerCase()] };
  if ((m = /^You gain (\w+) life$/.exec(s)) && wildsN(m[1])) return { k: 'gain', n: wildsN(m[1]) };
  if ((m = /^Draw (?:a card|(\w+) cards)$/.exec(s)) && (!m[1] || wildsN(m[1]))) return { k: 'draw', n: m[1] ? wildsN(m[1]) : 1 };
  if ((m = /^Put (\w+) \+1\/\+1 counters? on (target creature(?: you control| you don't control)?)$/.exec(s)) && wildsN(m[1])) return { k: 'ctr', n: wildsN(m[1]), tg: WILDS_TG[m[2]] };
  if ((m = /^Create (\w+) (\d+)\/(\d+) ((?:white|blue|black|red|green|colorless)(?:(?:,| and) (?:white|blue|black|red|green))*) ((?:[A-Z][a-z]+ )+)(?:artifact )?creature tokens?(?: with (.+))?$/.exec(s)) && wildsN(m[1])) {
    const kw = m[6] ? m[6].split(/,\s*(?:and\s+)?|\s+and\s+/).map(x => x.trim().toLowerCase()) : [];
    if (!kw.every(k => WILDS_KW.includes(k) && k !== 'flash')) return null;
    return { k: 'token', n: wildsN(m[1]), p: +m[2], t: +m[3], col: (m[4].match(/white|blue|black|red|green/g) || []).map(w => WILDS_COLW[w]), sub: m[5].trim(), kw };
  }
  return null;
}
// a run of sentences ("Draw two cards." / "~ deals 2 damage to any target. You gain 2 life.")
function wildsSentences(line) {
  const parts = line.match(/[^.]+\./g); if (!parts || parts.join('') !== line) return null;
  const out = []; for (const p of parts) { const f = wildsSentence(p.trim().slice(0, -1)); if (!f) return null; out.push(f); } return out;
}
function wildsRead(name) {
  const c = wildsInfo(name), no = why => ({ ok: false, name: (c && c.name) || name, why });
  if (!c) return no('no card data for it');
  const t = String(c.t || ''), nm = c.name || name;
  if (String(nm).includes(' // ') || t.includes(' // ')) return no('cards with two faces or halves are not used');
  if (/\bLand\b/.test(t)) return Object.assign(no('lands are not used: your mana grows by itself'), { land: true });
  const kind = /\bCreature\b/.test(t) ? 'creature' : /\bInstant\b/.test(t) ? 'instant' : /\bSorcery\b/.test(t) ? 'sorcery' : '';
  if (!kind) return no('only creatures, instants and sorceries are used');
  if (/\{X\}/.test(c.mc || '')) return no('X costs are not used');
  const r = { ok: true, name: nm, kind, cost: Math.max(0, Math.round(+c.cmc || 0)), kw: [], fx: [], etb: [], mana: 0, ty: t, col: Array.isArray(c.col) ? c.col.slice() : [] };
  if (kind === 'creature') { const m = /^(\d+)\/(\d+)$/.exec(c.pt || ''); if (!m) return no('its power or toughness is not a plain number'); r.p = +m[1]; r.t = +m[2]; }
  let text = String(c.tx || '').replace(/\s*\([^)]*\)/g, '');
  try { text = text.replace(selfNameRe(nm), '~'); } catch (e) { /* the name stays */ }
  text = text.replace(/\bthis spell\b/gi, '~');
  const cut = s => s.length > 70 ? s.slice(0, 67) + '...' : s, nope = line => no(`it says "${cut(line.replace(/~/g, nm))}", which the Wilds doesn't read`);
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    if (!/[.:;"]/.test(line)) {   // a keyword list: "Flying, vigilance"
      const kws = line.split(/,\s*/).map(x => x.trim().toLowerCase());
      if (!kws.every(k => WILDS_KW.includes(k))) return nope(line);
      if (kws.includes('flash') && kind !== 'creature') return nope(line);
      for (const k of kws) if (!r.kw.includes(k)) r.kw.push(k); continue;
    }
    if (kind === 'creature') {
      let m = /^\{T\}: Add ((?:\{[WUBRGC]\})+)\.$/.exec(line); if (m) { r.mana += m[1].length / 3; continue; }
      if (/^\{T\}: Add \{[WUBRGC]\}(?:, \{[WUBRGC]\})*,? or \{[WUBRGC]\}\.$/.test(line) || /^\{T\}: Add one mana of any color\.$/.test(line)) { r.mana += 1; continue; }
      m = /^When ~ enters(?: the battlefield)?, (.+)$/.exec(line);
      if (m) { let rest = m[1].replace(/^it deals /, '~ deals '); if (rest.charAt(0) !== '~') rest = rest.charAt(0).toUpperCase() + rest.slice(1); const fx = wildsSentences(rest); if (!fx) return nope(line); r.etb.push(...fx); continue; }
      return nope(line);
    }
    const fx = wildsSentences(line); if (!fx) return nope(line); r.fx.push(...fx);
  }
  if (kind !== 'creature' && !r.fx.length) return no('it does nothing the Wilds reads');
  return r;
}
const WILDS_TGT = { any: 'any target', creature: 'a creature', mine: 'your creature', foe: 'an enemy', each: 'each creature' };
const wildsSgn = n => (n < 0 ? '' : '+') + n;
function wildsFxText(f) {
  const tg = WILDS_TGT[f.tg] || '';
  if (f.k === 'dmg') return `${f.n} damage to ${tg}`;
  if (f.k === 'kill') return `${f.exile ? 'exile' : 'destroy'} ${tg}`;
  if (f.k === 'pump') return `${tg} gets ${wildsSgn(f.p)}/${wildsSgn(f.t)} this turn`;
  if (f.k === 'gain') return `gain ${f.n} life`;
  if (f.k === 'draw') return `draw ${f.n}`;
  if (f.k === 'ctr') return `${f.n} +1/+1 counter${f.n > 1 ? 's' : ''} on ${tg}`;
  if (f.k === 'token') return `${f.n > 1 ? f.n : 'a'} ${f.p}/${f.t} ${f.sub} token${f.n > 1 ? 's' : ''}${f.kw.length ? ' with ' + f.kw.join(', ') : ''}`;
  return '';
}
function wildsCardText(r) {
  if (!r.ok) return r.why;
  if (r.kind === 'creature') return [`${r.p}/${r.t}`, r.kw.join(', '), r.mana ? `{T}: +${r.mana} mana` : '', r.etb.length ? 'enters: ' + r.etb.map(wildsFxText).join(', ') : ''].filter(Boolean).join(' · ');
  return (r.kind === 'instant' ? 'Instant: ' : 'Sorcery: ') + r.fx.map(wildsFxText).join(', ');
}
// ---- decks: the starter deck, or one of your saved decks (its cards the Wilds reads; lands are skipped)
function wildsStarter() { const out = []; for (const [n, k] of WILDS_STARTER) for (let i = 0; i < k; i++) out.push(n); return out; }
function wildsDeckFrom(main) {
  const cards = [], left = []; let lands = 0;
  for (const e of main || []) { const q = Math.max(1, +e.qty || 1), r = wildsRead(e.name); if (r.ok) { for (let i = 0; i < q; i++) cards.push(r.name); } else if (r.land) lands += q; else left.push({ name: r.name, qty: q, why: r.why }); }
  return { cards, left, lands };
}
function wildsDecks() {
  const out = [{ id: '', name: 'Starter deck', cards: wildsStarter(), left: [], lands: 0 }];
  let decks = {}; try { decks = loadDecks() || {}; } catch (e) { decks = {}; }
  for (const [name, d] of Object.entries(decks)) { let main = []; try { main = parseDeck((d && d.text) || '').main || []; } catch (e) { main = []; } out.push(Object.assign({ id: name, name }, wildsDeckFrom(main))); }
  return out;
}
function wildsDeckChoice() { const st = wildsState(), all = wildsDecks(); return all.find(d => d.id === st.deck && d.cards.length >= WILDS_MIN_DECK) || all[0]; }
// ---- the duel
let wildsDuel = null, wildsUidN = 0;
const wHas = (c, k) => c.kw.includes(k);
const wP = c => Math.max(0, c.p + c.pp + c.ctr), wT = c => c.t + c.pt + c.ctr;
const wHPMax = c => wT(c), wHP = c => wT(c) - c.dmg;
const wDead = c => c.dead || wHP(c) <= 0;
const wildsWho = c => (c.foe ? c.name : 'your ' + c.name);
function wildsUnit(o) { return Object.assign({ id: ++wildsUidN, dmg: 0, pp: 0, pt: 0, ctr: 0, tapped: false, sick: false, dead: false, kw: [], col: [], lives: 1 }, o); }
function wildsFoeUnit(name, lives) { const f = WILDS_FOES[name]; return wildsUnit({ name, p: f.p, t: f.t, kw: f.kw.slice(), ty: f.ty, col: f.col.slice(), foe: true, lives: lives || 1, boss: (lives || 1) > 1 }); }
function wildsShuffle(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function wildsLog(D, s) { D.log.unshift(s); if (D.log.length > 40) D.log.length = 40; }
function wildsList(names) { const m = new Map(); for (const n of names) m.set(n, (m.get(n) || 0) + 1); const p = [...m].map(([n, k]) => (k > 1 ? `${k} ${n}` : n)); return p.length > 1 ? p.slice(0, -1).join(', ') + ' and ' + p[p.length - 1] : p[0] || ''; }
const wildsFind = (D, id) => D.foes.find(c => c.id === id) || D.mine.find(c => c.id === id) || null;
// opts.hand / opts.lib set the cards in hand and the library order (the rules suite uses them); otherwise the deck is shuffled and 5 are drawn
function wildsStart(stop, cards, opts) {
  opts = opts || {}; const S = WILDS_TRAIL[stop]; if (!S) return null;
  const D = wildsDuel = { stop, turn: 1, life: 20, max: 1, mana: 1, hand: [], lib: opts.lib ? opts.lib.slice() : wildsShuffle((cards || []).slice()), gy: [], foes: S.foes.map((n, k) => wildsFoeUnit(n, k === 0 ? S.lives : 1)), mine: [],
    phase: 'main', blocks: {}, attackers: [], log: [], sel: null, pend: null, hits: [], why: '', reward: null, deck: opts.deck || '' };
  if (opts.hand) D.hand = opts.hand.slice(); else for (let i = 0; i < 5 && D.lib.length; i++) D.hand.push(D.lib.shift());
  wildsLog(D, `${S.name}: ${wildsList(S.foes)} block${S.foes.length === 1 ? 's' : ''} the way. Your turn 1.`);
  return D;
}
function wildsDraw(D) { if (!D.lib.length) { wildsEnd(D, false, 'You had to draw a card with none left in your library.'); return false; } D.hand.push(D.lib.shift()); return true; }
function wildsDeal(D, src, dst, n) {
  if (!dst || n <= 0) return; dst.dmg += n; D.hits.push(dst.id);
  if (src && src.kw && wHas(src, 'deathtouch')) dst.dead = true;
  if (src && src.kw && !src.foe && wHas(src, 'lifelink')) D.life += n;
  wildsLog(D, `${src && src.kw ? wildsWho(src) : (src || 'It')} deals ${n} damage to ${wildsWho(dst)}${dst.dead ? ' (deathtouch)' : ''}.`.replace(/^./, x => x.toUpperCase()));
}
// creatures with lethal damage (or destroyed) leave; then a player at 0 life loses, and the duel is won once no enemy is left
function wildsSweep(D) {
  if (D.phase === 'won' || D.phase === 'lost') return;
  for (const c of D.foes) if (wDead(c) && c.lives > 1) { c.lives--; c.dmg = 0; c.dead = false; c.pp = 0; c.pt = 0; wildsLog(D, `${c.name} falls, and rises again! ${c.lives} li${c.lives === 1 ? 'fe' : 'ves'} left.`); }
  for (const c of D.foes) if (wDead(c)) wildsLog(D, `${c.name} falls.`);
  for (const c of D.mine) if (wDead(c)) { wildsLog(D, `Your ${c.name} dies.`); if (!c.token) D.gy.push(c.name); }
  D.foes = D.foes.filter(c => !wDead(c)); D.mine = D.mine.filter(c => !wDead(c));
  D.attackers = D.attackers.filter(id => D.foes.some(c => c.id === id));
  for (const k of Object.keys(D.blocks)) D.blocks[k] = D.blocks[k].filter(id => D.mine.some(c => c.id === id));
  if (D.sel && !D.mine.some(c => c.id === D.sel)) D.sel = null;
  if (D.life <= 0) wildsEnd(D, false, 'Your life fell to 0.');
  else if (!D.foes.length) wildsEnd(D, true);
}
function wildsDo(D, f, x, src) {
  if (f.k === 'dmg') { for (const c of f.tg === 'each' ? D.foes.concat(D.mine) : [x]) if (c && !wDead(c)) wildsDeal(D, src, c, f.n); }
  else if (f.k === 'kill') { if (x && !wDead(x)) { x.dead = true; wildsLog(D, `${typeof src === 'string' ? src : src.name} ${f.exile ? 'exiles' : 'destroys'} ${wildsWho(x)}.`); } }
  else if (f.k === 'pump') { if (x) { x.pp += f.p; x.pt += f.t; wildsLog(D, `${wildsWho(x).replace(/^./, y => y.toUpperCase())} gets ${wildsSgn(f.p)}/${wildsSgn(f.t)} until end of turn.`); } }
  else if (f.k === 'ctr') { if (x) { x.ctr += f.n; wildsLog(D, `${wildsWho(x).replace(/^./, y => y.toUpperCase())} gets ${f.n} +1/+1 counter${f.n > 1 ? 's' : ''}.`); } }
  else if (f.k === 'gain') { D.life += f.n; wildsLog(D, `You gain ${f.n} life.`); }
  else if (f.k === 'draw') { for (let k = 0; k < f.n; k++) if (!wildsDraw(D)) break; }
  else if (f.k === 'token') { for (let k = 0; k < f.n; k++) D.mine.push(wildsUnit({ name: f.sub + ' token', token: true, p: f.p, t: f.t, kw: f.kw.slice(), ty: 'Token Creature — ' + f.sub, col: f.col.slice(), sick: true })); wildsLog(D, `You create ${wildsFxText(f)}.`); }
}
// the targeted effects of a spell (chosen as it is cast) or of a creature's enters ability (chosen once it is on the battlefield)
function wildsNeeds(r) { return (r.kind === 'creature' ? r.etb : r.fx).filter(f => f.tg && f.tg !== 'each'); }
function wildsLegal(D, f) { const alive = L => L.filter(c => !wDead(c)); return f.tg === 'foe' ? alive(D.foes) : f.tg === 'mine' ? alive(D.mine) : alive(D.foes.concat(D.mine)); }
function wildsCanCast(D, i) {
  const r = wildsRead(D.hand[i]); if (!r.ok) return r.why;
  if (D.phase !== 'main' && D.phase !== 'block') return 'the duel is over';
  if (D.pend) return 'choose the targets first';
  if (D.phase === 'block' && r.kind !== 'instant' && !wHas(r, 'flash')) return 'only instants and flash creatures while the enemies attack';
  if (r.cost > D.mana) return `it costs ${r.cost} mana and you have ${D.mana}`;
  if (r.kind !== 'creature' && wildsNeeds(r).some(f => !wildsLegal(D, f).length)) return 'there is no creature to target';
  return '';
}
function wildsCast(i, targets) {
  const D = wildsDuel; if (!D || !D.hand[i]) return false; const why = wildsCanCast(D, i); if (why) { D.why = why; return false; }
  const name = D.hand[i], r = wildsRead(name), need = wildsNeeds(r), tg = (targets || []).map(id => wildsFind(D, id));
  const fits = () => tg.length >= need.length && need.every((f, k) => tg[k] && wildsLegal(D, f).includes(tg[k]));
  if (r.kind !== 'creature') {
    if (!fits()) { D.why = 'choose a target'; return false; }
    D.mana -= r.cost; D.hand.splice(i, 1); wildsLog(D, `You cast ${name}.`);
    let k = 0; for (const f of r.fx) wildsDo(D, f, f.tg && f.tg !== 'each' ? tg[k++] : null, name);
    D.gy.push(name); wildsSweep(D); return true;
  }
  D.mana -= r.cost; D.hand.splice(i, 1);
  const u = wildsUnit({ name, p: r.p, t: r.t, kw: r.kw.slice(), ty: r.ty, col: r.col.slice(), mana: r.mana, sick: true });
  D.mine.push(u); wildsLog(D, `You cast ${name}.`);
  if (r.etb.length) {
    if (!need.length) wildsEtb(D, u, r.etb, []);
    else if (fits()) wildsEtb(D, u, r.etb, tg);
    else if (need.every(f => wildsLegal(D, f).length)) D.pend = { etb: u.id, name, fx: need, all: r.etb, got: [] };
    else wildsLog(D, `${name}'s enters ability has no target, so it does nothing.`);
  }
  wildsSweep(D); return true;
}
function wildsEtb(D, u, fx, tg) { let k = 0; for (const f of fx) wildsDo(D, f, f.tg && f.tg !== 'each' ? tg[k++] : null, u); wildsSweep(D); }
function wildsFinishPend(D) {
  const P = D.pend; D.pend = null; if (!P) return;
  if (P.spell) { wildsCast(P.i, P.got); return; }
  const u = D.mine.find(c => c.id === P.etb) || { name: P.name, kw: [], foe: false }; wildsEtb(D, u, P.all, P.got.map(id => wildsFind(D, id)));
}
function wildsTapMana(id) {
  const D = wildsDuel, c = D && D.mine.find(x => x.id === id); if (!c || !c.mana || (D.phase !== 'main' && D.phase !== 'block') || D.pend) return false;
  if (c.tapped) { D.why = `${c.name} is already tapped`; return false; }
  if (c.sick && !wHas(c, 'haste')) { D.why = `${c.name} just arrived: it can tap for mana from your next turn`; return false; }
  c.tapped = true; D.mana += c.mana; for (const k of Object.keys(D.blocks)) D.blocks[k] = D.blocks[k].filter(x => x !== id);
  wildsLog(D, `Your ${c.name} taps for ${c.mana} mana.`); return true;
}
// first strike and double strike (CR 702.7, 702.4): a first-strike step comes first when any creature in the fight has either
const wildsSteps = L => (L.some(c => wHas(c, 'first strike') || wHas(c, 'double strike')) ? ['first', 'regular'] : ['regular']);
const wStrikes = (c, s) => (s === 'first' ? wHas(c, 'first strike') || wHas(c, 'double strike') : !wHas(c, 'first strike') || wHas(c, 'double strike'));
function wildsCanFight(D, c) {
  if (D.phase !== 'main') return 'you fight on your own turn';
  if (D.pend) return 'choose the targets first';
  if (c.tapped) return `${c.name} is tapped`;
  if (c.sick && !wHas(c, 'haste')) return `${c.name} just arrived: it can fight from your next turn (haste lets it fight at once)`;
  if (wHas(c, 'defender')) return `${c.name} has defender and can't attack`;
  return '';
}
function wildsFight(myId, foeId) {
  const D = wildsDuel, a = D && D.mine.find(c => c.id === myId), b = D && D.foes.find(c => c.id === foeId); if (!a || !b) return false;
  const why = wildsCanFight(D, a); if (why) { D.why = why; return false; }
  if (!wHas(a, 'vigilance')) a.tapped = true;
  const back = !(wHas(a, 'flying') && !wHas(b, 'flying') && !wHas(b, 'reach'));
  wildsLog(D, `Your ${a.name} attacks ${b.name}${back ? '' : ' from the air (it can’t strike back)'}.`);
  for (const s of wildsSteps([a, b])) {
    const ev = [];
    if (!wDead(a) && !wDead(b) && wStrikes(a, s)) ev.push([a, b, wP(a)]);
    if (back && !wDead(b) && !wDead(a) && wStrikes(b, s)) ev.push([b, a, wP(b)]);
    for (const [x, y, n] of ev) wildsDeal(D, x, y, n);
  }
  wildsSweep(D); return true;
}
// end of a turn: damage on your creatures and "until end of turn" effects end (damage on enemies stays: their HP)
function wildsCleanup(D) { for (const c of D.foes.concat(D.mine)) { c.pp = 0; c.pt = 0; } for (const c of D.mine) c.dmg = 0; wildsSweep(D); }
function wildsEndTurn() {
  const D = wildsDuel; if (!D || D.phase !== 'main' || D.pend) return false;
  D.sel = null; wildsCleanup(D); if (D.phase !== 'main') return true;
  D.attackers = D.foes.filter(c => !wHas(c, 'defender') && wP(c) > 0).map(c => c.id); D.blocks = {};
  if (!D.attackers.length) { wildsLog(D, 'Enemy turn: nothing attacks.'); wildsNextTurn(D); return true; }
  D.phase = 'block'; const names = D.attackers.map(id => D.foes.find(c => c.id === id).name);
  wildsLog(D, `Enemy turn: ${wildsList(names)} attack${names.length === 1 ? 's' : ''} you!`); return true;
}
function wildsCanBlock(D, c, a) {
  if (D.phase !== 'block') return 'you block while the enemies attack';
  if (!a || !D.attackers.includes(a.id)) return `${a ? a.name : 'That'} is not attacking`;
  if (c.tapped) return `${c.name} is tapped and can't block`;
  if (wHas(a, 'flying') && !wHas(c, 'flying') && !wHas(c, 'reach')) return `${a.name} has flying: only a creature with flying or reach can block it`;
  return '';
}
// a creature blocks one attacker; blocking the same one again takes the block back
function wildsBlock(myId, foeId) {
  const D = wildsDuel, c = D && D.mine.find(x => x.id === myId), a = D && D.foes.find(x => x.id === foeId); if (!c || !a || D.pend) return false;
  const was = (D.blocks[foeId] || []).includes(myId);
  for (const k of Object.keys(D.blocks)) D.blocks[k] = D.blocks[k].filter(x => x !== myId);
  if (was) return true;
  const why = wildsCanBlock(D, c, a); if (why) { D.why = why; return false; }
  (D.blocks[foeId] = D.blocks[foeId] || []).push(myId); return true;
}
const wildsBlockOf = (D, myId) => { for (const [k, L] of Object.entries(D.blocks)) if (L.includes(myId)) return +k; return null; };
function wildsDoneBlocking() {
  const D = wildsDuel; if (!D || D.phase !== 'block' || D.pend) return false;
  const att = D.attackers.map(id => D.foes.find(c => c.id === id)).filter(c => c && !wDead(c));
  const by = new Map(att.map(a => [a.id, (D.blocks[a.id] || []).map(id => D.mine.find(c => c.id === id)).filter(c => c && !c.tapped)]));
  for (const a of att) if (wHas(a, 'menace') && by.get(a.id).length === 1) { D.why = `${a.name} has menace: block it with two or more creatures, or with none`; return false; }
  for (const s of wildsSteps(att.concat(...by.values()))) {
    const ev = [], toYou = [];
    for (const a of att) {
      if (wDead(a)) continue; const bl = by.get(a.id), live = bl.filter(c => !wDead(c));
      if (wStrikes(a, s)) {
        let n = wP(a);
        if (!bl.length) { if (n) toYou.push([a, n]); }
        else if (live.length) {
          for (let k = 0; k < live.length && n > 0; k++) { const c = live[k], lethal = wHas(a, 'deathtouch') ? 1 : Math.max(1, wT(c) - c.dmg), give = k === live.length - 1 && !wHas(a, 'trample') ? n : Math.min(n, lethal); ev.push([a, c, give]); n -= give; }
          if (n > 0) toYou.push([a, n]);   // only a trampler has damage left over here (CR 702.19b)
        } else if (wHas(a, 'trample') && n) toYou.push([a, n]);   // its blockers are gone: a trampler deals its damage to you (CR 702.19e)
      }
      for (const c of live) if (wStrikes(c, s)) ev.push([c, a, wP(c)]);
    }
    for (const [x, y, n] of ev) wildsDeal(D, x, y, n);
    for (const [a, n] of toYou) { D.life -= n; wildsLog(D, `${a.name} hits you for ${n}.`); }
    if (D.life <= 0) break;
  }
  D.attackers = []; D.blocks = {}; D.sel = null;
  wildsSweep(D); if (D.phase !== 'block') return true;
  wildsCleanup(D); if (D.phase !== 'block') return true;
  wildsNextTurn(D); return true;
}
function wildsNextTurn(D) {
  D.turn++; D.max = Math.min(10, D.max + 1); D.mana = D.max; D.phase = 'main'; D.attackers = []; D.blocks = {};
  for (const c of D.mine) { c.tapped = false; c.sick = false; }
  wildsLog(D, `Your turn ${D.turn}: ${D.max} mana.`); wildsDraw(D);
}
function wildsEnd(D, won, why) {
  D.phase = won ? 'won' : 'lost'; D.pend = null; D.sel = null;
  const st = wildsState(), S = WILDS_TRAIL[D.stop];
  if (!won) { st.losses++; wildsSave(st); D.endWhy = why || 'You were beaten.'; wildsLog(D, D.endWhy); return; }
  const first = !st.cleared.includes(S.id), coins = first ? 20 + 10 * (D.stop + 1) : 10;
  if (first) st.cleared.push(S.id); st.wins++; wildsSave(st);
  D.reward = { coins, pack: first && !!S.boss, first };
  try { townEarn(coins, first ? `cleared ${S.name} in the Wilds` : `won again at ${S.name} in the Wilds`); } catch (e) { /* no town */ }
  if (D.reward.pack) try { earnPack(`beat ${S.foes[0]} in the Wilds`); } catch (e) { /* no packs */ }
  try { townQuest('wilds'); } catch (e) { /* no quests */ }
  wildsLog(D, `You win! +${coins} coins${D.reward.pack ? ' and a pack' : ''}.`);
}
// ---- pixel sprites (16 x 16, original), picked by creature type and coloured by the card's colours
const WILDS_SPRITES = {
  beast: ['................', '..ooo......ooo..', '.obbbo....obbbo.', '.obbbboooobbbbo.', '..obbbbbbbbbbo..', '.obbkbbbbbbkbbo.', '.obbbbbbbbbbbbo.', '.obbbllllllbbbo.', '..obbllkkllbbo..', '..obbbllllbbbo..', '...oobbbbbboo...', '..obbbbbbbbbbo..', '.obbdbbbbbbdbbo.', '.obbdbbbbbbdbbo.', '.obbo.oooo.obbo.', '.oooo......oooo.'],
  humanoid: ['................', '.....oooooo.....', '....obbbbbbo....', '...obbbbbbbbo...', '...obkbbbbkbo...', '...obbbrrbbbo...', '....obbbbbbo....', '..oooddddddooo..', '.obddddddddddbo.', '.obddddddddddbo.', '.oboddddddddobo.', '..ob.dddddd.bo..', '....ddd..ddd....', '....ddd..ddd....', '....ooo..ooo....', '................'],
  goblin: ['................', '.....oooooo.....', 'o...obbbbbbo...o', 'ob.obbbbbbbbo.bo', '.bbobkbbbbkbobb.', '...obbbrrbbbo...', '....obbbbbbo....', '..oooddddddooo..', '.obddddddddddbo.', '.obddddddddddbo.', '.oboddddddddobo.', '..ob.dddddd.bo..', '....ddd..ddd....', '....ddd..ddd....', '....ooo..ooo....', '................'],
  rat: ['................', '................', '................', '................', '................', '...oo......oo...', '..obbo....obbo..', '..obbboooobbbo..', '...obbbbbbbbo...', '...obkbbbbkbo...', '...obbbbbbbbo...', '....obblkbbo....', '...obbbbbbbbo...', '..obbbbbbbbbbooo', '..oooo....oooo.o', '................'],
  wing: ['................', 'o..............o', 'ob............bo', 'obb....oo....bbo', 'obbb..obbo..bbbo', 'obbbbokbbkobbbbo', '.obbbbobbobbbbo.', '..obbbbllbbbbo..', '...obbbllbbbo...', '....obbllbbo....', '.....obbbbo.....', '......obbo......', '......obbo......', '.......oo.......', '................', '................'],
  angel: ['.....yyyyyy.....', '................', '......oooo......', 'ww...offffo...ww', 'www..okffko..www', 'wwww.offffo.wwww', '.wwwwobbbbowwww.', '...wobbbbbbow...', '....obbbbbbo....', '....obbbbbbo....', '...obbbbbbbbo...', '...obbbbbbbbo...', '..obbbbbbbbbbo..', '..oooooooooooo..', '................', '................'],
  spider: ['................', '................', '................', '................', 'o..o........o..o', '.o..o......o..o.', '..o..oooooo..o..', '...oobbbbbboo...', 'oooobkbbbbkboooo', '...obbbbbbbbo...', '..o.obbllbbo.o..', '.o..obbbbbbo..o.', 'o..o.oooooo.o..o', '...o........o...', '................', '................'],
  wurm: ['................', '................', '....oooo........', '...obbbbo.......', '..obkbbbbo......', '..obbbbbbo......', '...obbbbo.......', '....obbbo..oooo.', '....obbbooobbbbo', '...obbbbbbbbllbo', '..obbllbbbbbbbo.', '.obbllbbooobbbo.', '.obbbbbo..obbo..', '..ooooo....oo...', '................', '................'],
  blob: ['................', '................', '................', '................', '................', '................', '.....oooooo.....', '....obbbbbbo....', '...obbbbbbbbo...', '..obbkbbbbkbbo..', '..obbbbbbbbbbo..', '.obbbbllllbbbbo.', '.obbbbbbbbbbbbo.', 'oobbbbbbbbbbbboo', 'oooooooooooooooo', '................'],
};
const WILDS_KINDS = [[/\b(?:Angel|Archon)\b/, 'angel'], [/\b(?:Drake|Dragon|Bird|Bat|Wyvern|Griffin|Pegasus|Phoenix|Faerie|Thopter)\b/, 'wing'], [/\b(?:Spider|Insect)\b/, 'spider'],
  [/\b(?:Wurm|Serpent|Snake|Leviathan)\b/, 'wurm'], [/\b(?:Rat|Mouse|Squirrel)\b/, 'rat'], [/\b(?:Goblin|Kobold)\b/, 'goblin'],
  [/\b(?:Bear|Wolf|Cat|Dog|Hound|Beast|Dinosaur|Boar|Elk|Ox|Fox|Hyena|Lizard|Lion|Ape)\b/, 'beast'], [/\b(?:Ooze|Elemental|Horror|Slug)\b/, 'blob']];
const WILDS_COL = { W: '#e8dcb8', U: '#4a88d0', B: '#6a5a8a', R: '#c8553a', G: '#4f9a3a', '': '#a8a8b8' };
function wildsKind(ty) { const sub = String(ty || '').split('—')[1] || ''; for (const [re, k] of WILDS_KINDS) if (re.test(sub)) return k; return 'humanoid'; }
function wildsSpriteCv(c) {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; cv.className = 'wd-spr'; const ctx = cv.getContext('2d');
  const cols = c.col && c.col.length ? c.col : [''], b = WILDS_COL[cols[0]] || WILDS_COL[''];
  const pal = { o: '#141020', b, d: cols[1] ? WILDS_COL[cols[1]] : townShade(b, -0.35), l: townShade(b, 0.45), k: c.foe ? '#ffe08a' : '#101018', w: '#f8f4ff', y: '#ffd447', r: '#d23a3a', f: '#f1c9a0' };
  townSprite(ctx, WILDS_SPRITES[wildsKind(c.ty)], pal, 0, 0, 1, !c.foe); return cv;
}
// ---- the trail map: drawn in code on a 20 x 12 grid of 16-pixel tiles
const WILDS_LANDS = [[4, '#5fa548'], [7, '#7aa548'], [10, '#4f6a3e'], [13, '#8aa050'], [15, '#8a8a96'], [17, '#6a5a48'], [20, '#dfe8f2']];
function wildsDrawMap(cv, st, at) {
  const ctx = cv.getContext('2d'), T = 16; ctx.imageSmoothingEnabled = false; townRand = 11;
  const land = x => WILDS_LANDS.findIndex(([e]) => x < e), path = new Set(), pts = [[0, 10]].concat(WILDS_TRAIL.map(s => s.at));
  for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) path.add(x + ',' + y0); for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) path.add(x1 + ',' + y); }
  for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) {
    const L = land(x), px = x * T, py = y * T; ctx.fillStyle = WILDS_LANDS[L][1]; ctx.fillRect(px, py, T, T);
    for (let k = 0; k < 4; k++) { ctx.fillStyle = townShade(WILDS_LANDS[L][1], townR() < 0.5 ? -0.12 : 0.12); ctx.fillRect(px + Math.floor(townR() * 15), py + Math.floor(townR() * 15), 1, 2); }
    if (path.has(x + ',' + y)) { ctx.fillStyle = L === 6 ? '#b8c4d4' : '#d9b779'; ctx.fillRect(px, py, T, T); ctx.fillStyle = townShade(ctx.fillStyle, -0.12); ctx.fillRect(px + Math.floor(townR() * 13), py + Math.floor(townR() * 13), 2, 1); continue; }
    const roll = townR();
    if (L === 0 && roll < 0.6) { ctx.fillStyle = '#6b4423'; ctx.fillRect(px + 6, py + 10, 4, 6); ctx.fillStyle = '#2f6b2a'; ctx.fillRect(px + 2, py + 2, 12, 9); ctx.fillRect(px + 4, py, 8, 12); ctx.fillStyle = '#3f8a35'; ctx.fillRect(px + 4, py + 2, 5, 4); }
    else if (L === 1 && roll < 0.15) { ctx.fillStyle = '#a83a3a'; for (let k = 0; k < 8; k++) ctx.fillRect(px + 8 - k, py + 4 + k, 2 * k + 1, 1); ctx.fillStyle = '#3a2a1a'; ctx.fillRect(px + 7, py + 8, 3, 4); }
    else if (L === 1 && roll < 0.4) { ctx.fillStyle = '#2f6b2a'; ctx.fillRect(px + 3, py + 8, 10, 6); }
    else if (L === 2 && roll < 0.45) { ctx.fillStyle = '#2c3f3a'; ctx.fillRect(px + 2, py + 5, 12, 7); ctx.fillStyle = '#3f5a52'; ctx.fillRect(px + 4, py + 6, 5, 1); }
    else if (L === 3 && roll < 0.4) { ctx.fillStyle = '#6f7f3a'; ctx.fillRect(px + 2, py + 8, 12, 6); ctx.fillRect(px + 4, py + 5, 8, 4); }
    else if (L === 4 && roll < 0.45) { ctx.fillStyle = '#5a5a66'; ctx.fillRect(px + 2, py + 6, 11, 8); ctx.fillStyle = '#a8a8b8'; ctx.fillRect(px + 4, py + 7, 4, 2); }
    else if (L === 5 && roll < 0.4) { ctx.fillStyle = '#3a2e24'; ctx.fillRect(px + 2, py + 6, 12, 8); ctx.fillStyle = '#e8dcb8'; ctx.fillRect(px + 5, py + 11, 5, 1); }
    else if (L === 6 && roll < 0.45) { ctx.fillStyle = '#8a8a96'; for (let k = 0; k < 8; k++) ctx.fillRect(px + 8 - k, py + 6 + k, 2 * k + 1, 1); ctx.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) ctx.fillRect(px + 8 - k, py + 6 + k, 2 * k + 1, 1); }
  }
  const [hx, hy] = at; ctx.fillStyle = '#00000040'; ctx.fillRect(hx * T + 3, hy * T + 13, 10, 3);
  townSprite(ctx, TOWN_HERO.down[0], TOWN_HERO_PAL, hx * T + 2, hy * T + 2, 1);
}
// ---- the screens
const wildsOpenAt = (st, i) => i === 0 || st.cleared.includes(WILDS_TRAIL[i].id) || st.cleared.includes(WILDS_TRAIL[i - 1].id);
function openWilds() {
  if (document.getElementById('wildsRoot')) return;
  try { closeTown(); } catch (e) { /* no town */ }
  try { toggleUtilityMenu(false); } catch (e) { /* no menus */ }
  document.body.append(h('div', { id: 'wildsRoot', class: 'town wilds', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'The Wilds' })); document.body.classList.add('wilds-on');
  wildsMapView();
}
// leaving the Wilds puts you back in the town, just inside the gate
function closeWilds(toTown) {
  wildsDuel = null; const r = document.getElementById('wildsRoot'); if (r) r.remove(); document.body.classList.remove('wilds-on');
  if (toTown) { const t = townState(); t.x = TOWN_W - 2; t.y = 7; t.dir = 'left'; townSave(t); try { openTown(); } catch (e) { /* no town */ } }
}
function wildsSay(text) { const s = document.getElementById('wildsSay'); if (s) { s.textContent = text; s.classList.add('on'); clearTimeout(s._t); s._t = setTimeout(() => s.classList.remove('on'), 4200); } }
function wildsDialog(title, lines, buttons, extra, noLeave) {
  const root = document.getElementById('wildsRoot'); if (!root) return null;
  const old = root.querySelector('.town-dlg'); if (old) old.remove();
  const close = () => dlg.remove();
  const dlg = h('div', { class: 'town-dlg wm-dlg', role: 'dialog', 'aria-label': title, 'data-stay': noLeave ? '1' : null }, h('div', { class: 'town-box' },
    h('div', { class: 'town-box-head' }, h('div', null, h('b', { text: title }), ...lines.map(l => h('p', { text: l })))), extra || null,
    h('div', { class: 'town-box-btns' }, ...buttons.map(b => h('button', { class: 'town-btn' + (b.primary ? ' primary' : ''), text: b.text, disabled: !!b.disabled, title: b.title || '', onclick: () => { if (b.close !== false) close(); b.fn && b.fn(); } })), noLeave ? null : h('button', { class: 'town-btn', text: 'Close', onclick: close }))));
  root.append(dlg); setTimeout(() => { const f = dlg.querySelector('.town-btn.primary:not([disabled])') || dlg.querySelector('.town-btn'); if (f) f.focus(); }, 30);
  return dlg;
}
function wildsMapView() {
  const root = document.getElementById('wildsRoot'); if (!root) return; wildsDuel = null;
  const st = wildsState(), deck = wildsDeckChoice(), next = WILDS_TRAIL.findIndex(s => !st.cleared.includes(s.id)), here = next < 0 ? WILDS_TRAIL.length - 1 : next - 1;
  const cv = h('canvas', { class: 'wm-cv', width: 320, height: 192, 'aria-hidden': 'true' }); wildsDrawMap(cv, st, here < 0 ? [0, 10] : WILDS_TRAIL[here].at);
  const cls = i => (st.cleared.includes(WILDS_TRAIL[i].id) ? ' done' : wildsOpenAt(st, i) ? ' open' : ' locked');
  const pins = h('div', { class: 'wm-pins' }, ...WILDS_TRAIL.map((s, i) => h('button', { class: 'wm-pin' + cls(i), 'data-stop': s.id, 'aria-label': s.name, title: s.name, style: `left:${(s.at[0] + 0.5) / 20 * 100}%;top:${(s.at[1] - 0.1) / 12 * 100}%`, text: String(i + 1), onclick: () => wildsStopDlg(i) })));
  const list = h('div', { class: 'wm-stops' }, ...WILDS_TRAIL.map((s, i) => h('button', { class: 'wm-stop' + cls(i), 'data-stop': s.id, onclick: () => wildsStopDlg(i) },
    h('b', { text: `${i + 1}. ${s.name}${s.boss ? ' (boss)' : ''}` }), h('span', { text: st.cleared.includes(s.id) ? 'Cleared: fight again for 10 coins' : wildsOpenAt(st, i) ? wildsList(s.foes) : 'Locked: clear the stop before it' }))));
  root.replaceChildren(
    h('div', { class: 'town-hud' }, h('b', { class: 'town-title', text: 'The Wilds' }), h('span', { class: 'town-coins', text: `● ${townState().coins} coins` }), h('button', { class: 'town-btn', text: 'Deck', onclick: wildsDeckDlg }), h('button', { class: 'town-btn', text: 'Back to town', onclick: () => closeWilds(true) })),
    h('div', { class: 'wm-body' }, h('div', { class: 'wm-stage' }, cv, pins),
      h('p', { class: 'wm-deck', text: `Your deck: ${deck.name} (${deck.cards.length} cards). ${st.cleared.length} of ${WILDS_TRAIL.length} stops cleared.` }), list),
    h('div', { class: 'town-say', id: 'wildsSay', 'aria-live': 'polite' }));
}
function wildsFoeCard(name, lives) {
  const f = WILDS_FOES[name], u = { name, foe: true, col: f.col, ty: f.ty };
  return h('div', { class: 'wm-foe' }, wildsSpriteCv(u), h('b', { text: name }), h('span', { text: `${f.p}/${f.t}${lives > 1 ? ` · ${lives} lives` : ''}` }), f.kw.length ? h('span', { class: 'wd-kw', text: f.kw.join(', ') }) : null);
}
function wildsStopDlg(i) {
  const S = WILDS_TRAIL[i], st = wildsState(); if (!S) return;
  if (!wildsOpenAt(st, i)) { wildsSay(`Clear ${WILDS_TRAIL[i - 1].name} first.`); return; }
  const deck = wildsDeckChoice(), first = !st.cleared.includes(S.id), coins = first ? 20 + 10 * (i + 1) : 10, short = deck.cards.length < WILDS_MIN_DECK;
  wildsDialog(S.name, [`${wildsList(S.foes)} block${S.foes.length === 1 ? 's' : ''} the way.`, S.boss ? `A boss: ${S.foes[0]} has ${S.lives} lives. Each time it falls it rises again with no damage.` : '', `A win pays ${coins} coins${first && S.boss ? ' and a pack' : ''}${first ? '' : ' (you cleared it before)'}.`, `Your deck: ${deck.name} (${deck.cards.length} cards).`].filter(Boolean),
    [{ text: 'Fight!', primary: true, disabled: short, title: short ? `A deck needs ${WILDS_MIN_DECK} cards` : '', fn: () => wildsBegin(i) }, { text: 'Change deck', fn: wildsDeckDlg }],
    h('div', { class: 'wm-foes' }, ...S.foes.map((n, k) => wildsFoeCard(n, k === 0 ? S.lives || 1 : 1))));
}
function wildsDeckDlg() {
  const all = wildsDecks(), cur = wildsDeckChoice();
  const left = cur.left.length ? h('ul', { class: 'wm-left' }, ...cur.left.slice(0, 14).map(x => h('li', { text: `${x.name}${x.qty > 1 ? ' ×' + x.qty : ''}: ${x.why}` })), cur.left.length > 14 ? h('li', { text: `and ${cur.left.length - 14} more` }) : null) : null;
  wildsDialog('Your Wilds deck', [`Only creatures, instants and sorceries whose whole text the Wilds reads are used, and a deck needs ${WILDS_MIN_DECK} of them. Lands stay home: your mana grows by itself.`,
    `Now: ${cur.name}, ${cur.cards.length} cards.${cur.left.length ? ' Left out of it:' : ''}`],
    all.map(d => ({ text: `${d.name} (${d.cards.length})`, primary: d.id === cur.id, disabled: d.cards.length < WILDS_MIN_DECK, title: d.cards.length < WILDS_MIN_DECK ? `Only ${d.cards.length} usable cards` : '', fn: () => { const s = wildsState(); s.deck = d.id; wildsSave(s); wildsMapView(); wildsDeckDlg(); } })), left);
}
function wildsBegin(i) {
  const deck = wildsDeckChoice(); if (deck.cards.length < WILDS_MIN_DECK) return;
  wildsStart(i, deck.cards, { deck: deck.name }); wildsDuelView();
}
function wildsDuelView() {
  const root = document.getElementById('wildsRoot'), D = wildsDuel; if (!root || !D) return;
  root.replaceChildren(h('div', { class: 'town-hud' }, h('b', { class: 'town-title', text: WILDS_TRAIL[D.stop].name }), h('span', { class: 'town-day', id: 'wdTurn' }), h('button', { class: 'town-btn', text: 'Flee', onclick: wildsFlee })), h('div', { class: 'wd', id: 'wdBox' }));
  wildsRender();
}
function wildsFlee() { const D = wildsDuel; if (!D || D.phase === 'won' || D.phase === 'lost') { wildsMapView(); return; } wildsDialog('Flee?', ['You run back to the trail. Nothing is lost, but this fight starts over next time.'], [{ text: 'Flee', primary: true, fn: wildsMapView }]); }
function wildsUnitEl(D, c) {
  const hpMax = wHPMax(c), hp = Math.max(0, hpMax - c.dmg), blk = !c.foe ? wildsBlockOf(D, c.id) : null, blockers = c.foe ? (D.blocks[c.id] || []) : [];
  const cls = ['wd-unit', c.foe ? 'foe' : 'mine'];
  if (c.boss) cls.push('boss'); if (c.tapped) cls.push('tapped'); if (D.sel === c.id) cls.push('sel');
  if (D.pend && wildsLegal(D, D.pend.fx[D.pend.got.length]).includes(c)) cls.push('tgt');
  if (c.foe && D.attackers.includes(c.id)) cls.push('att'); if (blk) cls.push('blk'); if (D.hits.includes(c.id)) cls.push('hit');
  const st = c.foe ? (D.attackers.includes(c.id) ? (blockers.length ? 'blocked by ' + blockers.map(id => (D.mine.find(x => x.id === id) || {}).name).join(', ') : 'attacking') : '')
    : blk ? 'blocks ' + (D.foes.find(x => x.id === blk) || {}).name : c.tapped ? 'tapped' : c.sick && !wHas(c, 'haste') ? 'just arrived' : 'ready';
  return h('div', { class: cls.join(' '), 'data-id': c.id, role: 'button', tabindex: '0', 'aria-label': `${c.name} ${wP(c)}/${wT(c)}, HP ${hp} of ${hpMax}`, onclick: () => wildsUnitClick(c.id) },
    wildsSpriteCv(c), h('b', { class: 'wd-name', text: c.name }), h('span', { class: 'wd-pt', text: `${wP(c)}/${wT(c)}` }), h('span', { class: 'wd-hp' }, h('i', { style: `width:${Math.round(hp / Math.max(1, hpMax) * 100)}%` })), h('span', { class: 'wd-hpn', text: `HP ${hp}/${hpMax}` }),
    c.boss ? h('span', { class: 'wd-lives', text: '♥'.repeat(c.lives) + ` ${c.lives} li${c.lives === 1 ? 'fe' : 'ves'}` }) : null, c.kw.length ? h('span', { class: 'wd-kw', text: c.kw.join(', ') }) : null, st ? h('span', { class: 'wd-st', text: st }) : null,
    !c.foe && c.mana ? h('button', { class: 'wd-mana', text: `Tap: +${c.mana} mana`, disabled: c.tapped || (c.sick && !wHas(c, 'haste')) || (D.phase !== 'main' && D.phase !== 'block'), onclick: e => { e.stopPropagation(); wildsTapMana(c.id); wildsRender(); } }) : null);
}
function wildsPrompt(D) {
  const nm = id => ((wildsFind(D, id) || {}).name || '');
  if (D.pend) return `Choose ${WILDS_TGT[D.pend.fx[D.pend.got.length].tg] === 'any target' ? 'a creature' : WILDS_TGT[D.pend.fx[D.pend.got.length].tg]} for ${D.pend.name}: ${wildsFxText(D.pend.fx[D.pend.got.length])}.`;
  if (D.phase === 'main') return D.sel ? `${nm(D.sel)} is ready: tap an enemy to fight it.` : `Your turn ${D.turn}: cast cards from your hand, or tap one of your creatures and then an enemy to fight it. End your turn when you are done.`;
  if (D.phase === 'block') return D.sel ? `Now tap the attacker ${nm(D.sel)} blocks.` : 'The enemies attack! Tap one of your untapped creatures, then the attacker it blocks. Instants work now too. Then press Done blocking.';
  return D.phase === 'won' ? 'You win!' : D.endWhy || 'You were beaten.';
}
function wildsRender() {
  const D = wildsDuel, box = document.getElementById('wdBox'); if (!D || !box) return;
  const turn = document.getElementById('wdTurn'); if (turn) turn.textContent = D.phase === 'block' ? `Turn ${D.turn} · enemy attack` : `Turn ${D.turn}`;
  const pips = []; for (let k = 0; k < Math.max(D.max, D.mana); k++) pips.push(h('i', { class: 'wd-pip' + (k < D.mana ? ' on' : '') }));
  const acts = [];
  if (D.pend && D.pend.spell) acts.push(h('button', { class: 'town-btn', text: 'Cancel', onclick: () => { D.pend = null; wildsRender(); } }));
  else if (D.phase === 'main') acts.push(h('button', { class: 'town-btn primary', id: 'wdEnd', text: 'End turn', disabled: !!D.pend, onclick: () => { wildsEndTurn(); wildsRender(); } }));
  else if (D.phase === 'block') acts.push(h('button', { class: 'town-btn primary', id: 'wdDone', text: 'Done blocking', disabled: !!D.pend, onclick: () => { wildsDoneBlocking(); wildsRender(); } }));
  box.replaceChildren(
    h('div', { class: 'wd-row foes' }, ...D.foes.map(c => wildsUnitEl(D, c))),
    h('div', { class: 'wd-log', 'aria-live': 'polite' }, ...D.log.slice(0, 3).map(s => h('p', { text: s }))),
    h('div', { class: 'wd-row mine' }, ...(D.mine.length ? D.mine.map(c => wildsUnitEl(D, c)) : [h('span', { class: 'wd-empty', text: 'Your creatures appear here.' })])),
    h('div', { class: 'wd-me' }, h('span', { class: 'wd-life', text: `♥ ${D.life}` }), h('span', { class: 'wd-manab' }, h('span', { text: `Mana ${D.mana}/${D.max} ` }), h('span', { class: 'wd-pips' }, ...pips)), h('span', { class: 'wd-lib', text: `Library ${D.lib.length}` })),
    h('p', { class: 'wd-prompt', text: wildsPrompt(D) }), D.why ? h('p', { class: 'wd-why', text: D.why }) : null,
    h('div', { class: 'wd-hand' }, ...D.hand.map((n, i) => { const r = wildsRead(n), why = (D.phase === 'main' || D.phase === 'block') ? wildsCanCast(D, i) : 'the duel is over';
      return h('button', { class: 'wd-card c-' + ((r.col && r.col.length === 1) ? r.col[0] : r.col && r.col.length ? 'M' : 'C') + (why ? ' no' : ''), 'data-i': i, title: why ? `${n}: ${why}` : `Cast ${n}`, onclick: () => wildsHandClick(i) },
        h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('b', { text: n }), h('span', { class: 'wd-ctext', text: wildsCardText(r) })); })),
    h('div', { class: 'wd-acts' }, ...acts));
  D.hits = []; D.why = '';
  if ((D.phase === 'won' || D.phase === 'lost') && !document.querySelector('#wildsRoot .town-dlg')) wildsEndDlg();
}
function wildsEndDlg() {
  const D = wildsDuel, S = WILDS_TRAIL[D.stop];
  if (D.phase === 'won') wildsDialog('Victory!', [`You cleared ${S.name}.`, `+${D.reward.coins} coins${D.reward.pack ? ' and a pack: open it at the Card Shop in town' : ''}.`, D.stop < WILDS_TRAIL.length - 1 && D.reward.first ? `The way to ${WILDS_TRAIL[D.stop + 1].name} is open.` : ''].filter(Boolean), [{ text: 'Back to the trail', primary: true, fn: wildsMapView }], null, true);
  else wildsDialog('Beaten', [D.endWhy || 'You were beaten.', 'Nothing is lost: try again whenever you like.'], [{ text: 'Back to the trail', primary: true, fn: wildsMapView }], null, true);
}
function wildsHandClick(i) {
  const D = wildsDuel; if (!D || D.pend) return;
  const why = wildsCanCast(D, i); if (why) { D.why = `${D.hand[i]}: ${why}.`; wildsRender(); return; }
  const r = wildsRead(D.hand[i]); D.sel = null;
  if (r.kind !== 'creature' && wildsNeeds(r).length) { D.pend = { spell: true, i, name: D.hand[i], fx: wildsNeeds(r), got: [] }; wildsRender(); return; }
  wildsCast(i); wildsRender();
}
function wildsUnitClick(id) {
  const D = wildsDuel; if (!D || D.phase === 'won' || D.phase === 'lost') return; const c = wildsFind(D, id); if (!c) return;
  if (D.pend) { if (!wildsLegal(D, D.pend.fx[D.pend.got.length]).includes(c)) D.why = `${c.name} is not a legal target.`; else { D.pend.got.push(c.id); if (D.pend.got.length >= D.pend.fx.length) wildsFinishPend(D); } wildsRender(); return; }
  if (D.phase === 'main') {
    if (!c.foe) { const why = wildsCanFight(D, c); if (why) D.why = why + '.'; else D.sel = D.sel === c.id ? null : c.id; }
    else if (D.sel) { wildsFight(D.sel, c.id); D.sel = null; }
    else D.why = `${c.name}: ${wP(c)}/${wT(c)}, HP ${Math.max(0, wHP(c))}${c.kw.length ? ', ' + c.kw.join(', ') : ''}. Tap one of your ready creatures first, then this enemy, to fight it.`;
  } else if (D.phase === 'block') {
    if (!c.foe) { const b = wildsBlockOf(D, c.id); if (b) { wildsBlock(c.id, b); D.sel = null; } else if (c.tapped) D.why = `${c.name} is tapped and can't block.`; else D.sel = D.sel === c.id ? null : c.id; }
    else if (D.sel) { if (wildsBlock(D.sel, c.id)) D.sel = null; }
    else D.why = D.attackers.includes(c.id) ? `Tap one of your untapped creatures first, then ${c.name}, to block it.` : `${c.name} is not attacking.`;
  }
  wildsRender();
}
// the town gate (src/93-town.js townEnter)
function townWildsGate() {
  const st = wildsState();
  townDialog('The Wilds', null, ['Past the east gate a trail runs into the wilds, and Magic creatures block the way. Beat them in turn-based duels with your cards: every win pays coins.', st.cleared.length ? `Stops cleared: ${st.cleared.length} of ${WILDS_TRAIL.length}.` : `Seven stops lead to a dragon on the peak.`], [{ text: 'Set out', primary: true, fn: openWilds }]);
}
// While the Wilds is open no key reaches the game behind it. Escape closes a box, drops a choice, or (on the map) goes back to town.
document.addEventListener('keydown', e => {
  const root = document.getElementById('wildsRoot'); if (!root) return;
  e.stopPropagation();
  const unit = (e.key === 'Enter' || e.key === ' ') && e.target && e.target.closest && e.target.closest('.wd-unit');
  if (unit && e.target === unit) { e.preventDefault(); wildsUnitClick(+unit.dataset.id); return; }   // a creature tile is a div (it holds the mana button)
  if (e.key !== 'Escape') return; e.preventDefault();
  const dlg = root.querySelector('.town-dlg'); if (dlg) { if (!dlg.dataset.stay) dlg.remove(); return; }
  const D = wildsDuel; if (D) { if (D.pend && D.pend.spell) D.pend = null; else D.sel = null; wildsRender(); return; }
  closeWilds(true);
}, true);
