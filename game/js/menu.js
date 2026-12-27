// js/menu.js - Little Moon Farm: main menu and the three save slots
import { gm } from './state.js';
import { $, setHTML, versionText } from './core.js';
import { audio, vol } from './audio.js';
import { SLOTS, cutText, fresh, fixText, merge, save, saveInfo, slotRaw, slotInfo, clearSlot } from './save.js';
import { rebuild } from './world.js';
import { resetActors, catchUp } from './sim.js';
import { panel, modal, hud, hideCtx } from './ui.js';
import { EARLIER, RELEASES } from './changelog.js';

let view='main',pend='';
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const when=ts=>{const d=new Date(ts||0);return d.toLocaleDateString([],{day:'numeric',month:'short'})+' '+d.toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'});};
function info(i){const raw=slotRaw(i);if(!raw)return null;return slotInfo(raw)||{bad:1};}
function line(f){return `Day ${f.day} · ${f.cr} coins`+(f.rooms?` · ${f.rooms} room${f.rooms===1?'':'s'}`:'');}
function best(){let b=0,t=-1;for(let i=1;i<=SLOTS;i++){const f=info(i);if(f&&!f.bad&&f.last>t){t=f.last;b=i;}}return b;}
const note=()=>gm.storageErr?esc(gm.storageErr):(gm.canSave||gm.host?'Your farms save by themselves.':'This window cannot save by itself. Progress lasts until you close it.');
const KIND={new:'New',better:'Improved',fix:'Fixed'};
const release=(title,extra,notes)=>`<section><h2>${title}${extra?` <em>${extra}</em>`:''}</h2><ul>${notes.map(([k,t])=>`<li><b class="${k}">${KIND[k]}</b><span>${esc(t)}</span></li>`).join('')}</ul></section>`;
function logHTML(){return `<div class="mbox wide log"><div class="loghead"><button data-m="view:main">‹ Back</button><h1 id="logtitle">Changelog</h1></div><p class="sub ver">${versionText}</p>
<div id="loglist" role="region" aria-labelledby="logtitle" tabindex="0">${RELEASES.map((r,i)=>release('Version '+r.v,i?'':'this version',r.notes)).join('')}<p class="logpart">After version 137, before changes had numbers</p>${EARLIER.map(e=>release(e.date,'',e.notes)).join('')}</div></div>`;}
const sink=`<div class="mbox"><div class="mlogo"><img src="icon.svg" alt=""></div>`;
function mainHTML(){const c=best(),any=[1,2,3].some(i=>slotRaw(i));
return `${sink}<h1>Little Moon Farm</h1><p class="sub ver">${versionText}</p><p class="sub">${note()}</p>${c?`<button class="big mgo" data-m="play:${c}">Continue<small>Slot ${c} · ${line(info(c))}</small></button>`:''}<button class="${c?'':'big'}" data-m="view:new">New game</button><button data-m="view:load" ${any?'':'disabled'}>Load game</button><div class="pair"><button data-m="view:settings">Settings</button><button data-m="view:log">Changelog</button></div></div>`;}
function audioHTML(){return `<div class="pbox"><h1>Settings</h1><p class="sub">Sound</p>
<label class="srow"><span>Music</span><input id="amv" type="range" min="0" max="1" step=".05" value="${gm.S.mv}"></label>
<label class="srow"><span>Sounds</span><input id="asv" type="range" min="0" max="1" step=".05" value="${gm.S.sv}"></label>
<button id="aall" aria-pressed="${!gm.S.ma}">All sound <b class="${gm.S.ma?'no':''}">${gm.S.ma?'Off':'On'}</b></button>
<p class="sub ver">${versionText}</p>
<button class="ghost" data-m="view:main">Back</button></div>`;}
function slotsHTML(mode){let h=`<div class="mbox wide"><h1>${mode==='new'?'New game':'Load game'}</h1><div class="slots">`;
for(let i=1;i<=SLOTS;i++){const raw=slotRaw(i),f=info(i),cur=gm.slot===i;
h+=`<div class="scard${raw?' full':''}${cur?' cur':''}"><b>Slot ${i}${cur?' <em>playing</em>':''}</b>`;
if(!raw)h+=`<p class="dim">Empty</p><small>${mode==='new'?'Start a new farm here.':'Nothing saved here yet.'}</small>`;
else if(f.bad)h+=f.old?`<p>Older version</p><small>From before local storage. It cannot be continued; start a new farm.</small>`:`<p>Unreadable save</p><small>This slot cannot be loaded.</small>`;
else h+=`<p>${line(f)}</p><small>Last played ${when(f.last)}</small>`;
h+=`<div class="acts">`;
if(mode==='new')h+=!raw?`<button class="go" data-m="new:${i}">Start here</button>`:`<button class="go" data-m="${pend==='rep:'+i?'new':'rep'}:${i}">${pend==='rep:'+i?'Erase and start?':'Replace'}</button>`;
else if(raw&&!f.bad)h+=`<button class="go" data-m="play:${i}">Play</button>`;
if(raw)h+=`<button data-m="${pend==='del:'+i?'del2':'del'}:${i}">${pend==='del:'+i?'Erase slot?':'Delete'}</button>`;
h+=`</div></div>`;}
return h+`</div><button class="ghost" data-m="view:main">Back</button></div>`;}
function render(){const el=$('menu');el.classList.toggle('on',!!gm.menuShown);if(!gm.menuShown)return;setHTML(el,view==='main'?mainHTML():view==='settings'?audioHTML():view==='log'?logHTML():slotsHTML(view));
if(view==='settings'){const mv=$('amv'),sv=$('asv');mv.oninput=e=>{gm.S.mv=+e.target.value;vol();};sv.oninput=e=>{gm.S.sv=+e.target.value;vol();};$('aall').onclick=()=>{gm.S.ma=gm.S.ma?0:1;vol();render();};}}
export function showMenu(v){gm.paused=false;const pe=$('pause');if(pe)pe.classList.remove('on');view=v||'main';pend='';gm.introRocket=null;gm.menuShown=true;gm.menuView=view;gm.started=false;if(gm.AC&&gm.AC.state==='running')gm.AC.suspend();const m=$('modal');if(m)m.style.display='none';render();}
export function hideMenu(){gm.menuShown=false;$('menu').classList.remove('on');}
function openSlot(i,s,announce,fixes=[]){gm.slot=i;gm.S=s;gm.storageErr='';$('mv').value=s.mv;$('sv').value=s.sv;audio();vol();resetActors();fixes=[...fixes,...cutText()];rebuild();hideMenu();panel(null);gm.started=true;gm.lastF=performance.now();let l=[];if(announce)l=catchUp(Math.max(0,(Date.now()-s.last)/1000));save();saveInfo();hud();if(fixes.length||l.length)modal(fixes.length?'Your farm was repaired':'Welcome back',[...fixes,...l],'Back to the farm');}
function startLoad(i){const raw=slotRaw(i);if(!raw)return;let s;try{s=merge(JSON.parse(raw));}catch(e){gm.storageErr='That save could not be read.';render();return;}openSlot(i,s,true,fixText(s,i,raw));}
function startNew(i){const mv=gm.S.mv??.6,sv=gm.S.sv??.7,s=fresh();s.mv=mv;s.sv=sv;gm.slots[i]=null;openSlot(i,s,false);}
export function leaveToMenu(){if(gm.started)save();panel(null);hideCtx();gm.lay=null;gm.wire=null;gm.arr=false;showMenu('main');}
// opens a page of the menu. The list of changes gets the keyboard focus, so the arrow keys scroll it, and its button gets it back
function go(to){const from=view;view=gm.menuView=to;pend='';render();$('menu').scrollTop=0;if(to==='log')$('loglist').focus({preventScroll:true});else if(from==='log')$('menu').querySelector('[data-m="view:log"]').focus();}
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&gm.menuShown&&view==='log'){e.preventDefault();go('main');}});
$('menu').addEventListener('click',e=>{const b=e.target.closest('button[data-m]');if(!b||b.disabled)return;const m=b.dataset.m,[a,b2]=m.split(':'),i=+b2;
if(a==='view')go(b2);
else if(a==='play')startLoad(i);
else if(a==='rep'){pend=pend===m?'':m;render();}
else if(a==='new'){pend='';startNew(i);}
else if(a==='del'){pend=pend===m?'':m;render();}
else if(a==='del2'){pend='';clearSlot(i);render();}});
