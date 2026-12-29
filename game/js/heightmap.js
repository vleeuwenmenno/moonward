// js/heightmap.js - Moonward: paints the ground of one tile on its canvas, a little at a time. The height map itself is in relief.js
import { CH, RG, relief } from './relief.js';
import { peek } from './terrain.js';
import { litter } from './biome-art.js';
export { relief, roughTone } from './relief.js';

// the pixels of a tile and the loose stones that lie on it
export function dress(g,cx,cy,pixels){
  const X=cx*CH,Y=cy*CH,spots=[];
  g.putImageData(pixels,0,0);
  for(let j=Math.floor((Y-20)/RG);j<=Math.floor((Y+CH+20)/RG);j++)for(let i=Math.floor((X-26)/RG);i<=Math.floor((X+CH+26)/RG);i++)spots.push(...peek(i,j).deco);
  litter(g,X,Y,CH,spots);
}
// Reuse the ordinary rough tile, LRU eviction, seed reset and prefetch ring.
export function paintRelief(c,until){
  if(c.done)return true;
  c.work??=relief(c.cx*CH,c.cy*CH);
  do{
    const step=c.work.next();
    if(step.done){
      c.cv.width=c.cv.height=CH;
      dress(c.cv.getContext('2d'),c.cx,c.cy,step.value);
      c.done=true;
      c.work=null;
      return true;
    }
  }while(performance.now()<until);
  return false;
}
