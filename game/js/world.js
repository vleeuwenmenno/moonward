// js/world.js - Little Moon Farm: the map, the base grid, placement rules, cables and power networks
import { gm } from './state.js';
import { BL, H, WW, clamp, hit, over, rectDist, rnd } from './core.js';
import { CORE, ITEMN, MCOL, beds, capOf, daylight, dim, genOf, overlaps, powerCap, up } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { CAT, P, V, links, path, rectOf } from './sim.js';
import { paintBase, paintDark } from './render.js';
import { float, give, trimBag } from './ui.js';


export function freeSpot(l,k,W0,H0){const [w,h]=dim(k);for(let y=0;y+h<=H0;y++)for(let x=0;x+w<=W0;x++)if(!overlaps(l,x,y,w,h).length)return[x,y];return null;}

// ---------- world ----------
export const TL=8,DX=[1,0,-1,0],DY=[0,1,0,-1];

export const tileKey=(x,y)=>Math.floor(x/TL)+','+Math.floor(y/TL),xy=k=>k.split(',').map(Number),tileRect=k=>{const [a,b]=xy(k);return{x:a*TL,y:b*TL,w:TL,h:TL};},isBelt=id=>String(id).startsWith('belt:'),ahead=(k,d)=>{const [a,b]=xy(k);return(a+DX[d])+','+(b+DY[d]);},wallAhead=k=>{const r=tileRect(k);return inRoom(r.x+4,r.y+4);};

export const beltsIn=r=>Object.keys(gm.S.belts).some(k=>over(r,tileRect(k)));

export const nodeUnder=o=>gm.NODES.findIndex(n=>n.k==='ice'&&!n.dead&&Math.abs(n.x+8-o.x-8)<5&&Math.abs(n.y+2-o.y-6)<5);

export const nearIce=(x,y)=>gm.NODES.filter(n=>n.k==='ice'&&!n.dead&&Math.hypot(n.x+8-x,n.y+6-y)<24).sort((a,b)=>Math.hypot(a.x+8-x,a.y+6-y)-Math.hypot(b.x+8-x,b.y+6-y))[0];

// the lander: its pad site, its little reactor, its hull above the cabin
export const PADZ={x:344,y:100,w:72,h:88},HULL={x:92,y:176,w:32,h:14};
// the first rocket (lander) is here until it is recycled; gm.S.rocket is then 'gone' until a new one lands on the pad ('order' while it is on its way, 'pad' when down)
export const landerHere=()=>((gm.S.rocket||'lander')==='lander'),rocketDown=()=>((gm.S.rocket||'lander')==='lander'||gm.S.rocket==='pad');
export const rocketRect=()=>(gm.S.rocket==='pad'?{x:308,y:116,w:48,h:46}:HULL);
export const T=56,BX=24,BY=80,OX=1200,GW=350,GH=200,CX=136,CY=136;

export const gxOf=x=>Math.floor((x-BX)/T),gyOf=y=>Math.floor((y-BY)/T),inRoom=(x,y)=>gm.RM.has(gxOf(x)+','+gyOf(y));

export function remap(){gm.KM=new Map(gm.S.rooms.map(r=>[r[0]+','+r[1],r[2]]));gm.RM=new Set(gm.S.rooms.map(r=>r[0]+','+r[1]));}

export const onFloor=(x,y)=>{for(const a of [-8,0,8])for(const b of [-8,0,8])if(!inRoom(x+a,y+b))return false;return true;};

// the airlock sits on any outer wall: "along" runs outward from the wall, "cross" sideways
export const DIRS={E:[1,0],W:[-1,0],S:[0,1],N:[0,-1]};

export function geo(l){const [dx,dy]=DIRS[l[2]],x0=BX+l[0]*T,y0=BY+l[1]*T;return{dx,dy,ex:dx>0?x0+T:dx<0?x0:x0+32,ey:dy>0?y0+T:dy<0?y0:y0+32};}

export const along=(x,y)=>(x-gm.LK.ex)*gm.LK.dx+(y-gm.LK.ey)*gm.LK.dy,cross=(x,y)=>Math.abs((x-gm.LK.ex)*gm.LK.dy)+Math.abs((y-gm.LK.ey)*gm.LK.dx);

export function slab(k,a0,a1,c){const u=Math.abs(k.dy)*c,v=Math.abs(k.dx)*c,xs=[k.ex+k.dx*a0,k.ex+k.dx*a1],ys=[k.ey+k.dy*a0,k.ey+k.dy*a1],x=Math.min(...xs)-u,y=Math.min(...ys)-v;return{x,y,w:Math.max(...xs)+u-x,h:Math.max(...ys)+v-y};}


export const inLock=(x,y)=>{if(gm.S.lockOff)return false;const a=along(x,y);return a>=-8&&a<32&&cross(x,y)<=10;};

export const indoors=(x,y)=>inRoom(x,y)||inLock(x,y);

export const PLOTS=Array.from({length:12},(_,i)=>({x:88+(i%4)*32,y:[128,100,156][i/4|0],w:24,h:16})),PLOT=i=>PLOTS[i];

export const MELT={x:36,y:92,w:22,h:26},PADR={x:364,y:150,w:36,h:20},DRILL={x:346,y:78,w:18,h:16},COT={x:36,y:166,w:26,h:14},SHELF={x:66,y:90,w:12,h:12},BIKE={x:216,y:92,w:16,h:12},PRINT={x:66,y:166,w:20,h:14},TERM={x:222,y:122,w:14,h:14},LAB={x:190,y:166,w:20,h:14},STORE={x:40,y:132,w:18,h:14},BTN={x:350,y:178,w:8,h:8},FURNACE={x:150,y:170,w:18,h:14},GRINDER={x:126,y:170,w:16,h:14},PRESS={x:100,y:170,w:18,h:14},TANK={x:64,y:112,w:14,h:16},O2GEN={x:62,y:140,w:18,h:14},CENT={x:170,y:112,w:16,h:14},CRATE={x:330,y:156,w:14,h:12},
RUG={x:110,y:168,w:54,h:14};

export const WRECK=[0,1,2].map(i=>({x:274+i*30,y:62,w:25,h:14}));

export const ITEMS={wtank:TANK,o2gen:O2GEN,press:PRESS,centrifuge:CENT,furnace:FURNACE,grinder:GRINDER,store:STORE,lab:LAB,term:TERM,print:PRINT,melt:MELT,cot:COT,shelf:SHELF,bike:BIKE,rug:RUG};

export const HOME={};

export function applyPos(){for(const k in ITEMS){const p=gm.S.pos&&gm.S.pos[k]||HOME[k];ITEMS[k].x=+p[0];ITEMS[k].y=+p[1];}}


export const obj=id=>gm.S.objs.find(o=>'g'+o.id===id),item=id=>id==='lock'?slab(gm.LK,-8,29,18):id==='new'?gm.NEW:ITEMS[id]||obj(id)||mountRect(id);

export const owned=k=>!gm.S.off[k]&&(['furnace','grinder','press','centrifuge'].includes(k)?up(k)>0:k==='store'?!gm.noStore:k==='lab'?up('lab')>0:k==='print'?up('printer')>0:k==='rug'?up('rug')>0:k[0]==='p'?+k.slice(1)<beds():true);

export const crowded=id=>Object.keys(ITEMS).some(k=>k!==id&&k!=='rug'&&owned(k)&&over(ITEMS[id],ITEMS[k]));

export const cellAt=(x,y)=>clamp(y/8|0,0,GH-1)*GW+clamp((x+OX)/8|0,0,GW-1),cellX=c=>c%GW*8+4-OX,cellY=c=>(c/GW|0)*8+4;

export function solids(skip){const o=up('pad')?[{x:368,y:152,w:28,h:14},BTN]:[];for(const n of gm.NODES)if(!n.dead)o.push(n);WRECK.forEach((r,i)=>{if(gm.S.wreck[i])o.push(r);});if(gm.S.crate)o.push(CRATE);for(const b of gm.S.objs)if('g'+b.id!==skip)o.push(b);return o;}

export function rebuild(extra){gm.block=new Uint8Array(GW*GH);gm.block.fill(1,0,GW*8);
for(const [gx,gy] of gm.S.rooms)for(let y=BY+gy*T+4;y<BY+gy*T+T;y+=8)for(let x=BX+gx*T+4;x<BX+gx*T+T;x+=8)if(!onFloor(x,y))gm.block[cellAt(x,y)]=1;
if(!gm.S.lockOff)for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const c=cellAt(gm.LK.ex+i*8,gm.LK.ey+j*8),a=along(cellX(c),cellY(c)),k=cross(cellX(c),cellY(c));if(a>-8&&a<32){if(k<8)gm.block[c]=0;else if(a>0&&k<26)gm.block[c]=1;}}
const mark=r=>{for(let y=Math.ceil((r.y-4)/8)*8+4;y<r.y+r.h;y+=8)for(let x=Math.ceil((r.x-4)/8)*8+4;x<r.x+r.w;x+=8)if(y>0&&y<H&&x>-OX&&x<WW)gm.block[cellAt(x,y)]=1;};
solids().forEach(mark);if(landerHere())mark(HULL);for(const k in ITEMS)if(k!=='rug'&&owned(k))mark(ITEMS[k]);if(extra)mark(extra);}

export function inCell(){for(const [a,b] of gm.S.rooms)for(let y=BY+b*T+28,x=BX+a*T+12;x<BX+a*T+T-8;x+=8){const c=cellAt(x,y);if(!gm.block[c])return c;}const r=gm.S.rooms[0];return r?cellAt(BX+r[0]*T+28,BY+r[1]*T+28):cellAt(P.x,P.y);}

export function reachOK(extra){if(!gm.S.rooms.length||(gm.S.lockOff&&!indoors(P.x,P.y)))return true;const s=gm.S.lockOff?inCell():cellAt(gm.LK.ex-gm.LK.dx*12,gm.LK.ey-gm.LK.dy*12);if(gm.block[s])return false;const N=GW*GH,seen=new Uint8Array(N),q=new Int32Array(N);let e=1;q[0]=s;seen[s]=1;const go=n=>{if(!seen[n]&&!gm.block[n]){seen[n]=1;q[e++]=n;}};
for(let h=0;h<e;h++){const c=q[h],i=c%GW;if(i>0)go(c-1);if(i<GW-1)go(c+1);if(c>=GW)go(c-GW);if(c<N-GW)go(c+GW);}
const want=[...(gm.S.lockOff?[]:[...(up('pad')?[PADR]:[]),...gm.S.objs]),...Object.keys(ITEMS).filter(k=>k!=='rug'&&owned(k)).map(k=>ITEMS[k])];if(extra)want.push(extra);
return want.every(r=>{for(let y=r.y-12;y<r.y+r.h+16;y+=8)for(let x=r.x-12;x<r.x+r.w+16;x+=8){const c=cellAt(x,y);if(seen[c]&&rectDist(r,cellX(c),cellY(c))<9)return true;}return false;});}

export function fits(id){const r=ITEMS[id];for(const x of [r.x,r.x+r.w-1])for(const y of [r.y,r.y+r.h-1])if(!onFloor(x,y))return false;if(id==='rug')return true;if(over(r,slab(gm.LK,-28,0,12))||crowded(id)||gm.S.objs.some(o=>over(r,o))||gm.S.wall.some(m=>m.k!=='window'&&over(r,wallRect(m.k,m.at))))return false;rebuild();return reachOK();}

export function fitsIn(r,skip){for(const x of [r.x,r.x+r.w-1])for(const y of [r.y,r.y+r.h-1])if(!onFloor(x,y))return false;
if(over(r,slab(gm.LK,-28,0,12))||Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],r))||gm.S.wall.some(m=>m.k!=='window'&&over(r,wallRect(m.k,m.at)))||gm.S.objs.some(o=>'g'+o.id!==skip&&over(r,o)))return false;rebuild(skip?null:r);const ok=reachOK(r);rebuild();return ok;}

import { isChest } from './chests.js';
import { isXKey, isXMach } from './machines.js';
export function fitsOut(r,skip){if(isXKey(r.k))return inRoom(r.x+r.w/2,r.y+r.h/2)&&fitsIn(r,skip);if(isChest(r))return !beltsIn(r)&&fitsIn(r,skip);if(r.k==='miner'){const i=nodeUnder(r);if(i<0||gm.S.objs.some(o=>'g'+o.id!==skip&&over(r,o)))return false;return!beltsIn(r);}
if(beltsIn(r))return false;if(r.k==='beacon'&&inRoom(r.x+r.w/2,r.y+r.h/2))return fitsIn(r,skip);if(r.y<66||r.x<-BL+8||r.x+r.w>WW-8||r.y+r.h>H-6)return false;for(const x of [r.x-3,r.x+r.w/2,r.x+r.w+3])for(const y of [r.y-3,r.y+r.h/2,r.y+r.h+3])if(inRoom(x,y))return false;
if([...(gm.S.lockOff?[]:[slab(gm.LK,0,48,26)]),PADZ,...(landerHere()?[HULL]:[]),CRATE,...solids(skip)].some(b=>over(r,b)))return false;rebuild(skip?null:r);const ok=reachOK(r);rebuild();return ok;}

export function fitsRoom(r){if(beltsIn(r)||over(r,PADZ))return false;const x=gxOf(r.x+1),y=gyOf(r.y+1),k=x+','+y;if(BX+x*T<-BL+48||BX+x*T+T>WW-48||y<0||BY+y*T+T>H-48||gm.RM.has(k)||(gm.S.rooms.length&&!Object.values(DIRS).some(([a,b])=>gm.RM.has((x+a)+','+(y+b)))))return false;if([...(gm.S.lockOff?[]:[slab(gm.LK,0,40,26)]),...(landerHere()?[HULL]:[]),CRATE,...solids()].some(b=>over(r,b)))return false;gm.RM.add(k);rebuild();const ok=reachOK();gm.RM.delete(k);rebuild();return ok;}

export function fitsLock(l){const [dx,dy]=DIRS[l[2]],k=geo(l);if(!gm.RM.has(l[0]+','+l[1])||gm.RM.has((l[0]+dx)+','+(l[1]+dy))||k.ey+dy*40<66||k.ex+dx*40<-BL+8)return false;if([CRATE,...solids()].some(b=>over(slab(k,0,42,26),b)))return false;if(gm.S.wall.some(m=>m.at.join()===l.join()))return false;const d=slab(k,-28,0,12);if(Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],d)))return false;const old=gm.LK;gm.LK=k;rebuild();const ok=reachOK();gm.LK=old;rebuild();return ok;}

export function nearWall(x,y){let b=null,bd=1e9;for(const [gx,gy] of gm.S.rooms)for(const z in DIRS){if(gm.RM.has((gx+DIRS[z][0])+','+(gy+DIRS[z][1])))continue;const k=geo([gx,gy,z]),d=Math.hypot(k.ex+k.dx*8-x,k.ey+k.dy*8-y);if(d<bd){bd=d;b=[gx,gy,z];}}return b;}

export function findSpot(id){const r=ITEMS[id],ox=r.x,oy=r.y;if(fits(id))return true;for(let y=gm.BQ.y;y<gm.BQ.y+gm.BQ.h;y+=4)for(let x=gm.BQ.x;x<gm.BQ.x+gm.BQ.w;x+=4){r.x=x;r.y=y;if(fits(id)){gm.S.pos[id]=[x,y];return true;}}r.x=ox;r.y=oy;return false;}

// a room without an airlock was built where the astronaut stands: step out to the nearest free ground
export function stepOut(){let b=1e9,o=null;for(let n=0;n<GW*GH;n++){if(gm.block[n])continue;const x=cellX(n),y=cellY(n),d=Math.hypot(x-P.x,y-P.y);if(d<b&&!indoors(x,y)){b=d;o=[x,y];}}if(o){P.x=o[0];P.y=o[1];P.path=[];}}

export function unstick(e){if(!gm.block[cellAt(e.x,e.y)])return;let b=1e9,o=null;const ins=indoors(e.x,e.y);for(let n=0;n<GW*GH;n++){if(gm.block[n])continue;const x=cellX(n),y=cellY(n),d=Math.hypot(x-e.x,y-e.y);if(d<b&&indoors(x,y)===ins){b=d;o=[x,y];}}if(o){e.x=o[0];e.y=o[1];}}

export function placeNew(){trimBag();gm.noStore=false;rebuild();paintBase();paintDark();for(const k of ['wtank','o2gen'])if(owned(k)&&!gm.S.pos[k]&&crowded(k))findSpot(k);if(!gm.S.off.store&&!gm.S.pos.store)gm.noStore=!findSpot('store');rebuild();}

export function relayout(){remap();pruneWall();relink();gm.LK=geo(gm.S.lock);rebuild();paintBase();paintDark();[P,V,CAT].forEach(unstick);P.path=P.cur?path(P.x,P.y,rectOf(P.cur)):[];if(V.job)V.path=path(V.x,V.y,rectOf(V.job));CAT.path=[];}

// power grid: whatever has a cable route to the base shares one pool
export const CABLE=90;

export const mid=o=>[o.x+o.w/2,o.y+o.h/2];

export function wallPoint(x,y){let b=1e9,o=[BX,BY];for(const [gx,gy] of gm.S.rooms){const px=clamp(x,BX+gx*T+2,BX+gx*T+T-3),py=clamp(y,BY+gy*T+2,BY+gy*T+T-3),d=Math.hypot(px-x,py-y);if(d<b){b=d;o=[px,py];}}return o;}

export function cableLen(a,b){if(a==='base')[a,b]=[b,a];const p=mid(obj(a)),q=b==='base'?wallPoint(...p):mid(obj(b));return Math.hypot(p[0]-q[0],p[1]-q[1]);}

export function anchor(id,other){if(id==='base')return wallPoint(...mid(obj(other)));const o=obj(id);return o.k==='solar'?[o.x+(o.w>>1),o.y+8]:o.k==='pole'?[o.x+3,o.y-12]:[o.x+(o.w>>1),o.y+5];}

export function sync(){const c=powerCap();gm.S.core=gm.S.power*CORE/c;for(const o of gm.S.objs)if(o.k==='bat'&&gm.LINK.has('g'+o.id))o.e=gm.S.power*capOf(o)/c;}


export function flood(from){const f=new Set([from]),q=[from];while(q.length){const a=q.pop();for(const w of links())for(const [u,v] of [w,[w[1],w[0]]])if(u===a&&!f.has(v)){f.add(v);q.push(v);}}return f;}

export function indoorB(o){return (o.k==='beacon'||isXMach(o))&&inRoom(o.x+o.w/2,o.y+o.h/2);}

export function relink(){gm.LINK=flood('base');for(const o of gm.S.objs)if(indoorB(o))gm.LINK.add('g'+o.id);gm.NETS=[];const seen=new Set(gm.LINK);for(const o of gm.S.objs){const i='g'+o.id;if(isChest(o)||seen.has(i))continue;const f=flood(i);f.forEach(x=>seen.add(x));gm.NETS.push([...f]);}}

export function netInfo(n){const o=n.map(obj).filter(Boolean),bats=o.filter(b=>b.k==='bat'),suns=o.filter(b=>b.k==='solar');return{name:'Grid '+(gm.NETS.indexOf(n)+2),e:bats.reduce((a,b)=>a+b.e,0),cap:bats.reduce((a,b)=>a+capOf(b),0),gen:o.reduce((a,b)=>a+genOf(b,daylight()),0),bats:bats.length,suns:suns.length};}

// the network you are standing at; null means the base
export function hereNet(){if(indoors(P.x,P.y))return null;let b=null,bd=40;for(const o of gm.S.objs){const d=rectDist(o,P.x,P.y);if(d<bd){bd=d;b='g'+o.id;}}return b&&!gm.LINK.has(b)?gm.NETS.find(n=>n.includes(b))||null:null;}

export function regrid(change){sync();change();gm.S.wires=gm.S.wires.filter(w=>w.every(i=>i==='base'||obj(i)));relink();gm.S.power=gm.S.core;for(const o of gm.S.objs)if(o.k==='bat'&&gm.LINK.has('g'+o.id))gm.S.power+=o.e;}


export const topOf=o=>isChest(o)?3:o.k==='shelter'?14:o.k==='solar'?0:o.k==='bat'?6:o.k==='rtg'?8:13,objAt=(x,y,p=2)=>gm.S.objs.find(o=>hit({x:o.x,y:o.y-topOf(o),w:o.w,h:o.h+topOf(o)},x,y,p));

export const nodeAt=(x,y)=>{const o=objAt(x,y,4);return o&&!isChest(o)&&!indoorB(o)?'g'+o.id:inRoom(x,y)?'base':null;};

export const PATHS=[[280,168,300,164],[300,164,354,164],[300,164,300,86],[286,86,352,86],[300,164,336,122],[336,122,440,118],[440,118,526,128]];

export const onPath=(x,y)=>Math.min(...PATHS.map(([a,b,c,d])=>{const u=c-a,v=d-b,t=clamp(((x-a)*u+(y-b)*v)/(u*u+v*v),0,1);return Math.hypot(x-a-u*t,y-b-v*t);}));

export const hill=x=>50+Math.sin(x*.021)*5+Math.sin(x*.057+2)*3+Math.sin(x*.13)*1.3;

export const CH=200,chunks=new Map();

export function genWorld(){let s=gm.S.map>>>0;const rr=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;},rg=(a,b)=>a+rr()*(b-a);
gm.HS=gm.S.map|0;gm.GP=[rg(0,6),rg(0,6),rg(0,6)];chunks.clear();gm.AREAS=[];gm.craters=Array.from({length:950},(_,i)=>({x:rg(-BL,WW),y:rg(64,H),r:i<60?rg(20,44):rg(3,14)}));gm.NODES=[];
const put=(k,x,y)=>{const r={k,x:Math.round(x)-8,y:Math.round(y)-6,w:16,h:12,m:k==='ice'?4:3+(rr()*3|0)};if(r.y<76||r.y>H-40||r.x<-BL+24||r.x>WW-44||gm.NODES.some(n=>Math.abs(n.x-r.x)<28&&Math.abs(n.y-r.y)<24))return false;gm.NODES.push(r);return true;};
const home=(x,y)=>x>-320&&x<520&&y<460,spots=[];
const cluster=(k,cx,cy,n,rad)=>{spots.push([cx,cy]);const from=gm.NODES.length;for(let i=0;i<50&&n>0;i++){const a=rg(0,6.283),d=Math.sqrt(rr())*rad,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d*.8;if(!home(x,y)&&put(k,x,y))n--;}if(k!=='ice'&&gm.NODES.length>from)gm.AREAS.push({k,x:cx,y:cy,r:rad,ids:gm.NODES.map((o,i)=>i).slice(from)});};
const okSpot=(x,y,gap)=>x>-BL+70&&x<WW-80&&y>110&&y<H-80&&!home(x,y)&&spots.every(p=>Math.hypot(p[0]-x,p[1]-y)>gap);
const ring=(k,d0,d1)=>{for(let i=0;i<120;i++){const a=rg(0,3.1416),d=rg(d0,d1),x=280+Math.cos(a)*d,y=168+Math.sin(a)*d;if(okSpot(x,y,120)){cluster(k,x,y,4+(rr()*3|0),58);return;}}};
for(const [x,y] of [[330,232],[372,222],[414,240],[338,276],[382,292],[424,266]])put('ice',x,y);
cluster('iron',rg(565,610),rg(125,205),6,62);cluster('silicon',rg(60,260),rg(515,555),6,62);
ring('copper',430,650);ring('copper',500,750);ring('ice',480,720);ring('titanium',700,950);ring('titanium',800,1050);ring('uranium',950,1200);ring('uranium',1050,1300);
for(let i=0,made=0;i<600&&made<62;i++){const x=rg(-BL,WW),y=rg(110,H);if(!okSpot(x,y,105))continue;made++;const d=Math.hypot(x-280,y-168),table=d<600?['ice','iron','iron','silicon','silicon','copper']:d<1000?['ice','iron','silicon','copper','copper','titanium']:['ice','iron','copper','titanium','titanium','uranium'];cluster(table[rr()*6|0],x,y,3+(rr()*4|0),54);}
for(const [d0,d1] of [[300,460],[430,640],[600,850],[750,1100],[850,1250]])for(let i=0,got=0;i<60&&got<3;i++){const a=rg(0,3.1416),d=rg(d0,d1),x=280+Math.cos(a)*d,y=168+Math.sin(a)*d;if(x>-BL+70&&x<WW-80&&y>110&&y<H-80&&!home(x,y)){const before=gm.NODES.length;cluster('quartz',x,y,4,40);got=gm.NODES.length-before;}}
applyFallen();
for(const [i,n] of gm.NODES.entries())n.dead=!!gm.S.cleared?.[i]||gm.S.objs.some(o=>over(n,o))||gm.S.rooms.some(r=>over(n,{x:BX+r[0]*T,y:BY+r[1]*T,w:T,h:T}));}

export function makeChunk(cx,cy){const c=document.createElement('canvas');c.width=c.height=CH;const x=c.getContext('2d'),im=x.createImageData(CH,CH),D8=im.data,X0=cx*CH-BL,Y0=cy*CH,near=gm.craters.filter(a=>a.x+a.r+2>X0&&a.x-a.r-2<X0+CH&&a.y+a.r+2>Y0&&a.y-a.r-2<Y0+CH),road=false;
for(let v=0;v<CH;v++)for(let u=0;u<CH;u++){const i=X0+u,j=Y0+v;let h=Math.imul(i,374761393)+Math.imul(j,668265263)+gm.HS|0;h=Math.imul(h^h>>>13,1274126177);const n=((h^h>>>16)>>>0)/4294967296;let r,q,b;
if(j<hill(i)){[r,q,b]=n>.996?[230,220,255]:n>.991?[105,98,150]:[17,15,35];if(j>hill(i+30)*.92+1&&j>42)[r,q,b]=[66,62,94];}
else{const g0=n>.9?8:n<.1?-7:0,far=clamp((j-50)/40,0,1),m=(Math.sin(i*.0041+gm.GP[0])+Math.sin(j*.0053+gm.GP[1])+Math.sin((i+j)*.0032+gm.GP[2]))*7;r=116+far*26+g0-m;q=113+far*24+g0-m;b=139+far*17+g0-m*.6;
for(const a of near){const dx=i-a.x,dy=(j-a.y)*1.6,e=Math.sqrt(dx*dx+dy*dy);if(e<a.r){const dark=dx+dy<-a.r*.4?-46:-23;r=142+dark-m;q=137+dark-m;b=156+dark*.8-m*.6;}else if(e<a.r+1.5&&j>a.y){r=174;q=168;b=190;}}
if(road){const e=onPath(i,j);if(e<5)[r,q,b]=(i%7===0||j%7===0)?[143,136,157]:n>.9?[184,177,195]:[170,162,182];else if(e<6.2)[r,q,b]=[99,93,119];}}
const k=(v*CH+u)*4;D8[k]=r;D8[k+1]=q;D8[k+2]=b;D8[k+3]=255;}
x.putImageData(im,0,0);return c;}

export const earthC=document.createElement('canvas');

// night: a flat shade, with the base cut out
export const NIGHT='rgba(15,14,54,.62)',skyN=document.createElement('canvas');
export const darkC=document.createElement('canvas'),baseC=document.createElement('canvas'),nightC=document.createElement('canvas');
export const hopRect=()=>gm.LK.dx?{x:gm.LK.ex+(gm.LK.dx>0?-2:-24),y:gm.LK.ey+17,w:26,h:13}:{x:gm.LK.ex+18,y:gm.LK.ey+(gm.LK.dy>0?0:-24),w:11,h:24};

export const hopSpot=()=>along(P.x,P.y)<12?slab(gm.LK,-8,-4,10):slab(gm.LK,30,34,10);
export const seenAt=(x,y)=>gm.S.seen[Math.floor(y/100)*(WW+BL)/100+Math.floor((x+BL)/100)];
 // ceiling lights, 100 W per room
// ore patches: once every node in an area is empty, a meteor brings a new load later
export function freeForOre(x,y,a){const r={x:x-8,y:y-6,w:16,h:12},off=b=>!over(r,{x:b.x-6,y:b.y-6,w:b.w+12,h:b.h+12});if(r.y<90||r.y>H-40||r.x<-BL+24||r.x>WW-44||(x>-320&&x<520&&y<460))return false;
if(!gm.NODES.every((n,i)=>gm.S.cleared?.[i]?off(n):a.ids.includes(i)||Math.abs(n.x-r.x)>=28||Math.abs(n.y-r.y)>=24))return false;return gm.S.objs.every(off)&&gm.S.rooms.every(q=>off({x:BX+q[0]*T,y:BY+q[1]*T,w:T,h:T}));}

// move a whole patch around an impact point
export function scatter(a,cx,cy){const to=[];for(const i of a.ids){if(gm.S.cleared?.[i]){to.push([gm.NODES[i].x,gm.NODES[i].y]);continue;}let p=null;for(let t=0;t<40&&!p;t++){const g0=Math.random()*6.283,d=Math.sqrt(Math.random())*34,x=Math.round(cx+Math.cos(g0)*d),y=Math.round(cy+Math.sin(g0)*d*.8);if(freeForOre(x,y,a)&&to.every(q=>Math.abs(q[0]-(x-8))>=28||Math.abs(q[1]-(y-6))>=24))p=[x-8,y-6];}to.push(p||[gm.NODES[i].x,gm.NODES[i].y]);}return to;}

export function applyFallen(){for(const k in gm.S.fallen){const a=gm.AREAS[k],f=gm.S.fallen[k];if(!a)continue;a.ids.forEach((i,j)=>{if(f[j]&&gm.NODES[i]){gm.NODES[i].x=f[j][0];gm.NODES[i].y=f[j][1];}});}}

export function land(n){const a=gm.AREAS[n],r=gm.rocks.find(q=>q.n===n);if(!r)return;gm.S.fallen[n]=r.to;for(const i of a.ids){if(gm.S.cleared?.[i])continue;delete gm.S.mined[i];gm.NODES[i].dead=false;}applyFallen();delete gm.S.wait[n];rebuild();[P,V,CAT].forEach(unstick);if(P.path.length&&P.cur)P.path=path(P.x,P.y,rectOf(P.cur));
const near=Math.hypot(r.x-P.x,r.y-P.y);if(near<420){gm.shake=Math.max(gm.shake,.5*(1-near/420)+.15);sfx('impact');}
for(let i=0;i<34;i++){const g0=Math.random()*6.283,v=rnd(14,70);gm.parts.push({x:r.x,y:r.y,vx:Math.cos(g0)*v,vy:Math.sin(g0)*v*.5-rnd(8,34),l:rnd(.5,1.3),c:['#c9c4d8','#8d879f','#ffd27a',MCOL[a.k][1]][i%4]});}
for(let i=0;i<14;i++)gm.parts.push({x:r.x+rnd(-9,9),y:r.y+rnd(-4,5),vx:rnd(-40,40),vy:rnd(-20,-4),l:rnd(.8,1.5),c:'#bdb8cc88'});
if(gm.started&&near<900)float('Meteor: fresh '+ITEMN[a.k].toLowerCase(),r.x,r.y-22,MCOL[a.k][1]);save();}

export function meteors(dt){gm.S.wait=gm.S.wait||{};gm.AREAS.forEach((a,n)=>{if(a.ids.every(i=>gm.S.cleared?.[i])){delete gm.S.wait[n];return;}if(gm.rocks.some(q=>q.n===n))return;if(!a.ids.every(i=>gm.NODES[i].dead||(gm.S.mined[i]&&gm.S.mined[i][0]<1))){delete gm.S.wait[n];return;}
if(gm.S.wait[n]===undefined)gm.S.wait[n]=rnd(90,420);if((gm.S.wait[n]-=dt)>0)return;let c=null;for(let t=0;t<40&&!c;t++){const g0=Math.random()*6.283,d=Math.sqrt(Math.random())*a.r*1.8,x=a.x+Math.cos(g0)*d,y=a.y+Math.sin(g0)*d*.8;if(freeForOre(x,y,a))c=[x,y];}
if(!c){gm.S.wait[n]=60;return;}gm.rocks.push({n,x:c[0],y:c[1],t:0,to:scatter(a,c[0],c[1]),side:Math.random()<.5?-1:1});const near=Math.hypot(c[0]-P.x,c[1]-P.y);if(near<420)sfx('fall');});
for(const r of gm.rocks){r.t+=dt;const q=Math.min(1,r.t/1.7);if(q<1&&Math.random()<dt*50)gm.parts.push({x:r.x+r.side*(1-q)*120+rnd(-2,2),y:r.y-(1-q)*170+rnd(-2,2),vx:rnd(-6,6),vy:rnd(-10,2),l:rnd(.25,.6),c:Math.random()<.5?'#ffb347':'#ffe08a'});}
for(const r of gm.rocks)if(r.t>=1.7)land(r.n);gm.rocks=gm.rocks.filter(r=>r.t<1.7);gm.shake=Math.max(0,gm.shake-dt);}

export const isRm=id=>typeof id==='string'&&id.startsWith('room:'),rmAt=id=>id.slice(5).split(',').map(Number),rmRect=(x,y)=>({x:BX+x*T,y:BY+y*T,w:T,h:T});

export const lightsRect={x:68,y:84,w:148,h:10};

export const floorOK=k=>{const r=ITEMS[k];return[r.x,r.x+r.w-1].every(x=>[r.y,r.y+r.h-1].every(y=>onFloor(x,y)));};

export function joined(rooms){const all=new Set(rooms.map(r=>r[0]+','+r[1])),seen=new Set([rooms[0][0]+','+rooms[0][1]]),q=[rooms[0]];for(let i=0;i<q.length;i++)for(const [a,b] of Object.values(DIRS)){const x=q[i][0]+a,y=q[i][1]+b,k=x+','+y;if(all.has(k)&&!seen.has(k)){seen.add(k);q.push([x,y]);}}return seen.size===rooms.length;}

export const WALLK={wbeacon:1,window:1,wterm:1,wstore:1};

export const outer=([x,y,z])=>gm.RM.has(x+','+y)&&!gm.RM.has((x+DIRS[z][0])+','+(y+DIRS[z][1]));

export function wallRect(k,[x,y,z]){const X=BX+x*T,Y=BY+y*T,win=k==='window',bc=k==='wbeacon',a=win?24:bc?10:18,b=win?8:bc?10:13;if(z==='N')return{x:X+28-a/2,y:win?Y:Y+3,w:a,h:b};if(z==='S')return{x:X+28-a/2,y:win?Y+T-8:Y+T-b-3,w:a,h:b};if(z==='W')return{x:win?X:X+3,y:Y+28-a/2,w:b,h:a};return{x:win?X+T-8:X+T-b-3,y:Y+28-a/2,w:b,h:a};}

export function mountOf(id){return typeof id==='string'&&/^w\d+$/.test(id)?gm.S.wall.find(m=>'w'+m.id===id):undefined;}

export function mountRect(id){const m=mountOf(id);return m&&wallRect(m.k,m.at);}

export function mountOK(k,at,id){return outer(at)&&!(!gm.S.lockOff&&gm.S.lock.join()===at.join())&&!gm.S.wall.some(m=>m.id!==id&&m.at.join()===at.join())&&(k==='window'||!Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],wallRect(k,at))));}

// a new room next door swallows the wall: what hung there comes back to you
export function pruneWall(){for(const m of [...gm.S.wall])if(!outer(m.at)){gm.S.wall=gm.S.wall.filter(a=>a!==m);give(m.k,1);float(ITEMN[m.k]+' came off the wall',P.x,P.y-34,'#ffe08a');}}

// every place you can shop or reach storage from
export const shops=k=>{const w=k==='term'?'wterm':'wstore';return[...(owned(k)?[{r:ITEMS[k]}]:[]),...gm.S.wall.filter(m=>m.k===w).map(m=>({i:m.id,r:wallRect(w,m.at)}))];};
