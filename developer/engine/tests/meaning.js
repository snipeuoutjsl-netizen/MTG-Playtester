// Does a card's reading say what its text says? These checks don't use the translator's grammar: they compare plain facts of the printed line
// (its numbers, "target", "may", "unless", "each opponent", "until end of turn" ...) with the actions the engine read from it, and look for
// readings that can't work (an X nobody set, "it" that nothing named). A doubt is reported, never fixed here.
const WORDS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fifteen: 15, twenty: 20 };
const SAID = ['said', 'say'];   // the card's own words, kept with a reading for the screen
const J = x => JSON.stringify(x);
const walk = (x, fn, key) => { if (x && typeof x === 'object') { if (fn(x, key) === false) return; for (const k of Object.keys(x)) if (!SAID.includes(k)) walk(x[k], fn, k); } };
const count = (s, re) => (s.match(re) || []).length;

// ---------- a reading that can't work ----------
function broken(E, face, a) {
  const out = [], specs = a.targets || [], ids = specs.map(t => t.id), used = new Set();
  walk([a.effect, a.ifCond, specs], x => { if (x.target) used.add(x.target); if (x.t === 'reflexive' || x.abilities || x.addAbilities) return false; });   // what a token or a granted ability does has targets of its own
  for (const t of used) if (!ids.includes(t)) out.push('uses a target it never chose (' + t + ')');
  for (const t of specs) if (!used.has(t.id) && !(t.notSame || []).length) out.push('chooses a target and does nothing with it');
  // X: the spell's own, one the text works out, or one chosen while paying
  const hasX = (face.cost || []).includes('X') || (face.abilities || []).some(b => b.additionalCost && /"x":true/.test(J(b.additionalCost))) || (a.cost && (J(a.cost).includes('"X"') || a.cost.loyalty === 'X')) || (a.trigger && a.trigger.on === 'enters' && a.trigger.self) || /"t":"(setX|payEnergyAny)"|"x":\{|"defineX"/.test(J(a.effect || '')) || /"t":"mayPay"[^}]*"X"|"mana":\[[^\]]*"X"/.test(J(a.effect || ''));
  if (!hasX && /"x":true|"X"/.test(J([a.effect || '', specs]))) out.push('uses X, but nothing says what X is');
  // what "it" and "them" point at must exist by then, and "if you do" needs an action that can say whether it happened
  const known = new Set(['copied', 'dashed', 'warped']);
  const steps = (list, outer) => {
    (list || []).forEach((s, i) => {
      if (!s || !s.t) return;
      const self = Object.assign({}, s); delete self.body; delete self.else; delete self.modes; delete self.ability; delete self.bind; delete self.and;
      walk(self, x => { if (x.abilities || x.addAbilities) return false; if (x.bound && typeof x.bound === 'string' && !known.has(x.bound) && !/^was_/.test(x.bound)) out.push('points at "' + x.bound + '" before anything made it'); });
      if ((s.t === 'if' && s.cond && s.cond.did) || (s.t === 'reflexive' && !s.cond)) {
        let p = i ? list[i - 1] : outer; while (p && (p.t === 'if') && p.body && p.body.length) p = p.body[p.body.length - 1];
        const okay = p && (p.setsDid || ['may', 'mayPay', 'mayPayEnergy', 'payEnergyAny', 'sacrificeChoose', 'removeCounters', 'exileFromYours'].includes(p.t)); if (!okay) out.push('"if you do" after ' + (p ? p.t : 'nothing') + ', which never says whether it happened');
      }
      if (s.bind) known.add(s.bind); if (s.as) known.add(s.as);
      for (const k of ['body', 'else', 'and']) if (Array.isArray(s[k])) steps(s[k], s); if (s.modes) s.modes.forEach(m => steps(m.body || m.effect || m, s)); if (s.ability && s.ability.effect) steps(s.ability.effect, s);
    });
  };
  steps(a.effect);
  walk(a, x => { for (const k of Object.keys(x)) if (x[k] === undefined || (typeof x[k] === 'number' && isNaN(x[k]))) out.push('has an empty value (' + k + ')'); });
  return out;
}

// ---------- the text against the reading ----------
// [what the line says, what the reading must hold]. `line` has no reminder text; r is the reading as text.
const FACTS = [
  [/\buntil end of turn\b/, /"eot"|"repeat":"eot"|endOfTurn|"rider"/, 'until end of turn'],
  [/\buntil your next turn\b/, /yourNextTurn/, 'until your next turn'],
  [/\bunless\b/, /"unless|"t":"unless"|cantUnless|"not"|"else"|exceptMana|"instead|"or"|orOne/i, 'unless'],
  [/\beach opponent\b/, /each opponent|"opponents":true|"opponent"|sorceryOnlyOpponents|opponent/i, 'each opponent'],
  [/\beach player\b/, /each player|onePerTurn|spellsPerTurn|"rule|cast(Limit|Max)|oneSpell/i, 'each player'],
  [/\beach other\b|\bother\b|\banother\b/, /"other":true|"notSame"|notSupertypes|"not"|"others"|byOther|different|castThisTurn|firstSpell|"cast"|otherSpells|addTypes|addSubtypes|perOther|"plus":|eachOther|spellsCast/i, 'other / another'],
  [/\bopponent controls\b|\bopponents control\b|\byou don.t control\b/, /"controller":"opponent"|"controllerIs"|"byOpponent"|yourCreatureTargeted/, 'an opponent controls'],
  [/\byou control\b/, /"controller":"you"|"yours":true|"youControl"|"onYourPermanent"|yourCreatureTargeted|"yourPermanents"|tapOther|"control"|"sacrifice|lands?You|devotion|"count|"ifControl|commander/i, 'you control'],
  [/\bdestroy\b/, /"t":"destroy"|destroy/i, 'destroy'], [/\bexile\b/, /exile|"warp|"impulse|adventure/i, 'exile'], [/\bsacrifice\b/, /sacrifice/i, 'sacrifice'],
  [/\bdraws? (a card|\w+ cards)\b/, /"t":"draw"|draw/i, 'draw'], [/\bdiscards?\b/, /discard/i, 'discard'], [/\bdamage\b/, /damage|"t":"fight"|noPrevent|divided|lifelink/i, 'damage'],
  [/\bgains? (\w+|\d+) life\b/, /gainLife|gained/i, 'gain life'], [/\bloses? (\w+|\d+) life\b/, /loseLife/i, 'lose life'], [/\bpay \d+ life\b/, /"life"|unlessPayLife|payLife/i, 'pay life'],
  [/\bcan.t be blocked\b|\bcan.t block\b|\bcan.t attack\b/, /cant|unblock/i, 'can\'t block / attack'], [/\bcan.t be countered\b/, /cantBeCountered|uncounter|nextSpell/i, 'can\'t be countered'],
  [/\bonly once each turn\b|\bonly once\b/, /once|perTurn/i, 'only once'], [/\bactivate only as a sorcery\b/, /"sorcery":true/, 'only as a sorcery'],
  [/\benters? tapped\b|\bbattlefield tapped\b/, /"tapped":true|entersTapped/, 'enters tapped'], [/\buntap\b/, /untap/i, 'untap'], [/(^|[^{])\btap (target|up|all|another|an|a|two)\b/, /"tap"|tapOther|tapAll/i, 'tap'],
  [/\b\+1\/\+1 counters?\b/, /\+1\/\+1/, '+1/+1 counter'], [/-1\/-1 counters?\b/, /-1\/-1/, '-1/-1 counter'],
  [/\bbasic land/, /basic/i, 'basic'], [/\blegendary\b/, /legendary/i, 'legendary'], [/\bnonland\b/, /"notTypes":\[[^\]]*"land"/, 'nonland'], [/\bnoncreature\b/, /"notTypes":\[[^\]]*"creature"/, 'noncreature'], [/\bnontoken\b/, /nontoken|"isToken":false|notToken|cardsOnly/i, 'nontoken'], [/\bnonbasic\b/, /nonbasic|notSupertypes/i, 'nonbasic'],
  [/\btoken\b/, /token/i, 'token'], [/\battacking\b/, /attacking/i, 'attacking'], [/\bblocking\b/, /blocking/i, 'blocking'], [/\bcombat damage\b/, /combat/i, 'combat damage'],
  [/\bat random\b/, /random/i, 'at random'], [/\bwithout paying its mana cost\b/, /free|alt(Cost|ernative)|"mana":\[\]|"commander/i, 'without paying'], [/\bx can.t be 0\b/, /xMin|minX/i, 'X can\'t be 0'],
  [/\bfrom your graveyard\b|\bin your graveyard\b/, /graveyard|exileSelf/i, 'your graveyard'], [/\byour hand\b/, /hand/i, 'your hand'], [/\bscry\b/, /scry/, 'scry'], [/\bsurveil\b/, /surveil/, 'surveil'], [/\bmills?\b/, /mill/, 'mill'], [/\breveal/, /reveal|search|show/i, 'reveal'],
  [/\bcopy\b|\bcopies\b/, /cop(y|ies)/i, 'copy'], [/\bequipped creature\b/, /equipped|attachedTo|"attached"/i, 'equipped creature'], [/\benchanted (creature|permanent|land|artifact)\b/, /enchanted|attachedTo|"attached"/i, 'enchanted']
];
// What the reading's own names stand for, in the words a card uses
const GLOSS = [[/livingDeath/, 'each player creature graveyard exile'], [/eachHitsController/, '"t":"damage" controller'], [/winOnEmptyDraw/, '"t":"draw","n":1 "t":"win"'], [/"differentNames"/, '"controller":"you"'], [/foesEnterTriggers/, '"controller":"opponent"'], [/"t":"unless","payer":("defendingPlayer"|"eventPlayer"|\{)/, '"optional"'], [/"inCombat":true/, 'attacking blocking'], [/playerOrPlaneswalker/, 'planeswalker'], [/"yard":|"yardMin":/, 'graveyard'], [/landTypesAmong/, 'basic land'], [/"extraLands"/, 'land'], [/opponentControls(More)?"/, '"controller":"opponent"'], [/totalPowerMin":(\d+)/, '"powerMin":$1 "yours":true'],
  [/"t":"retarget"/, '"optionalTargets"'], [/"t":"modal"[^]*"instead":/, '"optionalModes"'], [/untapInOthers/, '"other":true each opponent'], [/attackTax|manaBonus/, '"unless" "tap" cant "yours":true'], [/othersEnterTapped/, 'entersTapped'], [/blockedOnlyBy|"name":"(shadow|horsemanship|fear|intimidate|skulk)"/, 'cant'], [/"on":"dealsDamage"[^}]*"combat":true/, 'dealsCombatDamage'], [/bounceChoose|returnGroup|returnSelf/, 'bounce "hand" "yours":true'], [/"t":"returnChoose"/, 'graveyard'], [/splitFound/, '"hand"'], [/"t":"(bounce|returnChoose)"/, '"hand"'], [/"sacrificed"/, 'creature artifact'], [/"addSubtypes":\["(\w+)"\]/, '$1']];
const gloss = r => { let more = ''; for (const [re, words] of GLOSS) { const m = re.exec(r); if (m) more += ' ' + words.replace('$1', m[1]); } const tax = /"attackTax":\{"n":(\d+)/.exec(r); return r + more + (tax ? ' "' + tax[1] + '"' : ''); };
const TYPES = ['artifact', 'creature', 'enchantment', 'land', 'planeswalker', 'instant', 'sorcery', 'battle'];

function lineProblems(face, a, line) {
  const r = gloss(J(a, (k, v) => (SAID.includes(k) ? undefined : v))), out = [];
  const t = ' ' + line.toLowerCase().replace(/’/g, '\'').replace(/each other player/g, 'each opponent').replace(/that land's controller/g, 'its controller').replace(/in addition to (its|their) other (land |creature )?types?( and colors)?|unless they're mana abilities|costs? (\{[^}]*\})+ (less|more)|and the other|cast another spell|if you would draw a card while your library has no cards in it|deals \d+ damage to its controller|it's still a land/g, ' ') + ' ';

  for (const [says, holds, what] of FACTS) if (says.test(t) && !holds.test(r)) out.push('"' + what + '" is not in the reading');
  // the other way round: something read that the text never says
  if (/"duration":"eot"/.test(r) && !/this turn|end of turn/.test(t) && a.kind !== 'keyword') out.push('lasts until end of turn, but the text doesn\'t say so');
  if (/"t":"may"/.test(r) && !/\bmay\b/.test(t)) out.push('optional, but the text has no "may"');
  if (/"optional":true/.test(r) && !/partner with/.test(t) && !/\bmay\b|\bup to\b/.test(t)) out.push('optional, but the text has no "may"');
  const mays = count(t, /\byou may\b|\bplayer may\b|\bcontroller may\b|\bopponent may\b/g); if (mays && !/may|optional|"min":0|permitCast|unlessPayLife|castFree|"upTo"|entersAsCopy|playerEffect|"alt|any/i.test(r)) out.push('"may" is not in the reading');
  // targets: one choice for each "target" (a list such as "target artifact or enchantment" is one)
  let specs = 0; walk(a, (x, k) => { if (x.abilities || x.addAbilities || k === 'ability' && x.kind !== 'triggered') return false; if (Array.isArray(x) && k === 'targets') specs += x.length; });
  const says = count(t.replace(/becomes? the targets?( of)?|(if it|that) targets?|targets only|new targets|with a single target|the targets?( of)?|"[^"]*"/g, ' '), /\btargets?\b|\bearthbend\b/g);
  if (a.kind !== 'keyword' && a.kind !== 'static' && !/equip|token \(|partner with/.test(t) && says !== specs) out.push('the text has ' + says + ' target(s), the reading ' + specs);
  if (/\btarget\b[^•]*\b(another|other) target\b/.test(t.replace(/"[^"]*"/g, ' ')) && !r.includes('"notSame"')) out.push('"another target" may be the same one');   // 115.3
  if (a.mana && (/library|\bdraws? /.test(t.replace(/at the beginning.*$/, ' ').replace(/draw a card at/, ' ')) && !/next turn's upkeep/.test(t))) out.push('a mana ability that moves a card to or from a library');   // 605.1a
  // every number in the text
  const nums = []; walk(a, x => { for (const v of Object.values(x)) if (typeof v === 'number') nums.push(Math.abs(v)); else if (typeof v === 'string' && /^\d+$/.test(v)) nums.push(+v); });
  const body = t.replace(/\{[^}]*\}/g, ' ').replace(/[+\-−]?\d+\/[+\-−]?\d+/g, m => { for (const n of m.match(/\d+/g)) if (+n && !nums.includes(+n) && !r.includes(m.replace('−', '-'))) out.push('the number ' + m + ' is not in the reading'); return ' '; });
  for (const m of body.matchAll(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fifteen|twenty)\b/g)) { const n = WORDS[m[1]] || +m[1]; if (n > 1 && !nums.includes(n) && !nums.includes(n - 1) && !r.includes('"' + n + '"')) out.push('the number ' + n + ' is not in the reading'); }
  // mana symbols in the text
  const syms = [...t.matchAll(/\{([^}]+)\}/g)].map(m => m[1].toUpperCase()).filter(s => !['T', 'Q', 'E', 'CHAOS'].includes(s)); for (const s of new Set(syms)) if (!r.includes('"' + s + '"')) out.push('the symbol {' + s + '} is not in the reading');
  // card types the text names
  for (const ty of TYPES) if (new RegExp('\\b' + ty + 's?\\b').test(t.replace(/\bthis (creature|artifact|enchantment|land|planeswalker|battle|instant|sorcery)\b|\bas a sorcery\b|\bas an instant\b|\bequipped creature\b|\benchanted (creature|land|artifact)\b|landfall/g, ' ')) && !r.includes(ty)) out.push('"' + ty + '" is not in the reading');
  return out;
}

// ---------- exact amounts, costs, moments and names ----------
const COLOR = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }, N = '(\\d+|x|an?|one|two|three|four|five|six|seven|eight|nine|ten)';
const KEYWORDS = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'defender', 'flash', 'shroud', 'prowess', 'infect', 'wither', 'persist', 'undying', 'exalted', 'fear', 'intimidate'];
const all = (x, pick) => { const out = []; walk(x, y => { const v = pick(y); if (v !== undefined) out.push(v); }); return out; };
function exact(E, face, a, line) {
  // a keyword with a cost, read as the ability it stands for: only its cost is in the line
  const kw = /^\s*(equip|(?:\w+ ?)?cycling|mobilize)\b[^{\d]*((?:\{[^}]+\})*)/i.exec(line);
  if (kw && !line.includes(':')) { const want = [...kw[2].matchAll(/\{([^}]+)\}/g)].map(m => m[1].toUpperCase()).sort().join(), read = ((a.cost && a.cost.mana) || []).slice().sort().join(); return want === read || !a.cost ? [] : ['costs ' + want + ', read as ' + read]; }
  const out = [], r = gloss(J(a, (k, v) => (SAID.includes(k) ? undefined : v))), own = String(face.name || '').toLowerCase().replace(/’/g, '\'');
  let t = ' ' + line.toLowerCase().replace(/’/g, '\'') + ' '; if (own) t = t.split(own).join('~').split(own.split(',')[0]).join('~');
  const bare = t.replace(/"[^"]*"/g, ' ').replace(/if you would draw a card while your library has no cards in it|deals \d+ damage to its controller/g, ' '), num = w => (w === 'x' ? 'x' : WORDS[w] || +w);
  const amounts = kinds => all(a, y => (kinds.includes(y.t) ? (typeof y.n === 'object' && y.n ? (y.n.x ? 'x' : 'some') : y.n == null ? 1 : y.n) : undefined));
  const same = (re, kinds, what) => { const got = amounts(kinds); for (const m of does.matchAll(re)) { const n = num(m[1]); if (!got.includes(n) && !got.includes('some') && !(n === 'x' && got.length)) out.push(what + ' ' + m[1] + ': the reading has ' + (got.join(', ') || 'none')); } };
  const does = bare.replace(/^[^,]*\bwhen(ever)?\b[^,]*,/, ' ');   // what it does, without the moment it triggers
  same(new RegExp('\\bdraws? ' + N + ' cards?\\b', 'g'), ['draw'], 'draw'); same(new RegExp('\\bdeals? ' + N + ' damage\\b', 'g'), ['damage'], 'damage'); same(new RegExp('\\bgains? ' + N + ' life\\b', 'g'), ['gainLife'], 'gain life');
  same(new RegExp('\\bloses? ' + N + ' life\\b', 'g'), ['loseLife'], 'lose life'); same(new RegExp('\\bscry ' + N + '\\b', 'g'), ['scry'], 'scry'); same(new RegExp('\\bsurveil ' + N + '\\b', 'g'), ['surveil'], 'surveil'); same(new RegExp('\\bmills? ' + N + ' cards?\\b', 'g'), ['mill'], 'mill');
  same(new RegExp('(?:^|[^b])\\bcreates? ' + N + ' (?:tapped |[\\dx]+/[\\dx]+ )', 'g'), ['createToken', 'createCopyToken'], 'create');
  // changes to power and toughness: "+2/-1"
  const mods = all(a, y => (Array.isArray(y.mod) ? y.mod.join('/') : undefined)); for (const m of bare.matchAll(/\bgets? ([+-−]\d+)\/([+-−]\d+)/g)) { const v = [m[1], m[2]].map(z => +z.replace('−', '-') + 0).join('/'); if (!mods.includes(v)) out.push('gets ' + m[1] + '/' + m[2] + ': the reading has ' + (mods.join(' ') || 'none')); }
  // its cost
  if (a.kind === 'activated' && a.cost && t.includes(':')) {
    const c = t.slice(0, t.indexOf(':')).replace(/^.*—/, ''), mana = [...c.matchAll(/\{([^}]+)\}/g)].map(m => m[1].toUpperCase()).filter(z => !['T', 'Q', 'E'].includes(z)).sort().join(), read = (a.cost.mana || []).slice().sort().join();
    if (mana !== read && !/pay/.test(c)) out.push('costs ' + (mana || 'no mana') + ', read as ' + (read || 'no mana')); if (/\{t\}/.test(c) !== !!a.cost.tap) out.push('{T} in its cost doesn\'t match');
    for (const [re, k] of [[/\bsacrifice (this|~)/, 'sacrificeSelf'], [/\bsacrifice (an?|another|two|three)\b/, 'sacrifice'], [/\bdiscard (this|~)/, 'discardSelf'], [/\bdiscard (an?|two)\b/, 'discard'], [/\bpay \d+ life/, 'life'], [/\btap an(other)? untapped/, 'tapOther'], [/\bremove\b/, 'removeCounters'], [/\bexile\b/, 'exile'], [/\breturn\b/, 'return'], [/\breveal\b/, 'reveal'], [/\buntap\b/, 'untap']]) if (re.test(c.replace(/tap an(other)? untapped/, m => m.replace('untapped', ''))) && !Object.keys(a.cost).some(z => z.startsWith(k) && a.cost[z])) if (!(k === 'tapOther' && a.cost.tapOther)) out.push('its cost says "' + (re.exec(c) || [k])[0] + '"');
  }
  // when it triggers
  if (a.kind === 'triggered' && a.trigger && a.trigger.on !== 'chapter') {
    const h = bare.replace(/ choose (one|two|up to|any)\b.*$/, ',').replace(/^[^,]*?—\s*/, ' ').split(',')[0], tr = gloss(J(a.trigger));
    for (const [re, holds] of [[/\benters?\b/, /enters/], [/\bdies?\b/, /dies/], [/\bleaves the battlefield\b/, /leaves/], [/\battacks?\b/, /attack/i], [/\bblocks\b/, /block/i], [/\bupkeep\b/, /upkeep/], [/\bend step\b/, /"end"/], [/\bdraw step\b/, /"draw"/], [/\bcombat damage\b/, /ombatDamage/], [/\bdealt damage\b/, /amage/], [/\bcasts?\b/, /"cast"/], [/\bdraws?\b/, /draw/], [/\bdiscards?\b/, /discard/i], [/\bsacrifices?\b/, /sacrific/], [/\byour (upkeep|end step|draw step)\b/, /"whose":"you"/], [/\bbeginning of combat on your turn\b/, /"whose":"you"/], [/\beach opponent's\b/, /"whose":"opponent"/], [/\ban opponent\b|\bopponents?\b/, /pponent|searches|yourCreatureTargeted/], [/\bfirst time each turn\b/, /irst|once/], [/\bfrom (a|your) graveyard\b/, /graveyard/], [/\bto a player\b/, /"player"|playerOrPlaneswalker/], [/\bone or more\b/, /"batch"|youAttack|countersPut/], [/\banother\b/, /"other":true/]]) if (re.test(h) && !holds.test(tr)) out.push('triggers on "' + re.exec(h)[0].trim() + '", read as ' + tr.slice(0, 120));
    if (/\beach (upkeep|end step)\b/.test(h) && a.trigger.whose) out.push('triggers in every player\'s turn, read as one player\'s');
    if (/^\s*when(ever)? (this|~)/.test(h) && !/\bor\b|deals|\bcast\b/.test(h) && !/"self":true/.test(tr) && /enters|dies|attacks/.test(h)) out.push('triggers for this card only, read as ' + tr.slice(0, 120));
  }
  // who does it
  for (const m of bare.matchAll(/\b(each opponent|each player|target opponent|target player|that player|its controller) (draws?|discards?|loses|sacrifices|mills?|gains)\b/g)) { const who = { 'each opponent': /each opponent/, 'each player': /each player/, 'target opponent': /"opponent":true/, 'target player': /"kind":"player"/, 'that player': /eventPlayer|activePlayer|controllerOf|ownerOf|"target"|eachPlayer|"bound"/, 'its controller': /controllerOf|byController/ }[m[1]]; if (!who.test(r)) out.push('"' + m[1] + ' ' + m[2] + '" is not in the reading'); }
  // "up to two target ...", "with power 3 or less", "with mana value 3 or less"
  const lims = all(a, y => (Array.isArray(y.targets) ? y.targets.map(z => z.min + '-' + (typeof z.max === 'object' ? (z.max.opponents ? 1 : 'x') : z.max)).join() : undefined)).join(); for (const m of bare.matchAll(new RegExp('\\bup to ' + N + ' (?:other )?target', 'g'))) if (!lims.includes('0-' + num(m[1]))) out.push('up to ' + m[1] + ' target: the reading has ' + lims);
  for (const m of bare.matchAll(/\b(power|toughness|mana value) (\d+) or (less|greater)\b/g)) { const k = { power: 'power', toughness: 'toughness', 'mana value': 'manaValue' }[m[1]] + (m[3] === 'less' ? 'Max' : 'Min'); if (!/total mana value/.test(bare) && !new RegExp('"' + k + '":' + m[2] + '\\b').test(r) && !(new RegExp(k.slice(0, -3)).test(r) && new RegExp('"(max|min|le|ge|n)":(\\[[^\\]]*)?' + m[2]).test(r))) out.push('"' + m[0] + '" is not in the reading'); }
  // ---- and nothing is read that the line doesn't say
  const wordy = t + (/afterlife/.test(t) ? ' create token dies' : '') + (/annihilator/.test(t) ? ' attacks sacrifices' : '') + (/^(flashback|lifelink|vigilance|fear)$/i.test(face.name) ? own : ''), says = (re, what) => { if (!re.test(wordy)) out.push(what + ' is read, but not in the text'); };
  const groups = []; walk(a, (x, k) => { if (x.t === 'createToken' || x.t === 'createCopyToken' || k === 'token' || x.setTypes || x.addTypes || x.spells) return false; if (!x.t && !x.on) groups.push(x); });
  for (const g of groups) for (const k of ['types', 'anyType', 'notTypes']) if (Array.isArray(g[k])) for (const ty of g[k]) if (typeof ty === 'string') says(ty === 'creature' ? /creature|attack|block|equip|crew|warrior|~|fight|ninja|token|permanent/ : ty === 'land' ? /land|earthbend|permanent|plains|island|swamp|mountain|forest|desert|gate/ : ty === 'instant' || ty === 'sorcery' ? /instant|sorcer/ : ty === 'enchantment' ? /enchantment|permanent|bargain|aura|saga/ : ty === 'artifact' ? /artifact|permanent|bargain|equipment|vehicle|treasure|food|clue/ : new RegExp(ty + '|permanent'), 'the type ' + ty);
  walk(a, (x, k) => { if (k === 'token' && /afterlife/.test(t)) return false; if (x.kind === 'keyword' && x.name && !x.abilities) says(x.name === 'landwalk' ? new RegExp(String(x.landType || '') + 'walk', 'i') : new RegExp(x.name.replace(/[^a-z]/gi, '.*'), 'i'), 'the keyword ' + x.name); });
  walk(a, (x, k) => { if (k === 'token') return false; if (Array.isArray(x.mana) && !(x.kind === 'activated' && x.intrinsic)) for (const m of new Set(x.mana)) if (typeof m === 'string' && !/^\d+$/.test(m)) says(new RegExp('\\{' + m.replace('/', '\\/') + '\\}|treasure|any color', 'i'), 'the mana {' + m + '}'); });
  const has = k => a.effect ? (() => { const l = []; walk(a.effect, (y, key) => { if (key === 'token' || y.abilities) return false; if (y.t === k) l.push(y); }); return l; })() : [], ACTS = { destroy: /destroy/, exile: /exile/, bounce: /return/, counter: /counter/, tap: /\btaps?\b/, untap: /untap/, sacrifice: /sacrifice/, draw: /draw/, scry: /scr(y|ies)/, surveil: /surveil/, mill: /mill/, gainLife: /gain|life/, loseLife: /lose|life/, damage: /damage/, may: /may/, copySpell: /copy|replicate/, transform: /transform/, discardChoose: /discard/, sacrificeChoose: /sacrifice/, createToken: /create|token|investigate/ };
  for (const k in ACTS) if (has(k).length) says(ACTS[k], 'the action ' + k);
  if (/\breturns?\b[^.]*\bhands?\b/.test(bare) && !/bounce|toHand|"hand"|commanderToHand|returnTotal/.test(r)) out.push('"return to hand" is not in the reading');
  // who draws, discards, gains, loses, mills: "you" for the plain verb, someone else for "draws", "loses" ...
  const PLAIN = '(?:^|[.,:•—\\n]|\\byou|\\bthen|\\band|\\bmay|\\bto|\\d\\)|\\+ \\{[^}]*\\} —)\\s*';
  for (const [k, verb, what] of [['draw', 'draw', '(?:a|an|\\w+|that many)(?: additional)? cards?|cards'], ['gainLife', 'gain', '\\w+ life|life'], ['loseLife', 'lose', '\\w+ life|life|half'], ['mill', 'mill', '\\w+ cards?|cards|half|that']]) {
    const st = has(k); if (!st.length || /"[^"]*"/.test(t)) continue; const you = new RegExp(PLAIN + verb + ' (?:' + what + ')').test(does.trim()), they = new RegExp('\\b' + verb + 's (?:' + what + ')').test(does);
    const mine = st.some(y => y.who == null || y.who === 'you'), theirs = st.some(y => y.who != null && y.who !== 'you');
    if (mine && !you && they) out.push('someone else ' + verb + 's, read as you'); if (theirs && !they && you && !/player|opponent|controller/.test(does)) out.push('you ' + verb + ', read as someone else'); if (you && !mine && !/may|have/.test(does)) out.push('you ' + verb + ', not in the reading');
  }
  // every "you may" is a choice in the reading, every "you control" / "an opponent controls" a limit in it
  const mays = count(bare, /\b(you|player|opponent|controller|they|owner) may\b/g), choices = count(r, /"t":"(may|mayPay\w*|permitCast|castFree|payEnergyAny|playerEffect|ruleEffect)"|"optional":true|"min":0|unlessPayLife|entersAsCopy|"alt\w*"|"optional\w*"|"pick\w*"|"upTo"|"rest"|"any\w*Cast\w*"|"from":"(looked|exiled)"|"newTargets"|"chooseNew\w*"|"found"|"static"|"times"/g);
  if (mays > choices) out.push(mays + ' "may", ' + choices + ' choices in the reading');
  const yours = count(bare, /\byou control(led)?\b/g), theirs2 = count(bare, /\b(an|your|each|target)? ?opponents? controls?\b|\byou don't control\b/g), cy = count(r, /"controller":"you"/g), co = count(r, /"controller":"opponent"|"byOpponent":true|"controllerIs"|"opponents":true/g);
  if (/each opponent/.test(r) && !/opponent|each other player/.test(t)) out.push('"each opponent" is read, but not in the text');
  if (cy && !yours && !/\byour?\b|token|affinity|earthbend/.test(t)) out.push('"you control" is read, but not in the text'); if (co && !/opponent|don't control|\bward\b|each player|that player|its controller|target player/.test(t)) out.push('"an opponent controls" is read, but not in the text');
  if (yours && !cy && !/tapOther|"control"|sacrifice|devotion|yours|onYourPermanent|yourCreature|commander|domain|earthbend|enteredUnder|discard|bounceChoose|returnGroup|untapInOthers|totalPower/i.test(r)) out.push('"you control" is not in the reading');
  if (yours > cy + 2 * count(r, /yourCreatureTargeted/g) + count(r, /tapOther|"yours"|"control"|devotion|onYourPermanent|yourCreatureTargeted|commander|"sacrifice\w*"|domain|youControl|bounceChoose|returnGroup|totalPowerMin|"attackTax"/gi)) out.push(yours + ' "you control", ' + cy + ' in the reading');
  if (theirs2 && theirs2 > co + count(r, /yourCreatureTargeted|opponent/g)) out.push('"opponent controls" is not in the reading');
  // counters put on
  same(new RegExp('\\bputs? ' + N + ' (?:additional )?(?:[+-]\\d\\/[+-]\\d|\\w+) counters?', 'g'), ['putCounters', 'amass', 'adapt', 'earthbend', 'moveCounters'], 'counters');
  // keywords, colors and creature types it names
  for (const k of KEYWORDS) if (new RegExp('\\b' + k + '\\b').test(t.replace(/~|as though (it|they) had flash/g, ' ')) && !r.includes(k) && !(k === 'flash' && /flash|anyTime|instantSpeed/i.test(r))) out.push('"' + k + '" is not in the reading');
  for (const c in COLOR) if (new RegExp('\\b(non)?' + c + '\\b').test(t.replace(/~/g, ' ')) && !new RegExp('"' + COLOR[c] + '"').test(r)) out.push('"' + c + '" is not in the reading');
  for (const m of line.replace(/"[^"]*"/g, ' ').matchAll(/(?<=[a-z,•}] |non-)([A-Z][a-z’]+?)(s?)\b/g)) { const T = m[1]; if (own.includes(T.toLowerCase())) continue; const ty = [T, T + 's'].find(z => E.SUBTYPE_SETS.creature.includes(z) || E.LAND_TYPES.includes(z) || E.SUBTYPE_SETS.artifact.includes(z) || E.SUBTYPE_SETS.enchantment.includes(z)); if (ty && !r.includes('"' + ty) && !/copy/.test(r)) out.push('the type ' + ty + ' is not in the reading'); }
  return out;
}

const esc = x => String(x).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
exports.problems = (E, card, def) => {
  const out = [];
  def.faces.forEach((face, i) => {
    // (a double-faced token's faces and a card's own face carry their text in card_faces)
    const text = String((card.card_faces && card.card_faces[i] ? card.card_faces[i].oracle_text : card.oracle_text) || '').replace(/\([^)]*\)/g, ' ');
    const plain = l => { let x = l.toLowerCase().replace(/’/g, '\''); for (const n of [face.name, String(face.name || '').split(',')[0]]) if (n) x = x.split(n.toLowerCase().replace(/’/g, '\'')).join('~'); return x.replace(/\bthis (creature|artifact|enchantment|land|planeswalker|battle|spell|card|saga|aura|equipment|vehicle|permanent|token|class|case)\b/g, '~').replace(/\s+/g, ' ').trim(); };
    const abs = face.abilities || [], other = new Set(abs.filter(a => a.kind !== 'spell' && a.said).map(a => plain(String(a.said).replace(/\([^)]*\)/g, ' '))));
    for (const a of abs) {
      out.push(...broken(E, face, a)); if (a.kind === 'keyword' || ['ward', 'crew', 'annihilator', 'afterlife', 'changeling'].includes(a.name) || /^partner with/i.test(a.said || '')) continue;
      const modal = []; walk(a.effect, x => { if (x.t === 'modal' && x.say) modal.push(...x.say.map(m => m.replace(/^[A-Z][^—."{}•]*—\s/, ''))); });
      let line = a.kind === 'spell' ? text.split('\n').filter(l => l.trim() && !other.has(plain(l))).join('\n') : a.said ? String(a.said) + ' ' + modal.join(' ') : ''; if (!line) continue;
      line = line.replace(/\([^)]*\)/g, ' '); 
      line = line.split('\n').map(l => l.replace(/(^|[•}] )[A-Z][^—.,"{}•]*—\s/g, '$1')).join('\n').replace(/• [A-Z][^—."{}•]*—\s/g, '• ').replace(new RegExp(esc(face.name) + '|' + esc(String(face.name).split(',')[0]), 'g'), '~');   // no ability words, and "~" for its name
      if (/dampLands|cagedCreatures/.test(J(a))) continue;   // one fixed sentence, read whole
      out.push(...lineProblems(face, a, line), ...exact(E, face, a, line));
    }
  });
  return [...new Set(out)];
};
