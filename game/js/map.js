// js/map.js - Little Moon Farm: what has been explored, and the map view: the game seen from further away, with static over unvisited land
import { gm } from './state.js';
import { $, LIM, clamp, setHTML } from './core.js';
import { ITEMN, MCOL, ORES, SPR, ic, kindOf, spr, up } from './data.js';
import { BX, BY, PADR, T, baseC, indoors, rocketRect, rocketDown } from './world.js';
import { P, homeTime, leftOf } from './sim.js';
import { CH, RG, TERRAIN, oresOf, terrainAt } from './terrain.js';
import { FINE, ROUGH, chunkSeen, fineTile, landRest, landStats, landStep, roughTile, seenMore, wanted } from './land.js';
import { size, zlim } from './render.js';
import { isOn, panel } from './ui.js';
import { driving, secondsLeft } from './buggy.js';
import { driven, infoOf, vehicles } from './vehicles.js';
import { timeText } from './time.js';
import { fieldsOf } from './scout.js';
import { hasMarks, marks, openMark, placingMark, showMark, tapMarks } from './marks.js';

// ---------- explored land ----------
// gm.S.seen holds one entry per region: 1 when all of it is known, 2 when the scout has scanned it as well, else 16 hex digits, one bit per 50 x 50 units
const CELL=50,SCANNED=2,whole=s=>s===1||s===SCANNED,SIGHT=[215,165],sheets=new Map(),spot=new Map();let owner=null;
function sheet(k){if(owner!==gm.S){sheets.clear();spot.clear();owner=gm.S;gm.seenV++;}let b=sheets.get(k);if(!b){const s=gm.S.seen[k];b=new Uint8Array(8);if(s)for(let i=0;i<8;i++)b[i]=whole(s)?255:parseInt(s.slice(i*2,i*2+2),16);if(sheets.size>600)sheets.clear();sheets.set(k,b);}return b;}
export function seenAt(x,y){const rx=Math.floor(x/RG),ry=Math.floor(y/RG),k=rx+','+ry,s=gm.S.seen[k];return whole(s)||!!s&&!!(sheet(k)[Math.floor((y-ry*RG)/CELL)]>>Math.floor((x-rx*RG)/CELL)&1);}

// land around someone becomes known; does nothing until they have moved a bit
export function reveal(e){const at=Math.floor(e.x/20)+','+Math.floor(e.y/20);if(owner===gm.S&&spot.get(e)===at)return;const dirty=new Set();for(let y=Math.floor((e.y-SIGHT[1])/CELL);y*CELL<e.y+SIGHT[1];y++)for(let x=Math.floor((e.x-SIGHT[0])/CELL);x*CELL<e.x+SIGHT[0];x++){if(Math.hypot((x*CELL+25-e.x)/SIGHT[0],(y*CELL+25-e.y)/SIGHT[1])>1)continue;
const rx=Math.floor(x/8),ry=Math.floor(y/8),k=rx+','+ry;if(whole(gm.S.seen[k]))continue;const b=sheet(k),m=1<<x-rx*8,j=y-ry*8;if(!(b[j]&m)){b[j]|=m;dirty.add(k);}}
sheet('0,0');spot.set(e,at);for(const k of dirty){const b=sheet(k);gm.S.seen[k]=b.every(v=>v===255)?1:[...b].map(v=>v.toString(16).padStart(2,'0')).join('');seenMore(k);}if(dirty.size)gm.seenV++;}
// what the scanner of the scout does with one region, see scout.js
export const scanned=(rx,ry)=>gm.S.seen[rx+','+ry]===SCANNED;
export function scanRegion(rx,ry){const k=rx+','+ry;gm.S.seen[k]=SCANNED;sheets.delete(k);seenMore(k);gm.seenV++;}
export function look(){if(!gm.S.landed)return;reveal(P);}

// ---------- the map view ----------
// The map is the game itself, seen from further away. z is screen pixels per world unit; x, y is the middle.
// Close by, the game draws the land as always (gm.mapLive) and this canvas only adds what hides unvisited land.
// Further out this canvas shows painted land at half size, and rough tiles of whole regions beyond that.
const M={x:0,y:0,z:.4,open:false,follow:true,key:null,from:0,t:0,last:.4,shut:false,lit:null,glow:0},ZMIN=.022,DETAIL=.25,LIVE=7e5;let base=0,missing=0;
const centre=()=>{M.x=P.x;M.y=P.y;M.follow=true;},keep=()=>{M.x=clamp(M.x,-LIM,LIM);M.y=clamp(M.y,-LIM,LIM);};
const gameScale=()=>{const r=$('stage').getBoundingClientRect();return r.width?zlim(r)[0]:3;};
export const mapView=()=>M;
// opens the map at this place instead of around the astronaut, with the card of beacon i when there is one
export function mapTo(x,y,i=-1){panel('map');M.goal={x,y};if(i>=0)showMark(i);}
// missing: how many tiles and regions of the last picture were not there yet
export const mapStats=()=>({missing,...landStats()});
export function mapZoom(f,sx=0,sy=0){if(M.shut)return;M.t=0;M.goal=null;const z=clamp(M.z*f,ZMIN,gameScale()*2);if(!M.follow||sx||sy){M.x+=sx/M.z-sx/z;M.y+=sy/M.z-sy/z;}if(sx||sy)M.follow=false;M.z=z;keep();}

// How far every spot of a region is from unvisited land, up to 24 units, in 64 x 64 steps; 0 is unvisited. null when nothing there is known
const DS=RG/64,REACH=24,edges=new Map();
function edge(rx,ry){if(!gm.S.seen[rx+','+ry])return null;const k=rx+','+ry,e=edges.get(k);if(e&&e.v===gm.seenV)return e.d;let sig='';for(let b=-1;b<2;b++)for(let a=-1;a<2;a++)sig+=(gm.S.seen[(rx+a)+','+(ry+b)]||0)+'/';if(e&&e.sig===sig){e.v=gm.seenV;return e.d;}
const on=new Uint8Array(100),d=new Uint8Array(4096);for(let b=-1;b<9;b++)for(let a=-1;a<9;a++)on[(b+1)*10+a+1]=seenAt(rx*RG+a*CELL+25,ry*RG+b*CELL+25)?1:0;
for(let j=0;j<64;j++)for(let i=0;i<64;i++){const x=(i+.5)*DS,y=(j+.5)*DS,a=i>>3,b=j>>3;if(!on[(b+1)*10+a+1])continue;let m=REACH;for(let v=-1;v<2;v++)for(let u=-1;u<2;u++){if(on[(b+v+1)*10+a+u+1])continue;const X=(a+u)*CELL,Y=(b+v)*CELL;m=Math.min(m,Math.hypot(Math.max(X-x,0,x-X-CELL),Math.max(Y-y,0,y-Y-CELL)));}d[j*64+i]=Math.max(1,Math.ceil(m));}
if(edges.size>1500)edges.clear();edges.set(k,{v:gm.seenV,sig,d});return d;}

// unvisited land: coarse static that sticks to the ground and flickers a little, with a ragged edge
const NOISE=[0x1b1826,0x211d2d,0x262233,0x2b2739,0x312c40,0x383349,0x454058],NP=4,fogC=document.createElement('canvas');let fogI=null;
const spin=(a,b)=>{let h=Math.imul(a,374761393)+Math.imul(b,668265263)|0;h=Math.imul(h^h>>>13,1274126177);return(h^h>>>16)>>>0;};
function fog(x,w,h,d){const z=M.z,W=Math.ceil(w/NP)+2,Hh=Math.ceil(h/NP)+2;if(fogC.width!==W||fogC.height!==Hh||!fogI){fogC.width=W;fogC.height=Hh;fogI=fogC.getContext('2d').createImageData(W,Hh);}
const px=new Uint32Array(fogI.data.buffer),s=NP/z,i0=Math.floor((M.x*z-w/2)/NP),j0=Math.floor((M.y*z-h/2)/NP),now=gm.clock*7|0;let lx=null,ly=null,e=null;
for(let j=0;j<Hh;j++){const y=(j0+j+.5)*s,ry=Math.floor(y/RG),v=(y-ry*RG)/DS|0;for(let i=0;i<W;i++){const X=(i0+i+.5)*s,rx=Math.floor(X/RG);if(rx!==lx||ry!==ly){lx=rx;ly=ry;e=edge(rx,ry);}
const k=j*W+i,q=e?e[v*64+((X-rx*RG)/DS|0)]:0,r=spin(i0+i,j0+j);if(q&&q>=REACH||q&&q*z>(r>>>8&15)*1.1+1){px[k]=0;continue;}
const t=(r&15)===(now+(r>>>4&15)&15)?spin(r,now):r,c=NOISE[Math.min(t%7,(t>>>5)%7+(t>>>9)%2)];px[k]=0xff000000|(c&255)<<16|c&0xff00|c>>16;}}
fogC.getContext('2d').putImageData(fogI,0,0);x.drawImage(fogC,Math.round((i0*NP-M.x*z+w/2)*d),Math.round((j0*NP-M.y*z+h/2)*d),W*NP*d,Hh*NP*d);}

// Opening and closing move the camera in screen steps that feel even at every zoom: the scale changes by a factor, slow at both ends.
const OPEN=.28,ease=q=>q*q*(3-2*q),fingers=new Map();
// Reduce shake in Settings (gm.S.steady) or the system asks for less motion; gm.still overrules both, see state.js
const still=()=>gm.still??(!!gm.S.steady||matchMedia('(prefers-reduced-motion: reduce)').matches);
// what the game looks at without the map: the astronaut, or the lander while they are still inside
const aim=high=>gm.S.stepped?[P.x,P.y-10]:[108,150-high*.12];
// the game has its camera back. keep: something is being placed, and the view stays with that
function leave(keep){if(!gm.mapOn)return;gm.mapOn=gm.mapLive=false;gm.mapZ=gm.mapOut=0;M.open=M.shut=false;M.t=0;$('map').classList.remove('shut');size();gm.panned=false;if(!keep){const [x,y]=aim(gm.VH);gm.camX=x-gm.VW/2;gm.camY=y-gm.VH/2;}}
// Closing is the way back: from what the map shows to the astronaut, wherever they are by then, at the zoom of the game.
// The way still to go shrinks evenly on the screen, so a far view does not race past at the end. false: done
function closing(dt){if(M.S!==gm.S||!gm.started||gm.arr){leave(gm.arr);return false;}const c=$('mapc'),to=gameScale()*(gm.S.zm||1);
if(!M.shut){M.shut=true;M.goal=null;$('map').classList.add('shut');fingers.clear();M.last=M.t>0?M.to:M.z;const [x,y]=aim(c.clientHeight/to);M.from=M.z;M.dx=(M.x-x)*M.z;M.dy=(M.y-y)*M.z;M.lit=null;M.glow=gm.mapOut;
M.t=M.len=still()?0:OPEN+Math.min(.32,.08*Math.log2(Math.max(1,Math.hypot(M.dx/c.clientWidth,M.dy/c.clientHeight))));}
M.t=Math.max(0,M.t-dt);if(!M.t){leave();return false;}
const e=ease(1-M.t/M.len),[x,y]=aim(c.clientHeight/to);M.z=M.from*Math.pow(to/M.from,e);M.x=x+M.dx*(1-e)/M.z;M.y=y+M.dy*(1-e)/M.z;return true;}
// called every frame before the game itself is drawn, because the camera follows the map while it is open
export function drawMap(dt=0){const open=isOn('map');landStep(open||gm.mapOn);if(!gm.mapOn&&!open)return;if(open&&M.shut&&M.S!==gm.S)leave();if(!open&&!closing(dt))return;const c=$('mapc'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;
if(open&&(!M.open||M.shut)){if(M.S!==gm.S){M.S=gm.S;M.last=.4;}M.to=Math.min(M.goal?Math.max(M.last,.5):M.last,gameScale()*.5);
if(!M.shut){M.x=gm.camX+gm.VW/2;M.y=gm.camY+gm.VH/2;M.z=gameScale()*(gm.S.zm||1);}M.open=gm.mapOn=true;M.shut=false;$('map').classList.remove('shut');M.from=M.z;M.t=OPEN;M.follow=true;M.glow=gm.mapOut;if(still()){M.t=0;M.z=M.to;}}
// it opens by zooming out from what was on the screen, also when it was still closing
if(open)gm.mapOut=0;if(!open);else if(M.t>0){M.t=Math.max(0,M.t-dt);const e=ease(1-M.t/OPEN);gm.mapOut=M.glow*(1-e);M.z=M.from*Math.pow(M.to/M.from,e);const to=M.goal||P;M.x+=(to.x-M.x)*e;M.y+=(to.y-M.y)*e;}else if(M.goal){M.x=M.goal.x;M.y=M.goal.y;M.goal=null;M.follow=false;}else if(M.follow){M.x=P.x;M.y=P.y;}
if(base!==gm.HS){base=gm.HS;edges.clear();}
const z=M.z,d=Math.min(2,window.devicePixelRatio||1),W=Math.round(w*d),Hh=Math.round(h*d);if(c.width!==W||c.height!==Hh){c.width=W;c.height=Hh;}
const x=c.getContext('2d'),X=v=>Math.round(((v-M.x)*z+w/2)*d),Y=v=>Math.round(((v-M.y)*z+h/2)*d),x0=M.x-w/2/z,x1=M.x+w/2/z,y0=M.y-h/2/z,y1=M.y+h/2/z,until=performance.now()+6;missing=0;
x.imageSmoothingEnabled=false;x.clearRect(0,0,W,Hh);gm.mapLive=w*h/z/z<=LIVE;
// once the game itself is in the picture again, its light and sky come back and the static fades, so that nothing jumps at the end
if(!open&&gm.mapLive){const e=ease(1-M.t/M.len);M.lit??=e;gm.mapOut=M.glow+(1-M.glow)*(e-M.lit)/(1-M.lit);}c.style.opacity=gm.mapLive?1-gm.mapOut:1;
// markers keep a readable size at every zoom
const B=(u,v,s,col,edge=1)=>{const q=Math.round(s*d);if(u<-q||v<-q||u>W+q||v>Hh+q)return;if(edge){const e=Math.round(d);x.fillStyle='#17132a';x.fillRect(u-(q>>1)-e,v-(q>>1)-e,q+2*e,q+2*e);}x.fillStyle=col;x.fillRect(u-(q>>1),v-(q>>1),q,q);};
const put=(t,a,b,n)=>{const u=X(a),v=Y(b);x.drawImage(t,u,v,X(a+n)-u,Y(b+n)-v);},known=(a,b,n)=>{for(let j=0;j<n;j++)for(let i=0;i<n;i++)if(gm.S.seen[(a+i)+','+(b+j)])return true;return false;};
if(gm.mapLive){gm.mapZ=z;size();gm.camX=M.x-gm.VW/2;gm.camY=M.y-gm.VH/2;gm.panned=true;fog(x,w,h,d);landRest(until);}
else{let todo=[];const far=new Map(),some=(x1-x0)*(y1-y0)/RG/RG>ROUGH*.8,l=z<.062||some?1:0,n=(l?4:1)*RG;
for(let b=Math.floor(y0/n);b*n<y1;b++)for(let a=Math.floor(x0/n);a*n<x1;a++)if(known(l?a*4:a,l?b*4:b,l?4:1)){const t=roughTile(l,a,b,until);if(t)put(t,a*n,b*n,n);else{missing++;if(!l)far.set((a>>2)+','+(b>>2),[a>>2,b>>2]);}}
// a region without its tile yet is no hole: one tile of the next size covers sixteen of them. The static hides what was not visited
if(far.size){x.globalCompositeOperation='destination-over';const late=performance.now()+3;for(const [a,b] of far.values()){const t=roughTile(1,a,b,late);if(t)put(t,a*4*RG,b*4*RG,4*RG);}x.globalCompositeOperation='source-over';}
if(z>=DETAIL){const l=[];for(let b=Math.floor(y0/CH);b*CH<y1;b++)for(let a=Math.floor(x0/CH);a*CH<x1;a++){const e=edge(Math.floor(a/2),Math.floor(b/2));if(e&&chunkSeen(a,b))l.push([a,b]);}
// a screen so big that not all of it can be kept shows the rough tiles
if(l.length<FINE*.9)for(const q of l){const t=fineTile(q[0],q[1]);if(t)put(t,q[0]*CH,q[1]*CH,CH);else todo.push([Math.hypot((q[0]+.5)*CH-M.x,(q[1]+.5)*CH-M.y),q]);}
missing+=todo.length;todo=todo.sort((p,q)=>p[0]-q[0]).map(q=>q[1]);}
// drawing takes time as well, so these two always get a little of their own
const extra=Math.max(until,performance.now()+2);if(wanted(todo,extra))landRest(until);
const os=clamp(z*18,2,14),oreT=Math.max(until,performance.now()+4),fields=[];
// look them all up before the first is drawn, or on a slow device the drawing leaves no time for the last ones, in every frame again
for(let b=Math.floor(y0/RG);b*RG<y1;b++)for(let a=Math.floor(x0/RG);a*RG<x1;a++)if(gm.S.seen[a+','+b]){const l=oresOf(a,b,oreT);if(l)fields.push(l);else missing++;}
for(const ores of fields){for(const o of ores)if(!o.dead&&!gm.S.cleared?.[o.id]&&seenAt(o.x+8,o.y+6)){const n=leftOf(o);if(z>.3&&n){const q=Math.round(clamp(z*17,8,20)*d);x.drawImage(spr(o.k),X(o.x+8)-(q>>1),Y(o.y+6)-(q>>1),q,q);}else B(X(o.x+8),Y(o.y+6),Math.min(os,7),n?MCOL[o.k][0]:'#77728f',z>.1);}}
fog(x,w,h,d);
if(gm.S.rooms.length){if(z>.12)x.drawImage(baseC,X(gm.BQ.x),Y(gm.BQ.y),X(gm.BQ.x+gm.BQ.w)-X(gm.BQ.x),Y(gm.BQ.y+gm.BQ.h)-Y(gm.BQ.y));else for(const [a,b] of gm.S.rooms){const u=X(BX+a*T),v=Y(BY+b*T),q=Math.max(3*d,X(BX+a*T+T)-u);x.fillStyle='#e6a068';x.fillRect(u,v,q,q);}}
if(z>.12){x.fillStyle='#b98d55';const q=Math.max(1,Math.round(8*z*d));for(const k in gm.S.belts){const [a,b]=k.split(',').map(Number);x.fillRect(X(a*8),Y(b*8),q,q);}}
const I=(k,o,c,s)=>{const u=X(o.x+(o.w||0)/2),v=Y(o.y+(o.h||0)/2);if(z>.2){const q=Math.round(clamp(z*22,9,22)*d);x.drawImage(spr(k),u-(q>>1),v-(q>>1),q,q);}else B(u,v,s,c);};
for(const o of gm.S.objs)if(SPR[kindOf(o)]&&(z>.35||!indoors(o.x+o.w/2,o.y+o.h/2)))I(kindOf(o),o,o.k==='shelter'?'#e6a068':o.k==='beacon'?'#ff8a80':'#ffe08a',o.k==='shelter'?7:o.k==='beacon'?6:4);
for(const o of gm.S.salv)B(X(o.x+7),Y(o.y+5),5,'#d9a968');
for(const v of vehicles())if(v!==driven())I(v.k,v,'#ff9a5a',7);
if(rocketDown()||up('pad'))I(rocketDown()?'rocket':'pad',rocketDown()?rocketRect():PADR,'#d8434e',7);}
// how much is left in the fields that were scanned: a number from close by, the richest first where they would overlap
if(z>.16){const l=[];for(let b=Math.floor(y0/RG);b*RG<y1;b++)for(let a=Math.floor(x0/RG);a*RG<x1;a++)if(scanned(a,b)){const q=oresOf(a,b,until);if(q)l.push(q);}
const free=[],size=Math.round(16*d);x.font=`${size}px Tiny5,monospace`;x.textAlign='center';x.textBaseline='middle';x.lineWidth=3*d;x.lineJoin='round';x.strokeStyle='#17132a';
for(const f of fieldsOf(l).filter(f=>f.n).sort((p,q)=>q.n-p.n)){const u=X(f.x),v=Y(f.y),r=x.measureText(f.n).width/2+3*d;if(free.some(q=>Math.abs(q[0]-u)<q[2]+r&&Math.abs(q[1]-v)<size))continue;free.push([u,v,r]);x.strokeText(f.n,u,v);x.fillStyle='#fff6e0';x.fillText(f.n,u,v);}}
// the beacons of the player, with their names from close by
marks().forEach((m,i)=>{const u=X(m.x),v=Y(m.y),q=Math.round(20*d);if(u<-q*4||v<-q||u>W+q*4||v>Hh+q)return;B(u,v,28,i===openMark()?'#ffc46b':'#7d6ba8');B(u,v,24,'#2b2443',0);x.drawImage(spr(m.i),u-(q>>1),v-(q>>1),q,q);
if(z>.12||i===openMark()){x.font=`${Math.round(16*d)}px Tiny5,monospace`;x.textAlign='center';x.textBaseline='middle';x.lineWidth=3*d;x.lineJoin='round';x.strokeStyle='#17132a';x.strokeText(m.n,u,v+22*d);x.fillStyle='#fff6e0';x.fillText(m.n,u,v+22*d);}});
const px=X(P.x),py=Y(P.y),on=Math.sin(gm.clock*6)>0;if(!gm.mapLive){B(px,py,10,'#17132a');B(px,py,6,on?'#ffffff':'#ff8f5b',0);}
// off the map: a small pointer at the edge
if(px<0||py<0||px>W||py>Hh){const u=clamp(px,12*d,W-12*d),v=clamp(py,70*d,Hh-90*d);B(u,v,8,on?'#ffffff':'#ff8f5b');}}

export function mapPanel(){const key=(c,t)=>`<span><i style="background:${c}"></i>${t}</span>`,air=Math.max(0,Math.ceil(gm.oxy));
M.key??=!document.body.classList.contains('phone');$('map').classList.toggle('keys',M.key);$('map').classList.toggle('marks',hasMarks());
// the legend and the buttons come below the gauges, which take two lines on a narrow screen
const hud=$('hud');$('map').style.setProperty('--top',Math.max(56,hud.offsetTop+hud.offsetHeight+4)+'px');

setHTML($('mapinfo'),`<p>You are on: ${TERRAIN[terrainAt(P.x,P.y)].toLowerCase()}. ${driving()?`The ${infoOf(driven()).n} can drive for about ${timeText(secondsLeft())} more.`:`Suit air ${timeText(air)}, walking home takes about ${timeText(Math.ceil(homeTime()))}.`}</p><div class="key">${['ice',...ORES].map(k=>key(MCOL[k][0],ITEMN[k])).join('')}${key('#e6a068','Base')}${key('#d8434e','Rocket')}${gm.S.objs.some(o=>o.k==='beacon')?key('#ff8a80','Beacon'):''}${vehicles().length?key('#ff9a5a',vehicles().length>1?'Vehicles':infoOf(vehicles()[0]).n.replace(/^./,c=>c.toUpperCase())):''}${key('#ffe08a','Placed things')}${marks().length?`<span>${ic('flag')}Your beacons</span>`:''}${key('#fff','You')}${key('#383349','Not visited')}</div><p><small>${placingMark()?(gm.touchy?'Tap':'Click')+' where the beacon should stand.':Object.values(gm.S.seen).includes(SCANNED)?'Numbers show the ore left in a field that was scanned. ':''}${placingMark()?'':gm.touchy?'Drag to look around, pinch to zoom, tap to go there.':'Drag to look around, scroll to zoom, click to go there.'}</small></p>`);}

// drag, wheel, pinch and buttons. A press that moved is never a walk
export function wireMap(go){const c=$('mapc'),pts=fingers;let moved=false,gap=0;
const at=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2];},two=()=>{const [a,b]=[...pts.values()];return[Math.max(10,Math.hypot(a.x-b.x,a.y-b.y)),(a.x+b.x)/2,(a.y+b.y)/2];};
c.addEventListener('pointerdown',e=>{if(e.button)return;e.preventDefault();if(M.shut)return;if(!pts.size)moved=false;const [x,y]=at(e);pts.set(e.pointerId,{x,y,x0:x,y0:y});try{c.setPointerCapture(e.pointerId);}catch(z){}if(pts.size>1){moved=true;gap=two();}});
c.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const [x,y]=at(e),dx=x-p.x,dy=y-p.y;if(pts.size===1){if(!moved&&Math.hypot(x-p.x0,y-p.y0)<(e.pointerType==='mouse'?5:9))return;moved=true;p.x=x;p.y=y;M.t=0;M.goal=null;M.follow=false;M.x-=dx/M.z;M.y-=dy/M.z;keep();return;}
p.x=x;p.y=y;const q=two();M.t=0;M.goal=null;M.follow=false;M.x-=(q[1]-gap[1])/M.z;M.y-=(q[2]-gap[2])/M.z;mapZoom(q[0]/gap[0],q[1],q[2]);gap=q;});
const end=(e,tap)=>{const p=pts.get(e.pointerId);if(!p)return;pts.delete(e.pointerId);if(pts.size>1)gap=two();if(tap&&!moved&&!pts.size&&!M.t&&isOn('map')){const x=M.x+p.x0/M.z,y=M.y+p.y0/M.z;if(!tapMarks(x,y,22/M.z))go(x,y);}};
c.addEventListener('pointerup',e=>end(e,true));c.addEventListener('pointercancel',e=>end(e,false));
c.addEventListener('wheel',e=>{e.preventDefault();mapZoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-120,120)*.002),...at(e));},{passive:false});
$('mapin').onclick=()=>mapZoom(1.6);$('mapout').onclick=()=>mapZoom(1/1.6);$('mapme').onclick=()=>{if(M.shut)return;M.t=0;M.goal=null;centre();};$('mapkey').onclick=()=>{M.key=!M.key;mapPanel();};}
