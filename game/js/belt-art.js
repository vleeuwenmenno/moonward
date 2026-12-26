// Each belt shape has one strip of eight frames. Only bake shapes seen on screen.
// The cache keys describe geometry, never positions or item types.
import { gm } from './state.js';
import { PAL, SPR, spr } from './data.js';
import { SPEED, inDir, sideDir, rulesOf, shape, beltEnds } from './belts.js';
import { DX, DY, tileRect } from './world.js';

const strips = new Map(), housings = new Map();
const ink = '#231f35', recess = '#141324', steel = '#9396ae';
const tiers = [
  // Light, enamel, shadow, tread, slat
  ['#ffe59a','#eda64d','#9b5834','#504353','#84695c'],
  ['#b5f6ff','#56c6f0','#3376af','#324562','#52759a'],
  ['#d7ffa4','#8dd957','#408452','#344d4a','#588162'],
  ['#ebcdff','#c28aff','#7950bb','#493963','#8160a4']
];

function picture(width = 8) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = 8;
  return c.getContext('2d');
}

function dot(g,x,y,color) {
  g.fillStyle = color;
  g.fillRect(x,y,1,1);
}

// Map a pixel along and across the belt to world axes. Bends start in
// direction a and end in direction b. Both left and right turns use this grid.
function axis(d,u,v) {
  return d===0 ? u : d===1 ? v : d===2 ? 7-u : 7-v;
}

function strip(t,d,bend,left,right,ends) {
  const g = picture(64), [light,paint,shade,bed,slat] = tiers[t];
  const a = bend ?? d, b = bend == null ? (d+1)%4 : d;
  for(let v=0; v<8; v++) for(let u=0; u<8; u++) {
    const x = a%2 ? axis(b,v,u) : axis(a,u,v);
    const y = a%2 ? axis(a,v,u) : axis(b,u,v);
    let along = u, across = v;
    if(bend != null) {
      // Quarter circle around the inside edge. Match the phase of the
      // adjoining straight runs at both seams.
      const radius = Math.hypot(u+.5,7.5-v);
      if(radius>8) continue;
      across = 7-Math.floor(radius);
      along = Math.floor(Math.atan2(u+.5,7.5-v)*16/Math.PI);
    }
    const outer = across<4, edge = outer ? across : 7-across;
    const lit = outer === (b<2);
    const branch = (outer ? left : right) && u>=1 && u<=6;
    let fixed;
    if(edge<2 && branch) fixed = u===1 || u===6 ? ink : edge===0 ? slat : bed;
    else if(edge===0) fixed = [lit?light:paint,lit?paint:shade,lit?paint:shade,ink][along%4];
    else if(edge===1) fixed = ink;
    else if(ends&1 && u===0) fixed = steel;
    else if(ends&2 && (bend==null ? u : v)===7) fixed = shade;
    for(let frame=0; frame<8; frame++) {
      const phase = (along-frame+8)%8;
      const tip = edge===3 ? 4 : 3;
      const color = fixed || (phase===tip ? light : phase===tip-1 ? paint :
        phase===0 ? slat : phase===1 || phase===tip+1 ? ink : bed);
      dot(g,frame*8+x,y,color);
    }
  }
  return g.canvas;
}

export function drawBelt(g,k,d,t,look,tint,{x,y}=tileRect(k)) {
  const bend = look?.bend;
  const left = look?.sides.includes((d+1)%4) || false;
  const right = look?.sides.includes((d+3)%4) || false;
  const ends = tint ? 0 : beltEnds(k,d,bend);
  const key = t | d<<2 | (bend??4)<<4 | left<<7 | right<<8 | ends<<9;
  let c = strips.get(key);
  if(!c) {
    c = strip(t,d,bend,left,right,ends);
    strips.set(key,c);
  }
  const frame = Math.floor(gm.clock*8*SPEED[t])%8;
  g.drawImage(c,frame*8,0,8,8,x,y,8,8);
  if(tint) {
    g.fillStyle = tint+'99';
    g.fillRect(x,y,8,8);
  }
}

// Inventory silhouettes double as the casting patterns. Set the metal in
// deeper shadow on the ground so the item passing over it stays visible.
const metal = {j:ink,k:'#4a445f',t:steel,b:'#9b5834',n:recess};
const exit = ['jCCccCCj','llCccCll','cnnnnnnc','CnjjjjnC','tjlkkljt','tkcllckt','tkkcckkt','tkttttkt'];
const ports = [[6,3],[3,6],[0,3],[3,0]];
function housing(t,d,h,mode) {
  const key = t+d+mode;
  let c = housings.get(key);
  if(c) return c;
  const g = picture();
  // The patterns face down. Rotate coordinates, keeping the pixel grid exact.
  const face = t==='under' && h?.e ? exit : SPR[t];
  for(let j=0;j<8;j++) for(let i=0;i<8;i++) {
    const ch = face[j][i];
    if(ch==='.') continue;
    const x = axis(d,j,i), y = axis((d+3)%4,j,i);
    dot(g,x,y,metal[ch] || PAL[ch]);
  }
  if(t==='sort' || t==='pmerge') {
    for(let i=0;i<3;i++) {
      const [x,y] = ports[t==='sort' ? sideDir(d,i) : (inDir(d,i)+2)%4];
      const m = mode[i];
      g.fillStyle = m==='x' ? ink : m==='o' ? '#ff8654' : m==='p' ? '#9df08a' :
        t==='sort' ? '#ffe08a' : steel;
      g.fillRect(x,y,2,2);
    }
  }
  c = g.canvas;
  housings.set(key,c);
  return c;
}

export function drawPiece(g,t,x,y,d,h) {
  let mode = '';
  if(t==='under') mode = h?.e ? 'exit' : 'entry';
  if(t==='pmerge') mode = ['p--','-p-','--p'][h?.p??1];
  if(t==='sort') mode = rulesOf(h||{}).map(r=>r.m==='off'?'x':r.m==='over'?'o':'-').join('');
  g.drawImage(housing(t,d,h,mode),x,y);
}

export function drawBit(k,g,{x,y}) {
  const b = gm.S.bits[k], d = gm.S.belts[k], h = gm.S.hat[k];
  const t = h?.t, item = spr(b.k);
  const q = (t==='split'||t==='sort' ? Math.min(b.p,.5) : b.p)-.5;
  const e = !h && q<0 ? shape(k).bend??d : d;
  const px = x+1+Math.round(DX[e]*q*8), py = y+1+Math.round(DY[e]*q*8);
  if(t==='hin' || t==='hout' || t==='fout' || t==='under') {
    // Slide behind the lip of the opening. Keep the item at full scale.
    const into = t==='hin' || t==='under' && !h.e;
    const edge = into ? d : (d+2)%4;
    g.save();
    g.beginPath();
    g.rect(x-4-DX[edge]*8,y-4-DY[edge]*8,16,16);
    g.clip();
    g.drawImage(item,px,py,6,6);
    g.restore();
  } else {
    g.fillStyle = '#171326aa';
    g.fillRect(px,py+1,6,5);
    g.drawImage(item,px,py,6,6);
  }
}
