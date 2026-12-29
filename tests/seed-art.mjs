// node tests/seed-art.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, crash, errors, ev, finish, load, ok, shot } = await start();

try {
  for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await load();
    ok('packets, projects, tables and badges at '+width,await ev(`
      const {cv}=await import('/js/core.js'), {R,zlim}=await import('/js/render.js');
      const {seedSprites,paintSeedTable,paintBreeder}=await import('/js/seed-art.js');
      const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
      sheet.width=96;sheet.height=116;
      const [scale]=zlim(document.getElementById('stage').getBoundingClientRect());
      sheet.style.cssText='image-rendering:pixelated;width:'+96*scale+'px';
      const mount=document.createElement('div');
      mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
      document.body.append(mount);mount.append(sheet);
      const g=cv.getContext('2d');
      g.save();g.resetTransform();g.imageSmoothingEnabled=false;
      R(0,0,96,116,'#787592');
      Object.assign(D.SPR,seedSprites);
      const tile=(x,y,w,h)=>g.getImageData(x,y,w,h).data.join();
      const keys=Object.keys(seedSprites);
      const icons=keys.map((k,i)=>{
        const x=4+i%4*24,y=2+Math.floor(i/4)*18;
        g.drawImage(D.spr(k),x,y,16,16);
        return tile(x,y,16,16);
      });
      const tables=[paintSeedTable,paintBreeder].map((paint,j)=>{
        const frames=[{}, {active:true}, {active:true,clock:.5}, {active:true,blackout:true}, {blackout:true,clock:.8}].map((state,i)=>{
          const x=4+Math.min(i,3)*24,y=76+j*22;
          R(x,y,16,16,'#787592');
          paint({x,y},(a,b,w,h,c)=>{
            if(a<x||b<y||a+w>x+16||b+h>y+16)throw Error('table bounds');
            R(a,b,w,h,c);
          },state);
          return tile(x,y,16,16);
        });
        return new Set(frames).size===4&&frames[3]===frames[4];
      });
      ctx.drawImage(cv,0,0,96,116,0,0,96,116);g.restore();
      return [new Set(icons).size,Object.values(seedSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c]))),tables,sheet.clientWidth<=innerWidth&&scale>0];
    `),[14,true,[true,true],true]);
    await shot(mobile?'f8-phone':'f8-desktop');
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
