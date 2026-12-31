import { stopWorld } from './ui-audio.js';
import {labFrame} from "./lab-audio.js";
// js/main.js - Little Moon Farm: entry point: wires controls, runs the game loop and starts the game
import { supplyOf, waterText } from './water.js';
import { COZY } from './cozy.js';
import { isRecycler, recyclerState } from './recycler.js';
import { gasDevs, gasTip, isGasDev } from './gas.js';
import { gm } from './state.js';
import { powerText, storedText } from './units.js';
import { $, clamp, cv, hit, rectDist, setHTML, versionText } from './core.js';
import { wired, CROPS, ITEMN, MACH, PART, WHY, WKIND, boxAt, canPlace, capOf, cellOf, daylight, genOf, hopCap, hopN, ic, kindOf } from './data.js';
import { billText, nextBill } from './seeds.js';
import { audio, melterSound, printerSound, sfx, vol } from './audio.js';
import { bredText, isBred } from './breeding.js';
import { atHome, cropWhy, grownUp, isCart, isPc, isPicker, isSower, manyOf, nextOf, spot, yieldOf } from './plots.js';
import { pickerText } from './picker.js';
import { sowerText } from './sower.js';
import { cartText } from './farmcart.js';
import { pcText } from './farmpc.js';
import { gasPcText, isGasPc } from './gas-pc.js';
import { HOME, ITEMS, PLOTS, applyPos, earthC, genWorld, geo, indoorB, indoors, item, obj, objAt, placeNew, rebuild, relink, remap, shops, unstick } from './world.js';
import { ask, askSlot, copySave, cutText, fresh, hostKey, fixText, merge, restorePlace, save, saveInfo, slotKey, SLOTS } from './save.js';
import { showMenu, leaveToMenu } from './menu.js';
import { pauseOn, pauseOff, pauseBack, pauseQuit } from './pause.js';
import { CAT, P, addTask, buy, catchUp, craft, nodeLeft, resetActors, rigText, trouble, update } from './sim.js';
import { drawMap, seenAt, wireMap } from './map.js';
import { closePop, wireTree } from './tree.js';
import { labSecs } from './bench.js';
import { node } from './terrain.js';
import { devClick, devStart } from './dev.js';
import { wireSorter } from './sorter.js';
import { pieceState } from './belts.js';
import { toggleFlow } from './flow.js';
import { applyPreferences, setupSettings, settingsPage } from './preferences.js';
import { camT, camTY, draw, leash, shipC, size, starC, zoom, zoomStep } from './render.js';
import { anyPanel, clickCell, doX, extraPress, fitWin, float, goBack, hideCtx, hud, isOn, itemTip, machineInputBox, modal, mute, need, openMenu, panel, placeCtx, putBack, quick, quickMenu, sendCell, showDrop, slotAt, toSink, tapGauge,  winAt, winHome } from './ui.js';
import { closeSeeds, pickSeed, seedOfKey, toggleSeeds } from './seed-bar.js';
import { buildClick, toolSel, useKey } from './build-menu.js';
import { closeRanges } from './range-pick.js';
import { nextShape } from './rooms-ui.js';
import { act, dragItem, dropPress, endMove, inSky, itemAt, layCmd, layDown, layGrab, layMove, layTap, layUp, linkAt, pick, pos, pts, spread, startLay, startPlace, sweep, placeAt, holdGhost, noGhost, putAway, turnNew } from './input.js';

'use strict';
'use strict';

window.addEventListener('error',e=>{const t=$('goal');if(t)t.textContent='Something broke: '+e.message;});

// the three save slots; an older single save (moonfarm) is shown as slot 1
try{for(let i=1;i<=SLOTS;i++)gm.slots[i]=localStorage.getItem(slotKey(i));if(!gm.slots[1])gm.slots[1]=localStorage.getItem('moonfarm');localStorage.setItem('moonfarm_test','1');}catch(e){try{localStorage.setItem('moonfarm_test','1');}catch(x){gm.canSave=false;}}
gm.S=fresh();applyPreferences();

remap();
gm.LK=geo(gm.S.lock);
PLOTS.forEach((r,i)=>ITEMS['p'+i]=r);
for(const k in ITEMS)HOME[k]=[ITEMS[k].x,ITEMS[k].y];
applyPos();
relink();
earthC.width=earthC.height=31;
(function(){const x=earthC.getContext('2d');for(let j=-15;j<=15;j++)for(let i=-15;i<=15;i++){const d=Math.hypot(i,j);if(d>14.5)continue;const v=Math.sin(i*.42+2)+Math.sin(j*.55+i*.16)+Math.sin((i-j)*.3);let c=v>.75?'#6fae72':'#3f7fc4';if(Math.sin(i*.25+j*.9)+Math.sin(i*.6)>1.35)c='#e9f3fb';if(i+j*.5>9)c='#24406f';if(d>13.6)c=i>4?'#24406f':'#9ed4f3';x.fillStyle=c;x.fillRect(15+i,15+j,1,1);}})();
genWorld();
starC.width=400;
starC.height=64;
{const x=starC.getContext('2d');x.fillStyle='#110f23';x.fillRect(0,0,400,64);for(let i=0;i<210;i++){x.fillStyle=i%3?'#696296':'#e6dcff';x.fillRect(Math.random()*400|0,Math.random()*62|0,1,1);}}

shipC.width=64;
shipC.height=120;
document.addEventListener('pointerdown',e=>{const t=e.pointerType==='touch';if(t!==gm.touchy){gm.touchy=t;if(gm.started)hud();}},true);

document.addEventListener('pointerdown',e=>{if(e.button)return;const b=e.target.closest('[data-gz]');if(b){e.preventDefault();tapGauge(b.dataset.gz);}else if(gm.gz&&!e.target.closest('#gcard')){gm.gz=null;hud();}},true);
document.addEventListener('pointerdown',e=>{const h=e.target.closest('.panel h2');if(!h||h.closest('#tech,#map')||e.button||gm.dragI||gm.winD)return;const el=h.closest('.panel'),o=winAt[el.id]||[0,0];e.preventDefault();gm.winD={id:e.pointerId,el,x:e.clientX,y:e.clientY,ox:o[0],oy:o[1],moved:false};try{el.setPointerCapture(e.pointerId);}catch(z){}});

document.addEventListener('pointermove',e=>{const d=gm.winD;if(!d||e.pointerId!==d.id)return;const dx=e.clientX-d.x,dy=e.clientY-d.y;if(!d.moved&&Math.hypot(dx,dy)<5)return;d.moved=true;d.el.classList.add('moving');winAt[d.el.id]=[d.ox+dx,d.oy+dy];fitWin(d.el);});

for(const n of ['pointerup','pointercancel'])document.addEventListener(n,e=>{const d=gm.winD;if(!d||e.pointerId!==d.id)return;gm.winD=null;d.el.classList.remove('moving');if(d.moved||n==='pointercancel')return;const now=e.timeStamp;if(gm.winTap[0]===d.el.id&&now-gm.winTap[1]<400){winHome(d.el);sfx('tap');}gm.winTap=[d.el.id,now];});
document.addEventListener('pointerdown',e=>{const b=e.target.closest('.panel [data-cell]');if(!b||e.button||gm.dragI)return;e.preventDefault();
const fresh=!gm.hand,[box,...from]=cellOf(b.dataset.cell),pn=b.closest('.panel');if(fresh&&e.shiftKey){const o=pn.id==='machine'?machineInputBox():{rocket:'hold',hopper:'hop',chest:'chest',trunk:'trunk',craft:boxAt('stock'),store:gm.st==='ship'?'cargo':gm.st==='salv'?'salv':'sh',inv:'gear',melter:'melt'}[pn.id];if(pn.id==='digital'&&box==='bag')sendToDevice(...from);else if(o)sendCell(box,...from,box==='bag'?o:'bag');return;}if(fresh)clickCell(box,...from,false);if(!gm.hand)return;
gm.dragI={id:e.pointerId,x:e.clientX,y:e.clientY,fresh,from,moved:false};try{pn.setPointerCapture(e.pointerId);}catch(z){}showDrop(e.clientX,e.clientY);});

document.addEventListener('pointermove',e=>{if(gm.dragI&&e.pointerId===gm.dragI.id&&!gm.dragI.moved&&Math.hypot(e.clientX-gm.dragI.x,e.clientY-gm.dragI.y)>(gm.touchy?12:6)){gm.dragI.moved=true;if(gm.touchy)hud();}if(gm.hand)showDrop(e.clientX,e.clientY);});

document.addEventListener('pointercancel',e=>{if(gm.dragI&&e.pointerId===gm.dragI.id){const f=gm.dragI.fresh?gm.dragI.from:null;gm.dragI=null;putBack(f);}});

document.addEventListener('pointerup',e=>{if(!gm.dragI||e.pointerId!==gm.dragI.id)return;const d=gm.dragI;gm.dragI=null;if(!gm.hand)return;if(d.fresh&&!d.moved)return; // a plain click keeps it in hand
const cx=e.clientX,cy=e.clientY,c=slotAt(cx,cy,gm.hand.k),bay=document.elementFromPoint(cx,cy)?.closest('[data-bay]');
if(document.elementFromPoint(cx,cy)?.closest('#diggrid')){storeHand('hand',d.fresh?d.from:null);return;}
if(bay){dropOnBay(+bay.dataset.bay,d.fresh?d.from:null);return;}
if(c){if(c.sink)toSink();else clickCell(c.b,c.x,c.y,false);if(d.fresh)putBack(d.from);else showDrop(cx,cy);if(!gm.hand)$('drop').style.display='none';return;}
if(document.elementFromPoint(cx,cy)===cv&&gm.hand.b==='bag'){const k=gm.hand.k;
if(canPlace(k)){putBack(d.fresh?d.from:null);if(placeAt(k,...pos(e)))placeCtx(gm.arrD.id);return;}
if(k==='gpipe'&&gasDevs().length){putBack(d.fresh?d.from:null);panel(null);gm.wire={a:null,gas:1};hud();return;}
if(k==='cable'&&gm.S.objs.length||k==='dcable'&&gm.S.objs.some(isData)){putBack(d.fresh?d.from:null);panel(null);gm.wire=k==='cable'?{a:null}:{a:null,data:1};hud();return;}}
if(d.fresh)putBack(d.from);});

// drag an icon from the bar or the Build window onto the ground (the window steps aside meanwhile): the ghost appears there and follows until release; a plain click still works
const toolEnd=()=>{gm.toolD=null;$('hand').style.display='none';$('build').classList.remove('away');};
document.addEventListener('dragstart',e=>{if(e.target.closest('#build,#carry'))e.preventDefault();});
document.addEventListener('pointerdown',e=>{const b=e.target.closest('#build [data-k],#carry [data-k]');if(!b||b.getAttribute('aria-disabled')||!b.querySelector('img')||e.button||gm.toolD||gm.arr)return;
gm.toolD={id:e.pointerId,x:e.clientX,y:e.clientY,k:b.dataset.k,grid:!!b.closest('#build'),touch:e.pointerType==='touch',img:b.querySelector('img').src,moved:false};});
document.addEventListener('pointermove',e=>{const d=gm.toolD;if(!d||d.dev||e.pointerId!==d.id)return;if(d.grid&&!$('build').classList.contains('on')){toolEnd();return;}
if(!d.moved){const u=Math.abs(e.clientX-d.x),v=Math.abs(e.clientY-d.y);if(Math.hypot(u,v)<=8||d.grid&&d.touch&&v>u)return;d.moved=true;$('build').classList.toggle('away',d.grid);setHTML($('hand'),`<img alt="" src="${d.img}" style="width:44px;height:44px">`);$('hand').style.display='block';}
if(noGhost(d.k)||!canPlace(d.k)||document.elementFromPoint(e.clientX,e.clientY)!==cv)return;
toolEnd();if(placeAt(d.k,...pos(e)))holdGhost(e);});
// things without a ghost (cables, belts, the cat) start when dropped on the ground
document.addEventListener('pointerup',e=>{const d=gm.toolD;if(!d||d.dev||e.pointerId!==d.id)return;const on=d.moved&&document.elementFromPoint(e.clientX,e.clientY)===cv;toolEnd();if(on)document.querySelector((d.grid?'#build ':'#carry ')+toolSel(d.k))?.click();});
document.addEventListener('pointercancel',e=>{if(gm.toolD&&!gm.toolD.dev&&e.pointerId===gm.toolD.id)toolEnd();});
document.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')itemTip(e);});

document.addEventListener('pointerdown',()=>{$('itip').style.display='none';});

document.addEventListener('keydown',()=>{$('itip').style.display='none';});

document.addEventListener('contextmenu',e=>{if(!e.target.closest('.panel')||e.target.closest('textarea,input'))return;e.preventDefault();if(gm.dragI)return;const b=e.target.closest('button');if(!b||b.disabled)return;if(b.dataset.cell)clickCell(...cellOf(b.dataset.cell),true);else if(b.dataset.n)doX(b.dataset.x,1);});

for(const n of ['pointermove','pointerdown'])document.addEventListener(n,e=>{const h=$('hand').style;h.left=e.clientX+'px';h.top=e.clientY-(e.pointerType==='touch'?40:0)+'px';});

document.addEventListener('pointerdown',e=>{if(!e.target.closest('#quick,#bset'))quick(false);});

document.addEventListener('pointerdown',e=>{if(!e.button&&e.target.closest('[data-power]')){e.preventDefault();sfx('tap');panel('power');}});

document.addEventListener('pointerdown',e=>{if(!e.button&&e.target.closest('[data-air]')){e.preventDefault();sfx('tap');panel('atmo');}});

document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.closest('#build,#carry')&&buildClick(b)){if(e.detail)b.blur();return;}if('tostore' in b.dataset){toSink();b.blur();return;}if(b.dataset.dev){devClick(b,e);b.blur();return;}if(b.dataset.gz){if(!e.detail)tapGauge(b.dataset.gz);return;}if('air' in b.dataset){if(!e.detail)panel('atmo');return;}if('power' in b.dataset){if(!e.detail)panel('power');return;}if(b.dataset.x)doX(b.dataset.x,e.shiftKey||+b.dataset.n||1,!!e.detail);else if(b.dataset.cell)e.detail||clickCell(...cellOf(b.dataset.cell),false);else if(b.dataset.craft)craft(b.dataset.craft,+b.dataset.n||1);else if(b.dataset.place)startPlace(b.dataset.place);else if(b.dataset.belt){panel(null);startLay(b.dataset.belt);}else if(b.dataset.lay){layCmd(b.dataset.lay);}else if('pipe' in b.dataset){panel(null);gm.wire={a:null,pipe:1};sfx('tap');hud();}else if('gpipe' in b.dataset){panel(null);gm.wire={a:null,gas:1};sfx('tap');hud();}else if('dwire' in b.dataset){panel(null);gm.wire={a:null,data:1};sfx('tap');hud();}else if('wire' in b.dataset){panel(null);gm.wire={a:null};sfx('tap');hud();}else if(b.dataset.cmd)need(gm.menuId,b.dataset.cmd,e.timeStamp,e.detail?e:null);else if(b.dataset.move)need(b.dataset.move,'move');else if(b.dataset.mv==='turn')turnNew();else if(b.dataset.mv)endMove(b.dataset.mv==='1');else if(b.dataset.buy)buy(b.dataset.buy);else if(b.dataset.seed){pickSeed(b.dataset.seed,!e.detail);if(!e.detail)return;}else if('seeds' in b.dataset){toggleSeeds(!e.detail);if(!e.detail)return;}else if(b.dataset.sw)need(gm.menuId,b.dataset.sw);else if('close' in b.dataset)goBack();if(e.detail||!b.closest('.fg'))b.blur();});

$('bbuild').innerHTML=ic('hammer')+'<span>Build</span>';
$('bset').innerHTML=ic('gear');
$('gamever').textContent=versionText;

wireGuide();
wireSorter();
wireRack();
wireTerm();
wirePort();
$('helpq').onkeydown=e=>{if(e.key==='Escape'){if(e.target.value){e.target.value='';hud();}else{e.target.blur();goBack();}}};
$('mapflag').innerHTML=ic('flag');
$('bmap').innerHTML=ic('map')+'<span>Map</span>';
$('bmap').onclick=()=>panel('map');
$('binv').innerHTML=ic('bag')+'<span>Backpack</span>';
$('binv').onclick=()=>panel('inv');

wireMap((x,y)=>{panel(null);if(seenAt(x,y)||!gm.S.stepped)act(x,y);else{P.queue=[];P.cur=null;P.path=[];addTask({k:'go',x,y});}}); // what lies on unvisited land stays a surprise
wireTree(()=>{sfx('tap');hud();});
$('bbuild').onclick=()=>panel('build');
$('bhelp').onclick=()=>panel('help');
$('bmis').innerHTML=ic('flag')+'<span>Missions</span>';
$('bmis').onclick=()=>panel('missions');

$('bset').onclick=()=>quick(!$('quick').classList.contains('on'));
$('quick').onclick=e=>{const b=e.target.closest('button');if(!b)return;const q=b.dataset.q;if(q==='pause'){quick(false);pauseOn();}else if(q==='flow'){quick(false);toggleFlow();}else if(q==='more'){quick(false);if(!$('settings').classList.contains('on'))panel('settings');}else mute(q);};

setupSettings();
$('centerView').onclick=()=>{gm.panned=false;gm.zT=gm.S.zm=1;size();gm.camX=camT();gm.camY=camTY();};
$('exp').onclick=copySave;
$('bsave').onclick=()=>{if(!$('settings').classList.contains('on'))panel('settings');settingsPage(true);if(copySave())float('Save code copied',gm.camX+gm.VW/2,gm.camY+60,'#c9f29b');};

$('imp').onclick=()=>{try{const raw=atob($('code').value.trim()),n=merge(JSON.parse(raw)),fixes=fixText(n,gm.slot,raw);gm.S=n;applyPreferences();resetActors();fixes.push(...cutText());rebuild();const l=catchUp(Math.max(0,(Date.now()-gm.S.last)/1000));vol();save();panel(null);modal(fixes.length?'Your farm was repaired':'Welcome back',fixes.length||l.length?[...fixes,...l]:['Everything is just as you left it.'],'Back to the farm');}catch(e){saveInfo(e.message==='old save'?'That code is from an older version of the game and cannot be loaded. Your current farm is unchanged.':'That code could not be read. Your current farm is unchanged.');}};
$('tomenu').onclick=()=>leaveToMenu();
$('devopen').onclick=()=>{panel(null);if(!$('dev').classList.contains('on'))panel('dev');};
$('reset').onclick=e=>{if(Date.now()-gm.sure>4000){gm.sure=Date.now();e.target.textContent='Click again to erase this farm';setTimeout(()=>e.target.textContent='Start over',4000);return;}gm.sure=0;e.target.textContent='Start over';const mv=gm.S.mv,sv=gm.S.sv;gm.S=fresh();gm.S.mv=mv;gm.S.sv=sv;applyPreferences();vol();resetActors();rebuild();save();panel(null);};
// laying belts: a mouse drags the whole line at once. A finger taps the start and drags the end; anywhere else it moves the map, and two fingers zoom
const layAt=(x,y)=>{gm.lay.drag.sx=(x-gm.camX)/gm.VW;gm.lay.drag.sy=(y-gm.camY)/gm.VH;};
cv.addEventListener('pointerdown',e=>{if(!gm.started||gm.paused)return;if(gm.lay&&!gm.arr&&(e.button===0||e.button===2)){audio();if(e.pointerType==='touch'){pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size>1){gm.lay.drag=gm.lay.wait=null;gm.pan=null;if(pts.size===2)gm.pinch=spread();return;}}try{cv.setPointerCapture(e.pointerId);}catch(x){}const [x,y]=pos(e);if(e.pointerType==='touch'){if(layGrab(x,y,28*gm.VW/cv.getBoundingClientRect().width))layAt(x,y);else gm.lay.wait={x,y,cx:e.clientX,cy:e.clientY,p:e.pointerId};}else if(!inSky(x,y)){if(!layGrab(x,y,5))layDown(x,y,e.button===2);layAt(x,y);}return;}
if(gm.lay&&e.button===1){e.preventDefault();gm.pan={x:e.clientX,y:e.clientY,cam:gm.camX,camY: gm.camY};return;}
if(e.button>0)return;audio();try{cv.setPointerCapture(e.pointerId);}catch(x){}const [x,y]=pos(e);
if(e.pointerType==='touch'){pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size>1){dropPress();gm.drag=false;gm.pan=null;if(pts.size===2)gm.pinch=spread();if(gm.arr&&gm.arrD.drag){gm.arrD.drag=false;placeCtx(gm.arrD.id);}return;}}
if(extraPress(e))return; // after the fingers are counted, so letting go and zooming work as always
if(gm.arr){const r=item(gm.arrD.id),on=hit(r,x,y,8);gm.arrD.drag=true;gm.arrD.sx=(x-gm.camX)/gm.VW;gm.arrD.sy=(y-gm.camY)/gm.VH;gm.arrD.ox=on?x-r.x:r.w/2;gm.arrD.oy=on?y-r.y:r.h/2;dragItem(x,y);$('ctx').style.display='none';return;}
if(gm.menuId){hideCtx();return;}
if(e.pointerType==='mouse'&&!inSky(x,y)&&(gm.wire?linkAt(x,y):pick(x,y))){gm.drag=!gm.wire;gm.swept=new Set();act(x,y);return;}
if(gm.press){dropPress();return;}
const id=inSky(x,y)?null:itemAt(x,y);gm.press={p:e.pointerId,x,y,cx:e.clientX,cy:e.clientY,timer:id&&e.pointerType!=='mouse'?setTimeout(()=>{gm.press=null;if(navigator.vibrate)try{navigator.vibrate(20);}catch(z){}openMenu(id);},450):0};});

cv.addEventListener('contextmenu',e=>{e.preventDefault();if(!gm.started||gm.arr||gm.lay)return;dropPress();gm.drag=false;const [x,y]=pos(e),id=inSky(x,y)?null:itemAt(x,y);if(id)openMenu(id);else hideCtx();});

cv.addEventListener('pointerup',e=>{if(gm.press&&gm.press.p===e.pointerId){const {x,y}=gm.press;dropPress();if(!inSky(x,y))act(x,y);}});

for(const n of ['pointerup','pointercancel'])window.addEventListener(n,e=>{pts.delete(e.pointerId);if(pts.size<2)gm.pinch=0;gm.drag=false;gm.pan=null;dropPress();{const w=gm.lay&&gm.lay.wait;if(w&&w.p===e.pointerId){gm.lay.wait=null;if(n==='pointerup'&&!inSky(w.x,w.y))layTap(w.x,w.y);}}if(gm.lay&&gm.lay.drag)layUp(n==='pointerup'&&e.pointerType!=='touch');if(gm.arr&&gm.arrD.drag){gm.arrD.drag=false;placeCtx(gm.arrD.id);}});

cv.addEventListener('pointermove',e=>{if(!gm.started)return;if(pts.has(e.pointerId))pts.set(e.pointerId,[e.clientX,e.clientY]);if(pts.size>1){if(gm.pinch&&pts.size===2){const d=spread(),[a,b]=[...pts.values()];zoom((d/gm.pinch)**(gm.S.sensitivity||1),(a[0]+b[0])/2,(a[1]+b[1])/2);gm.pinch=d;}return;}
const [x,y]=pos(e);gm.ptr=e.pointerType==='mouse'?[x,y]:null;if(gm.lay&&!gm.arr){const w=gm.lay.wait;if(w&&w.p===e.pointerId&&Math.hypot(e.clientX-w.cx,e.clientY-w.cy)>6){gm.lay.wait=null;gm.pan={x:w.cx,y:w.cy,cam:gm.camX,camY:gm.camY};}if(gm.lay.drag){gm.lay.drag.sx=(x-gm.camX)/gm.VW;gm.lay.drag.sy=(y-gm.camY)/gm.VH;layMove(x,y);return;}if(!gm.pan){$('tip').style.display='none';return;}}if(gm.arr){if(gm.arrD.drag){gm.arrD.sx=(x-gm.camX)/gm.VW;gm.arrD.sy=(y-gm.camY)/gm.VH;dragItem(x,y);}return;}
if(gm.press){if(Math.hypot(e.clientX-gm.press.cx,e.clientY-gm.press.cy)<10)return;const a=gm.wire||inSky(gm.press.x,gm.press.y)?null:pick(gm.press.x,gm.press.y),sx=gm.press.cx,press0=gm.press.cy;dropPress();if(a&&a.k==='plot'){gm.drag=true;gm.swept=new Set();addTask(a);}else gm.pan={x:sx,y:press0,cam:gm.camX,camY: gm.camY};}
if(gm.pan){gm.camX=gm.pan.cam-(e.clientX-gm.pan.x)/cv.getBoundingClientRect().width*gm.VW;gm.camY=gm.pan.camY-(e.clientY-gm.pan.y)/cv.getBoundingClientRect().height*gm.VH;gm.panned=true;gm.S.did.pan=1;if(leash()&&gm.clock-(gm.leashT||-9)>6){gm.leashT=gm.clock;float('Open the map to look further',gm.camX+gm.VW/2,gm.camY+gm.VH*.4,'#ffe08a');}hideCtx();return;}
if(gm.menuId)return;const sky=inSky(x,y),t=sky?null:pick(x,y);if(gm.drag&&t&&t.k==='plot')sweep(t);if(e.pointerType!=='mouse')return;let s='';if(t){if(t.k==='plot'){const at=spot(t.i),{p,t:soil}=at,n=manyOf(soil),got=p.c?yieldOf(soil,p.c):1,two=n>1?n+' × ':'';s=p.x?'Clear the withered plants':!p.c?cropWhy(soil,gm.S.seed)||`Plant ${two}${CROPS[gm.S.seed].n.toLowerCase()}, ${billText(nextBill(gm.S.seed,n,t.i),n)}`:p.g>=1?'Harvest '+(got>1?got+' × ':'')+CROPS[p.c].n.toLowerCase():`${CROPS[p.c].n}, ${grownUp(p)?`${nextOf(p.c)} ${Math.floor(p.g*100)}%`:`${Math.floor(p.g*100)}% grown`}${trouble(p).map((k,i,l)=>(grownUp(p)&&!i&&!l.includes('air')?', paused: ':', ')+WHY[k]).join('')}${(p.h??1)<.99?`, health ${Math.ceil(p.h*100)}%`:''}${atHome(at)?'':', waits for a large glass dome'}${p.f&&p.g<1?', with plant food':''}${isBred(p.c)?', bred: '+bredText(p.c):''}`;}if(t.k==='melt')s=`Melter: ${gm.S.ice} ice, 1 ice makes 2 water`;if(t.k==='pad')s='Load crops and open the launch console';if(t.k==='btn')s='Launch console';if(t.k==='bug')s=carTip(byId(t.i));if(t.k==='garage')s=ITEMN[t.o.k]+(kindsAt(t.o.k).every(ofKind)?'':': build a buggy');if(t.k==='salv')s='Salvage crate';if(t.k==='sorter')s=ITEMN[gm.S.hat[t.i].t]+': '+pieceState(t.i).toLowerCase();if(t.k==='lab')s=gm.S.res?`Research station, ${timeText(Math.ceil(labSecs()))} left`:'Research station';if(t.k==='hop')s=`Airlock hopper, ${hopN()}/${hopCap()}`;if(t.k==='chest')s=t.o.label||ITEMN[t.o.k];if(t.k==='data')s=devTip(t.o);if(t.k==='xmach')s=ITEMN[t.o.k]+(isPicker(t.o)?': '+pickerText(t.o).toLowerCase():isSower(t.o)?': '+sowerText(t.o).toLowerCase():isCart(t.o)?': '+cartText(t.o).toLowerCase():isPc(t.o)?': '+pcText(t.o).toLowerCase():isGasPc(t.o)?': '+gasPcText(t.o).toLowerCase():isGasDev(t.o)?': '+gasTip(t.o):'');if(t.k==='cat')s='Pet the cat';if(t.k==='cozy')s=`${COZY[t.o.k].n}: ${COZY[t.o.k].does.toLowerCase()}`;if(t.k==='ore')s=`${ITEMN[node(t.i).k]}, ${nodeLeft(t.i)} left`;if(t.k==='print')s='3D printer';if(t.k==='rig')s=rigText(t.o);if(t.k==='ent')s=t.i==='pod'?'Shelter, climb in':'Rocket: cargo hold and air';if(t.k==='mach')s=ITEMN[t.m];if(t.k==='atmo')s=`Oxygen generator, ${gm.S.bar.toFixed(2)} bar`;if(t.k==='tank')s=isRecycler(t.o)?`Water recycler: ${recyclerState(t.o).toLowerCase()}`:`Water tank, ${waterText(supplyOf(t.i))}`;if(t.k==='term')s='Shop terminal';if(t.k==='crate')s='Unpack the delivery';if(t.k==='bike')s='Pedal for power';if(t.k==='wreck')s=`Broken panel, 1 ${WKIND[t.i]} to salvage`;if(t.k==='solar'){const o=obj('g'+t.i);s=`${PART[kindOf(o)]}, ${powerText(genOf(o,daylight())*60)} now`+(o.dust<.08?'':`, ${Math.round((o.dust||0)*55)}% lost to dust`)+(wired('g'+t.i)?'':', no cable');}}const ob=sky?null:objAt(x,y);if(!t&&ob)s=ob.k==='rtg'?`${PART[kindOf(ob)]}, ${powerText(genOf(ob,1)*60)}${wired('g'+ob.id)?'':', no cable'}`:ob.k==='bat'?`${PART[kindOf(ob)]}, ${storedText(ob.e,capOf(ob))}${wired('g'+ob.id)?'':', no cable'}`:ob.k==='beacon'?`Beacon${indoorB(ob)?'':wired('g'+ob.id)?', on':', needs a cable'}`:'Cable pole';const q=$('tip');q.style.display=s?'block':'none';if(s){q.textContent=s;q.style.left=clamp((x-gm.camX)/gm.VW*100,2,72)+'%';q.style.top=clamp((y-gm.camY)/gm.VH*100+5,2,92)+'%';}});

cv.addEventListener('wheel',e=>{e.preventDefault();if(!gm.started)return;zoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-120,120)*.0015*(gm.S.sensitivity||1)),e.clientX,e.clientY);},{passive:false});

cv.addEventListener('pointerleave',()=>$('tip').style.display='none');

window.addEventListener('keydown',e=>{if(e.key==='Escape'&&e.target.closest?.('#settings')){panel(null);$('bset').focus();return;}if(/TEXTAREA|INPUT/.test(e.target.tagName)||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key.toLowerCase();if(k==='enter'&&e.target.closest?.('button'))return; // Enter presses the button that has the focus and does nothing else
if(gm.paused){if(k==='escape'&&pauseBack())pauseOff();return;}if(!gm.started)return;if(k==='`'||k==='~'){panel('dev');return;}if(e.shiftKey&&/^Digit[1-9]$/.test(e.code)&&!/^\d$/.test(k)){useKey(+e.code.slice(5));return;}{const s=seedOfKey(k);if(s)pickSeed(s);}if(k==='q'){panel('build');if(isOn('build'))$('buildgrid').querySelector('button')?.focus({preventScroll:true});}if(k==='b'&&!gm.arr&&shops().length){P.queue=[];P.cur=null;P.path=[];const d=o=>rectDist(o.r,P.x,P.y);addTask({k:'term',i:shops().sort((a,b)=>d(a)-d(b))[0].i});}if(k==='p')panel('power');if(k==='n')panel('map');if(k==='l'){if(anyPanel())panel(null);toggleFlow();}if(k==='h')panel('help');if(k==='j')panel('missions');if(k==='e')panel('inv');if(gm.lay&&gm.lay.a&&k==='enter'){e.preventDefault();layCmd('ok');}if(gm.arr&&k==='enter'){e.preventDefault();endMove(true);}if(k==='m')mute();if(k==='r'&&gm.lay)layCmd('turn');if(k==='r'&&gm.arr)turnNew();if(k==='s')nextShape();if(k==='escape'){if(closeSeeds(true)||closeRanges(true))return;if($('tech').classList.contains('on')&&closePop()||termBack()||guideEscape())return;if(gm.lay&&gm.lay.a&&!anyPanel()){layCmd('clear');return;}if((gm.lay||gm.wire)&&!anyPanel()){putAway();return;}if(gm.flow&&!anyPanel()){toggleFlow();return;}gm.lay=null;P.queue=[];P.cur=null;P.path=[];if(anyPanel())goBack();else pauseOn();}});
new ResizeObserver(()=>{size();if(gm.arr)placeCtx(gm.arrD.id);else hideCtx();}).observe($('stage'));
gm.zT=gm.S.zm||1;
size();
gm.camX=camT();
gm.camY=camTY();

document.addEventListener('visibilitychange',()=>{if(document.hidden){gm.introRocket=null;gm.hideAt=Date.now();if(gm.started)save();if(gm.AC){stopWorld(gm.AC);gm.AC.suspend();}}else{if(gm.AC)gm.AC.resume();const a=(Date.now()-gm.hideAt)/1000;gm.lastF=performance.now();if(gm.started&&gm.hideAt&&a>2){const l=catchUp(a);if(a>120)modal('Welcome back',l.length?l:['All quiet on the Moon.'],'Back to the farm');}gm.hideAt=0;}});

window.addEventListener('pagehide',()=>{if(gm.started)save();});

export function frame(n){let dt=Math.min((n-gm.lastF)/1000,.1);gm.lastF=n;const research=gm.S?.res,remaining=research?.t;if(gm.paused){dt=0;}else if(gm.started){if(dt>0)update(dt);gm.saveT+=dt;if(gm.saveT>(indoors(P.x,P.y)?10:4)){gm.saveT=0;save();}}else gm.clock+=dt;labFrame(research,remaining);zoomStep(dt);melterSound();printerSound();drawMap(dt);if(!gm.mapOn||gm.mapLive)draw();gm.hudT+=dt;if(gm.hudT>.2){gm.hudT=0;hud();}requestAnimationFrame(frame);}

placeNew();
[P,CAT].forEach(unstick);
restorePlace();
saveInfo();
devStart();
// Build once so live updates can change a title without replacing focused controls.
for(const title of document.querySelectorAll('.panel h2[data-icon]')){
  const id=title.closest('.panel').id, bar=document.createElement('header');
  bar.className='winhead';
  title.before(bar);
  if(id==='help')bar.append($('helpback'));
  bar.insertAdjacentHTML('beforeend',ic(title.dataset.icon));
  bar.append(title);
  if(id==='tech')bar.append($('techtop'));
  if(id==='dev')bar.append($('devpin'));
  bar.insertAdjacentHTML('beforeend',`<button class="close" ${id==='dev'?'data-dev="close"':'data-close'} aria-label="Close" title="Close">✕</button>`);
}
hud();


// the main menu and slots: the host keeps them under save1..save3 ('save' is an older single save, shown as slot 1)
const HKEYS=[hostKey(1),hostKey(2),hostKey(3),'save'],seen=new Set();
function hostDone(force){if(gm.menuShown)return;if(!force)for(const k of HKEYS)if(!seen.has(k))return;if(!gm.slots[1]&&gm.hostLegacy)gm.slots[1]=gm.hostLegacy;saveInfo();showMenu('main');window.bootDone?.();}
window.addEventListener('message',e=>{const d=e.data;if(e.source!==parent||parent===window||!d||!HKEYS.includes(d.key))return;
if(d.mvl==='storage-error'){gm.storageErr='Saving failed: '+d.error+'. Make a save code to be safe.';gm.canSave=false;gm.host=false;saveInfo();if(gm.menuShown)showMenu(gm.menuView||'main');return;}
if(d.mvl!=='storage'||!('value' in d))return;
gm.host=true;gm.canSave=true;if(gm.started)saveInfo();if(d.key==='save')gm.hostLegacy=d.value||null;else gm.slots[+d.key.slice(4)]=d.value||null;
seen.add(d.key);hostDone(false);if(gm.menuShown&&!gm.started)showMenu(gm.menuView||'main');});
if(parent!==window){for(const k of HKEYS)askSlot(k);const again=setInterval(()=>{if(gm.menuShown){clearInterval(again);return;}for(const k of HKEYS)askSlot(k);},350);setTimeout(()=>{clearInterval(again);hostDone(true);},1500);}
else hostDone(true);

requestAnimationFrame(frame);

import {currentChest} from './chests.js';
import { isData } from './digital.js';
import { carTip } from './buggy.js';
import { byId, kindsAt, ofKind } from './vehicles.js';
import { devTip, dropOnBay, sendToDevice, wireRack } from './digital-ui.js';
import { wirePort } from './port-ui.js';
import { storeHand, termBack, wireTerm } from './terminal.js';
import { guideEscape, wireGuide } from './field-guide.js';
import { timeText } from './time.js';
$('chestName').addEventListener('input',e=>{const o=currentChest();if(o){o.label=e.target.value.trim().slice(0,24);save();}});
