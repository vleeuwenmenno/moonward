// node tests/logistics-art.mjs [screenshot folder]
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
    const W=await import('/js/world.js'), B=await import('/js/belts.js'), R=await import('/js/render.js');
    ${code}`);
  await art(`
    gm.paused=gm.panned=true;
    gm.clock=2.125;
    M.P.x=292; M.P.y=385;
    S.map=42; (await import("/js/terrain.js")).newTerrain();
    for(const k in W.ITEMS) S.off[k]=1;
    S.rooms=[[6,4],[7,4],[6,5],[7,5]];
    S.lockOff=1; S.wall=[]; S.objs=[]; S.power=20;
    const obj=(k,x,y)=>{
      const [w,h]=D.SIZE[k];
      S.objs.push({id:10+S.objs.length,k,x,y,w,h,items:{iron:8},inv:{},out:{}});
    };
    const tile=(x,y,d,tier=0,t,props={})=>{
      const key=x+','+y;
      S.belts[key]=d;
      if(tier) S.tier[key]=tier;
      if(t) S.hat[key]={t,c:0,...props};
    };
    const item=(x,y,k,p)=>S.bits[x+','+y]={k,p};
    for(let i=0;i<4;i++){
      const y=34+i;
      for(let x=46;x<=56;x++) tile(x,y,0,i);
      item(47+i*2,y,['iron','copper','ice','wafer'][i],.2+i*.15);
    }
    tile(57,37,1,3); tile(57,38,1,0,'wpass'); tile(57,39,1,3);
    for(let i=0;i<3;i++){
      const y=40+i*3;
      obj(['chest','xfurnace','vault'][i],384-D.SIZE[['chest','xfurnace','vault'][i]][0],y*8-3);
      obj(['xfurnace','locker','xgrinder'][i],440,y*8-3);
      tile(48,y,0,0,i===1?'fout':'hout');
      tile(54,y,0,0,'hin');
      for(let x=49;x<54;x++) tile(x,y,0,i);
      item(50+i,y,['iron','ironbar','quartz'][i],.4);
    }
    obj('silo',368,387);
    for(let x=49;x<=57;x++) tile(x,49,0,3);
    tile(50,49,0,0,'under'); tile(54,49,0,0,'under',{e:1});
    for(let y=48;y<=50;y++) tile(52,y,1,1);
    for(const x of [51,53]) delete S.belts[x+',49'];
    for(const [i,t] of ['split','merge','pmerge','sort'].entries()){
      const x=i<2?42:61,y=41+i%2*6;
      for(let a=-2;a<=2;a++){
        tile(x+a,y,0,i); tile(x,y+a,(a<0)===(i===0||i===3)?3:1,i);
      }
      tile(x,y,0,0,t,{p:0,r:[{m:'off'},{m:'any'},{m:'over'}]});
      tile(x+2,y,1,i);tile(x+2,y+1,1,i);tile(x+2,y+2,2,i);tile(x+1,y+2,2,i);
      item(x-1,y,'ice',.35);
    }
    W.relayout(); U.hud();
    // Freeze at the same instant in each screenshot, after a real simulation step.
    for(const h of Object.values(S.hat)) h.c=1;
    B.beltStep(1/30,[]);
    gm.clock+=1/30;
    for(let t=0;t<4;t++){
      const progress=S.bits[(47+2*t)+','+(34+t)].p;
      if(Math.abs(progress-(.2+t*.15+B.SPEED[t]/30))>1e-6) throw Error('Item speed '+t);
    }
  `);
  const view = async (name,width,height,time) => {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await sleep(100);
    await art(`S.t=${time}; R.size(); gm.camX=412-gm.VW/2; gm.camY=320-gm.VH/2; U.hud(); R.draw()`);
    await sleep(80); await shot(name);
  };
  await view('day',1440,900,60);
  if(shots) {
    await art(`
      delete S.hat['54,49']; delete S.belts['54,49'];
      gm.arr=true; gm.arrD={id:'new',ok:true};
      gm.NEW={k:'under',x:432,y:392,w:8,h:8,dir:0};
      R.draw();
    `);
    await shot('tunnel');
    await art(`
      gm.arr=false; gm.NEW=null;
      S.hat['54,49']={t:'under',e:1,c:1}; S.belts['54,49']=0;
    `);
  }
  await view('night',1440,900,480);
  await view('phone',390,844,60);
  await cdp("Emulation.setDeviceMetricsOverride",{width:1440,height:900,deviceScaleFactor:1,mobile:false});
  await sleep(100);
  await art("R.size(); gm.camX=412-gm.VW/2; gm.camY=340-gm.VH/2");
  await cdp('Emulation.setCPUThrottlingRate',{rate:4});
  // Report synchronous canvas drawing time. A hard threshold would depend on the host.
  const median=await art(`
    S.hat={}; S.bits={}; S.belts={}; S.tier={};
    for(let i=0;i<320;i++){
      const key=(32+i%40)+','+(38+Math.floor(i/40));
      S.belts[key]=0; S.tier[key]=Math.floor(i/40)%4;
      if(i%4===0) S.bits[key]={k:'iron',p:.4};
    }
    const times=[];
    for(let i=0;i<60;i++){
      gm.clock+=1/60;
      const start=performance.now();
      R.draw();
      if(i>=10) times.push(performance.now()-start);
    }
    return times.sort((a,b)=>a-b)[25];
  `);
  console.log('Median draw time at 4x CPU slowdown, 320 belts (ms)',median.toFixed(2));
  await cdp('Emulation.setCPUThrottlingRate',{rate:1});
  // Use the same renderer and sprites as the game, at one world pixel per
  // canvas pixel. Check the art before enlarging the sheet for inspection.
  const sheet = await art(`
    const A=await import('/js/belt-art.js');
    const C=await import('/js/chests.js');
    const grid=document.createElement('canvas');
    grid.width=222; grid.height=152;
    const ctx=grid.getContext('2d',{willReadFrequently:true});
    ctx.fillStyle='#8a829f'; ctx.fillRect(0,0,222,152);
    ctx.fillStyle='#40394f'; ctx.fillRect(0,78,222,74);
    const pixels=(x,y)=>ctx.getImageData(x,y,8,8).data.join();
    for(let t=0;t<4;t++) {
      const y=6+t*13;
      for(let d=0;d<4;d++) {
        const x=6+52*d;
        ctx.save(); ctx.translate(x,y);
        gm.clock=0;
        for(const [i,look] of [
          {bend:null,sides:[]}, {bend:(d+1)%4,sides:[]},
          {bend:(d+3)%4,sides:[]}, {bend:null,sides:[(d+1)%4,(d+3)%4]}
        ].entries()) {
          const key=i+',0';
          S.belts[key]=d;
          A.drawBelt(ctx,key,d,t,look);
        }
        const first=pixels(x,y);
        gm.clock=1/(8*B.SPEED[t]);
        A.drawBelt(ctx,'0,0',d,t,{bend:null,sides:[]});
        if(first===pixels(x,y)) throw Error('Belt did not advance '+t+' '+d);
        ctx.restore();
      }
    }
    const parts=['hin','hout','fout','wpass','under','under','split','merge','pmerge','sort'];
    for(let d=0;d<4;d++) {
      const y=58+d*11;
      parts.forEach((t,i)=>{
        const x=6+i*12;
        A.drawPiece(ctx,t,x,y,d,{e:i===5,p:d%3,r:[{m:'off'},{m:'over'},{m:'any'}]});
        if(i===5 && pixels(x,y)===pixels(x-12,y)) throw Error('Identical tunnel ends');
      });
      for(let p=0;p<3;p++){
        const x=132+p*13;
        A.drawPiece(ctx,'pmerge',x,y,d,{p});
        const side=(B.inDir(d,p)+2)%4;
        const lamp=ctx.getImageData(x+3+3*W.DX[side],y+3+3*W.DY[side],1,1).data;
        if(lamp[1]!==240) throw Error('Wrong priority lamp '+d+' '+p);
        A.drawPiece(ctx,'sort',x+44,y,d,{r:[0,1,2].map(i=>({m:['off','over','any'][(p+i)%3]}))});
      }
    }
    // Each rule marker must follow the named side after rotation.
    for(let d=0;d<4;d++) for(let i=0;i<3;i++) {
      const side=B.sideDir(d,i);
      const color=ctx.getImageData(179+3*W.DX[side],61+d*11+3*W.DY[side],1,1).data;
      if(color[1]!==[31,134,224][i]) throw Error('Wrong sorter lamp '+d+' '+i);
    }
    const probe=document.createElement('canvas');
    probe.width=probe.height=24;
    const p=probe.getContext('2d');
    for(const t of ['hin','hout','fout','under']) for(const e of [0,1]) for(let d=0;d<4;d++) {
      S.hat['1,1']={t,e};
      S.belts['1,1']=d;
      const visible=progress=>{
        S.bits['1,1']={p:progress,k:'ice'};
        p.clearRect(0,0,24,24);
        A.drawBit('1,1',p,{x:8,y:8});
        return p.getImageData(0,0,24,24).data.some(Boolean);
      };
      const into=t==='hin'||t==='under'&&!e;
      if(visible(0)!==into || visible(1)===into) throw Error('Item clipping '+t+' '+e+' '+d);
    }
    const boxes=['chest','locker','vault','silo'];
    boxes.forEach((k,i)=>{
      const [w,h]=D.SIZE[k];
      for(let full=0;full<2;full++) C.paintChest({x:6+i*26+full*108,y:124-h,w,h,k,items:{ice:full}},ctx);
    });
    [...D.BELTS,...new Set(parts),...boxes].forEach((k,i)=>{
      if(D.SPR[k].length!==8 || D.SPR[k].some(row=>row.length!==8 || [...row].some(c=>c!=='.'&&!D.PAL[c]))) throw Error('Invalid sprite '+k);
      ctx.drawImage(D.spr(k),6+i*12,134);
    });
    const large=document.createElement('canvas');
    large.width=grid.width*6; large.height=grid.height*6;
    const out=large.getContext('2d');
    out.imageSmoothingEnabled=false;
    out.drawImage(grid,0,0,large.width,large.height);
    return large.toDataURL().split(',')[1];
  `);
  if(shots) writeFileSync(join(shots,'sheet.png'),Buffer.from(sheet,'base64'));
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
