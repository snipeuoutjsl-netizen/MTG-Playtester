// ---- v0.99.159 Ideas from the owner's favourite games (the owner: "Ok let's grab some inspiration from my favorite games. Fable, Dragons Dogma,
// Skyrim, Crimson Desert, Pokemon then make it better"), set in the Magic worlds of the Open World. Each borrows how a thing plays, not its look:
//  - Rival duelists: one in each land, standing by a road and looking along it. Walk into their sight and they spot you (a ! and a sting), walk
//    up and challenge you. The first win pays coins and renown; after that they duel again once a day for half the coins.
//  - Your hound: a stray waits by the Crossroads camp. Whistle and it follows at your heels outdoors. Two treasures are buried in each land each
//    day; the hound barks when you come near one, and walking onto it with the hound digs it up.
//  - Great beasts: once you hold an emblem, on most days one great beast roams a land you have walked. A shadow sweeps over you as you come into
//    its land, and the Map says where it is. It has two lives. Beat it for coins, a pack, renown and (if it is one) its card.
//  - Renown: quests, duelists, beasts, bosses and legends make you known. Each rank has a title, shown on your card in the menu; townsfolk greet
//    you by it; a new rank pays coins, and from Hero up the inns let you stay for free.
//  - A companion: hire one at any inn. They start every Open World fight on your side, tell you what they know of the strongest enemy, grow
//    tougher as you win together, and leave if they fall in a fight.
// Places are found from the land maps' characters (owTile only, never owSolid, which asks these places in turn).
const OW_SIGHT = 4;
const OW_OPP = { up: 'down', down: 'up', left: 'right', right: 'left' };
let owWG = null;
const owWorldG = () => owWG || (owWG = (() => { const W = wwWorld(); return { g: W.g, w: WW_W, h: WW_H, dg: null, signs: W.signs, W }; })());
const owLandBox = id => { const reg = wwLand(id); return reg ? [reg.cell[0] * WW_RW, reg.cell[1] * WW_RH] : null; };

// ---- renown
const OW_RANKS = [[0, 'Wanderer'], [30, 'Adventurer'], [90, 'Hero'], [180, 'Champion'], [320, 'Legend']];
const owRank = st => { let k = 0; OW_RANKS.forEach(([n], i) => { if ((st.renown || 0) >= n) k = i; }); return k; };
const owTitle = st => OW_RANKS[owRank(st)][1];
const owInnPrice = () => owRank(owState()) >= 2 ? 0 : OW_INN_PRICE;
// add renown; a new rank pays 50 coins a rank and says so
function owRenownAdd(st, n) {
  if (!(n > 0)) return ''; const k0 = owRank(st); st.renown = (st.renown || 0) + n; const k1 = owRank(st); if (k1 <= k0) return '';
  const coins = 50 * k1; try { townEarn(coins, `renown: you are known as ${OW_RANKS[k1][1]}`); } catch (e) { /* no town */ }
  setTimeout(() => sgJingle('level'), 2600);
  return `Your renown grows: people call you ${OW_RANKS[k1][1]} now! (+${coins} coins${k1 === 2 ? '; the inns let you stay for free' : ''})`;
}
// what a win is worth: the big ones only the first time (a pack is only given then)
function owFameWin(st, S, pack) {
  const n = { wild: 1, hunt: 4, guard: 2, boss: pack ? 25 : 3, legend: pack ? 15 : 3, shrine: pack ? 50 : 5, rival: S.first ? 10 : 2, beast: 20 }[S.world] || 0;
  return owRenownAdd(st, n + (S.foil ? 3 : 0));
}
const OW_GREET = [[], ['An adventurer!', 'Safe roads!'], ['It’s the Hero!', 'Hail, Hero!', 'Our Hero!'], ['The Champion!', 'Champion! Over here!'], ['A living Legend!', 'Is that… really them?']];
const owRenownChat = st => OW_GREET[owRank(st)] || [];

// ---- rival duelists
const OW_RIVALS = [
  { id: 'pip', name: 'Pip the apprentice', land: 'X', foes: ['Grizzly Bears', 'Tundra Wolves'], pal: { h: '#e8a040', f: '#f1c9a0', r: '#4a9a4a', R: '#e8d080', b: '#4a3018' },
    hi: '“Hey! You, with the deck! You looked at me, so now we duel. Those are the rules!”', lose: '“Aw. You’re good. Really good.”', after: '“I’m practising. Next time I win!”' },
  { id: 'elowen', name: 'Ranger Elowen', land: 'G', pal: { h: '#3a2a18', f: '#e0b088', r: '#3a7a3a', R: '#8ab04a', b: '#4a3018' },
    hi: '“The Deepwood tests everyone who walks it. Today, I am the test.”', lose: '“The wood chose well.”', after: '“Mind the spiders off the path.”' },
  { id: 'grukk', name: 'Grukk, goblin champion', land: 'R', pal: { h: '#2a1a10', f: '#7ab04a', r: '#a83a2a', R: '#ffb347', b: '#3a1a10' },
    hi: '“GRUKK SEE YOU! GRUKK DUEL YOU! Then Grukk smash.”', lose: '“Grukk… smashed.”', after: '“Grukk is training. Go away. No, stay. No, go.”' },
  { id: 'maren', name: 'Sister Maren', land: 'W', pal: { h: '#e8d8a0', f: '#f1c9a0', r: '#f4f0e8', R: '#ffd447', b: '#8a8a9a' },
    hi: '“The light asks me to test the travellers on this road. Shall we?”', lose: '“Well fought. The light is with you.”', after: '“Walk in the light, friend.”' },
  { id: 'vess', name: 'Vess of the fen', land: 'B', pal: { h: '#1a1424', f: '#c8c0d0', r: '#3a2a4a', R: '#6a4a8a', b: '#1a1420' },
    hi: '“A visitor in my bog. How delicious. Let us play a little game.”', lose: '“Hm. The fen will remember you.”', after: '“Mind the bog, dear. It bites.”' },
  { id: 'lorin', name: 'Lorin the tide-mage', land: 'U', pal: { h: '#2a3a6a', f: '#f1c9a0', r: '#2a5ab0', R: '#8ff0ff', b: '#2a2a40' },
    hi: '“By my sums I have a ninety per cent chance of beating you. Let us test them.”', lose: '“My sums were… off.”', after: '“Recalculating.”' },
  { id: 'hrolf', name: 'Hrolf of the Heights', land: 'F', pal: { h: '#c86a28', f: '#f1c9a0', r: '#6a7a8a', R: '#e8ecf4', b: '#3a3a40' },
    hi: '“Only the strong cross the Heights. Prove it!”', lose: '“Ha! Strong indeed. Have a drink on me.”', after: '“The cold makes you tough. Or dead.”' },
  { id: 'ozzle', name: 'Tinker Ozzle', land: 'A', pal: { h: '#8a8e9a', f: '#e0b088', r: '#6a5a4a', R: '#c8a060', b: '#3a3028' },
    hi: '“My new constructs need testing. You look like a test!”', lose: '“Back to the workbench…”', after: '“Version two will be better. Version three, certainly.”' },
  { id: 'seer', name: 'The rift-touched seer', land: 'Z', pal: { h: '#e8e8f0', f: '#c8ccd8', r: '#2a1a3a', R: '#a8a0ff', b: '#1a1424' },
    hi: '“I saw you coming. I also saw myself losing, but I don’t believe it.”', lose: '“As foreseen. How annoying.”', after: '“The rift whispers your name now.”' },
  { id: 'tomas', name: 'Squire Tomas', land: 'J', pal: { h: '#c8a060', f: '#f1c9a0', r: '#c8ccd8', R: '#3a6ab0', b: '#5a5a6a' },
    hi: '“Halt! In the name of Benalia, I challenge you to a duel of honour!”', lose: '“I yield! Honourably!”', after: '“One day I shall be a knight. You’ll see.”' },
  { id: 'wren', name: 'Kith-captain Wren', land: 'O', pal: { h: '#e8c870', f: '#f1c9a0', r: '#8a6a2a', R: '#e8d080', b: '#4a3018' },
    hi: '“Kinsbaile’s honour is mine to keep. Care to test it?”', lose: '“The meadow cheers for you today.”', after: '“Come and dance at the fair.”' },
  { id: 'tala', name: 'Expedition scout Tala', land: 'Q', pal: { h: '#3a2a18', f: '#a87048', r: '#c89a5a', R: '#3a8ab0', b: '#4a3018' },
    hi: '“You’ve the look of an explorer. Explorers duel when they meet. It’s tradition.”', lose: '“Good! You’ll survive Zendikar.”', after: '“The sea has moods. So do I.”' },
  { id: 'ilsa', name: 'Hedron-diver Ilsa', land: 'P', pal: { h: '#e8e0d0', f: '#8a8ea0', r: '#5a6a8a', R: '#e8e0d0', b: '#3a3a48' },
    hi: '“The hedrons hum when a duel is near. Hear that? They’re humming.”', lose: '“They’ve gone quiet. You win.”', after: '“Never trust a floating rock.”' },
  { id: 'ansel', name: 'Cathar Ansel', land: 'M', pal: { h: '#3a2a18', f: '#f1c9a0', r: '#3a3a48', R: '#c8ccd8', b: '#1a1a20' },
    hi: '“Halt! Prove you are no ghoul in disguise: duel me.”', lose: '“You are certainly no ghoul.”', after: '“Be indoors before dark.”' },
  { id: 'neferet', name: 'Initiate Neferet', land: 'K', pal: { h: '#1a1424', f: '#a87048', r: '#f4ecd8', R: '#ffd447', b: '#c8a060' },
    hi: '“My trial is to beat a stranger. You are a stranger.”', lose: '“I must train harder before the gods see me.”', after: '“Glory to the worthy.”' },
];
const owRival = id => OW_RIVALS.find(R => R.id === id);
// their creatures: the land's strongest, two in an easy land and three in a harder one
function owRivalFoes(R) {
  if (R.foes) return R.foes; const reg = WILDS_REGIONS.find(x => x.id === R.land); if (!reg || !reg.pool) return ['Grizzly Bears', 'Tundra Wolves'];
  const names = [...new Set(reg.pool.map(p => p[0]).concat(reg.night ? reg.night.pool.map(p => p[0]) : []))].filter(n => WILDS_FOES[n]);
  names.sort((a, b) => (WILDS_FOES[b].p + WILDS_FOES[b].t) - (WILDS_FOES[a].p + WILDS_FOES[a].t) || a.localeCompare(b));
  return names.slice(0, reg.tier <= 2 ? 2 : 3);
}
// where each stands: on ground beside a road, looking along the road (found once from the maps)
let owRivalMap = null;
function owRivalPlaces() {
  if (owRivalMap) return owRivalMap; owRivalMap = new Map(); const G = owWorldG(), T = (x, y) => owTile(G, x, y);
  for (const R of OW_RIVALS) {
    const box = owLandBox(R.land); if (!box) continue; let best = null;
    for (const strict of [true, false]) {
      for (let y = box[1] + 2; y < box[1] + WW_RH - 2; y++) for (let x = box[0] + 2; x < box[0] + WW_RW - 2; x++) {
        if (!(strict ? '.*' : '.*_').includes(T(x, y))) continue;
        if ([[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, -1], [1, -1], [-1, 1]].some(([a, b]) => 'NdDSYVCFH$Lz'.includes(T(x + a, y + b)))) continue;
        for (const dir of ['down', 'up', 'right', 'left']) {
          const [dx, dy] = TOWN_DIRS[dir], a = T(x + dx, y + dy), b = T(x + 2 * dx, y + 2 * dy);
          if (strict ? !(a === '=' && b === '=') : !('=._*,'.includes(a) && '=._*,'.includes(b))) continue;
          const score = wwHash(x, y, 113 + R.id.length); if (!best || score < best.score) best = { x, y, dir, score };
        }
      }
      if (best) break;
    }
    if (best) owRivalMap.set(best.x + ',' + best.y, { R, x: best.x, y: best.y, dir: best.dir });
  }
  return owRivalMap;
}
const owRivalAt = (x, y) => owRivalPlaces().get(x + ',' + y) || null;
// a step ended: has a duelist who hasn't been beaten seen you?
function owRivalSpot(st, x, y, reg) {
  const r = owRun; if (!r || r.spot) return false;
  for (const P of owRivalPlaces().values()) {
    if (P.R.land !== reg.id || st.rivals.includes(P.R.id)) continue;
    const [dx, dy] = TOWN_DIRS[P.dir]; let seen = false;
    for (let k = 1; k <= OW_SIGHT; k++) { const tx = P.x + dx * k, ty = P.y + dy * k; if (owHgtBlocks(r.G, tx - dx, ty - dy, tx, ty)) break; if (tx === x && ty === y) { seen = true; break; } if (owSolid(r.G, st, tx, ty)) break; }   // v0.99.169 not across a change of level
    if (!seen) { if (r.cool === P.R.id) r.cool = null; continue; }
    if (r.cool === P.R.id) continue;
    r.lock = true; r.path = []; r.held = null; r.after = null; r.dir = OW_OPP[P.dir];
    const walk = Math.abs(x - P.x) + Math.abs(y - P.y) - 1;
    r.spot = { id: P.R.id, P, from: [P.x, P.y], to: [x - dx, y - dy], walk, t0: performance.now(), t1: 0 };
    sgJingle('spot'); owSave(st);
    setTimeout(() => { if (owRun !== r || !r.spot) return; r.spot.t1 = performance.now(); setTimeout(() => { if (owRun === r && r.spot) owRivalChallenge(P); }, walk * 170 + 80); }, owStill() ? 300 : 800);
    return true;
  }
  return false;
}
function owRivalStop(P) {
  const R = P.R, reg = wwLand(R.land), tier = Math.max(1, (reg && reg.tier) || 1);
  return { id: 'rival-' + R.id, name: R.name, foes: owRivalFoes(R), world: 'rival', land: R.land, tier, scene: OW_SCENE[R.land], rival: R.id, banner: R.name };
}
const owRivalCoins = (S, first) => Math.round((30 + 20 * S.tier) * (first ? 1 : 0.5));
// they have walked up to you (or you to them): the challenge
function owRivalChallenge(P) {
  const r = owRun, st = owState(), R = P.R, S = owRivalStop(P), beaten = st.rivals.includes(R.id), again = beaten && st.rivalDay[R.id] !== st.day;
  if (r) { r.lock = false; if (r.spot) r.spot.done = true; }
  const watch = () => { const rr = owRun; if (!rr || rr !== r) return; if (document.querySelector('#wildsRoot .town-dlg') || wildsDuel) { setTimeout(watch, 200); return; } if (rr.spot && rr.spot.id === R.id) { rr.spot = null; rr.cool = R.id; } };
  const art = h('div', { class: 'wm-foes' }, owRivalCv(R, 4), ...S.foes.map(n => wildsFoeCard(n, 1)));
  const fight = { text: beaten ? 'Rematch!' : 'Duel!', primary: true, fn: () => { if (r) r.spot = null; owFight(S); } };
  if (!beaten) wildsDialog(R.name, [R.hi, `A duelist: ${wildsList(S.foes)}. Win for ${owRivalCoins(S, true)} coins and renown.`], [fight], art, true);
  else if (again) wildsDialog(R.name, [R.after, `“Again? I’ve been practising.” A rematch pays ${owRivalCoins(S, false)} coins.`], [fight, { text: 'Not now' }], art, true);
  else wildsDialog(R.name, [R.after, 'They will duel you again tomorrow.'], [{ text: 'Goodbye', primary: true }], h('div', { class: 'wm-foes' }, owRivalCv(R, 4)), true);
  setTimeout(watch, 250);
}
function owRivalWon(st, S) {
  const R = owRival(S.rival), first = !st.rivals.includes(R.id); if (first) st.rivals.push(R.id); st.rivalDay[R.id] = st.day; S.first = first;
  return { coins: owRivalCoins(S, first), extra: `${R.name}: ${R.lose}` };
}
const OW_RIVAL_CV = new Map();
function owRivalCv(R, k) {
  const key = R.id + k; if (OW_RIVAL_CV.has(key)) return OW_RIVAL_CV.get(key);
  const cv = document.createElement('canvas'); cv.width = cv.height = 16 * k; townSprite(cv.getContext('2d'), TOWN_HERO.down[0], Object.assign({ k: '#1a1424', m: '#b5615a' }, R.pal), 2 * k, 3 * k, k, false);
  cv.className = 'ow-secret-art'; OW_RIVAL_CV.set(key, cv); return cv;
}

// ---- the hound
let owStrayXY = null;
function owStrayAt() {
  if (owStrayXY) return owStrayXY; const G = owWorldG();
  for (const [a, b] of [[2, 1], [-2, 1], [2, -1], [-2, -1], [3, 0], [-3, 0], [0, 2], [0, -2], [3, 1], [-3, 1], [1, 3], [-1, 3]]) { const x = WW_CAMP[0] + a, y = WW_CAMP[1] + b; if ('.*'.includes(owTile(G, x, y))) { owStrayXY = [x, y]; break; } }
  return owStrayXY || (owStrayXY = [WW_CAMP[0] + 2, WW_CAMP[1]]);
}
const owStrayHere = (st, x, y) => !st.dog && !st.dg && !st.room && owStrayAt()[0] === x && owStrayAt()[1] === y;
function owDogDlg() {
  wildsDialog('A scruffy hound', ['A scruffy hound lies by the campfire, watching you. Its tail thumps the ground when you look at it.', 'Hounds have good noses: this one could find what people bury and forget.'],
    [{ text: 'Whistle to it', primary: true, fn: () => { const s = owState(); s.dog = true; owSave(s); if (owRun) owRun.dog = null; owSay('The hound bounds over and falls in at your heels. It follows you outdoors, barks when treasure is buried near, and you dig it up by walking onto the spot.'); } }, { text: 'Leave it' }],
    h('div', { class: 'wm-foes' }, owDogCv(4)), true);
}
function owDogCv(k) { const cv = document.createElement('canvas'); cv.width = cv.height = 16 * k; const ctx = cv.getContext('2d'); ctx.scale(k, k); owCritterArt(ctx, 'dog', 0, 0, false, 0, false, 'X'); cv.className = 'ow-secret-art'; return cv; }
// the hound takes the tile you just left
function owDogStep(r, st) {
  if (!st.dog || r.G.dg || r.G.inside) return; const now = performance.now();
  if (!r.dog || Math.abs(r.dog.x - r.x) + Math.abs(r.dog.y - r.y) > 2) r.dog = { x: r.x, y: r.y, from: [r.x, r.y], t0: now };
  r.dog.from = [r.dog.x, r.dog.y]; r.dog.x = r.x; r.dog.y = r.y; r.dog.t0 = now;
}
// treasure: two spots a land a day, on open ground
const owDigMemo = new Map();
function owDigSpots(st, id) {
  const key = st.day + id; if (owDigMemo.has(key)) return owDigMemo.get(key); const box = owLandBox(id), out = []; if (!box || !(wwLand(id).tier > 0 || id === 'X')) { owDigMemo.set(key, out); return out; }
  const G = owWorldG(), cand = [];
  for (let y = box[1] + 1; y < box[1] + WW_RH - 1; y++) for (let x = box[0] + 1; x < box[0] + WW_RW - 1; x++) if ('.,*'.includes(owTile(G, x, y)) && !owRivalAt(x, y) && !owSecretPlaces().has(x + ',' + y)) cand.push([x, y]);
  for (let k = 0; k < 2 && cand.length; k++) { const i = Math.floor(wwHash(st.day, id.charCodeAt(0) + 17 * k, 131) * cand.length); out.push(cand.splice(i, 1)[0]); }
  if (owDigMemo.size > 60) owDigMemo.clear(); owDigMemo.set(key, out); return out;
}
const owDugToday = st => st.dug.day === st.day ? st.dug.spots : [];
const owDigLeft = (st, id) => owDigSpots(st, id).filter(([x, y]) => !owDugToday(st).includes(x + ',' + y));
const OW_DIG = [[45, 'coins'], [18, 'potion'], [10, 'elixir'], [12, 'petal'], [10, 'bait'], [5, 'hoard']];
function owDig(st, x, y) {
  if (st.dug.day !== st.day) st.dug = { day: st.day, spots: [] }; st.dug.spots.push(x + ',' + y);
  let roll = Math.random() * 100, what = 'coins'; for (const [w, k] of OW_DIG) { roll -= w; if (roll <= 0) { what = k; break; } }
  let text;
  if (what === 'coins' || what === 'hoard') { const n = what === 'hoard' ? 150 : 15 + Math.floor(Math.random() * 46); try { townEarn(n, 'treasure your hound dug up'); } catch (e) { /* no town */ } text = what === 'hoard' ? `an old strongbox: ${n} coins!` : `a pouch of ${n} coins.` }
  else if (what === 'bait') { try { const t = townState(); t.bait = (t.bait || 0) + 3; townSave(t); } catch (e) { /* no town */ } text = 'a tin of bait (3).'; }
  else { st.bag[what] = (st.bag[what] || 0) + 1; text = { potion: 'a Potion, still sealed.', elixir: 'an Elixir!', petal: 'a Lotus Petal.' }[what]; }
  sfx('draw', true); owSay(`Your hound digs, and digs… ${text.charAt(0).toUpperCase() + text.slice(1)}`); if (owRun) owRun.bark = performance.now();
}

// ---- great beasts
const OW_BEAST_OF = { G: 'Colossal Dreadmaw', P: 'Colossal Dreadmaw', R: 'Brimstone Dragon', A: 'Brimstone Dragon', W: 'Galewind Moose', F: 'Galewind Moose', U: 'Goliath Sphinx', Q: 'Goliath Sphinx',
  B: 'Feral Abomination', M: 'Feral Abomination', K: 'Vorstclaw', O: 'Vorstclaw', J: 'Craw Wurm', Z: 'Eldrazi Devastator' };
let owBeastMemo = null;
function owBeastToday(st) {
  const key = `${st.day}|${owEmblems(st)}|${st.seen.join('')}|${st.beastDay}`; if (owBeastMemo && owBeastMemo.key === key) return owBeastMemo.b;
  let b = null;
  if (owEmblems(st) >= 1 && st.beastDay !== st.day && wwHash(st.day, 3, 97) >= 0.3) {
    const lands = st.seen.filter(id => OW_BEAST_OF[id] && WILDS_FOES[OW_BEAST_OF[id]]);
    if (lands.length) {
      const id = lands[Math.floor(wwHash(st.day, 5, 101) * lands.length)], box = owLandBox(id), G = owWorldG(), cand = [], open = (x, y) => '.,*=_'.includes(owTile(G, x, y));
      for (let y = box[1] + 2; y < box[1] + WW_RH - 2; y++) for (let x = box[0] + 2; x < box[0] + WW_RW - 2; x++)
        if ('.*'.includes(owTile(G, x, y)) && [-1, 0, 1].every(a => [-1, 0, 1].every(c => open(x + a, y + c))) && !owRivalAt(x, y)) cand.push([x, y]);
      if (cand.length) { const [x, y] = cand[Math.floor(wwHash(st.day, 9, 107) * cand.length)]; b = { land: id, name: OW_BEAST_OF[id], x, y }; }
    }
  }
  owBeastMemo = { key, b }; return b;
}
const owBeastAt = (st, x, y) => { if (st.dg || st.room) return null; const b = owBeastToday(st); return b && b.x === x && b.y === y ? b : null; };
const owBeastTier = id => Math.max(3, (wwLand(id) || {}).tier || 1);
const owBeastCoins = tier => 80 + 25 * tier;
function owBeastDlg(b) {
  const f = WILDS_FOES[b.name], reg = wwLand(b.land), tier = owBeastTier(b.land); owMetNow([b.name]);
  wildsDialog(`A great beast: ${b.name}`, [`${b.name} (${f.p}/${f.t}${f.kw.length ? ', ' + f.kw.join(', ') : ''}) roams ${reg.name} today. It has two lives: when it falls the first time, it rises again unhurt.`,
    `Beat it for ${owBeastCoins(tier)} coins, a pack${WILDS_CARDS[b.name] ? ', its card' : ''} and renown. Or leave it be: tomorrow it may be gone.`],
    [{ text: 'Fight!', primary: true, fn: () => owFight({ id: 'beast-' + b.land, name: `${reg.name}: a great beast`, foes: [b.name], lives: 2, boss: true, world: 'beast', land: b.land, tier, scene: OW_SCENE[b.land], banner: b.name }) }, { text: 'Leave it' }],
    h('div', { class: 'wm-foes' }, wildsFoeCard(b.name, 2)), true);
}
function owBeastWon(st, S) {
  const n = S.foes[0]; st.beastDay = st.day; if (!st.beasts.includes(n)) st.beasts.push(n);
  return { coins: owBeastCoins(S.tier), pack: 1, extra: `The great beast ${n} is beaten!${WILDS_CARDS[n] ? ` Its card: ${owGainCard(n, 'a great beast you already have')}` : ''}` };
}
const owBeastMapLine = st => { const b = owBeastToday(st); return b ? `A great beast, ${b.name}, roams ${wwLand(b.land).name} today.` : ''; };

// ---- companions
const OW_ALLIES = [
  { id: 'archer', name: 'Elvish Archer', p: 1, t: 3, kw: ['reach'], ty: 'Creature — Elf Archer', col: ['G'], price: 50, says: '“Nothing flies past me.”' },
  { id: 'sword', name: 'Benalish Sellsword', p: 2, t: 2, kw: ['first strike'], ty: 'Creature — Human Soldier', col: ['W'], price: 70, says: '“Point me at it.”' },
  { id: 'scout', name: 'Kor Skyscout', p: 2, t: 1, kw: ['flying'], ty: 'Creature — Kor Scout', col: ['W'], price: 90, says: '“I’ll take the high road.”' },
  { id: 'knight', name: 'Knight-Errant', p: 3, t: 3, kw: ['vigilance'], ty: 'Creature — Human Knight', col: ['W'], price: 150, says: '“My blade is yours, for a fair wage.”' },
];
const owAlly = st => st.ally && OW_ALLIES.find(a => a.id === st.ally.id) || null;
const owAllyRank = wins => wins >= 15 ? 2 : wins >= 5 ? 1 : 0;
const owAllyName = (A, wins) => ['', 'Veteran ', 'Champion '][owAllyRank(wins)] + A.name;
function owAllyDlg() {
  const st = owState(), have = owAlly(st), coins = townState().coins;
  const hire = A => ({ text: `${A.name}, ${A.p}/${A.t}${A.kw.length ? ' ' + A.kw.join(', ') : ''} (${A.price})`, disabled: coins < A.price || (have && have.id === A.id), title: coins < A.price ? `You need ${A.price - coins} more coins` : '',
    fn: () => { const t = townState(); if (t.coins < A.price) return; t.coins -= A.price; t.log.unshift({ at: Date.now(), text: `Hired ${A.name} (-${A.price} coins)` }); townSave(t); const s = owState(); s.ally = { id: A.id, wins: 0 }; owSave(s); owHud(); owSay(`${A.name} joins you. ${A.says}`); } });
  wildsDialog('Companions for hire', [have ? `With you now: ${owAllyName(have, st.ally.wins)} (${st.ally.wins} wins together).` : 'Swords for hire drink here between jobs.',
    'A companion starts every Open World fight on your side, tells you what they know of the strongest enemy, and grows tougher as you win together (+1/+1 after 5 wins, +2/+2 after 15). If they fall in a fight, they leave you. A new one takes the old one’s place.', `You have ${coins} coins.`],
    OW_ALLIES.map(hire).concat(have ? [{ text: 'Part ways', fn: () => { const s = owState(); s.ally = null; owSave(s); owSay(`${have.name} waves, and heads for the bar.`); } }] : []), null, false);
}
function owAllyTip(D) {
  const f = D.foes.slice().sort((a, b) => (b.p + b.t) - (a.p + a.t))[0]; if (!f) return '';
  const kw = f.kw || [], n = f.name, st = owState(), beat = st.book[n] || 0;
  const tip = kw.includes('deathtouch') ? `${n} has deathtouch: anything it touches dies. Block it with something small, or kill it with a spell.`
    : kw.includes('flying') ? `${n} flies: only fliers and reach can block it.` : kw.includes('first strike') ? `${n} strikes first: block it with something tough.`
    : kw.includes('trample') ? `${n} tramples: a small blocker won't stop its damage.` : kw.includes('menace') ? `${n} has menace: it takes two blockers.`
    : kw.includes('haste') ? `${n} is quick: it can attack this very turn.` : kw.includes('reach') ? `${n} has reach: it can block fliers.`
    : kw.includes('lifelink') ? `${n} has lifelink: kill it quickly.` : `${n} is ${f.p}/${f.t}${f.lives > 1 ? `, with ${f.lives} lives` : ''}.`;
  return beat ? `${tip} We've beaten its kind ${beat} time${beat === 1 ? '' : 's'}.` : tip;
}
function owAllyStart(D, S) {
  const st = owState(), A = owAlly(st); if (!A || !D) return; const up = owAllyRank(st.ally.wins);
  D.mine.push(wildsUnit({ name: owAllyName(A, st.ally.wins), p: A.p + up, t: A.t + up, kw: A.kw.slice(), ty: A.ty, col: A.col.slice(), token: true, ally: true }));
  const tip = owAllyTip(D); wildsLog(D, `${A.name}: “${tip}”`);
}
function owAllyAfter(D, st) {
  const A = owAlly(st); if (!A) return ''; const u = D.mine.find(c => c.ally);
  if (!u) { st.ally = null; return `${A.name} fell in the fight, and has left you. Hire another at an inn.`; }
  const r0 = owAllyRank(st.ally.wins); st.ally.wins++; const r1 = owAllyRank(st.ally.wins);
  return r1 > r0 ? `${A.name} is a ${['', 'Veteran', 'Champion'][r1]} now: +${r1}/+${r1}.` : '';
}

// ---- the save's new parts (owState)
function owHeroClean(v) {
  const day = Math.max(1, Math.floor(+v.day || 1)), rd = {}; if (v.rivalDay && typeof v.rivalDay === 'object') for (const id in v.rivalDay) if (owRival(id)) rd[id] = Math.max(0, Math.floor(+v.rivalDay[id]) || 0);
  const dug = v.dug && typeof v.dug === 'object' && Array.isArray(v.dug.spots) ? { day: Math.floor(+v.dug.day) || 0, spots: v.dug.spots.filter(s => typeof s === 'string' && /^\d+,\d+$/.test(s)).slice(0, 80) } : { day: 0, spots: [] };
  const ally = v.ally && OW_ALLIES.some(a => a.id === v.ally.id) ? { id: v.ally.id, wins: Math.max(0, Math.floor(+v.ally.wins) || 0) } : null;
  return { renown: Math.max(0, Math.floor(+v.renown) || 0), rivals: Array.isArray(v.rivals) ? [...new Set(v.rivals.filter(owRival))] : [], rivalDay: rd, dog: !!v.dog, dug: dug.day === day ? dug : { day: 0, spots: [] },
    beastDay: Math.max(0, Math.floor(+v.beastDay) || 0), beasts: Array.isArray(v.beasts) ? [...new Set(v.beasts.filter(n => !!WILDS_FOES[n]))] : [], ally };
}

// ---- hooks the map calls (src/95-open-world.js)
const owHeroSolid = (st, x, y) => !!(owRivalAt(x, y) || owStrayHere(st, x, y) || owBeastAt(st, x, y));
function owHeroBump(st, x, y) {
  const P = owRivalAt(x, y); if (P) { owRivalChallenge(P); return true; }
  if (owStrayHere(st, x, y)) { owDogDlg(); return true; }
  const b = owBeastAt(st, x, y); if (b) { owBeastDlg(b); return true; }
  return false;
}
// a step outdoors ended: the beast's shadow, a duelist's eye, the hound's nose. 'stop': something has begun; 'dug': treasure found.
const owSwept = new Set(), owSniffed = new Set();   // once a day: a land's beast shadow, a buried spot's bark
function owHeroArrive(st, x, y, reg) {
  const r = owRun; if (!r) return '';
  if (r.heroReg !== reg.id) { r.heroReg = reg.id; const b = owBeastToday(st); if (b && b.land === reg.id && !owSwept.has(st.day + reg.id)) { owSwept.add(st.day + reg.id); r.sweep = performance.now(); owSay(`A great shadow passes over you. ${b.name} roams ${reg.name} today!`); } }
  if (owRivalSpot(st, x, y, reg)) return 'stop';
  if (st.dog) {
    const left = owDigLeft(st, reg.id), here = left.find(([a, b]) => a === x && b === y);
    if (here) { owDig(st, x, y); return 'dug'; }
    const near = left.find(([a, b]) => Math.abs(a - x) + Math.abs(b - y) <= 6);
    if (near && !owSniffed.has(st.day + ':' + near.join())) { owSniffed.add(st.day + ':' + near.join()); r.bark = performance.now(); owSay('Your hound sniffs the ground and barks: something is buried near here!'); }
  }
  return '';
}
// drawing: the duelists, the stray or your hound, today's beast, and treasure your hound has smelt
function owDrawHeroes(ctx, r, st, ox, oy, ts) {
  if (r.G.dg || r.G.inside) return; const still = owStill(), vx0 = ox / TS - 2, vy0 = oy / TS - 2, inView = (x, y) => x >= vx0 && y >= vy0 && x <= vx0 + r.vw + 4 && y <= vy0 + r.vh + 4;
  for (const P of owRivalPlaces().values()) {
    let x = P.x, y = P.y, walking = false; const sp = r.spot && r.spot.id === P.R.id ? r.spot : null;
    if (sp) { if (sp.done) [x, y] = sp.to; else if (sp.t1) { const k = sp.walk > 0 ? Math.min(1, (ts - sp.t1) / (sp.walk * 170)) : 1; x = sp.from[0] + (sp.to[0] - sp.from[0]) * k; y = sp.from[1] + (sp.to[1] - sp.from[1]) * k; walking = k < 1; } }
    if (!inView(x, y)) continue;
    const px = Math.round(x * TS) - ox, py = Math.round(y * TS) - oy, dir = P.dir, frames = TOWN_HERO[dir === 'left' || dir === 'right' ? 'side' : dir], fr = frames[walking ? Math.floor(ts / 120) % 2 : 0];
    { const o = walking ? { pose: 'walk', ph: Math.floor(ts / 60) % 8 } : owPersonLook(P.R.id.length, x, y, ts).o, cv = hero2Frame(Object.assign({ k: '#1a1424', m: '#b5615a' }, P.R.pal), OW_FACE[dir] || 's', o); void fr;   // v0.99.166 the new figure
      ctx.fillStyle = '#00000040'; ctx.fillRect(px + 3, py + 13, 10, 3); hero2Put(ctx, cv, px + HERO2_DX, py + HERO2_DY); }
    if (sp && !sp.done) { const pop = still ? 1 : Math.min(1, (ts - sp.t0) / 120); ctx.fillStyle = '#ffffff'; ctx.fillRect(px + 4, py - 12 + Math.round((1 - pop) * 4), 8, 10); ctx.fillStyle = '#e03a3a'; ctx.fillRect(px + 7, py - 10 + Math.round((1 - pop) * 4), 2, 4); ctx.fillRect(px + 7, py - 5 + Math.round((1 - pop) * 4), 2, 2); }
    else if (!st.rivals.includes(P.R.id)) { ctx.fillStyle = '#ffd44799'; ctx.fillRect(px + 6, py - 3, 4, 1); }   // a little gold band: a duelist you haven't beaten
  }
  const [sx, sy] = owStrayAt();
  if (!st.dog && inView(sx, sy)) owCritterArt(ctx, 'dog', sx * TS - ox, sy * TS - oy, true, still ? 0 : Math.floor(ts / 350) % 2, false, 'X');
  const b = owBeastToday(st);
  if (b && inView(b.x, b.y)) {
    const f = WILDS_FOES[b.name] || { kw: [] }, fly = f.kw.includes('flying'), bob = still ? 0 : Math.round(Math.sin(ts / (fly ? 300 : 700)) * (fly ? 3 : 1)), px = b.x * TS - ox, py = b.y * TS - oy;
    ctx.fillStyle = '#00000055'; ctx.beginPath(); ctx.ellipse(px + 8, py + 14, fly ? 9 : 13, fly ? 3 : 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.drawImage(owSprite(b.name), px - 8, py - (fly ? 26 : 18) + bob, 32, 32);
    const pulse = still ? 0.5 : (Math.sin(ts / 260) + 1) / 2; ctx.strokeStyle = `rgba(255,80,60,${(0.35 + 0.4 * pulse).toFixed(2)})`; ctx.lineWidth = 1; ctx.strokeRect(px - 9.5, py - (fly ? 27.5 : 19.5) + bob, 34, 34);
  }
  if (st.dog) {
    for (const [x, y] of owDigLeft(st, wwRegionAt(r.x, r.y).id)) if (inView(x, y) && Math.abs(x - r.x) + Math.abs(y - r.y) <= 6) { const px = x * TS - ox, py = y * TS - oy, tw = still ? 1 : (Math.floor(ts / 250) + x) % 3;
      ctx.fillStyle = '#5a3a2088'; ctx.fillRect(px + 4, py + 9, 8, 3); ctx.fillStyle = '#fff4c0'; if (tw) ctx.fillRect(px + 6 + tw, py + 6, 1, 1); ctx.fillRect(px + 10 - tw, py + 8, 1, 1); }
    if (!r.dog) { const [ax, ay] = TOWN_DIRS[r.dir] || [0, 1], bx = r.x - ax, by = r.y - ay, ok = !owSolid(r.G, st, bx, by); r.dog = { x: ok ? bx : r.x, y: ok ? by : r.y, from: [ok ? bx : r.x, ok ? by : r.y], t0: 0 }; }
    const d = r.dog, k = Math.min(1, (ts - d.t0) / (r.ms || 150)), fx = d.from[0] + (d.x - d.from[0]) * k, fy = d.from[1] + (d.y - d.from[1]) * k, moving = k < 1, left = d.x < d.from[0] || (d.x === d.from[0] && r.dir === 'left');
    const px = Math.round(fx * TS) - ox, py = Math.round(fy * TS) - oy; ctx.fillStyle = '#00000030'; ctx.fillRect(px + 3, py + 13, 10, 2);
    owCritterArt(ctx, 'dog', px, py, left, still ? 0 : Math.floor(ts / (moving ? 110 : 320)) % 2, moving, 'X');
    if (r.bark && ts - r.bark < 1600) { ctx.fillStyle = '#ffffff'; ctx.fillRect(px + 10, py - 8, 6, 8); ctx.fillStyle = '#1c1830'; ctx.fillRect(px + 12, py - 7, 2, 3); ctx.fillRect(px + 12, py - 3, 2, 1); }
  }
}
// the great beast's shadow sweeping over the whole view as you come into its land
function owDrawSweep(ctx, r, ts) {
  if (!r.sweep) return; const k = (ts - r.sweep) / 2200; if (k >= 1 || owStill()) { r.sweep = 0; return; } const W = r.vw * TS, H = r.vh * TS;
  ctx.save(); ctx.globalAlpha = 0.35 * Math.sin(k * Math.PI); ctx.fillStyle = '#0a0812'; ctx.beginPath(); ctx.ellipse(-W * 0.3 + k * W * 1.6, H * (0.65 - 0.3 * k), W * 0.22, H * 0.09, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(-W * 0.3 + k * W * 1.6 - W * 0.12, H * (0.65 - 0.3 * k) - H * 0.12, W * 0.12, H * 0.05, -0.9, 0, Math.PI * 2); ctx.ellipse(-W * 0.3 + k * W * 1.6 + W * 0.02, H * (0.65 - 0.3 * k) + H * 0.12, W * 0.12, H * 0.05, 0.4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
}
