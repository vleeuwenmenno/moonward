// js/input.js - Little Moon Farm: picking, dragging, placing and laying belts
import { carAt } from './buggy.js';
import { isPark } from './vehicles.js';
import { gm } from './state.js';
import { $, cv, hit, over, rectDist } from './core.js';
import { AFTER, BELTS, FURNI, RIGORE, isRig, INST, ITEMN, MACH, PART, PNODE, SIZE, beds, fitN, fitsNow, isRoom, up } from './data.js';
import { sfx } from './audio.js';
import { BIKE, BTN, BX, BY, CABLE, COT, CRATE, DIRS, HULL, ITEMS, LAB, MELT, PADR, PADZ, padTank, padX, padY, PRINT, T, TERM, WALLK, WRECK, ahead, cableLen, findSpot, fits, fitsLock, fitsOut, fitsRoom, findOre, geo, gxOf, gyOf, hopRect, inLock, inRoom, inWorld, indoorB, indoors, isBelt, isRm, item, lightsRect, mountOK, mountOf, nearIce, nearWall, nodeAt, obj, objAt, owned, posOf, rebuild, regrid, relayout, rmAt, rmRect, roomId, setBench, slab, solids, tileKey, tileRect, wallAhead, wallRect, xy, landerHere, lockWhy, rocketDown, tanks, stretch, rigPatch, topOf, turnBed, turns } from './world.js';
import { save } from './save.js';
import { COZY, cozyInside, isCozy } from './cozy.js';
import { isRecycler, recyclers } from './recycler.js';
import { splitters } from './electro.js';
import { cells } from './fuel-cell.js';
import { isBreeder } from './breeding.js';
import { agreed, cutPipes, gasDevs, gasInside, gasWhy, isGasDev, joinMix, longPipes, nearPort, pipesOn } from './gas.js';
import { isGasPc, onePc } from './gas-pc.js';
import { SOIL, bedLike, domeWhy, isFarmer, isGarden, isLight, isCart, isPc, isPicker, isSower, spot, spots } from './plots.js';
import { cartHome, carts, holdFloor } from './farmcart.js';
import { domeCorner, roomItem, roomOf, turnOf } from './rooms.js';
import { fitTurn, shapeBar, shapeGhost, turnRoom } from './rooms-ui.js';
import { node, nodesIn } from './terrain.js';
import { CAT, P, addTask, pod, puff, rectOf, rigText } from './sim.js';
import { padSeen, skyY } from './render.js';
import { bagFits, flags, float, give, hideCtx, hud, no, panel, pinned, placeCtx, say } from './ui.js';
import { devPlaced } from './dev.js';
import { closeSeeds } from './seed-bar.js';


export const inSky=(x,y)=>y<skyY(x)&&!(up('pad')&&padSeen()&&onRocket(x,y));
const onRocket=(x,y)=>hit({x:padX()-10,y:padY(112),w:20,h:50},x,y);
// the deck, the tower, the rocket or the button
const onPad=(x,y)=>up('pad')&&(hit({x:PADZ.x+24,y:PADZ.y+4,w:56,h:30},x,y)||hit({x:padX()+22,y:padY(103),w:10,h:63},x,y)||onRocket(x,y)||hit({x:BTN.x,y:BTN.y-7,w:8,h:15},x,y,3));
// why the pad has to stay where it is right now
export const padBusy=()=>gm.RK.s!=='idle'||gm.S.go&&(gm.S.pad||gm.S.buy)?'Wait for the rocket to land first.':P.in==='ship'&&gm.S.rocket==='pad'?'Step out of the rocket first.':'';

export const itemKey=id=>mountOf(id)?mountOf(id).k:isRm(id)?roomItem(roomOf(...rmAt(id))||[]):/^p\d/.test(id)?'bed':id==='print'?'printer':id==='lock'?'door':id;

const oreAt=(x,y)=>nodesIn({x:x-5,y:y-5,w:10,h:10}).find(n=>hit(n,x,y,4));
export const itemAt=(x,y)=>{if(up('cat')&&Math.hypot(x-CAT.x,y-CAT.y+4)<9)return'cat';{const k=tileKey(x,y);if(gm.S.belts[k]!==undefined)return'belt:'+k;}const m=gm.S.wall.find(m=>hit(wallRect(m.k,m.at),x,y,3));if(m)return'w'+m.id;const o=objAt(x,y,3);if(o&&!(isGarden(o)&&!hit(o,x,y)&&Object.keys(ITEMS).some(k=>k!=='rug'&&owned(k)&&hit(ITEMS[k],x,y))))return'g'+o.id;if(landerHere()&&hit({x:93,y:90,w:30,h:102},x,y))return'ship';if(!gm.S.lockOff&&hit(item('lock'),x,y))return'lock';
const f=Object.keys(ITEMS).filter(owned).sort((a,b)=>(a==='rug')-(b==='rug')).find(k=>hit(ITEMS[k],x,y,3));if(f)return f;if(up('lights')&&hit(lightsRect,x,y))return'lights';const n=oreAt(x,y);if(n)return 'ore:'+n.id;if(onPad(x,y))return'pad';return inRoom(x,y)?roomId(gxOf(x),gyOf(y)):null;};

export const ctxRect=id=>id.startsWith('ore:')?node(id.slice(4))||COT:id==='ship'?{x:93,y:86,w:30,h:104}:isBelt(id)?tileRect(id.slice(5)):isRm(id)?rmRect(...rmAt(id)):id==='cat'?{x:CAT.x-6,y:CAT.y-8,w:12,h:10}:id==='lights'?lightsRect:item(id)||COT;
export const valid=id=>id==='new'?isPiece(gm.NEW.k)?pieceOK(gm.NEW.k,tileKey(gm.NEW.x,gm.NEW.y)):(isRoom(gm.NEW.k)?fitsRoom(gm.NEW):fitsOut(gm.NEW)):id==='lock'?fitsLock(gm.arrD.cand||gm.S.lock):id==='pad'?fitsOut(PADZ,id):obj(id)?fitsOut(obj(id),id):fits(id);

export const look2=(r,id)=>{gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;placeCtx(id);};
// some things are set up from inside the base; what comes out of the dev window can be placed from anywhere
const inBase=()=>gm.anyplace||inRoom(P.x,P.y);
export function placeFurn(k){if(!inBase()){no('Go inside the base to set it up');return;}let id=k==='bed'?Object.keys(gm.S.off).find(i=>/^p\d/.test(i)):FURNI[k];if(!id&&k==='bed'&&up('beds')<8){id='p'+beds();gm.S.up.beds=up('beds')+1;}if(!id){no('No room for another garden bed');return;}
if(k!=='bed'&&owned(id)){no('One is already set up');return;}
// a compact research station of an older farm is tried wide first and then as it was, so it can always go back where it came from; any other one is wide
const old=id==='lab'&&gm.S.labWide===0?[LAB.x,LAB.y]:null;if(id==='lab')setBench(1);flags(id,1);let found=false;const why=lockWhy(()=>{found=findSpot(id);if(!found&&old){setBench(0);found=findSpot(id);}return found;});if(!found){flags(id,0);rebuild();no(why?'The free places left would lock you in':'Make some room in the base first');return;}
const r=ITEMS[id];gm.S.pos[id]=posOf(id);gm.S.bag[k]--;relayout();startMove(id,true);if(!gm.arr)return;gm.arrD.unpack=k;gm.arrD.compact=old;look2(r,id);}

export function placeDoor(){if(!gm.S.lockOff){no('The base already has an airlock');return;}const all=[];for(const [x,y] of gm.S.rooms)for(const z in DIRS)all.push([x,y,z]);const far=l=>Math.hypot(geo(l).ex-P.x,geo(l).ey-P.y),spot=all.sort((a,b)=>far(a)-far(b)).find(fitsLock);if(!spot){no('No free outer wall for the airlock');return;}
gm.S.lock=spot;gm.S.lockOff=0;gm.S.bag.door--;relayout();startMove('lock',true);if(!gm.arr){gm.S.lockOff=1;gm.S.bag.door++;relayout();return;}gm.arrD.door=true;look2(item('lock'),'lock');}

export function placeWall(k){if(!inBase()){no('Go inside the base first');return;}const all=[];for(const [x,y] of gm.S.rooms)for(const z in DIRS)all.push([x,y,z]);const far=a=>{const r=wallRect(k,a);return Math.hypot(r.x+r.w/2-P.x,r.y+r.h/2-P.y);},at=all.sort((a,b)=>far(a)-far(b)).find(a=>mountOK(k,a));if(!at){no('No free outer wall for that');return;}
const m={id:gm.S.nid++,k,at};gm.S.wall.push(m);gm.S.bag[k]--;startMove('w'+m.id,true);if(!gm.arr)return;gm.arrD.fresh=k;look2(item(gm.arrD.id),gm.arrD.id);}

import { isChest } from './chests.js';
import { dataObjs, isData, passive } from './digital.js';
import { canLink, linkOf } from './mach-link.js';
import { linkWhy, linksOf, netOf, relinkData } from './datanet.js';
import { isPort } from './ports.js';
import { beltItem, dragPiece, isPiece, newPiece, pieceOK, smartAt, tierOf, turnPiece } from './belts.js';
import { isXKey,isXMach } from './machines.js';
// the steps a ghost moves in
const gridOf=k=>k==='pad'||isPort({k})?8:4; // a side of a port is exactly two hatches wide
// set up at once, with no ghost to position
export const noGhost=k=>INST.includes(k)&&k!=='pad'||['cat','lights'].includes(k);
// what a pipe can be fixed to
export const pipeNodes=()=>[...PNODE.filter(k=>k!=='wtank'&&owned(k)),...tanks(),...[...recyclers(),...splitters(),...cells()].map(o=>'g'+o.id)];

// the free place for a planter, grow light, water recycler or gas machine that is closest to the astronaut, lying flat if it can
// A tree bed looks in every large glass dome, however far away; without a free place its ghost stands in the middle of the nearest one, so you see where it belongs
const domes=()=>gm.S.rooms.filter(r=>domeCorner(r)&&!turnOf(r)).map(([a,b])=>[BX+a*T+T,BY+b*T+T]).sort((a,b)=>Math.hypot(a[0]-P.x,a[1]-P.y)-Math.hypot(b[0]-P.x,b[1]-P.y));
function nearSpot(k){const l=[],px=Math.round(P.x/4)*4,py=Math.round(P.y/4)*4;for(let v=-112;v<=112;v+=4)for(let u=-112;u<=112;u+=4)l.push([u,v]);l.sort((a,b)=>Math.hypot(...a)-Math.hypot(...b));
const [w,h]=SIZE[k];if(SOIL[k]?.tree){for(const [x,y] of domes()){const c=[];for(let v=-T;v<=T;v+=4)for(let u=-T;u<=T;u+=4)c.push({k,x:x+u-w/2,y:y+v-h/2,w,h});c.sort((a,b)=>rectDist(a,P.x,P.y)-rectDist(b,P.x,P.y));const f=c.find(r=>rectDist(r,P.x,P.y)>=4&&fitsOut(r));if(f)return f;}const [x,y]=domes()[0];return{k,x:x-w/2,y:y-h/2,w,h};}for(const [a,b] of w===h||COZY[k]?[[w,h]]:[[w,h],[h,w]])for(const [u,v] of l){const r={k,x:px+u-a/2,y:py+v-b/2,w:a,h:b};if(rectDist(r,P.x,P.y)>=4&&fitsOut(r))return r;}return null;}
export function startPlace(k){if(!gm.S.bag[k]||gm.arr)return;holdFloor();if(WALLK[k]){placeWall(k);return;}if(k==='door'){placeDoor();return;}
if(k==='pad'&&up(k)){no('One is already set up');return;}
if(k==='aicomp'){if(up(k)){no('One is already set up');return;}if(!owned('lab')){no('Place a research station first');return;}panel(null);addTask({k:'lab'});return;} // you choose its slot at the bench
if(INST.includes(k)&&noGhost(k)){if(up(k)){no('One is already set up');return;}if(!fitsNow(k)){no(`Install ${AFTER[k][1]} first`);return;}gm.S.bag[k]--;gm.S.up[k]=1;relayout();sfx('buy');float(ITEMN[k]+' installed',P.x,P.y-26,'#c9f29b');save();hud();return;}
if(noGhost(k)){if(up(k)){no('One is already set up');return;}gm.S.bag[k]--;gm.S.up[k]=1;const e=k==='cat'?CAT:null;if(e){e.x=P.x;e.y=P.y;e.path=[];}relayout();sfx('buy');float(ITEMN[k]+' set up',P.x,P.y-26,'#c9f29b');save();hud();return;}
let more=k==='wtank'&&owned(k);if(FURNI[k]&&!more){placeFurn(k);return;}
if(isPiece(k)){gm.NEW=newPiece(k);startMove('new');gm.arrD.ok=valid('new');look2(gm.NEW,'new');return;}
let [w,h]=SIZE[k],x=Math.round((gm.LK.ex+gm.LK.dx*70-w/2)/4)*4,y=Math.round((gm.LK.ey+gm.LK.dy*70-h/2)/4)*4;
if(gm.S.lockOff&&!isRoom(k)&&!isRig(k)){x=Math.round((P.x+16)/4)*4;y=Math.round((P.y+6)/4)*4;for(let i=0;i<40;i++){const a=i*.8,d=24+i*3,u=Math.round((P.x+Math.cos(a)*d-w/2)/4)*4,v=Math.round((P.y+Math.sin(a)*d-h/2)/4)*4;if(fitsOut({k,x:u,y:v,w,h})){x=u;y=v;break;}}}
if(k==='pad'){const s=v=>Math.round(v/8)*8;x=s(P.x+40);y=s(P.y-24);for(let i=0;i<120;i++){const a=i*.8,d=60+i*3,u=s(P.x+Math.cos(a)*d-w/2),v=s(P.y+Math.sin(a)*d-h/2);if(fitsOut({k,x:u,y:v,w,h})){x=u;y=v;break;}}}
if(isRoom(k)){const c=[],N=w/T,add=(a,b)=>{const x=BX+a*T,y=BY+b*T;if(!c.some(o=>o.x===x&&o.y===y))c.push({x,y,w,h});};if(!gm.S.rooms.length)for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++)add(gxOf(P.x)+a,gyOf(P.y)+b);for(const [a,b] of gm.S.rooms)for(const [p,q] of Object.values(DIRS))for(let j=0;j<N;j++)add(p?a+(p>0?1:-N):a-j,q?b+(q>0?1:-N):b-j);const far=o=>Math.hypot(o.x+w/2-P.x,o.y+h/2-P.y),n=shapeGhost({k}),f=c.sort((a,b)=>far(a)-far(b)).find(o=>fitTurn(Object.assign(n,o)));if(f){x=f.x;y=f.y;}more=n;}
if(k==='miner'){const f=findOre(P.x,P.y,n=>n.k==='ice'&&fitsOut({k,x:n.x,y:n.y-4,w,h}),3);if(f){x=f.x;y=f.y-4;}}
if(k==='orerig'){const f=findOre(P.x,P.y,n=>n.a&&RIGORE.includes(n.k),3);if(f){x=f.x;y=f.y;for(let i=0;i<60;i++){const a=i*.8,d=22+i*1.2,u=Math.round((f.x+Math.cos(a)*d)/4)*4,v=Math.round((f.y+Math.sin(a)*d)/4)*4;if(fitsOut({k,x:u,y:v,w,h})){x=u;y=v;break;}}}}
if(isXKey(k)||more===true){if(!inBase()){no(`Go inside your base to place a ${more?'water tank':'machine'}`);return;}x=Math.round((P.x+16)/4)*4;y=Math.round((P.y-4)/4)*4;}
if(isChest({k})){if(!inBase()){no('Go inside your base to place a chest');return;}x=Math.round((P.x+8)/4)*4;y=Math.round((P.y-8)/4)*4;}
if(isData({k})){if(!inBase()){no('Go inside your base to place this');return;}const s=gridOf(k),on=v=>Math.round(v/s)*s;x=on(P.x+8);y=on(P.y-8);for(let i=0;i<160;i++){const a=i*.8,d=16+i*.6,u=on(P.x+Math.cos(a)*d-w/2),v=on(P.y+Math.sin(a)*d-h/2);if(fitsOut({k,x:u,y:v,w,h})){x=u;y=v;break;}}}
if(onePc({k})){no(onePc({k}));return;}
if(isGarden({k})){if(!inBase()){no(`Go inside your base to place a ${isLight({k})?'grow light':isPicker({k})?'picker':isSower({k})?'sower':isBreeder({k})?'breeding table':isCart({k})?'rover dock':isPc({k})?'farm computer':isGasPc({k})?'gas computer':bedLike(SOIL[k])?SOIL[k].name:'planter'}`);return;}if(SOIL[k]?.tree&&!domes().length){no('A tree bed needs a large glass dome. Build one first');return;}const f=nearSpot(k);x=f?f.x:Math.round((P.x+8)/4)*4;y=f?f.y:Math.round((P.y-8)/4)*4;if(f){w=f.w;h=f.h;}}
if(isCozy({k})&&!cozyInside({k})){const f=nearSpot(k);if(f){x=f.x;y=f.y;}}
if(isRecycler({k})||cozyInside({k})||gasInside({k})){if(!inBase()){no(`Go inside your base to place a ${PART[k].toLowerCase()}`);return;}const f=nearSpot(k);x=f?f.x:Math.round((P.x+8)/4)*4;y=f?f.y:Math.round((P.y-8)/4)*4;}
if(k==='beacon'&&inRoom(P.x,P.y)){x=Math.round((P.x+10)/4)*4;y=Math.round((P.y-4)/4)*4;}
gm.NEW={...(isRoom(k)?more:{}),k,x,y,w,h,e:0,dust:0};startMove('new');gm.arrD.ok=valid('new');gm.camX=x+w/2-gm.VW/2;gm.camY=y+h/2-gm.VH/2;placeCtx('new');}

// start placing k with its ghost at a point in the world, without moving the camera
export function placeAt(k,x,y){const cam=[gm.camX,gm.camY];startPlace(k);if(!gm.arr)return false;const r=item(gm.arrD.id);[gm.camX,gm.camY]=cam;gm.arrD.ox=r.w/2;gm.arrD.oy=r.h/2;dragItem(x,y);return true;}
// the pointer that brought the icon here now drags its ghost, until release
export function holdGhost(e){const [x,y]=pos(e);gm.arrD.drag=true;gm.arrD.sx=(x-gm.camX)/gm.VW;gm.arrD.sy=(y-gm.camY)/gm.VH;$('ctx').style.display='none';if(e.pointerType==='touch')pts.set(e.pointerId,[e.clientX,e.clientY]);try{cv.setPointerCapture(e.pointerId);}catch(z){}}

// unpacked: it comes out of the backpack and is on the ground already, so startPlace() has kept the floor from before
export function startMove(id,unpacked){const r=item(id);if(!r)return;if(gm.arr&&id!=='new')endMove(false);gm.lay=null;if(id==='lock'&&(P.lock||inLock(P.x,P.y))){no('Step out of the airlock first');return;}if(id==='pad'&&padBusy()){no(padBusy());return;}closeSeeds();gm.wire=null;hideCtx();P.queue=[];P.cur=null;P.path=[];for(const p of ['shop','settings','power','craft','build','tech','rocket','hopper','chest','map','inv','store','melter','machine','atmo','pod','help','missions','sorter','digital','garage','trunk','scan','dev'])if(p!=='dev'||!pinned())$(p).classList.remove('on');if(!unpacked)holdFloor();gm.arr=true;if(r.k==='orerig')rigPatch(r);gm.arrD={patch:r.a,at:mountOf(id)&&mountOf(id).at,id,x:r.x,y:r.y,w:r.w,h:r.h,ok:true,drag:false,ox:0,oy:0};if(isData(r)||linkOf(id))relinkData();cv.style.cursor='grab';
$('ctx').innerHTML='<button class="nope" data-mv="0" aria-label="Cancel move">✕</button>'+(turns(id)||id==='new'&&isPiece(gm.NEW.k)?'<button data-mv="turn" aria-label="Turn it">↻</button>':'')+'<button class="yes" data-mv="1" aria-label="Confirm move">✓</button>';shapeBar();placeCtx(id);sfx('tap');hud();}

export function endMove(keep){const d=gm.arrD,at=d&&d.dev&&{...item(d.id)};finishMove(keep);if(at&&gm.arrD!==d)devPlaced(d,keep,at);}
// the gas machine that is moved: the landing pad has ports for gas pipes too
export const gasOf=id=>id==='pad'?padTank():obj(id);
function finishMove(keep){if(!gm.arr)return;const d=gm.arrD,r=item(d.id),back=()=>{r.x=d.x;r.y=d.y;if(turns(d.id)){r.w=d.w;r.h=d.h;}};if(keep&&!d.ok){sfx('no');float(!mountOf(d.id)&&lockWhy(()=>valid(d.id),d.id==='new')||domeWhy(r)||'No room there',r.x+r.w/2,r.y);return;}
// the data cables that do not reach the new spot come along in the backpack; without room for them the ghost stays
const data=isData(obj(d.id))?d.id:linkOf(d.id)?'g'+linkOf(d.id).id:null,tight=keep&&data?linksOf(data).filter(w=>cableLen(w[0],w[1])>CABLE):[],gd=gasOf(d.id),gas=keep&&isGasDev(gd)?pipesOn(gd).filter(w=>longPipes().includes(w)):[]; // and gas pipes
if(keep&&data&&!bagFits({dcable:tight.length,cable:gm.S.wires.filter(w=>w.includes(d.id)&&cableLen(w[0],w[1])>CABLE).length})){no('Make room in your backpack for the cables first');return;}
if(gas.length&&!bagFits({gpipe:gas.length})){no('Make room in your backpack for the gas pipes first');return;}
if(r.k==='orerig'&&d.id!=='new'&&(!keep||r.x===d.x&&r.y===d.y)){r.a=d.patch;r.at=d.x+','+d.y;} // back where it was: the same patch, also when another one is closer by now
gm.arr=false;gm.arrD=null;cv.style.cursor='pointer';hideCtx();
{const m=mountOf(d.id);if(m){gm.panned=false;if(!keep){if(d.fresh){gm.S.wall=gm.S.wall.filter(a=>a!==m);gm.S.bag[m.k]=(gm.S.bag[m.k]||0)+1;}else m.at=d.at;sfx('tap');}else{sfx('drop');puff(r.x+r.w/2,r.y+r.h,'#d9b48c',7);}relayout();save();hud();return;}}
if(d.unpack){gm.panned=false;if(!keep){flags(d.id,0);gm.S.bag[d.unpack]=(gm.S.bag[d.unpack]||0)+1;back();if(d.compact){setBench(0);[r.x,r.y]=d.compact;gm.S.pos.lab=[...d.compact];}relayout();sfx('tap');save();hud();return;}float(ITEMN[d.unpack]+' ready!',r.x+10,r.y-10,'#ffe08a');}
if(d.door){gm.panned=false;if(!keep){gm.S.lockOff=1;gm.S.bag.door=(gm.S.bag.door||0)+1;relayout();sfx('tap');save();hud();return;}}
if(d.id==='new'){const n=gm.NEW;gm.NEW=null;rebuild();if(keep)addTask({k:'build',kind:n.k,x:n.x,y:n.y,w:n.w,h:n.h,dir:n.dir,shape:n.shape,turn:n.turn,i:n.x+','+n.y});hud();return;}
if(d.id==='lock'){if(keep&&d.cand)gm.S.lock=d.cand;}
else if(!keep){back();if(obj(d.id))regrid(()=>{});}
else if(obj(d.id)){const n=gm.S.wires.length;regrid(()=>{gm.S.wires=gm.S.wires.filter(w=>!w.includes(d.id)||(!indoorB(obj(d.id))&&cableLen(w[0],w[1])<=CABLE));});give('cable',n-gm.S.wires.length);if(gm.S.wires.length<n)float('A cable was too short and came loose',r.x+r.w/2,r.y-6,'#ffc2b0');}
else gm.S.pos[d.id]=ITEMS[d.id]?posOf(d.id):[r.x,r.y];
if(gas.length){give('gpipe',cutPipes(gas));float(`${gas.length>1?gas.length+' gas pipes were':'A gas pipe was'} too short and came loose`,r.x+r.w/2,r.y-14,'#ffd9a0');}
if(tight.length){gm.S.dataLinks=gm.S.dataLinks.filter(w=>!tight.includes(w));give('dcable',tight.length);float('A data cable was too short and came loose',r.x+r.w/2,r.y-14,'#d8ccff');}
if(keep){sfx('drop');puff(r.x+r.w/2,r.y+r.h,'#d9b48c',7);}else sfx('tap');relayout();save();hud();}

// is a thing that is being moved back where it was?
const sameSpot=(r,d)=>d.id!=='new'&&r.x===d.x&&r.y===d.y&&(!turns(d.id)||r.w===d.w);
export function turnNew(){if(gm.arr&&turns(gm.arrD.id)){const d=gm.arrD,r=item(d.id),{x,y}=r;turnBed(r);d.ox-=r.x-x;d.oy-=r.y-y;d.ok=sameSpot(r,d)||valid(d.id);sfx('switch');if(!d.drag)placeCtx(d.id);hud();return;}if(gm.arr&&gm.arrD.id==='new'&&isRoom(gm.NEW.k)){turnRoom();return;}if(gm.arr&&gm.arrD.id==='new'&&isPiece(gm.NEW.k)){sfx(turnPiece(gm.NEW)?'switch':'no');hud();}}

export function dragItem(x,y){if(gm.arrD.id==='new'&&isPiece(gm.NEW.k)){gm.arrD.ok=dragPiece(gm.NEW,x,y);return;}const m=mountOf(gm.arrD.id);if(m){const c=nearWall(x,y);if(!c||c.join()===m.at.join())return;m.at=c;gm.arrD.ok=mountOK(m.k,c,m.id);return;}if(gm.arrD.id==='lock'){const c=nearWall(x,y);if(!c||(gm.arrD.cand&&c.join()===gm.arrD.cand.join()))return;gm.arrD.cand=c;gm.arrD.ok=c.join()===gm.S.lock.join()||fitsLock(c);gm.LK=geo(c);return;}
const r=item(gm.arrD.id),mn=(gm.arrD.id==='new'?gm.NEW:r).k==='miner'?nearIce(x,y):null,rm=gm.arrD.id==='new'&&isRoom(gm.NEW.k),st=r===PADZ?8:gridOf(r.k);let nx=rm?BX+gxOf(x-(r.w-T)/2)*T:Math.round((x-gm.arrD.ox)/st)*st,ny=rm?BY+gyOf(y-(r.h-T)/2)*T:Math.round((y-gm.arrD.oy)/st)*st;if(mn){nx=mn.x;ny=mn.y-4;}if(nx===r.x&&ny===r.y)return;r.x=nx;r.y=ny;gm.arrD.ok=sameSpot(r,gm.arrD)||(rm?fitTurn(gm.NEW):valid(gm.arrD.id));if(rm){shapeBar();hud();}if(gasOf(gm.arrD.id))stretch();}

export function pos(e){const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*gm.VW+gm.camX,(e.clientY-r.top)/r.height*gm.VH+gm.camY];}

// ---------- laying belts ----------
export function beltOK(k){const r=tileRect(k);if(!inWorld(r)||wallAhead(k))return false;if(inRoom(r.x+4,r.y+4)&&(!gm.S.lockOff&&over(r,slab(gm.LK,-10,0,12))||Object.keys(ITEMS).some(i=>i!=='rug'&&owned(i)&&over(ITEMS[i],r))||gm.S.wall.some(m=>m.k!=='window'&&over(r,wallRect(m.k,m.at)))))return false;return![...(up('pad')?[PADZ]:[]),...(landerHere()?[HULL]:[]),...solids(r)].some(b=>over(r,b));}

export function startLay(k='belt'){if(gm.arr)return;closeSeeds();gm.wire=null;hideCtx();P.queue=[];P.cur=null;P.path=[];gm.lay={k,dir:gm.lay?gm.lay.dir:0,del:false,drag:null,a:null,b:null};$('build').classList.remove('on');sfx('tap');hud();}

// Laying works with a plan: a start (a) and an end (b), shown as a ghost line with at most one corner. Nothing is built until layRun().
export function layCmd(c){if(c==='done'){putAway();return;}const l=gm.lay;if(!l)return;if(c==='ok'){layRun();return;}
if(c==='turn'){if(l.a&&l.a!==l.b)l.flip=!layPlan().flip;else l.dir=(l.dir+1)%4;}else if(c==='del'){l.del=!l.del;l.a=l.b=null;}else if(c==='clear')l.a=l.b=l.drag=null;sfx('tap');hud();}

// returns whether the piece is gone from the ground
export function liftBelt(k,quiet){if(gm.S.belts[k]===undefined)return true;const t=gm.S.hat[k]?.t||beltItem(k),b=gm.S.bits[k];if(fitN(t)<1){say('No room in your backpack');return false;}gm.S.bag[t]=(gm.S.bag[t]||0)+1;delete gm.S.belts[k];delete gm.S.tier[k];delete gm.S.hat[k];delete gm.S.bits[k];if(b)give(b.k,1);if(!quiet)sfx('drop');return true;}

// a better belt can go over an older one: the line keeps its direction and its items, and the old piece comes back
export const canUpgrade=k=>gm.S.belts[k]!==undefined&&!gm.S.hat[k]&&BELTS.indexOf(gm.lay.k)>tierOf(k);
export function putBelt(k,d=gm.lay.dir){const b=gm.lay.k,bag=gm.S.bag,up1=canUpgrade(k);if(gm.S.belts[k]!==undefined&&!up1)return true;if(!up1&&!beltOK(k))return false;if(!(bag[b]>0)){say(`No ${b==='belt'?'belt':ITEMN[b]} in your backpack`);return false;}bag[b]--;
if(up1){const old=beltItem(k);if(fitN(old)<1){bag[b]++;say('No room in your backpack for the old belt');return false;}bag[old]=(bag[old]||0)+1;gm.S.tier[k]=BELTS.indexOf(b);return true;}
if(b!=='belt')gm.S.tier[k]=BELTS.indexOf(b);gm.S.belts[k]=d;return true;}

export const LONGEST=128; // pieces in one plan
// the tiles from a to b with one corner, each with the direction it points in. across: sideways first
function route(a,b,across){let [x,y]=xy(a);const [u,v]=xy(b),l=[{k:a,d:gm.lay.dir}];
for(const h of across?[1,0]:[0,1])while((h?x!==u:y!==v)&&l.length<LONGEST){const d=h?(x<u?0:2):(y<v?1:3);l[l.length-1].d=d;const k=ahead(x+','+y,d);[x,y]=xy(k);l.push({k,d});}return l;}
// what would happen on each tile, in s: 'new', 'up' (upgrade), 'turn', 'keep', 'wall' (left open for a wall pass), 'bad' or 'take'
function judge(l){const {belts,hat}=gm.S,del=gm.lay.del;l.forEach((t,i)=>{const {k,d}=t,b=belts[k];if(del){t.s=b===undefined?'keep':'take';return;}
if(b===undefined){t.s=wallAhead(k)?'wall':beltOK(k)?'new':'bad';return;}
// the loose end of an old line turns towards the new part, unless the line would then run against itself
const n=ahead(k,b),end=!i&&l.length>1&&!hat[k]&&belts[n]===undefined&&!wallAhead(n)&&belts[l[1].k]!==(d+2)%4;t.d=end?d:b;t.s=canUpgrade(k)?'up':t.d!==b?'turn':'keep';});return l;}
let made=null,madeKey='';
// the plan with its costs. It is worked out again when something about it changes, and twice a second, because the world may change under it
export function layPlan(){const l=gm.lay;if(!l||!l.a)return null;const key=[l.a,l.b,l.flip,l.dir,l.del,l.k,gm.S.bag[l.k]||0,Object.keys(gm.S.belts).length,Math.floor(gm.clock*2)].join();if(key===madeKey)return made;madeKey=key;
const [x,y]=xy(l.a),[u,v]=xy(l.b),wide=Math.abs(u-x)>=Math.abs(v-y),mine=f=>judge(route(l.a,l.b,f?!wide:wide)),bad=t=>t.some(q=>q.s==='bad');let flip=!!l.flip,tiles=mine(flip);
if(l.flip===undefined&&x!==u&&y!==v&&bad(tiles)){const o=mine(true);if(!bad(o)){tiles=o;flip=true;}} // go round when the first way is blocked
const have=gm.S.bag[l.k]||0,need=tiles.filter(t=>t.s==='new'||t.s==='up').length,take=tiles.filter(t=>t.s==='take').length;let left=have;for(const t of tiles)if(t.s==='new'||t.s==='up')t.short=left--<=0;
const stop=tiles[tiles.length-1].k!==l.b?`That is longer than ${LONGEST} pieces`:l.del?take?'':'No belt here':bad(tiles)?'Something is in the way':need>have?`Needs ${need}, you have ${have}`:need||tiles.some(t=>t.s==='turn')?'':l.a===l.b?'Now choose where it ends':'Nothing to lay here';
return made={tiles,flip,need,have,take,stop,ok:!stop,wall:tiles.some(t=>t.s==='wall')};}
export function layRun(){madeKey='';const p=layPlan();if(!p)return false;if(!p.ok){sfx('no');hud();return false;}
let done=true;for(const t of p.tiles){if(t.s==='take')done=liftBelt(t.k,1);else{if(t.s==='new'||t.s==='up')done=putBelt(t.k,t.d);if(done&&(t.s==='up'||t.s==='turn'))gm.S.belts[t.k]=t.d;}if(!done)break;}
gm.lay.a=gm.lay.b=gm.lay.drag=null;delete gm.lay.flip;madeKey='';sfx(done?gm.lay.del?'drop':'buy':'no');save();hud();return done;}

// place the start; ox and oy keep the end where it is under the finger when it is picked up again
export function layDown(x,y,del){const l=gm.lay,k=tileKey(x,y);l.once=!!del&&!l.del;if(l.once)l.del=true;l.a=l.b=k;delete l.flip;l.drag={e:'b',ox:0,oy:0};hud();}
// a tap: the first is the start, the next ones move the end
export function layTap(x,y){const l=gm.lay;if(!l.a)layDown(x,y);else l.b=tileKey(x,y);l.drag=null;sfx('tap');hud();}
// the start or end of the plan near this point, within r units
export function layGrab(x,y,r){const l=gm.lay;if(!l.a)return false;const far=k=>{const q=tileRect(k);return Math.hypot(q.x+4-x,q.y+4-y);},e=far(l.b)<=far(l.a)?'b':'a';if(far(l[e])>r)return false;const q=tileRect(l[e]);l.drag={e,ox:q.x+4-x,oy:q.y+4-y};return true;}
export function layMove(x,y){const l=gm.lay,g2=l.drag;if(!g2)return;const k=tileKey(x+g2.ox,y+g2.oy);if(l[g2.e]===k)return;l[g2.e]=k;hud();}
// a mouse builds on release when all is well; a plan that does not fit stays, to be changed
export function layUp(run){const l=gm.lay;l.drag=null;const ok=run&&layPlan()?.ok;if(ok)layRun();if(l.once){l.once=l.del=false;if(!ok)l.a=l.b=null;}hud();}

// the device of the data network at this point
const dataAt=(x,y,p,l=gm.S.objs.filter(isData))=>l.find(o=>hit({x:o.x,w:o.w,y:o.y-topOf(o),h:o.h+topOf(o)},x,y,p));
// a machine that could have a data link
const machAt=(x,y)=>[...Object.keys(ITEMS),...gm.S.objs.map(o=>'g'+o.id)].find(i=>canLink(i)&&hit(item(i),x,y,3));

export function pick(x,y){if(!gm.S.stepped)return null;{const v=carAt(x,y);if(v)return{k:'bug',i:v.id};const o=gm.S.objs.find(o=>isPark(o)&&hit({x:o.x,y:o.y-20,w:o.w,h:o.h+20},x,y,1));if(o)return{k:'garage',o,i:o.id};}{const k=tileKey(x,y);if(smartAt(k))return{k:'sorter',i:k};}{const c=gm.S.salv.find(c=>hit({...c,y:c.y-3,h:c.h+3},x,y,1));if(c)return{k:'salv',o:c,i:c.id};}{const o=gm.S.objs.find(o=>isXMach(o)&&hit({x:o.x,y:o.y-7,w:o.w,h:o.h+7},x,y,2));if(o)return{k:'xmach',o,i:o.id};}{const o=gm.S.objs.find(o=>(isFarmer(o)||isBreeder(o)||isGasDev(o))&&hit({x:o.x,y:o.y-4,w:o.w,h:o.h+4},x,y));if(o&&(hit(o,x,y)||!spots().some(s=>hit(s.r,x,y))))return{k:'xmach',o,i:o.id};}const box=gm.S.objs.find(o=>isChest(o)&&hit({...o,y:o.y-3,h:o.h+3},x,y,1));if(box)return {k:'chest',i:box.id,o:box};{const o=dataAt(x,y,1);if(o)return{k:'data',i:o.id,o};}{const o=gm.S.objs.find(o=>isCozy(o)&&hit({x:o.x,y:o.y-COZY[o.k].rise,w:o.w,h:o.h+COZY[o.k].rise},x,y));if(o)return{k:'cozy',o,i:o.id};}{const o=pod();if(o&&hit({x:o.x,y:o.y-12,w:48,h:32},x,y,1))return{k:'ent',i:'pod'};if(landerHere()&&hit({x:93,y:90,w:30,h:102},x,y,1))return{k:'ent',i:'ship'};}{const o=gm.S.objs.find(o=>isRig(o.k)&&hit({x:o.x,y:o.y-8,w:o.w,h:o.h+8},x,y,1));if(o)return{k:'rig',o,i:o.id};}{const o=gm.S.objs.find(o=>o.k==='wtank'&&hit({x:o.x,y:o.y-6,w:o.w,h:o.h+6},x,y,1));if(o)return{k:'tank',o,i:'g'+o.id};const c=recyclers().find(o=>hit(o,x,y,1));if(c)return{k:'tank',o:c,i:'g'+c.id};}for(const [m,k] of [['o2gen','atmo'],['wtank','tank']])if(owned(m)&&hit({x:ITEMS[m].x,y:ITEMS[m].y-6,w:ITEMS[m].w,h:ITEMS[m].h+6},x,y,1))return{k,m,i:m};for(const m in MACH)if(owned(m)&&hit({x:ITEMS[m].x,y:ITEMS[m].y-8,w:ITEMS[m].w,h:ITEMS[m].h+8},x,y,1))return{k:'mach',m,i:m};for(const m of gm.S.wall)if(m.k==='wterm'&&hit(wallRect(m.k,m.at),x,y,1))return{k:'term',i:m.id};if(!gm.S.lockOff&&up('cargo')&&hit(hopRect(),x,y))return{k:'hop'};if(up('lab')&&hit({x:LAB.x,y:LAB.y-5,w:LAB.w,h:LAB.h+5},x,y,1))return{k:'lab'};if(up('pad')&&hit({x:BTN.x,y:BTN.y-7,w:8,h:15},x,y,3))return{k:'btn'};if(owned('term')&&hit({x:TERM.x,y:TERM.y-8,w:14,h:22},x,y,1))return{k:'term'};if(gm.S.crate&&hit(CRATE,x,y,4))return{k:'crate'};if(up('printer')&&hit({x:PRINT.x,y:PRINT.y-5,w:20,h:20},x,y))return{k:'print'};{const n=oreAt(x,y);if(n)return{k:'ore',i:n.id};}if(up('cat')&&Math.hypot(x-CAT.x,y-CAT.y+4)<9)return{k:'cat'};const grow=spots();{const o=carts().find(o=>o.cart&&!cartHome(o)&&Math.abs(x-o.cart.x)<=8&&Math.abs(y-o.cart.y)<=8);if(o&&!grow.some(s=>hit(s.r,x,y)))return{k:'xmach',o,i:o.id};}{const s=grow.find(s=>hit(s.r,x,y))||grow.find(s=>hit(s.r,x,y,1));if(s)return{k:'plot',i:s.i};}if(owned('bike')&&(hit(BIKE,x,y,2)||hit({x:BIKE.x,y:BIKE.y-4,w:16,h:8},x,y)))return{k:'bike'};if(owned('melt')&&hit(MELT,x,y))return{k:'melt'};const so=objAt(x,y);if(so&&so.k==='solar')return{k:'solar',i:so.id};for(let i=0;i<3;i++)if(gm.S.wreck[i]&&hit(WRECK[i],x,y,2))return{k:'wreck',i};{const s=grow.filter(s=>hit({...s.r,y:s.r.y-s.t.rise,h:s.r.h+s.t.rise},x,y,4)).sort((a,b)=>rectDist(a.r,x,y)-rectDist(b.r,x,y))[0];if(s)return{k:'plot',i:s.i};}if(owned('melt')&&hit(MELT,x,y,3))return{k:'melt'};if(up('pad')&&onRocket(x,y))return gm.S.rocket==='pad'&&gm.RK.s==='idle'?{k:'ent',i:'ship'}:{k:'pad'};if(up('pad')&&hit(PADR,x,y,4))return{k:'pad'};return null;}

export const pts=new Map(),spread=()=>{const [a,b]=[...pts.values()];return Math.max(10,Math.hypot(a[0]-b[0],a[1]-b[1]));};

// cables and pipes stay in hand until the last one is used or the player is done
const linkJobs=k=>[P.cur,...P.queue].filter(t=>t&&t.k===k);
export const linksLeft=()=>gm.wire.gas?(gm.S.bag.gpipe||0)-linkJobs('gpipe').length:gm.wire.data?(gm.S.bag.dcable||0)-linkJobs('dwire').length:gm.wire.pipe?(gm.S.bag.pipe||0)-linkJobs('pipe').length:(gm.S.bag.cable||0)-linkJobs('wire').length;

// the gas machine at this point, for a finger with some room around it
const gasAt=(x,y)=>{const l=gasDevs(),at=(o,p)=>hit({x:o.x,y:o.y-topOf(o),w:o.w,h:o.h+topOf(o)},x,y,p);return l.find(o=>at(o,1))||l.find(o=>at(o,5));};
export const linkAt=(x,y)=>gm.wire.gas?(o=>o?nearPort(o,x,y):null)(gasAt(x,y)):gm.wire.data?(o=>o?'g'+o.id:null)(dataAt(x,y,4,dataObjs())):gm.wire.pipe?pipeNodes().find(k=>hit(item(k),x,y,2))||pipeNodes().find(k=>hit(item(k),x,y,5)):nodeAt(x,y);

export function putAway(){gm.wire=null;gm.lay=null;sfx('tap');hud();}

function connect(x,y){const w=gm.wire,n=linkAt(x,y),a=w.a,k=w.gas?'gpipe':w.data?'dwire':w.pipe?'pipe':'wire',tank=i=>tanks().includes(i),bad=s=>{float(s,x,y,'#ffc2b0');sfx('no');},waits=()=>linkJobs(k).map(t=>[t.a,t.b]);let mix=null;
if(!n&&w.data&&machAt(x,y)){bad('Install a data link in this machine first');return;}
if(!n&&w.gas&&objAt(x,y)){bad('Choose a gas tank or gas machine');return;}
if(!n&&!w.gas&&(w.data?objAt(x,y):!w.pipe&&passive(objAt(x,y)))){bad(w.data?'Choose a data device':'This takes a data cable, not a power cable');return;}
// open ground: walk there with the cable, after the connections that are still waiting
if(!n){P.queue=P.queue.filter(t=>t.k!=='go');if(P.cur&&P.cur.k==='go'){P.cur=null;P.path=[];}addTask({k:'go',x,y});}
else if(!a){w.a=n;w.mix=null;sfx('tap');}
else if(n===a){w.a=null;sfx('tap');}
else if((w.gas?gm.S.gasPipes:w.data?gm.S.dataLinks:w.pipe?gm.S.pipes:gm.S.wires).some(p=>p.includes(a)&&p.includes(n))||linkJobs(k).some(t=>[t.a,t.b].includes(a)&&[t.a,t.b].includes(n))){w.a=null;bad('Already connected');}
else if(w.pipe&&!tank(a)&&!tank(n))bad('Run it through a water tank');
else if(w.data&&linkWhy(a,n))bad(linkWhy(a,n));
else if(w.gas&&gasWhy(a,n,waits()))bad(gasWhy(a,n,waits()));
// taking mixed gases apart again takes a filter and time, so mixing takes a second press on the same port. The pipes that still wait count too, and finish() in sim.js looks again
else if(w.gas&&(mix=joinMix(a,n,waits()))&&!(w.mix?.to===a+n&&agreed(w.mix.ok,mix))){w.mix={to:a+n,ok:mix.ok};bad(`Mixes ${mix.text}. ${gm.touchy?'Tap':'Click'} again to join`);}
else if(!w.pipe&&!w.gas&&cableLen(a,n)>CABLE)bad('Too far. Add a cable pole');
else{if(w.data){const p=netOf(obj(a)),q=netOf(obj(n));if(p!==q&&p.ctrls.length&&q.ctrls.length)float('Joining these networks will lock both controllers',x,y-10,'#ffc2b0');}addTask(w.pipe?{k,a,b:n,m:n,i:a+n}:{k,a,b:n,i:a+n,ok:mix?.ok});w.a=null;if(linksLeft()<1)gm.wire=null;}
hud();}

export function act(x,y){if(!gm.S.landed)return;if(!gm.S.stepped){if(!gm.stepT){gm.stepT=.01;sfx('door');}return;}if(gm.wire){connect(x,y);return;}
let t=pick(x,y);if(t&&t.k==='rig'){float(rigText(t.o),x,y-10,'#d9f7ff');t=null;return;}if(t){const r=rectOf(t);if(P.lock&&indoors(r.x+r.w/2,r.y+r.h/2)===P.lock.out){P.queue=[];P.cur=null;P.path=[];}addTask(t);}else{P.queue=[];P.cur=null;P.path=[];addTask({k:'go',x,y});gm.S.did.walk=1;}}

// dragging on over a bed or planter. One that this drag already dealt with (addTask marks it, unless the queue is full) is not planted again after its harvest or clearing
export function sweep(t){const q=spot(t.i),bare=q&&!q.p.c&&!q.p.x;if(!(bare&&gm.swept.has(t.i)))addTask(t);}

export function dropPress(){if(gm.press){clearTimeout(gm.press.timer);gm.press=null;}}

