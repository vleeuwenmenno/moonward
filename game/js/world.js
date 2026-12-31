// js/world.js - Little Moon Farm: the map, the base grid, placement rules, cables and power networks
import { settleWater } from './water.js';
import { gm } from './state.js';
import { LIM, clamp, hit, over, rectDist, rnd } from './core.js';
import { ITEMN, MCOL, RIGORE, RIGR, beds, capOf, coreCap, keepAll, stores, daylight, dim, genOf, overlaps, powerCap, up } from './data.js';
import { sfx } from './audio.js';
import { save } from './save.js';
import { SOIL, domeWhy, isGarden, isLight, isPlanter } from './plots.js';
import { CAT, P, links, path, pod, rectOf } from './sim.js';
import { paintBase, paintDark } from './render.js';
import { float, give } from './ui.js';
import { boxOnFloor, cellAt, connects, cutRooms, domeCorner, makeShapes, nearEdge, newRooms, paned, roomOf, wallInset } from './rooms.js';
import { RG, area, homeOf, newTerrain, node, nodesIn, obsIn, region, remask } from './terrain.js';


export function freeSpot(l,k,W0,H0){const [w,h]=dim(k);for(let y=0;y+h<=H0;y++)for(let x=0;x+w<=W0;x++)if(!overlaps(l,x,y,w,h).length)return[x,y];return null;}

// ---------- world ----------
export const TL=8,DX=[1,0,-1,0],DY=[0,1,0,-1];

export const tileKey=(x,y)=>Math.floor(x/TL)+','+Math.floor(y/TL),xy=k=>k.split(',').map(Number),tileRect=k=>{const [a,b]=xy(k);return{x:a*TL,y:b*TL,w:TL,h:TL};},isBelt=id=>String(id).startsWith('belt:'),ahead=(k,d)=>{const [a,b]=xy(k);return(a+DX[d])+','+(b+DY[d]);},wallAhead=k=>{const r=tileRect(k);return inRoom(r.x+4,r.y+4)&&!onFloor(r.x+4,r.y+4);};

export const beltsIn=r=>Object.keys(gm.S.belts).some(k=>over(r,tileRect(k)));

// the ice patch a rig stands on, or null
export const nodeUnder=o=>{const n=nodesIn({x:o.x-8,y:o.y-8,w:32,h:32}).find(n=>n.k==='ice'&&Math.abs(n.x+8-o.x-8)<5&&Math.abs(n.y+2-o.y-6)<5);return n?n.id:null;};

// ---------- ore rigs ----------
// the patch an ore rig works: the nearest one with ore it can mine, chosen where it was put down (o.at) and kept in o.a, also when a meteor moves the ores
export function rigPatch(o){const at=o.x+','+o.y;if(o.at!==at){let b=null,d=RIGR;const x=o.x+8,y=o.y+8;for(const n of nodesIn({x:x-RIGR-8,y:y-RIGR-8,w:2*RIGR+16,h:2*RIGR+16})){const e=Math.hypot(n.x+8-x,n.y+6-y);if(n.a&&RIGORE.includes(n.k)&&e<=d){d=e;b=n.a;}}o.at=at;o.a=b;}if(o.a&&gm.S.wait[o.a]>120&&gm.S.objs.includes(o))gm.S.wait[o.a]=120;
const a=o.a&&area(o.a);return a&&a.ids.some(i=>!gm.S.cleared?.[i])?a:null;}
export const rigOn=id=>gm.S.objs.find(o=>o.k==='orerig'&&rigPatch(o)?.id===id);
// what a rig digs next, or null
export function rigNode(o){const has=i=>{const n=node(i);return n&&!n.dead&&(gm.S.mined[i]?gm.S.mined[i][0]:n.m)>0;};if(o.k==='miner'){const i=nodeUnder(o);return i!==null&&has(i)?i:null;}return rigPatch(o)?.ids.find(has)??null;}

export const nearIce=(x,y)=>nodesIn({x:x-40,y:y-40,w:80,h:80}).filter(n=>n.k==='ice'&&Math.hypot(n.x+8-x,n.y+6-y)<24).sort((a,b)=>Math.hypot(a.x+8-x,a.y+6-y)-Math.hypot(b.x+8-x,b.y+6-y))[0];

// the closest ore that passes the test, looking further out ring by ring
export function findOre(x,y,ok,rings=5){const rx=Math.floor(x/RG),ry=Math.floor(y/RG);let b=null,d=1e9;for(let r=0;r<=rings;r++){if(b&&d<(r-1)*RG)break;for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r||!r?1:2*r)for(const n of region(rx+i,ry+j).nodes){if(n.dead)continue;const e=Math.hypot(n.x+8-x,n.y+6-y);if(e<d&&ok(n)){d=e;b=n;}}}return b;}

// the landing pad: its ground, and the parts that move along with it. The drawing code works in the coordinates of the first site, so padX and padY turn those into the real place
export const PAD0=[328,144],PADZ={x:PAD0[0],y:PAD0[1],w:88,h:48};
const onPad=(a,b,w,h)=>({get x(){return PADZ.x+a;},get y(){return PADZ.y+b;},w,h});
export const PADR=onPad(36,6,36,20),BTN=onPad(22,34,8,8),CRATE=onPad(2,12,14,12),PADW=onPad(40,8,28,14),padX=()=>PADZ.x+52,padY=y=>PADZ.y-PAD0[1]+y;
// the landing pad as a gas machine: its two inlets for liquid fuel. It is no object of its own and stands where the pad stands. See pad-reserve.js
export const PADTANK={id:'pad',k:'padfuel',get x(){return PADZ.x;},get y(){return PADZ.y;},w:PADZ.w,h:PADZ.h},padTank=()=>gm.S.up.pad&&gm.S.tech.cryo?PADTANK:null;
const padBox=skip=>up('pad')&&skip!=='pad'?[PADZ]:[];
// the lander's hull
export const HULL={x:92,y:176,w:32,h:14};
// the first rocket (lander) is here until it is recycled; gm.S.rocket is then 'gone' until a new one lands on the pad ('order' while it is on its way, 'pad' when down)
export const landerHere=()=>((gm.S.rocket||'lander')==='lander'),rocketDown=()=>((gm.S.rocket||'lander')==='lander'||gm.S.rocket==='pad');
export const rocketRect=()=>(gm.S.rocket==='pad'?PADR:HULL);
export const T=56,BX=24,BY=80;

export const gxOf=x=>Math.floor((x-BX)/T),gyOf=y=>Math.floor((y-BY)/T),inRoom=(x,y)=>cellAt(x,y)>0;

export function remap(){gm.KM=new Map(gm.S.rooms.map(r=>[r[0]+','+r[1],r[2]]));gm.PN=new Set(gm.S.rooms.filter(paned).map(r=>r[0]+','+r[1]));gm.RM=new Set(gm.S.rooms.map(r=>r[0]+','+r[1]));gm.SH=makeShapes(gm.S.rooms);gm.CUT=cutRooms(gm.S.rooms,gm.S.lockOff?null:gm.S.lock);}
// is this in rooms that are cut off from the main part of the base? Only a damaged save has those, see comeHome()
export const cutOff=(x,y)=>!!gm.CUT&&gm.CUT.has(gxOf(x)+','+gyOf(y));

export const onFloor=(x,y)=>cellAt(x,y)===2;

// the airlock sits on any outer wall: "along" runs outward from the wall, "cross" sideways
export const DIRS={E:[1,0],W:[-1,0],S:[0,1],N:[0,-1]};

export function geo(l){const [dx,dy]=DIRS[l[2]],i=wallInset(l)||0,x0=BX+l[0]*T,y0=BY+l[1]*T;return{dx,dy,ex:dx>0?x0+T-i:dx<0?x0+i:x0+32,ey:dy>0?y0+T-i:dy<0?y0+i:y0+32};}

export const along=(x,y)=>(x-gm.LK.ex)*gm.LK.dx+(y-gm.LK.ey)*gm.LK.dy,cross=(x,y)=>Math.abs((x-gm.LK.ex)*gm.LK.dy)+Math.abs((y-gm.LK.ey)*gm.LK.dx);

export function slab(k,a0,a1,c){const u=Math.abs(k.dy)*c,v=Math.abs(k.dx)*c,xs=[k.ex+k.dx*a0,k.ex+k.dx*a1],ys=[k.ey+k.dy*a0,k.ey+k.dy*a1],x=Math.min(...xs)-u,y=Math.min(...ys)-v;return{x,y,w:Math.max(...xs)+u-x,h:Math.max(...ys)+v-y};}


export const inLock=(x,y)=>{if(gm.S.lockOff)return false;const a=along(x,y);return a>=-8&&a<32&&cross(x,y)<=10;};

export const indoors=(x,y)=>inRoom(x,y)||inLock(x,y);

export const PLOTS=Array.from({length:12},(_,i)=>({x:88+(i%4)*32,y:[128,100,156][i/4|0],w:24,h:16})),PLOT=i=>PLOTS[i];

export const MELT={x:36,y:92,w:22,h:26},COT={x:36,y:166,w:26,h:14},SHELF={x:66,y:90,w:12,h:12},BIKE={x:216,y:92,w:16,h:12},PRINT={x:66,y:166,w:20,h:14},TERM={x:222,y:122,w:14,h:14},LAB={x:190,y:166,w:30,h:14},FURNACE={x:150,y:170,w:18,h:14},GRINDER={x:126,y:170,w:16,h:14},PRESS={x:100,y:170,w:18,h:14},TANK={x:64,y:112,w:14,h:16},O2GEN={x:62,y:140,w:18,h:14},CENT={x:170,y:112,w:16,h:14},RUG={x:110,y:168,w:54,h:14};

export const WRECK=[0,1,2].map(i=>({x:274+i*30,y:62,w:25,h:14}));

export const ITEMS={wtank:TANK,o2gen:O2GEN,press:PRESS,centrifuge:CENT,furnace:FURNACE,grinder:GRINDER,lab:LAB,term:TERM,print:PRINT,melt:MELT,cot:COT,shelf:SHELF,bike:BIKE,rug:RUG};

export const HOME={};

// a garden bed lies flat, 24 by 16, or is turned a quarter, 16 by 24. A turned one has a 1 behind its place in gm.S.pos
export const isBed=id=>/^p\d/.test(id),turned=r=>r.h>r.w;
export function setTurn(r,t){r.w=t?16:24;r.h=t?24:16;}
// what gm.S.pos keeps of a thing in the base
export const posOf=id=>{const r=ITEMS[id];return isBed(id)&&turned(r)?[r.x,r.y,1]:[r.x,r.y];};
// what can be turned while it is placed or moved
export const turns=id=>isBed(id)||isPlanter(item(id))&&item(id).w!==item(id).h; // a square looks the same either way
// turns a bed, slim planter or deep bed around its middle, so a second turn puts it back
export function turnBed(r){r.x+=(r.w-r.h)/2;r.y+=(r.h-r.w)/2;[r.w,r.h]=[r.h,r.w];}
// what a save says about places: only a bed can have a turn
export function cleanPos(pos){for(const k in pos){const p=pos[k];if(Array.isArray(p)&&p.length>2)p.length=isBed(k)&&p[2]===1?3:2;}}

// the research station is 30 wide, or 20 when an older farm had no room for that (growBench in bench.js)
export function setBench(wide){gm.S.labWide=wide?1:0;LAB.w=wide?30:20;}
export function applyPos(){LAB.w=gm.S.labWide===1?30:20;for(const k in ITEMS){const p=gm.S.pos&&gm.S.pos[k]||HOME[k];ITEMS[k].x=+p[0];ITEMS[k].y=+p[1];if(isBed(k))setTurn(ITEMS[k],p[2]===1);}[PADZ.x,PADZ.y]=gm.S.pos&&gm.S.pos.pad||PAD0;}


export const obj=id=>gm.S.objs.find(o=>'g'+o.id===id)||gm.S.mlinks.find(o=>'g'+o.id===id)||(id==='gpad'&&padTank()||undefined),item=id=>id==='lock'?slab(gm.LK,-8,29,18):id==='new'?gm.NEW:id==='pad'?up('pad')?PADZ:undefined:ITEMS[id]||obj(id)||mountRect(id);

export const owned=k=>!gm.S.off[k]&&(['furnace','grinder','press','centrifuge'].includes(k)?up(k)>0:k==='lab'?up('lab')>0:k==='print'?up('printer')>0:k==='rug'?up('rug')>0:k[0]==='p'?+k.slice(1)<beds():true);

// every water tank in the base: the first is a station, the others are objects. They share one supply
export const tanks=()=>[...(owned('wtank')?['wtank']:[]),...gm.S.objs.filter(o=>o.k==='wtank').map(o=>'g'+o.id)];

export const crowded=id=>Object.keys(ITEMS).some(k=>k!==id&&k!=='rug'&&owned(k)&&over(ITEMS[id],ITEMS[k]));

// ---------- the path grid ----------
// cells of 8 units. Ores and boulders come from the region, everything else from gm.OV: small sheets that only exist where something was built
const NC=50;
export const inWorld=r=>r.x>-LIM&&r.y>-LIM&&r.x+r.w<LIM&&r.y+r.h<LIM,cellMid=v=>Math.floor(v/8)*8+4;
let last={rx:null,ry:null,v:-1,mask:null,ov:null};
export function blk(i,j){const rx=Math.floor(i/NC),ry=Math.floor(j/NC);if(rx!==last.rx||ry!==last.ry||last.v!==gm.gridV){if(Math.abs(rx*RG)>LIM||Math.abs(ry*RG)>LIM)return 1;const R=region(rx,ry);last={rx,ry,v:gm.gridV,mask:R.mask,ov:gm.OV.get(rx+','+ry)};}
const c=(j-ry*NC)*NC+i-rx*NC,o=last.ov?last.ov[c]:0;return o?o===1?1:0:last.mask[c];}
export const solidAt=(x,y)=>blk(Math.floor(x/8),Math.floor(y/8));

// everything solid that touches r
export function solids(r,skip){const o=up('pad')&&skip!=='pad'?[PADW,BTN]:[];if(r)o.push(...nodesIn(r),...obsIn(r));WRECK.forEach((r,i)=>{if(gm.S.wreck[i])o.push(r);});if(gm.S.crate&&skip!=='pad')o.push(CRATE);for(const b of gm.S.objs)if('g'+b.id!==skip)o.push(b);return o;}

export function rebuild(extra){gm.OV=new Map();gm.gridV=(gm.gridV||0)+1;let k0='',a=null;
const put=(x,y,v)=>{const i=Math.floor(x/8),j=Math.floor(y/8),rx=Math.floor(i/NC),ry=Math.floor(j/NC),k=rx+','+ry;if(k!==k0){a=gm.OV.get(k);if(!a)gm.OV.set(k,a=new Uint8Array(NC*NC));k0=k;}a[(j-ry*NC)*NC+i-rx*NC]=v;};
for(const [gx,gy] of gm.S.rooms)for(let y=BY+gy*T+4;y<BY+gy*T+T;y+=8)for(let x=BX+gx*T+4;x<BX+gx*T+T;x+=8){const c=cellAt(x,y);if(c)put(x,y,c);}
if(!gm.S.lockOff)for(let j=-6;j<=6;j++)for(let i=-6;i<=6;i++){const x=cellMid(gm.LK.ex+i*8),y=cellMid(gm.LK.ey+j*8),a=along(x,y),k=cross(x,y);if(a>-8&&a<32){if(k<8)put(x,y,2);else if(a>0&&k<26)put(x,y,1);}}
const mark=r=>{for(let y=Math.ceil((r.y-4)/8)*8+4;y<r.y+r.h;y+=8)for(let x=Math.ceil((r.x-4)/8)*8+4;x<r.x+r.w;x+=8)put(x,y,1);};
solids().forEach(mark);if(landerHere())mark(HULL);for(const k in ITEMS)if(k!=='rug'&&owned(k))mark(ITEMS[k]);if(extra)mark(extra);}

// a free spot on the base floor
export function inCell(){for(const [a,b] of gm.S.rooms)if(!gm.CUT?.has(a+','+b))for(let y=BY+b*T+28,x=BX+a*T+12;x<BX+a*T+T-8;x+=8)if(!solidAt(x,y)&&onFloor(x,y))return[cellMid(x),cellMid(y)];const r=gm.S.rooms.find(q=>!gm.CUT?.has(q[0]+','+q[1]));return r?[cellMid(BX+r[0]*T+28),cellMid(BY+r[1]*T+28)]:[cellMid(P.x),cellMid(P.y)];}

// the free cell closest to a point, searched outward
export function freeNear(x,y,ok,rings=90){const ci=Math.floor(x/8),cj=Math.floor(y/8);let b=1e9,o=null;for(let r=0;r<=rings&&(r-1)*8<b;r++)for(let j=-r;j<=r;j++)for(let i=-r;i<=r;i+=Math.abs(j)===r||!r?1:2*r){if(blk(ci+i,cj+j))continue;const u=(ci+i)*8+4,v=(cj+j)*8+4,d=Math.hypot(u-x,v-y);if(d<b&&ok(u,v)){b=d;o=[u,v];}}return o;}

// no airlock in use: there is none, or a damaged save lost the room that it hung on
const noLock=()=>gm.S.lockOff||!gm.RM.has(gxOf(gm.LK.ex-gm.LK.dx*12)+','+gyOf(gm.LK.ey-gm.LK.dy*12));
// where walking through the base starts: just inside the airlock, or without one the free spot of inCell()
const doorstep=()=>noLock()?inCell():[gm.LK.ex-gm.LK.dx*12,gm.LK.ey-gm.LK.dy*12];

// can the astronaut still get to everything? What stands in rooms that are cut off does not count, or nothing could be built or moved to repair that. Natural ground always connects, so a search that gets far enough away counts as outside
export function reachOK(extra){const off=noLock();if(!gm.S.rooms.length||(off&&!indoors(P.x,P.y)))return true;const [sx,sy]=doorstep(),si=Math.floor(sx/8),sj=Math.floor(sy/8);if(blk(si,sj))return false;
const key=(i,j)=>(j-sj)*524288+i-si,seen=new Set(),flood=(i,j,cap,own)=>{const q=[i,j];own.add(key(i,j));for(let h=0;h<q.length;h+=2){if(own.size>cap)return true;for(let d=0;d<4;d++){const x=q[h]+DX[d],y=q[h+1]+DY[d],k=key(x,y);if(own.has(k)||blk(x,y))continue;if(own!==seen&&seen.has(k))return true;own.add(k);q.push(x,y);}}return false;};
const far=flood(si,sj,4000+gm.S.rooms.length*49,seen);
const want=[...(off?[]:[...(up('pad')?[PADR]:[]),...gm.S.objs]),...Object.keys(ITEMS).filter(k=>k!=='rug'&&owned(k)).map(k=>ITEMS[k])].filter(r=>!cutOff(r.x+r.w/2,r.y+r.h/2));if(extra)want.push(extra);
return want.every(r=>{const by=[];for(let y=r.y-12;y<r.y+r.h+16;y+=8)for(let x=r.x-12;x<r.x+r.w+16;x+=8){const i=Math.floor(x/8),j=Math.floor(y/8);if(blk(i,j)||rectDist(r,i*8+4,j*8+4)>=9)continue;if(seen.has(key(i,j)))return true;by.push([i,j]);}
if(!far||inRoom(r.x+r.w/2,r.y+r.h/2))return false;const tried=new Set();return by.some(([i,j])=>{if(tried.has(key(i,j)))return false;const own=new Set(),ok=flood(i,j,2500,own);for(const k of own)(ok?seen:tried).add(k);return ok;});});}

// the floor of the base you can walk to from the airlock, or without one from the free spot of inCell(). Call after rebuild()
export function floorCells(){const [x,y]=doorstep(),q=[[Math.floor(x/8),Math.floor(y/8)]],seen=new Set();if(blk(...q[0]))return seen;seen.add(q[0].join());
for(const [i,j] of q)for(let d=0;d<4;d++){const u=i+DX[d],v=j+DY[d],k=u+','+v;if(!seen.has(k)&&!blk(u,v)&&inRoom(u*8+4,v*8+4)){seen.add(k);q.push([u,v]);}}return seen;}

// would the astronaut, standing in the base, still get to the airlock? Without an airlock: to the free spot of inCell(). Someone standing
// where the new thing comes is pushed aside first, as unstick() does. Call after rebuild()
export function meOK(){if(P.in||P.lock||!inRoom(P.x,P.y)||inLock(P.x,P.y))return true;
const me=solidAt(P.x,P.y)?freeNear(P.x,P.y,indoors):[P.x,P.y];if(!me)return false;
const [sx,sy]=doorstep(),q=[[Math.floor(sx/8),Math.floor(sy/8)]],seen=new Set([q[0].join()]),mi=Math.floor(me[0]/8),mj=Math.floor(me[1]/8);
for(const [i,j] of q){if(i===mi&&j===mj)return true;for(let d=0;d<4;d++){const u=i+DX[d],v=j+DY[d],k=u+','+v;if(!seen.has(k)&&!blk(u,v)&&indoors(u*8+4,v*8+4)){seen.add(k);q.push([u,v]);}}}return false;}

// meOK() for r, which is being placed or moved. Someone who was locked in before the move may put it anywhere, or a way out that takes
// several moves could never be cleared
function leavesOut(r,id){if(meOK())return true;const d=gm.arr&&gm.arrD;
if(d&&d.id===id&&id!=='new'&&!d.unpack){const {x,y,w,h}=r;Object.assign(r,{x:d.x,y:d.y,w:d.w,h:d.h});rebuild();const was=meOK();Object.assign(r,{x,y,w,h});rebuild();if(!was)return true;}
gm.lockIn=true;return false;}

// what to say when test(), a check whether something fits, fails because of the astronaut; '' for any other reason. fresh: not a move
export function lockWhy(test,fresh){gm.lockIn=false;if(test()||!gm.lockIn)return '';if(gm.lockIn==='yard')return 'This would close off the ground beside it';return fresh&&!meOK()?'You are locked in. Use Move on something in the way':'This would lock you in';}

export function fits(id){const r=ITEMS[id];if(!boxOnFloor(r)||cutOff(r.x+r.w/2,r.y+r.h/2))return false;if(id==='rug')return true;if(beltsIn(r)||over(r,slab(gm.LK,-28,0,12))||crowded(id)||gm.S.objs.some(o=>over(r,o))||gm.S.wall.some(m=>m.k!=='window'&&over(r,wallRect(m.k,m.at))))return false;rebuild();return leavesOut(r,id)&&reachOK();}

export function fitsIn(r,skip){if(beltsIn(r)||!boxOnFloor(r))return false;
if(over(r,slab(gm.LK,-28,0,12))||Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],r))||gm.S.wall.some(m=>m.k!=='window'&&over(r,wallRect(m.k,m.at)))||gm.S.objs.some(o=>'g'+o.id!==skip&&over(r,o)))return false;rebuild(skip?null:r);const ok=leavesOut(r,skip)&&reachOK(r);rebuild();return ok;}

import { isChest } from './chests.js';
import { carRect } from './vehicles.js';
import { isData, passive, riseOf } from './digital.js';
import { relinkData } from './datanet.js';
import { netName } from './history.js';
import { isRecycler } from './recycler.js';
import { COZY, cozyInside, isCozy } from './cozy.js';
import { gasInside, isCryo, isGasDev, settleGas, stretchGas } from './gas.js';
import { isXKey, isXMach } from './machines.js';
export function fitsOut(r,skip){if(isXKey(r.k)||r.k==='wtank'||isRecycler(r)||cozyInside(r)||gasInside(r)||isData(r)||isGarden(r))return !domeWhy(r)&&inRoom(r.x+r.w/2,r.y+r.h/2)&&fitsIn(r,skip);if(isChest(r))return !beltsIn(r)&&fitsIn(r,skip);if(r.k==='orerig'&&!rigPatch(r))return false;if(r.k==='miner'){const i=nodeUnder(r);if(i===null||gm.S.objs.some(o=>'g'+o.id!==skip&&over(r,o)))return false;return!beltsIn(r);}
if(beltsIn(r))return false;if(r.k==='beacon'&&inRoom(r.x+r.w/2,r.y+r.h/2))return fitsIn(r,skip);if(!inWorld(r))return false;for(const x of [r.x-3,r.x+r.w/2,r.x+r.w+3])for(const y of [r.y-3,r.y+r.h/2,r.y+r.h+3])if(inRoom(x,y))return false;
if([...(gm.S.lockOff?[]:[slab(gm.LK,0,48,26)]),...padBox(skip),...(landerHere()?[HULL]:[]),...solids(r,skip)].some(b=>over(r,b)))return false;rebuild(skip?null:r);const ok=reachOK(r);rebuild();return ok;}

export function fitsRoom(r){if(beltsIn(r)||!inWorld(r))return false;const l=newRooms({...r,kind:r.kind||r.k},gxOf(r.x+1),gyOf(r.y+1)),big=l.length>1;if(l.some(q=>gm.RM.has(q[0]+','+q[1]))||(gm.S.rooms.length&&!l.some(connects)))return false;if([...(gm.S.lockOff?[]:[slab(gm.LK,0,40,26)]),...padBox(),...(landerHere()?[HULL]:[]),...solids(r),...(big?looseOut():[])].some(b=>over(r,b)))return false;
const was=big?yards(r):[];gm.S.rooms.push(...l);remap();rebuild();let ok=reachOK();if(ok&&was.some(p=>!atLarge(...p))){ok=false;gm.lockIn='yard';}gm.S.rooms.length-=l.length;remap();rebuild();return ok;}

// ---------- open ground around a large piece ----------
// can you get away from here, or do walls close this piece of ground off? Call after rebuild()
export function atLarge(x,y){const si=Math.floor(x/8),sj=Math.floor(y/8),cap=2500+gm.S.rooms.length*49,q=[si,sj],seen=new Set([0]);for(let h=0;h<q.length;h+=2){if(seen.size>cap)return true;for(let d=0;d<4;d++){const i=q[h]+DX[d],j=q[h+1]+DY[d],k=(j-sj)*524288+i-si;if(!seen.has(k)&&!blk(i,j)){seen.add(k);q.push(i,j);}}}return false;}
// what stands loose outside: it is not solid, but walls must not come over it
const looseOut=()=>[...gm.S.vehicles.map(carRect),...gm.S.salv];
// the places outside r that must not end up on closed off ground: the astronaut, the buggy, crates and the way out of the airlock. One that is closed off already does not count
const yards=r=>[...(P.in||indoors(P.x,P.y)?[]:[[P.x,P.y]]),...looseOut().map(mid),...(gm.S.lockOff?[]:[[gm.LK.ex+gm.LK.dx*36,gm.LK.ey+gm.LK.dy*36]])].filter(([x,y])=>!hit(r,x,y)&&!inRoom(x,y)&&atLarge(x,y));

export function fitsLock(l){if(wallInset(l)===null||gm.CUT?.has(l[0]+','+l[1]))return false;const [dx,dy]=DIRS[l[2]],k=geo(l);if(!gm.RM.has(l[0]+','+l[1])||gm.RM.has((l[0]+dx)+','+(l[1]+dy))||!inWorld(slab(k,0,42,26)))return false;if(beltsIn(slab(k,-28,26,12)))return false;if([...padBox(),...solids(slab(k,0,42,26))].some(b=>over(slab(k,0,42,26),b)))return false;if(gm.S.wall.some(m=>m.at.join()===l.join()))return false;const d=slab(k,-28,0,12);if(Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],d)))return false;const old=gm.LK,flat=['bigdome','gcut'].includes(gm.SH.get(l[0]+','+l[1]).form),shape=f=>{if(flat){f();remap();}};gm.LK=k;shape(()=>gm.S.wall.push({k:'window',at:l}));rebuild();const ok=reachOK();gm.LK=old;shape(()=>gm.S.wall.pop());rebuild();return ok;} // the curve of a dome only gets its flat piece of wall once something hangs there

export function nearWall(x,y){let b=null,bd=1e9;for(const [gx,gy] of gm.S.rooms)for(const z in DIRS){if(!outer([gx,gy,z]))continue;const k=geo([gx,gy,z]),d=Math.hypot(k.ex+k.dx*8-x,k.ey+k.dy*8-y);if(d<bd){bd=d;b=[gx,gy,z];}}return b;}

// a free place for something in the base. A bed is tried flat first, and turned when there is no room for that
export function findSpot(id){const r=ITEMS[id],{x:ox,y:oy,w,h}=r;for(const t of isBed(id)?[0,1]:[null]){if(t!==null)setTurn(r,t);r.x=ox;r.y=oy;if(fits(id))return true;for(let y=gm.BQ.y;y<gm.BQ.y+gm.BQ.h;y+=4)for(let x=gm.BQ.x;x<gm.BQ.x+gm.BQ.w;x+=4){r.x=x;r.y=y;if(fits(id)){gm.S.pos[id]=posOf(id);return true;}}}Object.assign(r,{x:ox,y:oy,w,h});return false;}

// a room without an airlock was built where the astronaut stands: step out to the nearest free ground
export function stepOut(){const o=freeNear(P.x,P.y,(x,y)=>!indoors(x,y)&&atLarge(x,y))||freeNear(P.x,P.y,(x,y)=>!indoors(x,y));if(o){P.x=o[0];P.y=o[1];P.path=[];}}

export function unstick(e){if(!solidAt(e.x,e.y))return;const ins=indoors(e.x,e.y),o=freeNear(e.x,e.y,(x,y)=>indoors(x,y)===ins);if(o){e.x=o[0];e.y=o[1];}}

// Brings the astronaut back to the main part of the base while a farm is loaded, and says whether that was needed: from rooms that are cut off, and when a dome was
// lost in this repair (lostDome) also from any place without a way to the airlock. A sound farm never has either; someone locked in there can use Move
export function comeHome(){const {x,y}=P,lost=gm.S.lostDome;if(P.in||P.lock||!gm.S.rooms.length||inLock(x,y)||!(inRoom(x,y)?cutOff(x,y)||lost&&!meOK():lost&&!atLarge(x,y)))return false;[P.x,P.y]=doorstep();P.path=[];unstick(P);return true;}

export function placeNew(){rebuild();paintBase();paintDark();for(const k of ['wtank','o2gen'])if(owned(k)&&!gm.S.pos[k]&&crowded(k))findSpot(k);rebuild();}

export function relayout(){remap();pruneWall();relink();gm.LK=geo(gm.S.lock);rebuild();paintBase();paintDark();[P,CAT].forEach(unstick);P.path=P.cur?path(P.x,P.y,rectOf(P.cur)):[];CAT.path=[];}

// power grid: whatever has a cable route to the base shares one pool
export const CABLE=90;

export const mid=o=>[o.x+o.w/2,o.y+o.h/2];

export function wallPoint(x,y){let b=1e9,o=[BX,BY];for(const [gx,gy] of gm.S.rooms){const e=nearEdge(gx,gy,x,y);if(e){const d=Math.hypot(e[0]-x,e[1]-y);if(d<b){b=d;o=e;}continue;}const px=clamp(x,BX+gx*T+2,BX+gx*T+T-3),py=clamp(y,BY+gy*T+2,BY+gy*T+T-3),d=Math.hypot(px-x,py-y);if(d<b){b=d;o=[px,py];}}return o;}

export function cableLen(a,b){if(a==='base')[a,b]=[b,a];const p=mid(obj(a)),q=b==='base'?wallPoint(...p):mid(obj(b));return Math.hypot(p[0]-q[0],p[1]-q[1]);}

export function anchor(id,other){if(id==='base')return wallPoint(...mid(obj(other)));const o=obj(id);return o.k==='solar'?[o.x+(o.w>>1),o.y+8]:o.k==='pole'?[o.x+3,o.y-12]:[o.x+(o.w>>1),o.y+5];}

export function sync(){const c=powerCap();gm.S.core=gm.S.power*coreCap()/c;for(const o of gm.S.objs)if(stores(o)&&gm.LINK.has('g'+o.id))o.e=gm.S.power*capOf(o)/c;}


export function flood(from){const f=new Set([from]),q=[from];while(q.length){const a=q.pop();for(const w of links())for(const [u,v] of [w,[w[1],w[0]]])if(u===a&&!f.has(v)){f.add(v);q.push(v);}}return f;}

export function indoorB(o){return (o.k==='beacon'||o.k==='wtank'||isRecycler(o)||gasInside(o)||isXMach(o)||cozyInside(o))&&inRoom(o.x+o.w/2,o.y+o.h/2);}

// S.power is what the network of the base holds. When something joins or leaves that network, it is counted again
const held=()=>gm.S.objs.filter(o=>stores(o)&&gm.LINK.has('g'+o.id)).map(o=>o.id).join()+'|'+coreCap();
export function count(){const o=pod();if(!coreCap()&&gm.S.core>0){o.e=Math.min(capOf(o),(o.e||0)+gm.S.core);gm.S.core=0;}gm.S.power=(gm.S.core||0)+gm.S.objs.reduce((a,b)=>a+(stores(b)&&gm.LINK.has('g'+b.id)?b.e||0:0),0);}
// cables stretched past their length while something is dragged. They carry nothing until it is back in range
export function tooLong(){return new Set(gm.S.wires.filter(w=>w.every(i=>i==='base'||obj(i))&&cableLen(w[0],w[1])>CABLE));}

export function stretch(){const l=tooLong(),old=gm.loose;if(l.size!==old.size||[...l].some(w=>!old.has(w)))regrid(()=>{});else stretchGas();}

// what takes a cable, and what a cable from this spot could reach: [id, distance], nearest first
export const plugs=o=>!isChest(o)&&!isCozy(o)&&!isGarden(o)&&!passive(o)&&!isXKey(o.k)&&o.k!=='wtank'&&!isRecycler(o)&&(!isGasDev(o)||isCryo(o))&&!['pad','room','green','tube','gtube','bigdome','hin','hout','wpass','split','merge','sort','fout','pmerge','under'].includes(o.k)&&!(o.k==='beacon'&&inRoom(o.x+o.w/2,o.y+o.h/2));
export function reach(r,skip){const [x,y]=mid(r),l=gm.S.objs.filter(o=>'g'+o.id!==skip&&plugs(o)).map(o=>['g'+o.id,Math.hypot(mid(o)[0]-x,mid(o)[1]-y)]);if(gm.S.rooms.length){const q=wallPoint(x,y);l.push(['base',Math.hypot(q[0]-x,q[1]-y)]);}return l.filter(a=>a[1]<=CABLE).sort((a,b)=>a[1]-b[1]);}

export function relink(){gm.loose=tooLong();gm.linkOf=gm.S;gm.LINK=flood('base');for(const o of gm.S.objs)if(indoorB(o))gm.LINK.add('g'+o.id);gm.NETS=[];const seen=new Set(gm.LINK);for(const o of gm.S.objs){const i='g'+o.id;if(isChest(o)||isCozy(o)||isGarden(o)||passive(o)||isGasDev(o)&&!isCryo(o)||seen.has(i))continue;const f=flood(i);f.forEach(x=>seen.add(x));gm.NETS.push([...f]);}const p=pod();gm.podNet=p&&gm.NETS.find(n=>n.includes('g'+p.id))||null;const h=held();if(gm.HELD!==h){gm.HELD=h;count();}settleWater();settleGas();relinkData();}

export function netInfo(n){const o=n.map(obj).filter(Boolean),bats=o.filter(b=>b.k==='bat'),box=o.filter(stores),home=n===gm.podNet,suns=o.filter(b=>b.k==='solar');return{home,name:home?'Shelter':netName('net:'+n[0]),e:box.reduce((a,b)=>a+(b.e||0),0),cap:box.reduce((a,b)=>a+capOf(b),0),keep:keepAll(box),gen:o.reduce((a,b)=>a+genOf(b,daylight()),0),bats:bats.length,suns:suns.length};}

// the network you are standing at; null means the base
export function hereNet(){if(P.in==='pod')return gm.podNet;if(indoors(P.x,P.y))return null;let b=null,bd=40;for(const o of gm.S.objs){const d=rectDist(o,P.x,P.y);if(d<bd){bd=d;b='g'+o.id;}}return b&&!gm.LINK.has(b)?gm.NETS.find(n=>n.includes(b))||null:null;}

export function regrid(change){sync();change();gm.S.wires=gm.S.wires.filter(w=>w.every(i=>i==='base'||obj(i)));relink();count();}


export const topOf=o=>isChest(o)?3:isCozy(o)?COZY[o.k].rise:isPlanter(o)?SOIL[o.k].rise:isLight(o)?10:isRecycler(o)?0:isGasDev(o)?({gasbay:20,gtank:8,gtankl:8,gtanks:10,gvalve:4,electrolyser:3,fuelcell:3,liquefier:5,scrubber:4,injector:5,injectora:5,cryotank:12,cryotankl:16,gmixer:3,xgasfurnace:6})[o.k]??2:o.k==='breeder'?3:isData(o)?riseOf(o):o.k==='shelter'?14:o.k==='garage'?20:o.k==='solar'?0:o.k==='bat'||o.k==='wtank'?6:o.k==='rtg'?8:13,objAt=(x,y,p=2)=>gm.S.objs.find(o=>hit(o,x,y))||gm.S.objs.find(o=>hit({x:o.x,y:o.y-topOf(o),w:o.w,h:o.h+topOf(o)},x,y,p));

export const nodeAt=(x,y)=>{const o=objAt(x,y,4);return passive(o)||isCozy(o)?null:o&&!isChest(o)&&!isGarden(o)&&!indoorB(o)?'g'+o.id:inRoom(x,y)?'base':null;};

export const hill=x=>50+Math.sin(x*.021)*5+Math.sin(x*.057+2)*3+Math.sin(x*.13)*1.3;

// starts the ground of gm.S.map afresh, and finds what still has to grow back or be refilled
export function genWorld(){gm.S.wait=gm.S.wait||{};gm.S.fallen=gm.S.fallen||{};gm.OV=new Map();newTerrain();gm.ICE=new Set(Object.keys(gm.S.mined).filter(k=>gm.S.mined[k].length>2));}

// one piece out of an ore. Ice keeps [left, timer, full size] and grows back; the rest waits for a meteor
export function dig(n){const m=gm.S.mined[n.id]??=n.k==='ice'?[n.m,0,n.m]:[n.m];m[0]--;if(n.k==='ice')gm.ICE.add(n.id);else if(m[0]<1)spent(n.a);}
export function regrow(dt){for(const id of gm.ICE){const r=gm.S.mined[id];if(!r){gm.ICE.delete(id);continue;}r[1]+=dt;if(r[1]>40){r[1]=0;if(++r[0]>=r[2]){delete gm.S.mined[id];gm.ICE.delete(id);}}}}
export function clearNode(n){(gm.S.cleared??={})[n.id]=1;n.dead=true;delete gm.S.mined[n.id];gm.ICE.delete(n.id);gm.oreV++;remask(homeOf(n));spent(n.a);}

export const earthC=document.createElement('canvas');

// night: a flat shade, with the base cut out
export const NIGHT='rgba(15,14,54,.62)';
export const darkC=document.createElement('canvas'),baseC=document.createElement('canvas'),nightC=document.createElement('canvas');
export const hopRect=()=>gm.LK.dx?{x:gm.LK.ex+(gm.LK.dx>0?-2:-24),y:gm.LK.ey+17,w:26,h:13}:{x:gm.LK.ex+18,y:gm.LK.ey+(gm.LK.dy>0?0:-24),w:11,h:24};

export const hopSpot=()=>along(P.x,P.y)<12?slab(gm.LK,-8,-4,10):slab(gm.LK,30,34,10);
// ore patches: once every node in an area is empty, a meteor brings a new load later
export function freeForOre(x,y,a,home){const r={x:x-8,y:y-6,w:16,h:12},off=b=>!over(r,{x:b.x-6,y:b.y-6,w:b.w+12,h:b.h+12}),[rx,ry]=a.id.split(',').map(Number),R=region(rx,ry);
// it stays inside its own region, where its key is looked up
if(r.x<R.x+10||r.y<R.y+10||r.x+r.w>R.x+RG-10||r.y+r.h>R.y+RG-10||(!home&&x>-320&&x<520&&y>-260&&y<460)||!R.obs.every(b=>!over(r,{x:b.x-10,y:b.y-10,w:b.w+20,h:b.h+20})))return false;
for(let v=Math.floor((r.y-4)/TL);v<=Math.floor((r.y+r.h+3)/TL);v++)for(let u=Math.floor((r.x-4)/TL);u<=Math.floor((r.x+r.w+3)/TL);u++)if(gm.S.belts[u+','+v]!==undefined)return false; // never on a belt
if(!R.nodes.every(n=>gm.S.cleared?.[n.id]?off(n):a.ids.includes(n.id)||Math.abs(n.x-r.x)>=28||Math.abs(n.y-r.y)>=24))return false;return[...padBox(),...solids(),...gm.S.salv,...(landerHere()?[HULL]:[]),...(gm.S.lockOff||!gm.S.rooms.length?[]:[slab(gm.LK,0,48,26)])].every(off)&&gm.S.rooms.every(q=>off({x:BX+q[0]*T,y:BY+q[1]*T,w:T,h:T}));}

// move a whole patch around an impact point: close by at random, else in the nearest free place, within reach of rig o if there is one. An ore without any room is marked [x, y, 1] and stays empty this time
export function scatter(a,cx,cy,o){const to=[],ok=(x,y)=>freeForOre(x,y,a,!!o)&&(!o||Math.hypot(x-o.x-8,y-o.y-8)<=RIGR)&&to.every(q=>q[2]||Math.abs(q[0]-(x-8))>=28||Math.abs(q[1]-(y-6))>=24);
for(const i of a.ids){const n=node(i);if(gm.S.cleared?.[i]){to.push([n.x,n.y]);continue;}let p=null;for(let t=0;t<640&&!p;t++){const g0=t<40?Math.random()*6.283:t*.8,d=t<40?Math.sqrt(Math.random())*34:(t-40)*.3,x=Math.round(cx+Math.cos(g0)*d),y=Math.round(cy+Math.sin(g0)*d*.8);if(ok(x,y))p=[x-8,y-6];}to.push(p||[n.x,n.y,1]);}return to;}

// once every ore of a patch is gone the wait for a meteor starts, however far away the player is
export function spent(id){const a=id&&area(id);if(!a||a.ids.some(i=>!gm.S.cleared?.[i]&&!(gm.S.mined[i]&&gm.S.mined[i][0]<1)))return;if(a.ids.every(i=>gm.S.cleared?.[i]))delete gm.S.wait[id];else gm.S.wait[id]??=rigOn(id)?rnd(60,120):rnd(90,420);}

// where the next meteor of a patch comes down. With an ore rig it stays within reach of the rig, also close to the landing site where ores do not fall by themselves
function aim(id,a){const o=rigOn(id);let c=null;for(let t=0;t<(o?120:40)&&!c;t++){const g0=Math.random()*6.283,d=o?34+Math.random()*18:Math.sqrt(Math.random())*a.r*1.8,x=(o?o.x+8:a.x)+Math.cos(g0)*d,y=(o?o.y+8:a.y)+Math.sin(g0)*d*.8;if(freeForOre(x,y,a,!!o))c=[x,y];}
if(!c){if(!o)return null;c=[o.x+8,o.y+8];}const to=scatter(a,c[0],c[1],o);return a.ids.every((i,j)=>gm.S.cleared?.[i]||to[j][2])?null:{n:id,x:c[0],y:c[1],t:0,to};}
function refill(a,r){const o=rigOn(a.id);if(r.to.some((p,j)=>!p[2]&&!gm.S.cleared?.[a.ids[j]]&&!freeForOre(p[0]+8,p[1]+6,a,!!o)))r.to=scatter(a,r.x,r.y,o); // something was built there while it was falling
gm.S.fallen[a.id]=r.to.map(p=>p.slice(0,2));a.ids.forEach((i,j)=>{const n=node(i);[n.x,n.y]=r.to[j];if(gm.S.cleared?.[i]||r.to[j][2])return;delete gm.S.mined[i];n.dead=false;});delete gm.S.wait[a.id];gm.oreV++;remask(homeOf(node(a.ids[0])));[P,CAT].forEach(unstick);if(P.path.length&&P.cur)P.path=path(P.x,P.y,rectOf(P.cur));}
// the same while the game is closed, without anything to see or hear. One that was already falling comes down now
export function meteorsAway(dt){for(const id in gm.S.wait){if((gm.S.wait[id]-=dt)>0)continue;const a=area(id),f=gm.rocks.find(q=>q.n===id),r=a&&(f||aim(id,a));if(f)gm.rocks=gm.rocks.filter(q=>q!==f);if(r)refill(a,r);else if(a)gm.S.wait[id]=60;else delete gm.S.wait[id];}}
export function land(id){const a=area(id),r=gm.rocks.find(q=>q.n===id);if(!r)return;refill(a,r);
const near=Math.hypot(r.x-P.x,r.y-P.y);if(near<420){gm.shake=Math.max(gm.shake,.5*(1-near/420)+.15);sfx('impact');}
if(near<900){for(let i=0;i<34;i++){const g0=Math.random()*6.283,v=rnd(14,70);gm.parts.push({x:r.x,y:r.y,vx:Math.cos(g0)*v,vy:Math.sin(g0)*v*.5-rnd(8,34),l:rnd(.5,1.3),c:['#c9c4d8','#8d879f','#ffd27a',MCOL[a.k][1]][i%4]});}
for(let i=0;i<14;i++)gm.parts.push({x:r.x+rnd(-9,9),y:r.y+rnd(-4,5),vx:rnd(-40,40),vy:rnd(-20,-4),l:rnd(.8,1.5),c:'#bdb8cc88'});
if(gm.started)float('Meteor: fresh '+ITEMN[a.k].toLowerCase(),r.x,r.y-22,MCOL[a.k][1]);}save();}

export function meteors(dt){for(const id in gm.S.wait){if((gm.S.wait[id]-=dt)>0||gm.rocks.some(q=>q.n===id))continue;const a=area(id);if(!a){delete gm.S.wait[id];continue;}const r=aim(id,a);if(!r){gm.S.wait[id]=60;continue;}r.side=Math.random()<.5?-1:1;gm.rocks.push(r);const near=Math.hypot(r.x-P.x,r.y-P.y);if(near<420)sfx('fall');}
for(const r of gm.rocks){r.t+=dt;const q=Math.min(1,r.t/1.7);if(q<1&&Math.random()<dt*50)gm.parts.push({x:r.x+r.side*(1-q)*120+rnd(-2,2),y:r.y-(1-q)*170+rnd(-2,2),vx:rnd(-6,6),vy:rnd(-10,2),l:rnd(.25,.6),c:Math.random()<.5?'#ffb347':'#ffe08a'});}
for(const r of gm.rocks)if(r.t>=1.7)land(r.n);gm.rocks=gm.rocks.filter(r=>r.t<1.7);gm.shake=Math.max(0,gm.shake-dt);}

export const isRm=id=>typeof id==='string'&&id.startsWith('room:'),rmAt=id=>id.slice(5).split(',').map(Number),// the ground of a room; for a quarter of a dome that of the whole dome
rmRect=(x,y)=>{const r=roomOf(x,y),o=r&&domeCorner(r),n=o?2:1;if(o)[x,y]=o;return{x:BX+x*T,y:BY+y*T,w:T*n,h:T*n};},
// the id of the room at this square. All quarters of a dome answer to the first one
roomId=(x,y)=>{const r=roomOf(x,y);return'room:'+(r&&domeCorner(r)||[x,y]).join();};

export const lightsRect={x:68,y:84,w:148,h:10};

export const floorOK=k=>boxOnFloor(ITEMS[k]);

export const WALLK={wbeacon:1,window:1,wterm:1};

export const outer=([x,y,z])=>gm.RM.has(x+','+y)&&wallInset([x,y,z])!==null&&!gm.RM.has((x+DIRS[z][0])+','+(y+DIRS[z][1]));

export function wallRect(k,[x,y,z]){const i=wallInset([x,y,z])||0,X=BX+x*T+(z==='W'?i:z==='E'?-i:0),Y=BY+y*T+(z==='N'?i:z==='S'?-i:0),win=k==='window',bc=k==='wbeacon',a=win?24:bc?10:18,b=win?8:bc?10:13;if(z==='N')return{x:X+28-a/2,y:win?Y:Y+3,w:a,h:b};if(z==='S')return{x:X+28-a/2,y:win?Y+T-8:Y+T-b-3,w:a,h:b};if(z==='W')return{x:win?X:X+3,y:Y+28-a/2,w:b,h:a};return{x:win?X+T-8:X+T-b-3,y:Y+28-a/2,w:b,h:a};}

export function mountOf(id){return typeof id==='string'&&/^w\d+$/.test(id)?gm.S.wall.find(m=>'w'+m.id===id):undefined;}

export function mountRect(id){const m=mountOf(id);return m&&wallRect(m.k,m.at);}

export function mountOK(k,at,id){return outer(at)&&!beltsIn(wallRect(k,at))&&!(!gm.S.lockOff&&gm.S.lock.join()===at.join())&&!gm.S.wall.some(m=>m.id!==id&&m.at.join()===at.join())&&(k==='window'||!Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],wallRect(k,at))));}

// a new room next door swallows the wall: what hung there comes back to you
export function pruneWall(){for(const m of [...gm.S.wall])if(!outer(m.at)){gm.S.wall=gm.S.wall.filter(a=>a!==m);give(m.k,1);float(ITEMN[m.k]+' came off the wall',P.x,P.y-34,'#ffe08a');}}

// every place you can shop
export const shops=()=>[...(owned('term')?[{r:ITEMS.term}]:[]),...gm.S.wall.filter(m=>m.k==='wterm').map(m=>({i:m.id,r:wallRect('wterm',m.at)}))];
