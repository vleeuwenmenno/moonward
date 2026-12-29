// Plays the start of a new farm in headless Chromium and checks local storage.
// Run: node tests/storage.mjs [folder for screenshots]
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
  await load();
  const oldSave = JSON.stringify({ v: 5, rooms: [], plots: [], cr: 3, mat: { iron: 9 } });
  await ev(`localStorage.setItem('moonfarm_2',${JSON.stringify(oldSave)})`);
  await load();
  await click('[data-m="view:load"]');
  ok('old save is shown as an older version', await ev(`return document.querySelector('#menu').textContent.includes('Older version')&&!document.querySelector('[data-m="play:2"]')`));
  await click('[data-m="view:main"]'); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  ok('new farm: kit in cargo, nothing stored', await ev(`return [S.v,S.cargo,S.mat,S.sh.mat]`), [7, { shelter: 1, printer: 1 }, {}, {}]);
  await ev(`run(10,()=>S.landed);I.act(108,150);run(5,()=>S.stepped);I.act(108,150);run(10,()=>M.P.in==='ship')`);
  ok('lander opens its cargo', await ev(`return [U.isOn('store'),document.querySelector('#store h2').textContent]`), [true, 'Lander cargo']);
  await shot('cargo');
  await shift(inBox('cargo', 'Starter shelter'));
  ok('shelter taken from cargo', await ev(`return [${some('S.cargo')},S.bag.shelter]`), [{ printer: 1 }, 1]);
  await shift(inBox('cargo', '3D printer'));
  ok('printer does not fit beside it', await ev(`return [S.cargo.printer,S.bag.printer||0]`), [1, 0]);
  await shift(inBox('bag', 'Starter shelter'));
  ok('the shelter can go back into the cargo', await ev(`return [S.bag.shelter,S.cargo.shelter]`), [0, 1]);
  // taking the printer first must never lock you out of the shelter
  const kit = () => ev(`return [${some('S.bag')},${some('S.cargo')},gm.hand&&gm.hand.k,document.querySelector('#storeinfo small').textContent.includes('Put the printer back')]`);
  await shift(inBox('cargo', '3D printer'));
  ok('printer first: the window says to put it back', await kit(), [{ printer: 1 }, { shelter: 1 }, null, true]);
  await shot('cargo-printer');
  await shift(inBox('bag', '3D printer'));
  ok('printer first: it goes back', await kit(), [{}, { shelter: 1, printer: 1 }, null, false]);
  await shift(inBox('cargo', '3D printer'));
  await drag(inBox('cargo', 'Starter shelter'), inBox('bag', '3D printer'));
  await ev(`U.panel(null);gm.st='ship';U.panel('store')`);
  ok('printer first: dragging the shelter onto it swaps them', await kit(), [{ shelter: 1 }, { printer: 1 }, null, false]);
  await ev(`S.bag={iron:2};S.cargo={shelter:1};S.inv=[];S.cargoInv=[]`);
  await shift(inBox('bag', 'Iron ore'));
  ok('the cargo takes nothing else', await ev(`return [S.bag.iron,S.cargo.iron||0]`), [2, 0]);
  await ev(`S.bag={printer:1};S.inv=[];S.cargoInv=[]`);
  // nor may running out of air
  ok('running out of air never costs you the shelter', await ev(`const k=[S.bag,S.cargo,S.objs];S.bag={shelter:1,iron:0};S.cargo={printer:1};M.faint();const r=S.bag;return [r,D.keeps('shelter')]`), [{ shelter: 1 }, true]);
  ok('a farm that already lost it gets it back in the lander', await ev(`gm.started=true;U.hideModal&&U.hideModal();document.querySelectorAll('.panel.on').forEach(e=>e.classList.remove('on'));S.bag={};S.cargo={printer:1};M.resetActors();const a=S.cargo.shelter;M.resetActors();const b=S.cargo.shelter;S.cargo={printer:1};S.bag={shelter:1};M.resetActors();return [a,b,S.cargo.shelter||0]`), [1, 1, 0]);
  await ev(`document.querySelectorAll('#modal button,.modal button').forEach(b=>b.offsetParent&&b.click());S.inv=[];M.P.in='ship';S.cargo={shelter:1};U.panel(null);gm.st='ship';U.panel('store')`);
  await ev(`S.bag={printer:1};S.inv=[];S.cargoInv=[];U.hud()`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 393, height: 760, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await ev(`gm.touchy=true;U.hud()`); await sleep(200);
  await shot('cargo-phone');
  await tap(inBox('bag', '3D printer')); await tap('[data-cell="cargo,3,1"]');
  ok('phone: tapping puts the printer back', await kit(), [{}, { shelter: 1, printer: 1 }, null, false]);
  await tap(inBox('cargo', 'Starter shelter')); await tap('[data-cell="bag,0,0"]');
  await ev(`U.panel(null);gm.st='ship';U.panel('store')`);
  ok('phone: then the shelter can be taken', await kit(), [{ shelter: 1 }, { printer: 1 }, null, false]);
  await ev(`S.bag={printer:1};S.cargo={shelter:1};S.inv=[];S.cargoInv=[];U.hud()`);
  await tap(inBox('cargo', 'Starter shelter')); await tap('[data-cell="bag,0,0"]');
  await ev(`U.panel(null);gm.st='ship';U.panel('store')`);
  ok('phone: tapping the shelter and then the printer swaps them', await kit(), [{ shelter: 1 }, { printer: 1 }, null, false]);
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await ev(`gm.touchy=false;U.hud()`);
  await ev(`U.panel(null);I.startPlace('shelter');I.endMove(true);run(20,()=>M.pod())`);
  ok('shelter placed', await ev(`return !!M.pod()`));
  ok('mining works by hand', await ev(`M.addTask({k:'ore',i:(await import('/js/guide.js')).nearest('iron').id});run(60,()=>S.bag.iron>=3);M.P.queue=[];M.P.cur=null;return S.bag.iron>=3`));
  await ev(`S.bag={iron:5,silicon:2};M.P.path=[];M.addTask({k:'ent',i:'pod'});run(60,()=>M.P.in==='pod')`);
  await click('[data-x="pod:pod"]'); await click('[data-x="pod:furnace"]');
  await click('[data-x="feed"]');
  ok('furnace takes one kind', await ev(`return [${some('S.sh.fin')},${some('S.bag')},${some('S.fin')}]`), [{ iron: 5 }, { silicon: 2 }, {}]);
  await ev(`run(82)`); await click('[data-x="feed"]'); await ev(`run(34)`);
  ok('smelted in the shelter furnace', await ev(`return ${some('S.sh.fout')}`), { ironbar: 5, wafer: 2 });
  await drag(inBox('shfout', 'Iron plate'), '#machine [data-tostore]');
  await click(inBox('shfout', 'Silicon wafer')); await click('#machine [data-tostore]');
  ok('drag and click to shelter storage', await ev(`return [${some('S.sh.mat')},${some('S.sh.fout')},S.mat]`), [{ ironbar: 5, wafer: 2 }, {}, {}]);
  await ev(`U.goBack()`); await click('[data-x="pod:craft"]'); await click('[data-x="pick:room"]');
  ok('exact materials: Print on, no arrows', await ev(`return [document.querySelector('[data-craft="room"]').disabled,document.querySelectorAll('#cdet .side').length]`), [false, 0]);
  await shot('printer');
  await click('[data-craft="room"]');
  ok('paid once from the shelter', await ev(`return [${some('S.sh.mat')},S.sh.job.id,S.job]`), [{}, 'room', null]);
  await ev(`run(4);V.save()`);
  const left = await ev(`return Math.round(S.sh.job.t)`);
  await load(); await click('[data-m="play:1"]');
  ok('running print survives a reload', await ev(`return [S.sh.job.id,S.sh.job.t<=${left}&&S.sh.job.t>${left - 4},S.cargo.printer]`), ['room', true, 1]);
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true;run(9)`);
  await click('[data-x="pod:pod"]'); await click('[data-x="pod:craft"]');
  await shift(inBox('shout', 'Base room'));
  ok('room sent to the backpack', await ev(`return [S.bag.room,${some('S.sh.out')}]`), [1, {}]);

  await ev(`S.bag={iron:8,copper:8,quartz:8};S.sh.mat={iron:63};U.goBack()`); await click('[data-x="pod:store"]');
  await shift(inBox('bag', 'Iron ore'));
  ok('63 + 8 iron uses a second slot', await ev(`return [S.sh.mat.iron,D.usedCells(S.sh.mat,'sh')]`), [71, 2]);
  await ev(`S.sh.mat={iron:7*64+60}`); await click('[data-x="shall"]');
  ok('full shelter refuses, nothing lost', await ev(`return [${some('S.sh.mat')},${some('S.bag')}]`), [{ iron: 508 }, { copper: 8, quartz: 8 }]);
  await ev(`S.bag={iron:8}`); await shift(inBox('bag', 'Iron ore'));
  ok('only the 4 that fit go in', await ev(`return [S.sh.mat.iron,S.bag.iron]`), [512, 4]);
  await shot('shelter-full');
  await ev(`S.bag={copper:1};U.hud()`); await click(inBox('bag', 'Copper ore')); await click('[data-cell="sh,0,0"]');
  ok('swap that cannot fit is refused', await ev(`return [S.sh.mat.iron,S.sh.mat.copper||0,S.bag.copper]`), [512, 0, 1]);
  await ev(`U.goBack();S.bag={};S.sh.mat={iron:8,printer:1}`); await click('[data-x="pod:store"]'); await right(inBox('sh', 'Iron ore'));
  ok('right-click holds half', await ev(`return gm.hand&&gm.hand.n`), 4);
  await ev(`U.goBack()`);
  ok('closing keeps held items', await ev(`return [gm.hand,S.sh.mat.iron]`), [null, 8]);
  ok('a printer in the shelter counts as owned', await ev(`return [!!D.hasPrinter(),D.made('printer')]`), [true, 2]);

  await ev(`S.sh.mat={ironbar:64};S.mat={ironbar:3};gm.st='base'`);
  ok('base printer sees only base storage', await ev(`return [D.canPay({ironbar:3}),D.canPay({ironbar:4})]`), [true, false]);
  await ev(`M.craft('cable')`);
  ok('base and shelter jobs are separate', await ev(`const r=[S.job.id,S.mat.ironbar,S.sh.mat.ironbar,S.sh.job];gm.st='pod';M.craft('pole');r.push(S.sh.job.id,S.sh.mat.ironbar);return r`), ['cable', 2, 64, null, 'pole', 63]);
  await ev(`S.up.printer=1;for(let i=0;i<4;i++){S.power=20;run(3);}`);
  ok('each print lands in its own tray', await ev(`return [${some('S.out')},${some('S.sh.out')}]`), [{ cable: 4 }, { pole: 2 }]);
  await ev(`S.bag={iron:32};U.give('cable',3)`);
  ok('refund with a full backpack goes to a crate', await ev(`return [S.salv.length,S.salv[0].items,S.sh.mat.cable||0,S.mat.cable||0]`), [1, { cable: 3 }, 0, 0]);

  await ev(`S.rooms=[[6,1]];S.lockOff=0;S.lock=[6,1,'E'];S.air=S.bar=1;S.up.furnace=1;delete S.off.store;M.P.in=null;S.sh.job=null;S.sh.mat={ironbar:1}`);
  ok('shelter cannot be recycled with things inside', await ev(`return U.podWhy()`), 'Empty the shelter first: its storage, printer and furnace.');
  ok('lander cannot be recycled with cargo inside', await ev(`return U.landerWhy()`), 'Empty the cargo hold first.');
  await ev(`S.sh.mat={};S.sh.out={};S.cargo={}`);
  ok('both can go once empty', await ev(`return [U.podWhy(),U.landerWhy()]`), ['', '']);
  // the base: rooms, its own printer, no shared storage
  await ev(`const W=await import('/js/world.js');S.salv=[];S.bag={ironbar:8,wafer:8,lettuce:8,iron:8};S.sh.mat={ironbar:20};S.mat={};S.out={};S.job=null;S.rooms=[[6,1],[7,1],[8,1]];S.lock=[8,1,'E'];S.lockOff=0;S.air=S.bar=1;S.pos.print=[24+6*56+20,80+56+14];S.pos.furnace=[24+7*56+20,80+56+14];S.up.printer=S.up.furnace=1;delete S.off.print;delete S.off.furnace;S.objs=S.objs.filter(o=>o.k==='shelter');S.objs.push({id:50,k:'solar',x:24+7*56,y:80+56*3+20,w:25,h:16,e:0,dust:0});S.wires=[['base','g50']];W.applyPos();W.relayout();M.P.in=null;M.P.path=[];M.P.queue=[];M.P.cur=null;M.P.x=24+6*56+30;M.P.y=80+56+40;M.P.suit=0;S.power=20;M.addTask({k:'print'});run(20,()=>U.isOn('craft'))`);
  ok('base printer opens without taking anything', await ev(`return [U.isOn('craft'),${some('S.mat')},S.bag.iron]`), [true, {}, 8]);
  await shot('base-printer-empty');
  await click('#craft [data-x="shall"]');
  ok('Add all loads recipe materials', await ev(`return [${some('S.mat')},${some('S.bag')}]`), [{ ironbar: 8, wafer: 8, lettuce: 8, iron: 8 }, {}]);
  await shift(inBox('stock', 'Lettuce'));
  ok('materials can be taken back out', await ev(`return [S.mat.lettuce,S.bag.lettuce]`), [0, 8]);
  await click('[data-x="pick:lab"]');
  ok('one-off items print one at a time', await ev(`return [document.querySelector('[data-craft="lab"]').disabled,document.querySelectorAll('#cdet .side').length]`), [false, 0]);
  await click('[data-craft="lab"]'); await shot('base-printer');
  ok('paid from this printer only', await ev(`return [${some('S.mat')},S.job.id,${some('S.sh.mat')}]`), [{ ironbar: 4, wafer: 6, iron: 8 }, 'lab', { ironbar: 20 }]);
  ok('another printer cannot make a second lab', await ev(`const o={id:70,k:'xprinter',recipe:'lab',inv:{ironbar:4,wafer:2}};const {startXPrint}=await import('/js/machines.js');return startXPrint(o)`), false);
  ok('no terminal recipes left', await ev(`return D.RECIPES.filter(r=>/store/.test(r[0])).length+D.ALL.filter(k=>/^w?store$/.test(k)).length`), 0);
  await ev(`for(let i=0;i<3;i++){S.power=20;run(3);}S.mat={iron:8*64}`);
  await ev(`S.bag={copperbar:8};U.hud()`); await click('#craft [data-x="shall"]');
  ok('full printer refuses, nothing lost', await ev(`return [S.mat.copperbar||0,S.bag.copperbar]`), [0, 8]);
  ok('full printer cannot be picked up', await ev(`S.bag={};S.out={};return U.deconWhy('print')`), 'Finish printing and empty the printer first');

  await ev(`U.panel(null);const W=await import('/js/world.js');S.mat={sci1:5};S.bag={sci1:2};S.tech={};S.res=null;S.up.lab=1;U.doX('res:grinder')`);
  ok('research ignores packs in the printer', await ev(`return [S.res,S.bag.sci1,S.mat.sci1]`), [null, 2, 5]);
  await ev(`S.bag={sci1:3};U.doX('res:grinder')`);
  ok('research uses the backpack', await ev(`return [S.res.id,S.bag.sci1,S.mat.sci1]`), ['grinder', 0, 5]);

  await ev(`S.bag={iron:32};S.up.lab=0;S.res=null;U.use('g50','unplug')`);
  ok('unplugging needs room', await ev(`return [S.wires.length,S.salv.length]`), [1, 0]);
  await ev(`S.sh.mat={};S.sh.out={};S.sh.fin={};S.sh.fout={};S.cargo={};S.air=S.bar=1;U.recycleLander()`);
  ok('lander parts wait in a crate, panel stays connected', await ev(`return [S.rocket,S.salv.map(c=>c.items),gm.LINK.has('g50')]`), ['gone', [{ ironbar: 6, wafer: 2, copperbar: 2, talloy: 2 }], true]);
  await ev(`S.air=S.bar=1;S.wires.push(['g50','g'+M.pod().id]);U.recycle()`);
  ok('shelter parts wait in a crate with its cable', await ev(`return [!!M.pod(),S.salv.reduce((a,c)=>{for(const k in c.items)a[k]=(a[k]||0)+c.items[k];return a},{})]`), [false, { ironbar: 14, wafer: 6, copperbar: 6, talloy: 2, cable: 1 }]);
  await ev(`V.save()`); await load(); await click('[data-m="play:1"]');
  ok('crates survive a reload', await ev(`return S.salv.length>0&&S.salv[0].items.ironbar>0`));
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true;S.bag={};S.mi=99;window.crates=S.salv.length;const c=S.salv[0];M.P.x=c.x+7;M.P.y=c.y+24;gm.oxy=90;I.act(c.x+7,c.y+5);run(20,()=>U.isOn('store'))`);
  ok('clicking a crate opens it', await ev(`return [U.isOn('store'),document.querySelector('#store h2').textContent]`), [true, 'Salvage crate']);
  await shot('crate');
  await ev(`const i=S.salv.find(c=>c.id===gm.crateId).items;for(const k in i)i[k]=k==='ironbar'?8:k==='wafer'?3:0;U.hud()`);
  await click('[data-x="salvall"]'); await ev(`run(.2)`);
  ok('an emptied crate disappears', await ev(`return [S.bag.ironbar,S.bag.wafer,window.crates-S.salv.length,U.isOn('store')]`), [8, 3, 1, false]);
  ok('a farm saved mid-update loses only its terminals', await ev(`const d=JSON.parse(JSON.stringify(S));delete d.salv;d.wall=[{id:1,k:'wstore',at:[6,1,'N']}];d.mat={store:1,iron:9};const m=V.merge(d);return [m.wall,m.mat,m.salv]`), [[], { iron: 9 }, []]);
  ok('too much in the printer moves to a crate', await ev(`S.salv=[];S.mat={iron:600,wafer:3};U.settle();return [S.mat.iron+S.salv[0].items.iron,D.usedCells(S.mat,'stock')<=8,S.mat.wafer]`), [600, true, 3]);
  ok('lab in a chest is not printable again', await ev(`S.mat={};S.out={};S.up.lab=0;S.objs.push({id:99,k:'chest',x:0,y:0,w:16,h:10,items:{lab:1},label:'Ore 🪨 → 鉄'});return D.lvl('lab')`), 1);
  ok('save code with emoji round-trips', await ev(`V.copySave();return V.merge(JSON.parse(atob(document.querySelector('#code').value))).objs.at(-1).label`), 'Ore 🪨 → 鉄');
  ok('old save left untouched', await ev(`return localStorage.getItem('moonfarm_2')===${JSON.stringify(oldSave)}`));
  ok('old save code is refused', await ev(`try{V.merge({v:5,rooms:[]});return 'loaded'}catch(e){return e.message}`), 'old save');

  // empty rooms: free without air, and the last one can be picked up
  const rooms = (n, more = '') => ev(`const W=await import('/js/world.js');U.panel(null);gm.arr=false;gm.wire=null;M.P.queue=[];M.P.cur=null;M.P.path=[];M.P.lock=null;M.P.in=null;S.wall=[];S.salv=[];S.belts={};S.pipes=[];S.up.cat=S.up.lights=0;S.hop={};for(const k in W.ITEMS)S.off[k]=1;S.up.printer=S.up.furnace=S.up.lab=S.up.grinder=S.up.rug=0;S.rooms=Array.from({length:${n}},(_,i)=>[6+i%5,1+Math.floor(i/5)]);S.lockOff=1;S.bar=S.air=0;gm.genOn=false;S.cargo={};S.objs=[{id:900,k:'shelter',x:280,y:220,w:44,h:20,e:0,dust:0},{id:901,k:'pole',x:24+56*6+20,y:80+56*2+12,w:6,h:6,e:0,dust:0}];S.wires=[['base','g901']];S.bag={};S.res=null;S.job=null;S.t=100;[M.P.x,M.P.y]=[24+56*6+28,80+56+28];W.relayout();${more}`);
  await rooms(10);
  ok('empty rooms without air use no power', await ev(`S.wires.push(['base','g900']);(await import('/js/world.js')).relayout();S.power=4;M.sim(1);return [D.lifeUse(),D.lightUse(),+(S.power-4).toFixed(3)]`), [0, 0, 0.05]);
  ok('rooms with air use 0.3 kW each', await ev(`S.bar=S.air=1;return Math.round((D.lifeUse()+D.lightUse())*600)/10`), 3);
  const speed = async n => { await rooms(n); return ev(`S.wires.push(['base','g900']);(await import('/js/world.js')).relayout();S.power=3;gm.cut=true;S.sh.job={id:'solar',t:8,n:1,done:0};let s=0;while(S.sh.job&&s<3600){M.sim(.1);s+=.1;}S.sh.out={};return Math.round(s)`); };
  ok('empty rooms do not slow the shelter printer', await speed(15) === await speed(0));
  await rooms(2); ok('a room next to another can still go', await ev(`return U.deconWhy('room:7,1')`), '');
  await rooms(1); ok('the last room can be picked up', await ev(`const why=U.deconWhy('room:6,1');U.deconstruct('room:6,1');M.update(.05);return [why,S.rooms.length,S.bag.room,S.bag.cable,S.wires.length,S.bar]`), ['', 0, 1, 1, 0, 0]);
  ok('the game runs on without a base', await ev(`run(3);const W=await import('/js/world.js');gm.oxy=90;M.addTask({k:'ent',i:'pod'});run(30,()=>M.P.in==='pod');return [M.P.in,(I.startPlace('room'),!!gm.NEW&&gm.arrD.ok),(I.endMove(true),run(30,()=>S.rooms.length>0),S.rooms.length)]`), ['pod', true, 1]);
  await rooms(1, `S.lockOff=0;S.lock=[6,1,'E'];W.relayout();`); ok('last room: airlock first', await ev(`return U.deconWhy('room:6,1')`), 'Pick up the airlock first');
  await rooms(1, `S.objs=S.objs.filter(o=>o.k!=='shelter');S.rocket='gone';W.relayout();`); ok('last room stays when it is the only shelter left', await ev(`return U.deconWhy('room:6,1')`), 'Keep one room: the shelter and the lander are gone');
  await rooms(0, `S.rocket='lander';W.relayout();`);

  // The bar: drag an icon onto the ground, or click it
  const base = `U.panel(null);gm.arr=false;gm.NEW=null;U.hideCtx();gm.wire=null;M.P.in=null;M.P.lock=null;S.lockOff=1;S.rooms=[];S.wires=[];S.objs=S.objs.filter(o=>o.k==='shelter');S.objs.push({id:S.nid++,k:'pole',x:120,y:250,w:6,h:6,e:0,dust:0});S.salv=[];S.bag={solar:2,cable:2,room:1};const W=await import('/js/world.js');W.relayout();S.gh=1;gm.S.did={...S.did};U.hud()`;
  // a free spot on screen for k, clear of the toolbar
  const spot = k => ev(`const r=document.querySelector('#c').getBoundingClientRect(),D2=D.SIZE[${JSON.stringify(k)}],W=await import('/js/world.js');for(let y=r.top+r.height*.4;y<r.top+r.height*.75;y+=12)for(let x=r.left+r.width*.25;x<r.left+r.width*.75;x+=12){const g={k:${JSON.stringify(k)},x:Math.round(((x-r.left)/r.width*gm.VW+gm.camX-D2[0]/2)/4)*4,y:Math.round(((y-r.top)/r.height*gm.VH+gm.camY-D2[1]/2)/4)*4,w:D2[0],h:D2[1]};if(W.fitsOut(g)&&document.elementFromPoint(x,y)?.id==='c')return {x,y};}return null`);
  const under = p => ev(`const r=document.querySelector('#c').getBoundingClientRect(),n=gm.NEW;if(!gm.arr||!n)return 'no ghost';const x=(n.x+n.w/2-gm.camX)/gm.VW*r.width+r.left,y=(n.y+n.h/2-gm.camY)/gm.VH*r.height+r.top,z=r.width/gm.VW;return Math.abs(x-${p.x})<=5*z&&Math.abs(y-${p.y})<=5*z`);
  const buttons = `return getComputedStyle(document.querySelector('#ctx')).display!=='none'&&!!document.querySelector('#ctx [data-mv="1"]')`;
  await ev(base); let from = await at('#carry [data-place="solar"]'), to = await spot('solar');
  await mouse('mousePressed', from); await mouse('mouseMoved', { x: from.x + 12, y: from.y }); await sleep(400);
  ok('drag shows the icon at the pointer', await ev(`return getComputedStyle(document.querySelector('#hand')).display`), 'block');
  await mouse('mouseMoved', { x: to.x - 30, y: to.y - 10 }); await mouse('mouseMoved', to);
  ok('drag: ghost follows the pointer', await under(to)); ok('drag: no buttons until release', await ev(buttons), false);
  await mouse('mouseReleased', to); await sleep(100);
  ok('drop: ghost stays with its buttons', [await under(to), await ev(buttons), await ev(`return S.bag.solar`)], [true, true, 2]);
  await shot('build-drop');
  await click('[data-mv="0"]'); ok('cancel keeps the item', await ev(`return [gm.arr,S.bag.solar]`), [false, 2]);
  await ev(base); from = await at('#carry [data-place="solar"]'); to = await spot('solar');
  await mouse('mousePressed', from); await mouse('mouseMoved', to); await mouse('mouseReleased', to); await click('[data-mv="1"]'); await ev(`run(60,()=>S.objs.some(o=>o.k==='solar'))`);
  ok('confirm builds it', await ev(`return [S.objs.filter(o=>o.k==='solar').length,S.bag.solar]`), [1, 1]);
  await ev(base); await click('#carry [data-place="solar"]');
  ok('plain click still starts placing', await ev(`return !!gm.NEW`) && await ev(buttons));
  await ev(base); from = await at('#carry [data-place="solar"]'); await mouse('mousePressed', from); await mouse('mouseMoved', { x: from.x + 14, y: from.y }); await mouse('mouseReleased', { x: from.x + 14, y: from.y }); await sleep(60);
  ok('a wobbly click still works', await ev(`return [!!gm.NEW,gm.toolD]`), [true, null]);
  await ev(base); from = await at('#carry [data-wire]'); to = await spot('solar'); await mouse('mousePressed', from); await mouse('mouseMoved', to); await mouse('mouseReleased', to); await sleep(60);
  ok('dropping Cable starts connecting', await ev(`return [gm.wire,getComputedStyle(document.querySelector('#hand')).display]`), [{ a: null }, 'none']);
  await ev(`gm.wire=null;U.panel(null)`);

  // phone, by touch
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true });
  await load(); await tap('[data-m="view:new"]'); await tap('[data-m="new:3"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.cargo={};S.objs.push({id:S.nid++,k:'shelter',x:180,y:200,w:44,h:20,e:0,dust:0});S.bag={ironbar:8,wafer:4};const W=await import('/js/world.js');W.relayout();M.addTask({k:'ent',i:'pod'});run(30,()=>M.P.in==='pod')`);
  await tap('[data-x="pod:pod"]'); await tap('[data-x="pod:store"]');
  await tap(inBox('bag', 'Iron plate')); await tap('[data-cell="sh,3,1"]');
  ok('phone: tap item, tap slot', await ev(`return [S.sh.mat.ironbar,S.bag.ironbar]`), [8, 0]);
  await shot('phone-shelter');
  await ev(`U.goBack()`); await tap('[data-x="pod:craft"]'); await tap('[data-x="shall"]');
  ok('phone: Store all at the printer', await ev(`return ${some('S.sh.mat')}`), { ironbar: 8, wafer: 4 });
  await shot('phone-printer');
  await ev(`U.panel(null);gm.st='base';M.P.in=null;const W=await import('/js/world.js');M.P.x=W.ITEMS.print.x;M.P.y=W.ITEMS.print.y+24;S.up.printer=1;S.bag={ironbar:8};U.panel('craft')`);
  await tap('#craft [data-x="shall"]'); await shot('phone-base-printer');
  ok('phone: Add all at the base printer', await ev(`return S.mat.ironbar`), 8);
  ok('phone: nothing wider than the screen', await ev(`return document.querySelector('#craft').getBoundingClientRect().right<=innerWidth`));
  await ev(base); from = await at('#carry [data-place="solar"]'); to = await spot('solar');
  const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
  await touch('touchStart', from); await touch('touchMove', { x: from.x, y: from.y - 20 }); await touch('touchMove', { x: to.x, y: to.y + 20 }); await touch('touchMove', to); await sleep(100);
  ok('phone: ghost follows the finger', await under(to)); await touch('touchEnd'); await sleep(100);
  ok('phone: buttons after release', [await under(to), await ev(buttons)], [true, true]); await shot('phone-build-drop');
  await tap('[data-mv="0"]'); await ev(base); await tap('#carry [data-place="solar"]'); ok('phone: tap still starts placing', await ev(`return !!gm.NEW`));
  // a tap chooses an item where it lies; only a finger that moves takes it along
  await ev(base + `;U.hideCtx();S.bag={cargo:1,iron:5};S.inv=[{k:'cargo',n:1,x:0,y:0},{k:'iron',n:5,x:1,y:0}];U.panel('inv')`);
  const look = () => ev(`const s=document.querySelector('#invinfo .slot.sel'),shown=i=>getComputedStyle(document.querySelector(i)).display!=='none';return [gm.hand?.k||null,s&&s.dataset.cell,s&&s.getAttribute('aria-label'),shown('#hand'),shown('#drop')]`);
  await tap(inBox('bag', 'Cargo airlock')); await shot('phone-chosen');
  ok('phone: a tapped item stays in its slot, marked', await look(), ['cargo', 'bag,0,0', 'Cargo airlock', false, false]);
  ok('phone: with its button below', await ev(`return !!document.querySelector('#invinfo [data-place="cargo"]')`));
  await tap(inBox('bag', 'Cargo airlock')); ok('phone: a second tap lets go', await look(), [null, null, null, false, false]);
  await tap(inBox('bag', 'Iron ore')); await tap('[data-x="half"]'); ok('phone: half a stack: the slot stays marked', (await look()).slice(0, 2), ['iron', 'bag,1,0']);
  await tap('[data-cell="bag,1,1"]'); ok('phone: and the other half goes where you tap', await ev(`return S.inv.filter(s=>s.k==='iron').map(s=>[s.n,s.x,s.y])`), [[2, 1, 0], [3, 1, 1]]);
  from = await at(inBox('bag', 'Cargo airlock')); to = await at('[data-cell="bag,0,1"]');
  await touch('touchStart', from); await touch('touchMove', { x: from.x + 5, y: from.y + 5 }); ok('phone: a finger that trembles does not drag', (await look()).slice(1), ['bag,0,0', 'Cargo airlock', false, false]);
  await touch('touchMove', { x: from.x, y: from.y + 20 }); await touch('touchMove', to); ok('phone: one that moves does', await look(), ['cargo', null, null, true, true]);
  await touch('touchEnd'); await sleep(100); ok('phone: and drops it there', await ev(`return [S.inv.find(s=>s.k==='cargo').y,gm.hand,getComputedStyle(document.querySelector('#hand')).display]`), [1, null, 'none']);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
