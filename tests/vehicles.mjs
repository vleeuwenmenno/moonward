// The gas buggy, the Gas hangar and canisters in headless Chromium: filling up, driving, running dry, being towed, two vehicles together, saving and touch.
// node tests/vehicles.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, ev, finish, load, ok, press, shot, sleep, tap } = await start();
const VM = `const Bg=await import('/js/buggy.js'),Ve=await import('/js/vehicles.js'),G=await import('/js/gas.js'),P=M.P;`;
const go = code => ev(VM + code);
const run = (s, stop = 'false') => go(`gm.started=true;let i=0;for(;i<${s}*30&&!(${stop});i++)M.update(1/30);return +(i/30).toFixed(1)`);
const CAR = (more = '') => `{id:2,k:'gasbuggy',x:332,y:560,dir:1,e:40,flat:0,items:{}${more}}`;

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  // a base with an airlock. Outside a Gas hangar (950) with a pipe to a large tank of hydrogen (951)
  const base = (more = '', h2 = 300) => go(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;S.mi=99;gm.genOn=false;S.map=1001;U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;gm.hand=null;U.hideCtx();
    for(const k in W.ITEMS)S.off[k]=1;delete S.off.cot;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,pad:0});Object.assign(S,{rooms:[[6,4],[7,4],[8,4]],lockOff:0,lock:[6,4,'W'],wall:[],salv:[],belts:{},bits:{},hat:{},cargo:{},wires:[],pipes:[],gasPipes:[],gasKept:[],ice:0,t:60,power:20,core:20,air:1,bar:1,cr:200,rocket:'gone',rkt:0,crate:0,hold:{},buy:null,flying:0,objs:[],nid:1000,vehicles:[],bag:{}});delete S.pos.pad;delete S.flight;
    for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>200&&n.y<640&&n.x>150&&n.x<560)n.dead=true;});
    Object.assign(S.tech,{garage:1,gasbuggy:1,gas:1,alloys:1,electro:1,beacon:1});W.applyPos();W.genWorld();gm.fade=0;gm.warned=0;gm.oxy=90;gm.started=true;document.querySelector('#modal').style.display='none';Object.assign(P,{queue:[],cur:null,path:[],lock:null,in:null,car:0,x:232,y:520,suit:4});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;};obj(950,'gasbay',300,460);obj(951,'gtankl',260,470,{gas:{h2:${h2}}});W.relayout();S.gasPipes=[['g950:in','g951:io']];G.settleGas();${more};U.hud()`);
  const all = `const units=()=>+(S.vehicles.reduce((a,v)=>a+(Ve.infoOf(v).gas?v.e:0)+20*(v.items.canisterh||0),0)+20*(S.bag.canisterh||0)+S.objs.reduce((a,o)=>a+(o.gas?.h2||0),0)).toFixed(4);`;

  await base();
  ok('the project comes after the hangar and the new materials, and opens the hangar and canisters', await ev(`const a=['gasbay','canister'].map(D.known);delete S.tech.gasbuggy;const b=['gasbay','canister'].map(D.known);S.tech.gasbuggy=1;return [a,b,D.TECH.gasbuggy[1],D.TECH.gasbuggy[3],D.buildCat('gasbay'),D.canPlace('gasbay'),D.canPlace('canister'),D.canPlace('canisterh')]`), [[true, true], [false, false], 4, ['garage', 'alloys'], 'Rooms', true, false, false]);
  ok('it is made with the materials of the gas furnace', await go(`return [Ve.VEHICLES.gasbuggy.cost,D.RECIPES.find(r=>r[0]==='gasbay')[3][0]].map(c=>['steel','ceramic'].every(k=>c[k]>0))`), [true, true]);
  ok('a Gas hangar stands outside, never in a room, and takes a gas pipe but no cable', await go(`const r={k:'gasbay',w:64,h:28};return [W.fitsOut({...r,x:240,y:560}),W.fitsOut({...r,x:24+56*7,y:80+56*4+8}),W.plugs(W.obj('g950')),G.portsOf(W.obj('g950'))]`), [true, false, false, ['g950:in']]);

  // building it
  await go(`M.addTask({k:'garage',o:W.obj('g950'),i:950})`); await run(12, `U.isOn('garage')`); await ev('U.hud()');
  ok('its window has its own title, and without parts nothing is built', await ev(`return [document.querySelector('#garagetitle').textContent,document.querySelector('[data-x="bug:build-gasbuggy"]').disabled]`), ['Gas hangar', true]);
  await ev(`S.bag={steel:9,ceramic:2,rglass:4,wafer:4};U.hud()`); await shot('gasbay-build'); await click('[data-x="bug:build-gasbuggy"]');
  ok('building takes the parts and puts it in front, half full', await go(`const v=S.vehicles[0];return [S.bag.steel,Object.values(S.bag).reduce((a,n)=>a+n,0),v.k,Bg.chargerFor(v)?.id]`), [1, 1, 'gasbuggy', 950]);

  // filling up
  ok('it fills from the tank, unit for unit, without any power', await go(all + `S.power=S.core=0;const v=S.vehicles[0];v.e=20;const a=units();for(let i=0;i<100;i++)M.sim(.05);return [+v.e.toFixed(3),+(W.obj('g951').gas.h2).toFixed(3),units()===a]`).then(r => [r[0], r[2]]), [25, true]);
  ok('the gas indicator tells the same, in its window and its menu', await go(`U.hud();const F=await import('/js/flows.js');return [F.gasNow('g950').map(f=>[f.k,f.rate.toFixed(2),f.dir]),/Filling up/.test(document.querySelector('#garageinfo').textContent),document.querySelectorAll('#garageinfo .meter.gas.in').length>=2]`), [[['h2', '1.00', 'in']], true, true]);
  await shot('gasbay-filling');
  ok('it stops when it is full, and nothing flows then', await go(all + `const a=units();for(let i=0;i<1200;i++)M.sim(.05);const F=await import('/js/flows.js');return [S.vehicles[0].e,F.gasNow('g950')[0].rate,units()===a]`), [40, 0, true]);
  ok('it says why it does not fill', await go(`const v=S.vehicles[0],l=[];v.e=5;W.obj('g951').gas={o2:50};G.settleGas();l.push(Bg.chargeText(v));for(let i=0;i<40;i++)M.sim(.05);const e=v.e;S.gasPipes=[];G.settleGas();l.push(Bg.chargeText(v));v.x+=900;l.push(Bg.chargeText(v));return [l,e,W.obj('g951').gas.o2]`), [['No hydrogen left in its tank', 'Needs a gas pipe to a hydrogen tank', 'Not at a Gas hangar'], 5, 50]);
  ok('while you are away it goes on', await go(all + `const v=S.vehicles[0];v.x-=900;S.gasPipes=[['g950:in','g951:io']];W.obj('g951').gas={h2:100};G.settleGas();v.e=5;const a=units();M.catchUp(600);return [v.e,Math.abs(units()-a)<.01]`), [40, true]);

  // connecting and cutting its pipe from the window
  await base(`S.gasPipes=[];G.settleGas();S.bag={gpipe:2};S.vehicles=[${CAR()}];gm.garageId=950;P.x=332;P.y=500;U.panel('garage')`);
  await click('[data-x="bayAdd:in"]'); ok('Connect takes a gas pipe in hand', await ev(`return [gm.wire,U.isOn('garage')]`), [{ a: 'g950:in', gas: 1 }, false]);
  await go(`gm.wire=null;S.gasPipes=[['g950:in','g951:io']];G.settleGas();U.panel('garage');U.hud()`);
  await click('[data-x="bayCut:in:g951:io"]'); ok('and Remove gives it back', await ev(`return [S.gasPipes.length,S.bag.gpipe]`), [0, 3]);

  // canisters
  await base(`S.bag={canister:2};S.vehicles=[${CAR()}];gm.garageId=950;P.x=332;P.y=500;U.panel('garage')`);
  const before = await go(all + `return units()`); await click('[data-x="bug:can"]');
  ok('a canister takes 20 units from the tank', await go(all + `return [S.bag,units()===${before},Ve.CANISTER,/Holds 20 units/.test(D.RECIPES.find(r=>r[0]==='canister')[2])]`), [{ canister: 1, canisterh: 1 }, true, 20, true]);
  ok('with too little in the tank it stays empty, and says why', await go(`W.obj('g951').gas={h2:12};G.settleGas();U.hud();const b=document.querySelector('[data-x="bug:can"]');Bg.buggyCmd('can');return [b.disabled,/there is less in the tank/.test(document.querySelector('#garageinfo').textContent),S.bag,W.obj('g951').gas.h2]`), [true, true, { canister: 1, canisterh: 1 }, 12]);
  ok('a hydrogen canister goes on a stack, in a chest and on a data drive like anything else', await ev(`return [D.canStore('canisterh'),D.STK.canister,D.STK.canisterh]`), [true, 4, 4]);

  // driving
  await base(`S.vehicles=[${CAR(',e:40')}];M.addTask({k:'bug',i:2})`); await run(10, `P.in==='buggy'`);
  const d = await go(`const x=P.x,y=P.y,v=S.vehicles[0];P.queue=[];P.cur=null;P.path=[];I.act(P.x+2400,P.y+900);let t=0;for(;t<40&&(P.cur||P.queue.length);t+=1/30)M.update(1/30);return {t,d:Math.hypot(P.x-x-2400,P.y-y-900),used:40-v.e,want:t*(Ve.VEHICLES.gasbuggy.use+Ve.VEHICLES.gasbuggy.air),in:P.in,oxy:gm.oxy===D.airMax()}`);
  ok('it drives there faster than the ordinary buggy could, with air on board', [d.t < Math.hypot(2400, 900) / 165 + 1.5, d.d < 40, d.in, d.oxy], [true, true, 'buggy', true]);
  ok('it uses hydrogen for the time it drives', [d.used > d.want * .85, d.used <= d.want * 1.02], [true, true]);
  ok('a full tank goes more than half as far again as a full battery', await go(`const V=Ve.VEHICLES,r=d=>d.cap/Ve.driveUse(d)*d.fast;return [r(V.gasbuggy)/r(V.buggy)>1.5,r(V.gasbuggy)/r(V.buggy)<2.2]`), [true, true]);
  await sleep(300); await shot('gasbuggy-drive');

  // running dry
  ok('running dry: it crawls, there is no air, and the cargo stays', await go(`const v=S.vehicles[0];v.items={iron:12,canister:1};v.e=.01;I.act(P.x+900,P.y);for(let i=0;i<120;i++)M.update(1/30);const x=P.x,o=gm.oxy;for(let i=0;i<30;i++)M.update(1/30);U.hud();const b=document.querySelector('#podbar');return [v.flat,P.x-x<45,gm.oxy<o,v.items,/No gas, no air/.test(b.textContent),!!b.querySelector('[data-x="bug:help"]'),!!b.querySelector('[data-x="bug:pour"]')]`), [1, true, true, { iron: 12, canister: 1 }, true, true, false]);
  ok('a canister from the backpack or the trunk fills it anywhere, and the empty one stays', await go(`const v=S.vehicles[0];P.queue=[];P.cur=null;P.path=[];S.bag={canisterh:1};v.items.canisterh=1;Bg.buggyCmd('pour');const a=[Math.round(v.e),v.flat,{...S.bag},{...v.items}];v.e=0;v.flat=1;Bg.buggyCmd('pour');return [...a,Math.round(v.e),{...v.items}]`), [20, 0, { canister: 1 }, { iron: 12, canister: 1, canisterh: 1 }, 20, { iron: 12, canister: 2 }]);
  ok('its trunk holds twice as much as that of the ordinary buggy, in whole rows', await go(`const V=Ve.VEHICLES;return [V.gasbuggy.trunk,V.gasbuggy.trunk===2*V.buggy.trunk,V.gasbuggy.trunk%4]`), [24, true, 0]);
  ok('it never spills: with less room than a canister holds it stays full', await go(`const v=S.vehicles[0];v.e=21;S.bag={canisterh:1};Bg.buggyCmd('pour');U.panel('trunk');U.hud();return [v.e,S.bag,document.querySelector('[data-x="bug:pour"]').disabled,document.querySelector('#trunktitle').textContent]`), [21, { canisterh: 1 }, true, 'Gas buggy trunk']);
  await go(`S.vehicles[0].e=9;U.hud()`); await shot('gasbuggy-trunk'); await click('[data-x="bug:pour"]'); ok('the button in the trunk window does it', await go(`return [S.vehicles[0].e>28.9,S.bag]`), [true, { canister: 1 }]);
  ok('a tow brings home the vehicle, its cargo, you and your backpack', await go(`U.panel(null);const v=S.vehicles[0],o=W.obj('g950');v.e=0;v.flat=1;P.x=v.x=14000;P.y=v.y=600;gm.oxy=3;S.bag={titanium:5};S.cr=200;const fee=Bg.towFee(v);Bg.buggyCmd('help');M.update(1/30);return [fee,200-S.cr,P.in,Bg.chargerFor(v)===o,P.x===v.x,!!W.solidAt(P.x,P.y),S.bag,v.items,gm.oxy>60]`), [36, 36, 'buggy', true, true, false, { titanium: 5 }, { iron: 12, canister: 2 }, true]);
  ok('and there it fills up and drives again', await go(`const v=S.vehicles[0];W.obj('g951').gas={h2:100};G.settleGas();for(let i=0;i<120;i++)M.update(1/30);return [v.flat,v.e>3]`), [0, true]);
  ok('it never costs more than 60 coins, or than there is; the ordinary buggy stays at 30', await go(`const v=S.vehicles[0],far=k=>Bg.towFee({k,x:4e6,y:0,items:{}});S.cr=500;const a=[far('gasbuggy'),far('buggy')];S.cr=7;a.push(far('gasbuggy'));S.cr=0;a.push(far('gasbuggy'));return a`), [60, 30, 7, 0]);
  ok('a tow is only for an empty vehicle that is not at its hangar', await go(`const v=S.vehicles[0];S.cr=200;v.x=P.x=5000;v.flat=0;v.e=30;Bg.buggyCmd('help');return [S.cr,v.x]`), [200, 5000]);
  ok('without any hangar it still brings you home', await go(`const v=S.vehicles[0];S.objs=S.objs.filter(o=>o.k!=='gasbay');W.relayout();v.flat=1;v.e=0;P.x=v.x=9000;P.y=v.y=9000;Bg.buggyCmd('help');return [Math.hypot(v.x-W.padX(),v.y-W.padY(180))<200,!!W.solidAt(v.x,v.y),P.in]`), [true, false, 'buggy']);

  // two vehicles together
  await base(`S.objs.push({id:952,k:'garage',x:400,y:460,w:64,h:28,e:0,dust:0});W.relayout();S.cr=200;S.vehicles=[{id:1,k:'buggy',x:3000,y:900,dir:1,e:4,flat:0,items:{ice:3}},{id:2,k:'gasbuggy',x:4000,y:900,dir:1,e:4,flat:0,items:{iron:3}}]`);
  ok('each goes back to a hangar of its own, and they never stand in each other', await go(`gm.garageId=952;Bg.buggyCmd('tow-buggy');Bg.buggyCmd('tow-gasbuggy');const far=S.vehicles[1].x;gm.garageId=950;Bg.buggyCmd('tow-buggy');Bg.buggyCmd('tow-gasbuggy');const [a,b]=S.vehicles,q=Ve.carRect(a),r=Ve.carRect(b);return [Bg.chargerFor(a).id,Bg.chargerFor(b).id,far,q.x<r.x+r.w&&r.x<q.x+q.w&&q.y<r.y+r.h&&r.y<q.y+q.h]`), [952, 950, 4000, false]);
  ok('one drives past the other and past both hangars, and gets where it goes', await go(`const [a,b]=S.vehicles;b.e=40;a.x=b.x+60;a.y=b.y;Bg.climbIn(b);I.act(b.x+160,b.y);let bad=0;for(let i=0;i<600&&(P.cur||P.queue.length);i++){M.update(1/30);if(!!W.solidAt(P.x,P.y))bad++;}return [bad,P.in,Math.abs(P.x-a.x-100)<45]`).then(r => r.slice(0, 2)), [0, 'buggy']);
  ok('changing over leaves the first one where it was, with its own cargo', await go(`const [a,b]=S.vehicles,x=P.x;Bg.climbIn(a);return [Ve.driven().k,Math.abs(b.x-x)<1,b.items,a.items]`), ['buggy', true, { iron: 3 }, { ice: 3 }]);
  ok('you can walk between them: a vehicle is never solid', await go(`Bg.climbOut();const [a,b]=S.vehicles;return [!!W.solidAt(a.x,a.y),!!W.solidAt(b.x,b.y)]`), [false, false]);

  // saving
  ok('a save keeps both, and what is in them', await go(`const V=await import('/js/save.js'),n=V.merge(JSON.parse(JSON.stringify(S)));return [n.v===S.v,n.vehicles.map(v=>[v.id,v.k,Math.round(v.x)===Math.round(S.vehicles.find(q=>q.id===v.id).x),v.items]),n.objs.some(o=>o.k==='gasbay'),n.gasPipes.length]`), [true, [[1, 'buggy', true, { ice: 3 }], [2, 'gasbuggy', true, { iron: 3 }]], true, 1]);

  // on a phone, by touch
  await cdp('Emulation.setDeviceMetricsOverride', { width: 360, height: 640, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await base(`S.bag={canisterh:1};S.vehicles=[${CAR()}];Bg.climbIn(S.vehicles[0]);gm.panned=false`); await sleep(1500);
  const p = await go(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(P.x+50-gm.camX)/gm.VW*r.width,y:r.top+(P.y-36-gm.camY)/gm.VH*r.height,at:[P.x,P.y]}`);
  await press({ x: p.x, y: p.y }, { finger: true }); await run(6, `!P.cur&&!P.queue.length`);
  ok('a tap drives', await go(`return [P.in,Math.hypot(P.x-${p.at[0]}-50,P.y-${p.at[1]}+36)<30]`), ['buggy', true]);
  await go(`const v=S.vehicles[0];v.e=0;v.flat=1;v.x=P.x=9000;U.hud()`); await sleep(100); await shot('gasbuggy-dry-phone');
  ok('the buttons are large enough and on the screen', await ev(`return [...document.querySelectorAll('#podbar button')].map(b=>{const r=b.getBoundingClientRect();return r.height>=44&&r.left>=0&&r.right<=innerWidth;})`), [true, true, true, true]);
  await tap('[data-x="bug:pour"]'); ok('and a tap pours in the canister', await go(`return Math.round(S.vehicles[0].e)`), 20);
  await go(`gm.garageId=950;P.in=null;P.x=332;P.y=500;S.vehicles[0].x=332;U.panel('garage');U.hud()`); await sleep(100); await shot('gasbay-phone');
  ok('so are those in the window of the hangar', await ev(`return [...document.querySelectorAll('#garage button')].filter(b=>b.offsetWidth&&!b.classList.contains('meter')).map(b=>b.getBoundingClientRect()).every(r=>r.height>=43.5&&r.left>=0&&r.right<=innerWidth)`));
} catch (e) { await crash(e); }
await finish();
