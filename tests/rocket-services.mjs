// The services of the rocket, in headless Chromium: three sponsored flights, then fuel from Earth for a share of the goods, or the pad's own fuel; what they take and how long; several in a row while away; orders without fuel; the switch that saves fuel; what the console, the shop, the menus and the Field Guide say.
// node tests/rocket-services.mjs [screenshot folder]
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
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

const ROOMS = [[6, 4], [7, 4], [8, 4]], WALL = [6, 4, 'S'];
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], gfilter: [16, 12], gvent: [12, 10], liquefier: [24, 16], cryotank: [26, 18], cryotankl: [40, 24], solar: [25, 16], bat: [16, 14], xfurnace: [18, 14] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
// The landing pad stands under the base with cryogenic tanks 3 (hydrogen) and 4 (oxygen) between it and the base, piped to its two inlets
const PX = X0 + 104, PY = Y0 + 96, PIPES = [['g3:io', 'gpad:lh2'], ['g4:io', 'gpad:lo2']];
const plant = ({ h = 400, o = 400, more = '', gasPipes = PIPES, wires = [['base', 'g30'], ['g30', 'g3'], ['g3', 'g4']], up = 1 } = {}) => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.cryo=1;gm.paused=true;gm.RK={s:'idle',t:0};delete S.reserve;delete S.sponsored;delete S.saveFuel;S.pad=0;S.go=0;S.buy=null;S.flying=0;delete S.flight;S.hold={};S.up.brush=1;S.up.pad=${up};S.pos.pad=[${PX},${PY}];S.rocket='pad';S.les={};W.applyPos();${dev(3, 'cryotank', 48, 72, { only: 'lh2', ...(h ? { gas: { lh2: h } } : {}) })}${dev(4, 'cryotank', 78, 72, { only: 'lo2', ...(o ? { gas: { lo2: o } } : {}) })}${dev(30, 'bat', 20, 76)}${more}S.wires=${JSON.stringify(wires)};S.gasPipes=${JSON.stringify(gasPipes)};W.relayout();`);
const KIT = `const G=await import('/js/gas.js'),C=await import('/js/cryo.js'),K=await import('/js/pad-reserve.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,held=id=>r6(Object.values(o(id)?.gas||{}).reduce((a,n)=>a+n,0)),fuel=()=>r6(K.LIQUIDS.reduce((a,k)=>a+K.inReserve(k),0)),
  charge=p=>{const c=D.powerCap();S.power=p;S.core=p*20/c;for(const q of S.objs)if(q.k==='bat')q.e=p*D.capOf(q)/c;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;},
  step=(dt=.05)=>{S.air=S.bar=S.setbar=1;M.sim(dt);},go=(s,dt=.05,f)=>{for(let i=0,n=Math.round(s/dt);i<n;i++){f?.(i);step(dt);}},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};`;
const gas = code => ev(KIT + code);
const PAD = `const all=()=>r6(held(3)+held(4)+fuel()),con=()=>{U.panel(null);U.panel('rocket');U.hud();return document.querySelector('#rocket').innerText.replace(/\\s+/g,' ');};`;
const pad = code => gas(PAD + code);
const R = `const F=await import('/js/flights.js'),fly=(more='')=>{S.pad=10;S.go=1;gm.RK={s:'idle',t:5};run(.1);return S.flight&&[S.flight.service,Math.round(S.flight.for)];},land=()=>{const t=S.t;run(200,()=>!S.flight);return Math.round(S.t-t);},words=s=>document.querySelector(s).innerText.replace(/\\s+/g,' '),shut=()=>{U.panel(null);U.panel('shop');U.hud();return words('#shop');};`;
const svc = code => pad(R + code);
// a farm that is past its sponsored flights, with this in its reserve
const paid = (more = '', o = {}) => plant({ ...o, more: `S.sponsored=3;S.cr=1000;S.up.tank=0;${more}` });
const FULL = 'S.reserve={lh2:100,lo2:50};';
try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- which service, and how long ----
  await plant({ gasPipes: [], more: FULL }); ok('three sponsored flights that leave the fuel alone, then own fuel, then fuel from Earth', await svc(`const l=[];for(let i=0;i<5;i++){l.push([...fly(),land(),fuel()]);}return l`),
    [['sponsored', 17, 17, 150], ['sponsored', 17, 17, 150], ['sponsored', 17, 17, 150], ['fuelled', 17, 17, 0], ['standard', 52, 52, 0]]);
  ok('each paid once, and only the last one paid for fuel', await ev(`return S.cr`), 248);
  await plant({ up: 0, more: `S.rocket='gone';delete S.sponsored;` }); ok('the rocket that a new pad calls does not count', await svc(`S.up.pad=1;S.rocket='order';S.rkt=12;W.relayout();run(15);return [S.rocket,F.sponsoredLeft(),!!S.flight]`), ['pad', 3, false]);
  await plant({ gasPipes: [], more: `S.cr=1000;S.up.tank=0;` }); ok('goods and orders count alike, and together they are one flight', await svc(`fly();land();const a=F.sponsoredLeft();M.buy('tank');run(2);land();const b=F.sponsoredLeft();S.pad=10;M.buy('boots');run(2);land();return [a,b,F.sponsoredLeft(),S.up.tank,S.up.boots]`), [2, 1, 0, 1, 1]);
  await paid(FULL.replace('50', '49.9'), { gasPipes: [] }); ok('a reserve that is not full is left alone', await svc(`return [fly(),fuel()]`), [['standard', 52], 149.9]);
  await paid(FULL + 'delete S.tech.cryo;', { gasPipes: [] }); ok('and so is fuel without the project', await svc(`return [fly(),fuel()]`), [['standard', 52], 150]);
  await paid(FULL, { gasPipes: [], up: 0 }); ok('and fuel of a pad that was picked up', await svc(`return [F.nextService(),fuel()]`), ['standard', 150]);
  await paid(FULL); ok('the pad fills again for the next one while the rocket is away', await svc(`charge(70);const a=fly();run(17.5);const mid=fuel();go(100);return [a,mid>20&&mid<30,fuel(),held(3)+held(4)]`), [['fuelled', 17], true, 150, 650]);

  // ---- what fuel from Earth costs ----
  await paid('', { gasPipes: [], h: 0, o: 0 }); ok('Earth keeps 20% of the goods, rounded down, and nothing of an order alone', await svc(`return [0,4,5,10,99,1000].map(v=>F.fuelCost(v,'standard')).concat(F.fuelCost(1000,'sponsored'),F.fuelCost(1000,'fuelled'))`), [0, 0, 1, 2, 19, 200, 0, 0]);
  ok('it comes out of the sale and not out of the coins there are', await svc(`S.cr=0;S.pad=100;S.go=1;gm.RK={s:'idle',t:5};run(.1);const a=[S.cr,S.pad,S.flying];land();return [a,S.cr]`), [[0, 0, 80], 80]);
  ok('a load on its own fuel brings in a quarter more', await svc(`S.cr=0;S.up.pad=1;S.reserve={lh2:100,lo2:50};S.pad=100;S.go=1;gm.RK={s:'idle',t:5};run(.1);land();return S.cr`), 100);
  ok('goods that go along with an order pay for the fuel once', await svc(`S.cr=90;S.up.tank=0;S.pad=100;M.buy('tank');run(2);const a=[S.cr,S.flying];land();return [a,S.cr,S.up.tank]`), [[0, 80], 80, 1]);
  ok('an order with the last coins still flies', await svc(`S.cr=120;S.up.boots=0;M.buy('boots');run(2);const a=S.cr;land();return [a,S.cr,S.up.boots]`), [0, 0, 1]);
  ok('a flight from before the update is paid in full', await svc(`S.cr=0;S.flying=50;S.flight={at:S.t+20,for:51.6,service:'standard'};M.catchUp(40);return S.cr`), 50);
  ok('the console and the menu of the pad say what is left after the fuel', await svc(`S.pad=100;S.hold={lettuce:3};const a=/80 ?when it returns, after 20 for fuel/.test(con()),b=U.statsOf('pad').rows.find(r=>r[0]==='Goods aboard')[1];S.sponsored=0;return [a,b,/100 ?when it returns(?!, after)/.test(con())]`), [true, '100 coins, 80 after fuel', true]);

  // ---- fuel of your own is never needed ----
  await paid('S.go=0;', { gasPipes: [], h: 0, o: 0 }); ok('an order without fuel arrives, live', await svc(`M.buy('tank');run(40);const a=[S.up.tank,S.buy];run(14);return [a,S.up.tank,S.buy]`), [[0, 'tank'], 1, null]);
  await paid('', { gasPipes: [], h: 0, o: 0 }); ok('and away', await svc(`M.buy('tank');M.catchUp(40);const a=[S.up.tank,S.buy];M.catchUp(14);return [a,S.up.tank,S.buy,S.cr]`), [[0, 'tank'], 1, null, 910]);

  // ---- several in a row while away ----
  await paid(FULL, { h: 200, o: 200 }); ok('flights in a row while away: 100 and 50 each, and standard when it runs out', await svc(`const l=[];for(let i=0;i<6;i++){charge(70);S.pad=10;S.go=1;M.catchUp(5);const s=S.flight.service;M.catchUp(120);l.push([s,!!S.flight,S.cr]);}return [l,held(3),held(4),r6(K.inReserve('lh2')),r6(K.inReserve('lo2'))]`),
    [[['fuelled', false, 1010], ['fuelled', false, 1020], ['fuelled', false, 1030], ['standard', false, 1038], ['standard', false, 1046], ['standard', false, 1054]], 0, 50, 0, 50]);
  await paid(FULL, { gasPipes: [] }); ok('away for 8 hours: one flight burns fuel for one flight', await svc(`S.pad=10;S.go=1;M.catchUp(28800);return [S.cr,fuel(),!!S.flight]`), [1010, 0, false]);
  await paid(FULL, { gasPipes: [] }); ok('a standard flight is not shortened by time away, nor by fuel that comes later', await svc(`S.saveFuel=1;fly();delete S.saveFuel;M.catchUp(50);const a=[!!S.flight,S.cr];M.catchUp(2);return [a,!!S.flight,S.cr,fuel()]`), [[true, 1000], false, 1008, 150]);

  // ---- saving ----
  await paid('', { gasPipes: [] }); await svc(`fly();run(10);S.saveFuel=1`); const left = await ev(`return M.rocketBack()`); await reload(); await ev(`gm.paused=true`);
  ok('a standard flight, the count and the switch are saved', await svc(`return [S.flight.service,Math.round(S.flight.for),M.rocketBack()<=${left}&&M.rocketBack()>${left}-6,S.sponsored,S.saveFuel,S.v]`), ['standard', 52, true, 3, 1, 7]);
  ok('a farm from before has all three', await svc(`const s=JSON.parse(JSON.stringify(S));delete s.flight;delete s.sponsored;delete s.saveFuel;s.flying=0;const m=V.merge(s),was=gm.S;gm.S=m;const n=F.sponsoredLeft();gm.S=was;return [n,m.flight??null,m.saveFuel??null]`), [3, null, null]);
  ok('a flight of a farm from before is not one of the three', await svc(`const s=JSON.parse(JSON.stringify(S));delete s.flight;delete s.sponsored;s.flying=9;const m=V.merge(s);return [m.sponsored??0,Math.round(m.flight.at-m.t)]`), [0, 17]);

  // ---- what the player reads ----
  await plant({ gasPipes: [], more: FULL }); ok('the console counts down, and warns with the second and the third', await svc(`const l=[];for(let i=0;i<4;i++){l.push([(con().match(/Next flight: [a-z ]+/)||[])[0].trim(),/(\\d) sponsored flights left/.exec(con())?.[1]??null,/it is the last/.test(con()),/After that Earth sells you the fuel for 20% of what your goods bring in, and a flight takes 52 min/.test(con())]);fly();land();}return l`),
    [['Next flight: sponsored', '3', false, false], ['Next flight: sponsored', '2', false, true], ['Next flight: sponsored', null, true, true], ['Next flight: own fuel', null, false, false]]);
  await plant({ gasPipes: [], more: 'S.sponsored=2;' }); ok('while the last sponsored one is away it says so, and never after that', await svc(`fly();const a=/used up/.test(con()),b=/This flight ?Sponsored ?17 min/.test(con());land();return [a,b,/used up/.test(con())]`), [true, true, false]);
  await plant({ gasPipes: [], more: 'S.sponsored=1;' }); ok('and no window opens by itself', await svc(`U.panel(null);fly();const f=[...document.querySelectorAll('.float')].some(e=>/One more sponsored flight/.test(e.textContent));land();return [f,document.querySelectorAll('.panel.on').length,getComputedStyle(document.querySelector('#modal')).display]`), [true, 0, 'none']);
  const why = async (name, more, o, want) => { await paid(more, o); ok(name, await svc(`const t=con();return [/${want}/.test(t),/With your own fuel it takes 17 min/.test(t),/Next flight: fuel from Earth/.test(t),/for 20% of what your goods bring in/.test(t)]`), [true, true, true, true]); };
  await why('fuel from Earth: the reserve is not full', '', {}, 'The fuel reserve is not full yet');
  await why('fuel from Earth: the fuel is being saved', FULL + 'S.saveFuel=1;', {}, 'You are saving your fuel');
  await why('fuel from Earth: filling is off', 'S.reserve={hold:1};', {}, 'Filling the reserve is off');
  await why('fuel from Earth: no project yet', 'delete S.tech.cryo;', { gasPipes: [] }, 'research Liquid fuel');
  await paid(); ok('the shop and the menu of the pad say it too', await svc(`return [/Next flight: fuel from Earth, 52 min/.test(shut()),U.statsOf('pad').rows.find(r=>r[0]==='Next flight')[1]]`), [true, 'Fuel from Earth, 52 min']);
  await paid(); ok('the bar and the time belong to this flight', await svc(`fly();run(25.7);return [Math.round(M.flown()*100),U.backIn()]`), [50, '26 min']);
  ok('the Field Guide and the missions have the numbers', await ev(`const F=await import('/js/field-guide.js'),G=await import('/js/guide.js');U.panel('help');const t=['how:Rocket flights','how:Liquid fuel'].map(i=>{F.guideCmd('open:'+i);return document.querySelector('#helppage').textContent;});return [/Sponsored17 min, your first 3/.test(t[0]),/Fuel from Earth52 min, for 20%/.test(t[0]),/do not burn/.test(t[1]),/first 3 flights/.test(G.MI.find(m=>m[1]==='Ship a harvest')[2])]`), [true, true, false, true]);

  // ---- the way a player does it ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    const stand = `gm.touchy=${finger};S.pad=20;S.hold={lettuce:3};S.bag={gpipe:2};Object.assign(M.P,{x:${PX + 12},y:${PY + 46}});gm.panned=true;gm.camX=${PX + 40}-gm.VW/2;gm.camY=${PY + 10}-gm.VH/2;`;
    await paid(FULL + stand); await svc(`con();document.querySelector('#rocket').scrollTop=0`); await shot(`g8-own-fuel-${who}`); await hit('[data-x="padUse"]'); ok(`${who}: Save the fuel keeps the fuel`, await svc(`return [S.saveFuel,F.nextService(),/You are saving it/.test(words('#rocket'))]`), [1, 'standard', true]); await shot(`g8-saved-${who}`);
    await hit('[data-x="padUse"]'); await hit('[data-x="go"]'); ok(`${who}: and LAUNCH flies on it`, await svc(`run(2);return [S.flight?.service,fuel()<10]`), ['fuelled', true]); await svc(`run(8);con();document.querySelector('#rocket').scrollTop=0`); await shot(`g8-away-${who}`);
    await plant({ more: 'S.sponsored=2;' + stand }); await svc(`con();document.querySelector('#rocket').scrollTop=0`); await shot(`g8-last-sponsored-${who}`);
    await paid(stand, { gasPipes: [] }); await svc(`fly();run(12);U.panel(null);gm.panned=true;gm.camX=${PX + 40}-gm.VW/2;gm.camY=${PY + 10}-gm.VH/2;U.hud()`); await sleep(150); await shot(`g8-pad-${who}`); await paid(stand, { gasPipes: [] }); await svc(`con();document.querySelector('#rocket').scrollTop=0`); await shot(`g8-earth-fuel-${who}`); await paid(); await svc(`shut()`); await shot(`g8-shop-${who}`);
  }
  const tight = [];
  for (const [w, h, name] of [[1440, 900, 'wide'], [390, 844, 'tall'], [740, 360, 'low'], [320, 568, 'small']]) {
    await screen(w, h, w < 1000); await paid(`gm.touchy=${w < 1000};S.sponsored=2;Object.assign(M.P,{x:${PX + 12},y:${PY + 46}});`);
    tight.push(...await svc(`fly();con();const m=document.querySelector('#rocket'),r=m.getBoundingClientRect(),l=[];if(m.scrollWidth>m.clientWidth+1)l.push('${name} scrolls sideways');for(const b of m.querySelectorAll('.item,.gaslet button')){const q=b.getBoundingClientRect();if(q.width&&(q.right>r.right+1||q.left<r.left-1))l.push('${name} '+b.textContent);if(b.tagName==='BUTTON'&&q.height<43.9)l.push('${name} small '+b.textContent);}return l`)); await shot(`g8-console-${name}`);
  }
  ok('the console fits on every screen', tight, []);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
