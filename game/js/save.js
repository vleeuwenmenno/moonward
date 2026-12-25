// js/save.js - Little Moon Farm: save data format, saving to the browser or host storage, save codes
import { gm } from './state.js';
import { $, BL, H, WW, clamp } from './core.js';
import { CYCLE, DAY, airMax } from './data.js';
import {inLock, inRoom, unstick, rocketDown} from './world.js';
import { P, V, pod } from './sim.js';
import { camT, camTY } from './render.js';


export function fresh(){return{v:5,rocket:'lander',rkt:0,blasted:0,cyc:CYCLE,mi:0,gh:0,les:{},did:{},landed:0,stepped:0,pw:[[],[],[]],rng:2,pipes:[],belts:{},bits:{},bar:0,setbar:1,off:{p0:1,p1:1,p2:1,p3:1,term:1,print:1,melt:1,wtank:1,o2gen:1,bike:1,shelf:1,rug:1,store:1,cot:1},lockOff:1,rooms:[],lock:[1,1,'E'],objs:[],wires:[],nid:1,inv:[],hopInv:[],gift:1,tech:{},sci:0,res:null,hold:{},go:0,auto:1,hop:{},zm:1,mm:0,ma:0,wreck:[0,0,0],wall:[],core:20,air:0,t:15,cr:0,water:10,ice:0,melt:0,power:20,seed:'lettuce',up:{},plots:Array.from({length:12},()=>({c:null,g:0,m:0})),
bag:{},pad:0,st:{plant:0,water:0,harvest:0,mine:0,melt:0,sold:0},sw:{lamps:1,melt:1,drip:1,rover:1,drill:1},heat:0,pos:{},ship:0,flying:0,buy:null,crate:0,fin:{},fout:{},gin:{},gout:{},pin:{},pout:{},cin:{},cout:{},prog:{},worn:{},out:{},mat:{shelter:1,printer:1},mined:{},fallen:{},seen:{},map:1+Math.random()*2e9|0,job:null,mv:.6,sv:.7,last:Date.now()};}

export function merge(d){if(!d||d.v!==5||!Array.isArray(d.rooms))throw Error('bad save');const s=Object.assign(fresh(),d);if(!d.cyc){const n=Math.floor(s.t/600),p=s.t%600;s.t=n*CYCLE+(p<DAY?p:DAY+(p-DAY)*1.5);}s.cyc=CYCLE;if(!d.pipes)s.water=Math.max(s.water||0,10);if(!Array.isArray(s.plots)||s.plots.length!==12||typeof s.cr!=='number')throw Error('bad save');s.st=Object.assign(fresh().st,s.st);s.stock=s.stock||{};if(d.order>=0&&!s.buy)s.buy='printer';delete s.order;if(!d.inv)s.stock={...s.stock,cable:(s.stock.cable||0)+4};if(d.iron)s.mat={iron:d.iron,...s.mat};delete s.iron;delete s.rocks;delete s.ores;
if(!d.gift){const taken=s.objs.some(o=>o.x<286&&o.x+o.w>258&&o.y<138&&o.y+o.h>104)||s.rooms.some(r=>r[0]===4&&r[1]===0)||s.lock.join()==='3,0,E';if(taken)s.stock.bat=(s.stock.bat||0)+1;else{const id=s.nid++;s.objs.push({id,k:'bat',x:264,y:118,w:16,h:14,e:0,dust:0});s.wires.push(['base','g'+id]);}}
for(const k in s.stock)s.mat[k]=(s.mat[k]||0)+s.stock[k];delete s.stock;delete s.stockInv;if(s.crate===1)s.crate='printer';
if(s.up.drill||s.bag.drill||s.mat.drill||s.hop.drill){s.cr+=1100;s.up={...s.up};delete s.up.drill;for(const b of ['bag','mat','hop'])delete s[b].drill;s.inv=(s.inv||[]).filter(i=>i.k!=='drill');s.hopInv=(s.hopInv||[]).filter(i=>i.k!=='drill');}
if(!d.worn){s.worn={};for(const k of ['airtank','ipick','boots'])if(s.up[k])s.worn[k]=1;if(s.up.pack)s.worn[s.up.pack>1?'pack2':'pack']=1;}return s;}

// three save slots: localStorage (browser) or the host's storage (save1..save3).
// A single save from before slots ('moonfarm' in the browser, 'save' on the host) shows up as slot 1.
export const SLOTS=3,slotKey=i=>'moonfarm_'+i,hostKey=i=>'save'+i;
export const slotRaw=i=>(gm.slots&&gm.slots[i])||null;
export function slotInfo(raw){try{const d=JSON.parse(raw);if(!d||d.v!==5||!Array.isArray(d.rooms))return null;return{day:1+Math.floor((d.t||0)/(d.cyc||720)),cr:Math.floor(d.cr||0),rooms:d.rooms.length,last:d.last||0};}catch(e){return null;}}
export function storeSlot(i,raw){if(!gm.slots)gm.slots={};gm.slots[i]=raw||null;if(gm.host){for(const k of i===1?[hostKey(1),'save']:[hostKey(i)])parent.postMessage({mvl:'storage',op:'set',key:k,value:raw||''},'*');return;}if(!gm.canSave)return;try{if(raw)localStorage.setItem(slotKey(i),raw);else{localStorage.removeItem(slotKey(i));if(i===1)localStorage.removeItem('moonfarm');}}catch(e){gm.canSave=false;}}
export function clearSlot(i){storeSlot(i,null);}
export function save(){if(!gm.slot)return;gm.S.last=Date.now();markPlace();storeSlot(gm.slot,JSON.stringify(gm.S));}


export function saveInfo(t){$('saveinfo').textContent=t||(gm.canSave?'Saves by itself in this browser.':'This window blocks automatic saving. Make a save code before you leave.');const el=$('slotinfo');if(el)el.textContent=gm.slot?`Playing in slot ${gm.slot} of ${SLOTS}. It saves by itself; the main menu loads another slot.`:'';}

export function copySave(){gm.S.last=Date.now();markPlace();const c=$('code');c.value=btoa(JSON.stringify(gm.S));c.focus();c.select();let ok=false;try{ok=document.execCommand('copy');}catch(e){}saveInfo(ok?'Copied. Paste it into a note to keep it.':'Press Ctrl+C (or long-press, Copy) and paste it into a note.');return ok;}


// where everyone is, so a reload picks up on the same spot
export function markPlace(){delete gm.S.hist;const r=v=>Math.round(v*10)/10;gm.S.me={x:r(P.x),y:r(P.y),dir:P.dir,suit:P.suit,oxy:r(gm.oxy),in:P.in||0};gm.S.rv={x:r(V.x),y:r(V.y),cargo:V.cargo,load:V.load,h:{...V.h}};}

export function restorePlace(){const m=gm.S.me,v=gm.S.rv,ok=o=>o&&Number.isFinite(o.x)&&Number.isFinite(o.y)&&o.x>-BL&&o.x<WW&&o.y>=64&&o.y<H;
if(ok(v)){V.x=v.x;V.y=v.y;V.cargo=v.cargo||0;V.load=v.load||0;V.h={...v.h};unstick(V);}
if(ok(m)){P.x=m.x;P.y=m.y;P.in=m.in==='ship'&&rocketDown()||(m.in==='pod'&&pod())?m.in:null;P.dir=m.dir<0?-1:1;unstick(P);gm.oxy=clamp(Number.isFinite(m.oxy)?m.oxy:airMax(),1,airMax());
P.suit=inLock(P.x,P.y)?(m.suit>=2?4:0):!inRoom(P.x,P.y)||gm.S.air<.5?4:0;gm.air=P.suit===4?0:1;}
gm.camX=camT();gm.camY=camTY();}


export const ask=()=>parent.postMessage({mvl:'storage',op:'get',key:'save'},'*');
export const askSlot=k=>parent.postMessage({mvl:'storage',op:'get',key:k},'*');
