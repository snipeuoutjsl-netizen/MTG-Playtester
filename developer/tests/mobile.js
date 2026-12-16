// Phone/tablet checks (v0.99.54): run like cr-rules.js. A phone held sideways gets the widened viewport; touch drag plays a land;
// press-and-hold opens the card menu; an upright phone gets the one-column table and the portrait Library.
const { setup } = require(__dirname+'/common.js');
(async()=>{
const {b,p}=await setup({ viewport:{width:844,height:390}, screen:{width:844,height:390}, deviceScaleFactor:3, isMobile:true, hasTouch:true, userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Mobile Safari/537.36' });
const errs=[]; p.on('pageerror',e=>errs.push(e.message));
await p.evaluate(()=>{ if(__d.state.phase==='mull'){__d.keepHand(); if(__d.state.bottomPhase)__d.finishMulligan();} __d.render(); }); await p.waitForTimeout(600);
const res = []; const ok = (name, c, why) => { res.push(c); console.log((c ? 'PASS  ' : 'FAIL  ') + name + (c ? '' : '  ' + why)); };
const vw = await p.evaluate(()=>innerWidth); ok('widened viewport on a sideways phone', vw >= 1180, 'width ' + vw);
const cdp = await p.context().newCDPSession(p);
const diag = async (x, y) => p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return { at: e ? (e.id || e.className || e.tagName).toString().slice(0, 50) : null, modals: [...document.querySelectorAll('#modalRoot .backdrop')].map(b => (b.querySelector('header') || b).innerText.split('\n')[0]).join('|'), phase: __d.state.phase + ':' + __d.state.step, dealing: document.body.classList.contains('dealing'), stack: __d.state.stack.length, pend: __d.state.pendingTriggers.length }; }, [x, y]);
const ready = async () => { await p.evaluate(()=>{ const s=__d.state; if (s.phase==='pregame') __d.finishPregame(); if (s.stack) s.stack.length=0; if (s.pendingTriggers) s.pendingTriggers.length=0; document.getElementById('modalRoot').innerHTML=''; __d.render(); }); await p.waitForTimeout(500); };   // a random opening hand can start on the pre-game screen (Leylines and the like): play from the real table
const touch = async (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x,y])=>({x,y})) });
// drag a land from hand to the battlefield
await ready();
await p.evaluate(()=>{ const s=__d.state; if(!s.hand.some(x=>__d.isLandName(x.name))){ const i=s.library.findIndex(x=>__d.isLandName(x.name)); s.hand.push(s.library.splice(i,1)[0]); __d.render(); } }); await p.waitForTimeout(900);
const info = await p.evaluate(()=>{ const s=__d.state; let c=s.hand.find(x=>__d.isLandName(x.name)); if(!c){ const i=s.library.findIndex(x=>__d.isLandName(x.name)); c=s.library.splice(i,1)[0]; s.hand.push(c); __d.render(); } const el=document.querySelector(`#row-hand .card[data-id="${c.id}"]`)||[...document.querySelectorAll('#row-hand .card')].find(e=>e.textContent.includes(c.name)); const r=el.getBoundingClientRect(); const mat=document.querySelector('#mat').getBoundingClientRect(); return {id:c.id, name:c.name, x:r.left+r.width/2, y:r.top+r.height/2, tx:mat.left+mat.width/2, ty:mat.top+mat.height*0.35, bf:s.battlefield.length}; });
const dg1 = await diag(info.x, info.y); await touch('touchStart', [[info.x,info.y]]);
for (let i=1;i<=12;i++){ await touch('touchMove', [[info.x+(info.tx-info.x)*i/12, info.y+(info.ty-info.y)*i/12]]); await p.waitForTimeout(16); }
await touch('touchEnd', []); await p.waitForTimeout(600);
const dr = await p.evaluate(id=>({onBf:__d.state.battlefield.some(c=>c.id===id), inHand:__d.state.hand.some(c=>c.id===id)}), info.id); ok('touch drag plays a land from hand', dr.onBf && !dr.inHand, JSON.stringify({ dr, dg1, after: await diag(info.tx, info.ty) }));
await p.waitForTimeout(1200);   // let the played land settle
await ready();
// long press on a hand card opens the card menu
const h2 = await p.evaluate(()=>{ const el=document.querySelector('#row-hand .card'); const r=el.getBoundingClientRect(); return {x:r.left+r.width/2,y:r.top+r.height/2}; });
const dg2 = await diag(h2.x, h2.y); await touch('touchStart', [[h2.x,h2.y]]); await p.waitForTimeout(650); await touch('touchEnd', []); await p.waitForTimeout(200);
ok('press and hold opens the card menu', await p.evaluate(()=>!!document.querySelector('#ctxMenu:not([hidden])')), 'menu closed ' + JSON.stringify(dg2));
await p.setViewportSize({width:390,height:844}); await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 3, mobile: true, screenWidth: 390, screenHeight: 844, screenOrientation: { type: 'portraitPrimary', angle: 0 } }); await p.evaluate(()=>{ window.__fitViewport && window.__fitViewport(); window.dispatchEvent(new Event('resize')); }); await p.waitForTimeout(300);
await p.waitForTimeout(400);
await p.evaluate(()=>{ document.getElementById('modalRoot').innerHTML=''; document.querySelector('#ctxMenu') && (document.querySelector('#ctxMenu').hidden = true); __d.render(); }); await p.waitForTimeout(300);
await p.waitForTimeout(1200);
{ await ready(); const before = await p.evaluate(()=>__d.state.step + '/' + __d.state.turn);
  const m = await p.evaluate(()=>{ const r=document.querySelector('#zone-creatures').getBoundingClientRect(); return { x: r.right - 40, y: r.top + r.height/2 }; });
  const dg3 = await diag(m.x, m.y); await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:m.x,y:m.y}] });
  for (let i=1;i<=8;i++){ await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x:m.x-25*i,y:m.y+2}] }); }   // v0.99.137 a quick swipe, so a busy machine doesn't make it look slow
  await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  let after = before; for (let k = 0; k < 40 && after === before; k++) { await p.waitForTimeout(50); after = await p.evaluate(()=>__d.state.step + '/' + __d.state.turn); }   // wait for the step to change, up to 2 s
  ok('upright: swiping the table left moves to the next step', before !== after, before + ' -> ' + after + ' ' + JSON.stringify(dg3)); }
const up = await p.evaluate(()=>({ ui: document.documentElement.classList.contains('portrait-ui'), w: innerWidth, sw: document.documentElement.scrollWidth, col: getComputedStyle(document.getElementById('table')).gridTemplateColumns.split(' ').length, matCols: getComputedStyle(document.getElementById('mat')).gridTemplateColumns.split(' ').length, landsLeft: (()=>{ const a=document.getElementById('zone-lands').getBoundingClientRect(), b=document.getElementById('zone-noncreature').getBoundingClientRect(); return Math.abs(a.top-b.top)<4 && a.right<=b.left+1; })(), drawer: getComputedStyle(document.getElementById('btnSideDrawer')).display }));
ok('upright phone gets the one-column table (lands left and other permanents right in one zone), no sideways scrolling', up.ui && up.w === 520 && up.sw <= up.w && up.col === 1 && up.matCols === 2 && up.landsLeft && up.drawer !== 'none', JSON.stringify(up));
await p.evaluate(()=>__d.openHall()); await p.waitForTimeout(600);
const shelf = await p.evaluate(()=>{ const bx=[...document.querySelectorAll('#hall .lib-shelf-box')]; const fits = bx.every(b=>{ const r=b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1; }); return { n: bx.length, fits, sw: document.documentElement.scrollWidth, w: innerWidth }; });   // v0.99.108 the shelf of deck boxes first
await p.evaluate(()=>{ const b=document.querySelector('#hall .lib-shelf-box'); if (b) b.click(); }); await p.waitForTimeout(400);
const hp = await p.evaluate(()=>{ const h=document.getElementById('hall'), side=h.querySelector('.lib-side'), main=h.querySelector('.lib-main'), go=[...h.querySelectorAll('.lib-head-go button')].find(b=>/Begin goldfish/i.test(b.textContent)); const r=go&&go.getBoundingClientRect(); return { lib: h.classList.contains('lib2'), stacked: !!(side&&main) && side.getBoundingClientRect().bottom <= main.getBoundingClientRect().top + 1, goFits: !!r && r.left >= 0 && r.right <= innerWidth + 1, sw: document.documentElement.scrollWidth, w: innerWidth }; });
ok('upright Library: the shelf of deck boxes fits (two to a row), picking a box opens the deck page, the collection is stacked above it, Begin goldfish fits, no sideways scrolling', shelf.n > 0 && shelf.fits && shelf.sw <= shelf.w && hp.lib && hp.stacked && hp.goFits && hp.sw <= hp.w, JSON.stringify({ shelf, hp })); await p.evaluate(()=>__d.closeHall(false));
// v0.99.140 the tap after a quick sideways swipe on the table counts: the browser used to start a scroll glide and spend the tap on stopping it
{ await p.evaluate(()=>{ document.getElementById('modalRoot').innerHTML=''; __d.closeHall && __d.closeHall(); document.body.classList.remove('hand-tuck'); __d.render(); window.__taps = 0; document.getElementById('handTab').addEventListener('click', () => window.__taps++, true); }); await p.waitForTimeout(300); const N = 8; let got = 0;
  for (let k = 0; k < N; k++) { const m = await p.evaluate(()=>{ document.querySelectorAll('#modalRoot .backdrop').forEach(x=>x.remove()); const r=document.querySelector('#zone-creatures').getBoundingClientRect(); return { x: r.right - 40, y: r.top + r.height/2 }; });
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[m] }); for (let i=1;i<=8;i++) await cdp.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{ x:m.x-25*i, y:m.y+2 }] }); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(500);
    const q = await p.evaluate(()=>{ document.querySelectorAll('#modalRoot .backdrop').forEach(x=>x.remove()); window.__taps = 0; const r=document.getElementById('handTab').getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2 }; });
    await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[q] }); await p.waitForTimeout(70); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(300); if (await p.evaluate(()=>window.__taps === 1)) got++; }
  ok('upright: the first tap after a quick sideways swipe on the table always counts', got === N, got + ' of ' + N + ' taps'); }
// v0.99.92 the hand's handle is part of the hand tray (not floating over the table or a window); tapping it tucks and raises the hand
{ await p.evaluate(()=>{ document.getElementById('modalRoot').innerHTML=''; document.body.classList.remove('hand-tuck'); __d.render(); }); await p.waitForTimeout(300);
  const b0 = await p.evaluate(()=>{ const t=document.getElementById('handTab'), r=t.getBoundingClientRect(); return { inTray: t.parentElement && t.parentElement.id === 'handWrap', y: Math.round(r.top), x: r.left + r.width/2, cy: r.top + r.height/2, w: Math.round(r.width), txt: t.textContent }; });
  await p.touchscreen.tap(b0.x, b0.cy); await p.waitForTimeout(450);
  const b1 = await p.evaluate(()=>{ const r=document.getElementById('handTab').getBoundingClientRect(); return { tuck: document.body.classList.contains('hand-tuck'), y: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight, txt: document.getElementById('handTab').textContent }; });
  await p.touchscreen.tap(b0.x, b1.y + 10); await p.waitForTimeout(450);
  const b2 = await p.evaluate(()=>({ tuck: document.body.classList.contains('hand-tuck') }));
  ok('upright: the hand handle is part of the hand tray; tap it to hide the hand (only the handle stays, at the bottom) and again to show it', b0.inTray && b0.w > 300 && b1.tuck && b1.y > b0.y && b1.bottom <= b1.vh + 1 && /Show hand/.test(b1.txt) && !b2.tuck, JSON.stringify({ b0, b1, b2 })); }
// v0.99.130 a deck with a Companion section: the companion pile shows beside the other piles and fits; in your main phase with {3}, tapping it puts the companion into your hand
{ const cp = await p.evaluate(async ()=>{ const W=ms=>new Promise(r=>setTimeout(r,ms)), nl=String.fromCharCode(10); const decks=JSON.parse(localStorage.getItem('mtgpt.decks')||'{}'), old={ cur: localStorage.getItem('mtgpt.current'), mode: localStorage.getItem('mtgpt.mode') };
    decks.CompPhone={ text: ['Companion','1 Lurrus of the Dream-Den','','Deck','24 Plains','36 Grizzly Bears','','Sideboard','1 Lurrus of the Dream-Den'].join(nl) }; localStorage.setItem('mtgpt.decks', JSON.stringify(decks)); localStorage.setItem('mtgpt.mode', JSON.stringify('standard')); localStorage.setItem('mtgpt.current', JSON.stringify('CompPhone'));
    const cf=window.confirm; window.confirm=()=>true; document.getElementById('modalRoot').innerHTML=''; __d.startGame(); await W(500); if (__d.state.phase==='mull') __d.keepHand(); await W(200); if (__d.state.phase==='pregame') __d.finishPregame(); await W(200); window.confirm=cf;
    document.getElementById('modalRoot').innerHTML=''; const s=__d.state; s.step=__d.STEPS.findIndex(x=>x.id==='main1'); s.manaPool={ W:0, U:0, B:0, R:0, G:0, C:3 }; __d.render(); await W(300);
    const pile=document.getElementById('pile-companion'), st=document.getElementById('compStack'), r=st.getBoundingClientRect(), g=document.querySelector('#piles .stack[data-open=graveyard]').getBoundingClientRect(), piles=[...document.querySelectorAll('#piles .pile:not([hidden])')].map(x=>x.getBoundingClientRect());
    return { shown: !pile.hidden && r.width > 0, ready: st.classList.contains('comp-ready'), fits: piles.every(q=>q.left >= 0 && q.right <= innerWidth + 1), n: piles.length, w: Math.round(r.width), h: Math.round(r.height), gw: Math.round(g.width), gh: Math.round(g.height), x: r.left + r.width/2, y: r.top + r.height/2, sw: document.documentElement.scrollWidth, vw: innerWidth, old }; });
  let payBtn = null; if (cp.shown) { await p.touchscreen.tap(cp.x, cp.y); await p.waitForTimeout(500); payBtn = await p.evaluate(()=>{ const b=[...document.querySelectorAll('#modalRoot button.primary')].find(x=>/^Pay and put it into your hand$/.test(x.textContent.trim()) && !x.disabled); if (!b) return null; const r=b.getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, fits: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight }; }); if (payBtn) { await p.touchscreen.tap(payBtn.x, payBtn.y); await p.waitForTimeout(500); } }
  const cq = await p.evaluate(async old=>{ const W=ms=>new Promise(r=>setTimeout(r,ms)); const s=__d.state, inHand=s.hand.some(c=>c.name==='Lurrus of the Dream-Den'), used=!!s.companionUsed, hid=document.getElementById('pile-companion').hidden;
    const decks=JSON.parse(localStorage.getItem('mtgpt.decks')||'{}'); delete decks.CompPhone; localStorage.setItem('mtgpt.decks', JSON.stringify(decks)); if (old.cur!==null) localStorage.setItem('mtgpt.current', old.cur); if (old.mode!==null) localStorage.setItem('mtgpt.mode', old.mode);
    const cf=window.confirm; window.confirm=()=>true; document.getElementById('modalRoot').innerHTML=''; __d.startGame(); await W(500); if (__d.state.phase==='mull') __d.keepHand(); await W(200); if (__d.state.phase==='pregame') __d.finishPregame(); await W(200); window.confirm=cf; document.getElementById('modalRoot').innerHTML='';
    return { inHand, used, hid, after: document.getElementById('pile-companion').hidden }; }, cp.old);
  ok('upright phone: a deck with a Companion section shows the companion pile beside the others with no sideways scrolling, as big to tap as the graveyard; tapping it in your main phase with {3} opens the payment window (its Pay button on screen) and paying puts Lurrus into your hand (a deck without one has no companion pile)', cp.shown && cp.ready && cp.fits && cp.sw <= cp.vw && cp.w >= cp.gw - 1 && cp.h >= cp.gh - 1 && !!payBtn && payBtn.fits && cq.inHand && cq.used && cq.after, JSON.stringify({ cp, payBtn, cq })); }
// v0.99.92 no Resolving screen: Kozilek's Command (X = 5, modes 1 and 2) makes its tokens, opens only the scry window (fully on screen), then draws and goes to the graveyard
{ const k = await p.evaluate(async ()=>{ const s=__d.state, W=ms=>new Promise(r=>setTimeout(r,ms)); document.getElementById('modalRoot').innerHTML=''; s.phase='play'; s.step=3; s.stack.length=0;
    const c=Object.assign(__d.newCard("Kozilek's Command"),{id:s.nextId++}); c.modes=[0,1]; c.xValue=5; c.targets=[{kind:'player',id:'you',name:'You'},{kind:'player',id:'you',name:'You'}];
    s.stack.push(c); const bf0=s.battlefield.length, h0=s.hand.length; __d.resolveTopOfStack(); await W(500);
    const panel=!!document.querySelector('.res-panel'), stage=!document.getElementById('stackStage').hidden && /Resolving/.test(document.getElementById('stackStage').textContent);
    const m=document.querySelector('#modalRoot .modal'), mr=m&&m.getBoundingClientRect(); const btn=m&&[...m.querySelectorAll('button')].find(b=>/^Confirm/.test(b.textContent)); const br=btn&&btn.getBoundingClientRect();
    const hit=br&&document.elementFromPoint(br.left+br.width/2, br.top+br.height/2); const onTop=!!(hit&&btn.contains(hit));
    if (btn) btn.click(); await W(1500);
    return { panel, stage, title: m&&m.querySelector('header')&&m.querySelector('header').textContent, fits: !!mr && mr.left >= 0 && mr.right <= innerWidth + 1 && br.bottom <= innerHeight, onTop, tokens: s.battlefield.length-bf0, drew: s.hand.length-h0, gy: s.graveyard.some(x=>x.id===c.id), left: !!s.resolving }; });
  ok('upright: a resolving spell has no Resolving screen (Kozilek\'s Command: 5 tokens, only the scry window, fully on screen and not covered, then draw, then graveyard)', !k.panel && !k.stage && /Scry 5/.test(k.title||'') && k.fits && k.onTop && k.tokens===5 && k.drew===1 && k.gy && !k.left, JSON.stringify(k)); }
// v0.99.122 the life tracker on an upright phone lying flat: the setup fits, four seats fit with no sideways scrolling and the far row faces the far
// seats; a tap on + adds 1, holding it adds 10, a key press doesn't reach the game behind, and leaving keeps the totals for next time
{ await p.evaluate(()=>{ localStorage.removeItem('mtgpt.lifeTracker'); localStorage.removeItem('mtgpt.lifeTrackerSetup'); document.getElementById('modalRoot').innerHTML=''; __d.openLifeTracker(); }); await p.waitForTimeout(400);
  const su = await p.evaluate(()=>{ const c=document.querySelector('.lt-setup'), r=c.getBoundingClientRect(), go=[...c.querySelectorAll('button')].find(b=>/^Start$/.test(b.textContent.trim())), flat=[...c.querySelectorAll('.lt-segb')].find(b=>/Flat on the table/.test(b.textContent)); return { fits: r.left >= 0 && r.right <= innerWidth + 1, flatOn: !!flat && flat.classList.contains('on'), go: !!go, sw: document.documentElement.scrollWidth, w: innerWidth }; });
  await p.evaluate(()=>{ const clk = re => [...document.querySelectorAll('#ltRoot button')].find(x => re.test(x.textContent.trim())).click(); clk(/^Commander/); clk(/^4$/); clk(/^Start$/); }); await p.waitForTimeout(400);
  const lay = await p.evaluate(()=>{ const cells=[...document.querySelectorAll('.lt-cell')]; return { n: cells.length, fit: cells.every(c=>{ const r=c.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; }), rots: cells.map(c=>c.dataset.rot).join(','), sw: document.documentElement.scrollWidth, w: innerWidth, hidden: getComputedStyle(document.getElementById('table')).visibility }; });
  const pl = await p.evaluate(()=>{ const r=document.querySelector('.lt-cell[data-k="3"] .lt-plus').getBoundingClientRect(); return { x: r.left + r.width/2, y: r.top + r.height/2, i: +document.querySelector('.lt-cell[data-k="3"]').dataset.p }; });
  const life = () => p.evaluate(i => window.__live('LT').players[i].life, pl.i);
  const l0 = await life(); await p.touchscreen.tap(pl.x, pl.y); await p.waitForTimeout(150); const l1 = await life();
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:pl.x,y:pl.y}] }); await p.waitForTimeout(800); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(150); const l2 = await life();
  const h0 = await p.evaluate(()=>__d.state.hand.length); await p.keyboard.press('d'); await p.waitForTimeout(200); const h1 = await p.evaluate(()=>__d.state.hand.length);
  await p.evaluate(()=>__d.closeLifeTracker()); await p.waitForTimeout(150); await p.evaluate(()=>__d.openLifeTracker()); await p.waitForTimeout(300); const l3 = await life(); await p.evaluate(()=>__d.closeLifeTracker());
  ok('upright phone: the life tracker setup fits and starts flat on the table; four seats fit with no sideways scrolling, the far two turned to face the far seats; tap + adds 1, holding adds 10; a key press does not reach the game; leaving keeps the totals', su.fits && su.flatOn && su.go && lay.n === 4 && lay.fit && lay.rots === '180,180,0,0' && lay.sw <= lay.w && lay.hidden === 'hidden' && l1 === l0 + 1 && l2 === l1 + 10 && h1 === h0 && l3 === l2, JSON.stringify({ su, lay, l0, l1, l2, l3, h0, h1 })); }
// v0.99.125 Alexandria Town on an upright phone: the town fills the screen's height and the view follows you, the touch pad shows, and holding the
// pad's right arrow walks you right
{ await p.evaluate(()=>{ localStorage.removeItem('mtgpt.town'); document.getElementById('modalRoot').innerHTML=''; __d.openTown(); }); await p.waitForTimeout(700);
  const tv = await p.evaluate(()=>{ const v=document.querySelector('.town-view'), st=document.querySelector('.town-stage'), pad=document.querySelector('.town-pad'), r=window.__live('townRun'); const sr=st.getBoundingClientRect(); return { follow: !!(r && r.follow), wide: st.offsetWidth > v.clientWidth, tall: sr.height > innerHeight * 0.5, pad: !!pad && getComputedStyle(pad).display !== 'none', sw: document.documentElement.scrollWidth, w: innerWidth, x: r ? r.x : null }; });
  const pb = await p.evaluate(()=>{ const b=document.querySelector('.town-pb.right').getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; });
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:pb.x,y:pb.y}] }); await p.waitForTimeout(500); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(300);
  const x2 = await p.evaluate(()=>{ const r=window.__live('townRun'); return r ? r.x : null; });
  await p.evaluate(()=>__d.closeTown());
  ok('upright phone: Alexandria Town fills the screen\'s height with the view following you, the touch pad shows, holding its right arrow walks right, no sideways page scrolling', tv.follow && tv.wide && tv.tall && tv.pad && tv.sw <= tv.w && x2 > tv.x, JSON.stringify({ tv, x2 })); }
// v0.99.126 town release 2 on an upright phone: the pier's fishing box and the quest board fit the screen, and tapping "Cast your line" casts
{ await p.evaluate(()=>{ localStorage.removeItem('mtgpt.town'); document.getElementById('modalRoot').innerHTML=''; __d.openTown(); }); await p.waitForTimeout(500);
  const fits = sel => p.evaluate(sel => { const b=document.querySelector(sel); if (!b) return null; const r=b.getBoundingClientRect(); return { ok: r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1, sw: document.documentElement.scrollWidth <= innerWidth }; }, sel);
  await p.evaluate(()=>__d.townEnter({ id: 'pier', name: 'The pier' })); await p.waitForTimeout(300);
  const pier = await fits('#townRoot .town-dlg .town-box'), cv = await fits('#townRoot .town-fishcv');
  const cb = await p.evaluate(()=>{ const b=document.querySelector('#townRoot .town-fishact').getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; });
  await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x:cb.x,y:cb.y}] }); await p.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(250);
  const cast = await p.evaluate(()=>({ phase: (window.__live('townFishRun') || {}).phase, bait: __d.townState().bait }));
  await p.evaluate(()=>{ document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }); await p.waitForTimeout(150);
  await p.evaluate(()=>__d.townEnter(__d.TOWN_PLACES.find(x => x.id === 'board'))); await p.waitForTimeout(300); const board = await fits('#townRoot .town-dlg .town-box');
  await p.evaluate(()=>__d.closeTown());
  ok('upright phone: the pier\'s fishing box and the quest board fit the screen with no sideways scrolling, and tapping "Cast your line" casts (7 bait left)', pier && pier.ok && pier.sw && cv && cv.ok && cast.phase === 'wait' && cast.bait === 7 && board && board.ok && board.sw, JSON.stringify({ pier, cv, cast, board })); }
// v0.99.128 The Wilds on an upright phone: the trail map, a stop's box and the duel fit the screen with no sideways scrolling, the hand's cards are
// big enough to tap, and tapping Lightning Bolt and then an enemy casts it
{ await p.evaluate(()=>{ localStorage.removeItem('mtgpt.wilds'); document.getElementById('modalRoot').innerHTML=''; __d.openWilds(); }); await p.waitForTimeout(400);
  const fits = sel => p.evaluate(sel => { const b=document.querySelector(sel); if (!b) return null; const r=b.getBoundingClientRect(); return { ok: r.left >= -1 && r.right <= innerWidth + 1, sw: document.documentElement.scrollWidth <= innerWidth, w: innerWidth }; }, sel);
  const map = await fits('#wildsRoot .wm-stage'), stops = await fits('#wildsRoot .wm-stops');
  await p.evaluate(()=>__d.wildsStopDlg(0)); await p.waitForTimeout(200); const dlg = await fits('#wildsRoot .town-dlg .town-box');
  await p.evaluate(()=>[...document.querySelectorAll('#wildsRoot .town-dlg button')].find(b=>/^Fight!/.test(b.textContent)).click()); await p.waitForTimeout(300);
  await p.evaluate(()=>{ const D=window.__live('wildsDuel'); D.hand=['Lightning Bolt','Savannah Lions','Grizzly Bears','Shock','Giant Growth']; __d.wildsRender(); }); await p.waitForTimeout(200);
  const duel = await p.evaluate(()=>{ const r=document.getElementById('wdBox').getBoundingClientRect(), cards=[...document.querySelectorAll('#wdBox .wd-card')].map(c=>c.getBoundingClientRect()), end=document.getElementById('wdEnd').getBoundingClientRect(), foes=[...document.querySelectorAll('#wdBox .wd-unit.foe')].map(c=>c.getBoundingClientRect());
    const stage=document.querySelector('#wdBox .wd-stage').getBoundingClientRect(), hero=document.querySelector('#wdBox .wd-hero').getBoundingClientRect();
    return { fits: r.left >= -1 && r.right <= innerWidth + 1, sw: document.documentElement.scrollWidth <= innerWidth, cardsBig: cards.length === 5 && cards.every(c=>c.width >= 44 && c.height >= 44), endOn: end.top >= 0 && end.bottom <= innerHeight, foesIn: foes.length === 2 && foes.every(f=>f.left >= -1 && f.right <= innerWidth + 1 && f.bottom <= innerHeight),
      // v0.99.129 the side view: the scene fits, and you stand on its right, past every enemy
      stageIn: stage.left >= -1 && stage.right <= innerWidth + 1 && stage.height >= 200, heroRight: hero.right <= stage.right + 1 && foes.every(f=>f.right < hero.left), w: innerWidth, h: innerHeight }; });
  const tap = async sel => { const c = await p.evaluate(sel=>{ const b=document.querySelector(sel).getBoundingClientRect(); return { x: b.left + b.width/2, y: b.top + b.height/2 }; }, sel); await cdp.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[c] }); await p.waitForTimeout(60); await cdp.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] }); await p.waitForTimeout(250); };
  await tap('#wdBox .wd-card[data-i="0"]'); const picking = await p.evaluate(()=>document.querySelectorAll('#wdBox .wd-unit.tgt').length);
  await tap('#wdBox .wd-unit.foe'); const after = await p.evaluate(()=>({ foes: document.querySelectorAll('#wdBox .wd-unit.foe').length, mana: window.__live('wildsDuel').mana }));
  await p.evaluate(()=>{ __d.closeWilds(false); localStorage.removeItem('mtgpt.wilds'); });
  // v0.99.129 the outfit rack and the Wilds counter at the Card Shop fit too, and their buttons are big enough to tap
  await p.evaluate(()=>{ localStorage.removeItem('mtgpt.town'); __d.openTown(); __d.townOutfits(); }); await p.waitForTimeout(250);
  const rack = await p.evaluate(()=>{ const b=document.querySelector('#townRoot .town-dlg .town-box').getBoundingClientRect(), btns=[...document.querySelectorAll('#townRoot .wo-item button')].map(x=>x.getBoundingClientRect()); return { ok: b.left >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, sw: document.documentElement.scrollWidth <= innerWidth, n: btns.length, tap: btns.every(x=>x.height >= 36 && x.right <= innerWidth + 1) }; });
  await p.evaluate(()=>__d.wildsShopDlg()); await p.waitForTimeout(200);
  const counter = await p.evaluate(()=>{ const b=document.querySelector('#townRoot .town-dlg .town-box').getBoundingClientRect(), buys=[...document.querySelectorAll('#townRoot .ws-buy')].map(x=>x.getBoundingClientRect()); return { ok: b.left >= -1 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, sw: document.documentElement.scrollWidth <= innerWidth, n: buys.length, tap: buys.every(x=>x.height >= 36 && x.right <= innerWidth + 1) }; });
  await p.evaluate(()=>{ __d.closeTown(); localStorage.removeItem('mtgpt.town'); });
  ok('upright phone: the Wilds trail map, a stop\'s box and the duel fit the screen with no sideways scrolling, the enemies and End turn are on screen, the hand\'s cards are big enough to tap, and tapping Lightning Bolt and then an enemy casts it; the battle scene fits with you on its right, past the enemies; the outfit rack and the Wilds counter fit with buttons big enough to tap', !!(map && map.ok && map.sw && stops && stops.ok && dlg && dlg.ok && duel.fits && duel.sw && duel.cardsBig && duel.endOn && duel.foesIn && duel.stageIn && duel.heroRight && picking === 2 && after.foes === 1 && after.mana === 0 && rack.ok && rack.sw && rack.n === 10 && rack.tap && counter.ok && counter.sw && counter.n === 72 && counter.tap), JSON.stringify({ map, stops, dlg, duel, picking, after, rack, counter })); }
// Upright iPhone safe areas: the upright layout is 520 px wide and shrunk to fit the screen, which shrinks the status-bar and home-bar insets with it, so
// the town, the Wilds and the life tracker scale them by --vpk as the table and the Library do (the Wilds header sat under the status bar). The Wilds
// also fills the screen: the stop list reaches down towards the home bar, and in a duel End turn sits at the bottom, above the home bar.
{ let emu = true; try { await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 47, bottom: 34, left: 0, right: 0 } }); } catch (e) { emu = false; }
  if (!emu) ok('upright phone safe areas (this browser cannot emulate safe areas: skipped)', true);
  else {
    await p.waitForTimeout(150);
    const pt = await p.evaluate(()=>390 / innerWidth);   // CSS px to screen points
    const top = sel => p.evaluate(sel => { const e=document.querySelector(sel); return e ? e.getBoundingClientRect().top : -1; }, sel);
    await p.evaluate(()=>{ localStorage.removeItem('mtgpt.wilds'); document.getElementById('modalRoot').innerHTML=''; __d.openWilds(); }); await p.waitForTimeout(300);
    const map = await p.evaluate(k => { const hud=document.querySelector('#wildsRoot .town-hud').getBoundingClientRect(), last=[...document.querySelectorAll('#wildsRoot .wm-stop')].pop().getBoundingClientRect(); return { hudTop: Math.round(hud.top*k), stopGap: Math.round((innerHeight-last.bottom)*k), onScreen: last.bottom <= innerHeight - 34/k }; }, pt);
    await p.evaluate(()=>__d.wildsDeckDlg()); await p.waitForTimeout(200);
    const deckTop = Math.round(await top('#wildsRoot .town-dlg .town-box') * pt);
    await p.evaluate(()=>{ document.querySelector('#wildsRoot .town-dlg').remove(); __d.wildsStopDlg(0); }); await p.waitForTimeout(200);
    await p.evaluate(()=>[...document.querySelectorAll('#wildsRoot .town-dlg button')].find(b=>/^Fight!/.test(b.textContent)).click()); await p.waitForTimeout(300);
    const duel = await p.evaluate(k => { const hud=document.querySelector('#wildsRoot .town-hud').getBoundingClientRect(), end=document.getElementById('wdEnd').getBoundingClientRect(), box=document.getElementById('wdBox'); return { hudTop: Math.round(hud.top*k), endGap: Math.round((innerHeight-end.bottom)*k), noScroll: box.scrollHeight <= box.clientHeight + 1 }; }, pt);
    // drawing extra cards: the hand wraps into rows instead of running off the right edge, and the scene gives up height so End turn stays on screen
    await p.evaluate(()=>{ const D=window.__live('wildsDuel'), pool=['Lightning Bolt','Savannah Lions','Grizzly Bears','Shock','Giant Growth']; D.hand=Array.from({ length: 12 }, (_, i) => pool[i % pool.length]); __d.wildsRender(); }); await p.waitForTimeout(200);
    const big = await p.evaluate(k => { const box=document.getElementById('wdBox'), cards=[...box.querySelectorAll('.wd-card')], end=document.getElementById('wdEnd').getBoundingClientRect(); return { n: cards.length, allIn: cards.every(c => { const r=c.getBoundingClientRect(); return r.left >= -1 && r.right <= innerWidth + 1 && r.bottom <= end.top; }), textFits: cards.every(c => c.scrollHeight <= c.clientHeight + 1), endGap: Math.round((innerHeight-end.bottom)*k), noScroll: box.scrollHeight <= box.clientHeight + 1, stageH: Math.round(box.querySelector('.wd-stage').getBoundingClientRect().height) }; }, pt);
    await p.evaluate(()=>{ __d.closeWilds(false); localStorage.removeItem('mtgpt.wilds'); localStorage.removeItem('mtgpt.town'); __d.openTown(); }); await p.waitForTimeout(300);
    const town = Math.round(await top('#townRoot .town-hud') * pt);
    // the upright town still fills the view's height when a size read mid-change looks wider than tall (iOS coming back to the app), and
    // lays out again after: following you once more, as tall as the view
    const follow = await p.evaluate(()=>{ const r=window.__live('townRun'), lay=window.__live('townLayout'), room=()=>{ const cs=getComputedStyle(r.view); return r.view.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom); };
      r.view.style.flex='none'; r.view.style.height='300px'; lay(); const squeezed=Math.abs(r.stage.offsetHeight - room()) <= 2 && r.stage.offsetWidth <= r.view.clientWidth;
      r.view.style.flex=''; r.view.style.height=''; lay(); return { squeezed, after: r.follow, fills: Math.abs(r.stage.offsetHeight - room()) <= 2 }; });
    await p.evaluate(()=>{ __d.closeTown(); localStorage.removeItem('mtgpt.town'); __d.openLifeTracker(); }); await p.waitForTimeout(300);
    const lt = await p.evaluate(k => { const s=getComputedStyle(document.querySelector('.lt')); return { top: Math.round(parseFloat(s.paddingTop)*k), bottom: Math.round(parseFloat(s.paddingBottom)*k) }; }, pt);
    await p.evaluate(()=>__d.closeLifeTracker());
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, bottom: 0, left: 0, right: 0 } });
    ok('upright phone safe areas: the Wilds (trail map, deck box, duel), the town and the life tracker start below a 47 pt status bar and end above a 34 pt home bar; the Wilds stop list reaches down the screen, and End turn sits at the bottom with nothing to scroll; a 12-card hand wraps into rows with every card on screen above End turn; the town fills the view\'s height when a size read mid-change looks wide, and follows you again after',
      map.hudTop >= 47 && map.onScreen && map.stopGap <= 90 && deckTop >= 47 && duel.hudTop >= 47 && duel.endGap >= 34 && duel.endGap <= 60 && duel.noScroll && big.n === 12 && big.allIn && big.textFits && big.endGap >= 34 && big.noScroll && big.stageH >= 200 && town >= 47 && follow.squeezed && follow.after && follow.fills && lt.top >= 47 && lt.bottom >= 34, JSON.stringify({ map, deckTop, duel, big, town, follow, lt }));
  }
}
// Launching upright: the layout follows how the phone is held (screen.orientation), even when the page itself reads wider than tall for a
// moment at launch; an iPhone home-screen app started in the sideways layout until it was turned and turned back. Turning it then still works.
{ const c2 = await b.newContext({ viewport:{width:390,height:844}, screen:{width:390,height:844}, deviceScaleFactor:3, isMobile:true, hasTouch:true });
  const p2 = await c2.newPage(); await p2.route(/^https?:\/\//, r => r.abort()); p2.on('pageerror', e => errs.push(e.message));
  await p2.addInitScript(()=>{ try { localStorage.setItem('mtgpt.welcomeSeen','true'); localStorage.setItem('mtgpt.hallStart','false'); } catch (e) {}
    const mm = window.matchMedia.bind(window); window.matchMedia = q => /orientation:\s*landscape/.test(q) ? { matches: true, media: q, addListener(){}, removeListener(){}, addEventListener(){}, removeEventListener(){} } : mm(q); });
  const cdp2 = await c2.newCDPSession(p2), dev = land => cdp2.send('Emulation.setDeviceMetricsOverride', { width: land ? 844 : 390, height: land ? 390 : 844, deviceScaleFactor: 3, mobile: true, screenWidth: land ? 844 : 390, screenHeight: land ? 390 : 844, screenOrientation: land ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
  const read = () => p2.evaluate(()=>({ ui: document.documentElement.classList.contains('portrait-ui'), vp: document.getElementById('vpMeta').content }));
  await dev(false); await p2.goto('file://'+__dirname+'/pt/index.html'); await p2.waitForTimeout(800); const up = await read();
  await dev(true); await p2.evaluate(()=>window.__fitViewport()); await p2.waitForTimeout(200); const side = await read();
  await dev(false); await p2.evaluate(()=>window.__fitViewport()); await p2.waitForTimeout(200); const back = await read();
  await c2.close();
  ok('launching upright gives the upright layout even when the page reads wider than tall at launch; turning sideways and back still switches', up.ui && /width=520/.test(up.vp) && !side.ui && /width=1\d{3}/.test(side.vp) && back.ui && /width=520/.test(back.vp), JSON.stringify({ up, side, back })); }
// Phone fix after v0.99.131, an iPhone home-screen app with the solid status bar. The town map is sized from the room its view has, not from 100vh, which iOS
// reports wrongly there (sideways the town came out squashed or missing): sideways the whole town fits at its true shape; upright, the view that
// follows you reaches both ends of the town (a centred town wider than the screen could not scroll to its left part, and you walked off screen).
// (Chrome's 100vh is right, so the test checks the town is sized in code.) The life tracker's tools button sits where the panels meet, in a hole
// cut out of them, with no panel's … button, name or counters under it.
for (const land of [false, true]) {
  const c3 = await b.newContext({ viewport: land ? {width:844,height:390} : {width:390,height:797}, screen: land ? {width:844,height:390} : {width:390,height:844}, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  const p3 = await c3.newPage(); await p3.route(/^https?:\/\//, r => r.abort()); p3.on('pageerror', e => errs.push(e.message));
  await p3.addInitScript(()=>{ try { localStorage.setItem('mtgpt.welcomeSeen','true'); localStorage.setItem('mtgpt.hallStart','true'); } catch (e) {} });
  const cdp3 = await c3.newCDPSession(p3);
  await cdp3.send('Emulation.setDeviceMetricsOverride', { width: land ? 844 : 390, height: land ? 390 : 797, deviceScaleFactor: 1, mobile: true, screenWidth: land ? 844 : 390, screenHeight: land ? 390 : 844, screenOrientation: land ? { type: 'landscapePrimary', angle: 90 } : { type: 'portraitPrimary', angle: 0 } });
  try { await cdp3.send('Emulation.setSafeAreaInsetsOverride', { insets: land ? { top: 0, bottom: 21, left: 47, right: 47 } : { top: 0, bottom: 34, left: 0, right: 0 } }); } catch (e) { /* no safe areas in this browser */ }
  await p3.goto('file://'+__dirname+'/pt/index.html'); await p3.waitForTimeout(800);
  await p3.evaluate(()=>{ document.getElementById('modalRoot').innerHTML=''; localStorage.removeItem('mtgpt.town'); __d.openTown(); }); await p3.waitForTimeout(400);
  const ends = [];
  for (const x of [1, 24]) { await p3.evaluate(x => { const r=window.__live('townRun'); r.x=r.fx=x; r.y=r.fy=7; r.path=[]; r.moving=null; }, x); await p3.waitForTimeout(150);
    ends.push(await p3.evaluate(()=>{ const r=window.__live('townRun'), v=r.view.getBoundingClientRect(), cv=r.cv.getBoundingClientRect(), hx=cv.left+(r.fx+.5)/26*cv.width, hy=cv.top+(r.fy+.5)/18*cv.height;
      return { follow: r.follow, shape: +(cv.width/cv.height).toFixed(2), seen: hx >= v.left && hx <= v.right && hy >= v.top && hy <= v.bottom, fitsV: cv.top >= v.top - 1 && cv.bottom <= v.bottom + 1, fitsW: r.follow || (cv.left >= v.left - 1 && cv.right <= v.right + 1), big: cv.height >= v.height * 0.8, sized: /px$/.test(r.stage.style.width) && /px$/.test(r.stage.style.height) }; })); }
  await p3.evaluate(()=>{ __d.closeTown(); localStorage.removeItem('mtgpt.town'); __d.openLifeTracker(); __d.ltNewGame({ n: 4, fmt: 'cmdr', layout: 'flat' }); __d.ltDrawTable(); }); await p3.waitForTimeout(300);
  const hole = await p3.evaluate(()=>{ const hub=document.querySelector('.lt-hub').getBoundingClientRect(), cx=hub.left+hub.width/2, cy=hub.top+hub.height/2, R=hub.width/2+4, cells=[...document.querySelectorAll('.lt-cell')], rs=cells.map(c=>c.getBoundingClientRect()), under=[];
    cells.forEach(c => c.querySelectorAll('.lt-more, .lt-head > *, .lt-chip').forEach(e => { const r=e.getBoundingClientRect(); if (!r.width) return; const nx=Math.max(r.left,Math.min(cx,r.right)), ny=Math.max(r.top,Math.min(cy,r.bottom)); if (Math.hypot(nx-cx,ny-cy) < R) under.push(c.dataset.k+':'+e.className); }));
    return { holed: document.querySelectorAll('.lt-cell.holed').length, centred: Math.abs(cx-(rs[0].right+rs[1].left)/2) <= 1.5 && Math.abs(cy-(rs[0].bottom+rs[2].top)/2) <= 1.5, under }; });
  // the accessibility Interface size zooms the page: at 105 % the button sat below and right of where the panels meet and the holes missed it
  const zoomed = await p3.evaluate(async ()=>{ const s=window.__live('settings'), was=s.a11y, out=[]; s.a11y=Object.assign({}, was, { scale: 105 }); window.__live('applyA11y')();
    for (const n of [4, 2]) { __d.ltNewGame({ n, fmt: 'cmdr', layout: 'flat' }); __d.ltDrawTable(); await new Promise(r=>setTimeout(r,100));
      const root=document.querySelector('.lt'), z=root.getBoundingClientRect().width/parseFloat(getComputedStyle(root).width), hub=document.querySelector('.lt-hub').getBoundingClientRect(), cx=hub.left+hub.width/2, cy=hub.top+hub.height/2;
      const cells=[...document.querySelectorAll('.lt-cell')], rs=cells.map(c=>c.getBoundingClientRect()), mx=(Math.min(...rs.map(r=>r.left))+Math.max(...rs.map(r=>r.right)))/2, my=(Math.min(...rs.map(r=>r.top))+Math.max(...rs.map(r=>r.bottom)))/2;
      const holes=cells.filter((c,k)=>c.classList.contains('holed') && Math.hypot(rs[k].left+parseFloat(c.style.getPropertyValue('--hx'))*z-cx, rs[k].top+parseFloat(c.style.getPropertyValue('--hy'))*z-cy) <= 1.5).length;
      out.push({ n, z: +z.toFixed(3), centred: Math.abs(cx-mx) <= 1.5 && Math.abs(cy-my) <= 1.5, holes }); }
    s.a11y=was; window.__live('applyA11y')(); return out; });
  await p3.evaluate(()=>__d.closeLifeTracker());
  // the puzzle bar is a strip under the turn and life row: as a bubble fixed at the top of the screen it covered the top bar's buttons
  const pz = await p3.evaluate(async ()=>{ window.__live('startPuzzle0')(window.__live('PUZZLES').find(x => x.id === 'p-double')); await new Promise(r=>setTimeout(r,300)); document.getElementById('modalRoot').innerHTML='';
    const bar=document.getElementById('puzzleBar'); if (!bar) return { bar: false }; const br=bar.getBoundingClientRect(), gb=document.getElementById('gamebar').getBoundingClientRect();
    const under=[...document.querySelectorAll('button, input')].filter(e => !bar.contains(e) && e.offsetWidth && (r => r.right > br.left && r.left < br.right && r.bottom > br.top && r.top < br.bottom)(e.getBoundingClientRect())).map(e => e.id || e.textContent.trim().slice(0, 12));
    return { bar: true, below: br.top >= gb.bottom - 1, fits: br.left >= -1 && br.right <= innerWidth + 1, buttons: bar.querySelectorAll('button').length, under }; });
  await c3.close();
  ok(`${land ? 'sideways' : 'upright'} phone, solid status bar: the town map keeps its shape and ${land ? 'fits whole' : 'fills the height, and the view follows you to both ends of the town'}; the life tracker's tools button sits where the four panels meet, in a hole cut out of them, with no … button, name or counter under it; with the Interface size at 105 % the button still sits where 4 or 2 panels meet, with every panel's hole round it; a puzzle's bar sits under the turn and life row with no button under it`,
    ends.every(e => e.seen && e.sized && e.fitsV && e.fitsW && e.big && Math.abs(e.shape - 26/18) <= 0.02 && e.follow === !land) && hole.holed === 4 && hole.centred && !hole.under.length && zoomed.every(x => x.z === 1.05 && x.centred && x.holes === x.n) && pz.bar && pz.below && pz.fits && pz.buttons === 3 && !pz.under.length, JSON.stringify({ ends, hole, zoomed, pz }));
}
// The Open World's nights, bounties and Bestiary on a phone, upright and sideways, worked by touch: the bar with the day and the Bestiary button, the quest
// board with its bounties, the Bestiary, a bounty's window, the camp's two ways to rest and the Map stay on the screen with nothing to scroll sideways,
// and their buttons are big enough to tap. Taps take a bounty, choose a creature, change the land, close the Bestiary and rest till night.
for (const land of [false, true]) {
  const c4 = await b.newContext({ viewport: land ? {width:844,height:390} : {width:390,height:844}, screen: land ? {width:844,height:390} : {width:390,height:844}, deviceScaleFactor:1, isMobile:true, hasTouch:true });
  const p4 = await c4.newPage(); await p4.route(/^https?:\/\//, r => r.abort()); p4.on('pageerror', e => errs.push(e.message));
  await p4.addInitScript(()=>{ try { localStorage.setItem('mtgpt.welcomeSeen','true'); localStorage.setItem('mtgpt.hallStart','false'); } catch (e) {} });
  await p4.goto('file://'+__dirname+'/pt/index.html'); await p4.waitForTimeout(800); const out = {};
  await p4.evaluate(()=>{ const X=window.__live, ws=X('wildsState')(); document.getElementById('modalRoot').innerHTML=''; ws.cleared=X('WILDS_TRAIL').map(s=>s.id); X('wildsSave')(ws);
    localStorage.setItem('mtgpt.world', JSON.stringify({ exp: true, nights: true, seen: ['X','G','R','W','B','U'], clock: 20, life: 5, fresh: false, book: { 'Kalonian Tusker': 2, 'Ambush Viper': 0 }, hunts: [{ n: 'Terrian, World Tyrant', x: 16, y: 53, coins: 45, card: true }, { n: 'Kalakscion, Hunger Tyrant', x: 0, y: 0 }] })); X('openTown')(); X('townBoard')(); });
  // inside the screen, nothing wider than it, and every button in it is at least 36 high and inside the box's width
  const fit = (box, btns) => p4.evaluate(([box, btns]) => { document.getElementById('modalRoot').innerHTML=''; const e=document.querySelector(box); if (!e) return 'missing '+box; const r=e.getBoundingClientRect(), bad=[...document.querySelectorAll(btns)].map(x=>[x.textContent.trim().slice(0,14), x.getBoundingClientRect()]).filter(([, q])=>q.width && (Math.round(q.height) < 36 || q.left < -1 || q.right > innerWidth + 1)).map(([t, q])=>`${t} ${Math.round(q.height)}`);
    const cut=[...e.querySelectorAll('p, b, span')].filter(x=>x.scrollWidth > x.clientWidth + 1 && x.clientWidth && getComputedStyle(x).display !== 'inline').map(x=>x.textContent.slice(0,14));
    return [r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1 ? '' : `outside ${[r.left,r.top,r.right,r.bottom].map(Math.round)}`, document.documentElement.scrollWidth > innerWidth || e.scrollWidth > e.clientWidth + 1 ? 'wide' : '', bad.join(), cut.join()].filter(Boolean).join(' / ') || 'ok'; }, [box, btns]);
  const st = () => p4.evaluate(()=>window.__live('owState')());
  out.board = await fit('#townRoot .town-box', '#townRoot .bn-row button, #townRoot .bn-head button'); await p4.locator('.bn-row button').first().tap(); await p4.waitForTimeout(150); out.took = (await st()).hunts.map(b=>b.on).join();
  await p4.locator('.bn-head button').tap(); await p4.waitForTimeout(100); out.book = await fit('#townRoot .bk-box', '#townRoot .bk-dlg .dk-done, #townRoot .bk-cell'); await p4.locator('.bk-chips [data-land=G]').tap(); await p4.locator('.bk-cell[data-n="Kalonian Tusker"]').tap(); out.fact = await p4.evaluate(()=>{ const c=document.querySelector('.bk-card'), r=c.getBoundingClientRect(); return /3\/3/.test(c.textContent) && r.top < innerHeight - 40 && r.bottom <= innerHeight + 1; });
  await p4.locator('.bk-chips [data-land=U]').tap(); out.chip = await p4.evaluate(()=>window.__live('owBookLand')); await p4.locator('.bk-dlg .dk-done').tap(); out.closed = await p4.evaluate(()=>!document.querySelector('.bk-dlg'));
  await p4.evaluate(()=>{ const X=window.__live; X('closeTown')(); X('openWorld')(); const s=X('owState')(); s.clock=20; X('owStop')(); s.x=37; s.y=54; X('owSave')(s); X('owView')(); }); await p4.waitForTimeout(300); out.bar = await fit('#wildsRoot .ow-hudr', '#wildsRoot .ow-menu-btn'); out.time = await p4.evaluate(()=>{ const r=document.getElementById('owTime').getBoundingClientRect(); return r.width > 20 && r.right <= innerWidth + 1 && r.top >= 0 ? document.getElementById('owTime').textContent : 'not seen'; });
  out.view = await p4.evaluate(()=>{ const v=document.querySelector('#wildsRoot .ow-cv').getBoundingClientRect(); return Math.round(v.height / innerHeight * 100); });
  await p4.locator('#owMenuBtn').tap(); await p4.waitForTimeout(350); out.menu = await fit('#wildsRoot .ow-menu-wrap', '#wildsRoot .ow-mi'); await p4.locator('.ow-mi', { hasText: 'Bestiary' }).tap(); await p4.waitForTimeout(80); out.tab = await fit('#wildsRoot .bk-box', '#wildsRoot .bk-cell'); await p4.locator('.bk-dlg .dk-done').tap();
  await p4.evaluate(()=>window.__live('owBump')(16, 53)); out.hunt = await fit('#wildsRoot .town-box', '#wildsRoot .town-dlg button'); await p4.evaluate(()=>{ document.querySelector('.town-dlg').remove(); window.__live('owMapDlg')(); }); out.map = await fit('#wildsRoot .town-box', '#wildsRoot .town-dlg button');
  await p4.evaluate(()=>{ document.querySelector('.town-dlg').remove(); window.__live('owCampDlg')(); }); out.camp = await fit('#wildsRoot .town-box', '#wildsRoot .town-dlg button'); await p4.locator('.town-dlg button', { hasText: 'till night' }).tap(); await p4.waitForTimeout(150); { const s = await st(); out.night = `${s.clock} ${s.life > 5}`; }
  await c4.close();
  ok(`${land ? 'sideways' : 'upright'} phone: the Open World's bar, quest board with bounties, Bestiary, bounty window, Map and camp fit the screen with buttons big enough to tap; taps take a bounty, show a creature's facts, change the land, close the Bestiary and rest till night`,
    ['board', 'book', 'bar', 'tab', 'hunt', 'map', 'camp'].every(k => out[k] === 'ok') && out.took === 'true' && out.fact && out.chip === 'U' && out.closed && out.time === 'Day 1, morning' && out.view >= 40 && out.night === '240 true', JSON.stringify(out)); }
ok('no page errors', !errs.length, errs.join('; '));
console.log(`${res.filter(Boolean).length}/${res.length} pass`); await b.close(); process.exit(res.every(Boolean) ? 0 : 1); })();
