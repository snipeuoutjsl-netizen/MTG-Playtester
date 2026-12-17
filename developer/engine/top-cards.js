// The release bar for the new engine: the 100 most played cards in Standard and in Modern (names only; card text is never committed).
// Source: MTGGoldfish "Format Staples", built from tournament decklists, read on 17 December 2026:
//   https://www.mtggoldfish.com/format-staples/standard/full/{all,creatures,spells,lands}
//   https://www.mtggoldfish.com/format-staples/modern/full/{all,creatures,spells,lands}
// Each page lists its top 50. The four pages were merged (no card is on two of them), sorted by % of decks and then by copies
// played, and cut at 100. Basic lands are not counted by the site. Ties at the cut (10% in Standard, 8% in Modern) fall by copies.
// Each entry: [name, % of decks, average copies].
const STANDARD = [
  ['Multiversal Passage', 49, 2.2], ['Spell Snare', 39, 2.7], ['Duress', 36, 3], ['Starting Town', 32, 3.5], ['Flashfreeze', 31, 1.6],
  ['Strategic Betrayal', 30, 2.1], ['Ghost Vacuum', 30, 1.3], ['Seam Rip', 29, 3], ['Hallowed Fountain', 28, 3.4], ['The Theorist, Jace Beleren', 28, 2.8],
  ['Steam Vents', 27, 3.7], ['Fire Magic', 27, 2], ['Gloomlake Verge', 26, 3.3], ['Erode', 25, 1.9], ['Negate', 25, 1.6],
  ['Bitter Triumph', 24, 2.2], ['Disdainful Stroke', 24, 1.2], ['No More Lies', 22, 2.6], ['Torch the Tower', 21, 3.5], ['Sear', 21, 1.8],
  ['Requiting Hex', 20, 3.4], ['Day of Judgment', 20, 2.9], ['Consult the Star Charts', 20, 2.8], ['Spell Pierce', 20, 1.8], ['Practiced Offense', 19, 3.7],
  ['Torpor Orb', 19, 1.8], ['Emeritus of Ideation', 19, 1.6], ['Watery Grave', 18, 3.9], ['Stock Up', 18, 3.3], ['Great Hall of the Biblioplex', 18, 3.2],
  ['Rest in Peace', 18, 1.9], ['Cavern of Souls', 18, 1.8], ['Floodfarm Verge', 17, 3.7], ['Burst Lightning', 17, 3], ['Sacred Foundry', 17, 2.6],
  ['Guiding Hydra', 16, 1.1], ['Riverpyre Verge', 15, 3.7], ['Shipwreck Marsh', 15, 3], ['Clarion Conqueror', 15, 2.3], ['Deadly Cover-Up', 15, 2.3],
  ['Flashback', 15, 2.3], ['Restless Reef', 15, 2.2], ['Engineered Explosives', 15, 1.7], ['Leatherhead, Swamp Stalker', 15, 1.6], ['Test of Courage', 15, 1.6],
  ['Annul', 15, 1.4], ['Gene Pollinator', 14, 4], ['Llanowar Elves', 14, 3.9], ['Spirebluff Canal', 14, 3.8], ['Blood Crypt', 14, 3.6],
  ['Stomping Ground', 14, 3.4], ['Get Lost', 14, 2.5], ['Surrak, Elusive Hunter', 14, 2.3], ['Sunbillow Verge', 14, 1.9], ['Stormcarved Coast', 14, 1.4],
  ['Tablet of Discovery', 13, 4], ['Quantum Riddler', 13, 3.8], ['Blazemire Verge', 13, 2.1], ['The Wondrous Wasp', 13, 1.8], ['Momo, Friendly Flier', 12, 4],
  ['Sage of the Skies', 12, 4], ['Starfield Shepherd', 12, 4], ['Jeskai Revelation', 12, 3.9], ['Salt Vampire', 12, 3.1], ['Nurturing Pixie', 12, 1.7],
  ['Thor, God of Thunder', 12, 1.5], ['Wan Shi Tong, Librarian', 12, 1.2], ['Cori Mountain Monastery', 12, 1], ['The Sackville-Bagginses', 11, 4], ['Springleaf Drum', 11, 3.8],
  ['Sundown Pass', 11, 2.6], ['Petrified Hamlet', 11, 2.1], ['Undercity Sewers', 11, 2], ['Day of Black Sun', 11, 1.8], ['Sphinx of False Conclusions', 11, 1.5],
  ['Pyrrhic Strike', 11, 1.5], ['Thornspire Verge', 11, 1.5], ['Abandoned Air Temple', 11, 1.5], ['Mistrise Village', 11, 1], ['Biotech Specialist', 10, 4],
  ['Greedy Freebooter', 10, 4], ['Superior Spider-Man', 10, 4], ['Obsessive Pursuit', 10, 4], ['Lively Dirge', 10, 4], ['Sleight of Hand', 10, 4],
  ['Blooming Marsh', 10, 4], ['Inevitable Defeat', 10, 3.9], ['Opt', 10, 3.9], ['Steamcore Scholar', 10, 3.8], ['Daydream', 10, 3.8],
  ['Deceit', 10, 3.7], ['Umbral Collar Zealot', 10, 3.2], ['Seasoned Cryomancer', 10, 3.1], ['Doorkeeper Thrull', 10, 3], ['Godless Shrine', 10, 2.6],
  ['Ba Sing Se', 10, 2.6], ['Shattered Sanctum', 10, 2], ['Together as One', 10, 1.9], ['Spider-Sense', 10, 1.7], ['The Ooze', 10, 1.5],
];
const MODERN = [
  ['Consign to Memory', 46, 3.4], ['Arid Mesa', 39, 2.9], ['Mystical Dispute', 39, 2.5], ['Flooded Strand', 36, 3.3], ['Thoughtseize', 33, 3.8],
  ['Marsh Flats', 32, 3.3], ['Wrath of the Skies', 32, 2.4], ['Polluted Delta', 31, 2.8], ['Lightning Bolt', 29, 3.2], ['Bloodstained Mire', 29, 3.2],
  ['Fatal Push', 27, 3.2], ['Obsidian Charmaw', 26, 2.5], ['Prismatic Ending', 26, 2.4], ["Mishra's Bauble", 25, 4], ['Scalding Tarn', 25, 2.3],
  ['Steam Vents', 25, 1.7], ['High Noon', 24, 2.4], ['Sacred Foundry', 24, 2.3], ['Blood Moon', 23, 1.8], ['Meltdown', 22, 1.7],
  ['Thundering Falls', 22, 1], ['Force of Negation', 21, 2.8], ['Teferi, Time Raveler', 21, 2.6], ['Watery Grave', 21, 1.8], ['Sink into Stupor', 21, 1.6],
  ['Solitude', 20, 4], ["Tormod's Crypt", 20, 2.3], ['Elegant Parlor', 20, 1.6], ['Preordain', 19, 2.6], ['Vexing Bauble', 19, 1.4],
  ['Undercity Sewers', 19, 1.3], ['Otawara, Soaring City', 19, 1], ['Quantum Riddler', 18, 3.7], ['Wear // Tear', 18, 1.8], ['Hallowed Fountain', 18, 1.6],
  ['Meticulous Archive', 18, 1.4], ["Urza's Saga", 17, 3.8], ['Damping Sphere', 17, 1.9], ['Spell Snare', 17, 1.9], ['Rest in Peace', 17, 1.9],
  ['Ragavan, Nimble Pilferer', 16, 3.9], ['Galvanic Discharge', 16, 3.8], ['Wooded Foothills', 16, 2.6], ['Misty Rainforest', 16, 2.5], ['Arena of Glory', 16, 2.4],
  ['Guide of Souls', 15, 4], ['Ocelot Pride', 15, 4], ['Ajani, Nacatl Pariah', 15, 4], ['Goblin Bombardment', 15, 3.3], ["Orim's Chant", 15, 2.8],
  ['Engineered Explosives', 15, 2.5], ['Blood Crypt', 15, 2.1], ['Boseiju, Who Endures', 15, 2], ['Raucous Theater', 15, 1.2], ['Psychic Frog', 14, 4],
  ['Voice of Victory', 14, 3.8], ['Sanctifier en-Vec', 14, 2.2], ['Nihil Spellbomb', 14, 1.7], ['Surgical Extraction', 14, 1.3], ['Godless Shrine', 14, 1.3],
  ['Celestial Purge', 14, 1.2], ["Grafdigger's Cage", 14, 1.1], ['Seasoned Pyromancer', 13, 3.3], ['Unholy Heat', 13, 2.8], ['Fiery Islet', 13, 2.4],
  ['Endurance', 12, 2.3], ['Dismember', 12, 2.1], ['Inquisition of Kozilek', 12, 1.6], ['Thraben Charm', 12, 1.5], ['Dalkovan Encampment', 12, 1],
  ['Street Wraith', 11, 3.9], ['Captain James T. Kirk', 11, 2.9], ['Ephemerate', 11, 2.8], ['Trinisphere', 11, 2], ['Force of Vigor', 11, 2],
  ['Pithing Needle', 11, 1.4], ['Nethergoyf', 10, 4], ['Subtlety', 10, 3.3], ['Orcish Bowmasters', 10, 2.6], ['Verdant Catacombs', 10, 2.1],
  ['Stomping Ground', 10, 1.5], ['Breeding Pool', 10, 1.2], ["Detective's Phoenix", 9, 4], ['Mox Opal', 9, 3.8], ['Metallic Rebuke', 9, 3.1],
  ['Emperor of Bones', 9, 2.8], ['Harbinger of the Seas', 9, 2.4], ['Windswept Heath', 9, 2.4], ['Erode', 9, 2.3], ['Clarion Conqueror', 9, 1.9],
  ['Disruptor Flute', 9, 1.8], ['Spell Pierce', 9, 1.7], ['Shadowspear', 9, 1], ['Shadowy Backstreet', 9, 1], ['Moonshadow', 8, 4],
  ["Kozilek's Command", 8, 4], ['Cori-Steel Cutter', 8, 4], ['Dark Matter Manipulator', 8, 3.9], ['Fear of Missing Out', 8, 3.9], ['Emry, Lurker of the Loch', 8, 3],
];
// Both lists together, each card once (a card on both lists is proven once and counts for both).
const ALL = [...new Set([...STANDARD, ...MODERN].map(c => c[0]))];
module.exports = { SOURCE: 'MTGGoldfish Format Staples, read 2026-12-17', STANDARD, MODERN, ALL };
