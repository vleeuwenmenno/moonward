// The reserve of the landing pad, in headless Chromium: filling from cryogenic tanks live and away, the time it takes against what it says, what it waits for, taking it back, a rocket that is away, cancelling, moving and picking up the pad, saving, piping it by mouse and finger, windows and pictures.
// node tests/pad-reserve.mjs [screenshot folder]
import { gasFarm, saveCode } from './fixtures/gas-farm.mjs';
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, mouse, ok, shot, sleep, tap, touch } = await start();
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };

const ROOMS = [[6, 4], [7, 4], [8, 4]], WALL = [6, 4, 'S'];
const SIZES = { gtank: [14, 16], gtankl: [26, 16], gvalve: [12, 8], gpump: [16, 12], gfilter: [16, 12], gvent: [12, 10], liquefier: [24, 16], cryotank: [26, 18], cryotankl: [40, 24], solar: [25, 16], bat: [16, 14], xfurnace: [18, 14] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
const near = (a, b, e = 1e-6) => typeof a === 'number' ? Math.abs(a - b) <= e : Object.keys({ ...a, ...b }).every(k => near(a[k] ?? 0, b[k] ?? 0, e));
const press = async (p, finger) => { if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); } await sleep(120); };
// The landing pad stands under the base with cryogenic tanks 3 (hydrogen) and 4 (oxygen) between it and the base, piped to its two inlets
const PX = X0 + 104, PY = Y0 + 96, PIPES = [['g3:io', 'gpad:lh2'], ['g4:io', 'gpad:lo2']];
const plant = ({ h = 400, o = 400, more = '', gasPipes = PIPES, wires = [['base', 'g30'], ['g30', 'g3'], ['g3', 'g4']], up = 1 } = {}) => farm(ROOMS, WALL, `S.tech.gas=S.tech.electro=S.tech.cryo=1;gm.paused=true;gm.RK={s:'idle',t:0};delete S.reserve;delete S.sponsored;delete S.saveFuel;S.pad=0;S.go=0;S.buy=null;S.flying=0;delete S.flight;S.hold={};S.up.brush=1;S.up.pad=${up};S.pos.pad=[${PX},${PY}];S.rocket='pad';S.les={};W.applyPos();${dev(3, 'cryotank', 48, 72, { only: 'lh2', ...(h ? { gas: { lh2: h } } : {}) })}${dev(4, 'cryotank', 78, 72, { only: 'lo2', ...(o ? { gas: { lo2: o } } : {}) })}${dev(30, 'bat', 20, 76)}${more}S.wires=${JSON.stringify(wires)};S.gasPipes=${JSON.stringify(gasPipes)};W.relayout();`);
// liquefiers inside that feed the two tanks, from large gas tanks
const works = (h = 1, o = 1) => dev(1, 'liquefier', 20, 12, { on: h }) + dev(2, 'liquefier', 70, 12, { on: o }) + dev(5, 'gtank', 4, 14, { gas: { h2: 100 } }) + dev(6, 'gtank', 104, 14, { gas: { o2: 100 } });
const FEED = [...PIPES, ['g5:io', 'g1:in'], ['g6:io', 'g2:in'], ['g1:out', 'g3:io'], ['g2:out', 'g4:io']];
const KIT = `const G=await import('/js/gas.js'),C=await import('/js/cryo.js'),K=await import('/js/pad-reserve.js'),o=id=>W.obj('g'+id),r6=v=>+v.toFixed(6)||0,held=id=>r6(Object.values(o(id)?.gas||{}).reduce((a,n)=>a+n,0)),fuel=()=>r6(K.LIQUIDS.reduce((a,k)=>a+K.inReserve(k),0)),
  charge=p=>{const c=D.powerCap();S.power=p;S.core=p*20/c;for(const q of S.objs)if(q.k==='bat')q.e=p*D.capOf(q)/c;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;},
  step=(dt=.05)=>{S.air=S.bar=S.setbar=1;M.sim(dt);},go=(s,dt=.05,f)=>{for(let i=0,n=Math.round(s/dt);i<n;i++){f?.(i);step(dt);}},
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};`;
const gas = code => ev(KIT + code);
const PAD = `const all=()=>r6(held(3)+held(4)+fuel()),con=()=>{U.panel(null);U.panel('rocket');U.hud();return document.querySelector('#rocket').innerText.replace(/\\s+/g,' ');};`;
const pad = code => gas(PAD + code);

try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- filling ----
  for (const dt of [1 / 144, 1 / 60, 1]) { await plant(); ok(`one flight in ${dt.toFixed(3)} steps: 100 hydrogen and 50 oxygen, nothing lost`, await pad(`charge(70);let bad=0;const a=all();go(101,${dt},()=>{if(Math.abs(all()-a)>2e-6)bad++;});return [r6(K.inReserve('lh2')),r6(K.inReserve('lo2')),held(3),held(4),bad,K.reserveState()]`), [100, 50, 300, 350, 0, 'Ready for a flight']); }
  await plant(); ok('it needs no power', await pad(`charge(0);go(50,1);return [r6(K.inReserve('lh2')),r6(K.inReserve('lo2'))]`), [50, 25]);
  await plant(); ok('and fills while the rocket and the player are away', await pad(`charge(70);S.pad=30;S.go=1;const l=M.catchUp(600);return [K.reserveFull(),l.some(t=>/liquid fuel for a flight/.test(t)),S.go,all()]`), [true, true, 0, 800]);
  await plant(); ok('a sponsored flight burns nothing', await pad(`charge(70);go(120,1);S.pad=30;S.go=1;gm.RK={s:'idle',t:5};run(3,()=>gm.RK.s==='up');const a=gm.RK.s;run(120,()=>gm.RK.s==='idle');return [a,gm.RK.s,fuel()]`), ['up', 'idle', 150]);
  await plant(); ok('without the project there is nothing', await pad(`delete S.tech.cryo;W.relayout();go(20,1);return [fuel(),W.obj('gpad')??null,/Fuel for the next/.test(con())]`), [0, null, false]);

  // ---- how long it takes, and what it waits for ----
  await plant({ h: 0, o: 0, more: works(), gasPipes: FEED });
  ok('the estimate is within a tenth in steady conditions', await pad(`charge(70);go(40,.05,i=>{if(i%200===0)charge(70);});const s=Math.max(...K.LIQUIDS.map(k=>K.progress(k).s));let t=0;while(!K.reserveFull()&&t<1000){step(.05);t+=.05;if(Math.round(t*20)%200===0)charge(70);}return [Math.abs(s-t)<t*.1,t>100]`), [true, true]);
  await plant({ h: 0, o: 0, more: works(), gasPipes: FEED });
  ok('also on low power, from the real speed', await pad(`const low=()=>{S.power=7.5;S.core=2.5;o(30).e=5;};low();go(130,.05,low);const p=gm.pace,s=K.progress('lh2').s;let t=0;while(K.inReserve('lh2')<100&&t<2000){low();step(.05);t+=.05;}return [p<.9,Math.abs(s-t)<t*.1]`), [true, true]);
  await plant(); ok('a full tank: the time of the pump', await pad(`charge(70);go(10);return [Math.round(K.progress('lh2').s),K.reserveState()]`), [90, 'Ready in 1 h 30 min']);
  const waits = async (name, o, code, want) => { await plant(o); ok(name, await pad(`charge(70);${code};return K.LIQUIDS.map(k=>K.etaText(K.progress(k)))`), want); };
  const both = t => [t, t];
  await waits('no power', { h: 0, o: 0, more: works(), gasPipes: FEED }, 'go(20);charge(0);go(5)', both('Waiting for power'));
  await waits('no gas', { h: 0, o: 0, more: works().replace(/"h2":100/, '"h2":4').replace(/"o2":100/, '"o2":4'), gasPipes: FEED }, 'go(60)', ['Waiting for hydrogen', 'Waiting for oxygen']);
  await waits('a liquefier that is off', { h: 0, o: 0, more: works(0, 0), gasPipes: FEED }, 'go(10)', both('Liquefier: switched off'));
  await waits('no pipe', { gasPipes: [] }, 'go(5)', both('Needs a gas pipe to a cryogenic tank'));
  await waits('empty tanks and no liquefier', { h: 0, o: 0 }, 'go(5)', ['Waiting for liquid hydrogen', 'Waiting for liquid oxygen']);

  // ---- pipes ----
  await plant({ gasPipes: [] }); ok('an inlet takes its own liquid and nothing else', await gas(`return [G.gasWhy('g3:io','gpad:lh2'),G.gasWhy('g3:io','gpad:lo2'),G.gasWhy('gpad:lh2','gpad:lo2')]`), ['', 'That cryogenic tank #3 is for liquid hydrogen, and this inlet takes liquid oxygen', 'Choose another machine']);
  await plant({ h: 0 }); ok('a tank on the pad keeps its liquid', await gas(`return G.reserve(o(3),'lo2')`), 'It is joined to the landing pad. Take that pipe off first');

  // ---- taking it back ----
  await plant(); ok('taken back: every unit is in the tanks again, and it stays empty', await pad(`charge(70);go(120,1);const r=K.takeBack();go(60,1);return [r6(r.back),r6(r.left),fuel(),held(3),held(4),K.reserveState()]`), [150, 0, 0, 400, 400, 'Filling is off']);
  ok('fill it again', await pad(`K.fillAgain();go(120,1);return [fuel(),all()]`), [150, 800]);
  await plant({ h: 1000, o: 1000 }); ok('what does not fit stays at the pad', await pad(`charge(70);go(120,1);o(3).gas.lh2=960;const r=K.takeBack();return [r6(r.back),r6(r.left),held(3),K.inReserve('lh2'),K.inReserve('lo2')]`), [90, 60, 1000, 60, 0]);

  // ---- it survives ----
  await plant(); ok('cancelling an order leaves it alone', await pad(`charge(70);go(120,1);S.buy='tank';S.buy=null;S.go=0;go(5);return fuel()`), 150);
  ok('moving the pad keeps it, and pipes that get too short come back', await pad(`S.bag={};const at=[...S.pos.pad];I.startMove('pad');W.PADZ.x+=96;W.PADZ.y+=8;gm.arrD.ok=I.valid('pad');I.dragItem(W.PADZ.x,W.PADZ.y);U.hud();const said=document.querySelector('#goal').textContent;gm.arrD.ok=I.valid('pad');const ok1=gm.arrD.ok;I.endMove(true);return [ok1,/gas pipes are too short/.test(said),S.pos.pad[0]!==at[0],fuel(),S.gasPipes.length,S.bag.gpipe]`), [true, true, true, 150, 0, 2]);
  await plant(); ok('a move that is taken back leaves the pipes on', await pad(`charge(70);go(20,1);const a=fuel();I.startMove('pad');I.dragItem(W.PADZ.x+200,W.PADZ.y);go(5,1);const b=fuel();I.endMove(false);go(5,1);return [a===b,fuel()>b,S.gasPipes.length,G.longPipes().length]`), [true, true, 2, 0]);
  await plant(); ok('picked up and placed again', await pad(`charge(70);go(120,1);S.bag={};U.deconstruct('pad');const a=[S.up.pad,fuel(),S.gasPipes.length,S.bag.gpipe,W.obj('gpad')??null];go(5,1);S.up.pad=1;W.relayout();return [...a,fuel(),K.reserveFull()]`), [0, 150, 0, 2, null, 150, true]);
  await plant(); await pad(`charge(70);go(60,1);S.reserve.hold=1;`); await reload(); await ev(`gm.paused=true`);
  ok('saving and loading', await pad(`return [r6(K.inReserve('lh2')),r6(K.inReserve('lo2')),K.holding(),S.gasPipes.length,S.v]`), [60, 30, true, 2, 7]);
  ok('a damaged save is put right', await pad(`const t=r=>V.merge({...JSON.parse(JSON.stringify(S)),reserve:r}).reserve??null;return [t({lh2:1e9,lo2:-4,x:3}),t('no'),t([1])]`), [{ lh2: 100 }, null, null]);
  await plant(); ok('with a rocket away an old save opens and goes on', await pad(`const s=JSON.parse(JSON.stringify(S));delete s.reserve;delete s.tech.cryo;s.gasPipes=[];s.objs=[];s.flying=40;s.go=0;const m=V.merge(s);return [m.flying,m.reserve??null,m.v]`), [40, null, 7]);

  // ---- the way a player does it ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await plant({ gasPipes: [], more: `gm.touchy=${finger};gm.paused=false;S.bag={gpipe:2};Object.assign(M.P,{x:${PX + 12},y:${PY + 46}});` });
    for (const [k, id] of [['lh2', 3], ['lo2', 4]]) {
      await ev(`Object.assign(M.P,{x:${PX + 12},y:${PY + 46},path:[],queue:[],cur:null});U.panel(null);U.panel('rocket');U.hud()`); await hit(`[data-x="padAdd:${k}"]`);
      await ev(`gm.panned=true;const r=W.obj('g${id}');gm.camX=r.x+30-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2`); await sleep(60); await press(await spot(...await gas(`return G.portAt('g${id}:io')`)), finger); await ev(`run(30,()=>S.gasPipes.some(l=>l.includes('g${id}:io')))`);
    }
    ok(`${who}: both inlets are piped from the launch console`, await ev(`return S.gasPipes`), [['gpad:lh2', 'g3:io'], ['gpad:lo2', 'g4:io']]);
    await gas(`charge(70);go(30);Object.assign(M.P,{x:${PX + 12},y:${PY + 46},path:[],queue:[],cur:null});gm.panned=true;gm.camX=${PX + 10}-gm.VW/2;gm.camY=${PY + 10}-gm.VH/2;U.panel(null);U.hud()`); await sleep(150); await shot(`g7-pad-${who}`);
    ok(`${who}: the console tells how far it is`, await pad(`const t=con();return [/Fuel for the next flight: ready in/i.test(t),/Liquid oxygen/.test(t),/undefined|NaN/.test(t)]`), [true, true, false]); await shot(`g7-console-${who}`);
    await gas(`gm.paused=true;go(100)`); await hit('[data-x="padBack"]'); ok(`${who}: the button takes it back`, await pad(`return [fuel(),K.holding()]`), [0, true]);
    await hit('[data-x="padFill"]'); ok(`${who}: and fills it again`, await pad(`go(20);return [fuel()>20,K.holding()]`), [true, false]);
    ok(`${who}: its menu has the same`, await ev(`return U.statsOf('pad').rows.map(r=>r[0])`), ['Rocket', 'Next flight', 'Goods aboard', 'Fuel', 'Liquid hydrogen', 'Liquid oxygen']);
  }
  const tight = [];
  for (const [w, h, name] of [[1440, 900, 'wide'], [390, 844, 'tall'], [740, 360, 'low'], [320, 568, 'small']]) {
    await screen(w, h, w < 1000); await plant({ more: `gm.touchy=${w < 1000};S.bag={gpipe:2};S.pad=20;S.flying=5;S.flight={at:S.t+13,for:17.2,service:'sponsored'};Object.assign(M.P,{x:${PX + 12},y:${PY + 46}});` });
    tight.push(...await pad(`charge(70);go(30);con();const m=document.querySelector('#rocket'),r=m.getBoundingClientRect(),l=[];if(m.scrollWidth>m.clientWidth+1)l.push('${name} scrolls sideways');for(const b of m.querySelectorAll('button,.meter')){const q=b.getBoundingClientRect();if(q.width&&(q.right>r.right+1||q.left<r.left-1))l.push('${name} '+b.textContent);if(/^pad/.test(b.dataset.x)&&(q.height<43.9||q.width<43.9))l.push('${name} small '+b.textContent+' '+q.height);}return l;`)); await shot(`g7-console-${name}`);
  }
  ok('the launch console fits on every screen, with buttons of 44', tight, []);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
