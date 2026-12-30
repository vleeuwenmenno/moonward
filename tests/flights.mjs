// Flights of the rocket as something that is saved, in headless Chromium: the arrival time live, in a hidden tab, over saving, loading and 8 hours away; paid once; farms from before flights were saved; a moved pad; a clock that jumps.
// node tests/flights.mjs [screenshot folder]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, sleep, url } = await start();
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
// a farm with a pad and a rocket on it. The Dev window, sound and the drawing play no part, so gm.paused keeps the page itself from adding time
const pad = (more = '') => farm(ROOMS, WALL, `gm.paused=true;delete S.flight;delete S.sponsored;delete S.reserve;Object.assign(S,{hold:{},holdInv:[],pad:0,go:0,flying:0,buy:null,ship:0,crate:0,cr:100,rocket:'pad'});S.up.pad=1;S.up.tank=0;S.up.brush=1;S.pos.pad=[232,456];gm.RK={s:'idle',t:0};W.applyPos();W.relayout();Object.assign(M.P,{x:260,y:520,suit:4});${more}`);
const KIT = `const F=await import('/js/flights.js'),now=()=>[S.cr,S.pad,S.flying,S.go,gm.RK.s,!!S.flight],left=()=>+(M.rocketBack()??-1).toFixed(2);`;
const fl = code => ev(KIT + code);
const LOAD = `S.hold={lettuce:5};S.pad=30;S.go=1;`;
// opens a farm from the save slot the way a player does, as if it was closed so many seconds ago
const open = async ago => openRaw(await ev(`return JSON.parse(JSON.stringify(S))`), ago);
const openRaw = async (s, ago) => { await ev(`gm.slot=0;gm.started=false`); await cdp('Page.navigate', { url: 'about:blank' }); await sleep(50); await cdp('Page.navigate', { url: url + 'icon.svg' }); await sleep(100);
  await cdp('Runtime.evaluate', { expression: `localStorage.setItem('moonfarm_1',${JSON.stringify(JSON.stringify(s))}.replace(/"last":\\d+/,'"last":'+(Date.now()-${ago * 1000})))` });
  await load(); await ev(`document.querySelector('[data-m="play:1"]').click();gm.paused=true`); };
try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- live ----
  await pad(LOAD); ok('goods leave the hold at launch, with an arrival time', await fl(`run(1.7);return [...now(),S.ship,left()]`), [100, 0, 30, 0, 'up', true, 1, 17.1]);
  ok('up, out of sight, down, in the times it always took', await fl(`const l=[[gm.RK.s,0]];for(let t=.05;S.flight&&t<60;t+=.05){M.update(.05);if(gm.RK.s!==l.at(-1)[0])l.push([gm.RK.s,Math.round(t*2)/2]);}return l`), [['up', 0], ['away', 4], ['down', 13], ['idle', 17]]);
  ok('and it pays once', await fl(`const a=now();run(60);return [a,now()]`), Array(2).fill([130, 0, 0, 0, 'idle', false]));
  await pad(`S.cr=200;M.buy('tank')`); ok('an order comes with it', await fl(`run(2);const a=[S.up.tank,S.buy,!!S.flight];run(17.4);return [a,S.up.tank,S.buy,!!S.flight,S.cr]`), [[0, 'tank', true], 1, null, false, 110]);

  // ---- time away ----
  await pad(LOAD); ok('away for less than the flight: it is still in the air, and nothing is paid', await fl(`run(1.7);M.catchUp(10);return [...now(),left()]`), [100, 0, 30, 0, 'away', true, 7.1]);
  ok('the rest of the time live, and paid once', await fl(`run(7);const a=S.cr;run(.4);const b=S.cr;run(30);M.catchUp(100);return [a,b,S.cr]`), [100, 130, 130]);
  await pad(LOAD); ok('many short moments away add up to exactly their own time', await fl(`run(1.7);const t=S.t;for(let i=0;i<7;i++)M.catchUp(2.3);const a=[+(S.t-t).toFixed(3),!!S.flight,S.cr];M.catchUp(2.3);return [a,!!S.flight,S.cr]`), [[16.1, true, 100], false, 130]);
  await pad(LOAD); ok('a launch that was pressed just before goes on too', await fl(`M.catchUp(10);const a=now();M.catchUp(10);return [a,now()]`), [[100, 0, 30, 0, 'away', true], [130, 0, 0, 0, 'idle', false]]);
  await pad(`S.cr=200;M.buy('tank')`); ok('8 hours: the order is told once, and there once', await fl(`const l=M.catchUp(28800),m=M.catchUp(28800);return [l.filter(t=>/order arrived: Bigger water tanks/.test(t)).length,m.filter(t=>/order/.test(t)).length,S.up.tank,S.buy]`), [1, 0, 1, null]);
  for (const brush of [0, 1]) { const dusty = `S.up.brush=${brush};S.objs.push({id:9,k:'solar',x:500,y:500,w:25,h:16,dust:0});${LOAD}run(1.7);`; const got = []; for (const how of ['run(18)', 'M.catchUp(18)']) { await pad(); got.push(await fl(`${dusty}const d=S.objs[0].dust;${how};return +(S.objs[0].dust-d).toFixed(2)`)); } ok(`landing blows as much dust live as away${brush ? ', none with the brush' : ''}`, got[0], got[1]); }

  // ---- a hidden tab, with the real events and the real clock ----
  await pad(LOAD); await fl(`run(1.7)`);
  const hide = on => ev(`Object.defineProperty(document,'hidden',{value:${on},configurable:true});gm.paused=${on};document.dispatchEvent(new Event('visibilitychange'));gm.paused=true;return [S.t,Date.now()/1000]`);
  let real = 0, played = 0; const start = await ev(`return S.t`);
  for (let i = 0; i < 2; i++) { const a = await hide(true); await sleep(2300); const b = await hide(false); real += b[1] - a[1]; played += b[0] - a[0]; }
  ok('hiding the tab twice does not shorten the flight', await fl(`return [Math.abs(${played}-${real})<.1,Math.abs(left()-(17.15-(S.t-${start})))<.1,S.flying,S.cr]`), [true, true, 30, 100]);

  // ---- saving, loading and closing ----
  const mid = `${LOAD}run(3.7);`; // two seconds in the air
  await pad(); await fl(mid); await open(5); ok('closed for 5 seconds: it is still on its way', await fl(`const l=left();return [l>8&&l<=10.3,now(),S.v]`), [true, [100, 0, 30, 0, 'away', true], 7]);
  ok('and lands with the money once', await fl(`run(12);const a=now();run(20);return [a,now()]`), Array(2).fill([130, 0, 0, 0, 'idle', false]));
  await pad(); await fl(mid); await open(28800); ok('closed for 8 hours: paid', await fl(`return now()`), [130, 0, 0, 0, 'idle', false]);
  await open(28800); ok('and opened again: not again', await fl(`return now()`), [130, 0, 0, 0, 'idle', false]);
  await pad(); await fl(mid); ok('an exact copy of a save lands at the same moment', await fl(`const s=V.merge(JSON.parse(JSON.stringify(S)));return [s.flight,s.sponsored,s.t===S.t]`), await fl(`return [S.flight,1,true]`));

  // ---- the pad ----
  await pad(); await fl(mid); ok('the pad stays where it is while the rocket is away', await fl(`I.startMove('pad');const no=!gm.arr;U.deconstruct('pad');return [no,S.up.pad,!!S.flight,/rocket/.test(I.padBusy())]`), [true, 1, true, true]);
  ok('and moved after it: nothing is paid again', await fl(`run(20);const a=S.cr;I.startMove('pad');I.dragItem(W.PADZ.x+80,W.PADZ.y);gm.arrD.ok=I.valid('pad');I.endMove(true);const at=S.pos.pad[0];run(30);M.catchUp(60);return [a,at!==232,S.cr]`), [130, true, 130]);

  // ---- farms from before flights were saved ----
  const old = more => ({ ...JSON.parse(readFileSync(join(import.meta.dirname, 'saves', 'v276.json'), 'utf8')), rocket: 'pad', cr: 100, ...more });
  const o = old({}); o.up = { ...o.up, pad: 1, tank: 0 };
  const from = async (more, ago) => openRaw({ ...o, ...more }, ago);
  await from({ flying: 40 }, 5); ok('goods in the air: they keep today\'s time', await fl(`const l=left();return [l>9&&l<=12.3,S.flying,S.cr,S.sponsored??0]`), [true, 40, 100, 0]);
  ok('and are paid once', await fl(`run(13);const a=S.cr;run(30);return [a,S.cr,S.flying]`), [140, 140, 0]);
  await from({ flying: 40 }, 28800); ok('after 8 hours they are there', await fl(`return [S.cr,S.flying,!!S.flight]`), [140, 0, false]);
  await from({ buy: 'tank' }, 5); ok('an order in the air', await fl(`const a=[S.up.tank,left()>9];run(13);return [a,S.up.tank,S.buy]`), [[0, true], 1, null]);
  await from({ buy: 'tank', go: 1, pad: 25, hold: { lettuce: 1 } }, 28800); ok('an order that was about to leave, with goods', await fl(`return [S.up.tank,S.buy,S.cr,S.pad]`), [1, null, 125, 0]);
  await from({}, 5); ok('and a rocket that stood still stays there', await fl(`return [!!S.flight,gm.RK.s,S.cr]`), [false, 'idle', 100]);

  // ---- odd saves and clocks ----
  await pad(); await fl(mid); ok('a damaged flight is put right', await fl(`const t=(f,m={})=>{const s=V.merge({...JSON.parse(JSON.stringify(S)),flight:f,...m});return s.flight?[+(s.flight.at-s.t).toFixed(1),s.flight.for,s.flight.service]:null;};
    return [t(7),t({at:1e12,for:17.2,service:'standard'}),t({at:-5,for:17.2,service:'x'}),t({at:S.t,for:1e9}),t(S.flight,{flying:0})]`), [[17.2, 17.2, 'sponsored'], [17.2, 17.2, 'standard'], [0, 17.2, 'standard'], [17.2, 17.2, 'sponsored'], null]);
  ok('and so is an odd number of sponsored flights', await fl(`return [9,-1,'2',1.5,2].map(n=>V.merge({...JSON.parse(JSON.stringify(S)),sponsored:n}).sponsored??0)`), [3, 0, 0, 0, 2]);
  ok('a new length of the day does not touch the flight', await fl(`const s=V.merge({...JSON.parse(JSON.stringify(S)),cyc:720});return [Math.round(s.t/S.t),+(s.flight.at-s.t).toFixed(2)===left()]`), [2, true]);
  ok('nor does another time of day from the Dev window', await fl(`const a=left();F.setClock(S.t+5000);const b=left();F.setClock(10);return [a===b,left()===a]`), [true, true]);
  ok('three flights are counted as sponsored, and no more', await fl(`delete S.flight;S.flying=0;delete S.sponsored;const l=[];for(let i=0;i<5;i++){S.pad=5;S.go=1;M.catchUp(5);l.push(S.sponsored);M.catchUp(100);}return [l,S.cr]`), [[1, 2, 3, 3, 3], 125]);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
