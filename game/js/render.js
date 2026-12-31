import { benchView } from './bench.js';
import { paintLab } from "./lab-art.js";
// js/render.js - Little Moon Farm: canvas drawing: world, base, buildings, rocket, sky and effects
import { fillOf, hasRoom, supplyOf, tankCap } from './water.js';
import { gm } from './state.js';
import { $, D, W, clamp, cv, hit, over, rnd } from './core.js';
import { BELTS, podOff, wired, ALL, MCOL, PAL, SPR, asObj, busyWith, cache, capOf, daylight, hopCap, hopN, isRoom, live, o2Can, spr, up, jobP } from './data.js';
import { BIKE, BTN, BX, BY, CABLE, CENT, COT, CRATE, DIRS, DX, DY, FURNACE, GRINDER, ITEMS, LAB, MELT, NIGHT, O2GEN, PAD0, PADZ, PLOT, PRESS, padX, padY, PRINT, RUG, SHELF, T, TANK, TERM, WRECK, ahead, anchor, baseC, darkC, earthC, gxOf, gyOf, hill, inRoom, indoors, item, nightC, nodeUnder, rigNode, rigPatch, onFloor, owned, slab, tileKey, tileRect, wallAhead, wallPoint, wallRect, landerHere, rocketDown, cableLen, mid, nodeAt, obj, plugs, reach, topOf } from './world.js';
import { CAT, GRACE, P, beacons, burning, flown, lift, leftOf, lowAir, nodeLeft, rectOf, riding, rocketBack, trouble, wilt } from './sim.js';
import { CH, area, chunkAt, node, nodesIn, obsIn, stone } from './terrain.js';
import { fruitStage, growSpots, grownUp, isFarmer, isLight, isCart, isPc, isPicker, isSower, LIGHT_R, lightCovers, within, lampOn, plantAtRest, isPlanter, paintPlanter, paintSupport, spots, treeStage } from './plots.js';
import { paintTreeBed } from './orchard-art.js';
import { GL, hideCtx, placeCtx } from './ui.js';
import { guideArrow } from './guide.js';
import { beltOK, canUpgrade, layPlan, pipeNodes } from './input.js';
import { astroPicture } from './astro.js';
import { buggyLights, paintGarage, paintVehicle } from './buggy.js';
import { doorLamps, ghostRoom } from './base-art.js';
import { rangeBoxes } from './rooms.js';
import { paintRelief } from './heightmap.js';
import { helped, wantedByGame } from './land.js';
import { drawOre, oreGlints } from './ore-art.js';
import { drawWheat } from './kitchen-art.js';
import { drawBit, drawPiece, drawBelt } from './belt-art.js';
import { isPiece, joins, mate, shape, tierOf } from './belts.js';

let g=cv.getContext('2d');

export function R(x,y,w,h,c){g.fillStyle=c;g.fillRect(Math.round(x),Math.round(y),w,h);}


// ground chunks in view, and one ring around them. Missing ones show as rough tiles and are finished within a few milliseconds per frame
export function drawGround(){const x0=Math.floor((gm.camX-2)/CH),x1=Math.floor((gm.camX+gm.VW+2)/CH),y0=Math.floor((Math.max(gm.camY,gm.skyOff+36)-2)/CH),y1=Math.floor((gm.camY+gm.VH+2)/CH),todo=[];
for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){const c=chunkAt(cx,cy,true);if(!c.done)todo.push(c);}
const t=performance.now(),until=t+(todo.length?7:2.5);if(todo.length){const mx=gm.camX+gm.VW/2,my=gm.camY+gm.VH/2,d=c=>Math.hypot((c.cx+.5)*CH-mx,(c.cy+.5)*CH-my);todo.sort((a,b)=>d(a)-d(b));
// under the map there are many at once: then the workers do it, see land.js
if(gm.mapLive&&helped())wantedByGame(todo);else for(const c of todo)if(!paintRelief(c,until))break;}
else ahead:for(let cy=y0-1;cy<=y1+1;cy++)for(let cx=x0-1;cx<=x1+1;cx++){if(cx>=x0&&cx<=x1&&cy>=y0&&cy<=y1)continue;const c=chunkAt(cx,cy,true);if(!c.done&&!paintRelief(c,until))break ahead;if(performance.now()>until)break ahead;}
gm.groundMs=performance.now()-t;for(let cy=y0;cy<=y1;cy++)for(let cx=x0;cx<=x1;cx++){const c=chunkAt(cx,cy,true);g.drawImage(c.cv,cx*CH,cy*CH,CH,CH);}}


export function drawNight(){g.fillStyle=NIGHT;const x0=Math.floor(gm.camX)-3,x1=Math.ceil(gm.camX+gm.VW)+3,y0=Math.floor(gm.camY)-3,y1=Math.ceil(gm.camY+gm.VH)+3,X=gm.BQ.x+gm.BQ.w,Y=gm.BQ.y+gm.BQ.h,F=(a,b,c,d)=>{if(c>a&&d>b)g.fillRect(a,b,c-a,d-b);};
if(gm.BQ.x>=x1||gm.BQ.y>=y1||X<=x0||Y<=y0){F(x0,y0,x1,y1);return;}F(x0,y0,x1,gm.BQ.y);F(x0,Y,x1,y1);F(x0,gm.BQ.y,gm.BQ.x,Y);F(Math.max(X,x0),gm.BQ.y,x1,Y);g.drawImage(nightC,gm.BQ.x,gm.BQ.y);}

export { paintBase, paintDark } from './base-art.js'; // walls, floors and doorways, and their shade at night

// without power only daylight through a window lights a room
export function drawDark(dl){if(!gm.lampsOff||!gm.darkWin)return;
g.globalAlpha=.68;g.drawImage(gm.darkWin,gm.BQ.x,gm.BQ.y);const a=.68*(1-.5*clamp(dl,0,1));if(a>0){g.globalAlpha=a;g.drawImage(gm.darkLit,gm.BQ.x,gm.BQ.y);}g.globalAlpha=1;}
// a warning ring on the ground, then the rock itself coming in
export function drawMeteors(){for(const r of gm.rocks){const q=r.t/1.7,c=Math.sin(r.t*18)>0?'#ff8a5b':'#ffd27a',w=Math.round(14-q*7);for(let i=0;i<16;i++){const a=i/16*6.283;R(r.x+Math.cos(a)*w,r.y+Math.sin(a)*w*.55,1,1,c);}
g.fillStyle='#1d183655';g.fillRect(Math.round(r.x-2-q*4),Math.round(r.y-1),Math.round(4+q*8),3);
const x=r.x+r.side*(1-q)*120,y=r.y-(1-q)*170;for(let i=1;i<9;i++){g.globalAlpha=1-i/9;R(x+r.side*i*2.6-1,y-i*3.7-1,i<4?3:2,i<4?3:2,i<3?'#ffe08a':'#ff8a3d');}g.globalAlpha=1;R(x-3,y-3,7,6,'#6b5a68');R(x-2,y-4,4,8,'#6b5a68');R(x-2,y-3,3,2,'#a5909a');R(x-1,y+1,3,2,'#ffb347');}}

// how far the view can move away from the astronaut. Around the base it is free, so building stays easy. True when it was held back
const LEASH=[400,300],near=(v,a,b)=>v>=a&&v<=b;
export function leash(){const x=gm.camX+gm.VW/2,y=gm.camY+gm.VH/2,q=gm.BQ;if(gm.S.rooms.length&&near(x,q.x-120,q.x+q.w+120)&&near(y,q.y-90,q.y+q.h+90))return false;
const u=clamp(x,P.x-LEASH[0],P.x+LEASH[0]),v=clamp(y,P.y-LEASH[1],P.y+LEASH[1]);if(u===x&&v===y)return false;gm.camX+=u-x;gm.camY+=v-y;return true;}
export const camT=()=>P.x-gm.VW/2,camTY=()=>P.y-10-gm.VH/2;
// ---------- drawing ----------
// where the three plants stand in a bed, flat and turned
const GROW=[[[6,7],[17,7],[11,12]],[[5,7],[10,13],[5,19]]];
export function drawPlot(i){const r=PLOT(i),p=gm.S.plots[i];if(!owned('p'+i))return;
const {w:W0,h:H0}=r,side=H0>W0?1:0;R(r.x-1,r.y+H0-1,W0+2,3,'#5f3d35');R(r.x-1,r.y-1,W0+2,H0+1,'#c98d58');R(r.x-1,r.y-1,W0+2,1,'#edb87c');R(r.x+1,r.y+1,W0-2,H0-3,p.m>0?'#4c3330':'#7b5644');for(let k=3;k<H0-4;k+=4)R(r.x+3,r.y+k,W0-6,1,p.m>0?'#3c2829':'#684738');
drawCrop(r,p,GROW[side],i);}
// a planter that is still a ghost has no crop yet
function drawPlanter(o){if(o.k==='treebed'){paintTreeBed(o,R,{stage:treeStage(o.plot),wet:o.plot?.m>0});if(o.plot)sparkle(o,o.plot,o.id);return;}paintPlanter(o,R);if(o.plot)drawCrop(o,o.plot,growSpots(o),o.id);}
// upright stems in blue-green, 5 wide, unlike the round leaves of the other crops. 0 just cut: short stems with pale tops, 1 young shoots, 2 full leaves, 3 ripe: in blossom
function drawHerbs(Q,v,b){const D='#2f6b5a',M='#3fae8c',L='#a8f0d4';
if(v===0){for(const [x,h] of [[-2,2],[0,3],[2,2]]){Q(x,1-h,1,h,D);Q(x,-h,1,1,'#eef2b8');}Q(-1,0,1,1,M);Q(1,0,1,1,M);return;}
const H=[0,3,5,6][v];for(const [x,h] of [[-2,H-1],[0,H+1],[2,H-1]]){Q(x,1-h,1,h,D);for(let i=1;i<h;i+=2)Q(x+(x<0||!x&&i%4===1?1:-1),1-i-1,1,1,M);Q(x,-h,1,2,v===1?L:M);}
if(v>1){Q(-2,-2,5,2,M);Q(-1,-3,1,1,L);Q(2,-3,1,1,L);Q(-2,-1,1,1,L);}
if(v===3)for(const [x,y] of [[-2,-6],[0,-8],[2,-6]]){Q(x,y+b,1,2,'#d8ccff');Q(x,y+2+b,1,1,'#8f7ad6');}}
// feathery leaves that fan out, 5 wide. 1 young, 2 full, 3 ripe: the orange top of the root shows above the soil
function drawCarrot(Q,s,b){const D='#2f7a3a',M='#6cc04a',L='#c6ee7a',h=[0,3,5,7][s];
Q(0,1-h,1,h,D);for(let i=2;i<=h;i+=2){const u=i>3?2:1;Q(-1,-i,1,1,M);Q(1,-i,1,1,M);if(u>1){Q(-2,-i-1,1,2,M);Q(2,-i-1,1,2,M);}}
Q(0,-h,1,1,L);if(s>1){Q(-2,-h+b,1,1,L);Q(2,-h+b,1,1,L);}
if(s===3){Q(-1,-1,3,3,'#ff9a3d');Q(-1,-1,1,1,'#ffd27a');Q(1,1,1,1,'#d97b2d');}}
// a tomato plant: v 0 seedling, 1 young, 2 full; f 0 no fruit yet, 1 yellow flowers, 2 green fruit, 3 ripe. Without a support it stays a low bush, with one (up) it climbs
function drawTomato(Q,v,f,b,up){const D='#3f7a35',M='#5f9a3a',L='#a4cc5a';
if(!v){Q(0,-2,1,3,'#8a6a5a');Q(-2,-3,2,1,L);Q(1,-3,2,1,L);Q(-1,-2,1,1,M);Q(1,-2,1,1,M);return;}
const at=up?[[-3,-3],[1,-5],[-2,-8]]:[[-3,-2],[1,-3],[-1,-5]];
if(v===1){const h=up?6:4;Q(0,1-h,1,h,D);for(const [x,y] of up?[[-2,-3],[1,-4],[-1,-6]]:[[-2,-2],[1,-3]]){Q(x,y,2,2,M);Q(x,y,1,1,L);}Q(0,-h,1,1,L);return;}
if(up){Q(0,-10,1,11,D);for(const [x,y] of [[-3,-4],[1,-6],[-3,-9],[1,-10]]){Q(x,y,3,3,M);Q(x,y,2,1,L);Q(x+1,y+2,1,1,D);}Q(-1,-12,2,2,L);}
else{Q(-3,-3,7,4,D);Q(-3,-4,3,3,M);Q(1,-4,3,3,M);Q(-1,-6,3,3,M);Q(-3,-4,2,1,L);Q(2,-4,2,1,L);Q(-1,-6,2,1,L);}
if(f===1)for(const [x,y] of at){Q(x,y+1,3,1,'#ffd34d');Q(x+1,y,1,3,'#ffd34d');Q(x+1,y+1,1,1,'#fff3b0');}
if(f>1)for(const [x,y] of at){const w=f>2?3:2;Q(x,y+b,w,w,f>2?'#e03b2e':'#b9cf6a');Q(x,y+b,1,1,f>2?'#ff9a7a':'#e6f0a8');Q(x+w-1,y+w-1+b,1,1,f>2?'#a32a2c':'#8aa648');Q(x+1,y-1+b,1,1,D);}}
// a grape vine on its support, with the same stages: a brown stem, broad leaves along the wires, pale blossom, green and then purple bunches
function drawGrapes(Q,v,f,b){const W='#7a5030',D='#3d6b35',M='#6f9a45',L='#b9d678';
if(!v){Q(0,-3,1,4,W);Q(1,-4,2,2,M);Q(1,-4,1,1,L);Q(-1,-2,1,1,L);return;}
if(v===1){Q(0,-6,1,7,W);Q(-2,-5,2,2,M);Q(-2,-5,1,1,L);Q(1,-7,2,2,M);Q(1,-7,1,1,L);Q(1,-3,1,1,M);return;}
Q(0,-9,1,10,W);Q(-1,-1,1,2,W);Q(-3,-11,7,4,D);Q(-3,-11,3,3,M);Q(1,-11,3,3,M);Q(-1,-12,3,2,M);Q(-3,-11,2,1,L);Q(1,-12,1,1,L);Q(2,-11,2,1,L);Q(-3,-7,2,1,M);Q(2,-7,2,1,M);
if(f===1)for(const x of [-3,1]){Q(x,-6,3,1,'#e9f3b4');Q(x+1,-5,1,2,'#e9f3b4');}
if(f>1)for(const [x,y] of [[-3,-6],[1,-5]]){const [a,c,d]=f>2?['#7d4bc2','#d3b0ff','#4c2c86']:['#a3c95a','#e2f2a0','#6f9a45'];Q(x,y+b,3,3,a);Q(x+1,y+3+b,1,2,a);Q(x,y+b,1,1,c);Q(x+1,y+2+b,1,1,c);Q(x+2,y+1+b,1,1,d);Q(x+1,y+4+b,1,1,d);}}
// what a first crop shows for its growth: leaves, then flowers, green fruit and ripe fruit
const firstFruit=g=>g>=1?3:g>.8?2:g>.6?1:0;
// the plants in a bed or planter, at these places; n sets them apart from their neighbours
export function drawCrop(r,p,at,n){const thin=r.w===8&&!['lettuce','herbs','carrot','tomato','grapes','wheat'].includes(p.c)&&p.x!=='wheat'?1:0; // keeps plants that lean right between the rims of a planter 8 wide
if(p.s)for(const [ox,oy] of at)paintSupport(R,r.x+ox,r.y+oy);
if(p.x==='wheat'){for(const [ox,oy] of at)drawWheat((x,y,w,h,c)=>R(r.x+ox+x,r.y+oy+y,w,h,c),-1);return;}
if(p.x){for(const [ox,oy] of at){const x=r.x+ox-thin,y=r.y+oy;R(x,y-3,1,4,'#6e5230');R(x+1,y-4,2,1,'#6e5230');R(x+3,y-3,1,2,'#8a6a3f');R(x-2,y,3,1,'#8a6a3f');R(x+1,y+1,3,1,'#5a4229');}return;}
if(!p.c)return;
// plant food: a few pale grains around the stem, until the harvest
if(p.f)for(const [ox,oy] of at)for(const [x,y,c] of [[-3,1,'#ffe08a'],[3,1,'#fff6e0'],[-2,2,'#fff6e0'],[2,2,'#ffe08a']])R(r.x+ox+x,r.y+oy+y,1,1,c);
const s=p.g>=1?3:p.g>.6?2:p.g>.25?1:0,t=Math.ceil((1-(p.h??1))*5)/5,b=p.g>=1&&!t?Math.round(Math.sin(gm.clock*3+n)*.6):0,Q=(x,y,w,h,c)=>R(x,y,w,h,wilt(c,t));
for(const [ox,oy] of at){const x=0,y=0;g.save();g.translate(r.x+ox-thin,r.y+oy);if(t){g.transform(1,0,-.35*t,1,0,0);g.scale(1+.15*t,1-.4*t);}
if(p.c==='herbs'&&(s||grownUp(p)))drawHerbs(Q,grownUp(p)?fruitStage(p):s,b);
else if(p.c==='carrot'&&s)drawCarrot(Q,s,b);
else if(p.c==='wheat')drawWheat(Q,s,b);
else if(p.c==='tomato'||p.c==='grapes'){const v=grownUp(p)?2:Math.min(s,2),f=grownUp(p)?fruitStage(p):firstFruit(p.g);p.c==='tomato'?drawTomato(Q,v,f,b,p.s):drawGrapes(Q,v,f,b);}
// a grown up strawberry plant keeps its full leaves, and shows flowers and pale fruit before the red ones
else if(grownUp(p)){const f=fruitStage(p);Q(x-3,y-4,7,5,'#3f8a45');Q(x-2,y-5,5,2,'#6ab957');Q(x-3,y-3,1,1,'#6ab957');Q(x+3,y-2,1,1,'#357a3d');
if(f===1)for(const [u,v] of [[-2,-2],[2,-3]]){Q(x+u-1,y+v,3,1,'#ffffff');Q(x+u,y+v-1,1,3,'#ffffff');Q(x+u,y+v,1,1,'#ffd34d');}
if(f===2){Q(x-3,y-1,2,2,'#d9e39a');Q(x+2,y-2,2,2,'#d9e39a');Q(x,y,1,1,'#f0c9a0');}
if(f===3){Q(x-3,y-1+b,2,3,'#e24a52');Q(x+2,y-2+b,2,3,'#e24a52');Q(x,y+b,2,2,'#ff7d78');}}
else if(s===0){Q(x,y-2,1,3,'#69ad50');Q(x-1,y-2,1,1,'#9adb6c');Q(x+1,y-3,1,1,'#9adb6c');}
else if(p.c==='lettuce'){if(s===3)g.drawImage(sprWilt('lettuce',t),x-4,y-6+b);else{const w=s*2+1;Q(x-s,y-s-1,w,s+2,'#4f9a4a');Q(x-s+1,y-s-2,w-2,s+1,'#86cf62');}}
else if(p.c==='potato'){const h=s*2+2;Q(x,y-h+1,1,h,'#3d7e40');Q(x-3,y-h+1,3,2,'#5ba350');Q(x+1,y-h,3,2,'#6fb95a');if(s>1)Q(x-2,y-h-1,3,2,'#6fb95a');if(s===3){Q(x-1,y-h-2+b,2,2,'#f3e3ff');Q(x-3,y,4,2,'#d9a968');Q(x+1,y+1,3,2,'#b98a50');}}
else{Q(x-3,y-s-1,7,s+2,'#3f8a45');Q(x-2,y-s-2,5,2,'#6ab957');if(s===2)Q(x+1,y-1,1,1,'#ffffff');if(s===3){Q(x-3,y-1+b,2,3,'#e24a52');Q(x+2,y-2+b,2,3,'#e24a52');Q(x,y+b,2,2,'#ff7d78');}}
g.restore();}
sparkle(r,p,n);}
// something is ripe here
function sparkle(r,p,n){if(p.g>=1&&Math.sin(gm.clock*4+n*2)>.5){const q=(gm.clock*2+n|0)%3;const x=r.x+(r.w>16?5+q*7:r.w>8?3+q*5:1+q*3);R(x,r.y-3,1,3,'#fff3b0');R(x-1,r.y-2,3,1,'#fff3b0');}}

export const wiltC={};
export function sprWilt(k,t){if(!t)return spr(k);const id=k+'~'+t;if(cache[id])return cache[id];const c=document.createElement('canvas');c.width=c.height=8;const x=c.getContext('2d');SPR[k].forEach((r,j)=>[...r].forEach((q,i)=>{if(PAL[q]){x.fillStyle=wilt(PAL[q],t);x.fillRect(i,j,1,1);}}));return cache[id]=c;}

export function homeSign(){if(indoors(P.x,P.y))return;for(const b of beacons()){const x=b.x-gm.camX,y=b.y-gm.camY;if(x>-20&&x<gm.VW+20&&y>skyH()&&y<gm.VH+20)continue;const u=clamp(x,14,gm.VW-14),v=clamp(y,Math.min(skyH()+14,gm.VH-52),gm.VH-52),low=b.icon==='air'&&lowAir()&&Math.sin(gm.clock*7)>0;R(u-8,v-8,16,16,low?'#ff6a55':'#5b4d7c');R(u-7,v-7,14,14,'#17132a');g.drawImage(spr(b.icon),Math.round(u)-4,Math.round(v)-4);const a=Math.atan2(y-v,x-u);R(u+Math.cos(a)*11-1,v+Math.sin(a)*11-1,3,3,'#ffe08a');}}

// what is wrong with a plant, above it. A planter whose sign would lie over another growing place gets a small mark on its own front instead
export function plotSigns(){for(const s of signs())if(s.small)smallSign(s);else fullSign(s);}
// every place with a sign: w its troubles, box the ground that sign and health bar cover. The large ones come first
export function signs(){const all=spots().map(q=>{const w=q.p.c?trouble(q.p):[],W0=Math.max(1,w.length)*10+4,y=q.r.y-15-(q.t.rise>>1);return{...q,w,on:w.length>0||!!q.p.c&&(q.p.h??1)<.99,box:{x:q.r.x+q.r.w/2-W0/2,y,w:W0,h:q.r.y+q.r.h+7-y}};}),on=all.filter(s=>s.on);
for(const s of on)s.small=s.t.rise?all.some(o=>o!==s&&(over(s.box,o.r)||over(s.box,o.box))):on.some(o=>o.t.rise&&over(s.box,o.r));
return on.map(s=>s.small?{...s,box:{x:s.r.x+(s.r.w>>1)-4,y:s.r.y+(s.r.h>>1)-4,w:7,h:8}}:s).sort((a,b)=>!!a.small-!!b.small);}
function fullSign({p,r,t,w}){const h=p.h??1,n=w.length;
if(n){const W0=n*10+2,x=r.x+r.w/2-W0/2,y=r.y-13-(t.rise>>1)+Math.round(Math.sin(gm.clock*4)*.8),hot=p.w&&Math.sin(gm.clock*7)>-.3;R(x-1,y-1,W0+2,12,hot?'#ff6a55':'#5b4d7c');R(x,y,W0,10,'#17132a');w.forEach((k,j)=>{g.drawImage(spr(k),x+2+j*10,y+1);if(k!=='water')for(let q=0;q<8;q++)R(x+2+j*10+q,y+1+q,1,1,'#ff6a55');});}
if(h<.99){R(r.x+1,r.y+r.h+3,r.w-2,4,'#17132a');R(r.x+2,r.y+r.h+4,Math.max(1,Math.round((r.w-4)*h)),2,healthCol(h));}}
const healthCol=h=>h>.6?'#ffe08a':h>.3?'#ffb347':'#ff6a55';
// 7 by 8: one trouble at a time, two seconds each, and the health in the bottom line. It stands still, so a full corridor stays calm
const MARK={water:[['  b  ',' bb  ',' bbb ','bwbbb',' bbb '],{b:'#69c4e8',w:'#e9fbff'}],bulb:[['ryyy ','yryyy','yyryy',' yyr ',' kk r'],{y:'#ffe08a',r:'#ff6a55',k:'#a9a1b8'}],air:[['r w  ',' rww ','wwrww','wwwrw','ww wr'],{w:'#cfeeff',r:'#ff6a55'}]};
function smallSign({p,w,box:{x,y}}){const h=p.h??1,hot=p.w&&Math.sin(gm.clock*7)>-.3,k=w[(gm.clock/2|0)%w.length];
if(k){const [l,c]=MARK[k],each=f=>l.forEach((s,j)=>[...s].forEach((q,i)=>{if(c[q])f(x+1+i,y+1+j,c[q]);}));each((a,b)=>R(a-1,b-1,3,3,hot?'#ff6a55':'#17132a'));if(hot)R(x+1,y+1,5,5,'#17132a');each((a,b,q)=>R(a,b,1,1,q));}
if(h<.99){R(x,y+7,7,1,'#17132a');R(x,y+7,Math.max(1,Math.round(7*h)),1,healthCol(h));}}


export function astro(){const ride=riding(),x=Math.round(ride?BIKE.x+7:P.x),y=Math.round(ride?BIKE.y+7:P.y),mv=(P.path.length>0&&!P.lock)||ride,busy=!ride&&(P.lock||(P.need>0&&P.cur));
if(!ride){g.fillStyle='#1d183644';g.fillRect(x-5,y-1,11,2);g.fillRect(x-3,y+1,9,1);}
const face=ride?'side':P.face||'front',c=astroPicture({face,suit:P.suit,step:mv?Math.floor((ride?gm.clock*7:P.anim/1.57))&3:0,arm:busy?Math.round(Math.sin(gm.clock*16)*2):null,blink:gm.clock%3.7>.13?0:1,flip:face==='side'&&!ride&&P.dir<0?1:0});g.drawImage(c,x-c.ox,y-c.oy);
if(P.cur&&P.need>0&&!P.lock){R(x-7,y-31,14,3,'#17132a');R(x-6,y-30,Math.round(12*clamp(P.act/P.need,0,1)),1,'#ffc46b');}}

export function at(r,ox,oy,fn){g.save();g.translate(r.x-ox,r.y-oy);fn();g.restore();}

export function melter(){R(MELT.x,MELT.y+4,22,22,'#cbd3df');R(MELT.x+18,MELT.y+4,4,22,'#99a4b9');R(MELT.x+3,MELT.y,14,5,'#8993aa');R(MELT.x+4,MELT.y+8,12,14,'#263a5c');const wh=Math.round(12*fillOf(supplyOf('melt')));R(MELT.x+5,MELT.y+21-wh,10,wh,'#4aa3d8');if(wh)R(MELT.x+5,MELT.y+21-wh,10,1,'#b9f0ff');R(MELT.x+18,MELT.y+8,2,2,!live('melt')?'#6d6886':gm.S.ice>0?'#ffb347':'#6bd38a');}

export function cot(){at(COT,48,156,()=>{R(48,154,26,17,'#8b5a43');R(50,156,22,12,'#f1ddc2');R(56,156,16,12,'#5f8a96');R(60,156,3,12,'#e9b777');R(50,158,5,7,'#fff5df');});}

export function shelf(){at(SHELF,60,86,()=>{R(60,86,12,12,'#8b5a43');R(61,87,10,4,'#5d3c36');R(62,88,2,3,'#d86a5b');R(65,88,2,3,'#e4b35c');R(68,88,2,3,'#6db4a6');R(61,93,10,4,'#5d3c36');R(64,82,4,4,'#cf7a50');R(63,79,2,3,'#62ae55');R(66,77,2,5,'#7dca67');R(68,80,2,2,'#62ae55');});}

export function bike(){const x=BIKE.x,y=BIKE.y,a=riding()?gm.clock*11:.6;R(x,y+11,16,1,'#5a3b3a');R(x+9,y+4,7,7,'#3a344f');R(x+10,y+5,5,5,'#8b85a1');R(x+12+Math.round(Math.cos(a)*1.6),y+7+Math.round(Math.sin(a)*1.6),1,1,'#fff0a8');R(x+2,y+9,3,2,'#6d6886');R(x+4,y+3,2,7,'#dd6d56');R(x+5,y+6,6,2,'#dd6d56');R(x+2,y+1,6,2,'#4d3b4e');R(x+12,y-2,2,7,'#dd6d56');R(x+10,y-3,4,2,'#d5d8e5');if(riding()&&Math.sin(gm.clock*9)>0)R(x+15,y+1,1,2,'#ffe08a');}

export function printer(){if(!up('printer'))return;const {x,y}=PRINT,on=gm.S.job&&!gm.lampsOff;
R(x,y+13,21,2,'#4a354066');R(x,y+8,20,6,'#46507a');R(x,y+8,20,1,'#a9b5d8');R(x+2,y+10,7,3,'#12172a');R(x+3,y+11,on?1+Math.round(jobP()*4):3,1,on?'#ffc46b':'#6bd38a');R(x+12,y+11,2,1,'#ef8f53');R(x+15,y+11,2,1,'#c5cddb');
R(x+1,y-7,18,15,'#1b2238');R(x+1,y-9,18,3,'#e6e9f2');R(x+1,y-7,18,1,'#99a4b9');R(x,y-9,2,17,'#cbd3df');R(x+18,y-9,2,17,'#99a4b9');
const h=on?x+2+Math.round(Math.abs((gm.clock*14%22)-11)):x+5;R(x+2,y-4,16,1,'#6d6886');R(h,y-5,5,4,'#ef8f53');R(h,y-5,5,1,'#ffc08a');R(h+2,y-1,1,2,'#fff0a8');
R(x+4,y+6,12,2,'#c5bfd2');if(on){const q=Math.max(1,Math.round((1-Math.min(1,Math.max(0,gm.S.job.t/8)))*4.8));R(x+7,y+6-q,6,q,'#8fdcf2');R(x+7,y+6-q,6,1,'#d9f7ff');}
const fin=!on&&ALL.find(k=>gm.S.out[k]>0);if(fin){g.drawImage(spr(fin),x+6,y-2);if(Math.sin(gm.clock*4)>0){R(x+15,y-14,1,3,'#fff3b0');R(x+14,y-13,3,1,'#fff3b0');}}
R(x+3,y-3,1,8,'#ffffff22');R(x+5,y-6,1,3,'#ffffff33');const a=on?gm.clock*9:0;R(x+20,y-5,4,8,'#6d6886');R(x+21,y-4,3,6,'#ef8f53');R(x+21+Math.round(Math.cos(a)),y-2+Math.round(Math.sin(a)),2,2,'#3a344f');}

export function terminal(){const {x,y}=TERM;R(x,y+13,15,2,'#4a354066');R(x+1,y+8,12,6,'#8f4f4a');R(x+1,y+8,12,1,'#d9774f');R(x+4,y+10,6,2,'#2d2a3d');R(x+5,y+10,4,1,'#ffc46b');
R(x,y-5,14,13,'#cbd3df');R(x+13,y-5,1,13,'#99a4b9');R(x+1,y-3,12,9,'#12302f');const w=Math.abs(Math.round(Math.cos(gm.clock*1.6)*2))+1;R(x+5-w,y,w*2,2,'#ffb347');R(x+5-Math.ceil(w/2),y-1,Math.ceil(w/2)*2,4,'#ffb347');R(x+4,y,2,2,'#ffe08a');
R(x+8,y-1,4,1,'#7ff0b0');R(x+8,y+1,3,1,'#4fb88a');if(Math.sin(gm.clock*5)>0)R(x+8,y+3,4,1,'#bfffd8');
for(let i=0;i<14;i+=2)R(x+i,y-8,2,3,i%4?'#fff0d8':'#d8575f');R(x-1,y-6,16,1,'#a8404c');R(x+11,y-12,1,4,'#8993aa');R(x+10,y-13,3,2,Math.sin(gm.clock*3)>0?'#ff7468':'#8a3f45');}

export function airlock(){g.save();g.translate(gm.LK.ex,gm.LK.ey);if(gm.LK.dx){g.scale(gm.LK.dx,1);g.translate(-248,-136);lockSide();}else{g.scale(1,gm.LK.dy);lockUp();}g.restore();}

export const lockLight=()=>P.lock?(Math.sin(gm.clock*12)>0?'#ffc46b':'#7a5030'):gm.S.power<1?'#5a3b4a':gm.air>.5?'#6bd38a':'#ef6f5b',airCol=()=>gm.air>.6?'#8bd66f':gm.air>.2?'#ffc46b':'#ef6f5b';

export const hopFill=n=>Math.round(n*clamp(hopN()/hopCap(),0,1));

// round barometer, 0 to 1.5 bar, with the breathable part in green
export function baro(x,y,v){for(let j=-5;j<=5;j++){const w=Math.round(Math.sqrt(30-j*j));R(x-w,y+j,w*2+1,1,'#2a2342');if(Math.abs(j)<5){const u=Math.round(Math.sqrt(19-j*j));R(x-u,y+j,u*2+1,1,'#fff6e0');}}
const at=b=>2.356+clamp(b/1.5,0,1)*4.712;for(let b=.5;b<=1.2;b+=.1)R(x+Math.round(Math.cos(at(b))*3.6),y+Math.round(Math.sin(at(b))*3.6),1,1,'#4f9a4a');
const a=at(v);for(let k=0;k<=3;k++)R(x+Math.round(Math.cos(a)*k),y+Math.round(Math.sin(a)*k),1,1,'#d8434e');R(x,y,1,1,'#2a2342');}

export function lockUp(){const u=P.suit;if(up('cargo')){R(16,0,13,25,'#8993aa');R(18,2,9,21,'#332c49');const f=hopFill(19);R(19,22-f,7,f,'#d9a968');R(27,0,2,25,'#e6b05f');}
R(-17,-7,34,36,'#c5cddb');R(-17,-7,2,36,'#f0f3f8');for(let y=-2;y<24;y+=4)for(let x=-10;x<10;x+=4)R(x,y,4,Math.min(4,24-y),(x+y+12)/4%2?'#696680':'#5f5c77');
R(-16,1,6,16,'#332c49');if(u<4){R(-15,2,4,4,'#f0f1f7');R(-14,3,2,2,'#33507f');}if(u<2){R(-15,7,4,5,'#e4e7f0');R(-15,10,4,1,'#ef8f53');}if(u<1)R(-15,13,4,3,'#c4cbdc');
baro(13,7,gm.air*gm.S.bar);R(12,16,3,2,lockLight());if(gm.air<1){g.globalAlpha=(1-gm.air)*.3;R(-10,-2,20,26,'#1b2a5c');g.globalAlpha=1;}
for(const [y,o] of [[-7,gm.dIn],[23,gm.dOut]]){R(-17,y,7,6,'#dfe5ee');R(10,y,7,6,'#dfe5ee');R(-10,y+1,20,4,'#474360');const w=Math.round(10*(1-o));if(w>0){R(-10,y+1,w,4,'#e6b05f');R(-10,y+4,w,1,'#a9713f');R(10-w,y+1,w,4,'#e6b05f');R(10-w,y+4,w,1,'#a9713f');}}}

export function lockSide(){const suit=P.suit;if(up('cargo')){R(246,151,26,15,'#8993aa');R(248,154,22,9,'#332c49');const f=hopFill(20);R(249,155,f,7,'#d9a968');R(246,164,26,2,'#e6b05f');R(247,167,24,1,'#4b456366');}
R(249,152,27,3,'#4b456355');R(242,111,34,41,'#c5cddb');R(242,111,34,2,'#f0f3f8');R(246,114,26,12,'#7f88a3');
for(let y=126;y<146;y+=4)for(let x=246;x<272;x+=4)R(x,y,Math.min(4,272-x),4,(x-246+y-126)/4%2?'#696680':'#5f5c77');
R(246,125,26,3,'#4d4a68');R(246,146,26,6,'#aab4c7');R(246,146,26,1,'#eef2f7');for(let x=248;x<270;x+=6)R(x,149,3,1,'#e6b05f');
R(248,114,11,12,'#332c49');R(249,115,9,1,'#8b85a1');
if(suit<3)R(256,118,2,6,'#8b8fae');if(suit<4){R(250,115,7,5,'#f0f1f7');R(251,116,5,3,'#33507f');R(254,116,1,1,'#a8e3ff');}
if(suit<2){R(250,120,7,4,'#e4e7f0');R(250,122,7,1,'#ef8f53');}if(suit<1){R(250,124,3,2,'#c4cbdc');R(254,124,3,2,'#c4cbdc');}
baro(266,119,gm.air*gm.S.bar);R(265,122,3,2,lockLight());
if(gm.air<1){g.globalAlpha=(1-gm.air)*.3;R(246,126,26,20,'#1b2a5c');g.globalAlpha=1;}
for(const [x,o] of [[241,gm.dIn],[271,gm.dOut]]){R(x,110,6,16,'#dfe5ee');R(x+5,111,1,15,'#99a4b9');R(x,146,6,7,'#dfe5ee');R(x+5,146,1,7,'#99a4b9');R(x+1,126,4,20,'#474360');
const h=Math.round(10*(1-o));if(h>0){R(x+1,126,4,h,'#e6b05f');R(x+4,126,1,h,'#a9713f');R(x+1,146-h,4,h,'#e6b05f');R(x+4,146-h,1,h,'#a9713f');R(x+1,125+h,4,1,'#8a5a38');}}}


export const tw=t=>[...t].reduce((a,c)=>a+GL[c].length/5+1,-1);

export function tiny(t,x,y,c){for(const ch of t){const b=GL[ch],w=b.length/5;for(let i=0;i<b.length;i++)if(b[i]==='1')R(x+i%w,y+(i/w|0),1,1,c);x+=w+1;}}

export function furnaceDraw(){const {x,y}=FURNACE,on=busyWith('furnace')&&!gm.lampsOff,f=Math.sin(gm.clock*13)>0;R(x,y+13,19,2,'#4a354066');R(x+12,y-10,4,9,'#6d6886');R(x+11,y-11,6,2,'#8993aa');R(x,y-3,18,17,'#8a8398');R(x,y-3,18,2,'#c5bfd2');R(x+17,y-1,1,15,'#5b5570');R(x+3,y+2,12,8,'#2a1e28');
if(on){R(x+4,y+5,10,5,'#e2622f');R(x+5,y+(f?3:4),3,6,'#ffb347');R(x+10,y+(f?4:3),3,6,'#ffb347');R(x+7,y+6,4,4,'#ffe08a');if(Math.sin(gm.clock*7)>.4)R(x+13,y-14-(gm.clock*9|0)%4,2,2,'#c9c4d888');}else R(x+5,y+8,8,2,'#5a4248');for(let i=4;i<15;i+=3)R(x+i,y+2,1,8,'#5b5570');R(x+2,y+12,2,2,on?'#ffc46b':'#6bd38a');}

export function grinderDraw(){const {x,y}=GRINDER,on=busyWith('grinder')&&!gm.lampsOff,j=on?(gm.clock*30|0)%2:0;R(x,y+13,17,2,'#4a354066');R(x,y+4,16,10,'#46507a');R(x,y+4,16,1,'#a9b5d8');R(x+2+j,y-7,12,3,'#cbd3df');R(x+4+j,y-4,8,4,'#99a4b9');R(x+6+j,y,4,4,'#6d6886');R(x+5+j,y-9,3,3,'#f0a8d0');R(x+9+j,y-8,2,2,'#fff0f8');
const a=on?gm.clock*12:.7;R(x+5,y+6,6,6,'#12172a');R(x+7+Math.round(Math.cos(a)*2),y+8+Math.round(Math.sin(a)*2),2,2,'#cbd3df');R(x+7-Math.round(Math.cos(a)*2),y+8-Math.round(Math.sin(a)*2),2,2,'#99a4b9');R(x+13,y+6,2,2,on?'#ffc46b':'#6bd38a');if(on&&Math.random()<.3)R(x+2+Math.random()*12,y+2,1,1,'#fff0f8');}

export function pressDraw(){const {x,y}=PRESS,k=busyWith('press'),on=k&&!gm.lampsOff,p=gm.S.prog.press||0,d=on?Math.round(Math.abs(Math.sin(p*Math.PI*3))*6):0;R(x,y+13,19,2,'#4a354066');R(x,y+8,18,6,'#46507a');R(x,y+8,18,1,'#a9b5d8');R(x+1,y-9,3,17,'#8993aa');R(x+14,y-9,3,17,'#8993aa');R(x,y-11,18,4,'#cbd3df');R(x+7,y-7,4,4+d,'#c5bfd2');R(x+4,y-3+d,10,3,'#6d6886');R(x+5,y+6,8,2,'#6d6886');if(on){R(x+6,y+5,6,1,'#ff8a3d');if(d>4)R(x+3+Math.random()*12,y+4,1,1,'#ffe08a');}R(x+2,y+10,2,2,on?'#ffc46b':'#6bd38a');}

export function centDraw(){const {x,y}=CENT,on=busyWith('centrifuge')&&!gm.lampsOff,a=on?gm.clock*16:0;R(x,y+13,17,2,'#4a354066');R(x,y+3,16,11,'#cbd3df');R(x,y+13,16,1,'#8993aa');R(x+1,y-3,14,6,'#46507a');R(x+2,y-5,12,2,'#a9b5d8');R(x+3,y-2,10,4,'#12172a');for(let i=0;i<3;i++){const t=a+i*2.094;R(x+7+Math.round(Math.cos(t)*4),y-1+Math.round(Math.sin(t)),2,2,on?'#aaff66':'#6d8a55');}R(x+2,y+6,7,4,'#12172a');R(x+3,y+7,on?1+Math.round((gm.S.prog.centrifuge||0)*4):2,2,on?'#aaff66':'#4a6a3a');R(x+11,y+7,3,3,'#ffe08a');R(x+12,y+8,1,1,'#2d2a3d');}

export function drawPipes(){for(const [a,b] of gm.S.pipes){if([a,b].some(k=>ITEMS[k]?!owned(k):!item(k)))continue;const A=item(a),B=item(b),x0=Math.round(A.x+A.w/2),y0=A.y+A.h-3,x1=Math.round(B.x+B.w/2),y1=B.y+B.h-3,el=[a,b].find(k=>isSplitter(obj(k))),rec=[a,b].find(k=>isRecycler(obj(k))||isCell(obj(k))),flow=el?splitWorks(obj(el)):rec?isCell(obj(rec))?cellWorks(obj(rec)):recyclerWorks(obj(rec)):a==='o2gen'||b==='o2gen'?gm.genOn:(a==='melt'||b==='melt')&&gm.S.ice>0&&hasRoom(supplyOf('melt'),2)&&live('melt')&&!gm.lampsOff;
const from=el?b===el:rec?a===rec:b==='o2gen'||a==='melt',pts=[];for(let x=x0;x!==x1;x+=Math.sign(x1-x0))pts.push([x,y0]);for(let y=y0;y!==y1;y+=Math.sign(y1-y0))pts.push([x1,y]);pts.push([x1,y1]);
for(const [x,y] of pts)R(x-1,y-1,4,4,'#4d4a68');pts.forEach(([x,y],i)=>{R(x,y,2,2,'#99a4b9');if(flow&&((from?i:pts.length-i)-(gm.clock*16|0)+9999)%12<3)R(x,y,2,2,'#8fdcf2');});}}

export function tankDraw(r=TANK,id='wtank'){const {x,y}=r,f=clamp((gm.S.tankw[id]||0)/tankCap(),0,1),h=Math.round(14*f);R(x,y+15,15,2,'#4a354066');R(x+1,y-6,12,22,'#8993aa');R(x+1,y-6,12,2,'#e6e9f2');R(x,y-3,14,2,'#cbd3df');R(x,y+11,14,2,'#cbd3df');R(x+3,y-2,8,14,'#1d2a55');R(x+3,y+12-h,8,h,'#4aa3d8');if(h){R(x+3,y+12-h+(Math.sin(gm.clock*2)>0?0:1),8,1,'#b9f0ff');}R(x+4,y-1,1,10,'#ffffff33');R(x+2,y+16,2,2,'#46507a');R(x+10,y+16,2,2,'#46507a');}

export function o2Draw(){const {x,y}=O2GEN,on=gm.genOn;R(x,y+13,19,2,'#4a354066');R(x,y-2,18,16,'#e3e6ef');R(x+17,y-1,1,15,'#99a4b9');R(x,y-2,18,2,'#fff');R(x+2,y-10,6,9,'#c5cddb');R(x+3,y-9,4,8,'#1d2a55');R(x+3,y-5,4,4,'#4aa3d8');if(on)for(let i=0;i<3;i++)R(x+3+(i*3)%4,y-2-((gm.clock*9+i*3)%7|0),1,1,'#d9f7ff');
const a=on?gm.clock*14:.6;R(x+9,y+2,7,7,'#2a2342');for(let i=0;i<3;i++)R(x+12+Math.round(Math.cos(a+i*2.094)*2),y+5+Math.round(Math.sin(a+i*2.094)*2),1,1,'#cbd3df');R(x+2,y+2,5,3,'#12302f');R(x+3,y+3,Math.max(1,Math.round(3*clamp(gm.S.bar/1.2,0,1))),1,gm.S.bar<.5?'#ff7468':'#7ff0b0');R(x+2,y+8,2,2,on?'#ffc46b':o2Can()?'#6bd38a':'#ef6f5b');R(x+2,y+11,14,1,'#8fdcf2');}

export function drawWall(m){const {x,y,w,h}=wallRect(m.k,m.at),k=m.k;
if(k==='window'){const hz=w>h,day=daylight()>.5,glass=day?'#4aa3d8':'#1d2a55';R(x,y,w,h,'#e8f0f8');R(x+1,y+1,w-2,h-2,'#27406e');R(x+2,y+2,w-4,h-4,glass);
if(hz){R(x+(w>>1),y+1,1,h-2,'#e8f0f8');if(day){R(x+3,y+2,4,1,'#d9f7ff');R(x+(w>>1)+3,y+3,3,1,'#d9f7ff');}else{R(x+5,y+3,1,1,'#fff6e0');R(x+17,y+4,1,1,'#fff6e0');R(x+15,y+2,2,2,'#4aa3d8');}}
else{R(x+1,y+(h>>1),w-2,1,'#e8f0f8');if(day){R(x+2,y+3,1,4,'#d9f7ff');R(x+3,y+(h>>1)+3,1,3,'#d9f7ff');}else{R(x+3,y+4,1,1,'#fff6e0');R(x+4,y+17,1,1,'#fff6e0');R(x+2,y+15,2,2,'#4aa3d8');}}return;}
R(x+1,y+h,w,1,'#4a354066');R(x,y,w,h,'#cbd3df');R(x,y,w,1,'#f0f3f8');R(x,y+h-1,w,1,'#8993aa');R(x+2,y+2,w-4,h-4,'#12302f');
if(k==='wbeacon'){const lit=gm.S.power>0&&Math.sin(gm.clock*4+x)>0,cx=x+(w>>1),cy=y+(h>>1);R(cx-2,cy-2,4,4,lit?'#ff8a80':'#8a3f45');if(lit){R(cx-1,cy-1,2,2,'#ffe0dc');R(cx-4,cy,1,1,'#ff8a80');R(cx+3,cy,1,1,'#ff8a80');}}
else if(k==='wterm'){const cx=x+(w>>1)-2,cy=y+(h>>1)-2;R(cx,cy+1,4,2,'#ffb347');R(cx+1,cy,2,4,'#ffb347');R(cx+1,cy+1,2,2,'#ffe08a');R(x+3,y+3,2,1,'#7ff0b0');if(Math.sin(gm.clock*5)>0)R(x+w-5,y+h-4,2,1,'#4fb88a');}
else{const c=['#e8ab92','#a8f0d4','#d8ccff','#fff0f8'];for(let j=3,n=0;j<h-4;j+=4)for(let i=3;i<w-4;i+=4){R(x+i,y+j,3,3,'#46507a');R(x+i+1,y+j+1,1,1,c[n++%4]);}}}

export function labDraw(){if(!up("lab"))return;const v=benchView();paintLab(R,v,!gm.lampsOff,v.run?gm.labWork||0:0,gm.clock);}

export function button({x,y}=BTN){const lit=gm.S.pad&&gm.RK.s==='idle'&&!gm.S.go;R(x-1,y+7,11,2,'#4b456366');R(x,y-3,8,11,'#cbd3df');R(x+7,y-3,1,11,'#99a4b9');R(x,y+4,8,2,'#ffc46b');R(x+2,y+4,2,2,'#2d2a3d');R(x+6,y+4,2,2,'#2d2a3d');R(x+1,y-5,6,3,'#7a2530');R(x+1,y-7,6,3,lit&&Math.sin(gm.clock*6)>0?'#ff8a80':'#d8434e');R(x+2,y-7,2,1,'#ffc2b8');}

export const batCol=(o,on)=>{const f=(o.e||0)/capOf(o);return!on?'#ef9a5b':f>.5?'#8bd66f':f>.2?'#ffd36e':'#ff7468';};

export function drawBat(o,on){const {x,y,w}=o,t=y-6,h=o.h+6,c=batCol(o,on),n=''+Math.round(o.e||0);
R(x+1,t+h-1,w+1,2,'#4b456366');R(x+2,t+h-2,3,2,'#23283f');R(x+w-5,t+h-2,3,2,'#23283f');R(x+3,t-2,3,2,'#ef8f53');R(x+w-6,t-2,3,2,'#c5cddb');
R(x+1,t,w-2,h-2,'#46507a');R(x,t+1,w,h-4,'#46507a');R(x,t+2,1,h-6,'#7f8cb8');R(x+w-1,t+2,1,h-6,'#2f3658');R(x+1,t,w-2,2,'#a9b5d8');R(x+1,t+h-3,w-2,1,'#2f3658');R(x+w-4,t,2,1,on?'#8bd66f':'#ff6a55');
R(x+2,t+3,w-4,7,'#12172a');tiny(n,x+(w>>1)-Math.floor(tw(n)/2),t+4,c);
const k=o.big?5:4,cw=o.big?3:2,a=x+((w-(k*(cw+1)-1))>>1),lit=Math.ceil((o.e||0)/capOf(o)*k-.01);for(let i=0;i<k;i++){const q=a+i*(cw+1);R(q,t+11,cw,h-15,i<lit?c:'#242a45');if(i<lit)R(q,t+11,1,h-15,'#ffffff55');}}

import {isChest,paintChest} from './chests.js';
import {dataObjs,isData,paintData} from './digital.js';
import {linkOf,paintLink} from './mach-link.js';
import {drawFlow} from './flow.js';
import {isPort} from './ports.js';
import {paintRecycler} from './farm-art.js';
import {cozyGlow,isCozy,paintCozy} from './cozy.js';
import {isRecycler,recyclerWorks} from './recycler.js';
import {GASDEV,gasDevs,isCell,isGasDev,isSplitter,portObj} from './gas.js';
import {splitWorks} from './electro.js';
import {cellWorks} from './fuel-cell.js';
import {drawGas,drawPadTank,drawGasPipes,drawPorts} from './gas-ui.js';
import {hasLink,linksOf,moving,netOf,online} from './datanet.js';
import {paintCrate} from './salvage.js';
import {isXMach,paintXMachine} from './machines.js';
import {PICK_R,pickerState} from './picker.js';
import {paintAutomationRange,paintPicker} from './farm-automation-art.js';
import {SOW_R,sowerState} from './sower.js';
import {paintSower} from './sower-art.js';
import {paintBreeder} from './seed-art.js';
import {inUse,isBreeder} from './breeding.js';
import {pcState,sowersOf} from './farmpc.js';
import {gasPcLook,isGasPc} from './gas-pc.js';
import {paintGas,paintPort} from './gas-art.js';
import {HUE,cargoHues,cartHome,cartState,chestsBeside} from './farmcart.js';
import {paintDock,paintFarmcart,paintFarmpc} from './farmcart-art.js';
export function lightServing(o, active) {
  return !!o.id && !gm.lampsOff && gm.pace>0 && !(gm.arr && gm.arrD.id==='g'+o.id)
    && active.some(q=>lightCovers(o,plantAtRest(q)));
}

// Ribbed reflector, split pink LEDs and a telescoping post on an eight-unit foot.
export function paintGrowLight({x,y}, on) {
  R(x,y+4,8,4,'#37334e');
  R(x+1,y+3,6,3,'#9296b1');
  R(x+1,y+3,5,1,'#ced6e5');
  R(x+5,y+5,2,1,on?'#baffb0':'#514c68');
  R(x+2,y-6,4,11,'#45415c');
  R(x+3,y-5,2,8,'#9296b1');
  R(x+3,y-4,1,6,'#edf1ff');
  R(x+2,y,4,1,'#756399');
  R(x+1,y-10,6,5,'#39344f');
  R(x,y-9,8,4,'#51456c');
  R(x+1,y-9,6,1,'#e9e3fc');
  R(x,y-8,8,1,'#a799c6');
  R(x,y-6,8,1,on?'#ff9ae8':'#846288');
  for(const dx of [1,4])R(x+dx,y-6,3,1,on?'#fff3fe':'#bc92b7');
  if(on) {
    R(x-1,y-5,10,2,'#ff9dea59');
    R(x-2,y-3,12,3,'#ff9dea28');
  }
}

export const pickerPreview=(o,ok)=>automationPreview(o,ok,PICK_R);
export const sowerPreview=(o,ok)=>automationPreview(o,ok,SOW_R);
function automationPreview(o,ok,radius){
  const covered=paintAutomationRange(o,R,spots().map(q=>q.r),radius);
  outline(o,ok?'#9df08a':'#ff7468');
  return covered;
}
// a rover on its way stands on its own place in the drawing order; r: its top left. On its dock it is drawn with the dock
function drawCart(o,r,s){paintFarmcart(r,R,{...s,heading:o.cart?.h??1,load:cargoHues(o),clock:gm.clock});}
const rover=o=>[o.cart.y+4,smooth(o.cart,()=>drawCart(o,{x:Math.round(o.cart.x)-8,y:Math.round(o.cart.y)-8},cartState(o)))];
// the dock that is being placed or moved: corners in yellow around the chests it can use
export function cartPreview(o,ok){const l=chestsBeside(o);for(const c of l)outline(c,'#ffe08a');outline(o,ok?'#9df08a':'#ff7468');return l;}
// the computer that is being placed or moved: corners in yellow around its sowers
export function pcPreview(o,ok){const l=o.id?sowersOf(o):[];for(const s of l)outline(s,'#ffe08a');outline(o,ok?'#9df08a':'#ff7468');return l;}
export const lightPreview=(o,ok)=>reachPreview(o,ok,LIGHT_R,'#ffe1f6');
// the reach of a thing that is being placed or moved: a dotted circle, and corners around every growing place whose middle is in it
export function reachPreview(o, ok, radius, colour) {
  const [x,y]=mid(o);
  for(let i=0;i<96;i++){
    const a=i*Math.PI/48;
    R(x+radius*Math.cos(a),y+radius*Math.sin(a),1,1,colour+'d9');
  }
  for(const {r} of spots())if(within(o,r,radius)){
    for(const dx of [0,r.w-1])for(const dy of [0,r.h-1]){
      R(r.x+dx-(dx?2:0),r.y+dy,3,1,colour);
      R(r.x+dx,r.y+dy-(dy?2:0),1,3,colour);
    }
  }
  outline(o,ok?'#9df08a':'#ff7468');
}

export function drawObj(o,onLight=false){if(isLight(o)){paintGrowLight(o,onLight);return;}if(o.k==='garage'||o.k==='gasbay'){paintGarage(o,g,R);if(isGasDev(o))for(const p of GASDEV[o.k].ports)paintPort([o.x+p.x,o.y+p.y],R);return;}if(isChest(o)){paintChest(o,g);return;}if(isCozy(o)){paintCozy(o,R);return;}if(isPlanter(o)){drawPlanter(o);return;}if(isData(o)){paintData(o,R,!!o.id&&online(netOf(o)),gm.clock);return;}if(isXMach(o)&&!isGasDev(o)){paintXMachine(o,R);return;}if(isPicker(o)){paintPicker(o,R,o.id?pickerState(o):{});return;}if(isBreeder(o)){R(o.x+1,o.y+15,14,2,'#1d183044');paintBreeder(o,R,{active:inUse(o),clock:gm.clock});return;}if(isSower(o)){paintSower(o,R,o.id?sowerState(o):{});return;}if(isCart(o)){const s=o.id?cartState(o):{docked:true};paintDock(o,R,s);if(s.docked)drawCart(o,o,s);return;}if(isGasPc(o)){paintGas(R,'computer',o,{powered:!o.id||!gm.lampsOff,off:!!o.id&&!!o.off,rules:o.id?gasPcLook(o):[]});return;}if(isPc(o)){const s=o.id?pcState(o):{};paintFarmpc(o,R,{...s,crop:s.crop&&(HUE[s.crop]||'#ffe08a')});return;}if(o.k==='wtank'){tankDraw(o,'g'+o.id);return;}if(isGasDev(o)){drawGas(o,R);return;}if(isRecycler(o)){paintRecycler(o,R,{active:!!o.id&&recyclerWorks(o),blackout:gm.lampsOff,clock:gm.clock});return;}const {x,y}=o,on=o.id&&wired('g'+o.id);
if(o.k==='rtg'){const w=o.w,h=o.h+6,t=y-6;R(x+1,y+o.h-1,w,2,'#4b456366');for(let i=0;i<w;i+=4)R(x+i,t+1,2,h-3,'#6d6886');R(x+3,t-2,w-6,h,'#3a344f');R(x+3,t-2,w-6,2,'#c5bfd2');const p=Math.sin(gm.clock*2+x)>0;for(let j=t+2;j<t+h-4;j+=3)R(x+5,j,w-10,2,p?'#ffb347':'#e08a3a');R(x+w/2-1,t-4,2,2,on?'#8bd66f':'#ef6f5b');R(x+4,y+o.h-3,w-8,2,'#ffe08a');for(let i=x+5;i<x+w-5;i+=4)R(i,y+o.h-3,2,2,'#2d2a3d');return;}
if(o.big&&o.k==='solar'){R(x+8,y+20,3,5,'#6d6886');R(x+29,y+20,3,5,'#6d6886');R(x,y,40,21,'#d5d8e5');R(x+1,y+1,38,19,'#28497f');for(let k=5;k<38;k+=6)R(x+k,y+1,1,19,'#6d9fcb');R(x+1,y+7,38,1,'#6d9fcb');R(x+1,y+13,38,1,'#6d9fcb');if(daylight()>.5&&(o.dust||0)<.5)R(x+3+(gm.clock*4+x|0)%33,y+2,2,4,'#cfeeff');for(let k=0;k<(o.dust||0)*170;k++)R(x+1+(k*37)%38,y+1+(k*53+(k/38|0)*5)%19,k%3?1:2,1,k%2?'#a9a1b8':'#c3bacd');R(x+19,y+21,2,2,on?'#8bd66f':'#ef6f5b');return;}
if(o.k==='bat'){drawBat(o,on);return;}if(o.k==='shelter'){shelterDraw(o);return;}
if(o.k==='orerig'){const run=on&&!(gm.LINK.has('g'+o.id)?gm.lampsOff:gm.B.off)&&!o.buf&&rigNode(o)!==null,c=o.a&&MCOL[area(o.a)?.k]?.[1]||'#ffe08a',b=run?Math.round(Math.sin(gm.clock*11+x)):0;R(x,y+15,17,2,'#4b456366');R(x,y+10,5,6,'#5d6b9a');R(x+11,y+10,5,6,'#5d6b9a');R(x,y+10,16,1,'#8993aa');R(x+2,y-5,2,15,'#c5cddb');R(x+12,y-5,2,15,'#9aa1b3');R(x+2,y+2,12,1,'#8993aa');R(x+1,y-7,14,3,'#efc078');R(x+5,y-3+b,6,6,'#d5d8e5');R(x+5,y-3+b,6,1,'#fff6e0');R(x+6,y+3+b,4,3,c);R(x+7,y+6+b,2,6,'#8993aa');R(x+7,y+8+b,2,1,'#5b5570');if(o.buf){R(x+6,y+12,4,4,MCOL[o.item]?.[0]||c);R(x+7,y+12,2,1,'#ffffff88');}R(x+7,y-9,2,2,!on?'#ef6f5b':run?'#8bd66f':'#ffe08a');if(run&&(gm.clock*7|0)%2){R(x+4,y+13,1,1,c);R(x+11,y+12,1,1,c);}return;}
if(o.k==='miner'){const i=nodeUnder(o),run=on&&!(gm.LINK.has('g'+o.id)?gm.lampsOff:gm.B.off)&&!o.buf&&i!==null&&nodeLeft(i)>0,b=run?Math.round(Math.sin(gm.clock*9+x)):0;R(x+1,y+15,15,2,'#4b456366');R(x,y+11,4,5,'#6d6886');R(x+12,y+11,4,5,'#6d6886');R(x+2,y-4,2,16,'#e3a454');R(x+12,y-4,2,16,'#e3a454');R(x+1,y-6,14,3,'#efc078');R(x+6,y-2+b,4,9,'#d5d8e5');R(x+7,y+7+b,2,5,'#8fdcf2');if(o.buf){R(x+6,y+12,4,4,'#69bddf');R(x+7,y+12,2,1,'#d9f7ff');}R(x+7,y-8,2,2,!on?'#ef6f5b':run?'#8bd66f':'#ffe08a');if(run&&(gm.clock*6|0)%2){R(x+4,y+10,1,1,'#d9f7ff');R(x+11,y+9,1,1,'#d9f7ff');}return;}
if(o.k==='beacon'){const lit=on&&(gm.LINK.has('g'+o.id)?gm.S.power>0:!gm.B.off)&&Math.sin(gm.clock*4+x)>0;R(x,y+6,9,2,'#4b456366');R(x,y+4,8,3,'#46507a');R(x,y+4,8,1,'#a9b5d8');R(x+3,y-8,2,12,'#c5cddb');R(x+2,y-3,4,1,'#8993aa');R(x+2,y-12,4,4,lit?'#ff8a80':'#8a3f45');R(x+3,y-13,2,1,lit?'#ffc2b8':'#8993aa');return;}
if(o.k==='solar'){const dl=daylight();R(x+11,y+13,3,5,'#6d6886');R(x,y,25,14,'#d5d8e5');R(x+1,y+1,23,12,'#2e568f');for(let k=0;k<3;k++)R(x+6+k*6,y+1,1,12,'#6d9fcb');R(x+1,y+6,23,1,'#6d9fcb');if(dl>.5&&(o.dust||0)<.5)R(x+3+(gm.clock*3+x|0)%19,y+2,1,3,'#cfeeff');for(let k=0;k<(o.dust||0)*75;k++)R(x+1+(k*37)%23,y+1+(k*53+(k/23|0)*5)%12,k%3?1:2,1,k%2?'#a9a1b8':'#c3bacd');R(x+12,y+15,1,1,on?'#8bd66f':'#ef6f5b');}
else{R(x,y+4,7,2,'#4b456366');R(x+2,y-12,2,17,'#8b85a1');R(x+2,y-12,1,17,'#c5bfd2');R(x-1,y-13,8,2,'#6d6886');R(x+2,y-15,2,2,on?'#8bd66f':'#ef6f5b');}}

export function drawWire(p,q,c,flow){const d=Math.hypot(q[0]-p[0],q[1]-p[1]),n=Math.max(2,Math.ceil(d/1.2)),sag=Math.min(9,d*.12);for(let i=0;i<=n;i++){const t=i/n;R(p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t+Math.sin(t*Math.PI)*sag,1,1,flow!=null&&((i-Math.floor(flow))%16+16)%16<2?'#ffe08a':c);}}

export function outline(r,c){R(r.x-2,r.y-2,r.w+4,1,c);R(r.x-2,r.y+r.h+1,r.w+4,1,c);R(r.x-2,r.y-1,1,r.h+2,c);R(r.x+r.w+1,r.y-1,1,r.h+2,c);}

export const dotPos=new WeakMap();

export const dotSpeed=f=>clamp(3*Math.sqrt(Math.abs(f)*60),1.5,40);

export function drawWires(){const dt=clamp(gm.clock-gm.dotT,0,.1);gm.dotT=gm.clock;for(const w of gm.S.wires){const [a,b]=w,f=gm.flowOf.get(w)||0;let p=dotPos.get(w)||0;if(f){p=(p+Math.sign(f)*dotSpeed(f)*dt+16)%16;dotPos.set(w,p);}drawWire(anchor(a,b),anchor(b,a),gm.loose.has(w)?'#ff7468':'#2b2640',f?p:null);}
for(const o of gm.S.mlinks)paintLink(o,R,online(netOf(o)));for(const w of gm.S.dataLinks){const [a,b]=w.map(obj);if(a&&b)drawWire(socket(a),socket(b),cableLen(...w)>CABLE?'#ff7468':moving(a)||moving(b)?'#6a5a94':online(netOf(a))?'#b48cff':'#7a62b0');}}
// where a data cable goes in
const socket=o=>o.on?[o.x+o.w+1,o.y+o.h-5]:isPort(o)?[o.x+8,o.y+7]:[o.x+o.w,o.y+6]; // hatches go against the sides of a port

// how far one cable goes from here: a soft area with a dotted edge. Around the base it follows the walls
export function drawRange(at,col='#9df08a'){const boxes=at==='base'?gm.S.rooms.flatMap(rangeBoxes):[(p=>[...p,...p])(mid(typeof at==='string'?obj(at):at))];
g.fillStyle=col;g.globalAlpha=.09;g.beginPath();for(const [l,t,r,b] of boxes){g.moveTo(r+CABLE,b);g.arc(r,b,CABLE,0,Math.PI/2);g.arc(l,b,CABLE,Math.PI/2,Math.PI);g.arc(l,t,CABLE,Math.PI,Math.PI*1.5);g.arc(r,t,CABLE,Math.PI*1.5,Math.PI*2);g.closePath();}g.fill();g.globalAlpha=1;
const gap=(x,y,[l,t,r,b])=>Math.hypot(x-clamp(x,l,r),y-clamp(y,t,b)),dot=(x,y,own)=>{if(!boxes.some(k=>k!==own&&gap(x,y,k)<CABLE-.5))R(x-1,y-1,2,2,col);};
for(const k of boxes){const [l,t,r,b]=k;for(let x=l;x<r;x+=7){dot(x,t-CABLE,k);dot(x,b+CABLE,k);}for(let y=t;y<b;y+=7){dot(l-CABLE,y,k);dot(r+CABLE,y,k);}for(let i=0;i<80;i++){const a=i/80*Math.PI*2,c=Math.cos(a),s=Math.sin(a);dot((c>0?r:l)+c*CABLE,(s>0?b:t)+s*CABLE,k);}}}

// the ores an ore rig works, while it is being placed or its menu is open
function patchMarks(o){const a=rigPatch(o);if(!a)return;const x=o.x+8,y=o.y+8;for(const i of a.ids){const n=node(i);if(n.dead)continue;const c=MCOL[a.k][1],l=Math.hypot(n.x+8-x,n.y+6-y);outline(n,c);for(let d=14;d<l-10;d+=6)R(x+(n.x+8-x)*d/l,y+(n.y+6-y)*d/l,1,1,c);}}
export function arrange(){layGhost();if(gm.wire&&/^g\d/.test(gm.wire.a)&&!(gm.wire.gas?portObj(gm.wire.a):obj(gm.wire.a)))gm.wire.a=null; // picked up while a cable was being drawn from it
{const o=gm.arr?gm.arrD.id==='new'?gm.NEW:obj(gm.arrD.id):gm.menuId&&obj(gm.menuId);if(o&&o.k==='orerig')patchMarks(o);}if(gm.wire&&gm.wire.gas){for(const o of gasDevs())outline(o,portObj(gm.wire.a)===o?'#9df08a':'#ffd9a0');drawPorts(R);}else if(gm.wire&&gm.wire.pipe){for(const k of pipeNodes())outline(item(k),gm.wire.a===k?'#9df08a':'#8fdcf2');}else if(gm.wire&&gm.wire.data){const a=gm.wire.a,ds=dataObjs(),at=a?obj(a):gm.ptr&&ds.find(o=>hit({x:o.x,w:o.w,y:o.y-topOf(o),h:o.h+topOf(o)},...gm.ptr,4));if(at)drawRange(at,'#b48cff');
for(const o of ds){const i='g'+o.id;outline(o,a===i?'#fff':!a?'#d8ccff':cableLen(a,i)<=CABLE&&!hasLink(a,i)?'#9df08a':'#8a4a56');}if(a&&obj(a)&&gm.ptr){const p=socket(obj(a));drawWire(p,gm.ptr,Math.hypot(mid(obj(a))[0]-gm.ptr[0],mid(obj(a))[1]-gm.ptr[1])>CABLE?'#ff7468':'#b48cff');}}
else if(gm.wire){const a=gm.wire.a,at=a||gm.ptr&&nodeAt(...gm.ptr);if(at)drawRange(at);const near=a&&a!=='base'?new Set(reach(obj(a),a).map(n=>n[0])):null,can=o=>near?near.has('g'+o.id):a!=='base'||cableLen('base','g'+o.id)<=CABLE;for(const o of gm.S.objs)if(plugs(o))outline(o,a==='g'+o.id?'#fff':!a?'#ffe3ab':can(o)?'#9df08a':'#8a4a56');if(near&&near.has('base')){const q=wallPoint(...mid(obj(a)));R(q[0]-2,q[1]-2,4,4,'#9df08a');}if(gm.wire.a&&gm.ptr){const p=gm.wire.a==='base'?wallPoint(...gm.ptr):anchor(gm.wire.a,'base');drawWire(p,gm.ptr,Math.hypot(p[0]-gm.ptr[0],p[1]-gm.ptr[1])>CABLE?'#ff7468':'#9df08a');}}
if(!gm.arr)return;const r=item(gm.arrD.id),c=gm.arrD.ok?'#9df08a':'#ff7468';if(ITEMS[gm.arrD.id])for(let y=BY;y<gm.BQ.y+gm.BQ.h;y+=8)for(let x=gm.BQ.x;x<gm.BQ.x+gm.BQ.w;x+=8)if(onFloor(x,y))R(x,y,1,1,'#ffe3ab66');
if(gm.arrD.id==='new'){g.globalAlpha=.65;if(isPiece(gm.NEW.k)){const k=tileKey(r.x,r.y),d=gm.NEW.dir,j=gm.NEW.k==='under'&&gm.arrD.ok?joins(k,d):null;drawPiece(g,gm.NEW.k,r.x,r.y,d,j&&{e:j.e});if(j&&j.n)tunnel(j.n,k,d,j.e);}else if(isRoom(gm.NEW.k)){g.globalAlpha=.8;ghostRoom(g,gm.NEW);}else if(gm.NEW.k==='pad'){shifted(deck,r)();shifted(tower,r)();button({x:r.x+22,y:r.y+34});}else drawObj(asObj(gm.NEW));g.globalAlpha=1;}
{const l=linkOf(gm.arrD.id);if(l){drawRange(l,'#b48cff');for(const w of linksOf('g'+l.id)){const q=obj(w.find(i=>i!=='g'+l.id));if(q)outline(q,cableLen(...w)<=CABLE?'#b48cff':'#ff7468');}}}
const o=gm.arrD.id==='new'?gm.NEW:obj(gm.arrD.id);if(isData(o)){drawRange(o,'#b48cff');const [x,y]=mid(o),id=gm.arrD.id;for(const q of dataObjs())if(q!==o&&Math.hypot(mid(q)[0]-x,mid(q)[1]-y)<=CABLE&&(id==='new'||linksOf(id).length<1||hasLink(id,'g'+q.id)))outline(q,'#b48cff');}
if(o&&plugs(o)&&!isData(o)){const l=reach(o,gm.arrD.id),from=o.k==='pole'?[o.x+3,o.y-12]:[o.x+(o.w>>1),o.y+5];drawRange(o);for(const [id] of l)if(id!=='base')outline(obj(id),'#9df08a');if(l.length&&gm.arrD.id==='new')drawWire(from,l[0][0]==='base'?wallPoint(...mid(o)):anchor(l[0][0],'base'),'#9df08a');}
if(!isLight(r)&&!isFarmer(r)&&!isBreeder(r))outline(r,c);}



export function cat(){const x=Math.round(CAT.x),y=Math.round(CAT.y),d=CAT.dir,m=CAT.path.length>0;if(m){R(x-4,y-5,8,3,'#e8a05c');R(x-3,y-2,1,2,'#c67b44');R(x+2,y-2,1,2,'#c67b44');R(x+(d>0?3:-6),y-8,4,4,'#e8a05c');R(x+(d>0?3:-6),y-9,1,1,'#c67b44');R(x+(d>0?6:-3),y-9,1,1,'#c67b44');R(x+(d>0?-6:5),y-8,1,4,'#c67b44');}else{const b=Math.sin(gm.clock*1.7)>0?1:0;R(x-5,y-4-b,10,4+b,'#e8a05c');R(x-2,y-4-b,1,3,'#c67b44');R(x-4,y-1,8,1,'#f6d3a0');R(x+3,y-6,4,4,'#e8a05c');R(x+3,y-7,1,1,'#c67b44');R(x+6,y-7,1,1,'#c67b44');R(x+4,y-4,2,1,'#7a4a35');}
if(CAT.love>0){const h=y-13-Math.round((2-CAT.love)*4);R(x-2,h,2,2,'#ff7d8e');R(x+1,h,2,2,'#ff7d8e');R(x-1,h+2,3,1,'#ff7d8e');R(x,h+3,1,1,'#ff7d8e');}}


// draws something of the pad where the pad is, or where its ghost is
export const shifted=(fn,z=PADZ)=>()=>{g.save();g.translate(z.x-PAD0[0]+D,z.y-PAD0[1]);fn();g.restore();};

export function deck(){for(let j=-12;j<=12;j++){const w=Math.round(Math.min(28,36-Math.abs(j)*1.5));R(332-w,161+j,w*2,1,Math.abs(j)>10?'#c9c6d4':'#8a879b');}
R(304,174,56,3,'#55516b');for(let j=-7;j<=7;j++){const w=Math.round(17*Math.sqrt(1-j*j/56));R(332-w,161+j,w*2,1,'#45415a');}
for(let i=0;i<8;i++){R(312+i*5,150,3,2,i%2?'#2d2a3d':'#ffc46b');R(312+i*5,171,3,2,i%2?'#2d2a3d':'#ffc46b');}
[[307,155],[356,155],[356,167],[307,167]].forEach(([x,y],i)=>{const on=gm.RK.s==='idle'?1:(gm.clock*8|0)%4===i;R(x,y,2,2,on?'#ff6a55':'#6d3a48');});
if(gm.RK.s!=='idle'){const b=rocketBack(),n=''+Math.ceil(b);R(317,156,31,13,'#17132a');tiny(n,333-Math.ceil(tw(n)/2),158,'#ffe08a');R(319,165,27,2,'#3a3154');R(319,165,Math.round(27*flown()),2,'#ffb347');}
if(gm.S.pad){R(341,164,8,6,'#b77b4f');R(341,164,8,1,'#e0aa72');}}

export function tower(){R(355,112,2,54,'#a9553f');R(361,112,2,54,'#8a4334');for(let y=116;y<164;y+=6){R(357,y,4,1,'#c96a4d');R(357+(y%12?0:2),y+1,2,4,'#7a3b30');}R(354,110,10,2,'#d98364');R(358,104,1,6,'#d5d8e5');R(358,103,1,1,Math.sin(gm.clock*3)>0?'#ff6a55':'#6d3a48');
const a=gm.RK.s==='idle'?14:3;for(const y of [128,142]){R(355-a,y,a,2,'#d5d8e5');R(355-a,y+2,a,1,'#77718e');}}

export function flame(x,y){const f=Math.random(),len=gm.RK.s==='up'?Math.min(30,8+gm.RK.t*14)+f*6:13+f*6;R(x-4,y+1,9,3,'#8fd8ff');R(x-3,y+2,7,Math.round(len*.45),'#fff3c0');R(x-2,y+2,5,Math.round(len*.75),'#ffb347');R(x-1,y+2,3,Math.round(len),'#e96d3c');for(let i=3+(gm.clock*30|0)%5;i<len*.6;i+=5)R(x-1,y+i,3,2,'#fff8e0');}

export function ship(){if(gm.RK.s==='away')return;const x=332,y=Math.round(160-lift()),top=y-48;g.translate(0,snap(160-lift())-y);
[1,1,2,3,3,4,4,5,5,5].forEach((w,i)=>{R(x-w,top+i,w*2+1,1,'#c3c9d6');R(x-w,top+i,Math.max(1,w-1),1,'#eef1f7');R(x+1,top+i,w,1,'#2f2b3d');});
R(x-5,top+10,11,35,'#c3c9d6');R(x-4,top+10,3,35,'#eef1f7');R(x-5,top+10,1,35,'#9aa1b3');R(x+1,top+10,5,35,'#2f2b3d');for(let k=top+13;k<y-4;k+=6){R(x-5,k,6,1,'#9aa1b3');R(x+2,k+2,3,1,'#453f58');}
for(let i=1;i<8;i++){const w=Math.min(3,i);R(x-5-w,top+9+i,w,1,'#9aa1b3');R(x+6,top+9+i,w,1,'#211e2c');}
for(let i=0;i<12;i++){const w=Math.min(5,1+i);R(x-5-w,y-17+i,w,1,'#9aa1b3');R(x+6,y-17+i,w,1,'#211e2c');}
R(x-2,top+14,2,3,'#4aa3d8');R(x-2,top+14,1,1,'#c2f1ff');R(x-4,y-3,9,2,'#55516b');for(const o of [-4,-1,2])R(x+o,y-1,2,2,'#2d2a3d');
if(burning())flame(x,y);}

export function drawSmoke(){if(gm.S.sparse)return;for(const p of gm.smoke){const r=Math.round(p.r);g.globalAlpha=clamp(p.l,0,.85);for(let j=-r;j<=r;j++){const w=Math.round(Math.sqrt(r*r-j*j));R(p.x-w,p.y+j,w*2+1,1,p.c);}}g.globalAlpha=1;}

export function rocketSmoke(dt){const h=lift();if(burning()&&h<70){gm.smokeT+=dt;while(gm.smokeT>.035){gm.smokeT-=.035;const d=Math.random()<.5?-1:1,k=1-h/90;gm.smoke.push({x:332+d*rnd(0,8),y:rnd(160,168),vx:d*rnd(14,55)*k,vy:rnd(-7,3),r:rnd(2,4),l:rnd(.7,1.4),c:['#efecf5','#d9d5e4','#fff0d8','#bdb8cc'][Math.random()*4|0]});}}
if(burning()&&Math.random()<dt*40)gm.parts.push({x:padX()+rnd(-2,2),y:padY(172)-h,vx:rnd(-8,8),vy:rnd(20,50),l:rnd(.2,.5),c:'#ffd27a'});
for(const p of gm.smoke){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=1-1.6*dt;p.r+=6*dt;p.l-=dt*.75;}gm.smoke=gm.smoke.filter(p=>p.l>0);}

export function glow(x,y,r,c,a){const q=g.createRadialGradient(x,y,1,x,y,r);q.addColorStop(0,c);q.addColorStop(1,'#00000000');g.globalAlpha=a;g.fillStyle=q;g.fillRect(x-r,y-r,r*2,r*2);g.globalAlpha=1;}


export const skyY=x=>gm.skyOff+Math.ceil(hill(x)),skyH=()=>gm.skyOff+52-gm.camY,padSeen=()=>padY(162)>gm.skyOff+52&&padX()>gm.camX-30&&padX()<gm.camX+gm.VW+30;

export const starC=document.createElement('canvas');
// outline of the ridge, in whole art pixels
export function ridge(dy,edge){const x0=Math.floor(gm.camX)-3,x1=Math.ceil(gm.camX+gm.VW)+3;let last=null;g.beginPath();g.moveTo(x0,edge);for(let x=x0;x<=x1;x++){const y=skyY(x)+dy;if(y!==last){if(last!==null)g.lineTo(x,last);g.lineTo(x,y);last=y;}}g.lineTo(x1,last);g.lineTo(x1,edge);g.closePath();g.clip();}

export const dusk=(r,q,b,ni)=>[r,q,b].map((v,i)=>Math.round(v+([15,14,54][i]-v)*.62*ni));

// ordered dither: things dissolve pixel by pixel in a band under the ridge
export const FADE=30,bayer=(x,y)=>{let v=0;for(let i=0;i<3;i++){const a=x>>i&1,b=y>>i&1;v=v*4+((a^b)*2+b);}return(v+.5)/64;};

export const bands={},holes={};

export function band(ni){const k=Math.round(ni*16);if(bands[k])return bands[k];const c=document.createElement('canvas');c.width=64;c.height=FADE;const x=c.getContext('2d'),a=dusk(108,105,132,k/16),b=dusk(114,111,138,k/16);
for(let v=0;v<FADE;v++)for(let u=0;u<64;u++)if(1-(v+.5)/FADE>bayer(u&7,v&7)){x.fillStyle=`rgb(${(u*7+v*13)%11?a:b})`;x.fillRect(u,v,1,1);}return bands[k]=c;}

export function hole(level){const k=Math.round(level*16);if(holes[k])return holes[k];const c=document.createElement('canvas');c.width=c.height=8;const x=c.getContext('2d');for(let v=0;v<8;v++)for(let u=0;u<8;u++)if(bayer(u,v)>=k/16)x.fillRect(u,v,1,1);return holes[k]=c;}

export function drawBand(ni){const h=FADE,c=band(ni),x1=Math.ceil(gm.camX+gm.VW)+3;
for(let x=Math.floor(gm.camX)-3;x<x1;){const y=skyY(x),u=(x%64+64)%64;let n=1;while(x+n<x1&&u+n<64&&skyY(x+n)===y)n++;g.drawImage(c,u,FADE-h,n,h,x,y,n,h);x+=n;}}

// the rocket and its tower stand taller than the horizon, so they go in front of it
export const tallC=document.createElement('canvas');

export function drawTall(ni){if(!up('pad')||!rocketDown())return;const px=padX(),hz=skyY(px),level=clamp((padY(164)-hz-2)/(FADE-2),0,1);if(level<=0||px<gm.camX-50||px>gm.camX+gm.VW+50||(level===1&&lift()<1&&padY(102)>hz+FADE))return;
const main=g;if(tallC.width!==cv.width||tallC.height!==cv.height){tallC.width=cv.width;tallC.height=cv.height;}g=tallC.getContext('2d');g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,tallC.width,tallC.height);g.save();g.setTransform(main.getTransform());g.imageSmoothingEnabled=false;
shifted(ship)();shifted(tower)();const X=Math.floor(gm.camX)-4,Y=Math.floor(gm.camY)-4;g.globalCompositeOperation='source-atop';g.globalAlpha=ni;g.fillStyle=NIGHT;g.fillRect(X,Y,gm.VW+8,gm.VH+8);
if(level<1){g.globalAlpha=1;g.globalCompositeOperation='destination-out';g.fillStyle=g.createPattern(hole(level),'repeat');g.fillRect(X,Y,gm.VW+8,gm.VH+8);}
g.restore();g=main;const top=snap(gm.camY)-2;g.save();ridge(FADE,top);g.setTransform(1,0,0,1,0,0);g.drawImage(tallC,0,0);g.restore();
if(burning()){g.save();ridge(0,top);g.globalCompositeOperation='lighter';glow(padX(),padY(166)-lift(),46,'#ffb257',(.3+.3*ni)*level);g.restore();}}

export function drawSky(ni){const x0=Math.floor(gm.camX)-3,w=Math.ceil(gm.VW)+6,top=snap(gm.camY)-2;
{const [r,q,b]=dusk(108,105,132,ni),f=g.createLinearGradient(0,gm.skyOff+50,0,gm.skyOff+92);f.addColorStop(0,`rgba(${r},${q},${b},.7)`);f.addColorStop(1,`rgba(${r},${q},${b},0)`);g.fillStyle=f;g.fillRect(x0,gm.skyOff+38,w,54);drawBand(ni);}
g.save();ridge(0,top);g.fillStyle='#110f23';g.fillRect(x0,top,w,gm.skyOff+70-top);
// the stars drift slowly along with the camera; their 400 wide tile repeats across the whole view, wherever that is
const sx=snap(gm.camX-((gm.camX*.04)%400+400)%400),tiles=[];for(let x=sx;x<gm.camX+gm.VW+2;x+=400)tiles.push(x);for(const x of tiles)g.drawImage(starC,x,gm.skyOff);
for(let i=0;i<14;i++)if(Math.sin(gm.clock*1.3+i*2.1)>.65)for(const x of tiles)R(x+(i*97+18)%400,gm.skyOff+(i*13+7)%36,1,1,'#fff');
const mx=gm.camX+gm.VW/2;g.drawImage(earthC,snap(gm.camX+gm.VW*(.62-.3*Math.tanh((mx-140)*.00073)))-15,Math.max(gm.skyOff+7,snap(gm.camY)+6));
if(burning()&&!padSeen()&&padY(162)<gm.camY+gm.VH){const x=Math.round(gm.camX+gm.VW/2+clamp((padX()-mx)*.25,-gm.VW*.42,gm.VW*.42)),y=Math.round(gm.skyOff+46-lift()*.13);R(x,y-5,2,5,'#eef1f7');R(x+1,y-4,1,4,'#8f95a8');R(x,y,2,2,'#fff3c0');R(x,y+2,2,2+(gm.clock*20|0)%3,'#ffb347');}
g.fillStyle=`rgb(${dusk(66,62,94,ni)})`;const px=Math.round(gm.camX*.6);for(let x=x0;x<x0+w;x++){const y=gm.skyOff+Math.max(40,Math.ceil(hill(x-px+30)*.92+1));g.fillRect(x,y,1,gm.skyOff+66-y);}
g.restore();}

// ---------- the lander and its arrival ----------
export function lander(b,fire,open){const x=108,t=Math.floor(b)-100;
// landing legs and their shadows
if(!fire)R(x-24,b-2,48,3,'#1d183044');
for(const s of [-1,1]){for(let i=0;i<29;i++){const u=x+s*(10+Math.round(i*.5));R(u-1,t+64+i,2,1,i%6?'#8993aa':'#c5cddb');}for(let i=0;i<12;i++)R(s>0?x+10:x-10-(12-i),t+80+(i>>1),12-i,1,'#6d6886');R(x+s*22-3,t+94,7,4,'#5b5570');R(x+s*22-3,t+94,7,1,'#a9b0c4');
// side flaps, swept outward at the bottom like the starship's fins
for(let i=0;i<24;i++){const w=Math.round(Math.min(11,i*.5));R(s>0?x+13:x-13-w,t+48+i,w,1,s>0?'#8d95a8':'#bfc8da');R(s>0?x+13:x-13-w,t+48+i,1,1,s>0?'#6f7790':'#e5eaf4');}}
// engine skirt and nozzle
for(let i=0;i<7;i++){const h=4+(i>>1);R(x-h,t+79+i,h*2,1,i%3===2?'#2b2838':'#5b5570');R(x-h+2,t+79+i,2,1,'#8993aa');}
// body: a rounded steel tube with a darker black nose cone (the tiles of a starship) and a bright edge
for(let i=0;i<78;i++){const h=i<14?Math.round(11*Math.pow(Math.sin(Math.PI/2*(i+1)/14),.9)):i>74?12-(i-74):12;
const nose=i<19;
R(x-h,t+i,h*2,1,nose?(i<6?'#332f45':'#443e56'):'#c3c9d6');R(x-h,t+i,Math.max(1,Math.round(h*.28)),1,nose?'#282437':'#98a1b6');R(x+Math.round(h*.12),t+i,Math.max(1,Math.round(h*.32)),1,nose?'#5e5874':'#eef1f7');R(x+h-Math.max(1,Math.round(h*.18)),t+i,Math.max(1,Math.round(h*.18)),1,nose?'#282437':'#9aa1b3');}
// panel seams and the dark belly band near the base
for(let yy=t+23;yy<t+72;yy+=12){R(x-11,yy,22,1,'#aab4c6');}
R(x-12,t+64,24,6,'#3a354b');R(x-12,t+64,24,1,'#241f32');
R(x-6,t+64,3,6,'#4f4862');R(x+3,t+64,3,6,'#241f32');
// two small portholes high on the body
R(x-3,t+23,6,7,'#3a354b');R(x-3,t+23,6,1,'#9aa1b3');R(x-2,t+24,4,5,'#4aa3d8');R(x-2,t+24,1,1,'#c2f1ff');R(x-2,t+27,4,1,'#8fdcf2');
// the crew hatch with a light strip
R(x-5,t+44,10,17,'#3a354b');if(open){R(x-4,t+45,8,16,'#211c2f');R(x-4,t+45,8,3,'#ffc46b');R(x-12,t+44,7,17,'#c5cddb');R(x-12,t+44,1,17,'#8993aa');R(x-3,t+61,1,34,'#e3a454');R(x+3,t+61,1,34,'#e3a454');for(let i2=63;i2<94;i2+=4)R(x-2,t+i2,5,1,'#efc078');}
else{R(x-4,t+45,8,16,'#c5cddb');R(x-4,t+45,2,16,'#a4adc2');R(x-2,t+48,4,4,'#5b5570');R(x-1,t+49,2,2,'#8fdcf2');R(x+3,t+53,1,3,'#e0644f');}
// beacon
R(x,t-6,1,6,'#8993aa');R(x,t-7,1,1,Math.sin(gm.clock*4)>0?'#ff6a55':'#6d3a48');
if(fire){const f=10+(gm.clock*30|0)%7;for(let i=0;i<f+8;i++){const h=Math.max(1,Math.round(8*(1-i/(f+8))));R(x-h,t+86+i,h*2,1,'#ff8a3d');if(i<f){const k=Math.max(1,h-3);R(x-k,t+86+i,k*2,1,i<f/2?'#fff3c0':'#ffd27a');}}}}
export const shipOpen=()=>!!gm.S.stepped||gm.stepT>.25;

export function shipHere(){if(!landerHere())return;lander(190,false,shipOpen());if(!gm.S.stepped&&gm.stepT>.5)astro();}

export function shelterDraw(o){const {x,y}=o,b=y+20,on=!podOff();
R(x-1,b,46,3,'#1d183044');R(x+3,b-2,5,4,'#5b5570');R(x+36,b-2,5,4,'#5b5570');
for(let i=0;i<30;i++){const h=i<10?Math.round(20*Math.sqrt(1-Math.pow(1-(i+1)/11,2))):i>26?21-(i-26):21,X=x+22;R(X-h,b-32+i,h*2,1,'#e8dcc8');R(X-h,b-32+i,Math.round(h*.25),1,'#b9a994');R(X+Math.round(h*.3),b-32+i,Math.round(h*.35),1,'#fff6e6');R(X+h-3,b-32+i,3,1,'#cdbda6');}
R(x+1,b-15,42,3,'#e0874f');R(x+1,b-15,8,3,'#b8643a');
R(x+16,b-20,12,19,'#5b5570');R(x+17,b-19,10,17,'#a9b5d8');R(x+17,b-19,3,17,'#7f8cb8');R(x+20,b-16,5,5,on?'#ffd27a':'#3a344f');if(P.in==='pod')R(x+21,b-15,3,4,'#f0f1f7');R(x+25,b-8,1,3,'#e0644f');R(x+15,b-1,14,2,'#8993aa');
R(x+4,b-24,8,6,'#5b5570');R(x+5,b-23,6,4,on?'#ffc46b':'#2d2a3d');if(on)R(x+5,b-23,2,2,'#fff3c0');
R(x+31,b-24,9,7,'#46507a');R(x+32,b-23,7,5,'#12302f');if(on){R(x+33,b-22,gm.S.sh.job?1+(gm.clock*4|0)%5:4,1,'#7ff0b0');R(x+33,b-20,3,1,'#4fb88a');}
R(x+42,b-14,7,14,'#8fdcf2');R(x+42,b-14,2,14,'#4aa3d8');R(x+42,b-15,7,2,'#c5cddb');R(x+42,b-1,7,2,'#8993aa');
R(x+34,b-41,1,11,'#8993aa');R(x+31,b-42,7,1,'#c5cddb');R(x+34,b-43,1,1,on?'#8bd66f':'#ef6f5b');R(x+10,b-34,8,4,'#6d6886');R(x+11,b-35,6,1,'#c5cddb');
if(on&&o.id&&busyWith('furnace',gm.S.sh))for(let i=0;i<3;i++){const q=(gm.clock*7+i*5)%15;R(x+13+Math.round(Math.sin(q*.5+i)),b-36-q,2,2,q<8?'#c3bacd99':'#c3bacd44');}}

export function landing(){const t=Math.min(1,gm.intro/5),alt=(1-t)*(282*(1-t)+18),burn=gm.intro<5;R(108-26+alt/14,189,52-alt/7,3,'#1d183066');lander(190-alt,burn,false);
// the last seconds: dust thrown out from under the engine, sparks and a growing ring on the ground
if(gm.intro>3.2&&gm.intro<5.05){const k=clamp((gm.intro-3.2)/1.8,0,1);for(let i=0;i<52;i++){const a=i/52*6.283+i*.13,d=(10+k*46)*(1+(i%3)*.07),x=Math.round(108+Math.cos(a)*d),y=Math.round(190+Math.sin(a)*d*.28),s=1+(i%3===0?1:0);g.globalAlpha=.2*clamp(k*1.2,0,1);g.fillStyle=i%2?'#cfc6da':'#e2dcec';g.fillRect(x,y,s,1);}g.globalAlpha=1;}}
// the scorch mark the engine leaves on the ground
export function blastDecal(){const hash=i=>((i*374761393)^0x9e3779b9)>>>0,rnd=i=>(hash(i)%1000)/1000;
for(let x=-56;x<=56;x++)for(let y=-29;y<=29;y++){const r1=rnd(x*193+y*719),d=Math.hypot(x/50,y/24)+.055*(r1-.5);if(d>=1)continue;const c=d<.6?'#1a1528':d<.82?'#231c34':d<1?'#2c2340':null;if(!c)continue;const a=d<.45?.75:d<.7?.6:d<.9?.42:.26;g.globalAlpha=a*(.65+r1*.35)*clamp((1-d)/.22,0,1);g.fillStyle=c;g.fillRect(108+x,191+y,1,1);}
// radial streaks: darker, short, and slightly stepped in pixel fashion
for(let i=0;i<20;i++){const a=i/20*6.283+rnd(i+500)*.2,l=28+Math.round(rnd(i+800)*16);g.globalAlpha=.5;g.fillStyle=i%3?'#100c1c':'#312941';let s=6;
for(let t=10;t<=l;t+=3){g.fillRect(Math.round(108+Math.cos(a)*t),Math.round(191+Math.sin(a)*t*.42),2,1);}}
// light dust speckles around the edge so it blends into the ground instead of a hard oval
g.globalAlpha=1;for(let i=0;i<40;i++){const a=rnd(i+50)*6.283,d=46+rnd(i+100)*16,x=Math.round(108+Math.cos(a)*d),y=Math.round(191+Math.sin(a)*d*.36);g.fillStyle=i%2?'#b0a8bf':'#c3bbd2';g.globalAlpha=.55;g.fillRect(x,y,i%3===0?2:1,1);}g.globalAlpha=1;}
// the expanding dust ring that rolls out from a touchdown
export function landRing(){const t=gm.landFx;if(t<0||t>3)return;const k=Math.min(1,t/3),w=16+k*80;
// two rough rings of little pixel patches, plus a few drifting specks
const n=Math.max(12,Math.round(w/1.2));for(let i=0;i<n;i++){const a=i/n*6.283,jit=1+.09*Math.sin(i*7.3),x=Math.round(108+Math.cos(a)*w*jit),y=Math.round(190+Math.sin(a)*w*.3*jit),s=1+(i%4===0?1:0);g.globalAlpha=.6*Math.pow(1-k,1.5)*(.6+.4*Math.sin(i*1.7)**2);g.fillStyle=i%3?'#d3cade':'#e8e1f0';g.fillRect(x,y,s,s);}
for(let i=0;i<n/2;i++){const a=i/(n/2)*6.283,w2=w*.66,x=Math.round(108+Math.cos(a)*w2),y=Math.round(190+Math.sin(a)*w2*.3);g.globalAlpha=.3*Math.pow(1-k,1.5);g.fillStyle='#bfb6cd';g.fillRect(x,y,1,1);}
g.globalAlpha=1;}

// the rocket is taller than the horizon, so its top is drawn again in front of the sky
export const shipC=document.createElement('canvas');

export function shipSky(ni){if(!gm.S.landed){landing();return;}if(!landerHere())return;const hz=skyY(108),fade=clamp((176-hz)/30,0,1);if(hz+FADE<=80||fade<=0||gm.camX>140||gm.camX+gm.VW<76)return;
const main=g;g=shipC.getContext('2d');g.setTransform(1,0,0,1,0,0);g.globalAlpha=1;g.globalCompositeOperation='source-over';g.clearRect(0,0,64,120);g.save();g.translate(-76,-78);shipHere();g.restore();g.globalCompositeOperation='source-atop';g.globalAlpha=ni;g.fillStyle=NIGHT;g.fillRect(0,0,64,120);g.globalAlpha=1;g.globalCompositeOperation='source-over';g=main;
const n=Math.min(120,Math.round(hz+FADE-78));g.save();g.globalAlpha=fade;g.drawImage(shipC,0,0,64,n,76,78,64,n);g.restore();}

// on the map there is no horizon, and it is always day. While it closes, both come back (gm.mapOut)
export function draw(){const away=gm.mapOn?1-gm.mapOut:0;gm.skyOff=snap(gm.camY)-Math.round(away*400+(1-away)*Math.max(0,52-Math.round(gm.VH*.26)));const dl=1-(1-daylight())*(1-away),ni=1-dl;g.setTransform(gm.SC,0,0,gm.SC,0,0);g.imageSmoothingEnabled=false;g.save();if(!gm.S.landed && gm.intro>0){
// Move the entire view in screen pixels, never the descent timer or rocket path.
const t=gm.intro, approach=clamp((t-.65)/4.35,0,1), impact=Math.max(0,t-5);
const amp=Math.min(1.25,5/gm.SC)*approach**2*(1+0.55*Math.exp(-impact*18)*Number(t>=5))*Math.exp(-impact*6);
const dx=.59*Math.sin(52*t)+.31*Math.sin(87*t),dy=.74*Math.sin(64*t)+.36*Math.sin(105*t);
g.translate(-snap(gm.camX)+Math.round(dx*amp*gm.SC)/gm.SC,-snap(gm.camY)+Math.round(dy*amp*gm.SC)/gm.SC);
}else{const jolt=gm.S.steady?0:Math.max((burning()&&lift()<110)?1:0,Math.round(gm.shake*3));g.translate(-snap(gm.camX)+(jolt?Math.round((Math.random()-.5)*jolt*1.6):0),-snap(gm.camY)+(jolt?Math.round((Math.random()-.5)*jolt*1.3):0));}drawGround();if(gm.S.blasted||(!gm.S.landed&&gm.intro>=5))blastDecal();if(gm.S.landed)g.drawImage(baseC,gm.BQ.x,gm.BQ.y);
// wrecked panels
WRECK.forEach((w,i)=>{if(!gm.S.wreck[i])return;const x=w.x,o=i%2;R(x+11,73,3,6,'#6d6886');R(x,65+o,25,12,'#8b85a1');R(x+1,66+o,23,10,'#2b2942');for(let k=0;k<9;k++)R(x+4+i*3+k,67+o+(k*(3+i))%8,1,2,'#aaa4bb');R(x+24-i*6,77,5,2,'#44607f');R(x-4+i*5,79,3,2,'#44607f');});
// ice and ores
const view={x:gm.camX-30,y:gm.camY-30,w:gm.VW+60,h:gm.VH+60},ores=nodesIn(view),rocks=obsIn(view);
for(const r of ores)drawOre(g,r,leftOf(r));
// signpost and iron
g.save();g.translate(96,0);
R(378,104,2,10,'#6d6886');R(372,98,14,7,'#c98d58');R(375,101,7,1,'#fff6e0');R(380,99,1,5,'#fff6e0');R(381,100,1,3,'#fff6e0');
g.restore();
if(gm.S.crate){const {x,y}=CRATE;R(x,y,14,12,'#b77b4f');R(x,y,14,2,'#e0aa72');R(x+6,y,2,12,'#8b5a43');R(x+1,y+5,12,1,'#8b5a43');if(Math.sin(gm.clock*4)>0){R(x+6,y-7,2,4,'#fff3b0');R(x+6,y-2,2,1,'#fff3b0');}}
// pad
if(up('pad')){shifted(deck)();drawPadTank(R);}
const active=ni>0&&!gm.lampsOff ? spots().filter(({p})=>lampOn(p)) : [];
const litLights=new Set();
if(gm.S.landed){
if(up('rug'))at(RUG,110,178,()=>{R(112,178,50,14,'#a34e55');R(114,180,46,10,'#e29a68');R(117,182,40,6,'#784362');for(let i=0;i<6;i++)R(120+i*6,184,3,2,'#ffd08a');for(let i=0;i<7;i++){R(110,178+i*2,2,1,'#edc491');R(162,178+i*2,2,1,'#edc491');}});
for(const m of gm.S.wall)drawWall(m);
if(!gm.S.lockOff)airlock();
if(up('lights'))for(let i=0;i<13;i++){const x=70+i*11,y=86+Math.round(Math.sin(i*Math.PI/3)**2*4);R(x,y-2,1,2,'#4d3b4e');const c=['#ffd36e','#ff9b7a','#9fe2c0','#c5a7f0'][i%4];R(x-1,y,3,3,c);if(Math.sin(gm.clock*1.4+i)>-.2)glow(x,y+1,10,c,.12+.23*ni);}
drawBelts();drawPipes();drawGasPipes(R);drawWires();
for(const o of gm.S.objs)if(isLight(o)&&lightServing(o,active))litLights.add(o);
const list=[];for(let i=0;i<12;i++)list.push([PLOT(i).y+PLOT(i).h-2,()=>drawPlot(i)]);for(const o of gm.S.objs){list.push([o.y+o.h,()=>drawObj(o,litLights.has(o))]);if(isCart(o)&&o.cart&&!cartHome(o))list.push(rover(o));}for(const b of rocks)list.push([b.y+b.h,()=>{const s=stone(b);g.drawImage(s.c,b.x-1,b.y-s.up);}]);for(const c of gm.S.salv)list.push([c.y+c.h,()=>paintCrate(c,R)]);list.push([riding()?BIKE.y+13:P.y,P.in||!gm.S.stepped?()=>{}:riding()?astro:smooth(P,astro)],...(up('pad')&&rocketDown()?[[padY(166),shifted(tower)],[padY(162),shifted(ship)]]:[]),[190,shipHere],...[['melt',26,melter],['furnace',14,furnaceDraw],['grinder',14,grinderDraw],['wtank',16,()=>tankDraw()],['o2gen',14,o2Draw],['press',14,pressDraw],['centrifuge',14,centDraw],['cot',14,cot],['shelf',12,shelf],['bike',12,bike],['print',14,printer],['term',14,terminal]].filter(a=>owned(a[0])).map(a=>[ITEMS[a[0]].y+a[1],a[2]]),[LAB.y+14,labDraw],...(up('pad')?[[BTN.y+9,()=>button()]]:[]));if(up('cat'))list.push([CAT.y,smooth(CAT,cat)]);for(const v of gm.S.vehicles)list.push([v.y,smooth(v,()=>paintVehicle(v,g))]);list.sort((a,b)=>a[0]-b[0]).forEach(a=>a[1]());
}
arrange();
shifted(drawSmoke)();
drawMeteors();
if(gm.landFx>=0)landRing();
// queued jobs
[P.cur,...P.queue].forEach(t=>{if(!t)return;const r=rectOf(t);if(t.k==='go'){R(t.x-1,t.y,3,1,'#ffe3ab');R(t.x,t.y-1,1,3,'#ffe3ab');}else for(const [x,y,a,b] of [[r.x-3,r.y-3,1,1],[r.x+r.w+2,r.y-3,-1,1],[r.x-3,r.y+r.h+2,1,-1],[r.x+r.w+2,r.y+r.h+2,-1,-1]]){R(a>0?x:x-3,y,4,1,'#ffe3ab');R(x,b>0?y:y-3,1,4,'#ffe3ab');}});
let particle=0;for(const p of gm.parts){if(gm.S.sparse&&particle++%4)continue;g.fillStyle=p.c;g.fillRect(p.x|0,p.y|0,p.l>.4?2:1,p.l>.4?2:1);}
if(ni>0){g.globalAlpha=ni;drawNight();oreGlints(g,ores,ni);}
drawFlow();
if(gm.S.landed)drawDark(dl);
g.globalCompositeOperation='lighter';const f=1+Math.sin(gm.clock*2.2)*.02;if(!gm.lampsOff){if(busyWith('centrifuge'))glow(CENT.x+8,CENT.y,22,'#8be04a',.2+.25*ni);if(owned('furnace')&&busyWith('furnace'))glow(FURNACE.x+9,FURNACE.y+6,28,'#ff8a3d',.25+.25*ni);for(const m of gm.S.wall)if(m.k==='window'){const r=wallRect(m.k,m.at),[dx,dy]=DIRS[m.at[2]];glow(r.x+r.w/2+dx*8,r.y+r.h/2+dy*8,18,'#ffc46b',.4*ni);}for(const [x,y] of gm.S.rooms)glow(BX+x*T+28,BY+y*T+28,50*f,'#ff9a45',.05+.2*ni);if(!gm.S.lockOff)glow(gm.LK.ex+gm.LK.dx*10,gm.LK.ey+gm.LK.dy*10,34,'#ffb766',.3*ni);for(const o of litLights)glow(o.x+4,o.y-5,16,'#f483df',.24*ni);for(const {r,t} of active)glow(r.x+r.w/2,r.y+r.h/2-1,t.shallow?12:18,'#d65bd0',.2*ni);}for(const o of ores)if(o.k==='uranium')glow(o.x+8,o.y+5,16,'#8be04a',.12+.22*ni);for(const o of gm.S.objs)if(o.k==='bat'&&o.e>=1)glow(o.x+o.w/2,o.y+4,o.big?20:15,batCol(o,wired('g'+o.id)),.28*ni);for(const o of gm.S.objs){const q=isCozy(o)&&cozyGlow(o);if(q)glow(q[0],q[1],q[2],q[3],q[4]*ni);}for(const o of gm.S.objs)if(o.k==='rtg')glow(o.x+o.w/2,o.y,o.big?26:18,'#ff9a45',.12+.25*ni);buggyLights(glow,ni);if(!gm.lampsOff)doorLamps(glow,ni);if(!indoors(P.x,P.y))glow(P.x,P.y-9,34,'#ffe0a0',.36*ni);if(burning()){const h=lift();glow(padX(),padY(166)-h,46,'#ffb257',.3+.3*ni+Math.random()*.08);if(h<80)glow(padX(),padY(168),70,'#ff8a3d',(.14+.22*ni)*(1-h/80));}else if(Math.sin(gm.clock*3)>0)glow(padX(),padY(166),14,'#ff6a55',.3*ni);g.globalCompositeOperation='source-over';
plotSigns();
if(gm.arr){const o=item(gm.arrD.id);if(isLight(o))lightPreview(o,gm.arrD.ok);if(isPicker(o))pickerPreview(o,gm.arrD.ok);if(isSower(o))sowerPreview(o,gm.arrD.ok);if(isCart(o))cartPreview(o,gm.arrD.ok);if(isPc(o))pcPreview(o,gm.arrD.ok);}
if(away<1){drawSky(ni);drawTall(ni);shipSky(ni);}g.restore();if(gm.mapOn)return;homeSign();guideArrow();drawFade();}

// out of air: the edges close in on the astronaut, then all goes black. Slow at first, so there is time to find the way
export function drawFade(){const f=clamp(gm.fade/GRACE,0,1);if(!f)return;const w=gm.VW,h=gm.VH,d=Math.hypot(w,h),x=clamp(P.x-gm.camX,0,w),y=clamp(P.y-8-gm.camY,0,h),r=d*(.75-.63*f),v=g.createRadialGradient(x,y,r*.25,x,y,r);
v.addColorStop(0,'rgba(5,4,12,0)');v.addColorStop(1,`rgba(5,4,12,${Math.min(1,f*1.7)})`);g.save();g.fillStyle=v;g.fillRect(0,0,w+1,h+1);g.fillStyle=`rgba(5,4,12,${f**3})`;g.fillRect(0,0,w+1,h+1);g.restore();}

export function beltPiece(k,d,c,t=0,look) {
  drawBelt(g,k,d,t,look,c);
}

// Point from the entrance to the exit even if the exit was placed first.
function tunnel(a,b,d,exit) {
  const p=tileRect(a), q=tileRect(b);
  const start=exit?p:q, end=exit?q:p;
  const n=Math.max(Math.abs(p.x-q.x),Math.abs(p.y-q.y))/8;
  for(let i=1;i<n;i++) {
    const x=start.x+3+(end.x-start.x)*i/n, y=start.y+3+(end.y-start.y)*i/n;
    R(x-1,y-1,4,4,'#231f35');
    const c=i*2<=n?'#ffe08a':'#8fdcf2';
    R(x+DX[d],y+DY[d],2,2,c);
    R(x-DX[d]-Math.abs(DY[d]),y-DY[d]-Math.abs(DX[d]),2+2*Math.abs(DY[d]),2+2*Math.abs(DX[d]),c);
  }
  outline(p,exit?'#ffe08a':'#8fdcf2');
}
export function drawBelts() {
  const {belts,hat,bits}=gm.S;
  const seen=r=>r.x+8>gm.camX-8 && r.x<gm.camX+gm.VW+8 &&
    r.y+8>gm.camY-8 && r.y<gm.camY+gm.VH+8;
  for(const k in belts) {
    const r=tileRect(k);
    if(!seen(r)) continue;
    const d=belts[k];
    if(hat[k]) {
      drawPiece(g,hat[k].t,r.x,r.y,d,hat[k]);
      continue;
    }
    drawBelt(g,k,d,tierOf(k),shape(k),null,r);
    // The automatic ice intake only appears where a line ends at a bare wall.
    const n=ahead(k,d);
    if(belts[n]===undefined && wallAhead(n) && !inRoom(r.x+4,r.y+4)) {
      const hx=r.x+4+DX[d]*5, hy=r.y+4+DY[d]*5;
      R(hx-5,hy-5,10,10,'#cbd3df');
      R(hx-4,hy-4,8,8,'#2d2a3d');
      R(hx-4,hy-4,8,2,'#e6b05f');
    }
  }
  for(const k in bits) {
    if(belts[k]===undefined || hat[k]?.t==='wpass') continue;
    const r=tileRect(k);
    if(seen(r)) drawBit(k,g,r);
  }
  const m=String(gm.menuId).startsWith('belt:') && gm.menuId.slice(5);
  if(m && hat[m]?.t==='under') {
    const o=mate(m);
    if(o) tunnel(o,m,belts[m],hat[m].e);
  }
}

export function layGhost(){const l=gm.lay;if(!l)return;const p=layPlan(),t=BELTS.indexOf(l.k);
if(p){for(const [i,{k,d,s,short}] of p.tiles.entries()){const r=tileRect(k),from=p.tiles[i-1]?.d,no=s==='bad'||short;if(s==='new'||s==='up'||s==='turn'){g.globalAlpha=.75;beltPiece(k,d,no?'#8a3f45':'#3f6b4a',s==='turn'?tierOf(k):t,gm.S.belts[k]!==undefined?null:{bend:i&&from!==d&&from!==(d+2)%4?from:null,sides:[]});}else if(s!=='keep'){g.globalAlpha=.6;R(r.x,r.y,8,8,s==='wall'?'#ffc46b':'#ff7468');}}
g.globalAlpha=1;const c=p.ok?l.del?'#ff7468':'#9df08a':'#ff7468';if(l.a!==l.b)outline(tileRect(l.a),'#fff3c0');const r=tileRect(l.b);outline(r,c);outline({x:r.x-2,y:r.y-2,w:12,h:12},c);return;}
if(!gm.ptr)return;const k=tileKey(...gm.ptr),r=tileRect(k);g.globalAlpha=.6;if(!l.del&&gm.S.belts[k]===undefined)beltPiece(k,l.dir,beltOK(k)?'#3f6b4a':'#8a3f45',t);else if(!l.del&&canUpgrade(k))beltPiece(k,gm.S.belts[k],'#3f6b4a',t);g.globalAlpha=1;outline(r,l.del?'#ff7468':'#9df08a');}


export const snap=v=>Math.round(v*gm.SC)/gm.SC;

export function smooth(e,fn){return()=>{g.save();g.translate(snap(e.x)-Math.round(e.x),snap(e.y)-Math.round(e.y));fn();g.restore();};}


export function zlim(r){const base=r.width/r.height<W/216*.85?r.height/270:Math.min(r.width/W,r.height/216),lo=.65;return[base,lo,2];}

export function size(ax=.5,ay=.5){const r=$('stage').getBoundingClientRect();if(!r.width||!r.height)return;const [base,lo,hi]=zlim(r);gm.S.zm=clamp(gm.S.zm||1,lo,hi);gm.zT=clamp(gm.zT,lo,hi);const k=gm.mapZ||base*gm.S.zm,w0=r.width/k,h0=r.height/k,
sc=clamp(Math.min(Math.round(k*(window.devicePixelRatio||1)),Math.floor(Math.sqrt(4.5e6/(w0*h0)))),1,6),v=Math.ceil(w0*sc)/sc,h=Math.ceil(h0*sc)/sc;
if(v!==gm.VW||h!==gm.VH||sc!==gm.SC){const wx=gm.camX+gm.VW*ax,wy=gm.camY+gm.VH*ay;gm.VW=v;gm.VH=h;gm.SC=sc;cv.width=Math.round(v*sc);cv.height=Math.round(h*sc);gm.camX=wx-v*ax;gm.camY=wy-h*ay;}
$('wrap').style.flexShrink='0';$('wrap').style.width=gm.VW*k+'px';$('wrap').style.height=gm.VH*k+'px';}

export function zoom(f,cx,cy){gm.S.did.zoom=1;const [,lo,hi]=zlim($('stage').getBoundingClientRect());gm.zT=clamp(gm.zT*f,lo,hi);gm.zC=[cx,cy];}

export function zoomStep(dt){if(gm.zT===gm.S.zm)return;gm.S.zm*=Math.pow(gm.zT/gm.S.zm,1-Math.exp(-dt*12));if(Math.abs(gm.zT/gm.S.zm-1)<.002)gm.S.zm=gm.zT;
const r=cv.getBoundingClientRect();if(gm.panned||gm.arr)size((gm.zC[0]-r.left)/r.width,(gm.zC[1]-r.top)/r.height);else size();$('tip').style.display='none';if(gm.arr){if(!gm.arrD.drag)placeCtx(gm.arrD.id);}else if(gm.menuId)hideCtx();}

