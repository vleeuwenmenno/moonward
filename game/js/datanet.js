// js/datanet.js - Little Moon Farm: the data network: which devices are joined by data cables, and what is stored on their drives
// gm.S.dataLinks holds the purple cables as ['g3','g12'], the lowest number first. Everything else in here is worked out
// again by relinkData() and never saved: gm.DG.comps are the groups of joined devices, gm.DG.of finds the group of a device.
// Goods only go on and off drives through store() and take(), which keep the totals of the group right.
import { gm } from './state.js';
import { CABLE, cableLen, obj } from './world.js';
import { indexPorts } from './ports.js';
import { DEV, capOn, dataObjs, drive, isData, isRack, usedOn } from './digital.js';

const num=id=>+id.slice(1);
export const pair=(a,b)=>num(a)<num(b)?[a,b]:[b,a];
export const linksOf=id=>gm.S.dataLinks.filter(w=>w.includes(id)),otherEnd=(w,id)=>w[0]===id?w[1]:w[0];
export const hasLink=(a,b)=>gm.S.dataLinks.some(w=>w.includes(a)&&w.includes(b));
// data cables that are stretched too far while a device is dragged
export const longLinks=()=>gm.S.dataLinks.filter(w=>w.every(obj)&&cableLen(w[0],w[1])>CABLE);
// why these two cannot be joined, or ''
export function linkWhy(a,b){return !isData(obj(a))||!isData(obj(b))?'That device is gone':a===b?'Choose another device':hasLink(a,b)?'Already connected':cableLen(a,b)>CABLE?'Too far. Add a data device':'';}

// ---------- groups ----------
// a device that is being moved stands alone until it is put down
export const moving=o=>!!gm.arr&&(gm.arrD.id==='g'+o.id||!!o.on&&gm.arrD.id===o.on);
export function relinkData(){const S=gm.S,all=dataObjs().sort((a,b)=>a.id-b.id),next=new Map(all.map(o=>['g'+o.id,[]])),was=gm.DG,of=new Map(),comps=[];
for(const [a,b] of S.dataLinks)if(next.has(a)&&next.has(b)&&!moving(obj(a))&&!moving(obj(b))){next.get(a).push(b);next.get(b).push(a);}
for(const o of all){const from='g'+o.id;if(of.has(from))continue;const c={ids:[from],ok:false};of.set(from,c);for(let i=0;i<c.ids.length;i++)for(const n of next.get(c.ids[i]))if(!of.has(n)){of.set(n,c);c.ids.push(n);}
c.objs=all.filter(q=>of.get('g'+q.id)===c);c.ctrls=c.objs.filter(q=>q.k==='dctrl');c.racks=c.objs.filter(isRack);
c.bays=c.racks.flatMap(q=>q.bays.map((id,i)=>({o:q,i,id,r:id&&drive(id)})).filter(b=>b.r));c.used=c.cap=c.free=0;c.n={};
for(const b of c.bays){b.used=usedOn(b.r);const cap=capOn(b.r);c.used+=b.used;c.cap+=cap;c.free+=Math.max(0,cap-b.used);for(const k in b.r.items)c.n[k]=(c.n[k]||0)+b.r.items[k];}
// the same devices as before stay switched on; anything else waits for the next look at the power
c.key=c.objs.map(q=>q.id).join();c.ok=!!was&&was.comps.some(w=>w.ok&&w.key===c.key);comps.push(c);}
gm.DG={of,comps};indexPorts();}
export const netOf=o=>gm.DG.of.get('g'+o.id);

// ---------- power ----------
const fed=c=>c.ctrls.length===1&&!moving(c.ctrls[0])&&gm.LINK.has('g'+c.ctrls[0].id),live=()=>!gm.lampsOff&&gm.S.power>0&&gm.pace>0;
// kW wanted, and by which controller. A controller only pays for the others when it is the only one
export function dataDemand(){const by=new Map();let kw=0;for(const c of gm.DG.comps)for(const o of c.ctrls)if(gm.LINK.has('g'+o.id)&&!moving(o)){const n=c.ctrls.length>1?DEV.dctrl.kw:c.objs.reduce((a,q)=>a+DEV[q.k].kw,0);by.set('g'+o.id,n);kw+=n;}return{kw,by};}
// called by the simulation once it knows how much power there is
export function dataPower(){const on=live();for(const c of gm.DG.comps)c.ok=on&&fed(c);}
export const online=c=>!!c&&c.ok&&fed(c)&&live();
// why a device cannot be used, or ''
export function offWhy(o){const c=netOf(o);if(moving(o))return 'Moving, data links paused';if(!c)return 'Cannot reach that device';
if(!c.ctrls.length)return c.ids.length>1?'No controller on this line':'Disconnected. Add a data cable';if(c.ctrls.length>1)return 'Two or more controllers. Disconnect one';
if(!fed(c))return 'Connect the controller to base power';if(!live())return 'No power, items are safe';return c.ok?'':'Checking power…';}

// ---------- goods. Both give the number that really moved; the caller moves the other side at once ----------
export function store(c,k,n){let left=Math.min(n,c.free);const all=left;for(const b of c.bays){if(left<1)break;const m=Math.min(left,capOn(b.r)-b.used);if(m<1)continue;b.r.items[k]=(b.r.items[k]||0)+m;b.used+=m;left-=m;}
if(all>0){c.used+=all;c.free-=all;c.n[k]=(c.n[k]||0)+all;}return Math.max(0,all);}
// the last drives are emptied first
export function take(c,k,n){let got=0;for(let i=c.bays.length-1;i>=0&&got<n;i--){const b=c.bays[i],have=b.r.items[k]||0,m=Math.min(n-got,have);if(m<1)continue;const room=Math.max(0,capOn(b.r)-b.used);if(have===m)delete b.r.items[k];else b.r.items[k]=have-m;b.used-=m;c.free+=Math.max(0,capOn(b.r)-b.used)-room;got+=m;}
if(got){c.used-=got;if(!(c.n[k]-=got))delete c.n[k];}return got;}
