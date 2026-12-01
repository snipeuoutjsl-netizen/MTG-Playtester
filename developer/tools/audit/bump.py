# usage: bump.py OLD NEW 'entry js' 'devnote'
# v0.99.116 paths are found from this file (any checkout, any OS); files are read and written as UTF-8 with their line endings kept.
import sys, os, re
old,new,entry,note=sys.argv[1:5]
ROOT=os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','..'))
def rd(p): return open(os.path.join(ROOT,p),encoding='utf-8',newline='').read()
def wr(p,s): open(os.path.join(ROOT,p),'w',encoding='utf-8',newline='').write(s)
p='developer/src/21-version-changelog.js'; s=rd(p)
assert f"const APP_VERSION = '{old}';" in s
s=s.replace(f"const APP_VERSION = '{old}';",f"const APP_VERSION = '{new}';",1).replace("const CHANGELOG = [\n","const CHANGELOG = [\n"+entry+"\n",1); wr(p,s)
p='app/package.json'; s=rd(p); assert f'"version": "{old}"' in s; wr(p,s.replace(f'"version": "{old}"',f'"version": "{new}"',1))
p='developer/DEVNOTES.md'; s=rd(p).split('\n'); s.insert(1,"\n"+note); wr(p,'\n'.join(s))
p='app/sw.js'; s=rd(p); wr(p,re.sub(r'LOA_VERSION [\d.]+', 'LOA_VERSION '+new, s, count=1))
