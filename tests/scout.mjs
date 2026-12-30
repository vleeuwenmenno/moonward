// The scout, its scanner and the beacons on the map in headless Chromium: what a scan finds and keeps, how much it adds to a save, naming, going there, saving and touch.
// node tests/scout.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, ev, finish, load, ok, press, shot, sleep, tap } = await start();
const VM = `const Bg=await import('/js/buggy.js'),Ve=await import('/js/vehicles.js'),G=await import('/js/gas.js'),Sc=await import('/js/scout.js'),Mk=await import('/js/marks.js'),Ma=await import('/js/map.js'),T=await import('/js/terrain.js'),P=M.P;`;
const go = code => ev(VM + code);
const run = (s, stop = 'false') => go(`gm.started=true;let i=0;for(;i<${s}*30&&!(${stop});i++)M.update(1/30);return +(i/30).toFixed(1)`);
const CAR = (more = '') => `{id:3,k:'scout',x:332,y:560,dir:1,e:60,flat:0,items:{}${more}}`;
const mapAt = (x, y) => go(`const V=Ma.mapView(),r=document.querySelector('#mapc').getBoundingClientRect();return {x:r.left+r.width/2+(${x}-V.x)*V.z,y:r.top+r.height/2+(${y}-V.y)*V.z}`);

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  // a base with an airlock. Outside a Gas hangar (950) with a pipe to a large tank of hydrogen (951)
  const base = (more = '', h2 = 300) => go(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;S.mi=99;gm.genOn=false;S.map=1001;U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;gm.hand=null;U.hideCtx();
    for(const k in W.ITEMS)S.off[k]=1;delete S.off.cot;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,pad:0});Object.assign(S,{rooms:[[6,4],[7,4],[8,4]],lockOff:0,lock:[6,4,'W'],wall:[],salv:[],belts:{},bits:{},hat:{},cargo:{},wires:[],pipes:[],gasPipes:[],gasKept:[],ice:0,t:60,power:20,core:20,air:1,bar:1,cr:200,rocket:'gone',rkt:0,crate:0,hold:{},buy:null,flying:0,objs:[],nid:1000,vehicles:[],bag:{}});delete S.pos.pad;delete S.flight;
    for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>200&&n.y<640&&n.x>150&&n.x<560)n.dead=true;});
    Object.assign(S.tech,{garage:1,gasbuggy:1,scout:1,gas:1,alloys:1,electro:1,beacon:1});W.applyPos();W.genWorld();gm.fade=0;gm.warned=0;gm.oxy=90;gm.started=true;document.querySelector('#modal').style.display='none';Object.assign(P,{queue:[],cur:null,path:[],lock:null,in:null,car:0,x:232,y:520,suit:4});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;};obj(950,'gasbay',300,460);obj(951,'gtankl',260,470,{gas:{h2:${h2}}});W.relayout();S.gasPipes=[['g950:in','g951:io']];G.settleGas();${more};U.hud()`);

  const seat = `Bg.climbIn(S.vehicles[0]);gm.panned=false;`;
  await base();
  ok('the project comes after the gas buggy', await ev(`return [D.TECH.scout[1],D.TECH.scout[3]]`), [4, ['gasbuggy']]);
  ok('it goes further than the others and carries less', await go(`const V=Ve.VEHICLES,r=k=>V[k].cap/Ve.driveUse(V[k])*V[k].fast;return [r('scout')>2*r('gasbuggy'),V.scout.trunk<V.buggy.trunk,V.scout.trunk%4]`), [true, true, 0]);
  await go(`S.bag={steel:8,ceramic:4,rglass:6,wafer:8};gm.garageId=950;P.x=332;P.y=500;U.panel('garage');U.hud()`); await shot('scout-build'); await click('[data-x="bug:build-scout"]');
  ok('the Gas hangar builds it next to the gas buggy', await go(`return [S.vehicles.map(v=>v.k),S.bag.steel,Bg.chargerFor(S.vehicles[0])?.id]`), [['scout'], 0, 950]);
  ok('the ordinary vehicles have no scanner', await go(`const s=S.vehicles;S.vehicles=[{id:2,k:'gasbuggy',x:332,y:560,dir:1,e:40,flat:0,items:{}}];Bg.climbIn(S.vehicles[0]);U.panel(null);U.hud();const a=!!document.querySelector('#podbar [data-x="bug:scanner"]'),w=Sc.scanWhy();P.in=null;S.vehicles=s;return [a,w]`), [false, 'You need to sit in the scout']);

  // scanning, far from home on land nobody has seen
  await base(`S.seen={};S.vehicles=[${CAR(',x:6000,y:3000')}];P.x=6000;P.y=3000;${seat}`); await run(.2);
  await go(`U.panel(null);U.hud()`); await sleep(300); await shot('scout-seat'); await click('#podbar [data-x="bug:scanner"]');
  ok('the bar of the scout opens the scanner', await ev(`U.hud();return [U.isOn('scan'),/Nothing is scanned here yet/.test(document.querySelector('#scaninfo').textContent)]`), [true, true]);
  await shot('scout-scan-before');
  const size = await go(`return JSON.stringify(S.seen).length`), e = await go(`return S.vehicles[0].e`);
  await click('[data-x="bug:scan"]');
  ok('a scan takes a little hydrogen', await go(`return [+(${e}-S.vehicles[0].e).toFixed(1),Sc.SCAN.gas,Sc.scanWhy()]`), [2, 2, 'Scanning']);
  ok('it grows outward and takes its time', await go(`for(let i=0;i<15;i++)M.update(1/30);const a=Object.values(S.seen).filter(v=>v===2).length;for(let i=0;i<90;i++)M.update(1/30);const b=Object.values(S.seen).filter(v=>v===2).length;return [a>0&&a<b/2,b>40&&b<60]`), [true, true]);
  ok('land beyond what you can see is known now, and land beyond the scan is not', await go(`return [Ma.seenAt(P.x+1300,P.y),Ma.seenAt(P.x,P.y-1300),Ma.seenAt(P.x+2100,P.y)]`), [true, true, false]);
  const grown = await go(`return JSON.stringify(S.seen).length`) - size;
  ok(`a scan adds little to a save (${grown} characters)`, grown < 700);
  const want = await go(`const by={},seen=new Set();for(const k in S.seen)if(S.seen[k]===2){const [a,b]=k.split(',').map(Number);for(const o of T.oresOf(a,b,Infinity))if(o.a&&!o.dead){(by[o.k]??={})[o.a]=(by[o.k][o.a]||0)+M.leftOf(o);}}return Object.fromEntries(Object.entries(by).map(([k,v])=>[k,[Object.keys(v).length,Object.values(v).reduce((a,n)=>a+n,0),Math.max(...Object.values(v))]]))`);
  ok('there is ore to find in the test', Object.keys(want).length >= 2);
  await go(`U.hud();U.hud()`); await sleep(200);
  ok('the window has the fields, all their ore and the richest one', await go(`U.hud();const l=[...document.querySelectorAll('.scanrow')].map(e=>[e.querySelector('button').dataset.x.split('-')[1],e.textContent]),w=${JSON.stringify(want)};return [l.length,l.every(([k,t])=>t.includes(w[k][0]+' field')&&t.includes(w[k][1]+' in all')&&t.includes('has '+w[k][2]))]`), [Object.keys(want).length, true]);
  await shot('scout-scan-after');
  ok('it has to rest first, and does not scan the same land twice', await go(`const a=Sc.scanWhy(),e=S.vehicles[0].e;Bg.buggyCmd('scan');const b=S.vehicles[0].e;gm.clock+=60;const c=Sc.scanWhy();Bg.buggyCmd('scan');return [/Ready in/.test(a),b===e,c,S.vehicles[0].e===e]`), [true, true, 'Everything in reach is scanned. Drive further', true]);
  const k0 = Object.keys(want)[0];
  await click(`[data-x="bug:see-${k0}"]`); await sleep(900);
  ok('Show opens the map there', await go(`const V=Ma.mapView(),r=T.oresOf(Math.floor(V.x/400),Math.floor(V.y/400),Infinity);return [U.isOn('map'),V.z>=.5,r.some(o=>o.k==='${k0}'&&Math.hypot(o.x-V.x,o.y-V.y)<160)]`), [true, true, true]);
  await shot('scout-map');
  ok('mined ore counts at once', await go(`const l=()=>Sc.fieldsOf(Object.keys(S.seen).filter(k=>S.seen[k]===2).map(k=>T.oresOf(...k.split(',').map(Number),Infinity))),a=l().reduce((s,f)=>s+f.n,0);const o=T.oresOf(...Object.keys(S.seen).find(k=>S.seen[k]===2&&T.oresOf(...k.split(',').map(Number),Infinity).some(o=>o.a&&!o.dead)).split(',').map(Number),Infinity).find(o=>o.a&&!o.dead);const n=M.leftOf(o);S.mined[o.id]=[n-1,0];const b=l().reduce((s,f)=>s+f.n,0);delete S.mined[o.id];return [n>0,a-b]`), [true, 1]);
  ok('driving over scanned land changes nothing about it', await go(`const a=JSON.stringify(S.seen);Ma.reveal({x:P.x+300,y:P.y});return JSON.stringify(S.seen)===a`));
  ok('it says so when there is too little hydrogen', await go(`U.panel(null);P.x+=2600;S.vehicles[0].e=1;gm.clock+=60;return Sc.scanWhy()`).then(t => /A scan takes/.test(t)));
  ok('stepping out closes the window, and a scan that runs is finished', await go(`S.vehicles[0].e=30;U.panel('scan');Bg.buggyCmd('scan');Bg.climbOut();M.update(1/30);const a=U.isOn('scan');for(let i=0;i<90;i++)M.update(1/30);return [a,Ma.scanned(Math.floor(P.x/400)+3,Math.floor(P.y/400)),!!gm.scan]`), [false, true, false]);

  // beacons
  await base(`S.vehicles=[${CAR(',x:6000,y:3000')}];P.x=6000;P.y=3000;${seat}delete S.tech.scout;U.panel('map')`); await sleep(700);
  ok('without the project the map has no button for beacons', await ev(`U.hud();return document.querySelector('#mapflag').offsetWidth`), 0);
  await ev(`S.tech.scout=1;U.hud()`); await click('#mapflag');
  ok('the flag asks for a place', await ev(`return /where the beacon should stand/.test(document.querySelector('#mapinfo').textContent)`));
  let p = await mapAt(6300, 3100); await press(p);
  ok('a click puts a beacon there and opens its card, and nobody starts to drive', await go(`return [S.marks.length,Math.hypot(S.marks[0].x-6300,S.marks[0].y-3100)<4,document.querySelector('#markbox').classList.contains('on'),P.queue.length+!!P.cur]`), [1, true, true, 0]);
  await ev(`const e=document.querySelector('#markname');e.focus();e.select()`); await cdp('Input.insertText', { text: '<b>Rich "iron"' }); await ev(`U.hud();U.hud()`);
  ok('typing gives it a name, also with odd characters, and is not interrupted', await ev(`return [S.marks[0].n,document.activeElement.id,document.querySelector('#markname').value]`), ['<b>Rich "iron"', 'markname', '<b>Rich "iron"']);
  await click('[data-x="mark:pic-titanium"]'); await shot('scout-beacon');
  ok('and a picture', await ev(`return [S.marks[0].i,document.querySelector('#markname').value,!!document.querySelector('#markbox .markhead b'),document.querySelectorAll('.markpics .on').length]`), ['titanium', '<b>Rich "iron"', false, 1]);
  await ev(`U.goBack()`); ok('Escape closes the card first, then the map', await ev(`const a=[document.querySelector('#markbox').classList.contains('on'),U.isOn('map')];U.goBack();return [...a,U.isOn('map')]`), [false, true, false]);
  await ev(`U.panel('map')`); await sleep(900); p = await mapAt(6300, 3100); await press(p);
  ok('a click on a beacon opens it again', await go(`return [Mk.openMark(),U.isOn('map')]`), [0, true]);
  await click('[data-x="mark:go"]');
  ok('Go there drives to it', [await ev(`return U.isOn('map')`), await go(`for(let i=0;i<600&&(P.cur||P.queue.length);i++)M.update(1/30);return Math.hypot(P.x-6300,P.y-3100)<40&&P.in`)], [false, 'buggy']);
  ok('the scanner window puts one where you are', await go(`U.panel('scan');U.hud();document.querySelector('[data-x="bug:mark"]').click();return [S.marks.length,Math.hypot(S.marks[1].x-P.x,S.marks[1].y-P.y)<2,U.isOn('map'),Mk.openMark()]`), [2, true, true, 1]);
  await sleep(700); await click('[data-x="mark:drop"]'); ok('Remove takes it away', await ev(`return [S.marks.length,document.querySelector('#markbox').classList.contains('on')]`), [1, false]);
  ok('there are at most 30', await go(`const keep=S.marks;S.marks=Array.from({length:30},(_,i)=>({x:i,y:0,i:'flag',n:'B'+i}));const r=Mk.addMark(5,5),n=S.marks.length;S.marks=keep;return [r,n]`), [-1, 30]);
  ok('a save keeps the scanned land and the beacons', await go(`S.seen['40,40']=2;const V=await import('/js/save.js'),n=V.merge(JSON.parse(JSON.stringify(S)));return [n.v===S.v,JSON.stringify(n.marks)===JSON.stringify(S.marks),n.marks[0].n,n.seen['40,40'],n.vehicles.map(v=>v.k)]`), [true, true, '<b>Rich "iron"', 2, ['scout']]);
  ok('nonsense in a save is left out', await go(`const f=m=>{const s={marks:m};Mk.cleanMarks(s);return s.marks;};return [f('x')??0,f([null,{x:'a',y:1},{x:1e12,y:0}])??0,f([{x:1.4,y:2,i:'nope',n:5},{x:1,y:2,i:'cat',n:'a'.repeat(99)}]),f(Array(99).fill({x:1,y:1})).length]`), [0, 0, [{ x: 1, y: 2, i: 'flag', n: 'Beacon' }, { x: 1, y: 2, i: 'cat', n: 'a'.repeat(20) }], 30]);
  ok('a farm without beacons gets nothing extra', await go(`const s={};Mk.cleanMarks(s);return Object.keys(s).length`), 0);

  // on a phone, by touch, upright and on its side
  for (const [w, h] of [[360, 640], [568, 320]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
    await base(`S.vehicles=[${CAR(',x:6000,y:3000')}];P.x=6000;P.y=3000;delete S.marks;${seat}`); await sleep(400);
    await go(`gm.scanRest=null;S.seen={};U.hud()`); await tap('#podbar [data-x="bug:scanner"]'); await tap('[data-x="bug:scan"]'); await run(4); await go(`U.hud()`); await sleep(100); await go(`U.hud()`); await shot(`scout-scan-${w}`);
    const fit = q => ev(`return [...document.querySelectorAll('${q}')].filter(b=>b.offsetWidth&&!b.classList.contains('meter')).map(b=>b.getBoundingClientRect()).filter(r=>!(r.height>=43.5&&r.width>=43.5&&r.left>=0&&r.right<=innerWidth)).length`);
    ok(`${w} x ${h}: the scanner works by touch, with large buttons`, [await go(`return Ma.seenAt(P.x+1300,P.y)`), await fit('#scan button, #podbar button')], [true, 0]);
    await tap('[data-x="bug:map"]'); await sleep(900); await sleep(100);
    ok(`${w} x ${h}: the buttons of the map do not overlap each other or the text`, [await fit('#maptools button'), await ev(`const R=[...document.querySelectorAll('#mapbtn button'),document.querySelector('#mapinfo')].filter(e=>e.offsetWidth).map(e=>e.getBoundingClientRect());let n=0;R.forEach((a,i)=>R.slice(i+1).forEach(b=>{if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)n++;}));return n`)], [0, 0]);
    await tap('#mapflag'); const q = await mapAt(5950, 2960); await press(q, { finger: true });
    ok(`${w} x ${h}: a tap puts down a beacon`, await ev(`return S.marks?.length`), 1); await sleep(200); await shot(`scout-beacon-${w}`);
    ok(`${w} x ${h}: its card is on the screen, with large buttons`, [await fit('#markbox button, #markbox input'), await ev(`return [...document.querySelectorAll('#markbox button,#markbox input')].every(e=>{const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);return t===e||e.contains(t);})`)], [0, true]);
  }
} catch (e) { await crash(e); }
await finish();
