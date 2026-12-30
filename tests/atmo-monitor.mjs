// The Atmosphere Monitor in headless Chromium: the project, what everyone sees without it (every warning about air), the details it adds, their history through saving and time away, words, and the narrowest phone.
// node tests/atmo-monitor.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, shot, sleep, tap } = await start();
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
// a base of two rooms with an airlock, a generator with water, and a hydrogen and an oxygen tank
const farm = (tech, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.off={};S.rooms=[[6,4],[7,4]];S.lock=[6,4,'S'];S.lockOff=0;S.wall=[];S.salv=[];S.objs=[];S.wires=[];S.pipes=[['wtank','o2gen']];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.power=S.core=20;S.air=S.bar=S.setbar=1;S.tech=${JSON.stringify(tech)};S.fl=null;S.plots.forEach(p=>Object.assign(p,{c:null,x:null}));S.up.tank=2;S.t=60;S.res=null;
  gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;gm.paused=true;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  const put=(id,x,gas)=>S.objs.push({id,k:'gtank',big:0,x:24+56*7+x,y:80+56*4+12,w:14,h:16,e:0,dust:0,gas});put(1,8,{h2:40});put(2,30,{o2:60});S.nid=3;W.relayout();S.tankw={wtank:40};
  gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';Object.assign(M.P,{in:null,x:24+56*6+28,y:80+56*4+30,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const words = sel => ev(`U.hud();return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ').trim()`);
const base = async () => { await ev(`U.panel(null);U.panel('atmo');U.hud()`); return words('#atmoinfo'); };
const NOTE = 'Research the Atmosphere Monitor to see oxygen, other gases and how they change.';

try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  // ---- the project ----
  ok('a cheap project in Tier 2 that needs nothing else and is needed by nothing', await ev(`const t=D.TECH.atmo;return [t[0],t[1],t[3],D.costOf('atmo'),t[5],Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('atmo')),D.RECIPES.filter(r=>D.gatesOf(r[0]).includes('atmo')).length]`), ['Base', 2, [], { sci1: 2, sci2: 2 }, 'Atmosphere Monitor', [], 0]);
  ok('it has an icon, a page, a lesson and no odd words', await ev(`const G=await import('/js/guide.js'),l=Object.values(G.helpBook()).flat(),p=l.find(e=>e.id==='tech:atmo'),a=l.find(e=>e.id==='how:Air and pressure');return [D.SPR.atmo.length===8&&D.SPR.atmo.every(r=>r.length===8&&[...r].every(c=>c==='.'||D.PAL[c])),!!p,/Atmosphere Monitor/.test(a.h),/undefined|NaN/.test(p.h+a.h),G.LES.some(l=>l[0]==='atmo')]`), [true, true, true, false, true]);

  // ---- safety is for everyone: the same signs and words with and without the project, in every situation ----
  const CASES = { 'good air': '', 'thin air': 'S.bar=S.air=.45;', 'no water': 'S.tankw={wtank:0};S.bar=S.air=.6;', 'no power': 'S.power=S.core=0;gm.lampsOff=true;S.bar=S.air=.4;', outside: 'Object.assign(M.P,{x:24+56*6+28,y:80+56*4+140,suit:4});gm.oxy=12;S.bar=S.air=.45;' };
  const seen = {};
  for (const [name, code] of Object.entries(CASES)) for (const phone of [false, true]) {
    if (phone) await screen(320, 568, true); else await screen(1440, 900, false);
    const look = async tech => { await farm(tech, code); const top = await ev(`return document.querySelector('#hud').innerHTML`), air = await base(), card = await ev(`U.panel(null);gm.gz='base';U.hud();const t=document.querySelector('#gcard').innerText;gm.gz=null;U.hud();return t`); return [top, air.replace(NOTE, '').replace(/Atmosphere Monitor.*$/, '').trim(), card]; };
    const a = await look({}), b = await look({ atmo: 1 });
    ok(`${name}, ${phone ? 'phone' : 'desktop'}: the same signs and warnings without the monitor`, a, b); seen[name + phone] = a;
  }
  ok('and they say what they always said', [/warn/.test(seen['thin airfalse'][0]) && /0\.45 bar/.test(seen['thin airfalse'][0]), /0\.45 bar/.test(seen['thin airfalse'][1]), /too low to breathe/.test(seen['thin airtrue'][2]), /water/i.test(seen['no waterfalse'][1]), /power/i.test(seen['no powerfalse'][1]), /Suit air/.test(seen.outsidefalse[0]) && /warn/.test(seen.outsidefalse[0]), /1\.00 bar/.test(seen['good airfalse'][0])], Array(7).fill(true));
  await screen(1440, 900, false); await farm({});
  ok('without it the window says where to find more, and nothing is kept', [(await base()).includes(NOTE), await ev(`run(20);const h=await import('/js/history.js');h.packHistory();return Object.keys(S.fl.of).filter(k=>k.startsWith('air:'))`)], [true, []]);

  // ---- the details ----
  await farm({ atmo: 1 }); await ev(`gm.paused=false;run(20)`); let t = await base();
  ok('it adds pressure, oxygen and the gases in the tanks', [/Atmosphere Monitor Pressure Steady in the last [\d ]+min 1\.00 bar/.test(t), /Oxygen in the base What comes in, and what leaks away/.test(t), /Hydrogen Steady in the last [\d ]+min 40 units/.test(t), /Oxygen Steady in the last [\d ]+min 60 units/.test(t), /undefined|NaN/.test(t)], [true, true, true, true, false]);
  ok('what comes in is what leaks away while the pressure holds', await ev(`const A=await import('/js/atmo.js'),q=A.oxygen();return [q.out>0,Math.abs(q.in-q.out)<1e-6]`), [true, true]);
  await shot('atmo-desktop');
  ok('a fall is told, and steady again after it', await ev(`const A=await import('/js/atmo.js');S.tankw={wtank:0};run(40);const a=A.trend('air:base','bar',S.bar);S.tankw={wtank:40};run(160);return [a.split(' ')[0],A.trend('air:base','bar',S.bar).split(' ')[0]]`), ['Falling', 'Steady']);
  await base(); await click('#atmoinfo [data-x="hist:bar|air:base"]'); t = await words('#history');
  ok('a reading opens its history, with a tab for each', [/^Atmosphere/.test(t), /Now 1 bar|Now 1\.00 bar/.test(t), /Highest 1\.\d\d bar, lowest 0\.\d\d bar/.test(t), await ev(`return [...document.querySelectorAll('.htabs button')].map(b=>b.innerText.trim())`), /undefined|NaN/.test(t)], [true, true, true, ['Pressure', 'Hydrogen', 'Oxygen'], false]);
  await shot('atmo-history'); await click('[data-x="hist:h2|air:base"]'); ok('hydrogen has a graph too', /Now 40 units/.test(await words('#history')), true);
  await click('#history .close'); ok('closing goes back to the Atmosphere window', await ev(`return U.isOn('atmo')`), true);

  // ---- saving and time away ----
  await ev(`gm.paused=true;V.save()`); await load(); await click('[data-m="play:1"]');
  ok('the readings are still there after loading', await ev(`const h=await import('/js/history.js'),l=h.past('air:base','bar',0,150).filter(Boolean).map(p=>p[0]);return [l.length>50,Math.min(...l)<.95,Math.max(...l)<=1.02]`), [true, true, true]);
  ok('time away is kept as well', await ev(`const h=await import('/js/history.js'),n=h.past('air:base','bar',2,150).length;M.catchUp(1200);const l=h.past('air:base','bar',2,150);return [l.length-n,l.at(-1)[0]>.9]`), [10, true]);
  ok('a farm without it loads the same, also with odd readings in its save', await ev(`delete S.tech.atmo;S.fl.of['air:base|bar']=['nonsense'];S.fl.of['air:9,9|bar']=['1~#'];V.save();return true`), true);
  await load(); await click('[data-m="play:1"]'); ok('and plays on', [await ev(`run(10);return S.bar>.5`), (await base()).includes(NOTE)], [true, true]);

  // ---- the narrowest phone ----
  for (const [w, h] of [[320, 568], [568, 320]]) {
    await screen(w, h, true);
    for (const more of ['', 'S.bar=S.air=.45;gm.oxy=12;Object.assign(M.P,{x:24+56*6+28,y:80+56*4+140,suit:4});']) { await farm({ atmo: 1 }, more); ok(`${w}: the top bar fits${more ? ' with every warning' : ''}`, await ev(`const b=document.querySelector('#hud'),r=b.getBoundingClientRect();return [r.right<=innerWidth+.5,[...b.children].every(e=>e.getBoundingClientRect().right<=innerWidth+.5&&e.getBoundingClientRect().left>=0),document.documentElement.scrollWidth<=innerWidth]`), [true, true, true]); }
    await farm({ atmo: 1 }, 'gm.paused=false;run(20);U.panel("atmo")'); await sleep(80); await shot(`atmo-${w}`);
    ok(`${w}: the window fits and its buttons are big enough`, await ev(`const p=document.querySelector('#atmo'),l=[...p.querySelectorAll('button')].filter(b=>b.offsetParent);return [p.scrollWidth<=p.clientWidth+1,l.filter(b=>/hist:/.test(b.dataset.x)&&b.offsetHeight<44).length,l.filter(b=>{const r=b.getBoundingClientRect();return r.right>innerWidth+.5||r.left<-.5;}).length]`), [true, 0, 0]);
    await tap('#atmoinfo [data-x="hist:o2|air:base"]'); ok(`${w}: a finger opens the history`, [await ev(`return U.isOn('history')&&document.querySelector('#history').scrollWidth<=document.querySelector('#history').clientWidth+1`)], [true]);
    await shot(`atmo-history-${w}`);
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
