// ---- v0.99.135 choices of an amount made as a spell or ability resolves (608.2d, 608.2c), read from the card's own words:
//  - "Sacrifice any number of [permanents]": you choose any number of them you control, none included, and sacrifice them (701.21a).
//    "for each [creature] sacrificed this way" counts them (state.waySacrificed, reset as each spell or ability resolves, like wayDestroyed).
//  - "Pay any amount of life, then [...that many...]": you choose an amount from 0 up to your life total (119.4: you can always pay 0 life, and
//    can't pay more life than you have), pay it, and "that many" is that amount in the rest of the instruction.
// Plunge into Darkness uses both, one in each mode.
function anySacEffect(tx, srcN, obj) {
  if (!state || !obj) return null;
  const s = String(tx || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim(), src = String(srcN || 'It').split(' // ')[0];
  const m = /^(?:you may )?sacrifice any number of ([^.]+?)\.?$/i.exec(s); if (!m || /\bthen\b|,/.test(m[1])) return null;   // one sentence only (anySacOptions hands the sentences after it to the other readers)
  const what = m[1].replace(/\s+you control$/i, ''), f = parseCostFilter(what);   // the same reading as a "Sacrifice two creatures" cost
  const run = cb => {
    const srcId = obj.sourceId != null ? obj.sourceId : null;
    const cands = state.battlefield.filter(c => !c.opp && cardMatchesFilter(c, f, srcId));
    const fin = ids => { snap(); let n = 0; for (const id of ids) { const g = findCard(id); if (!g || g.zone !== 'battlefield') continue; asSacrifice(id, () => moveCard(id, 'graveyard')); n++; }
      state.waySacrificed = (state.waySacrificed || 0) + n; log(`${src}: sacrificed ${n} ${n === 1 ? 'permanent' : 'permanents'} (any number of ${what}, rule 701.21a)`); render(); flushTriggers(); if (cb) cb(); };
    if (!cands.length) { log(`${src}: you control no ${what}, so you sacrifice none`); if (cb) cb(); return; }
    openPickCards({ title: `${src}: sacrifice any number of ${what}`, cards: cands, min: 0, max: cands.length, nothing: 'Sacrifice none', note: `Choose any number of ${what} you control to sacrifice (none is allowed).`, done: picked => fin((picked || []).map(x => x && x.id !== undefined ? x.id : x)) });
  };
  return { full: true, label: `Sacrifice any number of ${what}`, fn: () => run(null), then: cb => run(cb) };
}
// "Sacrifice any number of creatures. You gain 3 life for each creature sacrificed this way." (608.2c): the sacrifice first, then each later sentence,
// read by the other readers, so "this way" counts what was sacrificed.
function anySacOptions(tx, obj) {
  if (!state || !obj) return null;
  const t = String(tx || '').replace(/\s*\((?:[^()"]|"[^"]*")*\)/g, '').replace(/\s+/g, ' ').trim(), sents = t.split(/(?<=[.!?])\s+/).filter(Boolean);
  if (sents.length < 2 || sents.slice(1).some(x => /\bthat many\b/i.test(x))) return null;   // a later "that many" needs the count: its own reader does it (Scapeshift, src/81)
  const a = anySacEffect(sents[0], obj.sourceName, obj); if (!a) return null;
  const restText = sents.slice(1).join(' '); let rest = [];
  try { rest = visibleOptions(effectOptions(restText, Object.assign({}, obj, { _noRemCheck: true }))).filter(o => o && (typeof o.fn === 'function' || o.special)); } catch (e) { rest = []; }
  return [Object.assign({}, a, { full: false, covers: [sents[0]] })].concat(rest);
}
function payLifeThenOptions(tx, obj) {
  if (!state || !obj) return null;
  const t = String(tx || '').replace(/\s*\((?:[^()"]|"[^"]*")*\)/g, '').replace(/\s+/g, ' ').trim();
  const m = /^pay any amount of life,? then (.+)$/i.exec(t); if (!m || !/\bthat many\b/i.test(m[1])) return null;
  const src = String(obj.sourceName || obj.name || 'It').split(' // ')[0], cap = x => x.charAt(0).toUpperCase() + x.slice(1);
  const restFor = n => cap(m[1]).replace(/\bthat many cards from the top of your library\b/gi, `the top ${n} card${n === 1 ? '' : 's'} of your library`).replace(/\bthat many\b/gi, String(n));
  const run = async cb => {
    const k = await askLifeAmount(src, n => restFor(n).replace(/\.$/, '').replace(/^./, x => x.toLowerCase()).replace(/\. /g, '; '), { note: `Pay any amount of life, from 0 up to your life total (${Math.max(0, state.life)}). Then ${m[1].replace(/\.$/, '').replace(/^./, x => x.toLowerCase())} (rules 119.4, 119.4b).` });
    if (k) { snap(); changeLife(-k, true); } log(`${src}: paid ${k} life`);
    if (!k && /\bthat many cards\b/i.test(m[1])) { log(`${src}: 0 life paid, so you look at no cards`); render(); if (cb) cb(); return; }
    clashPart(Object.assign({}, obj, { _payLifePart: true }), restFor(k), `${k} life paid`, () => { render(); if (cb) cb(); });
  };
  return [{ full: true, excl: true, waitThen: true, covers: t.split(/(?<=[.!?])\s+/), label: `Pay any amount of life, then ${m[1].replace(/\.$/, '')}`, fn: () => { run(null); }, then: cb => { run(cb); } }];
}

// ---- v0.99.135 choosing how much life to pay ("pay any amount of life": Necrodominance, Plunge into Darkness), in the app's own window style instead of a
// bare number box: simple and clean (owner, 2026-12-08) — a stepper, a slider for big amounts, and one line that says what happens. 0 is always allowed and never more than your life total (119.4, 119.4b).
function askLifeAmount(src, after, o) {
  o = o || {}; const life = Math.max(0, Math.floor(state ? state.life : 0)), max = life;
  return new Promise(res => {
    const m = modal(`${src}: pay life`, { width: 460, sticky: true, noClose: true }); let v = 0, done = false;
    const end = x => { if (done) return; done = true; m.close(); res(x); };
    const num = h('input', { type: 'number', class: 'amt-num', min: 0, max, value: 0, 'aria-label': 'Life to pay' });
    const minus = h('button', { class: 'amt-btn', text: '−', title: 'One less' }), plus = h('button', { class: 'amt-btn', text: '+', title: 'One more' });
    const slider = h('input', { type: 'range', class: 'amt-range', min: 0, max, value: 0, 'aria-label': 'Life to pay' });
    const line = h('div', { class: 'amt-line' }), pay = h('button', { class: 'primary' });
    const set = x => { v = Math.max(0, Math.min(max, Math.floor(+x || 0))); if (String(num.value) !== String(v)) num.value = v; slider.value = v;
      line.replaceChildren(h('span', { text: `Life ${life} → ${life - v}` }), after ? h('span', { class: 'muted', text: ' · ' + after(v) }) : '');
      pay.textContent = `Pay ${v} life`; minus.disabled = v <= 0; plus.disabled = v >= max; };
    minus.onclick = () => set(v - 1); plus.onclick = () => set(v + 1); num.addEventListener('input', () => set(num.value)); slider.addEventListener('input', () => set(slider.value));
    num.addEventListener('keydown', e => { if (e.key === 'Enter') end(v); });
    m.body.append(h('div', { class: 'psub', text: o.note || `Choose how much life to pay, from 0 up to your life total (${life}).` }),
      h('div', { class: 'amt-step' }, minus, num, plus), max > 1 ? slider : '', line);
    m.foot.append(h('button', { text: o.noneText || 'Pay nothing', onclick: () => end(0) }), pay);
    pay.addEventListener('click', () => end(v));
    set(Math.min(max, Math.max(0, o.def || 0)));
  });
}
