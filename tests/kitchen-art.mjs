// node tests/kitchen-art.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, crash, errors, ev, finish, load, ok, shot } = await start();

try {
  for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await load();
    ok('sprites, growth, motion and power at '+width,await ev(`
      const {cv}=await import('/js/core.js'), {R,zlim}=await import('/js/render.js');
      const {kitchenSprites,drawWheat,paintKitchen}=await import('/js/kitchen-art.js');
      const {paintPlanter,growSpots}=await import('/js/plots.js');
      const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
      sheet.width=120;sheet.height=144;
      const [scale]=zlim(document.getElementById('stage').getBoundingClientRect());
      sheet.style.cssText='image-rendering:pixelated;width:'+120*scale+'px';
      const mount=document.createElement('div');
      mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
      document.body.append(mount);mount.append(sheet);
      const g=cv.getContext('2d');
      g.save();g.resetTransform();g.imageSmoothingEnabled=false;
      R(0,0,120,144,'#787592');
      Object.assign(D.SPR,kitchenSprites);
      const keys=Object.keys(kitchenSprites);
      keys.forEach((k,i)=>g.drawImage(D.spr(k),2+i*20,4,16,16));
      const tile=(x,y,w,h)=>g.getImageData(x,y,w,h).data.join();
      const stages=[0,1,2,3,-1];
      const counts=[['slim',24,8,32],['slim',8,24,52],['watertray',24,16,88]].map(([k,w,h,y])=>
        new Set(stages.map((s,i)=>{
          const x=i*24+12-w/2,o={k,x,y,w,h,plot:{m:1}};
          paintPlanter(o,R);
          for(const [u,v] of growSpots(o)){
            g.save();g.translate(x+u,y+v);drawWheat(R,s);g.restore();
          }
          return tile(x,y-8,w,h+8);
        })).size);
      for(const s of stages)for(const b of [-1,0,1])drawWheat((x,y,w,h)=>{
        if(x< -3||x+w>3||y< -11||y+h>1)throw Error('wheat bounds');
      },s,s===3?b:0);
      const frames=[{}, {active:true}, {active:true,clock:.8}, {active:true,blackout:true}, {blackout:true,clock:.8}].map((state,i)=>{
        const x=4+i*24,y=120;
        paintKitchen({x,y,w:16,h:16},R,state);
        return tile(x,y-4,16,20);
      });
      ctx.drawImage(cv,0,0,120,144,0,0,120,144);g.restore();
      return [keys.length,Object.values(kitchenSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c]))),counts,new Set(frames).size,frames[3]===frames[4],sheet.clientWidth<=innerWidth&&scale>0];
    `),[6,true,[5,5,5],4,true,true]);
    await shot(mobile?'f7-phone':'f7-desktop');
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
