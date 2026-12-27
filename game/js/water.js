// js/water.js - Little Moon Farm: water. Every tank holds its own, pipes join tanks and machines into one supply
import { gm } from './state.js';
import { up } from './data.js';
import { waterPart } from './breeding.js';
import { manyOf, spot } from './plots.js';
import { waterPlants } from './recycler.js';
import { ITEMS, obj, owned, tanks } from './world.js';

export const tankCap=()=>[12,24,48][up('tank')];
const placed=k=>ITEMS[k]?owned(k):!!obj(k);

// everything a thing is piped to, itself included
export function pipeline(id){if(!placed(id))return[];const l=[id];for(const k of l)for(const p of gm.S.pipes)if(p.includes(k)){const o=p[0]===k?p[1]:p[0];if(!l.includes(o)&&placed(o))l.push(o);}return l;}

// a supply is a list of tank ids
export const supplyOf=id=>{const all=tanks();return pipeline(id).filter(k=>all.includes(k));};
export function supplies(){const l=[],seen=new Set();for(const t of tanks())if(!seen.has(t)){const s=supplyOf(t);s.forEach(k=>seen.add(k));l.push(s);}return l;}
export const waterIn=s=>s.reduce((a,k)=>a+(gm.S.tankw[k]||0),0),capIn=s=>s.length*tankCap();
// at most two decimals, for refills of 0.75. Never more than there is, with the same tolerance as hasWater(), so 0.75 for one supply is enough for a refill and 0.74 is not. For the total of tanks that are not joined that does not hold: a refill comes out of one supply
export const waterText=s=>`${Math.floor((waterIn(s)+1e-6)*100)/100}/${capIn(s)}`;
export const fillOf=s=>s.length?Math.min(1,waterIn(s)/capIn(s)):0;
export const hasRoom=(s,n)=>waterIn(s)+n<=capIn(s)+1e-6,hasWater=(s,n=1)=>s.length>0&&waterIn(s)>=n-1e-6;

// joined tanks always stand at the same level
const level=(s,v)=>s.forEach(k=>gm.S.tankw[k]=v/s.length);
export const addWater=(s,n)=>level(s,Math.max(0,Math.min(capIn(s),waterIn(s)+n)));

// beds have no pipes: they get water from the nearest tank (with what it is piped to) that has at least n water
export function supplyNear(x,y,n=1){const d=k=>{const r=ITEMS[k]||obj(k);return Math.hypot(r.x+r.w/2-x,r.y+r.h/2-y);};for(const t of tanks().sort((a,b)=>d(a)-d(b))){const s=supplyOf(t);if(hasWater(s,n))return s;}return null;}
// the tank that waters bed or planter i. A bed is measured from the corner of a flat bed around the same middle, so turning it changes nothing
export const supplyAt=(i,need=1)=>{const {r,i:n}=spot(i),bed=typeof n==='number';return supplyNear(r.x+r.w/2-(bed?12:0),r.y+r.h/2-(bed?8:0),need);};
// what one automatic refill takes out of a tank for each plant, before breeding; it always fills the soil. Watering by hand takes 1 a plant
export const SAVER=.75,refillWater=()=>up('drip2')?SAVER:1;
// What one watering of place q really takes out of a tank, for all its plants and with breeding. auto: by drip irrigation or its own pump, otherwise by hand. Everything that waters plants asks here. In hundredths, so what is shown is what is taken
export const drink=(q,auto)=>Math.round((auto?refillWater():1)*manyOf(q.t)*waterPart(q.p.c)*100)/100;
// waters bed or planter i from its tank by itself. False, and nothing taken, when no tank has enough
export function refill(i){const q=spot(i),n=drink(q,true),s=supplyAt(q,n);if(!s)return false;waterPlants(s,n);q.p.m=1;return true;}

// after building, piping or loading. Water of a tank that was picked up waits in gm.S.water for the next tank that is placed
export function settleWater(){const w=gm.S.tankw??={},all=tanks(),cap=tankCap();for(const k in w)if(!all.includes(k)){gm.S.water+=w[k];delete w[k];}
for(const k of all)if(w[k]===undefined){w[k]=Math.min(cap,gm.S.water);gm.S.water-=w[k];}
for(const s of supplies())level(s,waterIn(s));}
