// The new rules engine (design: "Card translator: engine design", agreed 16 December 2026).
// These files are joined in file-name order, like src/, and built into app.js as one function (build-src.js). Full games run on them; the goldfish table still runs on the old engine.
// Everything here works on one plain-data game state (no functions or DOM objects in it), so a game can be copied, saved or sent to another player.
// Anything that needs a player's decision is a generator: it yields a request { who, type, ... } and gets the answer back (E.run drives it).
var ENGINE = (typeof ENGINE !== 'undefined' && ENGINE) || {};
(function (E) {
  'use strict';
  E.CR_DATE = '6 November 2026';   // the Comprehensive Rules these files follow

  E.clone = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
  // A copy of a game to try something on, or to go back to. What never changes once it's made is shared, not copied: card definitions,
  // what has happened, last known information, and the instructions of an ability.
  const SHARED = new Set(['token', 'effect', 'srcLki']);
  const copy = o => {
    if (o === null || typeof o !== 'object') return o;
    if (Array.isArray(o)) { const a = new Array(o.length); for (let i = 0; i < o.length; i++) a[i] = copy(o[i]); return a; }
    const x = {}; for (const k in o) x[k] = SHARED.has(k) ? o[k] : copy(o[k]); return x;
  };
  E.fork = g => { const x = {}; for (const k in g) x[k] = k === 'cards' ? g.cards : k === 'log' ? g.log.slice() : k === 'lki' ? Object.assign({}, g.lki) : copy(g[k]); return x; };
  // While f looks at a game without changing it, what each permanent is gets worked out only once (all: when that is known already).
  let still = null;
  E.steady = (g, f, all = null) => { if (still && still.g === g) return f(); const was = still; still = { g, all }; try { return f(); } finally { still = was; } };
  E.steadyChars = (g, make) => (still && still.g === g ? still.all || (still.all = make()) : make());
  E.fail = (msg, extra) => { const e = new Error(msg); e.engine = true; if (extra) Object.assign(e, extra); return e; };

  // A seeded random number generator kept in the state (mulberry32), so a game replays the same way from the same seed.
  E.rand = g => { let t = (g.seed = (g.seed + 0x6D2B79F5) | 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  E.shuffle = (g, a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(E.rand(g) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // Drives a generator to its end. deciders[player id] (or deciders.any) answers each request: (g, request) => answer.
  E.run = (g, gen, deciders) => {
    let r = gen.next();
    while (!r.done) {
      const q = r.value, d = deciders[q.who] || deciders.any;
      if (!d) throw E.fail('no one answers ' + q.type + ' for player ' + q.who);
      r = gen.next(d(g, q));
    }
    return r.value;
  };

  // Turn structure (500.1): phases and their steps. The first-strike damage step is added in combat when it's needed (510.4).
  E.STEPS = [['beginning', 'untap'], ['beginning', 'upkeep'], ['beginning', 'draw'], ['main1', 'main'],
    ['combat', 'beginning of combat'], ['combat', 'declare attackers'], ['combat', 'declare blockers'], ['combat', 'combat damage'], ['combat', 'end of combat'],
    ['main2', 'main'], ['ending', 'end'], ['ending', 'cleanup']];

  E.COLORS = ['W', 'U', 'B', 'R', 'G'];
  E.COLOR_WORDS = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
  E.CARD_TYPES = ['artifact', 'battle', 'creature', 'enchantment', 'instant', 'kindred', 'land', 'planeswalker', 'sorcery'];   // 300.1
  E.PERMANENT_TYPES = ['artifact', 'battle', 'creature', 'enchantment', 'land', 'planeswalker'];   // 110.4
  E.BASIC_LAND_MANA = { Plains: 'W', Island: 'U', Swamp: 'B', Mountain: 'R', Forest: 'G' };   // 305.6
})(ENGINE);
