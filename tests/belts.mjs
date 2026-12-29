// Belt checks in headless Chromium: items, hatches, wall passes, full machines and laying by mouse and touch.
// node tests/belts.mjs [screenshot folder]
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
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  const line = `const a=obj(1,'chest',368,320,{items:{iron:20}}),f=obj(2,'xfurnace',432,320),b=obj(3,'chest',488,320,{items:{}});W.relayout();
    hat('48,40','hout',0);belt(['49,40','50,40','51,40','52,40'],0);hat('53,40','hin',0);hat('57,40','hout',0);belt(['58,40','59,40'],0);hat('60,40','hin',0);`;
  const count = `const n=k=>S.objs.reduce((t,o)=>t+(o.items?.[k]||0)+(o.inv?.[k]||0)+(o.out?.[k]||0),0)+Object.values(S.bits).filter(b=>b.k===k).length+(S.bag[k]||0)+S.salv.reduce((t,c)=>t+(c.items[k]||0),0);`;

  ok('chest to furnace to chest', await base(line + `sim(380);return [a.items,b.items,f.inv,Object.keys(S.bits).length]`), [{}, { ironbar: 20 }, {}, 0]);
  ok('nothing is lost or made on the way', await base(line + count + `const bad=[];for(let i=0;i<120;i++){sim(1.3);if(n('iron')+n('ironbar')!==20)bad.push(i);}return bad`), []);
  ok('any time step moves the same goods', await base(line + count + `for(const dt of [.016,.1,1,.37,.05])for(let i=0;i<80/dt;i++){S.power=20;M.sim(dt);if(n('iron')+n('ironbar')!==20)return 'lost at '+dt;}return b.items`), { ironbar: 20 });
  ok('a hatch hands out 30 a minute', await base(`const a=obj(1,'chest',368,320,{items:{iron:64}});const b=obj(3,'chest',488,320,{items:{}});W.relayout();hat('48,40','hout',0);belt([49,50,51,52,53,54,55,56,57,58,59].map(x=>x+',40'),0);hat('60,40','hin',0);sim(64);const q=b.items.iron;return q>=28&&q<=31`));
  ok('reload keeps items on belts', await base(line + count + `sim(9);const s=JSON.stringify([S.belts,S.bits,S.hat]),m=V.merge(JSON.parse(JSON.stringify(S)));return [Object.keys(S.bits).length>0,JSON.stringify([m.belts,m.bits,m.hat])===s]`), [true, true]);
  ok('offline: the line keeps working', await base(line + count + `S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});S.wires=[['base','g901']];W.relayout();S.power=20;M.catchUp(400);return [b.items,n('iron')+n('ironbar')]`), [{ ironbar: 20 }, 20]);

  // waiting
  ok('a full chest stops the line, nothing lost', await base(line + count + `b.items={copper:64*8};sim(120);return [n('iron')+n('ironbar'),b.items,Object.keys(S.bits).filter(k=>S.bits[k].k==='ironbar').length,B.pieceState('60,40')]`), [20, { copper: 512 }, 4, 'Small chest has no room for this']);
  ok('a wrong item waits at the furnace', await base(line + count + `a.items={lettuce:3};sim(30);return [n('lettuce'),S.bits['53,40'].k,B.pieceState('53,40')]`), [3, 'lettuce', 'Furnace has no room for this']);
  ok('a full machine stops before using more ore', await base(`const f=obj(2,'xfurnace',432,320,{inv:{iron:10},out:{ironbar:512}});W.relayout();sim(60);const r=[f.inv.iron,f.out.ironbar];f.out.ironbar=500;sim(200);return [...r,f.inv,f.out.ironbar]`), [10, 512, {}, 510]);
  ok('a full printer keeps its paid print', await base(`const p=obj(2,'xprinter',432,320,{out:{lettuce:512},job:{id:'cable',t:8,n:1,done:0}});W.relayout();sim(20);const r=!!p.job;p.out={};sim(1);return [r,p.job,p.out]`), [true, null, { cable: 4 }]);
  ok('no power: the furnace waits, items stay', await base(line + count + `for(let i=0;i<600;i++){S.power=0;gm.cut=true;S.t=D.DAY+140;M.sim(.05);}return [n('iron'),n('ironbar')]`), [20, 0]);
  ok('belts facing each other do not swap items', await base(`belt(['50,41'],0);belt(['51,41'],2);S.bits['50,41']={k:'iron',p:0};sim(5);return [S.bits,B.pieceState('50,41')]`), [{ '50,41': { k: 'iron', p: 1 } }, 'The next piece points the wrong way']);
  ok('a loop keeps its items', await base(`belt(['50,41'],0);belt(['51,41'],1);belt(['51,42'],2);belt(['50,42'],3);for(const k of ['50,41','51,41','51,42'])S.bits[k]={k:'iron',p:0};sim(20);return Object.keys(S.bits).length`), 3);
  ok('two lines into one: all items arrive', await base(`const b=obj(3,'chest',488,320,{items:{}});W.relayout();belt([55,56,57,58,59].map(x=>x+',40'),0);hat('60,40','hin',0);belt(['57,39'],1);belt(['57,41'],3);let k=0;for(let i=0;i<60;i++){for(const q of ['57,39','57,41'])if(!S.bits[q]&&k<20){S.bits[q]={k:'iron',p:0};k++;}sim(1);}return [k,b.items.iron]`), [20, 20]);
  ok('printer takes only what its recipe needs', await base(`const p=obj(2,'xprinter',432,320,{recipe:'chest'}),a=obj(1,'chest',368,320,{items:{ironbar:100}});W.relayout();hat('48,40','hout',0);belt(['49,40','50,40','51,40','52,40'],0);hat('53,40','hin',0);sim(260);const r=p.inv;return [r,!!S.bits['53,40'],B.portAt('54,40').room('wafer')]`), [{ ironbar: 64 }, true, 0]);

  // whole chains
  ok('quartz to sand to glass', await base(`const a=obj(1,'chest',368,320,{items:{quartz:10}}),g=obj(2,'xgrinder',424,320),f=obj(4,'xfurnace',464,320),b=obj(3,'chest',504,320,{items:{}});W.relayout();
    const next=(o,x)=>Math.ceil((o.x+o.w)/8);const join=(p,q)=>{const s=next(p),e=Math.floor(q.x/8)-1;hat(s+',40','hout',0);for(let x=s+1;x<e;x++)belt([x+',40'],0);hat(e+',40','hin',0);};join(a,g);join(g,f);join(f,b);sim(240);return [a.items,g.inv,f.inv,b.items,Object.keys(S.bits).length]`), [{}, {}, {}, { glass: 10 }, 0]);
  ok('rig to belt to wall pass to chest', await base(`const q=(await import('/js/terrain.js')).region(0,0).nodes[0],i=q.id,keep=[q.x,q.y,q.m,q.k,q.dead];q.k='ice';q.dead=false;q.x=304;q.y=322;q.m=5;delete S.mined[i];const m=obj(5,'miner',304,318),b=obj(3,'chest',392,320,{items:{}});S.objs.push({id:901,k:'rtg',big:1,x:300,y:350,w:24,h:16,e:0,dust:0});
    for(let x=Math.ceil((m.x+m.w)/8);x<45;x++)belt([x+',40'],0);hat('45,40','wpass',0);belt(['46,40','47,40'],0);hat('48,40','hin',0);S.wires=[['base','g901'],['base','g5']];W.relayout();gm.genOn=true;sim(44);const r=[W.nodeUnder(m)===i,gm.LINK.has('g5'),b.items,S.ice];[q.x,q.y,q.m,q.k,q.dead]=keep;delete S.mined[i];gm.genOn=false;return r`), [true, true, { ice: 5 }, 0]);
  const away = await base(`const L=[39,40,41,42];S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});L.forEach((y,i)=>{obj(20+i,'chest',368,y*8-2,{items:{iron:500}});obj(30+i,'chest',488,y*8-2,{items:{}});hat('48,'+y,'hout',0);belt([49,50,51,52,53,54,55,56,57,58,59].map(x=>x+','+y),0);hat('60,'+y,'hin',0);});S.wires=[['base','g901']];W.relayout();const t=performance.now();M.catchUp(28800);const ms=performance.now()-t;return [ms,S.objs.reduce((t,o)=>t+(o.items?.iron||0),0)+Object.keys(S.bits).length]`);
  console.log('     8 hours away with 4 lines:', away[0].toFixed(0), 'ms'); ok('8 hours away loses nothing and loads fast', [away[0] < 3000, away[1]], [true, 2000]);

  ok('away: belts are as fast as when you are there', await base(`const go=dt=>{S.belts={};S.bits={};belt(Array.from({length:60},(_,i)=>(-100+i)+',-100'),0);S.bits['-100,-100']={k:'iron',p:0};for(let t=0;t<10-1e-6;t+=dt)M.sim(dt);return +Object.keys(S.bits)[0].split(',')[0];};const a=go(.05),b=go(1);return Math.abs(a-b)<=2`));
  const big = await base(`for(let y=60;y<80;y++){belt(Array.from({length:40},(_,i)=>(20+i)+','+y),0);S.belts['60,'+y]=1;for(let i=0;i<40;i++)S.bits[(20+i)+','+y]={k:'iron',p:0};}const time=()=>{const t=performance.now();for(let i=0;i<300;i++)B.beltStep(1,[]);return (performance.now()-t)/300*28.8;},wait=time();S.belts={};S.bits={};for(let y=60;y<100;y+=2)for(let i=0;i<40;i++){S.belts[(20+i)+','+y]=i===39?1:0;S.belts[(20+i)+','+(y+1)]=i===0?3:2;if(i%2){S.bits[(20+i)+','+y]={k:'iron',p:0};S.bits[(20+i)+','+(y+1)]={k:'iron',p:0};}}return [wait,time()]`);
  console.log('     8 hours away with 800 items [waiting, moving], s:', big.map(v => v.toFixed(1)).join(', '));

  // outside, walls and ice
  ok('ice at an outer wall still reaches the melter', await base(`belt(['42,41','43,41','44,41'],0);S.bits['42,41']={k:'ice',p:0};sim(3);return [S.ice,S.bits]`), [1, {}]);
  ok('other items wait at the wall', await base(`belt(['43,41','44,41'],0);S.bits['43,41']={k:'iron',p:0};sim(3);return [S.ice,S.bits['44,41'].k,B.pieceState('44,41')]`), [0, 'iron', 'Needs a wall pass']);
  ok('a wall pass takes them in', await base(`const b=obj(3,'chest',392,320,{items:{}});W.relayout();belt(['43,40','44,40'],0);const can=B.pieceOK('wpass','45,40');hat('45,40','wpass',0);belt(['46,40','47,40'],0);hat('48,40','hin',0);S.bits['43,40']={k:'iron',p:0};sim(5);return [can,b.items]`), [true, { iron: 1 }]);
  ok('and out again', await base(`hat('45,40','wpass',2);belt(['46,40','44,40','43,40'],2);S.bits['46,40']={k:'glass',p:0};sim(3);return S.bits['43,40'].k`), 'glass');
  ok('ice through a wall pass is a normal item', await base(`belt(['44,40'],0);hat('45,40','wpass',0);belt(['46,40'],0);S.bits['44,40']={k:'ice',p:0};sim(3);return [S.ice,S.bits['46,40'].k]`), [0, 'ice']);
  ok('ice hatch loads the melter', await base(`S.off.melt=0;W.ITEMS.melt.x=392;W.ITEMS.melt.y=320;W.relayout();belt(['47,40'],0);hat('48,40','hin',0);S.bits['47,40']={k:'ice',p:0};sim(3);return S.ice`), 1);
  ok('no hatch in the air, none on machines, no pass on the floor', await base(`obj(1,'chest',368,320);W.relayout();return [B.pieceOK('hin','55,41'),B.pieceOK('hin','46,40'),B.pieceOK('wpass','50,41'),B.pieceOK('hout','48,40')]`), [false, false, false, true]);

  // taking apart
  ok('picking up a piece returns its item', await base(`hat('50,41','hin',0);S.bits['50,41']={k:'wafer',p:1};I.liftBelt('50,41');return [S.bag,S.belts,S.bits,S.hat]`), [{ hin: 1, wafer: 1 }, {}, {}, {}]);
  ok('moving a chest away stops its hatch safely', await base(line + count + `sim(8);b.x+=16;sim(60);return [n('iron')+n('ironbar'),B.pieceState('60,40')]`), [20, 'Not touching a machine or chest']);
  ok('machines cannot be put on belts, rooms with belts stay', await base(`belt(['55,41','55,40'],0);W.relayout();return [W.fitsOut({k:'xfurnace',x:436,y:320,w:18,h:13}),W.fitsOut({k:'chest',x:436,y:320,w:16,h:10}),U.deconWhy('room:7,4')]`), [false, false, 'Pick up the belts and hatches in this room first']);

  // by hand: place hatches with the mouse, drag a belt, let it run
  await base(`obj(1,'chest',368,320,{items:{iron:8}});obj(2,'xfurnace',432,320);S.bag={hout:1,hin:1,belt:8};W.relayout();gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2;U.panel('build')`);
  const px = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const dropPiece = async (k, x, y) => { await ev(`U.panel('build');gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2`); if (!await ev(`return U.isOn('build')`)) await ev(`U.panel('build')`); const a = await at(`[data-place="${k}"]`), b = await px(x, y); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await mouse('mouseReleased', b); await sleep(80); };
  await dropPiece('hout', 388, 324); ok('dragging a hatch to a chest snaps and turns it', await ev(`return [gm.NEW.x/8+','+gm.NEW.y/8,gm.NEW.dir,gm.arrD.ok]`), ['48,40', 0, true]); await shot('belt-hatch-ghost');
  await click('[data-mv="1"]'); await ev(`run(20,()=>S.hat['48,40'])`);
  await dropPiece('hin', 428, 324); await click('[data-mv="1"]'); await ev(`run(20,()=>S.hat['53,40'])`);
  ok('both hatches stand', await ev(`return [S.belts,${some('S.bag')}]`), [{ '48,40': 0, '53,40': 0 }, { belt: 8 }]);
  await ev(`U.panel('build');if(!U.isOn('build'))U.panel('build')`); await click('[data-belt]'); await ev(`gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2`);
  { const a = await px(388, 324), b = await px(428, 324); await mouse('mousePressed', a); for (let i = 1; i <= 8; i++) await mouse('mouseMoved', { x: a.x + (b.x - a.x) * i / 8, y: a.y }); await mouse('mouseReleased', b); }
  await click('[data-lay="done"]'); ok('a dragged belt joins two hatches', await ev(`return [S.belts,Object.keys(S.hat),${some('S.bag')}]`), [{ '48,40': 0, '53,40': 0, '49,40': 0, '50,40': 0, '51,40': 0, '52,40': 0 }, ['48,40', '53,40'], { belt: 4 }]);
  await ev(`for(let i=0;i<120;i++){S.power=20;M.sim(.05);}`); await sleep(150); await shot('belt-running');
  await ev(`for(let i=0;i<4200;i++){S.power=20;M.sim(.05);}`); ok('the hand-made line smelts everything', await ev(`return S.objs.find(o=>o.id===2).out`), { ironbar: 8 });
  await ev(`I.act;U.openMenu('belt:53,40')`); ok('its menu says what it does', await ev(`return document.querySelector('#ctx').textContent.replace(/\\s+/g,' ')`).then(t => /Input hatch/.test(t) && /Into Furnace/.test(t))); await ev(`U.hideCtx()`);

  // phone: place and turn by touch
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(line + `S.bag={hin:1};delete S.hat['53,40'];delete S.belts['53,40'];S.objs.push({id:9,k:'chest',x:424,y:336,w:16,h:10,items:{},e:0,dust:0});W.relayout();U.panel('build')`);
  await tap('[data-place="hin"]'); ok('phone: a hatch finds a machine by itself', await ev(`return [gm.arrD.ok,!!document.querySelector('[data-mv="turn"]')]`), [true, true]); await shot('phone-hatch');
  await ev(`I.dragItem(53*8+4,41*8+4)`); const d0 = await ev(`return gm.NEW.dir`); await tap('[data-mv="turn"]'); ok('phone: the turn button turns it', await ev(`return [gm.NEW.dir!==${d0},gm.arrD.ok]`), [true, true]);
  await tap('[data-mv="0"]'); ok('phone: cancel keeps the hatch', await ev(`return S.bag.hin`), 1);

  // cost of a big factory
  const cost = await base(`for(let r=0;r<4;r++){}for(let y=60;y<80;y++){belt(Array.from({length:40},(_,i)=>(20+i)+','+y),0);for(let i=0;i<40;i++)S.bits[(20+i)+','+y]={k:'iron',p:0};}for(let i=0;i<20;i++)hat((60)+','+(60+i),'hin',0);const t=performance.now();for(let i=0;i<200;i++)B.beltStep(.016,[]);const ms=(performance.now()-t)/200;S.belts={};S.bits={};S.hat={};return ms`);
  console.log('     800 moving items:', cost.toFixed(2), 'ms a step'); ok('800 items stay cheap', cost < 4);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
