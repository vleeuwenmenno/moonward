// Recipes pinned at a 3D printer, in headless Chromium: the button, the list of what is still to be gathered, what counts as already there, prints that take a pin off, damaged saves, and that the list stays small on a phone.
// node tests/pins.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, shot, sleep, tap } = await start({ modules: { N: 'pins' } });
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };

const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'S'];
// a base with its own 3D printer and nothing in store. gm.paused keeps the page itself from adding time
const base = (more = '') => farm(ROOMS, WALL, `gm.paused=true;gm.touchy=false;S.pins=[];delete S.pinx;S.mat={};S.sh.mat={};S.fin={};S.fout={};S.up.printer=1;delete S.off.print;S.pos.print=[${X0 + 20},${Y0 + 12}];W.applyPos();W.relayout();Object.assign(M.P,{x:${X0 + 28},y:${Y0 + 36}});${more}`);
const bill = (pins, more = '') => base(`S.pins=${JSON.stringify(pins)};${more}`).then(() => ev(`const b=N.bill();return [b.raw,b.parts,b.ready]`));
const text = q => ev(`return document.querySelector(${JSON.stringify(q)})?.textContent??null`), box = q => ev(`const r=document.querySelector(${JSON.stringify(q)}).getBoundingClientRect();return [r.width,r.height]`);
const S2 = { id: 'solar', n: 1 }, C = { id: 'cable', n: 1 };
try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // ---- pinning at the printer ----
  await base(`gm.selR='solar';U.panel('craft')`); ok('nothing pinned: no list', await ev(`U.panel(null);const r=document.querySelector('#pins').className;U.panel('craft');return r`), '');
  await click('#cdet .pinb'); ok('Pin puts the chosen recipe on the list', await ev(`return [S.pins,document.querySelector('#cdet .pinb').textContent,document.querySelector('#cdet .pinb').getAttribute('aria-pressed')]`), [[S2], 'Pinned', 'true']);
  await click('#clist [data-x="pick:cable"]'); await click('#cdet .pinb'); await shot('pins-printer');
  ok('a second one goes on the same list, and both are marked in the printer', await ev(`return [S.pins.map(p=>p.id),[...document.querySelectorAll('#clist .rec')].filter(r=>r.querySelectorAll('img').length>1).map(r=>r.dataset.x).sort()]`), [['solar', 'cable'], ['pick:cable', 'pick:solar']]);
  await ev(`U.panel(null)`); ok('the list adds them up: 3 iron and 3 silicon', await ev(`return N.bill().raw`), { iron: 3, silicon: 3 });
  await shot('pins-desktop'); ok('on a computer it is open', [/^Still to gather−3 Iron ore3 Silicon/i.test(await text('#pins')), await ev(`return document.querySelector('#pins').className`)], [true, 'on']);
  await click('[data-x="pinup:solar"]'); await click('[data-x="pinup:solar"]'); ok('+ asks for more of one', await ev(`return [S.pins[0].n,N.bill().raw]`), [3, { iron: 7, silicon: 9 }]);
  await click('[data-x="pindown:solar"]'); await click('[data-x="pindown:cable"]'); ok('− takes one away, and the last one unpins it', await ev(`return S.pins`), [{ id: 'solar', n: 2 }]);
  await click('#pins .gmin'); await shot('pins-desktop-line'); ok('the minus makes it one line', [(await box('#pins'))[1] < 50, await text('#pins')], [true, '46▾']);
  await ev(`U.panel('craft')`); await click('#clist [data-x="pick:solar"]'); await click('#cdet .pinb'); ok('the same button unpins', await ev(`U.panel(null);return [S.pins,document.querySelector('#pins').className]`), [[], '']);
  await base(); ok('not more than 8', await ev(`for(const r of D.RECIPES.slice(0,12))N.pinCmd('pin',r[0]);return [S.pins.length,gm.sayTx]`), [8, 'You can pin 8 recipes']);
  ok('something you can have one of has no +', await ev(`const id=D.RECIPES.find(r=>D.single(r[0])&&D.lvl(r[0])<r[3].length)[0];S.pins=[{id,n:1}];U.hud();N.pinCmd('pinup',id);return [S.pins[0].n,document.querySelector('[data-x="pinup:'+id+'"]').disabled]`), [1, true]);

  // ---- what counts ----
  ok('parts and ore you own count, wherever they are', await bill([{ id: 'solar', n: 4 }], `S.bag={iron:1,ironbar:1};S.mat={wafer:2};S.fin={iron:1};S.fout={ironbar:1};S.sh.mat={silicon:1};S.objs=[{id:1,k:'chest',big:0,x:${X0 + 70},y:${Y0 + 12},w:12,h:10,items:{iron:2,silicon:3}}];W.relayout()`), [{ iron: 2, silicon: 6 }, { ironbar: 6, wafer: 10 }, []]);
  ok('the same ore is not counted for two recipes', (await bill([S2, { id: 'cable', n: 2 }], `S.bag={ironbar:3}`))[0], { iron: 1, silicon: 3 });
  ok('powder is half way', (await bill([{ id: 'sci4', n: 2 }], `S.bag={tipow:1,upow:1,strawberry:1}`))[0], { strawberry: 3, uranium: 3, titanium: 1 });
  ok('a part that is printed itself is taken apart', (await bill([{ id: 'disk4', n: 1 }], `S.bag={disk1:1}`))[0], { silicon: 8, copper: 4, titanium: 2 });
  ok('every recipe ends at things you mine or grow', await ev(`const l=[];for(const r of D.RECIPES){S.pins=[{id:r[0],n:1}];S.bag={};S.mat={};for(const k in N.bill().raw)if(!D.ORES.includes(k)&&!D.KEYS.includes(k)&&k!=='ice'&&!l.includes(k))l.push(k);}return l`), []);
  ok('all ore there: it says what to make', [await bill([S2], `S.bag={iron:2,silicon:3}`), await text('#pins .ghead')], [[{}, { ironbar: 2, wafer: 3 }, []], 'Parts to make−']);
  ok('all parts there: ready', [await bill([S2, C], `S.bag={ironbar:2,wafer:3}`), await text('.pinr.ok')], [[{ iron: 1 }, { ironbar: 1 }, ['solar']], 'Solar panelReady to print✕1+']);

  ok('ore comes before crops', await ev(`S.pins=[{id:'sci4',n:1},{id:'cable',n:1}];S.bag={};S.mat={};return Object.keys(N.bill().raw)`), ['iron', 'titanium', 'uranium', 'strawberry']);

  // ---- printing ----
  await base(`S.pins=[{id:'cable',n:2}];S.mat={ironbar:3};gm.selR='cable';U.panel('craft')`); ok('what is being printed is not asked for again', await ev(`M.craft("cable",1);return [S.job?.id,S.pins[0].n,N.bill().raw,S.mat.ironbar]`), ['cable', 2, {}, 2]);
  ok('a finished print takes one off', await ev(`S.power=20;run(20,()=>!S.job);return [S.out.cable>0,S.pins]`), [true, [C]]);
  ok('a cancelled one stays on the list', await ev(`M.craft("cable",1);const a=!!S.job;U.doX('pstop');return [a,S.job,S.pins]`), [true, null, [C]]);
  ok('the last one takes the recipe off, also while you are away', await ev(`M.craft("cable",1);S.power=20;M.catchUp(60);return [S.job,S.pins]`), [null, []]);
  await base(`S.pins=[{id:'cable',n:2}];S.objs=[{id:1,k:'xprinter',big:0,x:${X0 + 70},y:${Y0 + 12},w:16,h:14,inv:{},out:{},recipe:'cable',job:{id:'cable',n:1,done:0,t:1}}];W.relayout();gm.LINK.add('g1')`);
  ok('an extra printer counts as well', await ev(`const X=await import('/js/machines.js');X.tickXMachines(2);return [S.objs[0].out.cable>0,S.pins]`), [true, [C]]);
  await ev(`gm.xmId=1;gm.curM=null;U.panel('machine');U.hud()`); await shot('pins-xprinter'); ok('and has the button too', await ev(`return document.querySelector('#mstat .pinb')?.textContent`), 'Pinned');

  // ---- saves ----
  await base(`S.pins=[{id:'solar',n:3}];S.pinx=0`); ok('a save keeps the list', await ev(`const m=V.merge(JSON.parse(JSON.stringify(S)));return [m.pins,m.pinx,m.v]`), [[{ id: 'solar', n: 3 }], 0, 7]);
  ok('an older save has none, and a damaged list is cleaned', await ev(`const m=p=>{const s=JSON.parse(JSON.stringify(S));delete s.pins;delete s.pinx;return V.merge(Object.assign(s,p));};return [m({}).pins,m({pins:'x',pinx:5}).pinx??null,m({pins:[null,4,{id:'nope',n:1},{id:'solar',n:-1},{id:'cable',n:1.5},{id:'cable',n:500},{id:'cable',n:2},{id:'constructor',n:1}]}).pins]`), [[], null, [{ id: 'cable', n: 99 }]]);

  // ---- where it stands ----
  const many = `S.pins=[{id:'sci4',n:2},{id:'solar',n:2},{id:'disk4',n:1},{id:'cable',n:1},{id:'door',n:1},{id:'wtank',n:1}]`;
  await base(`S.gh=0;S.mi=5;${many}`); ok('it stands under the mission', await ev(`const a=document.querySelector('#guide').getBoundingClientRect(),b=document.querySelector('#pins').getBoundingClientRect();return [a.height>0,b.top>=a.bottom]`), [true, true]); await shot('pins-mission');
  ok('and goes away on the map', await ev(`U.panel('map');U.hud();const r=document.querySelector('#pins').className;U.panel(null);return r`), '');
  for (const [w, h] of [[390, 844], [320, 568], [844, 390]]) {
    await screen(w, h, true); await base(`S.gh=0;S.mi=5;gm.touchy=true;${many}`); await sleep(100); await shot(`pins-phone-${w}`);
    ok(`${w}×${h}: one small line until you open it`, await ev(`const b=document.querySelector('#pins').getBoundingClientRect();return [b.height<50,b.right<=innerWidth,document.querySelector('#pins').scrollWidth<=document.querySelector('#pins').clientWidth+1,(b.width*b.height)/(innerWidth*innerHeight)<.07]`), [true, true, true, true]);
    await tap('#pins .gline'); await sleep(100); await shot(`pins-phone-${w}-open`);
    ok(`${w}×${h}: open it stays above the bar and leaves room to play`, await ev(`const b=document.querySelector('#pins').getBoundingClientRect(),d=document.querySelector('#bar').getBoundingClientRect();return [b.height<=innerHeight*.43,b.bottom<d.top,Math.min(...[...document.querySelectorAll('#pins .pinr button')].map(x=>x.offsetHeight))>=40]`), [true, true, true]);
    ok(`${w}×${h}: away while a window is open or you place something`, await ev(`const c=()=>document.querySelector('#pins').className,r=[];U.panel('inv');U.hud();r.push(c());U.panel(null);gm.wire={a:null};U.hud();r.push(c());gm.wire=null;U.hud();r.push(c());return r`), ['', '', 'on']);
    await tap('#pins .gmin'); ok(`${w}×${h}: small again`, (await box('#pins'))[1] < 50);
  }
  await screen(390, 844, true); await base(`gm.touchy=true;gm.selR='solar';U.panel('craft')`); await sleep(100); await tap('#cdet .pinb'); await shot('pins-phone-printer'); ok('phone: the button at the printer works', await ev(`return S.pins`), [S2]);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
