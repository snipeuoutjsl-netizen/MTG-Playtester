# Build developer/tests/corpus.json from a Scryfall oracle-cards .jsonl.gz: real cards named in common.js NAMES + basics.
import gzip, json, re, sys
src, common, out = sys.argv[1:4]
names = set(json.loads(re.search(r'const NAMES=(\[.*?\]);', open(common, encoding='utf-8').read()).group(1)))
names |= {'Island','Swamp','Mountain','Forest','Plains'}
# every real card a test or a built-in puzzle creates by name (mk('Elvish Reclaimer'), newCard("Kaito, Bane of Nightmares"), a puzzle's
# deck list ...), not only the test deck's list. v0.99.116 also the phone checks, puzzle solutions and puzzle decks, and card lists
# written in one string ('Lava Spike,Lightning Bolt', "4 Steppe Lynx\n...").
import os
tdir = os.path.dirname(os.path.abspath(common)); sdir = os.path.join(tdir, '..', 'src')
scan = [os.path.join(tdir, f) for f in ('cr-rules.js', 'ui.js', 'mobile.js', 'puzzle-solutions.js')]
scan += [os.path.join(sdir, f) for f in sorted(os.listdir(sdir)) if 'puzzle' in f]
for tp in scan:
    if os.path.exists(tp):
        tsrc = open(tp, encoding="utf-8").read()
        for q in re.findall(r"'((?:[^'\\\n]|\\')*)'|\"([^\"\n]+)\"|`([^`\n]+)`", tsrc):
            for x in q:
                x = x.replace("\\'", "'").replace('’', "'").strip()
                for part in [x] + re.split(r'[,|]|\\n', x):
                    part = re.sub(r'^\d+x?\s+', '', part.strip())
                    if 2 < len(part) < 60 and part[0].isupper(): names.add(part)

byname = {}
def cnum(c):   # '82a' -> (82, 'a'): Unstable's same-name variants (Garbage Elemental 82a-82f) are told apart by collector number
    m = re.match(r'(\d+)(.*)', str(c.get('collector_number', '')))
    return (int(m.group(1)), m.group(2)) if m else (10**9, '')
with gzip.open(src, 'rt', encoding='utf-8') as f:
    for line in f:
        line = line.strip().rstrip(',')
        if not line or line in '[]': continue
        c = json.loads(line)
        n = c['name']
        if (n in names or any(x in names for x in n.split(' // '))) and c.get('layout') not in ('token','double_faced_token','emblem','art_series'):   # any face's name (Temple of Civilization is Ojer Taq's back face); tokens and emblems are not cards (the token tests bring their own)
            if n not in byname or cnum(c) < cnum(byname[n]): byname[n] = c   # several cards with one name: always the same one (the lowest collector number), whatever the file's order
cards = list(byname.values()); seen = set(byname)
faces = seen | {x for s in seen for x in s.split(' // ')}
missing = sorted(x for x in names if x not in faces)   # every test card is a real card: none is invented (most of these are button labels and test strings)
json.dump(cards, open(out, 'w', encoding='utf-8'))
print(len(cards), 'real cards written;', len(missing), 'quoted names that are not cards')
