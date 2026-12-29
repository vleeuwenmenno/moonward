// Running out of suit air in headless Chromium: the slow fade, being saved in time, and passing out.
// node tests/air.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, mouse, ok, shot, sleep } = await start();
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  // an empty 3-room base; the shelter is on the left
  const base = more => ev(`const W=await import('/js/world.js'),B=await import('/js/belts.js');U.panel(null);gm.arr=false;gm.NEW=null;gm.wire=null;gm.lay=null;U.hideCtx();Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:24+56*7,y:80+56*4+30});
    for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.cargo={};S.wires=[];S.pipes=[];S.fin={};S.fout={};S.ice=0;S.t=60;S.power=20;S.bag={};S.tech.hatch=S.tech.miner=1;
    S.objs=[{id:900,k:'shelter',x:180,y:300,w:44,h:20,e:0,dust:0}];S.nid=1000;for(const x of [0,1])for(const y of [0,1])(await import('/js/terrain.js')).region(x,y).nodes.forEach(n=>{if(n.y>280&&n.y<440&&n.x>280&&n.x<560)n.dead=true;});
    const obj=(id,k,x,y,o={})=>{const [w,h]=D.SIZE[k],b={id,k,x,y,w,h,e:0,dust:0,...o};S.objs.push(b);return b;},belt=(l,d)=>l.forEach(k=>S.belts[k]=d),hat=(k,t,d)=>{S.belts[k]=d;S.hat[k]={t,c:0};},sim=s=>{for(let i=0;i<s*20;i++){S.power=20;M.sim(.05);}};
    ${more}`);
  // a base with an airlock; the astronaut stands outside, west of it
  const out = `delete S.off.cot;S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.cr=200;S.up.pad=0;gm.fade=0;gm.warned=0;gm.started=true;document.querySelector('#modal').style.display='none';W.relayout();Object.assign(M.P,{x:260,y:380,suit:4});`;
  const secs = `let t=0;const till=(stop,max=60)=>{t=0;while(!stop()&&t<max){M.update(.05);t+=.05;}return Math.round(t*10)/10;};`;
  const up = () => ev(`document.querySelector('#modal').style.display='none';gm.started=true;`);

  ok('an empty suit does not end it at once', await base(out + `gm.oxy=.1;S.bag={iron:3};run(4);return [gm.started,gm.oxy,S.bag.iron,gm.fade>3&&gm.fade<5]`), [true, 0, 3, true]);
  ok('the hint says what to do', await ev(`return document.querySelector('#goal').textContent.startsWith('No air!')`));
  ok('you can still walk', await base(out + `gm.oxy=.1;const x=M.P.x;M.addTask({k:'go',x:200,y:400});run(3);return M.P.x<x-20`));
  ok('after 8 seconds you pass out and pay for it', await base(out + secs + `gm.oxy=.1;S.bag={iron:3,ipick:1};const s=till(()=>!gm.started);return [s>=8&&s<=8.4,S.cr,S.bag.iron||0,gm.oxy>0]`), [true, 180, 0, true]);
  await sleep(150); await shot('air-passed-out'); await up();
  ok('waking up: the view clears', await ev(secs + `const a=gm.fade;till(()=>!gm.fade,5);return [a>7,gm.fade,t<=2]`), [true, 0, true]);
  ok('reaching the airlock in time saves you', await base(out + secs + `gm.oxy=.1;S.bag={iron:3};till(()=>gm.fade>4);const c=W.inCell();M.P.x=gm.LK.ex+gm.LK.dx*36;M.P.y=gm.LK.ey;M.addTask({k:'go',x:c[0],y:c[1]});till(()=>!gm.fade&&W.inRoom(M.P.x,M.P.y),30);return [gm.started,gm.fade,S.bag.iron,S.cr,gm.oxy>5]`), [true, 0, 3, 200, true]);
  ok('so does the shelter', await base(out + secs + `gm.oxy=.1;Object.assign(M.P,{x:205,y:332});till(()=>gm.fade>5);M.addTask({k:'ent',i:'pod'});till(()=>M.P.in&&!gm.fade,15);return [M.P.in,gm.started,S.cr]`), ['pod', true, 200]);
  ok('leaving too soon does not give a new 8 seconds', await base(out + secs + `gm.oxy=.1;till(()=>gm.fade>6);M.P.in='pod';run(.2);M.P.in=null;const f=gm.fade,o=gm.oxy;return [f>4,o>0&&o<10]`), [true, true]);
  ok('a base without air counts too', await base(out + secs + `S.air=S.bar=0;const c=W.inCell();Object.assign(M.P,{x:c[0],y:c[1]});gm.oxy=.1;const s=till(()=>!gm.started);return s>=8&&s<=8.4`)); await up();
  ok('reloading halfway changes nothing', await base(out + secs + `gm.oxy=.1;till(()=>gm.fade>5);const was=gm.fade;V.markPlace();gm.fade=0;gm.oxy=90;V.restorePlace();return [gm.oxy,Math.abs(gm.fade-was)<.1]`), [0, true]);
  ok('the picture gets darker step by step', await base(out + `const R=await import('/js/render.js'),c=document.querySelector('#c'),lum=()=>{R.draw();const d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=0;i<d.length;i+=404)n+=d[i]+d[i+1]+d[i+2];return n/(d.length/404)/3;};S.t=60;gm.oxy=0;const l=[0,2,4,6,7.9].map(f=>{gm.fade=f;return lum();});gm.fade=0;return [l.every((v,i)=>!i||v<l[i-1]),l[1]/l[0]>.6,l[4]/l[0]<.25]`), [true, true, true]);
  for (const f of [2, 4, 6, 7.5]) { await base(out + `gm.camX=M.P.x-gm.VW/2;gm.camY=M.P.y-gm.VH/2;gm.oxy=0;gm.fade=${f};gm.paused=true;U.hud()`); await sleep(120); await shot('air-fade-' + f); }
  await ev(`gm.paused=false;gm.fade=0;gm.oxy=90`);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
