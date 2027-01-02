// js/ui.js - Little Moon Farm: windows, HUD, inventory, context menus and panels
import { drink, fillOf, hasRoom, pipeline, supplies, supplyAt, supplyOf, waterIn, waterText } from './water.js';
import { gm } from './state.js';
import { $, clamp, hit, mini, over, rectDist, setHTML, versionText } from './core.js';
import { AFTER, ALL, BELTS, GLASS, PANES, MIXES, RIG, isRig, podFurnT, podOff, podPace, podQuick, wired, BOX, CROPS, FROM, FULL, FURNI, GEAR, GSLOT, INFO, INST, ITEMN, KEYS, LEAK, MACH, O2KW, PACKS, PART, PRE, RECIPES, RGRP, SHOP, STEPS, STK, TAG, WHERE, WHY, airMax, bagCap, bagCells, bagN, beds, busyWith, canDoff, canPay, canPlace, capOf, cellOf, cellsOf, crateItems, daylight, dim, fitN, fitsNow, genOf, hasPrinter, have, hopCap, hopN, ic, keeps, kindOf, known, leftIn, live, lvl, maxN, mode, overlaps, owns, powerCap, recIcon, recState, recipeName, rtgNow, SEEDS_PER, seedOf, sellOf, spr, up, usedCells, wornIn, jobP, jobLeft, atPod, station, boxAt, setStation, single, elsewhere, SELLS } from './data.js';
import { CYCLE, DAY, clockText, countText, dayOf, timeText } from './time.js';
import { settingsPage, togglePreference } from './preferences.js';
import { audio, sfx } from './audio.js';
import { floorButton, roomHint, roomTitle, setPanes } from './rooms-ui.js';
import { boxOnFloor, groups, paned, partsOf, roomOf } from './rooms.js';
import { airGain,SOIL, atHome, bedLike, canHold, cropWhy, domeWhy, emptyPlot, foodFor, foodWhy, grownUp, isLight, lightInfo, lightsOver, manyOf, nextOf, onVine, selfWaters, spot, spots, isPlanter, yieldOf, isFarmer, isPicker, isSower, isCart, isPc, knowsAuto, autoOn, flipAuto} from './plots.js';
import {PICK_KW,PICK_S,currentPicker,pickerInfo,pickerState,pickerText,pickersOver} from './picker.js';
import {PER_CROP,SOW_KW,SOW_S,bindSower,currentSower,keepLeft,leftText,sowerInfo,sowerState,sowerText,sowersOver,supply} from './sower.js';
import {CART_KW,CART_LOAD,CART_WAIT,bindCart,cargoText,cartHome,cartIn,cartLoad,cartState,cartText,chestsBeside,currentCart} from './farmcart.js';
import {PC_KW,currentPc,forgetPc,pcOf,pcText,sowersOf} from './farmpc.js';
import {isPcCmd,pcCmd,pcPanel,pcRow} from './farmpc-ui.js';
import {GPC,currentGasPc,gasPcText,isGasPc,keepRules} from './gas-pc.js';
import {gasPcCmd,gasPcPanel} from './gas-pc-ui.js';
import { fuelCost, serviceText, serviceWhy } from './flights.js';
import {CABLE, padTank, ITEMS, along, cableLen, floorOK, freeNear, freeSpot, hereNet, inLock, inRoom, indoorB, indoors, isBelt, isRm, item, mountOf, netInfo, nodeUnder, rigPatch, obj, owned, reachOK, rebuild, regrid, relayout, remap, rmAt, rmRect, tileRect, wallRect, landerHere, rocketDown, rocketRect, HULL, tanks, plugs, reach, turns} from './world.js';
import {BREED,KINDS,breed,breedable,breedText,breedWhy,bredText,bredTo,currentBreeder,isBred,isBreeder} from './breeding.js';
import {knowsSeeds,seedText,seedsFrom,seedsWhy} from './seeds.js';
import {isXMach,mixCost,mixOf,currentXM,xProgress,XDEF as XMETA,givesOf,procOf,procs,busyX,makes,waitsFor,ensureX,bindOut,startXPrint,pressPrint,xRecipeFor,loopRecipe,missingPrint,xInputBox,xOutputBox} from './machines.js';
import { save } from './save.js';
import { COZY, isCozy } from './cozy.js';
import { isPinned, pinButton, pinCard, pinCmd } from './pins.js';
import { RECYCLE, fitText, fullText, isRecycler, keepPend, keptText, pendText, recyclerFit, recyclerState, recyclerWorks, recyclers } from './recycler.js';
import { SCRUB, boostText, levelIn, places, scrubWorks, scrubbers } from './co2.js';
import { LIQUEFY, cryoTanks, isCooling, liqWorks, liquefiers } from './cryo.js';
import { FILTER, GAS, isFilter, canFlip, cutPipes, gasDevs, isGasDev, isGasTank, isCell, isPump, isSplitter, longPipes, keepGas, keptGas, pipesOn, portName, pumpWorks, currentGas, gasFill, pctText } from './gas.js';
import { monitorPart } from './atmo.js';
import { coldWarning, flipGas, flipLabel, padFacts, padLine, padPart, servicePart, fuelLevel, fuelPipes, fuelStatus, gasCmd, gasPanel, gasRows, liningRow } from './gas-ui.js';
import { burnWorks, isBurner } from './gas-furnace.js';
import { SPLIT, airLasts, airStored, splitWorks, splitters, vents } from './electro.js';
import { MIXER, mixWorks, mixers } from './gas-mix.js';
import { cellWorks, cells } from './fuel-cell.js';
import { benchView, hasAI, installAI, labKW, labKWh, labLeft, startProject } from './bench.js';
import { closeSeeds, seedBar } from './seed-bar.js';
import { buildPanel, buildReset, carryBar } from './build-menu.js';
import { look, mapPanel } from './map.js';
import { KEPT, PODFURN, RESERVE, UNIT, chargeOf, energyText, powerText, storedText } from './units.js';
import { balanceMeter, gasMeter, gasName, makeMeter, meters, powerMeter, useMeter } from './meter.js';
import { flowGraph, gasNetworks, historyBack, historyPanel, kindName, openHistory } from './history.js';
import { closeRanges, openRanges, setRange } from './range-pick.js';
import { PRINT_KW, baseLoss, chargeSign, makeSign, powerRow, useSign } from './flows.js';
import { node } from './terrain.js';
import { currentCrate, dropCrate } from './salvage.js';
import { dropOrder, extra, linkOf, linkState, printLink, sendBack, wanted } from './mach-link.js';
import { isLinkCmd, linkCmd, linkRow } from './link-ui.js';
import { driveId, driveUse, drivesIn, fill, isData, isDrive, isRack, rackUse } from './digital.js';
import { linksOf, longLinks, relinkData } from './datanet.js';
import { devCmd, devPanel, devRows, isDevCmd } from './digital-ui.js';
import { flowBar, flowRows, hasBelts, toggleFlow } from './flow.js';
import { termReset } from './terminal.js';
import { portReset, portRow } from './port-ui.js';
import { isPort } from './ports.js';
import { benchCmd, openTree, techPanel } from './tree.js';
import { baseFed, pct, podState, CAT, P, PEDAL, addTask, airState, atBase, lowAir, nodeLeft, pedalling, piped, pod, powerState, powerWatch, puff, patchLeft, reap, rigState, rigsDigging, flown, rocketBack, trouble } from './sim.js';
import { devRender } from './dev.js';
import { scannerPanel } from './scout.js';
import { closeMarks, markCmd, openMark, placingMark } from './marks.js';
import { bayRows, buggyCmd, chargeText, chargerFor, driveBar, driving, garagePanel, trunkPanel } from './buggy.js';
import { ofKind } from './vehicles.js';
import { escH, guide } from './guide.js';
import { guideCmd, helpPanel, openGuide } from './field-guide.js';
import { missionsPanel } from './missions.js';
import { ctxRect, endMove, gasOf, itemKey, layPlan, liftBelt, linksLeft, padBusy, startLay, startMove } from './input.js';

const BYHAND='Carry drives by hand to a rack or a chest';
export const say=t=>{gm.sayT=gm.clock;gm.sayTx=t;sfx('no');hud();};
// make the slot layout match what is really carried
export function tidy(b){if(BOX[b].v){if(gm.hand&&gm.hand.b===b){gm.hand.n=Math.min(gm.hand.n,BOX[b].o()[gm.hand.k]||0);if(gm.hand.n<1)gm.hand=null;}return[];}const B=BOX[b],o=B.o(),W0=B.w(),H0=B.n()/W0,held=k=>gm.hand&&gm.hand.b===b&&gm.hand.k===k?gm.hand.n:0;let l=[],full=false;for(const s of gm.S[B.l]||[]){const [w,h]=dim(s.k);if(s.n>0&&s.x>=0&&s.y>=0&&s.x%1===0&&s.y%1===0&&s.x+w<=W0&&s.y+h<=H0&&!overlaps(l,s.x,s.y,w,h).length)l.push(s);}for(const s of l)s.n=Math.min(s.n,maxN(s.k,b));
const keys=[...new Set([...ALL,...drivesIn(o),...l.map(s=>s.k),...(gm.hand&&gm.hand.b===b?[gm.hand.k]:[])])];
for(const k of keys){let d=(o[k]||0)-held(k)-l.reduce((a,s)=>a+(s.k===k?s.n:0),0);
for(let i=l.length-1;i>=0&&d<0;i--)if(l[i].k===k){const m=Math.min(l[i].n,-d);l[i].n-=m;d+=m;}if(d<0&&held(k)){gm.hand.n+=d;if(gm.hand.n<1)gm.hand=null;}l=l.filter(s=>s.n>0);
for(const s of l)if(s.k===k&&d>0){const m=Math.min(d,maxN(k,b)-s.n);s.n+=m;d-=m;}
while(d>0){const p=freeSpot(l,k,W0,H0);if(!p){full=true;break;}const n=Math.min(d,maxN(k,b));l.push({k,n,x:p[0],y:p[1]});d-=n;}}
if(full){l=[];if(gm.hand&&gm.hand.b===b)gm.hand=null;for(const k of keys.sort((a,c)=>cellsOf(c)-cellsOf(a))){let d=o[k]||0;while(d>0){const p=freeSpot(l,k,W0,H0);if(!p)break;const n=Math.min(d,maxN(k,b));l.push({k,n,x:p[0],y:p[1]});d-=n;}}}
return gm.S[B.l]=l;}

// move the count of an item from one container to another
export function xfer(a,b,k,n){if(a===b||n<1)return;const A=BOX[a].o(),B=BOX[b].o();if(isDrive(k)&&!(A[k]>=n))return;A[k]-=n;B[k]=(B[k]||0)+n;if(isDrive(k)&&A[k]<1)delete A[k];if(b==='melt')gm.S.st.melt+=n;if(b==='hold'){gm.S.pad+=n*sellOf(k);gm.S.st.sold+=n;}if(a==='hold'){gm.S.pad-=n*sellOf(k);gm.S.st.sold-=n;if(!gm.S.pad&&!gm.S.buy)gm.S.go=0;}}

// a held item still counts as part of the container it came from, until it is put down
// put gear on, swapping what was there; false when the smaller backpack would overflow
export function wear(k,src){const old=wornIn(GEAR[k])||null;xfer(src,'gear',k,1);if(old)xfer('gear',src,old,1);if(bagCells()>bagCap()){if(old)xfer(src,'gear',old,1);xfer('gear',src,k,1);return false;}return old;}


export function clickGear(z){if(!gm.hand){const k=wornIn(z);if(!k)return;gm.hand={k,n:1,b:'gear'};}
else if(GEAR[gm.hand.k]!==z){sfx('no');return;}else if(gm.hand.b==='gear')gm.hand=null;
else{const src=gm.hand.b,old=wear(gm.hand.k,src);if(old===false){say(FULL);return;}gm.hand=old?{k:old,n:1,b:src}:null;sfx('zip');}
sfx('tap');save();hud();}

export function clickCell(b,x,y,half){const had=!!gm.hand;if(had)tidy(gm.hand.b);if(BOX[b].v){if(had&&!gm.hand)hud();else clickGear(x);return;}const B=BOX[b],l=tidy(b),W0=B.w(),H0=B.n()/W0;if(had&&!gm.hand){hud();return;}
if(!gm.hand){const s=overlaps(l,x,y,1,1)[0];if(!s)return;const n=half?Math.ceil(s.n/2):s.n;gm.hand={k:s.k,n,b,at:[s.x,s.y]};s.n-=n;gm.blankAsk=null;}
else{const [w,h]=dim(gm.hand.k),src=gm.hand.b,X=clamp(x,0,W0-w),Y=clamp(y,0,H0-h),own=B.most?.()<Infinity&&l.filter(q=>q.k===gm.hand.k),on=own?.length?own:overlaps(l,X,Y,w,h),s=on[0];if(!B.ok(gm.hand.k)){sfx('no');return;}if(src==='gear'&&!canDoff(gm.hand.k,b)){say(FULL);return;}
const most=src===b?Infinity:(B.most?.()??Infinity)-(B.o()[gm.hand.k]||0);if(most<1||most<gm.hand.n&&s&&s.k!==gm.hand.k){sfx('no');return;} // each ingredient of a furnace has a slot of its own
if(!s){const n=Math.min(half?1:gm.hand.n,maxN(gm.hand.k,b),most);l.push({k:gm.hand.k,n,x:X,y:Y});xfer(src,b,gm.hand.k,n);gm.hand.n-=n;}
else if(on.length===1&&s.k===gm.hand.k&&s.n<maxN(s.k,b)){const n=Math.min(half?1:gm.hand.n,maxN(s.k,b)-s.n,most);s.n+=n;xfer(src,b,gm.hand.k,n);gm.hand.n-=n;}
else if(on.length===1&&!half&&s.k!==gm.hand.k&&canSwap(src,b,s)){l.splice(l.indexOf(s),1);l.push({k:gm.hand.k,n:gm.hand.n,x:X,y:Y});xfer(src,b,gm.hand.k,gm.hand.n);xfer(b,src,s.k,s.n);gm.hand={k:s.k,n:s.n,b:src};}
else{sfx('no');return;}
if(gm.hand.n<1)gm.hand=null;}
gm.S[B.l]=l.filter(s=>s.n>0);sfx('tap');save();hud();}

export function canSwap(src,b,s){if(gm.hand.n>maxN(gm.hand.k,b))return false;if(src===b)return true;if(isDrive(gm.hand.k)||isDrive(s.k))return false;if(BOX[src].g||!BOX[src].ok(s.k))return false;if(BOX[src].v)return true;const A=BOX[src],o={...A.o()};if(!A.ok(s.k))return false;o[gm.hand.k]-=gm.hand.n;o[s.k]=(o[s.k]||0)+s.n;return usedCells(o,src)<=A.n();}

// shift-click: send a whole stack across
export function sendCell(b,x,y,to){
if(b==='gear'){const k=wornIn(x);if(!k)return;if(!canDoff(k,to)){say(FULL);return;}if(fitN(k,to)<1){say('No room in your backpack');return;}xfer('gear',to,k,1);sfx('zip');save();hud();return;}
if(to==='gear'){const s=overlaps(tidy(b),x,y,1,1)[0];if(!s)return;if(!GEAR[s.k]){sfx('no');return;}if(wear(s.k,b)===false){say(FULL);return;}sfx('zip');save();hud();return;}
const s=overlaps(tidy(b),x,y,1,1)[0];if(!s)return;const n=BOX[to].ok(s.k)?Math.min(s.n,fitN(s.k,to)):0;if(n<1){if(BOX[to].ok(s.k))say('No room there');else if(isDrive(s.k))say(BYHAND);else sfx('no');return;}s.n-=n;xfer(b,to,s.k,n);sfx('drop');save();hud();}


// a refund: into the backpack, and what does not fit waits in a salvage crate next to you
export function give(k,n){const m=Math.min(n,fitN(k));if(m>0)gm.S.bag[k]=(gm.S.bag[k]||0)+m;if(n>m&&dropCrate({[k]:n-m},P.x,P.y))float('The rest is in a salvage crate',P.x,P.y-34,'#ffe08a');}

export const bagFits=items=>{const o={...gm.S.bag};for(const k in items)o[k]=(o[k]||0)+items[k];return usedCells(o,'bag')<=bagCap();};

// the storage button beside the shelter's printer and furnace
export const sinkBtn=()=>`<button class="sink" data-tostore title="Move to shelter storage" aria-label="Move to shelter storage">${ic('store')}<span>Shelter storage</span></button>`;
export function toSink(){if(!gm.hand)return;const b='sh',k=gm.hand.k;if(isDrive(k)){say(BYHAND);return;}
const n=Math.min(gm.hand.n,fitN(k,b));if(n<1){say('The shelter storage is full');return;}xfer(gm.hand.b,b,k,n);gm.hand.n-=n;if(gm.hand.n<1)gm.hand=null;else say('The shelter storage is full');sfx('tap');save();hud();}


// On a touch screen a tapped item stays in its slot with a border around it; it only comes along with a finger that drags it
export const chosen=()=>gm.touchy&&!!gm.hand&&gm.hand.b!=='dev'&&!gm.toolD&&!(gm.dragI&&gm.dragI.moved);
// where a chosen item is drawn: its own slot, or after a swap any free one. What is left of a split stack stands in for it
function chosenAt(b,l,W0,H0){const h=gm.hand;if(!chosen()||h.b!==b)return null;const [w,q]=dim(h.k),on=h.at?overlaps(l,...h.at,w,q):[],p=h.at&&!on.length?h.at:on.length===1&&on[0].k===h.k?null:freeSpot(l,h.k,W0,H0);return p?{k:h.k,n:h.n,x:p[0],y:p[1],sel:1}:on[0]?{of:on[0]}:null;}
export const boxGrid=b=>{const l=tidy(b),B=BOX[b],W0=B.w(),H0=B.n()/W0;let h='';for(let y=0;y<H0;y++)for(let x=0;x<W0;x++)h+=`<button class="slot" style="grid-area:${y+1}/${x+1}" data-cell="${b},${x},${y}" aria-label="Slot"></button>`;
const c=chosenAt(b,l,W0,H0);for(const s of c&&c.sel?[...l,c]:l){const [w,q]=dim(s.k),sel=s.sel||c&&c.of===s,tip=ITEMN[s.k]+(isDrive(s.k)?', '+driveUse(s.k):s.n>1?` x${s.n}`:'');h+=`<button class="slot it${sel?' sel':''}"${sel?' aria-pressed="true"':''} style="grid-area:${s.y+1}/${s.x+1}/span ${q}/span ${w}" data-cell="${b},${s.x},${s.y}" aria-label="${tip}">${ic(s.k)}${isDrive(s.k)?`<b>#${driveId(s.k)}</b>`:s.n>1?`<b>${s.n}</b>`:''}</button>`;}
return`<div class="inv" data-box="${b}" style="grid-template-columns:repeat(${W0},minmax(0,52px))">${h}</div>`;};

export function gearGrid(){return`<div class="inv" data-box="gear" style="grid-template-columns:repeat(4,minmax(0,52px))">${Object.keys(GSLOT).map(z=>{const w=wornIn(z),sel=!!w&&chosen()&&gm.hand.b==='gear'&&gm.hand.k===w,k=w&&(sel||leftIn('gear',w)>0)?w:null,[name,ghost]=GSLOT[z],tip=k?ITEMN[k]+', in use':name+' slot, empty';return`<button class="slot ${k?sel?'sel':'':'ghost'}" data-cell="gear,${z},0" aria-label="${tip}">${ic(k||ghost)}</button>`;}).join('')}</div>`;}

export function meltPanel(){const sup=supplyOf('melt'),full=sup.length>0&&!hasRoom(sup,2),run=gm.S.ice>0&&sup.length>0&&!full&&live('melt')&&!gm.lampsOff,why=!gm.S.sw.melt?'Switched off':!piped('melt','wtank')?'No pipe to the water tank':!gm.S.ice?'Waiting for ice':full?'The water tank is full':!live('melt')?'Waiting for the sun':gm.lampsOff?'No power':`Melting, 2 water in ${timeText(Math.max(1,Math.ceil((1-gm.S.melt)*4/(gm.pace||1))))}`;
setHTML($('meltstat'),`<p>${why}</p><div class="wide">${mini(gm.S.ice?gm.S.melt:0,run?'#8fdcf2':'#6d6886')}</div><p>${ic('water')} ${sup.length?waterText(sup)+' water':'no tank'}</p>${powerRow('melt')}`);
setHTML($('meltinv'),`<div class="pair">${slotGroup('melt','Ice')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,gm.S.bag.ice?'iceall':'','Add all ice')}</div>${handBar(HINT)}`);
setHTML($('meltsw'),`${cap('Power')}<div class="seg">${[[0,'Off'],[1,'On'],[2,'Sun only']].map(([v,t])=>`<button class="${gm.S.sw.melt===v?'on':''}" data-x="meltsw:${v}" aria-pressed="${gm.S.sw.melt===v}">${t}</button>`).join('')}</div>`);}

// the backpack holds only one of the two starter items, so say which one to take first
const kitText=()=>'Your starter kit. '+(!gm.S.cargo.shelter?'You can put the shelter and the printer back in here.':gm.S.bag.printer?'Put the printer back to make room for the shelter. You need the shelter first.':'Take the shelter first and set it up, then come back for the printer.');
// one window for the lander cargo, the shelter storage and salvage crates
export function storePanel(){const ship=gm.st==='ship',salv=gm.st==='salv',b=ship?'cargo':salv?'salv':'sh',used=usedCells(BOX[b].o(),b);$('store').querySelector('h2').textContent=ship?'Lander cargo':salv?'Salvage crate':'Shelter storage';
setHTML($('storeinfo'),`${ship||salv?`<p><small>${ship?kitText():'What did not fit in your backpack, or what you ordered from Earth. The crate goes away once it is empty. You can only take things out.'}</small></p>`:''}${slotGroup(b,salv?'Contents':`${ship?'Cargo':'Shelter'} ${used}/8`,salv&&used?'salvall':'','Take all')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,b==='sh'&&bagN()?'shall':'','Store all')}${handBar(HINT)}`);}

export function handBar(hint){if(gm.touchy&&hint===HINT)hint='Drag items across, or tap one and then a slot.';const k=gm.hand&&gm.hand.b!=='dev'&&gm.hand.k,mine=k&&gm.hand.b==='bag';return`<div class="act">${gm.clock-gm.sayT<4?`<span>${gm.sayTx}</span>`:''}${k?`<span>${ITEMN[k]}${isDrive(k)?` · ${driveUse(k)}`:gm.hand.n>1?` x${gm.hand.n}`:''}</span>${mine&&isDrive(k)&&driveUse(k).startsWith('0 ')?`<button data-x="blank">${gm.blankAsk===k?`Return drive #${driveId(k)} to blank?`:'Return to blank'}</button>`:''}${mine&&canPlace(k)?`<button data-place="${k}">${INST.includes(k)&&k!=='pad'?'Install':'Place'}</button>`:''}${mine&&k==='pipe'?'<button data-pipe>Connect</button>':''}${mine&&k==='gpipe'?`<button data-gpipe ${gasDevs().length?'':'disabled'}>Connect</button>`:''}${mine&&BELTS.includes(k)?`<button data-belt="${k}">Lay it</button>`:''}${mine&&k==='cable'?`<button data-wire ${gm.S.objs.length?'':'disabled'}>Connect</button>`:''}${mine&&k==='dcable'?`<button data-dwire ${gm.S.objs.some(isData)?'':'disabled'}>Connect</button>`:''}${gm.hand.n>1?'<button data-x="half">Put half back</button>':''}${mine&&GEAR[k]&&$('inv').classList.contains('on')?'<button data-x="wear">Put on</button>':''}${mine&&!keeps(k)?'<button data-x="trash">Throw away</button>':''}`:`<small>${hint}</small>`}</div>`;}

export function invPanel(){setHTML($('invinfo'),cap('Upgrades')+gearGrid()+cap(`Items ${bagCells()}/${bagCap()}`)+boxGrid('bag')+handBar('Drag items where you want them, drop a part on the map to build it, or put gear in an upgrade slot.'));}

export function showHand(){const el=$('hand'),H=gm.hand&&!chosen()?gm.hand:(gm.bayD&&gm.bayD.moved?{k:gm.bayD.k,n:1}:gm.digD&&gm.digD.moved?gm.digD:null);el.style.display=H?'block':'none';if(!H)return;const [w,h]=dim(H.k);setHTML(el,`<img alt="" src="${spr(H.k).toDataURL()}" style="width:${w*44}px;height:${h*44}px">${H.n>1?`<b>${H.n}</b>`:''}`);}

// after loading: whatever no longer fits in the backpack or the printer waits in a salvage crate
export function settle(){const over={},trim=(b,o)=>{while(usedCells(o,b)>BOX[b].n()){const k=Object.keys(o).filter(k=>o[k]>0&&!isDrive(k)).sort((x,y)=>o[y]-o[x])[0];if(!k)break;const n=Math.min(o[k],maxN(k,b));o[k]-=n;over[k]=(over[k]||0)+n;}};trim('bag',gm.S.bag);trim('stock',gm.S.mat);dropCrate(over,P.x,P.y);
// a drive only leaves the backpack for a spot you can walk to
for(const k of drivesIn(gm.S.bag)){if(usedCells(gm.S.bag,'bag')<=bagCap()||!dropCrate({[k]:1},P.x,P.y,true))break;delete gm.S.bag[k];}}

export function float(txt,x,y,col){const d=document.createElement('div');d.className='float';d.textContent=txt;d.style.left=clamp((x-gm.camX)/gm.VW*100,$('wrap').clientWidth<600?22:8,$('wrap').clientWidth<600?78:92)+'%';d.style.top=(y-gm.camY)/gm.VH*100+'%';if(col)d.style.color=col;$('wrap').append(d);setTimeout(()=>d.remove(),1450);}

export function no(txt){float(txt,P.x,P.y-20,'#ffc2b0');sfx('no');}


export const line=(k,sub,btn)=>`<div class="item">${ic(k)}<div>${ITEMN[k]}<small>${sub}</small></div>${btn}</div>`;

// Keep keyboard order and visual order together even when a pair wraps.
const slotGroup=(box,title,action,label)=>`<div class="slotgroup">
  <div class="cap">${title}</div>${boxGrid(box)}
  ${action?`<div class="cap"><button data-x="${action}">${label}</button></div>`:''}
</div>`;
export const cap=(t,x,label)=>`<div class="cap"><span>${t}</span>${x?`<button data-x="${x}">${label}</button>`:''}</div>`;

export const HINT='Drag items across. Shift-click sends a whole stack, right-click takes half.';

// recycling the first rocket: your base must stand on its own, and its cargo hold must be empty
export function landerWhy(){if(!landerHere())return 'The lander is already gone.';
if(!gm.S.rooms.length||gm.S.lockOff)return 'Build a base with an airlock first.';if(gm.S.air<.5)return 'Fill your base with air first.';
if(P.in==='ship')return 'Step out of the rocket first.';if([gm.S.hold,gm.S.cargo].some(o=>Object.values(o||{}).some(v=>v>0)))return 'Empty the cargo hold first.';return '';}
export function recycleLander(){if(!landerHere())return;const w=landerWhy();if(w){no(w);return;}
if(P.in==='ship')P.in=null;panel(null);hideCtx();
gm.S.rocket='gone';gm.S.rkt=0;if(up('pad')){gm.S.rocket='order';gm.S.rkt=10;}

relayout();dropCrate({ironbar:6,wafer:2,copperbar:2,talloy:2},108,200);sfx('drop');puff(108,186,'#d9d3e6',26,-16);float(gm.S.rocket==='order'?'Parts are in the crate. A rocket is on its way!':'Lander recycled. The parts are in the crate',108,150,'#c9f29b');save();hud();}
const quickText=()=>`${MACH.furnace.t/PODFURN.t}× faster for now, until your base has its own furnace`,quickLine=()=>podQuick()?`<p><small>Starter speed: ${quickText()}.</small></p>`:'';
export function podWhy(){return!gm.S.rooms.length||gm.S.lockOff?'Build a base with an airlock first.':gm.S.air<.5?'Fill your base with air first.':!up('printer')?'Set up the 3D printer in your base first.':!up('furnace')?'Set up a furnace in your base first.':gm.S.sh.job?'Wait for the shelter to finish printing.':['mat','out','fin','fout'].some(b=>Object.values(gm.S.sh[b]).some(v=>v>0))?'Empty the shelter first: its storage, printer and furnace.':'';}

export function podPanel(){const w=podWhy(),b=(k,i,t)=>`<button class="tool" data-x="pod:${k}">${ic(i)}<span>${t}</span></button>`,j=gm.S.sh.job,job=j?`Printing${(j.n||1)>1?' '+(j.done+1)+' of '+j.n:''}, ${secsLeft(j.t,podPace())} left. `:'',f=busyWith('furnace',gm.S.sh)?'Furnace running. ':'';
setHTML($('podinfo'),`<p>Your suit refills while you are inside. Stored: ${gm.podNet?storedText(netInfo(gm.podNet).e,netInfo(gm.podNet).cap):storedText(gm.S.power,powerCap())}.${podOff()?' No power for the machines.':''}</p>${meters(makeSign('g'+pod().id),useSign('g'+pod().id))}${gm.podNet?'<p><small>No cable to your base: the shelter and the base each have their own power.</small></p>':''}<p><small>${job}${f}${job||f?'':'The machines are idle.'}</small></p>${podQuick()?`<p><small>Furnace: ${quickText()}.</small></p>`:''}<div class="podb">${b('store','store','Storage')}${b('craft','printer','3D printer')}${b('furnace','furnace','Furnace')}</div><h3>Recycle</h3><p><small>${w||'Your base can stand on its own. You get back 8 iron plates, 4 copper ingots, 4 wafers and its cables, in a crate outside. Connect your panels to the base afterwards.'}</small></p><button class="go" data-x="pod:recycle" ${w?'disabled':''}>Recycle the shelter</button>`);}

export function recycle(){const o=pod(),w=podWhy();if(!o)return;if(w){no(w);return;}const n=gm.S.wires.length;P.in=null;gm.S.sh.loop=null;panel(null);setStation('base');regrid(()=>{gm.S.objs=gm.S.objs.filter(b=>b!==o);});gm.S.power=Math.min(powerCap(),gm.S.power+(o.e||0));const c={ironbar:8,copperbar:4,wafer:4,cable:n-gm.S.wires.length};relayout();dropCrate(c,o.x+22,o.y+12);sfx('drop');puff(o.x+22,o.y+14,'#e8dcc8',24,-20);float('Shelter recycled. The parts are in the crate',o.x+22,o.y-10,'#c9f29b');save();hud();}

export function rocketPanel(){const idle=gm.RK.s==='idle',goods=SELLS.some(k=>gm.S.bag[k]);
setHTML($('rocketinfo'),`${cap(idle?gm.S.go?'Launching!':'Aboard the rocket':`Back in ${backIn()}, crates wait on the pad`)}${idle?'':backBar()}${servicePart()}${padLine()}${boxGrid('hold')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,goods?'loadall':'','Load all')}${handBar(HINT)}
<div class="foot"><div>${ic('coin')} ${gm.S.pad-fuelCost()}<small>when it returns${fuelCost()?`, after ${fuelCost()} for fuel`:''}${gm.S.buy?', with your order':''}</small></div><button class="launch" data-x="go" ${!gm.S.pad||!idle||gm.S.go?'disabled':''}>LAUNCH</button></div>${padPart()}`);}

import {isChest,currentChest,capacities} from './chests.js';
import {EVERY,INS,SIDES,beltItem,feeds,isOut,isRoute,outFull,pieceDirs,pieceState,portAt,ruleText,rulesOf,setPiece,SORT_KW,smartAt,tierOf} from './belts.js';
import {openSorter,sorterCmd,sorterPanel} from './sorter.js';
function chestPanel(){const o=currentChest();if(!o)return;
 setHTML($('chestinfo'),`${cap(ITEMN[o.k]+' · '+usedCells(o.items,'chest')+'/'+capacities[o.k])}${boxGrid('chest')}${cap('Backpack '+bagCells()+'/'+bagCap())}${boxGrid('bag')}${handBar(HINT)}`);
}
export function hopperPanel(){setHTML($('hopperinfo'),`${slotGroup('hop',`Hopper ${hopN()}/${hopCap()}`,hopN()?'takeall':'','Take all')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,bagN()?'putall':'','Put all in')}${handBar(HINT)}`);}

// anything a recipe asks for
const ingredient=k=>RECIPES.some(r=>r[3].some(c=>c[k]));
export function doX(v,all,pressed=false){const [a,k]=v.split(':'),move=(from,to,n)=>{if(n<1){sfx('no');return 0;}from[k]-=n;to[k]=(to[k]||0)+n;sfx('drop');return n;};
const many=all===true?999:all||1;
if(a==='fg'){guideCmd(v.slice(3));return;}
if(pinCmd(a,k))return;
if(a==='wear'){if(gm.hand&&GEAR[gm.hand.k]&&gm.hand.b==='bag'){clickGear(GEAR[gm.hand.k]);gm.hand=null;hud();}return;}
if(a==='gopen'){gm.S.gx=+k;sfx('tap');save();hud();return;}
if(a==='gskip'){gm.S.mi++;sfx('tap');save();hud();return;}
if(a==='ghide'){gm.S.gh=+k;sfx('tap');if(gm.S.gh)float('Missions are behind the flag at the top',gm.camX+gm.VW/2,gm.camY+60,'#ffe08a');save();hud();return;}
if(a==='shall'){const b=boxAt('stock');let n=0,left=0;for(const i of ALL){if(b==='stock'&&!ingredient(i))continue;const m=Math.min(gm.S.bag[i]||0,fitN(i,b));if(m>0){xfer('bag',b,i,m);n+=m;}left+=gm.S.bag[i]||0;}if(n)sfx('drop');if(left)say(b==='sh'?'The shelter storage is full':'The printer is full');save();hud();return;}
if(a==='salvall'||a==='mbag'){const b=a==='mbag'?boxAt(MACH[gm.curM].out):'salv';let n=0;for(const i of [...ALL,...drivesIn(BOX[b].o())]){const m=Math.min(BOX[b].o()[i]||0,fitN(i));if(m>0){xfer(b,'bag',i,m);n+=m;}}if(n)sfx('drop');else say('No room in your backpack');save();hud();return;}
if(gasCmd(v))return;if(a==='flow'){toggleFlow();return;}if(isDevCmd(a)){devCmd(v);return;}
if(a==='bug'){buggyCmd(k);return;}if(a==='mark'){markCmd(k);return;}
if(a==='pod'){setStation('pod');if(k==='out'){P.in=null;panel(null);sfx('door');save();return;}if(k==='furnace'){gm.xmId=null;gm.curM='furnace';panel('machine');}else if(k==='recycle')recycle();else panel(k);sfx('switch');return;}
if(a==='stab'||a==='smode'||a==='sitem'){sorterCmd(a,k);return;}
if(a==='meltsw'){gm.S.sw.melt=+k;sfx('switch');save();hud();return;}
if(a==='iceall'){const n=Math.min(gm.S.bag.ice||0,fitN('ice','melt'));if(n>0){xfer('bag','melt','ice',n);sfx('drop');}else sfx('no');save();hud();return;}
if(a==='feed'){const b=machineInputBox();for(const i in gm.S.bag){const n=BOX[b].ok(i)?Math.min(gm.S.bag[i],fitN(i,b)):0;if(n>0){xfer('bag',b,i,n);sfx('drop');}}save();hud();return;}
if(a==='bar'){gm.S.setbar=clamp(Math.round((gm.S.setbar+.1*k)*10)/10,.5,1.2);sfx('switch');save();hud();return;}
if(a==='range'){setRange(k,pressed);return;}if(a==='ranges'){openRanges();return;}if(a==='hist'){openHistory(v.slice(5));return;}
if(a==='pick'){gm.selR=k;gm.craftN=1;sfx('tap');hud();return;}
if(isLinkCmd(a)){linkCmd(a,k);return;}
if(isPcCmd(a)){pcCmd(a,k);return;}if(gasPcCmd(v))return;
if(a==='qty'){gm.craftN=k==='max'?9999:Math.max(1,(gm.craftN||1)+(+k));sfx('tap');hud();return;}
if(a==='xrecipe'){const o=currentXM();if(o&&!o.loop&&!wanted(o)){o.recipe=k;sfx('tap');save();hud();}return;}
if(a==='ploop'||a==='pstop'){const o=isOn('machine')?currentXM():null,s=o||station();
if(a==='ploop'){const id=o?o.recipe:gm.selR;if(!s.loop&&(!loopRecipe(id)||wanted(s)))return;s.loop=s.loop?null:id;if(!s.loop&&printLink(s)&&!wanted(s))sendBack(printLink(s));sfx('switch');save();hud();return;}
if(s.job||wanted(s)){s.loop=null;const r=s.job&&RECIPES.find(a=>a[0]===s.job.id);const back=dropOrder(s,r?r[3][Math.min(lvl(r[0]),r[3].length-1)]:{});if(s.job)cancelPrint(s.job,o?xInputBox(o):boxAt('stock'),back);else{sfx('drop');say('Print cancelled');}s.job=null;if(printLink(s))sendBack(printLink(s));save();hud();}return;}
if(a==='mstop'){const o=currentXM(),s=station(),l=o?linkOf('g'+o.id):atPod()?null:linkOf(gm.curM);if(l)delete l.feed;if(cancelWork(machineInputBox())){if(o)o.prog=0;else s.prog[gm.curM]=0;save();hud();}return;}
if(a==='xprint'){const o=currentXM();if(o){if(startXPrint(o)){sfx('switch');save();hud();}else sfx('no');}return;}
if(breedCmd(a,k,pressed))return;
if(a==='xpick'){const o=currentXM()||currentSower();if(o)setPick(o,k);return;}
if(a==='xinbag'){const o=currentSower();if(o&&cancelWork(xInputBox(o))){save();hud();}return;}
if(a==='xfeed'){const o=currentXM()||currentSower();if(!o)return;const b=xInputBox(o);for(const i in gm.S.bag){const n=BOX[b].ok(i)?Math.min(gm.S.bag[i]||0,fitN(i,b)):0;if(n>0){xfer('bag',b,i,n);sfx('drop');}}save();hud();return;}
if(a==='xoutbag'){const o=currentXM()||currentPicker()||currentCart();if(!o||isCart(o)&&!cartHome(o))return;const b=xOutputBox(o),l=isCart(o)?o.items:o.out;let n=0;for(const i in l){const m=Math.min(l[i]||0,fitN(i));if(m>0){xfer(b,'bag',i,m);n+=m;}}if(!n)say('No room in your backpack');sfx('drop');save();hud();return;}
if(a==='half'&&gm.hand){gm.hand.n=Math.ceil(gm.hand.n/2);sfx('tap');}
if(a==='trash'&&gm.hand&&gm.hand.b==='bag'&&!keeps(gm.hand.k)){gm.S.bag[gm.hand.k]-=gm.hand.n;gm.hand=null;sfx('drop');}
const every={loadall:['load',SELLS,gm.S.bag],putall:['put',ALL,gm.S.bag],takeall:['take',ALL,gm.S.hop]}[a];
if(every){const [w,ks,o]=every;for(const c of ks)if(o[c]&&(w==='load'||(w==='put'?fitN(c,'hop'):fitN(c))>0))doX(w+':'+c,true);return;}
if(a==='load'){xfer('bag','hold',k,Math.min(many,gm.S.bag[k]||0));sfx('drop');}
if(a==='back'){xfer('hold','bag',k,Math.min(many,gm.S.hold[k]||0,fitN(k)));sfx('drop');}
if(a==='put')move(gm.S.bag,gm.S.hop,Math.min(many,gm.S.bag[k]||0,fitN(k,'hop')));
if(a==='take')move(gm.S.hop,gm.S.bag,Math.min(many,gm.S.hop[k]||0,fitN(k)));
if(a==='go'&&gm.S.pad&&gm.RK.s==='idle'){gm.S.go=1;sfx('helmet');panel(null);}
if(a==='res')startProject(k);
if(a==='bench'){benchCmd(k);return;}
save();hud();}

// raw ore behind a cost; with stock set, only what is still to be gathered
export function rawOf(cost,stock){cost={...cost};const own=k=>(station().mat[k]||0)+extra(station(),k);for(const k in MIXES)if(cost[k]){const n=cost[k]-(stock?own(k):0);delete cost[k];if(n>0)for(const i in MIXES[k].cost)cost[i]=(cost[i]||0)+MIXES[k].cost[i]*n;}
const o={},S0=station().mat,far=k=>extra(station(),k),have=k=>(S0[k]||0)+far(k)+(gm.S.bag[k]||0);for(const k in cost){let n=cost[k];if(stock)n-=(S0[k]||0)+far(k);if(n<=0)continue;let f=FROM[k]&&FROM[k][2]||1;if(stock&&PRE[k]){for(const p of PRE[k]){if(p==='upow'){n=n*2-have(p);f=1;}else n-=have(p);}}const q=FROM[k]?FROM[k][0]:k;o[q]=(o[q]||0)+Math.max(0,n*f);}
if(stock)for(const q in o){o[q]-=have(q);if(o[q]<=0)delete o[q];}return o;}

// texts for work that runs slower because power is short
const stOff=()=>atPod()?podOff():gm.lampsOff,stPace=()=>atPod()?podPace():gm.pace;
const secsLeft=(s,p=stPace())=>timeText(Math.ceil(s/(p||1))),slow=(p=stPace())=>p<.995?`, running at ${pct(p)}`:'';
// stop a print: every piece that is not finished gives its materials back, to the printer first. back: what already went to the storage
function cancelPrint(j,box,back={}){const r=RECIPES.find(a=>a[0]===j.id);if(!r)return;const c=r[3][Math.min(lvl(j.id),r[3].length-1)],left=(j.n||1)-(j.done||0),o=BOX[box].o();
for(const k in c){const n=c[k]*left-(back[k]||0),m=Math.min(n,fitN(k,box));if(m>0)o[k]=(o[k]||0)+m;if(n>m)give(k,n-m);}sfx('drop');say('Print cancelled, materials returned');}
// empty a machine's input into the backpack
function cancelWork(box){let n=0;for(const k of Object.keys(BOX[box].o())){const m=Math.min(BOX[box].o()[k]||0,fitN(k));if(m>0){xfer(box,'bag',k,m);n+=m;}}if(n)sfx('drop');else no('No room in your backpack');return n>0;}
const stopBtn='<button class="go stop" data-x="mstop" title="Put what is waiting back in your backpack">Cancel</button>';

function loopControl(s,id,off){if(!gm.S.tech.autop||wanted(s)&&!s.loop)return '';const on=!!s.loop,q=loopRecipe(s.loop||id);
if(!on&&!q)return '';
let why='';
if(on){if(!q)why='Recipe unavailable';
else if(off)why='Waiting for power';
else if(s.job?s.job.t<=0:outFull(s.out,q.id,STK[q.id]))why='Finished prints are full';
else if(!s.job){const m=missingPrint(s,q);if(m){const {k,n}=m;why=extra(s,k)>0?'Fetching '+ITEMN[k].toLowerCase()+' from storage':'Waiting for '+n+' '+ITEMN[k].toLowerCase()+(n>1&&['ironbar','copperbar','wafer'].includes(k)?'s':'');}}}
return `<button class="loop" data-x="ploop" aria-pressed="${on}">Keep printing${on&&q?' · '+ITEMN[q.id]:''} · ${on?'On':'Off'}</button>${why?`<p class="note">${why}</p>`:''}`;}
export function craftPanel(){const st=station(),J=st.job,W=J?null:wanted(st),linked=!!printLink(st),far=k=>extra(st,k),ls=W&&linkState(printLink(st));if(!$('clist'))$('cinfo').innerHTML='<div id="ctop"></div><div class="craft"><div id="clist"></div><div id="cdet"></div></div>';
const list=RECIPES.filter(r=>known(r[0])&&fitsNow(r[0])),by=id=>list.find(r=>r[0]===id);
// a changed save can hold a print or order for a part that does not fit yet and so is not on the list. It goes on, or is cancelled, behind another recipe
if(!by(gm.selR))gm.selR=(by(J?.id)||by(W?.id)||list.find(r=>recState(r)[0]==='ok')||list[0])[0];
const fin=ALL.filter(k=>st.out[k]>0);
setHTML($('ctop'),`<div class="pair">${slotGroup(boxAt('out'),'Finished prints')}${atPod()?sinkBtn():slotGroup('stock',`Materials ${usedCells(gm.S.mat,'stock')}/8`)}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,atPod()?bagN()?'shall':'':ALL.some(k=>gm.S.bag[k]>0&&ingredient(k))?'shall':'',atPod()?'Store all':'Add all')}</div>${linkRow()}`);
const el=$('clist'),top=el.scrollTop;
setHTML(el,RGRP.map(([t,ids])=>{const l=ids.map(by).filter(Boolean);return l.length?`<h4>${t}</h4>`+l.map(r=>{const [k,txt]=recState(r);return`<button class="rec ${r[0]===gm.selR?'on':''} ${k}" data-x="pick:${r[0]}" aria-pressed="${r[0]===gm.selR}">${recIcon(r[0])}<span>${r[1]}</span>${isPinned(r[0])?ic('pin'):''}<em>${txt}</em></button>`;}).join(''):'';}).join(''));el.scrollTop=top;
const r=by(gm.selR),[id,n,d,c]=r,l=lvl(id),max=l>=c.length,busy=J&&J.id===id,waits=W&&W.id===id,cost=max?{}:c[l],total=rawOf(cost),miss=rawOf(cost,true),own=st.mat[id]||0;
const chips=o=>`<div class="cost">${Object.keys(o).map(k=>`<span>${ic(k)}${o[k]} ${ITEMN[k]}</span>`).join('')}</div>`;
const rows=Object.keys(cost).map(k=>{const h=st.mat[k]||0,s=far(k),ok=h+s>=cost[k],how=s?s.toLocaleString('en-US')+' in storage':FROM[k]?FROM[k][1]:WHERE[k];return`<div class="need ${ok?'ok':'no'}">${ic(k)}<div>${ITEMN[k]}<small>${how}</small></div><b>${h}/${cost[k]}</b></div>`;}).join('');
const secs={};for(const k in cost)for(const m in STEPS[k]||{})secs[m]=(secs[m]||0)+STEPS[k][m]*cost[k]*(m==='furnace'&&atPod()?podFurnT()/MACH.furnace.t:1);const time=Object.keys(secs).map(m=>`${ITEMN[m].toLowerCase()} ${timeText(secs[m])}`).join(', ');
const other=elsewhere(id,st),can=max||other?0:Math.min(single(id)?1:1e9,...Object.keys(cost).map(k=>Math.floor(((st.mat[k]||0)+far(k))/cost[k])));
const qty=max||st.loop===id?1:Math.min(Math.max(1,gm.craftN||1),Math.max(1,can));
const many=qty>1&&!J&&!max,ctrl=!max&&!busy&&!J&&!W&&can>=1;
const adj=n=>`<button class="side" data-x="qty:${n}" ${n<0&&qty<=1||n>0&&qty>=can?'disabled':''} title="${n<0?'One fewer':qty>=can?'Only enough for '+can:'One more'}" aria-label="${n<0?'One fewer':'One more'}">${n<0?'−':'+'}</button>`;
const bar=(txt,canClick,progress)=>`<div class="printbar${busy?' busy':''}"${busy?` style="--p:${Math.round(jobP(J)*100)}%"`:''}>${canClick&&can>1?adj(-1):''}<button class="go" data-craft="${id}" data-n="${qty}" ${!canClick||can<1?'disabled':''}>${txt}</button>${canClick&&can>1?adj(1):''}${J||W?'<button class="stop" data-x="pstop" title="Stop printing and get the materials back">Cancel</button>':''}</div>`;
const waiting=!J&&st.loop===id&&gm.S.tech.autop;
const btn=max||waiting?'':busy?bar(`<span><b>Printing</b>${J.n>1?`<b class="n">${J.done+1}<i>/${J.n}</i></b>`:J.nr?`<b class="n">${J.nr[0]}<i>/${J.nr[1]}</i></b>`:''}<span class="tm">${stOff()?'No power':secsLeft(jobLeft(J))}</span></span>`):waits?bar(`<span><b>${ls.on?'Fetching':'Waiting'}</b>${W.of>1?`<b class="n">${W.of-W.n+1}<i>/${W.of}</i></b>`:''}</span>`):J||W?bar('<span>Printer is busy</span>'):bar(can<1?`<span>${other?'Another printer is on it':'Missing materials'}</span>`:many?`<span>Print <b class="n">×${qty}</b></span>`:'<span>Print</span>',ctrl);
setHTML($('cdet'),`<div class="dhead">${recIcon(id)}<div><b>${n}</b><small>${d}${c.length>1?` Built ${l}/${c.length}.`:''}${own?` ${own} ${atPod()?'in the shelter':'in this printer'}.`:''}</small></div>${max?'':pinButton(id)}</div>`+(max?'<p>You have this already.</p>':
`<h4>Needed, ${atPod()?'from the shelter storage':linked?'from this printer or the storage':'in this printer'}</h4>${rows}${Object.keys(cost).some(k=>FROM[k]||MIXES[k])?`<h4>Raw ore from scratch</h4>${chips(total)}<p class="note">Processing: ${time}</p>`:''}${Object.keys(miss).length?`<h4 class="bad">Still to gather</h4>${chips(miss)}`:canPay(cost)?'':'<p class="note">You have the ore. Process it and bring the result here.</p>'}
${btn}${busy?powerRow(atPod()?'g'+pod().id:'print'):''}<p class="note">${waits?ls.on?'It starts when everything is in the printer.':ls.t+'.':busy?`${J.nr?J.nr[1]-J.nr[0]+1:J.n-(J.done||0)} left, ${timeText(8)} each.${stOff()?' It continues when there is power.':stPace()<.995?` Power is low: printing at ${pct(stPace())} speed.`:''}`:stOff()?'It continues when the power is back.':qty>1?`${timeText(8)} each, ${timeText(8*qty)} in all. About ${energyText(PRINT_KW/60*8*qty,0)}.`:`${timeText(8)}, about ${energyText(PRINT_KW/60*8,0)}.`}${!busy&&!waits&&can>1?` There is enough for ${can}.`:''}${!busy&&!waits&&can===1&&!single(id)?' Only enough materials for one.':''}</p>`)+loopControl(st,id,stOff()));}


// the bar while belts are in hand: what the plan costs, or how to start one
function layBar(){const l=gm.lay,p=layPlan(),n=gm.S.bag[l.k]||0,touch=gm.touchy,turn=`<button data-lay="turn">Turn${touch?'':' (R)'}</button>`;
if(p)return`<span class="${p.ok?'':'short'}">${ic(l.k)} ${p.stop||(l.del?`Picks up ${p.take} piece${p.take===1?'':'s'}`:p.need?`Uses ${p.need} of ${n}`:'Turns the end of this line')}</span>${p.wall&&!l.del?'<small>Put a wall pass where the line meets the wall.</small>':''}<button data-lay="clear" class="nope" aria-label="Drop this plan">✕</button>${l.del?'':turn}<button data-lay="ok" class="yes" ${p.ok?'':'disabled'} aria-label="${l.del?'Pick it up':'Build it'}">✓ ${l.del?'Pick up':'Build'}</button>`+(touch?'<small>Drag the end to stretch it, or tap where it should end.</small>':'');
return`<span>${ic(l.k)} ${n} left. ${l.del?touch?'Tap where to start picking up':'Drag over belt to pick it up':touch?'Tap where the line starts':l.k==='belt'?'Drag to lay a line':'Drag to lay, or over older belt to upgrade'}</span>${l.del?'':turn}<button data-lay="del" aria-pressed="${l.del}">${l.del?'Back to laying':'Remove'}</button><button data-lay="done">Done</button>`;}

// a machine that asks what it may use. Only what is chosen here goes in, by hand, by belt or from the storage
const picks=o=>{if(isSower(o))return KEYS.filter(k=>k===o.pick||owns(k));const d=XMETA[o.k];if(d.mixes)return Object.keys(d.mixes).filter(k=>k===o.pick||known(k));return d.pick?Object.keys(d.make).filter(k=>k===o.pick||known(k)||gm.S.bag[k]>0||gm.S.up[k]>0):[];};
const pickWord=o=>isSower(o)?'crop':XMETA[o.k].mixes?'product':XMETA[o.k].pick;
// a furnace that can also be set to a product of several ingredients. Nothing to see before the first of those is known
const mixRow=o=>picks(o).length?`<div class="cap"><span>What it makes</span></div><div class="cats">${['',...picks(o)].map(k=>`<button class="${(o.pick||'')===k?'on':''}" data-x="xpick:${k}" aria-pressed="${(o.pick||'')===k}">${k?ic(k)+ITEMN[k]:'Ordinary smelting'}</button>`).join('')}</div>${mixOf(o)?`<p class="note">${mixCost(mixOf(o))} for each. Each has a slot of its own. When a belt brings too much of one, the rest goes on to the output.</p>`:''}`:'';
const pickRow=o=>pickWord(o)?`<div class="cap"><span>${isSower(o)?'Plant':'Use'} only this ${pickWord(o)}</span></div><div class="cats">${['',...picks(o)].map(k=>`<button class="${(o.pick||'')===k?'on':''}" data-x="xpick:${k}" aria-pressed="${(o.pick||'')===k}">${k?ic(k)+ITEMN[k]:'Nothing'}</button>`).join('')}</div>`:'';
// another choice first gives back what is still inside, and switches Keep making off, so nothing is used that was not meant
function setPick(o,k){if(!pickWord(o)||isSower(o)&&pcOf(o)||(o.pick||'')===k||k&&!picks(o).includes(k))return;const b=xInputBox(o),l=linkOf('g'+o.id);if(gm.hand?.b===b)gm.hand=null;
const inside=Object.keys(o.inv).filter(i=>o.inv[i]>0);if(inside.length&&!bagFits(o.inv)){sfx('no');say('Make room in your backpack for what is inside');return;}
for(const i of inside){xfer(b,'bag',i,o.inv[i]);delete o.inv[i];}
if(k)o.pick=k;else delete o.pick;o.prog=0;if(l){delete l.feed;delete l.auto;}sfx('switch');save();hud();}

function xMachPanel(o){ensureX(o);const def=XMETA[o.k],inB=xInputBox(o),outB=xOutputBox(o),busy=!!busyX(o),on=gm.LINK.has('g'+o.id);windowTitle('mtitle',o.k,def.name+' #'+o.id);
if(o.k==='xprinter'){const l=RECIPES.filter(r=>known(r[0])&&fitsNow(r[0]));if(!o.recipe&&l.length)o.recipe=l[0][0];const w=wanted(o),q=xRecipeFor(o),j=o.job,early=AFTER[o.recipe]&&!fitsNow(o.recipe),opts=(l.some(r=>r[0]===o.recipe)?'':'<option value="" selected disabled>Choose a recipe</option>')+l.map(r=>`<option value="${r[0]}" ${o.recipe===r[0]?'selected':''}>${r[1]}</option>`).join(''),can=q&&!j&&!w&&Object.keys(q.cost).every(k=>(o.inv[k]||0)+extra(o,k)>=q.cost[k])&&!elsewhere(q.id,o);
 setHTML($('mstat'),`<p>${j?`Printing ${(RECIPES.find(r=>r[0]===j.id)||[])[1]||j.id}${(!on||gm.lampsOff)?' (no power)':', '+secsLeft(j.t)+slow()}`:w?linkState(linkOf('g'+o.id)).t:`Put materials in its own input.`}</p>${powerRow('g'+o.id)}<div class="wide">${mini(j?xProgress(o):0,j&&!(!on||gm.lampsOff)?'#ffb347':'#6d6886')}</div><div class="xrec"><select id="xrec" aria-label="Print recipe" ${j||w||o.loop?'disabled':''}>${opts}</select>${q?pinButton(q.id):''}</div>${q?`<p class="note">${Object.keys(q.cost).map(k=>`${ic(k)} ${o.inv[k]||0}/${q.cost[k]}${extra(o,k)?` (+${extra(o,k).toLocaleString('en-US')} in storage)`:''}`).join(' · ')}</p>`:early&&!j?`<p class="note">${ITEMN[o.recipe]}: install ${AFTER[o.recipe][1]} first.</p>`:''}${o.loop?'':`<button class="go" data-x="xprint" ${can?'':'disabled'}>${j?'Printing...':w?linkState(linkOf('g'+o.id)).on?'Fetching...':'Waiting...':'Print'}</button>`}${j||w?'<button class="go stop" data-x="pstop" title="Stop printing and get the materials back">Cancel</button>':''}`+loopControl(o,o.recipe,!on||gm.lampsOff));const sel=$('xrec');if(sel)sel.onchange=e=>{o.recipe=e.target.value;save();hud();};}
else if(isBurner(o)){const k=busyX(o);setHTML($('mstat'),`${fuelStatus(o)}<div class="wide">${mini(k?o.prog||0:0,burnWorks(o)?'#ffb347':'#6d6886')}</div>${k?stopBtn:''}${mixRow(o)}${pipesOn(o).length?fuelLevel(o):fuelPipes(o)}`);}
else{const k=busyX(o);setHTML($('mstat'),`<p>${!k?waitsFor(o):(!on||gm.lampsOff)?'No power':outFull(o.out,def.make[k],givesOf(def))?'Output is full. Take something out':`Making ${def.gives?def.gives+' ':''}${ITEMN[def.make[k]].toLowerCase()}${slow()}`}</p>${powerRow('g'+o.id)}<div class="wide">${mini(o.prog||0,k&&!(!on||gm.lampsOff)?'#ffb347':'#6d6886')}</div>${k?stopBtn:''}${pickRow(o)}`);}
const has=Object.keys(gm.S.bag).find(i=>gm.S.bag[i]>0&&BOX[inB].ok(i)&&fitN(i,inB)>0);
setHTML($('minv'),`<div class="pair">${slotGroup(inB,'Input')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,has?'xfeed':'','Add all')}</div>${handBar(HINT)}`);
setHTML($('mout'),`<div class="pair">${slotGroup(outB,'Output',Object.values(o.out).some(v=>v>0)?'xoutbag':'','Take all')}</div>${isBurner(o)&&pipesOn(o).length?fuelPipes(o):''}${liningRow(o)}${linkRow()}`);}

// the window of an Automatic picker: what it holds and what it is doing. It shares the window and the output slots of the loose machines
function pickerPanel(o){bindOut(o);const s=pickerState(o),n=pickerInfo(o),how=pickerText(o);windowTitle('mtitle',o.k,ITEMN.picker+' #'+o.id);
setHTML($('mstat'),`<p>${s.active?how+slow():s.blocked&&!s.blackout?how+'. Take something out':how}</p>${powerRow('g'+o.id)}<div class="wide">${mini(s.progress,s.active?'#ffb347':'#6d6886')}</div>`);
setHTML($('minv'),`<div class="pair">${slotGroup(xOutputBox(o),'Output',Object.values(o.out).some(v=>v>0)?'xoutbag':'','Take all')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`)}</div>${handBar(HINT)}`);
setHTML($('mout'),`<p class="note">${n.plants} plant${n.plants===1?'':'s'} in reach, ${n.ripe} ripe. One harvest takes ${timeText(PICK_S)}.${n.off?` ${n.off===1?'One place is':n.off+' places are'} switched off in ${n.off===1?'its':'their'} own menu.`:''}</p>`);}

// the window of an Automatic sower: the crop it plants, what it has for that and what it is doing
function sowerPanel(o){bindSower(o);const s=sowerState(o),n=sowerInfo(o),how=sowerText(o),box=xInputBox(o),full=Object.values(o.inv).some(v=>v>0),left=leftText(o),many=supply(o),has=Object.keys(gm.S.bag).some(i=>gm.S.bag[i]>0&&BOX[box].ok(i)&&fitN(i,box)>0);windowTitle('mtitle',o.k,ITEMN.sower+' #'+o.id);
setHTML($('mstat'),`<p>${s.active?how+slow():how}</p>${powerRow('g'+o.id)}<div class="wide">${mini(s.progress,s.active?'#ffb347':'#6d6886')}</div>${pcRow(o)||pickRow(o)}`);
setHTML($('minv'),`${pcOf(o)?'<p class="note">What a hatch brings is opened at once and becomes plants to sow. You cannot take it back: Take all only empties the two slots.</p>':''}<div class="pair">${slotGroup(box,'Input',full?'xinbag':'','Take all')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,has?'xfeed':'','Add all')}</div>${handBar(HINT)}`);
setHTML($('mout'),`<p class="note">${o.pick&&!pcOf(o)?`Enough for ${many} plant${many===1?'':'s'}. `:''}One crop is enough for ${PER_CROP}${knowsSeeds()?', a seed for 1':''}, and one place takes ${timeText(SOW_S)}. ${n.empty} empty place${n.empty===1?'':'s'} in reach.${n.off?` ${n.off===1?'One place is':n.off+' places are'} switched off in ${n.off===1?'its':'their'} own menu.`:''}</p>${left?`<p class="note">Left of opened crops, in plants: ${left}. You cannot take these out. They stay in the sower, also when you choose another crop.</p>`:''}`);}

// The window of a Breeding table: a crop, how far it has come, and one step at a time. gm.breedPick is the crop that is shown, gm.breedAsk the step that waits for a yes ({k, kind, n}, n: the level it would become)
const breedPick=()=>{const l=breedable();return l.includes(gm.breedPick)?gm.breedPick:l.includes(gm.S.seed)?gm.S.seed:l[0];};
const BREEDS={fast:['seedSpeed','Faster growth'],water:['seedWater','Less water']};
function breederPanel(o){const k=breedPick(),bag=gm.S.bag;if(gm.breedAsk&&(gm.breedAsk.k!==k||breedWhy(k,gm.breedAsk.kind)||bredTo(k,gm.breedAsk.kind)!==gm.breedAsk.n-1))gm.breedAsk=null;
const ask=gm.breedAsk,name=CROPS[k].n;windowTitle('mtitle',o.k,ITEMN.breeder+' #'+o.id);
setHTML($('mstat'),`<p>Improve a crop for good. It counts for every plant of that crop on your farm.</p><div class="cats">${breedable().map(c=>`<button class="${c===k?'on':''}" data-x="breedCrop:${c}" aria-pressed="${c===k}">${ic(c)}${CROPS[c].n}</button>`).join('')}</div>`);
setHTML($('minv'),KINDS.map(kind=>{const n=bredTo(k,kind),top=n>=BREED.max,[icon,title]=BREEDS[kind];return `<div class="need breed">${ic(icon)}<div>${title} <span class="pips" role="img" aria-label="Level ${n} of ${BREED.max}">${Array.from({length:BREED.max},(_,i)=>`<i class="${i<n?'on':''}"></i>`).join('')}</span><small>${n?'Now '+breedText(kind,n):'Not improved yet'}${top?'':`. Next: ${breedText(kind,n+1)}`}</small></div>${top?'<b>Best</b>':`<button data-x="breedAsk:${kind}" class="${ask?.kind===kind?'on':''}" aria-label="Improve ${name}: ${title.toLowerCase()}">Improve</button>`}</div>`;}).join(''));
const pay=(i,n)=>`<div class="need ${(bag[i]||0)>=n?'ok':'no'}">${ic(i)}<div>${ITEMN[i]}</div><b>${bag[i]||0}/${n}</b></div>`;
setHTML($('mout'),ask?`<div class="bask"><p>Use ${BREED.crops} ${name.toLowerCase()} and ${BREED.food} plant food? ${name} will then always need ${breedText(ask.kind,ask.n)}. You cannot undo this.</p><div class="act"><button data-x="breedNo">Cancel</button><button class="nope" data-x="breedYes">Use them</button></div></div>`
:KINDS.every(kind=>bredTo(k,kind)>=BREED.max)?`<p class="note">${name} cannot get any better.</p>`:`<div class="cap"><span>One step takes, from your backpack</span></div>${pay(k,BREED.crops)}${pay('plantfood',BREED.food)}${gm.clock-gm.sayT<4&&gm.sayTx?`<p class="bsay" role="status">${gm.sayTx}</p>`:''}`);}
// pressed: by mouse or finger. The yes is safe against quick presses in the same way as clearing a plant, see ASKED. One yes is one step
function breedCmd(a,v,pressed){if(!['breedCrop','breedAsk','breedNo','breedYes'].includes(a))return false;const o=currentBreeder();if(!o||!isOn('machine'))return true;const k=breedPick(),q=gm.breedAsk;
if(a==='breedYes'){if(!q||performance.now()-askedAt<ASKED||pressed&&early)return true;gm.breedAsk=null;const w=q.k!==k||bredTo(k,q.kind)!==q.n-1?'Choose the step again':breedWhy(k,q.kind);
if(w||!breed(k,q.kind))say(w);else{sfx('buy');puff(o.x+8,o.y+4,'#d8ccff',10,-16);float(`${CROPS[k].n}: ${breedText(q.kind,q.n)}`,o.x+8,o.y-6,'#c9f29b');save();}hud();return true;}
if(a==='breedCrop'){if(breedable().includes(v)){gm.breedPick=v;gm.breedAsk=null;sfx('tap');}}
else if(a==='breedNo'){gm.breedAsk=null;sfx('tap');}
else{const w=breedWhy(k,v);if(w){gm.breedAsk=null;say(w);}else{gm.breedAsk={k,kind:v,n:bredTo(k,v)+1};askedAt=performance.now();sfx('tap');}}
hud();if(a==='breedAsk')$('mout').scrollIntoView({block:'nearest'});return true;}

// the window of a Farm rover: what it carries and what it is doing. The crops can be taken out while it stands on its dock; on the road the window only names them
function cartPanel(o){bindCart(o);const s=cartState(o),how=cartText(o),home=cartHome(o),n=cartLoad(o),box=xOutputBox(o),l=chestsBeside(o);if(!home&&gm.hand?.b===box)gm.hand=null;tidy(box);windowTitle('mtitle',o.k,ITEMN.farmcart+' #'+o.id);
setHTML($('mstat'),`<p>${s.active?how+slow():how}</p>${powerRow('g'+o.id)}<div class="wide">${mini(n/CART_LOAD,s.active?'#ffb347':'#6d6886')}</div>`);
setHTML($('minv'),home?`<div class="pair">${slotGroup(box,`On board ${n}/${CART_LOAD}`,n?'xoutbag':'','Take all')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`)}</div>${handBar(HINT)}`:`<div class="cap"><span>On board ${n}/${CART_LOAD}</span></div><p>${n?cargoText(o):'Nothing yet'}. You can take crops out when it is back on its dock.</p>`);
setHTML($('mout'),`<p class="note">${l.length?`Unloads into: ${l.map(c=>escH(c.label||ITEMN[c.k])).join(', ')}.`:'There is no chest beside the dock.'} It leaves with ${CART_LOAD} crops waiting, or after ${timeText(CART_WAIT)} with fewer.</p>`);}

export function machineInputBox(){if(currentPc()||currentGas()&&!currentXM())return 'bag';const p=currentPicker();if(p)return xOutputBox(p);const c=currentCart();if(c)return xOutputBox(c);const w=currentSower();if(w)return xInputBox(w);const o=currentXM();return o?xInputBox(o):boxAt(MACH[gm.curM].box);}
export function machPanel(){const pc=currentPc();if(pc){pcPanel(pc);return;}const gp=currentGasPc();if(gp){gasPcPanel(gp);return;}const pk=currentPicker();if(pk){pickerPanel(pk);return;}const sw=currentSower();if(sw){sowerPanel(sw);return;}const br=currentBreeder();if(br){breederPanel(br);return;}const gs=currentGas();if(gs&&!isXMach(gs)){gasPanel(gs);return;}const rv=currentCart();if(rv){cartPanel(rv);return;}const xo=currentXM();if(xo){xMachPanel(xo);return;}const M=MACH[gm.curM],st=station(),inB=boxAt(M.box),k=busyWith(gm.curM,st),has=Object.keys(gm.S.bag).find(i=>gm.S.bag[i]>0&&BOX[inB].ok(i)&&fitN(i,inB)>0);windowTitle('mtitle',gm.curM,ITEMN[gm.curM]);
setHTML($('mstat'),`<p>${!k?'Waiting for '+M.takes:stOff()?'No power':outFull(st[M.out],M.make[k])?'Output is full. Take something out':`Making ${ITEMN[M.make[k]].toLowerCase()}${slow()}`}</p>${powerRow(atPod()?'g'+pod().id:gm.curM)}<div class="wide">${mini(st.prog[gm.curM]||0,k&&!stOff()?'#ffb347':'#6d6886')}</div>${atPod()?quickLine():''}${k?stopBtn:''}`);
setHTML($('minv'),`<div class="pair">${slotGroup(inB,atPod()?`Input, up to ${PODFURN.most}`:'Input')}${slotGroup('bag',`Backpack ${bagCells()}/${bagCap()}`,has?'feed':'','Add all')}</div>${handBar(HINT)}`);
setHTML($('mout'),`<div class="pair">${slotGroup(boxAt(M.out),'Output',Object.values(st[M.out]).some(v=>v>0)?'mbag':'','Take all')}${atPod()?sinkBtn():''}</div>${linkRow()}`);}

export function atmoPanel(){const t=gm.S.setbar,why=airState(),left=gm.S.bar>.5?Math.log(gm.S.bar/.5)/LEAK:0;
setHTML($('atmoinfo'),`<p class="flow" style="color:${gm.S.bar<.5?'#ff9a90':'#9df08a'}">${gm.S.bar.toFixed(2)} bar</p>${powerRow('o2gen')}<div class="wide">${mini(gm.S.bar/1.2,gm.S.bar<.5?'#ff7468':'#8bd66f')}</div><p>${why}</p>
<div class="cap"><span>Keep the base at</span></div><div class="seg"><button data-x="bar:-1" ${t<=.5?'disabled':''} aria-label="Lower pressure">−</button><button disabled>${t.toFixed(1)} bar</button><button data-x="bar:1" ${t>=1.2?'disabled':''} aria-label="Raise pressure">+</button></div>
<div class="item"><div>Airlock cycle<small>Time and power per trip</small></div>${timeText(+((up('lock')?1.7:3.4)*(.2+.8*t)).toFixed(1))}, ${energyText(t)}</div>
<div class="item"><div>Crop growth<small>Thicker air, happier plants</small></div>${Math.round((.8+.2*t)*100)}%</div>
<div class="item"><div>Breathable if the generator stops<small>Down to 0.5 bar</small></div>${left?timeText(Math.round(left)):'none'}</div>
${vents().length?`<div class="item"><div>Stored oxygen<small>Goes first, the generator after it</small></div>${airStored()>1e-6?timeText(Math.round(airLasts())):'none'}</div>`:''}<div class="item"><div>Water tank<small>The generator uses it up</small></div>${supplyOf('o2gen').length?waterText(supplyOf('o2gen')):'none'}</div>${monitorPart()}`);}

export const sideOf=(x,y)=>{if(!inLock(x,y))return indoors(x,y)?'in':'out';const a=along(x,y);return a<0?'in':a>=24?'out':null;};
export const GL={0:'111101101101111',1:'010110010010111',2:'111001111100111',3:'111001111001111',4:'101101111001001',5:'111100111001111',6:'111100111101111',7:'111001001001001',8:'111101111101111',9:'111101111001111',k:'100101110101101',h:'100100111101101',W:'1000110001101011010101010',C:'111100100100111',H:'101101111101101',I:'11111',M:'1000111011101011000110001',N:'111101101101101',O:'111101101101111',X:'101101010101101'};

export const shopItem=id=>SHOP.find(a=>a[0]===id&&a.length>1),inShop=i=>!i[5]||!!gm.S.tech[i[5]],backIn=()=>timeText(Math.ceil(rocketBack()||0)),backBar=()=>`<div class="wide">${mini(flown(),'#ffb347')}</div>`;


// the amount at the top counts all tanks, but one refill never does: this says so as soon as there is more than one supply
const apart=()=>{const l=supplies();return l.length>1?`${l.map(waterText).join(' + ')} in tanks that are not joined. One refill cannot combine them. `:'';};
export function waterChip(){return atBase()&&tanks().length?`<span class="stat" title="Water in all tanks together. ${apart()}">${ic('water')}<em>${supplies().length>1?'All tanks':'Base'}</em>${waterText(tanks())}</span>`:'';}

export function powerChip(){const n=hereNet();if(n){const f=netInfo(n);return`<span class="stat" title="The network next to you. It has no cable to the base.">${ic('power')}<em>${f.name}</em>${f.cap?`${f.home?mini(f.e/f.cap,f.e/f.cap<.25?'#ffb347':'#8bd66f'):''}${storedText(f.e,f.cap)}${f.home?`<span class="left">${podState()}</span>`:f.e>=f.cap?' full':f.gen>.02?' charging':''}`:'no battery'}</span>`;}
const [txt,warn]=powerState(),fl=gm.S.power/powerCap();return`<span class="stat${warn?' warn':''}" title="The network of the base">${ic('power')}<em>Base</em>${mini(fl,warn?'#ff7468':fl<.25?'#ffb347':'#8bd66f')}${storedText(gm.S.power,powerCap())}${txt?`<span class="left">${txt}</span>`:''}</span>`;}

export function airChips(){const o=Math.max(0,Math.ceil(gm.oxy)),low=lowAir();let h='';
if(P.suit===4||gm.oxy<airMax()-1)h+=`<span class="stat${low?' warn':''}" title="Oxygen left in your suit">${ic('o2')}<em>Suit air</em>${mini(gm.oxy/airMax(),low?'#ff7468':'#8fdcf2')}${countText(o)}</span>`;
if(gm.S.bar<.5||indoors(P.x,P.y))h+=`<button class="chip" data-air aria-label="Air pressure"><span class="stat${gm.S.bar<.5?' warn':''}" title="Air pressure in the base, set to ${gm.S.setbar.toFixed(1)} bar">${ic('air')}<em>Base</em>${gm.S.bar.toFixed(2)} bar</span></button>`;return h;}

export function rocketChip(){const b=rocketBack();if(b===null)return'';const it=gm.S.buy&&shopItem(gm.S.buy);return`<span class="stat" title="${it?'Bringing: '+it[1]:'Delivering your crops'}">${ic('rocket')}<em>Rocket</em>${mini(flown(),'#ffb347')}${backIn()}</span>`;}


export const isOn=id=>$(id).classList.contains('on'),pinned=()=>$('dev').classList.contains('pin'),anyPanel=()=>!!document.querySelector('.panel.on:not(.pin)'),got=k=>!!(gm.S.bag[k]||gm.S.out[k]||gm.S.sh.out[k]||gm.S.tech[k]||up(k)>0);

// the clock: one strip for the whole day, light half and dark half, with the sun or moon where it is now
export const pxl=(a,y,w,h,c)=>`<rect x="${a}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;

export const sunAt=x=>pxl(x+2,4,8,8,'#ffb347')+pxl(x+3,3,6,10,'#ffb347')+pxl(x+3,5,6,6,'#fff3c0')+pxl(x+5,0,2,2,'#ffe08a')+pxl(x+5,14,2,2,'#ffe08a')+pxl(x,7,1,2,'#ffe08a')+pxl(x+11,7,1,2,'#ffe08a');

export const moonAt=(x,bg)=>pxl(x+3,3,6,10,'#e8ebf2')+pxl(x+2,4,8,8,'#e8ebf2')+pxl(x+6,5,4,6,bg)+pxl(x+3,7,1,2,'#a4adc2');

// ---------- phone layout: one row of small gauges, tap one for its details ----------
export const phoneQ=window.matchMedia?matchMedia('(max-width:600px),(max-height:480px) and (pointer:coarse)'):null,phone=()=>!!phoneQ&&phoneQ.matches;


export const gauge=(k,icon,label,v,c,tx,cls)=>`<button class="gz${gm.gz===k?' on':''}${cls?' '+cls:''}" data-gz="${k}" aria-label="${label}" aria-expanded="${gm.gz===k}">${icon}${tx?`<b>${tx}</b>`:mini(v,c)}</button>`;

export const suitShown=()=>P.suit===4||gm.oxy<airMax()-1||!indoors(P.x,P.y),baseGasp=()=>gm.S.rooms.length>0&&(piped('wtank','o2gen')||vents().length>0)&&gm.S.air<.5;

export function gauges(){const cr=Math.max(0,Math.floor(gm.S.cr-gm.owed)),n=hereNet(),pw=n?0:powerState()[1],fl=gm.S.power/powerCap(),t=gm.S.t%CYCLE,day=t<DAY,left=day?DAY-t:CYCLE-t,back=rocketBack();
let h=gauge('coin',ic('coin'),`${cr} coins`,0,'',cr>9999?Math.floor(cr/1000)+'k':String(cr),'num');
if(atBase()&&tanks().length){const low=waterIn(tanks())<3;h+=gauge('water',ic('water'),'Water',fillOf(tanks()),'#8fdcf2',low?waterText(tanks()).split('/')[0]:'',low?'warn':'');} // the gauge is too narrow for the size of the tanks as well; its card says both
if(n){const f=netInfo(n);h+=gauge('power',ic('power'),'Power',f.cap?f.e/f.cap:0,'#8bd66f','','');}else h+=gauge('power',ic('power'),'Power',fl,fl<.25?'#ffb347':'#8bd66f',pw?energyText(chargeOf(gm.S.power)).replace(' ',''):'',pw?'warn':'');
if(suitShown()){const low=lowAir()&&!P.in;h+=gauge('air',ic('o2'),'Suit air',gm.oxy/airMax(),'#8fdcf2',low?countText(gm.oxy):'',low?'warn':'');if(baseGasp())h+=gauge('base',ic('air'),'Base air',0,'',gm.S.bar.toFixed(1),'warn');}
else h+=gauge('base',ic('air'),'Base air',gm.S.bar/1.2,'#8bd66f',gm.S.bar<.5?gm.S.bar.toFixed(1):'',gm.S.bar<.5?'warn':'');
h+=gauge('clock',`<svg class="i" viewBox="0 0 12 16" shape-rendering="crispEdges" aria-hidden="true">${day?sunAt(0):moonAt(0,'#17132a')}</svg>`,day?'Daytime':'Night',left/(day?DAY:CYCLE-DAY),day?'#f0c56a':'#7f8fe0',clockText(gm.S.t),day&&left<=60?'soon':'');
if(back!==null)h+=gauge('rocket',ic('rocket'),'Rocket',flown(),'#ffb347','','');return h;}

export function gaugeCard(){const el=$('gcard');if(gm.gz==='rocket'&&rocketBack()===null)gm.gz=null;const on=phone()&&gm.started&&gm.gz&&!anyPanel();el.classList.toggle('on',!!on);if(!on)return;el.style.top=$('top').offsetHeight+'px';let h='';
if(gm.gz==='coin')h=`<b>${Math.max(0,Math.floor(gm.S.cr-gm.owed))} coins</b><p>Sell crops with the rocket to earn more.</p>`;
if(gm.gz==='water')h=`<b>Water ${waterText(tanks())}</b><p>${apart()}Oxygen and plants use it. Melt ice to get more.</p>`;
if(gm.gz==='power'){const n=hereNet();h=n?`<b>${netInfo(n).name}</b><p>${storedText(netInfo(n).e,netInfo(n).cap)}.${netInfo(n).home?' '+podState()+'.':''} No cable to the base.</p>`:`<b>Power ${storedText(gm.S.power,powerCap())}</b>${meters(balanceMeter((gm.net+pedalling())*60,'net:base'))}${powerState()[0]?`<p>${powerState()[0]}</p>`:''}`;h+='<button data-power>Power overview</button>';}
if(gm.gz==='air'||gm.gz==='base')h=`<b>Suit air ${countText(gm.oxy)}</b><p>${gm.S.rooms.length?`Base pressure ${gm.S.bar.toFixed(2)} bar${gm.S.bar<.5?', too low to breathe':''}.`:'It refills in the shelter or the rocket.'}</p>${owned('o2gen')?'<button data-air>Air settings</button>':''}`;
if(gm.gz==='clock')h=clockChip();if(gm.gz==='rocket')h=rocketChip();setHTML(el,h);}

export const tapGauge=k=>{gm.gz=gm.gz===k?null:k;sfx('tap');hud();};

// ---------- windows: centred, and dragged by their title ----------
export const winAt={};

export function fitWin(el){const o=winAt[el.id];if(!o)return;const put=()=>{el.style.setProperty('--dx',o[0]+'px');el.style.setProperty('--dy',o[1]+'px');};put();const r=el.getBoundingClientRect(),dx=clamp(r.left,96-r.width,innerWidth-96)-r.left,dy=clamp(r.top,0,Math.max(0,innerHeight-48))-r.top;if(dx||dy){o[0]+=dx;o[1]+=dy;put();}}

export function winHome(el){delete winAt[el.id];el.style.removeProperty('--dx');el.style.removeProperty('--dy');}


export function clockChip(){const t=gm.S.t%CYCLE,day=t<DAY,left=Math.ceil(day?DAY-t:CYCLE-t),x=Math.round(t/CYCLE*88),q=pxl,n=dayOf(gm.S.t),now=clockText(gm.S.t),tx=`${day?'Night':'Sunrise'} in ${timeText(left)}`;
return`<span class="stat clock${day?'':' night'}${day&&left<=60?' soon':''}" title="Day ${n}, ${now}. ${tx}"><span>Day ${n} <i class="now">${now}</i></span><svg viewBox="0 0 100 16" width="100" height="16" shape-rendering="crispEdges" aria-hidden="true">${q(0,4,50,8,'#f0c56a')+q(50,4,50,8,'#2b3568')+q(0,4,3,8,'#e0874f')+q(47,4,3,8,'#e0874f')+q(50,4,3,8,'#7a4a6a')+q(97,4,3,8,'#7a4a6a')+[59,70,78,90].map((a,i)=>q(a,i%2?6:9,1,1,'#d9f7ff')).join('')+(day?sunAt(x):moonAt(x,'#2b3568'))}</svg><span>${tx}</span></span>`;}

export function hud(){powerWatch();document.body.classList.toggle('phone',phone());if(!gm.winD)document.querySelectorAll('.panel.on').forEach(fitWin);
{const l=spots();$('bar').classList.toggle('noseed',!l.length||(phone()&&!l.some(s=>rectDist(s.r,P.x,P.y)<90)));}ctxStats();flowBar();{const b=$('podbar');b.classList.toggle('on',(P.in==='pod'&&!!pod()||driving())&&!anyPanel()&&!gm.arr&&!gm.lay&&!gm.wire);setHTML(b,driving()?driveBar():`<span>${ic('shelter')} You are in the shelter</span><button data-x="pod:pod">Open menu</button><button data-x="pod:out">Step out</button>`);}{const b=$('laybar');b.classList.toggle('on',!!(gm.lay||gm.wire&&!gm.arr));if(gm.wire)setHTML(b,`<span>${ic(gm.wire.gas?'gpipe':gm.wire.data?'dcable':gm.wire.pipe?'pipe':'cable')} ${linksLeft()} left</span><button data-lay="done">Done</button>`);if(gm.lay)setHTML(b,layBar());}const t=gm.S.t%CYCLE,day=t<DAY,bag=Object.keys(gm.S.bag).filter(k=>gm.S.bag[k]).map(k=>ic(k)+gm.S.bag[k]).join(' ');
setHTML($('hud'),phone()?gauges():`<span class="stat">${ic('coin')}${Math.max(0,Math.floor(gm.S.cr-gm.owed))}</span>${waterChip()}<button class="chip${$('power').classList.contains('on')?' on':''}" data-power aria-label="Power overview">${powerChip()}</button>${airChips()}${rocketChip()}<span class="sp"></span>${clockChip()}`);
seedBar();carryBar();
gaugeCard();const s=gm.S.st;let q='';guide();pinCard();
// only what you need while placing or connecting something, and the one thing that cannot wait
if(gm.wire&&gm.wire.gas)q=gm.wire.a?`From the ${portName(gm.wire.a)}. Now click the port it should go to.`:'Click a port of a gas tank or gas machine.';else if(gm.wire&&gm.wire.pipe)q=gm.wire.a?'Now click what the pipe should go to.':`Click the melter, water tank${recyclers().length?', water recycler':''}${splitters().length?', electrolyser':''}${cells().length?', fuel cell':''} or oxygen generator.`;else if(gm.wire&&gm.wire.data)q=gm.wire.a?'Now click the device it should connect to.':'Click a data device: a controller, a rack or another one.';else if(gm.wire)q=gm.wire.a?'Now click what it should connect to.':'Click a panel, battery, pole or the base.';if(gm.oxy<=0)q='No air! Reach an airlock, the shelter or the rocket before everything goes black.';if(gm.arr){q=roomHint()||`Drag it into place, then press ✓. ${gm.arrD.id==='new'&&isRecycler(gm.NEW)&&keptText()?`${keptText()} is waiting for it. `:''}${gm.arrD.id==='new'&&isGasTank(gm.NEW)&&keptGas(gm.NEW.k)?`${keptGas(gm.NEW.k)} is waiting for it. `:''}${turns(gm.arrD.id)?gm.touchy?'↻ turns it. ':'R turns it. ':''}✕ puts it back.`;const id=gm.arrD.id,o=id==='new'?gm.NEW:obj(id),l=linkOf(id),n=gm.loose.size+(isData(o)||l?longLinks().length:0),gp=isGasDev(gasOf(id))?longPipes().length:0;if(id!=='new'&&gp)q=`${gp>1?gp+' gas pipes are':'A gas pipe is'} too short. Press ✓ and ${gp>1?'they come':'it comes'} loose, ✕ puts it back.`;else if(id!=='new'&&(o||l)&&n)q=`${n>1?n+' cables are':'A cable is'} too short. Press ✓ and ${n>1?'they come':'it comes'} loose, ✕ puts it back.`;else if(domeWhy(o))q=domeWhy(o)+'.';else if(isCart(o)&&!chestsBeside(o).length)q='Put the dock right beside a chest. That is where the rover brings the crops.';else if(o&&plugs(o)&&!reach(o,id).length)q='No cable reaches this spot. Stay inside the circle of another pole, or place more poles.';}$('goal').textContent=gm.touchy?q.replace(/Click/g,'Tap').replace(/click/g,'tap'):q;
if($('shop').classList.contains('on'))shop();if($('power').classList.contains('on'))powerPanel();look();if($('map').classList.contains('on'))mapPanel();if(isOn('scan'))scannerPanel();if($('inv').classList.contains('on'))invPanel();if($('store').classList.contains('on'))storePanel();if(isOn('sorter'))sorterPanel();if($('melter').classList.contains('on'))meltPanel();if($('machine').classList.contains('on'))machPanel();if($('atmo').classList.contains('on'))atmoPanel();if($('pod').classList.contains('on'))podPanel();if(isOn('help'))helpPanel();if(isOn('missions'))missionsPanel();if($('craft').classList.contains('on'))craftPanel();if($('tech').classList.contains('on'))techPanel();if($('rocket').classList.contains('on'))rocketPanel();if(isOn('chest'))chestPanel();if(isOn('garage'))garagePanel();if(isOn('history'))historyPanel();if(isOn('trunk'))trunkPanel();if(isOn('digital'))devPanel();if($('hopper').classList.contains('on'))hopperPanel();if(['inv','rocket','chest','digital','hopper','craft','store','melter','machine','trunk'].some(i=>$(i).classList.contains('on')))showHand();else if(!gm.toolD){gm.hand=null;$('hand').style.display='none';$('drop').style.display='none';}if($('build').classList.contains('on'))buildPanel();devRender();for(const [b,p] of [['bbuild','build'],['bmap','map'],['binv','inv'],['bhelp','help'],['bmis','missions']])$(b).classList.toggle('on',$(p).classList.contains('on'));$('bsave').style.display=gm.canSave?'none':'';}

const nextLine=()=>`Next flight: ${serviceText().replace(/^./,c=>c.toLowerCase())}. ${serviceWhy()}`;
export function shop(){const free=gm.RK.s==='idle'&&!gm.S.buy,it=gm.S.buy&&shopItem(gm.S.buy);let h='';
h+=free?`<p>${ic('rocket')} The rocket is ready. An order sends it off${gm.S.pad?', along with the goods aboard':''}.</p><p><small>${nextLine()}</small></p>`:`<div class="cap"><span>${ic('rocket')} ${gm.RK.s==='idle'?'Loading coins':'Rocket back in '+backIn()}</span></div>${backBar()}<p><small>${it?'Bringing your order: '+it[1]+'.':'Delivering your goods.'} You can order again once it has landed.</small></p>`;
for(const i of SHOP){if(i.length<2){h+=`<h3>${i[0]}</h3>`;continue;}if(!inShop(i))continue;const [id,n,d,c]=i,l=up(id),max=l>=c.length,pr=id==='printer',lock=(pr&&(gm.S.ship<2||hasPrinter()));
h+=`<div class="item"><div>${n}${c.length>1?` ${l}/${c.length}`:''}<small>${d}${pr&&gm.S.ship<2&&!max?` Ship lettuce twice first (${gm.S.ship}/2).`:''}</small></div><button data-buy="${id}" ${max||lock||!free||gm.S.cr<c[l]?'disabled':''}>${max?'Owned':gm.S.buy===id?'On its way':pr&&crateItems().includes('printer')?'On the pad':pr&&hasPrinter()?'Unpacked':ic('coin')+' '+c[l]}</button></div>`;}setHTML($('goods'),h);}

// what gas is made and used, for the whole base
const gasPart=()=>{const l=gasNetworks();return l.length?'<h3>Gas networks</h3>'+l.map(({id,name,net,gases})=>`<div class="item"><div>${name}<small>${net.cap?`${pctText(gasFill(net.ports[0]))} full, ${net.tanks.length} tank${net.tanks.length===1?'':'s'}`:'no tank'}</small></div>${meters(...gases.flatMap(([k,a,b])=>[(a||!b)&&gasMeter(k,a,'in',id),b&&gasMeter(k,b,'out',id)]))}</div>`).join(''):'';};
export function powerPanel(){const here=hereNet();if(here){const f=netInfo(here),own='net:'+here[0];setHTML($('pinfo'),`<h3>${f.name}, next to you</h3><p>${f.cap?`Stored ${storedText(f.e,f.cap)}${f.home?'. '+podState():''}`:'No battery, so its power goes to waste.'}</p><p>${f.home?'The reactor and ':''}${f.suns} solar ${f.suns===1?'panel':'panels'}.</p>${meters(makeMeter(f.gen*60,own),f.home&&useMeter(gm.B.use*60,own))}${flowGraph(own,'power')}<p>${gm.S.rooms.length?'This network has no cable to the base. Connect it to share its power.':'This network has no cable to the shelter. Connect it to share its power.'}</p><h3>Base</h3><p>Stored ${storedText(gm.S.power,powerCap())}</p>`);return;}
const pedal=pedalling(),bal=gm.net+pedal,min=bal<-.005?(gm.S.power+gm.S.heat)/-bal/60:0,sun=gm.S.objs.filter(o=>o.k==='solar'&&gm.LINK.has('g'+o.id)),n=sun.length,loose=gm.S.objs.filter(o=>plugs(o)&&!gm.LINK.has('g'+o.id)).length,dust=n?sun.reduce((a,o)=>a+o.dust,0)/n:0,row=(a,sub,v)=>`<div class="item"><div>${a}<small>${sub}</small></div>${v}</div>`;
const users=[['air','Ventilation',`${gm.S.rooms.length} room${gm.S.rooms.length===1?'':'s'}, ${powerText(.2)} each`],['o2','Oxygen generator',gm.S.bar<gm.S.setbar-.005?'filling the base':'holding the pressure'],['room','Room lights',`${gm.S.rooms.length} room${gm.S.rooms.length===1?'':'s'}, ${powerText(.1)} each`],['lamps','Grow lamps',gm.litBeds+' lit'],['melt','Ice melter',gm.S.ice+' ice waiting'],['furnace','Furnace',busyWith('furnace')||busyWith('furnace',gm.S.sh)?'smelting':'idle',up('furnace')||pod()],['grinder','Grinder',busyWith('grinder')?'grinding':'idle',up('grinder')],['press','Press',busyWith('press')?'pressing':'idle',up('press')],['centrifuge','Centrifuge',busyWith('centrifuge')?'spinning':'idle',up('centrifuge')],...procs().filter(b=>!MACH[b]).map(b=>[b,XMETA['x'+b].name,'working']),['print','3D printer',gm.draws.print?'printing':'idle',up('printer')||pod()||gm.draws.print],['lab',hasAI()?'Research station, advanced':'Research station',gm.S.res?`studying, ${energyText(labKWh())} to go`:'idle',up('lab')],['drip',up('drip')?'Drip irrigation':'Water trays',(trays=>[up('drip')&&'beds',trays&&'water trays'].filter(Boolean).join(' and ')+(up('drip2')?', with Water saver':''))(spots().some(q=>q.t.auto)),spots().some(q=>q.t.auto)||up('drip')],['recycle',recyclers().length>1?'Water recyclers':'Water recycler','giving water back',recyclers().length],['gpump','Gas pumps',`${gasDevs().filter(o=>isPump(o)&&pumpWorks(o)).length} pumping, ${powerText(GAS.kw)} each`],['gfilter','Gas filters',`${gasDevs().filter(o=>isFilter(o)&&pumpWorks(o)).length} filtering, ${powerText(FILTER.kw)} each`],['gmixer','Gas mixers',`${mixers().filter(mixWorks).length} mixing, ${powerText(MIXER.kw)} each`],['liquefier','Liquefiers',(n=>`${n} running, up to ${powerText(LIQUEFY.kw)} each`)(liquefiers().filter(liqWorks).length)],['scrubber',scrubbers().length>1?'CO2 scrubbers':'CO2 scrubber',(n=>`${n} capturing, up to ${powerText(SCRUB.kw)} each`)(scrubbers().filter(scrubWorks).length)],['cryo','Cryogenic tanks',(n=>`${n} tank${n===1?'':'s'} kept cold`)(cryoTanks().filter(isCooling).length)],['electrolyser',splitters().length>1?'Electrolysers':'Electrolyser',(n=>`${n} running, up to ${powerText(SPLIT.kw)} each`)(splitters().filter(splitWorks).length)],['sort','Sorters and filters',`always on, ${powerText(SORT_KW)} each`],['data','Data network',(n=>`${n} device${n===1?'':'s'}`)(gm.S.objs.filter(isData).length)],['picker','Automatic pickers',`picking, ${powerText(PICK_KW)} each`],['sower','Automatic sowers',`planting, ${powerText(SOW_KW)} each`],['farmcart','Farm rovers',`driving and loading, ${powerText(CART_KW)} each`],['farmpc','Farm computers',`steering sowers, ${powerText(PC_KW)} each`],['gaspc','Gas computer','watching its rules'],['buggy','Hangar','charging the buggy',!!ofKind('buggy')],['miner','Mining rigs',rigsDigging().length+' digging',gm.S.objs.some(o=>isRig(o.k))]].filter(a=>a.length<4||a[3]);
setHTML($('pinfo'),`<h3>Base</h3><p>Stored ${storedText(gm.S.power,powerCap())}</p><div class="meters lead">${balanceMeter(bal*60,'net:base')}</div><p>${powerState()[0]||'Enough for the coming day'}.</p>${gm.FC.off!==null&&!gm.lampsOff&&bal<=.005?`<p>Then the machines slow down. ${gm.FC.dead===null?`The last ${energyText(RESERVE.keep)} keep the air on.`:`Air loses power in ${timeText(gm.FC.dead)}.`}</p>`:''}${coldWarning()}${flowGraph('net:base','power')}${gm.genNow||pedal?'<h3>Coming in</h3>':''}${gm.genNow-gm.cellNow-rtgNow()>1e-9?row('Solar panels',n?`${n} connected${dust>.15?`, dust costs ${Math.round(dust*55)}%`:''}`:'none working yet',makeMeter((gm.genNow-gm.cellNow-rtgNow())*60,kindName('solar','All solar panels'))):''}${rtgNow()?row('Shelter reactor and RTGs','day and night',makeMeter(rtgNow()*60,kindName('rtg','Shelter reactor and RTGs'))):''}${gm.cellNow>0?row(cells().length>1?'Fuel cells':'Fuel cell',`${cells().filter(cellWorks).length} running on hydrogen and oxygen`,makeMeter(gm.cellNow*60,kindName('cell','All fuel cells'))):''}${pedal?row('Exercise bike','pedalling',makeMeter(pedal*60,'bike')):''}<h3>Going out</h3>${users.filter(a=>gm.draws[a[0]]>0).map(([k,a,sub])=>row(a,sub,useMeter(gm.draws[k]*60,kindName(k,a)))).join('')||'<p><small>Nothing is using power.</small></p>'}${(l=>l>0?row('Lost while charging',`batteries keep ${KEPT}`,powerMeter(l,'in',{word:'Loses',to:'net:base'})):'')(baseLoss())}${gasPart()}${gm.NETS.length?'<h3>Not connected to the base</h3>'+gm.NETS.map(n=>{const f=netInfo(n);return row(f.name,`${f.suns} solar, ${f.cap?`${storedText(f.e,f.cap)} stored`:'no battery'}`,makeMeter(f.gen*60,'net:'+n[0]));}).join(''):''}<p><small>Each airlock cycle costs ${energyText(gm.S.setbar)}. The last ${energyText(RESERVE.keep)} are kept for air and the airlock.</small></p>`);}


export const spotRect=t=>{const m=t.i!==undefined&&gm.S.wall.find(a=>a.id===t.i);return m?wallRect(m.k,m.at):ITEMS[t.k];};

export function deconWhy(id){const k=itemKey(id),pp=gm.S.pipes.filter(p=>p.includes(id)).length,gp=id==='pad'&&padTank()?pipesOn(padTank()).length:0;if(gp&&!bagFits({[k]:1,gpipe:gp}))return 'Make room in your backpack for its gas pipes too';if(fitN(k)<1)return `Free ${cellsOf(k)} backpack slot${cellsOf(k)>1?'s':''} first`;if(!bagFits({[k]:1,pipe:pp}))return 'Make room in your backpack for its pipes too';if(linkOf(id))return 'Take its data link out first';
if(isRm(id)){const [x,y]=rmAt(id),old=gm.S.rooms,at=roomOf(x,y),parts=at?partsOf(at):[],rest=old.filter(r=>!parts.includes(r)),box=rmRect(x,y);if(!at)return 'That room is already gone';if(paned(at)&&!bagFits({[k]:1,panes:1}))return 'Make room in your backpack for its reinforced panes too';if(!rest.length){if(!pod()&&!landerHere())return 'Keep one room: the shelter and the lander are gone';if(!gm.S.lockOff)return 'Pick up the airlock first';if(up('cat')||up('lights'))return `Pick up the ${up('cat')?'moon cat':'fairy lights'} first`;if(hopN()>0)return 'Empty the hopper first';}
if(Object.keys(ITEMS).some(i=>owned(i)&&over(ITEMS[i],box)))return 'Empty this room first';if(gm.S.wall.some(m=>parts.some(r=>m.at[0]===r[0]&&m.at[1]===r[1])))return 'Take the wall items off this room first';if(gm.S.objs.some(o=>over(o,box)&&inRoom(o.x+o.w/2,o.y+o.h/2)))return 'Move any chests, planters, grow lights, farm machines or beacons out of this room first';if(cartIn(box))return 'Wait until the farm rover has left this room';if(Object.keys(gm.S.belts).some(k=>{const b=tileRect(k);return over(b,box)&&inRoom(b.x+4,b.y+4);}))return 'Pick up the belts and hatches in this room first';if(!gm.S.lockOff&&parts.some(r=>gm.S.lock[0]===r[0]&&gm.S.lock[1]===r[1]))return 'Move the airlock off this room first';if(groups(rest).length>groups(old).length)return 'That would split the base';
const was=Object.keys(ITEMS).filter(i=>owned(i)&&floorOK(i)),in0=gm.S.objs.filter(boxOnFloor);gm.S.rooms=rest;remap();rebuild();const ok=was.every(floorOK)&&in0.every(boxOnFloor)&&reachOK();gm.S.rooms=old;remap();rebuild();return ok?'':'Something next to it needs this room, move that first';}
if(id==='lock')return P.lock||inLock(P.x,P.y)?'Step out of the airlock first':'';
if(id==='pad'){if(padBusy())return padBusy();if(gm.S.crate)return 'Unpack the crate beside the pad first.';if(Object.values(gm.S.hold||{}).some(v=>v>0)||gm.S.buy)return 'Empty the cargo hold first.';}
if(id==='print'&&(gm.S.job||ALL.some(i=>gm.S.out[i]>0||gm.S.mat[i]>0)))return 'Finish printing and empty the printer first';
if(id==='lab'&&gm.S.res)return 'Finish the research first';if(id==='lab'&&hasAI()&&!bagFits({lab:1,aicomp:1,pipe:pp}))return 'Make room in your backpack for its AI computer too';
if(id==='melt'&&gm.S.ice>0)return 'Take the ice out first';if(MACH[id]&&[MACH[id].in,MACH[id].out].some(q=>Object.values(gm.S[q]).some(v=>v>0)))return 'Empty it first';
if(/^p\d/.test(id)){const p=gm.S.plots[+id.slice(1)];if(p.c||p.x)return 'Harvest or clear this bed first, or use Move';if(p.s&&!bagFits({[k]:1,support:1}))return 'Make room in your backpack for its support too';}
return '';}

export function deconstruct(id){const why=deconWhy(id);if(why){no(why);return;}const k=itemKey(id);
if(mountOf(id))gm.S.wall=gm.S.wall.filter(m=>'w'+m.id!==id);
else if(isRm(id)){const [x,y]=rmAt(id),box=rmRect(x,y),parts=partsOf(roomOf(x,y)),within=[P,CAT].filter(e=>hit(box,e.x,e.y)&&inRoom(e.x,e.y));if(paned(parts[0]))give('panes',1);regrid(()=>{gm.S.rooms=gm.S.rooms.filter(r=>!parts.includes(r));remap();const n=gm.S.wires.length;gm.S.wires=gm.S.wires.filter(w=>(gm.S.rooms.length||!w.includes('base'))&&cableLen(w[0],w[1])<=CABLE);if(!gm.S.rooms.length)gm.S.bar=gm.S.air=0;if(n>gm.S.wires.length)give('cable',n-gm.S.wires.length);});rebuild();
for(const e of within){const to=freeNear(e.x,e.y,inRoom);if(to){[e.x,e.y]=to;e.path=[];}}}
else if(id==='lock')gm.S.lockOff=1;
else if(['cat','lights','pad'].includes(id)){if(!up(id))return;if(id==='pad'&&padTank()){const l=pipesOn(padTank());if(l.length)give('gpipe',cutPipes(l));}gm.S.up[id]=0;if(id==='pad'&&!landerHere()){gm.S.rocket='gone';gm.S.rkt=0;}}
else{if(!owned(id))return;gm.S.off[id]=1;if(k==='bed'&&gm.S.plots[+id.slice(1)].s){delete gm.S.plots[+id.slice(1)].s;gm.S.bag.support=(gm.S.bag.support||0)+1;}if(id==='print'){gm.S.up.printer=0;gm.S.loop=null;}if(id==='lab'){gm.S.up.lab=0;if(hasAI()){delete gm.S.up.aicomp;gm.S.bag.aicomp=(gm.S.bag.aicomp||0)+1;}}if(id==='rug')gm.S.up.rug=0;if(MACH[id])gm.S.up[id]=0;}
{const n=gm.S.pipes.length;gm.S.pipes=gm.S.pipes.filter(p=>!p.includes(id));give('pipe',n-gm.S.pipes.length);}
gm.S.bag[k]=(gm.S.bag[k]||0)+1;relayout();sfx('drop');puff(P.x,P.y-6,'#cfc8dc',10);float(ITEMN[k]+' picked up',P.x,P.y-26,'#c9f29b');save();hud();}

export const NAMES={pad:'landing pad',wtank:'water tank',o2gen:'oxygen generator',press:'press',centrifuge:'centrifuge',furnace:'furnace',grinder:'grinder',cat:'moon cat',lights:'fairy lights',lab:'research station',term:'shop terminal',print:'3D printer',melt:'ice melter',cot:'bed',shelf:'shelf',bike:'bike',rug:'rug',lock:'airlock'},nameOf=id=>mountOf(id)?ITEMN[mountOf(id).k].toLowerCase():isRm(id)?({tube:'tube',gtube:'glass corridor',bigdome:'large glass dome'})[itemKey(id)]||'room':NAMES[id]||(obj(id)?PART[kindOf(obj(id))].toLowerCase().replace('rtg','RTG'):'garden bed');

export function placeCtx(id){const r=ctxRect(id),c=$('ctx'),below=r.y+r.h+36<gm.camY+gm.VH;c.style.display='flex';const half=c.offsetWidth/2,w=$('wrap').clientWidth;c.style.left=clamp((r.x+r.w/2-gm.camX)/gm.VW*w,half+2,w-half-2)+'px';c.style.top=clamp((below?r.y+r.h+5-gm.camY:r.y-5-gm.camY)/gm.VH*$('wrap').clientHeight-(below?0:c.offsetHeight),2,$('wrap').clientHeight-c.offsetHeight-2)+'px';}

export const MODES=['Off','Always on','Sun only'];

export function menuHTML(id){const btn=(attr,icon,text,tip,cls='')=>`<button class="tool ${cls}" ${attr} title="${tip}" aria-label="${tip}">${ic(icon)}<span>${text}</span></button>`,sw=(k,icon,label,v)=>btn(`data-sw="${k}"`,icon,['Off','On','Sun only'][v],`${label}: ${MODES[v]}. Click to change`,'m'+v);let h='';
if(id.startsWith('ore:'))return `<button data-cmd="clearAsk">Clear permanently</button>`;
if(isBelt(id))return (smartAt(id.slice(5))?btn('data-cmd="bsort"',gm.S.hat[id.slice(5)].t,'Set up','Choose what goes where'):'')+btn('data-cmd="brot"','move','Turn','Turn this piece')+(gm.S.hat[id.slice(5)]?'':btn('data-cmd="bgo"',beltItem(id.slice(5)),'Lay more','Drag to lay belt'))+btn('data-cmd="bdel"','take','Pick up','Pick up this piece');
{const q=spot(id);if(q){const {i,p}=q;if(p.c&&p.g>=1&&known('collectSeeds')){const s=seedsFrom(q);h+=btn('data-cmd="cropSeeds"',s.k,'Take seeds',`Harvest as ${s.n} ${ITEMN[s.k].toLowerCase()} instead of ${s.n/SEEDS_PER} ${CROPS[p.c].n.toLowerCase()}`);}if(p.c)h+=btn('data-cmd="cropAsk"',p.c,'Clear','Take the plant out');if(p.s)h+=btn('data-cmd="propDown"','support','Take support','Take the plant support off');else if(canHold(q.t)&&(known('support')||gm.S.bag.support>0))h+=btn('data-cmd="propUp"','support','Add support','Put a plant support here');if(p.c&&p.g<1&&!p.f&&(known('xcompost')||gm.S.bag.plantfood>0))h+=btn('data-cmd="cropFeed"','plantfood','Plant food'+(foodFor(q.t)>1?` ×${foodFor(q.t)}`:''),`Give ${foodFor(q.t)} plant food: a fifth less time until the harvest`);h+=sw('lamp:'+i,'lamp','Grow lamp',p.l??1);if(selfWaters(q))h+=sw('drip:'+i,'water',q.t.auto?'Self-watering':'Drip irrigation',p.d??1);if(knowsAuto()){const v=+autoOn(p),tip=`Automatic work: ${v?'On':'Off'}. Click to change`;h+=btn(`data-sw="auto:${i}" aria-pressed="${!!v}"`,'picker',v?'On':'Off',tip,'m'+v);}}}
if(id==='melt')h+=sw(id,'ice','Melter',gm.S.sw[id]);
if(id==='lab'){const v=benchView();for(const s of ['left','right'])if(v.ai?v.side!==s:gm.S.bag.aicomp>0)h+=btn(`data-cmd="ai${s}"`,'aicomp',v.ai?`Computer ${s}`:`Install ${s}`,v.ai?`Move the AI computer to the ${s} slot`:`Install the AI computer in the ${s} slot`);}
if(id==='ship'&&landerHere())h+=btn('data-cmd="recy"','take','Recycle','Recycle the lander for parts');else if(obj(id)&&obj(id).k==='shelter')h+=btn('data-cmd="recy"','take','Recycle','Recycle the shelter');else if(obj(id)){if(canFlip(obj(id)))h+=btn(`data-cmd="gasFlip"`,obj(id).k,flipLabel(obj(id)),flipLabel(obj(id))+' this '+nameOf(id));h+=btn('data-cmd="take"','take','Pick up','Pick up');if(gm.S.wires.some(w=>w.includes(id)))h+=btn('data-cmd="unplug"','unplug','Unplug','Unplug the power cables');if(linksOf(id).length)h+=btn('data-cmd="dunplug"','dcable','Unplug data','Unplug the data cables');if(isGasDev(obj(id))&&pipesOn(obj(id)).length)h+=btn('data-cmd="gasUnpipe"','unplug',gm.S.pipes.some(p=>p.includes(id))?'Unpipe gas':'Unpipe','Take the gas pipes off');}
if(gm.S.pipes.some(p=>p.includes(id)))h+=btn('data-cmd="unpipe"','unplug',isGasDev(obj(id))?'Unpipe water':'Unpipe','Take the pipes off');
if(isRm(id)){h+=floorButton();const r=roomOf(...rmAt(id));if(r?.[2]==='bigdome'){if(paned(r))h+=btn('data-cmd="paneDown"','panes','Take panes','Take the reinforced panes off');else if(known('panes')||gm.S.bag.panes>0)h+=btn('data-cmd="paneUp"','panes','Reinforce','Put reinforced panes on this dome');}}if(item(id))h+=btn(`data-move="${id}"`,'move','Move','Move '+nameOf(id));if(!obj(id)&&(item(id)||isRm(id)||['cat','lights'].includes(id)))h+=btn('data-cmd="decon"','take','Pick up','Deconstruct '+nameOf(id));return h;}

// taking out a plant that still lives always asks first. 'cropRipe' is a yes that knew about the ripe fruit, 'cropYes' one that did not
// The yes stands where Clear was, so for ASKED ms after each new question it does nothing: a second quick press never answers it. Cancel works at once
// Tapping on does not answer it either: every press within the wait starts the wait again, so a yes only counts after ASKED ms without one. early: the last press came down within the wait, and holding it longer does not make it a yes
const ASKED=400;let askedAt=-ASKED,answeredAt=-ASKED,answeredBox=null,burst=null;const SAME=24;let early=false;
// the buttons that take the menu away from above a bed. Presses that follow must not reach what lay behind it. decon is Pick up on a garden bed, take on a planter
const LEAVES=['cropYes','cropRipe','cropNo','propUp','propDown','paneUp','paneDown','cropFeed','cropSeeds','take','decon'];
document.addEventListener('pointerdown',e=>{const soon=e.timeStamp-askedAt<ASKED,l=[...document.querySelectorAll('#ctx .nope,#machine.on .nope')];if(e.isPrimary)early=soon;if(!soon||!l.length)return;askedAt=Math.max(askedAt,e.timeStamp);for(const b of l){b.style.animation='none';void b.offsetWidth;b.style.animation='';}},true); // and the button turns pale again
// The menu goes away with the answer, so a quick extra press lands on the ground behind it. The ground ignores new presses for just as long; when is the time of the press itself
export const justAnswered=when=>when-answeredAt<ASKED;
// Someone who goes on tapping the same point (within SAME pixels of the answer) gets nothing either: each such press makes the wait start again there, and only there, until the point is left alone for ASKED ms
const goesOn=e=>{if(!burst||Math.hypot(e.clientX-burst.x,e.clientY-burst.y)>SAME||e.timeStamp-burst.t>=ASKED)return false;burst.t=Math.max(burst.t,e.timeStamp);return true;};
export const extraPress=e=>goesOn(e)||justAnswered(e.timeStamp);
// the same for a press on what else lay behind the question, such as the seeds: only where the question stood
export const behindAnswer=e=>{const b=answeredBox;return goesOn(e)||!!b&&justAnswered(e.timeStamp)&&e.clientX>=b.left&&e.clientX<=b.right&&e.clientY>=b.top&&e.clientY<=b.bottom;};
export function askClear(id){const q=spot(id);if(!q||!q.p.c){hideCtx();return;}const n=(CROPS[q.p.c].one||CROPS[q.p.c].n).toLowerCase(),ripe=q.p.g>=1,two=manyOf(q.t)>1,got=yieldOf(q.t,q.p.c),plant=CROPS[q.p.c].tree?'tree':'plant';
$('ctx').innerHTML=`<div id="cstat"></div><p class="ask">Clear ${two?`both ${n} plants`:`this ${n} ${plant}`}? You get nothing back.${ripe?two?`<b>What is ripe on them will be lost too. Harvest it first to keep it.</b>`:got>1?`<b>The ${got} ripe ${CROPS[q.p.c].n.toLowerCase()} will be lost too. Harvest them first to keep them.</b>`:`<b>The ripe ${n} will be lost too. Harvest it first to keep it.</b>`:''}</p><button class="nope" data-cmd="${ripe?'cropRipe':'cropYes'}">Clear ${plant}${two?'s':''}</button><button data-cmd="cropNo">Cancel</button>`;askedAt=performance.now();ctxStats();}
function clearPlant(id,cmd){const q=spot(id);if(!q)return;const {p,r,t}=q;if(!p.c&&!p.x)return;if(p.c&&p.g>=1&&cmd!=='cropRipe'){no('It is ripe now. Harvest it, or clear it again');return;}
// what was still planned for this plant would now plant and pay for a new one
const old=t=>t&&t.k==='plot'&&spot(t.i)?.p===p;P.queue=P.queue.filter(t=>!old(t));if(old(P.cur)){P.cur=null;P.path=[];}
const tree=p.c&&CROPS[p.c].tree;emptyPlot(p);sfx('plant');puff(r.x+r.w/2,r.y+6,'#8a6a3f',12,-20);float(manyOf(t)>1?'Plants cleared':tree?'Tree cleared':'Plant cleared',r.x+r.w/2,r.y-4,'#e8cfa0');save();hud();}

// a plant support goes on a bed or slim planter, with or without a plant, and comes back whole. It waits in the backpack or stands on one place, never both
function setSupport(id,on){const q=spot(id);if(!q||/^p/.test(id)&&!owned(id))return;const {p,r,t}=q,bag=gm.S.bag;if(!!p.s===on)return;
if(on){if(!canHold(t)){no(`A ${t.name} cannot hold a plant support`);return;}if(!(bag.support>0)){no('No plant support in your backpack. Print one first');return;}bag.support--;p.s=1;}
else{if(onVine(p)){no('The grapes need it. Clear them first');return;}if(fitN('support')<1){no('No room in your backpack');return;}delete p.s;bag.support=(bag.support||0)+1;}
sfx(on?'buy':'drop');puff(r.x+r.w/2,r.y+r.h,'#cfc8dc',8);float(on?'Support added':'Support in your backpack',r.x+r.w/2,r.y-6,'#c9f29b');save();hud();}

// plant food works on the plant that stands there, until its harvest. It is used up at once and never comes back
function giveFood(id){const q=spot(id);if(!q||/^p/.test(id)&&!owned(id))return;const {p,r,t}=q,bag=gm.S.bag,w=foodWhy(q,bag.plantfood||0);if(w){no(w);return;}
bag.plantfood-=foodFor(t);p.f=1;sfx('plant');puff(r.x+r.w/2,r.y+r.h/2,'#ffe08a',9,-14);float('Plant food given',r.x+r.w/2,r.y-6,'#c9f29b');save();hud();}

// a ripe plant gives seeds instead of its crop: all of them at once or nothing. A plant that bears again stays, as after any harvest
function takeSeeds(id){const q=spot(id);if(!q||/^p/.test(id)&&!owned(id)||!known('collectSeeds'))return;const w=seedsWhy(q),{r}=q;if(w){no(w);return;}
const {k,n}=seedsFrom(q);reap(q);gm.S.bag[k]=(gm.S.bag[k]||0)+n;sfx('pick');puff(r.x+r.w/2,r.y+3,'#e8cfa0',9,-24);float(`+${n} ${ITEMN[k].toLowerCase()}`,r.x+r.w/2,r.y-4,'#c9f29b');save();hud();}

export const near=id=>rectDist(ctxRect(id),P.x,P.y)<=18;

export function use(id,cmd){if(isBelt(id)){const k=id.slice(5);if(gm.S.belts[k]===undefined)return;if(cmd==='brot'){const t=gm.S.hat[k]?.t,l=t&&!isRoute(t)?pieceDirs(t,k):[0,1,2,3];if(l.length){const d=l[(l.indexOf(gm.S.belts[k])+1)%l.length];if(t==='under')setPiece(k,t,d);else gm.S.belts[k]=d;}sfx(l.length>1?'switch':'no');}else if(cmd==='bsort'){openSorter(k);return;}else if(cmd==='bdel')liftBelt(k);else startLay(beltItem(k));save();hud();return;}
if(cmd==='cropYes'||cmd==='cropRipe'){clearPlant(id,cmd);return;}if(cmd==='propUp'||cmd==='propDown'){setSupport(id,cmd==='propUp');return;}if(cmd==='paneUp'||cmd==='paneDown'){setPanes(id,cmd==='paneUp');return;}if(cmd==='cropFeed'){giveFood(id);return;}if(cmd==='cropSeeds'){takeSeeds(id);return;}
if(cmd==='move')startMove(id);else if(cmd==='unplug'){const nw=gm.S.wires.length;if(!bagFits({cable:gm.S.wires.filter(w=>w.includes(id)).length})){no('No room in your backpack for the cables');return;}regrid(()=>{gm.S.wires=gm.S.wires.filter(w=>!w.includes(id));});give('cable',nw-gm.S.wires.length);sfx('switch');save();hud();}
else if(cmd==='dunplug'){const l=linksOf(id);if(!bagFits({dcable:l.length})){no('No room in your backpack for the data cables');return;}gm.S.dataLinks=gm.S.dataLinks.filter(w=>!l.includes(w));give('dcable',l.length);relinkData();sfx('switch');save();hud();}
else if(cmd==='recy'){if(id==='ship')recycleLander();else recycle();}else if(cmd==='decon')deconstruct(id);else if(cmd==='aileft'||cmd==='airight'){if(id==='lab'&&installAI(cmd.slice(2))){relayout();hud();}}
else if(cmd==='unpipe'){const n=gm.S.pipes.length;if(!bagFits({pipe:gm.S.pipes.filter(p=>p.includes(id)).length})){no('No room in your backpack for the pipes');return;}gm.S.pipes=gm.S.pipes.filter(p=>!p.includes(id));give('pipe',n-gm.S.pipes.length);sfx('switch');save();hud();}
else if(cmd==='gasFlip')flipGas(obj(id));else if(cmd==='gasUnpipe'){const l=pipesOn(obj(id));if(!bagFits({gpipe:l.length})){no('No room in your backpack for the gas pipes');return;}give('gpipe',cutPipes(l));sfx('switch');save();hud();}
else if(cmd==='take'){const o=obj(id);if(!o)return;const gas=isGasDev(o)?pipesOn(o):[];if(isPlanter(o)&&(o.plot.c||o.plot.x)){no(`Harvest or clear this ${bedLike(SOIL[o.k])?'bed':'planter'} first, or use Move`);return;}if(isChest(o)){if(Object.values(o.items||{}).some(Boolean)){no('Empty this chest first');return;}if(isOn('chest'))panel(null);delete gm.S['chestGrid'+o.id];}if(linkOf(id)){no('Take its data link out first');return;}if(isRack(o)&&o.bays.some(Boolean)){no('Eject all drives first');return;}if(isData(o)&&isOn('digital'))panel(null);if(isXMach(o)){if(Object.values(o.inv||{}).some(Boolean)||Object.values(o.out||{}).some(Boolean)||o.job){no('Empty this machine first');return;}if(gm.xmId===o.id){if(isOn('machine'))panel(null);gm.xmId=null;}}if(isFarmer(o)){if([o.inv,o.out,o.items].some(l=>Object.values(l||{}).some(Boolean))){no(isCart(o)&&!cartHome(o)?'It still carries crops. Wait until it is back':KEYS.some(k=>o.inv?.[k]>0||o.out?.[k]>0||o.items?.[k]>0)?'Take the crops out first':'Take the seeds out first');return;}if(gm.xmId===o.id){if(isOn('machine'))panel(null);gm.xmId=null;}}if((isBreeder(o)||isGasDev(o))&&gm.xmId===o.id){if(isOn('machine'))panel(null);gm.xmId=null;}const ore=isRig(o.k)&&o.buf?o.item||'ice':null;const prop=o.plot?.s?1:0;if(!bagFits({[kindOf(o)]:1,support:prop,lining:o.lined?1:0,gpipe:gas.length,...(ore?{[ore]:1}:{}),cable:gm.S.wires.filter(w=>w.includes(id)).length,pipe:gm.S.pipes.filter(p=>p.includes(id)).length,dcable:linksOf(id).length})){no(isData(o)?'Make room for the device and its cables':gas.length?'Make room for its gas pipes too':prop?'Make room for its plant support too':o.lined?'Make room for its lining too':'No room in your backpack');return;}const kept=isRecycler(o)?keepPend(o):0;if(kept&&keptText())float(keptText()+' waits for the next one you place',o.x+o.w/2,o.y-14,'#8fdcf2');if(gas.length)give('gpipe',cutPipes(gas));if(isGasTank(o)&&keepGas(o))float('Its gas waits for the next '+nameOf(id),o.x+o.w/2,o.y-14,'#ffd9a0');give('dcable',linksOf(id).length);gm.S.dataLinks=gm.S.dataLinks.filter(w=>!w.includes(id));const np=gm.S.pipes.length,nw=gm.S.wires.length;regrid(()=>{gm.S.objs=gm.S.objs.filter(b=>b!==o);});if(isSower(o))keepLeft(o);if(isPc(o))forgetPc(o);if(isGasPc(o))keepRules(o);give(kindOf(o),1);if(prop)give('support',1);if(o.lined)give('lining',1);if(ore)give(ore,1);give('cable',nw-gm.S.wires.length);gm.S.pipes=gm.S.pipes.filter(p=>!p.includes(id));give('pipe',np-gm.S.pipes.length);relayout();sfx('drop');puff(o.x+o.w/2,o.y+o.h,'#cfc8dc',8);save();hud();}
else{flip(cmd);openMenu(id);}}

// when: the time of the press itself, which can be earlier than now on a slow phone. press: the click, unless it was done with the keyboard
export function need(id,cmd,when=performance.now(),press=null){if(!id)return;
if(id.startsWith('ore:')){
 const i=id.slice(4),n=node(i);if(!n||n.dead){hideCtx();return;}
 if(cmd==='clearAsk'){$('ctx').innerHTML=`<div id="cstat"></div><button style="background:#942f44;border-color:#ff8590" data-cmd="clearYes">Confirm · no respawn</button><button data-cmd="clearCancel">Cancel</button>`;ctxStats();return;}
 hideCtx();if(cmd==='clearYes')addTask({k:'ore',i,clear:true,ox:n.x,oy:n.y});return;
}if((cmd==='cropYes'||cmd==='cropRipe')&&(when-askedAt<ASKED||press&&early))return;
if(cmd==='cropAsk'||cmd==='cropYes'&&spot(id)?.p.g>=1){askClear(id);return;}if(LEAVES.includes(cmd)){answeredBox=$('ctx').getBoundingClientRect();answeredAt=performance.now();burst=press&&{x:press.clientX,y:press.clientY,t:answeredAt};}hideCtx();if(cmd==='cropNo')return;if(!P.cur&&!P.lock&&!P.path.length&&near(id))use(id,cmd);else{P.queue=[];P.cur=null;P.path=[];addTask({k:'use',id,cmd,i:id+cmd});}}

export function flip(k){const [a,i]=k.split(':');if(i===undefined)gm.S.sw[a]=(gm.S.sw[a]+1)%3;else{const q=spot(/^g/.test(i)?i:+i);if(!q)return;const p=q.p,f=a==='lamp'?'l':'d';if(a==='auto')flipAuto(p);else p[f]=((p[f]??1)+1)%3;}sfx('switch');save();hud();}

export function hideCtx(){gm.menuId=null;$('ctx').style.display='none';$('ctx').innerHTML='';}

// how something is doing: a title, rows of [label, value], and a bar from 0 to 1 where that helps
const smartRows=h=>h.t==='fout'?[['Takes out',ruleText(rulesOf(h)[0])]]:h.t==='pmerge'?[['Goes first',INS[h.p??1]]]:rulesOf(h).map((r,i)=>[SIDES[i],ruleText(r)]);
// what the Water saver does at this place, once it is installed. A water tray always says how its own pump is doing
const saverRow=q=>{const d=q.p.d??1,n=drink(q,true);return (q.t.auto||up('drip')&&up('drip2'))&&[q.t.auto?'Waters itself':'Water saver',!d?q.t.auto?'Switched off':'Drip irrigation is off':!mode(d)?'Waits for the sun':gm.lampsOff?'No power':!supplyAt(q,n)?'Not enough water':n+' water a refill'];};
export function statsOf(id){if(id.startsWith('ore:')){const i=id.slice(4),n=node(i);return {t:ITEMN[n.k],rows:[['Left to mine',nodeLeft(i)],['After clearing','Buildable forever']]};}const pct=v=>Math.round(clamp(v,0,1)*100)+'%',o=obj(id),nm=isBelt(id)?ITEMN[gm.S.hat[id.slice(5)]?.t||beltItem(id.slice(5))]:isRm(id)?roomTitle(id):nameOf(id),t=nm[0].toUpperCase()+nm.slice(1),out=(rows,bar,c)=>({t,rows:rows.filter(Boolean),bar,c}),link=()=>gm.LINK.has(id)?null:['Cable',wired(id)?'Connected to the shelter':'Not connected']; // a cable to the base is the normal case and needs no words
const run=(k,s,off=gm.lampsOff,p=gm.pace)=>{const M=MACH[k],i=busyWith(k,s);return i?off?'No power':'Making '+ITEMN[M.make[i]].toLowerCase()+slow(p):'Idle';},job=(j=gm.S.job,off=gm.lampsOff,p=gm.pace)=>j?off?'No power':`Printing${(j.n||1)>1?' '+(j.done+1)+'/'+j.n:''}, ${secsLeft(j.t,p)} left`:'Idle';
if(isBelt(id)){const k=id.slice(5),b=gm.S.bits[k];return out([['Carrying',b?ITEMN[b.k]:'Nothing'],['Status',pieceState(k)],...flowRows(k),...(gm.S.hat[k]?.t==='under'?[['Part',gm.S.hat[k].e?'Exit':'Entrance']]:[]),...(smartAt(k)?[...smartRows(gm.S.hat[k]),['Uses',useSign(id)]]:[])]);}
{const q=spot(id);if(q){const {p,t}=q,shared=[...(lightsOver(q).length?[['Shared light','Lamp uses 40% less']]:[]),...(knowsAuto()?[['Automatic work',!autoOn(p)?'Switched off':[pickersOver(q).length&&'Picked when ripe',sowersOver(q).length&&'Planted when empty'].filter(Boolean).join(', ')||'No machine in reach']]:[])];if(p.x)return out([['Plants',bedLike(t)?'Withered, clear the bed':'Withered, clear the planter']]);if(!p.c)return out([['Growing','Nothing planted'],manyOf(t)>1&&['Plants',manyOf(t)+' of one crop'],t.tree&&['Fits','One apple tree'],(manyOf(t)>1||gm.S.bag[seedOf(gm.S.seed)]>0)&&['Seeds',seedText(q,gm.S.seed)],...(t.slow!==1?[['Crops take',[t.slow+'x as long',...KEYS.filter(k=>t.slow>1&&up(k)&&CROPS[k].small).map(k=>'not '+CROPS[k].n.toLowerCase())].join(', ')]]:[]),...(t.shallow?[['Fits',KEYS.filter(k=>!cropWhy(t,k)).map(k=>CROPS[k].n).join(', ')]]:[]),...(t.roots?[['Faster here',KEYS.filter(k=>up(k)&&CROPS[k].deep).map(k=>CROPS[k].n).join(', ')||'Carrots and potatoes']]:[]),...(p.s?[['Support','For tomatoes and grapes']]:[]),...shared,saverRow(q)]);const w=trouble(p),rests=grownUp(p)&&!w.includes('air');
return out([['Growing',CROPS[p.c].n+(grownUp(p)&&p.g<1?`, ${nextOf(p.c)} `:', ')+pct(p.g)],manyOf(t)>1&&['Plants',manyOf(t)+', cared for as one'],CROPS[p.c].yield&&['Each harvest',yieldOf(t,p.c)+' '+CROPS[p.c].n.toLowerCase()],!atHome(q)&&['Waits','Move it into a large glass dome'],['Water',pct(p.m)],(p.h??1)<.995&&['Health',pct(p.h)],...(w.length?[[rests?'Paused':'Needs help',w.map(k=>WHY[k]).join(', ')]]:[]),!!CROPS[p.c].again&&['Harvests',p.n?p.n+' so far':'Bears again and again'],p.f&&['Plant food',p.g<1?'A fifth less time':'Until you harvest'],p.g<1&&airGain(t,p.c)>.0005&&['CO2',`${Math.max(1,Math.round(airGain(t,p.c)*100))}% faster`],isBred(p.c)&&['Bred',bredText(p.c)],...(p.s?[['Support',onVine(p)?'Holds the vines':CROPS[p.c].held?'Grows faster':'In place']]:CROPS[p.c].held&&canHold(t)?[['Faster with','A plant support']]:[]),...shared,saverRow(q)],p.g,'#9df08a');}}
if(id==='ship'&&landerHere())return out([['Status','Landed, out of fuel'],['Can be recycled',landerWhy()?'Not yet':'Yes, for iron, copper, wafers and alloy'],...(gm.S.rocket==='order'?[['New rocket','Arriving soon']]:[])]);
if(isCozy(o))return out([['A press',COZY[o.k].does]]);
if(isChest(o)){const n=usedCells(o.items||{},'chest');return out([['Slots',n+'/'+capacities[o.k]+' slots']],n/capacities[o.k],'#8fdcf2');}
if(isData(o)){const u=isRack(o)?rackUse(o):null;return out([...devRows(o),...(u?[['Drives',u.n+' / '+o.bays.length],['Items here',fill(u.used,u.cap)]]:[]),...(isPort(o)?[portRow(o)]:[]),...(o.k==='dctrl'?[['Uses',useSign(id)],link()]:[])],u?u.cap?u.used/u.cap:0:undefined,'#9df08a');}
if(isBurner(o))return out(...gasRows(o));
if(isXMach(o)){const d=XMETA[o.k],k=o.k==='xprinter'?o.job:busyX(o);return out([['Status',!gm.LINK.has(id)?'Not connected':gm.lampsOff?'No power':o.k==='xprinter'?(k?'Printing':'Idle'):(k?outFull(o.out,d.make[k],givesOf(d))&&o.prog>=1?'Output is full':'Making '+ITEMN[d.make[k]].toLowerCase():d.pick?waitsFor(o):'Waiting')],d.pick&&[d.pick[0].toUpperCase()+d.pick.slice(1),o.pick?ITEMN[o.pick]:'Not chosen'],['Uses',useSign(id)],['Input',Object.values(o.inv||{}).reduce((a,v)=>a+v,0)],['Output',Object.values(o.out||{}).reduce((a,v)=>a+v,0)]],o.k==='xprinter'?(k?(o.job.done+(1-Math.max(0,Math.min(1,o.job.t/8))))/o.job.n:0):(k?(o.prog||0):0),k&&!gm.lampsOff?'#ffb347':'#6d6886');}
if(id==='wtank'||o&&o.k==='wtank'){const s=supplyOf(id),to=pipeline(id).filter(k=>!s.includes(k)),recs=to.filter(k=>isRecycler(obj(k))).length,els=to.filter(k=>isSplitter(obj(k))).length,fcs=to.filter(k=>isCell(obj(k))).length;return out([['Water',waterText(s)],['Joined to',s.length>1?`${s.length-1} other tank${s.length>2?'s':''}`:'No other tank'],['Piped to',[...to.map(k=>({o2gen:'Oxygen generator',melt:'Ice melter'})[k]),recs>1?recs+' water recyclers':recs&&'Water recycler',els>1?els+' electrolysers':els&&'Electrolyser',fcs>1?fcs+' fuel cells':fcs&&'Fuel cell'].filter(Boolean).join(', ')||'No machine']],fillOf(s),'#8fdcf2');}
if(isRecycler(o)){const s=supplyOf(id),fit=recyclerFit(o);return out([['Status',recyclerState(o)],['Uses',useSign(id)],['To give back',pendText(o)],fullText(o)&&['Buffer',fullText(o)],['Water tank',s.length?waterText(s):'None'],fit&&['Gives back',`Up to ${RECYCLE.share*100}%`],fit&&['Plants here',fit.plants],fit&&['Recyclers',fitText(fit)],keptText()&&['Kept for next',keptText()]]);}
if(o&&o.k==='gasbay')return out(...bayRows(o));
if(isGasDev(o))return out(...gasRows(o));
if(isSower(o)){const s=sowerState(o),n=sowerInfo(o),l=leftText(o);return out([['Status',sowerText(o)],...(pcOf(o)?[['Farm computer','#'+pcOf(o).id]]:[['Crop',o.pick?ITEMN[o.pick]:'Not chosen'],['Enough for',supply(o)+(supply(o)===1?' plant':' plants')]]),['Empty places in reach',n.empty],n.off&&['Switched off',n.off+(n.off===1?' place':' places')],['Uses',useSign(id)],l&&['Left of opened crops',l]],s.progress,s.active?'#ffb347':'#6d6886');}
if(isPicker(o)){const s=pickerState(o),n=pickerInfo(o);return out([['Status',pickerText(o)],['Plants in reach',n.plants],['Ripe now',n.ripe],n.off&&['Switched off',n.off+(n.off===1?' place':' places')],['Uses',useSign(id)],['Output',Object.values(o.out||{}).reduce((a,v)=>a+v,0)]],s.progress,s.active?'#ffb347':'#6d6886');}
if(isBreeder(o)){const l=KEYS.filter(isBred);return out([['Uses','No power'],['Improved crops',l.map(k=>CROPS[k].n).join(', ')||'None yet']]);}
if(isCart(o)){const s=cartState(o),l=chestsBeside(o).length;return out([['Status',cartText(o)],['On board',cargoText(o)||'Nothing'],['Chests beside the dock',l||'None'],['Uses',useSign(id)]],cartLoad(o)/CART_LOAD,s.active?'#ffb347':'#6d6886');}
if(isGasPc(o))return out([['Status',gasPcText(o)],['Rules',`${1+o.rows.length} of ${GPC.most}`],['Uses',useSign(id)]]);
if(isPc(o))return out([['Status',pcText(o)],['Crops to keep',o.rows.length],['Connected sowers',sowersOf(o).length],['Uses',useSign(id)]]);
if(isLight(o)){const n=lightInfo(id);return out([['Plants in reach',n.plants],['Empty places in reach',n.places-n.plants],...(n.shared?[['Also near another light',n.shared]]:[]),['Saves now',powerText(n.kw)]]);}
if(o){if(o.k==='solar')return out([['Making now',makeSign(id)],['In full sun',makeMeter(genOf({...o,dust:0},1)*60)],o.dust>.1&&['Lost to dust',pct(o.dust*.55)],link()],genOf(o,daylight())/genOf({...o,dust:0},1),'#ffe08a');
if(o.k==='bat')return out([['Stored',storedText(o.e,capOf(o))],['Charge',chargeSign(o)],['Charging keeps',KEPT],...(gm.LINK.has(id)?[['Whole base',balanceMeter((gm.net+pedalling())*60,'net:base')]]:[]),link()],o.e/capOf(o),'#9df08a');
if(o.k==='rtg')return out([['Making now',makeSign(id)],link()]);
if(o.k==='miner'){const i=nodeUnder(o);return out([['Status',rigState(o)],['Ice in the patch',i===null?0:nodeLeft(i)],['Uses',useSign(id)],link()]);}
if(o.k==='orerig'){const a=rigPatch(o);return out([['Status',rigState(o)],['Mines',a?ITEMN[a.k]:'Nothing'],['Left in the patch',patchLeft(a)],['Speed',`1 every ${timeText(RIG[o.k].t)}`],['Uses',useSign(id)],link()]);}
if(o.k==='garage'){const b=ofKind('buggy'),h=!!b&&chargerFor(b)===o;return out([['Buggy',!b?'Not built yet':h?chargeText(b):'Not here'],...(h?[['Battery',pct(b.e/10)],['Uses',useSign(id)]]:[]),link()],h?b.e/10:undefined,'#9df08a');}
if(o.k==='shelter'){const f=gm.podNet?netInfo(gm.podNet):{e:gm.S.power,cap:powerCap()};return out([['Stored power',storedText(f.e,f.cap)],...(gm.S.rooms.length?[['Base',gm.podNet?'No cable':'Connected']]:[]),['Reactor',makeSign(id)],['Uses',useSign(id)],['Storage',usedCells(gm.S.sh.mat,'sh')+' / 8 slots'],['Printer',job(gm.S.sh.job,podOff(),podPace())],['Furnace',run('furnace',gm.S.sh,podOff(),podPace())],...(podQuick()?[['Starter speed',quickText()]]:[])],f.e/f.cap,'#9df08a');}
return out(o.k==='pole'?[['Cables',gm.S.wires.filter(w=>w.includes(id)).length],link()]:indoorB(o)?[]:[link()]);}
if(MACH[id]){const i=busyWith(id);return out([['Status',run(id)],['Uses',useSign(id)]],i?gm.S.prog[id]||0:0,'#ffb347');}
if(id==='melt'){const on=gm.S.ice>0&&live('melt')&&!gm.lampsOff&&hasRoom(supplyOf('melt'),2)&&supplyOf('melt').length>0;return out([['Ice',gm.S.ice],['Status',!piped('melt','wtank')?'No pipe':on?'Melting':gm.S.ice&&gm.lampsOff?'No power':'Idle'],['Uses',useSign(id)],['Water tank',supplyOf('melt').length?waterText(supplyOf('melt')):'None']],on?gm.S.melt:0,'#8fdcf2');}
if(id==='o2gen')return out([['Pressure',gm.S.bar.toFixed(2)+' bar'],['Set to',gm.S.setbar.toFixed(1)+' bar'],['Status',airState().replace(/\.$/,'')],['Uses',useSign(id)]],gm.S.bar/1.2,gm.S.bar<.5?'#ff7468':'#8bd66f');
if(id==='pad'){const b=rocketBack();return out([['Rocket',gm.S.rocket==='order'?`Lands in ${timeText(Math.ceil(gm.S.rkt||0))}`:!rocketDown()?'None':b===null?'On the pad':`Back in ${backIn()}`],['Next flight',serviceText()],['Goods aboard',`${gm.S.pad} coins${fuelCost()?`, ${gm.S.pad-fuelCost()} after fuel`:''}`],...(gm.S.crate?[['Delivery','Crate waiting']]:[]),...padFacts()]);}
if(id==='print')return out([['Status',job()],['Uses',useSign(id)],['Prints waiting',ALL.reduce((a,k)=>a+(gm.S.out[k]||0),0)]],jobP(),'#ffb347');
if(id==='lab'){const r=gm.S.res;return out([['Status',r?gm.lampsOff?'No power':`Studying, ${labLeft()} left`.replace('Waiting for power left','waiting for power'):'Idle'],['Bench',hasAI()?'Advanced, all tiers':'Basic, Tiers 1 and 2'],...(hasAI()?[['AI computer',benchView().side==='left'?'Left slot':'Right slot']]:[]),['Uses',useSign(id)],...(r?[['To go',energyText(labKWh())]]:[]),...(hasAI()?[['Tiers 1 and 2','25% faster']]:[]),...(gm.S.labWide===1?[]:[['Size','Compact. Set up again it grows where there is room']])]);}
if(id==='bike')return out([['Makes',makeMeter(PEDAL*60,'bike')+' while you pedal']]);

if(id==='lock'||isRm(id))return out([['Air inside',gm.S.bar.toFixed(2)+' bar'],['Breathable',gm.S.air>=.5?'Yes':'No'],...(isRm(id)&&roomOf(...rmAt(id))?.[2]==='bigdome'?[['Glass',paned(roomOf(...rmAt(id)))?'Reinforced':'Ordinary'],['Plants by day',`${Math.round(((paned(roomOf(...rmAt(id)))?PANES:GLASS)-1)*100)}% faster`]]:[]),...(p=>isRm(id)&&p&&(gm.S.tech.co2||levelIn(p)>0)?[['CO2 for plants',levelIn(p)>0?`${Math.round(levelIn(p)*100)}%, ${boostText(levelIn(p))}`:'None']]:[])(isRm(id)&&places().get(rmAt(id).join())),...(isRm(id)?[['Uses',useSign(id)]]:[])],gm.S.bar/1.2,gm.S.bar<.5?'#ff7468':'#8bd66f');
return out([]);}

// these say enough without their name, so they stand beside the title
const HEADS=['Stored','Stored power','Making now','Status','Growing','Water','Slots','Pressure','Air inside','Load','Network'];
export function ctxStats(){if(!gm.menuId||gm.arr)return;if(/^g\d/.test(gm.menuId)&&!obj(gm.menuId)){hideCtx();return;}const el=$('cstat');if(!el)return;const d=statsOf(gm.menuId);
const top=d.rows[0]&&HEADS.includes(d.rows[0][0])?d.rows[0][1]:null;
setHTML(el,`<header><b>${d.t}</b>${top===null?'':`<span>${top}</span>`}</header>${d.bar===undefined?'':`<div class="wide">${mini(d.bar,d.c)}</div>`}${d.rows.slice(top===null?0:1).map(([a,b])=>`<div><span>${a}</span><span>${b}</span></div>`).join('')}`);placeCtx(gm.menuId);}

export function openMenu(id){if(gm.arr)return;closeSeeds();hideCtx();$('tip').style.display='none';gm.menuId=id;$('ctx').innerHTML='<div id="cstat"></div>'+menuHTML(id);ctxStats();sfx('tap');}


export function flags(id,on){if(on)delete gm.S.off[id];else gm.S.off[id]=1;if(id==='print')gm.S.up.printer=on;if(id==='lab')gm.S.up.lab=on;if(id==='rug')gm.S.up.rug=on;if(MACH[id])gm.S.up[id]=on;}

// closing a window that was opened from the shelter goes back to the shelter's menu
export function goBack(){if(isOn('map')&&(openMark()>=0||placingMark())){closeMarks();hud();return;}const b=isOn('history')&&historyBack();if(b===true)return;panel(b||(P.in==='pod'&&['store','craft','machine'].some(isOn)?'pod':null));}

// the pinned dev window opens and closes by itself; other windows open in front of it, except the full-screen research tree
export function panel(id){closeSeeds();closeRanges();if(id==='dev'&&pinned()){$('dev').classList.toggle('on');hud();return;}if(id==='help'&&!isOn('help'))openGuide();if(id==='tech'&&!isOn('tech'))openTree();if(id)$('dev').classList.toggle('under',id!=='dev'&&id!=='tech');gm.gz=null;gm.blankAsk=null;gm.bayD=gm.digD=gm.digSel=null;closeMarks();if(id==='digital'){termReset();portReset();}if(id==='build')buildReset();if(id)gm.S.did[id]=1;$('itip').style.display='none';gm.hand=null;quick(false);endMove(false);gm.wire=null;hideCtx();for(const p of ['shop','settings','power','craft','build','tech','rocket','hopper','chest','map','inv','store','melter','machine','atmo','pod','help','missions','sorter','digital','garage','trunk','scan','history','dev'])if(p!=='dev'||!pinned())$(p).classList.toggle('on',p===id&&!$(p).classList.contains('on'));$('tip').style.display='none';if(id==='settings'&&isOn(id)){settingsPage(false);$('showPlay').focus({preventScroll:true});}hud();}

export function mute(k='ma'){togglePreference(k);save();quickMenu();}

export function quickMenu(){const st=on=>`<b class="${on?'':'no'}">${on?'On':'Off'}</b>`;setHTML($('quick'),`<button data-q="mm">${ic('note')}Music${st(!gm.S.ma&&!gm.S.mm)}</button><button data-q="ma">${ic('snd')}All sound${st(!gm.S.ma)}</button>${hasBelts()?`<button data-q="flow">${ic('belt')}Belt overview${st(gm.flow)}</button>`:''}<button data-q="pause">${ic('pause')}Pause</button><button data-q="more">${ic('gear')}More settings</button><p class="ver">${versionText}</p>`);}

export function quick(on){if(on&&anyPanel())panel(null);$('quick').classList.toggle('on',on);$('bset').setAttribute('aria-expanded',on);if(on)quickMenu();}


// the slot under the pointer, with the held item centred on it
export function slotAt(cx,cy,k){const at=document.elementFromPoint(cx,cy),st=at&&at.closest('[data-tostore]');if(st){const r=st.getBoundingClientRect();return{b:'sh',sink:1,x:k,y:0,w:1,h:1,left:r.left,top:r.top,width:0,height:0};}const el=at&&at.closest('.inv[data-box]');if(!el)return null;const b=el.dataset.box,B=BOX[b],r=el.getBoundingClientRect();if(B.g&&GEAR[k]){const q=el.querySelector(`[data-cell="gear,${GEAR[k]},0"]`).getBoundingClientRect();return{b,x:GEAR[k],y:0,w:1,h:1,left:q.left,top:q.top,width:q.width,height:q.height};}if(B.v)return{b,x:'',y:0,w:1,h:1,left:r.left,top:r.top,width:r.width,height:r.height};const W0=B.w(),H0=B.n()/W0,pw=(r.width-11)/W0,ph=(r.height-11)/H0,[w,h]=dim(k),x=clamp(Math.round((cx-r.left-7)/pw-w/2),0,Math.max(0,W0-w)),y=clamp(Math.round((cy-r.top-7)/ph-h/2),0,Math.max(0,H0-h));
return{b,x,y,w,h,left:r.left+7+x*pw,top:r.top+7+y*ph,width:w*pw-3,height:h*ph-3};}

export function showDrop(cx,cy){const d=$('drop'),c=gm.hand&&!chosen()?slotAt(cx,cy,gm.hand.k):null,at=document.elementFromPoint(cx,cy);if(isOn('digital')){const y=at&&at.closest('[data-bay]');document.querySelectorAll('.bay').forEach(b=>b.classList.toggle('over',b===y&&!!gm.hand));$('diggrid').classList.toggle('over',!!gm.hand&&!!at&&!!at.closest('#diggrid'));}document.querySelectorAll('.sink').forEach(s=>s.classList.toggle('over',!!(at&&at.closest&&at.closest('[data-tostore]'))));const plain=!c||c.sink;d.style.display=plain?'none':'block';if(plain)return;
for(const k of ['left','top','width','height'])d.style[k]=c[k]+'px';const on=overlaps(gm.S[BOX[c.b].l]||[],c.x,c.y,c.w,c.h),s=on[0];d.classList.toggle('no',!BOX[c.b].ok(gm.hand.k)||on.length>1||(!!s&&(s.k===gm.hand.k?s.n>=maxN(s.k,c.b):!canSwap(gm.hand.b,c.b,s))));}

export function putBack(from){if(gm.hand&&from&&!BOX[gm.hand.b].v){const [w,h]=dim(gm.hand.k),B=BOX[gm.hand.b],W0=B.w(),l=gm.S[B.l]||(gm.S[B.l]=[]);if(from[0]+w<=W0&&from[1]+h<=B.n()/W0&&!overlaps(l,from[0],from[1],w,h).length)l.push({k:gm.hand.k,n:gm.hand.n,x:from[0],y:from[1]});}gm.hand=null;$('drop').style.display='none';save();hud();}


export function itemTip(e){const el=$('itip'),c=!gm.hand&&!gm.dragI&&e&&e.target.closest&&e.target.closest('.panel [data-cell]');let h='';
if(c){const [b,x,y]=cellOf(c.dataset.cell);let k,n;if(BOX[b].g){k=wornIn(x);n=1;if(!k)h=`<b>${GSLOT[x][0]} slot</b><small>Empty</small>`;}else if(BOX[b].v){k=x;n=k?BOX[b].o()[k]||0:0;}else{const q=overlaps(gm.S[BOX[b].l]||[],x,y,1,1)[0];if(q){k=q.k;n=q.n;}}
if(k)h=`<b>${ITEMN[k]}${n>1?' x'+n:''}</b><small>${isDrive(k)?driveUse(k)+' items. It goes in a drive rack.':INFO[k]||(FURNI[k]||STK[k]?'Place it from your backpack.':'')}${isRecycler({k})&&keptText()?` It will start with the ${keptText()} that was picked up.`:''}${isGasTank({k})&&keptGas(k)?` The next one starts with the ${keptGas(k)} that was picked up.`:''}</small>`;}
el.style.display=h?'block':'none';if(!h)return;if(el._h!==h){el._h=h;el.innerHTML=h;}const w=el.offsetWidth,q=el.offsetHeight,X=e.clientX+16,Y=e.clientY+18;el.style.left=(X+w>innerWidth-6?e.clientX-w-12:X)+'px';el.style.top=(Y+q>innerHeight-6?e.clientY-q-12:Y)+'px';}

// Menu pages keep their own Back/Resume actions. Notices require acknowledgement.
export const pageHead=(icon,title,action='',id='')=>`<header class="winhead ${id?'loghead':''}">${ic(icon)}<h1${id?' id="'+id+'"':''}>${title}</h1>${action}</header>`;
export function windowTitle(id,icon,text){
  const title=$(id);
  if(title.textContent!==text)title.textContent=text;
  if(title.dataset.icon!==icon){
    title.parentElement.querySelector(':scope > img.i').outerHTML=ic(icon);
    title.dataset.icon=icon;
  }
}
export function modal(title,lines,btn){const m=$('modal');m.style.display='flex';m.innerHTML=`<div class="box">${pageHead(title==='You ran out of air'?'air':'flag',title)}${lines.map(l=>`<p>${l}</p>`).join('')}<button class="big" id="ok">${btn}</button></div>`;$('ok').onclick=()=>{m.style.display='none';audio();gm.started=true;gm.lastF=performance.now();};}

