// js/sim.js - Little Moon Farm: the simulation: astronaut, cat, farming, machines, power, rockets, belts
import { addWater, drink, hasRoom, hasWater, refill, settleWater, supplyAt, supplyOf, waterIn, waterText } from './water.js';
import { gm } from './state.js';
import { RESERVE, energyText } from './units.js';
import { logPower } from './history.js';
export { logPower };
import { $, clamp, cv, hit, over, rectDist, rnd } from './core.js';
import { ALL, baseKeep, keepAll, keptIn, partIn, storeAfter, endQuick, podFurnT, podOff, podQuick, stores, wired, CROPS, FURNI, GEAR, ITEMN, MACH, MATS, MCOL, O2KW, O2WATER, PART, PW, RECIPES, RIG, isRig, STK, WHY, WKIND, airMax, busyWith, capOf, crateItems, daylight, fitN, genOf, hasPrinter, sunOf, isRoom, jobLeft, made, keeps, lifeUse, lightUse, live, mode, barAfter, o2Can, o2Need, station, setStation, powerCap, recipeName, rtgNow, seedBill, seedOf, sellOf, spr, sunOn, up, worn, SELLS } from './data.js';
import { CYCLE, timeText } from './time.js';
import { nextSong, sfx } from './audio.js';
import { COZY, touch } from './cozy.js';
import {newRooms, spotIn} from './rooms.js';
import {BIKE, BTN, BX, BY, CABLE, COT, CRATE, HULL, ITEMS, LAB, MELT, PADR, PADZ, PRINT, T, TL, WRECK, ahead, padX, padY, along, applyPos, atLarge, blk, cableLen, clearNode, cross, cutOff, dig, fitsOut, fitsRoom, genWorld, geo, gxOf, gyOf, hereNet, hopSpot, inCell, inLock, inRoom, indoorB, indoors, meteors, meteorsAway, netInfo, nodeUnder, rigNode, rigPatch, obj, owned, placeNew, regrid, relayout, relink, remap, shops, stepOut, sync, tileKey, tileRect, unstick, wallAhead, landerHere, lockWhy, regrow, rocketRect, solidAt, tanks} from './world.js';
import { atHome, bedLike, domeWhy, count, cropWhy, currentHelper, emptyPlot, grownUp, growTime, isCart, isPc, isPlanter, isSower, lampOn, lampUse, lights, manyOf, newPlot, plantWhy, pumpOn, slowOf, spot, spots, useOf, yieldOf } from './plots.js';
import { agreed, gasWhy, isGasDev, isPump, joinMix, joinPorts, portObj, pump, pumpLoad, pumpUse, pumping, takeKeptGas, unitText } from './gas.js';
import { blend, blendUse, blending, mixLoad } from './gas-mix.js';
import { airLasts, airStored, breatheStored, split, splitDone, splitLoad, splitNext, splitUse, splitting } from './electro.js';
import { cellFloor, cellGain, cellLoad, cellNext, fuelCells } from './fuel-cell.js';
import { RECYCLE, busyIn, isRecycler, recycle, recycleLoad, recycleUse, recyclerState, recycling, takePend, waitAfter, waterPlants } from './recycler.js';
import { node } from './terrain.js';
import { PICK_KW, planPicks, tickPickers } from './picker.js';
import { SOW_KW, giveLeft, planSowing, tickSowers } from './sower.js';
import { PC_KW, planPcs } from './farmpc.js';
import { GPC, isGasPc, planGasPc, steer, takeRules } from './gas-pc.js';
import { CART_KW, bindCart, planCarts, tickCarts } from './farmcart.js';
import { restorePlace, save } from './save.js';
import {burnFuel} from './gas-furnace.js';
import {chill, leaveCold,coldLoad,coldNext,coolUse,goneOf,liquefy,liquefyLoad,liquefyUse,liquefying} from './cryo.js';
import { airStep, scrub, scrubLoad, scrubUse, scrubbing } from './co2.js';
import {fillPad,reserveFull} from './pad-reserve.js';
import {LOAD,flightLeft,fuelCost,sponsoredLeft,stage,takeOff,timeOf} from './flights.js';
import {currentXM,needsPower,isXMach,ensureX,busyX,xBase,startPrint,pressPrint,printRecipe,procs,readyLoop,tickXMachines,XDEF as XDEFS} from './machines.js';
import { camT, camTY, leash, rocketSmoke, size, skyH, wiltC } from './render.js';
import { float, give, hideCtx, hud, isOn, modal, near, no, panel, settle, shopItem, inShop, sideOf, spotRect, use } from './ui.js';
import { ctxRect, dragItem, endMove, layMove } from './input.js';
import { SORT_KW, beltItem, beltStep, isPiece, outFull, pieceOK, setPiece, smartAt } from './belts.js';
import { openSorter } from './sorter.js';
import { isPort, newRule } from './ports.js';
import { runAsks } from './requests.js';
import { runKeeps } from './keep.js';
import { growBench, labKW, labRate, labSecs } from './bench.js';
import { lookAt, turnTo } from './astro.js';
import { buggyStep, cabinAir, charge, chargeNeed, climbIn, drive, driveSpeed, driving, garage, refuel, rolling, sunCharge } from './buggy.js';
import { byId, carRect, driven, trunkCar } from './vehicles.js';
import { checkGot, machineDone, printDone, readyOrders, runLinks, wanted } from './mach-link.js';


// the starter shelter, and the link that makes it part of the base grid
export function pod(){return gm.S.objs.find(o=>o.k==='shelter');}

export function podR(){const o=pod();return o?[o]:[];}

export function links(){const o=pod(),ok=w=>!gm.loose.has(w);return o&&!gm.S.rooms.length?[...gm.S.wires.filter(ok),['base','g'+o.id]]:gm.loose.size?gm.S.wires.filter(ok):gm.S.wires;}

export function homeXY(){const o=pod();return o?[o.x+22,o.y+o.h]:gm.S.lockOff?[108,196]:[gm.LK.ex,gm.LK.ey];}

// A* on the 8-unit grid, in a window around the start. A place further away than LEG is walked to in legs: update() asks for the next one
const LEG=720,WN=256,HALF=WN/2,NN=WN*WN,gs=new Float32Array(NN),from=new Int32Array(NN),stamp=new Int32Array(NN),hf=new Float32Array(NN*2),hc=new Int32Array(NN*2),NB=[[1,0,1],[-1,0,1],[0,1,1],[0,-1,1],[1,1,1.414],[1,-1,1.414],[-1,1,1.414],[-1,-1,1.414]];let turn=0;
export function path(px,py,r){const far=rectDist(r,px,py);if(far>LEG){const tx=r.x+r.w/2-px,ty=r.y+r.h/2-py,q=(LEG-60)/Math.hypot(tx,ty);r={x:px+tx*q-16,y:py+ty*q-16,w:32,h:32};}
const oi=Math.floor(px/8)-HALF,oj=Math.floor(py/8)-HALF,s=HALF*WN+HALF;turn++;let hn=0,best=s,bs=1e9,seen=0;
const rest=c=>{const x=(oi+c%WN)*8+4,y=(oj+(c/WN|0))*8+4,dx=Math.max(r.x-x,0,x-r.x-r.w),dy=Math.max(r.y-y,0,y-r.y-r.h);return Math.max(0,(Math.max(dx,dy)+.414*Math.min(dx,dy)-8)/8);};
const push=(c,f)=>{let i=hn++;while(i){const p=i-1>>1;if(hf[p]<=f)break;hf[i]=hf[p];hc[i]=hc[p];i=p;}hf[i]=f;hc[i]=c;},pop=()=>{const c=hc[0],f=hf[--hn],e=hc[hn];let i=0;for(;;){let k=i*2+1;if(k>=hn)break;if(k+1<hn&&hf[k+1]<hf[k])k++;if(hf[k]>=f)break;hf[i]=hf[k];hc[i]=hc[k];i=k;}hf[i]=f;hc[i]=e;return c;};
stamp[s]=turn*2;gs[s]=0;from[s]=s;push(s,rest(s));
while(hn&&seen<26000){const c=pop();if(stamp[c]===turn*2+1)continue;stamp[c]=turn*2+1;seen++;const w=rest(c),sc=w*1000+gs[c];if(sc<bs){bs=sc;best=c;}if(!w)break;const i=c%WN,j=c/WN|0;
for(const [a,b,k] of NB){const x=i+a,y=j+b;if(x<0||y<0||x>=WN||y>=WN)continue;const n=y*WN+x;if(stamp[n]===turn*2+1||blk(oi+x,oj+y))continue;if(a&&b&&(blk(oi+x,oj+j)||blk(oi+i,oj+y)))continue;const g=gs[c]+k;if(stamp[n]===turn*2&&g>=gs[n])continue;stamp[n]=turn*2;gs[n]=g;from[n]=c;if(hn<NN*2-1)push(n,g+rest(n));}}
gm.pathN=seen;const o=[];let c=best;while(c!==s){o.push([(oi+c%WN)*8+4,(oj+(c/WN|0))*8+4]);c=from[c];}o.reverse();
const out=[];let ax=px,ay=py,i=0;while(i<o.length){let j=o.length-1;if(j>i+60&&!clear(ax,ay,o[j][0],o[j][1]))j=i+60;while(j>i&&!clear(ax,ay,o[j][0],o[j][1]))j--;out.push(o[j]);[ax,ay]=o[j];i=j+1;}return out;}

export function clear(ax,ay,bx,by){const n=Math.ceil(Math.hypot(bx-ax,by-ay)/2);for(let i=1;i<=n;i++){const x=ax+(bx-ax)*i/n,y=ay+(by-ay)*i/n;for(const [u,v] of [[-3,-3],[3,-3],[-3,3],[3,3]])if(solidAt(x+u,y+v))return false;}return true;}

// at the end of a path: true when the astronaut is there, false when the next leg has started or there is no way
function arrived(r){const d=rectDist(r,P.x,P.y);if(d<=24)return true;if(d<P.legD-12){P.legD=d;P.path=path(P.x,P.y,r);if(P.path.length)return false;}if(P.cur.k==='go'||d<=48)return true;no('I cannot find a way there');P.cur=null;return false;}

export function walk(e,dt,sp){let left=sp*dt;while(left>0&&e.path.length){const [x,y]=e.path[0],dx=x-e.x,dy=y-e.y,d=Math.hypot(dx,dy);if(Math.abs(dx)>1)e.dir=dx>0?1:-1;turnTo(e,dx,dy,Math.min(d,left));if(d<=left){e.x=x;e.y=y;e.path.shift();left-=d;}else{e.x+=dx/d*left;e.y+=dy/d*left;left=0;}}return !e.path.length;}

// ---------- game state ----------
export const P={x:140,y:180,dir:1,path:[],queue:[],cur:null,act:0,need:0,legD:1e9,step:0,anim:0,suit:0,lock:null},CAT={x:148,y:180,dir:1,path:[],wait:3,love:0};

export function puff(x,y,c,n=6,vy=-12){for(let i=0;i<n;i++)gm.parts.push({x,y,vx:rnd(-13,13),vy:rnd(vy,vy/3),l:rnd(.4,.9),c});if(gm.parts.length>250)gm.parts.splice(0,60);}


export const leftOf=n=>!n||n.dead?0:gm.S.mined[n.id]?gm.S.mined[n.id][0]:n.m,nodeLeft=id=>leftOf(node(id)),homeTime=()=>Math.hypot(P.x-homeXY()[0],P.y-homeXY()[1])/(worn('boots')?72:47)*1.15,lowAir=()=>gm.oxy<Math.max(25,homeTime()+10);

export function craft(id,n=1){if(!pressPrint(station(),printRecipe(id),n))return;gm.craftN=1;sfx('switch');save();hud();}

export function trouble(p){const l=[];if(!p.c)return l;if(gm.S.air<.5)l.push('air');if(p.g<1){if(p.m<=0)l.push('water');if(daylight()<=.5&&(gm.lampsOff||!mode(p.l??1)))l.push('bulb');}return l;}

// i: a bed, a planter, or what spot() makes of it
export function tend(i,dt){const q=spot(i),{p,r}=q;if(!p.c)return;const w=trouble(p),h=p.h??1,rests=grownUp(p)||!atHome(q);p.dry=w.includes('water')&&!rests?(p.dry||0)+dt:0;p.dark=w.includes('bulb')&&!rests?(p.dark||0)+dt:0;
const rate=Math.max(w.includes('air')?1/180:0,p.dry>60?1/180:0,p.dark>60?1/300:0);p.w=rate>0?1:0;
if(rate){p.h=h-rate*dt;if(h>=1&&gm.clock-gm.wiltMsg>8){gm.wiltMsg=gm.clock;float('Plants are withering: '+w.map(k=>WHY[k]).join(', '),r.x+r.w/2,r.y-14,'#ff9a90');sfx('no');}
if(Math.random()<dt*.5)gm.parts.push({x:r.x+rnd(4,r.w-4),y:r.y+4,vx:rnd(-5,5),vy:-6,l:.9,c:'#a87b3e'});
if(p.h<=0){const k=p.c;emptyPlot(p).x=k;puff(r.x+r.w/2,r.y+r.h/2-2,'#8a6a3f',10);float(CROPS[p.x].n+' withered',r.x+r.w/2,r.y-6,'#ff9a90');}}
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

export function payout(v){float('+'+v+' credits',padX(),padY(130),'#ffe08a');gm.owed+=v;hud();
const calm=window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches,to=$('hud').firstElementChild.getBoundingClientRect(),c=cv.getBoundingClientRect(),st=$('stage').getBoundingClientRect();
const x0=clamp(c.left+(padX()-gm.camX)/gm.VW*c.width,st.left+20,st.right-20),y0=clamp(c.top+(padY(145)-gm.camY)/gm.VH*c.height,st.top+20,st.bottom-20),x1=to.left+18,y1=to.top+to.height/2,n=calm?0:Math.min(10,3+(v/12|0));let left=v;
const land=a=>{gm.owed-=a;left-=a;sfx('tink');const el=$('hud').firstElementChild;hud();if(el.animate)$('hud').firstElementChild.animate([{transform:'scale(1.3)',background:'#7a5a2e'},{transform:'scale(1)'}],{duration:260});};
if(!n||!document.body.animate){land(v);return;}
for(let i=0;i<n;i++){const part=i<n-1?Math.floor(v/n):v-Math.floor(v/n)*(n-1),el=document.createElement('img');el.src=spr('coin').toDataURL();el.alt='';el.style.cssText='position:fixed;left:0;top:0;width:22px;height:22px;image-rendering:pixelated;pointer-events:none;z-index:20;opacity:0';document.body.append(el);
const mx=x0+rnd(-60,60),my=y0+rnd(-60,0),at=(x,y,k)=>`translate(${x-11}px,${y-11}px) scale(${k})`;
const a=el.animate([{transform:at(x0,y0,.5),opacity:1},{transform:at(mx,my,1.3),opacity:1,offset:.35},{transform:at(x1,y1,.8),opacity:1}],{duration:900,delay:i*90,easing:'ease-in-out',fill:'forwards'});
let done=false;const end=()=>{if(done)return;done=true;el.remove();land(part);};a.onfinish=end;setTimeout(end,1100+i*90);}}


// is this machine piped to any water tank? One side is always 'wtank'
export function piped(a,b){return supplyOf(a==='wtank'?b:a).length>0;}


// How hard the oxygen generator can run when it wants to run at `need`: never harder than this step's power (kWh) and water pay for.
const o2Paid=(need,power,water,dt)=>{const f=Math.min(need,power/(O2KW/60*dt),water/(O2WATER*dt));return f>1e-6?f:0;};
// Decides once a step how hard it runs, before anything is charged, and returns what the air costs: ventilation and generator.
// Air goes before machines: it may use what is stored and what comes in.
function airUse(gen,dt){if(dt>0){const need=o2Can()?o2Need(gm.S.bar,dt):0;gm.genOn=need>0;gm.o2part=need>0?o2Paid(need,gm.S.power+(gen-lifeUse())*dt,waterIn(supplyOf('o2gen')),dt):0;gm.genOn=gm.o2part>0;}return lifeUse()+O2KW/60*gm.o2part;}
export function atmoStep(dt){if(gm.o2part>0)addWater(supplyOf('o2gen'),-O2WATER*gm.o2part*dt);gm.S.bar=barAfter(gm.S.bar,gm.o2part,dt);gm.S.air=Math.min(1,gm.S.bar);}

// what the generator is doing, or why it is not
export const airState=()=>airStored()>1e-6&&gm.S.bar>=.5?gm.genOn?'Stored oxygen and the generator fill the base':'Stored oxygen holds the pressure':gm.genOn?gm.S.bar<gm.S.setbar-.005?'Making oxygen':'Holding pressure':!o2Can()||gm.S.power<=0||gm.S.bar<.5?airWhy():'Holding pressure';

export function airWhy(){return airStored()>1e-6?'Stored oxygen is filling the base.':!owned('o2gen')?'Place an oxygen generator.':!tanks().length?'Place a water tank.':!piped('wtank','o2gen')?'Pipe the water tank to the oxygen generator.':waterIn(supplyOf('o2gen'))<=1e-6?waterIn(tanks())>=1?'Its water tank is empty. Pipe it to a tank that has water.':'The water tank is empty: bring ice to the melter.':gm.S.power<=0?baseFed()?'Wait for power, or pedal an exercise bike.':'The base has no power. Run a cable to it from the shelter.':'The oxygen generator is filling it up.';}


function runMachine(id,s,dt){const M=MACH[id],k=busyWith(id,s);if(!k){if(!Object.values(s[M.in]).some(v=>v>0))s.prog[id]=0;return;}s.prog[id]=Math.min(1,(s.prog[id]||0)+dt/(s===gm.S.sh?podFurnT():M.t));if(s.prog[id]>=1){if(outFull(s[M.out],M.make[k]))return;if(s===gm.S.sh&&podQuick())s.fast=(s.fast||0)+1;s.prog[id]=0;s[M.in][k]-=M.need||1;s[M.out][M.make[k]]=(s[M.out][M.make[k]]||0)+1;if(s===gm.S)machineDone(id,k,M.make[k]);}}
export function machines(dt){for(const id in MACH)runMachine(id,gm.S,dt);tickXMachines(dt);}
function runPrint(s,at,dt){const j=s.job;if(!j||!at)return;const n=j.n||1;j.t-=dt;if(j.t>0)return;const r=RECIPES.find(a=>a[0]===j.id);if(!r){s.job=null;return;}const made=r[0]==='beds'?'bed':r[0];if(outFull(s.out,made,STK[r[0]]||1)){j.t=0;return;}s.out[made]=(s.out[made]||0)+(STK[r[0]]||1);if(GEAR[r[0]])gm.S.up[r[0]]=1;printDone(s,j);j.done=(j.done||0)+1;if(j.done>=n)s.job=null;else j.t+=8;if(gm.started&&!gm.away&&!j.auto){sfx('buy');float(r[1]+' printed!'+(n>1?` (${j.done}/${n})`:''),at.x+10,at.y-8,'#ffe08a');}}


// the history of the whole base; history.js adds gas and what every single thing does
// How fast powered things run, 0 to 1. With too little coming in they share it, plus some of the battery until RESERVE.keep:
// that last part is kept for air and the airlock. Under it what comes in fills the reserve first. Below 2% they stop, and start again once 20% is possible.
export function paceFor(p,spare,use,dt,stopped){if(use<=0||spare>=use)return 1;spare=Math.max(0,spare);
const f=Math.min(1,spare/use*clamp((p-RESERVE.keep+2)/2,0,1)+clamp((p-RESERVE.keep)/(RESERVE.slow-RESERVE.keep),0,1),(spare+Math.max(0,p-RESERVE.keep)/(dt||1))/use);return f<(stopped?.2:.02)?0:f;}

// prints that are being worked on, on every connected printer; one that is done but has no room to come out does not count
const printJobs=()=>[gm.S.job,gm.podNet?null:gm.S.sh.job,...gm.S.objs.filter(o=>o.k==='xprinter'&&gm.LINK.has('g'+o.id)).map(o=>o.job)].filter(j=>j&&j.t>0);

// the shelter without a cable to the rooms lives on its own reactor and whatever is wired to it; returns its working time
function shelterStep(dt,rigs,pending,buggy){const n=gm.podNet;if(!n)return dt*gm.pace*(gm.lampsOff?0:1);const f=netInfo(n),B=gm.B,sh=gm.S.sh;
const use=(pending||sh.job&&sh.job.t>0?1.2:0)+(busyWith('furnace',sh)&&!(sh.prog.furnace>=1)?MACH.furnace.kw/60:0)+rigs+buggy;
B.pace=paceFor(f.e,f.gen,use,dt,B.cut);B.cut=B.pace<=0;B.use=use*B.pace;B.gen=f.gen;const e=storeAfter(f.e,(f.gen-B.use)*dt,f.cap,f.keep);for(const o of n.map(obj))if(o&&stores(o))o.e=e*capOf(o)/f.cap;B.off=B.cut||e<=0;return B.off?0:dt*B.pace;}

// A base set to 1 bar can be a little below it: while it fills, after a short lack of power, or in an older save. A crop whose time is
// a whole number of refills then ends just short of ripe when its soil dries out. What 1 bar and .99 bar differ in growth is not worth a refill then.
// Lower pressure settings end further from ripe and still pay for it.
const DRYRIPE=.002,dryRipe=p=>p.m<=0&&p.g>=1-DRYRIPE&&gm.S.bar>=.95;

export function sim(dt){gm.S.t+=dt;endQuick();const dl=daylight();if(!gm.away)breatheStored(dt);steer(dt); // stored oxygen goes first, so the generator after it only makes what is still missing
const grow=spots(),shared=lights(),d={lamps:0,melt:0,drip:0,print:0};let lit=0;
for(const q of grow){const {p,t}=q;if(dl<1&&lampOn(p)&&atHome(q)){d.lamps+=lampUse(q,shared)*(1-dl);lit++;}if(pumpOn(q))d.drip+=.01*useOf(t,p.c);}
// Include ready printers in demand before deciding speed. Only pay once their network can run.
const pending=[],shLoop=gm.S.sh.loop&&pod()&&readyLoop(gm.S.sh);
checkGot();runKeeps(dt);runAsks();const orders=readyOrders();pending.push(...orders); // an order goes before what a printer keeps printing
if(gm.S.loop&&owned('print')&&!wanted(gm.S)){const q=readyLoop(gm.S);if(q)pending.push([gm.S,q]);}
if(shLoop&&!gm.podNet)pending.push([gm.S.sh,shLoop]);
for(const o of gm.S.objs)if(o.k==='xprinter'&&o.loop&&!wanted(o)&&gm.LINK.has('g'+o.id)){ensureX(o);const q=readyLoop(o);if(q)pending.push([o,q]);}
const rigs=rigsDigging(),mining=rigs.filter(o=>gm.LINK.has('g'+o.id));const rigKW=l=>l.reduce((a,o)=>a+RIG[o.k].kw,0)/60;if(mining.length)d.miner=rigKW(mining);if(!gm.away)d.room=lightUse();const works=q=>!(q>=1);d.print=1.2*(printJobs().length+pending.length); // finished work that waits for room uses no power
for(const id in MACH)if(busyWith(id)&&works(gm.S.prog[id]))d[id]=MACH[id].kw/60;if(!gm.podNet&&busyWith('furnace',gm.S.sh)&&works(gm.S.sh.prog.furnace))d.furnace=(d.furnace||0)+MACH.furnace.kw/60;for(const o of gm.S.objs)if(isXMach(o)&&gm.LINK.has('g'+o.id)&&o.k!=='xprinter'&&needsPower(o)&&busyX(o)&&works(o.prog)){const b=xBase(o.k);d[b]=(d[b]||0)+XDEFS[o.k].kw/60;}{const n=planPicks(grow);if(n)d.picker=n*PICK_KW/60;const m=planSowing(grow);if(m)d.sower=m*SOW_KW/60;const c=planCarts();if(c)d.farmcart=c*CART_KW/60;const f=planPcs();if(f)d.farmpc=f*PC_KW/60;if(planGasPc())d.gaspc=GPC.kw/60;}if(gm.S.res)d.lab=labKW()/60;{let n=0;for(const k in gm.S.hat)if(smartAt(k))n++;if(n)d.sort=n*SORT_KW/60;}{const n=dataDemand().kw;if(n)d.data=n/60;}
const melting=piped('melt','wtank')&&gm.S.ice>0&&hasRoom(supplyOf('melt'),2)&&live('melt');if(melting)d.melt=.1;const rec=recycling(dt);if(rec.length)d.recycle=recycleUse(rec,dt);const gas=pumping(dt);{const p=pumpUse(gas.filter(p=>isPump(p.o)),dt),f=pumpUse(gas,dt)-p;if(p>0)d.gpump=p;if(f>0)d.gfilter=f;}const mixed=blending(dt);if(mixed.length)d.gmixer=blendUse(mixed,dt);const cold=liquefying(dt),cool=coolUse();if(cold.length)d.liquefier=liquefyUse(cold,dt);const airy=scrubbing(dt);if(airy.length)d.scrubber=scrubUse(airy,dt);if(cool)d.cryo=cool;sunCharge(dt);const bug=chargeNeed(),bugKW=bug?bug.kw/60:0,bugBase=bug&&gm.LINK.has(bug.id),bugPod=bug&&!!gm.podNet&&gm.podNet.includes(bug.id);if(bugBase)d.buggy=bugKW;
let use=Object.values(d).reduce((a,b)=>a+b,0);gm.litBeds=lit;
let gen=0;for(const o of gm.S.objs)if(o.k==='solar'){o.dust=up('brush')?0:Math.min(1,o.dust+dt/1500);if(gm.LINK.has('g'+o.id))gen+=genOf(o,dl);}
gen+=rtgNow();const ls=gm.away?0:airUse(gen,dt);
for(const n of gm.NETS){if(n===gm.podNet)continue;let gen=netInfo(n).gen*dt,want=bug&&n.includes(bug.id)?bugKW*dt:0;const l=n.map(obj).filter(o=>o&&o.k==='bat');
if(want&&l.length){const q=Math.min(gen,want);gen-=q;want-=q;charge(q);} // what the panels make goes straight to the buggy, only the rest is stored
const r=l.filter(o=>o.e<capOf(o));for(const o of r)o.e=storeAfter(o.e,gen/r.length,capOf(o),keptIn(o));
if(want){for(const o of n.map(obj))if(o&&o.k==='bat'){const q=Math.min(o.e,want);o.e-=q;want-=q;charge(q);}}}
// fuel cells make what is missing. The electrolyser comes after them and does not see their power as spare, because it takes what all others leave
const cap=powerCap(),keep=baseKeep(),cell=fuelCells(dt,{need:ls+use-gen,e:gm.S.power,cap,keep,dl});
const spl=splitting(dt,{spare:gen-ls-use,e:gm.S.power,cap,keep,dl,floor:cellFloor(cap)});if(spl.length)use+=d.electrolyser=splitUse(spl,dt);gen+=cell;gm.cellNow=cell;
gm.pace=paceFor(gm.S.power,gen-ls,use,dt,gm.cut);gm.cut=gm.pace<=0;gm.wants=d;
gm.draws=Object.assign(Object.fromEntries(Object.entries(d).map(([k,v])=>[k,v*gm.pace])),{air:gm.away?0:lifeUse(),o2:gm.away?0:O2KW/60*gm.o2part});gm.net=gen-use*gm.pace-ls;gm.genNow=gen;gm.useNow=use*gm.pace+ls;gm.S.power=storeAfter(gm.S.power,gm.net*dt,cap,keep);if(gm.S.power<1e-9)gm.S.power=0;sync();
if(!gm.away)atmoStep(dt);
gm.lampsOff=gm.cut||gm.S.power<=0;dataPower();const on=!gm.lampsOff,wt=dt*gm.pace,st=shelterStep(dt,rigKW(rigs)-rigKW(mining),shLoop,bugPod?bugKW:0);if(bugBase&&on)charge(bugKW*wt);if(bugPod)charge(bugKW*st);
if(st>0&&gm.podNet&&shLoop)startPrint(gm.S.sh,shLoop,1,true);
burnFuel(dt); // needs no power, so it gets the whole step
if(on){for(const p of pending)startPrint(p[0],p[1],1,!orders.includes(p));machines(wt);tickPickers(wt);tickSowers(wt);tickCarts(wt);runLinks(wt);} // wt and st: working time of the base and of the shelter
if(st>0)runMachine('furnace',gm.S.sh,st);
if(on){pump(gas,dt,wt);blend(mixed,dt,wt);split(spl,dt,wt);liquefy(cold,dt,wt);scrub(airy,dt,wt);}
chill(dt,on?wt:0);fillPad(dt);refuel(dt); // the pad takes its fuel without power, and tanks without cooling warm up
if(on)recycle(rec,dt,wt); // before the melter, which waits when this took its room
if(melting&&on){gm.S.melt=Math.min(1,gm.S.melt+wt/4);if(gm.S.melt>=1&&hasRoom(supplyOf('melt'),2)){gm.S.melt=0;gm.S.ice--;addWater(supplyOf('melt'),2);}}
beltStep(dt,rigs.filter(o=>gm.LINK.has('g'+o.id)?on:st>0),o=>(gm.LINK.has('g'+o.id)?wt:st)/dt);
// 1e-9: many small steps can add up to a hair under 1, and a plant that is ripe must not take another refill for that.
// The same goes for a plant that dries out within DRYRIPE of ripe while the base is close to 1 bar; see dryRipe above
const grown=[];for(const q of grow){const {p,t}=q;if(p.c&&p.g<1&&atHome(q)){if(p.m<=0&&on&&!dryRipe(p)&&pumpOn(q))refill(q);if(p.m>0&&gm.S.air>=.5&&(dl>.5||(on&&mode(p.l??1)))){grown.push([q,dl>.5?1:wt/dt]);p.g=p.g+(dl>.5?dt:wt)*(.8+.2*gm.S.bar)*(dl>.5?sunOf(q):1)/growTime(p)/slowOf(t,p.c);p.m=Math.max(0,p.m-(dl>.5?dt:wt)/60/slowOf(t,p.c));}if(p.g>1-1e-9||dryRipe(p))p.g=1;}}
airStep(dt,grown);
if(!gm.away)for(const q of grow)tend(q,dt);
regrow(dt);if(gm.away)meteorsAway(dt);
if(gm.S.res&&on){gm.S.res.t-=wt*labRate(gm.S.res.id);if(gm.S.res.t<=0){const id=gm.S.res.id;gm.S.tech[id]=1;gm.S.res=null;if(CROPS[id])gm.S.up[id]=1;if(gm.started){float('Discovered: '+recipeName(id),LAB.x+LAB.w/2,LAB.y-10,'#ffe08a');}}}
if(on)runPrint(gm.S,PRINT,wt);if(st>0)runPrint(gm.S.sh,pod(),st);
return on;}

// puts crop k in an empty place, whoever pays for it
export function sow(i,k){const {p,t}=spot(i);emptyPlot(p).c=k;gm.S.st.plant+=manyOf(t);}
// by hand: seeds from the backpack go first, coins pay for the others.
export function plantAt(i,k){const q=spot(i),{t}=q,b=seedBill(k,manyOf(t));if(gm.S.cr<b.cost||cropWhy(t,k)||!atHome(q))return false;if(b.seeds)gm.S.bag[seedOf(k)]-=b.seeds;gm.S.cr-=b.cost;sow(i,k);return true;}

// a harvest gives yieldOf(t, k) of crop k: check the room for all of them first
export function reap(i){const {p,t}=spot(i),k=p.c;if(CROPS[k].again){p.n=(p.n||0)+1;p.g=0;delete p.f;}else emptyPlot(p);gm.S.st.harvest+=yieldOf(t,k);return k;}

export function catchUp(sec){sec=Math.min(sec,28800);leaveCold();gm.introRocket=null;gm.away=true;const c0=gm.S.cr,g0=goneOf(),full0=reserveFull();let dark=0,got='';for(let s=0;s<sec;s++){const dt=Math.min(1,sec-s),on=sim(dt);logPower(dt);if(!on)dark+=dt;got=flyRocket(dt)||got;}
gm.away=false;if(got){if(gm.started)orderHere(got);save();}
const pl=spots(),ripe=pl.filter(({p})=>p.c&&p.g>=1),dry=pl.filter(({p})=>p.c&&p.g<1&&p.m<=0),empty=pl.filter(({p})=>!p.c&&!p.x),l=[];const dcr=Math.round(gm.S.cr-c0);
if(got)l.push(`Your order arrived: ${shopItem(got)[1]}.`);if(dcr)l.push(`Your balance changed by ${dcr>0?'+':''}${dcr} credits.`);if(ripe.length)l.push(count(ripe)+' ready to harvest.');if(dry.length)l.push(count(dry)+' waiting for water.');if(empty.length)l.push(count(empty)+' empty.');if(dark>60)l.push(`The lamps rested for ${timeText(dark)} without power.`);{const n=goneOf()-g0;if(n>.05)l.push(`${unitText(n)} of liquid fuel boiled off, because the cold tanks had no cooling.`);if(!full0&&reserveFull())l.push('The landing pad has the liquid fuel for a flight.');}return l;}

// A press on an empty bed or planter means planting, with the seed that is chosen at that moment (t.seed). Any other press there never plants, whatever happens before its turn.
// Pressing a bed that still waits for its seed again, with another seed chosen, changes that seed. And when a picker took the fruit of a harvest that still waits, a new press on the empty bed turns it into planting
export function addTask(t){gm.panned=false;if(t.k==='plot'&&t.seed===undefined){const q=spot(t.i);t.seed=q&&!q.p.c&&!q.p.x?gm.S.seed:null;}
// pressed while it was ripe: then it is a harvest and nothing else, also when a picker takes the fruit first (gone())
if(t.k==='plot')t.ripe=isRipe(t.i);
const same=t.k!=='go'&&[P.cur,...P.queue].find(q=>q&&q.k===t.k&&q.i===t.i);if(same){if(t.seed&&same.seed!==t.seed){same.seed=t.seed;sfx('tap');}if(t.k==='plot'){same.ripe=t.ripe;gm.swept.add(t.i);}return;}if(P.queue.length>30)return;if(t.k==='plot')gm.swept.add(t.i);P.queue.push(t);sfx(t.k==='go'?'move':'tap');}

import {bindChest,currentChest} from './chests.js';
import {clearCrates,currentCrate,dropCrate} from './salvage.js';
import {BAYS,drivesIn,isRack} from './digital.js';
import {dataDemand,dataPower,linkWhy,netOf,offWhy,pair,relinkData} from './datanet.js';
import {deviceNear,openDevice} from './digital-ui.js';
export function rectOf(t){return t.k==='bug'?byId(t.i)?carRect(byId(t.i)):COT:t.k==='garage'?t.o:t.k==='sorter'?tileRect(t.i):t.k==='chest'||t.k==='data'||t.k==='salv'||t.k==='cozy'||t.k==='tank'&&t.o?t.o:t.k==='xmach'?t.o: t.k==='ent'?(t.i==='ship'?rocketRect():pod()||HULL):t.m?ITEMS[t.m]||obj(t.m)||COT:t.k==='lab'?LAB:t.k==='btn'?BTN:t.k==='hop'?hopSpot():t.k==='use'?ctxRect(t.id):t.k==='plot'?spot(t.i)?.r||COT:t.k==='melt'?MELT:t.k==='pad'?PADR:t.k==='bike'?BIKE:t.k==='term'?spotRect(t):t.k==='ore'?node(t.i)||COT:t.k==='print'?PRINT:t.k==='crate'?CRATE:t.k==='build'?t:t.k==='wreck'?WRECK[t.i]:t.k==='gpipe'?portObj(t.b)||COT:t.k==='wire'||t.k==='dwire'?obj(t.b==='base'?t.a:t.b)||COT:t.k==='solar'?obj('g'+t.i)||COT:t.k==='cat'?{x:CAT.x-5,y:CAT.y-6,w:10,h:8}:{x:t.x,y:t.y,w:1,h:1};}

const isRipe=i=>{const p=spot(i)?.p;return!!p?.c&&p.g>=1;},gone=t=>t.ripe&&!t.seed&&!isRipe(t.i);
const noRoom=n=>n>1?`Make room in your backpack for ${n}`:'Backpack full: visit the rocket';
export function begin(t){ // can this be done, and how long
if(['chest','data','salv','xmach','sorter'].includes(t.k))return .2;if(t.k==='bug'||t.k==='garage')return .2;if(t.k==='use')return .25;if(t.k==='ent')return .3;if(t.k==='build')return 1.2;if(t.k==='wire'||t.k==='dwire')return .6;
if(t.k==='wreck'){if(!gm.S.wreck[t.i])return 0;if(!up('printer')){no('Broken. A 3D printer could reuse the metal');return 0;}if(fitN(WKIND[t.i])<1){no('Backpack full');return 0;}return 1.6;}
if(t.k==='plot'){const q=spot(t.i);if(!q||gone(t))return 0;const p=q.p,many=manyOf(q.t);if(t.seed){if(p.c||p.x)return 0;const w=plantWhy(q,t.seed);if(w){no(w);return 0;}return .35;}if(p.x)return .6;if(!p.c)return 0;if(p.g>=1){const n=yieldOf(q.t,p.c);if(fitN(p.c)<n){no(noRoom(n));return 0;}return .35;}if(p.m<.6){if(!tanks().length){no('Place a water tank first');return 0;}const need=drink(q);if(!supplyAt(t.i,need)){no(many>1&&hasWater(tanks(),need/2)?`Both plants need water: ${need} from one tank`:'No water: bring ice to the melter');return 0;}return .45;}return 0;}
if(t.k==='ore'){
const n=node(t.i);if(!n||n.dead)return 0;
if(t.clear){if(n.x!==t.ox||n.y!==t.oy||gm.rocks.some(q=>q.n===n.a)){no('Patch moving. Try again after impact.');return 0;}
if(gm.S.objs.some(o=>o.k==='miner'&&nodeUnder(o)===t.i)){no('Pick up the ice rig first');return 0;}
if(fitN(n.k)<nodeLeft(t.i)){no('Make room in your backpack for the remaining ore');return 0;}
if(!nodeLeft(t.i))return 1.6;}
const ice=n.k==='ice';if(!ice&&!up('printer')&&!pod()){no('I need the shelter first, to smelt and print with this');return 0;}if(nodeLeft(t.i)<1){no(ice?'More frost will form soon':'Mined out for now');return 0;}if(fitN(n.k)<1){no('Backpack full');return 0;}return ice?1.35:worn('ipick')?.8:1.6;}
if(['print','term','lab','btn','hop','mach','atmo','tank','pipe','gpipe'].includes(t.k))return .3;if(t.k==='crate'){if(!crateItems().some(k=>fitN(k)>0)){no(crateItems()[0]==='printer'?'The printer needs 4 free slots in your backpack':'No room in your backpack');return 0;}return 1.5;}
if(t.k==='melt')return .3;
if(t.k==='pad'){return .5;}
if(t.k==='bike'){if(gm.S.power>=powerCap()-1){no('The batteries are full');return 0;}return 3;}
if(t.k==='solar'){const o=obj('g'+t.i);if(!o)return 0;if(o.dust<.08){no('Sparkling clean already');return 0;}return 1.3;}
if(t.k==='cat')return .3;if(t.k==='cozy')return gm.S.objs.includes(t.o)?.3:0;return 0;}

// everything in the backpack that Earth buys goes into the rocket's hold
function loadPad(x,y){let n=0;for(const c of SELLS){const m=gm.S.bag[c]||0;if(!m)continue;n+=m;gm.S.hold[c]=(gm.S.hold[c]||0)+m;gm.S.pad+=m*sellOf(c);gm.S.bag[c]=0;}gm.S.st.sold+=n;if(n){sfx('drop');puff(x,y+6,'#cfc8dc',8);}}

export function finish(t){gm.saveT=Math.max(gm.saveT,9);const r=rectOf(t),x=r.x+r.w/2,y=r.y;
if(t.k==='xmach'){if(!gm.S.objs.includes(t.o)||rectDist(t.o,P.x,P.y)>20){no('Cannot reach machine');return;}setStation('base');gm.xmId=t.o.id;gm.breedAsk=null;if(!isOn('machine'))panel('machine');else hud();return;}
if(t.k==='bug'){const v=byId(t.i);if(!v)return;if(driven()===v)panel('trunk');else{panel(null);climbIn(v);save();}hud();return;}
if(t.k==='garage'){if(!gm.S.objs.includes(t.o))return;gm.garageId=t.o.id;sfx('switch');if(!isOn('garage'))panel('garage');else hud();return;}
if(t.k==='sorter'){if(smartAt(t.i)){sfx('switch');openSorter(t.i);}return;}
if(t.k==='data'){if(!gm.S.objs.includes(t.o)||rectDist(t.o,P.x,P.y)>18){no('Cannot reach that device');return;}sfx('switch');openDevice(t.o);return;}
if(t.k==='chest'){if(!gm.S.objs.includes(t.o)||rectDist(t.o,P.x,P.y)>18){no('Cannot reach chest');return;}if(isOn('chest'))panel(null);bindChest(t.o);panel('chest');return;}
if(t.k==='salv'){if(!gm.S.salv.includes(t.o)||rectDist(t.o,P.x,P.y)>20){no('Cannot reach the crate');return;}if(isOn('store'))panel(null);setStation('salv');gm.crateId=t.o.id;panel('store');return;}
if(t.k==='ent'){if(t.i==='pod'&&!pod())return;const inside=P.in===t.i;P.in=t.i;if(!inside)sfx('door');if(t.i==='pod'){if(inside){if(!isOn('pod'))panel('pod');}else{panel(null);gm.S.did.podin=1;}}else{gm.S.did.ship=1;if(landerHere()){setStation('ship');if(!isOn('store'))panel('store');}else{loadPad(x,y);if(!isOn('rocket'))panel('rocket');}}save();hud();return;}
if(t.k==='use'){use(t.id,t.cmd);return;}
if(t.k==='plot'){const q=spot(t.i);if(!q||gone(t))return;const p=q.p,many=manyOf(q.t);if(t.seed){if(p.c||p.x)return;const w=plantWhy(q,t.seed),b=seedBill(t.seed,many);if(w)no(w);else if(plantAt(t.i,t.seed)){spend(b.cost,x,y+8);if(b.seeds){hud();float(`−${b.seeds} seed${b.seeds>1?'s':''}`,x,y-4,'#e8cfa0');}sfx('plant');puff(x,y+7,'#6b4934',7);}}else if(p.x){p.x=null;sfx('plant');puff(x,y+6,'#8a6a3f',12,-20);float(bedLike(q.t)?'Bed cleared':'Planter cleared',x,y-4,'#e8cfa0');}else if(!p.c)return;else if(p.g>=1){const n=yieldOf(q.t,p.c);if(fitN(p.c)<n){no(noRoom(n));return;}const k=reap(t.i);gm.S.bag[k]=(gm.S.bag[k]||0)+n;sfx('pick');puff(x,y+3,'#86cf62',9,-24);float(`+${n} ${CROPS[k].n}`,x,y-4,'#c9f29b');}else if(supplyAt(t.i,drink(q))){waterPlants(supplyAt(t.i,drink(q)),drink(q));p.m=1;gm.S.st.water++;sfx('water');puff(x,y+2,'#8fdcf2',12,-17);}}

if(t.k==='ore'){const n=node(t.i),k=n&&n.k,l=leftOf(n);
if(!n||n.dead)return;
if(t.clear){if(n.x!==t.ox||n.y!==t.oy||rectDist(n,P.x,P.y)>18||gm.rocks.some(q=>q.n===n.a)||gm.S.objs.some(o=>o.k==='miner'&&nodeUnder(o)===t.i)){no('Cannot clear this site right now');return;}
if(l&&fitN(k)<1){no('Backpack full');return;}}
if(l>0){dig(n);gm.S.bag[k]=(gm.S.bag[k]||0)+1;if(k==='ice')gm.S.st.mine++;sfx('breakOre',k);puff(x,y+5,MCOL[k][1],10,-23);float('+1 '+ITEMN[k].toLowerCase(),x,y-4,MCOL[k][1]);if(l>1&&fitN(k)>0)P.queue.unshift(t);}
if(t.clear&&l<=1){clearNode(n);hideCtx();puff(x,y+5,'#cfc8dc',12,-18);float('Site cleared',x,y-16,'#9df08a');save();hud();}}
if(t.k==='atmo'){sfx('switch');if(!$('atmo').classList.contains('on'))panel('atmo');}
if(t.k==='tank'){sfx('water');float(isRecycler(t.o)?recyclerState(t.o):`Water ${waterText(supplyOf(t.i))}`,x,y-10,'#8fdcf2');}
if(t.k==='pipe'){if([t.a,t.b].some(k=>ITEMS[k]?!owned(k):!obj(k)))return;if(!gm.S.pipes.some(p=>p.includes(t.a)&&p.includes(t.b))){if(!(gm.S.bag.pipe>0)){no('No pipe in your backpack');return;}gm.S.bag.pipe--;gm.S.pipes.push([t.a,t.b]);settleWater();}sfx('switch');sfx('water');float('Pipe connected',x,y-8,'#8fdcf2');save();}
if(['mach','print'].includes(t.k))setStation('base');
if(t.k==='mach'){gm.curM=t.m;gm.xmId=null;sfx('switch');if(!$('machine').classList.contains('on'))panel('machine');else hud();}
if(t.k==='term'){sfx('switch');if(!$('shop').classList.contains('on'))panel('shop');}
if(t.k==='print'){sfx('switch');if(!isOn('craft'))panel('craft');}
if(t.k==='crate'&&gm.S.crate){const got=[],rest=[];for(const k of crateItems())if(fitN(k)>0){gm.S.bag[k]=(gm.S.bag[k]||0)+1;got.push(ITEMN[k]);}else rest.push(k);gm.S.crate=rest.join(',')||0;relayout();sfx('buy');puff(x,y+4,'#d9b48c',16,-24);float(got.join(' and ')+' in your backpack',x,y-8,'#ffe08a');save();if(!$('inv').classList.contains('on'))panel('inv');}
for(const [k,id] of [['lab','tech'],['melt','melter'],['btn','rocket'],['pad','rocket'],['hop','hopper']])if(t.k===k){if(k==='pad')loadPad(x,y);else sfx('switch');if(!$(id).classList.contains('on'))panel(id);}
if(t.k==='bike'){float('+'+energyText(.6),x,y-14,'#ffe08a');if(!P.queue.length&&gm.S.power<powerCap()-1)P.queue.push(t);}
if(t.k==='build'&&isPiece(t.kind)){const k=tileKey(t.x,t.y);if(!(gm.S.bag[t.kind]>0)||!pieceOK(t.kind,k)){no('That does not fit any more');return;}gm.S.bag[t.kind]--;if(gm.S.belts[k]!==undefined)give(beltItem(k),1);delete gm.S.tier[k];setPiece(k,t.kind,t.dir);sfx('buy');float(ITEMN[t.kind]+' placed',x,y-6,'#c9f29b');save();hud();return;}
if(t.k==='build'){if(!(gm.S.bag[t.kind]>0)||t.kind==='pad'&&up('pad')||!(isRoom(t.kind)?fitsRoom(t):fitsOut({...t,k:t.kind}))){no(gm.S.bag[t.kind]>0&&lockWhy(()=>isRoom(t.kind)?fitsRoom(t):fitsOut({...t,k:t.kind}),true)||domeWhy({...t,k:t.kind})||'That does not fit any more');return;}const wasOut=!indoors(P.x,P.y);gm.S.bag[t.kind]--;if(isRoom(t.kind))gm.S.rooms.push(...newRooms(t,gxOf(t.x+1),gyOf(t.y+1)));else if(t.kind==='pad'){gm.S.up.pad=1;gm.S.pos.pad=[t.x,t.y];applyPos();if(!landerHere()&&gm.S.rocket!=='pad'){gm.S.rocket='order';gm.S.rkt=12;float('A rocket is on its way!',padX(),padY(120),'#ffe08a');}}else{const no={id:gm.S.nid++,k:t.kind.replace('2',''),big:t.kind.endsWith('2')?1:0,x:t.x,y:t.y,w:t.w,h:t.h,e:0,dust:0};gm.S.objs.push(no);if(isPlanter(no))no.plot=newPlot();if(isRack(no))no.bays=Array(BAYS).fill(null);if(isPort(no)){no.r=newRule(no.k);no.credit=0;}if(isXMach(no))ensureX(no);if(isRecycler(no))takePend(no);if(isGasDev(no))takeKeptGas(no);if(isSower(no))giveLeft(no);if(isCart(no))bindCart(no);if(isPc(no))no.rows=[];if(isGasPc(no))takeRules(no);}relayout();if(wasOut&&(gm.S.lockOff&&indoors(P.x,P.y)||isRoom(t.kind)&&hit(t,P.x,P.y)&&!indoors(P.x,P.y)&&!atLarge(P.x,P.y)))stepOut();sfx('buy');puff(x,y+t.h/2,'#cfc8dc',16,-20);float(PART[t.kind]+' placed',x,y-6,'#c9f29b');save();}
if(t.k==='wire'){const ok=[t.a,t.b].every(i=>i==='base'||obj(i))&&cableLen(t.a,t.b)<=CABLE;if(!ok){no('That cable does not reach');return;}if(!gm.S.wires.some(w=>w.includes(t.a)&&w.includes(t.b))){if(!(gm.S.bag.cable>0)){no('No cable in your backpack');return;}gm.S.bag.cable--;regrid(()=>gm.S.wires.push([t.a,t.b]));}sfx('switch');sfx('ice');float(gm.LINK.has(t.a)?gm.S.rooms.length?'Connected to the base':'Connected to the shelter':wired(t.a)?'Connected to the shelter':'Connected',x,y-8,'#c9f29b');save();}
if(t.k==='gpipe'){const w=gasWhy(t.a,t.b)||(gm.S.bag.gpipe>0?'':'No gas pipe in your backpack');if(w){no(w);return;}const mix=joinMix(t.a,t.b);if(!agreed(t.ok,mix)){no(`Now mixes ${mix.text}. Connect it again to agree`);return;}gm.S.bag.gpipe--;joinPorts(t.a,t.b);sfx('switch');float('Gas pipe connected',x,y-8,'#ffd9a0');save();hud();}
if(t.k==='dwire'){const w=linkWhy(t.a,t.b)||(gm.S.bag.dcable>0?'':'No data cable in your backpack');if(w){no(w);return;}gm.S.bag.dcable--;gm.S.dataLinks.push(pair(t.a,t.b));relinkData();sfx('switch');sfx('ice');const o=obj(t.b),c=netOf(o),n=c.objs.length;float(c.ctrls.length>1?offWhy(o):`${n} devices connected`,x,y-8,c.ctrls.length>1?'#ffc2b0':'#d8ccff');save();}
if(t.k==='wreck'&&gm.S.wreck[t.i]){gm.S.wreck[t.i]=0;const wk=WKIND[t.i];gm.S.bag[wk]=(gm.S.bag[wk]||0)+1;relayout();sfx('drop');puff(x,y+6,'#c0b4b6',12,-20);float('+1 '+wk,x,y-4,'#f0c9a8');}
if(t.k==='solar'&&obj('g'+t.i)){obj('g'+t.i).dust=0;puff(x,y+6,'#cfc8dc',14,-16);float('All clean',x,y+2,'#bdf0ff');}
if(t.k==='cat'){CAT.love=2;CAT.wait=4;CAT.path=[];sfx('meow');}
if(t.k==='cozy'&&gm.S.objs.includes(t.o)){const s=touch(t.o),juke=t.o.k==='jukebox';sfx('switch');float(juke?nextSong():s,t.o.x+t.o.w/2,t.o.y-(juke?30:t.o.k==='statue'?32:22),'#ffe08a');}}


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

// an empty suit does not end it at once: this many seconds are left to reach air
export const GRACE=8;

export function breathe(dt){gm.oxy=Math.min(gm.oxy,airMax());if(!P.lock){const lk=inLock(P.x,P.y),la=along(P.x,P.y),want=lk&&gm.S.air>=.5?(la<0?0:la>=24?4:P.suit):lk||gm.S.air<.5||!inRoom(P.x,P.y)?4:0;P.st=(P.st||0)+dt;if(P.suit!==want&&P.st>.13){P.st=0;P.suit+=want>P.suit?1:-1;sfx(P.suit===4?'helmet':'zip');}if(gm.S.air<.5)gm.air=gm.S.air;else if(!lk)gm.air=P.suit===4?0:1;}
const safe=(P.in&&(P.in!=='buggy'||cabinAir()))||P.lock||(indoors(P.x,P.y)&&gm.S.air>=.5);const wake=()=>gm.fade=Math.max(0,gm.fade-dt*GRACE/1.5);if(safe){wake();gm.oxy=Math.min(airMax(),gm.oxy+dt*airMax()/4);gm.warned=0;return;}
gm.oxy=Math.max(0,gm.oxy-dt);if(gm.oxy>0)wake();else{const b=Math.floor(gm.fade/.8);gm.fade+=dt;if(Math.floor(gm.fade/.8)>b)sfx('heart');}const lv=gm.oxy<=0?3:gm.oxy<12?2:lowAir()?1:0;if(lv>gm.warned){gm.warned=lv;float(lv>2?'No air left! Get inside!':lv>1?'Suit air almost gone!':'Head back now: just enough air to get home',P.x,P.y-24,'#ff9a90');sfx('no');}if(gm.oxy<=0&&gm.fade>=GRACE)faint();}

// where you come to: your own bed, else the shelter or the lander you arrived in, else the pad, else the base floor. A base without air only counts when nothing else is left
export function wakeAt(){const [x,y]=[COT.x+COT.w/2,COT.y+COT.h/2],bed=owned('cot')&&inRoom(x,y)&&!cutOff(x,y); // a bed that you cannot get away from is no place to wake up
return bed&&gm.S.air>=.5?'bed':pod()?'pod':landerHere()?'ship':up('pad')?'pad':bed?'bed':'base';}

export function faint(){const c=Math.min(50,Math.floor(gm.S.cr*.1)),n=ALL.some(k=>gm.S.bag[k]>0&&!keeps(k));gm.S.cr-=c;spend(c,P.x,P.y-8);gm.S.bag=Object.fromEntries([...ALL,...drivesIn(gm.S.bag)].filter(k=>gm.S.bag[k]>0&&keeps(k)).map(k=>[k,gm.S.bag[k]]));gm.S.inv=[];gm.hand=null;endMove(false);gm.wire=null;hideCtx();P.lock=null;P.queue=[];P.cur=null;P.path=[];P.in=null;
// drives are left in a crate where you fell, never lost; when no crate can stand there you keep them
const disks=drivesIn(gm.S.bag),left=disks.length&&dropCrate(Object.fromEntries(disks.map(k=>[k,1])),P.x,P.y,true);if(left)for(const k of disks)delete gm.S.bag[k];
const one=disks.length===1,where=!disks.length?[]:[left?`Your data drive${one?' is':'s are'} in a salvage crate where you fell. The map shows it.`:`There was no safe spot for a crate, so you still have your data drive${one?'':'s'}.`];
const at=wakeAt(),o=pod();if(at==='bed'){P.x=COT.x+COT.w/2;P.y=COT.y-6;}else if(at==='pod'){P.x=o.x+22;P.y=o.y+o.h;P.in='pod';}else if(at==='ship'){P.x=108;P.y=196;P.in='ship';}else if(at==='pad'){P.x=padX();P.y=padY(180);if(gm.S.rocket==='pad'&&gm.RK.s==='idle')P.in='ship';}else[P.x,P.y]=inCell();unstick(P);gm.oxy=airMax();gm.warned=0;P.suit=P.in||at!=='pad'&&gm.S.air>=.5?0:4;gm.panned=false;gm.camX=camT();gm.camY=camTY();save();gm.started=false;
modal('You ran out of air',[`You wake up ${{bed:'in your own bed',pod:'in the shelter',ship:'in the lander',pad:P.in?'in your rocket':'beside the landing pad',base:'on the floor of your base'}[at]}. The rescue cost ${c} credits${n?' and everything in your backpack':''}.`,...where,gm.S.air<.5&&(at==='bed'||at==='base')?'The base has no air either. Check the power and the oxygen generator.':'Your suit is full again.'],'Get up');}

export function doors(dt){const near=(e,a)=>Math.abs(along(e.x,e.y)-a)<19&&cross(e.x,e.y)<17;
const a=!gm.S.lockOff&&!P.lock&&((near(P,-5)&&(P.suit<4||gm.S.air<.5)))?1:0,b=!gm.S.lockOff&&!P.lock&&((near(P,25)&&P.suit===4))?1:0;
if(a!==gm.tIn||b!==gm.tOut)sfx('door');gm.tIn=a;gm.tOut=b;gm.dIn+=clamp(a-gm.dIn,-dt*5,dt*5);gm.dOut+=clamp(b-gm.dOut,-dt*5,dt*5);
if(gm.AC){const m=P.suit===4,far=1-.8*Math.min(1,gm.fade/GRACE);gm.lpM.frequency.setTargetAtTime((m?1900:2300)*far,gm.AC.currentTime,.25);gm.lpS.frequency.setTargetAtTime((m?1900:12000)*far,gm.AC.currentTime,.2);}}


export function update(dt){gm.clock+=dt;if(!gm.S.stepped){land0(dt);return;}if(gm.lay&&gm.lay.drag){const q=gm.lay.drag,d=q.sx<.08?-1:q.sx>.92?1:0,e=q.sy<(skyH()+8)/gm.VH?-1:q.sy>.92?1:0;if(d||e){gm.camX+=d*90*dt;gm.camY+=e*90*dt;layMove(gm.camX+q.sx*gm.VW,gm.camY+q.sy*gm.VH);}}if(gm.arr&&gm.arrD.drag){const d=gm.arrD.sx<.1?-1:gm.arrD.sx>.9?1:0,e=gm.arrD.sy<(skyH()+8)/gm.VH?-1:gm.arrD.sy>.9?1:0;if(d||e){gm.camX+=d*80*dt;gm.camY+=e*80*dt;dragItem(gm.camX+gm.arrD.sx*gm.VW,gm.camY+gm.arrD.sy*gm.VH);}}sim(dt);doors(dt);if(clearCrates()&&isOn('store')&&gm.st==='salv')panel(null);if(isOn('chest')&&(!currentChest()||rectDist(currentChest(),P.x,P.y)>22))panel(null);if(isOn('digital')&&!deviceNear())panel(null);if(isOn('sorter')&&(!smartAt(gm.sortK)||rectDist(tileRect(gm.sortK),P.x,P.y)>30))panel(null);if($('shop').classList.contains('on')&&shops().every(o=>rectDist(o.r,P.x,P.y)>30))$('shop').classList.remove('on');for(const [i,r] of [['tech',[LAB]],['store',gm.st==='pod'?podR():gm.st==='ship'?[rocketRect()]:[currentCrate()].filter(Boolean)],['pod',podR()],['garage',[garage()].filter(Boolean)],['trunk',trunkCar()?[carRect(trunkCar())]:[]],['melter',[MELT]],['machine',currentXM()||currentHelper()?[currentXM()||currentHelper()]:gm.st==='pod'?podR():[ITEMS[gm.curM]]],['craft',gm.st==='pod'?podR():[PRINT]],['rocket',[PADR,BTN,rocketRect()]],['hopper',[hopSpot()]]])if($(i).classList.contains('on')&&r.every(b=>rectDist(b,P.x,P.y)>26))$(i).classList.remove('on');
breathe(dt);if(!gm.started)return;meteors(dt);logPower(dt);
if(gm.mapOn);else if(gm.arr||gm.menuId||gm.panned||gm.lay)leash();else{const k=1-Math.exp(-dt*7);gm.camX+=(camT()-gm.camX)*k;gm.camY+=(camTY()-gm.camY)*k;}

// player
buggyStep(dt);if(P.in&&P.in!=='buggy'&&((P.cur&&P.cur.k!=='ent')||(P.queue.length&&P.queue[0].k!=='ent'))){P.in=null;sfx('door');}
if(!P.cur&&P.queue.length){P.cur=P.queue.shift();P.path=path(P.x,P.y,rectOf(P.cur));P.legD=1e9;P.act=0;P.need=-1;}
if(P.cur&&driving())drive();if(P.lock)lockStep(dt);else if(P.cur){if(P.path.length&&driving()){walk(P,dt,driveSpeed(dt));rolling(dt);}else if(P.path.length){if(!needLock())walk(P,dt,worn('boots')?72:47);P.anim+=dt*9;P.step+=dt;if(P.step>.27){P.step=0;sfx('step');if(!indoors(P.x,P.y))puff(P.x,P.y,'#c8c1d5',2,-5);}}
else if(P.need>=0||arrived(rectOf(P.cur))){if(P.need<0){P.need=begin(P.cur);const r=rectOf(P.cur);if(Math.abs(r.x+r.w/2-P.x)>3)P.dir=r.x+r.w/2>P.x?1:-1;lookAt(P,r);}if(P.need===0)P.cur=null;else{const a=P.act;P.act+=dt;if(P.cur.k==='ore'&&(P.act/.4|0)>(a/.4|0)){const o=node(P.cur.i);sfx('mine',o?.k);if(o)puff(o.x+8,o.y+4,MCOL[o.k][1],4);}
if(P.cur.k==='bike'){const q=PEDAL*dt,used=clamp(-gm.net*dt,0,q);gm.S.power=storeAfter(gm.S.power+used,q-used,powerCap(),baseKeep());if((P.act/.3|0)>(a/.3|0))sfx('pedal');}
if(P.cur.k==='solar'&&(P.act/.3|0)>(a/.3|0)){sfx('brush');const r=rectOf(P.cur);puff(r.x+rnd(3,22),r.y+7,'#cfc8dc',4);}
if(P.act>=P.need){const t=P.cur;P.cur=null;finish(t);}}}}
// cat
if(up('cat')&&gm.S.rooms.length){CAT.love=Math.max(0,CAT.love-dt);if(CAT.path.length)walk(CAT,dt,17);else if((CAT.wait-=dt)<0){CAT.wait=rnd(9,26);const rm=gm.S.rooms[Math.random()*gm.S.rooms.length|0],spot=spotIn(rm);CAT.path=path(CAT.x,CAT.y,{x:spot[0],y:spot[1],w:1,h:1});}}
// rocket
flyRocket(dt);
if(owned('melt')&&gm.S.ice>0&&!gm.lampsOff&&live('melt')&&Math.random()<dt*4)gm.parts.push({x:MELT.x+11+rnd(-3,3),y:MELT.y-2,vx:rnd(-2,2),vy:-9,l:1.2,c:'#e8f5fa88'});
// a rocket called by a landing pad comes down after a short countdown
if(gm.S.rocket==='order'){if(!up('pad')){gm.S.rocket=landerHere()?'lander':'gone';gm.S.rkt=0;}else{gm.S.rkt=(gm.S.rkt||0)-dt;if(gm.S.rkt<=0){gm.S.rocket='pad';gm.S.rkt=0;sfx('rocket');puff(padX(),padY(163),'#cfc8dc',16);float('Your rocket has landed',padX(),padY(140),'#ffe08a');save();}}}
rocketSmoke(dt);
for(const p of gm.parts){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=17*dt;p.l-=dt;}gm.parts=gm.parts.filter(p=>p.l>0);}


export function wilt(c,t){if(!t)return c;const k=c+t;if(wiltC[k])return wiltC[k];const v=[1,3,5].map((i,n)=>Math.round(parseInt(c.slice(i,i+2),16)*(1-t*.85)+[150,108,52][n]*t*.85));return wiltC[k]=`rgb(${v})`;}

// signs sit above the night shading so they stay readable
// a powered beacon puts a marker on the screen edge; indoor ones stand for the base
export function beacons(){const l=[];if(gm.S.power<=0)return l;if(gm.S.wall.some(m=>m.k==='wbeacon')||gm.S.objs.some(indoorB))l.push(gm.S.lockOff?{x:BX+gm.S.rooms[0][0]*T+28,y:BY+gm.S.rooms[0][1]*T+28,icon:'air'}:{x:gm.LK.ex,y:gm.LK.ey,icon:'air'});
for(const o of gm.S.objs)if(o.k==='beacon'&&!indoorB(o)&&gm.LINK.has('g'+o.id))l.push({x:o.x+4,y:o.y,icon:'beacon'});return l;}

export const riding=()=>P.cur&&P.cur.k==='bike'&&P.need>0&&!P.path.length;
// seconds until the rocket is back on the pad, or null when it is free
export const rocketBack=()=>gm.S.flight?flightLeft():gm.S.go&&(gm.S.pad||gm.S.buy)?timeOf()+Math.max(0,LOAD-gm.RK.t):null;
// how much of the flight is done, from 0 to 1
export const flown=()=>clamp(1-(rocketBack()||0)/(gm.S.flight?.for||timeOf()),0,1);

export function deliver(){const id=gm.S.buy,i=shopItem(id);gm.S.buy=null;if(!i)return'';const boxed=k=>{gm.S.crate=[gm.S.crate,k].filter(Boolean).join(',');};if(id==='printer')boxed(id);else if(i[4])dropCrate(i[4],PADZ.x+9,PADZ.y+36);else{gm.S.up[id]=Math.min(i[3].length,up(id)+1);if(id==='boots'||COZY[id])boxed(id);if(id==='pack')boxed(up('pack')>1?'pack2':'pack');delete gm.S.off[id];}
relayout();if(!gm.away){if(gm.started)orderHere(id);save();}return id;}
function orderHere(id){sfx('buy');float(id==='printer'?'Your 3D printer has landed!':shopItem(id)[1]+(GEAR[id]||COZY[id]||shopItem(id)[4]?' has landed!':' delivered!'),P.x,P.y-30,'#ffe08a');}

// One step of the rocket, live and in catchUp(). The saved arrival time decides (flights.js), so a flight takes as long in a hidden tab or a closed game, and pays once. Returns the order that landed
function flyRocket(dt){if(!gm.S.flight){gm.RK={s:'idle',t:gm.RK.s==='idle'?gm.RK.t+dt:0};if(gm.S.go&&(gm.S.pad>0||gm.S.buy)&&gm.RK.t>LOAD)launch();return'';}
if(flightLeft()<=0)return landed();
const was=gm.RK.s;gm.RK=stage();if(gm.RK.s==='down'&&was!=='down'&&!gm.away)sfx('rocket');return'';}
function launch(){const show=!gm.away,pay=gm.S.pad-fuelCost();if(P.in==='ship'&&gm.S.rocket==='pad'){P.in=null;if(show)sfx('door');}
takeOff();gm.RK=stage();gm.S.flying+=pay;gm.S.pad=0;gm.S.go=0;if(gm.S.hold.lettuce){gm.S.ship++;if(show&&gm.S.ship===2&&!up('printer'))float('Earth can send a 3D printer now: check the terminal',padX(),padY(120),'#ffe08a');}gm.S.hold={};
if(show){float('Liftoff!',padX(),padY(100),'#fff3c0');const n=gm.S.flight.service==='sponsored'?sponsoredLeft():9;if(n<2)float(n?'One more sponsored flight after this':'This was your last sponsored flight',padX(),padY(136),'#ffe08a');sfx('rocket');save();}}
function landed(){const v=gm.S.flying,show=!gm.away;let got='';delete gm.S.flight;gm.RK=stage();gm.S.flying=0;gm.S.cr+=v;
gm.S.objs.forEach(o=>{if(o.k==='solar'&&!up('brush'))o.dust=Math.min(1,o.dust+.04);});
if(gm.S.buy)got=deliver();if(show){puff(padX(),padY(163),'#cfc8dc',12);if(v)payout(v);save();}return got;}

export const lift=()=>gm.RK.s==='up'?Math.pow(Math.max(0,gm.RK.t-1.1),2)*27:gm.RK.s==='down'?Math.pow(Math.max(0,3.3-gm.RK.t),2)*23:0;

export const burning=()=>gm.RK.s==='up'||(gm.RK.s==='down'&&gm.RK.t<3.45);
export function land0(dt){gm.camX=108-gm.VW/2;gm.camY=150-gm.VH*.62;for(const p of gm.parts){p.x+=(p.vx||0)*dt;p.y+=(p.vy||0)*dt;p.vy=(p.vy||0)+(p.g??0)*dt;p.l-=dt;}gm.parts=gm.parts.filter(p=>p.l>0);if(gm.landFx>=0){gm.landFx+=dt;if(gm.landFx>3.1)gm.landFx=-1;gm.shake=Math.max(0,gm.shake-dt*1.3);}
if(gm.S.landed){P.suit=4;P.x=108;if(!gm.stepT)return;const was=gm.stepT;gm.stepT+=dt;const q=clamp((gm.stepT-.6)/1.9,0,1);P.y=155+q*43;if((was/.32|0)<(gm.stepT/.32|0)&&q>0&&q<1)sfx('step');
if(gm.stepT>2.7){gm.S.stepped=1;P.in=null;P.path=[];P.queue=[];P.cur=null;unstick(P);puff(108,199,'#d9d3e6',14,-8);sfx('drop');float('One small step',108,150,'#ffe08a');save();hud();}return;}
const was=gm.intro;gm.intro+=Math.max(0,dt);
// The menu resumes audio asynchronously. Only the opening second of this
// descent may wait for it, and only while the player can hear the landing.
if(gm.introRocket){
  const live=gm.introRocket===gm.S && gm.intro<=1 && gm.started && !gm.paused &&
    !gm.away && !document.hidden && !gm.S.ma && gm.S.sv;
  if(!live || gm.AC?.state!=='suspended'){
    gm.introRocket=null;
    if(live)sfx('rocket');
  }
}

if(gm.intro>3&&gm.intro<5.4&&Math.random()<dt*22)puff(108+(Math.random()-.5)*80,191,'#cfc8dc',5,-6);
if(was<5&&gm.intro>=5){gm.landFx=0;gm.shake=0;sfx('thud');for(let i=0;i<46;i++){const a=Math.random()*6.283,sp=30+Math.random()*95;gm.parts.push({x:108+Math.cos(a)*8,y:190,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp*.32-Math.random()*26,g:38,l:.6+Math.random()*1.1,c:['#d9d3e6','#cfc8dc','#e8e3f2','#b9b1c9'][i%4]});}for(let i=0;i<14;i++){const a=Math.random()*6.283,sp=50+Math.random()*80;gm.parts.push({x:108,y:191,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp*.4-Math.random()*30,g:60,l:.4+Math.random()*.5,c:i%2?'#ffe08a':'#ffb347'});}}
if(gm.intro>=6){gm.S.landed=1;gm.S.blasted=1;P.x=108;P.y=155;relayout();float('Touchdown. Welcome to the Moon.',108,80,'#ffe08a');save();hud();}}


export const PEDAL=.2,pedalling=()=>riding()?PEDAL:0;

// job: a research project {t, kw} that has not started, to see how it would go. lab in the answer is the seconds until the running project or this one is done; null when the power does not allow it within a day
export function forecast(job){const suns=gm.S.objs.filter(o=>o.k==='solar'&&gm.LINK.has('g'+o.id)).reduce((a,o)=>a+genOf(o,1),0),rt=rtgNow(),d=gm.wants,shared=lights(),lamps=spots().filter(q=>q.p.c&&q.p.g<1&&q.p.m>0&&(q.p.l??1)===1&&atHome(q)).reduce((a,q)=>a+lampUse(q,shared),0),fixed=procs().reduce((a,id)=>a+(d[id]||0),0)+lightUse()+(d.drip||0)+(d.data||0)+(d.picker||0)+(d.sower||0)+(d.farmcart||0)+(d.farmpc||0)+(d.gaspc||0),step=2;const wet=recycleLoad(),pumps=[...pumpLoad(),...mixLoad(),...liquefyLoad(),...scrubLoad()],cool=coolUse(),ice=coldLoad(),spl=splitLoad(),cell=cellLoad(powerCap()),floor=cellFloor(powerCap()),aired=airStored()>1e-6?airLasts():0;let melt=gm.S.ice*4,left=gm.S.res?labSecs():job?job.t:0,lab=null;const labUse=(gm.S.res?labKW():job?job.kw:0)/60,prints=printJobs().map(j=>jobLeft(j));
const cap=powerCap(),keep=baseKeep();let e=gm.S.power,off=null,stopped=gm.cut,bar=gm.S.bar;const life=lifeUse(),can=o2Can();
for(let t=0;t<CYCLE;t+=step){const dl=daylight(gm.S.t+t),sun=suns*sunOn(dl)+rt,busy=fixed+cool+lamps*(1-dl)+(melt>0?d.melt||0:0)+1.2*prints.filter(s=>s>0).length+(left>0?labUse*Math.min(1,left/step):0)+RECYCLE.kw/60*wet.reduce((a,l)=>a+busyIn(l,step),0)+pumps.reduce((a,p)=>a+clamp(p.s/step,0,1)*p.kw,0)/60;
// while there is stored oxygen it holds the setting and the generator rests
const part=can&&t>=aired?o2Paid(o2Need(bar,step),e+(sun-life)*step,1e9,step):0,air=life+O2KW/60*part,gen=sun+cellNext(cell,step,{need:busy+air-sun,e,keep,dl},spl),use=busy+splitNext(spl,step,{spare:sun-air-busy,e,cap,keep,dl,floor}),f=paceFor(e,gen-air,use,step,stopped);stopped=f<=0;bar=t<aired?gm.S.setbar:barAfter(bar,part,step);if(f<.99&&off===null)off=t;melt-=step*f;coldNext(ice,t,step,f);for(const l of wet)l.wait=waitAfter(l,step,f);for(const p of pumps)p.s-=step*f;cellGain(cell,spl,f);splitDone(spl,f);if(left>0){if(left<=step*f)lab=t+left/f;left-=step*f;}prints.forEach((s,i)=>{prints[i]=s-step*f;});
e=storeAfter(e,(gen-use*f-air)*step,cap,keep);if(e<=1e-9){if(part>0&&gen>life)e=0;else{coldNext(ice,t+step,CYCLE-t-step,0);return{off:off===null?t:off,dead:t,lab,boil:ice};}}}
return{off,dead:null,lab,boil:ice};}


export const pct=(p=gm.pace)=>Math.max(1,Math.round(p*100))+'%';
// can anything feed the rooms?
export const baseFed=()=>gm.cellNow>0||gm.S.objs.some(o=>gm.LINK.has('g'+o.id)&&(genOf(o,1)>0||stores(o)));
// the same words for the shelter's own network
export function podState(){const B=gm.B,f=netInfo(gm.podNet);return B.off?B.gen>B.use?'Charging, machines still off':'Machines off':B.pace<.995?`Low power, machines at ${pct(B.pace)}`:f.e>=f.cap-.05?'Full':B.gen>B.use+1e-4?'Charging':'Draining';}
export function powerState(){const bal=gm.net+pedalling();if(gm.S.rooms.length&&!baseFed()&&bal<=0&&gm.S.power<RESERVE.keep)return['No cable to a power source',1];
if(gm.S.power<1&&bal<=0)return['Empty',1];
if(bal>.005&&!gm.lampsOff&&gm.S.power>=powerCap()-.05)return['Full',0];
if(!gm.lampsOff&&gm.pace<.995)return[`Low power, machines at ${pct()}`,0];
if(bal>.005)return[gm.lampsOff?'Charging, machines still off':'Charging',0];
if(gm.lampsOff)return[gm.FC.dead===null?'Machines off, air is safe':`Machines off, air power for ${timeText(gm.FC.dead)}`,1];
if(gm.FC.off!==null)return[`${timeText(gm.FC.off)} at full speed`,gm.FC.off<60?1:0];
return[bal<-.005&&daylight()<.5?'Lasts until sunrise':'',0];}


// water belongs to the base: shown inside it and within about one room of its walls
export const atBase=()=>(pod()&&rectDist(pod(),P.x,P.y)<T)||indoors(P.x,P.y)||(!hereNet()&&gm.S.rooms.some(r=>rectDist({x:BX+r[0]*T,y:BY+r[1]*T,w:T,h:T},P.x,P.y)<=T));

export function traceFlow(){gm.flowOf=new Map();const dl=daylight(),cap=powerCap();[[...gm.LINK],...gm.NETS].forEach((ids,home)=>{const inj={},order=[ids[0]],up={};let G=0;for(const id of ids){const o=id==='base'?null:obj(id);inj[id]=o?genOf(o,dl):0;G+=inj[id];}
const bats=ids.map(obj).filter(o=>o&&stores(o)),own=ids===gm.podNet;
if(home===0){for(const [id,kw] of dataDemand().by)if(id in inj)inj[id]-=kw/60*gm.pace;const ped=pedalling();G+=gm.cellNow;let r=G+ped-gm.useNow;if(r>0&&gm.S.power>=cap-.05){const k=G>0?clamp((gm.useNow-ped)/G,0,1):0;for(const id of ids)inj[id]*=k;r=0;}else if(r<0&&gm.S.power<=.05)r=0;for(const o of bats)inj['g'+o.id]-=r*(r>0?partIn(o,cap,baseKeep()):capOf(o)/cap);}
else if(own){const c=bats.reduce((a,o)=>a+capOf(o),0),full=bats.every(o=>o.e>=capOf(o)-.05);let q=G-gm.B.use;if(q>0&&full){const k=G>0?clamp(gm.B.use/G,0,1):0;for(const id of ids)inj[id]*=k;q=0;}const s='g'+pod().id;inj[s]-=gm.B.use;for(const o of bats)inj['g'+o.id]-=q*(q>0?partIn(o,c,keepAll(bats)):capOf(o)/c);}
else{const room=bats.filter(o=>o.e<capOf(o)-.05);if(!room.length)return;for(const o of room)inj['g'+o.id]-=G/room.length;}
const LN=links(),seen=new Set(order);for(let i=0;i<order.length;i++)for(const w of LN){const v=w[0]===order[i]?w[1]:w[1]===order[i]?w[0]:null;if(v&&!seen.has(v)){seen.add(v);order.push(v);up[v]=[order[i],w];}}
for(let i=order.length-1;i>0;i--){const id=order[i],[p,w]=up[id],f=inj[id];inj[p]=(inj[p]||0)+f;if(Math.abs(f)>.0005)gm.flowOf.set(w,(w[0]===id?1:-1)*f);}});}

export function powerWatch(){traceFlow();gm.FC=forecast();const soon=gm.net+pedalling()<0&&!gm.lampsOff&&gm.FC.off!==null&&gm.FC.off<60;
if(soon&&!gm.powWarned&&gm.started){gm.powWarned=true;float('Low on power: machines slow down soon',P.x,P.y-30,'#ffc2b0');sfx('no');}else if(gm.FC.off===null||gm.FC.off>90)gm.powWarned=false;
if(gm.FC.boil.n>=1){if(!gm.coldWarned&&gm.started){gm.coldWarned=true;float('Cold tanks will lose fuel: not enough power',P.x,P.y-42,'#ffc2b0');sfx('no');}}else if(!(gm.FC.boil.n>0))gm.coldWarned=false;}

export function buy(id){const i=shopItem(id),l=up(id);if(!i||!inShop(i)||l>=i[3].length||gm.S.cr<i[3][l]||(id==='printer'&&(gm.S.ship<2||hasPrinter())))return;
if(FURNI[id]&&made(id)){no('You already have one in your items');return;}
if(gm.RK.s!=='idle'||gm.S.buy){sfx('no');return;}
gm.S.cr-=i[3][l];gm.S.buy=id;gm.S.go=1;gm.RK.t=0;spend(i[3][l],padX(),padY(140));float('Coins to the rocket!',P.x,P.y-26,'#ffe08a');save();hud();}

export function resetActors(){if(!pod()&&!gm.S.rooms.length&&landerHere()&&!made('shelter'))gm.S.cargo.shelter=1; // it could be lost for good by running out of air: a farm without one gets it back in the lander
gm.DG={of:new Map(),comps:[]};genWorld();remap();gm.LK=geo(gm.S.lock);gm.HELD=null;gm.B={pace:1,cut:false,off:false,use:0,gen:0};relink();gm.NEW=null;gm.wire=null;gm.warned=0;gm.cut=false;P.x=108;P.y=198;P.in=null;gm.intro=0;
gm.introRocket=gm.S.landed||document.hidden||gm.S.ma||!gm.S.sv?null:gm.S;gm.genOn=false;gm.o2part=0;
gm.stepT=0;P.path=[];P.queue=[];P.cur=null;CAT.x=148;CAT.y=180;CAT.path=[];gm.RK=stage();gm.xmId=null;gm.st='base';gm.hand=null;gm.parts=[];gm.smoke=[];gm.rocks=[];gm.shake=0;gm.panned=false;gm.camX=camT();gm.zT=gm.S.zm||1;size();gm.camX=camT();gm.camY=camTY();gm.oxy=airMax();gm.fade=0;gm.arr=false;relinkData();hideCtx();cv.style.cursor='pointer';P.suit=0;P.lock=null;gm.air=1;gm.arrD=null;applyPos();placeNew();[P,CAT].forEach(unstick);restorePlace();growBench();gm.crateId=null;gm.chestId=null;gm.devId=null;gm.bayPick=null;gm.bayD=null;gm.blankAsk=null;settle();}

// ---------- ice rigs and belts ----------
// the belt piece a rig drops its ice on: any piece touching it that does not point back into it
export function outlet(o){return leads(o).find(k=>gm.S.bits[k]===undefined);}
// the tiles around a spot, each with the directions that point back into it; only worked out once
const AROUND=new Map();
function around(o){const at=o.x+','+o.y;let l=AROUND.get(at);if(!l){if(AROUND.size>500)AROUND.clear();l=[];const big={x:o.x-TL,y:o.y-TL,w:o.w+2*TL,h:o.h+2*TL};for(let v=Math.floor(big.y/TL);v*TL<big.y+big.h;v++)for(let u=Math.floor(big.x/TL);u*TL<big.x+big.w;u++){const k=u+','+v;if(over(big,tileRect(k))&&!over(o,tileRect(k)))l.push([k,[0,1,2,3].map(d=>over(o,tileRect(ahead(k,d))))]);}AROUND.set(at,l);}return l;}
const leads=o=>{const l=[];for(const [k,into] of around(o)){const d=gm.S.belts[k];if(d!==undefined&&!into[d]&&!gm.S.hat[k])l.push(k);}return l;};

export function rigsDigging(){return gm.S.objs.filter(o=>isRig(o.k)&&!o.buf&&wired('g'+o.id)&&rigNode(o)!==null);}
export const patchLeft=a=>a?a.ids.reduce((n,i)=>n+nodeLeft(i),0):0;

export const rigText=o=>`${o.k==='orerig'?'Ore rig':'Ice rig'}, ${rigState(o)}`;
export function rigState(o){const i=rigNode(o),ore=o.k==='orerig',a=ore&&rigPatch(o),w=a&&gm.S.wait[a.id];return(!wired('g'+o.id)?'needs a cable':(gm.LINK.has('g'+o.id)?gm.lampsOff:gm.B.off)?'no power':o.buf?(leads(o).length?'belt is full':around(o).some(([k])=>gm.S.belts[k]!==undefined)?'needs a plain belt that leads away':'needs a belt'):ore&&!a?'no ore here any more, move it':i===null?ore?w>0?`waiting for a meteor, about ${timeText(w>90?Math.ceil(w/60)*60:Math.ceil(w/10)*10)}`:'a meteor is coming':'waiting for more frost':ore?`digging, ${patchLeft(a)} ${ITEMN[a.k].toLowerCase()} left`:'digging, '+nodeLeft(i)+' ice left');}


