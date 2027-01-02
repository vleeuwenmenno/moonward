// js/save.js - Little Moon Farm: save data format, saving to the browser or host storage, save codes
import { gm } from './state.js';
import { $, LIM, clamp } from './core.js';
import { CROPS, airMax } from './data.js';
import { CYCLE, dayOf } from './time.js';
import {cleanRooms} from './rooms.js';
import {cleanPos, comeHome, inLock, inRoom, unstick, rocketDown} from './world.js';
import { GRACE, P, pod } from './sim.js';
import { camT, camTY } from './render.js';
import { isData, repairDigital } from './digital.js';
import { cleanPicks } from './machines.js';
import { cleanRecyclers } from './recycler.js';
import { cleanGas } from './gas.js';
import { cleanMixers } from './gas-mix.js';
import { cleanSplitters } from './electro.js';
import { cleanCells } from './fuel-cell.js';
import { cleanCryo } from './cryo.js';
import { cleanReserve } from './pad-reserve.js';
import { cleanFlight } from './flights.js';
import { cleanPins } from './pins.js';
import { cleanCount, cleanPlanters, cleanTree, plotOf } from './plots.js';
import { cleanPickers } from './picker.js';
import { cleanSowers } from './sower.js';
import { cleanBreed } from './breeding.js';
import { cleanCarts } from './farmcart.js';
import { cleanPcs } from './farmpc.js';
import { cleanGasPc } from './gas-pc.js';
import { byId, cleanVehicles, ofKind } from './vehicles.js';
import { cleanMarks } from './marks.js';
import { cleanBench } from './bench.js';
import { cleanCo2 } from './co2.js';
import { packHistory } from './history.js';


export function fresh(){return{v:VERSION,rocket:'lander',rkt:0,blasted:0,cyc:CYCLE,mi:0,gh:0,les:{},did:{},landed:0,stepped:0,rng:2,pipes:[],gasPipes:[],gasKept:[],belts:{},tier:{},bits:{},hat:{},bar:0,setbar:1,off:{p0:1,p1:1,p2:1,p3:1,term:1,print:1,melt:1,wtank:1,o2gen:1,bike:1,shelf:1,rug:1,cot:1},lockOff:1,rooms:[],lock:[1,1,'E'],objs:[],wires:[],nid:1,inv:[],hopInv:[],gift:1,tech:{},sci:0,res:null,hold:{},go:0,hop:{},zm:1,mm:0,ma:0,wreck:[0,0,0],wall:[],core:20,air:0,t:15,cr:0,water:10,tankw:{},ice:0,melt:0,power:20,seed:'lettuce',up:{},breed:{},aiSide:'right',labWide:1,plots:Array.from({length:12},()=>({c:null,g:0,m:0})),
bag:{},pad:0,st:{plant:0,water:0,harvest:0,mine:0,melt:0,sold:0},sw:{lamps:1,melt:1,drip:1},heat:0,pos:{},ship:0,flying:0,buy:null,crate:0,fin:{},fout:{},gin:{},gout:{},pin:{},pout:{},cin:{},cout:{},prog:{},worn:{},out:{},mat:{},cargo:{shelter:1,printer:1},sh:{mat:{},out:{},job:null,fin:{},fout:{},prog:{}},salv:[],vehicles:[],nextDrive:1,drives:{},dataLinks:[],mlinks:[],asks:[],keep:[],pins:[],mined:{},fallen:{},wait:{},seen:{},map:1+Math.random()*2e9|0,job:null,mv:.6,sv:.7,last:Date.now()};}

// older farms are not converted: v6 had a fixed map with other ore numbers
export const VERSION=7;
// the rover, its seed arm and its bay were taken out of the game; farming will be reworked. What it carried is sold
const ROVER=['rover','seeder','hangar'];
function noRover(s,things){for(const o of [s.up,s.bag,s.mat,s.hop,s.out,s.cargo,s.tech,s.sw,s.sh.mat,s.sh.out,...(s.vehicles||[]).map(v=>v?.items),...(Array.isArray(s.salv)?s.salv:[]).map(c=>c?.items),...Object.values(s.drives||{}).map(d=>d?.items),...things.flatMap(o=>[o.items,o.inv,o.out])])if(o&&typeof o==='object')for(const k of ROVER)delete o[k];
s.rooms=s.rooms.map(r=>r[2]==='hangar'?r.slice(0,2):r);if(ROVER.includes(s.res?.id))s.res=null;for(const o of [s,s.sh])if(ROVER.includes(o.job?.id))o.job=null;if(s.rv){s.pad+=Number.isFinite(s.rv.cargo)?s.rv.cargo:0;delete s.rv;}delete s.auto;}
// a farm from when a day was shorter keeps its day number and its time of day: noon of day 5 stays noon of day 5
function newDays(s,d){const was=d.cyc>0?d.cyc:720;s.t=Number.isFinite(s.t)&&s.t>0?s.t*CYCLE/was:0;s.cyc=CYCLE;}
export function merge(d){if(d&&d.v<VERSION)throw Error('old save');if(!d||d.v!==VERSION||!Array.isArray(d.rooms)||!Array.isArray(d.plots)||d.plots.length!==12||typeof d.cr!=='number')throw Error('bad save');const f=fresh(),s=Object.assign(fresh(),d);if(![.5,.75,1,1.25,1.5,1.75,2].includes(s.sensitivity))delete s.sensitivity;const things=(Array.isArray(s.objs)?s.objs:[]).filter(o=>o&&typeof o==='object');newDays(s,d);s.st={...f.st,...d.st};s.sh={...f.sh,...d.sh};if(!(Number.isInteger(s.sh.fast)&&s.sh.fast>0))delete s.sh.fast;
for(const k in s.bits)if(typeof s.bits[k]==='number')s.bits[k]={k:'ice',p:s.bits[k]};
// storage terminals were taken out while Phase 1C was being built
if(!d.salv){s.wall=s.wall.filter(m=>m.k!=='wstore');for(const o of [s.bag,s.mat,s.hop,s.out,s.sh.mat,s.sh.out,...things.flatMap(o=>[o.items,o.inv,o.out])])if(o){delete o.store;delete o.wstore;}}
// the old ice drill did nothing and was only in the dev window; it becomes an ice mining rig
if(s.up?.drill){s.bag.drill=(s.bag.drill||0)+1;delete s.up.drill;}
for(const o of [s.bag,s.mat,s.hop,s.sh.mat,...(Array.isArray(s.salv)?s.salv:[]).map(c=>c?.items),...things.map(o=>o.items)])if(o?.drill!==undefined){if(o.drill>0)o.miner=(o.miner||0)+o.drill;delete o.drill;}
cleanVehicles(s);cleanMarks(s);cleanPos(s.pos);const mended=[];const had=s.rooms.filter(r=>r?.[2]==='bigdome').map(r=>r[0]+','+r[1]);s.rooms=cleanRooms(s.rooms,s,t=>mended.push(t));cleanPlanters(things,s.rooms,t=>mended.push(t));cleanPicks(things);cleanRecyclers(s,things);cleanGas(s,things);cleanSplitters(things);cleanMixers(things);cleanCells(things);cleanCo2(s,things);cleanCryo(things);cleanReserve(s);cleanFlight(s,d);cleanPickers(things);cleanSowers(s,things);cleanBreed(s,things);cleanCarts(things);cleanPcs(things);cleanGasPc(s,things);s.plots=s.plots.map(plotOf);s.plots.forEach(p=>{cleanCount(p);cleanTree(p,'bed');});noRover(s,things);cleanBench(s,d);cleanPins(s);if(!Object.hasOwn(CROPS,s.seed))s.seed='lettuce';
// what had to be repaired, and whether a large glass dome was lost in it; neither is part of the save
Object.defineProperty(s,'lostDome',{value:s.rooms.some(r=>r[2]!=='bigdome'&&had.includes(r[0]+','+r[1]))});
Object.defineProperty(s,'fixes',{value:[...mended,...repairDigital(s)]});return s;}
// the untouched text of a farm that had to be repaired is kept next to its slot, as a way back
export function keepBackup(i,raw){if(gm.host){parent.postMessage({mvl:'storage',op:'set',key:'backup'+i,value:raw},'*');return true;}if(!gm.canSave)return false;try{localStorage.setItem('moonfarm_backup_'+i,raw);return true;}catch(e){return false;}}
export const fixText=(s,i,raw)=>s.fixes.length?[...s.fixes,keepBackup(i,raw)?'The save from before this repair is kept as a backup.':'There was no room to keep a backup of the save from before this repair.']:[];

// what the player should know about rooms that are cut off. Call after resetActors(), which brings the astronaut back (comeHome in world.js)
export const cutText=()=>[...(gm.cameHome?['There was no way back to the airlock from where you stood, so you are in the main part of your base again.']:[]),...(gm.S.lostDome&&gm.CUT?['Some rooms are cut off from your base. Join them again with new rooms, or use Move to take things out of them.']:[])];

// The browser keys keep the prefix 'moonfarm' from the old name of the game: with another one, farms would seem lost. See HANDOFF.md.
// three save slots: localStorage (browser) or the host's storage (save1..save3).
// A single save from before slots ('moonfarm' in the browser, 'save' on the host) shows up as slot 1.
export const SLOTS=3,slotKey=i=>'moonfarm_'+i,hostKey=i=>'save'+i;
export const slotRaw=i=>(gm.slots&&gm.slots[i])||null;
export function slotInfo(raw){try{const d=JSON.parse(raw);if(d&&d.v<VERSION)return{bad:1,old:1};if(!d||d.v!==VERSION||!Array.isArray(d.rooms))return null;return{day:dayOf((d.t||0)*CYCLE/(d.cyc||720)),cr:Math.floor(d.cr||0),rooms:d.rooms.length,last:d.last||0};}catch(e){return null;}}
export function storeSlot(i,raw){if(!gm.slots)gm.slots={};gm.slots[i]=raw||null;if(gm.host){for(const k of i===1?[hostKey(1),'save']:[hostKey(i)])parent.postMessage({mvl:'storage',op:'set',key:k,value:raw||''},'*');return;}if(!gm.canSave)return;try{if(raw)localStorage.setItem(slotKey(i),raw);else{localStorage.removeItem(slotKey(i));if(i===1)localStorage.removeItem('moonfarm');}}catch(e){gm.canSave=false;saveInfo();}}
export function clearSlot(i){storeSlot(i,null);}
// something that is still being dragged is saved where it stood
function settled(){const o=gm.arr&&gm.S.objs.find(o=>'g'+o.id===gm.arrD.id);if(!o)return JSON.stringify(gm.S);const {x,y,w,h}=o,d=gm.arrD;Object.assign(o,{x:d.x,y:d.y,w:d.w,h:d.h});const t=JSON.stringify(gm.S);Object.assign(o,{x,y,w,h});return t;}

export function save(){if(!gm.slot)return;gm.S.last=Date.now();markPlace();storeSlot(gm.slot,settled());}


export function saveInfo(t=''){
  $('saveinfo').textContent=t;
  $('slotinfo').textContent=gm.slot?`Slot ${gm.slot} of ${SLOTS}`:'No active slot';
  $('saveState').textContent=gm.canSave&&gm.slot?(gm.host?'Autosave on · host storage':'Autosave on · this browser'):'Autosave unavailable. Copy a code before leaving.';
}

export function copySave(){gm.S.last=Date.now();markPlace();const c=$('code');c.value=btoa(settled().replace(/[\u0080-\uffff]/g,q=>'\\u'+q.charCodeAt(0).toString(16).padStart(4,'0')));c.focus();c.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}saveInfo(ok?'Copied. Paste it into a note to keep it.':'Press Ctrl+C (or long-press, Copy) and paste it into a note.');return ok;}


// where everyone is, so a reload picks up on the same spot
export function markPlace(){delete gm.S.hist;packHistory();const r=v=>Math.round(v*10)/10;gm.S.me={x:r(P.x),y:r(P.y),dir:P.dir,suit:P.suit,oxy:r(gm.oxy),fade:r(gm.fade),in:P.in||0,...(P.in==='buggy'&&{car:P.car})};}

export function restorePlace(){const m=gm.S.me,ok=o=>o&&Number.isFinite(o.x)&&Number.isFinite(o.y)&&Math.abs(o.x)<LIM&&Math.abs(o.y)<LIM;
if(ok(m)){P.x=m.x;P.y=m.y;P.in=m.in==='ship'&&rocketDown()||(m.in==='pod'&&pod())||(m.in==='buggy'&&gm.S.vehicles.length)?m.in:null;P.car=(byId(m.car)||ofKind('buggy')||gm.S.vehicles[0])?.id;P.dir=m.dir<0?-1:1;unstick(P);gm.oxy=clamp(Number.isFinite(m.oxy)?m.oxy:airMax(),0,airMax());gm.fade=clamp(+m.fade||0,0,GRACE);}
gm.cameHome=comeHome();
if(ok(m)||gm.cameHome){P.suit=inLock(P.x,P.y)?(m?.suit>=2?4:0):!inRoom(P.x,P.y)||gm.S.air<.5?4:0;gm.air=P.suit===4?0:1;}
gm.camX=camT();gm.camY=camTY();}


export const ask=()=>parent.postMessage({mvl:'storage',op:'get',key:'save'},'*');
export const askSlot=k=>parent.postMessage({mvl:'storage',op:'get',key:k},'*');
