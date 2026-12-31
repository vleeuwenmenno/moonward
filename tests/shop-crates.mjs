// Supply crates from the shop, in headless Chromium: which ones there are, what they cost, that they can be ordered again, where they land, live and away, and the way a player orders and empties one.
// node tests/shop-crates.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, shot, sleep, tap } = await start();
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
const KIT = `const crate=()=>S.salv.map(c=>c.items),order=id=>{const cr=S.cr;M.buy(id);const paid=cr-S.cr;run(120,()=>!S.buy);return paid;},rows=()=>{U.panel(null);U.panel('shop');U.hud();return [...document.querySelectorAll('#shop [data-buy]')].map(b=>b.dataset.buy);};`;
const sc = code => ev(KIT + code);
const RICH = 'S.cr=5000;S.tech.press=S.tech.centrifuge=1;';
try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- which ones there are ----
  await pad('S.cr=5000;'); ok('at first only the metal crate is for sale', await sc(`return rows().filter(i=>/^c(metal|titan|fuel)$/.test(i))`), ['cmetal']);
  ok('and the others cannot be ordered in another way', await sc(`M.buy('ctitan');M.buy('cfuel');return [S.cr,S.buy]`), [5000, null]);
  ok('Press brings the titanium crate and Centrifuge the fuel crate', await sc(`S.tech.press=1;const a=rows().slice();S.tech.centrifuge=1;return [a.includes('ctitan'),a.includes('cfuel'),rows().includes('cfuel')]`), [true, false, true]);
  ok('every other line of the shop is still there', await sc(`return D.SHOP.filter(i=>i.length>1&&!i[4]).every(i=>rows().includes(i[0]))`));

  // ---- buying and landing ----
  for (const [id, cost, items] of [['cmetal', 150, { ironbar: 16, copperbar: 16 }], ['ctitan', 400, { talloy: 8 }], ['cfuel', 600, { pellet: 2 }]]) {
    await pad(RICH); ok(`${id}: ${cost} coins, and it lands with what it says`, await sc(`return [order('${id}'),crate(),S.crate,S.up.${id}??null]`), [cost, [items], 0, null]);
  }
  await pad(RICH); ok('again and again, into the same crate', await sc(`order('cmetal');order('cmetal');order('ctitan');return [crate(),S.cr]`), [[{ ironbar: 32, copperbar: 32, talloy: 8 }], 4300]);
  await pad('S.cr=149;'); ok('one coin short: nothing happens', await sc(`M.buy('cmetal');return [S.cr,S.buy,S.go]`), [149, null, 0]);
  await pad(RICH); ok('it stands outside at the pad, within reach and clear of the ladder and the button', await sc(`order('ctitan');const c=S.salv[0],p=W.PADZ,l=M.path(M.P.x,M.P.y,c),e=l.at(-1)||[M.P.x,M.P.y];return [c.x>=p.x-20&&c.x<p.x+p.w&&c.y>=p.y-20&&c.y<p.y+p.h+20,W.solids().some(r=>r.x<c.x+c.w&&c.x<r.x+r.w&&r.y<c.y+c.h&&c.y<r.y+r.h),Math.hypot(e[0]-c.x-7,e[1]-c.y-5)<30]`), [true, false, true]);
  await pad(RICH + `S.crate='boots';W.relayout();`); ok('it does not stand on the crate with gear, and does not touch it', await sc(`order('cmetal');const c=S.salv[0],r=W.CRATE;return [r.x<c.x+c.w&&c.x<r.x+r.w&&r.y<c.y+c.h&&c.y<r.y+r.h,S.crate]`), [false, 'boots']);
  await pad(RICH); ok('away for 8 hours: it arrives once', await sc(`M.buy('cfuel');const l=M.catchUp(28800);return [crate(),S.buy,l.some(t=>/Your order arrived: Fuel crate/.test(t))]`), [[{ pellet: 2 }], null, true]);
  await pad(RICH); ok('an order in the air survives a save, and so does the crate', await sc(`M.buy('ctitan');run(6);const m=V.merge(JSON.parse(JSON.stringify(S)));const a=[m.buy,!!m.flight];run(60);const n=V.merge(JSON.parse(JSON.stringify(S)));return [a,n.salv.map(c=>c.items),n.v]`), [['ctitan', true], [{ talloy: 8 }], 7]);
  await pad(RICH + 'S.sponsored=3;S.pad=100;S.hold={lettuce:9};'); ok('along with goods it costs its own price and the fuel comes out of the goods', await sc(`const p=order('cmetal');return [p,S.cr]`), [150, 4930]);

  // ---- words ----
  ok('the Field Guide has the price, what is in it and the project', await ev(`const F=await import('/js/field-guide.js');U.panel('help');F.guideCmd('open:how:Earning coins');const t=document.querySelector('#helppage').textContent;return [/Metal crate150 coins each time, for 16 iron plates and 16 copper ingots/.test(t),/Titanium crate400 coins each time, for 8 titanium alloy. After Press/.test(t),/Fuel crate600 coins each time, for 2 fuel pellets. After Centrifuge/.test(t)]`), [true, true, true]);

  // ---- the way a player does it ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await pad(RICH + `gm.touchy=${finger};`); await sc(`rows()`); await ev(`document.querySelector('[data-buy="ctitan"]').scrollIntoView({block:'center'})`); await sleep(100); await shot(`shop-crates-${who}`);
    await hit('[data-buy="ctitan"]'); ok(`${who}: the button orders it`, await ev(`return [S.buy,S.cr]`), ['ctitan', 4600]);
    await ev(`run(60,()=>!S.buy);U.panel(null);gm.panned=true;gm.camX=W.PADZ.x+40-gm.VW/2;gm.camY=W.PADZ.y+20-gm.VH/2;U.hud()`); await sleep(150); await shot(`shop-crate-landed-${who}`);
    ok(`${who}: pressing the crate on the ground picks the crate and not the pad`, await ev(`const c=S.salv[0],I=await import('/js/input.js');return I.pick(c.x+7,c.y+5).k`), 'salv');
    await ev(`const c=S.salv[0],I=await import('/js/input.js');M.addTask(I.pick(c.x+7,c.y+5));run(20,()=>!M.P.cur&&!M.P.queue.length);U.hud()`); await sleep(100); await shot(`shop-crate-open-${who}`);
    await hit('[data-x="salvall"]'); ok(`${who}: Take all empties it and the crate is gone`, await ev(`run(.2);return [S.bag.talloy,S.salv.length]`), [8, 0]);
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
