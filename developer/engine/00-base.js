// The new rules engine (design: "Card translator: engine design", agreed 16 December 2026).
// These files are joined in file-name order, like src/, but are not part of app.js yet: the old engine keeps running until this one is proven.
// Everything here works on one plain-data game state (no functions or DOM objects in it), so a game can be copied, saved or sent to another player.
// Anything that needs a player's decision is a generator: it yields a request { who, type, ... } and gets the answer back (E.run drives it).
var ENGINE = (typeof ENGINE !== 'undefined' && ENGINE) || {};
(function (E) {
  'use strict';
  E.CR_DATE = '6 November 2026';   // the Comprehensive Rules these files follow

  E.clone = o => (typeof structuredClone === 'function' ? structuredClone(o) : JSON.parse(JSON.stringify(o)));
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
