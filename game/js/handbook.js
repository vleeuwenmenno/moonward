// js/handbook.js - Little Moon Farm: "How things work" pages, item facts and the handbook search
import { BATC, CORE, CROPS, CYCLE, DAY, FROM, ITEMN, KEYS, LEAK, MACH, O2KW, RECIPES, SHOP, STK, TECH, ic } from './data.js';
import { rawOf } from './ui.js';

// ---------- how things work: numbers come from the game data where it has them ----------
const rows=l=>`<div class="hrows">${l.map(([a,b])=>`<div><span>${a}</span><b>${b}</b></div>`).join('')}</div>`;
const ps=(...l)=>l.map(x=>`<p>${x}</p>`).join('');
const min=s=>s/60;
export const SEC_HOW='How things work';
// wording for {computer|touch} goes through how() in guide.js
export function topics(){const day=min(DAY),sun=34; // a clean panel: 0.1 kWh a second for 320 s, plus two 20 s ramps
return [
{t:'Day and night',ic:'bulb',k:'day night cycle clock time sun sunrise sunset dawn dusk dark darkness light daylight moon hour long length',h:
 ps(`One full day lasts ${min(CYCLE)} minutes: ${day} minutes of light, then ${min(CYCLE-DAY)} minutes of dark. The strip at the top shows where you are and counts down to nightfall or sunrise.`)+
 rows([['Solar panels','Fade in after sunrise, stop at night'],['Crops in the dark','Need a powered grow lamp'],['Greenhouse bonus','Daytime only'],['Shelter reactor, RTGs, bike','Work day and night']])+
 ps('<b>Before nightfall:</b> fill your batteries. Something that uses 1 kW all night needs '+min(CYCLE-DAY)+' kWh. One room of lights and air is about 2 kWh a night; one lit garden bed is about 25 kWh.')},
{t:'Power system',ic:'power',k:'slow slower speed low brownout power energy electricity electric kw kwh watt grid network supply demand consumption basics overview',h:
 ps('Power is made, stored and used in one network. <b>kW</b> is how fast it flows. <b>kWh</b> is how much is stored. 1 kW fills or drains 1 kWh every minute.',
 'Everything joined by cables is one network and shares its power. Machines inside the base are connected already, things outside need a cable.','<b>The shelter and your base are separate</b> until you run a cable between them. Standing next to one shows its power at the top. Without a cable to a panel, battery or the shelter, your rooms stay dark.',
 `{Click|Tap} the power icon at the top for what comes in, what goes out and how long your battery lasts. {Press P for the same window.|}`,
 '<b>Low on power?</b> Below 6 kWh, if you use more than you make, machines slow down instead of stopping. They share what comes in. The last 3 kWh are kept for the air and the airlock.','If almost nothing comes in, below about 2% speed, they stop until the battery has recovered a little. A slow machine uses the same power per item, it only takes longer.')},
{t:'What makes power',ic:'solar',k:'power generator generate source solar panel rtg reactor bike energy electricity output produce kw sun',h:
 rows([['Shelter reactor','3 kW, always'],['Solar panel',`6 kW in full sun, about ${sun} kWh a day`],['Large solar panel',`15 kW in full sun, about ${sun*2.5} kWh a day`],['RTG','12 kW, always'],['Large RTG','30 kW, always'],['Exercise bike','12 kW while you pedal']])+
 ps('Dust builds up on panels in about 25 minutes and can cost up to 55% of their power. {Click|Tap} a panel to brush it, or install Panel brushes.')},
{t:'What uses power',ic:'power',k:'power usage use consumption drain cost kw machine lamp energy electricity demand',h:
 rows([['3D printer','72 kW for 8 s: 9.6 kWh a print'],['Research station','15 kW while studying'],['Oxygen generator',O2KW+' kW while filling'],['Centrifuge',MACH.centrifuge.kw+' kW'],['Ice melter','6 kW while melting'],['Rover','4.8 kW'],['Grow lamp','4.2 kW a bed, only in the dark'],['Press',MACH.press.kw+' kW'],['Furnace',MACH.furnace.kw+' kW'],['Ice mining rig','3 kW while digging'],['Grinder',MACH.grinder.kw+' kW'],['Drip irrigation','0.6 kW a bed'],['Lights and air','0.3 kW a room, once the base has air'],['Airlock','1 kWh a trip at 1.0 bar']])+
 ps('Idle machines use nothing. {Right-click|Press and hold} the rover, the melter or a garden bed to switch things off.')},
{t:'Storing power',ic:'bat',k:'battery batteries power storage store capacity kwh night reserve charge',h:
 rows([['Built into the shelter',CORE+' kWh'],['Built into the base',CORE+' kWh'],['Battery',BATC+' kWh'],['Large battery','200 kWh']])+
 ps('Batteries stand outside and need a cable. When everything is full, extra power is lost.','A battery on a network of its own fills from the panels there. Link that network to the base to use it.')},
{t:'Refining and materials',ic:'furnace',k:'material raw refine refined refining smelt smelting process processing chain ore ingot plate powder production factory resource',h:
 ps('Rocks give raw ore. Machines turn ore into parts, and the 3D printer turns parts into things.')+
 rows([['Iron plate','Iron ore, furnace'],['Copper ingot','Copper ore, furnace'],['Silicon wafer','Silicon, furnace'],['Glass','Quartz, grinder, furnace'],['Titanium alloy','Titanium, grinder, press'],['Fuel pellet','2 uranium, grinder, centrifuge, press']])+
 rows(Object.keys(MACH).map(k=>[ITEMN[k],`${MACH[k].t} s each, ${MACH[k].kw} kW`]))+ps('Each material has its own page here: search for its name.')},
{t:'Map, exploring and terrain',ic:'map',k:'map explore exploration exploring terrain world land ground endless infinite unlimited grey gray fog hidden unvisited discover plains highlands basalt boulder crater dust frost region zoom pinch far distance where find ore',h:
 ps('The Moon has no edge: you can walk in every direction. Land you or your rover have been near is shown in full on the map. Everything else is a grey shape without ores or names.','{Press N or the Map button. Drag to look around, scroll to zoom, click to walk there.|Tap Map. Drag to look around, pinch to zoom, tap to walk there.}')+
 rows([['Open plains','Mixed, around the landing site'],['Bright highlands','More silicon and quartz'],['Dark basalt','More iron and titanium'],['Boulder field','More copper'],['Crater field','More uranium and titanium'],['Dust plains','More quartz and silicon'],['Frosty lowlands','Much more ice']])+
 ps('Titanium and uranium lie further out. Your suit air decides how far you can go: it only refills in the shelter, the rocket or a base with air.')},
{t:'Mining and deposits',ic:'iron',k:'mine mining ore rock deposit patch node dig regrow respawn refill meteor resource pick ice frost',h:
 ps('{Click|Tap} a rock and you keep mining until it is empty or your backpack is full. Each ore takes 1.6 seconds, or 0.8 with the iron pick. Ice takes 1.35.',
 'Ore rocks hold 3 to 5. When a whole patch is empty, a meteor brings a new load nearby after a few minutes.','Ice patches hold 4 and freeze over again by themselves, one ice about every 40 seconds.',
 'To build on a deposit, {right-click|press and hold} it and choose Clear permanently. That one never comes back.')},
{t:'Mining ore with rigs',ic:'orerig',k:'ore rig automatic automate mine mining drill iron copper silicon quartz titanium uranium patch meteor supply power cable belt',h:
 ps('An <b>ore rig</b> works a whole ore patch while you do something else. Study <b>Ore mining</b> in Logistics to print it.')+
 `<ol class="hsteps"><li>Place the rig on free ground beside a patch. Lines show which ores it will mine.</li><li>Connect a cable. Use poles for the distance.</li><li>Lead a plain belt past the rig or away from it. It must touch the rig and not point into it.</li><li>Take the ore in through a wall pass, and to a furnace or grinder with an input hatch.</li></ol>`+
 rows([['Mines','Iron, copper, silicon, quartz and titanium'],['Speed','One ore every 6 seconds, 10 a minute'],['Power','4 kW while digging, nothing while waiting'],['Empty patch','A meteor refills it in 1 to 2 minutes, within reach of the rig']])+
 ps('Two rigs beside one patch empty it twice as fast, but the meteor does not come sooner. A second patch gives more.','<b>Different ores on one belt:</b> join the lines with mergers and split them again inside with a <b>sorter</b>. Give every ore its own side, and one side The rest, so nothing gets stuck.','<b>Is it waiting?</b> {Right-click|Press and hold} the rig to see why. Uranium still has to be mined by hand. The ores you clear permanently never come back, also not for a rig.')},
{t:'Nonstop printing',ic:'printer',k:'keep printing auto automatic repeat loop continuous production lines factory',h:
 ps('Research <b>Production lines</b>, then <b>Nonstop printing</b> in Industry. Choose a recipe you can make more than once and {click|tap} <b>Keep printing</b>.','Each printer remembers its own recipe, even while you are away. It pays for one print at a time and waits for power, materials and room for the whole result.','Turn <b>Keep printing</b> off before switching recipes. This lets the current job finish. <b>Cancel</b> turns it off and returns the materials for unfinished prints.')},
{t:'Printing',ic:'printer',k:'cancel stop abort refund printer print printing 3d craft crafting make build recipe batch queue materials tray',h:
 ps('Every print takes 8 seconds and is paid up front from that printer’s own materials.')+
 rows([['Shelter printer','Uses the 8 shelter slots'],['Base printer','Has 8 slots of its own'],['Extra 3D printer','Has 8 slots, one print at a time']])+
 ps('Press <b>Add all</b> to load what recipes need from your backpack, or {drag|tap} items across. Finished prints wait inside until you take them.','Things you can only have one of, such as the research station, cannot be printed on two printers at once.','<b>Cancel</b> stops a print. Everything that is not finished yet gives all its materials back. The power already used is lost.','Printers never take materials from chests or from each other.')},
{t:'Storage',ic:'chest',k:'storage store chest container inventory slot slots stack capacity backpack box space full locker terminal',h:
 rows([['Backpack','4 slots, stacks of 8'],['Bigger backpack','8, then 16 slots'],['Shelter storage','8 slots'],['Base printer','8 slots'],['Small chest','8 slots'],['Storage chest','16 slots'],['Large chest','32 slots'],['Industrial chest','64 slots'],['Cargo hopper','16 slots, 32 with the bigger one']])+
 ps('Stacks hold 64 everywhere except in your backpack. Every container is separate: you carry things between them yourself. Chests stand indoors and need no power.','Bigger machines take 2 or 4 slots and do not stack.')},
{t:'Building and moving',ic:'hammer',k:'build building place placing drag drop ghost move moving rotate pick up remove take apart deconstruct recycle cancel confirm refund',h:
 ps('Press Build, then drag an icon onto the ground, or {click|tap} it and move the outline afterwards. Green fits, red does not. Press ✓ to build or ✕ to put it back.',
 '{Right-click|Press and hold} something you built to move it, switch it or pick it up. Picking up gives you the same item back.',
 'Empty a machine or chest before you pick it up, and keep room in your backpack: the game refuses when it does not fit.',
 'Recycling the lander or the shelter gives parts. They wait in a salvage crate on the spot.')},
{t:'Moving items with belts',ic:'belt',k:'belt belts mk ii iii iv 2 3 4 fast faster speed upgrade throughput tier conveyor hatch hatches input output automate automation line transport wall pass logistics sort stuck blocked jam',h:
 ps('A belt carries one item per piece. Output hatches take things out of a machine or chest, input hatches put them in.')+
 `<ol class="hsteps"><li>Place an <b>output hatch</b> against a chest with ore.</li><li>Drag a <b>belt</b> from it to your furnace.</li><li>Place an <b>input hatch</b> against the furnace, at the end of the belt.</li><li>Do the same from the furnace to a chest for the plates.</li></ol>`+
 rows([['Belt','3 pieces a second, 30 items a minute from each hatch'],['Belt Mk II','4 a second, 60 a minute'],['Belt Mk III','5 a second, 120 a minute'],['Belt Mk IV','6 a second, 240 a minute'],['Finished goods in a machine','8 slots, then it waits'],['Printers','Take up to 64 of each material they need']])+
 ps('A <b>wall pass</b> takes a belt through an outer wall. Without one, only ice gets in, straight to the melter.','<b>Laying a line:</b> {drag from start to end; it is built when you let go|tap where it starts, drag the end or tap where it should end, and press ✓}. The bar shows how many belts it uses, and red means that something is in the way or that you have too few. <b>Turn</b> makes the corner go the other way.','<b>Upgrading:</b> choose a better belt in Build and {drag|draw} it over the old one. The line keeps its direction and its items, and the old pieces go to your backpack. The belt right after an output hatch sets how fast that hatch works. Splitters, sorters and other pieces keep up with any belt.','<b>Line stuck?</b> {Right-click|Press and hold} the last piece to see why. An output hatch takes whatever is in the chest, so keep one kind of ore in each chest that feeds a furnace.','Belts and hatches need no power. Picking up a piece gives you the item on it too.')},
{t:'Crossing lines: underground belts',ic:'under',k:'underground belt tunnel cross crossing bridge under below entrance exit pass over lines intersection',h:
 ps('Belts can join, but not cross. An <b>underground belt</b> takes a line below whatever is in the way.')+
 `<ol class="hsteps"><li>Place the first piece in your line. It becomes the <b>entrance</b>.</li><li>Place the second one in line with it, up to 6 pieces ahead. It becomes the <b>exit</b>. Dots show that the two belong together.</li><li>Lead a belt away from the exit.</li></ol>`+
 ps('The entrance only takes items from the belt behind it. Two tunnels may cross each other.','They cannot go under an outer wall. Use a wall pass for that.','<b>Nothing comes out?</b> {Right-click|Press and hold} a piece to see what is missing. Turning a piece makes it look for its other half again. They need no power.')},
{t:'Splitting, merging and sorting',ic:'sort',k:'filter hatch priority merger preferred first splitter split merger merge sorter sort filter route routing overflow priority left right rest smart divide share join lane',h:
 ps('A <b>splitter</b> gives the belts around it an item in turn. A belt that is full is skipped, so nothing stops while one way is free. A <b>merger</b> does the opposite: every belt that has something waiting gets its turn.',
 'A <b>sorter</b> looks at each item. {Click|Tap} it and give every side a rule:')+
 rows([['Chosen','Only the items you pick'],['Anything','Every item, shared with other sides that fit'],['The rest','Items no other side asks for'],['Overflow','Items that have a side, when that side is full'],['Closed','Nothing']])+
 ps('<b>Water first:</b> bring ice to a sorter. Set the side of the melter to Chosen: ice, and another side to Overflow, with a chest behind it. The chest only fills once the melter is full.','<b>An item that has no side waits,</b> and so does the belt behind it. Set one side to The rest to prevent that.','A <b>filter hatch</b> is an output hatch with a list: only the chosen items, or all but the chosen ones. Use it to take one thing out of a mixed chest.','A <b>priority merger</b> lets the side you choose go first. The other belts only get the gaps. Use it to spend what your own mines bring before the stock in a chest.','Sorters, filter hatches and priority mergers use 0.2 kW each from the base, also outside. Without power, they hold their items. Splitters and plain mergers need no power.')},
{t:'Air and pressure',ic:'o2gen',k:'air oxygen o2 pressure bar breathe breathing atmosphere vent generator airlock leak',h:
 ps('An oxygen generator fills the base. It needs power, a water tank, and a pipe between the two. Below 0.5 bar you cannot breathe and crops wither.')+
 rows([['Pressure you can set','0.5 to 1.2 bar'],['Growing at 0.5 / 1.0 / 1.2 bar','90% / 100% / 104%'],['Airlock trip at 1.0 bar','3.4 s, 1 kWh'],['With the quick airlock','1.7 s'],['If the generator stops at 1.0 bar',`About ${Math.round(Math.log(2)/LEAK/60)} minutes of air`]])+
 ps('Lower pressure makes the airlock faster and cheaper. More rooms take longer to fill.')},
{t:'Suit air and passing out',ic:'o2',k:'respawn bed wake suit oxygen o2 air breathe die death dead faint pass out rescue lose tank survive outside',h:
 ps('Outside, your suit holds 90 seconds of air, or 180 with the bigger air tank. It refills in about 4 seconds in the rocket, the shelter or a base with air.',
 'A warning tells you when you have just enough left to walk home. At zero you do not pass out at once: the view turns black over 8 seconds, and any place with air saves you. Too late? You wake up in your bed if you have one in a base with air. Otherwise in the shelter or the lander, then at the landing pad, and else on the floor of your base. You lose 10% of your coins (50 at most) and what is loose in your backpack: ore, parts, crops, packs, panels, cables and chests. Gear, furniture and the basic machines stay with you.')},
{t:'Water and ice',ic:'melt',k:'water ice melt melter tank tanks more storage capacity second separate join connect chain network pipe drink irrigation supply',h:
 ps('Mine ice and put it in the ice melter. One ice becomes 2 water in 4 seconds. The melter needs power and a pipe to the water tank.')+
 rows([['One water tank','12, then 24 and 48 from the shop'],['Tanks joined by pipes','Act as one bigger tank, like batteries on a cable'],['Tanks without a pipe between them','Keep their own water'],['Watering a bed','1 water, lasts a minute, from the nearest tank that has some'],['Oxygen generator','1 water per 20 s while filling']])+
 ps('An ice mining rig with belts brings ice to the melter without you.')},
{t:'How crops grow',ic:'lettuce',k:'crop crops plant plants farm farming grow growing garden bed seed harvest water light wither withering lamp food',h:
 rows(KEYS.map(k=>[CROPS[k].n,`${CROPS[k].time} s, seed ${CROPS[k].cost}, sells for ${CROPS[k].sell}`]))+
 ps('A plant grows only with water, light and at least 0.5 bar of air. One watering lasts a minute. At night the lamp over the bed uses power.',
 'Without air a plant starts to wither at once and is lost after 3 minutes. Without water or light it first waits a minute. Fix the problem and it recovers.','A greenhouse grows 50% faster by day.')},
{t:'Research and science packs',ic:'lab',k:'research science pack packs lab study technology tech tree unlock tier field advanced deep space',h:
 ps('Carry packs to the research station in your backpack and pick a project. Each pack takes 4 seconds of study, and the station needs power all that time.')+
 rows([['Tier 1','Field packs'],['Tier 2','Field and tech packs'],['Tier 3','Tech and advanced packs'],['Tier 4','Advanced and deep space packs']])+
 ps(`There are ${Object.keys(TECH).length} projects in five branches: Farming, Industry, Power, Logistics and Base.`)},
{t:'Earning coins',ic:'coin',k:'coin coins money credits cash earn sell selling trade shop buy price rocket ship export',h:
 ps('The landing pad goes on any free ground outside, 88 by 48 steps with room for the delivery crate. {Right-click|Press and hold} it to move it: the rocket and a waiting crate come along.','Sell crops: load them at the landing pad and launch the rocket. You are paid when it lands again, about 17 seconds later.','Spend coins on seeds and, at the shop terminal, on:')+
 rows(SHOP.filter(s=>s.length>1).map(s=>[s[1],s[3].join(', then ')+' coins']))},
{t:'While you are away',ic:'bulb',k:'offline away close closed afk idle pause absent return welcome back catch up',h:
 ps('When you come back, the game catches up on at most 8 hours. Machines, prints, research and crops continue as long as there is power, and the rover keeps harvesting and selling.','Plants do not wither while you are away, and your suit uses no air.','Pausing stops everything.')},
{t:'Saving your farm',ic:'note',k:'save saving load slot slots backup code export import browser device transfer lost',h:
 ps('The game saves by itself in one of three slots. To move a farm or keep a backup, open Settings and press Copy code, then keep that text somewhere safe. Load code brings it back.','Farms from an older version may not open. They stay in their slot until you replace them.')},
{t:'Controls',ic:'gear',k:'control controls key keys keyboard shortcut shortcuts mouse touch button zoom hotkey tap click',h:
 `{${ps('Click to walk or use. Right-click for options. Drag the ground to look around, scroll to zoom.')+rows([['E','Backpack'],['N','Map'],['P','Power'],['H','Handbook'],['B','Walk to the shop'],['M','Sound on or off'],['1 2 3','Pick a seed'],['R','Turn a belt'],['Enter','Confirm a move'],['Esc','Close, stop or pause'],['Shift-click','Send a whole stack'],['Right-click a stack','Take half']])}`+
 `|${ps('Tap to walk or use. Press and hold for options. Drag the ground to look around, pinch to zoom.','Tap an item and then a slot to move it, or drag it. Tap an icon at the top for details.')}}`}];}

// ---------- facts about one item ----------
const list=c=>Object.keys(c).map(k=>`${c[k]} ${ITEMN[k]}`).join(', ');
// everything whose recipe asks for k
export function usedIn(k){const l=RECIPES.filter(r=>r[3].some(c=>c[k])).map(r=>{const n=[...new Set(r[3].map(c=>c[k]).filter(Boolean))];return `<span>${ic(r[0]==='beds'?'bed':r[0]==='brush'?'gear':r[0])}${r[1]} <small>${n.length>1?Math.min(...n)+' to '+Math.max(...n):n[0]}</small></span>`;});return l.length?`<h4>Used in</h4><div class="cost">${l.join('')}</div>`:'';}
export function rawCost(c){return Object.keys(c).some(k=>FROM[k])?`<p class="note">From raw ore: ${list(rawOf(c))}.</p>`:'';}
const facts=()=>({solar:'Makes 6 kW in full sun. Stands outside and needs a cable.',solar2:'Makes 15 kW in full sun. Stands outside and needs a cable.',bat:`Stores ${BATC} kWh. Stands outside and needs a cable.`,bat2:'Stores 200 kWh. Stands outside and needs a cable.',rtg:'Makes 12 kW day and night. Needs a cable.',rtg2:'Makes 30 kW day and night. Needs a cable.',cable:'Stays in hand after each link until you run out or press Done. The dotted circle shows how far one cable goes: about two rooms. Move something too far and its cables turn red and carry no power.',pole:'Joins cables to cover a longer distance.',bike:'Makes 12 kW while you pedal.',
lab:'Uses 15 kW while studying.',o2gen:`Uses ${O2KW} kW while filling the base. Needs a pipe from the water tank.`,melt:'Uses 6 kW. One ice becomes 2 water. Needs a pipe to the water tank.',wtank:'Holds 12 water. Tanks joined by pipes act as one bigger tank, others keep their own water. A tank you pick up keeps its water for the next tank you place. A shop upgrade doubles every tank.',rover:'Uses 4.8 kW.',miner:'Uses 3 kW while digging and brings up one ice every 6 seconds.',drip:'Uses 0.6 kW for each bed.',airtank:'Raises suit air from 90 to 180 seconds. Wear it to use it.',ipick:'Mines ore in 0.8 seconds instead of 1.6. Wear it to use it.',cargo:'The hopper holds 16 slots.',hop2:'Raises the hopper to 32 slots.'});
export const fact=id=>{const m=MACH[id]||MACH[id.replace(/^x/,'')],f=facts()[id]||(m?`Uses ${m.kw} kW while working, ${m.t} s for each item. Takes ${m.takes}.`:id==='xprinter'?'Uses 72 kW while printing.':'');return (f?`<p>${f}</p>`:'')+(STK[id]>1?`<p>One print gives ${STK[id]}.</p>`:'');};

// ---------- search ----------
const STOP=new Set('a an and are be can do does for from how i in into is it my of on or that the this to what when where which who why with you your get find'.split(' '));
// other words people try, and the ones the handbook uses
const SYN={electricity:'power',energy:'power',electric:'power',oxygen:'air',o2:'air',money:'coin',credit:'coin',cash:'coin',food:'crop',vegetable:'crop',inventory:'backpack',bag:'backpack',craft:'print',crafting:'print',smelter:'furnace',generator:'power',spaceship:'rocket',lander:'rocket',hotkey:'control',steel:'iron',aluminium:'titanium',lamp:'light'};
const stem=w=>w.length>4&&w.endsWith('ies')?w.slice(0,-3)+'y':w.length>3&&/[^su]s$/.test(w)?w.slice(0,-1):w;
const toks=s=>(String(s).toLowerCase().match(/[a-z0-9.]+/g)||[]).map(w=>stem(w.replace(/^\.+|\.+$/g,''))).filter(Boolean);
const text=h=>String(h).replace(/<\/span>(?=<(?:span|b)>)/g,', ').replace(/<[^>]*>/g,' ').replace(/&[a-z#0-9]+;/g,' ').replace(/\s+/g,' ').trim();
// edit distance, given up on above max; swapped neighbours count as one
function dist(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;let p2=null,p=Array.from({length:b.length+1},(_,i)=>i);for(let i=1;i<=a.length;i++){const c=[i];for(let j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));if(p2&&i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])c[j]=Math.min(c[j],p2[j-2]+1);}p2=p;p=c;}return p[b.length];}
const cache=new Map();
function indexed(e,sec){const key=sec+'\n'+e.t+'\n'+e.h;let x=cache.get(key);if(!x){if(cache.size>600)cache.clear();const body=text(e.h);x={title:toks(e.t),key:toks((e.k||'')+' '+(e.al||'')),kind:toks((e.q||'')+' '+sec),body:toks(body),text:body};cache.set(key,x);}return x;}
// how well one word fits a page, best field first: name, keywords, text, kind of page
function fit(w,x){if(x.title.includes(w))return 100;const pre=w.length>1,p=l=>pre&&l.some(t=>t.startsWith(w));if(p(x.title))return 60;if(x.key.includes(w))return 45;if(p(x.key))return 25;const n=x.body.filter(t=>t===w).length;if(n)return 6+Math.min(n,4);if(p(x.body))return 4;return x.kind.includes(w)?2:0;}
const best=(w,x)=>{const a=fit(w,x),s=SYN[w]&&fit(SYN[w],x)*.7;return s&&s>=17&&s>a?s:a;};

// pages: [[section, entry]]. Gives the pages about the words, the pages that only mention them, and what was read instead of a typo
export function search(q,pages){const all=toks(q);let words=all.filter(w=>!STOP.has(w));if(!words.length)words=all;const px=pages.map(([sec,e])=>({sec,e,x:indexed(e,sec)}));if(!words.length)return{main:[],more:[],words,fixed:null,partial:false};
let fixed=null;words=words.map(w=>{if(w.length<4||px.some(p=>best(w,p.x)>0))return w;let b=null,bd=w.length>6?3:2;for(const p of px)for(const t of [...p.x.title,...p.x.key])if(t.length>3){const d=dist(w,t,bd-1);if(d<bd){bd=d;b=t;}}if(b)fixed=true;return b||w;});
if(fixed)fixed=words.join(' ');
const phrase=words.join(' ');let hits=[];for(const p of px){const f=words.map(w=>best(w,p.x)),n=f.filter(v=>v>0).length;if(!n)continue;const top=Math.max(...f),title=p.x.title.join(' ');
let s=f.reduce((a,b)=>a+b,0)/words.length;if(title===phrase)s+=120;else if(title.startsWith(phrase))s+=25;else if(words.length>1&&title.includes(phrase))s+=20;if(top>=60)s+=20/p.x.title.length;if(top>=25)s+=p.e.boost||0;hits.push({...p,s,n,top});}
const full=hits.filter(h=>h.n===words.length&&h.top>2),partial=!full.length;hits=partial?hits.filter(h=>h.top>=25&&h.n===Math.max(...hits.map(a=>a.n))):full;hits.sort((a,b)=>b.s-a.s);
const cut=Math.max(12,(hits[0]?.s||0)*.2);let main=hits.filter(h=>h.s>=cut).slice(0,12);if(!main.length)main=hits.slice(0,8);return{main,more:hits.filter(h=>!main.includes(h)).slice(0,20),words,fixed,partial};}

// one line from the page around the first word found, with the words marked
export function snippet(hit,words,esc){const t=hit.x.text;if(!t)return'';const re=new RegExp('\\b('+words.map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')[a-z]*','gi'),m=re.exec(t);let a=m?Math.max(0,m.index-30):0;if(a){const sp=t.indexOf(' ',a);a=sp<0||sp>m.index?m.index:sp+1;}
let s=t.slice(a,a+100);const cut=a+100<t.length;if(cut)s=s.slice(0,Math.max(60,s.lastIndexOf(' ')));re.lastIndex=0;let out='',i=0,k;while((k=re.exec(s))){out+=esc(s.slice(i,k.index))+'<mark>'+esc(k[0])+'</mark>';i=k.index+k[0].length;}return(a?'… ':'')+out+esc(s.slice(i))+(cut?' …':'');}
