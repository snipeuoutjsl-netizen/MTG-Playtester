# The new rules engine

This folder holds the new rules engine described in the design doc "Card translator: engine design" (agreed 16 December 2026). `build-src.js` builds it into `app.js` as one function, `ENGINE_CODE`. The app's **full game** (`src/98-full-game.js`, v0.99.174) runs on it, in a background worker; the goldfish table does not use it. The old engine in `src/` keeps running the goldfish table until this one passes the release bar: the 100 most played cards in Standard and in Modern, all proven.

Run the checks with `node developer/engine/tests/run.js`. They also run in `developer/tests/run-checks.js`. Card text comes from the local `developer/tests/behaviour-cards.json`, made by `build-behaviour.py`. Card text is never committed.

## The parts

The files are joined in name order, like `src/`.

| File | Part | What it does |
|---|---|---|
| `00-base.js` | | Helpers: a seeded random generator, the turn's steps, and `E.run`, which drives a game and asks each player for decisions |
| `10-cards.js` | Vocabulary | Cards from Wizards' Oracle data: mana costs, mana value (202.3), type lines, card layouts (normal, split, adventure, transform, modal double-faced, Saga, preparation cards), tokens and the predefined tokens (111.10) |
| `20-state.js` | Rules core | The game state: players, zones and objects. A moved object is a new object (400.7) |
| `21-memory.js` | Memory | The log of events, who can see each card (400.2), and each player's own view of the game |
| `30-layers.js` | Rules core | Characteristics and continuous effects in layers (613), and groups such as "creatures your opponents control" |
| `31-mana.js` | Rules core | Mana pools, mana abilities and paying costs |
| `32-pay.js` | Rules core | Finds a way to pay a cost with every mana source a player has (`E.planPayment`), and whether it could be paid at all (`E.couldPay`) |
| `40-actions.js` | Game actions | One definition of each action (damage, counter, draw, destroy and so on) and the references a card's words point at |
| `41-replace.js` | Rules core | Replacement effects (614, 616), moving objects, and entering with counters |
| `42-triggers.js` | Rules core | Triggered and delayed triggered abilities (603), in APNAP order |
| `43-sba.js` | Rules core | State-based actions (704), and winning and losing |
| `44-states.js` | Rules core | Game-wide states: protection (702.16), life totals that can't change (119.7), control changes, transforming (701.27), phasing (702.26), the monarch (726), "until" effects (610.3), effects that last until a player's next turn |
| `45-more-actions.js` | Game actions | Amounts, conditions and actions that came with the wordings of `72-wordings.js` (cumulative upkeep, cards out of graveyards, granted protection and so on) |
| `46-commander.js` | Rules core | The Commander variant (903): color identity, deck checks, partners (702.124), the command zone, the tax, commander damage |
| `50-casting.js` | Casting | What a player may do with priority, casting (601.2) from hand, graveyard (flashback) or with a permission, alternative costs (dash, evoke, flashback), delve, activating (602.2) including loyalty abilities (606), modes, targets, dividing, paying |
| `51-stack.js` | Rules core | Resolving (608), including checking targets again |
| `60-turns.js` | Rules core | Starting the game and mulligans (103), turns and steps, priority (117), combat (506-511) |
| `70-translator.js` | Translator, Grammar | Splits the text, reads it with the grammar, checks every word and builds the actions |
| `71-gaps.js` | Card reader | Why a card isn't read in full, in its own printed words (`E.gapsOf`), for the deck report |
| `72-wordings.js` | Translator, Grammar | More wordings, chosen by how much the cards are played: each adds to one of the grammar's lists in `MORE` (amounts, conditions, costs, triggers, clauses, statics) |
| `80-view.js` | Board view | What the board shows for each object: its values now, after every effect (a `*` power shows its number, added types, copies, the face that is up), with the printed values so changes can be marked |
| `90-opponent.js` | Computer opponent | Answers every request for one seat (`E.opponent(seat)` is a decider for `E.run`), by written strategy rules |
| `95-table.js` | Shared game | The referee for a game between several seats: each seat's view, answers, refusals, conceding, saving |
| `97-screen.js` | The screen | `E.screen(view, defs)`: everything a screen shows for one seat, in plain data and words (cards with their values now, what is asked, the actions with the card's own words, the log). `E.autoAnswer`: what a device answers by itself (paying, forced choices, passing when nothing can be done) |
| `98-solo.js` | One person against computers | `E.solo(setup, defs, saved)`: a table played one step at a time, so a screen can show each thing as it happens |

The game state is plain data, so a game can be copied, saved or sent. Every decision is a request with a `who`, so the right player is always the one asked. The rules core never decides for a player.

## Checking every reading

Three checks look at every card the engine reads (part `sweep` of `tests/run.js`):

- `tests/readings.js`: a fingerprint of each card's reading is stored in `tests/readings.json` (no card text). A change to the translator that alters, loses or adds any card shows up. Look at the differences (`--show 40`), then store them with `--update`.
- `tests/meaning.js`: compares each printed line with its reading, without using the translator's grammar: amounts, costs, targets, "may", who is affected, when it triggers, keywords, types and colors, and readings that can't work (an X nobody set, "it" that nothing named). A doubt is a fault in the engine or in the check. Look at which one before changing either.
- `tests/play-all.js`: casts or plays each card, uses it, and looks for errors and impossible games. The run takes every 12th card. With no number it takes them all.

## The screen

`E.screen` works only from what a seat is sent (`E.tableView`), so the same screen can serve a game against the computer and a game over the internet. Each ability keeps the line of text it was read from (`said`), which is what its button and its entry on the stack show. When the game stops for a person is decided in `E.autoAnswer`: always in their first main phase, for attacks and blocks, and otherwise only when they could pay for something; `how.stops` adds steps to stop at. `tests/screen.test.js` plays whole games with a stand-in person who sees nothing but the screen; `../tests/full-game.js` plays them by clicking in a real browser.

## The computer opponent

`E.opponent(p)` plays seat p by the same rules and requests as a person, so it can't make a play a person couldn't. It isn't an AI model.

- **What it knows:** only `E.imagine(g, p)`, that player's own view (`E.viewFor`). Hidden cards are blank. A test swaps the hidden cards at every decision and checks that it pictures the same game.
- **How it decides:** it tries each legal play, target, mode and attack on a copy of the game as it knows it, lets the rules core carry it out, and scores the board (`E.gameValue`: life, permanents, cards in hand). Nothing is written for a single card, so it can play any card the engine reads.
- **Written rules on top:** lands first; creatures that can't attack yet after combat; instants, flash and counterspells wait for another player's turn; chump blocks only to stay alive; enough blockers kept home.
- **Attacks:** creatures are tried one at a time and in groups, because one good blocker can stop any single attacker but not several. When no permanent has died and no player has taken combat damage for several rounds, the attack counts for more and the counterattack for less, so a full board doesn't stand still.
- **Speed:** while a copy is played on, nobody's options are worked out (`E.passing`), and a check that only looks at the board works it out once (`E.steady`). Wrap any new loop that looks at many permanents in `E.steady`.
- **Limits:** each decision gets a fixed number of tries. It looks one play ahead, doesn't plan several turns, and doesn't guess what is in a hand.

It works for two to four players. Against a simple player (casts its biggest spell, attacks with everything) with the same decks and seats swapped, it won 64 of 86 games.

## The shared game

`E.table({ seats, seed }, defs)` holds one real game for two to four seats, each a person or a computer. How messages travel between devices isn't decided here: everything a seat sends or receives is plain data.

- `view(seat)`: the game as that player may know it, and the request if they are the one asked. Hidden cards have no name, and those in libraries no number either. A test swaps the hidden cards and checks that nothing a seat is sent changes.
- `answer(seat, reply)`: `{ ok: true }`, or `{ ok: false, why }` with the game as it was before that action began.
- `concede(seat)` (104.3a). With more than two players the rest play on.
- `save()` and `E.resumeTable(saved, defs)`: a save is the decks, the seed and every answer, played again from the start. It holds every card, so it stays with the referee. A save from an engine that answers differently is refused.
- A deck with a card the engine can't read in full is turned away by name.

The connection between devices is in `../online` (see its README).

## Commander

`E.newGame` plays Commander when its players name their `commanders`; `E.table` when its setup has `format: 'commander'`. The rules are those of 6 November 2026.

- **Being a commander** belongs to the card (`o.commander`, its owner and number). It stays through every change of zone, and a copy doesn't have it (903.3).
- **Start:** commanders in the command zone, 40 life (903.6-7). The first mulligan is free only with more than two players (103.5c).
- **Casting** from the command zone costs {2} more for each earlier time (903.8), counted for each commander.
- **Going back:** from a graveyard or exile its owner is asked once, as a state-based action (903.9a, 704.6d), so it did die. On its way to a hand or library the command zone replaces that (903.9b), also for a card drawn.
- **21 combat damage** from the same commander over the game is a loss (903.10a).
- **Leaving** (800.4a): everything the player owns leaves every zone, what they had taken goes back, and what they still control is exiled.
- **Decks:** `E.commanderProblems({ commanders, deck }, defs)` names every broken rule: 100 cards, one of each, color identity, who can be a commander, and which partners go together. Color identity agrees with the card data for every playable card in it (the only differences are meld results and emblems, which the data gives no identity of their own).
- **On cards:** "your commander's color identity", "if you control a commander", "your commander", "commander creatures", partner and its kinds.

Not built: Brawl (903.12) and Commander Draft.

## The release bar: the most played cards

`top-cards.js` lists the 100 most played cards in Standard and in Modern, with the source and the date they were read (MTGGoldfish Format Staples, from tournament decklists). `tests/top-cards.test.js` plays each card and prints how many of each list are proven. A card counts only once a test plays it and the result matches its text and the rules.

Wordings learned for them so far: entering tapped (614.1c), with "unless you control ..." and "As ~ enters, you may pay 2 life" (614.12); paying life as a cost (119.4); "Add {U} or {B}"; "Activate only if you control ..." (602.5b); surveil (701.25); searching a library for a card with a land type and shuffling (701.23, 701.24). Then: targets that are spells of a kind ("noncreature spell", "red or green spell", "spell with mana value 4 or greater"); "can't be countered" (101.2); a countered spell exiled instead (614.1a); scry (701.22); looking at the top cards and putting some into your hand and the rest on the bottom; "noncreature, nonland card" and "with mana value 3 or less"; "black or red permanent"; another player's "may" ("Its controller may search their library ..."); a player exiling a creature of their choice; "each artifact with mana value X or less"; counters on each creature you control. Then: sacrifice costs ("Sacrifice a creature", "Sacrifice another creature or artifact"); "dies" (700.4); exiling a player's graveyard; "you may pay {B}. If you do"; looking at another player's library; a delayed draw "at the beginning of the next turn's upkeep"; kicker (702.33) and "if it was kicked"; a sentence that replaces the one before it ("... instead", "... instead if <condition>", 614.1a), across lines of the same spell; "if it has mana value 2 or less" and revolt; ability words as labels (207.2c) and named modes as flavor words (207.2d); "can't cast spells this turn", "creatures can't attack this turn"; Phyrexian mana (107.4f); "gets -5/-5 until end of turn"; flicker ("exile ..., then return it", "with a +1/+1 counter on it"); rebound (702.88); "it's your first, second, or third turn of the game"; "the number of lands you control"; a card type list ("creature, enchantment, or planeswalker"). Then: another way to pay ("If it's not your turn, you may exile a blue card from your hand rather than pay ...", 118.9); additional costs with a choice (118.8); discarding, exiling cards from your graveyard and tapping another permanent as costs; the colors of mana spent (converge); energy (107.14); prowess (702.108); "four or more card types among cards in your graveyard"; "those creatures"; "target spell or permanent"; "artifacts and/or enchantments"; "that much damage"; lists of actions ("A, B, and C") with "where X is ..."; putting a graveyard on the bottom of a library. Then: abilities used from the hand or graveyard (cycling, channel, "Exile this card from your graveyard:"); costs that get smaller ("costs {2} less to cast if it targets a blue spell", affinity, "for each land your opponents control that could produce {C}", 106.7); improvise (702.126); milling (701.17); landwalk (702.14); "entering don't cause abilities to trigger"; "Activated abilities of ... can't be activated"; "can't cast more than one spell each turn"; an intervening "if" after a trigger (603.4); "your choice of"; "for each nonland card discarded this way"; "artifact, enchantment, or nonbasic land". An ability lost in an earlier layer no longer applies in a later one (613.6). Then: exile "until ~ leaves the battlefield" (610.3); effects "for as long as ~ remains on the battlefield"; "Until the end of your next turn, you may play that card"; card names and basic land types chosen as something enters (201.4, 614.12a) and what uses them; subtypes in groups ("Equipment, instant, or sorcery card"); lands that become creatures ("It's still a land", 205.1b); explore (701.44); sunburst (702.44); mobilize (702.181); tokens that enter tapped and attacking (508.4); Map, Lander and Mutagen tokens; "whenever you sacrifice ..."; "discard two cards unless you discard ..."; looking at a hand; exiling every card of one name; "Activate only as a sorcery"; flavor words (207.2d). Then: optional additional costs (bargain 702.166, blight, collect evidence 701.59) and "if ~'s additional cost was paid"; modes with their own costs (spree 702.172, tiered 702.183); warp (702.185), escape (702.139), web-slinging (702.188), replicate (702.56), fuse (702.102); copies of spells on the stack (707.10); "if {U}{U} was spent to cast it"; targets on the stack that can be spells or triggered abilities; "costs {1} more for each other spell", "costs three mana", "the first ... spell you cast each turn"; sorcery timing for opponents, sorceries as though they had flash; lands that make {C} instead; cards that can't enter from graveyards and libraries; "you draw that many cards plus one instead"; "would die this turn, exile it instead"; Equipment (equip, attach, "equipped creature"), "whenever you attack", "when you do" (reflexive triggers), keyword, stun and finality counters, "remove a counter", menace, adapt, earthbend, additional combat phases, "your second spell each turn", "exiled with ~", "choose one or more instead", tokens that enter attacking, "for each opponent", "half X, rounded down", "whenever an opponent searches their library". Then: mana that can be spent only on some spells, or that does something to the spell it's spent on (106.6); choosing a creature type; exert (701.43); ascend and the city's blessing (702.131); protection from colors (702.16); ward with a mana cost (702.21); bestow (702.103); preparation cards (723); modal double-faced cards (712); entering as a copy of a creature card in a graveyard, with a new name, size and types (707.9); "with mana cost {0} or {1}"; a quote inside a quote; "~ gets +1/+1 for each ..."; "whenever one or more other ... die"; each opponent keeping one permanent of each type; "you may pay {1} and sacrifice an artifact"; "If you do" after an ordinary action (608.2c).

All 185 different cards on the two lists are proven (22 December 2026).

## Not built yet

A card that needs any of these is refused and the words are named. It is never played halfway.

- **Card layouts:** flip cards, meld, and the other layouts not listed above.
- **Casting:** other alternative costs (overload and the rest), convoke, snow mana symbols.
- **Rules:** dependency between continuous effects (613.8), prevention other than by protection (615), regeneration (701.19), protection from a quality other than a color or everything (702.16), ascend on an instant or sorcery (702.131a), the phasing keyword, some counters with rules of their own (shield, poison, rad and the rest, 122.1).
- **Commander:** Brawl and Commander Draft, and card wordings about commanders beyond those above.
- **Quoted abilities that name their card:** "Equipped creature has '..., Sacrifice Trusty Boomerang: ...'" (201.5a). They are refused, because the name means the Equipment and not the creature.
- **Keywords:** only the keywords in `E.KEYWORDS` and `keywordPart` (`70-translator.js`) are built so far.

## The design-test cards

All 32 design-test cards play in full and are tested against their text, the rules and the official rulings: `tests/cards.test.js` (the first 18) and `tests/cards-part2.test.js` (the 14 that needed part 2: adventures, transforming cards, dash, evoke, flashback, delve, Auras, loyalty abilities, copies, the monarch, phasing, Sagas). `tests/cards.test.js` also keeps real cards whose words can't be read yet, to prove they are refused and never half-played.
