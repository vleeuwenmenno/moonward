// Standalone pictures. Pass render.R and a final world rectangle, including any headroom.
// rot = clockwise quarter turns. Pipe mask = local N/E/S/W bits 1/2/4/8.
// flow = -1/0/+1 along local X, phase = elapsed seconds. Paint ports separately
// at actual connection points. Gas letters stay upright even on turned equipment.
export const gasSprites = {
  pipe:['........','........','..j..j..','jjyjjyjj','wwowwoww','ttOttOtt','jjjjjjjj','........'],
  port:['........','..jjjj..','.jywwOj.','.jwjjoj.','.jojjoj.','.jOOOjj.','..jjjj..','........'],
  valve:['..rrrr..','...jj...','..joOj..','jjywwyjj','woojjoow','ttyooytt','..jjjj..','........'],
  pump:['........','..jjjj..','.jwtttj.','jjjyjjjj','wojyyjow','ttjyjjtt','.jttttj.','..jjjj..'],
  filter:['........','..jjjj..','.jytytj.','jjtytyjj','woytytow','ttjytjtt','.jjjjjj.','........'],
  mixer:['cc....ww','Cjjjjjjt','jjooyyjj','.jowwyjr','.jywwoRR','jjyyoojr','Cjjjjjjj','ww.jj...'],
  gauge:['..jjjj..','.jwwwtj.','.jwrrtj.','.jwrwtj.','jjttttjj','wojjjjow','..jEEj..','..jjjj..'],
  tank:['...oo...','..jwwj..','.jwlltj.','.jooOOj.','.jwCctj.','.jwCctj.','.jttttj.','.j....j.'],
  largeTank:['..jooj..','.jwwlltj','jwlltttj','jyoOooOj','jwccjttj','jwCCjttj','jttttttj','.jj..jj.'],
  steelTank:['.jjoojj.','jwllttTj','jyoyyooj','jltwwtkj','jltCCtkj','jyoyyooj','jkkkkkkj','jj.jj.jj'],
  lining:['........','jjjjjjjj','jwwjwwwj','jKKjKKKj','jjjjjjjj','jwwwjwwj','jKKKjKKj','jjjjjjjj'],
  gvent:['.w...w..','...w...w','.jjjjjj.','jyooooyj','jwjjjjwj','jtwwwwtj','jtjjjjtj','.jjOOjj.'],
  furnace:['.....jj.','.jjjjww.','jwwwwttj','jtOOOOtj','jOywwyOj','jOyyyyOj','jttttttj','CC.jj.jj'],
  fuelcell:['.jjjjjj.','jwwwwwwj','jtjyOjtj','CCjyyOww','CCjjyoww','jtjyjjtj','jttbbttj','.jj..jj.'],
  scrubber:['.j.jj.j.','jjjjjjjj','jwwwwwwj','jtjjjjtj','jyKwwKyj','jtjwwjtj','jttttCCj','.jj..jj.'],
  injector:['.w..w..w','w..w..w.','...jj...','..jyyj..','.jjjjjj.','.jwCCtj.','.jttttj.','..jjjj..'],
  injectorPlus:['w.w..w.w','.w.ww.w.','.jj..jj.','jyyjjyyj','jjjjjjjj','jOwCCtOj','jttttttj','.jjjjjj.'],
  liquefier:['.w.jj.w.','..jwwj..','jjjccjjj','ttjCcjww','oojcCjcc','jjjCcjjj','jttttttj','.jj..jj.'],
  cryoTank:['...jj...','.jwwwwj.','jwwccwtj','jwcCCctj','jwcCCctj','jwwccttj','.jttttj.','.jj..jj.'],
  largeCryoTank:['..jjjj..','.jwwwwj.','jwwwwwtj','jocccCoj','jwCCCCtj','jocCCCoj','jwttttTj','jj.jj.jj'],
  computer:['.tttttt.','tjjjjjjt','tjGjwwjt','tjyjwwjt','tjcjwwjt','.tttttt.','CCojjoOO','.tttttt.'],
  canister:['...jj...','..jOOj..','.jjjjjj.','.jwtttj.','.jwtttj.','.jwtttj.','.jttttj.','.jjjjjj.'],
  canisterFull:['...jj...','..jOOj..','.jjjjjj.','.jlcccj.','.jwwwtj.','.jlcCCj.','.jcCCCj.','.jjjjjj.'],
  hangar:['..KKKK..','.KwwwwK.','KCwCwCwK','KjjjjjjK','KjjccjjK','KjccccjK','KjkjjkjK','cwcwcwcw'],
  buggy:['K.......','k..ww...','k..wcc..','ww.TT.k.','wwCTTCCy','CCCCCCCC','jkj..jkj','jjj..jjj'],
  scout:['.www....','wccw.ww.','.www.wcc','.k.wTTk.','wwwwwwwy','CCCCCCCC','jkj..jkj','jjj..jjj'],
  electrolyser:['.cc..ww.','.Cj..tj.','jwwwwwwj','jcCjlljj','jCcjlTjj','jcCjlljj','jtttooyj','.jj..jj.'],
};

const ink='#332e42', steel='#79839e', rim='#b9c6d6', light='#fff6e0',
  brass='#cd753e', gold='#ffcb71', live='#91efcb', red='#ff806c';
const gases={H:'#8fdcf2',O:'#ffffff',M:'#ffd17e',F:'#ffa94d',C:'#c3bbc8',N:'#ceb0ff'};
const letters={H:[5,5,7,5,5],O:[7,5,5,5,7],M:[5,7,7,5,5],C:[7,4,4,4,7],N:[5,7,7,7,5],
  F:[7,4,6,4,4],X:[5,5,2,5,5],W:[5,5,5,7,5],'-':[0,0,7,0,0]};
// the five rows of a gas letter, three bits each, for icons outside the canvas
export const gasGlyph=key=>letters[key]||letters.X;

export function paintGas(R,kind,{x,y,w,h},{
  rot=0,mask=10,gas='-',fill=0,flow=0,phase=0,closed=false,powered=true,
  off=false,running=false,blocked='',reserved='',rules=[],shut=false,share=null,good=false,lined=false,boil=false,color=gases[gas]||gold
}={}) {
  const turn=rot&3, W=turn&1?h:w, H=turn&1?w:h;
  // Round shared edges once so adjacent plates meet on odd-sized footprints.
  function box(a,b,u,v,c) {
    if(turn===1) R(x+H-b-v,y+a,v,u,c);
    else if(turn===2) R(x+W-a-u,y+H-b-v,u,v,c);
    else if(turn===3) R(x+b,y+W-a-u,v,u,c);
    else R(x+a,y+b,u,v,c);
  }
  function badge(a,b,key,tint,plate=ink) {
    const cx=Math.floor(x+[a,H-b,W-a,b][turn]),cy=Math.floor(y+[b,a,H-b,W-a][turn]);
    R(cx-2,cy-3,5,7,plate);
    (letters[key]||letters.X).forEach((row,j)=>{
      for(let i=0;i<3;i++) if(row&(4>>i)) R(cx+i-1,cy+j-2,1,1,tint);
    });
    return [cx,cy];
  }
  const mx=W>>1,my=H>>1,tick=Math.floor(phase*4);
  function arrow(a,b,d,c) {
    for(let i=0;i<3;i++) box(a+(i-1)*Math.sign(d),b-2+i,1,5-i*2,c);
  }
  if(kind==='pipe') {
    for(let i=0;i<5;i++){
      const c=[ink,light,brass,steel,ink][i];
      if(mask&10) box(mask&8?0:mx,my-2+i,(mask&2?W:mx)-(mask&8?0:mx),1,c);
      if(mask&5) box(mx-2+i,mask&1?0:my,1,(mask&4?H:my)-(mask&1?0:my),c);
    }
    box(mx-3,my-3,6,6,ink); box(mx-2,my-2,4,4,brass); box(mx-2,my-2,4,1,gold);
    if(flow) arrow(mx-1+(tick%2),my,flow,light);
    else if(gas!=='-') badge(mx,my,gas,color);
    return;
  }
  if(kind==='vent'){
    // The three rows on top are open air, where the oxygen drifts away
    box(0,4,W,H-5,ink); box(1,3,W-2,H-3,ink);
    box(1,5,W-2,H-7,steel); box(1,5,1,H-7,light); box(2,H-2,W-4,1,steel);
    box(2,5,W-4,6,ink);
    for(let b=0;b<2;b++) box(3,6+b*2,W-6,1,running?gases.O:blocked?ink:steel);
    if(blocked) badge(mx,7,'X',red);
    box(1,4,W-2,1,brass); box(2,4,W-4,1,gold);
    if(running&&!blocked) for(let i=0;i<4;i++){
      const up=(tick+i*3)%8;
      box(2+i*2+(up>>2&1),7-up,1,1,up&1&&up<5?gases.H:gases.O);
    }
    box(W-3,H-3,2,1,blocked?red:running?live:gold);
    return;
  }
  if(kind==='furnace'){
    // six rows of headroom for the chimney. The fuel comes in on the left, the fire burns behind the window and the light over it tells how it goes. fill: how far the item is
    const burning=running&&!blocked&&powered, lamp=!powered||blocked?red:running?live:gold;
    box(W-8,1,5,7,ink); box(W-7,2,3,6,steel); box(W-7,2,1,6,light); box(W-8,0,5,2,ink); box(W-7,1,3,1,brass);
    box(0,7,W,H-8,ink); box(1,6,W-2,H-6,ink); box(1,8,W-2,H-10,steel); box(2,7,W-4,2,rim); box(2,7,W-4,1,light); box(1,H-3,W-2,1,brass);
    box(0,H-7,6,5,ink); box(0,H-6,5,3,blocked==='F'?red:gases.F); box(0,H-6,5,1,light);
    box(6,9,W-9,H-13,ink); if(lined) for(let i=0;i<W-10;i+=3) box(6+i,9,2,1,i%2?'#c0b4b6':light);
    box(7,10,W-11,H-15,burning?'#7a2c2a':'#241c2b');
    if(burning) for(let i=0;i<W-11;i++){
      const tall=2+(i*5+tick*(i&1?3:2))%4;
      box(7+i,H-5-tall,1,tall,'#ff8a4a'); if(tall>2) box(7+i,H-5-tall+2,1,tall-2,gold); if(tall>4) box(7+i,H-6,1,1,light);
    } else for(let i=1;i<W-12;i+=3) box(7+i,H-6,2,1,steel);
    if(burning) for(let i=0;i<2;i++){ const up=(tick+i*4)%7; if(up<2) box(W-6+(up&1),0,1,1,rim); }
    box(7,H-4,W-11,1,steel); if(fill>0) box(7,H-4,Math.max(1,Math.round((W-11)*Math.min(1,fill))),1,blocked?red:gold);
    box(3,9,2,3,ink); box(3,10,2,1,lamp); box(3,9,2,1,lamp);
    if(!powered||blocked) badge(7+((W-11)>>1),H-9,blocked&&blocked!=='F'?blocked:blocked||'X',red);
    return;
  }
  if(kind==='scrubber'){
    // two intakes on top draw in air, a round fan in front, and the CO2 leaves on the right. Four rows of headroom for the air
    const on=running&&!blocked&&powered, turnAt=on?tick&1:0;
    box(0,5,W,H-7,ink); box(1,4,W-2,H-5,ink); box(1,6,W-2,H-10,steel); box(1,5,W-2,2,rim); box(1,5,W-2,1,light);
    for(const a of [2,W-7]){ box(a,2,5,4,ink); box(a+1,3,3,2,rim); if(on) for(let i=0;i<2;i++) box(a+1+i*2,(tick+i*2)%4,1,1,gases.C); }
    box(mx-4,7,8,7,ink); box(mx-3,8,6,5,'#56657f');
    if(turnAt){ box(mx-3,8,2,2,light); box(mx+1,8,2,2,light); box(mx-3,11,2,2,light); box(mx+1,11,2,2,light); } else { box(mx-1,8,2,5,light); box(mx-3,10,6,1,light); }
    box(mx-1,10,2,1,on?live:ink);
    if(!powered||blocked) badge(mx,10,blocked||'X',red); else if(off) box(mx-3,8,6,5,'#33364a99');
    box(W-4,H-6,4,5,ink); box(W-4,H-5,3,3,gases.C); box(W-4,H-5,3,1,light);
    box(2,H-5,2,1,!powered||blocked?red:on?live:off?steel:gold);
    return;
  }
  if(kind==='injector'||kind==='injectorPlus'){
    // a low box with one nozzle, or two with a brass band for the advanced one. The bar, left of its port, shows the level of the greenhouse, and CO2 drifts up while it fills
    const plus=kind==='injectorPlus', tops=plus?[2,W-5]:[mx-2], on=running&&!blocked;
    box(0,7,W,H-9,ink); box(1,6,W-2,H-6,ink); box(1,8,W-2,H-11,steel); box(1,7,W-2,2,rim); box(1,7,W-2,1,light); if(plus) box(1,9,W-2,1,gold);
    for(const a of tops){ box(a-(plus?0:1),4,plus?3:5,4,ink); box(a,5,plus?1:3,2,blocked?red:brass); box(a,5,plus?1:3,1,blocked?red:gold); }
    if(on) for(let i=0;i<4;i++){ const up=(tick+i*2)%5; box(tops[i%tops.length]+(up&1)+(i>>1),4-up,1,1,up<3?gases.C:light); }
    box(1,H-6,W-5,4,ink); if(fill>0) box(2,H-5,Math.max(1,Math.round((W-7)*Math.min(1,fill))),2,good?live:gold); if(blocked) box(2,H-5,W-7,2,red);
    box(W-3,8,1,1,blocked?red:off?ink:on?live:gold);
    if(blocked) badge(mx,7,blocked,red);
    return;
  }
  if(kind==='computer'){
    // a screen on a foot, with a line for each of the first four rules: its light is green while it works, grey at rest and red when it needs a look. Two gas pipes come out below, blue for hydrogen and white for oxygen
    box(5,10,6,4,ink); box(6,10,4,3,steel); box(2,12,12,4,ink); box(3,13,10,2,steel); box(3,13,10,1,rim);
    box(0,13,3,2,ink); box(0,13,2,1,gases.H); box(13,13,3,2,ink); box(14,13,2,1,light);
    box(1,0,14,11,ink); box(0,1,16,9,ink); box(1,1,14,8,steel); box(1,1,14,1,light); box(2,2,12,7,ink);
    if(!powered) return;
    box(2,2,12,7,'#224557');
    if(off){ box(6,3,1,5,gold); box(9,3,1,5,gold); return; }
    rules.slice(0,4).forEach((r,i)=>{ const c={on:live,bad:red}[r]||steel; box(3,2+i*2,1,1,c); box(5,2+i*2,[8,6,7,5][i],1,r==='on'?(tick+i)%6?live:light:r==='bad'?red:steel); });
    return;
  }
  if(kind==='padTank'){
    // a small tank on its side at the edge of the landing pad: a letter in front and how full it is behind that
    box(1,0,W-2,H,ink); box(0,1,W,H-2,ink); box(1,1,W-2,H-2,rim); box(1,1,W-2,1,light); box(1,H-2,W-2,1,steel);
    box(8,3,W-10,H-6,ink); if(fill>0) box(8,3,Math.max(1,Math.round((W-10)*Math.min(1,fill))),H-6,color);
    if(flow) box(8+tick%(W-10),3,1,H-6,light);
    badge(4,H>>1,gas,color);
    return;
  }
  if(kind==='cryoTank'||kind==='largeCryoTank'){
    // a white flask in two shells on short legs. The window shows the liquid, the cooler on the right hums while it works. boil: vapour leaves at the top, in rows of open air
    const big=kind==='largeCryoTank', top=big?6:5, n=H-top-9, f=fill>0?Math.max(1,Math.round(n*Math.min(1,fill))):0;
    for(const a of [3,W-6]){ box(a,H-4,3,4,ink); box(a+1,H-4,1,3,steel); }
    box(2,top,W-4,H-top-2,ink); box(0,top+3,W,H-top-8,ink); box(1,top+1,W-2,H-top-4,ink);
    box(3,top+1,W-6,H-top-4,rim); box(1,top+4,W-2,H-top-10,rim); box(2,top+2,W-4,H-top-6,rim);
    box(3,top+1,W-7,2,light); box(2,top+3,3,H-top-8,light); box(W-4,top+3,2,H-top-8,steel); box(3,H-5,W-6,1,steel);
    for(const b of big?[top+5,H-9]:[H-8]) { box(1,b,W-2,1,ink); box(2,b,W-4,1,'#94a3bd'); }
    const u=big?12:8, a=(W-u)>>1;
    box(a-1,top+2,u+2,n+3,ink); box(a,top+3,u,n+1,'#22304d'); box(a,top+4+n-f,u,f,color); if(f) box(a,top+4+n-f,u,1,light);
    box(a,top+3,1,n+1,'#ffffff66');
    badge(W>>1,top+3+(n>>1),gas,off?steel:light);
    box((W>>1)-2,top-2,4,3,ink); box((W>>1)-1,top-2,2,2,brass);
    box(W-6,top+4,4,4,ink); box(W-5,top+5,2,2,blocked?red:running?tick&1?live:'#5fc7a0':steel);
    if(running) for(let i=0;i<3;i++) if((tick+i*2)%6<4) box(2+i*(big?5:3),H-3-(i&1),1,1,gases.O);
    if(boil) for(let i=0;i<4;i++){ const up=(tick+i*3)%8; if(up<top+1) box((W>>1)-3+i*2+(up>>1&1),Math.max(0,top-2-up),1,1,i&1?color:gases.O); }
    return;
  }
  if(kind==='liquefier'){
    // warm gas in on the left, a coil around a cold core, and liquid out on the right. Five rows of headroom for the fan
    box(0,6,W,H-8,ink); box(1,5,W-2,H-6,ink); box(1,7,W-2,H-11,steel); box(2,6,W-4,2,rim); box(2,6,W-4,1,light);
    const cx=W>>1, on=running&&!blocked&&powered;
    box(cx-6,0,12,6,ink); box(cx-5,1,10,4,'#56657f'); for(let i=0;i<5;i++) box(cx-5+i*2+(on?tick&1:0),1,1,4,i%2?rim:steel);
    box(0,H-7,6,5,ink); box(0,H-6,5,3,blocked?red:gold); box(0,H-6,5,1,light);
    box(W-6,H-7,6,5,ink); box(W-5,H-6,5,3,color===gold?steel:color); box(W-5,H-6,5,1,light);
    box(7,8,W-14,H-11,ink); for(let b=0;b<H-12;b+=2) box(8,8+b,W-16,1,on&&(b/2+tick)%3===0?light:b/2%2?brass:color===gold?steel:color);
    badge(cx,H-7,!powered?'X':gas,!powered?red:off?steel:light);
    box(2,9,2,2,ink); box(2,9,2,1,!powered||blocked?red:on?live:off?steel:gold);
    if(on) for(let i=0;i<2;i++) box(W-4+(tick+i*3)%3,8-i,1,1,gases.O);
    return;
  }
  box(0,1,W,H-2,ink); box(2,0,W-4,H,ink);
  box(1,2,W-2,H-4,steel); box(2,1,W-4,H-4,rim);
  box(2,1,W-4,1,light); box(2,2,1,H-6,light);
  if(kind==='port'){
    box(1,2,W-2,H-4,brass); box(2,1,W-4,1,gold);
    if(gas!=='-') badge(mx,my,gas,color);
    else {box(2,2,W-4,H-4,ink); if(flow) arrow(mx,my,flow,live);}
    return;
  }
  const level=n=>Math.round(n*Math.max(0,Math.min(1,fill)));
  if(kind==='tank'||kind==='largeTank'||kind==='steelTank'){
    const big=kind==='largeTank',hard=kind==='steelTank', n=H-8,f=fill>0?Math.max(1,level(n)):0;
    box(mx-3,0,6,2,brass); box(mx-2,0,4,1,gold);
    for(const b of [3,H-5]){
      box(0,b,W,2,ink); box(1,b,W-2,1,gold);
    }
    if(big) for(const a of [3,W-5]){
      box(a,2,2,H-5,steel); box(a,2,1,H-6,light);
      for(let b=4;b<H-4;b+=5) box(a,b,2,1,ink);
    }
    if(hard){ // plates of dark steel with a row of rivets, held by four heavy bands
      box(1,5,W-2,H-10,'#56657f'); box(2,5,W-4,1,rim); box(1,5,2,H-10,rim); box(W-3,5,2,H-10,'#465069');
      for(const a of [8,W-10]){ box(a,2,2,H-4,ink); box(a,3,1,H-6,steel); for(let b=5;b<H-5;b+=4) box(a,b,1,1,light); }
      for(const a of [5,W-6]) for(let b=7;b<H-6;b+=4) box(a,b,1,1,rim);
    }
    box(mx-4,3,9,n+2,ink); box(mx+1,4,3,n,steel);
    box(mx+1,H-4-f,3,f,color);
    for(let b=5;b<H-4;b+=3) box(mx+3,b,1,1,ink);
    badge(mx-2,my,gas,color);
    // reserved for one gas: a label in its colour with a dark letter, clear of the level and the port, and a red bar at the foot while the port is closed
    if(reserved){
      const tint=gases[reserved]||gold, [cx,cy]=badge(mx-2,5,reserved,ink,tint);
      R(cx-2,cy-4,5,1,ink);
      if(shut) {box(1,H-2,W-2,2,red); box(1,H-2,W-2,1,light);}
    }
    return;
  }
  if(kind==='mixer'){
    // two inlets on the left, a round chamber and the fuel outlet on the right. share: how much of the blend is hydrogen, on the small gauge below
    for(const [b,key] of [[4,'H'],[H-5,'O']]){
      box(0,b-2,7,5,ink); box(0,b-1,6,3,blocked===key?red:gases[key]); box(0,b-1,6,1,light);
    }
    box(W-7,my-2,7,5,ink); box(W-6,my-1,6,3,gases.F); box(W-6,my-1,6,1,gold);
    box(mx-5,2,10,H-6,ink); box(mx-6,4,12,H-10,ink); box(mx-4,3,8,H-8,steel); box(mx-5,5,10,H-12,steel);
    const turnAt=running?tick&3:0, spots=[[0,-3],[3,0],[0,3],[-3,0]];
    spots.forEach(([a,b],i)=>box(mx-1+a,my-2+b,2,2,gases[(i+turnAt)%4===0?'O':(i+turnAt)%4===2?'F':'H']));
    if(!powered) badge(mx,my-1,'X',red); else box(mx-1,my-2,2,2,running?live:gold);
    box(4,H-4,W-8,3,ink); box(5,H-3,W-10,1,steel);
    box(5+Math.round((W-10)*.55),H-3,Math.max(2,Math.round((W-10)*.25)),1,live);
    if(share!==null) box(5+Math.round((W-11)*Math.max(0,Math.min(1,share))),H-4,1,3,good?light:red);
    return;
  }
  if(kind==='fuelCell'){
    // hydrogen comes in on the left, oxygen on the right. Between them a stack of plates that lights up around the bolt, and a tray for the water below
    for(const [a,key] of [[0,'H'],[W-6,'O']]){
      box(a,H-9,6,6,ink); box(a+1,H-8,4,4,blocked===key?red:gases[key]); box(a+1,H-8,4,1,light);
    }
    box(6,2,W-12,H-6,ink); box(7,3,W-14,H-8,running?'#6b3f2c':'#241c2b');
    for(let b=0;b<H-8;b+=2) for(const a of [7,W-9]) box(a,3+b,2,1,running&&(b/2+tick)%4===0?light:running?gold:steel);
    const c=blocked||off?steel:running?tick&1?light:gold:brass;
    for(const [a,b,u] of [[1,-5,2],[0,-4,2],[-1,-3,2],[-2,-2,5],[0,-1,2],[-1,0,2],[-2,1,2]]) box(mx+a,my+b,u,1,c);
    box(5,H-4,W-10,3,ink); box(6,H-3,W-12,1,blocked==='W'?red:gases.H);
    if(running) box(7+(tick*2)%(W-14),H-3,2,1,light);
    box(3,4,2,2,ink); box(3,4,2,1,off?steel:blocked?red:running?live:gold);
    return;
  }
  if(kind==='electrolyser'){
    for(const [a,end,key] of [[2,mx-1,'H'],[mx+1,W-2,'O']]){
      const mid=(a+end)>>1;
      box(a,2,end-a,H-6,ink); box(a+1,3,end-a-2,H-8,steel);
      box(a+1,H-7,end-a-2,2,gases[key]);
      if(powered&&running&&!blocked) for(let i=0;i<3;i++)
        box(a+1+i%(end-a-2),H-6-(tick+i*3)%(H-9),1,1,light);
      badge(mid,my-1,blocked===key?'X':key,blocked===key?red:gases[key]);
    }
    box(mx-3,H-3,6,1,!powered?red:running&&!blocked?live:gold);
    if(!powered) badge(mx,my,'X',red);
    return;
  }
  box(0,my-2,W,5,ink); box(0,my-1,W,2,brass);
  box(2,2,W-4,H-4,ink);
  if(kind==='valve'){
    box(1,1,2,2,gold); box(W-3,H-3,2,2,brass);
    box(mx-2,my-2,4,4,steel);
    if(closed) {box(mx-1,1,2,H-2,red); box(mx,2,1,H-4,light);}
    else {box(1,my-1,W-2,2,live); box(2,my-1,W-4,1,light);}
  } else if(kind==='pump'){
    for(let i=2;i<W-2;i+=2) {box(i,1,1,1,steel); box(i,H-2,1,1,rim);}
    if(!powered) badge(mx,my,'X',red);
    else {
      arrow(mx,my,1,flow?live:off?steel:gold);
      if(flow) box(2+tick%2,my-1,1,3,live);
    }
  } else if(kind==='filter'){
    // a sieve with the letter of the gas that goes through
    for(let i=3;i<W-3;i+=2) for(let j=2+(i>>1)%2;j<H-2;j+=2) box(i,j,1,1,steel);
    box(1,1,W-2,1,rim); box(1,H-2,W-2,1,color);
    if(running) for(let i=0;i<3;i++) box(1+(tick*2+i*5)%(W-2),my,1,1,color);
    badge(mx,my,powered?gas:'X',powered?off?steel:color:red);
  } else if(kind==='gauge'){
    badge(mx-2,my-1,gas,color);
    if(flow) arrow(mx+2,my-1,flow,live);
    else box(mx+1,my-1,3,1,steel);
    box(2,H-3,W-4,1,steel); box(2,H-3,level(W-4),1,color);
  }
}

// World links bend at the destination column. Keep the arrows moving at the
// same speed through the bend, including when the outlet was picked second.
export function paintGasPipe([x,y], [u,v], R, {flow, color=light, clock, loose}) {
  const dx=Math.sign(u-x), dy=Math.sign(v-y), across=Math.abs(u-x), down=Math.abs(v-y);
  for(const [i,c] of [ink,light,loose?red:brass,steel,ink].entries()){
    if(across) R(Math.min(x,u)-2,y+i-2,across+5,1,c);
    if(down) R(u+i-2,Math.min(y,v)-2,1,down+5,c);
  }
  if(across && down) paintPort([u,v],R,loose?red:gold);
  if(!flow || loose) return;
  for(let t=Math.floor(clock*12)%16;t<=across+down;t+=16){
    const d=flow>0?t:across+down-t;
    if(d<3 || across+down-d<3) continue;
    const horizontal=d<across, a=horizontal?x+dx*d:u, b=horizontal?y:y+dy*(d-across);
    R(a-2,b-2,5,5,ink);
    for(let i=-1;i<=1;i++){
      if(horizontal) R(a+i*dx*flow,b-1+i,1,3-2*i,color);
      else R(a-1+i,b+i*dy*flow,3-2*i,1,color);
    }
  }
}
export function paintPort([x,y],R,color=brass){
  R(x-2,y-2,5,5,ink);
  R(x-1,y-1,3,3,color);
  R(x-1,y-1,2,1,light);
}
