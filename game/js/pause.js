import { stopWorld } from './ui-audio.js';
// js/pause.js - Little Moon Farm: the pause menu (Esc). Freezes the game, holds the audio settings and quits to the main menu.
import { gm } from './state.js';
import { $, setHTML } from './core.js';
import { vol, sfx } from './audio.js';
import { save } from './save.js';
import { leaveToMenu } from './menu.js';
import { pageHead, panel, hideCtx, quick } from './ui.js';

let view='main';
const where=()=>`${gm.slot?'Slot '+gm.slot:'Not in a slot'}${gm.S&&gm.S.landed?' · Day '+(1+Math.floor(gm.S.t/720)):''}`;
function body(){
if(view==='settings')return `<div class="pbox">${pageHead('snd','Audio','<button data-p="back">‹ Back</button>')}
<label class="srow"><span>Music</span><input id="pmv" type="range" min="0" max="1" step=".05" value="${gm.S.mv}"></label>
<label class="srow"><span>Sounds</span><input id="psv" type="range" min="0" max="1" step=".05" value="${gm.S.sv}"></label>
<button id="pmall" aria-pressed="${!gm.S.ma}">All sound <b class="${gm.S.ma?'no':''}">${gm.S.ma?'Off':'On'}</b></button>
</div>`;
return `<div class="pbox">${pageHead('pause','Paused','<button class="close" data-p="resume" aria-label="Resume" title="Resume">✕</button>')}<p class="sub">${where()}</p>
<button class="big mgo" data-p="resume">Resume</button>
<button data-p="settings">Audio settings</button>
<button data-p="quit">Save and quit to main menu</button></div>`;}
function render(){const el=$('pause');el.classList.toggle('on',!!gm.paused);if(!gm.paused)return;setHTML(el,body());
if(view==='settings'){const mv=$('pmv'),sv=$('psv');mv.oninput=e=>{gm.S.mv=+e.target.value;vol();$('mv').value=e.target.value;};sv.oninput=e=>{gm.S.sv=+e.target.value;vol();$('sv').value=e.target.value;};$('pmall').onclick=()=>{gm.S.ma=gm.S.ma?0:1;vol();sfx('tap');save();render();};}}
export function pauseOn(){if(!gm.started||gm.paused)return;gm.paused=true;gm.introRocket=null;stopWorld(gm.AC);view='main';panel(null);quick(false);hideCtx();gm.lay=null;gm.gz=null;render();sfx('tap');}
export function pauseOff(){if(!gm.paused)return;gm.paused=false;$('pause').classList.remove('on');save();}
export function pauseBack(){if(view==='settings'){view='main';render();return false;}return true;}
export function pauseQuit(){pauseOff();leaveToMenu();}
$('pause').addEventListener('click',e=>{const b=e.target.closest('button[data-p]');if(!b)return;const a=b.dataset.p;
if(a==='resume')pauseOff();else if(a==='settings'){view='settings';render();}else if(a==='back'){view='main';render();}else if(a==='quit')pauseQuit();});
