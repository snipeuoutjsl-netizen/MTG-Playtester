// ---- v0.99.155 Wonders of the Open World (the owner, 16 December 2026: "places to fish. Things to collect ... Secret characters. Mounts to
// travel on ... more items. Try and keep things parallel to the mtg universe").
// - Fishing spots: z on a land's map, water where fish are rising. Walk into it to fish (the town's pier game, src/93-town.js townFish, with the
//   land's own fish too). The catch goes in the same basket, for the Trader in town; bait is shared with the town.
// - Planar Curios: 24 things to collect. 15 lie hidden in far corners (a glint on the ground: walk over it), 3 are fished up, 6 are gifts of
//   the secret characters. The expedition master at Sea Gate (role 'curio') pays for every 6. In the save: curios (ids), cpaid (milestones paid).
// - Secret characters: people of Magic's planes who appear only sometimes (by day, at night, once a legend is beaten, with three emblems).
//   Each gives a curio and coins once; the last, the Wanderer, gives a pegasus. They stand on the map (solid while there). In the save: secrets.
// - Mounts: a Benalish warhorse (the stables in Benalia), a springjack (Kinsbaile) and the pegasus. Riding walks faster and meets fewer wild
//   creatures (the pegasus flies over the grass: none). Not in buildings or dungeons. In the save: mounts (owned), riding (the one you are on).
// - Items: Lotus Petals (+1 mana for a turn, in a fight), a Lantern (you see further at night), bait at every shop and market stall.
// ---- fishing
const OW_FISH_NEW = [
  { id: 'mossgar', name: 'Mossback Gar', r: 'uncommon', v: 18, col: '#5a7a3a', w: 0, land: 'G' }, { id: 'sturgeon', name: 'Elderscale Sturgeon', r: 'rare', v: 45, col: '#8a7a5a', w: 0, land: 'G' },
  { id: 'lamprey', name: 'Bog Lamprey', r: 'uncommon', v: 18, col: '#6a5a7a', w: 0, land: 'B' }, { id: 'graveeel', name: 'Grave Eel', r: 'rare', v: 45, col: '#4a5a4a', w: 0, land: 'B' },
  { id: 'silverfin', name: 'Merfolk Silverfin', r: 'uncommon', v: 18, col: '#b8d8f0', w: 0, land: 'U' }, { id: 'krakenfry', name: 'Kraken Fry', r: 'rare', v: 50, col: '#8a5a9a', w: 0, land: 'U' },
  { id: 'char', name: 'Frostfin Char', r: 'uncommon', v: 18, col: '#d8f0ff', w: 0, land: 'F' }, { id: 'rimecod', name: 'Rimewind Cod', r: 'rare', v: 45, col: '#8ab8d8', w: 0, land: 'F' },
  { id: 'rustfin', name: 'Rustfin', r: 'uncommon', v: 18, col: '#b8643a', w: 0, land: 'A' }, { id: 'oilgar', name: 'Glistening Oil-gar', r: 'rare', v: 50, col: '#3a3a48', w: 0, land: 'A' },
  { id: 'goldcarp', name: 'Benalish Golden Carp', r: 'uncommon', v: 20, col: '#ffc840', w: 0, land: 'J' }, { id: 'serrakoi', name: 'Serra Koi', r: 'rare', v: 50, col: '#fff4e8', w: 0, land: 'J' },
  { id: 'minnow', name: 'Wanderwine Minnow', r: 'uncommon', v: 16, col: '#8ad0c8', w: 0, land: 'O' }, { id: 'moonfish', name: 'Glen Elendra Moonfish', r: 'rare', v: 50, col: '#c8a8ff', w: 0, land: 'O' },
  { id: 'lanternfish', name: 'Halimar Lanternfish', r: 'uncommon', v: 20, col: '#3a8a9a', w: 0, land: 'Q' }, { id: 'swordfish', name: 'Tazeem Swordfish', r: 'rare', v: 55, col: '#5a7ab0', w: 0, land: 'Q' },
  { id: 'luxaperch', name: 'Luxa Perch', r: 'uncommon', v: 18, col: '#d8b060', w: 0, land: 'K' }, { id: 'lapis', name: 'Lapis Sunfish', r: 'rare', v: 50, col: '#3a6ab0', w: 0, land: 'K' },
];
TOWN_FISH.push(...OW_FISH_NEW);   // the Trader buys them; w 0: never caught at Alexandria's pier
const OW_FISH_SPOT = { X: 'The Crossroads lake: the same fish as the pier in town.', G: 'A deep pool under the trees.', B: 'Black water. Something down there is hungry.', U: 'Clear water between the isles.',
  F: 'A hole in the ice, kept open by someone.', A: 'An oily river under the iron bridge.', J: 'The garden pond of Benalia, full of golden carp.', O: 'The river by Kinsbaile, quick and cold.',
  Q: 'The harbour at Sea Gate, where the fishing boats come in.', K: 'The Luxa, the river that feeds Naktamun.' };
function owRollFish(id) {
  const st = owState(), cu = OW_CURIOS.find(c => c.fish === id && !st.curios.includes(c.id));
  if (cu && Math.random() < 0.07) return { id: 'curio', curio: cu.id, name: cu.name, r: 'treasure', v: 0, col: '#ffd447' };
  const pool = TOWN_FISH.filter(f => f.w).map(f => [f, f.w]).concat(OW_FISH_NEW.filter(f => f.land === id).map(f => [f, f.r === 'rare' ? 7 : 16]));
  let r = Math.random() * pool.reduce((a, p) => a + p[1], 0); for (const [f, w] of pool) { r -= w; if (r <= 0) return f; } return pool[0][0];
}
function owFishSpot(x, y) {
  const id = wwRegionAt(x, y).id, reg = wwLand(id), own = OW_FISH_NEW.filter(f => f.land === id);
  townFish({ dialog: () => wildsDialog(`Fishing in ${owLow(reg.name)}`, [`${OW_FISH_SPOT[id] || 'Fish are rising here.'}${own.length ? ` Only here: ${own.map(f => f.name).join(' and ')}.` : ''} Hook the bite, then reel in the green.`], [], null, false),
    roll: () => owRollFish(id), say: owSay, where: `fished up in ${reg.name}`, calm: 'Fish are rising. Cast when you are ready.',
    noBait: 'Out of bait: every shop and market stall in the Open World sells it, and so does the Card Shop in town (Supplies).',
    land: (F, setIdle) => { if (F.fish.id !== 'curio') return false; owFoundCurio(F.fish.curio, true); setIdle(`You fished up a curio: ${F.fish.name}! It is in your curio case (Items).`); return true; } });
}
// ---- Planar Curios (at: on its land's map; fish: fished up there; from: a secret character's gift). shape and col: how it is drawn
const OW_CURIOS = [
  { id: 'compass', name: 'A wayfarer’s compass', land: 'X', at: [2, 17], shape: 'disc', col: '#c8963a', text: 'Its needle points at whichever land you have not walked in yet.' },
  { id: 'seed', name: 'A seed of Yavimaya', land: 'G', at: [2, 9], shape: 'leaf', col: '#5aa04a', text: 'It is warm, and now and then it moves. The forest it came from thinks.' },
  { id: 'scale', name: 'A Shivan dragon scale', land: 'R', at: [2, 2], shape: 'shard', col: '#d84a2a', text: 'Too hot to hold for long. Somewhere, a dragon is missing it.' },
  { id: 'feather', name: 'An angel’s feather', land: 'W', at: [1, 14], shape: 'leaf', col: '#f4f0e8', text: 'White as snow, and as long as your arm. It never gets dirty.' },
  { id: 'phylactery', name: 'A cracked phylactery', land: 'B', at: [25, 17], shape: 'gem', col: '#7a4a8a', text: 'Empty, luckily. Whoever kept their soul in it is gone for good.' },
  { id: 'lens', name: 'A Tolarian lens', land: 'U', at: [1, 18], shape: 'disc', col: '#8fd0ff', text: 'Look through it and the world moves a little slower.' },
  { id: 'rune', name: 'A rune-carved ice stone', land: 'F', at: [6, 2], shape: 'shard', col: '#bfe8ff', text: 'The rune means “hold”. It has not melted in a hundred years.' },
  { id: 'powerstone', name: 'A Thran power stone', land: 'A', at: [2, 2], shape: 'gem', col: '#ff9a3a', text: 'It hums. The Thran made these to power machines older than Benalia.' },
  { id: 'husk', name: 'An Eldrazi spawn’s husk', land: 'Z', at: [3, 6], shape: 'shell', col: '#a89aa8', text: 'Light as paper, and shaped wrong in a way that is hard to describe.' },
  { id: 'medal', name: 'A Benalish hero’s medal', land: 'J', at: [1, 3], shape: 'disc', col: '#ffd447', text: 'For courage, it says, and a name too worn to read.' },
  { id: 'charm', name: 'A thoughtweft charm', land: 'O', at: [4, 1], shape: 'disc', col: '#e8c060', text: 'Kithkin braid these from wheat. Holding it, you feel less alone.' },
  { id: 'chart', name: 'A Zendikari explorer’s map', land: 'Q', at: [3, 1], shape: 'scroll', col: '#e8d8a8', text: 'Every line on it has been rubbed out and drawn again. The land keeps moving.' },
  { id: 'hedron', name: 'A glowing hedron shard', land: 'P', at: [28, 17], shape: 'shard', col: '#c8b890', text: 'It floats a finger’s width above your palm.' },
  { id: 'moonsilver', name: 'A moonsilver key', land: 'M', at: [28, 18], shape: 'key', col: '#d8e0f0', text: 'Blessed silver. Ghouls will not come near it.' },
  { id: 'cartouche', name: 'A cartouche of Ambition', land: 'K', at: [28, 10], shape: 'scroll', col: '#3a6ab0', text: 'Initiates of Naktamun earn these in the trials. This one was dropped in a hurry.' },
  { id: 'conch', name: 'A merfolk’s conch', land: 'U', fish: 'U', shape: 'shell', col: '#f4b8a8', text: 'Hold it to your ear and you hear the merfolk singing.' },
  { id: 'bottle', name: 'A message in a bottle', land: 'Q', fish: 'Q', shape: 'scroll', col: '#7ad0a0', text: '“To whoever finds this: the hedrons are moving again. Tell Sea Gate.”' },
  { id: 'comb', name: 'A merrow’s pearl comb', land: 'O', fish: 'O', shape: 'key', col: '#f0f0ff', text: 'Merrow lose these in the rivers of Lorwyn, and blame the kithkin.' },
  { id: 'crest', name: 'The Capashen crest', land: 'J', from: 'danitha', shape: 'disc', col: '#e8e8f0', text: 'A gift from Danitha Capashen, for a fair fight.' },
  { id: 'leafsigil', name: 'Nissa’s leaf-sigil', land: 'P', from: 'nissa', shape: 'leaf', col: '#8ad04a', text: 'Nissa Revane grew it for you. It is still growing.' },
  { id: 'signet', name: 'Sorin’s signet ring', land: 'M', from: 'sorin', shape: 'disc', col: '#a82a3a', text: 'The crest of the Markovs. Sorin seemed glad to be rid of it.' },
  { id: 'gear', name: 'A silver golem’s gear', land: 'A', from: 'karn', shape: 'disc', col: '#c8ccd8', text: 'Karn made it himself, while you watched, from nothing at all.' },
  { id: 'hourglass', name: 'Teferi’s hourglass', land: 'Q', from: 'teferi', shape: 'gem', col: '#8fd0ff', text: 'The sand runs up. Teferi said not to worry about it.' },
  { id: 'ember', name: 'An ember of Ashling’s', land: 'O', from: 'ashling', shape: 'gem', col: '#ff8a3a', text: 'It burns without heat, and it has not gone out yet.' },
];
const OW_CURIO_PAY = [[6, { coins: 100 }], [12, { petal: 3, elixir: 2 }], [18, { coins: 400 }], [24, { coins: 1000 }]];
const owCurio = id => OW_CURIOS.find(c => c.id === id);
let owCurioMap = null;   // the hidden ones, by world place
function owCurioAt(st, x, y) {
  if (!owCurioMap) { owCurioMap = new Map(); for (const c of OW_CURIOS) if (c.at) { const reg = wwLand(c.land); if (reg) owCurioMap.set((reg.cell[0] * WW_RW + c.at[0]) + ',' + (reg.cell[1] * WW_RH + c.at[1]), c); } }
  const c = owCurioMap.get(x + ',' + y); return c && !st.curios.includes(c.id) ? c : null;
}
function owFoundCurio(id, quiet) {
  const st = owState(), c = owCurio(id); if (!c || st.curios.includes(id)) return; st.curios.push(id); owSave(st); owHud();
  const n = st.curios.length, next = OW_CURIO_PAY.find(([k]) => k > n && !st.cpaid.includes(k));
  if (quiet) { owSay(`${c.name}! Curios: ${n} of ${OW_CURIOS.length}.`); return; }
  wildsDialog('A curio!', [c.name + '.', c.text, `Curios found: ${n} of ${OW_CURIOS.length}.${next ? ` The expedition master at Sea Gate pays for every ${OW_CURIO_PAY[0][0]}.` : ''}`], [{ text: 'Keep it', primary: true }], h('div', { class: 'ow-curio-one' }, owCurioArt(c, 6)), true);
}
// a curio drawn small: a disc, a gem, a leaf, a shard, a scroll, a shell or a key, in its colour
const OW_CURIO_ART = {
  disc: ['..aaaa..', '.abbbba.', 'abaccaba', 'abcaacba', 'abcaacba', 'abaccaba', '.abbbba.', '..aaaa..'],
  gem: ['...bb...', '..bbaa..', '.bbaaac.', 'bbaaaacc', '.aaaacc.', '..aacc..', '...cc...', '........'],
  leaf: ['......bb', '....bbab', '...baaac', '..baaac.', '.baaac..', '.aaac...', 'c.cc....', '........'],
  shard: ['...b....', '..bba...', '..baa...', '.bbaac..', '.baaac..', 'bbaaacc.', '.aaacc..', '..cc....'],
  scroll: ['cbbbbbbc', 'caaaaaac', '.acacca.', '.aaaaaa.', '.accaca.', '.aaaaaa.', 'cbbbbbbc', '........'],
  shell: ['...bb...', '..baab..', '.baacab.', 'baacaaab', 'baaccaab', '.baaaab.', '..cccc..', '........'],
  key: ['.bbb....', 'b...b...', 'b...b...', '.bbbaaaa', '.....a.a', '.....a.a', '........', '........'],
};
function owCurioArt(c, s, dark) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 8 * s; cv.className = 'ow-curio-art'; const ctx = cv.getContext('2d');
  const pal = dark ? { a: '#2a2834', b: '#3a3846', c: '#22202a' } : { a: c.col, b: townShade(c.col, 0.4), c: townShade(c.col, -0.35) };
  townSprite(ctx, OW_CURIO_ART[c.shape] || OW_CURIO_ART.gem, pal, 0, 0, s); return cv;
}
// the curio case: what you found, and a hint for the rest
function owCurios() {
  const st = owState(), n = st.curios.length, info = h('p', { class: 'ow-curio-info', text: 'Choose one to look at it.' });
  const hint = c => c.at ? `Hidden somewhere in ${owLow(wwLand(c.land).name)}, far from the roads.` : c.fish ? `Fished up in ${owLow(wwLand(c.land).name)}, now and then.` : `A gift from someone who is not always there, in ${owLow(wwLand(c.land).name)}.`;
  const grid = h('div', { class: 'ow-curio-grid' }, ...OW_CURIOS.map(c => { const got = st.curios.includes(c.id);
    return h('button', { class: 'ow-curio' + (got ? ' got' : ''), 'aria-label': got ? c.name : 'Not found yet', onclick: () => { info.textContent = got ? `${c.name}. ${c.text}` : `Not found yet. ${hint(c)}`; } }, owCurioArt(c, 3, !got)); }));
  const next = OW_CURIO_PAY.find(([k]) => !st.cpaid.includes(k));
  wildsDialog('Planar Curios', [`Found: ${n} of ${OW_CURIOS.length}.${n >= OW_CURIOS.length ? ' Every one: you are a true curator.' : ''}`, next ? `The expedition master at the Expeditionary House in Sea Gate pays at ${OW_CURIO_PAY.map(p => p[0]).join(', ')} curios (${n >= next[0] ? 'you have a reward waiting' : `next at ${next[0]}`}).` : 'The expedition master has paid you for all of them.'], [], h('div', null, grid, info));
}
// the expedition master at Sea Gate: a reward for every six
function owCurioMaster(p) {
  const st = owState(), n = st.curios.length, due = OW_CURIO_PAY.filter(([k]) => n >= k && !st.cpaid.includes(k));
  const what = r => [r.coins ? `${r.coins} coins` : '', r.petal ? `${r.petal} Lotus Petals` : '', r.elixir ? `${r.elixir} Elixirs` : ''].filter(Boolean).join(' and ');
  if (!due.length) { const next = OW_CURIO_PAY.find(([k]) => !st.cpaid.includes(k)); wildsDialog(p.name, p.lines.concat([next ? `“You have ${n} curio${n === 1 ? '' : 's'}. Bring me ${next[0]} and the House pays ${what(next[1])}.”` : '“You found every curio there is. The House has nothing left to teach you.”']), [{ text: 'Show your curios', fn: owCurios }, { text: 'Thanks', primary: true }], null, true); return; }
  wildsDialog(p.name, [`“${n} curios! The House pays for those.”`, ...due.map(([k, r]) => `For ${k}: ${what(r)}.`)], [{ text: 'Take the reward', primary: true, fn: () => { const s = owState();
    for (const [k, r] of due) { if (s.cpaid.includes(k)) continue; s.cpaid.push(k); if (r.petal) s.bag.petal += r.petal; if (r.elixir) s.bag.elixir += r.elixir; owSave(s); if (r.coins) townEarn(r.coins, `the Expeditionary House paid for ${k} curios`); }
    owHud(); owSay('The expedition master pays you.'); } }], null, true);
}
// ---- secret characters (at: where they stand on their land's map, in a corner where they close no way)
const OW_SECRETS = [
  { id: 'danitha', name: 'Danitha Capashen', land: 'J', at: [21, 19], when: st => st.legends.includes('J'), whenText: 'once Sir Shandlar is beaten', pal: { h: '#c8a060', f: '#e0b088', r: '#e8e8f0', R: '#ffd447', b: '#8a8a9a' },
    lines: ['“So you are the one who beat Sir Shandlar. He will be insufferable about it for a year.”', '“I am Danitha Capashen. I ride out looking for the old stories of Benalia. You are becoming one of them.”'], again: '“Ride well. Benalia is watching.”', curio: 'crest', coins: 100 },
  { id: 'nissa', name: 'Nissa Revane', land: 'P', at: [23, 4], when: st => !owIsNight(st), whenText: 'by day', pal: { h: '#3a7a3a', f: '#e0b088', r: '#3a7a3a', R: '#8ab04a', b: '#4a3018' },
    lines: ['“Shh. Listen. The land is talking. It says you walk lightly.”', '“I am Nissa. Zendikar and I look after each other. Take this: it will remember me for you.”'], again: '“The hedrons are restless today. Be careful.”', curio: 'leafsigil', coins: 100 },
  { id: 'sorin', name: 'Sorin Markov', land: 'M', at: [11, 2], when: st => owIsNight(st), whenText: 'only at night', pal: { h: '#e8e8f0', f: '#e8dcd0', r: '#2a2a34', R: '#8a1a2a', b: '#1a1a20', m: '#8a1a2a' },
    lines: ['“A visitor among the graves, at night. Brave, or foolish. In my experience, the same thing.”', '“I am Sorin Markov. Avacyn was my making, long ago. Here: something of my family’s. I would rather it was far away from them.”'], again: '“Go home before the ghouls wake. Or don’t. I find it interesting either way.”', curio: 'signet', coins: 120 },
  { id: 'karn', name: 'Karn', land: 'A', at: [28, 17], when: () => true, whenText: 'always, if you can find him', pal: { h: '#c8ccd8', f: '#c8ccd8', r: '#a8acb8', R: '#e8ecf4', b: '#8a8e9a', k: '#3a6ab0', m: '#8a8e9a' },
    lines: ['“You found me. Few do. I am Karn, and I have been sitting here a while. A century, perhaps.”', '“The Thran built these barrens. I remember them. Here: I made this for you while we talked.”'], again: '“Time is long. Use it well.”', curio: 'gear', coins: 150 },
  { id: 'teferi', name: 'Teferi', land: 'Q', at: [28, 10], when: st => owEmblems(st) >= 3, whenText: 'once you hold three emblems', pal: { h: '#1a1424', f: '#6a4028', r: '#e8e0d0', R: '#3a6ab0', b: '#5a3a24' },
    lines: ['“Three emblems! You are early. Or I am late. With me it is hard to tell.”', '“I am Teferi. I keep an eye on time, and time keeps an eye on me. This hourglass is for you. It runs the wrong way; that is normal.”'], again: '“See you yesterday.”', curio: 'hourglass', coins: 150 },
  { id: 'ashling', name: 'Ashling the Pilgrim', land: 'O', at: [18, 17], when: st => owIsNight(st), whenText: 'at night, in the flowers', pal: { h: '#ff6a2a', f: '#f1c9a0', r: '#8a2a1a', R: '#ffb347', b: '#3a1a10' },
    lines: ['“Don’t worry, the flowers don’t burn unless I want them to.”', '“I am Ashling. I walk Lorwyn looking for answers about this fire inside me. Take an ember: it keeps the dark away.”'], again: '“The night is warmer with company.”', curio: 'ember', coins: 100 },
  { id: 'wanderer', name: 'The Wanderer', land: 'X', at: [3, 14], when: st => owIsNight(st) && OW_SECRETS.filter(s => s.id !== 'wanderer').every(s => st.secrets.includes(s.id)), whenText: 'at night, once you have met every other secret traveller',
    pal: { h: '#1a1424', f: '#f1c9a0', r: '#e8e0d0', R: '#c83a3a', b: '#3a2a24' },
    lines: ['“You met all of them. Danitha, Nissa, Sorin, Karn, Teferi, Ashling. I have been following you, a little.”', '“I am the Wanderer. I go from world to world, never by choice. You have walked every road I have. She is yours now: she knows the way between the clouds.”'], again: '“Fly well.”', mount: 'pegasus', coins: 300 },
];
let owSecretMap = null;   // by world place
function owSecretPlaces() {
  if (owSecretMap) return owSecretMap; owSecretMap = new Map();
  for (const s of OW_SECRETS) { const reg = wwLand(s.land); if (reg) owSecretMap.set((reg.cell[0] * WW_RW + s.at[0]) + ',' + (reg.cell[1] * WW_RH + s.at[1]), s); }
  return owSecretMap;
}
function owSecretAt(st, x, y) { const s = owSecretPlaces().get(x + ',' + y); return s && s.when(st) ? s : null; }
function owSecretDlg(s) {
  const st = owState(), met = st.secrets.includes(s.id);
  if (met) { wildsDialog(s.name, [s.again], [{ text: 'Goodbye', primary: true }], h('div', { class: 'wm-foes' }, owSecretCv(s, 4)), true); return; }
  const gift = [s.curio ? owCurio(s.curio).name.replace(/^(An?|The) /, w => w.toLowerCase()) : '', s.mount ? OW_MOUNTS[s.mount].name : '', s.coins ? `${s.coins} coins` : ''].filter(Boolean);
  wildsDialog(s.name, s.lines.concat([`You receive ${gift.join(' and ')}.`]), [{ text: 'Thank them', primary: true, fn: () => { const u = owState(); if (u.secrets.includes(s.id)) return; u.secrets.push(s.id);
    if (s.mount && !u.mounts.includes(s.mount)) { u.mounts.push(s.mount); u.riding = s.mount; } owSave(u); if (s.coins) townEarn(s.coins, `a gift from ${s.name}`); if (s.curio) owFoundCurio(s.curio, true); owHud(); if (owRun) owRun.ms = owStepMs(owState(), owRun.G);
    owSay(s.mount ? `${OW_MOUNTS[s.mount].Name} is yours: you are riding. R (or R1) gets down and up again.` : `${s.name} smiles, and turns away.`); } }], h('div', { class: 'wm-foes' }, owSecretCv(s, 4)), true);
}
const OW_SECRET_CV = new Map();
function owSecretCv(s, k) {
  const key = s.id + k; if (OW_SECRET_CV.has(key)) return OW_SECRET_CV.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = 16 * (k || 1); const ctx = cv.getContext('2d'), pal = Object.assign({ k: '#1a1424', m: '#b5615a' }, s.pal);
  if (k > 1) { const p = hero2Portrait(pal, k); p.className = 'ow-secret-art'; OW_SECRET_CV.set(key, p); return p; }   // v0.99.166 the new figure (on the map it stays the size of a tile)
  townSprite(ctx, TOWN_HERO.down[0], pal, 2, 3, 1, false); OW_SECRET_CV.set(key, cv); return cv;
}
// ---- mounts
const OW_MOUNTS = {
  horse: { name: 'a Benalish warhorse', Name: 'The warhorse', short: 'warhorse', price: 250, ms: 85, odds: 0.5, need: 1, pal: { b: '#7a4a2a', h: '#7a4a2a', m: '#2a1a10', t: '#2a1a10', l: '#5a341c', f: '#1a1010', k: '#101018', n: '#3a2418', a: '#3a5a9a' } },
  springjack: { name: 'a springjack', Name: 'The springjack', short: 'springjack', price: 120, ms: 100, odds: 0.5, need: 0, horns: true, pal: { b: '#d8c8a0', h: '#e8dcc0', m: '#8a6a3a', t: '#e8dcc0', l: '#a89870', f: '#3a2a1a', k: '#101018', n: '#8a6a5a', a: '#6a8a3a' } },
  pegasus: { name: 'a pegasus', Name: 'The pegasus', short: 'pegasus', price: 0, ms: 75, odds: 0, need: 0, wings: true, pal: { b: '#f4f4ff', h: '#f4f4ff', m: '#c8d8ff', t: '#c8d8ff', l: '#d8d8e8', f: '#8a8aa0', k: '#3a3a6a', n: '#c8b8c8', a: '#ffd447' } },
};
const owRiding = (st, G) => st.riding && OW_MOUNTS[st.riding] && st.mounts.includes(st.riding) && !(G && (G.dg || G.inside)) && !st.dg && !st.room ? st.riding : '';
const owStepMs = (st, G) => { const m = owRiding(st, G); return m ? OW_MOUNTS[m].ms : 150; };
const owRideOdds = st => { const m = owRiding(st); return m ? OW_MOUNTS[m].odds : 1; };
// get on or off (R, or R1 on a pad): the last one you rode, else the fastest you have
function owRide(which) {
  const st = owState(); if (!st.mounts.length) { owSay('You have no mount. The stables in Benalia sell warhorses, and Kinsbaile’s farmer sells springjacks.'); return; }
  if (st.dg || st.room) { owSay('You can only ride outdoors.'); return; }
  if (st.riding && !which) { st.last = st.riding; st.riding = ''; owSave(st); owSay('You get down and walk.'); }
  else { const m = which || (st.mounts.includes(st.last) ? st.last : ['pegasus', 'horse', 'springjack'].find(k => st.mounts.includes(k))); if (!st.mounts.includes(m)) return; st.riding = m; owSave(st); owSay(`You ride ${OW_MOUNTS[m].name.replace(/^an? /, 'the ')}.${m === 'pegasus' ? ' She flies low over the grass: no wild creature can reach you.' : ' Faster, and wild creatures find you half as often.'}`); }
  if (owRun) owRun.ms = owStepMs(owState(), owRun.G); owHud();
}
// the stables (role 'stable', p.mount: what they sell)
function owMountDlg(p) {
  const st = owState(), M = OW_MOUNTS[p.mount], coins = townState().coins, own = st.mounts.includes(p.mount), short = owEmblems(st) < M.need;
  const lines = p.lines.concat([own ? `You own ${M.name.replace(/^an? /, 'a ')}: ride it with R (or R1), or from Items.` : short ? `“Bring me ${M.need === 1 ? 'an emblem' : `${M.need} emblems`} first. Our horses carry heroes.”` : `${M.Name}: ${M.price} coins (you have ${coins}). Riding is faster, and wild creatures find you half as often. Not in buildings or dungeons.`]);
  wildsDialog(p.name, lines, own || short ? [{ text: 'Thanks', primary: true }] : [{ text: `Buy ${M.name} (${M.price})`, primary: true, disabled: coins < M.price, title: coins < M.price ? `You need ${M.price - coins} more coins` : '', fn: () => {
    const t = townState(); if (t.coins < M.price) return; t.coins -= M.price; t.log.unshift({ at: Date.now(), text: `Bought ${M.name} (-${M.price} coins)` }); townSave(t);
    const s = owState(); if (!s.mounts.includes(p.mount)) s.mounts.push(p.mount); s.riding = ''; s.last = p.mount; owSave(s); owHud(); owSay(`${M.Name} waits outside. Press R (or R1) to ride, outdoors.`); } }], null, true);
}
// ---- new items: Lotus Petals and the Lantern, at the shops (and bait everywhere)
const OW_PETAL_PRICE = 40, OW_LANTERN_PRICE = 120;
function owShopMore(land) {
  const st = owState(), coins = townState().coins, out = [{ text: `${TOWN_BAIT_PACK} bait (${TOWN_BAIT_PRICE})`, disabled: coins < TOWN_BAIT_PRICE, title: `For the fishing spots (you have ${townState().bait})`, fn: () => { const t = townState(); if (t.coins < TOWN_BAIT_PRICE) return; t.coins -= TOWN_BAIT_PRICE; t.bait += TOWN_BAIT_PACK; t.log.unshift({ at: Date.now(), text: `Bought ${TOWN_BAIT_PACK} bait (-${TOWN_BAIT_PRICE} coins)` }); townSave(t); owHud(); owSay(`${TOWN_BAIT_PACK} bait: ${t.bait} now.`); } }];
  if ('KQ'.includes(land)) out.push({ text: `A Lotus Petal (${OW_PETAL_PRICE})`, disabled: coins < OW_PETAL_PRICE, title: '+1 mana for one turn, in a fight', fn: () => { if (owBuyItem('petal', OW_PETAL_PRICE)) { owHud(); owSay('A Lotus Petal, in your bag. Use it in a fight (Bag).'); } } });
  for (const [id, G] of Object.entries(OW_GEAR)) if (G.shop === land && !st.gear.includes(id)) out.push({ text: `${G.name} (${G.price})`, disabled: coins < G.price, title: G.text,   // v0.99.156 gear (src/95-open-world-quests.js)
    fn: () => { const t = townState(); if (t.coins < G.price || owState().gear.includes(id)) return; t.coins -= G.price; t.log.unshift({ at: Date.now(), text: `-${G.price} coins: ${G.name}` }); townSave(t); owGetGear(id); } });
  if (land === 'M' && !st.lantern) out.push({ text: `A Lantern (${OW_LANTERN_PRICE})`, disabled: coins < OW_LANTERN_PRICE, title: 'You see much further at night', fn: () => { const t = townState(); if (t.coins < OW_LANTERN_PRICE) return; t.coins -= OW_LANTERN_PRICE; t.log.unshift({ at: Date.now(), text: `Bought a Lantern (-${OW_LANTERN_PRICE} coins)` }); townSave(t); const s = owState(); s.lantern = true; owSave(s); owHud(); owSay('A Lantern: the nights are less dark now.'); } });
  return out;
}
// a Lotus Petal in a fight: +1 mana this turn
function owBattlePetal() {
  const D = wildsDuel, st = owState(); if (!D || !D.stop || !D.stop.world || !st.bag.petal || D.phase === 'won' || D.phase === 'lost') return;
  st.bag.petal--; owSave(st); D.mana += 1; D.hits.push({ id: 'you', t: '+1 mana', heal: true }); wildsLog(D, `You crush a Lotus Petal: +1 mana this turn (${D.mana}).`); wildsRender();
}
// ---- drawing: curios glint on the ground, the secret characters stand there, and you ride
function owDrawWonders(ctx, r, st, ox, oy, ts) {
  if (r.G.dg || r.G.inside) return; const still = owStill(), x0 = Math.floor(ox / TS) - 1, y0 = Math.floor(oy / TS) - 1;
  for (let y = y0; y <= y0 + r.vh + 2; y++) for (let x = x0; x <= x0 + r.vw + 2; x++) {
    const c = owCurioAt(st, x, y);
    if (c) { const px = x * TS - ox, py = y * TS - oy, ph = (ts / 2600 + wwHash(x, y, 71)) % 1, on = still ? 0.5 : ph < 0.18 ? ph / 0.18 : 0;
      ctx.fillStyle = '#ffffff'; ctx.fillRect(px + 8, py + 9, 1, 1); if (on > 0) { const n = Math.round(1 + 3 * Math.sin(on * Math.PI)); ctx.fillStyle = 'rgba(255,248,200,0.95)'; ctx.fillRect(px + 8 - n, py + 9, n * 2 + 1, 1); ctx.fillRect(px + 8, py + 9 - n, 1, n * 2 + 1); } }
    const s = owSecretAt(st, x, y);
    if (s) { const px = x * TS - ox, py = y * TS - oy, bob = still ? 0 : Math.floor(Math.abs(Math.sin(ts / 500 + x)) * 1.5);
      ctx.fillStyle = '#00000040'; ctx.fillRect(px + 3, py + 13, 10, 3); if (s.id === 'karn') { ctx.drawImage(owSecretCv(s, 1), px - 2, py - 6 - bob, 20, 20); } else ctx.drawImage(owSecretCv(s, 1), px, py - 1 - bob, 16, 16);
      if (s.id === 'ashling' && !still) for (let k = 0; k < 3; k++) { const f = (ts / 700 + k / 3) % 1; ctx.fillStyle = `rgba(255,${150 + k * 30},60,${(0.9 * (1 - f)).toFixed(2)})`; ctx.fillRect(px + 4 + k * 4, py + 2 - Math.round(f * 8), 1, 2); }
      if (!st.secrets.includes(s.id)) { const tw = still ? 1 : Math.floor(ts / 400) % 2; ctx.fillStyle = '#ffd447'; ctx.fillRect(px + 7, py - 6 - tw, 2, 3); ctx.fillRect(px + 7, py - 2 - tw, 2, 1); } } }   // a ! over someone new
}
// you on a mount: the mount (bigger than a tile), you sitting on it (your top half, a leg down its side), and seen from the front its head in front of you
const OW_MOUNT_SIDE = ['...............mm...', '..............mhhh..', '.............mhhhkh.', '.............hhhhhhn', '.............hhh....', '............hhh.....', '...aaaaaaa.hhh......', '.tbbaaaaaabbbb......', 'ttbbbbbbbbbbbb......', 'tt.bbbbbbbbbbb......', 't..bbbbbbbbbbb......'];
const OW_MOUNT_LEGS = [['...ll.l....l.ll.....', '...l..l....l..l.....', '...f..f....f..f.....'], ['....l..l..l..l......', '...l....ll....l.....', '..f....f..f....f....']];
const OW_MOUNT_HEAD = ['...mm....mm...', '...mhhhhhhm...', '....hkhhkh....', '....hhhhhh....', '.....hnnh.....', '.....hhhh.....'];
const OW_MOUNT_BODY = ['.bbbbaaaabbbb.', 'bbbbbaaaabbbbb', 'bbbbbbbbbbbbbb', 'bbbbbbbbbbbbbb', '.bbbbbbbbbbbb.'];
const OW_MOUNT_BACK = ['...mm....mm...', '...mmmmmmmm...', '....mmmmmm....', '....hhhhhh....', '.....hhhh.....', '.....hhhh.....', '.bbbbaaaabbbb.', 'bbbbbaaaabbbbb', 'bbbbbbbbbbbbbb', 'bbbbbbttbbbbbb', '.bbbbbttbbbbb.'];
const OW_MOUNT_FEET = [['..ll......ll..', '..ll......ll..', '..ff......ff..'], ['..ll......ll..', '...l......l...', '...f......f...']];
const OW_WING = [['w.....', 'ww....', 'www...', '.wwww.', '..wwww'], ['......', '......', 'wwwwww', '.wwww.', '..ww..']];
function owDrawRider(ctx, r, st, hx, hy, fr, pal) {
  const m = owRiding(st, r.G); if (!m) return false;
  const M = OW_MOUNTS[m], P = Object.assign({ w: '#ffffff' }, M.pal), step = r.moving ? r.step : 0, flap = owStill() ? 0 : Math.floor(performance.now() / 180) % 2, left = r.dir === 'left', top = fr.slice(0, 10);
  const leg = (x, y) => { ctx.fillStyle = pal.r || '#3a5a9a'; ctx.fillRect(x, y, 2, 2); ctx.fillStyle = pal.b || '#4a2f1b'; ctx.fillRect(x, y + 2, 2, 1); };
  const horns = (x, y, f) => { if (!M.horns) return; ctx.fillStyle = P.m; ctx.fillRect(x, y, 1, 3); ctx.fillRect(x + (f ? -1 : 1), y - 1, 1, 1); };
  ctx.fillStyle = '#00000040'; ctx.fillRect(hx - 1, hy + 14, 18, 3);
  if (left || r.dir === 'right') {   // from the side: 20 wide, its saddle under you
    const mx = hx - 2, my = hy + 3, c = x => left ? 19 - x : x;
    if (M.wings) townSprite(ctx, OW_WING[flap], P, mx + (left ? 9 : 5), my + 1, 1, left);
    townSprite(ctx, OW_MOUNT_SIDE.concat(OW_MOUNT_LEGS[step]), P, mx, my, 1, left); horns(mx + c(16), my - 1, left);
    townSprite(ctx, top, pal, mx + (left ? 8 : 0), my - 3, 1, left); leg(mx + c(7) - (left ? 1 : 0), my + 7);
    if (M.wings) townSprite(ctx, OW_WING[flap], P, mx + (left ? 8 : 6), my + 2, 1, left);
    return true;
  }
  const mx = hx + 1, my = hy + 3, front = r.dir === 'down';   // from the front or the back: 14 wide
  if (M.wings) { townSprite(ctx, OW_WING[flap], P, mx - 5, my + 4, 1, false); townSprite(ctx, OW_WING[flap], P, mx + 13, my + 4, 1, true); }
  if (front) townSprite(ctx, OW_MOUNT_BODY.concat(OW_MOUNT_FEET[step]), P, mx, my + 6, 1, false); else townSprite(ctx, OW_MOUNT_BACK.concat(OW_MOUNT_FEET[step]), P, mx, my, 1, false);
  townSprite(ctx, top, pal, mx + 1, my - 3, 1, false); leg(mx + 2, my + 6); leg(mx + 10, my + 6);
  if (front) townSprite(ctx, OW_MOUNT_HEAD, P, mx, my + 3, 1, false);
  return true;
}
