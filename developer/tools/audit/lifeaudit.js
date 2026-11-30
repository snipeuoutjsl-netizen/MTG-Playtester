// Life-direction audit: every instant/sorcery that gains, loses or deals damage to players is resolved from the stack (targets: the opponent,
// or your Grizzly Bears for a creature target) and the life changes are checked against what its text says in plain terms.
const { chromium } = require('playwright'); const fs = require('fs');
const names = JSON.parse(fs.readFileSync('/tmp/life-names.json', 'utf8')); const from = +(process.argv[2] || 0), to = +(process.argv[3] || names.length);
(async () => { const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1280, height: 800 } })).newPage(); p.setDefaultTimeout(30000);
  let errs = []; p.on('pageerror', e => errs.push(e.message.slice(0, 160))); p.on('dialog', d => d.accept());
  await p.addInitScript(() => { try { localStorage.setItem('mtgpt.welcomeSeen', 'true'); localStorage.setItem('mtgpt.hallStart', 'false'); } catch (e) {} });
  await p.goto('file:///home/claude/mtg-playtester/developer/tests/pt/index.html'); await p.setInputFiles('#fileCards', '/tmp/life-cards.json');
  await p.waitForFunction(() => /Card data: \d+/.test(document.querySelector('#dbStatus').textContent)); await p.waitForTimeout(500);
  await p.click('#overlay >> text=Import a deck'); await p.fill('.modal input[type=text]', 'S'); await p.fill('.modal textarea', '4 Grizzly Bears\n4 Lightning Bolt\n20 Swamp\n20 Mountain\n');
  await p.click('.modal footer >> text=Save').catch(() => {}); await p.waitForTimeout(400); await p.click('#btnNew').catch(() => {}); await p.click('#overlay >> text=Keep').catch(() => {}); await p.waitForTimeout(1200);
  await p.evaluate(() => { window.__noGameEnd = true; });
  const out = [];
  for (let i = from; i < Math.min(to, names.length); i++) { const nm = names[i]; errs = [];
    let r; try { r = await p.evaluate(async (nm) => { const d = __d, s = d.state, W = ms => new Promise(r => setTimeout(r, ms));
      const mk = n => { const c = Object.assign(d.newCard(n), { id: s.nextId++ }); c.counters = { plus: 0, minus: 0 }; c.enteredTurn = s.turn - 1; return c; };
      if (s.phase === 'pregame') d.finishPregame(); document.querySelectorAll('.lethal,.confetti').forEach(x => x.remove()); document.getElementById('modalRoot').innerHTML = ''; s.stack.length = 0; s.pendingTriggers.length = 0;
      s.life = 20; s.oppLife = 20; s.fx = []; s.gs = {}; s.battlefield = ['Swamp', 'Swamp', 'Mountain', 'Grizzly Bears'].map(mk); s.hand = ['Swamp', 'Mountain', 'Lightning Bolt'].map(mk); s.graveyard = ['Lightning Bolt'].map(mk);
      const info = d.cardInfo(nm); if (!info) return { nm, skip: 'nodata' }; const tx = (info.tx || '').replace(/’/g, "'");
      const c = mk(nm); const specs = d.parseTargetSpecs(tx); const bear = s.battlefield[3]; const tg = [];
      for (let k = 0; k < specs.length; k++) { const sp = specs[k], lab = (sp.label || '') + ' ' + (sp.kind || ''); let lt = []; try { lt = d.legalTargets(sp, { srcId: c.id }); } catch (e) {}
        const opp = lt.find(t => t.kind === 'player' && t.id === 'opp'), bc = lt.find(t => t.id === bear.id), any = lt[0];
        const pick = opp || bc || any; if (!pick) return { nm, skip: 'no target ' + sp.label }; tg.push({ kind: pick.kind, id: pick.id, name: pick.name, spec: k }); }
      c.targets = tg; if (tg[0] && tg[0].kind === 'player') c.target = tg[0].id; if (/\{X\}|\bX\b/.test((info.mc || '') + tx)) c.xValue = 3; s.stack.push(c);
      let win = '';
      for (let k = 0; k < 30; k++) { await W(40); const bd = [...document.querySelectorAll('#modalRoot .backdrop')].pop();
        if (bd) { win = win || bd.innerText.slice(0, 90).replace(/\n/g, ' '); const b2 = [...bd.querySelectorAll('button')].find(x => /^(Confirm|OK|Done|Put on the stack|Ask every time|Yes)/.test(x.textContent.trim()) && !x.disabled); if (b2) { b2.click(); continue; } bd.remove(); continue; }
        if (s.stack.length) { d.resolveTopOfStack(); continue; } if (s.pendingTriggers.length) { d.flushTriggers(); continue; } break; }
      return { nm, tx, you: s.life - 20, opp: s.oppLife - 20, tg: tg.map(t => t.name).join(','), win }; }, nm); } catch (e) { r = { nm, fatal: e.message.slice(0, 120) }; }
    if (errs.length) r.errs = [...new Set(errs)]; out.push(r);
  }
  fs.writeFileSync(`/tmp/lifeaudit-${from}.json`, JSON.stringify(out)); console.log('done', from, out.length); await b.close(); })();
