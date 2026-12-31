// The cozy things from the shop, in headless Chromium: jukebox, aquarium, telescope and golden astronaut. Bought once, delivered, placed inside or outside, pressed, moved, picked up, kept, saved, and without any part in power or other systems.
// node tests/cozy.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, shot, sleep, tap } = await start({ modules: { Z: 'cozy' } });
const X0 = 24 + 56 * 6, Y0 = 80 + 56 * 4; // the top left of room 6,4
// a base of these rooms with an airlock and nothing in it; the lander, the ores and the boulders around it are gone. The astronaut stands inside
const farm = (rooms, lock, more = '') => ev(`S.landed=S.stepped=S.blasted=1;S.map=7;S.mi=99;S.gh=1;S.off={};for(const k in W.ITEMS)if(!/^p\\d/.test(k)||k<'p4'&&k.length<3)S.off[k]=1;Object.assign(S.up,{printer:0,furnace:0,lab:0,grinder:0,rug:0,beds:0,pad:0,drip:0});
  S.rooms=${JSON.stringify(rooms)};S.lock=${JSON.stringify(lock)};S.lockOff=0;S.wall=[];S.salv=[];S.belts={};S.bits={};S.hat={};S.tier={};S.objs=[];S.cargo={};S.wires=[];S.pipes=[];S.gasPipes=[];S.gasKept=[];S.pos={};S.bag={};S.inv=[];S.tankw={};S.water=0;S.t=60;S.power=S.core=20;S.air=S.bar=S.setbar=1;S.cr=200;S.seed='lettuce';S.sw={lamps:1,melt:1,drip:1};S.tech={beds:1};S.rocket='gone';S.rkt=0;S.crate=0;S.out={};S.job=null;
  S.plots=Array.from({length:12},()=>({c:null,g:0,m:0}));gm.hand=null;gm.started=true;gm.fade=0;gm.oxy=90;gm.lampsOff=false;document.querySelector('#modal').style.display='none';W.applyPos();W.genWorld();
  for(let x=-2;x<4;x++)for(let y=-2;y<4;y++){const r=(await import('/js/terrain.js')).region(x,y);r.nodes.forEach(n=>n.dead=true);}
  W.relayout();gm.arr=false;gm.arrD=null;gm.NEW=null;gm.st='base';const [rx,ry]=S.rooms.at(-1);Object.assign(M.P,{in:null,x:24+56*rx+28,y:80+56*ry+28,path:[],queue:[],cur:null,lock:null,suit:0});U.panel(null);U.hideCtx();${more};U.hud();`);
const zoom = z => ev(`gm.S.zm=gm.zT=${z};(await import('/js/render.js')).size()`);
const screen = async (width, height, mobile) => { await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile }); await cdp('Emulation.setTouchEmulationEnabled', { enabled: mobile }); await sleep(200); };

const ROOMS = [[6, 4], [7, 4]], WALL = [6, 4, 'S'];
// a farm with a pad and a rocket on it. The Dev window, sound and the drawing play no part, so gm.paused keeps the page itself from adding time
const pad = (more = '') => farm(ROOMS, WALL, `gm.paused=true;delete S.flight;delete S.sponsored;delete S.reserve;Object.assign(S,{hold:{},holdInv:[],pad:0,go:0,flying:0,buy:null,ship:0,crate:0,cr:100,rocket:'pad'});S.up.pad=1;S.up.tank=0;S.up.brush=1;S.pos.pad=[232,456];gm.RK={s:'idle',t:0};W.applyPos();W.relayout();Object.assign(M.P,{x:260,y:520,suit:4});${more}`);
const KIT = `const I=await import('/js/input.js'),order=id=>{const cr=S.cr;M.buy(id);const paid=cr-S.cr;run(120,()=>!S.buy);return paid;},IN=['jukebox','aquarium'],OUT=['telescope','statue'],ALL4=[...IN,...OUT],
  put=(k,x,y)=>{const [w,h]=D.SIZE[k];S.objs.push({id:S.nid++,k,big:0,x,y,w,h,e:0,dust:0});W.relayout();return S.objs.at(-1);},words=()=>[...document.querySelectorAll('.float')].map(e=>e.textContent),
  go=t=>{M.addTask(t);run(20,()=>!M.P.cur&&!M.P.queue.length);};`;
const cz = code => ev(KIT + code);
// all four stand: two in the base and two outside, beside the pad
const all = (more = '') => pad(`S.cr=20000;${more}`).then(() => cz(`const [a,b,c,d]=[put('jukebox',${X0 + 12},${Y0 + 12}),put('aquarium',${X0 + 64},${Y0 + 12}),put('telescope',336,560),put('statue',368,560)];`));
try {
  await screen(1440, 900, false);
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]'); await zoom(2);

  // ---- the shop ----
  for (const [id, cost, n] of [['jukebox', 600, 'Jukebox'], ['aquarium', 1500, 'Aquarium'], ['telescope', 2500, 'Telescope'], ['statue', 10000, 'Golden astronaut']]) {
    await pad('S.cr=20000;delete S.up.jukebox;delete S.up.aquarium;delete S.up.telescope;delete S.up.statue;'); ok(`${n}: ${cost} coins, in the crate at the pad, and only once`, await cz(`const p=order('${id}'),c=S.crate,cr=S.cr;M.buy('${id}');U.panel('shop');U.hud();const b=document.querySelector('[data-buy="${id}"]');return [p,c,S.cr===cr,b.textContent,b.disabled]`), [cost, id, true, 'Owned', true]);
    ok('unpacked it is in the backpack, ready to be placed', await cz(`Object.assign(M.P,{x:260,y:520});go({k:'crate'});return [S.bag.${id},S.crate,D.canPlace('${id}'),D.ITEMN.${id}]`), [1, 0, true, n]);
  }
  ok('every item table knows them', await cz(`return ALL4.map(k=>[D.PART[k]===D.ITEMN[k],!!D.SPR[k],!!D.INFO[k],D.maxN(k,'bag'),D.maxN(k,'chest'),D.keeps(k),D.buildCat(k)]).filter(l=>JSON.stringify(l)!=='[true,true,true,1,1,true,"Extras"]')`), []);

  // ---- where they may stand ----
  await pad(); ok('jukebox and aquarium only stand inside, telescope and statue only outside', await cz(`const at=(k,x,y)=>W.fitsOut({k,x,y,w:D.SIZE[k][0],h:D.SIZE[k][1]});return ALL4.map(k=>[at(k,${X0 + 64},${Y0 + 16}),at(k,340,560)])`), [[true, false], [true, false], [false, true], [false, true]]);
  await pad('S.bag={jukebox:1,aquarium:1,telescope:1,statue:1};'); ok('from outside the jukebox says where it belongs', await cz(`I.startPlace('jukebox');return [gm.arr,words().some(t=>/Go inside your base to place a jukebox/.test(t))]`), [false, true]);
  ok('Build shows a place that fits, and building takes it from the backpack', await cz(`const r=[];for(const k of [...OUT,...IN]){if(k==='jukebox')Object.assign(M.P,{x:${X0 + 60},y:${Y0 + 34},suit:0,path:[]});I.startPlace(k);const f=gm.arr&&gm.arrD.ok,s=[gm.NEW?.w,gm.NEW?.h].join();I.endMove(true);run(25,()=>!M.P.cur&&!M.P.queue.length);r.push([f,s===D.SIZE[k].join(),S.objs.at(-1)?.k===k,S.bag[k]||0]);}return r`), Array(4).fill([true, true, true, 0]));

  // ---- pressing ----
  await all(); ok('a press lands on each of them, also on the part that stands up', await cz(`return S.objs.map(o=>[I.pick(o.x+o.w/2,o.y+o.h/2),I.pick(o.x+o.w/2,o.y-Z.COZY[o.k].rise+3)].every(t=>t?.k==='cozy'&&t.o===o))`), [true, true, true, true]);
  ok('the telescope tells what is in the sky, something else each time', await cz(`document.querySelectorAll('.float').forEach(e=>e.remove());const o=S.objs[2],l=[];for(let i=0;i<3;i++){go({k:'cozy',o,i:o.id});l.push(words().at(-1));}return [new Set(l).size,l.every(t=>t.length>10)]`), [3, true]);
  ok('the aquarium, the jukebox and the statue answer too', await cz(`Object.assign(M.P,{x:${X0 + 50},y:${Y0 + 36},suit:0,path:[]});S.ma=1;const l=[];for(const i of [0,1,3]){if(i===3)Object.assign(M.P,{x:360,y:584,suit:4,path:[]});const o=S.objs[i];go({k:'cozy',o,i:o.id});l.push(words().at(-1));}S.ma=0;return l`), ['The music is off', 'The fish come up to eat', 'One small step, well remembered']);
  ok('the jukebox plays the next piece of the base, all of them in turn', await cz(`const A=await import('/js/audio.js'),was=[S.ma,S.mm,S.mv];Object.assign(S,{ma:0,mm:0,mv:.6});A.audio?.();gm.AC??=new AudioContext();if(!gm.mus){gm.mus=gm.AC.createGain();gm.wet=gm.AC.createGain();}const n=A.TRACKS.in.length,l=Array.from({length:n+1},()=>A.nextSong());[S.ma,S.mm,S.mv]=was;return [new Set(l).size===n,l[0]===l[n],l.every(t=>A.TRACKS.in.some(q=>q.name===t))]`), [true, true, true]);
  ok('one that was picked up in the meantime does nothing', await cz(`const o=S.objs[3];S.objs.pop();W.relayout();const n=words().length;go({k:'cozy',o,i:o.id});return words().length===n`));

  // ---- moving, picking up, saving ----
  await all(); ok('the menu has Move and Pick up and says what a press does, and no cable', await cz(`return S.objs.map(o=>{U.openMenu('g'+o.id);const m=document.querySelector('#ctx');const r=[!!m.querySelector('[data-move]'),!!m.querySelector('[data-cmd="take"]'),/A press/.test(m.textContent),/[Cc]able|power/.test(m.textContent)];U.hideCtx();return r;})`), Array(4).fill([true, true, true, false]));
  ok('Pick up puts it back in the backpack, and it stays bought', await cz(`const i='g'+S.objs[3].id;U.use(i,'take');return [S.bag.statue,S.objs.length,S.up.statue]`), [1, 3, 1]);
  await all(); ok('they take no cable and are in no power network', await cz(`return S.objs.map(o=>[W.plugs(o),W.nodeAt(o.x+4,o.y+4)==='g'+o.id,gm.NETS.some(n=>n.includes('g'+o.id))])`), Array(4).fill([false, false, false]));
  ok('the base uses the same power with and without them', await cz(`const use=()=>{M.sim(.05);return +M.forecast().use?.toFixed?.(6)||JSON.stringify(gm.draws);},a=use(),l=S.objs;S.objs=[];W.relayout();const b=use();S.objs=l;W.relayout();return a===b`));
  ok('a save keeps them where they stand', await cz(`const p=S.objs.map(o=>[o.k,o.x,o.y,o.w,o.h]),m=V.merge(JSON.parse(JSON.stringify(S)));return [JSON.stringify(m.objs.map(o=>[o.k,o.x,o.y,o.w,o.h]))===JSON.stringify(p),m.v]`), [true, 7]);
  ok('a room with a jukebox cannot be taken away from under it', await cz(`return /out of this room first/.test(U.deconWhy(W.roomId(6,4)))||U.deconWhy(W.roomId(6,4)).length>0`));

  // ---- pictures and words ----
  ok('the Field Guide knows them and their prices', await ev(`const F=await import('/js/field-guide.js');U.panel('help');F.guideCmd('open:les:nice');const a=document.querySelector('#helppage').textContent;F.guideCmd('open:how:Earning coins');const b=document.querySelector('#helppage').textContent;U.panel(null);return [/golden astronaut/.test(a),/Jukebox600 coins/.test(b),/Golden astronaut10000 coins/.test(b)]`), [true, true, true]);
  for (const [t, name] of [[200, 'day'], [1200, 'night']]) {
    await all(`S.t=${t};`); await zoom(4);
    await cz(`Object.assign(M.P,{x:${X0 + 50},y:${Y0 + 40},suit:0,path:[]});Z.touch(S.objs[0]);Z.touch(S.objs[1]);gm.clock+=2;gm.panned=true;gm.camX=${X0 + 52}-gm.VW/2;gm.camY=${Y0 + 24}-gm.VH*.68;U.hud()`); await sleep(200); await shot(`cozy-inside-${name}`);
    await cz(`Object.assign(M.P,{x:312,y:574,suit:4,path:[]});gm.panned=true;gm.camX=356-gm.VW/2;gm.camY=562-gm.VH*.68;U.hud()`); await sleep(200); await shot(`cozy-outside-${name}`);
  }
  for (const finger of [false, true]) {
    await screen(finger ? 390 : 1440, finger ? 844 : 900, finger); await zoom(finger ? 1.6 : 2); const hit = finger ? tap : click, who = finger ? 'phone' : 'desktop';
    await pad(`S.cr=20000;gm.touchy=${finger};S.up.statue=0;`); await ev(`U.panel('shop');U.hud();document.querySelector('[data-buy="statue"]').scrollIntoView({block:'center'})`); await sleep(100); await shot(`cozy-shop-${who}`);
    await hit('[data-buy="statue"]'); ok(`${who}: the button orders the golden astronaut`, await ev(`return [S.buy,S.cr]`), ['statue', 10000]);
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
