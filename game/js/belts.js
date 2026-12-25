// js/belts.js - Little Moon Farm: items on belts, hatches on machines and chests, and wall passes
// gm.S.belts[tile] = direction, for every piece. gm.S.hat[tile] = {t,c} marks a hatch ('hin', 'hout') or wall pass ('wpass').
// gm.S.bits[tile] = {k,p}: the one item on that tile and how far along it is.
import { gm } from './state.js';
import { over } from './core.js';
import { ITEMN, MACH, RECIPES, cellsOf, maxN, spr, usedCells } from './data.js';
import { DX, DY, ITEMS, TL, ahead, inRoom, inLock, dig, nodeUnder, onFloor, owned, tileKey, tileRect, wallAhead, wallRect } from './world.js';
import { R } from './render.js';
import { capacities, isChest } from './chests.js';
import { XDEF, ensureX, isXMach } from './machines.js';
import { P, outlet } from './sim.js';
import { node } from './terrain.js';
import { beltOK } from './input.js';

export const isPiece=k=>k==='hin'||k==='hout'||k==='wpass';
export const HATCH_S=2,SLOTS=8; // a hatch hands out one item every 2 s; machines hold 8 slots of finished goods
const mid=k=>{const r=tileRect(k);return[r.x+4,r.y+4];},back=(k,d)=>ahead(k,(d+2)%4),inside=k=>inRoom(...mid(k)),floor=k=>onFloor(...mid(k));

// how many more of k fit in a set of slots
export const roomFor=(o,n,k)=>{const have=o[k]||0,m=maxN(k,'x');return Math.ceil(have/m)*m-have+Math.max(0,Math.floor((n-usedCells(o,'x'))/cellsOf(k)))*m;};
export const outFull=(o,k,n=1)=>roomFor(o,SLOTS,k)<n;

// what stands on a tile: where a hatch can put things (room, put) and what it can take out (from)
const store=(name,o,n,ok)=>({name,room:k=>ok(k)?roomFor(o,n,k):0,put:k=>{o[k]=(o[k]||0)+1;}});
const wanted=(o,cost)=>k=>cost.some(c=>c[k])&&(o[k]||0)<64; // printers take one stack of each material they need
export function portAt(k){const r=tileRect(k),o=gm.S.objs.find(b=>(isChest(b)||isXMach(b))&&over(b,r));
if(o&&isChest(o)){o.items??={};return{...store(o.label||ITEMN[o.k],o.items,capacities[o.k],()=>true),from:o.items};}
if(o){ensureX(o);const x=XDEF[o.k];if(o.k==='xprinter'){const q=RECIPES.find(a=>a[0]===o.recipe);return{...store(x.name,o.inv,8,wanted(o.inv,q?q[3]:[])),from:o.out};}return{...store(x.name,o.inv,1,x.inOK),from:o.out};}
for(const id in MACH)if(owned(id)&&over(ITEMS[id],r)){const M=MACH[id];return{...store(ITEMN[id],gm.S[M.in],1,i=>!!M.make[i]),from:gm.S[M.out]};}
if(owned('print')&&over(ITEMS.print,r))return{...store('3D printer',gm.S.mat,8,wanted(gm.S.mat,RECIPES.flatMap(a=>a[3]))),from:gm.S.out};
if(owned('melt')&&over(ITEMS.melt,r))return{name:'Ice melter',room:i=>i==='ice'?Math.max(0,64-gm.S.ice):0,put:()=>{gm.S.ice++;gm.S.st.melt++;},from:null};
return null;}

// the directions a piece can face on a tile; the first is the best guess
export function pieceDirs(t,k){const l=[0,1,2,3].filter(d=>{const a=ahead(k,d),b=back(k,d);if(t==='hin')return!!portAt(a);if(t==='hout')return!!portAt(b)?.from;return(floor(a)&&!inside(b))||(floor(b)&&!inside(a));});
if(t==='wpass')l.sort((a,b)=>flows(k,b)-flows(k,a)||+floor(ahead(k,b))-+floor(ahead(k,a)));return l;}
const flows=(k,d)=>+(gm.S.belts[back(k,d)]===d); // a belt already runs into it this way
export function pieceOK(t,k){if(gm.S.hat[k]||!pieceDirs(t,k).length)return false;if(t!=='wpass')return gm.S.belts[k]!==undefined||beltOK(k);
const r=tileRect(k);return inside(k)&&!floor(k)&&(gm.S.lockOff||!inLock(...mid(k)))&&!gm.S.wall.some(m=>over(r,wallRect(m.k,m.at)));}
// move the outline of a new piece to the tile under the pointer, and turn it to fit
export function dragPiece(n,x,y){const k=tileKey(x,y),r=tileRect(k);n.x=r.x;n.y=r.y;const l=pieceDirs(n.k,k);if(l.length&&!l.includes(n.dir))n.dir=l[0];return pieceOK(n.k,k);}
export function turnPiece(n){const l=pieceDirs(n.k,tileKey(n.x,n.y));if(l.length>1)n.dir=l[(l.indexOf(n.dir)+1)%l.length];return l.length>1;}
export function newPiece(k){const n={k,x:0,y:0,w:TL,h:TL,dir:0};let b=null,bd=1e9;for(let v=-12;v<=12;v++)for(let u=-12;u<=12;u++){const d=Math.hypot(u,v);if(d<bd&&pieceOK(k,tileKey(P.x+u*TL,P.y+v*TL))){bd=d;b=[P.x+u*TL,P.y+v*TL];}}dragPiece(n,...(b||[P.x,P.y]));return n;}

// ---------- moving items, called from the simulation ----------
function enter(from,n,d){const h=gm.S.hat[n]?.t,e=gm.S.belts[n];return e!==undefined&&e!==(d+2)%4&&h!=='hout'&&(h!=='wpass'||e===d);}
const NEXT=new Map(); // tile -> its four neighbours; working these out each time is most of the cost
const step1=(k,d)=>{let n=NEXT.get(k);if(!n){if(NEXT.size>20000)NEXT.clear();NEXT.set(k,n=[0,1,2,3].map(q=>ahead(k,q)));}return n[d];};
// away from the game time passes in big steps: cut them up, so items still travel three tiles a second
export function beltStep(dt,digging,work=()=>1){const n=Math.ceil(dt*3-1e-6);if(n<2){moveItems(dt,digging,work);return;}for(let i=0;i<n;i++)if(!moveItems(dt/n,digging,work)&&!digging.length)break;}
// returns whether anything changed
function moveItems(dt,digging,work){const S=gm.S,{belts,bits,hat}=S;let busy=false;
for(const o of digging){if(o.buf)continue;o.t=(o.t||0)+dt*work(o);if(o.t>=6){o.t=0;dig(node(nodeUnder(o)));o.buf=1;}}
for(const o of S.objs)if(o.k==='miner'&&o.buf){const k=outlet(o);if(k){o.buf=0;bits[k]={k:'ice',p:0};busy=true;}}
const keys=Object.keys(bits),done=new Set();for(const k of keys){const b=bits[k];if(b.p<1){b.p=Math.min(1,b.p+dt*3+1e-9);busy=true;}}
// the tile in front goes first, so a full line moves as one and nothing moves twice
const go=k=>{if(done.has(k))return;done.add(k);const b=bits[k],d=belts[k];if(!b||b.p<1)return;const n=step1(k,d);
if(hat[k]?.t==='hin'){const o=portAt(n);if(o&&o.room(b.k)>0){o.put(b.k);delete bits[k];busy=true;}}
else if(belts[n]!==undefined){if(!enter(k,n,d))return;if(bits[n])go(n);if(!bits[n]){delete bits[k];bits[n]={k:b.k,p:0};done.add(n);busy=true;}}
else if(b.k==='ice'&&!inside(k)&&wallAhead(n)&&S.ice<64){delete bits[k];S.ice++;S.st.melt++;busy=true;}};
keys.forEach(go);
for(const k in hat){const h=hat[k];if(h.t!=='hout')continue;if(h.c>0){h.c=Math.max(0,h.c-dt);busy=true;}if(h.c>1e-9||bits[k])continue;const o=portAt(back(k,belts[k]))?.from,i=o&&Object.keys(o).find(q=>o[q]>=1);if(!i)continue;if(--o[i]<=0)delete o[i];bits[k]={k:i,p:0};h.c=HATCH_S;busy=true;}
return busy;}

// why a piece is waiting, for its menu
export function pieceState(k){const b=gm.S.bits[k],h=gm.S.hat[k]?.t,d=gm.S.belts[k],n=ahead(k,d);if(h==='hin'){const o=portAt(n);return!o?'Not touching a machine or chest':b&&b.p>=1&&o.room(b.k)<1?`${o.name} has no room for this`:'Into '+o.name;}
if(h==='hout'&&!b){const o=portAt(back(k,d));return!o?.from?'Not touching a machine or chest':'Waiting for '+o.name;}
if(!b||b.p<1)return b?'Moving':'Empty';if(gm.S.belts[n]===undefined)return wallAhead(n)?b.k==='ice'&&!inside(k)?'The melter is full':'Needs a wall pass':'The line ends here';return enter(k,n,d)?gm.S.bits[n]?'The line is full':'Moving':'The next piece points the wrong way';}

// ---------- drawing ----------
const TONE={hin:['#2f6b3d','#86cf62'],hout:['#a8571f','#ffb347'],wpass:['#5d6b9a','#c5cddb']};
export function drawPiece(t,x,y,d){const [a,b]=TONE[t];if(t==='wpass'){R(x-1,y-1,10,10,'#cbd3df');R(x,y,8,8,'#2d2a3d');}else{R(x,y,8,8,a);R(x+1,y+1,6,6,'#2d2a3d');const e=t==='hin'?d:(d+2)%4;R(x+(e===0?6:0),y+(e===1?6:0),e%2?8:2,e%2?2:8,b);}
const cx=x+4,cy=y+4;for(let i=0;i<3;i++){const u=1-i,w=1+i*2;if(d%2)R(cx-w/2,cy+(d===1?u:-u-1),w,1,b);else R(cx+(d===0?u:-u-1),cy-w/2,1,w,b);}}
export function drawBit(k,g){const b=gm.S.bits[k],r=tileRect(k),d=gm.S.belts[k],q=(gm.S.hat[k]?.t==='hin'?Math.min(b.p,.5):b.p)-.5;g.drawImage(spr(b.k),r.x+1+Math.round(DX[d]*q*8),r.y+Math.round(DY[d]*q*8),6,6);}
