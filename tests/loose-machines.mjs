// Machines that only exist loose, without a station of the base (later farm machines): input and output, power and forecast,
// hatches, data links, keep in stock, saving, moving and the windows. Also that the stations and the other loose machines stay as they were.
// Run: node tests/loose-machines.mjs [folder for screenshots]
import http from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isDeepStrictEqual } from 'node:util';
import { extname, join, normalize } from 'node:path';

const root = join(import.meta.dirname, '..', 'game'), shots = process.argv[2];
// This server adds a made up one to the scripts it hands out, so the test does not depend on the machines of the game (tests/compost.mjs has the compost bin).
// The files of the game stay as they are. It turns 2 lettuce or 2 strawberries into 1 mulch in 6 seconds at 2 kW. A second one, xsmelt, makes glass from ice, only to see that
// it does not take the place of the furnace.
const ADD = {
  '/js/data.js': `for(const [k,n] of [['mulch','Mulch'],['xfixture','Test bin'],['xsmelt','Test smelter']]){ITEMN[k]=n;ALL.push(k);STOCK.push(k);SPR[k]=SPR.chest;}
for(const k of ['xfixture','xsmelt']){ONE.push(k);SIZE[k]=[16,13];PART[k]=ITEMN[k];STK[k]=1;}`,
  '/js/machines.js': `XDEF.xfixture={base:'fixture',name:'Test bin',kw:2,t:6,need:2,make:{lettuce:'mulch',strawberry:'mulch'},takes:'lettuce or strawberries, 2 at a time',inOK:k=>k==='lettuce'||k==='strawberry'};
XDEF.xsmelt={base:'smelt',name:'Test smelter',kw:1,t:3,need:1,make:{ice:'glass'},takes:'ice',inOK:k=>k==='ice'};`,
};
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const server = http.createServer((q, r) => {
  try {
    const p = normalize(new URL(q.url, 'http://x').pathname), f = join(root, p === '/' ? 'index.html' : p);
    const body = ADD[p] ? readFileSync(f, 'utf8') + '\n' + ADD[p] : readFileSync(f);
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

  // the network of the other test with the new machine (7, link 13) and a terminal (4). bin, b: the machine and its link
  const farm = net + `S.objs.push({id:4,k:'dterm',x:500,y:344,w:16,h:12},{id:7,k:'xfixture',x:440,y:304,w:16,h:13});S.mlinks.push(K.newLink(13,'g7'));S.dataLinks.push(['g11','g13'],['g4','g13']);S.asks=[];S.keep=[];S.tech.stock=S.tech.asks=1;W.relayout();sim(.1);const t=S.objs[3],bin=S.objs[4],b=S.mlinks[2],Z=await import('/js/keep.js'),Bt=await import('/js/belts.js'),set=(k,n)=>Z.setKeep(t,k,n),say=()=>S.keep.map(q=>gm.keepSay.get(q.id).t);`;

  // ---------- definitions ----------
  ok('processors: the four stations first, then what is only loose, no printer', await ev(net + `return [X.procs(),Object.keys(D.MACH),['furnace','grinder','press','centrifuge'].every(k=>X.procOf(k)===D.MACH[k]),X.procOf('fixture')===X.XDEF.xfixture,X.procOf('printer'),X.procOf('nonsense')]`), [['furnace', 'grinder', 'press', 'centrifuge', 'compost', 'kitchen', 'seed', 'fixture', 'smelt'], ['furnace', 'grinder', 'press', 'centrifuge'], true, true, null, null]);
  ok('it is no station', await ev(net + `return [!!D.MACH.fixture,!!W.ITEMS.fixture,!!W.ITEMS.xfixture,'fixture' in S.up]`), [false, false, false, false]);
  ok('every definition is complete', await ev(net + `return Object.entries(X.XDEF).filter(([k,d])=>k!=='x'+d.base&&k!=='xgasfurnace'||!d.name||!(d.kw>0||d.fuel>0)||!(d.t>0)||!(d.need>0)||!D.SIZE[k]||!D.PART[k]||!D.ITEMN[k]||!D.ONE.includes(k)||d.base!=='printer'&&(!X.procOf(d.base).takes||!Object.keys(d.make).length||Object.values(d.make).some(p=>!D.canStore(p))||D.ALL.some(i=>d.inOK(i)!==!!d.make[i]))).map(e=>e[0])`), []);
  ok('the loose ones follow their stations', await ev(net + `return Object.keys(D.MACH).every(k=>{const a=D.MACH[k],x=X.XDEF['x'+k];return a.kw===x.kw&&a.t===x.t&&(a.need||1)===x.need&&a.make===x.make;})`));

  // ---------- on its own ----------
  const alone = farm + `S.mlinks=[];S.dataLinks=[];W.relayout();`;
  ok('two in, one out, in its own time', await ev(alone + `bin.inv={lettuce:5};sim(5.9);const a=[full(bin.inv),full(bin.out)];sim(.2);const c=[full(bin.inv),full(bin.out)];sim(30);return [a,c,full(bin.inv),full(bin.out)]`), [[{ lettuce: 5 }, {}], [{ lettuce: 3 }, { mulch: 1 }], { lettuce: 1 }, { mulch: 2 }]);
  ok('one slot in, eight out, and only what it can use', await ev(alone + `X.ensureX(bin);const i=X.xInputBox(bin),o=X.xOutputBox(bin);return [D.BOX[i].n(),D.BOX[i].ok('lettuce'),D.BOX[i].ok('iron'),D.fitN('lettuce',i),D.BOX[o].n(),D.BOX[o].ok('mulch')]`), [1, true, false, 64, 8, false]);
  ok('full output: it waits, takes nothing and uses no power', await ev(alone + `bin.inv={lettuce:4};bin.out={mulch:512};sim(20);return [bin.inv,bin.out,bin.prog,gm.wants.fixture||0]`), [{ lettuce: 4 }, { mulch: 512 }, 1, 0]);
  ok('power while it works', await ev(alone + `bin.inv={lettuce:9};sim(.1);const a=[+(gm.wants.fixture*60).toFixed(6),gm.wants.furnace||0];bin.inv={};sim(.1);return [...a,gm.wants.fixture||0]`), [2, 0, 0]);
  ok('a blackout only makes it wait', await ev(alone + `bin.inv={lettuce:2};sim(3);const p=bin.prog;S.power=0;sim(5,.05,0);const q=bin.prog;sim(3.2);return [Math.abs(p-q)<.02,full(bin.out)]`), [true, { mulch: 1 }]);
  ok('low power slows it down', await ev(alone + `bin.inv={lettuce:9};S.power=4.5;M.sim(.05);const p=gm.pace;return [p>0&&p<1,Math.abs(bin.prog-.05*p/6)<1e-9]`), [true, true]);
  ok('the forecast counts it, like a furnace', await ev(alone + `const off=(w,inv)=>{bin.inv={};fur.inv={};bin.prog=fur.prog=0;w.inv=inv;S.power=20;M.sim(.05);S.power=20;return M.forecast();};S.wires=[['g1','base']];const kw=X.XDEF.xfixture.kw,none=off(bin,{}),slow=off(bin,{lettuce:64});X.XDEF.xfixture.kw=X.XDEF.xfurnace.kw;const same=off(bin,{lettuce:64}),g=off(fur,{iron:64});X.XDEF.xfixture.kw=kw;const s=x=>x.off??1e9;return [s(slow)<s(none),JSON.stringify(same)===JSON.stringify(g)]`), [true, true]);

  // ---------- hatches ----------
  ok('a hatch finds it, brings what it uses and takes the product', await ev(farm + `const p=Bt.portAt(W.tileKey(bin.x+8,bin.y+8)),r=['lettuce','strawberry','iron','mulch'].map(k=>p.room(k));p.put('lettuce');return [p.name,p.on,r,bin.inv,p.from===bin.out]`), ['Test bin', 'g7', [64, 64, 0, 0], { lettuce: 1 }, true]);

  // ---------- data link ----------
  ok('it takes a link', await ev(farm + `return [K.canLink('g7'),K.canLink('fixture'),N.online(N.netOf(b)),[b.x,b.y,b.w,b.h],K.feeds('g7')]`), [true, false, true, [440, 304, 16, 13], [['lettuce', 'mulch'], ['strawberry', 'mulch']]]);
  ok('nothing is fetched until something is chosen, then all of it is made', await ev(farm + `have({lettuce:6});sim(10);const a=items.lettuce;b.feed='lettuce';sim(40);return [a,full(items),full(bin.inv),full(bin.out),K.linkState(b).t]`), [6, { mulch: 3 }, {}, {}, 'No lettuce in storage']);
  ok('it cannot be picked up with a link', await ev(farm + `U.use('g7','take');return S.objs.includes(bin)`));

  // ---------- keep in stock ----------
  ok('it can be kept, like what the stations make', await ev(farm + `const L=Z.keepable();return ['mulch','ironbar','copperbar','glass','wafer','qsand','tipow','upow','talloy','pellet','uenr'].map(k=>L.filter(i=>i===k).length)`), Array(11).fill(1));
  ok('up to the amount and no further', await ev(farm + `have({lettuce:20});const w=set('mulch',4);sim(90);const a=[full(items),say()];sim(40);return [w,a,full(items),full(bin.inv),full(bin.out),b.got]`), ['', [{ lettuce: 12, mulch: 4 }, ['In stock']], { lettuce: 12, mulch: 4 }, {}, {}, {}]);
  ok('also with Auto-store off', await ev(farm + `b.send=0;have({lettuce:9});set('mulch',2);sim(60);return [full(items),full(bin.out)]`), [{ lettuce: 5, mulch: 2 }, {}]);
  ok('the first material is the one that is used', await ev(farm + `have({strawberry:9});set('mulch',1);sim(20);const a=[items.strawberry,say()[0]];have({lettuce:2});sim(20);return [...a,full(items)]`), [9, 'No lettuce in storage', { strawberry: 9, mulch: 1 }]);
  ok('it names the machine that is missing', await ev(farm + `S.mlinks.pop();S.dataLinks.splice(-2,2,['g4','g11']);W.relayout();sim(.1);have({lettuce:4});set('mulch',1);sim(1.1);return say()[0]`), 'No test bin with a data link for mulch');
  ok('or that is set to something else', await ev(farm + `b.feed='strawberry';have({lettuce:4});set('mulch',1);sim(1.1);return say()[0]`), 'Every test bin is set to keep making something else');
  ok('or that is full', await ev(farm + `b.send=0;bin.out={mulch:512};have({lettuce:4});set('mulch',1);sim(1.1);return say()[0]`), 'Every test bin is full. Take something out');
  ok('beside the furnace, which still makes the glass', await ev(farm + `S.objs.push({id:8,k:'xsmelt',x:416,y:304,w:16,h:13});S.mlinks.push(K.newLink(14,'g8'));S.dataLinks.push(['g13','g14']);W.relayout();sim(.1);have({lettuce:4,iron:9,qsand:3,ice:9});set('mulch',2);set('glass',1);set('ironbar',2);sim(90);return [full(items),say()]`), [{ iron: 7, qsand: 2, ice: 9, mulch: 2, glass: 1, ironbar: 2 }, ['In stock', 'In stock', 'In stock']]);

  // ---------- saving ----------
  ok('a reload goes on where it was', await ev(farm + `have({lettuce:9});b.feed='lettuce';set('mulch',3);bin.inv={lettuce:3};bin.out={mulch:2};bin.prog=.5;const s=V.merge(JSON.parse(JSON.stringify(S))),o=s.objs.find(q=>q.id===7);return [s.fixes,o.k,o.inv,o.out,o.prog,s.mlinks[2].on,s.mlinks[2].feed,s.keep.map(q=>[q.k,q.n]),s.dataLinks.length===S.dataLinks.length]`), [[], 'xfixture', { lettuce: 3 }, { mulch: 2 }, .5, 'g7', 'lettuce', [['mulch', 3]], true]);
  ok('a material it cannot use is reset', await ev(farm + `const d=JSON.parse(JSON.stringify(S));d.mlinks[2].feed='iron';d.mlinks.push({id:15,k:'dlink',on:'fixture'});const s=V.merge(d);return [s.mlinks.map(m=>m.on),s.mlinks[2].feed]`), [['print', 'g5', 'g7'], null]);
  ok('and it works after loading', await ev(farm + `have({lettuce:9});b.feed='lettuce';gm.S=V.merge(JSON.parse(JSON.stringify(S)));M.resetActors();gm.started=true;for(let i=0;i<800;i++){gm.S.power=20;M.sim(.05);}const r=full(gm.S.drives[1].items);gm.S=S;M.resetActors();gm.started=true;return [r.mulch,(r.lettuce||0)+(gm.S.drives[1].items.lettuce-9)]`), [4, 0]);

  // ---------- placing, windows ----------
  ok('indoors only, and no cable', await ev(farm + `return [W.fitsOut({k:'xfixture',x:0,y:320,w:16,h:13}),W.indoorB(bin),W.plugs(bin),gm.LINK.has('g7')]`), [false, true, false, true]);
  ok('the facts for its page', await ev(farm + `const H=await import('/js/handbook.js');return [H.fact('xfixture'),H.fact('xgrinder')===H.fact('grinder'),H.fact('xprinter')]`), ['<p>Uses 2 kW while working, 6 s for each item. Takes lettuce or strawberries, 2 at a time.</p>', true, '<p>Uses 72 kW while printing.</p>']);
  await ev(farm + `S.bag={lettuce:5};S.inv=[];M.P.x=448;M.P.y=330;gm.xmId=7;U.panel('machine');U.hud();`);
  ok('its window', await ev(`return [document.querySelector('#mtitle').textContent,document.querySelector('#mstat p').textContent,[...document.querySelectorAll('[data-x^="mlfeed:"]')].map(e=>e.textContent)]`), ['Test bin #7', 'Waiting for lettuce or strawberries, 2 at a time', ['Nothing', 'Mulch from lettuce', 'Mulch from strawberry']]);
  await click('[data-x="xfeed"]');
  ok('Add all fills it', await ev(`S.power=20;run(.2);return [S.bag.lettuce||0,S.objs[4].inv.lettuce,document.querySelector('#mstat p').textContent]`), [0, 5, 'Making mulch, 2 kW']);
  await shot('machine');
  ok('the power window and the menu name it', await ev(`U.panel('power');U.hud();const t=document.querySelector('#pinfo').textContent;U.panel(null);return [/Test bin.*2/.test(t),JSON.stringify(U.statsOf('g7')).includes('Making mulch')]`), [true, true]);
  await ev(`gm.xmId=7;S.objs[4].inv={};S.objs[4].out={mulch:2};U.panel('machine');U.hud();`);
  await click('[data-x="xoutbag"]');
  ok('Take all empties it', await ev(`return [S.bag.mulch,Object.values(S.objs[4].out).some(Boolean)]`), [2, false]);
} catch (e) { failed++; console.log('FAIL', e.message); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
