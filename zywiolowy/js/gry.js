// Żywiołowy Świat — „Zabawy w słuchanie”: mini-gry oparte na przeglądzie wiedzy (raport w dokumencie projektu).
// Wysoko–nisko i Długo–krótko (porządkowanie czasowe), Ile uderzeń? (przerwy w dźwięku), Gdzie to? (lokalizacja),
// Sylaby, Składanie słów, Rymy, Pierwszy dźwięk (świadomość fonologiczna po polsku).
// Wspólne zasady: bez ocen, po pomyłce powtórka z podpowiedzią, po drugiej — pokazanie odpowiedzi; trudniej po 3 udanych,
// łatwiej po 2 nieudanych + 2 łatwiejsze rundy na rozgrzewkę.
(()=>{const Z=window.ZS;if(!Z||!Z.P)return;const $=s=>document.querySelector(s),S=Z.S,P=Z.P,L=Z.L,W=Z.W;
const rnd=Math.random,pick=a=>a[(rnd()*a.length)|0],shuf=a=>a.map(v=>[rnd(),v]).sort((x,y)=>x[0]-y[0]).map(v=>v[1]);
const SP2={kot:{r:["k...k.","kk.kk.","kyky..","kkkk..",".kkk.k","kkkkkk","kkkk.."],c:{k:'#6b6f7a',y:'#f0d24a'}},
 smok:{r:[".....ggg.",".....gyg.","..g..ggg.",".ggggggg.","gggggggg.",".gggggg..",".g.g.g.g."],c:{g:'#3f9e4d',y:'#ffffff'}},
 mak:{r:[".rrr.","rrkrr",".rrr.","..g..","..g.g","..gg.","..g.."],c:{r:'#e0453a',k:'#2b2222',g:'#3f9e4d'}},
 zaba:{r:[".y...y.","yyy.yyy","ggggggg","gg.g.gg",".ggggg.","g.g.g.g"],c:{y:'#ffffff',g:'#4caf50'}}};
function sprite(sp,h=64){const w=sp.r[0].length,hh=sp.r.length,c=document.createElement('canvas');c.width=w;c.height=hh;const x=c.getContext('2d');sp.r.forEach((r,y)=>[...r].forEach((ch,i)=>{if(ch!=='.'){x.fillStyle=sp.c[ch];x.fillRect(i,y,1,1)}}));c.style.height=h+'px';return c}
const WD={domek:{s:['do','mek'],pf:'houseWood'},drzewo:{s:['drze','wo'],pf:'tree'},latarnia:{s:['la','tar','nia'],pf:'lamp'},płot:{s:['płot'],pf:'fence'},wieża:{s:['wie','ża'],pf:'tower'},
 rakieta:{s:['ra','kie','ta'],pf:'rocket'},blok:{s:['blok'],pf:'block'},pies:{s:['pies'],sp:'dog'},ptak:{s:['ptak'],sp:'bird'},rower:{s:['ro','wer'],sp:'bike'},tornado:{s:['tor','na','do'],ic:'tornado'},
 kot:{s:['kot'],sp2:'kot'},smok:{s:['smok'],sp2:'smok'},mak:{s:['mak'],sp2:'mak'},młotek:{s:['mło','tek'],ic:'hammer'},dzwonek:{s:['dzwo','nek'],ic:'bell'},bęben:{s:['bę','ben'],ic:'drum'},trąbka:{s:['trąb','ka'],ic:'horn'},gwizdek:{s:['gwiz','dek'],ic:'whistle'}};
function pic(w,h=64){const d=WD[w];if(d.pf){const p=Z.PF[d.pf],c=Z.thumb(p.w,p.h,(x,y)=>p.c[y*p.w+x]);c.style.height=h+'px';c.style.width='auto';return c}
 if(d.sp)return sprite(Z.SP[d.sp],h);if(d.sp2)return sprite(SP2[d.sp2],h);const s=document.createElement('span');s.innerHTML=d.ic==='tornado'||d.ic==='hammer'?Z.svg(d.ic):`<svg viewBox="0 0 32 32">${Z.IC[d.ic]}</svg>`;const g=s.firstChild;g.style.width=g.style.height=h+'px';return g}
const ICG={up:'<path d="M16 26V6M8 14l8-8 8 8"/>',down:'<path d="M16 6v20M8 18l8 8 8-8"/>',left:'<path d="M26 16H6M14 8l-8 8 8 8"/>',right:'<path d="M6 16h20M18 8l8 8-8 8"/>',mid:'<circle cx="16" cy="16" r="6"/>',
 long:'<path d="M3 16h26"/>',short:'<path d="M12 16h8"/>',one:'<path d="M10 8l6 4-6 4M16 12l8 14"/>',two:'<path d="M4 8l5 3-5 3M9 11l6 12M17 8l5 3-5 3M22 11l6 12"/>',
 syl:'<path d="M6 26h20M8 26V18h7v8M17 26V12h7v14"/>',abc:'<path d="M5 24l5-14 5 14M7 19h6M18 10h5a3 3 0 0 1 0 6h-5zM18 16h6a4 4 0 0 1 0 8h-6z"/>',rhyme:'<path d="M6 10h12M6 16h12M6 22h8M22 20a3 3 0 1 0 3 3V9l4-1"/>',
 puzzle:'<path d="M6 6h8a3 3 0 0 1 6 0h6v8a3 3 0 0 1 0 6v6H6z"/>',ear:'<path d="M10 13a6 6 0 1 1 12 0c0 4-4 5-4 9a3 3 0 0 1-6 0"/><path d="M14 13a2 2 0 1 1 4 0"/>',note:'<path d="M12 24V8l14-3v16"/><circle cx="9" cy="24" r="3"/><circle cx="23" cy="21" r="3"/>',x:'<path d="M9 9l14 14M23 9 9 23"/>'};
const svgE=(k,size)=>{const s=document.createElement('span');s.innerHTML=`<svg viewBox="0 0 32 32" aria-hidden="true">${ICG[k]}</svg>`;const g=s.firstChild;if(size)g.style.width=g.style.height=size+'px';return g};

// ---------- mowa: sekwencje sylab i nazw ----------
let tq=[];const T=(f,ms)=>{const id=setTimeout(f,ms);tq.push(id);return id},clearT=()=>{tq.forEach(clearTimeout);tq=[]};
function sayList(parts,gap,cb){let k=0;const next=()=>{if(!G)return;if(k>=parts.length){cb&&cb();return}const p=parts[k++];if(typeof p==='function'){p();T(next,gap);return}Z.say(p,()=>T(next,gap))};next()}

// ---------- dźwięki zabaw ----------
const now=()=>S.ctx.currentTime;
function beep(t,f,d,v=.16,type='sine'){Z.tone(t,f,v,.01,Math.max(.03,d-.01),type,null,S.ls)}
function burst(t,dur,peak=.22){const c=S.ctx,s=c.createBufferSource();s.buffer=S.nb;const f=c.createBiquadFilter();f.type='lowpass';f.frequency.value=4000;const g=c.createGain();
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(peak,t+.003);g.gain.setValueAtTime(peak,t+dur-.003);g.gain.linearRampToValueAtTime(0,t+dur);s.connect(f);f.connect(g);g.connect(S.ls);s.start(t,rnd()*.4);s.stop(t+dur+.02)}

// ---------- definicje zabaw ----------
const PST=[{n:2,isi:300,r:1.275},{n:3,isi:300,r:1.275},{n:3,isi:200,r:1.275},{n:3,isi:200,r:1.2},{n:3,isi:200,r:1.16}];
const DST=[{n:2,isi:300},{n:3,isi:300},{n:3,isi:200},{n:4,isi:200}];
const GAPS=[80,60,45,35,25,20,15];
const RH=[['płot','kot'],['blok','smok'],['ptak','mak']];
const FIRST={p:['pies','ptak','płot'],b:['blok','bęben'],t:['tornado','trąbka'],d:['domek','drzewo'],m:['mak','młotek'],s:['smok'],r:['rower','rakieta'],k:['kot'],w:['wieża'],l:['latarnia'],g:['gwizdek']};
const VOI={p:'b',b:'p',t:'d',d:'t',k:'g',g:'k'};
const ini=w=>Object.keys(FIRST).find(k=>FIRST[k].includes(w));
const seqOf=n=>{const a=[];for(let i=0;i<n;i++)a.push(rnd()<.5?0:1);if(n>1&&a.every(v=>v===a[0]))a[n-1]=1-a[0];return a};
const DEF={
 pitch:{nm:'Wysoko – nisko',ic:'up',max:PST.length-1,seq:true,
  make(lv){const s=PST[lv];return{...s,ans:seqOf(s.n)}},
  choices(){return[{v:0,el:sprite(Z.SP.bird,56),l:'Wysoko'},{v:1,el:sprite(SP2.zaba,48),l:'Nisko'}]},
  pad(G,v){beep(now(),v?880:880*G.item.r,.2)},
  play(G,sup,cb){const t0=now()+.4,st=(200+G.item.isi)/1000;G.item.ans.forEach((v,i)=>{beep(t0+i*st,v?880:880*G.item.r,.2);if(sup)T(()=>lit(v),400+i*st*1000)});T(cb,400+G.item.ans.length*st*1000)}},
 dur:{nm:'Długo – krótko',ic:'long',max:DST.length-1,seq:true,
  make(lv){const s=DST[lv];return{...s,ans:seqOf(s.n)}},
  choices(){return[{v:0,el:svgE('long',56),l:'Długi'},{v:1,el:svgE('short',56),l:'Krótki'}]},
  pad(G,v){beep(now(),1000,v?.2:.5,.14,'triangle')},
  play(G,sup,cb){let t=.4;const t0=now();G.item.ans.forEach(v=>{const d=v?.2:.5;beep(t0+t,1000,d,.14,'triangle');if(sup){const tt=t;T(()=>lit(v),tt*1000)}t+=d+G.item.isi/1000});T(cb,t*1000)}},
 gap:{nm:'Ile uderzeń?',ic:'two',max:GAPS.length-1,
  make(lv){return{g:GAPS[lv],ans:rnd()<.5?1:2}},
  choices(){return[{v:1,el:svgE('one',56),l:'Jedno'},{v:2,el:svgE('two',56),l:'Dwa'}]},
  play(G,sup,cb){const t=now()+.35,g=G.item.g/1000;if(G.item.ans===2){burst(t,.15);burst(t+.15+g,.15)}else burst(t,.3+g);T(cb,400+(300+G.item.g))}},
 loc:{nm:'Gdzie to?',ic:'left',max:4,
  make(lv){const opts=lv>=2?['L','M','R']:['L','R'],ans=pick(opts),p={L:-1,M:0,R:1}[ans]*(lv===1?.6:.85);return{ans,p,opts,src:pick(['pies','ptak','rower','mlotek']),dis:lv>=3?(lv===3?.05:.09):0}},
  choices(G){const m={L:['left','Lewo'],M:['mid','Środek'],R:['right','Prawo']};return G.item.opts.map(o=>({v:o,el:svgE(m[o][0],56),l:m[o][1]}))},
  play(G,sup,cb){const it=G.item,x=W/2+it.p/.85*(W/2);if(it.dis&&!sup)Z.noise(now(),'lowpass',700,.7,it.dis,.1,1.5,S.ls,it.p?-it.p:(rnd()<.5?-.8:.8));Z.SND[it.src](x);T(cb,1300)}},
 syl:{nm:'Sylaby',ic:'syl',max:2,voice:true,
  make(lv){const w=pick(Object.keys(WD));return{w,ans:WD[w].s.length}},
  stage(G,el){el.append(pic(G.item.w,96),blocks(0))},
  choices(){return[1,2,3].map(n=>({v:n,el:blocks(n,true),l:''}))},
  play(G,sup,cb){const w=G.item.w,s=WD[w].s;if(sup||G.lv===0){const parts=[];s.forEach((x,i)=>{parts.push(()=>litBlock(i));parts.push(x)});parts.push(w);sayList(parts,sup?380:300,cb)}else if(G.lv===1)sayList([w,w],500,cb);else sayList([w],0,cb)},
  ok(G,cb){const s=WD[G.item.w].s,parts=[];s.forEach((x,i)=>{parts.push(()=>litBlock(i));parts.push(x)});sayList(parts,250,cb)}},
 synth:{nm:'Składanie słów',ic:'puzzle',max:3,voice:true,
  make(lv){const many=Object.keys(WD).filter(w=>WD[w].s.length>1),w=pick(many),n=[2,3,3,4][lv],opts=shuf([w,...shuf(many.filter(x=>x!==w)).slice(0,n-1)]);return{w,ans:w,opts,gap:lv>=2?700:450}},
  choices(G){return G.item.opts.map(w=>({v:w,el:pic(w,64),l:''}))},
  play(G,sup,cb){sayList(WD[G.item.w].s,sup?220:G.item.gap,cb)},ok(G,cb){Z.say(G.item.w,cb)}},
 rhyme:{nm:'Rymy',ic:'rhyme',max:2,voice:true,
  make(lv){const pr=shuf(pick(RH)),w=pr[0],ans=pr[1],rhy=RH.flat();let pool=Object.keys(WD).filter(x=>!rhy.includes(x));if(lv>=2){const same=FIRST[ini(w)].filter(x=>x!==w&&x!==ans);pool=same.length?same.concat(pool):pool}
   pool=pool.filter(x=>x!==w&&x!==ans);const n=lv===0?2:3,opts=shuf([ans,...(lv>=2?pool.slice(0,n-1):shuf(pool).slice(0,n-1))]);return{w,ans,opts}},
  stage(G,el){el.append(pic(G.item.w,96))},choices(G){return G.item.opts.map(w=>({v:w,el:pic(w,64),l:''}))},
  play(G,sup,cb){const parts=[`${G.item.w}.`,'Co się z tym rymuje?'];if(G.lv<2||sup)G.item.opts.forEach((o,i)=>{parts.push(()=>lit(o));parts.push(o)});sayList(parts,350,cb)},
  ok(G,cb){Z.say(`${G.item.w}, ${G.item.ans}!`,cb)}},
 first:{nm:'Pierwszy dźwięk',ic:'abc',max:2,voice:true,
  make(lv){const keys=Object.keys(FIRST).filter(k=>FIRST[k].length>1),k=pick(keys),[w,ans]=shuf(FIRST[k]);let pool=Object.keys(WD).filter(x=>ini(x)&&ini(x)!==k);
   if(lv>=2&&VOI[k]&&FIRST[VOI[k]])pool=shuf(FIRST[VOI[k]]).concat(shuf(pool));else pool=shuf(pool);const n=lv===0?2:3,opts=shuf([ans,...pool.slice(0,n-1)]);return{w,ans,k,opts}},
  stage(G,el){el.append(pic(G.item.w,96))},choices(G){return G.item.opts.map(w=>({v:w,el:pic(w,64),l:''}))},
  play(G,sup,cb){const parts=[`Co zaczyna się tak jak ${G.item.w}?`];if(G.lv<2||sup)G.item.opts.forEach(o=>{parts.push(()=>lit(o));parts.push(o)});sayList(parts,350,cb)},
  ok(G,cb){const el=$('#game .gstage');const b=document.createElement('div');b.className='letter';b.textContent=G.item.k.toUpperCase()+' '+G.item.k;el.append(b);Z.say(`${G.item.w}, ${G.item.ans}!`,cb)}}};
Z.GNAMES=Object.assign({maszyna:'Maszyna dźwięków'},...Object.keys(DEF).map(k=>({[k]:DEF[k].nm})));
function blocks(n,small){const d=document.createElement('div');d.className='blk';const k=n||3;for(let i=0;i<k;i++){const b=document.createElement('i');if(!n)b.className='off';d.append(b)}if(small)d.style.transform='scale(.9)';return d}
function litBlock(i){const bs=[...document.querySelectorAll('#game .gstage .blk i')];bs.forEach((b,j)=>{if(j===i){b.classList.remove('off');b.classList.add('lit')}})}

// ---------- silnik zabaw ----------
const gm=document.createElement('div');gm.id='game';gm.setAttribute('role','dialog');gm.innerHTML=`<div class="card"><div class="mtop"><h2 class="gt"></h2><button data-a="close" aria-label="Zamknij"></button></div>
<button class="play" data-a="listen"></button><div class="gstage"></div><div class="mdots gd"></div><div class="gch"></div></div>`;$('#stage').append(gm);
gm.querySelector('[data-a=close]').append(svgE('x',24));gm.querySelector('[data-a=listen]').append(svgE('ear',30),' Posłuchaj');
let G=null;const st={};
function lvOf(id){const s=st[id]||(st[id]={ok:0,bad:0,warm:0}),lv=L.glv[id]||0;return s.warm>0?Math.max(0,lv-1):lv}
function adapt(id,ok){const s=st[id],D=DEF[id];if(ok){s.ok++;s.bad=0;if(s.warm>0)s.warm--;else if(s.ok>=3){L.glv[id]=Math.min(D.max,(L.glv[id]||0)+1);s.ok=0}}else{s.bad++;s.ok=0;if(s.bad>=2){L.glv[id]=Math.max(0,(L.glv[id]||0)-1);s.bad=0;s.warm=2}}}
function logR(ok,tries){const id=G.id;(L.g[id]=L.g[id]||[]).push({d:Z.today(),lv:G.lv,ok:ok?1:0,tries});if(L.g[id].length>300)L.g[id]=L.g[id].slice(-300);Z.saveL()}
function lit(v){const b=gm.querySelector(`.gc[data-v="${CSS.escape(String(v))}"]`);if(b){b.classList.add('lit');setTimeout(()=>b.classList.remove('lit'),420)}}
function dots(){const d=gm.querySelector('.gd');if(!G||!G.D.seq||G.phase==='done'){d.innerHTML='';return}d.innerHTML=G.item.ans.map((_,i)=>`<i class="${i<G.inp.length?'f':''}"></i>`).join('')}
function openGame(id){Z.audioInit();if(Z.closeHub)Z.closeHub();if(G)closeGame();const D=DEF[id];if(D.voice&&!Z.hasVoice()){Z.toast('Ta zabawa potrzebuje polskiego głosu w przeglądarce');return}
 if(Z.isPaused()&&$('#menu').classList.contains('open'))Z.setPause(false);G={id,D};gm.querySelector('.gt').textContent=D.nm;gm.classList.add('open');Z.setHold(true);Z.duck(1);Z.gameOpen=true;Z.overlay='#game';Z.closeOverlay=closeGame;
 T(newRound,350);setTimeout(()=>gm.querySelector('[data-a=listen]').focus(),60)}
function closeGame(){if(!G)return;clearT();try{speechSynthesis.cancel()}catch(e){}G=null;gm.classList.remove('open');Z.setHold(false);Z.duck(-1);Z.gameOpen=false;Z.overlay=null;Z.closeOverlay=null}
function newRound(){if(!G)return;clearT();G.lv=lvOf(G.id);G.tries=0;G.inp=[];G.item=G.D.make(G.lv);const sg=gm.querySelector('.gstage');sg.innerHTML='';if(G.D.stage)G.D.stage(G,sg);
 const ch=gm.querySelector('.gch');ch.innerHTML='';G.D.choices(G).forEach(c=>{const b=document.createElement('button');b.className='gc';b.dataset.v=c.v;b.append(c.el);if(c.l){const s=document.createElement('span');s.textContent=c.l;b.append(s)}ch.append(b)});present(false)}
function present(sup){if(!G)return;G.phase='play';G.inp=[];dots();G.D.play(G,sup,()=>{if(G&&G.phase==='play'){G.phase='input';dots()}})}
gm.addEventListener('click',e=>{const b=e.target.closest('button');if(!b||!G)return;Z.audioInit();
 if(b.dataset.a==='close'){closeGame();return}
 if(b.dataset.a==='listen'){if(G.phase==='input'||G.phase==='play'){clearT();try{speechSynthesis.cancel()}catch(err){}present(G.tries>0)}else if(G.phase==='done')newRound();return}
 if(b.classList.contains('gc')){const raw=b.dataset.v,v=isNaN(+raw)?raw:+raw;if(G.D.seq){G.D.pad(G,v);lit(v);if(G.phase!=='input')return;G.inp.push(v);dots();if(G.inp.length===G.item.ans.length)judge(G.inp.every((x,i)=>x===G.item.ans[i]));return}
  if(G.phase!=='input')return;judge(v===G.item.ans,b)}});
function judge(ok,b){if(!G)return;G.phase='done';
 if(ok){logR(true,G.tries+1);adapt(G.id,true);Z.addPts(1);Z.emit('gameok',{id:G.id});if(b)b.classList.add('right');Z.chime();confetti();const go=()=>T(newRound,1300);if(G.D.ok)G.D.ok(G,go);else go();return}
 if(G.tries===0){G.tries=1;T(()=>present(true),650);return}
 logR(false,2);adapt(G.id,false);const r=G.D.seq?null:gm.querySelector(`.gc[data-v="${CSS.escape(String(G.item.ans))}"]`);if(r)r.classList.add('right');
 if(G.D.seq){const a=G.item.ans;a.forEach((v,i)=>T(()=>{G&&G.D.pad(G,v);lit(v)},500+i*650));T(newRound,1200+a.length*650)}else if(G.D.ok)G.D.ok(G,()=>T(newRound,1400));else T(newRound,2000)}
function confetti(){const c=gm.querySelector('.card');for(let i=0;i<20;i++){const e=document.createElement('i');e.className='cf';e.style.left=rnd()*100+'%';e.style.background=pick(['#ffc83d','#e0453a','#2a7fae','#2e9e5b','#5f469f']);e.style.setProperty('--dx',(rnd()*120-60)+'px');c.append(e);setTimeout(()=>e.remove(),2000)}}

// ---------- centrum „Zabawy w słuchanie” ----------
const hub=document.createElement('div');hub.id='hub';hub.setAttribute('role','dialog');$('#stage').append(hub);
function openHub(){Z.audioInit();if(Z.isPaused()&&$('#menu').classList.contains('open'))Z.setPause(false);const v=Z.hasVoice();
 const tiles=[['maszyna',ICG.note,'Maszyna dźwięków',false],...Object.keys(DEF).map(k=>[k,ICG[DEF[k].ic],DEF[k].nm,DEF[k].voice&&!v])];
 hub.innerHTML=`<div class="card"><div class="mtop"><h2>Zabawy w słuchanie</h2><button data-a="close" aria-label="Zamknij"><svg class="i" viewBox="0 0 32 32">${ICG.x}</svg></button></div>
 ${Z.listenLeft()?'':'<p>Dziś było już sporo słuchania. Możesz zagrać jeszcze raz albo wrócić do budowania.</p>'}
 <div class="hgrid">${tiles.map(([id,ic,nm,off])=>`<button class="ht" data-g="${id}" ${off?'disabled':''}><svg viewBox="0 0 32 32">${ic}</svg>${nm}${off?'<small>potrzebny polski głos</small>':''}</button>`).join('')}</div></div>`;
 hub.classList.add('open');Z.setHold(true);Z.overlay='#hub';Z.closeOverlay=closeHub;setTimeout(()=>{const f=hub.querySelector('.ht:not([disabled])');f&&f.focus()},60)}
function closeHub(){if(!hub.classList.contains('open'))return;hub.classList.remove('open');Z.setHold(false);Z.overlay=null;Z.closeOverlay=null}
hub.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.a==='close'){closeHub();return}const g=b.dataset.g;if(!g)return;if(g==='maszyna'){closeHub();Z.openMachine()}else openGame(g)});
Object.assign(Z,{openHub,closeHub,openGame,closeGame});
window.__gry={DEF,openGame,closeGame,G:()=>G,newRound,WD,FIRST};
})();
