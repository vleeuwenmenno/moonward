// Missions, new Field Guide pages and the small menu of a machine: they inform without standing in the way.
// node tests/guide.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { at, cdp, click, crash, errors, ev, finish, load, mouse, ok, shot, sleep } = await start();
const shift = sel => click(sel, { modifiers: 8 });
const right = sel => click(sel, { button: 'right', buttons: 2 });
const drag = async (a, b) => { const p = await at(a), q = await at(b); await mouse('mousePressed', p); await mouse('mouseMoved', { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }); await mouse('mouseMoved', q); await mouse('mouseReleased', q); await sleep(60); };
const inBox = (b, name) => `[data-box="${b}"] .it[aria-label^="${name}"]`;
const some = o => `Object.fromEntries(Object.entries(${o}).filter(e=>e[1]))`;

// a base of three rooms with the player inside; b = the backpack
const base = `const W=await import('/js/world.js');S.landed=S.stepped=S.blasted=1;S.map=7;for(const k in W.ITEMS)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0});S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=1;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.bag={};S.inv=[];S.sh={mat:{},out:{},job:null,fin:{},fout:{},prog:{}};S.t=60;S.power=20;S.air=1;S.bar=1;S.mi=99;S.gh=1;S.drives={};S.nextDrive=1;gm.hand=null;gm.started=true;document.querySelector('#modal').style.display='none';W.genWorld();W.relayout();gm.arr=false;gm.NEW=null;M.P.in=null;gm.st='base';M.P.x=444;M.P.y=334;M.P.path=[];M.P.queue=[];M.P.cur=null;M.P.suit=0;U.panel(null);`;
const farm = `${base}S.les={};S.did={walk:1,ship:1,pod:1,craft:1};S.gh=0;S.mi=8;delete S.gx;W.relayout();run(.1);U.hud();`;
const things = farm + `gm.S.objs.push({id:1,k:'solar',x:404,y:240,w:25,h:14,e:0,dust:.9},{id:2,k:'bat',x:440,y:240,w:14,h:16,e:26,dust:0});S.nid=9;S.wires=[['g1','base'],['g2','base']];W.relayout();S.power=26;U.hud();`;
const box = sel => ev(`const e=document.querySelector('${sel}'),r=e.getBoundingClientRect();return getComputedStyle(e).display==='none'?null:[Math.round(r.width),Math.round(r.height)]`);
const text = sel => ev(`return document.querySelector('${sel}').textContent.replace(/\\s+/g,' ').trim()`);

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(farm + `S.mi=0;S.stepped=0;S.did={};U.hud()`);
  // the missions must be possible without any research, up to the first project
  const early = ['cable', 'solar', 'bat', 'room', 'door', 'wtank', 'o2gen', 'pipe', 'melt', 'beds', 'furnace', 'lab', 'sci1'];
  ok('everything the missions ask for before research can be printed', await ev(`S.tech={};return ${JSON.stringify(early)}.filter(id=>!D.known(id))`), []);
  ok('one garden bed without research, more with it, and a lost one can be made again', await ev(`const K=()=>D.known('beds'),off={...S.off},bag=S.bag,r=[];
    S.bag={bed:1};r.push(K());S.bag={};delete S.off.p0;r.push(K());S.tech={beds:1};r.push(K());S.tech={};S.off.p0=1;r.push(K());S.off=off;S.bag=bag;return r`), [false, false, true, true]);
  ok('a new player sees what to do', (await text('#guide')).includes('to open the hatch'));
  await ev(farm + `S.tech={};S.up.printer=1;delete S.off.print;for(let i=0;i<4;i++)S.off['p'+i]=1;S.up.beds=0;S.pos.print=[392,316];Object.assign(M.P,{x:408,y:339,in:null,queue:[],cur:null,path:[]});S.mat={ironbar:4};S.out={};S.bag={};S.job=null;S.mi=(await import('/js/guide.js')).MI.findIndex(m=>m[1]==='Plant lettuce');W.applyPos();W.relayout();gm.st='base';gm.selR='beds';S.gx=1;U.panel('craft');U.hud()`);
  ok('the lettuce mission points at the garden bed in the printer', await ev(`return document.querySelector('.hint')?.dataset.craft`), 'beds'); await shot('first-bed');
  await click('#craft [data-craft="beds"]');
  ok('and the bed can be printed, placed and planted', await ev(`for(let i=0;i<9;i++){S.power=20;M.sim(1);}const a=[S.out.bed,S.mat.ironbar];S.out={};S.bag={bed:1};U.panel(null);I.placeFurn('bed');a.push(!!gm.arr,S.off.p0||0,M.plantAt(0,'lettuce'),S.plots[0].c);U.hud();a.push(S.mi>0&&document.querySelector('#guide').textContent.includes('Water it'));gm.arr=false;return a`), [1, 2, true, 0, true, 'lettuce', true]);
  await ev(farm); await shot('guide-line');
  ok('later a mission is one line', [await text('#guide'), (await box('#guide'))[1] < 50], ['Smelt themPower 2/7▾', true]);
  await ev(things); ok('dusty panels get no message', await text('#goal'), '');
  ok('nor do low power, thirst and bad air', await ev(`S.power=0;S.air=.1;gm.lampsOff=true;U.hud();return document.querySelector('#goal').textContent`), '');
  await ev(farm); await click('#guide button');
  ok('pressing it shows the text, also at the next mission', await ev(`const e=document.querySelector('#guide'),a=e.textContent.includes('Smelt 3 iron ore');S.mi=9;U.hud();return [a,e.textContent.includes('Print Cable'),S.gx]`), [true, true, 1]);
  await shot('guide-open');
  await click('#guide .gmin'); ok('and the minus makes it small again', (await box('#guide'))[1] < 50);
  await ev(things); ok('new pages are only a number on the Field Guide button', await ev(`const G=await import('/js/guide.js'),n=G.newLessons().length;return [n>1,document.querySelector('#bhelp i').textContent===String(n),document.querySelector('#guide').textContent.includes('Got it')]`), [true, true, false]);
  await click('#bhelp'); await shot('guide-new');
  ok('the Field Guide starts with them', await ev(`return [...document.querySelectorAll('#helplist h3')][0].textContent`), 'New');
  await click('[data-x="fg:read"]');
  await click('#bhelp');
  ok('after that they are read', await ev(`const G=await import('/js/guide.js');return [G.newLessons().length,!!document.querySelector('#bhelp i'),S.les.dust]`), [0, false, 1]);
  ok('and stay in the Field Guide', await ev(`U.panel('help');const r=[[...document.querySelectorAll('#helplist h3')][0].textContent!=='New',document.querySelector('#helpinfo').textContent.includes('Dusty panels')];U.panel(null);return r`), [true, true]);
  ok('a mission lies under a window', await ev(`U.panel('inv');const a=+getComputedStyle(document.querySelector('#guide')).zIndex<+getComputedStyle(document.querySelector('#inv')).zIndex;U.panel(null);return a`));

  // the menu of a machine
  await ev(things + `U.openMenu('g2')`); await sleep(50); await shot('menu-battery');
  ok('battery: its charge beside its name, and no line for the usual cable', await ev(`return [/^Battery\\d+\\/60 kWh$/.test(document.querySelector('#cstat header').textContent),[...document.querySelectorAll('#cstat div:not(.wide)')].map(e=>e.firstChild.textContent)]`), [true, ['Charge', 'Charging keeps', 'Whole base']]);
  const [w, h] = await box('#ctx'); console.log('     battery menu', w, 'x', h); ok('it is small', w <= 230 && h <= 150);
  await ev(`U.openMenu('g1')`); await sleep(50); await shot('menu-solar'); ok('a dusty panel says so there', (await text('#cstat')).includes('Lost to dust'));
  await ev(things + `S.wires=[];W.relayout();U.openMenu('g2')`); ok('a battery without a cable says so', (await text('#cstat')).includes('Not connected')); await ev(`U.hideCtx()`);

  // phone
  await cdp('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: true }); await sleep(200);
  await ev(farm + `gm.touchy=true;U.hud()`); await shot('guide-phone');
  ok('phone: a mission is one line', (await box('#guide'))[1] < 50);
  await ev(`U.panel('inv')`); ok('phone: it goes away while a window is open', await box('#guide'), null); await ev(`U.panel(null)`);
  await ev(things + `U.openMenu('g2')`); await sleep(50); await shot('menu-phone');
  ok('phone: menu buttons are big enough', await ev(`return [...document.querySelectorAll('#ctx button')].every(b=>{const r=b.getBoundingClientRect(),h=b.matches('.meter')?parseFloat(getComputedStyle(b,':after').height):r.height;return h>=44&&r.width>=44})`));
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
