# The new rules engine

This folder holds the new rules engine described in the design doc "Card translator: engine design" (agreed 16 December 2026). It isn't part of `app.js` yet. The old engine in `src/` keeps running until this one passes the release bar: the 100 most played cards in Standard and in Modern, all proven.

Run the checks with `node developer/engine/tests/run.js`. They also run in `developer/tests/run-checks.js`. Card text comes from the local `developer/tests/behaviour-cards.json`, made by `build-behaviour.py`. Card text is never committed.

## The parts

The files are joined in name order, like `src/`.

| File | Part | What it does |
|---|---|---|
| `00-base.js` | | Helpers: a seeded random generator, the turn's steps, and `E.run`, which drives a game and asks each player for decisions |
| `10-cards.js` | Vocabulary | Cards from Wizards' Oracle data: mana costs, mana value (202.3), type lines |
| `20-state.js` | Rules core | The game state: players, zones and objects. A moved object is a new object (400.7) |
| `21-memory.js` | Memory | The log of events, who can see each card (400.2), and each player's own view of the game |
| `30-layers.js` | Rules core | Characteristics and continuous effects in layers (613), and groups such as "creatures your opponents control" |
| `31-mana.js` | Rules core | Mana pools, mana abilities and paying costs |
| `40-actions.js` | Game actions | One definition of each action (damage, counter, draw, destroy and so on) and the references a card's words point at |
| `41-replace.js` | Rules core | Replacement effects (614, 616), moving objects, and entering with counters |
| `42-triggers.js` | Rules core | Triggered and delayed triggered abilities (603), in APNAP order |
| `43-sba.js` | Rules core | State-based actions (704), and winning and losing |
| `50-casting.js` | Casting | What a player may do with priority, casting (601.2), activating (602.2), modes, targets, dividing, paying |
| `51-stack.js` | Rules core | Resolving (608), including checking targets again |
| `60-turns.js` | Rules core | Starting the game and mulligans (103), turns and steps, priority (117), combat (506-511) |
| `70-translator.js` | Translator, Grammar | Splits the text, reads it with the grammar, checks every word and builds the actions |

The game state is plain data, so a game can be copied, saved or sent. Every decision is a request with a `who`, so the right player is always the one asked. The rules core never decides for a player.

## Not built yet

A card that needs any of these is refused and the words are named. It is never played halfway.

- **Card layouts:** adventures, transforming and modal double-faced cards, flip cards, meld.
- **Casting:** alternative costs (dash, evoke, flashback, overload), additional costs, cost changes (delve, convoke, affinity), casting from other zones.
- **Rules:** dependency between continuous effects (613.8), prevention (615), regeneration (701.19), protection (702.16), copies (707), Auras and Equipment (303.4, 301.5), planeswalker loyalty abilities (606), phasing, the monarch and other game-wide states.
- **Commander:** the command zone, commander tax and commander damage (903).
- **Keywords:** only flying, reach, flash, haste, vigilance, trample, lifelink, deathtouch, first strike, double strike, defender, indestructible, hexproof and shroud are built so far.

## The design-test cards

18 of the 32 design-test cards play in full and are tested against their text and the rules. The other 14 are refused with the words they need. `tests/cards.test.js` holds both lists, and a card moves from the refused list to the playing list only together with its tests.
