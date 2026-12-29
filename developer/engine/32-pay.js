// A way to pay a mana cost: which mana abilities to activate, in what order, and what to spend (601.2g-h, 605.3).
// Used by the computer opponent, by the screen when it pays for a person, and to tell whether something could be paid for at all.
(function (E) {
  'use strict';
  const KEYS = ['C', 'W', 'U', 'B', 'R', 'G'], ALSO = ['damage', 'gainLife', 'delayed'];
  const TRIES = 4000;   // positions looked at before giving up (then the answer is "not sure", never "no")

  // Every mana ability as a source: { id, idx, fixed: the mana it adds, or choice: the colors it can add one of, cost: mana to pay first, life, harm (life lost to it), once, tier, only }.
  // tier 0: free. 1: costs life. 2: sacrifices itself. An ability whose cost asks for more choices (sacrifice another permanent, discard, tap another
  // creature, exert) isn't used for anyone: `unsure` says there is one.
  function sources(g, p, purpose, keep) {
    const out = []; let unsure = false; const damp = E.staticsWith(g, 'dampLands').length > 0;
    for (const m of E.manaAbilities(g, p)) {
      const c = m.ability.cost, [e, ...rest] = m.ability.effect; if (m.id === keep && c.tap) continue;
      if (!E.manaFits(g, p, { spec: e.spec, src: m.id }, purpose)) continue;
      if (c.sacrifice || c.discard || c.tapOther || c.exert || c.exileGraveyard || c.crew || c.removeCounters || c.exileHand || c.returnSelf || e.t !== 'addMana' || rest.some(x => !ALSO.includes(x.t)) || (m.id === keep && c.sacrificeSelf)) { unsure = true; continue; }
      const s = { id: m.id, idx: m.idx, cost: c.mana || [], life: c.life || 0, harm: 0, only: !!(e.spec && e.spec.only) };
      for (const x of rest) if (x.t === 'damage') { if (x.to === 'you' && typeof x.n === 'number') s.harm += x.n; else unsure = true; }
      let ways = null;   // several ways to use it, each a list of mana with the name of the choice ("{U}{U}, {U}{R}, or {R}{R}", "three mana of any one color")
      if (e.mana) s.fixed = e.mana.slice(); else if (e.oneOf && Array.isArray(e.oneOf[0])) ways = e.oneOf.map(x => [x.slice(), x.join('')]); else if (e.oneOf) s.choice = e.oneOf.slice(); else if (e.anyColor === 1) s.choice = E.anyColors(g, p, e, m.id);
      else if (e.anyColor && e.same) { const n = E.quantity(g, { src: m.id, controller: p, bound: {} }, e.anyColor); ways = n > 0 ? E.anyColors(g, p, e, m.id).map(k => [Array(n).fill(k), k]) : []; }
      else if (e.chooseColor) ways = E.COLORS.map(k => [Array(Math.max(0, E.quantity(g, { src: m.id, controller: p, bound: {} }, e.chooseColor.devotion ? { devotion: [k] } : e.chooseColor))).fill(k), k]).filter(w => w[0].length);
      else if (e.eachColor) s.fixed = E.anyColors(g, p, { from: e.eachColor }, m.id);
      else if (e.kind) s.fixed = Array(Math.max(0, E.quantity(g, { src: m.id, controller: p, bound: {} }, e.amount))).fill(e.kind); else { unsure = true; continue; }
      if (damp && c.tap && s.fixed && s.fixed.length > 1 && E.chars(g, m.id).types.includes('land')) s.fixed = ['C'];   // Damping Sphere
      const more = c.tap ? E.manaBonuses(g, m.id, p, E.chars(g, m.id)) : [], plus = [].concat(...more.map(x => x.effect.length === 1 && x.effect[0].mana ? x.effect[0].mana : []));   // what else it adds when tapped for mana
      if (plus.length && s.choice) { ways = s.choice.map(k => [[k], k]); delete s.choice; } if (plus.length && s.fixed) s.fixed = s.fixed.concat(plus);
      if (ways) {
        const damped = damp && c.tap && E.chars(g, m.id).types.includes('land');
        if (!ways.length) continue; if (!c.tap && !c.sacrificeSelf && !c.exileSelf) unsure = true;
        for (const [made, name] of ways) {
          const w = Object.assign({}, s, { fixed: (damped && made.length > 1 ? ['C'] : made).concat(plus), color: name }); w.tier = c.sacrificeSelf || c.exileSelf || c.exileField ? 2 : w.life + w.harm ? 1 : 0; w.size = w.fixed.length; w.gives = new Set(w.fixed);
          w.rank = w.tier * 1000 + (w.life + w.harm) * 50 + w.cost.length * 20 + ways.length; w.like = JSON.stringify([w.fixed, null, w.cost, w.life, w.harm, w.only, w.rank]); out.push(w);
        }
        continue;
      }
      if (s.choice && s.choice.length === 1) { s.fixed = s.choice; s.color = s.choice[0]; delete s.choice; }
      if (!(s.fixed || s.choice).length) continue;
      if (!c.tap && !c.sacrificeSelf && !c.exileSelf && !m.ability.once) unsure = true;   // it could be used again and again: here only once
      s.tier = c.sacrificeSelf || c.exileSelf || c.exileField ? 2 : s.life + s.harm ? 1 : 0;
      s.size = s.fixed ? s.fixed.length : 1; s.gives = new Set(s.fixed || s.choice);
      s.rank = s.tier * 1000 + (c.sacrificeSelf && !E.chars(g, m.id).subtypes.includes('Treasure') ? 500 : 0) + (s.life + s.harm) * 50 + (rest.some(x => x.t === 'gainLife' && x.who !== 'you') ? 40 : 0) + s.cost.length * 20 + s.gives.size;
      s.like = JSON.stringify([s.fixed, s.choice, s.cost, s.life, s.harm, s.only, s.rank]); out.push(s);
    }
    const kinds = {}; for (const s of out) (kinds[s.id] = kinds[s.id] || []).push(s.like);
    for (const s of out) s.like += '|' + kinds[s.id].sort().join();   // two sources are alike when their permanents can do the same things
    return { list: out.sort((a, b) => a.rank - b.rank), unsure };
  }

  // The symbols as needs: each a list of kinds that pay it, 'any' for one generic mana. {2/W} is tried both ways.
  function needs(symbols) {
    let ways = [[]]; const add = n => { ways = ways.map(w => w.concat(n)); };
    for (const s of symbols || []) {
      if (/^\d+$/.test(s)) add(Array(+s).fill('any')); else if (s === 'X') continue; else if (KEYS.includes(s)) add([[s]]);
      else if (/^\d+\/[WUBRG]$/.test(s)) { const [n, c] = s.split('/'), a = ways.map(w => w.concat([[c]])), b = ways.map(w => w.concat(Array(+n).fill('any'))); ways = a.concat(b).slice(0, 16); }
      else if (/^([WUBRGC]\/)+[WUBRGCP]$/.test(s)) add([s.split('/').filter(h => h !== 'P')]);   // a Phyrexian symbol with its color; the 2 life instead is the payer's choice (107.4f)
      else return [];   // a symbol not built yet (snow): never paid by guessing
    }
    return ways;
  }

  function search(g, p, list, want, pools, budget) {
    const life = g.players[p].life, can = k => list.reduce((n, s) => n + (s.gives.has(k) ? 1 : 0), 0);
    // the scarcest color first, generic mana last
    const wants = want.filter(w => w !== 'any').sort((a, b) => a.reduce((n, k) => n + can(k), 0) - b.reduce((n, k) => n + can(k), 0)).concat(want.filter(w => w === 'any'));
    const pool = Object.assign({}, pools.any), only = Object.assign({}, pools.only), used = new Set(), done = [], failed = new Set(); let harm = 0;
    const zero = () => ({ W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }), sum = o => KEYS.reduce((n, k) => n + o[k], 0);
    const perPermanent = new Map(); for (const s of list) perPermanent.set(s.id, Math.max(perPermanent.get(s.id) || 0, s.size - s.cost.reduce((n, x) => n + (/^\d+$/.test(x) ? +x : 1), 0)));
    let most = [...perPermanent.values()].reduce((a, b) => a + b, 0);
    if (sum(pool) + sum(only) + most < wants.length) return null;
    // Are there enough sources for each color, and for each group of colors, still to be paid? (a quick no before trying ways)
    const enough = ws => {
      const groups = [...new Set(ws.filter(w => w !== 'any').map(w => w.join('')))]; if (!groups.length) return true;
      for (let m = 1; m < 1 << Math.min(groups.length, 5); m++) {
        const set = new Set(groups.filter((x, i) => m >> i & 1).join('')), asked = ws.filter(w => w !== 'any' && w.every(k => set.has(k))).length; let have = 0; const best = new Map();
        for (const k of set) have += pool[k] + only[k];
        if (have < asked) for (const s of list) if (!used.has(s.id)) best.set(s.id, Math.max(best.get(s.id) || 0, s.fixed ? s.fixed.filter(k => set.has(k)).length : s.choice.some(k => set.has(k)) ? 1 : 0));
        for (const n of best.values()) have += n;
        if (have < asked) return false;
      }
      return true;
    };
    if (!enough(wants)) return null;
    // frames: what is being paid now, on top the cost of a mana ability that has to be paid first
    const frames = [{ wants, spend: zero(), act: null }];
    const step = () => {
      if (--budget.left < 0) return false;
      const f = frames[frames.length - 1], top = frames.length === 1;
      if (!f.wants.length) {
        if (top) return true;
        // its cost is paid: it's activated, and what it adds can be spent
        frames.pop(); const s = f.act, into = s.only ? only : pool, below = frames[frames.length - 1].wants[0];
        const colors = s.choice ? (below === 'any' ? s.choice.slice(0, 1) : s.choice.filter(k => below.includes(k))) : [null];
        for (const c of colors) {
          const made = c ? [c] : s.fixed, color = c || s.color, entry = Object.assign({ id: s.id, idx: s.idx }, color ? { color } : {}, s.cost.length ? { spend: Object.assign({}, f.spend) } : {});
          for (const k of made) into[k]++; done.push(entry); if (step()) return true; done.pop(); for (const k of made) into[k]--;
        }
        frames.push(f); return false;
      }
      const key = JSON.stringify([pool, only, harm, frames.map(x => [x.wants.length, x.act && x.act.like]), list.filter(s => !used.has(s.id)).map(s => s.like)]);
      if (failed.has(key)) return false;
      if (sum(pool) + sum(only) + most < frames.reduce((n, x) => n + x.wants.length, 0) - frames.reduce((n, x) => n + (x.act ? x.act.size : 0), 0)) return false;
      if (top && !enough(f.wants)) { failed.add(key); return false; }
      const w = f.wants[0], ok = k => w === 'any' || w.includes(k); f.wants = f.wants.slice(1);
      for (const k of KEYS) if (ok(k)) for (const from of top ? [only, pool] : [pool]) if (from[k] > 0) { from[k]--; f.spend[k]++; if (step()) return true; from[k]++; f.spend[k]--; break; }
      f.wants = [w].concat(f.wants); const seen = new Set(), left = frames.reduce((n, x) => n + x.wants.length, 0);
      const fit = list.filter(s => !used.has(s.id) && (w === 'any' || w.some(k => s.gives.has(k))) && (top || !s.only) && frames.length < 6);
      if (w === 'any') fit.sort((a, b) => (a.tier - b.tier) || (Math.max(0, a.size - left) - Math.max(0, b.size - left)) || (a.rank - b.rank));
      for (const s of fit) {
        if (seen.has(s.like)) continue; seen.add(s.like); const hurt = s.life + s.harm;
        if (hurt && (life - harm <= hurt || (s.life && !E.canPayLife(g, p, s.life)))) continue;   // never pays its last life for mana
        const was = perPermanent.get(s.id); used.add(s.id); harm += hurt; most -= was; frames.push({ wants: needs(s.cost)[0] || ['any'], spend: zero(), act: s });
        if (step()) return true;
        frames.pop(); used.delete(s.id); harm -= hurt; most += was;
      }
      failed.add(key); return false;
    };
    return step() ? { activate: done, spend: frames[0].spend } : null;
  }

  // purpose: { spell: its id } while a spell is being cast (106.6). keep: a permanent whose own {T} or sacrifice is part of the cost being paid.
  // Life is paid only when free mana isn't enough, and a permanent is sacrificed only when that isn't enough either.
  function find(g, p, symbols, purpose, keep) {
    const pools = { any: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 }, only: { W: 0, U: 0, B: 0, R: 0, G: 0, C: 0 } }; for (const k of KEYS) pools.any[k] = g.players[p].pool[k];
    for (const m of g.players[p].special) if (E.manaFits(g, p, m, purpose)) pools[m.spec && m.spec.only ? 'only' : 'any'][m.s]++;
    const { list, unsure } = sources(g, p, purpose, keep), ways = needs(symbols); let gaveUp = false;
    for (const tier of [0, 1, 2]) {
      if (tier && !list.some(s => s.tier === tier)) continue;
      const some = list.filter(s => s.tier <= tier); for (const w of ways) { const budget = { left: TRIES }, plan = search(g, p, some, w, pools, budget); if (plan) return { plan }; if (budget.left < 0) gaveUp = true; }
    }
    return { plan: null, unsure: unsure || gaveUp };
  }
  E.planPayment = (g, p, symbols, purpose, keep) => E.steady(g, () => find(g, p, symbols, purpose, keep).plan);
  // Could it be paid at all? Only a sure no is a no: with a mana ability the planner leaves to the player, the answer is yes.
  E.couldPay = (g, p, symbols, purpose, keep) => E.steady(g, () => { const r = find(g, p, symbols, purpose, keep); return !!r.plan || r.unsure; });
})(ENGINE);
