// The gas computer, in headless Chromium: project, placing one by mouse and finger, a second one refused, every rule, which rule wins and why, no flicker, what is kept for people, a blackout, pausing, picking up, saving, eight hours away against the same hours live, the forecast, power, words and a small phone.
// node tests/gas-computer.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, mouse, ok, shot, sleep, tap, touch } = await start();
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
const farm = (more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0,tank:0,brush:1});
  S.rooms=[[6,4],[7,4],[8,4],[9,4]];S.lock=[6,4,'S'];S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];delete S.gasRules;S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.les={};
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;gm.cut=false;gm.pace=1;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  for(const k of ['gas','electro','gasmix','fuelcell','gaspc'])S.tech[k]=1;W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';Object.assign(M.P,{in:null,x:${X0 + 196},y:${Y0 + 40},path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const spot = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
const reload = async () => { await ev(`V.save()`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click()`); await sleep(100); await zoom(2); };
const SIZES = { gtank: [14, 16], electrolyser: [24, 16], gmixer: [24, 16], fuelcell: [24, 16], wtank: [14, 16], bat: [16, 14], gaspc: [16, 16], solar: [25, 16], scrubber: [16, 12] };
const dev = (id, k, x, y, more = {}) => `S.objs.push(${JSON.stringify({ id, k, big: 0, x: X0 + x, y: Y0 + y, w: SIZES[k][0], h: SIZES[k][1], e: 0, dust: 0, ...more })});S.nid=Math.max(S.nid,${id + 1});`;
// Electrolyser 1 with water tank 10, hydrogen tank 2 and oxygen tank 3. Mixer 4 fills tank 5, fuel cell 6 uses the same gases. Computer 7. Everything is switched on by its own switch, unless on says otherwise. Paused: only the test makes time pass
const plant = ({ rows = [], h = 50, o = 50, f = 0, water = 20, on = [1, 4, 6], pc = {}, more = '' } = {}) => farm(`gm.paused=true;${dev(10, 'wtank', 6, 6)}${dev(1, 'electrolyser', 26, 6, { mode: 'always', ...(on.includes(1) ? { on: 1 } : {}) })}${dev(2, 'gtank', 60, 6, { gas: h ? { h2: h } : {} })}${dev(3, 'gtank', 80, 6, { gas: o ? { o2: o } : {} })}
  ${dev(4, 'gmixer', 104, 6, on.includes(4) ? { on: 1 } : {})}${dev(5, 'gtank', 136, 6, { gas: f ? { fuel: f } : {} })}${dev(6, 'fuelcell', 60, 28, on.includes(6) ? { on: 1 } : {})}${dev(30, 'bat', 60, 76)}${dev(7, 'gaspc', 196, 6, { rows, ...pc })}${more}
  S.wires=[['base','g30']];S.pipes=[['g10','g1'],['g10','g6']];S.gasPipes=[['g1:h2','g2:io'],['g1:o2','g3:io'],['g4:h2','g2:io'],['g4:o2','g3:io'],['g4:fuel','g5:io'],['g6:h2','g2:io'],['g6:o2','g3:io']];W.relayout();S.tankw={g10:${water}};(await import('/js/gas.js')).settleGas()`);
const KIT = `const G=await import('/js/gas.js'),C=await import('/js/fuel-cell.js'),E=await import('/js/electro.js'),X=await import('/js/gas-mix.js'),P=await import('/js/gas-pc.js'),N=await import('/js/units.js'),A=await import('/js/water.js'),o=id=>W.obj('g'+id),c=o(7),r6=v=>+v.toFixed(6)||0,has=(id,k)=>o(id).gas?.[k]||0,
  charge=p=>{const c=D.powerCap();S.power=p;S.core=p*20/c;for(const q of S.objs)if(q.k==='bat')q.e=p*D.capOf(q)/c;gm.cut=p===0;gm.lampsOff=p===0;gm.pace=p?1:0;},
  step=(dt=.05,p=80)=>{S.air=S.bar=S.setbar=1;if(p!==null)charge(p);M.sim(dt);},go=(s,p=80,f)=>{for(let i=0;i<Math.round(s*20);i++){step(.05,p);f?.(i);}},on=(...l)=>l.map(id=>P.runs(o(id))),st=i=>P.ruleState(c,i),tags=()=>[0,...c.rows.map((r,i)=>i+1)].map(i=>st(i).tag),
  win=id=>{U.panel(null);gm.xmId=id;U.panel('machine');U.hud();return document.querySelector('#machine').innerText.replace(/\\s+/g,' ');};`;
const gas = code => ev(KIT + code);
const LOAD = [0, 1, 2, 3].map(i => `S.objs.push({id:${40 + i},k:'xfurnace',big:0,x:${X0 + 112 + i * 22},y:${Y0 + 34},w:18,h:14,e:0,dust:0,inv:{iron:1e6},out:{},prog:0});S.nid=50;`).join(''); // 6 kW in all
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const fill = (n, at = 2, g = 'h2') => ({ k: 'fill', gas: g, at, n }), keep = (n, at = 3, g = 'o2') => ({ k: 'keep', gas: g, at, n });

try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);
  // ---- project, tables and words ----
  ok('Tier 4, after Gas mixing', await ev(`const t=D.TECH.gaspc;return [t[0],t[1],t[3],D.costOf('gaspc'),t[5]]`), ['Industry', 4, ['gasmix'], { sci3: 6, sci4: 6 }, 'Gas automation']);
  ok('every table knows it, and it waits for the project', await ev(`const k='gaspc';return [!!(D.ITEMN[k]&&D.INFO[k]&&D.PART[k]&&D.SIZE[k]&&D.canPlace(k)&&D.STK[k]&&D.TAG[k]),D.SPR[k].length===8&&D.SPR[k].every(l=>l.length===8&&[...l].every(c=>c==='.'||D.PAL[c])),D.ONE.includes(k),D.gatesOf(k),D.RECIPES.filter(r=>r[0]===k).map(r=>r[3])]`),
    [true, true, true, ['gaspc'], [[{ ironbar: 4, copperbar: 4, wafer: 8, glass: 2, talloy: 2 }]]]);
  ok('nothing needs it: no project, recipe or mission', await ev(`const G=await import('/js/guide.js');return [Object.keys(D.TECH).filter(k=>D.TECH[k][3].includes('gaspc')),D.RECIPES.filter(r=>r[3].some(c=>c.gaspc)).length,G.MI.filter(m=>/gas computer/i.test(m.map(String).join(' '))).length]`), [[], 0, 0]);
  ok('the Field Guide has a page and a lesson with the numbers of the game', await gas(`const l=Object.values((await import('/js/guide.js')).helpBook()).flat(),f=i=>l.find(e=>e.id===i).h.replace(/<[^>]*>/g,' ').replace(/\\s+/g,' '),t=f('how:Gas computer')+f('les:gaspc');return [t.includes(N.energyText(P.LIFE.low)),t.includes('up to 8 rules'),/undefined|NaN|\\[object/.test(t)]`), [true, true, false]);

  // ---- placed and used the way a player does ----
  for (const finger of [false, true]) {
    const who = finger ? 'phone' : 'desktop', hit = finger ? tap : click;
    await screen(finger ? 320 : 1440, finger ? 640 : 900, finger); await zoom(finger ? 1.6 : 2);
    await plant({ h: 30 }); await ev(`gm.paused=false;gm.touchy=${finger};S.objs=S.objs.filter(o=>o.k!=='gaspc');W.relayout();S.bag={gaspc:2};U.hud()`);
    await hit('#bbuild'); await hit('[data-place="gaspc"]'); await shot(`ghost-${who}`);
    await ev(`Object.assign(gm.NEW,{x:${X0 + 196},y:${Y0 + 8}});gm.arrD.ok=I.valid('new');U.placeCtx('new')`); await hit('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='gaspc'))`);
    const id = await ev(`return S.objs.find(o=>o.k==='gaspc').id`);
    ok(`${who}: it stands, works without a cable or pipe and has only its first rule`, await gas(`const q=o(${id});go(.1);return [q.rows,P.works(q),P.ruleState(q,0).tag]`), [[], true, 'Resting']);
    ok(`${who}: a second one is refused with a clear message`, await ev(`document.querySelectorAll('.float,.toast').forEach(e=>e.remove());I.startPlace('gaspc');return [!!gm.NEW,S.bag.gaspc,/has a gas computer already/.test(document.body.innerText)]`), [false, 1, true]);
    await ev(`U.panel(null);gm.panned=true;const r=W.item('g${id}');gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2`); await sleep(60);
    const p = await spot(...await ev(`const r=W.item('g${id}');return [r.x+r.w/2,r.y+r.h/2]`));
    if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
    await ev(`run(30,()=>document.querySelector('#machine').classList.contains('on'))`); await sleep(60); await shot(`empty-${who}`);
    ok(`${who}: a press opens its window`, /Gas computer/.test(await text('#machine')) && /Life support first/.test(await text('#machine')), true);
    await hit('[data-x="gpadd:fill"]'); await hit('[data-x="gpn:-10"]');
    ok(`${who}: a rule is added with the tank that fits, and its amount changed`, await ev(`return W.obj('g${id}').rows.map(({m,...r})=>r)`), [{ k: 'fill', gas: 'h2', n: 90, at: 2 }]);
    await hit('[data-x="gpset:gas:o2"]'); ok(`${who}: another gas takes another tank`, await ev(`const r=W.obj('g${id}').rows[0];return [r.gas,r.at]`), ['o2', 3]);
    await hit('[data-x="gpset:gas:h2"]'); await shot(`edit-${who}`); await hit('[data-x="gpadd:power"]'); await hit('[data-x="gpset:who:electrolyser"]'); await hit('[data-x="gpn:10"]'); await hit('[data-x="gpup:1"]');
    ok(`${who}: ▲ makes a rule more important`, await ev(`return W.obj('g${id}').rows.map(r=>[r.k,r.who||'',r.n])`), [['power', 'electrolyser', 90], ['fill', '', 90]]);
    for (const k of ['water', 'night', 'keep', 'fill', 'power']) await hit(`[data-x="gpadd:${k}"]`);
    ok(`${who}: 8 rules with life support, and no more`, await ev(`return [W.obj('g${id}').rows.length,document.querySelectorAll('#machine [data-x^="gpadd"]').length,/Rules 8\\/8/.test(document.querySelector('#machine').innerText)]`), [7, 0, true]);
    await sleep(120); await shot(`full-${who}`);
    ok(`${who}: life support cannot be moved or removed, every button is big enough and nothing sticks out`, await ev(`const m=document.querySelector('#machine'),b=[...m.querySelectorAll('button[data-x]')].filter(e=>e.offsetParent&&!/^(hist|range)/.test(e.dataset.x)&&(e.offsetHeight<44||e.offsetWidth<44)),w=[...m.querySelectorAll('*')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>innerWidth+1);return [m.querySelector('.gplife button')===null,b.map(e=>e.dataset.x),w.length,/undefined|NaN/.test(m.innerText)]`), [true, [], 0, false]);
    await hit('[data-x="gpdel:6"]'); await hit('[data-x="gpoff"]'); ok(`${who}: removing and pausing`, await gas(`const q=o(${id});return [q.rows.length,q.off,P.gasPcText(q)]`), [6, 1, 'Paused']);
    await ev(`U.panel(null);document.querySelectorAll('.float').forEach(e=>e.remove())`); await sleep(60); await shot(`base-${who}`);
  }
  await screen(1440, 900, false); await zoom(2);

  // ---- the rules, one by one ----
  await plant({ rows: [fill(60)], on: [] });
  ok('keep hydrogen at 60: the electrolyser starts below it, although its own switch is off', await gas(`go(1);const a=[on(1),st(1).tag];go(120);const top=has(2,'h2');return [a,on(1),st(1).tag,top>=60&&top<61,!!o(1).on]`), [[[true], 'Active'], [false], 'Resting', true, false]);
  await plant({ rows: [keep(40)], on: [4], h: 90, o: 42 });
  ok('keep at least 40 oxygen: the mixer stops there and starts again only a little above', await gas(`go(60);const a=[has(3,'o2')>39.9&&has(3,'o2')<=40,on(4),st(1).tag];o(3).gas.o2=41;go(12);const b=on(4);o(3).gas.o2=44;go(10.5);return [...a,b,on(4)]`), [true, [false], 'Active', [false], [true]]);
  await plant({ rows: [{ k: 'power', who: 'gmixer', n: 80 }], on: [4], h: 90, o: 90 });
  ok('make fuel only above 80%: it waits below, and starts again 5% higher', await gas(`const k=D.powerCap()/100,l=[];for(const p of [90,79,82,86]){go(11,p*k);l.push(on(4)[0]);}return [l,P.ruleText(c.rows[0])]`), [[true, false, false, true], 'Make fuel mixture only when the batteries are above 80%']);
  await plant({ rows: [{ k: 'water', n: 25 }], on: [1], h: 0, o: 0 });
  ok('stop electrolysis below 25% water', await gas(`const cap=A.capIn(A.supplyOf('g1')),l=[];for(const p of [40,24,28,31]){S.tankw.g10=cap*p/100;for(let i=0;i<220;i++){S.tankw.g10=cap*p/100;step();}l.push(on(1)[0]);}return l`), [true, false, false, true]);
  await plant({ rows: [{ k: 'night' }], on: [], h: 90, o: 90, water: 2, more: LOAD });
  ok('backup power at night: the fuel cell works in the dark, by day its own switch counts', await gas(`S.t=60;go(.1,40);const a=[on(6)[0],gm.cellNow>0];S.t=D.DAY+200;S.power=40;gm.genNow=0;step(.05,40);step(.05,40);return [a,on(6)[0],C.cellMode(o(6)),C.ownMode(o(6)),gm.cellNow>0]`), [[false, false], true, 'night', 'emergency', true]);

  // ---- order, words and no flicker ----
  await plant({ rows: [keep(80), fill(50, 5, 'fuel')], on: [], h: 90, o: 60 });
  ok('rules that disagree: the higher one wins and the screen says which', await gas(`go(1);return [on(4),tags(),st(2).t,P.orderText(o(4))]`), [[false], ['Resting', 'Active', 'Overruled'], '0 now, so gas mixer #4 is on. Rule 2 wins at gas mixer #4', 'Rule 2 keeps it off: Keep at least 80 oxygen']);
  ok('the other way round the other one wins', await gas(`P.raiseRule(c,1);go(11);return [on(4),/Rule 2 wins at gas mixer #4/.test(st(2).t)]`), [[true], true]);
  await plant({ rows: [fill(50, 5, 'fuel'), keep(50, 2, 'h2'), fill(50), { k: 'power', who: 'electrolyser', n: 80 }], on: [], h: 52, o: 90 });
  ok('rules that work against each other for two minutes: nothing flickers', await gas(`const last={},turns={1:[],4:[]};go(120,null,i=>{charge(D.powerCap()*(.8+.01*Math.sin(i)));for(const id of [1,4]){const v=on(id)[0];if(id in last&&last[id]!==v)turns[id].push(i/20);last[id]=v;}});const gaps=Object.values(turns).flatMap(l=>l.slice(1).map((t,i)=>t-l[i]));return [gaps.every(g=>g>=1),Object.values(turns).every(l=>l.length<=24)]`), [true, true]);

  // ---- life support, and what is kept ----
  await plant({ rows: [fill(90), fill(90, 5, 'fuel')], h: 40, o: 60 });
  ok('little power: industry waits, fuel cells do not, and it goes on at 13 kWh', await gas(`go(11,8);const a=[on(1,4,6),st(0).tag,tags().slice(1)];go(11,12);const b=on(1,4);go(11,14);return [a,b,on(1,4)]`), [[[false, false, true], 'Active', ['Overruled', 'Overruled']], [false, false], [true, true]]);
  ok('low pressure: nothing takes oxygen, and electrolysis goes on', await gas(`charge(80);S.air=S.bar=.8;S.setbar=1;delete c.wait;P.steer(.05);return [on(1,4,6),st(0).tag,/oxygen/.test(st(0).t)]`), [[true, false, true], 'Active', true]);
  await plant({ rows: [fill(90)], h: 0, o: 0, water: 6 });
  ok('no rule reaches the water that is kept', await gas(`const k=E.waterKept(o(1),A.supplyOf('g1'));go(300);return [k>0,S.tankw.g10>=k-1e-6]`), [true, true]);
  await plant({ rows: [fill(90, 5, 'fuel')], h: 90, o: 60, more: `S.objs.push({id:8,k:'gvent',big:0,x:${X0 + 92},y:${Y0 + 32},w:12,h:10,e:0,dust:0,keep:50});S.nid=9;` });
  ok('no rule reaches the oxygen that is kept for the air', await gas(`S.gasPipes.push(['g8:in','g3:io']);G.settleGas();go(240);return [G.gasNet('g8:in')===G.gasNet('g3:io'),has(5,'fuel')>0,has(3,'o2')>=50-1e-6]`), [true, true, true]);

  // ---- without power, paused, picked up ----
  await plant({ rows: [{ k: 'power', who: 'gmixer', n: 80 }, fill(90)], on: [4], h: 40, o: 60, f: 10 });
  ok('a blackout: every machine is back on its own switch, and the rules come back by themselves', await gas(`go(1,50);const a=on(1,4);charge(0);P.steer(.05);const b=[on(1,4),P.gasPcText(c),st(1).tag];go(11,50);return [a,b,on(1,4)]`), [[true, false], [[false, true], 'No power', 'Waiting'], [true, false]]);
  ok('paused the same', await gas(`c.off=1;go(1,50);const a=[on(1,4),gm.wants.gaspc||0];delete c.off;go(1,50);return [a,on(1,4)]`), [[[false, true], 0], [true, false]]);
  ok('it uses .5 kW, and nothing without machines', await gas(`const a=r6(gm.wants.gaspc*60);S.objs=S.objs.filter(o=>![1,4,6].includes(o.id));W.relayout();go(.2);return [a,gm.wants.gaspc||0]`), [.5, 0]);
  await plant({ rows: [fill(70), { k: 'night' }], on: [] });
  ok('picked up it keeps its rules for the next one, and gives nothing else', await gas(`go(1);U.use('g7','take');P.steer(.05);const a=[S.bag.gaspc,S.gasRules.length,on(1)];const n={id:50,k:'gaspc',big:0,x:${X0 + 196},y:${Y0 + 6},w:16,h:16,e:0,dust:0};P.takeRules(n);return [a,n.rows.map(({m,...r})=>r),S.gasRules||null]`), [[1, 2, [false]], [fill(70), { k: 'night' }], null]);

  // ---- saves ----
  await plant({ rows: [fill(70), { k: 'power', who: 'gmixer', n: 60 }], pc: { off: 1 } }); await reload();
  ok('it comes back from a save as it was', await ev(`const q=W.obj('g7');return [q.off,q.rows.map(({m,...r})=>r)]`), [1, [fill(70), { k: 'power', who: 'gmixer', n: 60 }]]);
  const BAD = [{ k: 'constructor' }, null, 5, { k: 'fill', gas: 'gold', n: 5 }, fill(1e9), { k: 'keep', gas: 'o2', n: 'x' }, { k: 'power', who: 'bed', n: 50 }, { k: 'water', n: 3 }, { k: 'water', n: 50 }, { k: 'night', n: 4 }, ...Array(9).fill(keep(9, 999))];
  await plant(); ok('a damaged save is put right', await gas(`const s=JSON.parse(JSON.stringify(S));Object.assign(s.objs.find(q=>q.id===7),{rows:${JSON.stringify(BAD)},wait:{x:1,1:1e9,4:'no'},m:['oops'],off:'yes',w:3});s.gasRules='no';const m=V.merge(s),q=m.objs.find(q=>q.id===7);return [q.rows.length,q.rows.slice(0,3).map(r=>[r.k,r.n||0]),q.m||null,q.wait,q.off,q.w,m.gasRules||null]`), [7, [['fill', 99999], ['water', 10], ['night', 0]], null, { 1: 10 }, 1, 16, null]);
  await plant({ rows: [keep(9, 999)] }); ok('a rule without its tank asks for another one', await gas(`go(1);return st(1)`), { tag: 'Check', t: 'Its tank is gone. Choose another one' });

  // ---- eight hours away follow the rules ----
  const AWAY = { rows: [fill(60), keep(30), { k: 'night' }], on: [4], h: 50, o: 50, water: 24, more: [0, 1, 2, 3].map(i => dev(20 + i, 'solar', 100 + i * 30, 90)).join('') };
  const span = run => gas(`S.wires=[['base','g30'],['base','g20'],['g20','g21'],['g21','g22'],['g22','g23']];W.relayout();charge(60);S.t=60;let least=99,most=0;const see=()=>{least=Math.min(least,has(3,'o2'));most=Math.max(most,has(2,'h2'));};${run}return [has(2,'h2'),has(3,'o2'),has(5,'fuel'),least,most,P.works(c)]`);
  await plant(AWAY); const night = await span(`M.catchUp(8*3600);see();`);
  ok('eight hours away: fuel is made and oxygen stays above 30', [night[2] > 5, night[1] >= 28.5, night[5]], [true, true, true]);
  await plant({ ...AWAY, f: 100, h: 30, o: 30, rows: [fill(60), { k: 'power', who: 'gmixer', n: 90 }] }); const calm = await span(`M.catchUp(8*3600);see();`);
  ok('and hydrogen ends at 60, not at the 100 its tank can hold', calm[0] >= 57 && calm[0] <= 61.5, true);
  // the first hour in more detail, away, away in small steps, and live, where people use power for their air too, so the fuel cell burns a little more at night
  await plant(AWAY); const away = await span(`gm.away=true;for(let i=0;i<3600;i++){M.sim(1);see();}gm.away=false;`);
  await plant(AWAY); const live = await span(`for(let i=0;i<36000;i++){S.air=S.bar=1;M.sim(.1);see();}`);
  await plant(AWAY); const fine = await span(`gm.away=true;for(let i=0;i<36000;i++){M.sim(.1);see();}gm.away=false;`);
  ok('an hour away and the same hour live keep to the rules at every moment', [away, live].map(l => [l[3] >= 28.5, l[4] <= 61.5]), [[true, true], [true, true]]);
  ok('how large the steps are makes no difference, and live ends close to it', [[0, 1, 2].map(i => Math.abs(away[i] - fine[i]) < 3), [0, 1, 2].map(i => Math.abs(away[i] - live[i]) < 15)], [[true, true, true], [true, true, true]]); if (process.env.SAY) console.log(...[night, calm, away, fine, live].map(l => '\n' + l.map(v => typeof v === 'number' ? v.toFixed(1) : v).join(' ')));
  await plant({ rows: [{ k: 'night' }], on: [], h: 90, o: 90, water: 2, more: LOAD });
  ok('the forecast counts the backup power of tonight', await gas(`go(.1,30);const a=M.forecast();c.off=1;go(.1,30);const b=M.forecast();return JSON.stringify(a)!==JSON.stringify(b)`), true);

  // ---- the windows of the machines, and the picture ----
  await plant({ rows: [{ k: 'power', who: 'gmixer', n: 80 }, { k: 'night' }], on: [4, 6], h: 90, o: 90 });
  ok('a machine tells that the computer stopped it and how its own switch stands', await gas(`go(1,50);const t=win(4);return [/Stopped by the gas computer/.test(t),/Rule 2 keeps it off/.test(t),/Its own switch is on/.test(t),/Switch it off/.test(t)]`), [true, true, true, true]);
  await shot('mixer'); ok('and the window lists the machines it can switch', await gas(`const t=win(7);return [/Electrolyser #1: off/.test(t),/Gas mixer #4: off/.test(t),/Fuel cell #6: on/.test(t)]`), [true, true, true]); await shot('window');
  ok('no errors in the page', errors, []);
} catch (e) { await crash(e); }
await finish();
