// Żywiołowy Świat — tryby gry: ekran startowy, Swobodna zabawa, Przygody z mechanikiem, Zabawy w słuchanie, Laboratorium.
(()=>{const Z=window.ZS;if(!Z||!Z.P)return;const $=s=>document.querySelector(s),L=Z.L,W=Z.W,H=Z.H;
Z.mode='free';
const IC={free:'<path d="M5 15 16 5l11 10"/><path d="M8 13v14h16V13"/><path d="M14 27v-7h4v7"/>',adv:'<path d="M20 5a6 6 0 0 0-6 8L5 22l5 5 9-9a6 6 0 0 0 8-6l-4 2-3-3 2-4z"/>',
 hub:'<path d="M10 13a6 6 0 1 1 12 0c0 4-4 5-4 9a3 3 0 0 1-6 0"/><path d="M14 13a2 2 0 1 1 4 0"/>',lab:'<path d="M12 4h8M13 4v9L6 26a2 2 0 0 0 2 3h16a2 2 0 0 0 2-3l-7-13V4"/><path d="M9 21h14"/>',
 snd:'<path d="M4 12h5l7-6v20l-7-6H4z"/><path d="M21 11c2 2 2 8 0 10M25 8c4 4 4 12 0 16"/>'};

// ---------- ekran startowy ----------
const st=document.createElement('div');st.id='start';st.setAttribute('role','dialog');$('#stage').append(st);
const MODES=[['free','Buduj i niszcz'],['adv','Przygody z mechanikiem'],['hub','Zabawy w słuchanie'],['lab','Laboratorium żywiołów']];
st.innerHTML=`<div class="card"><h2>Żywiołowy Świat</h2><div class="hgrid big">${MODES.map(([k,l])=>`<button class="ht" data-m="${k}"><svg viewBox="0 0 32 32">${IC[k]}</svg>${l}</button>`).join('')}</div>
 <p class="pnote"><button data-a="snd"><svg class="i" viewBox="0 0 32 32">${IC.snd}</svg>Próba dźwięku</button> Rodzicu: przed pierwszą zabawą ustaw wygodną głośność. Rozmowa średnią głośnością powinna być wyraźna z ok. 1 m.</p></div>`;
function openStart(){if(Z.closeHub)Z.closeHub();if(Z.closeGame)Z.closeGame();if(Z.isPaused()&&$('#menu').classList.contains('open'))Z.setPause(false);st.classList.add('open');Z.setHold(true);Z.overlay='#start';Z.closeOverlay=()=>pickMode(Z.mode==='lab'?'lab':Z.mode);setTimeout(()=>st.querySelector('.ht').focus(),60)}
function closeStart(){st.classList.remove('open');Z.setHold(false);Z.overlay=null;Z.closeOverlay=null}
st.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;Z.audioInit();
 if(b.dataset.a==='snd'){const s=Z.SRC[0];Z.SND.pies(W*.25);setTimeout(()=>Z.SND.rower(W*.75),800);setTimeout(()=>{if(!Z.say('Cześć! Tak brzmi mój głos.'))Z.toast('Brak polskiego głosu: polecenia będą obrazkami')},1700);return}
 if(b.dataset.m)pickMode(b.dataset.m)});
function pickMode(m){closeStart();const was=Z.mode;if(Z.task&&Z.task())Z.endTask('zmiana trybu');
 if(m==='lab'){if(was!=='lab')buildLab();Z.mode='lab';Z.toast('Sprawdź, co wytrzyma wiatr, wodę, ogień i uderzenia');return}
 if(was==='lab')Z.setWorld('saved',true);
 if(m==='adv'){Z.mode='adv';advNext=120;Z.toast('Przygody z mechanikiem')}else Z.mode='free';
 if(m==='hub')Z.openHub()}

// ---------- laboratorium ----------
const LAB=[[5,'drewno'],[6,'cegła'],[7,'beton'],[8,'metal'],[9,'szkło'],[10,'liście']];let labX=[];
function buildLab(){Z.setWorld('meadow',false);labX=[];LAB.forEach(([m],k)=>{const cx=28+k*33,top=Z.gTop[cx];labX.push([cx,m]);
  for(let y=top-26;y<top;y++)for(let x=cx-4;x<cx+4;x++){const i=y*W+x;if(!Z.grid[i])Z.grid[i]=m}});Z.structCheck(true);Z.plan.set(Z.grid)}
Z.hooks.draw.push((ctx,X,Y,sc,dpr)=>{if(Z.mode!=='lab')return;ctx.font=`600 ${Math.max(11,sc*2.6)}px Rubik,system-ui,sans-serif`;ctx.textAlign='center';
 labX.forEach(([cx,m],k)=>{const y=Z.gTop[cx]-30;ctx.fillStyle='rgba(28,42,58,.75)';const t=LAB[k][1],w=ctx.measureText(t).width+12*dpr;ctx.fillRect(X(cx)-w/2,Y(y)-sc*3.2,w,sc*4.2);ctx.fillStyle='#fff';ctx.fillText(t,X(cx),Y(y))})});

// ---------- przygody z mechanikiem ----------
const dis=k=>!!(Z.disabled&&Z.disabled[k]);
function treeX(){for(let x=100;x<W-3;x++){for(let y=0;y<H;y++){const m=Z.grid[y*W+x];if(m===10)return[x,y+2];if(m)break}}return[118,80]}
const Q=[
 {text:'Postaw domek.',items:[{k:'pf',key:'houseWood'}]},
 {text:'Zrób tornado.',items:[{k:'tor',min:1}],need:'tornado'},
 {text:'Ojej! Odbuduj miasto.',items:[{k:'reb'}]},
 {text:'Zbuduj ścianę z betonu.',items:[{k:'mat',m:7}]},
 {text:'Zrób bardzo silne tornado. Czy ściana wytrzyma?',items:[{k:'tor',min:4}],need:'tornado'},
 {text:'Coś szczeka. Znajdź to!',items:[{k:'ev',ev:'found'}],probe:'pies'},
 {text:'Pali się! Ugaś ogień wodą.',items:[{k:'ev',ev:'ext'}],need:'fire',setup(){const [x,y]=treeX();Z.elements.ignite(x,y,3);Z.setTool('zyw');Z.E.mode='water';Z.refreshSub()}},
 {text:'Zagraj ze mną na maszynie dźwięków.',items:[{k:'ev',ev:'machok'}]},
 {text:'Zbuduj dom z cegły, a obok drzewo.',items:[{k:'pf',key:'houseBrick'},{k:'pf',key:'tree'}],order:1,rel:'obok'},
 {text:'Zrób burzę i poczekaj na piorun.',items:[{k:'ev',ev:'lightning'}],need:'storm'},
 {text:'Zbuduj coś z metalu, a potem zrób tornado.',items:[{k:'mat',m:8},{k:'tor',min:1}],order:1,need:'tornado'},
 {text:'Woda się podnosi! Zbuduj tamę z klocków.',items:[{k:'mat',m:6}],need:'flood',setup(){Z.E.flood=true;Z.refreshSub()}},
 {text:'Teraz odbuduj całe miasto.',items:[{k:'reb'}],setup(){}}];
Z.EVIC={found:IC.hub,ext:'<path d="M16 4c4 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z"/>',machok:'<path d="M12 24V8l14-3v16"/><circle cx="9" cy="24" r="3"/><circle cx="23" cy="21" r="3"/>',
 lightning:'<path d="M9 18a6 6 0 1 1 3-11 7 7 0 0 1 13 3 5 5 0 0 1-1 8z"/><path d="M17 18l-3 6h4l-2 5"/>',gameok:IC.hub};
let advNext=0,probeT=0;
function curQ(){let i=L.adv||0;while(i<Q.length&&Q[i].need&&dis(Q[i].need))i++;return i<Q.length?i:-1}
function startQuest(){const i=curQ();if(i<0){finale();return}const q=Q[i];Z.customTask({text:q.text,items:q.items.map(x=>({...x})),order:q.order,rel:q.rel,setup:q.setup,qi:i,cat:'przygoda'});if(q.probe)setTimeout(()=>Z.startProbeFor(q.probe),2500)}
function finale(){if(L.adv===999)return;L.adv=999;Z.saveL();Z.chime();const s=Z.SRC[3];Z.stars(s.x,s.y-10,40);Z.say(`${Z.P.voc||'Brawo'}, jesteś inżynierem żywiołów! Dziękuję za pomoc.`);Z.toast('Wszystkie przygody ukończone!');Z.addPts(3)}
Z.on('taskdone',d=>{if(Z.mode==='adv'&&d.cat==='przygoda'){const i=curQ();L.adv=i<0?Q.length:i+1;Z.saveL();if(L.adv>=Q.length)setTimeout(finale,3800);else advNext=60*15}});
Z.hooks.step.push(()=>{if(Z.mode!=='adv'||L.adv===999)return;const t=Z.task&&Z.task();
 if(!t&&advNext>0&&--advNext===0)startQuest();if(!t&&advNext===0)advNext=60*20;
 if(t&&t.cat==='przygoda'){const q=Q[t.qi];if(q&&q.probe&&++probeT>60*20){probeT=0;Z.startProbeFor(q.probe)}}});
Object.assign(Z,{openStart,pickMode,resetAdventure:()=>{L.adv=0;Z.saveL()}});
openStart();
window.__tryby={Q,pickMode,openStart,startQuest,curQ};
})();
