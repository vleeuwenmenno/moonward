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
    const W=await import('/js/world.js'), R=await import('/js/render.js'), B=await import('/js/bench.js');
    ${code}`);
  await art(`
    gm.paused=gm.panned=true;
    for(const k in W.ITEMS)S.off[k]=1;
    S.rooms=[[6,4],[7,4],[8,4],[6,5],[7,5],[8,5]];
    S.lockOff=1;S.wall=[];S.objs=[];S.air=1;S.power=20;
    S.up.lab=1;delete S.off.lab;S.zm=gm.zT=2;
    S.pos.lab=[380,326];S.pos.print=[440,316];S.up.printer=1;delete S.off.print;W.applyPos();
    Object.assign(M.P,{x:427,y:352,in:null});
    W.relayout();U.hud();
  `);
  const sheet=await art(`
    const {paintLab}=await import('/js/lab-art.js');
    const c=document.createElement('canvas');c.width=160;c.height=88;
    const g=c.getContext('2d');g.fillStyle='#746e83';g.fillRect(0,0,c.width,c.height);
    for(const w of [20,30])for(const left of [true,false]){
      const y=6+22*((w===30?2:0)+(left?0:1)),bay=w===30?8:6;
      const paint=(col,on,installed,work,t)=>{
        const x=col*32+1,px=[];
        paintLab((a,b,width,h,color)=>{
          if(a<x||a+width>x+w||b<y-5||b+h>y+14||width<=0||h<=0)throw Error('bounds');
          g.fillStyle=color;g.fillRect(a,b,width,h);
          for(let i=a;i<a+width;i++)for(let j=b;j<b+h;j++)px[(j-y+5)*w+i-x]=color;
        },{r:{x,y,w,h:14},bays:{left:{x,w:bay},right:{x:x+w-bay,w:bay}},
          side:left?'left':'right',ai:installed,boost:installed&&work===1},on,work,t);
        return px;
      };
      const empty=paint(0,true,false,0,0);
      for(const [col,work] of [[1,0],[2,1],[3,2],[4,2]]){
        const first=paint(col,col!==4,true,work,0),next=paint(col,col!==4,true,work,col===3?.33:.21);
        const region=(a,b)=>next.some((v,i)=>i%w>=a&&i%w<b&&v!==first[i]);
        const active=col===2||col===3;
        const start=left?0:w-bay;
        if(region(start,start+bay)!==active||region(bay,w-bay)!==active)throw Error('animation '+[w,left,col]);
        if(col===1&&next.some((v,i)=>(left?i%w>=w-bay:i%w<bay)&&v!==empty[i]))throw Error('occupied opposite bay');
      }
    }
    const big=document.createElement('canvas');big.width=c.width*8;big.height=c.height*8;
    const ctx=big.getContext('2d');ctx.imageSmoothingEnabled=false;ctx.drawImage(c,0,0,big.width,big.height);
    return big.toDataURL().split(',')[1];
  `);
  if(shots)writeFileSync(join(shots,'sheet.png'),Buffer.from(sheet,'base64'));
  ok('basic project in the live frame loop',await art(`
    S.t=90;S.bag={sci1:4,sci2:4};S.power=S.core=20;
    R.size();gm.camX=390-gm.VW/2;gm.camY=330-gm.VH*.65;
    gm.paused=false;return B.startProject('computing');
  `));
  await sleep(350);
  ok('basic monitor advances',await art('return [gm.labWork,S.res.t<32]'),[1,true]);
  await shot('basic');
  ok('Computing unlocks the print',await art('gm.paused=true;M.catchUp(40);return S.tech.computing'),1);
  const printAI = `
    S.tech.grinder=S.tech.press=1;delete S.tech.centrifuge;
    S.mat={ironbar:4,copperbar:4,wafer:6};S.bag={sci1:3,...D.costOf("centrifuge")};
    gm.st='base';S.core=S.power=20;S.setbar=1;S.air=S.bar=1;
    M.craft('aicomp');
    for(let i=0;i<300&&S.job;i++)M.sim(.05);
    if(S.out.aicomp!==1)throw Error('missing print');
    U.xfer('out','bag','aicomp',1);
  `;
  for(const [name,width,height,side] of [['desktop',1440,900,'right'],['phone',390,844,'left']]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await sleep(100);
    ok(name+' printed and installed',await art(`
      ${printAI}
      S.t=90;S.power=S.core=20;
      const installed=B.installAI('${side}');
      R.size();gm.camX=390-gm.VW/2;gm.camY=330-gm.VH*.65;U.hud();
      gm.paused=false;
      return [installed,B.aiSide(),B.startProject('centrifuge')];
    `),[true,side,true]);
    await sleep(1600);
    ok(name+' live advanced work',await art('return [gm.labWork,S.res.t<B.studyTime("centrifuge")]'),[2,true]);
    await shot(name);
    // Run the actual frame loop for each footprint, including a throttled Tier 2 study.
    const wide=await art('return S.labWide');
    for(const w of [20,30])for(const slot of ['left','right']){
      for(const state of ['idle','assisted','active','blackout']){
        const id=state==='idle'?null:state==='assisted'?'factory':w===20?'rtg2':'rtg';
        await art(`
          W.setBench(${w===30});S.aiSide='${slot}';S.res=null;
          S.core=S.power=${state==='blackout'?0:state==='assisted'?5:20};
          const id=${JSON.stringify(id)};
          if(id){
            for(const k of D.TECH[id][3])S.tech[k]=1;
            delete S.tech[id];S.bag=D.costOf(id);
            if(!B.startProject(id))throw Error(id);
          }
          S.zm=gm.zT=1;R.size();gm.camX=390-gm.VW/2;gm.camY=330-gm.VH*.65;
        `);
        await sleep(250);
        const label=[name,w,slot,state].join('-');
        ok(label,await art(`
          const v=B.benchView(),bay=v.bays[v.side];
          return [bay.x-v.r.x,bay.w,gm.labWork,v.boost,gm.lampsOff,gm.pace>0&&gm.pace<1];
        `),[slot==='left'?0:w-(w===30?8:6),w===30?8:6,state==='active'?2:state==='assisted'?1:0,
          state==='assisted',state==='blackout',state==='assisted']);
        await shot(label);
      }
    }
    await art(`W.setBench(${wide});S.aiSide='${side}';delete S.tech.centrifuge;delete S.tech.rtg;`);
    await art('S.core=S.power=0');
    await sleep(250);
    ok(name+' stalled',await art('return [gm.lampsOff,gm.labWork]'),[true,0]);
    await shot(name+'-blackout');
    await art('S.core=S.power=20');
    await sleep(250);
    ok(name+' resumed',await art('gm.paused=true;return gm.labWork'),2);
    const frozen=await art('return [S.res.t,gm.clock]');
    await sleep(150);
    ok(name+' paused',await art('return [S.res.t,gm.clock]'),frozen);
    await art('S.res=null;delete S.up.aicomp;S.out={};');
  }
  ok('progress, stall, mute, indoor distance, pause, away, hidden, completion',await art(`
    const {labFrame,resetLabSound}=await import('/js/lab-audio.js');
    resetLabSound();
    ${printAI}
    B.installAI('left');
    S.core=S.power=20;
    const ac=gm.AC;const nodes=[];
    for(const method of ['createOscillator','createBufferSource']){
      const make=ac[method].bind(ac);
      ac[method]=()=>{const n=make(),stop=n.stop.bind(n);nodes.push(n);n.stop=t=>{n.done=true;stop(t)};return n};
    }
    const count=()=>nodes.filter(n=>!n.done).length;
    gm.paused=gm.lampsOff=false;S.ma=false;S.sv=1;S.air=1;
    const gains=[],makeGain=ac.createGain.bind(ac);
    ac.createGain=()=>{const g=makeGain();gains.push(g);return g};
    const tick=()=>{const r=S.res,t=r?.t;if(!gm.paused)M.sim(.05);labFrame(r,t);return count()};
    tick();
    for(const id of ['bike','factory']){
      S.bag=D.costOf(id);
      if(!B.startProject(id))throw Error(id);
      S.core=S.power=5;tick();
      if(!B.benchView().boost||gm.labWork!==1||count()!==2||!(gm.pace>0&&gm.pace<1))throw Error('assisted low power '+id+' '+[gm.labWork,count(),gm.pace]);
      S.res=null;tick();
    }
    S.core=S.power=20;S.bag=D.costOf('centrifuge');
    const start=nodes.length;B.startProject('centrifuge');
    const list=[tick(),gm.labWork,nodes.length-start];
    S.core=S.power=0;tick();const left=S.res.t;
    list.push(tick(),gm.labWork,S.res.t===left);
    S.core=S.power=20;list.push(tick(),gm.labWork);
    for(const [o,k,v] of [[S,'ma',true],[S,'sv',0],[gm,'paused',true],[gm,'away',true]]){
      const old=o[k];o[k]=v;list.push(tick());o[k]=old;tick();
    }
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    list.push(tick());delete document.hidden;
    // All three points are on the same room floor network, 11, 55 and 115 from the bench.
    M.P.y=334;
    const edge=W.LAB.x+W.LAB.w;for(const x of [edge+11,edge+55,edge+115]){
      resetLabSound();M.P.x=x;const i=gains.length;
      list.push(W.indoors(x,M.P.y),tick(),gains[i]?.gain.value.toFixed(2)??null);
    }
    M.P.x=edge+11;tick();
    for(let i=0;i<900&&S.res.t>.05;i++){S.setbar=1;S.air=S.bar=1;if(S.power<10)S.power=S.core=20;tick()}
    const before=nodes.length;
    tick();tick();list.push(S.tech.centrifuge,count(),nodes.length-before);
    resetLabSound();S.bag={sci1:3};if(!B.startProject('bike'))throw Error('offline start');
    const offline=nodes.length;
    M.catchUp(60);labFrame();list.push(S.tech.bike,S.res,nodes.length-offline);
    resetLabSound();gm.paused=true;return list;
  `),[2,2,3,0,0,true,2,2,0,0,0,0,0,true,2,'0.90',true,2,'0.50',true,0,null,1,0,1,1,null,0]);
  ok('no script errors', errors, []);
} catch (e) { failed++; console.log('FAIL', e.message, errors); await shot('failure'); }
finally { ws.close(); browser.kill(); server.close(); await sleep(300); rmSync(profile, { recursive: true, force: true, maxRetries: 5 }); }
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
