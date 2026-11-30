# usage: bump.py OLD NEW 'entry js' 'devnote'
import sys
old,new,entry,note=sys.argv[1:5]
p='/home/claude/mtg-playtester/developer/src/21-version-changelog.js'; s=open(p).read()
assert f"const APP_VERSION = '{old}';" in s
s=s.replace(f"const APP_VERSION = '{old}';",f"const APP_VERSION = '{new}';",1).replace("const CHANGELOG = [\n","const CHANGELOG = [\n"+entry+"\n",1); open(p,'w').write(s)
p='/home/claude/mtg-playtester/app/package.json'; s=open(p).read(); assert f'"version": "{old}"' in s; open(p,'w').write(s.replace(f'"version": "{old}"',f'"version": "{new}"',1))
p='/home/claude/mtg-playtester/developer/DEVNOTES.md'; s=open(p).read().split('\n'); s.insert(1,"\n"+note); open(p,'w').write('\n'.join(s))

p='/home/claude/mtg-playtester/app/sw.js'; s=open(p).read(); import re as _re; open(p,'w').write(_re.sub(r'LOA_VERSION [\d.]+', 'LOA_VERSION '+new, s, 1))
