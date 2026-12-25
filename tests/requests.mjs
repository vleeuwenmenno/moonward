// Requests at a storage terminal: sharing among printers, what is spoken for, cancelling, waiting, saving and the Make tab.
// Run: node tests/requests.mjs [folder for screenshots]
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

  ok('research', await ev(`return [D.costOf('asks'),D.TECH.asks[3]]`), [{ sci2: 8, sci3: 8 }, ['dlink']]);
  ok('everything on the list can be stored and has a cost', await ev(two + `for(const k in D.TECH)S.tech[k]=1;return [Q.askable().length>50,Q.askable().filter(i=>!D.canStore(Q.madeOf(i))||!X.printRecipe(i))]`), [true, []]);
  ok('a request is made by both printers together and ends in the storage', await ev(two + `have(need(6));const w=Q.ask(t,'solar',4);sim(.1);const a=[l.want?.n,l2.want?.n,S.asks[0].n,Q.leftOf(S.asks[0])];sim(parts*2+30);return [w,a,items.solar,S.asks,Object.keys(cost).every(k=>items[k]===cost[k]*2),l.due||0,full(S.mat),full(p2.inv)]`), ['', [2, 2, 0, 4], 4, [], true, 0, {}, {}]);
  ok('also with Auto-store off, but nothing else goes along', await ev(two + `l.send=l2.send=0;S.out={ice:2};have(need(2));Q.ask(t,'solar',2);sim(parts+20);return [items.solar,items.ice,S.out.ice,S.asks.length]`), [2, null, 2, 0]);
  ok('materials that are spoken for cannot be asked for twice', await ev(two + `have(need(3));const a=Q.mostOf(N.netOf(t),'solar');Q.ask(t,'solar',2);const b=Q.mostOf(N.netOf(t),'solar');sim(2.5);const c=Q.mostOf(N.netOf(t),'solar');return [a,b,c,Q.ask(t,'solar',2),Q.ask(t,'solar',1)]`), [3, 1, 1, 'Not enough materials in storage', '']);
  ok('requests wait their turn', await ev(two + `have({...need(3)});S.job={id:'solar',t:500,n:1,done:0};p2.job={id:'solar',t:500,n:1,done:0};Q.ask(t,'solar',1);sim(5);const a=[S.asks[0].n,l.want,l2.want];p2.job=null;sim(parts+14);return [a,items.solar,S.asks.length]`), [[1, null, null], 1, 0]);
  ok('a request goes between two rounds of Keep printing', await ev(two + `S.mlinks.pop();S.dataLinks=[['g1','g2'],['g2','g10'],['g10','g11'],['g4','g11']];W.relayout();sim(.1);have({...need(4),disk1:9});S.loop='solar';sim(parts+2);const c=D.RECIPES.find(r=>r[0]==='dcable')[3][0];for(const k in c)items[k]=(items[k]||0)+c[k];N.relinkData();Q.ask(t,'dcable',1);sim(60);return [items.dcable,items.solar>=2,S.asks.length]`), [4, true, 0]);
  ok('something you can have only one of', await ev(two + `const r=D.RECIPES.find(r=>D.single(r[0])&&!D.lvl(r[0])&&D.known(r[0]));have(Object.fromEntries(Object.entries(r[3][0]).map(e=>[e[0],e[1]*3])));const a=Q.ask(t,r[0],1),b=Q.ask(t,r[0],1);sim(60);return [a,b,items[r[0]],S.asks.length,Q.askable().includes(r[0])&&r[3].length===1]`), ['', 'This is being made already', 1, 0, false]);
  ok('cancel: waiting and fetched goes back, what is printing is finished', await ev(two + `have(need(4));Q.ask(t,'solar',4);sim(parts+3);const a=[!!S.job,!!p2.job];Q.dropAsk(S.asks[0].id);sim(25);return [a,items.solar,S.asks.length,Object.keys(cost).every(k=>items[k]===cost[k]*2),full(S.mat),full(p2.inv)]`), [[true, true], 2, 0, true, {}, {}]);
  ok('cancel at the printer ends the request', await ev(two + `have(need(4));Q.ask(t,'solar',4);sim(3);gm.st='base';U.doX('pstop');sim(20);return [S.asks.length,l.want,l2.want,Object.keys(cost).every(k=>items[k]===cost[k]*4)]`), [0, null, null, true]);
  ok('a blackout only makes it wait', await ev(two + `have(need(2));Q.ask(t,'solar',2);sim(3);sim(20,.05,0);const a=S.asks.length;sim(parts+20);return [a,items.solar,S.asks.length]`), [1, 2, 0]);
  ok('no printer with a link, no request', await ev(two + `S.mlinks=[];S.dataLinks=[['g1','g2'],['g2','g4']];W.relayout();sim(.1);have(need(2));return Q.ask(t,'solar',1)`), 'Put a data link in a 3D printer on this network first');
  ok('taking the terminal away drops what was not handed out', await ev(two + `have(need(3));S.job={id:'solar',t:500,n:1,done:0};p2.job={id:'solar',t:500,n:1,done:0};Q.ask(t,'solar',1);S.objs=S.objs.filter(o=>o!==t);W.relayout();sim(.2);return [S.asks,G.usedOn(S.drives[1])===parts*3]`), [[], true]);
  ok('taking the finished print yourself does not leave the printer owing one', await ev(two + `have(need(1));Q.ask(t,'solar',1);sim(.1);for(let i=0;i<900&&!S.out.solar&&!p2.out.solar;i++)sim(.05);const q=S.out.solar?S:p2;q.out={};sim(.2);return [l.due||0,l2.due||0,S.asks.length]`), [0, 0, 0]);
  ok('time away', await ev(two + `have(need(9));Q.ask(t,'solar',9);sim(200,1);return [items.solar,S.asks.length]`), [9, 0]);
  ok('saving in the middle', await ev(two + `have(need(4));Q.ask(t,'solar',4);sim(parts+3);const s=V.merge(JSON.parse(JSON.stringify(S)));return [s.fixes,JSON.stringify([s.asks,s.mlinks,s.job])===JSON.stringify([S.asks,S.mlinks,S.job])]`), [[], true]);
  ok('a farm from before requests, and a damaged list', await ev(two + `const d=JSON.parse(JSON.stringify(S));delete d.asks;const a=V.merge(d).asks;const e=JSON.parse(JSON.stringify(S));e.asks=[null,{id:3,what:'solar',n:1,of:1,at:'g99'},{id:50,what:'solar',n:5,of:2,at:'g4'},{id:60,what:'solar',n:2,of:2,s:'x',at:'g4',junk:1}];e.mlinks[0].want={id:'solar',n:1,of:1,ask:77};const m=V.merge(e);return [a,m.asks,m.mlinks[0].want,m.nid>60]`), [[], [{ id: 60, what: 'solar', n: 2, of: 2, s: 0, at: 'g4' }], null, true]);
  ok('a damaged count does not order more than was asked for', await ev(two + `const r=D.RECIPES.find(r=>D.single(r[0]));const e=JSON.parse(JSON.stringify(S));e.asks=[{id:50,what:r[0],n:1,of:1,s:0,at:'g4'},{id:51,what:r[0],n:1,of:1,s:0,at:'g4'},{id:52,what:'solar',n:5,of:5,s:3,at:'g4'}];e.mlinks[0].want={id:r[0],n:1,of:1,ask:50};return V.merge(e).asks.map(a=>a.n)`), [0, 0, 2]);
  ok('Keep printing leaves alone what a request needs', await ev(two + `have(need(3));p2.recipe=p2.loop='solar';Q.ask(t,'solar',3);sim(120);return [items.solar,S.asks.length]`), [3, 0]);
  const off2 = `S.dataLinks=S.dataLinks.filter(w=>!w.includes('g12'));S.dataLinks.push(['g4','g11']);W.relayout();`;
  ok('a printer that leaves the network gives its share back', await ev(two + `S.dataLinks.push(['g4','g11']);W.relayout();sim(.1);have(need(4));Q.ask(t,'solar',4);sim(.5);const a=l2.want?.n;${off2}sim(.2);const b=l2.want;sim(100);return [a,b,items.solar,S.asks.length]`), [2, null, 4, 0]);
  ok('so does one whose link is taken out', await ev(two + `S.dataLinks.push(['g4','g11']);W.relayout();sim(.1);have(need(4));Q.ask(t,'solar',4);sim(2);K.dropLink(l2);sim(120);return [items.solar,S.asks.length,Object.keys(cost).every(k=>!items[k])]`), [4, 0, true]);
  ok('a printer with too few slots is passed over', await ev(two + `S.mat={disk1:7};have(need(1));Q.ask(t,'solar',1);sim(parts+14);return [items.solar,l.want]`), [1, null]);
  ok('only the requested print is sent, not what was there', await ev(two + `l.send=0;S.mlinks.pop();S.dataLinks=[['g1','g2'],['g2','g10'],['g10','g11'],['g4','g11']];W.relayout();sim(.1);S.out={solar:2};have(need(1));Q.ask(t,'solar',1);sim(3);const a=S.out.solar;sim(30);return [a,S.out.solar,items.solar]`), [2, 2, 1]);
  ok('cancel at the terminal, then a reload: the running print still goes to the storage', await ev(two + `l.send=l2.send=0;have(need(1));Q.ask(t,'solar',1);sim(parts+2);Q.dropAsk(S.asks[0].id);const s=V.merge(JSON.parse(JSON.stringify(S))),j=[s.job,s.objs[4].job].find(Boolean);sim(12);return [j.send,j.ask,items.solar]`), [1, null, 1]);
  ok('a hatch leaves the result for the storage', await ev(two + `const Bt=await import('/js/belts.js');S.out={cable:6};l.due={cable:4};l.send=0;const k=W.tileKey(W.ITEMS.print.x+4,W.ITEMS.print.y+4);return [Bt.portAt(k).keep,Bt.portAt(k).from]`), [{ cable: 4 }, { cable: 6 }]);

  // ---------- the window ----------
  const open = two + `S.mi=99;S.bag={ice:3};S.inv=[];have(need(12));M.P.x=508;M.P.y=338;Y.openDevice(t);`;
  await ev(open + `delete S.tech.asks;`); ok('no Make tab before the research', await ev(`U.hud();return !document.querySelector('[data-x="dtab:make"]')`));
  await ev(open); await sleep(100); await click('[data-x="dtab:make"]'); await click('[data-make="solar"]');
  await ev(`document.querySelector('[data-x="askn:1"]').focus()`); await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', text: '\r', windowsVirtualKeyCode: 13 }); await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter' }); await sleep(80);
  ok('keyboard: the button keeps the focus', await ev(`return [gm.askN,document.activeElement.dataset.x]`), [2, 'askn:1']); await click('[data-x="askn:-1"]');
  await click('[data-x="askn:10"]'); await click('[data-x="askn:-1"]');
  ok('choose how many', await ev(`return [gm.askN,document.querySelector('[data-make="solar"] b').textContent,document.querySelector('#digact p').textContent]`), [10, 'Up to 12', '10 × Solar panel']);
  await shot('make');
  await click('[data-x="ask"]'); await ev(`S.power=20;run(4);`);
  ok('Make puts it on the list', await ev(`return [S.asks.length,/0 of 10/.test(document.querySelector('#diginfo .item').textContent),gm.askN]`), [1, true, 1]);
  ok('a row shows its name beside the icon', await ev(`const r=document.querySelector('[data-make="solar"]');return getComputedStyle(r).flexDirection`), 'row');
  await shot('make-running');
  await click('[data-x^="askx"]');
  ok('Cancel takes it off', await ev(`return S.asks.length`), 0);
  await click('#digq'); await cdp('Input.insertText', { text: 'solar' }); await sleep(80);
  ok('search', await ev(`return [...document.querySelectorAll('[data-make]')].map(b=>b.dataset.make).includes('solar')&&!document.querySelector('[data-make="chest"]')`));
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await ev(open + `gm.touchy=true;U.hud();`); await sleep(150); await tap('[data-x="dtab:make"]'); await tap('[data-make="solar"]'); await tap('[data-x="askn:1"]'); await tap('[data-x="ask"]'); await tap('[data-make="chest"]').catch(() => 0);
  ok('phone: works, and buttons are big enough and inside the screen', await ev(`U.hud();return [S.asks[0].of,[...document.querySelectorAll('#digtabs button,#digact button,#diginfo button')].filter(b=>{const r=b.getBoundingClientRect();return r.height<39.5||r.left<0||r.right>390;}).map(b=>b.textContent)]`), [2, []]);
  await shot('make-phone');
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
