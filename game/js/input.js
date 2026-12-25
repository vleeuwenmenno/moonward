// js/input.js - Little Moon Farm: picking, dragging, placing and laying belts
import { gm } from './state.js';
import { $, BL, H, WW, clamp, cv, hit, over } from './core.js';
import { FURNI, INST, ITEMN, MACH, PNODE, SIZE, beds, fitN, isRoom, up } from './data.js';
import { sfx } from './audio.js';
import { BIKE, BTN, BX, BY, CABLE, COT, CRATE, DIRS, DRILL, HULL, ITEMS, LAB, MELT, PADR, PADZ, PLOT, PRINT, STORE, T, TERM, TL, WALLK, WRECK, ahead, cableLen, findSpot, fits, fitsLock, fitsOut, fitsRoom, geo, gxOf, gyOf, hopRect, inLock, inRoom, indoorB, indoors, isBelt, isRm, item, lightsRect, mountOK, mountOf, nearIce, nearWall, nodeAt, obj, objAt, owned, rebuild, regrid, relayout, rmAt, rmRect, solids, tileKey, tileRect, wallAhead, wallRect, xy, landerHere, rocketDown } from './world.js';
import { save } from './save.js';
import { CAT, P, V, addTask, pod, puff, rectOf, rigText } from './sim.js';
import { padSeen, skyY } from './render.js';
import { flags, float, give, hideCtx, hud, no, placeCtx, say } from './ui.js';


export const inSky=(x,y)=>y<skyY(x)&&!(up('pad')&&padSeen()&&hit({x:370,y:112,w:20,h:50},x,y));

export const itemKey=id=>mountOf(id)?mountOf(id).k:isRm(id)?(gm.S.rooms.find(r=>r[0]===rmAt(id)[0]&&r[1]===rmAt(id)[1])||[])[2]||'room':/^p\d/.test(id)?'bed':id==='print'?'printer':id==='lock'?'door':id;

export const itemAt=(x,y)=>{if(up('rover')&&Math.hypot(x-V.x,y-V.y+7)<11)return'rover';if(up('cat')&&Math.hypot(x-CAT.x,y-CAT.y+4)<9)return'cat';{const k=tileKey(x,y);if(gm.S.belts[k]!==undefined)return'belt:'+k;}const m=gm.S.wall.find(m=>hit(wallRect(m.k,m.at),x,y,3));if(m)return'w'+m.id;if(up('drill')&&hit(DRILL,x,y,3))return'drill';const o=objAt(x,y,3);if(o)return'g'+o.id;if(landerHere()&&hit({x:93,y:90,w:30,h:102},x,y))return'ship';if(!gm.S.lockOff&&hit(item('lock'),x,y))return'lock';
const f=Object.keys(ITEMS).filter(owned).sort((a,b)=>(a==='rug')-(b==='rug')).find(k=>hit(ITEMS[k],x,y,3));if(f)return f;if(up('lights')&&hit(lightsRect,x,y))return'lights';const index=gm.NODES.findIndex(n=>!n.dead&&hit(n,x,y,4));if(index>=0)return 'ore:'+index;return inRoom(x,y)?'room:'+gxOf(x)+','+gyOf(y):null;};

export const ctxRect=id=>id.startsWith('ore:')?gm.NODES[+id.slice(4)]:id==='ship'?{x:93,y:86,w:30,h:104}:isBelt(id)?tileRect(id.slice(5)):isRm(id)?rmRect(...rmAt(id)):id==='rover'?{x:V.x-8,y:V.y-15,w:16,h:15}:id==='cat'?{x:CAT.x-6,y:CAT.y-8,w:12,h:10}:id==='lights'?lightsRect:id==='drill'?DRILL:item(id)||COT;
export const valid=id=>id==='new'?(isRoom(gm.NEW.k)?fitsRoom(gm.NEW):fitsOut(gm.NEW)):id==='lock'?fitsLock(gm.arrD.cand||gm.S.lock):obj(id)?fitsOut(obj(id),id):fits(id);

export const look2=(r,id)=>{gm.panned=true;gm.camX=clamp(r.x+r.w/2-gm.VW/2,-BL,WW-gm.VW);gm.camY=clamp(r.y+r.h/2-gm.VH/2,0,H-gm.VH);placeCtx(id);};
export function placeFurn(k){if(!inRoom(P.x,P.y)){no('Go inside the base to set it up');return;}let id=k==='bed'?Object.keys(gm.S.off).find(i=>/^p\d/.test(i)):FURNI[k];if(!id&&k==='bed'&&up('beds')<8){id='p'+beds();gm.S.up.beds=up('beds')+1;}if(!id){no('No room for another garden bed');return;}
if(k!=='bed'&&owned(id)){no('One is already set up');return;}flags(id,1);if(!findSpot(id)){flags(id,0);rebuild();no('Make some room in the base first');return;}
const r=ITEMS[id];gm.S.pos[id]=[r.x,r.y];gm.S.bag[k]--;relayout();startMove(id);if(!gm.arr)return;gm.arrD.unpack=k;look2(r,id);}

export function placeDoor(){if(!gm.S.lockOff){no('The base already has an airlock');return;}const all=[];for(const [x,y] of gm.S.rooms)for(const z in DIRS)all.push([x,y,z]);const far=l=>Math.hypot(geo(l).ex-P.x,geo(l).ey-P.y),spot=all.sort((a,b)=>far(a)-far(b)).find(fitsLock);if(!spot){no('No free outer wall for the airlock');return;}
gm.S.lock=spot;gm.S.lockOff=0;gm.S.bag.door--;relayout();startMove('lock');if(!gm.arr){gm.S.lockOff=1;gm.S.bag.door++;relayout();return;}gm.arrD.door=true;look2(item('lock'),'lock');}

export function placeWall(k){if(!inRoom(P.x,P.y)){no('Go inside the base first');return;}const all=[];for(const [x,y] of gm.S.rooms)for(const z in DIRS)all.push([x,y,z]);const far=a=>{const r=wallRect(k,a);return Math.hypot(r.x+r.w/2-P.x,r.y+r.h/2-P.y);},at=all.sort((a,b)=>far(a)-far(b)).find(a=>mountOK(k,a));if(!at){no('No free outer wall for that');return;}
const m={id:gm.S.nid++,k,at};gm.S.wall.push(m);gm.S.bag[k]--;startMove('w'+m.id);if(!gm.arr)return;gm.arrD.fresh=k;look2(item(gm.arrD.id),gm.arrD.id);}

import { isChest } from './chests.js';
import { isXKey,isXMach } from './machines.js';
export function startPlace(k){if(!gm.S.bag[k]||gm.arr)return;if(WALLK[k]){placeWall(k);return;}if(k==='door'){placeDoor();return;}
if(INST.includes(k)){if(up(k)){no('One is already set up');return;}if(k==='seeder'&&!up('rover')){no('Set up the rover first');return;}if(k==='hop2'&&!up('cargo')){no('Install the cargo airlock first');return;}gm.S.bag[k]--;gm.S.up[k]=1;if(k==='pad'&&!landerHere()&&gm.S.rocket!=='pad'&&gm.S.rocket!=='order'){gm.S.rocket='order';gm.S.rkt=12;float('A rocket is on its way!',332+D,120,'#ffe08a');}relayout();sfx('buy');float(ITEMN[k]+' installed',P.x,P.y-26,'#c9f29b');save();hud();return;}
if(['drill','rover','cat','lights'].includes(k)){if(up(k)){no('One is already set up');return;}gm.S.bag[k]--;gm.S.up[k]=1;const e=k==='rover'?V:k==='cat'?CAT:null;if(e){e.x=P.x;e.y=P.y;e.path=[];}relayout();sfx('buy');float(ITEMN[k]+' set up',P.x,P.y-26,'#c9f29b');save();hud();return;}
if(FURNI[k]){placeFurn(k);return;}
const [w,h]=SIZE[k];let x=Math.round((gm.LK.ex+gm.LK.dx*70-w/2)/4)*4,y=Math.round((gm.LK.ey+gm.LK.dy*70-h/2)/4)*4;
if(gm.S.lockOff&&!isRoom(k)&&k!=='miner'){x=Math.round((P.x+16)/4)*4;y=Math.round((P.y+6)/4)*4;for(let i=0;i<40;i++){const a=i*.8,d=24+i*3,u=Math.round((P.x+Math.cos(a)*d-w/2)/4)*4,v=Math.round((P.y+Math.sin(a)*d-h/2)/4)*4;if(fitsOut({k,x:u,y:v,w,h})){x=u;y=v;break;}}}
if(isRoom(k)){const c=[];if(!gm.S.rooms.length)for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++)c.push({x:BX+(gxOf(P.x)+a)*T,y:BY+(gyOf(P.y)+b)*T,w:T,h:T});for(const [a,b] of gm.S.rooms)for(const [p,q] of Object.values(DIRS))c.push({x:BX+(a+p)*T,y:BY+(b+q)*T,w:T,h:T});const far=o=>Math.hypot(o.x+28-P.x,o.y+28-P.y),f=c.sort((a,b)=>far(a)-far(b)).find(fitsRoom);if(f){x=f.x;y=f.y;}}
if(k==='miner'){const f=gm.NODES.map((n,i)=>i).filter(i=>gm.NODES[i].k==='ice'&&!gm.NODES[i].dead&&fitsOut({k,x:gm.NODES[i].x,y:gm.NODES[i].y-4,w,h})).sort((a,b)=>Math.hypot(gm.NODES[a].x-P.x,gm.NODES[a].y-P.y)-Math.hypot(gm.NODES[b].x-P.x,gm.NODES[b].y-P.y))[0];if(f!==undefined){x=gm.NODES[f].x;y=gm.NODES[f].y-4;}}
if(isXKey(k)){if(!inRoom(P.x,P.y)){no('Go inside your base to place a machine');return;}x=Math.round((P.x+16)/4)*4;y=Math.round((P.y-4)/4)*4;}
if(isChest({k})){if(!inRoom(P.x,P.y)){no('Go inside your base to place a chest');return;}x=Math.round((P.x+8)/4)*4;y=Math.round((P.y-8)/4)*4;}
if(k==='beacon'&&inRoom(P.x,P.y)){x=Math.round((P.x+10)/4)*4;y=Math.round((P.y-4)/4)*4;}
gm.NEW={k,x,y,w,h,e:0,dust:0};startMove('new');gm.arrD.ok=valid('new');gm.camX=clamp(x+w/2-gm.VW/2,-BL,WW-gm.VW);gm.camY=clamp(y+h/2-gm.VH/2,0,H-gm.VH);placeCtx('new');}

export function startMove(id){const r=item(id);if(!r)return;gm.lay=null;if(id==='lock'&&(P.lock||inLock(P.x,P.y))){no('Step out of the airlock first');return;}gm.wire=null;hideCtx();P.queue=[];P.cur=null;P.path=[];for(const p of ['shop','settings','power','craft','build','tech','rocket','hopper','chest','map','inv','store','melter','machine','atmo','pod','help','dev'])$(p).classList.remove('on');gm.arr=true;gm.arrD={at:mountOf(id)&&mountOf(id).at,id,x:r.x,y:r.y,ok:true,drag:false,ox:0,oy:0};cv.style.cursor='grab';
$('ctx').innerHTML='<button class="nope" data-mv="0" aria-label="Cancel move">✕</button><button class="yes" data-mv="1" aria-label="Confirm move">✓</button>';placeCtx(id);sfx('tap');hud();}

export function endMove(keep){if(!gm.arr)return;const d=gm.arrD,r=item(d.id);if(keep&&!d.ok){sfx('no');float('No room there',r.x+r.w/2,r.y);return;}
gm.arr=false;gm.arrD=null;cv.style.cursor='pointer';hideCtx();
{const m=mountOf(d.id);if(m){gm.panned=false;if(!keep){if(d.fresh){gm.S.wall=gm.S.wall.filter(a=>a!==m);gm.S.bag[m.k]=(gm.S.bag[m.k]||0)+1;}else m.at=d.at;sfx('tap');}else{sfx('drop');puff(r.x+r.w/2,r.y+r.h,'#d9b48c',7);}relayout();save();hud();return;}}
if(d.unpack){gm.panned=false;if(!keep){flags(d.id,0);gm.S.bag[d.unpack]=(gm.S.bag[d.unpack]||0)+1;r.x=d.x;r.y=d.y;relayout();sfx('tap');save();hud();return;}float(ITEMN[d.unpack]+' ready!',r.x+10,r.y-10,'#ffe08a');}
if(d.door){gm.panned=false;if(!keep){gm.S.lockOff=1;gm.S.bag.door=(gm.S.bag.door||0)+1;relayout();sfx('tap');save();hud();return;}}
if(d.id==='new'){const n=gm.NEW;gm.NEW=null;rebuild();if(keep)addTask({k:'build',kind:n.k,x:n.x,y:n.y,w:n.w,h:n.h,i:n.x+','+n.y});hud();return;}
if(d.id==='lock'){if(keep&&d.cand)gm.S.lock=d.cand;}
else if(!keep){r.x=d.x;r.y=d.y;}
else if(obj(d.id)){const n=gm.S.wires.length;regrid(()=>{gm.S.wires=gm.S.wires.filter(w=>!w.includes(d.id)||(!indoorB(obj(d.id))&&cableLen(w[0],w[1])<=CABLE));});give('cable',n-gm.S.wires.length);if(gm.S.wires.length<n)float('A cable was too short and came loose',r.x+r.w/2,r.y-6,'#ffc2b0');}
else gm.S.pos[d.id]=[r.x,r.y];
if(keep){sfx('drop');puff(r.x+r.w/2,r.y+r.h,'#d9b48c',7);}else sfx('tap');relayout();save();hud();}

export function dragItem(x,y){const m=mountOf(gm.arrD.id);if(m){const c=nearWall(x,y);if(!c||c.join()===m.at.join())return;m.at=c;gm.arrD.ok=mountOK(m.k,c,m.id);return;}if(gm.arrD.id==='lock'){const c=nearWall(x,y);if(!c||(gm.arrD.cand&&c.join()===gm.arrD.cand.join()))return;gm.arrD.cand=c;gm.arrD.ok=c.join()===gm.S.lock.join()||fitsLock(c);gm.LK=geo(c);return;}
const r=item(gm.arrD.id),mn=(gm.arrD.id==='new'?gm.NEW:r).k==='miner'?nearIce(x,y):null,rm=gm.arrD.id==='new'&&isRoom(gm.NEW.k);let nx=rm?BX+clamp(gxOf(x),-22,28)*T:Math.round((x-gm.arrD.ox)/4)*4,ny=rm?BY+clamp(gyOf(y),0,26)*T:Math.round((y-gm.arrD.oy)/4)*4;if(mn){nx=mn.x;ny=mn.y-4;}if(nx===r.x&&ny===r.y)return;r.x=nx;r.y=ny;gm.arrD.ok=(gm.arrD.id!=='new'&&nx===gm.arrD.x&&ny===gm.arrD.y)||valid(gm.arrD.id);}

export function pos(e){const r=cv.getBoundingClientRect();return[(e.clientX-r.left)/r.width*gm.VW+gm.camX,(e.clientY-r.top)/r.height*gm.VH+gm.camY];}

// ---------- laying belts ----------
export function beltOK(k){const r=tileRect(k);if(r.y<72||r.x<-BL+8||r.x+TL>WW-8||r.y+TL>H-6||wallAhead(k))return false;return![PADZ,...(landerHere()?[HULL]:[]),CRATE,...solids()].some(b=>b!==CRATE||gm.S.crate?over(r,b):false);}

export function startLay(){if(gm.arr)return;gm.wire=null;hideCtx();P.queue=[];P.cur=null;P.path=[];gm.lay={dir:gm.lay?gm.lay.dir:0,del:false,drag:null};$('build').classList.remove('on');sfx('tap');hud();}

export function layCmd(c){if(!gm.lay)return;if(c==='turn')gm.lay.dir=(gm.lay.dir+1)%4;else if(c==='del')gm.lay.del=!gm.lay.del;else gm.lay=null;sfx('tap');hud();}

export function liftBelt(k){if(gm.S.belts[k]===undefined)return;if(fitN('belt')>0)gm.S.bag.belt=(gm.S.bag.belt||0)+1;else gm.S.mat.belt=(gm.S.mat.belt||0)+1;delete gm.S.belts[k];delete gm.S.bits[k];sfx('drop');}

export function putBelt(k){if(gm.S.belts[k]!==undefined)return true;if(!beltOK(k))return false;if(!(gm.S.bag.belt>0)){say('No belt in your backpack');return false;}gm.S.bag.belt--;gm.S.belts[k]=gm.lay.dir;gm.lay.drag&&gm.lay.drag.mine.add(k);sfx('tap');return true;}

export function layDown(x,y,del){const k=tileKey(x,y);gm.lay.drag={at:k,mine:new Set(),del};if(del)liftBelt(k);else{if(gm.S.belts[k]!==undefined&&gm.S.belts[ahead(k,gm.S.belts[k])]===undefined&&!wallAhead(ahead(k,gm.S.belts[k])))gm.lay.drag.mine.add(k);putBelt(k);}hud();}

// walk tile by tile towards the pointer, pointing each piece at the next one
export function layMove(x,y){const g2=gm.lay.drag,to=xy(tileKey(x,y));for(let n=0;n<80;n++){const [a,b]=xy(g2.at),dx=to[0]-a,dy=to[1]-b;if(!dx&&!dy)break;const d=Math.abs(dx)>=Math.abs(dy)?(dx>0?0:2):(dy>0?1:3),next=ahead(g2.at,d);
if(g2.del)liftBelt(next);else{gm.lay.dir=d;if(g2.mine.has(g2.at))gm.S.belts[g2.at]=d;if(wallAhead(next)){if(gm.S.belts[g2.at]!==undefined&&g2.mine.has(g2.at))g2.mine.delete(g2.at);}else putBelt(next);}g2.at=next;}hud();}

export function pick(x,y){if(!gm.S.stepped)return null;{const o=gm.S.objs.find(o=>isXMach(o)&&hit({x:o.x,y:o.y-7,w:o.w,h:o.h+7},x,y,2));if(o)return{k:'xmach',o,i:o.id};}const box=gm.S.objs.find(o=>isChest(o)&&hit({...o,y:o.y-3,h:o.h+3},x,y,1));if(box)return {k:'chest',i:box.id,o:box};{const o=pod();if(o&&hit({x:o.x,y:o.y-12,w:48,h:32},x,y,1))return{k:'ent',i:'pod'};if(landerHere()&&hit({x:93,y:90,w:30,h:102},x,y,1))return{k:'ent',i:'ship'};if(gm.S.rocket==='pad'&&hit({x:312,y:120,w:40,h:42},x,y,2))return{k:'ent',i:'ship'};}{const o=gm.S.objs.find(o=>o.k==='miner'&&hit({x:o.x,y:o.y-8,w:o.w,h:o.h+8},x,y,1));if(o)return{k:'rig',o,i:o.id};}for(const [m,k] of [['o2gen','atmo'],['wtank','tank']])if(owned(m)&&hit({x:ITEMS[m].x,y:ITEMS[m].y-6,w:ITEMS[m].w,h:ITEMS[m].h+6},x,y,1))return{k,m,i:m};for(const m in MACH)if(owned(m)&&hit({x:ITEMS[m].x,y:ITEMS[m].y-8,w:ITEMS[m].w,h:ITEMS[m].h+8},x,y,1))return{k:'mach',m,i:m};for(const m of gm.S.wall)if((m.k==='wterm'||m.k==='wstore')&&hit(wallRect(m.k,m.at),x,y,1))return{k:m.k==='wterm'?'term':'store',i:m.id};if(!gm.S.lockOff&&up('cargo')&&hit(hopRect(),x,y))return{k:'hop'};if(owned('store')&&hit({x:STORE.x,y:STORE.y-9,w:18,h:23},x,y,1))return{k:'store'};if(up('lab')&&hit({x:LAB.x,y:LAB.y-5,w:20,h:19},x,y,1))return{k:'lab'};if(up('pad')&&hit({x:BTN.x,y:BTN.y-7,w:8,h:15},x,y,3))return{k:'btn'};if(owned('term')&&hit({x:TERM.x,y:TERM.y-8,w:14,h:22},x,y,1))return{k:'term'};if(gm.S.crate&&hit(CRATE,x,y,4))return{k:'crate'};if(up('printer')&&hit({x:PRINT.x,y:PRINT.y-5,w:20,h:20},x,y))return{k:'print'};for(let i=0;i<gm.NODES.length;i++)if(!gm.NODES[i].dead&&hit(gm.NODES[i],x,y,4))return{k:'ore',i};if(up('cat')&&Math.hypot(x-CAT.x,y-CAT.y+4)<9)return{k:'cat'};for(let i=0;i<beds();i++)if(owned('p'+i)&&hit(PLOT(i),x,y,1))return{k:'plot',i};if(owned('bike')&&(hit(BIKE,x,y,2)||hit({x:BIKE.x,y:BIKE.y-4,w:16,h:8},x,y)))return{k:'bike'};if(owned('melt')&&hit(MELT,x,y))return{k:'melt'};const so=objAt(x,y);if(so&&so.k==='solar')return{k:'solar',i:so.id};for(let i=0;i<3;i++)if(gm.S.wreck[i]&&hit(WRECK[i],x,y,2))return{k:'wreck',i};for(let i=0;i<beds();i++)if(owned('p'+i)&&hit(PLOT(i),x,y,4))return{k:'plot',i};if(owned('melt')&&hit(MELT,x,y,3))return{k:'melt'};if(up('pad')&&(hit(PADR,x,y,4)||hit({x:370,y:112,w:20,h:50},x,y)))return{k:'pad'};return null;}

export const pts=new Map(),spread=()=>{const [a,b]=[...pts.values()];return Math.max(10,Math.hypot(a[0]-b[0],a[1]-b[1]));};

export function act(x,y){if(!gm.S.landed)return;if(!gm.S.stepped){if(!gm.stepT){gm.stepT=.01;sfx('door');}return;}if(gm.wire&&gm.wire.pipe){const n=PNODE.find(k=>owned(k)&&hit(ITEMS[k],x,y,5));if(!n){gm.wire=null;float('Pipe put away',x,y);}else if(!gm.wire.a){gm.wire.a=n;sfx('tap');}else if(n!==gm.wire.a){const a=gm.wire.a;if(a!=='wtank'&&n!=='wtank'){float('Run it through the water tank',x,y,'#ffc2b0');sfx('no');}else{gm.wire=null;addTask({k:'pipe',a,b:n,m:n,i:a+n});}}hud();return;}
if(gm.wire){const n=nodeAt(x,y);if(!n){gm.wire=null;float('Cable put away',x,y);}else if(!gm.wire.a){gm.wire.a=n;sfx('tap');}else if(n!==gm.wire.a){const a=gm.wire.a;if(cableLen(a,n)>CABLE){float('Too far. Add a cable pole',x,y,'#ffc2b0');sfx('no');}else{gm.wire=null;addTask({k:'wire',a,b:n,i:a+n});}}hud();return;}
let t=pick(x,y);if(t&&t.k==='rig'){float(rigText(t.o),x,y-10,'#d9f7ff');t=null;return;}if(t){const r=rectOf(t);if(P.lock&&indoors(r.x+r.w/2,r.y+r.h/2)===P.lock.out){P.queue=[];P.cur=null;P.path=[];}addTask(t);}else{P.queue=[];P.cur=null;P.path=[];if(y>58){addTask({k:'go',x,y});gm.S.did.walk=1;}}}

export function dropPress(){if(gm.press){clearTimeout(gm.press.timer);gm.press=null;}}

