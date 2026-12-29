// Nonstop printing in headless Chromium with a disposable local save.
// node tests/printing.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, ok, shot, sleep, tap } = await start();

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  const base = code => ev(`U.panel(null);gm.arr=false;gm.st='base';gm.xmId=null;gm.selR='cable';gm.cut=false;gm.B.cut=false;gm.lampsOff=false;
    Object.assign(M.P,{queue:[],cur:null,path:[],lock:null,in:null,x:408,y:339});
    S.rooms=[[6,4],[7,4],[8,4]];S.pos.print=[392,316];S.up.printer=1;delete S.off.print;S.lockOff=1;S.cargo={};S.bag={};S.wires=[];S.tech={factory:1,autop:1};
    const sh=S.sh,h={id:900,k:'shelter',x:180,y:300,w:44,h:20,e:20,dust:0},x={id:2,k:'xprinter',x:432,y:320,w:20,h:14,recipe:'cable',inv:{},out:{}};
    S.objs=[h,x];for(const s of [S,sh])Object.assign(s,{job:null,loop:null,mat:{},out:{}});
    W.applyPos();W.relayout();S.power=20;h.e=20;
    const ticks=n=>{for(let i=0;i<n;i++){S.power=h.e=20;M.sim(1);}};
    ${code}`);
  ok('research and pack cost', await base(`return [D.TECH.autop.slice(0,4),D.costOf('autop')]`), [['Industry', 2, 6, ['factory']], { sci1: 6, sci2: 6 }]);
  ok('a save without loops starts idle', await base(`delete S.loop;delete sh.loop;const m=V.merge(JSON.parse(JSON.stringify(S)));return !m.loop&&!m.sh.loop&&!m.objs[1].loop`));
  ok('no research, no toggle or automatic payment', await base(`delete S.tech.autop;S.mat.ironbar=2;S.loop='cable';ticks(1);U.panel('craft');U.hud();return [!!document.querySelector('#cdet .loop'),S.job,S.mat]`), [false, null, { ironbar: 2 }]);
  ok('one-off and locked recipes refused', await base(`S.mat={ironbar:8,wafer:6};gm.selR='lab';U.panel('craft');U.doX('ploop');U.hud();const a=[!!document.querySelector('#cdet .loop'),S.loop];for(const id of ['lab','belt','bogus']){S.loop=id;ticks(2);}return [...a,S.job,S.mat]`), [false, null, null, { ironbar: 8, wafer: 6 }]);
  ok('three independent loops pay exactly twice, then wait', await base(`gm.st='pod';S.loop='room';S.mat={ironbar:10,wafer:4};sh.loop='pipe';sh.mat.ironbar=2;x.loop='cable';x.inv.ironbar=2;ticks(20);
    return [S.out,sh.out,x.out,S.mat,sh.mat,x.inv,S.job,sh.job,x.job,gm.wants.print,gm.B.use]`),
    [{ room: 2 }, { pipe: 8 }, { cable: 8 }, { ironbar: 0, wafer: 0 }, { ironbar: 0 }, {}, null, null, null, 0, 0]);
  ok('shared power includes a shelter start', await base(`h.x=300;S.wires=[['base','g900']];W.relayout();sh.loop='cable';sh.mat.ironbar=2;S.power=0;M.sim(1);const a=[gm.podNet,sh.job,sh.mat.ironbar];ticks(1);return [...a,gm.wants.print,sh.job.t,sh.mat.ironbar]`), [null, null, 2, 1.2, 7, 1]);
  ok('missing materials, delivery and last four spaces', await base(`S.loop='cable';S.out.cable=509;ticks(2);S.mat.ironbar=2;ticks(8);const a=[S.job,S.mat.ironbar,gm.wants.print];S.out.cable--;ticks(12);return [...a,S.out,S.mat.ironbar,S.job,gm.wants.print]`), [null, 2, 0, { cable: 512 }, 1, null, 0]);
  ok('paid print waits at full output without another charge', await base(`x.loop='cable';x.inv.ironbar=2;ticks(1);x.out.iron=512;ticks(10);const a=[x.job.t,x.inv.ironbar,gm.wants.print];x.out={};ticks(1);return [...a,x.job,x.out,x.inv.ironbar]`), [0, 1, 0, null, { cable: 4 }, 1]);
  ok('blackout, isolated shelter, low power, pause and resume', await base(`S.loop=sh.loop='cable';S.mat.ironbar=sh.mat.ironbar=2;S.power=0;M.sim(1);const a=[S.job,S.mat.ironbar,sh.job.t];S.power=4;M.sim(1);const t=S.job.t;S.power=0;M.sim(1);a.push(t>7&&t<8,t===S.job.t,S.mat.ironbar);ticks(8);return [...a,S.out]`), [null, 2, 7, true, true, 1, { cable: 4 }]);
  ok('isolated shelter waits for power and restarts', await base(`sh.loop='cable';sh.mat.ironbar=1;h.e=0;M.sim(1);const a=[sh.job,sh.mat.ironbar];h.e=20;M.sim(1);return [...a,sh.job.t,sh.mat.ironbar]`), [null, 1, 7, 0]);
  ok('manual batch keeps its recipe and cancel refunds only remaining work', await base(`S.mat.ironbar=4;M.craft('cable',3);S.loop='pipe';ticks(9);U.doX('pstop');ticks(2);return [S.job,S.loop,S.mat,S.out]`), [null, null, { ironbar: 3 }, { cable: 4 }]);
  ok('catch-up pays once per print without a notification or save', await base(`S.loop='cable';S.mat.ironbar=3;const count=()=>document.querySelectorAll('.float').length,n=count(),last=S.last;M.catchUp(9);S.power=20;M.catchUp(7);return [S.out,S.mat.ironbar,S.job,count()===n,S.last===last]`), [{ cable: 8 }, 1, null, true, true]);

  const loop = '#craft [data-x="ploop"]', extra = '#machine [data-x="ploop"]';
  await base(`gm.selR='room';S.mat={ironbar:3,wafer:2};U.panel('craft')`); await click(loop);
  ok('click shows missing amount', await ev(`return [S.loop,document.querySelector('#cdet').textContent.includes('Waiting for 2 iron plates')]`), ['room', true]);
  await shot('desktop-printing');
  await click('[data-x="pick:cable"]');
  ok('browsing keeps original recipe visible and running', await ev(`S.mat.ironbar=5;M.sim(1);U.hud();return [gm.selR,S.loop,S.job.id,document.querySelector('#cdet .loop').textContent.includes('Base room')]`), ['cable', 'room', 'room', true]);
  await click('#craft [data-x="pstop"]');
  ok('cancel clears loop and refunds once', await ev(`U.doX('pstop');M.sim(1);return [S.loop,S.job,S.mat]`), [null, null, { ironbar: 5, wafer: 2 }]);
  await base(`x.inv.ironbar=3;gm.xmId=2;U.panel('machine')`); await click(extra);
  ok('extra printer keeps belt recipe while running', await ev(`M.sim(1);U.hud();return [S.objs[1].loop,document.querySelector('#xrec').disabled]`), ['cable', true]);
  await click(extra);
  ok('switching off finishes the paid job only', await ev(`const x=S.objs[1];for(let i=0;i<10;i++){S.power=20;M.sim(1);}return [x.loop,x.job,x.out,x.inv]`), [null, null, { cable: 4 }, { ironbar: 2 }]);
  await base(`S.loop=sh.loop=x.loop='cable';S.mat.ironbar=sh.mat.ironbar=x.inv.ironbar=3;ticks(1);V.save()`);
  await load(); await click('[data-m="play:1"]');
  ok('browser reload preserves all loops and partial payments', await ev(`return [S,S.sh,S.objs.find(o=>o.id===2)].map(s=>[s.loop,s.job.id,s.job.t<=7,(s.mat||s.inv).ironbar])`), Array(3).fill(['cable', 'cable', true, 2]));
  await ev(`document.querySelector('#modal').style.display='none';gm.started=true`);
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await base(`gm.st='pod';M.P.in='pod';M.P.x=202;M.P.y=320;sh.mat.ironbar=4;sh.out.cable=512;U.panel('craft')`); await tap(loop);
  ok('phone tap and full output message', await ev(`return [S.sh.loop,S.sh.mat.ironbar,document.querySelector('#cdet').textContent.includes('Finished prints are full')]`), ['cable', 4, true]);
  await at(loop); await shot('phone-printing');
  ok('no duplicate print button while waiting', await ev(`return !document.querySelector('#cdet [data-craft]')`));
  ok('phone control fits', await ev(`const r=document.querySelector('#cdet .loop').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth&&r.height>=44&&r.bottom<=innerHeight`));
  await tap(loop); ok('phone tap turns off', await ev(`return S.sh.loop`), null);
  await base(`gm.xmId=2;x.inv.ironbar=4;U.panel('machine')`); await tap(extra); await sleep(250);
  ok('phone extra printer starts', await ev(`return S.objs[1].job?.id`), 'cable'); await shot('phone-extra');
  await tap('#machine [data-x="pstop"]');
  ok('extra printer cancel and refund', await ev(`const x=S.objs[1];return [x.loop,x.job,x.inv]`), [null, null, { ironbar: 4 }]);
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
