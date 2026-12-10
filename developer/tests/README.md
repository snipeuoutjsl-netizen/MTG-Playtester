# Rules checks

`cr-rules.js` plays a mock game in a headless browser and checks the behaviour the app has built against the Comprehensive Rules
(edition of 6 November 2026). Every test names the rule number it checks, so a failure points at the rule.

    pip/npm: playwright must be installed (npm i playwright)
    cd tests
    python3 inject.py        # copies the app into tests/pt and exposes a few functions for the tests
    node cr-rules.js

`corpus.json` is a small mock card list (not real Scryfall data). Add cards there and to the deck list in `common.js` to test more rules.
A passing test only means the app agrees with the reading of the rule written in the test; rule numbers move between editions, so check
the number against the current Comprehensive Rules before relying on it.


Note: `corpus.json` (mock cards for the tests) contains real card text. It is git-ignored and left out of the published packages. Recreate it locally from Scryfall data if you need to run the tests.

## The card-behaviour sweep (`behaviour.js`)

The rules checks test rules one by one. The sweep tests cards: it plays every real card whose wording has one clear meaning and compares the whole game
before and after with what the text says. Its reader (`behaviour-reader.js`) is separate from the app's, so the app can't agree with its own mistake. A wording
the reader doesn't know is left out, never guessed.

    python build-behaviour.py C:/path/oracle-cards.jsonl.gz behaviour-cards.json    # once, or after a new card file
    node build-behaviour-sample.js                                                  # the sample run-checks.js runs every time
    python inject.py && SHARDS=6 TOP=200 node behaviour.js                          # every card (about 5 minutes)
    LAST=1 node behaviour.js                                                        # only what failed last time
    CARD='Tweeze|Sever Soul' node behaviour.js                                      # these cards, with details

`node lords.js` checks every card that gives a group a bonus ("Other Zombies you control get +1/+1") against real creatures in and out of the group, in a few
seconds; `FULL=1 node lords.js` reads all cards and rebuilds `lords-cards.json`, which run-checks.js uses.

`node costs.js` checks what every real card costs to cast: the printed cost, additional, alternative and optional costs, and everything that makes spells cost more
or less, each with boards where it applies and boards where it doesn't (about a minute). Its reader (`costs-reader.js`) and payment solver (`costs-solver.js`) are its
own. `CARD='Blaze|Goblin Warchief'` shows details, `FAM='changer|self'` runs some families, `LEFT=1` names the cards it leaves out, and `FULL=1` rebuilds
`costs-jobs.json` and `costs-cards.json`, the sample run-checks.js uses.

run-checks.js remembers how long each test took (`check-times.json`, only on your computer) and cuts the rules tests into groups of the same length. `PT_DIR=pt2
python inject.py` makes a second copy of the app to work on while a long sweep runs on the first.

To cover more wordings, add a line to `RX` in `behaviour-reader.js`: a name, the sentence, and what it changes. `node behaviour-reader.js` counts the cards
it judges. When a card fails, fix the engine for the wording, not for the card. The card files hold real card text, so they are git-ignored like `corpus.json`.
