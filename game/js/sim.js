// js/sim.js - Little Moon Farm: the simulation: astronaut, rover, cat, farming, machines, power, rockets, belts
import { gm } from './state.js';
import { $, BL, D, H, WW, clamp, cv, over, rectDist, rnd } from './core.js';
import { ALL, CROPS, CYCLE, FURNI, GEAR, ITEMN, KEYS, LEAK, MACH, MATS, MCOL, O2KW, PART, PW, RECIPES, STK, WHY, WKIND, airMax, beds, busyWith, canPay, capOf, crateItems, daylight, fitN, genOf, hasHangar, hasPrinter, inGreen, isRoom, keeps, known, lifeUse, lightUse, live, lvl, mode, o2Can, o2Rate, o2avg, pay, powerCap, recipeName, rtgNow, seedCost, spr, sunOn, up, waterCap, worn } from './data.js';
import { sfx } from './audio.js';
import {BIKE, BTN, BX, BY, CABLE, COT, CRATE, GH, GW, HULL, ITEMS, LAB, MELT, PADR, PLOT, PRINT, T, TL, WRECK, ahead, along, applyPos, cableLen, cellAt, cellX, cellY, cross, fitsOut, fitsRoom, genWorld, geo, gxOf, gyOf, hereNet, hopSpot, inCell, inLock, inRoom, indoorB, indoors, meteors, netInfo, nodeUnder, obj, owned, placeNew, regrid, relayout, relink, remap, shops, stepOut, sync, tileRect, unstick, wallAhead, landerHere, rocketRect, rebuild} from './world.js';
import { restorePlace, save } from './save.js';
import {currentXM,isXMach,ensureX,busyX,xBase,tickXMachines,XDEF as XDEFS} from './machines.js';
import { camT, camTY, rocketSmoke, size, skyH, wiltC } from './render.js';
import { float, hideCtx, hud, isOn, modal, near, no, panel, shopItem, sideOf, span, spotRect, use } from './ui.js';
import { ctxRect, dragItem, endMove, layMove } from './input.js';


// the starter shelter, and the link that makes it part of the base grid
export function pod(){return gm.S.objs.find(o=>o.k==='shelter');}

export function podR(){const o=pod();return o?[o]:[];}

export function links(){const o=pod();return o?[...gm.S.wires,['base','g'+o.id]]:gm.S.wires;}

export function homeXY(){const o=pod();return o?[o.x+22,o.y+o.h]:gm.S.lockOff?[108,196]:[gm.LK.ex,gm.LK.ey];}

export function path(px,py,r){const s=cellAt(px,py),prev=new Int32Array(GW*GH).fill(-1),d=new Int32Array(GW*GH),q=[s];prev[s]=s;let best=s,bs=1e9;
for(let h=0;h<q.length;h++){const c=q[h],i=c%GW,j=c/GW|0,sc=Math.max(0,rectDist(r,cellX(c),cellY(c))-8)*100+d[c];if(sc<bs){bs=sc;best=c;}if(sc===d[c])break;
for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const x=i+a,y=j+b;if(x<0||y<0||x>=GW||y>=GH)continue;const n=y*GW+x;if(gm.block[n]||prev[n]>=0)continue;if(a&&b&&(gm.block[j*GW+x]||gm.block[y*GW+i]))continue;prev[n]=c;d[n]=d[c]+1;q.push(n);}}
const o=[];let c=best;while(c!==s){o.unshift([cellX(c),cellY(c)]);c=prev[c];}
const out=[];let ax=px,ay=py,i=0;while(i<o.length){let j=o.length-1;if(j>i+60&&!clear(ax,ay,o[j][0],o[j][1]))j=i+60;while(j>i&&!clear(ax,ay,o[j][0],o[j][1]))j--;out.push(o[j]);[ax,ay]=o[j];i=j+1;}return out;}

export function clear(ax,ay,bx,by){const n=Math.ceil(Math.hypot(bx-ax,by-ay)/2);for(let i=1;i<=n;i++){const x=ax+(bx-ax)*i/n,y=ay+(by-ay)*i/n;for(const [u,v] of [[-3,-3],[3,-3],[-3,3],[3,3]])if(gm.block[cellAt(x+u,y+v)])return false;}return true;}

export function walk(e,dt,sp){let left=sp*dt;while(left>0&&e.path.length){const [x,y]=e.path[0],dx=x-e.x,dy=y-e.y,d=Math.hypot(dx,dy);if(Math.abs(dx)>1)e.dir=dx>0?1:-1;if(d<=left){e.x=x;e.y=y;e.path.shift();left-=d;}else{e.x+=dx/d*left;e.y+=dy/d*left;left=0;}}return !e.path.length;}

// ---------- game state ----------
export const P={x:140,y:180,dir:1,path:[],queue:[],cur:null,act:0,need:0,step:0,anim:0,suit:0,lock:null},V={x:212,y:148,dir:-1,path:[],job:null,cargo:0,load:0,wait:1},CAT={x:148,y:180,dir:1,path:[],wait:3,love:0};

export function puff(x,y,c,n=6,vy=-12){for(let i=0;i<n;i++)gm.parts.push({x,y,vx:rnd(-13,13),vy:rnd(vy,vy/3),l:rnd(.4,.9),c});if(gm.parts.length>250)gm.parts.splice(0,60);}


export const nodeLeft=i=>gm.NODES[i]?.dead?0:gm.S.mined[i]?gm.S.mined[i][0]:gm.NODES[i].m,homeTime=()=>Math.hypot(P.x-homeXY()[0],P.y-homeXY()[1])/(worn('boots')?72:47)*1.15,lowAir=()=>gm.oxy<Math.max(25,homeTime()+10);

export function craft(id,n=1){const r=RECIPES.find(a=>a[0]===id);if(!r||!known(id))return;const l=lvl(id);if(gm.S.job||l>=r[3].length||!canPay(r[3][l]))return;const c=r[3][l],max=Math.min(...Object.keys(c).map(k=>Math.floor((gm.S.mat[k]||0)/c[k])));n=Math.max(1,Math.min(n,max));if(max<1)return;for(let i=0;i<n;i++)pay(c);gm.S.job={id,t:8,n,done:0};gm.craftN=1;sfx('switch');save();hud();}

export function look(){const n=(WW+BL)/100,cx=Math.floor((P.x+BL)/100),cy=Math.floor(P.y/100);for(let y=cy-1;y<=cy+1;y++)for(let x=cx-2;x<=cx+2;x++)if(x>=0&&x<n&&y>=0&&y<H/100)gm.S.seen[y*n+x]=1;}


export function trouble(p){const l=[];if(!p.c)return l;if(gm.S.air<.5)l.push('air');if(p.g<1){if(p.m<=0)l.push('water');if(daylight()<=.5&&(gm.lampsOff||!mode(p.l??1)))l.push('bulb');}return l;}

export function tend(i,dt){const p=gm.S.plots[i];if(!p.c)return;const w=trouble(p),h=p.h??1;p.dry=w.includes('water')?(p.dry||0)+dt:0;p.dark=w.includes('bulb')?(p.dark||0)+dt:0;
const rate=Math.max(w.includes('air')?1/180:0,p.dry>60?1/180:0,p.dark>60?1/300:0);p.w=rate>0?1:0;
if(rate){p.h=h-rate*dt;const r=PLOT(i);if(h>=1&&gm.clock-gm.wiltMsg>8){gm.wiltMsg=gm.clock;float('Plants are withering: '+w.map(k=>WHY[k]).join(', '),r.x+12,r.y-14,'#ff9a90');sfx('no');}
if(Math.random()<dt*.5)gm.parts.push({x:r.x+rnd(4,20),y:r.y+4,vx:rnd(-5,5),vy:-6,l:.9,c:'#a87b3e'});
if(p.h<=0){p.x=p.c;p.c=null;p.g=0;p.m=0;p.h=1;p.w=0;puff(r.x+12,r.y+6,'#8a6a3f',10);float(CROPS[p.x].n+' withered',r.x+12,r.y-6,'#ff9a90');}}
else if(!w.length)p.h=Math.min(1,h+dt/60);}


export function spend(v,wx,wy){if(!v||!gm.started)return;hud();sfx('spend');
const chip=$('hud').firstElementChild,to=chip.getBoundingClientRect(),c=cv.getBoundingClientRect(),st=$('stage').getBoundingClientRect();if(!chip.animate)return;
const calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches;
chip.animate([{background:'#8a3f45'},{background:'#17132a'}],{duration:350});
const m=document.createElement('div');m.textContent='\u2212'+v;m.style.cssText=`position:fixed;left:${to.left+30}px;top:${to.bottom}px;color:#ff9a90;font-size:20px;pointer-events:none;z-index:20;text-shadow:0 2px 0 #120f20,0 0 4px #120f20`;document.body.append(m);
m.animate([{transform:'translateY(-6px)',opacity:1},{transform:calm?'translateY(-6px)':'translateY(8px)',opacity:1,offset:.6},{transform:calm?'translateY(-6px)':'translateY(22px)',opacity:0}],{duration:1100,fill:'forwards'});setTimeout(()=>m.remove(),1150);
if(calm)return;
const x0=to.left+18,y0=to.top+to.height/2,x1=clamp(c.left+(wx-gm.camX)/gm.VW*c.width,st.left+20,st.right-20),y1=clamp(c.top+(wy-gm.camY)/gm.VH*c.height,st.top+20,st.bottom-20),n=Math.min(8,1+Math.floor(v/10)),at=(x,y,k)=>`translate(${x-11}px,${y-11}px) scale(${k})`;
for(let i=0;i<n;i++){const el=document.createElement('img');el.src=spr('coin').toDataURL();el.alt='';el.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;image-rendering:pixelated;pointer-events:none;z-index:20;opacity:0';document.body.append(el);
el.animate([{transform:at(x0,y0,1),opacity:1},{transform:at((x0+x1)/2+rnd(-30,30),(y0+y1)/2+rnd(-20,20),1.1),opacity:1,offset:.5},{transform:at(x1,y1,.5),opacity:.9}],{duration:600,delay:i*60,easing:'ease-in'});setTimeout(()=>el.remove(),620+i*60);}}

export function payout(v){float('+'+v+' credits',332+D,130,'#ffe08a');gm.owed+=v;hud();
const calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,to=$('hud').firstElementChild.getBoundingClientRect(),c=cv.getBoundingClientRect(),st=$('stage').getBoundingClientRect();
const x0=clamp(c.left+(332+D-gm.camX)/gm.VW*c.width,st.left+20,st.right-20),y0=clamp(c.top+(145-gm.camY)/gm.VH*c.height,st.top+20,st.bottom-20),x1=to.left+18,y1=to.top+to.height/2,n=calm?0:Math.min(10,3+(v/12|0));let left=v;
const land=a=>{gm.owed-=a;left-=a;sfx('tink');const el=$('hud').firstElementChild;hud();if(el.animate)$('hud').firstElementChild.animate([{transform:'scale(1.3)',background:'#7a5a2e'},{transform:'scale(1)'}],{duration:260});};
if(!n||!document.body.animate){land(v);return;}
for(let i=0;i<n;i++){const part=i<n-1?Math.floor(v/n):v-Math.floor(v/n)*(n-1),el=document.createElement('img');el.src=spr('coin').toDataURL();el.alt='';el.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;image-rendering:pixelated;pointer-events:none;z-index:20;opacity:0';document.body.append(el);
const mx=x0+rnd(-60,60),my=y0+rnd(-60,0),at=(x,y,k)=>`translate(${x-11}px,${y-11}px) scale(${k})`;
const a=el.animate([{transform:at(x0,y0,.5),opacity:1},{transform:at(mx,my,1.3),opacity:1,offset:.35},{transform:at(x1,y1,.8),opacity:1}],{duration:900,delay:i*90,easing:'ease-in-out',fill:'forwards'});
let done=false;const end=()=>{if(done)return;done=true;el.remove();land(part);};a.onfinish=end;setTimeout(end,1100+i*90);}}


export function piped(a,b){return owned(a)&&owned(b)&&gm.S.pipes.some(p=>p.includes(a)&&p.includes(b));}


export function atmoStep(dt){const t=gm.S.setbar;if(gm.S.bar<t-.04)gm.genOn=true;if(gm.S.bar>=t||!o2Can()||gm.S.power<=0)gm.genOn=false;
if(gm.genOn){gm.S.bar=Math.min(t,gm.S.bar+o2Rate()*dt);gm.S.water=Math.max(0,gm.S.water-dt/20);}
gm.S.bar=Math.max(0,gm.S.bar-LEAK*gm.S.bar*dt-(gm.S.bar>t+.02?.03*dt:0));gm.S.air=Math.min(1,gm.S.bar);}

export function airWhy(){return!owned('o2gen')?'Place an oxygen generator.':!owned('wtank')?'Place a water tank.':!piped('wtank','o2gen')?'Pipe the water tank to the oxygen generator.':gm.S.water<=0?'The water tank is empty: bring ice to the melter.':gm.S.power<=0?'Pedal the bike to bring the power back.':'The oxygen generator is filling it up.';}


export function machines(dt){for(const id in MACH){const M=MACH[id],k=busyWith(id);if(!k){if(!Object.values(gm.S[M.in]).some(v=>v>0))gm.S.prog[id]=0;continue;}gm.S.prog[id]=(gm.S.prog[id]||0)+dt/M.t;if(gm.S.prog[id]>=1){gm.S.prog[id]=0;gm.S[M.in][k]-=M.need||1;gm.S[M.out][M.make[k]]=(gm.S[M.out][M.make[k]]||0)+1;}}tickXMachines(dt);}


export function logPower(dt){const v=[gm.useNow*60,(gm.genNow+pedalling())*60,gm.S.power/powerCap()*100];gm.S.pwa=gm.S.pwa||PW.map(()=>[0,0,0,0]);
PW.forEach((b,i)=>{const q=gm.S.pwa[i];v.forEach((x,k)=>q[k]+=x*dt);q[3]+=dt;if(q[3]<b.step)return;gm.S.pw[i].push([+(q[0]/q[3]).toFixed(1),+(q[1]/q[3]).toFixed(1),Math.round(q[2]/q[3])]);if(gm.S.pw[i].length>b.keep)gm.S.pw[i].shift();gm.S.pwa[i]=[0,0,0,0];});}

export function sim(dt){gm.S.t+=dt;const dl=daylight();const n=beds(),d={lamps:0,melt:0,drip:0,rover:0,drill:0,print:0};let lit=0;
for(let i=0;i<n;i++){const p=gm.S.plots[i];if(p.c&&p.g<1&&p.m>0&&dl<1&&mode(p.l??1)){d.lamps+=.07*(1-dl);lit++;}if(owned('p'+i)&&up('drip')&&mode(p.d??1))d.drip+=.01;}
if(up('rover')&&live('rover'))d.rover=.08;const mining=rigsDigging();if(mining.length)d.miner=.05*mining.length;if(!gm.away)d.room=lightUse();if(gm.S.job)d.print=1.2;for(const id in MACH)if(busyWith(id))d[id]=MACH[id].kw/60;for(const o of gm.S.objs)if(isXMach(o)&&gm.LINK.has('g'+o.id)&&busyX(o)){const b=xBase(o.k);if(o.k==='xprinter')d.print=(d.print||0)+1.2;else d[b]=(d[b]||0)+XDEFS[o.k].kw/60;}if(gm.S.res)d.lab=.25;
const melting=piped('melt','wtank')&&gm.S.ice>0&&gm.S.water+2<=waterCap()&&live('melt');if(melting)d.melt=.1;
const use=Object.values(d).reduce((a,b)=>a+b,0),ls=gm.away?0:lifeUse()+(gm.genOn?O2KW/60:0);gm.litBeds=lit;
let gen=0;for(const o of gm.S.objs)if(o.k==='solar'){o.dust=up('brush')?0:Math.min(1,o.dust+dt/1500);if(gm.LINK.has('g'+o.id))gen+=genOf(o,dl);}
gen+=rtgNow();
for(const n of gm.NETS){const f=netInfo(n),r=n.map(obj).filter(o=>o&&o.k==='bat'&&o.e<capOf(o));for(const o of r)o.e=Math.min(capOf(o),o.e+f.gen*dt/r.length);}
gm.cut=use>gen&&gm.S.power<(gm.cut?5:3); // the last 3 kWh are kept for air and the airlock
gm.draws=Object.assign(gm.cut?{}:d,{air:gm.away?0:lifeUse(),o2:!gm.away&&gm.genOn?O2KW/60:0});gm.net=gen-(gm.cut?0:use)-ls;gm.genNow=gen;gm.useNow=(gm.cut?0:use)+ls;gm.S.power=clamp(gm.S.power+gm.net*dt,0,powerCap());sync();
if(!gm.away)atmoStep(dt);
gm.lampsOff=gm.cut||gm.S.power<=0;const on=!gm.lampsOff;if(on)machines(dt);
if(melting&&on){gm.S.melt+=dt/4;if(gm.S.melt>=1){gm.S.melt=0;gm.S.ice--;gm.S.water+=2;}}
beltStep(dt,on?mining:[]);
for(let i=0;i<n;i++){const p=gm.S.plots[i];if(p.c&&p.g<1){if(p.m<=0&&owned('wtank')&&up('drip')&&mode(p.d??1)&&on&&gm.S.water>=1){gm.S.water--;p.m=1;}if(p.m>0&&gm.S.air>=.5&&(dl>.5||(on&&mode(p.l??1)))){p.g=Math.min(1,p.g+dt*(.8+.2*gm.S.bar)*(dl>.5&&inGreen(i)?1.5:1)/CROPS[p.c].time);p.m=Math.max(0,p.m-dt/60);}}}
if(!gm.away)for(let i=0;i<n;i++)tend(i,dt);
for(const k in gm.S.mined){const r=gm.S.mined[k],o=gm.NODES[k];if(!o){delete gm.S.mined[k];continue;}if(o.k!=='ice')continue;r[1]+=dt;if(r[1]>(o.k==='ice'?40:100)){r[1]=0;if(++r[0]>=o.m)delete gm.S.mined[k];}}
if(gm.S.res&&on){gm.S.res.t-=dt;if(gm.S.res.t<=0){const id=gm.S.res.id;gm.S.tech[id]=1;gm.S.res=null;if(CROPS[id]){gm.S.up[id]=1;gm.S.seed=id;}if(gm.started){sfx('buy');float('Discovered: '+recipeName(id),LAB.x+10,LAB.y-10,'#ffe08a');}}}
if(gm.S.job&&on){const j=gm.S.job,n=j.n||1;j.t-=dt;if(j.t<=0){const r=RECIPES.find(a=>a[0]===j.id),made=r[0]==='beds'?'bed':r[0];gm.S.out[made]=(gm.S.out[made]||0)+(STK[r[0]]||1);if(GEAR[r[0]])gm.S.up[r[0]]=1;j.done=(j.done||0)+1;if(j.done>=n)gm.S.job=null;else j.t+=8;if(gm.started){sfx('buy');float(r[1]+' printed!'+(n>1?` (${j.done}/${n})`:''),(up('printer')||!pod()?PRINT:pod()).x+10,(up('printer')||!pod()?PRINT:pod()).y-8,'#ffe08a');}}}
return on;}

export function plantAt(i,k){const p=gm.S.plots[i],c=seedCost(k);if(gm.S.cr<c)return false;gm.S.cr-=c;p.c=k;p.g=0;p.m=0;p.h=1;p.dry=0;p.dark=0;p.w=0;p.x=null;gm.S.st.plant++;return true;}

export function reap(i){const p=gm.S.plots[i],k=p.c;p.c=null;p.g=0;p.m=0;gm.S.st.harvest++;return k;}

export function catchUp(sec){sec=Math.min(sec,28800);gm.away=true;const c0=gm.S.cr,h0=gm.S.st.harvest;let rt=0,dark=0;for(let s=0;s<sec;s++){const on=sim(1);if(!on)dark++;rt++;if(up('rover')&&live('rover')&&on&&rt>=8){for(let i=0;i<beds();i++){const p=gm.S.plots[i];if(p.c&&p.g>=1){const k=reap(i);gm.S.cr+=CROPS[k].sell;gm.S.st.sold++;if(up('seeder'))plantAt(i,k);rt=0;break;}}}}
gm.away=false;let got='';if((gm.S.go&&gm.S.pad)||gm.S.flying||gm.S.buy){gm.S.cr+=gm.S.flying;if(gm.S.go){gm.S.cr+=gm.S.pad;gm.S.pad=0;if(gm.S.hold.lettuce)gm.S.ship++;gm.S.hold={};}gm.S.go=0;gm.S.flying=0;gm.RK={s:'idle',t:0};if(gm.S.buy)got=deliver();}
const pl=gm.S.plots.slice(0,beds()),ripe=pl.filter(p=>p.c&&p.g>=1).length,dry=pl.filter(p=>p.c&&p.g<1&&p.m<=0).length,empty=pl.filter((p,i)=>!p.c&&!p.x&&owned('p'+i)).length,l=[];const dcr=Math.round(gm.S.cr-c0);
if(got)l.push(`Your order arrived: ${got}.`);if(gm.S.st.harvest>h0)l.push(`The rover harvested ${gm.S.st.harvest-h0} crops.`);if(dcr)l.push(`Your balance changed by ${dcr>0?'+':''}${dcr} credits.`);if(ripe)l.push(`${ripe} ${ripe===1?'bed is':'beds are'} ready to harvest.`);if(dry)l.push(`${dry} ${dry===1?'bed is':'beds are'} waiting for water.`);if(empty)l.push(`${empty} ${empty===1?'bed is':'beds are'} empty.`);if(dark>60)l.push(`The lamps rested for ${Math.round(dark/60)} minutes without power.`);return l;}

export function addTask(t){gm.panned=false;if(P.queue.length>30)return;if([P.cur,...P.queue].some(q=>q&&q.k===t.k&&q.i===t.i&&t.k!=='go'))return;P.queue.push(t);sfx('tap');}

import {bindChest,currentChest} from './chests.js';
export function rectOf(t){return t.k==='chest'?t.o:t.k==='xmach'?t.o: t.k==='ent'?(t.i==='ship'?rocketRect():pod()||HULL):t.m?ITEMS[t.m]:t.k==='lab'?LAB:t.k==='store'?spotRect(t):t.k==='btn'?BTN:t.k==='hop'?hopSpot():t.k==='use'?ctxRect(t.id):t.k==='plot'?PLOT(t.i):t.k==='melt'?MELT:t.k==='pad'?PADR:t.k==='bike'?BIKE:t.k==='term'?spotRect(t):t.k==='ore'?gm.NODES[t.i]:t.k==='print'?PRINT:t.k==='crate'?CRATE:t.k==='build'?t:t.k==='wreck'?WRECK[t.i]:t.k==='wire'?obj(t.b==='base'?t.a:t.b)||COT:t.k==='solar'?obj('g'+t.i)||COT:t.k==='cat'?{x:CAT.x-5,y:CAT.y-6,w:10,h:8}:{x:t.x,y:t.y,w:1,h:1};}

export function begin(t){ // can this be done, and how long
if(t.k==='chest'||t.k==='xmach')return .2;if(t.k==='use')return .25;if(t.k==='ent')return .3;if(t.k==='build')return 1.2;if(t.k==='wire')return .6;
if(t.k==='wreck'){if(!gm.S.wreck[t.i])return 0;if(!up('printer')){no('Broken. A 3D printer could reuse the metal');return 0;}if(fitN(WKIND[t.i])<1){no('Backpack full');return 0;}return 1.6;}
if(t.k==='plot'){const p=gm.S.plots[t.i];if(p.x)return .6;if(!p.c){if(gm.S.cr<seedCost(gm.S.seed)){no('Not enough credits');return 0;}return .35;}if(p.g>=1){if(fitN(p.c)<1){no('Backpack full: visit the rocket');return 0;}return .35;}if(p.m<.6){if(!owned('wtank')){no('Place a water tank first');return 0;}if(gm.S.water<1){no('No water: bring ice to the melter');return 0;}return .45;}return 0;}
if(t.k==='ore'){
const n=gm.NODES[t.i];if(!n||n.dead)return 0;
if(t.clear){if(n.x!==t.ox||n.y!==t.oy||gm.rocks.some(q=>gm.AREAS[q.n].ids.includes(t.i))){no('Patch moving. Try again after impact.');return 0;}
if(gm.S.objs.some(o=>o.k==='miner'&&nodeUnder(o)===t.i)){no('Pick up the ice rig first');return 0;}
if(fitN(n.k)<nodeLeft(t.i)){no('Make room in your backpack for the remaining ore');return 0;}
if(!nodeLeft(t.i))return 1.6;}
const ice=gm.NODES[t.i].k==='ice';if(!ice&&!up('printer')&&!pod()){no('I need the shelter first, to smelt and print with this');return 0;}if(nodeLeft(t.i)<1){no(ice?'More frost will form soon':'Mined out for now');return 0;}if(fitN(gm.NODES[t.i].k)<1){no('Backpack full');return 0;}return ice?1.35:worn('ipick')?.8:1.6;}
if(['print','term','lab','store','btn','hop','mach','atmo','tank','pipe'].includes(t.k))return .3;if(t.k==='crate'){if(!crateItems().some(k=>fitN(k)>0)){no(crateItems()[0]==='printer'?'The printer needs 4 free slots in your backpack':'No room in your backpack');return 0;}return 1.5;}
if(t.k==='melt')return .3;
if(t.k==='pad'){return .5;}
if(t.k==='bike'){if(gm.S.power>=powerCap()-1){no('The batteries are full');return 0;}return 3;}
if(t.k==='solar'){const o=obj('g'+t.i);if(!o)return 0;if(o.dust<.08){no('Sparkling clean already');return 0;}return 1.3;}
if(t.k==='cat')return .3;return 0;}

export function finish(t){gm.saveT=Math.max(gm.saveT,9);const r=rectOf(t),x=r.x+r.w/2,y=r.y;
if(t.k==='xmach'){if(!gm.S.objs.includes(t.o)||rectDist(t.o,P.x,P.y)>20){no('Cannot reach machine');return;}gm.xmId=t.o.id;if(!isOn('machine'))panel('machine');else hud();return;}
if(t.k==='chest'){if(!gm.S.objs.includes(t.o)||rectDist(t.o,P.x,P.y)>18){no('Cannot reach chest');return;}if(isOn('chest'))panel(null);bindChest(t.o);panel('chest');return;}
if(t.k==='ent'){if(t.i==='pod'&&!pod())return;const inside=P.in===t.i;P.in=t.i;if(!inside)sfx('door');if(t.i==='pod'){if(inside){if(!isOn('pod'))panel('pod');}else{panel(null);gm.S.did.podin=1;}}else{gm.S.did.ship=1;if(!isOn('store'))panel('store');}save();hud();return;}
if(t.k==='use'){if(t.id==='rover'&&!near('rover'))P.queue.unshift(t);else use(t.id,t.cmd);return;}
if(t.k==='plot'){const p=gm.S.plots[t.i];if(p.x){p.x=null;sfx('plant');puff(x,y+6,'#8a6a3f',12,-20);float('Bed cleared',x,y-4,'#e8cfa0');}else if(!p.c){const c=seedCost(gm.S.seed);if(plantAt(t.i,gm.S.seed)){spend(c,x,y+8);sfx('plant');puff(x,y+7,'#6b4934',7);}}else if(p.g>=1){const k=reap(t.i);gm.S.bag[k]=(gm.S.bag[k]||0)+1;sfx('pick');puff(x,y+3,'#86cf62',9,-24);float('+1 '+CROPS[k].n,x,y-4,'#c9f29b');}else if(gm.S.water>=1){gm.S.water--;p.m=1;gm.S.st.water++;sfx('water');puff(x,y+2,'#8fdcf2',12,-17);}}

if(t.k==='ore'){const n=gm.NODES[t.i],k=n.k,l=nodeLeft(t.i);
if(n.dead)return;
if(t.clear){if(n.x!==t.ox||n.y!==t.oy||rectDist(n,P.x,P.y)>18||gm.rocks.some(q=>gm.AREAS[q.n].ids.includes(t.i))||gm.S.objs.some(o=>o.k==='miner'&&nodeUnder(o)===t.i)){no('Cannot clear this site right now');return;}
if(l&&fitN(k)<1){no('Backpack full');return;}}
if(l>0){(gm.S.mined[t.i]=gm.S.mined[t.i]||[l,0])[0]--;gm.S.bag[k]=(gm.S.bag[k]||0)+1;if(k==='ice')gm.S.st.mine++;sfx(k==='ice'?'ice':'drop');puff(x,y+5,MCOL[k][1],10,-23);float('+1 '+ITEMN[k].toLowerCase(),x,y-4,MCOL[k][1]);if(l>1&&fitN(k)>0)P.queue.unshift(t);}
if(t.clear&&l<=1){(gm.S.cleared??={})[t.i]=1;n.dead=true;delete gm.S.mined[t.i];rebuild();hideCtx();puff(x,y+5,'#cfc8dc',12,-18);float('Site cleared',x,y-16,'#9df08a');save();hud();}}
if(t.k==='atmo'){sfx('switch');if(!$('atmo').classList.contains('on'))panel('atmo');}
if(t.k==='tank'){sfx('water');float(`Water ${Math.floor(gm.S.water)}/${waterCap()}`,x,y-10,'#8fdcf2');}
if(t.k==='pipe'){if(!owned(t.a)||!owned(t.b))return;if(!gm.S.pipes.some(p=>p.includes(t.a)&&p.includes(t.b))){if(!(gm.S.bag.pipe>0)){no('No pipe in your backpack');return;}gm.S.bag.pipe--;gm.S.pipes.push([t.a,t.b]);}sfx('switch');sfx('water');float('Pipe connected',x,y-8,'#8fdcf2');save();}
if(t.k==='mach'){gm.curM=t.m;gm.xmId=null;sfx('switch');if(!$('machine').classList.contains('on'))panel('machine');else hud();}
if(t.k==='term'){sfx('switch');if(!$('shop').classList.contains('on'))panel('shop');}
if(t.k==='print'){let n=0;for(const k of MATS){if(['qsand','tipow','upow','uenr'].includes(k)||(up('furnace')&&['iron','copper','silicon','quartz'].includes(k))||(up('grinder')&&['titanium','uranium'].includes(k)))continue;const m=gm.S.bag[k]||0;n+=m;if(m){gm.S.mat[k]=(gm.S.mat[k]||0)+m;gm.S.bag[k]=0;}}if(n){sfx('drop');float(n+' materials stored',x,y-6,'#f0c9a8');}if(!$('craft').classList.contains('on'))panel('craft');}
if(t.k==='crate'&&gm.S.crate){const got=[],rest=[];for(const k of crateItems())if(fitN(k)>0){gm.S.bag[k]=(gm.S.bag[k]||0)+1;got.push(ITEMN[k]);}else rest.push(k);gm.S.crate=rest.join(',')||0;relayout();sfx('buy');puff(x,y+4,'#d9b48c',16,-24);float(got.join(' and ')+' in your backpack',x,y-8,'#ffe08a');save();if(!$('inv').classList.contains('on'))panel('inv');}
for(const [k,id] of [['lab','tech'],['melt','melter'],['store','store'],['btn','rocket'],['pad','rocket'],['hop','hopper']])if(t.k===k){if(k==='pad'){let n=0;for(const c of KEYS){const m=gm.S.bag[c]||0;n+=m;gm.S.hold[c]=(gm.S.hold[c]||0)+m;gm.S.pad+=m*CROPS[c].sell;gm.S.bag[c]=0;}gm.S.st.sold+=n;if(n){sfx('drop');puff(x,y+6,'#cfc8dc',8);}}else sfx('switch');if(!$(id).classList.contains('on'))panel(id);}
if(t.k==='bike'){float('+0.6 kWh',x,y-14,'#ffe08a');if(!P.queue.length&&gm.S.power<powerCap()-1)P.queue.push(t);}
if(t.k==='build'){if(!(gm.S.bag[t.kind]>0)||!(isRoom(t.kind)?fitsRoom(t):fitsOut({...t,k:t.kind}))){no('That does not fit any more');return;}const wasOut=!indoors(P.x,P.y);gm.S.bag[t.kind]--;if(isRoom(t.kind))gm.S.rooms.push([gxOf(t.x+1),gyOf(t.y+1),t.kind]);else{const no={id:gm.S.nid++,k:t.kind.replace('2',''),big:t.kind.endsWith('2')?1:0,x:t.x,y:t.y,w:t.w,h:t.h,e:0,dust:0};gm.S.objs.push(no);if(isXMach(no))ensureX(no);}relayout();if(wasOut&&gm.S.lockOff&&indoors(P.x,P.y))stepOut();sfx('buy');puff(x,y+t.h/2,'#cfc8dc',16,-20);float(PART[t.kind]+' placed',x,y-6,'#c9f29b');save();}
if(t.k==='wire'){const ok=[t.a,t.b].every(i=>i==='base'||obj(i))&&cableLen(t.a,t.b)<=CABLE;if(!ok){no('That cable does not reach');return;}if(!gm.S.wires.some(w=>w.includes(t.a)&&w.includes(t.b))){if(!(gm.S.bag.cable>0)){no('No cable in your backpack');return;}gm.S.bag.cable--;regrid(()=>gm.S.wires.push([t.a,t.b]));}sfx('switch');sfx('ice');float(gm.LINK.has(t.a)?'Connected to the base':'Connected',x,y-8,'#c9f29b');save();}
if(t.k==='wreck'&&gm.S.wreck[t.i]){gm.S.wreck[t.i]=0;const wk=WKIND[t.i];gm.S.bag[wk]=(gm.S.bag[wk]||0)+1;relayout();sfx('drop');puff(x,y+6,'#c0b4b6',12,-20);float('+1 '+wk,x,y-4,'#f0c9a8');}
if(t.k==='solar'&&obj('g'+t.i)){obj('g'+t.i).dust=0;puff(x,y+6,'#cfc8dc',14,-16);float('All clean',x,y+2,'#bdf0ff');}
if(t.k==='cat'){CAT.love=2;CAT.wait=4;CAT.path=[];sfx('meow');}}


export function needLock(){const e=P.path[P.path.length-1];const side=sideOf(e[0],e[1]);if(!inLock(P.x,P.y)||!side||gm.S.air<.5)return false;const out=side==='out',a=along(P.x,P.y);
if(!((out&&P.suit<4&&a>=9)||(!out&&P.suit&&a<=12)))return false;
if(gm.S.power<1){gm.S.air=0;gm.S.bar=0;sfx('air');float('No power: the base lost its air',P.x,P.y-24,'#ffc2b0');return false;}
gm.S.power-=gm.S.bar;P.lock={s:out?0:1,out,hiss:false};return true;}

export function lockStep(dt){const L=P.lock,o=P.suit,e=P.cur&&P.path.length?P.path[P.path.length-1]:null;
const sd=e&&sideOf(e[0],e[1]);if(sd&&(sd==='in')===L.out){L.out=!L.out;L.hiss=false;sfx('switch');float('Turning back',P.x,P.y-24,'#ffe08a');}
const v=dt/((up('lock')?1.7:3.4)*(.2+.8*gm.S.bar)),q=L.s=clamp(L.s+(L.out?v:-v),0,1);P.suit=clamp(Math.floor((q-.1)/.12),0,4);gm.air=1-clamp((q-.62)/.33,0,1);
if(o!==P.suit)sfx(Math.max(o,P.suit)===4?'helmet':'zip');
if(q>.62&&q<.95){if(!L.hiss){L.hiss=true;sfx('air');}if(Math.random()<dt*45)gm.parts.push({x:gm.LK.ex+gm.LK.dx*10+rnd(-9,9),y:gm.LK.ey+gm.LK.dy*10+rnd(-8,8),vx:rnd(-9,9),vy:rnd(-12,4),l:rnd(.4,.8),c:'#f0f8ffaa'});}
if(L.out?q>=1:q<=0){P.suit=L.out?4:0;gm.air=L.out?0:1;P.lock=null;}}

export function breathe(dt){gm.oxy=Math.min(gm.oxy,airMax());if(!P.lock){const lk=inLock(P.x,P.y),la=along(P.x,P.y),want=lk&&gm.S.air>=.5?(la<0?0:la>=24?4:P.suit):lk||gm.S.air<.5||!inRoom(P.x,P.y)?4:0;P.st=(P.st||0)+dt;if(P.suit!==want&&P.st>.13){P.st=0;P.suit+=want>P.suit?1:-1;sfx(P.suit===4?'helmet':'zip');}if(gm.S.air<.5)gm.air=gm.S.air;else if(!lk)gm.air=P.suit===4?0:1;}
const safe=P.in||P.lock||(indoors(P.x,P.y)&&gm.S.air>=.5);if(safe){gm.oxy=Math.min(airMax(),gm.oxy+dt*airMax()/4);gm.warned=0;return;}
gm.oxy-=dt;const lv=gm.oxy<12?2:lowAir()?1:0;if(lv>gm.warned){gm.warned=lv;float(lv>1?'Suit air almost gone!':'Head back now: just enough air to get home',P.x,P.y-24,'#ff9a90');sfx('no');}if(gm.oxy<=0)faint();}

export function faint(){const c=Math.min(50,Math.floor(gm.S.cr*.1)),n=ALL.some(k=>gm.S.bag[k]>0&&!keeps(k));gm.S.cr-=c;spend(c,P.x,P.y-8);gm.S.bag=Object.fromEntries(ALL.filter(k=>gm.S.bag[k]>0&&keeps(k)).map(k=>[k,gm.S.bag[k]]));gm.S.inv=[];gm.hand=null;endMove(false);gm.wire=null;hideCtx();P.lock=null;P.queue=[];P.cur=null;P.path=[];P.in=null;if(pod()||!gm.S.rooms.length){[P.x,P.y]=homeXY();P.in=pod()?'pod':'ship';}else if(owned('cot')){P.x=COT.x+COT.w/2;P.y=COT.y-6;}else{const c=inCell();P.x=cellX(c);P.y=cellY(c);}unstick(P);gm.oxy=airMax();gm.warned=0;P.suit=gm.S.air<.5?4:0;gm.panned=false;gm.camX=camT();gm.camY=camTY();save();gm.started=false;
modal('You ran out of air',[`You wake up safe in a bunk. The rescue cost ${c} credits${n?' and everything in your backpack':''}.`,gm.S.air<.5&&!P.in?'The base has no air either. Check the power and the oxygen generator.':'Your suit is full again.'],'Get up');}

export function doors(dt){const near=(e,a)=>Math.abs(along(e.x,e.y)-a)<19&&cross(e.x,e.y)<17,rv=up('rover')&&!P.lock;
const a=!gm.S.lockOff&&!P.lock&&((near(P,-5)&&(P.suit<4||gm.S.air<.5))||(rv&&near(V,-5)))?1:0,b=!gm.S.lockOff&&!P.lock&&((near(P,25)&&P.suit===4)||(rv&&near(V,25)))?1:0;
if(a!==gm.tIn||b!==gm.tOut)sfx('door');gm.tIn=a;gm.tOut=b;gm.dIn+=clamp(a-gm.dIn,-dt*5,dt*5);gm.dOut+=clamp(b-gm.dOut,-dt*5,dt*5);
if(gm.AC){const m=P.suit===4;gm.lpM.frequency.setTargetAtTime(m?1900:2300,gm.AC.currentTime,.25);gm.lpS.frequency.setTargetAtTime(m?1900:12000,gm.AC.currentTime,.2);}}


export function update(dt){gm.clock+=dt;if(!gm.S.stepped){land0(dt);return;}if(gm.lay&&gm.lay.drag){const q=gm.lay.drag,d=q.sx<.08?-1:q.sx>.92?1:0,e=q.sy<(skyH()+8)/gm.VH&&gm.camY>0?-1:q.sy>.92?1:0;if(d||e){gm.camX=clamp(gm.camX+d*90*dt,-BL,WW-gm.VW);gm.camY=clamp(gm.camY+e*90*dt,0,H-gm.VH);layMove(gm.camX+q.sx*gm.VW,gm.camY+q.sy*gm.VH);}}if(gm.arr&&gm.arrD.drag){const d=gm.arrD.sx<.1?-1:gm.arrD.sx>.9?1:0,e=gm.arrD.sy<(skyH()+8)/gm.VH&&gm.camY>0?-1:gm.arrD.sy>.9?1:0;if(d||e){gm.camX=clamp(gm.camX+d*80*dt,-BL,WW-gm.VW);gm.camY=clamp(gm.camY+e*80*dt,0,H-gm.VH);dragItem(gm.camX+gm.arrD.sx*gm.VW,gm.camY+gm.arrD.sy*gm.VH);}}sim(dt);doors(dt);if(isOn('chest')&&(!currentChest()||rectDist(currentChest(),P.x,P.y)>22))panel(null);if($('shop').classList.contains('on')&&shops('term').every(o=>rectDist(o.r,P.x,P.y)>30))$('shop').classList.remove('on');for(const [i,r] of [['tech',[LAB]],['store',[...shops('store').map(o=>o.r),rocketRect(),...podR()]],['pod',podR()],['melter',[MELT]],['machine',currentXM()?[currentXM()]:[ITEMS[gm.curM],...podR()]],['craft',[PRINT,...podR()]],['rocket',[PADR,BTN]],['hopper',[hopSpot()]]])if($(i).classList.contains('on')&&r.every(b=>rectDist(b,P.x,P.y)>26))$(i).classList.remove('on');
breathe(dt);if(!gm.started)return;meteors(dt);logPower(dt);
if(!(gm.arr||gm.menuId||gm.panned||gm.lay)){const k=1-Math.exp(-dt*7);gm.camX+=(camT()-gm.camX)*k;gm.camY+=(camTY()-gm.camY)*k;}

// player
if(P.in&&((P.cur&&P.cur.k!=='ent')||(P.queue.length&&P.queue[0].k!=='ent'))){P.in=null;sfx('door');}
if(!P.cur&&P.queue.length){P.cur=P.queue.shift();P.path=path(P.x,P.y,rectOf(P.cur));P.act=0;P.need=-1;}
if(P.lock)lockStep(dt);else if(P.cur){if(P.path.length){if(!needLock())walk(P,dt,worn('boots')?72:47);P.anim+=dt*9;P.step+=dt;if(P.step>.27){P.step=0;sfx('step');if(!indoors(P.x,P.y))puff(P.x,P.y,'#c8c1d5',2,-5);}}
else{if(P.need<0){P.need=begin(P.cur);const r=rectOf(P.cur);if(Math.abs(r.x+r.w/2-P.x)>3)P.dir=r.x+r.w/2>P.x?1:-1;}if(P.need===0)P.cur=null;else{const a=P.act;P.act+=dt;if(P.cur.k==='ore'&&(P.act/.4|0)>(a/.4|0)){sfx('mine');{const o=gm.NODES[P.cur.i];puff(o.x+8,o.y+4,MCOL[o.k][1],4);}}
if(P.cur.k==='bike'){gm.S.power=Math.min(powerCap(),gm.S.power+PEDAL*dt);if((P.act/.3|0)>(a/.3|0))sfx('pedal');}
if(P.cur.k==='solar'&&(P.act/.3|0)>(a/.3|0)){sfx('brush');const r=rectOf(P.cur);puff(r.x+rnd(3,22),r.y+7,'#cfc8dc',4);}
if(P.act>=P.need){const t=P.cur;P.cur=null;finish(t);}}}}
// rover
if(up('rover')&&!gm.lampsOff&&live('rover')&&gm.menuId!=='rover'&&!(P.cur&&P.cur.id==='rover')){const hold=P.lock&&!inLock(V.x,V.y)&&Math.hypot(V.x-gm.LK.ex,V.y-gm.LK.ey)<44;if(hold){}else if(V.path.length)walk(V,dt,hasHangar()?57:38);else if(V.wait>0)V.wait-=dt;else if(V.job){const j=V.job;V.job=null;V.wait=.5;if(j.k==='plot'){const p=gm.S.plots[j.i];if(p.c&&p.g>=1){const k=reap(j.i);V.cargo+=CROPS[k].sell;V.load++;V.h=V.h||{};V.h[k]=(V.h[k]||0)+1;const r=PLOT(j.i);puff(r.x+12,r.y+3,'#86cf62',6,-20);if(up('seeder')){const c=seedCost(k);if(plantAt(j.i,k))spend(c,r.x+12,r.y+8);}}}else{gm.S.pad+=V.cargo;for(const k in V.h)gm.S.hold[k]=(gm.S.hold[k]||0)+V.h[k];V.h={};if(gm.S.auto)gm.S.go=1;gm.S.st.sold+=V.load;V.cargo=0;V.load=0;puff(332+D,158,'#cfc8dc',6);}}
else{let bi=-1,bd=1e9;if(V.load<(hasHangar()?16:8))for(let i=0;i<beds();i++){const p=gm.S.plots[i];if(p.c&&p.g>=1){const r=PLOT(i),d=Math.hypot(r.x-V.x,r.y-V.y);if(d<bd){bd=d;bi=i;}}}
if(bi>=0)V.job={k:'plot',i:bi};else if(V.load&&up('pad'))V.job={k:'pad'};if(V.job){V.path=path(V.x,V.y,rectOf(V.job));V.wait=.4;}else V.wait=1;}}
// cat
if(up('cat')&&gm.S.rooms.length){CAT.love=Math.max(0,CAT.love-dt);if(CAT.path.length)walk(CAT,dt,17);else if((CAT.wait-=dt)<0){CAT.wait=rnd(9,26);const rm=gm.S.rooms[Math.random()*gm.S.rooms.length|0],spot=[BX+rm[0]*T+rnd(10,46),BY+rm[1]*T+rnd(10,46)];CAT.path=path(CAT.x,CAT.y,{x:spot[0],y:spot[1],w:1,h:1});}}
// rocket
gm.RK.t+=dt;if(gm.RK.s==='idle'&&(gm.S.pad>0||gm.S.buy)&&gm.S.go&&gm.RK.t>1.6){gm.RK={s:'up',t:0};const v=gm.S.pad;float('Liftoff!',332+D,100,'#fff3c0');gm.S.pad=0;gm.S.flying+=v;gm.S.go=0;if(gm.S.hold.lettuce){gm.S.ship++;if(gm.S.ship===2&&!up('printer'))float('Earth can send a 3D printer now: check the terminal',260,120,'#ffe08a');}gm.S.hold={};sfx('rocket');save();}
else if(gm.RK.s==='up'){if(gm.RK.t>UP)gm.RK={s:'away',t:0};}else if(gm.RK.s==='away'&&gm.RK.t>AWAY){gm.RK={s:'down',t:0};sfx('rocket');}else if(gm.RK.s==='down'&&gm.RK.t>LAND){gm.RK={s:'idle',t:0};puff(332+D,163,'#cfc8dc',12);if(gm.S.flying){const v=gm.S.flying;gm.S.flying=0;gm.S.cr+=v;payout(v);save();}if(gm.S.buy)deliver();gm.S.objs.forEach(o=>{if(o.k==='solar'&&!up('brush'))o.dust=Math.min(1,o.dust+.04);});}
if(owned('melt')&&gm.S.ice>0&&!gm.lampsOff&&live('melt')&&Math.random()<dt*4)gm.parts.push({x:MELT.x+11+rnd(-3,3),y:MELT.y-2,vx:rnd(-2,2),vy:-9,l:1.2,c:'#e8f5fa88'});
// a rocket called by a landing pad comes down after a short countdown
if(gm.S.rocket==='order'){if(!up('pad')){gm.S.rocket=landerHere()?'lander':'gone';gm.S.rkt=0;}else{gm.S.rkt=(gm.S.rkt||0)-dt;if(gm.S.rkt<=0){gm.S.rocket='pad';gm.S.rkt=0;sfx('rocket');puff(332+D,163,'#cfc8dc',16);float('Your rocket has landed',332+D,140,'#ffe08a');save();}}}
rocketSmoke(dt);
for(const p of gm.parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=17*dt;p.l-=dt;}gm.parts=gm.parts.filter(p=>p.l>0);}


export function wilt(c,t){if(!t)return c;const k=c+t;if(wiltC[k])return wiltC[k];const v=[1,3,5].map((i,n)=>Math.round(parseInt(c.slice(i,i+2),16)*(1-t*.85)+[150,108,52][n]*t*.85));return wiltC[k]=`rgb(${v})`;}

// signs sit above the night shading so they stay readable
// a powered beacon puts a marker on the screen edge; indoor ones stand for the base
export function beacons(){const l=[];if(gm.S.power<=0)return l;if(gm.S.wall.some(m=>m.k==='wbeacon')||gm.S.objs.some(indoorB))l.push(gm.S.lockOff?{x:BX+gm.S.rooms[0][0]*T+28,y:BY+gm.S.rooms[0][1]*T+28,icon:'air'}:{x:gm.LK.ex,y:gm.LK.ey,icon:'air'});
for(const o of gm.S.objs)if(o.k==='beacon'&&!indoorB(o)&&gm.LINK.has('g'+o.id))l.push({x:o.x+4,y:o.y,icon:'beacon'});return l;}

export const riding=()=>P.cur&&P.cur.k==='bike'&&P.need>0&&!P.path.length;
export const UP=4.2,AWAY=9,LAND=4,FLY=UP+AWAY+LAND;

// seconds until the rocket is back on the pad, or null when it is free
export const rocketBack=()=>gm.RK.s==='up'?FLY-gm.RK.t:gm.RK.s==='away'?AWAY+LAND-gm.RK.t:gm.RK.s==='down'?Math.max(0,LAND-gm.RK.t):gm.S.go&&(gm.S.pad||gm.S.buy)?FLY+Math.max(0,1.6-gm.RK.t):null;

export function deliver(){const id=gm.S.buy,i=shopItem(id);gm.S.buy=null;if(!i)return'';const boxed=k=>{gm.S.crate=[gm.S.crate,k].filter(Boolean).join(',');};if(id==='printer')boxed(id);else{gm.S.up[id]=Math.min(i[3].length,up(id)+1);if(id==='boots')boxed(id);if(id==='pack')boxed(up('pack')>1?'pack2':'pack');if(CROPS[id])gm.S.seed=id;delete gm.S.off[id];}
relayout();if(gm.started){sfx('buy');float(id==='printer'?'Your 3D printer has landed!':i[1]+(GEAR[id]?' has landed!':' delivered!'),P.x,P.y-30,'#ffe08a');}save();return i[1];}

export const lift=()=>gm.RK.s==='up'?Math.pow(Math.max(0,gm.RK.t-1.1),2)*27:gm.RK.s==='down'?Math.pow(Math.max(0,3.3-gm.RK.t),2)*23:0;

export const burning=()=>gm.RK.s==='up'||(gm.RK.s==='down'&&gm.RK.t<3.45);
export function land0(dt){gm.camX=clamp(108-gm.VW/2,-BL,WW-gm.VW);gm.camY=clamp(150-gm.VH*.62,0,H-gm.VH);for(const p of gm.parts){p.x+=(p.vx||0)*dt;p.y+=(p.vy||0)*dt;p.vy=(p.vy||0)+(p.g??0)*dt;p.l-=dt;}gm.parts=gm.parts.filter(p=>p.l>0);if(gm.landFx>=0){gm.landFx+=dt;if(gm.landFx>3.1)gm.landFx=-1;gm.shake=Math.max(0,gm.shake-dt*1.3);}
if(gm.S.landed){P.suit=4;P.x=108;if(!gm.stepT)return;const was=gm.stepT;gm.stepT+=dt;const q=clamp((gm.stepT-.6)/1.9,0,1);P.y=155+q*43;if((was/.32|0)<(gm.stepT/.32|0)&&q>0&&q<1)sfx('step');
if(gm.stepT>2.7){gm.S.stepped=1;P.in=null;P.path=[];P.queue=[];P.cur=null;unstick(P);puff(108,199,'#d9d3e6',14,-8);sfx('drop');float('One small step',108,150,'#ffe08a');save();hud();}return;}
const was=gm.intro;gm.intro+=Math.max(0,dt);if(!was)sfx('rocket');

if(gm.intro>3&&gm.intro<5.4&&Math.random()<dt*22)puff(108+(Math.random()-.5)*80,191,'#cfc8dc',5,-6);
if(was<5&&gm.intro>=5){gm.landFx=0;gm.shake=0;sfx('thud');for(let i=0;i<46;i++){const a=Math.random()*6.283,sp=30+Math.random()*95;gm.parts.push({x:108+Math.cos(a)*8,y:190,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp*.32-Math.random()*26,g:38,l:.6+Math.random()*1.1,c:['#d9d3e6','#cfc8dc','#e8e3f2','#b9b1c9'][i%4]});}for(let i=0;i<14;i++){const a=Math.random()*6.283,sp=50+Math.random()*80;gm.parts.push({x:108,y:191,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp*.4-Math.random()*30,g:60,l:.4+Math.random()*.5,c:i%2?'#ffe08a':'#ffb347'});}}
if(gm.intro>=6){gm.S.landed=1;gm.S.blasted=1;P.x=108;P.y=155;relayout();float('Touchdown. Welcome to the Moon.',108,80,'#ffe08a');save();hud();}}


export const PEDAL=.2,pedalling=()=>riding()?PEDAL:0;

export function forecast(){const suns=gm.S.objs.filter(o=>o.k==='solar'&&gm.LINK.has('g'+o.id)).reduce((a,o)=>a+genOf(o,1),0),rt=rtgNow(),d=gm.draws,beds0=gm.S.plots.slice(0,beds()).filter(p=>p.c&&p.g<1&&p.m>0&&(p.l??1)===1).length,fixed=Object.keys(MACH).reduce((a,id)=>a+(d[id]||0),0)+lightUse()+(d.lab||0)+(d.drip||0)+(d.rover||0)+(d.drill||0),melt=gm.S.ice*4,print=gm.S.job?gm.S.job.t+8*Math.max(0,(gm.S.job.n||1)-(gm.S.job.done||0)-1):0,step=2;
let e=gm.S.power,off=gm.cut?0:null,stopped=gm.cut;
for(let t=0;t<CYCLE;t+=step){const dl=daylight(gm.S.t+t),gen=suns*sunOn(dl)+rt,use=fixed+beds0*.07*(1-dl)+(t<melt?d.melt||0:0)+(t<print?d.print||0:0);
if(use>gen&&e<3){if(off===null)off=t;stopped=true;}else if(e>5||use<=gen)stopped=false;
e=Math.min(powerCap(),e+(gen-(stopped?0:use)-lifeUse()-o2avg())*step);if(e<=0)return{off:off===null?t:off,dead:t};}
return{off,dead:null};}


export function powerState(){const bal=gm.net+pedalling();
if(gm.S.power<1&&bal<=0)return['Empty',1];
if(bal>.005&&!gm.lampsOff&&gm.S.power>=powerCap()-.05)return['Full',0];
if(bal>.005)return[gm.lampsOff?'Charging, machines still off':'Charging',0];
if(gm.lampsOff)return[gm.FC.dead===null?'Machines off, air is safe':`Machines off, air power for ${span(gm.FC.dead)}`,1];
if(gm.FC.off!==null)return[`${span(gm.FC.off)} left`,gm.FC.off<60?1:0];
return[bal<-.005&&daylight()<.5?'Lasts until sunrise':'',0];}


// water belongs to the base: shown inside it and within about one room of its walls
export const atBase=()=>(pod()&&rectDist(pod(),P.x,P.y)<T)||indoors(P.x,P.y)||(!hereNet()&&gm.S.rooms.some(r=>rectDist({x:BX+r[0]*T,y:BY+r[1]*T,w:T,h:T},P.x,P.y)<=T));

export function traceFlow(){gm.flowOf=new Map();const dl=daylight(),cap=powerCap();[[...gm.LINK],...gm.NETS].forEach((ids,home)=>{const inj={},order=[ids[0]],up={};let G=0;for(const id of ids){const o=id==='base'?null:obj(id);inj[id]=o?genOf(o,dl):0;G+=inj[id];}
const bats=ids.map(obj).filter(o=>o&&o.k==='bat');
if(home===0){const ped=pedalling();let r=G+ped-gm.useNow;if(r>0&&gm.S.power>=cap-.05){const k=G>0?clamp((gm.useNow-ped)/G,0,1):0;for(const id of ids)inj[id]*=k;r=0;}else if(r<0&&gm.S.power<=.05)r=0;for(const o of bats)inj['g'+o.id]-=r*capOf(o)/cap;}
else{const room=bats.filter(o=>o.e<capOf(o)-.05);if(!room.length)return;for(const o of room)inj['g'+o.id]-=G/room.length;}
const LN=links(),seen=new Set(order);for(let i=0;i<order.length;i++)for(const w of LN){const v=w[0]===order[i]?w[1]:w[1]===order[i]?w[0]:null;if(v&&!seen.has(v)){seen.add(v);order.push(v);up[v]=[order[i],w];}}
for(let i=order.length-1;i>0;i--){const id=order[i],[p,w]=up[id],f=inj[id];inj[p]=(inj[p]||0)+f;if(Math.abs(f)>.0005)gm.flowOf.set(w,(w[0]===id?1:-1)*f);}});}

export function powerWatch(){traceFlow();gm.FC=forecast();const soon=gm.net+pedalling()<0&&!gm.lampsOff&&gm.FC.off!==null&&gm.FC.off<60;
if(soon&&!gm.powWarned&&gm.started){gm.powWarned=true;float('Base power runs out in under a minute',P.x,P.y-30,'#ffc2b0');sfx('no');}else if(gm.FC.off===null||gm.FC.off>90)gm.powWarned=false;}

export function buy(id){const i=shopItem(id),l=up(id);if(!i||l>=i[3].length||gm.S.cr<i[3][l]||(id==='seeder'&&!up('rover'))||(id==='printer'&&(gm.S.ship<2||hasPrinter())))return;
if(FURNI[id]&&(gm.S.bag[id]||gm.S.mat[id]||gm.S.hop[id])){no('You already have one in your items');return;}
if(gm.RK.s!=='idle'||gm.S.buy){sfx('no');return;}
gm.S.cr-=i[3][l];gm.S.buy=id;gm.S.go=1;gm.RK.t=0;spend(i[3][l],332+D,140);float('Coins to the rocket!',P.x,P.y-26,'#ffe08a');save();hud();}

export function resetActors(){genWorld();remap();gm.LK=geo(gm.S.lock);relink();gm.NEW=null;gm.wire=null;gm.warned=0;gm.cut=false;P.x=108;P.y=198;P.in=null;gm.intro=0;gm.stepT=0;P.path=[];P.queue=[];P.cur=null;V.x=212;V.y=148;CAT.x=148;CAT.y=180;V.path=[];V.job=null;V.cargo=V.load=0;V.h={};CAT.path=[];gm.RK={s:'idle',t:0};gm.xmId=null;gm.parts=[];gm.smoke=[];gm.rocks=[];gm.shake=0;gm.panned=false;gm.camX=camT();gm.zT=gm.S.zm||1;size();gm.camX=camT();gm.camY=camTY();gm.oxy=airMax();gm.arr=false;hideCtx();cv.style.cursor='pointer';P.suit=0;P.lock=null;gm.air=1;gm.arrD=null;applyPos();placeNew();[P,V,CAT].forEach(unstick);restorePlace();}

// ---------- ice rigs and belts ----------
// the belt piece a rig drops its ice on: any piece touching it that does not point back into it
export function outlet(o){const big={x:o.x-TL,y:o.y-TL,w:o.w+2*TL,h:o.h+2*TL};return Object.keys(gm.S.belts).find(k=>over(big,tileRect(k))&&!over(o,tileRect(ahead(k,gm.S.belts[k])))&&gm.S.bits[k]===undefined);}

export function rigsDigging(){return gm.S.objs.filter(o=>{if(o.k!=='miner'||o.buf||!gm.LINK.has('g'+o.id))return false;const i=nodeUnder(o);return i>=0&&nodeLeft(i)>0;});}

export function rigText(o){const i=nodeUnder(o);return'Ice rig, '+(!gm.LINK.has('g'+o.id)?'needs a cable':gm.lampsOff?'no power':o.buf?(Object.keys(gm.S.belts).some(k=>over({x:o.x-TL,y:o.y-TL,w:o.w+2*TL,h:o.h+2*TL},tileRect(k)))?'belt is full':'needs a belt'):i<0||nodeLeft(i)<1?'waiting for more frost':'digging, '+nodeLeft(i)+' ice left');}

export function beltStep(dt,digging){for(const o of digging){o.t=(o.t||0)+dt;if(o.t>=6){o.t=0;const i=nodeUnder(o);(gm.S.mined[i]=gm.S.mined[i]||[nodeLeft(i),0])[0]--;o.buf=1;}}
for(const o of gm.S.objs)if(o.k==='miner'&&o.buf){const k=outlet(o);if(k){o.buf=0;gm.S.bits[k]=0;}}
const moved=new Set();for(const k of Object.keys(gm.S.bits)){if(moved.has(k))continue;const d=gm.S.belts[k];if(d===undefined){delete gm.S.bits[k];continue;}const p=Math.min(1,gm.S.bits[k]+dt*3);gm.S.bits[k]=p;if(p<1)continue;const n=ahead(k,d);
if(gm.S.belts[n]!==undefined){if(gm.S.bits[n]===undefined){delete gm.S.bits[k];gm.S.bits[n]=0;moved.add(n);}}else if(wallAhead(n)&&gm.S.ice<64){delete gm.S.bits[k];gm.S.ice++;gm.S.st.melt++;}}}

