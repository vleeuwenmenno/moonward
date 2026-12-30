// node tests/orchard-art.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, crash, errors, ev, finish, load, ok, shot } = await start();

try {
  for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await load();
    for(const night of [false,true]) {
      ok('quarters, beds and icons '+width+' night='+night,await ev(`
        const {zlim}=await import('/js/render.js'), {NIGHT}=await import('/js/world.js');
        const {KINDS,shapeOf,shapeDepth}=await import('/js/rooms.js');
        const {FLOORS}=await import('/js/floors.js');
        const {orchardSprites,domePixel,paintTreeBed}=await import('/js/orchard-art.js');
        const sheet=document.createElement('canvas'),g=sheet.getContext('2d');
        sheet.width=120;sheet.height=144;g.imageSmoothingEnabled=false;
        const [scale]=zlim(document.getElementById('stage').getBoundingClientRect());
        sheet.style.cssText='image-rendering:pixelated;width:'+120*scale+'px';
        const mount=document.createElement('div');
        mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
        document.querySelector('#fixture')?.remove();mount.id='fixture';
        document.body.append(mount);mount.append(sheet);
        const R=(x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
        R(0,0,120,144,'#787592');
        KINDS.bigdome={item:'bigdome',sides:'wwnn',turns:4,q:56,glass:1};
        const rooms=[[0,0],[1,0],[1,1],[0,1]].map(([x,y],t)=>[x,y,'bigdome',t]);
        let circle=true,seams=true;
        for(const r of rooms) {
          const s=shapeOf(r,i=>rooms.find(b=>b[0]===r[0]+[1,0,-1,0][i]&&b[1]===r[1]+[0,1,0,-1][i]),()=>true);
          for(let v=0;v<56;v++)for(let u=0;u<56;u++){
            const x=r[0]*56+u,y=r[1]*56+v,d=shapeDepth(s,u+.5,v+.5);
            if(Math.abs(d-(56-Math.hypot(x-55.5,y-55.5)))>1e-6)circle=false;
            if(d<0)continue;
            const floor=FLOORS.garden.at(x,y,false),c=domePixel(s.turn,u,v,d,floor);
            if((x===55||x===56||y===55||y===56)&&d>=10&&c!==floor)seams=false;
            R(x+4,y+4,1,1,'rgb('+c.join()+')');
          }
        }
        const frames=[undefined,'sapling','bare','leaf','blossom','ripe','withered'].map((stage,i)=>{
          const [x,y]=[[36,20],[68,20],[20,48],[48,48],[36,76],[68,76],[76,48]][i];
          const calls=[];
          paintTreeBed({x,y},(a,b,w,h,c)=>{
            if(a<x||b<y||a+w>x+24||b+h>y+24)throw Error('tree bounds');
            calls.push([a-x,b-y,w,h,c]);R(a,b,w,h,c);
          },{stage,wet:true});
          if(calls.filter(q=>q[4]==='#ed3943').length!==(stage==='ripe'?3:0))throw Error('fruit count');
          return JSON.stringify(calls);
        });
        if(${night})R(0,0,120,120,NIGHT);
        Object.assign(D.SPR,orchardSprites);
        const icons=Object.keys(orchardSprites).map((k,i)=>{
          const x=4+i*20;g.drawImage(D.spr(k),x,124,16,16);
          return g.getImageData(x,124,16,16).data.join();
        });
        return [circle,seams,new Set(frames).size,new Set(icons).size,Object.values(orchardSprites).every(rows=>rows.length===8&&rows.every(row=>row.length===8&&[...row].every(c=>c==='.'||D.PAL[c]))),sheet.clientWidth<=innerWidth];
      `),[true,true,7,6,true,true]);
      await shot('f9-'+(mobile?'phone':'desktop')+(night?'-night':'-day'));
    }
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
