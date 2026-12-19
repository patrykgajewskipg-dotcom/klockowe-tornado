import subprocess,re,sys
G='/home/claude/godot/Godot_v4.7.1-stable_linux.x86_64'
for it in range(80):
    out=subprocess.run([G,'--headless','--quit-after','2'],capture_output=True,text=True,timeout=120); out=out.stdout+out.stderr
    errs=re.findall(r'SCRIPT ERROR: (.*?)\n\s+at: GDScript::reload \(res://(.*?):(\d+)\)',out)
    if not errs:
        print('no parse errors'); print('\n'.join(l for l in out.splitlines() if 'ERROR' in l)[:3000]); break
    fixed=0; other=[]
    for msg,f,ln in errs:
        ln=int(ln)
        if 'Cannot infer the type' in msg:
            L=open(f).read().split('\n')
            L[ln-1]=re.sub(r'(var \w+) :=',r'\1 =',L[ln-1],count=1)
            open(f,'w').write('\n'.join(L)); fixed+=1
        else: other.append((msg,f,ln))
    if other:
        for o in other: print('OTHER',o)
        break
    print('iter',it,'fixed',fixed)
