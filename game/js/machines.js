// js/machines.js - independent production machines with their own inventories
import { gm } from './state.js';
import { BOX, GEAR, ITEMN, KEYS, MACH, MIXES, RECIPES, SEEDS_PER, STK, anyItem, elsewhere, fitN, fitsNow, known, lvl, seedOf, usedCells } from './data.js';
import { outFull } from './belts.js';
import { paintCompost } from './farm-art.js';
import { paintKitchen } from './kitchen-art.js';
import { paintSeedTable } from './seed-art.js';
import { machineDone, orderPrint, printDone, printStarted, wanted } from './mach-link.js';
export const XDEF={
 xfurnace:{base:'furnace',name:'Furnace',kw:1.5,t:16,need:1,get make(){return MACH.furnace.make},inOK:k=>['iron','copper','qsand','silicon'].includes(k)},
 // The same work on fuel mixture, see gas-furnace.js. fuel: units for one item, instead of kw. One unit costs .35 kWh to make (4 kWh for 12 units in the electrolyser and 2 kWh for 120 in the mixer), so an item costs .4375 kWh, about a tenth more than the .4 kWh of an electric furnace
 xgasfurnace:{base:'furnace',name:'Gas furnace',kw:0,fuel:1.25,t:4,need:1,get make(){return MACH.furnace.make},inOK:k=>XDEF.xfurnace.inOK(k),get mixes(){return MIXES}},
 xgrinder:{base:'grinder',name:'Grinder',kw:1.5,t:5,need:1,get make(){return MACH.grinder.make},inOK:k=>['quartz','titanium','uranium'].includes(k)},
 xpress:{base:'press',name:'Press',kw:4,t:10,need:1,get make(){return MACH.press.make},inOK:k=>k==='tipow'||k==='uenr'},
 xcentrifuge:{base:'centrifuge',name:'Centrifuge',kw:6,t:15,need:2,get make(){return MACH.centrifuge.make},inOK:k=>k==='upow'},
 xprinter:{base:'printer',name:'3D printer',kw:72,t:8,need:1,make:{},inOK:k=>anyItem(k)},
 xcompost:{base:'compost',name:'Compost bin',kw:1,t:10,need:2,pick:'crop',get make(){return Object.fromEntries(KEYS.map(k=>[k,'plantfood']))},takes:'the crop you choose, 2 at a time',inOK:k=>KEYS.includes(k)},
 xkitchen:{base:'kitchen',name:'Kitchen',kw:3,t:10,need:2,make:{strawberry:'jam',grapes:'juice',tomato:'sauce',wheat:'flour'},takes:'strawberries, grapes, tomatoes or wheat, 2 of one kind',inOK:k=>['strawberry','grapes','tomato','wheat'].includes(k)},
 xseed:{base:'seed',name:'Seed table',kw:1,t:8,need:1,get gives(){return SEEDS_PER},get make(){return Object.fromEntries(KEYS.map(k=>[k,seedOf(k)]))},takes:'any crop, one at a time',inOK:k=>KEYS.includes(k)}
};
// gives: how many products one piece of work makes, when that is not 1. They come out together, so a machine only finishes when there is room for all of them. Ask givesOf(XDEF, MACH or procOf() entry)
export const givesOf=d=>d.gives||1;
// pick: this machine only takes the material the player chose in it (o.pick), and nothing at all before that. The word says what there is to choose.
// mixes: this machine can also be set to a product of several ingredients. Without a choice (o.pick) it does the ordinary work.
// So ask makes(o), takes(o, k), usesOf(o, k), secsOf(o) and fuelOf(o) about a machine that stands somewhere, and make, inOK, need, t and fuel only about the kind.
// The keys of makes(o) name a piece of work: the material, or for a mix its product, as in {steel: 'steel'}. busyX(o), Keep making and Keep in stock use the same names
export const mixOf=o=>{const m=XDEF[o?.k]?.mixes;return m&&typeof o.pick==='string'&&Object.hasOwn(m,o.pick)?m[o.pick]:null;};
export const usesOf=(o,k)=>mixOf(o)?.cost||{[k]:XDEF[o.k].need||1};
export const secsOf=o=>mixOf(o)?.t||XDEF[o.k].t;
// fuel is burnt by the second, so a mix that takes twice as long takes twice as much
// lined: a gas furnace with a Furnace lining in it burns this part of the fuel
export const LINED=.9;
export const fuelOf=o=>XDEF[o.k].fuel*secsOf(o)/XDEF[o.k].t*(o.lined?LINED:1);
export const makes=o=>{const d=XDEF[o.k];if(mixOf(o))return {[o.pick]:o.pick};return !d.pick?d.make:o.pick&&d.make[o.pick]?{[o.pick]:d.make[o.pick]}:{};};
export const takes=(o,k)=>{const d=XDEF[o.k],m=mixOf(o);if(m)return Object.hasOwn(m.cost,k);return !!d.inOK(k)&&(!d.pick||o.pick===k);};
// what it waits for, in words
export function waitsFor(o){const d=XDEF[o.k],m=mixOf(o);if(m){const inv=o.inv||{},old=Object.keys(inv).find(k=>inv[k]>0&&!m.cost[k]);
 return old?`Take the ${ITEMN[old].toLowerCase()} out first`:'Waiting for '+Object.keys(m.cost).filter(k=>(inv[k]||0)<m.cost[k]).map(k=>countOf(k,m.cost[k]-(inv[k]||0))).join(' and ');}
 const half=!d.pick&&Object.keys(o.inv||{}).find(k=>o.inv[k]>0&&o.inv[k]<d.need&&d.make[k]);
 if(half)return `Waiting for ${d.need-o.inv[half]} more ${ITEMN[half].toLowerCase()}`;if(!d.pick)return 'Waiting for '+procOf(d.base).takes;if(!o.pick)return `Choose a ${d.pick} first`;
 const old=Object.keys(o.inv||{}).find(k=>o.inv[k]>0&&k!==o.pick);return old?`Take the ${ITEMN[old].toLowerCase()} out first`:`Waiting for ${ITEMN[o.pick].toLowerCase()}, ${d.need} at a time`;}
// '2 iron plates', '1 titanium'
const PLURAL=['ironbar','copperbar','wafer'];
export const countOf=(k,n)=>`${n} ${ITEMN[k].toLowerCase()}${n>1&&PLURAL.includes(k)?'s':''}`;
export const mixCost=m=>Object.keys(m.cost).map(k=>countOf(k,m.cost[k])).join(' and ');
// the fuel for one piece of a mix
export const mixFuel=k=>+fuelOf({k:'xgasfurnace',pick:k}).toFixed(3);
// a damaged save: a choice that this machine does not know is no choice, and only a gas furnace has a lining
export const cleanPicks=things=>{for(const o of things){if(o.lined!==undefined){if(o.lined&&XDEF[o.k]?.fuel)o.lined=1;else delete o.lined;}if(o.pick!==undefined&&isXMach(o)&&!mixOf(o)&&!(XDEF[o.k].pick&&typeof o.pick==='string'&&Object.hasOwn(XDEF[o.k].make,o.pick)))delete o.pick;}};
// runs on electricity. A gas furnace does not, so a blackout does not stop it
export const needsPower=o=>!XDEF[o?.k]?.fuel;
export const isXKey=k=>Object.hasOwn(XDEF,k),isXMach=o=>!!o&&isXKey(o.k),xBase=k=>XDEF[k]?.base;
// A processor turns one material into one product; its base name is 'furnace' for both the station and the loose xfurnace.
// MACH only holds the stations of the base, which have a place in ITEMS and boxes of their own in the save. A machine that is
// always loose stands in XDEF alone, as x + base, with its own make (material: product) and takes (words for the window).
// A gas furnace is a second machine for the same work, so it shares the base 'furnace': Keep in stock and data links count it as a furnace.
// Ask these two for anything about processors in general, and MACH only for the stations. A printer is no processor.
export const procOf=base=>MACH[base]||(base==='printer'?undefined:XDEF['x'+base]);
export const procs=()=>[...Object.keys(MACH),...Object.values(XDEF).map(d=>d.base).filter(b=>!MACH[b]&&procOf(b))];
const inKey=id=>'xmi'+id,outKey=id=>'xmo'+id;
// a grid of slots for one side of a machine: S[key] is the layout, which is kept in the machine itself
const layout=(key,o,target)=>{const d=Object.getOwnPropertyDescriptor(gm.S,key);if(!d||d.get)Object.defineProperty(gm.S,key,{get:()=>o[target]||(o[target]=[]),set:v=>{o[target]=v},configurable:true});};
const outBox=(key,o)=>({owner:o,o:()=>o.out,l:key,w:()=>4,n:()=>Math.max(8,Math.ceil(usedCells(o.out,'x')/4)*4),ok:()=>false});
// only the output slots, for something that has no input, such as the Automatic picker
export function bindOut(o){o.out??={};o.outList??=[];const key=outKey(o.id);if(BOX[key]?.owner===o&&Object.hasOwn(gm.S,key))return;layout(key,o,'outList');BOX[key]=outBox(key,o);}
// the crops on board of a Farm rover, in o.items. They can only be taken out
export function bindCargo(o){o.items??={};o.itemList??=[];const key=outKey(o.id);if(BOX[key]?.owner===o&&Object.hasOwn(gm.S,key))return;layout(key,o,'itemList');BOX[key]={owner:o,o:()=>o.items,l:key,w:()=>4,n:()=>8,ok:()=>false};}
// and only n input slots. ok: which items it takes
export function bindIn(o,ok,n=1){o.inv??={};o.inList??=[];const key=inKey(o.id);if(BOX[key]?.owner===o&&Object.hasOwn(gm.S,key))return;layout(key,o,'inList');BOX[key]={owner:o,o:()=>o.inv,l:key,w:()=>n,n:()=>n,ok};}
export function ensureX(o){if(!isXMach(o))return;
 o.inv??={};o.out??={};o.inList??=[];o.outList??=[];o.prog??=0;if(o.k==='xprinter'){o.job??=null;o.recipe??=null;}
 if(BOX[inKey(o.id)]?.owner===o&&Object.hasOwn(gm.S,inKey(o.id)))return;const def=XDEF[o.k],keys=[inKey(o.id),outKey(o.id)];
 for(const [key,target] of [[keys[0],'inList'],[keys[1],'outList']])layout(key,o,target);
 const inW=()=>o.k==='xprinter'?2:mixOf(o)?inN():1,kinds=()=>Object.keys(o.inv).filter(k=>o.inv[k]>0).length,inN=()=>o.k==='xprinter'?8:mixOf(o)?Math.max(Object.keys(mixOf(o).cost).length,kinds()):1;
 BOX[keys[0]]={owner:o,o:()=>o.inv,l:keys[0],w:inW,n:inN,ok:k=>takes(o,k),most:()=>mixOf(o)?64:Infinity};// most: one ingredient never takes the slot of another

 BOX[keys[1]]=outBox(keys[1],o);
}
export const ensureXMachines=()=>{for(const o of gm.S.objs||[])if(isXMach(o))ensureX(o);};
export const currentXM=()=>gm.S.objs.find(o=>o.id===gm.xmId&&isXMach(o));
export const xInputBox=o=>inKey(o.id),xOutputBox=o=>outKey(o.id);
export function busyX(o){ensureX(o);if(!isXMach(o))return false;if(o.k==='xprinter')return !!o.job;const def=XDEF[o.k],m=mixOf(o);if(m)return Object.keys(m.cost).every(k=>o.inv[k]>=m.cost[k])&&o.pick;return Object.keys(o.inv).find(k=>o.inv[k]>=(def.need||1)&&def.make[k]&&takes(o,k))||false;}
// the product comes out and the materials are gone, or false while there is no room for it
export function finishX(o,def,k){const made=makes(o)[k],n=givesOf(def),cost=usesOf(o,k);if(outFull(o.out,made,n))return false;o.prog=0;for(const i in cost){o.inv[i]-=cost[i];if(o.inv[i]<=0)delete o.inv[i];}o.out[made]=(o.out[made]||0)+n;machineDone('g'+o.id,k,made,n);return true;}
export function tickXMachines(dt){for(const o of gm.S.objs){if(!isXMach(o)||XDEF[o.k].fuel||!gm.LINK.has('g'+o.id)||gm.lampsOff)continue;ensureX(o);if(o.k==='xprinter'){if(o.job){const j=o.job;j.t-=dt;if(j.t<=0){const r=RECIPES.find(a=>a[0]===j.id);if(r){const made=r[0]==='beds'?'bed':r[0];if(outFull(o.out,made,STK[r[0]]||1)){j.t=0;continue;}o.out[made]=(o.out[made]||0)+(STK[r[0]]||1);if(GEAR[r[0]])gm.S.up[r[0]]=1;}printDone(o,j);j.done=(j.done||0)+1;if(j.done>=(j.n||1))o.job=null;else j.t+=XDEF.xprinter.t;}}}else{const def=XDEF[o.k],k=busyX(o);if(!k){if(!Object.values(o.inv).some(v=>v>0))o.prog=0;continue;}o.prog=Math.min(1,(o.prog||0)+dt/def.t);if(o.prog>=1)finishX(o,def,k);}}}
export const xRecipeFor=o=>printRecipe(o.recipe);
// what a printer may start now, or null. Every way to start a print asks here, also a recipe that was chosen earlier or comes from a save. A print that is paid for never does
export function printRecipe(id){if(!id)return null;const r=RECIPES.find(a=>a[0]===id);if(!r||!known(id)||!fitsNow(id))return null;const l=lvl(id);if(l>=r[3].length)return null;return {r,id,cost:r[3][l],l};}
export function startPrint(s,q,n=1,auto=false){if(s.job||!q||elsewhere(q.id,s))return false;
 const m=s.mat||s.inv,c=q.cost,max=Math.min(...Object.keys(c).map(k=>Math.floor((m[k]||0)/c[k])));if(max<1)return false;
 n=STK[q.id]?Math.max(1,Math.min(n,max)):1;
 for(const k in c){m[k]-=c[k]*n;if(!m[k]&&!s.mat)delete m[k];}
 if(q.id==='lab')gm.S.labWide=1; // only possible when there is no research station left, so this one is new and wide
 s.job={id:q.id,t:XDEF.xprinter.t,done:0,n};if(auto)s.job.auto=true;printStarted(s,q,n);return true;}
// pressing Print: with a data link, what the printer lacks may come from the storage
export const pressPrint=(s,q,n=1)=>!wanted(s)&&(orderPrint(s,q,n)||startPrint(s,q,n));
export function startXPrint(o){ensureX(o);return o.k==='xprinter'&&pressPrint(o,xRecipeFor(o));}
export function loopRecipe(id){return gm.S.tech.autop&&STK[id]?printRecipe(id):null;}
export function missingPrint(s,q){const m=s.mat||s.inv;for(const k in q.cost){const n=q.cost[k]-(m[k]||0);if(n>0)return {k,n};}}
export function readyLoop(s){if(!s.loop||s.job)return null;const q=loopRecipe(s.loop);
 return q&&!missingPrint(s,q)&&!outFull(s.out,q.id,STK[q.id])?q:null;}
export function xProgress(o){if(!isXMach(o))return 0;if(o.k==='xprinter'){const j=o.job;return j?((j.done||0)+(1-Math.max(0,Math.min(1,j.t/8))))/(j.n||1):1;}return Math.max(0,Math.min(1,o.prog||0));}
export function paintXMachine(o,R){const x=o.x,y=o.y,w=o.w,h=o.h,on=gm.LINK.has('g'+o.id),busy=!!busyX(o),run=on&&busy&&!gm.lampsOff,flick=Math.sin(gm.clock*13)>0,p=run?xProgress(o):0;
 R(x+1,y+h-1,w-2,2,'#1d183044');
 if(o.k==='xfurnace'){R(x+1,y+5,w-2,h-5,'#6d6886');R(x+2,y+4,w-4,h-5,'#5b5570');R(x+2,y+4,w-4,2,'#9aa1b8');R(x+4,y+7,w-8,5,'#241c2b');if(run){R(x+5,y+8,w-10,3,'#e2622f');R(x+6+(flick?1:0),y+8,2,3,'#ffc46b');}R(x+w-5,y+1,3,5,'#5b5570');R(x+w-4,y,1,2,'#c5cddb');R(x+3,y+11,2,1,'#2b273b');R(x+w-5,y+11,2,1,'#2b273b');R(x+2,y+3,2,2,run?'#8bd66f':on?'#ffc46b':'#ef6f5b');}
 else if(o.k==='xgrinder'){R(x+1,y+5,w-2,h-5,'#4b6c84');R(x+2,y+4,w-4,h-6,'#64839b');R(x,y,w,2,'#dfe7ec');R(x+w/2-3,y-2,6,4,'#9aa1b3');R(x+w/2-2,y-1,4,2,'#2e3a4c');const spin=run?Math.round(Math.sin(gm.clock*10+x)):0;R(x+3,y+7,w-6,4,'#a9b5c5');R(x+4+spin,y+8,3,2,'#465b72');R(x+w-7-spin,y+8,3,2,'#465b72');R(x+2,y+4,2,2,run?'#8bd66f':on?'#ffc46b':'#ef6f5b');}
 else if(o.k==='xpress'){R(x+1,y+4,w-2,h-4,'#6e6180');R(x+2,y+3,w-4,h-5,'#877a9a');R(x,y,w,3,'#c5bdd3');R(x+3,y+5,w-6,2,'#363043');R(x+w/2-2,y+4,4,run?5+(flick?1:0):4,'#b8bdd1');R(x+4,y+9,w-8,2,'#2f2940');R(x+2,y+2,2,2,run?'#8bd66f':on?'#ffc46b':'#ef6f5b');}
 else if(o.k==='xcentrifuge'){R(x+2,y+2,w-4,h-3,'#8f8ba5');R(x+3,y+1,w-6,h-4,'#b7b2ca');R(x+4,y+3,w-8,4,'#2d3654');const q=run?Math.sin(gm.clock*14+x):0;R(x+w/2-3+Math.round(q*2),y+4,3,2,'#8fdcf2');R(x+w/2+1-Math.round(q*2),y+4,2,2,'#ffe08a');R(x+2,y+9,w-4,3,'#5f5a75');R(x+2,y+2,2,2,run?'#8bd66f':on?'#ffc46b':'#ef6f5b');}
 else if(o.k==='xcompost')paintCompost(o,R,{active:run&&o.prog<1,blackout:gm.lampsOff,clock:gm.clock});
 else if(o.k==='xkitchen')paintKitchen(o,R,{active:run&&o.prog<1,blackout:gm.lampsOff,clock:gm.clock});
 else if(o.k==='xseed')paintSeedTable(o,R,{active:run&&o.prog<1,blackout:gm.lampsOff,clock:gm.clock});
 else {R(x+1,y+4,w-2,h-4,'#46507a');R(x+2,y+3,w-4,h-5,'#5d6b9a');R(x,y,w,3,'#d9e0ef');R(x+3,y+6,w-6,5,'#11182a');R(x+4,y+7,Math.max(1,Math.round((w-8)*p)),3,run?'#ffc46b':'#6bd38a');R(x+2,y+2,2,2,o.job&&!gm.lampsOff?'#ffc46b':on?'#8bd66f':'#ef6f5b');R(x+w-5,y-2,3,5,'#c5cddb');}
}
