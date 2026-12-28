// Standalone pictures. Pass render.R and a final world rectangle, including any headroom.
// rot = clockwise quarter turns. Pipe mask = local N/E/S/W bits 1/2/4/8.
// flow = -1/0/+1 along local X, phase = elapsed seconds. Paint ports separately
// at actual connection points. Gas letters stay upright even on turned equipment.
export const gasSprites = {
  pipe:['........','........','..j..j..','jjyjjyjj','wwowwoww','ttOttOtt','jjjjjjjj','........'],
  port:['........','..jjjj..','.jywwOj.','.jwjjoj.','.jojjoj.','.jOOOjj.','..jjjj..','........'],
  valve:['..rrrr..','...jj...','..joOj..','jjywwyjj','woojjoow','ttyooytt','..jjjj..','........'],
  pump:['........','..jjjj..','.jwtttj.','jjjyjjjj','wojyyjow','ttjyjjtt','.jttttj.','..jjjj..'],
  gauge:['..jjjj..','.jwwwtj.','.jwrrtj.','.jwrwtj.','jjttttjj','wojjjjow','..jEEj..','..jjjj..'],
  tank:['...oo...','..jwwj..','.jwlltj.','.jooOOj.','.jwCctj.','.jwCctj.','.jttttj.','.j....j.'],
  largeTank:['..jooj..','.jwwlltj','jwlltttj','jyoOooOj','jwccjttj','jwCCjttj','jttttttj','.jj..jj.'],
  gvent:['.w...w..','...w...w','.jjjjjj.','jyooooyj','jwjjjjwj','jtwwwwtj','jtjjjjtj','.jjOOjj.'],
  electrolyser:['.cc..ww.','.Cj..tj.','jwwwwwwj','jcCjlljj','jCcjlTjj','jcCjlljj','jtttooyj','.jj..jj.'],
};

const ink='#332e42', steel='#79839e', rim='#b9c6d6', light='#fff6e0',
  brass='#cd753e', gold='#ffcb71', live='#91efcb', red='#ff806c';
const gases={H:'#8fdcf2',O:'#ffffff',M:'#ffd17e',C:'#c3bbc8',N:'#ceb0ff'};
const letters={H:[5,5,7,5,5],O:[7,5,5,5,7],M:[5,7,7,5,5],C:[7,4,4,4,7],N:[5,7,7,7,5],
  X:[5,5,2,5,5],W:[5,5,5,7,5],'-':[0,0,7,0,0]};

export function paintGas(R,kind,{x,y,w,h},{
  rot=0,mask=10,gas='-',fill=0,flow=0,phase=0,closed=false,powered=true,
  off=false,running=false,blocked='',color=gases[gas]||gold
}={}) {
  const turn=rot&3, W=turn&1?h:w, H=turn&1?w:h;
  // Round shared edges once so adjacent plates meet on odd-sized footprints.
  function box(a,b,u,v,c) {
    if(turn===1) R(x+H-b-v,y+a,v,u,c);
    else if(turn===2) R(x+W-a-u,y+H-b-v,u,v,c);
    else if(turn===3) R(x+b,y+W-a-u,v,u,c);
    else R(x+a,y+b,u,v,c);
  }
  function badge(a,b,key,tint) {
    const cx=Math.floor(x+[a,H-b,W-a,b][turn]),cy=Math.floor(y+[b,a,H-b,W-a][turn]);
    R(cx-2,cy-3,5,7,ink);
    (letters[key]||letters.X).forEach((row,j)=>{
      for(let i=0;i<3;i++) if(row&(4>>i)) R(cx+i-1,cy+j-2,1,1,tint);
    });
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
  if(kind==='tank'||kind==='largeTank'){
    const big=kind==='largeTank', n=H-8,f=fill>0?Math.max(1,level(n)):0;
    box(mx-3,0,6,2,brass); box(mx-2,0,4,1,gold);
    for(const b of [3,H-5]){
      box(0,b,W,2,ink); box(1,b,W-2,1,gold);
    }
    if(big) for(const a of [3,W-5]){
      box(a,2,2,H-5,steel); box(a,2,1,H-6,light);
      for(let b=4;b<H-4;b+=5) box(a,b,2,1,ink);
    }
    box(mx-4,3,9,n+2,ink); box(mx+1,4,3,n,steel);
    box(mx+1,H-4-f,3,f,color);
    for(let b=5;b<H-4;b+=3) box(mx+3,b,1,1,ink);
    badge(mx-2,my,gas,color);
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
