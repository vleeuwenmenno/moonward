// node tests/lab-art.mjs [screenshot folder]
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
  const expression = `(async()=>{
    const {gm}=await import('/js/state.js'), S=gm.S;
    const D=await import('/js/data.js'), U=await import('/js/ui.js'), M=await import('/js/sim.js');
    ${code}
  })()`;
  const m = await cdp('Runtime.evaluate', {expression, awaitPromise:true, returnByValue:true});
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]');
  await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  const art = code => ev(`
    const W=await import('/js/world.js'), R=await import('/js/render.js');
    ${code}`);
  await art(`
    gm.paused=gm.panned=true;
    for(const k in W.ITEMS)S.off[k]=1;
    S.rooms=[[6,4],[7,4],[6,5],[7,5]];
    S.lockOff=1;S.wall=[];S.objs=[];S.air=1;S.power=20;
    S.up.lab=1;delete S.off.lab;S.zm=gm.zT=2;
    Object.assign(W.LAB,{x:380,y:326});
    Object.assign(M.P,{x:410,y:342,in:null});
    W.relayout();U.hud();
  `);
  ok('monitor moves only with power and fan only on advanced work',await art(`
    const {paintLab}=await import('/js/lab-art.js');
    const paint=(on,work,t)=>{
      const pixels=[];
      paintLab((x,y,w,h,c)=>{
        for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++)pixels[i+20*j]=c;
      },{x:0,y:5},on,true,false,work,t);
      return pixels;
    };
    const change=(on,work,x,y)=>paint(on,work,0)[x+20*y]!==paint(on,work,.21)[x+20*y];
    return [change(true,1,8,5),change(false,2,8,5),change(true,1,16,13),change(true,2,16,13)];
  `),[true,false,false,true]);
  const sheet=await art(`
    const {paintLab}=await import('/js/lab-art.js');
    const c=document.createElement('canvas');c.width=112;c.height=46;
    const g=c.getContext('2d');g.fillStyle='#746e83';g.fillRect(0,0,112,46);
    for(let i=0;i<10;i++){
      const x=i%5*22+2,y=7+23*Math.floor(i/5);
      paintLab((a,b,w,h,color)=>{
        if(a<x||a+w>x+20||b<y-5||b+h>y+14)throw Error('bounds');
        g.fillStyle=color;g.fillRect(a,b,w,h);
      },{x,y},i%5!==4,i%5!==0,i<5,[0,0,1,2,2][i%5],i<5?.3:.6);
    }
    const big=document.createElement('canvas');big.width=896;big.height=368;
    const ctx=big.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,896,368);
    return big.toDataURL().split(',')[1];
  `);
  if(shots)writeFileSync(join(shots,'sheet.png'),Buffer.from(sheet,'base64'));
  for(const [name,width,height,time,side,work] of [
    ['desktop',1440,900,90,'right',2],['phone',390,844,500,'left',2],['blackout',390,844,500,'right',0]
  ]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await sleep(100);
    await art(`S.up.aicomp=1;S.aiSide='${side}';S.t=${time};gm.labWork=${work};gm.lampsOff=${!work};
      R.size();gm.camX=390-gm.VW/2;gm.camY=330-gm.VH*.65;U.hud();R.draw()`);
    await sleep(80);await shot(name);
  }
  ok('actual progress, stalled, advanced, mute, distance, pause, away, hidden, completion',await art(`
    const {labFrame,resetLabSound}=await import('/js/lab-audio.js');
    const ac=gm.AC;const nodes=[];
    for(const method of ['createOscillator','createBufferSource']){
      const make=ac[method].bind(ac);
      ac[method]=()=>{const n=make(),stop=n.stop.bind(n);nodes.push(n);n.stop=t=>{n.done=true;stop(t)};return n};
    }
    const count=()=>nodes.filter(n=>!n.done).length;
    gm.paused=gm.lampsOff=false;S.ma=false;S.sv=1;S.air=1;
    labFrame();const r=S.res={id:'pad',t:10};
    const tick=()=>{labFrame(r,11);return count()};
    const list=[tick(),gm.labWork];labFrame(r,10);list.push(count(),gm.labWork);
    r.ai=1;list.push(tick(),gm.labWork);
    for(const [o,k,v] of [[S,'ma',true],[M.P,'x',800],[gm,'paused',true],[gm,'away',true]]){
      const old=o[k];o[k]=v;list.push(tick());o[k]=old;tick();
    }
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    list.push(tick());delete document.hidden;tick();
    const relay=nodes.length;gm.lampsOff=true;tick();tick();
    list.push(count(),nodes.length-relay);gm.lampsOff=false;tick();
    S.tech.pad=1;S.res=null;const before=nodes.length;
    labFrame(r,1);labFrame();list.push(count(),nodes.length-before);
    resetLabSound();gm.paused=true;return list;
  `),[1,1,0,0,2,2,0,0,0,0,0,0,2,0,1]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
