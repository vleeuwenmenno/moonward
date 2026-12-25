// js/digital.js - Little Moon Farm: drives, racks and who holds which drive. No windows and no saving in here.
// A blank drive is an ordinary item (disk1). The first time it goes into a rack it gets a number and a record in
// gm.S.drives[number] = {tier, items}. From then on it is one 'disk@number' entry in the backpack, a chest or a salvage
// crate, or a number in a bay of a rack. Every record has exactly one such owner. The record holds the goods, never the owner.
import { gm } from './state.js';
import { ALL, SIZE, fitN, canStore } from './data.js';
import { LIM } from './core.js';
import { isChest } from './chests.js';
import { CABLE } from './world.js';
import { relinkData } from './datanet.js';
import { isPort, newRule } from './ports.js';
import { MODESF } from './belts.js';
import { placeOf, repairLinks } from './mach-link.js';

export const TIERS={disk1:{n:'1K',cap:1024},disk4:{n:'4K',cap:4096},disk16:{n:'16K',cap:16384},disk64:{n:'64K',cap:65536}},BAYS=4;
// every device of the data network, with the power it takes. Only the controller has a place for an ordinary power cable
export const DEV={dctrl:{kw:1},drack:{kw:.25},dterm:{kw:.25},din:{kw:.25},dout:{kw:.25},dlink:{kw:.25}},isData=o=>!!o&&Object.hasOwn(DEV,o.k),passive=o=>isData(o)&&o.k!=='dctrl';
const safe=n=>Number.isSafeInteger(n)&&n>0,plain=o=>!!o&&typeof o==='object'&&!Array.isArray(o);
export const isBlank=k=>typeof k==='string'&&Object.hasOwn(TIERS,k);
export const isDrive=k=>typeof k==='string'&&k.startsWith('disk@')&&/^[1-9]\d*$/.test(k.slice(5))&&safe(+k.slice(5));
export const isMedia=k=>isBlank(k)||isDrive(k),isRack=o=>!!o&&o.k==='drack';
export const driveId=k=>+k.slice(5),token=id=>'disk@'+id;
export const drivesIn=o=>Object.keys(o).filter(k=>isDrive(k)&&o[k]>0);
export const drive=id=>gm.S.drives[id];
export const usedOn=r=>r?Object.values(r.items).reduce((a,n)=>a+n,0):0,capOn=r=>r?TIERS[r.tier].cap:0;

// how a drive is called, how full it is, and which picture it has
export const driveName=k=>{const r=drive(driveId(k));return `${r?TIERS[r.tier].n+' drive':'Drive'} #${driveId(k)}`;};
const num=n=>n.toLocaleString('en-US');
export const fill=(a,b)=>`${num(a)} / ${num(b)}`,driveUse=k=>{const r=drive(driveId(k));return fill(usedOn(r),capOn(r));};
export const artOf=k=>isDrive(k)?(drive(driveId(k))?.tier||'disk1')+'f':k;
export const rackUse=o=>{const l=o.bays.filter(Boolean).map(drive);return{n:l.length,used:l.reduce((a,r)=>a+usedOn(r),0),cap:l.reduce((a,r)=>a+capOn(r),0)};};

// ---------- moving drives by hand. Each checks first and then changes everything at once; the answer is '' or why not ----------
export function insertDrive(o,i,k){const S=gm.S;if(!isRack(o)||!S.objs.includes(o))return 'Cannot reach that device';if(!isMedia(k))return 'Only drives go in a rack';
if(!(S.bag[k]>0))return 'Bring a drive in your backpack';if(o.bays[i]!==null)return 'Bay changed, choose again';
if(isDrive(k)){delete S.bag[k];o.bays[i]=driveId(k);relinkData();return '';}
const id=S.nextDrive;if(!safe(id+1))return 'There are no drive numbers left';S.bag[k]--;S.nextDrive=id+1;S.drives[id]={tier:k,items:{}};o.bays[i]=id;relinkData();return '';}

export function ejectDrive(o,i,id){const S=gm.S;if(!isRack(o)||!S.objs.includes(o))return 'Cannot reach that device';if(!id||o.bays[i]!==id)return 'Bay changed, choose again';
if(fitN(token(id))<1)return 'Backpack full';o.bays[i]=null;S.bag[token(id)]=1;relinkData();return '';}

// to another bay of the same rack; a drive that is already there takes its place
export function moveDrive(o,i,id,j){if(!isRack(o)||!gm.S.objs.includes(o))return 'Cannot reach that device';if(!id||o.bays[i]!==id||!(j in o.bays))return 'Bay changed, choose again';
[o.bays[i],o.bays[j]]=[o.bays[j],id];relinkData();return '';}

// an empty drive in the backpack becomes an ordinary blank again. Its number is never used for another one
export function blankDrive(k){const S=gm.S,r=isDrive(k)&&S.bag[k]>0?drive(driveId(k)):null;if(!r)return 'Bring a drive in your backpack';if(usedOn(r))return 'Empty the drive first';
delete S.bag[k];delete S.drives[driveId(k)];S.bag[r.tier]=(S.bag[r.tier]||0)+1;return '';}

// ---------- loading ----------
// Makes a loaded farm whole again and tells what was wrong. Nothing is made up: a drive without an owner goes into a
// salvage crate, an owner too many is dropped, and goods on a drive stay, also when there are more than fit.
export function repairDigital(S){const notes=[],tell=t=>{if(!notes.includes(t))notes.push(t);};
for(const l of ['objs','salv']){const all=Array.isArray(S[l])?S[l]:[],good=all.filter(plain);if(good.length<all.length||all!==S[l])tell('A damaged entry was taken out of the farm.');S[l]=good;}
// every thing has a number of its own: cables and drives find it by that number
const links=Array.isArray(S.mlinks)?S.mlinks.filter(plain):[];if(S.mlinks!==undefined&&(!Array.isArray(S.mlinks)||links.length<S.mlinks.length))tell('A damaged entry was taken out of the farm.');S.mlinks=links;
const ids=new Set(),top=[...S.objs,...S.salv,...S.mlinks].reduce((a,o)=>safe(o.id)&&o.id<1e12?Math.max(a,o.id):a,0);if(!safe(S.nid)||S.nid<=top||S.nid>1e12)S.nid=top+1;
for(const o of [...S.objs,...S.mlinks]){if(!safe(o.id)||o.id>=1e12||ids.has(o.id)){o.id=S.nid++;tell('Two things had the same number, or one had none. Check their cables.');}ids.add(o.id);}
const at=S.me&&Number.isFinite(S.me.x)&&Number.isFinite(S.me.y)?S.me:{x:108,y:198},x=Math.round(at.x)-7,y=Math.round(at.y)-5,crate=()=>{let c=S.salv.find(c=>Math.hypot(c.x-x,c.y-y)<15&&plain(c.items));if(!c)S.salv.push(c={id:S.nid++,x,y,w:14,h:10,items:{}});return c.items;},put=(k,n)=>{const c=crate();c[k]=(c[k]||0)+n;};
// a data device has a fixed size, and one that stands nowhere goes into the crate; its drives follow below
S.objs=S.objs.filter(o=>{if(!isData(o))return true;if(o.k==='dlink'||![o.x,o.y].every(v=>Number.isFinite(v)&&Math.abs(v)<LIM)){put(o.k,1);tell('A data device had no place in the farm and is in a salvage crate at your feet.');return false;}
[o.w,o.h]=SIZE[o.k];if(isPort(o)){o.x=Math.round(o.x/8)*8;o.y=Math.round(o.y/8)*8;}return true;});
{const n=repairLinks(S);if(n){put('dlink',n);tell('A data link was not in any machine and is in a salvage crate at your feet.');}}
if(!plain(S.drives)){S.drives={};tell('The list of data drives could not be read.');}
for(const [key,r] of Object.entries(S.drives)){if(!isDrive('disk@'+key)||!plain(r)){delete S.drives[key];tell('A data drive could not be read and is gone.');continue;}
if(!isBlank(r.tier)){r.tier='disk1';tell(`Drive #${key} had an unknown size and is a 1K drive now.`);}
if(!plain(r.items)){r.items={};tell(`The contents of drive #${key} could not be read.`);}
for(const k in r.items){const n=r.items[k];if(n===0)delete r.items[k];else if(!safe(n)||!ALL.includes(k)){delete r.items[k];tell(`Drive #${key} held something this game does not know.`);}}}
const owner=new Set(),twice=id=>tell(`Drive #${id} was in two places. It stays in one of them.`);
for(const o of S.objs){if(!isRack(o)){delete o.bays;continue;}const old=Array.isArray(o.bays)?o.bays:[];o.bays=Array.from({length:BAYS},(_,i)=>{const id=old[i]??null;if(id===null)return null;
if(!safe(id)||!S.drives[id]){tell('A rack pointed to a drive that does not exist.');return null;}if(owner.has(id)){twice(id);return null;}owner.add(id);return id;});}
// the only places for a loose drive, in this order; anywhere else it does not count
const homes=[S.bag,...S.objs.filter(isChest).map(o=>o.items),...S.salv.map(c=>c.items)].filter(plain);
for(const o of homes)for(const k in o)if(k.startsWith('disk@')){const id=isDrive(k)?driveId(k):0;if(o[k]===0||!S.drives[id]){if(o[k]!==0)tell('A drive that does not exist was taken out of your items.');delete o[k];}else if(owner.has(id)){twice(id);delete o[k];}else{owner.add(id);if(o[k]!==1){tell(`Drive #${id} was counted more than once.`);o[k]=1;}}}
const stray=()=>tell('A data drive was somewhere it cannot be, and was taken out of there.');
const boxes=[S,S.sh,S.rv,...S.objs].flatMap(o=>Object.values(o||{})).filter(o=>plain(o)&&!homes.includes(o)&&o!==S.drives&&o!==S.sh);
for(const o of boxes)for(const k in o)if(k.startsWith('disk@')){if(o[k])stray();delete o[k];}
for(const t in S.bits)if(String(S.bits[t]?.k).startsWith('disk@')){stray();delete S.bits[t];}
if(String(S.crate).includes('disk@')){stray();S.crate=String(S.crate).split(',').filter(k=>!k.startsWith('disk@')).join(',')||0;}
const lost=Object.keys(S.drives).filter(id=>!owner.has(+id));if(lost.length){for(const id of lost)crate()[token(id)]=1;tell(`${lost.length===1?`Drive #${lost[0]} was`:`${lost.length} drives were`} not in any rack, bag or chest. ${lost.length===1?'It is':'They are'} in a salvage crate at your feet.`);}
// data cables: between two devices that exist and are close enough, and only once
if(!Array.isArray(S.dataLinks)){if(S.dataLinks!==undefined)tell('The list of data cables could not be read.');S.dataLinks=[];}
const dev=new Map([...S.objs.filter(isData).map(o=>['g'+o.id,o]),...S.mlinks.map(o=>['g'+o.id,{...placeOf(S,o.on),id:o.id}])]),seen=new Set(),all=S.dataLinks;S.dataLinks=[];
for(const w of all){const [a,b]=Array.isArray(w)&&w.length===2?w:[],p=dev.get(a),q=dev.get(b),l=p&&q&&(p.id<q.id?[a,b]:[b,a]),far=l&&Math.hypot(p.x+p.w/2-q.x-q.w/2,p.y+p.h/2-q.y-q.h/2);if(!l||a===b||seen.has(l.join())||!(far<=CABLE))continue;seen.add(l.join());S.dataLinks.push(l);}
const off=all.length-S.dataLinks.length;if(off){const o=crate();o.dcable=(o.dcable||0)+off;tell(`${off===1?'A data cable was':off+' data cables were'} not connected to anything and ${off===1?'is':'are'} in a salvage crate at your feet.`);}
// the rule of a port. When a list of exceptions is damaged, an export port starts again with nothing chosen: it would let too much out
for(const o of S.objs)if(isPort(o)){const was=JSON.stringify([o.r,o.credit]),r=Array.isArray(o.r)&&plain(o.r[0])?o.r[0]:null,ok=r&&typeof r.m==='string'&&Object.hasOwn(MODESF,r.m)&&Array.isArray(r.l),l=ok?[...new Set(r.l)].filter(canStore):[];
o.r=ok&&!(o.k==='dout'&&r.m==='not'&&l.length<r.l.length)?[{m:r.m,l}]:newRule(o.k);o.credit=Number.isFinite(o.credit)?Math.min(1,Math.max(0,o.credit)):0;
if(JSON.stringify([o.r,o.credit])!==was)tell(`The settings of ${o.k==='din'?'an import':'an export'} port were damaged. Check what it lets through.`);}
const next=Math.min(Number.MAX_SAFE_INTEGER,Object.keys(S.drives).reduce((a,k)=>Math.max(a,+k),0)+1);if(!safe(S.nextDrive)||S.nextDrive<next){S.nextDrive=next;tell('The numbering of the drives was wrong and is corrected.');}
return notes;}

// everything that can be joined with data cables: the devices, and the links inside machines (mach-link.js)
export const dataObjs=(S=gm.S)=>[...S.objs.filter(isData),...S.mlinks];

// how far a device sticks out above its floor space
export const riseOf=o=>({dctrl:6,dterm:8,din:2,dout:2})[o.k]||5;
// on: the network it belongs to works. The purple socket takes data cables, the yellow one on the controller power
export function paintData(o,R,on,clock){if(isRack(o)){paintRack(o,R);return;}if(o.k==='dterm'){paintTerm(o,R,on,clock);return;}if(isPort(o)){paintPort(o,R,on);return;}const {x,y,w,h}=o,lit=on?'#9df08a':'#ef6f5b';
R(x+1,y+h-1,w,2,'#4b456366');R(x,y-6,w,h+6,'#332e46');R(x+1,y-5,w-2,h+3,'#5d5878');R(x+1,y-5,w-2,1,'#9a94b8');R(x+w-1,y+5,2,3,'#b48cff');
if(o.k==='dctrl'){R(x-1,y+5,2,3,'#ffd27a');R(x+3,y-3,10,9,'#17132a');R(x+5,y-1,6,5,on?'#7a55c8':'#3a3154');R(x+6,y,4,3,on?'#d8ccff':'#5b5570');for(let i=0;i<4;i++)R(x+3+i*3,y+8,2,1,on&&Math.sin(clock*5+i*2)>-.2?'#b48cff':'#3a3154');R(x+3,y+11,7,1,'#46415e');R(x+12,y+11,2,1,lit);}}

// low and flat, with arrows on all four sides: green ones that point in, or orange ones that point out
function paintPort(o,R,on){const {x,y,w,h}=o,out=o.k==='dout',c=out?on?'#ffb347':'#8a6a45':on?'#9df08a':'#5f7a5c';R(x+1,y+h-1,w,2,'#4b456366');R(x,y-2,w,h+2,'#332e46');R(x+1,y-1,w-2,h,'#5d5878');R(x+1,y-1,w-2,1,'#9a94b8');R(x+4,y+3,8,8,'#17132a');R(x+5,y+4,6,6,on?'#7a55c8':'#3a3154');R(x+7,y+6,2,2,on?'#d8ccff':'#5b5570');
for(const [a,b,v] of [[7,0,1],[7,13,1],[1,6,0],[13,6,0]]){if(v){const f=!b!==out;R(x+a-1,y+(f?b:b+1),4,1,c);R(x+a,y+(f?b+1:b),2,1,c);}else{const f=a<7!==out;R(x+(f?a:a+1),y+b-1,1,4,c);R(x+(f?a+1:a),y+b,1,2,c);}}}

function paintTerm(o,R,on,clock){const {x,y,w,h}=o;R(x+1,y+h-1,w,2,'#4b456366');R(x,y+3,w,h-3,'#332e46');R(x+1,y+4,w-2,h-5,'#5d5878');R(x+1,y+4,w-2,1,'#9a94b8');R(x+3,y+6,w-6,2,'#c5cddb');for(let i=0;i<4;i++)R(x+3+i*3,y+6,1,2,'#8d86ab');R(x+w-1,y+6,2,3,'#b48cff');
R(x+1,y-8,w-2,11,'#332e46');R(x+2,y-7,w-4,9,on?'#2b2350':'#17132a');if(on){for(let i=0;i<3;i++){R(x+3,y-6+i*3,2,2,['#d8ccff','#ffb347','#9df08a'][i]);R(x+6,y-6+i*3,[5,3,6][i],1,'#b48cff');}if(clock%1<.5)R(x+12,y,1,1,'#fff6e0');}}

export function paintRack(o,R){const {x,y,w,h}=o;R(x+1,y+h-1,w,2,'#4b456366');R(x,y-5,w,h+5,'#332e46');R(x+1,y-4,w-2,h+2,'#5d5878');R(x+1,y-4,w-2,1,'#9a94b8');R(x+w-1,y+5,2,3,'#b48cff');
for(let i=0;i<BAYS;i++){const v=y-2+i*4,r=o.bays&&o.bays[i]&&drive(o.bays[i]);R(x+2,v,w-4,3,'#17132a');if(r)R(x+3,v+1,6,1,'#c5cddb');R(x+w-5,v+1,2,1,r?usedOn(r)>=capOn(r)?'#ffb347':'#9df08a':'#4a4461');}}
