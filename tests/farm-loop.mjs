// The machines of the farm together, in headless Chromium: water tray, drip irrigation and Water recycler, picker, splitter, sower, hatches, belts, an import port, digital storage, kitchen, compost bin and
// Keep in stock in one round, at home and away; every crop sown and picked by machines; and farms saved by version 187 and version 206.
// node tests/farm-loop.mjs [screenshot folder]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, mouse, ok, shot, sleep, touch } = await start();
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`gm.paused=false;S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const key = async k => { await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: k, text: k.length > 1 ? undefined : k }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: k }); await sleep(30); };
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};
// a planter or deep bed as it stands in a save
const SIZES = { slim: [24, 8], pot: [8, 8], deepbed: [24, 16], gshelf: [24, 8], watertray: [24, 16] };
const plant = (id, k, x, y, turned, crop = {}) => { const [w, h] = turned ? [...SIZES[k]].reverse() : SIZES[k]; return `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:${w},h:${h},e:0,dust:0,plot:{c:null,g:0,m:0,...${JSON.stringify(crop)}}});S.nid=Math.max(S.nid,${id + 1});W.relayout();`; };
const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'W'];
const done = () => ev(`run(12,()=>!M.P.cur&&!M.P.queue.length)`);
const floats = () => ev(`const l=[...document.querySelectorAll('.float')].map(e=>e.textContent);document.querySelectorAll('.float').forEach(e=>e.remove());return l`);
// the menu of a plant, opened the way a player does
const menu = async (id, finger, low) => {
  const [x, y] = await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2-${low ? 1 : 0}*(gm.VH/2-r.h/2-34);return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await sleep(560); await touch('touchEnd'); } else { await mouse('mousePressed', p, { button: 'right', buttons: 2 }); await mouse('mouseReleased', p, { button: 'right' }); }
  await sleep(120);
};
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

// The sower round (see sower.mjs) with wheat that needs real water, and an import port where the chest stands there. In the room beside it the storage, with a
// kitchen (40) and a compost bin (41) that Keep in stock feeds. A tray and pots; the tank (wtank) has a recycler (30)
const machine = (k, id, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:16,h:16,e:0,dust:0${more}});`;
const HOUSE = [[6, 4], [7, 4], [8, 4]];
const X2 = X0 + 112;
const loop = (rec, crop = 'wheat') => farm(HOUSE, [6, 4, 'W'], `for(const k of D.KEYS)S.up[k]=1;Object.assign(S.up,{drip:1,printer:0});S.tech={beds:1,potato:1,wheat:1,strawberry:1,hatch:1,picker:1,sower:1,routes:1,drip:1,watertray:1,wrecycle:1,compost:1,kitchen:1,digital:1,dataio:1,dlink:1,stock:1,asks:1};S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));
  delete S.off.wtank;S.pos.wtank=[${X0 + 4},${Y0 + 4}];for(const k in S.plots)S.off['p'+k]=1;W.applyPos();
  ${machine('picker', 10, X0 + 32, Y0 + 40)}${machine('sower', 9, X0 + 64, Y0 + 40, `,pick:'${crop}',inv:{${crop}:2},left:{}`)}
  for(let i=0;i<7;i++)S.objs.push({id:100+i,k:'pot',big:0,e:0,dust:0,x:${X0 + 32}+i%4*8,y:${Y0}+(i/4|0)*8,w:8,h:8,plot:{c:'${crop}',g:0,m:1}});
  S.objs.push({id:120,k:'gshelf',big:0,e:0,dust:0,x:${X0 + 68},y:${Y0},w:24,h:8,plot:{c:'${crop}',g:0,m:1}},{id:121,k:'watertray',big:0,e:0,dust:0,x:${X0 + 68},y:${Y0 + 8},w:24,h:16,plot:{c:'${crop}',g:0,m:1}});
  {const [kx,ky]=W.tileKey(${X0 + 52},${Y0 + 52}).split(',').map(Number),t=(x,y)=>(kx+x)+','+(ky+y);globalThis.RING=[kx,ky];
  for(let x=-1;x<2;x++)S.belts[t(x,0)]=0;S.hat[t(-1,0)]={t:'hout',c:0};S.hat[t(0,0)]={t:'split',c:0};S.hat[t(1,0)]={t:'hin',c:0};S.belts[t(0,-1)]=3;S.belts[t(0,-2)]=3;S.hat[t(0,-2)]={t:'hin',c:0};const r=W.tileRect(t(0,-3));S.objs.push({id:3,k:'din',big:0,e:0,dust:0,x:r.x-4,y:r.y-8,w:16,h:16,r:[{m:'any',l:[]}],credit:0});}
  ${rec ? machine('wrecycle', 30, X0 + 4, Y0 + 32) + `S.pipes=[['wtank','g30']];` : ''}
  ${machine('dctrl', 1, X2 + 4, Y0 + 4)}${machine('drack', 2, X2 + 24, Y0 + 4, ',bays:[1,null,null,null]')}${machine('dterm', 4, X2 + 4, Y0 + 36)}${machine('xkitchen', 40, X2 + 34, Y0 + 28)}${machine('xcompost', 41, X2 + 14, Y0 + 20, `,pick:'${crop}'`)}
  S.drives={1:{tier:'disk4',items:{strawberry:20}}};S.nextDrive=2;S.wires=[['g1','base']];S.nid=400;
  {const K=await import('/js/mach-link.js');S.mlinks=[K.newLink(50,'g40'),K.newLink(51,'g41')];}
  S.dataLinks=[['g1','g3'],['g1','g2'],['g1','g4'],['g2','g50'],['g1','g51']];S.asks=[];S.keep=[];for(let i=0;i<4;i++){S.objs.push({id:300+i,k:'rtg',big:1,x:${X0 + 60}+i*30,y:${Y0 + 80},w:24,h:16,e:0,dust:0});S.wires.push(['base','g'+(300+i)]);}
  W.relayout();S.t=60;S.tankw={wtank:12};S.st.harvest=S.st.plant=0;gm.paused=true;`);
const LIB = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),B=await import('/js/belts.js'),K=await import('/js/picker.js'),Z=await import('/js/sower.js'),Y=await import('/js/keep.js'),N=await import('/js/datanet.js'),R=await import('/js/recycler.js'),store=()=>gm.S.drives[1].items,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),
  step=h=>{gm.S.power=gm.S.core=20;gm.cut=false;gm.S.air=gm.S.bar=1;M.sim(h);},
  // everything there is in crops: 2 for each food and plant food. Planting costs one for 3 plants, and what was opened is in left
  sum=()=>{let a=0;const add=l=>{for(const k in l||{})a+=l[k]*(k==='flour'||k==='jam'||k==='plantfood'?2:D.KEYS.includes(k)?1:0);};for(const o of gm.S.objs){add(o.out);add(o.inv);}add(store());for(const k in gm.S.bits)add({[gm.S.bits[k].k]:1});return a;},
  whole=start=>{const left=W.obj('g9').left.wheat||0;return left>=0&&left<3&&(start+gm.S.st.harvest-sum())*3===gm.S.st.plant+left;},
  keep=l=>{for(let i=0;i<40;i++)step(.05);return Object.entries(l).map(([k,n])=>Y.setKeep(W.obj('g4'),k,n));},seat=()=>{const l=[...gm.S.objs.filter(o=>o.k!=='rtg'),W.item('wtank')];return l.every((a,i)=>l.slice(i+1).every(b=>a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y));};`;
const lp = code => ev(LIB + code);

try {
   await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- one round of everything ----
  await loop(true);
  ok('nothing overlaps, and every machine, port and pipe is connected', await lp(`step(.05);step(.05);const [kx,ky]=RING,t=(x,y)=>(kx+x)+','+(ky+y),c=N.netOf(W.obj('g3'));return [seat(),B.portAt(t(-2,0))?.on,B.portAt(t(2,0))?.on,!!B.portAt(t(0,-3)),N.online(c),gm.S.mlinks.every(l=>N.netOf(l)===c),K.pickerInfo(W.obj('g10')).places,Z.sowerInfo(W.obj('g9')).places,R.recyclerFit(W.obj('g30'))]`), [true, 'g10', 'g9', true, true, true, 10, 10, { units: 1, plants: 10, need: 1 }]);
  // with eight crops and a shelf that shows a price for two, the seed bar is at its widest
  for (const [w, h, phone] of [[1440, 900, false], [1280, 720, false], [1100, 800, false], [1024, 768, false], [900, 700, false], [844, 390, true], [768, 1024, true], [390, 844, true], [360, 640, true]]) {
    await screen(w, h, phone); await zoom(phone ? 1.2 : 1.5); await ev(`gm.touchy=${phone};gm.panned=true;gm.camX=${X0 + 84}-gm.VW/2;gm.camY=${Y0 + 28}-gm.VH/2;U.hud()`); await sleep(150);
    ok(`${w} by ${h}: every button of the bar is on the screen`, await ev(`const l=[...document.querySelectorAll('#bbuild, #bmap, #binv, #seeds button, [data-seed]')].map(b=>b.getBoundingClientRect()).filter(r=>r.width);return [l.length>1,l.filter(r=>r.left<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5).length,document.documentElement.scrollWidth<=innerWidth]`), [true, 0, true]); await shot(`loop-${w}`);
  }
  await screen(1440, 900, false); await zoom(2);
  const GOAL = `{flour:40,jam:6,plantfood:10}`;
  const run = `const s0=sum(),says=keep(${GOAL});let added=0,bad=0;for(let i=0;i<72000;i++){step(.1);if(i%50===0){const w=H.waterIn(W.tanks());if(w<6){H.addWater(W.tanks(),6);added+=6;}}if(i%600===0&&!whole(s0))bad++;}return {says,bad,whole:whole(s0),got:S.st.harvest,plant:S.st.plant,items:full(store()),used:added+12-H.waterIn(W.tanks())-(W.obj('g30')?.pend||0),say:S.keep.map(q=>gm.keepSay.get(q.id).t),left:S.mlinks.map(l=>[full(l.got),l.due||null])}`;
  const home = await lp(run);
  console.log(`     2 hours at home: ${JSON.stringify(home)}`);
  ok('2 hours at home, checked every minute: nothing is lost or doubled', [home.says, home.bad, home.whole], [['', '', ''], 0, true]);
  ok('the crops are sown again and Keep in stock has its flour, jam and plant food', [home.plant > 200, home.items.flour, home.items.jam, home.items.plantfood, home.items.strawberry, home.say, home.left], [true, 40, 6, 10, 8, Array(3).fill('In stock'), Array(2).fill([{}, null])]);
  await loop(false); const dry = await lp(run); console.log(`     without the recycler ${dry.used.toFixed(1)} water instead of ${home.used.toFixed(1)}, for ${dry.got} and ${home.got} harvests`);
  ok('the recycler gives back 40% of the water of the same harvests', [Math.abs(home.got / dry.got - 1) < .02, Math.abs(home.used / home.got / (dry.used / dry.got) - .6) < .01], [true, true]);
  // the same in one go, with enough water in the tank of a farm that is away
  const WET = `Object.defineProperty(S.tankw,'wtank',{get:()=>12,set(){},enumerable:true});`;
  await loop(true); const away = await lp(`${WET}const s0=sum();keep(${GOAL});M.catchUp(7200);return {whole:whole(s0),got:S.st.harvest,items:full(store())}`);
  ok('2 hours away: nothing lost or doubled, the same targets and as much harvested, within 2%', [away.whole, away.items.flour, away.items.jam, away.items.plantfood, Math.abs(away.got / home.got - 1) < .02], [true, 40, 6, 10, true]);
  await loop(true); ok('a save and a load every 10 minutes changes nothing', await lp(`const s0=sum();keep({flour:9,jam:3,plantfood:3});let bad=0;try{for(let n=0;n<8;n++){for(let i=0;i<1200;i++){step(.5);if(H.waterIn(W.tanks())<6)H.addWater(W.tanks(),6);}const a=sum();gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));M.resetActors();gm.started=true;W.relayout();if(sum()!==a||!whole(s0))bad++;}return [bad,gm.S.fixes?.length||0,store().flour,store().jam,store().plantfood];}finally{gm.S=S;M.resetActors();gm.started=true;W.relayout();}`), [0, 0, 9, 3, 3]);

  // ---- every crop ----
  ok('there are nine crops', await ev(`return [...D.KEYS].sort()`), ['apple', 'carrot', 'grapes', 'herbs', 'lettuce', 'potato', 'strawberry', 'tomato', 'wheat']);
  ok('all nine can be sown, composted and stored, and the kitchen takes four', await ev(`const Z=await import('/js/sower.js'),X=await import('/js/machines.js');return [D.KEYS.every(k=>Z.sowValue(k)?.plants===3&&X.XDEF.xcompost.make[k]==='plantfood'&&D.canStore(k)),X.XDEF.xkitchen.make]`), [true, { strawberry: 'jam', grapes: 'juice', tomato: 'sauce', wheat: 'flour' }]);
  for (const crop of ['lettuce', 'potato', 'carrot', 'strawberry', 'herbs', 'tomato', 'grapes', 'wheat']) {
    // beds with a support, and only the soil that suits it
    await farm(HOUSE, [6, 4, 'W'], `for(const k of D.KEYS)S.up[k]=1;S.up.drip=1;S.tech={beds:1,potato:1,hatch:1,picker:1,sower:1,compost:1,kitchen:1};delete S.off.wtank;S.pos.wtank=[${X0 + 4},${Y0 + 4}];delete S.off.p0;S.pos.p0=[${X0 + 60},${Y0 + 2}];W.applyPos();${machine('picker', 10, X0 + 40, Y0 + 28)}${machine('sower', 9, X0 + 64, Y0 + 28, `,pick:'${crop}',inv:{${crop}:4},left:{}`)}S.plots[0].s=1;S.objs.push({id:5,k:'deepbed',big:0,e:0,dust:0,x:${X0 + 84},y:${Y0 + 2},w:24,h:16,plot:{c:null,g:0,m:0,s:1}});S.nid=60;W.relayout();S.st.harvest=S.st.plant=0;gm.paused=true;`);
    ok(`${crop}: sown, watered, grown and picked, twice, by machines alone`, await lp(`Object.defineProperty(S.tankw,'wtank',{get:()=>12,set(){},enumerable:true});let t=0;const s0=4,o=W.obj('g9'),p=W.obj('g10');for(;t<4000&&S.st.harvest<4;t+=.25)step(.25);return [S.st.harvest>=4,Object.keys(full(p.out)),p.out['${crop}']===S.st.harvest,(s0-(o.inv['${crop}']||0))*3===S.st.plant+(o.left['${crop}']||0)]`), [true, [crop], true, true]);
  }

  // ---- farms of older versions. The files are saves of the games of commit 9bc3401 (187) and 6969a8f (206) themselves ----
  for (const v of [187, 206]) {
    const raw = readFileSync(join(import.meta.dirname, 'saves', `v${v}.json`), 'utf8');
    ok(`a farm of version ${v} loads without repairs and keeps every field it had, apart from the plan of Keep in stock, which is made again, and the time of day, which moves to the longer day`, await ev(`const d=JSON.parse(${JSON.stringify(raw)}),g=V.merge(JSON.parse(${JSON.stringify(raw)})),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);for(const l of d.mlinks)delete l.auto;d.t=d.t*D.CYCLE/(d.cyc||720);d.cyc=D.CYCLE;return [g.fixes.length,Object.keys(d).filter(k=>k!=='fixes'&&!same(d[k],JSON.parse(JSON.stringify(g[k]??null))))]`), [0, []]);
    await ev(`localStorage.moonfarm_1=JSON.stringify({...JSON.parse(${JSON.stringify(raw)}),last:Date.now()})`);
    for (const phone of [false, true]) {
      await screen(phone ? 390 : 1440, phone ? 844 : 900, phone); await ev(`gm.started=false;localStorage.moonfarm_1=JSON.stringify({...JSON.parse(${JSON.stringify(raw)}),last:Date.now()})`); await load(); await click('[data-m="play:1"]'); await sleep(150);
      ok(`version ${v}, ${phone ? 'phone' : 'desktop'}: it plays on, meets the targets it had, and the new projects are still to study`, await ev(`const n=S.plots.filter(p=>p.c).length+S.objs.filter(o=>o.plot?.c).length,b={...S.bag};for(let i=0;i<1200;i++){S.power=S.core=20;gm.cut=false;S.air=S.bar=1;M.sim(.1);}U.hud();const has=S.drives[1].items;return [gm.started,n>0,S.keep.map(q=>has[q.k]>=q.n),D.known('picker'),D.known('sower'),D.known('xkitchen'),S.up.wheat||0,JSON.stringify(b)===JSON.stringify(S.bag),document.documentElement.scrollWidth<=innerWidth]`), [true, true, v === 187 ? [true] : [true, true], false, false, false, 0, true, true]);
      await shot(`v${v}-${phone ? 'phone' : 'desktop'}`);
    }
  }
} catch (e) { await crash(e); }
ok('no errors on the page', errors, []);
await finish();
