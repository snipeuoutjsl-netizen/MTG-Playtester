// ---- v0.99.131 Named keywords, part 1: double (CR 701.10), goad (701.15), regenerate (701.19) with heal (701.69), and evasion against the
// practice opponent's blocker: reach, shadow, horsemanship, fear, intimidate and landwalk (702.17, 702.28, 702.31, 702.36, 702.13, 702.14).
// The rules audit listed these as "named": the app mentioned them, but no rules test showed them working. Each is read from its wording on real cards.

// ---- Blocking (CR 509.1b). The practice opponent blocks with one 1/1 creature token that has no colour, no creature types and no abilities
// (TG_PRACTICE_BLOCKER), and it controls no lands on the table. practiceBlockWhyNot says why that blocker can't block an attacker ('' = it can).
const PB_UNBLOCKABLE_SELF = /^(?:~|this creature) can't be blocked\.?$/i;
const PB_UNBLOCKABLE_HOST = /^(?:enchanted|equipped) creature (?:[^.]*? and )?can't be blocked(?: and [^.]*)?\.?$/i;   // Cloak of Mists, Whispersilk Cloak
const PB_EXCEPT = /^(?:~|this creature) can't be blocked except by (.+?)\.?$/i;   // "except by Walls", "except by two or more creatures"
function practiceBlockWhyNot(c) {
  if (!c) return 'no creature';
  const nm = c.name;
  if (hasKw(c, 'flying')) return `${nm} has flying: it can be blocked only by creatures with flying or reach (rules 702.9b, 702.17b), and the 1/1 has neither`;
  if (hasKw(c, 'shadow')) return `${nm} has shadow: it can be blocked only by creatures with shadow (rule 702.28b)`;
  if (hasKw(c, 'horsemanship')) return `${nm} has horsemanship: it can be blocked only by creatures with horsemanship (rule 702.31b)`;
  if (hasKw(c, 'fear')) return `${nm} has fear: it can be blocked only by artifact creatures and/or black creatures (rule 702.36b); the 1/1 is colourless and not an artifact`;
  if (hasKw(c, 'intimidate')) return `${nm} has intimidate: it can be blocked only by artifact creatures and/or creatures that share a colour with it (rule 702.13b); the 1/1 is colourless and not an artifact`;
  if (hasKw(c, 'skulk') && ptCalc(c).p < 1) return `${nm} has skulk: it can't be blocked by creatures with greater power (rule 702.118b), and the 1/1 has power 1 while ${nm} has ${ptCalc(c).p}`;   // v0.99.150
  if (hasKw(c, 'menace')) return `${nm} has menace: it can be blocked only by two or more creatures (rule 702.111b), and the practice opponent blocks with one`;
  for (const q of ['creatures', 'everything', 'colorless']) if (hasKw(c, 'protection from ' + q)) return `${nm} has protection from ${q}: it can't be blocked by the 1/1 (rule 702.16b)`;
  const why = unblockableWhy(c); if (why) return why;
  // Landwalk (702.14c) stops a block only while the defending player controls a land of that kind; the practice opponent controls no lands. Reach (702.17)
  // lets a creature block flyers: it changes nothing about who can block the creature that has it.
  return '';
}
function unblockableWhy(c) {
  if (!state || !c) return '';
  if (hasKw(c, "can't be blocked")) { const fe = (state.fx || []).find(e => e.kind === 'kw' && e.targetId === c.id && e.kw === "can't be blocked"); return `${c.name} can't be blocked${fe ? ' this turn (' + (fe.srcName || 'an effect') + ')' : ''}`; }
  const own = String(cardText(c) || '').replace(/\([^)]*\)/g, '').replace(/’/g, "'").split('\n').map(l => l.trim().replace(selfNameRe(c.name), '~'));
  if (own.some(l => PB_UNBLOCKABLE_SELF.test(l))) return `${c.name} can't be blocked`;
  { const ex = own.map(l => PB_EXCEPT.exec(l)).find(Boolean); if (ex) return `${c.name} can't be blocked except by ${ex[1]}; the practice opponent's 1/1 (one colourless creature with no creature types or abilities) isn't that`; }
  for (const a of state.battlefield) { if (a.att !== c.id) continue;
    if (String(cardText(a) || '').replace(/\([^)]*\)/g, '').replace(/’/g, "'").split('\n').some(l => PB_UNBLOCKABLE_HOST.test(l.trim()))) return `${a.name}: ${c.name} can't be blocked`; }
  return '';
}

// ---- Goad (CR 701.15). "Until the next turn of the controller of that spell or ability, that creature is goaded": it attacks each combat if able,
// and attacks a player other than the goading player if able. Your own creature goaded by you stays goaded until your next turn begins (goadedTurn).
// A creature your opponent controls is on their side of the table, which the app doesn't track.
function goadedWhy(c) { return state && c && c.goadedTurn === state.turn ? `${c.name} is goaded: it attacks each combat if able (rule 701.15b)` : ''; }
function goadCard(c, src) {
  if (!state || !c) return; const f = findCard(c.id); if (!f || f.zone !== 'battlefield') { log(`${src}: that creature is no longer on the battlefield`); return; }
  if (f.card.goadedTurn === state.turn) { log(`${src}: ${f.card.name} is already goaded by you, so nothing more happens (rule 701.15d)`); return; }
  snap(); f.card.goadedTurn = state.turn;
  log(`${src}: goaded ${f.card.name}. Until your next turn it attacks each combat if able, and attacks a player other than you if able (rule 701.15)`); render();
}

// ---- Regenerate (CR 701.19) and heal (701.69). "Can't be regenerated" riders: on the destroyed object ("It can't be regenerated", "They can't be
// regenerated", "A creature destroyed this way can't be regenerated"), on a creature for the turn ("It can't be regenerated this turn"), or on each
// creature a source dealt damage to ("A creature dealt damage this way can't be regenerated this turn").
const NOREGEN_RIDER = /^(?:it|they|that creature|the creature|those creatures|(?:a creature|creatures|artifacts?|an artifact) destroyed this way) can'?t be regenerated\.?$/i;
function noRegenWhy(c) {
  if (!state || !c) return '';
  if (c.noRegenTurn === state.turn) return `${c.name} can't be regenerated this turn`;
  const fe = (state.fx || []).find(e => e.kind === 'noregen' && c.dmgBy && c.dmgBy.turn === state.turn && c.dmgBy.srcs.includes(e.dealtBy));
  return fe ? `${c.name} was dealt damage by ${fe.dealtBy} this turn, so it can't be regenerated this turn` : '';
}

// ---- Double (CR 701.10): power and/or toughness (b, c), a life total (d), counters (e) and mana (f). Doubling damage (g) is a replacement effect,
// not read yet: such a card still says so in the card reader.
function dblPerms(phrase, obj, ctx) {   // the permanents a doubling phrase is about
  const p = String(phrase || '').trim().toLowerCase().replace(/’/g, "'"), live = id => { const f = findCard(id); return f && f.zone === 'battlefield' ? f.card : null; };
  const tg = () => ctx.perms().map(t => live(t.id)).filter(Boolean), src = ctx.srcPerm(), host = src && src.att != null ? live(src.att) : null;
  if (/^target\b/.test(p) || /^(?:each of them|those creatures|each of those creatures)$/.test(p)) return { cards: tg(), opp: ctx.oppTargets().length > 0 };
  if (/^(?:it|its|that creature|that permanent|the creature)$/.test(p)) {
    if (ctx.perms().length) return { cards: tg(), opp: false };
    if (obj.otherId !== undefined) { const o = live(obj.otherId); return { cards: o ? [o] : [], opp: false }; }
    if (src && permZone(src) !== 'creatures' && host) return { cards: [host], opp: false };   // Fractal Harness: "Whenever equipped creature attacks, double the number of +1/+1 counters on it"
    return { cards: src ? [src] : [], opp: false }; }
  if (/^(?:~|this creature|this enchantment|this artifact|this permanent|this land)$/.test(p)) return { cards: src ? [src] : [], opp: false };
  if (/^(?:equipped|enchanted) creature$/.test(p)) return { cards: host ? [host] : [], opp: false };
  let m; if ((m = /^each (.+?) you control$/.exec(p))) { const S = parseMassSet(m[1] + ' you control', obj); if (!S || S.none) return null; return { cards: state.battlefield.filter(c => !c.opp && massMatch(c, S, obj.sourceId)), opp: false }; }
  return null;
}
function dblCounterKind(w) { w = String(w || '').toLowerCase(); return w === '+1/+1' ? 'plus' : w === '-1/-1' ? 'minus' : w; }
function dblWhoName(cards, phrase) { return cards.length ? cards.map(c => c.name).join(', ') : phrase; }

function batch4aOptions(t, sents, obj, src, out, drop) {
  if (!state) return;
  const perms = () => (obj.targets || []).filter(x => !x.gone && x.kind === 'perm');
  const oppTargets = () => (obj.targets || []).filter(x => !x.gone && (x.kind === 'opp' || (x.kind === 'player' && x.id === 'opp')));
  const players = () => (obj.targets || []).filter(x => !x.gone && x.kind === 'player');
  const srcPerm = () => { const f = obj.sourceId != null ? findCard(obj.sourceId) : null; return f && f.zone === 'battlefield' ? f.card : null; };
  const ctx = { perms, oppTargets, srcPerm };
  const remDrop = s => drop.push(new RegExp('^Remember \\([^)]*\\):\\s*' + s.replace(/\.$/, '').slice(0, 30).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'));
  const noteOut = re => { for (let i = out.length - 1; i >= 0; i--) if (re.test(out[i].label || '')) out.splice(i, 1); };
  const clauses = []; for (const x of sents) { const parts = x.split(/,\s+then\s+(?=double\b)/i); clauses.push(...parts.map((p, i) => i < parts.length - 1 ? p + '.' : p)); }   // "Put a +1/+1 counter on target creature, then double the number of +1/+1 counters on it."
  for (const s0 of clauses) {
    const s = s0.replace(/’/g, "'").replace(/^then\s+/i, '').replace(selfNameRe(src), '~').replace(/^until end of turn,\s*(double\b.*?)\.?$/i, '$1 until end of turn.');
    let m;
    // 701.10b/c: power and/or toughness. "Double the power [and toughness] of X until end of turn", "double X's / its power [and toughness] [N times] until end of turn".
    // v0.99.133 701.11b/c: tripling works the same way with +2X (Tifa's Limit Break: "Triple target creature's power and toughness until end of turn")
    const tri = /^triple\b/i.test(s), sD = tri ? s.replace(/^triple\b/i, 'double') : s, base = tri ? 3 : 2, Dbl = tri ? 'Triple' : 'Double', dbl = tri ? 'tripled' : 'doubled', cr = tri ? '701.11b' : '701.10b';
    if ((m = /^double the (power and toughness|power|toughness) of (.+?) until end of turn\.?$/i.exec(sD)) || (m = /^double (its|.+?'s?) (power and toughness|power|toughness)( x times| \w+ times)? until end of turn\.?$/i.exec(sD))) {
      const of = /^double the /i.test(sD), what = (of ? m[1] : m[2]).toLowerCase(), phrase = of ? m[2] : (m[1].toLowerCase() === 'its' ? 'it' : m[1].replace(/'s?$/, '')), times = of ? '' : (m[3] || '').trim();
      const n = !times ? 1 : /^x times$/i.test(times) ? (obj.xValue != null ? +obj.xValue : null) : (wordN(times.split(' ')[0]) || null);
      const who = dblPerms(phrase, obj, ctx); if (!who || n == null) continue;
      remDrop(s0);
      if (who.opp && !who.cards.length) { out.push({ covers: [s0], label: `${Dbl} the ${what} of ${phrase} (your opponent's creature: apply it at the table)`, fn: () => log(`${src}: ${Dbl.toLowerCase()} the ${what} of your opponent's creature (apply it at the table)`) }); continue; }
      out.push({ covers: [s0], label: `${Dbl} the ${what} of ${dblWhoName(who.cards, phrase)}${n > 1 ? ` ${n} times` : ''} until end of turn`, fn: () => {
        for (const c0 of who.cards) { const f = findCard(c0.id); if (!f || f.zone !== 'battlefield') continue; const pt = ptCalc(f.card), k = Math.pow(base, n) - 1;
          // 701.10b: +X/+0 where X is its power as this resolves; 701.10c: a negative value gets that much more negative (the same sum: +X with X < 0)
          const dp = /power/.test(what) ? pt.p * k : 0, dt = /toughness/.test(what) ? pt.t * k : 0;
          addTempPT(f.card.id, dp, dt, { srcName: src }); log(`${src}: ${dbl} the ${what} of ${f.card.name}${n > 1 ? ` ${n} times` : ''} (it gets ${sgnN(dp)}/${sgnN(dt)} until end of turn, rule ${cr})`); }
        render(); } });
      continue; }
    // 701.10e: counters. "Double the number of +1/+1 counters on X", "double the number of each kind of counter on X", "double the number of time counters on ~".
    if ((m = /^double the number of (each kind of counter|(\+1\/\+1|-1\/-1|[a-z]+) counters) on (.+?)\.?$/i.exec(s))) {
      const each = /^each kind/i.test(m[1]), kind = each ? null : dblCounterKind(m[2]), phrase = m[3];
      const who = dblPerms(phrase, obj, ctx); if (!who) continue; remDrop(s0);
      const kname = each ? 'each kind of counter' : `${m[2]} counters`;
      if (who.opp && !who.cards.length) { out.push({ covers: [s0], label: `Double the number of ${kname} on ${phrase} (your opponent's permanent: apply it at the table)`, fn: () => log(`${src}: double the ${kname} on your opponent's permanent (apply it at the table)`) }); continue; }
      out.push({ covers: [s0], label: `Double the number of ${kname} on ${dblWhoName(who.cards, phrase)}`, fn: () => {
        for (const c0 of who.cards) { const f = findCard(c0.id); if (!f || f.zone !== 'battlefield') continue; const c = f.card;
          const cc = typeof c.counters === 'number' ? { plus: c.counters } : Object.assign({}, c.counters || {});
          const kinds = each ? Object.keys(cc).filter(k => (+cc[k] || 0) > 0).concat(c.loyalty > 0 && isPlaneswalker(c) ? ['loyalty'] : []) : [kind];
          const done = [];
          for (const k of kinds) { const have = k === 'loyalty' && isPlaneswalker(c) ? (c.loyalty || 0) : (+cc[k] || 0); if (have > 0) { addCounter(c.id, have, k); done.push(`${have} more ${k === 'plus' ? '+1/+1' : k === 'minus' ? '-1/-1' : k}`); } }
          log(`${src}: ${c.name}: ${done.length ? 'doubled its counters (' + done.join(', ') + ', rule 701.10e)' : 'it has no such counters, so nothing changes'}`); }
        render(); } });
      continue; }
    // 701.10d: a life total. "Double your life total", "Double target player's life total", "double its controller's life total" (you control it).
    if ((m = /^double (your|target player's|target opponent's|its controller's|enchanted creature's controller's) life total\.?$/i.exec(s))) {
      const who = m[1].toLowerCase(); remDrop(s0);
      const tg = /^target/.test(who) ? players()[0] : null, opp = tg ? tg.id !== 'you' : false;
      out.push({ covers: [s0], label: opp ? "Double your opponent's life total" : 'Double your life total', fn: () => {
        if (opp) { const L = state.oppLife ?? 20; changeOppLife(L); log(`${src}: your opponent's life total doubled (${L} → ${2 * L}, rule 701.10d)`); }
        else { const L = state.life; if (L) changeLife(L, true); log(`${src}: your life total doubled (${L} → ${2 * L}, rule 701.10d)`); }
        render(); } });
      continue; }
    // 701.10f: mana. "Double the amount of each type of unspent mana you have." (Doubling Cube)
    if (/^double the amount of each type of (?:unspent )?mana you have\.?$/i.test(s)) { remDrop(s0);
      out.push({ covers: [s0], label: 'Double the amount of each type of mana in your mana pool', fn: () => { snap(); const P = state.manaPool || {}, done = [];
        for (const k of ['W', 'U', 'B', 'R', 'G', 'C']) if ((P[k] || 0) > 0) { done.push(`${P[k]} {${k}}`); P[k] *= 2; }
        log(`${src}: ${done.length ? 'doubled the mana in your pool (added ' + done.join(', ') + ', rule 701.10f)' : 'your mana pool is empty, so nothing is added'}`); render(); } });
      continue; }
    // 701.15 goad: "Goad target creature", "you may goad target creature", "goad target creature an opponent controls".
    if ((m = /^(you may )?goad (target creature(?: an opponent controls| that player controls)?|it|that creature)\.?$/i.exec(s))) {
      const may = !!m[1]; remDrop(s0);
      const mine = /target/i.test(m[2]) ? perms() : (obj.otherId !== undefined ? [{ id: obj.otherId, name: ((findCard(obj.otherId) || {}).card || {}).name || 'that creature' }] : []);
      if (!mine.length) { out.push({ covers: [s0], full: true, label: "Goad your opponent's creature (it's on their side of the table: apply it there)", fn: () => log(`${src}: goad your opponent's creature (apply it at the table): until your next turn it attacks each combat if able, and attacks a player other than you if able`) });
        if (may) out.push({ covers: [s0], full: true, label: "Don't goad (you may)", fn: () => log(`${src}: you chose not to goad`) }); continue; }
      out.push({ covers: [s0], full: true, label: `Goad ${mine.map(x => x.name).join(', ')}`, fn: () => { for (const x of mine) { const f = findCard(x.id); if (f) goadCard(f.card, src); } } });
      if (may) out.push({ covers: [s0], full: true, label: "Don't goad (you may)", fn: () => log(`${src}: you chose not to goad`) });
      continue; }
    // 701.19: "It can't be regenerated this turn" / "Target creature can't be regenerated this turn" / Disintegrate's "If it's a creature, it can't be
    // regenerated this turn, and if it would die this turn, exile it instead". Applied first (early), before the damage the same spell deals.
    if ((m = /^(?:if it's a creature, )?(it|that creature|target creature|this creature|~) can'?t be regenerated this turn(?:,? and if it would die this turn, exile it instead)?\.?$/i.exec(s))) {
      const self = /^(?:this creature|~)$/i.test(m[1]), dieEx = /exile it instead/i.test(s), who = self ? (srcPerm() ? [{ id: srcPerm().id, name: srcPerm().name }] : []) : perms();
      if (!who.length) continue; remDrop(s0);
      out.push({ covers: [s0], early: true, label: `${who.map(x => x.name).join(', ')} can't be regenerated this turn${dieEx ? ', and if it would die this turn, it is exiled instead' : ''}`, fn: () => {
        for (const x of who) { const f = findCard(x.id); if (!f || f.zone !== 'battlefield') continue; f.card.noRegenTurn = state.turn; if (dieEx && permZone(f.card) === 'creatures') f.card.dieExileTurn = state.turn; }
        log(`${src}: ${who.map(x => x.name).join(', ')} can't be regenerated this turn${dieEx ? '; if it would die this turn, it is exiled instead' : ''} (rule 701.19c)`); render(); } });
      continue; }
    if (/^(?:a creature|creatures) dealt damage this way can'?t be regenerated this turn\.?$/i.test(s)) { remDrop(s0);
      out.push({ covers: [s0], early: true, label: `A creature ${src} deals damage to can't be regenerated this turn`, fn: () => { addFx({ kind: 'noregen', until: 'eot', dealtBy: src, srcName: src, text: `A creature dealt damage by ${src} this turn can't be regenerated this turn` }); log(`${src}: a creature it deals damage to can't be regenerated this turn (rule 701.19c)`); } });
      continue; }
    // 509.1b: "Target creature can't be blocked this turn" (Rogue's Passage), "~ can't be blocked this turn": the practice opponent's blocker obeys it.
    if ((m = /^(target creature|it|that creature|~|this creature)(?: gets ([+-]\d+)\/([+-]\d+) until end of turn and)? can'?t be blocked this turn\.?$/i.exec(s))) {
      const self = /^(?:~|this creature)$/i.test(m[1]) || (/^(?:it|that creature)$/i.test(m[1]) && !perms().length && obj.otherId === undefined);
      const who = self ? (srcPerm() ? [{ id: srcPerm().id, name: srcPerm().name }] : []) : /^target/i.test(m[1]) ? perms() : obj.otherId !== undefined ? [{ id: obj.otherId, name: ((findCard(obj.otherId) || {}).card || {}).name || 'that creature' }] : perms();
      if (!who.length) continue; remDrop(s0); noteOut(/blocking is up to your opponent/i);
      const p = m[2] ? +m[2] : 0, tt = m[3] ? +m[3] : 0;
      out.push({ covers: [s0], label: `${who.map(x => x.name).join(', ')}${m[2] ? ` gets ${sgnN(p)}/${sgnN(tt)} until end of turn and` : ''} can't be blocked this turn`, fn: () => {
        for (const x of who) { const f = findCard(x.id); if (!f || f.zone !== 'battlefield') continue; if (m[2]) addTempPT(f.card.id, p, tt, { srcName: src }); addKwFx(f.card.id, "can't be blocked", { srcName: src }); }
        render(); } });
      continue; }
  }
}
