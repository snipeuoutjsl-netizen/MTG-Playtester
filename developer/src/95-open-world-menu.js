// ---- v0.99.158 The Open World full screen, with a Start menu (the owner: "Let's make it full screen and add the start button, when pressed it
// brings up something similar to pokemon or final fantasy. Instead of the ui floating above the screen").
// - The map fills the screen (owView, owViewSize); over it only a small status chip, the time and weather, a Menu button, a place name that
//   shows for a moment as you come into a land or a building, and the message box at the bottom.
// - The menu (Start on a controller, Esc on a keyboard, the Menu button): your card on the left (level, HP and EXP bars, cards and mana, coins,
//   the five emblems, where and when you are, your gear) and the commands on the right: Journal, Items, Gear, Deck, Map, Bestiary, Curios,
//   Ride, Save, To town, Close. A window opened from it comes back to it when it closes, as in those games.
let owMenuBack = false;
function owMenu() {
  const root = document.getElementById('wildsRoot'); if (!root || !root.dataset.ow || wildsDuel || !owRun) return;
  const open = root.querySelector('.ow-menu'); if (open) { open.remove(); owMenuBack = false; return; }
  if (root.querySelector('.town-dlg')) return;   // another window is up
  const st = owState(), e = owExp(st), x = owXpSpan(st.xp), due = owQuestsDue(st).length, pages = owPagesDue(st).length, coins = townState().coins;
  const close = () => { dlg.remove(); owMenuBack = false; };
  // a command: its window, and back to the menu when that window closes
  const item = (label, fn, o = {}) => h('button', { class: 'ow-mi' + (o.badge ? ' due' : ''), role: 'menuitem', text: label, title: o.title || '', disabled: !!o.disabled,
    onclick: () => { dlg.remove(); owMenuBack = !o.stay; fn(); if (owMenuBack) owMenuWatch(); } });
  const cmds = h('div', { class: 'ow-menu-cmds', role: 'menu', 'aria-label': 'Commands' },
    item('Journal', owJournal, { badge: due, title: 'What to do next, your quests and your progress' }), item('Items', owItems), item('Gear', owGearDlg), item('Deck', () => wildsDeckDlg(owDeckLock())),
    item('Map', owMapDlg), item('Bestiary', () => owBook(), { badge: pages }), item('Curios', owCurios),
    ...(st.mounts.length ? [item(owRiding(st) ? 'Get down' : 'Ride', () => owRide(), { stay: true, disabled: !owRiding(st) && !!(st.dg || st.room), title: !owRiding(st) && (st.dg || st.room) ? 'Only outdoors' : '' })] : []),
    item(`Lighting: ${OW_LIGHT_NAMES[owLightMode()]}${OW_HD.eased && owLightMode() === 'full' ? ' (eased)' : ''}`, () => { owLightCycle(); owMenu(); }, { stay: true, title: 'Full, Simple or Off: the shadows, light and effects over the map' }),
    item(`Battle speed: ${settings.wdFast ? 'Fast' : 'Normal'}`, () => { settings.wdFast = !settings.wdFast; saveSettings(); owMenu(); }, { stay: true, title: 'Normal or Fast: how quickly attacks and spells play out in a battle' }),   // v0.99.169
    item(`Timed hits: ${settings.wdTimed === false ? 'Off' : 'On'}`, () => { settings.wdTimed = settings.wdTimed === false; saveSettings(); owMenu(); }, { stay: true, title: 'In a battle, press A just as a hit lands: 1 more damage from your creature, 1 less to you' }),   // v0.99.170
    item('Controller buttons', () => owPadDlg(), { title: 'Choose what each controller button does on the map' }),   // v0.99.171
    item('Save', () => { owSave(owState()); owSay('Your journey is saved. (It also saves itself as you go.)'); sgJingle('quest'); }, { stay: true }),
    item('To town', () => owClose(true), { stay: true, title: 'Back to Alexandria' }), h('button', { class: 'ow-mi close', role: 'menuitem', text: 'Close', onclick: close }));
  let hero = h('canvas', { class: 'ow-menu-hero', width: 20, height: 20, 'aria-hidden': 'true' }); try { hero = hero2Portrait((owRun && owRun.pal) || TOWN_HERO_PAL); hero.className = 'ow-menu-hero'; hero.setAttribute('aria-hidden', 'true'); } catch (err) { /* no sprite */ }   // v0.99.166 the new figure
  const bar = (label, a, b, cls) => h('div', { class: 'ow-mbar ' + cls }, h('b', { text: label }), h('i', null, h('em', { style: `width:${b ? Math.round(Math.min(1, a / b) * 100) : 100}%` })), h('span', { text: b ? `${a}/${b}` : 'max' }));
  const wear = OW_SLOTS.map(([s, n]) => `${n}: ${st.wear[s] ? OW_GEAR[st.wear[s]].name : '—'}`), wx = owWeatherHere(st);
  const card = h('div', { class: 'ow-menu-card' },
    h('div', { class: 'ow-mc-top' }, hero, h('div', null, h('b', { text: 'Planeswalker' }), h('span', { text: `Level ${e.L} · ${owTitle(st)}` }))),
    bar('HP', e.life, e.max, 'hp'), bar('EXP', x.hi ? st.xp - x.lo : 0, x.hi ? x.hi - x.lo : 0, 'xp'),
    h('p', { text: `Cards ${e.avail}/${e.deckN} · Mana ${e.mana}` }), h('p', { class: 'ow-mc-coins', text: `● ${coins} coins` }),
    h('div', { class: 'ow-gems', title: 'The five emblems' }, h('span', { text: 'Emblems' }), ...OW_MAIN.map(id => h('i', { class: 'ow-gem g-' + id + (st.bosses.includes(id) ? ' got' : ''), title: wwLand(id).name + (st.bosses.includes(id) ? ': yours' : ': not yet') }))),
    h('p', { class: 'ow-mc-where', text: owPlaceName(st) }), h('p', { text: `${owTimeText(st)}${wx ? ` · ${OW_WX[wx][1]} ${OW_WX[wx][0]}` : ''}` }),
    h('p', { class: 'ow-mc-gear', text: wear.join(' · ') }),
    h('p', { class: 'ow-mc-gear', text: owMenuFellows(st) }));
  const dlg = h('div', { class: 'town-dlg ow-menu', role: 'dialog', 'aria-label': 'Menu' }, h('div', { class: 'ow-menu-wrap' }, card, cmds));
  root.append(dlg); sfx('pick', true); setTimeout(() => { const f = cmds.querySelector('.ow-mi:not([disabled])'); if (f) f.focus(); }, 30);
}
// back to the menu once the window a command opened is closed (and nothing else, such as a fight or a new place, has taken over)
function owMenuWatch() {
  const root = document.getElementById('wildsRoot'); if (!root) return; const run = owRun;
  const tick = () => {
    if (!owMenuBack) return; const r = document.getElementById('wildsRoot');
    if (!r || wildsDuel || owRun !== run) { owMenuBack = false; return; }
    if (r.querySelector('.town-dlg')) { setTimeout(tick, 150); return; }
    owMenuBack = false; owMenu();
  };
  setTimeout(tick, 200);
}
// v0.99.159 your renown, your companion and your hound (src/95-open-world-heroes.js)
function owMenuFellows(st) {
  const k = owRank(st), next = OW_RANKS[k + 1], A = owAlly(st);
  return [`Renown ${st.renown}${next ? ` (${next[1]} at ${next[0]})` : ''}`, A ? `Companion: ${owAllyName(A, st.ally.wins)}` : '', st.dog ? 'Your hound is at your heels' : ''].filter(Boolean).join(' · ');
}
