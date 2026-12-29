// node tests/shelf-art.mjs [screenshot folder]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { start } from './lib/browser.mjs';

const { cdp, click, crash, errors, ev, finish, load, ok, shot, shots, sleep } = await start();

try {
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await load(); await click('[data-m="view:new"]');
  await click('[data-m="new:1"]');
  await ev(`S.landed=S.stepped=S.blasted=1;S.les=Object.fromEntries((await import('/js/guide.js')).LES.map(l=>[l[0],1]));S.gh=1;gm.genOn=false`);
  const art = code => ev(`
    const W=await import('/js/world.js'), R=await import('/js/render.js'), P=await import('/js/plots.js');
    ${code}`);
  ok('both icons use the 8 by 8 palette',await art(`
    return ['gshelf','drip2'].every(k=>D.SPR[k].length===8 && D.SPR[k].every(row=>
      row.length===8 && [...row].every(c=>c==='.' || D.PAL[c])) && D.spr(k).width===8);
  `));
  await art(`
    gm.paused=gm.panned=true;
    for(const k in W.ITEMS)S.off[k]=1;
    S.rooms=[[6,4],[7,4],[8,4],[6,5],[7,5],[8,5]];
    S.lockOff=1;S.wall=[];S.objs=[];S.air=1;S.power=20;
    Object.assign(M.P,{x:440,y:370,in:null});
    W.applyPos();W.relayout();
    for(const turned of [false,true]) for(const [i,c] of ['lettuce','strawberry','herbs','tomato'].entries()){
      const o={k:'gshelf',id:S.objs.length+1,x:turned?424+i*10:394,y:turned?321:315+i*10,
        w:turned?8:24,h:turned?24:8,plot:{c,m:40,g:.7,h:1}};
      S.objs.push(o);
      P.paintPlanter({...o,plot:undefined},(x,y,w,h)=>{
        if(x<o.x||y<o.y-1||x+w>o.x+o.w||y+h>o.y+1+o.h)throw Error('ghost bounds');
      });
    }
    U.hud();
  `);
  ok('one plot per pair, both clear of the centre mark',await art(`
    return P.spots().length===8 && S.objs.every(o=>{
      const pair=P.growSpots(o);
      return P.spot('g'+o.id).p===o.plot && pair.length===2 &&
        pair.every(([x,y])=>x>=4&&x<=o.w-4&&y>=0&&y<o.h &&
          (Math.abs(x-o.w/2)>=7||Math.abs(y-o.h/2)>=6));
    });
  `));
  if(shots){
    const icons=await art(`
      const c=document.createElement("canvas");c.width=192;c.height=96;
      const g=c.getContext("2d");g.imageSmoothingEnabled=false;g.fillStyle="#241f38";g.fillRect(0,0,192,96);
      g.drawImage(D.spr("drip2"),16,16,64,64);g.drawImage(D.spr("gshelf"),112,16,64,64);
      return c.toDataURL().split(",")[1];
    `);
    writeFileSync(join(shots,"icons.png"),Buffer.from(icons,"base64"));
  }
  for(const [device,width,height] of [['desktop',1440,900],['phone',390,844]]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:width<500});
    await sleep(100);
    for(const state of ['active','ripe','dry','blackout']){
      const signs=await art(`
        gm.lampsOff=${state==='blackout'};S.t=gm.lampsOff?D.DAY+120:90;
        for(const {plot:p} of S.objs)Object.assign(p,{m:${state==='dry'?0:40},g:${state==='ripe'?1:.7}});
        S.zm=gm.zT=${width<500?1.45:2};R.size();gm.camX=428-gm.VW/2;gm.camY=332-gm.VH*.68;
        U.hud();R.draw();
        return R.signs().map(s=>s.small&&s.w.join());
      `);
      const mark=state==='dry'?'water':state==='blackout'?'bulb':null;
      ok(device+' '+state,signs,mark?Array(8).fill(mark):[]);
      await shot('shelf-'+device+'-'+state);
    }
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
