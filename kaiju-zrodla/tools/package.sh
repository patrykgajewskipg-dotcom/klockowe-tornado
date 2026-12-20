#!/bin/bash
# Eksport Web + podział dużych plików (limit hostingu) + loader split.js
set -e
cd "$(dirname "$0")/.."
OUT=../kaiju_build
rm -rf $OUT; mkdir -p $OUT
/home/claude/godot/Godot_v4.7.1-stable_linux.x86_64 --headless --export-release "Web" $OUT/index.html 2>&1 | grep -iE "error" || true
cd $OUT
python3 - <<'P'
import os,time
SPL={}
for name in ['index.wasm','index.pck']:
    data=open(name,'rb').read(); n=max(1,(len(data)+24_000_000-1)//24_000_000)
    if n==1 and name=='index.pck': continue
    ext=name.split('.')[-1]
    for i in range(n):
        open(f'{ext}_part{i}.wasm','wb').write(data[i*len(data)//n:(i+1)*len(data)//n])
    os.remove(name); SPL[name]=n
t=open('../kaiju/tools/split.template.js').read()
t=t.replace('__BUILD__',time.strftime('%Y%m%d%H%M')).replace('__SPLIT__',str(SPL).replace("'",'"'))
open('split.js','w').write(t)
print('split',SPL)
P
ls -la
# linia powrotu do menu gier (przytrzymaj WIDOK + MENU)
sed -i 's#</body>#<script src="https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/wspolne/powrot.js" defer></script>\n</body>#' index.html
python3 - <<'PY'
s=open('index.html').read()
a="displayFailureNotice(missingMsg + missing.join('\\n'));"
assert a in s, 'brak missingMsg'
s=s.replace(a,"if (missing.some(m => /WebGL/i.test(m)) && window.__kjNoGL) { window.__kjNoGL(); } else "+a)
s=s.replace('<meta charset="utf-8">','<meta charset="utf-8">\n<script src="https://patrykgajewskipg-dotcom.github.io/klockowe-tornado/wspolne/ladowanie.js"></script>',1)
open('index.html','w').write(s)
PY
grep -c powrot.js index.html
