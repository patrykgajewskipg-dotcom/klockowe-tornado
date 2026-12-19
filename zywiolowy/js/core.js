{
const W=220,H=120,N=W*H,G=0.02,MAXP=6000;
const ZS=window.ZS={hooks:{tap:[],draw:[],step:[]},stats:{destroyed:0,placed:0},unlocked:new Set(),disabled:{}};
const bus={};function emit(t,d){(bus[t]||[]).forEach(f=>{try{f(d)}catch(e){console.error(e)}})}
let hold=false;const XT={},pend=[];
// materiały: c kolor, hp wytrzymałość, mass masa, st statyczny (teren), wr odporność na wiatr (próg siły tornada), snd dźwięk
const MAT=[null,
 {n:'skała',c:[74,62,54],hp:1e9,mass:9,st:1,wr:99},
 {n:'ziemia',c:[128,92,60],hp:5,mass:2,st:1,wr:99,snd:'stone'},
 {n:'trawa',c:[92,164,70],hp:4,mass:1.5,st:1,wr:99,snd:'stone'},
 {n:'asfalt',c:[78,80,88],hp:8,mass:2.4,st:1,wr:99,snd:'stone'},
 {n:'drewno',c:[190,136,80],hp:3,mass:1,wr:1.2,snd:'wood'},
 {n:'cegła',c:[186,88,64],hp:7,mass:2,wr:2.2,snd:'stone'},
 {n:'beton',c:[172,172,166],hp:12,mass:2.6,wr:3.2,snd:'stone'},
 {n:'metal',c:[124,148,172],hp:20,mass:3.2,wr:4.3,snd:'metal'},
 {n:'szkło',c:[178,226,248],hp:1.2,mass:.8,wr:.6,snd:'glass',a:150},
 {n:'liście',c:[74,154,72],hp:.8,mass:.25,wr:0,snd:'leaf'},
 {n:'pień',c:[112,78,50],hp:4,mass:1.2,wr:1.8,snd:'wood'},
 {n:'dachówka',c:[164,66,52],hp:2.5,mass:1.2,wr:1.1,snd:'stone'},
 {n:'lampa',c:[255,224,130],hp:1,mass:.5,wr:1,snd:'glass'},
 {n:'gruz',c:[120,90,62],hp:2,mass:2,wr:1.6,snd:'stone'},
 {n:'złoto',c:[238,192,64],hp:16,mass:3,wr:4,snd:'metal'},
 {n:'woda',c:[64,138,214],hp:.3,mass:1,wr:.9,snd:'leaf',a:205},
 {n:'śnieg',c:[238,244,252],hp:.4,mass:.3,wr:.3,snd:'leaf'}];
const CSS=MAT.map(m=>m?`rgb(${m.c})`:'');
const grid=new Uint8Array(N),dmg=new Float32Array(N),varn=new Uint8Array(N),plan=new Uint8Array(N),gTop=new Int16Array(W);
for(let i=0;i<N;i++)varn[i]=(Math.random()*256)|0;
let parts=[],torn=[],fx=[],structDirty=false,frame=0,paused=false,shake=0,rb=-1,sel=null,newS=2;
const ss=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)};
const solidAt=(fx,fy,ms=1)=>{const x=Math.floor(fx),y=Math.floor(fy);if(x<0||x>=W||y>=H)return true;if(y<0)return false;const m=grid[y*W+x];return m!==0&&!(m===16&&ms>1.15)};

// ---------- teren i gotowe budowle ----------
function terrain(){grid.fill(0);dmg.fill(0);
 for(let x=0;x<W;x++){const top=Math.round(95-9*ss(150,192,x)+(x>150?1.4*Math.sin(x*.31):0)-4*(1-ss(0,16,x)));const road=x>=68&&x<=94;
  for(let y=top;y<H;y++){let m=2;if(road){if(y===top)m=4}else if(y<top+2)m=3;if(y>=H-3-((x*7)%3===0?1:0))m=1;grid[y*W+x]=m}}}
const CH={r:12,w:5,g:9,t:11,b:6,c:7,m:8,l:10,p:11,y:13};
function rows(R){const h=R.length,w=R[0].length,c=new Uint8Array(w*h);R.forEach((r,y)=>{for(let x=0;x<w;x++)c[y*w+x]=CH[r[x]]||0});return{w,h,c}}
function proc(w,h,f){const c=new Uint8Array(w*h);for(let y=0;y<h;y++)for(let x=0;x<w;x++)c[y*w+x]=f(x,y)||0;return{w,h,c}}
const PF={
 houseWood:rows(["......rrr......","....rrrrrrr....","..rrrrrrrrrrr..","rrrrrrrrrrrrrrr",".wwwwwwwwwwwww.",".wwgggwwwgggww.",".wwgggwwwgggww.",".wwwwwwwwwwwww.",".wwwwwtttwwwww.",".wwwwwtttwwwww.",".wwwwwtttwwwww."]),
 houseBrick:rows([".......rrr.......",".....rrrrrrr.....","...rrrrrrrrrrr...",".rrrrrrrrrrrrrrr.","rrrrrrrrrrrrrrrrr",".bbbbbbbbbbbbbbb.",".bbgggbbbbbgggbb.",".bbgggbbbbbgggbb.",".bbbbbbbbbbbbbbb.",".bbbbbbbbbbbbbbb.",".bbgggbbtttbgggb.",".bbgggbbtttbgggb.",".bbbbbbbtttbbbbb.",".bbbbbbbtttbbbbb."]),
 block:proc(15,32,(x,y)=>{const fy=y%5;if(y>=28&&x>=6&&x<=8)return 8;if(x>0&&x<14&&fy!==0&&(fy===2||fy===3)&&(x%4===2||x%4===3))return 9;return 7}),
 tower:(()=>{const w=9,h=38,c=new Uint8Array(w*h),s=(x,y,m)=>{if(x>=0&&x<w&&y>=0&&y<h)c[y*w+x]=m};s(4,0,13);s(4,1,8);s(4,2,8);for(let x=0;x<w;x++){s(x,3,8);s(x,4,8)}
  for(let y=5;y<h;y++){s(0,y,8);s(8,y,8);const k=(y-5)%8;if(k===0)for(let x=0;x<w;x++)s(x,y,8);s(k,y,8);s(8-k,y,8)}return{w,h,c}})(),
 tree:proc(11,17,(x,y)=>{if(x===5&&y>=7)return 11;if(x===4&&y>=12)return 11;const dx=(x-5)/5.3,dy=(y-5)/5.2,d=dx*dx+dy*dy;if(d<1&&!(d>.72&&(x*73+y*151)%7<2))return 10}),
 lamp:rows([".mmmm",".m..y",".m...",".m...",".m...",".m...",".m...",".m...",".m...",".m...",".m...",".m...",".m...",".m...","mmm.."]),
 rocket:rows(["...r...","..rrr..","..mmm..",".mmmmm.",".mgggm.",".mgggm.",".mmmmm.",".mmmmm.",".mgggm.",".mmmmm.",".mmmmm.","rmmmmmr","rrmmmrr","rr.y.rr","...y...","..yyy.."]),
 fence:rows(["w...w...w...w","wwwwwwwwwwwww","w...w...w...w","wwwwwwwwwwwww"])};
function anyRow(x0,w,y){for(let x=x0;x<x0+w;x++){if(x<0||x>=W)continue;if(grid[y*W+x])return true}return false}
function landing(pf,cx,cy){const x0=Math.round(cx-pf.w/2);let y=Math.max(0,Math.min(H-1,Math.floor(cy)));while(y>0&&anyRow(x0,pf.w,y))y--;while(y<H&&!anyRow(x0,pf.w,y))y++;return{x0,y0:y-pf.h}}
function stamp(key,cx,cy,toPlan=true){const pf=PF[key],L=landing(pf,cx,cy);const fresh=[];
 for(let y=0;y<pf.h;y++)for(let x=0;x<pf.w;x++){const m=pf.c[y*pf.w+x];if(!m)continue;const X=L.x0+x,Y=L.y0+y;if(X<0||X>=W||Y<0||Y>=H)continue;const i=Y*W+X;if(!grid[i]){grid[i]=m;dmg[i]=0;fresh.push(i)}}
 const n=finishPlace(fresh,toPlan);if(n&&toPlan)emit('prefab',{key,x0:L.x0,y0:L.y0,w:pf.w,h:pf.h});return n}
function paint(wx,wy,m){const bx=Math.floor(wx/3)*3,by=Math.floor(wy/3)*3,fresh=[];
 for(let y=by;y<by+3;y++)for(let x=bx;x<bx+3;x++){if(x<0||x>=W||y<0||y>=H)continue;const i=y*W+x;if(!grid[i]){grid[i]=m;dmg[i]=0;fresh.push(i)}}
 const n=finishPlace(fresh,true);if(n){ZS.stats.placed+=n;emit('paint',{m})}return n}
function finishPlace(fresh,toPlan){if(!fresh.length)return 0;structCheck(false);
 if(toPlan){for(const i of fresh)if(grid[i])plan[i]=grid[i];savePlanSoon()}snd('place');return fresh.length}
function town(){terrain();updTop();[['houseWood',24],['tree',40],['houseBrick',56],['lamp',74],['lamp',90],['block',104],['tree',118],['houseWood',132],['tree',146],['fence',160],['tower',178],['tree',198],['tree',209]].forEach(([k,x])=>stamp(k,x,0,false));structCheck(true);plan.set(grid)}
function meadow(){terrain();updTop();plan.set(grid)}
function updTop(){for(let x=0;x<W;x++){let y=0;while(y<H-1&&!(grid[y*W+x]&&MAT[grid[y*W+x]].st))y++;gTop[x]=y}}

// ---------- fizyka konstrukcji ----------
const vis=new Uint8Array(N),q=new Int32Array(N);
function structCheck(silent){vis.fill(0);let h=0,t=0;
 for(let i=0;i<N;i++){const m=grid[i];if(m&&MAT[m].st){vis[i]=1;q[t++]=i}}
 while(h<t){const i=q[h++],x=i%W;let j;
  j=i-W;if(j>=0&&!vis[j]&&grid[j]&&grid[j]!==16){vis[j]=1;q[t++]=j}
  j=i+W;if(j<N&&!vis[j]&&grid[j]&&grid[j]!==16){vis[j]=1;q[t++]=j}
  if(x>0){j=i-1;if(!vis[j]&&grid[j]&&grid[j]!==16){vis[j]=1;q[t++]=j}}
  if(x<W-1){j=i+1;if(!vis[j]&&grid[j]&&grid[j]!==16){vis[j]=1;q[t++]=j}}}
 let fell=0;for(let i=0;i<N;i++){if(grid[i]&&grid[i]!==16&&!vis[i]){if(silent){grid[i]=0}else spawn(i,(Math.random()-.5)*.02,0);fell++}}
 structDirty=false;if(fell>25&&!silent)snd('fall',Math.min(1,fell/300));return fell}
function spawn(i,vx,vy){const m=grid[i];grid[i]=0;dmg[i]=0;if(!m)return;ZS.stats.destroyed++;
 if(parts.length>=MAXP){dust(i%W+.5,(i/W|0)+.5,1);return}
 parts.push({x:i%W+.5,y:(i/W|0)+.5,vx,vy,m,st:0,rest:0,ph:0,or:0,T:null,rr:Math.random(),imm:0,dead:false})}
function release(p){const T=p.T;p.st=0;p.T=null;p.imm=45;const dph=.12;
 p.vx=-Math.sin(p.ph)*p.or*dph*.55+(T&&!T.dead?T.vx:0)+Math.sign(Math.cos(p.ph))*(.25+Math.random()*.35)/Math.sqrt(MAT[p.m].mass);p.vy=-.12-Math.random()*.25}
function impact(p,v){const m=p.m;
 if((m===9||m===13)&&v>.25){p.dead=true;for(let k=0;k<3;k++)fx.push({k:'spark',x:p.x,y:p.y,vx:(Math.random()-.5)*.4,vy:-Math.random()*.4,l:30,c:CSS[m]});snd('glass',.6);return}
 if(v>.45){p.vx+=(Math.random()-.5)*v*.9;if(Math.random()<.15)dust(p.x,p.y,.6);if(MAT[m].snd)snd(MAT[m].snd,Math.min(1,v*.6))}}
function place(p){let x=Math.max(0,Math.min(W-1,Math.floor(p.x))),y=Math.min(H-1,Math.floor(p.y));p.dead=true;
 const hv=MAT[p.m].mass>1.15;for(let k=0;k<15&&y-k>=0;k++){const i=(y-k)*W+x;if(!grid[i]){grid[i]=MAT[p.m].st?14:p.m;dmg[i]=0;return}
  if(hv&&grid[i]===16){for(let u=1;u<40&&y-k-u>=0;u++){const j=(y-k-u)*W+x;if(!grid[j]){grid[j]=16;break}}grid[i]=MAT[p.m].st?14:p.m;dmg[i]=0;return}}}
function stepParts(){
 for(let k=parts.length-1;k>=0;k--){const p=parts[k],M=MAT[p.m];
  if(p.st===1){const T=p.T;if(!T||T.dead){release(p)}else{const s=T.s*T.grow,lift=s*.022/M.mass;
    if(lift<G*1.02)release(p);else{p.ph+=(.1+.025*s)/(1+p.or*.08);p.y-=Math.min(.7,(lift-G)*9)*(.5+p.rr);const r=T.r(p.y);p.or+=(r*(.45+.5*p.rr)-p.or)*.05;p.x=T.x+T.wob(p.y)+Math.cos(p.ph)*p.or;
     if(p.y<T.top+2||Math.random()<.0012*M.mass)release(p)}}}
  else{p.vy+=G;p.vx*=.995;p.vx+=(ZS.wind||0)*.004/M.mass;if(p.imm>0)p.imm--;{const cx=Math.floor(p.x),cy=Math.floor(p.y);if(cx>=0&&cx<W&&cy>=0&&cy<H&&grid[cy*W+cx]===16){p.vx*=.9;p.vy*=.8;if(M.mass<1.15)p.vy-=.03}}
   for(const T of torn){const s=T.s*T.grow;if(s<.2||p.y<T.top-4||p.y>T.bot+3)continue;const r=T.r(p.y),dx=p.x-(T.x+T.wob(p.y)),adx=Math.abs(dx);if(adx>r*2.2)continue;
    p.vx+=-Math.sign(dx)*.012*s/M.mass*(adx>r?r/adx:1);
    if(adx<r){const lift=s*.022/M.mass;if(lift>G*1.05&&p.imm===0){p.st=1;p.T=T;p.or=adx;p.ph=dx>0?0:Math.PI;p.rest=0;break}else p.vy-=Math.min(lift,G)*.8}}
   if(p.st===0){const sp=Math.max(Math.abs(p.vx),Math.abs(p.vy)),n=Math.min(8,Math.ceil(sp/.8)||1);
    for(let s=0;s<n&&!p.dead;s++){let nx=p.x+p.vx/n,ny=p.y+p.vy/n;
     if(solidAt(nx,p.y,M.mass)){p.vx*=-.3;nx=p.x}
     if(solidAt(nx,ny,M.mass)){if(p.vy>0)impact(p,p.vy);p.vy*=-.2;p.vx*=.75;ny=p.y}
     p.x=nx;p.y=ny}
    if(p.y>H+5||p.y<-200)p.dead=true;
    if(!p.dead){if(solidAt(p.x,p.y+.6,M.mass)&&Math.abs(p.vx)<.08&&Math.abs(p.vy)<.1){if(++p.rest>6)place(p)}else p.rest=0}}}
  if(p.dead){parts[k]=parts[parts.length-1];parts.pop()}}}

// ---------- tornado ----------
function mkT(x){const T={x,vx:(Math.random()<.5?-1:1)*.08,s:newS,grow:0,held:false,tx:x,dead:false,fade:false,ph:Math.random()*9,tint:[150,152,158],bot:90,hgt:40,top:50,
 r(y){const t=Math.max(0,Math.min(1,(this.bot-y)/this.hgt)),s=this.s*this.grow;return 2.4+s*1.3+(4+s*2.6)*Math.pow(t,1.3)},
 wob(y){const t=Math.max(0,Math.min(1,(this.bot-y)/this.hgt));return Math.sin(this.ph*1.7+y*.09)*(1+this.s*.5)*t}};return T}
function stepT(){
 for(const T of torn){T.ph+=.05;if(T.fade){T.grow-=.012;if(T.grow<=0)T.dead=true}else T.grow=Math.min(1,T.grow+.008);
  if(T.held){T.vx+=((T.tx-T.x)*.06-T.vx)*.3;T.vx=Math.max(-1.2,Math.min(1.2,T.vx))}else{T.vx+=(Math.random()-.5)*.012;T.vx*=.995;if(Math.abs(T.vx)>.22)T.vx*=.95}
  T.x+=T.vx;if(T.x<4){T.x=4;T.vx=Math.abs(T.vx)}if(T.x>W-5){T.x=W-5;T.vx=-Math.abs(T.vx)}
  const se=T.s*T.grow;T.bot=gTop[Math.round(T.x)];T.hgt=Math.min(T.bot-4,32+se*11);T.top=T.bot-T.hgt;if(se>.3)rip(T,se)}
 for(let a=0;a<torn.length;a++)for(let b=a+1;b<torn.length;b++){const A=torn[a],B=torn[b];if(A.dead||B.dead||A.fade||B.fade)continue;
  if(Math.abs(A.x-B.x)<(A.r(A.bot)+B.r(B.bot))*1.3){const [big,small]=A.s>=B.s?[A,B]:[B,A];big.s=Math.min(5,Math.max(big.s,small.s)+1);small.dead=true;if(sel===small)sel=big;for(const p of parts)if(p.T===small)p.T=big;toast('Tornada połączyły się w jedno!');updSub()}}
 torn=torn.filter(t=>!t.dead);if(sel&&sel.dead)sel=null}
function rip(T,se){const rT=T.r(T.top),x0=Math.max(0,Math.floor(T.x-rT-4)),x1=Math.min(W-1,Math.ceil(T.x+rT+4)),y0=Math.max(0,Math.floor(T.top)),y1=Math.min(H-1,T.bot+1);let hits=0,sm=0;
 for(let y=y0;y<=y1;y++){const r=T.r(y),cx=T.x+T.wob(y);for(let x=Math.max(x0,Math.floor(cx-r));x<=Math.min(x1,Math.ceil(cx+r));x++){const i=y*W+x,m=grid[i];if(!m)continue;const M=MAT[m];if(M.st)continue;
  if(!((x>0&&!grid[i-1])||(x<W-1&&!grid[i+1])||(y>0&&!grid[i-W])||(y<H-1&&!grid[i+W])))continue;
  const e=se*(1-.3*Math.abs(x+.5-cx)/r);if(e<=M.wr)continue;dmg[i]+=(e-M.wr)*.25*(.4+Math.random()*1.2);
  if(dmg[i]>=M.hp){spawn(i,(Math.random()-.5)*.5,-.2-Math.random()*.3);hits++;sm=m}}}
 if(hits){structDirty=true;if(MAT[sm].snd)snd(MAT[sm].snd,.45)}}

// ---------- narzędzia niszczenia ----------
function bomb(wx,wy,R=10,P=24){
 for(let y=Math.floor(wy-R);y<=wy+R;y++)for(let x=Math.floor(wx-R);x<=wx+R;x++){if(x<0||x>=W||y<0||y>=H)continue;const d=Math.hypot(x+.5-wx,y+.5-wy);if(d>R)continue;const i=y*W+x,m=grid[i];if(!m||m===1)continue;const M=MAT[m];if(M.st&&d>R*.5)continue;
  const f=P*(1-d/R);dmg[i]+=f;if(dmg[i]>=M.hp*(M.st?.5:1)){const ux=(x+.5-wx)/(d||1),uy=(y+.5-wy)/(d||1),sp=f*.11/Math.sqrt(M.mass);spawn(i,ux*sp,uy*sp-.25)}}
 for(const p of parts){if(p.st)continue;const dx=p.x-wx,dy=p.y-wy,d=Math.hypot(dx,dy);if(d<R*2&&d>0){const f=(1-d/(R*2))*1.2;p.vx+=dx/d*f;p.vy+=dy/d*f-.2}}
 fx.push({k:'ring',x:wx,y:wy,l:24});fx.push({k:'flash',x:wx,y:wy,l:10});for(let k=0;k<10;k++)dust(wx+(Math.random()-.5)*8,wy+(Math.random()-.5)*6,1.4);
 updTop();structDirty=true;shake=S.quiet?2:7;snd('boom');emit('bomb',{x:wx,y:wy})}
function hammer(wx,wy){let hit=0,lm=0;
 for(let y=Math.floor(wy-3);y<=wy+3;y++)for(let x=Math.floor(wx-3);x<=wx+3;x++){if(x<0||x>=W||y<0||y>=H)continue;const d=Math.hypot(x+.5-wx,y+.5-wy);if(d>2.6)continue;const i=y*W+x,m=grid[i];if(!m||MAT[m].st)continue;
  dmg[i]+=1.1*(1-d/3.2)+.25;if(dmg[i]>=MAT[m].hp){spawn(i,(x+.5-wx)*.08,-.15-Math.random()*.15);hit++;lm=m}}
 if(hit){structDirty=true;snd(MAT[lm].snd,.7)}}
function dust(x,y,s){if(fx.length<400)fx.push({k:'dust',x,y,vx:(Math.random()-.5)*.15,vy:-.05-Math.random()*.08,l:50+Math.random()*30,s})}
function rebuildStep(){const nx=Math.min(W,rb+6);for(let x=rb;x<nx;x++)for(let y=0;y<H;y++){const i=y*W+x;grid[i]=plan[i];dmg[i]=0}
 parts=parts.filter(p=>p.st===1||p.x<rb||p.x>=nx);if(Math.random()<.6)fx.push({k:'spark',x:nx,y:gTop[Math.min(W-1,nx)]-Math.random()*30,vx:0,vy:-.2,l:30,c:'#fff6c8'});
 rb=nx;if(rb>=W){rb=-1;updTop();structCheck(false)}}

// ---------- dźwięk (syntezowany, łagodny) ----------
const S={ctx:null,vol:.6,quiet:false,mute:false,last:{}};
try{const s=JSON.parse(localStorage.getItem('zs-settings')||'{}');if(typeof s.vol==='number')S.vol=s.vol;S.quiet=!!s.quiet;S.mute=!!s.mute}catch(e){}
function saveSettings(){try{localStorage.setItem('zs-settings',JSON.stringify({vol:S.vol,quiet:S.quiet,mute:S.mute}))}catch(e){}}
function audioInit(){if(S.ctx){if(S.ctx.state==='suspended')S.ctx.resume();return}
 try{const C=window.AudioContext||window.webkitAudioContext,c=new C();S.ctx=c;S.master=c.createGain();const comp=c.createDynamicsCompressor();S.master.connect(comp);comp.connect(c.destination);S.fx=c.createGain();S.fx.connect(S.master);S.ls=c.createGain();S.ls.connect(S.master);
  S.nb=c.createBuffer(1,c.sampleRate,c.sampleRate);const d=S.nb.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;
  const src=c.createBufferSource();src.buffer=S.nb;src.loop=true;S.wf=c.createBiquadFilter();S.wf.type='lowpass';S.wf.frequency.value=300;S.wg=c.createGain();S.wg.gain.value=0;src.connect(S.wf);S.wf.connect(S.wg);S.wg.connect(S.fx);src.start();applyVol()}catch(e){S.ctx=null}}
function applyVol(){if(!S.ctx)return;const t=S.ctx.currentTime;S.master.gain.setTargetAtTime(S.mute?0:S.vol*.8,t,.05);S.fx.gain.setTargetAtTime((S.fxVol??.8)*((S.duckN||0)>0?.08:1),t,.12);S.ls.gain.setTargetAtTime(S.lsVol??.9,t,.05)}
function route(g,dst,pan){let n=g;if(pan&&S.ctx.createStereoPanner){const p=S.ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));g.connect(p);n=p}n.connect(dst||S.fx)}
function env(g,t,a,pk,dc){g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(Math.max(.0002,pk),t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+dc)}
function noise(t,type,f,Q,pk,a,dc,dst,pan){const c=S.ctx,s=c.createBufferSource();s.buffer=S.nb;const fl=c.createBiquadFilter();fl.type=type;fl.frequency.value=f;fl.Q.value=Q;const g=c.createGain();env(g,t,a,pk,dc);s.connect(fl);fl.connect(g);route(g,dst,pan);s.start(t,Math.random()*.5);s.stop(t+a+dc+.05)}
function tone(t,f,pk,a,dc,type='sine',f2,dst,pan){const c=S.ctx,o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f,t);if(f2)o.frequency.exponentialRampToValueAtTime(f2,t+a+dc);const g=c.createGain();env(g,t,a,pk,dc);o.connect(g);route(g,dst,pan);o.start(t);o.stop(t+a+dc+.05)}
const LIM={tick:.1,wood:.07,stone:.08,metal:.15,glass:.09,leaf:.12,place:.05,boom:.3,chime:.5,fall:.25};
function snd(k,int=1){if(!S.ctx||S.mute||paused||!k)return;const t=S.ctx.currentTime;if(t-(S.last[k]||0)<(LIM[k]||.08))return;S.last[k]=t;const q=S.quiet?.5:1;
 switch(k){case'wood':noise(t,'bandpass',700+Math.random()*500,2.5,.22*int*q,.003,.12);break;
  case'stone':noise(t,'lowpass',380,1,.26*int*q,.004,.16);tone(t,95,.1*int*q,.004,.12);break;
  case'metal':tone(t,330,.06*int*q,.003,.45);tone(t,870,.03*int*q,.003,.35);break;
  case'glass':for(let j=0;j<3;j++)tone(t+j*.035,2300+Math.random()*1800,.028*int*q,.002,.2);break;
  case'leaf':noise(t,'highpass',2500,.7,.05*int*q,.01,.1);break;
  case'place':tone(t,560,.1*q,.004,.07,'triangle',400);break;
  case'boom':if(S.quiet)noise(t,'lowpass',160,.7,.16,.12,.6);else{noise(t,'lowpass',200,.8,.42,.01,.9);tone(t,60,.28,.01,.7,'sine',32)}break;
  case'chime':[523,659,784,1047].forEach((f,j)=>tone(t+j*.09,f,.07*q,.01,.35,'triangle'));break;
  case'tick':tone(t,900,.04*q,.002,.05,'triangle');break;
  case'fall':noise(t,'lowpass',300,.7,.2*int*q,.03,.45);break}}
function windUpd(){if(!S.ctx)return;let tot=0,mx=0;for(const T of torn){const s=T.s*T.grow;tot+=s;mx=Math.max(mx,s)}
 const g=paused||hold||S.mute?0:Math.min(.22,tot*.045)*(S.quiet?.4:1);S.wg.gain.setTargetAtTime(g,S.ctx.currentTime,.3);S.wf.frequency.setTargetAtTime(220+mx*110,S.ctx.currentTime,.3)}

// ---------- zapis planu ----------
let saveT=0;function savePlanSoon(){if(ZS.saveOn===false)return;clearTimeout(saveT);saveT=setTimeout(()=>{try{let s='';for(let i=0;i<N;i+=4096)s+=String.fromCharCode.apply(null,plan.subarray(i,i+4096));localStorage.setItem('zs-plan',btoa(s))}catch(e){}},800)}
function loadPlan(){try{const s=localStorage.getItem('zs-plan');if(!s)return false;const b=atob(s);if(b.length!==N)return false;for(let i=0;i<N;i++)plan[i]=b.charCodeAt(i);grid.set(plan);dmg.fill(0);updTop();structCheck(true);return true}catch(e){return false}}

// ---------- rysowanie ----------
const $=s=>document.querySelector(s),cv=$('#c'),ctx=cv.getContext('2d'),off=document.createElement('canvas');off.width=W;off.height=H;const octx=off.getContext('2d'),img=octx.createImageData(W,H),pix=img.data;
let sc=1,ox=0,oy=0,dpr=1;
function resize(){dpr=Math.min(2,window.devicePixelRatio||1);const r=cv.getBoundingClientRect();cv.width=Math.max(1,Math.round(r.width*dpr));cv.height=Math.max(1,Math.round(r.height*dpr));sc=Math.min(cv.width/W,cv.height/H);ox=(cv.width-W*sc)/2;oy=cv.height-H*sc}
function shade(m,x,y,v){let f=.93+v/255*.1;
 switch(m){case 6:{const b=(x+(y&1))>>1;f=.86+((b*37+y*13)%5)*.045;break}case 5:if(y%3===0)f*=.86;break;case 8:f*=(x&1)?1.06:.94;break;case 10:f=.78+v/255*.32;break;
  case 3:f*=(y===gTop[x])?1.08:.95;break;case 2:if(v>244)f=.75;break;case 12:f*=(y&1)?.9:1.04;break;case 14:f=.8+v/255*.3;break;case 15:f*=((x+y)&1)?1.08:.94;break;case 16:f=.9+.1*Math.sin(x*.7+frame*.08+y);break;case 17:f=.96+v/255*.05;break}return f}
function renderGrid(){for(let y=0;y<H;y++)for(let x=0;x<W;x++){const i=y*W+x,m=grid[i],o=i*4;if(!m){pix[o+3]=0;continue}const M=MAT[m];let f=shade(m,x,y,varn[i]);if(dmg[i]>0)f*=1-.4*Math.min(1,dmg[i]/M.hp);pix[o]=M.c[0]*f;pix[o+1]=M.c[1]*f;pix[o+2]=M.c[2]*f;pix[o+3]=M.a||255}octx.putImageData(img,0,0)}
const lerp=(a,b,t)=>a+(b-a)*t,mix=(A,B,t)=>`rgb(${A.map((v,i)=>Math.round(lerp(v,B[i],t)))})`;
const clouds=[[20,18,1.2],[70,10,.9],[120,22,1.4],[170,12,1],[205,26,.8]];
function draw(){renderGrid();const cw=cv.width,ch=cv.height;let storm=0;for(const T of torn)storm+=T.s*T.grow;storm=Math.min(1,storm/7);
 ctx.setTransform(1,0,0,1,0,0);const g=ctx.createLinearGradient(0,0,0,ch);g.addColorStop(0,mix([110,188,238],[64,76,92],storm));g.addColorStop(1,mix([210,236,248],[136,146,156],storm));ctx.fillStyle=g;ctx.fillRect(0,0,cw,ch);
 if(shake>0){ctx.translate((Math.random()-.5)*shake*dpr,(Math.random()-.5)*shake*dpr);shake*=.85;if(shake<.3)shake=0}
 const X=x=>ox+x*sc,Y=y=>oy+y*sc;
 ctx.globalAlpha=1-storm*.8;ctx.fillStyle='#fff3c4';ctx.beginPath();ctx.arc(X(186),Y(22),sc*7,0,7);ctx.fill();ctx.globalAlpha=1;
 ctx.fillStyle=mix([255,255,255],[150,156,166],storm);for(const c of clouds){const cx=((c[0]+frame*.01*c[2])%(W+40))-20;for(let k=0;k<4;k++){ctx.beginPath();ctx.arc(X(cx+k*4*c[2]),Y(c[1]-(k%2)*2),sc*4*c[2],0,7);ctx.fill()}}
 ctx.fillStyle=mix([150,196,170],[96,110,112],storm);ctx.beginPath();ctx.moveTo(0,ch);for(let x=-10;x<=W+10;x+=4)ctx.lineTo(X(x),Y(78+6*Math.sin(x*.045)+3*Math.sin(x*.13)));ctx.lineTo(cw,ch);ctx.fill();
 ctx.fillStyle=CSS[2];if(ox>0){ctx.fillRect(0,Y(gTop[0]),ox+1,ch);ctx.fillRect(X(W)-1,Y(gTop[W-1]),ox+2,ch)}
 ctx.imageSmoothingEnabled=false;ctx.drawImage(off,ox,oy,W*sc,H*sc);
 for(const T of torn)T._n=[0,0,0,0];
 const dp=(p,s)=>{ctx.fillStyle=CSS[p.m];ctx.fillRect(X(p.x)-s/2,Y(p.y)-s/2,s,s)};
 for(const p of parts)if(p.st===1&&Math.sin(p.ph)<0){dp(p,sc*.8);const n=p.T._n;if(n){const c=MAT[p.m].c;n[0]+=c[0];n[1]+=c[1];n[2]+=c[2];n[3]++}}
 for(const T of torn)drawT(T,X,Y);
 for(const p of parts)if(p.st===0||Math.sin(p.ph)>=0)dp(p,p.st?sc*1.15:sc);
 for(const T of torn){if(T._n[3]>5){const k=Math.min(.6,T._n[3]/150);T.tint=[0,1,2].map(j=>Math.round(lerp(150,T._n[j]/T._n[3],k)))}else T.tint=T.tint.map(v=>Math.round(lerp(v,152,.02)))}
 for(const T of torn)if(T.rb){const h=((frame*3+T.ph*20)%360)/60,k=n=>{const q=(n+h)%6;return Math.round(255*(1-Math.max(0,Math.min(q,4-q,1))*.75))};T.tint=[k(5),k(3),k(1)]}
 for(const f of fx){const a=Math.max(0,f.l/60);if(f.k==='dust'){ctx.fillStyle=`rgba(170,150,125,${Math.min(.45,a*.5)})`;ctx.beginPath();ctx.arc(X(f.x),Y(f.y),sc*f.s*(2.6-a),0,7);ctx.fill()}
  else if(f.k==='spark'){ctx.fillStyle=f.c;ctx.globalAlpha=Math.min(1,f.l/15);ctx.fillRect(X(f.x),Y(f.y),sc*.7,sc*.7);ctx.globalAlpha=1}
  else if(f.k==='ring'){ctx.strokeStyle=`rgba(255,245,220,${f.l/24})`;ctx.lineWidth=sc;ctx.beginPath();ctx.arc(X(f.x),Y(f.y),sc*(26-f.l)*.9,0,7);ctx.stroke()}
  else if(f.k==='flash'){ctx.fillStyle=`rgba(255,236,180,${f.l/14})`;ctx.beginPath();ctx.arc(X(f.x),Y(f.y),sc*8,0,7);ctx.fill()}}
 if(rb>=0){ctx.fillStyle='rgba(255,246,200,.35)';ctx.fillRect(X(rb)-sc*2,0,sc*4,ch)}
 for(const b of pend){ctx.fillStyle='#1d232b';ctx.beginPath();ctx.arc(X(b.x),Y(b.y),sc*1.8,0,7);ctx.fill();ctx.fillStyle=(b.t>>2)&1?'#ff5a3c':'#ffc83d';ctx.beginPath();ctx.arc(X(b.x+1.2),Y(b.y-1.8),sc*.8,0,7);ctx.fill()}
 for(const h of ZS.hooks.draw)h(ctx,X,Y,sc,dpr);
 if(tool==='prefab'&&(act.over||usePad)){const pf=PF[curPf],L=landing(pf,act.wx,act.wy);ctx.globalAlpha=.4;for(let y=0;y<pf.h;y++)for(let x=0;x<pf.w;x++){const m=pf.c[y*pf.w+x];if(m){ctx.fillStyle=CSS[m];ctx.fillRect(X(L.x0+x),Y(L.y0+y),sc,sc)}}ctx.globalAlpha=1}
 if(tool==='build'&&(act.over||usePad)){ctx.strokeStyle='rgba(255,255,255,.8)';ctx.lineWidth=Math.max(1,dpr);ctx.strokeRect(X(Math.floor(act.wx/3)*3),Y(Math.floor(act.wy/3)*3),sc*3,sc*3)}
 if(usePad){ctx.strokeStyle='#ffc83d';ctx.lineWidth=3*dpr;ctx.beginPath();ctx.arc(X(act.wx),Y(act.wy),sc*2.2+6*dpr,0,7);ctx.stroke();ctx.fillStyle='#ffc83d';ctx.beginPath();ctx.arc(X(act.wx),Y(act.wy),2.5*dpr,0,7);ctx.fill()}}
function drawT(T,X,Y){const se=T.s*T.grow;if(se<.05)return;const [r,g,b]=T.tint,al=Math.min(1,T.grow*1.4);
 ctx.beginPath();for(let y=T.bot;y>=T.top;y-=2)ctx.lineTo(X(T.x+T.wob(y)-T.r(y)),Y(y));for(let y=T.top;y<=T.bot;y+=2)ctx.lineTo(X(T.x+T.wob(y)+T.r(y)),Y(y));ctx.closePath();
 const gr=ctx.createLinearGradient(0,Y(T.top),0,Y(T.bot));gr.addColorStop(0,`rgba(${r},${g},${b},${.32*al})`);gr.addColorStop(1,`rgba(${r},${g},${b},${.12*al})`);ctx.fillStyle=gr;ctx.fill();
 ctx.lineWidth=Math.max(1,sc*.9);for(let y=T.bot;y>T.top;y-=1.6){const t=(T.bot-y)/T.hgt,rr=T.r(y),cx=T.x+T.wob(y),st=(T.ph*3+y*.35)%(Math.PI*2);
  ctx.strokeStyle=`rgba(${Math.min(255,r+40)},${Math.min(255,g+40)},${Math.min(255,b+40)},${(.12+.2*t)*al})`;ctx.beginPath();ctx.ellipse(X(cx),Y(y),rr*sc,Math.max(1,rr*sc*.2),0,st,st+Math.PI*1.1);ctx.stroke()}
 ctx.fillStyle=`rgba(160,140,115,${.25*al})`;for(let k=0;k<5;k++){const a=T.ph*2+k*1.3;ctx.beginPath();ctx.arc(X(T.x+Math.cos(a)*T.r(T.bot)*1.6),Y(T.bot-1-Math.abs(Math.sin(a))*2),sc*(2+se*.5),0,7);ctx.fill()}
 if(T===sel&&tool==='tornado'){ctx.fillStyle='#ffc83d';for(let k=0;k<T.s;k++){ctx.beginPath();ctx.arc(X(T.x+(k-(T.s-1)/2)*3),Y(T.top-4),sc*1.1,0,7);ctx.fill()}}}

// ---------- interfejs ----------
const ICON={build:'<path d="M5 18h10v9H5zM17 18h10v9H17zM11 7h10v9H11z"/>',prefab:'<path d="M5 15 16 5l11 10"/><path d="M8 13v14h16V13"/><path d="M14 27v-7h4v7"/>',
 hammer:'<path d="M14 12 25 27"/><path d="M7 9l6-5 7 6-6 5z"/>',bomb:'<circle cx="14" cy="19" r="8"/><path d="M19 13l3-3"/><path d="M23 9c1-2 3-3 5-2"/>',
 tornado:'<path d="M4 6h24M7 11h18M10 16h12M12 21h8M14 26h4"/>',minus:'<path d="M8 16h16"/>',plus:'<path d="M8 16h16M16 8v16"/>',stop:'<path d="M9 9l14 14M23 9 9 23"/>'};
const svg=k=>`<svg viewBox="0 0 32 32" aria-hidden="true">${ICON[k]}</svg>`;
const TOOLS=[['build','Klocki'],['prefab','Domy'],['hammer','Młot'],['bomb','Bomba'],['tornado','Tornado']];
const MATS=[[5,'Drewno'],[6,'Cegła'],[7,'Beton'],[8,'Metal'],[9,'Szkło']];
const PFS=[['houseWood','Domek'],['houseBrick','Dom'],['block','Blok'],['tower','Wieża'],['tree','Drzewo'],['lamp','Latarnia'],['fence','Płot']];
let tool='build',curMat=5,curPf='houseWood';
function thumb(w,h,f){const c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d'),d=x.createImageData(w,h);for(let y=0;y<h;y++)for(let i=0;i<w;i++){const m=f(i,y),o=(y*w+i)*4;if(!m)continue;const M=MAT[m],s=shade(m,i,y,140);d.data[o]=M.c[0]*s;d.data[o+1]=M.c[1]*s;d.data[o+2]=M.c[2]*s;d.data[o+3]=255}x.putImageData(d,0,0);return c}
function btn(html,label,on,fn){const b=document.createElement('button');b.className='t'+(on?' on':'');b.innerHTML=html;b.append(label);b.addEventListener('click',()=>{audioInit();fn()});return b}
function updMain(){const r=$('#main');r.innerHTML='';TOOLS.filter(([id])=>!ZS.disabled[id]).forEach(([id,l])=>r.append(btn(svg(id),l,tool===id,()=>setTool(id))))}
function updSub(){const r=$('#sub');r.innerHTML='';
 if(tool==='build')MATS.forEach(([m,l])=>{const b=btn('',l,curMat===m,()=>{curMat=m;updSub()});b.prepend(thumb(6,6,()=>m));r.append(b)});
 else if(tool==='prefab')PFS.forEach(([k,l])=>{const pf=PF[k],b=btn('',l,curPf===k,()=>{curPf=k;updSub()});b.prepend(thumb(pf.w,pf.h,(x,y)=>pf.c[y*pf.w+x]));r.append(b)});
 else if(tool==='tornado'){const s=sel?sel.s:newS;r.append(btn(svg('minus'),'Słabsze',false,()=>strength(-1)));const d=document.createElement('div');d.className='dots';d.setAttribute('aria-label','Siła '+s+' z 5');for(let k=1;k<=5;k++){const i=document.createElement('i');if(k<=s)i.className='f';d.append(i)}r.append(d);
  r.append(btn(svg('plus'),'Silniejsze',false,()=>strength(1)));r.append(btn(svg('stop'),'Zatrzymaj',false,()=>{for(const T of torn)T.fade=true;sel=null;updSub()}));
  const h=document.createElement('span');h.className='hint';h.textContent=torn.length?'Przeciągnij tornado, aby je przesunąć':'Dotknij świata, aby zrobić tornado';r.append(h)}
 else if(XT[tool]&&XT[tool].sub)XT[tool].sub(r,btn);
 else{const h=document.createElement('span');h.className='hint';h.textContent=tool==='hammer'?'Przytrzymaj i przesuwaj, aby kruszyć':'Dotknij, aby wysadzić';r.append(h)}}
function setTool(id){tool=id;updMain();updSub();toast(TOOLS.find(t=>t[0]===id)[1])}
function strength(d){if(sel)sel.s=Math.max(1,Math.min(5,sel.s+d));newS=Math.max(1,Math.min(5,(sel?sel.s:newS+d)));updSub();emit('strength',{s:sel?sel.s:newS})}
let toastT=0;function toast(t){const e=$('#toast');e.textContent=t;e.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>e.classList.remove('show'),1600)}

// ---------- wejście: mysz, dotyk, pad ----------
const act={down:false,wx:110,wy:60,over:false,lx:0,ly:0};let usePad=false;
function toWorld(e){const r=cv.getBoundingClientRect();act.wx=((e.clientX-r.left)*dpr-ox)/sc;act.wy=((e.clientY-r.top)*dpr-oy)/sc}
function onDown(){act.down=true;act.lx=act.wx;act.ly=act.wy;const x=act.wx,y=act.wy;if(rb>=0)return;
 if(XT[tool]){if(XT[tool].down)XT[tool].down(x,y);return}if(tool==='build')paint(x,y,curMat);else if(tool==='prefab')stamp(curPf,x,y);else if(tool==='bomb'){if(y<gTop[Math.max(0,Math.min(W-1,Math.round(x)))]+4&&pend.length<6){pend.push({x,y,t:45});snd('tick')}}
 else if(tool==='tornado'){let best=null,bd=1e9;for(const T of torn){if(T.fade)continue;const d=Math.abs(x-T.x);if(d<T.r(y)+5&&y>T.top-6&&y<T.bot+6&&d<bd){best=T;bd=d}}
  if(!best&&torn.filter(t=>!t.fade).length>=4){for(const T of torn){const d=Math.abs(x-T.x);if(!T.fade&&d<bd){best=T;bd=d}}}
  if(!best){best=mkT(Math.max(4,Math.min(W-5,x)));best.rb=ZS.unlocked.has('rainbow');torn.push(best);emit('tornado',{s:best.s})}sel=best;best.held=true;best.tx=x;updSub()}}
function onDrag(){const x=act.wx,y=act.wy;if(XT[tool]){if(XT[tool].drag)XT[tool].drag(x,y);act.lx=x;act.ly=y;return}if(tool==='build'){const d=Math.hypot(x-act.lx,y-act.ly),n=Math.ceil(d/1.5);for(let k=1;k<=n;k++)paint(act.lx+(x-act.lx)*k/n,act.ly+(y-act.ly)*k/n,curMat)}
 else if(tool==='tornado'&&sel)sel.tx=x;act.lx=x;act.ly=y}
function onUp(){act.down=false;for(const T of torn)T.held=false}
cv.addEventListener('pointerdown',e=>{audioInit();usePad=false;try{cv.setPointerCapture(e.pointerId)}catch(_){}toWorld(e);act.over=true;if(!paused&&!hold&&!ZS.hooks.tap.some(h=>h(act.wx,act.wy)))onDown()});
cv.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')usePad=false;toWorld(e);act.over=true;if(act.down&&!paused)onDrag()});
cv.addEventListener('pointerup',onUp);cv.addEventListener('pointercancel',onUp);cv.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')act.over=false});
const prev=[];
function pollPad(){const pads=navigator.getGamepads?navigator.getGamepads():[];let gp=null;for(const p of pads)if(p&&p.connected){gp=p;break}if(!gp)return;
 const B=i=>!!(gp.buttons[i]&&gp.buttons[i].pressed),E=i=>B(i)&&!prev[i];
 if(paused||hold){const root=paused?'#menu':(ZS.overlay||'#menu');const els=[...document.querySelectorAll(root+' button,'+root+' input')].filter(e=>e.offsetParent!==null&&e.type!=='text');let k=els.indexOf(document.activeElement);
  if(E(13)||E(12)){k=k<0?0:(k+(E(13)?1:-1)+els.length)%els.length;els[k].focus()}
  if(document.activeElement&&document.activeElement.type==='range'&&(E(14)||E(15))){const r=document.activeElement;r.value=+r.value+(E(15)?5:-5);r.dispatchEvent(new Event('input'))}
  if(E(0)&&document.activeElement&&document.activeElement.tagName==='BUTTON')document.activeElement.click();if(E(1)){if(paused)setPause(false);else if(ZS.closeOverlay)ZS.closeOverlay()}}
 else{let lx=gp.axes[0]||0,ly=gp.axes[1]||0;const mg=Math.hypot(lx,ly);if(mg>.2){usePad=true;act.wx=Math.max(0,Math.min(W-1,act.wx+lx*1.4*mg));act.wy=Math.max(0,Math.min(H-1,act.wy+ly*1.4*mg));if(act.down)onDrag()}
  if(E(0)){usePad=true;audioInit();if(!ZS.hooks.tap.some(h=>h(act.wx,act.wy)))onDown()}if(E(13)&&ZS.onPadDown)ZS.onPadDown();if(!B(0)&&prev[0])onUp();
  if(E(4)||E(5)){const TT=TOOLS.filter(t=>!ZS.disabled[t[0]]);const i=TT.findIndex(t=>t[0]===tool);setTool(TT[(i+(E(5)?1:-1)+TT.length)%TT.length][0])}
  if(E(14)||E(15)){const d=E(15)?1:-1;if(tool==='build'){const i=MATS.findIndex(m=>m[0]===curMat);curMat=MATS[(i+d+MATS.length)%MATS.length][0];toast(MATS.find(m=>m[0]===curMat)[1])}else if(tool==='prefab'){const i=PFS.findIndex(p=>p[0]===curPf);curPf=PFS[(i+d+PFS.length)%PFS.length][0];toast(PFS.find(p=>p[0]===curPf)[1])}updSub()}
  if(E(12))startRebuild();if(E(2))strength(-1);if(E(3))strength(1);if(E(1))setPause(true)}
 gp.buttons.forEach((b,i)=>prev[i]=b.pressed)}
function startRebuild(){if(rb<0){rb=0;snd('chime');emit('rebuild')}}
function setPause(v){paused=v;$('#menu').classList.toggle('open',v);if(v){syncMenu();$('#mPlay').focus()}windUpd()}
function syncMenu(){$('#mVol').value=Math.round(S.vol*100);$('#mQuiet').setAttribute('aria-pressed',S.quiet);$('#mMute').setAttribute('aria-pressed',S.mute)}
$('#bRebuild').addEventListener('click',()=>{audioInit();startRebuild()});$('#bPause').addEventListener('click',()=>setPause(true));$('#mPlay').addEventListener('click',()=>setPause(false));
$('#mVol').addEventListener('input',e=>{S.vol=e.target.value/100;applyVol();saveSettings()});
$('#mQuiet').addEventListener('click',()=>{S.quiet=!S.quiet;syncMenu();saveSettings()});$('#mMute').addEventListener('click',()=>{S.mute=!S.mute;applyVol();syncMenu();saveSettings()});
$('#mSave').addEventListener('click',()=>{plan.set(grid);savePlanSoon();toast('Zapamiętane')});
function twoTap(id,label,fn){const b=$(id);let armed=0;b.addEventListener('click',()=>{if(!armed){armed=setTimeout(()=>{armed=0;b.textContent=label},2500);b.textContent='Dotknij jeszcze raz';return}clearTimeout(armed);armed=0;b.textContent=label;parts=[];torn=[];sel=null;fn();savePlanSoon();setPause(false)})}
twoTap('#mTown','Nowe miasteczko',town);twoTap('#mEmpty','Pusta łąka',meadow);
$('#mFull').addEventListener('click',()=>{try{const p=document.documentElement.requestFullscreen&&document.documentElement.requestFullscreen();if(p&&p.catch)p.catch(()=>toast('Pełny ekran niedostępny'))}catch(e){toast('Pełny ekran niedostępny')}});
document.addEventListener('keydown',e=>{if(e.code==='Space'||e.code==='Escape'){e.preventDefault();setPause(!paused)}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!paused)setPause(true)});
try{new ResizeObserver(resize).observe(cv)}catch(e){window.addEventListener('resize',resize)}

// ---------- pętla ----------
function step(){frame++;if(act.down&&tool==='hammer')hammer(act.wx,act.wy);if(act.down&&XT[tool]&&XT[tool].hold)XT[tool].hold(act.wx,act.wy);
 for(let k=pend.length-1;k>=0;k--){const b=pend[k];if(--b.t<=0){pend.splice(k,1);bomb(b.x,b.y)}else if(b.t%15===0)snd('tick')}stepT();stepParts();if(structDirty&&frame%4===0)structCheck(false);if(rb>=0)rebuildStep();
 for(let k=fx.length-1;k>=0;k--){const f=fx[k];f.l--;if(f.vx!==undefined){f.x+=f.vx;f.y+=f.vy;if(f.k==='spark')f.vy+=.02}if(f.l<=0)fx.splice(k,1)}if(frame%10===0)windUpd();for(const h of ZS.hooks.step)h()}
let acc=0,lt=performance.now();
function loop(now){const dt=Math.min(100,now-lt);lt=now;if(!paused&&!hold){acc+=dt;let n=0;while(acc>=16.67&&n<3){step();acc-=16.67;n++}if(n===3)acc=0}pollPad();draw();requestAnimationFrame(loop)}
if(!loadPlan())town();updTop();resize();updMain();updSub();requestAnimationFrame(loop);if(innerHeight>innerWidth*1.2)setTimeout(()=>toast('Obróć ekran poziomo, a świat będzie większy'),600);
Object.assign(ZS,{emit,setShake:v=>{shake=Math.max(shake,v)},W,H,N,grid,gTop,MAT,PF,CSS,S,dmg,spawn,bomb,structCheck,updTop,btn,plan,
 parts:()=>parts,markDirty:()=>{structDirty=true},tool:()=>tool,setTool,
 addTool:(id,label,icon,def)=>{if(!TOOLS.some(t=>t[0]===id))TOOLS.push([id,label]);ICON[id]=icon;XT[id]=def;updMain()},
 setWorld:(kind,save)=>{parts=[];torn=[];sel=null;rb=-1;pend.length=0;if(kind==='town')town();else if(kind==='meadow')meadow();else if(kind==='saved'){if(!loadPlan())town()}else{grid.set(kind);dmg.fill(0);updTop();structCheck(true);plan.set(grid)}updTop();ZS.saveOn=save!==false;emit('world',{kind})},
 refreshSub:()=>updSub(),audioInit,tone,noise,route,snd,toast,setPause,thumb,svg,applyVol,startRebuild,
 torn:()=>torn,frame:()=>frame,isPaused:()=>paused||hold,on:(t,f)=>(bus[t]=bus[t]||[]).push(f),
 duck:d=>{S.duckN=Math.max(0,(S.duckN||0)+d);applyVol()},setHold:v=>{hold=v;windUpd()},
 addMat:(m,l)=>{if(!MATS.some(x=>x[0]===m))MATS.push([m,l]);updSub()},addPf:(k,l)=>{if(!PFS.some(x=>x[0]===k))PFS.push([k,l]);updSub()},
 setDisabled:d=>{ZS.disabled=d;if(d.tornado)for(const T of torn)T.fade=true;if(d[tool])setTool('build');else{updMain();updSub()}}});
window.__zs={grid,plan,MAT,parts:()=>parts,torn:()=>torn,step,bomb,hammer,stamp,paint,mkT:x=>{const T=mkT(x);torn.push(T);return T},startRebuild,setTool,count:()=>{let c=0;for(let i=0;i<N;i++)if(grid[i]&&!MAT[grid[i]].st)c++;return c}};
}
