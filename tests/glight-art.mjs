// node tests/glight-art.mjs [screenshot folder]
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
    S.rooms=[[6,4],[7,4],[8,4],[6,5],[7,5],[8,5]];
    S.lockOff=1;S.wall=[];S.air=1;S.power=20;
    const plant=(id,k,x,y,w,h)=>({id,k,x,y,w,h,plot:{c:'lettuce',g:.6,m:1,l:1,h:1}});
    S.objs=[{id:1,k:'glight',x:416,y:352,w:8,h:8},
      plant(2,'pot',452,400,8,8),plant(3,'slim',384,368,24,8),
      plant(4,'deepbed',432,320,16,24),plant(5,'pot',477,352,8,8),
      plant(6,'gshelf',384,392,24,8),plant(7,'gshelf',460,328,8,24),plant(8,'gshelf',484,392,24,8)];
    Object.assign(M.P,{x:399,y:350,in:null});
    W.applyPos();W.relayout();S.zm=gm.zT=1;gm.pace=1;U.hud();
  `);
  ok('icon',await art("return D.spr('glight').getContext('2d').getImageData(2,2,1,1).data[3]"),255);
  ok('reflector hit bounds',await art(`const o=S.objs[0];return [W.topOf(o),W.objAt(o.x+4,o.y-10,0)?.id,!!W.objAt(o.x+4,o.y-11,0)]`),[10,1,false]);
  ok('moving a plant across the edge leaves the light serving its original position',await art(`
    const Q=await import('/js/plots.js'), q=Q.spot('g5'), light=S.objs[0];
    gm.arr=true;gm.arrD={...q.r,id:'g5'};gm.lampsOff=false;
    const served=()=>[R.lightServing(light,[q]),Q.lightsOver(q).length];
    q.r.x--;const before=served();gm.arr=false;gm.arrD=null;
    const after=served();q.r.x++;return [before,after,served()];
  `),[[false,0],[true,1],[false,0]]);
  // both shelves in reach are marked, flat and turned; the one at 484,392 is too far away
  const MARKS=['452,400','384,368','432,320','384,392','460,328'];
  for(const [name,width,height] of [['desktop',1440,900],['phone',390,844]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await sleep(100);
    for(const state of ['day','night','idle','blackout','place','move','invalid']){
      const marks=await art(`
        const state='${state}', [light,...plants]=S.objs;
        for(const o of plants)o.plot.l=state==='idle'?0:1;
        S.t=['day','place'].includes(state)?90:D.DAY+140;gm.lampsOff=state==='blackout';
        gm.arr=['move','place','invalid'].includes(state);
        gm.arrD={id:state==='move'?'g1':'new',ok:state!=='invalid',drag:true};
        gm.NEW={...light,id:undefined,x:state==='invalid'?384:412,y:368};
        R.size();gm.camX=420-gm.VW/2;gm.camY=356-gm.VH*.55;
        const ctx=document.querySelector('#c').getContext('2d'),fill=ctx.fillRect;
        const marks=[];
        ctx.fillRect=function(x,y,w,h){
          if(w===2&&h===2&&this.fillStyle==='#9df08a')marks.push('cable');
          if(x===417&&y===346&&this.fillStyle==='#fff3fe')marks.push('lit');
          if(w===3&&this.fillStyle==='#ffe1f6'&&plants.some(o=>o.x===x&&o.y===y))marks.push(x+','+y);
          if(x===382&&y===366&&this.fillStyle==='#ff7468')marks.push('red');
          return fill.call(this,x,y,w,h);
        };
        try{R.draw();}finally{ctx.fillRect=fill;}
        return marks;
      `);
      ok(name+' '+state,marks,({night:['lit'],move:MARKS,place:MARKS,invalid:['lit','384,368','384,392','red']})[state]||[]);
      await shot(name+'-'+state);
    }
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
