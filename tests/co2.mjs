// Greenhouse gas in headless Chromium: the projects, the scrubber and its sources, injectors that stop and start without losing gas, one level for each greenhouse, growth and its cap for every crop and bonus,
// refills live and away, the picker and the sower at the fastest crop, picking up, saving, old saves, words, windows and pictures by mouse and finger.
// node tests/co2.mjs [screenshot folder]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, press, settle, shot, sleep, tap } = await start();
const X = 24 + 56 * 6, Y = 80 + 56 * 4; // the top left of room 6,4
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
// room 6,4 is a base room with the airlock, 7,4 and 8,4 are greenhouses, 9,4 a glass corridor, and the dome is on 7,5 to 8,6. Scrubber 1, CO2 tank 2, injector 3 in the first greenhouse
const ROOMS = [[6, 4], [7, 4, 'green'], [8, 4, 'green'], [9, 4, 'gtube'], [7, 5, 'bigdome', 0], [8, 5, 'bigdome', 1], [8, 6, 'bigdome', 2], [7, 6, 'bigdome', 3]];
const PIPES = [['g1:out', 'g2:io'], ['g2:io', 'g3:in']];
const put = (id, k, x, y, more = {}) => `{const [w,h]=D.SIZE['${k}'];S.objs.push({id:${id},k:'${k}',big:0,x:${X + x},y:${Y + y},w,h,e:0,dust:0,...${JSON.stringify(more)}});S.nid=Math.max(S.nid,${id + 1});}`;
const crop = (c, more = {}) => ({ plot: { c, g: 0, m: 1, ...more } });
const farm = ({ gas = 100, scrub = {}, inj = {}, kind = 'injector', more = '', pipes = PIPES } = {}) => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.off={};for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:1});S.rocket='gone';S.rkt=0;S.crate=0;S.job=null;S.res=null;
  S.rooms=${JSON.stringify(ROOMS)};S.lock=[6,4,'W'];S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.wires=[];S.pipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.breed={};delete S.co2;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.t=60;S.fl=null;S.sw={lamps:1,melt:1,drip:1};S.nid=1;
  S.tech={gas:1,electro:1,gasmix:1,co2:1,co2b:1,atmo:1};S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;gm.cut=false;gm.paused=true;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  ${put(1, 'scrubber', 8, 36, { on: 1, ...scrub })}${put(2, 'gtank', 34, 34, gas ? { gas: { co2: gas } } : {})}${put(3, kind, 66, 40, { on: 1, ...inj })}${put(9, 'wtank', 8, 8)}${more}S.gasPipes=${JSON.stringify(pipes)};W.relayout();S.tankw={g9:20};
  gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';Object.assign(M.P,{in:null,x:${X + 28},y:${Y + 30},path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();U.hud();`);
// go(seconds, step, o): time passes by day with power, water and air. o.night, o.power and o.dry change that
const KIT = `const C=await import('/js/co2.js'),G=await import('/js/gas.js'),Q=await import('/js/plots.js'),A=await import('/js/atmo.js'),F=await import('/js/flows.js'),H=await import('/js/history.js'),o=id=>W.obj('g'+id),r3=v=>+v.toFixed(3)||0,co2=id=>o(id)?.gas?.co2||0,at=k=>S.co2?.[k]||0,
  go=(s,dt=.25,q={})=>{for(let i=0,n=Math.round(s/dt);i<n;i++){S.t=q.night?700:60;if(q.night)S.t=D.daylight?((()=>{let t=0;while(true){S.t=t;if(D.daylight()===0)return t;t+=10;}})()):700;S.power=S.core=q.power??20;S.air=S.bar=S.setbar=q.air??1;if(!q.dry)S.tankw={g9:20};M.sim(dt);H.logPower(dt);q.each?.();}};`;
const lab = code => ev(KIT + code);
const win = id => ev(`U.panel(null);gm.xmId=${id};U.panel('machine');U.hud()`);
const words = sel => ev(`U.hud();return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ').trim()`);
const saves = f => readFileSync(join(import.meta.dirname, 'saves', f + '.json'), 'utf8');

try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  // ---- projects and tables ----
  ok('two projects, optional and in this order', await ev(`return ['co2','co2b'].map(k=>[...D.TECH[k].slice(0,2),D.TECH[k][3],D.TECH[k][5],D.costOf(k)])`), [['Farming', 3, ['compost', 'green', 'gasmix'], 'Greenhouse gas', { sci2: 6, sci3: 6 }], ['Farming', 4, ['co2', 'alloys'], 'Advanced greenhouse gas', { sci3: 6, sci4: 6 }]]);
  ok('nothing else asks for them, and no recipe needs the machines', await ev(`return [Object.keys(D.TECH).filter(k=>k!=='co2b'&&D.TECH[k][3].some(q=>q==='co2'||q==='co2b')),D.RECIPES.filter(r=>r[3].some(c=>c.scrubber||c.injector||c.injectora)).length]`), [[], 0]);
  ok('every table knows the three machines, under Gas', await ev(`S.tech={};return ['scrubber','injector','injectora'].map(k=>[!!(D.ITEMN[k]&&D.INFO[k]&&D.PART[k]&&D.SIZE[k]&&D.canPlace(k)&&D.STK[k]),D.SPR[k].length===8&&D.SPR[k].every(l=>l.length===8&&[...l].every(c=>c==='.'||D.PAL[c])),D.ONE.includes(k),D.buildCat(k),D.gatesOf(k),D.known(k)])`), [['co2'], ['co2'], ['co2b']].map(g => [true, true, true, 'Gas', g, false]));
  ok('the Field Guide has a page, a lesson and no gaps', await ev(`const G=await import('/js/guide.js'),l=Object.values(G.helpBook()).flat();return [l.some(e=>e.id==='how:Greenhouse gas'),G.LES.some(l=>l[0]==='co2'),l.filter(e=>/undefined|NaN/.test(e.h)).map(e=>e.id)]`), [true, true, []]);

  // ---- the scrubber ----
  await farm({ gas: 0, inj: { on: 0 } }); ok('people give .04 units a second, and the scrubber uses power for that part only', await lab(`go(100);return [r3(co2(2)),C.scrubState(o(1)),r3(gm.draws.scrubber*60),r3(F.useNow('g1'))]`), [4, 'Capturing CO2', .4, .4]);
  const BIN = put(20, 'xcompost', 30, 6, { inv: { lettuce: 400 }, out: {}, prog: 0, pick: 'lettuce' }), BIN2 = put(21, 'xcompost', 8, 22, { inv: { lettuce: 400 }, out: {}, prog: 0, pick: 'lettuce' });
  await farm({ gas: 0, inj: { on: 0 }, more: BIN }); ok('a compost bin at work gives .1 more', await lab(`go(20);const a=co2(2);go(100);return [Math.abs(co2(2)-a-14)<.15,o(20).out.plantfood>0]`), [true, true]);
  await farm({ gas: 0, inj: { on: 0 }, more: BIN + BIN2 + put(22, 'scrubber', 30, 20, { on: 1 }) + put(23, 'scrubber', 30, 50, { on: 1 }), pipes: [PIPES[0], ['g22:out', 'g2:io'], ['g23:out', 'g2:io']] });
  ok('three scrubbers never take more than there is', await lab(`go(20);const a=co2(2);go(100);return [co2(2)-a<24.01,co2(2)-a>23.5,['g1','g22','g23'].map(id=>C.scrubState(W.obj(id)))]`), [true, true, ['Capturing CO2', 'Another scrubber takes all there is', 'Another scrubber takes all there is']]);
  await farm({ gas: 99.9, inj: { on: 0 } }); ok('it stops at a full tank and uses nothing then', await lab(`go(30);return [r3(co2(2)),C.scrubState(o(1)),gm.draws.scrubber||0]`), [100, 'The CO2 tank is full', 0]);
  await farm({ gas: 0, inj: { on: 0 }, scrub: { on: 0 } }); ok('switched off', await lab(`go(10);return [co2(2),C.scrubState(o(1))]`), [0, 'Switched off']);
  await farm({ gas: 0, inj: { on: 0 } }); ok('without breathable air nobody breathes out', await lab(`go(5,.25,{air:.3});return [co2(2)<.001,C.scrubState(o(1))]`), [true, 'Waits for air to breathe in your base']);
  await farm({ gas: 0, inj: { on: 0 }, pipes: [] }); ok('it says that it needs a pipe', await lab(`return C.scrubState(o(1))`), 'Needs a gas pipe on the CO2 outlet');
  await farm({ gas: 0, inj: { on: 0 }, more: `S.objs[1].gas={h2:40};` }); ok('it keeps out of a tank with another gas', await lab(`go(10);return [C.scrubState(o(1)),o(2).gas]`), ['There is hydrogen in the tank. Give CO2 a tank of its own', { h2: 40 }]);
  await farm({ gas: 0, inj: { on: 0 } }); ok('a blackout stops it', await lab(`go(20,.25,{power:0});return [co2(2)<.02,C.scrubState(o(1))]`), [true, 'No power']);

  // ---- the injector ----
  await farm({ scrub: { on: 0 } }); ok('it fills an empty greenhouse to 50% and stops: 2.5 units are gone from the tank and in the greenhouse', await lab(`go(30);const a=[r3(co2(2)),r3(at('7,4')),C.injectState(o(3))];go(300);return [...a,r3(co2(2)),r3(at('7,4')),r3(G.portFlow('g3:in'))]`), [97.5, 2.5, 'Holds 50% CO2', 97.5, 2.5, 0]);
  const BEDS = [0, 1].map(i => put(10 + i, 'deepbed', 60 + i * 26, 6, crop('potato'))).join('');
  for (const dt of [1 / 60, .25, 1]) {
    await farm({ scrub: { on: 0 }, more: BEDS });
    ok(`with plants it adds exactly what they use, in steps of ${dt.toFixed(3)} s`, await lab(`const each=()=>{for(const i of ['g10','g11']){const p=Q.spot(i).p;p.g=0;p.m=1;}};go(20,${dt},{each});const a=co2(2);go(100,${dt},{each});const u=.02*.5/(.75/1.1)*100;return [Math.abs(a-co2(2)-u)<.01,Math.abs(at('7,4')-2.5)<1e-6]`), [true, true]);
  }
  await farm({ gas: 30, scrub: { on: 0 }, more: BEDS }); ok('switching it off and on loses nothing: what leaves the tank is in the greenhouse or was used by plants', await lab(`let used=0;const l=[];for(let i=0;i<8;i++){if(i%2)delete o(3).on;else o(3).on=1;G.settleGas();for(let j=0;j<40;j++){const was=co2(2)+at('7,4');go(.25);const q=was-co2(2)-at('7,4');used+=q;l.push(q);}}return [Math.abs(30-co2(2)-at('7,4')-used)<1e-6,Math.min(...l)>-1e-9,Math.max(...l)<.02*.7*2*.25]`), [true, true, true]);
  await farm({ gas: 3, scrub: { on: 0 }, more: BEDS }); ok('an empty tank: the level goes down slowly, plants go on at their own speed and nothing dies', await lab(`go(10);const a=Q.airGain(Q.spot('g10').t,'potato');go(1500,.25,{each:()=>{const p=Q.spot('g10').p;if(p.g>=1){p.g=0;p.m=1;}}});const q=Q.spot('g10');return [r3(a),co2(2)<1e-6,C.injectState(o(3)),C.levelIn(C.placeOf(q.r))<.05,q.p.c,q.p.h??1]`), [.1, true, 'The CO2 inlet is empty', true, 'potato', 1]);
  await farm({ gas: 0, scrub: { on: 1 }, more: BEDS }); ok('fed by the scrubber alone', await lab(`go(200);const s=C.injectState(o(3));return [/CO2/.test(s),C.levelIn(C.places().get('7,4'))>.4]`), [true, true]);
  await farm({ kind: 'injectora', scrub: { on: 0 } }); ok('an advanced one starts at 75%, and a lower choice waits without letting gas out', await lab(`go(40);const a=r3(at('7,4'));o(3).level=100;go(40);const b=r3(at('7,4')),t=co2(2);o(3).level=50;go(40);return [a,b,r3(at('7,4')),t===co2(2),C.injectState(o(3))]`), [3.75, 5, 5, true, 'Waits until the level is down to 50%']);
  for (const [name, x, y, want] of [['a base room', 30, 6, false], ['a glass corridor', 56 * 3 + 22, 24, false], ['a greenhouse', 60, 8, true], ['the dome', 100, 90, true]]) { await farm({ scrub: { on: 0 }, more: `Object.assign(S.objs[2],{x:${X + x},y:${Y + y}});` }); ok(`in ${name}: ${want ? 'works' : 'says where it belongs'}`, await lab(`go(5);return [/^(Holds|Filling)/.test(C.injectState(o(3))),/^Only works in a greenhouse/.test(C.injectState(o(3)))]`), [want, !want]); }
  await farm({ scrub: { on: 0 }, more: put(4, 'injector', 100, 90, { on: 1 }), pipes: [...PIPES, ['g2:io', 'g4:in']] }); ok('every greenhouse and the dome have a level of their own, and a dome takes four times as much', await lab(`go(120);return [S.co2,C.levelIn(C.places().get('8,6')),C.levelIn(C.places().get('8,4')),C.places().has('9,4'),C.allPlaces().map(p=>p.name)]`), [{ '7,4': 2.5, '7,5': 10 }, .5, 0, false, ['Greenhouse 1', 'Greenhouse 2', 'Glass dome 1']]);

  // ---- growth ----
  const SPOTS = put(10, 'slim', 60, 6, crop('lettuce')) + put(11, 'slim', 116, 6, crop('lettuce')) + put(12, 'slim', 6, 60 - 8, crop('lettuce'));
  await farm({ scrub: { on: 0 }, more: SPOTS }); ok('10% faster in its own greenhouse only, day and night, with water to match', await lab(`go(12);const f=q=>['g10','g11','g12'].map(i=>{const p=Q.spot(i).p;p.g=0;p.m=1;}),r=()=>['g10','g11','g12'].map(i=>{const p=Q.spot(i).p;return [p.g,1-p.m];}),out=[];for(const night of [false,true]){f();go(20,.25,{night});const l=r();out.push(r3(l[0][0]/l[1][0]),r3(l[0][1]/l[1][1]),r3(l[1][0]/l[2][0]));}return out;`), [1.1, 1.1, 1.5, 1.1, 1.1, 1]);
  ok('the lamp and the drip pump use as much more, so a harvest costs the same', await lab(`return [r3(Q.useOf(Q.spot('g10').t,'lettuce')/Q.useOf(Q.spot('g11').t,'lettuce'))]`), [1.1]);

  // Every crop, soil, support, food and breeding, under both kinds of glass: how many times as fast as a garden bed by lamplight, with and without 20% more
  const table = await lab(`const l=[];for(const c of D.KEYS)for(const s in Q.SOIL){const t0=Q.SOIL[s],C1=D.CROPS[c];if(!!C1.tree!==!!t0.tree||t0.shallow&&(C1.deep||C1.vine||C1.held&&C1.vine))continue;for(const held of C1.held&&Q.canHold(t0)?[0,1]:[0])for(const fed of [0,1])for(const b of [0,3])for(const sun of [1,D.GLASS,D.PANES]){S.breed=b?{[c]:{fast:b}}:{};const t={...t0,...(held&&{held}),...(fed&&{fed:Q.FED})},a=Q.slowOf(t,c),z=Q.slowOf({...t,air:{up:.2,sun}},c);l.push({c,s,held,fed,b,sun,was:sun/a,now:sun/z,time:C1.time*a/sun,then:C1.time*z/sun});}}S.breed={};return l`);
  const top = [...table].sort((a, b) => b.was - a.was), CAP = 4;
  ok('no plant goes over the cap, none gets slower, and the bonus is never more than 20%', [table.length > 500, table.every(r => r.now <= CAP + 1e-9 || r.was > CAP && Math.abs(r.now - r.was) < 1e-9), table.every(r => r.now >= r.was - 1e-9 && r.now <= r.was * 1.2 + 1e-9), table.filter(r => r.was > CAP).length], [true, true, true, 0]);
  ok('everything that stays under the cap gets the whole 20%', table.filter(r => r.was * 1.2 <= CAP).every(r => Math.abs(r.now / r.was - 1.2) < 1e-9));
  const best = {}; for (const r of top) if (!best[r.c + r.s]) best[r.c + r.s] = r;
  if (process.argv[2]) console.log(Object.values(best).slice(0, 10).map(r => `  ${r.c} in ${r.s}: ${r.was.toFixed(2)}x, with CO2 ${r.now.toFixed(2)}x; ${r.time.toFixed(1)} s, then ${r.then.toFixed(1)} s`).join('\n'));

  // ---- refills: the fastest crops in play, live in frames and away ----
  const FAST = (c, s) => `for(const k of D.KEYS)S.up[k]=1;S.breed={${c}:{fast:3}};S.rooms=S.rooms.map(r=>r[2]==='bigdome'?[r[0],r[1],r[2],r[3],r[4]||'wood',1]:r);` + put(10, s, 100, 90, crop(c, { f: 1 })) + put(4, 'injectora', 140, 90, { on: 1, level: 100 });
  for (const [c, s] of [['potato', 'deepbed'], ['carrot', 'deepbed'], ['lettuce', 'watertray']]) {
    const got = [];
    for (const [gas, dt] of [[0, 1 / 60], [500, 1 / 60], [500, 1 / 144], [500, 1]]) {
      await farm({ gas: 0, scrub: { on: 0 }, inj: { on: 0 }, more: FAST(c, s) + put(5, 'gtank', 130, 66, gas ? { gas: { co2: 100 } } : {}), pipes: [['g5:io', 'g4:in']] });
      got.push(await lab(`go(60,.25,{each:()=>{const p=Q.spot('g10').p;p.g=0;p.m=1;}});const p=Q.spot('g10').p;p.g=0;p.m=0;const x=D.sunOf(Q.spot('g10'))/Q.slowOf(Q.spot('g10').t,'${c}');let n=0,t=0;${dt === 1 ? 'gm.away=true;' : ''}while(p.g<1&&t<400){const was=p.m;go(${dt},${dt});if(p.m>was)n++;t+=${dt};}gm.away=false;return {n,t,sun:D.sunOf(Q.spot('g10')),x}`));
    }
    if (process.argv[2]) console.log(' ', c, JSON.stringify(got));
  ok(`${c} in a ${s} with every bonus: the same refills as without CO2, live and away`, [got.map(g => g.n), got.every(g => g.sun === 1.75), got.slice(1).every(g => g.x <= CAP + 1e-9 && Math.abs(g.t - got[1].t) <= 1.01), got[1].t < got[0].t / 1.15], [Array(4).fill(got[0].n), true, true, true]);
  }
  ok('the fastest harvest still leaves a picker and a sower time for two places each', await ev(`const P=await import('/js/picker.js'),Z=await import('/js/sower.js');return [P.PICK_S,Z.SOW_S].every(s=>s*2<=${Math.min(...table.map(r => r.then))})`));

  // ---- eight hours away is the same as playing ----
  const LONG = { gas: 40, more: BEDS + BIN };
  const long = async dt => { await farm(LONG); return lab(`${dt === 1 ? 'gm.away=true;' : ''}let used=0;go(600,${dt},{each:()=>{for(const i of ['g10','g11']){const p=Q.spot(i).p;if(p.g>=1){p.g=0;p.m=1;}}}});gm.away=false;return [co2(2),at('7,4')]`); };
  const live = await long(.05), away = await long(1); ok('time away gives the same gas as playing', live.map((v, i) => Math.abs(v - away[i]) < .3), [true, true]);

  // ---- moving, picking up, saving ----
  await farm({ scrub: { on: 0 } }); ok('a greenhouse that is taken away keeps its gas for the next injector, which uses that first', await lab(`go(30);const r=S.rooms;S.rooms=r.filter(q=>q[0]!==7||q[1]!==4);S.objs=S.objs.filter(q=>q.id!==3);W.relayout();go(1);const a={...S.co2},t=co2(2);S.rooms=r;W.relayout();const p={id:3,k:'injector',big:0,x:${X + 66},y:${Y + 40},w:12,h:10,e:0,dust:0,on:1};S.objs.push(p);S.gasPipes=${JSON.stringify(PIPES)};W.relayout();go(30);return [a,r3(at('7,4')),S.co2.kept||0,t===co2(2)]`), [{ kept: 2.5 }, 2.5, 0, true]);
  await farm({ kind: 'injectora', inj: { level: 100 } }); await lab(`go(20);S.air=S.bar=1`);
  ok('a save keeps the level, the setting and the history', await lab(`const s=V.merge(JSON.parse(JSON.stringify(S)));return [s.v,JSON.stringify(s.co2)===JSON.stringify(S.co2),s.objs.find(q=>q.id===3).level]`), [7, true, 100]);
  ok('nonsense in a save is dropped', await lab(`const f=(co2,level)=>{const d=JSON.parse(JSON.stringify(S));d.co2=co2;d.objs.find(q=>q.id===3).level=level;const s=V.merge(d);return [s.co2??null,s.objs.find(q=>q.id===3).level??null];};return [f('x',5),f([1],'a'),f({'7,4':-3,'8,4':1e9,kept:'q',__x:3,'1,1':null},75)]`), [[null, null], [null, null], [{ '8,4': 20 }, 75]]);
  for (const f of ['v219', 'v276']) ok(`a farm from ${f} opens with nothing changed`, await ev(`const d=${JSON.stringify(JSON.parse(saves(f)))},s=V.merge(JSON.parse(JSON.stringify(d)));return [s.v,s.objs.length===d.objs.length,'co2' in s]`), [7, true, false]);

  // ---- building and piping by mouse and finger ----
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); const hit = finger ? tap : click, who = finger ? 'finger' : 'mouse';
    const look = async (x, y) => { await ev(`gm.wire||U.panel(null);gm.panned=true;gm.camX=${x}-gm.VW/2;gm.camY=${y}-gm.VH/2;gm.ptr=null`); await settle(); await press(await ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`), finger); };
    await farm({ gas: 60, more: `S.objs=S.objs.filter(q=>q.k==='gtank'||q.k==='wtank');gm.paused=false;gm.touchy=${finger};S.bag={scrubber:1,injector:1,gpipe:2};`, pipes: [] });
    await ev(`gm.S.zm=gm.zT=${finger ? 1.6 : 2};(await import('/js/render.js')).size()`);
    for (const [k, x] of [['scrubber', 4], ['injector', 62]]) {
      await hit('#bbuild'); await hit(`[data-place="${k}"]`); await ev(`let ok=false;for(let y=4;y<46&&!ok;y+=4)for(let x=${x};x<${x + 40}&&!ok;x+=4){Object.assign(gm.NEW,{x:${X}+x,y:${Y}+y});ok=I.valid('new');}gm.arrD.ok=ok;U.placeCtx('new')`); await shot(`co2-ghost-${k}-${who}`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='${k}'))`);
    }
    ok(`${who}: both stand, switched off`, await lab(`return ['scrubber','injector'].map(k=>{const q=S.objs.find(o=>o.k===k);return [!!q,!!q?.on,gm.LINK.has('g'+q?.id)]})`), [[true, false, true], [true, false, true]]);
    for (const [k, port] of [['scrubber', 'out'], ['injector', 'in']]) {
      const [id, x, y] = await ev(`const q=S.objs.find(o=>o.k==='${k}');return [q.id,q.x+q.w/2,q.y+q.h/2]`), open = async () => { await ev(`gm.wire=null;U.panel(null)`); await look(x, y); await ev(`run(30,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); };
      await open(); await hit(`[data-x="gasAdd:${port}"]`); await look(X + 41.5, Y + 47.5); await ev(`run(30,()=>S.gasPipes.some(l=>l.includes('g${id}:${port}')))`);
      await open(); await hit('[data-x="gasFlip"]'); ok(`${who}: the ${k} is piped to the tank and switched on in its window`, await ev(`return [S.gasPipes.some(l=>l.includes('g${id}:${port}')&&l.includes('g2:io')),!!W.obj('g${id}').on]`), [true, true]); await ev(`U.panel(null)`);
    }
    ok(`${who}: and they work`, await lab(`go(30);return [C.scrubState(S.objs.find(o=>o.k==='scrubber')),C.injectState(S.objs.find(o=>o.k==='injector'))]`), ['Capturing CO2', 'Holds 50% CO2']);
  }
  await ev(`gm.touchy=false`);

  // ---- windows ----
  for (const phone of [false, true]) {
    if (phone) await screen(320, 568, true); else await screen(1440, 900, false); const who = phone ? 'phone' : 'desktop', hit = phone ? tap : click;
    await farm({ gas: 50, kind: 'injectora', more: BEDS + BIN + put(13, 'injector', 118, 40, { on: 1 }) + put(14, 'injector', 100, 90) + put(15, 'scrubber', 30, 20) }); await lab(`go(60);M.powerWatch()`);
    await win(3); await hit('[data-x="gasSet:level:100"]'); await lab(`go(20);U.hud()`); await shot(`co2-injector-${who}`);
    ok(`${who}: the level is chosen in the window`, [await ev(`return W.obj('g3').level`), /Holds 100% CO2/.test(await words('#mstat')), /up to 20% faster/.test(await words('#minv'))], [100, true, true]);
    await hit('[data-x="gasFlip"]'); ok(`${who}: switched off`, [await ev(`return !!W.obj('g3').on`), await words('#mstat p')], [false, 'Switched off']); await ev(`W.obj('g3').on=1`);
    await win(1); await shot(`co2-scrubber-${who}`); ok(`${who}: the scrubber tells where it comes from`, /People breathing.*Compost bins at work/.test(await words('#minv')));
    const tight = [];
    for (const id of [1, 3, 13, 14]) { await win(id); tight.push(...await ev(`const m=document.querySelector('#machine'),r=m.getBoundingClientRect(),l=[];if(m.scrollWidth>m.clientWidth+1)l.push('${id} scrolls sideways');for(const b of m.querySelectorAll('button,.meter')){const q=b.getBoundingClientRect();if(q.width&&(q.right>r.right+1||q.left<r.left-1))l.push('${id} '+b.innerText);if(b.matches('button.go,.gasseg button')&&q.width&&q.height<43.5)l.push('${id} low '+b.innerText);}return l`)); }
    ok(`${who}: nothing sticks out and buttons are big enough`, tight, []);
    await ev(`U.panel(null);U.panel('atmo');U.hud();document.querySelector('#atmoinfo [data-x="hist:co2|air:7,4"]')?.scrollIntoView({block:'center'})`); await sleep(80); await shot(`co2-monitor-${who}`);
    ok(`${who}: the monitor lists each greenhouse with something to read`, (await words('#atmoinfo')).match(/(Greenhouse|Glass dome) \d/g), ['Greenhouse 1', 'Greenhouse 2', 'Glass dome 1']);
    await hit('#atmoinfo [data-x="hist:co2|air:7,4"]'); await shot(`co2-history-${who}`); ok(`${who}: and shows how it changed, in percent`, [/Greenhouse 1/.test(await words('#histtitle')), /Now \d+%/.test(await words('#history'))], [true, true]);
    await ev(`U.panel(null);W.obj('g10').plot={c:'potato',g:.2,m:1};U.openMenu('room:7,4')`); ok(`${who}: the floor and a plant tell it too`, [/CO2 for plants ?100%, 20% faster/.test(await words('#ctx')), await ev(`U.openMenu('g10');return /CO2 ?20% faster/.test(document.querySelector('#ctx').innerText.replace(/\\s+/g,' '))`)], [true, true]);
    await ev(`U.hideCtx();U.panel('power');U.hud()`); ok(`${who}: the Power window has a row for it`, /CO2 scrubbers/.test(await words('#power'))); await ev(`U.panel(null)`);
  }
  await screen(1440, 900, false); await farm({ more: BEDS + put(13, 'injector', 118, 40) + put(14, 'injectora', 100, 90, { on: 1 }) + put(15, 'scrubber', 30, 20) + put(16, 'injectora', 140, 110, { on: 1 }), pipes: [...PIPES, ['g2:io', 'g14:in']] });
  await lab(`go(8);gm.S.zm=gm.zT=3;(await import('/js/render.js')).size();gm.panned=true;gm.camX=${X + 70}-gm.VW/2;gm.camY=${Y + 60}-gm.VH/2;U.hud()`); await sleep(400); await ev(`gm.panned=true;gm.camX=${X + 80}-gm.VW/2;gm.camY=${Y + 92}-gm.VH/2`); await sleep(200); await shot('co2-farm');
  ok('no errors in the page', errors, []);
} catch (e) { crash(e); }
await finish();
