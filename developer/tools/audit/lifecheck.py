import json,re,collections
R=[]
for f in ['/tmp/lifeaudit-0.json','/tmp/lifeaudit-210.json','/tmp/lifeaudit-420.json','/tmp/lifeaudit-620.json']: R+=json.load(open(f))
bad=[];skip=collections.Counter();n=0
for r in R:
  if r.get('skip') or r.get('fatal'): skip[r.get('skip') or 'fatal']+=1; continue
  n+=1
  t=r['tx'].lower(); you=r['you']; opp=r['opp']; tg=r['tg']
  # strip reminder text
  t=re.sub(r'\([^)]*\)','',t)
  oppTarget = 'Opponent' in tg
  exp_you_gain = bool(re.search(r'\byou gain (\d+|x|life)',t))
  exp_you_lose = bool(re.search(r'\byou lose (\d+|x)|deals? \d+ damage to you\b|each player loses|deals? \d+ damage to each player',t))
  exp_opp_hit = bool(re.search(r'(target opponent|target player|each opponent|each player|that player|its controller)[^.]*?\bloses? (\d+|x|life)|deals? (\d+|x|damage)[^.]*?(any target|target player|target opponent|each opponent|each player|target creature or player)',t)) and (oppTarget or re.search(r'each opponent|each player',t))
  exp_opp_gain = bool(re.search(r'(target opponent|target player|each opponent|each player|its controller|that player|that creature\'s controller)[^.]*?\bgains? (\d+|x|life)',t))
  issues=[]
  if opp>0 and not exp_opp_gain: issues.append('opp GAINED')
  if you<0 and not exp_you_lose and not re.search(r'you lose|pay \d+ life|deals? (\d+|x) damage to (you|any target|each)|additional cost',t): issues.append('you LOST')
  if you>0 and not exp_you_gain and not re.search(r'gain',t): issues.append('you GAINED')
  if exp_opp_hit and opp>=0 and not re.search(r'\bif\b|\bunless\b|\bmay\b|for each|equal to',t): issues.append('opp NOT hit')
  if exp_you_gain and you<=0 and not re.search(r'\bif\b|\bunless\b|\bmay\b|for each|equal to|exiled|instead',t): issues.append('you NOT gained')
  if r.get('errs'): issues.append('ERR '+r['errs'][0][:60])
  if issues: bad.append((r['nm'],issues,you,opp,tg,r['tx'][:170].replace('\n',' / '),r.get('win','')))
print('checked',n,'skipped',dict(skip),'issues',len(bad))
c=collections.Counter(i for b in bad for i in b[1]); print(c)
for b in bad: print('-',b[0],b[1],'you',b[2],'opp',b[3],'tg',b[4],'|',b[5],'|W',b[6][:60])
