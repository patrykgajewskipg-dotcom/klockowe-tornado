// Żywiołowy Świat — żywioły (etap 2): burza, deszcz, pioruny, powódź i tamy, ogień i gaszenie,
// trzęsienie ziemi, meteoryt, śnieżyca, deszcz domków. Bez obrażeń ludzi i zwierząt.
(()=>{const Z=window.ZS;if(!Z)return;const {W,H,grid,MAT,S,dmg}=Z,N=W*H;
const burn=new Uint16Array(N);let burnN=0,extN=0;
const FL={5:1,10:2.5,11:.8};
const E={mode:'fire',storm:false,snow:false,flood:false,quake:0,met:[],bolt:null,flash:0,nextBolt:300,houses:0,muteThunder:false};
Z.E=E;let waterN=0,flip=0;
const rnd=Math.random,ts=x=>{x=Math.max(0,Math.min(W-1,Math.round(x)));for(let y=0;y<H;y++)if(grid[y*W+x])return y;return H-1};
const dis=k=>!!(Z.disabled&&Z.disabled[k]);

// ---------- woda: prosta symulacja komórkowa ----------
function stepWater(){flip^=1;let n=0;
 for(let y=H-2;y>=0;y--){const lr=((y+flip)&1)?1:-1;for(let k=0;k<W;k++){const x=lr>0?k:W-1-k,i=y*W+x;if(grid[i]!==16)continue;n++;const b=i+W;
  if(!grid[b]){grid[b]=16;grid[i]=0;continue}const d=rnd()<.5?1:-1;let mv=false;
  for(const s of[d,-d]){const nx=x+s;if(nx<0||nx>=W)continue;if(!grid[b+s]&&!grid[i+s]){grid[b+s]=16;grid[i]=0;mv=true;break}}if(mv)continue;
  for(const s of[d,-d]){let k=0;while(k<5){const nx=x+s*(k+1);if(nx<0||nx>=W||grid[i+s*(k+1)])break;k++;if(!grid[b+s*k])break}if(k){grid[i+s*k]=16;grid[i]=0;break}}}}waterN=n}
function addWater(x,y){x=Math.round(x);y=Math.round(y);if(x<0||x>=W||y<0||y>=H)return false;const i=y*W+x;if(grid[i])return false;grid[i]=16;waterN++;return true}
function pour(wx,wy){for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(dx*dx+dy*dy<=1.5)addWater(wx+dx,wy+dy);
 for(let y=Math.floor(wy-3);y<=wy+3;y++)for(let x=Math.floor(wx-3);x<=wx+3;x++){if(x<0||x>=W||y<0||y>=H)continue;const i=y*W+x;if(burn[i]){burn[i]=0;extN++;steam(x,y)}}}
function drain(){if(!waterN)return;const target=Math.max(2,Math.round(waterN*.004));let got=0;for(let k=0;k<600&&got<target;k++){const i=(rnd()*N)|0;if(grid[i]===16&&(i<W||grid[i-W]!==16)){grid[i]=0;got++}}}

// ---------- ogień ----------
function ignite(wx,wy,r=2){let n=0;for(let y=Math.floor(wy-r);y<=wy+r;y++)for(let x=Math.floor(wx-r);x<=wx+r;x++){if(x<0||x>=W||y<0||y>=H)continue;const i=y*W+x;if(FL[grid[i]]&&!burn[i]){burn[i]=110+(rnd()*120|0);n++}}burnN+=n;return n}
const FX=[];function steam(x,y){if(FX.length<500)FX.push({k:'steam',x:x+.5,y,vx:(rnd()-.5)*.1,vy:-.15,l:40})}
function stepFire(){if(!burnN)return;let n=0;
 for(let i=0;i<N;i++){if(!burn[i])continue;const m=grid[i];if(!FL[m]){burn[i]=0;continue}const x=i%W;
  if((i>=W&&grid[i-W]===16)||(i+W<N&&grid[i+W]===16)||(x>0&&grid[i-1]===16)||(x<W-1&&grid[i+1]===16)||(E.storm&&rnd()<.004)){burn[i]=0;extN++;if(rnd()<.5)steam(x,(i/W)|0);continue}
  n++;burn[i]--;dmg[i]+=.015;
  if(rnd()<.05*FL[m]){const o=[-W,W,-1,1,-W-1,-W+1][(rnd()*6)|0],j=i+o;if(j>=0&&j<N&&Math.abs((j%W)-x)<=1){if(FL[grid[j]]&&!burn[j])burn[j]=100+(rnd()*120|0);else if(grid[j]===17)grid[j]=16}}
  if(rnd()<.05&&FX.length<500)FX.push({k:'flame',x:x+rnd(),y:(i/W|0),vx:(rnd()-.5)*.05+(Z.wind||0)*.05,vy:-.12-rnd()*.1,l:24});
  if(rnd()<.008&&FX.length<500)FX.push({k:'smoke',x:x+.5,y:(i/W|0)-1,vx:(Z.wind||0)*.06,vy:-.06,l:90});
  if(burn[i]===0){grid[i]=0;dmg[i]=0;Z.markDirty()}}
 const was=burnN;burnN=n;if(was>0&&n===0){if(extN>0)Z.emit('ext',{});extN=0}
 if(n&&S.ctx&&!S.mute&&rnd()<Math.min(.5,n/60))Z.noise(S.ctx.currentTime,'bandpass',1400+rnd()*1600,3,.025*(S.quiet?.5:1),.002,.03)}

// ---------- burza ----------
const drops=[],flakes=[];for(let k=0;k<170;k++)drops.push({x:rnd()*W,y:rnd()*H});for(let k=0;k<120;k++)flakes.push({x:rnd()*W,y:rnd()*H,p:rnd()*6});
let rainG=null;function rainSnd(on){if(!S.ctx)return;if(!rainG){const c=S.ctx,s=c.createBufferSource();s.buffer=S.nb;s.loop=true;const f=c.createBiquadFilter();f.type='highpass';f.frequency.value=1600;rainG=c.createGain();rainG.gain.value=0;s.connect(f);f.connect(rainG);rainG.connect(S.fx);s.start()}
 rainG.gain.setTargetAtTime(on&&!Z.isPaused()?(S.quiet?.02:.045):0,S.ctx.currentTime,.6)}
function thunder(d){if(!S.ctx||S.mute||E.muteThunder)return;const t=S.ctx.currentTime+d,q=S.quiet?.3:1;Z.noise(t,'lowpass',110,.7,.2*q,.15,2.2);Z.noise(t+.25,'lowpass',70,.7,.14*q,.3,2.4)}
function strike(){let best=null;for(let k=0;k<24;k++){const x=4+(rnd()*(W-8))|0,y=ts(x);if(!best||y<best.y)best={x,y}}const {x,y}=best;
 const pts=[];let cx=x+(rnd()-.5)*20;for(let yy=0;yy<y;yy+=6){pts.push([cx,yy]);cx+=(x-cx)*.35+(rnd()-.5)*5}pts.push([x+.5,y]);E.bolt={pts,l:10};E.flash=8;
 for(let yy=y-2;yy<=y+2;yy++)for(let xx=x-2;xx<=x+2;xx++){if(xx<0||xx>=W||yy<0||yy>=H)continue;const i=yy*W+xx,m=grid[i];if(m&&!MAT[m].st&&m!==16&&(xx-x)**2+(yy-y)**2<=5)Z.spawn(i,(rnd()-.5)*.6,-.3-rnd()*.3)}
 ignite(x,y+1,3);Z.markDirty();thunder(.35+rnd()*.6);Z.emit('lightning',{x,y})}
function stepStorm(){if(E.storm){Z.wind=1.6+1.2*Math.sin(Z.frame()*.012);
  if(Z.frame()%2===0&&waterN<3500&&!dis('flood')){const x=(rnd()*W)|0;addWater(x,ts(x)-1)}
  for(let k=0;k<60;k++){const i=(rnd()*N)|0;if(grid[i]===10&&i>=W&&!grid[i-W]&&rnd()<.15)Z.spawn(i,Z.wind*.15,-.15)}
  if(--E.nextBolt<=0){strike();E.nextBolt=240+(rnd()*360|0)}}
 else Z.wind=E.snow?.7:0;
 for(const d of drops){d.y+=1.7;d.x+=(Z.wind||0)*.35;if(d.y>H||d.x>W){d.y=-rnd()*10;d.x=rnd()*W-(Z.wind||0)*20}}
 for(const f of flakes){f.y+=.25;f.x+=(Z.wind||0)*.25+Math.sin(Z.frame()*.03+f.p)*.08;if(f.y>H||f.x>W){f.y=-2;f.x=rnd()*W-10}}
 if(E.snow&&Z.frame()%3===0&&Z.parts().length<4000){Z.parts().push({x:rnd()*W,y:1,vx:(Z.wind||0)*.1,vy:0,m:17,st:0,rest:0,ph:0,or:0,T:null,rr:rnd(),imm:0,dead:false})}
 if(!E.snow&&Z.frame()%2===0)for(let k=0;k<120;k++){const i=(rnd()*N)|0;if(grid[i]===17&&rnd()<.03)grid[i]=16}
 if(E.flash>0)E.flash--;if(E.bolt&&--E.bolt.l<=0)E.bolt=null;if(Z.frame()%20===0)rainSnd(E.storm)}

// ---------- trzęsienie, meteoryt, deszcz domków ----------
function quake(){if(E.quake>0)return;E.quake=200;if(S.ctx&&!S.mute){const t=S.ctx.currentTime,q=S.quiet?.35:1;Z.noise(t,'lowpass',70,.7,.28*q,.4,3.4)}Z.emit('quake',{})}
function stepQuake(){if(E.quake<=0)return;E.quake--;Z.setShake(S.quiet?1.5:4);
 for(let k=0;k<420;k++){const i=(rnd()*N)|0,m=grid[i];if(!m||MAT[m].st||m===16)continue;const x=i%W,y=(i/W)|0,h=Math.max(0,(Z.gTop[x]-y)/30);dmg[i]+=(.35+h)*rnd()*1.4;if(dmg[i]>=MAT[m].hp){Z.spawn(i,(rnd()-.5)*.3,-.1);Z.markDirty()}}
 for(const p of Z.parts())if(!p.st&&rnd()<.1)p.vy-=rnd()*.15}
function meteor(x){if(E.met.length>=3)return;x=Math.max(4,Math.min(W-5,x));const side=rnd()<.5?-1:1;E.met.push({sx:x+side*70,sy:-12,tx:x,ty:ts(x),t:0,dur:72});
 if(S.ctx&&!S.mute){const c=S.ctx,t=c.currentTime,s=c.createBufferSource();s.buffer=S.nb;const f=c.createBiquadFilter();f.type='bandpass';f.Q.value=2;f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(1300,t+1.1);const g=c.createGain();g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.07*(S.quiet?.5:1),t+.9);g.gain.linearRampToValueAtTime(.0001,t+1.2);s.connect(f);f.connect(g);g.connect(S.fx);s.start(t);s.stop(t+1.3)}}
function stepMet(){for(let k=E.met.length-1;k>=0;k--){const m=E.met[k];m.t++;const a=m.t/m.dur;m.x=m.sx+(m.tx-m.sx)*a;m.y=m.sy+(m.ty-m.sy)*a;
 if(FX.length<500)FX.push({k:'flame',x:m.x+(rnd()-.5),y:m.y,vx:0,vy:0,l:18});if(m.t>=m.dur){E.met.splice(k,1);Z.bomb(m.tx,m.ty,12,30);ignite(m.tx,m.ty,5);Z.emit('meteor',{})}}}
function dropHouse(){const keys=['houseWood','houseBrick','tree','fence','tower'],pf=Z.PF[keys[(rnd()*keys.length)|0]],x0=(6+rnd()*(W-12-pf.w))|0;
 for(let y=0;y<pf.h;y++)for(let x=0;x<pf.w;x++){const m=pf.c[y*pf.w+x];if(!m)continue;const i=(2+y)*W+x0+x;if(!grid[i])grid[i]=m}Z.markDirty()}

// ---------- narzędzie „Żywioły” ----------
const IC={zyw:'<path d="M16 4c3 5 8 8 8 14a8 8 0 0 1-16 0c0-4 3-6 4-9 1 3 2 4 4 5 0-4-1-7 0-10z"/>',fire:'<path d="M16 4c3 5 8 8 8 14a8 8 0 0 1-16 0c0-4 3-6 4-9 1 3 2 4 4 5 0-4-1-7 0-10z"/>',
 water:'<path d="M16 4c4 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z"/>',meteor:'<circle cx="20" cy="20" r="6"/><path d="M4 4l11 11M9 4l8 8M4 9l8 8"/>',
 storm:'<path d="M9 18a6 6 0 1 1 3-11 7 7 0 0 1 13 3 5 5 0 0 1-1 8z"/><path d="M17 18l-3 6h4l-2 5"/>',snow:'<path d="M16 4v24M5 10l22 12M5 22l22-12"/><path d="M13 6l3 3 3-3M13 26l3-3 3 3"/>',
 flood:'<path d="M3 12c3-3 6 3 9 0s6 3 9 0 6 3 8 0M3 19c3-3 6 3 9 0s6 3 9 0 6 3 8 0M3 26c3-3 6 3 9 0s6 3 9 0 6 3 8 0"/>',
 quake:'<path d="M3 22h5l3-10 4 16 4-20 3 14h7"/>',houses:'<path d="M8 14l8-7 8 7v8H8z"/><path d="M16 24v5M12 27l4 3 4-3"/>'};
const sv=k=>`<svg viewBox="0 0 32 32" aria-hidden="true">${IC[k]}</svg>`;
Z.addTool('zyw','Żywioły',IC.zyw,{
 sub(r,btn){const mk=(k,l,on,fn)=>r.append(btn(sv(k),l,on,fn));
  if(!dis('fire'))mk('fire','Ogień',E.mode==='fire',()=>{E.mode='fire';Z.refreshSub()});
  mk('water','Woda',E.mode==='water',()=>{E.mode='water';Z.refreshSub()});
  if(!dis('meteor'))mk('meteor','Meteoryt',E.mode==='meteor',()=>{E.mode='meteor';Z.refreshSub()});
  if(!dis('storm'))mk('storm','Burza',E.storm,()=>{setStorm(!E.storm)});
  mk('snow','Śnieżyca',E.snow,()=>{E.snow=!E.snow;if(E.snow)Z.emit('snow',{});Z.refreshSub()});
  if(!dis('flood'))mk('flood','Powódź',E.flood,()=>{E.flood=!E.flood;Z.toast(E.flood?'Woda się podnosi. Zbuduj tamę!':'Woda powoli opada');if(E.flood)Z.emit('flood',{});Z.refreshSub()});
  if(!dis('quake'))mk('quake','Trzęsienie',false,quake);
  mk('houses','Deszcz domków',false,()=>{E.houses=Math.max(E.houses,5)})},
 down(x,y){if(E.mode==='fire'&&!dis('fire')){if(ignite(x,y,2)){Z.snd('wood',.4);Z.emit('fire',{})}}else if(E.mode==='water')pour(x,y);else if(E.mode==='meteor'&&!dis('meteor'))meteor(x)},
 drag(x,y){if(E.mode==='water')pour(x,y);else if(E.mode==='fire'&&!dis('fire'))ignite(x,y,1)},
 hold(x,y){if(E.mode==='water'&&Z.frame()%3===0)pour(x,y)}});
function setStorm(v){E.storm=v;if(v){E.nextBolt=150;Z.emit('storm',{})}Z.refreshSub()}
Z.elements={ignite,pour,setStorm,quake,meteor,dropHouse,burning:()=>burnN,water:()=>waterN,E};

// ---------- pętla i rysowanie ----------
Z.hooks.step.push(()=>{stepStorm();if(E.flood&&waterN<7000){for(let k=0;k<2;k++){const x=1+(rnd()*4|0);addWater(x,ts(x)-1)}}
 if(waterN||E.flood||E.storm)stepWater();if(!E.flood&&!E.storm)drain();stepFire();stepQuake();stepMet();
 if(E.houses>0&&Z.frame()%30===0){E.houses--;dropHouse()}
 for(let k=FX.length-1;k>=0;k--){const f=FX[k];f.x+=f.vx;f.y+=f.vy;if(--f.l<=0)FX.splice(k,1)}});
Z.on('rebuild',()=>{burn.fill(0);burnN=0});
Z.on('world',()=>{burn.fill(0);burnN=0;E.storm=E.snow=E.flood=false;E.quake=0;E.met.length=0;E.houses=0;Z.wind=0;FX.length=0});
Z.hooks.draw.push((ctx,X,Y,sc,dpr)=>{const cw=ctx.canvas.width,ch=ctx.canvas.height;
 if(E.storm||E.snow){ctx.fillStyle=E.storm?'rgba(30,40,58,.22)':'rgba(200,214,230,.12)';ctx.fillRect(0,0,cw,ch)}
 if(burnN){for(let i=0;i<N;i++)if(burn[i]){const x=i%W,y=(i/W)|0;ctx.fillStyle=`rgba(255,${120+(rnd()*110|0)},40,${.55+rnd()*.35})`;ctx.fillRect(X(x),Y(y),sc+1,sc+1)}}
 for(const f of FX){if(f.k==='flame'){ctx.fillStyle=`rgba(255,${150+(f.l*4|0)},50,${Math.min(1,f.l/14)})`;ctx.beginPath();ctx.arc(X(f.x),Y(f.y),sc*(.4+f.l/40),0,7);ctx.fill()}
  else{const a=f.k==='steam'?Math.min(.5,f.l/60):Math.min(.35,f.l/120);ctx.fillStyle=f.k==='steam'?`rgba(235,240,245,${a})`:`rgba(90,90,95,${a})`;ctx.beginPath();ctx.arc(X(f.x),Y(f.y),sc*(1.5+(90-f.l)/40),0,7);ctx.fill()}}
 for(const m of E.met){ctx.fillStyle='#ffdd88';ctx.beginPath();ctx.arc(X(m.x),Y(m.y),sc*2.2,0,7);ctx.fill();ctx.fillStyle='#7a4a2a';ctx.beginPath();ctx.arc(X(m.x),Y(m.y),sc*1.5,0,7);ctx.fill();
  ctx.strokeStyle='rgba(255,200,61,.7)';ctx.lineWidth=2*dpr;ctx.setLineDash([6*dpr,6*dpr]);ctx.beginPath();ctx.arc(X(m.tx),Y(m.ty),sc*(4+2*Math.sin(m.t*.3)),0,7);ctx.stroke();ctx.setLineDash([])}
 if(E.storm){ctx.strokeStyle='rgba(190,210,235,.55)';ctx.lineWidth=Math.max(1,dpr);ctx.beginPath();for(const d of drops){ctx.moveTo(X(d.x),Y(d.y));ctx.lineTo(X(d.x+(Z.wind||0)*.4),Y(d.y+2.2))}ctx.stroke()}
 if(E.snow){ctx.fillStyle='rgba(255,255,255,.9)';for(const f of flakes){ctx.beginPath();ctx.arc(X(f.x),Y(f.y),Math.max(1.5*dpr,sc*.35),0,7);ctx.fill()}}
 if(E.bolt){ctx.strokeStyle='rgba(255,250,220,.95)';ctx.lineWidth=Math.max(2,sc*.6);ctx.beginPath();E.bolt.pts.forEach(([x,y],k)=>k?ctx.lineTo(X(x),Y(y)):ctx.moveTo(X(x),Y(y)));ctx.stroke()}
 if(E.flash>0){ctx.fillStyle=`rgba(255,255,240,${E.flash*(S.quiet?.015:.035)})`;ctx.fillRect(0,0,cw,ch)}});
})();
