// Each belt shape has one strip of eight frames. Only bake shapes seen on screen.
// The cache keys describe geometry, never positions or item types.
import { gm } from './state.js';
import { PAL, SPR, spr } from './data.js';
import { SPEED, inDir, sideDir, rulesOf, shape } from './belts.js';
import { DX, DY, tileRect } from './world.js';

const strips = new Map(), housings = new Map();
const ink = '#231f35', recess = '#141324', steel = '#9396ae';
const floor = '#4a4461', arrow = '#ffd27a', wing = '#b98d55';
const rails = ['#8993aa','#8fdcf2','#86cf62','#b79cff']; // one rail colour for each tier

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

// A quiet surface: flat floor, one thin rail on each side and small arrows, so
// the items stand out. Everything is drawn as if the belt came in from the left.
function strip(t,d,bend,left,right,bed) {
  const g = picture(64), rail = rails[t];
  const a = bend ?? d, b = bend == null ? (d+1)%4 : d;
  for(let frame=0; frame<8; frame++) {
    const box = (u,v,w,h,color) => {
      for(let j=v; j<v+h; j++) for(let i=u; i<u+w; i++) {
        const x = a%2 ? axis(b,j,i) : axis(a,i,j);
        const y = a%2 ? axis(a,j,i) : axis(b,i,j);
        dot(g,frame*8+x,y,color);
      }
    };
    if(bend == null) {
      box(0,0,8,8,bed);
      box(0,0,8,1,rail);
      box(0,7,8,1,rail);
      // The rail is open where a side line joins.
      if(left) box(2,0,4,1,bed);
      if(right) box(2,7,4,1,bed);
    } else {
      box(0,0,6,8,bed);
      box(6,2,2,6,bed);
      box(0,0,6,1,rail);
      box(6,1,1,1,rail);
      box(7,2,1,6,rail);
      box(0,7,1,1,rail);
    }
    for(const s of [frame, (frame+4)%8]) {
      if(bend == null || s<4) {
        box(s,3,1,2,arrow);
        if(s>0) { box(s-1,2,1,1,wing); box(s-1,5,1,1,wing); }
      } else {
        box(3,s,2,1,arrow);
        box(2,s-1,1,1,wing);
        box(5,s-1,1,1,wing);
      }
    }
  }
  return g.canvas;
}

export function drawBelt(g,k,d,t,look,tint,{x,y}=tileRect(k)) {
  const bend = look?.bend;
  const left = look?.sides.includes((d+1)%4) || false;
  const right = look?.sides.includes((d+3)%4) || false;
  const key = (t | d<<2 | (bend??4)<<4 | left<<7 | right<<8) + (tint||'');
  let c = strips.get(key);
  if(!c) {
    c = strip(t,d,bend,left,right,tint||floor);
    strips.set(key,c);
  }
  const frame = Math.floor(gm.clock*8*SPEED[t])%8;
  g.drawImage(c,frame*8,0,8,8,x,y,8,8);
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
  // The light frame sets a wall pass apart from a belt that runs up to the wall.
  if(t==='wpass') {
    g.fillStyle = '#cbd3df';
    g.fillRect(x-1,y-1,10,10);
  }
  g.drawImage(housing(t,d,h,mode),x,y);
}

export function drawBit(k,g,{x,y}) {
  const b = gm.S.bits[k], d = gm.S.belts[k], h = gm.S.hat[k];
  const t = h?.t, item = spr(b.k);
  const q = (t==='split'||t==='sort' ? Math.min(b.p,.5) : b.p)-.5;
  const e = !h && q<0 ? shape(k).bend??d : d;
  const px = x+1+Math.round(DX[e]*q*8), py = y+Math.round(DY[e]*q*8);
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
    g.drawImage(item,px,py,6,6);
  }
}
