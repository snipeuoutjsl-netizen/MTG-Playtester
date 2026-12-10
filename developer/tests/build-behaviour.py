# Build developer/tests/behaviour-cards.json (git-ignored) for behaviour.js: every paper card and token from a Scryfall oracle-cards .jsonl.gz,
# without pictures and prices. Left out: joke sets, acorn cards and digital-only cards, because the sweep only judges cards with Comprehensive Rules.
#   python build-behaviour.py C:/path/oracle-cards.jsonl.gz behaviour-cards.json
import gzip, json, sys
src, out = sys.argv[1:3]
KEEP = ('name', 'layout', 'set_type', 'mana_cost', 'cmc', 'type_line', 'oracle_text', 'colors', 'color_identity', 'power', 'toughness', 'loyalty', 'defense', 'keywords', 'produced_mana', 'card_faces', 'legalities')
FACE = ('name', 'mana_cost', 'type_line', 'oracle_text', 'colors', 'power', 'toughness', 'loyalty', 'defense')
cards = []
with gzip.open(src, 'rt', encoding='utf-8') as f:
    for line in f:
        line = line.strip().rstrip(',')
        if not line or line in '[]': continue
        c = json.loads(line)
        if c.get('set_type') == 'funny' or c.get('security_stamp') == 'acorn' or ('paper' not in c.get('games', []) and c.get('legalities', {}).get('vintage', 'not_legal') == 'not_legal'): continue   # a Vintage card exists on paper even when the printing listed here is digital (Tundra)
        if c.get('layout') in ('art_series', 'planar', 'scheme', 'vanguard'): continue
        k = {x: c[x] for x in KEEP if x in c}
        if 'card_faces' in k: k['card_faces'] = [{x: fc[x] for x in FACE if x in fc} for fc in k['card_faces']]
        if 'legalities' in k: k['legalities'] = {f: v for f, v in k['legalities'].items() if f in ('standard', 'pioneer', 'modern', 'legacy', 'vintage', 'pauper', 'commander')}
        cards.append(k)
json.dump(cards, open(out, 'w', encoding='utf-8'), ensure_ascii=False)
print(len(cards), 'cards')
