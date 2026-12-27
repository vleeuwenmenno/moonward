// node tests/orchard-art.mjs [screenshot folder]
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
    for(const night of [false,true]) {
      ok('quarters, beds and icons '+width+' night='+night,await ev(`
        const {zlim}=await import('/js/render.js'), {NIGHT}=await import('/js/world.js');
        const {KINDS,shapeOf,shapeDepth}=await import('/js/rooms.js');
        const {FLOORS}=await import('/js/floors.js');
        const {orchardSprites,domePixel,paintTreeBed}=await import('/js/orchard-art.js');
        const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
        sheet.width=120;sheet.height=144;g.imageSmoothingEnabled=false;
        const [scale]=zlim(document.getElementById('stage').getBoundingClientRect());
        sheet.style.cssText='image-rendering:pixelated;width:'+120*scale+'px';
        const mount=document.createElement('div');
        mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
        document.querySelector('#fixture')?.remove();mount.id='fixture';
        document.body.append(mount);mount.append(sheet);
        const R=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
        R(0,0,120,144,'#787592');
        KINDS.bigdome={item:'bigdome',sides:'wwnn',turns:4,q:56,glass:1};
        const rooms=[[0,0],[1,0],[1,1],[0,1]].map(([x,y],t)=>[x,y,'bigdome',t]);
        let circle=true,seams=true;
        for(const r of rooms) {
          const s=shapeOf(r,i=>rooms.find(b=>b[0]===r[0]+[1,0,-1,0][i]&&b[1]===r[1]+[0,1,0,-1][i]),()=>true);
          for(let v=0;v<56;v++)for(let u=0;u<56;u++){
            const x=r[0]*56+u,y=r[1]*56+v,d=shapeDepth(s,u+.5,v+.5);
            if(Math.abs(d-(56-Math.hypot(x-55.5,y-55.5)))>1e-6)circle=false;
            if(d<0)continue;
            const floor=FLOORS.garden.at(x,y,false),c=domePixel(s.turn,u,v,d,floor);
            if((x===55||x===56||y===55||y===56)&&d>=10&&c!==floor)seams=false;
            R(x+4,y+4,1,1,'rgb('+c.join()+')');
          }
        }
        const frames=[undefined,'sapling','bare','leaf','blossom','ripe','withered'].map((stage,i)=>{
          const [x,y]=[[36,20],[68,20],[20,48],[48,48],[36,76],[68,76],[76,48]][i];
          const calls=[];
          paintTreeBed({x,y},(a,b,w,h,c)=>{
            if(a<x||b<y||a+w>x+24||b+h>y+24)throw Error('tree bounds');
            calls.push([a-x,b-y,w,h,c]);R(a,b,w,h,c);
          },{stage,wet:true});
          if(calls.filter(q=>q[4]==='#ed3943').length!==(stage==='ripe'?3:0))throw Error('fruit count');
          return JSON.stringify(calls);
        });
        if(${night})R(0,0,120,120,NIGHT);
        Object.assign(D.SPR,orchardSprites);
        const icons=Object.keys(orchardSprites).map((k,i)=>{
          const x=4+i*24;g.drawImage(D.spr(k),x,124,16,16);
          return g.getImageData(x,124,16,16).data.join();
        });
        return [circle,seams,new Set(frames).size,new Set(icons).size,Object.values(orchardSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c]))),sheet.clientWidth<=innerWidth];
      `),[true,true,7,5,true,true]);
      await shot('f9-'+(mobile?'phone':'desktop')+(night?'-night':'-day'));
    }
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
