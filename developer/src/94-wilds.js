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
//  - Only cards whose whole rules text the Wilds reads are used (wildsRead): the keywords below, damage, destroy/exile, +N/+N, life, draw,
//    +1/+1 counters, tokens, "When this creature enters, ..." and "{T}: Add ...". Anything else is left out, with the reason shown.
//  - v0.99.129 The Wilds has its own cards, apart from your decks and the Archive: you start with the starter deck's cards and buy more for coins at
//    the Card Shop in town (WILDS_SHOP, up to 4 of each); your Wilds deck is built from them. The duel is a side view: the enemies on the left, your
//    creatures in front of you, and you on the right.
const WILDS_KEY = 'mtgpt.wilds', WILDS_MIN_DECK = 15, WILDS_DECK_MAX = 28;   // v0.99.138 a Wilds deck holds 15 to 28 cards
// why a Wilds deck can't fight ('' = it can)
const wildsDeckShort = n => n < WILDS_MIN_DECK ? `A deck needs ${WILDS_MIN_DECK} cards (yours has ${n})` : n > WILDS_DECK_MAX ? `A deck holds at most ${WILDS_DECK_MAX} cards (yours has ${n}): take some out in Deck` : '';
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
  // v0.99.136 the creatures of the Open World's lands, dungeons and bosses (src/95-open-world.js)
  'Giant Spider': { p: 2, t: 4, kw: ['reach'], ty: 'Creature — Spider', col: ['G'] },
  'Centaur Courser': { p: 3, t: 3, kw: [], ty: 'Creature — Centaur Warrior', col: ['G'] },
  'Kalonian Tusker': { p: 3, t: 3, kw: [], ty: 'Creature — Beast', col: ['G'] },
  'Colossal Dreadmaw': { p: 6, t: 6, kw: ['trample'], ty: 'Creature — Dinosaur', col: ['G'] },
  'Raging Goblin': { p: 1, t: 1, kw: ['haste'], ty: 'Creature — Goblin Berserker', col: ['R'] },
  'Gray Ogre': { p: 2, t: 2, kw: [], ty: 'Creature — Ogre', col: ['R'] },
  'Boggart Brute': { p: 3, t: 2, kw: ['menace'], ty: 'Creature — Goblin Warrior', col: ['R'] },
  'Lightning Elemental': { p: 4, t: 1, kw: ['haste'], ty: 'Creature — Elemental', col: ['R'] },
  'Volcanic Dragon': { p: 4, t: 4, kw: ['flying', 'haste'], ty: 'Creature — Dragon', col: ['R'] },
  'Savannah Lions': { p: 2, t: 1, kw: [], ty: 'Creature — Cat', col: ['W'] },
  'Elite Vanguard': { p: 2, t: 1, kw: [], ty: 'Creature — Human Soldier', col: ['W'] },
  'Glory Seeker': { p: 2, t: 2, kw: [], ty: 'Creature — Human Soldier', col: ['W'] },
  'Youthful Knight': { p: 2, t: 1, kw: ['first strike'], ty: 'Creature — Human Knight', col: ['W'] },
  'Mesa Unicorn': { p: 2, t: 2, kw: ['lifelink'], ty: 'Creature — Unicorn', col: ['W'] },
  'Knight of Meadowgrain': { p: 2, t: 2, kw: ['first strike', 'lifelink'], ty: 'Creature — Kithkin Knight', col: ['W'] },
  'Serra Angel': { p: 4, t: 4, kw: ['flying', 'vigilance'], ty: 'Creature — Angel', col: ['W'] },
  'Walking Corpse': { p: 2, t: 2, kw: [], ty: 'Creature — Zombie', col: ['B'] },
  'Bog Imp': { p: 1, t: 1, kw: ['flying'], ty: 'Creature — Imp', col: ['B'] },
  'Child of Night': { p: 2, t: 1, kw: ['lifelink'], ty: 'Creature — Vampire', col: ['B'] },
  'Deathgaze Cockatrice': { p: 2, t: 2, kw: ['flying', 'deathtouch'], ty: 'Creature — Cockatrice', col: ['B'] },
  'Vampire Nighthawk': { p: 2, t: 3, kw: ['flying', 'deathtouch', 'lifelink'], ty: 'Creature — Vampire Shaman', col: ['B'] },
  'Coral Merfolk': { p: 2, t: 1, kw: [], ty: 'Creature — Merfolk', col: ['U'] },
  'Storm Crow': { p: 1, t: 2, kw: ['flying'], ty: 'Creature — Bird', col: ['U'] },
  'Tolarian Scholar': { p: 2, t: 3, kw: [], ty: 'Creature — Human Wizard', col: ['U'] },
  'Air Elemental': { p: 4, t: 4, kw: ['flying'], ty: 'Creature — Elemental', col: ['U'] },
  'Mahamoti Djinn': { p: 5, t: 6, kw: ['flying'], ty: 'Creature — Djinn', col: ['U'] },
  // v0.99.140 the lands that open later, the legends and what they give (src/95-open-world-lands.js)
  'Balduvian Bears': { p: 2, t: 2, kw: [], ty: 'Creature — Bear', col: ['G'] },
  'Balduvian Barbarians': { p: 3, t: 2, kw: [], ty: 'Creature — Human Barbarian', col: ['R'] },
  'Barbarian Horde': { p: 3, t: 3, kw: [], ty: 'Creature — Human Barbarian Soldier', col: ['R'] },
  'Summit Prowler': { p: 4, t: 3, kw: [], ty: 'Creature — Yeti', col: ['R'] },
  'Thornhide Wolves': { p: 4, t: 5, kw: [], ty: 'Creature — Wolf', col: ['G'] },
  'Icehide Golem': { p: 2, t: 2, kw: [], ty: 'Snow Artifact Creature — Golem', col: [] },
  'Frost Ogre': { p: 5, t: 3, kw: [], ty: 'Creature — Ogre Warrior', col: ['R'] },
  'Voiceless Spirit': { p: 2, t: 1, kw: ['flying', 'first strike'], ty: 'Creature — Spirit', col: ['W'] },
  'The Lady of the Mountain': { p: 5, t: 5, kw: [], ty: 'Legendary Creature — Giant', col: ['R', 'G'] },
  'Memnite': { p: 1, t: 1, kw: [], ty: 'Artifact Creature — Construct', col: [] },
  'Bronze Sable': { p: 2, t: 1, kw: [], ty: 'Artifact Creature — Sable', col: [] },
  'Alpha Myr': { p: 2, t: 1, kw: [], ty: 'Artifact Creature — Myr', col: [] },
  'Yotian Soldier': { p: 1, t: 4, kw: ['vigilance'], ty: 'Artifact Creature — Soldier', col: [] },
  'Snare Thopter': { p: 3, t: 2, kw: ['flying', 'haste'], ty: 'Artifact Creature — Thopter', col: [] },
  'Coiled Tinviper': { p: 2, t: 1, kw: ['first strike'], ty: 'Artifact Creature — Snake', col: [] },
  'Stone Golem': { p: 4, t: 4, kw: [], ty: 'Artifact Creature — Golem', col: [] },
  'Phyrexian Hulk': { p: 5, t: 4, kw: [], ty: 'Artifact Creature — Phyrexian Golem', col: [] },
  'Glass Golem': { p: 6, t: 2, kw: [], ty: 'Artifact Creature — Golem', col: [] },
  'Anvilwrought Raptor': { p: 2, t: 1, kw: ['flying', 'first strike'], ty: 'Artifact Creature — Bird', col: [] },
  'Obsianus Golem': { p: 4, t: 6, kw: [], ty: 'Artifact Creature — Golem', col: [] },
  'Gold-Forged Sentinel': { p: 4, t: 4, kw: ['flying'], ty: 'Artifact Creature — Chimera', col: [] },
  'Dancing Scimitar': { p: 1, t: 5, kw: ['flying'], ty: 'Artifact Creature — Spirit', col: [] },
  'Iron Giant': { p: 6, t: 6, kw: ['reach', 'vigilance', 'trample'], ty: 'Artifact Creature — Demon', col: [] },
  'Vorstclaw': { p: 7, t: 7, kw: [], ty: 'Creature — Elemental Horror', col: ['G'] },
  'Nether Horror': { p: 4, t: 2, kw: [], ty: 'Creature — Horror', col: ['B'] },
  'Duskdale Wurm': { p: 7, t: 7, kw: ['trample'], ty: 'Creature — Wurm', col: ['G'] },
  'Brimstone Dragon': { p: 6, t: 6, kw: ['flying', 'haste'], ty: 'Creature — Dragon', col: ['R'] },
  'Angel of Retribution': { p: 5, t: 5, kw: ['flying', 'first strike'], ty: 'Creature — Angel', col: ['W'] },
  'Djinn of the Lamp': { p: 5, t: 6, kw: ['flying'], ty: 'Creature — Djinn', col: ['U'] },
  'Kederekt Creeper': { p: 2, t: 3, kw: ['menace', 'deathtouch'], ty: 'Creature — Horror', col: ['U', 'B', 'R'] },
  'Goliath Sphinx': { p: 8, t: 7, kw: ['flying'], ty: 'Creature — Sphinx', col: ['U'] },
  'Quilled Slagwurm': { p: 8, t: 8, kw: [], ty: 'Creature — Phyrexian Wurm', col: ['G'] },
  'Archangel': { p: 5, t: 5, kw: ['flying', 'vigilance'], ty: 'Creature — Angel', col: ['W'] },
  'Rorix Bladewing': { p: 6, t: 5, kw: ['flying', 'haste'], ty: 'Legendary Creature — Dragon', col: ['R'] },
  'Fusion Elemental': { p: 8, t: 8, kw: [], ty: 'Creature — Elemental', col: ['W', 'U', 'B', 'R', 'G'] },
  'Jasmine Boreal': { p: 4, t: 5, kw: [], ty: 'Legendary Creature — Human', col: ['W', 'G'] },
  'Barktooth Warbeard': { p: 6, t: 5, kw: [], ty: 'Legendary Creature — Human Warrior', col: ['B', 'R'] },
  'Tobias Andrion': { p: 4, t: 4, kw: [], ty: 'Legendary Creature — Human Advisor', col: ['W', 'U'] },
  'Sivitri Scarzam': { p: 6, t: 4, kw: [], ty: 'Legendary Creature — Human', col: ['U', 'B'] },
  'Ramirez DePietro': { p: 4, t: 3, kw: ['first strike'], ty: 'Legendary Creature — Human Pirate', col: ['U', 'B'] },
  'Kasimir the Lone Wolf': { p: 5, t: 3, kw: [], ty: 'Legendary Creature — Human Warrior', col: ['W', 'U'] },
  'Jedit Ojanen': { p: 5, t: 5, kw: [], ty: 'Legendary Creature — Cat Warrior', col: ['W', 'U'] },
  'Yargle and Multani': { p: 18, t: 6, kw: [], ty: 'Legendary Creature — Frog Spirit Elemental', col: ['B', 'G'] },
  // the creatures that come out at night, and the ones bounties are posted for (src/95-open-world-lands.js: night and hunts)
  'Ambush Viper': { p: 2, t: 1, kw: ['flash', 'deathtouch'], ty: 'Creature — Snake', col: ['G'] },
  'Bounding Wolf': { p: 3, t: 2, kw: ['flash', 'reach'], ty: 'Creature — Wolf', col: ['G'] },
  'Lightning Hounds': { p: 3, t: 2, kw: ['first strike'], ty: 'Creature — Dog', col: ['R'] },
  'Raging Poltergeist': { p: 6, t: 1, kw: [], ty: 'Creature — Spirit', col: ['R'] },
  'Ghostly Sentinel': { p: 3, t: 3, kw: ['flying', 'vigilance'], ty: 'Creature — Kor Spirit', col: ['W'] },
  'Starlit Angel': { p: 3, t: 4, kw: ['flying'], ty: 'Creature — Angel', col: ['W'] },
  'Arrogant Vampire': { p: 4, t: 3, kw: ['flying'], ty: 'Creature — Vampire', col: ['B'] },
  'Douser of Lights': { p: 4, t: 5, kw: [], ty: 'Creature — Horror', col: ['B'] },
  'Phantom Monster': { p: 3, t: 3, kw: ['flying'], ty: 'Creature — Illusion', col: ['U'] },
  'Stormrider Spirit': { p: 3, t: 3, kw: ['flash', 'flying'], ty: 'Creature — Spirit', col: ['U'] },
  'Russet Wolves': { p: 3, t: 3, kw: [], ty: 'Creature — Wolf', col: ['R'] },
  'Bonebreaker Giant': { p: 4, t: 4, kw: [], ty: 'Creature — Giant', col: ['R'] },
  'Lumengrid Gargoyle': { p: 4, t: 4, kw: ['flying'], ty: 'Artifact Creature — Gargoyle', col: [] },
  'Pilgrim of the Fires': { p: 6, t: 4, kw: ['first strike', 'trample'], ty: 'Artifact Creature — Golem', col: [] },
  'Feral Abomination': { p: 5, t: 5, kw: ['deathtouch'], ty: 'Creature — Thrull', col: ['B'] },
  'Eldrazi Devastator': { p: 8, t: 9, kw: ['trample'], ty: 'Creature — Eldrazi', col: [] },
  'Greater Basilisk': { p: 3, t: 5, kw: ['deathtouch'], ty: 'Creature — Basilisk', col: ['G'] },
  'Terrian, World Tyrant': { p: 9, t: 7, kw: [], ty: 'Legendary Creature — Dinosaur Ooze', col: ['G'] },
  'Tyrox, Saurid Tyrant': { p: 4, t: 1, kw: [], ty: 'Legendary Creature — Dinosaur Warrior', col: ['R'] },
  'Ripscale Predator': { p: 6, t: 5, kw: ['menace'], ty: 'Creature — Dinosaur', col: ['R'] },
  'Sundial, Dawn Tyrant': { p: 3, t: 3, kw: [], ty: 'Legendary Artifact Creature — Construct', col: ['W'] },
  'Jhovall Queen': { p: 4, t: 7, kw: ['vigilance'], ty: 'Creature — Cat Rebel', col: ['W'] },
  'Kalakscion, Hunger Tyrant': { p: 7, t: 2, kw: [], ty: 'Legendary Creature — Crocodile', col: ['B'] },
  'Yargle, Glutton of Urborg': { p: 9, t: 3, kw: [], ty: 'Legendary Creature — Frog Spirit', col: ['B'] },
  'Caelorna, Coral Tyrant': { p: 0, t: 8, kw: [], ty: 'Legendary Creature — Octopus', col: ['U'] },
  'Serra Sphinx': { p: 4, t: 4, kw: ['flying', 'vigilance'], ty: 'Creature — Sphinx', col: ['U'] },
  'Galewind Moose': { p: 6, t: 6, kw: ['flash', 'reach', 'vigilance', 'trample'], ty: 'Creature — Elemental Elk', col: ['G'] },
  'Trained Orgg': { p: 6, t: 6, kw: [], ty: 'Creature — Orgg', col: ['R'] },
  'Razorfield Thresher': { p: 6, t: 4, kw: [], ty: 'Artifact Creature — Construct', col: [] },
  'Hexplate Golem': { p: 5, t: 7, kw: [], ty: 'Artifact Creature — Golem', col: [] },
  'Quakestrider Ceratops': { p: 12, t: 8, kw: [], ty: 'Creature — Dinosaur', col: ['G'] },
  'Risen Sanctuary': { p: 8, t: 8, kw: ['vigilance'], ty: 'Creature — Elemental', col: ['W', 'G'] },
  // v0.99.154 the six lands past the five (src/95-open-world-lands.js): Benalia, Kinsbaile, Sea Gate, the Hedron Fields, Thraben and Naktamun
  'Suntail Hawk': { p: 1, t: 1, kw: ['flying'], ty: 'Creature — Bird', col: ['W'] },
  'Benalish Knight': { p: 2, t: 2, kw: ['flash', 'first strike'], ty: 'Creature — Human Knight', col: ['W'] },
  'Llanowar Elves': { p: 1, t: 1, kw: [], ty: 'Creature — Elf Druid', col: ['G'] },
  'Mammoth Spider': { p: 3, t: 5, kw: ['reach'], ty: 'Creature — Spider', col: ['G'] },
  'Elvish Warrior': { p: 2, t: 3, kw: [], ty: 'Creature — Elf Warrior', col: ['G'] },
  'Leaf Gilder': { p: 2, t: 1, kw: [], ty: 'Creature — Elf Druid', col: ['G'] },
  'Plover Knights': { p: 3, t: 3, kw: ['flying', 'first strike'], ty: 'Creature — Kithkin Knight', col: ['W'] },
  'Moonglove Winnower': { p: 2, t: 3, kw: ['deathtouch'], ty: 'Creature — Elf Rogue', col: ['B'] },
  'Ironroot Treefolk': { p: 3, t: 5, kw: [], ty: 'Creature — Treefolk', col: ['G'] },
  'Merfolk of the Pearl Trident': { p: 1, t: 1, kw: [], ty: 'Creature — Merfolk', col: ['U'] },
  'Coral Eel': { p: 2, t: 1, kw: [], ty: 'Creature — Fish', col: ['U'] },
  'Horned Turtle': { p: 1, t: 4, kw: [], ty: 'Creature — Turtle', col: ['U'] },
  'Kraken Hatchling': { p: 0, t: 4, kw: [], ty: 'Creature — Kraken', col: ['U'] },
  'Snapping Drake': { p: 3, t: 2, kw: ['flying'], ty: 'Creature — Drake', col: ['U'] },
  'Giant Octopus': { p: 3, t: 3, kw: [], ty: 'Creature — Octopus', col: ['U'] },
  'Fortress Crab': { p: 1, t: 6, kw: [], ty: 'Creature — Crab', col: ['U'] },
  'Sky Ruin Drake': { p: 2, t: 5, kw: ['flying'], ty: 'Creature — Drake', col: ['U'] },
  'Giant Scorpion': { p: 1, t: 3, kw: ['deathtouch'], ty: 'Creature — Scorpion', col: ['B'] },
  'Shatterskull Giant': { p: 4, t: 3, kw: [], ty: 'Creature — Giant Warrior', col: ['R'] },
  'Leatherback Baloth': { p: 4, t: 5, kw: [], ty: 'Creature — Beast', col: ['G'] },
  'Chapel Geist': { p: 2, t: 3, kw: ['flying'], ty: 'Creature — Spirit', col: ['W'] },
  'Markov Patrician': { p: 3, t: 1, kw: ['lifelink'], ty: 'Creature — Vampire', col: ['B'] },
  'Abbey Griffin': { p: 2, t: 2, kw: ['flying', 'vigilance'], ty: 'Creature — Griffin', col: ['W'] },
  'Thraben Purebloods': { p: 3, t: 5, kw: [], ty: 'Creature — Dog', col: ['W'] },
  'Kindercatch': { p: 6, t: 6, kw: [], ty: 'Creature — Spirit', col: ['G'] },
  'Hollowhenge Beast': { p: 5, t: 5, kw: [], ty: 'Creature — Beast', col: ['G'] },
  'Dune Beetle': { p: 1, t: 4, kw: [], ty: 'Creature — Insect', col: ['B'] },
  'Cursed Minotaur': { p: 3, t: 2, kw: ['menace'], ty: 'Creature — Zombie Minotaur', col: ['B'] },
  'Pouncing Cheetah': { p: 3, t: 2, kw: ['flash'], ty: 'Creature — Cat', col: ['G'] },
  'Colossapede': { p: 5, t: 5, kw: [], ty: 'Creature — Insect', col: ['G'] },
  'Sir Shandlar of Eberyn': { p: 4, t: 7, kw: [], ty: 'Legendary Creature — Human Knight', col: ['W', 'G'] },
  'Torsten Von Ursus': { p: 5, t: 5, kw: [], ty: 'Legendary Creature — Human Soldier', col: ['W', 'G'] },
  'Lady Orca': { p: 7, t: 4, kw: [], ty: 'Legendary Creature — Demon', col: ['B', 'R'] },
  'Jerrard of the Closed Fist': { p: 6, t: 5, kw: [], ty: 'Legendary Creature — Human Knight', col: ['R', 'G'] },
  'Palladia-Mors': { p: 7, t: 7, kw: ['flying', 'trample'], ty: 'Legendary Creature — Elder Dragon', col: ['W', 'R', 'G'] },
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
  // v0.99.136 the Power Nine: 1,000 coins each, one of each in a deck
  'Black Lotus': { t: 'Artifact', mc: '{0}', cmc: 0, tx: '{T}, Sacrifice this artifact: Add three mana of any one color.', col: [] },
  'Mox Pearl': { t: 'Artifact', mc: '{0}', cmc: 0, tx: '{T}: Add {W}.', col: [] },
  'Mox Sapphire': { t: 'Artifact', mc: '{0}', cmc: 0, tx: '{T}: Add {U}.', col: [] },
  'Mox Jet': { t: 'Artifact', mc: '{0}', cmc: 0, tx: '{T}: Add {B}.', col: [] },
  'Mox Ruby': { t: 'Artifact', mc: '{0}', cmc: 0, tx: '{T}: Add {R}.', col: [] },
  'Mox Emerald': { t: 'Artifact', mc: '{0}', cmc: 0, tx: '{T}: Add {G}.', col: [] },
  'Ancestral Recall': { t: 'Instant', mc: '{U}', cmc: 1, tx: 'Target player draws three cards.', col: ['U'] },
  'Time Walk': { t: 'Sorcery', mc: '{1}{U}', cmc: 2, tx: 'Take an extra turn after this one.', col: ['U'] },
  'Timetwister': { t: 'Sorcery', mc: '{2}{U}', cmc: 3, tx: "Each player shuffles their hand and graveyard into their library, then draws seven cards. (Then put Timetwister into its owner's graveyard.)", col: ['U'] },
  // v0.99.140 the lands that open later, the legends and what they give (src/95-open-world-lands.js)
  'Jasmine Boreal': { t: 'Legendary Creature — Human', mc: '{3}{G}{W}', cmc: 5, pt: '4/5', tx: '', col: ['W', 'G'] },
  'Barktooth Warbeard': { t: 'Legendary Creature — Human Warrior', mc: '{4}{B}{R}{R}', cmc: 7, pt: '6/5', tx: '', col: ['B', 'R'] },
  'Tobias Andrion': { t: 'Legendary Creature — Human Advisor', mc: '{3}{W}{U}', cmc: 5, pt: '4/4', tx: '', col: ['W', 'U'] },
  'Sivitri Scarzam': { t: 'Legendary Creature — Human', mc: '{5}{U}{B}', cmc: 7, pt: '6/4', tx: '', col: ['U', 'B'] },
  'Ramirez DePietro': { t: 'Legendary Creature — Human Pirate', mc: '{3}{U}{B}{B}', cmc: 6, pt: '4/3', tx: 'First strike', col: ['U', 'B'] },
  'Kasimir the Lone Wolf': { t: 'Legendary Creature — Human Warrior', mc: '{4}{W}{U}', cmc: 6, pt: '5/3', tx: '', col: ['W', 'U'] },
  'Jedit Ojanen': { t: 'Legendary Creature — Cat Warrior', mc: '{4}{W}{W}{U}', cmc: 7, pt: '5/5', tx: '', col: ['W', 'U'] },
  'Yargle and Multani': { t: 'Legendary Creature — Frog Spirit Elemental', mc: '{3}{B}{B}{G}', cmc: 6, pt: '18/6', tx: '', col: ['B', 'G'] },
  'The Lady of the Mountain': { t: 'Legendary Creature — Giant', mc: '{4}{R}{G}', cmc: 6, pt: '5/5', tx: '', col: ['R', 'G'] },
  'Iron Giant': { t: 'Artifact Creature — Demon', mc: '{7}', cmc: 7, pt: '6/6', tx: 'Reach, vigilance, trample', col: [] },
  'Fusion Elemental': { t: 'Creature — Elemental', mc: '{W}{U}{B}{R}{G}', cmc: 5, pt: '8/8', tx: '', col: ['W', 'U', 'B', 'R', 'G'] },
  'Isamaru, Hound of Konda': { t: 'Legendary Creature — Dog', mc: '{W}', cmc: 1, pt: '2/2', tx: '', col: ['W'] },
  'Memnite': { t: 'Artifact Creature — Construct', mc: '{0}', cmc: 0, pt: '1/1', tx: '', col: [] },
  'Snare Thopter': { t: 'Artifact Creature — Thopter', mc: '{4}', cmc: 4, pt: '3/2', tx: 'Flying, haste', col: [] },
  'Gold-Forged Sentinel': { t: 'Artifact Creature — Chimera', mc: '{6}', cmc: 6, pt: '4/4', tx: 'Flying', col: [] },
  'Thornhide Wolves': { t: 'Creature — Wolf', mc: '{4}{G}', cmc: 5, pt: '4/5', tx: '', col: ['G'] },
  'Frost Ogre': { t: 'Creature — Ogre Warrior', mc: '{3}{R}{R}', cmc: 5, pt: '5/3', tx: '', col: ['R'] },
  'Duskdale Wurm': { t: 'Creature — Wurm', mc: '{5}{G}{G}', cmc: 7, pt: '7/7', tx: 'Trample (This creature can deal excess combat damage to the player or planeswalker it\'s attacking.)', col: ['G'] },
  'Archangel': { t: 'Creature — Angel', mc: '{5}{W}{W}', cmc: 7, pt: '5/5', tx: 'Flying, vigilance', col: ['W'] },
  'Goliath Sphinx': { t: 'Creature — Sphinx', mc: '{5}{U}{U}', cmc: 7, pt: '8/7', tx: 'Flying', col: ['U'] },
  'Rorix Bladewing': { t: 'Legendary Creature — Dragon', mc: '{3}{R}{R}{R}', cmc: 6, pt: '6/5', tx: 'Flying, haste', col: ['R'] },
  // found at night and on bounties in the Open World (src/95-open-world-night.js, src/95-open-world-bounties.js)
  'Ambush Viper': { t: 'Creature — Snake', mc: '{1}{G}', cmc: 2, pt: '2/1', tx: 'Flash\nDeathtouch', col: ['G'] },
  'Bounding Wolf': { t: 'Creature — Wolf', mc: '{2}{G}', cmc: 3, pt: '3/2', tx: 'Flash\nReach', col: ['G'] },
  'Lightning Hounds': { t: 'Creature — Dog', mc: '{2}{R}{R}', cmc: 4, pt: '3/2', tx: 'First strike', col: ['R'] },
  'Raging Poltergeist': { t: 'Creature — Spirit', mc: '{4}{R}', cmc: 5, pt: '6/1', tx: '', col: ['R'] },
  'Ghostly Sentinel': { t: 'Creature — Kor Spirit', mc: '{4}{W}', cmc: 5, pt: '3/3', tx: 'Flying, vigilance', col: ['W'] },
  'Starlit Angel': { t: 'Creature — Angel', mc: '{3}{W}{W}', cmc: 5, pt: '3/4', tx: 'Flying', col: ['W'] },
  'Arrogant Vampire': { t: 'Creature — Vampire', mc: '{3}{B}{B}', cmc: 5, pt: '4/3', tx: 'Flying', col: ['B'] },
  'Douser of Lights': { t: 'Creature — Horror', mc: '{4}{B}', cmc: 5, pt: '4/5', tx: '', col: ['B'] },
  'Phantom Monster': { t: 'Creature — Illusion', mc: '{3}{U}', cmc: 4, pt: '3/3', tx: 'Flying', col: ['U'] },
  'Stormrider Spirit': { t: 'Creature — Spirit', mc: '{4}{U}', cmc: 5, pt: '3/3', tx: 'Flash\nFlying', col: ['U'] },
  'Russet Wolves': { t: 'Creature — Wolf', mc: '{3}{R}', cmc: 4, pt: '3/3', tx: '', col: ['R'] },
  'Bonebreaker Giant': { t: 'Creature — Giant', mc: '{4}{R}', cmc: 5, pt: '4/4', tx: '', col: ['R'] },
  'Lumengrid Gargoyle': { t: 'Artifact Creature — Gargoyle', mc: '{6}', cmc: 6, pt: '4/4', tx: 'Flying', col: [] },
  'Pilgrim of the Fires': { t: 'Artifact Creature — Golem', mc: '{7}', cmc: 7, pt: '6/4', tx: 'First strike, trample', col: [] },
  'Feral Abomination': { t: 'Creature — Thrull', mc: '{5}{B}', cmc: 6, pt: '5/5', tx: 'Deathtouch (Any amount of damage this deals to a creature is enough to destroy it.)', col: ['B'] },
  'Eldrazi Devastator': { t: 'Creature — Eldrazi', mc: '{8}', cmc: 8, pt: '8/9', tx: 'Trample', col: [] },
  'Greater Basilisk': { t: 'Creature — Basilisk', mc: '{3}{G}{G}', cmc: 5, pt: '3/5', tx: 'Deathtouch (Any amount of damage this deals to a creature is enough to destroy it.)', col: ['G'] },
  'Terrian, World Tyrant': { t: 'Legendary Creature — Dinosaur Ooze', mc: '{2}{G}{G}{G}', cmc: 5, pt: '9/7', tx: '', col: ['G'] },
  'Tyrox, Saurid Tyrant': { t: 'Legendary Creature — Dinosaur Warrior', mc: '{1}{R}', cmc: 2, pt: '4/1', tx: '', col: ['R'] },
  'Ripscale Predator': { t: 'Creature — Dinosaur', mc: '{4}{R}{R}', cmc: 6, pt: '6/5', tx: 'Menace (This creature can\'t be blocked except by two or more creatures.)', col: ['R'] },
  'Sundial, Dawn Tyrant': { t: 'Legendary Artifact Creature — Construct', mc: '{1}{W}', cmc: 2, pt: '3/3', tx: '', col: ['W'] },
  'Jhovall Queen': { t: 'Creature — Cat Rebel', mc: '{4}{W}{W}', cmc: 6, pt: '4/7', tx: 'Vigilance', col: ['W'] },
  'Kalakscion, Hunger Tyrant': { t: 'Legendary Creature — Crocodile', mc: '{1}{B}{B}', cmc: 3, pt: '7/2', tx: '', col: ['B'] },
  'Yargle, Glutton of Urborg': { t: 'Legendary Creature — Frog Spirit', mc: '{4}{B}', cmc: 5, pt: '9/3', tx: '', col: ['B'] },
  'Caelorna, Coral Tyrant': { t: 'Legendary Creature — Octopus', mc: '{1}{U}', cmc: 2, pt: '0/8', tx: '', col: ['U'] },
  'Serra Sphinx': { t: 'Creature — Sphinx', mc: '{3}{U}{U}', cmc: 5, pt: '4/4', tx: 'Flying, vigilance', col: ['U'] },
  'Galewind Moose': { t: 'Creature — Elemental Elk', mc: '{4}{G}{G}', cmc: 6, pt: '6/6', tx: 'Flash\nReach, vigilance, trample', col: ['G'] },
  'Trained Orgg': { t: 'Creature — Orgg', mc: '{6}{R}', cmc: 7, pt: '6/6', tx: '', col: ['R'] },
  'Razorfield Thresher': { t: 'Artifact Creature — Construct', mc: '{7}', cmc: 7, pt: '6/4', tx: '', col: [] },
  'Hexplate Golem': { t: 'Artifact Creature — Golem', mc: '{7}', cmc: 7, pt: '5/7', tx: '', col: [] },
  'Quakestrider Ceratops': { t: 'Creature — Dinosaur', mc: '{3}{G}{G}{G}', cmc: 6, pt: '12/8', tx: '', col: ['G'] },
  'Risen Sanctuary': { t: 'Creature — Elemental', mc: '{5}{G}{W}', cmc: 7, pt: '8/8', tx: 'Vigilance', col: ['W', 'G'] },
  // v0.99.154 the six new lands: their creatures of the night (each can drop its own card) and their legends (beaten, they join you)
  'Elvish Warrior': { t: 'Creature — Elf Warrior', mc: '{G}{G}', cmc: 2, pt: '2/3', tx: '', col: ['G'] },
  'Ironroot Treefolk': { t: 'Creature — Treefolk', mc: '{4}{G}', cmc: 5, pt: '3/5', tx: '', col: ['G'] },
  'Merfolk of the Pearl Trident': { t: 'Creature — Merfolk', mc: '{U}', cmc: 1, pt: '1/1', tx: '', col: ['U'] },
  'Giant Octopus': { t: 'Creature — Octopus', mc: '{3}{U}', cmc: 4, pt: '3/3', tx: '', col: ['U'] },
  'Fortress Crab': { t: 'Creature — Crab', mc: '{3}{U}', cmc: 4, pt: '1/6', tx: '', col: ['U'] },
  'Shatterskull Giant': { t: 'Creature — Giant Warrior', mc: '{2}{R}{R}', cmc: 4, pt: '4/3', tx: '', col: ['R'] },
  'Kindercatch': { t: 'Creature — Spirit', mc: '{3}{G}{G}{G}', cmc: 6, pt: '6/6', tx: '', col: ['G'] },
  'Hollowhenge Beast': { t: 'Creature — Beast', mc: '{3}{G}{G}', cmc: 5, pt: '5/5', tx: '', col: ['G'] },
  'Colossapede': { t: 'Creature — Insect', mc: '{4}{G}', cmc: 5, pt: '5/5', tx: '', col: ['G'] },
  'Dune Beetle': { t: 'Creature — Insect', mc: '{1}{B}', cmc: 2, pt: '1/4', tx: '', col: ['B'] },
  'Sir Shandlar of Eberyn': { t: 'Legendary Creature — Human Knight', mc: '{4}{G}{W}', cmc: 6, pt: '4/7', tx: '', col: ['W', 'G'] },
  'Torsten Von Ursus': { t: 'Legendary Creature — Human Soldier', mc: '{3}{G}{G}{W}', cmc: 6, pt: '5/5', tx: '', col: ['W', 'G'] },
  'Lady Orca': { t: 'Legendary Creature — Demon', mc: '{5}{B}{R}', cmc: 7, pt: '7/4', tx: '', col: ['B', 'R'] },
  'Jerrard of the Closed Fist': { t: 'Legendary Creature — Human Knight', mc: '{3}{R}{G}{G}', cmc: 6, pt: '6/5', tx: '', col: ['R', 'G'] },
  'Palladia-Mors': { t: 'Legendary Creature — Elder Dragon', mc: '{2}{R}{R}{G}{G}{W}{W}', cmc: 8, pt: '7/7', tx: 'Flying, trample\nAt the beginning of your upkeep, sacrifice Palladia-Mors unless you pay {R}{G}{W}.', col: ['W', 'R', 'G'] },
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
  ['Black Lotus', 1000], ['Mox Pearl', 1000], ['Mox Sapphire', 1000], ['Mox Jet', 1000], ['Mox Ruby', 1000], ['Mox Emerald', 1000], ['Ancestral Recall', 1000], ['Time Walk', 1000], ['Timetwister', 1000],   // v0.99.136 the Power Nine
];
const WILDS_MAX_COPIES = 4;
// v0.99.136 the Power Nine: one of each. The Moxen and Black Lotus are relics in the Wilds: played, each floats round you for the rest of the fight
// and gives a lasting buff there (the owner's design).
const WILDS_POWER9 = new Set(['Black Lotus', 'Mox Pearl', 'Mox Sapphire', 'Mox Jet', 'Mox Ruby', 'Mox Emerald', 'Ancestral Recall', 'Time Walk', 'Timetwister']);
const wildsCap = n => WILDS_POWER9.has(n) ? 1 : WILDS_MAX_COPIES;
const WILDS_RELICS = { 'Black Lotus': 'lotus', 'Mox Pearl': 'pearl', 'Mox Sapphire': 'sapphire', 'Mox Jet': 'jet', 'Mox Ruby': 'ruby', 'Mox Emerald': 'emerald' };
const WILDS_RELIC_TEXT = { lotus: '+3 mana every turn of this fight (and 3 now)', pearl: 'you gain 2 life at the start of each of your turns', sapphire: 'draw an extra card at the start of each of your turns', jet: 'each enemy loses 1 HP at the start of each of your turns', ruby: 'your creatures have haste and get +1/+1', emerald: 'your smallest creature gets +3/+3' };
const wildsCounts = list => { const m = {}; for (const [n, k] of list) m[n] = (m[n] || 0) + k; return m; };
// own: the Wilds cards you have (name -> copies); deck: the ones in your Wilds deck (never more than you own). Before v0.99.129 deck was the name
// of a saved deck: that becomes the starter deck, and you own its cards.
function wildsState() {
  const v = lsGet(WILDS_KEY, null) || {}, known = n => !!WILDS_CARDS[n];
  const clean = (o, cap) => { const out = {}; if (o && typeof o === 'object' && !Array.isArray(o)) for (const [n, k] of Object.entries(o)) { const q = Math.min(Math.floor(+k) || 0, cap(n)); if (known(n) && q > 0) out[n] = q; } return out; };
  const own = v.own && typeof v.own === 'object' ? clean(v.own, n => wildsCap(n)) : wildsCounts(WILDS_STARTER);
  const deck = v.deck && typeof v.deck === 'object' ? clean(v.deck, n => own[n] || 0) : clean(wildsCounts(WILDS_STARTER), n => own[n] || 0);
  // v0.99.140 three decks to switch between (src/95-wilds-deck.js): slots holds them, slot is the one in use (always the same as deck)
  const slot = [0, 1, 2].includes(v.slot) ? v.slot : 0, slots = [0, 1, 2].map(k => Array.isArray(v.slots) && v.slots[k] && typeof v.slots[k] === 'object' ? clean(v.slots[k], n => own[n] || 0) : null);
  return { slot, slots, cleared: Array.isArray(v.cleared) ? v.cleared.filter(id => WILDS_TRAIL.some(s => s.id === id)) : [], wins: +v.wins || 0, losses: +v.losses || 0, own, deck };
}
function wildsSave(s) { lsSet(WILDS_KEY, s); }
// ---- the card reader: a card is used only when every line of its rules text (reminder text aside) is understood
function wildsInfo(name) { let c = null; try { c = cardInfo(name); } catch (e) { c = null; } if (c && c.t) return c; const b = WILDS_CARDS[name]; return b ? Object.assign({ name }, b) : null; }
const WILDS_NUM = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const wildsN = s => /^\d+$/.test(s) ? +s : (WILDS_NUM[String(s).toLowerCase()] || 0);
const WILDS_TG = { 'any target': 'any', 'target creature': 'creature', 'target creature or planeswalker': 'creature', 'target creature you control': 'mine', "target creature you don't control": 'foe' };
const WILDS_COLW = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
// v0.99.162 a creature's line the Wilds leaves out by its own rules: an upkeep cost paid in mana, or the creature is sacrificed
const WILDS_LEFT_OUT = /^At the beginning of your upkeep, sacrifice (?:~|this creature) unless you pay (?:\{(?:\d+|[WUBRGC])\})+\.$/;
// one sentence of an effect (without its full stop), or null when the Wilds doesn't read it
function wildsSentence(s) {
  let m;
  if ((m = /^~ deals (\d+) damage to (any target|target creature(?: or planeswalker| you control| you don't control)?|each creature)$/.exec(s))) return { k: 'dmg', n: +m[1], tg: m[2] === 'each creature' ? 'each' : WILDS_TG[m[2]] };
  if ((m = /^(Destroy|Exile) (target creature(?: you control| you don't control)?)$/.exec(s))) return { k: 'kill', exile: m[1] === 'Exile', tg: WILDS_TG[m[2]] };
  if ((m = /^(Target creature(?: you control| you don't control)?) gets ([+-]\d+)\/([+-]\d+) until end of turn$/.exec(s))) return { k: 'pump', p: +m[2], t: +m[3], tg: WILDS_TG[m[1].toLowerCase()] };
  if ((m = /^You gain (\w+) life$/.exec(s)) && wildsN(m[1])) return { k: 'gain', n: wildsN(m[1]) };
  if ((m = /^Draw (?:a card|(\w+) cards)$/.exec(s)) && (!m[1] || wildsN(m[1]))) return { k: 'draw', n: m[1] ? wildsN(m[1]) : 1 };
  if ((m = /^Target player draws (?:a card|(\w+) cards)$/.exec(s)) && (!m[1] || wildsN(m[1]))) return { k: 'draw', n: m[1] ? wildsN(m[1]) : 1 };   // v0.99.136 Ancestral Recall: you are the player in the Wilds
  if (/^Take an extra turn after this one$/.test(s)) return { k: 'extra' };   // Time Walk
  if ((m = /^Each player shuffles their hand and graveyard into their library, then draws (\w+) cards$/.exec(s)) && wildsN(m[1])) return { k: 'twister', n: wildsN(m[1]) };   // Timetwister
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
  if (WILDS_RELICS[nm]) return { ok: true, name: nm, kind: 'relic', relic: WILDS_RELICS[nm], cost: 0, kw: [], fx: [], etb: [], mana: 0, ty: t, col: [] };   // v0.99.136 a relic of the Power Nine
  const kind = /\bCreature\b/.test(t) ? 'creature' : /\bInstant\b/.test(t) ? 'instant' : /\bSorcery\b/.test(t) ? 'sorcery' : '';
  if (!kind) return no('only creatures, instants and sorceries are used');
  if (/\{X\}/.test(c.mc || '')) return no('X costs are not used');
  const r = { ok: true, name: nm, kind, cost: Math.max(0, Math.round(+c.cmc || 0)), kw: [], fx: [], etb: [], mana: 0, left: [], ty: t, col: Array.isArray(c.col) ? c.col.slice() : [] };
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
      // v0.99.162 the Wilds has rules of its own and leaves out an upkeep cost ("sacrifice ~ unless you pay {R}{G}{W}"): the card is used without it,
      // and its text in the Wilds says so (the owner, 17 December 2026)
      if (WILDS_LEFT_OUT.test(line)) { r.left.push('upkeep cost'); continue; }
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
  if (f.k === 'extra') return 'take an extra turn';
  if (f.k === 'twister') return `shuffle your hand and graveyard into your library, then draw ${f.n}`;
  if (f.k === 'ctr') return `${f.n} +1/+1 counter${f.n > 1 ? 's' : ''} on ${tg}`;
  if (f.k === 'token') return `${f.n > 1 ? f.n : 'a'} ${f.p}/${f.t} ${f.sub} token${f.n > 1 ? 's' : ''}${f.kw.length ? ' with ' + f.kw.join(', ') : ''}`;
  return '';
}
function wildsCardText(r) {
  if (!r.ok) return r.why;
  if (r.kind === 'relic') return `Relic: ${WILDS_RELIC_TEXT[r.relic]}`;
  if (r.kind === 'creature') return [`${r.p}/${r.t}`, r.kw.join(', '), r.mana ? `{T}: +${r.mana} mana` : '', r.etb.length ? 'enters: ' + r.etb.map(wildsFxText).join(', ') : '', (r.left || []).length ? `no ${r.left.join(', ')} in the Wilds` : ''].filter(Boolean).join(' · ');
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
  if ((st.own[name] || 0) >= wildsCap(name)) return `you have ${wildsCap(name)} ${name} already, the most a deck can use`;
  if (t.coins < price) return `you need ${price - t.coins} more coins`;
  t.coins -= price; t.log.unshift({ at: Date.now(), text: `-${price} coins: bought ${name} for the Wilds` }); townSave(t);
  st.own[name] = (st.own[name] || 0) + 1; if (wildsDeckCards(st).length < WILDS_DECK_MAX) st.deck[name] = (st.deck[name] || 0) + 1; wildsSave(st);   // v0.99.138 a full deck (28) leaves it in your cards
  try { townHud(); } catch (e) { /* no town */ }
  return '';
}
// put one more copy of a card you own in the deck (d = 1), or take one out (d = -1)
function wildsDeckSet(name, d) {
  const st = wildsState(), have = st.own[name] || 0, now = st.deck[name] || 0, next = Math.max(0, Math.min(have, now + d));
  if (next === now) return false; if (d > 0 && wildsDeckCards(st).length >= WILDS_DECK_MAX) return false;   // v0.99.138 the deck is full
  if (next) st.deck[name] = next; else delete st.deck[name]; wildsSave(st); return true;
}
// ---- the duel
let wildsDuel = null, wildsUidN = 0;
const wRelic = k => !!(wildsDuel && wildsDuel.relics && wildsDuel.relics.some(n => WILDS_RELICS[n] === k));   // v0.99.136
const wBase = c => c.p + c.pp + c.ctr + c.t + c.pt + c.ctr;
const wEmerald = c => !c.foe && wRelic('emerald') && wildsDuel.mine.filter(x => !x.dead).reduce((a, x) => (!a || wBase(x) < wBase(a) ? x : a), null) === c;
const wBuff = c => c.foe ? 0 : (wRelic('ruby') ? 1 : 0) + (wEmerald(c) ? 3 : 0);
// v0.99.156 the Open World's gear (src/95-open-world-quests.js): D.gear { pow, tough, regen, haste, mana }
const wGear = (c, k) => c.foe ? 0 : (wildsDuel && wildsDuel.gear && wildsDuel.gear[k]) || 0;
const wHas = (c, k) => c.kw.includes(k) || (k === 'haste' && !c.foe && (wRelic('ruby') || wGear(c, 'haste') > 0));
const wP = c => Math.max(0, c.p + c.pp + c.ctr + wBuff(c) + wGear(c, 'pow')), wT = c => c.t + c.pt + c.ctr + wBuff(c) + wGear(c, 'tough');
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
const wildsStopOf = stop => stop && typeof stop === 'object' ? stop : WILDS_TRAIL[stop];   // v0.99.136 a trail stop's number, or an Open World stop
function wildsStart(stop, cards, opts) {
  opts = opts || {}; const S = wildsStopOf(stop); if (!S) return null;
  const D = wildsDuel = { stop, turn: 1, life: 20, max: 1, mana: 1, hand: [], lib: opts.lib ? opts.lib.slice() : wildsShuffle((cards || []).slice()), gy: [], foes: S.foes.map((n, k) => wildsFoeUnit(n, k === 0 ? S.lives : 1)), mine: [],
    phase: 'main', blocks: {}, attackers: [], log: [], sel: null, pend: null, hits: [], lunge: [], fell: [], fx: [], dash: [], why: '', reward: null, deck: opts.deck || '', relics: [], extra: 0 };
  if (opts.life) D.life = opts.life; if (opts.maxLife) D.maxLife = opts.maxLife; if (opts.max) D.max = D.mana = Math.max(1, Math.min(10, opts.max));   // v0.99.138 the Open World's expedition
  if (opts.hand) D.hand = opts.hand.slice(); else for (let i = 0; i < 5 && D.lib.length; i++) D.hand.push(D.lib.shift());
  wildsLog(D, `${S.name}: ${wildsList(S.foes)} block${S.foes.length === 1 ? 's' : ''} the way. Your turn 1.`);
  return D;
}
// v0.99.139 in the Open World your cards are used up as you go, so an empty library doesn't end the fight: nothing is drawn and you play on with what you have (the owner, 9 December 2026)
function wildsDraw(D) { if (!D.lib.length && D.stop && D.stop.world) { if (D.dryTurn !== D.turn) { D.dryTurn = D.turn; wildsLog(D, 'Your library is empty: no card to draw. Fight on with what you have.'); } return false; }
  if (!D.lib.length) { wildsEnd(D, false, 'You had to draw a card with none left in your library.'); return false; } D.hand.push(D.lib.shift()); return true; }
function wildsDeal(D, src, dst, n) {
  if (!dst || n <= 0) return; dst.dmg += n; D.hits.push({ id: dst.id, n });   // hits: the numbers shown on the battle scene once
  if (src && src.kw && wHas(src, 'deathtouch')) dst.dead = true;
  if (src && src.kw && !src.foe && wHas(src, 'lifelink')) { D.life += n; D.hits.push({ id: 'you', t: '+' + n, heal: true }); }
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
  // v0.99.153 the scene shows it: a bolt to the target, a wave over everyone, sparkles on a creature that grows, in the colour of the spell or creature
  const col = typeof src === 'string' ? (D.castCol || '') : ((src && src.col && src.col[0]) || '');
  (D.fx = D.fx || []).push({ k: f.k, to: x ? x.id : f.tg === 'each' ? 'each' : 'you', from: src && typeof src === 'object' && src.id ? src.id : 'you', col });
  if (f.k === 'dmg') { for (const c of f.tg === 'each' ? D.foes.concat(D.mine) : [x]) if (c && !wDead(c)) wildsDeal(D, src, c, f.n); }
  else if (f.k === 'kill') { if (x && !wDead(x)) { x.dead = true; wildsLog(D, `${typeof src === 'string' ? src : src.name} ${f.exile ? 'exiles' : 'destroys'} ${wildsWho(x)}.`); } }
  else if (f.k === 'pump') { if (x) { x.pp += f.p; x.pt += f.t; D.hits.push({ id: x.id, t: `${wildsSgn(f.p)}/${wildsSgn(f.t)}`, heal: true }); wildsLog(D, `${wildsWho(x).replace(/^./, y => y.toUpperCase())} gets ${wildsSgn(f.p)}/${wildsSgn(f.t)} until end of turn.`); } }
  else if (f.k === 'ctr') { if (x) { x.ctr += f.n; D.hits.push({ id: x.id, t: `+${f.n}/+${f.n}`, heal: true }); wildsLog(D, `${wildsWho(x).replace(/^./, y => y.toUpperCase())} gets ${f.n} +1/+1 counter${f.n > 1 ? 's' : ''}.`); } }
  else if (f.k === 'gain') { D.life += f.n; D.hits.push({ id: 'you', t: '+' + f.n, heal: true }); wildsLog(D, `You gain ${f.n} life.`); }
  else if (f.k === 'draw') { for (let k = 0; k < f.n; k++) if (!wildsDraw(D)) break; }
  else if (f.k === 'extra') { D.extra = (D.extra || 0) + 1; wildsLog(D, 'You will take an extra turn after this one: the enemies don\u2019t get a turn in between.'); }
  else if (f.k === 'twister') { D.lib.push(...D.hand.splice(0), ...D.gy.splice(0)); wildsShuffle(D.lib); wildsLog(D, `You shuffle your hand and graveyard into your library and draw ${f.n}.`); for (let k = 0; k < f.n; k++) if (!wildsDraw(D)) break; }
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
  if (r.kind === 'relic' && (D.relics || []).includes(D.hand[i])) return 'it is already floating round you';
  if (r.cost > D.mana) return `it costs ${r.cost} mana and you have ${D.mana}`;
  if (r.kind !== 'creature' && wildsNeeds(r).some(f => !wildsLegal(D, f).length)) return 'there is no creature to target';
  return '';
}
function wildsCast(i, targets) {
  const D = wildsDuel; if (!D || !D.hand[i]) return false; const why = wildsCanCast(D, i); if (why) { D.why = why; return false; }
  const name = D.hand[i], r = wildsRead(name), need = wildsNeeds(r), tg = (targets || []).map(id => wildsFind(D, id));
  const fits = () => tg.length >= need.length && need.every((f, k) => tg[k] && wildsLegal(D, f).includes(tg[k]));
  D.castCol = (r.col || [])[0] || ''; (D.fx = D.fx || []).push({ k: 'cast', to: 'you', col: D.castCol });   // v0.99.153 you raise your hands as you cast
  if (r.kind === 'relic') {   // v0.99.136 it floats round you for the rest of the fight
    D.hand.splice(i, 1); (D.relics = D.relics || []).push(name); wildsLog(D, `You play ${name}: it floats round you for the rest of the fight. ${WILDS_RELIC_TEXT[r.relic].replace(/^./, x => x.toUpperCase())}.`);
    if (r.relic === 'lotus') { D.mana += 3; D.hits.push({ id: 'you', t: '+3 mana', heal: true }); } else D.hits.push({ id: 'you', t: name.replace(/^Mox /, ''), heal: true });
    wildsSweep(D); return true;
  }
  if (r.kind !== 'creature') {
    if (!fits()) { D.why = 'choose a target'; return false; }
    D.mana -= r.cost; D.hand.splice(i, 1); wildsLog(D, `You cast ${name}.`);
    let k = 0; for (const f of r.fx) wildsDo(D, f, f.tg && f.tg !== 'each' ? tg[k++] : null, name);
    D.gy.push(name); wildsSweep(D); return true;
  }
  D.mana -= r.cost; D.hand.splice(i, 1);
  const u = wildsUnit({ name, p: r.p, t: r.t, kw: r.kw.slice(), ty: r.ty, col: r.col.slice(), mana: r.mana, sick: true });
  D.mine.push(u); wildsLog(D, `You cast ${name}.`); D.fx.push({ k: 'summon', to: u.id, col: D.castCol });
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
  if (!wHas(a, 'vigilance')) a.tapped = true; D.lunge.push(a.id); (D.dash = D.dash || []).push({ id: a.id, to: b.id });   // v0.99.153 it runs at its enemy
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
  if (D.extra > 0) { D.extra--; wildsLog(D, 'An extra turn (Time Walk): the enemies don\u2019t get a turn.'); wildsNextTurn(D); return true; }   // v0.99.136
  D.attackers = D.foes.filter(c => !wHas(c, 'defender') && wP(c) > 0).map(c => c.id); D.blocks = {};
  if (!D.attackers.length) { wildsLog(D, 'Enemy turn: nothing attacks.'); wildsNextTurn(D); return true; }
  D.phase = 'block'; (D.banners = D.banners || []).push('Enemy turn'); const names = D.attackers.map(id => D.foes.find(c => c.id === id).name);   // v0.99.169 a banner says whose turn it is
  wildsLog(D, `Enemy turn: ${wildsList(names)} attack${names.length === 1 ? 's' : ''} you!`); return true;
}
// v0.99.169 nothing of yours can block any of them: no stop to press Done blocking (the owner: "make it feel more fluid")
function wildsNoBlockers() {
  const D = wildsDuel; if (!D || D.phase !== 'block' || D.pend) return false;
  const att = D.attackers.map(id => D.foes.find(c => c.id === id)).filter(Boolean);
  if (D.mine.some(c => att.some(a => !wildsCanBlock(D, c, a)))) return false;
  return wildsDoneBlocking();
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
  D.lunge.push(...att.map(c => c.id)); D.dash = (D.dash || []).concat(att.map(a => ({ id: a.id, to: by.get(a.id).length ? by.get(a.id)[0].id : 'you' })));   // v0.99.153 each attacker runs at its blocker, or at you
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
  D.turn++; D.max = Math.min(10, D.max + 1); D.mana = D.max; D.phase = 'main'; D.attackers = []; D.blocks = {}; (D.banners = D.banners || []).push('Your turn');
  for (const c of D.mine) { c.tapped = false; c.sick = false; }
  wildsLog(D, `Your turn ${D.turn}: ${D.max} mana.`); wildsDraw(D);
  const regen = (D.gear && D.gear.regen) || 0, cap = D.maxLife || 20; if (regen && D.life < cap) { D.life = Math.min(cap, D.life + regen); wildsLog(D, `Your charm: +${regen} life.`); }   // v0.99.156
  wildsRelicsTurn(D);
}
// v0.99.136 the relics that act at the start of your turns: Black Lotus +3 mana, Mox Pearl +2 life, Mox Sapphire a card, Mox Jet 1 HP from each enemy
function wildsRelicsTurn(D) {
  if (!D.relics || !D.relics.length || D.phase !== 'main') return;
  if (wRelic('lotus')) { D.mana += 3; D.hits.push({ id: 'you', t: '+3 mana', heal: true }); wildsLog(D, 'Black Lotus: +3 mana.'); }
  if (wRelic('pearl')) { D.life += 2; D.hits.push({ id: 'you', t: '+2', heal: true }); wildsLog(D, 'Mox Pearl: you gain 2 life.'); }
  if (wRelic('sapphire')) { wildsLog(D, 'Mox Sapphire: you draw an extra card.'); wildsDraw(D); }
  if (wRelic('jet') && D.phase === 'main') { for (const c of D.foes) if (!wDead(c)) { c.dmg += 1; D.hits.push({ id: c.id, n: 1 }); } wildsLog(D, 'Mox Jet: each enemy loses 1 HP.'); wildsSweep(D); }
}
function wildsEnd(D, won, why) {
  if (D.phase === 'won' || D.phase === 'lost') return;   // v0.99.138 a fight ends once (its rewards and costs count once)
  D.phase = won ? 'won' : 'lost'; D.pend = null; D.sel = null;
  if (D.stop && typeof D.stop === 'object' && D.stop.world) { owDuelEnd(D, won, why); return; }   // v0.99.136 a fight in the Open World
  const st = wildsState(), S = WILDS_TRAIL[D.stop];
  if (!won) { st.losses++; wildsSave(st); D.endWhy = why || 'You were beaten.'; wildsLog(D, D.endWhy); return; }
  const first = !st.cleared.includes(S.id), coins = first ? 20 + 10 * (D.stop + 1) : 10;
  if (first) st.cleared.push(S.id); st.wins++; wildsSave(st);
  D.unlocksWorld = first && WILDS_TRAIL.every(s => st.cleared.includes(s.id));   // v0.99.136 the Wilds are the training grounds: clearing them opens the town's north gate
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
  lizard: ['................', '................', '................', '................', '..........ooo...', '.........obkbo..', 'oo..o.o.obbbbooo', 'oboododobbbbbbbo', '.obbbbbbbbbwbwbo', '.obdbbbbbbboooo.', '..obbdbbdbbbbbbo', '..obbllllllbooo.', '...obboooobbo...', '...obbo..obbo...', '...oooo..oooo...', '................'],
  squid: ['................', '.....oooooo.....', '....obbbbbbo....', '...obbllbbbbo...', '...obblbbbbbo...', '...obbbbbbbbo...', '...obkbbbbkbo...', '...obbbbbbbbo...', '..oobbbddbbboo..', '.obobbbbbbbbobo.', '.obbobobbobobbo.', '..oobobbbbobooo.', '.obo.obobobo.obo', '.obo.obo.obo.obo', '..o..oo...oo..o.', '................'],
  ghost: ['................', '.....oooooo.....', '....obbbbbbo....', '...obblbbbbbo...', '...obkbbbbkbo...', '...obbbbbbbbo...', '...obbboobbbo...', '..oobbbbbbbboo..', '.obbbbbbbbbbbbo.', '.oboobbbbbboobo.', '..o.obbbbbbo.o..', '....obbbbbbo....', '....obbdbbbo....', '....obo.obbo....', '.....o...oo.....', '................'],
  blob: ['................', '................', '................', '................', '................', '................', '.....oooooo.....', '....obbbbbbo....', '...obbbbbbbbo...', '..obbkbbbbkbbo..', '..obbbbbbbbbbo..', '.obbbbllllbbbbo.', '.obbbbbbbbbbbbo.', 'oobbbbbbbbbbbboo', 'oooooooooooooooo', '................'],
};
const WILDS_KINDS = [[/\b(?:Angel|Archon)\b/, 'angel'], [/\b(?:Drake|Dragon|Bird|Bat|Wyvern|Griffin|Pegasus|Phoenix|Faerie|Thopter|Imp|Cockatrice|Sphinx|Gargoyle)\b/, 'wing'], [/\b(?:Crocodile|Basilisk|Frog|Fish|Turtle|Crab)\b/, 'lizard'], [/\b(?:Octopus|Kraken|Eldrazi)\b/, 'squid'], [/\b(?:Spirit|Illusion)\b/, 'ghost'], [/\b(?:Spider|Insect|Scorpion)\b/, 'spider'],
  [/\b(?:Wurm|Serpent|Snake|Leviathan)\b/, 'wurm'], [/\b(?:Rat|Mouse|Squirrel)\b/, 'rat'], [/\b(?:Goblin|Kobold)\b/, 'goblin'],
  [/\b(?:Bear|Wolf|Cat|Dog|Hound|Beast|Dinosaur|Boar|Elk|Ox|Fox|Hyena|Lizard|Lion|Ape|Unicorn|Centaur|Kavu|Horse)\b/, 'beast'], [/\b(?:Ooze|Elemental|Horror|Slug|Wall|Treefolk)\b/, 'blob']];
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
// v0.99.164 the trail in the Open World's look: each of its seven lands drawn as a land out there (the Deepwood's trees, the goblins' tents, the
// bog's dead trees and pools, the hills, the grey crags, the wurm's rocky den, the snowy firs of Dragon peak), with shadows and the light layer
const WILDS_TRAIL_LOOK = ['G', 'X', 'B', 'W', 'P', 'R', 'F'];
function wildsTrailGrid() {
  const land = (x, y) => WILDS_LANDS.findIndex(([e]) => x - (y >= 0 && wwHash(x, y, 321) < 0.4 ? 1 : 0) < e), path = new Set(), pts = [[0, 10]].concat(WILDS_TRAIL.map(s => s.at));
  for (let k = 1; k < pts.length; k++) { const [x0, y0] = pts[k - 1], [x1, y1] = pts[k]; for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) path.add(x + ',' + y0); for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) path.add(x1 + ',' + y); }
  const g = []; for (let y = 0; y < 12; y++) { const row = []; for (let x = 0; x < 20; x++) { const L = Math.max(0, land(x, y)), roll = wwHash(x, y, 311); let c = '.';
    if (path.has(x + ',' + y)) c = '=';
    else if (L === 0) c = roll < 0.55 ? 'T' : '.';
    else if (L === 1) c = roll < 0.24 ? 'C' : roll < 0.36 ? 'T' : roll < 0.44 ? '*' : '.';
    else if (L === 2) c = roll < 0.22 ? '~' : roll < 0.42 ? 'T' : '.';
    else c = roll < 0.4 ? 'T' : '.';
    // nothing standing right beside a stop, so its pin and you stay clear
    if ('TC~'.includes(c) && pts.some(([sx, sy]) => Math.abs(sx - x) + Math.abs(sy - y) <= 1)) c = '.';
    row.push(c); } g.push(row); }
  return { g, w: 20, h: 12, dg: null, inside: null, regAt: (x, y) => WILDS_TRAIL_LOOK[Math.max(0, land(x, y))], W: { signs: {}, npcs: {}, caches: {}, legends: {} } };
}
function wildsDrawMap(cv, st, at) {
  const ctx = cv.getContext('2d'), G = wildsTrailGrid(), clk = townClock(), W = cv.width, H = cv.height; ctx.imageSmoothingEnabled = false;
  const paint = (c, ts, bare) => { const B = bare ? Object.assign({}, G, { g: G.g.map(row => row.map(t => OW_CASTERS.includes(t) ? '.' : t)) }) : G; for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) owDrawTile(c, B, clk, x, y, x * TS, y * TS, ts); };
  paint(ctx, 0, false);
  owSceneShadows(ctx, 'trail|' + G.g.map(r => r.join('')).join(''), clk.clock, () => {
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; }, real = mk(), later = mk(), bare = mk(); paint(real.getContext('2d'), 0, false); paint(later.getContext('2d'), 1337, false); paint(bare.getContext('2d'), 0, true);
    const vol = new Uint8Array(W * H); for (let y = 0; y < 12; y++) for (let x = 0; x < 20; x++) { const v = OW_VOLUME[G.g[y][x]]; if (v) for (let b = 0; b < TS; b++) vol.fill(v, (y * TS + b) * W + x * TS, (y * TS + b) * W + x * TS + TS); }
    return { real, later, bare: [bare], vol };
  });
  const [hx, hy] = at, r = { G, dir: 'down', moving: null, step: 0 }, fr = TOWN_HERO.down[0], pal = townHeroPal();
  if (owLightLive()) owDrawHeroShadow(ctx, r, clk, hx * TS, hy * TS, fr, pal, false); else { ctx.fillStyle = '#00000040'; ctx.fillRect(hx * TS + 3, hy * TS + 13, 10, 3); }
  void fr; ctx.drawImage(hero2Lo(hero2Frame(pal, 's', { sword: 1 })), hx * TS + HERO2_DX, hy * TS + HERO2_DY);   // v0.99.166 the new figure
  // the light layer, while the trail is on screen
  const run = { cv, G }, V = { key: 'trail', ox: 0, oy: 0, out: true, clock: clk.clock, water: (x, y) => (G.g[y] || [])[x] === '~', tree: (x, y) => (G.g[y] || [])[x] === 'T', lights: () => [[hx * TS + 8, hy * TS + 8, clk.lantern ? 86 : 50]], lantern: [hx * TS + 8, hy * TS + 8] };
  const frame = ts => { if (!cv.isConnected) { if (run.hd) run.hd.remove(); return; } const o = owHdCanvas(run); if (o) owLightLayer(o, cv, Object.assign(V, { ts }), ts); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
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
  root.append(dlg); setTimeout(() => { const f = dlg.querySelector('.town-btn.primary:not([disabled])') || dlg.querySelector('.town-btn:not([disabled])'); if (f) f.focus(); }, 30);   // v0.99.138 never a greyed-out button
  return dlg;
}
function wildsMapView() {
  const root = document.getElementById('wildsRoot'); if (!root) return; wildsDuel = null;
  const st = wildsState(), next = WILDS_TRAIL.findIndex(s => !st.cleared.includes(s.id)), here = next < 0 ? WILDS_TRAIL.length - 1 : next - 1;
  const cv = h('canvas', { class: 'wm-cv', width: 320, height: 192, 'aria-hidden': 'true' }); wildsDrawMap(cv, st, here < 0 ? [0, 10] : WILDS_TRAIL[here].at);
  const cls = i => (st.cleared.includes(WILDS_TRAIL[i].id) ? ' done' : wildsOpenAt(st, i) ? ' open' : ' locked');
  const pins = h('div', { class: 'wm-pins' }, ...WILDS_TRAIL.map((s, i) => h('button', { class: 'wm-pin' + cls(i), 'data-stop': s.id, 'aria-label': s.name, title: s.name, style: `left:${(s.at[0] + 0.5) / 20 * 100}%;top:${(s.at[1] - 0.1) / 12 * 100}%`, text: String(i + 1), onclick: () => wildsStopDlg(i) })));
  const list = h('div', { class: 'wm-stops' }, ...WILDS_TRAIL.map((s, i) => h('button', { class: 'wm-stop' + cls(i), 'data-stop': s.id, onclick: () => wildsStopDlg(i) },
    h('b', { text: `${i + 1}. ${s.name}${s.boss ? ' (boss)' : ''}` }), h('span', { text: st.cleared.includes(s.id) ? 'Cleared: fight again for 10 coins' : wildsOpenAt(st, i) ? wildsList(s.foes) : 'Locked: clear the stop before it' }))));
  root.replaceChildren(
    h('div', { class: 'town-hud' }, h('b', { class: 'town-title', text: 'The Wilds' }), h('span', { class: 'town-coins', text: `● ${townState().coins} coins` }), dkTab(), h('button', { class: 'town-btn', text: 'Back to town', onclick: () => closeWilds(true) })),
    h('div', { class: 'wm-body' }, h('div', { class: 'wm-stage' }, cv, pins),
      h('p', { class: 'wm-deck', id: 'wmDeck', text: wildsDeckLine(st) }), list),
    h('div', { class: 'town-say', id: 'wildsSay', 'aria-live': 'polite' }));
}
function wildsFoeCard(name, lives) {
  const f = WILDS_FOES[name], u = { name, foe: true, col: f.col, ty: f.ty };
  return h('div', { class: 'wm-foe' }, wildsSpriteCv(u), h('b', { text: name }), h('span', { text: `${f.p}/${f.t}${lives > 1 ? ` · ${lives} lives` : ''}` }), f.kw.length ? h('span', { class: 'wd-kw', text: f.kw.join(', ') }) : null);
}
function wildsStopDlg(i) {
  const S = WILDS_TRAIL[i], st = wildsState(); if (!S) return;
  if (!wildsOpenAt(st, i)) { wildsSay(`Clear ${WILDS_TRAIL[i - 1].name} first.`); return; }
  const n = wildsDeckCards(st).length, first = !st.cleared.includes(S.id), coins = first ? 20 + 10 * (i + 1) : 10, short = wildsDeckShort(n);
  wildsDialog(S.name, [`${wildsList(S.foes)} block${S.foes.length === 1 ? 's' : ''} the way.`, S.boss ? `A boss: ${S.foes[0]} has ${S.lives} lives. Each time it falls it rises again with no damage.` : '', `A win pays ${coins} coins${first && S.boss ? ' and a pack' : ''}${first ? '' : ' (you cleared it before)'}.`, `Your Wilds deck: ${n} cards.${short ? ' ' + short + '.' : ''}`].filter(Boolean),
    [{ text: 'Fight!', primary: true, disabled: !!short, title: short, fn: () => wildsBegin(i) }, { text: 'Deck', fn: () => wildsDeckDlg() }],
    h('div', { class: 'wm-foes' }, ...S.foes.map((n, k) => wildsFoeCard(n, k === 0 ? S.lives || 1 : 1))));
}
function wildsDeckLine(st) { st = st || wildsState(); const n = wildsDeckCards(st).length, own = Object.values(st.own).reduce((a, b) => a + b, 0); return `Your Wilds deck: ${n} of your ${own} Wilds cards${wildsDeckShort(n) ? ` (${wildsDeckShort(n).replace(/^A/, 'a')})` : ''}. ${st.cleared.length} of ${WILDS_TRAIL.length} stops cleared.`; }
// the colour class of a card's frame: one colour, M for two or more, C for colourless
const wildsColCls = r => 'c-' + (r.col && r.col.length === 1 ? r.col[0] : r.col && r.col.length ? 'M' : 'C');
// the deck builder: every Wilds card you own, with how many copies are in the deck; - and + take one out or put one in
// lock: why the deck can't be changed here ('' or nothing = it can); in the Open World the capacity line shows (v0.99.138)
function wildsBegin(i) {
  const cards = wildsDeckCards(); if (wildsDeckShort(cards.length)) return;
  if (wildsComing()) return; wildsEncounter(i === WILDS_TRAIL.length - 1 ? 'boss' : 'wild', () => { wildsStart(i, cards, { deck: 'Your Wilds deck' }); wildsDuelView(); });   // v0.99.160 the way in
}
// ---- the Wilds counter at the Card Shop in town: real cards the Wilds reads, for coins (src/93-town.js's townShop opens it)
const WILDS_SHOP_COLS = [['all', 'All'], ['W', 'White'], ['U', 'Blue'], ['B', 'Black'], ['R', 'Red'], ['G', 'Green'], ['other', 'Other']];
function wildsShopDlg(pick) {
  pick = pick || 'all';
  const coinsP = h('p', { class: 'ws-coins' }), list = h('div', { class: 'wm-coll ws-list' });
  const fits = r => pick === 'all' || (pick === 'other' ? (r.col || []).length !== 1 : (r.col || []).length === 1 && r.col[0] === pick);
  const row = ([n, price]) => { const r = wildsRead(n), st = wildsState(), t = townState(), have = st.own[n] || 0, full = have >= wildsCap(n), poor = t.coins < price;
    return h('div', { class: 'wm-row ' + wildsColCls(r), 'data-card': n }, h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('span', { class: 'wm-ct' }, h('b', { text: n }), h('span', { text: wildsCardText(r) })),
      h('span', { class: 'wm-qty' }, h('span', { class: 'wm-n', text: have ? `own ${have}` : '' }), h('button', { class: 'town-btn ws-buy', text: full ? `Have ${wildsCap(n)}` : `Buy ${price}`, disabled: full || poor, title: full ? `You have ${wildsCap(n)}, the most a deck can use` : poor ? `You need ${price - t.coins} more coins` : `Buy ${n} for ${price} coins`, onclick: () => buy(n) }))); };
  const say = () => { const t = townState(), st = wildsState(); coinsP.textContent = `You have ${t.coins} coins. Your Wilds deck: ${wildsDeckCards(st).length} cards.`; };
  const fill = () => { list.replaceChildren(...WILDS_SHOP.filter(([n]) => fits(wildsRead(n))).map(row)); say(); };
  // after a buy every row is drawn again: the coins left change what you can buy
  const buy = n => { const why = wildsBuy(n); if (why) { townSay(why.charAt(0).toUpperCase() + why.slice(1) + '.'); return; } townSay(`"${n}, a fine pick! It's in your Wilds deck."`); for (const r of [...list.querySelectorAll('.wm-row')]) { const e = WILDS_SHOP.find(x => x[0] === r.dataset.card); if (e) r.replaceWith(row(e)); } say(); const b = list.querySelector(`.wm-row[data-card="${CSS.escape(n)}"] .ws-buy`); (b && !b.disabled ? b : list).focus(); };
  const chips = h('div', { class: 'ws-chips', role: 'group', 'aria-label': 'Colours' }, ...WILDS_SHOP_COLS.map(([k, label]) => h('button', { class: 'town-btn ws-chip' + (k === pick ? ' on' : ''), 'aria-pressed': k === pick ? 'true' : 'false', text: label, onclick: e => { pick = k; for (const b of chips.children) { const on = b === e.currentTarget; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on ? 'true' : 'false'); } fill(); } })));
  fill();
  townDialog('Cards for the Wilds', townKeeperArt(), ['"These are for the Wilds past the east gate. They stay in your Wilds deck: they never go in your decks or the Archive."', `Up to ${WILDS_MAX_COPIES} of each card; the Power Nine, 1,000 coins each, one of each.`],
    [{ text: 'Back to the counter', close: false, fn: townShop }], h('div', { class: 'ws-body' }, coinsP, chips, list));
}
// v0.99.138 choosing blockers in one place: each attacker with a button for each of your creatures. Press one to block that attacker with it, press it
// again to take the block back; a creature blocks one attacker, so choosing it for another moves it. A creature that can't block that attacker is
// greyed out with the reason (tapped, or the attacker flies).
function wildsBlockPanel(D) {
  const mine = D.mine.filter(c => !wDead(c)), rows = D.attackers.map(id => D.foes.find(c => c.id === id)).filter(Boolean); if (!rows.length) return null;
  const up = t => t.charAt(0).toUpperCase() + t.slice(1);
  return h('div', { class: 'wd-blockp', role: 'group', 'aria-label': 'Choose blockers' }, ...rows.map(a => {
    const bl = D.blocks[a.id] || [], st = bl.length ? `blocked by ${wildsList(bl.map(id => (D.mine.find(c => c.id === id) || {}).name || ''))}` : `hits you for ${wP(a)}`;
    return h('div', { class: 'wd-brow' + (bl.length ? ' blocked' : '') }, h('span', { class: 'wd-batk' }, h('b', { text: `${a.name} ${wP(a)}/${wT(a)}${wHas(a, 'flying') ? ' (flying)' : ''}` }), h('span', { text: st })),
      h('span', { class: 'wd-bchips' }, ...(mine.length ? mine.map(c => { const on = bl.includes(c.id), why = on ? '' : wildsCanBlock(D, c, a), other = !on && wildsBlockOf(D, c.id);
        return h('button', { class: 'wd-chip' + (on ? ' on' : ''), 'data-chip': c.id + '-' + a.id, 'aria-pressed': on ? 'true' : 'false', disabled: !!why, title: why ? up(why) : on ? `${c.name} blocks ${a.name}: press again to take the block back` : other ? `${c.name} blocks another attacker now: press to block ${a.name} instead` : `Block ${a.name} with ${c.name}`,
          text: `${on ? '\u2713 ' : ''}${c.name} ${wP(c)}/${wT(c)}${other ? ' \u21bb' : ''}`, onclick: () => { wildsBlock(c.id, a.id); D.sel = null; wildsRender(); } }, why ? null : (o => h('span', { class: 'wd-odds ' + o.k, text: o.t }))(wildsBlockOdds(c, a))); }) : [h('span', { class: 'wd-bnone', text: 'You have no creature to block with.' })])));
  }));
}
// keyboard and controller play (src/95-wilds-controls.js): after each drawing the focus goes back to the same card, creature or button, or on to
// where the next choice is (a target, an enemy to fight, a blocker)
let wildsKeyNav = false;
document.addEventListener('pointerdown', () => { wildsKeyNav = false; }, true);
function wildsFocusKey(el) {
  if (!el || !el.closest || !el.closest('#wdBox')) return null;
  if (el.dataset.chip) return `[data-chip="${el.dataset.chip}"]`;
  if (el.dataset.cmd) return `[data-cmd="${el.dataset.cmd}"]`;   // v0.99.151 the command window and the lists
  if (el.dataset.u && el.classList.contains('wd-row')) return `.wd-row[data-u="${el.dataset.u}"]`;
  if (el.classList.contains('wd-unit')) return `.wd-unit[data-id="${el.dataset.id}"]`;
  if (el.classList.contains('wd-card')) return { hand: +el.dataset.i };
  return el.id ? '#' + el.id : null;
}
// v0.99.151 a highlighted row of a list points at its creature in the scene
document.addEventListener('focusin', e => {
  const box = document.getElementById('wdBox'); if (!box) return; for (const u of box.querySelectorAll('.wd-unit.aim')) u.classList.remove('aim');
  const r = e.target && e.target.closest && e.target.closest('#wdBox .wd-row[data-u], #wdBox .wd-chip[data-chip]'), id = r && (r.dataset.u || String(r.dataset.chip).split('-')[0]);   // a blocker's button: the blocker
  const u = id && box.querySelector(`.wd-unit[data-id="${id}"]`); if (u) u.classList.add('aim');
});
function wildsRefocus(D, key) {
  const into = D.into; D.into = false;   // v0.99.151 a command was chosen: on into its list
  if (!wildsKeyNav || document.querySelector('#wildsRoot .town-dlg')) return; const box = document.getElementById('wdBox'); if (!box) return;
  const q = x => box.querySelector(x), turned = D.focusPhase !== D.phase; D.focusPhase = D.phase; let el = null;   // a new phase: its first choice, not the old focus
  if (turned) key = null;
  if (D.pend) el = q('.wd-row.tgt') || q('.wd-unit.tgt');
  else if (D.phase === 'main' && D.sel) el = q('.wd-row.foe') || q('.wd-unit.foe');
  else if (into) el = q('.wd-list button:not([disabled]):not(.no)') || q('.wd-list button:not([disabled])') || q('.wd-cmdb[aria-pressed="true"]');   // v0.99.152 an empty list: stay on its command
  if (!el && !into && D.phase === 'main' && !D.pend && wildsIdle(D)) el = q('#wdEnd');   // v0.99.160 nothing left to do
  if (!el && key) { if (typeof key === 'string') el = q(key); else { const cards = box.querySelectorAll('.wd-card'); el = cards[Math.min(key.hand, cards.length - 1)] || null; } }
  if (!el && D.phase === 'block') el = q('#wdBest:not([disabled])') || q('.wd-chip:not([disabled])') || q('#wdDone');
  if (!el) el = q('.wd-card:not(.no)') || q('.wd-list button:not([disabled]):not(.no)') || q('#wdEnd') || q('#wdDone');
  if (el && el !== document.activeElement) el.focus();
}
function wildsDuelView() {
  const root = document.getElementById('wildsRoot'), D = wildsDuel; if (!root || !D) return;
  root.replaceChildren(h('div', { class: 'town-hud wd-hud' }, h('b', { class: 'town-title', text: wildsStopOf(D.stop).name }), h('p', { class: 'wd-keys', id: 'wdKeys', 'aria-hidden': 'true' }), h('span', { class: 'town-day', id: 'wdTurn' }), h('button', { class: 'town-btn', text: 'Flee', onclick: wildsFlee })), h('div', { class: 'wd', id: 'wdBox' }));
  wildsRender();
}
function wildsFlee() { const D = wildsDuel; if (D && D.stop && D.stop.world) { if (D.phase === 'won' || D.phase === 'lost') owView(); else owFlee(); return; } if (!D || D.phase === 'won' || D.phase === 'lost') { wildsMapView(); return; } wildsDialog('Flee?', ['You run back to the trail. Nothing is lost, but this fight starts over next time.'], [{ text: 'Flee', primary: true, fn: wildsMapView }]); }
// ---- the battle scene (v0.99.129): a side view in the old-school RPG way, in our own pixel style. The enemies stand on the left, your creatures in
// front of you, and you on the far right facing them; damage and healing show as numbers, a creature steps in to strike, and the fallen fade away.
// The backdrop is drawn in code for each stop.
const WILDS_SCENES = [
  { sky: ['#4f9fe0', '#7ec0f0', '#b8e2f8'], ground: '#5fa548', far: 'trees', farC: '#2f6b2a' },   // Forest edge
  { sky: ['#b8503a', '#e08a4a', '#f4c070'], ground: '#a8844a', far: 'camp', farC: '#7a5a3a' },    // Goblin camp, at dusk
  { sky: ['#3f5a50', '#5f7a6a', '#8aa890'], ground: '#4f6a3e', far: 'bog', farC: '#26362f' },     // The bog
  { sky: ['#4f9fe0', '#86c6f2', '#cfeefa'], ground: '#8aa050', far: 'hills', farC: '#6f8f3a' },   // The hills
  { sky: ['#6aa8e0', '#9ccaf0', '#d8ecf8'], ground: '#8a8a96', far: 'cliffs', farC: '#5a5a66' },  // The cliffs
  { sky: ['#0c0806', '#17110c', '#241a12'], ground: '#4a3a2c', far: 'cave', farC: '#3a2e24' },    // The wurm's den
  { sky: ['#0a0e2a', '#161c48', '#28325e'], ground: '#dfe8f2', far: 'peak', farC: '#7a84a8' },    // Dragon peak, by night
  // v0.99.154 the six new lands
  { sky: ['#3f8fd8', '#7ab8ec', '#c4e4f8'], ground: '#d8c48a', far: 'sea', farC: '#2f6fb5' },      // The coast (Sea Gate)
  { sky: ['#e0904a', '#f0b86a', '#f8e0a8'], ground: '#e0b870', far: 'dunes', farC: '#c8904c' },   // The desert (Naktamun)
  { sky: ['#4a4458', '#6a6478', '#8a8496'], ground: '#5a4a5e', far: 'moor', farC: '#2a2434' },    // The moor (Thraben)
  { sky: ['#5a9ad8', '#8ac0ea', '#d0e8f4'], ground: '#a8906a', far: 'spires', farC: '#7a6a5a' },  // The Hedron Fields
  { sky: ['#6ab0e8', '#a8d4f0', '#f4ecc0'], ground: '#c8b450', far: 'meadow', farC: '#4f8a3a' },  // The Goldmeadow (Kinsbaile)
];
function wildsDrawScene(cv, stop) {
  const ctx = cv.getContext('2d'), W = cv.width, H = cv.height, S = WILDS_SCENES[stop] || WILDS_SCENES[0], hz = Math.round(H * 0.42), R = townR;
  ctx.imageSmoothingEnabled = false; townRand = 17 + stop * 31;
  const rect = (c, x, y, w, hh) => { ctx.fillStyle = c; ctx.fillRect(Math.round(x), Math.round(y), Math.max(1, Math.round(w)), Math.max(1, Math.round(hh))); };
  const tri = (cx, base, th, c, hl, down) => { for (let j = 0; j < th; j++) { const w = 1 + 2 * Math.floor(j * 0.45); rect(j % 4 === 1 ? hl : c, cx - Math.floor(w / 2), down ? base + th - 1 - j : base - th + j, w, 1); } };
  const ridge = (c, base, amp, per, ph, top) => { for (let x = 0; x < W; x++) { const y = Math.round(base - amp * (0.5 + 0.5 * Math.sin(x / per + ph))); rect(c, x, y, 1, (top == null ? hz : top) - y + 1); } };
  // v0.99.167 the sky as one smooth gradient through its three colours (three flat bands before)
  const skyAt = t => t < 0.5 ? owMix(S.sky[0], S.sky[1], t * 2) : owMix(S.sky[1], S.sky[2], t * 2 - 1); for (let y = 0; y <= hz; y++) rect(skyAt(y / hz), 0, y, W, 1);
  const f = S.farC, fl = townShade(f, 0.2), fd = townShade(f, -0.25), g = S.ground;
  if (S.far === 'peak') { for (let k = 0; k < W * hz / 45; k++) rect(R() < 0.8 ? '#fff4d6' : '#9fd3ff', R() * W, R() * hz * 0.7, 1, 1); rect('#f4ecd8', W * 0.14, hz * 0.18, 6, 6); rect(S.sky[0], W * 0.14 + 2, hz * 0.18 - 1, 5, 5); }
  else if (S.far !== 'cave') for (let k = 0; k < 3; k++) { const cx = R() * W, cy = hz * (0.12 + R() * 0.4), w = 10 + R() * 14; rect('#ffffffb0', cx, cy, w, 3); rect('#ffffffb0', cx + 3, cy - 2, w - 6, 2); }
  if (S.far === 'trees') { ridge(fd, hz - 5, 4, 7, 0); for (let x = -2; x < W + 4; x += 5 + Math.floor(R() * 5)) { const th = 9 + Math.floor(R() * 10); tri(x, hz + 1, th, f, fl); rect('#4a3020', x - 1, hz, 2, 2); } }
  else if (S.far === 'camp') { ridge(fd, hz - 2, 7, 11, 0.5); for (const tx of [0.1, 0.3, 0.7]) { const cx = W * tx, th = 10 + Math.floor(R() * 4); tri(cx, hz + 2, th, '#a83a3a', '#c85a4a'); rect('#3a1a14', cx - 1, hz - 3, 3, 5); rect('#5a3a24', cx, hz - th - 2, 1, 3); }
    const fx = W * 0.45; rect('#5a3a24', fx - 3, hz + 3, 7, 2); rect('#ff8a3a', fx - 2, hz, 5, 3); rect('#ffd447', fx - 1, hz - 2, 3, 3); }
  else if (S.far === 'bog') { ridge(fd, hz - 2, 2, 5, 0); rect('#b8d0c080', 0, hz - 9, W, 4); for (let x = 3; x < W; x += 9 + Math.floor(R() * 12)) { const th = 9 + Math.floor(R() * 10); rect(f, x, hz - th, 2, th + 1); rect(f, x - 3, hz - th + 3, 3, 1); rect(f, x + 2, hz - th + 5, 4, 1); rect(f, x - 2, hz - th + 2, 1, 1); } }
  else if (S.far === 'hills') { ridge(townShade(f, -0.15), hz - 11, 9, 14, 0.2); ridge(f, hz - 4, 6, 9, 2.1); for (let k = 0; k < W / 12; k++) rect(fd, R() * W, hz - 2 - R() * 3, 3, 2); }
  else if (S.far === 'cliffs') { for (let x = 0; x < W; x++) { const y = Math.round(hz - 6 - 12 * Math.abs(((x / 9) % 2) - 1) - 3 * R()); rect(townShade(f, 0.35), x, y, 1, hz - y + 1); }
    for (let y = Math.round(H * 0.05); y <= hz; y++) { const jl = W * 0.07 + 3 * R(), jr = W * 0.07 + 3 * R(); rect(y % 5 ? f : fd, 0, y, jl, 1); rect(y % 5 ? f : fd, W - jr, y, jr, 1); } }
  else if (S.far === 'cave') { ridge(f, hz - 6, 5, 4, 0); rect(fd, 0, 0, W, Math.round(H * 0.08)); for (let x = 1; x < W; x += 4 + Math.floor(R() * 6)) tri(x, Math.round(H * 0.08), 4 + Math.floor(R() * 8), fd, f, true);
    for (let k = 0; k < 3; k++) rect('#9fd3ff', W * (0.2 + 0.3 * k) + R() * 6, hz - 4 - R() * 6, 1, 2); }
  else if (S.far === 'peak') { for (const [px, ph] of [[0.25, 0.75], [0.55, 1], [0.85, 0.7]]) { const th = Math.round(hz * 0.6 * ph), cx = W * px; for (let j = 0; j < th; j++) { const w = 1 + 2 * Math.floor(j * 1.1); rect(j < th * 0.3 ? '#f4f8ff' : j % 5 === 2 ? fl : f, cx - Math.floor(w / 2), hz - th + j, w, 1); } } }
  else if (S.far === 'sea') { rect(f, 0, hz - 10, W, 11); for (let y = hz - 9; y < hz; y += 3) for (let x = (y * 7) % 11; x < W; x += 11 + Math.floor(R() * 8)) rect('#9fd3ff', x, y, 4, 1);
    const lx = W * 0.82; rect('#e8e0d0', lx - 2, hz - 26, 5, 18); rect('#c84a3a', lx - 2, hz - 20, 5, 3); rect('#3a3a44', lx - 3, hz - 29, 7, 3); rect('#ffd447', lx - 1, hz - 28, 3, 2); rect('#8a8478', lx - 5, hz - 9, 11, 3);
    for (const sx of [0.22, 0.5]) { const cx = W * sx; rect('#6a4220', cx - 6, hz - 6, 12, 2); rect('#f4ecd8', cx - 1, hz - 15, 1, 9); tri(cx + 3, hz - 7, 8, '#f4ecd8', '#ffffff'); } }
  else if (S.far === 'dunes') { ridge(townShade(f, 0.12), hz - 6, 5, 16, 0.7); const px = W * 0.7, ph = Math.round(hz * 0.45); for (let j = 0; j < ph; j++) { const w = 1 + 2 * j; rect(j % 6 === 3 ? '#c8a060' : '#e8c890', px - j, hz - ph + j, w, 1); rect('#b88a50', px, hz - ph + j, j + 1, 1); }
    rect('#fff4c0', px - 1, hz - ph, 3, 2); for (const ox of [0.15, 0.36]) { const cx = W * ox; rect('#d8b070', cx - 2, hz - 22, 4, 22); rect('#f4d890', cx - 1, hz - 25, 2, 3); rect('#4a8ad0', cx - 1, hz - 18, 2, 2); } ridge(f, hz - 1, 3, 9, 2.4); }
  else if (S.far === 'moor') { ridge(fd, hz - 4, 3, 12, 0.3); const cx = W * 0.62; rect(f, cx - 12, hz - 14, 24, 14); tri(cx, hz - 13, 9, f, fl); rect(f, cx + 8, hz - 34, 5, 22); tri(cx + 10, hz - 33, 12, f, fl); rect('#ffd447', cx - 6, hz - 9, 2, 3); rect('#ffd447', cx + 2, hz - 9, 2, 3); rect('#ffd447', cx + 10, hz - 26, 1, 2);
    for (let x = 4; x < W; x += 17 + Math.floor(R() * 20)) { if (Math.abs(x - cx) < 20) continue; const th = 10 + Math.floor(R() * 8); rect(f, x, hz - th, 2, th); rect(f, x - 4, hz - th + 2, 4, 1); rect(f, x + 2, hz - th + 4, 4, 1); rect(f, x - 2, hz - th - 2, 1, 3); }
    rect('#c8c0d880', 0, hz - 3, W, 2); }
  else if (S.far === 'spires') { ridge(fd, hz - 3, 4, 10, 1.1); for (const [sx, sh2, fy] of [[0.12, 30, 0.15], [0.33, 22, 0.32], [0.55, 36, 0.1], [0.78, 18, 0.4], [0.92, 26, 0.22]]) { const cx = W * sx, cy = hz * fy;
      for (let j = 0; j < sh2; j++) { const w = Math.max(1, Math.round(5 - Math.abs(j - sh2 / 2) * 8 / sh2)); rect(j % 7 === 3 ? '#e8d8a8' : j < sh2 / 2 ? fl : f, cx - w, cy + j, w * 2, 1); } rect('#8ff0ff', cx - 1, cy + sh2 / 2 - 1, 2, 2); }
    for (let x = 0; x < W; x += 9 + Math.floor(R() * 10)) { const th = 6 + Math.floor(R() * 9); rect(fd, x, hz - th, 3, th + 1); } }
  else if (S.far === 'meadow') { ridge(townShade(f, 0.1), hz - 6, 4, 13, 0.4); for (const [tx2, th] of [[0.1, 0.8], [0.85, 0.95]]) { const cx = W * tx2, hh = Math.round(hz * th); rect('#6a4a2a', cx - 3, hz - hh * 0.55, 7, hh * 0.55 + 1); for (let k = 0; k < 3; k++) rect(k === 1 ? fl : f, cx - 14 + k * 4, hz - hh + k * 6, 28 - k * 8, 12); }
    for (const hx of [0.38, 0.55]) { const cx = W * hx; rect('#e8dcb8', cx - 5, hz - 8, 10, 8); tri(cx, hz - 8, 7, '#c8904c', '#e0a860'); rect('#5a3a24', cx - 1, hz - 4, 3, 4); } }
  // v0.99.167 a haze over the far scenery (things far off fade into the sky)
  { const hc = owHexRgb(S.sky[2]); for (let k = 0; k < 14; k++) rect(`rgba(${hc.join(',')},${(0.3 * k / 13).toFixed(3)})`, 0, hz - 13 + k, W, 1); }
  // the ground: darker toward the horizon, then a little darker again at the very front (one smooth ramp; four bands before), with specks
  for (let y = hz; y < H; y++) { const t = (y - hz) / (H - hz); rect(townShade(g, -0.2 + 0.26 * Math.min(1, t / 0.75) - (t > 0.82 ? (t - 0.82) * 0.5 : 0)), 0, y, W, 1); }
  for (let k = 0; k < W * (H - hz) / 30; k++) rect(townShade(g, R() < 0.5 ? -0.14 : 0.12), R() * W, hz + 1 + R() * (H - hz), R() < 0.5 ? 1 : 2, 1);
  if (S.far === 'bog') for (let k = 0; k < 4; k++) { const px = R() * W, py = hz + 4 + R() * (H - hz - 8), w = 12 + R() * 16; rect('#35524f', px, py, w, 3); rect('#35524f', px + 2, py - 1, w - 4, 5); rect('#6a8a8a', px + 3, py, 4, 1); }
  if (S.far === 'cave' || S.far === 'camp') for (let k = 0; k < 5; k++) rect(S.far === 'cave' ? '#e8dcb8' : '#7a6040', R() * W, hz + 3 + R() * (H - hz - 4), 3, 1);
  if (S.far === 'peak') for (let k = 0; k < 6; k++) rect('#b8c8dc', R() * W, hz + 2 + R() * (H - hz - 3), 6 + R() * 8, 1);
  if (S.far === 'sea') for (let k = 0; k < 5; k++) { const px = R() * W, py = hz + 3 + R() * (H - hz - 4); rect('#f4ecd8', px, py, 2, 1); rect('#c8a070', px + 3, py + 1, 1, 1); }
  if (S.far === 'dunes') for (let k = 0; k < 5; k++) { const px = R() * W, py = hz + 3 + R() * (H - hz - 6); rect(townShade(g, 0.12), px, py, 18 + R() * 14, 1); rect(townShade(g, -0.1), px + 4, py + 1, 12, 1); }
  if (S.far === 'moor') for (let k = 0; k < 8; k++) { const px = R() * W, py = hz + 3 + R() * (H - hz - 4); rect('#9a6aa8', px, py, 2, 1); rect('#3a2a3e', px, py + 1, 2, 1); }
  if (S.far === 'spires') for (let k = 0; k < 4; k++) { const px = R() * W, py = hz + 4 + R() * (H - hz - 8); rect('#8a7860', px, py, 7, 3); rect('#c8b890', px + 1, py, 5, 1); }
  // v0.99.167 a soft light from the upper left (none in a cave)
  if (S.far !== 'cave') { const gl = ctx.createRadialGradient(W * 0.12, -H * 0.1, 0, W * 0.12, -H * 0.1, W * 0.75); gl.addColorStop(0, 'rgba(255,236,190,0.28)'); gl.addColorStop(1, 'rgba(255,236,190,0)'); ctx.fillStyle = gl; ctx.fillRect(0, 0, W, H); }
  if (S.far === 'trees' || S.far === 'hills' || S.far === 'meadow') for (let k = 0; k < 6; k++) { const px = R() * W, py = hz + 3 + R() * (H - hz - 4); rect('#3f8a35', px, py, 1, 2); rect('#3f8a35', px + 2, py, 1, 2); rect(['#ffd447', '#ff7fa8', '#ffffff'][k % 3], px + 1, py - 1, 1, 1); }
}
// anchor points (the bottom centre of each unit) for n units in a zone of the ground: columns of up to 2 (3 or 4 when crowded), every other column
// half a row lower; the first column is at the back for the enemies (left) and nearest you for your creatures (right). s: the sprite's size, a
// multiple of 16
function wildsSlots(n, x0, x1, y0, y1, fromRight) {
  if (!n) return [];
  // v0.99.152 a short scene (a small screen) stands them side by side: no more rows than fit with the smallest sprite and its name plate (about 64 px)
  const rows = Math.min(n <= 2 ? n : n <= 4 ? 2 : n <= 9 ? 3 : 4, Math.max(1, Math.floor((y1 - y0) / 64))), cols = Math.ceil(n / rows), cw = (x1 - x0) / cols, uh = (y1 - y0) / (rows + (cols > 1 ? 0.5 : 0));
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
  if (c.boss) cls.push('boss'); if (c.foil) cls.push('foil');   // v0.99.158 a foil creature shimmers
  if (wHas(c, 'flying')) cls.push('fly');   // v0.99.169 a flyer hovers over its shadow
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
  const intent = !ghost && c.foe && D.phase === 'main' && wildsWillAttack(D, c);   // v0.99.160 it will attack you next, for this much
  return h('div', { class: cls.join(' '), 'data-id': ghost ? null : c.id, 'data-gid': ghost ? c.id : null, role: ghost ? null : 'button', tabindex: ghost ? null : '0', 'aria-label': ghost ? null : label, 'aria-hidden': ghost ? 'true' : null, title: ghost ? null : label,
      style: `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px;width:${Math.round(at.w)}px;z-index:${Math.round(at.y)};--s:${at.s}px;--d:${(c.id % 7) * 0.29}s;--z:${(at.z || 1).toFixed(2)}`, onclick: ghost ? null : () => wildsUnitClick(c.id) },
    st ? h('span', { class: 'wd-st', text: st }) : null, intent ? h('span', { class: 'wd-intent', title: `${c.name} will attack you for ${wP(c)} next turn`, text: `\u2694${wP(c)}` }) : null,
    ghost && c.foe ? h('span', { class: 'wd-ko', 'aria-hidden': 'true', text: 'KO!' }) : null,
    h('span', { class: 'wd-body' }, wildsSpriteCv(c)),
    h('span', { class: 'wd-plate' }, h('b', { class: 'wd-name', text: c.name }),
      h('span', { class: 'wd-stat' }, h('span', { class: 'wd-pt', text: `${wP(c)}/${wT(c)}` }), h('span', { class: 'wd-hp' }, wildsDrain(D, c.id, Math.round(hp / Math.max(1, hpMax) * 100)), h('i', { style: `width:${Math.round(hp / Math.max(1, hpMax) * 100)}%` })), h('span', { class: 'wd-hpn', text: String(hp) })),
      c.boss ? h('span', { class: 'wd-lives', text: '♥'.repeat(Math.max(0, c.lives)) }) : null, c.kw.length ? h('span', { class: 'wd-kw', text: c.kw.join(', ') }) : null),
    !ghost && !c.foe && c.mana ? h('button', { class: 'wd-mana', text: `Tap: +${c.mana} mana`, disabled: c.tapped || sick || (D.phase !== 'main' && D.phase !== 'block'), onclick: e => { e.stopPropagation(); wildsTapMana(c.id); wildsRender(); } }) : null,
    ...wildsPops(hits));
}
// you, at the far right facing the enemies, in the outfit you wear in town
function wildsHeroEl(D, at) {
  // v0.99.166 the new figure (the owner: "we can just apply the updated hero model for now and leave the creatures the same"), facing the foes, sword on its back
  const hits = D.hits.filter(x => x.id === 'you'), cv = document.createElement('canvas'); cv.width = HERO2_W; cv.height = HERO2_H; cv.className = 'wd-spr wd-spr2';
  cv.getContext('2d').drawImage(hero2Frame(townHeroPal(), 'w', { sword: 1 }), 0, 0);
  return h('div', { class: 'wd-hero' + (hits.some(x => !x.heal) ? ' hit' : '') + (D.phase === 'lost' ? ' down' : ''), role: 'img', 'aria-label': `You, ${D.life} life`, style: `left:${Math.round(at.x)}px;top:${Math.round(at.y)}px;width:${Math.round(at.w)}px;z-index:${Math.round(at.y)};--s:${at.s}px` },
    h('span', { class: 'wd-body' }, cv), h('span', { class: 'wd-plate' }, h('b', { class: 'wd-name', text: 'You' }), h('span', { class: 'wd-life', text: `♥ ${D.life}` }), (p => h('span', { class: 'wd-hp wd-lifebar' }, wildsDrain(D, 'you', p), h('i', { style: `width:${p}%` })))(Math.max(0, Math.min(100, Math.round(D.life / (D.maxLife || 20) * 100)))), (n => n ? h('span', { class: 'wd-inc' + (n >= D.life ? ' lethal' : ''), text: `\u2212${n}` }) : null)(D.phase === 'block' ? wildsIncoming(D) : 0)), ...wildsPops(hits),
    (D.relics || []).length ? h('span', { class: 'wd-relics', 'aria-label': 'Relics: ' + D.relics.join(', ') }, ...D.relics.map((n, k) => h('span', { class: 'wd-relic ' + WILDS_RELICS[n], title: `${n}: ${WILDS_RELIC_TEXT[WILDS_RELICS[n]]}`, style: `--k:${k};--n:${D.relics.length}` }))) : null);   // v0.99.136
}
// lays out the scene in the stage's own size, in pixels: the backdrop at a third of it (so each of its pixels is 3 by 3), then everyone on the ground
function wildsStage(D, stage) {
  const W = stage.clientWidth || 360, H = stage.clientHeight || 240;
  const cv = h('canvas', { class: 'wd-bg', width: Math.max(80, Math.round(W / 3)), height: Math.max(50, Math.round(H / 3)), 'aria-hidden': 'true' }); wildsDrawScene(cv, D.stop && typeof D.stop === 'object' ? (D.stop.scene || 0) : D.stop); if (D.stop && D.stop.night) owNightScene(cv);   // the Open World after dark (src/95-open-world-night.js)
  const list = (L, foe) => { const out = L.map(c => [c, false]); for (const f of (D.fell || []).filter(f => !!f.c.foe === foe).sort((a, b) => a.at - b.at)) out.splice(Math.min(f.at, out.length), 0, [f.c, true]); return out; };
  const foes = list(D.foes, true), mine = list(D.mine, false), y0 = H * 0.24, y1 = H * 0.97, fx1 = W * 0.5, kids = [cv]; let fx0 = W * 0.02;
  if (foes.length && foes[0][0].boss) {   // a boss stands at the back, larger, with the rest in front of it
    const bw = foes.length > 1 ? (fx1 - fx0) * 0.42 : fx1 - fx0, k = Math.max(3, Math.min(7, Math.floor(Math.min((y1 - y0) * 0.8 - 40, bw - 8) / 16)));
    const [b, ghost] = foes.shift(); kids.push(wildsUnitEl(D, b, { x: fx0 + bw / 2, y: (y0 + y1) / 2 + (16 * k + 40) / 2, w: Math.max(16 * k, Math.min(bw - 4, 150)), s: 16 * k }, ghost)); fx0 += bw;
  }
  const deep = at => { at.z = 0.84 + 0.28 * Math.max(0, Math.min(1, (at.y - y0) / Math.max(1, y1 - y0))); return at; };   // v0.99.169 depth: further back, smaller
  wildsSlots(foes.length, fx0, fx1, y0, y1, false).forEach((at, i) => kids.push(wildsUnitEl(D, foes[i][0], deep(at), foes[i][1])));
  if (mine.length) wildsSlots(mine.length, W * 0.51, W * 0.8, y0, y1, true).forEach((at, i) => kids.push(wildsUnitEl(D, mine[i][0], deep(at), mine[i][1])));
  else kids.push(h('span', { class: 'wd-empty', style: `left:${Math.round(W * 0.655)}px;top:${Math.round(H * 0.62)}px`, text: 'Your creatures stand here' }));
  const hk = Math.max(3, Math.min(6, Math.floor(Math.min(H * 0.32, W * 0.13) / 12)));
  kids.push(wildsHeroEl(D, { x: W * 0.905, y: H * 0.86, w: Math.max(12 * hk, W * 0.16), s: 12 * hk }));
  stage.classList.toggle('fast', !!settings.wdFast);   // v0.99.169 battle speed (the Open World's menu)
  stage.replaceChildren(...kids); wildsMotion(D, stage);
  D.hpWas = {}; for (const c of D.mine.concat(D.foes)) D.hpWas[c.id] = Math.round(Math.max(0, wHPMax(c) - c.dmg) / Math.max(1, wHPMax(c)) * 100); D.hpWas.you = Math.max(0, Math.min(100, Math.round(D.life / (D.maxLife || 20) * 100))); D.banners = [];
}
// v0.99.169 the pale part of a bar that drains away after a hit (from what it was at the last drawing)
function wildsDrain(D, id, now) { const was = D.hpWas && D.hpWas[id]; return was != null && was > now ? h('u', { style: `width:${was}%;--to:${now}%` }) : null; }
// ---- v0.99.153 the scene moves: everyone walks in at the start of a fight, an attacker runs at its enemy and back, a spell flies from you to its
// target and bursts there (its numbers show as it lands), a creature you cast arrives in a ring of light, and the winners jump for joy.
const WILDS_FX_COL = { W: '#fff1a8', U: '#5fb8ff', B: '#b77cff', R: '#ff6a2a', G: '#5fdc5a', '': '#d8d8ec' };
function wildsMotion(D, stage) {
  D.timing = [];   // v0.99.170 the moments for timed hits (src/95-wilds-timing.js): none unless something moves
  if (document.body.classList.contains('a11y-calm') || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const sr = stage.getBoundingClientRect(), z = sr.width / (stage.offsetWidth || 1) || 1;
  const unitEl = id => id === 'you' ? stage.querySelector('.wd-hero') : stage.querySelector(`[data-id="${id}"]`) || stage.querySelector(`[data-gid="${id}"]`);
  const at = el => { const b = (el.querySelector('.wd-body') || el).getBoundingClientRect(); return [(b.left + b.width / 2 - sr.left) / z - stage.clientLeft, (b.top + b.height / 2 - sr.top) / z - stage.clientTop, b.width / z]; };
  const fx = (cls, x, y, c, extra) => { const e = h('span', Object.assign({ class: 'wd-fx ' + cls, 'aria-hidden': 'true', style: `left:${Math.round(x)}px;top:${Math.round(y)}px;--c:${c}` }, extra || {})); stage.append(e); return e; };
  let hd = 0; const prev = D.lastIds; D.lastIds = new Set(D.mine.concat(D.foes).map(c => c.id));   // who was here before (for tokens that just arrived)
  if (!D.entered) { D.entered = true; stage.querySelectorAll('.wd-unit, .wd-hero').forEach(el => el.classList.add('enter')); }
  const sp = settings.wdFast ? 0.55 : 1, hitAt = new Map(), timed = []; let last = 0;   // v0.99.169 each attacker in turn (sp: battle speed); hitAt: when each one hit is first struck
  (D.dash || []).forEach((d, i) => {   // it winds up, runs at its enemy (most of the way), holds on the hit and arcs back
    const a = unitEl(d.id), b = unitEl(d.to); if (!a || !b) return; const [x0, y0] = at(a), [x1, y1, bw] = at(b), t0 = i * 0.42 * sp, t = t0 + 0.34 * sp;
    a.style.setProperty('--dx', Math.round((x1 - x0) * 0.8) + 'px'); a.style.setProperty('--dy', Math.round((y1 - y0) * 0.8) + 'px'); a.style.setProperty('--tdir', x1 > x0 ? 1 : -1); a.style.setProperty('--dd', t0.toFixed(2) + 's');
    a.classList.remove('lunge'); a.classList.add('dash'); if (!hitAt.has(d.to)) hitAt.set(d.to, []); hitAt.get(d.to).push(t); last = Math.max(last, t);
    timed.push({ from: d.id, to: d.to, t }); if (wildsTimedOn()) fx('cue', x1, y1, '#ffd447', { style: `left:${Math.round(x1)}px;top:${Math.round(y1)}px;--hd:${Math.max(0, t - 0.36 * sp).toFixed(2)}s` });   // v0.99.170 a ring closing on the moment to press
    fx('spark', x1 - (x1 > x0 ? 1 : -1) * bw * 0.25, y1 - bw * 0.1, '#ffd447', { style: `left:${Math.round(x1 - (x1 > x0 ? 1 : -1) * bw * 0.25)}px;top:${Math.round(y1 - bw * 0.1)}px;--hd:${t.toFixed(2)}s` });
  });
  for (const [id, ts] of hitAt) { const el = unitEl(id); if (!el) continue; el.style.setProperty('--hd', ts[0].toFixed(2) + 's'); el.querySelectorAll('.wd-pop:not(.heal)').forEach((p, k) => p.style.setProperty('--hd', (ts[Math.min(k, ts.length - 1)]).toFixed(2) + 's'));
    if (id === 'you') { stage.classList.remove('thud'); void stage.offsetWidth; stage.style.setProperty('--hd2', ts[0].toFixed(2) + 's'); stage.classList.add('thud'); } }
  if (last) hd = Math.max(hd, last);
  wildsTimedSet(D, timed);
  const hero = unitEl('you'), [hx, hy] = hero ? at(hero) : [stage.clientWidth * 0.9, stage.clientHeight * 0.7];
  for (const f of D.fx || []) {
    const c = WILDS_FX_COL[f.col] || WILDS_FX_COL[''], to = f.to === 'each' || f.to === 'you' ? null : unitEl(f.to);
    const from = f.from && f.from !== 'you' ? unitEl(f.from) : null, [sx, sy] = from ? at(from) : [hx, hy];
    if (f.k === 'cast') { if (hero) hero.classList.add('cast'); fx('glow', hx, hy, c); }
    else if (f.k === 'summon') { const u = unitEl(f.to); if (u) { const [x, y, w] = at(u); u.classList.add('arrive'); fx('ring', x, y + w / 2, c); } }
    else if ((f.k === 'dmg' || f.k === 'kill') && to) {   // a bolt from you (or the creature whose ability it is) to the target, and a burst where it lands
      const [x, y] = at(to), dx = Math.round(x - sx), dy = Math.round(y - sy);
      for (let k = 0; k < 3; k++) fx('bolt', sx, sy, c, { style: `left:${Math.round(sx)}px;top:${Math.round(sy)}px;--c:${c};--dx:${dx}px;--dy:${dy}px;--k:${k}` });
      fx(f.k === 'kill' ? 'burst doom' : 'burst', x, y, c); hd = Math.max(hd, 0.32);
    }
    else if (f.k === 'dmg' && f.to === 'each') { fx('wave', stage.clientWidth / 2, stage.clientHeight * 0.75, c); hd = Math.max(hd, 0.3); }
    else if (f.k === 'pump' || f.k === 'ctr' || f.k === 'gain' || f.k === 'draw' || f.k === 'extra' || f.k === 'twister') {   // sparkles rising round it
      const [x, y] = to ? at(to) : [hx, hy]; const e = fx('rise', x, y, c); for (let k = 0; k < 6; k++) e.append(h('i', { style: `--k:${k}` }));
    }
    else if (f.k === 'token' && prev) stage.querySelectorAll('.wd-unit.mine[data-id]').forEach(u => { if (!prev.has(+u.dataset.id)) { u.classList.add('arrive'); const [x, y, w] = at(u); fx('ring', x, y + w / 2, c); } });
  }
  if (D.phase === 'won') stage.querySelectorAll('.wd-unit.mine, .wd-hero').forEach(el => el.classList.add('cheer'));
  if (hd) stage.style.setProperty('--hd', hd + 's');
  (D.banners || []).forEach((t, k) => { const e = fx('banner', 0, stage.clientHeight * 0.36, '#fff4d6'); e.textContent = t; e.style.setProperty('--bd', (k ? hd + 0.45 * sp : 0).toFixed(2) + 's'); });   // v0.99.169 whose turn it is
}
// a new window size lays the scene out again (with no numbers or steps replayed)
let wildsResizeT = 0;
window.addEventListener('resize', () => { cancelAnimationFrame(wildsResizeT); wildsResizeT = requestAnimationFrame(() => { const D = wildsDuel, st = document.querySelector('#wdBox .wd-stage'); if (D && st) wildsStage(D, st); }); });
function wildsPrompt(D) {
  const nm = id => ((wildsFind(D, id) || {}).name || '');
  if (D.pend) return `Choose ${WILDS_TGT[D.pend.fx[D.pend.got.length].tg] === 'any target' ? 'a creature' : WILDS_TGT[D.pend.fx[D.pend.got.length].tg]} for ${D.pend.name}: ${wildsFxText(D.pend.fx[D.pend.got.length])}.`;
  if (D.phase === 'main') return D.sel ? `${nm(D.sel)} is ready: choose an enemy to fight.` : `Turn ${D.turn}: what will you do?`;
  if (D.phase === 'block') return D.sel ? `Now choose the attacker ${nm(D.sel)} blocks.` : 'The enemies attack! Choose your blockers (or let them through), then Done blocking. Instants work now too.';
  return D.phase === 'won' ? 'You win!' : D.endWhy || 'You were beaten.';
}
// ---- v0.99.151 the battle screen, in the way of old console RPGs. A message window on top says what just happened; the scene takes whatever
// height is left; under it a text window (left) and a small command window (right): Spells, Fight (Block when the enemies attack), Bag, Run and
// End turn (Done blocking). The text window shows the list for the command you chose: the cards in your hand, your creatures, the enemies to
// fight, the targets of a spell, the blockers, or your bag (Potions in the Open World, and your relics). A long list scrolls inside its window, so
// the screen itself never scrolls, whatever its size. Tapping creatures in the scene works as before.
function wildsView(D) {
  if (D.pend) return 'target';
  if (D.phase === 'main' && D.sel) return 'foe';
  if (D.uiPhase !== D.phase) { D.uiPhase = D.phase; D.ui = D.phase === 'block' ? 'block' : 'spells'; }   // a new phase starts on its usual list
  const ok = D.phase === 'block' ? ['block', 'spells', 'bag', 'log'] : ['spells', 'fight', 'bag', 'log'];   // v0.99.160 the log too
  return ok.includes(D.ui) ? D.ui : ok[0];
}
// a creature as a row of a list: its name, power/toughness, health, and a note (why it can't act, or what it is doing)
function wildsRow(D, c, note, onclick, extra) {
  const hpMax = wHPMax(c), hp = Math.max(0, hpMax - c.dmg);
  return h('button', { type: 'button', class: 'wd-row ' + (c.foe ? 'foe' : 'mine') + (extra ? ' ' + extra : ''), 'data-u': c.id, onclick },
    h('b', { class: 'wd-rname', text: c.name }), h('span', { class: 'wd-rpt', text: `${wP(c)}/${wT(c)}` }),
    h('span', { class: 'wd-hp' }, h('i', { style: `width:${Math.round(hp / Math.max(1, hpMax) * 100)}%` })), h('span', { class: 'wd-rnote', text: note }));
}
const wildsAlive = L => L.filter(c => !wDead(c));
function wildsItems(D, view) {
  const none = t => h('p', { class: 'wd-none', text: t });
  if (view === 'target') {   // the legal targets, the enemies first
    const f = D.pend.fx[D.pend.got.length], L = wildsLegal(D, f);
    return L.length ? L.map(c => { const o = wildsSpellOdds(f, c);   // v0.99.160 what it does to each
      return wildsRow(D, c, (c.foe ? 'enemy' : 'yours') + (o ? ': ' + o.t : ''), () => wildsUnitClick(c.id), 'tgt' + (o ? ' odds-' + o.k : '')); }) : [none('Nothing can be chosen.')];
  }
  if (view === 'foe') { const a = D.mine.find(c => c.id === D.sel), best = a && wildsBestFoe(D, a);   // v0.99.160 what each fight will do, and the best one
    return wildsAlive(D.foes).map(c => { const o = a && wildsFightOdds(a, c), kw = c.kw.join(', ');
      return wildsRow(D, c, o ? `${c === best ? '\u2605 ' : ''}${o.t}${kw ? ' \u00b7 ' + kw : ''}` : kw || 'enemy', () => wildsUnitClick(c.id), (o ? 'odds-' + o.k : '') + (c === best ? ' best' : '')); }); }
  if (view === 'fight') { const L = wildsAlive(D.mine);
    return L.length ? L.map(c => { const why = wildsCanFight(D, c), bf = !why && wildsBestFoe(D, c), win = bf && wildsFightOdds(c, bf).k === 'good', note = !why ? (win ? `ready: can beat ${bf.name}` : 'ready to fight') : c.tapped ? 'tapped' : c.sick && !wHas(c, 'haste') ? 'just arrived: fights next turn' : wHas(c, 'defender') ? "defender: can't attack" : why;
      return wildsRow(D, c, note, () => wildsUnitClick(c.id), why ? 'no' : win ? 'odds-good' : ''); }) : [none('You have no creatures yet: cast one from Spells.')]; }
  if (view === 'log') return wildsLogItems(D);   // v0.99.160 (src/95-wilds-tactics.js)
  if (view === 'block') { const P = wildsBlockPanel(D); if (!P) return [none('Nothing attacks.')];   // v0.99.160 Best blocks, with what it would let through
    const B = wildsBestBlocks(D), n = Object.values(B).reduce((s, L) => s + L.length, 0), through = wildsIncoming(D, B);
    return [h('button', { type: 'button', class: 'wd-row auto', id: 'wdBest', disabled: !n, onclick: wildsUseBestBlocks },
      h('b', { class: 'wd-rname', text: 'Best blocks' }), h('span', { class: 'wd-rpt', text: n ? `${through} through` : '' }),
      h('span', { class: 'wd-rnote', text: n ? `${n} blocker${n === 1 ? '' : 's'}: the game picks, you can change any` : 'nothing of yours can block well' })), P]; }
  if (view === 'bag') {
    const out = [];
    if (D.stop && D.stop.world) { const np = owState().bag.potion, max = D.maxLife || 20;   // v0.99.138 a Potion in an Open World fight
      out.push(h('button', { type: 'button', class: 'wd-row bag', id: 'wdPotion', disabled: !np || D.life >= max, title: !np ? 'You have no Potions (buy them at the Card Shop, Supplies)' : D.life >= max ? 'Your life is full' : null, onclick: owBattlePotion },
        h('b', { class: 'wd-rname', text: 'Potion' }), h('span', { class: 'wd-rpt', text: `×${np}` }), h('span', { class: 'wd-rnote', text: !np ? 'none left: buy them at the Card Shop (Supplies)' : D.life >= max ? 'your life is full' : `+${OW_POTION_LIFE} life, up to ${max}` })));
      const pp = owState().bag.petal, ok = D.phase === 'main' || D.phase === 'block';   // v0.99.155 a Lotus Petal: +1 mana this turn
      if (pp) out.push(h('button', { type: 'button', class: 'wd-row bag', id: 'wdPetal', disabled: !ok, onclick: owBattlePetal }, h('b', { class: 'wd-rname', text: 'Lotus Petal' }), h('span', { class: 'wd-rpt', text: `×${pp}` }), h('span', { class: 'wd-rnote', text: `+1 mana this turn (you have ${D.mana})` })));
      const ne = owState().bag.elixir, picks = owElixirPicks(D), live = D.phase !== 'won' && D.phase !== 'lost';   // v0.99.165 an Elixir: a card's uses back
      if (D.elixirPick && ne && picks.length) return [h('button', { type: 'button', class: 'wd-row bag', id: 'wdElixirBack', onclick: () => { D.elixirPick = false; wildsRender(); } }, h('b', { class: 'wd-rname', text: '\u2190 Back' }), h('span', { class: 'wd-rpt', text: '' }), h('span', { class: 'wd-rnote', text: 'choose a card: all of its uses come back to your library' }))]
        .concat(picks.map(([n, k]) => h('button', { type: 'button', class: 'wd-row bag', 'data-elixir': n, onclick: () => owBattleElixir(n) }, h('b', { class: 'wd-rname', text: n }), h('span', { class: 'wd-rpt', text: `${k} used` }), h('span', { class: 'wd-rnote', text: `${k === 1 ? 'it goes' : 'they go'} back into your library` }))));
      D.elixirPick = false;
      if (ne) out.push(h('button', { type: 'button', class: 'wd-row bag', id: 'wdElixir', disabled: !live || !picks.length, onclick: () => { D.elixirPick = true; wildsRender(); } }, h('b', { class: 'wd-rname', text: 'Elixir' }), h('span', { class: 'wd-rpt', text: `×${ne}` }), h('span', { class: 'wd-rnote', text: picks.length ? "a used card's uses back to your library" : 'no card used yet' })));
    }
    for (const n of D.relics || []) out.push(h('div', { class: 'wd-row bag relic' }, h('b', { class: 'wd-rname', text: n }), h('span', { class: 'wd-rpt', text: 'relic' }), h('span', { class: 'wd-rnote', text: WILDS_RELIC_TEXT[WILDS_RELICS[n]] })));
    return out.length ? out : [none(D.stop && D.stop.world ? 'Your bag is empty.' : 'Your bag is empty. Potions work in the Open World.')];
  }
  // spells: the cards in your hand, and a creature of yours that taps for mana
  const out = wildsAlive(D.mine).filter(c => c.mana && !c.tapped && !(c.sick && !wHas(c, 'haste'))).map(c => h('button', { type: 'button', class: 'wd-row mine mana', 'data-u': c.id, 'data-mana': '1', onclick: () => { wildsTapMana(c.id); wildsRender(); } },
    h('b', { class: 'wd-rname', text: c.name }), h('span', { class: 'wd-rpt', text: `+${c.mana} mana` }), h('span', { class: 'wd-rnote', text: 'tap it for mana' })));
  D.hand.forEach((n, i) => { const r = wildsRead(n), why = (D.phase === 'main' || D.phase === 'block') ? wildsCanCast(D, i) : 'the duel is over';
    out.push(h('button', { type: 'button', class: 'wd-card ' + wildsColCls(r) + (why ? ' no' : ''), 'data-i': i, title: why ? `${n}: ${why}` : `Cast ${n}`, onclick: () => wildsHandClick(i) },
      h('span', { class: 'wd-cost', text: String(r.cost || 0) }), h('b', { text: n }), h('span', { class: 'wd-ctext', text: wildsCardText(r) }))); });
  return out.length ? out : [none('Your hand is empty.')];
}
// the command window: your mana and library, then the commands
function wildsCmds(D, view) {
  const pips = []; for (let k = 0; k < Math.max(D.max, D.mana); k++) pips.push(h('i', { class: 'wd-pip' + (k < D.mana ? ' on' : '') }));
  const b = (text, a) => h('button', Object.assign({ type: 'button', text }, a, { class: 'wd-cmdb' + (a.cls ? ' ' + a.cls : ''), cls: null }));
  const tab = (k, text) => b(text, { 'data-cmd': k, 'aria-pressed': view === k || (k === 'fight' && view === 'foe') ? 'true' : 'false', onclick: () => { D.ui = k; D.sel = null; D.into = true; wildsRender(); } });
  const live = D.phase === 'main' || D.phase === 'block'; let cmds = [];
  if (live && D.pend) cmds = D.pend.spell ? [b('Cancel', { 'data-cmd': 'cancel', cls: 'wide', onclick: () => { D.pend = null; wildsRender(); } })] : [h('p', { class: 'wd-none', text: 'Choose first.' })];
  else if (live) cmds = [tab('spells', `Spells ${D.hand.length}`), D.phase === 'block' ? tab('block', 'Block') : tab('fight', 'Fight'), tab('bag', 'Bag'), b('Run', { 'data-cmd': 'run', onclick: wildsFlee }),
    D.phase === 'main' ? b('End turn', { id: 'wdEnd', cls: 'primary wide' + (wildsIdle(D) ? ' nudge' : ''), onclick: () => { wildsEndTurn(); wildsNoBlockers(); wildsRender(); } }) : b('Done blocking', { id: 'wdDone', cls: 'primary wide', onclick: () => { wildsDoneBlocking(); wildsRender(); } })];
  return h('div', { class: 'wd-cmds', role: 'group', 'aria-label': 'Commands' },
    h('div', { class: 'wd-me' }, h('span', { class: 'wd-manab' }, h('span', { text: `Mana ${D.mana}/${D.max} ` }), h('span', { class: 'wd-pips' }, ...pips)), h('span', { class: 'wd-lib', text: `Library ${D.lib.length}` })),
    h('div', { class: 'wd-grid' }, ...cmds));
}
// v0.99.152 what a game controller's buttons do now, in the top bar (shown only while a controller is in use)
function wildsKeys(D) {
  const k = (b, t) => [h('b', { class: 'wd-key', text: b }), h('span', { text: t })], live = D.phase === 'main' || D.phase === 'block';
  return live ? [...k('A', 'choose'), ...k('B', 'back'), ...k('X', D.phase === 'block' ? 'done' : 'end turn'), ...(D.stop && D.stop.world ? k('Y', 'Potion') : []), ...(D.pend ? [] : k('L1 R1', 'lists')), ...(D.phase === 'block' && !D.pend ? k('Start', 'best blocks') : []), ...(D.pend ? [] : k('Select', 'log'))] : [];
}
// v0.99.152 a sound for what just happened: the fight's end, a hit, a spell cast, or a boost. Each render plays at most one
function wildsSound(D) {
  let k = null; const top = D.log[0] || '';
  if ((D.phase === 'won' || D.phase === 'lost') && !D.sndEnd) { D.sndEnd = true; k = D.phase === 'won' ? 'win' : 'counter'; }
  else if (D.hits.some(x => !x.heal)) k = 'hit';
  else if (top !== D.sndLog && /^You (cast|play) /.test(top)) k = 'cast';
  else if (D.hits.length) k = 'resolve';
  D.sndLog = top; if (k) try { sfx(k, true); } catch (e) { /* no sound */ }
}
function wildsRender() {
  const D = wildsDuel, box = document.getElementById('wdBox'); if (!D || !box) return; const fk = wildsFocusKey(document.activeElement);   // v0.99.138
  const turn = document.getElementById('wdTurn'); if (turn) turn.textContent = D.phase === 'block' ? `Turn ${D.turn} · enemy attack` : `Turn ${D.turn}`;
  const keys = document.getElementById('wdKeys'); if (keys) keys.replaceChildren(...wildsKeys(D));
  const view = wildsView(D), hurt = D.hits.some(x => x.id === 'you' && !x.heal), stage = h('div', { class: 'wd-stage' + (D.phase === 'block' ? ' attack' : '') + (hurt ? ' quake' : '') });   // v0.99.160 the scene shakes when you are hit
  const note = D.why || D.tip, idle = view !== 'log' && wildsIdle(D), danger = view === 'log' ? '' : idle ? 'Nothing left to do this turn: End turn.' : wildsDanger(D);
  box.replaceChildren(
    h('div', { class: 'wd-msg', 'aria-live': 'polite', title: 'Tap to see the whole battle', onclick: () => wildsToggleLog() }, note ? h('p', { class: D.why ? 'wd-why' : 'wd-tip', text: note }) : null, ...D.log.slice(0, note ? 1 : 2).map(s => h('p', { class: 'wd-log', text: s }))),
    stage,
    h('div', { class: 'wd-menu' },
      h('div', { class: 'wd-win', 'data-view': view }, h('p', { class: 'wd-prompt', text: view === 'log' ? 'The battle so far, newest first.' : wildsPrompt(D) }),
        danger ? h('p', { class: 'wd-danger' + (idle ? ' idle' : /last life/.test(danger) ? ' lethal' : ''), text: danger }) : null,
        h('div', { class: 'wd-list' + (view === 'spells' ? ' cards' : view === 'log' ? ' log' : '') }, ...wildsItems(D, view))),
      wildsCmds(D, view)));
  wildsStage(D, stage); wildsRefocus(D, fk); wildsSound(D);
  D.hits = []; D.why = ''; D.tip = ''; D.lunge = []; D.fell = []; D.fx = []; D.dash = [];
  if ((D.phase === 'won' || D.phase === 'lost') && !document.querySelector('#wildsRoot .town-dlg')) { document.querySelectorAll('#wildsRoot .wd-trans').forEach(e => e.remove()); wildsEndDlg(); }   // v0.99.160 never under the way-in's cover
}
function wildsEndDlg() {
  if (wildsDuel && wildsDuel.stop && wildsDuel.stop.world) { owEndDlg(wildsDuel); return; }   // v0.99.136
  const D = wildsDuel, S = WILDS_TRAIL[D.stop]; sgJingle(D.phase === 'won' ? 'win' : 'lose');   // v0.99.157 (src/96-game-music.js)
  if (D.phase === 'won') wildsDialog('Victory!', [`You cleared ${S.name}.`, `+${D.reward.coins} coins${D.reward.pack ? ' and a pack: open it at the Card Shop in town' : ''}.`, D.stop < WILDS_TRAIL.length - 1 && D.reward.first ? `The way to ${WILDS_TRAIL[D.stop + 1].name} is open.` : '', D.unlocksWorld ? 'You have cleared the training grounds! The north gate in town is open now: the Open World lies beyond it.' : ''].filter(Boolean), [{ text: 'Back to the trail', primary: true, fn: wildsMapView }], null, true);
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
    if (!c.foe) { const b = wildsBlockOf(D, c.id), can = D.attackers.filter(id => !wildsCanBlock(D, c, D.foes.find(x => x.id === id)));
      if (b) { wildsBlock(c.id, b); D.sel = null; } else if (c.tapped) D.why = `${c.name} is tapped and can't block.`; else if (can.length === 1 && D.sel !== c.id) { wildsBlock(c.id, can[0]); D.sel = null; } else D.sel = D.sel === c.id ? null : c.id; }   // v0.99.138 one attacker it can block: it blocks that one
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
  const D = wildsDuel; if (D) { const back = !D.pend && !D.sel && e.target && e.target.closest && e.target.closest('#wdBox .wd-list') && root.querySelector('#wdBox .wd-cmdb[aria-pressed="true"]');
    if (back) { back.focus(); return; }   // v0.99.151 from a list back to the commands
    if (D.pend && D.pend.spell) D.pend = null; else if (D.sel) D.sel = null; else if (!D.pend && (D.phase === 'main' || D.phase === 'block')) { wildsFlee(); return; } wildsRender(); return; }   // v0.99.138 nothing to drop: run?
  if (root.dataset.ow) { owMenu(); return; }   // v0.99.136 the Open World; v0.99.158 Esc opens its menu (src/95-open-world-menu.js)
  closeWilds(true);
}, true);
