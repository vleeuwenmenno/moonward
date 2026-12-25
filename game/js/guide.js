// js/guide.js - Little Moon Farm: missions, lessons and the on-screen hints
import { gm } from './state.js';
import { $, clamp, mini, setHTML } from './core.js';
import { CROPS, CYCLE, DAY, FURNI, GATE, ITEMN, KEYS, MACH, ORES, RECIPES, RGRP, TECH, airMax, beds, costOf, daylight, have, ic, known, lvl, openTech, recIcon, recipeName, seedCost, up } from './data.js';
import { sfx } from './audio.js';
import {LAB, MELT, O2GEN, PADR, PLOT, PRINT, STORE, owned, landerHere} from './world.js';
import { P, homeXY, nodeLeft, piped, pod } from './sim.js';
import { R, skyH } from './render.js';
import { anyPanel, got, isOn, phone, podWhy } from './ui.js';


export const how=t=>t.replace(/\{([^|{}]*)\|([^{}]*)\}/g,(m,a,b)=>gm.touchy?b:a);

export const ironV=()=>have('iron')+have('ironbar')+Math.max(0,(gm.S.out.ironbar||0)),siV=()=>have('silicon')+have('wafer')+Math.max(0,(gm.S.out.wafer||0));
const DOOR={x:100,y:136,w:16,h:20},hub=()=>pod()||(owned('store')?STORE:DOOR),maker=()=>pod()||(up('printer')?PRINT:DOOR),solarOn=()=>gm.S.objs.some(o=>o.k==='solar'&&gm.LINK.has('g'+o.id));

export const nearest=k=>{let b=null,d=1e9;gm.NODES.forEach((n,i)=>{if(n.k!==k||n.dead||nodeLeft(i)<1)return;const e=Math.hypot(n.x-P.x,n.y-P.y);if(e<d){d=e;b=n;}});return b;};

// what to press next for an item: take it, collect it, print it or place it
export function uiFor(k,id=k){if(gm.S.bag[k])return isOn('build')?k==='cable'?'[data-wire]':k==='pipe'?'[data-pipe]':`[data-place="${k}"]`:'#bbuild';
if(gm.S.out[k])return isOn('craft')?'#ctop [data-box="out"]':isOn('pod')?'[data-x="pod:craft"]':null;
if(gm.S.mat[k]>0)return isOn('store')?`[data-cell="stock,${k},0"]`:isOn('pod')?'[data-x="pod:store"]':null;
return isOn('craft')?gm.selR===id?`[data-craft="${id}"]`:`[data-x="pick:${id}"]`:isOn('pod')?'[data-x="pod:craft"]':null;}

export const whereFor=k=>gm.S.bag[k]?null:gm.S.out[k]?maker():gm.S.mat[k]>0?hub():maker(),firstOf=l=>l.find(k=>!owned(FURNI[k]))||l[0];

export const TAKE='{Shift-click it, or drag it to your backpack|Drag it to your backpack}',PLACE='Then press Build, pick it, drag it into place and press ✓.';

export const MI=[
['Landing','Step outside','{Click|Tap} anywhere to open the hatch.',()=>gm.S.stepped],
['Landing','Walk around','{Click|Tap} the ground to walk there.',()=>gm.S.did.walk],
['Landing','Look around','Drag the ground to look around, and {scroll|pinch} to zoom. Walking brings the view back to you.',()=>gm.S.did.pan&&gm.S.did.zoom],
['Landing','Open the cargo hold','{Click|Tap} the rocket. Your astronaut walks over and climbs in.',()=>gm.S.did.ship||gm.S.bag.shelter||pod(),()=>DOOR],
['Landing','Take the shelter','Find the shelter in the hold. '+TAKE+'.',()=>gm.S.bag.shelter||pod()||gm.S.rooms.length,()=>DOOR,()=>uiFor('shelter')],
['Landing','Place the shelter','Close the window, press Build and pick the shelter. Drag it to open ground and press ✓.',()=>pod()||gm.S.rooms.length,null,()=>uiFor('shelter')],
['Landing','Climb in','{Click|Tap} the shelter to climb in, then press Open menu. Inside you get air, storage, a printer and a furnace.',()=>gm.S.did.pod||!pod(),()=>pod()],
['Power','Mine iron and silicon','{Click|Tap} the rusty red rocks to the east for 3 iron ore, and the purple crystals to the south for 3 silicon. Your suit air refills inside the shelter.',()=>ironV()>=3&&siV()>=3||solarOn()||gm.S.bag.solar||gm.S.mat.solar,()=>nearest((ironV()<3?'iron':'silicon'))],
['Power','Smelt them','Climb into the shelter, press Open menu and pick Furnace. Smelt 3 iron ore and 3 silicon, then send the plates and wafers to base storage.',()=>have('ironbar')>=3&&have('wafer')>=3||gm.S.bag.solar||gm.S.mat.solar||solarOn(),()=>pod(),()=>isOn('pod')?'[data-x="pod:furnace"]':isOn('machine')?gm.S.fout.ironbar||gm.S.fout.wafer?'[data-tostore]':'[data-x="feed"]':null],
['Power','Print a solar panel and cable','Open 3D printer in the shelter. Print Cable (1 iron plate) and a Solar panel (2 iron plates, 3 wafers), then send both to your backpack.',()=>gm.S.bag.solar||gm.S.mat.solar||solarOn(),()=>pod(),()=>uiFor('solar')],
['Power','Place the panel','Press Build, pick the solar panel and put it near the shelter, then press ✓.',()=>gm.S.objs.some(o=>o.k==='solar'),null,()=>uiFor('solar')],
['Power','Connect it','Press Build, then Cable. {Click|Tap} the panel, then {click|tap} the shelter.',solarOn,()=>gm.wire&&gm.wire.a?pod():gm.S.objs.find(o=>o.k==='solar'),()=>gm.wire?null:uiFor('cable')],
['Power','Store power for the night','Panels make nothing at night. Print a battery in the shelter (2 iron plates, 3 copper ingots; copper ore lies further out) and connect it with a cable too.',()=>gm.S.objs.some(o=>o.k==='bat'&&gm.LINK.has('g'+o.id)),()=>gm.S.objs.some(o=>o.k==='bat')?null:whereFor('bat'),()=>gm.wire?null:uiFor(gm.S.objs.some(o=>o.k==='bat')?'cable':'bat')],
['Power','Read the power display','{Click the power display at the top|Tap the power display at the top. If a small card opens, press Power overview}. It shows what makes power, what uses it and how long it lasts.',()=>gm.S.did.power,null,()=>!phone()?'[data-power]':gm.gz==='power'?'#gcard [data-power]':'[data-gz="power"]'],
['Materials','Mine iron','{Click|Tap} the rusty red rocks to the east until you have 5 iron ore. Watch your suit air, and climb into the shelter to refill it.',()=>have('iron')>=5||have('ironbar')>=5||gm.S.rooms.length||got('room'),()=>nearest('iron')],
['Materials','Mine silicon','Now 2 silicon, from the purple crystals to the south.',()=>have('silicon')>=2||have('wafer')>=2||gm.S.rooms.length||got('room'),()=>nearest('silicon')],
['Materials','Smelt it','Climb into the shelter, press Open menu and pick Furnace. Press Add all, one kind at a time. When it is done, press To base storage. You need 5 iron plates and 2 wafers.',()=>(have('ironbar')>=5&&have('wafer')>=2)||gm.S.rooms.length||got('room')||gm.S.mat.room,()=>pod(),()=>isOn('pod')?'[data-x="pod:furnace"]':isOn('machine')?gm.S.fout.ironbar||gm.S.fout.wafer?'[data-tostore]':'[data-x="feed"]':null],
['Materials','Print a base room','Open 3D printer in the shelter, pick Base room and press Print. It uses what is in storage. Then send it to your backpack.',()=>gm.S.bag.room||gm.S.rooms.length,()=>pod(),()=>uiFor('room')],
['First base','Place your first room','Press Build and pick the room. It can go on any open ground. Your real base starts here.',()=>gm.S.rooms.length,null,()=>uiFor('room')],
['First base','Add an airlock','Print an airlock, then place it on an outer wall. It keeps the air in when you walk through.',()=>!gm.S.lockOff,()=>whereFor('door'),()=>uiFor('door')],
['First base','Tank and oxygen','Print a water tank and an oxygen generator. Walk into your base and place both.',()=>owned('wtank')&&owned('o2gen'),()=>whereFor(firstOf(['wtank','o2gen'])),()=>uiFor(firstOf(['wtank','o2gen']))],
['First base','Lay a pipe','Oxygen is made from water. Take the pipes from storage, press Build, then Pipe. {Click|Tap} the water tank, then the oxygen generator.',()=>piped('wtank','o2gen'),()=>gm.S.bag.pipe?null:hub(),()=>gm.wire?null:uiFor('pipe')],
['First base','Fill the base with air','The oxygen generator is at work. Wait until the base has at least 0.5 bar.',()=>gm.S.air>=.5,()=>O2GEN],
['First base','Set up the ice melter','Print an ice melter, place it inside and pipe it to the water tank.',()=>piped('melt','wtank'),()=>owned('melt')?null:whereFor('melt'),()=>gm.wire?null:uiFor(owned('melt')?'pipe':'melt')],
['First base','Melt some ice','Mine a few blue ice patches outside. Then {click|tap} the melter and press Add all ice.',()=>gm.S.st.melt>0,()=>gm.S.bag.ice?MELT:nearest('ice'),()=>isOn('melter')?'[data-x="iceall"]':null],
['Farming','Plant lettuce','Print a garden bed (2 iron plates), place it inside your base, then {click|tap} the bed to plant.',()=>gm.S.st.plant>0,()=>owned('p0')?PLOT(0):whereFor('bed'),()=>owned('p0')?null:uiFor('bed','beds')],
['Farming','Water it','Beds with a droplet are thirsty. {Click|Tap} one to water it.',()=>gm.S.st.water>0,()=>PLOT(0)],
['Farming','Harvest','{Click|Tap} the lettuce when it sparkles.',()=>gm.S.st.harvest>0,()=>PLOT(0)],
['Moving out','Make the base stand alone','Your base needs its own 3D printer (in storage), a furnace and a storage terminal (print both).',()=>!pod()||!podWhy(),()=>whereFor(firstOf(['printer','furnace','store'])),()=>uiFor(firstOf(['printer','furnace','store']))],
['Moving out','Recycle the shelter','{Click|Tap} the shelter and press Recycle. You get useful parts back.',()=>!pod(),()=>pod(),()=>isOn('pod')?'[data-x="pod:recycle"]':null],
['Moving out','Reconnect your panels','The shelter took its cables along. Press Build, then Cable, and connect a panel to the base itself.',solarOn,()=>gm.S.objs.find(o=>o.k==='solar'),()=>gm.wire?null:uiFor('cable')],
['Moving out','Recycle the lander','The first rocket has done its job. {Right-click|Press and hold} it and press Recycle. You get its parts back, and can build a landing pad to call a rocket of your own.',()=>!landerHere(),()=>null,null],
['Research','Build a research station','Print it and place it inside.',()=>up('lab')>0,()=>whereFor('lab'),()=>uiFor('lab')],
['Research','Start your first project','Print field packs (1 iron plate and 1 lettuce each) and send them to storage. Then {click|tap} the research station and pick a project.',()=>gm.S.res||Object.keys(gm.S.tech).length,()=>have('sci1')>0?LAB:maker(),()=>have('sci1')>0?null:uiFor('sci1')],
['Trade','Build a landing pad','Research Landing pad (Logistics, 8 field packs), print it (6 iron plates, 2 copper ingots) and send it to your backpack. With the lander gone, press Build and pick Landing pad: it is built east of the old site and calls a rocket that lands about 12 seconds later.',()=>up('pad')>0,()=>gm.S.tech.pad?whereFor('pad'):LAB,()=>gm.S.tech.pad?uiFor('pad'):null],
['Trade','Ship a harvest','{Click|Tap} the pad to load crops, then press the red button beside it. You are paid when the rocket lands.',()=>gm.S.st.sold>0,()=>PADR],
['Trade','Open the shop','Print a shop terminal and place it inside. {Click|Tap} it to order from Earth.',()=>owned('term'),()=>whereFor('term'),()=>uiFor('term')]];

// id, group, icon, title, text, what brings it up (items, or a test); quiet ones wait in the handbook, as a mission teaches them
export const LES=[
['walk','Basics','boots','Getting around','{Click|Tap} the ground to walk and {click|tap} things to use them. Jobs queue up. Drag the ground to look around, {scroll|pinch} to zoom. {Press Esc|Tap the ground} to stop.',()=>gm.S.stepped,1],
['factory','Machines','factory','Production lines','Research Production lines, then print extra furnaces, grinders, presses, centrifuges or 3D printers. Place them indoors with Build. Each has its own local {input and output|material and output boxes}; transfer manually or {right-click/Shift-click|tap and then tap a slot}. Printers need their recipe chosen and materials loaded locally. Pick up only after emptying.',()=>!!gm.S.tech.factory||gm.S.bag.xfurnace>0||gm.S.bag.xprinter>0],
['items','Basics','bag','Carrying things','{Drag items between slots, shift-click to send a stack, right-click to take half|Drag items between slots, or tap one and then a slot}. Stacks hold 8 in your backpack. Storage has no limit.',()=>gm.S.did.ship,1],
['build','Basics','hammer','Placing and moving','Press Build to place what you carry. {Right-click|Press and hold} something to move it, pick it up or switch it.',()=>pod(),1],
['gauges','Basics','power','The icons at the top','Each icon has a bar that shows its level. {Click|Tap} one to see the details, and {click|tap} anywhere else to close it. When something runs low, its icon turns red and shows the number.',()=>phone()&&gm.S.stepped&&gm.S.did.walk],
['windows','Basics','move','Moving windows','Drag a window by its title to move it out of the way. {Double-click|Double-tap} the title to put it back in the middle.',()=>gm.S.did.craft||gm.S.did.machine],
['stats','Basics','bulb','Check how things are doing','{Right-click|Press and hold} anything you have built. Above the buttons you see its numbers: what a panel makes, how full a battery or water tank is, how far a crop has grown.',()=>gm.S.objs.some(o=>o.k==='solar')],
['suit','Basics','o2','Suit air','Your suit holds 90 seconds of air. It refills in the rocket, the shelter or a base with air. If it runs out you lose some coins and most of what you carry.',()=>gm.S.stepped&&gm.oxy<airMax()*.6],
['map','Basics','map','The map','{Press N or the Map button|Tap Map} to see where you have been. {Click|Tap} the map to walk there. Rarer ore lies further out.',()=>gm.S.stepped&&Math.hypot(P.x-homeXY()[0],P.y-homeXY()[1])>260],
['shelter','Basics','shelter','The shelter','Air, storage, a printer and a furnace in one, with a 3 kW reactor. Climb in and press Open menu to use them, or just sit and refill your suit. It cannot grow. Once your base stands on its own, recycle it for parts.',['shelter'],1],
['power','Power','solar','Making power','A solar panel makes 6 kW in full sun and nothing at night. It only counts when cables link it to your shelter or base.',['solar'],1],
['cable','Power','cable','Cables and poles','Press Build, then Cable, and {click|tap} two things to link them. One cable reaches about two rooms. A cable pole takes it further.',['cable','pole']],
['bat','Power','bat','Batteries','A battery keeps 60 kWh for the night, a large one 200. It needs a cable. The last 3 kWh are saved for air and the airlock.',['bat','bat2']],
['clock','Basics','bulb','The clock','{The strip at the top|On a phone, tap the sun or moon at the top. The strip} is one full day: the light half is day, the dark half is night. The sun or moon shows where you are now, and the timer counts down to nightfall or sunrise. Use the time left to fill your batteries.',()=>gm.S.stepped&&gm.S.t%CYCLE>DAY-120&&gm.S.t%CYCLE<DAY],
['night','Power','bulb','Night','Day and night last 6 minutes each. At night panels stop, and plants need their lamps. A fuller battery gets you through.',()=>gm.S.stepped&&daylight()<.5],
['low','Power','power','Out of power','The machines and lights have stopped to save power for air. Add panels or batteries, or switch things off: {right-click|press and hold} them.',()=>gm.S.stepped&&gm.lampsOff],
['dust','Power','brush','Dusty panels','Dust slowly covers panels and costs power. {Click|Tap} a panel to brush it. Panel brushes keep them clean for good: print and install them.',()=>gm.S.tech.brush||gm.S.objs.some(o=>o.k==='solar'&&o.dust>.3),0,['brush']],
['bigsun','Power','solar2','Large solar panel','Makes 15 kW, two and a half times a normal panel. It needs more room and a cable like any other.',['solar2']],
['bike','Power','bike','Exercise bike','{Click|Tap} the bike to pedal. It makes 12 kW for as long as you keep going, which helps when the battery is empty.',['bike']],
['rtg','Power','rtg','RTGs','An RTG makes power day and night, without sun: 12 kW, or 30 kW for the large one. It is built with fuel pellets and needs a cable.',['rtg','rtg2']],
['mine','Materials','iron','Mining','{Click|Tap} a rock to mine it until it is empty. When a whole patch is gone, a meteor brings a new one there after a few minutes.',()=>have('iron')||have('silicon'),1],
['furnace','Materials','furnace','Furnace','Smelts iron into plates, copper into ingots, silicon into wafers and sand into glass. 8 seconds each, 3 kW. Put in one kind at a time.',['furnace'],1],
['print','Materials','printer','3D printer','It prints from what is in storage, not from your backpack. Prints wait inside until you send them to your backpack or storage. Pick how many with − and +; a batch is paid up front and printed one after another.',['printer','room'],1],
['grinder','Materials','grinder','Grinder','Grinds quartz into sand for glass, and titanium and uranium into powder. {Click|Tap} it, add ore, then collect the powder.',['grinder']],
['press','Materials','press','Press','Presses titanium powder into alloy, and enriched uranium into fuel pellets. 10 seconds each, 4 kW.',['press']],
['cent','Materials','centrifuge','Centrifuge','Turns 2 uranium powder into 1 enriched uranium. Then press that into a fuel pellet. It uses 6 kW, so check your power.',['centrifuge']],
['clearSite','Materials','iron','Clear a building site','{Right-click|Press and hold} a deposit, choose Clear permanently and confirm. Leave backpack space for the remaining ore. Only that node stops returning. Normal mining still allows regrowth.',()=>gm.S.rooms.length>0||!!gm.S.cleared],
['chests','Storage','chest','Physical storage','Print a small chest for 2 iron plates and place it indoors with Build. {Click|Tap} to walk over and open it. Name it at the top. {Drag or Shift-click|Drag or tap an item and then a slot} to transfer. Empty it before pickup. Printers cannot pull from chests.',()=>gm.S.rooms.length>0||got('chest')],
['chestSizes','Storage','locker','Larger containers','{Click|Tap} the lab and research the Logistics branch for 16, 32 and 64 slots. Print each container separately. {Right-click|Press and hold} a placed container to see its fill level or move it.',()=>gm.S.tech.locker||gm.S.tech.vault||gm.S.tech.silo],
['meteor','Materials','quartz','Meteors','A meteor is bringing a fresh ore patch. It is harmless. Mark the spot and come back to mine it.',()=>gm.S.stepped&&gm.rocks.length>0],
['rooms','Base','room','Rooms','Rooms snap onto each other. Every room uses a little power and takes longer to fill with air. To pick one up, empty it first.',()=>gm.S.rooms.length>0,0,['room']],
['lock','Base','door','Airlock','You pass through it to get in and out. Each trip takes a moment and some power. The dials show the pressure on both sides. A quick airlock from the shop halves the time.',['door','lock']],
['air','Base','o2gen','Air and pressure','The oxygen generator turns water into air. {Click|Tap} it to set the pressure: higher grows crops faster, but the airlock takes longer. Under 0.5 bar you cannot breathe.',['o2gen']],
['pipe','Base','pipe','Pipes','Pipes carry water. Press Build, then Pipe, and {click|tap} two things. One of them must be the water tank. The melter and oxygen generator each need one.',['pipe']],
['water','Base','melt','Water','Mine ice, put it in the melter and it fills the tank. Air, plants and the melter all share that water. The shop sells a bigger tank.',['melt','wtank','tank']],
['store','Base','store','Storage terminal','All storage is shared: the rocket, the shelter and every terminal open the same one. It has a search box and filters.',['store']],
['cot','Base','cot','Bed','If you run out of air, this is where you wake up once the shelter is gone.',['cot']],
['window','Base','window','Windows','Goes on any outer wall. It lets daylight in, so the room is a bit brighter by day even without power.',['window']],
['beacon','Base','beacon','Beacons','A beacon shows the way home on screen when you are outside. Put it indoors, on a wall, or outside with a cable.',['beacon','wbeacon']],
['screens','Base','wterm','Wall screens','The shop and storage as screens for any outer wall. They save floor space and work just like the terminals.',['wterm','wstore','screens']],
['hangar','Base','hangar','Hangar','Snaps on like a room. With one, the rover drives faster and carries twice as much.',['hangar']],
['nice','Base','cat','Cozy things','They do nothing useful, and that is fine. Place them inside. {Click|Tap} the cat to pet it.',['cat','lights','rug']],
['crops','Farming','lettuce','Growing crops','{Click|Tap} a bed to plant the seed chosen in the bar, water it when the droplet shows, and harvest when it sparkles. {Drag|Swipe} over beds to do several.',['bed','beds'],1],
['wither','Farming','water','Withering','A plant is in trouble. It needs air, water and light. {Point at|Look at} the sign above it to see what is missing. Withered plants are lost.',()=>gm.S.plots.slice(0,beds()).some(p=>p.c&&p.w)],
['seeds','Farming','potato','New crops','You can grow a new crop. Pick its seed in the bar at the bottom, then plant. Seeds cost coins, and the harvest is worth more.',['potato','strawberry']],
['drip','Farming','drip','Drip irrigation','Print it and install it from Build. It waters every bed from the tank, so keep the ice coming. {Right-click|Press and hold} a bed to switch it off there.',['drip']],
['green','Farming','green','Greenhouse','Snaps on like a room. Beds inside it grow 50% faster by day.',['green']],
['rover','Farming','rover','Rover','It harvests ripe crops and drives them to the landing pad. {Right-click|Press and hold} it to switch it off. The seed arm lets it replant too.',['rover','seeder']],
['research','Research','lab','Research','Print science packs, then pick a project at the station. Better packs need better crops and materials. Research needs power.',['lab']],
['packs','Research','sci1','Science packs','Packs are used from your backpack and storage. Each tier needs the tier before it too: field, tech, advanced, then deep space.',['sci1','sci2','sci3','sci4']],
['rocket','Trade','rocket','Your own rocket','The lander brought you here and has no fuel left. {Right-click|Press and hold} the lander and recycle it for parts. Then a landing pad calls a real rocket that lands on it and can trade with Earth.',()=>landerHere()===false],
['pad','Trade','pad','Landing pad','Press Build and pick Landing pad: it is built at once on the site east of the lander. With the lander recycled it calls a rocket that lands about 12 seconds later. Then {click|tap} the pad to load your crops, and press the red button beside it to launch. The rocket returns in about 17 seconds with your coins or your order.',['pad']],
['shop','Trade','term','Shop','Order at the terminal while the rocket is on the pad. Orders come back with it. Gear lands in a crate beside the pad.',['term']],
['gear','Trade','pack','Gear','Gear only works when you wear it. Open your backpack and drag it to its upgrade slot.',['pack','boots','airtank','ipick']],
['rig','Automation','miner','Ice mining rig','Place it on an ice patch and give it a cable. It uses 3 kW while digging and waits when the ice is gone. It drops ice on a belt that touches it.',['miner']],
['belt','Automation','belt','Belts','Press Build, then Belt, and drag a line from the rig to an outer wall of your base. The ice goes to the melter. {Press R|Press Turn} to turn a piece. Lines can join, not cross.',['belt','miner']],
['hopper','Automation','cargo','Cargo airlock','Install it from Build. The hopper beside the airlock opens from both sides, so you can pass items through the wall. The bigger hopper doubles its slots.',['cargo','hop2']]];

export const lesWhen=l=>typeof l[5]==='function'?l[5]():l[5].some(got);

export function lessonNow(){for(const l of LES)if(!gm.S.les[l[0]]&&lesWhen(l)){if(l[6])gm.S.les[l[0]]=1;else return l;}return null;}

export function guide(){const el=$('guide');if(!gm.started||!gm.S.landed){el.className='';hint(null);return;}
let up1=0;while(gm.S.mi<MI.length&&MI[gm.S.mi][3]()){gm.S.mi++;up1=1;}if(up1)sfx('tink');
const l=gm.S.stepped&&!gm.arr&&!gm.wire&&!gm.lay?lessonNow():null,m=MI[gm.S.mi],open=anyPanel(),key=l?l[0]:'m'+gm.S.mi,small=phone()&&!open,line=small&&gm.S.mi>0&&gm.gopen!==key,less=small&&gm.S.mi>0?`<button class="gmin" data-x="gopen:${key}" aria-label="Make this card smaller" title="Make smaller">−</button>`:'';
if(!l&&(gm.S.gh||!m)){el.className='';hint(null);return;}
el.className='on'+(open?' slim':'')+(l?' les':'')+(line?' line':'');if(!open)el.style.top=$('top').offsetHeight+(small?0:16)+'px';else el.style.top='auto';el.style.bottom=open?($('dock').offsetHeight+18)+'px':'';
const step=m?`${m[0]} ${MI.slice(0,gm.S.mi+1).filter(x=>x[0]===m[0]).length}/${MI.filter(x=>x[0]===m[0]).length}`:'';
if(line)setHTML(el,`<button class="gline" data-x="gopen:${key}" aria-expanded="false">${l?ic(l[2]):''}<b>${l?l[3]:m[1]}</b><em>${l?'New':step}</em><i>▾</i></button>`);
else if(l)setHTML(el,`<div class="ghead">${ic(l[2])}<b>${l[3]}</b><em>New</em>${less}</div><p>${how(l[4])}</p><div class="gact"><button class="yes" data-x="gotit:${l[0]}">Got it</button></div>`);
else setHTML(el,`<div class="ghead"><b>${m[1]}</b><em>${step}</em>${less}</div><p>${how(m[2])}</p>${open?'':`<div class="wide">${mini(gm.S.mi/MI.length,'#ffc46b')}</div><div class="gact"><button data-x="ghide:1">Hide</button><button data-x="gskip:1">Skip this</button></div>`}`);
{const h=m&&!gm.S.gh&&!gm.arr?m[5]&&m[5]():null;hint(h||(m&&!gm.S.gh&&!gm.arr&&!open&&P.in==='pod'&&m[4]&&m[4]()===pod()?'[data-x="pod:pod"]':null));}}

export function hint(q){const e=q?document.querySelector(q):null;if(gm.hintEl&&gm.hintEl!==e)gm.hintEl.classList.remove('hint');gm.hintEl=e;if(e)e.classList.add('hint');}

// a bouncing arrow over the thing to go to, or at the screen edge pointing its way
export function guideArrow(){const m=MI[gm.S.mi];if(!gm.started||!gm.S.stepped||gm.S.gh||gm.arr||gm.lay||!m||!m[4]||anyPanel())return;const r=m[4]();if(!r||(P.in==='pod'&&r===pod()))return;
const x=r.x+r.w/2-gm.camX,y=r.y-gm.camY,top=skyH()+4,bob=Math.round(Math.abs(Math.sin(gm.clock*4))*4),X=clamp(x,14,gm.VW-14),Y=clamp(y,Math.min(top+14,gm.VH-60),gm.VH-44);
const row=(i,w,c,d)=>{if(d===1)R(X-w/2,Y-14+i-bob,w,1,c);else if(d===3)R(X-w/2,Y+14-i+bob,w,1,c);else if(d===0)R(X-14+i-bob,Y-w/2,1,w,c);else R(X+14-i+bob,Y-w/2,1,w,c);};
const d=X!==x?(x>X?0:2):Y!==y?(y>Y?1:3):1;for(let i=-1;i<9;i++)row(i,i<4?7:Math.max(1,15-(i-3)*2+2),'#2d2a3d',d);for(let i=0;i<8;i++)row(i,i<4?5:Math.max(1,13-(i-3)*2),'#ffe08a',d);}

// ---------- the handbook: searchable pages with guides, recipes, research, materials and crops ----------
const escH=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const hStrip=h=>String(h).replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim();
const SEC={guide:'Step-by-step guides',rec:'Recipes',tech:'Research projects',mat:'Where things come from',crop:'Crops',mis:'Missions'};
const hOrder=()=>[SEC.guide,...[...new Set(LES.map(l=>l[1]))],SEC.rec,SEC.tech,SEC.mat,SEC.crop,SEC.mis];
const TIC=i=>ic(i==='beds'?'bed':i==='brush'?'gear':i==='screens'?'wstore':i);
const hCost=c=>`<div class="cost">${Object.keys(c).map(k=>`<span>${ic(k)}${c[k]} ${ITEMN[k]}</span>`).join('')}</div>`;
const hNeed=id=>known(id)?'':recipeName(GATE[id]||id);
const hPage=(e,open,tag)=>`<details class="hp"${open?' open':''}><summary>${e.ic?e.ic+' ':''}${e.t}${e.sub?` <em>${e.sub}</em>`:''}${tag?` <small class="hsec">${tag}</small>`:''}</summary>${e.h}</details>`;

// step-by-step pages; {computer|touch} wording goes through how()
const GD=[
{t:'Landing pad after the lander is recycled',k:'landing pad rocket trade recycle lander order launch sell crops coins step by step',s:[
'Recycle the first rocket. {Right-click|Press and hold} the lander and press Recycle. It asks for a base with an airlock and at least 0.5 bar of air, an empty cargo hold, and you standing outside the rocket. You get back 6 iron plates, 2 wafers, 2 copper ingots and 2 titanium alloy, plus its cables.',
'Have a research station. If you do not have one yet: print it at the 3D printer (4 iron plates, 2 wafers), send it to your backpack, place it inside the base and {click|tap} it to open Research. Research needs power.',
'Research Landing pad. It is in the Logistics branch, needs no earlier research, and costs 8 field packs (1 point, 32 s of study). A field pack is 1 iron plate and 1 lettuce; print them at the 3D printer. Packs are taken from your backpack and base storage, so they can stay in storage.',
'Print the Landing pad. It costs 6 iron plates and 2 copper ingots from base storage. Copper ore lies a bit further out than the iron and the silicon; smelt 2 copper ore into ingots in the furnace (8 s each).',
'Send the pad to your backpack. Drag it from Finished prints at the 3D printer, or {shift-click it|tap it}.',
'Build it. Press Build and pick Landing pad. There is nothing to drag or position: it is set up straight away on the landing site to the east, where the old rocket stood. With the lander already recycled, a rocket is called at once ("A rocket is on its way!") and lands there about 12 seconds later. If the lander is still standing when you install the pad, recycle it afterwards; the rocket then comes 10 seconds later.',
'Load crops. {Click|Tap} the landing pad to load every crop in your backpack and open the launch console. {Click|Tap} the rocket itself to climb in and see its hold. The console also shows the value of the load.',
'Launch. Press the red LAUNCH button in the console, or the small red button beside the pad. The rocket lifts off and is back about 17 seconds later with your coins, which are paid when it lands.',
'Shop orders. The shop terminal also needs the Landing pad research. Print it (2 iron plates, 2 wafers), place it inside the base and {click|tap} it. Orders also launch the rocket, so they can only be placed while it is on the pad. Orders and gear come back with it; gear is left in a crate beside the pad, which you {click|tap} to unpack.']},
{t:'Trading with your own rocket',k:'rocket trade launch sell crops coins shop order crate load hold',s:[
'Build a landing pad after recycling the lander (see the page above).',
'{Click|Tap} the pad to load every crop in your backpack and open the launch console. In the console you can drag crops into the hold yourself, or press Load all.',
'Press the red LAUNCH button, or the small red button beside the pad. The trip takes about 17 seconds and you are paid when the rocket lands.',
'You can order at the shop terminal while the rocket is on the pad. Ordering sends it off; the order comes back with it, and gear is left in a crate beside the pad.']}];

const OREW={iron:'Rusty red rocks, east of the landing site.',silicon:'Purple crystals, south of the landing site.',copper:'Teal-green rocks, a bit further out than the iron and silicon.',quartz:'Pink crystals, scattered from closer in than the copper out to the far field.',titanium:'Pale silver rocks, far out.',uranium:'Bright green rocks, the furthest out.',ice:'Blue ice patches: a few sit close to the shelter, and more lie further out.'};
const OREUSE={ice:'Take it to the ice melter: 1 ice makes 2 water.',iron:'Smelt it in the furnace into iron plates.',silicon:'Smelt it in the furnace into silicon wafers.',copper:'Smelt it in the furnace into copper ingots.',quartz:'Grind it into quartz sand, then fire the sand in the furnace for glass.',titanium:'Grind it into titanium powder, then press the powder into titanium alloy.',uranium:'Grind it into uranium powder, enrich 2 at a time in the centrifuge, then press it into a fuel pellet.'};
const RF=()=>{const Fh=`Furnace, ${MACH.furnace.t} s, ${MACH.furnace.kw} kW`,Gh=`Grinder, ${MACH.grinder.t} s, ${MACH.grinder.kw} kW`,Ph=`Press, ${MACH.press.t} s, ${MACH.press.kw} kW`,Ch=`Centrifuge, ${MACH.centrifuge.t} s, ${MACH.centrifuge.kw} kW`;
return [
['ironbar',`1 iron ore → ${Fh} → 1 iron plate. Used in most things the 3D printer makes.`],
['copperbar',`1 copper ore → ${Fh} → 1 copper ingot.`],
['wafer',`1 silicon → ${Fh} → 1 silicon wafer.`],
['qsand',`1 quartz → ${Gh} → 1 quartz sand. Fire it in the furnace into glass.`],
['glass',`1 quartz → ${Gh} → 1 quartz sand → ${Fh} → 1 glass.`],
['tipow',`1 titanium → ${Gh} → 1 titanium powder. Press it into titanium alloy.`],
['talloy',`1 titanium → ${Gh} → 1 titanium powder → ${Ph} → 1 titanium alloy.`],
['upow',`1 uranium → ${Gh} → 1 uranium powder. The centrifuge takes 2 at a time.`],
['uenr',`2 uranium powder → ${Ch}, 2 powder into 1 → 1 enriched uranium. Press it into a fuel pellet.`],
['pellet',`2 uranium → 2 uranium powder (${Gh} each) → ${Ch}, 2 powder into 1 → 1 enriched uranium → ${Ph} → 1 fuel pellet. Fuel for RTGs.`]];}

function helpBook(){const S={},add=(sec,e)=>{(S[sec]??=[]).push(e);};
for(const g of GD)add(SEC.guide,{t:g.t,ic:ic('bulb'),h:`<ol class="hsteps">${g.s.map(x=>`<li>${how(x)}</li>`).join('')}</ol>`,q:'guide how to '+g.k});
for(const l of LES)add(l[1],{t:l[3],ic:ic(l[2]),h:`<p>${how(l[4])}</p>`,seen:!!gm.S.les[l[0]],q:'lesson '+l[0]});
for(const r of RECIPES){const [id,n,d,cs]=r,l=lvl(id),max=l>=cs.length,lk=hNeed(id),next=max?null:cs[l];
 const sub=max?'Done':lk?'Needs '+lk:Object.keys(next).every(k=>(gm.S.mat[k]||0)>=next[k])?'Ready':'Missing';
 const tiers=cs.length>1?`<p class="note">Built ${l} of ${cs.length}.</p>`+cs.map((c,i)=>`<div class="htier${i<l?' hdone':''}"><small>Tier ${i+1}${i<l?' ✓':''}${i===l?' · next':''}</small>${hCost(c)}</div>`).join(''):`<h4>Costs, from base storage</h4>${hCost(cs[0])}`;
 const grp=(RGRP.find(g=>g[1].includes(id))||['More'])[0];
 add(SEC.rec,{grp,t:n,ic:recIcon(id),sub,h:`<p>${d}</p>${tiers}${max?'<p class="note">You have this already.</p>':lk?`<p class="note">Research ${lk} first.</p>`:''}${id==='hop2'&&!up('cargo')?'<p class="note">Also needs the cargo airlock installed.</p>':''}`,q:'recipe print 3d printer '+id});}
for(const id in TECH){const [br,pt,st,needs,short,name]=TECH[id],c=costOf(id),time=Object.values(c).reduce((a,b)=>a+b,0)*4,done=!!gm.S.tech[id],open=done||openTech(id);
 add(SEC.tech,{grp:br,t:name,ic:TIC(id),sub:done?'Known':open?'Available':'Locked',h:`<p>${short}.</p><p>${br} branch · ${pt} point${pt===1?'':'s'} · ${time} s of study.</p><h4>Costs</h4>${hCost(c)}${needs.length?`<p>Needs first: ${needs.map(x=>TECH[x][5]).join(', ')}.</p>`:''}<p class="note">Pick it at the research station; research needs power. Packs are taken from your backpack and base storage.</p>`,q:'research study project '+id});}
for(const k of ['ice',...ORES])add(SEC.mat,{t:ITEMN[k],ic:ic(k),sub:'Ore, mined by hand',h:`<p>${OREW[k]}</p><p>${OREUSE[k]}</p><p class="note">When a whole patch is mined out, a meteor brings a new one there after a few minutes.</p>`,q:'ore mine mining where rock deposit '+k});
for(const [k,line] of RF())add(SEC.mat,{t:ITEMN[k],ic:ic(k),sub:'Made in a machine',h:`<p>${line}</p>`,q:'material refined make '+k});
for(const k of KEYS){const c=CROPS[k],lk=known(k)?'':recipeName(k);add(SEC.crop,{t:c.n,ic:ic(k),sub:lk?'Needs '+lk:'',h:`<p>Seed ${c.cost} coins${k==='lettuce'?' (free while you have fewer than 2)':''}, sells for ${c.sell} coins, and is ready in about ${c.time} s when it has water, light and air.</p><p>${k==='lettuce'?'Field packs need one.':k==='potato'?'Tech packs need one.':'Advanced and deep space packs need them.'}</p><p class="note">Pick the seed in the bar at the bottom, {click|tap} a bed to plant, water it when the droplet shows and harvest it when it sparkles.</p>`,q:'crop grow seed farm '+k});}
for(const c of [...new Set(MI.map(m=>m[0]))]){const st=MI.map((m,i)=>[m,i]).filter(([m])=>m[0]===c),dn=st.filter(([m,i])=>i<gm.S.mi).length;add(SEC.mis,{t:c,ic:'',sub:`${dn}/${st.length} done`,h:`<ol class="hsteps">${st.map(([m,i])=>`<li class="${i<gm.S.mi?'hdone':i===gm.S.mi?'hnow':''}">${how(m[2])}</li>`).join('')}</ol>`,q:'mission step task walkthrough '+c});}
return S;}

export function helpPanel(){const q=(($('helpq')||{}).value||'').trim(),words=q.toLowerCase().split(/\s+/).filter(Boolean),S=helpBook();
const seg=`<div class="seg"><button data-x="ghide:${gm.S.gh?0:1}" ${gm.S.mi>=MI.length?'disabled':''}>${gm.S.mi>=MI.length?'Missions done':gm.S.gh?'Show missions':'Hide missions'}</button></div>`;
let h=seg;
if(words.length){const hits=[];for(const sec of hOrder())for(const e of S[sec]||[]){const hay=(e.t+' '+(e.sub||'')+' '+sec+' '+(e.q||'')+' '+hStrip(e.h)).toLowerCase();if(words.every(w=>hay.includes(w)))hits.push([sec,e]);}
 h+=hits.length?`<p class="note" role="status">${hits.length} ${hits.length===1?'page':'pages'} for “${escH(q)}”</p>`+hits.map(([sec,e])=>hPage(e,true,sec)).join(''):`<p role="status">Nothing in the handbook matches “${escH(q)}”.</p><p class="note">Try a word like copper, landing pad, battery or research.</p>`;}
else{h+=`<h3>${SEC.guide}</h3>`+S[SEC.guide].map(e=>hPage(e)).join('');
 let left=0;for(const c of [...new Set(LES.map(l=>l[1]))]){const all=S[c]||[],seen=all.filter(e=>e.seen);left+=all.length-seen.length;if(seen.length)h+=`<h3>${c}</h3>`+seen.map(e=>hPage(e)).join('');}
 if(left)h+=`<p class="note">${left} more ${left===1?'page appears':'pages appear'} as you discover new things. The search box finds them already.</p>`;
 h+=`<h3>${SEC.rec}</h3>`+[...RGRP.map(g=>g[0]),'More'].map(g=>{const l=S[SEC.rec].filter(e=>e.grp===g);return l.length?`<h4>${g}</h4>`+l.map(e=>hPage(e)).join(''):'';}).join('');
 h+=`<h3>${SEC.tech}</h3>`+['Farming','Industry','Power','Logistics','Base'].map(g=>{const l=S[SEC.tech].filter(e=>e.grp===g);return l.length?`<h4>${g}</h4>`+l.map(e=>hPage(e)).join(''):'';}).join('');
 for(const sec of [SEC.mat,SEC.crop,SEC.mis])h+=`<h3>${sec}</h3>`+S[sec].map(e=>hPage(e)).join('');}
setHTML($('helpinfo'),h);}
