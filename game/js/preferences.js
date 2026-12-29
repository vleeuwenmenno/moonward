// Explicit device choices override slot values. Until then, respect old v7 audio levels.
import { gm } from './state.js';
import { $ } from './core.js';
import { vol } from './audio.js';
import { saveInfo } from './save.js';
import { RANGES } from './data.js';

const key='moonfarm_preferences', defaults={mv:.6,sv:.7,ma:0,mm:0,steady:0,sparse:0,sensitivity:1,rng:2};
const choices={};
try {
  const stored=JSON.parse(localStorage.getItem(key));
  for(const k of Object.keys(defaults)){
    const v=stored?.[k];
    if(k==='sensitivity'?[.5,.75,1,1.25,1.5,1.75,2].includes(v):
      k==='rng'?!!RANGES[v]:k==='mv'||k==='sv'?Number.isFinite(v)&&v>=0&&v<=1:v===0||v===1)choices[k]=v;
  }
} catch {}
export function applyPreferences(){Object.assign(gm.S,choices);}

function slider(id,label,max=1,step=.05){
  return `<label class="srow"><span>${label}</span><input id="${id}" type="range" min="${max===1?0:.5}" max="${max}" step="${step}"><b aria-hidden="true"></b></label>`;
}
export function soundControls(p){
  return `<div class="mix">${slider(p+'mv','Music')}${slider(p+'sv','Effects')}
    <div class="soundSwitch"><button id="${p==='a'?'aall':p+'mall'}" data-pref="ma">All sound <b></b></button>
    <button data-pref="mm">Music <b></b></button></div></div>`;
}
function sync(){
  for(const b of document.querySelectorAll('[data-pref]')){
    const k=b.dataset.pref, on=k==='ma'?!gm.S.ma:k==='mm'?!gm.S.mm&&!gm.S.ma:!!gm.S[k];
    b.setAttribute('aria-pressed',String(on));
    b.querySelector('b').textContent=on?'On':'Off';
  }
  for(const el of document.querySelectorAll('[data-level]')){
    el.value=gm.S[el.dataset.level]??defaults[el.dataset.level];
    const value=Math.round(el.value*100)+'%';
    el.nextElementSibling.textContent=value;
    el.setAttribute('aria-valuetext',value);
  }
}
function change(patch){
  Object.assign(choices,patch);
  applyPreferences();
  try {localStorage.setItem(key,JSON.stringify(choices));} catch {}
  vol();sync();
}
export const setPreference=(k,v)=>change({[k]:v});
export function togglePreference(k){
  if(k==='mm'&&gm.S.ma)change({ma:0,mm:0});
  else change({[k]:gm.S[k]?0:1});
}
export function bindPreferences(root){
  for(const el of root.querySelectorAll('.srow input')){
    const k=el.id==='sensitivity'?el.id:el.id.slice(-2);
    el.dataset.level=k;
    el.oninput=()=>change({[k]:+el.value});
  }
  for(const b of root.querySelectorAll('[data-pref]'))b.onclick=()=>togglePreference(b.dataset.pref);
  sync();
}
export function settingsPage(saves){
  $('playPrefs').hidden=saves;
  $('farmPrefs').hidden=!saves;
  $('showPlay').setAttribute('aria-pressed',String(!saves));
  $('showFarm').setAttribute('aria-pressed',String(saves));
  $('settings').scrollTop=0;
  gm.sure=0;
  $('reset').textContent='Start over';
  saveInfo();sync();
}
export function setupSettings(){
  $('mixer').innerHTML=soundControls('');
  $('speed').innerHTML=slider('sensitivity','Zoom',2,.25);
  bindPreferences($('settings'));
  $('showPlay').onclick=()=>settingsPage(false);
  $('showFarm').onclick=()=>settingsPage(true);
  $('defaults').onclick=()=>change(defaults);
}
