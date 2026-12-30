// node tests/gas-art.mjs [screenshot folder]
import { start } from './lib/browser.mjs';

const { cdp, crash, errors, ev, finish, load, ok, shot } = await start();

try {
  for(const [width,height,mobile] of [[1440,900,false],[390,844,true]]) {
    await cdp('Emulation.setDeviceMetricsOverride',{width,height,mobile,deviceScaleFactor:1});
    await cdp('Emulation.setTouchEmulationEnabled',{enabled:mobile});
    await load();
    ok('icons, bounds, state changes and normal zoom '+width,await ev(`
      const {paintGas,gasSprites}=await import('/js/gas-art.js');
      const {zlim}=await import('/js/render.js');
      const sheet=document.createElement('canvas'),ctx=sheet.getContext('2d');
      sheet.width=170;sheet.height=184;
      function R(x,y,w,h,c){ctx.fillStyle=c;ctx.fillRect(x,y,w,h);}
      R(0,0,170,184,'#29263d');
      const sizes={pipe:[12,12],port:[8,8],valve:[12,12],pump:[12,12],gauge:[14,14],
        tank:[14,18],largeTank:[22,26],steelTank:[34,30],electrolyser:[24,18],filter:[16,12],mixer:[24,19],vent:[12,15],furnace:[24,22],fuelCell:[24,19],liquefier:[24,21],scrubber:[16,16],computer:[16,16],injector:[12,15],injectorPlus:[12,15],cryoTank:[26,30],largeCryoTank:[40,40],padTank:[18,10]};
      for(const [id,key] of Object.entries({gtank:'tank',gtankl:'largeTank',gtanks:'steelTank',lining:'lining',gvalve:'valve',gpump:'pump',gpipe:'pipe',gfilter:'filter',gmixer:'mixer',electrolyser:'electrolyser',fuelcell:'fuelcell',gvent:'gvent',xgasfurnace:'furnace',liquefier:'liquefier',scrubber:'scrubber',gaspc:'computer',injector:'injector',injectora:'injectorPlus',cryotank:'cryoTank',cryotankl:'largeCryoTank'}))
        if(D.SPR[id]!==gasSprites[key])throw Error(id+' icon');
      if(D.SPR.pipe===gasSprites.pipe)throw Error('water pipe icon replaced');
      for(const [i,key] of [...Object.keys(sizes).filter(k=>k!=='padTank'),'lining'].entries()){
        const rows=gasSprites[{vent:'gvent',fuelCell:'fuelcell'}[key]||key];
        if(rows.length!==8||rows.some(row=>row.length!==8)) return key;
        rows.forEach((row,j)=>[...row].forEach((c,k)=>{
          if(c==='.')return;
          if(!D.PAL[c])throw Error(c);
          R(3+i*12+k,5+j,1,1,D.PAL[c]);
        }));
      }
      function draw(kind,x,y,state){
        const [w,h]=sizes[kind], pixels=[];
        paintGas((a,b,u,v,c)=>{
          if(a<x||b<y||u<0||v<0||a+u>x+w||b+v>y+h)throw Error(kind+' bounds');
          R(a,b,u,v,c);pixels.push([a-x,b-y,u,v,c]);
        },kind,{x,y,w,h},state);
        return JSON.stringify(pixels);
      }
      for(const kind in sizes)for(let rot=0;rot<4;rot++)
        draw(kind,0,20,{rot,flow:1,gas:'M',fill:1,running:true,boil:true});
      for(const [key,state] of Object.entries({tank:{fill:1},largeTank:{fill:.5},steelTank:{fill:.5},
        valve:{closed:true},pump:{powered:false},gauge:{flow:-1},electrolyser:{blocked:'H'},filter:{powered:false},mixer:{blocked:'O'},vent:{blocked:'O'},furnace:{blocked:'F'},fuelCell:{blocked:'W'},padTank:{fill:.5}}))
        if(draw(key,0,20,{})===draw(key,0,20,state))return key;
      for(const [a,b] of [[{},{reserved:'H'}],[{reserved:'H'},{reserved:'O'}],[{reserved:'H'},{reserved:'H',shut:true}]])for(const key of ['tank','largeTank','steelTank'])if(draw(key,0,20,a)===draw(key,0,20,b))return key+' reserved';
      if(draw('mixer',0,20,{share:.67,good:true})===draw('mixer',0,20,{share:.4})||draw('mixer',0,20,{running:true})===draw('mixer',0,20,{running:true,phase:.25}))return 'mixer gauge';
      R(0,16,112,168,'#29263d');
      if(new Set([{},{running:true},{blocked:'O'}].map(s=>draw('vent',0,20,s))).size<3)return 'vent states';
      if(new Set([{},{running:true},{running:true,phase:.5},{blocked:'F'},{blocked:'X'},{running:true,fill:.5},{lined:true}].map(s=>draw('furnace',0,20,s))).size<7)return 'furnace states';
      if(new Set([{},{off:true},{running:true},{running:true,phase:.5},{blocked:'H'},{blocked:'O'},{blocked:'W'}].map(s=>draw('fuelCell',0,20,s))).size<7)return 'fuel cell states';
      if(new Set([{},{off:true},{running:true},{running:true,phase:.5},{blocked:'X'},{powered:false},{gas:'H'}].map(s=>draw('liquefier',0,20,s))).size<7)return 'liquefier states';
      if(new Set([{},{off:true},{running:true},{running:true,phase:.25},{blocked:'C'},{blocked:'X'},{powered:false}].map(s=>draw('scrubber',0,20,s))).size<6)return 'scrubber states';
      if(new Set([{},{off:true},{powered:false},{rules:['on']},{rules:['rest','on']},{rules:['bad']}].map(s=>draw('computer',0,20,s))).size<6)return 'computer states';
      for(const k of ['injector','injectorPlus'])if(new Set([{},{off:true},{running:true},{running:true,phase:.5},{fill:.5},{fill:.5,good:true},{blocked:'C'},{blocked:'X'}].map(s=>draw(k,0,20,s))).size<8)return k+' states';
      for(const k of ['cryoTank','largeCryoTank'])if(new Set([{},{off:true},{running:true},{fill:.5},{fill:1},{blocked:'X'},{blocked:'X',boil:true},{gas:'O'}].map(s=>draw(k,0,20,s))).size<8)return k+' states';
      R(0,16,112,168,'#29263d');
      for(let i=0;i<5;i++){
        const y=18+i*33;
        R(0,y,112,31,i%2?'#66576b':'#867484');
        for(let j=0;j<112;j+=16)R(j,y,1,31,'#55495e');
        if(i<3){
          const state={gas:['H','O','M'][i],flow:[1,0,-1][i],powered:i!==1,
            closed:i===1,fill:i/2,phase:i*.25};
          for(let x=10;x<95;x+=12)draw('pipe',x,y+10,state);
          draw('tank',2,y+7,state);
          draw('valve',23,y+10,state);
          draw('pump',43,y+10,{...state,rot:i===2?2:0});
          draw('gauge',64,y+9,state);
          draw('largeTank',87,y+3,state);
        }else if(i===3){
          for(let j=0;j<3;j++){
            const x=j*37;
            draw('electrolyser',x,y+9,{running:true,powered:j!==1,blocked:j===2?'O':''});
            draw('vent',x+25,y+9,{running:j===0,blocked:j===2?'O':'',phase:1.5});draw('port',x+26,y+18,{gas:'O'});
            draw('port',x+2,y+2,{gas:'H'});draw('port',x+14,y+2,{gas:'O'});
            draw('port',x+8,y+23,{gas:'W'});
          }
        }else for(let j=0;j<16;j++)draw('pipe',8+j%8*12,y+3+(j>>3)*12,{mask:j});
      }
      const [scale]=zlim(document.getElementById('stage').getBoundingClientRect());
      const mount=document.createElement('div');
      mount.style.cssText='position:fixed;inset:0;display:grid;place-items:center;background:#201c33;z-index:99999';
      sheet.style.cssText='image-rendering:pixelated;width:'+112*scale+'px';
      document.body.append(mount);mount.append(sheet);
      return sheet.clientWidth<=innerWidth&&sheet.clientHeight<=innerHeight;
    `));
    await shot(mobile?'gas-touch':'gas-desktop');
  }
  ok('no script errors', errors, []);
} catch (e) { await crash(e); }
await finish();
