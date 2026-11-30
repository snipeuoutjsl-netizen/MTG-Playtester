// Fuzz sweep: every real card is cast or played with plenty of mana; every window is answered the first sensible way; activated abilities are used once.
// Reports page errors, windows that cannot be answered (a freeze for a player), and cards that never leave the hand.
const { chromium } = require('playwright'); const fs = require('fs');
const names = process.env.NAMES ? process.env.NAMES.split('|') : JSON.parse(fs.readFileSync('/tmp/sweep-names.json', 'utf8')); const from = +(process.argv[2] || 0), to = +(process.argv[3] || names.length);
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.setDefaultTimeout(20000);
  let errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160))); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { try { localStorage.setItem('mtgpt.welcomeSeen', 'true'); localStorage.setItem('mtgpt.hallStart', 'false'); } catch (e) {} });
  const setup = async () => {
  await p.goto('file:///home/claude/mtg-playtester/developer/tests/pt/index.html'); await p.setInputFiles('#fileCards', '/tmp/sweep-cards.json');
  await p.waitForFunction(() => /Card data: \d+/.test(document.querySelector('#dbStatus').textContent)); await p.waitForTimeout(500);
  await p.click('#overlay >> text=Import a deck'); await p.fill('.modal input[type=text]', 'S'); await p.fill('.modal textarea', '4 Grizzly Bears\n4 Lightning Bolt\n4 Sol Ring\n4 Counterspell\n4 Llanowar Elves\n8 Island\n8 Swamp\n8 Mountain\n8 Forest\n8 Plains\n');
  await p.click('.modal footer >> text=Save').catch(() => {}); await p.waitForTimeout(400); await p.click('#btnNew').catch(() => {}); await p.click('#overlay >> text=Keep').catch(() => {}); await p.waitForTimeout(1200);
  await p.evaluate((tr) => { const d = __d; d.settings.teaching.stackGuidance = true; window.__noGameEnd = true; window.__base = null; window.__trace = tr; }, !!process.env.TRACE);
  };
  await setup();
  const out = [];
  for (let i = from; i < Math.min(to, names.length); i++) { const nm = names[i]; errs = [];
    let r; try { r = await p.evaluate(async (nm) => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms)), log = [];
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; return c; };
      if (s.phase === 'pregame') d.finishPregame();
      if (!window.__base) window.__base = JSON.stringify(s); else { const b = JSON.parse(window.__base); for (const k of Object.keys(s)) if (!(k in b)) delete s[k]; Object.assign(s, b); }
      document.querySelectorAll('.lethal, .ge-ov, .gameend').forEach(x => x.remove()); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0;
      s.battlefield = ['Island', 'Swamp', 'Mountain', 'Forest', 'Plains', 'Grizzly Bears', 'Sol Ring'].map(mk); s.graveyard = ['Lightning Bolt', 'Grizzly Bears', 'Counterspell'].map(mk); s.exile = []; s.hand = ['Island', 'Lightning Bolt'].map(mk);
      s.library = Array.from({ length: 20 }, (_, k) => mk(['Island', 'Grizzly Bears', 'Lightning Bolt', 'Sol Ring', 'Forest'][k % 5])); s.landsPlayed = 0; s.life = 20; s.oppLife = 20; s.manaPool = { W: 4, U: 4, B: 4, R: 4, G: 4, C: 6 };
      
      const card = mk(nm); s.hand.push(card); const info = d.cardInfo(nm); if (!info) return { nm, skip: 'no data' };
      let stuck = '', seen = new Map();
      const step = async () => { // one answer; false when nothing to do
        const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop();
        if (!bd) { if (window.__trace && log.length < 40 && (s.stack.length || s.pendingTriggers.length)) log.push('stack ' + s.stack.map(x => x.name + ':' + (x.text || '').slice(0, 40)).join(';') + ' pend ' + s.pendingTriggers.length); if (s.stack.length) { d.resolveTopOfStack(); await W(60); return true; } if (s.pendingTriggers.length) { d.flushTriggers(); await W(60); return true; } return false; }
        const hd = ((bd.querySelector('header') || bd).innerText || '').split('\n')[0].slice(0, 70); const k = hd + '|' + bd.innerText.length; if (window.__trace && log.length < 40) log.push('see ' + hd + ' :: ' + bd.innerText.replace(/\n/g, ' ').slice(0, 90) + ' [' + [...bd.querySelectorAll('button')].map(x => x.textContent.trim()).join('/').slice(0, 80) + ']'); seen.set(k, (seen.get(k) || 0) + 1);
        if (seen.get(k) > 4) { stuck = 'repeats: ' + hd + ' || ' + [...bd.querySelectorAll('button')].map(x => x.textContent.trim() + (x.disabled ? '(off)' : '') + (x.offsetParent ? '' : '(hid)')).join(' / ').slice(0, 300) + ' :: ' + bd.innerText.replace(/\n/g, ' ').slice(0, 200); bd.remove(); return true; }
        const vis = x => x.getClientRects().length > 0 && !x.disabled;
        const rows = [...bd.querySelectorAll('.tg-row, .fetchgrid .frow.on, .frow.on, .mana-choice-btn, .dg-room.can, .pick-card')].filter(vis);
        const btns = [...bd.querySelectorAll('button')].filter(vis);
        const pref = btns.find(x => /^(Pay and cast|Pay and activate|Put on the stack|Do it|Cast it|Attach here|Keep|Yes)$/i.test(x.textContent.trim()));
        if (pref) { pref.click(); await W(60); return true; }
        if (rows.length && bd.dataset.fz && /(\d+) of up to (\d+) chosen/.test(bd.innerText)) { const mm = bd.innerText.match(/(\d+) of up to (\d+) chosen/); if (+mm[1] < +mm[2]) { const nx = rows.find(x => !/picked/.test(x.className)); if (nx) { nx.click(); await W(40); } } }
        if (rows.length && !bd.dataset.fz) { bd.dataset.fz = 1; const r0 = rows.find(x => !/Opponent|You \(|yourself/i.test(x.textContent)) || rows[0]; (r0.querySelector('button') || r0).click(); await W(40); if (!bd.isConnected) return true; }
        const bl = [...bd.querySelectorAll('button')].filter(vis); const cf = bl.find(x => /^Confirm/i.test(x.textContent.trim())) || bl.find(x => /^(Confirm|Done|OK|Continue|Choose|Apply|Search|Pay|Deal|Put|Draw|Mill|Scry|Keep all|Ask every time)/i.test(x.textContent.trim()));
        if (cf) { cf.click(); await W(60); return true; }
        const any = [...bd.querySelectorAll('button')].filter(vis).find(x => !/^(✕|Cancel|Close|Undo)$/.test(x.textContent.trim()));
        if (any) { any.click(); await W(60); return true; }
        const closeB = [...bd.querySelectorAll('button')].filter(vis).find(x => /^(✕|Cancel|Close)$/.test(x.textContent.trim()));
        if (closeB) { stuck = stuck || ('only close: ' + hd); closeB.click(); await W(40); return true; }
        stuck = 'no way out: ' + hd + ' [' + (()=>{ const st=getComputedStyle(bd), md=bd.querySelector('.modal'); const r=md&&md.getBoundingClientRect(); return 'disp '+st.display+' op '+st.opacity+' cls '+bd.className+' modal '+(r?[r.x,r.y,r.width,r.height].map(Math.round):'-')+' body '+document.body.className.slice(0,80); })() + '] || ' + [...bd.querySelectorAll('button')].map(x => x.textContent.trim() + (x.disabled ? '(off)' : '') + (x.offsetParent ? '' : '(hid)')).join(' / ').slice(0, 300) + ' :: ' + bd.innerText.replace(/\n/g, ' ').slice(0, 200); bd.remove(); return true; };
      const run = async () => { for (let k = 0; k < 40; k++) { if (!(await step())) return; } stuck = stuck || 'too many steps'; };
      const t0 = performance.now();
      try { if (/\bLand\b/.test((info.t || '').split(' // ')[0])) d.playLand(card.id); else d.castSpell(card.id); } catch (e) { log.push('cast threw ' + e.message.slice(0, 100)); }
      await W(60); await run();
      const f = d.findCard(card.id); const zone = f ? f.zone : 'gone';
      // activated abilities of the permanent, once each
      let acts = 0; if (f && f.zone === 'battlefield') { let abs = []; try { abs = d.activatedAbilitiesFor(f.card) || []; } catch (e) { log.push('abilities threw ' + e.message.slice(0, 80)); }
        for (let a = 0; a < Math.min(abs.length, 3); a++) { const g = d.findCard(card.id); if (!g || g.zone !== 'battlefield') break; g.card.tapped = false; s.manaPool = { W: 4, U: 4, B: 4, R: 4, G: 4, C: 6 }; s.battlefield.forEach(x => { x.tapped = false; });
          try { d.activateAbility(card.id, true, a); acts++; } catch (e) { log.push('activate threw ' + e.message.slice(0, 100)); } await W(60); seen = new Map(); await run(); } }
      if (window.__trace) log.push('body: ' + ((document.body.innerText.match(/(Cannot cast[^\n]*\n[^\n]*|Wrong phase[^\n]*\n[^\n]*|Can.t [^\n]*\n[^\n]*)/g) || []).slice(-2).join(' || ')));
      return { nm, zone, stuck, log, acts, ms: Math.round(performance.now() - t0), t: info.t }; }, nm); } catch (e) { r = { nm, fatal: e.message.slice(0, 160) }; try { await setup(); } catch (e2) { console.log('resetup failed', nm); } }
    if (errs.length) r.errs = [...new Set(errs)];
    if (process.env.TRACE || r.fatal || r.errs || r.stuck || (r.log && r.log.length) || r.zone === 'hand' || r.ms > 4000) out.push(r);
  }
  fs.writeFileSync(`/tmp/sweep-${from}.json`, JSON.stringify(out, null, 1)); console.log('done', from, to, 'issues', out.length); await b.close(); })();
