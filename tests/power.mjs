// Power checks in headless Chromium: machines slow down when power is short, and prints and smelting can be cancelled.
// node tests/power.mjs [screenshot folder]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), shots = process.argv[2];
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p);
    const body = readFileSync(f);
    r.writeHead(200, { 'content-type': TYPE[extname(f)] || 'text/plain', 'cache-control': 'no-store' }).end(body);
  } catch { r.writeHead(404).end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/`, profile = mkdtempSync(join(tmpdir(), 'moonfarm-'));
const browser = spawn('chromium', ['--headless=new', '--mute-audio', '--disable-gpu', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank']);
// silent, and never left running: also not after Ctrl+C, a timeout or a crash
process.on('exit', () => browser.kill('SIGKILL'));
for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => process.exit(1));
const port = await new Promise((r, x) => { let s = ''; browser.on('error', x); browser.stderr.on('data', d => { s += d; const m = s.match(/127\.0\.0\.1:(\d+)\/devtools/); if (m) r(m[1]); }); });
const page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(t => t.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let n = 0, failed = 0; const wait = new Map(), errors = [];
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) wait.get(m.id)(m); else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text); };
const cdp = (method, params = {}) => new Promise(r => { wait.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
const ev = async code => {
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  // an empty 3-room base with the shelter far away; rooms span tiles 45..65 (x) and 38..44 (y), floor 46..64 by 39..43
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.job=null;S.sh.job=null;S.objs=[{id:900,k:'shelter',x:270,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  const power = `const kw=k=>k/60,sun=k=>{S.objs[0].x=180;},live=(s,each)=>{for(let i=0;i<s*20;i++){M.sim(.05);each&&each(i);}};`;

  // how fast things run
  ok('speed: full with enough, slower below 9 kWh, stop at 6, and what comes in goes to the reserve first', await ev(`const f=(p,s,u,c)=>+M.paceFor(p,s,u,.05,c).toFixed(2);return [f(20,0,1),f(1,2,1),f(7.5,0,1),f(7.5,.25,1),f(6,.25,1),f(5,.25,1),f(4,.25,1),f(6,.01,1),f(6,.04,1),f(6,.04,1,true),f(6.7,0,1,true),f(10,0,0)]`), [1, 1, .5, .75, .25, .13, 0, 0, .04, 0, .23, 1]);
  ok('one long step never eats the reserve', await ev(`return [8,6.2,20].map(p=>p-6-M.paceFor(p,0,6,8)*6*8>=-1e-9)`), [true, true, true]);
  const print = `S.wires=[['base','g900']];W.relayout();M.P.x=290;M.P.y=326;S.sh.job={id:'cable',t:8,n:1,done:0};S.sh.out={};gm.st='pod';`;
  const slow = await base(power + print + `S.power=6;gm.cut=false;let min=9,off=0;const t0=S.t;for(let i=0;i<12000&&S.sh.job;i++){M.sim(.05);min=Math.min(min,S.power);if(gm.lampsOff)off++;}return {done:!S.sh.job,sec:Math.round(S.t-t0),min:+min.toFixed(2),off,out:S.sh.out}`);
  console.log('     one print on the reactor alone, from 6 kWh:', slow.sec, 's'); ok('a print on the reactor alone keeps going, reserve stays', [slow.done, slow.off, slow.min >= 5.95, slow.out], [true, 0, true, { cable: 4 }]);
  ok('full battery: still 8 seconds', await base(print + `S.power=20;let n=0;while(S.sh.job&&n<999){M.sim(.05);n++;}return n/20<=8.1`));
  ok('power use matches the speed', await base(print + `S.power=7.5;M.sim(.05);return [Math.abs(gm.draws.print/1.2-gm.pace)<1e-9,gm.pace>.4&&gm.pace<.7]`), [true, true]);
  ok('no power coming in: slows, stops, and the reserve stays', await base(`S.objs=[];S.up.printer=1;S.off.print=0;S.job={id:'cable',t:8,n:9,done:0};W.relayout();S.power=11;const seen=[];for(let i=0;i<2400;i++){M.sim(.05);if(i%100===0)seen.push(gm.pace);}return [seen[0],gm.pace,seen.some(p=>p>0&&p<1),S.power>=5.9]`), [1, 0, true, true]);
  ok('furnace slows too', await base(`const f=obj(2,'xfurnace',432,320,{inv:{iron:2}});S.objs.shift();W.relayout();S.power=7.5;M.sim(.05);const p=gm.pace;return [p>.4&&p<.6,Math.abs(f.prog-.05*p/16)<1e-9]`), [true, true]);
  ok('the forecast agrees: slows down, air is safe', await base(print + `S.sh.job.n=5;S.power=20;M.sim(.05);const f=M.forecast();return [f.off>=8&&f.off<=20,f.dead]`), [true, null]);

  ok('machines waiting for room in the output use no power', await base(print + `S.sh.job=null;const f=obj(2,'xfurnace',432,320,{inv:{iron:9}}),p=obj(3,'xprinter',472,320,{out:{lettuce:512},job:{id:'cable',t:0,n:1,done:0}}),g=obj(4,'xfurnace',452,336,{inv:{iron:9},out:{ironbar:512},prog:1});W.relayout();S.power=6;gm.cut=false;M.sim(.05);const r=[gm.wants.print||0,+(gm.wants.furnace*60).toFixed(3),gm.pace>.8];g.out={};p.out={};M.sim(.05);return [...r,g.out,p.out]`), [0, 1.5, true, { ironbar: 1 }, { cable: 4 }]);
  ok('the forecast counts extra printers', await base(`S.objs=[];obj(2,'xprinter',432,320,{job:{id:'cable',t:8,n:1,done:0}});W.relayout();S.power=11;M.sim(.05);const f=M.forecast();return [f.off!==null&&f.off<=4,f.dead]`), [true, null]);
  ok('the forecast knows when a print is done', await base(`S.objs=[];obj(2,'xprinter',432,320,{job:{id:'cable',t:8,n:1,done:0}});W.relayout();S.power=20;M.sim(.05);return M.forecast().off`), null);

  // the shelter and the base are separate until a cable joins them
  const all = `const total=()=>+((S.core||0)+S.objs.reduce((t,o)=>t+(D.stores(o)?o.e||0:0),0)).toFixed(3);`;
  ok('no cable: the base stays dark next to a charged shelter', await base(all + `W.relayout();S.core=0;S.power=0;S.objs[0].e=15;const seen=new Set();for(let i=0;i<1200;i++){M.sim(.05);seen.add(gm.lampsOff);}U.hud();return [[...seen],gm.LINK.size,S.power,S.objs[0].e>17,M.powerState()[0]]`), [[true], 1, 0, true, 'No cable to a power source']);
  ok('its printer and furnace work without the base', await base(`W.relayout();S.core=0;S.power=0;S.objs[0].e=20;S.sh.job={id:'cable',t:8,n:1,done:0};S.sh.out={};S.sh.fin={iron:1};S.sh.fout={};for(let i=0;i<330;i++)M.sim(.05);const r=[S.sh.job,S.sh.out,S.sh.fout.ironbar,S.power,S.objs[0].e<12];S.sh.out={};S.sh.fout={};S.sh.fin={};return r`), [null, { cable: 4 }, 1, 0, true]);
  ok('heavy base work does not slow the shelter', await base(`S.power=4;S.objs[0].e=20;S.sh.job={id:'cable',t:8,n:1,done:0};S.sh.out={};obj(2,'xprinter',432,320,{job:{id:'cable',t:80,n:1,done:0}});W.relayout();S.power=7;S.objs[0].e=20;M.sim(.05);const r=[gm.pace<.6,gm.B.pace];S.sh.job=null;return r`), [true, 1]);
  ok('a cable joins them, nothing is lost', await base(all + `S.power=0;S.core=0;S.objs[0].e=15;obj(5,'bat',240,320,{e:30});S.wires=[['g900','g5']];W.relayout();const a=total(),n=gm.podNet.length;S.bag={cable:1};W.regrid(()=>S.wires.push(['base','g900']));const b=total();M.sim(.05);return [a,n,b,Math.round(S.power),D.powerCap(),gm.podNet,gm.lampsOff]`), [45, 2, 45, 45, 100, null, false]);
  ok('and taking it away splits them again', await base(all + `S.objs[0].e=20;S.wires=[['base','g900']];S.core=20;W.relayout();S.power=20;W.sync();W.regrid(()=>{S.wires=[];});return [total(),S.power,S.objs[0].e,!!gm.podNet]`), [20, 10, 10, true]);
  ok('an ice rig on the shelter works, and the HUD follows you', await base(`const q=(await import('/js/terrain.js')).region(0,0).nodes[0],keep=[q.x,q.y,q.m,q.k,q.dead];Object.assign(q,{k:'ice',dead:false,x:304,y:322,m:5});delete S.mined[q.id];S.objs[0].e=20;const m=obj(5,'miner',304,318);S.wires=[['g900','g5']];W.relayout();for(let i=0;i<140;i++)M.sim(.05);const r=[m.buf];[q.x,q.y,q.m,q.k,q.dead]=keep;delete S.mined[q.id];M.P.in='pod';M.P.x=290;M.P.y=326;U.hud();r.push(/Shelter/.test(U.powerChip()));M.P.in=null;M.P.x=24+56*7;M.P.y=80+56*4+30;r.push(/Base/.test(U.powerChip()));return r`), [1, true, true]);
  ok('first room: the shelter keeps its charge', await base(all + `S.rooms=[];S.objs[0].e=0;S.core=12;W.remap();W.relayout();const a=[S.power,gm.podNet,D.powerCap()];S.rooms=[[6,4]];W.remap();W.relayout();return [...a,S.power,S.objs[0].e,!!gm.podNet]`), [12, null, 20, 0, 12, true]);
  await base(`S.objs[0].e=15;S.power=0;S.core=0;S.t=D.DAY+40;M.P.x=240;M.P.y=330;gm.panned=true;gm.camX=330-gm.VW/2;gm.camY=338-gm.VH/2;for(let i=0;i<20;i++)M.sim(.05)`); await sleep(120); await shot('power-apart');

  // cancel
  ok('print in the shelter: open it with low power', await base(print + `S.sh.job={id:'cable',t:3,n:3,done:1};S.sh.mat={ironbar:5};S.power=7;M.sim(.05);gm.selR='cable';U.panel('craft');U.hud();return document.querySelector('#cdet').textContent`).then(t => /\d+ min/.test(t) && /printing at \d+% speed/.test(t))); await sleep(100); await shot('power-print');
  const cost = await ev(`return D.RECIPES.find(r=>r[0]==='cable')[3][0]`);
  await click('[data-x="pstop"]'); ok('cancel returns what is not printed', await ev(`return [S.sh.job,S.sh.mat]`), [null, Object.assign({ ironbar: 5 }, Object.fromEntries(Object.entries(cost).map(([k, n]) => [k, (k === 'ironbar' ? 5 : 0) + 2 * n])))]);
  ok('a second cancel does nothing', await ev(`U.guideAct;return !document.querySelector('[data-x="pstop"]')`));
  await base(print + `S.sh.mat={quartz:64*8};gm.selR='cable';U.panel('craft');`); await click('[data-x="pstop"]');
  ok('no room in the printer: into the backpack', await ev(`return [S.sh.mat,${some('S.bag')}]`), [{ quartz: 512 }, cost]);
  await base(`const p=obj(2,'xprinter',432,320,{recipe:'cable',job:{id:'cable',t:5,n:1,done:0}});W.relayout();gm.xmId=2;U.panel('machine')`); await click('#machine [data-x="pstop"]');
  ok('extra printer: cancel returns materials', await ev(`const p=S.objs.find(o=>o.id===2);return [p.job,p.inv]`), [null, cost]);
  await base(print+`S.sh.job=null;S.sh.fin={iron:7};S.sh.prog={furnace:.6};S.power=7;gm.st='pod';gm.xmId=null;gm.curM='furnace';M.sim(.05);U.panel('machine')`); await sleep(100); await shot('power-furnace'); await click('#machine [data-x="mstop"]');
  ok('furnace: cancel puts the ore in the backpack', await ev(`return [${some('S.sh.fin')},S.sh.prog.furnace,${some('S.bag')}]`), [{}, 0, { iron: 7 }]);
  await base(`const f=obj(2,'xfurnace',432,320,{inv:{iron:7}});W.relayout();gm.xmId=2;U.panel('machine')`); await click('#machine [data-x="mstop"]');
  ok('extra furnace: the same', await ev(`return [S.objs.find(o=>o.id===2).inv,${some('S.bag')}].map(o=>Object.fromEntries(Object.entries(o).filter(e=>e[1])))`), [{}, { iron: 7 }]);

  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(print + `S.sh.job={id:'cable',t:3,n:12,done:3};S.power=7;M.sim(.05);gm.selR='cable';U.panel('craft');`); await at('[data-x="pstop"]'); await sleep(100); await shot('phone-power-print');
  ok('phone: the button text fits', await ev(`const g=document.querySelector('.printbar .go');return g.scrollWidth<=g.clientWidth+1`)); await tap('[data-x="pstop"]'); ok('phone: cancel works', await ev(`return S.sh.job`), null);
  await base(print + `S.sh.job={id:'cable',t:8,n:12,done:3};S.power=20;gm.selR='cable';U.panel('craft');U.hud()`);
  { const p = await at('[data-x="pstop"]'); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await ev(`for(let i=0;i<40;i++)M.sim(.05);U.hud()`); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); }
  ok('a slow press survives the ticking countdown', await ev(`return S.sh.job`), null);
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
  await base(print + `S.sh.job={id:'cable',t:8,n:12,done:3};S.power=20;gm.selR='cable';U.panel('craft');U.hud()`);
  { const p = await at('[data-x="pstop"]'); await mouse('mousePressed', p); await ev(`for(let i=0;i<40;i++)M.sim(.05);U.hud()`); await mouse('mouseReleased', p); await sleep(120); }
  ok('the same with a mouse', await ev(`return S.sh.job`), null);
  // what a battery loses: 5% on the way in, once, and nothing after that. What is built in loses nothing
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false });
  const cells = `S.objs[0].x=2000;S.up.brush=1;S.setbar=1;S.bar=S.air=0;gm.genOn=false;const F=await import('/js/flows.js'),r4=v=>+v.toFixed(4),bat=(id,o={})=>obj(id,'bat',330+id,385,o),sun=id=>obj(id,'solar',350+id,385),rel=()=>W.relayout(),go=(s,dt=.05)=>{for(let t=0;t<s-1e-9;t+=dt)M.sim(dt);};`;
  ok('a battery on its own network keeps 95% of what its panel makes', await base(cells + `bat(1);sun(2);S.wires=[['g1','g2']];rel();S.t=180;let made=0;for(let i=0;i<1200;i++){M.sim(.05);made+=W.netInfo(gm.NETS.find(n=>n.includes('g1'))).gen*.05;}return [made>3,r4(W.obj('g1').e/made)]`), [true, .95]);
  ok('the store of the base loses nothing, a battery beside it 5% of its own share, small or large', await base(cells + `const l=[];for(const big of [null,0,1]){S.objs.length=1;sun(2);S.wires=[['base','g2']];if(big!==null){bat(1,{big});S.wires.push(['base','g1']);}rel();S.power=0;S.core=0;W.sync();S.t=180;let into=0,own=0;for(let i=0;i<200;i++){const e=S.power;M.sim(.05);into+=gm.net*.05;if(big!==null)own+=F.chargeNow(W.obj('g1'))*.05/60;}l.push(big===null?r4(S.power/into):[r4(W.obj('g1').e/own),r4(into-S.power-own*.05)]);}return l`), [1, [.95, 0], [.95, 0]]);
  ok('what is stored comes out whole', await base(cells + `bat(1);S.wires=[['base','g1']];rel();S.t=D.DAY+140;S.power=60;W.sync();S.up.printer=1;S.off.print=0;S.job={id:'cable',t:8,n:9,done:0};rel();S.power=60;let used=0;for(let i=0;i<200;i++){M.sim(.05);used+=gm.useNow*.05;}S.job=null;return [used>10,r4(60-S.power-used),r4(gm.S.objs.at(-1).e/S.power)]`), [true, 0, .75]);
  ok('the shelter beside a battery of its own follows the same rule', await base(cells + `S.objs[0].x=270;bat(1,{x:290,y:350});S.wires=[['g900','g1']];rel();S.objs[0].e=0;const e=()=>W.obj('g1').e+W.obj('g900').e;go(60);const want=3*80/(20+60/.95);return [r4(e()-want),F.chargeNow(W.obj('g1'))>0,r4(F.chargeNow(W.obj('g1'))+F.chargeNow(W.obj('g900')))]`), [0, true, 3]);
  ok('energy adds up at every frame rate and in steps of a second', await base(cells + `const l=[];for(const steps of [[1/60],[1/144],[.1,.013,.031],[1]]){S.objs.length=1;bat(1,{big:1});sun(2);sun(3);S.wires=[['base','g1'],['base','g2'],['base','g3']];rel();S.power=5;W.sync();S.t=30;let made=0,used=0,lost=0;for(let t=0,i=0;t<600;i++){const dt=steps[i%steps.length];M.sim(dt);t+=dt;made+=gm.genNow*dt;used+=gm.useNow*dt;lost+=F.baseLoss()/60*dt;}l.push([Math.abs(5+made-used-lost-S.power)<1e-6,lost>1,S.power<220]);}return l`), Array(4).fill([true, true, true]));
  ok('nothing is lost once all is full', await base(cells + `bat(1);sun(2);S.wires=[['base','g1'],['base','g2']];rel();S.power=80;W.sync();S.t=180;go(5);return [S.power,F.baseLoss(),F.chargeNow(W.obj('g1'))]`), [80, 0, 0]);
  ok('pedalling pays for what is used first, and only the rest is stored', await base(cells + `bat(1);S.wires=[['base','g1']];rel();const l=[];for(const busy of [0,1]){S.up.printer=1;S.off.print=0;S.job=busy?{id:'cable',t:8,n:1,done:0}:null;rel();S.power=30;W.sync();S.t=D.DAY+140;Object.assign(M.P,{cur:{k:'bike'},path:[],queue:[],need:9,act:0});M.update(.05);l.push(r4((S.power-30-gm.net*.05)/(.2*.05)),gm.net<0);}M.P.cur=null;S.job=null;return l`), [.962, false, 1, true]);
  ok('a buggy takes what the panels make first, without a loss', await base(cells + `S.buggy={x:300,y:480,dir:1,e:5,flat:0,items:{}};obj(5,'garage',290,440);bat(1,{e:20});sun(2);S.wires=[['g5','g1'],['g1','g2']];rel();S.t=180;let made=0;const e=()=>S.buggy.e+W.obj('g1').e,a=e();for(let i=0;i<200;i++){M.sim(.05);made+=W.netInfo(gm.NETS.find(n=>n.includes('g1'))).gen*.05;}const sum=e()-a-made;delete S.buggy;return [made>.9,sum>=-1e-6]`), [true, true]);
  ok('the forecast counts the loss: machines slow down when it says, after a day of charging', await base(cells + `bat(1);sun(2);sun(3);S.wires=[['base','g1'],['base','g2'],['base','g3']];const f=[0,1,2,3].map(i=>obj(10+i,'xfurnace',392+i*20,320)),fill=()=>{for(const o of f){o.inv={iron:5};o.out={};}};fill();rel();S.t=D.DAY-300;S.power=8;W.sync();gm.cut=false;M.sim(.05);const says=M.forecast().off;let t=0;while(t<D.CYCLE&&gm.pace>=.99){fill();M.sim(.05);t+=.05;}return [says>300,says<700,Math.abs(says-t)<=4]`), [true, true, true]);
  ok('time away charges the same', await base(cells + `const l=[];for(const away of [0,1]){S.objs.length=1;bat(1);sun(2);S.wires=[['base','g1'],['base','g2']];rel();S.power=5;W.sync();S.t=100;if(away)M.catchUp(120);else go(120);l.push(S.power);}return Math.abs(l[0]-l[1])<.05&&l[0]>10`));
  ok('loading a farm keeps the charge of every battery', await base(cells + `bat(1,{e:37.5});bat(3,{e:200,big:1});rel();const o=JSON.parse(JSON.stringify(S));return V.merge(o).objs.filter(o=>o.k==='bat').map(o=>o.e)`), [37.5, 200]);
  await base(cells + `bat(1);sun(2);S.wires=[['base','g1'],['base','g2']];rel();S.power=40;W.sync();S.t=180;go(1);U.openMenu('g1')`); await sleep(100); await shot('battery-menu');
  ok('the menu of a battery says what it keeps', await ev(`U.hud();return document.querySelector('#cstat').textContent.includes('Charging keeps95%')`));
  await ev(`U.hideCtx();U.panel('power');U.hud()`); await sleep(100); await shot('battery-power-window');
  ok('the power window shows the loss while charging, not when power is short', await ev(`const p=document.querySelector('#pinfo'),a=/Lost while charging\\s*batteries keep 95%/.test(p.textContent);S.t=D.DAY+140;for(let i=0;i<20;i++)M.sim(.05);S.up.printer=1;delete S.off.print;S.job={id:'cable',t:8,n:9,done:0};(await import('/js/world.js')).relayout();M.sim(.05);U.hud();const b=p.textContent.includes('Lost while');S.job=null;U.panel(null);return [a,b]`), [true, false]);
  // how far a cable goes
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await sleep(200);
  const pt = async (x, y) => { await ev(`gm.panned=true;gm.camX=260-gm.VW/2;gm.camY=360-gm.VH/2`); return ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`); };
  const poles = `Object.assign(M.P,{x:250,y:350});S.lockOff=0;S.lock=[6,4,'W'];S.objs.push({id:71,k:'pole',x:260,y:340,w:6,h:6,e:0,dust:0},{id:72,k:'pole',x:300,y:400,w:6,h:6,e:0,dust:0});S.wires=[['g900','g71'],['g71','g72']];W.relayout();`;
  const nets = `const net=()=>[gm.NETS.find(n=>n.includes('g900')).slice().sort(),gm.loose.size];`;
  ok('dragging a pole too far cuts the power at once', await base(poles + nets + `const a=net();I.startMove('g71');I.dragItem(60,420);const b=net();I.dragItem(264,344);return [a,b,net()]`), [[['g71', 'g72', 'g900'], 0], [['g900'], 2], [['g71', 'g72', 'g900'], 0]]);
  await base(poles + `I.startMove('g71');I.dragItem(120,420);U.hud()`); ok('it says so', await ev(`return document.querySelector('#goal').textContent`), '2 cables are too short. Press ✓ and they come loose, ✕ puts it back.');
  await pt(0, 0); await sleep(150); await shot('cable-too-short');
  ok('saving halfway keeps the old place', await ev(`gm.slot=gm.slot||1;V.save();const o=JSON.parse(V.slotRaw(gm.slot)).objs.find(o=>o.id===71);return [[o.x,o.y],S.objs.find(o=>o.id===71).x]`), [[260, 340], 120]);
  ok('✕ puts it back and the power returns', await ev(nets + `I.endMove(false);return net()`), [['g71', 'g72', 'g900'], 0]);
  ok('✓ takes the cables off and gives them back', await ev(nets + `I.startMove('g71');I.dragItem(120,420);I.endMove(true);return [S.wires,S.bag.cable,net()]`), [[], 2, [['g900'], 0]]);
  ok('a second move cannot leave the first one behind', await base(poles + `I.startMove('g71');I.dragItem(60,420);I.startMove('g72');I.endMove(false);return S.objs.find(o=>o.id===71).x`), 260);
  ok('a farm with stretched cables: they carry nothing', await base(poles + nets + `S.objs.find(o=>o.id===71).x=-300;W.relayout();return net()`), [['g900'], 2]);
  ok('energy stays the same while dragging back and forth', await base(poles + `S.objs.push({id:73,k:'bat',x:320,y:420,w:16,h:14,e:30,dust:0});S.wires.push(['g72','g73']);W.relayout();const sum=()=>Math.round(S.objs.reduce((t,o)=>t+(o.e||0),0)*1000)/1000,a=sum();I.startMove('g71');for(let i=0;i<10;i++){I.dragItem(60,420);I.dragItem(264,344);}I.endMove(false);return sum()===a`));
  ok('reach is as far as a cable goes', await base(poles + `const at=x=>W.reach({x,y:340,w:6,h:6},'g71').map(n=>n[0]);const s=S.objs[0],q=s.x+s.w/2-3;return [at(q-80).includes('g900'),at(q-120).length]`), [true, 0]);
  await base(poles + `S.bag={pole:1,cable:1};U.panel('build')`); await click('[data-place="pole"]'); await ev(`I.dragItem(330,350);U.hud()`); await pt(0, 0); await sleep(150); await shot('pole-ghost');
  await ev(`I.dragItem(-300,420);U.hud()`); ok('a pole out of reach warns you', await ev(`return document.querySelector('#goal').textContent.startsWith('No cable reaches this spot')`)); await click('[data-mv="0"]');
  await ev(`U.panel('build')`); await click('[data-wire]'); { const p = await pt(303, 402); await mouse('mousePressed', p); await mouse('mouseReleased', p); const q = await pt(350, 440); await mouse('mouseMoved', q, { buttons: 0, button: 'none' }); } await sleep(150); await shot('cable-range');
  await ev(`gm.wire={a:'base'}`); await sleep(150); await shot('cable-range-base'); await ev(`gm.wire=null`);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
