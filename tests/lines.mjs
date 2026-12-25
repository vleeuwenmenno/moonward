// Faster belts and underground belts in headless Chromium: speeds, hatch pace, upgrading, pairs, walls, saving and laying by hand.
// node tests/lines.mjs [screenshot folder]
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
  await load(); await click('[data-m="view:new"]');
  // the save slots: a list on a phone, side by side where there is room
  for (const [w, h, cols] of [[320, 568, 1], [390, 844, 1], [844, 390, 3], [1440, 900, 3]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: w < 900 }); await sleep(120);
    ok(`save slots at ${w}x${h}: ${cols} across, filling the width`, await ev(`const b=document.querySelector('#menu .slots').getBoundingClientRect(),c=[...document.querySelectorAll('#menu .scard')].map(e=>e.getBoundingClientRect());return [new Set(c.map(r=>Math.round(r.left))).size,Math.abs(Math.max(...c.map(r=>r.right))-b.right)<2&&Math.abs(c[0].left-b.left)<2,b.left>=0&&b.right<=innerWidth]`), [cols, true, true]); await shot('menu-' + w);
  }
  await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  // an empty 3-room base with the shelter far away; rooms span tiles 45..65 (x) and 38..44 (y), floor 46..64 by 39..43
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // chest a, a hatch, belts of one tier, a hatch, chest b
  const line = (t, n = 400) => `const a=obj(11,'chest',368,326,{items:{iron:${n}}}),b=obj(12,'chest',456,326,{items:{}});W.relayout();const L=['49,41','50,41','51,41','52,41','53,41','54,41','55,41'];hat('48,41','hout',0);belt(L,0);hat('56,41','hin',0);for(const k of L)if(${t})S.tier[k]=${t};const got=()=>b.items.iron||0,lie=()=>Object.keys(S.bits).length;`;
  const px = (x, y) => ev(`const r=document.querySelector('#c').getBoundingClientRect();return {x:r.left+(${x}-gm.camX)/gm.VW*r.width,y:r.top+(${y}-gm.camY)/gm.VH*r.height}`);
  const view = `gm.panned=true;gm.camX=440-gm.VW/2;gm.camY=338-gm.VH/2;`;
  const stroke = async (x1, y1, x2, y2) => { const a = await px(x1, y1), b = await px(x2, y2); await mouse('mousePressed', a); for (let i = 1; i <= 8; i++) await mouse('mouseMoved', { x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }); await mouse('mouseReleased', b); await sleep(60); };

  // faster belts
  for (const [t, rate] of [[0, 30], [1, 60], [2, 120], [3, 240]]) {
    ok(`tier ${t + 1}: a hatch gives ${rate} a minute`, await base(line(t) + `sim(10);const n=got();sim(60);const r=got()-n;return Math.abs(r-${rate})<=2||r`));
    ok(`tier ${t + 1}: the same while away, nothing lost`, await base(line(t) + `S.objs.push({id:901,k:'rtg',big:1,x:300,y:330,w:24,h:16,e:0,dust:0});S.wires=[['base','g901']];W.relayout();M.catchUp(10);const n=got();M.catchUp(60);const r=got()-n;return [Math.abs(r-${rate})<=2||r,(a.items.iron||0)+got()+lie()]`), [true, 400]);
  }
  ok('speeds are 3, 4, 5 and 6 tiles a second, at any step', await base(`const out=[];for(const dt of [.016,.05,1])for(let t=0;t<4;t++){S.belts={};S.bits={};S.tier={};const l=Array.from({length:99},(_,i)=>(-120+i)+',-100');belt(l,0);if(t)for(const k of l)S.tier[k]=t;S.bits[l[0]]={k:'iron',p:0};for(let s=0;s<10-1e-6;s+=dt){S.power=20;M.sim(dt);}const v=(+Object.keys(S.bits)[0].split(',')[0]+120)/10;if(Math.abs(v-B.SPEED[t])>.25)out.push([dt,t,v]);}return out`), []);
  ok('the belt after a hatch sets its pace, through a splitter too', await base(line(3) + `hat('49,41','split',0);delete S.tier['49,41'];const x=B.feeds('48,41');delete S.tier['50,41'];return [x,B.feeds('48,41')]`), [3, 0]);
  ok('a slow piece of belt limits the line, nothing is lost', await base(line(3) + `delete S.tier['52,41'];sim(70);return [got()<=215,got()+lie()+a.items.iron]`), [true, 400]);
  ok('a full line stands still and starts again', await base(line(3) + `b.items={copper:512};sim(20);const n=lie();b.items={};sim(20);return [n,got()>50,got()+lie()+a.items.iron]`), [9, true, 400]);
  ok('a splitter still shares fairly on fast belts', await base(line(3, 60) + `hat('52,41','split',0);delete S.tier['52,41'];belt(['52,40','52,39'],3);S.tier['52,40']=S.tier['52,39']=3;let up=0;for(let i=0;i<60*20;i++){S.power=20;M.sim(.05);if(S.bits['52,39']?.p>=1){delete S.bits['52,39'];up++;}}return [up,got()]`), [30, 30]);

  // upgrading
  ok('upgrading keeps direction and item, and gives the old belt back', await base(line(0) + `S.bag={belt2:3};S.bits['50,41']={k:'iron',p:.5};gm.lay={k:'belt2',dir:3};I.putBelt('50,41');I.putBelt('51,41');return [S.bag,S.belts['50,41'],S.bits['50,41'],S.tier]`), [{ belt2: 1, belt: 2 }, 0, { k: 'iron', p: .5 }, { '50,41': 1, '51,41': 1 }]);
  ok('a lower or equal belt changes nothing', await base(line(2) + `S.bag={belt:3,belt3:3};gm.lay={k:'belt',dir:3};I.putBelt('50,41');gm.lay.k='belt3';I.putBelt('50,41');return [S.bag,S.tier['50,41'],S.belts['50,41']]`), [{ belt: 3, belt3: 3 }, 2, 0]);
  ok('a belt does not replace a hatch or splitter', await base(line(0) + `S.bag={belt4:3};gm.lay={k:'belt4',dir:3};I.putBelt('48,41');return [S.bag,S.hat['48,41'].t]`), [{ belt4: 3 }, 'hout']);
  ok('no room for the old belt: nothing changes', await base(line(0) + `let n=0;for(const k of Object.keys(D.ITEMN)){if(D.fitN('belt')<1)break;if(!k.startsWith('belt')&&!['pack','pack2'].includes(k)&&D.fitN(k)>0)S.bag[k]=D.fitN(k);}S.bag.belt2=2;const f=D.fitN('belt');gm.lay={k:'belt2',dir:0};I.putBelt('50,41');return [f,S.bag.belt2,S.bag.belt||0,S.tier]`), [0, 2, 0, {}]);
  ok('picking up gives the right belt', await base(line(3) + `I.liftBelt('50,41');return [S.bag,S.tier['50,41']===undefined,S.belts['50,41']===undefined]`), [{ belt4: 1 }, true, true]);
  ok('tiers are saved, and an older save has none', await base(line(1) + `const j=JSON.parse(JSON.stringify(S)),x=V.merge(j).tier['50,41'];delete j.tier;return [x,V.merge(j).tier]`), [1, {}]);
  ok('research opens them one by one', await base(`const l=['belt2','belt3','belt4'],o=[];for(const t of [{},{belt2:1},{belt2:1,belt3:1},{belt2:1,belt3:1,belt4:1}]){S.tech=t;o.push(l.filter(D.known).length);}return o`), [0, 1, 2, 3]);

  // upgrading by hand
  await base(line(0, 0) + `S.bag={belt2:5};S.power=20;${view}U.panel('build')`); await click('[data-belt="belt2"]'); await ev(view);
  await stroke(396, 332, 428, 332); await click('[data-lay="done"]');
  ok('dragging over a line upgrades it, all still pointing the same way', await ev(`return [Object.keys(S.tier).sort(),['49,41','50,41','51,41','52,41','53,41'].map(k=>S.belts[k]),S.bag.belt,S.bag.belt2||0]`), [['49,41', '50,41', '51,41', '52,41', '53,41'], [0, 0, 0, 0, 0], 5, 0]);
  await base(line(0, 0) + `S.belts={};S.hat={};S.bag={belt3:4,belt4:4,belt2:4,belt:4};S.power=20;for(let t=0;t<4;t++){belt([49,50,51,52,53].map(x=>x+','+(39+t)),0);if(t)for(let x=49;x<54;x++)S.tier[x+','+(39+t)]=t;S.bits['51,'+(39+t)]={k:'iron',p:.5};}${view}U.panel('build')`); await sleep(100); await shot('lines-tiers');
  ok('its menu shows the speed', await ev(`U.panel(null);U.openMenu('belt:50,42');const t=document.querySelector('#ctx').textContent;U.hideCtx();return /Mk IV/.test(t)&&/6 pieces a second/.test(t)`));
  // underground belts
  const dig = (a = '50,41', b = '54,41') => `const box=obj(12,'chest',488,326,{items:{}});W.relayout();belt(['48,41','49,41'],0);B.setPiece('${a}','under',0);B.setPiece('${b}','under',0);belt(['55,41','56,41','57,41','58,41','59,41'],0);hat('60,41','hin',0);const feed=(n,f='48,41')=>{let k=0;for(let t=0;t<n*20&&k<n;t++){if(!S.bits[f]){S.bits[f]={k:'iron',p:0};k++;}sim(.1);}sim(12);},lie=()=>Object.keys(S.bits).length,e=k=>S.hat[k]?.e||0;`;
  ok('the second piece becomes the exit, and items come through', await base(dig() + `feed(20);return [e('50,41'),e('54,41'),B.mate('50,41'),B.mate('54,41'),box.items,lie()]`), [0, 1, '54,41', '50,41', { iron: 20 }, 0]);
  ok('6 ahead still works, 7 does not', await base(dig('48,41', '54,41') + `const a=B.mate('48,41');S.hat={};B.setPiece('47,41','under',0);B.setPiece('54,41','under',0);return [a,B.mate('47,41'),e('54,41'),B.pieceState('47,41')]`), ['54,41', null, 0, 'No exit yet: place another up to 6 pieces ahead']);
  ok('placed the other way round, they still pair', await base(`B.setPiece('54,41','under',0);B.setPiece('50,41','under',0);return [S.hat['50,41'].e||0,S.hat['54,41'].e,B.mate('50,41')]`), [0, 1, '54,41']);
  ok('two tunnels in a row: each its own pair', await base(`for(const x of [47,50,52,55])B.setPiece(x+',41','under',0);return [47,50,52,55].map(x=>B.mate(x+',41'))`), ['50,41', '47,41', '55,41', '52,41']);
  ok('two lines cross without mixing', await base(dig() + `S.bits={};belt(['52,39'],1);B.setPiece('52,40','under',1);B.setPiece('52,42','under',1);belt(['52,43'],1);S.bits['52,39']={k:'copper',p:0};feed(5);return [box.items,Object.values(S.bits),B.mate('52,40')]`), [{ iron: 5 }, [{ k: 'copper', p: 1 }], '52,42']);
  ok('a belt across the top runs on', await base(dig() + `belt(['52,39','52,40','52,41','52,42'],1);belt(['52,43'],1);S.bits['52,39']={k:'copper',p:0};feed(5);return [box.items,S.bits]`), [{ iron: 5 }, { '52,43': { k: 'copper', p: 1 } }]);
  ok('nothing gets in from the side or into the exit', await base(dig() + `belt(['50,40','54,40'],1);belt(['53,41'],0);for(const k of ['50,40','54,40','53,41'])S.bits[k]={k:'copper',p:0};sim(5);return [lie(),B.pieceState('50,40'),B.pieceState('53,41')]`), [3, 'The next piece points the wrong way', 'The next piece points the wrong way']);
  ok('full: it waits and loses nothing', await base(dig() + `box.items={copper:512};let n=0;for(let i=0;i<300;i++){if(!S.bits['48,41']){S.bits['48,41']={k:'iron',p:0};n++;}sim(.1);}const a=[lie()===n,n,B.pieceState('50,41')];box.items={};sim(20);return [...a,box.items]`), [true, 10, 'The line is full', { iron: 10 }]);
  ok('without an exit items wait, nothing leaks onto the next belt', await base(dig() + `I.liftBelt('54,41');belt(['51,41'],0);S.bits['50,41']={k:'iron',p:0};sim(5);return [Object.keys(S.bits),S.bag]`), [['50,41'], { under: 1 }]);
  ok('it does not go under an outer wall', await base(`B.setPiece('43,41','under',0);B.setPiece('47,41','under',0);return [B.mate('43,41'),S.hat['47,41'].e||0]`), [null, 0]);
  ok('it does go under a machine', await base(dig() + `obj(20,'xfurnace',412,320);W.relayout();feed(4);return box.items`), { iron: 4 });
  ok('the pace of a hatch follows the belt behind the tunnel', await base(line(3) + `B.setPiece('49,41','under',0);B.setPiece('53,41','under',0);delete S.tier['49,41'];delete S.tier['53,41'];sim(10);const n=got();sim(60);return [B.feeds('48,41'),Math.abs(got()-n-240)<=3||got()-n]`), [3, true]);
  ok('a merger takes from a tunnel in turn', await base(`const b=obj(12,'chest',488,326,{items:{}});W.relayout();B.setPiece('48,41','under',0);B.setPiece('51,41','under',0);hat('52,41','merge',0);belt(['52,39','52,40'],1);belt(['53,41','54,41','55,41','56,41','57,41','58,41','59,41'],0);hat('60,41','hin',0);for(let i=0;i<400;i++){for(const [k,q] of [['48,41','iron'],['52,39','copper']])if(!S.bits[k])S.bits[k]={k:q,p:0};sim(.1);}return [Math.abs(b.items.iron-b.items.copper)<=2,b.items.iron>40]`), [true, true]);
  ok('away and saved: the same', await base(dig() + `const a=obj(11,'chest',368,326,{items:{iron:40}});S.belts['48,41']=0;S.hat['48,41']={t:'hout',c:0};W.relayout();const m=V.merge(JSON.parse(JSON.stringify(S)));M.catchUp(200);return [box.items,m.hat['54,41'].e]`), [{ iron: 40 }, 1]);
  ok('turning looks for the other half again', await base(`B.setPiece('50,41','under',0);B.setPiece('54,41','under',1);for(let i=0;i<3;i++)U.use('belt:54,41','brot');return [S.belts['54,41'],B.mate('50,41')]`), [0, '54,41']);
  ok('research and print', await base(`S.tech={};const a=D.known('under');S.tech={under:1};return [a,D.known('under'),D.STK.under]`), [false, true, 2]);

  // by hand: over a fast belt, so that comes back too
  await base(`belt(['48,41','49,41','50,41'],0);S.tier['50,41']=2;belt(['52,39','52,40','52,41','52,42','52,43'],1);S.bag={under:2};S.power=20;${view}U.panel('build')`);
  const place = async (x, y, name) => { await ev(`${view}if(!U.isOn('build'))U.panel('build')`); const a = await at('[data-place="under"]'), b = await px(x, y); await mouse('mousePressed', a); await mouse('mouseMoved', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }); await mouse('mouseMoved', b); await mouse('mouseReleased', b); await sleep(100); if (name) await shot(name); const g = await ev(`return [gm.NEW.x/8+','+gm.NEW.y/8,gm.NEW.dir,gm.arrD.ok]`); await click('[data-mv="1"]'); await ev(`run(20,()=>S.hat['${Math.floor(x / 8)},${Math.floor(y / 8)}'])`); return g; };
  ok('the entrance follows the belt', await place(404, 332), ['50,41', 0, true]);
  ok('the exit turns by itself to match', await place(436, 332, 'under-ghost'), ['54,41', 0, true]);
  ok('both stand, and the old belt came back', await ev(`return [B.mate('50,41'),${some('S.bag')},S.tier]`.replace('B.', `(await import('/js/belts.js')).`)), ['54,41', { belt3: 1 }, {}]);
  await ev(`S.bits['49,41']={k:'iron',p:.5};${view}U.openMenu('belt:54,41')`); await sleep(120); await shot('under-menu');
  ok('its menu says which half it is', await ev(`const t=document.querySelector('#ctx').textContent;U.hideCtx();return /Exit/.test(t)`));
  // found in review
  ok('upgrading a line from its end back to its start keeps it straight', await base(`belt(['50,41','51,41','52,41'],0);S.bag={belt4:5};I.startLay('belt4');I.layDown(420,332);I.layMove(404,332);I.layRun();return [['50,41','51,41','52,41'].map(k=>S.belts[k]),Object.keys(S.tier).length]`), [[0, 0, 0], 3]);
  ok('a better belt can still turn off from the end of a line', await base(`belt(['50,41','51,41','52,41'],0);S.bag={belt4:5};I.startLay('belt4');I.layDown(420,332);I.layMove(420,316);I.layRun();return ['52,41','52,40','52,39'].map(k=>[S.belts[k],S.tier[k]])`), [[3, 3], [3, 3], [3, 3]]);
  ok('an entrance placed right behind a loose piece in a line pairs with it', await base(`belt(['49,41','50,41','51,41','52,41'],0);B.setPiece('51,41','under',0);B.setPiece('50,41','under',0);return [B.mate('50,41'),B.mate('51,41')]`), ['51,41', '50,41']);
  ok('a hatch sees a fast belt round the corner of a splitter', await base(line(3) + `for(const k of L){delete S.belts[k];delete S.tier[k];}hat('49,41','split',0);belt(['49,40'],3);S.tier['49,40']=3;return B.feeds('48,41')`), 3);
  ok('and behind a row of pieces, also in a ring', await base(line(3) + `for(const k of L.slice(0,6)){hat(k,'merge',0);delete S.tier[k];}const z=B.feeds('48,41');hat('55,41','merge',3);hat('55,40','merge',2);for(const x of [54,53,52,51,50])hat(x+',40','merge',2);hat('49,40','merge',1);return [z,B.feeds('48,41')]`), [3, 0]);
  ok('mixed belts: the same distance at any step', await base(`const out=[];for(const dt of [.016,.05,1]){S.belts={};S.bits={};S.tier={};const l=Array.from({length:300},(_,i)=>(-320+i)+',-100');belt(l,0);l.forEach((k,i)=>{if(i%2)S.tier[k]=3;});S.bits[l[0]]={k:'iron',p:0};for(let s=0;s<60-1e-6;s+=dt){S.power=20;M.sim(dt);}out.push(+Object.keys(S.bits)[0].split(',')[0]+320);}return out.every(v=>Math.abs(v-240)<=1)||out`));

  // two fingers zoom and lay nothing; one finger still does
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(`belt(['50,41','51,41'],0);S.bag={belt4:9};S.power=20;I.startLay('belt4');${view}U.hud()`);
  const touch = (type, ...p) => cdp('Input.dispatchTouchEvent', { type, touchPoints: p.map((q, id) => ({ x: q.x, y: q.y, id })) });
  { const a = await px(404, 332), b = await px(436, 332); await touch('touchStart', a); await touch('touchStart', a, b); await touch('touchMove', { x: a.x - 20, y: a.y }, { x: b.x + 20, y: b.y }); await touch('touchEnd'); await sleep(80); }
  ok('touch: a pinch lays nothing', await ev(`return [S.bag.belt4,S.tier]`), [9, {}]);
  const tapAt = async (x, y) => { const a = await px(x, y); await touch('touchStart', a); await touch('touchEnd'); await sleep(80); };
  const swipe = async (x1, y1, x2, y2) => { const a = await px(x1, y1), b = await px(x2, y2); await touch('touchStart', a); for (let i = 1; i <= 6; i++) await touch('touchMove', { x: a.x + (b.x - a.x) * i / 6, y: a.y + (b.y - a.y) * i / 6 }); await touch('touchEnd'); await sleep(80); };
  const bar = () => ev(`U.hud();return document.querySelector('#laybar').textContent`), lay = o => ev(`return [${o}]`);
  const hand = (n, more = '') => base(`S.bag={belt:${n}};S.power=20;gm.touchy=true;I.startLay('belt');${view}${more}U.hud()`);

  // on a phone: tap the start, drag the end, press ✓. Dragging elsewhere moves the map
  await hand(9); const cam = await lay('gm.camX'); await swipe(440, 340, 420, 340);
  ok('touch: a swipe moves the map and lays nothing', await lay(`gm.camX>${cam[0]}+15,gm.lay.a,Object.keys(S.belts).length`), [true, null, 0]);
  await hand(9); await tapAt(404, 332); ok('touch: a tap sets the start, nothing is built yet', await lay(`gm.lay.a,gm.lay.b,Object.keys(S.belts).length,S.bag.belt`), ['50,41', '50,41', 0, 9]);
  await swipe(404, 332, 436, 332); ok('touch: dragging the end stretches the plan', await lay('gm.lay.a,gm.lay.b,Object.keys(S.belts).length'), ['50,41', '54,41', 0]);
  ok('touch: the bar shows the costs', /Uses 5 of 9/.test(await bar())); await shot('phone-plan');
  { const c = await lay('gm.camY'); await swipe(420, 356, 420, 346); ok('touch: with a plan the map still moves', await lay(`gm.camY>${c[0]}+5,gm.lay.b`), [true, '54,41']); }
  await ev(view); await tapAt(436, 348); ok('touch: a tap moves the end', await lay('gm.lay.b'), ['54,43']);
  await tap('[data-lay="ok"]');
  ok('touch: ✓ builds the line with its corner', await lay('S.belts,S.bag.belt||0,gm.lay.a,gm.lay.k'), [{ '50,41': 0, '51,41': 0, '52,41': 0, '53,41': 0, '54,41': 1, '54,42': 1, '54,43': 1 }, 2, null, 'belt']);
  await hand(3); await tapAt(404, 332); await tapAt(436, 332);
  ok('touch: too few belts: it says so and builds nothing', [/Needs 5, you have 3/.test(await bar()), await ev(`const b=document.querySelector('[data-lay="ok"]').disabled;I.layRun();return [b,Object.keys(S.belts).length,S.bag.belt]`)], [true, [true, 0, 3]]); await shot('phone-short');
  await tap('[data-lay="clear"]'); ok('touch: ✕ drops the plan and keeps the belts in hand', await lay('gm.lay.a,gm.lay.k,S.bag.belt'), [null, 'belt', 3]);
  await hand(9); await tapAt(404, 324); await tapAt(428, 340); await tap('[data-lay="turn"]'); await tap('[data-lay="ok"]');
  ok('touch: Turn makes the corner go the other way', await lay(`Object.keys(S.belts).sort()`), [['50,40', '50,41', '50,42', '51,42', '52,42', '53,42']]);
  await tap('[data-lay="del"]'); await tapAt(404, 324); await tapAt(404, 340); await tap('[data-lay="ok"]');
  ok('touch: Remove picks up a stretch', await lay(`Object.keys(S.belts).sort(),S.bag.belt`), [['51,42', '52,42', '53,42'], 6]);
  await hand(9, `obj(1,'chest',412,328,{items:{}});W.relayout();`); await tapAt(404, 332); await tapAt(436, 332);
  ok('touch: something in the way is shown', /in the way/.test(await bar()));
  await tapAt(436, 316); ok('a plan goes round it by itself when it can', await ev(`const p=I.layPlan();return [p.ok,p.tiles.some(t=>t.k==='50,39')]`), [true, true]);
  await hand(9); await tapAt(404, 332); { const a = await px(404, 332), b = await px(440, 340); await touch('touchStart', b); await touch('touchStart', b, a); await touch('touchMove', { x: b.x + 20, y: b.y }, { x: a.x - 20, y: a.y }); await touch('touchEnd'); await sleep(80); }
  ok('touch: a pinch leaves the plan alone', await lay('gm.lay.a,gm.lay.b,Object.keys(S.belts).length'), ['50,41', '50,41', 0]);

  // with a mouse the line is built on release, and a plan that does not fit stays
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: false }); await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false }); await sleep(200);
  await base(`S.bag={belt:6};S.power=20;I.startLay('belt');${view}U.hud()`); await stroke(404, 332, 428, 332);
  ok('mouse: a drag builds on release', await lay('Object.keys(S.belts).length,S.bag.belt,gm.lay.a'), [4, 2, null]);
  await stroke(404, 316, 444, 316); ok('mouse: a line that is too long stays as a plan', await lay('Object.keys(S.belts).length,gm.lay.a,I.layPlan().stop'), [4, '50,39', 'Needs 6, you have 2']); await shot('mouse-short');
  { const a = await px(404, 332), b = await px(428, 332), o = { button: 'right', buttons: 2 }; await mouse('mousePressed', a, o); await mouse('mouseMoved', b, o); await mouse('mouseReleased', b, o); await sleep(60); }
  ok('mouse: the right button picks up a stretch', await lay('S.belts,S.bag.belt,gm.lay.del,gm.lay.a'), [{}, 6, false, null]);
  ok('a wall is left open for a wall pass', await base(`S.bag={belt:9};I.startLay('belt');I.layDown(348,332);I.layMove(380,332);const p=I.layPlan();I.layRun();return [p.wall,p.need,S.belts]`), [true, 4, { '43,41': 0, '44,41': 0, '46,41': 0, '47,41': 0 }]);

  // how corners and joins are drawn
  const rings = `const ring=(x,y,cw)=>{const p=(a,b,d)=>{S.belts[(x+a)+','+(y+b)]=d;};if(cw){p(0,0,0);p(1,0,0);p(2,0,1);p(2,1,1);p(2,2,2);p(1,2,2);p(0,2,3);p(0,1,3);}else{p(0,0,1);p(0,1,1);p(0,2,0);p(1,2,0);p(2,2,3);p(2,1,3);p(2,0,2);p(1,0,2);}};`;
  ok('corners know where they come from, both ways round', await base(rings + `ring(47,39,1);ring(51,39,0);const s=k=>B.shape(k).bend;return [['47,39','49,39','49,41','47,41','48,39'].map(s),['51,39','51,41','53,41','53,39','51,40'].map(s)]`), [[3, 0, 1, 2, null], [2, 1, 0, 3, null]]);
  ok('a line from the side joins a straight piece, it is no corner', await base(`belt(['50,41','51,41','52,41'],0);belt(['51,40'],1);belt(['51,42'],3);return B.shape('51,41')`), { bend: null, sides: [1, 3] });
  ok('hatches in and tunnel entrances do not bend a belt', await base(`belt(['51,41'],0);hat('51,40','hin',1);const a=B.shape('51,41').bend;S.hat={};B.setPiece('51,40','under',1);return [a,B.shape('51,41').bend]`), [null, null]);
  await base(rings + `ring(47,39,1);ring(51,39,0);ring(55,39,1);for(const x of [55,56,57])for(const y of [39,40,41])if(S.belts[x+','+y]!==undefined)S.tier[x+','+y]=3;belt(['59,41','60,41','61,41'],0);belt(['60,39','60,40'],1);S.bits['49,39']={k:'iron',p:.3};S.bits['53,41']={k:'copper',p:.7};S.bag={belt2:20};S.power=20;I.startLay('belt2');I.layDown(500,316);I.layMove(516,340);I.layUp(false);${view}gm.camY=330-gm.VH*.68;M.P.x=400;M.P.y=350;gm.camX=440-gm.VW/2;U.hud()`); await sleep(120); await shot('corners');

  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
