// Data links in machines: printing from the storage, cancelling, keeping a furnace supplied, sending back, power, moving, saving and the windows.
// Run: node tests/data-machines.mjs [folder for screenshots]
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

const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });

// a base of three rooms with the player inside; b = the backpack
const base = readFileSync(join(import.meta.dirname, 'drives.mjs'), 'utf8').match(/^const base = `(.*)`;$/m)[1];
// a controller (1), a rack (2) with one drive, the printer of the base with a data link (10), and a loose furnace (5) with one (11).
// have(items) fills the drive, all(k) counts one item everywhere, sim(seconds) lets time pass with enough power
const net = `${base}const G=await import('/js/digital.js'),N=await import('/js/datanet.js'),X=await import('/js/machines.js'),K=await import('/js/mach-link.js'),Y=await import('/js/digital-ui.js');
S.objs.push({id:1,k:'dctrl',x:376,y:328,w:16,h:16},{id:2,k:'drack',x:400,y:336,w:16,h:16,bays:[1,null,null,null]},{id:5,k:'xfurnace',x:464,y:320,w:18,h:13,inv:{},out:{},inList:[],outList:[],prog:0});
S.nid=20;S.drives={1:{tier:'disk1',items:{}}};S.nextDrive=2;S.up.printer=1;delete S.off.print;S.pos.print=[432,336];S.job=S.loop=S.res=null;S.out={};S.mat={};S.matInv=[];S.outInv=[];S.tech={digital:1,dataio:1,dlink:1,autop:1,solar:1};
S.mlinks=[K.newLink(10,'print'),K.newLink(11,'g5')];S.wires=[['g1','base']];S.dataLinks=[['g1','g2'],['g2','g10'],['g10','g11']];S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));gm.craftN=1;W.applyPos();W.relayout();
const sim=(s,h=.05,p=20)=>{for(let i=0;i<Math.round(s/h);i++){S.power=p;M.sim(h);}},items=S.drives[1].items,have=o=>{Object.assign(items,o);N.relinkData();},l=S.mlinks[0],f=S.mlinks[1],fur=S.objs[2],full=o=>Object.fromEntries(Object.entries(o).filter(e=>e[1]));
const cost=D.RECIPES.find(r=>r[0]==='solar')[3][0],all=k=>(items[k]||0)+(S.mat[k]||0)+(S.out[k]||0)+(S.bag[k]||0)+(S.job?cost[k]*((S.job.n||1)-(S.job.done||0)):0),need=n=>Object.fromEntries(Object.keys(cost).map(k=>[k,cost[k]*n])),parts=Object.values(cost).reduce((a,b)=>a+b,0);sim(.1);`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  ok('research and recipe', await ev(net + `const a=[D.costOf('dlink'),D.TECH.dlink[3],D.known('dlink')];delete S.tech.dlink;return [...a,D.known('dlink'),D.canPlace('dlink')]`), [{ sci2: 6, sci3: 6 }, ['dataio'], true, false, false]);
  ok('a link is a device where its machine stands', await ev(net + `return [N.online(N.netOf(l)),[l.x,l.y]+''===[W.ITEMS.print.x,W.ITEMS.print.y]+'',N.netOf(l).objs.length,N.dataDemand().kw,Object.keys(JSON.parse(JSON.stringify(l))).join()]`), [true, true, 4, 1.75, 'id,k,on,cin,cout,send,got']);

  // ---------- printing ----------
  ok('nothing is fetched before Print', await ev(net + `have(need(5));sim(30);return [full(S.mat),l.want,G.usedOn(S.drives[1])===parts*5]`), [{}, null, true]);
  ok('after Print it fetches one a second, prints, and sends the result back', await ev(net + `have(need(5));M.craft('solar',2);const w={...l.want};sim(3.02);const a=Object.values(S.mat).reduce((x,y)=>x+y,0);sim(parts*2+30);return [w,a,l.want,S.job,items.solar,Object.keys(cost).every(k=>items[k]===cost[k]*3),full(S.mat),full(S.out),l.got]`), [{ id: 'solar', n: 2, of: 2 }, 3, null, null, 2, true, {}, {}, {}]);
  ok('it stops after the number that was asked for', await ev(net + `have(need(5));M.craft('solar',2);sim(300,.25);return items.solar`), 2);
  ok('what is in the printer is used first', await ev(net + `const k=Object.keys(cost)[0];have(need(1));S.mat[k]=1;M.craft('solar',1);sim(parts+12);return [items.solar,items[k]]`), [1, 1]);
  ok('enough in the printer: the ordinary way, nothing is fetched', await ev(net + `have(need(1));Object.assign(S.mat,need(2));M.craft('solar',2);return [l.want,S.job.n]`), [null, 2]);
  ok('no more than there is material for', await ev(net + `have(need(2));M.craft('solar',9);return l.want`), { id: 'solar', n: 2, of: 2 });
  ok('not enough anywhere: no order', await ev(net + `have(need(1));items[Object.keys(cost)[0]]--;N.relinkData();M.craft('solar',1);return [l.want,S.job]`), [null, null]);
  ok('cancel while fetching sends everything back', await ev(net + `have(need(3));M.craft('solar',3);sim(3.02);gm.st='base';U.doX('pstop');return [l.want,full(S.mat),items]`), await ev(net + `return [null,{},need(3)]`));
  ok('cancel while printing too, and only what came from the storage', await ev(net + `const k=Object.keys(cost)[0];have(need(3));S.mat[k]=1;M.craft('solar',2);sim(parts+2);const j=!!S.job;U.doX('pstop');return [j,l.want,S.job,full(S.mat),Object.keys(cost).map(i=>all(i)-cost[i]*3)]`), await ev(net + `const k=Object.keys(cost)[0];return [true,null,null,{[k]:1},Object.keys(cost).map(i=>i===k?1:0)]`));
  ok('cancel without power: it waits in the printer and goes back when there is power', await ev(net + `have(need(1));M.craft('solar',1);sim(3.02);S.power=0;sim(.1,.05,0);U.doX('pstop');const a=Object.values(S.mat).reduce((a,b)=>a+b,0);sim(5);return [l.want,a,l.got,full(S.mat),Object.keys(cost).every(k=>items[k]===cost[k])]`), [null, 3, {}, {}, true]);
  ok('a blackout only makes it wait', await ev(net + `have(need(1));M.craft('solar',1);sim(3.02);sim(20,.05,0);const a=Object.values(S.mat).reduce((x,y)=>x+y,0);sim(parts+12);return [a,items.solar]`), [3, 1]);
  ok('a full printer says so and loses nothing', await ev(net + `have(need(1));const o=['crop','lettuce'];const junk=D.ALL.filter(k=>!cost[k]&&D.cellsOf(k)===1&&!/^disk/.test(k)).slice(0,8);junk.forEach(k=>S.mat[k]=1);M.craft('solar',1);sim(10);const t=K.linkState(l);return [t.on,t.t.startsWith('No slot free'),Object.keys(cost).every(k=>all(k)===cost[k])]`), [false, true, true]);
  ok('Keep printing fetches for the next one, and switching it off sends that back', await ev(net + `have(need(4));gm.selR='solar';U.doX('ploop');sim(parts+3);const a=!!S.job;sim(6);const b=Object.values(S.mat).some(Boolean);U.doX('pstop');return [a,b,S.loop,full(S.mat),Object.keys(cost).every(k=>all(k)+cost[k]*(items.solar||0)===cost[k]*4)]`), [true, true, null, {}, true]);
  const two = `S.objs.push({id:6,k:'xprinter',x:492,y:320,w:20,h:16,inv:{},out:{},inList:[],outList:[],job:null,recipe:'solar'});S.mlinks.push(K.newLink(12,'g6'));S.dataLinks.push(['g11','g12']);W.relayout();sim(.1);const o=S.objs[3];`;
  ok('something you can have only one of is ordered on one printer', await ev(net + two + `const r=D.RECIPES.find(r=>D.single(r[0])&&!D.lvl(r[0])&&D.known(r[0])&&Object.keys(r[3][0]).length>1);have(Object.fromEntries(Object.entries(r[3][0]).map(e=>[e[0],e[1]*2])));o.recipe=r[0];M.craft(r[0],1);const a=X.startXPrint(o),w=S.mlinks[2].want;sim(Object.values(r[3][0]).reduce((x,y)=>x+y,0)+2);return [l.want?.id===r[0]||S.job?.id===r[0],a,w,gm.wants.print]`), [true, false, null, 1.2]);
  ok('two such orders in a save become one', await ev(net + two + `const r=D.RECIPES.find(r=>D.single(r[0]));l.want=S.mlinks[2].want={id:r[0],n:1,of:1};return V.merge(JSON.parse(JSON.stringify(S))).mlinks.map(m=>!!m.want)`), [true, false, false]);
  ok('an order from a save for a part that does not fit yet goes back to the storage', await ev(net + `S.tech.cargo=S.tech.hop2=1;S.up.cargo=S.up.hop2=0;have({ironbar:2,talloy:4});S.mat={ironbar:4};l.got={ironbar:4};l.want={id:'hop2',n:1,of:1};sim(8);return [l.want,S.job,items,full(S.mat)]`), [null, null, { ironbar: 6, talloy: 4 }, {}]);
  ok('cancel needs no room in the printer', await ev(net + `S.tech.density4=1;const big=D.ALL.filter(k=>!/^disk|talloy/.test(k)&&D.cellsOf(k)===1).slice(0,4);S.mat=Object.fromEntries(big.map(k=>[k,1]));have({disk1:6,talloy:4});M.craft('disk4',2);sim(11);const j=!!S.job;U.doX('pstop');return [j,items,D.bagN()]`), [true, { disk1: 6, talloy: 4 }, 0]);
  ok('what you take out of the printer is yours', await ev(net + `const k=Object.keys(cost)[0];have(need(1));M.craft('solar',1);sim(1.05);const g=Object.keys(l.got)[0];S.bag[g]=S.mat[g];delete S.mat[g];S.power=0;sim(.1,.05,0);S.mat[g]=1;U.doX('pstop');S.power=20;sim(3);return [S.mat[g],S.bag[g]]`), [1, 1]);
  ok('an order sends away what Keep printing had fetched', await ev(net + `S.tech.density4=1;const big=D.ALL.filter(k=>!cost[k]&&!/^disk|talloy/.test(k)&&D.cellsOf(k)===1).slice(0,4);S.mat=Object.fromEntries(big.map(k=>[k,1]));have({...need(1),disk1:3,talloy:2});gm.selR='solar';U.doX('ploop');sim(1.05);M.craft('disk4',1);sim(20);return [items.disk4,l.want]`), [1, null]);
  ok('full output: it says so', await ev(net + `l.send=0;const big=D.ALL.filter(k=>D.cellsOf(k)===1&&!/^disk/.test(k)).slice(0,8);S.out=Object.fromEntries(big.map(k=>[k,1]));have(need(1));gm.selR='solar';M.P.x=440;M.P.y=356;U.panel('craft');M.craft('solar',1);sim(parts+4);U.hud();return [K.linkState(l),/Waiting/.test(document.querySelector('.printbar').textContent)]`), [{ on: false, t: 'Take out the finished prints first' }, true]);
  ok('damaged notes on a running print are left out', await ev(net + `S.job={id:'solar',t:5,n:1,done:0,got:{ironbar:1.5,wafer:2,ice:3},nr:['<b>',2]};const j=V.merge(JSON.parse(JSON.stringify(S))).job;return [j.got,j.nr]`), [{ wafer: 2 }, null]);
  ok('dragging too far warns about the data cable', await ev(net + `I.startMove('print');W.ITEMS.print.x=900;U.hud();const t=document.querySelector('#goal').textContent;I.endMove(false);return t.includes('too short')`));
  ok('the switch for finished items', await ev(net + `have(need(1));l.send=0;M.craft('solar',1);sim(parts+12);return [items.solar,S.out.solar]`), [null, 1]);
  ok('a full storage leaves it in the printer', await ev(net + `S.out={iron:3};have({ice:1023});sim(5);return [items.iron,S.out.iron,K.linkState(l).t]`), [1, 2, 'Storage full']);
  ok('a loose printer works the same way', await ev(net + `S.objs.push({id:6,k:'xprinter',x:492,y:320,w:20,h:16,inv:{},out:{},inList:[],outList:[],job:null,recipe:'solar'});S.mlinks.push(K.newLink(12,'g6'));S.dataLinks.push(['g11','g12']);W.relayout();have(need(2));sim(.1);const o=S.objs[3];const a=X.startXPrint(o),w=o.job;sim(parts+12);return [a,w,o.job,items.solar,full(o.inv)]`), [true, null, null, 1, {}]);
  ok('a printer without a link is as before', await ev(net + `S.mlinks=[];S.dataLinks=[['g1','g2']];W.relayout();have(need(2));M.craft('solar',1);return [S.job,D.canPay(cost)]`), [null, false]);

  // ---------- other machines ----------
  ok('a furnace fetches nothing until something is chosen', await ev(net + `have({iron:20});sim(20);return [items.iron,fur.inv]`), [20, {}]);
  ok('then it makes plates until the ore is gone', await ev(net + `have({iron:5});f.feed='iron';sim(3);const a=fur.inv.iron;sim(50);return [a,items,fur.inv,fur.out,K.linkState(f).t]`), [2, { ironbar: 5 }, {}, {}, 'No iron ore in storage']);
  ok('the grinder of the base, with its own storage names', await ev(net + `S.up.grinder=1;delete S.off.grinder;S.pos.grinder=[488,336];S.gin={};S.gout={};S.mlinks.push(K.newLink(12,'grinder'));S.dataLinks.push(['g11','g12']);W.applyPos();W.relayout();S.mlinks[2].feed='quartz';have({quartz:3});sim(25);return [items,full(S.gin),full(S.gout)]`), [{ qsand: 3 }, {}, {}]);
  ok('time away', await ev(net + `have({iron:50,...need(2)});f.feed='iron';M.craft('solar',2);S.objs.push({id:7,k:'rtg2',x:0,y:0,w:16,h:16});S.wires.push(['g7','base']);const n=items.iron;S.up.o2gen=0;for(let i=0;i<300;i++){S.power=20;M.sim(1);}return [items.solar,(items.iron||0)+(fur.inv.iron||0)+(items.ironbar||0)+(fur.out.ironbar||0)+(l.got.ironbar||0)-n>=0,items.ironbar>20]`), [2, true, true]);

  // ---------- network, moving, taking out ----------
  ok('two controllers: it stops and says why', await ev(net + `have(need(1));S.objs.push({id:8,k:'dctrl',x:376,y:360,w:16,h:16});S.dataLinks.push(['g1','g8']);W.relayout();sim(.2);M.craft('solar',1);return [l.want,K.linkState(l).t]`), [null, 'Two or more controllers. Disconnect one']);
  ok('a dragged machine is off the network, and its cable follows or comes loose', await ev(net + `S.bag={};I.startMove('print');const a=K.linkState(l).t;gm.arrD.ox=gm.arrD.oy=0;I.dragItem(440,336);I.endMove(true);sim(.2);const b=[N.online(N.netOf(l)),l.x===W.ITEMS.print.x];return [a,b,S.dataLinks.length]`), ['Moving, data links paused', [true, true], 3]);
  ok('a machine with a link is not picked up', await ev(net + `U.use('g5','take');U.use('print','decon');return [S.objs.length,S.up.printer,U.deconWhy('print')]`), [3, 1, 'Take its data link out first']);

  // ---------- saving ----------
  ok('a reload goes on with the order', await ev(net + `have(need(2));M.craft('solar',2);sim(4.3);f.feed='iron';f.send=0;const t=JSON.stringify(S),s=V.merge(JSON.parse(t));return [s.fixes,JSON.stringify(s.mlinks)===JSON.stringify(S.mlinks),s.mlinks[0].want,s.dataLinks.length]`), [[], true, { id: 'solar', n: 2, of: 2 }, 3]);
  ok('a farm from before data links', await ev(net + `S.dataLinks=[['g1','g2']];const d=JSON.parse(JSON.stringify(S));delete d.mlinks;const s=V.merge(d);return [s.fixes,s.mlinks]`), [[], []]);
  ok('damaged links: reset, or in a crate when there is no machine', await ev(net + `const d=JSON.parse(JSON.stringify(S));d.mlinks=[{id:10,k:'dlink',on:'print',cin:'x',cout:9,got:{nonsense:4,iron:-1,ice:2},want:{id:7,n:1}},{id:11,on:'g5',feed:'ice'},{id:12,on:'g99'},{id:13,on:'print'},null];const s=V.merge(d);return [s.mlinks,s.salv[0].items,s.dataLinks.length]`), [[{ id: 10, k: 'dlink', on: 'print', cin: 0, cout: 1, send: 1, got: { ice: 2 } }, { id: 11, k: 'dlink', on: 'g5', cin: 0, cout: 0, send: 1, got: {} }], { dlink: 2 }, 3]);

  // ---------- windows ----------
  await ev(net + `S.mlinks=[];S.dataLinks=[['g1','g2']];S.bag={dlink:1,dcable:2};S.inv=[];W.relayout();M.P.x=440;M.P.y=364;gm.selR='solar';have(need(3));U.panel('craft');`);
  await click('[data-x="mladd"]');
  ok('Install puts it in', await ev(`return [S.mlinks.map(o=>o.on),S.bag.dlink||0]`), [['print'], 0]);
  await click('[data-x="mlwire"]');
  ok('Connect takes the cable in hand', await ev(`return [gm.wire.a==='g'+S.mlinks[0].id,document.querySelector('#craft').classList.contains('on')]`), [true, false]);
  await ev(`I.tap?.(408,344);const N=await import('/js/datanet.js');gm.wire=null;if(!S.dataLinks[1]){M.addTask({k:'dwire',a:'g'+S.mlinks[0].id,b:'g2',i:'t'});run(8,()=>S.dataLinks[1]);}S.power=20;run(.2);gm.st='base';U.panel('craft');`);
  ok('the cable is laid', await ev(`return S.dataLinks.length`), 2);
  ok('the window counts the storage', await ev(`return [document.querySelector('[data-x="pick:solar"] em').textContent,[...document.querySelectorAll('#cdet .need')].every(e=>e.classList.contains('ok')&&/in storage/.test(e.textContent)),document.querySelector('[data-craft]').disabled]`), ['Ready', true, false]);
  await shot('printer');
  await click('[data-craft="solar"]');
  ok('Print starts fetching, with Cancel', await ev(`return [S.mlinks[0].want?.id,/Fetching/.test(document.querySelector('.printbar').textContent),!!document.querySelector('.printbar .stop')]`), ['solar', true, true]);
  await shot('fetching');
  await click('.printbar .stop');
  ok('Cancel ends the order', await ev(`return [S.mlinks[0].want,Object.values(S.mat).some(Boolean)]`), [null, false]);
  await click('[data-x="mloff"]');
  ok('Remove gives back the link and the cable', await ev(`return [S.mlinks,S.bag.dlink,S.bag.dcable,S.dataLinks.length]`), [[], 1, 2, 1]);
  await ev(net + `have({iron:9,copper:9});M.P.x=472;M.P.y=342;gm.xmId=5;U.panel('machine');`);
  await click('[data-x="mlfeed:copper"]'); await click('[data-x="mlsend"]');
  ok('furnace: choose what to make, and keep it', await ev(`return [S.mlinks[1].feed,S.mlinks[1].send]`), ['copper', 0]);
  await shot('furnace');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(`gm.touchy=true;U.hud()`); await sleep(100);
  await tap('[data-x="mlfeed:iron"]');
  ok('phone: buttons are big enough and fit', await ev(`return [S.mlinks[1].feed,[...document.querySelectorAll('#mout button')].every(b=>{const r=b.getBoundingClientRect();return r.height>=39.5&&r.right<=390&&r.left>=0;})]`), ['iron', true]);
  await shot('furnace-phone');
  await ev(net + `gm.touchy=true;have(need(3));M.P.x=440;M.P.y=364;gm.selR='solar';U.panel('craft');`); await sleep(100); await shot('printer-phone');
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
