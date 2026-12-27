// node tests/kitchen-art.mjs [screenshot folder]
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
    const D=await import('/js/data.js');
    ${code}
  })()`;
  const m = await cdp('Runtime.evaluate', {expression, awaitPromise:true, returnByValue:true});
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async () => { await cdp('Page.navigate', { url }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await load();
    ok('sprites, growth, motion and power at '+width,await ev(`
      const {cv}=await import('/js/core.js'), {R,zlim}=await import('/js/render.js');
      const {kitchenSprites,drawWheat,paintKitchen}=await import('/js/kitchen-art.js');
      const {paintPlanter,growSpots}=await import('/js/plots.js');
      const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
      sheet.width=120;sheet.height=144;
      const [scale]=zlim(document.getElementById('stage').getBoundingClientRect());
      sheet.style.cssText='image-rendering:pixelated;width:'+120*scale+'px';
      const mount=document.createElement('div');
      mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
      document.body.append(mount);mount.append(sheet);
      const g=cv.getContext('2d');
      g.save();g.resetTransform();g.imageSmoothingEnabled=false;
      R(0,0,120,144,'#787592');
      Object.assign(D.SPR,kitchenSprites);
      const keys=Object.keys(kitchenSprites);
      keys.forEach((k,i)=>g.drawImage(D.spr(k),2+i*20,4,16,16));
      const tile=(x,y,w,h)=>g.getImageData(x,y,w,h).data.join();
      const stages=[0,1,2,3,-1];
      const counts=[['slim',24,8,32],['slim',8,24,52],['watertray',24,16,88]].map(([k,w,h,y])=>
        new Set(stages.map((s,i)=>{
          const x=i*24+12-w/2,o={k,x,y,w,h,plot:{m:1}};
          paintPlanter(o,R);
          for(const [u,v] of growSpots(o)){
            g.save();g.translate(x+u,y+v);drawWheat(R,s);g.restore();
          }
          return tile(x,y-8,w,h+8);
        })).size);
      for(const s of stages)for(const b of [-1,0,1])drawWheat((x,y,w,h)=>{
        if(x< -3||x+w>3||y< -11||y+h>1)throw Error('wheat bounds');
      },s,s===3?b:0);
      const frames=[{}, {active:true}, {active:true,clock:.8}, {active:true,blackout:true}, {blackout:true,clock:.8}].map((state,i)=>{
        const x=4+i*24,y=120;
        paintKitchen({x,y,w:16,h:16},R,state);
        return tile(x,y-4,16,20);
      });
      ctx.drawImage(cv,0,0,120,144,0,0,120,144);g.restore();
      return [keys.length,Object.values(kitchenSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c]))),counts,new Set(frames).size,frames[3]===frames[4],sheet.clientWidth<=innerWidth&&scale>0];
    `),[6,true,[5,5,5],4,true,true]);
    await shot(mobile?'f7-phone':'f7-desktop');
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
