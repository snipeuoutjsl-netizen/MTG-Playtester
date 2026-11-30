import json,sys
o={}
for c in json.load(open('/tmp/oracle-all.json')):
    if c.get('layout') not in ('token','double_faced_token','emblem','art_series'): o.setdefault(c['name'],c)
p='/home/claude/mtg-playtester/developer/tests/corpus.json'; c=json.load(open(p)); have={x['name'] for x in c}
for n in sys.argv[1:]:
    if n in have: print('have',n); continue
    if n not in o: print('MISSING',n); continue
    c.append(o[n]); print('added',n)
json.dump(c,open(p,'w'))
