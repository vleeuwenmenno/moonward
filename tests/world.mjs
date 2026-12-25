// Checks the endless world in headless Chromium: generation, walking, mining, the map and speed.
// Run: node tests/world.mjs [folder for screenshots]
import { createHash } from 'node:crypto';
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
  const m = await cdp('Runtime.evaluate', { expression: `(async()=>{const {gm}=await import('/js/state.js'),D=await import('/js/data.js'),U=await import('/js/ui.js'),I=await import('/js/input.js'),M=await import('/js/sim.js'),V=await import('/js/save.js'),G=await import('/js/terrain.js'),W=await import('/js/world.js'),A=await import('/js/map.js'),R=await import('/js/render.js'),{nearest,LES}=await import('/js/guide.js');const S=gm.S,run=(s,stop)=>{for(let i=0;i<s*20&&!(stop&&stop());i++)M.update(.05);U.hud();};${code}})()`, awaitPromise: true, returnByValue: true });
  if (m.result.exceptionDetails) throw Error(m.result.exceptionDetails.exception.description);
  return m.result.result.value;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ok = (name, got, want = true) => { const good = isDeepStrictEqual(got, want); if (!good) failed++; console.log(good ? 'ok  ' : 'FAIL', name, good ? '' : `got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
const at = async sel => { const p = await ev(`U.hud();const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(q=>!q.closest('.panel')||q.closest('.panel.on'));if(!e)return null;e.scrollIntoView({block:'center'});for(let q=document.querySelector('#stage');q;q=q.parentElement)q.scrollTop=q.scrollLeft=0;const r=e.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2,h=document.elementFromPoint(x,y);return {x,y,hit:!!h&&(e.contains(h)||h.contains(e)||(!!e.dataset.cell&&h.closest('[data-cell]')?.dataset.cell===e.dataset.cell)),top:h&&h.outerHTML.slice(0,120)}`); if (!p) throw Error('missing ' + sel); if (!p.hit) throw Error(`covered ${sel} by ${p.top}`); return p; };
const mouse = (type, p, o = {}) => cdp('Input.dispatchMouseEvent', { type, x: p.x, y: p.y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, ...o });
const click = async (sel, o) => { const p = await at(sel); await mouse('mousePressed', p, o); await mouse('mouseReleased', p, o); await sleep(60); };
const tap = async sel => { const p = await at(sel); await cdp('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [p] }); await cdp('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120); };
const shot = async name => { if (!shots) return; const m = await cdp('Page.captureScreenshot'); writeFileSync(join(shots, name + '.png'), Buffer.from(m.result.data, 'base64')); };
const load = async (suffix='') => { await cdp('Page.navigate', { url: url+suffix }); for (let i = 0; i < 50; i++) { await sleep(100); if (await ev(`return !!gm.menuShown`).catch(() => 0)) return; } throw Error('menu never opened'); };
// a farm with nothing in the way: no missions, no lessons
const farm = `S.landed=S.stepped=S.blasted=1;S.mi=99;S.gh=1;S.t=20;for(const l of LES)S.les[l[0]]=1;S.worn={airtank:1};gm.oxy=180;U.hud();`;

try {
  await cdp('Runtime.enable'); await cdp('Page.enable');
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(farm);
  await ev(`S.map=1001;W.genWorld();W.relayout();`); // always the same land: on some maps a boulder stands where a check wants to build

  // ---------- generation ----------
  // Gameplay snapshot from c4933324. Include actual salvage placement, not just an empty save.
  const snapshot = await ev(`
    const {dropCrate}=await import('/js/salvage.js');
    const keep=S.map, nid=S.nid, salv=S.salv, data=[];
    for(const seed of [1001,7919,314159]){
      S.map=seed; S.salv=[]; W.genWorld();
      dropCrate({iron:3},280,250);
      data.push([seed,W.WRECK,S.wreck,W.CRATE,S.crate,S.salv]);
      for(let y=-8;y<=8;y++)for(let x=-8;x<=8;x++){
        const r=G.region(x,y), biomes=[];
        for(let j=25;j<G.RG;j+=50)for(let i=25;i<G.RG;i+=50)
          biomes.push(G.terrainAt(r.x+i,r.y+j));
        data.push([x,y,r.nodes,r.areas,r.obs,r.big,biomes,[...r.mask]]);
      }
    }
    S.map=keep; S.salv=salv; S.nid=nid; W.genWorld(); W.rebuild();
    return JSON.stringify(data);`);
  ok('867 regions retain resources, obstacles, wrecks, salvage, biomes and walkability',
    createHash('sha256').update(snapshot).digest('hex'),
    '155224bc502d488aadfbde75e670208df2b5c96230d4086a46e348fb68e311b9');

  ok('craters match one uninterrupted image across chunk and region boundaries', await ev(`
    const n=G.CH;
    const paint=(x,y,size)=>{
      const im=new ImageData(size,size);
      im.data.fill(128);
      G.paintCraters(im,x,y);
      return new Uint32Array(im.data.buffer);
    };
    for(const [x,y] of [[400,2800],[2400,-3000],[-2600,-600]]){
      const full=paint(x,y,2*n);
      G.regions.clear();
      let crossed=false;
      for(const [dx,dy] of [[n,n],[0,n],[n,0],[0,0]]){
        const piece=paint(x+dx,y+dy,n);
        for(let j=0;j<n;j++)for(let i=0;i<n;i++){
          const pixel=piece[j*n+i];
          if(pixel!==full[(dy+j)*2*n+dx+i])return false;
          if(i+dx===n&&pixel!==0x80808080)crossed=true;
        }
      }
      if(!crossed)return false;
    }
    return true;`));
  ok('a newer impact fully covers the old rim and floor', await ev(`
    const r=G.region(0,0), older={x:170,y:200,r:37}, newer={x:202,y:200,r:23};
    const paint=craters=>{
      r.craters=craters;
      const im=new ImageData(100,100);
      im.data.fill(128);
      G.paintCraters(im,150,150);
      return new Uint32Array(im.data.buffer);
    };
    const alone=paint([newer]),both=paint([newer,older]),old=paint([older]);
    W.genWorld();
    return alone.some((p,i)=>p!==0x80808080&&p!==old[i]&&old[i]!==0x80808080)
      &&alone.every((p,i)=>p===0x80808080||p===both[i]);`));
  const print = `const one=(x,y)=>{const r=G.region(x,y);return JSON.stringify([r.nodes.map(n=>[n.id,n.k,n.x,n.y,n.m]),r.areas,r.obs,r.craters,r.deco,r.big,[...r.mask]])};`;
  ok('same land in any visiting order', await ev(`${print}const l=[];for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++)l.push([x,y]);W.genWorld();const a=l.map(p=>one(...p));W.genWorld();const b=l.slice().reverse().map(p=>one(...p)).reverse();return a.every((v,i)=>v===b[i])`));
  ok('another seed gives other land', await ev(`${print}const a=one(4,4),m=S.map;S.map=m+1;W.genWorld();const b=one(4,4);S.map=m;W.genWorld();return a!==b&&a===one(4,4)`));
  ok('ground pixels do not depend on what was drawn before', await ev(`const px=()=>{const c=G.chunkAt(7,-9,true);G.paintChunk(c,1e15);return c.cv.toDataURL()};W.genWorld();const a=px();W.genWorld();for(let i=-3;i<3;i++)G.paintChunk(G.chunkAt(7+i,-8,true),1e15);return a===px()`));
  // for every ore: this many pieces must lie within this distance of the landing site
  const seeds = await ev(`const keep=S.map,bad=[],mins={},lim={ice:[260,6],iron:[460,5],silicon:[640,5],quartz:[560,3],copper:[740,4],titanium:[1040,4],uranium:[1290,4]};for(let s=1;s<=400;s++){S.map=s*7919;W.genWorld();
const all={};for(let y=-4;y<=4;y++)for(let x=-4;x<=4;x++){const R=G.region(x,y);for(const n of R.nodes)(all[n.k]??=[]).push(Math.round(Math.hypot(n.x+8-280,n.y+6-168)));if(R.obs.some(b=>G.atHome(b.x,b.y)))bad.push([s,'boulder at home']);}
for(const k in lim){const l=(all[k]||[]).sort((a,b)=>a-b);mins[k]=[Math.min(mins[k]?.[0]??1e9,l[0]),Math.max(mins[k]?.[1]??0,l[0])];if(!(l[lim[k][1]-1]<=lim[k][0]))bad.push([s,k,l.slice(0,5)]);}}
S.map=keep;W.genWorld();return {bad:bad.slice(0,5),n:bad.length,mins}`);
  console.log('     closest of each ore over 400 seeds, [min, max]', JSON.stringify(seeds.mins), seeds.n);
  ok('400 seeds: opening ores at their distances, home clear', seeds.bad, []);
  ok('every ore can be reached, no closed pockets', await ev(`const keep=S.map,bad=[];let n=0;for(let s=1;s<=12;s++){S.map=s*104729;W.genWorld();for(let y=-9;y<=9;y++)for(let x=-9;x<=9;x++){const r=G.region(x,y),m=r.mask,q=[0],v=new Uint8Array(2500);v[0]=1;for(let h=0;h<q.length;h++){const c=q[h],i=c%50;for(const [k,o] of [[c-1,i>0],[c+1,i<49],[c-50,c>49],[c+50,c<2450]])if(o&&!v[k]&&!m[k]){v[k]=1;q.push(k);}}
for(let c=0;c<2500;c++){const e=c%50,f=c/50|0;if(!m[c]&&!v[c]){bad.push([s,x,y,'pocket']);break;}if((!e||!f||e>48||f>48)&&m[c]&&!(x>=0&&x<2&&y===0)){bad.push([s,x,y,'edge']);break;}}for(const o of r.nodes){n++;let near=false;for(let c=0;c<2500&&!near;c++)if(v[c]){const u=r.x+c%50*8+4,w=r.y+(c/50|0)*8+4;near=Math.hypot(Math.max(o.x-u,0,u-o.x-16),Math.max(o.y-w,0,w-o.y-12))<9;}if(!near)bad.push([o.id]);}}}S.map=keep;W.genWorld();return [bad.slice(0,5),n>10000]`), [[], true]);
  const mix = await ev(`const l=Array(7).fill(0),res={};let big=0;for(let y=-30;y<30;y++)for(let x=-30;x<30;x++){l[G.terrainAt(x*400+50,y*400+50)]++;if(G.greatCrater(x,y))big++;}for(let y=-20;y<20;y++)for(let x=-20;x<20;x++)for(const a of G.region(x,y).areas){const t=G.TERRAIN[G.terrainAt(a.x,a.y)];(res[t]??={})[a.k]=(res[t][a.k]||0)+1}return {l:l.map(v=>Math.round(v/36)),big,res}`);
  console.log('     terrain in %', JSON.stringify(mix.l), 'great craters in 3600 regions', mix.big, JSON.stringify(mix.res));
  ok('all seven terrains occur, none takes over', mix.l.every(v => v >= 4 && v <= 45));
  await shot('world-home');

  // ---------- walking ----------
  const go = (x, y) => `M.P.in=null;M.P.queue=[];M.P.cur=null;M.P.path=[];M.addTask({k:'go',x:${x},y:${y}});{let steps=0;while((M.P.cur||M.P.queue.length)&&steps++<40000){gm.oxy=90;M.update(.05);if(!(steps%4))A.look();}}U.hud();`;
  for (const [name, x, y] of [['east', 4200, 300], ['west', -3900, 300], ['south', 300, 4300], ['north', 300, -4000]])
    ok(`walks far ${name}, past the old edge, and back`, await ev(`M.P.x=280;M.P.y=250;${go(x, y)}const d=Math.hypot(M.P.x-(${x}),M.P.y-(${y}));A.look();const s=A.seenAt(${x},${y});${go(280, 250)}return [d<16,s,Math.hypot(M.P.x-280,M.P.y-250)<16]`), [true, true, true]);
  // in the old world y below 58 was sky; now the horizon keeps its distance
  ok('the horizon stays ahead when going north', await ev(`const r=[];for(const y of [180,-3000,-60000]){M.P.x=300;M.P.y=y;gm.camY=R.camTY();R.draw();r.push([Math.round(R.skyH()),I.inSky(300,y-30)]);}return r.every(a=>a[0]===r[0][0]&&!a[1])`));
  const crater = await ev(`for(let r=3;r<40;r++)for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){const b=G.greatCrater(x,y);if(b&&G.region(x,y).areas.length){const n=G.region(x,y).nodes[0];return {x:b.x,y:b.y,r:b.r,n:n.id};}}`);
  ok('finds the gap into a great crater and mines there', await ev(`S.up.printer=1;S.bag={};M.P.x=${crater.x};M.P.y=${crater.y - crater.r - 60};W.unstick(M.P);M.P.queue=[];M.P.cur=null;const n=G.node('${crater.n}');M.addTask({k:'ore',i:n.id});run(90,()=>S.bag[n.k]>0);const r=[S.bag[n.k]>0,Math.hypot(M.P.x-n.x-8,M.P.y-n.y-6)<30];M.P.queue=[];M.P.cur=null;return r`), [true, true]);
  await sleep(600); await shot('world-crater');
  const cost = await ev(`const t=(f,n=20)=>{let m=0,s=0,c=0;for(let i=0;i<n;i++){const a=performance.now();f(i);const d=performance.now()-a;s+=d;m=Math.max(m,d);c=Math.max(c,gm.pathN);}return [+(s/n).toFixed(2),+m.toFixed(1),c]};M.P.x=280;M.P.y=250;S.objs=[];for(let i=0;i<14;i++)for(const [x,y] of [[i,0],[i,14],[0,i],[14,i]])S.objs.push({id:S.nid++,k:'bat',x:700+x*16,y:-400+y*16,w:16,h:16,e:0,dust:0});S.objs.push({id:S.nid++,k:'bat',x:700+14*16,y:-400+14*16,w:16,h:16,e:0,dust:0});W.rebuild();
const r={near:t(i=>M.path(280,250,{x:300+i*20,y:400,w:1,h:1})),far:t(i=>M.path(280,250,{x:90000,y:i*4000-40000,w:1,h:1})),closed:t(i=>M.path(500,-300,{x:815,y:-285,w:1,h:1}))};
const p=M.path(500,-300,{x:815,y:-285,w:1,h:1}),e=p[p.length-1];r.end=Math.round(Math.hypot(e[0]-815,e[1]+285));return r`);
  console.log('     path [mean ms, max ms, cells looked at]', JSON.stringify(cost));
  ok('path search is bounded; a walled-in spot is approached', cost.closed[2] <= 26000 && cost.closed[0] < 60 && cost.end < 150);
  ok('an unreachable ore is given up, not mined from afar', await ev(`const n=G.node('${crater.n}'),R0=G.homeOf(n);S.bag={};S.objs=[];const wall=[];for(let a=-9;a<=9;a++)for(const [x,y] of [[a,-9],[a,9],[-9,a],[9,a]])wall.push({id:S.nid++,k:'bat',x:n.x+x*8,y:n.y+y*8,w:9,h:9,e:0,dust:0});S.objs=wall;W.rebuild();M.P.x=n.x+300;M.P.y=n.y+200;W.unstick(M.P);M.addTask({k:'ore',i:n.id});run(60,()=>!M.P.cur&&!M.P.queue.length);const r=[M.P.cur,S.bag[n.k]||0];S.objs=[];W.rebuild();return r`), [null, 0]);

  // ---------- mining, meteors, saving ----------
  const far = await ev(`M.P.x=-5200;M.P.y=-5200;W.unstick(M.P);const n=W.findOre(M.P.x,M.P.y,n=>n.k!=='ice');return n.id`);
  await ev(`gm.zT=1;S.bag={};const n=G.node('${far}');M.addTask({k:'ore',i:n.id});run(90,()=>{gm.oxy=90;return M.leftOf(n)<=n.m-2});M.P.queue=[];M.P.cur=null;M.P.path=[];A.look();V.save()`);
  const before = await ev(`return [S.mined['${far}'],Math.round(M.P.x),Math.round(M.P.y),G.node('${far}').k]`);
  ok('mines far out at negative coordinates', before[0].length === 1 && before[1] < -4000 && before[2] < -4000);
  // Exercise every piece count and variant on a separate canvas, including
  // depleted sites. Compare actual pixels after navigation clears the cache.
  const deposits = `
    const {drawOre,oreGlints}=await import('/js/ore-art.js');
    const c=document.createElement('canvas');c.width=24;c.height=20;
    const g=c.getContext('2d'), images=[], bad=[];
    g.imageSmoothingEnabled=false;
    for(const k of [...D.ORES,'ice']){
      const n=W.findOre(-5200,-5200,q=>q.k===k,12), before=JSON.stringify(n);
      const picks=(x,y)=>I.pick(n.x+x,n.y+y)?.i===n.id;
      if(n.w!==16||n.h!==12||!picks(-4,-4)||!picks(19,15)||picks(-5,6)||picks(20,6)||picks(8,-5)||picks(8,16))bad.push(k+' bounds');
      const paint=(node,left)=>{
        g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);
        g.translate(3-node.x,4-node.y);drawOre(g,node,left);
        return c.toDataURL();
      };
      images.push(paint(n,M.leftOf(n)));
      if(before!==JSON.stringify(n))bad.push(k+' mutated');
      const full=k==='ice'?4:5, variants=new Set();
      for(let i=0;i<3;i++){
        const states=new Set();
        for(let left=0;left<=full;left++){
          const sample=Object.freeze({...n,id:'-3,2,'+i,m:left,x:1000,y:1000});
          const pixels=paint(sample,left);
          if(!g.getImageData(0,0,c.width,c.height).data.some(Boolean))bad.push(k+' blank');
          images.push(pixels);states.add(pixels);
          if(left===full)variants.add(pixels);
          g.fillStyle=W.NIGHT;g.fillRect(sample.x-3,sample.y-4,c.width,c.height);
          oreGlints(g,[sample],1);
          images.push(c.toDataURL());
        }
        if(states.size!==full+1)bad.push(k+' missing state');
      }
      if(variants.size!==3)bad.push(k+' missing variant');
    }
    return {bad,images}`;
  const sprites=await ev(deposits);
  ok('all ore variants and counts draw without changing node data or pick bounds',sprites.bad,[]);
  await load(); await click('[data-m="play:1"]'); await ev(`document.querySelector('#modal').style.display='none';gm.started=true`);
  ok('ore sprites are identical after reload',isDeepStrictEqual(await ev(deposits),sprites));
  ok('after a reload the ore is still mined and you stand there', await ev(`const n=G.node('${far}');return [S.mined['${far}'],Math.abs(M.P.x-(${before[1]}))<12,Math.abs(M.P.y-(${before[2]}))<12,n.k,M.leftOf(n),A.seenAt(M.P.x,M.P.y),A.seenAt(M.P.x+900,M.P.y)]`), [before[0], true, true, before[3], before[0][0], true, false]);
  ok('a mined-out patch gets a meteor, also far from the player', await ev(`const n=G.node('${far}'),a=G.area(n.a);for(const i of a.ids){const q=G.node(i);while(M.leftOf(q)>0)W.dig(q);}const w=S.wait[a.id]>0;M.P.x=280;M.P.y=250;gm.oxy=180;S.wait[a.id]=.1;for(let i=0;i<60;i++)W.meteors(.05);
const full=a.ids.every(i=>M.leftOf(G.node(i))===G.node(i).m),pos=JSON.stringify(a.ids.map(i=>[G.node(i).x,G.node(i).y]));V.save();G.regions.clear();const same=pos===JSON.stringify(a.ids.map(i=>[G.node(i).x,G.node(i).y]));return [w,full,!(a.id in S.wait),!!S.fallen[a.id],same]`), [true, true, true, true, true]);
  ok('ice grows back while its region is not loaded', await ev(`const n=W.findOre(3000,3000,n=>n.k==='ice',12);W.dig(n);W.dig(n);G.regions.clear();const l=M.leftOf(G.node(n.id));for(let i=0;i<85;i++)W.regrow(1);return [l,n.id in S.mined,gm.ICE.size]`), [2, false, 0]);
  ok('a cleared site stays clear', await ev(`const n=W.findOre(3000,3000,n=>n.k!=='ice');W.clearNode(n);G.regions.clear();return [G.node(n.id).dead,W.solidAt(n.x+8,n.y+6)]`), [true, 0]);

  // ---------- building ----------
  ok('places a beacon and a room far out, north and west', await ev(`const r=[];for(const [x,y] of [[-6000,-7000],[5000,-3000]]){M.P.x=x;M.P.y=y;W.unstick(M.P);S.bag={beacon:1};U.panel(null);I.startPlace('beacon');I.endMove(true);run(20,()=>S.objs.some(o=>o.k==='beacon'&&Math.hypot(o.x-x,o.y-y)<200));r.push(S.objs.filter(o=>o.k==='beacon').length);}
S.bag={room:1};S.rooms=[];S.lockOff=1;W.relayout();M.P.x=-900;M.P.y=-1200;W.unstick(M.P);I.startPlace('room');I.endMove(true);run(20,()=>S.rooms.length);r.push(S.rooms.length,S.rooms[0]&&S.rooms[0][0]<0&&S.rooms[0][1]<0);return r`), [1, 2, 1, true]);
  ok('an airlock on that room can be walked through', await ev(`S.lock=[...S.rooms[0].slice(0,2),'N'];S.lockOff=0;S.air=S.bar=1;S.power=20;S.up.printer=S.up.pad=0;W.relayout();const c=W.inCell();gm.oxy=180;M.P.x=c[0];M.P.y=c[1];M.P.suit=0;const out=[gm.LK.ex,gm.LK.ey-90];${go('out[0]', 'out[1]')}const a=!W.indoors(M.P.x,M.P.y)&&M.P.y<out[1]+20;M.addTask({k:'go',x:c[0],y:c[1]});run(40,()=>!M.P.cur&&!M.P.queue.length);return [a,W.inRoom(M.P.x,M.P.y)]`), [true, true]);
  ok('something that blocks the airlock is refused, beside it is fine', await ev(`const {ex,ey}=gm.LK,wall=[];for(let x=-7;x<=7;x++)wall.push([ex+x*16-8,ey-70]);for(let y=0;y<9;y++){wall.push([ex-7*16-8,ey-70+y*16]);wall.push([ex+7*16-8,ey-70+y*16]);}for(let x=-7;x<=7;x++)wall.push([ex+x*16-8,ey+74]);const keep=S.objs;S.objs=wall.filter((_,i)=>i!==5).map(([x,y])=>({id:S.nid++,k:'bat',x,y,w:16,h:16,e:0,dust:0}));S.objs.push({id:S.nid++,k:'pole',x:ex+200,y:ey-200,w:6,h:6});W.rebuild();const g={k:'bat',x:wall[5][0],y:wall[5][1],w:16,h:16};const open=W.reachOK(),shut=(W.rebuild(g),W.reachOK(g));S.objs=keep;W.rebuild();return [open,shut,W.fitsOut({k:'pole',x:Math.round(ex)+100,y:Math.round(ey)-100,w:6,h:6})]`), [true, false, true]);
  const place = await ev(`let m=0,s=0;const {ex,ey}=gm.LK;for(let i=0;i<60;i++){const a=performance.now();W.fitsOut({k:'solar',x:Math.round(ex)+60+i*4,y:Math.round(ey)-100,w:25,h:16});const d=performance.now()-a;s+=d;m=Math.max(m,d);}return [+(s/60).toFixed(2),+m.toFixed(1)]`);
  console.log('     placement check [mean ms, max ms]', JSON.stringify(place));
  ok('an ice rig still digs after its region is loaded again', await ev(`const n=W.findOre(280,168,n=>n.k==='ice'),o={id:900,k:'miner',x:n.x,y:n.y-4,w:16,h:16,e:0,dust:0};S.objs.push(o,{id:901,k:'rtg',x:n.x+30,y:n.y,w:16,h:12,e:0,dust:0});S.wires.push(['g901','g900']);W.relayout();gm.LINK.add('g900');G.regions.clear();const r=[W.nodeUnder(o)===n.id,M.rigsDigging().length];S.objs.splice(-2);S.wires=[];W.relayout();return r`), [true, 1]);

  // ---------- the map ----------
  const mapPoint = (dx = 0, dy = 0) => ev(`const r=document.querySelector('#mapc').getBoundingClientRect();return {x:r.left+r.width/2+(${dx}),y:r.top+r.height/2+(${dy})}`);
  // colour difference between channels at a world spot on the map: grey land is nearly neutral
  const pixel = (x, y) => ev(`A.drawMap();const c=document.querySelector('#mapc'),m=A.mapView(),d=c.width/c.clientWidth,p=c.getContext('2d').getImageData(Math.round(((${x}-m.x)*m.z+c.clientWidth/2)*d),Math.round(((${y}-m.y)*m.z+c.clientHeight/2)*d),1,1).data;return [...p]`);
  await ev(`U.panel(null);S.rooms=[];S.lockOff=1;S.objs=[];S.seen={};G.regions.clear();W.relayout();M.P.x=3000;M.P.y=1500;W.unstick(M.P);M.P.queue=[];M.P.cur=null;M.P.path=[];gm.oxy=180;A.look();U.panel('map')`);
  await sleep(700);
  const bright = p => Math.max(...p.slice(0, 3));
  const known = await pixel(3060, 1560), unknown = await pixel(3000, 2300);
  ok('visited land is brighter and coloured, the rest dark grey', bright(known) > bright(unknown) + 15 && Math.max(...unknown.slice(0, 3)) - Math.min(...unknown.slice(0, 3)) < 24);
  ok('no ore is given away on unvisited land', await ev(`let n=0;const x=document.querySelector('#mapc');A.drawMap();const c=x.getContext('2d').getImageData(0,0,x.width,x.height).data,m=A.mapView(),d=x.width/x.clientWidth;for(let ry=2;ry<6;ry++)for(let rx=5;rx<10;rx++)for(const o of G.region(rx,ry).nodes){if(A.seenAt(o.x+8,o.y+6))continue;const u=Math.round(((o.x+8-m.x)*m.z+x.clientWidth/2)*d),v=Math.round(((o.y+6-m.y)*m.z+x.clientHeight/2)*d);if(u<0||v<0||u>=x.width||v>=x.height)continue;const k=(v*x.width+u)*4;if(Math.max(c[k],c[k+1],c[k+2])-Math.min(c[k],c[k+1],c[k+2])>30)n++;}return n`), 0);
  const view = () => ev(`const m=A.mapView();return [m.x,m.y,m.z]`), task = () => ev(`return M.P.cur||M.P.queue[0]?{...(M.P.cur||M.P.queue[0])}:null`);
  let v0 = await view(), p0 = await mapPoint(40, 30);
  await mouse('mousePressed', p0); await mouse('mouseMoved', { x: p0.x - 60, y: p0.y - 45 }); await mouse('mouseMoved', { x: p0.x - 120, y: p0.y - 90 }); await mouse('mouseReleased', { x: p0.x - 120, y: p0.y - 90 }); await sleep(80);
  let v1 = await view();
  ok('dragging moves the map and does not walk', [Math.abs((v1[0] - v0[0]) * v0[2] - 120) < 2, Math.abs((v1[1] - v0[1]) * v0[2] - 90) < 2, await task(), await ev(`return U.isOn('map')`)], [true, true, null, true]);
  p0 = await mapPoint(100, 50); const under0 = [v1[0] + 100 / v1[2], v1[1] + 50 / v1[2]];
  await cdp('Input.dispatchMouseEvent', { type: 'mouseWheel', x: p0.x, y: p0.y, deltaX: 0, deltaY: -120 }); await sleep(100); v1 = await view();
  ok('the wheel zooms in around the pointer', v1[2] > v0[2] && Math.abs(v1[0] + 100 / v1[2] - under0[0]) < 8 && Math.abs(v1[1] + 50 / v1[2] - under0[1]) < 8);
  await click('#mapout'); await click('#mapme'); let v2 = await view();
  ok('buttons zoom out and centre on you', [v2[2] < v1[2], await ev(`const m=A.mapView();return m.x===M.P.x&&m.y===M.P.y`)], [true, true]);
  await shot('map-desktop');
  await ev(`for(let i=0;i<9;i++)A.mapZoom(.5)`); await sleep(900);
  ok('fully zoomed out the map still fills', await ev(`const c=document.querySelector('#mapc'),d=c.getContext('2d').getImageData(4,4,1,1).data;return A.mapView().z<.03&&d[3]===255`)); await shot('map-far');
  await ev(`A.mapZoom(6)`); v2 = await view(); p0 = await mapPoint(-60, 40);
  await mouse('mousePressed', p0); await mouse('mouseReleased', p0); await sleep(80); let t = await task();
  ok('clicking the map walks there and closes it', [!!t && (t.k !== 'go' || Math.abs(t.x - v2[0] + 60 / v2[2]) < 12), await ev(`return U.isOn('map')`)], [true, false]);
  ok('the rover reveals land too', await ev(`S.up.rover=1;M.V.x=9000;M.V.y=9000;const a=A.seenAt(9000,9000);A.look();const b=A.seenAt(9000,9000);S.up.rover=0;M.V.x=212;M.V.y=148;return [a,b]`), [false, true]);

  // ---------- size and speed ----------
  const size = await ev(`const s0=JSON.stringify(S.seen).length;const e={x:0,y:0};let n=0;for(let r=1;r<=30;r++)for(let i=0;i<r*8;i++){const a=i/(r*8)*6.2832;e.x=Math.cos(a)*r*330;e.y=Math.sin(a)*r*330;A.reveal(e);n++;}for(let i=0;i<300;i++){const x=i*400-60000;R.draw();gm.camX=x;gm.camY=i*37;G.region(Math.floor(x/400),i%50);}return {steps:n,regionsSeen:Object.keys(S.seen).length,bytes:JSON.stringify(S.seen).length,save:JSON.stringify(S).length,regions:G.regions.size,chunks:G.chunks.size}`);
  console.log('     after exploring a disc of 20,000 units across', JSON.stringify(size));
  ok('memory stays bounded and the save small', size.regions <= 220 && size.chunks <= 80 && size.save < 60000);
  const build = await ev(`const t=(f,n)=>{const l=[];for(let i=0;i<n;i++){const a=performance.now();f(i);l.push(performance.now()-a);}l.sort((a,b)=>a-b);return [+(l.reduce((a,b)=>a+b)/n).toFixed(2),+l[Math.floor(n*.95)].toFixed(2)]};G.regions.clear();return {region:t(i=>G.region(500+i,7),200),roughTile:t(i=>G.chunkAt(900+i,3,true),60),wholeChunk:t(i=>G.paintChunk(G.chunkAt(900+i,40,true),1e15),60)}`);
  console.log('     building [mean ms, 95% ms]', JSON.stringify(build));
  // walk with boots through new land, timing every update and drawing, and the time between frames
  const speed = `const at=[],gap=[],ground=[];M.P.in=null;S.worn={boots:1,airtank:1};S.objs=[];M.P.x=2000;M.P.y=-2000;W.unstick(M.P);gm.panned=false;gm.camX=R.camT();gm.camY=R.camTY();M.P.queue=[];M.P.cur=null;G.chunks.clear();G.regions.clear();M.addTask({k:'go',x:60000,y:-40000});let was=0;for(let i=0;i<260;i++){const now=await new Promise(requestAnimationFrame);if(was)gap.push(now-was);was=now;gm.oxy=180;const a=performance.now();M.update(1/60);R.draw();at.push(performance.now()-a);ground.push(gm.groundMs);}const q=(l,p)=>+l.slice().sort((a,b)=>a-b)[Math.floor(l.length*p)].toFixed(1);M.P.queue=[];M.P.cur=null;M.P.path=[];return {work:[q(at,.5),q(at,.95),q(at,.999)],ground:[q(ground,.5),q(ground,.95)],between:[q(gap,.5),q(gap,.95)]}`;
  const fast = await ev(speed); console.log('     desktop 1440x900, frame ms [median, 95%, worst]', JSON.stringify(fast));
  ok('desktop: a frame of work fits in 16 ms', fast.work[1] < 16);

  // ---------- phone ----------
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  await ev(`V.save()`); await load(); await tap('[data-m="play:1"]'); await ev(`document.querySelector('#modal').style.display='none';gm.started=true;S.seen={};M.P.x=280;M.P.y=260;W.unstick(M.P);gm.oxy=180;A.look();for(let i=0;i<20;i++)A.reveal({x:280+i*90,y:260+i*50})`);
  for (const rate of [4, 6]) { await cdp('Emulation.setCPUThrottlingRate', { rate }); const slow = await ev(speed); console.log(`     phone 390x844, CPU ${rate}x slower, frame ms [median, 95%, worst]`, JSON.stringify(slow)); if (rate === 4) ok('phone at 4x slower: a frame of work fits in 33 ms', slow.work[1] < 33); }
  await ev(`M.P.x=280;M.P.y=260;gm.panned=false`); await tap('#bmap');
  const slowMap = await ev(`const l=[];for(let i=0;i<60;i++){await new Promise(requestAnimationFrame);const m=A.mapView();m.x+=60;const a=performance.now();A.drawMap();l.push(performance.now()-a);}l.sort((a,b)=>a-b);return [+l[30].toFixed(1),+l[57].toFixed(1)]`);
  console.log('     phone map while panning, CPU 6x slower [median ms, 95% ms]', JSON.stringify(slowMap));
  await cdp('Emulation.setCPUThrottlingRate', { rate: 1 }); await tap('#mapme'); await sleep(500);
  const touch = (type, ...l) => cdp('Input.dispatchTouchEvent', { type, touchPoints: l.map(([x, y], id) => ({ x, y, id })) });
  const c = await mapPoint(); v0 = await view();
  await touch('touchStart', [c.x, c.y]); await touch('touchMove', [c.x - 30, c.y + 20]); await touch('touchMove', [c.x - 80, c.y + 60]); await touch('touchEnd'); await sleep(80); v1 = await view();
  ok('phone: dragging pans, no walk', [Math.abs((v1[0] - v0[0]) * v0[2] - 80) < 2, Math.abs((v1[1] - v0[1]) * v0[2] + 60) < 2, await task(), await ev(`return U.isOn('map')`)], [true, true, null, true]);
  await touch('touchStart', [c.x - 40, c.y]); await touch('touchStart', [c.x - 40, c.y], [c.x + 40, c.y]); await touch('touchMove', [c.x - 60, c.y], [c.x + 60, c.y]); await touch('touchMove', [c.x - 80, c.y], [c.x + 80, c.y]); await touch('touchEnd'); await sleep(80); v2 = await view();
  ok('phone: pinching zooms, no walk', [Math.abs(v2[2] / v1[2] - 2) < .1, Math.abs(v2[0] - v1[0]) * v2[2] < 4, await task(), await ev(`return U.isOn('map')`)], [true, true, null, true]);
  ok('phone: map fits, buttons at least 44 px', await ev(`const p=document.querySelector('#map').getBoundingClientRect(),m=document.querySelector('#mapc').getBoundingClientRect();return [p.left>=0&&p.right<=innerWidth&&p.bottom<=innerHeight,m.height>300,[...document.querySelectorAll('#mapbtn button')].every(b=>b.offsetWidth>=44&&b.offsetHeight>=44),document.querySelector('#map').scrollHeight<=document.querySelector('#map').clientHeight+1]`), [true, true, true, true]);
  await tap('#mapout'); await tap('#mapout'); await tap('#mapme'); await sleep(600); await shot('map-phone');
  v0 = await view(); await touch('touchStart', [c.x + 30, c.y + 50]); await touch('touchEnd'); await sleep(100); t = await task();
  ok('phone: a tap walks there', [!!t && (t.k !== 'go' || Math.abs(t.x - v0[0] - 30 / v0[2]) < 12), await ev(`return U.isOn('map')`)], [true, false]);
  await shot('phone-world');
  ok('map text matches the pointer in use', await ev(`U.panel('map');const l=LES.find(l=>l[0]==='map')[4];const {how}=await import('/js/guide.js');return [document.querySelector('#mapinfo').textContent.includes('tap to walk'),/pinch/.test(how(l))]`), [true, true]);
  // stars behind the hills, wherever you are: every 50 wide strip of the sky has some
  for (const [name, w, h] of [['phone', 393, 760], ['PC', 1440, 900]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false }); await sleep(200);
    ok(`${name}: stars everywhere, also far from the start`, await ev(`const Z=await import('/js/render.js'),c=document.querySelector('#c'),bad=[];U.panel(null);gm.panned=true;
      for(const x of [-9000,-1234,-700,-401,-400,-399,-200,-60,0,60,200,399,400,700,1234,9000]){gm.camX=x;Z.draw();const g=c.getContext('2d'),k=gm.SC,h=Math.round(40*k),n=Math.floor(gm.VW/50);
        for(let i=0;i<n;i++){const d=g.getImageData(Math.round(i*50*k),Math.round((gm.skyOff-gm.camY)*k),Math.round(50*k),h).data;let s=0;for(let p=0;p<d.length;p+=4)if((d[p]===105&&d[p+1]===98&&d[p+2]===150)||(d[p]===230&&d[p+1]===220&&d[p+2]===255))s++;if(!s)bad.push([x,i]);}}
      return bad`), []);
  }
  // Navigate twice so the real URL switch selects each renderer. Start
  // with identical save data and compare both the map and actual walk grid.
  const inspect = async suffix => {
    await load(suffix);
    return ev(`
      gm.paused=true;
      Object.assign(S,V.fresh(),{last:123,map:1001,landed:1,stepped:1});
      W.genWorld();W.relayout();
      gm.camX=3550;gm.camY=5660;
      const before=JSON.stringify(S);
      for(let i=0;i<100;i++){
        R.draw();
        if([...G.chunks.values()].every(c=>c.done))break;
      }
      const world=[];
      for(const [x,y] of [[9,14],[8,14],[-4,-6],[0,0]]){
        const r=G.region(x,y),walk=[],biomes=[];
        for(let j=0;j<50;j++)for(let i=0;i<50;i++){
          walk.push(W.blk(x*50+i,y*50+j));
          biomes.push(G.terrainAt(r.x+i*8+4,r.y+j*8+4));
        }
        world.push([r.nodes,r.areas,r.obs,r.big,r.craters,r.deco,walk,biomes]);
      }
      const tile=G.chunkAt(18,29,true);
      return {world,save:JSON.stringify(S),unchanged:before===JSON.stringify(S),
        done:tile.done,pixels:tile.cv.toDataURL()};`);
  };
  const plain=await inspect(''),height=await inspect('?terrain=height');
  ok('height switch changes finished ground pixels',plain.done&&height.done&&plain.pixels!==height.pixels);
  ok('both renderers preserve the save',plain.unchanged&&height.unchanged&&plain.save===height.save);
  ok('both renderers have identical deposits, rocks, impacts, biomes and walks',isDeepStrictEqual(plain.world,height.world));

  ok('height tiles match continuous relief, including shadows across both edges',await ev(`
    const {relief}=await import('/js/heightmap.js'),n=G.CH;
    const paint=(x,y,size)=>{
      const work=relief(x,y,size);
      let step;
      do{step=work.next();}while(!step.done);
      return new Uint32Array(step.value.data.buffer);
    };
    for(const [x,y] of [[3600,5600],[-1600,-2400]]){
      const whole=paint(x,y,n*2);
      G.regions.clear();
      for(const [dx,dy] of [[n,n],[n,0],[0,n],[0,0]]){
        const tile=paint(x+dx,y+dy,n);
        for(let j=0;j<n;j++)for(let i=0;i<n;i++)
          if(tile[j*n+i]!==whole[(dy+j)*2*n+dx+i])return false;
      }
      const count=new Set(whole).size;
      if(count<6||count>8)return false;
    }
    return true;`));
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.stack, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
