// js/guide.js - Little Moon Farm: missions, lessons and the on-screen hints
import { gm } from './state.js';
import { $, clamp, setHTML } from './core.js';
import { seedKey } from './seed-bar.js';
import { unreleased, wired, CROPS, CYCLE, DAY, FURNI, PACKS, GATE, gatesOf, ITEMN, KEYS, MACH, ORES, RECIPES, RGRP, TECH, airMax, beds, costOf, daylight, have, ic, known, lvl, openTech, recIcon, recipeName, seedCost, up } from './data.js';
import { spots } from './plots.js';
import { benchOK, needsAI, packTier, projectKW, kwhText, labRate, studySecs } from './bench.js';
import { sfx } from './audio.js';
import {findOre, LAB, MELT, O2GEN, PADR, PLOT, PRINT, owned, landerHere, tanks} from './world.js';
import { terrainAt } from './terrain.js';
import { baseFed, P, homeXY, leftOf, nodeLeft, piped, pod } from './sim.js';
import { R, skyH } from './render.js';
import { SEC_HOW, fact, pageLink, rawCost, topics, usedIn } from './handbook.js';
import { anyPanel, got, isOn, phone, podWhy } from './ui.js';


export const how=t=>t.replace(/\{([^|{}]*)\|([^{}]*)\}/g,(m,a,b)=>gm.touchy?b:a);

export const ironV=()=>have('iron')+have('ironbar')+Math.max(0,(gm.S.out.ironbar||0)),siV=()=>have('silicon')+have('wafer')+Math.max(0,(gm.S.out.wafer||0));
const DOOR={x:100,y:136,w:16,h:20},crateWith=k=>gm.S.salv.find(c=>c.items[k]>0),maker=()=>pod()||(up('printer')?PRINT:DOOR),solarOn=()=>gm.S.objs.some(o=>o.k==='solar'&&wired('g'+o.id));

// asked for on every frame, so the answer is kept for a moment
const NEARK={};
export const nearest=k=>{const c=NEARK[k];if(c&&c.S===gm.S&&Math.abs(gm.clock-c.t)<.5&&(!c.n||nodeLeft(c.n.id)>0))return c.n;const n=findOre(P.x,P.y,n=>n.k===k&&leftOf(n)>0);NEARK[k]={S:gm.S,t:gm.clock,n};return n;};

// like uiFor, but nothing to press while that cable or pipe is already in hand
const held=k=>gm.wire&&k===(gm.wire.pipe?'pipe':'cable')?null:uiFor(k);

// what to press next for an item: take it, collect it, print it or place it
export function uiFor(k,id=k){if(gm.S.bag[k])return isOn('build')?k==='cable'?'[data-wire]':k==='pipe'?'[data-pipe]':k==='dcable'?'[data-dwire]':`[data-place="${k}"]`:'#bbuild';
const cell=b=>`[data-box="${b}"] .it[aria-label^="${ITEMN[k]}"]`,sh=gm.S.sh,here=isOn('pod')||gm.st==='pod';
if(sh.out[k])return isOn('craft')&&here?cell('shout'):isOn('pod')?'[data-x="pod:craft"]':null;
if(sh.mat[k])return isOn('store')&&here?cell('sh'):isOn('pod')?'[data-x="pod:store"]':null;
if(gm.S.out[k])return isOn('craft')&&!here?cell('out'):null;
if(gm.S.mat[k]>0)return isOn('craft')&&!here?cell('stock'):null;
if(crateWith(k))return isOn('store')?cell('salv'):null;
if(gm.S.cargo[k]>0)return isOn('store')?cell('cargo'):null;
return isOn('craft')?gm.selR===id?`[data-craft="${id}"]`:`[data-x="pick:${id}"]`:isOn('pod')?'[data-x="pod:craft"]':null;}

// where to walk for an item: the place that holds it, or else a printer
export const whereFor=k=>gm.S.bag[k]?null:gm.S.sh.out[k]||gm.S.sh.mat[k]?pod():gm.S.out[k]?PRINT:gm.S.mat[k]>0?PRINT:crateWith(k)||(gm.S.cargo[k]>0?DOOR:maker()),firstOf=l=>l.find(k=>!owned(FURNI[k]))||l[0];

export const TAKE='{Shift-click it, or drag it to your backpack|Drag it to your backpack}',PLACE='Then press Build, pick it, drag it into place and press ✓.';

export const MI=[
['Landing','Step outside','{Click|Tap} anywhere to open the hatch.',()=>gm.S.stepped],
['Landing','Walk around','{Click|Tap} the ground to walk there.',()=>gm.S.did.walk],
['Landing','Look around','Drag the ground to look around, and {scroll|pinch} to zoom. Walking brings the view back to you.',()=>gm.S.did.pan&&gm.S.did.zoom],
['Landing','Open the cargo hold','{Click|Tap} the rocket. Your astronaut walks over and climbs in.',()=>gm.S.did.ship||gm.S.bag.shelter||pod(),()=>DOOR],
['Landing','Take the shelter','Find the shelter in the lander cargo. The 3D printer can stay there until your base needs it. '+TAKE+'.',()=>gm.S.bag.shelter||pod()||gm.S.rooms.length,()=>DOOR,()=>uiFor('shelter')],
['Landing','Place the shelter','Close the window, press Build and pick the shelter. Drag it to open ground and press ✓.',()=>pod()||gm.S.rooms.length,null,()=>uiFor('shelter')],
['Landing','Climb in','{Click|Tap} the shelter to climb in, then press Open menu. Inside you get air, storage, a printer and a furnace.',()=>gm.S.did.pod||!pod(),()=>pod()],
['Power','Mine iron and silicon','{Click|Tap} the rusty red rocks to the east for 3 iron ore, and the purple crystals to the south for 3 silicon. Your suit air refills inside the shelter.',()=>ironV()>=3&&siV()>=3||solarOn()||have('solar')>0,()=>nearest((ironV()<3?'iron':'silicon'))],
['Power','Smelt them','Climb into the shelter, press Open menu and pick Furnace. Smelt 3 iron ore and 3 silicon, then move the plates and wafers to the shelter storage.',()=>have('ironbar')>=3&&have('wafer')>=3||have('solar')>0||solarOn(),()=>pod(),()=>isOn('pod')?'[data-x="pod:furnace"]':isOn('machine')?gm.S.sh.fout.ironbar||gm.S.sh.fout.wafer?'[data-tostore]':'[data-x="feed"]':null],
['Power','Print a solar panel and cable','Open 3D printer in the shelter. Print Cable (1 iron plate) and a Solar panel (2 iron plates, 3 wafers), then send both to your backpack.',()=>have('solar')>0||solarOn(),()=>pod(),()=>uiFor('solar')],
['Power','Place the panel','Press Build, pick the solar panel and put it near the shelter, then press ✓.',()=>gm.S.objs.some(o=>o.k==='solar'),null,()=>uiFor('solar')],
['Power','Connect it','Press Build, then Cable. {Click|Tap} the panel, then {click|tap} the shelter.',solarOn,()=>gm.wire&&gm.wire.a?pod():gm.S.objs.find(o=>o.k==='solar'),()=>held('cable')],
['Power','Store power for the night','Panels make nothing at night. Print a battery in the shelter (2 iron plates, 3 copper ingots; copper ore lies further out) and connect it with a cable too.',()=>gm.S.objs.some(o=>o.k==='bat'&&wired('g'+o.id)),()=>gm.S.objs.some(o=>o.k==='bat')?null:whereFor('bat'),()=>held(gm.S.objs.some(o=>o.k==='bat')?'cable':'bat')],
['Power','Read the power display','{Click the power display at the top|Tap the power display at the top. If a small card opens, press Power overview}. It shows what makes power, what uses it and how long it lasts.',()=>gm.S.did.power,null,()=>!phone()?'[data-power]':gm.gz==='power'?'#gcard [data-power]':'[data-gz="power"]'],
['Materials','Mine iron','{Click|Tap} the rusty red rocks to the east until you have 5 iron ore. Watch your suit air, and climb into the shelter to refill it.',()=>have('iron')>=5||have('ironbar')>=5||gm.S.rooms.length||got('room'),()=>nearest('iron')],
['Materials','Mine silicon','Now 2 silicon, from the purple crystals to the south.',()=>have('silicon')>=2||have('wafer')>=2||gm.S.rooms.length||got('room'),()=>nearest('silicon')],
['Materials','Smelt it','Climb into the shelter, press Open menu and pick Furnace. Press Add all, one kind at a time. When it is done, move the results to the shelter storage. You need 5 iron plates and 2 wafers.',()=>(have('ironbar')>=5&&have('wafer')>=2)||gm.S.rooms.length||got('room')||have('room')>0,()=>pod(),()=>isOn('pod')?'[data-x="pod:furnace"]':isOn('machine')?gm.S.sh.fout.ironbar||gm.S.sh.fout.wafer?'[data-tostore]':'[data-x="feed"]':null],
['Materials','Print a base room','Open 3D printer in the shelter, pick Base room and press Print. It uses what is in the shelter storage. Then send it to your backpack.',()=>gm.S.bag.room||gm.S.rooms.length,()=>pod(),()=>uiFor('room')],
['First base','Place your first room','Press Build and pick the room. It can go on any open ground. Your real base starts here.',()=>gm.S.rooms.length,null,()=>uiFor('room')],
['First base','Give the base power','Your rooms have no power yet. Print a cable in the shelter, press Build, then Cable. {Click|Tap} the shelter, then {click|tap} your room. One cable reaches about two rooms; cable poles take it further.',()=>baseFed(),()=>gm.wire&&gm.wire.a?null:pod(),()=>held('cable')],
['First base','Add an airlock','Print an airlock, then place it on an outer wall. It keeps the air in when you walk through.',()=>!gm.S.lockOff,()=>whereFor('door'),()=>uiFor('door')],
['First base','Tank and oxygen','Print a water tank and an oxygen generator. Walk into your base and place both.',()=>tanks().length&&owned('o2gen'),()=>whereFor(firstOf(['wtank','o2gen'])),()=>uiFor(firstOf(['wtank','o2gen']))],
['First base','Lay a pipe','Oxygen is made from water. Print pipes (1 iron plate), send them to your backpack, press Build, then Pipe. {Click|Tap} the water tank, then the oxygen generator.',()=>piped('wtank','o2gen'),()=>whereFor('pipe'),()=>held('pipe')],
['First base','Fill the base with air','The oxygen generator is at work. Wait until the base has at least 0.5 bar.',()=>gm.S.air>=.5,()=>O2GEN],
['First base','Set up the ice melter','Print an ice melter, place it inside and pipe it to the water tank.',()=>piped('melt','wtank'),()=>owned('melt')?null:whereFor('melt'),()=>held(owned('melt')?'pipe':'melt')],
['First base','Melt some ice','Mine a few blue ice patches outside. Then {click|tap} the melter and press Add all ice.',()=>gm.S.st.melt>0,()=>gm.S.bag.ice?MELT:nearest('ice'),()=>isOn('melter')?'[data-x="iceall"]':null],
['Farming','Plant lettuce','Print a garden bed (2 iron plates), place it inside your base ({press R|press ↻} to turn it), then {click|tap} the bed to plant.',()=>gm.S.st.plant>0,()=>owned('p0')?PLOT(0):whereFor('bed'),()=>owned('p0')?null:uiFor('bed','beds')],
['Farming','Water it','Beds with a droplet are thirsty. {Click|Tap} one to water it.',()=>gm.S.st.water>0,()=>PLOT(0)],
['Farming','Harvest','{Click|Tap} the lettuce when it sparkles.',()=>gm.S.st.harvest>0,()=>PLOT(0)],
['Moving out','Make the base stand alone','Your base needs its own 3D printer (in the lander cargo, it takes 4 backpack slots) and a furnace (print it). Small chests give you more room. Then carry everything out of the shelter.',()=>!pod()||!podWhy(),()=>whereFor(firstOf(['printer','furnace'])),()=>uiFor(firstOf(['printer','furnace']))],
['Moving out','Recycle the shelter','{Click|Tap} the shelter and press Recycle. You get useful parts back, in a crate where it stood.',()=>!pod(),()=>pod(),()=>isOn('pod')?'[data-x="pod:recycle"]':null],
['Moving out','Reconnect your panels','The shelter took its cables along. Press Build, then Cable, and connect a panel to the base itself.',solarOn,()=>gm.S.objs.find(o=>o.k==='solar'),()=>held('cable')],
['Moving out','Recycle the lander','The first rocket has done its job. {Right-click|Press and hold} it and press Recycle. Its parts are left in a crate, and you can build a landing pad to call a rocket of your own.',()=>!landerHere(),()=>null,null],
['Research','Build a research station','Print it and place it inside.',()=>up('lab')>0,()=>whereFor('lab'),()=>uiFor('lab')],
['Research','Start your first project','Print field packs (1 iron plate and 1 lettuce each) and carry them in your backpack. Then {click|tap} the research station, pick a Tier 1 project in the tree and press Research. Garden beds is a good start: it takes 2 packs, and more beds mean more lettuce.',()=>gm.S.res||Object.keys(gm.S.tech).length,()=>gm.S.bag.sci1>0?LAB:whereFor('sci1'),()=>gm.S.bag.sci1>0?null:uiFor('sci1')],
['Trade','Build a landing pad','Research Landing pad (Logistics, 8 field packs), print it (6 iron plates, 2 copper ingots) and send it to your backpack. With the lander gone, drag Landing pad from Build to a free spot outside. It calls a rocket that lands about 12 seconds after you built it.',()=>up('pad')>0,()=>gm.S.tech.pad?whereFor('pad'):LAB,()=>gm.S.tech.pad?uiFor('pad'):null],
['Trade','Ship a harvest','{Click|Tap} the pad to load crops, then press the red button beside it. You are paid when the rocket lands.',()=>gm.S.st.sold>0,()=>PADR],
['Trade','Open the shop','Print a shop terminal and place it inside. {Click|Tap} it to order from Earth.',()=>owned('term'),()=>whereFor('term'),()=>uiFor('term')]];

// id, group, icon, title, text, what brings it up (items, or a test); quiet ones wait in the Field Guide, as a mission teaches them
export const LES=[
['walk','Basics','boots','Getting around','{Click|Tap} the ground to walk and {click|tap} things to use them. Jobs queue up. Drag the ground to look around, {scroll|pinch} to zoom. {Press Esc|Tap the ground} to stop.',()=>gm.S.stepped,1],
['autop','Machines','printer','Nonstop printing','Pick a recipe you can make again, like Cable. {Click|Tap} Keep printing. Each print takes materials from this printer when it starts. It waits for supplies, power or room and starts again on its own. Turn it off to finish the current job, or press Cancel to get unused materials back.',()=>!!gm.S.tech.autop],
['factory','Machines','factory','Production lines','Research Production lines, then print extra furnaces, grinders, presses, centrifuges or 3D printers. Place them indoors with Build. Each has its own local {input and output|material and output boxes}; transfer manually or {right-click/Shift-click|tap and then tap a slot}. Printers need their recipe chosen and materials loaded locally. Pick up only after emptying.',()=>!!gm.S.tech.factory||gm.S.bag.xfurnace>0||gm.S.bag.xprinter>0],
['items','Basics','bag','Carrying things','{Drag items between slots, shift-click to send a stack, right-click to take half|Drag items between slots, or tap one and then a slot}. Stacks hold 8 in your backpack and 64 in storage.',()=>gm.S.did.ship,1],
['build','Basics','hammer','Placing and moving','Press Build, then {click|tap} what you carry or drag it onto the ground. Move it into place and press ✓. {Right-click|Press and hold} something to move it, pick it up or switch it.',()=>pod(),1],
['gauges','Basics','power','The icons at the top','Each icon has a bar that shows its level. {Click|Tap} one to see the details, and {click|tap} anywhere else to close it. When something runs low, its icon turns red and shows the number.',()=>phone()&&gm.S.stepped&&gm.S.did.walk],
['windows','Basics','move','Moving windows','Drag a window by its title to move it out of the way. {Double-click|Double-tap} the title to put it back in the middle.',()=>gm.S.did.craft||gm.S.did.machine],
['stats','Basics','bulb','Check how things are doing','{Right-click|Press and hold} anything you have built. Above the buttons you see its numbers: what a panel makes, how full a battery or water tank is, how far a crop has grown.',()=>gm.S.objs.some(o=>o.k==='solar')],
['suit','Basics','o2','Suit air','Your suit holds 90 seconds of air. It refills in the rocket, the shelter or a base with air. When it runs out everything slowly turns black. You then have 8 seconds to get inside, or you pass out and lose some coins and most of what you carry.',()=>gm.S.stepped&&gm.oxy<airMax()*.6],
['map','Basics','map','The map','{Press N or the Map button|Tap Map} to see the land from further away. Land you have not visited is covered in static. Go there to reveal it. {Drag to look around, scroll or press + and − to zoom, and click to go there|Drag to look around, pinch or press + and − to zoom, and tap to go there}. ◎ brings you back to yourself.',()=>gm.S.stepped&&Math.hypot(P.x-homeXY()[0],P.y-homeXY()[1])>260],
['explore','Basics','boots','Exploring','The Moon goes on in every direction, also north under the horizon. Around the landing site it is open plains. Further out you find bright highlands, dark basalt, boulder and crater fields, dust and frost, and now and then a great crater. {Click|Tap} the ground or the map to walk there. Walk around boulders; they cannot be moved. Watch your suit air: turn back when half of it is gone.',()=>gm.S.stepped&&Math.hypot(P.x-homeXY()[0],P.y-homeXY()[1])>480&&terrainAt(P.x,P.y)>0],
['ground','Materials','titanium','What the ground tells you','Ores follow the terrain. Dark basalt holds more iron and titanium, bright highlands more silicon and quartz, boulder fields more copper, crater fields more uranium and titanium, dust plains more quartz, and frosty lowlands much more ice. A great crater has a rich patch in the middle; go in through a gap in its rim. {Open the map and look for these colours|Tap Map and look for these colours} to choose where to go.',()=>gm.S.les.explore],
['shelter','Basics','shelter','The shelter','Air, storage, a printer and a furnace in one, with a 3 kW reactor. Climb in and press Open menu to use them, or just sit and refill your suit. It cannot grow. Once your base stands on its own, empty it and recycle it for parts.',['shelter'],1],
['shelterBox','Storage','shelter','Shelter storage','The shelter has 8 slots of its own, and its printer uses only what is in them. Press Open menu, then Storage. {Drag items across or Shift-click a stack|Drag items across, or tap one and then a slot}, or press Store all. Carry things to your base in your backpack.',()=>!!pod()&&gm.S.did.pod],
['power','Power','solar','Making power','A solar panel makes 6 kW in full sun and nothing at night. It only powers what it has a cable to: your shelter or your base.',['solar'],1],
['baseNet','Power','power','The base is dark','Your rooms have no power. The shelter and the base each have their own network until a cable joins them. Press Build, then Cable, and {click|tap} the shelter, a panel or a battery, then {click|tap} a room.',()=>gm.S.rooms.length>0&&!baseFed()],
['cable','Power','cable','Cables and poles','Press Build, then Cable, and {click|tap} two things to link them. The dotted circle shows how far one cable goes, about two rooms. A cable pole takes it further. The cable stays in hand for the next link until you run out or press Done.',['cable','pole']],
['bat','Power','bat','Batteries','A battery keeps 60 kWh for the night, a large one 200. It needs a cable. The last 3 kWh are saved for air and the airlock.',['bat','bat2']],
['clock','Basics','bulb','The clock','{The strip at the top|On a phone, tap the sun or moon at the top. The strip} is one full day: the light half is day, the dark half is night. The sun or moon shows where you are now, and the timer counts down to nightfall or sunrise. Use the time left to fill your batteries.',()=>gm.S.stepped&&gm.S.t%CYCLE>DAY-120&&gm.S.t%CYCLE<DAY],
['night','Power','bulb','Night','Day and night last 6 minutes each. At night panels stop, and plants need their lamps. A fuller battery gets you through.',()=>gm.S.stepped&&daylight()<.5],
['low','Power','power','Low on power','Machines run slower when power is short, and stop when there is almost none. The last 3 kWh are kept for air. Add panels or batteries, or switch things off: {right-click|press and hold} them.',()=>gm.S.stepped&&(gm.lampsOff||gm.pace<.9)],
['dust','Power','brush','Dusty panels','Dust slowly covers panels and costs power. {Click|Tap} a panel to brush it. Panel brushes keep them clean for good: print and install them.',()=>gm.S.tech.brush||gm.S.objs.some(o=>o.k==='solar'&&o.dust>.3),0,['brush']],
['bigsun','Power','solar2','Large solar panel','Makes 15 kW, two and a half times a normal panel. It needs more room and a cable like any other.',['solar2']],
['bike','Power','bike','Exercise bike','{Click|Tap} the bike to pedal. It makes 12 kW for as long as you keep going, which helps when the battery is empty.',['bike']],
['rtg','Power','rtg','RTGs','An RTG makes power day and night, without sun: 12 kW, or 30 kW for the large one. It is built with fuel pellets and needs a cable.',['rtg','rtg2']],
['mine','Materials','iron','Mining','{Click|Tap} a rock to mine it until it is empty. When a whole patch is gone, a meteor brings a new one there after a few minutes.',()=>have('iron')||have('silicon'),1],
['furnace','Materials','furnace','Furnace','Smelts iron into plates, copper into ingots, silicon into wafers and sand into glass. 8 seconds each, 3 kW. Put in one kind at a time.',['furnace'],1],
['print','Materials','printer','3D printer','The shelter printer uses the shelter storage. The base printer has 8 slots of its own: open it and press Add all, or {drag materials across|tap a material and then a slot}. Prints wait inside until you take them. Pick how many with − and +; a batch is paid up front and printed one after another.',['printer','room'],1],
['grinder','Materials','grinder','Grinder','Grinds quartz into sand for glass, and titanium and uranium into powder. {Click|Tap} it, add ore, then collect the powder.',['grinder']],
['press','Materials','press','Press','Presses titanium powder into alloy, and enriched uranium into fuel pellets. 10 seconds each, 4 kW.',['press']],
['cent','Materials','centrifuge','Centrifuge','Turns 2 uranium powder into 1 enriched uranium. Then press that into a fuel pellet. It uses 6 kW, so check your power.',['centrifuge']],
['clearSite','Materials','iron','Clear a building site','{Right-click|Press and hold} a deposit, choose Clear permanently and confirm. Leave backpack space for the remaining ore. Only that node stops returning. Normal mining still allows regrowth.',()=>gm.S.rooms.length>0||!!gm.S.cleared],
['chests','Storage','chest','Physical storage','Print a small chest for 2 iron plates and place it indoors with Build. {Click|Tap} to walk over and open it. Name it at the top. {Drag or Shift-click|Drag or tap an item and then a slot} to transfer. Empty it before pickup. Printers cannot pull from chests.',()=>gm.S.rooms.length>0||got('chest')],
['chestSizes','Storage','locker','Larger containers','{Click|Tap} the lab and research the Logistics branch for 16, 32 and 64 slots. Print each container separately. {Right-click|Press and hold} a placed container to see its fill level or move it.',()=>gm.S.tech.locker||gm.S.tech.vault||gm.S.tech.silo],
['meteor','Materials','quartz','Meteors','A meteor is bringing a fresh ore patch. It is harmless. Mark the spot and come back to mine it.',()=>gm.S.stepped&&gm.rocks.length>0],
['rooms','Base','room','Rooms','Rooms snap onto each other. Once the base has air, every room uses a little power, and more rooms take longer to fill. To pick one up, empty it first. You can pick up the last one too, while you still have the shelter or the lander.',()=>gm.S.rooms.length>0,0,['room']],
['tubes','Base','tube','Tubes and round rooms','Research Tubes to print narrow corridors. While you place a piece, choose its shape and turn it with {R|↻}: an open end, with an arrow, has to meet the base. An open end that leads nowhere closes itself, so an airlock or a window can go there. With Round rooms, a Base room can also be rounded.',()=>gm.S.tech.tube||gm.S.tech.shapes,0,['tube']],
['floors','Base','floors','Pick your floors','{Right-click|Press and hold} the floor of a room and choose Floor. Every pattern is free and changes at once, for one room or for all of them. Fine floors in the research tree adds six more.',()=>gm.S.rooms.length>1],
['lock','Base','door','Airlock','You pass through it to get in and out. Each trip takes a moment and some power. The dials show the pressure on both sides. A quick airlock from the shop halves the time.',['door','lock']],
['air','Base','o2gen','Air and pressure','The oxygen generator turns water into air. {Click|Tap} it to set the pressure: higher grows crops faster, but the airlock takes longer. Under 0.5 bar you cannot breathe.',['o2gen']],
['pipe','Base','pipe','Pipes','Pipes work like cables, but for water. Press Build, then Pipe, and {click|tap} two things: a tank and a machine, or two tanks. Piped tanks act as one bigger tank. The pipe stays in hand until you run out or press Done.',['pipe']],
['water','Base','melt','Water','Mine ice and put it in the melter. It fills the tanks it is piped to. Join more tanks with pipes to store more, or keep a tank apart, for example for your plants. Beds get water from the nearest tank that has some.',['melt','wtank','tank']],
['salvage','Storage','cargo','Salvage crates','When parts do not fit in your backpack, for example after recycling the shelter, they wait in a crate on the spot. {Click|Tap} it and press Take all, or {Shift-click a stack|drag items to your backpack}. An empty crate disappears.',()=>gm.S.salv.length>0],
['cot','Base','cot','Bed','If you run out of air, this is where you wake up, as long as the base has air. Without a bed you wake up in the shelter or the lander, and if those are gone, at the landing pad.',['cot']],
['window','Base','window','Windows','Goes on any outer wall. It lets daylight in, so the room is a bit brighter by day even without power.',['window']],
['beacon','Base','beacon','Beacons','A beacon shows the way home on screen when you are outside. Put it indoors, on a wall, or outside with a cable.',['beacon','wbeacon']],
['screens','Base','wterm','Wall screen','The shop as a screen for any outer wall. It saves floor space and works just like the terminal.',['wterm','screens']],
['garage','Exploring','garage','Hangar and buggy','Place the hangar on open ground with Build and give it a cable. {Click|Tap} it with 8 iron plates, 4 copper ingots and 4 silicon wafers in your backpack to build the buggy. {Click|Tap} the buggy to climb in, then {click|tap} where to go. The map works too, for long trips. It has air on board and a trunk with 12 slots. You step out by yourself to mine or build. Park at a hangar to charge.',['garage']],
['buggyfar','Exploring','buggy','Far from home','A full battery lasts more than two minutes of driving, which is a very long way. The sun charges it a little. When it is empty it only crawls and gives no air, so turn back in time. The map shows where you left it. A hangar can bring it back for 30 coins, and a second hangar far out charges it there.',()=>!!gm.S.buggy],

['nice','Base','cat','Cozy things','They do nothing useful, and that is fine. Place them inside. {Click|Tap} the cat to pet it.',['cat','lights','rug']],
['crops','Farming','lettuce','Growing crops','{Click|Tap} a bed to plant the seed chosen in the bar at the bottom, water it when the droplet shows, and harvest when it sparkles. {Drag|Swipe} over beds to do several. In a small room a bed can fit better the other way: while you place or move it, {press R|press ↻} to turn it. What grows in it stays. To take out a plant you no longer want, {right-click|press and hold} the bed and choose Clear.',['bed','beds'],1],
['wither','Farming','water','Withering','A plant is in trouble. It needs air, water and light. {Point at|Look at} its sign to see what is missing. Withered plants are lost. A plant that you have harvested before and that stayed, like a strawberry or herbs, only rests without water or light, but still needs air.',()=>spots().some(({p})=>p.c&&p.w)],
['planters','Farming','slim','Slim planters and pots','Place them inside your base with Build: a slim planter along a wall or in a corridor, a pot in any small corner. {Press R|Press ↻} to turn a slim planter. You plant, water and harvest them like a bed. Most crops take one and a half times as long in a slim planter and twice as long in a pot, but use no more water or power for it. Herbs grow at full speed in both. Potatoes do not fit in a pot.',['slim','pot']],
['seeds','Farming','potato','New crops','You can grow a new crop. Choose its seed in the bar at the bottom{ or with its number key|}, then plant. When the bar shows only one seed, {click|tap} that one to see them all; {click|tap} beside them to change nothing. A bed gets the seed that was chosen when you {clicked|tapped} it, also when you choose another before it is planted. Seeds cost coins, and the harvest is worth more.',['potato','strawberry','herbs']],
['again','Farming','strawberry','Plants that bear again','A strawberry plant stays after the harvest. You pay for the seed once, and it keeps growing one new strawberry at a time. Keep it watered. Ripe fruit waits for you. To grow something else there, {right-click|press and hold} it and choose Clear.',['strawberry']],
['herbs','Farming','herbs','Growing herbs','Herbs are for small places: they grow just as fast in a slim planter or a pot as in a garden bed. Plant them once, water them, and {click|tap} to cut the leaves when they sparkle. The stems stay and are full again after 120 seconds, without a new seed. Cut herbs wait for the rocket like any crop. To grow something else there, {right-click|press and hold} them and choose Clear.',['herbs']],
['drip','Farming','drip','Drip irrigation','Print it and install it from Build. It waters every bed and planter from the tank, so keep the ice coming. {Right-click|Press and hold} one to switch it off there.',['drip']],
['green','Farming','green','Greenhouse','Snaps on like a room. Beds and planters inside it grow 50% faster by day.',['green']],
['glass','Farming','gtube','Glass corridors and round greenhouses','Beds and planters in these grow 50% faster by day too, as long as the middle of the bed or planter stands inside. Glass corridors need Greenhouse and Tubes. For a round greenhouse, research Round rooms, place a Greenhouse room and choose the round picture{ or press S|}. {R|↻} turns a corridor.',()=>gm.S.tech.green&&(gm.S.tech.tube||gm.S.tech.shapes),0,['gtube']],

['research','Research','lab','Research','Print science packs, then open the station. The tree runs from left to right: a line shows what a project needs first. {Drag to look around, scroll to zoom and click|Drag to look around, pinch to zoom and tap} a project for its costs, then press Research. Glowing projects are ones you can pay for now. The columns are the four tiers, each with the packs it costs. Tier 1 uses 3 kW while you study and Tier 2 uses 9 kW. Tiers 3 and 4, right of the soft line, need an AI computer in the station.',['lab']],
['aicomp','Research','aicomp','The advanced bench','Tier 3 and 4 projects need an AI computer. Research Computing (Tier 2), print the computer and carry it in your backpack. {Click|Tap} the research station and choose its left or right slot. The other slot stays free, and you can switch sides later. Tier 3 uses 30 kW and Tier 4 uses 45 kW while you study, so check your batteries. Tiers 1 and 2 go 25% faster with the computer, for the same power. Without a project the station uses nothing. {Right-click|Press and hold} the station to pick it up: you get the computer back too.',()=>got('aicomp')||gm.S.tech.computing||gm.S.tech.potato,0,['aicomp']],
['packs','Research','sci1','Science packs','Research uses the packs in your backpack, so bring them to the station. Each tier needs the tier before it too: field, tech, advanced, then deep space.',['sci1','sci2','sci3','sci4']],
['rocket','Trade','rocket','Your own rocket','The lander brought you here and has no fuel left. {Right-click|Press and hold} the lander and recycle it for parts. Then a landing pad calls a real rocket that lands on it and can trade with Earth.',()=>landerHere()===false],
['pad','Trade','pad','Landing pad','Drag it from Build to any free spot outside. {Right-click|Press and hold} it to move it or pick it up while the rocket stands still. With the lander recycled it calls a rocket that lands about 12 seconds later. Then {click|tap} the pad to load your crops, or the rocket to climb in and refill your suit too, and press the red button beside it to launch. The rocket returns in about 17 seconds with your coins or your order.',['pad']],
['shop','Trade','term','Shop','Order at the terminal while the rocket is on the pad. Orders come back with it. Gear lands in a crate beside the pad.',['term']],
['gear','Trade','pack','Gear','Gear only works when you wear it. Open your backpack and drag it to its upgrade slot.',['pack','boots','airtank','ipick']],
['rig','Automation','miner','Ice mining rig','Place it on an ice patch and give it a cable. It uses 3 kW while digging and waits when the ice is gone. It drops ice on a belt that touches it.',['miner']],
['orerig','Automation','orerig','Ore rig','Place it beside an ore patch, not on it. It mines the whole patch, one ore every 6 seconds, and drops it on a belt that touches it. It needs a cable and 4 kW. When the patch is empty, a meteor refills it within reach. It does not mine uranium.',['orerig']],
['belt','Automation','belt','Belts','Press Build, then Belt. {Drag a line; it is built when you let go|Tap where the line starts, drag its end, and press ✓. Drag anywhere else to look around}. Belts work outside and indoors, and carry anything. Ice that reaches an outer wall goes to the melter by itself. {Press R|Press Turn} to turn a piece. Lines can join, not cross.',['belt','miner']],
['dnet','Storage','dctrl','Digital storage','One searchable stock for your whole base. Place a data controller, a drive rack and a storage terminal inside. {Click|Tap} the controller and press Plug in to give it power with one ordinary cable. Then join the three with data cables. The controller powers the others.',['dctrl']],
['dcable','Storage','dcable','Data cables','Press Build, then Data cable, and {click|tap} two data devices: a controller, a rack or a terminal. One cable reaches about two rooms, and every device passes the data on. Use one controller for each network: with two, both stop until you disconnect one.',['dcable']],
['drives','Storage','drack','Drive racks','Place a drive rack inside your base with Build, then {click|tap} it. Press Insert to put in a blank drive: it gets a number that stays with it. {Drag a drive to another bay or your backpack, or Shift-click it|Tap a drive and then a bay, or press Eject}. You can also keep drives in a chest. What is on a drive stays on it.',['drack','disk1']],
['disks','Storage','disk4','Bigger drives','Three blank drives make one of the next size, which holds four times as much. Only blank ones can be used. To replace a drive that is in use: take out its items at a terminal, eject it, pick it up in your backpack and press Return to blank.',['disk4','disk16','disk64']],
['dterm','Storage','dterm','Storage terminal','{Click|Tap} it to see everything on the drives. Type to search. {Drag items across, or Shift-click a stack|Tap an item and press Take, or drag it to your backpack. Tap a backpack item and press Store}. Everything you can carry goes in, also machines and gear. Only a drive with a number stays out. Without power you cannot reach any of it.',['dterm']],
['din','Storage','din','Import port','Place it inside, join it to your data network, and lead a belt to it. The belt ends in an input hatch that points into the port. It takes one item a second. {Click|Tap} the port to choose what it takes in. Anything else waits on the belt.',['din']],
['dout','Storage','dout','Export port','Place it inside, join it to your data network, and put an output hatch against it, pointing away. {Click|Tap} the port and choose what comes out: nothing leaves until you do. It gives one item a second at most.',['dout']],
['dlink','Storage','dlink','Data link','Open the window of a printer, furnace, grinder, press or centrifuge and press Install. Then join it to your data network with a data cable. A printer fetches what it lacks after you press Print. For other machines, choose what to keep making. Finished items go to the storage, unless you switch Auto-store off.',['dlink']],
['asks','Storage','xprinter','Print requests','{Click|Tap} a storage terminal and open the Make tab. Choose what you want and press Make. A 3D printer with a data link on the same network takes the materials from the storage, prints it and sends it back.',['dterm','dlink']],
['stock','Storage','silo','Keep in stock','{Click|Tap} a storage terminal and open the Keep tab. Choose an item and press + until the amount is right. When the storage holds less, machines with a data link make more, and the plates and other parts too. Leave a furnace on Nothing, so it can make whatever is needed.',['dterm','dlink']],
['hatch','Automation','hout','Hatches','An output hatch takes items out of a machine or chest and puts them on a belt. An input hatch does the opposite. Place them against the edge, and turn them with {R|↻}. When a machine is full, the line waits. Nothing is lost.',['hin','hout']],
['wpass','Automation','wpass','Through the wall','A wall pass lets a belt go through an outer wall, in or out. Place it on the wall and lead a belt to both sides.',['wpass']],
['flow','Automation','belt','Belt overview','{Press L|Open the menu with the gear and tap Belt overview} to see at a glance what your belts do. Green arrows move, yellow is empty, red is held up, purple has no power and blue is a filter. {Right-click|Press and hold} a belt to see how much it moves, where it goes and what holds it up.',['hin']],
['belt2','Automation','belt2','Faster belts','Each new belt moves items faster, and a hatch puts twice as many on it. Choose it in Build and {drag|draw} it over an old belt to upgrade: the direction and the items stay, and you get the old belt back.',['belt2','belt3','belt4']],
['split','Automation','split','Splitters and mergers','A splitter shares the items on a belt over the belts that lead away from it, up to three. A merger joins belts, and each gets its turn. Place them on a belt or on free ground. When one way is full, the others get everything.',['split','merge']],
['under','Automation','under','Underground belts','Lines can cross now. Place an entrance on your line, then an exit up to 6 pieces further on, facing the same way. Belts and machines can stand in between. They do not go under an outer wall: use a wall pass there.',['under']],
['sort','Automation','sort','Sorter','{Click|Tap} it to choose what goes left, ahead and right: chosen items, anything, the rest, or overflow when the other way is full. A new one sends everything ahead. It uses 0.2 kW, and items wait in it when the power is off.',['sort']],
['smart','Automation','fout','Choose what leaves','A filter hatch takes only the items you choose out of a chest or machine. A priority merger lets one belt go first; the others fill the gaps. {Click|Tap} one to set it up. Each uses 0.2 kW and waits when the power is off.',['fout','pmerge']],
['hopper','Automation','cargo','Cargo airlock','Install it from Build. The hopper beside the airlock opens from both sides, so you can pass items through the wall. The bigger hopper doubles its slots.',['cargo','hop2']]];

export const lesWhen=l=>typeof l[5]==='function'?l[5]():l[5].some(got);

// Lessons never open by themselves. A page that has become useful is marked 2, which puts a number on the Field Guide button
// until you open the page; 1 is read. Quiet ones (l[6]) are taught by a mission and count as read
export function newLessons(){for(const l of LES)if(!gm.S.les[l[0]]&&lesWhen(l))gm.S.les[l[0]]=l[6]?1:2;return LES.filter(l=>gm.S.les[l[0]]===2);}
export function readLessons(){for(const l of LES)if(gm.S.les[l[0]]===2)gm.S.les[l[0]]=1;}
function badge(n){const b=$('bhelp'),t=n?`Field Guide, ${n} new ${n===1?'page':'pages'}`:'Field Guide';setHTML(b,'?'+(n?`<i>${n}</i>`:''));if(b.title!==t){b.title=t;b.setAttribute('aria-label',t);}}

// the mission: one line in the corner that opens when you press it. It stays under the windows, and on a phone it goes away while one is open, and always while the Missions or the Field Guide are

export function guide(){const el=$('guide');if(!gm.started||!gm.S.landed){el.className='';hint(null);badge(0);return;}badge(newLessons().length);
let up1=0;while(gm.S.mi<MI.length&&MI[gm.S.mi][3]()){gm.S.mi++;up1=1;}if(up1)sfx('tink');
const m=MI[gm.S.mi],open=anyPanel();if(gm.S.gh||!m){el.className='';hint(null);return;}
const wide=gm.S.gx??gm.S.mi<3,step=`${m[0]} ${MI.slice(0,gm.S.mi+1).filter(x=>x[0]===m[0]).length}/${MI.filter(x=>x[0]===m[0]).length}`; // the first three open by themselves, until you choose
el.className=open&&phone()||isOn('missions')||isOn('help')?'':'on'+(wide?'':' line');el.style.top=$('top').offsetHeight+(phone()?0:8)+'px';
setHTML(el,wide?`<div class="ghead"><b>${m[1]}</b><button class="gmin" data-x="gopen:0" aria-label="Make this smaller" title="Make smaller">−</button></div><p>${how(m[2])}</p><div class="gact"><em>${step}</em><button data-x="ghide:1">Hide missions</button><button data-x="gskip:1">Skip</button></div>`
:`<button class="gline" data-x="gopen:1" aria-expanded="false" title="Show what to do"><b>${m[1]}</b><em>${step}</em><i>▾</i></button>`);
{const h=m&&!gm.S.gh&&!gm.arr?m[5]&&m[5]():null;hint(h||(m&&!gm.S.gh&&!gm.arr&&!open&&P.in==='pod'&&m[4]&&m[4]()===pod()?'[data-x="pod:pod"]':null));}}

export function hint(q){const e=q?document.querySelector(q):null;if(gm.hintEl&&gm.hintEl!==e)gm.hintEl.classList.remove('hint');gm.hintEl=e;if(e)e.classList.add('hint');}

// a bouncing arrow over the thing to go to, or at the screen edge pointing its way
export function guideArrow(){const m=MI[gm.S.mi];if(!gm.started||!gm.S.stepped||gm.S.gh||gm.arr||gm.lay||!m||!m[4]||anyPanel())return;const r=m[4]();if(!r||(P.in==='pod'&&r===pod()))return;
const x=r.x+r.w/2-gm.camX,y=r.y-gm.camY,top=skyH()+4,bob=Math.round(Math.abs(Math.sin(gm.clock*4))*4),X=clamp(x,14,gm.VW-14),Y=clamp(y,Math.min(top+14,gm.VH-60),gm.VH-44);
const row=(i,w,c,d)=>{if(d===1)R(X-w/2,Y-14+i-bob,w,1,c);else if(d===3)R(X-w/2,Y+14-i+bob,w,1,c);else if(d===0)R(X-14+i-bob,Y-w/2,1,w,c);else R(X+14-i+bob,Y-w/2,1,w,c);};
const d=X!==x?(x>X?0:2):Y!==y?(y>Y?1:3):1;for(let i=-1;i<12;i++)row(i,i<3?7:i<4?13:23-i*2,'#2d2a3d',d);for(let i=0;i<10;i++)row(i,i<4?5:19-i*2,'#ffe08a',d);}

// ---------- the pages of the Field Guide: guides, recipes, research, materials, crops and missions. field-guide.js shows them ----------
export const escH=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export const SEC={guide:'Step-by-step guides',rec:'Recipes',tech:'Research projects',mat:'Ores and parts',crop:'Crops',mis:'Missions'};
const TIC=i=>ic(i==='autop'?'printer':i==='hatch'?'hout':i==='routes'?'split':i==='sorting'?'sort':i==='beds'?'bed':i==='brush'?'gear':i==='screens'?'wterm':i==='digital'?'dterm':i==='dataio'?'din':i==='asks'?'xprinter':i==='stock'?'silo':i.startsWith('density')?i.replace('density','disk')+'f':i);
// materials as rows that open their own page; 'bed' and the like have no page under their own name
const hPageId=k=>RECIPES.some(r=>r[0]===k)?'rec:'+k:KEYS.includes(k)?'crop:'+k:'mat:'+k;
const hCost=c=>`<div class="fgmats">${Object.keys(c).map(k=>pageLink(hPageId(k),ic(k),ITEMN[k],'× '+c[k])).join('')}</div>`;
const hNeed=id=>known(id)?'':gatesOf(id).filter(t=>!gm.S.tech[t]).map(recipeName).join(' and ');

// step-by-step pages; {computer|touch} wording goes through how()
const GD=[
{t:'Landing pad after the lander is recycled',k:'landing pad rocket trade recycle lander order launch sell crops coins step by step',s:[
'Recycle the first rocket. {Right-click|Press and hold} the lander and press Recycle. It asks for a base with an airlock and at least 0.5 bar of air, an empty cargo hold, and you standing outside the rocket. You get back 6 iron plates, 2 wafers, 2 copper ingots and 2 titanium alloy, in a crate where it stood.',
'Have a research station. If you do not have one yet: print it at the 3D printer (4 iron plates, 2 wafers), send it to your backpack, place it inside the base and {click|tap} it to open Research. Tier 1 projects use 3 kW.',
'Research Landing pad. It is in the Logistics branch, needs no earlier research, and costs 8 field packs (1 point, 32 s of study). A field pack is 1 iron plate and 1 lettuce; print them at the 3D printer. Carry the packs to the station in your backpack; 8 fit in one slot.',
'Print the Landing pad. It costs 6 iron plates and 2 copper ingots, loaded into the printer. Copper ore lies a bit further out than the iron and the silicon; smelt 2 copper ore into ingots in the furnace (8 s each).',
'Send the pad to your backpack. Drag it from Finished prints at the 3D printer, or {shift-click it|tap it}.',
'Build it. Drag Landing pad from Build to a free spot outside; the outline is green where it fits, and it leaves room for a delivery crate. Press ✓ and you walk over to build it. {Right-click|Press and hold} it later to move it. With the lander already recycled, a rocket is called at once ("A rocket is on its way!") and lands there about 12 seconds later. If the lander is still standing when you build the pad, recycle it afterwards; the rocket then comes 10 seconds later.',
'Load crops. {Click|Tap} the landing pad to load every crop in your backpack and open the launch console. {Click|Tap} the rocket itself to climb in as well: that also refills your suit. The console also shows the value of the load.',
'Launch. Press the red LAUNCH button in the console, or the small red button beside the pad. The rocket lifts off and is back about 17 seconds later with your coins, which are paid when it lands.',
'Shop orders. The shop terminal also needs the Landing pad research. Print it (2 iron plates, 2 wafers), place it inside the base and {click|tap} it. Orders also launch the rocket, so they can only be placed while it is on the pad. Orders and gear come back with it; gear is left in a crate beside the pad, which you {click|tap} to unpack.']},
{t:'Trading with your own rocket',k:'rocket trade launch sell crops coins shop order crate load hold',s:[
'Build a landing pad after recycling the lander (see the page Landing pad after the lander is recycled).',
'{Click|Tap} the pad to load every crop in your backpack and open the launch console. In the console you can drag crops into the hold yourself, or press Load all.',
'Press the red LAUNCH button, or the small red button beside the pad. The trip takes about 17 seconds and you are paid when the rocket lands.',
'You can order at the shop terminal while the rocket is on the pad. Ordering sends it off; the order comes back with it, and gear is left in a crate beside the pad.']}];

const OREW={iron:'Rusty red rocks, east of the landing site. Further out, dark basalt has the most.',silicon:'Purple crystals, south of the landing site. Further out, bright highlands have the most.',copper:'Teal-green rocks, a bit further out than the iron and silicon, in any direction. Boulder fields have the most.',quartz:'Pink crystals, from closer in than the copper out to the far field. Common on dust plains and bright highlands.',titanium:'Pale silver rocks, far out. Look on dark basalt and in crater fields.',uranium:'Bright green rocks, the furthest out. Crater fields have the most.',ice:'Blue ice patches: a few sit close to the shelter, and more lie further out. Frosty lowlands are full of it.'};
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

// which science packs a crop is for
const packs=k=>{const l=PACKS.filter(p=>RECIPES.some(r=>r[0]===p&&r[3].some(c=>c[k]))).map(p=>ITEMN[p]);return l.length?`<p>Needed for research: ${l.join(' and ')}.</p>`:'';};
// every page: a stable id, section (and group), icon, title, state and text. The Field Guide adds the links between pages itself
export function helpBook(){const S={},add=(sec,e)=>{(S[sec]??=[]).push(e);};
for(const g of GD)add(SEC.guide,{id:'gd:'+g.t,t:g.t,ic:ic('bulb'),h:`<ol class="hsteps">${g.s.map(x=>`<li>${how(x)}</li>`).join('')}</ol>`,k:g.k,q:'guide step',boost:12});
for(const e of topics())add(SEC_HOW,{...e,id:'how:'+e.t,ic:ic(e.ic),h:how(e.h),q:'how work',boost:18});
for(const l of LES)if(gm.S.les[l[0]]||!Array.isArray(l[5])||!l[5].every(unreleased))add(l[1],{id:'les:'+l[0],lesson:1,items:[l[5],l[7]].flat().filter(i=>typeof i==='string'),t:l[3],ic:ic(l[2]),h:`<p>${how(l[4])}</p>`,seen:gm.S.les[l[0]],k:Array.isArray(l[5])?l[5].map(i=>ITEMN[i]||'').join(' '):'',q:'lesson',boost:4});
for(const r of RECIPES){const [id,n,d,cs]=r,l=lvl(id),max=l>=cs.length,lk=hNeed(id),next=max?null:cs[l];
 const sub=max?'Done':lk?'Needs '+lk:Object.keys(next).every(k=>have(k)>=next[k])?'Ready':'Missing';
 const tiers=cs.length>1?`<p class="note">Built ${l} of ${cs.length}.</p>`+cs.map((c,i)=>`<div class="htier${i<l?' hdone':''}"><small>Tier ${i+1}${i<l?' ✓':''}${i===l?' · next':''}</small>${hCost(c)}</div>`).join(''):`<h4>Materials</h4>${hCost(cs[0])}`;
 const grp=(RGRP.find(g=>g[1].includes(id))||['More'])[0];
 add(SEC.rec,{id:'rec:'+id,grp,t:n,ic:recIcon(id),sub,h:`<p>${d}</p>${tiers}${next?rawCost(next):''}${fact(id)&&'<h4>Good to know</h4>'+fact(id)}${usedIn(id)}${max?'<p class="note">You have this already.</p>':lk?`<p class="note">Research ${lk} first.</p>`:''}${id==='hop2'&&!up('cargo')?'<p class="note">Also needs the cargo airlock installed.</p>':''}`,al:ITEMN[id]||'',q:'recipe print cost make'});}
for(const id in TECH){const [br,pt,st,needs,short,name]=TECH[id],c=costOf(id),time=studySecs(id),done=!!gm.S.tech[id],open=done||openTech(id);
 add(SEC.tech,{id:'tech:'+id,grp:br,t:name,ic:TIC(id),sub:done?'Known':!open?'Locked':benchOK(id)?'Available':'Needs the advanced bench',h:`<p>${short}.</p><p>${br} branch · Tier ${packTier(id)} · ${pt} point${pt===1?'':'s'} · ${+time.toFixed(1)} s of study${labRate(id)>1?', 25% faster with your AI computer':''}.</p><h4>Costs</h4>${hCost(c)}<p class="note">Pick it at the research station; it uses ${projectKW(id)} kW, ${kwhText(projectKW(id)*time/60)} in total. Bring the packs in your backpack.</p>${needsAI(id)?`<p class="note">Needs the advanced bench: a research station with an AI computer.</p>`:''}`,al:RECIPES.filter(x=>GATE[x[0]]&&gatesOf(x[0]).includes(id)).map(x=>x[1]).join(' '),q:'research study project unlock'});}
for(const k of ['ice',...ORES])add(SEC.mat,{id:'mat:'+k,t:ITEMN[k],ic:ic(k),kind:'Ore, mined by hand',h:`<p>${OREW[k]}</p><p>${OREUSE[k]}</p>${usedIn(k)}<p class="note">${k==='ice'?'A patch holds 4 ice and freezes over again, one about every 40 seconds.':'Rocks hold 3 to 5. When a whole patch is mined out, a meteor brings a new one there after a few minutes.'}</p>`,k:'raw material ore',q:'mine where deposit',boost:26});
for(const [k,line] of RF())add(SEC.mat,{id:'mat:'+k,t:ITEMN[k],ic:ic(k),kind:'Made in a machine',h:`<p>${line}</p>${usedIn(k)}`,k:'refined material',q:'make',boost:14});
for(const k of KEYS){const c=CROPS[k],lk=known(k)?'':recipeName(k);add(SEC.crop,{id:'crop:'+k,kind:'Grown in your base',t:c.n,ic:ic(k),sub:lk?'Needs '+lk:'',h:`<p>Seed ${c.cost} coins${k==='lettuce'?' (free while you have fewer than 2)':''}, sells for ${c.sell} coins, and is ready in about ${c.time} s when it has water, light and air.${c.again?` The plant stays and has new ${c.gives||'fruit'} every ${c.again} s after that, without a new seed.`:''}</p>${usedIn(k)}${packs(k)}${c.deep?'<p>Grows in a garden bed or a slim planter. A pot is too shallow.</p>':''}${c.small?'<p>Grows at full speed in a garden bed, a slim planter and a pot. A harvest takes the same water and lamp power in all three.</p>':''}<p class="note">${how(`Pick the seed in the bar at the bottom${seedKey(k)?`{ or press ${seedKey(k)}|}`:''}, {click|tap} a bed or planter to plant, water it when the droplet shows and harvest it when it sparkles.`)}</p>`,k:'crop seed',q:'grow farm',boost:14});}
for(const c of [...new Set(MI.map(m=>m[0]))]){const st=MI.map((m,i)=>[m,i]).filter(([m])=>m[0]===c),dn=st.filter(([m,i])=>i<gm.S.mi).length;add(SEC.mis,{id:'mis:'+c,t:'Missions: '+c,ic:ic('flag'),sub:`${dn}/${st.length} done`,h:`<ol class="hsteps">${st.map(([m,i])=>`<li class="${i<gm.S.mi?'hdone':i===gm.S.mi?'hnow':''}">${how(m[2])}</li>`).join('')}</ol>`,k:'task goal objective quest',q:'step walkthrough',boost:-90});}
return S;}
