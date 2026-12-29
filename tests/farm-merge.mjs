// The merged farm in headless Chromium: a farm of version 219 plays on and gets a large glass dome, apple trees, the Farm rover, the Farm computer and a Seed table; a mixed harvest by hand and by machines, trees that lost their dome, a damaged dome with a recycler, and the power forecast.
// node tests/farm-merge.mjs [screenshot folder]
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),W=await import('/js/world.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
// a yes to clearing a plant only counts when the question has been there for a moment (ASKED in ui.js)
const PAUSE = 450, read = sel => /crop(Yes|Ripe)/.test(sel) && sleep(PAUSE);
const click = async (sel, o) => { await read(sel); const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { await read(sel); const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
// a press only lands where it should once a frame was drawn with the camera in its new place (skyOff in render.js)
const spot = (x, y) => ev(`await new Promise(f=>requestAnimationFrame(()=>requestAnimationFrame(f)));const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
const touch = (type, p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] });
const text = sel => ev(`return document.querySelector(${JSON.stringify(sel)}).innerText.replace(/\\s+/g,' ')`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };
// press the middle of a thing on the ground, as a player does, and wait until the astronaut is done
const press = async (id, finger) => {
  await ev(`gm.paused=false;const r=W.item('${id}');gm.panned=true;gm.camX=r.x+r.w/2-gm.VW/2;gm.camY=r.y+r.h/2-gm.VH/2;`);
  const [x, y] = await ev(`const r=W.item('${id}');return [r.x+r.w/2,r.y+r.h/2]`), p = await spot(x, y);
  if (finger) { await touch('touchStart', p); await touch('touchEnd'); } else { await mouse('mousePressed', p); await mouse('mouseReleased', p); }
  await sleep(40); await ev(`S.power=20;run(12,()=>!M.P.cur&&!M.P.queue.length)`);
};

// ---- the farm of version 219 and what is added to it ----
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4, X2 = X0 + 112, OLD = readFileSync(join(import.meta.dirname, 'saves', 'v219.json'), 'utf8');
// a tube to the east of it, a large glass dome behind that, and the middle of the dome
const DOME = [[10, 4, 'bigdome'], [11, 4, 'bigdome', 1], [11, 5, 'bigdome', 2], [10, 5, 'bigdome', 3]], CX = 24 + 56 * 11, CY = 80 + 56 * 5;
const thing = (k, id, x, y, more = '') => `S.objs.push({id:${id},k:'${k}',big:0,x:${x},y:${y},w:D.SIZE.${k}[0],h:D.SIZE.${k}[1],e:0,dust:0${more}});`;
const plot = c => `,plot:{c:${c ? `'${c}'` : null},g:${c ? .5 : 0},m:1}`;
// the farm loads again and stands still; only go() lets time pass
const open = async raw => { await ev(`gm.started=false;localStorage.moonfarm_1=JSON.stringify({...JSON.parse(${JSON.stringify(raw)}),last:Date.now()})`); await load(); await ev(`document.querySelector('[data-m="play:1"]').click();gm.paused=true`); await sleep(150); await ev(`document.querySelector('#modal').style.display='none'`); await zoom(2); };
const LIB = `const Q=await import('/js/plots.js'),H=await import('/js/water.js'),Z=await import('/js/sower.js'),Y=await import('/js/keep.js'),N=await import('/js/datanet.js'),R=await import('/js/recycler.js'),F=await import('/js/farmpc.js'),L=await import('/js/mach-link.js'),
  store=()=>Object.values(gm.S.drives)[0].items,full=o=>Object.fromEntries(Object.entries(o||{}).filter(e=>e[1])),id=i=>gm.S.objs.find(o=>o.id===i),
  go=(t,h=.1)=>{for(let i=0;i<Math.round(t/h);i++){const S=gm.S;S.power=S.core=20;gm.cut=false;S.air=S.bar=1;gm.genOn=false;if(i%50===0&&H.waterIn(W.tanks())<6)H.addWater(W.tanks(),6);M.sim(h);}},
  // everything there is, counted in plants: a crop is worth 3, a seed 1, and food and plant food 2 crops each. What a sower opened is in left
  worth=()=>{let a=0;const add=l=>{for(const k in l||{})a+=l[k]*(D.FOODS[k]||k==='plantfood'?6:D.KEYS.includes(k)?3:D.cropOf(k)?1:0);};for(const o of gm.S.objs){add(o.out);add(o.inv);add(o.items);for(const k in o.left||{})a+=o.left[k];}add(gm.S.bag);add(store());for(const k in gm.S.sowLeft||{})a+=gm.S.sowLeft[k];for(const k in gm.S.bits)add({[gm.S.bits[k].k]:1});return a;},
  // what is harvested comes in, and what is planted goes out
  book=()=>worth()-3*gm.S.st.harvest+gm.S.st.plant;`;
const go = code => ev(LIB + code);
// trees (411, 412), pots (413 to 416), a sower (409), a picker (410), the rover with its chest (431, 430), the Farm computer (420) for both sowers, and a Seed table (433) that Keep in stock feeds
const GROW = `for(const k of D.KEYS)S.up[k]=1;for(const k of ['shapes','green','bigdome','apple','collectSeeds','breeding','farmcart','farmpc','carrot','tomato'])S.tech[k]=1;S.rooms.push([9,4,'tube'],...${JSON.stringify(DOME)});
  ${thing('treebed', 411, CX - 12, CY - 12, plot('apple'))}${thing('treebed', 412, CX + 16, CY - 24, plot())}${[413, 414, 415, 416].map((i, n) => thing('pot', i, CX + 16 + n % 2 * 8, CY + 4 + (n >> 1) * 8, plot())).join('')}
  ${thing('sower', 409, CX - 8, CY - 30, `,pick:'apple',inv:{apple:2,seedTomato:5},left:{},pc:420`)}${thing('picker', 410, CX - 8, CY + 14, ',out:{}')}${thing('farmpc', 420, CX + 24, CY + 26, `,rows:[{k:'apple',n:18},{k:'tomato',n:30},{k:'wheat',n:60}]`)}
  ${thing('chest', 430, CX - 40, CY + 4, ',items:{}')}${thing('farmcart', 431, CX - 40, CY + 16)}${thing('xseed', 433, X0 + 94, Y0 + 30, ',inv:{wheat:1},out:{},prog:0')}
  S.objs.find(o=>o.id===9).pc=420;S.nid=500;{const K=await import('/js/mach-link.js');S.mlinks.push(K.newLink(434,'g433'));S.dataLinks.push(['g1','g434']);}gm.S=V.merge(JSON.parse(JSON.stringify(S)));M.resetActors();gm.started=true;W.relayout();`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable'); await screen(1440, 900, false); await load();

  // ---- a farm that the game of version 219 (commit 53d0d04) saved itself ----
  ok('a farm of version 219 loads without repairs and keeps every field it had, apart from the plan of Keep in stock, which is made again, and the time of day, which moves to the longer day', await ev(`const d=JSON.parse(${JSON.stringify(OLD)}),g=V.merge(JSON.parse(${JSON.stringify(OLD)})),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);for(const l of d.mlinks)delete l.auto;d.t=d.t*D.CYCLE/(d.cyc||720);d.cyc=D.CYCLE;return [g.fixes.length,Object.keys(d).filter(k=>k!=='fixes'&&!same(d[k],JSON.parse(JSON.stringify(g[k]??null))))]`), [0, []]);
  await open(OLD);
  ok('it plays on for 20 minutes: nothing lost or doubled, and Keep in stock meets its targets', await go(`const b=book(),h=S.st.harvest;go(1200);return [book()-b,S.st.harvest>h,S.keep.map(q=>store()[q.k]>=q.n),D.known('farmpc'),D.known('treebed')]`), [0, true, [true, true, true], false, false]);

  // ---- the same farm with a dome, trees, the rover, the Farm computer and a Seed table ----
  await open(OLD); await ev(GROW);
  ok('the dome and all machines load without repairs, and a sower keeps two different goods', await go(`go(.2);return [S.fixes?.length||0,S.rooms.slice(-4).map(r=>r[2]),S.objs.filter(o=>o.id>400).length,full(id(409).inv),id(409).pc,id(9).pc,N.netOf(S.mlinks[2])===N.netOf(id(1))]`), [0, Array(4).fill('bigdome'), 12, { apple: 2, seedTomato: 5 }, 420, 420, true]);
  ok('Keep in stock takes seeds as a target, next to the food and plant food it had', await go(`return [Y.setKeep(id(4),'seedWheat',9),S.keep.map(q=>q.k)]`), ['', ['flour', 'jam', 'plantfood', 'seedWheat']]);
  // by hand: three crops that the machines may not touch
  await ev(`S.bag={}`); // the backpack has four slots
  for (const i of [200, 201, 202]) { await press('g' + i); await ev(`gm.paused=true`); }
  ok('a mixed harvest by hand: strawberries, tomatoes and herbs', await ev(`return [S.bag.strawberry,S.bag.tomato,S.bag.herbs]`), [1, 1, 1]);
  // two hours, with a save and a load every ten minutes
  const RUN = `const b=book();let bad=0,mixed=0,rover=0,most=0;for(let i=0;i<720;i++){go(10);if(book()!==b)bad++;const s=gm.S.objs.find(o=>o.id===409);if(Object.keys(full(s.inv)).length===2)mixed++;const r=full(gm.S.objs.find(o=>o.id===431).items);if(Object.keys(r).length)rover++;most=Math.max(most,Object.keys(r).length);
    if(i%60===59){const a=worth(),was=JSON.stringify([full(s.inv),full(s.left)]);gm.S=V.merge(JSON.parse(JSON.stringify(gm.S)));M.resetActors();gm.started=true;W.relayout();const n=gm.S.objs.find(o=>o.id===409);if(worth()!==a||gm.S.fixes?.length||JSON.stringify([full(n.inv),full(n.left)])!==was)bad++;}}
    const S2=gm.S,box=full(id(430).items),v=F.survey();return {bad,mixed:mixed>0,rover:rover>0,most,box,store:full(store()),stock:v.stock,way:v.way,seen:Q.spots().map(q=>q.p.c),left:S2.mlinks.map(l=>[full(l.got),l.due||null])}`;
  const two = await go(RUN); console.log(`     2 hours: ${JSON.stringify(two)}`);
  ok('2 hours with 12 reloads: nothing lost or doubled, also not in the mixed slots of the sower', [two.bad, two.mixed], [0, true]);
  ok('the rover brings apples and tomatoes to the chest, and the computer has the apples it wants', [two.rover, two.box.apple >= 18, two.box.apple % 3, two.box.tomato > 0], [true, true, 0, true]);
  ok('the first round goes on: flour, jam, plant food and wheat seeds are in stock', [two.store.flour >= 12, two.store.jam >= 3, two.store.plantfood >= 4, two.store.seedWheat], [true, true, true, 9]);

  // ---- a Seed table with a crop by hand and one from the storage ----
  await open(OLD); await ev(GROW);
  ok('a crop by hand goes first, and 3 seeds for each crop are on their way', await go(`const l=S.mlinks[2],m=id(433);S.keep=[];go(.2);store().wheat=4;store().seedWheat=0;m.inv={wheat:1};l.send=0;const b=worth();Y.setKeep(id(4),'seedWheat',6);let most=0;for(let i=0;i<1200;i++){go(.1);most=Math.max(most,(m.inv.wheat||0)*3+(m.out.seedWheat||0)+(store().seedWheat||0));}return [store().seedWheat,m.out.seedWheat||0,m.inv.wheat||0,most<=9]`), [6, 3, 0, true]);

  // ---- trees that lost their dome ----
  await open(OLD); await ev(GROW);
  const COUNT = `const f=F.survey().way.apple||0,g=R.recyclerFit(id(30)),w=R.recycleLoad().reduce((a,l)=>a+l.flow,0);return [f,g.plants,+w.toFixed(6)]`;
  const inside = await go(COUNT); await ev(`for(const r of S.rooms)if(r[2]==='bigdome'){r[2]='green';r.length=3;}W.relayout()`); const outside = await go(COUNT), none = await go(`id(411).plot.c=null;` + COUNT);
  ok('a tree in a dome counts for the Farm computer, the advice and the forecast of a recycler', [inside[0], inside[1] - none[1], inside[2] > none[2]], [3, 1, true]);
  ok('a tree outside a dome counts for none of them', outside, none);

  // ---- a recycler inside a damaged dome ----
  ok('a Water recycler, a kitchen and a Seed table on a missing quarter do not stop the repair', await go(`const out=[];for(const k of ['wrecycle','xkitchen','xseed']){const d=JSON.parse(JSON.stringify(S));d.rooms=${JSON.stringify([[6, 4], [7, 4], [8, 4], [9, 4, 'tube'], DOME[0], DOME[1], DOME[3]])};d.objs=d.objs.filter(o=>o.id<400);d.objs.push({id:450,k,big:0,x:${CX + 8},y:${CY + 8},w:16,h:16,e:0,dust:0});d.nid=500;out.push(V.merge(d).rooms.filter(r=>r[2]==='bigdome').length);}return out`), [4, 4, 4]);

  // ---- the forecast knows every farm machine ----
  ok('the forecast counts the rover, the Farm computer, the sowers and a recycler that waits', await go(`S.t=D.DAY+180;S.power=S.core=11;gm.genOn=false;S.objs=S.objs.filter(o=>o.k!=='rtg'&&o.k!=='solar');W.relayout();for(const q of Q.spots())q.p.l=0;const off=(w,p=0)=>{gm.wants=w;id(30).pend=p;S.tankw.wtank=2;S.power=S.core=11;return M.forecast().dead??1e6;},a=off({});return [a>0,['farmcart','farmpc','sower'].map(k=>off({[k]:.03})<a),off({},8)<a]`), [true, [true, true, true], true]);
} catch (e) { failed++; console.log('FAIL', e.stack); await shot('failure'); }
ok('no errors on the page', errors, []);
console.log(failed ? `${failed} failed` : 'all passed');
ws.close(); browser.kill('SIGKILL'); server.close(); await sleep(200);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); } catch { /* still closing */ }
process.exit(failed ? 1 : 0);
