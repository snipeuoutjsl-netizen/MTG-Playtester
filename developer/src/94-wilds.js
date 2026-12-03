// ---- v0.99.128 The Wilds: a small turn-based card game past the east gate of Alexandria Town (src/93-town.js). It is a light side game with rules
// of its own, NOT the rules engine:
//  - v0.99.132 an open world (src/95-wilds-world.js): five lands, one for each colour, round the Crossroads. Wild ground can start a fight with the
//    land's real Magic creatures (drawn here as original pixel sprites), each land has a dungeon with guards, a chest and a boss, and with all five
//    bosses' emblems the shrine at the Crossroads calls the Spirit Dragon. (Before, a trail of seven stops.)
//  - A duel: you start at 20 life with 5 cards and 1 mana. Each later turn your mana grows by 1 (up to 10) and refills, and you draw a card; drawing
//    from an empty library loses. A card costs its mana value in any colours; lands are not used.
//  - Your turn: cast creatures, sorceries and instants, and send each ready creature to fight one enemy: both deal damage at once (first strike first;
//    a flyer fighting an enemy without flying or reach takes none back). Then every enemy without defender attacks you: block with untapped creatures
//    (flying, reach and menace work as in Magic), cast instants and flash creatures, and the rest hits you (trample carries over).
//  - Damage on enemies stays until they fall (their HP); damage on your creatures and "until end of turn" effects end at the end of each turn.
//  - Only cards whose whole rules text the Wilds reads are used (wildsRead): the keywords below, damage, destroy/exile, +N/+N, life, draw,
//    +1/+1 counters, tokens, "When this creature enters, ..." and "{T}: Add ...". Anything else is left out, with the reason shown.
//  - v0.99.129 The Wilds has its own cards, apart from your decks and the Archive: you start with the starter deck's cards and buy more for coins at
//    the Card Shop in town (WILDS_SHOP, up to 4 of each); your Wilds deck is built from them. The duel is a side view: the enemies on the left, your
//    creatures in front of you, and you on the right.
const WILDS_KEY = 'mtgpt.wilds', WILDS_MIN_DECK = 15;
const WILDS_KW = ['flying', 'reach', 'first strike', 'double strike', 'deathtouch', 'lifelink', 'trample', 'vigilance', 'haste', 'defender', 'menace', 'flash'];
// The creatures met in the Wilds with their real power, toughness, keywords, type line and colours (the rules suite checks them against the card
// data), so the Wilds works before any card data is loaded.
const WILDS_FOES = {
  'Grizzly Bears': { p: 2, t: 2, kw: [], ty: 'Creature — Bear', col: ['G'] },
  'Giant Spider': { p: 2, t: 4, kw: ['reach'], ty: 'Creature — Spider', col: ['G'] },
  'Centaur Courser': { p: 3, t: 3, kw: [], ty: 'Creature — Centaur Warrior', col: ['G'] },
  'Kalonian Tusker': { p: 3, t: 3, kw: [], ty: 'Creature — Beast', col: ['G'] },
  'Colossal Dreadmaw': { p: 6, t: 6, kw: ['trample'], ty: 'Creature — Dinosaur', col: ['G'] },
  'Raging Goblin': { p: 1, t: 1, kw: ['haste'], ty: 'Creature — Goblin Berserker', col: ['R'] },
  'Goblin Trailblazer': { p: 2, t: 1, kw: ['menace'], ty: 'Creature — Goblin Pirate', col: ['R'] },
  'Gray Ogre': { p: 2, t: 2, kw: [], ty: 'Creature — Ogre', col: ['R'] },
  'Boggart Brute': { p: 3, t: 2, kw: ['menace'], ty: 'Creature — Goblin Warrior', col: ['R'] },
  'Hill Giant': { p: 3, t: 3, kw: [], ty: 'Creature — Giant', col: ['R'] },
  'Lightning Elemental': { p: 4, t: 1, kw: ['haste'], ty: 'Creature — Elemental', col: ['R'] },
  'Spike Jester': { p: 3, t: 1, kw: ['haste'], ty: 'Creature — Goblin Warrior', col: ['B', 'R'] },
  'Volcanic Dragon': { p: 4, t: 4, kw: ['flying', 'haste'], ty: 'Creature — Dragon', col: ['R'] },
  'Savannah Lions': { p: 2, t: 1, kw: [], ty: 'Creature — Cat', col: ['W'] },
  'Elite Vanguard': { p: 2, t: 1, kw: [], ty: 'Creature — Human Soldier', col: ['W'] },
  'Glory Seeker': { p: 2, t: 2, kw: [], ty: 'Creature — Human Soldier', col: ['W'] },
  'Tundra Wolves': { p: 1, t: 1, kw: ['first strike'], ty: 'Creature — Wolf', col: ['W'] },
  'Youthful Knight': { p: 2, t: 1, kw: ['first strike'], ty: 'Creature — Human Knight', col: ['W'] },
  'Mesa Unicorn': { p: 2, t: 2, kw: ['lifelink'], ty: 'Creature — Unicorn', col: ['W'] },
  'Knight of Meadowgrain': { p: 2, t: 2, kw: ['first strike', 'lifelink'], ty: 'Creature — Kithkin Knight', col: ['W'] },
  'Serra Angel': { p: 4, t: 4, kw: ['flying', 'vigilance'], ty: 'Creature — Angel', col: ['W'] },
  'Walking Corpse': { p: 2, t: 2, kw: [], ty: 'Creature — Zombie', col: ['B'] },
  'Gutter Skulk': { p: 2, t: 2, kw: [], ty: 'Creature — Zombie Rat', col: ['B'] },
  'Bog Imp': { p: 1, t: 1, kw: ['flying'], ty: 'Creature — Imp', col: ['B'] },
  'Child of Night': { p: 2, t: 1, kw: ['lifelink'], ty: 'Creature — Vampire', col: ['B'] },
  'Typhoid Rats': { p: 1, t: 1, kw: ['deathtouch'], ty: 'Creature — Rat', col: ['B'] },
  'Deathgaze Cockatrice': { p: 2, t: 2, kw: ['flying', 'deathtouch'], ty: 'Creature — Cockatrice', col: ['B'] },
  'Vampire Nighthawk': { p: 2, t: 3, kw: ['flying', 'deathtouch', 'lifelink'], ty: 'Creature — Vampire Shaman', col: ['B'] },
  'Coral Merfolk': { p: 2, t: 1, kw: [], ty: 'Creature — Merfolk', col: ['U'] },
  'Storm Crow': { p: 1, t: 2, kw: ['flying'], ty: 'Creature — Bird', col: ['U'] },
  'Tolarian Scholar': { p: 2, t: 3, kw: [], ty: 'Creature — Human Wizard', col: ['U'] },
  'Wind Drake': { p: 2, t: 2, kw: ['flying'], ty: 'Creature — Drake', col: ['U'] },
  'Moon Heron': { p: 3, t: 2, kw: ['flying'], ty: 'Creature — Spirit Bird', col: ['U'] },
  'Air Elemental': { p: 4, t: 4, kw: ['flying'], ty: 'Creature — Elemental', col: ['U'] },
  'Mahamoti Djinn': { p: 5, t: 6, kw: ['flying'], ty: 'Creature — Djinn', col: ['U'] },
  'Scion of Ugin': { p: 4, t: 4, kw: ['flying'], ty: 'Creature — Dragon Spirit', col: [] },
};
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
  // v0.99.129 the cards sold for the Wilds at the Card Shop (WILDS_SHOP), from the same real Oracle data
  'Elite Vanguard': { t: 'Creature — Human Soldier', mc: '{W}', cmc: 1, pt: '2/1', tx: '', col: ['W'] },
  'Glory Seeker': { t: 'Creature — Human Soldier', mc: '{1}{W}', cmc: 2, pt: '2/2', tx: '', col: ['W'] },
  'Youthful Knight': { t: 'Creature — Human Knight', mc: '{1}{W}', cmc: 2, pt: '2/1', tx: 'First strike', col: ['W'] },
  'Benalish Knight': { t: 'Creature — Human Knight', mc: '{2}{W}', cmc: 3, pt: '2/2', tx: 'Flash (You may cast this spell any time you could cast an instant.)\nFirst strike (This creature deals combat damage before creatures without first strike.)', col: ['W'] },
  'Attended Knight': { t: 'Creature — Human Knight', mc: '{2}{W}', cmc: 3, pt: '2/2', tx: 'First strike\nWhen this creature enters, create a 1/1 white Soldier creature token.', col: ['W'] },
  'Knight of Meadowgrain': { t: 'Creature — Kithkin Knight', mc: '{W}{W}', cmc: 2, pt: '2/2', tx: 'First strike\nLifelink (Damage dealt by this creature also causes you to gain that much life.)', col: ['W'] },
  'Angel of Mercy': { t: 'Creature — Angel', mc: '{4}{W}', cmc: 5, pt: '3/3', tx: 'Flying\nWhen this creature enters, you gain 3 life.', col: ['W'] },
  'Raise the Alarm': { t: 'Instant', mc: '{1}{W}', cmc: 2, tx: 'Create two 1/1 white Soldier creature tokens.', col: ['W'] },
  'Mesa Unicorn': { t: 'Creature — Unicorn', mc: '{1}{W}', cmc: 2, pt: '2/2', tx: 'Lifelink (Damage dealt by this creature also causes you to gain that much life.)', col: ['W'] },
  'Tundra Wolves': { t: 'Creature — Wolf', mc: '{W}', cmc: 1, pt: '1/1', tx: 'First strike (This creature deals combat damage before creatures without first strike.)', col: ['W'] },
  'Coral Merfolk': { t: 'Creature — Merfolk', mc: '{1}{U}', cmc: 2, pt: '2/1', tx: '', col: ['U'] },
  'Storm Crow': { t: 'Creature — Bird', mc: '{1}{U}', cmc: 2, pt: '1/2', tx: 'Flying (This creature can\'t be blocked except by creatures with flying or reach.)', col: ['U'] },
  'Tolarian Scholar': { t: 'Creature — Human Wizard', mc: '{2}{U}', cmc: 3, pt: '2/3', tx: '', col: ['U'] },
  'Cloudkin Seer': { t: 'Creature — Elemental Wizard', mc: '{2}{U}', cmc: 3, pt: '2/1', tx: 'Flying\nWhen this creature enters, draw a card.', col: ['U'] },
  'Moon Heron': { t: 'Creature — Spirit Bird', mc: '{3}{U}', cmc: 4, pt: '3/2', tx: 'Flying', col: ['U'] },
  'Air Elemental': { t: 'Creature — Elemental', mc: '{3}{U}{U}', cmc: 5, pt: '4/4', tx: 'Flying', col: ['U'] },
  'Mahamoti Djinn': { t: 'Creature — Djinn', mc: '{4}{U}{U}', cmc: 6, pt: '5/6', tx: 'Flying (This creature can\'t be blocked except by creatures with flying or reach.)', col: ['U'] },
  'Counsel of the Soratami': { t: 'Sorcery', mc: '{2}{U}', cmc: 3, tx: 'Draw two cards.', col: ['U'] },
  'Concentrate': { t: 'Sorcery', mc: '{2}{U}{U}', cmc: 4, tx: 'Draw three cards.', col: ['U'] },
  'Walking Corpse': { t: 'Creature — Zombie', mc: '{1}{B}', cmc: 2, pt: '2/2', tx: '', col: ['B'] },
  'Bog Imp': { t: 'Creature — Imp', mc: '{1}{B}', cmc: 2, pt: '1/1', tx: 'Flying (This creature can\'t be blocked except by creatures with flying or reach.)', col: ['B'] },
  'Child of Night': { t: 'Creature — Vampire', mc: '{1}{B}', cmc: 2, pt: '2/1', tx: 'Lifelink', col: ['B'] },
  'Gutter Skulk': { t: 'Creature — Zombie Rat', mc: '{1}{B}', cmc: 2, pt: '2/2', tx: '', col: ['B'] },
  'Deathgaze Cockatrice': { t: 'Creature — Cockatrice', mc: '{2}{B}{B}', cmc: 4, pt: '2/2', tx: 'Flying\nDeathtouch (Any amount of damage this deals to a creature is enough to destroy it.)', col: ['B'] },
  'Vampire Nighthawk': { t: 'Creature — Vampire Shaman', mc: '{1}{B}{B}', cmc: 3, pt: '2/3', tx: 'Flying\nDeathtouch (Any amount of damage this deals to a creature is enough to destroy it.)\nLifelink (Damage dealt by this creature also causes you to gain that much life.)', col: ['B'] },
  'Gray Ogre': { t: 'Creature — Ogre', mc: '{2}{R}', cmc: 3, pt: '2/2', tx: '', col: ['R'] },
  'Hill Giant': { t: 'Creature — Giant', mc: '{3}{R}', cmc: 4, pt: '3/3', tx: '', col: ['R'] },
  'Boggart Brute': { t: 'Creature — Goblin Warrior', mc: '{2}{R}', cmc: 3, pt: '3/2', tx: 'Menace (This creature can\'t be blocked except by two or more creatures.)', col: ['R'] },
  'Goblin Trailblazer': { t: 'Creature — Goblin Pirate', mc: '{1}{R}', cmc: 2, pt: '2/1', tx: 'Menace (This creature can\'t be blocked except by two or more creatures.)', col: ['R'] },
  'Lightning Elemental': { t: 'Creature — Elemental', mc: '{3}{R}', cmc: 4, pt: '4/1', tx: 'Haste (This creature can attack and {T} as soon as it comes under your control.)', col: ['R'] },
  'Flametongue Kavu': { t: 'Creature — Kavu', mc: '{3}{R}', cmc: 4, pt: '4/2', tx: 'When this creature enters, it deals 4 damage to target creature.', col: ['R'] },
  'Searing Spear': { t: 'Instant', mc: '{1}{R}', cmc: 2, tx: 'Searing Spear deals 3 damage to any target.', col: ['R'] },
  'Volcanic Hammer': { t: 'Sorcery', mc: '{1}{R}', cmc: 2, tx: 'Volcanic Hammer deals 3 damage to any target.', col: ['R'] },
  'Flame Slash': { t: 'Sorcery', mc: '{R}', cmc: 1, tx: 'Flame Slash deals 4 damage to target creature.', col: ['R'] },
  'Lightning Strike': { t: 'Instant', mc: '{1}{R}', cmc: 2, tx: 'Lightning Strike deals 3 damage to any target.', col: ['R'] },
  'Elvish Mystic': { t: 'Creature — Elf Druid', mc: '{G}', cmc: 1, pt: '1/1', tx: '{T}: Add {G}.', col: ['G'] },
  'Elvish Visionary': { t: 'Creature — Elf Shaman', mc: '{1}{G}', cmc: 2, pt: '1/1', tx: 'When this creature enters, draw a card.', col: ['G'] },
  'Centaur Courser': { t: 'Creature — Centaur Warrior', mc: '{2}{G}', cmc: 3, pt: '3/3', tx: '', col: ['G'] },
  'Kalonian Tusker': { t: 'Creature — Beast', mc: '{G}{G}', cmc: 2, pt: '3/3', tx: '', col: ['G'] },
  'Garruk\'s Companion': { t: 'Creature — Beast', mc: '{G}{G}', cmc: 2, pt: '3/2', tx: 'Trample (This creature can deal excess combat damage to the player or planeswalker it\'s attacking.)', col: ['G'] },
  'Leatherback Baloth': { t: 'Creature — Beast', mc: '{G}{G}{G}', cmc: 3, pt: '4/5', tx: '', col: ['G'] },
  'Craw Wurm': { t: 'Creature — Wurm', mc: '{4}{G}{G}', cmc: 6, pt: '6/4', tx: '', col: ['G'] },
  'Colossal Dreadmaw': { t: 'Creature — Dinosaur', mc: '{4}{G}{G}', cmc: 6, pt: '6/6', tx: 'Trample (This creature can deal excess combat damage to the player or planeswalker it\'s attacking.)', col: ['G'] },
  'Gigantosaurus': { t: 'Creature — Dinosaur', mc: '{G}{G}{G}{G}{G}', cmc: 5, pt: '10/10', tx: '', col: ['G'] },
  'Titanic Growth': { t: 'Instant', mc: '{1}{G}', cmc: 2, tx: 'Target creature gets +4/+4 until end of turn.', col: ['G'] },
  'Watchwolf': { t: 'Creature — Wolf', mc: '{G}{W}', cmc: 2, pt: '3/3', tx: '', col: ['G', 'W'] },
  'Spike Jester': { t: 'Creature — Goblin Warrior', mc: '{B}{R}', cmc: 2, pt: '3/1', tx: 'Haste', col: ['B', 'R'] },
  'Ornithopter': { t: 'Artifact Creature — Thopter', mc: '{0}', cmc: 0, pt: '0/2', tx: 'Flying', col: [] },
  'Steel Wall': { t: 'Artifact Creature — Wall', mc: '{1}', cmc: 1, pt: '0/4', tx: 'Defender (This creature can\'t attack.)', col: [] },
  'Palladium Myr': { t: 'Artifact Creature — Myr', mc: '{3}', cmc: 3, pt: '2/2', tx: '{T}: Add {C}{C}.', col: [] },
};
// The cards sold for the Wilds at the Card Shop in town, with their price in coins, by colour (white, blue, black, red, green, then two colours and
// colourless). A Wilds card is only for the Wilds: it never goes in your decks or the Archive.
const WILDS_SHOP = [
  ['Savannah Lions', 20], ['Elite Vanguard', 20], ['Tundra Wolves', 20], ['Glory Seeker', 20], ['Youthful Knight', 30], ['Mesa Unicorn', 30], ['Benalish Knight', 40], ['Attended Knight', 50], ['Knight of Meadowgrain', 60], ['Raise the Alarm', 30], ['Angel of Mercy', 70], ['Serra Angel', 100],
  ['Coral Merfolk', 20], ['Storm Crow', 20], ['Tolarian Scholar', 20], ['Wind Drake', 30], ['Moon Heron', 40], ['Cloudkin Seer', 50], ['Divination', 40], ['Counsel of the Soratami', 40], ['Concentrate', 60], ['Air Elemental', 80], ['Mahamoti Djinn', 130],
  ['Walking Corpse', 20], ['Gutter Skulk', 20], ['Bog Imp', 20], ['Child of Night', 30], ['Typhoid Rats', 40], ['Deathgaze Cockatrice', 60], ['Vampire Nighthawk', 120], ['Murder', 80],
  ['Raging Goblin', 20], ['Gray Ogre', 20], ['Goblin Trailblazer', 25], ['Hill Giant', 30], ['Boggart Brute', 35], ['Lightning Elemental', 40], ['Flametongue Kavu', 110], ['Shock', 40], ['Flame Slash', 50], ['Volcanic Hammer', 50], ['Searing Spear', 60], ['Lightning Strike', 60], ['Lightning Bolt', 80],
  ['Grizzly Bears', 20], ['Elvish Visionary', 30], ['Centaur Courser', 30], ['Giant Spider', 35], ['Llanowar Elves', 40], ['Elvish Mystic', 40], ['Kalonian Tusker', 45], ["Garruk's Companion", 45], ['Craw Wurm', 50], ['Leatherback Baloth', 70], ['Colossal Dreadmaw', 90], ['Gigantosaurus', 200], ['Giant Growth', 30], ['Titanic Growth', 45],
  ['Watchwolf', 45], ['Spike Jester', 45], ['Ornithopter', 15], ['Steel Wall', 20], ['Palladium Myr', 70],
];
const WILDS_MAX_COPIES = 4;
const wildsCounts = list => { const m = {}; for (const [n, k] of list) m[n] = (m[n] || 0) + k; return m; };
// own: the Wilds cards you have (name -> copies); deck: the ones in your Wilds deck (never more than you own). Before v0.99.129 deck was the name
// of a saved deck: that becomes the starter deck, and you own its cards. v0.99.132 the open world: pos (where you are: area 'world' or a land's
// dungeon 'd:G', x, y, dir), bosses (the lands whose boss you beat, plus 'S' for the Spirit Dragon), chests (the dungeons whose chest you opened),
// repel (wild steps left with no wild fights), bag (Repels to use), seen (the lands you have been to). The old trail's cleared stops are dropped.
function wildsState() {
  const v = lsGet(WILDS_KEY, null) || {}, known = n => !!WILDS_CARDS[n];
  const clean = (o, cap) => { const out = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const [n, k] of Object.entries(o)) { const q = Math.min(Math.floor(+k) || 0, cap(n)); if (known(n) && q > 0) out[n] = q; } return out; };
  const own = v.own && typeof v.own === 'object' ? clean(v.own, () => WILDS_MAX_COPIES) : wildsCounts(WILDS_STARTER);
  const deck = v.deck && typeof v.deck === 'object' ? clean(v.deck, n => own[n] || 0) : clean(wildsCounts(WILDS_STARTER), n => own[n] || 0);
  const lands = WILDS_REGIONS.map(r => r.id), list = (a, ok) => (Array.isArray(a) ? [...new Set(a.filter(ok))] : []), n = x => Math.max(0, Math.floor(+x) || 0);
  const pos = v.pos && typeof v.pos === 'object' && Number.isFinite(+v.pos.x) && Number.isFinite(+v.pos.y) && (v.pos.area === 'world' || /^d:[GRWBU]$/.test(v.pos.area)) ? { area: v.pos.area, x: Math.floor(+v.pos.x), y: Math.floor(+v.pos.y), dir: TOWN_DIRS[v.pos.dir] ? v.pos.dir : 'down' } : null;
  const bag = v.bag && typeof v.bag === 'object' ? v.bag : {};
  return { wins: +v.wins || 0, losses: +v.losses || 0, own, deck, pos, bosses: list(v.bosses, id => lands.includes(id) || id === 'S'), chests: list(v.chests, id => lands.includes(id)), repel: n(v.repel), bag: { repel: Math.min(99, n(bag.repel)), maxRepel: Math.min(99, n(bag.maxRepel)) }, seen: list(v.seen, id => lands.includes(id)) };
}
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
// ---- your Wilds cards and deck (v0.99.129: its own cards, bought at the Card Shop; your saved decks are not used)
function wildsStarter() { const out = []; for (const [n, k] of WILDS_STARTER) for (let i = 0; i < k; i++) out.push(n); return out; }
// the deck as a list of card names, in the shop's order
function wildsDeckCards(st) { st = st || wildsState(); const out = [], order = WILDS_SHOP.map(x => x[0]); for (const n of Object.keys(st.deck).sort((a, b) => order.indexOf(a) - order.indexOf(b))) for (let i = 0; i < st.deck[n]; i++) out.push(n); return out; }
const wildsPrice = name => { const e = WILDS_SHOP.find(x => x[0] === name); return e ? e[1] : 0; };
// buy one copy for the Wilds with town coins (up to 4 of a card); it goes in your Wilds deck too
function wildsBuy(name) {
  const price = wildsPrice(name), st = wildsState(), t = townState(), r = wildsRead(name);
  if (!price || !r.ok) return `${name} is not sold for the Wilds`;
  if ((st.own[name] || 0) >= WILDS_MAX_COPIES) return `you have ${WILDS_MAX_COPIES} ${name} already, the most a deck can use`;
  if (t.coins < price) return `you need ${price - t.coins} more coins`;
  t.coins -= price; t.log.unshift({ at: Date.now(), text: `-${price} coins: bought ${name} for the Wilds` }); townSave(t);
  st.own[name] = (st.own[name] || 0) + 1; st.deck[name] = (st.deck[name] || 0) + 1; wildsSave(st);
  try { townHud(); } catch (e) { /* no town */ }
  return '';
}
// put one more copy of a card you own in the deck (d = 1), or take one out (d = -1)
function wildsDeckSet(name, d) {
  const st = wildsState(), have = st.own[name] || 0, now = st.deck[name] || 0, next = Math.max(0, Math.min(have, now + d));
  if (next === now) return false; if (next) st.deck[name] = next; else delete st.deck[name]; wildsSave(st); return true;
}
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
// enc: the fight, { kind: 'wild' | 'guard' | 'boss' | 'shrine', name, region, foes: [names], lives (the first foe's), scene, ... } (src/95-wilds-world.js
// makes them). opts.hand / opts.lib set the cards in hand and the library order (the rules suite uses them); otherwise the deck is shuffled and 5 are drawn.
function wildsStart(enc, cards, opts) {
  opts = opts || {}; if (!enc || !Array.isArray(enc.foes) || !enc.foes.length || !enc.foes.every(n => WILDS_FOES[n])) return null;
  const D = wildsDuel = { enc, turn: 1, life: 20, max: 1, mana: 1, hand: [], lib: opts.lib ? opts.lib.slice() : wildsShuffle((cards || []).slice()), gy: [], foes: enc.foes.map((n, k) => wildsFoeUnit(n, k === 0 ? enc.lives : 1)), mine: [],
    phase: 'main', blocks: {}, attackers: [], log: [], sel: null, pend: null, hits: [], lunge: [], fell: [], why: '', reward: null, deck: opts.deck || '' };
  if (opts.hand) D.hand = opts.hand.slice(); else for (let i = 0; i < 5 && D.lib.length; i++) D.hand.push(D.lib.shift());
  wildsLog(D, `${enc.name}: ${wildsList(enc.foes)} ${enc.kind === 'wild' ? `jump${enc.foes.length === 1 ? 's' : ''} out at you` : `block${enc.foes.length === 1 ? 's' : ''} the way`}. Your turn 1.`);
  return D;
}
function wildsDraw(D) { if (!D.lib.length) { wildsEnd(D, false, 'You had to draw a card with none left in your library.'); return false; } D.hand.push(D.lib.shift()); return true; }
function wildsDeal(D, src, dst, n) {
  if (!dst || n <= 0) return; dst.dmg += n; D.hits.push({ id: dst.id, n });   // hits: the numbers shown on the battle scene once
  if (src && src.kw && wHas(src, 'deathtouch')) dst.dead = true;
  if (src && src.kw && !src.foe && wHas(src, 'lifelink')) { D.life += n; D.hits.push({ id: 'you', t: '+' + n, heal: true }); }
  else if (src && src.kw && src.foe && wHas(src, 'lifelink') && src.dmg > 0 && !wDead(src)) { const k = Math.min(n, src.dmg); src.dmg -= k; D.hits.push({ id: src.id, t: '+' + k, heal: true }); }   // v0.99.132 an enemy has no life: its lifelink heals its own damage
  wildsLog(D, `${src && src.kw ? wildsWho(src) : (src || 'It')} deals ${n} damage to ${wildsWho(dst)}${dst.dead ? ' (deathtouch)' : ''}.`.replace(/^./, x => x.toUpperCase()));
}
// creatures with lethal damage (or destroyed) leave; then a player at 0 life loses, and the duel is won once no enemy is left
function wildsSweep(D) {
  if (D.phase === 'won' || D.phase === 'lost') return;
  for (const c of D.foes) if (wDead(c) && c.lives > 1) { c.lives--; c.dmg = 0; c.dead = false; c.pp = 0; c.pt = 0; wildsLog(D, `${c.name} falls, and rises again! ${c.lives} li${c.lives === 1 ? 'fe' : 'ves'} left.`); D.hits.push({ id: c.id, t: 'rises!', heal: true }); }
  D.fell = D.fell || [];   // the fallen, shown fading out where they stood on the next drawing of the battle
  D.foes.forEach((c, at) => { if (wDead(c)) { wildsLog(D, `${c.name} falls.`); D.fell.push({ c, at }); } });
  D.mine.forEach((c, at) => { if (wDead(c)) { wildsLog(D, `Your ${c.name} dies.`); if (!c.token) D.gy.push(c.name); D.fell.push({ c, at }); } });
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
  else if (f.k === 'pump') { if (x) { x.pp += f.p; x.pt += f.t; D.hits.push({ id: x.id, t: `${wildsSgn(f.p)}/${wildsSgn(f.t)}`, heal: true }); wildsLog(D, `${wildsWho(x).replace(/^./, y => y.toUpperCase())} gets ${wildsSgn(f.p)}/${wildsSgn(f.t)} until end of turn.`); } }
  else if (f.k === 'ctr') { if (x) { x.ctr += f.n; D.hits.push({ id: x.id, t: `+${f.n}/+${f.n}`, heal: true }); wildsLog(D, `${wildsWho(x).replace(/^./, y => y.toUpperCase())} gets ${f.n} +1/+1 counter${f.n > 1 ? 's' : ''}.`); } }
  else if (f.k === 'gain') { D.life += f.n; D.hits.push({ id: 'you', t: '+' + f.n, heal: true }); wildsLog(D, `You gain ${f.n} life.`); }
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
  if (!wHas(a, 'vigilance')) a.tapped = true; D.lunge.push(a.id);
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
  D.lunge.push(...att.map(c => c.id));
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
    for (const [a, n] of toYou) { D.life -= n; D.hits.push({ id: 'you', n }); wildsLog(D, `${a.name} hits you for ${n}.`); }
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
// v0.99.132 rewards: a wild fight pays by the land's tier and the number of enemies, and now and then drops a card of the land's colour; a guard pays
// a little more; a boss's first defeat pays coins, a pack and the land's emblem (after that a small purse); the Spirit Dragon pays the most.
function wildsEnd(D, won, why) {
  D.phase = won ? 'won' : 'lost'; D.pend = null; D.sel = null;
  const st = wildsState(), E = D.enc || {}, reg = WILDS_REGIONS.find(r => r.id === E.region) || { tier: 1, id: '' }, tier = reg.tier || 1;
  if (!won) { st.losses++; wildsSave(st); D.endWhy = why || 'You were beaten.'; wildsLog(D, D.endWhy); return; }
  let coins = 0, pack = false, first = false, card = '';
  if (E.kind === 'boss' || E.kind === 'shrine') { const id = E.kind === 'shrine' ? 'S' : E.region; first = !st.bosses.includes(id); if (first) st.bosses.push(id);
    coins = E.kind === 'shrine' ? (first ? 300 : 40) : first ? 50 + 25 * tier : 15 + 5 * tier; pack = first; }
  else if (E.kind === 'guard') coins = 8 + 4 * tier;
  else { coins = 3 + 3 * tier + 2 * E.foes.length; if (Math.random() < (E.dropOdds == null ? 0.15 : E.dropOdds)) card = wildsDrop(st, reg.id, 40 + 10 * tier); }
  if (card) { st.own[card] = (st.own[card] || 0) + 1; st.deck[card] = Math.min(st.own[card], (st.deck[card] || 0) + 1); }
  st.wins++; wildsSave(st);
  D.reward = { coins, pack, first, card };
  const what = E.kind === 'boss' || E.kind === 'shrine' ? `beat ${E.foes[0]}${first ? ' for the first time' : ' again'} in the Wilds` : `won a fight in ${E.name || 'the Wilds'}`;
  try { townEarn(coins, what); } catch (e) { /* no town */ }
  if (pack) try { earnPack(`beat ${E.foes[0]} in the Wilds`); } catch (e) { /* no packs */ }
  try { townQuest('wilds'); } catch (e) { /* no quests */ }
  wildsLog(D, `You win! +${coins} coins${pack ? ' and a pack' : ''}${card ? `, and ${card} joins your Wilds cards` : ''}.`);
}
// a Wilds card of a colour from the shop's list, up to a price, that you have fewer than 4 of ('' when there is none)
function wildsDrop(st, colour, maxPrice) {
  const pool = WILDS_SHOP.filter(([n, pr]) => pr <= maxPrice && (st.own[n] || 0) < WILDS_MAX_COPIES && (WILDS_CARDS[n] || {}).col && WILDS_CARDS[n].col.length === 1 && WILDS_CARDS[n].col[0] === colour);
  return pool.length ? pool[Math.floor(Math.random() * pool.length)][0] : '';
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
const WILDS_KINDS = [[/\b(?:Angel|Archon)\b/, 'angel'], [/\b(?:Drake|Dragon|Bird|Bat|Wyvern|Griffin|Pegasus|Phoenix|Faerie|Thopter|Imp|Cockatrice)\b/, 'wing'], [/\b(?:Spider|Insect)\b/, 'spider'],
  [/\b(?:Wurm|Serpent|Snake|Leviathan)\b/, 'wurm'], [/\b(?:Rat|Mouse|Squirrel)\b/, 'rat'], [/\b(?:Goblin|Kobold)\b/, 'goblin'],
  [/\b(?:Bear|Wolf|Cat|Dog|Hound|Beast|Dinosaur|Boar|Elk|Ox|Fox|Hyena|Lizard|Lion|Ape|Unicorn|Centaur|Kavu)\b/, 'beast'], [/\b(?:Ooze|Elemental|Horror|Slug|Wall)\b/, 'blob']];
const WILDS_COL = { W: '#e8dcb8', U: '#4a88d0', B: '#6a5a8a', R: '#c8553a', G: '#4f9a3a', '': '#a8a8b8' };
function wildsKind(ty) { const sub = String(ty || '').split('—')[1] || ''; for (const [re, k] of WILDS_KINDS) if (re.test(sub)) return k; return 'humanoid'; }
function wildsSpriteCv(c) {
  const cv = document.createElement('canvas'); cv.width = 16; cv.height = 16; cv.className = 'wd-spr'; const ctx = cv.getContext('2d');
  const cols = c.col && c.col.length ? c.col : [''], b = WILDS_COL[cols[0]] || WILDS_COL[''];
  const pal = { o: '#141020', b, d: cols[1] ? WILDS_COL[cols[1]] : townShade(b, -0.35), l: townShade(b, 0.45), k: c.foe ? '#ffe08a' : '#101018', w: '#f8f4ff', y: '#ffd447', r: '#d23a3a', f: '#f1c9a0' };
  townSprite(ctx, WILDS_SPRITES[wildsKind(c.ty)], pal, 0, 0, 1, !c.foe); return cv;
}
// ---- the screens
function openWilds() {
  if (document.getElementById('wildsRoot')) return;
  try { closeTown(); } catch (e) { /* no town */ }
  try { toggleUtilityMenu(false); } catch (e) { /* no menus */ }
  document.body.append(h('div', { id: 'wildsRoot', class: 'town wilds', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'The Wilds' })); document.body.classList.add('wilds-on');
  wwStart(); wildsWorldView();
}
// leaving the Wilds saves where you are and puts you back in the town, just inside the gate
function closeWilds(toTown) {
  try { wwStop(true); } catch (e) { /* no world */ }
  wildsDuel = null; wwRun = null; const r = document.getElementById('wildsRoot'); if (r) r.remove(); document.body.classList.remove('wilds-on');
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
function wildsFoeCard(name, lives) {
  const f = WILDS_FOES[name], u = { name, foe: true, col: f.col, ty: f.ty };
  return h('div', { class: 'wm-foe' }, wildsSpriteCv(u), h('b', { text: name }), h('span', { text: `${f.p}/${f.t}${lives > 1 ? ` · ${lives} lives` : ''}` }), f.kw.length ? h('span', { class: 'wd-kw', text: f.kw.join(', ') }) : null);
}
function wildsDeckLine(st) { st = st || wildsState(); const n = wildsDeckCards(st).length, own = Object.values(st.own).reduce((a, b) => a + b, 0); return `Your Wilds deck: ${n} of your ${own} Wilds cards${n < WILDS_MIN_DECK ? ` (a deck needs ${WILDS_MIN_DECK})` : ''}. Emblems: ${st.bosses.filter(id => id !== 'S').length} of 5.`; }
// the colour class of a card's frame: one colour, M for two or more, C for colourless
const wildsColCls = r => 'c-' + (r.col && r.col.length === 1 ? r.col[0] : r.col && r.col.length ? 'M' : 'C');
// the deck builder: every Wilds card you own, with how many copies are in the deck; - and + take one out or put one in
function wildsDeckDlg() {
  const st0 = wildsState(), order = WILDS_SHOP.map(x => x[0]), names = Object.keys(st0.own).sort((a, b) => order.indexOf(a) - order.indexOf(b));
  const count = h('p', { class: 'wm-count', 'aria-live': 'polite' }), list = h('div', { class: 'wm-coll' });
  const row = n => { const st = wildsState(), r = wildsRead(n), have = st.own[n] || 0, inD = st.deck[n] || 0;
    return h('div', { class: 'wm-row ' + wildsColCls(r), 'data-card': n }, h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('span', { class: 'wm-ct' }, h('b', { text: n }), h('span', { text: wildsCardText(r) })),
      h('span', { class: 'wm-qty' }, h('button', { class: 'town-btn wm-minus', text: '−', 'aria-label': `Take a ${n} out of the deck`, disabled: !inD, onclick: () => upd(n, -1) }), h('span', { class: 'wm-n', text: `${inD} of ${have}` }), h('button', { class: 'town-btn wm-plus', text: '+', 'aria-label': `Put a ${n} in the deck`, disabled: inD >= have, onclick: () => upd(n, 1) }))); };
  const say = () => { const st = wildsState(), k = wildsDeckCards(st).length; count.textContent = `In your deck: ${k} card${k === 1 ? '' : 's'}${k < WILDS_MIN_DECK ? `. A deck needs ${WILDS_MIN_DECK} to fight` : ''}.`; const m = document.getElementById('wmDeck'); if (m) m.textContent = wildsDeckLine(st); };
  const upd = (n, d) => { wildsDeckSet(n, d); const old = list.querySelector(`.wm-row[data-card="${CSS.escape(n)}"]`), nw = row(n); if (old) old.replaceWith(nw); say(); const b = nw.querySelector(d > 0 ? '.wm-plus' : '.wm-minus'); (b && !b.disabled ? b : nw.querySelector('button:not([disabled])') || list).focus(); };
  list.replaceChildren(...names.map(row)); say();
  wildsDialog('Your Wilds deck', ['These are your Wilds cards, kept apart from your decks and the Archive. Buy more at the Card Shop in town: a card you buy goes straight in this deck.', `Lands stay home: your mana grows by itself. Up to ${WILDS_MAX_COPIES} of a card.`], [], h('div', null, count, list));
}
// ---- the Wilds counter at the Card Shop in town: real cards the Wilds reads, for coins (src/93-town.js's townShop opens it)
const WILDS_SHOP_COLS = [['all', 'All'], ['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['other', 'Other']];
function wildsShopDlg(pick) {
  pick = pick || 'all';
  const coinsP = h('p', { class: 'ws-coins' }), list = h('div', { class: 'wm-coll ws-list' });
  const fits = r => pick === 'all' || (pick === 'other' ? (r.col || []).length !== 1 : (r.col || []).length === 1 && r.col[0] === pick);
  const row = ([n, price]) => { const r = wildsRead(n), st = wildsState(), t = townState(), have = st.own[n] || 0, full = have >= WILDS_MAX_COPIES, poor = t.coins < price;
    return h('div', { class: 'wm-row ' + wildsColCls(r), 'data-card': n }, h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('span', { class: 'wm-ct' }, h('b', { text: n }), h('span', { text: wildsCardText(r) })),
      h('span', { class: 'wm-qty' }, h('span', { class: 'wm-n', text: have ? `own ${have}` : '' }), h('button', { class: 'town-btn ws-buy', text: full ? 'Have 4' : `Buy ${price}`, disabled: full || poor, title: full ? `You have ${WILDS_MAX_COPIES}, the most a deck can use` : poor ? `You need ${price - t.coins} more coins` : `Buy ${n} for ${price} coins`, onclick: () => buy(n) }))); };
  const say = () => { const t = townState(), st = wildsState(); coinsP.textContent = `You have ${t.coins} coins. Your Wilds deck: ${wildsDeckCards(st).length} cards.`; };
  const fill = () => { list.replaceChildren(...WILDS_SHOP.filter(([n]) => fits(wildsRead(n))).map(row)); say(); };
  // after a buy every row is drawn again: the coins left change what you can buy
  const buy = n => { const why = wildsBuy(n); if (why) { townSay(why.charAt(0).toUpperCase() + why.slice(1) + '.'); return; } townSay(`"${n}, a fine pick! It's in your Wilds deck."`); for (const r of [...list.querySelectorAll('.wm-row')]) { const e = WILDS_SHOP.find(x => x[0] === r.dataset.card); if (e) r.replaceWith(row(e)); } say(); const b = list.querySelector(`.wm-row[data-card="${CSS.escape(n)}"] .ws-buy`); (b && !b.disabled ? b : list).focus(); };
  const chips = h('div', { class: 'ws-chips', role: 'group', 'aria-label': 'Colours' }, ...WILDS_SHOP_COLS.map(([k, label]) => h('button', { class: 'town-btn ws-chip' + (k === pick ? ' on' : ''), 'aria-pressed': k === pick ? 'true' : 'false', text: label, onclick: e => { pick = k; for (const b of chips.children) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } fill(); } })));
  fill();
  townDialog('Cards for the Wilds', townKeeperArt(), ['"These are for the Wilds past the east gate. They stay in your Wilds deck: they never go in your decks or the Archive."', `Up to ${WILDS_MAX_COPIES} of each card.`],
    [{ text: 'Back to the counter', close: false, fn: townShop }], h('div', { class: 'ws-body' }, coinsP, chips, list));
}
function wildsDuelView() {
  const root = document.getElementById('wildsRoot'), D = wildsDuel; if (!root || !D) return;
  root.replaceChildren(h('div', { class: 'town-hud' }, h('b', { class: 'town-title', text: D.enc.name }), h('span', { class: 'town-day', id: 'wdTurn' }), h('button', { class: 'town-btn', text: 'Flee', onclick: wildsFlee })), h('div', { class: 'wd', id: 'wdBox' }));
  wildsRender();
}
function wildsFlee() {
  const D = wildsDuel; if (!D || D.phase === 'won' || D.phase === 'lost') { wwBack(D); return; }
  wildsDialog('Flee?', [D.enc.kind === 'wild' ? 'You run off. Nothing is lost.' : 'You back away. Nothing is lost, but this fight starts over next time.'], [{ text: 'Flee', primary: true, fn: () => wwBack(null) }]);
}
// ---- the battle scene (v0.99.129): a side view in the old-school RPG way, in our own pixel style. The enemies stand on the left, your creatures in
// front of you, and you on the far right facing them; damage and healing show as numbers, a creature steps in to strike, and the fallen fade away.
// The backdrop is drawn in code: v0.99.132 one for each land (G R W B U), each land's dungeon (dG ... dU) and the shrine (S).
const WILDS_SCENES = {
  G: { sky: ['#4f9fe0', '#7ec0f0', '#b8e2f8'], ground: '#4f8a3a', far: 'trees', farC: '#2f6b2a' },          // the Deepwood
  R: { sky: ['#7a2a1a', '#c8553a', '#f0a050'], ground: '#7a5a48', far: 'volcano', farC: '#4a2e26' },       // the Ember Peaks, under a smoky sky
  W: { sky: ['#5fb0f0', '#9fd0f8', '#e8f4fc'], ground: '#a8c86a', far: 'hills', farC: '#8aac50' },         // the Sunlit Plains
  B: { sky: ['#2a2a3a', '#45455a', '#6a6a7a'], ground: '#4a4a3e', far: 'bog', farC: '#26262e' },           // the Gloomfen
  U: { sky: ['#4f9fe0', '#86c6f2', '#cfeefa'], ground: '#e0d0a0', far: 'sea', farC: '#2a6ab0' },           // the Tidewater Isles
  dG: { sky: ['#0e140a', '#16200e', '#202c14'], ground: '#5a4a30', far: 'cave', farC: '#3a2e1a', prop: 'roots' },    // the Hollow Oak
  dR: { sky: ['#140806', '#200c08', '#30120a'], ground: '#3a2e2a', far: 'cave', farC: '#2a1a14', prop: 'lava' },     // the Cinder Forge
  dW: { sky: ['#8a8478', '#a8a296', '#c8c0b0'], ground: '#d8d0c0', far: 'hall', farC: '#c8c0b0', prop: 'banners' }, // Sunspire Keep
  dB: { sky: ['#0c0a12', '#16121e', '#221c2c'], ground: '#3a3442', far: 'cave', farC: '#2a2434', prop: 'graves' },   // the Gloom Crypt
  dU: { sky: ['#06101e', '#0c1a30', '#142640'], ground: '#c8b890', far: 'cave', farC: '#1a2a40', prop: 'crystals' }, // the Tidal Grotto
  S: { sky: ['#0a0e2a', '#161c48', '#28325e'], ground: '#dfe8f2', far: 'peak', farC: '#7a84a8' },          // the shrine, by night
};
function wildsDrawScene(cv, key) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, S = WILDS_SCENES[key] || WILDS_SCENES.G, hz = Math.round(H * 0.42), R = townR;
  ctx.imageSmoothingEnabled = false; townRand = 17 + Object.keys(WILDS_SCENES).indexOf(key) * 31;
  const rect = (c, x, y, w, hh) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(hh))); };
  const tri = (cx, base, th, c, hl, down) => { for (let j = 0; j < th; j++) { const w = 1 + 2 * Math.floor(j * 0.45); rect(j % 4 === 1 ? hl : c, cx - Math.floor(w / 2), down ? base + th - 1 - j : base - th + j, w, 1); } };
  const ridge = (c, base, amp, per, ph, top) => { for (let x = 0; x < W; x++) { const y = Math.round(base - amp * (0.5 + 0.5 * Math.sin(x / per + ph))); rect(c, x, y, 1, (top == null ? hz : top) - y + 1); } };
  S.sky.forEach((c, k) => rect(c, 0, Math.floor(hz * k / 3), W, Math.ceil(hz / 3) + 1));
  const f = S.farC, fl = townShade(f, 0.2), fd = townShade(f, -0.25), g = S.ground;
  if (S.far === 'peak') { for (let k = 0; k < W * hz / 45; k++) rect(R() < 0.8 ? '#fff4d6' : '#9fd3ff', R() * W, R() * hz * 0.7, 1, 1); rect('#f4ecd8', W * 0.14, hz * 0.18, 6, 6); rect(S.sky[0], W * 0.14 + 2, hz * 0.18 - 1, 5, 5); }
  else if (S.far !== 'cave' && S.far !== 'hall') for (let k = 0; k < 3; k++) { const cx = R() * W, cy = hz * (0.12 + R() * 0.4), w = 10 + R() * 14; rect(S.far === 'volcano' ? '#5a4a4ab0' : S.far === 'bog' ? '#8a8a9a90' : '#ffffffb0', cx, cy, w, 3); rect(S.far === 'volcano' ? '#5a4a4ab0' : S.far === 'bog' ? '#8a8a9a90' : '#ffffffb0', cx + 3, cy - 2, w - 6, 2); }
  if (S.far === 'trees') { ridge(fd, hz - 5, 4, 7, 0); for (let x = -2; x < W + 4; x += 5 + Math.floor(R() * 5)) { const th = 9 + Math.floor(R() * 10); tri(x, hz + 1, th, f, fl); rect('#4a3020', x - 1, hz, 2, 2); } }
  else if (S.far === 'volcano') { ridge(townShade(f, -0.2), hz - 6, 6, 10, 1.3);
    const cx = W * 0.62, th = Math.round(hz * 0.7); for (let j = 0; j < th; j++) { const w = 6 + 2 * Math.floor(j * 1.2); rect(j % 6 === 3 ? fl : f, cx - Math.floor(w / 2), hz - th + j, w, 1); }
    rect('#ff8a3a', cx - 3, hz - th, 6, 2); rect('#ffd447', cx - 1, hz - th - 1, 2, 2); for (let k = 0; k < 5; k++) rect('#6a5a5a', cx - 4 + R() * 8 + k * 2, hz - th - 4 - k * 3, 4 + k, 2);
    for (let k = 0; k < 4; k++) { let x = cx - 2 + R() * 4; for (let y = hz - th + 3; y < hz; y += 2) { x += R() < 0.5 ? -1 : 1; rect('#ff6a2a', x, y, 1, 2); } } }
  else if (S.far === 'bog') { ridge(fd, hz - 2, 2, 5, 0); rect('#b8d0c080', 0, hz - 9, W, 4); for (let x = 3; x < W; x += 9 + Math.floor(R() * 12)) { const th = 9 + Math.floor(R() * 10); rect(f, x, hz - th, 2, th + 1); rect(f, x - 3, hz - th + 3, 3, 1); rect(f, x + 2, hz - th + 5, 4, 1); rect(f, x - 2, hz - th + 2, 1, 1); } }
  else if (S.far === 'hills') { ridge(townShade(f, -0.15), hz - 11, 9, 14, 0.2); ridge(f, hz - 4, 6, 9, 2.1); for (let k = 0; k < W / 12; k++) rect(fd, R() * W, hz - 2 - R() * 3, 3, 2);
    const kx = W * 0.78, ky = hz - 13; rect('#e8e4dc', kx, ky, 12, 9); rect('#e8e4dc', kx - 2, ky - 4, 4, 13); rect('#e8e4dc', kx + 10, ky - 4, 4, 13); rect('#c8c0b0', kx + 4, ky + 4, 4, 5); rect('#d23a3a', kx - 1, ky - 8, 1, 4); rect('#ffd447', kx, ky - 8, 3, 2); }
  else if (S.far === 'sea') { rect(f, 0, hz - 8, W, 9); for (let k = 0; k < W / 6; k++) rect('#9fd3ff', R() * W, hz - 7 + R() * 7, 3, 1);
    for (const [ix, iw] of [[0.2, 14], [0.7, 20]]) { const x = W * ix; rect('#e0d0a0', x - iw / 2, hz - 10, iw, 3); rect('#3a9a5a', x - 2, hz - 16, 5, 4); rect('#8a6a3a', x, hz - 13, 1, 4); }
    for (let k = 0; k < 3; k++) { const bx = R() * W, by = hz * (0.2 + R() * 0.4); rect('#ffffff', bx, by, 2, 1); rect('#ffffff', bx + 3, by, 2, 1); rect('#ffffff', bx + 2, by + 1, 1, 1); } }
  else if (S.far === 'cave') { ridge(f, hz - 6, 5, 4, 0); rect(fd, 0, 0, W, Math.round(H * 0.08)); for (let x = 1; x < W; x += 4 + Math.floor(R() * 6)) tri(x, Math.round(H * 0.08), 4 + Math.floor(R() * 8), fd, f, true);
    if (S.prop === 'roots') for (let k = 0; k < 6; k++) { let x = R() * W; for (let y = Math.round(H * 0.08); y < hz * 0.8; y += 2) { x += R() < 0.5 ? -1 : 1; rect('#6b4423', x, y, 2, 2); } }
    if (S.prop === 'lava') for (let k = 0; k < 3; k++) { const x = W * (0.15 + 0.35 * k) + R() * 8; rect('#d2481a', x, hz - 3, 10, 3); rect('#ffb03a', x + 2, hz - 3, 4, 1); }
    if (S.prop === 'graves') for (let k = 0; k < 5; k++) { const x = W * (0.08 + 0.2 * k) + R() * 6; rect('#5a5468', x, hz - 9, 6, 9); rect('#5a5468', x + 1, hz - 10, 4, 1); rect('#2a2434', x + 2, hz - 7, 2, 1); }
    if (S.prop === 'crystals') for (let k = 0; k < 6; k++) { const x = R() * W; tri(x, hz, 5 + Math.floor(R() * 6), '#5ac8e0', '#bff0ff'); }
    if (S.prop !== 'lava') for (let k = 0; k < 3; k++) rect(S.prop === 'crystals' ? '#7ad0e0' : '#9fd3ff', W * (0.2 + 0.3 * k) + R() * 6, hz - 4 - R() * 6, 1, 2); }
  else if (S.far === 'hall') { rect(fd, 0, 0, W, Math.round(H * 0.06)); for (let x = Math.round(W * 0.06); x < W; x += Math.round(W * 0.22)) { rect('#f4f0e8', x, Math.round(H * 0.06), 7, hz - Math.round(H * 0.06)); rect(fd, x - 1, hz - 2, 9, 2); rect(fd, x - 1, Math.round(H * 0.06), 9, 2); }
    for (let x = Math.round(W * 0.15); x < W; x += Math.round(W * 0.22)) { rect('#a83a3a', x, Math.round(H * 0.1), 8, 14); rect('#ffd447', x + 3, Math.round(H * 0.1) + 5, 2, 3); for (let k = 0; k < 4; k++) rect('#a83a3a', x + k * 2, Math.round(H * 0.1) + 14, 1, 1 + (k % 2)); } }
  else if (S.far === 'peak') { for (const [px, ph] of [[0.25, 0.75], [0.55, 1], [0.85, 0.7]]) { const th = Math.round(hz * 0.6 * ph), cx = W * px; for (let j = 0; j < th; j++) { const w = 1 + 2 * Math.floor(j * 1.1); rect(j < th * 0.3 ? '#f4f8ff' : j % 5 === 2 ? fl : f, cx - Math.floor(w / 2), hz - th + j, w, 1); } } }
  // the ground: darker toward the horizon, with specks
  for (let k = 0; k < 4; k++) rect(townShade(g, [-0.18, -0.1, -0.03, 0.04][k]), 0, hz + Math.floor((H - hz) * k / 4), W, Math.ceil((H - hz) / 4) + 1);
  for (let k = 0; k < W * (H - hz) / 30; k++) rect(townShade(g, R() < 0.5 ? -0.14 : 0.12), R() * W, hz + 1 + R() * (H - hz), R() < 0.5 ? 1 : 2, 1);
  if (S.far === 'bog') for (let k = 0; k < 4; k++) { const px = R() * W, py = hz + 4 + R() * (H - hz - 8), w = 12 + R() * 16; rect('#35524f', px, py, w, 3); rect('#35524f', px + 2, py - 1, w - 4, 5); rect('#6a8a8a', px + 3, py, 4, 1); }
  if (S.far === 'volcano' || S.prop === 'lava') for (let k = 0; k < 6; k++) { const px = R() * W, py = hz + 3 + R() * (H - hz - 6); rect('#2a1a14', px, py, 8, 2); rect('#ff6a2a', px + 2, py, 3, 1); }
  if (S.far === 'cave' && S.prop !== 'lava') for (let k = 0; k < 5; k++) rect(S.prop === 'crystals' ? '#a8987a' : '#e8dcb8', R() * W, hz + 3 + R() * (H - hz - 4), 3, 1);
  if (S.far === 'hall') { rect('#a83a3a', W * 0.38, hz, W * 0.24, H - hz); rect('#ffd447', W * 0.38, hz, 1, H - hz); rect('#ffd447', W * 0.62 - 1, hz, 1, H - hz); }
  if (S.far === 'sea') for (let k = 0; k < 6; k++) rect('#c8b888', R() * W, hz + 2 + R() * (H - hz - 3), 4, 1);
  if (S.far === 'peak') for (let k = 0; k < 6; k++) rect('#b8c8dc', R() * W, hz + 2 + R() * (H - hz - 3), 6 + R() * 8, 1);
  if (S.far === 'trees' || S.far === 'hills') for (let k = 0; k < 6; k++) { const px = R() * W, py = hz + 3 + R() * (H - hz - 4); rect('#3f8a35', px, py, 1, 2); rect('#3f8a35', px + 2, py, 1, 2); rect(['#ffd447', '#ff7fa8', '#ffffff'][k % 3], px + 1, py - 1, 1, 1); }
}
// anchor points (the bottom centre of each unit) for n units in a zone of the ground: columns of up to 2 (3 or 4 when crowded), every other column
// half a row lower; the first column is at the back for the enemies (left) and nearest you for your creatures (right). s: the sprite's size, a
// multiple of 16
function wildsSlots(n, x0, x1, y0, y1, fromRight) {
  if (!n) return [];
  const rows = n <= 2 ? n : n <= 4 ? 2 : n <= 9 ? 3 : 4, cols = Math.ceil(n / rows), cw = (x1 - x0) / cols, uh = (y1 - y0) / (rows + (cols > 1 ? 0.5 : 0));
  const k = Math.max(2, Math.min(5, Math.floor(Math.min(uh - 36, cw - 6) / 16))), w = Math.max(16 * k, Math.min(cw - 4, 120)), out = [];
  for (let i = 0; i < n; i++) { const c = Math.floor(i / rows), r = i % rows, inCol = Math.min(rows, n - c * rows);
    out.push({ x: fromRight ? x1 - cw * (c + 0.5) : x0 + cw * (c + 0.5), y: y0 + uh * ((rows - inCol) / 2 + r + 1) + (c % 2 ? uh / 2 : 0), w, s: 16 * k }); }
  return out;
}
const wildsPops = L => L.map((x, k) => h('span', { class: 'wd-pop' + (x.heal ? ' heal' : ''), style: `--k:${k}`, text: x.t || String(x.n) }));
// a creature on the battle scene; a ghost is one that just fell, fading out where it stood (it can't be tapped)
function wildsUnitEl(D, c, at, ghost) {
  const hpMax = wHPMax(c), hp = Math.max(0, hpMax - c.dmg), blk = !c.foe ? wildsBlockOf(D, c.id) : null, blockers = c.foe ? (D.blocks[c.id] || []) : [];
  const hits = D.hits.filter(x => x.id === c.id), sick = !c.foe && c.sick && !wHas(c, 'haste'), cls = [ghost ? 'wd-ghost' : 'wd-unit', c.foe ? 'foe' : 'mine'];
  if (c.boss) cls.push('boss');
  if (!ghost) {
    if (c.tapped) cls.push('tapped'); if (D.sel === c.id) cls.push('sel');
    if (D.pend && wildsLegal(D, D.pend.fx[D.pend.got.length]).includes(c)) cls.push('tgt');
    if (c.foe && D.attackers.includes(c.id)) cls.push('att'); if (blk) cls.push('blk'); if (hits.some(x => !x.heal)) cls.push('hit');
    if (D.lunge.includes(c.id)) cls.push('lunge');
  }
  const st = c.foe ? (D.attackers.includes(c.id) ? (blockers.length ? 'blocked' : 'attacking') : '') : blk ? 'blocking' : c.tapped ? 'tapped' : sick ? 'new' : '';
  const full = c.foe ? (D.attackers.includes(c.id) ? (blockers.length ? 'blocked by ' + blockers.map(id => (D.mine.find(x => x.id === id) || {}).name).join(', ') : 'attacking you') : '')
    : blk ? 'blocks ' + (D.foes.find(x => x.id === blk) || {}).name : c.tapped ? 'tapped' : sick ? 'just arrived' : 'ready';
  const label = `${c.foe ? '' : 'Your '}${c.name} ${wP(c)}/${wT(c)}, HP ${hp} of ${hpMax}${c.kw.length ? ', ' + c.kw.join(', ') : ''}${c.boss ? `, ${c.lives} li${c.lives === 1 ? 'fe' : 'ves'}` : ''}${full ? ', ' + full : ''}`;
  return h('div', { class: cls.join(' '), 'data-id': ghost ? null : c.id, role: ghost ? null : 'button', tabindex: ghost ? null : '0', 'aria-label': ghost ? null : label, 'aria-hidden': ghost ? 'true' : null, title: ghost ? null : label,
      style: `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px;width:${Math.round(at.w)}px;z-index:${Math.round(at.y)};--s:${at.s}px;--d:${(c.id % 7) * 0.13}s`, onclick: ghost ? null : () => wildsUnitClick(c.id) },
    st ? h('span', { class: 'wd-st', text: st }) : null,
    h('span', { class: 'wd-body' }, wildsSpriteCv(c)),
    h('span', { class: 'wd-plate' }, h('b', { class: 'wd-name', text: c.name }),
      h('span', { class: 'wd-stat' }, h('span', { class: 'wd-pt', text: `${wP(c)}/${wT(c)}` }), h('span', { class: 'wd-hp' }, h('i', { style: `width:${Math.round(hp / Math.max(1, hpMax) * 100)}%` })), h('span', { class: 'wd-hpn', text: String(hp) })),
      c.boss ? h('span', { class: 'wd-lives', text: '♥'.repeat(Math.max(0, c.lives)) }) : null, c.kw.length ? h('span', { class: 'wd-kw', text: c.kw.join(', ') }) : null),
    !ghost && !c.foe && c.mana ? h('button', { class: 'wd-mana', text: `Tap: +${c.mana} mana`, disabled: c.tapped || sick || (D.phase !== 'main' && D.phase !== 'block'), onclick: e => { e.stopPropagation(); wildsTapMana(c.id); wildsRender(); } }) : null,
    ...wildsPops(hits));
}
// you, at the far right facing the enemies, in the outfit you wear in town
function wildsHeroEl(D, at) {
  const hits = D.hits.filter(x => x.id === 'you'), cv = document.createElement('canvas'); cv.width = 12; cv.height = 12; cv.className = 'wd-spr';
  townSprite(cv.getContext('2d'), TOWN_HERO.side[0], townHeroPal(), 0, 0, 1, true);
  return h('div', { class: 'wd-hero' + (hits.some(x => !x.heal) ? ' hit' : '') + (D.phase === 'lost' ? ' down' : ''), role: 'img', 'aria-label': `You, ${D.life} life`, style: `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px;width:${Math.round(at.w)}px;z-index:${Math.round(at.y)};--s:${at.s}px` },
    h('span', { class: 'wd-body' }, cv), h('span', { class: 'wd-plate' }, h('b', { class: 'wd-name', text: 'You' }), h('span', { class: 'wd-life', text: `♥ ${D.life}` })), ...wildsPops(hits));
}
// lays out the scene in the stage's own size, in pixels: the backdrop at a third of it (so each of its pixels is 3 by 3), then everyone on the ground
function wildsStage(D, stage) {
  const W = stage.clientWidth || 360, H = stage.clientHeight || 240;
  const cv = h('canvas', { class: 'wd-bg', width: Math.max(80, Math.round(W / 3)), height: Math.max(50, Math.round(H / 3)), 'aria-hidden': 'true' }); wildsDrawScene(cv, D.enc.scene);
  const list = (L, foe) => { const out = L.map(c => [c, false]); for (const f of (D.fell || []).filter(f => !!f.c.foe === foe).sort((a, b) => a.at - b.at)) out.splice(Math.min(f.at, out.length), 0, [f.c, true]); return out; };
  const foes = list(D.foes, true), mine = list(D.mine, false), y0 = H * 0.24, y1 = H * 0.97, fx1 = W * 0.5, kids = [cv]; let fx0 = W * 0.02;
  if (foes.length && foes[0][0].boss) {   // a boss stands at the back, larger, with the rest in front of it
    const bw = foes.length > 1 ? (fx1 - fx0) * 0.42 : fx1 - fx0, k = Math.max(3, Math.min(7, Math.floor(Math.min((y1 - y0) * 0.8 - 40, bw - 8) / 16)));
    const [b, ghost] = foes.shift(); kids.push(wildsUnitEl(D, b, { x: fx0 + bw / 2, y: (y0 + y1) / 2 + (16 * k + 40) / 2, w: Math.max(16 * k, Math.min(bw - 4, 150)), s: 16 * k }, ghost)); fx0 += bw;
  }
  wildsSlots(foes.length, fx0, fx1, y0, y1, false).forEach((at, i) => kids.push(wildsUnitEl(D, foes[i][0], at, foes[i][1])));
  if (mine.length) wildsSlots(mine.length, W * 0.51, W * 0.8, y0, y1, true).forEach((at, i) => kids.push(wildsUnitEl(D, mine[i][0], at, mine[i][1])));
  else kids.push(h('span', { class: 'wd-empty', style: `left:${Math.round(W * 0.655)}px;top:${Math.round(H * 0.62)}px`, text: 'Your creatures stand here' }));
  const hk = Math.max(3, Math.min(6, Math.floor(Math.min(H * 0.32, W * 0.13) / 12)));
  kids.push(wildsHeroEl(D, { x: W * 0.905, y: H * 0.86, w: Math.max(12 * hk, W * 0.16), s: 12 * hk }));
  stage.replaceChildren(...kids);
}
// a new window size lays the scene out again (with no numbers or steps replayed)
let wildsResizeT = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(wildsResizeT); wildsResizeT = requestAnimationFrame(() => { const D = wildsDuel, st = document.querySelector('#wdBox .wd-stage'); if (D && st) wildsStage(D, st); }); });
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
  const stage = h('div', { class: 'wd-stage' + (D.phase === 'block' ? ' attack' : '') });
  box.replaceChildren(stage,
    h('div', { class: 'wd-cmd' },
      h('div', { class: 'wd-log', 'aria-live': 'polite' }, ...D.log.slice(0, 3).map(s => h('p', { text: s }))),
      h('div', { class: 'wd-me' }, h('span', { class: 'wd-manab' }, h('span', { text: `Mana ${D.mana}/${D.max} ` }), h('span', { class: 'wd-pips' }, ...pips)), h('span', { class: 'wd-lib', text: `Library ${D.lib.length}` })),
      h('p', { class: 'wd-prompt', text: wildsPrompt(D) }), D.why ? h('p', { class: 'wd-why', text: D.why }) : null),
    h('div', { class: 'wd-hand' }, ...D.hand.map((n, i) => { const r = wildsRead(n), why = (D.phase === 'main' || D.phase === 'block') ? wildsCanCast(D, i) : 'the duel is over';
      return h('button', { class: 'wd-card ' + wildsColCls(r) + (why ? ' no' : ''), 'data-i': i, title: why ? `${n}: ${why}` : `Cast ${n}`, onclick: () => wildsHandClick(i) },
        h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('b', { text: n }), h('span', { class: 'wd-ctext', text: wildsCardText(r) })); })),
    h('div', { class: 'wd-acts' }, ...acts));
  wildsStage(D, stage);
  D.hits = []; D.why = ''; D.lunge = []; D.fell = [];
  if ((D.phase === 'won' || D.phase === 'lost') && !document.querySelector('#wildsRoot .town-dlg')) wildsEndDlg();
}
function wildsEndDlg() {
  const D = wildsDuel, E = D.enc, R = D.reward;
  if (D.phase === 'won') {
    const head = E.kind === 'boss' ? `You beat ${E.foes[0]}, the boss of ${E.name}.` : E.kind === 'shrine' ? `You beat ${E.foes[0]}, the Spirit Dragon!` : E.kind === 'guard' ? 'The way is clear.' : `You beat ${wildsList(E.foes)}.`;
    const emblem = E.kind === 'boss' && R.first ? `You earn the emblem of ${(WILDS_REGIONS.find(r => r.id === E.region) || {}).name}.` : '';
    wildsDialog('Victory!', [head, `+${R.coins} coins${R.pack ? ' and a pack: open it at the Card Shop in town' : ''}.`, R.card ? `You found a card: ${R.card}. It is in your Wilds deck.` : '', emblem].filter(Boolean),
      [{ text: 'Back to the Wilds', primary: true, fn: () => wwBack(D) }], null, true);
  } else wildsDialog('Beaten', [D.endWhy || 'You were beaten.', E.kind === 'wild' ? 'You wake up at the camp at the Crossroads. Nothing is lost.' : 'You wake up outside. Nothing is lost: try again whenever you like.'], [{ text: 'Back to the Wilds', primary: true, fn: () => wwBack(D) }], null, true);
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
  const st = wildsState(), em = st.bosses.filter(id => id !== 'S').length;
  townDialog('The Wilds', null, ['Past the east gate lie the Wilds: five lands round the Crossroads, one for each colour of Magic. Creatures lurk in the wild ground, and each land hides a dungeon with a boss. Beat them in turn-based duels with your Wilds cards: every win pays coins.',
    em ? `Emblems: ${em} of 5.${em === 5 ? ' The shrine at the Crossroads is waking.' : ''}` : 'Roads are safe. Start in the green Deepwood, west of the Crossroads: the lands get harder from there.'], [{ text: 'Set out', primary: true, fn: openWilds }]);
}
