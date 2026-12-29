// js/relief.js - Moonward: the shape and the light of the ground, as plain numbers in and pixels out
// This file has no imports, and that is on purpose: it also runs as a worker beside the game (see land.js), and there an import would miss the
// address with the version that index.html gives every script. So it holds everything that the ground needs: the numbers from the seed, the
// fields of the terrain types, their tones and the height map. The ground is lit from the upper left. Each tile evaluates the same world field,
// including enough neighbouring samples for projection, finite differences and shadow rays.
export const RG=400,CH=200,address=import.meta.url;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
// The seed of the farm, and the function that gives {big, craters} of a region. Set both before anything else
let seed=0,region=null;
export function setLand(s,at){seed=s|0;if(at)region=at;}

// ---------- numbers from the seed ----------
export const hash=(x,y,c)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(c,1442695041)+seed|0;h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>15,-2048144789);return((h^h>>>16)>>>0)/4294967296;};
export const noise=(x,y,c)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);const a=hash(i,j,c),b=hash(i+1,j,c),d=hash(i,j+1,c),e=hash(i+1,j+1,c);return a+(b-a)*u+(d-a)*v+(a-b-d+e)*u*v;};
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// how far a spot is from the landing site
export const fromHome=(x,y)=>Math.hypot(x-280,y-168);

// weight of every terrain type at a spot, in the order they are painted over each other; 7 is the line field for rilles and ridges, 8 soft light and shade
export function ground(x,y,o=new Float32Array(9)){const wx=x+(noise(x/310,y/310,1)-.5)*230,wy=y+(noise(x/310,y/310,2)-.5)*230,far=ramp(480,840,fromHome(wx,wy)+(noise(x/230,y/230,12)-.5)*420);
const e=noise(wx/1050,wy/1050,3)*.7+noise(wx/420,wy/420,4)*.3,r=noise(wx/900,wy/900,5)*.7+noise(wx/380,wy/380,6)*.3,f=noise(wx/1250,wy/1250,7)*.72+noise(wx/460,wy/460,8)*.28;
o[0]=1;o[1]=far*ramp(.54,.61,e);o[2]=far*ramp(.46,.39,e);o[3]=far*ramp(.6,.67,r);o[4]=far*ramp(.4,.33,r);o[5]=far*ramp(.37,.31,f);o[6]=far*ramp(.63,.69,f);
o[7]=noise(wx/520,wy/520,9);o[8]=(noise(x/240,y/240,10)-.5)*18+(noise(x/70,y/70,11)-.5)*9;return o;}

// ---------- the tones of each type ----------
const tones = [0x504a67,0x645e7b,0x79738e,0x8c869e,0x9f99ae,0xb3adbf,0xc7c1d0,0xdcd6dd];
// red, green and blue of each type against the plain grey, weaker in the lightest tones so highlights stay moonlike
const tint = [[1,1,1],[1.04,1.04,.98],[.92,.95,1.02],[1.05,.97,.89],[.96,.98,1.01],[1.1,1.01,.86],[.85,1.02,1.1]];
export const palettes = tint.map(t => tones.map((c, i) => {
  const s = 1 - i * .055, ch = [c >> 16, c >> 8 & 255, c & 255].map((v, a) => Math.min(255, Math.round(v * (1 + (t[a] - 1) * s))));
  return ch[0] << 16 | ch[1] << 8 | ch[2];
}));

// ---------- the height map ----------
const tilt = 1.6, pad = 16;
const bayer = [0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5];
const smooth = x => x<=0 ? 0 : x>=1 ? 1 : x*x*(3-2*x);

// The same order of biome overlays as ground() and the map. Sample the
// slow fields on an 8-unit lattice anchored to the world, even west of zero.
const levels = [3,4.6,1.8,2.8,2.65,3.8,4.2];
// Smooth noise on a grid that is turned by angle a. A grid along the screen shows as square patches.
const grid = (s,a,c) => { const p=Math.cos(a)/s,q=Math.sin(a)/s; return (x,y) => { const v=y*tilt; return noise(x*p-v*q,x*q+v*p,c); }; };
// One noise field for each purpose, called after its number: size in units, angle, number.
const n70=grid(41,.8,70),n102=grid(62,.6,102),n103=grid(19,1.9,103),n104=grid(62,2.5,104),n105=grid(19,1.2,105),n106=grid(150,.45,106),n107=
  grid(83,2.05,107),n108=grid(29,2.3,108),n109=grid(47,1.3,109),n110=grid(21,.35,110),n111=grid(34,2.3,111),n112=grid(14,.9,112),n113=grid(74,
  .95,113),n114=grid(11,1.1,114),n115=grid(5,.4,115),n117=grid(46,1.7,117),n118=grid(38,.9,118),n119=grid(7,.3,119),n121=grid(64,1.9,121);
const level = o => { let value=levels[0]; for(let a=1;a<7;a++)value+=(levels[a]-value)*o[a]; return value; };
export const roughTone = o => {
  let t=0;
  for(let a=6;a>0&&!t;a--)if(o[a]>.5)t=a;
  return palettes[t][Math.max(0,Math.min(7,Math.round(level(o))))];
};
// The terrain weights at a spot, bent a little, so the edge of a plain never runs straight.
const fields = (x,y,o) => ground(x+(n102(x,y)-.5)*90+(n103(x,y)-.5)*26,y+(n104(x,y)-.5)*56+(n105(x,y)-.5)*16,o);
const ridge = n => 1-Math.abs(2*n-1);
// The relief that belongs to a terrain type, in height units. Craters are cut into it afterwards.
// q is 0 in the calm places of a terrain type and 1 in its rough places. bend makes the ripples wander.
function texture(t,x,y,q,bend){
  // highlands: hummocks with sharp crests
  if(t===1)
    return (ridge(n111(x,y))*3.2-1.6)*(.35+.65*q)+(ridge(n112(x,y))-.5)*1.3*q;
  // basalt: low, ragged wrinkles in smooth ground, here and there
  if(t===2){
    if(!q)return 0;
    const n=ridge(n113(x,y))+(n119(x,y)-.5)*.07;
    return n>.9?(n-.9)*22*q:0;
  }
  // boulder field: broken ground, with calm open places in it
  if(t===3)return (ridge(n114(x,y))*1.5+n115(x,y)*1.1-1.3)*(.12+.88*q);
  // dust: ripples across the light, that fade in and out
  if(t===5)return q?q*Math.sin((x*.5+y*tilt*.86)/3.7+bend*9)*.85:0;
  // frost: smooth sheets of ice that lie a little higher
  if(t===6)return smooth((n118(x,y)-.52)*9)*1.6;
  return 0;
}
function* hills(X,Y,w,z,tone,type) {
  const ox=X&7,oy=Y&7;
  const o=new Float32Array(9), n=Math.ceil((w+7)/8)+1;
  const heights=new Float32Array(n*n), light=new Float32Array(n*n),weight=new Float32Array(n*n*7),calm=new Float32Array(n*n),bend=new Float32Array(n*n);
  const near=[];
  for(let j=0;j<n;j++){
    for(let i=0;i<n;i++){
      const x=X-ox+i*8,y=Y-oy+j*8,k=j*n+i;
      fields(x,y,o);
      weight.set(o.subarray(0,7),k*7);
      const swell=n106(x,y)+n107(x,y)-1;
      calm[k]=n121(x,y);
      bend[k]=n117(x,y);
      const value=level(o);
      const rough=.5+.7*o[1]+.3*o[4];
      heights[k]=swell*9+rough*(n70(x,y)+n108(x,y)-1)*2.4;
      light[k]=value+swell*1.05+(n109(x,y)+n110(x,y)-1)*.62;
    }
    yield;
  }
  // the types that occur in each cell of the lattice, the topmost first
  for(let a=0;a<n*(n-1);a++){
    near[a]=[];
    for(let t=6;t>0;t--)if(weight[a*7+t]+weight[a*7+7+t]+weight[(a+n)*7+t]+weight[(a+n)*7+7+t]>.02)near[a].push(t);
  }
  for(let y=0;y<w;y++){
    const v=((y+oy)&7)/8;
    for(let x=0;x<w;x++){
      const a=((y+oy)>>3)*n+((x+ox)>>3),u=((x+ox)&7)/8,k=y*w+x;
      z[k]=(heights[a]*(1-u)+heights[a+1]*u)*(1-v)+(heights[a+n]*(1-u)+heights[a+n+1]*u)*v;
      tone[k]=(light[a]*(1-u)+light[a+1]*u)*(1-v)+(light[a+n]*(1-u)+light[a+n+1]*u)*v;
      // The type on top, with a dithered edge. Its relief grows from nothing towards the middle of the area.
      const edge=.42+bayer[((x+X)&3)+4*((y+Y)&3)]*.0107;
      const rough=smooth(((calm[a]*(1-u)+calm[a+1]*u)*(1-v)+(calm[a+n]*(1-u)+calm[a+n+1]*u)*v-.4)*4.5);
      const wander=(bend[a]*(1-u)+bend[a+1]*u)*(1-v)+(bend[a+n]*(1-u)+bend[a+n+1]*u)*v;
      let rest=1;
      for(const t of near[a]){
        const q=(weight[a*7+t]*(1-u)+weight[a*7+7+t]*u)*(1-v)+(weight[(a+n)*7+t]*(1-u)+weight[(a+n)*7+7+t]*u)*v;
        if(q<=.02)continue;
        z[k]+=texture(t,x+X,y+Y,rough,wander)*q*rest;
        rest*=1-q;
        if(q>edge&&!type[k])type[k]=t;
        if(rest<.02)break;
      }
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
  // Crater fields are pitted all over with hits too small for the map.
  const o=new Float32Array(9);
  for(let j=Math.floor((Y-9)/23);j*23<Y+w+9;j++){
    for(let i=Math.floor((X-9)/23);i*23<X+w+9;i++){
      if(hash(i,j,124)>.62)continue;
      const x=i*23+hash(i,j,125)*22,y=j*23+hash(i,j,126)*22;
      if(fields(x,y,o)[4]>.55&&o[5]<.5&&o[6]<.5)add(x,y,1.8+hash(i,j,127)**3*5,.5+hash(i,j,128)*.5);
    }
    yield;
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

// Straight cracks between the plates of an ice sheet: where the two nearest centres are equally far. Some are closed.
function cracked(x,y){
  const u=x/29,v=y*tilt/29,i=Math.floor(u),j=Math.floor(v);
  let a=9,b=9,p=0,q=0;
  for(let m=j-1;m<j+2;m++)for(let n=i-1;n<i+2;n++){
    const dx=n+hash(n,m,131)-u,dy=m+hash(n,m,132)-v,d=dx*dx+dy*dy,id=n*7919+m;
    if(d<a){b=a;q=p;a=d;p=id;}else if(d<b){b=d;q=id;}
  }
  return Math.sqrt(b)-Math.sqrt(a)<.055 && hash(p+q,p^q,133)<.55;
}
// specks on the ground of each type: few on lava, dust and ice, many between boulders
const GRAIN=[1,1.3,.35,2.4,1.1,.3,.5];
export function* relief(X,Y,size=CH) {
  const w=size+2*pad,z=new Float32Array(w*w),tone=new Float32Array(w*w),type=new Uint8Array(w*w),list=[];
  yield* hills(X-pad,Y-pad,w,z,tone,type);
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
      const grain=hash(x,y,101),t=type[p];
      value+=grain<.014*GRAIN[t]?-.63:grain>1-.013*GRAIN[t] ? .64 : 0;
      if(t===6){
        // Clear ice is lighter, with a few dark cracks and glints.
        const ice=n118(x,y);
        if(ice>.56)value+=cracked(x,y)?-1.8:grain>.992?2.4:.75;
      }else if(t===3&&hash(x>>1,y>>1,129)>.965)value+=y&1?-1:.9;
      value+=(bayer[(x&3)+4*(y&3)]-7.5)*.005;
      const rgb=palettes[t][Math.max(0,Math.min(7,Math.round(value)))],out=(j*size+i)*4;
      data[out]=rgb>>16;data[out+1]=(rgb>>8)&255;data[out+2]=rgb&255;data[out+3]=255;
    }
    if(!(j&3))yield;
  }
  return im;
}

// ---------- as a worker ----------
// Regions come first: [key, big or null, flat list of x, y, r]. Then every job {id, cx, cy} gives back the pixels of that tile.
if(typeof WorkerGlobalScope!=='undefined'&&globalThis instanceof WorkerGlobalScope){
  const known=new Map();
  setLand(0,(i,j)=>known.get(i+','+j));
  globalThis.onmessage=({data:m})=>{
    if(m.forget)known.clear();
    setLand(m.seed);
    for(const [key,big,flat] of m.regions){
      const craters=[];
      for(let i=0;i<flat.length;i+=3)craters.push({x:flat[i],y:flat[i+1],r:flat[i+2]});
      known.set(key,{big,craters});
    }
    const work=relief(m.cx*CH,m.cy*CH);
    let step;
    do step=work.next();while(!step.done);
    globalThis.postMessage({id:m.id,pixels:step.value.data.buffer},[step.value.data.buffer]);
  };
}
