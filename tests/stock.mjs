// Keep in stock: amounts at a storage terminal that linked machines keep up, parts included, and the Keep tab.
// Run: node tests/stock.mjs [folder for screenshots]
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

// the same with a terminal (4) and a second, loose printer (6) with a link (12). made(k) counts on the drive
const two = `${net}const Q=await import('/js/requests.js');S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12},{id:6,k:'xprinter',x:492,y:320,w:20,h:16,inv:{},out:{},inList:[],outList:[],job:null,recipe:'solar'});S.mlinks.push(K.newLink(12,'g6'));S.dataLinks.push(['g11','g12'],['g4','g12']);S.asks=[];S.tech.asks=1;W.relayout();sim(.1);const t=S.objs[3],p2=S.objs[4],l2=S.mlinks[2],T=await import('/js/terminal.js'),total=k=>all(k)+(p2.inv[k]||0)+(p2.job?cost[k]:0);`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load();
  await click('[data-m="view:new"]'); await click('[data-m="new:1"]');

  // the network of the other test with a grinder (7, link 13) and room for ore. keep(item, amount), raw = ore for so many solar panels
  const net3 = two + `S.objs.push({id:7,k:'xgrinder',x:440,y:304,w:18,h:13,inv:{},out:{},inList:[],outList:[],prog:0});S.mlinks.push(K.newLink(13,'g7'));S.dataLinks.push(['g11','g13']);S.tech.stock=S.tech.factory=S.tech.grinder=1;S.drives[1].tier='disk4';S.keep=[];W.relayout();sim(.1);const Z=await import('/js/keep.js'),set=(k,n)=>Z.setKeep(t,k,n),say=()=>S.keep.map(q=>gm.keepSay.get(q.id).t),ORE={ironbar:'iron',copperbar:'copper',wafer:'silicon',glass:'quartz'},raw=n=>Object.fromEntries(Object.keys(cost).map(k=>[ORE[k]||k,cost[k]*n])),gr=S.objs[5],l3=S.mlinks[3];`;
  ok('research', await ev(`return [D.costOf('stock'),D.TECH.stock[3]]`), [{ sci2: 8, sci3: 8 }, ['asks']]);
  ok('everything on the list can be stored', await ev(net3 + `for(const k in D.TECH)S.tech[k]=1;const L=Z.keepable();return [L.length>40,L.filter(k=>!D.canStore(k)),L.includes('pellet'),L.includes('iron'),new Set(L).size===L.length]`), [true, [], true, false, true]);
  ok('plates are made up to the amount and no further', await ev(net3 + `have({iron:20});set('ironbar',6);sim(120);const a=[items.ironbar,items.iron,say()[0]];sim(60);return [a,items.ironbar,full(fur.inv),full(fur.out),f.got]`), [[6, 14, 'In stock'], 6, {}, {}, {}]);
  ok('taking some out brings it back', await ev(net3 + `have({iron:20});set('ironbar',6);sim(110);N.take(N.netOf(t),'ironbar',4);sim(75);return items.ironbar`), 6);
  ok('solar panels from ore, parts first', await ev(net3 + `have(raw(5));const w=set('solar',3);sim(600);return [w,items.solar,say(),S.asks.length,Object.keys(cost).map(k=>items[k]||0).every(n=>!n)]`), ['', 3, ['In stock'], 0, true]);
  ok('never too many on the way: count every tenth of a second', await ev(net3 + `have(raw(20));set('solar',5);let most=0;for(let i=0;i<8000;i++){S.power=20;M.sim(.1);const n=(items.solar||0)+(S.out.solar||0)+(p2.out.solar||0)+(S.job?1:0)+(p2.job?1:0);most=Math.max(most,n);}return [most,items.solar,Object.keys(raw(1)).every(k=>items[k]===raw(15)[k])]`), [5, 5, true]);
  ok('through two machines: glass from quartz', await ev(net3 + `have({quartz:9});set('glass',4);sim(200);return [items.glass,items.quartz,items.qsand||0]`), [4, 5, 0]);
  ok('a print that gives several', await ev(net3 + `const c=D.RECIPES.find(r=>r[0]==='cable')[3][0];have(Object.fromEntries(Object.entries(c).map(e=>[e[0],e[1]*9])));set('cable',10);sim(150);return items.cable`), 12);
  ok('the first target gets the ore, the second waits', await ev(net3 + `have({iron:4});set('ironbar',4);set('dcable',4);sim(1.1);sim(120);return [items.ironbar,items.dcable||0,S.asks.length,say()[0]]`), [4, 0, 0, 'In stock']);
  ok('a target that cannot be made holds nothing back', await ev(net3 + `const c=D.RECIPES.find(r=>r[0]==='disk1')[3][0];have({iron:9,copper:9});set('solar',5);set('ironbar',9);sim(160);return [items.ironbar,/^No .* in storage$/.test(say()[0])]`), [9, true]);
  ok('up and down the list', await ev(net3 + `set('ironbar',4);set('glass',2);Z.raiseKeep(S.keep[1].id);return S.keep.map(q=>q.k)`), ['glass', 'ironbar']);
  ok('stock of the first is not used up by the second', await ev(net3 + `have({ironbar:4,copperbar:9,wafer:9,glass:9,silicon:9});set('ironbar',4);set('solar',3);sim(100);return [items.ironbar,items.solar||0]`), [4, 0]);
  ok('a request of the player goes first', await ev(net3 + `have(need(3));set('solar',9);sim(1.1);const n=Q.mostOf(N.netOf(t),'solar');const w=Q.ask(t,'chest',1),id=S.asks.find(a=>!a.keep)?.id;sim(.1);return [n>=1,w,l.want?.ask===id||l2.want?.ask===id]`), [true, '', true]);
  ok('a machine that is set to something else is left alone', await ev(net3 + `have({iron:9,copper:9});f.feed='copper';set('ironbar',2);sim(20);return [f.feed,items.ironbar||0,say()[0]]`), ['copper', 0, 'Every furnace is set to keep making something else']);
  ok('it says which machine is missing', await ev(net3 + `have({upow:4});S.tech.centrifuge=1;set('uenr',1);sim(1.1);return say()[0]`), 'No centrifuge with a data link for enriched uranium');
  ok('also with Auto-store off, and what was in the machine stays', await ev(net3 + `f.send=0;fur.out.ironbar=2;have({iron:9});set('ironbar',3);sim(60);return [items.ironbar,fur.out.ironbar]`), [3, 2]);
  ok('off the list: what runs is finished, the rest goes back', await ev(net3 + `have(need(6));set('solar',6);sim(parts+4);const a=[!!S.job,!!p2.job];set('solar',0);sim(60);return [a,items.solar,S.asks.length,S.keep.length,Object.keys(cost).every(k=>items[k]===cost[k]*4),full(S.mat),full(p2.inv)]`), [[true, true], 2, 0, 0, true, {}, {}]);
  ok('a lower amount takes back what has not started', await ev(net3 + `have(need(6));set('solar',6);sim(parts+4);set('solar',2);sim(80);return items.solar`), 2);
  ok('Cancel at the printer pauses it', await ev(net3 + `have(need(4));set('solar',4);sim(parts+2);gm.st='base';const j=!!S.job;U.doX('pstop');sim(60);return [j,S.keep[0].off,say()[0],S.asks.length,items.solar<=1]`), [true, 1, 'Paused', 0, true]);
  ok('and Resume goes on', await ev(net3 + `have(need(2));set('solar',2);Z.pauseKeep(S.keep[0].id);sim(40);const a=items.solar||0;Z.pauseKeep(S.keep[0].id);sim(60);return [a,items.solar]`), [0, 2]);
  ok('full storage: nothing piles up or gets lost', await ev(net3 + `S.drives[1].tier='disk1';have({iron:20,ice:1004});set('ironbar',15);sim(400);const n=(items.iron||0)+(items.ironbar||0)+(fur.inv.iron||0)+(fur.out.ironbar||0);return [n,(items.ironbar||0)+(fur.out.ironbar||0)<=15]`), [20, true]);
  ok('a blackout only makes it wait', await ev(net3 + `have({iron:9});set('ironbar',5);sim(4);sim(30,.05,0);sim(90);return items.ironbar`), 5);
  ok('two terminals on one network share one list', await ev(net3 + `S.objs.push({id:8,k:'dterm',x:500,y:308,w:16,h:12});S.dataLinks.push(['g8','g12']);W.relayout();sim(.1);have({iron:9});set('ironbar',2);Z.setKeep(S.objs[6],'ironbar',3);sim(60);return [S.keep.length,items.ironbar]`), [1, 3]);
  ok('taking the terminal away ends its list', await ev(net3 + `have({iron:9});set('ironbar',5);S.objs=S.objs.filter(o=>o!==t);W.relayout();sim(1.2);return [S.keep.length,S.asks.length]`), [0, 0]);
  ok('saving in the middle goes on the same way', await ev(net3 + `have(raw(4));set('solar',4);set('ironbar',2);sim(47);const s=V.merge(JSON.parse(JSON.stringify(S)));const strip=l=>l.map(({auto,...o})=>o);return [s.fixes,JSON.stringify([s.asks,s.keep,strip(s.mlinks)])===JSON.stringify([S.asks,S.keep,strip(S.mlinks)])]`), [[], true]);
  ok('a damaged list', await ev(net3 + `const e=JSON.parse(JSON.stringify(S));e.keep=[null,{id:3,k:'iron',n:2,at:'g4'},{id:90,k:'ironbar',n:5,at:'g4',off:1,x:1},{id:90,k:'glass',n:5,at:'g4'},{id:91,k:'glass',n:-1,at:'g4'},{id:92,k:'glass',n:1e6,at:'g4'},{id:93,k:'glass',n:1,at:'g99'}];e.asks=[{id:50,what:'solar',n:1,of:1,s:0,at:'g4',keep:77}];const m=V.merge(e),d=JSON.parse(JSON.stringify(S));delete d.keep;return [m.keep,m.asks,m.nid>92,V.merge(d).keep]`), [[{ id: 90, k: 'ironbar', n: 5, at: 'g4', off: 1 }, { id: 92, k: 'glass', n: 9999, at: 'g4' }], [], true, []]);
  // ---------- found in review ----------
  ok('a request just after the plan does not leave two printers with half of the parts each', await ev(net3 + `have(need(1));set('solar',1);sim(1.2);Q.ask(t,'solar',1);sim(120);return [items.solar,S.asks.length,full(S.mat),full(p2.inv)]`), [1, 0, {}, {}]);
  ok('nor does somebody who takes parts out in the middle', await ev(net3 + `have(need(2));set('solar',2);sim(1.6);const k=Object.keys(cost)[0];N.take(N.netOf(t),k,1);sim(150);return items.solar`), 1);
  ok('a long first target: all it needs is out of reach for the second', await ev(net3 + `have({ironbar:20,silicon:30,wafer:0});const m=Math.min(Math.floor(20/cost.ironbar),Math.floor(30/cost.wafer),10);set('solar',10);set('cable',4);sim(800);return [items.solar===Math.max(m,items.solar),items.solar>=m,m]`).then(r => [r[0], r[1]]), [true, true]);
  ok('printers without room for the first target do not hold back the second', await ev(net3 + `for(const m of [l,l2])m.send=0;S.out={cable:1,ironbar:448};p2.out={cable:1,ironbar:448};have({ironbar:9,copperbar:9,wafer:9});set('chest',1);set('cable',4);sim(100);return [say()[0],items.cable||0]`), ['No printer with room for small chest', 4]);
  ok('what comes in while printers are still fetching is not made as well', await ev(net3 + `have(need(4));set('solar',4);sim(2);items.solar=4;N.relinkData();sim(120);return [items.solar,Object.keys(cost).every(k=>items[k]===cost[k]*4),full(S.mat),full(p2.inv)]`), [4, true, {}, {}]);
  const cents = net3 + `S.tech.centrifuge=1;S.objs.push({id:8,k:'xcentrifuge',x:400,y:308,w:18,h:14,inv:{},out:{},inList:[],outList:[],prog:0},{id:9,k:'xcentrifuge',x:372,y:308,w:18,h:14,inv:{},out:{},inList:[],outList:[],prog:0});S.mlinks.push(K.newLink(14,'g8'),K.newLink(15,'g9'));S.dataLinks.push(['g13','g14'],['g14','g15']);W.relayout();sim(.1);const c1=S.objs[6],c2=S.objs[7];`;
  ok('two centrifuges and exactly enough powder: nothing is ground for nothing', await ev(cents + `have({upow:4,uranium:8});set('uenr',2);sim(150);return [items.uenr,items.upow||0,items.uranium,full(c1.inv),full(c2.inv)]`), [2, 0, 8, {}, {}]);
  ok('half a batch goes back when it is not wanted any more', await ev(cents + `have({upow:4});set('uenr',2);for(let i=0;i<100&&c1.inv.upow!==1;i++)sim(.05);const a=c1.inv.upow;Z.pauseKeep(S.keep[0].id);sim(5);return [a,items.upow,full(c1.inv),full(c2.inv),f.got]`), [1, 4, {}, {}, {}]);
  ok('half a batch that lies in a machine is not stock for a target', await ev(cents + `have({upow:3});set('upow',4);c1.inv.upow=1;S.mlinks[4].got={};sim(3);return say()[0]`), 'No uranium in storage');
  ok('one powder by hand and one from the storage: no powder comes back', await ev(cents + `const r=[];for(const send of [1,0]){for(const k in items)delete items[k];S.keep=[];c1.inv={upow:1};c1.out={};S.mlinks[4].send=send;have({upow:1});set('uenr',1);sim(60);r.push([full(items),full(c1.inv),full(c1.out),S.mlinks[4].got]);set('uenr',0);}return r`), [[{ uenr: 1 }, {}, {}, {}], [{ uenr: 1 }, {}, {}, {}]]);
  ok('the same with the centrifuge of the base', await ev(net3 + `S.tech.centrifuge=1;S.up.centrifuge=1;delete S.off.centrifuge;S.pos.centrifuge=[400,304];S.cin={upow:1};S.cout={};S.mlinks.push(K.newLink(14,'centrifuge'));S.dataLinks.push(['g13','g14']);W.applyPos();W.relayout();sim(.1);have({upow:1});set('uenr',1);sim(60);const a=[full(items),full(S[D.MACH.centrifuge.in]),full(S[D.MACH.centrifuge.out]),S.mlinks[4].got];S.off.centrifuge=1;return a`), [{ uenr: 1 }, {}, {}, {}]);
  ok('taking the terminal away stops what has not started', await ev(net3 + `have(need(4));set('solar',4);sim(2);S.objs=S.objs.filter(o=>o!==t);S.dataLinks=S.dataLinks.filter(w=>!w.includes('g4'));W.relayout();sim(60);return [items.solar||0,S.keep.length,S.asks.length,Object.keys(cost).every(k=>items[k]===cost[k]*4)]`), [0, 0, 0, true]);
  ok('joined networks: one target stays, with the higher amount', await ev(net3 + `have({iron:30});set('ironbar',1);S.objs.push({id:8,k:'dterm',x:500,y:308,w:16,h:12});W.relayout();S.keep.push({id:70,k:'ironbar',n:10,at:'g8'});S.dataLinks.push(['g8','g12']);W.relayout();sim(1.2);const a=S.keep.map(q=>[q.id!==70,q.n]);set('ironbar',0);sim(2);return [a,S.keep.length]`), [[[true, 10]], 0]);
  ok('a damaged save with a paused target and too much ordered', await ev(net3 + `have(need(4));set('solar',2);sim(2);const e=JSON.parse(JSON.stringify(S));e.keep[0].off=1;e.mlinks[0].want={...e.mlinks[0].want,n:20,of:20};const m=V.merge(e);const g=JSON.parse(JSON.stringify(S));g.mlinks[0].want={...g.mlinks[0].want,n:20,of:20};const v=V.merge(g);return [m.asks,m.mlinks.filter(o=>o.want).length,v.mlinks.reduce((x,o)=>x+(o.want?.n||0),0)+v.asks.reduce((x,a)=>x+a.n,0)]`), [[], 0, 2]);
  // random orders, targets, cancelling, blackouts and taking things out; afterwards everything has to add up and come to rest
  const fuzz = await ev(net3 + `const bad=[];for(let seed=1;seed<=12;seed++){let z=seed*7919;const rnd=n=>(z=(z*1103515245+12345)%2147483648)%n;
    for(const k in items)delete items[k];S.keep=[];S.asks=[];for(const o of S.mlinks){o.got={};delete o.want;delete o.due;delete o.auto;delete o.feed;o.send=1;}S.job=p2.job=null;S.mat={};S.out={};for(const m of [p2,fur,gr]){m.inv={};m.out={};m.prog=0;}S.dataLinks=S.dataLinks;W.relayout();
    have({iron:150,copper:150,silicon:150,quartz:60});const what=['solar','cable','dcable','chest','ironbar','glass','wafer','copperbar'],R=Object.fromEntries(D.RECIPES.filter(r=>what.includes(r[0])).map(r=>[r[0],r[3][0]])),raws={ironbar:'iron',copperbar:'copper',wafer:'silicon',glass:'quartz',qsand:'quartz'};let out={};
    const sum=()=>{const s={iron:0,copper:0,silicon:0,quartz:0},add=(k,n)=>{if(!n)return;if(k in s)s[k]+=n;else if(raws[k])s[raws[k]]+=n;else for(const c in R[k])add(c,R[k][c]*n/(D.STK[k]||1));};for(const b of [items,S.mat,S.out,p2.inv,p2.out,fur.inv,fur.out,gr.inv,gr.out,out])for(const k in b)add(k,b[k]);for(const j of [S.job,p2.job])if(j)for(const c in R[j.id])add(c,R[j.id][c]*((j.n||1)-(j.done||0)));return Object.values(s).map(v=>Math.round(v*100)/100);};
    const s0=sum();for(let i=0;i<60;i++){const c=N.netOf(t),k=what[rnd(8)],q=S.keep[rnd(S.keep.length||1)];switch(rnd(9)){case 0:case 1:Z.setKeep(t,k,rnd(9));break;case 2:Q.ask(t,['solar','cable','chest'][rnd(3)],1+rnd(3));break;case 3:if(q)Z.pauseKeep(q.id);break;case 4:if(q)Z.raiseKeep(q.id);break;case 5:{const n=N.take(c,k,1+rnd(4));out[k]=(out[k]||0)+n;break;}case 6:if(S.asks.length)Q.dropAsk(S.asks[rnd(S.asks.length)].id);break;case 7:sim(5,.05,0);break;case 8:l2.send=l2.send?0:1;}sim(1+rnd(12));}
    for(const q of S.keep)delete q.off;l2.send=1;sim(900,.1);const s1=sum();if(String(s0)!==String(s1))bad.push([seed,'sum',s0,s1]);
    for(const q of S.keep){const n=items[q.k]||0;if(n<q.n&&!/^No .* in storage$/.test(gm.keepSay.get(q.id).t))bad.push([seed,q.k,n,q.n,gm.keepSay.get(q.id).t]);}
    if(S.asks.length||S.job||p2.job||Object.keys({...full(S.mat),...full(p2.inv),...full(fur.inv),...full(gr.inv)}).length)bad.push([seed,'not at rest',S.asks.length,full(S.mat),full(p2.inv),full(fur.inv),full(gr.inv)]);}return bad`);
  ok('twelve random farms: nothing is lost or made twice, and all come to rest', fuzz, []);
  const away = await ev(net3 + `have({iron:900,copper:900,silicon:900,quartz:900});set('solar',40);set('cable',80);set('glass',30);set('dcable',40);const n0=['iron','ironbar'].reduce((a,k)=>a+(items[k]||0),0),t0=performance.now();gm.away=true;for(let i=0;i<28800;i++){S.power=20;M.sim(1);}gm.away=false;return [items.solar,items.cable,items.glass,items.dcable,S.asks.length,(performance.now()-t0)/1000]`);
  console.log(`     eight hours away with four targets: ${away[5].toFixed(2)} s`);
  ok('eight hours away: everything in stock, not one too many', away.slice(0, 5), [40, 80, 30, 40, 0]);
  const worst = await ev(net3 + `have({iron:900,copper:900,silicon:900,quartz:900});for(const k in D.TECH)S.tech[k]=1;for(const k of Z.keepable().slice(0,24))set(k,9999);const L=[];for(let i=0;i<200;i++){const t0=performance.now();Z.planKeeps();L.push(performance.now()-t0);}L.sort((a,b)=>a-b);return L[190]`);
  console.log(`     one plan with 24 targets: ${worst.toFixed(2)} ms`);
  ok('planning a full list is quick', worst < 6);

  // ---------- the window ----------
  const open = net3 + `S.mi=99;S.bag={ice:3};S.inv=[];have({iron:30,...need(2)});M.P.x=508;M.P.y=338;Y.openDevice(t);`;
  await ev(open + `delete S.tech.stock;`); ok('no Keep tab before the research', await ev(`U.hud();return !document.querySelector('[data-x="dtab:keep"]')`));
  await ev(open); await sleep(100); await click('[data-x="dtab:keep"]'); await click('[data-keep="ironbar"]');
  await click('[data-x="keepn:10"]'); await click('[data-x="keepn:-1"]');
  ok('an amount is set with the buttons', await ev(`return [S.keep.map(q=>[q.k,q.n]),document.querySelector('#digact p').textContent]`), [[['ironbar', 9]], 'Always keep 9 × ' + await ev(`return D.ITEMN.ironbar`)]);
  await click('[data-keep="solar"]'); await click('[data-x="keepn:1"]'); await click('[data-x^="keepup"]');
  ok('▲ moves it up', await ev(`return S.keep.map(q=>q.k)`), ['solar', 'ironbar']);
  await click('[data-x^="keepoff"]'); ok('Pause', await ev(`return [S.keep[0].off,/Paused/.test(document.querySelector('#diginfo .keep').textContent)]`), [1, true]); await click('[data-x^="keepoff"]');
  await ev(`S.power=20;run(5);`); await shot('keep');
  ok('Make shows no requests of its own', (await click('[data-x="dtab:make"]'), await ev(`return !document.querySelector('[data-x^="askx"]')`))); await click('[data-x="dtab:keep"]');
  await click('[data-x^="keepx"]'); ok('✕ takes it off', await ev(`return S.keep.map(q=>q.k)`), ['ironbar']);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(open + `gm.touchy=true;U.hud();`); await sleep(150); await tap('[data-x="dtab:keep"]'); await tap('[data-keep="ironbar"]'); await tap('[data-x="keepn:10"]'); await tap('[data-keep="glass"]'); await tap('[data-x="keepn:1"]');
  ok('phone: works, and buttons are big enough and inside the screen', await ev(`U.hud();return [S.keep.map(q=>q.n),[...document.querySelectorAll('#digtabs button,#digact button,#diginfo button')].filter(b=>{const r=b.getBoundingClientRect();return r.height<39.5||r.left<0||r.right>390;}).map(b=>b.textContent)]`), [[10, 1], []]);
  await shot('keep-phone');
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
