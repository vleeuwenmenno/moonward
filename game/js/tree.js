// js/tree.js - Little Moon Farm: the research window. A tree from left to right, with panning, zooming and a popup beside the chosen project
import { gm } from './state.js';
import { $, clamp, setHTML } from './core.js';
import { COINS, ITEMN, PACKS, TECH, coinsOf, costOf, ic, known, openTech } from './data.js';
import { sfx } from './audio.js';
import { hud } from './ui.js';
import { benchBox, benchOK, benchStep, coinsOK, hasAI, installAI, labLeft, needsAI, labRate, packTier, powerNote, studySecs, studyTime, tierPacks } from './bench.js';
import { timeText } from './time.js';

const CW=156,CH=92,TILE=50,PADL=34,PADT=30,GAP=26,STEP=72,SEP=48,HEAD=62; // STEP and SEP: extra room between two tiers, enough for the names of narrow tiers on a phone on its side, and at the line between the benches
const TIERS=[1,2,3,4],TINT=['','#86cf62','#8fdcf2','#d8ccff','#ffe08a'],SHORT={sci1:'Field',sci2:'Tech',sci3:'Advanced',sci4:'Deep space'};
export const BRANCH={Farming:'#86cf62',Industry:'#ff9a5a',Power:'#ffd36e',Logistics:'#74c0f0',Base:'#c59af0',Digital:'#7d8bff'};
export const techIcon=i=>ic({gas:'gtank',electro:'electrolyser',gasmix:'gmixer',gasfurnace:'xgasfurnace',alloys:'steel',cryo:'cryotank',co2:'scrubber',co2b:'injectora',insul:'ceramic',autop:'printer',hatch:'hout',routes:'split',sorting:'sort',beds:'bed',compost:'xcompost',kitchen:'xkitchen',brush:'gear',apple:'orchard',screens:'wterm',digital:'dterm',dataio:'din',asks:'xprinter',stock:'silo',density4:'disk4f',density16:'disk16f',density64:'disk64f'}[i]||i);

// Where every project stands. Each tier has columns of its own, one for each step a project comes after others of the same tier, and each branch has rows of its own.
// A line leaves a project, changes rows in the lane right behind it and then follows the row of the project it leads to. That stretch of the row is kept free,
// and projects that share a lane each get their own place in it, so no line runs through a project or over another line
let L=null;
export function layout(){
  if(L)return L;
  const ids=Object.keys(TECH),at={},bands=[],edges=[],step=id=>1+Math.max(0,...TECH[id][3].filter(n=>packTier(n)===packTier(id)).map(step));
  const cols=TIERS.map(t=>Math.max(1,...ids.filter(i=>packTier(i)===t).map(step))),first=t=>cols.slice(0,t-1).reduce((a,n)=>a+n,0),col=id=>first(packTier(id))+step(id);
  const extra=t=>t<2?0:t===2?STEP:t===3?STEP+SEP:2*STEP+SEP,left=t=>PADL+first(t)*CW+extra(t);
  let y=PADT;
  for(const b in BRANCH){
    const mine=ids.filter(i=>TECH[i][0]===b),home=id=>TECH[id][3].find(n=>TECH[n][0]===b),rows=[];
    const put=(id,row)=>{
      const c=col(id),needs=TECH[id][3],from=Math.min(c,...needs.map(col));
      while((rows[row]??=[]).some(q=>q.to>=from&&q.from<=c&&!(q.to===from&&needs.includes(q.id))))row++;
      rows[row].push({id,from,to:c});at[id]={c,row};
      mine.filter(k=>home(k)===id).sort((p,q)=>col(p)-col(q)).forEach(k=>put(k,row));
    };
    mine.filter(i=>!home(i)).sort((p,q)=>col(p)-col(q)).forEach(i=>put(i,0));
    for(const id of mine){const p=at[id];p.x=left(packTier(id))+(step(id)-1)*CW+(CW-TILE)/2;p.y=y+p.row*CH;}
    bands.push({b,y:y-GAP+4,h:rows.length*CH+GAP-8});y+=rows.length*CH+GAP;
  }
  // the place of each project in the lane behind it
  for(const id of ids){const to=ids.filter(k=>TECH[k][3].includes(id)).map(k=>at[k].y),ys=[at[id].y,...to];if(to.some(v=>v!==at[id].y))edges.push({p:at[id],a:Math.min(...ys),b:Math.max(...ys)});}
  const lanes={};
  for(const e of edges.sort((p,q)=>p.a-q.a)){const l=lanes[e.p.c]??=[];let i=l.findIndex(end=>end<e.a);if(i<0)i=l.length;l[i]=e.b;e.i=i;}
  for(const {p,i} of edges)p.lane=p.x+TILE+34+i*Math.min(12,38/Math.max(1,lanes[p.c].length-1));
  const zones=TIERS.map((t,i)=>({t,x:i?left(t)-(t===3?SEP+STEP:STEP)/2:0,to:0}));zones.forEach((z,i)=>{z.to=zones[i+1]?.x??left(4)+cols[3]*CW+10;});
  return L={at,bands,zones,sep:zones[2].x,w:zones[3].to,h:y-GAP+6};
}

// everything that still has to be known before this one
export function missing(id,l=new Set()){for(const n of TECH[id][3])if(!gm.S.tech[n]&&!l.has(n)){l.add(n);missing(n,l);}return l;}
const stock=k=>gm.S.bag[k]||0,affords=id=>{const c=costOf(id);return coinsOK(id)&&Object.keys(c).every(k=>stock(k)>=c[k]);};
const stateOf=id=>gm.S.tech[id]?'done':gm.S.res&&gm.S.res.id===id?'busy':!openTech(id)?'lock':!benchOK(id)?'bench':affords(id)?'ready':'open';
const STATE={done:'Known',busy:'Being studied',lock:'Locked',bench:'Needs the advanced bench',ready:'Ready to study',open:'Available'};

const M={x:0,y:0,z:1,fresh:true,open:false,side:'',bench:false,tier:0}; // fresh: the next draw is the first one since the window opened. tier: whose packs are named below the header, 0 for none
function place(){const b=$('treebox'),w=b.clientWidth,h=b.clientHeight,l=layout();if(!w)return;const p=popSize(),fit=(v,s,full,more)=>{const mid=(full-s)/2,a=full<=s?mid:-20,b=full<=s?mid:full-s+20;return clamp(v,a-more,b+more);}; // an open popup may push the tree past its edge
M.x=fit(M.x,w/M.z,l.w,M.open?p.w/M.z:0);const top=HEAD/M.z;M.y=fit(M.y+top,h/M.z-top,l.h,M.open?p.h/M.z:0)-top;$('tree').style.transform=`scale(${M.z}) translate(${-M.x}px,${-M.y}px)`;halves(w);putPop();}

const NARROW=40; // the least width of a tier header: room for its name and two icons
// the columns of the tiers with their packs, the line before Tier 3 and the names of the two benches. They keep their size while the tree zooms and stay on the screen while it moves
function halves(w){
  const X=v=>Math.round((v-M.x)*M.z),l=layout(),x=X(l.sep),span=(e,a,b,min,full=230)=>{const p=Math.max(0,a),r=Math.min(w,b);e.style.left=p+'px';e.style.width=Math.max(0,r-p)+'px';e.classList.toggle('tight',r-p<full);e.style.visibility=r-p<min?'hidden':'';};
  $('treesep').style.left=x+'px';span($('treebasic'),0,x,88);span($('treeadv'),x,w,113,330); // each only where its whole name fits
  for(const e of [$('treebasic'),$('treeadv')])if(e.scrollWidth>e.clientWidth)e.style.visibility='hidden'; // and with another font: a name that does not fit is left out, never cut off
  const at=[0,...l.zones.slice(1).map(z=>X(z.x)),w],cut=[...at];
  // a column that is narrower than its header, as on a phone on its side with the whole tree in view, borrows the same bit from both neighbours. The tint keeps the real width
  for(const i of [1,2]){const d=Math.ceil((NARROW-at[i+1]+at[i])/2);if(d>0&&at[i]-d>=0&&at[i+1]+d<=w){cut[i]-=d;cut[i+1]+=d;}}
  l.zones.forEach((z,i)=>{span($('treetiers').children[i],cut[i],cut[i+1],NARROW);span($('treetints').children[i],at[i],at[i+1],1);});
  const e=$('tiertip'),t=$('treetiers').children[M.tier-1];
  if(!t||t.style.visibility)M.tier=0;
  e.classList.toggle('on',M.tier>0);
  if(M.tier){setHTML(e,`<b>Tier ${M.tier}</b>`+tierPacks(M.tier).map(k=>`<span>${ic(k)}${ITEMN[k]}</span>`).join('')+(COINS[M.tier]?`<span>${ic('coin')}${COINS[M.tier]} coins</span>`:''));e.style.setProperty('--t',TINT[M.tier]);e.style.left=clamp(t.offsetLeft+(t.offsetWidth-e.offsetWidth)/2,EDGE,Math.max(EDGE,w-e.offsetWidth-EDGE))+'px';}
}
// a press on a header names its packs, as a narrow column only has room for their icons
function nameTier(t){const same=M.tier===t;while(closePop());M.tier=same?0:t;place();}

// the popup keeps its size while the tree zooms. It stands beside the project where there is width, else below or above it
const EDGE=8,GAPP=12;
const popSize=()=>({w:$('techinfo').offsetWidth,h:$('techinfo').offsetHeight});
const nodeBox=()=>{const p=layout().at[gm.tsel],z=M.z;return{l:(p.x-M.x)*z,r:(p.x+TILE-M.x)*z,t:(p.y-M.y)*z,b:(p.y+TILE+32-M.y)*z,cx:(p.x+TILE/2-M.x)*z,cy:(p.y+TILE/2-M.y)*z};};
const roomy=()=>$('treebox').clientWidth>=popSize().w+TILE*M.z+90;
const fits=(side,n,p,w,h)=>side==='right'?n.r+GAPP+p.w+EDGE<=w:side==='left'?n.l-GAPP-p.w>=EDGE:side==='below'?n.b+GAPP+p.h+EDGE<=h:n.t-GAPP-p.h>=EDGE;
function putPop(){const e=$('techinfo'),tip=$('techtip'),b=$('treebox');e.classList.toggle('on',M.open);tip.classList.toggle('on',M.open);if(!M.open)return;
const w=b.clientWidth,h=b.clientHeight,wide=roomy(),low=wide&&h>520?HEAD+EDGE:EDGE;e.style.maxHeight=Math.max(150,wide?h-low-EDGE:h-(TILE+32)*M.z-GAPP-2*EDGE)+'px';const p=popSize(),n=nodeBox(),sides=wide?['right','left']:['below','above'];
if(!sides.includes(M.side)||!fits(M.side,n,p,w,h))M.side=sides.find(s=>fits(s,n,p,w,h))||(sides.includes(M.side)?M.side:sides[0]);
const s=M.side,x=wide?s==='right'?n.r+GAPP:n.l-GAPP-p.w:n.cx-p.w/2,y=wide?n.cy-70:s==='below'?n.b+GAPP:n.t-GAPP-p.h,X=clamp(x,EDGE,Math.max(EDGE,w-p.w-EDGE)),Y=clamp(y,low,Math.max(low,h-p.h-EDGE));
e.style.left=X+'px';e.style.top=Y+'px';const seen=n.r>0&&n.l<w&&n.b>0&&n.t<h;e.style.visibility=seen?'':'hidden';
const tx=wide?s==='right'?X:X+p.w:clamp(n.cx,X+16,X+p.w-16),ty=wide?clamp(n.cy,Y+16,Y+p.h-16):s==='below'?Y:Y+p.h;tip.style.left=tx+'px';tip.style.top=ty+'px';tip.style.visibility=seen&&Math.abs(X-x)+Math.abs(wide?0:Y-y)<(wide?1:1e4)&&!(X<n.r&&X+p.w>n.l&&Y<n.b&&Y+p.h>n.t)?'':'hidden';}

// move the tree no further than it takes to see the project with its popup beside it
function reveal(){const b=$('treebox'),w=b.clientWidth,h=b.clientHeight;if(!w||!M.open)return;M.side='';putPop();const p=popSize(),n=nodeBox(),wide=roomy();let dx=0,dy=0;
if(wide){if(!fits(M.side,n,p,w,h)){M.side='right';dx=w-EDGE-p.w-GAPP-n.r;}else if(n.l<34)dx=34-n.l;else if(n.r>w-34)dx=w-34-n.r;if(n.t<EDGE+HEAD)dy=EDGE+HEAD-n.t;else if(n.b>h-EDGE)dy=h-EDGE-n.b;}
// below the project there is only room when it fits with the project clear of the names of the benches; above it always fits (maxHeight in putPop)
else{const clear=Math.max(0,EDGE+HEAD-n.t),room=EDGE+HEAD+n.b-n.t+GAPP+p.h+EDGE<=h;dx=n.cx<60?60-n.cx:n.cx>w-60?w-60-n.cx:0;if(!fits(M.side,M.side==='below'?{...n,b:n.b+clear}:n,p,w,h)){const up=n.cy>h/2||!room;M.side=up?'above':'below';dy=up?EDGE+p.h+GAPP-n.t:h-EDGE-p.h-GAPP-n.b;}else if(n.t<EDGE+HEAD)dy=EDGE+HEAD-n.t;else if(n.b>h-EDGE)dy=h-EDGE-n.b;}
M.x-=dx/M.z;M.y-=dy/M.z;place();}
export const openTree=()=>{M.fresh=true;}; // panel() calls this when the window opens. Never tell an opening from the time between two draws: a slow frame would close the popup
export function closePop(){if(M.bench){M.bench=false;benchShow();return true;}if(!M.open&&!M.tier)return false;M.open=false;M.tier=0;place();return true;}
const least=()=>{const b=$('treebox'),l=layout();return Math.min(1,b.clientWidth/l.w,(b.clientHeight-HEAD)/l.h);};
export function treeZoom(f,sx,sy){const b=$('treebox'),z=clamp(M.z*f,least(),1.6);sx??=b.clientWidth/2;sy??=b.clientHeight/2;M.x+=sx/M.z-sx/z;M.y+=sy/M.z-sy/z;M.z=z;place();}
function show(id){const b=$('treebox'),p=layout().at[id];M.x=p.x+TILE/2-b.clientWidth/M.z/2;M.y=p.y+TILE/2-(b.clientHeight+HEAD)/M.z/2;place();}

// the window of the bench itself, with the two slots. It opens by itself while you carry a computer that still has to go in
function benchShow(){const e=$('benchbox');e.classList.toggle('on',M.bench);if(M.bench)setHTML(e,benchBox());}
export function benchCmd(k){if(k==='left'||k==='right')installAI(k);else{sfx('tap');M.bench=k==='open'&&!M.bench;if(M.bench&&(M.open||M.tier)){M.open=false;M.tier=0;place();}}hud();}

export function techPanel(){const l=layout(),opened=M.fresh;if(opened){M.open=false;M.tier=0;M.bench=stock('aicomp')>0&&!hasAI();}M.fresh=opened&&!$('treebox').clientWidth;const res=gm.S.res;
const order=Object.keys(l.at).sort((a,b)=>l.at[a].y-l.at[b].y||l.at[a].x-l.at[b].x);
if(!TECH[gm.tsel]||opened)gm.tsel=res?res.id:TECH[gm.tsel]&&!gm.S.tech[gm.tsel]?gm.tsel:order.find(i=>stateOf(i)==='ready')||order.find(i=>stateOf(i)==='open')||'beds';
const sel=gm.tsel,need=missing(sel);
setHTML($('techtop'),PACKS.map(k=>known(k)||stock(k)?`<span title="${ITEMN[k]}">${ic(k)}<b>${stock(k)}</b><em>${ITEMN[k]}</em></span>`:'').join('')+`<small>in your backpack</small><button id="benchbtn" data-x="bench:open" aria-expanded="${M.bench}" aria-label="Bench: ${hasAI()?'advanced':'basic'}" title="${hasAI()?'Advanced bench, all tiers':'Basic bench, Tiers 1 and 2'}">${ic('lab')}<span>${hasAI()?'Advanced':'Basic'}<em> bench</em></span></button>`);
setHTML($('treesep'),ic('techdivider'));
setHTML($('treebasic'),'Basic bench');setHTML($('treeadv'),`Advanced bench<i>${hasAI()?' ✓':' · needs an AI computer'}</i>`);
setHTML($('treetiers'),TIERS.map(t=>{const p=tierPacks(t),n=p.map(k=>ITEMN[k]).join(' and ')+(COINS[t]?`, and ${COINS[t]} coins`:'');return `<button class="tier" data-tier="${t}" style="--t:${TINT[t]}" title="Tier ${t}: ${n}" aria-label="Tier ${t}: ${n}"><b>Tier ${t}</b><span>${p.map(k=>ic(k)+`<i>${SHORT[k]}</i>`).join('')}</span></button>`;}).join(''));
setHTML($('treetints'),TIERS.map(t=>`<div style="--t:${TINT[t]}"></div>`).join(''));
const lines=[],hot=[];for(const id in TECH)for(const n of TECH[id][3]){const a=l.at[n],b=l.at[id],x0=a.x+TILE,y0=a.y+TILE/2,x1=b.x,y1=b.y+TILE/2,on=gm.S.tech[n],h=(id===sel||need.has(id))&&!on;
(h?hot:lines).push(`<path data-e="${n}>${id}" d="M${x0} ${y0}H${Math.round(a.lane??x0+34)}V${y1}H${x1}" stroke="${h?'#fff3c0':on?BRANCH[TECH[id][0]]:'#5d5378'}" stroke-width="${on||h?3:2}"/>`);}
setHTML($('tree'),`<svg width="${l.w}" height="${l.h}" aria-hidden="true">${l.bands.map(({b,y,h})=>`<rect x="4" y="${y}" width="${l.w-8}" height="${h}" rx="6" fill="${BRANCH[b]}" fill-opacity=".045"/><rect x="4" y="${y}" width="4" height="${h}" fill="${BRANCH[b]}" fill-opacity=".7"/>`).join('')}<g fill="none" stroke-width="3" shape-rendering="crispEdges">${lines.join('')}${hot.join('')}</g></svg>`+
l.bands.map(({b,y})=>`<span class="tband" style="top:${y+2}px;color:${BRANCH[b]}">${b}</span>`).join('')+
Object.keys(TECH).map(id=>{const p=l.at[id],s=stateOf(id);return`<button class="tn ${s}${id===sel?' sel':''}${need.has(id)?' need':''}" data-t="${id}" aria-pressed="${id===sel}" aria-label="${TECH[id][5]}, Tier ${packTier(id)}, ${STATE[s]}" style="left:${p.x}px;top:${p.y}px;--c:${BRANCH[TECH[id][0]]}"><span class="tt">${techIcon(id)}${s==='done'?'<i>✓</i>':''}${s==='busy'?'<u></u>':''}</span><em>${TECH[id][5]}</em></button>`;}).join(''));
if(res){const u=$('tree').querySelector('.busy u');if(u)u.style.height=Math.round(clamp(1-res.t/studyTime(res.id),0,1)*100)+'%';}
if(opened){M.z=clamp($('treebox').clientWidth/l.w,.85,1.15);show(sel);}
details(sel);benchShow();place();}

function details(id){const [b,,,needs,d,name]=TECH[id],s=stateOf(id),c=costOf(id),coins=coinsOf(id),res=gm.S.res,link=k=>`<button class="tl ${stateOf(k)}" data-t="${k}">${techIcon(k)}${TECH[k][5]}${gm.S.tech[k]?' ✓':''}</button>`,next=Object.keys(TECH).filter(k=>TECH[k][3].includes(id)),off=gm.lampsOff,bench=!gm.S.tech[id]&&!benchOK(id);
const why=s==='done'||s==='busy'?'':res?`Busy with ${TECH[res.id][5].toLowerCase()}`:s==='lock'?'Study what it needs first':s==='bench'?' ':s==='open'?Object.keys(c).every(k=>stock(k)>=c[k])?'Not enough coins':'Not enough science packs':'';
$('techcols').style.setProperty('--c',BRANCH[b]);setHTML($('techinfo'),`<div class="dhead winhead">${techIcon(id)}<div><b>${name}</b><small style="color:${BRANCH[b]}">${b} · Tier ${packTier(id)}</small></div><button class="close" data-pop="close" aria-label="Close details" title="Close details">✕</button></div><p>${d}.</p>`+
(s==='done'?'<p class="tok">✓ You know this.</p>':s==='busy'?`<div class="printbar busy" style="--p:${Math.round(clamp(1-res.t/studyTime(id),0,1)*100)}%"><button class="go" disabled><span><b>Studying</b><span class="tm">${labLeft()}</span></span></button></div><p class="note">${powerNote(id)}</p>`:
`${bench?`<div class="upg"><b>Needs the advanced bench</b><p>Tiers 3 and 4 need an AI computer in this station. ${benchStep()}</p><button data-x="bench:open">Show the bench</button></div>`:''}<h4>Costs</h4>${Object.keys(c).map(k=>`<div class="need ${stock(k)>=c[k]?'ok':'no'}">${ic(k)}<div>${ITEMN[k]}</div><b>${stock(k)}/${c[k]}</b></div>`).join('')}${coins?`<div class="need ${coinsOK(id)?'ok':'no'}">${ic('coin')}<div>Coins</div><b>${Math.max(0,Math.floor(gm.S.cr))}/${coins}</b></div>`:''}<button class="go" data-x="res:${id}" ${why?'disabled':''}>Research</button><p class="note">${why.trim()?why+'. ':''}${timeText(studySecs(id))} of study${labRate(id)>1?', 25% faster with your AI computer':''}${off?', once the base has power':''}. ${powerNote(id)}</p>`)+
(needs.length?`<h4>Needs</h4><div class="tls">${needs.map(link).join('')}</div>`:'')+(next.length?`<h4>Leads to</h4><div class="tls">${next.map(link).join('')}</div>`:''));}

// drag, wheel, pinch and buttons. A press that moved never chooses a project
export function wireTree(redraw){const c=$('treebox'),pts=new Map();let moved=false,gap=0;
const choose=(id,go)=>{if(M.open&&gm.tsel===id&&!go){closePop();return;}M.bench=false;M.tier=0;gm.tsel=id;M.open=true;$('techinfo').scrollTop=0;redraw();if(go)show(id);reveal();};
const at=e=>{const r=c.getBoundingClientRect();return[e.clientX-r.left,e.clientY-r.top];},two=()=>{const [a,b]=[...pts.values()];return[Math.max(10,Math.hypot(a.x-b.x,a.y-b.y)),(a.x+b.x)/2,(a.y+b.y)/2];};
c.addEventListener('pointerdown',e=>{if(e.button||e.target.closest('#treebtn'))return;if(!pts.size)moved=false;const [x,y]=at(e);pts.set(e.pointerId,{x,y,x0:x,y0:y});try{c.setPointerCapture(e.pointerId);}catch(z){}if(pts.size>1){moved=true;gap=two();}});
c.addEventListener('pointermove',e=>{const p=pts.get(e.pointerId);if(!p)return;const [x,y]=at(e),dx=x-p.x,dy=y-p.y;if(pts.size===1){if(!moved&&Math.hypot(x-p.x0,y-p.y0)<(e.pointerType==='mouse'?5:9))return;moved=true;p.x=x;p.y=y;M.x-=dx/M.z;M.y-=dy/M.z;place();return;}
p.x=x;p.y=y;const q=two();M.x-=(q[1]-gap[1])/M.z;M.y-=(q[2]-gap[2])/M.z;treeZoom(q[0]/gap[0],q[1],q[2]);gap=q;});
const end=(e,tap)=>{if(!pts.delete(e.pointerId))return;if(pts.size>1)gap=two();if(!tap||moved||pts.size)return;const hit=document.elementFromPoint(e.clientX,e.clientY),n=hit?.closest('[data-t]'),h=hit?.closest('[data-tier]');if(h)nameTier(+h.dataset.tier);else if(n&&at(e)[1]>=HEAD)choose(n.dataset.t);else closePop();}; // projects that moved behind the header are out of reach
c.addEventListener('pointerup',e=>end(e,true));c.addEventListener('pointercancel',e=>end(e,false));
c.addEventListener('click',e=>{if(e.detail)return;const n=e.target.closest('[data-t]'),h=e.target.closest('[data-tier]');if(n)choose(n.dataset.t,true);else if(h)nameTier(+h.dataset.tier);}); // the keyboard
c.addEventListener('scroll',()=>{c.scrollTop=c.scrollLeft=0;}); // focus must not shift the box itself
c.addEventListener('wheel',e=>{e.preventDefault();treeZoom(Math.exp(-clamp(e.deltaY*(e.deltaMode?16:1),-120,120)*.002),...at(e));},{passive:false});
for(const box of ['techinfo','benchbox'])$(box).addEventListener('click',e=>{if(e.target.closest('[data-pop]')){closePop();return;}const n=e.target.closest('[data-t]');if(n)choose(n.dataset.t,true);});
$('treein').onclick=()=>treeZoom(1.3);$('treeout').onclick=()=>treeZoom(1/1.3);$('treeall').onclick=()=>{treeZoom(.01);};}
