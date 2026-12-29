// The painted land of the map: made once, kept, and only drawn again while zooming and panning (js/land.js).
// node tests/map-land.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, shot } = await start({ modules: { A: 'map', G: 'terrain' } });

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]'); await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false;S.map=1001;M.resetActors()`);

  // three rooms and a disc of visited land around them
  const farm = r => `document.querySelector('#modal').style.display='none';gm.started=true;gm.intro=0;gm.still=true;S.rooms=[[6,4],[7,4],[8,4]];S.lockOff=0;S.lock=[6,4,'W'];S.air=S.bar=1;S.rocket='gone';S.seen={};W.rebuild();M.P.in=null;M.P.x=330;M.P.y=460;W.unstick(M.P);gm.oxy=180;for(let y=-${r};y<=${r};y+=100)for(let x=-${r};x<=${r};x+=100)if(Math.hypot(x,y)<=${r})A.reveal({x:x+300,y:y+400});`;
  const frame = `const frame=()=>new Promise(requestAnimationFrame);`, stats = () => ev(`const s=A.mapStats();delete s.spent;return s`);
  // waits until nothing is left to paint, and says after how many frames
  const quiet = (max = 1500) => ev(`${frame}for(let i=0;i<${max};i++){await frame();const s=A.mapStats();if(!s.missing&&!s.painting&&!s.ahead)return i;}return A.mapStats()`);
  await ev(farm(900) + `V.save()`); await load(); await click('[data-m="play:1"]'); await ev(`document.querySelector('#modal').style.display='none';gm.still=true`);

  // ---------- painted ahead while the map is closed ----------
  ok('a loaded farm paints its visited land while the map is closed', [typeof await quiet(), await ev(`return gm.mapOn`)], ['number', false]);
  const ready = await stats(); console.log('    ', JSON.stringify(ready)); ok('with workers', [ready.workers > 0, ready.painted > 60], [true, true]);
  ok('every visited chunk is there', await ev(`const L=await import('/js/land.js');let n=0;for(let y=-8;y<12;y++)for(let x=-8;x<12;x++)if(L.chunkSeen(x,y)&&!L.fineTile(x,y))n++;return n`), 0);
  ok('the map is complete within 3 frames after opening', await ev(`${frame}U.panel('map');for(let i=0;i<3;i++)await frame();return [gm.mapOn,gm.mapLive,A.mapStats().missing]`), [true, false, 0]); await shot('land-0-open');

  // ---------- zooming and panning only draw ----------
  const made = async () => { const s = await stats(); return [s.painted, s.rough]; };
  const tour = `for(const z of [.4,.25,.16,.1,.061,.03,.1,.3,.5,.4]){const m=A.mapView();Object.assign(m,{t:0,follow:false,z,x:330,y:460});await frame();await frame();}`;
  await ev(`${frame}${tour}`); await quiet(); const once = await made();
  ok('zooming in and out ten times more paints nothing', [await ev(`${frame}const R0=G.regions.size;for(let i=0;i<10;i++){${tour}}return G.regions.size-R0`), await made()], [0, once]);
  ok('nor does panning there and back', [await ev(`${frame}const m=A.mapView();for(const d of [1,-1])for(let i=0;i<20;i++){m.x+=d*60;await frame();}return A.mapStats().missing`), await made()], [0, once]);
  ok('close by, the game starts from the same tiles instead of rough ones', await ev(`G.chunks.clear();return G.chunkAt(3,3,true).cv.width`), 100);

  // ---------- what changes on the map ----------
  const spotOf = `const o=[...Array(9)].flatMap((_,i)=>G.region(i%3-1,(i/3|0)-1).nodes).find(n=>!n.dead&&n.k!=='ice'&&A.seenAt(n.x+8,n.y+6)&&Math.hypot(n.x-300,n.y-300)>250);const look=()=>{Object.assign(A.mapView(),{t:0,follow:false,z:.29,x:o.x+8,y:o.y+6});A.drawMap(0);const c=document.querySelector('#mapc');return [...c.getContext('2d').getImageData((c.width>>1)-1,(c.height>>1)-1,3,3).data].join();};`;
  ok('an ore that is used up looks different at once, one that is gone leaves the ground, and nothing is painted again', [await ev(`${spotOf}const a=look();S.mined[o.id]=[0];const b=look();delete S.mined[o.id];const c=look();W.clearNode(o);const d=look();return [a!==b,a===c,d!==a&&d!==b]`), await made()], [[true, true, true], once]);
  // the same for an ore in a region that the game itself dropped from memory
  ok('also in a region far from the game', await ev(`${spotOf}const at=o.id.split(',');const was=look();G.regions.clear();const again=look();(S.cleared??={})[o.id]=1;const gone=look();return [again===was,gone!==was,!G.regions.size||!G.regions.has(at)]`), [true, true, true]);
  // just outside the visited land, in the middle of a chunk
  const more = await ev(`const L=await import('/js/land.js'),open=()=>{let l=[];for(let y=-12;y<16;y++)for(let x=-12;x<16;x++)if(L.chunkSeen(x,y))l.push(x+','+y);return l;},a=new Set(open());A.reveal({x:1500,y:500});return open().filter(k=>!a.has(k)).length`);
  await quiet(); ok('new land paints its own chunks and no other', [more > 0, (await stats()).painted - once[0]], [true, more]);

  // ---------- a slow device ----------
  // a clock that only moves when a marker is drawn: a full picture of markers then takes longer than a frame has for looking up ores
  ok('drawing many ores never keeps the last regions from getting theirs', await ev(`${frame}W.genWorld();Object.assign(A.mapView(),{t:0,follow:false,z:.1,x:330,y:460});const g=document.querySelector('#mapc').getContext('2d'),fill=g.fillRect;let t=performance.now(),n=0;performance.now=()=>t;g.fillRect=function(...a){t+=.1;fill.apply(this,a);};try{do A.drawMap(0);while(A.mapStats().missing&&++n<30);}finally{delete performance.now;delete g.fillRect;}return [n<30,A.mapStats().missing]`), [true, 0]);
  await quiet();

  // ---------- the cap ----------
  const cap = await ev(`const L=await import('/js/land.js');return [L.FINE,L.ROUGH]`);
  ok('never more tiles than the cap', await ev(`const L=await import('/js/land.js'),H=await import('/js/heightmap.js');for(let i=0;i<L.ROUGH+50;i++)L.roughTile(0,1000+i,0,1e15);for(let i=0;i<L.FINE+50;i++)L.keepTile(5000+i,0);const s=A.mapStats();return [s.fine,s.rough,s.bytes<8e7]`), [...cap, true]);

  // ---------- without workers ----------
  await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `window.Worker=function(){throw Error('no workers here')}` });
  await load(); await click('[data-m="play:1"]'); await ev(`document.querySelector('#modal').style.display='none';gm.still=true;U.panel('map')`);
  ok('without workers the map is painted too, only slower', [typeof await quiet(2500), (await stats()).workers], ['number', 0]); await shot('land-1-no-workers');
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
