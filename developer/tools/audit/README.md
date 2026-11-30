# Audit and release helpers (from the Claude sessions)

These were used to build and check releases. Paths inside them assume the repo at `/home/claude/mtg-playtester`, Playwright from `@playwright/mcp`, and `/tmp/oracle-all.json` (a Scryfall "oracle cards" bulk file). Adjust paths before use.

- `rt.sh "<regex>"`: run `developer/tests/cr-rules.js` for matching test names (writes /tmp/run.txt; last line = pass count).
- `pr.sh probe.js`: evaluate a probe script in the test page (the `__d` object exposes engine functions; add names in `developer/tests/inject.py`).
- `addcorp.py "Card" ...`: add real cards from the oracle bulk file to `developer/tests/corpus.json` (tests use real cards only).
- `bump.py OLD NEW "<changelog entry js>" "<devnote>"`: bump APP_VERSION, CHANGELOG, package.json, sw.js, DEVNOTES.
- `sweep.js FROM TO`: casts/plays ~1,400 real cards, answers every window, reports crashes / stuck windows.
- `lifeaudit.js` + `lifecheck.py`: resolves every life-changing instant/sorcery and checks who gained / lost life.
