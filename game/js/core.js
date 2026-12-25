// js/core.js - Little Moon Farm: DOM handles and small shared helpers


export const $=id=>document.getElementById(id),W=384,WW=1600,H=1600,BL=1200,D=48,cv=$('c');

export const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),rnd=(a,b)=>a+Math.random()*(b-a);

export const over=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;
export function hit(r,x,y,p=0){return x>=r.x-p&&x<r.x+r.w+p&&y>=r.y-p&&y<r.y+r.h+p;}

export function rectDist(r,x,y){return Math.hypot(Math.max(r.x-x,0,x-r.x-r.w),Math.max(r.y-y,0,y-r.y-r.h));}


export function setHTML(el,h){if(el._h!==h){el._h=h;el.innerHTML=h;}}

export const mini=(v,c)=>`<span class="mini"><span style="width:${Math.round(clamp(v,0,1)*100)}%;background:${c}"></span></span>`;
