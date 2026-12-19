// Żywiołowy Świat — moduł zabaw słuchowych (etap 3) i panel rodzica (etap 4, część)
// Zasady: dźwięk zawsze ma widoczne źródło; tło ściszane podczas słuchania; krótkie polecenia;
// powtórzenie i obrazek zawsze dostępne; brak ocen negatywnych; trudność ustawia rodzic.
(()=>{const Z=window.ZS;if(!Z)return;
const $=s=>document.querySelector(s),S=Z.S,W=Z.W,H=Z.H;
const ld=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v&&typeof v==='object'?v:d}catch(e){return d}};
const sv=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const P=Object.assign({lvl:2,on:true,auto:4,hintNow:false,voc:'Czarku',fxVol:.8,lsVol:.9,noBomb:false,noTornado:false,noFire:false,noStorm:false,noFlood:false,noQuake:false,noMeteor:false,muteThunder:false,noiseCmd:false,listenMin:15,limit:0,visCue:true},ld('zs-parent',{}));
const L=Object.assign({tasks:[],seq:[],probes:[],found:{},pts:0,ms:{},unl:[],days:{},seqLen:{},g:{},glv:{},listen:{},snr:0,adv:0},ld('zs-log',{}));
const saveP=()=>sv('zs-parent',P);
const saveL=()=>{L.tasks=L.tasks.slice(-400);L.seq=L.seq.slice(-600);L.probes=L.probes.slice(-400);sv('zs-log',L)};
S.fxVol=P.fxVol;S.lsVol=P.lsVol;
function applyDis(){Z.setDisabled({bomb:P.noBomb,tornado:P.noTornado,fire:P.noFire,storm:P.noStorm,flood:P.noFlood,quake:P.noQuake,meteor:P.noMeteor});if(Z.E){if(P.noStorm)Z.E.storm=false;if(P.noFlood)Z.E.flood=false;Z.E.muteThunder=P.muteThunder}}applyDis();
const pick=a=>a[(Math.random()*a.length)|0],today=()=>new Date().toISOString().slice(0,10);
const IC={ear:'<path d="M10 13a6 6 0 1 1 12 0c0 4-4 5-4 9a3 3 0 0 1-6 0"/><path d="M14 13a2 2 0 1 1 4 0"/>',
 eye:'<path d="M3 16s5-8 13-8 13 8 13 8-5 8-13 8S3 16 3 16z"/><circle cx="16" cy="16" r="3"/>',x:'<path d="M9 9l14 14M23 9 9 23"/>',
 wrench:'<path d="M20 5a6 6 0 0 0-6 8L5 22l5 5 9-9a6 6 0 0 0 8-6l-4 2-3-3 2-4z"/>',note:'<path d="M12 24V8l14-3v16"/><circle cx="9" cy="24" r="3"/><circle cx="23" cy="21" r="3"/>',
 arrow:'<path d="M5 16h20M19 10l6 6-6 6"/>',plus:'<path d="M8 16h16M16 8v16"/>',tornado:'<path d="M4 6h24M7 11h18M10 16h12M12 21h8M14 26h4"/>',rebuild:'<path d="M26 16a10 10 0 1 1-3-7.1"/><path d="M24 4v6h-6"/>',
 star:'<path d="M16 4l3.6 7.6 8.4 1-6.2 5.8 1.6 8.3L16 22.6l-7.4 4.1 1.6-8.3L4 12.6l8.4-1z"/>',
 drum:'<ellipse cx="16" cy="10" rx="10" ry="4"/><path d="M6 10v12c0 2 4.5 4 10 4s10-2 10-4V10"/><path d="M6 4l6 6M26 4l-6 6"/>',
 bell:'<path d="M9 22V14a7 7 0 0 1 14 0v8l2 3H7z"/><path d="M14 27a2 2 0 0 0 4 0"/>',whistle:'<circle cx="12" cy="19" r="7"/><path d="M17 14h11v5H18"/><circle cx="12" cy="19" r="2"/>',
 horn:'<path d="M4 13h6l12-7v20l-12-7H4z"/><path d="M26 11c2 2 2 8 0 10"/>'};
const sv2=(k,c='i')=>`<svg class="${c}" viewBox="0 0 32 32" aria-hidden="true">${IC[k]}</svg>`;

// ---------- głos (synteza mowy, polski) ----------
const hasTTS='speechSynthesis' in window;let voice=null,speaking=false;
function pickVoice(){if(!hasTTS)return;try{const vs=speechSynthesis.getVoices();voice=vs.find(v=>/^pl([-_]|$)/i.test(v.lang))||null}catch(e){voice=null}}
if(hasTTS){pickVoice();try{speechSynthesis.addEventListener('voiceschanged',pickVoice)}catch(e){}}
function say(text,cb){if(!hasTTS||!voice||S.mute){if(cb)setTimeout(cb,200);return false}
 try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.voice=voice;u.lang=voice.lang;u.rate=.85;u.pitch=1.05;u.volume=Math.max(0,Math.min(1,P.lsVol*S.vol*1.4));
  if(!speaking){speaking=true;Z.duck(1)}let done=false;const end=()=>{if(done)return;done=true;if(speaking){speaking=false;Z.duck(-1)}if(cb)cb()};
  u.onend=end;u.onerror=end;setTimeout(()=>{if(!speechSynthesis.speaking)end()},9000);setTimeout(end,15000);speechSynthesis.speak(u);return true}catch(e){if(cb)cb();return false}}

// ---------- źródła dźwięku w mieście ----------
const pan=x=>Math.max(-.85,Math.min(.85,(x-W/2)/(W/2)*.85));
const SND={
 pies(x){const t=S.ctx.currentTime;for(const d of[0,.3]){Z.tone(t+d,540,.15,.01,.13,'sawtooth',300,S.ls,pan(x));Z.noise(t+d,'bandpass',900,1.5,.06,.005,.08,S.ls,pan(x))}},
 ptak(x){const t=S.ctx.currentTime;for(let i=0;i<3;i++)Z.tone(t+i*.14,2600,.07,.005,.07,'sine',4200,S.ls,pan(x))},
 rower(x){const t=S.ctx.currentTime;for(let i=0;i<6;i++){const tt=t+i*.06+(i>2?.3:0);Z.tone(tt,2100,.06,.002,.25,'sine',null,S.ls,pan(x));Z.tone(tt,3150,.03,.002,.2,'sine',null,S.ls,pan(x))}},
 mlotek(x){const t=S.ctx.currentTime;for(let i=0;i<3;i++){Z.noise(t+i*.34,'lowpass',1400,1,.2,.002,.06,S.ls,pan(x));Z.tone(t+i*.34,190,.12,.002,.08,'sine',null,S.ls,pan(x))}},
 syrena(x){const c=S.ctx,t=c.currentTime,o=c.createOscillator(),g=c.createGain();o.type='triangle';o.frequency.setValueAtTime(520,t);o.frequency.linearRampToValueAtTime(760,t+1.1);o.frequency.linearRampToValueAtTime(520,t+2.2);
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(.07,t+.35);g.gain.linearRampToValueAtTime(.07,t+1.9);g.gain.linearRampToValueAtTime(.0001,t+2.3);o.connect(g);Z.route(g,S.ls,pan(x));o.start(t);o.stop(t+2.4)}};
const SRC=[{id:'pies',say:'To był pies!',x:46,dir:1,min:30,max:66,kind:'walk',spr:'dog'},{id:'ptak',say:'To był ptak!',x:118,kind:'perch',spr:'bird',hide:0},
 {id:'rower',say:'To był dzwonek roweru!',x:80,dir:1,min:66,max:96,kind:'walk',spr:'bike',sp:.12},{id:'mlotek',say:'To był młotek mechanika!',x:153,kind:'ground',spr:'mech'},
 {id:'syrena',say:'To była syrena pogodowa!',x:178,kind:'top',spr:'siren'}];
const SP={dog:{r:[".....bb.","b....bbk",".bbbbbb.",".bbbbb..",".b.b.b.."],c:{b:'#9a6a3e',k:'#2b2222'}},bird:{r:[".bb.","bbby",".b.."],c:{b:'#3d5fae',y:'#f0b93a'}},
 bike:{r:["..k...ky.","..rrrrr..",".kkkrkkk.",".k.k.k.k.",".kkk.kkk."],c:{k:'#26282e',r:'#d6402e',y:'#ffd34a'}},
 mech:{r:[".yyy.","yyyyy",".sss.",".sss.","ooooo","soooh",".ooo.",".o.o.",".k.k."],c:{y:'#ffc83d',s:'#f1c9a5',o:'#e07a28',h:'#8a96a3',k:'#2b2b33'}},
 siren:{r:[".r.","rrr","mmm"],c:{r:'#e0453a',m:'#7b8794'}}};
function topSolid(x){x=Math.max(0,Math.min(W-1,Math.round(x)));for(let y=0;y<H;y++)if(Z.grid[y*W+x])return y;return H-1}
function updSrc(){const T=Z.torn().filter(t=>!t.fade);for(const s of SRC){
 if(s.kind==='walk'){let dg=null;for(const t of T)if(Math.abs(t.x-s.x)<26)dg=t;if(dg){s.dir=s.x<dg.x?-1:1;s.x=Math.max(3,Math.min(W-4,s.x+s.dir*.35))}else{s.x+=s.dir*(s.sp||.05);if(s.x>s.max)s.dir=-1;if(s.x<s.min)s.dir=1}}
 if(s.kind==='perch'){if(s.hide>0){if(--s.hide===0){const xs=[];for(let x=3;x<W-3;x++)if(Z.grid[topSolid(x)*W+x]===10)xs.push(x);s.x=xs.length?pick(xs):20+Math.random()*180}}else for(const t of T)if(Math.abs(t.x-s.x)<34)s.hide=900}
 s.y=(s.kind==='top'||s.kind==='perch')?topSolid(s.x):Z.gTop[Math.max(0,Math.min(W-1,Math.round(s.x)))];if(s.ring>0)s.ring--}}
Z.on('bomb',()=>{SRC[1].hide=Math.max(SRC[1].hide,600)});
function playSrc(s){Z.audioInit();if(!S.ctx||S.mute)return;SND[s.id](s.x);s.ring=Math.max(s.ring||0,60)}
const FX=[];function stars(x,y,n=14){for(let i=0;i<n;i++){const a=Math.random()*6.28,v=.3+Math.random()*.5;FX.push({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v-.3,l:50,c:pick(['#ffc83d','#ffffff','#7fd1ff','#ff8f6b'])})}}
Z.hooks.draw.push((ctx,X,Y,sc)=>{for(const s of SRC){if(s.hide>0)continue;const sp=SP[s.spr],h=sp.r.length,w=sp.r[0].length,fl=s.kind==='walk'&&s.dir<0,x0=s.x-w/2,y0=s.y-h;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){const ch=sp.r[y][fl?w-1-x:x];if(ch==='.')continue;ctx.fillStyle=sp.c[ch];ctx.fillRect(X(x0+x),Y(y0+y),Math.ceil(sc),Math.ceil(sc))}
  if(s.ring>0){const k=1-s.ring/60;ctx.strokeStyle=`rgba(255,200,61,${Math.max(0,.9-k*.9)})`;ctx.lineWidth=Math.max(2,sc*.5);for(const o of[0,.35]){const kk=(k+o)%1;ctx.beginPath();ctx.arc(X(s.x),Y(y0+h/2),sc*(3+kk*9),0,7);ctx.stroke()}}}
 for(let i=FX.length-1;i>=0;i--){const f=FX[i];f.x+=f.vx;f.y+=f.vy;f.vy+=.015;if(--f.l<=0){FX.splice(i,1);continue}ctx.fillStyle=f.c;ctx.globalAlpha=Math.min(1,f.l/20);ctx.fillRect(X(f.x),Y(f.y),sc*.9,sc*.9);ctx.globalAlpha=1}});
Z.hooks.tap.push((wx,wy)=>{for(const s of SRC){if(s.hide>0)continue;const sp=SP[s.spr],h=sp.r.length;if(Math.abs(wx-s.x)<Math.max(4,sp.r[0].length/2+2)&&wy>s.y-h-3&&wy<s.y+2){tapSrc(s);return true}}return false});
function tapSrc(s){if(probe&&probe.s===s){found(s);return}if(s.id==='mlotek'){playSrc(s);mechTap();return}playSrc(s)}
let lastSiren=-1e9;function siren(st){if(st>=3&&!S.quiet&&Z.frame()-lastSiren>1500&&!task&&!speaking){lastSiren=Z.frame();playSrc(SRC[4])}}
Z.on('tornado',d=>siren(d.s));Z.on('strength',d=>{if(Z.torn().length)siren(d.s)});

// ---------- „Co to było?” — szukanie źródła dźwięku ----------
let probe=null,nextProbe=1500,ignored=0;const ear=$('#ear');ear.innerHTML=sv2('ear','')+'?';
ear.addEventListener('click',()=>{if(!probe)return;probe.rep++;Z.duck(1);setTimeout(()=>Z.duck(-1),2600);SND[probe.s.id](probe.s.x);if(probe.rep>=2&&P.visCue)probe.s.ring=90});
function startProbe(forced){const c=SRC.filter(s=>!(s.hide>0));if(!c.length)return;const s=forced||pick(c);probe={s,t:0,rep:0};Z.duck(1);setTimeout(()=>Z.duck(-1),2600);SND[s.id](s.x);if(P.lvl>=4&&S.ctx)Z.noise(S.ctx.currentTime,'lowpass',800,.7,.05,.15,1.6,S.ls,-pan(s.x)||.8);ear.classList.add('open')}
function found(s){Z.emit('found',{id:s.id});playSrc(s);stars(s.x,s.y-4);say(s.say);L.found[s.id]=(L.found[s.id]||0)+1;L.probes.push({d:today(),id:s.id,ok:1,rep:probe.rep,cue:probe.cue?1:0,sec:Math.round(probe.t/60)});endProbe(true);addPts(1)}
function endProbe(ok){if(!ok&&probe)L.probes.push({d:today(),id:probe.s.id,ok:0,rep:probe.rep,cue:probe.cue?1:0});ear.classList.remove('open');probe=null;ignored=ok?0:ignored+1;
 nextProbe=(1800+Math.random()*1600)*(P.lvl===1?.7:1)*(1+Math.min(3,ignored));saveL()}

// ---------- mechanik Pan Śrubka: krótkie polecenia ----------
const NM={houseWood:'domek',houseBrick:'dom z cegły',block:'blok',tower:'wieżę',tree:'drzewo',lamp:'latarnię',fence:'płot'},VB={houseWood:'Zbuduj',houseBrick:'Zbuduj',block:'Zbuduj'};
const MN={5:'z drewna',6:'z cegły',7:'z betonu',8:'z metalu',9:'ze szkła'},BASIC=Object.keys(NM);
const vb=k=>VB[k]||'Postaw',lc=t=>t[0].toLowerCase()+t.slice(1);
function pf(ex=[]){let k;do{k=pick(BASIC)}while(ex.includes(k));return{k:'pf',key:k}}
function gen(l){const r=Math.random(),m=pick([5,6,7,8,9]);
 if(l<=2){if(r<.6){const a=pf();return{items:[a],text:`${vb(a.key)} ${NM[a.key]}.`,cat:'1 element'}}if(r<.85)return{items:[{k:'mat',m}],text:`Zbuduj coś ${MN[m]}.`,cat:'1 element'};return{items:[{k:'tor',min:1}],text:'Zrób tornado.',cat:'1 element'}}
 if(l===3){if(r<.35){const a=pf(),b=pf([a.key]);return{items:[a,b],text:`Postaw ${NM[a.key]} i ${NM[b.key]}.`,cat:'2 elementy'}}
  if(r<.6){const a=pf(),b=pf([a.key]);return{items:[a,b],order:1,text:`Najpierw postaw ${NM[a.key]}, potem ${NM[b.key]}.`,cat:'kolejność'}}
  if(r<.85){const a=pf();const mm=a.key==='block'&&m===7?6:m;return{items:[a,{k:'mat',m:mm}],text:`${vb(a.key)} ${NM[a.key]} i coś ${MN[mm]}.`,cat:'2 elementy'}}
  const big=Math.random()<.5;return{items:[{k:'tor',min:big?4:1,max:big?5:2}],text:big?'Zrób bardzo silne tornado.':'Zrób małe tornado.',cat:'2 elementy'}}
 if(r<.25){const a=pf(),b=pf([a.key]),c=pf([a.key,b.key]);return{items:[a,b,c],text:`Postaw ${NM[a.key]}, ${NM[b.key]} i ${NM[c.key]}.`,cat:'3 elementy'}}
 if(r<.45){const a=pf(['tree','lamp']),b={k:'pf',key:pick(['tree','lamp'])};return{items:[a,b],order:1,rel:'obok',text:`${vb(a.key)} ${NM[a.key]}, a obok ${NM[b.key]}.`,cat:'przestrzenne'}}
 if(r<.65){const a={k:'pf',key:pick(['houseWood','houseBrick','block'])},b={k:'pf',key:pick(['tree','lamp'])};return{items:[a,b],order:1,rel:'na',text:`${vb(a.key)} ${NM[a.key]}, a na nim ${NM[b.key]}.`,cat:'przestrzenne'}}
 if(r<.85){const a=pf();return{items:[a,{k:'tor',min:1}],order:1,text:`${vb(a.key)} ${NM[a.key]}, potem zrób tornado.`,cat:'kolejność'}}
 return{items:[{k:'tor',min:1},{k:'reb'}],order:1,text:'Zrób tornado, a potem odbuduj miasto.',cat:'kolejność'}}
let task=null,lastText='',offer=null,offerT=0;const mech=$('#mech');
const avatar=(()=>{const sp=SP.mech,w=5,h=9,c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d');sp.r.forEach((r,y)=>[...r].forEach((ch,i)=>{if(ch!=='.'){x.fillStyle=sp.c[ch];x.fillRect(i,y,1,1)}}));c.className='av';return c})();
function bubble(mode){mech.innerHTML='';mech.append(avatar);const bd=document.createElement('div');bd.className='bd';mech.append(bd);
 if(mode==='offer'){bd.innerHTML=`<div class="msg">Pomożesz mi?</div><div class="ctr"><button class="yes" data-a="yes">Tak!</button><button data-a="no">${sv2('x')}Nie teraz</button></div>`}
 else if(mode==='done'){bd.innerHTML=`<div class="msg">${sv2('star')} Dziękuję!</div>`}
 else if(mode==='hello'){bd.innerHTML=`<div class="msg">${sv2('wrench')} Stuk, stuk!</div>`}
 else{bd.innerHTML=`<div class="hr"></div><div class="pd"></div><div class="ctr"><button data-a="rep">${sv2('ear')}Jeszcze raz</button><button data-a="hint">${sv2('eye')}Pokaż</button><button data-a="close">${sv2('x')}Później</button></div>`;dots();if(task&&task.hint)renderHint()}
 mech.classList.add('open')}
mech.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;Z.audioInit();const a=b.dataset.a;
 if(a==='yes'){offer=null;startTask()}else if(a==='no'){offer=null;closeBubble()}else if(a==='rep')repeat();else if(a==='hint')showHint(false);else if(a==='close')endTask('zamknięte')});
function closeBubble(){mech.classList.remove('open','pulse');mech.innerHTML=''}
function dots(){const d=mech.querySelector('.pd');if(!d||!task)return;d.innerHTML=task.items.map(i=>`<i class="${i.done?'f':''}"></i>`).join('')}
function icon(it){const w=document.createElement('div');w.className='it'+(it.done?' ok':'');
 if(it.k==='pf'){const p=Z.PF[it.key];w.append(Z.thumb(p.w,p.h,(x,y)=>p.c[y*p.w+x]))}
 else if(it.k==='mat')w.append(Z.thumb(6,6,()=>it.m));
 else if(it.k==='tor'){w.innerHTML=`<svg viewBox="0 0 32 32" style="${it.max===2?'width:26px;height:26px':it.min>=4?'width:52px;height:52px':''}">${IC.tornado}</svg>`}
 else if(it.k==='ev')w.innerHTML=`<svg viewBox="0 0 32 32">${(Z.EVIC&&Z.EVIC[it.ev])||IC.star}</svg>`;
 else w.innerHTML=`<svg viewBox="0 0 32 32">${IC.rebuild}</svg>`;return w}
function renderHint(){const hr=mech.querySelector('.hr');if(!hr||!task)return;hr.innerHTML='';const it=task.items;
 if(task.rel==='na'){const c=document.createElement('div');c.className='col';c.append(icon(it[1]),icon(it[0]));hr.append(c);return}
 it.forEach((x,i)=>{if(i>0&&task.rel!=='obok'){const s=document.createElement('span');s.innerHTML=`<svg viewBox="0 0 32 32">${task.order?IC.arrow:IC.plus}</svg>`;hr.append(s)}hr.append(icon(x))})}
function mechTap(){Z.audioInit();if(!P.on)return;if(offer){offer=null;startTask();return}if(task&&task.state==='run'){bubble('task');repeat();return}
 if(P.lvl<2){bubble('hello');say('Cześć! To mój młotek. Stuk, stuk!');setTimeout(()=>{if(!task)closeBubble()},3500);return}startTask()}
function startTask(){if(probe)endProbe(false);let t,g=0;do{t=gen(P.lvl);g++}while(g<30&&((P.noTornado&&t.items.some(i=>i.k==='tor'||i.k==='reb'))||t.text===lastText));
 lastText=t.text;task=Object.assign(t,{state:'run',t:0,rep:0,hint:false,auto:false,say:P.lvl<=3&&P.voc&&Math.random()<.4?`${P.voc}, ${lc(t.text)}`:t.text});
 bubble('task');noiseOn();const ok=say(task.say,noiseOff);if(!ok)noiseOff();if(!ok)showHint(true);else if(P.hintNow)setTimeout(()=>{if(task&&task.state==='run')showHint(false)},1500)}
function customTask(t){if(task)endTask('zmiana');if(probe)endProbe(false);offer=null;task=Object.assign({cat:'przygoda'},t,{state:'run',t:0,rep:0,hint:false,auto:false,say:t.text});if(t.items)t.items.forEach(i=>i.done=false);bubble('task');if(t.setup)t.setup();noiseOn();const ok=say(task.say,noiseOff);if(!ok||P.hintNow)showHint(!ok)}
function repeat(){if(!task)return;task.rep++;noiseOn(true);if(!say(task.say,noiseOff)){noiseOff();showHint(true);mech.classList.remove('pulse');void mech.offsetWidth;mech.classList.add('pulse')}}
function showHint(auto){if(!task)return;if(!task.hint){task.hint=true;task.auto=auto}renderHint()}
function check(ev){if(!task||task.state!=='run')return;const its=task.items;
 for(let i=0;i<its.length;i++){const it=its[i];if(it.done)continue;if(task.order&&i>0&&!its[i-1].done)break;if(match(it,ev,i)){it.done=true;break}if(task.order)break}
 dots();if(task.hint)renderHint();if(its.every(i=>i.done))complete()}
function match(it,ev,i){if(it.k!==ev.k)return false;
 if(it.k==='pf'){if(it.key!==ev.key)return false;if(task.rel&&i===1){const a=task.items[0].b,b=ev.b;if(!a)return false;
   if(task.rel==='obok'){if(Math.abs((a.x0+a.w/2)-(b.x0+b.w/2))>a.w/2+b.w/2+8||Math.abs((a.y0+a.h)-(b.y0+b.h))>4)return false}
   else if(b.y0+b.h>a.y0+3||b.x0+b.w<a.x0||b.x0>a.x0+a.w)return false}it.b=ev.b;return true}
 if(it.k==='mat'){if(it.m!==ev.m)return false;it.n=(it.n||0)+1;return it.n>=2}
 if(it.k==='tor')return ev.s>=(it.min||1)&&ev.s<=(it.max||5);if(it.k==='ev')return it.ev===ev.ev;return true}
Z.on('prefab',d=>check({k:'pf',key:d.key,b:d}));Z.on('paint',d=>check({k:'mat',m:d.m}));Z.on('tornado',d=>check({k:'tor',s:d.s}));Z.on('strength',d=>{if(Z.torn().length)check({k:'tor',s:d.s})});Z.on('rebuild',()=>check({k:'reb'}));['ext','found','machok','gameok','lightning','quake','storm','fire','flood','meteor'].forEach(e=>Z.on(e,()=>check({k:'ev',ev:e})));
function logTask(done,why){L.tasks.push({d:today(),lvl:P.lvl,cat:task.cat,n:task.items.length,text:task.text,done:done?1:0,why:why||'',rep:task.rep,hint:task.hint?(task.auto?'auto':'tak'):'nie',sec:Math.round(task.t/60)});saveL()}
function complete(){Z.emit('taskdone',{cat:task.cat,text:task.text});snrAdapt(task.rep===0&&!task.hint);logTask(true);task.state='done';const s=SRC[3];stars(s.x,s.y-10,22);bubble('done');say(pick(['Super, dziękuję!','Świetna robota!','Dzięki, mały inżynierze!']));chime();addPts(1);
 setTimeout(()=>{if(task&&task.state==='done'){task=null;closeBubble()}},3500)}
function endTask(why){if(!task)return;if(task.state==='run'){if(why==='czas')snrAdapt(false);logTask(false,why)}task=null;closeBubble()}
function chime(){if(!S.ctx||S.mute)return;const t=S.ctx.currentTime;[659,784,1047].forEach((f,j)=>Z.tone(t+j*.1,f,.07,.01,.4,'triangle',null,S.ls))}


// ---------- „Brygadzista w hałasie”: szum budowy przy poleceniach (SNR przybliżony) ----------
let nz=null,snrOk=0,snrBad=0;
function noiseOn(rep){if(!P.noiseCmd||P.lvl<2||!S.ctx||S.mute)return;const c=S.ctx;
 if(!nz){const s=c.createBufferSource();s.buffer=S.nb;s.loop=true;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=900;const g=c.createGain();g.gain.value=0;s.connect(f);f.connect(g);g.connect(S.ls);s.start();nz=g}
 const snr=10-2*(L.snr||0)+(rep?6:0),gain=.12*10**(-snr/20)/.117;nz.gain.setTargetAtTime(Math.min(1.2,gain),c.currentTime,.08)}
function noiseOff(){if(nz&&S.ctx)nz.gain.setTargetAtTime(0,S.ctx.currentTime+.3,.15)}
function snrAdapt(ok){if(!P.noiseCmd||P.lvl<2)return;if(ok){snrOk++;snrBad=0;if(snrOk>=3){L.snr=Math.min(5,(L.snr||0)+1);snrOk=0}}else{snrBad++;snrOk=0;if(snrBad>=2){L.snr=Math.max(0,(L.snr||0)-1);snrBad=0}}}

// ---------- maszyna dźwięków: rozróżnianie i pamięć sekwencji ----------
const PADS=[['Bęben','#b9472f','drum'],['Dzwonek','#c98a12','bell'],['Gwizdek','#2a7fae','whistle'],['Trąbka','#5f469f','horn']];
function padSnd(i){Z.audioInit();if(!S.ctx)return;const t=S.ctx.currentTime,d=S.ls;
 if(i===0){Z.tone(t,120,.35,.004,.32,'sine',55,d);Z.noise(t,'lowpass',500,1,.14,.003,.12,d)}
 else if(i===1){Z.tone(t,1320,.12,.003,.7,'sine',null,d);Z.tone(t,2640,.04,.003,.5,'sine',null,d)}
 else if(i===2){Z.tone(t,1500,.08,.03,.35,'sine',1650,d);Z.tone(t,1530,.05,.03,.35,'sine',1680,d)}
 else{Z.tone(t,233,.2,.05,.45,'triangle',null,d);Z.tone(t,466,.06,.05,.4,'sine',null,d);Z.tone(t,699,.03,.05,.35,'sine',null,d)}}
const LEN0={1:1,2:2,3:3,4:3},LMIN={1:1,2:1,3:2,4:2},LMAX={1:2,2:4,3:5,4:6};
const M={open:false,phase:'free',seq:[],inp:[],tries:0,rep:0,streak:0,miss:0,vis:false,timers:[]};
const mc=$('#machine .card');
mc.innerHTML=`<div class="mtop"><h2>Maszyna dźwięków</h2><button data-a="close" aria-label="Zamknij">${sv2('x')}</button></div>
<button class="play" data-a="go">${sv2('ear')} Posłuchaj maszyny</button><div class="mdots"></div>
<div class="pads">${PADS.map((p,i)=>`<button class="pad" data-p="${i}" style="background:${p[1]}">${sv2(p[2],'')}${p[0]}</button>`).join('')}</div>`;
const curLen=()=>Math.max(LMIN[P.lvl],Math.min(LMAX[P.lvl],L.seqLen[P.lvl]||LEN0[P.lvl]));
function mdots(cur){const d=mc.querySelector('.mdots');if(M.phase==='free'){d.innerHTML='';return}d.innerHTML=M.seq.map((_,i)=>`<i class="${i<M.inp.length?'f':i===cur?'c':''}"></i>`).join('')}
function lit(i){const b=mc.querySelector(`[data-p="${i}"]`);b.classList.add('lit');setTimeout(()=>b.classList.remove('lit'),380)}
function playSeq(vis){M.phase='play';M.vis=M.vis||vis;M.timers.forEach(clearTimeout);M.timers=[];const gap=P.lvl<=2?950:780;mdots(-1);
 M.seq.forEach((p,i)=>M.timers.push(setTimeout(()=>{padSnd(p);if(vis)lit(p);mdots(i)},500+i*gap)));M.timers.push(setTimeout(()=>{M.phase='input';mdots(-1)},500+M.seq.length*gap))}
function newRound(){const n=curLen();M.seq=[];for(let i=0;i<n;i++){let p;do{p=(Math.random()*4)|0}while(i>=2&&p===M.seq[i-1]&&p===M.seq[i-2]);M.seq.push(p)}
 M.inp=[];M.tries=0;M.rep=0;M.vis=false;goBtn('Posłuchaj jeszcze raz');playSeq(P.lvl<=2)}
function goBtn(t){mc.querySelector('[data-a="go"]').innerHTML=sv2('ear')+' '+t}
mc.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;Z.audioInit();
 if(b.dataset.a==='close'){closeMachine();return}
 if(b.dataset.a==='go'){if(M.phase==='free')newRound();else if(M.phase==='input'){M.rep++;M.inp=[];playSeq(P.lvl<=2||M.rep>=2||M.tries>0)}return}
 if(b.dataset.p!==undefined){const i=+b.dataset.p;padSnd(i);lit(i);if(M.phase!=='input')return;M.inp.push(i);mdots(-1);if(M.inp.length===M.seq.length)evalSeq()}});
function evalSeq(){const ok=M.inp.every((v,i)=>v===M.seq[i]);const lvl=P.lvl;
 if(ok){L.seq.push({d:today(),lvl,len:M.seq.length,ok:1,tries:M.tries+1,rep:M.rep,vis:M.vis?1:0});M.streak++;M.miss=0;if(M.streak>=3){L.seqLen[lvl]=Math.min(LMAX[lvl],curLen()+1);M.streak=0}
  M.phase='free';mdots(-1);confetti();chime();addPts(1);Z.emit('machok',{});goBtn('Jeszcze raz!');saveL();return}
 if(M.tries===0){M.tries=1;M.inp=[];M.phase='play';M.timers.push(setTimeout(()=>playSeq(true),700));return}
 L.seq.push({d:today(),lvl,len:M.seq.length,ok:0,tries:2,rep:M.rep,vis:M.vis?1:0});M.miss++;M.streak=0;if(M.miss>=2){L.seqLen[lvl]=Math.max(LMIN[lvl],curLen()-1);M.miss=0}
 M.phase='free';mdots(-1);goBtn('Jeszcze raz!');saveL()}
function confetti(){for(let i=0;i<26;i++){const c=document.createElement('i');c.className='cf';c.style.left=Math.random()*100+'%';c.style.background=pick(['#ffc83d','#e0453a','#2a7fae','#2e9e5b','#5f469f']);c.style.setProperty('--dx',(Math.random()*120-60)+'px');c.style.animationDelay=Math.random()*.3+'s';mc.append(c);setTimeout(()=>c.remove(),2200)}}
function openMachine(){if(M.open)return;Z.audioInit();if(Z.isPaused()&&$('#menu').classList.contains('open'))Z.setPause(false);if(probe)endProbe(false);M.open=true;M.phase='free';goBtn('Posłuchaj maszyny');mdots(-1);
 $('#machine').classList.add('open');Z.setHold(true);Z.duck(1);Z.overlay='#machine';Z.closeOverlay=closeMachine;setTimeout(()=>mc.querySelector('[data-a="go"]').focus(),50)}
function closeMachine(){if(!M.open)return;M.timers.forEach(clearTimeout);M.open=false;M.phase='free';$('#machine').classList.remove('open');Z.setHold(false);Z.duck(-1);Z.overlay=null;Z.closeOverlay=null}

// ---------- nagrody: odblokowania z zabawy i z zadań ----------
const UNL=[[3,'gold','Nowość: złote klocki!'],[7,'rainbow','Nowość: tęczowe tornado!'],[12,'rocket','Nowość: rakieta!']];
function applyUnl(id){Z.unlocked.add(id);if(id==='gold')Z.addMat(15,'Złoto');if(id==='rocket')Z.addPf('rocket','Rakieta')}
L.unl.forEach(applyUnl);
function addPts(n){L.pts+=n;for(const[p,id,msg]of UNL)if(L.pts>=p&&!L.unl.includes(id)){L.unl.push(id);applyUnl(id);setTimeout(()=>{Z.toast(msg);chime()},800)}saveL()}
function milestone(id){if(L.ms[id])return;L.ms[id]=1;addPts(1)}
Z.on('tornado',()=>milestone('tornado'));Z.on('strength',d=>{if(d.s>=5&&Z.torn().length)milestone('tornado5')});Z.on('rebuild',()=>milestone('odbudowa'));Z.on('bomb',()=>milestone('bomba'));

// ---------- przyciski w rogu ----------
const corner=$('#corner'),bMech=document.createElement('button'),bMach=document.createElement('button');
bMech.className=bMach.className='t';bMech.innerHTML=sv2('wrench','')+'Mechanik';bMach.innerHTML=sv2('ear','')+'Słuchanie';
corner.prepend(bMech,bMach);bMech.addEventListener('click',()=>{const s=SRC[3];playSrc(s);mechTap()});bMach.addEventListener('click',()=>{if(Z.openHub)Z.openHub();else openMachine()});
function syncCorner(){bMech.style.display=bMach.style.display=P.on?'':'none'}
Z.onPadDown=()=>{Z.audioInit();if(offer){offer=null;startTask();return}if(task&&task.state==='run'){if(task.rep>0&&!task.hint)showHint(false);repeat();return}if(probe){ear.click();return}if(P.on)mechTap()};

// ---------- pętla modułu ----------
let tick=0,session=0,nextRest=0;
Z.hooks.step.push(()=>{updSrc();tick++;
 if(tick%60===0){const d=today();L.days[d]=(L.days[d]||0)+1;session++;if(tick%1800===0)saveL();
  if(P.limit&&session>=nextRest){nextRest=session+P.limit*60;const m=$('#restMsg');m.textContent='Czas na przerwę! Twoje miasto poczeka.';m.style.display='';Z.setPause(true)}}
 if(tick%120===0){if(Z.stats.destroyed>1500)milestone('burzyciel');if(Z.stats.placed>300)milestone('budowniczy')}
 if(task&&task.state==='run'){task.t++;if(!task.hint&&task.t===60*40){showHint(true);mech.classList.add('pulse')}if(task.t>60*150){say('Dobrze, wracamy do zabawy!');endTask('czas')}}
 if(offer&&++offer.t>60*20){offer=null;closeBubble()}
 if(task&&task.state==='run'||M.open||Z.gameOpen){const d=today();L.listen[d]=(L.listen[d]||0)+1/60}
 const left=!P.listenMin||(L.listen[today()]||0)<P.listenMin*60;
 const calm=left&&Z.mode!=='lab'&&P.on&&!task&&!offer&&!M.open&&!Z.gameOpen&&Z.torn().length===0&&S.ctx&&!S.mute&&!speaking;
 if(probe){probe.t++;if(P.visCue&&probe.t===60*7){probe.s.ring=90;probe.cue=true}if(probe.t>60*25)endProbe(false)}else if(calm&&--nextProbe<=0)startProbe();
 if(left&&Z.mode!=='adv'&&Z.mode!=='lab'&&P.on&&P.lvl>=2&&P.auto&&!task&&!offer&&!probe&&!M.open&&!Z.gameOpen&&Z.torn().length===0){if(++offerT>P.auto*3600){offerT=0;offer={t:0};bubble('offer');say('Hej, pomożesz mi?')}}});
$('#mPlay').addEventListener('click',()=>{$('#restMsg').style.display='none'});
nextRest=P.limit?P.limit*60:0;

// ---------- panel rodzica ----------
const menu=$('#menu'),main=$('#mainCard'),pc=document.createElement('div');pc.className='card';pc.id='parentCard';pc.style.display='none';menu.append(pc);
const ver=$('#ver'),mHub=document.createElement('button'),mMode=document.createElement('button'),mPar=document.createElement('button');
mHub.textContent='Zabawy w słuchanie';mMode.textContent='Zmień tryb gry';mPar.textContent='Panel rodzica';ver.before(mHub,mMode,mPar);
mHub.addEventListener('click',()=>{if(Z.openHub)Z.openHub();else openMachine()});mMode.addEventListener('click',()=>{if(Z.openStart)Z.openStart()});
let gate=0;mPar.addEventListener('click',showGate);
function showGate(){main.style.display='none';pc.style.display='';const a=3+(Math.random()*6|0),b=4+(Math.random()*6|0);gate=a+b;const o=[gate,gate+1+(Math.random()*3|0),gate-1-(Math.random()*3|0)].sort(()=>Math.random()-.5);
 pc.innerHTML=`<div class="mtop"><h2>Dla rodzica</h2><button data-a="back">Wróć</button></div><p style="font-size:20px;color:#1c2a3a">Ile to ${a} + ${b}?</p><div class="seg">${o.map(v=>`<button data-g="${v}" style="min-width:72px;font-size:20px">${v}</button>`).join('')}</div>`;pc.querySelector('[data-g]').focus()}
function showParent(v){main.style.display=v?'none':'';pc.style.display=v?'':'none';if(v){renderParent();pc.querySelector('button').focus()}else mPar.focus()}
const LV=[[1,'Odkrywca','Odkrywanie dźwięków i ich źródeł, bez poleceń'],[2,'Mały konstruktor','Polecenia z jednym elementem: „Postaw drzewo.”'],[3,'Budowniczy','Dwa elementy i kolejność: „Najpierw płot, potem drzewo.”'],[4,'Inżynier żywiołów','Trzy elementy, „obok”, „na nim”, sekwencje działań, dźwięk z zakłóceniem']];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function stats(){const cats=['1 element','2 elementy','kolejność','3 elementy','przestrzenne','przygoda'];
 const tr=cats.map(c=>{const a=L.tasks.filter(t=>t.cat===c);if(!a.length)return null;const d=a.filter(t=>t.done),bez=d.filter(t=>t.hint==='nie');return[c,a.length,d.length,bez.length,(a.reduce((s,t)=>s+t.rep,0)/a.length).toFixed(1)]}).filter(Boolean);
 const lens=[...new Set(L.seq.map(s=>s.len))].sort((a,b)=>a-b).map(n=>{const a=L.seq.filter(s=>s.len===n);return[n,a.length,a.filter(s=>s.ok&&s.tries===1&&!s.vis).length,a.filter(s=>s.ok&&(s.tries===2||s.vis)).length]});
 const ids={pies:'pies',ptak:'ptak',rower:'dzwonek roweru',mlotek:'młotek',syrena:'syrena'};
 const pr=Object.keys(ids).map(id=>{const a=L.probes.filter(p=>p.id===id);return[ids[id],a.length,a.filter(p=>p.ok&&!p.cue).length,a.filter(p=>p.ok&&p.cue).length]}).filter(r=>r[1]);
 const gn=Z.GNAMES||{};const gs=Object.keys(L.g).map(id=>{const a=L.g[id]||[];return[gn[id]||id,a.length,a.filter(r=>r.ok&&r.tries===1).length,a.filter(r=>r.ok&&r.tries>1).length,(L.glv[id]||0)+1]}).filter(r=>r[1]);
 const days=[...new Set([...Object.keys(L.days),...Object.keys(L.listen)])].sort().slice(-7).map(d=>[d,Math.round((L.days[d]||0)/60),Math.round((L.listen[d]||0)/60)]);return{tr,lens,pr,gs,days}}
function summary(){const s=stats(),o=['Żywiołowy Świat: zapis zabawy. To nie jest badanie ani diagnoza. Wyniki zależą od nastroju, zmęczenia, sprzętu i głośności.',`Poziom: ${LV[P.lvl-1][1]}`,P.noiseCmd?`Szum przy poleceniach: poziom ${L.snr||0}/5 (orientacyjnie SNR +${10-2*(L.snr||0)} dB, bez kalibracji)`:'Szum przy poleceniach: wyłączony',''];
 o.push('Polecenia (rodzaj: było / zrobione / bez obrazka / średnio powtórzeń):');s.tr.forEach(r=>o.push(`- ${r[0]}: ${r[1]} / ${r[2]} / ${r[3]} / ${r[4]}`));
 o.push('','Maszyna dźwięków (długość: rund / od razu bez świateł / z pomocą):');s.lens.forEach(r=>o.push(`- ${r[0]}: ${r[1]} / ${r[2]} / ${r[3]}`));
 o.push('','Zabawy w słuchanie (zabawa: rund / za pierwszym razem / po podpowiedzi / obecny stopień):');s.gs.forEach(r=>o.push(`- ${r[0]}: ${r[1]} / ${r[2]} / ${r[3]} / ${r[4]}`));
 o.push('','Szukanie źródła dźwięku (źródło: było / bez wskazówki / ze wskazówką):');s.pr.forEach(r=>o.push(`- ${r[0]}: ${r[1]} / ${r[2]} / ${r[3]}`));
 o.push('','Czas (dzień: cała gra min / zabawy słuchowe min):');s.days.forEach(r=>o.push(`- ${r[0]}: ${r[1]} / ${r[2]}`));return o.join('\n')}
const tbl=(h,rows)=>rows.length?`<div class="scroll"><table class="ptab"><tr>${h.map((x,i)=>`<th class="${i?'n':''}">${x}</th>`).join('')}</tr>${rows.map(r=>`<tr>${r.map((x,i)=>`<td class="${i?'n':''}">${esc(x)}</td>`).join('')}</tr>`).join('')}</table></div>`:'';
const tg=(k,t)=>`<button data-t="${k}" aria-pressed="${!!P[k]}">${t}</button>`;
const seg=(k,arr)=>`<div class="seg">${arr.map(([v,t])=>`<button data-s="${k}" data-v="${v}" aria-pressed="${P[k]===v}">${t}</button>`).join('')}</div>`;
function renderParent(){const s=stats(),vname=voice?`dostępny (${esc(voice.name)})`:'niedostępny w tej przeglądarce. Polecenia pokazują się wtedy od razu jako obrazki, a zabawy słowne są wyłączone';
 const any=s.tr.length+s.lens.length+s.pr.length+s.gs.length;
 pc.innerHTML=`<div class="mtop"><h2>Panel rodzica</h2><button data-a="back">Wróć</button></div>
 <h3>Poziom poleceń</h3><div class="lvls">${LV.map(([n,t,d])=>`<button data-lvl="${n}" aria-pressed="${P.lvl===n}">${t}<small>${d}</small></button>`).join('')}</div>
 <p>Dziecko nie widzi nazwy poziomu. Każda zabawa sama dobiera trudność: trudniej po 3 udanych próbach, łatwiej po 2 nieudanych, a po zejściu w dół są 2 łatwiejsze rundy na rozgrzewkę.</p>
 <h3>Zabawy słuchowe</h3>${tg('on','Włączone')}${tg('hintNow','Obrazek po 1,5 s')}${tg('visCue','Wskazówka przy szukaniu dźwięku')}${tg('noiseCmd','Szum budowy przy poleceniach')}
 <p>Szum budowy dodaje tło do poleceń mechanika i reguluje jego głośność krokami po 2 dB (od ok. +10 do 0 dB). To wartości przybliżone, bez kalibracji. Przy powtórce szum cichnie.</p>
 <p>Mechanik sam proponuje zadanie:</p>${seg('auto',[[0,'Nigdy'],[3,'Co ok. 3 min'],[6,'Co ok. 6 min']])}
 <p>Dzienny czas zabaw słuchowych, po którym gra przestaje je proponować (dziecko nadal może wybrać je samo):</p>${seg('listenMin',[[0,'Bez limitu'],[10,'10 min'],[15,'15 min'],[20,'20 min']])}
 <label style="margin-top:8px">Zwrot do dziecka <input type="text" id="pVoc" value="${esc(P.voc)}" maxlength="20"></label>
 <p>Głos polski: ${vname}. <button data-a="test">Posłuchaj próbki</button></p>
 <h3>Dźwięk</h3><label>Efekty i żywioły <input type="range" id="pFx" min="0" max="100" step="5" value="${Math.round(P.fxVol*100)}"></label><label>Głos i zabawy słuchowe <input type="range" id="pLs" min="0" max="100" step="5" value="${Math.round(P.lsVol*100)}"></label>${tg('muteThunder','Wycisz grzmoty')}
 <h3>Żywioły</h3>${tg('noBomb','Wyłącz bombę')}${tg('noTornado','Wyłącz tornado')}${tg('noFire','Wyłącz ogień')}${tg('noStorm','Wyłącz burzę')}${tg('noFlood','Wyłącz powódź')}${tg('noQuake','Wyłącz trzęsienie')}${tg('noMeteor','Wyłącz meteoryt')}
 <h3>Czas gry</h3><p>Przypomnienie o przerwie:</p>${seg('limit',[[0,'Bez'],[15,'15 min'],[30,'30 min'],[45,'45 min'],[60,'60 min']])}
 <h3>Zapis zabawy</h3><p>To zapis zabawy, a nie badanie. Wyniki zależą od nastroju, zmęczenia, sprzętu i głośności. Dane są tylko na tym urządzeniu: bez serwera, bez analityki. Możesz je pokazać logopedzie jako obserwację.</p>
 ${any?'':'<p>Jeszcze brak danych.</p>'}
 ${tbl(['Polecenia','Było','Zrobione','Bez obrazka','Powtórzeń'],s.tr)}
 ${tbl(['Zabawa','Rund','Za 1. razem','Z podpowiedzią','Stopień'],s.gs)}
 ${tbl(['Maszyna: długość','Rund','Od razu','Z pomocą'],s.lens)}
 ${tbl(['Szukanie dźwięku','Było','Znalazł','Ze wskazówką'],s.pr)}
 ${tbl(['Dzień','Gra (min)','Słuchanie (min)'],s.days)}
 <button data-a="adv">Przygody od początku</button><button data-a="copy">Kopiuj podsumowanie</button><button data-a="json">Kopiuj dane (JSON)</button><button data-a="clear">Usuń wszystkie dane</button>
 <details><summary><b>Słuchamy razem: co pomaga na co dzień</b></summary>
 <p><b>Zanim powiesz:</b> zdobądź uwagę (imię, kontakt wzrokowy), mów twarzą do dziecka, z bliska. Wycisz telewizor i radio.</p>
 <p><b>Jak mówisz:</b> krótko, trochę wolniej, z pauzami między częściami. Akcentuj słowa kluczowe. Mów w kolejności, w jakiej trzeba coś zrobić.</p>
 <p><b>Gdy nie zrozumiał:</b> najpierw powtórz, potem powiedz to prościej innymi słowami. Poproś, żeby powiedział własnymi słowami, co ma zrobić.</p>
 <p><b>Obraz pomaga:</b> obrazkowy plan dnia, gest, pokazanie. Zapowiadaj temat i nowe słowa.</p>
 <p><b>Przedszkole i szkoła:</b> miejsce blisko nauczyciela, z dala od okna, drzwi i wentylacji. Polecenia powtarzane indywidualnie, przerwy po dłuższym słuchaniu. Zapytaj audiologa o system FM (mikrofon zdalny).</p>
 <p><b>W domu:</b> ciche miejsce do zabaw przy stole, dywan i zasłony zmniejszają pogłos. Czytajcie razem i bawcie się rymami i sylabami. Po grze porozmawiajcie o tym, co Czarek zbudował.</p></details>
 <details><summary><b>Co warto skonsultować ze specjalistą</b></summary>
 <p><b>Audiolog lub foniatra:</b> pełne badanie słuchu (audiometria, tympanometria). Testy przetwarzania słuchowego są wiarygodne zwykle od ok. 7 lat. Zapytaj, czy wskazany jest trening przestrzenny lub dychotyczny, system FM i kiedy powtórzyć ocenę.</p>
 <p><b>Logopeda lub neurologopeda:</b> rozumienie języka, słownictwo, świadomość fonologiczna, artykulacja. Trudności „słuchowe” bywają trudnościami językowymi.</p>
 <p><b>Psycholog (poradnia psychologiczno-pedagogiczna):</b> uwaga i pamięć robocza.</p>
 <p>Przed wykupieniem płatnych metod (np. Tomatis, Johansen, Warnke, Neuroflow) zapytaj o badania z losową grupą kontrolną. W przeglądach nie znaleziono dla nich mocnych dowodów.</p></details>
 <details><summary><b>Bezpieczna głośność i sprzęt</b></summary>
 <p>Ustaw głośność tak, żeby rozmowa średnią głośnością była wyraźnie słyszalna z ok. 1 m. W słuchawkach wybieraj modele dla dzieci z ogranicznikiem (zwykle 85 dB) i zacznij od połowy zakresu. Gra ma kompresor na wyjściu, ale nie zna rzeczywistej głośności głośników.</p>
 <p>„Gdzie to?” działa najlepiej w słuchawkach. Przy głośnikach tylko lewo/prawo. „Ile uderzeń?” najlepiej na przewodowym sprzęcie, bez Bluetooth.</p>
 <p>W grze celowo nie ma treningu dychotycznego ani przestrzennego typu LiSN, filtrowanej muzyki ani „pomiarów słuchu”. Wymagają one diagnozy i kontrolowanych warunków.</p></details>`}
pc.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.a==='back'){showParent(false);return}
 if(d.g!==undefined){if(+d.g===gate){gate=0;showParent(true)}else showGate();return}
 if(d.lvl){P.lvl=+d.lvl;if(task)endTask('zmiana poziomu')}
 if(d.t){P[d.t]=!P[d.t];if(d.t==='on'){syncCorner();if(!P.on){endTask('wyłączone');if(probe)endProbe(false)}}applyDis()}
 if(d.s){P[d.s]=+d.v;if(d.s==='auto')offerT=0;if(d.s==='limit')nextRest=session+P.limit*60}
 if(d.a==='adv'){if(Z.resetAdventure)Z.resetAdventure();Z.toast('Przygody zaczną się od początku');return}
 if(d.a==='test'){Z.audioInit();if(!say(`${P.voc||'Cześć'}, postaw drzewo.`))Z.toast('Brak polskiego głosu w tej przeglądarce');return}
 if(d.a==='copy'||d.a==='json'){const t=d.a==='copy'?summary():JSON.stringify({ustawienia:P,zapis:L},null,1);try{navigator.clipboard.writeText(t).then(()=>Z.toast('Skopiowane'),()=>Z.toast('Nie udało się skopiować'))}catch(err){Z.toast('Nie udało się skopiować')}return}
 if(d.a==='clear'){if(b.dataset.arm){Object.assign(L,{tasks:[],seq:[],probes:[],found:{},days:{},g:{},glv:{},listen:{},snr:0,seqLen:{}});saveL();Z.toast('Dane usunięte')}else{b.dataset.arm=1;b.textContent='Dotknij jeszcze raz';setTimeout(()=>{delete b.dataset.arm;b.textContent='Usuń wszystkie dane'},2500);return}}
 saveP();const f=document.activeElement;const sel=f&&f.dataset?(f.dataset.lvl?`[data-lvl="${f.dataset.lvl}"]`:f.dataset.t?`[data-t="${f.dataset.t}"]`:f.dataset.s?`[data-s="${f.dataset.s}"][data-v="${f.dataset.v}"]`:''):'';renderParent();if(sel){const n=pc.querySelector(sel);if(n)n.focus()}});
pc.addEventListener('input',e=>{if(e.target.id==='pVoc')P.voc=e.target.value.trim();if(e.target.id==='pFx'){P.fxVol=e.target.value/100;S.fxVol=P.fxVol;Z.applyVol()}if(e.target.id==='pLs'){P.lsVol=e.target.value/100;S.lsVol=P.lsVol;Z.applyVol()}saveP()});
new MutationObserver(()=>{if(!menu.classList.contains('open')&&pc.style.display!=='none')showParent(false)}).observe(menu,{attributes:true,attributeFilter:['class']});
syncCorner();
Object.assign(Z,{P,L,saveL,saveP,say,addPts,chime,SP,IC,sv2,stars,SRC,SND,pan,openMachine,customTask,endTask,today,hasVoice:()=>!!voice,
 task:()=>task,startProbeFor:id=>{const s=SRC.find(x=>x.id===id);if(s&&!probe){s.hide=0;startProbe(s)}},
 listenLeft:()=>!P.listenMin||(L.listen[today()]||0)<P.listenMin*60});
window.__sluch={P,L,SRC,startProbe,startTask,check:()=>task,openMachine,closeMachine,M,gen,summary,found,stats,customTask};
})();
