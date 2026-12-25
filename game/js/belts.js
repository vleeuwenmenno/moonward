// js/belts.js - Little Moon Farm: items on belts, hatches on machines and chests, and wall passes
// gm.S.belts[tile] = direction, for every piece. gm.S.hat[tile] = {t,c} marks a hatch ('hin', 'hout') or wall pass ('wpass').
// Splitters, mergers and sorters are pieces too ('split', 'merge', 'sort'); a sorter also has r, its three rules.
// gm.S.tier[tile] is 1 to 3 for a faster belt (Mk II to IV); a plain belt has no entry.
// gm.S.bits[tile] = {k,p}: the one item on that tile and how far along it is.
import { gm } from './state.js';
import { over } from './core.js';
import { BELTS, RIG, isRig, ITEMN, MACH, RECIPES, cellsOf, maxN, spr, usedCells } from './data.js';
import { DX, DY, ITEMS, TL, ahead, inRoom, inLock, dig, rigNode, onFloor, owned, tileKey, tileRect, wallAhead, wallRect } from './world.js';
import { R } from './render.js';
import { capacities, isChest } from './chests.js';
import { isDrive } from './digital.js';
import { XDEF, ensureX, isXMach } from './machines.js';
import { P, outlet } from './sim.js';
import { node } from './terrain.js';
import { beltOK } from './input.js';
import { hatchWhy, portWhy, runPorts } from './ports.js';
import { linkOf, printLink } from './mach-link.js';
import { tally } from './flow.js';

export const isPiece=k=>['hin','hout','fout','wpass','split','merge','pmerge','sort','under'].includes(k),isRoute=k=>['split','merge','pmerge','sort','under'].includes(k),isOut=k=>k==='hout'||k==='fout',
// the pieces with a window of their own; they use power
isSmart=k=>k==='sort'||k==='fout'||k==='pmerge',smartAt=k=>isSmart(gm.S.hat[k]?.t);
export const HATCH_S=2,SLOTS=8; // a hatch on a plain belt hands out one item every 2 s; machines hold 8 slots of finished goods
// Belts come in four tiers, in gm.S.tier[tile] (0 when missing). Tiles a second, and the seconds a hatch needs for each item it puts on them
export const SPEED=[3,4,5,6],EVERY=[HATCH_S,1,.5,.25],tierOf=k=>gm.S.tier[k]||0,beltItem=k=>BELTS[tierOf(k)];
// the belt an output hatch feeds sets its pace, also with a few pieces in between
export function feeds(k){const {belts,hat}=gm.S,seen=new Set([k]),todo=[k];let best=0;
while(todo.length&&seen.size<64){const n=todo.pop(),h=hat[n];if(n!==k&&!h){best=Math.max(best,tierOf(n));continue;}
if(h.t==='under'&&!h.e){const m=mate(n);if(m&&!seen.has(m)){seen.add(m);todo.push(m);}continue;}
for(const q of h.t==='split'||h.t==='sort'?[0,1,2].map(i=>sideDir(belts[n],i)):[belts[n]]){const m=ahead(n,q);if(!seen.has(m)&&enter(n,m,q)){seen.add(m);todo.push(m);}}}
return best;}
const mid=k=>{const r=tileRect(k);return[r.x+4,r.y+4];},back=(k,d)=>ahead(k,(d+2)%4),inside=k=>inRoom(...mid(k)),floor=k=>onFloor(...mid(k));

// how many more of k fit in a set of slots
export const roomFor=(o,n,k)=>{const have=o[k]||0,m=maxN(k,'x');return Math.ceil(have/m)*m-have+Math.max(0,Math.floor((n-usedCells(o,'x'))/cellsOf(k)))*m;};
export const outFull=(o,k,n=1)=>roomFor(o,SLOTS,k)<n;

// what stands on a tile: where a hatch can put things (room, put) and what it can take out (from). on is the machine it belongs to
const store=(name,o,n,ok)=>({name,room:k=>ok(k)?roomFor(o,n,k):0,put:k=>{o[k]=(o[k]||0)+1;}});
const wanted=(o,cost)=>k=>cost.some(c=>c[k])&&(o[k]||0)<64; // printers take one stack of each material they need
// data: a port of the data network. It takes items at its own pace, see runPorts(), so there is never room for one here
export function portAt(k){const p=gm.DP.of.get(k);if(p)return{name:ITEMN[p.k],room:()=>0,put(){},from:p.k==='dout'?{}:null,data:p};const r=tileRect(k),o=gm.S.objs.find(b=>(isChest(b)||isXMach(b))&&over(b,r));
if(o&&isChest(o)){o.items??={};return{...store(o.label||ITEMN[o.k],o.items,capacities[o.k],()=>true),from:o.items};}
if(o){ensureX(o);const x=XDEF[o.k],on='g'+o.id;if(o.k==='xprinter'){const q=RECIPES.find(a=>a[0]===o.recipe);return{...store(x.name,o.inv,8,wanted(o.inv,q?q[3]:[])),on,from:o.out,keep:printLink(o)?.due};}return{...store(x.name,o.inv,1,x.inOK),on,from:o.out,keep:linkOf('g'+o.id)?.due};}
for(const id in MACH)if(owned(id)&&over(ITEMS[id],r)){const M=MACH[id];return{...store(ITEMN[id],gm.S[M.in],1,i=>!!M.make[i]),on:id,from:gm.S[M.out],keep:linkOf(id)?.due};}
if(owned('print')&&over(ITEMS.print,r))return{...store('3D printer',gm.S.mat,8,wanted(gm.S.mat,RECIPES.flatMap(a=>a[3]))),on:'print',from:gm.S.out,keep:printLink(gm.S)?.due};
if(owned('melt')&&over(ITEMS.melt,r))return{name:'Ice melter',on:'melt',room:i=>i==='ice'?Math.max(0,64-gm.S.ice):0,put:()=>{gm.S.ice++;gm.S.st.melt++;},from:null};
return null;}

// ---------- splitters, mergers and sorters ----------
// The ways out of a splitter or sorter, seen from the item: left, ahead, right. gm.S.hat[tile].c remembers the last one used (for a merger the direction the last item came from), so turns are fair, also after a reload. A sorter keeps this per item, in n.
export const SIDES=['Left','Ahead','Right'],MODES3={items:'Chosen',any:'Anything',rest:'The rest',over:'Overflow',off:'Closed'},MODESF={items:'Chosen',not:'All but chosen',any:'Anything'},SORT_KW=.2;
export const sideDir=(d,i)=>(d+3+i)%4;
// a sorter's rule for each way out: {m: mode, l: items}. A new one lets everything through
const NEW_RULES=[{m:'items',l:[]},{m:'rest'},{m:'off'}];
export const rulesOf=h=>h.r||NEW_RULES;
export function ruleText(r){if(r.m!=='items'&&r.m!=='not')return MODES3[r.m];const l=r.l||[],no=r.m==='not';return l.length?(no?'All but ':'')+(no?ITEMN[l[0]].toLowerCase():ITEMN[l[0]])+(l.length>1?` +${l.length-1}`:''):no?'Anything':'Nothing yet';}
// what a filter hatch may take out
export const allows=(r,k)=>r.m==='any'||(r.m==='not')!==(r.l||[]).includes(k),letsOut=(h,k)=>allows(rulesOf(h)[0],k);
// a priority merger lets one side go first (p: 0 left, 1 behind, 2 right); this is the direction items from that side travel in
export const INS=['Left','Behind','Right'],inDir=(d,i)=>(d+[1,0,3][i])%4;
// which ways out an item may take: first those that ask for it (or take anything), else 'the rest'. Overflow only helps an item that has a way, when that way is full
function waysFor(h,k){const r=rulesOf(h),by=f=>[0,1,2].filter(i=>f(r[i]));let a=by(q=>q.m==='any'||q.m==='items'&&(q.l||[]).includes(k));if(!a.length)a=by(q=>q.m==='rest');return a.length?[a,by(q=>q.m==='over')]:[[],[]];}
const sortersOff=()=>gm.lampsOff;

// ---------- underground belts ----------
// Two pieces in line that face the same way: an entrance and, up to DEEP tiles on, an exit (hat.e). Pairs are looked up, not stored, so moving or removing one never leaves a broken link. A tunnel cannot pass an outer wall
export const DEEP=6;
// the nearest underground piece in line with k that faces d, looking ahead (s 1) or back (s -1)
function inLine(k,d,s){const w=inside(k);let n=k;for(let i=0;i<DEEP;i++){n=s>0?ahead(n,d):back(n,d);if(inside(n)!==w)return null;if(gm.S.hat[n]?.t==='under'&&gm.S.belts[n]===d)return n;}return null;}
// the other end of an entrance or exit, or null
export function mate(k){const h=gm.S.hat[k],n=inLine(k,gm.S.belts[k],h.e?-1:1);return n&&!gm.S.hat[n].e!==!h.e?n:null;}
// what a new piece here would be the exit of, or else the loose piece ahead that would become its exit
export function joins(k,d){const a=inLine(k,d,-1);if(a&&!gm.S.hat[a].e&&!mate(a))return{e:1,n:a};const b=inLine(k,d,1);return{e:0,n:b&&!mate(b)&&(gm.S.hat[b].e||!flows(b,d)||back(b,d)===k)?b:null};}
// put a piece on a tile, or turn the one that is there
export function setPiece(k,t,d){const h=gm.S.hat[k]?.t===t?gm.S.hat[k]:{t,c:0};delete gm.S.hat[k];if(t==='under'){const j=joins(k,d);if(j.e)h.e=1;else{delete h.e;if(j.n)gm.S.hat[j.n].e=1;}}gm.S.belts[k]=d;gm.S.hat[k]=h;}

// the directions a piece can face on a tile; the first is the best guess
export function pieceDirs(t,k){if(isRoute(t)){const s=d=>score(k,d)+(t==='under'&&joins(k,d).n?4:0);return[0,1,2,3].sort((a,b)=>s(b)-s(a));}const l=[0,1,2,3].filter(d=>{const a=ahead(k,d),b=back(k,d);if(t==='hin'){const p=portAt(a);return!!p&&p.data?.k!=='dout';}if(isOut(t))return!!portAt(b)?.from;return(floor(a)&&!inside(b))||(floor(b)&&!inside(a));});
if(t==='wpass')l.sort((a,b)=>flows(k,b)-flows(k,a)||+floor(ahead(k,b))-+floor(ahead(k,a)));return l;}
const score=(k,d)=>(gm.S.belts[k]===d?2:0)+flows(k,d);
const flows=(k,d)=>+(gm.S.belts[back(k,d)]===d); // a belt already runs into it this way
export function pieceOK(t,k){if(gm.S.hat[k]||!pieceDirs(t,k).length)return false;if(t!=='wpass')return gm.S.belts[k]!==undefined||beltOK(k);
const r=tileRect(k);return inside(k)&&!floor(k)&&(gm.S.lockOff||!inLock(...mid(k)))&&!gm.S.wall.some(m=>over(r,wallRect(m.k,m.at)));}
// move the outline of a new piece to the tile under the pointer, and turn it to fit
export function dragPiece(n,x,y){const k=tileKey(x,y),r=tileRect(k);n.x=r.x;n.y=r.y;const l=pieceDirs(n.k,k);if(l.length&&(!l.includes(n.dir)||isRoute(n.k)&&!n.turned&&(score(k,l[0])||n.k==='under'&&joins(k,l[0]).n)))n.dir=l[0];return pieceOK(n.k,k);}
export function turnPiece(n){const l=isRoute(n.k)?[0,1,2,3]:pieceDirs(n.k,tileKey(n.x,n.y));n.turned=true;if(l.length>1)n.dir=l[(l.indexOf(n.dir)+1)%l.length];return l.length>1;}
export function newPiece(k){const n={k,x:0,y:0,w:TL,h:TL,dir:0};let b=null,bd=1e9;for(let v=-12;v<=12;v++)for(let u=-12;u<=12;u++){const d=Math.hypot(u,v);if(d<bd&&pieceOK(k,tileKey(P.x+u*TL,P.y+v*TL))){bd=d;b=[P.x+u*TL,P.y+v*TL];}}dragPiece(n,...(b||[P.x,P.y]));return n;}

// ---------- moving items, called from the simulation ----------
function enter(from,n,d){const h=gm.S.hat[n]?.t,e=gm.S.belts[n];if(h==='under')return e===d&&!gm.S.hat[n].e;return e!==undefined&&e!==(d+2)%4&&!isOut(h)&&(e===d||h!=='wpass'&&h!=='split'&&h!=='sort');}
// every direction the item on a tile might leave in
const outs=k=>{const h=gm.S.hat[k],d=gm.S.belts[k];return h?.t==='split'?[0,1,2].map(i=>sideDir(d,i)):h?.t==='sort'?(sortersOff()?[]:waysFor(h,gm.S.bits[k].k).flat().map(i=>sideDir(d,i))):h?.t==='under'&&!h.e?[]:[d];};
const NEXT=new Map(); // tile -> its four neighbours; working these out each time is most of the cost
const step1=(k,d)=>{let n=NEXT.get(k);if(!n){if(NEXT.size>20000)NEXT.clear();NEXT.set(k,n=[0,1,2,3].map(q=>ahead(k,q)));}return n[d];};
// away from the game time passes in big steps: cut them up, so items never travel more than a tile at once. Splitters and other pieces run as fast as the fastest belt there is, so they never hold a line up
export function beltStep(dt,digging,work=()=>1){let top=0;for(const k in gm.S.tier)if(gm.S.tier[k]>top)top=gm.S.tier[k];top=SPEED[top];const n=Math.ceil(dt*top-1e-6);if(n<2){moveItems(dt,digging,work,top);return;}for(let i=0;i<n;i++)if(!moveItems(dt/n,digging,work,top)&&!digging.length)break;}
// returns whether anything changed
function moveItems(dt,digging,work,top){const S=gm.S,{belts,bits,hat,tier}=S;let busy=false;
for(const o of digging){if(o.buf)continue;o.t=(o.t||0)+dt*work(o);if(o.t>=RIG[o.k].t){const i=rigNode(o);if(i===null)continue;o.t=0;const n=node(i);dig(n);o.buf=1;o.item=n.k;}}
for(const o of S.objs)if(isRig(o.k)&&o.buf){const k=outlet(o);if(k){o.buf=0;bits[k]={k:o.item||'ice',p:0};busy=true;}}
const keys=Object.keys(bits),done=new Set(),over1=new Map();// over1: the seconds of this step an item has left after reaching the end of its tile
for(const k of keys){const b=bits[k];if(b.p<1){b.p+=dt*(hat[k]?top:SPEED[tier[k]||0])+1e-9;busy=true;if(b.p>=1){if(b.p>1.001)over1.set(k,(b.p-1)/(hat[k]?top:SPEED[tier[k]||0]));b.p=1;}}}
// the tile in front goes first, so a full line moves as one and nothing moves twice
const go=k=>{if(done.has(k))return;done.add(k);const b=bits[k],d=belts[k],h=hat[k];if(!b||b.p<1||h&&isSmart(h.t)&&sortersOff())return;const n=step1(k,d);
if(h?.t==='under'&&!h.e){const x=mate(k);if(!x)return;if(bits[x])go(x);if(!bits[x])put(k,x);return;}
if(h?.t==='split'){fair(k,h,[0,1,2]);return;}
if(h?.t==='sort'){const [a,o]=waysFor(h,b.k);const n=h.n??={};fair(k,n,a,b.k)||fair(k,n,o,b.k);return;}
if(hat[k]?.t==='hin'){const o=portAt(n);if(o&&o.room(b.k)>0){o.put(b.k);delete bits[k];tally(k);busy=true;}}
else if(belts[n]!==undefined)pass(k,d);
else if(b.k==='ice'&&!inside(k)&&wallAhead(n)&&S.ice<64){delete bits[k];tally(k);S.ice++;S.st.melt++;busy=true;}};
const put=(k,n)=>{bits[n]={k:bits[k].k,p:Math.min(1,(over1.get(k)||0)*(hat[n]?top:SPEED[tier[n]||0]))};delete bits[k];tally(k);done.add(n);busy=true;return true;};
// hand the item on to the next tile, if that is free
const pass=(k,q)=>{const n=step1(k,q);if(belts[n]===undefined||!enter(k,n,q))return false;if(bits[n])go(n);if(bits[n])return false;const m=(hat[n]?.t==='merge'||hat[n]?.t==='pmerge')&&hat[n];
if(m){const f=m.t==='pmerge'?inDir(belts[n],m.p??1):-1;if(f>=0&&f!==q&&comes(n,f))return false;const w=turn(n,m);if(w&&w!==k&&!done.has(w)){go(w);if(bits[n])return false;}if(q!==f)m.c=q;}
return put(k,n);};
// something is on its way into the side of a priority merger that goes first: keep the place free
const comes=(n,q)=>{const s=step1(n,(q+2)%4);return belts[s]!==undefined&&bits[s]?.p<1&&sure(s)===q;};
// the one way an item will leave a tile, or null when that is not certain yet
const sure=s=>{const h=hat[s],d=belts[s];if(h?.t!=='split'&&h?.t!=='sort')return outs(s)[0]??null;const l=(h.t==='split'?[0,1,2]:sortersOff()?[]:waysFor(h,bits[s].k)[0]).map(i=>sideDir(d,i)).filter(w=>enter(s,step1(s,w),w));return l.length===1?l[0]:null;};
// a merger takes the next waiting side after the one that went last
const turn=(n,m)=>{const waits=q=>{const s=step1(n,(q+2)%4);return q!==(belts[n]+2)%4&&belts[s]!==undefined&&bits[s]?.p>=1&&outs(s).includes(q)?s:null;};
if(m.t==='pmerge'){const s=waits(inDir(belts[n],m.p??1));if(s)return s;}
for(let i=1;i<=4;i++){const s=waits((m.c+i)%4);if(s)return s;}return null;};
// one of these ways out, starting after the one that was used last; a way that is full does not cost its turn
const fair=(k,o,l,c='c')=>{for(let i=1;i<=3;i++){const s=((o[c]??2)+i)%3;if(l.includes(s)&&pass(k,sideDir(belts[k],s))){o[c]=s;return true;}}return false;};
keys.forEach(go);
if(gm.DP.list.length&&runPorts(dt,false))busy=true;
for(const k in hat){const h=hat[k];if(!isOut(h.t))continue;if(h.c>0)busy=true;h.c=Math.max(-dt,h.c-dt);if(h.c>1e-9||bits[k]||h.t==='fout'&&sortersOff())continue;const at=portAt(back(k,belts[k])),o=at?.from,i=o&&Object.keys(o).find(q=>o[q]>=1+(at.keep?.[q]||0)&&!isDrive(q)&&(h.t==='hout'||letsOut(h,q)));if(!i)continue;if(--o[i]<=0)delete o[i];bits[k]={k:i,p:0};h.c=Math.max(0,h.c+EVERY[feeds(k)]);busy=true;}
if(gm.DP.list.length&&runPorts(dt,true))busy=true;
return busy;}

// why a piece is waiting, for its menu
// the tiles that the item on a splitter or sorter may go to
export function waysOut(k){const h=gm.S.hat[k],d=gm.S.belts[k];return(h.t==='sort'?waysFor(h,gm.S.bits[k].k).flat():[0,1,2]).map(i=>[ahead(k,sideDir(d,i)),sideDir(d,i)]).filter(([m,q])=>gm.S.belts[m]!==undefined&&enter(k,m,q)).map(w=>w[0]);}
export function pieceState(k){const b=gm.S.bits[k],h=gm.S.hat[k]?.t,d=gm.S.belts[k],n=ahead(k,d);if(h==='hin'){const o=portAt(n);return!o?'Not touching a machine or chest':o.data?o.data.k==='dout'?'This port only gives items out':b&&b.p>=1&&portWhy(o.data,b.k)||'Into the storage':b&&b.p>=1&&o.room(b.k)<1?`${o.name} has no room for this`:'Into '+o.name;}
if(h==='under'){const e=gm.S.hat[k].e,m=mate(k);if(!m)return e?'No entrance in line behind it':`No exit yet: place another up to ${DEEP} pieces ahead`;if(!e)return!b?'Empty':b.p>=1&&gm.S.bits[m]?'The line is full':'Moving';}
if(isSmart(h)&&sortersOff())return'No power';
if(isOut(h)&&!b){const o=portAt(back(k,d)),r=h==='fout'&&rulesOf(gm.S.hat[k])[0];return!o?.from?o?.data?'This port only takes items in':'Not touching a machine or chest':r&&r.m==='items'&&!(r.l||[]).length?'Nothing chosen yet':o.data?hatchWhy(o.data,gm.S.hat[k])||'Out of the storage':'Waiting for '+o.name;}
if(!b||b.p<1)return b?'Moving':'Empty';
if(h==='split'||h==='sort'){const l=h==='sort'?waysFor(gm.S.hat[k],b.k).flat():[0,1,2];if(!l.length)return`No way out for ${ITEMN[b.k].toLowerCase()}`;return l.some(i=>{const q=sideDir(d,i),m=ahead(k,q);return gm.S.belts[m]!==undefined&&enter(k,m,q);})?'Every way out is full':'No belt leads away';}if(gm.S.belts[n]===undefined)return wallAhead(n)?b.k==='ice'&&!inside(k)?'The melter is full':'Needs a wall pass':'The line ends here';return enter(k,n,d)?gm.S.bits[n]?'The line is full':'Moving':'The next piece points the wrong way';}

// ---------- drawing ----------
// the directions in which items come onto a plain belt from the pieces around it
const sends=(n,q)=>{const d=gm.S.belts[n],h=gm.S.hat[n];return d!==undefined&&(h?.t==='split'||h?.t==='sort'?q!==(d+2)%4:h?.t==='hin'||h?.t==='under'&&!h.e?false:d===q);};
// how to draw a belt: bend is the direction items come from when it is a corner, sides are the lines that join a straight piece
export function shape(k){const d=gm.S.belts[k],s=[(d+1)%4,(d+3)%4].filter(q=>sends(step1(k,(q+2)%4),q));return s.length===1&&!sends(step1(k,(d+2)%4),d)?{bend:s[0],sides:[]}:{bend:null,sides:s};}
const TONE={hin:['#2f6b3d','#86cf62'],hout:['#a8571f','#ffb347'],fout:['#a8571f','#ffe08a'],under:['#5d6b9a','#ffb347'],wpass:['#5d6b9a','#c5cddb'],split:['#2f5d86','#8fdcf2'],merge:['#66458a','#d8b8ff'],pmerge:['#66458a','#ffe08a'],sort:['#86641f','#ffe08a']};
// where each side of a tile is, for the lights on it: right, down, left, up
const EDGE=[[6,3,2,2],[3,6,2,2],[0,3,2,2],[3,0,2,2]],ARM=[[4,3,2,2],[3,4,2,2],[2,3,2,2],[3,2,2,2]];
export function drawPiece(t,x,y,d,h){const [a,b]=TONE[t];
if(t==='under'){const e=h?.e,q=e?(d+2)%4:d,box=(q,n,c)=>R(x+(q===0?8-n:0),y+(q===1?8-n:0),q%2?8:n,q%2?n:8,c);R(x,y,8,8,'#4a4461');if(d%2){R(x,y,1,8,'#8993aa');R(x+7,y,1,8,'#8993aa');}else{R(x,y,8,1,'#8993aa');R(x,y+7,8,1,'#8993aa');}box(q,5,a);box(q,4,'#120e1c');box(q,1,b);const i=e?5:1,u=d<2?i:7-i,w=d<2?-1:1;if(d%2){R(x+3,y+u,2,1,'#ffd27a');R(x+2,y+u+w,1,1,'#ffd27a');R(x+5,y+u+w,1,1,'#ffd27a');}else{R(x+u,y+3,1,2,'#ffd27a');R(x+u+w,y+2,1,1,'#ffd27a');R(x+u+w,y+5,1,1,'#ffd27a');}return;}
if(isRoute(t)){R(x,y,8,8,a);R(x+1,y+1,6,6,'#2d2a3d');const rule=t==='sort'?rulesOf(h||{}):null,line=(q,c)=>{R(x+ARM[q][0],y+ARM[q][1],2,2,'#8993aa');R(x+EDGE[q][0],y+EDGE[q][1],2,2,c);};
if(t==='merge'||t==='pmerge'){for(let i=0;i<3;i++)line((d+1+i)%4,'#8993aa');if(t==='pmerge')line((inDir(d,h?.p??1)+2)%4,'#9df08a');line(d,b);}else{line((d+2)%4,'#8993aa');for(let i=0;i<3;i++)if(!rule||rule[i].m!=='off')line(sideDir(d,i),rule&&rule[i].m==='over'?'#ff9a70':b);}
R(x+3,y+3,2,2,b);return;}
if(t==='wpass'){R(x-1,y-1,10,10,'#cbd3df');R(x,y,8,8,'#2d2a3d');}else{R(x,y,8,8,a);R(x+1,y+1,6,6,'#2d2a3d');const e=t==='hin'?d:(d+2)%4;if(t==='fout'){R(x+(d===0?6:0),y+(d===1?6:0),d%2?8:2,d%2?2:8,'#8fdcf2');}R(x+(e===0?6:0),y+(e===1?6:0),e%2?8:2,e%2?2:8,b);}
const cx=x+4,cy=y+4;for(let i=0;i<3;i++){const u=1-i,w=1+i*2;if(d%2)R(cx-w/2,cy+(d===1?u:-u-1),w,1,b);else R(cx+(d===0?u:-u-1),cy-w/2,1,w,b);}}
export function drawBit(k,g){const b=gm.S.bits[k],r=tileRect(k),d=gm.S.belts[k],h=gm.S.hat[k],t=h?.t,q=(['hin','split','sort'].includes(t)?Math.min(b.p,.5):t==='under'?h.e?Math.max(b.p,.6):Math.min(b.p,.3):b.p)-.5,e=!h&&q<0?shape(k).bend??d:d; // round a corner it first comes in, then turns
g.drawImage(spr(b.k),r.x+1+Math.round(DX[e]*q*8),r.y+Math.round(DY[e]*q*8),6,6);}
