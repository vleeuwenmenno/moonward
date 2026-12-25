// js/heightmap.js - Little Moon Farm: the ground as a height map, lit from the upper left. Each tile evaluates the same world field, including enough
// neighbouring samples for projection, finite differences and shadow rays.
import { CH, RG, region, hash, noise, ground } from './terrain.js';

const tilt = 1.6, pad = 16;
const tones = [0x504a67,0x645e7b,0x79738e,0x8c869e,0x9f99ae,0xb3adbf,0xc7c1d0,0xdcd6dd];
const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);

// The same order of biome overlays as ground() and the map. Sample the
// slow fields on an 8-unit lattice anchored to the world, even west of zero.
const levels = [3,4.6,1.8,2.8,2.65,3.8,4.2];
// Smooth noise on a grid that is turned by angle a. A grid along the screen shows as square patches.
const turned = (x,y,s,a,c) => { const u=x/s,v=y*tilt/s,p=Math.cos(a),q=Math.sin(a); return noise(u*p-v*q,u*q+v*p,c); };
const level = o => { let value=levels[0]; for(let a=1;a<7;a++)value+=(levels[a]-value)*o[a]; return value; };
export const roughTone = o => tones[Math.max(0,Math.min(7,Math.round(level(o))))];
function* hills(X,Y,w,z,tone) {
  const ox=X&7,oy=Y&7;
  const o=new Float32Array(9), n=Math.ceil((w+7)/8)+1;
  const heights=new Float32Array(n*n), light=new Float32Array(n*n);
  for(let j=0;j<n;j++){
    for(let i=0;i<n;i++){
      const x=X-ox+i*8,y=Y-oy+j*8,k=j*n+i;
      // Bend the fields a little, so the edge of a plain never runs straight.
      ground(x+(turned(x,y,62,.6,102)-.5)*90+(turned(x,y,19,1.9,103)-.5)*26,y+(turned(x,y,62,2.5,104)-.5)*56+(turned(x,y,19,1.2,105)-.5)*16,o);
      const swell=turned(x,y,150,.45,106)+turned(x,y,83,2.05,107)-1;
      const value=level(o);
      const rough=.5+.7*o[1]+.3*o[4];
      heights[k]=swell*9+rough*(turned(x,y,41,.8,70)+turned(x,y,29,2.3,108)-1)*2.4;
      light[k]=value+swell*1.05+(turned(x,y,47,1.3,109)+turned(x,y,21,.35,110)-1)*.62;
    }
    yield;
  }
  for(let y=0;y<w;y++){
    const v=((y+oy)&7)/8;
    for(let x=0;x<w;x++){
      const a=((y+oy)>>3)*n+((x+ox)>>3),u=((x+ox)&7)/8,k=y*w+x;
      z[k]=(heights[a]*(1-u)+heights[a+1]*u)*(1-v)+(heights[a+n]*(1-u)+heights[a+n+1]*u)*v;
      tone[k]=(light[a]*(1-u)+light[a+1]*u)*(1-v)+(light[a+n]*(1-u)+light[a+n+1]*u)*v;
    }
    if(!(y&7))yield;
  }
}

// Great basins predate the other impacts. A few younger ones scatter
// small companions in a fan. Nothing here writes to a region.
function* impacts(X,Y,w,list) {
  function add(x,y,r,age){
    const fresh=hash(x,y,72), rays=r>=22 && r<50 && fresh>.73;
    const reach=r*(rays?2.9:1.66);
    if(x+reach>=X && x-reach<X+w && y+reach/tilt>=Y && y-reach/tilt<Y+w)
      list.push({x,y,r,age,fresh,rays,reach});
  }
  for(let j=Math.floor(Y/RG)-1;j<=Math.floor((Y+w-1)/RG)+1;j++){
    for(let i=Math.floor(X/RG)-1;i<=Math.floor((X+w-1)/RG)+1;i++){
      const R=region(i,j);
      if(R.big)add(R.big.x,R.big.y,R.big.r,2);
      for(const {x,y,r} of R.craters){
        const age=hash(x,y,71);
        add(x,y,r,age);
        if(r<15 || hash(x,y,73)<.55)continue;
        for(let p=0;p<5;p++){
          const angle=age*6.28+.47*hash(x,y,74+p),d=r*(1.4+hash(x,y,79+p));
          add(x+d*Math.cos(angle),y+d*Math.sin(angle)/tilt,2+hash(x,y,84+p)*3,age-.001);
        }
      }
      yield;
    }
  }
  list.sort((a,b)=>b.age-a.age || a.x-b.x || a.y-b.y);
}

function* carve(X,Y,w,z,tone,base,{x,y,r,fresh,rays,reach}) {
  const left=Math.max(X,Math.ceil(x-reach)),right=Math.min(X+w,x+reach);
  const bottom=Math.min(Y+w,y+reach/tilt), depth=r*(.15+.164*fresh);
  const lip=.055+.066*fresh, span=Math.max(3,r*.34);
  const spokes=[];
  if(rays)for(let i=0;i<8;i++){
    const a=(i+hash(x,y,90+i))*.7854;
    spokes.push([Math.cos(a),Math.sin(a)]);
  }
  for(let j=Math.max(Y,Math.ceil(y-reach/tilt));j<bottom;j++){
    const v=(j-y)*tilt;
    for(let i=left;i<right;i++){
      const u=i-x,k=(j-Y)*w+i-X,dist=Math.sqrt(u*u+v*v)/r;
      if(dist>reach/r)continue;
      if(rays && dist>1){
        for(const [dx,dy] of spokes){
          if(u*dx+v*dy<0)continue;
          const across=Math.abs(u*dy-v*dx)/(r*.1);
          if(across<1)tone[k]+=(1-across)*(2.9-dist)*(.33+.46*hash(i>>1,j>>1,98));
        }
      }
      if(dist>1.66)continue;
      const broad=noise(i/span,j*tilt/span,99)-.5;
      const chip=noise(i/4,j*tilt/4,100)-.5;
      const d=dist*(1+.106*broad)+chip*Math.min(.068,1.32/r);
      const wall=smooth((d-.42)/.58),outer=smooth((1.46-d)/.46);
      const rim=r*lip*(1+.32*broad+Math.min(.14,4/r)*chip);
      // Relax older slopes under the new floor. Keep a little of their
      // relief, especially where an impact straddles a much larger basin.
      const floor=1-wall;
      const peak=r>100 ? smooth(1-dist*4.6+broad*.55+chip*.105)*depth*.63 : 0;
      const old=Math.max(-depth*.6,z[k]-base[k]);
      z[k]+=peak-(depth+.83*old)*floor+rim*(d<1?wall*wall:outer*outer);
      tone[k]+=(Math.abs(d-1)<.05 && chip>-.29 ? 1.08 : 0)+wall*outer*(.55+fresh*.44+chip*.44)-floor*.85;
    }
    if(!(j&7))yield;
  }
}

export function* relief(X,Y,size=CH) {
  const w=size+2*pad,z=new Float32Array(w*w),tone=new Float32Array(w*w),list=[];
  yield* hills(X-pad,Y-pad,w,z,tone);
  yield* impacts(X-pad,Y-pad,w,list);
  const base=z.slice();
  for(const impact of list){
    yield* carve(X-pad,Y-pad,w,z,tone,base,impact);
    // Small impacts on a basin floor start at that floor's elevation.
    if(impact.r>100)base.set(z);
  }
  const im=new ImageData(size,size),data=im.data;
  for(let j=0;j<size;j++){
    for(let i=0;i<size;i++){
      const x=X+i,y=Y+j,p=(j+pad)*w+i+pad;
      // Inverse projection, capped so feet and machine bases stay anchored.
      const k=p+w*Math.max(-2,Math.min(2,Math.round(z[p]*.21)));
      const dx=(z[k+1]-z[k-1])*.5,dy=(z[k+w]-z[k-w])/(2*tilt);
      const normal=(.68*dx+.73*dy+.48)/Math.sqrt(1+dx*dx+dy*dy);
      let value=tone[k]+(normal-.48)*4.25;
      // Look back towards the sun. Three pixels west and two north on
      // screen span about 4.4 ground units.
      for(let step=1;step<=4;step++){
        if(z[k-step*(3+2*w)]>z[k]+step*2.1){
          value=Math.min(value,tone[k]-1.95);
          break;
        }
      }
      const grain=hash(x,y,101);
      value+=grain<.014?-.63:grain>.987 ? .64 : 0;
      value+=(bayer[(x&3)+4*(y&3)]-7.5)*.005;
      const rgb=tones[Math.max(0,Math.min(7,Math.round(value)))],out=(j*size+i)*4;
      data[out]=rgb>>16;data[out+1]=(rgb>>8)&255;data[out+2]=rgb&255;data[out+3]=255;
    }
    if(!(j&3))yield;
  }
  return im;
}

// Reuse the ordinary rough tile, LRU eviction, seed reset and prefetch ring.
export function paintRelief(c,until){
  if(c.done)return true;
  c.work??=relief(c.cx*CH,c.cy*CH);
  do{
    const step=c.work.next();
    if(step.done){
      c.cv.width=c.cv.height=CH;
      c.cv.getContext('2d').putImageData(step.value,0,0);
      c.done=true;
      c.work=null;
      return true;
    }
  }while(performance.now()<until);
  return false;
}
