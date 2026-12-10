// v0.99.140 Group bonuses: every real card that says "[Other] <kinds> you control get +N/+N [and have <keyword>]" or "... have <keyword>" is checked against
// real creatures: one of each kind it names must get exactly the printed bonus and keywords, and a creature of another kind must get nothing.
// Lord of the Accursed gave Zombies nothing because the app read "Zombies" as "zomby"; a whole class of mistake like that shows here at once.
// The reading below is separate from the app's, and only wordings with one possible meaning are read (conditions, costs and "attacking" lines are left out).
//   FULL=1 node lords.js       every real card (behaviour-cards.json), and keeps the cards it needed in lords-cards.json, which run-checks.js uses
//   node lords.js              a summary, then each failing card          CARD='Death Baron' node lords.js   one card
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const FULL = path.join(__dirname, 'behaviour-cards.json'), PART = path.join(__dirname, 'lords-cards.json'), ALL = JSON.parse(fs.readFileSync(fs.existsSync(PART) && !process.env.FULL ? PART : FULL, 'utf8')), card = process.env.CARD;
const KW = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'trample', 'vigilance', 'shroud', 'defender', 'flash', 'fear', 'intimidate'];
const COL = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' }, TY = ['creature', 'artifact', 'enchantment', 'land'];
const plain = c => c.layout === 'normal' && !c.card_faces, front = c => c.type_line.split(' // ')[0], subs = c => (front(c).split('—')[1] || '').trim().split(/\s+/).filter(Boolean);
// one simple creature card for each creature type: no rules text if there is one, else keywords only, never one that changes others or itself
const simple = ALL.filter(c => plain(c) && /\bCreature\b/.test(c.type_line) && /^\d+$/.test(c.power) && /^\d+$/.test(c.toughness) && +c.toughness > 0 && !/Legendary/.test(c.type_line) && !/changeling/i.test(c.oracle_text || '') && !/get|has |have |is the chosen|all creature types|as long as|enters|counter|equal to/i.test(c.oracle_text || '')).sort((a, b) => (a.oracle_text || '').length - (b.oracle_text || '').length);
const types = new Map(); for (const c of simple) for (const s of subs(c)) if (!types.has(s.toLowerCase())) types.set(s.toLowerCase(), c);
const all = new Set(ALL.filter(c => /\bCreature\b|\bKindred\b|\bTribal\b/.test(c.type_line)).flatMap(c => subs(c).map(s => s.toLowerCase())));
const ODD = { mice: 'mouse', oxen: 'ox', children: 'child', pegasi: 'pegasus', fungi: 'fungus', homunculi: 'homunculus', octopuses: 'octopus', merfolk: 'merfolk', treefolk: 'treefolk', kithkin: 'kithkin', aetherborn: 'aetherborn', elves: 'elf', wolves: 'wolf', werewolves: 'werewolf', dwarves: 'dwarf' };
const one = w => { w = w.toLowerCase(); if (ODD[w]) return ODD[w]; if (all.has(w)) return w; for (const [a, b] of [[/ies$/, 'y'], [/s$/, ''], [/es$/, '']]) { const x = w.replace(a, b); if (x !== w && all.has(x)) return x; } return null; };
// "Skeletons you control and other Zombies" -> [{ other, need: [[...alternatives], ...] }]; null when it is not a plain list of kinds
function kinds(txt) {
  const other = /^(?:each )?other /i.test(txt), tail = /\s+creatures?$/i.test(txt), body = txt.replace(/^(?:each )?(?:other )?/i, '').replace(/\s+creatures?$/i, '');
  if (/^creatures?$/i.test(txt.replace(/^(?:each )?(?:other )?/i, ''))) return [{ other, any: true }];
  const parts = body.split(/,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean), out = [];
  for (const p0 of parts) { const ot = /^other /i.test(p0), p = p0.replace(/^other /i, '').replace(/ you control$/i, '').trim(); if (/\s/.test(p)) return null; const l = p.toLowerCase();
    if (COL[l] && tail) out.push({ other: other || ot, col: COL[l] }); else if (TY.includes(l) && tail && parts.length === 1) out.push({ other, ty: l }); else if (/^non-/.test(l)) { const t = one(l.slice(4)); if (!t) return null; out.push({ other: other || ot, not: t }); }
    else if (COL[l.replace(/^non/, '')] && /^non/.test(l) && tail) out.push({ other, ncol: COL[l.slice(3)] }); else { const t = one(p); if (!t || !/^[A-Z]/.test(p)) return null; out.push({ other: other || ot, sub: t }); } }
  return out.length ? out : null;
}
const has = (c, k) => k.any ? true : k.sub ? subs(c).some(s => s.toLowerCase() === k.sub) : k.not ? !subs(c).some(s => s.toLowerCase() === k.not) : k.col ? (c.colors || []).includes(k.col) : k.ncol ? !(c.colors || []).includes(k.ncol) : new RegExp('\\b' + k.ty + '\\b', 'i').test(c.type_line);
const R1 = /^([^".:]+?) you control (?:gets? ([+-]\d+)\/([+-]\d+))?(?: ?(?:and )?(?:have|has) ([a-z ,]+))?$/, jobs = [], seen = new Set(); let left = 0;
for (const c of ALL) {
  if (!plain(c) || seen.has(c.name) || /\bInstant\b|\bSorcery\b/.test(c.type_line) || c.set_type === 'funny' || /^(?:\d+\+ \||LEVEL )/m.test(c.oracle_text || '') || (card && c.name !== card)) continue; seen.add(c.name);
  const lines = (c.oracle_text || '').split('\n').map(l => l.replace(/\s*\([^)]*\)/g, '').replace(/\.$/, '').trim()), want = [];
  let skip = false; for (const l of lines) { const m = R1.exec(l); if (!m || (!m[2] && !m[4])) { if (/\byou control (?:gets?|have|has) |\ball creatures\b|\bcreatures? gets?\b|chosen/i.test(l) && !/^(?:When|Whenever|At|\{|[^"]*:)/.test(l)) skip = true; continue; }
    const ks = kinds(m[1]), kw = (m[4] || '').split(/\s*,\s*(?:and\s+)?|\s+and\s+/).filter(Boolean); if (!ks || kw.some(k => !KW.includes(k))) { skip = true; continue; } want.push({ ks, p: +(m[2] || 0), t: +(m[3] || 0), kw, l }); }
  if (!want.length || skip) { if (want.length) left++; continue; }
  const pick = []; for (const w of want) for (const k of w.ks) { const x = k.sub ? types.get(k.sub) : simple.find(y => y.name !== c.name && has(y, k)); if (x && x.name !== c.name && !pick.includes(x)) pick.push(x); }
  if (!pick.length) { left++; continue; } const out = simple.find(y => !want.some(w => w.ks.some(k => has(y, k)))); if (out) pick.push(out);
  jobs.push({ name: c.name, others: pick.map(x => ({ name: x.name, p: +x.power + want.reduce((a, w) => a + (w.ks.some(k => has(x, k)) ? w.p : 0), 0), t: +x.toughness + want.reduce((a, w) => a + (w.ks.some(k => has(x, k)) ? w.t : 0), 0),
    kw: want.flatMap(w => w.ks.some(k => has(x, k)) ? w.kw : []), no: want.flatMap(w => w.ks.some(k => has(x, k)) ? [] : w.kw).filter(k => !new RegExp('\\b' + k + '\\b', 'i').test(x.oracle_text || '')) })), tx: want.map(w => w.l).join(' / '),
    self: /\bCreature\b/.test(c.type_line) && /^\d+$/.test(c.power) && /^\d+$/.test(c.toughness) && !/^(?:This creature|Vanishing|Fading|Level)|this creature (?:gets|enters)|equal to/im.test(c.oracle_text) ? { p: +c.power + want.reduce((a, w) => a + (w.ks.some(k => !k.other && has(c, k)) ? w.p : 0), 0), t: +c.toughness + want.reduce((a, w) => a + (w.ks.some(k => !k.other && has(c, k)) ? w.t : 0), 0) } : null });
}
(async () => { const t0 = Date.now(), b = await chromium.launch(), p = await (await b.newContext()).newPage(); await p.route(/^https?:\/\//, r => r.abort());
  await p.addInitScript(() => { try { localStorage.setItem('mtgpt.welcomeSeen', 'true'); localStorage.setItem('mtgpt.hallStart', 'false'); } catch (e) {} });
  await p.goto('file://' + __dirname + '/pt/index.html'); const names = new Set(jobs.flatMap(j => [j.name, ...j.others.map(o => o.name)]).concat(['Forest'])), tmp = path.join(__dirname, 'lords-cards.tmp.json'); const need = JSON.stringify(ALL.filter(c => names.has(c.name))); fs.writeFileSync(tmp, need); if (process.env.FULL && !card) fs.writeFileSync(PART, need);
  await p.setInputFiles('#fileCards', tmp); await p.waitForFunction(() => /Card data: [\d,]+/.test(document.querySelector('#dbStatus').textContent)); await p.waitForTimeout(300); fs.unlinkSync(tmp);
  await p.click('#overlay >> text=Import a deck'); await p.fill('.modal input[type=text]', 'L'); await p.fill('.modal textarea', '60 Forest'); await p.click('.modal footer >> text=Save').catch(() => {}); await p.waitForTimeout(300); await p.click('#btnNew').catch(() => {}); await p.click('#overlay >> text=Keep').catch(() => {}); await p.waitForTimeout(900);
  const res = await p.evaluate(jobs => { const d = __d, s = d.state, X = __live; s.phase = 'play'; window.__noGameEnd = true; const mk = n => Object.assign(d.newCard(n), { id: s.nextId++, counters: { plus: 0, minus: 0 }, enteredTurn: 1 }), hasKw = X('hasKw');
    return jobs.map(j => { const bad = []; try { for (const z of ['battlefield', 'hand', 'graveyard', 'exile', 'stack', 'fx', 'pendingTriggers']) if (Array.isArray(s[z])) s[z].length = 0; const me = mk(j.name), os = j.others.map(o => mk(o.name)); s.battlefield.push(me, ...os);
      const pt = (c, o) => { const r = d.ptCalc(c); if (r.p !== o.p || r.t !== o.t) bad.push(c.name + ' is ' + r.p + '/' + r.t + ', should be ' + o.p + '/' + o.t); };
      os.forEach((c, i) => { const o = j.others[i]; pt(c, o); for (const k of o.kw) if (!hasKw(c, k)) bad.push(c.name + ' does not have ' + k); for (const k of o.no) if (hasKw(c, k)) bad.push(c.name + ' has ' + k + ' and should not'); }); if (j.self) pt(me, j.self); } catch (e) { bad.push('threw: ' + e.message.slice(0, 100)); } return bad; }); }, jobs);
  await b.close(); let n = 0; res.forEach((r, i) => { if (r.length) { n++; console.log(`FAIL ${jobs[i].name}: ${r.join('; ')}\n       "${jobs[i].tx}"`); } });
  console.log(`LORDS: ${jobs.length - n}/${jobs.length} cards give their group exactly what they say (${Math.round((Date.now() - t0) / 1000)} s; ${left} more have a wording this check leaves out)`); process.exit(n ? 1 : 0); })();
