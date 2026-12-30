// The furnace in the shelter, in headless Chromium: 4 s an item until the base has a furnace of its own or 300 items are done and 16 s after that, an item halfway, power, 8 pieces at most by button, click and drag, and the texts in the windows and the guide
// node tests/shelter-furnace.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, mouse, ok, shot, sleep } = await start();
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
// sh(ore): a shelter with this in its furnace and nothing else at work. secs(done): seconds until it is so, with full batteries all the time
const KIT = `const sh=(fin={},prog=0)=>Object.assign(S.sh,{fin:{...fin},fout:{},prog:{furnace:prog}}),power=()=>{S.t=60;S.power=S.core=20;for(const o of S.objs)if(D.stores(o))o.e=20;gm.cut=gm.lampsOff=false;},
  step=n=>{for(let i=0;i<n;i++){power();M.sim(.05);}},secs=done=>{let n=0;while(!done()&&n<2000){step(1);n++;}return +(n/20).toFixed(1);},near=(a,b)=>Math.abs(a-b)<=.11;`;
const game = code => ev(KIT + code);
const open = more => ev(`${more};S.shfinInv=[];S.shfoutInv=[];S.inv=[];gm.hand=null;U.panel(null);gm.st='pod';gm.xmId=null;gm.curM='furnace';U.panel('machine');U.hud()`);
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  // a farm at its start: landed, with the shelter beside the lander and no base yet. Paused, so only the test makes time pass
  await ev(`run(10,()=>S.landed);S.stepped=1;S.mi=99;S.cargo={};S.bag={shelter:1};gm.paused=true;I.startPlace('shelter');I.endMove(true);run(20,()=>M.pod());
    if(!M.pod()){S.bag={};S.objs.push({id:900,k:'shelter',big:0,x:240,y:260,w:40,h:30,e:20,dust:0});S.nid=901;}W.relayout();M.P.path=[];M.P.queue=[];M.P.cur=null;M.P.in='pod'`);
  ok('a shelter and no furnace in the base', await ev(`return [!!M.pod(),D.up('furnace'),D.podQuick(),D.podFurnT()]`), [true, 0, true, 4]);

  // ---- time and power ----
  ok('4 s an item, for everything it smelts', await game(`return ['iron','copper','silicon','qsand'].map(k=>{sh({[k]:1});return near(secs(()=>S.sh.fout[D.MACH.furnace.make[k]]===1),4);})`), [true, true, true, true]);
  ok('it still uses 1.5 kW, so a quarter of the energy for an item', await game(`const F=await import('/js/flows.js'),D0=()=>gm.podNet?gm.B.use*60:gm.draws.furnace*60;sh({iron:2});step(1);return [+D0().toFixed(6),D.MACH.furnace.kw]`), [1.5, 1.5]);
  ok('a full load of 8 takes 32 s', await game(`sh({iron:8});return near(secs(()=>S.sh.fout.ironbar===8),32.3)||S.sh`), true);
  ok('a furnace in the base ends it: 16 s', await game(`S.up.furnace=1;delete S.off.furnace;sh({iron:1});return [D.podQuick(),near(secs(()=>S.sh.fout.ironbar===1),16)]`), [false, true]);
  ok('the furnace of the base itself takes 16 s, also while nothing else changed', await game(`sh();S.fin={iron:1};S.fout={};S.prog={};let n=0;const on=()=>{power();gm.pace=1;M.machines(.05);};while(!S.fout.ironbar&&n<999){on();n++;}S.fin={};S.fout={};return near(n/20,16)`), true);
  ok('a loose furnace or a gas furnace ends it too, other machines do not', await game(`S.up.furnace=0;delete S.sh.fast;const with1=k=>{S.objs.push({id:950,k,x:0,y:0,w:16,h:16});const r=D.podFurnT();S.objs.pop();return r;};return ['xfurnace','xgasfurnace','xgrinder','solar'].map(with1).concat(D.podFurnT())`), [16, 16, 4, 4, 4]);
  ok('an item halfway goes on at the new speed, and nothing is lost', await game(`sh({iron:3});step(40);const half=S.sh.prog.furnace;S.up.furnace=1;const kept=S.sh.prog.furnace===half,slow=secs(()=>S.sh.fout.ironbar===1);step(160);const p=S.sh.prog.furnace;S.up.furnace=0;const after=secs(()=>S.sh.fout.ironbar===2);
    return [Math.abs(half-.5)<1e-6,kept,near(slow,8),Math.abs(p-.5)<.01,near(after,8),S.sh.fin.iron,S.sh.fout.ironbar]`), [true, true, true, true, true, 1, 2]);
  ok('the starter speed ends after 300 items, also without a furnace in the base, and stays away', await game(`sh({iron:4});S.sh.fast=298;const t=[1,2,3].map(n=>secs(()=>S.sh.fout.ironbar===n)),n=S.sh.fast,off=!D.podQuick();S.up.furnace=1;const with1=D.podQuick();S.up.furnace=0;return [near(t[0],4),near(t[1],4),near(t[2],16),n,S.sh.fast,off,with1,D.podQuick()]`), [true, true, true, 300, 300, true, false, false]);
  ok('the items are counted, from the first one', await game(`delete S.sh.fast;sh({iron:3});step(170);return S.sh.fast`), 2);
  ok('a furnace that is still being placed does not end it, one that stands there does, also after it is picked up', await game(`delete S.sh.fast;sh();gm.arr=true;S.up.furnace=1;step(1);S.up.furnace=0;gm.arr=false;step(1);const a=D.podQuick();S.up.furnace=1;step(1);S.up.furnace=0;step(1);const b=D.podQuick();
    delete S.sh.fast;S.objs.push({id:950,k:'xfurnace',x:0,y:0,w:16,h:16,inv:{},out:{},prog:0});step(1);S.objs.pop();step(1);return [a,b,D.podQuick()]`), [true, false, false]);
  ok('the count goes through saving, and a farm without it or with nonsense starts at none', await ev(`const file=v=>{const d=JSON.parse(JSON.stringify(S));if(v===undefined)delete d.sh.fast;else d.sh.fast=v;return V.merge(d);},was=S.sh,quick=s=>{gm.S.sh=s.sh;const r=D.podQuick();gm.S.sh=was;return r;};return [120,300,undefined,null,'x',-5].map(v=>{const s=file(v);return [s.v,s.sh.fast??0,quick(s)];})`), [[7, 120, true], [7, 300, false], [7, 0, true], [7, 0, true], [7, 0, true], [7, 0, true]]);
  await ev(`delete S.sh.fast`);
  ok('it goes through saving, with the same format', await game(`sh({iron:2},.5);const s=V.merge(JSON.parse(JSON.stringify(S)));return [s.v,s.sh.fin,s.sh.prog.furnace,Object.keys(s.sh).sort().join()===Object.keys(V.fresh().sh).sort().join()||Object.keys(s.sh)]`), [7, { iron: 2 }, .5, true]);

  // ---- 8 pieces at most ----
  const kit = `S.up={...S.up,pack:0,pack2:0,furnace:0};S.worn={pack2:1};S.sh.fout={};S.sh.prog={};S.sh.mat={};`;
  const input = () => ev(`return [S.sh.fin.iron||0,(S.bag.iron||0),S.sh.mat.iron||0]`);
  await open(kit + `S.sh.fin={};S.bag={iron:20}`); await click('#machine [data-x="feed"]');
  ok('Add all puts in 8, also with the largest backpack', await input(), [8, 12, 0]);
  ok('and then there is nothing more to add', await ev(`return [!!document.querySelector('#machine [data-x="feed"]'),D.fitN('iron','shfurn'),D.fitN('copper','shfurn')]`), [false, 0, 0]);
  await click(inBox('bag', 'Iron ore'), { modifiers: 8 }); ok('Shift-click adds no more', await input(), [8, 12, 0]);
  await ev(`gm.hand=null;U.hud()`);
  await drag(inBox('bag', 'Iron ore'), inBox('shfurn', 'Iron ore')); ok('nor does dragging', await input(), [8, 12, 0]);
  await open(kit + `S.sh.fin={iron:5};S.bag={iron:8}`); await drag(inBox('bag', 'Iron ore'), inBox('shfurn', 'Iron ore'));
  ok('dragging onto 5 adds 3', await input(), [8, 5, 0]);
  await open(kit + `S.sh.fin={};S.bag={iron:8}`); await drag(inBox('bag', 'Iron ore'), '[data-cell="shfurn,0,0"]'); ok('dragging a stack of 8 into the empty slot works', await input(), [8, 0, 0]);
  await open(kit + `S.up.furnace=1;S.sh.fin={};S.bag={iron:20}`); await click('#machine [data-x="feed"]'); ok('the limit stays with a furnace in the base', await input(), [8, 12, 0]);
  ok('more from an older farm stays, and is smelted', await game(`S.up.furnace=0;sh({iron:11});S.shfinInv=[];U.hud();secs(()=>S.sh.fout.ironbar===11);return [S.sh.fin.iron,S.sh.fout.ironbar]`), [0, 11]);
  ok('the furnace of the base and a loose one have no such limit', await ev(`S.fin={};return D.fitN('iron','furn')`), 64);

  // ---- what the player reads ----
  await open(kit + `S.sh.fin={iron:3};S.bag={iron:2}`); await shot('quick');
  const LINE = /Starter speed: 4× faster for now, until your base has its own furnace\./;
  ok('the window says so while it lasts', [LINE.test(await text('#machine')), /up to 8/i.test(await text('#minv'))], [true, true]);
  const tip = () => ev(`return U.statsOf('g'+M.pod().id).rows.find(r=>r[0]==='Starter speed')||null`), pod = () => ev(`U.panel(null);U.panel('pod');U.hud();return document.querySelector('#podinfo').innerText.includes('4× faster')`);
  ok('the menu and the card of the shelter too', [await pod(), await tip()], [true, ['Starter speed', '4× faster for now, until your base has its own furnace']]); await shot('menu');
  const cost = () => ev(`U.panel(null);gm.st='pod';gm.selR='cable';U.panel('craft');U.hud();return document.querySelector('#craft').innerText.replace(/\\s+/g,' ').match(/furnace [\\d.]+ min/i)?.[0].toLowerCase()`);
  ok('the printer in the shelter counts with it', await cost(), 'furnace 4 min');
  await open(`S.up.furnace=1`); ok('and all of it goes away with a furnace in the base', [LINE.test(await text('#machine')), await pod(), await tip(), await cost()], [false, false, null, 'furnace 16 min']);
  ok('the missions and the guide give the time of the shelter', await ev(`const g=await import('/js/guide.js');return [...['Smelt them','Smelt it'].map(t=>g.MI.find(m=>m[1]===t)[2].includes('takes 4 min')),/At the start it takes 4 min for each/.test(g.LES.find(l=>l[0]==='shelter')[4]),g.LES.find(l=>l[0]==='furnace')[4].includes('16 min each')]`), [true, true, true, true]);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
