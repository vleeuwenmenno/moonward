// js/core.js - Little Moon Farm: DOM handles and small shared helpers
import { GAME_VERSION } from './changelog.js';
// stamp.mjs writes the build into the page; it tells two copies with the same version apart
const build=document.querySelector('meta[name="build"]')?.content;
export const versionText=`Version ${GAME_VERSION}${build?` · build ${build}`:''}`;


export const $=id=>document.getElementById(id),W=384,D=48,cv=$('c');
// the world has no edge to walk to; coordinates only stay below this so numbers remain exact
export const LIM=1e6;

export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=(a,b)=>a+Math.random()*(b-a);

export const over=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
export function hit(r,x,y,p=0){return x>=r.x-p&&x<r.x+r.w+p&&y>=r.y-p&&y<r.y+r.h+p;}

export function rectDist(r,x,y){return Math.hypot(Math.max(r.x-x,0,x-r.x-r.w),Math.max(r.y-y,0,y-r.y-r.h));}


// a button that is being pressed stays where it is: redrawing it halfway would lose the click
let held=null;const letGo=()=>{held=null;};
document.addEventListener('pointerdown',e=>{held=e.target.closest?.('button:not([data-cell])')||null;},true);
for(const k of ['pointerup','pointercancel'])document.addEventListener(k,letGo,true);window.addEventListener('blur',letGo);
export function setHTML(el,h){if(el._h===h||(held&&held.isConnected&&el.contains(held)))return;
// a button that is drawn again keeps the keyboard focus
const a=document.activeElement,f=a&&a!==el&&el.contains(a)?['data-k','data-want','data-bcat','data-bprint','data-x','data-make','data-keep','data-stock','data-craft','data-seed','data-seeds'].find(n=>a.hasAttribute(n)):null,v=f&&a.getAttribute(f);
el._h=h;el.innerHTML=h;if(f)[...el.querySelectorAll(`[${f}]`)].find(b=>b.getAttribute(f)===v)?.focus({preventScroll:true});}

export const mini=(v,c)=>`<span class="mini"><span style="width:${Math.round(clamp(v,0,1)*100)}%;background:${c}"></span></span>`;
