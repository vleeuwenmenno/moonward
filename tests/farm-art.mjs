// node tests/farm-art.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, crash, errors, ev, finish, load, ok, shot } = await start();

try {
  for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await load();
    ok('sprites, growth, motion and power at '+width,await ev(`
      const {cv}=await import('/js/core.js'), {R,drawCrop}=await import('/js/render.js');
      const {farmSprites,paintCompost,paintRecycler,paintWaterTray}=await import('/js/farm-art.js');
      const sheet=document.createElement('canvas'), ctx=sheet.getContext('2d');
      sheet.width=128; sheet.height=128;
      sheet.style.cssText='image-rendering:pixelated;width:'+Math.floor(Math.min(innerWidth,innerHeight)/128)*128+'px';
      const mount=document.createElement('div');
      mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
      document.body.append(mount);mount.append(sheet);
      const g=cv.getContext('2d');
      g.save();g.resetTransform();g.imageSmoothingEnabled=false;
      R(0,0,128,128,'#787592');
      const keys=Object.keys(farmSprites);
      Object.assign(D.SPR,farmSprites); // disposable page only
      keys.forEach((k,i)=>g.drawImage(D.spr(k),8+i*32,4,16,16));
      const tile=(x,y)=>Array.from(g.getImageData(x,y,16,16).data).join();
      const states=[{}, {active:true,clock:0}, {active:true,clock:.8}, {active:true,blackout:true}];
      const counts=[paintCompost,paintRecycler].map((paint,j)=>new Set(states.map((s,i)=>{
        const x=8+i*32,y=82+j*24;
        paint({x,y,w:16,h:16},R,s);return tile(x,y);
      })).size);
      const growth=[false,true].map(turn=>new Set([0,.4,.8,1].map((v,i)=>{
        const w=turn?16:24,h=turn?24:16,x=16+i*32-w/2,y=turn?52:28;
        const r={x,y,w,h},at=paintWaterTray(r,R,turn||i!==0);
        if(at.length!==1||at[0][0]!==w/2||at[0][1]!==h/2-1) throw Error('crop anchor');
        if(turn||i) drawCrop(r,{c:turn?'lettuce':'tomato',g:v},at,1);
        return tile(x+w/2-8,y+h/2-8);
      })).size);
      ctx.drawImage(cv,0,0,128,128,0,0,128,128);g.restore();
      return [keys.length,Object.values(farmSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c]))),counts,growth,sheet.clientWidth<=innerWidth];
    `),[4,true,[2,4],[4,4],true]);
    await shot(mobile?'f5-phone':'f5-desktop');
    ok('automation icons, cycle, stoppage and range at '+width,await ev(`
      const {automationSprites,paintPicker,paintSower,paintAutomationRange}=await import('/js/farm-automation-art.js');
      const {paintWaterTray}=await import('/js/farm-art.js');
      const sheet=document.createElement('canvas'), ctx=sheet.getContext('2d');
      sheet.width=184;sheet.height=288;
      sheet.style.cssText='image-rendering:pixelated;width:'+184*Math.floor(Math.min(innerWidth/184,innerHeight/288))+'px';
      document.body.lastElementChild.replaceChildren(sheet);
      const R=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
      R(0,0,184,288,'#201c33');
      if(D.SPR.picker!==automationSprites.picker) throw Error('picker icon');
      if(D.SPR.sower!==automationSprites.sower) throw Error('sower icon');
      ctx.imageSmoothingEnabled=false;
      const valid=Object.values(automationSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c])));
      const states=[{}, {active:true,clock:.5}, {active:true,clock:2.5}, {blocked:true,active:true}, {blackout:true,active:true,blocked:true}];
      const distinct=[paintPicker,paintSower].map((paint,j)=>{
        const y=12+j*28;
        ctx.drawImage(D.spr(j?'sower':'picker'),8,y,16,16);
        const frame=(state,x=36)=>{
          R(x,y,16,16,'#787592');
          paint({x,y,w:16,h:16},(a,b,w,h,c)=>{
            if(a<x||b<y||a+w>x+16||b+h>y+16) throw Error('outside footprint');
            R(a,b,w,h,c);
          },state);
          return ctx.getImageData(x,y,16,16).data.join();
        };
        if(frame(states[1])!==frame({active:true,clock:4.5})) throw Error('cycle');
        for(const state of [states[0],...states.slice(3)])
          if(frame(state)!==frame({...state,clock:2})) throw Error('motion while stopped');
        return new Set(states.map((s,i)=>frame(s,36+i*30))).size;
      });
      const r={x:84,y:168,w:16,h:16};
      for(let x=4;x<180;x+=16) for(let y=72;y<280;y+=16) {
        R(x,y,16,16,'#55536f'); R(x,y,15,15,'#64627d');
      }
      const beds=[[-60,0],[61,0],[36,-48],[-36,-49],[0,36],[0,76]].map(([dx,dy],i)=>{
        const w=i%2?16:24,h=i%2?24:16;
        return {x:92+dx-w/2,y:176+dy-h/2,w,h};
      });
      beds.forEach(b=>paintWaterTray(b,R));
      paintPicker(r,R);
      const hits=paintAutomationRange(r,R,beds);
      return [valid,distinct,hits.map(b=>beds.indexOf(b)),sheet.clientWidth<=innerWidth];
    `),[true,[5,5],[0,2,4],true]);
    await shot(mobile?'f6-phone':'f6-desktop');
    ok('farm cart and computer at normal zoom '+width,await ev(`
      const {farmcartSprites,paintDock,paintFarmcart,paintFarmpc}=await import('/js/farmcart-art.js');
      const {paintPicker,paintSower}=await import('/js/farm-automation-art.js');
      const {zlim}=await import('/js/render.js');
      const [zoom]=zlim(document.querySelector('#stage').getBoundingClientRect());
      const sheet=document.createElement('canvas'), ctx=sheet.getContext('2d');
      sheet.width=112;sheet.height=160;
      sheet.style.cssText='image-rendering:pixelated;width:'+112*zoom+'px';
      document.body.lastElementChild.replaceChildren(sheet);
      const R=(x,y,w,h,c)=>{ctx.fillStyle=c;ctx.fillRect(x,y,w,h)};
      R(0,0,112,160,'#322e49');
      for(let y=0;y<160;y+=8) for(let x=0;x<112;x+=8) R(x,y,8,7,'#787592');
      const icon=(key,x)=>farmcartSprites[key].forEach((row,j)=>{
        if(row.length!==8||farmcartSprites[key].length!==8) throw Error('icon size');
        [...row].forEach((c,i)=>{
          if(c==='.')return;
          if(!D.PAL[c]) throw Error('palette');
          R(x+i,10+j,1,1,D.PAL[c]);
        });
      });
      icon('farmcart',16);icon('farmpc',40);
      paintPicker({x:60,y:6},R);paintSower({x:84,y:6},R);
      const frame=(paint,state,x=12,y=32)=>{
        R(x,y,16,16,'#787592');
        paint({x,y},(a,b,w,h,c)=>{
          if(a<x||b<y||a+w>x+16||b+h>y+16) throw Error('outside footprint');
          if(paint===paintFarmcart&&(a<x+4||b<y+4||a+w>x+12||b+h>y+12)) throw Error('rover outside path');
          R(a,b,w,h,c);
        },state);
        return ctx.getImageData(x,y,16,16).data.join();
      };
      const cart=s=>frame(paintFarmcart,{moving:true,load:8,...s});
      for(let heading=0;heading<4;heading++) {
        if(new Set(Array.from({length:9},(_,load)=>cart({heading,load}))).size!==9) throw Error('load');
        if(cart({heading})===cart({heading,clock:.1})) throw Error('treads');
        for(const s of [{blocked:true},{docked:true},{blackout:true}])
          if(cart({heading,...s})!==cart({heading,...s,clock:.1})) throw Error('stopped');
      }
      const states=[{}, {docked:true}, {blocked:true}, {blackout:true}];
      const row=(paint,y,options)=>new Set(options.map((s,i)=>frame(paint,s,12+i*24,y))).size;
      return [row(paintDock,32,states),
        row(paintFarmcart,56,states.map((_,heading)=>({heading,load:4}))),
        row(paintFarmcart,80,[0,1,5,8].map(load=>({load,moving:true}))),
        row((r,R,s)=>{if(s.docked) paintDock(r,R,s);paintFarmcart(r,R,{...s,load:8})},104,states),
        row(paintFarmpc,128,[{}, {crop:'#ff7d78',stock:0}, {crop:'#ffe08a',stock:.6}, {blackout:true}]),
        sheet.clientWidth<=innerWidth];
    `),[4,4,4,4,4,true]);
    await shot(mobile?'f9-phone':'f9-desktop');
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
