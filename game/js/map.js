// js/map.js - Little Moon Farm: what has been explored, and the map window with panning and zooming
import { gm } from './state.js';
import { $, LIM, clamp, setHTML } from './core.js';
import { ITEMN, MCOL, ORES, up } from './data.js';
import { BX, BY, PADR, T, rocketRect, rocketDown } from './world.js';
import { P, V, homeTime, leftOf } from './sim.js';
import { RG, TERRAIN, mapTile, region, terrainAt } from './terrain.js';
import { isOn } from './ui.js';
import { driving, secondsLeft } from './buggy.js';

// ---------- explored land ----------
// gm.S.seen holds one entry per region: 1 when all of it is known, else 16 hex digits, one bit per 50 x 50 units
const CELL=50,SIGHT=[215,165],sheets=new Map(),spot=new Map();let owner=null;
function sheet(k){if(owner!==gm.S){sheets.clear();spot.clear();owner=gm.S;gm.seenV++;}let b=sheets.get(k);if(!b){const s=gm.S.seen[k];b=new Uint8Array(8);if(s)for(let i=0;i<8;i++)b[i]=s===1?255:parseInt(s.slice(i*2,i*2+2),16);if(sheets.size>600)sheets.clear();sheets.set(k,b);}return b;}
export function seenAt(x,y){const rx=Math.floor(x/RG),ry=Math.floor(y/RG),k=rx+','+ry,s=gm.S.seen[k];return s===1||!!s&&!!(sheet(k)[Math.floor((y-ry*RG)/CELL)]>>Math.floor((x-rx*RG)/CELL)&1);}

// land around someone becomes known; does nothing until they have moved a bit
export function reveal(e){const at=Math.floor(e.x/20)+','+Math.floor(e.y/20);if(owner===gm.S&&spot.get(e)===at)return;const dirty=new Set();for(let y=Math.floor((e.y-SIGHT[1])/CELL);y*CELL<e.y+SIGHT[1];y++)for(let x=Math.floor((e.x-SIGHT[0])/CELL);x*CELL<e.x+SIGHT[0];x++){if(Math.hypot((x*CELL+25-e.x)/SIGHT[0],(y*CELL+25-e.y)/SIGHT[1])>1)continue;
const rx=Math.floor(x/8),ry=Math.floor(y/8),k=rx+','+ry;if(gm.S.seen[k]===1)continue;const b=sheet(k),m=1<<x-rx*8,j=y-ry*8;if(!(b[j]&m)){b[j]|=m;dirty.add(k);}}
sheet('0,0');spot.set(e,at);for(const k of dirty){const b=sheet(k);gm.S.seen[k]=b.every(v=>v===255)?1:[...b].map(v=>v.toString(16).padStart(2,'0')).join('');}if(dirty.size)gm.seenV++;}
export function look(){if(!gm.S.landed)return;reveal(P);if(up('rover'))reveal(V);}

// ---------- the window ----------
// z is screen pixels per world unit; x, y is the middle of the map
const M={x:0,y:0,z:.13,open:false},ZMIN=.022,ZMAX=.7,tiles=new Map();let base=0;
const centre=()=>{M.x=P.x;M.y=P.y;},keep=()=>{M.x=clamp(M.x,-LIM,LIM);M.y=clamp(M.y,-LIM,LIM);};
export const mapView=()=>M;
export function mapZoom(f,sx=0,sy=0){const z=clamp(M.z*f,ZMIN,ZMAX);M.x+=sx/M.z-sx/z;M.y+=sy/M.z-sy/z;M.z=z;keep();}

// level 0 tiles cover one region, level 1 tiles sixteen; both are 50 pixels wide
function tile(l,tx,ty,until){const k=l+':'+tx+','+ty,n=l?4:1,s=l?32:8;let t=tiles.get(k);if(t){tiles.delete(k);tiles.set(k,t);if(t.v===gm.seenV&&t.o===gm.oreV)return t;}
if(!t||t.o!==gm.oreV||t.sig!==sig(tx,ty,n)){if(performance.now()>until)return t;const any=sig(tx,ty,n),c=t?t.c:document.createElement('canvas'),ores=[];if(!t)c.width=c.height=50;const x=c.getContext('2d');x.putImageData(mapTile(tx*n*RG,ty*n*RG,s,seenAt,!!any.replace(/,/g,'')),0,0);
if(any)for(let j=0;j<n;j++)for(let i=0;i<n;i++){const rx=tx*n+i,ry=ty*n+j;if(!gm.S.seen[rx+','+ry])continue;const R=region(rx,ry);for(const o of R.nodes)if(!o.dead&&seenAt(o.x+8,o.y+6))ores.push(o);if(!l)for(const b of R.obs)if(seenAt(b.x+b.w/2,b.y+b.h/2)){x.fillStyle='#4b4560';x.fillRect((b.x-R.x)/8|0,(b.y-R.y)/8|0,Math.max(1,b.w/8|0),1);x.fillStyle='#c5bfd2';x.fillRect((b.x-R.x)/8|0,((b.y-R.y)/8|0)-1,Math.max(1,b.w/8|0),1);}}
t={c,ores,sig:any};tiles.delete(k);tiles.set(k,t);if(tiles.size>900)tiles.delete(tiles.keys().next().value);}
t.v=gm.seenV;t.o=gm.oreV;return t;}
const sig=(tx,ty,n)=>{let s='';for(let j=0;j<n;j++)for(let i=0;i<n;i++)s+=(gm.S.seen[(tx*n+i)+','+(ty*n+j)]||'')+',';return s;};

export function drawMap(){if(!isOn('map')){M.open=false;return;}if(!M.open){M.open=true;centre();if(M.S!==gm.S){M.S=gm.S;tiles.clear();M.z=.13;}}
const c=$('mapc'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;const d=Math.min(2,window.devicePixelRatio||1),W=Math.round(w*d),Hh=Math.round(h*d);if(c.width!==W||c.height!==Hh){c.width=W;c.height=Hh;}
const x=c.getContext('2d'),z=M.z,X=v=>Math.round(((v-M.x)*z+w/2)*d),Y=v=>Math.round(((v-M.y)*z+h/2)*d),until=performance.now()+6,l=z<.062?1:0,n=(l?4:1)*RG,all=[];if(base!==gm.HS){base=gm.HS;tiles.clear();}
x.imageSmoothingEnabled=false;x.fillStyle='#2b2838';x.fillRect(0,0,W,Hh);
for(let ty=Math.floor((M.y-h/2/z)/n);ty*n<M.y+h/2/z;ty++)for(let tx=Math.floor((M.x-w/2/z)/n);tx*n<M.x+w/2/z;tx++){const t=tile(l,tx,ty,until);if(!t){continue;}const a=X(tx*n),b=Y(ty*n);x.drawImage(t.c,a,b,X(tx*n+n)-a,Y(ty*n+n)-b);all.push(t);}
// markers keep a readable size at every zoom
const B=(u,v,s,col,edge=1)=>{const q=Math.round(s*d);if(u<-q||v<-q||u>W+q||v>Hh+q)return;if(edge){const e=Math.round(d);x.fillStyle='#17132a';x.fillRect(u-(q>>1)-e,v-(q>>1)-e,q+2*e,q+2*e);}x.fillStyle=col;x.fillRect(u-(q>>1),v-(q>>1),q,q);};
const os=clamp(z*18,2,7);for(const t of all)for(const o of t.ores)B(X(o.x+8),Y(o.y+6),os,leftOf(o)?MCOL[o.k][0]:'#77728f',z>.1);
for(const [a,b] of gm.S.rooms){const u=X(BX+a*T),v=Y(BY+b*T),q=Math.max(3*d,X(BX+a*T+T)-u);x.fillStyle='#e6a068';x.fillRect(u,v,q,q);}
for(const o of gm.S.objs)if(o.k!=='beacon'&&o.k!=='shelter')B(X(o.x+o.w/2),Y(o.y+o.h/2),clamp(z*o.w,2,14),'#ffe08a',0);
for(const o of gm.S.salv)B(X(o.x+7),Y(o.y+5),5,'#d9a968');
for(const o of gm.S.objs)if(o.k==='shelter')B(X(o.x+22),Y(o.y+8),7,'#e6a068');else if(o.k==='beacon')B(X(o.x+4),Y(o.y),6,'#ff8a80');
if(rocketDown()||up('pad')){const r=rocketDown()?rocketRect():PADR;B(X(r.x+r.w/2),Y(r.y+r.h/2),7,'#d8434e');}
if(gm.S.buggy&&P.in!=='buggy')B(X(gm.S.buggy.x),Y(gm.S.buggy.y),7,'#ff9a5a');
const px=X(P.x),py=Y(P.y),on=Math.sin(gm.clock*6)>0;B(px,py,10,'#17132a');B(px,py,6,on?'#ffffff':'#ff8f5b',0);
// off the map: a small pointer at the edge
if(px<0||py<0||px>W||py>Hh){const u=clamp(px,8*d,W-8*d),v=clamp(py,8*d,Hh-8*d);B(u,v,8,on?'#ffffff':'#ff8f5b');}}

export function mapPanel(){const key=(c,t)=>`<span><i style="background:${c}"></i>${t}</span>`,air=Math.max(0,Math.ceil(gm.oxy));
setHTML($('mapinfo'),`<p>You are on: ${TERRAIN[terrainAt(P.x,P.y)].toLowerCase()}. ${driving()?`The buggy can drive for about ${secondsLeft()}s more.`:`Suit air ${air}s, walking home takes about ${Math.ceil(homeTime())}s.`}</p><div class="key">${['ice',...ORES].map(k=>key(MCOL[k][0],ITEMN[k])).join('')}${key('#e6a068','Base')}${key('#d8434e','Rocket')}${gm.S.objs.some(o=>o.k==='beacon')?key('#ff8a80','Beacon'):''}${gm.S.buggy?key('#ff9a5a','Buggy'):''}${key('#ffe08a','Placed things')}${key('#fff','You')}${key('#55525f','Not visited')}</div><p><small>${gm.touchy?'Drag to look around, pinch to zoom, tap to go there.':'Drag to look around, scroll to zoom, click to go there.'}</small></p>`);}

// drag, wheel, pinch and buttons. A press that moved is never a walk
export function wireMap(go){const c=$('mapc'),pts=new Map();let moved=false,gap=0;
const at=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2];},two=()=>{const [a,b]=[...pts.values()];return[Math.max(10,Math.hypot(a.x-b.x,a.y-b.y)),(a.x+b.x)/2,(a.y+b.y)/2];};
c.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();if(!pts.size)moved=false;const [x,y]=at(e);pts.set(e.pointerId,{x,y,x0:x,y0:y});try{c.setPointerCapture(e.pointerId);}catch(z){}if(pts.size>1){moved=true;gap=two();}});
c.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const [x,y]=at(e),dx=x-p.x,dy=y-p.y;if(pts.size===1){if(!moved&&Math.hypot(x-p.x0,y-p.y0)<(e.pointerType==='mouse'?5:9))return;moved=true;p.x=x;p.y=y;M.x-=dx/M.z;M.y-=dy/M.z;keep();return;}
p.x=x;p.y=y;const q=two();M.x-=(q[1]-gap[1])/M.z;M.y-=(q[2]-gap[2])/M.z;mapZoom(q[0]/gap[0],q[1],q[2]);gap=q;});
const end=(e,tap)=>{const p=pts.get(e.pointerId);if(!p)return;pts.delete(e.pointerId);if(pts.size>1)gap=two();if(tap&&!moved&&!pts.size)go(M.x+p.x0/M.z,M.y+p.y0/M.z);};
c.addEventListener('pointerup',e=>end(e,true));c.addEventListener('pointercancel',e=>end(e,false));
c.addEventListener('wheel',e=>{e.preventDefault();mapZoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-120,120)*.002),...at(e));},{passive:false});
$('mapin').onclick=()=>mapZoom(1.6);$('mapout').onclick=()=>mapZoom(1/1.6);$('mapme').onclick=()=>{centre();};}
