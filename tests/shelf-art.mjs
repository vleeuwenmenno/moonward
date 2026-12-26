// node tests/shelf-art.mjs [screenshot folder]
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
    const W=await import('/js/world.js'), R=await import('/js/render.js'), P=await import('/js/plots.js');
    ${code}`);
  ok('both icons use the 8 by 8 palette',await art(`
    return ['gshelf','drip2'].every(k=>D.SPR[k].length===8 && D.SPR[k].every(row=>
      row.length===8 && [...row].every(c=>c==='.' || D.PAL[c])) && D.spr(k).width===8);
  `));
  await art(`
    gm.paused=gm.panned=true;
    // Until the item is available, register the planter in this disposable page only.
    if(!P.PLANTERS.includes('gshelf'))P.PLANTERS.push('gshelf');
    P.SOIL.gshelf??={rise:6,shallow:1,name:'growing shelf',slow:1};
    for(const k in W.ITEMS)S.off[k]=1;
    S.rooms=[[6,4],[7,4],[8,4],[6,5],[7,5],[8,5]];
    S.lockOff=1;S.wall=[];S.objs=[];S.air=1;S.power=20;
    Object.assign(M.P,{x:440,y:370,in:null});
    W.applyPos();W.relayout();
    for(const turned of [false,true]) for(const [i,c] of ['lettuce','strawberry','herbs','tomato'].entries()){
      const o={k:'gshelf',id:S.objs.length+1,x:turned?424+i*10:394,y:turned?321:315+i*10,
        w:turned?8:24,h:turned?24:8,plot:{c,m:40,g:.7,h:1}};
      S.objs.push(o);
      P.paintPlanter({...o,plot:undefined},(x,y,w,h)=>{
        if(x<o.x||y<o.y-1||x+w>o.x+o.w||y+h>o.y+1+o.h)throw Error('ghost bounds');
      });
    }
    U.hud();
  `);
  ok('one plot per pair, both clear of the centre mark',await art(`
    return P.spots().length===8 && S.objs.every(o=>{
      const pair=P.growSpots(o);
      return P.spot('g'+o.id).p===o.plot && pair.length===2 &&
        pair.every(([x,y])=>x>=4&&x<=o.w-4&&y>=0&&y<o.h &&
          (Math.abs(x-o.w/2)>=7||Math.abs(y-o.h/2)>=6));
    });
  `));
  if(shots){
    const icons=await art(`
      const c=document.createElement("canvas");c.width=192;c.height=96;
      const g=c.getContext("2d");g.imageSmoothingEnabled=false;g.fillStyle="#241f38";g.fillRect(0,0,192,96);
      g.drawImage(D.spr("drip2"),16,16,64,64);g.drawImage(D.spr("gshelf"),112,16,64,64);
      return c.toDataURL().split(",")[1];
    `);
    writeFileSync(join(shots,"icons.png"),Buffer.from(icons,"base64"));
  }
  for(const [device,width,height] of [['desktop',1440,900],['phone',390,844]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await sleep(100);
    for(const state of ['active','ripe','dry','blackout']){
      const signs=await art(`
        gm.lampsOff=${state==='blackout'};S.t=gm.lampsOff?480:90;
        for(const {plot:p} of S.objs)Object.assign(p,{m:${state==='dry'?0:40},g:${state==='ripe'?1:.7}});
        S.zm=gm.zT=${width<500?1.45:2};R.size();gm.camX=428-gm.VW/2;gm.camY=332-gm.VH*.68;
        U.hud();R.draw();
        return R.signs().map(s=>s.small&&s.w.join());
      `);
      const mark=state==='dry'?'water':state==='blackout'?'bulb':null;
      ok(device+' '+state,signs,mark?Array(8).fill(mark):[]);
      await shot('shelf-'+device+'-'+state);
    }
  }
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
