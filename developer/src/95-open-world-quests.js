// ---- v0.99.156 Quests, the Journal and gear (the owner: "make it better. Everything about the rpg portion. Make it all better").
// - Quests: people in the lands ask for something: beat a creature so many times (counted in the Bestiary, from when you agree), catch a fish
//   (counted in the town's fish book), beat a land's legend, find a curio, walk in a land, or bring items. Someone with work for you has a
//   yellow ! over their head; a ? when you can hand it in. In the save: quests ({ id: ['on' or 'done', the count when you agreed] }).
// - The Journal (J, L1): what to do next on the main road (the dungeons, the Shrine, the legends), the quests you have, and how much of the world
//   you have done.
// - Gear: a weapon, an armour and a charm, worn at once. They work in Open World fights: +power or +toughness for your creatures, more life,
//   mana on your first turn, life each turn, haste. Quest rewards, and two sold in Benalia. In the save: gear (owned), wear (by slot).
const OW_GEAR = {
  shortsword: { name: 'Short Sword', slot: 'weapon', pow: 1, text: 'Your creatures get +1/+0.', price: 220, shop: 'J' },
  longsword: { name: 'Benalish Longsword', slot: 'weapon', pow: 1, life: 2, text: 'Your creatures get +1/+0, and you have 2 more life.' },
  bonesplitter: { name: 'Bonesplitter', slot: 'weapon', pow: 2, text: 'Your creatures get +2/+0.' },
  jerkin: { name: 'Leather Jerkin', slot: 'armour', life: 2, text: 'You have 2 more life.' },
  furcloak: { name: 'Fur Cloak', slot: 'armour', life: 3, text: 'You have 3 more life.' },
  plate: { name: 'Benalish Plate', slot: 'armour', life: 5, text: 'You have 5 more life.', price: 400, shop: 'J' },
  mindstone: { name: 'Mind Stone', slot: 'charm', mana: 1, text: '+1 mana on your first turn of every fight.' },
  silvercharm: { name: 'Blessed Silver Charm', slot: 'charm', regen: 1, text: 'You gain 1 life at the start of each of your turns.' },
  krakentooth: { name: 'Kraken-Tooth Charm', slot: 'charm', tough: 1, text: 'Your creatures get +0/+1.' },
  greaves: { name: 'Lightning Greaves', slot: 'charm', haste: 1, text: 'Your creatures have haste: they can fight the turn they arrive.' },
};
const OW_SLOTS = [['weapon', 'Weapon'], ['armour', 'Armour'], ['charm', 'Charm']];
const owGearSum = (st, k) => OW_SLOTS.reduce((a, [s]) => a + (((st.wear || {})[s] && OW_GEAR[st.wear[s]] && OW_GEAR[st.wear[s]][k]) || 0), 0);
function owWearClean(v, gear) { const out = {}; for (const [s] of OW_SLOTS) out[s] = v && OW_GEAR[v[s]] && OW_GEAR[v[s]].slot === s && gear.includes(v[s]) ? v[s] : ''; return out; }
// the gear's numbers for a fight (src/94-wilds.js reads D.gear: pow, tough, regen, haste)
function owGearFight(st) { const g = {}; for (const k of ['pow', 'tough', 'regen', 'haste', 'mana']) g[k] = owGearSum(st, k); return g; }
function owGetGear(id, quiet) {
  const st = owState(); if (!OW_GEAR[id] || st.gear.includes(id)) return; st.gear.push(id); const G = OW_GEAR[id]; if (!st.wear[G.slot]) st.wear[G.slot] = id; owSave(st); owHud();
  if (!quiet) owSay(`${G.name}: ${st.wear[G.slot] === id ? 'you wear it now' : 'in your gear (Items, Gear)'}.`);
}
function owGearDlg() {
  const st = owState(), rows = OW_SLOTS.map(([s, label]) => { const id = st.wear[s], own = st.gear.filter(g => OW_GEAR[g].slot === s);
    return h('div', { class: 'ow-gear-slot' }, h('b', { text: `${label}: ${id ? OW_GEAR[id].name : 'nothing'}` }), h('span', { text: id ? OW_GEAR[id].text : own.length ? 'Choose one below.' : 'None yet: quests and shops have them.' }),
      h('div', { class: 'ow-gear-btns' }, ...own.map(g => h('button', { class: 'town-btn' + (g === id ? ' primary' : ''), text: g === id ? `Take off ${OW_GEAR[g].name}` : `Wear ${OW_GEAR[g].name}`, title: OW_GEAR[g].text,
        onclick: () => { const u = owState(); u.wear[s] = u.wear[s] === g ? '' : g; owSave(u); owHud(); owGearDlg(); } })))); });
  const e = owExp(st);
  wildsDialog('Gear', [`Gear works in every Open World fight. Life ${e.life}/${e.max}.`, `You have ${st.gear.length} of ${Object.keys(OW_GEAR).length} pieces.`], [], h('div', { class: 'ow-gear' }, ...rows));
}
// ---- quests
const OW_QUESTS = [
  { id: 'bears', land: 'X', who: 'The gate warden', title: 'Clear the road', ask: '“Bears keep stopping travellers on the Deepwood road. Beat two of them and I will see you right.”', goal: { beat: 'Grizzly Bears', n: 2 }, reward: { coins: 40, potion: 2 }, thanks: '“The road is safer already. Here, for your trouble.”' },
  { id: 'spiders', land: 'G', who: 'A forester', title: 'Too many spiders', ask: '“Giant spiders have webbed half my trees. Beat three of them and you can have my old jerkin: it has stopped a few bites.”', goal: { beat: 'Giant Spider', n: 3 }, reward: { coins: 60, gear: 'jerkin' }, thanks: '“I can see the sky through the branches again. Take the jerkin.”' },
  { id: 'goblins', land: 'R', who: 'A miner', title: 'Goblins in the tunnels', ask: '“Raging goblins in my tunnels. Three of them. They set fire to my lunch.”', goal: { beat: 'Raging Goblin', n: 3 }, reward: { coins: 80, elixir: 1 }, thanks: '“Quiet at last. Here: coins, and something to drink.”' },
  { id: 'wolves', land: 'W', who: 'A farmer', title: 'Wolves at the flock', ask: '“Tundra wolves come down from the north at the sheep. Drive off two of them, please.”', goal: { beat: 'Tundra Wolves', n: 2 }, reward: { coins: 90, potion: 2 }, thanks: '“The flock is safe. You have a farmer’s thanks, and his coins.”' },
  { id: 'silverfin', land: 'U', who: 'A fisher', title: 'A Silverfin for supper', ask: '“My line snapped and my knees are bad. Catch me a Merfolk Silverfin at the fishing spot in the isles, would you? Bring your own bait.”', goal: { fish: 'silverfin', n: 1 }, reward: { coins: 60, petal: 1, bait: 5 }, thanks: '“A beauty! Here, take some of my bait, and this petal I fished up last spring.”' },
  { id: 'douser', land: 'B', who: 'A ferryman', title: 'The Douser of Lights', ask: '“At night a Douser of Lights puts out my lantern and steals my passengers. Beat it, and I will give you the blade I found in the reeds.”', goal: { beat: 'Douser of Lights', n: 1 }, reward: { coins: 120, gear: 'bonesplitter' }, thanks: '“My lantern burns again. The blade is yours: it is called Bonesplitter, and it earns the name.”' },
  { id: 'russet', land: 'F', who: 'A trapper', title: 'Russet wolves', ask: '“Russet wolves come out at night and rob my traps. Beat two of them and my spare cloak is yours.”', goal: { beat: 'Russet Wolves', n: 2 }, reward: { coins: 120, gear: 'furcloak' }, thanks: '“My traps are my own again. Wear the cloak: the Heights are cold.”' },
  { id: 'thopters', land: 'A', who: 'A tinker', title: 'Spare parts', ask: '“I need parts from two snare thopters. They will not hand them over nicely.”', goal: { beat: 'Snare Thopter', n: 2 }, reward: { coins: 150, gear: 'mindstone' }, thanks: '“Lovely parts. Here, I made you a Mind Stone with the leftovers.”' },
  { id: 'carp', land: 'J', who: 'A weaver', title: 'Golden thread', ask: '“The gold thread in the Hall’s banners is dyed with the scales of a Benalish Golden Carp. Catch me one in the garden pond?”', goal: { fish: 'goldcarp', n: 1 }, reward: { coins: 70, potion: 2 }, thanks: '“Perfect. The banners will shine for the Families.”' },
  { id: 'shandlar', land: 'J', who: 'An old soldier', title: 'Prove your mettle', ask: '“You want a soldier’s respect? Beat Sir Shandlar of Eberyn. Then you can have my old longsword.”', goal: { legend: 'J' }, reward: { coins: 100, gear: 'longsword' }, thanks: '“You beat Shandlar! Take the sword, and look after it better than I did.”' },
  { id: 'boggart', land: 'O', who: 'A boggart', title: 'Tasty things', ask: '“Potions! I want to taste potions. Two of them. I will trade you shiny petals, promise.”', goal: { bring: 'potion', n: 2 }, reward: { petal: 2, coins: 60 }, thanks: '“Mmm, tastes like purple. Here are your petals. I did not steal them. Much.”' },
  { id: 'octopus', land: 'Q', who: 'A fisher’s child', title: 'The octopus at night', ask: '“There is a giant octopus that only comes up at night. Beat it, and I will give you my lucky kraken tooth!”', goal: { beat: 'Giant Octopus', n: 1 }, reward: { coins: 100, gear: 'krakentooth' }, thanks: '“You did it! Keep the tooth. It makes you tougher, honest.”' },
  { id: 'scout', land: 'Q', who: 'A Kor sailor', title: 'Scout the Hedron Fields', ask: '“The House wants news of the Hedron Fields, south of here. Walk there and come back.”', goal: { visit: 'P' }, reward: { coins: 80, repel: 3 }, thanks: '“Rocks in the air, you say? As usual. Thanks: here, for the road.”' },
  { id: 'corpses', land: 'M', who: 'A widow', title: 'He walks at night', ask: '“The dead walk on the moor. Beat three walking corpses, and maybe my husband will rest. Take his charm when you do.”', goal: { beat: 'Walking Corpse', n: 3 }, reward: { coins: 120, gear: 'silvercharm' }, thanks: '“Thank you. Wear the charm; Avacyn blessed it, and it will keep you whole.”' },
  { id: 'geist', land: 'M', who: 'A friendly geist', title: 'Unfinished business', ask: '“I lost a moonsilver key on the moor, the night I died. Find it, and I can finally open my box of letters.”', goal: { curio: 'moonsilver' }, reward: { coins: 150, elixir: 2 }, thanks: '“My key! Keep it, I only needed to see it. Here, the coins I hid under the floor.”' },
  { id: 'cheetah', land: 'K', who: 'A cat-keeper', title: 'The cheetah', ask: '“A pouncing cheetah keeps raiding my cats’ dinners. Beat two, and I will share the temple’s petals.”', goal: { beat: 'Pouncing Cheetah', n: 2 }, reward: { coins: 150, petal: 2 }, thanks: '“The cats thank you. Mostly by ignoring you, but they mean it.”' },
  { id: 'dragon', land: 'K', who: 'An initiate', title: 'The trial of the dragon', ask: '“My final trial is to watch a hero beat Palladia-Mors. I have waited a long time. Will you?”', goal: { legend: 'K' }, reward: { coins: 300, gear: 'greaves' }, thanks: '“I saw it! Take my Lightning Greaves: I will not need to run anywhere now.”' },
  { id: 'scorpions', land: 'P', who: 'An explorer', title: 'Hedron survey', ask: '“Giant scorpions keep my surveyors off the fields. Beat three of them.”', goal: { beat: 'Giant Scorpion', n: 3 }, reward: { coins: 150, elixir: 2 }, thanks: '“The survey can go on. Sea Gate will hear of this.”' },
];
const owQuest = id => OW_QUESTS.find(q => q.id === id);
const owQuestFor = (p, land) => OW_QUESTS.find(q => q.who === p.name && q.land === land);
function owQuestClean(v) { const out = {}; if (v && typeof v === 'object') for (const id in v) if (owQuest(id) && Array.isArray(v[id]) && ['on', 'done'].includes(v[id][0])) out[id] = [v[id][0], Math.max(0, Math.floor(+v[id][1]) || 0)]; return out; }
// how far along: [now, of]
function owQuestCount(st, q) {
  const g = q.goal, base = (st.quests[q.id] || [])[1] || 0;
  if (g.beat) return [Math.max(0, (st.book[g.beat] || 0) - base), g.n];
  if (g.fish) return [Math.max(0, (townState().fish[g.fish] || 0) - base), g.n];
  if (g.legend) return [st.legends.includes(g.legend) ? 1 : 0, 1];
  if (g.curio) return [st.curios.includes(g.curio) ? 1 : 0, 1];
  if (g.visit) return [st.seen.includes(g.visit) ? 1 : 0, 1];
  if (g.bring) return [Math.min(g.n, st.bag[g.bring] || 0), g.n];
  return [0, 1];
}
const owQuestReady = (st, q) => { const [a, b] = owQuestCount(st, q); return (st.quests[q.id] || [])[0] === 'on' && a >= b; };
function owQuestBase(st, q) { const g = q.goal; return g.beat ? st.book[g.beat] || 0 : g.fish ? townState().fish[g.fish] || 0 : 0; }
const owFishName = id => (TOWN_FISH.find(f => f.id === id) || { name: id }).name;
function owGoalText(q) {
  const g = q.goal, land = id => owLow(wwLand(id).name);
  if (g.beat) return `beat ${g.n > 1 ? `${g.n} ${g.beat.endsWith('s') ? g.beat : g.beat + 's'}` : `a ${g.beat}`}${WILDS_FOES[g.beat] && owNightOnlyName(g.beat) ? ' (out at night)' : ''}`;
  if (g.fish) return `catch ${g.n > 1 ? `${g.n} ` : 'a '}${owFishName(g.fish)}`;
  if (g.legend) return `beat ${WW_LANDS[g.legend].legend.name}, the legend of ${land(g.legend)}`;
  if (g.curio) return `find ${owCurio(g.curio).name.replace(/^An? /, 'the ')}`;
  if (g.visit) return `walk in ${land(g.visit)}`;
  if (g.bring) return `bring ${g.n} ${g.bring === 'potion' ? 'Potions' : g.bring + 's'}`;
  return '';
}
const owNightOnlyName = n => WILDS_REGIONS.some(r => owNightOnly(r).includes(n)) && !WILDS_REGIONS.some(r => (r.pool || []).some(p => p[0] === n));
function owRewardText(r) {
  return [r.coins ? `${r.coins} coins` : '', r.potion ? `${r.potion} Potion${r.potion > 1 ? 's' : ''}` : '', r.elixir ? `${r.elixir} Elixir${r.elixir > 1 ? 's' : ''}` : '', r.petal ? `${r.petal} Lotus Petal${r.petal > 1 ? 's' : ''}` : '',
    r.repel ? `${r.repel} Repels` : '', r.bait ? `${r.bait} bait` : '', r.gear ? `${OW_GEAR[r.gear].name} (${OW_GEAR[r.gear].text.replace(/\.$/, '').replace(/^./, c => c.toLowerCase())})` : ''].filter(Boolean).join(', ');
}
// talking to someone with a quest: offer it, say how far you are, or take it in. false: nothing to say about it (their usual words)
function owQuestTalk(p, q) {
  const st = owState(), s = (st.quests[q.id] || [])[0];
  if (s === 'done') return false;
  if (!s) { wildsDialog(p.name, [q.ask, `Quest: ${q.title}. ${owGoalText(q).replace(/^./, c => c.toUpperCase())}. Reward: ${owRewardText(q.reward)}.`], [{ text: 'I’ll do it', primary: true, fn: () => {
    const u = owState(); if (u.quests[q.id]) return; u.quests[q.id] = ['on', owQuestBase(u, q)]; owSave(u); owHud(); owSay(`Quest: ${q.title}. It is in your Journal (J).`); } }, { text: 'Not now' }], null, true); return true; }
  if (!owQuestReady(st, q)) { const [a, b] = owQuestCount(st, q); wildsDialog(p.name, [q.ask, `${q.title}: ${owGoalText(q)}${b > 1 ? ` (${a} of ${b} so far)` : ''}.`], [{ text: 'On my way', primary: true }], null, true); return true; }
  wildsDialog(p.name, [q.thanks, `You receive ${owRewardText(q.reward)}.`], [{ text: 'Hand it in', primary: true, fn: () => owQuestDone(q) }], null, true); return true;
}
function owQuestDone(q) {
  const st = owState(); if (!owQuestReady(st, q)) return; const r = q.reward;
  if (q.goal.bring) st.bag[q.goal.bring] = Math.max(0, (st.bag[q.goal.bring] || 0) - q.goal.n);
  for (const k of ['potion', 'elixir', 'petal', 'repel']) if (r[k]) st.bag[k] = (st.bag[k] || 0) + r[k];
  st.quests[q.id] = ['done', st.quests[q.id][1]]; owSave(st);
  if (r.bait) { const t = townState(); t.bait += r.bait; townSave(t); }
  if (r.coins) townEarn(r.coins, `the quest "${q.title}"`);
  if (r.gear) owGetGear(r.gear, true);
  owHud(); try { sfx('win', true); } catch (e) { /* no sound */ }
  owSay(`Quest done: ${q.title}!${r.gear ? ` You wear ${OW_GEAR[r.gear].name} now (Items, Gear).` : ''}`);
}
// the mark over someone: ! work to offer, ? ready to hand in
function owQuestMark(p, land, st) {
  const q = p && owQuestFor(p, land); if (!q) return ''; const s = (st.quests[q.id] || [])[0];
  return !s ? '!' : s === 'on' && owQuestReady(st, q) ? '?' : '';
}
function owDrawQuestMark(ctx, px, py, mark, ts) {
  if (!mark) return; const b = owStill() ? 0 : Math.round(Math.sin(ts / 260) * 1.5), x = px + 6, y = py - 9 + b;
  ctx.fillStyle = '#1a1424'; ctx.fillRect(x - 1, y - 1, 6, 10); ctx.fillStyle = mark === '?' ? '#8ff0ff' : '#ffd447';
  if (mark === '!') { ctx.fillRect(x + 1, y, 2, 5); ctx.fillRect(x + 1, y + 6, 2, 2); }
  else { ctx.fillRect(x, y, 4, 1); ctx.fillRect(x + 3, y + 1, 1, 2); ctx.fillRect(x + 1, y + 3, 2, 1); ctx.fillRect(x + 1, y + 4, 2, 1); ctx.fillRect(x + 1, y + 6, 2, 2); }
}
const owQuestsDue = st => OW_QUESTS.filter(q => owQuestReady(st, q));
const owWho = q => q.who.replace(/^(A|An|The) /, 'the ');
const owQuestWhere = q => `${owWho(q)} in ${owLow(wwLand(q.land).name)}`;
// a quest's goal just met: say so (once; not for what was already done when the game loaded)
let owQuestKnown = null;
function owQuestNotice(st) {
  const due = owQuestsDue(st).map(q => q.id), fresh = owQuestKnown ? OW_QUESTS.filter(q => due.includes(q.id) && !owQuestKnown.includes(q.id)) : [];
  owQuestKnown = due; if (fresh.length) setTimeout(() => owSay(`Quest ready: ${fresh[0].title}! Go back to ${owQuestWhere(fresh[0])}.`), 900);
}
// ---- the Journal
const OW_MAIN = ['G', 'R', 'W', 'B', 'U'];
function owNextGoal(st) {
  const dg = id => WILDS_DUNGEONS[id] && WILDS_DUNGEONS[id].name, land = id => owLow(wwLand(id).name), e = owExp(st);
  const next5 = OW_MAIN.find(id => !st.bosses.includes(id));
  if (next5) { const reg = wwLand(next5), first = !st.bosses.length;
    return `${first ? 'Start with the Deepwood, north-west of the Crossroads. ' : ''}Beat the guards and the boss of ${dg(next5)} in ${land(next5)} (danger ${WW_STARS(reg.tier)}) for its emblem.${e.L < reg.tier * 2 ? ` You are level ${e.L}: winning fights in the grass first will help.` : ''}`; }
  if (!st.bosses.includes('S')) return 'You hold all five emblems. Go to the Shrine of Five at the Crossroads and face the Spirit Dragon.';
  const rest = Object.keys(WILDS_DUNGEONS).filter(id => !st.bosses.includes(id)).sort((a, b) => wwLand(a).tier - wwLand(b).tier)[0];
  if (rest) return `The way is open. Beat the boss of ${dg(rest)} in ${land(rest)} (danger ${WW_STARS(wwLand(rest).tier)}).`;
  const leg = WILDS_REGIONS.filter(r => WW_LANDS[r.id] && WW_LANDS[r.id].legend && !st.legends.includes(r.id)).sort((a, b) => a.tier - b.tier)[0];
  if (leg) return `Every dungeon is beaten. Now the legends: ${WW_LANDS[leg.id].legend.name} waits in ${land(leg.id)}.`;
  return 'Every boss and legend is beaten. Finish the quests, the Bestiary and the curio case, and find the secret travellers.';
}
function owProgress(st) {
  const lands = WILDS_REGIONS.length, beasts = owBeasts().length, beat = owBeasts().filter(b => st.book[b.n] > 0).length, fishAll = TOWN_FISH.filter(f => f.id !== 'chest').length, fishGot = TOWN_FISH.filter(f => f.id !== 'chest' && (townState().fish[f.id] || 0) > 0).length;
  const done = OW_QUESTS.filter(q => (st.quests[q.id] || [])[0] === 'done').length, legends = WILDS_REGIONS.filter(r => WW_LANDS[r.id] && WW_LANDS[r.id].legend).length, dgs = Object.keys(WILDS_DUNGEONS).length;
  const rows = [['Lands', st.seen.filter(id => id !== 'X').length + 1, lands], ['Emblems', owEmblems(st), 5], ['Dungeons', Object.keys(WILDS_DUNGEONS).filter(id => st.bosses.includes(id)).length, dgs], ['Spirit Dragon', st.bosses.includes('S') ? 1 : 0, 1],
    ['Legends', st.legends.length, legends], ['Quests', done, OW_QUESTS.length], ['Bestiary', beat, beasts], ['Curios', st.curios.length, OW_CURIOS.length], ['Secrets', st.secrets.length, OW_SECRETS.length], ['Fish', fishGot, fishAll], ['Gear', st.gear.length, Object.keys(OW_GEAR).length]];
  const pct = Math.round(rows.reduce((a, r) => a + Math.min(1, r[1] / r[2]), 0) / rows.length * 100);
  return { rows, pct };
}
function owJournal() {
  const st = owState(), P = owProgress(st), mine = OW_QUESTS.filter(q => (st.quests[q.id] || [])[0] === 'on'), open = OW_QUESTS.filter(q => !st.quests[q.id]).length;
  const qrow = q => { const [a, b] = owQuestCount(st, q), ready = owQuestReady(st, q);
    return h('div', { class: 'ow-jq' + (ready ? ' ready' : '') }, h('b', { text: (ready ? '? ' : '') + q.title }), h('span', { text: `${owGoalText(q).replace(/^./, c => c.toUpperCase())}${b > 1 ? ` (${a}/${b})` : ''}. ${ready ? 'Go back to' : 'For'} ${owQuestWhere(q)}.` })); };
  const body = h('div', { class: 'ow-journal' },
    h('div', { class: 'ow-jnext' }, h('b', { text: 'Next' }), h('span', { text: owNextGoal(st) })),
    h('div', { class: 'ow-jsec' }, h('b', { text: `Quests (${mine.length})` }), ...(mine.length ? mine.map(qrow) : [h('span', { class: 'ow-jnone', text: 'None yet.' })]),
      h('span', { class: 'ow-jnone', text: open ? `People marked ! in the lands have work for you (${open} more quest${open === 1 ? '' : 's'} to find).` : 'You have found every quest.' })),
    h('div', { class: 'ow-jsec' }, h('b', { text: `Your adventure: ${P.pct}%` }), h('div', { class: 'ow-jbars' }, ...P.rows.map(([n, a, b]) => h('div', { class: 'ow-jbar' + (a >= b ? ' full' : '') }, h('span', { text: n }), h('i', null, h('em', { style: `width:${Math.round(Math.min(1, a / b) * 100)}%` })), h('span', { class: 'ow-jn', text: `${a}/${b}` }))))));
  wildsDialog('Journal', [], [{ text: 'Gear…', close: false, fn: owGearDlg }, { text: 'Curios…', close: false, fn: owCurios }, { text: 'Bestiary…', fn: () => owBook() }], body);
}
function owJournalTab() { return h('button', { class: 'town-btn bk-tab', id: 'owJournalTab', text: 'Journal', title: 'What to do next, your quests and your progress (J)', onclick: () => owJournal() }); }
function owJournalBadge(st) { owQuestNotice(st); const b = document.getElementById('owJournalTab'); if (!b) return; const due = owQuestsDue(st).length > 0; b.classList.toggle('due', due); b.setAttribute('aria-label', due ? 'Journal: a quest is ready to hand in' : 'Journal'); }
