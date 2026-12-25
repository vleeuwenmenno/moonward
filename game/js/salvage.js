// js/salvage.js - crates that hold refunds which do not fit in the backpack. Take only; an empty crate disappears.
import { gm } from './state.js';
import { over, rectDist } from './core.js';
import { P, path } from './sim.js';
import { beltsIn, inLock, indoors, rebuild, solidAt } from './world.js';

export const currentCrate=()=>gm.S.salv.find(c=>c.id===gm.crateId);

// nothing solid here, on the same side of the wall as where the parts came from
function free(r,inside){const cx=r.x+r.w/2,cy=r.y+r.h/2;return indoors(cx,cy)===inside&&!inLock(cx,cy)&&!beltsIn(r)&&!gm.S.salv.some(c=>over(r,c))&&[r.x,cx,r.x+r.w].every(x=>[r.y,cy,r.y+r.h].every(y=>!solidAt(x,y)));}

// can the player walk from here to a crate at r?
function walkTo(r){const l=path(P.x,P.y,r),[x,y]=l.length?l[l.length-1]:[P.x,P.y];return rectDist(r,x,y)<=20;}

// safe: only leave the crate where the player can get at it, else leave nothing and return null
export function dropCrate(items,x,y,safe){const l=Object.entries(items).filter(([,n])=>n>0);if(!l.length)return null;
const inside=indoors(x,y);if(safe)rebuild();let c=gm.S.salv.find(c=>Math.hypot(c.x+7-x,c.y+5-y)<50&&indoors(c.x+7,c.y+5)===inside&&(!safe||!beltsIn(c)&&walkTo(c)));
if(!c){rebuild();let found=false,tries=12;c={id:gm.S.nid,x:Math.round(x)-7,y:Math.round(y)-5,w:14,h:10,items:{}};for(let i=0;i<300;i++){const a=i*.8,d=i*.5,r={...c,x:Math.round(x+Math.cos(a)*d)-7,y:Math.round(y+Math.sin(a)*d)-5};if(free(r,inside)&&(!safe||walkTo(r))){c=r;found=true;break;}if(safe&&free(r,inside)&&!--tries)break;}if(safe&&!found)return null;gm.S.nid++;gm.S.salv.push(c);}
for(const [k,n] of l)c.items[k]=(c.items[k]||0)+n;return c;}

// true when the crate whose window is open has just been emptied
export function clearCrates(){const open=currentCrate(),gone=gm.S.salv.filter(c=>!Object.values(c.items).some(n=>n>0));if(!gone.length)return false;for(const c of gone)delete gm.S['salvGrid'+c.id];gm.S.salv=gm.S.salv.filter(c=>!gone.includes(c));return gone.includes(open);}

export function paintCrate(c,R){const {x,y,w,h}=c;R(x,y+h-1,w+1,2,'#4a354066');R(x,y,w,h,'#7a5030');R(x+1,y+1,w-2,h-3,'#b07a45');R(x+1,y+1,w-2,1,'#d9a968');R(x+1,y+4,w-2,2,'#ffc46b');for(let i=2;i<w-2;i+=4)R(x+i,y+4,2,2,'#2d2a3d');R(x+2,y-2,4,3,'#cbd3df');R(x+8,y-1,3,2,'#8993aa');}
