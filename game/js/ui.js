// js/ui.js - Little Moon Farm: windows, HUD, inventory, context menus and panels
import { gm } from './state.js';
import { $, BL, WW, clamp, hit, mini, over, rectDist, setHTML } from './core.js';
import { ALL, BOX, CATS, CROPS, CYCLE, DAY, FROM, FULL, FURNI, GEAR, GSLOT, INFO, INST, ITEMN, KEYS, LEAK, MACH, MCOL, O2KW, ORES, PACKS, PART, PRE, PW, RANGES, RECIPES, RGRP, SHOP, STEPS, STK, TAG, TECH, WHERE, WHY, airMax, bagCap, bagCells, bagN, beds, busyWith, canDoff, canPay, canPlace, capOf, cellOf, cellsOf, costOf, crateItems, daylight, dim, fitN, genOf, hasHangar, hasPrinter, have, hopCap, hopN, ic, inStore, keeps, kindOf, known, leftIn, live, lvl, maxN, o2Can, openTech, overlaps, owns, powerCap, recIcon, recState, recipeName, rtgNow, seedCost, spr, up, usedCells, waterCap, wornIn, jobP, jobLeft } from './data.js';
import { audio, sfx, vol } from './audio.js';
import {BX, BY, CABLE, GH, GW, ITEMS, PLOT, T, along, cableLen, cellX, cellY, floorOK, freeSpot, hereNet, inLock, inRoom, indoorB, indoors, isBelt, isRm, item, joined, mountOf, netInfo, nodeUnder, obj, owned, reachOK, rebuild, regrid, relayout, remap, rmAt, rmRect, seenAt, wallRect, landerHere, rocketDown, rocketRect, HULL} from './world.js';
import {isXMach,currentXM,xProgress,XDEF as XMETA,busyX,ensureX,startXPrint,xRecipeFor,xInputBox,xOutputBox} from './machines.js';
import { save } from './save.js';
import { CAT, FLY, P, PEDAL, V, addTask, airWhy, atBase, homeTime, look, lowAir, nodeLeft, pedalling, piped, pod, powerState, powerWatch, puff, rigText, rigsDigging, rocketBack, trouble } from './sim.js';
import { guide, helpPanel } from './guide.js';
import { ctxRect, endMove, itemKey, liftBelt, startLay, startMove } from './input.js';

export const say=t=>{gm.sayT=gm.clock;gm.sayTx=t;sfx('no');hud();};
// make the slot layout match what is really carried
export function tidy(b){if(BOX[b].v){if(gm.hand&&gm.hand.b===b){gm.hand.n=Math.min(gm.hand.n,BOX[b].o()[gm.hand.k]||0);if(gm.hand.n<1)gm.hand=null;}return[];}const B=BOX[b],o=B.o(),W0=B.w(),H0=B.n()/W0,held=k=>gm.hand&&gm.hand.b===b&&gm.hand.k===k?gm.hand.n:0;let l=(gm.S[B.l]||[]).filter(s=>s.n>0&&s.x+dim(s.k)[0]<=W0&&s.y+dim(s.k)[1]<=H0),full=false;for(const s of l)s.n=Math.min(s.n,maxN(s.k,b));
for(const k of ALL){let d=(o[k]||0)-held(k)-l.reduce((a,s)=>a+(s.k===k?s.n:0),0);
for(let i=l.length-1;i>=0&&d<0;i--)if(l[i].k===k){const m=Math.min(l[i].n,-d);l[i].n-=m;d+=m;}if(d<0&&held(k)){gm.hand.n+=d;if(gm.hand.n<1)gm.hand=null;}l=l.filter(s=>s.n>0);
for(const s of l)if(s.k===k&&d>0){const m=Math.min(d,maxN(k,b)-s.n);s.n+=m;d-=m;}
while(d>0){const p=freeSpot(l,k,W0,H0);if(!p){full=true;break;}const n=Math.min(d,maxN(k,b));l.push({k,n,x:p[0],y:p[1]});d-=n;}}
if(full){l=[];if(gm.hand&&gm.hand.b===b)gm.hand=null;for(const k of [...ALL].sort((a,c)=>cellsOf(c)-cellsOf(a))){let d=o[k]||0;while(d>0){const p=freeSpot(l,k,W0,H0);if(!p)break;const n=Math.min(d,maxN(k,b));l.push({k,n,x:p[0],y:p[1]});d-=n;}}}
return gm.S[B.l]=l;}

// move the count of an item from one container to another
export function xfer(a,b,k,n){if(a===b||n<1)return;const A=BOX[a].o(),B=BOX[b].o();A[k]-=n;B[k]=(B[k]||0)+n;if(b==='melt')gm.S.st.melt+=n;if(b==='hold'){gm.S.pad+=n*CROPS[k].sell;gm.S.st.sold+=n;}if(a==='hold'){gm.S.pad-=n*CROPS[k].sell;gm.S.st.sold-=n;if(!gm.S.pad&&!gm.S.buy)gm.S.go=0;}}

// a held item still counts as part of the container it came from, until it is put down
// the base storage has no fixed slots: one per kind, with the total
export function clickStore(b,k,half){if(!gm.hand){const n=Math.min(BOX[b].o()[k]||0,maxN(k,'bag'));if(!k||n<1)return;gm.hand={k,n:half?Math.ceil(n/2):n,b};}
else if(gm.hand.b===b)gm.hand=null;else if(!BOX[b].ok(gm.hand.k)){sfx('no');return;}else if(gm.hand.b==='gear'&&!canDoff(gm.hand.k,b)){say(FULL);return;}
else{const n=half?1:gm.hand.n;xfer(gm.hand.b,b,gm.hand.k,n);gm.hand.n-=n;if(gm.hand.n<1)gm.hand=null;}sfx('tap');save();hud();}

// put gear on, swapping what was there; false when the smaller backpack would overflow
export function wear(k,src){const old=wornIn(GEAR[k])||null;xfer(src,'gear',k,1);if(old)xfer('gear',src,old,1);if(bagCells()>bagCap()){if(old)xfer(src,'gear',old,1);xfer('gear',src,k,1);return false;}return old;}


export function clickGear(z){if(!gm.hand){const k=wornIn(z);if(!k)return;gm.hand={k,n:1,b:'gear'};}
else if(GEAR[gm.hand.k]!==z){sfx('no');return;}else if(gm.hand.b==='gear')gm.hand=null;
else{const src=gm.hand.b,old=wear(gm.hand.k,src);if(old===false){say(FULL);return;}gm.hand=old?{k:old,n:1,b:src}:null;sfx('zip');}
sfx('tap');save();hud();}

export function clickCell(b,x,y,half){const had=!!gm.hand;if(had)tidy(gm.hand.b);if(BOX[b].v){if(had&&!gm.hand)hud();else if(BOX[b].g)clickGear(x);else clickStore(b,x,half);return;}const B=BOX[b],l=tidy(b),W0=B.w(),H0=B.n()/W0;if(had&&!gm.hand){hud();return;}
if(!gm.hand){const s=overlaps(l,x,y,1,1)[0];if(!s)return;const n=half?Math.ceil(s.n/2):s.n;gm.hand={k:s.k,n,b};s.n-=n;}
else{const [w,h]=dim(gm.hand.k),src=gm.hand.b,X=clamp(x,0,W0-w),Y=clamp(y,0,H0-h),on=overlaps(l,X,Y,w,h),s=on[0];if(!B.ok(gm.hand.k)){sfx('no');return;}if(src==='gear'&&!canDoff(gm.hand.k,b)){say(FULL);return;}
if(!s){const n=Math.min(half?1:gm.hand.n,maxN(gm.hand.k,b));l.push({k:gm.hand.k,n,x:X,y:Y});xfer(src,b,gm.hand.k,n);gm.hand.n-=n;}
else if(on.length===1&&s.k===gm.hand.k&&s.n<maxN(s.k,b)){const n=Math.min(half?1:gm.hand.n,maxN(s.k,b)-s.n);s.n+=n;xfer(src,b,gm.hand.k,n);gm.hand.n-=n;}
else if(on.length===1&&!half&&s.k!==gm.hand.k&&canSwap(src,b,s)){l.splice(l.indexOf(s),1);l.push({k:gm.hand.k,n:gm.hand.n,x:X,y:Y});xfer(src,b,gm.hand.k,gm.hand.n);xfer(b,src,s.k,s.n);gm.hand={k:s.k,n:s.n,b:src};}
else{sfx('no');return;}
if(gm.hand.n<1)gm.hand=null;}
gm.S[B.l]=l.filter(s=>s.n>0);sfx('tap');save();hud();}

export function canSwap(src,b,s){if(gm.hand.n>maxN(gm.hand.k,b))return false;if(src===b)return true;if(BOX[src].g||!BOX[src].ok(s.k))return false;if(BOX[src].v)return true;const A=BOX[src],o={...A.o()};if(!A.ok(s.k))return false;o[gm.hand.k]-=gm.hand.n;o[s.k]=(o[s.k]||0)+s.n;return usedCells(o,src)<=A.n();}

// shift-click: send a whole stack across
export function sendCell(b,x,y,to){
if(b==='gear'){const k=wornIn(x);if(!k)return;if(!canDoff(k,to)){say(FULL);return;}if(fitN(k,to)<1){say('No room in your backpack');return;}xfer('gear',to,k,1);sfx('zip');save();hud();return;}
if(to==='gear'){const s=overlaps(tidy(b),x,y,1,1)[0];if(!s)return;if(!GEAR[s.k]){sfx('no');return;}if(wear(s.k,b)===false){say(FULL);return;}sfx('zip');save();hud();return;}
if(BOX[b].v){const n=x?Math.min(BOX[b].o()[x]||0,maxN(x,'bag'),fitN(x,to)):0;if(n<1){sfx('no');return;}xfer(b,to,x,n);sfx('drop');save();hud();return;}const s=overlaps(tidy(b),x,y,1,1)[0];if(!s)return;const n=BOX[to].ok(s.k)?Math.min(s.n,fitN(s.k,to)):0;if(n<1){sfx('no');return;}s.n-=n;xfer(b,to,s.k,n);sfx('drop');save();hud();}


// into the backpack, and whatever does not fit goes to the printer
export function give(k,n){const m=Math.min(n,fitN(k));if(m>0)gm.S.bag[k]=(gm.S.bag[k]||0)+m;if(n>m)gm.S.mat[k]=(gm.S.mat[k]||0)+n-m;}


export const boxGrid=b=>{const l=tidy(b),B=BOX[b],W0=B.w(),H0=B.n()/W0;let h='';for(let y=0;y<H0;y++)for(let x=0;x<W0;x++)h+=`<button class="slot" style="grid-area:${y+1}/${x+1}" data-cell="${b},${x},${y}" aria-label="Slot"></button>`;
for(const s of l){const [w,q]=dim(s.k),tip=ITEMN[s.k]+(s.n>1?` x${s.n}`:'');h+=`<button class="slot it" style="grid-area:${s.y+1}/${s.x+1}/span ${q}/span ${w}" data-cell="${b},${s.x},${s.y}" aria-label="${tip}">${ic(s.k)}${s.n>1?`<b>${s.n}</b>`:''}</button>`;}
return`<div class="inv" data-box="${b}" style="grid-template-columns:repeat(${W0},minmax(0,52px))">${h}</div>`;};

export function takeOut(){let n=0;for(const k of ALL){const m=Math.min(gm.S.out[k]||0,fitN(k));if(m>0){xfer('out','bag',k,m);n+=m;}}return n;}

export function gearGrid(){return`<div class="inv" data-box="gear" style="grid-template-columns:repeat(4,minmax(0,52px))">${Object.keys(GSLOT).map(z=>{const w=wornIn(z),k=w&&leftIn('gear',w)>0?w:null,[name,ghost]=GSLOT[z],tip=k?ITEMN[k]+', in use':name+' slot, empty';return`<button class="slot ${k?'':'ghost'}" data-cell="gear,${z},0" aria-label="${tip}">${ic(k||ghost)}</button>`;}).join('')}</div>`;}

export function storeGrid(cols,rows,q='',cat='all'){const l=ALL.filter(k=>inStore(k)>0&&CATS[cat][1](k)&&ITEMN[k].toLowerCase().includes(q)),n=Math.max(cols*rows,Math.ceil(l.length/cols)*cols);let h='';
for(let i=0;i<n;i++){const k=l[i];h+=k?`<button class="slot" data-cell="stock,${k},0" aria-label="${ITEMN[k]} x${inStore(k)}">${ic(k)}<b>${inStore(k)}</b></button>`:'<button class="slot" data-cell="stock,,0" aria-label="Empty slot"></button>';}
return`<div class="inv" data-box="stock" style="grid-template-columns:repeat(${cols},minmax(0,52px))">${h}</div>${l.length||(!q&&cat==='all')?'':'<p><small>Nothing in storage matches.</small></p>'}`;}

export function meltPanel(){const full=gm.S.water+2>waterCap(),run=gm.S.ice>0&&!full&&live('melt')&&!gm.lampsOff,why=!gm.S.sw.melt?'Switched off':!piped('melt','wtank')?'No pipe to the water tank':!gm.S.ice?'Waiting for ice':full?'The water tank is full':!live('melt')?'Waiting for the sun':gm.lampsOff?'No power':`Melting, 2 water in ${Math.max(1,Math.ceil((1-gm.S.melt)*4))}s`;
setHTML($('meltstat'),`<p>${why}</p><div class="wide">${mini(gm.S.ice?gm.S.melt:0,run?'#8fdcf2':'#6d6886')}</div><p>${ic('water')} ${Math.floor(gm.S.water)}/${waterCap()} water, ${ic('power')} ${run?6:0} kW</p>`);
setHTML($('meltinv'),`<div class="pair"><div>${cap('Ice')}${boxGrid('melt')}</div><div>${cap(`Backpack ${bagCells()}/${bagCap()}`,gm.S.bag.ice?'iceall':'','Add all ice')}${boxGrid('bag')}</div></div>${handBar(HINT)}`);
setHTML($('meltsw'),`${cap('Power')}<div class="seg">${[[0,'Off'],[1,'On'],[2,'Sun only']].map(([v,t])=>`<button class="${gm.S.sw.melt===v?'on':''}" data-x="meltsw:${v}" aria-pressed="${gm.S.sw.melt===v}">${t}</button>`).join('')}</div>`);}

export function storePanel(){const q=$('storeq').value.trim().toLowerCase();
setHTML($('storeinfo'),`<div class="cats">${Object.keys(CATS).map(c=>`<button class="${c===gm.storeCat?'on':''}" data-x="cat:${c}">${CATS[c][0]}</button>`).join('')}</div>${storeGrid(8,3,q,gm.storeCat)}${cap(`Backpack ${bagCells()}/${bagCap()}`,bagN()?'stowall':'','Store all')}${boxGrid('bag')}${handBar(HINT)}`);}

export function handBar(hint){if(gm.touchy&&hint===HINT)hint='Drag items across, or tap one and then a slot.';const k=gm.hand&&gm.hand.k,mine=k&&gm.hand.b==='bag';return`<div class="act">${gm.clock-gm.sayT<4?`<span>${gm.sayTx}</span>`:''}${k?`<span>${ITEMN[k]}${gm.hand.n>1?` x${gm.hand.n}`:''}</span>${mine&&canPlace(k)?`<button data-place="${k}">${INST.includes(k)?'Install':'Place'}</button>`:''}${mine&&k==='pipe'?'<button data-pipe>Connect</button>':''}${mine&&k==='belt'?'<button data-belt>Lay it</button>':''}${mine&&k==='cable'?`<button data-wire ${gm.S.objs.length?'':'disabled'}>Connect</button>`:''}${gm.hand.n>1?'<button data-x="half">Put half back</button>':''}${mine&&GEAR[k]&&$('inv').classList.contains('on')?'<button data-x="wear">Put on</button>':''}${mine&&!keeps(k)?'<button data-x="trash">Throw away</button>':''}`:`<small>${hint}</small>`}</div>`;}

export function invPanel(){setHTML($('invinfo'),cap('Upgrades')+gearGrid()+cap(`Items ${bagCells()}/${bagCap()}`)+boxGrid('bag')+handBar('Drag items where you want them, drop a part on the map to build it, or put gear in an upgrade slot.'));}

export function showHand(){const el=$('hand');el.style.display=gm.hand?'block':'none';if(!gm.hand)return;const [w,h]=dim(gm.hand.k);setHTML(el,`<img alt="" src="${spr(gm.hand.k).toDataURL()}" style="width:${w*44}px;height:${h*44}px">${gm.hand.n>1?`<b>${gm.hand.n}</b>`:''}`);}

// a backpack filled under the old stack size: the surplus goes to the base storage
export function trimBag(){while(bagCells()>bagCap()){const k=ALL.filter(k=>k!=='printer'&&gm.S.bag[k]>0).sort((a,b)=>gm.S.bag[b]-gm.S.bag[a])[0];if(!k)break;gm.S.bag[k]--;gm.S.mat[k]=(gm.S.mat[k]||0)+1;}}

export function float(txt,x,y,col){const d=document.createElement('div');d.className='float';d.textContent=txt;d.style.left=clamp((x-gm.camX)/gm.VW*100,$('wrap').clientWidth<600?22:8,$('wrap').clientWidth<600?78:92)+'%';d.style.top=(y-gm.camY)/gm.VH*100+'%';if(col)d.style.color=col;$('wrap').append(d);setTimeout(()=>d.remove(),1450);}

export function no(txt){float(txt,P.x,P.y-20,'#ffc2b0');sfx('no');}


export const line=(k,sub,btn)=>`<div class="item">${ic(k)}<div>${ITEMN[k]}<small>${sub}</small></div>${btn}</div>`;

export function techPanel(){const icon=i=>ic(i==='beds'?'bed':i==='brush'?'gear':i==='screens'?'wstore':i==='beacon'?'beacon':i),stock=k=>(gm.S.mat[k]||0)+(gm.S.bag[k]||0);
let h=`<p>${PACKS.filter(known).map(k=>`${ic(k)} ${stock(k)} ${ITEMN[k].toLowerCase()}`).join(' &nbsp; ')}</p><p><small>${gm.S.res?`Studying ${recipeName(gm.S.res.id).toLowerCase()}: ${gm.lampsOff?'waiting for power':Math.ceil(gm.S.res.t)+'s left'}`:'Print science packs at the 3D printer, then pick a project. Packs are taken from your backpack and base storage.'}</small></p>`;
for(const b of ['Farming','Industry','Power','Logistics','Base'])h+=`<h3>${b}</h3><div class="branch">`+Object.keys(TECH).filter(i=>TECH[i][0]===b).map(i=>{const [,,,need,d,name]=TECH[i],done=gm.S.tech[i],busy=gm.S.res&&gm.S.res.id===i,open=openTech(i),c=costOf(i),ok=Object.keys(c).every(k=>stock(k)>=c[k]);
return`<button class="tnode ${done?'done':busy?'busy':''}" data-x="res:${i}" ${done||gm.S.res||!open||!ok?'disabled':''}>${icon(i)}<span>${name}</span><small>${d}</small><em>${done?'Known':busy?Math.ceil(gm.S.res.t)+'s':open?Object.keys(c).map(k=>ic(k)+c[k]).join(' '):'Needs '+need.filter(k=>!gm.S.tech[k]).map(recipeName).join(', ').toLowerCase()}</em></button>`;}).join('')+'</div>';
setHTML($('techinfo'),h+'<p><small>Research needs power.</small></p>');}

export const cap=(t,x,label)=>`<div class="cap"><span>${t}</span>${x?`<button data-x="${x}">${label}</button>`:''}</div>`;

export const HINT='Drag items across. Shift-click sends a whole stack, right-click takes half.';

// recycling the first rocket: your base must stand on its own, and its cargo hold must be empty
export function landerWhy(){if(!landerHere())return 'The lander is already gone.';
if(!gm.S.rooms.length||gm.S.lockOff)return 'Build a base with an airlock first.';if(gm.S.air<.5)return 'Fill your base with air first.';
if(P.in==='ship')return 'Step out of the rocket first.';if(Object.values(gm.S.hold||{}).some(v=>v>0))return 'Empty the cargo hold first.';return '';}
export function recycleLander(){if(!landerHere())return;const w=landerWhy();if(w){no(w);return;}
if(P.in==='ship')P.in=null;panel(null);hideCtx();
const c={ironbar:6,wafer:2,copperbar:2,talloy:2};for(const k in c)gm.S.mat[k]=(gm.S.mat[k]||0)+c[k];
gm.S.rocket='gone';gm.S.rkt=0;if(up('pad')){gm.S.rocket='order';gm.S.rkt=10;}
const nw=gm.S.wires.length;gm.S.wires=gm.S.wires.filter(w=>w[0]!=='base'&&w[1]!=='base');if(nw>gm.S.wires.length)gm.S.mat.cable=(gm.S.mat.cable||0)+(nw-gm.S.wires.length);
relayout();sfx('drop');puff(108,186,'#d9d3e6',26,-16);float(gm.S.rocket==='order'?'Lander recycled. A rocket is on its way!':'Lander recycled. Build a landing pad to call a rocket',108,150,'#c9f29b');save();hud();}
export function podWhy(){return!gm.S.rooms.length||gm.S.lockOff?'Build a base with an airlock first.':gm.S.air<.5?'Fill your base with air first.':!up('printer')?'Set up the 3D printer in your base first.':!up('furnace')?'Set up a furnace in your base first.':!owned('store')?'Set up a storage terminal in your base first.':'';}

export function podPanel(){const w=podWhy(),b=(k,i,t)=>`<button class="tool" data-x="pod:${k}">${ic(i)}<span>${t}</span></button>`,job=gm.S.job?`Printing${(gm.S.job.n||1)>1?' '+(gm.S.job.done+1)+' of '+gm.S.job.n:''}, ${Math.ceil(gm.S.job.t)}s left. `:'',f=busyWith('furnace')?'Furnace running. ':'';
setHTML($('podinfo'),`<p>Your suit refills while you are inside. Stored: ${Math.floor(gm.S.power)}/${powerCap()} kWh.${gm.lampsOff?' No power for the machines.':''}</p><p><small>${job}${f}${job||f?'':'The machines are idle.'}</small></p><div class="podb">${b('store','store','Storage')}${b('craft','printer','3D printer')}${b('furnace','furnace','Furnace')}</div><h3>Recycle</h3><p><small>${w||'Your base can stand on its own. You get back 8 iron plates, 4 copper ingots, 4 wafers and its cables. Connect your panels to the base afterwards.'}</small></p><button class="go" data-x="pod:recycle" ${w?'disabled':''}>Recycle the shelter</button>`);}

export function recycle(){const o=pod(),w=podWhy();if(!o)return;if(w){no(w);return;}const n=gm.S.wires.length;P.in=null;panel(null);regrid(()=>{gm.S.objs=gm.S.objs.filter(b=>b!==o);});const c={ironbar:8,copperbar:4,wafer:4,cable:n-gm.S.wires.length};for(const k in c)gm.S.mat[k]=(gm.S.mat[k]||0)+c[k];relayout();sfx('drop');puff(o.x+22,o.y+14,'#e8dcc8',24,-20);float('Shelter recycled. The parts are in your storage',o.x+22,o.y-10,'#c9f29b');save();hud();}

export function rocketPanel(){const idle=gm.RK.s==='idle',crops=KEYS.some(k=>gm.S.bag[k]);
setHTML($('rocketinfo'),`${cap(idle?gm.S.go?'Launching!':'Aboard the rocket':`Back in ${backIn()}, crates wait on the pad`)}${idle?'':backBar()}${boxGrid('hold')}${cap(`Backpack ${bagCells()}/${bagCap()}`,crops?'loadall':'','Load all')}${boxGrid('bag')}${handBar(HINT)}
<div class="foot"><div>${ic('coin')} ${gm.S.pad}<small>when it returns${gm.S.buy?', with your order':''}</small></div><button class="launch" data-x="go" ${!gm.S.pad||!idle||gm.S.go?'disabled':''}>LAUNCH</button></div>${up('rover')?`<div class="item"><div>Launch by itself<small>When the rover delivers crops</small></div><button data-x="auto">${gm.S.auto?'On':'Off'}</button></div>`:''}`);}

import {isChest,currentChest,capacities} from './chests.js';
function chestPanel(){const o=currentChest();if(!o)return;
 setHTML($('chestinfo'),`${cap(ITEMN[o.k]+' · '+usedCells(o.items,'chest')+'/'+capacities[o.k])}${boxGrid('chest')}${cap('Backpack '+bagCells()+'/'+bagCap())}${boxGrid('bag')}${handBar(HINT)}`);
}
export function hopperPanel(){setHTML($('hopperinfo'),`${cap(`Hopper ${hopN()}/${hopCap()}`,hopN()?'takeall':'','Take all')}${boxGrid('hop')}${cap(`Backpack ${bagCells()}/${bagCap()}`,bagN()?'putall':'','Put all in')}${boxGrid('bag')}${handBar(HINT)}`);}

export function doX(v,all){const [a,k]=v.split(':'),move=(from,to,n)=>{if(n<1){sfx('no');return 0;}from[k]-=n;to[k]=(to[k]||0)+n;sfx('drop');return n;};
const many=all===true?999:all||1;
if(a==='wear'){if(gm.hand&&GEAR[gm.hand.k]&&gm.hand.b==='bag'){clickGear(GEAR[gm.hand.k]);gm.hand=null;hud();}return;}
if(a==='takeout'){if(takeOut())sfx('drop');else say('No room in your backpack');save();hud();return;}
if(a==='stash'||a==='stashall'){for(const i of a==='stash'?[k]:ALL){const n=gm.S.out[i]||0;if(n>0){xfer('out','stock',i,n);sfx('drop');}}save();hud();return;}
if(a==='gotit'){gm.S.les[k]=1;sfx('tap');save();hud();return;}
if(a==='gopen'){gm.gopen=gm.gopen===k?null:k;sfx('tap');hud();return;}
if(a==='gskip'){gm.S.mi++;sfx('tap');save();hud();return;}
if(a==='ghide'){gm.S.gh=+k;sfx('tap');if(gm.S.gh)float('Missions are in the handbook, the ? button',gm.camX+gm.VW/2,gm.camY+60,'#ffe08a');save();hud();return;}
if(a==='pod'){if(k==='out'){P.in=null;panel(null);sfx('door');save();return;}if(k==='furnace'){gm.xmId=null;gm.curM='furnace';panel('machine');}else if(k==='recycle')recycle();else panel(k);sfx('switch');return;}
if(a==='meltsw'){gm.S.sw.melt=+k;sfx('switch');save();hud();return;}
if(a==='iceall'){const n=Math.min(gm.S.bag.ice||0,fitN('ice','melt'));if(n>0){xfer('bag','melt','ice',n);sfx('drop');}else sfx('no');save();hud();return;}
if(a==='collect'){const n=Math.min(gm.S.out[k]||0,fitN(k));if(n>0){xfer('out','bag',k,n);sfx('drop');}else no('No room in your backpack');save();hud();return;}
if(a==='feed'){const M=MACH[gm.curM];for(const i in gm.S.bag){const n=BOX[M.box].ok(i)?Math.min(gm.S.bag[i],fitN(i,M.box)):0;if(n>0){xfer('bag',M.box,i,n);sfx('drop');}}save();hud();return;}
if(a==='mbag'||a==='mstore'){const o=gm.S[MACH[gm.curM].out];let got=0;for(const i in o){const n=a==='mstore'?o[i]:Math.min(o[i],fitN(i));if(n>0){o[i]-=n;const to=a==='mstore'?gm.S.mat:gm.S.bag;to[i]=(to[i]||0)+n;got+=n;}}if(got)sfx('drop');else say('No room in your backpack');save();hud();return;}
if(a==='bar'){gm.S.setbar=clamp(Math.round((gm.S.setbar+.1*k)*10)/10,.5,1.2);sfx('switch');save();hud();return;}
if(a==='range'){gm.S.rng=+k;sfx('tap');save();hud();return;}
if(a==='pick'){gm.selR=k;gm.craftN=1;sfx('tap');hud();return;}
if(a==='qty'){gm.craftN=k==='max'?9999:Math.max(1,(gm.craftN||1)+(+k));sfx('tap');hud();return;}
if(a==='xrecipe'){const o=currentXM();if(o){o.recipe=k;sfx('tap');save();hud();}return;}
if(a==='xprint'){const o=currentXM();if(o){if(startXPrint(o)){sfx('switch');save();hud();}else sfx('no');}return;}
if(a==='xfeed'){const o=currentXM();if(!o)return;const b=xInputBox(o);for(const i in gm.S.bag){const n=BOX[b].ok(i)?Math.min(gm.S.bag[i]||0,fitN(i,b)):0;if(n>0){xfer('bag',b,i,n);sfx('drop');}}save();hud();return;}
if(a==='xoutbag'){const o=currentXM();if(!o)return;const b=xOutputBox(o);let n=0;for(const i in o.out){const m=Math.min(o.out[i]||0,fitN(i));if(m>0){xfer(b,'bag',i,m);n+=m;}}if(!n)say('No room in your backpack');sfx('drop');save();hud();return;}
if(a==='cat'){gm.storeCat=k;sfx('tap');hud();return;}
if(a==='grab')move(gm.S.mat,gm.S.bag,Math.min(many,gm.S.mat[k]||0,fitN(k)));
if(a==='stow')move(gm.S.bag,gm.S.mat,Math.min(many,gm.S.bag[k]||0));
if(a==='half'&&gm.hand){gm.hand.n=Math.ceil(gm.hand.n/2);sfx('tap');}
if(a==='trash'&&gm.hand&&gm.hand.b==='bag'&&!keeps(gm.hand.k)){gm.S.bag[gm.hand.k]-=gm.hand.n;gm.hand=null;sfx('drop');}
const every={loadall:['load',KEYS,gm.S.bag],putall:['put',ALL,gm.S.bag],takeall:['take',ALL,gm.S.hop],stowall:['stow',ALL,gm.S.bag]}[a];
if(every){const [w,ks,o]=every;for(const c of ks)if(o[c]&&(w==='load'||w==='stow'||(w==='put'?fitN(c,'hop'):fitN(c))>0))doX(w+':'+c,true);return;}
if(a==='load'){xfer('bag','hold',k,Math.min(many,gm.S.bag[k]||0));sfx('drop');}
if(a==='back'){xfer('hold','bag',k,Math.min(many,gm.S.hold[k]||0,fitN(k)));sfx('drop');}
if(a==='put')move(gm.S.bag,gm.S.hop,Math.min(many,gm.S.bag[k]||0,fitN(k,'hop')));
if(a==='take')move(gm.S.hop,gm.S.bag,Math.min(many,gm.S.hop[k]||0,fitN(k)));
if(a==='go'&&gm.S.pad&&gm.RK.s==='idle'){gm.S.go=1;sfx('helmet');panel(null);}
if(a==='auto'){gm.S.auto=gm.S.auto?0:1;sfx('switch');}
if(a==='res'){const t=TECH[k];if(t&&!gm.S.res&&!gm.S.tech[k]&&openTech(k)){const c=costOf(k),have2=i=>(gm.S.mat[i]||0)+(gm.S.bag[i]||0);if(Object.keys(c).every(i=>have2(i)>=c[i])){for(const i in c){const n=Math.min(c[i],gm.S.bag[i]||0);if(n)gm.S.bag[i]-=n;gm.S.mat[i]=(gm.S.mat[i]||0)-(c[i]-n);}gm.S.res={id:k,t:Object.values(c).reduce((x,y)=>x+y,0)*4};sfx('switch');}}}
save();hud();}

// raw ore behind a cost; with stock set, only what is still to be gathered
export function rawOf(cost,stock){const o={};for(const k in cost){let n=cost[k];if(stock)n-=gm.S.mat[k]||0;if(n<=0)continue;let f=FROM[k]&&FROM[k][2]||1;if(stock&&PRE[k]){for(const p of PRE[k]){if(p==='upow'){n=n*2-have(p);f=1;}else n-=have(p);}}const q=FROM[k]?FROM[k][0]:k;o[q]=(o[q]||0)+Math.max(0,n*f);}
if(stock)for(const q in o){o[q]-=have(q);if(o[q]<=0)delete o[q];}return o;}

export function craftPanel(){if(!$('clist'))$('cinfo').innerHTML='<div id="ctop"></div><div class="craft"><div id="clist"></div><div id="cdet"></div></div>';
const list=RECIPES.filter(r=>known(r[0])&&(r[0]!=='hop2'||up('cargo'))),by=id=>list.find(r=>r[0]===id);
if(!by(gm.selR))gm.selR=(gm.S.job&&gm.S.job.id)||(list.find(r=>recState(r)[0]==='ok')||list[0])[0];
const fin=ALL.filter(k=>gm.S.out[k]>0);
setHTML($('ctop'),`<div class="pair"><div>${cap('Finished prints')}${boxGrid('out')}</div><button class="sink" data-tostore title="Move to base storage" aria-label="Move to base storage">${ic('store')}<span>Base storage</span></button><div>${cap(`Backpack ${bagCells()}/${bagCap()}`)}${boxGrid('bag')}</div></div>`);
const el=$('clist'),top=el.scrollTop;
setHTML(el,RGRP.map(([t,ids])=>{const l=ids.map(by).filter(Boolean);return l.length?`<h4>${t}</h4>`+l.map(r=>{const [k,txt]=recState(r);return`<button class="rec ${r[0]===gm.selR?'on':''} ${k}" data-x="pick:${r[0]}" aria-pressed="${r[0]===gm.selR}">${recIcon(r[0])}<span>${r[1]}</span><em>${txt}</em></button>`;}).join(''):'';}).join(''));el.scrollTop=top;
const r=by(gm.selR),[id,n,d,c]=r,l=lvl(id),max=l>=c.length,busy=gm.S.job&&gm.S.job.id===id,cost=max?{}:c[l],total=rawOf(cost),miss=rawOf(cost,true),own=gm.S.mat[id]||0;
const chips=o=>`<div class="cost">${Object.keys(o).map(k=>`<span>${ic(k)}${o[k]} ${ITEMN[k]}</span>`).join('')}</div>`;
const rows=Object.keys(cost).map(k=>{const h=gm.S.mat[k]||0,ok=h>=cost[k],how=FROM[k]?FROM[k][1]:WHERE[k];return`<div class="need ${ok?'ok':'no'}">${ic(k)}<div>${ITEMN[k]}<small>${how}</small></div><b>${h}/${cost[k]}</b></div>`;}).join('');
const secs={};for(const k in cost)for(const m in STEPS[k]||{})secs[m]=(secs[m]||0)+STEPS[k][m]*cost[k];const time=Object.keys(secs).map(m=>`${ITEMN[m].toLowerCase()} ${secs[m]}s`).join(', ');
const can=max||!cost||!Object.keys(cost).length?0:Math.min(...Object.keys(cost).map(k=>Math.floor((gm.S.mat[k]||0)/cost[k])));
const qty=max?1:Math.min(Math.max(1,gm.craftN||1),Math.max(1,can));
const many=qty>1&&!gm.S.job&&!max,ctrl=!max&&!busy&&!gm.S.job&&can>=1;
const adj=n=>`<button class="side" data-x="qty:${n}" ${n<0&&qty<=1||n>0&&qty>=can?'disabled':''} title="${n<0?'One fewer':qty>=can?'Only enough for '+can:'One more'}" aria-label="${n<0?'One fewer':'One more'}">${n<0?'−':'+'}</button>`;
const bar=(txt,canClick,progress)=>`<div class="printbar${busy?' busy':''}"${busy?` style="--p:${Math.round(jobP()*100)}%"`:''}>${canClick&&can>1?adj(-1):''}<button class="go" data-craft="${id}" data-n="${qty}" ${!canClick||can<1?'disabled':''}>${txt}</button>${canClick&&can>1?adj(1):''}</div>`;
const btn=max?'':busy?bar(`<span><b>Printing</b>${gm.S.job.n>1?`<b class="n">${gm.S.job.done+1}<i>/${gm.S.job.n}</i></b>`:''}<span class="tm">${gm.lampsOff?'No power':jobLeft()+'s'}</span></span>`):gm.S.job?bar('<span>Printer is busy</span>'):bar(can<1?'<span>Missing materials</span>':many?`<span>Print <b class="n">×${qty}</b></span>`:'<span>Print</span>',ctrl);
const qrow='';
setHTML($('cdet'),`<div class="dhead">${recIcon(id)}<div><b>${n}</b><small>${d}${c.length>1?` Built ${l}/${c.length}.`:''}${own?` ${own} in storage.`:''}</small></div></div>`+(max?'<p>You have this already.</p>':
`<h4>Needed, from base storage</h4>${rows}${Object.keys(cost).some(k=>FROM[k])?`<h4>Raw ore from scratch</h4>${chips(total)}<p class="note">Processing: ${time}</p>`:''}${Object.keys(miss).length?`<h4 class="bad">Still to gather</h4>${chips(miss)}`:canPay(cost)?'':'<p class="note">You have the ore. Process it and store the result.</p>'}
${qrow}${btn}<p class="note">${busy?`${gm.S.job.n-(gm.S.job.done||0)} left, 8 seconds each.`:gm.lampsOff?'It continues when the power is back.':qty>1?`8 seconds each, ${8*qty}s in all. About ${10*qty} kWh.`:'8 seconds, about 10 kWh.'}${!busy&&can>1?` Storage allows ${can}.`:''}${!busy&&can===1?' Only enough materials for one.':''}</p>`));}


export function mapPanel(){const x=$('mapc').getContext('2d'),B=(X,Y,w,h,c)=>{x.fillStyle=c;x.fillRect(Math.round((X+BL)/10),Math.round(Y/10),w,h);};x.fillStyle='#17132a';x.fillRect(0,0,280,160);const n=(WW+BL)/100;for(const k in gm.S.seen){x.fillStyle='#6f6b86';x.fillRect(k%n*10,Math.floor(k/n)*10,10,10);}x.fillStyle='#0d0b18';x.fillRect(0,0,280,6);
gm.NODES.forEach((o,i)=>{if(!o.dead&&seenAt(o.x,o.y))B(o.x,o.y,2,2,nodeLeft(i)?MCOL[o.k][1]:MCOL[o.k][0]);});for(const [a,b] of gm.S.rooms)B(BX+a*T,BY+b*T,6,6,'#e6a068');for(const o of gm.S.objs)B(o.x,o.y,2,2,'#ffe08a');B(364,150,4,3,'#d8434e');
B(P.x-20,P.y-20,4,4,'#17132a');B(P.x-10,P.y-10,2,2,Math.sin(gm.clock*6)>0?'#ffffff':'#ff8f5b');
setHTML($('mapinfo'),`<div class="key">${['ice',...ORES].map(k=>`<span><i style="background:${MCOL[k][1]}"></i>${ITEMN[k]}</span>`).join('')}<span><i style="background:#e6a068"></i>Base</span><span><i style="background:#d8434e"></i>Rocket</span><span><i style="background:#fff"></i>You</span></div><p>Walking home takes about ${Math.ceil(homeTime())}s. Click the map to walk somewhere.</p><p><small>The dark parts fill in as you explore. Rarer ores lie further out.</small></p>`);}

export function buildPanel(){setHTML($('build'),[...Object.keys(FURNI).filter(k=>gm.S.bag[k]),...INST.filter(k=>gm.S.bag[k]),...Object.keys(STK).filter(i=>i!=='cable'&&i!=='pipe'&&i!=='belt'&&!/^sci/.test(i)&&!FURNI[i]&&(known(i)||gm.S.bag[i]))].map(i=>{const n=gm.S.bag[i]||0;return`<button class="tool" data-place="${i}" ${n?'':'disabled'} title="${n?'Place it':gm.S.mat[i]?'In the base storage':'Print this at the 3D printer first'}">${ic(i)}<span>${TAG[i]||ITEMN[i]}</span><b>${n}</b></button>`;}).join('')+`<span class="div"></span><button class="tool" data-belt ${gm.S.bag.belt||Object.keys(gm.S.belts).length?'':'disabled'} title="Drag to lay a line">${ic('belt')}<span>Belt</span><b>${gm.S.bag.belt||0}</b></button><button class="tool" data-pipe ${gm.S.bag.pipe?'':'disabled'} title="Click one machine, then another">${ic('pipe')}<span>Pipe</span><b>${gm.S.bag.pipe||0}</b></button><button class="tool" data-wire ${gm.S.objs.length&&gm.S.bag.cable?'':'disabled'} title="Click one thing, then another. The base counts too.">${ic('cable')}<span>Cable</span><b>${gm.S.bag.cable||0}</b></button>`);}

function xMachPanel(o){ensureX(o);const def=XMETA[o.k],inB=xInputBox(o),outB=xOutputBox(o),busy=!!busyX(o),on=gm.LINK.has('g'+o.id);$('mtitle').textContent=def.name+' #'+o.id;
if(o.k==='xprinter'){if(!o.recipe){const f=RECIPES.find(r=>known(r[0]));if(f)o.recipe=f[0];}const q=xRecipeFor(o),j=o.job,opts=RECIPES.filter(r=>known(r[0])).map(r=>`<option value="${r[0]}" ${o.recipe===r[0]?'selected':''}>${r[1]}</option>`).join(''),miss=q?Object.keys(q.cost).filter(k=>(o.inv[k]||0)<q.cost[k]):[],can=q&&!j&&miss.length===0;
 setHTML($('mstat'),`<p>${j?`Printing ${(RECIPES.find(r=>r[0]===j.id)||[])[1]||j.id}${(!on||gm.lampsOff)?' (no power)':', '+Math.ceil(j.t)+'s'}`:`${def.kw} kW while printing. Put materials in its own input.`}</p><div class="wide">${mini(j?xProgress(o):0,j&&!(!on||gm.lampsOff)?'#ffb347':'#6d6886')}</div><div class="xrec"><select id="xrec" aria-label="Print recipe" ${j?'disabled':''}>${opts}</select></div>${q?`<p class="note">${Object.keys(q.cost).map(k=>`${ic(k)} ${o.inv[k]||0}/${q.cost[k]}`).join(' · ')}</p>`:''}<button class="go" data-x="xprint" ${can?'':'disabled'}>${j?'Printing...':'Print'}</button>`);const sel=$('xrec');if(sel)sel.onchange=e=>{o.recipe=e.target.value;save();hud();};}
else{const k=busyX(o);setHTML($('mstat'),`<p>${!k?'Waiting for '+MACH[def.base].takes:(!on||gm.lampsOff)?'No power':`Making ${ITEMN[def.make[k]].toLowerCase()}, ${def.kw} kW`}</p><div class="wide">${mini(o.prog||0,k&&!(!on||gm.lampsOff)?'#ffb347':'#6d6886')}</div>`);}
const has=Object.keys(gm.S.bag).find(i=>gm.S.bag[i]>0&&BOX[inB].ok(i)&&fitN(i,inB)>0);
setHTML($('minv'),`<div class="pair"><div>${cap('Input')}${boxGrid(inB)}</div><div>${cap(`Backpack ${bagCells()}/${bagCap()}`,has?'xfeed':'','Add all')}${boxGrid('bag')}</div></div>${handBar(HINT)}`);
setHTML($('mout'),`<div class="pair"><div>${cap('Output',Object.values(o.out).some(v=>v>0)?'xoutbag':'','Take all')}${boxGrid(outB)}</div><button class="sink" data-tostore title="Move to base storage" aria-label="Move to base storage">${ic('store')}<span>Base storage</span></button></div>`);}

export function machineInputBox(){const o=currentXM();return o?xInputBox(o):MACH[gm.curM].box;}
export function machPanel(){const xo=currentXM();if(xo){xMachPanel(xo);return;}const M=MACH[gm.curM],k=busyWith(gm.curM),made=Object.keys(gm.S[M.out]).filter(i=>gm.S[M.out][i]>0),has=Object.keys(gm.S.bag).find(i=>gm.S.bag[i]>0&&BOX[M.box].ok(i)&&fitN(i,M.box)>0);$('mtitle').textContent=ITEMN[gm.curM];
setHTML($('mstat'),`<p>${!k?'Waiting for '+M.takes:gm.lampsOff?'No power':`Making ${ITEMN[M.make[k]].toLowerCase()}, ${M.kw} kW`}</p><div class="wide">${mini(gm.S.prog[gm.curM]||0,k&&!gm.lampsOff?'#ffb347':'#6d6886')}</div>`);
setHTML($('minv'),`<div class="pair"><div>${cap('Input')}${boxGrid(M.box)}</div><div>${cap(`Backpack ${bagCells()}/${bagCap()}`,has?'feed':'','Add all')}${boxGrid('bag')}</div></div>${handBar(HINT)}`);
setHTML($('mout'),`<div class="pair"><div>${cap('Output')}${boxGrid(M.out)}</div><button class="sink" data-tostore title="Move to base storage" aria-label="Move to base storage">${ic('store')}<span>Base storage</span></button></div>`);}

export function atmoPanel(){const t=gm.S.setbar,why=gm.genOn?'Making oxygen':!o2Can()||gm.S.power<=0||gm.S.bar<.5?airWhy():'Holding pressure',left=gm.S.bar>.5?Math.log(gm.S.bar/.5)/LEAK:0;
setHTML($('atmoinfo'),`<p class="flow" style="color:${gm.S.bar<.5?'#ff9a90':'#9df08a'}">${gm.S.bar.toFixed(2)} bar</p><div class="wide">${mini(gm.S.bar/1.2,gm.S.bar<.5?'#ff7468':'#8bd66f')}</div><p>${why}</p>
<div class="cap"><span>Keep the base at</span></div><div class="seg"><button data-x="bar:-1" ${t<=.5?'disabled':''} aria-label="Lower pressure">−</button><button disabled>${t.toFixed(1)} bar</button><button data-x="bar:1" ${t>=1.2?'disabled':''} aria-label="Raise pressure">+</button></div>
<div class="item"><div>Airlock cycle<small>Time and power per trip</small></div>${((up('lock')?1.7:3.4)*(.2+.8*t)).toFixed(1)}s, ${t.toFixed(1)} kWh</div>
<div class="item"><div>Crop growth<small>Thicker air, happier plants</small></div>${Math.round((.8+.2*t)*100)}%</div>
<div class="item"><div>Breathable if the generator stops<small>Down to 0.5 bar</small></div>${left?span(left):'none'}</div>
<div class="item"><div>Water tank<small>The generator uses it up</small></div>${owned('wtank')?`${Math.floor(gm.S.water)}/${waterCap()}`:'none'}</div>`);}

export function pwGraph(){const sec=RANGES[gm.S.rng]?.[1]??900,i=sec<=300?0:sec<=1800?1:2,b=PW[i],n=Math.round(sec/b.step),d=(gm.S.pw[i]||[]).slice(-n);
const pick=`<div class="cats">${RANGES.map((r,j)=>`<button class="${j===gm.S.rng?'on':''}" data-x="range:${j}" aria-pressed="${j===gm.S.rng}">${r[0]}</button>`).join('')}</div>`;
if(d.length<2)return pick+'<p><small>Collecting data. This range fills in as you play.</small></p>';
const top=Math.max(2,...d.map(p=>Math.max(p[0],p[1])))*1.08,X=j=>((n-d.length+j)/(n-1)*300).toFixed(1),line=(k,max,c)=>`<polyline points="${d.map((p,j)=>`${X(j)},${(58-p[k]/max*54).toFixed(1)}`).join(' ')}" fill="none" stroke="${c}" stroke-width="2" vector-effect="non-scaling-stroke"/>`,svg=(h,label)=>`<svg viewBox="0 0 300 62" preserveAspectRatio="none" role="img" aria-label="${label}">${h}</svg>`;
const sum=k=>d.reduce((a,p)=>a+p[k],0),avg=k=>(sum(k)/d.length).toFixed(1),kwh=k=>Math.round(sum(k)*b.step/60),have=d.length*b.step;
return pick+`<p class="legend"><span><i style="background:#ff8a80"></i>Used, avg ${avg(0)} kW</span><span><i style="background:#9df08a"></i>Made, avg ${avg(1)} kW</span></p>${svg(line(0,top,'#ff8a80')+line(1,top,'#9df08a'),'Power used and made')}<p><small>Peak ${Math.round(top/1.08)} kW. Used ${kwh(0)} kWh, made ${kwh(1)} kWh${have<sec?`, over the ${have<120?have+'s':Math.round(have/60)+' min'} recorded so far`:''}.</small></p><p><small>Battery level</small></p>${svg(line(2,100,'#ffc46b'),'Battery level')}`;}

export const sideOf=(x,y)=>{if(!inLock(x,y))return indoors(x,y)?'in':'out';const a=along(x,y);return a<0?'in':a>=24?'out':null;};
export const GL={0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',6:'111100111101111',7:'111001001001001',8:'111101111101111',9:'111101111001111',k:'100101110101101',h:'100100111101101',W:'1000110001101011010101010'};

export const shopItem=id=>SHOP.find(a=>a[0]===id&&a.length>1),backIn=()=>span(Math.ceil(rocketBack()||0)),backBar=()=>`<div class="wide">${mini(1-(rocketBack()||0)/FLY,'#ffb347')}</div>`;
export const span=t=>t<120?`${t/60|0}:${String(Math.floor(t%60)).padStart(2,'0')}`:`${Math.round(t/60)} min`;

export const perMin=v=>{const n=v*60,a=Math.abs(n);return(n<0?'−':'+')+(a<10?a.toFixed(1):Math.round(a));};
export const watts=v=>{const w=v*60000;return w<1000?Math.round(w)+' W':(w<99500?(w/1000).toFixed(1):Math.round(w/1000))+' kW';};

export function waterChip(){return atBase()?`<span class="stat" title="Water stored in the base">${ic('water')}<em>Base</em>${Math.floor(gm.S.water)}/${waterCap()}</span>`:'';}

export function powerChip(){const n=hereNet();if(n){const f=netInfo(n);return`<span class="stat" title="The network next to you. It has no cable to the base.">${ic('power')}<em>${f.name}</em>${f.bats?`${Math.floor(f.e)}/${f.cap} kWh${f.e>=f.cap?' full':f.gen>.02?' charging':''}`:'no battery'}</span>`;}
const [txt,warn]=powerState(),fl=gm.S.power/powerCap();return`<span class="stat${warn?' warn':''}" title="The network of the base">${ic('power')}<em>Base</em>${mini(fl,warn?'#ff7468':fl<.25?'#ffb347':'#8bd66f')}${Math.floor(gm.S.power)}/${powerCap()} kWh${txt?`<span class="left">${txt}</span>`:''}</span>`;}

export function airChips(){const o=Math.max(0,Math.ceil(gm.oxy)),low=lowAir();let h='';
if(P.suit===4||gm.oxy<airMax()-1)h+=`<span class="stat${low?' warn':''}" title="Oxygen left in your suit">${ic('o2')}<em>Suit air</em>${mini(gm.oxy/airMax(),low?'#ff7468':'#8fdcf2')}${o/60|0}:${String(o%60).padStart(2,'0')}</span>`;
if(gm.S.bar<.5||indoors(P.x,P.y))h+=`<button class="chip" data-air aria-label="Air pressure"><span class="stat${gm.S.bar<.5?' warn':''}" title="Air pressure in the base, set to ${gm.S.setbar.toFixed(1)} bar">${ic('air')}<em>Base</em>${gm.S.bar.toFixed(2)} bar</span></button>`;return h;}

export function rocketChip(){const b=rocketBack();if(b===null)return'';const it=gm.S.buy&&shopItem(gm.S.buy);return`<span class="stat" title="${it?'Bringing: '+it[1]:'Delivering your crops'}">${ic('rocket')}<em>Rocket</em>${mini(1-b/FLY,'#ffb347')}${backIn()}</span>`;}


export const isOn=id=>$(id).classList.contains('on'),anyPanel=()=>!!document.querySelector('.panel.on'),got=k=>!!(gm.S.bag[k]||gm.S.out[k]||gm.S.tech[k]||up(k)>0);

// the clock: one strip for the whole day, light half and dark half, with the sun or moon where it is now
export const pxl=(a,y,w,h,c)=>`<rect x="${a}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;

export const sunAt=x=>pxl(x+2,4,8,8,'#ffb347')+pxl(x+3,3,6,10,'#ffb347')+pxl(x+3,5,6,6,'#fff3c0')+pxl(x+5,0,2,2,'#ffe08a')+pxl(x+5,14,2,2,'#ffe08a')+pxl(x,7,1,2,'#ffe08a')+pxl(x+11,7,1,2,'#ffe08a');

export const moonAt=(x,bg)=>pxl(x+3,3,6,10,'#e8ebf2')+pxl(x+2,4,8,8,'#e8ebf2')+pxl(x+6,5,4,6,bg)+pxl(x+3,7,1,2,'#a4adc2');

// ---------- phone layout: one row of small gauges, tap one for its details ----------
export const phoneQ=window.matchMedia?matchMedia('(max-width:600px),(max-height:480px) and (pointer:coarse)'):null,phone=()=>!!phoneQ&&phoneQ.matches;

export const mmss=v=>{const n=Math.max(0,Math.ceil(v));return`${n/60|0}:${String(n%60).padStart(2,'0')}`;};

export const gauge=(k,icon,label,v,c,tx,cls)=>`<button class="gz${gm.gz===k?' on':''}${cls?' '+cls:''}" data-gz="${k}" aria-label="${label}" aria-expanded="${gm.gz===k}">${icon}${tx?`<b>${tx}</b>`:mini(v,c)}</button>`;

export const suitShown=()=>P.suit===4||gm.oxy<airMax()-1||!indoors(P.x,P.y),baseGasp=()=>gm.S.rooms.length>0&&piped('wtank','o2gen')&&gm.S.air<.5;

export function gauges(){const cr=Math.max(0,Math.floor(gm.S.cr-gm.owed)),n=hereNet(),pw=n?0:powerState()[1],fl=gm.S.power/powerCap(),t=gm.S.t%CYCLE,day=t<DAY,left=day?DAY-t:CYCLE-t,back=rocketBack();
let h=gauge('coin',ic('coin'),`${cr} coins`,0,'',cr>9999?Math.floor(cr/1000)+'k':String(cr),'num');
if(atBase()){const low=owned('wtank')&&gm.S.water<3;h+=gauge('water',ic('water'),'Water',gm.S.water/waterCap(),'#8fdcf2',low?Math.floor(gm.S.water)+'/'+waterCap():'',low?'warn':'');}
if(n){const f=netInfo(n);h+=gauge('power',ic('power'),'Power',f.cap?f.e/f.cap:0,'#8bd66f','','');}else h+=gauge('power',ic('power'),'Power',fl,fl<.25?'#ffb347':'#8bd66f',pw?Math.floor(gm.S.power)+'kWh':'',pw?'warn':'');
if(suitShown()){const low=lowAir()&&!P.in;h+=gauge('air',ic('o2'),'Suit air',gm.oxy/airMax(),'#8fdcf2',low?mmss(gm.oxy):'',low?'warn':'');if(baseGasp())h+=gauge('base',ic('air'),'Base air',0,'',gm.S.bar.toFixed(1),'warn');}
else h+=gauge('base',ic('air'),'Base air',gm.S.bar/1.2,'#8bd66f',gm.S.bar<.5?gm.S.bar.toFixed(1):'',gm.S.bar<.5?'warn':'');
h+=gauge('clock',`<svg class="i" viewBox="0 0 12 16" shape-rendering="crispEdges" aria-hidden="true">${day?sunAt(0):moonAt(0,'#17132a')}</svg>`,day?'Daytime':'Night',left/(day?DAY:CYCLE-DAY),day?'#f0c56a':'#7f8fe0',left<=60?mmss(left):'',day&&left<=60?'soon':'');
if(back!==null)h+=gauge('rocket',ic('rocket'),'Rocket',1-back/FLY,'#ffb347','','');return h;}

export function gaugeCard(){const el=$('gcard');if(gm.gz==='rocket'&&rocketBack()===null)gm.gz=null;const on=phone()&&gm.started&&gm.gz&&!anyPanel();el.classList.toggle('on',!!on);if(!on)return;el.style.top=$('top').offsetHeight+'px';let h='';
if(gm.gz==='coin')h=`<b>${Math.max(0,Math.floor(gm.S.cr-gm.owed))} coins</b><p>Sell crops with the rocket to earn more.</p>`;
if(gm.gz==='water')h=`<b>Water ${Math.floor(gm.S.water)}/${waterCap()}</b><p>Air, plants and the melter share it. Melt ice to get more.</p>`;
if(gm.gz==='power'){const n=hereNet();h=n?`<b>${netInfo(n).name}</b><p>${Math.floor(netInfo(n).e)}/${netInfo(n).cap} kWh. No cable to the base.</p>`:`<b>Power ${Math.floor(gm.S.power)}/${powerCap()} kWh</b><p>${perMin(gm.net+pedalling())} kW${powerState()[0]?'. '+powerState()[0]:''}</p>`;h+='<button data-power>Power overview</button>';}
if(gm.gz==='air'||gm.gz==='base')h=`<b>Suit air ${mmss(gm.oxy)}</b><p>${gm.S.rooms.length?`Base pressure ${gm.S.bar.toFixed(2)} bar${gm.S.bar<.5?', too low to breathe':''}.`:'It refills in the shelter or the rocket.'}</p>${owned('o2gen')?'<button data-air>Air settings</button>':''}`;
if(gm.gz==='clock')h=clockChip();if(gm.gz==='rocket')h=rocketChip();setHTML(el,h);}

export const tapGauge=k=>{gm.gz=gm.gz===k?null:k;sfx('tap');hud();};

// ---------- windows: centred, and dragged by their title ----------
export const winAt={};

export function fitWin(el){const o=winAt[el.id];if(!o)return;const put=()=>{el.style.setProperty('--dx',o[0]+'px');el.style.setProperty('--dy',o[1]+'px');};put();const r=el.getBoundingClientRect(),dx=clamp(r.left,96-r.width,innerWidth-96)-r.left,dy=clamp(r.top,0,Math.max(0,innerHeight-48))-r.top;if(dx||dy){o[0]+=dx;o[1]+=dy;put();}}

export function winHome(el){delete winAt[el.id];el.style.removeProperty('--dx');el.style.removeProperty('--dy');}


export function clockChip(){const t=gm.S.t%CYCLE,day=t<DAY,left=Math.ceil(day?DAY-t:CYCLE-t),x=Math.round(t/CYCLE*88),q=pxl,n=1+Math.floor(gm.S.t/CYCLE),tx=`${day?'Night':'Sunrise'} in ${Math.floor(left/60)}:${String(left%60).padStart(2,'0')}`;
return`<span class="stat clock${day?'':' night'}${day&&left<=60?' soon':''}" title="Day ${n}. ${tx}"><span>Day ${n}</span><svg viewBox="0 0 100 16" width="100" height="16" shape-rendering="crispEdges" aria-hidden="true">${q(0,4,50,8,'#f0c56a')+q(50,4,50,8,'#2b3568')+q(0,4,3,8,'#e0874f')+q(47,4,3,8,'#e0874f')+q(50,4,3,8,'#7a4a6a')+q(97,4,3,8,'#7a4a6a')+[59,70,78,90].map((a,i)=>q(a,i%2?6:9,1,1,'#d9f7ff')).join('')+(day?sunAt(x):moonAt(x,'#2b3568'))}</svg><span>${tx}</span></span>`;}

export function hud(){powerWatch();document.body.classList.toggle('phone',phone());{const w=document.querySelector('.panel.on');if(w&&!gm.winD)fitWin(w);}
{const beds_i=Array.from({length:beds()},(_,i)=>i).filter(i=>owned('p'+i));$('bar').classList.toggle('noseed',!beds_i.length||(phone()&&!beds_i.some(i=>rectDist(PLOT(i),P.x,P.y)<90)));}ctxStats();{const b=$('podbar');b.classList.toggle('on',P.in==='pod'&&!!pod()&&!anyPanel()&&!gm.arr&&!gm.lay);setHTML(b,`<span>${ic('shelter')} You are in the shelter</span><button data-x="pod:pod">Open menu</button><button data-x="pod:out">Step out</button>`);}{const b=$('laybar');b.classList.toggle('on',!!gm.lay);if(gm.lay)setHTML(b,`<span>${ic('belt')} ${gm.S.bag.belt||0} left. ${gm.lay.del?'Drag over belt to pick it up':'Drag to lay a line'}</span><button data-lay="turn">Turn (R)</button><button data-lay="del" aria-pressed="${gm.lay.del}">${gm.lay.del?'Back to laying':'Remove'}</button><button data-lay="done">Done</button>`);}const t=gm.S.t%CYCLE,day=t<DAY,bag=Object.keys(gm.S.bag).filter(k=>gm.S.bag[k]).map(k=>ic(k)+gm.S.bag[k]).join(' ');
setHTML($('hud'),phone()?gauges():`<span class="stat">${ic('coin')}${Math.max(0,Math.floor(gm.S.cr-gm.owed))}</span>${waterChip()}<button class="chip${$('power').classList.contains('on')?' on':''}" data-power aria-label="Power overview">${powerChip()}</button>${airChips()}${rocketChip()}<span class="sp"></span>${clockChip()}`);
setHTML($('seeds'),KEYS.filter(owns).map((k,i)=>`<button class="seed ${gm.S.seed===k?'on':''}" data-seed="${k}" title="${CROPS[k].n}: costs ${seedCost(k)} per bed, sells for ${CROPS[k].sell}, grows in ${CROPS[k].time}s">${ic(k)}<span>${CROPS[k].n}</span><small class="${gm.S.cr<seedCost(k)?'poor':''}">${seedCost(k)?ic('coin')+seedCost(k):'Free'}</small></button>`).join(''));
gaugeCard();const s=gm.S.st;let q='';guide();
if(daylight()>.5&&gm.S.objs.some(o=>o.k==='solar'&&o.dust>.45))q='The solar panels are dusty. Click them to brush them off.';if(gm.lampsOff)q='Power is low. Add panels or batteries, or let the machines rest until sunrise.';{const sick=gm.S.plots.slice(0,beds()).filter(p=>p.c&&p.w),c=new Set(sick.flatMap(trouble));if(sick.length)q='Plants are withering! '+[c.has('water')&&'Water the dry beds.',c.has('bulb')&&'Switch on their grow lamps and keep the power up.'].filter(Boolean).join(' ');}
if(gm.S.water<3&&owned('o2gen'))q='Water is low: the oxygen generator needs it. Bring ice to the melter.';if(gm.S.air<.5&&gm.S.rooms.length&&piped('wtank','o2gen'))q='No breathable air in the base'+(gm.S.plots.some(p=>p.c)?', the plants are withering':'')+'! '+airWhy();if(gm.wire&&gm.wire.pipe)q=gm.wire.a?'Now click what the pipe should go to.':'Click the melter, water tank or oxygen generator.';if(gm.wire)q=gm.wire.a?'Now click what it should connect to.':'Click a panel, battery, pole or the base.';if(gm.arr)q='Drag it into place, then press ✓. ✕ puts it back.';$('goal').textContent=gm.touchy?q.replace(/Click/g,'Tap').replace(/click/g,'tap'):q;
if($('shop').classList.contains('on'))shop();if($('power').classList.contains('on'))powerPanel();look();if($('map').classList.contains('on'))mapPanel();if($('inv').classList.contains('on'))invPanel();if($('store').classList.contains('on'))storePanel();if($('melter').classList.contains('on'))meltPanel();if($('machine').classList.contains('on'))machPanel();if($('atmo').classList.contains('on'))atmoPanel();if($('pod').classList.contains('on'))podPanel();if($('help').classList.contains('on'))helpPanel();if($('craft').classList.contains('on'))craftPanel();if($('tech').classList.contains('on'))techPanel();if($('rocket').classList.contains('on'))rocketPanel();if(isOn('chest'))chestPanel();if($('hopper').classList.contains('on'))hopperPanel();if(['inv','rocket','chest','hopper','craft','store','melter','machine'].some(i=>$(i).classList.contains('on')))showHand();else{gm.hand=null;$('hand').style.display='none';$('drop').style.display='none';}if($('build').classList.contains('on'))buildPanel();for(const [b,p] of [['bbuild','build'],['bmap','map'],['binv','inv']])$(b).classList.toggle('on',$(p).classList.contains('on'));$('bsave').style.display=gm.canSave?'none':'';}

export function shop(){const free=gm.RK.s==='idle'&&!gm.S.buy,it=gm.S.buy&&shopItem(gm.S.buy);let h='<button class="close" data-close aria-label="Close" title="Close">✕</button><h2>Shop</h2>';
h+=free?`<p>${ic('rocket')} The rocket is ready. An order sends it off${gm.S.pad?', along with the crops aboard':''}.</p>`:`<div class="cap"><span>${ic('rocket')} ${gm.RK.s==='idle'?'Loading coins':'Rocket back in '+backIn()}</span></div>${backBar()}<p><small>${it?'Bringing your order: '+it[1]+'.':'Delivering your crops.'} You can order again once it has landed.</small></p>`;
for(const i of SHOP){if(i.length<2){h+=`<h3>${i[0]}</h3>`;continue;}const [id,n,d,c]=i,l=up(id),max=l>=c.length,pr=id==='printer',lock=(id==='seeder'&&!up('rover'))||(pr&&(gm.S.ship<2||hasPrinter()));
h+=`<div class="item"><div>${n}${c.length>1?` ${l}/${c.length}`:''}<small>${d}${pr&&gm.S.ship<2&&!max?` Ship lettuce twice first (${gm.S.ship}/2).`:''}</small></div><button data-buy="${id}" ${max||lock||!free||gm.S.cr<c[l]?'disabled':''}>${max?'Owned':gm.S.buy===id?'On its way':pr&&crateItems().includes('printer')?'On the pad':pr&&hasPrinter()?'Unpacked':ic('coin')+' '+c[l]}</button></div>`;}setHTML($('shop'),h);}

export function powerPanel(){const here=hereNet();if(here){const f=netInfo(here);setHTML($('pinfo'),`<h3>${f.name}, next to you</h3><p>${f.bats?`Stored ${Math.floor(f.e)}/${f.cap} kWh`:'No battery, so its power goes to waste.'}</p><p>${f.suns} solar ${f.suns===1?'panel':'panels'}, bringing in ${Math.round(f.gen*60)} kW.</p><p>This network has no cable to the base. Connect it to share its power.</p><h3>Base</h3><p>Stored ${Math.floor(gm.S.power)}/${powerCap()} kWh</p>`);return;}
const rate=v=>Math.round(v*600)/10,pedal=pedalling(),bal=gm.net+pedal,min=bal<-.005?(gm.S.power+gm.S.heat)/-bal/60:0,sun=gm.S.objs.filter(o=>o.k==='solar'&&gm.LINK.has('g'+o.id)),n=sun.length,loose=gm.S.objs.filter(o=>!isChest(o)&&!gm.LINK.has('g'+o.id)).length,dust=n?sun.reduce((a,o)=>a+o.dust,0)/n:0,row=(a,sub,v)=>`<div class="item"><div>${a}<small>${sub}</small></div>${v}</div>`;
const uses=[['air','Ventilation',`${gm.S.rooms.length} room${gm.S.rooms.length===1?'':'s'}, 0.2 kW each`],['o2','Oxygen generator',gm.genOn?'running':'idle'],['room','Room lights',`${gm.S.rooms.length} room${gm.S.rooms.length===1?'':'s'}, 0.1 kW each`],['lamps','Grow lamps',gm.litBeds+' lit'],['melt','Ice melter',gm.S.ice+' ice waiting'],['furnace','Furnace',busyWith('furnace')?'smelting':'idle',up('furnace')],['grinder','Grinder',busyWith('grinder')?'grinding':'idle',up('grinder')],['press','Press',busyWith('press')?'pressing':'idle',up('press')],['centrifuge','Centrifuge',busyWith('centrifuge')?'spinning':'idle',up('centrifuge')],['print','3D printer',gm.S.job?'printing':'idle',up('printer')],['lab','Research station',gm.S.res?'studying':'idle',up('lab')],['drip','Drip irrigation','beds',up('drip')],['rover','Rover','harvesting',up('rover')],['miner','Ice rigs',rigsDigging().length+' digging',gm.S.objs.some(o=>o.k==='miner')]].filter(a=>a.length<4||a[3]);
setHTML($('pinfo'),`<h3>Base</h3><p>Stored ${Math.floor(gm.S.power)}/${powerCap()} kWh</p><p class="flow" style="color:${bal<-.005?'#ff9a90':'#9df08a'}">${perMin(bal)} kW</p><p>${powerState()[0]||'Enough for the coming day'}.</p>${gm.FC.off!==null&&!gm.lampsOff&&bal<=.005?`<p>Then the machines stop. ${gm.FC.dead===null?'The reserve keeps the air on after that.':`Air loses power in ${span(gm.FC.dead)}.`}</p>`:''}${pwGraph()}${gm.genNow||pedal?'<h3>Coming in, kW</h3>':''}${gm.genNow-rtgNow()>0?row('Solar panels',n?`${n} connected${dust>.15?`, dust costs ${Math.round(dust*55)}%`:''}`:'none working yet',rate(gm.genNow-rtgNow())):''}${rtgNow()?row('Shelter reactor and RTGs','day and night',rate(rtgNow())):''}${pedal?row('Exercise bike','pedalling',rate(pedal)):''}<h3>Going out, kW</h3>${uses.filter(a=>gm.draws[a[0]]>0).map(([k,a,sub])=>row(a,sub,rate(gm.draws[k]))).join('')||'<p><small>Nothing is using power.</small></p>'}${gm.NETS.length?'<h3>Not connected to the base</h3>'+gm.NETS.map(n=>{const f=netInfo(n);return row(f.name,`${f.suns} solar, ${f.bats} ${f.bats===1?'battery':'batteries'}`,f.bats?`${Math.floor(f.e)}/${f.cap}`:'');}).join(''):''}<p><small>Each airlock cycle costs ${gm.S.setbar.toFixed(1)} kWh. The last 3 kWh are kept for air and the airlock.</small></p>`);}


export const spotRect=t=>{const m=t.i!==undefined&&gm.S.wall.find(a=>a.id===t.i);return m?wallRect(m.k,m.at):ITEMS[t.k];};

export function deconWhy(id){const k=itemKey(id);if(fitN(k)<1)return `Free ${cellsOf(k)} backpack slot${cellsOf(k)>1?'s':''} first`;
if(isRm(id)){const [x,y]=rmAt(id),old=gm.S.rooms,rest=old.filter(r=>r[0]!==x||r[1]!==y),box=rmRect(x,y);if(rest.length===old.length)return 'That room is already gone';if(!rest.length)return 'Keep at least one room';
if(Object.keys(ITEMS).some(i=>owned(i)&&over(ITEMS[i],box)))return 'Empty this room first';if(gm.S.wall.some(m=>m.at[0]===x&&m.at[1]===y))return 'Take the wall items off this room first';if(gm.S.objs.some(o=>over(o,box)))return 'Move any chests or beacons out of this room first';if(!gm.S.lockOff&&gm.S.lock[0]===x&&gm.S.lock[1]===y)return 'Move the airlock off this room first';if(!joined(rest))return 'That would split the base';
const was=Object.keys(ITEMS).filter(i=>owned(i)&&floorOK(i));gm.S.rooms=rest;remap();rebuild();const ok=was.every(floorOK)&&reachOK();gm.S.rooms=old;remap();rebuild();return ok?'':'Something next to it needs this room, move that first';}
if(id==='lock')return P.lock||inLock(P.x,P.y)?'Step out of the airlock first':'';
if(id==='pad'){if(gm.RK.s!=='idle')return 'Wait for the rocket to land first.';if(P.in==='ship')return 'Step out of the rocket first.';if(Object.values(gm.S.hold||{}).some(v=>v>0)||gm.S.buy)return 'Empty the cargo hold first.';}
if(id==='print'&&(gm.S.job||ALL.some(i=>gm.S.out[i]>0)))return 'Finish printing and collect the prints first';
if(id==='lab'&&gm.S.res)return 'Finish the research first';
if(id==='melt'&&gm.S.ice>0)return 'Take the ice out first';if(MACH[id]&&[MACH[id].in,MACH[id].out].some(q=>Object.values(gm.S[q]).some(v=>v>0)))return 'Empty it first';
if(/^p\d/.test(id)){const p=gm.S.plots[+id.slice(1)];if(p.c||p.x)return 'Harvest or clear this bed first';}
return '';}

export function deconstruct(id){const why=deconWhy(id);if(why){no(why);return;}const k=itemKey(id);
if(mountOf(id))gm.S.wall=gm.S.wall.filter(m=>'w'+m.id!==id);
else if(isRm(id)){const [x,y]=rmAt(id),box=rmRect(x,y);regrid(()=>{gm.S.rooms=gm.S.rooms.filter(r=>r[0]!==x||r[1]!==y);remap();const n=gm.S.wires.length;gm.S.wires=gm.S.wires.filter(w=>cableLen(w[0],w[1])<=CABLE);if(n>gm.S.wires.length)give('cable',n-gm.S.wires.length);});rebuild();
for(const e of [P,V,CAT])if(hit(box,e.x,e.y)){let best=1e9,to=null;for(let c=0;c<GW*GH;c++){if(gm.block[c]||!inRoom(cellX(c),cellY(c)))continue;const d=Math.hypot(cellX(c)-e.x,cellY(c)-e.y);if(d<best){best=d;to=c;}}if(to!==null){e.x=cellX(to);e.y=cellY(to);e.path=[];}}}
else if(id==='lock')gm.S.lockOff=1;
else if(['drill','rover','cat','lights'].includes(id)){if(!up(id))return;gm.S.up[id]=0;if(id==='rover'){V.path=[];V.job=null;gm.S.pad+=V.cargo;for(const c in V.h)gm.S.hold[c]=(gm.S.hold[c]||0)+V.h[c];V.cargo=0;V.load=0;V.h={};}}
else{if(!owned(id))return;gm.S.off[id]=1;if(id==='print')gm.S.up.printer=0;if(id==='lab')gm.S.up.lab=0;if(id==='rug')gm.S.up.rug=0;if(MACH[id])gm.S.up[id]=0;if(id==='pad'&&(gm.S.rocket==='pad'||gm.S.rocket==='order')){gm.S.rocket='gone';gm.S.rkt=0;}}
{const n=gm.S.pipes.length;gm.S.pipes=gm.S.pipes.filter(p=>!p.includes(id));give('pipe',n-gm.S.pipes.length);}
gm.S.bag[k]=(gm.S.bag[k]||0)+1;relayout();sfx('drop');puff(P.x,P.y-6,'#cfc8dc',10);float(ITEMN[k]+' picked up',P.x,P.y-26,'#c9f29b');save();hud();}

export const NAMES={wtank:'water tank',o2gen:'oxygen generator',press:'press',centrifuge:'centrifuge',furnace:'furnace',grinder:'grinder',cat:'moon cat',rover:'rover',drill:'ice drill',lights:'fairy lights',store:'base storage',lab:'research station',term:'shop terminal',print:'3D printer',melt:'ice melter',cot:'bed',shelf:'shelf',bike:'bike',rug:'rug',lock:'airlock'},nameOf=id=>mountOf(id)?ITEMN[mountOf(id).k].toLowerCase():isRm(id)?'room':NAMES[id]||(obj(id)?PART[kindOf(obj(id))].toLowerCase().replace('rtg','RTG'):'garden bed');

export function placeCtx(id){const r=ctxRect(id),c=$('ctx'),below=r.y+r.h+36<gm.camY+gm.VH;c.style.display='flex';const half=c.offsetWidth/2,w=$('wrap').clientWidth;c.style.left=clamp((r.x+r.w/2-gm.camX)/gm.VW*w,half+2,w-half-2)+'px';c.style.top=clamp((below?r.y+r.h+5-gm.camY:r.y-5-gm.camY)/gm.VH*$('wrap').clientHeight-(below?0:c.offsetHeight),2,$('wrap').clientHeight-c.offsetHeight-2)+'px';}

export const MODES=['Off','Always on','Sun only'];

export function menuHTML(id){const btn=(attr,icon,text,tip,cls='')=>`<button class="tool ${cls}" ${attr} title="${tip}" aria-label="${tip}">${ic(icon)}<span>${text}</span></button>`,sw=(k,icon,label,v)=>btn(`data-sw="${k}"`,icon,['Off','On','Sun only'][v],`${label}: ${MODES[v]}. Click to change`,'m'+v);let h='';
if(id.startsWith('ore:'))return `<button data-cmd="clearAsk">Clear permanently</button>`;
if(isBelt(id))return btn('data-cmd="brot"','move','Turn','Turn this piece')+btn('data-cmd="bgo"','belt','Lay more','Drag to lay belt')+btn('data-cmd="bdel"','take','Pick up','Pick up this piece');
if(/^p\d/.test(id)){const i=+id.slice(1),p=gm.S.plots[i];h+=sw('lamp:'+i,'lamp','Grow lamp',p.l??1);if(up('drip'))h+=sw('drip:'+i,'water','Drip irrigation',p.d??1);}
if(id==='melt'||id==='rover'||id==='drill')h+=sw(id,id==='melt'?'ice':'power',id==='melt'?'Melter':id==='rover'?'Rover':'Drill',gm.S.sw[id]);
if(id==='ship'&&landerHere())h+=btn('data-cmd="recy"','take','Recycle','Recycle the lander for parts');else if(obj(id)&&obj(id).k==='shelter')h+=btn('data-cmd="recy"','take','Recycle','Recycle the shelter');else if(obj(id)){h+=btn('data-cmd="take"','take','Pick up','Pick up');if(gm.S.wires.some(w=>w.includes(id)))h+=btn('data-cmd="unplug"','unplug','Unplug','Unplug the cables');}
if(gm.S.pipes.some(p=>p.includes(id)))h+=btn('data-cmd="unpipe"','unplug','Unpipe','Take the pipes off');
if(item(id))h+=btn(`data-move="${id}"`,'move','Move','Move '+nameOf(id));if(!obj(id)&&(item(id)||isRm(id)||['drill','rover','cat','lights'].includes(id)))h+=btn('data-cmd="decon"','take','Pick up','Deconstruct '+nameOf(id));return h;}

export const near=id=>rectDist(ctxRect(id),P.x,P.y)<=18;

export function use(id,cmd){if(isBelt(id)){const k=id.slice(5);if(gm.S.belts[k]===undefined)return;if(cmd==='brot'){gm.S.belts[k]=(gm.S.belts[k]+1)%4;sfx('switch');}else if(cmd==='bdel')liftBelt(k);else startLay();save();hud();return;}
if(cmd==='move')startMove(id);else if(cmd==='unplug'){const nw=gm.S.wires.length;regrid(()=>{gm.S.wires=gm.S.wires.filter(w=>!w.includes(id));});give('cable',nw-gm.S.wires.length);sfx('switch');save();hud();}
else if(cmd==='recy'){if(id==='ship')recycleLander();else recycle();}else if(cmd==='decon')deconstruct(id);
else if(cmd==='unpipe'){const n=gm.S.pipes.length;gm.S.pipes=gm.S.pipes.filter(p=>!p.includes(id));give('pipe',n-gm.S.pipes.length);sfx('switch');save();hud();}
else if(cmd==='take'){const o=obj(id);if(!o)return;if(isChest(o)){if(Object.values(o.items||{}).some(Boolean)){no('Empty this chest first');return;}if(isOn('chest'))panel(null);delete gm.S['chestGrid'+o.id];}if(isXMach(o)){if(Object.values(o.inv||{}).some(Boolean)||Object.values(o.out||{}).some(Boolean)||o.job){no('Empty this machine first');return;}if(gm.xmId===o.id){if(isOn('machine'))panel(null);gm.xmId=null;}}if(fitN(kindOf(o))<1){no('No room in your backpack');return;}const nw=gm.S.wires.length;regrid(()=>{gm.S.objs=gm.S.objs.filter(b=>b!==o);});give(kindOf(o),1);give('cable',nw-gm.S.wires.length);relayout();sfx('drop');puff(o.x+o.w/2,o.y+o.h,'#cfc8dc',8);save();hud();}
else{flip(cmd);openMenu(id);}}

export function need(id,cmd){if(!id)return;
if(id.startsWith('ore:')){
 const i=+id.slice(4),n=gm.NODES[i];if(!n||n.dead){hideCtx();return;}
 if(cmd==='clearAsk'){$('ctx').innerHTML=`<div id="cstat"></div><button style="background:#942f44;border-color:#ff8590" data-cmd="clearYes">Confirm · no respawn</button><button data-cmd="clearCancel">Cancel</button>`;ctxStats();return;}
 hideCtx();if(cmd==='clearYes')addTask({k:'ore',i,clear:true,ox:n.x,oy:n.y});return;
}hideCtx();if(!P.cur&&!P.lock&&!P.path.length&&near(id))use(id,cmd);else{P.queue=[];P.cur=null;P.path=[];addTask({k:'use',id,cmd,i:id+cmd});}}

export function flip(k){const [a,i]=k.split(':');if(i===undefined)gm.S.sw[a]=(gm.S.sw[a]+1)%3;else{const p=gm.S.plots[+i],f=a==='lamp'?'l':'d';p[f]=((p[f]??1)+1)%3;}sfx('switch');save();hud();}

export function hideCtx(){gm.menuId=null;$('ctx').style.display='none';$('ctx').innerHTML='';}

// how something is doing: a title, rows of [label, value], and a bar from 0 to 1 where that helps
export function statsOf(id){if(id.startsWith('ore:')){const i=+id.slice(4),n=gm.NODES[i];return {t:ITEMN[n.k],rows:[['Left to mine',nodeLeft(i)],['After clearing','Buildable forever']]};}const kw=v=>Math.round(v*600)/10+' kW',pct=v=>Math.round(clamp(v,0,1)*100)+'%',o=obj(id),nm=isBelt(id)?'belt':isRm(id)?ITEMN[itemKey(id)]||'Room':nameOf(id),t=nm[0].toUpperCase()+nm.slice(1),out=(rows,bar,c)=>({t,rows,bar,c}),link=()=>['Cable',gm.LINK.has(id)?'Connected':'Not connected'];
const run=k=>{const M=MACH[k],i=busyWith(k);return i?gm.lampsOff?'No power':'Making '+ITEMN[M.make[i]].toLowerCase():'Idle';},job=()=>gm.S.job?gm.lampsOff?'No power':`Printing${(gm.S.job.n||1)>1?' '+(gm.S.job.done+1)+'/'+gm.S.job.n:''}, ${Math.ceil(gm.S.job.t)}s left`:'Idle';
if(isBelt(id))return out([['Carrying',gm.S.bits[id.slice(5)]!==undefined?'Ice':'Nothing']]);
if(/^p\d/.test(id)){const p=gm.S.plots[+id.slice(1)];if(p.x)return out([['Plants','Withered, clear the bed']]);if(!p.c)return out([['Growing','Nothing planted']]);const w=trouble(p);
return out([['Growing',CROPS[p.c].n],['Grown',pct(p.g)],['Water',pct(p.m)],['Health',pct(p.h??1)],...(w.length?[['Needs help',w.map(k=>WHY[k]).join(', ')]]:[])],p.g,'#9df08a');}
if(id==='ship'&&landerHere())return out([['Status','Landed, out of fuel'],['Can be recycled',landerWhy()?'Not yet':'Yes, for iron, copper, wafers and alloy'],...(gm.S.rocket==='order'?[['New rocket','Arriving soon']]:[])]);
if(isChest(o)){const n=usedCells(o.items||{},'chest');return out([['Slots',n+' / '+capacities[o.k]],['Storage','Local only']],n/capacities[o.k],'#8fdcf2');}
if(isXMach(o)){const d=XMETA[o.k],k=o.k==='xprinter'?o.job:busyX(o);return out([['Status',!gm.LINK.has(id)?'Not connected':gm.lampsOff?'No power':o.k==='xprinter'?(k?'Printing':'Idle'):(k?'Making '+ITEMN[d.make[k]].toLowerCase():'Waiting')],['Uses',(k&&!gm.lampsOff?d.kw:0)+' kW'],['Input',Object.values(o.inv||{}).reduce((a,v)=>a+v,0)],['Output',Object.values(o.out||{}).reduce((a,v)=>a+v,0)]],o.k==='xprinter'?(k?(o.job.done+(1-Math.max(0,Math.min(1,o.job.t/8))))/o.job.n:0):(k?(o.prog||0):0),k&&!gm.lampsOff?'#ffb347':'#6d6886');}
if(o){if(o.k==='solar')return out([['Making now',kw(genOf(o,daylight()))],['In full sun',kw(genOf({...o,dust:0},1))],['Lost to dust',pct((o.dust||0)*.55)],link()],genOf(o,daylight())/genOf({...o,dust:0},1),'#ffe08a');
if(o.k==='bat')return out([['Stored',`${Math.floor(o.e)}/${capOf(o)} kWh`],['Level',pct(o.e/capOf(o))],...(gm.LINK.has(id)?[['Whole base',(gm.net+pedalling()>=0?'+':'')+kw(gm.net+pedalling())]]:[]),link()],o.e/capOf(o),'#9df08a');
if(o.k==='rtg')return out([['Making now',kw(genOf(o,1))],link()]);
if(o.k==='miner'){const i=nodeUnder(o);return out([['Status',rigText(o).replace('Ice rig, ','')],['Ice in the patch',i<0?0:nodeLeft(i)],link()]);}
if(o.k==='shelter')return out([['Stored power',`${Math.floor(gm.S.power)}/${powerCap()} kWh`],['Reactor',kw(genOf(o,1))],['Printer',job()],['Furnace',run('furnace')]],gm.S.power/powerCap(),'#9df08a');
return out(o.k==='pole'?[['Cables',gm.S.wires.filter(w=>w.includes(id)).length],link()]:indoorB(o)?[]:[link()]);}
if(MACH[id]){const i=busyWith(id);return out([['Status',run(id)],['Uses',i&&!gm.lampsOff?MACH[id].kw+' kW':'0 kW']],i?gm.S.prog[id]||0:0,'#ffb347');}
if(id==='wtank')return out([['Water',`${Math.floor(gm.S.water)}/${waterCap()}`],['Level',pct(gm.S.water/waterCap())]],gm.S.water/waterCap(),'#8fdcf2');
if(id==='melt'){const on=gm.S.ice>0&&live('melt')&&!gm.lampsOff&&piped('melt','wtank')&&gm.S.water+2<=waterCap();return out([['Ice',gm.S.ice],['Status',!piped('melt','wtank')?'No pipe':on?'Melting':gm.S.ice&&gm.lampsOff?'No power':'Idle'],['Water tank',`${Math.floor(gm.S.water)}/${waterCap()}`]],on?gm.S.melt:0,'#8fdcf2');}
if(id==='o2gen')return out([['Pressure',gm.S.bar.toFixed(2)+' bar'],['Set to',gm.S.setbar.toFixed(1)+' bar'],['Status',gm.genOn?'Making oxygen':gm.S.bar<.5||!o2Can()?airWhy().replace(/\.$/,''):'Holding pressure'],['Uses',gm.genOn?O2KW+' kW':'0 kW']],gm.S.bar/1.2,gm.S.bar<.5?'#ff7468':'#8bd66f');
if(id==='print')return out([['Status',job()],['Prints waiting',ALL.reduce((a,k)=>a+(gm.S.out[k]||0),0)]],jobP(),'#ffb347');
if(id==='lab')return out([['Status',gm.S.res?gm.lampsOff?'No power':`Studying, ${Math.ceil(gm.S.res.t)}s left`:'Idle']]);
if(id==='store')return out([['Items stored',ALL.reduce((a,k)=>a+(gm.S.mat[k]||0),0)]]);
if(id==='bike')return out([['Makes',kw(PEDAL)+' while you pedal']]);
if(id==='rover')return out([['Load',`${V.load}/${hasHangar()?16:8} crops`],['Status',!live('rover')?'Switched off':gm.lampsOff?'No power':V.load?'Harvesting':'Looking for ripe crops']]);
if(id==='lock'||isRm(id))return out([['Air inside',gm.S.bar.toFixed(2)+' bar'],['Breathable',gm.S.air>=.5?'Yes':'No'],...(isRm(id)?[['Uses','0.3 kW']]:[])],gm.S.bar/1.2,gm.S.bar<.5?'#ff7468':'#8bd66f');
return out([]);}

export function ctxStats(){if(!gm.menuId||gm.arr)return;if(/^g\d/.test(gm.menuId)&&!obj(gm.menuId)){hideCtx();return;}const el=$('cstat');if(!el)return;const d=statsOf(gm.menuId);
setHTML(el,`<b>${d.t}</b>${d.bar===undefined?'':`<div class="wide">${mini(d.bar,d.c)}</div>`}${d.rows.map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join('')}`);placeCtx(gm.menuId);}

export function openMenu(id){if(gm.arr)return;hideCtx();$('tip').style.display='none';gm.menuId=id;$('ctx').innerHTML='<div id="cstat"></div>'+menuHTML(id);ctxStats();sfx('tap');}


export function flags(id,on){if(on)delete gm.S.off[id];else gm.S.off[id]=1;if(id==='print')gm.S.up.printer=on;if(id==='lab')gm.S.up.lab=on;if(id==='rug')gm.S.up.rug=on;if(MACH[id])gm.S.up[id]=on;if(id==='store')gm.noStore=false;}

// closing a window that was opened from the shelter goes back to the shelter's menu
export function goBack(){panel(P.in==='pod'&&['store','craft','machine'].some(isOn)?'pod':null);}

export function panel(id){gm.gz=null;if(id)gm.S.did[id]=1;$('itip').style.display='none';gm.hand=null;quick(false);endMove(false);gm.wire=null;hideCtx();for(const p of ['shop','settings','power','craft','build','tech','rocket','hopper','chest','map','inv','store','melter','machine','atmo','pod','help','dev'])$(p).classList.toggle('on',p===id&&!$(p).classList.contains('on'));$('tip').style.display='none';hud();}

export function mute(k='ma'){gm.S[k]=gm.S[k]?0:1;if(k==='mm'&&!gm.S.mm)gm.S.ma=0;vol();save();quickMenu();}

export function quickMenu(){const st=on=>`<b class="${on?'':'no'}">${on?'On':'Off'}</b>`;setHTML($('quick'),`<button data-q="mm">${ic('note')}Music${st(!gm.S.ma&&!gm.S.mm)}</button><button data-q="ma">${ic('snd')}All sound${st(!gm.S.ma)}</button><button data-q="pause">${ic('pause')}Pause</button><button data-q="more">${ic('gear')}More settings</button>`);}

export function quick(on){if(on&&document.querySelector('.panel.on'))panel(null);$('quick').classList.toggle('on',on);$('bset').setAttribute('aria-expanded',on);if(on)quickMenu();}


// the slot under the pointer, with the held item centred on it
export function slotAt(cx,cy,k){const at=document.elementFromPoint(cx,cy),st=at&&at.closest('[data-tostore]');if(st){const r=st.getBoundingClientRect();return{b:'stock',x:k,y:0,w:1,h:1,left:r.left,top:r.top,width:0,height:0};}const el=at&&at.closest('.inv[data-box]');if(!el)return null;const b=el.dataset.box,B=BOX[b],r=el.getBoundingClientRect();if(B.g&&GEAR[k]){const q=el.querySelector(`[data-cell="gear,${GEAR[k]},0"]`).getBoundingClientRect();return{b,x:GEAR[k],y:0,w:1,h:1,left:q.left,top:q.top,width:q.width,height:q.height};}if(B.v)return{b,x:'',y:0,w:1,h:1,left:r.left,top:r.top,width:r.width,height:r.height};const W0=B.w(),H0=B.n()/W0,pw=(r.width-11)/W0,ph=(r.height-11)/H0,[w,h]=dim(k),x=clamp(Math.round((cx-r.left-7)/pw-w/2),0,Math.max(0,W0-w)),y=clamp(Math.round((cy-r.top-7)/ph-h/2),0,Math.max(0,H0-h));
return{b,x,y,w,h,left:r.left+7+x*pw,top:r.top+7+y*ph,width:w*pw-3,height:h*ph-3};}

export function showDrop(cx,cy){const d=$('drop'),c=gm.hand?slotAt(cx,cy,gm.hand.k):null,at=document.elementFromPoint(cx,cy);document.querySelectorAll('.sink').forEach(s=>s.classList.toggle('over',!!(at&&at.closest&&at.closest('[data-tostore]'))));d.style.display=c&&c.b!=='stock'?'block':'none';if(!c||c.b==='stock')return;
for(const k of ['left','top','width','height'])d.style[k]=c[k]+'px';const on=overlaps(gm.S[BOX[c.b].l]||[],c.x,c.y,c.w,c.h),s=on[0];d.classList.toggle('no',!BOX[c.b].ok(gm.hand.k)||on.length>1||(!!s&&(s.k===gm.hand.k?s.n>=maxN(s.k,c.b):!canSwap(gm.hand.b,c.b,s))));}

export function putBack(from){if(gm.hand&&from&&!BOX[gm.hand.b].v){const [w,h]=dim(gm.hand.k),B=BOX[gm.hand.b],W0=B.w(),l=gm.S[B.l]||(gm.S[B.l]=[]);if(from[0]+w<=W0&&from[1]+h<=B.n()/W0&&!overlaps(l,from[0],from[1],w,h).length)l.push({k:gm.hand.k,n:gm.hand.n,x:from[0],y:from[1]});}gm.hand=null;$('drop').style.display='none';save();hud();}


export function itemTip(e){const el=$('itip'),c=!gm.hand&&!gm.dragI&&e&&e.target.closest&&e.target.closest('.panel [data-cell]');let h='';
if(c){const [b,x,y]=cellOf(c.dataset.cell);let k,n;if(BOX[b].g){k=wornIn(x);n=1;if(!k)h=`<b>${GSLOT[x][0]} slot</b><small>Empty</small>`;}else if(BOX[b].v){k=x;n=k?BOX[b].o()[k]||0:0;}else{const q=overlaps(gm.S[BOX[b].l]||[],x,y,1,1)[0];if(q){k=q.k;n=q.n;}}
if(k)h=`<b>${ITEMN[k]}${n>1?' x'+n:''}</b><small>${INFO[k]||(FURNI[k]||STK[k]?'Place it from your backpack.':'')}</small>`;}
el.style.display=h?'block':'none';if(!h)return;if(el._h!==h){el._h=h;el.innerHTML=h;}const w=el.offsetWidth,q=el.offsetHeight,X=e.clientX+16,Y=e.clientY+18;el.style.left=(X+w>innerWidth-6?e.clientX-w-12:X)+'px';el.style.top=(Y+q>innerHeight-6?e.clientY-q-12:Y)+'px';}

export function modal(title,lines,btn){const m=$('modal');m.style.display='flex';m.innerHTML=`<div class="box"><h1>${title}</h1>${lines.map(l=>`<p>${l}</p>`).join('')}<button class="big" id="ok">${btn}</button></div>`;$('ok').onclick=()=>{m.style.display='none';audio();gm.started=true;gm.lastF=performance.now();};}

