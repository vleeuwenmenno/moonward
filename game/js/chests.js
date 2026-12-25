// Items are stored on each placed object, never in the shared base inventory.
import { gm } from './state.js';
export const capacities={chest:8,locker:16,vault:32,silo:64};
export const isChest=o=>!!o && Object.hasOwn(capacities,o.k);
export const currentChest=()=>gm.S.objs.find(o=>o.id===gm.chestId&&isChest(o));
export const chestBox={
 o:()=>currentChest()?.items||{}, get l(){return 'chestGrid'+gm.chestId;},
 w:()=>capacities[currentChest()?.k]>=32?8:4,
 n:()=>capacities[currentChest()?.k]||0,ok:()=>!!currentChest()
};
export function bindChest(o){
 gm.chestId=o.id; o.items??={};
 const el=document.getElementById('chestName');
 el.value=o.label||'';el.placeholder='Chest '+o.id;
}
export function paintChest(o,R){
 const {x,y,w,h,k}=o,tone={chest:'#edb565',locker:'#78cee0',vault:'#8eda8a',silo:'#b997f5'}[k];
 R(x,y,w,h,'#332e46');R(x+1,y+1,w-2,h-3,'#696583');R(x+2,y+2,w-4,h-5,'#46415e');
 R(x,y-3,w,5,'#38334e');R(x+1,y-2,w-2,3,tone);R(x+2,y-2,w-4,1,'#faf1dc');
 for(const a of [x+1,x+w-3])R(a,y+2,2,h-4,'#aaaac1');
 R(x+w/2-2,y+1,4,4,'#252038');R(x+w/2-1,y+2,2,2,'#efe8d0');
 R(x+4,y+h-4,w-8,1,Object.values(o.items||{}).some(Boolean)?tone:'#272038');
}
