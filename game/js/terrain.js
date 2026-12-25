// js/terrain.js - Little Moon Farm: the endless ground. Regions, terrain types, ores and boulders all follow from the seed and the coordinates alone
import { grounded, heightMode } from './relief-art.js';
import { gm } from './state.js';
import { LIM, clamp, over } from './core.js';
import { BX, BY, T } from './world.js';

export const RG=400,CH=200,EDGE=10,KEEP=220,CHUNKS=80;
export const TERRAIN=['Open plains','Bright highlands','Dark basalt','Boulder field','Crater field','Dust plains','Frosty lowlands'];
//        ground colour, craters, pebbles, boulders, how many ore patches
const LAND=[[[142,137,156],.27,.1,.03,1],[[172,167,184],.36,.25,.14,1],[[98,93,119],.12,.12,.06,1],[[130,121,136],.22,1,.85,1.1],[[124,119,142],1,.3,.1,1.1],[[171,154,152],.07,.06,.02,.7],[[141,157,185],.16,.35,.05,1.1]];
// how much each terrain favours an ore
const LIKES=[{},{silicon:2.6,quartz:2,iron:.6},{iron:2.6,titanium:2},{copper:2.4,iron:1.3,quartz:1.3},{uranium:2.4,titanium:1.5},{quartz:2.6,silicon:1.5},{ice:7}];
const NEAR={ice:1,iron:2,silicon:2,copper:1,quartz:.4},MIDDLE={ice:1,iron:1,silicon:1,copper:2,titanium:1,quartz:.6},FAR={ice:1,iron:1,silicon:.6,copper:1,titanium:2,uranium:1.2,quartz:.8};

// ---------- numbers from the seed ----------
export const hash=(x,y,c)=>{let h=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(c,1442695041)+gm.HS|0;h=Math.imul(h^h>>>13,1274126177);h=Math.imul(h^h>>>15,-2048144789);return((h^h>>>16)>>>0)/4294967296;};
export function rng(s){s=s|0;return()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
export const noise=(x,y,c)=>{const i=Math.floor(x),j=Math.floor(y);let u=x-i,v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);const a=hash(i,j,c),b=hash(i+1,j,c),d=hash(i,j+1,c),e=hash(i+1,j+1,c);return a+(b-a)*u+(d-a)*v+(a-b-d+e)*u*v;};
const ramp=(a,b,x)=>{const t=clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};

// the landing site: open plains, no ore patches and no boulders
export const fromHome=(x,y)=>Math.hypot(x-280,y-168),atHome=(x,y)=>x>-320&&x<520&&y>-260&&y<460;

// weight of every terrain type at a spot, in the order they are painted over each other; 7 is the line field for rilles and ridges, 8 soft light and shade
export function ground(x,y,o=new Float32Array(9)){const wx=x+(noise(x/310,y/310,1)-.5)*230,wy=y+(noise(x/310,y/310,2)-.5)*230,far=ramp(480,840,fromHome(wx,wy)+(noise(x/230,y/230,12)-.5)*420);
const e=noise(wx/1050,wy/1050,3)*.7+noise(wx/420,wy/420,4)*.3,r=noise(wx/900,wy/900,5)*.7+noise(wx/380,wy/380,6)*.3,f=noise(wx/1250,wy/1250,7)*.72+noise(wx/460,wy/460,8)*.28;
o[0]=1;o[1]=far*ramp(.54,.61,e);o[2]=far*ramp(.46,.39,e);o[3]=far*ramp(.6,.67,r);o[4]=far*ramp(.4,.33,r);o[5]=far*ramp(.37,.31,f);o[6]=far*ramp(.63,.69,f);
o[7]=noise(wx/520,wy/520,9);o[8]=(noise(x/240,y/240,10)-.5)*18+(noise(x/70,y/70,11)-.5)*9;return o;}
const typeOf=o=>{for(let i=6;i>0;i--)if(o[i]>.5)return i;return 0;};
export const terrainAt=(x,y)=>typeOf(ground(x,y));
// blend one number per terrain type by the weights
const blend=(o,n)=>{let v=LAND[0][n];for(let i=1;i<7;i++)v+=(LAND[i][n]-v)*o[i];return v;};
const colour=(o,to,k)=>{for(let c=0;c<3;c++){let v=LAND[0][0][c];for(let i=1;i<7;i++)v+=(LAND[i][0][c]-v)*o[i];to[c][k]=v+o[8];}};

// ---------- regions ----------
const rkey=(rx,ry)=>(ry+8192)*16384+rx+8192,tag=(rx,ry)=>rx+','+ry;
export const regions=new Map();let tick=0;
const seedOf=(rx,ry)=>Math.floor(hash(rx,ry,20)*4294967296);
// a rare great crater; decided from the first numbers of a region, so the map can show it without building the region
export function greatCrater(rx,ry){const rr=rng(seedOf(rx,ry));if(rr()>.075)return null;const x=rx*RG+170+rr()*60,y=ry*RG+130+rr()*140,r=115+rr()*45;return fromHome(x,y)<950?null:{x,y,r,turn:rr()*1.5};}
const ring=(b,x,y)=>Math.hypot(x-b.x,(y-b.y)*1.6)/b.r;

// the patches every farm starts with, at fixed distances from the landing site
function startPatches(){const rr=rng(gm.HS),rg=(a,b)=>a+rr()*(b-a),l=[],loc=v=>(v%RG+RG)%RG,okAt=(x,y,gap)=>!atHome(x,y)&&[loc(x),loc(y)].every(v=>v>78&&v<RG-78)&&l.every(p=>Math.hypot(p.x-x,p.y-y)>gap);
const put=(k,x,y,n,r)=>l.push({k,x,y,n,r}),circle=(k,d0,d1,n=0,r=58)=>{for(let i=0;i<4000;i++){const a=rg(0,6.2832),d=rg(d0,d1),x=280+Math.cos(a)*d,y=168+Math.sin(a)*d;if(okAt(x,y,i<2000?130:90)){put(k,x,y,n||4+(rr()*3|0),r);return;}}};
put('iron',rg(565,610),rg(125,205),6,62);put('silicon',rg(78,260),rg(515,555),6,62);
circle('copper',430,650);circle('copper',500,750);circle('ice',480,720);circle('titanium',700,950);circle('titanium',800,1050);circle('uranium',950,1200);circle('uranium',1050,1300);
for(const [a,b] of [[300,460],[430,640],[600,850],[750,1100],[850,1250]])circle('quartz',a,b,4,40);return l;}

export function newTerrain(){gm.HS=gm.S.map|0;regions.clear();chunks.clear();gm.gridV=(gm.gridV||0)+1;gm.oreV=(gm.oreV||0)+1;gm.START=startPatches();}

function build(rx,ry){const X=rx*RG,Y=ry*RG,big=greatCrater(rx,ry),rr=rng(seedOf(rx,ry)^0x5bd1e995),rg=(a,b)=>a+rr()*(b-a),o=new Float32Array(9),at=(x,y,n)=>blend(ground(x,y,o),n);
const R={rx,ry,x:X,y:Y,big,nodes:[],areas:[],craters:[],obs:[],deco:[],mask:new Uint8Array(2500),used:0};
for(let i=0;i<130;i++){const x=rg(X,X+RG),y=rg(Y,Y+RG),q=rr(),s=rr(),r=q<.05?20+s*24:q<.2?9+s*12:3+s*9;if(rr()<at(x,y,1)&&!(big&&ring(big,x,y)<1.25&&r>8))R.craters.push({x,y,r});}
const put=(k,x,y)=>{const n={k,x:Math.round(x)-8,y:Math.round(y)-6,w:16,h:12,m:k==='ice'?4:3+(rr()*3|0),id:tag(rx,ry)+','+R.nodes.length,a:null,dead:false};
if(n.x<X+EDGE||n.y<Y+EDGE||n.x+n.w>X+RG-EDGE||n.y+n.h>Y+RG-EDGE||R.nodes.some(b=>Math.abs(b.x-n.x)<28&&Math.abs(b.y-n.y)<24))return null;if(big){const e=ring(big,x,y);if(e>.7&&e<1.35)return null;}R.nodes.push(n);return n;};
const patch=(k,cx,cy,n,rad)=>{const ids=[],id=tag(rx,ry)+','+R.areas.length;for(let i=0;i<80&&n>0;i++){const a=rg(0,6.2832),d=Math.sqrt(rr())*rad,x=cx+Math.cos(a)*d,y=cy+Math.sin(a)*d*.8;if(atHome(x,y))continue;const b=put(k,x,y);if(b){n--;if(k!=='ice')b.a=id;ids.push(b.id);}}
if(k!=='ice'&&ids.length)R.areas.push({id,k,x:cx,y:cy,r:rad,ids});};
for(const [x,y] of [[330,232],[372,222],[414,240],[338,276],[382,292],[424,266]])if(Math.floor(x/RG)===rx&&Math.floor(y/RG)===ry)R.nodes.push({k:'ice',x:x-8,y:y-6,w:16,h:12,m:4,id:tag(rx,ry)+','+R.nodes.length,a:null,dead:false});
const spots=[];for(const s of gm.START)if(Math.floor(s.x/RG)===rx&&Math.floor(s.y/RG)===ry){spots.push(s);patch(s.k,s.x,s.y,s.n,s.r);}
const kind=(x,y,rare)=>{const d=fromHome(x,y),odds={...(d<600?NEAR:d<1000?MIDDLE:FAR)};ground(x,y,o);for(let i=1;i<7;i++)for(const k in LIKES[i])if(odds[k])odds[k]*=1+(LIKES[i][k]-1)*o[i];if(rare)for(const k of ['ice','iron','silicon'])delete odds[k];
let q=rr()*Object.values(odds).reduce((a,b)=>a+b,0),k0;for(const k in odds){k0=k;if((q-=odds[k])<0)break;}return k0;};
if(big){spots.push(big);patch(kind(big.x,big.y,1),big.x,big.y,7,58);}
for(let i=0,made=0,want=(2+(rr()<.4))*at(X+200,Y+200,4)-spots.length*.8;i<40&&made<want-.35;i++){const x=rg(X+62,X+RG-62),y=rg(Y+56,Y+RG-56);if(atHome(x,y)||spots.some(p=>Math.hypot(p.x-x,p.y-y)<(p.r>100?p.r*1.35+20:105))||gm.START.some(p=>Math.hypot(p.x-x,p.y-y)<105))continue;made++;spots.push({x,y,r:54});patch(kind(x,y),x,y,3+(rr()*4|0),54);}
// boulders stay clear of the region's edge, of ores and of each other, so there is always a way round them
const free=(b,gap)=>b.x>=X+EDGE&&b.y>=Y+EDGE&&b.x+b.w<=X+RG-EDGE&&b.y+b.h<=Y+RG-EDGE&&!R.nodes.some(n=>over(n,{x:b.x-gap,y:b.y-gap,w:b.w+gap*2,h:b.h+gap*2}))&&!R.obs.some(n=>!n.rim&&over(n,{x:b.x-gap,y:b.y-gap,w:b.w+gap*2,h:b.h+gap*2}));
if(big)for(let a=0;a<6.2832;a+=.13){const u=((a+big.turn)%1.5708)*big.r;if(u<46)continue;const x=big.x+Math.cos(a)*big.r,y=big.y+Math.sin(a)*big.r/1.6,w=14+(rr()*8|0),h=9+(rr()*5|0),b={x:Math.round(x-w/2),y:Math.round(y-h/2),w,h,v:rr()*4|0,t:0,rim:1};b.t=typeOf(ground(x,y,o));if(free(b,8))R.obs.push(b);}
for(let i=0;i<46;i++){const x=rg(X,X+RG),y=rg(Y,Y+RG),q=rr(),w=q<.5?10+(rr()*4|0):q<.86?16+(rr()*6|0):26+(rr()*8|0),h=Math.round(w*.62),v=rr()*4|0;if(rr()>at(x,y,3)||atHome(x,y)||fromHome(x,y)<480||(big&&ring(big,x,y)>.75&&ring(big,x,y)<1.4))continue;const b={x:Math.round(x),y:Math.round(y),w,h,v,t:typeOf(o)};if(free(b,12))R.obs.push(b);}
for(let i=0;i<90;i++){const x=rg(X+5,X+RG-5),y=rg(Y+5,Y+RG-5),v=rr();if(rr()<at(x,y,2))R.deco.push({x:x|0,y:y|0,v,t:typeOf(o)});}
open(R);
for(const a of R.areas){const f=gm.S.fallen[a.id];if(f)a.ids.forEach((id,j)=>{const n=R.nodes[+id.split(',')[2]];if(f[j]&&n){n.x=f[j][0];n.y=f[j][1];}});}
for(const n of R.nodes)n.dead=!!gm.S.cleared?.[n.id]||gm.S.objs.some(b=>b.k!=='miner'&&over(n,b))||gm.S.rooms.some(r=>over(n,{x:BX+r[0]*T,y:BY+r[1]*T,w:T,h:T}));
remask(R);return R;}

const paint=(R,r)=>{for(let y=Math.ceil((r.y-R.y-4)/8);y*8+4<r.y-R.y+r.h;y++)for(let x=Math.ceil((r.x-R.x-4)/8);x*8+4<r.x-R.x+r.w;x++)if(x>=0&&y>=0&&x<50&&y<50)R.mask[y*50+x]=1;};
export function remask(R){R.mask.fill(0);for(const n of R.nodes)if(!n.dead)paint(R,n);for(const b of R.obs)paint(R,b);gm.gridV++;}
// no closed pockets: every free cell must connect to the region's edge, or the boulders around it go
function open(R){for(let turn=0;turn<6&&R.obs.length;turn++){R.mask.fill(0);for(const n of R.nodes)paint(R,n);for(const b of R.obs)paint(R,b);
const m=R.mask,q=[0],seen=new Uint8Array(2500);seen[0]=1;for(let h=0;h<q.length;h++){const c=q[h],i=c%50,go=n=>{if(!seen[n]&&!m[n]){seen[n]=1;q.push(n);}};if(i)go(c-1);if(i<49)go(c+1);if(c>49)go(c-50);if(c<2450)go(c+50);}
const shut=[];for(let c=0;c<2500;c++)if(!m[c]&&!seen[c])shut.push({x:R.x+c%50*8-6,y:R.y+(c/50|0)*8-6,w:20,h:20});if(!shut.length)return;R.obs=turn<5?R.obs.filter(b=>!shut.some(s=>over(s,b))):[];}}

export function region(rx,ry){const k=rkey(rx,ry);let R=regions.get(k);if(!R){R=build(rx,ry);regions.set(k,R);if(regions.size>KEEP){const old=[...regions].sort((a,b)=>a[1].used-b[1].used);for(let i=0;i<40;i++)if(old[i][1]!==R)regions.delete(old[i][0]);}}R.used=++tick;return R;}
export const regionAt=(x,y)=>region(Math.floor(clamp(x,-LIM,LIM)/RG),Math.floor(clamp(y,-LIM,LIM)/RG));

// ores and boulders touching a rectangle; both always lie inside their own region
export function inRegions(r,fn){for(let y=Math.floor(r.y/RG);y<=Math.floor((r.y+r.h)/RG);y++)for(let x=Math.floor(r.x/RG);x<=Math.floor((r.x+r.w)/RG);x++)if(Math.abs(x*RG)<=LIM&&Math.abs(y*RG)<=LIM)fn(region(x,y));}
export function nodesIn(r){const l=[];inRegions(r,R=>{for(const n of R.nodes)if(!n.dead&&over(n,r))l.push(n);});return l;}
export function obsIn(r){const l=[];inRegions(r,R=>{for(const b of R.obs)if(over(b,r))l.push(b);});return l;}

// an ore or patch by its key: region x, region y, number
const byKey=(id,l)=>{const [x,y,i]=String(id).split(',').map(Number);return Number.isInteger(x)&&Number.isInteger(y)&&Math.abs(x)<8000&&Math.abs(y)<8000?region(x,y)[l][i]:undefined;};
export const node=id=>byKey(id,'nodes'),area=id=>byKey(id,'areas'),homeOf=n=>{const [x,y]=n.id.split(',').map(Number);return region(x,y);};

// ---------- painting the ground ----------
// a chunk starts as a rough coloured tile and gets its detail over a few frames
export const chunks=new Map();const ckey=(cx,cy)=>(cy+16384)*32768+cx+16384,N=26;
export function chunkAt(cx,cy,make){const k=ckey(cx,cy);let c=chunks.get(k);if(c){chunks.delete(k);chunks.set(k,c);return c;}if(!make)return null;
const f=[0,1,2,3,4,5,6,7].map(()=>new Float32Array(N*N)),o=new Float32Array(9),cv=document.createElement('canvas'),bigs=[];for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const b=greatCrater(Math.floor(cx*CH/RG)+i,Math.floor(cy*CH/RG)+j);if(b)bigs.push(b);}
for(let j=0;j<N;j++)for(let i=0;i<N;i++){const q=j*N+i;ground(cx*CH+i*8,cy*CH+j*8,o);colour(o,f,q);f[3][q]=o[7];const line=bigs.some(b=>ring(b,cx*CH+i*8,cy*CH+j*8)<1.15)?0:1;f[4][q]=o[1]*line;f[5][q]=o[2]*line;f[6][q]=o[5];f[7][q]=o[6];}
cv.width=cv.height=25;const x=cv.getContext('2d'),im=x.createImageData(25,25);for(let j=0;j<25;j++)for(let i=0;i<25;i++){const q=j*N+i,d=(j*25+i)*4;im.data[d]=f[0][q];im.data[d+1]=f[1][q];im.data[d+2]=f[2][q];im.data[d+3]=255;}x.putImageData(im,0,0);
c={cx,cy,cv,done:false,f,row:0,im:null};chunks.set(k,c);if(chunks.size>CHUNKS)chunks.delete(chunks.keys().next().value);return c;}

const line=new Float32Array(8*N);
function rows(c,to){const D=c.im.data,X0=c.cx*CH,Y0=c.cy*CH,f=c.f;for(let v=c.row;v<to;v++){const j=Y0+v,q=(v>>3)*N,t=(v&7)/8;for(let a=0;a<8;a++)for(let i=0;i<N;i++)line[a*N+i]=f[a][q+i]+(f[a][q+i+N]-f[a][q+i])*t;
for(let u=0;u<CH;u++){const i=X0+u,s=u>>3,w=(u&7)/8,L=a=>line[a+s]+(line[a+s+1]-line[a+s])*w,n=hash(i,j,0);let m=n>.9?8:n<.1?-7:0;const rl=L(3*N)-.5,al=rl<0?-rl:rl;
if(al<.03){const low=L(5*N),up=L(4*N);if(low>.4||up>.4){const p=q+s,z=f[3],slope=Math.hypot(z[p+1]-z[p],z[p+N]-z[p])/8,e=al/(slope*clamp((slope-.0007)/.0007,.01,1));if(low>.4)m+=e<4?-34:e<5.6?(rl>0?26:-14):0;else m+=e<2.2?20:e<5?(rl>0?-24:9):0;}}
const dust=L(6*N);if(dust>.2&&Math.sin(j*.55+Math.sin(i*.034)*2.4+Math.sin(i*.011+j*.02)*3)>.62)m-=9*dust;
const ice=L(7*N),k=(v*CH+u)*4;let r=L(0)+m,g=L(N)+m,b=L(2*N)+m;if(ice>.15&&n>.5&&n<.5+.05*ice){r+=48;g+=52;b+=46;}D[k]=r;D[k+1]=g;D[k+2]=b;D[k+3]=255;}}c.row=to;}

// Paint from undisturbed ground so even the lightest floor completely buries older rims.
// All measurements (including the broken lip and ejecta) are in world pixels.
export function paintCraters(im,X,Y){
  const {width:w,height:h,data:D}=im,base=D.slice(),list=[];
  const add=a=>{
    const reach=a.r*1.45+6;
    if(a.x+reach>=X&&a.x-reach<X+w&&a.y+reach>=Y&&a.y-reach<Y+h)list.push(a);
  };
  // Even the largest impact and its chips reach less than one region away.
  for(let y=Math.floor(Y/RG)-1;y<=Math.floor((Y+h-1)/RG)+1;y++)
    for(let x=Math.floor(X/RG)-1;x<=Math.floor((X+w-1)/RG)+1;x++){
      const R=region(x,y);
      if(R.big)add(R.big);
      for(const a of R.craters)add(a);
    }
  // Large basins are oldest. Smaller impacts cut into them, even across region edges.
  list.sort((a,b)=>b.r-a.r);
  const shade=(x,y,d)=>{
    const k=((y-Y)*w+x-X)*4;
    D[k]=base[k]+d; D[k+1]=base[k+1]+d; D[k+2]=base[k+2]+d*.83;
  };
  for(const a of list){
    const cx=Math.round(a.x),cy=Math.round(a.y),r=a.r;
    const variant=hash(cx,cy,31),depth=.21+variant*.23;
    const squash=r>50?1.6:1.47+.32*hash(cx,cy,30);
    const facets=Math.min(24,r*.42);
    const lip=Math.max(1.25,r*.115),outer=r+lip*2.2;
    const right=Math.min(X+w,cx+outer),bottom=Math.min(Y+h,cy+outer/squash);
    for(let y=Math.max(Y,Math.ceil(cy-outer/squash));y<bottom;y++){
      const v=(y-cy)*squash;
      for(let x=Math.max(X,Math.ceil(cx-outer));x<right;x++){
        const u=x-cx,d=Math.sqrt(u*u+v*v);
        if(d>outer)continue;
        // Project onto the rim to keep each facet coherent along the slope.
        const scale=facets/(d||1);
        const facet=hash(cx+Math.round(u*scale),cy+Math.round(v*scale),32);
        const chip=hash(x>>1,y>>1,33);
        const edge=(d-r)/lip+(facet-.5)*.72+(chip-.5)*.26;
        const light=(-u*.6-v*.8)/(d||1);
        let tone;
        if(edge>1.45+facet*.7)continue;
        if(edge>.55){
          // The raised bank casts a short shadow to the lower right.
          tone=light<-.32?(edge<1.24?-25:-12):light>.35?12:4;
        }else if(edge>-.35){
          tone=light>.14?54:light<-.6?14:32;
          if(facet<.29)tone-=19;
        }else{
          // Sun from the upper left. The offset sunlit floor leaves a crescent in shade.
          const dx=u-r*depth*.6,dy=v-r*depth*.8;
          const floor=Math.sqrt(dx*dx+dy*dy)/r+(chip-.5)*.035;
          if(edge>-1.65&&light<-.18)tone=edge>-.92?31:4;
          else if(floor>.85)tone=edge>-.96?-57:floor>1?-47:-38;
          else tone=floor>.74?-26:-15;
        }
        shade(x,y,tone);
      }
    }
    // Chips have a one-pixel highlight and a short foot, never a collision box.
    const count=r<7?1:r<14?2:r<50?5:17;
    for(let i=0;i<count;i++){
      const angle=variant*6.28+i*2.4,dist=r*(1.22+.2*hash(cx,cy,40+i))+2;
      const x=cx+Math.round(Math.cos(angle)*dist),y=cy+Math.round(Math.sin(angle)*dist/squash);
      const size=r<10?1:2+(hash(cx,cy,60+i)>.5);
      for(let j=0;j<=size/2+0.5;j++)for(let k=0;k<size+(j>0);k++){
        const u=x+k,v=y+j;
        if(u>=X&&v>=Y&&u<X+w&&v<Y+h)shade(u,v,j===0?39:j===1?-35:-15);
      }
    }
  }
}

const PEB=[['#6f6474','#aaa4bb'],['#8d879f','#dcd7e6'],['#3f3a55','#7a7491'],['#5f5463','#a09aae'],['#5b5570','#9d97b0'],['#8a7674','#cdb8b2'],['#69bddf','#effcff']];
function pebbles(c){const x=c.cv.getContext('2d'),X=c.cx*CH,Y=c.cy*CH;for(const d of region(Math.floor(X/RG),Math.floor(Y/RG)).deco){const u=d.x-X,v=d.y-Y;if(u<-6||v<-6||u>CH+6||v>CH+6)continue;const [a,b]=PEB[d.t];
if(d.t===6&&d.v<.6){x.fillStyle=a;x.fillRect(u,v,1,3);x.fillRect(u+2,v+1,1,2);x.fillStyle=b;x.fillRect(u,v-1,1,2);continue;}const w=d.v<.5?2:d.v<.85?3:5,h=w>3?3:2;x.fillStyle='#1d183055';x.fillRect(u,v+h,w+1,1);x.fillStyle=a;x.fillRect(u,v,w,h);x.fillStyle=b;x.fillRect(u,v,w-1,1);}}

// work on a chunk until the clock runs out; true once it is finished
export function paintChunk(c,until){if(c.done)return true;if(!c.im)c.im=new ImageData(CH,CH);while(c.row<CH){rows(c,Math.min(CH,c.row+20));if(performance.now()>until)return false;}
paintCraters(c.im,c.cx*CH,c.cy*CH);const cv=document.createElement('canvas');cv.width=cv.height=CH;cv.getContext('2d').putImageData(c.im,0,0);c.cv=cv;pebbles(c);c.done=true;c.im=c.f=null;return true;}

// ---------- boulders ----------
const ROCK=[['#4f4860','#6f6474','#857a88','#aaa4bb'],['#6d6886','#8d879f','#a9a3b8','#d9d3e6'],['#2b2640','#443e56','#5b5570','#7f7998'],['#4a4050','#6b5a68','#857480','#aa9aa4'],['#47425e','#625c78','#7f7998','#a49eb6'],['#6b5a5c','#8a7674','#a8928e','#cdb8b2'],['#4d6480','#7390ac','#93b2ca','#d9f0fa']],stones={};
export function stone(b){const k=[b.w,b.h,b.v,b.t].join();if(stones[k])return stones[k];const up=Math.round(b.h*.3)+2,H=b.h+up,c=document.createElement('canvas');c.width=b.w+4;c.height=H+3;const x=c.getContext('2d'),q=rng(b.v*977+b.w*31+b.t),col=ROCK[b.t],lean=(q()-.5)*b.w*.2;
if(!heightMode){x.fillStyle='#1d183055';x.fillRect(1,H-2,b.w+3,4);}for(let j=0;j<H;j++){const t=j/(H-1),half=Math.min(b.w/2,b.w/2*Math.sqrt(1-Math.pow(1-Math.min(1,t*1.5+.1),2.4)))-(j>H-3?1:0),m=1+b.w/2+lean*(1-t),l=Math.max(1,Math.round(m-half+(q()<.3?1:0))),r=Math.min(b.w+1,Math.round(m+half));
x.fillStyle=col[1];x.fillRect(l,j,r-l,1);x.fillStyle=col[0];const s=Math.round((r-l)*(.22+t*.2));x.fillRect(r-s,j,s,1);x.fillStyle=col[2];x.fillRect(l,j,Math.round((r-l)*(.55-t*.4)),1);if(t<.32){x.fillStyle=col[3];x.fillRect(l+1,j,Math.max(1,Math.round((r-l)*.4)),1);}}
x.fillStyle=col[0];for(let i=0;i<b.w/7;i++)x.fillRect(3+q()*(b.w-5)|0,up*.8+q()*(b.h-3)|0,2+(q()*3|0),1);return stones[k]={c:heightMode?grounded(c,c.width,H,{rock:true,buried:b.v===2}):c,up};}

// ---------- colours for the map ----------
const GREY=[88,124,46,72,60,104,142];
// one map tile: s world units per pixel, 50 x 50 pixels, seen(x,y) says where the player has been
export function mapTile(X,Y,s,seen,any){const M=11,o=new Float32Array(9),f=Array.from({length:9},()=>new Float32Array(M*M)),col=[0,1,2].map(()=>new Float32Array(M*M));for(let j=0;j<M;j++)for(let i=0;i<M;i++){ground(X+i*5*s,Y+j*5*s,o);for(let a=0;a<9;a++)f[a][j*M+i]=o[a];colour(o,col,j*M+i);}
const im=new ImageData(50,50),D=im.data,bigs=[],n=s*50/RG;for(let b=-1;b<=n;b++)for(let a=-1;a<=n;a++){const g=greatCrater(Math.floor(X/RG)+a,Math.floor(Y/RG)+b);if(g)bigs.push(g);}
for(let j=0;j<50;j++)for(let i=0;i<50;i++){const q=(j/5|0)*M+(i/5|0),u=i%5/5,v=j%5/5,at=l=>{const a=l[q],b=l[q+1],c=l[q+M];return a+(b-a)*u+(c-a)*v+(a-b-c+l[q+M+1])*u*v;},x=X+(i+.5)*s,y=Y+(j+.5)*s,k=(j*50+i)*4;let r,g,b,e=9;for(const c of bigs)e=Math.min(e,ring(c,x,y));
if(any&&seen(x,y)){r=at(col[0]);g=at(col[1]);b=at(col[2]);const h=hash(x|0,y|0,0);if(h<.08){r-=14;g-=14;b-=12;}const l=Math.abs(at(f[7])-.5);if(l<.02&&at(f[2])>.4){r-=26;g-=26;b-=22;}if(e<1.1){const d=e>.9?34:-26;r+=d;g+=d;b+=d;}}
else{let t=0;for(let a=6;a>0;a--)if(at(f[a])>.5){t=a;break;}g=GREY[t]*.68;if(e<1.1)g+=e>.9?26:-12;r=g*.98;b=g*1.12;}D[k]=r;D[k+1]=g;D[k+2]=b;D[k+3]=255;}
return im;}
