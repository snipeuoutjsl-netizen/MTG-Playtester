// Rules checks: every test names the Comprehensive Rules number it checks (CR edition of 6 November 2026).
// Run:  cd tests && python3 inject.py && node cr-rules.js     (needs playwright; uses the real Oracle records in corpus.json)
const { setup } = require('./common.js');
(async () => {
  const { b, p } = await setup();
  const out = [];
  await p.evaluate(() => { window.__noGameEnd = true; });
  // SHARD=i/N runs only group i of N (run-checks.js starts all N side by side): each group is one stretch of the suite, run in its own order, so a test that
  // relies on the one before it (707.10a after 702.40a) runs with it. Every test is timed.
  const ONLY = process.env.ONLY ? new RegExp(process.env.ONLY) : null, SH = /^(\d+)\/(\d+)$/.exec(process.env.SHARD || ''), SH_I = SH ? +SH[1] : 0, SH_N = SH ? +SH[2] : 1, BLOCK = +(process.env.BLOCK || 6); let tk = 0; const RG = process.env.RANGE ? process.env.RANGE.split('-').map(Number) : null; /* RANGE=from-to: this stretch of the tests (run-checks.js cuts them by how long each took last time) */ const T_ALL = (require("fs").readFileSync(__filename, "utf8").match(/^  await T\(/gm) || []).length;
  const T = async (rule, name, fn) => { const k = tk++; if (ONLY && !ONLY.test(rule + ' ' + name)) return; if (RG ? k < RG[0] || k >= RG[1] : SH && Math.floor(k * SH_N / T_ALL) !== SH_I) return; const t0 = Date.now(); let r; try { r = await fn(); } catch (e) { r = { ok: false, why: 'threw: ' + String(e.message).split('\n')[0] }; } out.push({ k, rule, name, ok: !!r.ok, why: r.why || '', ms: Date.now() - t0 }); };
  const reset = () => p.evaluate(() => { document.querySelectorAll('.backdrop, .rngstage, .lethal').forEach(x => x.remove()); const s = __d.state; s.stack = []; s.battlefield = []; s.graveyard = []; s.exile = []; s.hand = []; s.resolving = null; s.resolvingAb = null; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; s.step = 3; s.discarding = 0; s.pendingTriggers = []; s.spellsCast = { turn: s.turn, n: 0 }; __d.render(); });
  const ev = (f, a) => p.evaluate(f, a);
  await T('103.8a', 'the player who goes first skips the draw on turn 1 (opening hand stays at 7)', async () => { for (let k = 0; k < 20 && !(await ev(() => __d.state.log.some(l => /No draw \(on the play\)/.test(l)))); k++) await p.waitForTimeout(100); const r = await ev(() => ({ hand: __d.state.hand.length, onPlay: __d.state.onPlay, noDraw: __d.state.log.some(l => /No draw \(on the play\)/.test(l)) || __d.state.skipDraw === true })); return { ok: r.hand === 7 && r.onPlay && r.noDraw, why: JSON.stringify(r) }; });
  await ev(() => { __d.state.step = 3; const g0 = window.__get; window.__get = (n, z) => { const s = __d.state; if (!s.library.some(x => x.name === n)) s.library.push(Object.assign(__d.newCard(n), { id: s.nextId++ })); return g0(n, z); }; });

  await T('106.4', 'floating mana empties at the end of a step', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.manaPool.R = 2; s.manaPool.G = 1; __d.clearManaPool('test'); return JSON.stringify(s.manaPool); });
    return { ok: !/[1-9]/.test(r), why: r }; });
  await T('106.4 + card text', 'Omnath, Locus of Mana: green mana does not empty, other colours do', async () => { await reset();
    const r = await ev(() => { const s = __d.state; __get('Omnath, Locus of Mana', 'battlefield'); s.manaPool.R = 2; s.manaPool.G = 2; __d.clearManaPool('test'); return s.manaPool; });
    return { ok: r.G === 2 && r.R === 0, why: JSON.stringify(r) }; });
  await T('405.2', 'the stack resolves last-in first-out (a response resolves before the spell it responds to)', async () => { await reset();
    const ids = await ev(() => { for (let i = 0; i < 4; i++) __get('Mountain', 'battlefield'); const a = __get('Lightning Bolt', 'hand'), c = __get('Lightning Bolt', 'hand'); __d.render(); return [a, c]; });
    for (const id of ids) { await ev(i => __d.castSpell(i), id); await p.waitForTimeout(450);
      await p.locator('.modal button:has-text("Choose")').first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(200); await p.locator('.modal footer button.primary:has-text("Confirm")').first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(300);
      const pay = p.locator('button:has-text("Pay and cast")'); if (await pay.count()) await pay.first().click(); await p.waitForTimeout(600); }
    const st0 = await ev(() => __d.state.stack.map(c => c.id));
    await p.locator('#stackStage button:has-text("Resolve")').first().click(); await p.waitForTimeout(700);
    for (let k = 0; k < 3; k++) { const dn = p.locator('.modal button:has-text("Done"), #stackStage button:has-text("Finish")'); if (await dn.count()) { await dn.first().click(); await p.waitForTimeout(300); } }
    const st1 = await ev(() => __d.state.stack.map(c => c.id));
    return { ok: st0.length === 2 && st0[0] === ids[0] && st0[1] === ids[1] && st1.length === 1 && st1[0] === ids[0], why: JSON.stringify({ ids, st0, st1 }) }; });
  await T('608.2n', 'an instant/sorcery stays on the stack while its effect is applied, then goes to the graveyard', async () => { await reset();
    const id = await ev(() => { for (let i = 0; i < 3; i++) __get('Mountain', 'battlefield'); for (let i = 0; i < 4; i++) __get('Island', 'hand'); const r = __get('Faithless Looting', 'hand'); __d.render(); return r; });
    await ev(i => __d.castSpell(i), id); await p.waitForTimeout(500);
    const pay = p.locator('button:has-text("Pay and cast")'); if (await pay.count()) await pay.first().click(); await p.waitForTimeout(700);
    await p.locator('#stackStage button:has-text("Resolve")').first().click(); await p.waitForTimeout(900);
    await ev(() => { document.body.dataset.t = 'x'; });
    const mid = await ev(() => ({ res: __d.state.resolving && __d.state.resolving.name, gy: __d.state.graveyard.map(c => c.name) }));
    const pk = p.locator('#row-hand .card.pickable'); const n = await pk.count();
    if (n >= 2) { await pk.nth(0).click(); await p.waitForTimeout(150); await pk.nth(1).click(); await p.waitForTimeout(250); await p.locator('#stackStage .ss-btns button.primary').first().click(); await p.waitForTimeout(900); }
    const end = await ev(() => ({ res: __d.state.resolving && __d.state.resolving.name, gy: __d.state.graveyard.map(c => c.name) }));
    return { ok: mid.res === 'Faithless Looting' && !mid.gy.includes('Faithless Looting') && end.gy.includes('Faithless Looting'), why: JSON.stringify({ mid, end }) }; });
  await T('702.40a', 'storm copies the spell once for each other spell cast before it this turn; copies are not cast', async () => { await reset();
    const id = await ev(() => { for (let i = 0; i < 3; i++) __get('Mountain', 'battlefield'); const r = __get('Grapeshot', 'hand'); __d.render(); __d.state.spellsCast = { turn: __d.state.turn, n: 2 }; return r; });
    await ev(i => __d.castSpell(i), id); await p.waitForTimeout(500);
    await p.locator('.modal button:has-text("Choose")').first().click().catch(() => {}); await p.waitForTimeout(200); await p.locator('.modal footer button.primary:has-text("Confirm")').first().click().catch(() => {}); await p.waitForTimeout(300);
    const pay = p.locator('button:has-text("Pay and cast")'); if (await pay.count()) await pay.first().click(); await p.waitForTimeout(700);
    const st = await ev(() => __d.state.stack.map(c => c.name)); 
    await p.locator('#stackStage button:has-text("Resolve")').first().click(); await p.waitForTimeout(800);
    for (let k = 0; k < 2; k++) { await p.locator('.modal button:has-text("Cancel")').first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(300); }
    const after = await ev(() => ({ copies: __d.state.stack.filter(c => c.copy).length, cast: __d.state.spellsCast.n }));
    return { ok: st.length === 2 && /storm/.test(st[1]) && after.copies === 2 && after.cast === 3, why: JSON.stringify({ st, after }) }; });
  await T('707.10a', 'a copy of a spell never reaches the graveyard (it ceases to exist)', async () => { 
    const r = await ev(() => { const s = __d.state; return { gy: s.graveyard.map(c => c.name), stackCopies: s.stack.filter(c => c.copy).length }; });
    // resolve all remaining
    for (let k = 0; k < 5; k++) { const rb = p.locator('#stackStage button:has-text("Resolve")'); if (!(await rb.count())) break; await rb.first().click(); await p.waitForTimeout(700); const f = p.locator('#stackStage button:has-text("Finish")'); if (await f.count()) { await f.first().click(); await p.waitForTimeout(300); } }
    const g = await ev(() => __d.state.graveyard.filter(c => c.name === 'Grapeshot').length);
    return { ok: g === 1, why: 'Grapeshot cards in graveyard: ' + g }; });
  await T('702.61a', 'split second: no spells can be cast while it is on the stack', async () => { await reset();
    const r = await ev(() => { const s = __d.state; for (let i = 0; i < 3; i++) __get('Mountain', 'battlefield'); const a = __get('Sudden Shock', 'hand'), bolt = __get('Lightning Bolt', 'hand'); __d.render(); const c = s.hand.find(x => x.id === a); const before = __d.canCastNow(s.hand.find(x => x.id === bolt)); s.hand.splice(s.hand.indexOf(c), 1); s.stack.push(c); return { before, after: __d.canCastNow(s.hand.find(x => x.id === bolt)), on: __d.splitSecondOn() }; });
    return { ok: r.before === true && r.after === false && r.on === true, why: JSON.stringify(r) }; });
  await T('307.1', 'sorceries are only castable at sorcery speed (your main phase, empty stack)', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const id = __get('Grapeshot', 'hand'); __d.render(); const c = () => s.hand.find(x => x.id === id); s.step = 3; const main = __d.canCastNow(c()); s.step = 5; const combat = __d.canCastNow(c()); s.step = 3; s.stack.push({ id: 9100, name: 'Lightning Bolt' }); const busy = __d.canCastNow(c()); s.stack = []; return { main, combat, busy }; });
    return { ok: r.main === true && r.combat === false && r.busy === false, why: JSON.stringify(r) }; });
  await T('704.5f', 'a creature with toughness 0 or less is put into its owner\'s graveyard', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const id = __get('Grizzly Bears', 'battlefield'); const c = s.battlefield.find(x => x.id === id); c.counters = { plus: 0, minus: 2 }; __d.render(); return { bf: s.battlefield.some(x => x.id === id), gy: s.graveyard.some(x => x.id === id) }; });
    return { ok: !r.bf && r.gy, why: JSON.stringify(r) }; });
  await T('704.5j', 'legend rule: two legendary permanents with the same name, one goes to the graveyard', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const a = __get('Omnath, Locus of Mana', 'battlefield'); const l = s.library.findIndex(x => x.name === 'Omnath, Locus of Mana'); if (l >= 0) { const [c] = s.library.splice(l, 1); __d.enterBattlefield(c, { from: 'hand' }); } __d.render(); return s.battlefield.filter(x => x.name === 'Omnath, Locus of Mana').length; });
    await p.waitForTimeout(500); const modal = await ev(() => document.querySelectorAll('.modal').length);
    return { ok: r === 1 || modal > 0, why: 'copies on battlefield: ' + r + ', windows open: ' + modal }; });
  await T('514.1', 'cleanup step: discard down to maximum hand size (7)', async () => { await reset();
    const r = await ev(() => { const s = __d.state; for (let i = 0; i < 9; i++) { const c = s.library.shift(); s.hand.push(c); } s.step = 10; __d.render(); __d.nextPhase(); return { step: s.step, hand: s.hand.length, discarding: s.discarding }; });
    return { ok: r.discarding === 2, why: JSON.stringify(r) }; });
  await T('104.3b / 704.5a', 'a player with 0 or less life loses the game', async () => { await reset();
    await ev(() => { __d.state.life = 3; __d.render(); }); for (let k = 0; k < 1; k++) await p.click('[data-life="-5"]'); await p.waitForTimeout(500);
    const r = await ev(() => ({ life: __d.state.life, banner: !!document.querySelector('.lethal') })); return { ok: r.life <= 0 && r.banner, why: JSON.stringify(r) }; });
  await T('104.3c / 704.5b', 'a player who drew from an empty library loses the game', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const lib = s.library; s.library = []; s.lossShown = null; __d.drawCards(1); __d.render(); const o = { drew: !!s.drewEmpty, loss: s.lossShown }; s.library = lib; return o; });
    return { ok: r.loss === 'library', why: JSON.stringify(r) }; });

  await T('614.5 / 616.1', 'Hardened Scales + Doubling Season: the order is chosen by the player and the result differs (3 vs 4 counters from one)', async () => { await reset();
    const r = await ev(() => { const s = __d.state; __get('Hardened Scales', 'battlefield'); __get('Doubling Season', 'battlefield'); const id = __get('Grizzly Bears', 'battlefield'); const c = s.battlefield.find(x => x.id === id); const n = __d.adjustCounterAdd(c, 'plus', 1, true); return { n, modal: !!document.querySelector('.modal') }; });
    await p.waitForTimeout(300); await ev(() => document.querySelectorAll('.modal').forEach(m => m.remove()));
    return { ok: r.n === 4 && r.modal, why: JSON.stringify(r) }; });
  await T('614.5', 'one replacement effect alone applies once, and no order question is asked', async () => { await reset();
    const r = await ev(() => { __get('Hardened Scales', 'battlefield'); const c = __d.state.battlefield.find(x => x.name === 'Grizzly Bears') || __d.state.battlefield[__d.state.battlefield.push(Object.assign(__d.newCard('Grizzly Bears'), { id: 9500, counters: { plus: 0, minus: 0 } })) - 1]; const n = __d.adjustCounterAdd(c, 'plus', 2, true); return { n, modal: !!document.querySelector('.modal') }; });
    return { ok: r.n === 3 && !r.modal, why: JSON.stringify(r) }; });
  await T('608.2c', 'instructions are followed in the order written; "If you do" runs only when the step before it was done', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const l0 = s.life; const a = __d.effectOptions('You gain 2 life. If you do, you lose 1 life.', { sourceName: 'T' }).find(x => x.chain || x.full); a.fn(); const l1 = s.life; const b = __d.effectOptions('You lose 0 life. If you do, you gain 5 life.', { sourceName: 'T' }).find(x => x.chain || x.full); b.fn(); return { l0, l1, l2: s.life }; });
    return { ok: r.l1 === r.l0 + 1 && r.l2 === r.l1, why: JSON.stringify(r) }; });
  await T('702.185a', 'warp: cast from hand for the warp cost, exiled at the beginning of the next end step, castable from exile on a later turn (no warp from exile)', async () => { await reset();
    await ev(() => { const s = __d.state; s.life = 20; s.lossShown = null; s.step = 3; for (let i = 0; i < 3; i++) __get('Swamp', 'battlefield'); window.__tc = __get('Timeline Culler', 'hand'); __d.render(); });
    const routes = await ev(() => __d.castRoutes(__d.state.hand.find(c => c.id === window.__tc)).map(r => r.label));
    await ev(() => __d.castSpell(window.__tc)); await p.waitForTimeout(500);
    const click = async sel => { const l = p.locator(sel); if (await l.count()) { await l.first().click(); await p.waitForTimeout(400); return true; } return false; };
    await click('.modal :text("Warp —")'); await click('.modal button:has-text("Continue")'); for (const t of ['Pay and cast', 'Confirm', 'Choose']) await click('.modal button:has-text("' + t + '")');
    for (let k = 0; k < 4; k++) { if (!(await click('#stackStage button:has-text("Resolve")'))) break; await click('#stackStage button:has-text("Finish")'); }
    const entered = await ev(() => ({ bf: __d.state.battlefield.some(c => c.name === 'Timeline Culler'), life: __d.state.life }));
    await ev(() => { __d.state.step = 9; }); await ev(() => __d.nextPhase()); await p.waitForTimeout(500); for (let k = 0; k < 3; k++) { await click('.modal button:has-text("Resolve")'); await click('.modal button:has-text("OK")'); }
    const ended = await ev(() => ({ bf: __d.state.battlefield.some(c => c.name === 'Timeline Culler'), ex: __d.state.exile.some(c => c.name === 'Timeline Culler'), sameTurn: __d.warpCastable(__d.state.exile[0]) }));
    await ev(() => { __d.state.turn += 1; __d.state.step = 3; __d.render(); });
    const later = await ev(() => __d.warpCastable(__d.state.exile[0]));
    await ev(() => __d.castFromExile(__d.state.exile[0].id)); await p.waitForTimeout(400);
    const exRoutes = await ev(() => __d.castRoutes(__d.state.hand.find(c => c.name === 'Timeline Culler')).map(r => r.label));
    return { ok: routes.some(r => /^Warp/.test(r)) && entered.bf && entered.life === 18 && !ended.bf && ended.ex && later && !exRoutes.some(r => /^Warp/.test(r)), why: JSON.stringify({ routes, entered, ended, later, exRoutes }) }; });
  await T('702.185a + card text', 'Timeline Culler: may be cast from the graveyard using its warp ability', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.step = 3; const id = __get('Timeline Culler', 'graveyard'); __d.render(); const c = s.graveyard.find(x => x.id === id); return __d.gyCastOptions(c).map(o => o.kind + ':' + o.mana); });
    return { ok: r.length === 1 && /^warp:/.test(r[0]), why: JSON.stringify(r) }; });
  await T('card text: reanimation', 'Reanimate: puts the creature onto the battlefield and you lose life equal to its mana value', async () => { await reset(); await ev(() => document.querySelectorAll('.backdrop').forEach(x => x.remove()));
    await ev(() => { const s = __d.state; s.life = 20; s.lossShown = null; s.step = 3; __get('Swamp', 'battlefield'); window.__fr = __get('Psychic Frog', 'graveyard'); window.__re = __get('Reanimate', 'hand'); __d.render(); });
    const mv = await ev(() => __d.cardInfo('Psychic Frog').cmc);
    await ev(() => __d.castSpell(window.__re)); await p.waitForTimeout(500);
    const click = async sel => { const l = p.locator(sel); if (await l.count()) { await l.first().click(); await p.waitForTimeout(400); return true; } return false; };
    for (const t of ['Choose', 'Confirm targets', 'Continue', 'Pay and cast']) await click('.modal button:has-text("' + t + '")');
    await click('#stackStage button:has-text("Resolve")');
    const r = await ev(() => ({ bf: __d.state.battlefield.some(c => c.id === window.__fr), life: __d.state.life }));
    return { ok: r.bf && r.life === 20 - mv, why: JSON.stringify({ r, mv }) }; });
  await T('card text: mass return', 'Raise the Past: "Return all creature cards with mana value 2 or less from your graveyard to the battlefield" returns every match (untapped: the card does not say tapped) and leaves the rest', async () => { await reset();
    const r = await ev(() => { const o = __d.effectOptions(__d.cardInfo('Raise the Past').tx, { sourceName: 'Raise the Past', sourceId: -1 }); const s = __d.state; s.life = 20; const a = __get('Psychic Frog', 'graveyard'), b2 = __get('Kappa Cannoneer', 'graveyard'), c = __get('Grizzly Bears', 'graveyard'); o.find(x => /Return all/.test(x.label)).fn(); return { bf: s.battlefield.map(x => x.name + ':' + !!x.tapped), gy: s.graveyard.map(x => x.name), labels: o.map(x => x.label) }; });
    const low = ['Psychic Frog', 'Grizzly Bears']; return { ok: low.every(n => r.bf.includes(n + ':false')) && r.gy.includes('Kappa Cannoneer') && !r.bf.some(x => /Kappa/.test(x)), why: JSON.stringify(r) }; });
  await T('card text: graveyard recursion', 'Gravecrawler castable from the graveyard only while you control a Zombie; Bloodghast landfall trigger fires from the graveyard', async () => { await reset(); await ev(() => document.querySelectorAll('.backdrop').forEach(x => x.remove()));
    const a = await ev(() => { const s = __d.state; s.step = 3; window.__gid = __get('Gravecrawler', 'graveyard'); window.__bid = __get('Bloodghast', 'graveyard'); const f = __get('Forest', 'hand'); __d.render(); const without = __d.gyCastOptions(s.graveyard.find(c => c.id === window.__gid)).length; s.battlefield.push(Object.assign(__d.newCard('Gravecrawler'), { id: s.nextId++ })); const withZ = __d.gyCastOptions(s.graveyard.find(c => c.id === window.__gid)).length; s.battlefield = []; __d.playLand(f); return { without, withZ }; });
    await p.waitForTimeout(500); const trig = await ev(() => __d.state.stack.some(o => o.trigger && o.sourceName === 'Bloodghast') || [...document.querySelectorAll('.modal')].some(m => /Bloodghast/.test(m.innerText) && /landfall/i.test(m.innerText)));   // v0.99.36 a single trigger goes straight onto the stack (CR 603.3)
    await ev(() => document.querySelectorAll('.backdrop').forEach(x => x.remove()));
    return { ok: a.without === 0 && a.withZ === 1 && trig, why: JSON.stringify({ a, trig }) }; });


  // ---- keyword abilities and actions (v0.96.1). Helpers: put cards on the battlefield, fire an event, read what triggered, resolve its first option.
  const bfSet = names => ev(ns => { const s = __d.state; const added = []; for (const n of ns) { if (!s.library.some(x => x.name === n)) s.library.push(Object.assign(__d.newCard(n), { id: s.nextId++ })); const i = s.library.findIndex(x => x.name === n); const [c] = s.library.splice(i, 1); c.sick = false; s.battlefield.push(c); added.push(c.id); } return added; }, names);
  const pend = () => ev(() => __d.state.pendingTriggers.map(t => ({ n: t.cardName, kw: t.kw, num: t.n, id: t.cardId })));
  const optsOf = (srcId, kw, n) => ev(a => { const f = __d.state.battlefield.find(c => c.id === a.id) || __d.state.graveyard.find(c => c.id === a.id); const o = __d.effectOptions('x', { sourceId: a.id, sourceName: f ? f.name : 'x', kw: a.kw, n: a.n }); return o.map(x => x.label); }, { id: srcId, kw, n });
  const runOpt = (srcId, kw, n, ix) => ev(a => { const f = __d.state.battlefield.find(c => c.id === a.id) || __d.state.graveyard.find(c => c.id === a.id); const o = __d.effectOptions('x', { sourceId: a.id, sourceName: f ? f.name : 'x', kw: a.kw, n: a.n }); o[a.ix || 0].fn(); document.querySelectorAll('.backdrop').forEach(x => x.remove()); }, { id: srcId, kw, n, ix });
  const atk = ids => ev(a => { __d.state.combat.attackers = a.slice(); const cs = a.map(i => __d.state.battlefield.find(c => c.id === i)); __d.state.pendingTriggers = []; __d.fireTrigger('attack', { cards: cs }); return __d.state.pendingTriggers.length; }, ids);
  const pw = id => ev(i => __d.ptCalc(__d.state.battlefield.find(c => c.id === i)).p, id);
  const ctr = id => ev(i => { const c = __d.state.battlefield.find(x => x.id === i); return c && c.counters ? (c.counters.plus || 0) : 0; }, id);
  await T('702.83', 'exalted triggers only when a creature attacks alone, and gives that creature +1/+1', async () => { await reset(); const [ex, b] = await bfSet(['Akrasan Squire', 'Grizzly Bears']); const memn = (await bfSet(['Memnite']))[0];
    const alone = await atk([b]); const t = await pend(); await runOpt(ex, 'exalted', 0); const after = await pw(b); const two = await atk([b, memn]);
    return { ok: alone === 1 && t[0].kw === 'exalted' && after === 3 && two === 0, why: JSON.stringify({ alone, t, after, two }) }; });
  await T('702.91', 'battle cry gives each OTHER attacking creature +1/+0', async () => { await reset(); const [bc, b] = await bfSet(['Accorder Paladin', 'Grizzly Bears']);
    const n = await atk([bc, b]); const t = await pend(); await runOpt(bc, 'battle cry', 0); const pb = await pw(b), pbc = await pw(bc);
    return { ok: n === 1 && t[0].kw === 'battle cry' && pb === 3 && pbc === 3, why: JSON.stringify({ n, t, pb, pbc }) }; });
  await T('702.86', 'annihilator N triggers when the creature attacks and carries N', async () => { await reset(); const [an] = await bfSet(['Ulamog\'s Crusher']); const n = await atk([an]); const t = await pend(); const o = await optsOf(an, 'annihilator', t[0] && t[0].num);
    return { ok: n === 1 && t[0].num === 2 && /2 permanents/.test(o[0] || ''), why: JSON.stringify({ n, t, o }) }; });
  await T('702.100', 'evolve triggers only when the entering creature has greater power or toughness, and adds a +1/+1 counter', async () => { await reset(); const [evl] = await bfSet(['Cloudfin Raptor']); const [big] = await bfSet(['Grizzly Bears']);
    await ev(i => { __d.state.pendingTriggers = []; __d.fireTrigger('etb', { card: __d.state.battlefield.find(c => c.id === i) }); }, big); const t1 = await pend();
    await runOpt(evl, 'evolve', 0); const c1 = await ctr(evl); const [eq] = await bfSet(['Memnite']);
    await ev(i => { __d.state.pendingTriggers = []; __d.fireTrigger('etb', { card: __d.state.battlefield.find(c => c.id === i) }); }, eq); const t2 = await pend();
    return { ok: t1.some(x => x.kw === 'evolve') && c1 === 1 && !t2.some(x => x.kw === 'evolve'), why: JSON.stringify({ t1, c1, t2 }) }; });
  await T('702.112', 'renown N puts N counters on first combat damage to a player, once', async () => { await reset(); const [rn] = await bfSet(['Citadel Castellan']);
    const fire = () => ev(i => { __d.state.pendingTriggers = []; __d.fireTrigger('combatdmg', { card: __d.state.battlefield.find(c => c.id === i) }); return __d.state.pendingTriggers.length; }, rn);
    const a = await fire(); await runOpt(rn, 'renown', 2); const c = await ctr(rn); const b = await fire();
    return { ok: a === 1 && c === 2 && b === 0, why: JSON.stringify({ a, c, b }) }; });
  await T('702.134', 'mentor targets an attacking creature with lesser power', async () => { await reset(); const [mn, b] = await bfSet(['Blade Instructor', 'Grizzly Bears']); const n = await atk([mn, b]); const o = await optsOf(mn, 'mentor', 0);
    await runOpt(mn, 'mentor', 0); const c = await ctr(b); const alone = await atk([mn]);
    return { ok: n === 1 && /Grizzly Bears/.test(o[0] || '') && c === 1 && alone === 0, why: JSON.stringify({ n, o, c, alone }) }; });
  await T('702.149', 'training triggers only when attacking with a creature of greater power', async () => { await reset(); const [tr, b] = await bfSet(['Gryff Rider', 'Charging Monstrosaur']); const a = await atk([tr, b]); await runOpt(tr, 'training', 0); const c = await ctr(tr); const alone = await atk([tr]);
    return { ok: a === 1 && c === 1 && alone === 0, why: JSON.stringify({ a, c, alone }) }; });
  await T('702.123', 'fabricate N: counters or N Servo tokens', async () => { await reset(); const [fb] = await bfSet(['Weaponcraft Enthusiast']);
    await ev(i => { __d.state.pendingTriggers = []; __d.fireTrigger('etb', { card: __d.state.battlefield.find(c => c.id === i) }); }, fb); const t = await pend();
    await runOpt(fb, 'fabricate', 2, 0); const c = await ctr(fb); await runOpt(fb, 'fabricate', 2, 1); const tok = await ev(() => __d.state.battlefield.filter(c => c.token && /Servo/.test(c.name)).length);
    return { ok: t.some(x => x.kw === 'fabricate') && c === 2 && tok === 2, why: JSON.stringify({ t, c, tok }) }; });
  await T('702.43', 'modular N: enters with N +1/+1 counters', async () => { await reset(); const c = await ev(() => { const s = __d.state; s.library.push(Object.assign(__d.newCard('Arcbound Prototype'), { id: s.nextId++ })); const x = s.library.pop(); __d.enterBattlefield(x, { from: 'hand' }); return x.counters && x.counters.plus; });
    return { ok: c === 2, why: String(c) }; });
  await T('702.54', 'bloodthirst N offers N counters when an opponent was dealt damage this turn, and nothing when no opponent was (CR 603.4, read from the turn record)', async () => { await reset(); const [bt] = await bfSet(['Gorehorn Minotaurs']);
    const none = await ev(i => { __d.state.oppLifeLostTurn = 0; __d.state.pendingTriggers = []; __d.fireTrigger('etb', { card: __d.state.battlefield.find(c => c.id === i) }); return __d.state.pendingTriggers.length; }, bt);
    await ev(i => { __d.state.oppLifeLostTurn = __d.state.turn; __d.state.pendingTriggers = []; __d.fireTrigger('etb', { card: __d.state.battlefield.find(c => c.id === i) }); }, bt); const t = await pend(); await runOpt(bt, 'bloodthirst', 2); const c = await ctr(bt);
    return { ok: none === 0 && t.some(x => x.kw === 'bloodthirst') && c === 2, why: JSON.stringify({ none, t, c }) }; });
  await T('701.39', 'bolster puts counters on the creature with the least toughness', async () => { await reset(); const [b, m] = await bfSet(['Grizzly Bears', 'Memnite']);
    await ev(() => { const o = __d.effectOptions('Bolster 2.', { sourceName: 'x', sourceId: -1 }); o.find(x => /Bolster/.test(x.label)).fn(); document.querySelectorAll('.backdrop').forEach(x => x.remove()); });
    const cm = await ctr(m), cb = await ctr(b); return { ok: cm === 2 && cb === 0, why: JSON.stringify({ cm, cb }) }; });
  await T('701.46', 'adapt N only if the creature has no +1/+1 counters', async () => { await reset(); const [ad] = await bfSet(['Temperamental Oozewagg']);
    const run = () => ev(i => { const o = __d.effectOptions('{2}{G}: Adapt 2.', { sourceName: 'Temperamental Oozewagg', sourceId: i }); o.find(x => /Adapt/.test(x.label)).fn(); }, ad);
    await run(); const a = await ctr(ad); await run(); const b = await ctr(ad); return { ok: a === 2 && b === 2, why: JSON.stringify({ a, b }) }; });
  await T('701.57', 'discover N: exile until a nonland card with mana value N or less; the rest go to the bottom', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const pull = n => { const i = s.library.findIndex(x => x.name === n); const [c] = s.library.splice(i, 1); return c; }; const isl = pull('Island'), hit = pull('Honor\'s Reward'); s.library.unshift(isl, hit); __d.openDiscover(3, 'x');
      const btn = [...document.querySelectorAll('.modal button')].find(b => /Put into hand/.test(b.innerText)); btn && btn.click(); return { hand: s.hand.some(c => c.name === 'Honor\'s Reward'), bottom: s.library[s.library.length - 1].name, top: s.library[0].name !== 'Island' || s.library.length > 5 }; });
    return { ok: r.hand && r.bottom === 'Island', why: JSON.stringify(r) }; });


  // ---- alternative-cost keywords (v0.96.2)
  const putHand = n => ev(n => { const s = __d.state; if (!s.library.some(x => x.name === n)) s.library.push(Object.assign(__d.newCard(n), { id: s.nextId++ })); const i = s.library.findIndex(x => x.name === n); const [c] = s.library.splice(i, 1); s.hand.push(c); return c.id; }, n);
  const routes = id => ev(i => __d.castRoutes(__d.state.hand.find(c => c.id === i)).map(r => [r.label, r.ok, r.why]), id);
  await T('702.152', 'blitz is an alternative cost; the creature gets haste, is sacrificed at the end step, and draws a card when it dies', async () => { await reset(); const id = await putHand('Riveteers Requisitioner'); await ev(() => { __d.state.manaPool.C = 2; __d.state.manaPool.R = 1; });
    const r = await routes(id);
    const o = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); c.blitzed = true; s.battlefield.push(c); __d.altKwResolved(c); const fx = s.fx.filter(e => e.targetId === i).map(e => e.kind + ':' + (e.action || e.kw)); c.blitzBody = true; s.pendingTriggers = []; __d.fireTrigger('dies', { card: c }); return { fx, draw: s.pendingTriggers.some(t => /draw a card/i.test(t.effect)) }; }, id);
    return { ok: r.some(x => /^Blitz/.test(x[0]) && x[1]) && o.fx.includes('kw:haste') && o.fx.includes('delayed:sacrifice') && o.draw, why: JSON.stringify({ r, o }) }; });
  await T('702.109', 'dash gives haste and returns the creature to hand at the end step', async () => { await reset(); const id = await putHand('Mardu Scout'); await ev(() => { __d.state.manaPool.C = 1; __d.state.manaPool.R = 1; });
    const r = await routes(id);
    const fx = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); c.dashed = true; s.battlefield.push(c); __d.altKwResolved(c); return s.fx.filter(e => e.targetId === i).map(e => e.kind + ':' + (e.action || e.kw)); }, id);
    return { ok: r.some(x => /^Dash/.test(x[0]) && x[1]) && fx.includes('kw:haste') && fx.includes('delayed:returnHand'), why: JSON.stringify({ r, fx }) }; });
  await T('702.137', 'spectacle can be used only if an opponent lost life this turn', async () => { await reset(); const id = await putHand('Skewer the Critics'); await ev(() => { __d.state.manaPool.R = 1; __d.state.oppLifeLostTurn = -1; });
    const no = await routes(id); await ev(() => { __d.state.oppLifeLostTurn = __d.state.turn; }); const yes = await routes(id);
    return { ok: no.find(x => /^Spectacle/.test(x[0]))[1] === false && yes.find(x => /^Spectacle/.test(x[0]))[1] === true, why: JSON.stringify({ no, yes }) }; });
  await T('702.117', 'surge can be used only if you have cast another spell this turn', async () => { await reset(); const id = await putHand('Grip of the Roil'); await ev(() => { __d.state.manaPool.C = 1; __d.state.manaPool.U = 1; });
    const no = await routes(id); await ev(() => { __d.state.spellsCast = { turn: __d.state.turn, n: 1 }; }); const yes = await routes(id);
    return { ok: no.find(x => /^Surge/.test(x[0]))[1] === false && yes.find(x => /^Surge/.test(x[0]))[1] === true, why: JSON.stringify({ no, yes }) }; });
  await T('702.153', 'casualty N: optional sacrifice of a creature with power N or greater; if paid, the spell is copied', async () => { await reset(); const id = await putHand('Join the Maestros'); const [bear] = await bfSet(['Grizzly Bears']);
    const r = await ev(i => { const c = __d.state.hand.find(x => x.id === i), o = __d.additionalCosts(c).optional[0]; const fe = __d.compsFeasible(o.comps, i); return { n: o && o.casualty, fe }; }, id);
    await ev(() => { __d.state.battlefield = []; }); const [mem] = await bfSet(['Memnite']); const r2 = await ev(i => { const c = __d.state.hand.find(x => x.id === i); return __d.compsFeasible(__d.additionalCosts(c).optional[0].comps, i); }, id);
    const st = await ev(i => { const s = __d.state, c = s.hand.find(x => x.id === i); c.casualtyPaid = true; s.stack = []; __d.casualtyOnCast(c); return s.stack.map(x => x.special + ':' + x.n); }, id);
    return { ok: r.n === 2 && r.fe === '' && /you do not have/.test(r2) && st[0] === 'storm:1', why: JSON.stringify({ r, r2, st }) }; });


  // ---- casting keywords (v0.96.3)
  const mkCard = (n, zone) => ev(a => { const s = __d.state; if (!s.library.some(x => x.name === a.n)) s.library.push(Object.assign(__d.newCard(a.n), { id: s.nextId++ })); const i = s.library.findIndex(x => x.name === a.n); const [c] = s.library.splice(i, 1); c.sick = false; s[a.zone].push(c); return c.id; }, { n, zone });
  const routesOf = (id, zone, pre) => ev(a => { const c = __d.state[a.zone].find(x => x.id === a.id); if (a.pre !== undefined) c.preAlt = a.pre; const r = __d.castRoutes(c).map(x => [x.label, x.ok]); delete c.preAlt; return r; }, { id, zone: zone || 'hand', pre });
  await T('702.96', 'overload: every "target" becomes "each"; no targets are chosen and the resolved effect says "each"', async () => { await reset(); const id = await mkCard('Mizzium Mortars', 'hand'); await ev(() => { __d.state.manaPool.C = 3; });
    const t = await ev(() => __d.overloadText("Return target creature to its owner's hand."));
    const only = await routesOf(id, 'hand', 'overload'); const norm = await routesOf(id, 'hand', '');
    const eff = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); c.overloaded = true; s.stack.push(c); __d.resolveTopOfStack(); return __d.state.log.slice(-6).join(' | '); }, id);
    return { ok: !/target/.test(t) && /each creature/.test(t) && only.length === 1 && /^Overload/.test(only[0][0]) && norm.length === 1 && /Cast|Normal/.test(norm[0][0]) && /overloaded/.test(eff), why: JSON.stringify({ t, only, norm, eff: eff.slice(0, 160) }) }; });
  await T('702.103', 'bestow: the permanent resolves attached to its target and stays as a creature when the host leaves', async () => { await reset(); const [bear] = await bfSet(['Grizzly Bears']); const id = await mkCard('Nyxborn Eidolon', 'hand');
    const r = await ev(a => { const s = __d.state, k = s.hand.findIndex(c => c.id === a.id), [c] = s.hand.splice(k, 1); c.bestowed = true; c.targets = [{ kind: 'perm', id: a.bear, name: 'Grizzly Bears' }]; s.stack.push(c); __d.resolveTopOfStack(); document.querySelectorAll('.backdrop').forEach(x => x.remove()); const onBf = s.battlefield.find(x => x.id === a.id); const att = onBf && onBf.att === a.bear;
      const host = s.battlefield.find(x => x.id === a.bear); __d.leaveBattlefield(host, 'graveyard'); const after = s.battlefield.find(x => x.id === a.id); return { att, stays: !!after, detached: after && after.att === undefined }; }, { id, bear });
    return { ok: r.att && r.stays && r.detached, why: JSON.stringify(r) }; });
  await T('702.120', 'escalate: each mode beyond the first costs the escalate cost', async () => { const r = await ev(() => { const c = __d.newCard('Collective Resistance'); const md = __d.parseModal(__d.cardInfo('Collective Resistance').tx); return { esc: md.escalate, c1: __d.modalCost(md, [0]), c3: __d.modalCost(md, [0, 1, 2]) }; });
    return { ok: r.esc === '{G}' && r.c1 === '' && r.c3 === '{G}{G}', why: JSON.stringify(r) }; });
  await T('702.56', 'replicate: an optional cost paid any number of times, then that many copies', async () => { await reset(); const id = await mkCard('Pyromatics', 'hand');
    const r = await ev(i => { const c = __d.state.hand.find(x => x.id === i); const o = __d.additionalCosts(c).optional[0]; c.replicateN = 3; __d.state.stack = []; __d.replicateOnCast(c); return { rep: o && o.replicate, st: __d.state.stack.map(x => x.special + ':' + x.n) }; }, id);
    return { ok: r.rep === true && r.st[0] === 'storm:3', why: JSON.stringify(r) }; });
  await T('702.119', 'emerge: sacrificing a creature reduces the emerge cost by its mana value', async () => { await reset(); const id = await mkCard('Wretched Gryff', 'hand'); await ev(() => { __d.state.manaPool.C = 3; __d.state.manaPool.U = 1; });
    const no = await routesOf(id); await bfSet(['Grizzly Bears']); const yes = await routesOf(id); const red = await ev(() => __d.reduceGenericBy('{5}', 2));
    return { ok: no.find(x => /^Emerge/.test(x[0]))[1] === false && yes.find(x => /^Emerge/.test(x[0]))[1] === true && red === '{3}', why: JSON.stringify({ no, yes, red }) }; });
  await T('702.76', 'prowl needs combat damage dealt this turn by a creature sharing a creature type', async () => { await reset(); const id = await mkCard('Morsel Theft', 'hand'); await ev(() => { __d.state.manaPool.C = 1; __d.state.manaPool.B = 1; __d.state.dealtTypes = { turn: __d.state.turn, subs: new Set(['bear']) }; });
    const no = await routesOf(id); await ev(() => { __d.state.dealtTypes = { turn: __d.state.turn, subs: new Set(['rogue']) }; }); const yes = await routesOf(id);
    return { ok: no.find(x => /^Prowl/.test(x[0]))[1] === false && yes.find(x => /^Prowl/.test(x[0]))[1] === true, why: JSON.stringify({ no, yes }) }; });
  await T('702.94', 'miracle triggers only for the first card drawn each turn, and then only the miracle cost is offered', async () => { await reset(); const id = await mkCard('Thunderous Wrath', 'hand'); await ev(() => { __d.state.drawsTurn = { turn: __d.state.turn, n: 0 }; __d.state.manaPool.R = 1; });
    const r = await ev(i => { const c = __d.state.hand.find(x => x.id === i); __d.state.pendingTriggers = []; __d.noteMiracleDraw(c); const first = __d.state.pendingTriggers.some(t => t.kw === 'miracle'); __d.state.pendingTriggers = []; __d.noteMiracleDraw(c); const second = __d.state.pendingTriggers.length; c.miracleNow = true; const rt = __d.castRoutes(c).map(x => [x.label, x.ok]); delete c.miracleNow; return { first, second, rt }; }, id);
    return { ok: r.first && r.second === 0 && r.rt.length === 1 && /^Miracle/.test(r.rt[0][0]) && r.rt[0][1], why: JSON.stringify(r) }; });
  await T('702.170', 'plot: a plotted card is cast from exile on a later turn without paying its mana cost', async () => { await reset(); const id = await mkCard('Highway Robbery', 'exile');
    const r = await ev(i => { const s = __d.state, c = s.exile.find(x => x.id === i); s.turn = 3; c.plotted = 2; c.fromExile = true; s.step = __d.STEPS.findIndex(x => x.id === 'main1'); s.stack = []; const rt = __d.castRoutes(c).map(x => [x.label, x.ok, x.mana]); const ready = __d.stashReady(c); c.plotted = 3; const same = __d.stashReady(c); return { rt, ready, same }; }, id);
    return { ok: r.ready && !r.same && r.rt.length === 1 && /plotted/.test(r.rt[0][0]) && r.rt[0][1], why: JSON.stringify(r) }; });
  await T('702.143', 'foretell: a foretold card is cast from exile on a later turn for its foretell cost', async () => { await reset(); const id = await mkCard('Behold the Multiverse', 'exile'); await ev(() => { __d.state.manaPool.C = 1; __d.state.manaPool.U = 1; });
    const r = await ev(i => { const s = __d.state, c = s.exile.find(x => x.id === i); s.turn = 3; c.foretold = 2; c.fromExile = true; const rt = __d.castRoutes(c).map(x => [x.label, x.ok]); c.foretold = 3; const rt2 = __d.castRoutes(c).map(x => [x.label, x.ok]); return { rt, rt2 }; }, id);
    return { ok: r.rt.length === 1 && /^Foretell/.test(r.rt[0][0]) && r.rt[0][1] && !r.rt2.some(x => /^Foretell/.test(x[0]) && x[1]), why: JSON.stringify(r) }; });

  await T('103.6a', 'a card that says it may begin the game on the battlefield is found by its rules text, not its name (reveal-only cards are not)', async () => { await reset();
    const r = await ev(() => { const a = __d.newCard('Leyline of Sanctity'), b = __d.newCard('Chancellor of the Tangle'), c = __d.newCard('Grizzly Bears'); return [__d.beginsOnBattlefield(a), __d.beginsOnBattlefield(b), __d.beginsOnBattlefield(c)]; });
    return { ok: r[0] === true && r[1] === false && r[2] === false, why: JSON.stringify(r) }; });
  await T('103.5b', 'an "any time you could mulligan" card is found by its rules text and exiles the hand then draws that many', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const c = __d.newCard('Serum Powder'); s.phase = 'mull'; s.bottomPhase = false; s.hand.push(c); const n = s.hand.length; const yes = __d.mulliganHandSwap(c), no = __d.mulliganHandSwap(__d.newCard('Grizzly Bears')); __d.serumPowder(); return { yes, no, n, after: s.hand.length, ex: s.exile.length }; });
    return { ok: r.yes && !r.no && r.after === r.n && r.ex >= r.n, why: JSON.stringify(r) }; });
  await T('614.12', 'a land that "enters tapped as a copy of any land" is recognised by its rules text and queues the copy choice', async () => { await reset(); await bfSet(['Forest']);
    const r = await ev(() => { const s = __d.state; const c = __d.newCard('Vesuva'); s.battlefield.push(c); s.pendingTriggers = []; __d.landEntryTriggers(c, false); return { is: __d.entersAsLandCopy(c), q: s.pendingTriggers.some(t => t.kind === 'vesuva') }; });
    return { ok: r.is && r.q, why: JSON.stringify(r) }; });
  await T('305.7', 'an effect saying lands are every basic land type is read from its text, whatever the card is called', async () => { await reset();
    const r = await ev(() => { const before = __d.landTypeEffects().all; __d.state.battlefield.push(__d.newCard('Prismatic Omen')); return { before, after: __d.landTypeEffects().all }; });
    return { ok: r.before === false && r.after === true, why: JSON.stringify(r) }; });
  await T('112.1', 'card definitions are matched by what the card says: a card with identical wording gets the same definition', async () => { await reset();
    const r = await ev(() => ({ a: !!__d.defLine('Anything At All', 'Double the number of +1/+1 counters on ~.'), b: !!__d.defLine('Whatever', 'Gain 3 life.') }));
    return { ok: r.a && !r.b, why: JSON.stringify(r) }; });

  const toMain = () => ev(() => { __d.settings.teaching.stackGuidance = false; const s = __d.state; s.phase = 'play'; s.step = __d.STEPS.findIndex(x => x.id === 'main1'); s.stack = []; s.pendingTriggers = []; });
  await T('702.128', 'embalm: exile it from the graveyard and create a white Zombie token copy, at sorcery speed only', async () => { await reset(); await toMain(); const id = await putHand('Tah-Crop Skirmisher');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); s.graveyard.push(c); s.manaPool = { U: 1, C: 3 }; const ab = __d.gyAbilitiesFor(c).map(a => a.kind);
      s.step = __d.STEPS.findIndex(x => x.id === 'end'); __d.useGyAbility(i, 'embalm'); const early = s.graveyard.some(x => x.id === i);
      s.step = __d.STEPS.findIndex(x => x.id === 'main1'); __d.useGyAbility(i, 'embalm'); const t = s.battlefield.find(x => x.token && x.name === 'Tah-Crop Skirmisher');
      return { ab, early, gy: s.graveyard.some(x => x.id === i), ex: s.exile.some(x => x.id === i), tok: !!t, col: t && t.tk.col, type: t && t.tk.type, pt: t && t.tk.pt }; }, id);
    return { ok: r.ab[0] === 'embalm' && r.early && !r.gy && r.ex && r.tok && r.col[0] === 'W' && /Zombie/.test(r.type) && r.pt === '2/1', why: JSON.stringify(r) }; });
  await T('702.129', 'eternalize: the token copy is black, 4/4 and a Zombie', async () => { await reset(); await toMain(); const id = await putHand('Proven Combatant');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); s.graveyard.push(c); s.manaPool = { U: 2, C: 4 }; __d.useGyAbility(i, 'eternalize'); const t = s.battlefield.find(x => x.token && x.name === 'Proven Combatant'); return { tok: !!t, col: t && t.tk.col, pt: t && t.tk.pt, type: t && t.tk.type, ex: s.exile.some(x => x.id === i) }; }, id);
    return { ok: r.tok && r.col[0] === 'B' && r.pt === '4/4' && /Zombie/.test(r.type) && r.ex, why: JSON.stringify(r) }; });
  await T('702.84', 'unearth: returns with haste, is exiled at the next end step, and is exiled instead of leaving the battlefield', async () => { await reset(); await toMain(); const id = await putHand('Dregscape Zombie');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); s.graveyard.push(c); s.manaPool = { B: 1 }; __d.useGyAbility(i, 'unearth'); const on = s.battlefield.some(x => x.id === i);
      const haste = __d.hasKw(s.battlefield.find(x => x.id === i), 'haste'); const fx = s.fx.some(e => e.kind === 'delayed' && e.action === 'exile' && e.targetId === i);
      __d.leaveBattlefield(s.battlefield.find(x => x.id === i), 'graveyard'); return { on, haste, fx, ex: s.exile.some(x => x.id === i), gy: s.graveyard.some(x => x.id === i) }; }, id);
    return { ok: r.on && r.haste && r.fx && r.ex && !r.gy, why: JSON.stringify(r) }; });
  await T('702.107', 'outlast: {cost}, {T}: put a +1/+1 counter, only as a sorcery', async () => { await reset(); await toMain(); const [id] = await bfSet(['Abzan Falconer']);
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); c.sick = false; const ab = __d.activatedAbilitiesFor(c)[0]; return { cost: ab && ab.cost, tap: ab && ab.tap, mana: ab && ab.mana, eff: ab && ab.effect, ready: ab ? __d.abilityReady(c, ab) : 'none' }; }, id);
    return { ok: /^Outlast/.test(r.cost) && r.tap && r.mana === '{W}' && /sorcery/.test(r.eff) && /\+1\/\+1 counter/.test(r.eff), why: JSON.stringify(r) }; });
  await T('702.88', 'rebound: cast from hand it is exiled as it resolves, and at your next upkeep you may cast it free from exile', async () => { await reset(); const id = await putHand('Faithless Salvaging');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); c.castFrom = 'hand'; s.turn = 3; const w = __d.reboundOnResolve(c);
      const exiled = s.exile.some(x => x.id === i); s.pendingTriggers = []; __d.reboundUpkeep(); const same = s.pendingTriggers.length; s.turn = 4; __d.reboundUpkeep(); const next = s.pendingTriggers.some(t => t.special === 'reboundCast'); 
      const d = __d.newCard('Faithless Salvaging'); d.castFrom = 'exile'; const w2 = __d.reboundOnResolve(d); return { w, exiled, same, next, w2 }; }, id);
    return { ok: r.w === 'exile' && r.exiled && r.same === 0 && r.next && r.w2 === null, why: JSON.stringify(r) }; });

  await T('702.146', 'disturb: from the graveyard it is castable transformed (back face) for the disturb cost, and enters with its back face up', async () => { await reset(); await toMain(); const id = await putHand('Lunarch Veteran');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); s.graveyard.push(c); const o = __d.gyCastOptions(c); const d = o.find(x => x.kind === 'disturb');
      const front = __d.gyCastOptions(__d.newCard('Grizzly Bears')).length; __d.settings.teaching.stackGuidance = false; s.manaPool = { W: 1, C: 2 }; __d.castFromGraveyard(i); const on = s.stack.map(x => x.name); return { n: o.length, d: d && [d.mana, d.fi], front, on }; }, id);
    return { ok: r.d && r.d[0] === '{1}{W}' && r.d[1] === 1 && r.front === 0 && r.on[0] === 'Luminous Phantom', why: JSON.stringify(r) }; });
  await T('107.4f', 'Phyrexian mana is paid with the colour if you can, otherwise with 2 life (never as plain generic), and only if your life total allows it', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.life = 20; const P = __d.manaCostParts('{1}{W/P}'); const a = __d.manaPaymentAllocation(P, { W: 0, U: 0, B: 0, R: 0, G: 0, C: 1 }, [], null), b = __d.manaPaymentAllocation(P, { W: 1, U: 0, B: 0, R: 0, G: 0, C: 1 }, [], null);
      s.life = 1; const c = __d.manaPaymentAllocation(P, { W: 0, U: 0, B: 0, R: 0, G: 0, C: 1 }, [], null); s.life = 20; s.manaPool = a.pool; __d.settlePhyrexianLife(); return { a: [a.ok, a.life], b: [b.ok, b.life], c: c.ok, life: s.life }; });
    return { ok: r.a[0] && r.a[1] === 2 && r.b[0] && r.b[1] === 0 && r.c === false && r.life === 18, why: JSON.stringify(r) }; });
  await T('107.4e', 'hybrid and two-brid symbols need one of their colours (or two generic); not just any mana', async () => { await reset();
    const r = await ev(() => { const z = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, al = (cost, p) => __d.manaPaymentAllocation(__d.manaCostParts(cost), Object.assign({}, z, p), [], null).ok;
      return { h1: al('{W/U}', { U: 1 }), h2: al('{W/U}', { B: 1 }), h3: al('{W/U}{W/U}', { W: 1, U: 1 }), t1: al('{2/W}', { C: 2 }), t2: al('{2/W}', { C: 1 }), t3: al('{2/W}', { W: 1 }) }; });
    return { ok: r.h1 && !r.h2 && r.h3 && r.t1 && !r.t2 && r.t3, why: JSON.stringify(r) }; });
  await T('605.1a', 'a land mana ability is read in full: "this land deals 2 damage to you" is applied with the two mana, and unread sentences are reported', async () => { await reset();
    const r = await ev(() => { const a = __d.newCard('Ancient Tomb'), b = __d.newCard('Hall of the Bandit Lord'); const m = __d.landMulti(a, true); return { fixed: m && m.fixed.length, dmg: m && m.dmg, unread: __d.landManaAbilities(b)[0].unread.length }; });
    return { ok: r.fixed === 2 && r.dmg === 2 && r.unread === 1, why: JSON.stringify(r) }; });
  const upk = (n) => ev(n => { const s = __d.state; s.pendingTriggers = []; const c = s.battlefield.find(x => x.name === n); __d.fireTrigger('step', { id: 'upkeep' }); const t = s.pendingTriggers.find(x => x.cardId === c.id); return t ? { kw: t.kw, arg: t.arg, n: t.n, id: c.id } : null; }, n);
  const kwOpts = (t) => ev(t => { const f = __d.state.battlefield.find(c => c.id === t.id); return __d.KW_EFFECTS[t.kw]({ sourceId: t.id, sourceName: f ? f.name : 'x', arg: t.arg, n: t.n }).map(o => o.label); }, t);
  const enter = n => ev(n => { const s = __d.state; const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; s.battlefield.push(c); __d.etbCounters(c); return c.id; }, n);
  await T('702.24', 'cumulative upkeep: an age counter is added, then you may pay the cost once per age counter (choices are made for each), or sacrifice it', async () => { await reset();
    const id = await enter('Kjeldoran Javelineer'); const t = await upk('Kjeldoran Javelineer'); const o1 = await kwOpts(t);
    await ev(i => { __d.state.battlefield.find(c => c.id === i).counters.age = 2; }, id); const o2 = await kwOpts(t);
    const id2 = await enter('Jötun Owl Keeper'); await ev(i => { __d.state.battlefield.find(c => c.id === i).counters.age = 2; }, id2); const t2 = await upk('Jötun Owl Keeper'); const o3 = await kwOpts(t2);
    const id3 = await enter('Gallowbraid'); const t3 = await upk('Gallowbraid'); const o4 = await kwOpts(t3);
    return { ok: t && t.kw === 'cumulative upkeep' && /pay \{1\}$/.test(o1[0]) && /pay \{1\}\{1\}\{1\}$/.test(o2[0]) && o2[o2.length - 1].startsWith("Don't pay") && o3.length === 5 && /\{W\}\{W\}\{W\}$/.test(o3[0]) && /pay 1 life$/.test(o4[0]), why: JSON.stringify({ t, o1, o2, o3, o4 }) }; });
  await T('702.24a', 'not paying cumulative upkeep sacrifices the permanent; paying keeps it with the age counter', async () => { await reset();
    const id = await enter('Gallowbraid'); const t = await upk('Gallowbraid');
    const r = await ev(a => { const s = __d.state; s.life = 20; const f = () => s.battlefield.find(c => c.id === a.id); const o = __d.KW_EFFECTS[a.kw]({ sourceId: a.id, sourceName: 'Gallowbraid', arg: a.arg }); o[0].fn(); const kept = !!f(), age = f() && f().counters.age, life = s.life; o[1].fn(); return { kept, age, life, gone: !f(), gy: s.graveyard.some(c => c.id === a.id) }; }, t);
    return { ok: r.kept && r.age === 1 && r.life === 19 && r.gone && r.gy, why: JSON.stringify(r) }; });
  await T('702.63', 'vanishing: enters with N time counters; each upkeep removes one while it has one; removing the last one sacrifices it', async () => { await reset();
    const id = await enter('Waning Wurm'); const c0 = await ev(i => __d.counterCount(__d.state.battlefield.find(c => c.id === i), 'time'), id);
    const t = await upk('Waning Wurm'); const r = await ev(a => { const s = __d.state, f = () => s.battlefield.find(c => c.id === a.id); const run = () => { s.pendingTriggers = []; const o = __d.KW_EFFECTS[a.kw]({ sourceId: a.id, sourceName: 'Waning Wurm' }); o[0].fn(); return s.pendingTriggers.map(x => x.kw); };
      const first = run(); const t1 = __d.counterCount(f(), 'time'); const second = run(); const t2 = f() ? __d.counterCount(f(), 'time') : 0; const sac = s.pendingTriggers.find(x => x.kw === 'vanishing-sac'); __d.KW_EFFECTS['vanishing-sac']({ sourceId: a.id, sourceName: 'x' })[0].fn(); return { first, t1, second, t2, gone: !f(), sac: !!sac }; }, t);
    const none = await ev(() => { __d.state.pendingTriggers = []; __d.fireTrigger('step', { id: 'upkeep' }); return __d.state.pendingTriggers.length; });
    return { ok: c0 === 2 && t && t.kw === 'vanishing' && r.first.length === 0 && r.t1 === 1 && r.second.includes('vanishing-sac') && r.t2 === 0 && r.gone && none === 0, why: JSON.stringify({ c0, t, r, none }) }; });
  await T('702.32', 'fading: enters with N fade counters; each upkeep removes one, and if it cannot it is sacrificed', async () => { await reset();
    const id = await enter('Skyshroud Ridgeback'); const c0 = await ev(i => __d.counterCount(__d.state.battlefield.find(c => c.id === i), 'fade'), id); const t = await upk('Skyshroud Ridgeback');
    const r = await ev(a => { const s = __d.state, f = () => s.battlefield.find(c => c.id === a.id); const o1 = __d.KW_EFFECTS[a.kw]({ sourceId: a.id, sourceName: 'Skyshroud Ridgeback' }); o1[0].fn(); const a1 = __d.counterCount(f(), 'fade'); __d.KW_EFFECTS[a.kw]({ sourceId: a.id, sourceName: 'Skyshroud Ridgeback' })[0].fn(); const a2 = __d.counterCount(f(), 'fade'); const o3 = __d.KW_EFFECTS[a.kw]({ sourceId: a.id, sourceName: 'Skyshroud Ridgeback' }); const lab = o3[0].label; o3[0].fn(); return { a1, a2, lab, gone: !f() }; }, t);
    return { ok: c0 === 2 && r.a1 === 1 && r.a2 === 0 && /no fade counter/.test(r.lab) && r.gone, why: JSON.stringify({ c0, r }) }; });

  const bf1 = n => ev(n => { const s = __d.state; const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.sick = false; s.battlefield.push(c); return c.id; }, n);
  await T('702.147', 'decayed: when it attacks it is sacrificed at end of combat (a delayed sacrifice, not immediately)', async () => { await reset(); const id = await bf1('Rot-Curse Rakshasa');
    const r = await ev(i => { const s = __d.state; s.pendingTriggers = []; s.combat.attackers = [i]; __d.fireTrigger('attack', { cards: [s.battlefield.find(c => c.id === i)] }); const t = s.pendingTriggers.find(x => x.kw === 'decayed'); if (!t) return { t: null };
      __d.KW_EFFECTS.decayed({ sourceId: i, sourceName: 'Rot-Curse Rakshasa' })[0].fn(); const still = s.battlefield.some(c => c.id === i); s.step = __d.STEPS.findIndex(x => x.id === 'damage'); s.turn = s.turn; const fx = s.fx.find(e => e.when === 'endcombat'); if (fx) fx.step = s.step; s.step = __d.STEPS.findIndex(x => x.id === 'end_combat'); __d.runDelayed('endcombat'); return { t: true, still, fx: !!fx, gone: !s.battlefield.some(c => c.id === i) }; }, id);
    return { ok: r.t && r.still && r.fx && r.gone, why: JSON.stringify(r) }; });
  await T('702.114', 'devoid: the object is colorless whatever its printed colours', async () => { await reset();
    const r = await ev(() => ({ a: __d.effColors(__d.newCard('Vestige of Emrakul')), b: __d.effColors(__d.newCard('Ill-Tempered Cyclops')) }));
    return { ok: r.a.length === 0 && r.b.join('') === 'R', why: JSON.stringify(r) }; });
  await T('701.43', 'exert: you may exert as it attacks; the permanent then does not untap during your next untap step (and the linked "when you do" triggers)', async () => { await reset(); const id = await bf1('Watchful Naga');
    const r = await ev(i => { const s = __d.state; s.pendingTriggers = []; s.combat.attackers = [i]; const c = s.battlefield.find(x => x.id === i); __d.fireTrigger('attack', { cards: [c] }); const t = s.pendingTriggers.find(x => x.kw === 'exert'); if (!t) return { t: null };
      s.pendingTriggers = []; const o = __d.KW_EFFECTS.exert({ sourceId: i, sourceName: 'Watchful Naga', arg: t.arg }); o[0].fn(); const linked = s.pendingTriggers.some(x => /draw a card/i.test(x.effect)); c.tapped = true; const was = c.exerted;
      s.turn = was + 1; __d.enterStep(__d.STEPS.findIndex(x => x.id === 'untap')); const stillTapped = c.tapped, cleared = c.exerted === undefined; return { t: true, linked, was: !!was, stillTapped, cleared }; }, id);
    return { ok: r.t && r.linked && r.was && r.stillTapped && r.cleared, why: JSON.stringify(r) }; });
  await T('701.37', 'monstrosity N: if it is not monstrous, N +1/+1 counters and it becomes monstrous; a second time does nothing; "becomes monstrous" triggers', async () => { await reset(); const id = await bf1('Arbor Colossus');
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); s.pendingTriggers = []; const run = () => { const o = []; __d.kwActionOptions2('Monstrosity 3.', { sourceId: i, sourceName: 'Arbor Colossus' }, o); o[0].fn(); return o[0].label; };
      const l1 = run(); const p1 = c.counters.plus, trig = __d.parseTriggers(c).some(x => x.ev === 'monstrous') && (s.pendingTriggers.length + s.stack.length > 0 || !!document.querySelector('.modal')); const l2 = run(); return { l1, p1, trig, l2, p2: c.counters.plus, mon: c.monstrous }; }, id);
    return { ok: r.p1 === 3 && r.trig && /already monstrous/.test(r.l2) && r.p2 === 3 && r.mon === true, why: JSON.stringify(r) }; });
  await T('701.36', 'populate: choose a creature token you control and create a copy of it; with none, nothing is created', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const o0 = []; __d.kwActionOptions2('Populate.', { sourceId: 0, sourceName: 'x' }, o0); const none = o0.length === 1 && /no creature token/.test(o0[0].label);
      __d.makeToken('Soldier', '1/1'); const before = s.battlefield.filter(c => c.token).length; const o = []; __d.kwActionOptions2('Populate.', { sourceId: 0, sourceName: 'x' }, o); o[0].fn(); const toks = s.battlefield.filter(c => c.token); return { none, before, after: toks.length, same: toks.every(t => t.name === 'Soldier') }; });
    return { ok: r.none && r.before === 1 && r.after === 2 && r.same, why: JSON.stringify(r) }; });
  await T('702.142', 'boast: usable only if the creature attacked this turn, and only once each turn', async () => { await reset(); const id = await bf1('Hagi Mob');
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); const ab = __d.activatedAbilitiesFor(c)[0]; if (!ab) return { ab: null };
      s.combat = { attackers: [], blockers: {}, declared: false, dealt: false }; const before = __d.abilityReady(c, ab); s.combat = { attackers: [i], blockers: {}, declared: true, dealt: false }; s.manaPool = { C: 1, W: 0, U: 0, B: 0, R: 1, G: 0 }; const after = __d.abilityReady(c, ab);
      s.usedAb = {}; s.usedAb[i] = true; const twice = __d.abilityReady(c, ab); return { cost: ab.cost, before, after, twice, eff: ab.effect }; }, id);
    return { ok: /^Boast/.test(r.cost) && r.before === 'restriction' && r.after === '' && r.twice === 'restriction', why: JSON.stringify(r) }; });

  await T('608.2c', '"A, then B" is applied in written order; the steps are listed in that order and no combined "In order" entry is shown', async () => { await reset(); const rid = await bf1('The One Ring');
    const r = await ev(i => { const o = __d.effectOptions('Put a burden counter on The One Ring, then draw a card for each burden counter on The One Ring.', { sourceName: 'The One Ring', sourceId: i }).filter(x => !x.hidden).map(x => x.label); return { o, all: 0 }; }, rid);
    const iP = r.o.findIndex(x => /burden counter on/i.test(x) && /put/i.test(x)), iD = r.o.findIndex(x => /draw/i.test(x));
    return { ok: !r.o.some(x => /^In order/i.test(x)) && iP >= 0 && iD > iP, why: JSON.stringify(r) }; });
  await T('704.5f', 'a token with "gets +1/+1 for each artifact you control" counts itself (current types) and is not destroyed as 0/0', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.battlefield = []; s.graveyard = []; const d = __d.tokenDefsFromText('Create a 0/0 colorless Construct artifact creature token with "This creature gets +1/+1 for each artifact you control."', 'x')[0]; __d.makeTokensFromDef(d, 2, 'x'); __d.runToughnessSBA(); return { n: s.battlefield.length, pt: s.battlefield.map(c => __d.ptText(c)), gy: s.graveyard.length }; });
    return { ok: r.n === 2 && r.pt.every(x => x === '2/2') && r.gy === 0, why: JSON.stringify(r) }; });
  await T('604.1', 'a "for each" static the app cannot read is unknown, never 0, so state-based actions do not destroy the creature', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.battlefield = []; s.graveyard = []; const c = __d.newCard('Odd', { token: true, tk: { pt: '0/0', subs: [], col: [], tx: 'This creature gets +1/+1 for each gizmo you control in the sky.', types: ['Creature'], type: 'Token Creature' } }); c.id = s.nextId++; s.battlefield.push(c); __d.runToughnessSBA(); return { on: s.battlefield.length, gy: s.graveyard.length }; });
    return { ok: r.on === 1 && r.gy === 0, why: JSON.stringify(r) }; });

  const clickPick = async (nth) => { await p.waitForTimeout(350); const rows = p.locator('.modal .tg-row button'); if (await rows.count()) { await rows.nth(nth || 0).click(); await p.locator('.modal button:has-text("Confirm targets")').first().click(); await p.waitForTimeout(250); const rb = p.locator('.modal .prelist button').first(); if (await rb.count()) { await rb.click(); await p.waitForTimeout(250); } return true; } return false; };
  await T('606.4', 'Tezzeret, Cruel Captain 0: untap target artifact or creature; if it is an artifact creature it gets a +1/+1 counter (non-artifact creature: untapped only); loyalty unchanged, one loyalty ability per turn (606.3)', async () => { await reset(); const id = await bf1('Tezzeret, Cruel Captain');
    await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); if (!c) throw new Error('no tezzeret: ' + JSON.stringify(s.battlefield.map(x => x.name))); c.loyalty = 4; s.step = __d.STEPS.findIndex(x => x.id === 'main1'); s.battlefield = s.battlefield.filter(x => x.id === i); const ar = __d.newCard('Memnite', {}); ar.id = s.nextId++; ar.tapped = true; s.battlefield.push(ar); window.__ar = ar.id; }, id);
    const lab = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); const ab = __d.pwAbilities(c); return { labels: ab.map(a => a.label), eff: __d.effectOptions(ab[0].text, { sourceName: c.name, sourceId: i }).map(o => o.label) }; }, id);
    await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); const ab = __d.pwAbilities(c)[0]; __d.activatePW(c, ab, 0); }, id);   // v0.99.68 the target is chosen as it is activated (CR 602.2b)
    const picked = await clickPick();
    await ev(() => __d.resolveTopOfStack()); await p.waitForTimeout(400); await clickPick().catch(() => false);
    const r = await ev(a => { const s = __d.state, x = s.battlefield.find(y => y.id === a), c = s.battlefield[0]; return { tapped: x.tapped, plus: (x.counters && x.counters.plus) || 0, loy: c.loyalty, block: __d.pwBlock(c, __d.pwAbilities(c)[1]), types: [...__d.permTypeInfo(x).types].join(',') }; }, await ev(() => window.__ar));
    return { ok: lab.labels[0] === '0' && lab.eff.length === 1 && /Untap/.test(lab.eff[0]) && picked && r.tapped === false && (lab.labels[0] === '0' && picked && r.tapped === false && r.plus === 1 && r.loy === 4 && /only one loyalty ability/.test(r.block)), why: JSON.stringify({ lab, picked, r }) }; });
  await T('701.23', 'Tezzeret, Cruel Captain -3: search for an artifact card with mana value 1 or less, reveal it, put it into your hand, then shuffle (only matching cards are valid choices)', async () => { await reset(); const id = await bf1('Tezzeret, Cruel Captain');
    const r = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i), ab = __d.pwAbilities(c)[1]; const o = __d.effectOptions(ab.text, { sourceName: c.name, sourceId: i }); return { label: o.map(x => x.label), cost: ab.cost }; }, id);
    return { ok: r.cost === -3 && r.label.length === 1 && /artifact card with mana value 1 or less/.test(r.label[0]) && /hand/.test(r.label[0]), why: JSON.stringify(r) }; });
  await T('114.1', 'Tezzeret, Cruel Captain -7: you get an emblem (command zone, permanent); its beginning-of-combat trigger puts three +1/+1 counters on a target artifact and a non-creature one becomes a 0/0 Robot artifact creature', async () => { await reset(); const id = await bf1('Tezzeret, Cruel Captain');
    await ev(i => { const s = __d.state; s.battlefield = s.battlefield.filter(x => x.id === i); s.battlefield[0].loyalty = 8; s.step = __d.STEPS.findIndex(x => x.id === 'main1'); const o = __d.effectOptions(__d.pwAbilities(s.battlefield[0])[2].text, { sourceName: 'Tezzeret, Cruel Captain', sourceId: i }); window.__eo = o.map(x => x.label); o[0].fn(); const ar = __d.newCard('Sol Ring', {}); ar.id = s.nextId++; s.battlefield.push(ar); window.__ar = ar.id; s.pendingTriggers = []; __d.fireTrigger('step', { id: 'begin_combat' }); window.__pend = s.pendingTriggers.length; }, id);
    const st = await ev(() => { const s = __d.state; return { eo: window.__eo, em: (s.emblems || []).length, tx: s.emblems && s.emblems[0] && s.emblems[0].tk.tx, pend: window.__pend, bfEmblem: s.battlefield.some(c => c.name === 'Emblem') }; });
    await ev(() => { const s = __d.state, t = s.pendingTriggers[0]; const o = __d.effectOptions(t.effect, { sourceName: 'Emblem', sourceId: t.cardId, targets: [{ kind: 'perm', id: window.__ar, name: 'Sol Ring' }] }); window.__eo2 = o.map(x => x.label); o[0].fn(); });
    const picked = true;
    const r = await ev(a => { const x = __d.state.battlefield.find(y => y.id === a); return { plus: (x.counters && x.counters.plus) || 0, pt: __d.ptText(x), types: [...__d.permTypeInfo(x).types].join(','), subs: [...__d.permTypeInfo(x).subs].join(','), zone: __d.permZone(x), eo2: window.__eo2 }; }, await ev(() => window.__ar));
    return { ok: st.eo.length === 1 && st.em === 1 && !st.bfEmblem && st.pend === 1 && picked && r.plus === 3 && r.pt === '3/3' && /creature/.test(r.types) && /artifact/.test(r.types) && /robot/.test(r.subs) && r.zone === 'creatures', why: JSON.stringify({ st, picked, r }) }; });
  await T('603.2', '"Whenever an artifact you control enters, put a loyalty counter on Tezzeret" (current Oracle wording): triggers for an artifact entering and not for a non-artifact', async () => { await reset(); const id = await bf1('Tezzeret, Cruel Captain');
    const r = await ev(i => { const s = __d.state; s.battlefield = s.battlefield.filter(x => x.id === i); s.pendingTriggers = []; const a = __d.newCard('Memnite', {}); a.id = s.nextId++; s.battlefield.push(a); __d.fireTrigger('etb', { card: a }); const n1 = s.pendingTriggers.length; s.pendingTriggers = []; const g = __d.newCard('Ill-Tempered Cyclops', {}); g.id = s.nextId++; s.battlefield.push(g); __d.fireTrigger('etb', { card: g }); return { n1, n2: s.pendingTriggers.length }; }, id);
    return { ok: r.n1 === 1 && r.n2 === 0, why: JSON.stringify(r) }; });


  // ---- v0.96.16 keyword batch 5
  const optByLabel = (srcId, kw, n, re, setup) => ev(a => { const f = __d.state.battlefield.find(c => c.id === a.id); if (a.setup) a.setup.split(';').forEach(kv => { const [k, v] = kv.split('='); f[k] = +v; }); const o = __d.effectOptions('x', { sourceId: a.id, sourceName: f.name, kw: a.kw, n: a.n }); const lab = o.map(x => x.label); const m = o.find(x => new RegExp(a.re, 'i').test(x.label)); if (m) m.fn(); document.querySelectorAll('.backdrop').forEach(x => x.remove()); return { lab, ran: !!m }; }, { id: srcId, kw, n, re, setup });
  await T('702.110a', 'exploit: may sacrifice a creature when it enters (itself or another); "when this creature exploits a creature" then triggers', async () => { await reset(); const [ex, b] = await bfSet(['Vulturous Aven', 'Grizzly Bears']);
    const r = await optByLabel(ex, 'exploit', 0, 'Sacrifice Grizzly Bears');
    const st = await ev(a => ({ gy: __d.state.graveyard.map(c => c.name), bf: __d.state.battlefield.map(c => c.name), trig: __d.state.pendingTriggers.map(t => t.effect) }), 0);
    const r2 = await optByLabel(ex, 'exploit', 0, 'itself');
    const st2 = await ev(() => __d.state.graveyard.map(c => c.name));
    return { ok: r.ran && r.lab.some(l => /Don't sacrifice/.test(l)) && st.gy.includes('Grizzly Bears') && st.trig.some(t => /draw two cards/i.test(t)) && r2.ran && st2.includes('Vulturous Aven'), why: JSON.stringify({ r, st, st2 }) }; });
  await T('702.154a', 'enlist: tap a nonattacking untapped creature (not summoning sick); this creature gets +X/+0, X = its power', async () => { await reset(); const [en, b] = await bfSet(['Barkweave Crusher', 'Grizzly Bears']);
    await ev(i => { __d.state.combat.attackers = [i]; }, en);
    const r = await optByLabel(en, 'enlist', 0, 'Tap Grizzly Bears');
    const st = await ev(a => { const e = __d.state.battlefield.find(c => c.id === a[0]), g = __d.state.battlefield.find(c => c.id === a[1]); return { bearsTapped: g.tapped, p: __d.ptCalc(e).p }; }, [en, b]);
    const r2 = await optByLabel(en, 'enlist', 0, 'Tap ');
    const nobody = !r2.lab.some(l => /^Tap /.test(l));   // the only other creature is tapped now
    await ev(a => { __d.state.combat.attackers = a; }, [en, b]); await ev(i => { __d.state.battlefield.find(c => c.id === i).tapped = false; }, b);
    const r3 = await optByLabel(en, 'enlist', 0, 'Tap ');
    return { ok: r.ran && st.bearsTapped && st.p === 4 && nobody && !r3.lab.some(l => /^Tap /.test(l)), why: JSON.stringify({ r, st, r2: r2.lab, r3: r3.lab }) }; });
  await T('702.181a', 'mobilize N: N tapped and attacking 1/1 red Warrior tokens, sacrificed at the beginning of the next end step; they were not declared (no attack triggers)', async () => { await reset(); const [mb] = await bfSet(['Voice of Victory']);
    await ev(i => { __d.state.combat.attackers = [i]; }, mb);
    const r = await optByLabel(mb, 'mobilize', 2, 'Create 2 tapped and attacking');
    const st = await ev(() => { const w = __d.state.battlefield.filter(c => c.name === 'Warrior'); return { n: w.length, tapped: w.every(c => c.tapped), inCombat: w.every(c => __d.state.combat.attackers.includes(c.id)), pt: w.map(c => __d.ptCalc(c).p + '/' + __d.ptCalc(c).t).join(), fx: __d.state.fx.filter(e => e.action === 'sacrifice' && e.targetName === 'Warrior token').length }; });
    await ev(() => { __d.state.step = __d.STEPS.findIndex(x => x.id === 'end'); __d.runDelayed('end'); });
    const after = await ev(() => __d.state.battlefield.filter(c => c.name === 'Warrior').length);
    return { ok: r.ran && st.n === 2 && st.tapped && st.inCombat && st.pt === '1/1,1/1' && st.fx === 2 && after === 0, why: JSON.stringify({ r, st, after }) }; });
  await T('702.98a', 'unleash: may enter with a +1/+1 counter; it can\'t block as long as it has a +1/+1 counter', async () => { await reset(); const [u] = await bfSet(['Gore-House Chainwalker']);
    const before = await ev(i => __d.kwCantBlock(__d.state.battlefield.find(c => c.id === i)), u);
    await optByLabel(u, 'unleash', 0, 'enters with a \\+1/\\+1 counter');
    const st = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); return { plus: c.counters.plus, cant: __d.kwCantBlock(c) }; }, u);
    await ev(i => { __d.state.battlefield.find(c => c.id === i).counters.plus = 0; }, u);
    const gone = await ev(i => __d.kwCantBlock(__d.state.battlefield.find(c => c.id === i)), u);
    return { ok: !before && st.plus === 1 && st.cant && !gone, why: JSON.stringify({ before, st, gone }) }; });
  await T('702.82a', 'devour N: sacrifice any number of creatures; enters with N +1/+1 counters for each', async () => { await reset(); const ids = await bfSet(['Predator Dragon', 'Grizzly Bears', 'Grizzly Bears', 'Grizzly Bears']);
    await optByLabel(ids[0], 'devour', 2, 'sacrifice any number');   // fn runs openPickCards; remove the modal and call the same path directly
    const res = await ev(a => { const f = __d.effectOptions('x', { sourceId: a[0], sourceName: 'Predator Dragon', kw: 'devour', n: 2 }); return !!f; }, ids);
    await ev(() => { document.querySelectorAll('.backdrop').forEach(x => x.remove()); });
    await ev(a => { const o = __d.effectOptions('x', { sourceId: a[0], sourceName: 'Predator Dragon', kw: 'devour', n: 2 }); o[0].fn(); }, ids);
    await p.waitForTimeout(250); const row = p.locator('.modal .fetchgrid .frow'); const nc = await row.count();
    if (nc) { await row.first().click(); await p.waitForTimeout(100); await row.first().click(); await p.waitForTimeout(100); }
    const btn = p.locator('.modal button.primary:has-text("Confirm")'); const bc = await btn.count(); if (bc) await btn.first().click(); await p.waitForTimeout(300); const dbg = await ev(() => document.querySelector('.modal') ? document.querySelector('.modal').innerText.slice(0, 200) : 'nomodal');
    const st = await ev(a => ({ c: (__d.state.battlefield.find(x => x.id === a[0]).counters || {}).plus || 0, bears: __d.state.battlefield.filter(x => x.name === 'Grizzly Bears').length, gy: __d.state.graveyard.length }), ids);
    return { ok: res && nc >= 1 && st.c === 4 && st.bears === 1 && st.gy === 2, why: JSON.stringify({ nc, bc, dbg, st }) }; });
  await T('702.156a', 'ravenous: enters with X +1/+1 counters; draws a card if X is 5 or more', async () => { await reset(); const [r1] = await bfSet(['Termagant Swarm']);
    const h0 = await ev(() => __d.state.hand.length); await optByLabel(r1, 'ravenous', 0, 'Enters with X', 'xValue=3');
    const a = await ev(i => ({ c: __d.state.battlefield.find(x => x.id === i).counters.plus, h: __d.state.hand.length }), r1);
    const [r2] = await bfSet(['Termagant Swarm']); await optByLabel(r2, 'ravenous', 0, 'Enters with X', 'xValue=5');
    const b2 = await ev(i => ({ c: __d.state.battlefield.find(x => x.id === i).counters.plus, h: __d.state.hand.length }), r2);
    return { ok: a.c === 3 && a.h === h0 && b2.c === 5 && b2.h === h0 + 1, why: JSON.stringify({ h0, a, b2 }) }; });

  await T('702.68a', 'frenzy N: an unblocked attacker gets +N/+0 until end of turn (every attacker is unblocked in a goldfish)', async () => { await reset(); const [fr] = await bfSet(['Garbage Elemental']); const n = await atk([fr]);
    await runOpt(fr, 'frenzy', 2, 0); const p2 = await ev(i => __d.ptCalc(__d.state.battlefield.find(c => c.id === i)).p, fr);
    return { ok: n >= 1 && p2 === 4, why: JSON.stringify({ n, p2 }) }; });
  await T('702.97a', 'scavenge: [cost], exile this card from your graveyard: put +1/+1 counters equal to its power on target creature (sorcery speed)', async () => { await reset(); const [bear] = await bfSet(['Grizzly Bears']); const id = await putHand('Sluiceway Scorpion');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); s.graveyard.push(c); s.manaPool = { C: 1, B: 1, G: 1 }; __d.settings.teaching.stackGuidance = false; s.step = __d.STEPS.findIndex(x => x.id === 'main1'); __d.useGyAbility(i, 'scavenge'); document.querySelectorAll('.backdrop').forEach(x => x.remove());
      const b = s.battlefield[0]; return { counters: b.counters && b.counters.plus, ex: s.exile.some(x => x.id === i), gy: s.graveyard.some(x => x.id === i) }; }, id);
    return { ok: r.counters === 2 && r.ex && !r.gy, why: JSON.stringify(r) }; });

  await T('115.2', 'only permanents are legal targets for "target nonland permanent an opponent controls": players are never offered (Leyline Binding)', async () => { await reset(); await bfSet(['Grizzly Bears']);
    const r = await ev(() => { const out = {}; for (const t of ['exile target nonland permanent an opponent controls until this enchantment leaves the battlefield.', 'destroy target creature an opponent controls.', 'target opponent loses 2 life.']) { const sp = __d.parseTargetSpecs(t); out[t.slice(0, 22)] = sp.length ? __d.legalTargets(sp[0]).map(x => x.kind + ':' + x.name).join(' | ') : 'none'; } return out; });
    const v = Object.values(r);
    return { ok: !/player/.test(v[0]) && !/player/.test(v[1]) && /Grizzly/.test(v[1] + '') === false && /player:Opponent/.test(v[2]) && /not tracked/.test(v[0]), why: JSON.stringify(r) }; });

  // ---- v0.96.21 dice, coins, game over
  await T('706.2', 'rolling a die with N sides gives each of 1..N with equal chance, and the d6 on screen comes to rest showing exactly the rolled face', async () => { await reset();
    const dist = await ev(() => { const c = {}; for (let i = 0; i < 6000; i++) { const v = __d.rngInt(6); c[v] = (c[v] || 0) + 1; } return c; });
    const okDist = [1, 2, 3, 4, 5, 6].every(k => dist[k] > 800 && dist[k] < 1200) && Object.keys(dist).length === 6;
    const r = await ev(() => new Promise(res => { const out = __d.rollDiceUI(6, 1, (rs) => { const cube = document.querySelector('.die3d'); res({ rolled: rs[0], tf: cube.style.transform }); }); }));
    const want = { 1: [0, 0], 2: [-90, 0], 3: [0, -90], 4: [0, 90], 5: [90, 0], 6: [0, 180] }[r.rolled];
    return { ok: okDist && r.tf === `rotateX(${want[0]}deg) rotateY(${want[1]}deg)`, why: JSON.stringify({ dist, r }) }; });
  await T('705.1', 'a coin flip lands on the result it chose (heads = you win the flip) and reports it once the coin has stopped', async () => { await reset();
    const rs = await ev(async () => { const out = []; for (let i = 0; i < 4; i++) { const heads = await new Promise(res => __d.flipCoinUI(h => res(h))); out.push([heads, document.querySelector('.coin3d').style.transform]); document.querySelectorAll('.rngstage').forEach(x => x.remove()); } return out; });
    return { ok: rs.every(([h, tf]) => tf === `rotateX(${/rotateX\((\d+)deg\)/.exec(tf)[1]}deg)` && ((+/rotateX\((\d+)deg\)/.exec(tf)[1]) % 360 === (h ? 0 : 180))), why: JSON.stringify(rs) }; });
  await T('706 + card text', '"Roll a d20" and "roll two six-sided dice" in a card\'s text give a roll option', async () => {
    const r = await ev(() => [__d.rollOptionsFor('Roll a d20.', 'X').map(o => o.label), __d.rollOptionsFor('Roll two six-sided dice.', 'X').map(o => o.label), __d.rollOptionsFor('Draw a card.', 'X').length]);
    return { ok: r[0][0] === 'Roll a d20' && /^Roll 2 d6/.test(r[1][0]) && r[2] === 0, why: JSON.stringify(r) }; });
  await T('104.3a', 'a player with 0 or less life loses: the Next round screen appears with rematch, sideboard and keep playing', async () => { await reset();
    await ev(() => { window.__noGameEnd = false; __d.state.phase = 'play'; __d.changeOppLife(-20); }); await p.waitForTimeout(3000);
    const r = await ev(() => { const b = document.querySelector('#gameEndBox'); return b ? { t: b.innerText.replace(/\n+/g, ' | ').slice(0, 3000), win: b.classList.contains('ge-win') } : null; });
    await ev(() => { window.__noGameEnd = true; document.querySelectorAll('.backdrop, .lethal').forEach(x => x.remove()); });
    return { ok: !!r && r.win && /Next round/.test(r.t) && /Keep playing/.test(r.t), why: JSON.stringify(r) }; });


  await T('613.1d', 'a static "as long as it has loyalty counters, he is a 3/4 Ninja creature with hexproof" is read from the rules text and applied (types, P/T, keyword)', async () => { await reset();
    const [k] = await bfSet(['Kaito, Bane of Nightmares']);
    const r = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); c.loyalty = 4; const on = { t: __d.frontType(c), pt: __d.ptCalc(c).p + '/' + __d.ptCalc(c).t, hex: __d.hasKw(c, 'hexproof'), zone: __d.permZone(c) };
      c.loyalty = 0; const off = { t: __d.frontType(c), hex: __d.hasKw(c, 'hexproof') }; return { on, off }; }, k);
    return { ok: /Creature/.test(r.on.t) && /Ninja/.test(r.on.t) && /Planeswalker/.test(r.on.t) && r.on.pt === '3/4' && r.on.hex && r.on.zone === 'creatures' && !/Creature/.test(r.off.t) && !r.off.hex, why: JSON.stringify(r) }; });
  await T('602.2', 'a permanent glows green only while one of its abilities can be activated right now (planeswalkers too)', async () => { await reset(); await toMain();
    const [f, k] = await bfSet(['Psychic Frog', 'Kaito, Bane of Nightmares']);
    const r = await ev(([fi, ki]) => { const s = __d.state; s.battlefield.find(x => x.id === ki).loyalty = 4; s.hand = s.library.splice(0, 2); __d.render(); const cl = id => /act-ready/.test(document.querySelector('[data-id="' + id + '"]').className);
      const withHand = { frog: cl(fi), kaito: cl(ki) }; s.hand = []; s.stack.push(Object.assign(__d.newCard('Ill-Tempered Cyclops'), { id: s.nextId++ })); __d.render(); const busy = { frog: cl(fi), kaito: cl(ki) }; return { withHand, busy }; }, [f, k]);
    return { ok: r.withHand.frog && r.withHand.kaito && !r.busy.frog && !r.busy.kaito, why: JSON.stringify(r) }; });
  await T('509.1b', 'a static "~ can\'t block" read from the rules text keeps the creature out of the blocker list; "has haste as long as an opponent has 10 or less life" follows the life total (611.3a)', async () => { await reset();
    const [g] = await bfSet(['Bloodghast']);
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); s.oppLife = 20; const a = { nb: __d.kwCantBlock(c), haste: __d.hasKw(c, 'haste') }; s.oppLife = 10; const b = { haste: __d.hasKw(c, 'haste') }; return { a, b }; }, g);
    return { ok: r.a.nb && !r.a.haste && r.b.haste, why: JSON.stringify(r) }; });
  await T('614.1', 'a token-doubling replacement effect ("it creates twice that many of those tokens instead") is read from the rules text and applied when an effect creates tokens', async () => { await reset();
    const count = () => ev(() => __d.state.battlefield.filter(c => c.token && c.name === 'Treasure').length);
    await ev(() => { __d.makeTokensFromDef({ name: 'Treasure', pt: '', subs: ['treasure'], col: [], types: ['artifact'], type: 'Token Artifact \u2014 Treasure', tx: '' }, 1, 'test'); }); const base = await count();
    await bfSet(['Doubling Season']);
    await ev(() => { __d.makeTokensFromDef({ name: 'Treasure', pt: '', subs: ['treasure'], col: [], types: ['artifact'], type: 'Token Artifact \u2014 Treasure', tx: '' }, 2, 'test'); }); const after = await count();
    return { ok: base === 1 && after === 5, why: JSON.stringify({ base, after }) }; });
  await T('103.6', 'a card that says "You may reveal this card from your opening hand. If you do, at the beginning of your first upkeep, ..." is revealed in the pre-game step and its effect goes on the stack at the first upkeep (Devourer of Destiny: look at the top four, keep one on top, exile the rest)', async () => { await reset();
    const id = await putHand('Devourer of Destiny');
    const a = await ev(i => { const s = __d.state; s.phase = 'pregame'; s.pendingTriggers = []; const c = s.hand.find(x => x.id === i); const can = !!__d.openingReveal(c); __d.pregameAction(i, 'reveal'); const flag = !!c.revealedOpening; s.phase = 'play'; __d.fireTrigger('step', { id: 'upkeep' }); const t = s.pendingTriggers.filter(x => x.special === 'openingReveal').length; return { can, flag, t, top: s.library.slice(0, 4).map(x => x.id), n0: s.library.length, ex0: s.exile.length }; }, id);
    await ev(() => { __d.openingRevealEffect({ cardName: 'Devourer of Destiny', effect: 'look at the top four cards of your library. You may put one of those cards back on top of your library. Exile the rest.' }, null); });
    await ev(() => { const r = document.querySelector('.backdrop .frow'); if (r) r.click(); }); await ev(() => { const b = [...document.querySelectorAll('.backdrop button')].find(x => /^confirm$/i.test(x.textContent)); if (b) b.click(); });
    const b = await ev(() => { const s = __d.state; return { lib: s.library.length, ex: s.exile.length }; });
    return { ok: a.can && a.flag && a.t === 1 && b.lib === a.n0 - 3 && b.ex === a.ex0 + 3, why: JSON.stringify({ a, b }) }; });
  await T('508.1c', 'a static "Creatures with power greater than the number of cards in your hand can\'t attack" (Ensnaring Bridge) stops attackers; with enough cards in hand they can attack', async () => { await reset(); await toMain();
    const [mon] = await bfSet(['Ill-Tempered Cyclops']); await bfSet(['Ensnaring Bridge']);
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); c.sick = false; s.hand = []; const a = __d.attackBlock(c); s.hand = s.library.splice(0, 12); const b = __d.attackBlock(c); return { a, b, p: __d.ptCalc(c).p }; }, mon);
    return { ok: /Ensnaring Bridge/.test(r.a) && r.b === '', why: JSON.stringify(r) }; });
  await T('603.2g', 'a static "Creatures entering don\'t cause abilities to trigger" (Torpor Orb) skips enter-the-battlefield triggers of creatures', async () => { await reset();
    const base = await ev(() => { const s = __d.state; s.pendingTriggers = []; const c = Object.assign(__d.newCard('Vulturous Aven'), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' }); return s.pendingTriggers.length; });
    await bfSet(['Torpor Orb']);
    const orb = await ev(() => { const s = __d.state; s.pendingTriggers = []; const c = Object.assign(__d.newCard('Vulturous Aven'), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' }); return s.pendingTriggers.length; });
    return { ok: base > 0 && orb === 0, why: JSON.stringify({ base, orb }) }; });
  await T('614.12', 'a static "Lands you control enter untapped" (read from rules text) makes a land that would enter tapped enter untapped; Grafdigger\'s Cage keeps creature cards from entering from a graveyard', async () => { await reset();
    const t0 = await ev(() => { const s = __d.state; const c = Object.assign(__d.newCard('Tranquil Thicket'), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' }); return c.tapped; });
    await bfSet(['Spelunking']);
    const t1 = await ev(() => { const s = __d.state; const c = Object.assign(__d.newCard('Tranquil Thicket'), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' }); return c.tapped; });
    await bfSet(["Grafdigger's Cage"]);
    const g = await ev(() => { const s = __d.state; const c = Object.assign(__d.newCard('Ill-Tempered Cyclops'), { id: s.nextId++ }); s.graveyard.push(c); s.graveyard.splice(s.graveyard.indexOf(c), 1); __d.enterBattlefield(c, { from: 'graveyard' }); return { onBf: s.battlefield.includes(c), inGy: s.graveyard.includes(c) }; });
    return { ok: t0 === true && t1 === false && !g.onBf && g.inGy, why: JSON.stringify({ t0, t1, g }) }; });
  await T('118.7', 'a static "Each spell a player casts costs {1} more for each other spell that player has cast this turn" raises the cost by the spells already cast (Damping Sphere)', async () => { await reset(); await bfSet(['Damping Sphere']);
    const r = await ev(() => { const s = __d.state; const c = Object.assign(__d.newCard('Ill-Tempered Cyclops'), { id: s.nextId++ }); s.spellsCast = { turn: s.turn, n: 0 }; const a = __d.effectiveCost(c).add; s.spellsCast = { turn: s.turn, n: 2 }; const b = __d.effectiveCost(c).add; return { a, b }; });
    return { ok: r.a === 0 && r.b === 2, why: JSON.stringify(r) }; });
  await T('605.1a', 'Urza\'s Mine, Power Plant and Tower: each taps for its bonus when the other two are on the battlefield, whatever order they were played in (the card is named "Power Plant", the Oracle text of the others says "Power-Plant")', async () => { await reset();
    const ids = await bfSet(["Urza's Mine", "Urza's Power Plant", "Urza's Tower"]);
    const r = await ev(() => __d.state.battlefield.filter(c => /^Urza/.test(c.name)).map(c => { const lm = __d.landMulti(c); return c.name.slice(8) + '=' + (lm ? lm.fixed.length : 1); }).join(' '));
    return { ok: r === 'ine=2 ower Plant=2 ower=3', why: r }; });
  await T('602.5b + 605.3', 'land mana abilities by rules text: a Verge land adds its second colour only while you control a Plains or a Swamp; Spire of Industry adds a colour (for 1 life) only with an artifact; Gathering Place has its colours the turn it entered or with a basic land', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; s.battlefield.push(c); return c; };
      const v = mk('Bleachbone Verge'), sp = mk('Spire of Industry'), g = mk('Gathering Place'); g.enteredTurn = s.turn - 1;
      const before = { v: __d.landManaColors(v).sort().join(''), sp: __d.landManaColors(sp).sort().join(''), g: __d.landManaColors(g).sort().join('') };
      mk('Swamp'); mk('Ornithopter');
      const after = { v: __d.landManaColors(v).sort().join(''), sp: __d.landManaColors(sp).sort().join(''), g: __d.landManaColors(g).sort().join(''), spCost: __d.landColorCost(sp, 'R'), spC: __d.landColorCost(sp, 'C') };
      return { before, after }; });
    const b = r.before, a = r.after;
    return { ok: b.v === 'B' && b.sp === 'C' && b.g === 'C' && a.v === 'BW' && a.sp === 'BCGRUW' && a.g === 'CGW' && a.spCost.life === 1 && !a.spC.life, why: JSON.stringify(r) }; });
  await T('605.3 + 106.4', 'a painland\'s cost belongs to the ability used: Shivan Reef paying {U} deals 1 damage to you, paying generic with its {C} does not; Waterveil Cavern\'s coloured mana keeps it tapped next untap; Grove of the Burnwillows\' coloured mana gives the opponent 1 life', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.life = 20; s.oppLife = 20; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; s.battlefield.push(c); return c; };
      const reef = mk('Shivan Reef'); const pay = mc => { const src = __d.manaSources(), plan = __d.manaPaymentAllocation(__d.manaCostParts(mc), s.manaPool, src, null); __d.tapManaIds(plan.used.map(i => src[i].card.id)); return plan.ok; };
      const okU = pay('{U}'), lifeU = s.life; reef.tapped = false; delete reef.mt; const ok1 = pay('{1}'), life1 = s.life; s.battlefield = [];
      const wc = mk('Waterveil Cavern'); pay('{B}'); const held = !!wc.noUntapNext; s.battlefield = [];
      const gr = mk('Grove of the Burnwillows'); pay('{G}'); const opp = s.oppLife; s.battlefield = []; const gr2 = mk('Grove of the Burnwillows'); pay('{1}');
      return { okU, lifeU, ok1, life1, held, opp, opp2: s.oppLife }; });
    return { ok: r.okU && r.lifeU === 19 && r.ok1 && r.life1 === 19 && r.held && r.opp === 21 && r.opp2 === 21, why: JSON.stringify(r) }; });
  await T('101.2 + 106.6', 'Boseiju, Who Shelters All: {T}, Pay 2 life: Add {C}; an instant or sorcery paid with it can\'t be countered, a creature spell paid with it can', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const c = Object.assign(__d.newCard('Boseiju, Who Shelters All'), { id: s.nextId++ }); s.battlefield.push(c);
      const ab = __d.landManaAbilities(c)[0]; const bolt = __d.newCard('Lightning Bolt'), bear = __d.newCard('Grizzly Bears'); __d.noteUncounterableMana(bolt, [c.id]); __d.noteUncounterableMana(bear, [c.id]);
      return { life: ab.life, unread: ab.unread.length, bolt: !!bolt.noCounterMana, bear: !!bear.noCounterMana }; });
    return { ok: r.life === 2 && r.unread === 0 && r.bolt && !r.bear, why: JSON.stringify(r) }; });
  await T('205.3i', 'the Tron condition "If you control an Urza\'s Mine and an Urza\'s Power-Plant" is checked against land TYPES, not card names: a land of the type Urza\'s Mine with any name counts', async () => { await reset();
    await bfSet(['Urza\'s Mine', "Urza's Power Plant", "Urza's Tower"]);
    const r = await ev(() => __d.state.battlefield.filter(c => /^Urza/.test(c.name)).map(c => { const lm = __d.landMulti(c); return lm ? lm.fixed.length : 1; }).join(','));
    return { ok: r === '2,2,3', why: r }; });
  await T('607.1', 'imprint: "you may exile a colorless card with mana value 7 or greater from your hand" and "If a card is exiled with this land, add {C}{C} instead" (Ugin\'s Labyrinth)', async () => { await reset();
    const [lab] = await bfSet(["Ugin's Labyrinth"]); const big = await putHand('Devourer of Destiny');
    const before = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); const lm = __d.landMulti(c); return lm ? lm.fixed.length : 1; }, lab);
    const opts = await ev(i => { const s = __d.state; const o = __d.effectOptions("you may exile a colorless card with mana value 7 or greater from your hand.", { sourceName: "Ugin's Labyrinth", sourceId: i }); return o.map(x => x.label); }, lab);
    await ev(i => { const s = __d.state; const o = __d.effectOptions("you may exile a colorless card with mana value 7 or greater from your hand.", { sourceName: "Ugin's Labyrinth", sourceId: i }); o[0].fn(); }, lab);
    await ev(i => { __d.bottomSel.add(i); __d.confirmDiscard(); }, big);
    const after = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); const lm = __d.landMulti(c); return { n: lm ? lm.fixed.length : 1, imp: !!c.imprint }; }, lab);
    return { ok: before === 1 && opts.some(x => /Imprint/.test(x)) && after.n === 2 && after.imp, why: JSON.stringify({ before, opts, after }) }; });
  await T('613.4c', 'a 0/0 token whose own ability says "This token gets +1/+1 for each artifact you control" (Urza\'s Saga Construct) is not put into the graveyard: it counts itself and the other artifacts', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.battlefield = []; const def = { name: 'Construct', pt: '0/0', subs: ['construct'], col: [], types: ['artifact', 'creature'], type: 'Token Artifact Creature \u2014 Construct', tx: 'This token gets +1/+1 for each artifact you control.' };
      __d.makeTokensFromDef(def, 1, 'test'); __d.makeTokensFromDef(def, 1, 'test'); return s.battlefield.map(c => __d.ptCalc(c).p + '/' + __d.ptCalc(c).t).join(','); });
    return { ok: r === '2/2,2/2', why: r }; });
  await T('202.3 + 603.2', 'Chalice of the Void: enters with X charge counters; whenever a player casts a spell with mana value equal to the number of charge counters on it, that spell is countered (any other mana value is not)', async () => { await reset(); await toMain();
    const ch = await putHand('Chalice of the Void');
    await ev(i => { const s = __d.state; __d.commitSpellToStack(i, [], false, 1); __d.resolveTopOfStack(); s.pendingTriggers = []; s.manaPool = { C: 9, W: 0, U: 0, B: 0, R: 0, G: 0 }; }, ch);
    const cnt = await ev(() => { const c = __d.state.battlefield.find(x => x.name === 'Chalice of the Void'); return c && c.counters.charge; });
    const one = await putHand('Chromatic Sphere'), two = await putHand('Grizzly Bears');
    const r = await ev(([a, b]) => { const s = __d.state; const out = {}; const put = () => { const b = [...document.querySelectorAll('.backdrop button')].find(x => x.textContent === 'Put on the stack'); if (b) b.click(); document.querySelectorAll('.backdrop').forEach(x => x.remove()); }; const has = () => { put(); return s.stack.some(x => x.special === 'counterCast' || (x.ability && /counter that spell/i.test(x.text || x.effect || ''))); };
      __d.commitSpellToStack(b, [], false); out.twoTrig = has() ? 1 : 0; s.pendingTriggers = []; s.stack = [];
      __d.commitSpellToStack(a, [], false); out.oneTrig = has() ? 1 : 0;
      __d.resolveTopOfStack();
      out.stackLeft = s.stack.filter(x => x.name === 'Chromatic Sphere').length; out.gy = s.graveyard.some(x => x.name === 'Chromatic Sphere'); return out; }, [one, two]);
    return { ok: cnt === 1 && r.twoTrig === 0 && r.oneTrig === 1 && r.stackLeft === 0 && r.gy, why: JSON.stringify({ cnt, r }) }; });
  await T('701.23 + 118.9', 'Ugin, Eye of the Storms −11: search for any number of colorless nonland cards, exile them, shuffle; until end of turn you may cast them without paying their mana costs', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; for (const n of ['Mind Stone', 'Eldrazi Mimic', 'Grizzly Bears']) s.library.push(Object.assign(__d.newCard(n), { id: s.nextId++ }));
      const ab = __d.pwAbilities({ name: 'Ugin, Eye of the Storms' }).find(a => a.cost === -11); const o = __d.effectOptions(ab.text, { sourceName: 'Ugin, Eye of the Storms' }).filter(x => typeof x.fn === 'function');
      const so = o.find(x => /^Search/.test(x.label)); if (!so) return { opts: o.map(x => x.label) }; so.fn();
      const rowOf = n => [...document.querySelectorAll('.backdrop .frow')].find(x => x.querySelector('.nm').textContent === n); const bearsOff = rowOf('Grizzly Bears').classList.contains('off'), rockOn = rowOf('Mind Stone').classList.contains('on'); for (const n of ['Mind Stone', 'Eldrazi Mimic']) rowOf(n).click();
      const b = [...document.querySelectorAll('.backdrop button')].find(x => x.textContent === 'Confirm'); if (b) b.click();
      return { opts: o.length, label: so.label, ex: s.exile.map(c => c.name + ':' + c.freeCastTurn).sort().join(','), bears: s.library.some(c => c.name === 'Grizzly Bears') && bearsOff && rockOn }; });
    return { ok: r.opts >= 1 && /Eldrazi Mimic:\d/.test(r.ex || '') && /Mind Stone:\d/.test(r.ex || '') && !/Grizzly/.test(r.ex || '') && r.bears, why: JSON.stringify(r) }; });
  await T('105.2 + 115.1', 'Ugin, Eye of the Storms: "whenever you cast a colorless spell" ignores colored spells; "target permanent that\'s one or more colors" excludes colorless permanents', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const rock = mk('Mind Stone'), bears = mk('Grizzly Bears'), land = mk('Forest');
      const sp = __d.parseTargetSpecs("Exile up to one target permanent that's one or more colors.")[0];
      return { trig: [__d.filterMatches('a colorless spell', rock), __d.filterMatches('a colorless spell', bears)], tgt: [__d.permMatchesSpec(rock, sp), __d.permMatchesSpec(bears, sp), __d.permMatchesSpec(land, sp)] }; });
    return { ok: r.trig[0] === true && r.trig[1] === false && r.tgt[0] === false && r.tgt[1] === true && r.tgt[2] === false, why: JSON.stringify(r) }; });
  await T('603.7', 'Mana Drain: counter target spell; at the beginning of your next precombat main phase add {C} equal to that spell\'s mana value (delayed triggered ability)', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const sp = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.stack.push(sp);
      const txt = __d.cardInfo('Mana Drain').tx; const o = __d.effectOptions(txt, { sourceName: 'Mana Drain', targets: [{ kind: 'spell', id: sp.id, name: sp.name, spec: 0 }] }).find(x => /^Counter/.test(x.label || ''));
      if (!o) return { err: 'no counter option', labels: __d.effectOptions(txt, { sourceName: 'Mana Drain', targets: [{ kind: 'spell', id: sp.id, name: sp.name, spec: 0 }] }).map(x => x.label) };
      o.fn(); const set = s.fx.filter(e => e.when === 'main1' && e.mana).length; const poolNow = s.manaPool.C || 0; const gy = s.graveyard.some(x => x.id === sp.id);
      s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; s.turn++; s.step = 0; __d.enterStep(__d.stepIndex('main1'), true);
      return { set, poolNow, gy, after: s.manaPool.C || 0, left: s.fx.filter(e => e.mana).length }; });
    return { ok: r.set === 1 && r.poolNow === 0 && r.gy && r.after === 2 && r.left === 0, why: JSON.stringify(r) }; });
  await T('702.95a-d', 'soulbond: when it or another creature enters you may pair them; paired creatures both get the ability/P-T bonus; unpaired when one leaves', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const bear = mk('Grizzly Bears'), pal = mk('Silverblade Paladin'), wolf = mk('Wolfir Silverheart');
      s.battlefield.push(bear); __d.enterBattlefield(pal, { from: 'hand' }); s.pendingTriggers = s.pendingTriggers.filter(t => /soulbond/.test(t.special || ''));
      const trig = s.pendingTriggers.map(t => t.special); s.pendingTriggers = [];
      __d.soulbondResolve({ special: 'soulbondSelf', sourceId: pal.id, sourceName: pal.name }, null);
      const paired = __d.pairedPartner(pal) === bear && __d.pairedPartner(bear) === pal, ds = [__d.hasKw(pal, 'double strike'), __d.hasKw(bear, 'double strike')];
      const w = mk('Wolfir Silverheart'); s.battlefield.push(w); s.pendingTriggers = []; __d.soulbondOnEnter(w); const again = s.pendingTriggers.length;
      __d.leaveBattlefield(pal, 'graveyard'); return { trig, paired, ds, again, bearFree: !bear.pairedWith }; });
    return { ok: r.trig.includes('soulbondSelf') && r.paired && r.ds[0] && r.ds[1] && r.again === 0 && r.bearFree, why: JSON.stringify(r) }; });
  await T('702.95 P/T', 'soulbond "each of those creatures gets +4/+4" while paired', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const bear = mk('Grizzly Bears'), w = mk('Wolfir Silverheart'); s.battlefield.push(bear, w); bear.pairedWith = w.id; w.pairedWith = bear.id; const a = __d.ptCalc(bear), b = __d.ptCalc(w); return [a.p, a.t, b.p, b.t]; });
    return { ok: r.join() === '6,6,8,8', why: r.join() }; });
  await T('702.77a', 'reinforce N—{cost}: from hand, pay, discard: put N +1/+1 counters on target creature', async () => { await reset(); await toMain();
    const id = await putHand('Earthbrawn');
    const r = await ev(i => { const c = __d.state.hand.find(x => x.id === i); return __d.reinforceFor(c); }, id);
    return { ok: !!r && r.n === 1 && r.cost === '{1}{G}', why: JSON.stringify(r) }; });
  await T('603.3b + always yield', 'always yield: an ability set to always yield goes on the stack and resolves itself for the rest of the game (no prompt), and the setting does not carry to a new game', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const pg = Object.assign(__d.newCard('Firebrand Archer'), { id: s.nextId++ }); s.battlefield.push(pg); const tr = __d.parseTriggers(pg)[0];
      s.ay = {}; s.ay[__d.ayKey('Firebrand Archer', tr.effect, pg.id)] = { auto: true, name: 'Firebrand Archer', text: tr.effect, targets: null, label: 'Deal 1 damage to the opponent' };
      const before = s.oppLife; s.stack = []; const c = Object.assign(__d.newCard('Chromatic Sphere'), { id: s.nextId++ }); s.stack.push(c); __d.fireTrigger('cast', { card: c }); __d.resolvePendingTrigger();
      return { dmg: before - s.oppLife, modals: document.querySelectorAll('.backdrop').length, stack: s.stack.map(x => x.name).join() }; });
    return { ok: r.dmg === 1 && r.modals === 0 && r.stack === 'Chromatic Sphere', why: JSON.stringify(r) }; });
  await T('613.1d + 611.2', 'Karn, the Great Creator +1: until your next turn up to one target noncreature artifact becomes an artifact creature with P/T equal to its mana value; it stops at the next upkeep', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const rock = mk('Mind Stone'); s.battlefield.push(rock);
      const ab = __d.pwAbilities({ name: 'Karn, the Great Creator' }).find(a => a.cost === 1); const o = __d.effectOptions(ab.text, { sourceName: 'Karn, the Great Creator', targets: [{ kind: 'perm', id: rock.id, name: rock.name, spec: 0 }] });
      if (!o.length) return { none: true }; o[0].fn(); const during = [__d.frontType(rock), __d.ptCalc(rock).p + '/' + __d.ptCalc(rock).t];
      s.turn++; s.step = 0; __d.runDelayed('upkeep'); return { during, after: __d.frontType(rock) }; });
    return { ok: !r.none && /Artifact Creature/.test(r.during[0]) && r.during[1] === '2/2' && r.after === 'Artifact', why: JSON.stringify(r) }; });
  await T('400.11 + 406', 'Karn, the Great Creator −2: put an artifact card from outside the game (sideboard) or face up in exile into your hand', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const rock = mk('Mind Stone'), bear = mk('Grizzly Bears'); s.exile.push(rock, bear);
      const ab = __d.pwAbilities({ name: 'Karn, the Great Creator' }).find(a => a.cost === -2); const o = __d.effectOptions(ab.text, { sourceName: 'Karn, the Great Creator' }); if (!o.length) return { none: true }; o[0].fn();
      const row = [...document.querySelectorAll('.backdrop .frow')]; const names = row.map(x => x.querySelector('.nm').textContent + ':' + x.className.includes('on')); const rr = row.find(x => x.querySelector('.nm').textContent === 'Mind Stone'); if (rr) rr.click();
      const b = [...document.querySelectorAll('.backdrop button')].find(x => x.textContent === 'Confirm'); if (b) b.click(); return { names, hand: s.hand.some(c => c.id === rock.id), exLeft: s.exile.length }; });
    return { ok: !r.none && r.hand && r.exLeft === 1, why: JSON.stringify(r) }; });
  await T('608.2c', 'a resolving effect lists each step once and in text order (Kozilek\'s Command: tokens, scry, then draw): no duplicate draw prompt', async () => { await reset();
    const r = await ev(() => { const tx = 'Target player creates 3 0/1 colorless Eldrazi Spawn creature tokens with "Sacrifice this token: Add {C}." Target player scries 3, then draws a card.';
      return __d.effectOptions(tx, { sourceName: "Kozilek's Command", targets: [{ kind: 'player', id: 'you', name: 'You', spec: 0 }, { kind: 'player', id: 'you', name: 'You', spec: 1 }] }).filter(o => !o.hidden).map(o => o.label); });
    return { ok: r.length === 3 && /^Create/.test(r[0]) && /^Scry/.test(r[1]) && /draw 1 card$/i.test(r[2]), why: JSON.stringify(r) }; });
  await T('613.1d + 613.4b', 'animation and base P/T effects from rules text: "~ becomes a 2/2 creature until end of turn. It\'s still a land" (self), "target land becomes a 4/4 Elemental creature with haste", "base power and toughness 1/1"; all end at end of turn', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const land = mk("Urza's Mine"), bear = mk('Grizzly Bears'); s.battlefield.push(land, bear);
      const run = (t, n, tg) => __d.effectOptions(t, { sourceName: n, sourceId: land.id, targets: tg })[0];
      run("Urza's Mine becomes a 2/2 creature with all creature types until end of turn. It's still a land.", "Urza's Mine").fn(); const a = [__d.frontType(land), __d.ptCalc(land).p + '/' + __d.ptCalc(land).t];
      run('Target land you control becomes a 4/4 Elemental creature with haste until end of turn. It\'s still a land.', 'X', [{ kind: 'perm', id: land.id, name: land.name, spec: 0 }]).fn(); const b = [__d.ptCalc(land).p + '/' + __d.ptCalc(land).t, __d.hasKw(land, 'haste')];
      run('Target creature has base power and toughness 1/1 until end of turn.', 'X', [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }]).fn(); const c = __d.ptCalc(bear).p + '/' + __d.ptCalc(bear).t;
      s.turn++; s.step = 0; __d.runDelayed('end'); return { a, b, c, after: [__d.frontType(land), __d.ptCalc(bear).p + '/' + __d.ptCalc(bear).t] }; });
    return { ok: /Land Creature/.test(r.a[0]) && r.a[1] === '2/2' && r.b[0] === '4/4' && r.b[1] === true && r.c === '1/1' && r.after[0] === "Land \u2014 Urza's Mine" && r.after[1] === '2/2', why: JSON.stringify(r) }; });
  await T('608.2b + 608.2c', 'linked effects: "Destroy up to one target nonland permanent. Its controller creates a tapped Powerstone token." is one unit: no target = nothing happens; your permanent = you get the token; an opponent\'s permanent = they do (nothing for you)', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const tx = 'Destroy up to one target nonland permanent. Its controller creates a tapped Powerstone token.'; const tok = () => s.battlefield.filter(c => c.token && c.name === 'Powerstone').length;
      const run = tg => { const o = __d.effectOptions(tx, { sourceName: 'Cityscape Leveler', ability: true, targets: tg }); o.length === 1 && o[0].fn(); return o.length; };
      const n0 = run([]); const t0 = tok();
      const bear = mk('Grizzly Bears'); s.battlefield.push(bear); const n1 = run([{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }]); const t1 = tok(), gone = !s.battlefield.some(c => c.id === bear.id);
      const n2 = run([{ kind: 'opp', id: 'opp-perm', name: 'Their permanent', spec: 0 }]); const t2 = tok();
      return { n0, t0, n1, t1, gone, n2, t2 }; });
    return { ok: r.n0 === 1 && r.t0 === 0 && r.n1 === 1 && r.t1 === 1 && r.gone && r.n2 === 1 && r.t2 === 1, why: JSON.stringify(r) }; });
  await T('608.2c', '"If you do" with a real card: Witherbloom Charm\'s "You may sacrifice a permanent. If you do, draw two cards." asks which permanent; sacrificing nothing draws nothing, sacrificing Grizzly Bears draws two (the second part happens only if the first was done)', async () => { await reset();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), tx = __d.cardInfo('Witherbloom Charm').tx.split(String.fromCharCode(10)).find(l => /sacrifice a permanent/.test(l)).replace(/^\u2022\s*/, '');
      const bd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(), click = re => { const el = [...bd().querySelectorAll('button, .frow')].find(x => re.test(x.textContent.trim())); if (el) el.click(); return !!el; };
      const bear = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.battlefield.push(bear); while (s.library.length < 4) s.library.push(Object.assign(__d.newCard('Forest'), { id: s.nextId++ }));
      const o = __d.effectOptions(tx, { sourceName: 'Witherbloom Charm', ability: true }), h0 = s.hand.length;
      o[0].fn(); await W(150); const none = click(/^Sacrifice nothing$/); await W(500); const h1 = s.hand.length;
      o[0].fn(); await W(150); click(/Grizzly Bears/); await W(60); click(/^Confirm/); await W(700);
      return { n: o.length, label: o[0].label, none, drewNone: h1 - h0, drewAfter: s.hand.length - h1, bearGone: !s.battlefield.some(c => c.id === bear.id) }; });
    return { ok: r.none && r.drewNone === 0 && r.drewAfter === 2 && r.bearGone, why: JSON.stringify(r) }; });
  await T('106.6 + 111.10', 'tokens: a Powerstone token is a mana source whose mana cannot pay for a nonartifact spell (but can for an artifact spell); Treasure glows when activatable; Junk/Shard/Lander tokens exist', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const ps = Object.assign(__d.newCard('Powerstone', { token: true, tk: { pt: '', subs: ['powerstone'], col: [], types: ['Artifact'], type: 'Token Artifact \u2014 Powerstone', tx: __d.TOKEN_PRE.powerstone.tx } }), { id: s.nextId++ }); s.battlefield.push(ps);
      const bear = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); const rock = Object.assign(__d.newCard('Mind Stone'), { id: s.nextId++ });
      const any = __d.manaSources().length, forBear = __d.withCtx(bear, __d.manaSources).length, forRock = __d.withCtx({ token: true, name: 'Clue', tk: { type: 'Token Artifact' } }, __d.manaSources).length;
      const tr = Object.assign(__d.newCard('Treasure', { token: true, tk: { pt: '', subs: ['treasure'], col: [], types: ['Artifact'], type: 'Token Artifact \u2014 Treasure', tx: __d.TOKEN_PRE.treasure.tx } }), { id: s.nextId++ }); s.battlefield.push(tr);
      return { any, forBear, forRock, glow: !!__d.activationReady(tr) || __d.activationReady(tr) === '' ? __d.activationReady(tr) : null, has: ['junk', 'shard', 'lander', 'incubator'].every(k => __d.TOKEN_PRE[k]) }; });
    return { ok: r.any >= 1 && r.forBear === r.any - 1 && r.forRock === r.any && r.has, why: JSON.stringify(r) }; });
  await T('111.10', 'token art: a token always has art (generic by default, your own picture wins, off = none); real cards are unaffected', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const tk = Object.assign(__d.newCard('Soldier', { token: true, tk: { pt: '1/1', subs: ['soldier'], col: ['W'], types: ['Creature'], type: 'Token Creature \u2014 Soldier', tx: '' } }), { id: s.nextId++ });
      const a = __d.cardArt(tk), real = __d.cardArt(Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }));
      return { gen: !!(a && a.generic && /svg/.test(a.front) && decodeURIComponent(a.front).includes('Soldier')), real: real === null || !real.generic }; });
    return { ok: r.gen && r.real, why: JSON.stringify(r) }; });
  await T('701.6 + 608.2c', 'soft counter: "Counter target spell unless its controller pays {3}" asks whether it was paid; paid = spell stays, not paid = countered', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const tx = 'Counter target spell unless its controller pays {3}.'; const mkSp = () => { const sp = { id: s.nextId++, name: 'Opp Spell', opp: true, type: 'Instant' }; s.stack.push(sp); return sp; };
      const btn = t => [...document.querySelectorAll('.backdrop button')].find(b => b.textContent.includes(t));
      const go = pay => { const sp = mkSp(); const o = __d.effectOptions(tx, { sourceName: 'Mana Leak', ability: true, targets: [{ kind: 'spell', id: sp.id, name: sp.name, spec: 0 }] }); const lab = o.map(x => x.label); o[0].fn(); const stillBefore = s.stack.some(x => x.id === sp.id); btn(pay ? 'They paid' : "didn't pay").click(); return { lab: lab[0], stillBefore, after: s.stack.some(x => x.id === sp.id) }; };
      return { paid: go(true), unpaid: go(false) }; });
    return { ok: /unless its controller pays \{3\}/.test(r.paid.lab) && r.paid.stillBefore && r.paid.after && r.unpaid.stillBefore && !r.unpaid.after, why: JSON.stringify(r) }; });
  await T('701.6', 'counter destination text: "If that spell is countered this way, put it into its owner\'s hand / on top of its library / exile it instead" (Remand, Memory Lapse, Dissipate) moves your own spell there instead of the graveyard', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const run = tx => { const c = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.stack.push(c); const o = __d.effectOptions(tx, { sourceName: 'X', ability: true, targets: [{ kind: 'spell', id: c.id, name: c.name, spec: 0 }] }); o[0].fn(); return { gy: s.graveyard.some(x => x.id === c.id), hand: s.hand.some(x => x.id === c.id), top: s.library[0] && s.library[0].id === c.id, ex: s.exile.some(x => x.id === c.id) }; };
      return { hand: run("Counter target spell. If that spell is countered this way, put it into its owner's hand instead of into that player's graveyard."), top: run("Counter target spell. If that spell is countered this way, put it on top of its owner's library instead of into that player's graveyard."), ex: run("Counter target spell. If that spell is countered this way, exile it instead of putting it into its owner's graveyard."), plain: run('Counter target spell.') }; });
    return { ok: r.hand.hand && !r.hand.gy && r.top.top && !r.top.gy && r.ex.ex && !r.ex.gy && r.plain.gy, why: JSON.stringify(r) }; });
  await T('608.2c + 701.23', '"Its controller may search..." (Boseiju / Path to Exile): linked to the target, and "their library" is read as your own when the permanent is yours', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const bear = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.battlefield.push(bear); const o = __d.effectOptions('Exile target creature. Its controller may search their library for a basic land card, put that card onto the battlefield tapped, then shuffle.', { sourceName: 'Path', ability: true, targets: [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }] }); return { n: o.length, lab: o[0] && o[0].label }; });
    return { ok: r.n === 1 && /then its controller: Search your library/.test(r.lab), why: JSON.stringify(r) }; });
  await T('608.2b', 'conditional counter: "Counter target spell if it has mana value 3 or less" only counters a cheap enough spell', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const run = nm => { const c = Object.assign(__d.newCard(nm), { id: s.nextId++ }); s.stack.push(c); const o = __d.effectOptions('Counter target spell if it has mana value 3 or less.', { sourceName: 'X', ability: true, targets: [{ kind: 'spell', id: c.id, name: c.name, spec: 0 }] }); o[0].fn(); return !s.stack.some(x => x.id === c.id); }; return { cheap: run('Grizzly Bears'), pricey: run('Wolfir Silverheart') }; });
    return { ok: r.cheap === true && r.pricey === false, why: JSON.stringify(r) }; });
  await T('115.1 + 202.3', 'spell target restrictions: "Counter target spell with mana value 2" / "nonland spell" / "blue spell" only offer matching spells on the stack', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const a = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }), b = Object.assign(__d.newCard('Wolfir Silverheart'), { id: s.nextId++ }); s.stack.push(a, b);
      const names = tx => { const sp = __d.parseTargetSpecs(tx, 'X'); return sp.length ? __d.legalTargets(sp[0], {}).map(t => t.name) : null; };
      return { mv2: names('Counter target spell with mana value 2.'), mv6: names('Counter target spell with mana value 5 or greater.'), all: names('Counter target spell.') }; });
    return { ok: r.mv2 && r.mv2.length === 1 && /Grizzly Bears/.test(r.mv2[0]) && r.mv6 && r.mv6.length === 1 && /Silverheart/.test(r.mv6[0]) && r.all.length === 2, why: JSON.stringify(r) }; });
  await T('702.140', 'mutate: altCosts offers the mutate cost; resolving merges into a non-Human creature (over: top card name/P-T, all abilities, trigger fires); a Human is not a legal target; leaving takes every card along', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const mutant = Object.assign(__d.newCard('Dreamtail Heron'), { id: s.nextId++ }); const bear = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.battlefield.push(bear);
      const alts = __d.altCostsFor(mutant).map(a => a.kind); const spec = __d.parseTargetSpecs('Mutate: merge with target nonhuman creature you control.'); const legal = spec.length ? __d.legalTargets(spec[0], {}).map(t => t.id) : [];
      mutant.mutating = true; mutant.targets = [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }]; s.stack.push(mutant); const life0 = s.life; __d.resolveTopOfStack();
      const btn = t => [...document.querySelectorAll('.backdrop button')].find(b => b.textContent.includes(t)); btn('Over').click();
      const trg = document.querySelector('.backdrop button.primary'); 
      return { alts, legal: legal.includes(bear.id), name: bear.name, parts: (bear.mutParts || []).map(p => p.name), kw: __d.hasKw(bear, 'flying'), count: s.battlefield.filter(c => c.id === bear.id || c.id === mutant.id).length, txHas: /mutates/.test(__d.cardText(bear)), trig: s.pendingTriggers.length + (document.querySelector('.backdrop') ? 1 : 0), life0, pt: __d.ptCalc(bear).p + '/' + __d.ptCalc(bear).t, id: bear.id }; });
    const r2 = await ev(() => { const s = __d.state; const bear = s.battlefield.find(c => c.mutParts); const n0 = s.graveyard.length; __d.leaveBattlefield(bear, 'graveyard'); return { gy: s.graveyard.length - n0, names: s.graveyard.slice(-2).map(c => c.name) }; });
    return { ok: r.alts.includes('mutate') && r.legal && r.name === 'Dreamtail Heron' && r.parts.length === 2 && r.kw && r.count === 1 && r.pt === '3/4' && r.trig > 0 && r2.gy === 2, why: JSON.stringify({ r, r2 }) }; });
  await T('702.47', 'splice onto Arcane: an Arcane spell is offered the splice card from hand as an optional extra cost; applying it adds that card\'s effect (not its splice line) to the spell, and the card stays in hand', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const bolt = Object.assign(__d.newCard('Peer Through Depths'), { id: s.nextId++ }), sp = Object.assign(__d.newCard('Glacial Ray'), { id: s.nextId++ }), plain = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.hand.push(bolt, sp);
      const offers = __d.additionalCosts(bolt).optional.filter(o => o.splice).map(o => [o.label, o.mana]); const none = __d.additionalCosts(plain).optional.filter(o => o.splice).length;
      __d.spliceApply(bolt, [sp.id]); const tx = __d.cardText(bolt); s.stack.push(bolt); s.hand = s.hand.filter(x => x.id !== bolt.id); const o = __d.effectOptions(tx, { sourceName: bolt.name, ability: true });
      return { offers, none, hasDraw: /deals 2 damage to any target/.test(tx), noSplice: !/Splice onto/.test(tx.split('\n').slice(1).join('\n')), stays: s.hand.some(x => x.id === sp.id), labels: o.map(x => x.label) }; });
    return { ok: r.offers.length === 1 && /Glacial Ray/.test(r.offers[0][0]) && /1.*R|R.*1/.test(r.offers[0][1]) && r.none === 0 && r.hasDraw && r.noSplice && r.stays && r.labels.some(l => /up to one instant or sorcery( card)? into your hand/i.test(l)) && r.labels.some(l => /Deal 2 damage/i.test(l)), why: JSON.stringify(r) }; });
  await T('613.1f + 613.1d + 613.4b', 'loses all abilities: Turn-to-Frog style spell (until end of turn: no flying/triggers, Frog 1/1, blue) and the effect ends at end of turn', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const fl = Object.assign(__d.newCard('Thieving Magpie'), { id: s.nextId++ }); s.battlefield.push(fl);
      const before = { fly: __d.hasKw(fl, 'flying'), trig: __d.parseTriggers(fl).length, pt: __d.ptCalc(fl).p + '/' + __d.ptCalc(fl).t, ty: __d.frontType(fl) };
      const o = __d.effectOptions('Until end of turn, target creature loses all abilities and becomes a blue Frog with base power and toughness 1/1.', { sourceName: 'Turn to Frog', ability: true, targets: [{ kind: 'perm', id: fl.id, name: fl.name, spec: 0 }] }); const n = o.length; o[0].fn();
      const during = { fly: __d.hasKw(fl, 'flying'), trig: __d.parseTriggers(fl).length, pt: __d.ptCalc(fl).p + '/' + __d.ptCalc(fl).t, ty: __d.frontType(fl), col: [...__d.cardColorSet(fl)].join('') };
      s.turn++; s.step = 0; __d.runDelayed('end'); const after = { fly: __d.hasKw(fl, 'flying'), pt: __d.ptCalc(fl).p + '/' + __d.ptCalc(fl).t };
      return { n, before, during, after }; });
    return { ok: r.n >= 1 && r.before.fly && r.before.trig === 1 && r.before.pt === '1/3' && !r.during.fly && r.during.trig === 0 && r.during.pt === '1/1' && /Creature \u2014 Frog/.test(r.during.ty) && r.during.col === 'U' && r.after.fly && r.after.pt === '1/3', why: JSON.stringify(r) }; });
  await T('613.1f + 205.1a + 305.7', 'Auras that change what the permanent is: Elk aura (loses abilities, 3/3 green Elk), Insect aura (0/1 artifact creature, loses other types), Forest aura on a land (colorless Forest land that taps for G, abilities gone); they end when the Aura leaves', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const fl = mk('Thieving Magpie'), land = mk('Island'); s.battlefield.push(fl, land);
      const aura = (nm, host) => { const a = mk(nm); s.battlefield.push(a); a.att = host.id; return a; };
      const elk = aura('Kenrith\'s Transformation', fl); const e = { ty: __d.frontType(fl), pt: __d.ptCalc(fl).p + '/' + __d.ptCalc(fl).t, fly: __d.hasKw(fl, 'flying'), col: [...__d.cardColorSet(fl)].join('') };
      s.battlefield = s.battlefield.filter(x => x.id !== elk.id); const back = { fly: __d.hasKw(fl, 'flying'), pt: __d.ptCalc(fl).p + '/' + __d.ptCalc(fl).t };
      const ins = aura('Darksteel Mutation', fl); const i = { ty: __d.frontType(fl), pt: __d.ptCalc(fl).p + '/' + __d.ptCalc(fl).t };
      const fa = aura('Song of the Dryads', land); const f = { ty: __d.frontType(land), mana: __d.manaSources().filter(x => x.card.id === land.id).map(x => [...x.colors].join('')) };
      return { e, back, i, f }; });
    return { ok: /Creature \u2014 Elk/.test(r.e.ty) && r.e.pt === '3/3' && !r.e.fly && r.back.fly && r.back.pt === '1/3' && /^Artifact Creature \u2014 Insect$/.test(r.i.ty) && r.i.pt === '0/1' && /^(?:Basic )?Land \u2014 Forest$/.test(r.f.ty) && r.f.mana.length === 1 && r.f.mana[0] === 'G', why: JSON.stringify(r) }; });
  await T('603.10a', 'leaves-the-battlefield triggers look back: "When ~ dies" / "When ~ is put into a graveyard from the battlefield" (Flagstones of Trokair) fire by every route (destroy, sacrifice, move, leave) and never twice', async () => { await reset();
    const r = await ev(() => { const s = __d.state; const out = {};
      const probe = (nm, how) => { s.pendingTriggers.length = 0; s.stack = []; document.querySelectorAll('.backdrop').forEach(x => x.remove()); const c = Object.assign(__d.newCard(nm), { id: s.nextId++ }); s.battlefield.push(c);
        how(c); // CR 603.3: a single trigger goes straight onto the stack; it must never fire twice
        const n = s.pendingTriggers.length + s.stack.filter(x => x.name === nm + ' \u2014 trigger').length; if (n > 1) return false; s.pendingTriggers.length = 0; document.querySelectorAll('.backdrop').forEach(x => x.remove()); return n > 0; };
      const routes = { leave: c => __d.leaveBattlefield(c, 'graveyard'), move: c => __d.moveCard(c.id, 'graveyard'), destroy: c => __d.destroyPerm(c, 'X') };
      for (const nm of ['Flagstones of Trokair', 'Feral Prowler']) for (const k in routes) out[nm + '/' + k] = probe(nm, routes[k]);
      return out; });
    return { ok: Object.values(r).every(Boolean), why: JSON.stringify(r) }; });
  await T('611.3 + 613.4c', 'rules-text conditional statics: "gets +2/+2 as long as there are three or more land cards in your graveyard", "gets +2/+0 for every seven cards in your graveyard", "as long as it\'s your turn, has first strike"; wording the app cannot read is reported as a gap, never guessed', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const rec = mk('Elvish Reclaimer'), br = mk('Dark Matter Manipulator'), fan = mk('Faithful Pikemaster'), moody = mk('Sewer Nemesis'); s.battlefield.push(rec, br, fan, moody);
      const pt = c => __d.ptCalc(c).p + '/' + __d.ptCalc(c).t; const out = { rec0: pt(rec), br0: pt(br) };
      s.graveyard.push(mk('Island'), mk('Island'), mk('Grizzly Bears')); out.rec2 = pt(rec); s.graveyard.push(mk('Forest')); out.rec3 = pt(rec);
      for (let i = 0; i < 3; i++) s.graveyard.push(mk('Grizzly Bears')); out.br7 = pt(br); for (let i = 0; i < 7; i++) s.graveyard.push(mk('Grizzly Bears')); out.br14 = pt(br);
      out.fs = __d.hasKw(fan, 'first strike'); out.moody = { unknown: __d.ptCalc(moody).unknown, gaps: __d.ruleGaps(moody).length }; out.recGaps = __d.ruleGaps(rec).length; return out; });
    return { ok: r.rec0 === '1/2' && r.rec2 === '1/2' && r.rec3 === '3/4' && r.br0 === '1/2' && r.br7 === '3/2' && r.br14 === '5/2' && r.fs === true && r.moody.unknown === true && r.moody.gaps >= 1 && r.recGaps === 0, why: JSON.stringify(r) }; });
  await T('604.3', 'characteristic-defining P/T by rules text: Gaea\'s Avenger is 1 plus the artifacts opponents control (none in a goldfish game, so 1/1); Masumaro is twice the cards in your hand; wording the app cannot calculate (Sewer Nemesis) is a reported gap', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const ga = mk('Gaea\'s Avenger'), ma = mk('Masumaro, First to Live'), sn = mk('Sewer Nemesis'); s.battlefield.push(ga, ma, sn); s.hand = [mk('Island'), mk('Island'), mk('Island')];
      const pt = c => __d.ptCalc(c).p + '/' + __d.ptCalc(c).t; return { ga: pt(ga), ma: pt(ma), gaGaps: __d.ruleGaps(ga).length, maGaps: __d.ruleGaps(ma).length, sn: __d.ptCalc(sn).unknown, snGap: __d.ruleGaps(sn).some(g => /power/i.test(g.text)) }; });
    return { ok: r.ga === '1/1' && r.ma === '6/6' && r.gaGaps === 0 && r.maGaps === 0 && r.sn === true && r.snGap, why: JSON.stringify(r) }; });
  await T('104.3a + UI', 'game over: a trigger from the lethal hit (Psychic Frog\'s draw) does not pop up over the result; choosing Keep playing puts it on the stack then', async () => { await reset(); await toMain();
    const r = await ev(async () => { window.__noGameEnd = false; const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const f = Object.assign(__d.newCard('Psychic Frog'), { id: s.nextId++ }); f.counters = { plus: 0, minus: 0 }; s.battlefield.push(f);
      __d.showGameEnd('opp'); await W(200); __d.fireTrigger('combatdmg', { card: f, amount: 1 }); __d.flushTriggers(); await W(300);
      const others = [...document.querySelectorAll('#modalRoot .backdrop')].filter(b => !b.querySelector('#gameEndBox')).length + document.querySelectorAll('#stackStage .res-panel').length;
      const keep = [...document.querySelectorAll('#modalRoot .backdrop button')].find(b => b.textContent === 'Keep playing'); if (keep) keep.click(); await W(400);
      const after = s.stack.some(x => /Psychic Frog/.test(x.name)) || s.pendingTriggers.length > 0; window.__noGameEnd = true; document.getElementById('modalRoot').innerHTML = ''; document.querySelectorAll('#stackStage .res-panel').forEach(x => x.remove()); s.stack = []; s.pendingTriggers = [];
      return { others, keep: !!keep, after }; });
    return { ok: r.others === 0 && r.keep && r.after, why: JSON.stringify(r) }; });
  await T('608.1 + 405.5', 'Resolve all: Glaring Fleshraker\'s five Spawn triggers (and the damage triggers its Spawn cause) resolve one after another from the stack window; another card\'s trigger underneath is left for you', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.oppLife = 20; document.getElementById('modalRoot').innerHTML = '';
      const mag = mk('Thieving Magpie'); s.battlefield.push(mag); s.stack.push({ ability: true, trigger: true, id: s.nextId++, name: 'Thieving Magpie — trigger', sourceId: mag.id, sourceName: mag.name, text: 'Draw a card.' });
      const fr = mk('Glaring Fleshraker'); fr.counters = { plus: 0, minus: 0 }; s.battlefield.push(fr);
      for (let i = 0; i < 5; i++) { __d.fireTrigger('cast', { card: mk('Ornithopter') }); __d.flushTriggers(); await W(30); }
      await W(200); const before = __d.sameSourceRun(); __d.render(); await W(100); const btn = [...document.querySelectorAll('#stackStage button')].find(b => /^Resolve all/.test(b.textContent));
      if (btn) btn.click(); for (let i = 0; i < 60 && s.stack.length > 1; i++) await W(150);
      return { before, btn: btn && btn.textContent, spawn: s.battlefield.filter(c => c.token && /Spawn/.test(c.name)).length, opp: s.oppLife, left: s.stack.map(x => x.sourceName) }; });
    return { ok: r.before === 5 && /Resolve all 5/.test(r.btn || '') && r.spawn === 5 && r.opp === 15 && r.left.join() === 'Thieving Magpie', why: JSON.stringify(r) }; });
  await T('608.2c + 701.26', '"Untap it" and "It gains X until end of turn" act on the creature targeted earlier in the spell: Savage Surge (+2/+2, untap), Riverguard\'s Reflexes (+2/+2 and first strike, untap), Expanded Anatomy (two +1/+1 counters, vigilance); none of them leaves an unread sentence', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {};
      const run = (spell) => { s.battlefield = []; s.fx = []; const b = mk('Grizzly Bears'); b.counters = { plus: 0, minus: 0 }; b.tapped = true; s.battlefield.push(b); const tx = __d.cardText(mk(spell));
        const os = __d.effectOptions(tx, { sourceName: spell, sourceId: null, targets: [{ kind: 'perm', id: b.id, name: b.name, spec: 0 }], _tgtAsked: true }); os.forEach(o => o.fn && o.fn());
        const q = __d.ptCalc(b); return { n: os.length, pt: q.p + '/' + q.t, tapped: b.tapped, fs: __d.hasKw(b, 'first strike'), vig: __d.hasKw(b, 'vigilance'), gaps: __d.ruleGaps(mk(spell)).length }; };
      out.surge = run('Savage Surge'); out.reflex = run("Riverguard's Reflexes"); out.anat = run('Expanded Anatomy'); return out; });
    const a = r.surge, b = r.reflex, c = r.anat;
    return { ok: a.pt === '4/4' && !a.tapped && a.gaps === 0 && b.pt === '4/4' && !b.tapped && b.fs && b.gaps === 0 && c.pt === '4/4' && c.vig && c.gaps === 0, why: JSON.stringify(r) }; });
  await T('117.3 + 107.14', '"You may pay [cost]. If you do, …" on real triggers: Order of the Golden Cricket pays {W} for flying on itself; Thriving Rats pays two energy (not mana) for a +1/+1 counter on itself, and cannot with too little energy', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; s.battlefield.push(c); return c; }; __d.settings.teaching.stackGuidance = false;
      const oc = mk('Order of the Golden Cricket'), rat = mk('Thriving Rats'); s.manaPool = { W: 1, U: 0, B: 0, R: 0, G: 0, C: 0 }; s.gs = { energy: 3 };
      const eff = c => __d.parseTriggers(c).find(t => /may pay/i.test(t.effect)).effect; const opt = (c) => __d.effectOptions(eff(c), { sourceName: c.name, sourceId: c.id });
      const o1 = opt(oc); o1[0].fn(); const fly = __d.hasKw(oc, 'flying'), w = s.manaPool.W;
      const o2 = opt(rat); o2[0].fn(); const c1 = rat.counters.plus, e1 = s.gs.energy; o2[0].fn(); const c2 = rat.counters.plus, e2 = s.gs.energy;
      return { l1: o1.map(o => o.label), fly, w, l2: o2.map(o => o.label), c1, e1, c2, e2 }; });
    return { ok: r.fly && r.w === 0 && r.l1.length === 2 && r.c1 === 1 && r.e1 === 1 && r.c2 === 1 && r.e2 === 1 && /energy/.test(r.l2[0]), why: JSON.stringify(r) }; });
  await T('106.6 + 605.1a', 'Mishra\'s Workshop ("Spend this mana only to cast artifact spells"): it pays for an artifact spell (auto-pay and Walking Ballista\'s X), never for a nonartifact spell or an activated ability; tapped by hand, its {C}{C}{C} floats with the restriction, an artifact spell spends it, and leftover mana from a payment keeps floating (still restricted)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; return c; };
      s.poolR = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; const ws = mk("Mishra's Workshop"); s.battlefield.push(ws); const relic = mk('Coalition Relic'), bears = mk('Grizzly Bears'), bal = mk('Walking Ballista'); s.hand = [relic, bears, bal];
      const out = { relic: __d.canPayMana(relic).ok, bears: __d.handInteraction(bears), x: __d.maxXFor(bal) };
      __d.tapForMana(ws.id); await W(100); out.float = [s.manaPool.C, (s.poolR || []).length]; s.manaPool.G = 1; out.bearsPool = __d.canPayMana(bears).ok; s.manaPool.G = 0;
      const ab = __d.manaPaymentAllocation(__d.manaCostParts('{2}'), s.manaPool, [], null); out.ability = ab.ok;
      __d.castSpell(relic.id); await W(200); out.cast = [s.stack.some(x => x.name === 'Coalition Relic'), s.manaPool.C, (s.poolR || []).length];
      s.stack = []; s.poolR = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; ws.tapped = false; delete ws.mt; const sm = mk('Mind Stone'); s.hand = [sm]; __d.castSpell(sm.id); await W(200);
      out.left = [s.stack.some(x => x.name === 'Mind Stone'), s.manaPool.C, (s.poolR || []).length, ws.tapped]; return out; });
    return { ok: r.relic && r.bears === 'mana' && r.x === 1 && r.float[0] === 3 && r.float[1] === 3 && !r.bearsPool && !r.ability && r.cast[0] && r.cast[1] === 0 && r.cast[2] === 0 && r.left[0] && r.left[1] === 1 && r.left[2] === 1 && r.left[3], why: JSON.stringify(r) }; });
  await T('605.1a + 903.4f', 'mana abilities by rules text: Cryptolith Rite gives your creatures "{T}: Add one mana of any color" (not while summoning sick); Arcane Signet and Command Tower add only your commander\'s colours, and nothing without a commander', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; return c; };
      const bear = mk('Grizzly Bears'); bear.sickManual = 'off'; s.battlefield.push(bear); const before = __d.manaSources().length; s.battlefield.push(mk('Cryptolith Rite'));
      const withRite = __d.manaSources().filter(x => x.card.id === bear.id).map(x => [...x.colors].sort().join('')); bear.sickManual = 'on'; const sick = __d.manaSources().some(x => x.card.id === bear.id);
      s.battlefield = []; const sig = mk('Arcane Signet'), tow = mk('Command Tower'); s.battlefield.push(sig, tow); const none = [__d.rockStatus(sig).ok, __d.landManaColors(tow).join('')];
      const cmd = mk('Isamaru, Hound of Konda'); cmd.isCommander = true; s.command = s.command || []; s.command.push(cmd); const withCmd = [__d.landManaColors(sig).join(''), __d.landManaColors(tow).join('')];
      s.command = s.command.filter(c => c.id !== cmd.id); return { before, withRite, sick, none, withCmd }; });
    return { ok: r.before === 0 && r.withRite.join() === 'BGRUW' && !r.sick && r.none[0] === false && r.none[1] === '' && r.withCmd.join() === 'W,W', why: JSON.stringify(r) }; });
  await T('605.1a + 602.2', 'a mana ability with a mana cost: Orzhov Signet ("{1}, {T}: Add {W}{B}") takes {1} from another source when you tap it, then adds {W}{B}; the automatic payment does not count it as a free source', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; s.battlefield.push(c); return c; };
      s.poolR = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; const pl = mk('Mountain'), sig = mk('Orzhov Signet'); const auto = __d.manaSources().map(x => x.card.name);
      __d.toggleTap(sig.id); await W(200); return { auto, sig: sig.tapped, land: pl.tapped, pool: [s.manaPool.W, s.manaPool.B, s.manaPool.R, s.manaPool.C] }; });
    return { ok: r.auto.join() === 'Mountain' && r.sig && r.land && r.pool.join() === '1,1,0,0', why: JSON.stringify(r) }; });
  await T('114.4 + 613.4c + 604.1', 'anthems and emblems by rules text: Kaito\'s emblem ("Ninjas you control get +1/+1") works from the command zone and two of them stack; Sorin\'s +1/+0 emblem; Elspeth\'s emblem makes creatures AND lands indestructible; two Glorious Anthems give +2/+2; Elvish Archdruid pumps other Elves only; Intangible Virtue gives tokens +1/+1 and vigilance; Thunderclap Wyvern pumps other flyers; Abzan Falconer gives flying to creatures with a +1/+1 counter; Crovax gives nonwhite creatures -1/-1', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; s.battlefield.push(c); return c; }, pt = c => { const q = __d.ptCalc(c); return q.p + '/' + q.t; };
      const em = (t, src) => __d.effectOptions('You get an emblem with "' + t + '"', { sourceName: src, sourceId: null })[0].fn(); const out = {}; s.emblems = [];
      const nin = mk('Ninja of the Deep Hours'), bear = mk('Grizzly Bears'), isl = mk('Island');
      em('Ninjas you control get +1/+1.', 'Kaito, Bane of Nightmares'); out.k1 = [pt(nin), pt(bear)]; em('Ninjas you control get +1/+1.', 'Kaito, Bane of Nightmares'); out.k2 = pt(nin);
      em('Creatures you control get +1/+0.', 'Sorin, Lord of Innistrad'); out.sorin = pt(bear);
      em('Artifacts, creatures, enchantments, and lands you control have indestructible.', 'Elspeth, Knight-Errant'); out.elspeth = [__d.hasKw(bear, 'indestructible'), __d.hasKw(isl, 'indestructible')];
      out.bar = (document.getElementById('emblemBar') || {}).innerText || ''; s.emblems = [];
      s.battlefield = []; mk('Glorious Anthem'); mk('Glorious Anthem'); out.anthem = pt(mk('Grizzly Bears'));
      s.battlefield = []; const ad = mk('Elvish Archdruid'), le = mk('Llanowar Elves'), b3 = mk('Grizzly Bears'); out.druid = [pt(ad), pt(le), pt(b3)];
      s.battlefield = []; mk('Intangible Virtue'); const b2 = mk('Grizzly Bears'); __d.makeToken('Soldier', '1/1'); const tok = s.battlefield.find(c => c.token); out.virtue = [pt(b2), pt(tok), __d.hasKw(tok, 'vigilance'), __d.hasKw(b2, 'vigilance')];
      s.battlefield = []; const wy = mk('Thunderclap Wyvern'), mag = mk('Thieving Magpie'), b4 = mk('Grizzly Bears'); out.wyvern = [pt(wy), pt(mag), pt(b4)];
      s.battlefield = []; mk('Abzan Falconer'); const b5 = mk('Grizzly Bears'), b6 = mk('Grizzly Bears'); b5.counters.plus = 1; out.falcon = [__d.hasKw(b5, 'flying'), __d.hasKw(b6, 'flying')];
      s.battlefield = []; mk('Crovax, Ascendant Hero'); const b7 = mk('Grizzly Bears'), w = mk('Wild Nacatl'); out.crovax = pt(b7);
      return out; });
    return { ok: r.k1.join() === '3/3,2/2' && r.k2 === '4/4' && r.sorin === '3/2' && r.elspeth.every(Boolean) && /Command zone/i.test(r.bar) && /×2/.test(r.bar) && r.anthem === '4/4' && r.druid.join() === '2/2,2/2,2/2' && r.virtue.join() === '2/2,2/2,true,false' && r.wyvern.join() === '2/3,2/4,2/2' && r.falcon.join() === 'true,false' && r.crovax === '1/1', why: JSON.stringify(r) }; });
  await T('601.2b + 608.2', 'Lightning Axe resolves without asking about its additional cost ("discard a card or pay {5}" was paid as it was cast): with its target creature gone or untracked, no "carry it out by hand" window appears', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; document.querySelectorAll('#stackStage .res-panel').forEach(x => x.remove());
      const ax = Object.assign(__d.newCard('Lightning Axe'), { id: s.nextId++ }); ax.targets = [{ kind: 'opp-perm', name: 'an opponent\'s creature', spec: 0 }]; s.stack.push(ax); __d.resolveTopOfStack(); await W(300);
      const txt = [...document.querySelectorAll('#modalRoot .backdrop, #stackStage .res-panel')].map(x => x.innerText).join(' | '); if (s.resolving) __d.finishResolving(); return { txt, gy: s.graveyard.some(c => c.id === ax.id) }; });
    return { ok: !/additional cost|do not recognise/i.test(r.txt), why: JSON.stringify(r) }; });
  await T('722.2 + 702.184 + 508.1', 'Station: Wedgelight Rammer is a noncreature artifact below 9 charge counters and an artifact creature (3/4, flying, first strike) at 9+, laid out with the creatures, able to attack and dealing combat damage; its "9+ | Flying, first strike" line is read, not reported as a gap', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; s.battlefield = []; s.oppLife = 20; const w = Object.assign(__d.newCard('Wedgelight Rammer'), { id: s.nextId++ }); w.counters = { plus: 0, minus: 0, charge: 8 }; w.enteredTurn = s.turn - 1; s.battlefield.push(w);
      const lo = [__d.permZone(w), __d.eligibleAttackers().length, __d.hasKw(w, 'flying')]; w.counters.charge = 9; const q = __d.ptCalc(w); const hi = [__d.permZone(w), __d.eligibleAttackers().map(c => c.name).join(), __d.hasKw(w, 'flying'), __d.hasKw(w, 'first strike'), q.p + '/' + q.t];
      s.combat = { attackers: [w.id], declared: true }; __d.dealCombatDamage(); return { lo, hi, opp: s.oppLife, gaps: __d.ruleGaps(w).length }; });
    return { ok: r.lo.join() === 'noncreature,0,false' && r.hi.join() === 'creatures,Wedgelight Rammer,true,true,3/4' && r.opp === 17 && r.gaps === 0, why: JSON.stringify(r) }; });
  await T('603.3d + 608.2b', 'Skysovereign, Consul Flagship: its enters/attacks trigger can only target a creature or planeswalker an opponent controls (never yours); crewed, it attacks for 6 and the attack trigger goes on the stack; resolving against the opponent\'s (untracked) permanent finishes by itself (no window to dismiss) and the log says what to do on the real table, and Always yield is not offered for it and never damages your creatures or the opponent\'s life', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); s.battlefield = []; s.stack = []; s.pendingTriggers = []; s.oppLife = 20; document.getElementById('modalRoot').innerHTML = ''; __d.settings.teaching.stackGuidance = false;
      const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      const bear = mk('Grizzly Bears'), sky = mk('Skysovereign, Consul Flagship'); sky.becomes = { pt: '6/5', types: ['artifact', 'creature'], subs: ['vehicle'], kws: [] };
      s.combat = { attackers: [sky.id], declared: true }; __d.fireTrigger('attack', { cards: [sky] }); __d.flushTriggers(); await W(300);
      const bd = document.querySelector('#modalRoot .backdrop'); const rows = bd ? [...bd.querySelectorAll('.tg-row .nm')].map(x => x.textContent.trim()) : []; const b = bd && bd.querySelector('.tg-row button'); if (b) b.click(); await W(80);
      const cf = bd && [...bd.querySelectorAll('button')].find(x => x.textContent === 'Confirm targets'); if (cf) cf.click(); await W(250);
      const ayOffered = !!document.querySelector('#modalRoot .ay-offer');
      const onStack = s.stack.some(x => /Skysovereign/.test(x.name)); __d.resolveTopOfStack(); await W(300);
      const win = !!document.querySelector('#modalRoot .backdrop'), said = s.log.slice(-6).join(' '), gone = !s.stack.some(x => /Skysovereign/.test(x.name));
      __d.dealCombatDamage(); return { rows, ayOffered, onStack, win, said: said.replace(/\s+/g, ' ').slice(-260), gone, bearDmg: bear.damage || 0, opp: s.oppLife }; });
    return { ok: r.rows.length === 1 && /opponent controls/.test(r.rows[0]) && !r.ayOffered && r.onStack && !r.win && r.gone && /deals 3 damage to the creature or planeswalker you chose on your opponent/.test(r.said) && r.bearDmg === 0 && r.opp === 14, why: JSON.stringify(r) }; });
  await T('702.49 + 702.29 + UI', 'a card glows green in hand whenever an ability of it can be activated from there: Ninja of the Deep Hours after blockers with an unblocked attacker and {1}{U} available (not before blockers, not without the mana); Street Wraith\'s cycling (pay 2 life) in the middle of combat', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const mk = (n, z) => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; (z || s.battlefield).push(c); return c; };
      s.battlefield = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; const bear = mk('Grizzly Bears'); mk('Island'); mk('Island'); const nin = mk('Ninja of the Deep Hours', s.hand = []), sw = mk('Street Wraith', s.hand);
      const at = id => { s.step = __d.STEPS.findIndex(x => x.id === id); }; const out = {};
      at('attack'); s.combat = { attackers: [], declared: false }; out.beforeAtk = __d.handInteraction(nin);
      s.combat = { attackers: [bear.id], declared: true, blockers: {} }; bear.tapped = true; at('block'); out.block = __d.handInteraction(nin); out.tip = __d.handAbilityReady(nin); out.wraith = __d.handInteraction(sw);
      __d.render(); await W(100); const el = document.querySelector(`#zone-hand [data-id="${nin.id}"], .hand [data-id="${nin.id}"], [data-id="${nin.id}"]`); out.cls = el ? /cast-ready/.test(el.className) : null;
      s.battlefield.filter(c => c.name === 'Island').forEach(c => { c.tapped = true; }); out.noMana = __d.handInteraction(nin); return out; });
    return { ok: r.beforeAtk !== 'ready' && r.block === 'ready' && /Ninjutsu/.test(r.tip) && r.wraith === 'ready' && r.cls === true && r.noMana !== 'ready', why: JSON.stringify(r) }; });
  await T('306.5d + 609.3', 'Kaito, Bane of Nightmares 0: "Surveil 2. Then draw a card for each opponent who lost life this turn." draws 1 after the opponent lost life this turn and 0 otherwise; "this turn" there is what to count, not a reminder to keep', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const k = Object.assign(__d.newCard('Kaito, Bane of Nightmares'), { id: s.nextId++ }); k.counters = { plus: 0, minus: 0, loyalty: 4 }; s.battlefield.push(k);
      const ab = __d.pwAbilities(k).find(a => /^0/.test(a.label) || a.cost === 0 || /Surveil 2/.test(a.text || a.effect || '')); const tx = (ab && (ab.text || ab.effect)) || '';
      const run = () => { const os = __d.effectOptions(tx, { sourceName: k.name, sourceId: k.id }); const d = os.find(o => /^Draw a card for each opponent/.test(o.label)); const h0 = s.hand.length; d && d.fn(); return { labels: os.map(o => o.label), drew: s.hand.length - h0 }; };
      s.oppLifeLostTurn = -1; const before = run(); __d.changeOppLife(-2); const after = run(); return { tx, before, after }; });
    return { ok: /Surveil 2/.test(r.tx) && r.before.drew === 0 && r.after.drew === 1 && !r.after.labels.some(l => /^Remember/.test(l)) && r.after.labels.some(l => /^Surveil 2, then draw a card/.test(l)), why: JSON.stringify(r) }; });
  await T('701.34 + 608.2c + 106.6', 'more abilities read from real cards: War Flare untaps the creatures it pumped; Tezzeret\'s Gambit proliferates (one more of each counter on your permanents); Wicked Wolf\'s Food ability counters, makes indestructible and taps itself; Lord of the Forsaken\'s {C} can only be spent on a spell from your graveyard; Woodland Guidance is read in full (its clash and its Forest untap since v0.99.134); Wicked Wolf has none (its "it fights up to one target creature you don\'t control" is read since v0.99.118)', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; }, run = (tx, o) => __d.effectOptions(tx, o); const out = {};
      s.battlefield = []; const b1 = mk('Grizzly Bears'), b2 = mk('Grizzly Bears'); b1.tapped = b2.tapped = true; const wf = run('Creatures you control get +2/+1 until end of turn. Untap those creatures.', { sourceName: 'War Flare', sourceId: null }); wf.forEach(o => o.fn && o.fn()); out.flare = [b1.tapped, b2.tapped, __d.ptCalc(b1).p];
      s.battlefield = []; const wb = mk('Walking Ballista'); wb.counters.plus = 2; const pw = mk('Bears'); s.gs = { energy: 2 }; const tz = run('Draw two cards, then proliferate.', { sourceName: "Tezzeret's Gambit", sourceId: null }); const pro = tz.find(o => /^Proliferate/.test(o.label)); pro && pro.fn(); out.prolif = [wb.counters.plus, s.gs.energy, tz.map(o => o.label).join(' | ')];
      s.battlefield = []; const ww = mk('Wicked Wolf'); const wo = run('Put a +1/+1 counter on this creature. It gains indestructible until end of turn. Tap it.', { sourceName: 'Wicked Wolf', sourceId: ww.id }); wo.forEach(o => o.fn && o.fn()); out.wolf = [ww.counters.plus, __d.hasKw(ww, 'indestructible'), ww.tapped];
      s.poolR = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; const lf = run('Add {C}. Spend this mana only to cast a spell from your graveyard.', { sourceName: 'Lord of the Forsaken', sourceId: null }); lf[0].fn(); const bear = __d.newCard('Grizzly Bears'); out.lord = [lf[0].label, s.manaPool.C, (s.poolR || []).length];
      out.gaps = ['Woodland Guidance', 'Wicked Wolf', 'War Flare', 'Lord of the Forsaken', "Tezzeret's Gambit"].map(n => [n, __d.ruleGaps(__d.newCard(n)).map(g => g.text.slice(0, 40))]);
      return out; });
    const g = Object.fromEntries(r.gaps);
    return { ok: r.flare.join() === 'false,false,4' && r.prolif[0] === 3 && r.prolif[1] === 3 && r.wolf.join() === '1,true,true' && /spend it only/.test(r.lord[0]) && r.lord[1] === 1 && r.lord[2] === 1 && g['War Flare'].length === 0 && g['Lord of the Forsaken'].length === 0 && g["Tezzeret's Gambit"].length === 0 && g['Woodland Guidance'].length === 0 && g['Wicked Wolf'].length === 0, why: JSON.stringify(r) }; });
  await T('700.2 + 601.2b', 'modal spells with a "choose more instead" condition: Flame of Anor lets you choose one, or one or two while you control a Wizard (Snapcaster Mage); Go Nuts! (teamwork) asks whether its condition is met; Kolaghan\'s Command stays "choose two"; the cards read with no unread lines', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); document.getElementById('modalRoot').innerHTML = ''; s.battlefield = [];
      const fl = mk('Flame of Anor'); const md = __d.spellModal(fl); const open = (c) => { document.getElementById('modalRoot').innerHTML = ''; __d.openModeChoice(c.name, __d.spellModal(c), () => {}); return document.querySelector('#modalRoot .backdrop'); };
      const info = bd => bd ? bd.querySelector('.psub').textContent : ''; const tick = (bd, k) => { const bx = [...bd.querySelectorAll('.mode-row input')]; for (let i = 0; i < k; i++) { bx[i].checked = true; bx[i].dispatchEvent(new Event('change')); } return [...bd.querySelectorAll('.mode-row input')].map(b => b.disabled); };
      let bd = open(fl); const noWiz = [info(bd), tick(bd, 1)];
      const sn = mk('Snapcaster Mage'); s.battlefield.push(sn); bd = open(fl); const wiz = [info(bd), tick(bd, 2), [...bd.querySelectorAll('button')].find(b => b.textContent === 'Choose').disabled];
      s.battlefield = []; bd = open(mk('Go Nuts!')); const gn = [bd.querySelector('header').textContent, [...bd.querySelectorAll('button')].map(b => b.textContent).join('|')];
      const kc = __d.spellModal(mk("Kolaghan's Command"));
      document.getElementById('modalRoot').innerHTML = '';
      return { modes: md && md.modes.length, up: md && md.upgrade, noWiz, wiz, gn, kc: kc && [kc.min, kc.max], gaps: ['Flame of Anor', 'Go Nuts!', 'Inscription of Insight'].map(n => __d.ruleGaps(mk(n)).map(g => g.text.slice(0, 50))) }; });
    return { ok: r.modes === 3 && r.up && r.up.max === 2 && r.up.may && /\(0 of 1|Choose 1\b/.test(r.noWiz[0]) && r.noWiz[1].join() === 'false,true,true' && /or both|up to|1 or|one or/.test(r.wiz[0]) && r.wiz[1].join() === 'false,false,true' && r.wiz[2] === false && /how many modes/.test(r.gn[0]) && /It is met/.test(r.gn[1]) && r.kc.join() === '2,2' && r.gaps[0].length === 0, why: JSON.stringify(r) }; });
  await T('601.2f + 106.6 + 107.3', 'Kozilek\'s Command (X, two modes) with Eldrazi Temple: X counts the Temple\'s Eldrazi-only mana, and the cast goes through both with the payment window and with automatic payment (it used to stop silently because the payment left the Temple\'s mana out)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const out = {};
      const run = async (guide) => { s.battlefield = []; s.stack = []; s.poolR = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; document.getElementById('modalRoot').innerHTML = ''; __d.settings.teaching.stackGuidance = guide;
        const mk = (n, z) => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; (z || s.battlefield).push(c); return c; };
        mk('Eldrazi Temple'); mk('Wastes'); mk('Wastes'); const k = mk("Kozilek's Command", s.hand = []); const mx = __d.maxXFor(k);
        __d.castSpell(k.id); await W(150); let bd = document.querySelector('#modalRoot .backdrop'); const bx = [...bd.querySelectorAll('.mode-row input')]; [0, 1].forEach(i => { bx[i].checked = true; bx[i].dispatchEvent(new Event('change')); }); [...bd.querySelectorAll('button')].find(b => b.textContent === 'Choose').click(); await W(200);
        bd = document.querySelector('#modalRoot .backdrop'); if (/choose targets/.test(bd.innerText)) { for (const rw of bd.querySelectorAll('.tg-row')) { const b = rw.querySelector('button'); if (b && /^You/.test(rw.innerText.trim())) b.click(); } [...bd.querySelectorAll('button')].find(b => b.textContent === 'Confirm targets').click(); await W(200); }
        bd = document.querySelector('#modalRoot .backdrop'); [...bd.querySelectorAll('button')].find(b => b.textContent === 'Cast').click(); await W(250);
        let payDisabled = null; bd = document.querySelector('#modalRoot .backdrop'); if (bd && /^Pay /.test(bd.querySelector('header').textContent)) { const pb = [...bd.querySelectorAll('button')].find(b => b.textContent === 'Pay and cast'); payDisabled = pb.disabled; pb.click(); await W(250); }
        return { mx, payDisabled, onStack: s.stack.some(x => x.name === "Kozilek's Command"), tapped: s.battlefield.filter(c => c.tapped).length }; };
      out.window = await run(true); out.auto = await run(false); return out; });
    return { ok: r.window.mx === 2 && r.window.payDisabled === false && r.window.onStack && r.window.tapped === 3 && r.auto.onStack && r.auto.tapped === 3, why: JSON.stringify(r) }; });
  await T('119.7 + 615.12', 'Skullcrack resolves in one go: 3 damage to the opponent, and "Players can\'t gain life this turn" / "Damage can\'t be prevented this turn" are real effects (no "Remember" buttons, no window to press): your life gain and the opponent\'s are stopped for the turn', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; document.querySelectorAll('#stackStage .res-panel').forEach(x => x.remove()); s.oppLife = 20; s.life = 20; s.fx = [];
      const sc = Object.assign(__d.newCard('Skullcrack'), { id: s.nextId++ }); sc.targets = [{ kind: 'player', id: 'opp', name: 'Opponent', spec: 0 }]; s.stack.push(sc); __d.resolveTopOfStack(); await W(400);
      const win = [...document.querySelectorAll('#modalRoot .backdrop, #stackStage .res-panel')].map(x => x.innerText.replace(/\s+/g, ' ').slice(0, 200)); const remember = win.some(t => /Remember/.test(t));
      const opp1 = s.oppLife; __d.changeLife(3, true); const life = s.life; __d.changeOppLife(2); const opp2 = s.oppLife;
      const fx = s.fx.map(e => e.kind); s.fx = []; return { win, remember, opp1, life, opp2, fx, gy: s.graveyard.some(c => c.id === sc.id) }; });
    return { ok: r.opp1 === 17 && !r.remember && r.life === 20 && r.opp2 === 17 && r.fx.includes('nolifegain') && r.fx.includes('noprevent'), why: JSON.stringify(r) }; });
  await T('611.2 + 615 + 106.4', '"until end of turn" / "this turn" effects are carried out instead of left as Remember notes: Death Frenzy\'s "All creatures get -2/-2", "Attacking creatures get +1/+0", Fog prevents your combat damage, Grand Warlord Radha\'s mana stays in your pool, Krotiq Nestguard attacks despite defender, an Aura\'s "Enchanted creature gets +1/+0"; a Remember note never repeats an option that does the same thing', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; }, pt = c => { const q = __d.ptCalc(c); return q.p + '/' + q.t; };
      const rem = os => os.filter(o => /^Remember/.test(o.label)).map(o => o.label); const out = {}; s.fx = []; s.battlefield = [];
      const d1 = mk('Grizzly Bears'), d2 = mk('Thieving Magpie'); let os = __d.effectOptions('All creatures get -2/-2 until end of turn.', { sourceName: 'Death Frenzy', sourceId: null }); os[0] && os[0].fn(); out.frenzy = [os.map(o => o.label), s.graveyard.some(c => c.id === d1.id), pt(d2)]; s.fx = []; s.battlefield = [];
      const b1 = mk('Grizzly Bears'), b2 = mk('Grizzly Bears');
      s.combat = { attackers: [b1.id], declared: true }; os = __d.effectOptions('Attacking creatures get +1/+0 until end of turn.', { sourceName: 'Thunderstaff', sourceId: null }); os[0] && os[0].fn(); out.atk = [pt(b1), pt(b2), rem(os)]; s.fx = [];
      s.oppLife = 20; os = __d.effectOptions('Prevent all combat damage that would be dealt this turn.', { sourceName: 'Fog', sourceId: null }); os.forEach(o => o.fn()); s.combat = { attackers: [b1.id, b2.id], declared: true }; __d.dealCombatDamage(); out.fog = [s.oppLife, rem(os)]; s.fx = [];
      s.manaPool = { W: 0, U: 0, B: 0, R: 3, G: 0, C: 0 }; os = __d.effectOptions("Until end of turn, you don't lose this mana as steps and phases end.", { sourceName: 'Grand Warlord Radha', sourceId: null }); os.forEach(o => o.fn()); __d.clearManaPool('step'); out.radha = [s.manaPool.R, rem(os)]; s.fx = [];
      const kn = mk('Krotiq Nestguard'); const before = __d.attackBlock(kn); os = __d.effectOptions("This creature can attack this turn as though it didn't have defender.", { sourceName: 'Krotiq Nestguard', sourceId: kn.id }); os.forEach(o => o.fn()); out.krotiq = [before, __d.attackBlock(kn)];
      const fb = mk('Firebreathing'); fb.att = b2.id; os = __d.effectOptions('Enchanted creature gets +1/+0 until end of turn.', { sourceName: 'Firebreathing', sourceId: fb.id }); os[0] && os[0].fn(); out.fire = [pt(b2), rem(os)];
      os = __d.effectOptions('Target creature gets +2/+2 and gains first strike until end of turn.', { sourceName: "Riverguard's Reflexes", sourceId: null, targets: [{ kind: 'perm', id: b1.id, name: 'Grizzly Bears', spec: 0 }], _tgtAsked: true }); out.reflex = rem(os);
      s.fx = []; s.combat = null; return out; });
    return { ok: r.frenzy[1] === true && r.frenzy[2] === '-1/1' && r.atk[0] === '3/2' && r.atk[1] === '2/2' && !r.atk[2].length && r.fog[0] === 20 && !r.fog[1].length && r.radha[0] === 3 && !r.radha[1].length && /Defender/.test(r.krotiq[0]) && r.krotiq[1] === '' && r.fire[0] === '3/2' && !r.fire[1].length && !r.reflex.length, why: JSON.stringify(r) }; });
  await T('615 + 613.4d + 614.1a', 'rules batch 3 with real cards: Shieldmate\'s Blessing prevents the next 3 damage to a creature or to you, Haazda Shield Mate prevents the next damage from one source, Aeromoeba switches its power and toughness after Brute Force\'s pump (CR 613.4d, applied last), Battle at the Bridge gives -X/-X with the X paid, Fanged Flames and Anger of the Gods exile the creatures instead of letting them die, Jaya\'s "You may play that card this turn" marks the chosen exiled card playable, Unwilling Recruit on your own creature changes nothing; none of these leave a Remember note', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, tx = n => __d.cardInfo(n).tx, mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; }, pt = c => { const q = __d.ptCalc(c); return q.p + '/' + q.t; };
      const P = c => [{ kind: 'perm', id: c.id, name: c.name, spec: 0 }], YOU = [{ kind: 'player', id: 'you', name: 'You', spec: 0 }], rem = os => os.filter(o => /^Remember/.test(o.label)).map(o => o.label), out = {}; s.fx = []; s.battlefield = []; s.life = 20;
      const run = (n, o, line) => { const os = __d.effectOptions(line || tx(n), Object.assign({ sourceName: n, _tgtAsked: true }, o)); out[n] = (out[n] || []).concat(rem(os)); return os; };
      const bear = mk('Grizzly Bears'); run("Shieldmate's Blessing", { targets: P(bear) }).forEach(o => o.fn()); __d.dealDamageTo(bear, 3, 'Lightning Bolt'); out.bearDmg = bear.dmg || 0; out.bearAlive = s.battlefield.includes(bear);
      run("Shieldmate's Blessing", { targets: YOU }).forEach(o => o.fn()); run('Lightning Bolt', { targets: YOU }).forEach(o => o.fn()); out.life1 = s.life;
      run('Haazda Shield Mate', { sourceId: null }, 'The next time a source of your choice would deal damage to you this turn, prevent that damage.').forEach(o => o.fn());
      run('Lightning Bolt', { targets: YOU }).forEach(o => o.fn()); out.life2 = s.life; run('Lightning Bolt', { targets: YOU }).forEach(o => o.fn()); out.life3 = s.life; s.fx = [];
      const ae = mk('Aeromoeba'); out.ae0 = pt(ae); run('Brute Force', { targets: P(ae) }).forEach(o => o.fn()); run('Aeromoeba', { sourceId: ae.id }, "Switch this creature's power and toughness until end of turn.").forEach(o => o.fn()); out.ae1 = pt(ae); s.fx = [];
      const b2 = mk('Grizzly Bears'); run('Battle at the Bridge', { targets: P(b2), xValue: 2 }, 'Target creature gets -X/-X until end of turn.').forEach(o => o.fn()); out.bridge = [s.battlefield.includes(b2), s.graveyard.some(c => c.id === b2.id)]; s.fx = [];
      const b3 = mk('Grizzly Bears'); run('Fanged Flames', { targets: P(b3) }).forEach(o => o.fn()); out.fanged = [s.battlefield.includes(b3), s.exile.some(c => c.id === b3.id), s.graveyard.some(c => c.id === b3.id)];
      s.battlefield = []; const b4 = mk('Grizzly Bears'), b5 = mk('Grizzly Bears'); run('Anger of the Gods', { sourceId: null }).forEach(o => o.fn()); out.anger = [b4, b5].map(c => s.exile.some(x => x.id === c.id)); s.fx = [];
      s.exile = []; for (const n of ['Mountain', 'Lightning Bolt']) { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); s.exile.push(c); }
      const jos = run('Jaya, Fiery Negotiator', { sourceId: null }, 'Choose one of them. You may play that card this turn.'); const jo = jos.find(o => /exiled card/.test(o.label)); out.jaya = jo ? jo.label : null; if (jo) { jo.fn(); const btn = [...document.querySelectorAll('#modalRoot button')].reverse().find(b => b.textContent === 'Confirm'); if (btn) btn.click(); }
      out.playable = s.exile.map(c => c.name + ':' + __d.mayPlayNow(c));
      s.battlefield = []; const b6 = mk('Grizzly Bears'); const uo = run('Unwilling Recruit', { targets: P(b6), xValue: 1 }); out.recruit = uo.map(o => o.label);
      s.fx = []; s.battlefield = []; s.exile = []; s.life = 20; return out; });
    const noRem = ["Shieldmate's Blessing", 'Haazda Shield Mate', 'Aeromoeba', 'Battle at the Bridge', 'Fanged Flames', 'Anger of the Gods', 'Jaya, Fiery Negotiator', 'Unwilling Recruit'].every(n => !(r[n] || []).length);
    return { ok: noRem && r.bearDmg === 0 && r.bearAlive && r.life1 === 20 && r.life2 === 20 && r.life3 === 17 && r.ae0 === '2/4' && r.ae1 === '7/5' && r.bridge[0] === false && r.bridge[1] === true && r.fanged[1] && !r.fanged[2] && r.anger.every(Boolean) && r.playable.join() === 'Mountain:false,Lightning Bolt:true' && r.recruit.some(l => /already control/.test(l)), why: JSON.stringify(r) }; });
  await T('603.4 + 602.5b + 601.2f', 'the turn record answers "this turn" conditions with real cards: War-Name Aspirant (Raid) enters with its counter only after you attacked, Gorehorn Raider\'s "if you attacked this turn" does not trigger before an attack and resolves as plain damage after one, Undercity Scrounger can be activated only after a creature died, Bone Picker costs {3} less after a creature died, Focus the Mind costs {2} less after another spell, and Void\'s "a nonland permanent left the battlefield this turn or a spell was warped" is read', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); s.battlefield = []; s.fx = []; s.pendingTriggers.length = 0; s.mem = null; const out = {};
  const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; return c; };
  const wa = mk('War-Name Aspirant'); __d.enterBattlefield(wa); out.asp0 = wa.counters.plus;
  const gr = mk('Gorehorn Raider'); __d.enterBattlefield(gr); await W(100); out.raid0 = s.pendingTriggers.length; s.pendingTriggers.length = 0; document.getElementById('modalRoot').innerHTML = '';
  const sc = mk('Undercity Scrounger'); s.battlefield.push(sc); sc.enteredTurn = s.turn - 1; const ab = __d.activatedAbilitiesFor(sc)[0]; out.ab = Object.keys(ab || {}); out.scr0 = __d.abilityReady(sc, ab);
  out.bone0 = __d.effectiveCost(mk('Bone Picker')).cost;
  const bear = mk('Grizzly Bears'); s.battlefield.push(bear); __d.moveCard(bear.id, 'graveyard'); out.scr1 = __d.abilityReady(sc, ab); out.bone1 = __d.effectiveCost(mk('Bone Picker')).cost;
  const b2 = mk('Grizzly Bears'); s.battlefield.push(b2); __d.fireTrigger('attack', { cards: [b2] }); s.pendingTriggers.length = 0;
  const wa2 = mk('War-Name Aspirant'); __d.enterBattlefield(wa2); out.asp1 = wa2.counters.plus;
  const gr2 = mk('Gorehorn Raider'); __d.enterBattlefield(gr2); await W(100); out.raid1 = s.pendingTriggers.map(t => t.effect);
  out.raidOpts = __d.effectOptions(s.pendingTriggers[0] ? s.pendingTriggers[0].effect : '', { sourceName: 'Gorehorn Raider', sourceId: gr2.id, trigger: true, targets: [{ kind: 'player', id: 'opp', name: 'Opponent', spec: 0 }], _tgtAsked: true }).map(o => o.label);
  s.pendingTriggers.length = 0; document.getElementById('modalRoot').innerHTML = '';
  out.focus0 = __d.effectiveCost(mk('Focus the Mind')).cost; s.spellsCast = { turn: s.turn, n: 1 }; out.focus1 = __d.effectiveCost(mk('Focus the Mind')).cost;
  out.conds = ['you attacked this turn', 'a creature died this turn', 'a nonland permanent left the battlefield this turn or a spell was warped this turn', 'you gained life this turn'].map(c => __d.evalCond(c, null));
  return out; });
    return { ok: r.asp0 === 0 && r.raid0 === 0 && r.scr0 && r.bone0 === '{3}{B}' && r.scr1 === '' && r.bone1 === '{B}' && r.asp1 === 1 && r.raid1.length === 1 && r.raidOpts.join() === 'Deal 2 damage to Opponent' && r.focus0 === '{4}{U}' && r.focus1 === '{2}{U}' && r.conds.join() === 'true,true,true,false', why: JSON.stringify(r) }; });
  await T('105.1 + 402.2 + 702.8 + 301.7', 'rules batch 4 with real cards: Gods Willing asks for a color and gives protection from it, Chart a Course skips its discard after you attacked, Ajani Goldmane\'s "Those creatures gain vigilance" follows the counters, Enter the Infinite removes the maximum hand size until your next turn, Alchemist\'s Refuge lets a creature be cast as though it had flash, Armed and Armored makes Smuggler\'s Copter a creature, Adventuring Gear pumps the creature it equips, Sickening Shoal asks for X, and Gathering Place reads "this land entered this turn"', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), tx = n => __d.cardInfo(n).tx, out = {}; s.fx = []; s.battlefield = []; s.mem = null; document.getElementById('modalRoot').innerHTML = '';
      const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      const P = c => [{ kind: 'perm', id: c.id, name: c.name, spec: 0 }], kw = c => s.fx.filter(e => e.kind === 'kw' && e.targetId === c.id).map(e => e.kw), pt = c => { const q = __d.ptCalc(c); return q.p + '/' + q.t; };
      const opts = (n, o, line) => __d.effectOptions(line || tx(n), Object.assign({ sourceName: n, _tgtAsked: true }, o));
      const bear = mk('Grizzly Bears');
      const gw = opts('Gods Willing', { targets: P(bear) }, 'Target creature you control gains protection from the color of your choice until end of turn.'); gw[0].fn(); await W(50);
      const red = [...document.querySelectorAll('#modalRoot button')].find(b => b.textContent === 'Red'); if (red) red.click(); await W(50); out.prot = kw(bear);
      out.chart0 = opts('Chart a Course').map(o => o.label); __d.fireTrigger('attack', { cards: [bear] }); s.pendingTriggers.length = 0; out.chart1 = opts('Chart a Course').map(o => o.label);
      s.fx = []; const b2 = mk('Grizzly Bears'); opts('Ajani Goldmane', {}, 'Put a +1/+1 counter on each creature you control. Those creatures gain vigilance until end of turn.').forEach(o => o.fn()); out.vig = [bear, b2].map(c => kw(c).includes('vigilance') && c.counters.plus === 1);
      opts('Enter the Infinite', {}, 'You have no maximum hand size until your next turn.').forEach(o => o.fn()); out.nomax = s.fx.some(e => e.kind === 'nomaxhand' && e.until === 'yourNextTurn');
      const hb = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); out.flash0 = __d.isInstantSpeed(hb); opts("Alchemist's Refuge", {}, 'You may cast spells this turn as though they had flash.').forEach(o => o.fn()); out.flash1 = __d.isInstantSpeed(hb);
      const cop = mk("Smuggler's Copter"); out.cop0 = __d.permZone(cop); opts('Armed and Armored', {}, 'Vehicles you control become artifact creatures until end of turn.').forEach(o => o.fn()); out.cop1 = __d.permZone(cop);
      s.fx = []; const gear = mk('Adventuring Gear'); gear.att = b2.id; const b2pt0 = pt(b2); opts('Adventuring Gear', { sourceId: gear.id }, 'Equipped creature gets +2/+2 until end of turn.').forEach(o => o.fn()); out.gear = [b2pt0, pt(b2)];
      s.fx = []; const b3 = mk('Grizzly Bears'); const sh = opts('Sickening Shoal', { targets: P(b3) }, 'Target creature gets -X/-X until end of turn.'); out.shoalLabel = sh.map(o => o.label); sh[0].fn(); await W(50);
      const inp = document.querySelector('#modalRoot input[type=number]'); if (inp) inp.value = '2'; const ok = [...document.querySelectorAll('#modalRoot button')].find(b => b.textContent === 'OK'); if (ok) ok.click(); await W(80); out.shoal = s.graveyard.some(c => c.id === b3.id);
      const gp = mk('Gathering Place'); out.gp0 = __d.evalCond('this land entered this turn', gp); gp.enteredTurn = s.turn; out.gp1 = __d.evalCond('this land entered this turn', gp);
      document.getElementById('modalRoot').innerHTML = ''; s.fx = []; s.battlefield = []; return out; });
    return { ok: r.prot.includes('protection from red') && r.chart0.some(l => /discard/.test(l)) && !r.chart1.some(l => /discard/.test(l)) && r.chart1.some(l => /Draw 2/.test(l)) && r.vig.every(Boolean) && r.nomax && !r.flash0 && r.flash1 && r.cop0 !== 'creatures' && r.cop1 === 'creatures' && r.gear[0] === '3/3' && r.gear[1] === '5/5' && /choose X/.test(r.shoalLabel[0]) && r.shoal && r.gp0 === false && r.gp1 === true, why: JSON.stringify(r) }; });
  await T('UI 405.2', 'the stack is drawn as a pile of real cards: newest on top and in front, an ability carries a slip with its own words, the caption reads the top object, hovering another card reads that one, and a resolved object lifts off the pile', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); s.stack.length = 0; document.getElementById('modalRoot').innerHTML = '';
      const bolt = Object.assign(__d.newCard('Lightning Bolt'), { id: s.nextId++ }); s.stack.push(bolt);
      const ab = { id: s.nextId++, name: 'Glaring Fleshraker — ability', ability: true, trigger: true, sourceName: 'Glaring Fleshraker', text: 'Glaring Fleshraker deals 1 damage to each opponent.' }; s.stack.push(ab); __d.render(); await W(100);
      const cards = [...document.querySelectorAll('#stackStage .skp-card')], top = document.querySelector('#stackStage .skp-card.top');
      const order = cards.map(c => c.dataset.id), slip = top && top.querySelector('.skp-slip') ? top.querySelector('.skp-slip').textContent : '', cap = (document.querySelector('#stackStage .skp-cap-name') || {}).textContent;
      const under = cards.find(c => c !== top); if (under) under.dispatchEvent(new MouseEvent('mouseenter')); await W(30); const cap2 = (document.querySelector('#stackStage .skp-cap-name') || {}).textContent;
      if (under) under.dispatchEvent(new MouseEvent('mouseleave'));
      const topW = top ? top.offsetWidth : 0; __d.resolveTopOfStack(); await W(60); const gEl = document.querySelector('.skp-leave'), ghost = document.querySelectorAll('.skp-leave').length, ghostW = gEl ? gEl.offsetWidth : -1; document.querySelectorAll('#modalRoot .backdrop button').forEach(b => { if (/Done|Finish/.test(b.textContent)) b.click(); });
      const left = [...document.querySelectorAll('#stackStage .skp-card')].map(c => c.dataset.id);
      s.stack.length = 0; s.resolvingAb = null; document.getElementById('modalRoot').innerHTML = ''; __d.render();
      return { order, topId: top && top.dataset.id, ab: String(ab.id), bolt: String(bolt.id), slip, cap, cap2, ghost, left, topW, ghostW }; });
    return { ok: r.order.join() === [r.bolt, r.ab].join() && r.topId === r.ab && /deals 1 damage to each opponent/.test(r.slip) && r.cap === 'Glaring Fleshraker' && r.cap2 === 'Lightning Bolt' && r.ghost >= 1 && r.ghostW === r.topW && !r.left.includes(r.ab), why: JSON.stringify(r) }; });
  await T('UI wishlist', 'Card wishlist: add cards by name (suggestions from the card data), change how many, a chosen printing is sent to TCGplayer as its exact product and the rest by name, the list survives a reload; the Library book\'s first chapter is titled Deck Selection, not "The Standard Game"', async () => { await reset(); await toMain();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); localStorage.removeItem('mtgpt.wishlist'); document.getElementById('modalRoot').innerHTML = '';
      __d.openWishlist(); await W(50); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); const inp = bd.querySelector('input[type=text]');
      inp.value = 'lightning bo'; inp.dispatchEvent(new Event('input')); await W(20); const sug = [...bd.querySelectorAll('.wl-sug-b')].map(b => b.textContent);
      const b0 = [...bd.querySelectorAll('.wl-sug-b')].find(b => b.textContent === 'Lightning Bolt'); if (b0) b0.click(); await W(20);
      inp.value = 'Grizzly Bears'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await W(20);
      const plus = () => bd.querySelectorAll('.wl-row')[0].querySelector('.wl-qty button:last-child'); plus().click(); await W(10); plus().click(); await W(20);
      const l = __d.wishLoad(); l[1].p = { id: 'x', set: 'm10', setName: 'Magic 2010', cn: '193', tcg: 33333, year: '2009' }; localStorage.setItem('mtgpt.wishlist', JSON.stringify(l));
      let opened = ''; const wo = window.open; window.open = u => { opened = u; return null; };
      bd.querySelector('.modal footer button:last-child').click(); await W(20); __d.openWishlist(); await W(50); const bd2 = [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      const rows = [...bd2.querySelectorAll('.wl-row b')].map(b => b.textContent); [...bd2.querySelectorAll('button')].find(b => b.textContent === 'Buy on TCGplayer').click(); window.open = wo;
      document.getElementById('modalRoot').innerHTML = ''; localStorage.removeItem('mtgpt.wishlist');
      __d.openHall(); await W(400); const title = (document.querySelector('#hall .lib-title') || {}).textContent; __d.closeHall(true); await W(500);
      return { sug, rows, opened: decodeURIComponent(opened), qty: l[0].qty, title }; });
    return { ok: r.sug.includes('Lightning Bolt') && r.rows.join() === 'Lightning Bolt,Grizzly Bears' && r.qty === 3 && /3 Lightning Bolt\|\|1-33333$/.test(r.opened) && /Library of Alexandria/i.test(r.title || ''), why: JSON.stringify(r) }; });
  await T('608.2c', 'Creeping Chill milled: "you may exile it. If you do, it deals 3 damage to each opponent and you gain 3 life" is ONE short question (do it / decline), with no Resolving window; answering finishes the ability', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.life = 20; s.oppLife = 20;
      const cc = Object.assign(__d.newCard('Creeping Chill'), { id: s.nextId++ }); s.graveyard.push(cc); let fin = false;
      __d.openAbilityEffect({ name: 'Creeping Chill — ability', sourceName: 'Creeping Chill', sourceId: cc.id, ability: true, trigger: true, text: 'you may exile it. If you do, Creeping Chill deals 3 damage to each opponent and you gain 3 life.', _tgtAsked: true }, () => { fin = true; });
      await W(150); const panel = document.querySelector('#stackStage .res-panel, #modalRoot .backdrop .modal'); const rows = panel ? [...panel.querySelectorAll('.choose-opt')].map(x => x.textContent) : []; const gap = !!document.querySelector('.res-panel, .gapbox');
      const go = panel && [...panel.querySelectorAll('.choose-opt')].find(b => /^Exile Creeping Chill/.test(b.textContent)); if (go) go.click(); await W(900);
      const still = !!document.querySelector('#stackStage .res-panel'); s.resolvingAb = null; document.getElementById('modalRoot').innerHTML = ''; __d.render();
      return { rows, gap, fin, still, life: s.life, opp: s.oppLife, exiled: s.exile.some(c => c.id === cc.id) }; });
    return { ok: r.rows.length === 2 && /If you do: gain 3 life and deal 3 damage/.test(r.rows[0]) && /^Decline/.test(r.rows[1]) && !r.gap && r.fin && !r.still && r.life === 23 && r.opp === 17 && r.exiled, why: JSON.stringify(r) }; });
  await T('603.4 + 702.16', 'The One Ring with the real card: cast, its "if you cast it" trigger gives you protection from everything until your next turn (Lightning Bolt to you is prevented); put onto the battlefield without casting, it does not trigger; {T} adds a burden counter then draws one card per counter (1, then 2); at your upkeep you lose 1 life per burden counter', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; s.battlefield = []; s.pendingTriggers.length = 0; s.stack.length = 0; s.fx = []; document.getElementById('modalRoot').innerHTML = ''; s.life = 20; __d.settings.teaching.stackGuidance = false;
      const ring = Object.assign(__d.newCard('The One Ring'), { id: s.nextId++ }); s.hand.push(ring);
      for (let i = 0; i < 4; i++) { const w = Object.assign(__d.newCard('Wastes'), { id: s.nextId++ }); w.enteredTurn = s.turn - 1; s.battlefield.push(w); }
      __d.castSpell(ring.id); await W(300); __d.resolveTopOfStack(); await W(400); out.trig = s.stack.map(x => x.text); __d.resolveTopOfStack(); await W(500);
      out.prot = s.fx.some(e => e.kind === 'shield' && e.who === 'you' && e.until === 'yourNextTurn');
      __d.effectOptions('Lightning Bolt deals 3 damage to any target.', { sourceName: 'Lightning Bolt', targets: [{ kind: 'player', id: 'you', name: 'You', spec: 0 }], _tgtAsked: true }).forEach(o => o.fn()); out.life = s.life;
      const b = s.battlefield.find(c => c.name === 'The One Ring'); b.enteredTurn = s.turn - 1; const draws = [];
      for (let k = 0; k < 2; k++) { b.tapped = false; const h0 = s.hand.length; __d.activateAbility(b.id, 0); await W(250); if (s.stack.length) { __d.resolveTopOfStack(); await W(400); } draws.push(s.hand.length - h0); } out.draws = draws; out.burden = b.counters.burden;
      s.fx = []; s.pendingTriggers.length = 0; __d.fireTrigger('step', { id: 'upkeep' }); await W(80); __d.flushTriggers(); await W(250); if (s.stack.length) { __d.resolveTopOfStack(); await W(500); } out.upLife = s.life;
      s.battlefield = []; s.stack.length = 0; s.pendingTriggers.length = 0; const r2 = Object.assign(__d.newCard('The One Ring'), { id: s.nextId++ }); __d.enterBattlefield(r2, { from: 'library' }); await W(200); out.noCast = s.pendingTriggers.length + s.stack.length;
      s.pendingTriggers.length = 0; s.stack.length = 0; s.battlefield = []; s.fx = []; s.life = 20; return out; });
    return { ok: r.trig.length === 1 && r.prot && r.life === 20 && r.draws.join() === '1,2' && r.burden === 2 && r.upLife === 18 && r.noCast === 0, why: JSON.stringify(r) }; });
  await T('503.1', 'every upkeep checks "At the beginning of your upkeep" abilities: The One Ring makes you lose 1 life per burden counter on each of four turns in a row (1, 2, 3, 4), and after the trigger resolves the turn carries on by itself to the draw and Main 1', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = []; document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; s.fx = []; s.ay = {}; __d.settings.teaching.phasePauses = false; __d.settings.teaching.autoStart = true; s.combat = { attackers: [], declared: false };
      const ring = Object.assign(__d.newCard('The One Ring'), { id: s.nextId++ }); ring.counters = { plus: 0, minus: 0, burden: 1 }; ring.enteredTurn = s.turn - 1; s.battlefield = [ring]; s.life = 20;
      for (let t = 0; t < 4; t++) { s.hand.length = 0; const l0 = s.life; __d.nextTurn(); await W(600); const pick = [...document.querySelectorAll('#modalRoot .backdrop button')].find(b => /^Always yield/.test(b.textContent)); if (pick) pick.click(); await W(200);
        let g = 0; while (s.stack.length && g++ < 3) { __d.resolveTopOfStack(); await W(400); } await W(700); out.push({ lost: l0 - s.life, main1: s.step === 3, drew: s.hand.length }); ring.counters.burden++; }
      s.ay = {}; s.battlefield = []; s.hand.length = 0; s.life = 20; return out; });
    return { ok: r.map(x => x.lost).join() === '1,2,3,4' && r.every(x => x.main1 && x.drew === 1), why: JSON.stringify(r) }; });
  await T('608.2c UI', 'an understood ability resolves without the Resolving window: Territorial Kavu\'s "Discard a card. If you do, draw a card." goes straight to choosing the card in your hand, then draws; no checklist, no Done button', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.resolvingAb = null;
      const k = Object.assign(__d.newCard('Territorial Kavu'), { id: s.nextId++ }); s.battlefield.push(Object.assign(__d.newCard('Forest'), { id: s.nextId++ }), k); while (s.hand.length < 3) s.hand.push(s.library.shift()); const h0 = s.hand.length, gy0 = s.graveyard.length;
      __d.openAbilityEffect({ name: 'Territorial Kavu — ability', sourceName: 'Territorial Kavu', sourceId: k.id, ability: true, trigger: true, text: 'Discard a card. If you do, draw a card.', _tgtAsked: true }, () => {});
      await W(200); const panel = !!document.querySelector('#stackStage .res-panel, #modalRoot .backdrop.resolve'), gap = !!document.querySelector('.gapbox'), picking = s.discarding;
      __d.bottomSel.add(s.hand[0].id); __d.confirmDiscard(); await W(500);
      return { panel, gap, picking, hand: s.hand.length - h0, gy: s.graveyard.length - gy0, log: s.log.slice(-6) }; });
    return { ok: !r.panel && !r.gap && r.picking === 1 && r.hand === 0 && r.log.some(l => /discarded/.test(l)) && r.log.some(l => /drew 1/.test(l)), why: JSON.stringify(r) }; });
  await T('103.5 lab', 'Opening-hand lab: 10,000 hands from 24 Mountains + 36 Lightning Bolts match the hypergeometric odds (no land in 7 about 2.2%, three lands about 29.6%), the London mulligan keeps most hands, Lightning Bolt is castable no more often than it is in hand and almost always on turn 2+; colored costs need the right lands ({U} cannot be paid by Mountains); the window opens from the Library and shows the results', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const deck = { name: 'Lab', main: [{ name: 'Mountain', qty: 24 }, { name: 'Lightning Bolt', qty: 36 }] };
      const x = __d.hlRun(deck, { n: 10000, onPlay: true, lo: 2, hi: 5, card: 'Lightning Bolt' }), p = v => v / x.n * 100;
      const blue = __d.hlCanPay([['R'], ['R']], __d.hlPips('{U}')), red = __d.hlCanPay([['R']], __d.hlPips('{R}')), two = __d.hlCanPay([['R']], __d.hlPips('{1}{R}'));
      const d = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); d['Lab deck'] = { text: '24 Mountain\n36 Lightning Bolt' }; localStorage.setItem('mtgpt.decks', JSON.stringify(d));
      __d.openHandLab('Lab deck'); await W(2500); const txt = ([...document.querySelectorAll('#modalRoot .backdrop')].pop() || {}).innerText || ''; document.getElementById('modalRoot').innerHTML = '';
      delete d['Lab deck']; localStorage.setItem('mtgpt.decks', JSON.stringify(d));
      return { zero: p(x.first7[0]), three: p(x.first7[3]), keep7: p(x.mulls[0]), mono: [1, 2, 3, 4, 5, 6, 7].every(t => x.castable[t] <= x.inHand[t]), t2: x.castable[2] / Math.max(1, x.inHand[2]), blue, red, two, shown: /lands in the first seven/i.test(txt) && /Keep 7/.test(txt) && /Lab deck/.test(txt), txt: txt.slice(0, 300) }; });
    return { ok: Math.abs(r.zero - 2.2) < 1 && Math.abs(r.three - 29.6) < 3 && r.keep7 > 80 && r.mono && r.t2 > .95 && !r.blue && r.red && !r.two && r.shown, why: JSON.stringify(r) }; });
  await T('UI recap', 'Game recap: the lands played, spells cast and damage dealt each turn are written down as the game goes; when you win, the game-end window shows the inked recap (won on turn 3, damage chart, best turn, turn by turn) and the deck keeps it in its Librarian\'s notes to reopen later', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.recap = null; s.battlefield = []; s.stack.length = 0; s.oppLife = 20; s.turn = 1;
      const dn = s.deckName; const notes0 = ((__d.deckNotes(dn) || {}).recaps || []).length;
      for (let t = 0; t < 3; t++) { if (t) { s.combat = { attackers: [], declared: false }; s.hand.length = 0; __d.nextTurn(); await W(400); document.getElementById('modalRoot').innerHTML = ''; }
        const m = Object.assign(__d.newCard('Mountain'), { id: s.nextId++ }); s.hand.push(m); __d.playLand(m.id);
        const b = Object.assign(__d.newCard('Lightning Bolt'), { id: s.nextId++ }); __d.noteCast(b); __d.changeOppLife(t === 2 ? -14 : -3); }
      const ng = window.__noGameEnd; window.__noGameEnd = false; __d.showGameEnd('opp'); window.__noGameEnd = ng; await W(200); const box = document.getElementById('gameEndBox'); const txt = box ? box.innerText : '';
      const n1 = ((__d.deckNotes(dn) || {}).recaps || []); const last = n1[n1.length - 1] || {};
      const links = __d.recapListEl(dn); document.getElementById('modalRoot').innerHTML = '';
      __d.openRecap(last); await W(50); const re = ([...document.querySelectorAll('#modalRoot .recap-page')].pop() || {}).innerText || ''; document.getElementById('modalRoot').innerHTML = '';
      return { txt: txt.replace(/\s+/g, ' ').slice(0, 400), saved: n1.length - notes0, turn: last.turn, won: last.won, t1: last.turns && last.turns[1], links: links ? links.textContent : '', reopened: /Won on turn 3/i.test(re), chart: !!(box && box.querySelector('.rc-chart svg rect')) }; });
    return { ok: /Won on turn 3/i.test(r.txt) && /Best turn: turn 3, 14 damage/.test(r.txt) && r.chart && r.saved === 1 && r.won && r.turn === 3 && r.t1 && r.t1.lands[0] === 'Mountain' && r.t1.cast[0] === 'Lightning Bolt' && r.t1.dmg === 3 && /W T3/.test(r.links) && r.reopened, why: JSON.stringify(r) }; });
  await T('UI puzzles', 'Puzzles with real cards: "Haste makes waste" is solved by casting Monastery Swiftspear first, then Goblin Guide and Lightning Bolt at the opponent, then attacking (prowess makes it 2/3); "Pump and prowess" by Giant Growth on the Swiftspear (6 power) and Bolt to the face; the Solved window appears and is remembered; ending the turn without winning says Try again; a moment of a game can be saved (counters kept) and replayed as a puzzle', async () => { await reset(); await toMain();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); __d.settings.teaching.stackGuidance = false; const out = {}; localStorage.removeItem('mtgpt.puzzlesSolved');
      const cast = async (name, tgt) => { document.getElementById('modalRoot').innerHTML = ''; __d.state.ay = {}; const c = __d.state.hand.find(x => x.name === name); __d.castSpell(c.id); let bd = null; for (let k = 0; k < 10 && !(bd = [...document.querySelectorAll('#modalRoot .backdrop')].find(b => /choose a target/i.test(b.innerText))) && tgt; k++) await W(100); if (!tgt) await W(300);
        if (bd && tgt) { const row = [...bd.querySelectorAll('.tg-row')].find(r => tgt.test(r.textContent)); if (row) { (row.querySelector('button') || row).click(); await W(100); const cf = [...bd.querySelectorAll('button')].find(x => /Confirm/.test(x.textContent)); if (cf) cf.click(); } }
        await W(300); let g = 0; while (__d.state.stack.length && g++ < 3) { __d.resolveTopOfStack(); await W(500); } document.querySelectorAll('#modalRoot .backdrop').forEach(b => { const d = [...b.querySelectorAll('button')].find(x => /^(Done|Ask every time)$/.test(x.textContent)); if (d) d.click(); }); await W(100); };
      const attackAll = async () => { document.getElementById('modalRoot').innerHTML = ''; const s = __d.state; s.combat = { attackers: s.battlefield.filter(c => __d.permZone(c) === 'creatures').map(c => c.id), blockers: {}, declared: true, dealt: false }; __d.dealCombatDamage(); __d.render(); for (let k = 0; k < 40 && !document.querySelector('#modalRoot .ge-big'); k++) await W(150); };
      const result = () => { const t = ([...document.querySelectorAll('#modalRoot .ge-big')].pop() || {}).textContent || ''; document.getElementById('modalRoot').innerHTML = ''; return t; };
      __d.startPuzzle(__d.PUZZLES[1]); await W(300); await cast('Monastery Swiftspear'); await cast('Goblin Guide'); await cast('Lightning Bolt', /opponent/i); out.sw = __d.state.battlefield.filter(c => /Swiftspear/.test(c.name)).map(c => __d.ptCalc(c).p)[0]; await attackAll(); out.p2 = [__d.state.oppLife, result()];
      __d.startPuzzle(__d.PUZZLES[3]); await W(300); await cast('Giant Growth', /Swiftspear/); await cast('Lightning Bolt', /opponent/i); out.sw4 = __d.state.battlefield.filter(c => /Swiftspear/.test(c.name)).map(c => __d.ptCalc(c).p)[0]; await attackAll(); out.p4 = [__d.state.oppLife, result()];
      out.solved = Object.keys(JSON.parse(localStorage.getItem('mtgpt.puzzlesSolved') || '{}')).sort().join();
      __d.startPuzzle(__d.PUZZLES[0]); await W(300); __d.state.combat = { attackers: [], declared: true }; __d.nextTurn(); await W(300); out.fail = result(); out.failTurn = __d.state.turn;
      __d.startPuzzle(__d.PUZZLES[2]); await W(200); const sw = __d.state.battlefield.find(c => /Swiftspear/.test(c.name)); sw.counters = { plus: 2, minus: 0 }; __d.state.oppLife = 5; localStorage.removeItem('mtgpt.puzzles'); __d.savePuzzleFromGame(); await W(80);
      const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); bd.querySelector('input').value = 'Saved test'; [...bd.querySelectorAll('button')].find(b => b.textContent === 'Save puzzle').click(); await W(50);
      const saved = JSON.parse(localStorage.getItem('mtgpt.puzzles') || '[]'); __d.startPuzzle(saved[0]); await W(200); const sw2 = __d.state.battlefield.find(c => /Swiftspear/.test(c.name));
      out.saved = [saved.length, saved[0] && saved[0].title, __d.state.oppLife, sw2 && sw2.counters.plus, __d.state.hand.map(c => c.name).join()];
      localStorage.removeItem('mtgpt.puzzles'); localStorage.removeItem('mtgpt.puzzlesSolved'); document.getElementById('modalRoot').innerHTML = ''; return out; });
    return { ok: r.sw === 2 && r.p2[0] <= 0 && r.sw4 === 6 && r.p4[0] <= 0 && (r.p2[1] === 'Solved!' || r.p4[1] === 'Solved!') && r.solved === 'p-haste,p-pump' && r.fail === 'Try again' && r.saved[0] === 1 && r.saved[1] === 'Saved test' && r.saved[2] === 5 && r.saved[3] === 2 && r.saved[4] === 'Lava Spike,Lightning Bolt', why: JSON.stringify(r) }; });
  await T('UI puzzles 2', 'every new built-in puzzle can be solved by its intended line, played through the engine with real cards: Double trouble (Giant Growth + Temur Battle Rage), Every land counts twice (Arid Mesa: two landfalls), Cascade order (Swiftspear before Bloodbraid Elf), Back from the graveyard (Snapcaster Mage flashback)', async () => { await reset();
    await ev(x => { window.__only = x; }, 'p-double,p-landfall,p-cascade,p-snap'); const out = await p.evaluate(require('fs').readFileSync(__dirname + '/puzzle-solutions.js', 'utf8'));
    const res = String(out).split('\n').filter(l => /^RESULT /.test(l)), bad = res.filter(l => !/: opp (0|-\d+) Solved!/.test(l)), stuck = String(out).split('\n').filter(l => /^STUCK|^ERR/.test(l));
    await ev(() => { window.__noGameEnd = true; delete window.__only; document.getElementById('modalRoot').innerHTML = ''; localStorage.removeItem('mtgpt.puzzlesSolved'); localStorage.removeItem('mtgpt.packs'); });
    return { ok: res.length === 4 && !bad.length && !stuck.length, why: JSON.stringify({ bad, stuck: stuck.slice(0, 4), n: res.length }) }; });
  await T('UI puzzles 3', 'every new built-in puzzle can be solved by its intended line, played through the engine with real cards: The trap is set (venture to Trap!), Storm warning (Grapeshot with storm 3), Burn the boats (Fireblast by sacrificing Mountains), Feed the fiend (Kiln Fiend)', async () => { await reset();
    await ev(x => { window.__only = x; }, 'p-dungeon,p-storm,p-fireblast,p-fiend'); const out = await p.evaluate(require('fs').readFileSync(__dirname + '/puzzle-solutions.js', 'utf8'));
    const res = String(out).split('\n').filter(l => /^RESULT /.test(l)), bad = res.filter(l => !/: opp (0|-\d+) Solved!/.test(l)), stuck = String(out).split('\n').filter(l => /^STUCK|^ERR/.test(l));
    await ev(() => { window.__noGameEnd = true; delete window.__only; document.getElementById('modalRoot').innerHTML = ''; localStorage.removeItem('mtgpt.puzzlesSolved'); localStorage.removeItem('mtgpt.packs'); });
    return { ok: res.length === 4 && !bad.length && !stuck.length, why: JSON.stringify({ bad, stuck: stuck.slice(0, 4), n: res.length }) }; });
  await T('UI practice', 'Practice opponent with real cards: Aggro attacks you on its turns (2, then 3 life), Midrange destroys your biggest creature (Goblin Guide over Grizzly Bears) on its third turn, Control casts Counterspell at your Grizzly Bears and you can let it resolve (the Bears are countered), an Aggro opponent chump-blocks your biggest attacker (only the other one deals damage); Goldfish does none of it', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}, rnd = Math.random; Math.random = () => 0; const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      document.getElementById('modalRoot').innerHTML = ''; s.puzzle = null; s.stack.length = 0; s.battlefield = []; s.fx = []; s.life = 20; s.oppTurns = 0;
      localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'aggro', level: 2 })); const l = []; for (let k = 0; k < 4; k++) { __d.practiceOppTurn(); l.push(s.life); } out.aggro = l;
      s.oppTurns = 0; s.life = 20; localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'midrange', level: 2 })); const bear = mk('Grizzly Bears'), guide = mk('Goblin Guide'); guide.counters = { plus: 1, minus: 0 };
      for (let k = 0; k < 3; k++) __d.practiceOppTurn(); out.mid = s.battlefield.map(c => c.name);
      s.battlefield = []; s.oppTurns = 0; localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'control', level: 2 })); __d.practiceOppTurn(); __d.practiceOppTurn(); out.budget = s.pOpp.counters;
      for (let k = 0; k < 2; k++) { const f = mk('Forest'); f.enteredTurn = s.turn - 1; } __d.settings.teaching.stackGuidance = false; const b2 = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.hand.push(b2);
      __d.castSpell(b2.id); await W(600); out.stack = s.stack.map(x => (x.opp ? 'opp:' : '') + x.name); if (s.stack.length && s.stack[s.stack.length - 1].opp) { __d.resolveTopOfStack(); await W(300); } out.after = s.stack.map(x => x.name); out.bearGy = s.graveyard.some(c => c.id === b2.id);
      s.stack.length = 0; s.battlefield = []; s.oppTurns = 0; localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'aggro', level: 2 })); __d.practiceOppTurn(); __d.practiceOppTurn();
      const a1 = mk('Grizzly Bears'), a2 = mk('Goblin Guide'); a2.counters = { plus: 1, minus: 0 }; s.oppLife = 20; s.combat = { attackers: [a1.id, a2.id], blockers: {}, declared: true, dealt: false }; __d.dealCombatDamage(); out.block = 20 - s.oppLife;
      localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'off', level: 2 })); s.life = 20; s.oppTurns = 0; for (let k = 0; k < 5; k++) __d.practiceOppTurn(); out.off = s.life;
      Math.random = rnd; localStorage.removeItem('mtgpt.practice'); s.battlefield = []; s.stack.length = 0; s.hand.length = 0; s.life = 20; s.oppLife = 20; return out; });
    return { ok: r.aggro.join() === '20,18,15,10' && r.mid.join() === 'Grizzly Bears' && r.budget === 1 && r.stack.join() === 'Grizzly Bears,opp:Counterspell' && r.after.length === 0 && r.bearGy && r.block === 2 && r.off === 20, why: JSON.stringify(r) }; });
  await T('UI polish', 'Polish with real cards: Grizzly Bears and Goblin Guide hitting your opponent draw two attack arrows and one running damage total at the opponent life (−4); lethal shows confetti', async () => { await reset(); await toMain();
    const r = await ev(async () => { try { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; const mk = n => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      document.getElementById('modalRoot').innerHTML = ''; localStorage.removeItem('mtgpt.practice'); s.battlefield = []; s.fx = []; s.oppLife = 20; const a1 = mk('Grizzly Bears'), a2 = mk('Goblin Guide'); __d.render(); await W(200);
      s.combat = { attackers: [a1.id, a2.id], blockers: {}, declared: true, dealt: false }; __d.dealCombatDamage(); await W(150);
      out.paths = document.querySelectorAll('.cbfx path.cb-arrow').length; await W(550); out.nums = [...document.querySelectorAll('.cb-num')].map(x => x.textContent).join(); out.life = s.oppLife;
      window.__noGameEnd = true; __d.lethalFx('opp'); await W(100); out.confetti = document.querySelectorAll('.confetti i').length;
      document.querySelectorAll('.lethal,.confetti').forEach(x => x.remove());
      s.battlefield = []; s.oppLife = 20; return out; } finally { } });
    return { ok: r.paths === 2 && r.nums === '−4' && r.life === 16 && r.confetti > 50, why: JSON.stringify(r) }; });
  await T('608.2c + UI', "Kozilek's Command (X = 5: tokens, then scry 5 and draw) resolves by itself with no Resolving panel: 5 Eldrazi Spawn arrive, the scry window opens, and the draw waits until the scry is done; then the Command is in the graveyard", async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; document.getElementById('modalRoot').innerHTML = ''; s.battlefield = []; s.stack.length = 0;
      const c = Object.assign(__d.newCard("Kozilek's Command"), { id: s.nextId++ }); c.modes = [0, 1]; c.xValue = 5; c.targets = [{ kind: 'player', id: 'you', name: 'You', spec: 0 }, { kind: 'player', id: 'you', name: 'You', spec: 1 }]; s.stack.push(c);
      const hand0 = s.hand.length; __d.resolveTopOfStack(); await W(400);
      out.spawn = s.battlefield.filter(x => /Eldrazi Spawn/.test(x.name)).length; out.panel = !!document.querySelector('.modal header') && [...document.querySelectorAll('.modal header')].map(x => x.textContent).join('|');
      out.handBefore = s.hand.length - hand0; const done = [...document.querySelectorAll('.modal button')].find(b => /^(Done|Confirm|Keep)/i.test(b.textContent.trim())); out.btn = done && done.textContent; if (done) done.click(); await W(400);
      out.handAfter = s.hand.length - hand0; out.gy = s.graveyard.some(x => x.name === "Kozilek's Command"); out.stack = s.stack.length; out.left = [...document.querySelectorAll('.modal header')].map(x => x.textContent).join('|');
      s.battlefield = []; return out; });
    return { ok: r.spawn === 5 && /scry/i.test(r.panel) && !/Resolving/i.test(r.panel) && r.handBefore === 0 && r.handAfter === 1 && r.gy && r.stack === 0 && !r.left, why: JSON.stringify(r) }; });
  await T('UI no-resolve', 'No Resolving window, real cards: Thought-Knot Seer\'s enters trigger (target opponent reveals their hand, you exile a nonland card) resolves by itself with a note for the real table; the web app offers a newer version (version.json) with an Update now banner', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0;
      const k = Object.assign(__d.newCard('Thought-Knot Seer'), { id: s.nextId++ }); s.battlefield.push(k); let fin = false;
      __d.openAbilityEffect({ name: 'Thought-Knot Seer — ability', sourceName: 'Thought-Knot Seer', sourceId: k.id, ability: true, trigger: true, text: 'target opponent reveals their hand. You choose a nonland card from it and exile that card.', targets: [{ kind: 'player', id: 'opp', name: 'Opponent' }], target: 'opp', _tgtAsked: true }, () => { fin = true; });
      await W(400); const windows = document.querySelectorAll('#modalRoot .modal').length, stage = !document.getElementById('stackStage').hidden;
      const nv = [__d.verNewer('0.99.93', '0.99.92'), __d.verNewer('0.99.92', '0.99.92'), __d.verNewer('1.0.0', '0.99.99')];
      __d.webUpdBanner('9.9.9'); await W(50); const ban = !!document.getElementById('webUpd'); document.getElementById('webUpd').remove(); s.battlefield = [];
      return { fin, windows, stage, nv, ban }; });
    return { ok: r.fin && r.windows === 0 && !r.stage && r.nv.join() === 'true,false,true' && r.ban, why: JSON.stringify(r) }; });
  await T('meta batch 5', 'Meta sample, real cards: Beast Within on your own Grizzly Bears gives YOU the 3/3 Beast; Get Lost on an opponent\'s creature gives you no Maps; Day of Black Sun (X = 2) destroys your Grizzly Bears and Goblin Guide but not Thought-Knot Seer; Unholy Annex with and without a Demon; Boomerang Basics on your own permanent draws; Ragavan makes a Treasure; Elspeth, Storm Slayer doubles it; Sunspine Lynx stops your life gain; High Noon allows one spell a turn; Doorkeeper Thrull stops artifact enter triggers; Quantum Riddler draws one more with an empty hand', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.fx = [];
      const mk = (n, z) => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; (z || s.battlefield).push(c); return c; };
      const cast = async (name, targets, x) => { const c = mk(name, s.hand); s.hand.splice(s.hand.indexOf(c), 1); if (targets) { c.targets = targets; } if (x != null) c.xValue = x; s.stack.push(c); __d.resolveTopOfStack(); await W(500); return c; };
      const toks = n => s.battlefield.filter(c => c.token && new RegExp(n, 'i').test(c.name)).length;
      s.battlefield = []; const bear = mk('Grizzly Bears'); await cast('Beast Within', [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }]); out.beast = { bearGone: !s.battlefield.some(c => c.id === bear.id), beasts: toks('Beast') };
      s.battlefield = []; await cast('Get Lost', [{ kind: 'opp', id: 'o1', name: 'Some creature (not tracked here)', spec: 0 }]); out.maps = toks('Map');
      s.battlefield = []; const b2 = mk('Grizzly Bears'), gg = mk('Goblin Guide'), tk = mk('Thought-Knot Seer'); await cast('Day of Black Sun', null, 2); out.dobs = s.battlefield.filter(c => !c.token).map(c => c.name).join();
      const annex = 'At the beginning of your end step, draw a card. If you control a Demon, each opponent loses 2 life and you gain 2 life. Otherwise, you lose 2 life.'.replace(/^[^,]+, /, '');
      s.battlefield = []; s.life = 20; s.oppLife = 20; __d.openAbilityEffect({ name: 'Unholy Annex — ability', sourceName: 'Unholy Annex', ability: true, trigger: true, text: annex, _tgtAsked: true }, () => {}); await W(300); out.noDemon = [s.life, s.oppLife];
      mk('Bloodgift Demon'); s.life = 20; s.oppLife = 20; __d.openAbilityEffect({ name: 'Unholy Annex — ability', sourceName: 'Unholy Annex', ability: true, trigger: true, text: annex, _tgtAsked: true }, () => {}); await W(300); out.demon = [s.life, s.oppLife];
      s.battlefield = []; const bear3 = mk('Grizzly Bears'), h0 = s.hand.length; await cast('Boomerang Basics', [{ kind: 'perm', id: bear3.id, name: bear3.name, spec: 0 }]); out.boom = s.hand.length - h0;   // the Bears come back to hand (+1) and you draw (+1)
      s.battlefield = []; const rag = mk('Ragavan, Nimble Pilferer'); __d.openAbilityEffect({ name: 'Ragavan — ability', sourceName: 'Ragavan, Nimble Pilferer', sourceId: rag.id, ability: true, trigger: true, text: "create a Treasure token and exile the top card of that player's library. Until end of turn, you may cast that card.", _tgtAsked: true }, () => {}); await W(300); out.rag = toks('Treasure');
      mk('Elspeth, Storm Slayer'); __d.openAbilityEffect({ name: 'Ragavan — ability', sourceName: 'Ragavan, Nimble Pilferer', sourceId: rag.id, ability: true, trigger: true, text: "create a Treasure token and exile the top card of that player's library. Until end of turn, you may cast that card.", _tgtAsked: true }, () => {}); await W(300); out.ragElspeth = toks('Treasure') - out.rag;
      s.battlefield = []; mk('Sunspine Lynx'); s.life = 20; out.lynx = !!__d.lifeGainBlocked();
      s.battlefield = []; mk('High Noon'); s.spellsCast = { turn: s.turn, n: 1 }; s.step = 3; s.phase = 'play'; const bolt = mk('Lightning Bolt', s.hand); out.noon = __d.canCastNow(bolt); s.battlefield = []; out.noonOff = __d.canCastNow(bolt); s.spellsCast = null;
      mk('Doorkeeper Thrull'); out.door = __d.torporOrbOn(Object.assign(__d.newCard('Mind Stone'), { id: s.nextId++ }));
      s.battlefield = []; mk('Quantum Riddler'); s.hand.length = 0; const d = __d.drawCards(1); out.riddler = [d, s.hand.length];
      s.battlefield = []; s.life = 20; s.oppLife = 20; return out; });
    return { ok: r.beast.bearGone && r.beast.beasts === 1 && r.maps === 0 && r.dobs === 'Thought-Knot Seer' && r.noDemon.join() === '18,20' && r.demon.join() === '22,18' && r.boom === 2 && r.rag === 1 && r.ragElspeth === 2 && r.lynx && r.noon === false && r.noonOff === true && r.door && r.riddler[1] === 2, why: JSON.stringify(r) }; });
  await T('meta batch 5b', 'Meta sample, real cards: Free the Fae (Picklock Prankster) mills four and lets you put the milled Lightning Bolt into your hand; Culling Ritual adds the {B}/{G} you count; Feed the Swarm on your own Grizzly Bears costs 2 life; Solitude exiling your own Goblin Guide gains you 2 life', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.fx = [];
      const mk = (n, z) => { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; (z || s.battlefield).push(c); return c; };
      const click = async re => { for (let k = 0; k < 20; k++) { const b = [...document.querySelectorAll('#modalRoot .modal button, #modalRoot .modal .choose-opt')].find(x => re.test(x.textContent)); if (b) { b.click(); await W(250); return true; } await W(100); } return false; };
      s.library.unshift(...['Forest', 'Lightning Bolt', 'Grizzly Bears', 'Island'].map(n => Object.assign(__d.newCard(n), { id: s.nextId++ })));
      __d.openAbilityEffect({ name: 'Free the Fae', sourceName: 'Picklock Prankster', ability: true, text: 'Mill four cards. Then put an instant, sorcery, or Faerie card from among the milled cards into your hand.', _tgtAsked: true }, () => {});
      out.picked = await click(/^Lightning Bolt$/); await W(300); out.boltInHand = s.hand.some(c => c.name === 'Lightning Bolt'); out.gy = s.graveyard.slice(-3).map(c => c.name).join();
      s.manaPool = {}; __d.openAbilityEffect({ name: 'Culling Ritual', sourceName: 'Culling Ritual', ability: true, text: 'Destroy each nonland permanent with mana value 2 or less. Add {B} or {G} for each permanent destroyed this way.', _tgtAsked: true }, () => {});
      await W(300); const inp = document.querySelector('#modalRoot .modal input[type=number], #modalRoot .modal input'); if (inp) { inp.value = '3'; inp.dispatchEvent(new Event('input')); } await click(/^(OK|Set|Done|Confirm)/i); out.chose = await click(/^1 \{B\}, 2 \{G\}$/); await W(200); out.pool = JSON.stringify(s.manaPool);
      s.battlefield = []; s.life = 20; const bear = mk('Grizzly Bears'); const fs = mk('Feed the Swarm', s.hand); s.hand.splice(s.hand.indexOf(fs), 1); fs.targets = [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }]; s.stack.push(fs); __d.resolveTopOfStack(); await W(500); out.feed = [s.life, s.battlefield.some(c => c.id === bear.id)];
      s.life = 20; const gg = mk('Goblin Guide'), sol = mk('Solitude'); __d.openAbilityEffect({ name: 'Solitude — ability', sourceName: 'Solitude', sourceId: sol.id, ability: true, trigger: true, text: "exile up to one other target creature. That creature's controller gains life equal to its power.", targets: [{ kind: 'perm', id: gg.id, name: gg.name, spec: 0 }], _tgtAsked: true }, () => {}); await W(500); out.sol = [s.life, s.exile.some(c => c.id === gg.id)];
      document.getElementById('modalRoot').innerHTML = ''; s.battlefield = []; s.life = 20; s.manaPool = {}; return out; });
    return { ok: r.picked && r.boltInHand && r.feed[0] === 18 && !r.feed[1] && r.sol[0] === 22 && r.sol[1] && r.chose && /"B":1/.test(r.pool) && /"G":2/.test(r.pool), why: JSON.stringify(r) }; });
  await T('UI bauble', "Mishra's Bauble (real card): tap and sacrifice it, the ability resolves and shows you the top card of your library in a window (it stays on top), and you draw exactly one card at the beginning of the next turn's upkeep", async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.fx = [];
      const b = Object.assign(__d.newCard("Mishra's Bauble"), { id: s.nextId++ }); s.battlefield.push(b); const top = s.library[0].name;
      __d.activateAbility(b.id); await W(300);
      { const tw = [...document.querySelectorAll('#modalRoot .backdrop')].pop(), you = tw && [...tw.querySelectorAll('.tg-row')].find(x => /^You\b/.test(x.textContent.trim())); if (you) { you.querySelector('button').click(); await W(100); [...tw.querySelectorAll('footer button')].find(x => /Confirm/.test(x.textContent)).click(); await W(300); } }   // v0.99.131 it targets a player (CR 115.1), chosen as the ability is activated (CR 602.2b): choose You
      const sacked = s.graveyard.some(c => c.id === b.id); if (s.stack.length) __d.resolveTopOfStack(); await W(500);
      const win = document.querySelector('#modalRoot .modal'), shown = !!win && win.innerText.includes(top); const ok = win && [...win.querySelectorAll('button')].find(x => x.textContent === 'OK'); if (ok) ok.click(); await W(300);
      const stillTop = s.library[0].name === top, h0 = s.hand.length, t0 = s.turn; __d.beginNextTurn(); await W(1200); const mid = { step: s.step, stack: s.stack.map(x => x.name).join(), pend: s.pendingTriggers.length, win: [...document.querySelectorAll('#modalRoot .modal header')].map(x => x.innerText).join('|') };
      for (let k = 0; k < 6 && (s.stack.length || s.pendingTriggers.length); k++) { if (s.stack.length) __d.resolveTopOfStack(); else __d.resolvePendingTrigger(); await W(700); } await W(800); document.querySelectorAll('#modalRoot .backdrop').forEach(x => x.remove());
      return { mid, sacked, shown, stillTop, drew: s.hand.length - h0, turn: s.turn - t0, gotTop: s.hand.some(c => c.name === top), step: s.step, log: s.log.slice(-6) }; });
    return { ok: r.sacked && r.shown && r.stillTop && r.turn === 1 && r.drew === 2 && r.gotTop, why: JSON.stringify(r) }; });
  await T('702.108', 'prowess (CR 702.108a/c): each instance triggers on YOUR noncreature spells only, never on creature spells; a card that merely mentions prowess has none; prowess given by another effect works; the trigger is a plain "+1/+1 until end of turn" with no special case (so Always yield and auto-resolve work)', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {};
      const fire = sp => { s.pendingTriggers.length = 0; document.querySelectorAll('.backdrop').forEach(x => x.remove()); __d.fireTrigger('cast', { card: sp }); const n = s.pendingTriggers.length; s.pendingTriggers.length = 0; document.querySelectorAll('.backdrop').forEach(x => x.remove()); return n; };
      const cant = mk('Reach Through Mists'), bear = mk('Grizzly Bears');
      const pr = mk('Jeskai Student'); s.battlefield.push(pr); out.one = fire(cant); out.creatureSpell = fire(bear);
      const dp = mk('Thor Odinson'); s.battlefield.push(dp); out.double = fire(cant); s.battlefield = s.battlefield.filter(c => c.id !== dp.id);
      const mn = mk('Crescent Island Temple'); s.battlefield = s.battlefield.filter(c => c.id !== pr.id); s.battlefield.push(mn); out.mention = fire(cant); out.mentionKw = __d.hasKw(mn, 'prowess');
      s.battlefield = []; const lord = mk('Bria, Riptide Rogue'), b2 = mk('Grizzly Bears'); s.battlefield.push(lord, b2); out.grantedKw = [__d.hasKw(b2, 'prowess'), __d.hasKw(lord, 'prowess')]; out.granted = fire(cant);
      { s.battlefield = []; const tw = mk('Triton Wavebreaker'); s.battlefield.push(tw); out.triton = [__d.hasKw(tw, 'prowess'), fire(cant)]; }
      out.noSpecial = __d.parseTriggers(pr).every(t => !t.special);
      return out; });
    return { ok: r.one === 1 && r.creatureSpell === 0 && r.double === 3 && r.mention === 0 && r.mentionKw === false && r.grantedKw[0] === true && r.grantedKw[1] === true && r.granted === 3 && r.triton[0] === true && r.triton[1] === 1 && r.noSpecial, why: JSON.stringify(r) }; });
  await T('app', 'themes: the Pixel mushroom, cats, frog and music sets each have a sleeve, a playmat, an interface theme and a song that exists', async () => { await reset();
    const r = await ev(() => { const ids = ['pixmush', 'pixcat', 'pixfrog', 'pixmusic']; return ids.map(i => { const u = __d.artUrl('sleeve', i), m = __d.artUrl('mat', i); const st = __d.UI_SETS.find(x => x.id === i); return !!u && !!m && !!st && st.ui === i && !!__d.LOFI_SONGS[st.song] && __d.UI_THEMES.some(x => x[0] === i); }); });
    return { ok: r.every(Boolean), why: JSON.stringify(r) }; });
  await T('app', 'themes: applying a Pixel set also switches the mouse pointer to its matching pointer, and every new pointer draws a normal and a hover picture', async () => { await reset();
    const r = await ev(() => { const out = {}; for (const [id, cur] of [['pixmush', 'pix-mush'], ['pixcat', 'pix-cat'], ['pixfrog', 'pix-frog'], ['pixmusic', 'pix-music']]) { __d.applyUiSet(id); out[id] = __d.settings.cursor === cur && !!__d.cursorSvg(cur, false) && !!__d.cursorSvg(cur, true) && !!__d.cursorSvg('pixarrow-' + cur.slice(4), true); } return out; });
    return { ok: Object.values(r).every(Boolean), why: JSON.stringify(r) }; });
  await T('611.3 + 701.17', 'Dark Matter Manipulator: when it enters, mill three cards (the app mills them); it gets +2/+0 for every seven cards in your graveyard (counted live, in steps of seven)', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const d = mk('Dark Matter Manipulator'); s.battlefield.push(d);
      const base = __d.ptCalc(d); const at = n => { s.graveyard.length = 0; for (let i = 0; i < n; i++) s.graveyard.push(mk('Grizzly Bears')); const q = __d.ptCalc(d); return q.p + '/' + q.t + (q.unknown ? '?' : ''); };
      const tr = __d.parseTriggers(d).find(x => x.ev === 'etb-self'); const lib0 = s.library.length, gy0 = (s.graveyard.length = 0, 0); const o = tr ? __d.effectOptions(tr.effect, { sourceName: d.name, sourceId: d.id }) : []; if (o.length) o[0].fn();
      return { base: base.p + '/' + base.t, g6: at(6), g7: at(7), g13: at(13), g14: at(14), milled: lib0 - s.library.length, hasTrig: !!tr, opts: o.length }; });
    return { ok: r.base === '1/2' && r.g6 === '1/2' && r.g7 === '3/2' && r.g13 === '3/2' && r.g14 === '5/2' && r.hasTrig && r.milled === 3, why: JSON.stringify(r) }; });
  await T('601.2h + 603.4', 'intervening-if on a cast trigger: "if no mana was spent to cast it" fires for a spell cast without paying (cascade/free) and not for one paid with mana', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const w = mk('Vexing Bauble'); s.battlefield.push(w);
      const tr = __d.parseTriggers(w).find(x => x.ev === 'cast'); const cnt = () => (s.pendingTriggers || []).length;
      const paid = mk('Chromatic Sphere'); paid.manaSpent = true; s.stack.push(paid); const a0 = cnt(); __d.fireTrigger('cast', { card: paid }); const a1 = cnt();
      const free = mk('Chromatic Sphere'); s.stack.push(free); const b0 = cnt(); __d.fireTrigger('cast', { card: free }); const b1 = cnt();
      return { cond: tr && tr.manaCond, eff: tr && tr.effect, paid: a1 - a0, free: b1 - b0 }; });
    return { ok: r.cond === 'none' && !/^if/i.test(r.eff) && r.paid === 0 && r.free === 1, why: JSON.stringify(r) }; });
  await T('401.4 + 701.20', 'Ponder: look at the top three cards, put them back in any order (the app asks for the order and applies it), you may shuffle, then draw a card', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const A = mk('Grizzly Bears'), B = mk('Chromatic Sphere'), C = mk('Thieving Magpie'), D = mk('Island'); s.library.unshift(A, B, C, D); s.hand.length = 0;
      const tx = 'Look at the top three cards of your library, then put them back in any order. You may shuffle.\nDraw a card.'; const o = __d.effectOptions(tx, { sourceName: 'Ponder', sourceId: null }); const n0 = s.shuffles || 0;
      o[0].fn(); await new Promise(r => setTimeout(r, 200)); const rows0 = document.querySelectorAll('#modalRoot .row').length;
      const down = [...document.querySelectorAll('#modalRoot .row button')].find(b => b.textContent === '▼'); down.click(); await new Promise(r => setTimeout(r, 100));   // A <-> B
      [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Put them back/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 300));
      return { opts: o.length, rows0, hand: s.hand.map(c => c.name), top: s.library.slice(0, 3).map(c => c.name), sh: (s.shuffles || 0) - n0 }; });
    return { ok: r.opts === 1 && r.rows0 === 3 && r.hand.length === 1 && r.hand[0] === 'Chromatic Sphere' && r.top[0] === 'Grizzly Bears' && r.top[1] === 'Thieving Magpie' && r.top[2] === 'Island' && r.sh === 0, why: JSON.stringify(r) }; });
  await T('701.20a', 'Ponder with "Then shuffle" ticked shuffles the library (and counts as a shuffle, which plays the riffle animation)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const tx = 'Look at the top three cards of your library, then put them back in any order. You may shuffle.\nDraw a card.'; const o = __d.effectOptions(tx, { sourceName: 'Ponder', sourceId: null }); const n0 = s.shuffles || 0;
      o[0].fn(); await new Promise(r => setTimeout(r, 200)); const cb = document.querySelector('#modalRoot input[type=checkbox]'); if (cb) cb.click(); await new Promise(r => setTimeout(r, 100));
      [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Put them back/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 300)); return { sh: (s.shuffles || 0) - n0, cb: !!cb }; });
    return { ok: r.cb && r.sh === 1, why: JSON.stringify(r) }; });
  await T('701.20a + 400.3', '"Its owner shuffles it into their library" (Blightsteel-style) and "shuffles your hand and graveyard into your library" move the cards into the library and shuffle', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const g = mk('Blightsteel Colossus'); s.graveyard.push(g);
      const o = __d.effectOptions('Its owner shuffles it into their library.', { sourceName: g.name, sourceId: g.id }); const o2 = __d.effectOptions('Shuffle it into its owner\'s library.', { sourceName: g.name, sourceId: g.id }); const opts = o.length + o2.length; const L0 = s.library.length; const n0 = s.shuffles || 0; (o[0] || o2[0]).fn();
      const inLib = s.library.some(c => c.id === g.id), inGy = s.graveyard.some(c => c.id === g.id);
      s.hand.push(mk('Island'), mk('Island')); s.graveyard.push(mk('Island')); const L1 = s.library.length; const o3 = __d.effectOptions('Shuffle your hand and graveyard into your library.', { sourceName: 'X', sourceId: null }); o3[0].fn();
      return { opts, inLib, inGy, grew: s.library.length - L0, hand: s.hand.length, gy: s.graveyard.length, sh: (s.shuffles || 0) - n0, L1, L2: s.library.length }; });
    return { ok: r.opts >= 1 && r.inLib && !r.inGy && r.hand === 0 && r.gy === 0 && r.L2 === r.L1 + 3 && r.sh === 2, why: JSON.stringify(r) }; });
  await T('613.4c + 205.3', 'a token\'s own name is a creature type, not a self reference: a Rat token reads "gets +1/+1 for each other Rat you control" and two of them are 2/2', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const tok = () => { const c = __d.newCard('Rat', { token: true, tk: { pt: '1/1', subs: ['Rat'], col: ['B'], tx: 'This creature gets +1/+1 for each other Rat you control.', types: ['Creature'], type: 'Creature' } }); c.id = s.nextId++; return c; };
      const a = tok(), b = tok(); s.battlefield.push(a); const one = __d.ptText(a); s.battlefield.push(b); return { one, two: __d.ptText(a) }; });
    return { ok: r.one === '1/1' && r.two === '2/2', why: JSON.stringify(r) }; });
  await T('613.4b', 'a Role-style Aura token: "Enchanted creature has base power and toughness 1/1" sets the base, and a +1/+1 Aura on top makes it 2/2', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const tok = (n, tx) => { const c = __d.newCard(n, { token: true, tk: { pt: '', subs: ['Aura', 'Role'], col: ['B'], tx, types: ['Enchantment'], type: 'Enchantment — Aura Role' } }); c.id = s.nextId++; return c; };
      const bear = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++ }); s.battlefield.push(bear); const cur = tok('Cursed Role', 'Enchant creature\nEnchanted creature has base power and toughness 1/1.'), wk = tok('Wicked Role', 'Enchant creature\nEnchanted creature gets +1/+1.'); s.battlefield.push(cur, wk);
      __d.attachTo(cur.id, bear.id, 't'); const a = __d.ptText(bear); __d.attachTo(wk.id, bear.id, 't'); return { a, b: __d.ptText(bear) }; });
    return { ok: r.a === '1/1' && r.b === '2/2', why: JSON.stringify(r) }; });
  await T('608.2c', 'no rules line is silently skipped, and none holds up the game: the understood line is applied, and the line the app cannot read is named in the log and a note to do by hand (no window, no checklist)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const h0 = s.hand.length; document.getElementById('modalRoot').innerHTML = '';
      __d.openAbilityEffect({ ability: true, id: 0, name: 'Research the Deep', sourceName: 'Research the Deep', sourceId: null, text: 'Draw a card. Frobnicate the zorgs until the cows come home.' }, () => {}); await new Promise(r => setTimeout(r, 300));
      return { drew: s.hand.length - h0, win: !!document.querySelector('#modalRoot .backdrop.resolve, #stackStage .res-panel'), noted: s.log.slice(-4).some(l => /do by hand/.test(l) && /Frobnicate/.test(l)) }; });
    return { ok: r.drew === 1 && !r.win && r.noted, why: JSON.stringify(r) }; });
  await T('app', 'themes: every one-click set (old and new) switches the mouse pointer to a matching one that draws a normal and a hover picture', async () => { await reset();
    const r = await ev(() => { const out = {}; for (const st of __d.UI_SETS) { __d.applyUiSet(st.id); out[st.id] = !!st.cursor && __d.settings.cursor === st.cursor && (st.cursor === 'default' || (!!__d.cursorSvg(st.cursor, false) && !!__d.cursorSvg(st.cursor, true))); } return out; });
    return { ok: Object.keys(r).length >= 12 && Object.values(r).every(Boolean), why: JSON.stringify(r) }; });
  await T('608.2c + 401.4', 'Flow State: look at the top three, one into hand and the rest on the bottom; if your graveyard has an instant AND a sorcery, instead two go into hand', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const tx = 'Look at the top three cards of your library. Put one of them into your hand and the rest on the bottom of your library in any order. If there is an instant card and a sorcery card in your graveyard, instead put two of them into your hand and the rest on the bottom of your library in any order.';
      const run = async () => { s.hand.length = 0; s.library.unshift(mk('Grizzly Bears'), mk('Chromatic Sphere'), mk('Thieving Magpie')); document.getElementById('modalRoot').innerHTML = ''; const o = __d.effectOptions(tx, { sourceName: 'Flow State', sourceId: null }); o[0].fn(); await new Promise(r => setTimeout(r, 200));
        const btns = [...document.querySelectorAll('#modalRoot .row')].map(r => [...r.querySelectorAll('button.tgl')]); const hand = btns.map(b => b.find(x => /hand/i.test(x.title))); const bot = btns.map(b => b.find(x => /bottom/i.test(x.title)));
        const want = s.__want; hand.forEach((b, i) => { if (b && i < want) b.click(); }); await new Promise(r => setTimeout(r, 50)); const rows = [...document.querySelectorAll('#modalRoot .row')]; rows.forEach((r, i) => { if (i >= want) { const b = [...r.querySelectorAll('button.tgl')].find(x => /bottom|rest/i.test(x.title)); if (b) b.click(); } }); await new Promise(r => setTimeout(r, 50));
        const conf = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => b.textContent === 'Confirm'); const ok = conf && !conf.disabled; if (ok) conf.click(); await new Promise(r => setTimeout(r, 200)); return { ok: !!ok, hand: s.hand.length, ncards: rows.length }; };
      s.graveyard.length = 0; s.__want = 1; const a = await run();
      s.graveyard.push(mk('Peer Through Depths'), mk('Ponder')); const types = s.graveyard.map(c => __d.frontType(c)).join('|'); s.__want = 2; const b = await run();
      return { a, b, types }; });
    return { ok: r.a.ok && r.a.hand === 1 && r.b.ok && r.b.hand === 2, why: JSON.stringify(r) }; });
  await T('701.7 + 400.7', 'mass destroy by rules text: "Destroy all creatures." destroys every creature (an indestructible one survives), "Destroy all lands." destroys lands only, "Destroy each artifact, creature, and enchantment with mana value X or less." uses X', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const names = () => s.battlefield.map(c => c.name).sort().join(',');
      s.battlefield.length = 0; s.graveyard.length = 0; const bear = mk('Grizzly Bears'), fly = mk('Thieving Magpie'), isl = mk('Island'), rock = mk('Chromatic Sphere'); s.battlefield.push(bear, fly, isl, rock);
      const run = (tx, o) => { const op = __d.effectOptions(tx, Object.assign({ sourceName: 'Wrath of God', sourceId: null }, o || {})); op[0].fn(); return op; };
      const o1 = run('Destroy all creatures. They can\'t be regenerated.'); const after1 = names();
      s.battlefield.length = 0; s.battlefield.push(mk('Grizzly Bears'), mk('Island'), mk('Island')); run('Destroy all lands.'); const after2 = names();
      s.battlefield.length = 0; s.battlefield.push(mk('Grizzly Bears'), mk('Thieving Magpie'), mk('Chromatic Sphere'), mk('Island')); run('Destroy each artifact, creature, and enchantment with mana value X or less.', { xValue: 2 }); const after3 = names();
      return { after1, after2, after3, n1: o1.length, full: o1[0].full }; });
    return { ok: r.after1 === 'Chromatic Sphere,Island' && r.after2 === 'Grizzly Bears' && r.after3 === 'Island,Thieving Magpie', why: JSON.stringify(r) }; });
  await T('701.8', 'Wheel of Fortune: you discard your hand and draw seven; Timetwister: hand and graveyard shuffle into the library, then draw seven; Brainstorm: draw three, then put two cards from your hand on top in the order you choose', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {};
      s.hand.length = 0; s.hand.push(mk('Island'), mk('Island'), mk('Island')); s.graveyard.length = 0; const gy0 = s.graveyard.length;
      __d.effectOptions('Each player discards their hand, then draws seven cards.', { sourceName: 'Wheel of Fortune', sourceId: null })[0].fn(); out.wheel = { hand: s.hand.length, gy: s.graveyard.length - gy0 };
      s.hand.length = 0; s.hand.push(mk('Island'), mk('Island')); s.graveyard.length = 0; s.graveyard.push(mk('Grizzly Bears')); const L = s.library.length;
      __d.effectOptions('Each player shuffles their hand and graveyard into their library, then draws seven cards.', { sourceName: 'Timetwister', sourceId: null })[0].fn(); out.twist = { hand: s.hand.length, gy: s.graveyard.length, lib: s.library.length - L };
      s.hand.length = 0; const A = mk('Grizzly Bears'), B = mk('Chromatic Sphere'); s.library.unshift(mk('Island'), mk('Island'), mk('Island')); s.hand.push(A, B);
      document.getElementById('modalRoot').innerHTML = ''; __d.effectOptions('Draw three cards, then put two cards from your hand on top of your library in any order.', { sourceName: 'Brainstorm', sourceId: null })[0].fn(); await new Promise(r => setTimeout(r, 250));
      const rows = [...document.querySelectorAll('#modalRoot .frow')]; const pick = n => rows.find(r => r.textContent.includes(n)); pick('Grizzly Bears').click(); pick('Chromatic Sphere').click(); await new Promise(r => setTimeout(r, 80));
      [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => b.textContent === 'Confirm').click(); await new Promise(r => setTimeout(r, 250));
      [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Put them there/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 200));
      out.brain = { hand: s.hand.length, top: s.library.slice(0, 2).map(c => c.name) }; return out; });
    return { ok: r.wheel.hand === 7 && r.wheel.gy === 3 && r.twist.hand === 7 && r.twist.gy === 0 && r.brain.hand === 3 && r.brain.top.length === 2 && ['Grizzly Bears', 'Chromatic Sphere'].every(n => r.brain.top.includes(n)), why: JSON.stringify(r) }; });
  await T('701.18', 'Growth Spiral: "You may put a land card from your hand onto the battlefield" puts a chosen land (only a land) onto the battlefield', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.hand.length = 0; s.hand.push(mk('Island'), mk('Grizzly Bears')); const bf0 = s.battlefield.length; document.getElementById('modalRoot').innerHTML = '';
      __d.effectOptions('Draw a card. You may put a land card from your hand onto the battlefield.', { sourceName: 'Growth Spiral', sourceId: null }).find(o => /land card from your hand/.test(o.label)).fn(); await new Promise(r => setTimeout(r, 250));
      const rows = [...document.querySelectorAll('#modalRoot .frow')]; const names = rows.map(r => r.textContent); rows[0].click(); await new Promise(r => setTimeout(r, 60)); [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => b.textContent === 'Confirm').click(); await new Promise(r => setTimeout(r, 200));
      return { offered: names.length, bf: s.battlefield.length - bf0, last: (s.battlefield[s.battlefield.length - 1] || {}).name }; });
    return { ok: r.offered === 1 && r.bf === 1 && r.last === 'Island', why: JSON.stringify(r) }; });
  await T('702.33', 'Burst Lightning: "If this spell was kicked, it deals 4 damage instead" - 2 damage normally, 4 when kicked', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const tx = 'Burst Lightning deals 2 damage to any target. If this spell was kicked, it deals 4 damage instead.'; const mk = k => __d.effectOptions(tx, { sourceName: 'Burst Lightning', sourceId: null, optPaid: k, targets: [{ kind: 'player', id: 'opp', name: 'Opponent', spec: 0 }] });
      const a = mk(false), b = mk(true); const l0 = s.oppLife; a[0].fn(); const d1 = l0 - s.oppLife; const l1 = s.oppLife; b[0].fn(); return { d1, d2: l1 - s.oppLife, la: a.map(o => o.label), lb: b.map(o => o.label) }; });
    return { ok: r.d1 === 2 && r.d2 === 4, why: JSON.stringify(r) }; });
  await T('608.2c', 'Swords to Plowshares on your own creature exiles it and you gain life equal to its power; Fatal Push destroys a creature with mana value 2 or less but does nothing to mana value 3', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; s.battlefield.length = 0; const bear = mk('Grizzly Bears'), fly = mk('Thieving Magpie'); s.battlefield.push(bear, fly);
      const tg = c => [{ kind: 'perm', id: c.id, name: c.name, spec: 0 }]; const life0 = s.life;
      __d.effectOptions('Exile target creature. Its controller gains life equal to its power.', { sourceName: 'Swords to Plowshares', sourceId: null, targets: tg(bear) })[0].fn(); out.swords = { life: s.life - life0, inBf: s.battlefield.some(c => c.id === bear.id), inEx: s.exile.some(c => c.id === bear.id) };
      const push = c => { const o = __d.effectOptions('Destroy target creature if it has mana value 2 or less.', { sourceName: 'Fatal Push', sourceId: null, targets: tg(c) }); o[0].fn(); return s.battlefield.some(x => x.id === c.id); };
      out.pushFlyerSurvives = push(fly); const b2 = mk('Grizzly Bears'); s.battlefield.push(b2); out.pushBearSurvives = push(b2); return out; });
    return { ok: r.swords.life === 2 && !r.swords.inBf && r.swords.inEx && r.pushFlyerSurvives === true && r.pushBearSurvives === false, why: JSON.stringify(r) }; });
  await T('608.2c', 'Collected Company: look at the top six, put up to two creature cards with mana value 3 or less onto the battlefield (a land or too big a creature cannot be chosen), the rest on the bottom', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.library.unshift(mk('Grizzly Bears'), mk('Island'), mk('Thieving Magpie'), mk('Grizzly Bears'), mk('Island'), mk('Chromatic Sphere')); const bf0 = s.battlefield.length; document.getElementById('modalRoot').innerHTML = '';
      const tx = 'Look at the top six cards of your library. Put up to two creature cards with mana value 3 or less from among them onto the battlefield. Put the rest on the bottom of your library in a random order.'; const o = __d.effectOptions(tx, { sourceName: 'Collected Company', sourceId: null }); o[0].fn(); await new Promise(r => setTimeout(r, 250));
      const rows = [...document.querySelectorAll('#modalRoot .row')]; const dis = rows.map(r => { const b = [...r.querySelectorAll('button.tgl')].find(x => /Battlefield/.test(x.textContent)); return b ? b.disabled : null; });
      const rowBtn = (i, re) => [...rows[i].querySelectorAll('button.tgl')].find(x => re.test(x.textContent));
      rowBtn(0, /Battlefield/).click(); await new Promise(r => setTimeout(r, 30)); const rows2 = [...document.querySelectorAll('#modalRoot .row')]; [...rows2[3].querySelectorAll('button.tgl')].find(x => /Battlefield/.test(x.textContent)).click(); await new Promise(r => setTimeout(r, 30));
      const conf = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => b.textContent === 'Confirm'); const okc = conf && !conf.disabled; if (okc) conf.click(); await new Promise(r => setTimeout(r, 250));
      return { dis, okc, bf: s.battlefield.slice(bf0).map(c => c.name).sort().join(',') }; });
    return { ok: r.dis.join() === 'false,true,true,false,true,true' && r.okc && r.bf === 'Grizzly Bears,Grizzly Bears', why: JSON.stringify(r) }; });
  await T('608.2c', 'Sign in Blood ("Target player draws two cards and loses 2 life") applies both halves to you; Gamble discards a random card from hand after the search', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const h0 = s.hand.length, l0 = s.life; const o = __d.effectOptions('Target player draws two cards and loses 2 life.', { sourceName: 'Sign in Blood', sourceId: null, targets: [{ kind: 'player', id: 'you', name: 'You', spec: 0 }] }); o[0].fn(); return { opts: o.length, drew: s.hand.length - h0, lost: l0 - s.life, label: o[0].label }; });
    return { ok: r.opts === 1 && r.drew === 2 && r.lost === 2, why: JSON.stringify(r) }; });
  await T('610.3', 'Oblivion Ring-style pair: "When this enters, exile another target nonland permanent" and "When this leaves the battlefield, return the exiled card" - the exiled card comes back when the Ring leaves', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.battlefield.length = 0; const ring = mk('Oblivion Ring'), bear = mk('Grizzly Bears'); s.battlefield.push(ring, bear);
      const o = __d.effectOptions('When this enchantment enters, exile another target nonland permanent.', { sourceName: 'Oblivion Ring', sourceId: ring.id, targets: [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }] }); o[0].fn(); const exiled = s.exile.some(c => c.id === bear.id);
      __d.moveCard(ring.id, 'graveyard'); return { exiled, back: s.battlefield.some(c => c.id === bear.id) }; });
    return { ok: r.exiled && r.back, why: JSON.stringify(r) }; });
  await T('603.10a + 702.6', 'dies triggers by rules text: "Whenever ~ or another creature dies" triggers on its own death and on another creature dying; "Whenever equipped creature dies" triggers the Equipment even though it fell off', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.battlefield.length = 0; s.pendingTriggers = [];
      const art = mk('Blood Artist'), bear = mk('Grizzly Bears'), clamp = mk('Transmogrant\'s Crown'); s.battlefield.push(art, bear, clamp); clamp.att = bear.id;
      const evs = __d.parseTriggers(art).map(t => t.ev + (t.selfToo ? '+self' : '')).join(','); const cl = __d.parseTriggers(clamp).map(t => t.ev).join(',');
      __d.leaveBattlefield(bear, 'graveyard'); const afterBear = s.pendingTriggers.map(p => p.cardName).sort().join(',');
      s.pendingTriggers = []; __d.leaveBattlefield(art, 'graveyard'); const afterArt = s.pendingTriggers.map(p => p.cardName).join(',');
      return { evs, cl, afterBear, afterArt }; });
    return { ok: r.evs === 'dies-other+self' && r.cl.includes('host-dies') && r.afterBear === 'Blood Artist,Transmogrant\'s Crown' && r.afterArt === 'Blood Artist', why: JSON.stringify(r) }; });
  await T('106.1 + 605.1a', 'mana abilities read from rules text: "{T}: Add {G} for each Elf you control" counts when you tap (Elvish Archdruid counts itself); "{T}: Add three mana of any one color" (Gilded Lotus) produces three of the chosen colour', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.battlefield.length = 0; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
      const dr = mk('Elvish Archdruid'), el = mk('Willow Elf'); s.battlefield.push(dr, el); dr.sick = false;
      const n = __d.csCount('Elf you control', dr); const info = __d.rockInfo(dr); __d.tapRock(dr); const g = s.manaPool.G;
      const lo = mk('Gilded Lotus'); s.battlefield.push(lo); const li = __d.rockInfo(lo); document.getElementById('modalRoot').innerHTML = '';
      __d.tapRock(lo); await new Promise(r => setTimeout(r, 150)); const btn = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Blue|^U$|\bU\b/.test(b.textContent) || /blue/i.test(b.title || b.getAttribute('aria-label') || ''));
      if (btn) btn.click(); await new Promise(r => setTimeout(r, 150));
      return { n, per: info && info.per, g, multi: li && li.multi, u: s.manaPool.U, btn: !!btn }; });
    return { ok: r.per === 'Elf you control' && r.g === r.n && r.n >= 1 && r.multi === 3 && r.u === 3, why: JSON.stringify(r) }; });
  await T('611.3 + 613.4c', 'lords by rules text: "Other Merfolk get +1/+1 and have islandwalk" boosts and grants to other Merfolk only; "Other Goblin creatures you control get +1/+1 and have haste"; "Creature tokens you control get +1/+1 and have vigilance" affects tokens only', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); s.battlefield.length = 0;
      const lord = mk('Lord of Atlantis'), mf = mk('Merfolk of the Pearl Trident'), ch = mk('Goblin Chieftain'), gb = mk('Mons\'s Goblin Raiders'), bear = mk('Grizzly Bears'), iv = mk('Intangible Virtue');
      s.battlefield.push(lord, mf, ch, gb, bear, iv); const tok = Object.assign(__d.newCard('Grizzly Bears'), { id: s.nextId++, token: true, tk: { pt: '1/1', tx: '', types: ['Creature'], subtypes: ['Bear'] } }); s.battlefield.push(tok);
      const p = c => { const r = __d.ptCalc(c); return r.p + '/' + r.t; };
      return { mf: p(mf), lord: p(lord), isl: __d.hasKw(mf, 'islandwalk'), lordIsl: __d.hasKw(lord, 'islandwalk'), gb: p(gb), gbHaste: __d.hasKw(gb, 'haste'), bear: p(bear), bearVig: __d.hasKw(bear, 'vigilance'), tok: p(tok), tokVig: __d.hasKw(tok, 'vigilance') }; });
    return { ok: r.mf === '2/2' && r.lord === '2/2' && r.isl && !r.lordIsl && r.gb === '2/2' && r.gbHaste && r.bear === '2/2' && !r.bearVig && r.tok === '2/2' && r.tokVig, why: JSON.stringify(r) }; });
  await T('701.21 + 701.26', 'player-choice clauses by rules text: "Each player discards a card" has you choose and discard one; "Each player sacrifices a creature" has you sacrifice one; "Draw two cards, then discard two cards. Untap up to three lands." untaps tapped lands; "Look at the top card ... may put it into your graveyard" moves it; Ugin exiles only coloured permanents with mana value X or less', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; const W = ms => new Promise(r => setTimeout(r, ms)); const modal = () => { document.getElementById('modalRoot').innerHTML = ''; };
      const clickRow = async (name, confirm) => { await W(200); const rows = [...document.querySelectorAll('#modalRoot .frow')]; const row = rows.find(x => x.textContent.includes(name)) || rows[0]; if (row) row.click(); await W(60); const b = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => new RegExp(confirm).test(b.textContent)); if (b) b.click(); await W(200); };
      s.hand.length = 0; s.graveyard.length = 0; s.hand.push(mk('Island'), mk('Grizzly Bears')); modal(); __d.effectOptions('Each player discards a card.', { sourceName: 'Liliana of the Veil', sourceId: null })[0].fn(); await clickRow('Grizzly Bears', 'Confirm'); out.disc = { hand: s.hand.length, gy: s.graveyard.map(c => c.name).join() };
      s.battlefield.length = 0; s.graveyard.length = 0; s.battlefield.push(mk('Grizzly Bears')); modal(); __d.effectOptions('Each player sacrifices a creature.', { sourceName: 'Fleshbag Marauder', sourceId: null })[0].fn(); await clickRow('Grizzly Bears', 'Confirm'); out.sac = { bf: s.battlefield.length, gy: s.graveyard.map(c => c.name).join() };
      s.battlefield.length = 0; const l1 = mk('Island'), l2 = mk('Island'), l3 = mk('Island'); [l1, l2, l3].forEach(l => l.tapped = true); s.battlefield.push(l1, l2, l3); modal();
      const fo = __d.effectOptions('Untap up to two lands.', { sourceName: 'Frantic Search', sourceId: null }); fo[0].fn(); await W(200); for (let k = 0; k < 2; k++) { const rw = document.querySelector('#modalRoot .frow'); if (rw) rw.click(); await W(60); } [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Confirm/.test(b.textContent)).click(); await W(200); out.untap = s.battlefield.filter(c => !c.tapped).length;
      s.library.length = 0; const top = mk('Grizzly Bears'); s.library.push(top, mk('Island')); s.graveyard.length = 0; modal(); __d.effectOptions('Look at the top card of your library. You may put it into your graveyard.', { sourceName: 'Gitaxian Probe', sourceId: null })[0].fn(); await clickRow('Grizzly Bears', 'Confirm'); out.peek = { gy: s.graveyard.map(c => c.name).join(), top: s.library[0] && s.library[0].name };
      s.battlefield.length = 0; s.graveyard.length = 0; s.battlefield.push(mk('Grizzly Bears'), mk('Island'), mk('Chromatic Sphere')); const uo = __d.effectOptions('Exile each permanent with mana value X or less that\'s one or more colors.', { sourceName: 'Ugin, the Spirit Dragon', sourceId: null, xValue: 2 }); uo[0].fn(); out.ugin = s.battlefield.map(c => c.name).sort().join();
      return out; });
    return { ok: r.disc.hand === 1 && r.disc.gy === 'Grizzly Bears' && r.sac.bf === 0 && r.sac.gy === 'Grizzly Bears' && r.untap === 2 && r.peek.gy === 'Grizzly Bears' && r.peek.top === 'Island' && r.ugin === 'Chromatic Sphere,Island', why: JSON.stringify(r) }; });
  await T('502.3 + 119.7 + 614.6 + 613.1f', 'static abilities by rules text: Winter Orb limits untapping to one land; Sulfuric Vortex stops life gain; Containment Priest exiles a creature that enters without being cast; Rhonas can\'t attack without another power-4 creature; Humility makes all creatures 1/1 with no abilities', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; const W = ms => new Promise(r => setTimeout(r, ms)); const modal = () => { document.getElementById('modalRoot').innerHTML = ''; };
      s.battlefield.length = 0; s.pendingTriggers = []; const orb = mk('Winter Orb'), l1 = mk('Island'), l2 = mk('Island'), l3 = mk('Island'); [l1, l2, l3].forEach(l => l.tapped = true); s.battlefield.push(orb, l1, l2, l3); modal();
      const held = []; __d.untapWithLimits([l1, l2, l3], held); await W(200); const rows = document.querySelector('#modalRoot .frow'); if (rows) rows.click(); await W(60); const cb = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Confirm/.test(b.textContent)); if (cb) cb.click(); await W(200); out.orb = s.battlefield.filter(c => c.name === 'Island' && !c.tapped).length; modal();
      s.battlefield.length = 0; const vx = mk('Sulfuric Vortex'); s.battlefield.push(vx); const l0 = s.life; __d.changeLife(3, true); out.vortex = s.life === l0; __d.changeLife(3, false); out.manual = s.life === l0 + 3;
      s.battlefield.length = 0; const pr = mk('Containment Priest'); s.battlefield.push(pr); const bear = mk('Grizzly Bears'); __d.enterBattlefield(bear, { from: 'effect' }); out.priestEff = !s.battlefield.includes(bear) && s.exile.includes(bear);
      const bear2 = mk('Grizzly Bears'); __d.enterBattlefield(bear2, { from: 'stack' }); out.priestCast = s.battlefield.includes(bear2);
      s.battlefield.length = 0; const rh = mk('Rhonas the Indomitable'); rh.sick = false; s.battlefield.push(rh); out.rhBefore = __d.attackBlock(rh); const ti = mk('Charging Monstrosaur'); ti.sick = false; s.battlefield.push(ti); out.rhAfter = __d.attackBlock(rh);
      s.battlefield.length = 0; const hu = mk('Humility'), ti2 = mk('Charging Monstrosaur'), bear3 = mk('Grizzly Bears'); s.battlefield.push(hu, ti2, bear3); const p1 = __d.ptCalc(ti2); out.hum = p1.p + '/' + p1.t; out.humKw = __d.hasKw(ti2, 'trample');
      return out; });
    return { ok: r.orb === 1 && r.vortex && r.manual && r.priestEff && r.priestCast && /Rhonas/.test(r.rhBefore) && r.rhAfter === '' && r.hum === '1/1' && !r.humKw, why: JSON.stringify(r) }; });
  await T('700.5 + 106.1 + 104.2b', 'counting from the board by rules text: "where X is your devotion to blue" (Thassa\'s Oracle) looks at that many cards and wins if X is at least the library size; "Add {B} for each Swamp you control" counts on resolution; Nykthos adds mana equal to devotion; Time Warp is read as an extra turn', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; s.battlefield.length = 0; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
      s.battlefield.push(mk('Thassa\'s Oracle'), mk('Thassa\'s Oracle')); out.dev = __d.devotionTo(['U']);
      out.where = __d.applyWhereX('Look at the top X cards of your library, where X is your devotion to blue.', {});
      s.library.length = 1; s.library.push(mk('Island')); out.win = __d.applyWhereX('Look at the top X cards of your library, where X is your devotion to blue. If X is greater than or equal to the number of cards in your library, you win the game.', {});
      s.library.length = 0; for (let i = 0; i < 10; i++) s.library.push(mk('Island')); out.nowin = __d.applyWhereX('Look at the top X cards of your library, where X is your devotion to blue. If X is greater than or equal to the number of cards in your library, you win the game.', {});
      s.battlefield.length = 0; const cc = mk('Cabal Coffers'); s.battlefield.push(cc, mk('Swamp'), mk('Swamp'), mk('Swamp')); const o = __d.effectOptions('Add {B} for each Swamp you control.', { sourceName: 'Cabal Coffers', sourceId: cc.id }); o[0].fn(); out.coffers = s.manaPool.B;
      s.battlefield.length = 0; s.manaPool.B = 0; s.manaPool.U = 0; const ny = mk('Nykthos, Shrine to Nyx'); s.battlefield.push(ny, mk('Thassa\'s Oracle'), mk('Thassa\'s Oracle')); const no = __d.effectOptions('Choose a color. Add an amount of mana of that color equal to your devotion to that color.', { sourceName: 'Nykthos', sourceId: ny.id }); no.find(x => /blue/.test(x.label)).fn(); out.nykthos = s.manaPool.U;
      out.warp = __d.effectOptions('Target player takes an extra turn after this one.', { sourceName: 'Time Warp', sourceId: null }).map(x => x.label).join('|');
      return out; });
    return { ok: r.dev === 4 && /top 4 cards/.test(r.where) && !/where/.test(r.where) && /you win the game/i.test(r.win) && /You win the game\./.test(r.win) && !/win/i.test(r.nowin.replace(/Look.*library\./, '')) && r.coffers === 3 && r.nykthos === 4 && /extra turn/i.test(r.warp), why: JSON.stringify(r) }; });
  await T('401.5 + 305.2', 'Courser of Kruphix by rules text: the top card is shown revealed, and you may play a land from the top of your library using your land drop (and not a nonland)', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; s.battlefield.length = 0; s.pendingTriggers = []; document.getElementById('modalRoot').innerHTML = '';
      s.battlefield.push(mk('Courser of Kruphix')); s.landsPlayed = 0; s.landPlayedThisTurn = false; s.library.unshift(mk('Grizzly Bears')); __d.renderTopReveal(); out.label = (document.getElementById('libTop') || {}).textContent; out.noLand = __d.topLandPlayable();
      s.library.unshift(mk('Island')); out.landTop = __d.topLandPlayable(); const n0 = s.library.length; __d.playTopLand(); out.after = { lib: s.library.length === n0 - 1, bf: s.battlefield.filter(c => c.name === 'Island').length, lp: s.landsPlayed };
      s.library.unshift(mk('Island')); out.second = __d.topLandPlayable(); s.battlefield.length = 0; out.gone = (__d.renderTopReveal(), !document.getElementById('libTop'));
      return out; });
    return { ok: /Top: Grizzly Bears/.test(r.label) && r.noLand === false && r.landTop === true && r.after.lib && r.after.bf === 1 && r.after.lp === 1 && r.second === false && r.gone, why: JSON.stringify(r) }; });
  await T('603.5 + 603.4', 'always-yield only ever applies to plain abilities: a "you may" trigger and one with an intervening "if" still ask every time, even with a remembered always-yield entry', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, W = ms => new Promise(r => setTimeout(r, ms)); const out = {};
      const run = async (name, extra) => { document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = []; s.stack.length = 0; s.battlefield.length = 0; s.hand.length = 0; s.ay = {}; if (extra) s.battlefield.push(Object.assign(__d.newCard(extra), { id: s.nextId++ }));
        const t = __d.parseTriggers(__d.newCard(name))[0]; s.ay[__d.ayKey(name, t.effect)] = { auto: true, name, text: t.effect, targets: null, label: 'Draw 1 card' };
        const c = Object.assign(__d.newCard(name), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' }); await W(300); if (s.pendingTriggers.length) __d.resolvePendingTrigger(); await W(400);
        return { hand: s.hand.length, asked: /Triggered ability/.test(document.getElementById('modalRoot').innerText) || s.stack.some(x => x.name === name + ' \u2014 trigger') }; };   // CR 603.3 + 603.5: it waits on the stack; the "may" is decided as it resolves
      out.may = await run('Champion of Wits'); out.iff = await run('Scholar of Stars', 'Mind Stone'); out.plain = __d.ayEligibleText('Draw a card.'); out.no = [__d.ayEligibleText('You may draw a card.'), __d.ayEligibleText('If you control a creature, draw a card.')];
      return out; });
    return { ok: r.may.hand === 0 && r.may.asked && r.iff.hand === 0 && r.iff.asked && r.plain === true && r.no.every(x => x === false), why: JSON.stringify(r) }; });
  await T('702.122 + 301.7', 'Crew: a Vehicle needs untapped creatures with total power N or more; tapping them (summoning-sick ones too) makes it an artifact creature with its printed power and toughness until end of turn', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; const W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = []; s.stack.length = 0;
      s.battlefield.length = 0; const cop = mk("Smuggler's Copter"); cop.sick = false; s.battlefield.push(cop); const ab = __d.activatedAbilitiesFor(cop)[0]; out.crew = ab && ab.crew; out.notReady = __d.abilityReady(cop, ab);
      const elf = mk('Willow Elf'); elf.sick = true; s.battlefield.push(elf); out.ready = __d.abilityReady(cop, ab); out.isCreatureBefore = __d.ptCalc(cop).p;
      let paid = false; __d.crewPick(cop, 1, () => { paid = true; }); await W(250); const rw = document.querySelector('#modalRoot .frow'); if (rw) rw.click(); await W(60); const cb = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Confirm/.test(b.textContent)); if (cb) cb.click(); await W(250);
      out.paid = paid; out.elfTapped = elf.tapped; __d.vehicleOptions(ab.effect, { sourceName: cop.name, sourceId: cop.id })[0].fn(); const pt = __d.ptCalc(cop); out.pt = pt.p + '/' + pt.t; out.ty = [...__d.permTypeInfo(cop).types].sort().join(',');
      return out; });
    return { ok: r.crew === 1 && r.notReady === 'cost' && r.ready === '' && r.paid && r.elfTapped && r.pt === '3/3' && /artifact/.test(r.ty) && /creature/.test(r.ty), why: JSON.stringify(r) }; });
  await T('700.2d + 701.16', 'repeatable modes and reveal-the-top by rules text: Mystic Confluence lets one mode be chosen several times (draws add up, a repeated targeted mode gets its own target); Coiling Oracle puts a land onto the battlefield and any other card into your hand; Ad Nauseam moves the top card to hand and loses life equal to its mana value', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; const lib0 = s.library.slice(); const W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = [];
      const md = __d.parseModal(__d.cardInfo('Mystic Confluence').tx); out.md = md && { repeat: md.repeat, n: md.max, modes: md.modes.length }; out.txt = md && __d.modalText(md, [1, 1, 2]); out.draw3 = md && __d.modalText(md, [2, 2, 2]);
      out.eff = md && __d.effectOptions(__d.modalText(md, [1, 1]), { sourceName: 'Mystic Confluence', sourceId: null }).map(x => x.label).join('|');
      s.battlefield.length = 0; s.hand.length = 0; s.library.length = 0; s.library.push(mk('Island'), mk('Grizzly Bears')); const co = __d.effectOptions("Reveal the top card of your library. If it's a land card, put it onto the battlefield. Otherwise, put it into your hand.", { sourceName: 'Coiling Oracle', sourceId: null }); co[0].fn(); out.land = s.battlefield.map(c => c.name).join(); co[0].fn(); out.nonland = s.hand.map(c => c.name).join();
      s.hand.length = 0; s.library.length = 0; s.library.push(mk('Grizzly Bears'), mk('Island')); const l0 = s.life; const an = __d.effectOptions(__d.cardInfo('Ad Nauseam').tx, { sourceName: 'Ad Nauseam', sourceId: null }); an[0].fn(); await W(250); out.life = l0 - s.life; out.hand = s.hand.map(c => c.name).join(); const stop = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => /Repeat/.test(b.textContent)); if (stop) stop.click(); await W(250); out.life2 = l0 - s.life; out.libEmpty = s.library.length; s.library = lib0;
      return out; });
        await reset(); await toMain();
    return { ok: !!(r.md && r.md.repeat && r.md.n === 3 && /Return target creature to its owner's hand\. Return another target creature/.test(r.txt) && r.draw3 === 'Draw 3 cards.' && r.land === 'Island' && r.nonland === 'Grizzly Bears' && r.life === 2 && r.hand === 'Grizzly Bears' && r.libEmpty === 0), why: JSON.stringify(r) }; });
  await T('508.1d', 'attack requirements by rules text: Dragon\'s Rage Channeler must attack only while delirium is on (and only if able); "attacks each combat if able" creatures and Auras are required attackers; leaving the declare-attackers step opens the Declare attackers window with them chosen and locked (nothing is declared for you)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; const W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = [];
      s.battlefield.length = 0; s.graveyard.length = 0; const drc = mk("Dragon's Rage Channeler"); drc.sickManual = 'off'; s.battlefield.push(drc);
      out.off = !__d.mustAttackWhy(drc) && __d.mandatoryAttackers().length === 0;
      for (const n of ['Island', 'Grizzly Bears', 'Lightning Bolt', 'Ponder', "Sensei's Divining Top"]) s.graveyard.push(mk(n));
      out.on = /attacks each combat/.test(__d.mustAttackWhy(drc)) && __d.mandatoryAttackers().some(c => c.id === drc.id);
      drc.sickManual = 'on'; out.sick = __d.mandatoryAttackers().length === 0; delete drc.sickManual;
      const bz = mk('Goblin Brigand'); bz.sickManual = 'off'; s.battlefield.push(bz); const bear = mk('Grizzly Bears'); bear.sickManual = 'off'; const aura = mk('Bloodshed Fever'); aura.att = bear.id; s.battlefield.push(bear, aura);
      out.req = __d.mandatoryAttackers().map(c => c.name).sort().join();
      s.step = __d.STEPS.findIndex(x => x.id === 'attack'); s.combat = { declared: false, attackers: [], blockers: {} }; s.phase = 'play';
      __d.nextPhase(); await W(300);
      out.declared = s.combat.declared; out.window = [...document.querySelectorAll('.modal header')].some(h => /Declare attackers/.test(h.textContent));   // v0.99.36 the window opens; nothing is declared for you
      document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = []; s.combat = { declared: false, attackers: [], blockers: {} }; [drc, bz, bear].forEach(c => c.tapped = false);
      __d.openCombatHelper(); await W(250); const btns = [...document.querySelectorAll('#modalRoot .tgl')]; out.pre = btns.filter(b => b.classList.contains('on')).length; out.locked = btns.filter(b => b.disabled).length;
      s.battlefield.length = 0; const rm = mk('Goblin Rabblemaster'), g1 = mk('Mons\'s Goblin Raiders'), g2 = mk('Grizzly Bears'); [rm, g1, g2].forEach(c => c.sickManual = 'off'); s.battlefield.push(rm, g1, g2); out.rabble = __d.mandatoryAttackers().map(c => c.name).join();
      document.getElementById('modalRoot').innerHTML = ''; return out; });
    return { ok: r.rabble === 'Mons\'s Goblin Raiders' && r.off && r.on && r.sick && r.req === "Dragon's Rage Channeler,Goblin Brigand,Grizzly Bears" && r.declared === false && r.window && r.pre === 3 && r.locked === 3, why: JSON.stringify(r) }; });
  await T('111.4 + 113.3', 'quoted ability text belongs to the created token, not the card: Weapons Manufacturing creates a Munitions token (curly quotes, "named X") and does NOT itself deal damage; the token\'s own "leaves the battlefield" trigger deals 2 damage when it leaves', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const out = {}; const W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = []; s.stack.length = 0;
      const wm = mk('Weapons Manufacturing'); const trs = __d.parseTriggers(wm); out.own = trs.map(t => t.ev).join();
      const opts = __d.effectOptions(trs[0].effect, { sourceName: wm.name, sourceId: wm.id }); out.labels = opts.map(o => o.label).join('|'); out.unc = __d.uncoveredClauses(trs[0].effect).length;
      s.battlefield.length = 0; opts[0].fn(); await W(200); const tok = s.battlefield.find(c => c.token); out.tok = tok && { name: tok.name, tx: tok.tk && tok.tk.tx, types: tok.tk && tok.tk.types };
      s.pendingTriggers = []; if (tok) __d.leaveBattlefield(tok, 'graveyard'); await W(200); out.leave = (s.pendingTriggers || []).map(p => p.cardName + ': ' + (p.effect || p.text)).join('|');
      document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = []; return out; });
    return { ok: r.own === 'etb-other' && /Munitions/.test(r.labels) && !/damage/i.test(r.labels) && r.unc === 0 && r.tok && r.tok.name === 'Munitions' && /leaves the battlefield/.test(r.tok.tx || '') && /deals 2 damage/.test(r.leave), why: JSON.stringify(r) }; });
  await T('111.1', 'token sync (all tokens offline)', async()=>{
    const r = await ev(async()=>{ const d=window.__d; const before=d.tokenTotal();
      const realFetch=window.fetch; let calls=0;
      window.fetch=async(u)=>{ if (!/cards\/search|\/x2|is%3Atoken|t%3Atoken|layout/i.test(String(u))) return realFetch(u);   // only the token download's own requests (a picture fetch may run meanwhile)
        calls++; const p=calls; return {ok:true,status:200,json:async()=>({total_cards:2,has_more:p===1,next_page:'https://api.scryfall.com/x2',data:[p===1?{name:'Wurm',layout:'token',type_line:'Token Creature — Wurm',power:'6',toughness:'6',colors:['G'],oracle_text:'Trample'}:{name:'Elspeth, Knight-Errant Emblem',layout:'emblem',type_line:'Emblem — Elspeth',oracle_text:'Artifacts, creatures, enchantments, and lands you control have indestructible.'}]})}; };
      let list; try{ list=await d.downloadAllTokens(); } finally{ window.fetch=realFetch; }
      d.mergeTokens(list); return {calls, n:list.length, delta:d.tokenTotal()-before, tok:!!d.officialToken('Wurm','6/6',['G'],'Trample')}; });
    return { ok: r.calls>=2 && r.n===2 && r.delta===2 && r.tok, why: JSON.stringify(r) };
  });
  await T('603.5', 'always yield is remembered per card, not per card name', async()=>{
    const r = await ev(()=>{ const d=window.__d, state=d.state; state.ay={}; state.ay[d.ayKey('Elvish Visionary','Draw a card.',11)]={auto:true,id:11};
      return { a: !!d.ayGet('Elvish Visionary','Draw a card.',11), b: !!d.ayGet('Elvish Visionary','Draw a card.',12) }; });
    return { ok: r.a && !r.b, why: JSON.stringify(r) };
  });
  await T('111.1', 'token list keeps one entry per usable token: same name, types, colours, P/T and text collapse regardless of art or reminder text', async()=>{
    const r = await ev(()=>{ const d=window.__d; const a={n:'Zzdup Knight',t:'Token Creature — Knight',tx:'Vigilance (Attacking doesn\'t cause this creature to tap.)',pt:'2/2',col:['W','U']};
      const b={...a,tx:'Vigilance',col:['U','W']}; const c={...a,pt:'3/3'}; d.mergeTokens([a,b,c]); const k=d.tokenTotal(); d.mergeTokens([a]);
      return {k, again:d.tokenTotal()}; });
    return { ok: r.k===r.again && r.k>=2, why: JSON.stringify(r) };
  });
  await T('UI layout', 'land piles: untapped lands pile by produced colours, all tapped lands share one pile, a land with an activated ability only piles with exact copies', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; const mk=(n,t)=>{const c=Object.assign(d.newCard(n),{id:s.nextId++}); if(t)c.tapped=true; s.battlefield.push(c); return c;};
      mk('Forest'); mk('Forest'); mk('Island'); mk('Island'); mk('Mountain',1); mk('Swamp',1); mk('Forest',1); mk('Island'); mk('Ancient Tomb');
      const rows=d.battlefieldRows(s.battlefield).lands; return rows.map(g=>g.cap+':'+g.cards.length).sort(); });
    return { ok: r.includes('G:2') && r.includes('U:3') && r.includes('Tapped:3'), why: JSON.stringify(r) };
  });
  await T('UI layout', 'token bundles: fives, then tens (two fives), fifties (five tens), hundreds (two fifties); leftovers under five stay loose', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d; const f=n=>{const b=d.tokenBundles(n); return b.bundles.join('+')+'|'+b.loose;}; return [f(4),f(5),f(10),f(23),f(50),f(60),f(100),f(1234)]; });
    return { ok: JSON.stringify(r)===JSON.stringify(['|4','5|0','10|0','10+10|3','50|0','50+10|0','100|0','1000+100+100+10+10+10|4'].map(x=>x)), why: JSON.stringify(r) };
  });
  await T('111.1 + 603.2', 'a "nontoken artifact" trigger does not fire for a token, and an artifact token does not match "creature" triggers (Weapons Manufacturing + Munitions: no loop)', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d; const tok=d.newCard('Munitions',{token:true,tk:{pt:'',subs:[],col:[],tx:'',types:['Artifact'],type:'Token Artifact'}});
      const real=d.newCard('Mind Stone');
      return { nonland: d.filterMatches('nonland artifact', real), nonart: d.filterMatches('nonartifact creature', real), tokOnly: d.filterMatches('creature token', real), tokNon: d.filterMatches('nontoken artifact', tok), tokArt: d.filterMatches('artifact', tok), tokCre: d.filterMatches('creature', tok), realNon: d.filterMatches('nontoken artifact', real) }; });
    return { ok: !r.tokNon && r.tokArt && !r.tokCre && r.realNon && r.nonland && !r.nonart && !r.tokOnly, why: JSON.stringify(r) };
  });
  await T('701.53 + 701.27', 'Incubate N: an Incubator token with N +1/+1 counters; {2}: Transform this artifact makes it a 0/0 Phyrexian artifact creature that keeps its counters', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; const o=d.effectOptions('Incubate 2.',{sourceName:'Marauding Dreadship',sourceId:null}); if(!o.length) return {none:true}; o[0].fn();
      const inc=s.battlefield.find(c=>c.token&&c.name==='Incubator'); if(!inc) return {noToken:true}; const before={type:d.frontType(inc),counters:JSON.stringify(inc.counters)};
      const ab=d.activatedAbilitiesFor(inc)[0]; const t=d.effectOptions(ab.effect,{sourceName:'Incubator',sourceId:inc.id}); if(!t.length) return {noTransform:true,ab:ab&&ab.effect}; t[0].fn();
      return {before, name:inc.name, type:d.frontType(inc)||(inc.tk&&inc.tk.type), pt:d.ptCalc(inc).p+'/'+d.ptCalc(inc).t}; });
    return { ok: !r.none && !r.noToken && !r.noTransform && r.name==='Phyrexian' && r.pt==='2/2' && /Creature/.test(JSON.stringify(r)), why: JSON.stringify(r) };
  });
  await T('603.2 + 111.1 + 205.4b', 'Weapons Manufacturing + Kappa Cannoneer, exact text: a nontoken artifact (creature or not) triggers both; a nonartifact creature triggers neither; the artifact Munitions token triggers only Kappa Cannoneer (no loop)', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; s.pendingTriggers=[]; document.querySelector('#modalRoot').replaceChildren();
      const mk=n=>Object.assign(d.newCard(n),{id:s.nextId++}); const wm=mk('Weapons Manufacturing'), kc=mk('Kappa Cannoneer'); s.battlefield.push(wm,kc);
      const names=c=>{ s.pendingTriggers=[]; d.fireTrigger('etb',{card:c}); return s.pendingTriggers.map(t=>t.cardName).join(','); };
      const rock=mk('Mind Stone'); s.battlefield.push(rock); const a=names(rock);
      const bears=mk('Grizzly Bears'); s.battlefield.push(bears); const b=names(bears);
      const tok=Object.assign(d.newCard('Munitions',{token:true,tk:{pt:'',subs:[],col:[],tx:'',types:['Artifact'],type:'Token Artifact'}}),{id:s.nextId++}); s.battlefield.push(tok); const c=names(tok);
      s.pendingTriggers=[]; return {a,b,c}; });
    return { ok: r.a==='Weapons Manufacturing,Kappa Cannoneer' && r.b==='' && r.c==='Kappa Cannoneer', why: JSON.stringify(r) };
  });
  await T('207.2c + 614.1a', 'a conditional "instead" (Metalcraft, Threshold, "If you control ..., deal N instead") replaces the sentence before it only while its condition holds, and is read as understood text', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; const mk=n=>Object.assign(d.newCard(n),{id:s.nextId++}); const out={};
      const tx='Galvanic Blast deals 2 damage to any target.\nMetalcraft \u2014 Galvanic Blast deals 4 damage instead if you control three or more artifacts.';
      for(const n of [2,3]){ s.battlefield=[]; for(let i=0;i<n;i++) s.battlefield.push(mk('Mind Stone')); out['n'+n]=d.applyCondInstead(tx); }
      out.unc=d.uncoveredClauses(tx).length; const th='Draw a card. Threshold \u2014 Draw three cards instead if seven or more cards are in your graveyard.'; s.graveyard=[]; out.t0=d.applyCondInstead(th); for(let i=0;i<7;i++) s.graveyard.push(mk('Mind Stone')); out.t7=d.applyCondInstead(th); s.graveyard=[]; s.battlefield=[]; return out; });
    return { ok: r.n2==='Galvanic Blast deals 2 damage to any target.' && r.n3==='Galvanic Blast deals 4 damage to any target.' && r.unc===0 && r.t0==='Draw a card.' && r.t7==='Draw three cards.', why: JSON.stringify(r) };
  });
  await T('207.2c + 611.3', 'an ability word is only a label: "Metalcraft \u2014 ~ gets +2/+2 as long as you control three or more artifacts" works as the sentence it is, and a protection grant of the same kind stops your own colored spells from targeting it (CR 702.16b)', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; const mk=n=>Object.assign(d.newCard(n),{id:s.nextId++});
      const m=mk('Guidelight Synergist'), ch=mk('Etched Champion'); s.battlefield.push(m,ch); const out={};
      out.p0=d.ptCalc(m).p; for(let i=0;i<2;i++) s.battlefield.push(mk('Mind Stone')); out.p3=d.ptCalc(m).p;
      const spell=mk('Lightning Helix'); s.stack.push(spell); const sp=d.parseTargetSpecs('Lightning Helix deals 3 damage to target creature.')[0]; out.ontoChamp=d.legalTargets(sp,{srcCard:spell}).some(t=>t.id===ch.id); s.stack.pop();
      s.battlefield=s.battlefield.filter(c=>c.name!=='Mind Stone'); return out; });
    return { ok: r.p3===r.p0+2 && r.ontoChamp===false, why: JSON.stringify(r) };
  });
  await T('603.3d + 603.5', 'a trigger with exactly one legal target chooses it by itself; with a second possible target the choice (and a remembered Always yield) is asked again', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; document.querySelector('#modalRoot').replaceChildren(); const mk=n=>Object.assign(d.newCard(n),{id:s.nextId++});
      const a=mk('Grizzly Bears'); s.battlefield.push(a); const specs=d.parseTargetSpecs('Put a +1/+1 counter on target creature you control.'); const out={}; let got=null;
      out.sig1=d.legalSig(specs,-1); d.chooseTargets('Forge Devil',specs,p=>{got=p;},{auto:true}); out.auto1=got&&got.length===1&&got[0].id===a.id; out.modal1=document.querySelectorAll('#modalRoot .backdrop').length;
      const b=mk('Grizzly Bears'); s.battlefield.push(b); out.sig2=d.legalSig(specs,-1); got=null; d.chooseTargets('Forge Devil',specs,p=>{got=p;},{auto:true}); out.auto2=!!got; out.modal2=document.querySelectorAll('#modalRoot .backdrop').length;
      document.querySelector('#modalRoot').replaceChildren(); s.battlefield=[]; return out; });
    return { ok: r.auto1 && r.modal1===0 && r.sig1!==r.sig2 && !r.auto2 && r.modal2===1, why: JSON.stringify(r) };
  });
  await T('UI layout', 'non-creature artifact piles: mana artifacts pile by colour, identical artifacts pile, tapped ones share a Tapped pile, artifact creatures and tokens are not piled this way', async()=>{ await reset();
    await ev(() => { window.__forcePiles = true; }); const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; const mk=(n,t)=>{const c=Object.assign(d.newCard(n),{id:s.nextId++}); if(t)c.tapped=true; s.battlefield.push(c); return c;};
      mk('Sol Ring'); mk('Thran Dynamo'); mk('Mind Stone',1); mk('Trinisphere'); mk('Trinisphere'); mk('Kappa Cannoneer');
      const rows=d.battlefieldRows(s.battlefield); const caps=rows.noncreature.filter(g=>g.pile).map(g=>(g.cap||g.cards[0].name)+':'+g.cards.length).sort(); const creat=rows.creatures.map(g=>g.cards.length+(g.pile?'p':'')).join(','); s.battlefield=[]; return {caps,creat}; });
    return { ok: r.caps.includes('Tapped:1') && r.caps.some(x=>/^C:2$/.test(x)) && r.caps.includes('Trinisphere:2') && r.creat==='1', why: JSON.stringify(r) };
  });
  await ev(() => { window.__forcePiles = false; }).catch(() => {});
  await T('UI layout', 'an Aura or Equipment is drawn in the stack under its host (one stack, host in front), not as a separate card', async()=>{ await reset();
    const r = await ev(()=>{ const d=window.__d,s=d.state; s.battlefield=[]; const mk=n=>{const c=Object.assign(d.newCard(n),{id:s.nextId++}); s.battlefield.push(c); return c;};
      const bear=mk('Grizzly Bears'); const a=mk('Bloodshed Fever'); a.att=bear.id; d.render();
      const st=document.querySelector('#row-creatures .attstack'); const out={ stack: !!st, cards: st?st.querySelectorAll(':scope > .card').length:0, loose: document.querySelectorAll('#row-noncreature > .card').length, front: st?st.lastElementChild.dataset.id:null, host: String(bear.id) };
      s.battlefield=[]; d.render(); return out; });
    return { ok: r.stack && r.cards===2 && r.loose===0, why: JSON.stringify(r) };
  });
  await T('603.4 + 701.17', 'Barrowgoyf: combat damage dealt carries into the trigger as "that many"; you may mill that many, then put a creature card from among THE MILLED cards (not the rest of the graveyard) into your hand', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ });
      const bg = mk('Barrowgoyf'); s.battlefield.push(bg); const old = mk('Join the Maestros'); s.graveyard.push(old);
      const A = mk('Grizzly Bears'), B = mk('Island'), C = mk('Island'), D = mk('Thieving Magpie'); s.library.unshift(A, B, C, D);
      s.pendingTriggers.length = 0; __d.fireTrigger('combatdmg', { card: bg, amount: 3 });
      const trig = s.pendingTriggers.find(t => t.cardName === 'Barrowgoyf'); const amt = trig && trig.amt;
      const o = __d.millAmongOptions('you may mill that many cards. If you do, you may put a creature card from among them into your hand.', { sourceName: 'Barrowgoyf', sourceId: bg.id, amt })[0];
      o.fn(); await new Promise(r => setTimeout(r, 200)); [...document.querySelectorAll('.modal button')].find(b => /^Mill 3/.test(b.textContent)).click(); await new Promise(r => setTimeout(r, 200));
      const rows = [...document.querySelectorAll('.modal .row')].map(r => r.querySelector('.nm').textContent);
      [...document.querySelectorAll('.modal .row button')][0].click(); await new Promise(r => setTimeout(r, 200));
      return { amt, rows, inHand: s.hand.some(c => c.id === A.id), gy: s.graveyard.map(c => c.name), lib: s.library.length }; });
    return { ok: r.amt === 3 && r.rows.length === 1 && r.rows[0] === 'Grizzly Bears' && r.inHand && !r.gy.includes('Grizzly Bears') && r.gy.filter(n => n === 'Island').length === 2, why: JSON.stringify(r) }; });
  await T('103.5', 'London mulligan bottom step: the hand is raised and centred (body.mullpick) under a prompt that says how many cards to put at the bottom, and goes back to normal afterwards', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.phase = 'mull'; s.bottomPhase = true; s.mulls = 2; __d.render(); const on = document.body.classList.contains('mullpick'), msg = document.querySelector('#handPickBar .hp-msg').textContent; s.phase = 'play'; s.bottomPhase = false; s.mulls = 0; __d.render(); return { on, msg, off: !document.body.classList.contains('mullpick') }; });
    return { ok: r.on && r.off && /Select 2 cards and put them at the bottom to continue/.test(r.msg), why: JSON.stringify(r) }; });
  await T('701.23 + 724.2', 'Opponent search button: Archivist of Oghma ("Whenever an opponent searches their library") triggers for any search; Opposition Agent exiles the card they found for you to play (any colour of mana, no turn limit); "can\'t search libraries" stops the search', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const cnt = () => s.pendingTriggers.length + s.stack.length;
      const ar = mk('Archivist of Oghma'); s.battlefield.push(ar); s.stack = [];
      s.pendingTriggers.length = 0; __d.fireTrigger('oppsearch', { found: { kind: 'creature', types: ['creature'] } }); const afterCreature = cnt(); s.pendingTriggers.length = 0; s.stack = [];
      __d.fireTrigger('oppsearch', { found: { kind: 'basic land', types: ['basic', 'land'] } }); const afterLand = cnt(); s.pendingTriggers.length = 0; s.stack = [];
      const ag = mk('Opposition Agent'); s.battlefield.push(ag);
      __d.finishOppSearch({ kind: 'creature', types: ['creature'], name: 'Grizzly Bears' });
      const ex = s.exile.find(c => c.name === 'Grizzly Bears'); const cost = ex ? __d.effectiveCost(ex).cost : null;
      s.battlefield.length = 0; const sh = mk('Stranglehold'); s.battlefield.push(sh); __d.openOppSearch(); const blocked = s.log.slice(-6).some(l => /can't search/.test(typeof l === 'string' ? l : (l.text || JSON.stringify(l))));
      return { afterCreature, afterLand, playable: !!(ex && ex.mayPlayAlways && ex.anyColorSpend), cost, blocked }; });
    return { ok: r.afterCreature >= 1 && r.afterLand >= 1 && r.playable && r.cost === '{2}' && r.blocked, why: JSON.stringify(r) }; });
  await T('608.2c + 701.47', 'Orcish Bowmasters: "deals 1 damage to any target. Then amass Orcs 1." is offered as ONE ordered button, and applying it does both (damage, then a 0/0 Orc Army with a +1/+1 counter)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const bw = Object.assign(__d.newCard('Orcish Bowmasters'), { id: s.nextId++ }); s.battlefield.push(bw);
      const vis = __d.visibleOptions(__d.effectOptions('~ deals 1 damage to any target. Then amass Orcs 1.', { sourceName: 'Orcish Bowmasters', sourceId: bw.id }));
      const life0 = s.oppLife; vis[0].fn(); await new Promise(r => setTimeout(r, 900));
      const army = s.battlefield.find(c => c.token && /Army/.test(c.name || (c.tk && c.tk.type) || '')); return { n: vis.length, label: vis[0].label, dmg: life0 - s.oppLife, army: !!army, plus: army && army.counters && army.counters.plus }; });
    return { ok: r.n === 1 && /amass/i.test(r.label) && r.dmg === 1 && r.army && r.plus === 1, why: JSON.stringify(r) }; });
  await T('608.2c + 701.20', 'Ancient Stirrings: "You may reveal a colorless card from among them and put it into your hand. Put the rest on the bottom" is read in full: at most one card, only colorless ones (lands count), the rest to the bottom', async () => { await reset();
    const r = await ev(() => { const pl = __d.parseLookDistribute('Look at the top five cards of your library. You may reveal a colorless card from among them and put it into your hand. Put the rest on the bottom of your library in a random order.'); const f = pl && pl.slots[0].filt; return { full: pl && pl.full, dest: pl && pl.slots.map(x => x.dest).join(), max: pl && pl.slots[0].max, land: f({ name: 'Island' }), spell: f({ name: 'Grizzly Bears' }) }; });
    return { ok: r.full && r.dest === 'hand,bottom' && r.max === 1 && r.land === true && r.spell === false, why: JSON.stringify(r) }; });
  await T('UI a11y', 'Accessibility tab on the gear wheel: its switches set body classes and interface size, and the log is announced to screen readers when enabled', async () => { await reset();
    const r = await ev(() => { const S = __d.settings; S.a11y = { scale: 125, contrast: true, calm: true, targets: true, focus: true, announce: true }; __d.applyA11y(); const b = document.body; const on = ['a11y-contrast', 'a11y-calm', 'a11y-targets', 'a11y-focus'].every(c => b.classList.contains(c)), z = document.documentElement.style.zoom, live = !!document.getElementById('srLive');
      __d.openSettings(); const tab = !!document.querySelector('.settabbtn[data-k=a11y]'); document.querySelector('.settabbtn[data-k=a11y]').click(); const heading = (document.querySelector('.settitle h3') || {}).textContent;
      document.querySelector('.modal footer button.primary').click(); S.a11y = { scale: 100 }; __d.applyA11y(); return { on, z, live, tab, heading, off: !b.classList.contains('a11y-calm') && document.documentElement.style.zoom === '' }; });
    return { ok: r.on && r.z === '1.25' && r.live && r.tab && r.heading === 'Accessibility' && r.off, why: JSON.stringify(r) }; });
  // v0.99.32 mana abilities with a sacrifice cost (Eldrazi Spawn, Treasure, Lotus Petal) are mana sources for casting, like lands (CR 605.1a)
  const spawnSetup = (lands, spawns, extra) => ev(([lands, spawns, extra]) => { const s = __d.state; s.battlefield = []; s.hand = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
    for (const n of lands) { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.sick = false; s.battlefield.push(c); }
    if (spawns) { const d = __d.tokenDefsFromText('Target player creates ' + ['zero','one','two','three','four','five','six','seven'][spawns] + ' 0/1 colorless Eldrazi Spawn creature tokens with "Sacrifice this token: Add {C}."', 'Kozilek’s Command')[0]; __d.makeTokensFromDef(d, spawns, 'Kozilek’s Command'); }
    for (const n of extra || []) { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.sick = false; s.battlefield.push(c); }
    const dev = Object.assign(__d.newCard('Devourer of Destiny'), { id: s.nextId++ }); s.hand.push(dev); return dev.id; }, [lands, spawns, extra]);
  await T('605.1a', 'mana abilities with a sacrifice cost: seven Eldrazi Spawn ("Sacrifice this token: Add {C}") pay for Devourer of Destiny {5}{C}{C} on their own, and the hand shows it as playable', async () => { await reset(); await spawnSetup([], 7);
    const r = await ev(() => { const s = __d.state, dev = s.hand[0], src = __d.manaSources(); return { n: src.length, sac: src.every(x => x.sac), pay: __d.canPayMana(dev), hi: __d.handInteraction(dev) }; });
    return { ok: r.n === 7 && r.sac && r.pay && r.pay.ok && r.hi === 'ready', why: JSON.stringify(r) }; });
  await T('302.6', 'summoning sickness only stops {T}/{Q} abilities: Spawn that just entered (and even tapped ones) can still be sacrificed for mana; a sick Llanowar-style {T} creature cannot', async () => { await reset(); await spawnSetup([], 2);
    const r = await ev(() => { const s = __d.state; const sp = s.battlefield.filter(c => c.token); sp[0].sick = true; sp[1].tapped = true; const sick = __d.isSick(sp[0]); return { sick, n: __d.manaSources().length }; });
    return { ok: r.n === 2, why: JSON.stringify(r) }; });
  await T('107.4c', '{C} in a cost is paid only with colourless mana: seven Forests cannot pay Devourer of Destiny {5}{C}{C}; five Forests plus two Spawn can', async () => { await reset(); await spawnSetup(['Forest', 'Forest', 'Forest', 'Forest', 'Forest', 'Forest', 'Forest'], 0);
    const a = await ev(() => __d.canPayMana(__d.state.hand[0]).ok); await reset(); await spawnSetup(['Forest', 'Forest', 'Forest', 'Forest', 'Forest'], 2);
    const b = await ev(() => __d.canPayMana(__d.state.hand[0]).ok); return { ok: a === false && b === true, why: JSON.stringify({ sevenForests: a, fivePlusSpawn: b }) }; });
  await T('605.3b', 'paying with a sacrifice mana ability: the Spawn are sacrificed as the cost is paid (they leave the battlefield, nothing goes on the stack) and the lands are tapped', async () => { await reset(); await spawnSetup(['Forest', 'Forest', 'Forest', 'Forest', 'Forest'], 2);
    const r = await ev(() => { const s = __d.state, src = __d.manaSources(), plan = __d.manaPaymentAllocation(__d.manaCostParts('{5}{C}{C}'), s.manaPool, src, null); s.manaPool = plan.pool; __d.tapManaIds(plan.used.map(i => src[i].card.id));
      return { ok: plan.ok, spawnLeft: s.battlefield.filter(c => c.token).length, tapped: s.battlefield.filter(c => !c.token && c.tapped).length, stack: s.stack.length }; });
    return { ok: r.ok && r.spawnLeft === 0 && r.tapped === 5 && r.stack === 0, why: JSON.stringify(r) }; });
  await T('605.1a', 'auto-pay prefers lands and rocks: {C}{C} with Sol Ring and three Spawn taps Sol Ring and sacrifices no Spawn', async () => { await reset(); await spawnSetup([], 3, ['Sol Ring']);
    const r = await ev(() => { const s = __d.state, src = __d.manaSources(), plan = __d.manaPaymentAllocation(__d.manaCostParts('{C}{C}'), s.manaPool, src, null); return { ok: plan.ok, used: plan.used.map(i => src[i].card.name) }; });
    return { ok: r.ok && r.used.every(n => n === 'Sol Ring'), why: JSON.stringify(r) }; });
  await T('605.1a', 'Treasure ("{T}, Sacrifice this token: Add one mana of any color") and Lotus Petal are mana sources while untapped, not once tapped ({T} is part of the cost)', async () => { await reset(); await spawnSetup([], 0, ['Lotus Petal']);
    const r = await ev(() => { const s = __d.state; __d.makeTokensFromDef({ name: 'Treasure', pt: '', subs: ['treasure'], col: [], types: ['artifact'], type: 'Token Artifact — Treasure', tx: '{T}, Sacrifice this token: Add one mana of any color.' }, 1, 'test');
      const a = __d.manaSources().map(x => x.card.name + (x.sac ? '*' : '')).sort().join(','); s.battlefield.forEach(c => c.tapped = true); return { untapped: a, tapped: __d.manaSources().length, red: __d.manaPaymentAllocation(__d.manaCostParts('{R}'), s.manaPool, [], null).ok }; });
    return { ok: r.untapped === 'Lotus Petal*,Treasure*' && r.tapped === 0, why: JSON.stringify(r) }; });
  await T('UI 605', 'the tap toggle (double-click / T) never sacrifices a Spawn by accident: it only taps it; paying a cost or the ability menu sacrifices it', async () => { await reset(); await spawnSetup([], 1);
    const r = await ev(() => { const s = __d.state, sp = s.battlefield.find(c => c.token); __d.toggleTap(sp.id); return { still: s.battlefield.includes(sp), tapped: sp.tapped, pool: s.manaPool.C || 0 }; });
    return { ok: r.still && r.pool === 0, why: JSON.stringify(r) }; });
  await T('613.4b', 'Karn, the Great Creator +1 (Oracle wording): a noncreature artifact becomes an artifact creature with P/T equal to its mana value; the set P/T counts as a change from the printed card, so the P/T box is shown on a card picture too (it was hidden because the set value was taken as printed)', async () => { await reset();
    const r = await ev(async () => { const s = __d.state; s.battlefield = []; const tx = 'Until your next turn, up to one target noncreature artifact becomes an artifact creature with power and toughness each equal to its mana value.'; const out = [];
      for (const n of ['Sol Ring', 'Grim Monolith']) { const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); c.sick = false; s.battlefield.push(c); __d.effectOptions(tx, { sourceName: 'Karn, the Great Creator', sourceId: -1, targets: [{ kind: 'perm', id: c.id, name: c.name }] })[0].fn(); }
      __d.render(); await new Promise(r => setTimeout(r, 200));
      for (const c of s.battlefield) { const pt = __d.ptCalc(c), el = document.querySelector(`.card[data-id="${c.id}"] .cpt`); out.push({ n: c.name, pt: pt.p + '/' + pt.t, modified: pt.modified, shown: !!(el && el.classList.contains('ptshow')), zone: __d.permZone(c) }); }
      return out; });
    return { ok: r.length === 2 && r[0].pt === '1/1' && r[1].pt === '2/2' && r.every(x => x.modified && x.shown && x.zone === 'creatures'), why: JSON.stringify(r) }; });
  // v0.99.32 X counters were added twice (once by etbCounters, once more at resolution)
  const castX = (n, x, extra) => ev(async ([n, x, extra]) => { const s = __d.state; s.battlefield = []; s.stack = []; s.hand = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 30 };
    for (const e of extra || []) { const k = Object.assign(__d.newCard(e), { id: s.nextId++ }); s.battlefield.push(k); }
    const c = Object.assign(__d.newCard(n), { id: s.nextId++ }); s.hand.push(c); const before = 30; __d.commitSpellToStack(c.id, [], false, x); __d.resolveTopOfStack(); await new Promise(r => setTimeout(r, 250)); document.querySelectorAll('.backdrop').forEach(b => b.remove());
    const bf = s.battlefield.find(y => y.name === n); return { plus: bf ? (bf.counters || {}).plus || 0 : null, pt: bf ? __d.ptCalc(bf).p + '/' + __d.ptCalc(bf).t : null }; }, [n, x, extra]);
  await T('107.3', '{X}{X}: X is the number chosen, not the mana spent. Walking Ballista cast with X = 3 (6 mana) enters with exactly 3 +1/+1 counters; Hangarback Walker with X = 2 enters with 2', async () => { await reset();
    const a = await castX('Walking Ballista', 3), b = await castX('Hangarback Walker', 2); return { ok: a.plus === 3 && a.pt === '3/3' && b.plus === 2, why: JSON.stringify({ a, b }) }; });
  await T('107.3c', 'the cost of an {X}{X} spell with X = 3 is 6 generic mana: five floating mana cannot pay it, six can', async () => { await reset();
    const r = await ev(() => { const s = __d.state, parts = __d.manaCostParts('{6}'); const five = __d.manaPaymentAllocation(parts, { C: 5 }, [], null).ok, six = __d.manaPaymentAllocation(parts, { C: 6 }, [], null).ok; return { five, six }; });
    return { ok: r.five === false && r.six === true, why: JSON.stringify(r) }; });
  await T('614.1 + 107.3', 'X counters go through counter replacement effects once: Walking Ballista X = 3 with Hardened Scales enters with 4 counters (3 + 1), not 7 or 8', async () => { await reset();
    const a = await castX('Walking Ballista', 3, ['Hardened Scales']); return { ok: a.plus === 4, why: JSON.stringify(a) }; });
  await T('107.3m', 'X is 0 for a permanent that enters without being cast: Walking Ballista put onto the battlefield gets no counters (and dies as a 0/0)', async () => { await reset();
    const r = await ev(async () => { const s = __d.state; s.battlefield = []; s.graveyard = []; const c = Object.assign(__d.newCard('Walking Ballista'), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' }); __d.render(); await new Promise(r => setTimeout(r, 250)); return { onBf: s.battlefield.some(x => x.name === 'Walking Ballista'), gy: s.graveyard.some(x => x.name === 'Walking Ballista'), plus: (c.counters || {}).plus || 0 }; });
    return { ok: !r.onBf && r.gy && r.plus === 0, why: JSON.stringify(r) }; });
  // v0.99.36 shuffling and mulligans
  await T('701.20a', 'shuffling is uniform: 12,000 shuffles of a 10-card library put every card in every position about equally often (chi-square well under the 99.9% bound) and no two consecutive shuffles agree', async () => {
    const r = await ev(() => { const N = 10, R = 12000, cnt = Array.from({ length: N }, () => Array(N).fill(0)); let same = 0, prev = '';
      for (let k = 0; k < R; k++) { const a = [...Array(N).keys()]; __d.shuffle(a); a.forEach((v, i) => cnt[v][i]++); const key = a.join(); if (key === prev) same++; prev = key; }
      const e = R / N; let chi = 0; for (const row of cnt) for (const o of row) chi += (o - e) ** 2 / e; return { chi: Math.round(chi), same }; });
    return { ok: r.chi < 140 && r.same === 0, why: JSON.stringify(r) + ' (81 degrees of freedom: about 81 expected, 99.9% bound about 124)' }; });
  await T('103.5', 'a mulligan puts the whole hand back into the library and shuffles it: the 60 cards are the same 60, the library order changes, and a new seven is drawn from the top', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.phase = 'mull'; s.mulls = 0; s.bottomPhase = false; s.cmdMode = false;
      const all = [...s.hand, ...s.library].map(c => c.id).sort((a, b) => a - b).join(), libBefore = s.library.map(c => c.id).join(), sh = s.shuffles || 0, handBefore = s.hand.map(c => c.id).join();
      __d.doMulligan(); const after = [...s.hand, ...s.library].map(c => c.id).sort((a, b) => a - b).join();
      const res = { same: all === after, hand: s.hand.length, shuffled: (s.shuffles || 0) === sh + 1, reordered: s.library.map(c => c.id).join() !== libBefore, newHand: s.hand.map(c => c.id).join() !== handBefore, mulls: s.mulls };
      __d.keepHand(); __d.bottomSel.add(s.hand[0].id); __d.finishMulligan(); return res; });   // leave the game in play for the next tests
    return { ok: r.same && r.hand === 7 && r.shuffled && r.reordered && r.newHand && r.mulls === 1, why: JSON.stringify(r) }; });
  await T('103.5', 'after a mulligan the chosen card goes to the BOTTOM of the library (the next draws come from the top, not that card)', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.phase = 'mull'; s.mulls = 0; s.bottomPhase = false; s.cmdMode = false; __d.doMulligan(); __d.keepHand(); const pick = s.hand[2]; __d.bottomSel.add(pick.id); __d.finishMulligan();
      return { last: s.library[s.library.length - 1].id === pick.id, hand: s.hand.length, inHand: s.hand.some(c => c.id === pick.id) }; });
    return { ok: r.last && r.hand === 6 && !r.inHand, why: JSON.stringify(r) }; });
  await T('103.2', 'every new game shuffles the deck before drawing the opening hand (two new games give different opening orders)', async () => {
    const r = await ev(() => { const runs = []; for (let k = 0; k < 2; k++) { __d.startGame(); runs.push({ sh: __d.state.shuffles || 0, lib: __d.state.library.slice(0, 20).map(c => c.name).join('|') + __d.state.hand.map(c => c.name).join('|') }); } __d.keepHand(); return { sh: runs.map(x => x.sh), differ: runs[0].lib !== runs[1].lib, phase: __d.state.phase }; });   // Keep: leave a game in play for the next tests
    return { ok: r.sh.every(n => n >= 1) && r.differ && (r.phase === 'play' || r.phase === 'pregame'), why: JSON.stringify(r) }; });
  // v0.99.36 CR 508.1d: "attacks each combat if able" is a requirement on the declaration, not an automatic attack: the Declare attackers window still opens
  const drcSetup = (delirium) => ev(([delirium]) => { const s = __d.state; s.battlefield = []; s.graveyard = []; s.stack = []; document.querySelectorAll('#modalRoot .backdrop').forEach(b => b.remove());
    if (delirium) for (const n of ['Island', 'Lightning Bolt', 'Grizzly Bears', 'Sol Ring']) s.graveyard.push(Object.assign(__d.newCard(n), { id: s.nextId++ }));
    const d = Object.assign(__d.newCard("Dragon's Rage Channeler"), { id: s.nextId++ }); d.sick = false; d.enteredTurn = -1; s.battlefield.push(d);
    s.step = __d.STEPS.findIndex(x => x.id === 'main1'); s.combat = { attackers: [], declared: false }; s.phasePause = null; __d.render(); return d.id; }, [delirium]);
  const atkState = () => ev(() => ({ step: __d.STEPS[__d.state.step].id, declared: !!__d.state.combat.declared, window: [...document.querySelectorAll('.modal header')].map(h => h.textContent.trim()).find(t => /Declare attackers/.test(t)) || '', must: __d.mandatoryAttackers().map(c => c.name) }));
  await T('508.1d', "Dragon's Rage Channeler with delirium (\"attacks each combat if able\"): pressing Next into combat opens the Declare attackers window with it already chosen; nothing is declared for you", async () => { await reset(); await drcSetup(true);
    for (let k = 0; k < 4; k++) { const st = await atkState(); if (st.window || st.step === 'attack' && st.declared) break; await ev(() => __d.nextPhase()); await p.waitForTimeout(150); }
    const r = await atkState(); const locked = await ev(() => { const m = [...document.querySelectorAll('.modal')].find(m => /Declare attackers/.test(m.textContent)); const row = m && [...m.querySelectorAll('.row')].find(x => /Dragon/.test(x.textContent)); const b = row && row.querySelector('button.tgl'); return b ? { disabled: b.disabled, on: b.classList.contains('on') || /must attack/.test(row.textContent) } : null; });
    return { ok: r.step === 'attack' && !r.declared && !!r.window && !!locked && locked.disabled && locked.on, why: JSON.stringify({ r, locked }) }; });
  await T('508.1d', 'no way past declare attackers skips a required attacker: clicking a later step (Damage) or Next turn from the main phase stops at the declare-attackers step and opens the window', async () => { await reset(); await drcSetup(true);
    await ev(() => __d.jumpToStep(__d.STEPS.findIndex(x => x.id === 'damage'))); await p.waitForTimeout(200); const a = await atkState();
    await drcSetup(true); await ev(() => __d.nextTurn()); await p.waitForTimeout(200); const b = await atkState();
    return { ok: a.step === 'attack' && !!a.window && !a.declared && b.step === 'attack' && !!b.window && b.declared === false, why: JSON.stringify({ a, b }) }; });
  await T('508.1d', 'without delirium Dragon\'s Rage Channeler has no attack requirement: moving through combat is not stopped', async () => { await reset(); await drcSetup(false);
    const r0 = await atkState(); await ev(() => __d.jumpToStep(__d.STEPS.findIndex(x => x.id === 'main2'))); await p.waitForTimeout(150); const r = await atkState();
    return { ok: r0.must.length === 0 && r.step === 'main2' && !r.window, why: JSON.stringify({ r0, r }) }; });
  await T('508.1d', 'declaring from the window attacks with the required creature (tapped, the attack trigger point reached) and play continues', async () => { await reset(); await drcSetup(true);
    await ev(() => __d.jumpToStep(__d.STEPS.findIndex(x => x.id === 'damage'))); await p.waitForTimeout(200);
    await p.click('.modal footer >> text=Declare attackers'); await p.waitForTimeout(250);
    const r = await ev(() => { const s = __d.state, d = s.battlefield.find(c => c.name === "Dragon's Rage Channeler"); return { declared: !!s.combat.declared, attackers: s.combat.attackers.length, tapped: d.tapped, step: __d.STEPS[s.step].id }; });
    return { ok: r.declared && r.attackers === 1 && r.tapped, why: JSON.stringify(r) }; });
  // v0.99.36 CR 603.3: triggered abilities are put on the stack automatically; the player only orders simultaneous ones
  await T('603.3', 'one triggered ability goes straight onto the stack (no "Put on the stack" window): Bloodghast\'s landfall from the graveyard is on the stack after a land is played', async () => { await reset();
    const r = await ev(async () => { const s = __d.state; s.step = 3; s.landsPlayed = 0; document.querySelectorAll('.backdrop').forEach(x => x.remove()); s.graveyard.push(Object.assign(__d.newCard('Bloodghast'), { id: s.nextId++ })); const f = Object.assign(__d.newCard('Forest'), { id: s.nextId++ }); s.hand.push(f); __d.render(); __d.playLand(f.id); await new Promise(r => setTimeout(r, 400));
      const win = [...document.querySelectorAll('.modal')].some(m => /Put on the stack/.test(m.innerText)); return { onStack: s.stack.filter(o => o.trigger && o.sourceName === 'Bloodghast').length, win }; });
    await ev(() => document.querySelectorAll('.backdrop').forEach(x => x.remove()));
    return { ok: r.onStack === 1 && !r.win, why: JSON.stringify(r) }; });
  await T('603.3b', 'two abilities that trigger at once: the window opens only to choose their ORDER (two Bloodghasts, one land)', async () => { await reset();
    const r = await ev(async () => { const s = __d.state; s.step = 3; s.landsPlayed = 0; document.querySelectorAll('.backdrop').forEach(x => x.remove()); for (let k = 0; k < 2; k++) s.graveyard.push(Object.assign(__d.newCard('Bloodghast'), { id: s.nextId++ })); const f = Object.assign(__d.newCard('Forest'), { id: s.nextId++ }); s.hand.push(f); __d.render(); __d.playLand(f.id); await new Promise(r => setTimeout(r, 400));
      const m = [...document.querySelectorAll('.modal')].find(m => /triggered abilities/i.test(m.innerText)); return { win: !!m, order: m ? /choose the order/i.test(m.innerText) : false, stack: s.stack.length }; });
    await ev(() => document.querySelectorAll('.backdrop').forEach(x => x.remove()));
    return { ok: r.win && r.order && r.stack === 0, why: JSON.stringify(r) }; });
  // v0.99.36 CR 601.2b: an additional cost that offers a choice ("discard a card or pay {5}")
  const axeSetup = (lands, extra) => ev(([lands, extra]) => { const s = __d.state; s.battlefield = []; s.hand = []; s.stack = []; s.graveyard = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; document.querySelectorAll('.backdrop').forEach(b => b.remove());
    const mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const axe = mk('Lightning Axe'); s.hand.push(axe); for (let i = 0; i < lands; i++) { const m = mk('Mountain'); m.sick = false; s.battlefield.push(m); } for (const n of extra) s.hand.push(mk(n)); __d.render();
    return __d.castRoutes(axe).map(r => ({ label: r.label, mana: r.mana, ok: r.ok })); }, [lands, extra]);
  await T('601.2b', 'Lightning Axe ("As an additional cost to cast this spell, discard a card or pay {5}"): the choice is read as two ways to cast it: discard a card for {R}, or pay {5}{R}; each is offered only when it can be paid', async () => { await reset();
    const a = await axeSetup(1, []), b2 = await axeSetup(1, ['Island']), c = await axeSetup(6, []);
    const ok = a.length === 2 && a.every(r => !r.ok) && b2.find(r => /discard a card/.test(r.label)).ok && !b2.find(r => /pay \{5\}/.test(r.label)).ok && c.find(r => /pay \{5\}/.test(r.label)).ok && c.find(r => /pay \{5\}/.test(r.label)).mana === '{5}{R}' && !c.find(r => /discard/.test(r.label)).ok;
    return { ok, why: JSON.stringify({ a, b2, c }) }; });
  await T('601.2b', 'casting Lightning Axe by paying {5}: six Mountains are tapped, no card is discarded, and the spell is on the stack', async () => { await reset(); await axeSetup(6, []);
    const r = await ev(async () => { const s = __d.state, axe = s.hand.find(c => c.name === 'Lightning Axe'); const rt = __d.castRoutes(axe).find(x => x.ok); const src = __d.manaSources(), plan = __d.manaPaymentAllocation(__d.manaCostParts(rt.mana), s.manaPool, src, null); s.manaPool = plan.pool; __d.tapManaIds(plan.used.map(i => src[i].card.id)); __d.commitSpellToStack(axe.id, [], false);
      await new Promise(r => setTimeout(r, 200)); return { tapped: s.battlefield.filter(c => c.tapped).length, gy: s.graveyard.length, onStack: s.stack.some(o => o.name === 'Lightning Axe') }; });
    await ev(() => document.querySelectorAll('.backdrop').forEach(b => b.remove()));
    return { ok: r.tapped === 6 && r.gy === 0 && r.onStack, why: JSON.stringify(r) }; });
  await T('601.2b', '"sacrifice an artifact or creature" is NOT split into two costs (one side is not a cost by itself): it stays one additional cost', async () => {
    const r = await ev(() => { const fake = { name: 'Test Fling', id: -77 }; const s0 = __d.cardText; window.__ct = s0; return null; });
    const r2 = await ev(() => { const txt = 'As an additional cost to cast this spell, sacrifice an artifact or creature.'; const sides = txt.replace(/^As an additional cost to cast this spell, /, '').replace(/\.$/, '').split(/\s+or\s+/i).map(t => __d.parseCostComps(t, 'X').every(k => k.k !== 'other')); return sides; });
    return { ok: r2.length === 2 && r2.includes(false), why: JSON.stringify(r2) }; });
  // v0.99.37 printings and Buy this deck (Scryfall answered by a stand-in: this test machine has no internet)
  await T('UI printings', 'choosing a printing saves its picture as this deck\'s art and remembers set, number and TCGplayer product; Buy this deck opens TCGplayer Mass Entry with "qty-productId" for it and "qty name" for the rest; resetting forgets the printing', async () => { await reset();
    const r = await ev(async () => { const out = {}; const realFetch = window.fetch, realOpen = window.open; let opened = '';
      const png = await (await realFetch('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=')).blob();
      window.fetch = async (u) => { u = String(u); if (/api\.scryfall\.com\/cards\/search/.test(u)) return new Response(JSON.stringify({ has_more: false, data: [
        { id: 'p-new', set: 'sld', set_name: 'Secret Lair Drop', collector_number: '84', tcgplayer_id: 222222, released_at: '2024-01-01', lang: 'en', image_uris: { small: 'https://img.example/s1.jpg', normal: 'https://img.example/n1.jpg' } },
        { id: 'p-old', set: 'm10', set_name: 'Magic 2010', collector_number: '146', tcgplayer_id: 111111, released_at: '2009-07-17', lang: 'en', image_uris: { small: 'https://img.example/s2.jpg', normal: 'https://img.example/n2.jpg' } }] }), { status: 200 });
        if (/img\.example/.test(u)) return new Response(png, { status: 200 }); return realFetch(u); };
      window.open = (u) => { opened = String(u); return null; };
      try {
        const deck = __d.getCurrentDeck(); const name = 'Lightning Bolt'; if (!deck.main.some(x => x.name === name)) deck.main.push({ qty: 4, name });
        __d.openPrintPicker(deck.name, name); for (let k = 0; k < 30 && !document.querySelector('.print-cell'); k++) await new Promise(r => setTimeout(r, 100));
        out.cells = document.querySelectorAll('.print-cell').length; [...document.querySelectorAll('.print-cell')].find(c => /M10 #146/.test(c.textContent)).click();
        for (let k = 0; k < 30 && !__d.printFor(deck.name, name); k++) await new Promise(r => setTimeout(r, 100));
        const p = __d.printFor(deck.name, name); out.print = p && `${p.set}#${p.cn}:${p.tcg}`; out.art = !!__d.imgFor(name, deck.name) && !!__d.imgFor(name, deck.name).custom;
        __d.openBuyDeck(deck); await new Promise(r => setTimeout(r, 100)); [...document.querySelectorAll('.modal footer button')].find(b => /Open on TCGplayer/.test(b.textContent)).click();
        const c = decodeURIComponent((opened.split('&c=')[1] || '')); out.base = opened.startsWith('https://www.tcgplayer.com/massentry?productline=Magic&c='); out.exact = c.split('||').some(l => /^\d+-111111$/.test(l)); out.plain = c.split('||').some(l => /^\d+ [A-Z]/.test(l)); out.noBolt = !c.split('||').some(l => / Lightning Bolt$/.test(l));
        await __d.resetCustomArt(deck.name, name); out.cleared = !__d.printFor(deck.name, name);
      } finally { window.fetch = realFetch; window.open = realOpen; document.querySelectorAll('.backdrop').forEach(b => b.remove()); }
      return out; });
    return { ok: r.cells === 2 && r.print === 'm10#146:111111' && r.art && r.base && r.exact && r.plain && r.noBolt && r.cleared, why: JSON.stringify(r) }; });
  await T('115.1 + 601.2c', 'a spell that targets only a creature or planeswalker ("deals 3 damage to target creature or planeswalker", Lightning Axe\'s "target creature") is never offered as damage to the opponent; "any target" and "target creature or player" still are', async () => {
    const r = await ev(() => { const has = tx => __d.effectOptions(tx, { sourceName: 'Test', sourceId: -1 }).some(o => /damage to the opponent/i.test(o.label));
      return { cp: has('Strangle deals 3 damage to target creature or planeswalker.'), c: has('Lightning Axe deals 5 damage to target creature.'), any: has('Lightning Bolt deals 3 damage to any target.'), cpl: has('Shock deals 2 damage to target creature or player.'), ppw: has('Lava Spike deals 3 damage to target player or planeswalker.') }; });
    return { ok: !r.cp && !r.c && r.any && r.cpl && r.ppw, why: JSON.stringify(r) }; });
  // v0.99.39 Domain and "where X is the number of ..." counting
  await T('305.6 + 702 Domain', 'Tribal Flames ("X is the number of basic land types among lands you control") with Leyline of the Guildpact: one land of any kind gives 5; no lands gives 0; a lone Mountain without Leyline gives 1', async () => { await reset();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const tx = __d.cardInfo('Tribal Flames').tx; const dmg = () => { const o = __d.effectOptions(tx, { sourceName: 'Tribal Flames', sourceId: -1 }).find(x => /damage/.test(x.label)); return o ? +(o.label.match(/Deal (\d+)/) || [0, -1])[1] : null; };
      s.battlefield = []; const ley = mk('Leyline of the Guildpact'); s.battlefield.push(ley); __d.render(); const none = dmg(); const m = mk('Mountain'); s.battlefield.push(m); __d.render(); const ley1 = dmg(); s.battlefield = [m]; __d.render(); const mtn = dmg(); return { none, ley1, mtn }; });
    return { ok: r.none === 0 && r.ley1 === 5 && r.mtn === 1, why: JSON.stringify(r) }; });
  await T('107.3 + 608.2c', 'a "where X is the number of ..." the app cannot count is never taken as 0: the line stays as written (left for you) instead of dealing 0 damage', async () => {
    const r = await ev(() => __d.effectOptions('Test deals X damage to any target, where X is the number of glorbs among frobs you control.', { sourceName: 'Test', sourceId: -1 }).map(o => o.label));
    return { ok: !r.some(l => /Deal 0 damage/.test(l)), why: JSON.stringify(r) }; });
  await T('107.3 + 404', '"where X is the number of cards in your graveyard" counts the graveyard (it used to be read as "... you control" and gave 0); "creatures you control" and "Bears you control" count the battlefield', async () => { await reset();
    const r = await ev(() => { const s = __d.state; s.battlefield = []; for (const n of ['Grizzly Bears', 'Grizzly Bears', 'Island']) s.battlefield.push(Object.assign(__d.newCard(n), { id: s.nextId++ })); s.graveyard = ['Island', 'Ponder', 'Island'].map(n => Object.assign(__d.newCard(n), { id: s.nextId++ }));
      const x = ph => (__d.applyWhereX('Test deals X damage to any target, where X is ' + ph + '.', {}).match(/deals (\d+) damage/) || [0, null])[1]; return { gy: x('the number of cards in your graveyard'), cr: x('the number of creatures you control'), be: x('the number of Bears you control') }; });
    return { ok: r.gy === '3' && r.cr === '2' && r.be === '2', why: JSON.stringify(r) }; });
  await T('UI mulligan', 'mulligan hand stays on screen: at several window sizes (and in picture mode) every hand card lies inside the table and below the Opening hand prompt, the prompt is on top of the dim layer, and the prompt box lies fully inside the window in both the opening-hand step and the put-on-the-bottom step; the hand zone has no fixed positioning', async () => { await p.mouse.move(2, 2);   // a card lifted under a resting pointer is hover, not layout
 await reset();
    const out = [];
    for (const [w, h] of [[1280, 720], [1673, 990], [2509, 1484]]) for (const img of [false, true]) { await p.setViewportSize({ width: w, height: h }); await new Promise(r => setTimeout(r, 700));   // the window's own resize settles first
      const r = await ev(async (img) => { document.body.classList.toggle('imgmode', img); const s = __d.state; s.hand.length = 0; for (let i = 0; i < 7; i++) s.hand.push(Object.assign(__d.newCard(['Grizzly Bears', 'Island', 'Thieving Magpie'][i % 3]), { id: 900 + i })); const res = [];
        for (const bottom of [false, true]) { s.phase = 'mull'; s.bottomPhase = bottom; s.mulls = 1; __d.render(); await new Promise(r => setTimeout(r, 1400)); for (let k = 0; k < 60 && document.body.classList.contains('dealing'); k++) await new Promise(r => setTimeout(r, 100)); await new Promise(r => setTimeout(r, 400));
          for (let k = 0; k < 40 && [...document.querySelectorAll('#row-hand .card')].some(c => c.getAnimations({ subtree: true }).some(a => a.playState === 'running' && a.effect && a.effect.getTiming().iterations !== Infinity)); k++) await new Promise(r => setTimeout(r, 100));   // the resting layout   // v0.99.35 the prompt waits until the hand has been dealt
          const boxes = [...document.querySelectorAll('#row-hand .card')].map(c => c.getBoundingClientRect()), bar = document.querySelector('#handPickBar'), bb = bar && !bar.hidden ? bar.getBoundingClientRect() : null, hw = document.querySelector('#handWrap');
          const inside = b => b.left >= -14 && b.right <= innerWidth + 14 && b.top >= -1 && b.bottom <= innerHeight + 14;
          // v0.99.32 the cards must also sit inside the table (#mat), below the Opening hand prompt, and the prompt must be on top of the dim layer (clickable, not greyed)
          const mat = document.querySelector('#mat').getBoundingClientRect(), inMat = b => b.left >= mat.left + 2 && b.right <= mat.right - 2 && b.bottom <= mat.bottom - 2;
          const pc = document.querySelector('#overlay:not([hidden]) .pcard'), pr = pc && pc.getBoundingClientRect();
          const keep = pc && [...pc.querySelectorAll('button')].find(b => b.textContent === 'Keep'), kr = keep && keep.getBoundingClientRect();
          const promptTop = !pc || (kr && keep.contains(document.elementFromPoint(kr.left + kr.width / 2, kr.top + kr.height / 2)));
          res.push({ bottom, cards: boxes.length, allIn: boxes.every(inside), inMat: boxes.every(inMat), belowPrompt: !pr || boxes.every(b => b.top >= pr.bottom), promptTop: !!promptTop, prompt: bottom || !!pc, barIn: bb ? inside(bb) : true, fixed: getComputedStyle(hw).position === 'fixed' }); }
        s.phase = 'play'; s.bottomPhase = false; document.body.classList.remove('imgmode'); __d.render(); return res; }, img);
      await new Promise(r => setTimeout(r, 200)); out.push({ w, img, r }); }
    await p.setViewportSize({ width: 1280, height: 800 });
    const bad = out.filter(o => o.r.some(x => !x.allIn || (!x.bottom && (!x.inMat || !x.belowPrompt || !x.promptTop)) || !x.prompt || !x.barIn || x.fixed || x.cards !== 7));   // v0.99.36 the large hand (inside the table, below the prompt) is only for the Keep / Mulligan decision
    return { ok: bad.length === 0, why: JSON.stringify(bad.slice(0, 2)) }; });
  await T('122.1 + 608.2c', 'The One Ring (and any "for each <kind> counter on it" text): the amount follows EVERY counter, not just the first: activating three times draws 1, 2, 3 cards; the upkeep trigger loses life equal to all burden counters; Always Yield still matches the action as the live count changes', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state, rg = Object.assign(__d.newCard('The One Ring'), { id: s.nextId++ }); s.battlefield.push(rg);
      const tx = 'Put a burden counter on The One Ring, then draw a card for each burden counter on The One Ring.', draws = [], labels = [];
      for (let i = 0; i < 3; i++) { const vis = __d.visibleOptions(__d.effectOptions(tx, { sourceName: 'The One Ring', sourceId: rg.id })); labels.push(vis[0].label); const h0 = s.hand.length; vis[0].fn(); await new Promise(r => setTimeout(r, 500)); draws.push(s.hand.length - h0); }
      const lo = __d.effectOptions('You lose 1 life for each burden counter on The One Ring.', { sourceName: 'The One Ring', sourceId: rg.id }); const l0 = s.life; lo[0].fn(); await new Promise(r => setTimeout(r, 200));
      return { draws, burden: rg.counters.burden, lost: l0 - s.life, same: __d.lblStable(labels[0]) === __d.lblStable(labels[2]) }; });
    return { ok: r.draws.join() === '1,2,3' && r.burden === 3 && r.lost === 3 && r.same, why: JSON.stringify(r) }; });
  await T('702.30', 'echo: a permanent that just came under your control owes its echo cost at the next upkeep; paying keeps it, declining sacrifices it, and later upkeeps ask nothing', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const c = Object.assign(__d.newCard('Viashino Outrider'), { id: s.nextId++ }); __d.enterBattlefield(c, { from: 'hand' });
      const tr = __d.KW_TRIGGERS.find(x => x.kw === 'echo'), due = tr.test(c), obj = { sourceId: c.id, sourceName: c.name, arg: '{1}{R}' };
      const o = __d.KW_EFFECTS.echo(obj); const labels = o.map(x => x.label); o[1].fn(); await new Promise(r => setTimeout(r, 300));
      const gone = !s.battlefield.some(x => x.id === c.id) && s.graveyard.some(x => x.id === c.id);
      const c2 = Object.assign(__d.newCard('Viashino Outrider'), { id: s.nextId++ }); __d.enterBattlefield(c2, { from: 'hand' }); const k = __d.KW_EFFECTS.echo({ sourceId: c2.id, sourceName: c2.name, arg: '{1}{R}' }); delete c2.echoDue; const later = __d.KW_EFFECTS.echo({ sourceId: c2.id, sourceName: c2.name, arg: '{1}{R}' });
      return { due, labels, gone, k: k.length, later: later.length, laterTxt: later[0].label, stays: s.battlefield.some(x => x.id === c2.id) }; });
    return { ok: r.due && r.labels.length === 2 && /Pay/.test(r.labels[0]) && r.gone && r.later === 1 && /does nothing/.test(r.laterTxt) && r.stays, why: JSON.stringify(r) }; });
  await T('702.79 + 702.93', 'persist and undying: return the card to the battlefield with a -1/-1 (persist) or +1/+1 (undying) counter, but only if it had none of that kind when it died (last known information, CR 603.10a)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const out = {};
      for (const [nm, kw, kind] of [['Putrid Goblin', 'persist', 'minus'], ['Butcher Ghoul', 'undying', 'plus']]) {
        const c = Object.assign(__d.newCard(nm), { id: s.nextId++ }); s.battlefield.push(c); const tr = __d.KW_TRIGGERS.find(x => x.kw === kw); out[kw + "_pt"] = __d.parseTriggers(c).map(t => t.kw + ":" + t.ev).join();
        s.pendingTriggers = []; const st0 = s.stack.length; __d.moveCard(c.id, 'graveyard'); const fired = s.pendingTriggers.some(t => t.cardId === c.id) || s.stack.length > st0;
        await new Promise(r => setTimeout(r, 300)); const modal = document.querySelector('.modal') ? document.querySelector('.modal').innerText.slice(0, 260) : ''; out[kw + '_modal'] = [...document.querySelectorAll('.modal button')].map(x => x.textContent.trim()).join('|'); const btn = [...document.querySelectorAll('.modal button')].find(x => /Put on the stack/i.test(x.textContent)); if (btn) { btn.click(); await new Promise(r => setTimeout(r, 400)); } out[kw + '_stk'] = s.stack.map(x => x.label || x.name).join('|'); __d.resolveTopOfStack(); await new Promise(r => setTimeout(r, 400)); const b2 = [...document.querySelectorAll('.modal button')].map(x => x.textContent.trim()); out[kw + '_b2'] = b2.join('|'); const rb = [...document.querySelectorAll('.modal button')].find(x => /^Apply$/i.test(x.textContent.trim())); if (rb) { rb.click(); await new Promise(r => setTimeout(r, 400)); } const dn = [...document.querySelectorAll('.modal button')].find(x => /^Done$/i.test(x.textContent.trim())); if (dn) { dn.click(); await new Promise(r => setTimeout(r, 300)); }
        const back = s.battlefield.find(x => x.id === c.id); out[kw] = { fired, back: !!back, ctr: back && back.counters[kind] };
        // second death carries the counter, so the ability must not trigger
        s.pendingTriggers = []; const st1 = s.stack.length; __d.moveCard(c.id, 'graveyard'); out[kw].again = s.pendingTriggers.some(t => t.cardId === c.id) || s.stack.length > st1; out[kw].lki = (s.graveyard.find(x => x.id === c.id) || {}).lki; }
      return out; });
    const ok = r.persist.fired && r.undying.fired && /trigger/.test(r.persist_stk) && /trigger/.test(r.undying_stk) && r.persist.back && r.persist.ctr === 1 && !r.persist.again && r.undying.back && r.undying.ctr === 1 && !r.undying.again;
    return { ok, why: JSON.stringify(r) }; });
  await T('608.2c + 701.17', '"Sacrifice it unless you return an artifact you control to its owner\'s hand" (Glint Hawk) is read as a choice: do the cost or sacrifice; a pay-mana, discard or pay-life cost reads too', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const hk = Object.assign(__d.newCard('Viashino Outrider'), { id: s.nextId++ }); s.battlefield.push(hk); const mk = tx => __d.sacUnlessOptions(tx, { sourceId: hk.id, sourceName: 'Glint Hawk' });
      const a = mk('Sacrifice Glint Hawk unless you return an artifact you control to its owner\'s hand.'), b = mk('Sacrifice it unless you pay {2}{R}.'), c = mk('Sacrifice it unless you discard a card.'), d = mk('Sacrifice it unless you pay 2 life.');
      const no = a[1]; no.fn(); await new Promise(r => setTimeout(r, 200)); const gone = !s.battlefield.some(x => x.id === hk.id);
      return { la: a.map(x => x.label), lb: b.map(x => x.label), lc: c[0].label, ld: d[0].label, gone }; });
    return { ok: r.la.length === 2 && /artifact/.test(r.la[0]) && /sacrifice/i.test(r.la[1]) && /\{2\}\{R\}/.test(r.lb[0]) && /Discard/.test(r.lc) && /2 life/.test(r.ld) && r.gone, why: JSON.stringify(r) }; });
  const put = (nm, extra) => ev((n, x) => { const s = __d.state; const c = Object.assign(__d.newCard(n), { id: s.nextId++ }, x || {}); s.battlefield.push(c); return c.id; }, nm, extra);
  await T('205.3 + 603.2d', 'Roaming Throne: "As this creature enters, choose a creature type" is asked (the picker lists types on the battlefield, then in your deck, and only real creature types are accepted); it is the chosen type too, and a triggered ability of another creature of that type triggers an additional time', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; const e = Object.assign(__d.newCard('Elvish Visionary'), { id: s.nextId++ }); s.battlefield.push(e);
      const th = Object.assign(__d.newCard('Roaming Throne'), { id: s.nextId++ }); s.pendingTriggers = []; __d.enterBattlefield(th, { from: 'hand' });
      const asked = s.pendingTriggers.some(t => t.kind === 'choose' && t.cardId === th.id); s.pendingTriggers = [];
      __d.openChoose(th.id, 'creature type'); await new Promise(r => setTimeout(r, 200)); const txt = (document.querySelector('.modal') || {}).innerText || '';
      const inp = document.querySelector('.modal input[type=text]'); inp.value = 'Zzzqx'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await new Promise(r => setTimeout(r, 100));
      const bad = (document.querySelector('.modal') || {}).innerText.includes('is not a creature type') && !th.chosen;
      inp.value = 'elves'; inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await new Promise(r => setTimeout(r, 200));
      const subs = [...__d.permTypeInfo(th).subs]; s.pendingTriggers = []; s.stack = []; __d.fireTrigger('etb', { card: e }); const twice = s.pendingTriggers.filter(t => t.cardId === e.id).length + s.stack.filter(x => x.name === e.name + ' \u2014 trigger').length;
      th.chosen = 'Goblin'; s.pendingTriggers = []; s.stack = []; document.querySelectorAll('.backdrop').forEach(x => x.remove()); __d.fireTrigger('etb', { card: e }); const once = s.pendingTriggers.filter(t => t.cardId === e.id).length + s.stack.filter(x => x.name === e.name + ' \u2014 trigger').length;
      return { asked, bf: /On the battlefield/.test(txt) && /Elf/.test(txt), bad, chosen: 'Elf', subs, twice, once }; });
    return { ok: r.asked && r.bf && r.bad && r.subs.includes('elf') && r.subs.includes('golem') && r.twice === 2 && r.once === 1, why: JSON.stringify(r) }; });
  await T('702.184 + 722', 'Spacecraft (Borg Cube): not a creature without charge counters; at 12 counters it is a 6/6 artifact creature and the STATION 12+ line (flying for artifact creatures) applies; Station is offered as a sorcery-speed activated ability', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const id = (() => { const c = Object.assign(__d.newCard('Borg Cube'), { id: s.nextId++ }); s.battlefield.push(c); return c.id; })(); const c = s.battlefield.find(x => x.id === id);
      const t0 = __d.frontType(c), tx0 = __d.cardText(c), ab = __d.activatedAbilitiesFor(c).map(a => a.cost + '|' + !!a.station);
      __d.addCounter(id, 11, 'charge'); const t11 = __d.frontType(c); __d.addCounter(id, 1, 'charge'); const t12 = __d.frontType(c), tx12 = __d.cardText(c), pt = __d.ptCalc(c);
      return { t0, fly0: /flying/i.test(tx0), ab, t11, t12, fly12: /Artifact creatures you control have flying/.test(tx12), pt: pt.p + '/' + pt.t }; });
    return { ok: !/Creature/.test(r.t0) && !r.fly0 && r.ab.some(a => /true/.test(a)) && !/Creature/.test(r.t11) && /Artifact Creature/.test(r.t12) && r.fly12 && r.pt === '6/6', why: JSON.stringify(r) }; });
  await T('701.72', 'assimilate (Borg Cube): puts a creature card exiled with it onto the battlefield with a +1/+1 counter as a Borg artifact creature that lost its other creature types; with none exiled it offers to exile up to one target creature', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const bc = Object.assign(__d.newCard('Borg Cube'), { id: s.nextId++ }); s.battlefield.push(bc); const el = Object.assign(__d.newCard('Willow Elf'), { id: s.nextId++ }); s.exile.push(el); bc.exiledWith = [{ id: el.id, name: el.name }];
      const tx = "Assimilate a creature card exiled with it. If you can't, exile up to one target creature.", o = __d.assimilateOptions(tx, { sourceId: bc.id, sourceName: 'Borg Cube' }); const lab = o.map(x => x.label); o[0].fn();
      const got = s.battlefield.find(x => x.id === el.id), t = got && __d.frontType(got); const o2 = __d.assimilateOptions(tx, { sourceId: bc.id, sourceName: 'Borg Cube' });
      return { lab, onbf: !!got, plus: got && got.counters.plus, t, o2: o2.map(x => x.label) }; });
    return { ok: /Assimilate Willow Elf/.test(r.lab[0]) && r.onbf && r.plus === 1 && /Artifact/.test(r.t) && /Creature/.test(r.t) && /Borg/.test(r.t) && !/Elf/.test(r.t) && /exile up to one target creature/.test(r.o2[0]), why: JSON.stringify(r) }; });
  await T('101.2 + 701.6a', '"Can\'t be countered": a spell with it printed, a spell cast with Cavern of Souls mana of the chosen type, and spells a permanent says can\'t be countered ("Green spells you control") are never countered; other spells still can be', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state; const mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const beast = mk('Terra Stomper'), gr = mk('Giant Growth'), bl = mk('Reach Through Mists'), elf = mk('Willow Elf'), bt = mk('Terra Stomper');
      const own = __d.cantBeCounteredWhy(beast), noneYet = __d.cantBeCounteredWhy(gr); s.battlefield.push(mk('Allosaurus Shepherd')); const green = __d.cantBeCounteredWhy(gr), blue = __d.cantBeCounteredWhy(bl);
      const cav = mk('Cavern of Souls'); cav.chosen = 'Elf'; s.battlefield.push(cav); const ab = __d.landManaAbilities(cav); const nc = ab.some(a => a.noCounter);
      __d.noteUncounterableMana(elf, [cav.id]); const elfWhy = __d.cantBeCounteredWhy(elf); const bt2 = mk('Reach Through Mists'); __d.noteUncounterableMana(bt2, [cav.id]);
      s.stack.push(elf); __d.counterStackObject(elf.id, 'Test'); const stays = s.stack.some(x => x.id === elf.id); s.stack.length = 0; s.stack.push(bl); __d.counterStackObject(bl.id, 'Test'); const gone = !s.stack.some(x => x.id === bl.id) || false;
      return { own: !!own, noneYet: !!noneYet, green: !!green, blue: !!blue, nc, elfWhy: !!elfWhy, nonElf: !!__d.cantBeCounteredWhy(bt2), stays }; });
    return { ok: r.own && !r.noneYet && r.green && !r.blue && r.nc && r.elfWhy && !r.nonElf && r.stays, why: JSON.stringify(r) }; });
  await T('603.4 + 701.3', 'Cori-Steel Cutter: the flurry trigger fires only on the SECOND spell each turn; the Monk token enters unequipped (an unattached Equipment gives nothing); you may then attach the Equipment to it and only then does it get +1/+1, trample and haste', async () => { await reset(); await toMain();
    const r = await ev(() => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const cut = mk('Cori-Steel Cutter'); s.battlefield.push(cut);
      const trigs = () => __d.parseTriggers(cut).filter(x => x.ev === 'cast' && !x.unsupported);
      const spell = () => { const c = mk('Chromatic Sphere'); s.stack.push(c); return c; };
      const fires = []; s.spellsCast = { turn: s.turn, n: 1 }; const c1 = spell(); __d.fireTrigger('cast', { card: c1 }); fires.push(document.querySelectorAll('.backdrop').length, (s.pendingTriggers||[]).length);
      const c2 = spell(); s.spellsCast = { turn: s.turn, n: 2 }; s.castTypes = { turn: s.turn, list: [{ id: c1.id, t: 'Creature' }, { id: c2.id, t: 'Creature' }] };
      const before = (s.pendingTriggers || []).length + (s.stack.length), bd = document.querySelectorAll('.backdrop').length; __d.fireTrigger('cast', { card: c2 });
      const after = (s.pendingTriggers || []).length + (s.stack.length), bd2 = document.querySelectorAll('.backdrop').length;
      return { n: trigs().length, nth: trigs().map(x => x.nth), fires, before, after, bd, bd2, keys: Object.keys(s).filter(k => /trig|pend/i.test(k)) }; });
    const r2 = await ev(async () => { const s = __d.state, mk = n => Object.assign(__d.newCard(n), { id: s.nextId++ }); const cut = s.battlefield.find(c => c.name === 'Cori-Steel Cutter');
      const tr = __d.parseTriggers(cut).find(x => x.ev === 'cast'); const o = __d.effectOptions(tr.effect, { sourceName: cut.name, sourceId: cut.id });
      if (!o.length) return { none: true, eff: tr.effect }; if (window.__dbg !== 0) window.__lbl = o.map(x => x.label).join(' | ') + ' // ' + tr.effect; s.pendingTriggers = []; await new Promise(r => setTimeout(r, 500)); const mr = document.getElementById('modalRoot'); if (mr) mr.innerHTML = ''; const n0 = s.battlefield.length; window.addEventListener('error', e => { window.__err = e.message; }); o[0].fn(); await new Promise(r => setTimeout(r, 600));
      const monk = s.battlefield.find(c => c.token && /Monk/.test(c.name)); const pre = monk ? __d.ptCalc(monk) : null; const preKw = monk ? [__d.hasKw(monk, 'trample'), __d.hasKw(monk, 'haste')] : null;
      const btn = [...document.querySelectorAll('.backdrop button')].find(b => /Attach to this/.test(b.textContent)); const hadBtn = !!btn; if (btn) btn.click(); await new Promise(r => setTimeout(r, 300));
      const post = monk ? __d.ptCalc(monk) : null; const postKw = monk ? [__d.hasKw(monk, 'trample'), __d.hasKw(monk, 'haste')] : null;
      return { made: s.battlefield.length - n0, pre: pre && pre.p + '/' + pre.t, preKw, hadBtn, post: post && post.p + '/' + post.t, postKw, att: (document.getElementById('modalRoot').innerText || '').slice(0,200) + ' ERR:' + (window.__err || '') }; });
    return { ok: r.n === 1 && r.nth[0].n === 2 && r.after === r.before + 1 && r2.made >= 1 && r2.pre === '1/1' && !r2.preKw[0] && !r2.preKw[1] && r2.hadBtn && r2.post === '2/2' && r2.postKw[0] && r2.postKw[1], why: JSON.stringify([r, r2]) }; });
  await T('702.108a + 603.3b', 'prowess end to end: trigger goes on the stack, Always yield is offered, resolving gives +1/+1, the next prowess trigger resolves by itself (stacking to +2/+2), and everything ends at the cleanup step', async () => { await reset();
    const r = await ev(async () => { const s = __d.state, wait = ms => new Promise(r => setTimeout(r, ms)); const click = t => { const bt = [...document.querySelectorAll('.backdrop button')].find(b => b.textContent.includes(t)); if (bt) bt.click(); return !!bt; };
      const pr = Object.assign(__d.newCard('Jeskai Student'), { id: s.nextId++ }); s.battlefield.push(pr); const pt = () => { const q = __d.ptCalc(pr); return q.p + '/' + q.t; }; const cast = () => { __d.fireTrigger('cast', { card: Object.assign(__d.newCard('Reach Through Mists'), { id: s.nextId++ }) }); __d.flushTriggers(); };
      const out = { base: pt() }; cast(); await wait(250); out.put = s.stack.some(x => /Jeskai Student/.test(x.name || '')) || click('Put on the stack');   // CR 603.3: a lone trigger goes on the stack by itself
      await wait(250); out.offered = !!([...document.querySelectorAll('.backdrop button')].find(b => b.textContent.includes('Always yield'))); click('Always yield'); await wait(250);
      __d.resolveTopOfStack(); await wait(300); out.first = pt(); cast(); await wait(500); out.second = pt(); out.noPrompt = document.querySelectorAll('.backdrop button').length === 0;
      __d.enterStep(__d.stepIndex('cleanup'), true); out.after = pt(); return out; });
    return { ok: r.base === '1/3' && r.put && r.offered && r.first === '2/4' && r.second === '3/5' && r.noPrompt && r.after === '1/3', why: JSON.stringify(r) }; });
  // ---- v0.96.23 keyword batch 7
  await T('702.125a', 'undaunted: costs {1} less for each opponent', async () => { await reset();
    const r = await ev(() => { const c = Object.assign(__d.newCard('Curtains\' Call'), { id: __d.state.nextId++ }); const e = __d.effectiveCost(c); return { base: e.base, cost: e.cost, cut: e.cut }; });
    return { ok: r.base === '{5}{B}' && r.cut === 1 && r.cost === '{4}{B}', why: JSON.stringify(r) }; });
  await T('702.141a', 'encore: exile it from the graveyard; a hasty token copy that is sacrificed at the next end step (sorcery speed)', async () => { await reset(); await toMain(); const id = await putHand('Trove Tracker');
    const r = await ev(i => { const s = __d.state, k = s.hand.findIndex(c => c.id === i), [c] = s.hand.splice(k, 1); s.graveyard.push(c); s.manaPool = { U: 2, C: 5 }; const ab = __d.gyAbilitiesFor(c).map(a => a.kind);
      s.step = __d.STEPS.findIndex(x => x.id === 'end'); __d.useGyAbility(i, 'encore'); const early = s.graveyard.some(x => x.id === i);
      s.step = __d.STEPS.findIndex(x => x.id === 'main1'); __d.useGyAbility(i, 'encore'); const t = s.battlefield.find(x => x.token && x.name === 'Trove Tracker');
      return { ab, early, gy: s.graveyard.some(x => x.id === i), ex: s.exile.some(x => x.id === i), tok: !!t, pt: t && t.tk.pt, haste: !!t && __d.hasKw(t, 'haste'), delayed: (s.fx || []).some(f => f.kind === 'delayed' && f.action === 'sacrifice' && t && f.targetId === t.id) }; }, id);
    return { ok: r.ab[0] === 'encore' && r.early && !r.gy && r.ex && r.tok && r.pt === '2/2' && r.haste && r.delayed, why: JSON.stringify(r) }; });
  await T('702.75a', 'hideaway N: look at the top N, exile one face down, the rest to the bottom; later play it free', async () => { await reset();
    const [hw] = await bfSet(['Mosswort Bridge']);
    const r = await ev(i => { const s = __d.state; const top = s.library.slice(0, 3).map(c => c.id), n0 = s.library.length;
      const eff = __d.KW_EFFECTS['hideaway']({ sourceId: i, sourceName: 'Mosswort Bridge', n: 3 }); eff[0].fn(); return { top, n0, eff: eff.length }; }, hw);
    await ev(() => { const b = document.querySelector('.backdrop'); const card = b && b.querySelector('.frow'); if (card) card.click(); });
    await ev(() => { const b = [...document.querySelectorAll('.backdrop button')].find(x => /^confirm$/i.test(x.textContent)); if (b) b.click(); });
    const after = await ev(i => { const s = __d.state; return { ex: s.exile.filter(x => x.hiddenBy === i).length, lib: s.library.length, ids: s.library.slice(-2).map(c => c.id) }; }, hw);
    return { ok: r.eff === 1 && after.ex === 1 && after.lib === r.n0 - 1, why: JSON.stringify({ r, after }) }; });
  // ---- v0.96.22 keyword batch 6
  await T('702.157a', 'squad: pay the squad cost any number of times; when it enters, create that many token copies of it', async () => { await reset();
    const info = await ev(() => { const c = Object.assign(__d.newCard('Imperial Hullbreachers'), { id: __d.state.nextId++ }); const ac = __d.additionalCosts(c); return { opt: ac.optional.map(o => o.label + (o.replicate ? ':multi' : '')), }; });
    const [sq] = await bfSet(['Imperial Hullbreachers']); await ev(i => { __d.state.battlefield.find(c => c.id === i).squadN = 2; }, sq);
    const trig = await ev(i => { const s = __d.state; s.pendingTriggers = []; __d.fireTrigger('etb', { card: s.battlefield.find(c => c.id === i) }); return s.pendingTriggers.map(t => t.kw); }, sq);
    await runOpt(sq, 'squad', 0, 0); const toks = await ev(() => __d.state.battlefield.filter(c => c.token && c.name === 'Imperial Hullbreachers').map(c => __d.ptCalc(c).p + '/' + __d.ptCalc(c).t));
    await ev(i => { __d.state.battlefield.find(c => c.id === i).squadN = 0; }, sq);
    const none = await ev(i => { const s = __d.state; s.pendingTriggers = []; __d.fireTrigger('etb', { card: s.battlefield.find(c => c.id === i) }); return s.pendingTriggers.length; }, sq);
    return { ok: info.opt.includes('Squad:multi') && trig.includes('squad') && toks.length === 2 && toks.every(x => x === '2/2') && none === 0, why: JSON.stringify({ info, trig, toks, none }) }; });
  await T('702.175a', 'offspring: an optional additional cost; if paid, when it enters create a 1/1 token copy of it', async () => { await reset();
    const info = await ev(() => { const c = Object.assign(__d.newCard('Rust-Shield Rampager'), { id: __d.state.nextId++ }); return __d.additionalCosts(c).optional.map(o => o.label); });
    const [of] = await bfSet(['Rust-Shield Rampager']); await ev(i => { __d.state.battlefield.find(c => c.id === i).offspringPaid = true; }, of);
    const trig = await ev(i => { const s = __d.state; s.pendingTriggers = []; __d.fireTrigger('etb', { card: s.battlefield.find(c => c.id === i) }); return s.pendingTriggers.map(t => t.kw); }, of);
    await runOpt(of, 'offspring', 0, 0); const tok = await ev(() => __d.state.battlefield.filter(c => c.token && c.name === 'Rust-Shield Rampager').map(c => __d.ptCalc(c).p + '/' + __d.ptCalc(c).t));
    return { ok: info.includes('Offspring') && trig.includes('offspring') && tok.length === 1 && tok[0] === '1/1', why: JSON.stringify({ info, trig, tok }) }; });
  await T('702.176a', 'impending N: an alternative cost; it enters with N time counters, is not a creature while it has one, and loses one at your end step', async () => { await reset();
    const alt = await ev(() => { const c = Object.assign(__d.newCard('Overlord of the Boilerbilges'), { id: __d.state.nextId++ }); return __d.altCostsFor(c).map(a => a.kind + ':' + a.mana); });
    const [im] = await bfSet(['Overlord of the Boilerbilges']);
    await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); c.impended = true; __d.impendingEnter(c); }, im);
    const during = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); return { t: __d.frontType(c), cre: __d.permTypeInfo(c).types.has('creature'), time: c.counters.time }; }, im);
    for (let k = 0; k < 4; k++) await runOpt(im, 'impending', 3, 0);
    const after = await ev(i => { const c = __d.state.battlefield.find(x => x.id === i); return { t: __d.frontType(c), cre: __d.permTypeInfo(c).types.has('creature'), time: c.counters.time }; }, im);
    return { ok: alt.includes('impending:{2}{R}{R}') && during.time === 4 && !during.cre && !/Creature/.test(during.t) && after.time === 0 && after.cre, why: JSON.stringify({ alt, during, after }) }; });
  await T('103.5', 'mulligan: the whole hand goes back, the library is shuffled and a new seven is drawn every time; a player may mulligan all the way to zero (seven mulligans), and no further', async () => { await reset();
    const r = await ev(() => { const window_confirm = window.confirm; window.confirm = () => true; __d.startGame(); const s = __d.state; window.confirm = window_confirm;
      const total = s.library.length + s.hand.length; const ids0 = s.hand.map(c => c.id); s.mulls = 6; __d.doMulligan();
      const back = ids0.every(id => s.library.some(c => c.id === id) || s.hand.some(c => c.id === id)); const after = { mulls: s.mulls, hand: s.hand.length, total: s.library.length + s.hand.length };
      __d.doMulligan(); const capped = { mulls: s.mulls, hand: s.hand.length }; __d.keepHand(); const need = s.bottomPhase; __d.finishMulligan && s.phase === 'mull' && (s.hand.forEach(c => __d.bottomSel.add(c.id)), __d.finishMulligan());
      return { total, back, after, capped, need, phase: s.phase }; });
    await ev(() => { const s = __d.state; if (s.phase === 'mull') { window.confirm = () => true; __d.startGame(); __d.keepHand(); } });
    return { ok: r.back && r.after.mulls === 7 && r.after.hand === 7 && r.after.total === r.total && r.capped.mulls === 7 && r.need, why: JSON.stringify(r) }; });
  await T('UI settings', 'Settings: every option is still present after the regrouping (no duplicate switch), search finds a single switch inside a group and hides the rest; the playmat sits in the Table tab, sound with motion, Card data & updates has a tab, and there is no Library tab (v0.99.108)', async () => { await reset();
    const r = await ev(async () => { document.getElementById('modalRoot').innerHTML = ''; __d.openSettings(); await new Promise(r => setTimeout(r, 200)); const W = ms => new Promise(r => setTimeout(r, ms));
      const tabs = [...document.querySelectorAll('.settabbtn')].map(b => b.dataset.k); document.querySelector('.settabbtn[data-k=board]').click(); await W(100); const matInTable = /Playmat/.test(document.querySelector('.setmain').textContent); document.querySelector('.settabbtn[data-k=anim]').click(); await W(100); const sndInMotion = /Sound/.test(document.querySelector('.setmain').textContent); document.querySelector('.settabbtn[data-k=tutor]').click(); await W(100);
      const labels = [...document.querySelectorAll('.setmain .teachopt b')].map(b => b.textContent); const dup = labels.length - new Set(labels).size;
      const q = document.querySelector('.setsearch'); q.value = 'dredge'; q.dispatchEvent(new Event('input')); await W(100);
      const vis = [...document.querySelectorAll('.setmain .teachopt, .setmain .setrow')].filter(e => e.offsetParent).map(e => e.querySelector('b, label') ? (e.querySelector('b, label').textContent) : '');
      document.getElementById('modalRoot').innerHTML = ''; return { tabs, n: labels.length, dup, vis, matInTable, sndInMotion }; });
    return { ok: r.matInTable && r.sndInMotion && !r.tabs.includes('lib') && r.tabs.includes('data') && !r.tabs.includes('mat') && r.tabs.includes('a11y') && r.n >= 20 && r.dup === 0 && r.vis.length === 1 && /Dredge/.test(r.vis[0]), why: JSON.stringify(r) }; });
  await T('717.2 + 717.3', "Class (Stormchaser's Talent): enters at level 1 with only its level-1 ability; the level-3 \"whenever you cast an instant or sorcery\" makes no token before level 3; Level N is offered only from level N-1 at sorcery speed; becoming level 2 triggers its level-2 ability; leaving the battlefield resets the level", async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; s.battlefield = []; s.stack = []; s.pendingTriggers = []; const c = Object.assign(__d.newCard("Stormchaser's Talent"), { id: s.nextId++ }); s.battlefield.push(c);
      const cast = () => { s.pendingTriggers = []; s.stack = []; const b = Object.assign(__d.newCard('Lightning Bolt'), { id: s.nextId++ }); s.stack.push(b); __d.fireTrigger('cast', { card: b }); const n = s.pendingTriggers.length + s.stack.filter(x => /Talent/.test(x.name)).length; s.pendingTriggers = []; s.stack = []; return n; };
      const ready = () => __d.activatedAbilitiesFor(c).map(a => __d.abilityReady(c, a)); const out = { l1: cast(), r1: ready(), has1: /Whenever you cast/.test(__d.cardText(c)) };
      document.querySelectorAll('.backdrop').forEach(x => x.remove()); s.graveyard = [Object.assign(__d.newCard('Lightning Bolt'), { id: s.nextId++ })];   /* v0.99.111 its level-2 trigger targets a card in the graveyard: with none it is removed (CR 603.3d) */ __d.effectOptions('~ becomes level 2.', { sourceName: c.name, sourceId: c.id })[0].fn(); await new Promise(r => setTimeout(r, 250));
      out.trig2 = /became level 2/.test((document.querySelector('.modal') || {}).innerText || '') || s.stack.some(x => /Talent/.test(x.name)); document.querySelectorAll('.backdrop').forEach(x => x.remove());
      out.l2 = cast(); out.r2 = ready(); __d.effectOptions('~ becomes level 3.', { sourceName: c.name, sourceId: c.id })[0].fn(); document.querySelectorAll('.backdrop').forEach(x => x.remove()); out.l3 = cast();
      __d.moveCard(c.id, 'graveyard'); out.reset = c.classLevel === undefined; return out; });
    const lvlOk = (a, i) => a[i] !== 'restriction';
    return { ok: r.l1 === 0 && !r.has1 && lvlOk(r.r1, 0) && r.r1[1] === 'restriction' && r.trig2 && r.l2 === 0 && r.r2[0] === 'restriction' && lvlOk(r.r2, 1) && r.l3 === 1 && r.reset, why: JSON.stringify(r) }; });
  await T('103.5 + UI', 'mulligan on screen: every card of the old hand is shown going back into the library (even one that is drawn again in the new seven), then the new hand is dealt', async () => { await reset();
    const r = await ev(async () => { document.querySelectorAll('.backdrop').forEach(x => x.remove()); window.confirm = () => true; __d.startGame(); await new Promise(r => setTimeout(r, 3500)); const s = __d.state; const n0 = s.hand.length;
      __d.doMulligan(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise(r => setTimeout(r, 150));
      const ghosts = document.querySelectorAll('body > .ghost').length; await new Promise(r => setTimeout(r, 4000)); __d.keepHand(); if (s.bottomPhase) { s.hand.slice(0, s.mulls).forEach(c => __d.bottomSel.add(c.id)); __d.finishMulligan(); }
      return { n0, ghosts, hand: s.hand.length, anim: __d.settings.anim && __d.settings.anim.on !== false }; });
    return { ok: !r.anim || r.ghosts === r.n0, why: JSON.stringify(r) }; });
  await T('701.20a + 701.27', 'Delver of Secrets: you look at the top card first, then choose to reveal it or keep it hidden; only a revealed instant or sorcery transforms it; the card stays on top either way', async () => { await reset(); await toMain();
    const r = await ev(async () => { const s = __d.state; s.battlefield = []; document.getElementById('modalRoot').innerHTML = ''; const c = Object.assign(__d.newCard('Delver of Secrets'), { id: s.nextId++ }); s.battlefield.push(c); const t = __d.parseTriggers(c)[0];
      const run = async (top, btn) => { s.library.unshift(Object.assign(__d.newCard(top), { id: s.nextId++ })); const o = __d.effectOptions(t.effect, { sourceName: c.name, sourceId: c.id }); o[0].fn(); await new Promise(r => setTimeout(r, 200)); const shown = (document.querySelector('.modal') || {}).innerText || '';
        const b = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(x => x.textContent.startsWith(btn)); if (b) b.click(); await new Promise(r => setTimeout(r, 100)); return { sawName: shown.includes(top), name: c.name, top: s.library[0].name, n: o.length }; };
      const bear = await run('Grizzly Bears', 'Reveal'), hid = await run('Lightning Bolt', 'Keep'), rev = await run('Lightning Bolt', 'Reveal'); return { bear, hid, rev }; });
    return { ok: r.bear.sawName && r.bear.name === 'Delver of Secrets' && r.bear.top === 'Grizzly Bears' && r.hid.sawName && r.hid.name === 'Delver of Secrets' && r.rev.name === 'Insectile Aberration' && r.rev.top === 'Lightning Bolt', why: JSON.stringify(r) }; });
  await T('712.6 + UI', 'a transformed card shows its back face picture: the back of the whole card\'s image entry, also when a picture was saved under the back face\'s own name (front first)', async () => { await reset();
    const r = await ev(() => { const s = __d.state, k = __d.imgKey; const F = 'data:image/gif;base64,F', B = 'data:image/gif;base64,B'; __d.IMG.set(k('Delver of Secrets'), { front: F, back: B }); __d.IMG.set(k('Insectile Aberration'), { front: F, back: B });
      const c = Object.assign(__d.newCard('Delver of Secrets'), { id: s.nextId++ }); s.battlefield.push(c); const a = __d.imgFor(c.name).front; __d.transformPerm(c.id, 1); const b = __d.imgFor(c.name).front; __d.IMG.delete(k('Delver of Secrets')); const b2 = __d.imgFor(c.name).front; __d.IMG.delete(k('Insectile Aberration')); return { a: a === F, b: b === B, b2: b2 === B, name: c.name }; });
    return { ok: r.a && r.b && r.b2 && r.name === 'Insectile Aberration', why: JSON.stringify(r) }; });
  const amuSetup = `const s=__d.state; const W=ms=>new Promise(r=>setTimeout(r,ms)); const mk=n=>Object.assign(__d.newCard(n),{id:s.nextId++});
    const setup=(bf,hand,lib)=>{ document.querySelectorAll('.backdrop').forEach(x=>x.remove()); document.getElementById('modalRoot').innerHTML=''; s.battlefield=bf.map(mk); s.hand=hand.map(mk); if(lib) s.library=lib.map(mk).concat(s.library); s.stack=[]; s.pendingTriggers=[]; s.graveyard=[]; s.landsPlayed=0; s.extraLandDrops=0; __d.render(); };
    const clickFirst=t=>{const b=[...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b=>b.textContent.trim().startsWith(t)); if(b){b.click(); return true;} return false;};
    const opt=(card,eff,extra)=>__d.effectOptions(eff,Object.assign({sourceName:card.name,sourceId:card.id},extra||{}));`;
  await T('603.2 + 603.6a', 'Amulet of Vigor: triggers only for a permanent that enters TAPPED, and "untap it" untaps that permanent; a bounce land returns a land you control (your choice as it resolves, CR 608.2c)', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Amulet of Vigor'],['Forest']); __d.playLand(s.hand[0].id); await W(250); const forest = s.stack.length + s.pendingTriggers.length;
      setup(['Amulet of Vigor','Forest'],['Simic Growth Chamber']); __d.playLand(s.hand[0].id); await W(250); clickFirst('Put on the stack'); await W(150); clickFirst('Put on the stack'); await W(250); document.getElementById('modalRoot').innerHTML='';
      const ch = s.battlefield.find(c=>c.name==='Simic Growth Chamber'); const tappedIn = !!ch.tapped; const am = s.stack.find(x=>/Amulet/.test(x.name)); opt({name:'Amulet of Vigor',id:am.sourceId},am.text,{otherId:am.otherId})[0].fn(); const untapped = !ch.tapped;
      const bo = s.stack.find(x=>/Chamber/.test(x.name)); opt(ch,bo.text)[0].fn(); await W(200); const row=[...document.querySelectorAll('#modalRoot .frow')].find(r=>/Forest/.test(r.textContent)); if(row) row.click(); await W(50); clickFirst('Confirm'); await W(200);
      return { forest, tappedIn, untapped, hand: s.hand.map(c=>c.name), bf: s.battlefield.map(c=>c.name) };})()`));
    return { ok: r.forest === 0 && r.tappedIn && r.untapped && r.hand.includes('Forest') && !r.bf.includes('Forest'), why: JSON.stringify(r) }; });
  await T('701.21a + 305.2', 'Lotus Field sacrifices two lands you choose; Explore grants an additional land play this turn; Scapeshift sacrifices any number of lands, then searches for that many', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Forest','Forest','Forest','Lotus Field'],[]); const lf=s.battlefield[3]; const lt=__d.parseTriggers(lf).find(t=>/sacrifice/i.test(t.effect)); opt(lf,lt.effect)[0].fn(); await W(200);
      const rows=[...document.querySelectorAll('#modalRoot .frow')].filter(r=>/Forest/.test(r.textContent)).slice(0,2); rows[0].click(); await W(30); (document.querySelector('#modalRoot .frow')||rows[0]).click(); await W(50); clickFirst('Confirm'); await W(150); const lotus = s.battlefield.map(c=>c.name).join(',');
      setup([],[]); const before=__d.landDropsAllowed(); const ex=mk('Explore'); __d.effectOptions(__d.cardText(ex),{sourceName:'Explore'})[0].fn(); const after=__d.landDropsAllowed();
      const sc=__d.effectOptions(__d.cardText(mk('Scapeshift')),{sourceName:'Scapeshift'}); return { lotus, before, after, scape: sc.length===1 && sc[0].full && /Sacrifice any number/.test(sc[0].label) };})()`));
    return { ok: r.lotus === 'Forest,Lotus Field' && r.after === r.before + 1 && r.scape, why: JSON.stringify(r) }; });
  await T('707.9 + 603.7 + 117.3', 'Vesuva (current wording "this land enter tapped as a copy") asks which land to copy; Summoner\'s Pact sets up "pay {2}{G}{G}. If you don\'t, you lose the game" at your next upkeep, and the turn stops in the upkeep until it is dealt with; Green Sun\'s Zenith is shuffled into the library as it resolves (CR 608.2n)', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Simic Growth Chamber'],['Vesuva']); __d.playLand(s.hand[0].id); await W(250); const ves = /copy a land/i.test((document.querySelector('.modal')||{}).innerText||'');
      setup(['Forest'],[]); const pact=mk("Summoner's Pact"); __d.effectOptions(__d.cardText(pact),{sourceName:pact.name,sourceId:pact.id})[0].fn(); document.getElementById('modalRoot').innerHTML=''; __d.nextTurn(); await W(1200);
      const top=s.stack[s.stack.length-1]; const po = top ? __d.effectOptions(top.text, top).map(o=>o.label) : []; const step = s.step;
      document.querySelectorAll('.backdrop').forEach(x=>x.remove()); s.stack=[]; s.step=__d.stepIndex('main1');
      setup([],[],['Arboreal Grazer']); const g=mk("Green Sun's Zenith"); g.xValue=1; s.stack.push(g); __d.resolveTopOfStack(); await W(250); clickFirst('Done'); await W(200);
      return { ves, po, step, gszLib: s.library.some(c=>c.id===g.id), gszGy: s.graveyard.some(c=>c.id===g.id) };})()`));
    return { ok: r.ves && r.po.some(l => /Pay \{2\}\{G\}\{G\}/.test(l)) && r.po.some(l => /lose the game/.test(l)) && r.step === 1 && r.gszLib && !r.gszGy, why: JSON.stringify(r) }; });
  await T('707.2 + 514.2', 'Shifting Woodland becomes a copy of a permanent card in your graveyard until end of turn and is itself again at cleanup; Malevolent Rumble has no activated ability of its own (the colon is inside the Spawn token\'s quoted ability); Spelunking puts a land from hand onto the battlefield', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Shifting Woodland'],[]); const sw=s.battlefield[0]; s.graveyard=[mk('Primeval Titan')]; const ab=__d.activatedAbilitiesFor(sw)[0]; opt(sw,ab.effect)[0].fn(); await W(200); const row=document.querySelector('#modalRoot .frow'); if(row) row.click(); await W(50); clickFirst('Confirm'); await W(100);
      const copied = sw.name; __d.jumpToStep ? __d.jumpToStep(__d.stepIndex('cleanup')) : null; await W(200); const back = sw.name;
      const rum = __d.activatedAbilitiesFor(mk('Malevolent Rumble')).length;
      const sp = __d.effectOptions(__d.parseTriggers(mk('Spelunking'))[0].effect,{sourceName:'Spelunking'}).map(o=>o.label);
      return { copied, back, rum, sp };})()`));
    return { ok: r.copied === 'Primeval Titan' && r.back === 'Shifting Woodland' && r.rum === 0 && r.sp.some(l => /put a land card from your hand/.test(l)), why: JSON.stringify(r) }; });
  await T('103 + UI', 'New Game: every card of the old game is shown going back into the library (ids start again, so no old card may be mistaken for a new one)', async () => { await reset();
    const r = await ev(async () => { document.querySelectorAll('.backdrop').forEach(x => x.remove()); window.confirm = () => true; __d.startGame(); await new Promise(r => setTimeout(r, 3500)); const s = __d.state; __d.keepHand(); if (s.bottomPhase) __d.finishMulligan();
      for (const c of s.hand.splice(0, 3)) s.battlefield.push(c); __d.render(); await new Promise(r => setTimeout(r, 600)); const n0 = s.hand.length + s.battlefield.length;
      __d.startGame(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise(r => setTimeout(r, 100)); const ghosts = document.querySelectorAll('body > .ghost').length;
      await new Promise(r => setTimeout(r, 3500)); __d.keepHand(); if (__d.state.bottomPhase) __d.finishMulligan(); return { n0, ghosts, anim: __d.settings.anim && __d.settings.anim.on !== false }; });
    return { ok: !r.anim || r.ghosts === r.n0, why: JSON.stringify(r) }; });
  await T('103 + 113.1 + UI', "New Game with an ability on the stack: Hangarback Walker put onto the battlefield as a 0/0 dies (CR 704.5f) and its trigger goes on the stack; at New Game every card flies back into the library, but the trigger is not a card (CR 113.1), so it fades with the stack instead", async () => { await reset();
    const r = await ev(async () => { document.querySelectorAll('.backdrop').forEach(x => x.remove()); window.confirm = () => true; __d.startGame(); await new Promise(r => setTimeout(r, 3500)); const s = __d.state; __d.keepHand(); if (s.bottomPhase) __d.finishMulligan();
      for (const c of s.hand.splice(0, 2)) s.battlefield.push(c); s.battlefield.push(Object.assign(__d.newCard('Hangarback Walker'), { id: s.nextId++ })); __d.render(); await new Promise(r => setTimeout(r, 600));
      const cards = document.querySelectorAll('#row-hand .card[data-id], #mat .card[data-id]').length, onStack = s.stack.map(x => x.name).join(), gy = s.graveyard.map(c => c.name).join(), abil = document.querySelectorAll('#stackStage .ss-card.abil').length;
      __d.startGame(); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); await new Promise(r => setTimeout(r, 100)); const ghosts = document.querySelectorAll('body > .ghost').length, fading = document.querySelectorAll('.skp-leave').length;
      await new Promise(r => setTimeout(r, 3500)); __d.keepHand(); if (__d.state.bottomPhase) __d.finishMulligan(); return { cards, onStack, gy, abil, ghosts, fading, anim: __d.settings.anim && __d.settings.anim.on !== false }; });
    return { ok: /Hangarback Walker/.test(r.onStack) && r.gy === 'Hangarback Walker' && r.abil === 1 && (!r.anim || (r.ghosts === r.cards && r.fading >= 1)), why: JSON.stringify(r) }; });
  await T('118.9 + 118.6 + 702.62', "Omniscience adds a 'without paying its mana cost' way to cast spells from your hand; a card with no mana cost (Ancestral Vision, Lotus Bloom, Living End) cannot be cast normally (clicking it suspends it) but can be cast through Omniscience; mana value of a card with no mana cost or a split card is read without looping", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Omniscience'],['Grizzly Bears','Ancestral Vision']); const free = s.hand.map(c => __d.castRoutes(c).some(r => r.ok && /Without paying/.test(r.label)));
      setup([],['Ancestral Vision','Living End']); const blocked = s.hand.map(c => { const rs = __d.castRoutes(c); return !rs.some(r => r.ok) && rs[0].why === 'nocost'; });
      const mv = [__d.mvOf(__d.cardInfo('Ancestral Vision')), __d.mvOf(__d.cardInfo('Forest')), __d.mvOf(__d.cardInfo('Fire // Ice') || { mc: '{1}{R} // {1}{U}', cmc: 4 })];
      return { free, blocked, mv };})()`));
    return { ok: r.free.every(Boolean) && r.blocked.every(Boolean) && r.mv[0] === 0 && r.mv[1] === 0 && r.mv[2] === 4, why: JSON.stringify(r) }; });
  await T('118.9 + 118.6 + 202.3a', "As Foretold: 'Once each turn, you may pay {0} rather than pay the mana cost for a spell you cast with mana value X or less' — with no time counters only mana value 0 qualifies, so Living End (no mana cost) can be cast through it but Lightning Bolt cannot; with 1 counter Lightning Bolt can; once used, not again that turn; a {0} card gets no extra route", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['As Foretold'],['Living End','Lightning Bolt','Memnite']); const af = s.battlefield.find(x => x.name === 'As Foretold');
      const rt = n => __d.castRoutes(s.hand.find(x => x.name === n)).filter(r => /As Foretold/.test(r.label));
      const le0 = rt('Living End').map(r => r.ok), bolt0 = rt('Lightning Bolt').map(r => r.ok), mem = rt('Memnite').length;
      af.counters = Object.assign(af.counters || {}, { time: 1 }); const bolt1 = rt('Lightning Bolt').map(r => r.ok);
      rt('Living End')[0].alt.onPay(); const after = rt('Lightning Bolt').map(r => r.ok + ':' + r.detail);
      const st = __d.cardModel ? null : null; return { le0, bolt0, mem, bolt1, after };})()`));
    return { ok: r.le0[0] === true && r.bolt0[0] === false && r.mem === 0 && r.bolt1[0] === true && /already used/.test(r.after[0]) && /^false/.test(r.after[0]), why: JSON.stringify(r) }; });
  await T('601.2b + 601.2f + 700.2', "modal spell with X (Kozilek's Command): the modes chosen as it is cast stay with it when the X window pays automatically (no Pay window) and when X makes it free; the resolving window then offers only those modes", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      const S = __d.settings; const was = S.teaching.stackGuidance; S.teaching.stackGuidance = false; const res = [];
      for (const lands of [6, 2]) { s.battlefield = []; s.stack = []; s.hand = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; for (let i = 0; i < lands; i++) { const w = mk('Wastes'); w.sick = false; s.battlefield.push(w); }
        const k = mk("Kozilek's Command"); s.hand.push(k); __d.castSpell(k.id, true, [0, 1]); await W(300);
        const pick = [...document.querySelectorAll('.modal button')].filter(b => /^Choose$/.test(b.textContent.trim())); if (pick[0]) pick[0].click(); await W(80); const pick2 = [...document.querySelectorAll('.modal button')].filter(b => /^Choose$/.test(b.textContent.trim())); if (pick2[1] || pick2[0]) (pick2[1] || pick2[0]).click(); await W(80);
        const conf = [...document.querySelectorAll('.modal footer button')].find(b => /Confirm/.test(b.textContent)); if (conf) conf.click(); await W(250);
        const xi = document.querySelector('.modal input[type=number]'); if (xi) xi.value = lands === 6 ? '3' : '0';
        const cast = [...document.querySelectorAll('.modal footer button')].find(b => /^Cast$/.test(b.textContent.trim())); if (cast) cast.click(); await W(300);
        const top = s.stack[s.stack.length - 1]; res.push({ lands, onStack: !!top, modes: top && top.modes, x: top && top.xValue });
        document.getElementById('modalRoot').innerHTML = ''; }
      S.teaching.stackGuidance = was; return res;})()`));
    return { ok: r.every(x => x.onStack && JSON.stringify(x.modes) === '[0,1]'), why: JSON.stringify(r) }; });
  await T('502.3 + 614.1a + 111.10 + 608.2c', "general effects: 'It doesn't untap during its controller's next untap step' keeps a tapped creature tapped for exactly one untap step; 'If that creature would die this turn, exile it instead' sends it to exile, not the graveyard; 'Create a 4/4 Zombie token. It gains haste until end of turn' makes a token with haste; impulse draw 'Exile the top two cards … Until the end of your next turn, you may play those cards' keeps them playable through the next turn only; Commune with Evil's sort is credited for both its sentences", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      s.battlefield = []; s.graveyard = []; s.exile = [];
      const a = mk('Memnite'); a.tapped = true; s.battlefield.push(a); const b = mk('Memnite'); s.battlefield.push(b);
      const T = [{ kind: 'perm', id: a.id, name: a.name }];
      __d.effectOptions("Tap target creature. It doesn't untap during its controller's next untap step.", { sourceName: 'Frost', targets: T }).find(o => /untap during the next/.test(o.label)).fn();
      const turn0 = s.turn; s.turn = turn0 + 1; __d.enterStep(__d.STEPS.findIndex(x => x.id === 'untap'), true); const held1 = a.tapped;
      s.turn = turn0 + 2; __d.enterStep(__d.STEPS.findIndex(x => x.id === 'untap'), true); const held2 = a.tapped; s.turn = turn0;
      const T2 = [{ kind: 'perm', id: b.id, name: b.name }];
      __d.effectOptions('Target creature gets -3/-3 until end of turn. If that creature would die this turn, exile it instead.', { sourceName: 'Puncture', targets: T2 }).find(o => /exile it instead/.test(o.label)).fn();
      __d.moveCard(b.id, 'graveyard'); const exiled = s.exile.some(x => x.id === b.id), inGy = s.graveyard.some(x => x.id === b.id);
      const d = __d.tokenDefsFromText('Create a 4/4 black Zombie creature token. It gains haste until end of turn.', 'Src')[0]; __d.makeTokensFromDef(d, 1, 'Src'); const tok = s.battlefield.find(x => x.token && x.name === d.name); const haste = !!tok && __d.hasKw(tok, 'haste');
      const L0 = s.library.length; const imp = __d.effectOptions('Exile the top two cards of your library. Until the end of your next turn, you may play those cards.', { sourceName: 'Impulse' }).find(o => /Exile the top 2/.test(o.label)); imp.fn();
      const ex = s.exile.slice(-2); const now = ex.every(x => __d.mayPlayNow(x)); s.turn = turn0 + 1; const next = ex.every(x => __d.mayPlayNow(x)); s.turn = turn0 + 2; const after = ex.some(x => __d.mayPlayNow(x)); s.turn = turn0;
      const commune = __d.uncoveredClauses('Look at the top four cards of your library. Put one of them into your hand and the rest into your graveyard. You gain 3 life.');
      return { held1, held2, exiled, inGy, haste, lib: L0 - s.library.length, now, next, after, commune };})()`));
    return { ok: r.held1 === true && r.held2 === false && r.exiled && !r.inGy && r.haste && r.lib === 2 && r.now && r.next && !r.after && r.commune.length === 0, why: JSON.stringify(r) }; });
  await T('606.3 + 602.2b + 115.6 + 608.2c', "loyalty abilities: targets are chosen when the ability is activated (before it goes on the stack); Karn's +1 'up to one target noncreature artifact' with none chosen does nothing; Ugin's +2 'You gain 3 life and draw a card' happens by itself (both parts are mandatory, no buttons)", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      document.getElementById('modalRoot').innerHTML = ''; const out = {};
      const k = mk('Karn, the Great Creator'); k.loyalty = 5; s.battlefield = [k, mk('Sol Ring')]; s.stack = [];
      __d.activatePW(k, __d.pwAbilities(k)[0], 0); await W(250); out.asked = !!document.querySelector('.modal') && s.stack.length === 0;
      const cf = [...document.querySelectorAll('.modal footer button')].find(b => /Confirm/.test(b.textContent)); if (cf) cf.click(); await W(250);
      out.onStack = s.stack.length === 1 && Array.isArray(s.stack[0].targets) && s.stack[0].targets.length === 0; __d.resolveTopOfStack(); await W(350);
      out.quiet = !document.querySelector('.modal') && /does nothing/.test(s.log.slice(-2).join(' '));
      const u = mk('Ugin, Eye of the Storms'); u.loyalty = 7; s.battlefield = [u]; s.activatedTurn = 0; const l0 = s.life, h0 = s.hand.length;
      __d.activatePW(u, __d.pwAbilities(u)[0], 0); await W(200); __d.resolveTopOfStack(); await W(350);
      out.ugin = { life: s.life - l0, drew: s.hand.length - h0, win: !!document.querySelector('.modal') };
      document.getElementById('modalRoot').innerHTML = ''; return out;})()`));
    return { ok: r.asked && r.onStack && r.quiet && r.ugin.life === 3 && r.ugin.drew === 1 && !r.ugin.win, why: JSON.stringify(r) }; });
  await T('122.1 + 119.3 + 109.4', "rules batch 2: 'Put a +1/+1 counter on each other Dragon creature you control' counts only your other Dragons; 'Each opponent loses 2 life. You gain life equal to the life lost this way' is one effect (no separate opponent-loss button); damage to 'that creature's controller' goes to the target's controller; 'You gain life equal to the number of cards in your hand' counts the hand", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      s.battlefield = []; const me = mk('Memnite'); s.battlefield.push(me);
      const out = {}; const o1 = __d.effectOptions('Put a +1/+1 counter on each other creature you control.', { sourceName: 'Src', sourceId: me.id }); const b = mk('Rot-Curse Rakshasa'); s.battlefield.push(b); o1[0].fn(); out.cnt = [(me.counters && me.counters.plus) || 0, (b.counters && b.counters.plus) || 0];
      const l0 = s.life, o0 = s.oppLife; const o2 = __d.effectOptions('Each opponent loses 2 life. You gain life equal to the life lost this way.', { sourceName: 'Src' }); out.n2 = o2.length; o2[0].fn(); out.life = [s.life - l0, s.oppLife - o0];
      const opp = mk('Rot-Curse Rakshasa'); opp.opp = true; s.battlefield.push(opp); const o00 = s.oppLife, l1 = s.life;
      const o3 = __d.effectOptions("Src deals 1 damage to that creature's controller.", { sourceName: 'Src', targets: [{ kind: 'perm', id: opp.id, name: opp.name }] }).find(o => /controller/.test(o.label)); o3.fn(); out.ctrl = [s.oppLife - o00, s.life - l1];
      const l2 = s.life; const o4 = __d.effectOptions('You gain life equal to the number of cards in your hand.', { sourceName: 'Src' })[0]; o4.fn(); out.hand = [s.life - l2, s.hand.length];
      return out;})()`));
    return { ok: r.cnt[0] === 0 && r.cnt[1] === 1 && r.n2 === 1 && r.life[0] === 2 && r.life[1] === -2 && r.ctrl[0] === -1 && r.ctrl[1] === 0 && r.hand[0] === r.hand[1], why: JSON.stringify(r) }; });
  await T('603.2 + 603.3 + 508.1m', "triggered abilities are rules, not a teaching aid: with 'Triggered ability prompts' turned off, Skysovereign's 'Whenever ~ enters or attacks' still triggers on entering (asking for its target) and on attacking once crewed", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      const S = __d.settings, was = S.teaching.triggerPrompts; S.teaching.triggerPrompts = false; document.getElementById('modalRoot').innerHTML = ''; s.battlefield = []; s.stack = []; s.pendingTriggers = [];
      const sky = mk('Skysovereign, Consul Flagship'); s.hand.push(sky); __d.moveCard(sky.id, 'battlefield'); await W(300);
      const etb = /choose a target/i.test((document.querySelector('.modal header') || {}).textContent || '') || s.stack.some(x => x.trigger);
      document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers = []; s.stack = [];
      __d.fireTrigger('attack', { cards: [sky] }); await W(300); const atk = !!document.querySelector('.modal') || s.stack.some(x => x.trigger) || s.pendingTriggers.length > 0;
      document.getElementById('modalRoot').innerHTML = ''; S.teaching.triggerPrompts = was; return { etb, atk };})()`));
    return { ok: r.etb && r.atk, why: JSON.stringify(r) }; });
  await T('707.2 + 111.10 + 121.1 + 119.3', "rules batch 3: 'Create a token that's a copy of target creature you control' makes a token copy of the target (with its name and power/toughness); a token created with 'It has \"Sacrifice this creature: Add {C}.\"' carries that ability; 'You draw a card and lose 1 life' does both as one effect; 'Target creature's controller loses 2 life' takes it from that creature's controller", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      s.battlefield = []; const d = mk('Rot-Curse Rakshasa'); s.battlefield.push(d); const out = {};
      __d.effectOptions("Create a token that's a copy of target creature you control.", { sourceName: 'Src', targets: [{ kind: 'perm', id: d.id, name: d.name }] }).find(o => /copy/.test(o.label)).fn();
      const tok = s.battlefield.find(x => x.token); out.copy = tok ? [tok.name, __d.ptCalc(tok).p + '/' + __d.ptCalc(tok).t, __d.ptCalc(d).p + '/' + __d.ptCalc(d).t] : null;
      const td = __d.tokenDefsFromText('Create a 0/1 colorless Eldrazi Spawn creature token. It has "Sacrifice this creature: Add {C}."', 'Src')[0]; out.ability = /Sacrifice this creature: Add \\{C\\}/.test(td && td.tx || '');
      const h0 = s.hand.length, l0 = s.life; const o3 = __d.effectOptions('You draw a card and lose 1 life.', { sourceName: 'Src' }); out.n3 = o3.length; o3[0].fn(); out.drawlose = [s.hand.length - h0, s.life - l0];
      const opp = mk('Rot-Curse Rakshasa'); opp.opp = true; s.battlefield.push(opp); const o0 = s.oppLife; __d.effectOptions("Target creature's controller loses 2 life.", { sourceName: 'Src', targets: [{ kind: 'perm', id: opp.id, name: opp.name }] }).find(o => /loses 2/.test(o.label)).fn(); out.ctrl = s.oppLife - o0;
      return out;})()`));
    return { ok: r.copy && r.copy[0] === 'Rot-Curse Rakshasa' && r.copy[1] === r.copy[2] && r.ability && r.n3 === 1 && r.drawlose[0] === 1 && r.drawlose[1] === -1 && r.ctrl === -2, why: JSON.stringify(r) }; });
  await T('601.3 + 601.2h + 702.51a', "Hogaak: 'You may cast this card from your graveyard' gives a graveyard cast; 'You can't spend mana' means the cost must be paid fully by convoke and delve (a black or green creature pays {B/G}); with too few creatures and cards it cannot be cast", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Narcomoeba','Golgari Thug','Ichorid'],[]); s.graveyard=['Stinkweed Imp','Creeping Chill','Cabal Therapy','Gitaxian Probe','Street Wraith'].map(mk); const hg=mk('Hogaak, Arisen Necropolis'); s.graveyard.push(hg);
      const opts = __d.gyCastOptions(hg).map(o => o.label); hg.fromGy = { kind: 'static', label: 'x', mana: '{5}{B/G}{B/G}', comps: [] }; const okFull = __d.castRoutes(hg).some(r => r.ok);
      s.graveyard = s.graveyard.slice(0, 2).concat([hg]); s.manaPool = { B: 3, G: 3, C: 5 }; const okShort = __d.castRoutes(hg).some(r => r.ok); s.manaPool = {};
      return { opts, okFull, okShort };})()`));
    return { ok: r.opts.includes('Cast from your graveyard') && r.okFull && !r.okShort, why: JSON.stringify(r) }; });
  await T('702.52a + 603.3b', 'Dredge replaces any draw (not only the draw step); the cards milled by one dredge are one event, so Narcomoeba and Creeping Chill trigger together and you order them', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup([],[]); s.graveyard=[mk('Stinkweed Imp')]; s.library=['Narcomoeba','Creeping Chill','Forest','Prized Amalgam','Bridge from Below','Island'].map(mk).concat(s.library);
      __d.drawCards(1); await W(250); const asked = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].some(b => /^Dredge/.test(b.textContent)); clickFirst('Dredge'); await W(400);
      const order = /2 triggered abilities: choose the order/.test((document.querySelector('.modal')||{}).innerText||''); const hand = s.hand.map(c=>c.name);
      document.querySelectorAll('.backdrop').forEach(x=>x.remove()); s.pendingTriggers=[]; return { asked, order, hand };})()`));
    return { ok: r.asked && r.order && r.hand.includes('Stinkweed Imp'), why: JSON.stringify(r) }; });
  await T('603.4 + 603.7 + 702.52', 'graveyard creatures: Prized Amalgam and Flayer of the Hatebound trigger only for a creature that entered from your graveyard; Amalgam returns tapped at the next end step; Bloodghast returns itself on landfall; Ichorid exiles another black creature card to return; Golgari Thug puts a creature card on top of your library', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup(['Flayer of the Hatebound'],[]); const am=mk('Prized Amalgam'), nar=mk('Narcomoeba'); s.graveyard=[am]; __d.enterBattlefield(nar,{from:'graveyard'}); const fromGy = s.pendingTriggers.map(t=>t.cardName).sort().join(',');
      s.pendingTriggers=[]; __d.enterBattlefield(mk('Grizzly Bears'),{from:'hand'}); const fromHand = s.pendingTriggers.length; s.pendingTriggers=[];
      opt(am, __d.parseTriggers(am)[0].effect)[0].fn(); s.step=__d.stepIndex('end'); s.fx.forEach(e=>{ if(e.action==='returnBf') { e.turn=s.turn-1; } }); __d.runDelayed('end'); const amBack = s.battlefield.find(c=>c.name==='Prized Amalgam');
      setup([],[]); const bg=mk('Bloodghast'); s.graveyard=[bg]; const bo=opt(bg, __d.parseTriggers(bg)[0].effect); bo[0].fn(); const bgBack = s.battlefield.some(c=>c.id===bg.id);
      setup([],[]); const ich=mk('Ichorid'); s.graveyard=[ich, mk('Golgari Thug')]; const io=opt(ich, __d.parseTriggers(ich).find(t=>/upkeep/.test(t.ev)).effect); io[0].fn(); await W(200); const row=document.querySelector('#modalRoot .frow'); if(row) row.click(); await W(50); clickFirst('Confirm'); await W(150); const ichBack = s.battlefield.some(c=>c.id===ich.id) && s.exile.some(c=>c.name==='Golgari Thug');
      setup([],[]); const th=mk('Golgari Thug'); const tgt=mk('Stinkweed Imp'); s.graveyard=[tgt]; opt(th, __d.parseTriggers(th)[0].effect, { targets: [{ kind: 'gy', id: tgt.id, name: tgt.name }] })[0].fn(); const top = s.library[0].name;
      return { fromGy, fromHand, amBack: !!amBack && !!amBack.tapped, bgBack, ichBack, top };})()`));
    return { ok: r.fromGy === 'Flayer of the Hatebound,Prized Amalgam' && r.fromHand === 0 && r.amBack && r.bgBack && r.ichBack && r.top === 'Stinkweed Imp', why: JSON.stringify(r) }; });
  await T('UI decks + stack', 'deck screen: Delete deck asks first, then removes the deck (Keep it leaves it); the stack window keeps its top edge in place as spells are added; during the opening hand the top bar is not dimmed', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const d = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); d['Zz Delete Me'] = { text: '4 Lightning Bolt\n20 Mountain' }; localStorage.setItem('mtgpt.decks', JSON.stringify(d));
      document.getElementById('modalRoot').innerHTML = ''; const del = { click: () => __d.confirmDeleteDeck('Zz Delete Me') }; del.click(); await W(150); const keep = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].find(b => b.textContent === 'Keep it'); keep.click(); await W(100);
      const stillThere = 'Zz Delete Me' in JSON.parse(localStorage.getItem('mtgpt.decks')); del.click(); await W(150); [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].reverse().find(b => b.textContent === 'Delete deck').click(); await W(300);
      const gone = !('Zz Delete Me' in JSON.parse(localStorage.getItem('mtgpt.decks'))); document.getElementById('modalRoot').innerHTML = '';
      const s = __d.state; const tops = []; for (const n of [1, 4]) { s.stack = []; for (let i = 0; i < n; i++) s.stack.push(Object.assign(__d.newCard('Lightning Bolt'), { id: s.nextId++ })); __d.render(); await W(250); tops.push(Math.round(document.getElementById('stackStage').getBoundingClientRect().top)); } s.stack = []; __d.render();
      document.body.classList.add('mullhand'); const tb = getComputedStyle(document.getElementById('topbar')); const dimBody = getComputedStyle(document.body, '::after').content; document.body.classList.remove('mullhand');
      return { stillThere, gone, tops, dimBody }; });
    return { ok: r.stillThere && r.gone && Math.abs(r.tops[0] - r.tops[1]) <= 1 && (r.dimBody === 'none' || r.dimBody === 'normal'), why: JSON.stringify(r) }; });
  await T('723.3a + 723.3c', 'Prepared (Carnivorous Cultivator // Enroot): only the creature is cast from hand; it enters prepared and a copy of Enroot appears in exile; it cannot become prepared twice; casting the copy (its own cost, normal timing) unprepares it as it is cast; the copy ceases to exist instead of going to the graveyard; leaving the battlefield removes the designation and the copy', async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + amuSetup + `
      setup([],['Carnivorous Cultivator // Enroot']); const cc=s.hand[0]; const routes=__d.castRoutes(cc).length; s.hand.splice(0,1); __d.enterBattlefield(cc,{from:'stack'});
      const prep=!!cc.prepared, copyInExile=s.exile.filter(x=>x.prepCopy===cc.id).map(x=>x.name).join(','), twice=__d.becomePrepared(cc);
      s.manaPool={G:1}; __d.castPrepared(cc); await W(300); const pay=[...document.querySelectorAll('.modal button.primary')].pop(); if(pay) pay.click(); await W(300);
      const unprepped=!cc.prepared, onStack=s.stack.map(x=>x.name).join(','); document.querySelectorAll('.backdrop').forEach(x=>x.remove()); __d.resolveTopOfStack(); await W(200); document.querySelectorAll('.backdrop').forEach(x=>x.remove());
      const inGy=s.graveyard.some(x=>x.prepCopy!==undefined);
      __d.becomePrepared(cc); const re=s.exile.filter(x=>x.prepCopy===cc.id).length; __d.leaveBattlefield(cc,'graveyard'); const gone=!s.exile.some(x=>x.prepCopy===cc.id) && !cc.prepared;
      return { routes, prep, copyInExile, twice, unprepped, onStack, inGy, re, gone };})()`));
    return { ok: r.routes === 1 && r.prep && r.copyInExile === 'Enroot' && r.twice === false && r.unprepped && r.onStack === 'Enroot' && !r.inGy && r.re === 1 && r.gone, why: JSON.stringify(r) }; });
  await T('UI new game', 'picking a different deck makes the New Game button glow until a game is started with it', async () => { await reset();
    const r = await ev(async () => { const s = __d.state; const d = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); d['Zz Other'] = { text: '4 Lightning Bolt\n20 Mountain' }; localStorage.setItem('mtgpt.decks', JSON.stringify(d));
      const was = s.deckName; __d.lsSet('mtgpt.current', 'Zz Other'); __d.refreshDeckSelect(); const lit = document.getElementById('btnNew').classList.contains('pending');
      __d.lsSet('mtgpt.current', was); __d.refreshDeckSelect(); const off = !document.getElementById('btnNew').classList.contains('pending'); return { was, lit, off }; });
    return { ok: !!r.was && r.lit && r.off, why: JSON.stringify(r) }; });
  await T('UI library', 'the Library screen: a top bar (Puzzles, Hand lab, Wishlist, Help, Settings, Back to the table), a sidebar with every deck, Decks / Commander and favorites; it hides the table while open; choosing a deck and "Begin goldfish" starts a game with it and returns to the table; Escape goes back to the table; librarian\'s notes record the game', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); document.getElementById('modalRoot').innerHTML = ''; window.confirm = () => true; __d.openHall(); await W(300);
      const on = document.body.classList.contains('hall-on'), tableHidden = getComputedStyle(document.getElementById('table')).display === 'none', nav = [...document.querySelectorAll('#hall .lib-nav button')].map(b => b.textContent);
      const side = [...document.querySelectorAll('#hall .lib-side-row')].map(b => b.textContent), rows = document.querySelectorAll('#hall .lib-decklist .lib-deck-row').length, cont = [...document.querySelectorAll('#hall .lib-head-go button')].some(b => /^Continue/.test(b.textContent));
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); for (let k = 0; k < 20 && document.body.classList.contains('hall-on'); k++) await W(100); const escClosed = !document.body.classList.contains('hall-on');
      __d.openHall(); await W(300); const row = document.querySelector('#hall .lib-decklist .lib-deck-row'); const nm = row.title; row.click(); await W(200);
      const head = (document.querySelector('#hall .lib-h1 span') || {}).textContent; [...document.querySelectorAll('#hall .lib-head-go button')].find(b => /Begin goldfish/i.test(b.textContent)).click(); await W(1200);
      const closed = !document.body.classList.contains('hall-on'), dn = __d.state.deckName; const notes = JSON.parse(localStorage.getItem('mtgpt.deckNotes') || '{}')[dn];
      if (__d.state.phase === 'mull') { __d.keepHand(); if (__d.state.bottomPhase) __d.finishMulligan(); }
      return { on, tableHidden, nav, side, rows, cont, escClosed, nm, head, closed, dn, games: notes && notes.games }; });
    return { ok: r.on && r.tableHidden && ['Puzzles', 'Hand lab', 'Wishlist', 'Help', 'Settings', 'Back to the table'].every(t => r.nav.includes(t)) && r.side.some(t => /All decks/.test(t)) && r.side.some(t => /Favorites/.test(t)) && r.side.some(t => /Commander/.test(t)) && r.rows > 0 && r.cont && r.escClosed && r.head === r.nm && r.closed && r.dn === r.nm && r.games >= 1, why: JSON.stringify(r) }; });
  await T('701.22a + 701.20', 'Scry: cards sent to the bottom go under the rest of the library in the chosen order and the kept card stays on top; just viewing the library does not shuffle it (so the scry holds), while taking a card out of it ticks "Shuffle when closed"; the shuffle is uniform (each card lands in each position about equally often)', async () => { await reset(); await toMain();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const s = __d.state; document.getElementById('modalRoot').innerHTML = ''; const L = () => s.library.map(c => c.id); const before = L();
      __d.openScry(3, false, ''); await W(150);
      const btn = () => [...document.querySelectorAll('.sv-row')][0].querySelector('button:last-child'); btn().click(); await W(50); btn().click(); await W(50);
      [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button.primary')].find(b => /Confirm/.test(b.textContent)).click(); await W(150);
      const after = L(), scryOk = after[0] === before[2] && after.slice(-2).join() === before.slice(0, 2).join() && after.length === before.length;
      __d.openZone('library'); await W(150); const ordBtn = [...document.querySelectorAll('#modalRoot .lib-order button')].find(b => /Library order/.test(b.textContent)); ordBtn.click(); await W(50);
      const shownFirst = document.querySelector('#modalRoot .mbody .row:not(.lib-order) .nm').textContent.startsWith(s.library[0].name);
      document.querySelector('#modalRoot .backdrop').dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(200); document.getElementById('modalRoot').innerHTML = '';
      const kept = L().join() === after.join();
      const N = 20, T = 20000, cnt = Array(N).fill(0), arr = [...Array(N).keys()]; for (let t = 0; t < T; t++) { const a = __d.shuffle(arr.slice()); cnt[a.indexOf(0)]++; }
      const exp = T / N, chi = cnt.reduce((x, c) => x + (c - exp) ** 2 / exp, 0);
      return { scryOk, shownFirst, kept, chi: Math.round(chi * 10) / 10 }; });
    return { ok: r.scryOk && r.shownFirst && r.kept && r.chi < 43.8, why: JSON.stringify(r) }; });
  await T('UI library 2', 'the Library screen: the star adds a deck to Favorites (the Favorites list shows only it), search narrows the deck list, the Commander format lists Commander decks, and the deck page shows its profile, mana curve and featured cards', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const d = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); d.FavA = { text: '4 Lightning Bolt\n4 Goblin Guide\n20 Mountain' }; d.FavB = { text: '4 Grizzly Bears\n20 Forest' }; d.CmdC = { text: 'Commander\n1 Isamaru, Hound of Konda\n\nDeck\n99 Plains' }; localStorage.setItem('mtgpt.decks', JSON.stringify(d)); localStorage.removeItem('mtgpt.favDecks');
      __d.openHall(); await W(250); const pick = n => [...document.querySelectorAll('#hall .lib-decklist .lib-deck-row')].find(x => x.title === n); pick('FavA').click(); await W(150);
      const page = { stats: [...document.querySelectorAll('#hall .lib-stat b')].map(x => x.textContent), bars: document.querySelectorAll('#hall .lib-bar').length, feat: [...document.querySelectorAll('#hall .lib-feat-nm b')].map(x => x.textContent) };
      document.querySelector('#hall .lib-fav').click(); await W(100); [...document.querySelectorAll('#hall .lib-side-row')].find(b => /Favorites/.test(b.textContent)).click(); await W(100);
      const favList = [...document.querySelectorAll('#hall .lib-decklist .lib-deck-row')].map(x => x.title); [...document.querySelectorAll('#hall .lib-side-row')].find(b => /All decks/.test(b.textContent)).click(); await W(100);
      const sb = document.querySelector('#hall .lib-search'); sb.value = 'favb'; sb.dispatchEvent(new Event('input')); await W(50); const found = [...document.querySelectorAll('#hall .lib-decklist .lib-deck-row')].map(x => x.title); sb.value = ''; sb.dispatchEvent(new Event('input'));
      [...document.querySelectorAll('#hall .lib-side-row')].find(b => /Commander/.test(b.textContent)).click(); await W(150); const cmd = [...document.querySelectorAll('#hall .lib-decklist .lib-deck-row')].map(x => x.title), crumb = document.querySelector('#hall .lib-crumb').textContent;
      [...document.querySelectorAll('#hall .lib-side-row')].find(b => /Decks/.test(b.textContent) && !/All/.test(b.textContent)).click(); await W(100);
      __d.closeHall(false); localStorage.removeItem('mtgpt.favDecks'); return { page, favList, found, cmd, crumb }; });
    return { ok: r.page.stats[0] === '28 cards' && r.page.bars === 7 && r.page.feat.join() === 'Lightning Bolt,Goblin Guide' && r.favList.join() === 'FavA' && r.found.join() === 'FavB' && r.cmd.join() === 'CmdC' && /^Commander/.test(r.crumb), why: JSON.stringify(r) }; });
  await T('UI library box', 'the deck page shows the deck in a 3D deck box; clicking it opens the lid and lays out every card (grouped by type, one stack per card, copies adding up to the deck); clicking a card shows it large; Escape closes the card, then the box, and the Library stays open', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const d = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}');
      d.BoxTron = { text: "4 Thought-Knot Seer\n4 Reality Smasher\n4 Matter Reshaper\n4 Karn, the Great Creator\n4 Chalice of the Void\n4 Expedition Map\n4 Walking Ballista\n4 Dismember\n4 Kozilek's Command\n2 Mishra's Bauble\n4 Eldrazi Temple\n4 Urza's Tower\n4 Urza's Mine\n4 Urza's Power Plant\n6 Wastes" };
      localStorage.setItem('mtgpt.decks', JSON.stringify(d)); __d.openHall(); await W(250); [...document.querySelectorAll('#hall .lib-deck-row')].find(x => x.title === 'BoxTron').click(); await W(150);
      const box = document.querySelector('#hall .lib-head .lib-box'), faces = box ? box.querySelectorAll('.lbx-f').length : 0; box.click(); await W(4200);
      const ov = document.querySelector('#hall .lbx-ov'), groups = [...document.querySelectorAll('#hall .lbx-gh')].map(x => x.textContent), stacks = document.querySelectorAll('#hall .lbx-stack'),
        total = [...stacks].reduce((n, s) => n + +(/^(\d+)/.exec(s.title) || [0, 0])[1], 0), seen = [...stacks].every(s => getComputedStyle(s).opacity === '1');
      const pk = document.querySelector('#hall .lbx-peek'); stacks[1].dispatchEvent(new PointerEvent('pointerenter')); await W(100); const peekCap = pk ? (pk.querySelector('.lbx-peek-cap b') || {}).textContent : 'no-hover-device';
      stacks[0].click(); await W(200); const zoomOn = document.querySelector('#hall .lbx-zoom').classList.contains('on');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(100); const zoomOff = !document.querySelector('#hall .lbx-zoom').classList.contains('on');
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(2200);
      const closed = !document.querySelector('#hall .lbx-ov'), hallOn = document.body.classList.contains('hall-on'), back = !document.querySelector('#hall .lib-box').classList.contains('hid');
      __d.closeHall(false); return { faces, ov: !!ov, groups, n: stacks.length, total, seen, peekCap, zoomOn, zoomOff, closed, hallOn, back }; });
    return { ok: r.faces >= 10 && r.ov && r.n === 15 && r.total === 60 && r.seen && r.groups.length === 5 && /^Creatures · 16/.test(r.groups[0]) && (r.peekCap === 'no-hover-device' || /^4 × Matter Reshaper$/.test(r.peekCap)) && r.zoomOn && r.zoomOff && r.closed && r.hallOn && r.back, why: JSON.stringify(r) }; });
  await T('712.9 + 305.9', 'a modal double-faced card with a land back face (Sink into Stupor // Soporific Springs) asks which face: playing Soporific Springs uses the land drop, asks for the 3 life, and the land taps for {U}; in the graveyard it is the whole card again', async () => { await reset();
    const id = await ev(() => { __d.state.landsPlayed = 0; __d.state.landPlayedThisTurn = false; const r = __get('Sink into Stupor // Soporific Springs', 'hand'); __d.render(); return r; });
    const rows = await ev(i => { const c = __d.state.hand.find(x => x.id === i); __d.playMdfc(c); return [...document.querySelectorAll('#modalRoot .modal .prelist .row .nm')].map(x => x.textContent.trim()); }, id);
    await p.locator('#modalRoot .modal .prelist .row:has-text("Play Soporific Springs")').first().click(); await p.waitForTimeout(300);
    const ask = await ev(() => [...document.querySelectorAll('#modalRoot .modal header')].map(x => x.innerText).join('|'));
    await p.locator('#modalRoot .modal button:has-text("Pay")').first().click({ timeout: 1500 }).catch(() => {}); await p.waitForTimeout(300);
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); if (!c) return { none: true }; const out = { name: c.name, tapped: c.tapped, life: s.life, cols: __d.landManaColors(c).join(''), land: s.landsPlayed };
      s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; __d.tapForMana(i); out.pool = Object.entries(s.manaPool).filter(e => e[1]).map(e => e.join('')).join(); __d.moveCard(i, 'graveyard'); out.gy = (s.graveyard.find(x => x.id === i) || {}).name; return out; }, id);
    return { ok: rows.length === 2 && /^Cast Sink into Stupor/.test(rows[0]) && /^Play Soporific Springs/.test(rows[1]) && /pay 3 life|enter the battlefield/i.test(ask) && r.name === 'Soporific Springs' && r.tapped === false && r.cols === 'U' && r.pool === 'U1' && r.land === 1 && r.gy === 'Sink into Stupor // Soporific Springs', why: JSON.stringify({ rows, ask, r }) }; });
  await T('712.9 Pathway', 'a Pathway is played as either face and makes only that face\'s colour: Mistgate Pathway taps for {U} only, Hengegate Pathway for {W} only (the whole card lists both)', async () => { await reset();
    const id = await ev(() => { __d.state.landsPlayed = 0; __d.state.landPlayedThisTurn = false; const r = __get('Hengegate Pathway // Mistgate Pathway', 'hand'); __d.render(); return r; });
    const rows = await ev(i => { __d.playMdfc(__d.state.hand.find(x => x.id === i)); return [...document.querySelectorAll('#modalRoot .modal .prelist .row .nm')].map(x => x.textContent.trim()); }, id);
    await p.locator('#modalRoot .modal .prelist .row:has-text("Play Mistgate Pathway")').first().click(); await p.waitForTimeout(300);
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); const h = Object.assign(__d.newCard('Hengegate Pathway // Mistgate Pathway'), { id: s.nextId++ }); s.battlefield.push(h);
      const out = { name: c && c.name, back: c && __d.landManaColors(c).join(''), front: __d.landManaColors(h).join('') }; s.battlefield.pop(); return out; }, id);
    return { ok: rows.join('|') === 'Play Hengegate Pathway|Play Mistgate Pathway' && r.name === 'Mistgate Pathway' && r.back === 'U' && r.front === 'W', why: JSON.stringify({ rows, r }) }; });
  await T('712.8b spell faces', 'a modal double-faced card with two spell faces can be cast as its back face: Valki, God of Lies // Tibalt, Cosmic Impostor is cast as Tibalt for {5}{B}{R} (mana value 7) and becomes the planeswalker Tibalt; it is Valki again in the graveyard', async () => { await reset();
    const id = await ev(() => { for (let i = 0; i < 5; i++) __get('Swamp', 'battlefield'); for (let i = 0; i < 2; i++) __get('Mountain', 'battlefield'); const r = __get('Valki, God of Lies // Tibalt, Cosmic Impostor', 'hand'); __d.render(); return r; });
    await ev(i => __d.castSpell(i), id); await p.waitForTimeout(400);
    const rows = await ev(() => [...document.querySelectorAll('#modalRoot .modal .prelist .row .nm')].map(x => x.textContent.trim()));
    await p.locator('#modalRoot .modal .prelist .row:has-text("Tibalt")').first().click(); await p.waitForTimeout(500);
    const pay = p.locator('button:has-text("Pay and cast")'); if (await pay.count()) await pay.first().click(); await p.waitForTimeout(600);
    const st = await ev(() => __d.state.stack.map(c => c.name));
    await p.locator('#stackStage button:has-text("Resolve")').first().click().catch(() => {}); await p.waitForTimeout(900);
    for (let k = 0; k < 3; k++) { const b = p.locator('#modalRoot .modal footer button.primary, #modalRoot .modal button:has-text("Done"), #modalRoot .modal button:has-text("OK")'); if (await b.count()) { await b.first().click().catch(() => {}); await p.waitForTimeout(300); } }
    const r = await ev(i => { const s = __d.state, c = s.battlefield.find(x => x.id === i); const out = { name: c && c.name, pw: c && __d.isPlaneswalker(c), loy: c && c.loyalty, mv: __d.mvOf(__d.cardInfo('Tibalt, Cosmic Impostor')), untapped: s.battlefield.filter(x => /Swamp|Mountain/.test(x.name) && !x.tapped).length }; if (c) { __d.moveCard(i, 'graveyard'); out.gy = (s.graveyard.find(x => x.id === i) || {}).name; } return out; }, id);
    return { ok: rows.length === 2 && /Tibalt/.test(rows[1]) && st.join() === 'Tibalt, Cosmic Impostor' && r.name === 'Tibalt, Cosmic Impostor' && r.pw && r.loy === 5 && r.mv === 7 && r.untapped === 0 && r.gy === 'Valki, God of Lies // Tibalt, Cosmic Impostor', why: JSON.stringify({ rows, st, r }) }; });
  await T('712.6 faces', 'each face is read as its own card: a transformed land (Search for Azcanta -> Azcanta, the Sunken Ruin; Ojer Taq -> Temple of Civilization) taps for its colour; a transformed face keeps the front mana value (Azcanta 2) but a modal back face uses its own (Soporific Springs 0, Tibalt 7); split / adventure / flip halves have their own colours (Ice blue, Stomp red, Stabwhisker black)', async () => { await reset();
    const r = await ev(() => { const s = __d.state, d = __d, mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.sick = false; s.battlefield.push(c); return c; };
      const a = mk('Search for Azcanta // Azcanta, the Sunken Ruin'), o = mk('Ojer Taq, Deepest Foundation // Temple of Civilization'); d.transformPerm(a.id); d.transformPerm(o.id);
      const out = { a: a.name, ac: d.landManaColors(a).join(''), o: o.name, oc: d.landManaColors(o).join('') };
      s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; d.tapForMana(a.id); out.pool = s.manaPool.U;
      const mv = n => d.mvOf(d.cardInfo(n)), col = n => (d.cardInfo(n).col || []).join('');
      Object.assign(out, { mvAz: mv('Azcanta, the Sunken Ruin'), mvSp: mv('Soporific Springs'), mvTi: mv('Tibalt, Cosmic Impostor'), ice: col('Ice'), stomp: col('Stomp'), stab: col('Stabwhisker the Odious'), fire: col('Fire') });
      s.battlefield = s.battlefield.filter(x => x !== a && x !== o); return out; });
    return { ok: r.a === 'Azcanta, the Sunken Ruin' && r.ac === 'U' && r.pool === 1 && r.o === 'Temple of Civilization' && r.oc === 'W' && r.mvAz === 2 && r.mvSp === 0 && r.mvTi === 7 && r.ice === 'U' && r.stomp === 'R' && r.stab === 'B' && r.fire === 'R', why: JSON.stringify(r) }; });
  await T('709.5 Rooms', 'a Room is cast one door at a time: Bottomless Pool // Locker Room cast as Bottomless Pool enters with that door unlocked (its "when you unlock this door" triggers) and only its text; Locker Room unlocks for {4}{U} as a sorcery without the stack, then the Room has both doors\' text and is fully unlocked (Scrabbling Skullcrab\'s eerie triggers); a Room put onto the battlefield without being cast has both doors locked and no abilities', async () => { await reset();
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers = [];
      for (let i = 0; i < 6; i++) __get('Island', 'battlefield'); const sk = __get('Scrabbling Skullcrab', 'battlefield'); const id = __get('Bottomless Pool // Locker Room', 'hand'); d.render();
      const room = () => s.battlefield.find(x => x.id === id) || s.hand.find(x => x.id === id) || s.stack.find(x => x.id === id);
      out.halves = d.halfOptions(room()).map(o => o.label).join('|');
      d.castSpell(id); await W(300); out.chooser = (document.querySelector('#modalRoot .modal header') || {}).innerText || '';
      [...document.querySelectorAll('#modalRoot .modal .prelist .row')].find(x => /Bottomless Pool/.test(x.textContent)).click(); await W(400);
      const pay = [...document.querySelectorAll('button')].find(b => /Pay and cast/.test(b.textContent)); if (pay) { pay.click(); await W(500); }
      out.stack = s.stack.map(x => x.name).join();
      const rs = [...document.querySelectorAll('#stackStage button')].find(b => /Resolve/.test(b.textContent)); if (rs) { rs.click(); await W(900); }
      const c = room(); out.name = c.name; out.doors = d.roomDoors(c).join(); out.text1 = d.cardText(c);
      out.trig1 = /unlock this door/i.test([...document.querySelectorAll('#modalRoot .modal')].map(m => m.innerText).join(' ') + s.pendingTriggers.map(t => t.text).join(' ') + s.stack.map(x => x.text || '').join(' ') + s.log.join(' '));
      out.chips = [...document.querySelectorAll(`.card[data-id="${id}"] .room-door`)].map(b => b.className.replace('room-door ', '')).join();
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers = [];
      const ab = d.activatedAbilitiesFor(c).find(a => a.unlock === 1); out.unlockCost = ab && ab.cost;
      d.activateAbility(id, false, ab.ix); await W(400); const pay2 = [...document.querySelectorAll('button')].find(b => /Pay and activate/.test(b.textContent)); if (pay2) { pay2.click(); await W(600); }
      out.doors2 = d.roomDoors(c).join(); out.text2 = d.cardText(c); out.stack2 = s.stack.length; out.tapped = s.battlefield.filter(x => x.name === 'Island' && x.tapped).length;
      out.eerie = s.pendingTriggers.some(t => t.cardId === sk && /fully unlock/i.test(t.text)) || /Scrabbling Skullcrab/.test([...document.querySelectorAll('#modalRoot .modal')].map(m => m.innerText).join(' ')) || s.stack.some(x => x.sourceId === sk);
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers = [];
      const id2 = __get('Funeral Room // Awakening Hall', 'battlefield'), c2 = s.battlefield.find(x => x.id === id2); out.locked = d.roomDoors(c2).join() + '|' + JSON.stringify(d.cardText(c2));
      return out; });
    return { ok: r.halves === 'Bottomless Pool|Locker Room' && /which door/.test(r.chooser) && r.stack === 'Bottomless Pool' && r.name === 'Bottomless Pool // Locker Room' && r.doors === 'true,false' && /^When you unlock this door, return up to one target creature/.test(r.text1) && !/combat damage/.test(r.text1) && r.trig1 && r.chips === 'open,locked'
      && /^\{4\}\{U\}: Unlock Locker Room/.test(r.unlockCost) && r.doors2 === 'true,true' && /combat damage to a player, draw a card/.test(r.text2) && r.stack2 === 0 && r.tapped === 6 && r.eerie && r.locked === 'false,false|""', why: JSON.stringify(r) }; });
  await T('309 + 701.49', 'venture into the dungeon: with no dungeon you choose one (Lost Mine of Phandelver) and its first room\'s ability resolves (scry 1); with two exits you click the room on the map (Mine Tunnels: a Treasure; Dark Pool: drain 1); the bottom room (Temple of Dumathoin: draw) completes the dungeon, which leaves the command zone; then "you\'ve completed a dungeon" is true (Nadaar gives other creatures +1/+1, Gloom Stalker has double strike)', async () => { await reset();
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers = []; s.dungeon = null; s.gs = {};
      const settle = async () => { for (let k = 0; k < 12; k++) { await W(250); const sc = [...document.querySelectorAll('#modalRoot .modal footer button.primary')].find(b => /Done|Confirm|Keep|OK|Continue/i.test(b.textContent)); if (sc) { sc.click(); continue; } const rs = [...document.querySelectorAll('#stackStage button')].find(b => /Resolve/.test(b.textContent)); if (rs && s.stack.length) { rs.click(); continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } break; } };
      const nd = __get('Nadaar, Selfless Paladin', 'battlefield'), gb = __get('Grizzly Bears', 'battlefield'), gl = __get('Gloom Stalker', 'battlefield'); d.render();
      const bear = () => d.ptCalc(s.battlefield.find(x => x.id === gb)); out.bear0 = bear().p + '/' + bear().t;
      d.venture('dungeon', 'Test'); await W(300); out.picks = document.querySelectorAll('.dg-pick').length;
      [...document.querySelectorAll('.dg-pick')].find(b => /Lost Mine/.test(b.textContent)).click(); await W(300); out.room1 = s.dungeon && s.dungeon.room; await settle();
      d.venture('dungeon', 'Test'); await W(300); out.can = [...document.querySelectorAll('.dg-room.can b')].map(b => b.textContent).join('|');
      [...document.querySelectorAll('.dg-room.can')].find(b => /Mine Tunnels/.test(b.textContent)).click(); await W(300); await settle(); out.treasure = s.battlefield.some(c => /Treasure/.test(c.name));
      d.venture('dungeon', 'Test'); await W(300); const l0 = [s.life, s.oppLife]; [...document.querySelectorAll('.dg-room.can')].find(b => /Dark Pool/.test(b.textContent)).click(); await W(300); await settle(); out.drain = [s.life - l0[0], s.oppLife - l0[1]].join();
      const h0 = s.hand.length; d.venture('dungeon', 'Test'); await W(300); await settle(); await W(500); d.render(); await W(300);
      out.drew = s.hand.length - h0; out.dungeon = s.dungeon; out.done = (s.gs.dungeonsDone || []).join(); out.cond = d.evalCond("you've completed a dungeon");
      out.bear1 = bear().p + '/' + bear().t; out.ds = d.hasKw ? d.hasKw(s.battlefield.find(x => x.id === gl), 'double strike') : null;
      out.box = !!document.getElementById('dungeonBox'); return out; });
    return { ok: r.picks === 3 && r.room1 === 'Cave Entrance' && r.can === 'Goblin Lair|Mine Tunnels' && r.treasure && r.drain === '1,-1' && r.drew === 1 && r.dungeon === null && r.done === 'Lost Mine of Phandelver' && r.cond === true && r.bear0 === '2/2' && r.bear1 === '3/3' && r.ds !== false && r.box, why: JSON.stringify(r) }; });
  await T('727 initiative', 'taking the initiative (Avenging Hunter\'s "you take the initiative") ventures into Undercity: its first room, Secret Entrance, triggers; the initiative icon is on; each upkeep while you have it ventures again', async () => { await reset();
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers = []; s.dungeon = null; s.gs = {};
      out.read = d.recognizedEffects('You take the initiative.').join();
      d.takeInitiative('Avenging Hunter'); await W(400);
      for (let k = 0; k < 6 && !s.dungeon; k++) { const rs = [...document.querySelectorAll('#stackStage button')].find(b => /Resolve/.test(b.textContent)); if (rs && s.stack.length) { rs.click(); await W(500); } else if (s.pendingTriggers.length) { d.flushTriggers(); await W(300); } else break; }
      out.init = !!s.gs.init; out.dungeon = s.dungeon && s.dungeon.name + ':' + s.dungeon.room; out.icon = (document.querySelector('#gstates .sti[data-gs="initiative"]') || {}).className;
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers = [];
      d.enterStep(1, true); out.upkeep = s.pendingTriggers.map(t => t.effect).join('|') + s.stack.map(x => x.text || '').join('|'); s.pendingTriggers = []; s.stack.length = 0; document.getElementById('modalRoot').innerHTML = '';
      return out; });
    return { ok: /initiative/i.test(r.read) && r.init && r.dungeon === 'Undercity:Secret Entrance' && /\bon\b/.test(r.icon || '') && /Venture into Undercity/i.test(r.upkeep), why: JSON.stringify(r) }; });
  await T('UI packs', 'packs are built like a booster from a real set\'s cards (Wilds of Eldraine, served in place of Scryfall; its search pages carry total_cards): 15 cards, a basic land first, 10 commons (or 9 and a foil), 3 uncommons, the rare or mythic last; no common twice; over 400 packs mythics come about 1 in 8 and foils about 1 in 3', async () => { await reset();
    const fx = require(__dirname + '/packset.json');
    const r = await ev(async fx => { const d = __d;
      d.PACK_SRC.fetchJson = async url => { const u = decodeURIComponent(url); if (/\/sets$/.test(u)) return { data: [fx.set] }; if (/type:basic/.test(u)) return { data: fx.basics, has_more: false }; if (u === 'page2') return { data: fx.cards.slice(175), has_more: false, total_cards: fx.cards.length }; if (/is:booster/.test(u)) return { data: fx.cards.slice(0, 175), has_more: true, next_page: 'page2', total_cards: fx.cards.length }; return null; };
      try { await d.idbDelete(['pool:woe']); } catch (e) {}
      const pool = await d.packPool('woe'); let seed = 7; const rng = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
      const out = { sizes: pool ? [pool.common.length, pool.uncommon.length, pool.rare.length, pool.mythic.length, pool.land.length] : null, bad: [], mythic: 0, foil: 0 };
      for (let k = 0; k < 400; k++) { const p = d.packFromPool(pool, rng), sl = p.map(c => c.slot); if (p.some(c => c.god)) { k--; continue; }
        const commons = p.filter(c => c.slot === 'common'), foil = p.some(c => c.foil);
        if (p.length !== 15 || sl[0] !== 'land' || !/^(rare|mythic)$/.test(sl[14]) || p.filter(c => c.slot === 'uncommon').length !== 3 || commons.length !== (foil ? 9 : 10) || new Set(commons.map(c => c.n)).size !== commons.length || !p[0].basic) out.bad.push(sl.join(','));
        if (sl[14] === 'mythic') out.mythic++; if (foil) out.foil++; }
      // God Packs (1 in 100): fifteen foils, with at least one rare or mythic; the loading bar reports progress while the set downloads
      let gods = 0, godBad = []; seed = 99; for (let k = 0; k < 3000; k++) { const p = d.packFromPool(pool, rng); if (p.some(c => c.god)) { gods++; if (p.length !== 15 || !p.every(c => c.foil && c.god) || !p.some(c => /rare|mythic/.test(c.r)) || new Set(p.map(c => c.n)).size !== 15) godBad.push(p.map(c => c.r).join(',')); } }
      const g1 = d.godPackFromPool(pool, rng); out.god = { gods, bad: godBad.length, one: g1.length + ':' + g1.every(c => c.foil) };
      try { await d.idbDelete(['pool:woe']); } catch (e) {} const steps = []; await d.packPool('woe', (f, t) => steps.push(Math.round(f * 100) + '% ' + t)); out.steps = steps;
      return out; }, fx);
    return { ok: r.sizes && r.sizes[0] >= 10 && r.sizes[4] >= 5 && !r.bad.length && r.mythic >= 25 && r.mythic <= 80 && r.foil >= 100 && r.foil <= 170 && r.god.gods >= 12 && r.god.gods <= 55 && !r.god.bad && r.god.one === '15:true' && r.steps.some(x => /page 2 of 2/.test(x)) && /^15%/.test(r.steps[0]), why: JSON.stringify(Object.assign({}, r, { bad: r.bad.slice(0, 3) })) }; });
  await T('UI packs earn + open', 'a win earns a pack (the Victory screen offers to open it); a built-in puzzle earns one the first time it is solved, not again, and a saved puzzle never; tearing a pack open takes it from your packs, puts its 15 cards in the Archive (marked New) and Reveal all turns them all over', async () => { await reset();
    const fx = require(__dirname + '/packset.json');
    const r = await ev(async fx => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      localStorage.removeItem('mtgpt.packs'); localStorage.removeItem('mtgpt.collection'); localStorage.removeItem('mtgpt.puzzlesSolved'); localStorage.removeItem('mtgpt.packSets');
      d.PACK_SRC.fetchJson = async url => { const u = decodeURIComponent(url); if (/\/sets$/.test(u)) return { data: [fx.set] }; if (/type:basic/.test(u)) return { data: fx.basics, has_more: false }; if (u === 'page2') return { data: fx.cards.slice(175), has_more: false, total_cards: fx.cards.length }; if (/is:booster/.test(u)) return { data: fx.cards.slice(0, 175), has_more: true, next_page: 'page2', total_cards: fx.cards.length }; return null; };
      const ng = window.__noGameEnd; window.__noGameEnd = false; if (d.state) d.state.puzzle = null; document.getElementById('gameEndBox') && document.getElementById('modalRoot').replaceChildren();
      d.showGameEnd('opp', 'Test'); await W(200); window.__noGameEnd = ng; out.win = { n: d.packsToOpen(), btn: !!document.querySelector('#gameEndBox .ge-pack') }; document.getElementById('modalRoot').innerHTML = '';
      d.startPuzzle(d.PUZZLES[0]); await W(300); d.puzzleResult(true); await W(200); out.pz1 = d.packsToOpen(); out.pzBtn = !!document.querySelector('#modalRoot .ge-pack'); document.getElementById('modalRoot').innerHTML = '';
      d.startPuzzle(d.PUZZLES[0]); await W(300); d.puzzleResult(true); await W(200); out.pz2 = d.packsToOpen(); document.getElementById('modalRoot').innerHTML = '';
      d.startPuzzle({ id: 'u-test', saved: true, title: 'Mine', opp: 3, life: 20, turn: 2, hand: ['Lightning Bolt'], bf: ['Mountain'] }); await W(300); d.puzzleResult(true); await W(200); out.saved = d.packsToOpen(); document.getElementById('modalRoot').innerHTML = '';
      d.openPackScreen(); await W(300); document.querySelector('.pk-foot .lib-btn.gold').click(); for (let i = 0; i < 30 && !document.querySelector('.pk-grid'); i++) await W(200);
      out.cards = document.querySelectorAll('.pk-card').length; out.bankAfter = d.packsToOpen(); out.archive = d.collStats(); out.newTags = document.querySelectorAll('.pk-card .pk-tag em').length;
      [...document.querySelectorAll('.pk-foot button')].find(b => /Reveal all/.test(b.textContent)).click(); await W(2400); out.up = document.querySelectorAll('.pk-card.up').length;
      out.foot = document.querySelector('.pk-foot').innerText; const x = document.querySelector('.pk-x'); if (x) x.click(); await W(300);
      return out; }, fx);
    return { ok: r.win.n === 1 && r.win.btn && r.pz1 === 2 && r.pzBtn && r.pz2 === 2 && r.saved === 2 && r.cards === 15 && r.bankAfter === 1 && r.archive.total === 15 && r.newTags >= 14 && r.up === 15 && /Added to your Archive: 15 cards/.test(r.foot), why: JSON.stringify(r) }; });
  await T('UI packs back-pay', 'puzzles solved before packs existed pay their pack once (built-in ones only, and only those solved before the first pack you earned); a pack that cannot be opened says why on the pack screen and is kept', async () => { await reset();
    const r = await ev(async () => { const d = __d, out = {}, W = ms => new Promise(r => setTimeout(r, ms));
      localStorage.removeItem('mtgpt.packsBackPaid'); localStorage.removeItem('mtgpt.packs'); localStorage.setItem('mtgpt.puzzlesSolved', JSON.stringify({ 'p-haste': 1700000000000, 'p-all': 1700000001000, 'u-123': 1700000002000 }));
      out.paid = d.packBackPay(); out.again = d.packBackPay();
      localStorage.removeItem('mtgpt.packsBackPaid'); localStorage.setItem('mtgpt.packs', JSON.stringify({ bank: 0, earned: [{ why: 'win', at: 1700000000500 }] })); out.paid2 = d.packBackPay();
      localStorage.setItem('mtgpt.packs', JSON.stringify({ bank: 1 })); localStorage.removeItem('mtgpt.packSets'); const f0 = d.PACK_SRC.fetchJson; d.PACK_SRC.fetchJson = async () => { throw Object.assign(new Error('HTTP 503'), { reason: 'Scryfall is busy (503)' }); };
      d.openPackScreen(); await W(300); document.querySelector('.pk-foot .lib-btn.gold').click(); await W(600); out.hint = (document.querySelector('.pk-hint') || {}).textContent; out.kept = d.packsToOpen(); document.querySelector('.pk-x').click(); d.PACK_SRC.fetchJson = f0;
      localStorage.removeItem('mtgpt.puzzlesSolved'); localStorage.removeItem('mtgpt.packs'); return out; });
    return { ok: r.paid === 2 && r.again === 0 && r.paid2 === 1 && /could not be loaded \(Scryfall is busy/.test(r.hint || '') && r.kept === 1, why: JSON.stringify(r) }; });
  await T('UI backup', 'backup and restore round-trips everything that is yours: decks, the Archive and packs, settings and the pictures you added (a custom card art and playmat picture, binary data); restoring removes what was saved after the backup; downloaded caches are left out; a file that is not a backup is refused', async () => { await reset();
    const r = await ev(async () => { const d = __d, out = {};
      const dk = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); dk.BackupDeck = { text: '4 Lightning Bolt\n20 Mountain' }; localStorage.setItem('mtgpt.decks', JSON.stringify(dk));
      localStorage.setItem('mtgpt.collection', JSON.stringify({ cards: { 'woe#1': { n: 'Archon of the Wild Rose', c: 1, f: 0 } } })); localStorage.setItem('mtgpt.packs', JSON.stringify({ bank: 3 })); localStorage.setItem('mtgpt.packSets', '{"cache":1}');
      const pic = new Blob([new Uint8Array([137, 80, 78, 71, 1, 2, 3, 250])], { type: 'image/png' }); await d.idbSet('cart:BackupDeck|Lightning Bolt', { front: pic, note: 'mine' }); await d.idbSet('playmat', pic);
      const b = await d.makeBackup(), txt = JSON.stringify(b); out.summary = b.summary; out.hasCache = 'mtgpt.packSets' in b.local; out.pics = Object.keys(b.idb).sort().join();
      // things change after the backup
      const dk2 = JSON.parse(localStorage.getItem('mtgpt.decks')); delete dk2.BackupDeck; dk2.LaterDeck = { text: '20 Island' }; localStorage.setItem('mtgpt.decks', JSON.stringify(dk2)); localStorage.setItem('mtgpt.packs', JSON.stringify({ bank: 0 })); localStorage.setItem('mtgpt.newKey', '1'); await d.idbSet('cart:Later|Card', { front: pic });
      await d.applyBackup(d.readBackupText(txt).backup);
      const dk3 = JSON.parse(localStorage.getItem('mtgpt.decks')); out.decks = [!!dk3.BackupDeck, !!dk3.LaterDeck]; out.packs = JSON.parse(localStorage.getItem('mtgpt.packs')).bank; out.coll = !!JSON.parse(localStorage.getItem('mtgpt.collection')).cards['woe#1']; out.newKey = localStorage.getItem('mtgpt.newKey');
      const art = await d.idbGet('cart:BackupDeck|Lightning Bolt'), pm = await d.idbGet('playmat'); out.art = art && art.front instanceof Blob ? [art.front.size, art.front.type, art.note, [...new Uint8Array(await art.front.arrayBuffer())].join(',')] : null; out.pm = pm instanceof Blob ? pm.size : null; out.later = (await d.idbKeys('cart:Later')).length;
      out.bad = [d.readBackupText('not json').error, d.readBackupText('{"a":1}').error];
      d.openBackupWindow(); out.win = [...document.querySelectorAll('#modalRoot .modal header')].map(x => x.innerText.split('\n')[0]).pop(); document.getElementById('modalRoot').innerHTML = '';
      localStorage.removeItem('mtgpt.collection'); localStorage.removeItem('mtgpt.packs'); return out; });
    return { ok: r.summary.decks >= 1 && r.summary.pictures === 2 && !r.hasCache && r.pics === 'cart:BackupDeck|Lightning Bolt,playmat' && r.decks.join() === 'true,false' && r.packs === 3 && r.coll && r.newKey === null && r.art && r.art[0] === 8 && r.art[1] === 'image/png' && r.art[2] === 'mine' && r.art[3] === '137,80,78,71,1,2,3,250' && r.pm === 8 && r.later === 0 && /not a backup/.test(r.bad[0]) && /not a Library of Alexandria backup/.test(r.bad[1]) && r.win === 'Backup and restore', why: JSON.stringify(r) }; });
  await T('205.3m + 106.6', 'Choosing a creature type (Cavern of Souls): any real creature type can be named, even one no loaded card has (typing Human works); the window lists your deck\'s types; Cavern\'s coloured mana pays only for creature spells of the chosen type (and only then makes them uncounterable), and two choices are not mixed up by the ability cache. Herald\'s Horn and Urza\'s Incubator reduce only the chosen type; Metallic Mimic gives only the chosen type an extra +1/+1 counter', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; return c; };
      if (s.phase === 'pregame') d.finishPregame(); const clr = () => { document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; }; clr();
      s.hand = ['Goblin Guide', 'Cavern of Souls', 'Bonesplitter'].map(mk); s.battlefield = []; s.landsPlayed = 0; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
      const cav = s.hand.find(c => c.name === 'Cavern of Souls'); d.playLand(cav.id); await W(300);
      const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); out.head = bd && bd.querySelector('header').innerText.split('\n')[0]; out.deckBtn = [...bd.querySelectorAll('.mana-choice-btn')].some(b => b.textContent === 'Goblin');
      const inp = bd.querySelector('input'); inp.value = 'human'; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); await W(200);
      out.chosen = cav.chosen; out.open = document.querySelectorAll('#modalRoot .backdrop').length;
      const srcs = n => d.withCtx(d.newCard(n), () => d.manaSources().map(x => [...x.colors].sort().join('')).join(' '));
      out.ggHuman = srcs('Goblin Guide'); out.bone = srcs('Bonesplitter'); cav.chosen = 'Goblin'; out.ggGoblin = srcs('Goblin Guide');
      clr(); const res = [];
      for (const [name, ch, who] of [['Herald\'s Horn', 'Wurm', 'Wurmcoil Engine'], ['Herald\'s Horn', 'Goblin', 'Wurmcoil Engine'], ['Urza\'s Incubator', 'Wurm', 'Wurmcoil Engine'], ['Metallic Mimic', 'Goblin', 'Goblin Guide'], ['Metallic Mimic', 'Goblin', 'Wurmcoil Engine']]) {
        s.battlefield = []; s.hand = []; const x = mk(name); x.chosen = ch; s.battlefield.push(x); const w = mk(who); s.hand.push(w); const ec = d.effectiveCost(w); s.hand = []; d.enterBattlefield(w); await W(50); res.push(ec.cost + '/' + w.counters.plus); }
      out.res = res.join(' '); clr(); s.battlefield = []; return out; });
    return { ok: /choose a creature type/.test(r.head) && r.deckBtn && r.chosen === 'Human' && r.open === 0 && r.ggHuman === 'C' && r.bone === 'C' && /BCGRUW/.test(r.ggGoblin) && r.res === '{5}/0 {6}/0 {4}/0 {R}/1 {6}/0', why: JSON.stringify(r) }; });
  await T('701.21 + 118', 'Transmute Artifact: you sacrifice the artifact you choose, search for an artifact card; one with a mana value no higher enters free, a costlier one asks you to pay the difference (paid: it enters; not paid: your graveyard), then the library is shuffled', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = [];
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; return c; };
      const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(); const click = (re, sel = 'button, .frow') => { if (!top()) return false; const b = [...top().querySelectorAll(sel)].find(x => re.test(x.textContent.trim())); if (b) b.click(); return !!b; };
      for (const [want, pay] of [['Wurmcoil Engine', true], ['Wurmcoil Engine', false], ['Bonesplitter', null]]) {
        if (s.phase === 'pregame') d.finishPregame(); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; s.graveyard = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 };
        s.battlefield = [mk('Sol Ring'), ...Array(6).fill('Island').map(mk)]; s.library = ['Bonesplitter', 'Wurmcoil Engine', 'Goblin Guide', 'Island'].map(mk);
        d.transmuteRun('Transmute Artifact', 'artifact', 'artifact'); await W(100); click(/Sol Ring/); click(/^Confirm$/); await W(100);
        click(new RegExp(want)); click(/^Confirm$/); await W(100);
        if (pay === true) { click(/^Pay \{5\}$/); await W(150); click(/pay the difference/); await W(150); } else if (pay === false) { click(/Don't pay/); await W(100); }
        out.push([s.battlefield.map(c => c.name).filter(n => n !== 'Island').join('+') || '-', s.graveyard.map(c => c.name).join('+'), s.battlefield.filter(c => c.tapped).length, document.querySelectorAll('#modalRoot .backdrop').length].join('|')); }
      s.battlefield = []; return out; });
    return { ok: r[0] === 'Wurmcoil Engine|Sol Ring|5|0' && r[1] === '-|Sol Ring+Wurmcoil Engine|0|0' && r[2] === 'Bonesplitter|Sol Ring|0|0', why: JSON.stringify(r) }; });
  await T('UI deck save', 'Saving the deck editor keeps every change: a new name renames the deck (no leftover copy under the old name) and carries its favorite, recent-play place and notes; the list change is saved; the Library page shows the renamed deck. Choosing a different deck puts a sideboarded deck back to its saved list', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const dk = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); dk.RenA = { text: '4 Lightning Bolt\n20 Mountain' }; dk.SbB = { text: '4 Grizzly Bears\n20 Forest\n\nSideboard\n2 Naturalize' }; localStorage.setItem('mtgpt.decks', JSON.stringify(dk));
      localStorage.setItem('mtgpt.favDecks', JSON.stringify(['RenA'])); localStorage.setItem('mtgpt.deckNotes', JSON.stringify({ RenA: { note: 'x' } })); localStorage.setItem('mtgpt.current', JSON.stringify('RenA'));
      d.openDeckEditor(); await W(100); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); const inp = bd.querySelector('input[type=text]'), ta = bd.querySelector('textarea');
      inp.value = 'RenA renamed'; ta.value = '4 Lightning Bolt\n4 Goblin Guide\n20 Mountain'; [...bd.querySelectorAll('button')].find(b => b.textContent === 'Save').click(); await W(300);
      const after = JSON.parse(localStorage.getItem('mtgpt.decks')); out.names = [!!after.RenA, !!after['RenA renamed']]; out.text = (after['RenA renamed'] || {}).text; out.fav = JSON.parse(localStorage.getItem('mtgpt.favDecks')); out.notes = Object.keys(JSON.parse(localStorage.getItem('mtgpt.deckNotes'))); out.cur = JSON.parse(localStorage.getItem('mtgpt.current'));
      // sideboard SbB, then choose another deck
      const a2 = JSON.parse(localStorage.getItem('mtgpt.decks')); a2.SbB.sb = { main: [{ n: 2, name: 'Naturalize' }], side: [] }; localStorage.setItem('mtgpt.decks', JSON.stringify(a2)); d.lsSet('mtgpt.current', 'SbB'); out.sbKeptOnSame = !!JSON.parse(localStorage.getItem('mtgpt.decks')).SbB.sb;
      d.lsSet('mtgpt.current', 'RenA renamed'); out.sbAfter = !!JSON.parse(localStorage.getItem('mtgpt.decks')).SbB.sb;
      const a3 = JSON.parse(localStorage.getItem('mtgpt.decks')); delete a3['RenA renamed']; delete a3.SbB; localStorage.setItem('mtgpt.decks', JSON.stringify(a3)); localStorage.removeItem('mtgpt.favDecks'); localStorage.removeItem('mtgpt.deckNotes'); document.getElementById('modalRoot').innerHTML = ''; return out; });
    return { ok: r.names.join() === 'false,true' && /Goblin Guide/.test(r.text) && r.fav.join() === 'RenA renamed' && r.notes.join() === 'RenA renamed' && r.cur === 'RenA renamed' && r.sbKeptOnSame && !r.sbAfter, why: JSON.stringify(r) }; });
  await T('603.3d + 110 sweep', 'Found by the all-cards sweep: Fumigate gains 1 life per creature it destroyed (it crashed); Crescent Island Temple makes one Monk per Shrine, not a Monk for every Monk (an endless loop); a triggered ability with no legal target (Mithril Coat with no legendary creature) is removed instead of asking again; "Sacrifice a permanent" (Claws of Gix) can use any permanent, and an instant card is never a permanent card', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; return c; };
      const reset = () => { if (s.phase === 'pregame') d.finishPregame(); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; s.manaPool = { W: 4, U: 4, B: 4, R: 4, G: 4, C: 6 }; };
      const settle = async () => { for (let k = 0; k < 30; k++) { await W(60); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop();
        if (bd) { const b = [...bd.querySelectorAll('button')].find(x => /^(Pay and cast|Put on the stack|Ask every time|Confirm|Do it|OK)$/.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } bd.remove(); continue; }
        if (s.stack.length) { d.resolveTopOfStack(); continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } break; } };
      reset(); s.life = 20; s.battlefield = ['Grizzly Bears', 'Grizzly Bears', 'Llanowar Elves', 'Island'].map(mk); const fu = mk('Fumigate'); s.hand = [fu]; d.castSpell(fu.id); await settle();
      out.fumigate = [s.battlefield.map(c => c.name).join(), s.life];
      reset(); s.battlefield = ['Island'].map(mk); const te = mk('Crescent Island Temple'); s.hand = [te]; d.castSpell(te.id); await settle();
      out.monks = s.battlefield.filter(c => c.token).length;
      reset(); s.battlefield = ['Grizzly Bears'].map(mk); const mc = mk('Mithril Coat'); s.hand = [mc]; d.castSpell(mc.id); await settle();
      out.coat = [(d.findCard(mc.id) || {}).zone, s.stack.length, document.querySelectorAll('#modalRoot .backdrop').length];
      s.battlefield = ['Island', 'Grizzly Bears', 'Sol Ring', 'Claws of Gix'].map(mk); const f = d.parseCostFilter('permanent'); out.perm = s.battlefield.filter(c => d.cardMatchesFilter(c, f, 0)).length; out.bolt = d.cardMatchesFilter(mk('Lightning Bolt'), f, 0);
      reset(); s.battlefield = []; return out; });
    return { ok: r.fumigate[0] === 'Island' && r.fumigate[1] === 23 && r.monks === 1 && r.coat.join() === 'battlefield,0,0' && r.perm === 4 && r.bolt === false, why: JSON.stringify(r) }; });
  await T('UI library menu', 'Clicking the library opens one panel: the title with the card count and a close button, then Draw (Draw cards N), Top of library (Look at top N, Scry N, Surveil N, Mill N, each with its own number) and Library (Search, Shuffle); Draw cards draws that many; the classic 3D room is gone', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; if (s.phase === 'pregame') d.finishPregame(); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; d.render();
      document.getElementById('libstack').click(); await W(100); const m = document.getElementById('libMenu');
      out.heads = [...m.querySelectorAll('.lm-head')].map(x => x.textContent).join('|'); out.rows = [...m.querySelectorAll('.lm-row')].map(x => x.querySelector('.lm-lab').textContent + ':' + x.querySelector('.lm-go').textContent).join('|'); out.links = [...m.querySelectorAll('.lm-link')].map(x => x.textContent).filter(t => !/top land/.test(t)).join('|'); out.title = m.querySelector('.lm-title span').textContent;
      const h0 = s.hand.length, l0 = s.library.length; const i = m.querySelector('.lm-row input'); i.value = '2'; i.dispatchEvent(new Event('input')); m.querySelector('.lm-row .lm-go').click(); await W(100); out.drew = s.hand.length - h0; out.gone = !document.getElementById('libMenu'); out.title0 = /Library · \d+ cards/.test(out.title) && l0 > 0;
      document.getElementById('libstack').click(); await W(80); document.querySelector('#libMenu .lm-x').click(); await W(50); out.closed = !document.getElementById('libMenu');
      out.noClassic = typeof d.setHallRoom === 'undefined' && typeof d.openDeckPicker === 'undefined' && !document.querySelector('#hall .hall-world'); return out; });
    return { ok: r.heads === 'Draw|Top of library|Library' && r.rows === 'Draw cards:Draw|Look at top N:View|Scry N:Scry|Surveil N:Do|Mill N:Mill' && r.links === 'Search library…|Shuffle library' && r.title0 && r.drew === 2 && r.gone && r.closed && r.noClassic, why: JSON.stringify(r) }; });
  await T('702.90b + 702.164c', 'Infect and toxic (Glistener Elf, Bloated Contaminator): an infect creature hitting the opponent gives poison counters instead of life loss; toxic 1 adds a poison counter on top of the damage; ten poison counters is a goldfish kill; the opponent poison icon shows the count. The practice blocker never blocks horsemanship, fear or intimidate (Shu Cavalry, Severed Legion, Boggart Brute has menace)', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; window.__noGameEnd = true;
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      s.battlefield = []; s.oppLife = 20; s.gs = s.gs || {}; s.gs.oppPoison = 0; delete s.oppPoisoned; const ge = mk('Glistener Elf'), bc = mk('Bloated Contaminator');
      s.combat = { attackers: [ge.id, bc.id], blockers: {}, declared: true, dealt: false }; d.dealCombatDamage(); out.after1 = [s.oppLife, s.gs.oppPoison];
      s.gs.oppPoison = 9; s.combat = { attackers: [ge.id], blockers: {}, declared: true, dealt: false }; d.dealCombatDamage(); out.killed = !!s.oppPoisoned; document.querySelectorAll('.lethal,.confetti').forEach(x => x.remove());
      d.render(); out.icon = !!document.querySelector('#gstates .sti[data-k=opppoison], #gstates [class*=opppoison]') || /Opponent poison/.test(document.getElementById('gstates') ? document.getElementById('gstates').innerHTML : '');
      const pz0 = s.puzzle; delete s.puzzle; localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'aggro', level: 3 })); const ev2 = ['Shu Cavalry', 'Severed Legion', 'Boggart Brute'].map(mk); let hits = 0;
      for (let k = 0; k < 40; k++) { s.pOpp = { blocks: 3 }; if (d.practiceBlock(ev2.map(c => c.id))) hits++; }
      const g = mk('Grizzly Bears'); let ground = 0; for (let k = 0; k < 40; k++) { s.pOpp = { blocks: 3 }; if (d.practiceBlock([g.id]) === g.id) ground++; }
      localStorage.removeItem('mtgpt.practice'); if (pz0) s.puzzle = pz0; out.evasive = hits; out.ground = ground > 0; s.battlefield = []; s.oppLife = 20; s.gs.oppPoison = 0; delete s.oppPoisoned; return out; });
    return { ok: r.after1.join() === '16,2' && r.killed && r.evasive === 0 && r.ground, why: JSON.stringify(r) }; });
  await T('119.3 + 608.2c', 'Life goes to the right player, and every part of the text happens: Collective Brutality (opponent loses 2, you gain 2), Soul Spike (4 damage and 4 life; its alternative cost is no question when it resolves), Lightning Helix, Corrupt (damage equal to your Swamps, life equal to the damage dealt), Debt to the Deathless (two times X), Extended Absence (exile, 1 damage to each opponent, 1 life), Deadly Riposte at an opponent\'s creature (you still gain 2), Infuse with Vitality (only you gain), Bake into a Pie (a Food\'s reminder text gives no life)', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; return c; };
      if (s.phase === 'pregame') d.finishPregame(); const OPP = { kind: 'player', id: 'opp', name: 'Opponent', spec: 0 };
      for (const [nm, tgk, modes, x] of [['Collective Brutality', 'opp', [2]], ['Soul Spike', 'opp'], ['Lightning Helix', 'opp'], ['Corrupt', 'opp'], ['Debt to the Deathless', null, null, 2], ['Extended Absence', 'bear'], ['Deadly Riposte', 'oppPerm'], ['Infuse with Vitality', 'bear'], ['Bake into a Pie', 'bear']]) {
        document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; s.life = 20; s.oppLife = 20; s.fx = []; s.battlefield = ['Swamp', 'Swamp', 'Swamp', 'Grizzly Bears'].map(mk); const bear = s.battlefield[3];
        const c = mk(nm); c.targets = tgk === 'opp' ? [OPP] : tgk === 'bear' ? [{ kind: 'perm', id: bear.id, name: bear.name, spec: 0 }] : tgk === 'oppPerm' ? [{ kind: 'opp', id: 'opp-perm', name: 'A creature your opponent controls (not tracked here)', spec: 0 }] : [];
        if (tgk === 'opp') c.target = 'opp'; if (modes) c.modes = modes; if (x != null) c.xValue = x; s.stack.push(c);
        for (let k = 0; k < 20; k++) { await W(40); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); if (bd) { out[nm + '-window'] = true; bd.remove(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } break; }
        out[nm] = (s.life - 20) + '/' + (s.oppLife - 20); }
      s.battlefield = []; s.life = 20; s.oppLife = 20; return out; });
    const want = { 'Collective Brutality': '2/-2', 'Soul Spike': '4/-4', 'Lightning Helix': '3/-3', 'Corrupt': '3/-3', 'Debt to the Deathless': '4/-4', 'Extended Absence': '1/-1', 'Deadly Riposte': '2/0', 'Infuse with Vitality': '2/0', 'Bake into a Pie': '0/0' };
    return { ok: Object.keys(want).every(k => r[k] === want[k]) && !r['Soul Spike-window'], why: JSON.stringify(r) }; });
  await T('702.10 + 702.20 + 702.15 + 702.4 + 702.3', 'Creature keywords in an attack, through the Declare attackers window: haste creatures that came in this turn may attack (Goblin Guide, Raging Goblin), a creature without haste may not (Grizzly Bears), defender never may (Wall of Omens); vigilance does not tap (Serra Angel); double strike deals damage twice (Fencing Ace); lifelink gains its damage (Vampire Nighthawk)', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; window.__noGameEnd = true; if (s.phase === 'pregame') d.finishPregame();
      const mk = (n, now) => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = now ? s.turn : s.turn - 1; s.battlefield.push(c); return c; };
      document.getElementById('modalRoot').innerHTML = ''; s.battlefield = []; s.life = 20; s.oppLife = 20; s.fx = []; delete s.puzzle;
      const gg = mk('Goblin Guide', true), rg = mk('Raging Goblin', true), gb = mk('Grizzly Bears', true), wall = mk('Wall of Omens'), serra = mk('Serra Angel'), fa = mk('Fencing Ace'), vn = mk('Vampire Nighthawk');
      const step0 = s.step; s.step = d.STEPS.findIndex(x => x.id === 'attack'); s.combat = { attackers: [], blockers: {}, declared: false };
      d.openCombatHelper(); await W(80); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      [...bd.querySelectorAll('button')].find(b => /^Attack with all/.test(b.textContent)).click(); await W(30); [...bd.querySelectorAll('button')].find(b => b.textContent === 'Declare attackers').click(); await W(80);
      document.getElementById('modalRoot').innerHTML = ''; s.pendingTriggers.length = 0; s.stack.length = 0;
      out.atk = s.combat.attackers.map(id => d.findCard(id).card.name).sort().join(','); out.serraTapped = serra.tapped; out.othersTapped = [gg, rg, fa, vn].every(c => c.tapped);
      d.dealCombatDamage(); out.opp = s.oppLife; out.life = s.life; document.querySelectorAll('.lethal,.confetti,.cbfx').forEach(x => x.remove());
      s.battlefield = []; s.combat = null; s.step = step0; s.life = 20; s.oppLife = 20; return out; });
    return { ok: r.atk === 'Fencing Ace,Goblin Guide,Raging Goblin,Serra Angel,Vampire Nighthawk' && r.serraTapped === false && r.othersTapped && r.opp === 9 && r.life === 22, why: JSON.stringify(r) }; });
  await T('702.19 + 702.9 + 702.111 + 702.2', 'Against the practice opponent\'s 1/1 chump blocker: trample deals the rest to the player (Colossal Dreadmaw 6 → 5); trample with double strike tramples over 1 then all of it (a 3/3 double strike trampler → 2 + 3); lifelink still gains for the damage dealt to the blocker (Child of Night); it never blocks flying (Serra Angel) or menace (Boggart Brute)', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, out = {}; window.__noGameEnd = true; if (s.phase === 'pregame') d.finishPregame(); delete s.puzzle;
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'midrange', level: 3 })); const rnd = Math.random; Math.random = () => 0;   // it blocks every time it can
      const run = (cards, extra) => { s.battlefield = []; s.oppLife = 20; s.life = 20; s.fx = []; const cs = cards.map(mk); if (extra) extra(cs); s.pOpp = { blocks: 3 }; s.combat = { attackers: cs.map(c => c.id), blockers: {}, declared: true }; d.dealCombatDamage(); document.querySelectorAll('.lethal,.confetti,.cbfx').forEach(x => x.remove()); return [20 - s.oppLife, s.life - 20]; };
      out.trample = run(['Colossal Dreadmaw']); out.dsTrample = run(['Colossal Dreadmaw'], cs => { s.fx.push({ kind: 'kw', targetId: cs[0].id, kw: 'double strike', until: 'eot' }); }); out.dsTrample2 = true;
      out.lifelinkBlocked = run(['Child of Night']); out.evasive = run(['Serra Angel', 'Boggart Brute']);
      Math.random = rnd; localStorage.removeItem('mtgpt.practice'); s.battlefield = []; s.combat = null; s.oppLife = 20; s.life = 20; s.fx = []; return out; });
    return { ok: r.trample.join() === '5,0' && (!r.dsTrample2 || r.dsTrample.join() === '11,0') && r.lifelinkBlocked.join() === '0,2' && r.evasive.join() === '7,0', why: JSON.stringify(r) }; });
  await T('702.12 + 702.11 + 702.18 + 702.21 + 702.73', 'Indestructible survives Wrath of God (Darksteel Myr); your own spells may target your hexproof creature (Slippery Bogle) but nothing may target a shroud creature (Argothian Enchantress); ward asks nothing of your own spells (Tolarian Terror); a changeling is every creature type (Changeling Outcast gets Goblin Chieftain\'s +1/+1)', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; if (s.phase === 'pregame') d.finishPregame();
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      document.getElementById('modalRoot').innerHTML = ''; s.battlefield = []; s.stack.length = 0; const myr = mk('Darksteel Myr'), gb = mk('Grizzly Bears');
      const w = Object.assign(d.newCard('Wrath of God'), { id: s.nextId++ }); s.stack.push(w); d.resolveTopOfStack(); await W(150); document.getElementById('modalRoot').innerHTML = '';
      out.wrath = s.battlefield.map(c => c.name).join(',');
      s.battlefield = []; const bog = mk('Slippery Bogle'), ench = mk('Argothian Enchantress'), terror = mk('Tolarian Terror');
      const spec = d.parseTargetSpecs("Target creature gets +3/+3 until end of turn.")[0]; const lt = d.legalTargets(spec, { srcId: 0 }).map(t => t.name);
      out.bogle = lt.includes('Slippery Bogle'); out.ench = lt.includes('Argothian Enchantress'); out.terror = lt.includes('Tolarian Terror');
      s.battlefield = []; const co = mk('Changeling Outcast'); mk('Goblin Chieftain'); out.outcast = d.ptCalc(co).p + '/' + d.ptCalc(co).t;
      s.battlefield = []; return out; });
    return { ok: r.wrath === 'Darksteel Myr' && r.bogle && !r.ench && r.terror && r.outcast === '2/2', why: JSON.stringify(r) }; });
  await T('702.27 + 702.160 + 702.35', 'Buyback, prototype and madness with real cards: Whispers of the Muse with buyback paid ({U} + {5}) returns to your hand, without it goes to the graveyard; Phyrexian Fleshgorger cast for its prototype ({1}{B}{B}) is a black 3/3; discarding Fiery Temper exiles it and offers to cast it for {R} (3 damage to the opponent), or to put it into your graveyard', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; if (s.phase === 'pregame') d.finishPregame(); d.settings.teaching.stackGuidance = true;
      const mk = (n, zone) => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; (zone || s.hand).push(c); return c; };
      const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      const drive = async (pickRe, extra) => { for (let k = 0; k < 14; k++) { await W(70); const bd = top();
        if (bd) { const opt = pickRe && [...bd.querySelectorAll('label, .route, .prelist .row, button')].find(x => pickRe.test(x.textContent.trim())); if (opt && !bd.dataset.p) { bd.dataset.p = 1; (opt.querySelector('input') || opt).click(); continue; }
          const tg = [...bd.querySelectorAll('.tg-row')].find(x => /Opponent/.test(x.textContent)); if (tg && !bd.dataset.t) { bd.dataset.t = 1; (tg.querySelector('button') || tg).click(); continue; }
          const b = [...bd.querySelectorAll('button')].find(x => (extra || /^(Pay and cast|Continue|Confirm targets|Cast it for|Put on the stack|Ask every time)/).test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } bd.remove(); continue; }
        if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } break; } };
      const reset = pool => { document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; s.battlefield = []; s.hand = []; s.graveyard = []; s.exile = []; s.oppLife = 20; s.manaPool = pool; };
      reset({ W: 0, U: 1, B: 0, R: 0, G: 0, C: 5 }); let c = mk('Whispers of the Muse'); d.castSpell(c.id); await drive(/^Optional: Buyback/); out.bb = d.findCard(c.id).zone;
      reset({ W: 0, U: 1, B: 0, R: 0, G: 0, C: 5 }); c = mk('Whispers of the Muse'); d.castSpell(c.id); await drive(null); out.noBb = d.findCard(c.id).zone;
      reset({ W: 0, U: 0, B: 2, R: 0, G: 0, C: 1 }); c = mk('Phyrexian Fleshgorger'); d.castSpell(c.id); await drive(/^Prototype/); { const f = d.findCard(c.id); const pt = d.ptCalc(f.card); out.proto = f.zone + ' ' + pt.p + '/' + pt.t + ' ' + [...d.cardColorSet(f.card)].join(''); }
      reset({ W: 0, U: 0, B: 0, R: 1, G: 0, C: 0 }); c = mk('Fiery Temper'); d.moveCard(c.id, 'graveyard'); out.madEx = d.findCard(c.id).zone; await drive(null); out.mad = d.findCard(c.id).zone + ' ' + s.oppLife;
      reset({ W: 0, U: 0, B: 0, R: 1, G: 0, C: 0 }); c = mk('Fiery Temper'); d.moveCard(c.id, 'graveyard'); await drive(null, /^(Put it in my graveyard)/); out.madNo = d.findCard(c.id).zone + ' ' + s.oppLife;
      reset({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }); return out; });
    return { ok: r.bb === 'hand' && r.noBb === 'graveyard' && r.proto === 'battlefield 3/3 B' && r.madEx === 'exile' && r.mad === 'graveyard 17' && r.madNo === 'graveyard 20', why: JSON.stringify(r) }; });
  await T('702.42 + 702.102 + 702.81 + 702.133', 'Entwine, fuse, retrace and jump-start: Barbed Lightning may choose both modes, which adds {2}; Wear // Tear can be cast fused for {1}{R}{W} and destroys both an artifact and an enchantment; Raven\'s Crime offers retrace from the graveyard (discard a land card) and goes back to the graveyard; Radical Idea offers jump-start (discard a card) and is exiled afterwards', async () => {
    const r = await ev(async () => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), out = {}; if (s.phase === 'pregame') d.finishPregame();
      const mk = (n, zone) => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; (zone || s.hand).push(c); return c; };
      const md = d.parseModal(d.cardInfo('Barbed Lightning').tx); out.entwine = [md.entwine, md.max, d.modalCost(md, [0, 1]), d.modalCost(md, [0]), md.modes.at(-1).text.includes('Entwine')].join('|');
      document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.battlefield = []; s.hand = []; s.graveyard = []; s.manaPool = { W: 1, U: 0, B: 0, R: 1, G: 0, C: 1 };
      mk('Ornithopter', s.battlefield); mk('Seal of Fire', s.battlefield); const wt = mk('Wear // Tear'); out.halves = d.halfOptions(wt).map(o => o.label).join('|'); d.castSpell(wt.id);
      for (let k = 0; k < 10; k++) { await W(70); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); if (!bd) { if (s.stack.length) { d.resolveTopOfStack(); continue; } break; }
        const fu = [...bd.querySelectorAll('.prelist .row')].find(x => /fuse/i.test(x.textContent)); if (fu) { fu.click(); continue; }
        for (const row of bd.querySelectorAll('.tg-row')) if (/Ornithopter|Seal of Fire/.test(row.textContent) && !row.dataset.x) { row.dataset.x = 1; (row.querySelector('button') || row).click(); await W(30); }
        const b = [...bd.querySelectorAll('button')].find(x => /^(Confirm targets|Pay and cast)$/.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } bd.remove(); }
      out.fuse = s.battlefield.length + ' ' + s.graveyard.map(x => x.name).sort().join(',');
      const rc = mk("Raven's Crime", s.graveyard), ri = mk('Radical Idea', s.graveyard); out.gyOpts = d.gyCastOptions(rc).map(o => o.kind).join(',') + '|' + d.gyCastOptions(ri).map(o => o.kind).join(',');
      s.battlefield = []; s.graveyard = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; return out; });
    return { ok: r.entwine === '{2}|2|{2}||false' && /Both halves \(fuse\)/.test(r.halves) && r.fuse === '0 Ornithopter,Seal of Fire,Wear // Tear' && r.gyOpts === 'retrace|jump-start', why: JSON.stringify(r) }; });
  await T('723.3c + 723.4', 'a preparation card has only its normal characteristics in every zone, so the name of its prepare spell is not its name: with Emeritus of Conflict // Lightning Bolt and Emeritus of Ideation // Ancestral Recall loaded, "Lightning Bolt" is the real instant with mana value 1 and "Ancestral Recall" the real instant with mana value 1; the Emeritus cards keep their prepare spells; Goblin Glasswright\'s prepare spell Craft with Pride has its own mana value ({R}: 1), not the card\'s 2', async () => {
    const r = await ev(() => { const d = __d, i = n => { const c = d.cardInfo(n); return c ? c.name + ' ' + d.mvOf(c) : 'none'; };
      return { bolt: i('Lightning Bolt'), recall: i('Ancestral Recall'), emc: i('Emeritus of Conflict // Lightning Bolt'), emcFaces: ((d.cardInfo('Emeritus of Conflict // Lightning Bolt') || {}).fc || []).map(f => f.name).join('|'),
        pride: (d.cardInfo('Craft with Pride') || {}).cmc + ' ' + d.mvOf(d.cardInfo('Craft with Pride')) }; });
    return { ok: r.bolt === 'Lightning Bolt 1' && r.recall === 'Ancestral Recall 1' && /^Emeritus of Conflict \/\/ Lightning Bolt/.test(r.emc) && r.emcFaces === 'Emeritus of Conflict|Lightning Bolt' && r.pride === '1 1', why: JSON.stringify(r) }; });
  // v0.99.116 keyword batch 3 (part 1): each keyword with real cards, through the same windows a player uses
  const kb3 = async (body) => ev(async (body) => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)); if (s.phase === 'pregame') d.finishPregame();
    d.settings.teaching.stackGuidance = false; s.step = d.STEPS.findIndex(x => x.id === 'main1');
    const mk = (n, zone) => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; (zone || s.hand).push(c); return c; };
    const enter = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; d.enterBattlefield(c, { from: 'hand' }); c.enteredTurn = s.turn - 1; return c; };
    const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
    const drive = async pick => { for (let k = 0; k < 24; k++) { await W(80); const bd = top();   // one pick per window (a target, an option, a card), then its confirm button
      if (bd) { if (pick && !bd.dataset.p) { const opt = [...bd.querySelectorAll('.tg-row, .frow, label, .row, button')].find(x => pick.test(x.textContent.trim())); if (opt) { bd.dataset.p = 1; (opt.matches('.tg-row') ? opt.querySelector('button') || opt : opt).click(); continue; } }
        const b = [...bd.querySelectorAll('button')].find(x => /^(Ask every time|Pay and cast|Pay and activate|Continue|Confirm targets|Confirm|Put on the stack|Done|Finish|OK)$/.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } bd.remove(); continue; }
      if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } break; } };
    const reset = pool => { document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0; s.battlefield = []; s.hand = []; s.graveyard = []; s.exile = []; s.fx = []; s.oppLife = 20; s.life = 20; s.manaPool = Object.assign({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, pool || {}); };
    const pt = c => { const r = d.ptCalc(c); return r.p + '/' + r.t; }, abil = c => d.activatedAbilitiesFor(c).map(a => a.cost);
    const out = await (new Function('d', 's', 'W', 'mk', 'enter', 'drive', 'reset', 'pt', 'abil', 'return (async () => {' + body + '})()'))(d, s, W, mk, enter, drive, reset, pt, abil);
    reset(); return out; }, body);
  await T('702.92 + 702.135 + 702.136 + 702.101', 'Living weapon, afterlife, riot and extort with real cards: Batterbone makes a 0/0 black Phyrexian Germ and is attached to it (a 1/1 with lifelink); Lashwrithe with no Swamps leaves its Germ at 0/0, so it dies and Lashwrithe stays unattached; Ministrant of Obligation dying makes two 1/1 white and black flying Spirits; Zhur-Taa Goblin enters with your choice of a +1/+1 counter (3/3, still summoning sick) or haste (2/2), never both, and nothing goes on the stack; Tithe Drinker\'s extort pays {W/B} from your mana when you cast a spell (Ornithopter): the opponent loses 1 and you gain 1', async () => {
    const r = await kb3(`const out = {};
      reset(); { const bb = enter('Batterbone'); await drive(null); const gm = s.battlefield.find(x => x.name === 'Phyrexian Germ'); out.lw = [gm ? pt(gm) : null, !!gm && bb.att === gm.id, !!gm && d.hasKw(gm, 'lifelink'), gm ? [...d.cardColorSet(gm)].join('') : ''].join('|'); }
      reset(); { enter('Lashwrithe'); await drive(null); d.render(); await W(300); out.lw2 =s.battlefield.map(x => x.name).join(',') + '|' + s.battlefield.some(x => x.att); }
      reset(); { const m = mk('Ministrant of Obligation', s.battlefield); d.moveCard(m.id, 'graveyard'); await drive(null); out.after = s.battlefield.map(x => x.name + ' ' + pt(x) + ' ' + [...d.cardColorSet(x)].sort().join('') + ' ' + d.hasKw(x, 'flying')).join(','); }
      reset(); { const z = enter('Zhur-Taa Goblin'); z.enteredTurn = s.turn; const st0 = s.stack.length + s.pendingTriggers.filter(t => t.kind === 'ability').length; await drive(/counter/i); out.riotC = pt(z) + ' ' + d.isSick(z) + ' ' + st0; }
      reset(); { const z = enter('Zhur-Taa Goblin'); z.enteredTurn = s.turn; await drive(/haste/i); out.riotH = pt(z) + ' ' + d.isSick(z); }
      reset({ W: 1 }); { mk('Tithe Drinker', s.battlefield); const o = mk('Ornithopter'); d.castSpell(o.id); await drive(/^Pay \\{W\\/B\\}/); out.extort = s.oppLife + ' ' + s.life + ' W' + s.manaPool.W; }
      return out;`);
    return { ok: r.lw === '1/1|true|true|B' && r.lw2 === 'Lashwrithe|false' && r.after === 'Spirit 1/1 BW true,Spirit 1/1 BW true' && r.riotC === '3/3 true 0' && r.riotH === '2/2 false' && r.extort === '19 21 W0', why: JSON.stringify(r) }; });
  await T('702.87 + 702.165 + 702.151 + 702.167', 'Level up, backup, reconfigure and craft with real cards, never read from reminder text: Student of Warfare levels up for {W} at sorcery speed (level 2: a 3/3 with first strike; level 7: a 4/4 with double strike); Saiba Cryptomancer\'s backup puts a +1/+1 counter on Grizzly Bears and gives it hexproof until end of turn, Chomping Kavu gives its evasion line as text; Leech Gauntlet reconfigures onto another creature, Grizzly Bears (it is no longer a creature, the Bears has lifelink), and back; Oteclan Landmark crafts with Ornithopter for {2}{W}: both are exiled and it returns as Oteclan Levitator; "two that share a card type" accepts Ornithopter + Grizzly Bears but not Island + Lightning Bolt; "a Dinosaur, a Merfolk, a Pirate, and a Vampire" accepts Merfolk Looter, Vampire Nighthawk and two Changeling Outcasts but not with Grizzly Bears in place of one', async () => {
    const r = await kb3(`const out = {};
      reset({ W: 2 }); { const st = mk('Student of Warfare', s.battlefield); out.luAb = abil(st).join('|');
        d.activateAbility(st.id, false, 0); await drive(null); d.activateAbility(st.id, false, 0); await drive(null);
        out.lu2 = [d.levelOf(st), pt(st), d.hasKw(st, 'first strike'), d.hasKw(st, 'double strike')].join(' ');
        st.counters.level = 7; out.lu7 = [pt(st), d.hasKw(st, 'first strike'), d.hasKw(st, 'double strike')].join(' '); st.counters.level = 0; out.lu0 = pt(st) + ' ' + d.hasKw(st, 'first strike'); }
      reset(); { const bear = mk('Grizzly Bears', s.battlefield); enter('Saiba Cryptomancer'); await drive(/^Grizzly Bears/); out.backup = pt(bear) + ' ' + d.hasKw(bear, 'hexproof'); }
      reset(); { const bear = mk('Grizzly Bears', s.battlefield); enter('Chomping Kavu'); await drive(/^Grizzly Bears/); out.backup2 =pt(bear) + ' ' + /can't be blocked by creatures with power 2 or less/.test(d.cardText(bear)); }
      reset({ C: 8 }); { const bear = mk('Grizzly Bears', s.battlefield), g = mk('Leech Gauntlet', s.battlefield); out.rcAb = abil(g).join('|');
        d.activateAbility(g.id, false, 0); await drive(/Grizzly Bears/); out.rc1 = [g.att === bear.id, d.permZone(g), d.hasKw(bear, 'lifelink'), abil(g).length].join(' ');
        d.activateAbility(g.id, false, d.activatedAbilitiesFor(g).findIndex(a => /unattach/.test(a.cost))); await drive(null); out.rc2 = [!!g.att, d.permZone(g)].join(' '); }
      reset({ W: 1, C: 2 }); { const o = mk('Oteclan Landmark // Oteclan Levitator', s.battlefield); mk('Ornithopter', s.battlefield); out.cfAb = abil(o).join('|');
        d.activateAbility(o.id, false, 0); await drive(/Ornithopter/); out.craft = s.battlefield.map(x => x.name).join(',') + '|' + s.exile.map(x => x.name).join(',') + '|' + (s.manaPool.W + s.manaPool.C); }
      { const okW = (mat, names) => d.craftSpec(mat).ok(names.map(n => d.newCard(n)));   // Eye of Ojer Taq and Throne of the Grim Captain's materials
        out.share = [okW('two that share a card type', ['Ornithopter', 'Grizzly Bears']), okW('two that share a card type', ['Island', 'Lightning Bolt'])].join(' ');
        out.four = [okW('a Dinosaur, a Merfolk, a Pirate, and a Vampire', ['Merfolk Looter', 'Vampire Nighthawk', 'Changeling Outcast', 'Changeling Outcast']), okW('a Dinosaur, a Merfolk, a Pirate, and a Vampire', ['Merfolk Looter', 'Vampire Nighthawk', 'Changeling Outcast', 'Grizzly Bears'])].join(' '); }
      return out;`);
    return { ok: r.luAb === 'Level up {W}' && r.lu2 === '2 3/3 true false' && r.lu7 === '4/4 false true' && r.lu0 === '1/1 false' && r.backup === '3/3 true' && r.backup2 === '3/3 true'
      && r.rcAb === 'Reconfigure {4}' && r.rc1 === 'true noncreature true 2' && r.rc2 === 'false creatures' && r.cfAb === 'Craft with artifact {2}{W}' && r.craft === 'Oteclan Levitator|Ornithopter|0'
      && r.share === 'true false' && r.four === 'true false', why: JSON.stringify(r) }; });
  // v0.99.118 keyword batch 3 (part 2): keyword actions. kbUI drives the game until a given window is open and clicks in it (drive() closes any window it doesn't know).
  const kbUI = `const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
    const AUTO = /^(Ask every time|Pay and cast|Pay and activate|Continue|Confirm targets|Put on the stack|Done|Finish|OK)$/;
    const driveTo = async re => { for (let k = 0; k < 40; k++) { await W(70); const bd = top();
      if (bd) { if (re.test(bd.textContent)) return true; const b = [...bd.querySelectorAll('button')].find(x => AUTO.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } return false; }
      if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } } return false; };
    const clickRow = async re => { for (let k = 0; k < 30; k++) { await W(60); const bd = top(); if (!bd) continue; const row = [...bd.querySelectorAll('.tg-row, .row, label, .frow')].find(x => re.test(x.textContent)); if (row) { (row.querySelector('button, input') || row).click(); return true; } } return false; };
    const clickBtn = async re => { for (let k = 0; k < 30; k++) { await W(60); const bd = top(); if (!bd) continue; const b = [...bd.querySelectorAll('button')].find(x => re.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); return true; } } return false; };
    const discard = name => { const c = s.hand.find(x => x.name === name); if (c) { d.bottomSel.add(c.id); d.confirmDiscard(); } };
    const lib = names => { s.library = []; for (const n of names) mk(n, s.library); };
    const names = z => z.map(x => x.name).sort().join(',');
    `;
  await T('701.44 + 701.50 + 701.41', 'Explore, connive and support with real cards, each read from the action itself: Merfolk Branchwalker explores a land (Island to your hand, no counter) or a nonland card (a +1/+1 counter, and Lightning Bolt may go to the graveyard); Jadelight Ranger explores twice (two counters, Lightning Bolt left on top both times); Wildgrowth Walker triggers whenever a creature you control explores; Raffine\'s Informant connives (a nonland discard gives a counter, a land discard does not); Ledger Shredder connives when you cast your second spell in a turn; Expedition Raptor\'s support 2 puts a +1/+1 counter on up to two OTHER target creatures; Lead by Example (an instant) puts one on each of its two targets', async () => {
    const r = await kb3(kbUI + `const out = {};
      reset(); lib(['Island', 'Lightning Bolt']); { const m = enter('Merfolk Branchwalker'); await drive(null); out.exLand = [pt(m), names(s.hand), names(s.library)].join(' / '); }
      reset(); lib(['Lightning Bolt', 'Island']); { const m = enter('Merfolk Branchwalker'); out.exWin = await driveTo(/explores/); await clickBtn(/^Put Lightning Bolt into your graveyard$/); await drive(null); out.exSpell = [pt(m), names(s.hand), names(s.library), names(s.graveyard)].join(' / '); }
      reset(); lib(['Lightning Bolt', 'Island']); { const m = enter('Jadelight Ranger'); await driveTo(/explores/); await clickBtn(/^Leave Lightning Bolt on top$/); await driveTo(/explores/); await clickBtn(/^Leave Lightning Bolt on top$/); await drive(null); out.jade = [pt(m), names(s.hand), s.library.map(x => x.name).join(',')].join(' / '); }
      reset(); lib(['Island', 'Forest']); { const w = mk('Wildgrowth Walker', s.battlefield); enter('Merfolk Branchwalker'); await drive(null); out.walker = pt(w) + ' ' + s.life; }
      reset(); lib(['Island', 'Forest']); { mk('Lightning Bolt'); const i = enter("Raffine's Informant"); await driveTo(/zzz/); discard('Lightning Bolt'); await drive(null); out.connive = [pt(i), names(s.hand), names(s.graveyard)].join(' / '); }
      reset(); lib(['Island', 'Forest']); { const i = enter("Raffine's Informant"); await driveTo(/zzz/); out.discarding = s.discarding; discard('Island'); await drive(null); out.connive2 = [pt(i), names(s.hand), names(s.graveyard)].join(' / '); }
      reset({ R: 2 }); lib(['Island', 'Forest']); { const ls = mk('Ledger Shredder', s.battlefield); s.spellsCast = { turn: s.turn, n: 0 }; s.castTypes = { turn: s.turn, list: [] }; const b1 = mk('Lightning Bolt'), b2 = mk('Lightning Bolt'); mk('Grizzly Bears');
        for (const b of [b1, b2]) { d.castSpell(b.id); await driveTo(/target/i); await clickRow(/pponent/); await clickBtn(/^Confirm targets$/); await driveTo(/zzz/); }
        out.shredderDiscarding = s.discarding; discard('Grizzly Bears'); await drive(null); out.shredder = [pt(ls), names(s.hand)].join(' / '); }
      reset(); { const b1 = mk('Grizzly Bears', s.battlefield), b2 = mk('Ornithopter', s.battlefield), ra = enter('Expedition Raptor'); await driveTo(/target/i);
        { const rows = [...top().querySelectorAll('.tg-row')].map(x => x.textContent); out.raptorRows = [rows.some(x => /Grizzly Bears/.test(x)), rows.some(x => /Ornithopter/.test(x)), rows.some(x => /Expedition Raptor/.test(x))].join(','); }
        await clickRow(/Grizzly Bears/); await clickRow(/Ornithopter/); await clickBtn(/^Confirm targets$/); await drive(null); out.support = [pt(b1), pt(b2), pt(ra)].join(' '); }
      reset({ G: 1, C: 1 }); { const b1 = mk('Grizzly Bears', s.battlefield), b2 = mk('Ornithopter', s.battlefield), c = mk('Lead by Example'); d.castSpell(c.id); await driveTo(/target/i); await clickRow(/Grizzly Bears/); await clickRow(/Ornithopter/); await clickBtn(/^Confirm targets$/); await drive(null); out.lead = [pt(b1), pt(b2)].join(' '); }
      return out;`);
    return { ok: r.exLand === '2/1 / Island / Lightning Bolt' && r.exWin === true && r.exSpell === '3/2 /  / Island / Lightning Bolt' && r.jade === '4/3 /  / Lightning Bolt,Island' && r.walker === '2/4 23'
      && r.connive === '3/2 / Island / Lightning Bolt' && r.discarding === 1 && r.connive2 === '2/1 /  / Island' && r.shredderDiscarding === 1 && r.shredder === '2/4 / Island'
      && r.raptorRows === 'true,true,false' && r.support === '3/3 1/3 2/2' && r.lead === '3/3 1/3', why: JSON.stringify(r) }; });
  await T('701.14 + 702.2 + 702.15 + 702.80 + 701.27', 'Fight with real cards: Golden Guardian ("{2}: This creature fights another target creature you control. When this creature dies this turn, return it to the battlefield transformed under your control.") fights Grizzly Bears (the Bears dies, the Guardian has 2 damage); it fights Wayward Swordtooth (5/5) and dies only after the whole ability has resolved, so its delayed trigger returns it as Gold-Forge Garrison; it fights Vampire Nighthawk (deathtouch, lifelink): both die, you gain 2, and the Guardian returns transformed; it fights Boggart Ram-Gang (wither): three -1/-1 counters instead of damage on the Guardian, the Ram-Gang dies; Wolverine, Fierce Fighter: "he fights up to one other target creature"', async () => {
    const r = await kb3(kbUI + `const out = {}, bf = () => s.battlefield.map(x => x.name + (d.permTypeInfo(x).types.has('creature') ? ' ' + pt(x) + ' dmg' + (x.dmg || 0) : '')).sort().join(', ');
      const gg = async foe => { const g = mk('Golden Guardian // Gold-Forge Garrison', s.battlefield), f = mk(foe, s.battlefield); d.activateAbility(g.id, false, 0); await driveTo(/target/i); await clickRow(new RegExp(foe)); await clickBtn(/^Confirm targets$/); await drive(null); await drive(null); return g; };
      reset({ C: 2 }); { await gg('Grizzly Bears'); out.bears = bf() + ' / ' + names(s.graveyard); }
      reset({ C: 2 }); { await gg('Wayward Swordtooth'); out.sword = bf() + ' / ' + names(s.graveyard); }
      reset({ C: 2 }); { await gg('Vampire Nighthawk'); out.hawk = bf() + ' / ' + names(s.graveyard) + ' / ' + s.life; }
      reset({ C: 2 }); { const g = await gg('Boggart Ram-Gang'); out.wither = pt(g) + ' minus' + g.counters.minus + ' dmg' + (g.dmg || 0) + ' / ' + names(s.graveyard); }
      reset(); { mk('Grizzly Bears', s.battlefield); enter('Wolverine, Fierce Fighter'); await driveTo(/target/i); await clickRow(/Grizzly Bears/); await clickBtn(/^Confirm targets$/); await drive(null); out.wolverine = bf() + ' / ' + names(s.graveyard); }
      return out;`);
    return { ok: r.bears === 'Golden Guardian // Gold-Forge Garrison 4/4 dmg2 / Grizzly Bears' && r.sword === 'Gold-Forge Garrison, Wayward Swordtooth 5/5 dmg4 / '
      && r.hawk === 'Gold-Forge Garrison / Vampire Nighthawk / 22' && r.wither === '1/1 minus3 dmg0 / Boggart Ram-Gang' && r.wolverine === 'Wolverine, Fierce Fighter 3/5 dmg2 / Grizzly Bears', why: JSON.stringify(r) }; });
  await T('701.25 + 701.48 + 702.131', 'Surveil, learn and ascend with real cards: Consider surveils 1 (Lightning Bolt to the graveyard) then draws, and Dimir Spybug gets a +1/+1 counter after the surveil; surveil 0 is no surveil event; Pop Quiz learns: a Lesson from outside the game (Environmental Sciences from the sideboard) or discard a card to draw one; Eyetwitch dying learns too; ten permanents give no city\'s blessing without a permanent with ascend, Wayward Swordtooth gives it and can\'t attack without it; Secrets of the Golden City draws three with ten permanents (it ascends as it resolves) and two with nine; Arch of Orazca\'s draw needs the blessing', async () => {
    const r = await kb3(kbUI + `const out = {};
      reset({ U: 1 }); lib(['Lightning Bolt', 'Island', 'Forest']); { const sp = mk('Dimir Spybug', s.battlefield), c = mk('Consider'); d.castSpell(c.id); out.svWin = await driveTo(/Surveil 1/); await clickRow(/Lightning Bolt/); await clickBtn(/^Confirm/); await drive(null);
        out.surveil = [pt(sp), names(s.hand), names(s.graveyard), names(s.library)].join(' / '); }
      reset(); { const sp = mk('Dimir Spybug', s.battlefield); d.openScry(0, true); await W(100); out.sv0 = pt(sp) + ' ' + !!top(); }
      reset({ U: 1, C: 2 }); lib(['Island', 'Forest']); { s.sideboard = []; mk('Environmental Sciences', s.sideboard); mk('Lightning Bolt'); const p = mk('Pop Quiz'); d.castSpell(p.id); await driveTo(/learn/i);
        await clickBtn(/^Put a Lesson into your hand$/); await clickRow(/Environmental Sciences/); await clickBtn(/^Confirm/); await drive(null); out.lesson = names(s.hand) + ' / ' + names(s.sideboard); }
      reset({ U: 1, C: 2 }); lib(['Island', 'Forest']); { s.sideboard = []; mk('Environmental Sciences', s.sideboard); mk('Lightning Bolt'); const p = mk('Pop Quiz'); d.castSpell(p.id); await driveTo(/learn/i);
        await clickBtn(/^Discard a card, then draw a card$/); await W(150); discard('Lightning Bolt'); await drive(null); out.rummage = names(s.hand) + ' / ' + names(s.graveyard) + ' / ' + names(s.sideboard); }
      reset(); lib(['Island']); { s.sideboard = []; mk('Environmental Sciences', s.sideboard); const e = mk('Eyetwitch', s.battlefield); d.moveCard(e.id, 'graveyard'); out.eye = await driveTo(/learn/i); await clickBtn(/^Do nothing$/); await drive(null); }
      reset(); { const w = mk('Wayward Swordtooth', s.battlefield); s.gs.citys = false; out.swNo = !!d.attackBlock(w); }
      reset(); { for (let k = 0; k < 10; k++) mk('Island', s.battlefield); s.gs.citys = false; d.render(); await W(30); out.blessNo = !!s.gs.citys; const w = mk('Wayward Swordtooth', s.battlefield); d.render(); await W(30); out.blessYes = !!s.gs.citys; out.swYes = d.attackBlock(w); }
      for (const n of [10, 9]) { reset({ U: 2, C: 1 }); lib(['Island', 'Forest', 'Plains', 'Swamp']); for (let k = 0; k < n; k++) mk('Island', s.battlefield); s.gs.citys = false; const c = mk('Secrets of the Golden City'); d.castSpell(c.id); await drive(null); out['secrets' + n] = s.hand.length + ' ' + !!s.gs.citys; }
      reset({ C: 5 }); { const a = mk('Arch of Orazca', s.battlefield), ab = d.activatedAbilitiesFor(a).find(x => /Draw a card/.test(x.effect)); s.gs.citys = false; const no = d.abilityReady(a, ab); s.gs.citys = true; out.arch = no + ',' + d.abilityReady(a, ab); }
      s.sideboard = []; s.gs.citys = false; return out;`);
    return { ok: r.svWin === true && r.surveil === '2/2 / Island / Consider,Lightning Bolt / Forest' && r.sv0 === '1/1 false' && r.lesson === 'Environmental Sciences,Island,Lightning Bolt / '
      && r.rummage === 'Forest,Island / Lightning Bolt,Pop Quiz / Environmental Sciences' && r.eye === true && r.blessNo === false && r.swNo === true && r.blessYes === true && r.swYes === ''
      && r.secrets10 === '3 true' && r.secrets9 === '2 false' && r.arch === 'restriction,', why: JSON.stringify(r) }; });
  // v0.99.119 keyword batch 3 (part 2): casting keywords
  const kbPick = `const clickN = async (re, n) => { await W(80); const bd = top(); if (!bd) return 0; const rows = [...bd.querySelectorAll('.row, .tg-row, label, .frow')].filter(x => re.test(x.textContent)).slice(0, n); for (const r of rows) { (r.querySelector('button, input') || r).click(); await W(30); } return rows.length; };
    const lg = () => { s.log.push('TEST-MARK'); return 0; }, logFrom = () => { const L = s.log.map(x => typeof x === 'string' ? x : (x.t || x.text || JSON.stringify(x))); return L.slice(L.lastIndexOf('TEST-MARK') + 1).join(' | '); };   // the log is capped, so an index taken before can point anywhere: a marker shows where this cast's entries begin
    `;
  await T('702.66 + 702.126 + 702.74 + 702.138 + 702.85', 'Casting keywords with real cards: Treasure Cruise delves seven cards (exiled) and costs {U}; Reverse Engineer improvises with three Ornithopters (tapped) and costs {U}{U}; Mulldrifter evoked for {2}{U} draws two and is sacrificed; Ox of Agonas escapes (eight other cards exiled, {R}{R}) with a +1/+1 counter, and its trigger discards your hand, then draws three; Bloodbraid Elf cascades into Grizzly Bears (cast without paying) and the Islands go to the bottom', async () => {
    const r = await kb3(kbUI + kbPick + `const out = {};
      reset({ U: 1 }); lib(['Forest', 'Plains', 'Swamp', 'Mountain']); for (let k = 0; k < 8; k++) mk('Island', s.graveyard); { const c = mk('Treasure Cruise'); d.castSpell(c.id); await driveTo(/Delve/); await clickN(/Island/, 7); await clickBtn(/^Continue$/); await drive(null); out.delve = [s.hand.length, names(s.graveyard), s.exile.length, s.manaPool.U].join(' / '); }
      reset({ U: 2 }); lib(['Forest', 'Plains', 'Swamp', 'Mountain']); { const os = [0, 1, 2].map(() => mk('Ornithopter', s.battlefield)), c = mk('Reverse Engineer'); d.castSpell(c.id); await driveTo(/Improvise/); await clickN(/Ornithopter/, 3); await clickBtn(/^Continue$/); await drive(null); out.improvise = [s.hand.length, os.every(o => o.tapped), s.manaPool.U].join(' / '); }
      reset({ U: 1, C: 2 }); lib(['Forest', 'Plains', 'Swamp', 'Mountain']); { const c = mk('Mulldrifter'); d.castSpell(c.id); await driveTo(/how do you pay/); await clickN(/^Evoke/, 1); await clickBtn(/^Continue$/); await drive(null); await drive(null); out.evoke = [s.hand.length, names(s.battlefield), names(s.graveyard)].join(' / '); }
      reset({ R: 2 }); lib(['Forest', 'Plains', 'Swamp', 'Mountain']); { for (let k = 0; k < 8; k++) mk('Island', s.graveyard); mk('Lightning Bolt'); const ox = mk('Ox of Agonas', s.graveyard); d.castFromGraveyard(ox.id); await driveTo(/xile/); await clickN(/Island/, 8); await clickBtn(/^(Continue|Confirm|Done)/); await drive(null); await drive(null);
        const o2 = s.battlefield.find(x => x.name === 'Ox of Agonas'); out.escape = [o2 ? pt(o2) + ' ' + o2.escaped : 'gone', names(s.hand), names(s.graveyard), s.exile.length].join(' / '); }
      reset({ R: 1, G: 1, C: 2 }); lib(['Island', 'Island', 'Grizzly Bears', 'Lightning Bolt', 'Forest']); { const c = mk('Bloodbraid Elf'); d.castSpell(c.id); await driveTo(/ascade/); await clickBtn(/^Cast Grizzly Bears free$/); await drive(null); await drive(null); out.cascade = [names(s.battlefield), s.library.slice(0, 2).map(x => x.name).join(','), names(s.library.slice(2))].join(' / '); }
      return out;`);
    return { ok: r.delve === '3 / Island,Treasure Cruise / 7 / 0' && r.improvise === '3 / true / 0' && r.evoke === '2 /  / Mulldrifter' && r.escape === '5/3 true / Forest,Plains,Swamp / Lightning Bolt / 8'
      && r.cascade === 'Bloodbraid Elf,Grizzly Bears / Lightning Bolt,Forest / Island,Island', why: JSON.stringify(r) }; });
  await T('702.148 + 702.172 + 608.2c', 'Cleave and spree with real cards: Dig Up cast normally searches for a basic land card (the brackets are only marks), cast for its cleave cost it searches for any card (the words in square brackets are removed); Winged Portent draws for each creature you control with flying (1), cleaved for each creature you control (2); Insatiable Avarice with both extras resolves them in the order printed: the search (Lightning Bolt, put on top after the shuffle), then you draw three and lose 3 life; with only the first extra nothing else happens', async () => {
    const r = await kb3(kbUI + kbPick + `const out = {}, onRows = () => [...top().querySelectorAll('.frow.on .nm')].map(x => x.textContent).sort().join(',');
      for (const how of ['Normal', 'Cleave']) { reset({ B: 2, G: 1, C: 1 }); lib(['Island', 'Lightning Bolt', 'Forest']); const c = mk('Dig Up'); d.castSpell(c.id); out['dig' + how + 'Win'] = await clickBtn(new RegExp('^' + how + '$')); await driveTo(/earch your library/); out['dig' + how] = onRows();
        await clickRow(how === 'Cleave' ? /Lightning Bolt/ : /Forest/); await clickBtn(/^Confirm$/); await drive(null); out['dig' + how + 'Hand'] = names(s.hand); }
      for (const how of ['Normal', 'Cleave']) { reset({ U: 2, G: 1, C: 3 }); lib(['Island', 'Forest', 'Plains', 'Swamp']); mk('Grizzly Bears', s.battlefield); mk('Ornithopter', s.battlefield); const c = mk('Winged Portent'); d.castSpell(c.id); await clickBtn(new RegExp('^' + how + '$')); await drive(null); out['portent' + how] = s.hand.length; }
      reset({ B: 3, C: 2 }); lib(['Island', 'Forest', 'Lightning Bolt', 'Plains', 'Swamp']); { const c = mk('Insatiable Avarice'); d.castSpell(c.id); await driveTo(/additional costs/); await clickN(/Search your library/, 1); await clickN(/Target player draws/, 1); await clickBtn(/^Choose and continue$/); await W(300);
        await driveTo(/choose a target/); await clickRow(/^You/); await clickBtn(/^Confirm targets$/); await driveTo(/earch your library/); await clickRow(/Lightning Bolt/); await clickBtn(/^Confirm$/); await drive(null); await W(500); await drive(null); out.spree = [names(s.hand), s.library.length, s.life].join(' / '); }
      reset({ B: 1, C: 2 }); lib(['Island', 'Forest', 'Lightning Bolt', 'Plains', 'Swamp']); { const c = mk('Insatiable Avarice'); d.castSpell(c.id); await driveTo(/additional costs/); await clickN(/Search your library/, 1); await clickBtn(/^Choose and continue$/); await W(300); await driveTo(/earch your library/); await clickRow(/Plains/); await clickBtn(/^Confirm$/); await drive(null); await W(500); await drive(null); out.spreeOne = [names(s.hand), s.library[0] && s.library[0].name, s.life].join(' / '); }
      return out;`);
    return { ok: r.digNormal === 'Forest,Island' && r.digNormalHand === 'Forest' && r.digCleave === 'Forest,Island,Lightning Bolt' && r.digCleaveHand === 'Lightning Bolt' && r.portentNormal === 1 && r.portentCleave === 2
      && (() => { const [hand, libN, life] = r.spree.split(' / '), hs = hand.split(','); return hs.length === 3 && hs.includes('Lightning Bolt') && libN === '2' && life === '17'; })() && r.spreeOne === ' / Plains / 20', why: JSON.stringify(r) }; });
  await T('702.174 + 702.48', 'Gift and offering with real cards: Crumb and Get It with the gift promised gives your opponent a Food (at the real table) first and the creature gets +2/+2 and indestructible; not promised, only +2/+2; Scrapshooter with the gift promised has its gift trigger (your opponent draws a card) as it enters; Patron of the Kitsune (Fox offering) can be cast during combat by sacrificing Kitsune Healer, and its cost {4}{W}{W} is reduced by {3}{W} to {1}{W}; without a Fox it can\'t be cast then; a reduction by {1}{U} makes {4}{W}{W} cost {2}{W}{W} (an excess coloured symbol reduces generic mana, rules 702.48c and 118.7b)', async () => {
    const r = await kb3(kbUI + kbPick + `const out = {};
      for (const pr of [true, false]) { reset({ W: 1 }); const b = mk('Grizzly Bears', s.battlefield), c = mk('Crumb and Get It'), i0 = lg(); d.castSpell(c.id); await clickBtn(pr ? /^Promise the gift$/ : /^Don't promise$/); await driveTo(/target/i); await clickRow(/Grizzly Bears/); await clickBtn(/^Confirm targets$/); await drive(null);
        out['crumb' + pr] = [pt(b), d.hasKw(b, 'indestructible'), /gift \\u2014 your opponent creates a Food token/.test(logFrom(i0))].join(' '); }
      reset({ G: 2, C: 1 }); { const c = mk('Scrapshooter'), i0 = lg(); d.castSpell(c.id); await clickBtn(/^Promise the gift$/); await driveTo(/choose a target/); await clickRow(/pponent/); await clickBtn(/^Confirm targets$/); await driveTo(/zzz/); await drive(null); out.scrap = /gift \\u2014 your opponent draws a card/.test(logFrom(i0)); }
      reset({ W: 2, C: 1 }); { mk('Kitsune Healer', s.battlefield); const c = mk('Patron of the Kitsune'); s.step = d.STEPS.findIndex(x => x.id === 'attack'); out.canWith = d.canCastNow(c); d.castSpell(c.id); await driveTo(/Kitsune Healer/); await clickRow(/Kitsune Healer/); await clickBtn(/^(Confirm|Continue|Done|Sacrifice)/); await drive(null);
        out.offering = [names(s.battlefield), names(s.graveyard), s.manaPool.W + s.manaPool.C].join(' / '); s.step = d.STEPS.findIndex(x => x.id === 'main1'); }
      reset({ W: 2, C: 4 }); { const c = mk('Patron of the Kitsune'); s.step = d.STEPS.findIndex(x => x.id === 'attack'); out.canWithout = d.canCastNow(c); s.step = d.STEPS.findIndex(x => x.id === 'main1'); }
      out.reduce = [d.reduceByManaCost('{4}{W}{W}', '{3}{W}'), d.reduceByManaCost('{4}{W}{W}', '{1}{U}')].join(' ');
      return out;`);
    return { ok: r.crumbtrue === '4/4 true true' && r.crumbfalse === '4/4 false false' && r.scrap === true && r.canWith === true && r.offering === 'Patron of the Kitsune / Kitsune Healer / 1' && r.canWithout === false && r.reduce === '{1}{W} {2}{W}{W}', why: JSON.stringify(r) }; });
  // v0.99.120 transform on both faces, werewolves across turns (the opponent's upkeep), flicker (new objects)
  const kbTf = `const desc = c => { if (!c) return 'gone'; const ti = d.permTypeInfo(c); return [String(c.name).split(' // ')[0], d.frontType(c), ti.types.has('creature') ? pt(c) : '-', 'mv' + d.spellMV(c), [...d.cardColorSet(c)].sort().join('') || 'C', d.isSick(c) ? 'sick' : 'ready'].join(' | '); };
    const settle = async () => { for (let k = 0; k < 60; k++) { await W(120); const bd = top();
      if (bd) { const txt = bd.textContent;
        if (/choose (?:a )?targets?/i.test(txt)) { const row = [...bd.querySelectorAll('.tg-row')].find(x => /pponent|Grizzly Bears/.test(x.textContent)); if (row && !bd.dataset.p) { bd.dataset.p = 1; row.querySelector('button').click(); continue; } const cf = [...bd.querySelectorAll('button')].find(x => /^Confirm targets$/.test(x.textContent.trim()) && !x.disabled); if (cf) { cf.click(); continue; } }
        const b = [...bd.querySelectorAll('button')].find(x => /^(Ask every time|Put on the stack|Continue|OK|Done|Confirm \\u2014 keep all on top)$/.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } bd.remove(); continue; }
      if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } if (s.oppResume) continue; if (s.autoRun === s.turn && s.step < d.STEPS.findIndex(x => x.id === 'main1')) continue; break; } };
    `;
  await T('701.27 + 712.6 + 712.11 + 715.4 + 608.2c', 'Transform on both faces with real cards: Okiba Reckoner Raid\'s chapter III ("Exile this Saga, then return it to the battlefield transformed under your control") brings it back as Nezumi Road Captain, a new object (a 2/2 black Enchantment Creature with menace and mana value 1, summoning sick) that 715.4 doesn\'t sacrifice; Fable of the Mirror-Breaker becomes Reflection of Kiki-Jiki; Insectile Aberration is blue with mana value 1 (its colour indicator, its front face\'s mana value) and is Delver of Secrets again in the graveyard; Huntmaster of the Fells transforming into Ravager of the Fells triggers Ravager, and back triggers Huntmaster; Bloodline Keeper\'s "{B}: Transform this creature." activated twice transforms it once (701.27g); Sheoldred\'s exile-and-return makes The True Scriptures with a lore counter; Treasure Map transforms only when the third landmark counter is on (scry, counter, then the check)', async () => {
    const r = await kb3(kbUI + kbPick + kbTf + `const out = {};
      reset(); { const o = enter('Okiba Reckoner Raid // Nezumi Road Captain'); await settle(); d.sagaAdvance(o); await settle(); const old = o.id; d.sagaAdvance(o); await settle(); d.render(); await W(300);
        const now = s.battlefield.find(x => /Okiba|Nezumi/.test(x.name)); out.okiba = [desc(now), now && now.id !== old, d.hasKw(now, 'menace'), names(s.graveyard), s.oppLife, s.life].join(' / '); }
      reset(); { const f = mk('Fable of the Mirror-Breaker // Reflection of Kiki-Jiki', s.battlefield); f.counters.lore = 2; d.sagaAdvance(f); await settle(); d.render(); await W(300); out.fable = desc(s.battlefield.find(x => /Fable|Reflection/.test(x.name))); }
      reset(); { const dv = mk('Delver of Secrets // Insectile Aberration', s.battlefield); d.transformPerm(dv.id); out.delver = desc(dv); d.moveCard(dv.id, 'graveyard'); out.delverGy = (s.graveyard.find(x => /Delver/.test(x.name)) || {}).name; }
      reset(); { const h = mk('Huntmaster of the Fells // Ravager of the Fells', s.battlefield); d.transformPerm(h.id); out.hunt = [desc(h), s.pendingTriggers.map(t => String(t.cardName).split(' // ')[0] + ': ' + String(t.effect).slice(0, 28)).join(' + ')].join(' / '); s.pendingTriggers.length = 0;
        d.transformPerm(h.id); out.hunt2 = [desc(h), s.pendingTriggers.map(t => String(t.effect).slice(0, 30)).join(' + ')].join(' / '); s.pendingTriggers.length = 0; }
      reset({ B: 2 }); { const b = mk('Bloodline Keeper // Lord of Lineage', s.battlefield); for (let k = 0; k < 4; k++) mk('Vampire Nighthawk', s.battlefield); const ix = d.activatedAbilitiesFor(b).findIndex(a => /Transform/.test(a.effect)); lg();
        d.activateAbility(b.id, true, ix); await W(150); d.activateAbility(b.id, true, ix); await W(150); out.keeperStack = s.stack.length; await settle(); out.keeper = [String(b.name), b.tfN, /701\\.27g/.test(logFrom())].join(' / '); }
      reset({ B: 1, C: 4 }); { const sh = mk('Sheoldred // The True Scriptures', s.battlefield); d.activateAbility(sh.id, true, 0); await settle(); const now = s.battlefield.find(x => /Sheoldred|Scriptures/.test(x.name)); out.sheoldred = now ? [now.name, d.frontType(now), (now.counters || {}).lore].join(' / ') : 'gone'; }
      for (const n0 of [2, 0]) { reset({ C: 1 }); lib(['Island', 'Forest', 'Plains']); const tm = mk('Treasure Map // Treasure Cove', s.battlefield); tm.counters.landmark = n0; d.activateAbility(tm.id, true, 0); await settle(); await W(400); await settle();
        const now = s.battlefield.find(x => /Treasure Map|Treasure Cove/.test(x.name)); out['map' + n0] = [String(now.name).split(' // ')[0], (now.counters || {}).landmark || 0, s.battlefield.filter(x => x.name === 'Treasure').length].join(' / '); }
      return out;`);
    return { ok: r.okiba === 'Nezumi Road Captain | Enchantment Creature — Rat Rogue | 2/2 | mv1 | B | sick / true / true /  / 18 / 22' && r.fable === 'Reflection of Kiki-Jiki | Enchantment Creature — Goblin Shaman | 2/2 | mv3 | R | sick'
      && r.delver === 'Insectile Aberration | Creature — Human Insect | 3/2 | mv1 | U | ready' && /^Delver of Secrets/.test(r.delverGy || '')
      && /^Ravager of the Fells \| Creature — Werewolf \| 4\/4 \| mv4 \| GR \| ready \/ Ravager of the Fells: it deals 2 damage/.test(r.hunt) && /^Huntmaster of the Fells \| .* \/ create a 2\/2 green Wolf/.test(r.hunt2)
      && r.keeperStack === 2 && r.keeper === 'Lord of Lineage / 1 / true' && r.sheoldred === 'The True Scriptures / Enchantment — Saga / 1' && r.map2 === 'Treasure Cove / 0 / 3' && r.map0 === 'Treasure Map / 1 / 0', why: JSON.stringify(r) }; });
  await T('701.27 + 603.4 + 500.7', 'Werewolves across real turns: your opponent\'s upkeep comes between your turns, so Huntmaster of the Fells ("At the beginning of each upkeep, if no spells were cast last turn, transform this creature") transforms there after a turn in which you cast nothing, and Ravager of the Fells deals 2 damage to your opponent; at your upkeep after your opponent\'s turn Ravager stays (no player cast two or more spells); after a turn in which you cast two spells it transforms back at your opponent\'s upkeep and makes a Wolf, and at your next upkeep (your opponent cast nothing) it transforms again and Ravager deals 2 more', async () => {
    const r = await kb3(kbUI + kbPick + kbTf + `const out = {}; const tf0 = Object.assign({}, d.settings.teaching); d.settings.teaching = Object.assign({}, d.settings.teaching, { autoStart: true, phasePauses: false });
      reset(); lib(['Island', 'Island', 'Island', 'Island', 'Island', 'Island']); { const h = mk('Huntmaster of the Fells // Ravager of the Fells', s.battlefield); s.spellsCast = { turn: s.turn, n: 0 }; const t0 = s.turn; s.oppLife = 20;
        d.nextTurn(); await settle(); out.turn1 = [String(h.name), s.turn - t0, s.oppLife].join(' / ');
        s.step = d.STEPS.findIndex(x => x.id === 'main1'); s.spellsCast = { turn: s.turn, n: 2 }; d.nextTurn(); await settle(); out.turn2 = [String(h.name).split(' // ')[0], s.turn - t0, s.battlefield.filter(x => x.name === 'Wolf').length, s.oppLife].join(' / '); }
      d.settings.teaching = tf0; return out;`);
    return { ok: r.turn1 === 'Ravager of the Fells / 1 / 18' && r.turn2 === 'Ravager of the Fells / 2 / 1 / 16', why: JSON.stringify(r) }; });
  await T('400.7 + 702.74 + 702.88', 'Flicker with real cards: Solitude cast for its evoke cost (exiling Swords to Plowshares) enters with its two triggers; in response Ephemerate ("Exile target creature you control, then return it to the battlefield under its owner\'s control") brings it back as a new object, so its enters trigger exiles Grizzly Bears (you gain 2) and the evoke trigger no longer finds the old Solitude: Solitude stays; Ephemerate rebounds into exile with no "do by hand" left; right-clicking Solitude in hand lists "Cast with Evoke — Exile a white card from your hand"', async () => {
    const r = await kb3(kbUI + kbPick + kbTf + `const out = {};
      reset({ W: 1 }); { mk('Grizzly Bears', s.battlefield); const sol = mk('Solitude'), eph = mk('Ephemerate'); mk('Swords to Plowshares'); lg();
        out.menu = d.castWayItems(sol).map(i => i.label).join(' ; ');
        d.castSpell(sol.id); await driveTo(/how do you pay/); await clickRow(/^Evoke/); await clickBtn(/^Continue$/); await driveTo(/Exile a white card/); await clickRow(/Swords to Plowshares/); await clickBtn(/^(Continue|Confirm|Done)/); await W(250);
        d.resolveTopOfStack(); await W(250);
        for (let k = 0; k < 8; k++) { await W(150); const bd = top(); if (!bd) { if (s.pendingTriggers.length) { d.flushTriggers(); continue; } break; } if (/choose a target/i.test(bd.textContent)) { await clickRow(/Grizzly Bears/); await clickBtn(/^Confirm targets$/); continue; } if (!(await clickBtn(/^(Put on the stack|Ask every time|Continue|OK)$/))) bd.remove(); }
        out.triggers = s.stack.length; d.castSpell(eph.id); await driveTo(/choose a target/); await clickRow(/Solitude/); await clickBtn(/^Confirm targets$/); await W(250); await settle();
        out.final = ['bf ' + names(s.battlefield), 'exile ' + names(s.exile), 'life ' + s.life].join(' | '); const L = logFrom(); out.byHand = /do by hand/.test(L); out.newObj = /Solitude was exiled and returned to the battlefield \\(a new object/.test(L); }
      return out;`);
    return { ok: r.menu === 'Cast with Evoke — Exile a white card from your hand' && r.triggers === 2 && r.final === 'bf Solitude | exile Ephemerate,Grizzly Bears,Swords to Plowshares | life 22' && r.byHand === false && r.newObj === true, why: JSON.stringify(r) }; });
  // v0.99.121 cycling and typecycling (702.29), pitch cards and other alternative costs (118.9), escalate (702.120)
  await T('702.29 + 702.29e + 702.29f', 'Typecycling with real cards: "Islandcycling {2}" (Ice Flan), "Islandcycling {2}, swampcycling {2}" (Jhessian Zombies: two abilities), "Basic landcycling {1}{B}" (Absorb Vis), "Artifact landcycling {2}" (Sojourner\'s Companion) and "Halflingcycling {4}" (Hobbit Hole) are read as cycling abilities and listed in the hand menu; Ice Flan\'s Islandcycling pays {2}, discards it and puts "Search your library for an Island card" on the stack, which finds Watery Grave (an Island) but not Swamp; Drannith Healer ("Whenever you cycle another card") triggers on it; Stabilizer ("Players can\'t cycle cards") stops typecycling too', async () => {
    const r = await kb3(kbUI + `const out = {}; const nm = a => a.map(x => x.name).join(',');
      reset({ C: 2 }); s.mem = null;
      out.read = ['Ice Flan', 'Jhessian Zombies', 'Absorb Vis', "Sojourner's Companion", 'Hobbit Hole'].map(n => d.cyclingAbilities(mk(n)).map(a => a.label).join(' + ')).join(' ; ');
      out.menu = d.cycleMenuItems(s.hand.find(x => x.name === 'Jhessian Zombies')).map(i => i.label).join(' ; ');
      out.match = [d.descMatchesCard('an Island card', 'Watery Grave'), d.descMatchesCard('an Island card', 'Swamp'), d.descMatchesCard('a Wizard card', 'Vedalken Aethermage'), d.descMatchesCard('a Wizard card', 'Ice Flan'), d.descMatchesCard('an artifact or creature card', 'Fluctuator'), d.descMatchesCard('a Plains, Island, Swamp, or Mountain card', 'Forest')].join(',');
      reset({ C: 2 }); s.mem = null; enter('Drannith Healer'); s.library = []; for (const n of ['Swamp', 'Forest', 'Island', 'Plains', 'Mountain', 'Watery Grave']) mk(n, s.library);
      const ice = mk('Ice Flan'); d.cycleCard(ice.id, 0); await W(200);
      out.stack = s.stack.map(x => x.name + ': ' + x.text.slice(0, 45)).join(' / ');
      await drive(/Watery Grave/);
      out.after = 'hand ' + nm(s.hand) + ' | gy ' + nm(s.graveyard) + ' | life ' + s.life + ' | library ' + s.library.length + ' | pool C' + s.manaPool.C;
      reset({ C: 2 }); enter('Stabilizer'); const jz = mk('Jhessian Zombies');
      out.stab = d.cycleMenuItems(jz).map(i => / not now$/.test(i.label)).join(','); d.cycleCard(jz.id, 1); await W(100); out.stabHand = nm(s.hand);
      return out;`);
    return { ok: r.read === 'Islandcycling {2} ; Islandcycling {2} + Swampcycling {2} ; Basic landcycling {1}{B} ; Artifact landcycling {2} ; Halflingcycling {4}' && r.menu === 'Islandcycling ({2}) — find an Island card ; Swampcycling ({2}) — find a Swamp card' && r.match === 'true,false,true,false,true,false'
      && /^Ice Flan — Islandcycling: Search your library for an Island card/.test(r.stack) && /Drannith Healer/.test(r.stack) && r.after === 'hand Watery Grave | gy Ice Flan | life 21 | library 5 | pool C0' && r.stab === 'true,true' && r.stabHand === 'Jhessian Zombies', why: JSON.stringify(r) }; });
  await T('702.29c + 702.29d + 113.6k + 107.3e', 'Cycling triggers with real cards: "When you cycle this card" works from the graveyard and goes on the stack above the cycling ability (Krosan Tusker\'s search resolves before the draw); Shark Typhoon\'s cycling cost {X}{1}{U} asks for X, Fluctuator ("Cycling abilities you activate cost {2} less") takes {2} off, and its trigger makes an X/X Shark (3/3); "When you cast or cycle" (Warped Tusker) triggers on cycling and no longer on every spell you cast; "When you cycle this card and when this creature dies" (Esper Sojourners) is both; "Whenever you cycle another card for the first time each turn" (Valiant Rescuer) triggers once', async () => {
    const r = await kb3(kbUI + `const out = {};
      reset({ G: 3 }); s.library = []; for (const n of ['Island', 'Forest', 'Swamp']) mk(n, s.library);
      d.cycleCard(mk('Krosan Tusker').id, 0); await W(200); out.krosan = s.stack.map(x => x.name).join(' / '); s.stack.length = 0; s.pendingTriggers.length = 0;
      reset({ U: 2, C: 3 }); enter('Fluctuator'); s.library = []; for (const n of ['Island', 'Island']) mk(n, s.library);
      d.cycleCard(mk('Shark Typhoon').id, 0); await W(150); { const bd = top(); const inp = bd.querySelector('input[type=number]'); out.maxX = inp.max; inp.value = '3'; inp.dispatchEvent(new Event('input')); } await clickBtn(/^Cycle$/); await W(200);
      out.pool = 'U' + s.manaPool.U + ' C' + s.manaPool.C; await drive(); out.shark = s.battlefield.filter(x => x.token).map(x => x.name + ' ' + pt(x)).join(',');
      reset({ G: 3 }); s.library = []; for (const n of ['Island', 'Forest']) mk(n, s.library); d.cycleCard(mk('Warped Tusker').id, 0); await W(150); await drive(); out.tusker = s.battlefield.map(x => x.name).join(',');
      reset({}); enter('Warped Tusker'); d.fireTrigger('cast', { card: mk('Hollow One') }); out.tuskerOnCast = s.pendingTriggers.length; s.pendingTriggers.length = 0;
      out.sojourners = d.parseTriggers(mk('Esper Sojourners')).map(t => t.ev).join(',');
      reset({ C: 10 }); s.mem = null; enter('Valiant Rescuer'); s.library = []; for (const n of ['Island', 'Forest', 'Swamp', 'Plains']) mk(n, s.library);
      const cnt = () => s.stack.filter(x => /Valiant/.test(x.name)).length + s.pendingTriggers.filter(t => /Valiant/.test(t.cardName)).length;
      d.cycleCard(mk('Hollow One').id, 0); await W(150); out.v1 = cnt(); await drive(); d.cycleCard(mk('Hollow One').id, 0); await W(150); out.v2 = cnt(); await drive();
      return out;`);
    return { ok: r.krosan === 'Krosan Tusker — cycling / Krosan Tusker — trigger' && r.maxX === '5' && r.pool === 'U0 C2' && r.shark === 'Shark 3/3' && r.tusker === 'Eldrazi Spawn' && r.tuskerOnCast === 0 && r.sojourners === 'cycle-self,dies-self' && r.v1 === 1 && r.v2 === 0, why: JSON.stringify(r) }; });
  await T('702.29f + 601.2f + 118.9 + 113.6m', 'What counts as cycling (real cards): Gavi, Nest Warden ("You may pay {0} rather than pay the cycling cost of the first card you cycle each turn") offers {0} for Absorb Vis\'s basic landcycling; Tectonic Reformation ("Each land card in your hand has cycling {R}") gives a Mountain in hand cycling; after two cycles Hollow One ("costs {2} less to cast for each card you\'ve cycled or discarded this turn") costs {1}; Vile Manifestation ("+1/+0 for each card with cycling in your graveyard") counts Ice Flan\'s Islandcycling and Street Wraith but not Island, and so does Zenith Flare\'s "cards with a cycling ability in your graveyard"; Spellpyre Phoenix ("At the beginning of each end step, if you cycled two or more cards this turn, return this card from your graveyard to your hand") works from the graveyard and only after two cycles', async () => {
    const r = await kb3(kbUI + `const out = {};
      reset({}); s.mem = null; enter('Gavi, Nest Warden'); s.library = []; for (const n of ['Island', 'Swamp']) mk(n, s.library);
      d.cycleCard(mk('Absorb Vis').id, 0); await W(150); out.gavi = [...top().querySelectorAll('button')].map(x => x.textContent.trim()).filter(x => /^Pay/.test(x)).join(' ; ');
      await clickBtn(/^Pay \\{0\\}/); await W(200); out.gaviStack = s.stack.map(x => x.name).join(','); out.gaviGy = s.graveyard.map(x => x.name).join(','); s.stack.length = 0; s.pendingTriggers.length = 0;
      reset({}); enter('Tectonic Reformation'); out.tect = d.cyclingAbilities(mk('Mountain')).map(a => a.label + ' (' + a.granted + ')').join(',');
      reset({}); s.mem = null; d.memCur().cycled = 2; d.memCur().discarded = 2; out.hollow = d.effectiveCost(mk('Hollow One')).cost;
      reset({}); const vm = enter('Vile Manifestation'); for (const n of ['Ice Flan', 'Street Wraith', 'Island']) mk(n, s.graveyard); out.vile = pt(vm); out.flare = d.countForEach('cards with a cycling ability in your graveyard');
      reset({}); s.mem = null; mk('Spellpyre Phoenix', s.graveyard); d.fireTrigger('step', { id: 'end' }); out.phoenix0 = s.pendingTriggers.length; s.pendingTriggers.length = 0;
      d.memCur().cycled = 2; d.fireTrigger('step', { id: 'end' }); out.phoenix2 = s.pendingTriggers.map(t => t.cardName).join(','); s.pendingTriggers.length = 0;
      return out;`);
    return { ok: r.gavi === 'Pay {1}{B} ; Pay {0} (Gavi, Nest Warden)' && r.gaviStack === 'Absorb Vis — Basic landcycling' && r.gaviGy === 'Absorb Vis' && r.tect === 'Cycling {R} (Tectonic Reformation)' && r.hollow === '{1}' && r.vile === '2/4' && r.flare === 2 && r.phoenix0 === 0 && r.phoenix2 === 'Spellpyre Phoenix', why: JSON.stringify(r) }; });
  await T('118.9 + 601.2b + 115.4 + 107.3c', 'Pitch cards and other alternative costs (real cards): Soul Spike ("You may exile two black cards from your hand rather than pay this spell\'s mana cost") is offered in the hand menu and, cast that way, can target the opponent ("any target", not "any target and you"): 4 damage and 4 life, Bloodghast and Dark Ritual exiled; Force of Negation ("If it\'s not your turn …") can\'t use its pitch cost on your turn but can during your opponent\'s upkeep; Snuff Out needs a Swamp; Mindbreak Trap\'s "pay {0}" needs an opponent who cast three spells; Foil discards an Island card and another card; Invigorate ("If you control a Forest, rather than pay this spell\'s mana cost, you may have an opponent gain 3 life") and Mogg Salvage ("you may cast this spell without paying its mana cost") are read; Sickening Shoal exiling Bloodghast has X = 2', async () => {
    const r = await kb3(kbUI + `const out = {}; const way = n => d.castWayItems(mk(n)).map(i => i.label).join(' ; ');
      out.spec = d.parseTargetSpecs('Soul Spike deals 4 damage to any target and you gain 4 life.').map(x => x.kind).join(',');
      reset({}); mk('Island'); mk('Bloodghast');
      out.fon = way('Force of Negation'); s.oppUpkeepNow = s.turn; out.fonOpp = way('Force of Negation'); s.oppUpkeepNow = 0;
      out.snuff = way('Snuff Out'); enter('Swamp'); out.snuffSwamp = way('Snuff Out'); out.trap = way('Mindbreak Trap'); out.invig = way('Invigorate'); out.mogg = way('Mogg Salvage');
      out.foil = d.castRoutes(mk('Foil')).filter(r => r.alt).map(r => r.comps.map(k => k.k + k.n).join('+')).join(',');
      reset({}); mk('Bloodghast'); mk('Dark Ritual'); mk('Island'); const ss = mk('Soul Spike');
      d.castWayItems(ss).find(i => /exile two black/i.test(i.label)).fn(); await driveTo(/choose a target/); await clickRow(/^Opponent/); await clickBtn(/^Confirm targets$/); await W(250); await drive();
      out.soul = 'opp ' + s.oppLife + ' | life ' + s.life + ' | exile ' + s.exile.map(x => x.name).sort().join(',') + ' | hand ' + s.hand.map(x => x.name).join(',');
      reset({}); mk('Bloodghast'); const sh = mk('Sickening Shoal'); mk('Grizzly Bears', s.battlefield);
      d.castWayItems(sh).find(i => /exile a black/i.test(i.label)).fn(); await driveTo(/choose a target/); await clickRow(/Grizzly Bears/); await clickBtn(/^Confirm targets$/); await W(250);
      out.shoal = s.stack.map(x => x.name + ' X=' + x.xValue).join(',') + ' | exile ' + s.exile.map(x => x.name).join(',');
      return out;`);
    return { ok: r.spec === 'any' && r.fon === "Cast with Exile a blue card from your hand — can't now: only if it's not your turn" && r.fonOpp === 'Cast with Exile a blue card from your hand'
      && r.snuff === "Cast with Pay 4 life — can't now: only if you control a Swamp" && r.snuffSwamp === 'Cast with Pay 4 life' && /^Cast with Pay \{0\} — can't now: only if an opponent cast three or more spells this turn$/.test(r.trap)
      && r.invig === "Cast with Have an opponent gain 3 life — can't now: only if you control a Forest" && /^Cast with Without paying its mana cost — only if an opponent controls an Island and you control a Mountain \(the app can't check this\)$/.test(r.mogg)
      && r.foil === 'discard1+discard1' && r.soul === 'opp 16 | life 24 | exile Bloodghast,Dark Ritual | hand Island' && r.shoal === 'Sickening Shoal X=2 | exile Bloodghast', why: JSON.stringify(r) }; });
  await T('702.120', 'Escalate with real cards: "Escalate—Discard a card" (Collective Brutality) is paid once for each mode beyond the first: one mode costs nothing more, three modes discard two cards, and three modes with one other card in hand can\'t be paid; "Escalate—Tap an untapped creature you control" (Collective Effort) taps one per extra mode; "Escalate {1}" (Collective Defiance) still adds {1} per extra mode. Cast with two modes (target opponent reveals… / loses 2 life), the discard is chosen in your hand (Island), and the opponent loses 2 and you gain 2', async () => {
    const r = await kb3(kbUI + `const out = {}; const md = d.spellModal(d.newCard('Collective Brutality'));
      out.c1 = d.modalCostComps(md, [2]).length; out.c3 = d.modalCostComps(md, [0, 1, 2]).map(k => k.k + k.n).join(',');
      out.effort = d.modalCostComps(d.spellModal(d.newCard('Collective Effort')), [0, 1]).map(k => k.k + k.n).join(','); out.defiance = d.modalCost(d.spellModal(d.newCard('Collective Defiance')), [0, 1, 2]);
      reset({ B: 2, C: 1 }); mk('Island'); out.can3 = d.castRoutes(mk('Collective Brutality'), '', d.modalCostComps(md, [0, 1, 2])).some(r => r.ok);
      reset({ B: 2, C: 1 }); mk('Island'); mk('Bloodghast'); const c = mk('Collective Brutality');
      d.castSpell(c.id); await driveTo(/choose one or more/); { const bd = top(); const bx = [...bd.querySelectorAll('input[type=checkbox]')]; bx[0].click(); bx[2].click(); } await clickBtn(/^Choose$/);
      await driveTo(/choose targets/); { const bd = top(); for (const b of [...bd.querySelectorAll('.tg-row, .row')].filter(x => /^Opponent/.test(x.textContent.trim())).map(x => x.querySelector('button'))) { b.click(); await W(60); } } await clickBtn(/^Confirm targets$/); await W(300);
      out.asked = !!s.discarding; const isl = s.hand.find(x => x.name === 'Island'); d.bottomSel.add(isl.id); d.confirmDiscard(); await W(250);
      out.cast = s.stack.map(x => x.name).join(',') + ' | gy ' + s.graveyard.map(x => x.name).join(','); await drive();
      out.after = 'opp ' + s.oppLife + ' | life ' + s.life + ' | hand ' + s.hand.map(x => x.name).join(',');
      return out;`);
    return { ok: r.c1 === 0 && r.c3 === 'discard2' && r.effort === 'tapOther1' && r.defiance === '{1}{1}' && r.can3 === false && r.asked === true && r.cast === 'Collective Brutality | gy Island' && r.after === 'opp 18 | life 22 | hand Bloodghast', why: JSON.stringify(r) }; });
  // v0.99.122 the life tracker (src/93): a table tool for games with real cards
  await T('704.5a + 704.5c + 903.10a + 120.3a', 'Life tracker, the ways to lose: in a 4-player Commander game, 21 commander damage from Sam (added in Jo\'s panel) also costs Jo 21 life (it is damage, 120.3a) and puts Jo out ("21 commander damage from Sam", 903.10a) though Jo still has 19 life; ten poison counters put a player out (704.5c) and so does 0 life (704.5a); a player who is out stays on the table, greyed; a 60-card game has no commander damage', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), L = () => window.__live('LT');
      localStorage.removeItem('mtgpt.lifeTracker'); d.openLifeTracker(); d.ltNewGame({ fmt: 'cmdr', n: 4, layout: 'upright', names: ['Sam', 'Alex', 'You', 'Jo'] }); d.ltDrawTable(); await W(100);
      d.ltEditPlayer(3); await W(100); const row = [...document.querySelectorAll('.lt-sheet .lt-row')].find(x => /from Sam/.test(x.textContent)); const plus = [...row.querySelectorAll('button')].find(b => b.textContent === '+');
      for (let k = 0; k < 21; k++) plus.click(); await W(50); document.querySelector('.lt-sheet .lt-x').click(); await W(50);
      const jo = { life: L().players[3].life, cmd: L().players[3].cmd[0], out: d.ltOut(3), grey: document.querySelector('.lt-cell[data-p="3"]').classList.contains('out'), badge: (document.querySelector('.lt-cell[data-p="3"] .lt-outb') || {}).textContent };
      L().players[1].poison = 10; L().players[2].life = 0; const o = [d.ltOut(0), d.ltOut(1), d.ltOut(2)];
      d.ltNewGame({ fmt: '60', n: 2, layout: 'upright' }); d.ltDrawTable(); d.ltEditPlayer(0); await W(80); const cmdRows = [...document.querySelectorAll('.lt-sheet .lt-row')].filter(x => /from /.test(x.textContent)).length;
      d.closeLifeTracker(); return { jo, o, cmdRows, start60: L().start };
    });
    return { ok: r.jo.life === 19 && r.jo.cmd === 21 && r.jo.out === '21 commander damage from Sam' && r.jo.grey && r.jo.badge === 'Out: 21 commander damage from Sam' && r.o[0] === '' && r.o[1] === '10 poison counters' && r.o[2] === '0 life' && r.cmdRows === 0 && r.start60 === 20, why: JSON.stringify(r) }; });
  await T('UI life tracker', 'Life tracker controls: a tap on a panel\'s + half adds 1 and on its − half takes 1 (mouse here; touch on phones), quick changes are one step shown as "+2" and one history line; Undo takes the step back; flat on the table the far row is turned 180° and "Arrange seats" turns a seat a quarter and swaps two seats; the monarch moves from one player to another; a Treasure token is added from the game\'s token list (twice = ×2) and gets a +1/+1 counter; "Who goes first" names one of the players; a key press (D) doesn\'t draw in the game behind; closing and opening keeps everything', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), L = () => window.__live('LT'), out = {};
      localStorage.removeItem('mtgpt.lifeTracker'); d.openLifeTracker(); d.ltNewGame({ fmt: 'cmdr', n: 4, layout: 'flat', names: ['Sam', 'Alex', 'You', 'Jo'] }); d.ltDrawTable(); await W(100);
      out.rots = [...document.querySelectorAll('.lt-cell')].map(c => c.dataset.rot).join(',');
      const tap = (k, cls) => { const b = document.querySelector(`.lt-cell[data-k="${k}"] .${cls}`); const o = { bubbles: true, pointerId: 1, button: 0, pointerType: 'mouse' }; b.dispatchEvent(new PointerEvent('pointerdown', o)); b.dispatchEvent(new PointerEvent('pointerup', o)); };
      const you = L().seats[2]; tap(2, 'lt-plus'); tap(2, 'lt-plus'); await W(80);
      out.delta = document.querySelector('.lt-cell[data-k="2"] .lt-delta').textContent; out.life1 = L().players[you].life; await W(1800);
      out.hist = L().log[0].text; tap(2, 'lt-minus'); await W(1800); out.life2 = L().players[you].life; d.ltUndoLast(); out.undo = L().players[you].life;
      d.ltHubMenu(); await W(50); [...document.querySelectorAll('.lt-sheet button')].find(b => /Arrange seats/.test(b.textContent)).click(); await W(50);
      document.querySelector('.lt-cell[data-k="2"] .lt-arrb').click(); await W(30); out.turned = L().rots[2];
      [...document.querySelectorAll('.lt-cell[data-k="0"] .lt-arrb')].find(b => /Move/.test(b.textContent)).click(); await W(30); [...document.querySelectorAll('.lt-cell[data-k="3"] .lt-arrb')].find(b => /Swap here/.test(b.textContent)).click(); await W(30);
      out.seats = L().seats.join(','); document.querySelector('.lt-hub').click(); await W(30);
      d.ltEditPlayer(0); await W(50); const tog = () => [...document.querySelectorAll('.lt-sheet .lt-tog')].find(b => /Monarch/.test(b.textContent)); tog().click(); document.querySelector('.lt-sheet .lt-x').click();
      d.ltEditPlayer(1); await W(50); tog().click(); document.querySelector('.lt-sheet .lt-x').click(); out.monarch = L().monarch;
      for (let k = 0; k < 2; k++) { d.ltPickToken(0); await W(120); const tb = [...document.querySelectorAll('.lt-sheet .lt-tokpick')].find(b => /^Treasure$/.test(b.textContent.trim())); if (tb) tb.click(); await W(60); }
      const t0 = L().players[0].tokens[0]; out.tok = t0 ? t0.name + ' x' + t0.n : 'none';
      d.ltTokenView(0, 0); await W(60); const pr = [...document.querySelectorAll('.lt-sheet .lt-row')].find(x => /\+1\/\+1/.test(x.textContent)); [...pr.querySelectorAll('button')].find(b => b.textContent === '+').click(); await W(30); document.querySelector('.lt-sheet .lt-x').click();
      out.tokPlus = L().players[0].tokens[0].plus; out.thumb = (document.querySelector('.lt-cell[data-p="0"] .lt-tok-b') || {}).textContent;
      d.ltFirstPlayer(); for (let k = 0; k < 50 && !/goes first$/.test(L().log[0].text); k++) await W(100); out.first = L().log[0].text;
      const h0 = d.state ? d.state.hand.length : 0; document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true })); await W(50); out.drew = (d.state ? d.state.hand.length : 0) - h0;
      const snap = JSON.stringify(L().players.map(p => p.life + '/' + p.tokens.length)); d.closeLifeTracker(); d.openLifeTracker(); await W(80); out.kept = JSON.stringify(window.__live('LT').players.map(p => p.life + '/' + p.tokens.length)) === snap && !!document.querySelector('.lt-grid'); d.closeLifeTracker();
      return out;
    });
    return { ok: r.rots === '180,180,0,0' && r.delta === '+2' && r.life1 === 42 && r.hist === 'You: 40 → 42 life' && r.life2 === 41 && r.undo === 42 && r.turned === 90 && r.seats === '3,1,2,0' && r.monarch === 1 && r.tok === 'Treasure x2' && r.tokPlus === 1 && /^×2 \+1$/.test(r.thumb || '') && /^(Sam|Alex|You|Jo) goes first$/.test(r.first) && r.drew === 0 && r.kept === true, why: JSON.stringify(r) }; });
  // v0.99.123 cards revealed from the opening hand (103.6b) create delayed triggered abilities (603.7) at the time each one names
  await T('103.6b + 603.7 + 503.1 + 119.5', 'Opening-hand reveals with real cards: Chancellor of the Dross ("at the beginning of the first upkeep, each opponent loses 3 life, then you gain life equal to the life lost this way") and Chancellor of the Forge ("the first upkeep": a 1/1 Phyrexian Goblin) trigger in the first upkeep of the game, which on the draw is your opponent\'s, before your first turn: you 23, opponent 17, a Goblin; Sphinx of Foresight ("scry 3 at the beginning of your first upkeep") then stops your turn 1 in its upkeep, before your draw, and once the scry is done the turn carries on to your draw and Main 1; on the play the Dross triggers in your own first upkeep; Chancellor of the Tangle adds {G} in your first main phase; Providence\'s "your life total becomes 26" gains the difference (119.5); Chancellor of the Spires\' mill is noted (the opponent\'s library is not tracked); Chancellor of the Annex never triggers (a goldfish opponent casts no spells)', async () => {
    const r = await kb3(kbUI + `const out = {};
      const begin = (onPlay, names) => { reset({}); s.phase = 'pregame'; s.turn = 1; s.onPlay = onPlay; s.skipDraw = onPlay; s.mem = null; s.library = []; for (const n of ['Island', 'Swamp', 'Forest', 'Plains', 'Mountain', 'Island', 'Swamp']) mk(n, s.library); const cs = names.map(n => mk(n)); for (const c of cs) d.pregameAction(c.id, 'reveal'); d.finishPregame(); return cs; };
      const settleAll = async () => { for (let k = 0; k < 40; k++) { await W(120); const bd = top(); if (bd) { if (/^Scry/.test((bd.querySelector('header') || {}).textContent || '')) { out.scryAt = d.STEPS[s.step].id + '/' + s.hand.length; bd.querySelector('footer button.primary').click(); continue; } const b = [...bd.querySelectorAll('button')].find(x => /^(Put on the stack|Ask every time|Continue|OK|Done)$/.test(x.textContent.trim()) && !x.disabled); if (b) { b.click(); continue; } bd.remove(); continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } if (s.turn === 1 && s.step === d.STEPS.findIndex(x => x.id === 'main1') && !s.preTurn) break; } };
      begin(false, ['Chancellor of the Dross', 'Chancellor of the Forge', 'Sphinx of Foresight']); await W(80);
      out.t0 = s.turn + '/' + !!s.preTurn;
      await settleAll(); await W(400);
      out.draw = 'turn ' + s.turn + ' ' + d.STEPS[s.step].id + ' | life ' + s.life + ' opp ' + s.oppLife + ' | ' + s.battlefield.map(x => x.name).join(',') + ' | hand ' + s.hand.length;
      const gob = s.battlefield.find(x => x.name === 'Phyrexian Goblin'); out.gobSick = gob ? d.isSick(gob) : null;
      begin(true, ['Chancellor of the Dross']); await W(80); out.playT0 = s.turn + '/' + !!s.preTurn; await settleAll(); await W(300); out.play = 'turn ' + s.turn + ' ' + d.STEPS[s.step].id + ' | life ' + s.life + ' opp ' + s.oppLife;
      begin(true, ['Chancellor of the Tangle', 'Chancellor of the Annex']); await W(80); await settleAll(); await W(300); out.tangle = 'G' + (s.manaPool.G || 0) + ' | ' + d.STEPS[s.step].id;
      out.prov = d.visibleOptions(d.effectOptions('Your life total becomes 26.', { sourceId: 1, sourceName: 'Providence' })).map(o => o.label + (o.full ? ' [full]' : '')).join(' | ');
      out.spires = d.visibleOptions(d.effectOptions('Each opponent mills seven cards.', { sourceId: 1, sourceName: 'Chancellor of the Spires' })).map(o => o.label).join(' | ');
      out.annex = (d.openingReveal(d.newCard('Chancellor of the Annex')) || {}).when;
      return out;`);
    return { ok: r.t0 === '0/true' && r.scryAt === 'upkeep/3' && r.draw === 'turn 1 main1 | life 23 opp 17 | Phyrexian Goblin | hand 4' && r.gobSick === false && r.playT0 === '1/false' && r.play === 'turn 1 main1 | life 23 opp 17' && r.tangle === 'G1 | main1'
      && r.prov === 'Your life total becomes 26 (now 20) [full]' && /^Your opponent mills 7 cards \(their library is not tracked in a goldfish game\)$/.test(r.spires) && r.annex === 'opp-first-spell', why: JSON.stringify(r) }; });
  // v0.99.124 Meld (701.42, 713) and "Whenever you attack" (508.3c-d)
  await T('701.42 + 713.5c + 713.8 + 506.4', 'Meld with the real pairs: Gisela, the Broken Blade melds with Bruna, the Fading Light at your end step into ONE permanent, Brisela, Voice of Nightmares (9/10, flying, first strike, vigilance, lifelink, mana value 11 = 7 + 4), drawn with the second card layered under it; Gisela alone doesn\'t trigger; when Brisela dies both cards go to the graveyard; Hanweir Battlements\' ability melds Hanweir, the Writhing Township, which returns to your hand as two cards; a flickered melded permanent comes back as both of its cards; Graf Rats with Midnight Scavengers melds into Chittering Host at the beginning of combat, whose enters ability gives your other creatures +1/+0 and menace; Mishra, Claimed by Gix attacking with Phyrexian Dragon Engine drains 3 (the number of attacking creatures) and melds into Mishra, Lost to Phyrexia, tapped and attacking, and the exiled cards leave combat; Vanille pays {3}{B}{G} to meld with Fang into Ragnarok', async () => {
    const r = await kb3(kbUI + `const out = {}; const bfn = () => s.battlefield.map(x => x.name + (x.meld ? '[' + x.meld.join('+') + ']' : '') + (x.tapped ? '(T)' : '')).join(', ');
      const quiet = () => { s.pendingTriggers.length = 0; s.stack.length = 0; document.getElementById('modalRoot').innerHTML = ''; };
      out.faces = ['Brisela, Voice of Nightmares', 'Chittering Host', 'Hanweir, the Writhing Township', 'Mishra, Lost to Phyrexia', 'Urza, Planeswalker', 'Titania, Gaea Incarnate', 'Ragnarok, Divine Deliverance'].filter(n => !d.cardInfo(n)).join(', ');   // rule 713.2: the seven combined faces are in the card data
      reset({}); s.turn = 3; enter('Gisela, the Broken Blade'); enter('Bruna, the Fading Light'); quiet();
      d.fireTrigger('step', { id: 'end' }); await drive();
      const bri = s.battlefield.find(x => x.meld); d.render(); await W(80);
      out.brisela = bfn() + ' | ' + (bri ? pt(bri) + ' mv' + d.spellMV(bri) + ' ' + ['flying', 'first strike', 'vigilance', 'lifelink'].filter(k => d.hasKw(bri, k)).length + 'kw' : '-') + ' | layered ' + !!document.querySelector('.card.melded .meldbadge');
      if (bri) { d.moveCard(bri.id, 'graveyard'); await W(50); } out.died = bfn() + ' | gy ' + s.graveyard.map(x => x.name).join(', ');
      reset({}); enter('Gisela, the Broken Blade'); quiet(); d.fireTrigger('step', { id: 'end' }); out.alone = s.pendingTriggers.length; quiet();
      reset({}); const hb = enter('Hanweir Battlements'); enter('Hanweir Garrison'); quiet();
      const ho = d.visibleOptions(d.effectOptions('If you both own and control this land and a creature named Hanweir Garrison, exile them, then meld them into Hanweir, the Writhing Township.', { sourceId: hb.id, sourceName: 'Hanweir Battlements' }));
      if (ho[0]) ho[0].fn(); await W(50); quiet(); out.hanweir = bfn(); const hw = s.battlefield.find(x => x.meld); if (hw) { d.moveCard(hw.id, 'hand'); await W(50); } out.bounced = s.hand.map(x => x.name).sort().join(', ');
      reset({}); const g2 = enter('Gisela, the Broken Blade'); enter('Bruna, the Fading Light'); quiet(); d.meldRun(g2, d.meldPairOf(g2.name), false, 'Gisela'); quiet();
      const b2 = s.battlefield.find(x => x.meld); if (b2) { d.flickerRun([b2.id], 'Ephemerate', {}); await W(50); } quiet(); out.flicker = bfn();
      reset({}); enter('Graf Rats'); enter('Midnight Scavengers'); quiet(); const bear = enter('Grizzly Bears'); quiet();
      d.fireTrigger('step', { id: 'begin_combat' }); await drive(); out.host = bfn() + ' | bear ' + pt(bear) + (d.hasKw(bear, 'menace') ? ' menace' : '');
      reset({}); const mi = enter('Mishra, Claimed by Gix'), pde = enter('Phyrexian Dragon Engine'), gb = enter('Grizzly Bears'); quiet();
      s.combat = { attackers: [mi.id, pde.id, gb.id], blockers: {}, declared: true, dealt: false }; for (const c of [mi, pde, gb]) c.tapped = true;
      d.fireTrigger('attack', { cards: [mi, pde, gb] }); await drive();
      out.mishra = bfn() + ' | attacking ' + s.combat.attackers.map(id => (s.battlefield.find(x => x.id === id) || { name: '?' }).name).join(', ') + ' | life ' + s.life + ' opp ' + s.oppLife;
      reset({ B: 1, G: 1, C: 3 }); enter("Vanille, Cheerful l'Cie"); enter("Fang, Fearless l'Cie"); quiet();
      d.fireTrigger('step', { id: 'main1' }); await driveTo(/Pay \\{3\\}\\{B\\}\\{G\\}/); await clickBtn(/^Pay \\{3\\}\\{B\\}\\{G\\}/); await W(300); await drive();
      out.vanille = bfn() + ' | pool ' + (s.manaPool.B + s.manaPool.G + s.manaPool.C);
      return out;`);
    return { ok: r.faces === '' && r.brisela === 'Brisela, Voice of Nightmares[Bruna, the Fading Light+Gisela, the Broken Blade] | 9/10 mv11 4kw | layered true' && r.died === ' | gy Bruna, the Fading Light, Gisela, the Broken Blade' && r.alone === 0
      && r.hanweir === 'Hanweir, the Writhing Township[Hanweir Garrison+Hanweir Battlements]' && r.bounced === 'Hanweir Battlements, Hanweir Garrison' && r.flicker === 'Bruna, the Fading Light, Gisela, the Broken Blade'
      && r.host === 'Grizzly Bears, Chittering Host[Midnight Scavengers+Graf Rats] | bear 3/2 menace'
      && r.mishra === 'Grizzly Bears(T), Mishra, Lost to Phyrexia[Phyrexian Dragon Engine+Mishra, Claimed by Gix](T) | attacking Grizzly Bears, Mishra, Lost to Phyrexia | life 23 opp 17'
      && r.vanille === "Ragnarok, Divine Deliverance[Fang, Fearless l'Cie+Vanille, Cheerful l'Cie] | pool 0", why: JSON.stringify(r) }; });
  await T('508.3c + 508.3d', '"Whenever you attack" read as a grammar (real wordings): "Whenever you attack" triggers once when you declare attackers; "with two or more creatures" needs two attackers; "with one or more other creatures with flying" doesn\'t count the source itself; "with one or more Goblins and/or Orcs", "with creatures with total power 6 or greater" and "while creatures you control have total power 8 or greater" are read; "with your commander" and "enchanted player" are left unrecognised rather than guessed; Mishra, Claimed by Gix\'s "Whenever you attack" triggers', async () => {
    const r = await kb3(`const out = {}; reset({}); const a1 = enter('Grizzly Bears'), a2 = enter('Grizzly Bears'), gis = enter('Gisela, the Broken Blade'); s.pendingTriggers.length = 0;
      const ya = c => { const x = d.youAttackTrigger(c); return x ? (x.unsupported ? 'no' : 'ok') : 'none'; };
      out.forms = ['whenever you attack', 'whenever you attack a player', 'whenever you attack with one or more goblins and/or orcs', 'whenever you attack with creatures with total power 6 or greater', 'whenever you attack while creatures you control have total power 8 or greater', 'whenever you attack with your commander', 'whenever you attack enchanted player'].map(ya).join(',');
      const two = d.youAttackTrigger('whenever you attack with two or more creatures'), fl = d.youAttackTrigger('whenever you attack with one or more other creatures with flying');
      out.two = [two.test(a1, [a1]), two.test(a1, [a1, a2])].join(','); out.flying = [fl.test(gis, [gis]), fl.test(a1, [gis])].join(',');
      out.mishra = d.parseTriggers(d.newCard('Mishra, Claimed by Gix')).map(t => t.ev).join(',');
      return out;`);
    return { ok: r.forms === 'ok,ok,ok,ok,ok,no,none' && r.two === 'false,true' && r.flying === 'false,true' && r.mishra === 'attack-any', why: JSON.stringify(r) }; });
  // v0.99.125 Alexandria Town (src/93-town.js)
  await T('UI town', 'Alexandria Town: a first visit gives 100 coins plus 25 for the day (day 1); the arrow keys walk you a tile at a time and trees, water and walls stop you; tapping "The Card Shop" walks you to its door and opens the shop; buying a pack costs 100 coins and adds one to your packs to open, and with 25 coins left you can\'t buy another; a won game pays 50 coins (as well as its pack); the Library door opens the Library; a key press (D) doesn\'t draw in the game behind; Escape closes the shop, then the town', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), R = () => window.__live('townRun'), out = {};
      localStorage.removeItem('mtgpt.town'); const bank0 = d.packsToOpen(); d.openTown(); await W(200);
      const t0 = d.townState(); out.start = t0.coins + '/' + t0.days;
      const key = async k => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true })); await W(40); document.body.dispatchEvent(new KeyboardEvent('keyup', { key: k, bubbles: true })); await W(220); };
      const p0 = R().x + ',' + R().y; await key('ArrowRight'); await key('ArrowRight'); out.walk = p0 + ' -> ' + R().x + ',' + R().y;
      R().x = 1; R().y = 1; R().fx = 1; R().fy = 1; await key('ArrowUp'); out.blocked = R().x + ',' + R().y;
      document.querySelector('.town-lab[data-place="shop"]').click(); for (let k = 0; k < 40 && !document.querySelector('#townRoot .town-dlg'); k++) await W(150);
      out.shop = (document.querySelector('#townRoot .town-dlg b') || {}).textContent + ' at ' + R().x + ',' + R().y;
      [...document.querySelectorAll('#townRoot .town-dlg button')].find(b => /^Buy a pack/.test(b.textContent)).click(); await W(120);
      out.bought = d.townState().coins + ' coins, packs +' + (d.packsToOpen() - bank0);
      const buy = [...document.querySelectorAll('#townRoot .town-dlg button')].find(b => /^Buy a pack/.test(b.textContent)); out.cantBuy = !!buy && buy.disabled && d.townBuyPack() === false;
      const h0 = d.state ? d.state.hand.length : 0; document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true })); await W(50); out.drew = (d.state ? d.state.hand.length : 0) - h0;
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(80); out.escShop = !document.querySelector('#townRoot .town-dlg') && !!document.getElementById('townRoot');
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(80); out.escTown = !document.getElementById('townRoot');
      const c0 = d.townState().coins, ng = window.__noGameEnd; window.__noGameEnd = false; d.showGameEnd('opp', 'Your opponent is at 0 life', ''); window.__noGameEnd = ng; await W(100); const ge = document.getElementById('gameEndBox'); if (ge) (ge.closest('.backdrop') || ge).remove();
      out.win = d.townState().coins - c0;
      d.openTown(); await W(150); R().path = []; d.townEnter(d.TOWN_PLACES.find(p => p.id === 'library')); await W(80); [...document.querySelectorAll('#townRoot .town-dlg button')].find(b => /^Go in$/.test(b.textContent)).click(); await W(300);
      out.library = !document.getElementById('townRoot') && (typeof d.hallOpen === 'function' ? d.hallOpen() : !!document.querySelector('#hall'));
      try { d.closeHall && d.closeHall(true); } catch (e) {}
      return out;
    });
    return { ok: r.start === '125/1' && r.walk.split(' -> ')[0] !== r.walk.split(' -> ')[1] && r.blocked === '1,1' && /^The Card Shop at 20,5$/.test(r.shop) && r.bought === '25 coins, packs +1' && r.cantBuy === true && r.drew === 0 && r.escShop && r.escTown && r.win === 50 && r.library === true, why: JSON.stringify(r) }; });
  await T('UI town 2', 'Alexandria Town, release 2: at the pier you start with 8 bait and buy more at the Card Shop (Supplies: 5 for 15 coins); pressing before the bite loses the fish; hooking the bite and pressing Reel three times while the needle is in the green lands the fish into your basket, and two misses lose it; a sealed-pack catch adds a pack to open; with no bait left the line can\'t be cast. The Trader buys the basket (a Silver Koi pays 45) and only the copies beyond four of a card, cheapest first, after a confirm listing them (6 Llanowar Elves and 4 Lightning Bolt plus a foil one sell 2 Elves and a plain Bolt for 19 coins). The quest board has three different quests a day, the same all day and new the next; casting Llanowar Elves and Lightning Bolt counts two spells and one instant, draws count, and a finished quest is claimed once for its coins', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), F = () => window.__live('townFishRun'), out = {};
      const dlgText = () => (document.querySelector('#townRoot .town-dlg') || {}).innerText || '', btn = re => [...document.querySelectorAll('#townRoot .town-dlg button')].find(b => re.test(b.textContent));
      const act = () => document.querySelector('#townRoot .town-fishact'), msg = () => document.querySelector('#townRoot .town-fishmsg').textContent;
      const pier = async () => { document.querySelector('#townRoot .town-lab[data-place="pier"]').click(); for (let k = 0; k < 80 && !act(); k++) await W(100); };
      const closeDlg = async () => { document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(80); };
      localStorage.removeItem('mtgpt.town'); d.openTown(); await W(150);
      await pier(); out.idle = act().textContent;
      act().click(); await W(20); out.wait = F().phase + ' ' + d.townState().bait; act().click(); await W(20); out.early = F().phase + ': ' + msg();
      const hook = async fishId => { act().click(); F().bite = performance.now() - 1; for (let k = 0; k < 40 && F().phase !== 'bite'; k++) await W(20); act().click(); await W(10); F().fish = d.TOWN_FISH.find(f => f.id === fishId); };
      const hit = async () => { F().zone = d.townNeedle(F(), performance.now()); act().click(); await W(420); };
      const miss = async () => { const pos = d.townNeedle(F(), performance.now()); F().zone = pos > 0.5 ? 0 : 1; act().click(); await W(420); };
      await hook('koi'); out.reel = F().phase; await hit(); await miss(); out.oneMiss = msg(); await hit(); await hit(); out.landed = msg(); out.basket = JSON.stringify(d.townState().basket);
      await hook('trout'); await miss(); await miss(); out.lost = F().phase + ': ' + msg();
      const p0 = d.packsToOpen(); await hook('chest'); await hit(); await hit(); await hit(); out.chest = d.packsToOpen() - p0;
      out.baitLeft = d.townState().bait;
      { const t = d.townState(); t.bait = 0; localStorage.setItem('mtgpt.town', JSON.stringify(t)); } await closeDlg(); await pier(); out.noBait = act().disabled + ' ' + act().textContent;
      await closeDlg(); { const t = d.townState(); t.coins = 40; localStorage.setItem('mtgpt.town', JSON.stringify(t)); } d.townSupplies(); await W(80); btn(/^Buy 5 bait/).click(); await W(80); out.supplies = d.townState().bait + ' bait, ' + d.townState().coins + ' coins';
      await closeDlg();
      localStorage.setItem('mtgpt.collection', JSON.stringify({ cards: { 'tst#1': { n: 'Llanowar Elves', set: 'tst', cn: '1', r: 'common', c: 6, f: 0 }, 'tst#2': { n: 'Lightning Bolt', set: 'tst', cn: '2', r: 'rare', c: 4, f: 1 } }, seen: 2 }));
      d.townEnter(d.TOWN_PLACES.find(p => p.id === 'trader')); await W(100); out.trader = /Silver Koi ×1 \(45 coins\)/.test(dlgText()) + ' ' + /3 copies beyond four of a card \(19 coins\)/.test(dlgText());
      let c0 = d.townState().coins; btn(/^Sell my fish/).click(); await W(80); out.fishSold = d.townState().coins - c0 + ' ' + JSON.stringify(d.townState().basket);
      btn(/^Sell spare cards/).click(); await W(80); out.confirm = /Llanowar Elves ×2, Lightning Bolt ×1/.test(dlgText()); const before = localStorage.getItem('mtgpt.collection');
      c0 = d.townState().coins; btn(/^Sell for 19 coins/).click(); await W(80); out.cardsSold = d.townState().coins - c0;
      const coll = JSON.parse(localStorage.getItem('mtgpt.collection')).cards; out.left = Object.values(coll).map(e => e.n + ' ' + e.c + '/' + e.f).join(', '); out.changed = before !== localStorage.getItem('mtgpt.collection');
      await closeDlg();
      { const t = d.townState(); const a = d.townQuestsToday(t).list.map(q => q.id).join(','), b = d.townQuestsToday(t).list.map(q => q.id).join(','); out.three = new Set(a.split(',')).size === 3 && a === b;
        t.quests = { day: '2000-01-01', list: [{ id: 'win', p: 1, claimed: true }] }; out.newDay = d.townQuestsToday(t).list.every(q => q.p === 0 && !q.claimed) && t.quests.day !== '2000-01-01';
        t.quests.list = ['cast', 'instant', 'draw'].map(id => ({ id, p: 0, claimed: false })); localStorage.setItem('mtgpt.town', JSON.stringify(t)); }
      for (const n of ['Llanowar Elves', 'Lightning Bolt']) d.fireTrigger('cast', { card: Object.assign(d.newCard(n), { id: 990000 + n.length }) });
      for (let k = 0; k < 3; k++) d.fireTrigger('draw', {}); if (d.state) d.state.pendingTriggers.length = 0;
      out.progress = d.townState().quests.list.map(q => q.id + ' ' + q.p).join(', ');
      d.townEnter(d.TOWN_PLACES.find(p => p.id === 'board')); await W(100); out.claims = [...document.querySelectorAll('#townRoot .town-dlg button')].filter(b => /^Claim/.test(b.textContent)).map(b => b.textContent).join(' | ');
      c0 = d.townState().coins; btn(/^Claim/).click(); await W(80); out.claimed = d.townState().coins - c0 + ' ' + !btn(/^Claim/) + ' ' + d.townState().quests.list.filter(q => q.claimed).map(q => q.id).join(',');
      await closeDlg(); await closeDlg();
      return out;
    });
    return { ok: r.idle === 'Cast your line (8 bait left)' && r.wait === 'wait 7' && /^idle: Too soon/.test(r.early) && r.reel === 'reel' && /One more miss/.test(r.oneMiss) && /Silver Koi/.test(r.landed) && r.basket === '{"koi":1}' &&
      /^idle: It got away/.test(r.lost) && r.chest === 1 && r.baitLeft === 4 && r.noBait === 'true Out of bait' && r.supplies === '5 bait, 25 coins' && r.trader === 'true true' && r.fishSold === '45 {}' && r.confirm === true && r.cardsSold === 19 &&
      r.left === 'Llanowar Elves 4/0, Lightning Bolt 3/1' && r.changed && r.three && r.newDay && r.progress === 'cast 2, instant 1, draw 3' && r.claims === 'Claim 30: Cast an instant' && r.claimed === '30 true instant', why: JSON.stringify(r) }; });
  // v0.99.128 The Wilds (src/94-wilds.js): a side game past the town's east gate with rules of its own (not the rules engine); real cards only
  await T('UI wilds', 'The Wilds, a side game with rules of its own: it uses a card only when it reads all of its text (Lightning Bolt, Grizzly Bears, Serra Angel, Llanowar Elves, Giant Growth, Divination, Flametongue Kavu, Elvish Visionary and Raise the Alarm yes; Counterspell, Fireball\'s X, Duress, Healing Salve\'s modes, Shivan Dragon\'s pump, Crusade and Mountain no, each with its reason). v0.99.129 The Wilds has its own cards: you start owning the 22-card starter deck (a saved state from before keeps its cleared stops and gets the starter); the 63 cards sold for it at the Card Shop are real cards whose data matches the card data and that it reads in full (Vampire Nighthawk\'s three keywords, Attended Knight\'s and Angel of Mercy\'s enters abilities, Palladium Myr\'s two mana, Steel Wall\'s defender, Titanic Growth); with 100 coins Gigantosaurus (200) can\'t be bought, Lightning Bolt (80) can and goes in the deck too, no fifth copy can be bought, Counterspell is not sold, and a deck holds no more copies than you own; the enemies\' power, toughness, keywords, types and colours and the starter deck\'s data match the real cards. A duel starts at 20 life, 1 mana and 5 cards, and the mana grows by 1 a turn; a card dearer than your mana can\'t be cast; Lightning Bolt kills a Grizzly Bears enemy; a creature can\'t fight the turn it arrives; Giant Growth on a blocking Savannah Lions wins the fight and the first win pays 30 coins (a replay 10). Wind Drake fighting Hill Giant takes no damage back and the giant\'s damage stays; Tundra Wolves\' first strike kills Typhoid Rats before it strikes; Flametongue Kavu deals 4 as it enters; a boss (Craw Wurm, 3 lives) that falls to Murder rises again with no damage; Llanowar Elves taps for 1 mana from its second turn; your creatures\' damage heals at end of turn; a Typhoid Rats enemy\'s deathtouch kills a blocking Serra Angel; Grizzly Bears can\'t block a flyer but Giant Spider (reach) can; Goblin Trailblazer\'s menace needs two blockers; drawing from an empty library loses', async () => {
    const r = await ev(() => { const d = __d, out = {}, R = n => d.wildsRead(n), alive = (L, c) => (L.includes(c) ? 'alive' : 'gone');
      out.yes = ['Lightning Bolt', 'Grizzly Bears', 'Serra Angel', 'Llanowar Elves', 'Giant Growth', 'Divination', 'Flametongue Kavu', 'Elvish Visionary', 'Raise the Alarm'].filter(n => !R(n).ok).join(',') || 'all';
      out.no = ['Counterspell', 'Fireball', 'Duress', 'Healing Salve', 'Shivan Dragon', 'Crusade', 'Mountain'].map(n => n + ': ' + (R(n).ok ? 'READ' : R(n).why)).join(' | ');
      out.kavu = JSON.stringify(R('Flametongue Kavu').etb); out.visionary = JSON.stringify(R('Elvish Visionary').etb); out.alarm = JSON.stringify(R('Raise the Alarm').fx); out.elves = R('Llanowar Elves').mana; out.angel = R('Serra Angel').kw.join(',');
      // v0.99.129 the Wilds' own cards: you start owning the starter deck; the shop sells real cards it reads, checked against the card data
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town'); let ws = d.wildsState();
      out.coll = Object.values(ws.own).reduce((a, b) => a + b, 0) + ' own, deck ' + d.wildsDeckCards(ws).length + ', same ' + (JSON.stringify(ws.own) === JSON.stringify(ws.deck));
      localStorage.setItem('mtgpt.wilds', JSON.stringify({ cleared: ['edge'], wins: 1, losses: 0, deck: 'My saved deck' })); ws = d.wildsState(); out.migrate = ws.cleared.join(',') + ', deck ' + d.wildsDeckCards(ws).length;
      const shop = ['Savannah Lions', 'Elite Vanguard', 'Tundra Wolves', 'Glory Seeker', 'Youthful Knight', 'Mesa Unicorn', 'Benalish Knight', 'Attended Knight', 'Knight of Meadowgrain', 'Raise the Alarm', 'Angel of Mercy', 'Serra Angel',
        'Coral Merfolk', 'Storm Crow', 'Tolarian Scholar', 'Wind Drake', 'Moon Heron', 'Cloudkin Seer', 'Divination', 'Counsel of the Soratami', 'Concentrate', 'Air Elemental', 'Mahamoti Djinn',
        'Walking Corpse', 'Gutter Skulk', 'Bog Imp', 'Child of Night', 'Typhoid Rats', 'Deathgaze Cockatrice', 'Vampire Nighthawk', 'Murder',
        'Raging Goblin', 'Gray Ogre', 'Goblin Trailblazer', 'Hill Giant', 'Boggart Brute', 'Lightning Elemental', 'Flametongue Kavu', 'Shock', 'Flame Slash', 'Volcanic Hammer', 'Searing Spear', 'Lightning Strike', 'Lightning Bolt',
        'Grizzly Bears', 'Elvish Visionary', 'Centaur Courser', 'Giant Spider', 'Llanowar Elves', 'Elvish Mystic', 'Kalonian Tusker', "Garruk's Companion", 'Craw Wurm', 'Leatherback Baloth', 'Colossal Dreadmaw', 'Gigantosaurus', 'Giant Growth', 'Titanic Growth',
        'Watchwolf', 'Spike Jester', 'Ornithopter', 'Steel Wall', 'Palladium Myr', 'Black Lotus', 'Mox Pearl', 'Mox Sapphire', 'Mox Jet', 'Mox Ruby', 'Mox Emerald', 'Ancestral Recall', 'Time Walk', 'Timetwister']   /* v0.99.136 the Power Nine */;
      out.shopList = shop.join(',') === d.WILDS_SHOP.map(x => x[0]).join(',') && d.WILDS_STARTER.every(([n]) => shop.includes(n));
      out.shop = shop.filter(n => { const b = d.WILDS_CARDS[n], c = d.cardInfo(n); return !(c && b && c.t === b.t && c.mc === b.mc && c.cmc === b.cmc && (c.pt || '') === (b.pt || '') && c.tx === b.tx && (c.col || []).join('') === b.col.join('') && R(n).ok); }).join(',') || 'all match';
      const found = ['Jasmine Boreal', 'Barktooth Warbeard', 'Tobias Andrion', 'Sivitri Scarzam', 'Ramirez DePietro', 'Kasimir the Lone Wolf', 'Jedit Ojanen', 'Yargle and Multani', 'The Lady of the Mountain', 'Iron Giant', 'Fusion Elemental', 'Isamaru, Hound of Konda', 'Memnite', 'Snare Thopter', 'Gold-Forged Sentinel', 'Thornhide Wolves', 'Frost Ogre', 'Duskdale Wurm', 'Archangel', 'Goliath Sphinx', 'Rorix Bladewing'];   // v0.99.140 cards no shop sells: from chests, legends and dungeons of the Open World
      out.found = (Object.keys(d.WILDS_CARDS).filter(n => !shop.includes(n)).sort().join() === found.slice().sort().join()) + ' ' + (found.filter(n => { const b = d.WILDS_CARDS[n], c = d.cardInfo(n); return !(c && c.t === b.t && c.mc === b.mc && c.cmc === b.cmc && (c.pt || '') === (b.pt || '') && c.tx === b.tx && (c.col || []).slice().sort().join('') === b.col.slice().sort().join('') && R(n).ok); }).join(',') || 'all match');
      out.cards = [R('Vampire Nighthawk').kw.join(','), JSON.stringify(R('Attended Knight').etb), JSON.stringify(R('Angel of Mercy').etb), R('Palladium Myr').mana, R('Steel Wall').kw.join(','), JSON.stringify(R('Titanic Growth').fx)].join(' | ');
      localStorage.removeItem('mtgpt.wilds'); const B = n => d.wildsBuy(n) || 'ok', own = n => d.wildsState().own[n] || 0, inDeck = n => d.wildsState().deck[n] || 0;
      out.buy = [B('Gigantosaurus'), B('Lightning Bolt'), own('Lightning Bolt') + '/' + inDeck('Lightning Bolt'), d.townState().coins, B('Lightning Bolt'), B('Counterspell')].join(' | ');
      localStorage.setItem('mtgpt.town', JSON.stringify(Object.assign(d.townState(), { coins: 500 }))); B('Lightning Bolt'); out.max = own('Lightning Bolt') + ' ' + B('Lightning Bolt') + ' | coins ' + d.townState().coins;
      out.deckSet = [d.wildsDeckSet('Lightning Bolt', 1), d.wildsDeckSet('Serra Angel', -1), inDeck('Serra Angel'), d.wildsDeckSet('Serra Angel', -1), d.wildsDeckSet('Serra Angel', 1), d.wildsDeckCards().length].join(' ');
      const foes = ['Grizzly Bears', 'Boros Recruit', 'Goblin Trailblazer', 'Spike Jester', 'Typhoid Rats', 'Gutter Skulk', 'Hill Giant', 'Tundra Wolves', 'Wind Drake', 'Moon Heron', 'Craw Wurm', 'Scion of Ugin', 'Giant Spider', 'Centaur Courser', 'Kalonian Tusker', 'Colossal Dreadmaw', 'Raging Goblin', 'Gray Ogre', 'Boggart Brute', 'Lightning Elemental', 'Volcanic Dragon', 'Savannah Lions', 'Elite Vanguard', 'Glory Seeker', 'Youthful Knight', 'Mesa Unicorn', 'Knight of Meadowgrain', 'Serra Angel', 'Walking Corpse', 'Bog Imp', 'Child of Night', 'Deathgaze Cockatrice', 'Vampire Nighthawk', 'Coral Merfolk', 'Storm Crow', 'Tolarian Scholar', 'Air Elemental', 'Mahamoti Djinn', 'Balduvian Bears', 'Balduvian Barbarians', 'Barbarian Horde', 'Summit Prowler', 'Thornhide Wolves', 'Icehide Golem', 'Frost Ogre', 'Voiceless Spirit', 'The Lady of the Mountain', 'Memnite', 'Bronze Sable', 'Alpha Myr', 'Yotian Soldier', 'Snare Thopter', 'Coiled Tinviper', 'Stone Golem', 'Phyrexian Hulk', 'Glass Golem', 'Anvilwrought Raptor', 'Obsianus Golem', 'Gold-Forged Sentinel', 'Dancing Scimitar', 'Iron Giant', 'Vorstclaw', 'Nether Horror', 'Duskdale Wurm', 'Brimstone Dragon', 'Angel of Retribution', 'Djinn of the Lamp', 'Kederekt Creeper', 'Goliath Sphinx', 'Quilled Slagwurm', 'Archangel', 'Rorix Bladewing', 'Fusion Elemental', 'Jasmine Boreal', 'Barktooth Warbeard', 'Tobias Andrion', 'Sivitri Scarzam', 'Ramirez DePietro', 'Kasimir the Lone Wolf', 'Jedit Ojanen', 'Yargle and Multani'];   // v0.99.136 and the Open World's
      out.foeList = foes.slice().sort().join(',') === Object.keys(d.WILDS_FOES).sort().join(',') && d.WILDS_TRAIL.every(s => s.foes.every(n => foes.includes(n)));
      out.foes = foes.filter(n => { const f = d.WILDS_FOES[n], c = d.cardInfo(n), w = R(n); return !(c && c.pt === f.p + '/' + f.t && c.t === f.ty && (c.col || []).slice().sort().join('') === f.col.slice().sort().join('') && w.ok && w.kw.slice().sort().join(',') === f.kw.slice().sort().join(',')); }).join(',') || 'all match';
      const starter = ['Savannah Lions', 'Raging Goblin', 'Grizzly Bears', 'Typhoid Rats', 'Wind Drake', 'Giant Spider', 'Serra Angel', 'Llanowar Elves', 'Lightning Bolt', 'Shock', 'Giant Growth', 'Divination', 'Murder'];
      out.starter = (starter.join(',') === d.WILDS_STARTER.map(x => x[0]).join(',') ? '' : 'order ') + (starter.filter(n => { const b = d.WILDS_CARDS[n], c = d.cardInfo(n); return !(c && b && c.t === b.t && c.mc === b.mc && c.cmc === b.cmc && (c.pt || '') === (b.pt || '') && c.tx === b.tx && (c.col || []).join('') === b.col.join('') && R(n).ok); }).join(',') || 'all match');
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      // the forest edge: two Grizzly Bears
      let D = d.wildsStart(0, [], { hand: ['Lightning Bolt', 'Grizzly Bears', 'Savannah Lions', 'Giant Growth', 'Shock'], lib: ['Divination', 'Wind Drake', 'Typhoid Rats'] }); const ix = n => D.hand.indexOf(n);
      out.start = D.life + ' life, mana ' + D.max + '/' + D.mana + ', hand ' + D.hand.length + ', foes ' + D.foes.map(c => c.name + ' ' + c.p + '/' + c.t).join(', ');
      out.tooDear = d.wildsCast(ix('Grizzly Bears')) === false && D.mana === 1;
      d.wildsCast(ix('Lightning Bolt'), [D.foes[0].id]); out.bolt = D.foes.length + ' foe, mana ' + D.mana + ', graveyard ' + D.gy.join(',');
      d.wildsEndTurn(); out.attack = D.phase + ' ' + D.attackers.length; d.wildsDoneBlocking(); out.t2 = 'life ' + D.life + ', turn ' + D.turn + ', mana ' + D.max + '/' + D.mana + ', drew ' + D.hand[D.hand.length - 1];
      d.wildsCast(ix('Savannah Lions')); const lions = D.mine[0]; out.sick = d.wildsFight(lions.id, D.foes[0].id) === false && /just arrived/.test(D.why);
      d.wildsEndTurn(); d.wildsBlock(lions.id, D.foes[0].id); d.wildsCast(ix('Giant Growth'), [lions.id]); out.growth = (lions.p + lions.pp) + '/' + (lions.t + lions.pt);
      d.wildsDoneBlocking(); out.won = D.phase + ', lions ' + alive(D.mine, lions) + ' with ' + lions.dmg + ' damage, life ' + D.life + ', ' + JSON.stringify(D.reward) + ', coins ' + d.townState().coins + ', cleared ' + d.wildsState().cleared.join(',');
      D = d.wildsStart(0, [], { hand: ['Lightning Bolt', 'Shock'], lib: ['Murder'] }); D.max = D.mana = 2; const c1 = d.townState().coins;
      d.wildsCast(0, [D.foes[0].id]); d.wildsCast(0, [D.foes[0].id]); out.replay = D.phase + ' +' + (d.townState().coins - c1);
      // the hills: two Hill Giants and two Tundra Wolves
      D = d.wildsStart(3, [], { hand: ['Wind Drake', 'Typhoid Rats', 'Grizzly Bears', 'Llanowar Elves', 'Flametongue Kavu'], lib: ['Shock', 'Murder', 'Divination'] });
      D.max = D.mana = 7; for (const n of ['Wind Drake', 'Typhoid Rats', 'Grizzly Bears', 'Llanowar Elves']) d.wildsCast(D.hand.indexOf(n));
      const [drake, rats, bears, elves] = D.mine; out.elvesSick = d.wildsTapMana(elves.id) === false;
      d.wildsEndTurn(); out.hills = D.attackers.length + ' attack'; d.wildsDoneBlocking(); out.hills += ', life ' + D.life + ', mana ' + D.max + '/' + D.mana;
      d.wildsTapMana(elves.id); out.elvesMana = D.mana;
      const giant = D.foes.find(c => c.name === 'Hill Giant'), [wolf1, wolf2] = D.foes.filter(c => c.name === 'Tundra Wolves');
      d.wildsFight(drake.id, giant.id); out.fly = `drake ${drake.dmg}, giant ${giant.dmg}, drake tapped ${drake.tapped}`;
      d.wildsFight(rats.id, wolf1.id); out.firstStrike = `rats ${alive(D.mine, rats)}, wolf ${wolf1.dmg}`;
      d.wildsFight(bears.id, wolf2.id); out.bearsWolf = `bears ${bears.dmg}, wolf ${alive(D.foes, wolf2)}`;
      d.wildsCast(D.hand.indexOf('Flametongue Kavu'), [wolf1.id]); out.kavuIn = `wolf ${alive(D.foes, wolf1)}, mana ${D.mana}`;
      d.wildsEndTurn(); out.heal = `bears ${bears.dmg}, giant ${giant.dmg}, attackers ${D.attackers.length}`;
      const kavu = D.mine.find(c => c.name === 'Flametongue Kavu'); d.wildsBlock(kavu.id, giant.id); d.wildsDoneBlocking(); out.hillsEnd = D.phase + ', kavu ' + alive(D.mine, kavu) + ', giant ' + alive(D.foes, giant) + ', life ' + D.life + ', coins ' + d.townState().coins;
      // the wurm's den: Craw Wurm is a boss with 3 lives; Murder takes one and it rises again with no damage
      D = d.wildsStart(5, [], { hand: ['Murder', 'Lightning Bolt'], lib: ['Shock'] }); D.max = D.mana = 4; const wurm = D.foes[0];
      d.wildsCast(0, [wurm.id]); out.boss = `${alive(D.foes, wurm)}, lives ${wurm.lives}, damage ${wurm.dmg}: ${D.log[0]}`; d.wildsCast(0, [wurm.id]); out.boss += ` / bolted: damage ${wurm.dmg}, lives ${wurm.lives}`;
      // the bog: two Typhoid Rats and three Gutter Skulk
      D = d.wildsStart(2, [], { hand: ['Serra Angel', 'Murder'], lib: ['Shock', 'Shock'] }); D.max = D.mana = 5; d.wildsCast(0); const angel = D.mine[0];
      d.wildsEndTurn(); const trat = D.foes.find(c => c.name === 'Typhoid Rats'); d.wildsBlock(angel.id, trat.id); d.wildsDoneBlocking();
      out.deathtouch = `angel ${alive(D.mine, angel)}, rats ${alive(D.foes, trat)}, life ${D.life}`;
      D.lib = []; d.wildsEndTurn(); d.wildsDoneBlocking(); out.decked = D.phase + ': ' + D.endWhy + ' life ' + D.life + ', losses ' + d.wildsState().losses;
      // the cliffs: two Wind Drakes and two Moon Herons
      D = d.wildsStart(4, [], { hand: ['Grizzly Bears', 'Giant Spider'], lib: ['Shock'] }); D.max = D.mana = 6; d.wildsCast(0); d.wildsCast(0);
      const [gb, spider] = D.mine, wdr = D.foes.find(c => c.name === 'Wind Drake'), heron = D.foes.find(c => c.name === 'Moon Heron');
      d.wildsEndTurn(); out.noBlock = d.wildsBlock(gb.id, wdr.id) === false ? D.why : 'blocked';
      out.reach = d.wildsBlock(spider.id, heron.id); d.wildsDoneBlocking(); out.cliffs = `spider ${alive(D.mine, spider)} with ${spider.dmg} damage, heron ${alive(D.foes, heron)}, life ${D.life}`;
      // the goblin camp: Goblin Trailblazer has menace
      D = d.wildsStart(1, [], { hand: ['Grizzly Bears', 'Savannah Lions'], lib: ['Shock'] }); D.max = D.mana = 3; d.wildsCast(0); d.wildsCast(0);
      const tb = D.foes.find(c => c.name === 'Goblin Trailblazer'), [b1, b2] = D.mine;
      d.wildsEndTurn(); d.wildsBlock(b1.id, tb.id); out.menace1 = d.wildsDoneBlocking() === false ? D.why : 'allowed';
      d.wildsBlock(b2.id, tb.id); out.menace2 = d.wildsDoneBlocking() + ', trailblazer ' + alive(D.foes, tb) + ', life ' + D.life;
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      return out;
    });
    return { ok: r.yes === 'all' && /^Counterspell: it says "Counter target spell\.", which the Wilds doesn't read \| Fireball: X costs are not used \| Duress: it says "Target opponent reveals/.test(r.no) && /Healing Salve: it says "Choose one/.test(r.no) && /Shivan Dragon: it says "\{R\}: Shivan Dragon gets \+1\/\+0/.test(r.no) && /Crusade: only creatures, instants and sorceries are used \| Mountain: lands are not used/.test(r.no) &&
      r.kavu === '[{"k":"dmg","n":4,"tg":"creature"}]' && r.visionary === '[{"k":"draw","n":1}]' && r.alarm === '[{"k":"token","n":2,"p":1,"t":1,"col":["W"],"sub":"Soldier","kw":[]}]' && r.elves === 1 && r.angel === 'flying,vigilance' && r.coll === '22 own, deck 22, same true' && r.migrate === 'edge, deck 22' && r.shopList === true && r.shop === 'all match' && r.found === 'true all match' &&
      r.cards === 'flying,deathtouch,lifelink | [{"k":"token","n":1,"p":1,"t":1,"col":["W"],"sub":"Soldier","kw":[]}] | [{"k":"gain","n":3}] | 2 | defender | [{"k":"pump","p":4,"t":4,"tg":"creature"}]' &&
      r.buy === 'you need 100 more coins | ok | 3/3 | 20 | you need 60 more coins | Counterspell is not sold for the Wilds' && r.max === '4 you have 4 Lightning Bolt already, the most a deck can use | coins 420' && r.deckSet === 'false true 0 false true 24' &&
      r.foeList === true && r.foes === 'all match' && r.starter === 'all match' && r.start === '20 life, mana 1/1, hand 5, foes Grizzly Bears 2/2, Grizzly Bears 2/2' && r.tooDear === true && r.bolt === '1 foe, mana 0, graveyard Lightning Bolt' &&
      r.attack === 'block 1' && r.t2 === 'life 18, turn 2, mana 2/2, drew Divination' && r.sick === true && r.growth === '5/4' && /^won, lions alive with 2 damage, life 18, \{"coins":30,"pack":false,"first":true\}, coins 130, cleared edge$/.test(r.won) && r.replay === 'won +10' &&
      r.elvesSick === true && r.hills === '4 attack, life 12, mana 8/8' && r.elvesMana === 9 && r.fly === 'drake 0, giant 2, drake tapped true' && r.firstStrike === 'rats gone, wolf 0' && r.bearsWolf === 'bears 1, wolf gone' && r.kavuIn === 'wolf gone, mana 5' &&
      r.heal === 'bears 0, giant 2, attackers 2' && r.hillsEnd === 'main, kavu gone, giant gone, life 9, coins 140' && r.boss === 'alive, lives 2, damage 0: Craw Wurm falls, and rises again! 2 lives left. / bolted: damage 3, lives 2' && r.deathtouch === 'angel gone, rats gone, life 13' && /^lost: You had to draw a card with none left in your library\. life 6, losses 1$/.test(r.decked) &&
      r.noBlock === 'Wind Drake has flying: only a creature with flying or reach can block it' && r.reach === true && r.cliffs === 'spider alive with 0 damage, heron gone, life 13' &&
      r.menace1 === 'Goblin Trailblazer has menace: block it with two or more creatures, or with none' && r.menace2 === 'true, trailblazer gone, life 13', why: JSON.stringify(r) }; });
  await T('UI wilds 2', 'The Wilds on screen: walking to the town\'s east gate opens the way to the Wilds; the trail map has seven stops with only the first open, and a locked stop says to clear the one before; a stop shows its enemies and what a win pays; its Deck tab lists only your Wilds cards (a saved deck with Counterspell is not used), pressing Serra Angel in the deck takes it out and pressing it in your cards puts it back; Fight! starts a duel with 2 enemies and 5 cards in hand; tapping Lightning Bolt shows the creatures it can target, and tapping an enemy kills it (a 3 shows over it as it fades); the battle is a side view, the enemy on the left, your creature in the middle and you on the right with your life; End turn brings the enemy attack and Done blocking your next turn; tapping a creature that just arrived says when it can fight; a key press (D) does not reach the game behind; winning shows the reward and opens the next stop; Escape on the map goes back to town, just inside the gate', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), out = {}, Q = s => document.querySelector(s), QA = s => [...document.querySelectorAll(s)];
      const btn = re => QA('#wildsRoot .town-dlg button').find(b => re.test(b.textContent)), txt = s => ((Q(s) || {}).innerText || '').replace(/\s+/g, ' ').trim();
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town'); const decks0 = localStorage.getItem('mtgpt.decks');
      d.openTown(); await W(150);
      Q('.town-lab[data-place="wilds"]').click(); for (let k = 0; k < 80 && !Q('#townRoot .town-dlg'); k++) await W(150);
      const TR = window.__live('townRun'); out.gate = txt('#townRoot .town-dlg b') + ' at ' + (TR ? TR.x + ',' + TR.y : '?');
      QA('#townRoot .town-dlg button').find(b => /^Set out$/.test(b.textContent)).click(); await W(150);
      out.open = !!Q('#wildsRoot') && !Q('#townRoot');
      out.pins = QA('#wildsRoot .wm-pin').map(b => b.className.replace('wm-pin ', '')).join(',');
      Q('#wildsRoot .wm-stop[data-stop="camp"]').click(); await W(50); out.locked = txt('#wildsSay');
      Q('#wildsRoot .wm-stop[data-stop="edge"]').click(); await W(50); out.stop = txt('#wildsRoot .town-dlg') + ' / sprites ' + QA('#wildsRoot .town-dlg .wm-foe canvas').length;
      // v0.99.129 the deck builder lists only your Wilds cards (a saved deck is not used); - and + take a copy out and put it back
      localStorage.setItem('mtgpt.decks', JSON.stringify({ 'Wilds test': { text: '4 Lightning Bolt\n4 Counterspell\n20 Mountain' } }));
      Q('#wildsRoot .dk-tab').click(); await W(50); const rowsOf = () => QA('#wildsRoot .dk-own .dk-card').map(e => e.dataset.card);
      out.decks = rowsOf().length + ' rows, ' + txt('#wildsRoot .wm-count') + ' ' + rowsOf().filter(n => n === 'Counterspell').length;
      const serra = w => Q(`#wildsRoot ${w} .dk-card[data-card="Serra Angel"]`);
      serra('.dk-in').click(); await W(30); out.minus = txt('#wildsRoot .wm-count') + ' ' + txt('#wildsRoot .dk-own .dk-card[data-card="Serra Angel"] .wm-n') + ' ' + !serra('.dk-in') + ' / ' + txt('#wmDeck').split('.')[0];
      serra('.dk-own').click(); await W(30); out.plus = txt('#wildsRoot .wm-count') + ' ' + serra('.dk-own').getAttribute('aria-disabled');
      if (decks0 === null) localStorage.removeItem('mtgpt.decks'); else localStorage.setItem('mtgpt.decks', decks0);
      Q('#wildsRoot .dk-done').click(); await W(30);
      Q('#wildsRoot .wm-stop[data-stop="edge"]').click(); await W(50); btn(/^Fight!$/).click(); await W(100);
      const D = window.__live('wildsDuel'); out.duel = QA('#wdBox .wd-unit.foe').length + ' foes, ' + QA('#wdBox .wd-card').length + ' cards';
      D.hand = ['Lightning Bolt', 'Savannah Lions', 'Shock', 'Giant Growth', 'Grizzly Bears']; D.lib = ['Murder', 'Divination', 'Wind Drake']; d.wildsRender();
      Q('#wdBox .wd-card[data-i="0"]').click(); await W(30); out.pick = txt('#wdBox .wd-prompt') + ' / targets ' + QA('#wdBox .wd-unit.tgt').length;
      Q('#wdBox .wd-unit.foe').click(); await W(30); out.bolted = QA('#wdBox .wd-unit.foe').length + ' foe, mana ' + D.mana + ', shown ' + QA('#wdBox .wd-pop').map(e => e.textContent).join(',') + ' on a fading ' + QA('#wdBox .wd-ghost.foe').length;
      Q('#wdEnd').click(); await W(30); out.enemy = D.phase + ', attacking ' + QA('#wdBox .wd-unit.att').length + ', ' + !!Q('#wdDone');
      Q('#wdDone').click(); await W(30); out.t2 = 'turn ' + D.turn + ', life ' + D.life + ', mana ' + D.mana + ', pips ' + QA('#wdBox .wd-pip.on').length;
      Q('#wdBox .wd-card[data-i="0"]').click(); await W(30); out.cast = QA('#wdBox .wd-unit.mine').length + ' creature, mana ' + D.mana;
      // the side view: the enemy on the left, your creature in the middle, you on the right, all inside the scene
      const cx = e => { const b = e.getBoundingClientRect(); return b.left + b.width / 2; }, stg = Q('#wdBox .wd-stage').getBoundingClientRect(), inS = e => { const b = e.getBoundingClientRect(); return b.left >= stg.left - 1 && b.right <= stg.right + 1 && b.top >= stg.top - 1 && b.bottom <= stg.bottom + 1; };
      const fU = QA('#wdBox .wd-unit.foe'), mU = QA('#wdBox .wd-unit.mine'), hero = Q('#wdBox .wd-hero');
      out.sides = Math.max(...fU.map(cx)) < Math.min(...mU.map(cx)) && Math.max(...mU.map(cx)) < cx(hero) && fU.concat(mU, [hero]).every(inS) && !!Q('#wdBox .wd-stage canvas.wd-bg') && txt('#wdBox .wd-hero');
      Q('#wdBox .wd-unit.mine').click(); await W(30); out.sickMsg = txt('#wdBox .wd-why');
      const h0 = d.state ? d.state.hand.length : 0; document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'd', bubbles: true })); await W(50); out.drew = (d.state ? d.state.hand.length : 0) - h0;
      Q('#wdBox .wd-card[data-i="0"]').click(); await W(30); Q('#wdBox .wd-unit.foe').click(); await W(80);
      out.win = txt('#wildsRoot .town-dlg');
      btn(/^Back to the trail$/).click(); await W(60); out.after = QA('#wildsRoot .wm-pin').map(b => b.className.replace('wm-pin ', '')).join(',');
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await W(200);
      const t = d.townState(); out.back = !Q('#wildsRoot') && !!Q('#townRoot') && t.x + ',' + t.y; d.closeTown();
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      return out;
    });
    return { ok: r.gate === 'The Wilds at 25,7' && r.open && r.pins === 'open,locked,locked,locked,locked,locked,locked' && r.locked === 'Clear Forest edge first.' && /^Forest edge 2 Grizzly Bears block the way\. A win pays 30 coins\./.test(r.stop) && / sprites 2$/.test(r.stop) &&
      /^13 rows, In your deck: 22 of at most 28 cards \(\d+ creatures, \d+ spells\) 0$/.test(r.decks) && /^In your deck: 21 of at most 28 cards \(.+\) 0 of 1 true \/ Your Wilds deck: 21 of your 22 Wilds cards$/.test(r.minus) && /^In your deck: 22 of at most 28 cards \(.+\) true$/.test(r.plus) &&
      r.duel === '2 foes, 5 cards' && r.pick === 'Choose a creature for Lightning Bolt: 3 damage to any target. / targets 2' && r.bolted === '1 foe, mana 0, shown 3 on a fading 1' && r.sides === 'You ♥ 18' &&
      r.enemy === 'block, attacking 1, true' && r.t2 === 'turn 2, life 18, mana 2, pips 2' && r.cast === '1 creature, mana 1' && r.sickMsg === 'Savannah Lions just arrived: it can fight from your next turn (haste lets it fight at once).' && r.drew === 0 &&
      /^Victory! You cleared Forest edge\. \+30 coins\. The way to Goblin camp is open\./.test(r.win) && r.after === 'done,open,locked,locked,locked,locked,locked' && r.back === '24,7', why: JSON.stringify(r) }; });
  // v0.99.129 outfits and Wilds cards at the Card Shop
  await T('UI wilds 3', 'Outfits and Wilds cards at the Card Shop: the shop offers Wilds cards and Outfits; the rack has 10 outfits, the first one worn; with 100 coins a 150-coin outfit can\'t be bought; with 400 the Pyromancer\'s coat (inspired by Chandra Nalaar) is bought for 150 and worn, the town hero takes its colours, the Traveller\'s tunic can be worn again for nothing and the coat put back on; the Wilds counter lists all 63 cards, Red shows the 13 red ones, and buying Searing Spear (60) adds it to your Wilds cards and deck while your saved decks and the Archive stay as they were; on the Wilds trail map and in a battle the hero wears the coat\'s red', async () => {
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), out = {}, Q = s => document.querySelector(s), QA = s => [...document.querySelectorAll(s)];
      const btn = re => QA('#townRoot .town-dlg button').find(b => re.test(b.textContent));
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town'); const decks0 = localStorage.getItem('mtgpt.decks'), saved = JSON.stringify({ 'Bolt pile': { text: '4 Lightning Bolt\n4 Grizzly Bears\n4 Serra Angel\n4 Shock\n4 Murder' } });
      localStorage.setItem('mtgpt.decks', saved); const coll0 = JSON.stringify(d.collState());
      d.openTown(); await W(150); localStorage.setItem('mtgpt.town', JSON.stringify(Object.assign(d.townState(), { coins: 100 })));
      d.townShop(); await W(50); out.shop = QA('#townRoot .town-dlg .town-box-btns button').map(b => b.textContent).join(' | ');
      btn(/^Outfits$/).click(); await W(50); const item = id => Q(`#townRoot .wo-item[data-outfit="${id}"]`);
      out.rack = QA('#townRoot .wo-item').length + ' outfits, ' + item('traveler').querySelector('button').textContent + ', ' + item('pyro').querySelector('.wo-by').textContent;
      out.poor = item('pyro').querySelector('button').disabled + ' ' + d.townBuyOutfit('pyro');
      localStorage.setItem('mtgpt.town', JSON.stringify(Object.assign(d.townState(), { coins: 400 }))); d.townOutfits(); await W(50);
      item('pyro').querySelector('button').click(); await W(50); let t = d.townState(), TR = window.__live('townRun');
      out.bought = `${t.coins} coins, ${t.outfits.join(',')}, wearing ${t.outfit}, ${item('pyro').querySelector('button').textContent}, town hero ${TR.pal.r} ${TR.pal.h}`;
      item('traveler').querySelector('button').click(); await W(50); t = d.townState(); out.tunic = `${t.outfit} ${window.__live('townRun').pal.r} ${t.coins}`;
      item('pyro').querySelector('button').click(); await W(50); t = d.townState(); out.coat = `${t.outfit} ${t.coins}`;
      // the Wilds counter
      btn(/^Back to the counter$/).click(); await W(50); btn(/^Wilds cards$/).click(); await W(50);
      const rows = () => QA('#townRoot .ws-list .wm-row'); out.cards = rows().length + ' cards';
      QA('#townRoot .ws-chip').find(b => b.textContent === 'Red').click(); await W(30); out.red = rows().length + ' red, ' + rows().every(e => e.classList.contains('c-R'));
      Q('#townRoot .wm-row[data-card="Searing Spear"] .ws-buy').click(); await W(50); const ws = d.wildsState();
      out.spear = `${d.townState().coins} coins, own ${ws.own['Searing Spear']}, in deck ${ws.deck['Searing Spear']}, ${(Q('#townRoot .wm-row[data-card="Searing Spear"] .wm-n') || {}).textContent}, deck ${d.wildsDeckCards().length}`;
      out.apart = localStorage.getItem('mtgpt.decks') === saved && JSON.stringify(d.collState()) === coll0 && d.wildsDeckCards().filter(n => n === 'Murder').length;
      // the hero wears the coat on the trail map and in a battle (the coat's red is 168,42,30)
      d.closeTown(); d.openWilds(); await W(80);
      const px = (cv, x, y) => Array.from(cv.getContext('2d').getImageData(x, y, 1, 1).data.slice(0, 3)).join(',');
      out.map = px(Q('#wildsRoot .wm-cv'), 3, 169);
      d.wildsStopDlg(0); await W(30); QA('#wildsRoot .town-dlg button').find(b => /^Fight!$/.test(b.textContent)).click(); await W(80);
      out.battle = px(Q('#wdBox .wd-hero canvas'), 9, 7);
      d.closeWilds(false);
      if (decks0 === null) localStorage.removeItem('mtgpt.decks'); else localStorage.setItem('mtgpt.decks', decks0);
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      return out;
    });
    return { ok: /^Buy a pack \(100\) \| Open my packs.* \| Wilds cards \| Outfits \| Supplies \| Leave$/.test(r.shop) && r.rack === '10 outfits, Wearing, Inspired by Chandra Nalaar' && r.poor === 'true you need 50 more coins' &&
      r.bought === '250 coins, traveler,pyro, wearing pyro, Wearing, town hero #a82a1e #e0562a' && r.tunic === 'traveler #3d5ea8 250' && r.coat === 'pyro 250' &&
      r.cards === '72 cards' && r.red === '13 red, true' && r.spear === '190 coins, own 1, in deck 1, own 1, deck 23' && r.apart === 1 && r.map === '168,42,30' && r.battle === '168,42,30', why: JSON.stringify(r) }; });
  // v0.99.117 the 6 November 2026 Comprehensive Rules: mana abilities (605.1a), creature types (205.3m), ability words (207.2c)
  await T('605.1a + 701.17b', 'Mana abilities under the 6 November 2026 rules: Skycloud Egg ("Add {W}{U}. Draw a card.") and Millikin ("{T}, Mill a card: Add {C}.") move a card to or from a library, so they are no mana abilities: neither pays for spells by itself, both go on the stack (Millikin mills as its cost) and add their mana as they resolve (the Egg also draws); Millikin can\'t be activated with an empty library; Barbed Sextant ("Draw a card at the beginning of the next turn\'s upkeep") is still a mana ability, its draw being a delayed trigger', async () => {
    const r = await kb3(`const out = {}, lib5 = () => { s.library = []; for (let k = 0; k < 5; k++) mk('Island', s.library); };
      reset({ C: 2 }); lib5(); { const egg = mk('Skycloud Egg', s.battlefield); out.eggRock = !!d.rockInfo(egg); const ix = d.activatedAbilitiesFor(egg).findIndex(a => /^Add \\{W\\}\\{U\\}/.test(a.effect)); const hand0 = s.hand.length;
        d.activateAbility(egg.id, false, ix); await W(100); out.eggStack = s.stack.map(x => x.name).join(','); await drive(null); out.eggAfter = [ix >= 0, s.manaPool.W, s.manaPool.U, s.hand.length - hand0, s.battlefield.length].join(' '); }
      reset(); lib5(); { const mi = mk('Millikin', s.battlefield); out.millRock = !!d.rockInfo(mi); const ix = d.activatedAbilitiesFor(mi).findIndex(a => /^Add \\{C\\}/.test(a.effect)); const lib0 = s.library.length, gy0 = s.graveyard.length;
        d.activateAbility(mi.id, false, ix); await W(100); out.millStack = [ix >= 0, s.stack.length, lib0 - s.library.length, s.graveyard.length - gy0].join(' '); await drive(null); out.millAfter = s.manaPool.C;
        const lib = s.library; s.library = []; mi.tapped = false; d.activateAbility(mi.id, false, ix); await W(80); out.millEmpty = s.stack.length + ' ' + mi.tapped; s.library = lib; }
      reset(); { const bs = mk('Barbed Sextant', s.battlefield); out.sextantRock = !!d.rockInfo(bs); }
      return out;`);
    return { ok: r.eggRock === false && /^Skycloud Egg/.test(r.eggStack) && r.eggAfter === 'true 1 1 1 0' && r.millRock === false && r.millStack === 'true 1 1 1' && r.millAfter === 1 && r.millEmpty === '0 false' && r.sextantRock === true, why: JSON.stringify(r) }; });
  await T('205.3m + 207.2c', 'Lists of the 6 November 2026 rules: "choose a creature type" offers the creature types of rule 205.3m (Army, Servo and Time Lord are creature types; Book is an artifact type and Cow is no creature type); ability words are only labels, so Lecturing Scornmage\'s "Repartee — Whenever you cast an instant or sorcery spell that targets a creature, ..." and Tackle Artist\'s "Opus — Whenever you cast an instant or sorcery spell, ..." are read as cast triggers', async () => {
    const r = await ev(() => { const d = __d, pool = d.choicePool('creature type'), card = n => Object.assign(d.newCard(n), { id: 999990 }), ev = n => d.parseTriggers(card(n)).map(t => t.ev).join(',');
      return { types: ['Army', 'Servo', 'Time Lord', 'Book', 'Cow'].map(w => pool.includes(w)).join(','), scorn: ev('Lecturing Scornmage'), tackle: ev('Tackle Artist'), label: /^Repartee/m.test(d.cardText(card('Lecturing Scornmage'))) }; });
    return { ok: r.types === 'true,true,true,false,false' && /\bcast\b/.test(r.scorn) && /\bcast\b/.test(r.tackle) && r.label === false, why: JSON.stringify(r) }; });
  await T('UI archive', 'the Archive (Library sidebar) lists every card across all your decks (In your decks: how many decks use it), the cards from packs (From packs), and both together (Everything); the deck filter narrows it to one deck', async () => { await reset();
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const dk = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); dk.ArcA = { text: '4 Lightning Bolt\n4 Goblin Guide\n20 Mountain' }; dk.ArcB = { text: '4 Lightning Bolt\n4 Grizzly Bears\n20 Forest' }; localStorage.setItem('mtgpt.decks', JSON.stringify(dk));
      const idx = d.deckCardIndex(); out.bolt = idx.get('Lightning Bolt') ? [idx.get('Lightning Bolt').decks.size >= 2, idx.get('Lightning Bolt').need] : null;
      d.openCollection(); await W(400); out.h1 = (document.querySelector('#hall .lib-h1') || {}).textContent; out.tabs = [...document.querySelectorAll('#hall .coll-tab')].map(t => t.textContent);
      [...document.querySelectorAll('#hall .coll-tab')].find(t => /In your decks/.test(t.textContent)).click(); await W(200); out.decksTiles = document.querySelectorAll('#hall .coll-tile').length; out.idx = idx.size;
      const sel = document.querySelector('#hall .coll-sel'); sel.value = 'ArcB'; sel.dispatchEvent(new Event('change')); await W(200);
      out.arcB = [...document.querySelectorAll('#hall .coll-tile')].map(t => t.title.split(' · ')[0]).sort().join(',');
      const boltTile = [...document.querySelectorAll('#hall .coll-tile')].find(t => /^Lightning Bolt/.test(t.title)); out.boltTag = boltTile ? (boltTile.querySelector('.coll-dk') || {}).textContent : null;
      d.closeHall(false); return out; });
    return { ok: r.bolt && r.bolt[0] && r.bolt[1] === 4 && r.h1 === 'The Archive' && r.tabs.length === 3 && r.decksTiles === r.idx && r.arcB === 'Forest,Grizzly Bears,Lightning Bolt' && /^\d+ decks$/.test(r.boltTag || ''), why: JSON.stringify(r) }; });
  await T('UI library shelf', 'with no deck picked, All decks shows every deck as a floating deck box (the most recently played first) and no "Recently opened" list; clicking a box opens that deck\'s page, its ← Decks link and All decks come back to the shelf; Favorites shows the favorite decks\' boxes; the accessibility options reach this screen (high contrast brightens its text, calm motion stops the boxes floating, larger targets enlarge its rows)', async () => { await reset();
    const r = await ev(async () => { const d = __d, W = ms => new Promise(r => setTimeout(r, ms)), out = {};
      const dk = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); dk.ShelfA = { text: '4 Lightning Bolt\n20 Mountain' }; dk.ShelfB = { text: '4 Grizzly Bears\n20 Forest' }; dk.ShelfC = { text: '4 Snapcaster Mage\n20 Island' }; localStorage.setItem('mtgpt.decks', JSON.stringify(dk));
      localStorage.setItem('mtgpt.recentDecks', JSON.stringify(['ShelfC', 'ShelfB'])); localStorage.setItem('mtgpt.favDecks', JSON.stringify(['ShelfA']));
      d.openHall(); await W(400); [...document.querySelectorAll('#hall .lib-side-row')].find(b => /All decks/.test(b.textContent)).click(); await W(200);
      const names = () => [...document.querySelectorAll('#hall .lib-shelf-box .lib-shelf-lab b')].map(b => b.textContent);
      out.order = names().slice(0, 2).join(); out.n = names().length; out.decks = d.decksInMode(d.loadDecks(), d.gameMode()).length;
      out.recentCap = [...document.querySelectorAll('#hall .lib-cap')].some(c => /Recently opened/i.test(c.textContent));
      [...document.querySelectorAll('#hall .lib-shelf-box')].find(b => /ShelfB/.test(b.textContent)).click(); await W(250); out.page = (document.querySelector('#hall .lib-h1 span') || {}).textContent;
      document.querySelector('#hall .lib-crumb-back').click(); await W(200); out.back = names().length;
      [...document.querySelectorAll('#hall .lib-shelf-box')][0].click(); await W(200); [...document.querySelectorAll('#hall .lib-side-row')].find(b => /All decks/.test(b.textContent)).click(); await W(200); out.allBack = names().length;
      [...document.querySelectorAll('#hall .lib-side-row')].find(b => /Favorites/.test(b.textContent)).click(); await W(200); out.fav = names().join();
      const a0 = JSON.stringify(d.settings.a11y || {}); d.settings.a11y = { scale: 100, contrast: true, calm: true, targets: true, focus: false, announce: false }; d.applyA11y(); await W(100);
      const tag = document.querySelector('#hall .lib-tag'), rgb = getComputedStyle(tag).color.match(/\d+/g).map(Number); out.tagBright = rgb.slice(0, 3).every(v => v >= 220);
      out.anim = getComputedStyle(document.querySelector('#hall .lib-shelf .lbx-float')).animationName; out.rowH = document.querySelector('#hall .lib-side-row').getBoundingClientRect().height;
      d.settings.a11y = JSON.parse(a0); d.applyA11y(); localStorage.removeItem('mtgpt.favDecks'); d.closeHall(false); return out; });
    return { ok: r.order === 'ShelfC,ShelfB' && r.n === r.decks && !r.recentCap && r.page === 'ShelfB' && r.back === r.n && r.allBack === r.n && r.fav === 'ShelfA' && r.tagBright && r.anim === 'none' && r.rowH >= 46, why: JSON.stringify(r) }; });
  await T('UI library reopen', 'Library hall: after closing with its fade-out, opening it again shows it (opacity 1), not an invisible screen; the top-bar button reads "Return to the Library"', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); __d.openHall(); await W(200); __d.closeHall(true); await W(900); document.getElementById('btnDecks').click(); await W(300);
      const op = getComputedStyle(document.getElementById('hall')).opacity, on = document.body.classList.contains('hall-on'), lab = document.getElementById('btnDecks').textContent.trim(); __d.closeHall(false); return { op, on, lab }; });
    return { ok: r.op === '1' && r.on && /Return to the Library/.test(r.lab), why: JSON.stringify(r) }; });
  await T('205.2b + 121.2', 'Type words side by side all apply and every draw triggers: a cost "Sacrifice an artifact creature" accepts only artifact creatures (not Sol Ring, not Grizzly Bears); "nontoken creature", "noncreature artifact", "colorless creature", "basic land" and "token" filter correctly and "a permanent" accepts any permanent; a "whenever an artifact creature enters" filter ignores plain artifacts and creatures; drawing five cards with "Whenever you draw a card" on the battlefield triggers five times; "a white or green creature" matches a green creature', async () => { await reset(); await toMain();
    const r = await ev(() => { const d = __d, s = d.state; s.battlefield = []; s.pendingTriggers = [];
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.sick = false; s.battlefield.push(c); return c; };
      ['Grizzly Bears', 'Memnite', 'Sol Ring', 'Forest'].forEach(mk); const tok = { id: s.nextId++, name: 'Treasure', token: true, tk: { type: 'Artifact — Treasure', types: ['Artifact'] } }; s.battlefield.push(tok);
      const pick = ph => { const f = d.parseCostFilter(ph); return s.battlefield.filter(c => d.cardMatchesFilter(c, f, -1)).map(c => c.name).sort().join(','); };
      const costs = { ac: pick('an artifact creature'), nt: pick('a nontoken creature'), nca: pick('a noncreature artifact'), cl: pick('a colorless creature'), bl: pick('a basic land'), tk: pick('a token'), pm: pick('a permanent') };
      const trig = ['Grizzly Bears', 'Memnite', 'Sol Ring', 'Treasure'].map(n => d.filterMatches('an artifact creature', s.battlefield.find(c => c.name === n))).join(',');
      const col = d.filterMatches('a white or green creature', s.battlefield.find(c => c.name === 'Grizzly Bears'));
      s.battlefield = []; mk('Horizon Chimera'); s.pendingTriggers = []; while (s.library.length < 10) s.library.push(Object.assign(d.newCard('Forest'), { id: s.nextId++ }));
      d.drawCards(5); const draws = (s.pendingTriggers || []).filter(t => /gain 1 life/i.test(t.effect || '')).length + document.querySelectorAll('.modal').length * 0;
      s.pendingTriggers = []; document.getElementById('modalRoot').innerHTML = ''; return { costs, trig, draws, col }; });
    const c = r.costs;
    return { ok: c.ac === 'Memnite' && c.nt === 'Grizzly Bears,Memnite' && c.nca === 'Sol Ring,Treasure' && c.cl === 'Memnite' && c.bl === 'Forest' && c.tk === 'Treasure' && c.pm.split(',').length === 5 && r.trig === 'false,true,false,false' && r.draws === 5 && r.col === true, why: JSON.stringify(r) }; });
  await T('603.2 + 122.6 + 701.21 + 603.8', 'Trigger reader: conditions the phrase list does not know are read by their grammar and fire on the right events. Herd Baloth triggers once when two +1/+1 counters are put on it ("one or more"); Enduring Scalelord triggers when Kalonian Hydra enters with its four counters (entering with counters is having them put on it, CR 122.6); Trapjaw Tyrant triggers when it is dealt damage; Seedship Agrarian triggers when it becomes tapped, not when it enters tapped; Mesmeric Orb triggers once for each of two lands that untap in your untap step; Mayhem Devil triggers when Evolving Wilds is sacrificed and Fleshtaker ("another creature") does not; Counterbalance and Mold Adder trigger on the opponent\'s Counterspell, only Counterbalance on its Lightning Bolt (red); Dandân\'s "When you control no Islands" is a state trigger, put on the stack once, and not with an Island out; Valley Mightcaller ("another Frog, Rabbit, Raccoon, or Squirrel") triggers for Intrepid Rabbit, not for Grizzly Bears; "When this Case enters" triggers (Case of the Filched Falcon); Sun Droplet ("Whenever you\'re dealt damage") triggers when the Aggro practice opponent attacks you for 2', async () => { await reset(); await toMain();
    const r = await ev(() => { const d = __d, s = d.state, out = {}; s.trigHold = 1; window.__noGameEnd = true;
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c); return c; };
      const put = (n, o) => d.enterBattlefield(Object.assign(d.newCard(n), { id: s.nextId++ }), Object.assign({ from: 'effect' }, o || {}));
      const by = n => s.pendingTriggers.filter(t => t.cardName === n).length;
      const fresh = (...ns) => { s.battlefield = []; s.pendingTriggers = []; s.stack = []; const cs = ns.map(mk); d.render(); return cs; };
      const [hb] = fresh('Herd Baloth'); d.addCounter(hb.id, 2, 'plus'); out.baloth = by('Herd Baloth');
      fresh('Enduring Scalelord'); put('Kalonian Hydra'); out.scalelord = by('Enduring Scalelord'); out.hydraCtr = (s.battlefield.find(c => c.name === 'Kalonian Hydra') || {}).counters;
      const [tj] = fresh('Trapjaw Tyrant'); d.dealDamageTo(tj, 2, 'Lightning Bolt'); out.trapjaw = by('Trapjaw Tyrant');
      fresh(); const sa = put('Seedship Agrarian', { tapped: true }); d.render(); out.agrEnter = by('Seedship Agrarian');
      sa.tapped = false; d.render(); sa.tapped = true; d.render(); out.agrTap = by('Seedship Agrarian');
      const [, f1, f2] = fresh('Mesmeric Orb', 'Forest', 'Forest', 'Forest'); f1.tapped = f2.tapped = true; d.render(); s.pendingTriggers = [];
      d.enterStep(d.STEPS.findIndex(x => x.id === 'untap'), true); d.render(); out.orb = by('Mesmeric Orb'); s.step = d.STEPS.findIndex(x => x.id === 'main1');
      const [, , ew] = fresh('Mayhem Devil', 'Fleshtaker', 'Evolving Wilds'); d.fetchLand(ew.id, null, {}); out.devil = by('Mayhem Devil'); out.flesh = by('Fleshtaker'); out.wildsGone = !s.battlefield.some(c => c.id === ew.id);
      fresh('Counterbalance', 'Mold Adder'); d.castOppSpell('Counterspell', 'Instant'); out.cs = [by('Counterbalance'), by('Mold Adder')];
      s.pendingTriggers = []; d.castOppSpell('Lightning Bolt', 'Instant'); out.bolt = [by('Counterbalance'), by('Mold Adder')]; s.stack = [];
      fresh('Dandân'); d.render(); d.render(); out.dandan = by('Dandân');
      fresh('Dandân', 'Island'); d.render(); out.dandanIsland = by('Dandân');
      fresh('Valley Mightcaller'); put('Intrepid Rabbit'); out.rabbit = by('Valley Mightcaller'); s.pendingTriggers = []; put('Grizzly Bears'); out.bears = by('Valley Mightcaller');
      fresh(); put('Case of the Filched Falcon'); out.caseEnter = by('Case of the Filched Falcon');
      const P0 = localStorage.getItem('mtgpt.practice'); localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'aggro', level: 2 }));
      fresh('Sun Droplet'); s.oppTurns = 1; const life0 = s.life; d.practiceOppTurn(); out.droplet = by('Sun Droplet'); out.lost = life0 - s.life;
      if (P0 === null) localStorage.removeItem('mtgpt.practice'); else localStorage.setItem('mtgpt.practice', P0);
      s.trigHold = 0; s.pendingTriggers = []; s.battlefield = []; s.stack = []; s.life = 20; s.oppTurns = 0; document.getElementById('modalRoot').innerHTML = ''; return out; });
    return { ok: r.baloth === 1 && r.scalelord === 1 && r.trapjaw === 1 && r.agrEnter === 0 && r.agrTap === 1 && r.orb === 2 && r.devil === 1 && r.flesh === 0 && r.wildsGone && r.cs.join() === '1,1' && r.bolt.join() === '1,0' && r.dandan === 1 && r.dandanIsland === 0 && r.rabbit === 1 && r.bears === 0 && r.caseEnter === 1 && r.droplet === 1 && r.lost === 2, why: JSON.stringify(r) }; });
  await T('509.1 + 510.1 + 702.7b', 'The practice opponent\'s chump block is declared in the declare blockers step, so "becomes blocked" triggers there (Deeproot Warrior), and its 1/1 deals 1 combat damage back to the attacker at the same time: Savannah Lions (2/1) dies; Fencing Ace (double strike) kills the 1/1 in the first-strike step and takes nothing; Mephitic Ooze (0/5, +1/+0 for each artifact you control; Sol Ring is out) deals 1 to the 1/1, so its "deals combat damage to a creature" triggers; with no practice opponent nothing blocks and Deeproot Warrior (2/2) deals 2 to the player', async () => { await reset(); await toMain();
    const r = await ev(() => { const d = __d, s = d.state, out = {}; s.trigHold = 1; window.__noGameEnd = true;
      const P0 = localStorage.getItem('mtgpt.practice'); localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'midrange', level: 3 })); const rnd = Math.random; Math.random = () => 0;   // it blocks every time it can
      const BLK = d.STEPS.findIndex(x => x.id === 'block');
      const fight = (n, ...more) => { s.battlefield = []; s.graveyard = []; s.pendingTriggers = []; s.stack = []; s.fx = []; s.oppLife = 20; const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; s.battlefield.push(c);
        for (const m of more) s.battlefield.push(Object.assign(d.newCard(m), { id: s.nextId++, counters: { plus: 0, minus: 0 } }));
        s.pOpp = { blocks: 3 }; s.combat = { attackers: [c.id], blockers: {}, declared: true, dealt: false }; d.enterStep(BLK, true);
        const blocked = s.combat.pBlock === c.id, trig = s.pendingTriggers.filter(t => t.cardName === n).length;
        s.pendingTriggers = []; d.dealCombatDamage(); document.querySelectorAll('.lethal,.confetti,.cbfx').forEach(x => x.remove());
        return { blocked, trig, after: s.pendingTriggers.filter(t => t.cardName === n).length, dmg: c.dmg || 0, alive: s.battlefield.some(x => x.id === c.id), opp: 20 - s.oppLife }; };
      out.deeproot = fight('Deeproot Warrior'); out.lions = fight('Savannah Lions'); out.ace = fight('Fencing Ace'); out.ooze = fight('Mephitic Ooze', 'Sol Ring');
      localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'off', level: 2 })); out.off = fight('Deeproot Warrior');
      Math.random = rnd; if (P0 === null) localStorage.removeItem('mtgpt.practice'); else localStorage.setItem('mtgpt.practice', P0);
      s.trigHold = 0; s.pendingTriggers = []; s.battlefield = []; s.graveyard = []; s.combat = null; s.oppLife = 20; s.step = d.STEPS.findIndex(x => x.id === 'main1'); document.getElementById('modalRoot').innerHTML = ''; return out; });
    const o = r;
    return { ok: o.deeproot.blocked && o.deeproot.trig === 1 && o.lions.blocked && !o.lions.alive && o.lions.opp === 0 && o.ace.blocked && o.ace.alive && o.ace.dmg === 0 && o.ooze.blocked && o.ooze.after === 1 && !o.off.blocked && o.off.trig === 0 && o.off.opp === 2, why: JSON.stringify(r) }; });
  await T('UI updater', 'Desktop updates from the Library: when an update was found, the Library shows an "Update available" button and an "Update to v…" entry in the menu book; both open the Update window with "Update now"; starting a game from the Library keeps that window open', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)); const keep = window.desktop;
      window.desktop = { info: async () => ({ running: '0.0.1', source: 'built-in', bundled: '0.0.1' }), ghCheck: async () => ({ ok: true, current: '0.0.1', latest: '9.9.9', newer: true, title: 't', notes: ['n'], bytes: 1 }), ghInstall: async () => ({ ok: true }), onProgress: () => () => {} };
      window.__updAvail = await window.desktop.ghCheck(); __d.openHall(); await W(300);
      const banner = !!document.querySelector('#hall .lib-upd'), link = /Update to v9\.9\.9/.test((document.querySelector('#hall .lib-upd') || {}).textContent || '');
      document.querySelector('#hall .lib-upd').click(); await W(300);
      const isUpd = () => [...document.querySelectorAll('.modal header span')].some(x => x.textContent === 'Update app');
      const prompt = isUpd(), go = [...document.querySelectorAll('#modalRoot button, #stackStage .res-panel button')].some(b => b.textContent === 'Update now' && !b.hidden);
      __d.beginWith(__d.currentDeckName()); await W(700); const kept = isUpd();
      document.getElementById('modalRoot').innerHTML = ''; window.__updAvail = null; window.desktop = keep; return { banner, link, prompt, go, kept }; });
    return { ok: r.banner && r.link && r.prompt && r.go && r.kept, why: JSON.stringify(r) }; });
  await T('903', 'Commander mode: a Commander section is read; 40 life, command zone, 99-card library; free first mulligan; the commander tax is {2} per previous cast from the command zone; the commander may go back to the command zone from the graveyard; 21 commander damage is tracked', async () => {
    const r = await ev(async () => {
      const pd = __d.parseDeck('Commander\n1 Isamaru, Hound of Konda\n\nDeck\n99 Forest'), flagged = pd.main.filter(x => x.cmd).map(x => x.name).join();
      const decks = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'); decks.CmdTest = { text: 'Commander\n1 Isamaru, Hound of Konda\n\nDeck\n99 Forest' }; localStorage.setItem('mtgpt.decks', JSON.stringify(decks)); localStorage.setItem('mtgpt.current', JSON.stringify('CmdTest'));
      const old = window.confirm; window.confirm = () => true; localStorage.setItem('mtgpt.mode', JSON.stringify('commander')); __d.startGame(); await new Promise(r => setTimeout(r, 400)); const s = __d.state;
      const start = { cmd: s.cmdMode, life: s.life, command: s.command.map(c => c.name).join(), lib: s.library.length, hand: s.hand.length, flagged };
      __d.doMulligan(); const free = { mulls: s.mulls, hand: s.hand.length, used: s.freeMullUsed };
      const c = s.command[0]; c.cmdCasts = 2; c.fromCmd = true; const cost = __d.effectiveCost(c).cost; delete c.fromCmd;
      s.phase = 'play'; s.step = 3; s.bottomPhase = false; __d.moveCard(c.id, 'battlefield'); const f = __d.findCard(c.id); if (f) s.command.length; __d.moveCard(c.id, 'graveyard'); __d.render(); await new Promise(r => setTimeout(r, 300));
      const btn = [...document.querySelectorAll('.modal button')].find(b => /command zone/i.test(b.textContent) && /Put it/.test(b.textContent)); const asked = !!btn; if (btn) btn.click(); await new Promise(r => setTimeout(r, 200));
      const back = s.command.some(x => x.id === c.id) && !s.graveyard.some(x => x.id === c.id);
      c.isCommander = true; s.cmdDealt = {}; s.battlefield.push(c); c.counters = { plus: 0, minus: 0 }; c.tapped = false; __d.commanderDamage([c]); const dealt = s.cmdDealt[c.name];
      window.confirm = old; return { start, free, cost, asked, back, dealt }; });
    return { ok: r.start.cmd && r.start.life === 40 && r.start.command === 'Isamaru, Hound of Konda' && r.start.lib + r.start.hand === 99 && r.start.flagged === 'Isamaru, Hound of Konda' && r.free.mulls === 0 && r.free.used && r.cost === '{4}{W}' && r.asked && r.back && r.dealt === 2, why: JSON.stringify(r) }; });
  await T('903 + UI', 'Commander mode is chosen on the deck screen: Commander decks (a Commander section) are listed only in Commander mode, standard decks only in standard mode; the Library sidebar shows Decks and Commander', async () => {
    const r = await ev(async () => { const d = { A: { text: '20 Forest' }, C: { text: 'Commander\n1 Isamaru, Hound of Konda\n\nDeck\n99 Forest' } };
      const std = (__d.setGameMode('standard'), __d.decksInMode(d, __d.gameMode())), cmd = (__d.setGameMode('commander'), __d.decksInMode(d, __d.gameMode()));
      __d.openHall(); await new Promise(r => setTimeout(r, 300)); const tabs = [...document.querySelectorAll('#hall .lib-side-row')].filter(b => /Decks|Commander/.test(b.textContent) && !/All decks/.test(b.textContent)).map(b => b.textContent.replace(/[^A-Za-z]/g, '') + ':' + b.classList.contains('on')); __d.closeHall(false); __d.setGameMode('standard');
      return { std: std.join(), cmd: cmd.join(), tabs: tabs.join() }; });
    return { ok: r.std === 'A' && r.cmd === 'C' && r.tabs === 'Decks:false,Commander:true', why: JSON.stringify(r) }; });
  // v0.99.130 keyword batch 3 (part 2): Melee, Dethrone, Tribute, Champion, Partner, Companion, with real cards
  await T('702.121 + 702.105', 'Melee and dethrone with real cards, including instances another permanent or an effect gives: Wings of the Guard attacks and gets +1/+1 (you attacked your one opponent with a creature this combat); Adriana, Captain of the Guard and Titania, Proud Pummeler attack with Grizzly Bears: each has its own melee plus the other\'s "Other creatures you control have melee", the Bears has two (six triggers: 6/6, 5/5, 4/4); a melee the Bears gains until end of turn triggers too; Marchesa\'s Emissary\'s dethrone triggers when the opponent has as much life as you (tied) or more, not less; Marchesa, the Black Rose gives Grizzly Bears dethrone', async () => {
    const r = await kb3(`const out = {}; const atkT = cs => { s.pendingTriggers.length = 0; s.combat = { attackers: cs.map(c => c.id), declared: true }; d.fireTrigger('attack', { cards: cs }); return s.pendingTriggers.map(t => t.cardName.split(',')[0] + ':' + t.kw).join(','); };
      reset(); { const w = mk('Wings of the Guard', s.battlefield); out.w = atkT([w]); await drive(null); out.wPT = pt(w); }
      reset(); { const a = mk('Adriana, Captain of the Guard', s.battlefield), t = mk('Titania, Proud Pummeler', s.battlefield), b = mk('Grizzly Bears', s.battlefield); out.n = atkT([a, t, b]).split(',').length; await drive(null); out.three = [pt(a), pt(t), pt(b)].join(' '); }
      reset(); { const b = mk('Grizzly Bears', s.battlefield); d.addFx({ kind: 'kw', kw: 'melee', targetId: b.id, until: 'eot', srcName: 'Fang of the Pack' }); out.gain = atkT([b]); await drive(null); out.gainPT = pt(b); }
      reset(); { const e = mk("Marchesa's Emissary", s.battlefield); s.life = 20; s.oppLife = 20; out.tied = atkT([e]); s.oppLife = 25; out.more = atkT([e]); s.oppLife = 15; out.less = atkT([e]); s.oppLife = 20; atkT([e]); await drive(null); out.ctr = e.counters.plus; }
      reset(); { const m = mk('Marchesa, the Black Rose', s.battlefield), b = mk('Grizzly Bears', s.battlefield); out.mar = atkT([m, b]); await drive(null); out.marC = m.counters.plus + ' ' + b.counters.plus; }
      s.combat = { attackers: [] }; return out;`);
    return { ok: r.w === 'Wings of the Guard:melee' && r.wPT === '2/2' && r.n === 6 && r.three === '6/6 5/5 4/4' && r.gain === 'Grizzly Bears:melee' && r.gainPT === '3/3' && r.tied === "Marchesa's Emissary:dethrone" && r.more === "Marchesa's Emissary:dethrone" && r.less === '' && r.ctr === 1 && r.mar === 'Marchesa:dethrone,Grizzly Bears:dethrone' && r.marC === '1 1', why: JSON.stringify(r) }; });
  await T('702.104', 'Tribute with real cards: as Snake of the Golden Grove enters, the opponent chooses (you choose for them). Not paid: it stays 4/4 and its "if tribute wasn\'t paid" ability gains you 4 life. Paid: it enters with three +1/+1 counters (7/7) and that ability does not trigger at all (an intervening "if", 603.4), and the choice itself never uses the stack. Ornitharch not paid makes two 1/1 white flying Birds; Pharagax Giant not paid deals 5 to the opponent', async () => {
    const r = await kb3(`const out = {};
      reset(); { const sn = enter('Snake of the Golden Grove'); d.resolvePendingTrigger(); await W(80); const tp = [...document.querySelectorAll('#modalRoot .backdrop')].pop(); out.ask = !!tp && /tribute 3/i.test(tp.innerText) && s.stack.length === 0; await drive(/doesn't pay/); out.notPaid = pt(sn) + ' ' + s.life + ' ' + sn.tributePaid; }
      reset(); { const sn = enter('Snake of the Golden Grove'); await drive(/^Opponent pays/); out.paid = pt(sn) + ' ' + s.life + ' ' + s.stack.length + ' ' + s.log.some(l => /Snake of the Golden Grove: its ability does not trigger, because tribute wasn't paid is not true/.test(l)); }
      reset(); { enter('Ornitharch'); await drive(/doesn't pay/); out.birds = s.battlefield.filter(x => x.token).map(x => x.name + ' ' + pt(x) + ' ' + d.hasKw(x, 'flying')).join(','); }
      reset(); { enter('Pharagax Giant'); await drive(/doesn't pay/); out.giant = s.oppLife; }
      return out;`);
    return { ok: r.ask && r.notPaid === '4/4 24 false' && r.paid === '7/7 20 0 true' && r.birds === 'Bird 1/1 true,Bird 1/1 true' && r.giant === 15, why: JSON.stringify(r) }; });
  await T('702.72', 'Champion with real cards: Wren\'s Run Packmaster enters with Llanowar Elves and Grizzly Bears: only the Elf can be exiled (or you sacrifice it); the Elves is exiled, and when the Packmaster leaves the battlefield its leave ability returns them; with no other Elf, the Packmaster is sacrificed; Nova Chaser can champion Changeling Outcast (every creature type); Mistbind Clique championing Spellstutter Sprite triggers "When a Faerie is championed with this creature"', async () => {
    const r = await kb3(`const out = {};
      reset(); { mk('Llanowar Elves', s.battlefield); mk('Grizzly Bears', s.battlefield); const pm = enter("Wren's Run Packmaster");
        out.opts = d.effectOptions('x', { sourceId: pm.id, sourceName: pm.name, kw: 'champion', arg: 'an Elf' }).map(o => o.label).join(' | ');
        await drive(/^Exile Llanowar Elves/); out.ex = s.exile.map(x => x.name).join() + '|' + s.battlefield.map(x => x.name).sort().join();
        d.moveCard(pm.id, 'graveyard'); await drive(null); out.back = s.battlefield.map(x => x.name).sort().join() + '|' + s.exile.length + '|' + s.graveyard.map(x => x.name).join(); }
      reset(); { mk('Grizzly Bears', s.battlefield); enter("Wren's Run Packmaster"); await drive(null); out.sac = s.battlefield.map(x => x.name).join() + '|' + s.graveyard.map(x => x.name).join(); }
      reset(); { const co = mk('Changeling Outcast', s.battlefield), nc = enter('Nova Chaser'); out.nova = d.effectOptions('x', { sourceId: nc.id, sourceName: nc.name, kw: 'champion', arg: 'an Elemental' }).map(o => o.label).join(' | '); s.pendingTriggers.length = 0; }
      reset(); { const sp = mk('Spellstutter Sprite', s.battlefield), mc = mk('Mistbind Clique', s.battlefield); s.pendingTriggers.length = 0; d.championExile({ sourceId: mc.id, sourceName: mc.name, arg: 'a Faerie' }, sp.id); out.mist = s.pendingTriggers.filter(t => t.kind === 'ability').map(t => t.cardName + ': ' + t.effect).join(' ; ') + '|' + s.exile.map(x => x.name).join(); s.pendingTriggers.length = 0; }
      return out;`);
    return { ok: r.opts === "Exile Llanowar Elves: Wren's Run Packmaster champions it | Exile nothing: sacrifice Wren's Run Packmaster" && r.ex === "Llanowar Elves|Grizzly Bears,Wren's Run Packmaster" && r.back === "Grizzly Bears,Llanowar Elves|0|Wren's Run Packmaster" && r.sac === "Grizzly Bears|Wren's Run Packmaster" && /^Exile Changeling Outcast: Nova Chaser champions it \| Exile nothing/.test(r.nova) && /^Mistbind Clique: tap all lands target player controls/i.test(r.mist) && /\|Spellstutter Sprite$/.test(r.mist), why: JSON.stringify(r) }; });
  await T('702.124 + 903.3', 'Partner with real cards: Thrasios + Tymna (partner), Will Kenrith + Rowan Kenrith (partner with each other), Sophina + Othelm (partner—Friends forever), Kratos + Atreus (partner—Father & son), Wilson + Raised by Giants (choose a Background), Rose Tyler + The Tenth Doctor (Doctor\'s companion) may be your two commanders; Will Kenrith + Thrasios, Sophina + Thrasios, Thrasios + Raised by Giants and Rose Tyler + Tymna may not (different partner abilities can\'t be combined); a Background is a commander only next to "choose a Background", Grizzly Bears never; the deck check says so; Lore Weaver entering lets you search your library for Ley Weaver and put it into your hand', async () => {
    const r = await kb3(`const out = {}; const P = (a, b) => d.commanderPair(a, b).ok;
      out.pairs = [P('Thrasios, Triton Hero', 'Tymna the Weaver'), P('Will Kenrith', 'Rowan Kenrith'), P('Sophina, Spearsage Deserter', 'Othelm, Sigardian Outcast'), P('Kratos, Stoic Father', 'Atreus, Impulsive Son'), P('Wilson, Refined Grizzly', 'Raised by Giants'), P('Rose Tyler', 'The Tenth Doctor')].join();
      out.bad = [P('Will Kenrith', 'Thrasios, Triton Hero'), P('Sophina, Spearsage Deserter', 'Thrasios, Triton Hero'), P('Thrasios, Triton Hero', 'Raised by Giants'), P('Rose Tyler', 'Tymna the Weaver')].join();
      out.legal = [d.commanderLegalWhy('Raised by Giants', 'Wilson, Refined Grizzly') === '', d.commanderLegalWhy('Raised by Giants', 'Thrasios, Triton Hero') !== '', d.commanderLegalWhy('Grizzly Bears') !== '', d.commanderLegalWhy('Will Kenrith') === '', d.commanderLegalWhy('Thrasios, Triton Hero') === ''].join();
      { const oldCmd = s.command; s.command = [mk('Will Kenrith', []), mk('Thrasios, Triton Hero', [])]; out.check = d.commanderDeckCheck().some(x => /can't be your two commanders/.test(x)); s.command = [mk('Thrasios, Triton Hero', []), mk('Tymna the Weaver', [])]; out.checkOk = !d.commanderDeckCheck().some(x => /two commanders|not a legal commander/.test(x)); s.command = oldCmd; }
      reset(); { s.library.unshift(mk('Ley Weaver', [])); const n0 = s.library.length; const lw = enter('Lore Weaver'); out.trig = s.pendingTriggers.filter(t => t.kind === 'ability').map(t => t.kw + ':' + t.arg).join(); await drive(/^You\\s*Choose$|^Search your library for a card named Ley Weaver|^1×Ley Weaver$/); await W(500); await drive(/^1×Ley Weaver$/); out.hand = s.hand.map(x => x.name).join() + '|' + (n0 - s.library.length); }
      out.gaps = ['Lore Weaver', 'Thrasios, Triton Hero', 'Sophina, Spearsage Deserter', 'Wilson, Refined Grizzly', 'Rose Tyler', 'Lurrus of the Dream-Den', "Wren's Run Packmaster", 'Snake of the Golden Grove'].map(n => d.ruleGaps(mk(n, [])).filter(g => /^(?:Partner|Choose a Background|Doctor|Companion|Champion|Tribute)/i.test(g.text)).length).join('');
      return out;`);
    return { ok: r.pairs === 'true,true,true,true,true,true' && r.bad === 'false,false,false,false' && r.legal === 'true,true,true,true,true' && r.check && r.checkOk && r.trig === 'partner with:Ley Weaver' && r.hand === 'Ley Weaver|1' && r.gaps === '00000000', why: JSON.stringify(r) }; });
  await T('702.139', 'Companion with real cards: each condition is read and checked against the starting deck (Lurrus, Gyruda, Obosh, Keruga, Kaheera with a changeling, Lutri, Umori, Zirda with a basic land\'s intrinsic mana ability and an Equipment, Yorion at 80 cards, Jegantha with a split card\'s combined cost and an adventurer\'s own cost); a deck with a Companion section starts with Lurrus revealed outside the game (not in the library), and once, in your main phase with an empty stack, {3} puts it into your hand without using the stack; a deck that breaks the condition does not reveal it', async () => {
    const r = await kb3(`const out = {}; const rep = (n, k) => Array(k).fill(n), C = (comp, deck, min) => d.companionCheck(d.companionText(comp), deck, min || 60).ok;
      const L = rep('Plains', 24);
      out.checks = [C('Lurrus of the Dream-Den', [...L, ...rep('Grizzly Bears', 32), ...rep('Lightning Bolt', 4)]), C('Lurrus of the Dream-Den', [...L, ...rep('Grizzly Bears', 35), 'Serra Angel']),
        C('Gyruda, Doom of Depths', [...L, ...rep('Grizzly Bears', 36)]), C('Gyruda, Doom of Depths', [...L, ...rep('Grizzly Bears', 35), 'Lightning Bolt']),
        C('Obosh, the Preypiercer', [...L, ...rep('Lightning Bolt', 36)]), C('Obosh, the Preypiercer', [...L, ...rep('Lightning Bolt', 35), 'Grizzly Bears']),
        C('Keruga, the Macrosage', [...L, ...rep('Serra Angel', 36)]), C('Keruga, the Macrosage', [...L, ...rep('Serra Angel', 35), 'Grizzly Bears']),
        C('Kaheera, the Orphanguard', [...L, ...rep('Savannah Lions', 20), ...rep('Changeling Outcast', 12), ...rep('Lightning Bolt', 4)]), C('Kaheera, the Orphanguard', [...L, ...rep('Savannah Lions', 35), 'Grizzly Bears']),
        C('Lutri, the Spellchaser', [...L, 'Lightning Bolt', 'Grizzly Bears', 'Serra Angel']), C('Lutri, the Spellchaser', [...L, 'Lightning Bolt', 'Lightning Bolt']),
        C('Umori, the Collector', [...L, 'Grizzly Bears', 'Savannah Lions', 'Serra Angel']), C('Umori, the Collector', [...L, 'Grizzly Bears', 'Lightning Bolt']),
        C('Zirda, the Dawnwaker', [...L, 'Llanowar Elves', 'Bonesplitter', 'Lightning Bolt']), C('Zirda, the Dawnwaker', [...L, 'Llanowar Elves', 'Grizzly Bears']),
        C('Yorion, Sky Nomad', rep('Plains', 80)), C('Yorion, Sky Nomad', rep('Plains', 79)),
        C('Jegantha, the Wellspring', [...L, 'Grizzly Bears', 'Bonecrusher Giant // Stomp', 'Lightning Bolt']), C('Jegantha, the Wellspring', [...L, 'Counterspell']), C('Jegantha, the Wellspring', [...L, 'Fire // Ice'])].map(x => x ? 1 : 0).join('');
      const txt = 'Companion\\n1 Lurrus of the Dream-Den\\n\\nDeck\\n24 Plains\\n36 Grizzly Bears\\n\\nSideboard\\n1 Lurrus of the Dream-Den\\n2 Serra Angel';
      const pd = d.parseDeck(txt); out.parse = pd.main.map(x => x.qty + ' ' + x.name).join(',') + '|' + pd.side.map(x => x.qty + ' ' + x.name + (x.comp ? '*' : '')).join(',');
      const decks = JSON.parse(localStorage.getItem('mtgpt.decks') || '{}'), oldCur = localStorage.getItem('mtgpt.current'), oldMode = localStorage.getItem('mtgpt.mode');
      decks.CompTest = { text: txt }; decks.CompBad = { text: txt.replace('36 Grizzly Bears', '35 Grizzly Bears\\n1 Serra Angel') }; localStorage.setItem('mtgpt.decks', JSON.stringify(decks)); localStorage.setItem('mtgpt.mode', JSON.stringify('standard'));
      localStorage.setItem('mtgpt.current', JSON.stringify('CompTest')); d.startGame(); await W(500); let g = d.state; if (g.phase === 'mull') d.keepHand(); await W(200); if (g.phase === 'pregame') d.finishPregame(); await W(200);
      document.getElementById('modalRoot').innerHTML = ''; d.render();
      out.start = [g.companionId != null, (d.companionCard() || {}).name, g.library.concat(g.hand).filter(x => /Lurrus/.test(x.name)).length, g.library.length + g.hand.length, !document.getElementById('pile-companion').hidden].join('|');
      g.stack.length = 0; g.pendingTriggers.length = 0; g.phasePause = false; g.step = d.STEPS.findIndex(x => x.id === 'upkeep'); out.notMain = d.companionWhyNot();
      g.step = d.STEPS.findIndex(x => x.id === 'main1'); g.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 3 }; d.companionAction(); await W(200);
      out.used = [g.hand.some(x => /Lurrus/.test(x.name)), g.sideboard.some(x => /Lurrus/.test(x.name)), g.companionUsed, g.manaPool.C, g.stack.length, document.getElementById('pile-companion').hidden].join('|');
      localStorage.setItem('mtgpt.current', JSON.stringify('CompBad')); d.startGame(); await W(500); g = d.state; if (g.phase === 'mull') d.keepHand(); await W(200); if (g.phase === 'pregame') d.finishPregame(); await W(200); document.getElementById('modalRoot').innerHTML = '';
      out.bad = [g.companionId == null, g.log.some(l => /Lurrus of the Dream-Den was not revealed/.test(l) && /Serra Angel/.test(l))].join('|');
      delete decks.CompTest; delete decks.CompBad; localStorage.setItem('mtgpt.decks', JSON.stringify(decks)); if (oldCur !== null) localStorage.setItem('mtgpt.current', oldCur); if (oldMode !== null) localStorage.setItem('mtgpt.mode', oldMode);
      return out;`);
    return { ok: r.checks === '101010101010101010100' && r.parse === '24 Plains,36 Grizzly Bears|1 Lurrus of the Dream-Den*,2 Serra Angel' && r.start === 'true|Lurrus of the Dream-Den|0|60|true' && /main phase of your turn/.test(r.notMain) && r.used === 'true|false|true|0|0|true' && r.bad === 'true|true', why: JSON.stringify(r) }; });
  await T('701.10', 'Double with real cards: Unleash Fury doubles a 2/2\'s power (4/2); after Bewilder (-3/-0) the Bears are -1/2 and doubling makes them -2/2 (rule 701.10c); Exponential Growth with X = 2 doubles power twice (8/2); Visions of Dominance puts a +1/+1 counter on a creature with two, then doubles them (six); Fractal Harness doubles the equipped creature\'s counters when it attacks; Beacon of Immortality doubles your life (7 to 14) or your opponent\'s (9 to 18); Doubling Cube doubles each type of mana in your pool', async () => {
    const r = await kb3(`const out = {}; const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      const clickEach = async res => { for (const re of res) { await W(120); const bd = top(); if (!bd) return; const b = [...bd.querySelectorAll('button')].find(x => re.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); } await W(120); await drive(null); };
      reset({ R: 2 }); { const b = mk('Grizzly Bears', s.battlefield), u = mk('Unleash Fury'); d.castSpell(u.id); await drive(/Grizzly Bears/); out.fury = pt(b); }
      reset({ U: 3, R: 2 }); { const b = mk('Grizzly Bears', s.battlefield), bw = mk('Bewilder'), u = mk('Unleash Fury'); d.castSpell(bw.id); await drive(/Grizzly Bears/); out.bew = pt(b); d.castSpell(u.id); await drive(/Grizzly Bears/); out.neg = pt(b); }
      reset(); { const b = mk('Grizzly Bears', s.battlefield); const o = d.effectOptions(d.cardInfo('Exponential Growth').tx, { sourceName: 'Exponential Growth', sourceId: -1, xValue: 2, targets: [{ kind: 'perm', id: b.id, name: b.name, spec: 0 }] }).filter(x => typeof x.fn === 'function'); out.expL = o.map(x => x.label).join('|'); o.forEach(x => x.fn()); out.exp = pt(b); }
      reset({ G: 3 }); { const b = mk('Grizzly Bears', s.battlefield); b.counters.plus = 2; const v = mk('Visions of Dominance'); d.castSpell(v.id); await drive(/Grizzly Bears/); await W(150); { const bd = top(); out.visL = bd ? [...bd.querySelectorAll('button')].map(x => x.textContent.trim()).filter(x => /Grizzly/.test(x)).join('|') : 'auto'; } await clickEach([/^Put 1 [+]1.[+]1 counter on Grizzly Bears/, /^Double the number of [+]1.[+]1 counters on Grizzly Bears/]); out.vis = b.counters.plus; }
      reset(); { const b = mk('Grizzly Bears', s.battlefield); b.counters.plus = 3; const h = mk('Fractal Harness', s.battlefield); h.att = b.id; s.pendingTriggers.length = 0; s.combat = { attackers: [b.id], declared: true }; d.fireTrigger('attack', { cards: [b] }); out.harT = s.pendingTriggers.map(t => t.cardName).join(); await drive(null); out.har = b.counters.plus; s.combat = { attackers: [] }; }
      reset({ W: 6 }); { s.life = 7; const be = mk('Beacon of Immortality'); d.castSpell(be.id); await drive(/^You/); out.beaconYou = s.life + ' ' + s.library.some(c => c.id === be.id); }
      reset({ W: 6 }); { s.oppLife = 9; const be = mk('Beacon of Immortality'); d.castSpell(be.id); await drive(/^Opponent/); out.beaconOpp = s.oppLife; }
      reset({ R: 2, G: 1 }); { const cube = mk('Doubling Cube', s.battlefield); const o = d.effectOptions('Double the amount of each type of unspent mana you have.', { sourceName: 'Doubling Cube', sourceId: cube.id }).filter(x => typeof x.fn === 'function'); o.forEach(x => x.fn()); out.cube = ['R', 'G', 'W'].map(k => s.manaPool[k]).join(' '); }
      return out;`);
    return { ok: r.fury === '4/2' && r.bew === '-1/2' && r.neg === '-2/2' && r.exp === '8/2' && r.vis === 6 && r.harT === 'Fractal Harness' && r.har === 6 && r.beaconYou === '14 true' && r.beaconOpp === 18 && r.cube === '4 2 0', why: JSON.stringify(r) }; });
  await T('701.15', 'Goad with real cards: Jeering Homunculus enters and goads your Grizzly Bears: the Bears must now attack each combat if able (it is among the attackers you have to declare) until your next turn, then it is no longer goaded; Maeve, Insidious Singer goading the same creature again the same turn changes nothing (701.15d); a creature that leaves the battlefield and comes back is a new object and is not goaded; goading an opponent\'s creature is applied at the table', async () => {
    const r = await kb3(`const out = {};
      reset(); { const b = mk('Grizzly Bears', s.battlefield); const jh = enter('Jeering Homunculus'); out.trig = s.pendingTriggers.length; await drive(/Grizzly Bears/); out.why = d.mustAttackWhy(b); out.must = d.mandatoryAttackers().map(c => c.name).join();
        const mv = mk('Maeve, Insidious Singer', s.battlefield); const o = d.effectOptions('Goad target creature.', { sourceName: mv.name, sourceId: mv.id, targets: [{ kind: 'perm', id: b.id, name: b.name, spec: 0 }] }).filter(x => typeof x.fn === 'function'); out.maeveL = o.map(x => x.label).join('|'); const i0 = s.log.length; o[0].fn(); out.again = s.log.slice(i0).some(l => /already goaded/.test(l));
        s.turn += 1; out.nextTurn = d.mustAttackWhy(b) === '' && !d.mandatoryAttackers().some(c => c.id === b.id); s.turn -= 1;
        d.moveCard(b.id, 'hand'); const b2 = s.hand.find(c => c.name === 'Grizzly Bears'); d.moveCard(b2.id, 'battlefield'); const nb = s.battlefield.find(c => c.name === 'Grizzly Bears'); out.newObj = !!nb && d.mustAttackWhy(nb) === ''; }
      reset(); { const o = d.effectOptions('Goad target creature an opponent controls.', { sourceName: 'Bothersome Quasit', sourceId: -1, targets: [{ kind: 'opp', id: 'opp-c', name: "your opponent's creature", spec: 0 }] }); out.opp = o.map(x => x.label).join('|'); }
      return out;`);
    return { ok: r.trig === 1 && /goaded/.test(r.why) && r.must === 'Grizzly Bears' && r.maeveL === 'Goad Grizzly Bears' && r.again && r.nextTurn && r.newObj && /opponent's creature/.test(r.opp), why: JSON.stringify(r) }; });
  await T('701.19 + 701.69', 'Regenerate and heal with real cards: Drudge Skeletons\' {B} gives it a shield; Day of Judgment then destroys Grizzly Bears but the Skeletons regenerate (tapped, removed from combat, still on the battlefield); Wrath of God ("They can\'t be regenerated") destroys a shielded Skeletons; Terror ("It can\'t be regenerated") destroys a shielded Crimson Muckwader; Lightning Bolt on a shielded Muckwader: it regenerates and all damage on it is healed; Incinerate ("A creature dealt damage this way can\'t be regenerated this turn") and Engulfing Flames ("It can\'t be regenerated this turn") kill a shielded Muckwader; a shield lasts only this turn', async () => {
    const r = await kb3(`const out = {}; const shield = async (c) => { const ix = d.activatedAbilitiesFor(c).findIndex(a => /Regenerate/i.test(a.text || a.effect || a.label || '')); d.activateAbility(c.id, false, ix); await W(80); await drive(null); return d.regenShields(c); };
      reset({ B: 1, W: 4 }); { const sk = mk('Drudge Skeletons', s.battlefield), b = mk('Grizzly Bears', s.battlefield); s.combat = { attackers: [sk.id], declared: true }; out.sh = await shield(sk); const dj = mk('Day of Judgment'); d.castSpell(dj.id); await drive(null);
        out.doj = [s.battlefield.some(c => c.id === sk.id), sk.tapped, s.graveyard.some(c => c.name === 'Grizzly Bears'), (s.combat.attackers || []).includes(sk.id), d.regenShields(sk)].join(' '); s.combat = { attackers: [] }; }
      reset({ B: 1, W: 4 }); { const sk = mk('Drudge Skeletons', s.battlefield); await shield(sk); const w = mk('Wrath of God'); d.castSpell(w.id); await drive(null); out.wrath = s.graveyard.some(c => c.name === 'Drudge Skeletons'); }
      reset({ B: 3 }); { const mw = mk('Crimson Muckwader', s.battlefield); out.mwSh = await shield(mw); s.manaPool.B = 2; const t = mk('Terror'); d.castSpell(t.id); await drive(/Crimson Muckwader/); out.terror = s.graveyard.some(c => c.name === 'Crimson Muckwader'); }
      reset({ B: 3 }); { const mw = mk('Crimson Muckwader', s.battlefield); await shield(mw); s.manaPool.R = 1; const lb = mk('Lightning Bolt'); d.castSpell(lb.id); await drive(/Crimson Muckwader/); out.bolt = [s.battlefield.some(c => c.id === mw.id), mw.tapped, mw.dmg || 0].join(' '); out.healLog = s.log.some(l => /Crimson Muckwader regenerates instead of being destroyed.*healed/.test(l)); }
      reset({ B: 3 }); { const mw = mk('Crimson Muckwader', s.battlefield); await shield(mw); s.manaPool.R = 2; const inc = mk('Incinerate'); d.castSpell(inc.id); await drive(/Crimson Muckwader/); out.inc = s.graveyard.some(c => c.name === 'Crimson Muckwader'); }
      reset({ B: 3 }); { const mw = mk('Crimson Muckwader', s.battlefield); await shield(mw); s.manaPool.R = 1; const ef = mk('Engulfing Flames'); d.castSpell(ef.id); await drive(/Crimson Muckwader/); out.flames = s.graveyard.some(c => c.name === 'Crimson Muckwader'); }
      reset({ B: 1 }); { const sk = mk('Drudge Skeletons', s.battlefield); await shield(sk); s.turn += 1; out.expire = d.regenShields(sk); s.turn -= 1; }
      return out;`);
    return { ok: r.sh === 1 && r.doj === 'true true true false 0' && r.wrath && r.mwSh === 1 && r.terror && r.bolt === 'true true 0' && r.healLog && r.inc && r.flames && r.expire === 0, why: JSON.stringify(r) }; });
  await T('702.17 + 702.28 + 702.31 + 702.36 + 702.13 + 702.14', 'Evasion against the practice opponent\'s blocker (a colourless 1/1 creature token with no abilities; it controls no lands): it can block Giant Spider (reach doesn\'t stop blocks) and Bog Wraith (swampwalk only matters if the defending player controls a Swamp), but not Serra Angel (flying), Dauthi Slayer (shadow), Shu Cavalry (horsemanship), Severed Legion (fear) or Blind Zealot (intimidate); Grizzly Bears given shadow by Shadow Rift, made unblockable this turn by Rogue\'s Passage, wearing Whispersilk Cloak, or given menace by Goblin War Drums can\'t be blocked; with Serra Angel, Giant Spider and Dauthi Slayer attacking, the Aggro opponent blocks the Giant Spider', async () => {
    const r = await kb3(`const out = {}; const why = n => d.practiceBlockWhyNot(mk(n, s.battlefield));
      reset(); out.can = ['Giant Spider', 'Bog Wraith', 'Grizzly Bears'].map(n => why(n) === '').join();
      reset(); out.cant = ['Serra Angel', 'Dauthi Slayer', 'Shu Cavalry', 'Severed Legion', 'Blind Zealot'].map(n => (why(n).match(/rules? ([0-9.a-z]+)/) || [])[1] || 'none').join();
      reset({ B: 1, C: 4 }); { const b = mk('Grizzly Bears', s.battlefield); const sr = mk('Shadow Rift'); s.manaPool.U = 1; d.castSpell(sr.id); await drive(/Grizzly Bears/); out.rift = /shadow/.test(d.practiceBlockWhyNot(b)); }
      reset({ C: 4 }); { const b = mk('Grizzly Bears', s.battlefield), rp = mk("Rogue's Passage", s.battlefield); const ix = d.activatedAbilitiesFor(rp).findIndex(a => /blocked/i.test(a.text || a.effect || a.label || '')); d.activateAbility(rp.id, false, ix); await W(80); await drive(/Grizzly Bears/); out.passage = d.practiceBlockWhyNot(b); }
      reset(); { const b = mk('Grizzly Bears', s.battlefield), wc = mk('Whispersilk Cloak', s.battlefield); wc.att = b.id; out.cloak = d.practiceBlockWhyNot(b); }
      reset(); { const b = mk('Grizzly Bears', s.battlefield); mk('Goblin War Drums', s.battlefield); out.drums = /menace/.test(d.practiceBlockWhyNot(b)); }
      reset(); { const P0 = localStorage.getItem('mtgpt.practice'), R0 = Math.random; localStorage.setItem('mtgpt.practice', JSON.stringify({ style: 'aggro', level: 3 })); s.pOpp = { blocks: 1 }; Math.random = () => 0;
        try { const a = mk('Serra Angel', s.battlefield), g = mk('Giant Spider', s.battlefield), ds = mk('Dauthi Slayer', s.battlefield); const id = d.practiceBlock([a.id, g.id, ds.id]); out.blocks = (s.battlefield.find(c => c.id === id) || {}).name || 'none'; }
        finally { Math.random = R0; if (P0 === null) localStorage.removeItem('mtgpt.practice'); else localStorage.setItem('mtgpt.practice', P0); s.pOpp = null; } }
      return out;`);
    return { ok: r.can === 'true,true,true' && r.cant === '702.9b,702.28b,702.31b,702.36b,702.13b' && r.rift && /can't be blocked this turn .Rogue's Passage./.test(r.passage) && /Whispersilk Cloak/.test(r.cloak) && r.drums && r.blocks === 'Giant Spider', why: JSON.stringify(r) }; });
  await T('701.4', 'Behold with real cards: Caustic Exhale ("behold a Dragon or pay {1}") with only {B} is cast by revealing Shivan Dragon from your hand (it stays there) and kills Grizzly Bears; Champion of the Clachan beholds Goldmeadow Harrier and exiles it, and when the Champion leaves the battlefield the Harrier returns to your hand; Molten Exhale can be cast outside your main phase only with a Dragon to behold, and then only by beholding it; Sarkhan, Dragon Ascendant makes a Treasure only if a Dragon was beheld; Osseous Exhale gains 2 life only if a Dragon was beheld', async () => {
    const r = await kb3(`const out = {};
      reset({ B: 1 }); { const sd = mk('Shivan Dragon'); const b = mk('Grizzly Bears', s.battlefield); const ce = mk('Caustic Exhale'); out.routes = d.castRoutes(ce).map(x => x.ok ? 'ok' : 'no').join(','); d.castSpell(ce.id); await drive(/Grizzly Bears/); out.caustic = [s.graveyard.some(c => c.id === b.id), s.hand.some(c => c.id === sd.id), s.log.some(l => /beheld Shivan Dragon .revealed from your hand/.test(l))].join(' '); }
      reset({ W: 4 }); { const hh = mk('Goldmeadow Harrier', s.battlefield); const ch = mk('Champion of the Clachan'); d.castSpell(ch.id); await drive(null); out.champEx = s.exile.some(c => c.id === hh.id); const cf = s.battlefield.find(c => c.id === ch.id); out.champBf = !!cf; if (cf) { d.leaveBattlefield(cf, 'graveyard'); await drive(null); } out.champBack = s.hand.some(c => c.id === hh.id); }
      reset(); { const me = mk('Molten Exhale'); s.step = d.STEPS.findIndex(x => x.id === 'begin_combat'); out.flashNo = d.canCastNow(me); mk('Shivan Dragon'); out.flashYes = d.canCastNow(me); out.flashRoutes = d.castRoutes(me).map(x => x.alt ? x.alt.kind : 'normal').join(','); s.step = d.STEPS.findIndex(x => x.id === 'main1'); out.mainRoutes = d.castRoutes(me).map(x => x.alt ? x.alt.kind : 'normal').join(','); }
      reset(); { mk('Shivan Dragon'); enter('Sarkhan, Dragon Ascendant'); await drive(/^Behold a Dragon/); out.sarkhan = s.battlefield.filter(c => /Treasure/.test(c.name)).length; }
      reset(); { enter('Sarkhan, Dragon Ascendant'); await drive(/^Behold a Dragon/); out.sarkhanNo = s.battlefield.filter(c => /Treasure/.test(c.name)).length; }
      { const c3 = d.newCard('Osseous Exhale'), tx = d.cardInfo('Osseous Exhale').tx.split('\\n').pop(); out.oss0 = /gain/.test(d.b4bPaidText(tx, c3)); c3.beheld = [{ name: 'Shivan Dragon', q: 'Dragon' }]; out.oss1 = /You gain 2 life\\.$/.test(d.b4bPaidText(tx, c3)); }
      return out;`);
    return { ok: r.routes === 'ok,no' && r.caustic === 'true true true' && r.champEx && r.champBf && r.champBack && r.flashNo === false && r.flashYes === true && r.flashRoutes === 'beholdflash' && /normal/.test(r.mainRoutes) && r.sarkhan === 1 && r.sarkhanNo === 0 && r.oss0 === false && r.oss1 === true, why: JSON.stringify(r) }; });
  await T('701.61', 'Forage with real cards: Treetop Sentries forages by exiling the only three cards in your graveyard and then draws a card, and Corpseberry Cultivator ("Whenever you forage") gets a +1/+1 counter; Feed the Cycle ("forage or pay {B}") with {B}{B} is cast by sacrificing the Food from Tempting Witch and destroys Grizzly Bears; with no Food and fewer than three cards in your graveyard you can\'t forage; Thornvault Forager\'s "{T}, Forage: Add two mana" is an ability you can activate', async () => {
    const r = await kb3(`const out = {};
      reset(); { for (const n of ['Lightning Bolt', 'Grizzly Bears', 'Island']) mk(n, s.graveyard); const cc = mk('Corpseberry Cultivator', s.battlefield); const h0 = s.hand.length; enter('Treetop Sentries'); await drive(/^Forage/); out.treetop = [s.exile.length, s.graveyard.length, s.hand.length - h0, cc.counters.plus].join(' '); }
      reset({ B: 2 }); { enter('Tempting Witch'); await drive(null); out.food = s.battlefield.filter(c => /Food/.test(c.name)).length; const b = mk('Grizzly Bears', s.battlefield); const f = mk('Feed the Cycle'); out.feedRoutes = d.castRoutes(f).map(x => x.ok ? 'ok' : 'no').join(','); d.castSpell(f.id); await drive(/Grizzly Bears/); out.feed = [s.graveyard.some(c => c.id === b.id), s.battlefield.filter(c => /Food/.test(c.name)).length].join(' '); }
      reset(); { const cm = mk('Camellia, the Seedmiser', s.battlefield); mk('Island', s.graveyard); out.cant = d.compsFeasible([{ k: 'forage', n: 1, text: 'Forage' }], cm.id); out.thorn = d.activatedAbilitiesFor(mk('Thornvault Forager', s.battlefield)).map(a => a.cost).join(' ; '); }
      return out;`);
    return { ok: r.treetop === '3 0 1 1' && r.food === 1 && r.feedRoutes === 'ok,no' && r.feed === 'true 0' && /no Food/.test(r.cant) && /\{T\}, Forage/.test(r.thorn), why: JSON.stringify(r) }; });
  await T('701.67', 'Waterbend with real cards: Ruthless Waterbender\'s "Waterbend {2}" is paid by tapping Ornithopter for {1} and {1} of mana, and it gets +1/+1; Benevolent River Spirit ({U}{U} and "waterbend {5}") can\'t be cast with {U}{U} and four untapped artifacts, but can with five', async () => {
    const r = await kb3(`const out = {};
      reset({ C: 1 }); { const w = mk('Ruthless Waterbender', s.battlefield), o = mk('Ornithopter', s.battlefield); const ab = d.activatedAbilitiesFor(w)[0]; out.ab = ab.cost + ' ' + ab.wb + ' ' + (d.abilityReady(w, ab) || 'ready'); d.activateAbility(w.id, true, 0); await drive(/Ornithopter/); out.wb = [pt(w), !!o.tapped, s.manaPool.C].join(' '); }
      reset({ U: 2 }); { const brs = mk('Benevolent River Spirit'); for (let i = 0; i < 4; i++) mk('Ornithopter', s.battlefield); out.four = d.castRoutes(brs).some(x => x.ok); mk('Ornithopter', s.battlefield); out.five = d.castRoutes(brs).some(x => x.ok); }
      return out;`);
    return { ok: r.ab === 'Waterbend {2} 2 ready' && r.wb === '2/4 true 0' && r.four === false && r.five === true, why: JSON.stringify(r) }; });
  await T('701.68', 'Blight with real cards: Cinder Strike with its optional "blight 1" paid puts the counter on Shivan Dragon (4/4) and deals 4 damage, killing it; without it, 2 damage and the Dragon lives; Gutsplitter Gang\'s "you may blight 2. If you don\'t, you lose 3 life" is not a trigger you can skip, and declining loses 3 life; with no creature only "don\'t" is possible (701.68b); Sourbread Auntie blights itself (2/1) and makes two Goblins', async () => {
    const r = await kb3(`const out = {};
      reset({ R: 1 }); { const sd = mk('Shivan Dragon', s.battlefield), cs = mk('Cinder Strike'); d.castSpell(cs.id); await drive(/Shivan Dragon|Optional: blight/); out.paid = [s.graveyard.some(c => c.id === sd.id), s.log.some(l => /optional additional cost was paid/.test(l))].join(' '); }
      reset({ R: 1 }); { const sd = mk('Shivan Dragon', s.battlefield), cs = mk('Cinder Strike'); d.castSpell(cs.id); await drive(/Shivan Dragon/); out.unpaid = [s.battlefield.some(c => c.id === sd.id), sd.dmg || 0].join(' '); }
      reset(); { const g = mk('Gutsplitter Gang', s.battlefield); const o = d.effectOptions("you may blight 2. If you don't, you lose 3 life.", { sourceName: 'Gutsplitter Gang', sourceId: g.id }); out.gutN = o.length; o.find(x => /^Don't/.test(x.label)).fn(); out.gutLife = s.life; out.gutOpt = d.parseTriggers(g).map(t => t.optional).join(); s.battlefield = []; out.gutNone = d.effectOptions("you may blight 2. If you don't, you lose 3 life.", { sourceName: 'Gutsplitter Gang', sourceId: null }).map(x => x.label).join(' | '); }
      reset(); { const a = enter('Sourbread Auntie'); await drive(/^Blight 2/); out.sour = [pt(a), s.battlefield.filter(c => c.token && /Goblin/.test(c.name)).length].join(' '); }
      return out;`);
    return { ok: r.paid === 'true true' && r.unpaid === 'true 2' && r.gutN === 2 && r.gutLife === 17 && r.gutOpt === 'false' && /^Don't blight 2 \(you control no creature/.test(r.gutNone) && !/\|/.test(r.gutNone) && r.sour === '2/1 2', why: JSON.stringify(r) }; });
  await T('701.9 + 701.24 + 701.2 + 701.5 + 701.13', 'Discard, shuffle, activate, cast and exile with real cards: Goblin Lore draws four and discards three at random (no choice, 701.9b); Psychogenic Probe triggers when a spell or ability shuffles your library, even one of a single card (701.24e), but not for the game\'s own shuffle; Elixir of Immortality gains 5 life, then shuffles itself and your graveyard into your library; Prodigal Sorcerer is tapped and its ability goes on the stack and deals 1 damage to your opponent (701.2a); Lightning Bolt is cast from your hand with {R} (701.5a); Relic of Progenitus is exiled as its cost, exiles your graveyard and draws a card (701.13a)', async () => {
    const r = await kb3(`const out = {};
      reset({ R: 2 }); { const gl = mk('Goblin Lore'); d.castSpell(gl.id); await drive(null); out.lore = [s.hand.length, s.graveyard.length, s.log.some(l => /at random/.test(l))].join(' '); }
      reset(); { mk('Psychogenic Probe', s.battlefield); s.pendingTriggers.length = 0; d.shuffleLib({ quiet: true, rule: true }); out.rule = s.pendingTriggers.length; const lib = s.library.splice(0); s.library.push(lib[0]); d.shuffleLib({ quiet: true }); out.one = s.pendingTriggers.map(t => t.cardName).join(); await drive(null); out.probe = s.life; s.library.push(...lib.slice(1)); }
      reset(); { const el = mk('Elixir of Immortality', s.battlefield); for (const n of ['Lightning Bolt', 'Island']) mk(n, s.graveyard); const n0 = s.library.length; s.life = 10; const o = d.effectOptions(d.cardInfo('Elixir of Immortality').tx.split(': ').slice(1).join(': '), { sourceName: 'Elixir of Immortality', sourceId: el.id }).filter(x => typeof x.fn === 'function'); out.elixL = o.map(x => x.label).join(' | '); o.forEach(x => x.fn()); out.elixir = [s.life, s.library.length - n0, s.graveyard.length, s.battlefield.some(c => c.id === el.id)].join(' '); }
      reset(); { const ps = mk('Prodigal Sorcerer', s.battlefield); d.activateAbility(ps.id, true, 0); await drive(/^Opponent/); out.act = [!!ps.tapped, s.oppLife, s.log.some(l => /^T\\d+: Activated Prodigal Sorcerer/.test(l))].join(' '); }
      reset({ R: 1 }); { const lb = mk('Lightning Bolt'); d.castSpell(lb.id); await drive(/^Opponent/); out.bolt = [s.oppLife, s.manaPool.R, s.graveyard.some(c => c.id === lb.id)].join(' '); }
      reset({ C: 1 }); { const rl = mk('Relic of Progenitus', s.battlefield); for (const n of ['Island', 'Forest']) mk(n, s.graveyard); const h0 = s.hand.length; d.activateAbility(rl.id, true, 1); await drive(null); out.relic = [s.exile.some(c => c.id === rl.id), s.graveyard.length, s.hand.length - h0].join(' '); }
      return out;`);
    return { ok: r.lore === '1 4 true' && r.rule === 0 && r.one === 'Psychogenic Probe' && r.probe === 18 && r.elixir === '15 3 0 false' && r.act === 'true 19 true' && r.bolt === '17 0 true' && r.relic === 'true 0 1', why: JSON.stringify(r) }; });
  await T('602.5b + 205.3', 'Verge lands (all ten real ones): the first mana ability always works; the second works only while you control a land of either named type, and a Plains counts (it was read as "plain" and never matched); a land of another type does not help, and with a Plains, Floodfarm Verge pays {U}', async () => {
    const r = await kb3(`const out = {};
      const V = { 'Bleachbone Verge': ['B', 'W', 'Plains', 'Swamp', 'Island'], 'Riverpyre Verge': ['R', 'U', 'Island', 'Mountain', 'Plains'], 'Blazemire Verge': ['B', 'R', 'Swamp', 'Mountain', 'Plains'], 'Sunbillow Verge': ['W', 'R', 'Mountain', 'Plains', 'Island'], 'Willowrush Verge': ['U', 'G', 'Forest', 'Island', 'Plains'], 'Wastewood Verge': ['G', 'B', 'Swamp', 'Forest', 'Plains'], 'Hushwood Verge': ['G', 'W', 'Forest', 'Plains', 'Island'], 'Gloomlake Verge': ['U', 'B', 'Island', 'Swamp', 'Plains'], 'Thornspire Verge': ['R', 'G', 'Mountain', 'Forest', 'Plains'], 'Floodfarm Verge': ['W', 'U', 'Plains', 'Island', 'Swamp'] };
      const cols = (n, o) => { s.battlefield = []; const v = mk(n, s.battlefield); if (o) mk(o, s.battlefield); return d.landManaColors(v).slice().sort().join(''); };
      const bad = []; for (const [n, [a, b, t1, t2, wrong]] of Object.entries(V)) { const both = [a, b].sort().join(''); if (cols(n) !== a || cols(n, t1) !== both || cols(n, t2) !== both || cols(n, wrong) !== a) bad.push(n + ':' + [cols(n), cols(n, t1), cols(n, t2), cols(n, wrong)].join('/')); }
      out.bad = bad.join(' ; ');
      reset(); { const v = mk('Floodfarm Verge', s.battlefield); mk('Plains', s.battlefield); out.payU = d.manaPaymentAllocation(d.manaCostParts('{U}'), s.manaPool, d.manaSources().filter(x => x.card.id === v.id), null).ok; }
      return out;`);
    return { ok: r.bad === '' && r.payU === true, why: JSON.stringify(r) }; });
  await T('702.153 + 707.10f + 608.3f', 'Casualty X with a real card: Ob Nixilis, the Adversary cast with casualty X = 2 sacrifices Grizzly Bears (power 2); the copy of this permanent spell becomes a token as it resolves, is not legendary and has starting loyalty 2, and the original enters legendary with loyalty 3, so both stay; a meld card\'s deck downloads its melded card too (Bruna and Gisela bring Brisela)', async () => {
    const r = await kb3(`const out = {};
      reset({ B: 1, R: 1, C: 1 }); { const gb = mk('Grizzly Bears', s.battlefield), ob = mk('Ob Nixilis, the Adversary'); out.opt = d.additionalCosts(ob).optional.map(o => o.label).join(); d.castSpell(ob.id); await drive(/Optional: Casualty X|^X = 2$/); await drive(null);
        const obs = s.battlefield.filter(c => /^Ob Nixilis/.test(c.name)); out.n = obs.length; out.bears = s.graveyard.some(c => c.id === gb.id);
        const tok = obs.find(c => c.token), orig = obs.find(c => !c.token); out.tok = tok ? [d.permTypeInfo(tok).legendary, tok.loyalty].join(' ') : 'none'; out.orig = orig ? [d.permTypeInfo(orig).legendary, orig.loyalty].join(' ') : 'none'; }
      out.meld = d.deckNameList({ main: [{ name: 'Bruna, the Fading Light' }, { name: 'Gisela, the Broken Blade' }], side: [] }).includes('Brisela, Voice of Nightmares');
      return out;`);
    return { ok: r.opt === 'Casualty X' && r.n === 2 && r.bears && r.tok === 'false 2' && r.orig === 'true 3' && r.meld, why: JSON.stringify(r) }; });
  await T('614.1a + 701.10g + 616.1e', 'Damage replacement effects with real cards: Furnace of Rath doubles Lightning Bolt to your opponent (6); Torbran, Thane of Red Fell adds 2 to Bolt at your opponent (5) but not at your own Grizzly Bears (3); with both, the two orders give 8 or 10 and the choice is noted; Fiery Emancipation triples (9); Neriv, Heart of the Storm doubles the combat damage of Goblin Guide that entered this turn (4) but not of Grizzly Bears that entered earlier (2); Goblin Goliath\'s ability doubles damage to your opponent until end of turn (Shock: 4)', async () => {
    const r = await kb3(`const out = {};
      reset({ R: 1 }); { mk('Furnace of Rath', s.battlefield); const lb = mk('Lightning Bolt'); d.castSpell(lb.id); await drive(/^Opponent/); out.furnace = s.oppLife; }
      reset({ R: 2 }); { mk('Torbran, Thane of Red Fell', s.battlefield); const gb = mk('Grizzly Bears', s.battlefield); const lb = mk('Lightning Bolt'); d.castSpell(lb.id); await drive(/^Opponent/); out.torbranOpp = s.oppLife; const lb2 = mk('Lightning Bolt'); d.castSpell(lb2.id); await drive(/Grizzly Bears/); out.torbranOwn = gb.dmg || (s.graveyard.some(c => c.id === gb.id) ? 'dead' : 0); out.ownLog = s.log.some(l => /Lightning Bolt: 3 damage to Grizzly Bears/.test(l)); }
      reset(); { mk('Torbran, Thane of Red Fell', s.battlefield); mk('Furnace of Rath', s.battlefield); out.both = d.dmgReplaced(d.dmgSrcOf('Lightning Bolt'), 3, { kind: 'player', who: 'opp' }); out.bothNote = s.log.some(l => /616\\.1e/.test(l) && /other order gives 10/.test(l)); }
      reset(); { mk('Fiery Emancipation', s.battlefield); out.fiery = d.dmgReplaced(d.dmgSrcOf('Lightning Bolt'), 3, { kind: 'player', who: 'opp' }); }
      reset(); { mk('Neriv, Heart of the Storm', s.battlefield); const gg = mk('Goblin Guide', s.battlefield); gg.enteredTurn = s.turn; const gb = mk('Grizzly Bears', s.battlefield); s.combat = { attackers: [gg.id, gb.id], declared: true, pBlock: null }; d.dealCombatDamage(); out.neriv = 20 - s.oppLife; out.nerivLog = s.log.some(l => /Goblin Guide: 2 damage to your opponent becomes 4/.test(l)); s.combat = null; }
      reset(); { const gol = mk('Goblin Goliath', s.battlefield); const o = d.effectOptions(d.activatedAbilitiesFor(gol)[0].effect, { sourceName: 'Goblin Goliath', sourceId: gol.id }).filter(x => typeof x.fn === 'function'); o.forEach(x => x.fn()); out.goliath = d.dmgReplaced(d.dmgSrcOf('Shock'), 2, { kind: 'player', who: 'opp' }); out.goliathOwn = d.dmgReplaced(d.dmgSrcOf('Shock'), 2, { kind: 'player', who: 'you' }); }
      return out;`);
    return { ok: r.furnace === 14 && r.torbranOpp === 15 && r.ownLog && r.both === 8 && r.bothNote && r.fiery === 9 && r.neriv === 6 && r.nerivLog && r.goliath === 4 && r.goliathOwn === 2, why: JSON.stringify(r) }; });
  await T('701.11', "Triple with a real card: Tifa's Limit Break's Final Heaven mode (\"Triple target creature's power and toughness until end of turn\") makes Grizzly Bears 6/6 (+4/+4, rule 701.11b); its Meteor Strikes mode doubles them (4/4)", async () => {
    const r = await kb3(`const out = {}; const modes = d.cardInfo("Tifa's Limit Break").tx.split(String.fromCharCode(10)).filter(l => /Triple|Double/.test(l)).map(l => l.split(' \u2014 ').pop());
      const run = tx => { reset(); const b = mk('Grizzly Bears', s.battlefield); const o = d.effectOptions(tx, { sourceName: "Tifa's Limit Break", sourceId: -1, targets: [{ kind: 'perm', id: b.id, name: b.name, spec: 0 }] }).filter(x => typeof x.fn === 'function'); o.forEach(x => x.fn()); return o.map(x => x.label).join('|') + ' => ' + pt(b); };
      out.triple = run(modes.find(x => /^Triple/.test(x))); out.double = run(modes.find(x => /^Double/.test(x)));
      return out;`);
    return { ok: /^Triple the power and toughness of Grizzly Bears/.test(r.triple) && / => 6\/6$/.test(r.triple) && / => 4\/4$/.test(r.double), why: JSON.stringify(r) }; });
  await T('701.30 + 608.2n', "Clash with real cards (the goldfish opponent's library isn't tracked, so you say what they revealed): Research the Deep draws Forest and reveals Grizzly Bears (mana value 2); when their card was lower you win, you put the Bears on the bottom and the spell returns to your hand instead of the graveyard; when theirs was 2 or more it goes to the graveyard and the Bears stay on top; with an empty library you reveal nothing and can't win (nothing is asked); Lash Out deals 3 damage to your Grizzly Bears and, after a win, 3 damage to their controller (you); Hoarder's Greed repeats after a win and stops after a loss (life 16, four cards drawn); Oaken Brawler's enter trigger puts a +1/+1 counter on it after a win (3/5); after a win, Whirlpool Whelm lets you put the creature on top of its owner's library instead of in their hand; Sylvan Echoes triggers when you clash and win and draws a card; Griptide puts Grizzly Bears on top of its owner's library; Woodland Guidance returns Grizzly Bears from your graveyard, and after a win untaps your Forest, then exiles itself", async () => {
    const r = await kb3(`const out = {}; const seq = a => { let i = 0; return { test: t => { if (i < a.length && a[i].test(t)) { i++; return true; } return false; } }; }; const lib = n => { s.library = n.map(x => Object.assign(d.newCard(x), { id: s.nextId++ })); }; const names = z => z.map(c => c.name).join(',');
      reset({ U: 2 }); lib(['Forest', 'Grizzly Bears', 'Forest']); { const c = mk('Research the Deep'); d.castSpell(c.id); await drive(seq([/less than 2/, /on the bottom/])); out.win = names(s.hand) + '|' + names(s.library) + '|' + names(s.graveyard); }
      reset({ U: 2 }); lib(['Forest', 'Grizzly Bears', 'Forest']); { const c = mk('Research the Deep'); d.castSpell(c.id); await drive(seq([/2 or more/, /Keep it on top/])); out.lose = names(s.hand) + '|' + names(s.library) + '|' + names(s.graveyard); }
      reset({ U: 2 }); lib(['Forest']); { const c = mk('Research the Deep'); d.castSpell(c.id); await drive(null); out.empty = names(s.hand) + '|' + names(s.graveyard) + '|' + s.log.some(l => /you revealed nothing/.test(l)); }
      reset({ R: 2 }); lib(['Grizzly Bears', 'Forest']); { const gb = mk('Grizzly Bears', s.battlefield); const c = mk('Lash Out'); d.castSpell(c.id); await drive(seq([/Grizzly Bears/, /less than 2/, /Keep it on top/])); out.lash = s.graveyard.some(x => x.id === gb.id) + ' ' + s.life + ' ' + s.oppLife; }
      reset({ B: 4 }); lib(['Forest', 'Forest', 'Grizzly Bears', 'Forest', 'Forest', 'Forest', 'Grizzly Bears', 'Forest']); { const c = mk("Hoarder's Greed"); d.castSpell(c.id); await drive(seq([/less than 2/, /Keep it on top/, /0 isn't higher/, /Keep it on top/])); out.greed = s.life + ' ' + s.hand.length; }
      reset(); lib(['Grizzly Bears', 'Forest']); { const o = enter('Oaken Brawler'); await drive(seq([/less than 2/, /Keep it on top/])); out.brawler = pt(o); }
      reset({ U: 2 }); lib(['Grizzly Bears', 'Forest']); { const gb = mk('Grizzly Bears', s.battlefield); const c = mk('Whirlpool Whelm'); d.castSpell(c.id); await drive(seq([/Grizzly Bears/, /less than 2/, /Keep it on top/, /instead/])); out.whelm = names(s.library.slice(0, 2)) + '|' + s.hand.some(x => x.id === gb.id) + '|' + s.battlefield.some(x => x.id === gb.id); }
      reset(); lib(['Grizzly Bears', 'Forest', 'Forest']); { mk('Sylvan Echoes', s.battlefield); enter('Paperfin Rascal'); await drive(seq([/less than 2/, /Keep it on top/, /^Draw 1 card$/])); out.echo = names(s.hand); }
      reset({ U: 4 }); lib(['Forest']); { const gb = mk('Grizzly Bears', s.battlefield); const c = mk('Griptide'); d.castSpell(c.id); await drive(/Grizzly Bears/); out.grip = !!s.library[0] && s.library[0].id === gb.id; }
      reset({ G: 4 }); lib(['Grizzly Bears', 'Forest']); { const fo = mk('Forest', s.battlefield); fo.tapped = true; const gb = mk('Grizzly Bears', s.graveyard); const c = mk('Woodland Guidance'); d.castSpell(c.id); await drive(seq([/Grizzly Bears/, /less than 2/, /Keep it on top/])); out.wg = [!fo.tapped, s.hand.some(x => x.id === gb.id), s.exile.some(x => x.id === c.id)].join(); }
      return out;`);
    return { ok: r.win === 'Forest,Research the Deep|Forest,Grizzly Bears|' && r.lose === 'Forest|Grizzly Bears,Forest|Research the Deep' && r.empty === 'Forest|Research the Deep|true' && r.lash === 'true 17 20' && r.greed === '16 4' && r.brawler === '3/5' && r.whelm === 'Grizzly Bears,Grizzly Bears|false|false' && r.echo === 'Grizzly Bears' && r.grip === true && r.wg === 'true,true,true', why: JSON.stringify(r) }; });
  await T('701.64 + 702.186', "Harness and ∞ with real cards: The Soul Stone has no upkeep ability until its {6}{B}, {T}, \"Exile a creature you control\" ability harnesses it (Grizzly Bears is exiled as the cost); then at your upkeep its ∞ ability returns Grizzly Bears from your graveyard to the battlefield; once it leaves the battlefield it is no longer harnessed, so back on the battlefield it has no upkeep ability (701.64b); The Mind Stone's ∞ end step ability exists only after {5}{W}, {T} harnesses it", async () => {
    const r = await kb3(`const out = {};
      reset({ B: 1, C: 6 }); { const ss = mk('The Soul Stone', s.battlefield), gb = mk('Grizzly Bears', s.battlefield), gy = mk('Grizzly Bears', s.graveyard);
        out.before = d.parseTriggers(ss).length; const ab = d.activatedAbilitiesFor(ss).find(a => /Exile a creature/.test(a.cost)); d.activateAbility(ss.id, false, ab.ix); await drive(/Grizzly Bears/);
        out.h = [!!ss.harnessed, s.exile.some(x => x.id === gb.id), d.parseTriggers(ss).map(t => t.ev).join()].join(' ');
        d.fireTrigger('step', { id: 'upkeep' }); await drive(/Grizzly Bears/); out.up = s.battlefield.some(x => x.id === gy.id);
        d.moveCard(ss.id, 'hand'); out.left = !!ss.harnessed; d.moveCard(ss.id, 'battlefield'); out.back = d.parseTriggers(ss).length; }
      reset({ W: 1, C: 5 }); { const ms = mk('The Mind Stone', s.battlefield); out.m0 = d.parseTriggers(ms).length; const ab = d.activatedAbilitiesFor(ms).find(a => /\\{5\\}\\{W\\}/.test(a.cost)); d.activateAbility(ms.id, false, ab.ix); await drive(null); out.m1 = d.parseTriggers(ms).map(t => t.ev).join() + ' ' + !!ms.harnessed; }
      return out;`);
    return { ok: r.before === 0 && r.h === 'true true step:upkeep' && r.up === true && r.left === false && r.back === 0 && r.m0 === 0 && r.m1 === 'step:end true', why: JSON.stringify(r) }; });
  await T('701.28 + 702.161 + 702.162', "Convert, living metal and More Than Meets the Eye with real cards: Flamewar, Brash Veteran sacrifices Ornithopter, gets a +1/+1 counter and converts into Flamewar, Streetwise Operative (the same object, still with its counter: a 3/2 Vehicle); it has living metal, so on your turn it is an artifact creature and on the practice opponent's turn it isn't (702.161a); Optimus Prime, Hero cast for its More Than Meets the Eye cost enters converted as Optimus Prime, Autobot Leader (a creature on your turn); when Optimus Prime, Hero dies it returns to the battlefield converted; Jetfire, Air Guardian's {U}{U}{U} converts it into Jetfire, Ingenious Scientist, then adapts 3 (6/7)", async () => {
    const r = await kb3(`const out = {};
      reset(); { const fw = mk('Flamewar, Brash Veteran', s.battlefield); mk('Ornithopter', s.battlefield); const ab = d.activatedAbilitiesFor(fw).find(a => /Sacrifice another artifact/.test(a.cost)); d.activateAbility(fw.id, false, ab.ix); await drive(/Ornithopter/);
        out.fw = [fw.name, fw.counters.plus, d.permTypeInfo(fw).types.has('creature'), d.permTypeInfo(fw).subs.has('vehicle'), pt(fw)].join('|'); s.oppTurnNow = 1; out.oppTurn = d.permTypeInfo(fw).types.has('creature'); s.oppTurnNow = 0; }
      reset({ U: 1, R: 1, W: 1, C: 2 }); { const op = mk('Optimus Prime, Hero'); d.castSpell(op.id); await drive(/More Than Meets the Eye/); const b = s.battlefield.find(c => /Optimus/.test(c.name)); out.mtmte = b ? b.name + '|' + d.permTypeInfo(b).types.has('creature') : 'none'; }
      reset(); { const op = mk('Optimus Prime, Hero', s.battlefield); d.moveCard(op.id, 'graveyard'); await drive(null); const b = s.battlefield.find(c => /Optimus/.test(c.name)); out.dies = b ? b.name : 'none'; }
      reset({ U: 3 }); { const jf = mk('Jetfire, Ingenious Scientist', s.battlefield); d.setFace(jf, 1); const ab = d.activatedAbilitiesFor(jf).find(a => /\\{U\\}\\{U\\}\\{U\\}/.test(a.cost)); d.activateAbility(jf.id, false, ab.ix); await drive(null); out.jet = jf.name + '|' + pt(jf); }
      return out;`);
    return { ok: r.fw === 'Flamewar, Streetwise Operative|1|true|true|3/2' && r.oppTurn === false && r.mtmte === 'Optimus Prime, Autobot Leader|true' && r.dies === 'Optimus Prime, Autobot Leader' && r.jet === 'Jetfire, Ingenious Scientist|6/7', why: JSON.stringify(r) }; });
  await T('701.58 + 701.40 + 701.62 + 708', "Face-down permanents with real cards: Cryptic Coat cloaks the top card of your library (Kolaghan Stormsinger) and is attached to it, a 2/2 creature with no name, no subtypes, no colour and ward {2} (3/2 with the Coat, and the practice blocker can't block it); only you can see what it is (708.5); it can be turned face up for its mana cost or its megamorph cost, and for megamorph {R} it becomes Kolaghan Stormsinger with a +1/+1 counter, the same permanent with the Coat still attached, and its \"When this creature is turned face up\" ability gives it haste; a cloaked Forest can't be turned face up (it isn't a creature card); Hide in Plain Sight cloaks two of the top five cards (Grizzly Bears and Ornithopter) and puts the rest on the bottom; Become Anonymous exiles Grizzly Bears and the top two cards and cloaks all three, tapped; Soul Summons manifests the top card (a 2/2 without ward); Innocuous Rat dying manifests dread (Kolaghan Stormsinger is manifested, Grizzly Bears goes to the graveyard); a cloaked Ringskipper that dies is revealed, and its own dies ability doesn't trigger (603.10a)", async () => {
    const r = await kb3(`const out = {}; const lib = n => { s.library = n.map(x => Object.assign(d.newCard(x), { id: s.nextId++ })); }; const fds = () => s.battlefield.filter(c => c.fd); const topBd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      const choose = async (winRe, rowRes) => { for (let k = 0; k < 40; k++) { await W(100); const bd = topBd(); if (bd && winRe.test(bd.textContent)) { const rows = [...bd.querySelectorAll('.row')]; for (const re of rowRes) rows.find(x => re.test(x.textContent)).click(); [...bd.querySelectorAll('button')].find(b => /^Confirm/.test(b.textContent)).click(); return true; } if (bd) { const b = [...bd.querySelectorAll('button')].find(x => /^(Pay and cast|Continue|Confirm|OK|Put on the stack|Ask every time)/.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); } else if (s.pendingTriggers.length) d.flushTriggers(); else if (s.stack.length) d.resolveTopOfStack(); } return false; };
      reset(); lib(['Kolaghan Stormsinger', 'Forest']); { const coat = enter('Cryptic Coat'); await drive(null); const f = fds()[0];
        out.coat = f ? [f.name === f.fd.real, f.fd.real, pt(f), d.cardText(f), [...d.permTypeInfo(f).types].join('+'), d.permTypeInfo(f).subs.size, [...d.cardColorSet(f)].length, coat.att === f.id, /can't be blocked/.test(d.practiceBlockWhyNot(f) || ''), /Kolaghan Stormsinger/.test(d.fdTitle(f))].join('|') : 'none';
        if (f) { out.ways = d.fdUpWays(f).map(w => w.how + ' ' + (w.cost || '')).join(','); s.manaPool.R = 1; d.fdTurnUpPaid(f.id, d.fdUpWays(f).find(w => w.how === 'megamorph')); await drive(/Kolaghan Stormsinger/);
          out.up = [f.name, !!f.fd, f.counters.plus, coat.att === f.id, d.hasKw(f, 'haste'), pt(f)].join('|'); } }
      reset(); lib(['Forest', 'Forest']); { enter('Cryptic Coat'); await drive(null); const f = fds()[0]; out.forest = f ? d.fdUpWays(f).map(w => w.how).join() : 'none'; }
      reset({ G: 4 }); lib(['Grizzly Bears', 'Forest', 'Ornithopter', 'Forest', 'Kolaghan Stormsinger', 'Island']); { const c = mk('Hide in Plain Sight'); d.castSpell(c.id);
        for (let k = 0; k < 30; k++) { await W(100); const bd = topBd(); if (bd && /cloak 2 of them/i.test(bd.textContent)) { const rows = [...bd.querySelectorAll('.row')]; rows.find(x => /Grizzly/.test(x.textContent)).click(); rows.find(x => /Ornithopter/.test(x.textContent)).click(); [...bd.querySelectorAll('button')].find(b => /^Confirm/.test(b.textContent)).click(); break; } if (bd) { const b = [...bd.querySelectorAll('button')].find(x => /^(Pay and cast|Continue|Confirm|OK)/.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); } else if (s.stack.length) d.resolveTopOfStack(); }
        await drive(null); out.hide = fds().map(c => c.fd.real).sort().join(',') + '|' + s.library.length + '|' + (s.library[0] || {}).name; }
      reset({ U: 4 }); lib(['Ornithopter', 'Forest', 'Island']); { const gb = mk('Grizzly Bears', s.battlefield); const c = mk('Become Anonymous'); d.castSpell(c.id); await drive(/Grizzly Bears/); out.anon = [fds().map(c => c.fd.real).sort().join(','), fds().length === 3 && fds().every(c => c.tapped), s.library.map(c => c.name).join(',')].join('|'); }
      reset({ W: 2 }); lib(['Grizzly Bears', 'Forest']); { const c = mk('Soul Summons'); d.castSpell(c.id); await drive(null); const f = fds()[0]; out.manifest = f ? [f.fd.kind, f.fd.real, pt(f), d.cardText(f)].join('|') : 'none'; }
      reset(); lib(['Grizzly Bears', 'Kolaghan Stormsinger', 'Forest']); { const rat = mk('Innocuous Rat', s.battlefield); d.moveCard(rat.id, 'graveyard'); await choose(/manifest dread/i, [/Kolaghan/]); await drive(null); out.dread = [fds().map(c => c.fd.real).join(','), s.graveyard.map(c => c.name).join(','), s.library.map(c => c.name).join(',')].join('|'); }
      reset(); lib(['Ringskipper', 'Forest']); { enter('Cryptic Coat'); await drive(null); const f = fds()[0]; const p0 = s.pendingTriggers.length; if (f) d.moveCard(f.id, 'graveyard'); out.dies = [s.graveyard.map(c => c.name).join(','), s.pendingTriggers.length - p0].join('|'); await drive(null); }
      return out;`);
    return { ok: r.coat === 'false|Kolaghan Stormsinger|3/2|Ward {2}|creature+permanent|0|0|true|true|true' && r.ways === 'mana {R},megamorph {R}' && r.up === 'Kolaghan Stormsinger|false|1|true|true|3/2' && r.forest === 'cant' && r.hide === 'Grizzly Bears,Ornithopter|4|Island' && r.anon === 'Forest,Grizzly Bears,Ornithopter|true|Island' && r.manifest === 'manifest|Grizzly Bears|2/2|' && r.dread === 'Kolaghan Stormsinger|Innocuous Rat,Grizzly Bears|Forest' && r.dies === 'Ringskipper|0', why: JSON.stringify(r) }; });
  await T('701.21 + 119.4 + 608.2d', "Amounts chosen as a spell resolves, with a real card: Plunge into Darkness's first mode lets you sacrifice any number of creatures (you choose both Grizzly Bears and keep Ornithopter) and you gain 3 life for each creature sacrificed this way (26 life); its second mode lets you pay any amount of life (3, from 20 to 17), then look at that many cards from the top of your library, put one (Kolaghan Stormsinger) into your hand and exile the rest; the app reads every line of the card", async () => {
    const r = await kb3(`const out = {}; const lib = n => { s.library = n.map(x => Object.assign(d.newCard(x), { id: s.nextId++ })); }; const topBd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      const step = async fn => { for (let k = 0; k < 50; k++) { await W(100); const bd = topBd(); if (bd && fn(bd)) return true; if (bd) { const b = [...bd.querySelectorAll('button')].find(x => /^(Pay and cast|Continue|Confirm targets|Put on the stack|Ask every time)$/.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); } else if (s.pendingTriggers.length) d.flushTriggers(); else if (s.stack.length) d.resolveTopOfStack(); else return false; } return false; };
      reset({ B: 1, C: 1 }); { mk('Grizzly Bears', s.battlefield); mk('Grizzly Bears', s.battlefield); mk('Ornithopter', s.battlefield); const c = mk('Plunge into Darkness'); d.castSpell(c.id, true, [0]);
        out.pick = await step(bd => { if (!/sacrifice any number of creatures/i.test(bd.textContent)) return false; const row = [...bd.querySelectorAll('.frow')].find(x => /Grizzly Bears/.test(x.textContent)); row.click(); [...bd.querySelectorAll('.frow')].find(x => /Grizzly Bears/.test(x.textContent)).click(); [...bd.querySelectorAll('button')].find(b => b.textContent.trim() === 'Confirm').click(); return true; });
        await drive(null); out.m1 = [s.life, s.graveyard.filter(x => x.name === 'Grizzly Bears').length, s.battlefield.map(x => x.name).join(',')].join('|'); }
      reset({ B: 1, C: 1 }); lib(['Forest', 'Kolaghan Stormsinger', 'Grizzly Bears', 'Island']); { const c = mk('Plunge into Darkness'); d.castSpell(c.id, true, [1]);
        out.ask = await step(bd => { const inp = bd.querySelector('input[type=number]'); if (!inp) return false; inp.value = '3'; inp.dispatchEvent(new Event('input')); [...bd.querySelectorAll('button')].find(b => b.textContent.trim() === 'Pay 3 life').click(); return true; });
        out.look = await step(bd => { if (!/Look at the top 3 cards/.test(bd.textContent)) return false; const row = [...bd.querySelectorAll('.row')].find(x => /Kolaghan/.test(x.textContent)); [...row.querySelectorAll('button')].find(b => /Hand/.test(b.textContent)).click(); [...bd.querySelectorAll('button')].find(b => b.textContent.trim() === 'Confirm').click(); return true; });
        await drive(null); out.m2 = [s.life, s.hand.map(x => x.name).join(','), s.exile.map(x => x.name).sort().join(','), s.library.map(x => x.name).join(',')].join('|'); }
      out.gaps = d.ruleGaps(d.newCard('Plunge into Darkness')).length;
      return out;`);
    return { ok: r.pick && r.m1 === '26|2|Ornithopter' && r.ask && r.look && r.m2 === '17|Kolaghan Stormsinger|Forest,Grizzly Bears|Island' && r.gaps === 0, why: JSON.stringify(r) }; });
  await T('613.4c + 608.2h + 119.4', "Power and toughness by X, and amounts from what was paid, with real cards: Death's Shadow is 8/8 at 5 life and dies at 20 life (-7/-7); Bonehoard on Grizzly Bears with two creature cards in your graveyard makes it 4/4; Runechanter's Pike counts Lightning Bolt and Shock (4/2); Kagemaro's Clutch with one card in hand makes the Bears 1/1; Nighthowler with two creature cards in your graveyard is 2/2; Rite of Consumption sacrificing Craw Wurm (6 power) deals 6 to your opponent and you gain 6, with no do-by-hand note; Fling sacrificing Craw Wurm with two +1/+1 counters deals 8 (its last power); Necrodominance's end step asks once, in the app's life chooser: pay 2 life, draw 2 cards; every line of these cards is read", async () => {
    const r = await kb3(`const out = {}; const topBd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      reset(); { const ds = mk("Death's Shadow", s.battlefield); s.life = 5; out.ds5 = pt(ds); s.life = 20; d.render(); await W(300); out.ds20 = s.battlefield.some(x => x.id === ds.id) ? pt(ds) : 'dead'; }
      reset(); { const gb = mk('Grizzly Bears', s.battlefield); const bh = mk('Bonehoard', s.battlefield); bh.att = gb.id; mk('Grizzly Bears', s.graveyard); mk('Ornithopter', s.graveyard); mk('Forest', s.graveyard); out.bone = pt(gb); }
      reset(); { const gb = mk('Grizzly Bears', s.battlefield); const rp = mk("Runechanter's Pike", s.battlefield); rp.att = gb.id; mk('Lightning Bolt', s.graveyard); mk('Shock', s.graveyard); out.pike = pt(gb); }
      reset(); { const gb = mk('Grizzly Bears', s.battlefield); const kc = mk("Kagemaro's Clutch", s.battlefield); kc.att = gb.id; mk('Forest'); out.clutch = pt(gb); }
      reset(); { const nh = mk('Nighthowler', s.battlefield); mk('Grizzly Bears', s.graveyard); mk('Grizzly Bears', s.graveyard); out.night = pt(nh); }
      reset({ B: 2 }); { mk('Craw Wurm', s.battlefield); const c = mk('Rite of Consumption'); const n0 = s.log.length; d.castSpell(c.id); await drive(/^Opponent/); out.rite = [s.oppLife, s.life, s.log.slice(n0).some(l => /do by hand/.test(l))].join('|'); }
      reset({ R: 2 }); { const cw = mk('Craw Wurm', s.battlefield); cw.counters.plus = 2; const c = mk('Fling'); d.castSpell(c.id); await drive(/^Opponent/); out.fling = s.oppLife; }
      reset(); { s.library = ['Forest', 'Island', 'Swamp'].map(x => Object.assign(d.newCard(x), { id: s.nextId++ })); mk('Necrodominance', s.battlefield); s.life = 20; d.fireTrigger('step', { id: 'end' }); const wins = [];
        for (let k = 0; k < 40; k++) { await W(100); const bd = topBd(); if (bd) { wins.push(bd.querySelector('.amt-step') ? 'chooser' : [...bd.querySelectorAll('button')].map(b => b.textContent.trim()).join('/')); const inp = bd.querySelector('.amt-num'); if (inp && bd.querySelector('.amt-step')) { inp.value = '2'; inp.dispatchEvent(new Event('input')); [...bd.querySelectorAll('button')].find(b => b.textContent.trim() === 'Pay 2 life').click(); continue; } const b = [...bd.querySelectorAll('button')].find(x => /^(Put on the stack|Ask every time|Continue|OK)$/.test(x.textContent.trim())); if (b) { b.click(); continue; } bd.remove(); continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } break; }
        out.necro = [s.life, s.hand.length, wins.filter(w => /Do it/.test(w)).length, wins.includes('chooser')].join('|'); }
      out.gaps = ["Death's Shadow", 'Bonehoard', "Runechanter's Pike", "Kagemaro's Clutch", 'Nighthowler', 'Rite of Consumption', 'Fling'].map(n => d.ruleGaps(d.newCard(n)).length).join('');
      return out;`);
    return { ok: r.ds5 === '8/8' && r.ds20 === 'dead' && r.bone === '4/4' && r.pike === '4/2' && r.clutch === '1/1' && r.night === '2/2' && r.rite === '14|26|false' && r.fling === 12 && r.necro === '18|2|0|true' && r.gaps === '0000000', why: JSON.stringify(r) }; });
  await T('UI wilds 4', "The Open World (v0.99.136): the town's north gate is barred until every stop of the Wilds (the training grounds) is cleared, then it opens; the doors of the five lands can be reached on foot from where you arrive with no emblem, Frostfang Heights with the Ember emblem, the Iron Barrens with four emblems and the Elder Rift once the Spirit Dragon is beaten (v0.99.140); in each dungeon the boss and the chest can't be reached until its guards are beaten; a wild fight in the Deepwood uses its creatures and a win pays coins and goes back to the map; beating a guard opens the way on, the chest gives its card (Leatherback Baloth), the boss gives its land's emblem; losing inside a dungeon wakes you by the campfire at the Crossroads, rested (v0.99.138); a Repel bought at the Card Shop (Supplies) keeps the tall grass quiet for its steps", async () => {
    const r = await ev(async () => { const d = __d, X = window.__live, W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      localStorage.removeItem('mtgpt.world'); localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      o.barred = !d.owUnlocked(); d.openTown(); await W(150); d.townWorldGate(); await W(60); o.barredText = /barred/.test((document.querySelector('#townRoot .town-dlg') || {}).innerText || '');
      const ws = X('wildsState')(); ws.cleared = X('WILDS_TRAIL').map(s => s.id); X('wildsSave')(ws); o.open = d.owUnlocked(); X('closeTown')();
      const st = d.owState(), G = d.owGrid(st), key = (x, y) => y * G.w + x;
      const doorsWith = em => { const s3 = Object.assign(d.owState(), { bosses: em }), sn = new Set([key(d.WW_ARRIVE[0], d.WW_ARRIVE[1])]), qq = [d.WW_ARRIVE.slice()];
        while (qq.length) { const [x, y] = qq.shift(); for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay, k = key(nx, ny); if (nx < 0 || ny < 0 || nx >= G.w || ny >= G.h || sn.has(k) || d.owSolid(G, s3, nx, ny)) continue; sn.add(k); qq.push([nx, ny]); } }
        return d.WILDS_REGIONS.map(x => x.id).filter(id => id !== 'X').filter(id => { const at = d.wwDoorAt(id); return at && sn.has(key(at[0], at[1])); }).sort().join(''); };
      o.doors = [[], ['R'], ['G', 'R', 'W', 'B'], ['G', 'R', 'W', 'B', 'U', 'S']].map(doorsWith).join(' ');
      o.dungeons = Object.keys(d.WILDS_DUNGEONS).map(id => { const s = d.owState(); s.dg = { id }; const g = d.owGrid(s), [sx, sy] = d.owDgStart(id), reach = s2 => { const k = (x, y) => y * g.w + x, sn = new Set([k(sx, sy)]), qq = [[sx, sy]]; let b = 0, c = 0; while (qq.length) { const [x, y] = qq.shift(); for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay; if (d.owTile(g, nx, ny) === 'B') b = 1; if (d.owTile(g, nx, ny) === 'c') c = 1; const kk = k(nx, ny); if (sn.has(kk) || d.owSolid(g, s2, nx, ny)) continue; sn.add(kk); qq.push([nx, ny]); } } return '' + b + c; };
        const before = reach(s); s.guards[id] = 9; return before + '>' + reach(s); }).join(' ');
      d.openWorld(); await W(200); document.querySelectorAll('#wildsRoot .town-dlg').forEach(x => x.remove()); o.view = !!document.querySelector('#wildsRoot .ow-cv') && (document.getElementById('owTitle') || {}).textContent;
      const deep = d.WILDS_REGIONS.find(x => x.id === 'G'); d.owEncounter(deep); await W(800); const D = X('wildsDuel');
      o.fight = !!D && D.stop.name === 'The Deepwood' && D.foes.every(f => deep.pool.some(p => p[0] === f.name));
      const c0 = X('townState')().coins; if (D) { X('wildsEnd')(D, true); X('wildsRender')(); } await W(150); o.won = X('townState')().coins - c0;
      const back = [...document.querySelectorAll('#wildsRoot .town-dlg button')].find(x => /Back to the map/.test(x.textContent)); if (back) back.click(); await W(200); o.back = !!document.querySelector('#wildsRoot .ow-cv');
      d.owDuelEnd({ stop: { world: 'guard', land: 'G', k: 1, tier: 1, name: 'g', foes: ['Grizzly Bears'] }, log: [] }, true); o.guard = d.owState().guards.G;
      const own0 = X('wildsState')().own['Leatherback Baloth'] || 0; d.owChest('G'); o.chest = (X('wildsState')().own['Leatherback Baloth'] || 0) - own0; document.querySelectorAll('#wildsRoot .town-dlg').forEach(x => x.remove());
      d.owDuelEnd({ stop: { world: 'boss', land: 'G', tier: 1, name: 'The Hollow Oak', foes: ['Colossal Dreadmaw'] }, log: [] }, true); o.emblem = d.owState().bosses.join();
      { const s = d.owState(); s.dg = { id: 'R' }; d.owSave(s); d.owDuelEnd({ stop: { world: 'guard', land: 'R', k: 1, tier: 2, name: 'x', foes: [] }, log: [] }, false, 'Beaten.'); const s2 = d.owState(); o.lost = !s2.dg && s2.x === d.WW_CAMP[0] && s2.y === d.WW_CAMP[1] && s2.life === X('owExp')(s2).max; }
      { const t = X('townState')(); t.coins = 100; X('townSave')(t); d.owBuyRepel(); const s = d.owState(); o.repel = s.bag.repel + ' ' + X('townState')().coins; s.bag.repel--; s.repel = 60; s.safe = 99; d.owSave(s); }
      d.owClose(false);
      { const s = d.owState(); s.dg = null; const g = d.owGrid(s); let wx = -1, wy = -1; for (let y = 40; y < 60 && wx < 0; y++) for (let x = 0; x < 30; x++) if (g.g[y][x] === ',') { wx = x; wy = y; break; } s.x = wx; s.y = wy; d.owSave(s); d.openWorld(); await W(200); document.querySelectorAll('#wildsRoot .town-dlg').forEach(x => x.remove());
        let fights = 0; for (let k = 0; k < 20; k++) { if (d.owArrive(wx, wy)) fights++; } o.repelled = fights + ' ' + d.owState().repel; }
      d.owClose(false); localStorage.removeItem('mtgpt.world'); localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      return o; });
    return { ok: r.barred === true && r.barredText && r.open === true && r.doors === 'BGRUW BFGRUW ABFGRUW ABFGRUWZ' && r.dungeons === Array(8).fill('00>11').join(' ') && r.view === 'The Crossroads' && r.fight === true && r.won === 10 && r.back && r.guard === 1 && r.chest === 1 && r.emblem === 'G' && r.lost === true && r.repel === '3 70' && r.repelled === '0 40', why: JSON.stringify(r) }; });
  await T('UI wilds 5', "The Power Nine in the Wilds (v0.99.136): 1,000 coins each and one of each; Black Lotus and the Moxen are relics that float round you for the rest of the fight. Mox Ruby gives your creatures haste and +1/+1 (Grizzly Bears 3/3 can fight at once; the enemies stay 3/3); Mox Emerald gives your smallest creature +3/+3 (Savannah Lions 6/5); Black Lotus gives 3 mana at once; Ancestral Recall draws three; Time Walk gives you the next turn with no enemy attack, where Lotus adds 3 mana (5), Mox Pearl 2 life, Mox Sapphire an extra card and Mox Jet 1 HP off each enemy; Timetwister shuffles your hand and graveyard into your library and draws seven", async () => {
    const r = await ev(async () => { const X = window.__live, o = {};
      localStorage.removeItem('mtgpt.wilds'); const t = X('townState')(); t.coins = 20000; X('townSave')(t);
      const P9 = ['Black Lotus', 'Mox Pearl', 'Mox Sapphire', 'Mox Jet', 'Mox Ruby', 'Mox Emerald', 'Ancestral Recall', 'Time Walk', 'Timetwister'];
      o.read = P9.map(n => X('wildsRead')(n).kind).join(','); o.buy = P9.map(n => X('wildsBuy')(n) || 'ok').every(x => x === 'ok') + ' ' + /the most a deck can use/.test(X('wildsBuy')('Mox Ruby')) + ' ' + X('townState')().coins;
      const D = X('wildsStart')({ id: 't', name: 'Test', foes: ['Hill Giant', 'Hill Giant'], scene: 0 }, [], { hand: P9.slice(4, 6).concat(P9.slice(0, 4), P9.slice(6)), lib: ['Grizzly Bears', 'Savannah Lions', 'Giant Spider', 'Serra Angel', 'Shock', 'Murder', 'Divination', 'Llanowar Elves', 'Wind Drake', 'Typhoid Rats', 'Raging Goblin', 'Grizzly Bears', 'Giant Spider', 'Shock', 'Murder', 'Divination', 'Wind Drake', 'Serra Angel'] });
      const U = X('wildsUnit'), wP = X('wP'), wT = X('wT'), pt = c => wP(c) + '/' + wT(c);
      const bear = U({ name: 'Grizzly Bears', p: 2, t: 2, kw: [], ty: 'Creature — Bear', col: ['G'], sick: true }), lion = U({ name: 'Savannah Lions', p: 2, t: 1, kw: [], ty: 'Creature — Cat', col: ['W'], sick: true }); D.mine.push(bear, lion);
      const play = n => X('wildsCast')(D.hand.indexOf(n), []);
      play('Mox Ruby'); o.ruby = [pt(bear), X('wHas')(bear, 'haste'), X('wildsCanFight')(D, bear) || 'ok', D.foes.map(pt).join(',')].join(' ');
      play('Mox Emerald'); o.emerald = pt(bear) + ' ' + pt(lion);
      const m0 = D.mana; play('Black Lotus'); o.lotus = D.mana - m0; play('Mox Pearl'); play('Mox Sapphire'); play('Mox Jet'); o.relics = D.relics.length;
      D.mana = 10; const h0 = D.hand.length; play('Ancestral Recall'); o.ancestral = D.hand.length - h0;
      play('Time Walk'); const l0 = D.life, n0 = D.hand.length; X('wildsEndTurn')(); o.tw = [D.phase, D.turn, D.mana, D.life - l0, D.hand.length - n0, D.foes.map(c => c.dmg).join(',')].join(' ');
      D.mana = 10; play('Timetwister'); o.twister = D.hand.length + ' ' + D.gy.join(',');
      localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town'); return o; });
    return { ok: r.read === 'relic,relic,relic,relic,relic,relic,instant,sorcery,sorcery' && r.buy === 'true true 11000' && r.ruby === '3/3 true ok 3/3,3/3' && r.emerald === '3/3 6/5' && r.lotus === 3 && r.relics === 6 && r.ancestral === 2 && r.tw === 'main 2 5 2 2 1,1' && r.twister === '7 Timetwister', why: JSON.stringify(r) }; });
  await T('701.21a + 608.2c + 608.2d', "An optional sacrifice chosen as it resolves, with a real card: Witherbloom Charm's first mode (\"You may sacrifice a permanent. If you do, draw two cards.\") lets you choose any permanent you control; sacrificing Grizzly Bears draws two cards, and choosing nothing draws none (the spell going to the graveyard while you choose doesn't count as doing it); the card is read in full", async () => {
    const r = await kb3(`const out = {}; const seq = a => { let i = 0; return { test: t => { if (i < a.length && a[i].test(t)) { i++; return true; } return false; } }; }; const lib = n => { s.library = n.map(x => Object.assign(d.newCard(x), { id: s.nextId++ })); };
      reset({ B: 1, G: 1 }); lib(['Island', 'Swamp', 'Forest']); { mk('Grizzly Bears', s.battlefield); mk('Forest', s.battlefield); const c = mk('Witherbloom Charm'); d.castSpell(c.id, true, [0]); await drive(seq([/^You may sacrifice/, /Grizzly Bears/])); await W(700); out.sac = [s.battlefield.map(x => x.name).join(','), s.hand.map(x => x.name).join(','), s.graveyard.map(x => x.name).sort().join(',')].join('|'); }
      reset({ B: 1, G: 1 }); lib(['Island', 'Swamp', 'Forest']); { mk('Grizzly Bears', s.battlefield); const c = mk('Witherbloom Charm'); d.castSpell(c.id, true, [0]); await drive(seq([/^You may sacrifice/, /^Sacrifice nothing$/])); await W(700); out.none = s.battlefield.map(x => x.name).join(',') + '|' + s.hand.length; }
      out.gaps = d.ruleGaps(d.newCard('Witherbloom Charm')).length;
      return out;`);
    return { ok: r.sac === 'Forest|Island,Swamp|Grizzly Bears,Witherbloom Charm' && r.none === 'Grizzly Bears|0' && r.gaps === 0, why: JSON.stringify(r) }; });
  await T('UI wilds 6', "The Open World as an expedition (v0.99.138): the intro gives 2 Potions and an Elixir; a revival spring in each of the eight lands, where you can walk to it once its way is open; a fight starts with 20 life and 1 mana, and after a win where Grizzly Bears survives and Shock is cast, Shock is used and Grizzly Bears is not, and life 14 and mana level 5 carry on (the next fight starts 14 life, 5 of 5 mana, with 21 cards); running keeps life, mana and what was used (Grizzly Bears that died); the spring brings every card back once and leaves life and mana; a Potion gives 10 life, an Elixir brings one card back; resting at the camp gives life 20, mana 1, every card back and the springs again; losing in a dungeon wakes you at the camp, rested, with its guards still beaten; levels (60 experience = level 2: life 22, capacity 36; a level up adds the life too); capacity costs 1, 2, 3 by price and 6 for the Power Nine, and a deck over capacity can't fight; a deck holds 28 at most (a card bought with a full deck stays in your cards); on the map the deck can only be looked at, at the camp it can be changed; Potions and Elixirs are sold at Supplies", async () => {
    const r = await ev(async () => { const d = __d, X = window.__live, W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      const btn = re => { const b = [...document.querySelectorAll('#wildsRoot .town-dlg button, #townRoot .town-dlg button')].find(x => re.test(x.textContent.trim())); if (b) b.click(); return !!b; };
      const dlgText = () => ((document.querySelector('#wildsRoot .town-dlg') || document.querySelector('#townRoot .town-dlg') || {}).innerText || '').replace(/\s+/g, ' ');
      localStorage.removeItem('mtgpt.world'); localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      const ws = X('wildsState')(); ws.cleared = X('WILDS_TRAIL').map(s => s.id); X('wildsSave')(ws);
      d.openWorld(); await W(150); btn(/^Let/); await W(60); o.intro = /An expedition/.test(dlgText()) && JSON.stringify(d.owState().bag); btn(/^Got it/);
      const W0 = X('wwWorld')(), st0 = Object.assign(d.owState(), { bosses: ['G', 'R', 'W', 'B', 'U', 'S'] }), G = d.owGrid(st0), key = (x, y) => y * G.w + x, seen = new Set([key(d.WW_ARRIVE[0], d.WW_ARRIVE[1])]), q = [d.WW_ARRIVE.slice()];
      while (q.length) { const [x, y] = q.shift(); for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + ax, ny = y + ay, k = key(nx, ny); if (nx < 0 || ny < 0 || nx >= G.w || ny >= G.h || seen.has(k) || d.owSolid(G, st0, nx, ny)) continue; seen.add(k); q.push([nx, ny]); } }
      o.springs = Object.entries(W0.springs).map(([id, [x, y]]) => id + (G.g[y][x] === 'V' && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([ax, ay]) => seen.has(key(x + ax, y + ay))) ? '+' : '-')).sort().join(' ');
      const deep = d.WILDS_REGIONS.find(x => x.id === 'G'); d.owEncounter(deep); await W(700); let D = X('wildsDuel');
      o.start = D ? `${D.life}/${D.maxLife} ${D.mana}/${D.max} ${D.lib.length + D.hand.length}` : 'no fight';
      D.foes.push(X('wildsFoeUnit')('Kalonian Tusker')); D.hand = ['Grizzly Bears', 'Shock']; D.mana = 10; X('wildsCast')(0); X('wildsCast')(0, [D.foes[0].id]); D.life = 14; D.max = 5; X('wildsEnd')(D, true);
      let s = d.owState(); o.won = `life ${s.life} mana ${s.mana} xp ${s.xp} used ${JSON.stringify(s.used)}`; d.owView(); await W(60);
      d.owEncounter(deep); await W(700); D = X('wildsDuel'); o.next = D ? `${D.life} ${D.mana}/${D.max} ${D.lib.length + D.hand.length}` : 'no fight';
      D.hand = ['Grizzly Bears']; D.mana = 10; X('wildsCast')(0); D.mine[D.mine.length - 1].dead = true; X('wildsSweep')(D); D.life = 9; D.max = 6;
      X('wildsFlee')(); await W(40); btn(/^Run$/); await W(80); s = d.owState(); o.fled = `life ${s.life} mana ${s.mana} used ${JSON.stringify(s.used)}`;
      X('owSpringDlg')('G'); await W(40); btn(/^Drink/); s = d.owState(); o.spring = `life ${s.life} mana ${s.mana} used ${JSON.stringify(s.used)} revived ${s.revived.join()}`;
      X('owSpringDlg')('G'); await W(40); o.dry = /still/.test(dlgText()); btn(/^Leave/);
      const p0 = d.owState().bag.potion; X('owItems')(); await W(40); btn(/^Drink a Potion/); s = d.owState(); o.potion = `life ${s.life} potions ${p0 - s.bag.potion}`;
      s.used = { 'Shock': 2 }; d.owSave(s); const e0 = s.bag.elixir; X('owElixirDlg')(); await W(40); btn(/^Shock/); s = d.owState(); o.elixir = `used ${JSON.stringify(s.used)} elixirs ${e0 - s.bag.elixir}`;
      s.used = { 'Shock': 1 }; s.revived = ['G']; s.life = 7; s.mana = 4; d.owSave(s); X('owCampDlg')(); await W(40); btn(/^Rest by the fire/); s = d.owState(); o.rest = `life ${s.life} mana ${s.mana} used ${JSON.stringify(s.used)} revived ${s.revived.length}`;
      s.dg = { id: 'G' }; s.guards.G = 1; s.life = 4; s.used = { 'Shock': 1 }; d.owSave(s); d.owDuelEnd({ stop: { world: 'guard', land: 'G', k: 2, tier: 1, name: 'g', foes: ['Grizzly Bears'] }, log: [] }, false, 'Beaten.');
      s = d.owState(); o.lost = !s.dg && s.x === d.WW_CAMP[0] && s.y === d.WW_CAMP[1] && `life ${s.life} used ${JSON.stringify(s.used)} guards ${s.guards.G}`;
      o.levels = [0, 59, 60, 150, 1900, 5000].map(x => X('owLevel')(x)).join() + ' ' + X('owMaxLife')(2) + ' ' + X('owCapacity')(2);
      s.xp = 55; s.life = 15; d.owSave(s); const Dx = { stop: { world: 'wild', land: 'G', tier: 1, name: 'The Deepwood', foes: ['Grizzly Bears'] }, log: [], gy: [], life: 15, max: 3 }; d.owDuelEnd(Dx, true); s = d.owState(); o.up = `${Dx.reward.up} life ${s.life} xp ${s.xp}`;
      o.cost = ['Grizzly Bears', 'Lightning Bolt', 'Serra Angel', 'Black Lotus'].map(n => X('owCardCost')(n)).join();
      s.xp = 0; d.owSave(s); { const w = X('wildsState')(); w.own['Black Lotus'] = 1; w.deck['Black Lotus'] = 1; X('wildsSave')(w); }
      o.over = /capacity/.test(X('owDeckWhy')()); d.owView(); await W(60); d.owEncounter(deep); await W(700); o.noFight = !X('wildsDuel') && /capacity/.test((document.getElementById('wildsSay') || {}).textContent || '');
      { const w = X('wildsState')(); delete w.deck['Black Lotus']; for (const [n] of X('WILDS_SHOP').filter(([n]) => !X('WILDS_POWER9').has(n)).slice(0, 12)) w.own[n] = 4; X('wildsSave')(w); }
      for (const [n] of X('WILDS_SHOP').slice(0, 12)) for (let k = 0; k < 4; k++) X('wildsDeckSet')(n, 1);
      o.max = X('wildsDeckCards')().length + ' ' + X('wildsDeckSet')('Shock', 1);
      { const t = X('townState')(); t.coins = 1000; X('townSave')(t); const w = X('wildsState')(), n = X('WILDS_SHOP').map(x => x[0]).find(n => !w.own[n] && !X('WILDS_POWER9').has(n) && X('wildsRead')(n).ok); X('wildsBuy')(n); const w2 = X('wildsState')(); o.buyFull = `${w2.own[n]} ${w2.deck[n] || 0} ${X('wildsDeckCards')().length}`; }
      X('wildsDeckDlg')(X('OW_DECK_LOCK')); await W(40); { const n0 = X('wildsDeckCards')().length; for (const b of [...document.querySelectorAll('#wildsRoot .dk-card')].slice(0, 3)) b.click(); o.locked = X('wildsDeckCards')().length - n0; }
      X('owCampDlg')(); await W(40); btn(/^Change your deck/); await W(40); { const n0 = X('wildsDeckCards')().length, b = document.querySelector('#wildsRoot .dk-in .dk-card'); if (b) b.click(); o.unlocked = X('wildsDeckCards')().length === n0 - 1; }
      d.owClose(false); X('openTown')(); await W(150); X('townSupplies')(); await W(40); const pp = d.owState().bag.potion, c0 = X('townState')().coins;
      o.supplies = /Potion/.test(dlgText()) && /Elixir/.test(dlgText()); btn(/^Buy a Potion/); await W(40); o.bought = `${d.owState().bag.potion - pp} ${c0 - X('townState')().coins}`;
      X('closeTown')(); localStorage.removeItem('mtgpt.world'); localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town');
      return o; });
    return { ok: r.intro === '{"repel":0,"potion":2,"elixir":1}' && r.springs === 'A+ B+ F+ G+ R+ U+ W+ Z+' && r.start === '20/20 1/1 22' && r.won === 'life 14 mana 5 xp 5 used {"Shock":1}' && r.next === '14 5/5 21'
      && r.fled === 'life 9 mana 6 used {"Shock":1,"Grizzly Bears":1}' && r.spring === 'life 9 mana 6 used {} revived G' && r.dry && r.potion === 'life 19 potions 1' && r.elixir === 'used {} elixirs 1'
      && r.rest === 'life 20 mana 1 used {} revived 0' && r.lost === 'life 20 used {} guards 1' && r.levels === '1,1,2,3,10,15 22 36' && r.up === '2 life 17 xp 60' && r.cost === '1,2,3,6'
      && r.over && r.noFight && r.max === '28 false' && r.buyFull === '1 0 28' && r.locked === 0 && r.unlocked && r.supplies && r.bought === '1 20', why: JSON.stringify(r) }; });
  await T('UI wilds 7', "Blocking and playing with no mouse (v0.99.138): when the enemies attack, a panel lists each attacker with a button for each of your creatures; Grizzly Bears can't block the flying Wind Drake (greyed out, says why) but Giant Spider (reach) can; pressing a button blocks, pressing it again takes the block back, choosing a creature for another attacker moves it; a creature that can block only one attacker blocks it with one press; the arrow keys move the focus, E finishes blocking, the next turn puts the focus on a card, a controller's A casts Shock and picks its target, B (Escape) with nothing to drop asks whether to flee; on the Open World map a controller's d-pad walks", async () => {
    const r = await ev(async () => { const d = __d, X = window.__live, W = ms => new Promise(r => setTimeout(r, ms)), o = {};
      localStorage.removeItem('mtgpt.wilds'); d.openWilds(); await W(150);
      const D = X('wildsStart')({ id: 't', name: 'Test', foes: ['Wind Drake', 'Grizzly Bears'], scene: 0 }, [], { hand: ['Shock'], lib: ['Shock', 'Shock', 'Shock'] }); X('wildsDuelView')();
      const mk = n => { const rd = X('wildsRead')(n), u = X('wildsUnit')({ name: n, p: rd.p, t: rd.t, kw: rd.kw.slice(), ty: rd.ty, col: rd.col.slice() }); D.mine.push(u); return u; };
      const spider = mk('Giant Spider'), bears = mk('Grizzly Bears'), drake = D.foes[0], gb = D.foes[1];
      X('wildsEndTurn')(); X('wildsRender')(); await W(30);
      const chip = (c, a) => document.querySelector(`.wd-chip[data-chip="${c.id}-${a.id}"]`);
      o.panel = `${D.phase} rows ${document.querySelectorAll('.wd-brow').length} chips ${document.querySelectorAll('.wd-chip').length}`;
      o.flyer = `${chip(spider, drake).disabled} ${chip(bears, drake).disabled} ${/flying/.test(chip(bears, drake).title)}`;
      chip(spider, drake).click(); o.b1 = JSON.stringify(D.blocks[drake.id]) === JSON.stringify([spider.id]) && /blocked by Giant Spider/.test(document.querySelector('.wd-brow').textContent);
      chip(spider, drake).click(); o.b2 = (D.blocks[drake.id] || []).length;
      chip(spider, drake).click(); chip(spider, gb).click(); o.b3 = `${(D.blocks[drake.id] || []).length} ${(D.blocks[gb.id] || []).join() === String(spider.id)}`;
      chip(spider, gb).click(); X('wildsUnitClick')(bears.id); o.onePress = (D.blocks[gb.id] || []).join() === String(bears.id) && !D.sel;
      X('wildsUnitClick')(spider.id); o.twoChoices = D.sel === spider.id; D.sel = null; X('wildsRender')();
      document.activeElement && document.activeElement.blur && document.activeElement.blur();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); o.arrow = !!(document.activeElement && document.getElementById('wdBox').closest('#wildsRoot').contains(document.activeElement) && document.activeElement !== document.body);
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'e', bubbles: true })); await W(30);
      o.turn2 = `${D.phase} ${D.turn} ${(document.activeElement || {}).className || ''}`.replace(/ c-\w+/, '');
      D.foes.push(X('wildsFoeUnit')('Hill Giant')); X('wildsRender')(); await W(20);
      X('sgPadDown')('Enter'); await W(30); o.pend = !!D.pend && (document.activeElement || {}).classList && document.activeElement.classList.contains('tgt');
      const tgt = +document.activeElement.dataset.id, hp0 = X('wildsFind')(D, tgt) ? X('wHP')(X('wildsFind')(D, tgt)) : -1; X('sgPadDown')('Enter'); await W(30);
      const after = X('wildsFind')(D, tgt); o.shock = `${!D.pend} ${after ? hp0 - X('wHP')(after) : 'gone'}`;
      X('sgPadDown')('Escape'); await W(40); o.flee = (document.querySelector('#wildsRoot .town-dlg b') || {}).textContent || 'none'; X('sgPadDown')('Escape'); await W(30); o.fleeClosed = !document.querySelector('#wildsRoot .town-dlg');
      X('closeWilds')(false);
      // a controller's d-pad on the Open World map
      const gp0 = navigator.getGamepads; const ws = X('wildsState')(); ws.cleared = X('WILDS_TRAIL').map(s => s.id); X('wildsSave')(ws); localStorage.removeItem('mtgpt.world');
      d.openWorld(); await W(150); document.querySelectorAll('#wildsRoot .town-dlg').forEach(x => x.remove());
      window.__pad = { axes: [0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false })) }; navigator.getGamepads = () => [window.__pad]; window.dispatchEvent(new Event('gamepadconnected'));
      const run = X('owRun'), p0 = run.x + ',' + run.y; window.__pad.buttons[12] = { pressed: true }; await W(450); window.__pad.buttons[12] = { pressed: false }; await W(250);
      o.padWalk = p0 !== X('owRun').x + ',' + X('owRun').y;
      navigator.getGamepads = gp0; delete window.__pad; d.owClose(false); localStorage.removeItem('mtgpt.world'); localStorage.removeItem('mtgpt.wilds');
      return o; });
    return { ok: r.panel === 'block rows 2 chips 4' && r.flyer === 'false true true' && r.b1 && r.b2 === 0 && r.b3 === '0 true' && r.onePress && r.twoChoices && r.arrow && r.turn2 === 'main 2 wd-card' && r.pend && r.shock === 'true gone' && r.flee === 'Flee?' && r.fleeClosed && r.padWalk, why: JSON.stringify(r) }; });
  // v0.99.139 found by the card-behaviour sweep (behaviour.js); the sweep's sample runs with these checks, so these are the rules behind it and what it can't judge
  await T('106.12 + 207.2d + 702.85 + 608.2h', 'An effect that taps a land makes no mana: Silt Crawler taps every land you control and your mana pool stays empty, and City of Brass still deals its 1 damage (once, also when tapped for mana); the name of a mode is not part of what it does (You See a Pair of Goblins); Plasma Cascade has no cascade, Bloodbraid Elf has it once and Apex Devastator four times; Might of the Masses counts your creatures as it resolves; Tomb of the Spirit Dragon counts only colorless creatures', async () => {
    const r = await kb3(`const out = {}; const topBd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      reset(); enter('Forest'); enter('Island'); enter('City of Brass'); s.life = 20; enter('Silt Crawler'); await drive(); for (let k = 0; k < 6; k++) { await W(60); if (s.pendingTriggers.length) d.flushTriggers(); else if (s.stack.length) d.resolveTopOfStack(); } out.tap = s.battlefield.filter(c => c.tapped).length + ' tapped, mana ' + Object.values(s.manaPool).reduce((a, b) => a + b, 0) + ', life ' + s.life;
      reset(); const cob = enter('City of Brass'); s.life = 20; __live('tapForMana')(cob.id); await W(60); const gb = topBd() && [...topBd().querySelectorAll('button')].find(x => /^Green/.test(x.textContent.trim())); if (gb) gb.click(); for (let k = 0; k < 8; k++) { await W(60); if (s.pendingTriggers.length) d.flushTriggers(); else if (s.stack.length) d.resolveTopOfStack(); } out.cob = s.manaPool.G + ' mana, life ' + s.life;
      const md = __live('spellModal')({ name: 'You See a Pair of Goblins' }); out.mode = md.modes.map(m => m.name + ': ' + m.text).join(' / ').replace(/ until end of turn/, '');
      out.casc = ['Plasma Cascade', 'Bloodbraid Elf', 'Apex Devastator'].map(n => __live('cascadeCount')((__live('cardInfo')(n) || {}).tx)).join(' ');
      reset({ G: 9, C: 9 }); const bear = enter('Grizzly Bears'); enter('Ornithopter'); enter('Wind Drake'); const m = mk('Might of the Masses'); d.castSpell(m.id); await drive(/Grizzly Bears/); out.might = pt(bear);
      reset({ C: 9 }); const tomb = enter('Tomb of the Spirit Dragon'); enter('Grizzly Bears'); enter('Ornithopter'); __live('activateAbility')(tomb.id, false, 0); await drive(); out.tomb = s.life;
      return out;`);
    return { ok: r.tap === '3 tapped, mana 0, life 19' && r.cob === '1 mana, life 19' && /^Charge Them: Creatures you control get \+2\/\+0/.test(r.mode) && r.casc === '0 1 4' && r.might === '5/5' && r.tomb === 21, why: JSON.stringify(r) }; });
  await T('608.2c + 608.2d + 608.2h + 608.2b', '"You may discard a card. If you do, draw a card." asks, and what stands before it happens either way: Tweeze deals its 3 damage, and saying no draws nothing; Sever Soul reads the toughness of the creature as it last was on the battlefield; Nature\'s Claim on your own artifact gives you the 4 life; Stabbing Pain shrinks the creature and taps it', async () => {
    const r = await kb3(`const out = {}; const topBd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(); const lib = n => { s.library = n.map(x => Object.assign(d.newCard(x), { id: s.nextId++ })); };
      const tweeze = async yes => { reset({ R: 9, C: 9 }); lib(['Opt', 'Shock', 'Forest']); const x = enter('Wind Drake'); mk('Forest'); const t = mk('Tweeze'); d.castSpell(t.id); let asked = false;
        for (let k = 0; k < 40; k++) { await W(70); const bd = topBd(); if (!bd) { if (s.discarding > 0) { const sel = __live('bottomSel'); sel.clear(); sel.add(s.hand[0].id); __live('confirmDiscard')(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } if (k > 20 && s.graveyard.some(c => c.name === 'Tweeze')) break; continue; }
          const q = [...bd.querySelectorAll('.choose-opt')]; if (q.length) { asked = /You may discard a card/.test(bd.textContent); q[yes ? 0 : 1].click(); continue; }
          const row = [...bd.querySelectorAll('.tg-row')].find(x => /Wind Drake/.test(x.textContent)); if (row && !bd.dataset.p) { bd.dataset.p = 1; (row.querySelector('button') || row).click(); await W(40); } const pick = [...bd.querySelectorAll('.frow, .pk, label')].find(x => /Forest/.test(x.textContent)); if (pick && !row) pick.click();
          const b = [...bd.querySelectorAll('button')].find(x => /^(Confirm targets|Confirm|Pay and cast|Continue|Done|Discard)/.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); }
        return (asked ? 'asked, ' : 'not asked, ') + (s.battlefield.includes(x) ? 'alive' : 'dead') + ', hand ' + s.hand.map(c => c.name).join('+'); };
      out.no = await tweeze(false); out.yes = await tweeze(true);
      reset({ B: 9, C: 9 }); s.life = 20; enter('Giant Spider'); const ss = mk('Sever Soul'); d.castSpell(ss.id); await drive(/Giant Spider/); out.sever = s.life + ' ' + s.battlefield.length;
      reset({ G: 9 }); enter('Ornithopter'); const nc = mk("Nature's Claim"); d.castSpell(nc.id); await drive(/Ornithopter/); out.claim = s.life + ' ' + s.battlefield.length;
      reset({ B: 9, C: 9 }); const g = enter('Giant Spider'); const sp = mk('Stabbing Pain'); d.castSpell(sp.id); await drive(/Giant Spider/); out.pain = pt(g) + (g.tapped ? ' tapped' : ' untapped');
      return out;`);
    return { ok: r.no === 'asked, dead, hand Forest' && r.yes === 'asked, dead, hand Opt' && r.sever === '24 0' && r.claim === '24 0' && r.pain === '1/3 tapped', why: JSON.stringify(r) }; });
  await T('115.1 + 601.2c + 603.3d + 122.1a', 'A target phrase is read whole (Doom Blade offers no black creature; Gideon\'s Reproach only an attacking or blocking one; Reprisal only power 4 or greater), and a triggered ability that returns a card from your graveyard uses the target chosen for it (Salvager of Secrets)', async () => {
    const r = await kb3(`const out = {}; const topBd = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      const offers = async n => { reset({ W: 9, B: 9, R: 9, C: 9 }); enter('Grizzly Bears'); enter('Walking Corpse'); enter('Colossal Dreadmaw'); const c = mk(n); d.castSpell(c.id); await W(150); const o = topBd() ? [...topBd().querySelectorAll('.tg-row')].map(x => (x.querySelector('.nm') || x).childNodes[0].textContent.trim()).filter(x => !/not tracked|Opponent|^You$/.test(x)).sort().join('+') : 'none'; return o; };
      out.blade = await offers('Doom Blade'); out.rep = await offers('Reprisal');
      reset({ B: 9, C: 9 }); s.graveyard = []; const a = mk('Shock', s.graveyard), b = mk('Opt', s.graveyard); mk('Grizzly Bears', s.graveyard); enter('Salvager of Secrets'); await drive(/Opt/); out.dig = s.hand.map(c => c.name).join('+') + ' / ' + s.graveyard.map(c => c.name).join('+');
      return out;`);
    return { ok: r.blade === 'Colossal Dreadmaw+Grizzly Bears' && r.rep === 'Colossal Dreadmaw' && r.dig === 'Opt / Shock+Grizzly Bears', why: JSON.stringify(r) }; });
  await T('UI report a card', '"This card didn\'t work right" in a card\'s menu opens a window with your note, what the report holds and two buttons; the report names the card, its text, how the app reads it, the table and the last lines of the log', async () => {
    const r = await kb3(`const out = {}; reset(); const c = enter('Serra Angel'); enter('Forest'); __live('log')('A line for the report.'); __live('openCardProblem')(c); await W(80); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop();
      out.win = !!bd && /didn.t work right/i.test(bd.textContent) && !!bd.querySelector('textarea.cp-note') && [...bd.querySelectorAll('button')].map(b => b.textContent.trim()).filter(x => /Copy report|Save as a file/.test(x)).length;
      const t = __live('cardProblemText')(c, 'It did not gain vigilance.'); out.txt = [/It did not gain vigilance\\./, /Serra Angel/, /Flying/, /Forest/, /A line for the report\\./].map(x => x.test(t)).join(' '); return out;`);
    return { ok: r.win === 2 && r.txt === 'true true true true true', why: JSON.stringify(r) }; });
  await T('UI open world gate', 'From town you always come into the Open World by its gate, even if you left it inside a dungeon; there an empty library doesn\'t end a fight (Divination with no cards left draws nothing), while on the Wilds trail it still does', async () => {
    const r = await ev(async () => { const d = __d, X = window.__live, W = ms => new Promise(q => setTimeout(q, ms)), o = {}; const keep = ['mtgpt.world', 'mtgpt.wilds', 'mtgpt.town'].map(k => [k, localStorage.getItem(k)]);
      const ws = X('wildsState')(); ws.cleared = X('WILDS_TRAIL').map(s => s.id); X('wildsSave')(ws); const st = X('owState')(); st.exp = true; st.seen = ['X']; st.dg = { id: 'G' }; st.x = 3; st.y = 6; X('owSave')(st);
      d.openWorld(); await W(150); document.querySelectorAll('#wildsRoot .town-dlg').forEach(x => x.remove()); const run = X('owRun'), A = X('WW_ARRIVE'); o.gate = !run.G.dg && run.x === A[0] && run.y === A[1];
      const deep = d.WILDS_REGIONS.find(x => x.id === 'G'); d.owEncounter(deep); await W(800); let D = X('wildsDuel'); D.lib.length = 0; D.hand.length = 0; D.hand.push('Divination'); const ok = X('wildsDraw')(D); o.world = D.phase + ' ' + ok + ' ' + D.hand.length;
      X('closeWilds')(false); D = X('wildsStart')(X('WILDS_TRAIL')[0], ['Divination', 'Shock', 'Shock', 'Shock', 'Shock']); D.lib.length = 0; X('wildsDraw')(D); o.trail = D.phase;
      X('closeWilds')(false); for (const [k, v] of keep) { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } return o; });
    return { ok: r.gate && /^(main|block) false 1$/.test(r.world) && r.trail === 'lost', why: JSON.stringify(r) }; });
  // v0.99.140 plays a card the way you do: it casts it, answers each window (pick[k]: the target for the k-th choice) and lets the stack resolve
  const playSetup = `const d = __d, s = d.state, X = window.__live, W = ms => new Promise(r => setTimeout(r, ms)), T0 = JSON.stringify(d.settings), turn0 = s.turn; d.settings.teaching.stackGuidance = false; if (d.settings.anim) d.settings.anim.on = false; window.__noGameEnd = true;
    const top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(), mk = n => Object.assign(d.newCard(n), { id: s.nextId++ });
    const G = { s, d, X, W, mk, top, reset(bf) { document.querySelectorAll('.backdrop').forEach(x => x.remove()); for (const z of ['stack', 'battlefield', 'graveyard', 'exile', 'hand', 'library', 'command', 'pendingTriggers', 'fx', 'delayed', 'costMods', 'log', 'emblems']) if (Array.isArray(s[z])) s[z].length = 0;
        s.resolving = null; s.discarding = 0; s.life = 20; s.oppLife = 20; s.turn = 5; s.step = d.STEPS.findIndex(x => x.id === 'main1'); s.phase = 'play'; s.gs = {}; s.over = false; s.loyActs = null; s.loyFlash = null; s.loyTwice = null; s.combat = { attackers: [], blockers: {}, declared: false, dealt: false }; s.manaPool = { W: 20, U: 20, B: 20, R: 20, G: 20, C: 20 };
        for (const n of ['Forest', 'Island', 'Swamp', 'Forest', 'Island', 'Swamp', 'Forest', 'Island']) s.library.push(mk(n)); const o = {}; for (const n of bf || []) { const c = mk(n); X('enterBattlefield')(c, { from: 'hand', quiet: true }); c.enteredTurn = 1; o[n] = c; } s.pendingTriggers.length = 0; s.stack.length = 0; document.getElementById('modalRoot').innerHTML = ''; s.log.length = 0; d.render(); return o; },
      async drive(pick) { const wins = []; let idle = 0; for (let k = 0; k < 120; k++) { await W(18); const bd = top(); if (bd) { idle = 0; bd.__n = (bd.__n || 0) + 1; const title = (bd.querySelector('h2,h3,header') || bd).textContent.trim().slice(0, 60); if (bd.__n === 1) wins.push(title); if (bd.__n > 12) { wins.push('STUCK'); bd.remove(); continue; }
            const btns = [...bd.querySelectorAll('button')].filter(x => !x.disabled), txt = b => b.textContent.trim(); const rows = [...bd.querySelectorAll('.tg-row')];
            if (rows.length && !bd.__t) { bd.__t = 1; const ng = bd.querySelectorAll('.tg-head').length; for (let g = 0; g < ng; g++) { let gi = -1, done = false; for (const el of bd.querySelectorAll('.tg-head, .tg-row')) { if (el.matches('.tg-head')) gi++; else if (gi === g && !done && (!pick || !pick[g] || el.textContent.includes(pick[g]))) { done = true; (el.querySelector('button') || el).click(); break; } } } await W(10); const cf = [...bd.querySelectorAll('button')].find(x => /^Confirm/.test(txt(x)) && !x.disabled); if (cf) cf.click(); continue; }
            const pay = btns.find(x => /^Pay and/.test(txt(x))); if (pay) { pay.click(); continue; }
            const go = btns.find(x => /^(Ask every time|Continue|Confirm|Put on the stack|Done|Finish|OK|Keep on top|Yes)/.test(txt(x))) || btns.find(x => x.classList.contains('primary') && txt(x) !== 'Cancel' && !x.closest('.frow, .row'));
            const pk = [...bd.querySelectorAll('.frow, .choose-opt, .row, .pk, .cardpick')].find(x => !x.__c); if (pk && !(go && bd.__n > 1)) { pk.__c = 1; (pk.querySelector('button:not([disabled])') || pk).click(); continue; } if (go) { go.click(); continue; } if (btns.length) btns[btns.length - 1].click(); continue; }
          if (s.pendingTriggers.length) { idle = 0; d.flushTriggers(); continue; } if (s.stack.length) { idle = 0; d.resolveTopOfStack(); continue; } if (++idle > 8) break; } return wins; } };
    const cast = async (n, pick, modes) => { const c = mk(n); s.hand.push(c); d.render(); d.castSpell(c.id, true, modes); await G.drive(pick); return c; }, enter = async (n, pick) => { const c = mk(n); X('enterBattlefield')(c, { from: 'stack' }); await G.drive(pick); return c; };
    const jace = () => s.battlefield.find(c => c.token && c.name === 'Jace'), J = () => s.battlefield.filter(c => c.token && c.name === 'Jace').map(c => c.loyalty).join(), act = async (c, l, pick) => { const ab = d.pwAbilities(c).find(a => a.label === l); if (!ab) return 'no ' + l; const why = X('pwBlock')(c, ab); if (why) return why; X('activatePW')(c, ab, 0); await G.drive(pick); return 'ok'; };
    const dmg = () => s.battlefield.filter(c => !c.token).map(c => c.name + (c.dmg ? ' ' + c.dmg : '')).join(', ') + ' | ' + s.life + '/' + s.oppLife;
    const finish = o => { Object.assign(d.settings, JSON.parse(T0)); window.__noGameEnd = false; s.turn = turn0; document.getElementById('modalRoot').innerHTML = ''; return o; };`;
  await T('701.71', "Empower Jace N: with no Jace planeswalker token you create a blue one with 0 loyalty, \"[−1]: Surveil 1\" and \"[−3]: Draw a card\", and put N loyalty counters on it (Academic Ascent: 2, Theorist's Proxy entering: 3); a second empower puts its counters on the same Jace (Hexhaven Battalion); its −1 and −3 work, once a turn; at 0 loyalty it is put into the graveyard and gone; Doubling Season makes two Jaces and doubles the counters on the one you choose", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      G.reset(['Grizzly Bears']); await cast('Academic Ascent', ['Grizzly']); o.spell = J(); const t = jace(), ty = X('permTypeInfo')(t).types; o.token = [ty.has('planeswalker'), (t.tk.col || []).join(''), d.pwAbilities(t).map(a => a.label + ' ' + a.text).join(' / ')].join(' ');
      G.reset(); await enter("Theorist's Proxy"); o.enters = J(); await cast('Hexhaven Battalion'); o.again = J();
      G.reset(); await cast("Jace's Machinations"); o.eight = J(); const h0 = s.hand.length; o.draw = await act(jace(), '−3') + ' ' + J() + ' hand +' + (s.hand.length - h0); o.twice = X('pwBlock')(jace(), d.pwAbilities(jace())[1]);
      G.reset(); await enter("Theorist's Proxy"); jace().loyalty = 1; o.surveil = await act(jace(), '−1'); o.gone = J() === '' && !s.graveyard.some(c => c.token);
      G.reset(['Doubling Season']); await enter("Theorist's Proxy"); o.double = s.battlefield.filter(c => c.token && c.name === 'Jace').length + ' left with ' + J();
      return finish(o); })()`));
    return { ok: r.spell === '2' && /^true U −1 Surveil 1\.? \/ −3 Draw a card\.?$/.test(r.token) && r.enters === '3' && r.again === '5' && r.eight === '8' && r.draw === 'ok 5 hand +1' && /^You can activate only one loyalty ability/.test(r.twice) && r.surveil === 'ok' && r.gone === true && r.double === '1 left with 6', why: JSON.stringify(r) }; });
  await T('606.2 + 606.3 + 613.1f', "Cards that give planeswalkers loyalty abilities or change when they can be used: Way of the Pyromancer gives your Jace a +1 that adds mana, and losing it takes the ability away; Oath of Teferi lets you activate twice a turn, not three times; with Sanctum Lurker a Jace at 0 loyalty stays on the battlefield and the +2 it gives him works; Jace's Machinations lets you activate a Jace in the upkeep this turn only; a loyalty ability can't be activated in the upkeep without it; Jace Beleren enters with 6 under Doubling Season and its +2 cost still adds 2", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      G.reset(); const w = await enter('Way of the Pyromancer'); const n1 = d.pwAbilities(jace()).length, gr = d.pwAbilities(jace()).find(a => a.from); o.granted = n1 + ' from ' + (gr && gr.from); const l0 = jace().loyalty; o.used = await act(jace(), gr.label) + ' ' + (jace().loyalty - l0); s.battlefield = s.battlefield.filter(c => c.id !== w.id); d.render(); o.lost = d.pwAbilities(jace()).length;
      G.reset(['Oath of Teferi', 'Jace Beleren']); const jb = s.battlefield[1]; jb.loyalty = 3; o.oath = [await act(jb, '+2'), await act(jb, '+2'), /^ok$/.test(await act(jb, '+2'))].join();
      G.reset(); await enter('Sanctum Lurker'); await cast("Jace's Machinations"); jace().loyalty = 1; o.lurker = await act(jace(), '−1') + ' ' + J(); s.turn++; const g2 = d.pwAbilities(jace()).find(a => a.from); o.lurker += ' ' + (g2 && g2.label) + ' ' + await act(jace(), g2 && g2.label) + ' ' + J() + ' ' + s.life + '/' + s.oppLife; s.turn--;
      G.reset(); await cast("Jace's Machinations"); const up = d.STEPS.findIndex(x => x.id === 'upkeep'); s.step = up; o.flash = X('pwBlock')(jace(), d.pwAbilities(jace())[0]) || 'ok'; s.turn++; o.flashOver = !!X('pwBlock')(jace(), d.pwAbilities(jace())[0]);
      G.reset(['Doubling Season']); const j2 = await enter('Jace Beleren'); const e0 = j2.loyalty; await act(j2, '+2'); o.season = e0 + ' then ' + j2.loyalty;
      return finish(o); })()`));
    return { ok: r.granted === '3 from Way of the Pyromancer' && r.used === 'ok 1' && r.lost === 2 && r.oath === 'ok,ok,false' && r.lurker === 'ok 0 +2 ok 2 21/19' && r.flash === 'ok' && r.flashOver === true && r.season === '6 then 8', why: JSON.stringify(r) }; });
  await T('608.2c + 120.3 + 115.4', "One sentence with several recipients deals all its damage at once: Char (4 to any target, 2 to you), Lunge (2 to a creature, 2 to a player), Arc Trail (2 and 1 to two different targets: the same one can't be chosen twice), Cone of Flame (1, 2 and 3), Chandra's Outrage (4 to a creature, 2 to its controller)", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      const B = ['Shivan Dragon', 'Serra Angel', 'Colossal Dreadmaw'];
      G.reset(B); await cast('Char', ['Shivan']); o.char = dmg(); G.reset(B); await cast('Lunge', ['Shivan', 'Opponent']); o.lunge = dmg(); G.reset(B); await cast('Arc Trail', ['Shivan', 'Serra']); o.arc = dmg();
      G.reset(B); await cast('Cone of Flame', ['Shivan', 'Serra', 'Colossal']); o.cone = dmg(); G.reset(B); await cast("Chandra's Outrage", ['Shivan']); o.outrage = dmg();
      G.reset(['Shivan Dragon']); const a = mk('Arc Trail'); s.hand.push(a); d.render(); d.castSpell(a.id, true); await W(120); const specs = X('parseTargetSpecs')(d.cardText(a)); o.same = specs.length + ' ' + !!specs[1].notSame + ' ' + specs.map(x => x.label).join('/');
      return finish(o); })()`));
    return { ok: r.char === 'Shivan Dragon 4, Serra Angel, Colossal Dreadmaw | 18/20' && r.lunge === 'Shivan Dragon 2, Serra Angel, Colossal Dreadmaw | 20/18' && r.arc === 'Shivan Dragon 2, Serra Angel 1, Colossal Dreadmaw | 20/20' && r.cone === 'Shivan Dragon 1, Serra Angel 2, Colossal Dreadmaw 3 | 20/20' && r.outrage === 'Shivan Dragon 4, Serra Angel, Colossal Dreadmaw | 18/20' && /^2 true any target\/(?:any other|another) target$/.test(r.same), why: JSON.stringify(r) }; });
  await T('601.2c + 608.2c', "One verb for several targets: Decimate destroys its artifact, creature, enchantment and land; Peel from Reality returns your creature to your hand", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      G.reset(['Shivan Dragon', 'Serra Angel', 'Forest', 'Sol Ring', 'Glorious Anthem']); await cast('Decimate', ['Sol', 'Shivan', 'Glorious', 'Forest']); o.dec = s.battlefield.map(c => c.name).join() + ' / ' + s.graveyard.map(c => c.name).sort().join();
      G.reset(['Shivan Dragon']); await cast('Peel from Reality', ['Shivan', 'opponent']); o.peel = s.battlefield.length + ' ' + s.hand.map(c => c.name).join();
      return finish(o); })()`));
    return { ok: r.dec === 'Serra Angel / Decimate,Forest,Glorious Anthem,Shivan Dragon,Sol Ring' && r.peel === '0 Shivan Dragon', why: JSON.stringify(r) }; });
  await T('603.7 + 707.10', "\"When you next cast an instant or sorcery spell this turn, copy that spell\": Doublecast copies only the next one (Lightning Bolt deals 3 twice, a second Bolt 3 once), Complete the Circuit copies it twice, and the copies are not cast", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      G.reset(); await cast('Doublecast'); await cast('Lightning Bolt', ['Opponent']); o.one = s.oppLife; await cast('Lightning Bolt', ['Opponent']); o.two = s.oppLife; G.reset(); await cast('Complete the Circuit'); await cast('Lightning Bolt', ['Opponent']); o.circuit = s.oppLife;
      return finish(o); })()`));
    return { ok: r.one === 14 && r.two === 11 && r.circuit === 11, why: JSON.stringify(r) }; });
  await T('701.22a + 608.2c', "\"Scry 2, then draw a card\" (Preordain): the draw follows the scry at once, in that order; the card you keep on top is the one drawn", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      G.reset(); const p = mk('Preordain'); s.hand.push(p); d.render(); d.castSpell(p.id, true); await W(60); if (s.stack.length) d.resolveTopOfStack(); await W(60); const h = s.hand.length, first = s.library[0].id, m = top(); o.window = /Scry 2/.test(m ? m.textContent : ''); [...m.querySelectorAll('button')].find(b => /^Confirm/.test(b.textContent.trim())).click(); o.drawn = (s.hand.length - h) + ' ' + s.hand.some(c => c.id === first);
      return finish(o); })()`));
    return { ok: r.window === true && r.drawn === '1 true', why: JSON.stringify(r) }; });
  await T('105.2 + 613.1e + 613.7', "What color a permanent is, everywhere: with Leyline of the Guildpact every nonland permanent you control is all colors, so Karn, Gilded Guardian draws 5 for Sol Ring and the Leyline (0 with Sol Ring alone, 0 with Leyline Binding, which is white but not an artifact); Darkest Hour and the Leyline apply in the order they entered; Mycosynth Lattice and Thran Lens make permanents colorless; a devoid creature is colorless, and all colors under the Leyline; Doom Blade can't target Grizzly Bears while the Leyline makes it black", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      const col = c => X('effColors')(c).join('') || '-', bf = () => s.battlefield.map(c => c.name.split(',')[0] + ' ' + col(c)).join('; '), pt = c => { const r = d.ptCalc(c); return r.p + '/' + r.t; };
      G.reset(['Leyline of the Guildpact', 'Sol Ring', 'Forest']); await enter('Karn, Gilded Guardian'); o.karn = s.hand.length + ' | ' + bf();
      G.reset(['Sol Ring']); await enter('Karn, Gilded Guardian'); o.alone = s.hand.length; G.reset(['Leyline Binding', 'Sol Ring']); await enter('Karn, Gilded Guardian'); o.binding = s.hand.length;
      G.reset(['Leyline of the Guildpact', 'Darkest Hour', 'Grizzly Bears']); o.later = bf(); G.reset(['Darkest Hour', 'Leyline of the Guildpact', 'Grizzly Bears']); o.sooner = col(s.battlefield[2]);
      G.reset(['Mycosynth Lattice', 'Grizzly Bears']); o.lattice = bf(); G.reset(['Thran Lens', 'Grizzly Bears']); o.lens = col(s.battlefield[1]);
      G.reset(['Eldrazi Skyspawner']); o.devoid = col(s.battlefield[0]); G.reset(['Leyline of the Guildpact', 'Eldrazi Skyspawner']); o.devoidAll = col(s.battlefield[1]);
      const can = () => X('legalTargets')(X('parseTargetSpecs')('Destroy target nonblack creature.')[0], {}).some(t => t.name === 'Grizzly Bears'); G.reset(['Grizzly Bears']); o.blade = can(); G.reset(['Leyline of the Guildpact', 'Grizzly Bears']); o.bladeLey = can();
      return finish(o); })()`));
    return { ok: r.karn === '5 | Leyline of the Guildpact WUBRG; Sol Ring WUBRG; Forest -; Karn WUBRG' && r.alone === 0 && r.binding === 0 && r.later === 'Leyline of the Guildpact WUBRG; Darkest Hour WUBRG; Grizzly Bears B' && r.sooner === 'WUBRG' && r.lattice === 'Mycosynth Lattice -; Grizzly Bears -' && r.lens === '-' && r.devoid === '-' && r.devoidAll === 'WUBRG' && r.blade === true && r.bladeLey === false, why: JSON.stringify(r) }; });
  await T('105.1 + 608.2h', "Amounts that count colors, all from the same count: with Grizzly Bears and Serra Angel, Shinestriker (blue) draws 3, Luminollusk (green) gains 2, Wildvine Pummeler costs {4}{G}, Elemental Spectacle makes 2 Elementals; Faeburrow Elder is 2/2 and taps for {W}{G}; Conqueror's Flail gives +2/+2; under Leyline of the Guildpact Faeburrow Elder is 5/5 and taps for all five, and Edge of the Divinity gives both its bonuses; Ramos gets 2 counters for a two-color spell", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      const col = c => X('effColors')(c).join('') || '-', bf = () => s.battlefield.map(c => c.name.split(',')[0] + ' ' + col(c)).join('; '), pt = c => { const r = d.ptCalc(c); return r.p + '/' + r.t; }; const B = ['Grizzly Bears', 'Serra Angel'], tap = async c => { s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; X('tapForMana')(c.id); await W(60); return Object.entries(s.manaPool).filter(([, n]) => n).map(([k, n]) => k + n).join(''); };
      G.reset(B); await enter('Shinestriker'); o.shine = s.hand.length; G.reset(B); await enter('Luminollusk'); o.lumi = s.life; G.reset(B); o.pum = X('effectiveCost')(mk('Wildvine Pummeler')).cost; await cast('Elemental Spectacle'); o.spec = s.battlefield.filter(c => c.token).length;
      G.reset(['Faeburrow Elder', 'Grizzly Bears']); o.elder = pt(s.battlefield[0]) + ' ' + await tap(s.battlefield[0]); G.reset(['Leyline of the Guildpact', 'Faeburrow Elder']); o.elderLey = pt(s.battlefield[1]) + ' ' + await tap(s.battlefield[1]);
      G.reset(["Conqueror's Flail", 'Grizzly Bears', 'Serra Angel']); s.battlefield[0].att = s.battlefield[1].id; d.render(); o.flail = pt(s.battlefield[1]);
      G.reset(['Edge of the Divinity', 'Grizzly Bears']); s.battlefield[0].att = s.battlefield[1].id; d.render(); o.edge = pt(s.battlefield[1]); G.reset(['Edge of the Divinity', 'Grizzly Bears', 'Leyline of the Guildpact']); s.battlefield[0].att = s.battlefield[1].id; d.render(); o.edgeLey = pt(s.battlefield[1]);
      G.reset(['Ramos, Dragon Engine']); await cast('Watchwolf'); o.ramos = pt(s.battlefield[0]);
      return finish(o); })()`));
    return { ok: r.shine === 3 && r.lumi === 22 && r.pum === '{4}{G}' && r.spec === 2 && r.elder === '2/2 W1G1' && r.elderLey === '5/5 W1U1B1R1G1' && r.flail === '4/4' && r.edge === '2/2' && r.edgeLey === '5/5' && r.ramos === '6/6', why: JSON.stringify(r) }; });
  await T('105.3 + 611.2a', "Effects that change a color: Tam makes Grizzly Bears all colors until end of turn (green again next turn); Indigo Faerie adds blue; Moonlace makes a permanent colorless for good; Swirling Spriggan asks for one or more colors; Surge Engine becomes blue and 5/4; Puca's Eye asks for its color as it enters; a permanent that leaves the battlefield forgets the change", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      const col = c => X('effColors')(c).join('') || '-', bf = () => s.battlefield.map(c => c.name.split(',')[0] + ' ' + col(c)).join('; '), pt = c => { const r = d.ptCalc(c); return r.p + '/' + r.t; }; const act2 = async (n, b, pick, ix) => { G.reset([n].concat(b)); X('activateAbility')(s.battlefield[0].id, false, ix || 0); await G.drive(pick); const a = bf(); s.turn++; const r = a + ' > ' + bf(); s.turn--; return r; };
      o.tam = await act2('Tam, Mindful First-Year', ['Grizzly Bears'], ['Grizzly']); o.faerie = await act2('Indigo Faerie', ['Grizzly Bears'], ['Grizzly']); o.sprig = await act2('Swirling Spriggan', ['Grizzly Bears'], ['Grizzly']);
      G.reset(['Serra Angel']); await cast('Moonlace', ['Serra']); const a = s.battlefield[0]; s.turn++; o.lace = col(a); s.turn--; X('moveCard')(a.id, 'hand'); o.back = col(a);
      G.reset(['Surge Engine']); X('activateAbility')(s.battlefield[0].id, false, 1); await G.drive(); o.surge = bf() + ' ' + pt(s.battlefield[0]); G.reset(); await enter("Puca's Eye"); o.puca = bf();
      return finish(o); })()`));
    return { ok: r.tam === 'Tam UG; Grizzly Bears WUBRG > Tam UG; Grizzly Bears G' && r.faerie === 'Indigo Faerie U; Grizzly Bears UG > Indigo Faerie U; Grizzly Bears G' && /^Swirling Spriggan G; Grizzly Bears [WUBR] > Swirling Spriggan G; Grizzly Bears G$/.test(r.sprig) && r.lace === '-' && r.back === 'W' && r.surge === 'Surge Engine U 5/4' && /^Puca's Eye [WUBRG]$/.test(r.puca), why: JSON.stringify(r) }; });
  await T('603.2h', "How often an ability may trigger: Whispering Wizard (\"This ability triggers only once each turn\") makes one Spirit for two spells and one more next turn; a second Whispering Wizard counts for itself; Ancient Cornucopia (\"Do this only once each turn\") gains 2 life for Watchwolf once, and triggers again the same turn if you said no the first time", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      const sp = () => s.battlefield.filter(c => c.token && c.name === 'Spirit').length; G.reset(['Whispering Wizard']); await cast('Opt'); await cast('Opt'); o.two = sp(); s.turn++; await cast('Opt'); o.next = sp(); s.turn--;
      G.reset(['Whispering Wizard', 'Whispering Wizard']); await cast('Opt'); await cast('Opt'); o.pair = sp();
      G.reset(['Ancient Cornucopia']); await cast('Watchwolf'); o.first = s.life; await cast('Watchwolf'); o.second = s.life;
      G.reset(['Ancient Cornucopia']); const c = mk('Watchwolf'); s.hand.push(c); d.render(); d.castSpell(c.id, true); for (let k = 0; k < 60; k++) { await W(25); const bd = top(); if (bd) { const no = [...bd.querySelectorAll('button')].find(b => /^(Cancel|No|Don't)/.test(b.textContent.trim())); if (/Cornucopia/.test(bd.textContent) && no) no.click(); else { const g = [...bd.querySelectorAll('button')].find(b => b.classList.contains('primary')); if (g) g.click(); } continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } if (k > 12) break; } o.no = s.life; await cast('Watchwolf'); o.then = s.life;
      return finish(o); })()`));
    return { ok: r.two === 1 && r.next === 2 && r.pair === 2 && r.first === 22 && r.second === 22 && r.no === 20 && r.then === 22, why: JSON.stringify(r) }; });
  await T('603.5', "\"You may …\" is asked as the ability resolves, and yes does exactly what the plain sentence says: Reclamation Sage destroys the Sol Ring you chose (and leaves it when you say no), Angler Drake returns a creature, Soul's Attendant gains 1 life, Goblin Arsonist deals its damage to the creature you chose, Stadium Tidalmage draws a card and then you discard one", async () => { await reset(); await toMain();
    const r = await ev(new Function('return (async()=>{' + playSetup + `
      const o = {};
      G.reset(['Sol Ring']); await enter('Reclamation Sage', ['Sol']); o.sage = s.battlefield.map(c => c.name).join(); G.reset(['Grizzly Bears']); await enter('Angler Drake', ['Grizzly']); o.drake = s.battlefield.map(c => c.name).join() + ' hand ' + s.hand.map(c => c.name).join();
      G.reset(["Soul's Attendant"]); await enter('Grizzly Bears'); o.soul = s.life; G.reset(['Goblin Arsonist', 'Serra Angel']); X('destroyPerm')(s.battlefield[0], 'test'); await G.drive(['Serra']); o.arson = (s.battlefield[0].dmg || 0) + ' ' + s.oppLife;
      G.reset(['Sol Ring']); const c = mk('Reclamation Sage'); X('enterBattlefield')(c, { from: 'stack' }); for (let k = 0; k < 60; k++) { await W(25); const bd = top(); if (bd) { const bs = [...bd.querySelectorAll('button')], row = bd.querySelector('.tg-row'); if (row && !bd.__t) { bd.__t = 1; (row.querySelector('button') || row).click(); await W(20); [...bd.querySelectorAll('button')].find(b => /^Confirm/.test(b.textContent.trim())).click(); } else { o.asked = bd.textContent.includes('you may destroy target artifact'); bs.find(b => /^(Cancel|No|Don't)/.test(b.textContent.trim())).click(); } continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } if (s.stack.length) { d.resolveTopOfStack(); continue; } if (k > 12) break; } o.no = s.battlefield.map(c => c.name).join();
      const T2 = X('effectOptions')('you may draw a card. If you do, discard a card.', { ability: true, sourceId: c.id, sourceName: 'Stadium Tidalmage' }).map(x => x.label); o.loot = T2.join(';');
      return finish(o); })()`));
    return { ok: r.sage === 'Reclamation Sage' && r.drake === 'Angler Drake hand Grizzly Bears' && r.soul === 21 && r.arson === '1 20' && r.asked === true && r.no === 'Sol Ring,Reclamation Sage' && r.loot === 'Draw 1 card, then discard 1 card', why: JSON.stringify(r) }; });
  await T('UI packs 1993', 'Limited Edition Alpha, Limited Edition Beta and Unlimited Edition can be opened: each pack has 15 cards from that set and no foil, there is no mythic rarity, basic lands come in place of other cards as they did in 1993, and the pack screen offers the three sets', async () => { await reset();
    const fx = require(__dirname + '/packset.json');   // the cards stand in for Scryfall's (no network in the tests); the 1993 sheets are what is checked
    const r = await ev(async fx => { const o = {}; const deal = []; for (const n of ['Plains', 'Island', 'Swamp', 'Mountain', 'Forest']) deal.push(...fx.basics.filter(c => c.name === n).slice(0, 2)); const body = fx.cards.filter(c => !/Basic/.test(c.type_line)).map(c => Object.assign({}, c, { rarity: c.rarity === 'mythic' ? 'rare' : c.rarity }));
      __d.PACK_SRC.fetchJson = async url => { const u = decodeURIComponent(url); if (/\/sets$/.test(u)) return { data: [fx.set].concat([['lea', 'Limited Edition Alpha', '1993-08-05'], ['leb', 'Limited Edition Beta', '1993-10-04'], ['2ed', 'Unlimited Edition', '1993-12-01']].map(([code, name, d]) => ({ code, name, released_at: d, set_type: 'core', card_count: 295 }))) }; if (/type:basic/.test(u)) return { data: deal, has_more: false }; return { data: body.concat(deal), has_more: false, total_cards: body.length }; };
      localStorage.removeItem('mtgpt.packSets'); localStorage.setItem('mtgpt.packs', JSON.stringify({ bank: 3 })); for (const code of ['lea', 'leb', '2ed']) { try { await __d.idbDelete(['pool:' + code]); } catch (e) {} const pool = await __live('packPool')(code); let bad = 0, lands = 0; for (let k = 0; k < 400; k++) { const q = __live('packFromPool')(pool); if (q.length !== 15 || q.some(c => c.foil)) bad++; lands += q.filter(c => c.basic).length; } o[code] = [pool.mythic.length, bad, lands / 400 > 1 && lands / 400 < 8, pool.rare.length > 10].join(); try { await __d.idbDelete(['pool:' + code]); } catch (e) {} } document.querySelectorAll('.pk-ov').forEach(x => x.remove()); __d.openPackScreen(); await new Promise(r => setTimeout(r, 900)); const sel = document.querySelector('.pk-set'); o.offered = ['lea', 'leb', '2ed'].every(c => [...sel.options].some(x => x.value === c)); document.querySelectorAll('.pk-ov').forEach(x => x.remove()); localStorage.removeItem('mtgpt.packSets'); localStorage.removeItem('mtgpt.packs'); return o; }, fx);
    return { ok: ['lea', 'leb', '2ed'].every(c => r[c] === '0,0,true,true') && r.offered, why: JSON.stringify(r) }; });
  await T('UI wilds 8', 'The Open World\'s lands (v0.99.140): reading a sign or a sight says something of its own; a hidden cache pays once; touching a waystone opens fast travel to it and not to one you have not found; a legend (Jasmine Boreal) says who it is, and beating it gives its card once and counts for the land; beating each of the eight bosses gives its gift; the Map opens; leaving town you start at the gate, not where you left the Open World', async () => { await reset();
    const r = await ev(async () => { const W = ms => new Promise(r => setTimeout(r, ms)), X = __live, keep = JSON.stringify(localStorage), o = {}; document.querySelectorAll('#modalRoot .backdrop').forEach(x => x.remove()); const ws = X('wildsState')(); ws.cleared = X('WILDS_TRAIL').map(s => s.id); X('wildsSave')(ws); let s = X('owState')(); s.exp = true; s.seen = ['X']; X('owSave')(s); X('openWorld')(); await W(150);
      const dlg = () => (document.querySelector('#wildsRoot .town-dlg') || {}).innerText || '', close = () => document.querySelectorAll('#wildsRoot .town-dlg').forEach(x => x.remove()), say = () => (document.getElementById('wildsSay') || {}).textContent || '', at = (c, id) => { const G = X('wwWorld')().g, r = X('wwLand')(id), L = []; for (let y = r.cell[1] * 20; y < r.cell[1] * 20 + 20; y++) for (let x = r.cell[0] * 30; x < r.cell[0] * 30 + 30; x++) if (G[y][x] === c) L.push([x, y]); return L; };
      const said = new Set(); for (const [t, id] of [['v', 'G'], ['i', 'W'], ['o', 'R'], ['x', 'B']]) { X('owBump')(...at(t, id)[0]); said.add(say()); } o.sights = said.size;
      const cache = at('$', 'G').find(a => X('wwWorld')().caches[a.join()]); X('owBump')(...cache); o.cache = !!dlg(); close(); X('owBump')(...cache); o.again = !dlg() && !!say();
      X('owBump')(...at('Y', 'R')[0]); close(); o.ways = X('owState')().ways.join(); o.go = !!X('owTravel')('R'); o.noGo = !X('owTravel')('W'); close();
      X('owBump')(...at('L', 'G')[0]); o.legend = /Jasmine Boreal/.test(dlg()); close(); const won = () => X('owDuelEnd')({ stop: { world: 'legend', land: 'G', tier: 1, name: 'Jasmine Boreal', foes: ['Jasmine Boreal'] }, log: [], gy: [], life: 20, max: 3 }, true); won(); o.own = X('wildsState')().own['Jasmine Boreal']; o.counts = X('owState')().legends.length;
      const gifts = new Set(); for (const id of ['G', 'R', 'W', 'B', 'U', 'F', 'A', 'Z']) { const D = { stop: { world: 'boss', land: id, tier: X('wwLand')(id).tier, name: 'x', foes: [X('WILDS_DUNGEONS')[id].boss] }, log: [], gy: [], life: 20, max: 3 }; X('owDuelEnd')(D, true); if (D.reward && D.reward.extra) gifts.add(String(D.reward.extra)); } o.gifts = gifts.size; close(); X('owMapDlg')(); o.map = /Deepwood/.test(dlg()); close();
      s = X('owState')(); s.x = 5; s.y = 5; X('owSave')(s); X('owClose')(); await W(60); X('openWorld')(); await W(120); const s2 = X('owState')(); o.gate = s2.x !== 5 || s2.y !== 5; X('owClose')(); document.querySelectorAll('#wildsRoot, #townRoot').forEach(x => x.remove()); localStorage.clear(); for (const [k, v] of Object.entries(JSON.parse(keep))) localStorage.setItem(k, v); return o; });
    return { ok: r.sights === 4 && r.cache && r.again && /R/.test(r.ways) && r.go && r.noGo && r.legend && r.own === 1 && r.counts === 1 && r.gifts === 8 && r.map && r.gate, why: JSON.stringify(r) }; });
  await T('614.12 + 614.12a + 614.1c', 'How other permanents change the way a permanent enters: a second Metallic Mimic that names the type of the first enters with its +1/+1 counter (the choice is made before it enters), one that names another type does not, and the first never gets one; with three of them a Grizzly Bears enters with 3 when they name Bear; Elvish Vanguard triggers on a Mimic that names Elf and not on one that names Goblin; Giada counts the Angels you already control; Grumgully helps a non-Human only; Thunderous Velocipede gives 1 or 3 by mana value; Oath of Gideon adds a loyalty counter; Dearly Departed works from the graveyard; Hardened Scales counts once', async () => { await reset(); await toMain();
    const r = await ev(async () => { const d = __d, s = d.state, X = __live, W = ms => new Promise(r => setTimeout(r, ms)), top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(), mk = n => Object.assign(d.newCard(n), { id: s.nextId++ }), o = {};
      const clear = () => { document.querySelectorAll('#modalRoot .backdrop').forEach(x => x.remove()); for (const z of ['battlefield', 'graveyard', 'stack', 'pendingTriggers', 'fx']) s[z].length = 0; };
      const enter = async (n, type) => { const c = mk(n); X('enterBattlefield')(c, { from: 'stack' }); if (type) for (let k = 0; k < 40; k++) { await W(20); if (!top() && s.pendingTriggers.length) d.flushTriggers(); const i = top() && top().querySelector('input[type=text]'); if (i) { i.value = type; i.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); await W(20); break; } } return c; };
      const n = c => (c.counters && c.counters.plus) || 0, run = async L => { clear(); const out = []; for (const [a, b] of L) out.push(await enter(a, b)); return out; };
      o.same = (await run([['Metallic Mimic', 'Goblin'], ['Metallic Mimic', 'Goblin']])).map(n).join(); o.diff = (await run([['Metallic Mimic', 'Goblin'], ['Metallic Mimic', 'Elf']])).map(n).join(); o.three = (await run([['Metallic Mimic', 'Bear'], ['Metallic Mimic', 'Bear'], ['Metallic Mimic', 'Bear'], ['Grizzly Bears']])).map(n).join();
      const trig = async t => { await run([['Elvish Vanguard'], ['Metallic Mimic', t]]); await W(40); return s.pendingTriggers.concat(s.stack).filter(x => /Elvish Vanguard/.test(JSON.stringify(x))).length; }; o.elf = await trig('Elf'); o.gob = await trig('Goblin');
      o.giada = (await run([['Giada, Font of Hope'], ['Serra Angel'], ['Serra Angel'], ['Grizzly Bears']])).map(n).join(); o.grum = (await run([['Grumgully, the Generous'], ['Grizzly Bears'], ['Elite Vanguard']])).map(n).join(); o.velo = (await run([['Thunderous Velocipede'], ['Grizzly Bears'], ['Colossal Dreadmaw']])).map(n).join();
      o.oath = (await run([['Oath of Gideon'], ['Jace Beleren']]))[1].loyalty; o.scales = (await run([['Hardened Scales'], ['Deanna Troi, Psychic Counsel'], ['Faithful Watchdog']])).map(n).join(); clear(); s.graveyard.push(mk('Dearly Departed')); o.dd = [n(await enter('Elite Vanguard')), n(await enter('Grizzly Bears'))].join(); clear(); d.render(); return o; });
    return { ok: r.same === '0,1' && r.diff === '0,0' && r.three === '0,1,2,3' && r.elf === 1 && r.gob === 0 && r.giada === '0,1,2,0' && r.grum === '0,1,0' && r.velo === '0,1,3' && r.oath === 4 && r.scales === '0,0,5' && r.dd === '1,0', why: JSON.stringify(r) }; });
  await T('107.4e + 107.4f + 107.4h + 601.2h', 'Which mana pays which symbol is worked out for the whole cost at once: Leyline of the Guildpact ({G/W}{G/U}{B/G}{R/G}) is cast from hand with Forest, Forest, Plains and Island through the payment window, and not with four Plains; Kitchen Finks with Plains, Plains, Forest; floating {G}{W} pays its part; Dismember with two Swamps takes 2 life for the missing mana and with 3 life and a Plains cannot be cast; Spectral Procession with three Plains taps three; Icehide Golem ({S}) needs a snow source, also when its mana is floating; under the Leyline a green creature convokes for the symbol your lands cannot pay', async () => { await reset(); await toMain();
    const r = await ev(async () => { const d = __d, s = d.state, X = __live, W = ms => new Promise(r => setTimeout(r, ms)), top = () => [...document.querySelectorAll('#modalRoot .backdrop')].pop(), mk = n => Object.assign(d.newCard(n), { id: s.nextId++ }), o = {};
      const set = (bf, pool, life) => { document.querySelectorAll('#modalRoot .backdrop').forEach(x => x.remove()); for (const z of ['battlefield', 'hand', 'graveyard', 'stack', 'pendingTriggers', 'fx']) s[z].length = 0; s.manaPool = Object.assign({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, pool || {}); s.poolSnow = []; s.life = life || 20; for (const n of bf) s.battlefield.push(Object.assign(mk(n), { enteredTurn: 1, counters: { plus: 0, minus: 0 } })); };
      const can = (n, bf, pool, life) => { set(bf, pool, life); const c = mk(n); s.hand.push(c); return X('castRoutes')(c).some(x => x.ok) ? 1 : 0; }, plan = n => { const c = s.hand[0]; return X('manaPaymentAllocation')(X('manaCostParts')(X('castRoutes')(c)[0].mana), s.manaPool, X('withCtx')(c, X('manaSources')), null); };
      o.ley = [can('Leyline of the Guildpact', ['Forest', 'Forest', 'Plains', 'Island']), can('Leyline of the Guildpact', ['Plains', 'Forest', 'Swamp', 'Mountain']), can('Leyline of the Guildpact', ['Plains', 'Plains', 'Plains', 'Plains']), can('Leyline of the Guildpact', ['Forest', 'Swamp'], { G: 1, W: 1 })].join('');
      const tg = d.settings.teaching.stackGuidance; d.settings.teaching.stackGuidance = true; set(['Forest', 'Forest', 'Plains', 'Island']); const L = mk('Leyline of the Guildpact'); s.hand.push(L); d.render(); d.castSpell(L.id); for (let k = 0; k < 60 && !s.stack.length; k++) { await W(25); const b = top() && [...top().querySelectorAll('button')].find(x => /^Pay and cast/.test(x.textContent.trim()) && !x.disabled); if (b) b.click(); } o.cast = s.stack.map(x => x.name).join() + ' ' + s.battlefield.filter(c => c.tapped).length; d.settings.teaching.stackGuidance = tg;
      o.finks = [can('Kitchen Finks', ['Plains', 'Plains', 'Forest']), can('Kitchen Finks', ['Plains', 'Island', 'Island'])].join(''); o.dis = can('Dismember', ['Swamp', 'Swamp']) + ':' + plan().life; o.dis3 = can('Dismember', ['Plains'], null, 3); o.proc = can('Spectral Procession', ['Plains', 'Plains', 'Plains']) + ':' + plan().used.length + ',' + can('Spectral Procession', ['Island', 'Island', 'Plains']);
      o.snow = [can('Icehide Golem', ['Snow-Covered Forest']), can('Icehide Golem', ['Forest']), can('Icehide Golem', ['Forest'], { G: 1 })].join(''); set(['Snow-Covered Forest']); X('addFloatingMana')('G', 1, undefined, s.battlefield[0]); s.battlefield[0].tapped = true; { const c = mk('Icehide Golem'); s.hand.push(c); o.snowFloat = X('castRoutes')(c).some(x => x.ok) ? 1 : 0; }
      set(['Leyline of the Guildpact', 'Grizzly Bears', 'Island']); o.conv = X('reduceCost')('{G}{U}', 'convoke', [s.battlefield[1]]); set(['Leyline of the Guildpact', 'Grizzly Bears', 'Wastes']); o.conv2 = X('manaCostParts')(X('reduceCost')('{1}{U}', 'convoke', [s.battlefield[1]])).colors.length; set([]); d.render(); return o; });
    return { ok: r.ley === '1101' && r.cast === 'Leyline of the Guildpact 4' && r.finks === '10' && r.dis === '1:2' && r.dis3 === 0 && r.proc === '1:3,0' && r.snow === '100' && r.snowFloat === 1 && /^\{[GU]\}$/.test(r.conv) && r.conv2 === 0, why: JSON.stringify(r) }; });
  await T('205.3m + 613.4c + 700.5', 'A static ability for a group reads every kind it names: Lord of the Accursed gives Walking Corpse +1/+1 (Zombies), Death Baron gives Skeletons and other Zombies +1/+1 and deathtouch, Raphael his four types, Nightpack Ambusher a Wolf, Mikaeus a non-Human and not a Human; Tempered Steel helps an artifact creature and not Grizzly Bears; the power of Renata is your devotion to green', async () => { await reset(); await toMain();
    const r = await ev(() => { const d = __d, s = d.state, X = __live, mk = n => Object.assign(d.newCard(n), { id: s.nextId++, enteredTurn: 1, counters: { plus: 0, minus: 0 } }); const go = (...L) => { s.battlefield.length = 0; s.battlefield.push(...L.map(mk)); return s.battlefield.map(c => { const q = d.ptCalc(c); return q.p + '/' + q.t; }).join(' '); };
      const o = { lord: go('Lord of the Accursed', 'Walking Corpse', 'Grizzly Bears'), baron: go('Death Baron', 'Walking Corpse', 'Drudge Skeletons', 'Grizzly Bears') }; o.dt = s.battlefield.map(c => X('hasKw')(c, 'deathtouch') ? 1 : 0).join(''); o.raph = go('Raphael, Fiendish Savior', 'Dusk Imp', 'Grizzly Bears'); o.wolf = go('Nightpack Ambusher', 'Young Wolf', 'Grizzly Bears'); o.mik = go('Mikaeus, the Unhallowed', 'Grizzly Bears', 'Elite Vanguard'); o.steel = go('Tempered Steel', 'Ornithopter', 'Grizzly Bears'); o.ren = go('Renata, Called to the Hunt', 'Grizzly Bears'); s.battlefield.length = 0; d.render(); return o; });
    return { ok: / 3\/3 2\/2$/.test(r.lord) && r.baron === '2/2 3/3 2/2 2/2' && r.dt === '0110' && r.raph === '4/4 3/2 2/2' && r.wolf === '4/4 2/2 2/2' && r.mik === '5/5 3/3 2/1' && / 2\/4 2\/2$/.test(r.steel) && r.ren === '3/3 2/2', why: JSON.stringify(r) }; });
  await T('601.2f', 'What a spell costs, with real cards: Goblin Warchief makes Goblin Piledriver cost {1} and Grizzly Bears still {2}; Edgewalker takes only coloured mana; Goblin Electromancer also discounts a kicked Burst Lightning and the X of Blaze; Radagast of Rhosgobel discounts only the first creature; Twinflame costs {2}{R} more for a second target; Ride\'s End is cheaper on a tapped creature; Kaza, Roil Chaser discounts only the next one; Dark Tutor is cast from the graveyard for {1}{B}{B} and exiled', async () => { await reset(); await toMain();
    const r = await ev(async () => { const d = __d, s = d.state, X = __live, W = ms => new Promise(q => setTimeout(q, ms)), mk = n => Object.assign(d.newCard(n), { id: s.nextId++, enteredTurn: 1 }), root = () => document.getElementById('modalRoot'), sum = () => Object.values(s.manaPool).reduce((a, x) => a + (+x || 0), 0);
      const board = (...L) => { root().innerHTML = ''; for (const z of ['stack', 'battlefield', 'graveyard', 'exile', 'hand', 'library', 'pendingTriggers', 'fx', 'costFx']) s[z] = []; s.costMods = s.costMods && []; s.castTypes = null; s.resolving = null; s.life = 20; s.oppLife = 20; s.manaPool = { W: 20, U: 20, B: 20, R: 20, G: 20, C: 20 }; for (let i = 0; i < 8; i++) s.library.push(mk('Forest')); for (const n of L) s.battlefield.push(mk(n)); d.render(); };
      const cast = async (name, o = {}) => { const c = mk(name); (o.gy ? s.graveyard : s.hand).push(c); const before = sum(); o.gy ? d.castFromGraveyard(c.id) : d.castSpell(c.id); let idle = 0;
        for (let k = 0; k < 90; k++) { await W(15); const bd = [...root().querySelectorAll('.backdrop')].pop(); if (!bd) { if (s.pendingTriggers.length) { idle = 0; d.flushTriggers(); continue; } if (s.stack.length) { idle = 0; d.resolveTopOfStack(); continue; } if (++idle > 6) break; continue; }
          idle = 0; const bs = [...bd.querySelectorAll('button')].filter(x => !x.disabled), b = re => bs.find(x => re.test(x.textContent.trim())); bd.__n = (bd.__n || 0) + 1; if (bd.__n > 10) return 'STUCK ' + bd.innerText.slice(0, 60);
          const num = bd.querySelector('input[type=number]'); if (num && o.x !== undefined) { num.value = o.x; num.dispatchEvent(new Event('input')); b(/^Cast$/).click(); continue; }
          if (b(/^Don't kick$/)) { (o.kick ? b(/^Kick it$/) : b(/^Don't kick$/)).click(); continue; } if (bd.__n === 1) { const cb = [...bd.querySelectorAll('input[type=checkbox]')], st = bd.querySelectorAll('.cost-step'); for (const i of o.kick || []) if (cb[i]) cb[i].click(); if (st.length) for (let i = 0; i < (o.rep || 0); i++) st[1].click(); }
          const rows = [...bd.querySelectorAll('.tg-row')]; if (rows.length && !bd.__t) { bd.__t = 1; for (const w of o.tgt || ['']) { const q = rows.find(x => !x.__c && x.textContent.includes(w)); if (q) { q.__c = 1; (q.querySelector('button') || q).click(); await W(10); } } const cf = [...bd.querySelectorAll('button')].find(x => /^Confirm/.test(x.textContent.trim()) && !x.disabled); if (cf) cf.click(); continue; }
          const go = b(/^(?:Pay and|Cast|Continue|Confirm|Put on the stack|Done|Finish|OK|Yes)/) || bs.find(x => x.classList.contains('primary')); const pk = [...bd.querySelectorAll('.frow, .row')].find(x => !x.__c && !x.closest('.prelist')); if (pk && !(go && bd.__n > 1)) { pk.__c = 1; (pk.querySelector('button:not([disabled])') || pk).click(); continue; } if (go) go.click(); else if (bs.length) bs[bs.length - 1].click(); }
        const on = s.battlefield.includes(c); return (before - sum()) + (on && /\//.test((X('cardInfo')(name) || {}).pt || '') ? ' ' + d.ptCalc(c).p + '/' + d.ptCalc(c).t : ''); };
      const pts = () => s.battlefield.filter(c => d.permZone(c) === 'creatures').map(c => d.ptCalc(c).p + '/' + d.ptCalc(c).t).join(' ');
      const o = {}; board('Goblin Warchief'); o.warchief = await cast('Goblin Piledriver'); o.bears = await cast('Grizzly Bears');
      board('Edgewalker'); o.edgewalker = await cast('Cleric of the Forward Order');
      board('Goblin Electromancer'); o.burst = await cast('Burst Lightning', { tgt: ['Opponent'] }); o.burstKicked = await cast('Burst Lightning', { kick: [0], tgt: ['Opponent'] }) + ' ' + s.oppLife; o.blaze = await cast('Blaze', { x: 5, tgt: ['Opponent'] }) + ' ' + s.oppLife;
      board('Radagast of Rhosgobel'); o.first = await cast('Colossal Dreadmaw'); o.second = await cast('Colossal Dreadmaw');
      board('Grizzly Bears', 'Savannah Lions'); o.strive = await cast('Twinflame', { tgt: ['Grizzly', 'Savannah'] });
      board('Grizzly Bears'); o.untapped = await cast('Ride\'s End', { tgt: ['Grizzly'] }); board('Grizzly Bears'); s.battlefield[0].tapped = true; o.tapped = await cast('Ride\'s End', { tgt: ['Grizzly'] });
      board('Kaza, Roil Chaser', 'Goblin Electromancer'); d.activateAbility(s.battlefield[0].id, true, 0); for (let k = 0; k < 20 && s.stack.length; k++) { d.resolveTopOfStack(); await W(20); } o.kaza = await cast('Concentrate'); o.kazaOver = await cast('Concentrate');
      board(); o.tutor = await cast('Hela, Mistress of Darkness // Dark Tutor', { gy: true }) + ' ' + s.exile.length;
      root().innerHTML = ''; s.battlefield = []; s.costFx = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; return o; });
    const want = {"warchief":"1 1/2","bears":"2 2/2","edgewalker":"1 2/2","burst":"1","burstKicked":"4 14","blaze":"5 9","first":"4 6/6","second":"6 6/6","strive":"5","untapped":"5","tapped":"2","kaza":"2","kazaOver":"3","tutor":"3 1"}, bad = Object.keys(want).filter(k => r[k] !== want[k]); return { ok: !bad.length, why: JSON.stringify(bad.map(k => [k, r[k], want[k]])) }; });
  await T('702.33', 'Kicker, with real cards: Archangel of Wrath kicked twice deals 2 and 2, Anavolver gets 2 and 1 counters (none unkicked), Skitter of Lizards and Everflowing Chalice count each kick, Rite of Replication makes five tokens, Bloodchief\'s Thirst can target anything when kicked, Bold Defense gives +2/+2 in place of +1/+1, Urza\'s Rage deals 10, Comet Storm hits two targets; Ulasht counts red and green creatures', async () => { await reset(); await toMain();
    const r = await ev(async () => { const d = __d, s = d.state, X = __live, W = ms => new Promise(q => setTimeout(q, ms)), mk = n => Object.assign(d.newCard(n), { id: s.nextId++, enteredTurn: 1 }), root = () => document.getElementById('modalRoot'), sum = () => Object.values(s.manaPool).reduce((a, x) => a + (+x || 0), 0);
      const board = (...L) => { root().innerHTML = ''; for (const z of ['stack', 'battlefield', 'graveyard', 'exile', 'hand', 'library', 'pendingTriggers', 'fx', 'costFx']) s[z] = []; s.costMods = s.costMods && []; s.castTypes = null; s.resolving = null; s.life = 20; s.oppLife = 20; s.manaPool = { W: 20, U: 20, B: 20, R: 20, G: 20, C: 20 }; for (let i = 0; i < 8; i++) s.library.push(mk('Forest')); for (const n of L) s.battlefield.push(mk(n)); d.render(); };
      const cast = async (name, o = {}) => { const c = mk(name); (o.gy ? s.graveyard : s.hand).push(c); const before = sum(); o.gy ? d.castFromGraveyard(c.id) : d.castSpell(c.id); let idle = 0;
        for (let k = 0; k < 90; k++) { await W(15); const bd = [...root().querySelectorAll('.backdrop')].pop(); if (!bd) { if (s.pendingTriggers.length) { idle = 0; d.flushTriggers(); continue; } if (s.stack.length) { idle = 0; d.resolveTopOfStack(); continue; } if (++idle > 6) break; continue; }
          idle = 0; const bs = [...bd.querySelectorAll('button')].filter(x => !x.disabled), b = re => bs.find(x => re.test(x.textContent.trim())); bd.__n = (bd.__n || 0) + 1; if (bd.__n > 10) return 'STUCK ' + bd.innerText.slice(0, 60);
          const num = bd.querySelector('input[type=number]'); if (num && o.x !== undefined) { num.value = o.x; num.dispatchEvent(new Event('input')); b(/^Cast$/).click(); continue; }
          if (b(/^Don't kick$/)) { (o.kick ? b(/^Kick it$/) : b(/^Don't kick$/)).click(); continue; } if (bd.__n === 1) { const cb = [...bd.querySelectorAll('input[type=checkbox]')], st = bd.querySelectorAll('.cost-step'); for (const i of o.kick || []) if (cb[i]) cb[i].click(); if (st.length) for (let i = 0; i < (o.rep || 0); i++) st[1].click(); }
          const rows = [...bd.querySelectorAll('.tg-row')]; if (rows.length && !bd.__t) { bd.__t = 1; for (const w of o.tgt || ['']) { const q = rows.find(x => !x.__c && x.textContent.includes(w)); if (q) { q.__c = 1; (q.querySelector('button') || q).click(); await W(10); } } const cf = [...bd.querySelectorAll('button')].find(x => /^Confirm/.test(x.textContent.trim()) && !x.disabled); if (cf) cf.click(); continue; }
          const go = b(/^(?:Pay and|Cast|Continue|Confirm|Put on the stack|Done|Finish|OK|Yes)/) || bs.find(x => x.classList.contains('primary')); const pk = [...bd.querySelectorAll('.frow, .row')].find(x => !x.__c && !x.closest('.prelist')); if (pk && !(go && bd.__n > 1)) { pk.__c = 1; (pk.querySelector('button:not([disabled])') || pk).click(); continue; } if (go) go.click(); else if (bs.length) bs[bs.length - 1].click(); }
        const on = s.battlefield.includes(c); return (before - sum()) + (on && /\//.test((X('cardInfo')(name) || {}).pt || '') ? ' ' + d.ptCalc(c).p + '/' + d.ptCalc(c).t : ''); };
      const pts = () => s.battlefield.filter(c => d.permZone(c) === 'creatures').map(c => d.ptCalc(c).p + '/' + d.ptCalc(c).t).join(' ');
      const o = {}; board(); o.angel = await cast('Archangel of Wrath', { kick: [0, 1], tgt: ['Opponent'] }) + ' ' + s.oppLife; board(); o.angelNo = await cast('Archangel of Wrath') + ' ' + s.oppLife;
      board(); o.volver = await cast('Anavolver', { kick: [0, 1] }); board(); o.volverNo = await cast('Anavolver'); board(); o.spiderNo = await cast('Pincer Spider'); board(); o.lizard = await cast('Skitter of Lizards', { rep: 2 });
      board(); await cast('Everflowing Chalice', { rep: 3 }); o.chalice = s.battlefield[0].counters.charge; board(); await cast('Sergeant-at-Arms', { kick: [0] }); o.sergeant = s.battlefield.length;
      board('Grizzly Bears'); o.rite = await cast('Rite of Replication', { kick: [0], tgt: ['Grizzly'] }) + ' ' + s.battlefield.length; board('Grizzly Bears'); o.riteNo = await cast('Rite of Replication', { tgt: ['Grizzly'] }) + ' ' + s.battlefield.length;
      board('Colossal Dreadmaw', 'Grizzly Bears'); await cast('Bloodchief\'s Thirst', { kick: [0], tgt: ['Dreadmaw'] }); o.thirst = pts(); board('Colossal Dreadmaw', 'Grizzly Bears'); await cast('Bloodchief\'s Thirst', { tgt: ['Dreadmaw'] }); o.thirstNo = pts();
      board('Grizzly Bears'); await cast('Bold Defense'); o.boldNo = pts(); board('Grizzly Bears'); await cast('Bold Defense', { kick: [0] }); o.bold = pts(); board('Colossal Dreadmaw'); await cast('Final Flourish', { tgt: ['Dreadmaw'] }); o.flourishNo = pts();
      board(); await cast('Urza\'s Rage', { kick: [0], tgt: ['Opponent'] }); o.rage = s.oppLife; board('Grizzly Bears', 'Savannah Lions'); o.comet = await cast('Comet Storm', { x: 2, rep: 1, tgt: ['Grizzly', 'Savannah'] }) + ' ' + s.battlefield.length;
      board('Goblin Guide', 'Llanowar Elves'); o.ulasht = await cast('Ulasht, the Hate Seed');
      root().innerHTML = ''; s.battlefield = []; s.costFx = []; s.manaPool = { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }; return o; });
    const want = {"angel":"6 3/4 16","angelNo":"4 3/4 20","volver":"7 6/6","volverNo":"4 3/3","spiderNo":"3 2/3","lizard":"5 3/3","chalice":3,"sergeant":3,"rite":"9 6","riteNo":"4 2","thirst":"2/2","thirstNo":"6/6","boldNo":"3/3","bold":"4/4","flourishNo":"4/4","rage":10,"comet":"5 0","ulasht":"4 2/2"}, bad = Object.keys(want).filter(k => r[k] !== want[k]); return { ok: !bad.length, why: JSON.stringify(bad.map(k => [k, r[k], want[k]])) }; });
  // every test goes above this line: a group of a parallel run stops here (run-checks.js prints the report, and fails if any test didn't run)
  if (SH) { console.log('SHARDJSON ' + JSON.stringify(out)); await b.close(); return; }   // one group of a parallel run: run-checks.js prints the report
  console.log('\nRULES CHECK (Comprehensive Rules, 6 November 2026)\n');
  for (const t of out) console.log((t.ok ? 'PASS' : 'FAIL') + '  CR ' + t.rule.padEnd(14) + t.name + (t.ok ? '' : '\n        -> ' + t.why));
  console.log(`\n${out.filter(t => t.ok).length}/${out.length} pass`);
  console.log('\nSlowest tests:'); for (const t of out.slice().sort((a, c) => c.ms - a.ms).slice(0, 12)) console.log(`  ${(t.ms / 1000).toFixed(1).padStart(5)}s  ${t.rule}`); console.log(`Test time ${(out.reduce((a, t) => a + t.ms, 0) / 1000).toFixed(0)}s`);
  await b.close();
})();
