// js/data.js - Little Moon Farm: static game data: items, recipes, research, crops, shop, sprites and derived lookups
import { supplyOf, waterIn } from './water.js';
import { chestBox } from './chests.js';
import { currentCrate } from './salvage.js';
import { artOf, driveName, isDrive } from './digital.js';
import { isGarden, spot, supports } from './plots.js';
import { automationSprites } from './farm-automation-art.js';
import { farmcartSprites } from './farmcart-art.js';
import { farmSprites } from './farm-art.js';
import { gasSprites } from './gas-art.js';
import { kitchenSprites } from './kitchen-art.js';
import { seedSprites } from './seed-art.js';
import { gm } from './state.js';
import { BATKEEP, PODFURN, energyText, powerText } from './units.js';
import { CYCLE, DAY, DUSK, timeText } from './time.js';
import { T, gxOf, gyOf, owned } from './world.js';
import { isGreen } from './rooms.js';
import { orchardSprites } from './orchard-art.js';
import { COZY, cozySprites } from './cozy.js';
import { piped, pod } from './sim.js';
import { infoOf, trunkCar } from './vehicles.js';
import { extra, linkState, printLink, wanted } from './mach-link.js';


// ---------- data ----------
// The place of a crop in this list is also its number key, so add new ones at the end
// time: seconds from seed to harvest. again: the plant stays after a harvest and has new fruit after this many seconds, for as long as it lives
// deep: a root. It needs deep soil, so no pot, and grows faster in a deep bed (slowOf in plots.js)
// held: takes this part of the time on a place with a plant support (slowOf in plots.js). vine: grows only there (cropWhy in plots.js)
// small: grows at full speed in little soil too (slowOf in plots.js). gives: what comes back on a plant that stays, when that is no fruit. one: its name for a single plant
// tree: one tree that only grows in a tree bed (tree in SOIL, plots.js), and nothing else grows there. yield: how many of it one plant gives at a harvest, when that is more than one: read it through yieldOf()
export const CROPS={lettuce:{n:'Lettuce',cost:2,sell:6,time:45},potato:{n:'Potato',cost:5,sell:16,time:120,deep:1},strawberry:{n:'Strawberry',cost:12,sell:42,time:280,again:360},herbs:{n:'Herbs',one:'Herb',cost:6,sell:8,time:120,again:120,small:1,gives:'leaves'},carrot:{n:'Carrot',cost:4,sell:13,time:90,deep:1},tomato:{n:'Tomato',cost:15,sell:26,time:240,again:240,held:.8},grapes:{n:'Grapes',one:'Grape',cost:40,sell:72,time:600,again:480,vine:1},wheat:{n:'Wheat',cost:3,sell:14,time:150},apple:{n:'Apples',one:'Apple',cost:60,sell:28,time:900,again:480,gives:'apples',tree:1,yield:3}};

export {CYCLE,DAY,DUSK};
export const KEYS=Object.keys(CROPS);
// what the kitchen makes, with its price. They grow nowhere, so they are no crops; see xkitchen in machines.js
export const FOODS={jam:105,juice:180,sauce:65,flour:36};
// everything Earth buys, and what it pays for one. Anything about the hold of the rocket asks these two, never CROPS
export const SELLS=[...KEYS,...Object.keys(FOODS)],sellOf=k=>CROPS[k]?.sell??FOODS[k]??0;
// a crop in words after a number, such as 2 strawberries
export const severalOf=k=>({strawberry:'strawberries',tomato:'tomatoes'})[k]||CROPS[k].n.toLowerCase();
// every crop has seeds as an item of their own: 'lettuce' has 'seedLettuce'. One crop is worth SEEDS_PER of them, also when a plant is harvested as seeds
export const SEEDS_PER=3,seedOf=k=>'seed'+k[0].toUpperCase()+k.slice(1),SEEDS=KEYS.map(seedOf),cropOf=k=>KEYS[SEEDS.indexOf(k)];

// a line is [id, name, text, price of each step]. A crate also has what is in it, and the project that teaches how to make that: the shop only shows it after that project, and it can be ordered again and again
export const SHOP=[
['Base'],
['pack','Bigger backpack','Carry more in one trip.',[100,280]],
['boots','Springy boots','Walk a good bit faster.',[120]],
['tank','Bigger water tanks','Every water tank holds twice as much.',[90,260]],
['lock','Quick airlock','Suit up in half the time.',[180]],
['Supply crates'],
['cmetal','Metal crate','16 iron plates and 16 copper ingots.',[150],{ironbar:16,copperbar:16}],
['ctitan','Titanium crate','8 titanium alloy.',[400],{talloy:8},'press'],
['cfuel','Fuel crate','2 fuel pellets.',[600],{pellet:2},'centrifuge'],
['Cozy things'],
['lights','Fairy lights','They do nothing. They are lovely.',[60]],
['rug','Woven rug','A soft spot indoors.',[90]],
['cat','Moon cat','Naps professionally.',[400]],
['jukebox','Jukebox','Press it for the next song.',[600]],
['aquarium','Aquarium','Three fish. They like to be fed.',[1500]],
['telescope','Telescope','For looking at Earth, and the rest.',[2500]],
['statue','Golden astronaut','A statue of you. It is worth every coin.',[10000]]];
export const up=k=>gm.S.up[k]||0,beds=()=>4+up('beds'),bagCap=()=>[4,8,16][packLvl()],CORE=20,BATC=60,stores=o=>o.k==='bat'||o.k==='shelter',capOf=o=>o.k==='shelter'?CORE:o.big?200:BATC,
// the rooms hold 20 kWh of their own; so does the shelter, and so does the lander before there is either
coreCap=()=>gm.S.rooms.length||!gm.S.objs.some(o=>o.k==='shelter')?CORE:0,powerCap=()=>coreCap()+gm.S.objs.reduce((a,o)=>a+(stores(o)&&gm.LINK.has('g'+o.id)?capOf(o):0),0),
// what a battery keeps of the power that goes in. The rest is lost while charging, so all that is stored can be used. The stores built into the base and the shelter lose nothing
keptIn=o=>o.k==='bat'?BATKEEP:1,
// for stores that fill evenly, with what is built in as own: how much of the power they keep together, and which part of it goes into one of them
keepAll=(l,own=0)=>{let cap=own,takes=own;for(const o of l){cap+=capOf(o);takes+=capOf(o)/keptIn(o);}return takes?cap/takes:1;},partIn=(o,cap,keep)=>capOf(o)/keptIn(o)*keep/cap,
baseKeep=()=>keepAll(gm.S.objs.filter(o=>stores(o)&&gm.LINK.has('g'+o.id)),coreCap()),
// what is stored after kwh came in (+) or went out (-)
storeAfter=(e,kwh,cap,keep)=>Math.max(0,Math.min(cap,e+(kwh>0?kwh*keep:kwh))),
wired=id=>gm.LINK.has(id)||!!gm.podNet&&gm.podNet.includes(id),podOff=()=>gm.podNet?gm.B.off:gm.lampsOff,podPace=()=>gm.podNet?gm.B.pace:gm.pace;

export const kindOf=o=>o.k+(o.big?'2':''),asObj=n=>({...n,k:n.k.replace('2',''),big:n.k.endsWith('2')?1:0}),isRoom=k=>k==='room'||k==='green'||k==='tube'||k==='gtube'||k==='bigdome';

// sun on a panel: fades in after sunrise, out before nightfall, and is 0 all night
export const sunOn=dl=>Math.max(0,2*dl-1);

export const genOf=(o,dl)=>o.k==='shelter'?.05:o.k==='rtg'?(o.big?.5:.2):o.k==='solar'?.1*(o.big?2.5:1)*sunOn(dl)*(1-.55*(o.dust||0)):0;

export const heatCap=()=>up('heat')*120,mode=v=>v===1||(v===2&&daylight()>.5),live=k=>mode(gm.S.sw[k]);

// upgrades you wear, and the slot each one goes in
export const GEAR={pack:'back',pack2:'back',airtank:'air',ipick:'tool',boots:'feet'},GSLOT={back:['Backpack','pack'],air:['Air tank','airtank'],tool:['Tool','ipick'],feet:['Boots','boots']};

export const FURNI={wtank:'wtank',o2gen:'o2gen',press:'press',centrifuge:'centrifuge',furnace:'furnace',grinder:'grinder',printer:'print',term:'term',melt:'melt',cot:'cot',shelf:'shelf',bike:'bike',lab:'lab',rug:'rug',bed:'bed',door:'lock',cat:'cat',lights:'lights'};

export const worn=k=>gm.S.worn[k]>0,packLvl=()=>worn('pack2')?2:worn('pack')?1:0,wornIn=z=>Object.keys(GEAR).find(k=>GEAR[k]===z&&worn(k)),keeps=k=>k==='shelter'||isGarden({k})||isDrive(k)||!!COZY[k]||!!FURNI[k]||!!GEAR[k]||INST.includes(k),crateItems=()=>gm.S.crate?String(gm.S.crate).split(','):[];

// item sizes in slots; machines do not stack, the rest stacks to 8 in the backpack and 64 elsewhere
export const DIM={garage:[3,2],gasbay:[3,2],shelter:[2,2],solar:[2,1],solar2:[2,2],bat2:[2,1],rtg2:[2,2],room:[2,2],green:[2,2],bigdome:[2,2],printer:[2,2]},ONE=[...Object.keys(COZY),"garage","gasbay","dctrl","drack","dterm","din","dout","dlink","disk1","disk4","disk16","disk64","xfurnace","xgrinder","xpress","xcentrifuge","xprinter",'xcompost','xseed','breeder','picker','sower','xkitchen','farmcart','farmpc','gaspc',"chest", "locker", "vault", "silo",'shelter','slim','pot','deepbed','treebed','glight','gshelf','watertray','wrecycle','pad','drip','drip2','miner','orerig','brush','cargo','hop2','gtank','gtankl','gtanks','lining','panes','gvalve','gpump','electrolyser','fuelcell','liquefier','cryotank','cryotankl','scrubber','injector','injectora','gvent','gfilter','gmixer','xgasfurnace','wtank','o2gen','press','centrifuge','furnace','grinder','beacon','wbeacon','wterm','term','melt','cot','shelf','bike','lab','aicomp','rug','bed','door','cat','lights','solar','solar2','bat','bat2','rtg','rtg2','room','green','bigdome','printer','airtank','ipick','boots','pack','pack2'];

export const dim=k=>DIM[k]||[1,1],cellsOf=k=>dim(k)[0]*dim(k)[1],maxN=(k,b)=>ONE.includes(k)||isDrive(k)?1:b==='bag'?8:64,usedCells=(o,b)=>Object.keys(o).reduce((a,k)=>a+Math.ceil((o[k]||0)/maxN(k,b))*cellsOf(k),0);

export const ICEBOX={get ice(){return gm.S.ice;},set ice(v){gm.S.ice=v;}};

const outN=o=>Math.max(8,Math.ceil(usedCells(o,'x')/4)*4);
export const anyItem=k=>!isDrive(k),BOX={chest:chestBox,trunk:{o:()=>trunkCar()?.items||{},get l(){const k=trunkCar()?.k||'buggy';return k==='buggy'?'trunkInv':'trunkInv_'+k;},w:()=>4,n:()=>infoOf(trunkCar()||{k:'buggy'}).trunk,ok:k=>!!trunkCar()&&anyItem(k)},bag:{o:()=>gm.S.bag,l:'inv',w:()=>packLvl()?4:2,n:()=>bagCap(),ok:()=>true},hop:{o:()=>gm.S.hop,l:'hopInv',w:()=>8,n:()=>hopCap(),ok:anyItem},
hold:{o:()=>gm.S.hold,l:'holdInv',w:()=>8,n:()=>Math.max(8,Math.ceil(usedCells(gm.S.hold)/8)*8),ok:k=>SELLS.includes(k)},// what the base printer has to work with
stock:{o:()=>gm.S.mat,l:'matInv',w:()=>4,n:()=>8,ok:anyItem},salv:{o:()=>currentCrate()?.items||{},get l(){return 'salvGrid'+gm.crateId;},w:()=>4,n:()=>outN(currentCrate()?.items||{}),ok:()=>false},
// the lander's cargo (only the starter kit can go back in, since the backpack holds one of the two) and the shelter's own storage, printer tray and furnace
cargo:{o:()=>gm.S.cargo,l:'cargoInv',w:()=>4,n:()=>8,ok:k=>k==='shelter'||k==='printer'},sh:{o:()=>gm.S.sh.mat,l:'shInv',w:()=>4,n:()=>8,ok:anyItem},shout:{o:()=>gm.S.sh.out,l:'shoutInv',w:()=>4,n:()=>outN(gm.S.sh.out),ok:()=>false},shfurn:{o:()=>gm.S.sh.fin,l:'shfinInv',w:()=>1,n:()=>1,most:()=>PODFURN.most,ok:k=>BOX.furn.ok(k)},shfout:{o:()=>gm.S.sh.fout,l:'shfoutInv',w:()=>4,n:()=>outN(gm.S.sh.fout),ok:()=>false},
out:{o:()=>gm.S.out,l:'outInv',w:()=>4,n:()=>outN(gm.S.out),ok:()=>false},gear:{o:()=>gm.S.worn,v:1,g:1,ok:k=>!!GEAR[k]},melt:{o:()=>ICEBOX,l:'meltInv',w:()=>1,n:()=>1,ok:k=>k==='ice'},furn:{o:()=>gm.S.fin,l:'finInv',w:()=>1,n:()=>1,ok:k=>['iron','copper','qsand','silicon'].includes(k)},grind:{o:()=>gm.S.gin,l:'ginInv',w:()=>1,n:()=>1,ok:k=>['quartz','titanium','uranium'].includes(k)},press:{o:()=>gm.S.pin,l:'pinInv',w:()=>1,n:()=>1,ok:k=>k==='tipow'||k==='uenr'},cent:{o:()=>gm.S.cin,l:'cinInv',w:()=>1,n:()=>1,ok:k=>k==='upow'},fout:{o:()=>gm.S.fout,l:'foutInv',w:()=>4,n:()=>outN(gm.S.fout),ok:()=>false},gout:{o:()=>gm.S.gout,l:'goutInv',w:()=>4,n:()=>outN(gm.S.gout),ok:()=>false},pout:{o:()=>gm.S.pout,l:'poutInv',w:()=>4,n:()=>outN(gm.S.pout),ok:()=>false},cout:{o:()=>gm.S.cout,l:'coutInv',w:()=>4,n:()=>outN(gm.S.cout),ok:()=>false}};

// how many more of an item fit (the grid sorts itself when that is needed)
export function fitN(k,b='bag'){if(BOX[b].v)return 1e6;const o=BOX[b].o(),n=o[k]||0,m=maxN(k,b),most=BOX[b].most?.()??Infinity;return Math.min(Math.max(0,most-n),Math.ceil(n/m)*m-n+Math.max(0,Math.floor((BOX[b].n()-usedCells(o,b))/cellsOf(k)))*m);}

export const overlaps=(l,x,y,w,h)=>l.filter(s=>{const [a,b]=dim(s.k);return s.x<x+w&&x<s.x+a&&s.y<y+h&&y<s.y+b;});
export const canDoff=(k,b)=>GEAR[k]!=='back'||usedCells(gm.S.bag,'bag')+(b==='bag'?1:0)<=4,FULL='You carry too much for a smaller backpack. Store some first.';
// what a slot holds, shown beside the cursor
export const INFO={...Object.fromEntries(Object.keys(COZY).map(k=>[k,COZY[k].info])),gtank:'Place it inside your base and join it with gas pipes. It holds 100 units.',gtankl:'Place it outside, close to your base, and join it with gas pipes. It holds 500 units.',gtanks:'Place it outside, close to your base, and join it with gas pipes. It holds 2,000 units.',lining:'Goes inside a gas furnace: open its window and press Install.',panes:'Goes on a large glass dome: open the menu of its floor and press Reinforce.',electrolyser:'Place it inside. Join it to a water tank with a water pipe, and each outlet to a gas tank of its own.',fuelcell:'Place it inside. Join a hydrogen tank, an oxygen tank and, with a water pipe, a water tank.',liquefier:'Place it inside. Join its gas inlet to a tank of hydrogen or oxygen, and its cold outlet to a cryogenic tank.',scrubber:'Place it inside your base and join it to a gas tank for CO2. It needs no cable.',gaspc:'Place it anywhere inside your base. It needs no cable and no pipes: open it and add your rules.',injector:'Place it in a Greenhouse room or a large glass dome and join it to a tank of CO2. It needs no power.',injectora:'Place it in a Greenhouse room or a large glass dome and join it to a tank of CO2. Open it and choose the level.',cryotank:'Place it outside and give it a power cable. It holds 1,000 units of liquid hydrogen or liquid oxygen.',cryotankl:'Place it outside and give it a power cable. It holds 5,000 units of liquid hydrogen or liquid oxygen.',gvent:'Place it inside and join it to an oxygen tank with a gas pipe. No cable needed.',gvalve:'Place it inside, between two gas pipes. Closed, it keeps both sides apart.',gfilter:'Place it inside, between a mixture and an empty tank. Open it and choose which gas it takes out.',gmixer:'Place it inside. Join a hydrogen tank, an oxygen tank and an empty tank for the fuel mixture.',xgasfurnace:'Place it inside and join it to a tank of fuel mixture with a gas pipe. No cable needed.',gpump:'Place it inside. It moves gas from its inlet to its outlet. No cable needed.',gpipe:'Joins the ports of gas tanks and gas machines. It carries no water.',wrecycle:'Place it indoors and pipe it to a water tank. It gives back up to 40% of the water your plants take.',...Object.fromEntries(SEEDS.map(k=>[k,'Goes into the soil before you pay coins. An Automatic sower takes it too.'])),glight:'Place it indoors between your plants. No cable needed.',gshelf:'Place it inside your base. It holds two plants of the same crop.',watertray:'Place it inside your base. It waters itself from your tank.',xcompost:'Place it inside. Open it and choose the crop it may use.',xseed:'Place it inside. It makes 3 seeds of every crop you put in.',breeder:'Place it inside. Open it to improve a crop for good.',picker:'Place it inside, close to your plants. No cable needed.',sower:'Place it inside, close to your beds. Open it and choose a crop.',xkitchen:'Place it inside. It cooks strawberries, grapes, tomatoes or wheat.',jam:'Food. Sell it.',juice:'Food. Sell it.',sauce:'Food. Sell it.',flour:'Food. Sell it.',farmcart:'Place its dock inside, right beside a chest. No cable needed.',farmpc:'Place it inside. Open it, add crops to keep and connect your sowers.',plantfood:'For a growing plant: open the menu of its bed and press Plant food.',support:'Goes on a bed or slim planter: open its menu and press Add support.',tube:'A corridor between rooms. Choose its shape while placing.',gtube:'A corridor made of glass. Beds and planters in it grow 50% faster by day.',bigdome:'Place it against your base. It takes two by two rooms of open ground.',dlink:'Goes inside a printer or machine: open its window and press Install.',dctrl:'The heart of a data network. Every network needs exactly one.',dcable:'Joins two data devices. It carries no power.',drack:'Holds four data drives. Place it on the floor of your base.',din:'Belts bring items to the drives here, through an input hatch.',dout:'Belts take items from the drives here, through an output hatch.',dterm:'Shows everything on the drives. Take it out or put it in here.',disk1:'Put it in a drive rack. It holds 1,024 items.',disk4:'Put it in a drive rack. It holds 4,096 items.',disk16:'Put it in a drive rack. It holds 16,384 items.',disk64:'Put it in a drive rack. It holds 65,536 items.',garage:'Place it on open ground outside. It needs a cable.',gasbay:'Place it on open ground outside and join it to a hydrogen tank with a gas pipe. It needs no cable.',canister:'Fill it at a Gas hangar and take it along on a long trip.',canisterh:'Pour it into a gas buggy anywhere: open its trunk and press Use a canister.',shelter:'Place it on open ground. Air, storage, a printer and a furnace in one.',aicomp:'Goes in a side slot of the research station, for Tier 3 and 4 projects.',sci1:'For research.',sci2:'For research.',sci3:'For research.',sci4:'For research.',pad:'Place it on open ground outside.',slim:'Place it inside, along a wall or in a corridor.',pot:'Place it inside, in any small corner.',deepbed:'Place it inside. Carrots and potatoes grow faster in it.',treebed:'Place it inside a large glass dome. Only an apple tree grows in it.',apple:'Crop. Sell it.',drip:'Install it to water beds and planters.',drip2:'Install it so drip irrigation uses less water.',miner:'Place it on an ice patch.',orerig:'Place it beside an ore patch.',belt:'Carries items. Drag to lay it.',belt2:'A faster belt. Drag it over old belt to upgrade.',belt3:'A fast belt. Drag it over old belt to upgrade.',belt4:'The fastest belt. Drag it over old belt to upgrade.',hin:'Puts items from a belt into a machine or chest.',hout:'Takes items out of a machine or chest.',under:'Place an entrance, then an exit in line with it.',fout:'Takes out only the items you choose.',wpass:'Lets a belt through a wall.',split:'Shares one belt over up to three.',merge:'Joins belts, each in turn.',pmerge:'Joins belts. One side goes first.',sort:'Sends items the way you choose.',brush:'Install it to keep panels clean.',cargo:'Install it to get a hopper.',hop2:'Install it for twice the hopper slots.',lettuce:'Crop. Sell it, or study it.',potato:'Crop. Sell it, or study it.',strawberry:'Crop. Sell it, or study it.',herbs:'Crop. Sell it.',wheat:'Crop. Sell it.',ice:'Melts into water.',iron:'Ore. Smelt in the furnace.',copper:'Ore. Smelt in the furnace.',silicon:'Smelt into wafers.',quartz:'Grind into sand.',qsand:'Fire into glass in the furnace.',titanium:'Ore. Grind into powder.',uranium:'Ore. Grind into powder.',tipow:'Press into alloy.',upow:'Enrich in the centrifuge.',uenr:'Press into fuel pellets.',
ironbar:'Used for printing.',copperbar:'Used for printing.',glass:'Used for printing.',wafer:'Used for printing.',talloy:'Used for printing.',pellet:'Fuel for RTGs.',...Object.fromEntries(['steel','ceramic','rglass'].map(k=>[k,'Used for printing.'])),cable:'Connects power.',pipe:'Carries water.',airtank:'Wear it for more suit air.',ipick:'Wear it to mine faster.',boots:'Wear them to walk faster.',pack:'Wear it to carry more.',pack2:'Wear it to carry more.'};

export const cellOf=v=>{const [b,x,y]=v.split(',');return[b,BOX[b].v?x:+x,+y];};
export const hasPrinter=()=>crateItems().includes('printer')||made('printer')>0,canPlace=k=>!!FURNI[k]||INST.includes(k)||(k!=='cable'&&k!=='pipe'&&k!=='gpipe'&&k!=='dcable'&&!BELTS.includes(k)&&!/^sci|^disk|^dlink|^support$|^lining$|^panes$|^canister/.test(k)&&STK[k]>0);

export const leftIn=(b,k)=>(BOX[b].o()[k]||0)-(gm.hand&&gm.hand.b===b&&gm.hand.k===k?gm.hand.n:0);
export const bagCells=()=>usedCells(gm.S.bag,'bag'),bagN=()=>Object.values(gm.S.bag).reduce((a,b)=>a+b,0);

export const owns=k=>k==='lettuce'||up(k)>0;

// n: the plants that go in together (manyOf in plots.js). Lettuce is free for who cannot pay for all of them, so nobody gets stuck; a price is never paid in part
export const seedCost=(k,n=1,cr=gm.S.cr)=>k==='lettuce'&&cr<CROPS[k].cost*n?0:CROPS[k].cost*n;
// what planting n of crop k by hand takes: seeds of it from the backpack first, and coins for the others. have and cr: what there is
export const seedBill=(k,n=1,have=gm.S.bag[seedOf(k)]||0,cr=gm.S.cr)=>{const seeds=Math.min(n,Math.max(0,have));return{seeds,cost:seedCost(k,n-seeds,cr)};};

export function daylight(at=gm.S.t){const t=at%CYCLE,h=DUSK/2;if(t<h)return .5+t/DUSK;if(t<DAY-h)return 1;if(t<DAY+h)return 1-(t-DAY+h)/DUSK;if(t>CYCLE-h)return (t-CYCLE+h)/DUSK;return 0;}

// ---------- pixel sprites ----------
export const PAL={'q':'#f0a8d0','Q':'#fff0f8','s':'#8f7ad6','S':'#d8ccff','e':'#3fae8c','E':'#a8f0d4','t':'#9aa3c4','T':'#ffffff','u':'#7acb3e','U':'#e2ffb0','k':'#8a7f86','K':'#c0b4b6','j':'#554c5c','g':'#4f9a4a','G':'#86cf62','f':'#5b3f9e','d':'#2f6b3d','b':'#b07a45','B':'#d9a968','n':'#7a5030','r':'#d8434e','R':'#ff7d78','y':'#ffe08a','w':'#fff6e0','c':'#8fdcf2','C':'#4aa3d8','l':'#d9f7ff','o':'#ffb347','O':'#d97b2d'};

export const SPR={
bigdome:orchardSprites.bigdome,orchard:orchardSprites.orchard,treebed:orchardSprites.treebed,apple:orchardSprites.apple,
xcompost:farmSprites.xcompost,picker:automationSprites.picker,sower:automationSprites.sower,farmcart:farmcartSprites.farmcart,farmpc:farmcartSprites.farmpc, plantfood:farmSprites.plantfood,...kitchenSprites,
...Object.fromEntries([...SEEDS,'collectSeeds','xseed','breeding','breeder','seedSpeed','seedWater'].map(k=>[k,seedSprites[k]||orchardSprites[k]])),
factory:['.KKKKKK.','KyyyyyyK','KyKKKKyK','KyyoyyKK','KyyKKyyK','KyyyyyyK','.kkkkkk.','..k..k..'],
xfurnace:['..kkkk..','..k..k..','KKKKKKKK','KjjjjjjK','KjoyyojK','KjOooOjK','KKKKKKKK','.k....k.'],
xgrinder:['.KKKKKK.','..KQqK..','...KK...','wwwwwwww','wjKjjKjw','wjjKKjjw','wwwwwwww','.k....k.'],
xpress:['KKKKKKKK','.k.kk.k.','.k.kk.k.','.kKKKKk.','.k....k.','.koooOk.','KKKKKKKK','kkkkkkkk'],
xcentrifuge:['........','..KKKK..','.KuUUuK.','KKKKKKKK','wjjjjjjw','wjUjjkjw','wwwwwwww','.k....k.'],
xprinter:['KKKKKKKK','K..oo..K','K..oo..K','K...y..K','K..cc..K','K.cccc.K','kkkkkkkk','kGkkkkkk'],
chest:['........','.wwyyyy.','yooBoooy','jjjjjjjj','jtbyybtj','jObjjbOj','.jkkkkj.','.jj..jj.'],
locker:['.tttttt.','lccccccc','jjjjjjjj','jcCjCcCj','jCwywCCj','jCkjkCCj','jccjccCj','.jj..jj.'],
vault:['.tttttt.','tGGGGGGg','jjjjjjjj','jGdttdgj','jgtwwtgj','jgdttdgj','jGGggGgj','.jj..jj.'],
silo:['..tttt..','.lSSSSs.','tsjjjjst','jSSssSsj','jtjyyjtj','jsjjjjsj','jtsssssj','.jj..jj.'],
pause:['........','.KK..KK.','.KK..KK.','.KK..KK.','.KK..KK.','.KK..KK.','.KK..KK.','........'],
shelter:['.....K..','..wwww..','.wTTwww.','wyyKKwcw','OOOKKOOO','wwwKKwww','.wwKKww.','..kkkk..'],
sci1:['...ww...','...KK...','...KK...','..KGGK..','.KGGGGK.','KGGGGGGK','KggggggK','.KKKKKK.'],
sci2:['...ww...','...KK...','...KK...','..KccK..','.KccccK.','KccccccK','KCCCCCCK','.KKKKKK.'],
sci3:['...ww...','...KK...','...KK...','..KSSK..','.KSSSSK.','KSSSSSSK','KssssssK','.KKKKKK.'],
sci4:['...ww...','...KK...','...KK...','..KyyK..','.KyyyyK.','KyyyyyyK','KooooooK','.KKKKKK.'],
pad:['........','...yy...','..KKKK..','.KooooK.','KoKKKKoK','KooooooK','.KKKKKK.','........'],
drip2:['..yyyy..','...OO...','KKKwwKKK','kkkCCkkk','...c....','..clC.GG','..ccC.Gg','...C.g..'],
drip:['KKKKKKKK','.k.k.k.k','.c...c..','...c...c','.c...c..','........','nnnnnnnn','nbnbnbnb'],

dctrl:['.KKKKKK.','KjjjjjjK','KjSSSSjK','KjSttSjK','KjSttSjK','KjSSSSjK','KjyjjGjK','KKKKKKKK'],
din:['...GG...','...GG...','kkGGGGkk','kjjGGjjk','kjssssjk','kjsSSsjk','kjssssjk','kkkkkkkk'],
dout:['kkkkkkkk','kjssssjk','kjsSSsjk','kjssssjk','kjjoojjk','kkooookk','...oo...','...oo...'],
dterm:['KKKKKKKK','KjjjjjjK','KjSSyGjK','KjSsyGjK','KjjjjjjK','KKKKKKKK','..kSSk..','.kkkkkk.'],
dlink:['kkkkkk..','kjjjjk..','kjSSjkss','kjsSjk.s','kjjjjkss','kkkkkk..','.k..k...','........'],
dcable:['ss......','sS......','.t......','.t...tt.','.t..t..t','..tt...t','......ss','......sS'],
drack:['KKKKKKKK','KjjjjjjK','KjCCCgjK','KjjjjjjK','KjCCCgjK','KjjjjjjK','KjCCCojK','KKKKKKKK'],
disk1:['.kkkkkk.','.kKKKKk.','.kKjjKk.','.kKjjKk.','.kKKKKk.','.kKKKKk.','.kjjjjk.','.kkkkkk.'],
disk1f:['.CCCCCC.','.CKKKKC.','.CKccKC.','.CKccKC.','.CKKKKC.','.CKKKKC.','.CgjjjC.','.CCCCCC.'],
disk4:['.kkkkkk.','.kKKKKk.','.kKjjKk.','.kKjjKk.','.kKKKKk.','.kjjKKk.','.kjjjjk.','.kkkkkk.'],
disk4f:['.gggggg.','.gKKKKg.','.gKGGKg.','.gKGGKg.','.gKKKKg.','.gGGKKg.','.ggjjjg.','.gggggg.'],
disk16:['.kkkkkk.','.kKKKKk.','.kKjjKk.','.kKjjKk.','.kKKKKk.','.kjjjKk.','.kjjjjk.','.kkkkkk.'],
disk16f:['.ssssss.','.sKKKKs.','.sKSSKs.','.sKSSKs.','.sKKKKs.','.sSSSKs.','.sgjjjs.','.ssssss.'],
disk64:['.kkkkkk.','.kKKKKk.','.kKjjKk.','.kKjjKk.','.kKKKKk.','.kjjjjk.','.kjjjjk.','.kkkkkk.'],
disk64f:['.OOOOOO.','.OKKKKO.','.OKyyKO.','.OKyyKO.','.OKKKKO.','.OyyyyO.','.OgjjjO.','.OOOOOO.'],
orerig:['...KK...','..KccK..','.K.TT.K.','.K.TT.K.','KKKKKKKK','K..tt..K','Kc.tt.cK','k...t..k'],
miner:['...oo...','..oKKo..','.K.cc.K.','.K.cc.K.','.K.ll.K.','OOOOOOOO','Ok.ll.kO','k..cc..k'],
hin:['tjkkkkjt','GjkyykjG','gyyyyyyg','jGyyyyGj','jgGyyGgj','tjgjjgjt','GGGjjGGG','jggggggj'],
hout:['jooooooj','ywBBBBwy','OjjjjjjO','OjkyykjO','jyyyyyyj','.jyyyyj.','..jyyj..','...jj...'],
fout:['jooooooj','yjjjjjjy','OccllccO','OjccccjO','.jCccCj.','..jccj..','..jccj..','...jj...'],
pmerge:['ktjGGjtk','tsjGGjst','jjkttkjj','ttkkkktt','GGjyyjtt','jjyyyyjj','tsjyyjst','ktjyyjtk'],
under:['tkttttkt','tkykkykt','tjoyyojt','OkkookkO','ojjjjjjo','yjjjjjjy','yyOooOyy','jOOooOOj'],
wpass:['tjjkkjjt','wtjkkjtw','tjykkyjt','kjyyyyjk','kjjyyjjk','tjkjjkjt','wtjkkjtw','tjjkkjjt'],
split:['ktjttjtk','tCjttjCt','jcjCCjcj','lclwwlcl','lclwwlcl','jcjccjcj','tCjccjCt','ktjlljtk'],
merge:['ktjttjtk','tsjttjst','jjkttkjj','ttkkkktt','ttjSSjtt','jjSSSSjj','tsjSSjst','ktjSSjtk'],
sort:['ktjttjtk','tojttjot','jjjjjjjj','yyjwwjoo','yyjwwjoo','jjjjjjjj','tojyyjot','ktjyyjtk'],
belt2:['cccccccc','jjjjjjjj','y..y..y.','.y..y..y','y..y..y.','jjjjjjjj','cccccccc','........'],
belt3:['GGGGGGGG','jjjjjjjj','y..y..y.','.y..y..y','y..y..y.','jjjjjjjj','GGGGGGGG','........'],
belt4:['ssssssss','jjjjjjjj','y..y..y.','.y..y..y','y..y..y.','jjjjjjjj','ssssssss','........'],
belt:['kkkkkkkk','jjjjjjjj','y..y..y.','.y..y..y','y..y..y.','jjjjjjjj','kkkkkkkk','........'],
brush:['......bb','.....bb.','....bb..','...bb...','.KKKK...','.KKKK...','.yyyy...','.y.y.y..'],
wtank:['..KKKK..','.KllllK.','.KccccK.','.KCCCCK.','.KCCCCK.','.KCCCCK.','.KKKKKK.','.k....k.'],
o2gen:['.wwwwww.','wcllccww','wclllcww','wccccjww','wwwwwwww','wjGjjjjw','wwwwwwww','.k....k.'],
pipe:['KK......','KK......','Kl......','KlKKKKKK','KllllllK','KKKKKKKK','........','........'],
wafer:['..KKKK..','.KSssSK.','KSsSSsSK','KsSwsSsK','KsSssSsK','KSsSSsSK','.KSssSK.','..KKKK..'],
tipow:['........','........','...T....','..TtT...','.tTtTt..','ttTttTt.','jjjjjjj.','........'],
ceramic:['........','wwwKwww.','wBwKwBwk','kkkkkkkk','wKwwwKwk','wKwBwKwk','kkkkkkkk','.jjjjjjj'],
rglass:['jjjjjjjj','jwlTcccj','jlcTccCj','jTTTTTTj','jccTclcj','jcCTlccj','jjjjjjjj','.k....k.'],
steel:['.TTTTTT.','.tttttt.','..jttj..','..jTtj..','..jTtj..','..jttj..','.TTTTTT.','.tttttt.'],
talloy:['........','..TTTTTT','.TTTTTTt','TTTTTTtt','tCCCCCt.','ttttttt.','........','........'],
upow:['........','........','...U....','..UuU...','.uUuUu..','uuUuuUu.','jjjjjjj.','........'],
uenr:['...kk...','...kk...','..kKKk..','..kUUk..','.kUUUUk.','.kuUUuk.','.kkkkkk.','........'],
pellet:['........','..UUUU..','.uUUUUu.','.uuuuuu.','.uuuuuu.','.duuuud.','..dddd..','........'],
press:['KKKKKKKK','.k.kk.k.','.k.kk.k.','.kKKKKk.','.k....k.','.koooOk.','KKKKKKKK','kkkkkkkk'],
centrifuge:['........','..KKKK..','.KuUUuK.','KKKKKKKK','wjjjjjjw','wjUjjkjw','wwwwwwww','.k....k.'],
ironbar:['........','........','..KKKKKK','.KKKKKKk','KKKKKKkk','kkkkkkk.','........','........'],
copperbar:['........','........','...oooo.','..ooooO.','.OOOOOOO','.OOOOOOn','........','........'],
qsand:['........','........','...Qq...','..QqQq..','.qQqqQq.','qqqQqqqq','jjjjjjjj','........'],
glass:['.llllll.','lwlcccCl','llcccwCl','lccclcCl','lcclcccl','lcwccccl','lCCCCCCl','.llllll.'],
furnace:['..kkkk..','..k..k..','KKKKKKKK','KjjjjjjK','KjoyyojK','KjOooOjK','KKKKKKKK','.k....k.'],
grinder:['.KKKKKK.','..KQqK..','...KK...','wwwwwwww','wjKjjKjw','wjjKKjjw','wwwwwwww','.k....k.'],
beacon:['...rr...','..rRRr..','...rr...','...KK...','..kKKk..','...KK...','..kKKk..','.kkkkkk.'],
wbeacon:['wwwwwwww','wjjrrjjw','wjrRRrjw','wjjrrjjw','wjjKKjjw','wjkkkkjw','wwwwwwww','........'],
quartz:['...Qq...','...Qq...','.Q.Qq...','.Qq.q.Qq','.Qq.QqQq','QqqQqqq.','.qqqqqq.','..jjjj..'],
window:['wwwwwwww','wClwCCCw','wlCwCClw','wwwwwwww','wCCwClCw','wCCwlCCw','wwwwwwww','kkkkkkkk'],
wterm:['wwwwwwww','wjjjjjjw','wjGoojjw','wjooooGw','wjjoojjw','wwwwwwww','...kk...','........'],
term:['wwwwwwww','wjjjjjjw','wjGGjjjw','wjjjjjjw','wjGGGjjw','wwwwwwww','...KK...','.KKKKKK.'],
store:['KKKKKKKK','KjjjjjjK','KjGGGGjK','KjjjjjjK','KBKeKsKK','KBKeKsKK','KKKKKKKK','.k....k.'],
melt:['..KKKK..','.wwwwwwk','.wjjjjwk','.wjccjwk','.wjCCjwk','.wjCCjwk','.wwwwwwk','.kkkkkkk'],
cot:['........','........','b.......','bww.....','bwwCCCCb','bbbbbbbb','n......n','n......n'],
deepbed:['.G..G.G.','.gGGgGg.','KKKKKKKK','OtjjjjtO','OtnonotO','OtnonntO','OttttttO','.k....k.'],
gshelf:['.G..G...','gGg.Ggg.','wwwwwwww','sSsjsSsf','.t.c..t.','.t.C..t.','KkkkkkkK','j......j'],
slim:['........','........','.G.GG.G.','gGggGggG','wwwwwwww','eEEEEEEe','eeyeeyee','.k....k.'],
watertray:farmSprites.watertray,
wrecycle:farmSprites.wrecycle,...cozySprites,gtank:gasSprites.tank,gtankl:gasSprites.largeTank,gtanks:gasSprites.steelTank,lining:gasSprites.lining,canister:gasSprites.canister,canisterh:gasSprites.canisterFull,gasbay:gasSprites.hangar,gasbuggy:gasSprites.buggy,scout:gasSprites.scout,panes:orchardSprites.panes,gvalve:gasSprites.valve,gpump:gasSprites.pump,gfilter:gasSprites.filter,gmixer:gasSprites.mixer,xgasfurnace:gasSprites.furnace,electrolyser:gasSprites.electrolyser,fuelcell:gasSprites.fuelcell,liquefier:gasSprites.liquefier,scrubber:gasSprites.scrubber,gaspc:gasSprites.computer,injector:gasSprites.injector,injectora:gasSprites.injectorPlus,cryotank:gasSprites.cryoTank,cryotankl:gasSprites.largeCryoTank,gvent:gasSprites.gvent,gpipe:gasSprites.pipe,
glight:['..SSSS..','.StsttS.','sQQqqQQs','.q.KK.q.','q..Kt..q','...Kt...','..Stts..','.fssssf.'],
pot:['..G..G..','.GGgGGg.','..gGGg..','.BBBBBB.','.OOOOOb.','..OOOb..','..OOOb..','..bbbb..'],
shelf:['.gG.....','.nn.....','bbbbbbbb','brbybebb','bbbbbbbb','bebrbybb','bbbbbbbb','n......n'],
bike:['.....KK.','.kk...r.','..r...r.','..rrrrr.','..r..kkk','.kk..kKk','.....kkk','nnnnnnnn'],
rug:['........','y.y.y.y.','rrrrrrrr','rOOOOOOr','rOrrrrOr','rOOOOOOr','rrrrrrrr','y.y.y.y.'],
bed:['........','.gG..gG.','..G...G.','BBBBBBBB','bnnnnnnb','bnnnnnnb','bbbbbbbb','n......n'],
door:['.wwwwww.','wwKKKKww','wKjjjjKw','wKjccjKw','wKjccjKw','wKjjjjKw','wKjjjjKw','kkkkkkkk'],

cat:['o......o','oo....oo','oooooooo','ojooooj.','ooorrooo','.oooooo.','..wwww..','..o..o..'],
lights:['k......k','.kk..kk.','...kk...','.y....r.','yyy..rrr','.y.ee.r.','..eeee..','...ee...'],
airtank:['.kk..kk.','.wwjjww.','wccwwccw','wccwwccw','wccwwccw','wccwwccw','wwwwwwww','.kk..kk.'],
ipick:['.KKKKK..','K..BkKK.','...BbkK.','..Bb..kK','.Bb....K','Bb......','b.......','........'],
boots:['.oo..oo.','.oo..oo.','.oo..oo.','.oO..oO.','.ooo.ooo','.ooo.ooo','.www.www','........'],
pack:['..kkkk..','.gGGGGg.','gGGGGGGg','gGnnnnGg','gGnyynGg','gGnnnnGg','gGGGGGGg','.gggggg.'],
pack2:['..kkkk..','.sSSSSs.','sSSSSSSs','sSnnnnSs','sSnyynSs','sSnnnnSs','sSSSSSSs','.ssssss.'],
bag:['..kkkk..','..k..k..','.bBBBBb.','bBBBBBBb','bBnnnnBb','bBnyynBb','bBBBBBBb','.bbbbbb.'],
printer:['KKKKKKKK','K..oo..K','K..oo..K','K...y..K','K..cc..K','K.cccc.K','kkkkkkkk','kGkkkkkk'],
rocket:['...ww...','..wwjj..','..wcjj..','..wwjj..','..wwjj..','.kwwjjj.','kkwwjjjj','..oooo..'],
move:['...ww...','..wwww..','.w.ww.w.','wwwwwwww','wwwwwwww','.w.ww.w.','..wwww..','...ww...'],
take:['...GG...','..GGGG..','.GGGGGG.','...GG...','B..GG..B','B......B','BBBBBBBB','bbbbbbbb'],
unplug:['.K..K...','.K..K...','kkkkkk.r','kKKKKkr.','.kkkk.r.','..kk....','...kk...','....kkkk'],
lamp:['..yyyy..','.ywwyyy.','.ywyyyy.','.yyyyyy.','..yyoy..','..kkkk..','..KKKK..','...KK...'],
silicon:['...SS...','..SssS..','..Ssss..','.SsssS..','.SssSss.','SssSsss.','.sssss..','..jjj...'],
copper:['........','..eEe...','.eEEkke.','.keEkke.','kkeekkEe','keEkkeee','.kekkee.','..jjjj..'],
titanium:['........','..TTTT..','.TttttT.','TtttTttt','tttTtttt','ttTttttj','.ttttjj.','..jjjj..'],
uranium:['........','...uU...','..uUUu..','.kuUuuk.','kkuuukUk','kUukkuuk','.kuukkk.','..jjjj..'],
map:['KK....KK','KBKKKKbK','KBBgbBbK','KBgGbBgK','KgGBbGgK','KBBBbBBK','KBKKKKbK','KK....KK'],
solar2:['KKKKKKKK','KClCClCK','KClCClCK','KKKKKKKK','KClCClCK','KClCClCK','KKKKKKKK','..k..k..'],
bat2:['.kk..kk.','wwwwwwww','wjjjjjjw','wjGGGGjw','wjGGGGjw','wjGGGGjw','wwwwwwww','kkkkkkkk'],
rtg:['..K..K..','.KKKKKK.','K.oOOo.K','KKoOOoKK','K.oOOo.K','KKoOOoKK','.KKKKKK.','.k....k.'],
rtg2:['K.K..K.K','KKKKKKKK','KoOOOOoK','KoOyyOoK','KoOyyOoK','KoOOOOoK','KKKKKKKK','k..kk..k'],
green:['.KKKKKK.','KllllllK','KlGllGlK','KGGGGGGK','KlGggGlK','KllggllK','KnnnnnnK','.KKKKKK.'],
garage:['..KKKK..','.KwwwwK.','KTTTTTTK','KjjjjjjK','KjjOOjjK','KjOOOOjK','KjkjjkjK','oooooooo'],
buggy:['K.......','k..ww...','k..wcc..','bb.TT.k.','bbOTTOOy','OOOOOOOO','jkj..jkj','jjj..jjj'],

lab:['..wwww..','...ww...','...ww...','..wccw..','.wccccw.','wcclcccw','wccccccw','.wwwwww.'],
aicomp:['.SSSSSS.','.stjjts.','.sjSsjS.','.jsTTsj.','.jSTTsj.','.sjssjS.','.SccccS.','.jj..jj.'],
computing:['..s..s..','.SSSSSS.','sSjjjjSs','.SjccjS.','.SjccjS.','sSjjjjSs','.SSSSSS.','..s..s..'],
techdivider:['...SS...','..SssS..','.SsjjsS.','ScjccjcS','ScjccjcS','.SsjjsS.','..SssS..','...SS...'],
cargo:['KKKKKKKK','KjjjjjjK','.KbbBbK.','.KbBbbK.','..KbbK..','..KkkK..','...KK...','...KK...'],
hop2:['KKKKKKKK','KBbBbBbK','KbBbBbBK','KBbBbBbK','.KbBbBK.','..KkkK..','...KK...','...KK...'],
bulb:['..kkkk..','.kjjjjk.','.kjjjjk.','.kjjjjk.','..kjjk..','..kkkk..','..KKKK..','...KK...'],
o2:['...kk...','..kKKk..','..wwww..','.wwccCw.','.wwccCw.','.wwccCw.','.wwwwww.','..kkkk..'],
atmo:['wwwwwwww','wjjjjjjw','wjjjjGjw','wjGjGjGw','wGjGjjjw','wjjjjjjw','wwwwwwww','..KKKK..'],
air:['...KK...','..KKKK..','.KKKKKK.','KKKKKKKK','.wccccw.','.wcllcw.','.wccccw.','.wwwwww.'],
snd:['...w....','..ww..w.','wwww...w','wwww.w.w','wwww.w.w','wwww...w','..ww..w.','...w....'],
solar:['KKKKKKKK','KCClCClK','KllllllK','KCClCClK','KCClCClK','KKKKKKKK','...kk...','..kkkk..'],
bat:['..kkkk..','.wwwwww.','.wjjjjw.','.wjGGjw.','.wjGGjw.','.wjGGjw.','.wwwwww.','.kkkkkk.'],
pole:['...rr...','.kkkkkk.','.k.KK.k.','...KK...','...KK...','...KK...','...KK...','..kkkk..'],
floors:['BBBBBBBB','bnbbbbnb','BBBBBBBB','bbbnbbbb','BBBBBBBB','bnbbbnbb','BBBBBBBB','nnnnnnnn'],
tube:['........','wwwwwwww','kckckckc','BBBBBBBB','BBbBBBbB','BBBBBBBB','kckckckc','KKKKKKKK'],
gtube:['wwwwwwww','lTcwlTcw','gdGwgGdw','GgGGGgGG','gGGgGGGg','gdGwgGdw','lTcwlTcw','kkkkkkkk'],
shapes:['..wwww..','.wBBBBw.','wBBbBBBw','wBBBBBBw','wBBBbBBw','wBBBBBBw','.KBBBBK.','..KKKK..'],
room:['.KKKKKK.','KwwwwwwK','KwBBBBwK','KwBbBBwK','KwBBBbwK','KwBBBBwK','KwwwwwwK','.KKKKKK.'],
cable:['oo......','oO......','.y......','.y...yy.','.y..y..y','..yy...y','......oo','......oO'],
pin:['..rrrr..','..rRrr..','...rR...','...rr...','.rrRrrr.','...KK...','...KK...','...K....'],
gear:['...KK...','.KKKKKK.','.KK..KK.','KK....KK','KK....KK','.KK..KK.','.KKKKKK.','...KK...'],
hammer:['.kkkkk..','.KKKKKk.','.kkkkkk.','...BB...','...BB...','...BB...','...bb...','...bb...'],
book:['.yy..yy.','ywwyywwy','ywwyywwy','ywwyywwy','ywwyywwy','ywwyywwy','yBBnnBBy','...nn...'],
pin:['..rrrr..','..rRRr..','..rRRr..','.rrrrrr.','rrrrrrrr','...ww...','...ww...','...k....'],
flag:['.wyyyyy.','.wyooyyy','.wyyooy.','.wyyyy..','.w......','.w......','.w......','kkk.....'],
note:['..wwwwww','..wwwwww','..w....w','..w....w','..w....w','.ww...ww','www..www','.w....w.'],
lettuce:['..GGGG..','.GgGGgG.','GGgGGgGG','GgGwwGgG','GGgwwgGG','.GGwwGG.','.dGggGd.','..dddd..'],
potato:['........','..BBBb..','.BBBnBb.','.BBBBBb.','BBnBBBbb','BBBBBbb.','.bBBnbb.','..bbbb..'],
strawberry:['..g.dg..','.ggggg..','..rRrr..','.rRyrrr.','.rrrryr.','.ryrrrr.','..rrrr..','...rr...'],
support:['.K....K.','.KoooOK.','.K....K.','.KoooOK.','.K....K.','.KoooOK.','.k....k.','.k....k.'],
tomato:['...g....','.g.g.gg.','..ggggr.','.rRgrrrr','rRyrrrrr','rRrrrrrr','.rrrrrO.','..rOOO..'],
grapes:['...nn...','.GGn.gG.','GGgssgg.','.gsSsSs.','.sSsssf.','..ssSf..','...sf...','...f....'],
carrot:['.....G.G','....GgG.','...oogGG','..oyooG.','..oooO..','.oOoO...','.ooO....','oO......'],
herbs:['..S...S.','.EsS.ES.','.eE.SeE.','eEe.sEe.','.eEeEe..','..nyyn..','..dede..','.d.d..d.'],
water:['...c....','...cc...','..clc...','..lccc..','.clcccC.','.ccccCC.','.cccCCC.','..CCCC..'],
power:['....yy..','...yy...','..yyo...','.yyyyo..','...yyo..','..yyo...','..yo....','.yo.....'],
coin:['..yyyy..','.yooooy.','yooyyooO','yoyooooO','yoyooooO','yooyyooO','.yooooO.','..OOOO..'],
iron:['........','..kkk...','.kKKkk..','.kKOkkk.','kkkkKKk.','kOkkkOkk','.kkkkkk.','..jjjj..'],
ice:['...ll...','..lccl..','.lcccCl.','lcclcCCl','.cccCCC.','.ccCCCC.','..cCCC..','...CC...']};


export const cache={};
const art=artOf;

export function spr(k){k=art(k);if(cache[k])return cache[k];const c=document.createElement('canvas');c.width=c.height=8;const x=c.getContext('2d');SPR[k].forEach((r,j)=>[...r].forEach((q,i)=>{if(PAL[q]){x.fillStyle=PAL[q];x.fillRect(i,j,1,1);}}));return cache[k]=c;}

export const urls={};
export const ic=k=>(k=art(k),`<img class="i" alt="" src="${urls[k]||(urls[k]=spr(k).toDataURL())}">`);

export const WKIND=['iron','silicon','silicon'];
// the belts, slowest first: a tile a second faster each time, and twice as much out of a hatch
export const BELTS=['belt','belt2','belt3','belt4'];
// mining rigs: power in kW and seconds for each piece. An ore rig works one patch of these ores, as far as RIGR away
export const RIG={miner:{kw:3,t:6},orerig:{kw:4,t:6}},isRig=k=>k==='miner'||k==='orerig',RIGORE=['iron','copper','silicon','quartz','titanium'],RIGR=90;
export const RECIPES=[["xfurnace","Extra furnace","An independent machine. Place it indoors; it uses its own input and output boxes.",[{"ironbar":6,"wafer":2}]],["xgrinder","Extra grinder","An independent machine. Place it indoors; it uses its own input and output boxes.",[{"ironbar":4,"copperbar":1,"wafer":2}]],["xpress","Extra press","An independent machine. Place it indoors; it uses its own input and output boxes.",[{"ironbar":5,"copperbar":3,"wafer":2}]],["xcentrifuge","Extra centrifuge","An independent machine. Place it indoors; it uses its own input and output boxes.",[{"ironbar":6,"wafer":3,"talloy":2}]],["xprinter","Extra 3D printer","An independent machine. Place it indoors; it uses its own input and output boxes.",[{"ironbar":6,"copperbar":2,"wafer":4}]],['xcompost','Compost bin','Turns 2 of one crop into 1 plant food. You choose the crop. Place it indoors.',[{ironbar:4,copperbar:2}]],['xseed','Seed table','Turns 1 crop into 3 seeds of that crop. Place it indoors.',[{ironbar:4,copperbar:2}]],['breeder','Breeding table','Makes a kind of crop grow faster or need less water, for good. Each step takes 8 of that crop and 2 plant food. Place it indoors.',[{ironbar:4,copperbar:2,glass:2}]],['picker','Automatic picker','Harvests ripe plants close to it, one every '+timeText(4)+', and keeps the crops until you or a belt take them. Place it indoors between your plants.',[{ironbar:5,copperbar:3,wafer:3}]],['sower','Automatic sower','Plants the crop you choose in empty places close to it, one every '+timeText(4)+'. One harvested crop is enough for 3 plants, a seed for one. Place it indoors between your beds.',[{ironbar:5,copperbar:3,wafer:3}]],['xkitchen','Kitchen','Cooks 2 of one crop into food that sells for more: strawberries, grapes, tomatoes or wheat. Place it indoors.',[{ironbar:6,copperbar:3,glass:2}]],['farmcart','Farm rover','Drives to your Automatic pickers and brings up to 8 crops a trip to a chest beside its dock. Place the dock indoors.',[{ironbar:6,copperbar:4,wafer:6,talloy:2}]],['farmpc','Farm computer','Tells the Automatic sowers you connect to it what to plant, so you always keep the amounts you set for up to 6 crops. Place it indoors.',[{ironbar:4,copperbar:4,wafer:8,glass:2,talloy:2}]],["chest", "Small chest", "8 local slots. Place indoors. No power needed.", [{"ironbar": 2}]],["locker", "Storage chest", "16 local slots. Place indoors. No power needed.", [{"ironbar": 4, "copperbar": 2}]],["vault", "Large chest", "32 local slots. Place indoors. No power needed.", [{"ironbar": 6, "copperbar": 3, "wafer": 2}]],["silo", "Industrial chest", "64 local slots. Place indoors. No power needed.", [{"talloy": 4, "glass": 2, "wafer": 4}]],['dctrl','Data controller','The heart of a data network. Each network needs exactly one, and a power cable.',[{ironbar:4,copperbar:2,wafer:4,talloy:2}]],['dcable','Data cable, 4 pieces','Each piece joins two data devices. Carries no power.',[{copperbar:1,wafer:1}]],['drack','Drive rack','Four bays for data drives.',[{ironbar:4,copperbar:2,wafer:2}]],['dterm','Storage terminal','Search the stock, take it out and put it in.',[{ironbar:2,wafer:2,glass:1}]],['din','Import port','Puts items from a belt into the storage, through an input hatch.',[{ironbar:2,copperbar:1,wafer:2}]],['dout','Export port','Takes the items you choose out of the storage, onto a belt.',[{ironbar:2,copperbar:1,wafer:2}]],['dlink','Data link','Goes inside a machine, so it can use your storage.',[{ironbar:2,copperbar:2,wafer:3}]],['disk1','Blank 1K drive','Holds 1,024 items. Goes in a drive rack.',[{wafer:4,copperbar:2}]],['disk4','Blank 4K drive','Holds 4,096 items. Made from three blank 1K drives.',[{disk1:3,talloy:2}]],['disk16','Blank 16K drive','Holds 16,384 items. Made from three blank 4K drives.',[{disk4:3,talloy:4}]],['disk64','Blank 64K drive','Holds 65,536 items. Made from three blank 16K drives.',[{disk16:3,talloy:8}]],['door','Airlock','The way in. Goes on any outer wall.',[{ironbar:4,wafer:1}]],['wtank','Water tank','Holds 12 water for air, plants and the melter. Place as many as you like.',[{ironbar:3}]],['o2gen','Oxygen generator','Fills the base with air. Pipe it to the water tank.',[{ironbar:3,copperbar:2}]],['melt','Ice melter','Turns ice into water. Pipe it to the water tank.',[{ironbar:3,copperbar:1}]],['cot','Bed','A place to wake up.',[{ironbar:2}]],['sci1','Field pack','Basic research.',[{ironbar:1,lettuce:1}]],['sci2','Tech pack','Second-tier research.',[{potato:1,wafer:1,copperbar:1}]],['sci3','Advanced pack','Third-tier research.',[{strawberry:1,glass:1,talloy:1}]],['sci4','Deep space pack','The last word in research.',[{strawberry:2,pellet:1,talloy:1}]],
['pad','Landing pad','Lets the rocket trade with Earth. Goes on any free ground outside.',[{ironbar:6,copperbar:2}]],['term','Shop terminal','Order from Earth.',[{ironbar:2,wafer:2}]],['bike','Exercise bike','A little power from your legs.',[{ironbar:3}]],
['slim','Slim planter','Half as deep as a bed, for along a wall or in a corridor. Most crops take one and a half times as long.',[{ironbar:3}]],['pot','Plant pot','Fits in any corner. Most crops take twice as long, and it is too shallow for potatoes and carrots. Grapes do not fit either.',[{ironbar:2}]],['deepbed','Deep bed','As big as a garden bed, with deeper soil. Carrots and potatoes take a quarter less time in it, other crops as long as in a garden bed.',[{ironbar:4,copperbar:2}]],['treebed','Tree bed','Room for the roots of one apple tree. It only fits inside a large glass dome, and nothing else grows in it.',[{ironbar:8,copperbar:4,glass:2}]],['gshelf','Growing shelf','Two plants of the same crop on the floor of one slim planter. They take one and a half times as long. Too shallow for potatoes and carrots, and no place for grapes.',[{ironbar:6,copperbar:2,wafer:2}]],['watertray','Water tray','One plant, as big as a garden bed. It waters itself from your tank, and crops take a fifth less time. Too shallow for potatoes and carrots, and no place for grapes.',[{ironbar:4,copperbar:2,glass:2}]],['support','Plant support','Grapes need it, and tomatoes grow a fifth faster with it. Put it on a bed or slim planter from the menu of that bed.',[{ironbar:1,copperbar:1}]],['glight','Shared grow light','Grow lamps close to it use 40% less power. Place it indoors between your plants. Needs no cable.',[{ironbar:2,copperbar:2,wafer:3}]],['drip','Drip irrigation','Waters every bed and planter for you.',[{ironbar:3,copperbar:3}]],['drip2','Water saver','Drip irrigation takes a quarter less water for each refill. You need only one.',[{ironbar:2,copperbar:4,wafer:2}]],['wrecycle','Water recycler','Gives back up to 40% of the water plants take from the tanks it is piped to. It needs power and room in the tank. Count on one for about 10 plants; with more plants, pipe extra recyclers to the same tanks.',[{ironbar:4,glass:2,talloy:2}]],['miner','Ice mining rig','Mines the ice patch it stands on. Needs a cable.',[{ironbar:4,copperbar:2}]],['orerig','Ore rig','Mines a whole ore patch from beside it. Needs a cable.',[{ironbar:6,copperbar:4,wafer:2}]],['belt','Belt, 8 pieces','Carries items one by one. Drag to lay it.',[{ironbar:1}]],['belt2','Belt Mk II, 8 pieces','Carries twice as much from a hatch.',[{ironbar:1,copperbar:1}]],['belt3','Belt Mk III, 8 pieces','Carries four times as much from a hatch.',[{ironbar:1,talloy:1}]],['belt4','Belt Mk IV, 8 pieces','Carries eight times as much from a hatch.',[{talloy:2,wafer:2}]],['hout','Output hatch','Takes items out of a machine or chest, onto a belt.',[{ironbar:1,copperbar:1}]],['hin','Input hatch','Puts items from a belt into a machine or chest.',[{ironbar:1,copperbar:1}]],['wpass','Wall pass','Lets one belt through an outer wall.',[{ironbar:2,copperbar:1}]],['split','Splitter','Shares the items on one belt over up to three belts.',[{ironbar:2}]],['merge','Merger','Joins up to three belts into one. Each gets its turn.',[{ironbar:2}]],['under','Underground belt, 2 pieces','Lets a line pass under another line or a machine.',[{ironbar:3,copperbar:1}]],['sort','Sorter','Sends each item the way you choose: left, ahead or right.',[{ironbar:2,copperbar:1,wafer:1}]],['fout','Filter hatch','An output hatch that takes out only the items you choose.',[{ironbar:1,copperbar:1,wafer:1}]],['pmerge','Priority merger','A merger where the side you choose always goes first.',[{ironbar:2,wafer:1}]],['gtank','Gas tank','Holds 100 units of any gas, also mixed. Place it indoors.',[{ironbar:4,copperbar:1}]],['gtankl','Large gas tank','Holds 500 units of any gas, also mixed. Place it outside, close to your base.',[{ironbar:10,copperbar:3}]],['gtanks','Steel gas tank','Holds 2,000 units of any gas, also mixed, as much as four large tanks. Place it outside, close to your base.',[{steel:8,copperbar:4}]],['lining','Furnace lining','Tiles for the inside of a gas furnace. That furnace then uses 10% less fuel mixture. You can take it out again.',[{ceramic:6}]],['gvalve','Gas valve','Opens or closes the way between two parts of your gas pipes. No power needed.',[{ironbar:1,copperbar:1}]],['gpump','Gas pump','Moves gas from its inlet to its outlet, also into fuller tanks. Place it indoors; it needs no cable.',[{ironbar:3,copperbar:2,wafer:2}]],['electrolyser','Electrolyser','Splits water into hydrogen and oxygen, for '+powerText(8)+' at full speed. It can run on spare power alone and leaves water for your plants. Give each gas its own tank.',[{ironbar:6,copperbar:4,wafer:3}]],['fuelcell','Fuel cell','Turns stored hydrogen and oxygen back into power, up to '+powerText(12)+', and water. It works without power, so also in a blackout. Place it indoors; it needs no cable.',[{ironbar:6,copperbar:4,talloy:2,wafer:3}]],['gvent','Oxygen vent','Fills your base with oxygen from a gas tank, before the oxygen generator has to. Works without power.',[{ironbar:2,copperbar:1}]],['gfilter','Gas filter','Takes one gas out of a mixture and moves it to another tank. The rest stays. Place it indoors; it needs no cable.',[{ironbar:4,copperbar:2,glass:2,wafer:2}]],['gmixer','Gas mixer','Makes fuel mixture from two parts hydrogen and one part oxygen. A dial sets the blend. Place it indoors; it needs no cable.',[{ironbar:5,copperbar:4,wafer:3}]],['xgasfurnace','Gas furnace','Smelts what every furnace smelts, in '+timeText(4)+', on fuel mixture. It uses no electricity itself. Place it indoors and join it to a tank of fuel mixture.',[{ironbar:10,copperbar:4,glass:2,wafer:2}]],['scrubber','CO2 scrubber','Takes the CO2 that people and compost bins give off out of the air and puts it in a gas tank. Place it indoors; it needs no cable.',[{ironbar:4,copperbar:3,wafer:2}]],['injector','Greenhouse injector','Gives CO2 to the plants in one greenhouse or large glass dome, so they grow up to 10% faster. Works without power.',[{ironbar:3,copperbar:2,glass:2}]],['gaspc','Gas computer','Switches your gas machines by up to 8 rules that you choose, such as: keep hydrogen at 200. One is enough for the whole base. Place it inside your base.',[{ironbar:4,copperbar:4,wafer:8,glass:2,talloy:2}]],['injectora','Advanced injector','Like a Greenhouse injector, with a higher level that you choose: plants grow up to 20% faster. Works without power.',[{steel:3,glass:2,wafer:3}]],['liquefier','Liquefier','Turns hydrogen or oxygen into a cold liquid, one unit into one. It takes a lot of power. Place it indoors; it needs no cable.',[{steel:4,ceramic:4,copperbar:6,wafer:4}]],['cryotank','Cryogenic tank','Holds 1,000 units of one liquid outside. It uses power to keep that cold.',[{steel:4,ceramic:4}]],['cryotankl','Large cryogenic tank','Holds 5,000 units of one liquid outside, and keeping it cold takes less power for each unit.',[{steel:12,ceramic:12,wafer:4}]],['gpipe','Gas pipe, 4 pieces','Each piece joins two ports of gas tanks and gas machines. Separate from water pipes.',[{ironbar:1}]],['pipe','Pipe, 4 pieces','Carries water between the melter, tank and oxygen generator.',[{ironbar:1}]],['press','Press','A heated press for titanium alloy and fuel pellets.',[{ironbar:6,copperbar:2,wafer:2}]],['centrifuge','Centrifuge','Enriches uranium powder.',[{talloy:3,copperbar:4,wafer:3}]],['furnace','Furnace','Smelts ore into plates and ingots, and sand into glass.',[{iron:5,silicon:2}]],['grinder','Grinder','Crushes quartz into sand for the furnace.',[{ironbar:3,wafer:1}]],['beacon','Beacon','Shows the way on screen. Stands indoors, or outside with a cable.',[{ironbar:2,wafer:2}]],['wbeacon','Wall beacon','Shows the way home. Goes on any outer wall.',[{ironbar:2,wafer:2}]],['window','Window','A view of space. Goes on any outer wall.',[{glass:2,ironbar:1}]],['wterm','Wall shop screen','The shop, hung on an outer wall.',[{ironbar:2,wafer:1,glass:1}]],['solar','Solar panel','Power from the sun. Place it and run a cable.',[{ironbar:2,wafer:3}]],['lab','Research station','Turns crops into new ideas.',[{ironbar:4,wafer:2}]],['aicomp','AI computer','Turns the research station into an advanced bench, for Tier 3 and 4 projects. Tiers 1 and 2 go 25% faster.',[{ironbar:4,copperbar:4,wafer:6}]],['cable','Cable, 4 pieces','Each piece connects two things.',[{ironbar:1}]],['pole','Cable poles, 2 pieces','A cable reaches about two rooms. Poles take it further.',[{ironbar:1}]],['bat','Battery','Stores '+energyText(60)+' outside.',[{ironbar:2,copperbar:3}]],['room','Base room','The first one goes on any open ground, the next ones snap onto it. Uses '+powerText(0.3)+' and takes longer to fill with air.',[{ironbar:5,wafer:2}]],
['beds','Garden bed','One more bed to plant in.',[{ironbar:2},{ironbar:2},{ironbar:3},{ironbar:3,wafer:1},{ironbar:4,wafer:1},{ironbar:4,wafer:2},{ironbar:5,wafer:2},{ironbar:5,wafer:3}]],['airtank','Bigger air tank','Twice as much suit air.',[{ironbar:3,copperbar:2}]],['ipick','Iron pick','Mine ore twice as fast.',[{ironbar:4,copperbar:2}]],['brush','Panel brushes','Keep the solar panels free of dust.',[{ironbar:3,wafer:3}]],
['solar2','Large solar panel','Two and a half times the power.',[{ironbar:4,wafer:6,copperbar:2}]],['bat2','Large battery','Stores '+energyText(200)+' outside.',[{ironbar:4,copperbar:6,talloy:2}]],['rtg','RTG','A little power, day and night.',[{copperbar:3,talloy:4,pellet:2}]],['rtg2','Large RTG','Steady power for a whole base.',[{copperbar:6,talloy:8,pellet:5}]],
['cargo','Cargo airlock','Adds a hopper you can reach from both sides.',[{ironbar:6,talloy:3}]],['hop2','Bigger hopper','Twice the slots.',[{ironbar:6,talloy:4}]],['tube','Tube, 2 pieces','A narrow corridor between parts of your base. Choose straight, a bend or a crossing when you place it.',[{ironbar:3,wafer:1}]],['green','Greenhouse room','Beds and planters inside grow 50% faster by day. With Round rooms you can also build a round one.',[{ironbar:5,wafer:8}]],['gtube','Glass corridor, 2 pieces','A tube made of glass. Beds and planters inside grow 50% faster by day. Choose its shape when you place it.',[{ironbar:3,wafer:5}]],['bigdome','Large glass dome','One round space of glass, two rooms wide and two rooms deep. Beds and planters inside grow 50% faster by day. Goes on open ground against your base.',[{ironbar:16,wafer:16,glass:8,talloy:4}]],['panes','Reinforced panes','A set of large, clear panes for one large glass dome. Plants inside then grow 75% faster by day instead of 50%. You can take them off again.',[{rglass:8,ironbar:4}]],['garage','Hangar','Builds and charges a buggy for long trips. Goes on open ground, with a cable.',[{ironbar:10,copperbar:4,wafer:4}]],['gasbay','Gas hangar','Builds a buggy that drives on hydrogen, and fills it up. Goes on open ground, with a gas pipe to a hydrogen tank. It needs no cable.',[{steel:8,ceramic:4,copperbar:4,wafer:4}]],['canister','Canister','Holds 20 units of hydrogen, to fill a gas buggy anywhere. Fill it at a Gas hangar; you get it back when it is empty.',[{steel:1,copperbar:1}]]];

export const ORES=['iron','silicon','quartz','copper','titanium','uranium'],MATS=[...ORES,'ironbar','copperbar','qsand','glass','wafer','tipow','talloy','upow','uenr','pellet','steel','ceramic','rglass'],MCOL={quartz:['#f0a8d0','#fff0f8'],ice:['#69bddf','#d9f7ff'],iron:['#a5593f','#e8ab92'],silicon:['#8f7ad6','#d8ccff'],copper:['#3fae8c','#a8f0d4'],titanium:['#c3c9e0','#ffffff'],uranium:['#7acb3e','#e2ffb0']};

// the shelter and the base each have their own storage, printer and furnace; gm.S.sh has the same shape as gm.S for those
export const atPod=()=>gm.st==='pod'&&!!pod(),station=()=>atPod()?gm.S.sh:gm.S,boxAt=b=>atPod()?{stock:'sh',out:'shout',furn:'shfurn',fout:'shfout'}[b]||b:b,setStation=s=>{if(gm.st!==s){gm.st=s;gm.hand=null;}};
// things there can only be one of: print one at a time, on one printer at a time
export const single=id=>!STK[id],// something you can have only one of is being printed, or ordered from the storage, on another printer than s
elsewhere=(id,s)=>single(id)&&([gm.S,gm.S.sh,...gm.S.objs].some(o=>o!==s&&o.job?.id===id)||gm.S.asks.some(a=>a.what===id&&a.n>0)||gm.S.mlinks.some(o=>o.want?.id===id&&o!==printLink(s)));
export const canPay=c=>Object.keys(c).every(k=>(station().mat[k]||0)+extra(station(),k)>=c[k]),have=k=>(gm.S.mat[k]||0)+(gm.S.bag[k]||0)+(gm.S.sh.mat[k]||0);

// parts that only work together with another one: [that one, how to call it]. They are printed and installed after it
export const AFTER={hop2:['cargo','the cargo airlock'],drip2:['drip','drip irrigation']},fitsNow=k=>!AFTER[k]||!!up(AFTER[k][0]);
export const INST=['pad','drip','drip2','brush','cargo','hop2','aicomp'],goods=()=>[gm.S.out,gm.S.bag,gm.S.mat,gm.S.hop,gm.S.cargo,gm.S.sh.mat,gm.S.sh.out,...gm.S.objs.flatMap(o=>[o.items,o.inv,o.out]),...gm.S.salv.map(c=>c.items),...gm.S.vehicles.map(v=>v.items),...Object.values(gm.S.drives).map(r=>r.items),...Object.values(gm.S.bits).map(b=>({[b.k]:1})),{support:supports()}],made=k=>goods().reduce((a,b)=>a+(b&&b[k]||0),0),
// everything you own, also what lies in the machines of the base and the shelter
stocks=()=>[...goods(),...[gm.S,gm.S.sh].flatMap(s=>Object.values(MACH).flatMap(m=>[s[m.in],s[m.out]]))].filter(Boolean);

export const STK={...Object.fromEntries(Object.keys(COZY).map(k=>[k,1])),garage:1,gasbay:1,canister:4,canisterh:4,gtank:1,gtankl:1,gtanks:1,lining:1,panes:1,gvalve:1,gpump:1,electrolyser:1,fuelcell:1,liquefier:1,scrubber:1,injector:1,injectora:1,cryotank:1,cryotankl:1,gvent:1,gfilter:1,gmixer:1,xgasfurnace:1,gpipe:4,wrecycle:1,glight:1,slim:1,pot:1,deepbed:1,treebed:1,gshelf:1,watertray:1,support:1,dlink:1,dctrl:1,dcable:4,drack:1,dterm:1,din:1,dout:1,disk1:1,disk4:1,disk16:1,disk64:1,wtank:1,"xfurnace":1,"xgrinder":1,"xpress":1,"xcentrifuge":1,"xprinter":1,xcompost:1,xseed:1,breeder:1,picker:1,sower:1,xkitchen:1,farmcart:1,farmpc:1,gaspc:1,"chest": 1, "locker": 1, "vault": 1, "silo": 1,shelter:1,sci1:1,sci2:1,sci3:1,sci4:1,miner:1,orerig:1,belt:8,belt2:8,belt3:8,belt4:8,hin:1,hout:1,wpass:1,split:1,merge:1,sort:1,under:2,fout:1,pmerge:1,pipe:4,press:1,centrifuge:1,furnace:1,grinder:1,beacon:1,wbeacon:1,window:1,wterm:1,cable:4,solar:1,solar2:1,bat:1,bat2:1,rtg:1,rtg2:1,pole:2,room:1,tube:2,gtube:2,green:1,bigdome:1},lvl=id=>STK[id]?0:id==='door'?+(!gm.S.lockOff||made('door')>0):['term','bike','o2gen','melt','cot'].includes(id)?+(owned(id)||made(id)>0):id==='beds'?up('beds')+Math.max(0,made('bed')-Object.keys(gm.S.off).filter(k=>/^p\d/.test(k)).length):up(id)||(made(id)?1:0),airMax=()=>worn('airtank')?180:90;

// id: [branch, points, seconds, needs, short text]
export const TECH={
locker:['Logistics',1,2,[],'16 slots per chest','Storage chest'],vault:['Logistics',2,3,['locker'],'32 slots per chest','Large chest'],silo:['Logistics',3,4,['vault'],'64 slots per chest','Industrial chest'],

beds:['Farming',1,2,[],'More garden beds, and slim planters and pots for small spaces. Your first bed needs no research','Garden beds'],potato:['Farming',1,4,['beds'],'A second crop, and Tech packs','Potatoes'],
herbs:['Farming',1,2,['beds'],'Leaves you cut again and again. They grow at full speed in beds, slim planters and pots alike','Herbs'],
glight:['Farming',2,3,['potato'],'One light for the plants around it. Their grow lamps use 40% less power','Shared grow light'],
drip:['Farming',2,3,['potato'],'Waters the beds for you','Drip irrigation'],drip2:['Farming',2,3,['drip'],'Drip irrigation uses a quarter less water','Water saver'],wrecycle:['Farming',3,4,['watertray'],'Gives back up to 40% of the water your plants take from a tank','Water recycler'],strawberry:['Farming',2,5,['potato'],'A crop that stays and bears fruit again and again, and Advanced packs','Strawberries'],
carrot:['Farming',2,3,['potato'],'Carrots, and a deep bed where carrots and potatoes grow faster','Root vegetables'],
 kitchen:['Farming',2,5,['strawberry'],'A kitchen that turns 2 of one crop into food worth more: jam, juice, sauce or flour. It takes 2 glass to print','Kitchen'],
 wheat:['Farming',2,3,['potato'],'A cheap crop with one harvest for each seed. It grows in every bed, planter and pot','Wheat'],
tomato:['Farming',2,4,['potato'],'A crop that bears again, and a plant support that makes it grow faster','Tomatoes'],grapes:['Farming',3,4,['tomato','strawberry'],'A slow crop that is worth a lot and bears again. It only grows on a plant support','Grapes'],
gshelf:['Farming',2,4,['glight'],'A shelf that holds two plants of the same crop on the floor of one slim planter','Growing shelf'],
watertray:['Farming',2,5,['drip','grinder'],'A tray that waters itself and grows crops a fifth faster. It is made with glass, so it needs the Grinder too','Water tray'],
collectSeeds:['Farming',2,3,['potato'],'Harvest a ripe plant as 3 seeds instead of a crop, or let a table turn a crop into 3 seeds. Seeds in your backpack go into the soil before you pay coins','Collect seeds'],
compost:['Farming',2,4,['potato'],'A bin that turns spare crops into plant food. A plant that gets some takes a fifth less time until its harvest','Composting'],
picker:['Farming',2,5,['potato','hatch'],'A machine that harvests the ripe plants around it. Hatches and belts can take the crops away','Automatic picker'],
sower:['Farming',2,5,['picker'],'A machine that plants empty places around it with the crop you choose. One harvested crop is enough for 3 plants','Automatic sower'],
breeding:['Farming',3,6,['collectSeeds','compost'],'A table that makes your crops grow faster or need less water, for good. You choose the crop and pay with 8 of its harvest and 2 plant food','Breeding'],
farmcart:['Farming',4,5,['sower','bigdome'],'A rover that brings crops from your Automatic pickers to a chest beside its dock, without belts','Farm rover'],
// it needs no line of its own for the glass dome: the rover comes first, and that one will wait for it
farmpc:['Farming',4,6,['farmcart'],'A computer that tells your Automatic sowers what to plant, so you keep the amounts you set for up to 6 crops','Farm computer'],
 green:['Farming',2,6,['strawberry'],'Beds and planters grow 50% faster by day. With Tubes you can also print glass corridors, and with Round rooms a greenhouse can be round','Greenhouse'],bigdome:['Farming',3,8,['green','shapes','drip'],'One large round space where beds and planters grow 50% faster by day. The Orchard and the Farm rover come after it','Large glass dome'],
apple:['Farming',3,6,['bigdome'],'Apple trees, and the tree bed they grow in. A tree stays and gives three apples at a time. You never need one','Orchard'],
gas:['Industry',2,4,[],'Tanks, pipes, valves and a pump to store and move gases. You need it for Electrolysis','Gas engineering'],
electro:['Industry',2,6,['gas'],'Split water into hydrogen and oxygen with spare power, and keep oxygen in store for the air in your base','Electrolysis'],
gasmix:['Industry',3,5,['electro'],'Filters take mixed gases apart, and mixers make fuel mixture from hydrogen and oxygen','Gas mixing'],
gasfurnace:['Industry',3,6,['gasmix'],'A furnace that burns fuel mixture: four times as fast as an electric one, and it needs no electricity itself','Gas furnace'],
alloys:['Industry',3,8,['gasfurnace'],'The high heat of a gas furnace joins materials: iron plates and titanium into hardened steel, quartz and ice into industrial ceramics, glass and titanium into reinforced glass','Advanced materials'],
// the compost bin first: that puts it in a row of the research tree that has room
co2:['Farming',3,6,['compost','green','gasmix'],'Take the CO2 that people and compost bins give off out of the air, and give it to your greenhouses: plants there grow 10% faster. You never need it','Greenhouse gas'],
co2b:['Farming',4,6,['co2','alloys'],'An injector with a higher level of CO2 that you choose: plants grow 15% faster, or 20% at the best setting','Advanced greenhouse gas'],
gaspc:['Industry',4,6,['gasmix'],'A computer that switches your gas machines by simple rules: keep a gas at a level, save the oxygen, or make fuel only with full batteries. You never need it','Gas automation'],
cryo:['Industry',3,10,['alloys'],'Turn hydrogen and oxygen into cold liquids, keep them in insulated tanks, and give the landing pad its own fuel for a flight','Liquid fuel'],
insul:['Industry',3,8,['cryo'],'Cryogenic tanks stay cold twice as long without power, and after that they lose half as much','Better insulation'],
fuelcell:['Power',3,5,['electro'],'Store spare power as gas for as long as you like, and turn it back into power and water at night or in an emergency','Fuel cells'],
autop:['Industry',2,6,['factory'],'Keep making the same item on any 3D printer','Nonstop printing'],
factory:['Industry',2,8,['grinder'],'Build more furnaces, grinders, presses, centrifuges and printers','Production lines'],grinder:['Industry',1,3,[],'Sand and ore powder','Grinder'],press:['Industry',1,8,['grinder'],'Titanium alloy','Press'],
centrifuge:['Industry',3,5,['press'],'Fuel, and Deep space packs','Centrifuge'],airtank:['Industry',1,3,[],'Twice the suit air','Air tank'],ipick:['Industry',1,3,[],'Mine twice as fast','Iron pick'],
bike:['Power',1,2,[],'Pedal in an emergency','Exercise bike'],bat2:['Power',1,5,[],'Holds '+energyText(200),'Large battery'],solar2:['Power',1,6,[],'2.5x the power','Large solar'],
brush:['Power',2,3,['solar2'],'No more dust','Panel brushes'],rtg:['Power',3,6,['centrifuge','bat2'],'Works at night','RTG'],rtg2:['Power',4,5,['rtg'],'Runs a whole base','Large RTG'],
miner:['Logistics',1,6,[],'Rigs and belts for ice','Ice mining'],hatch:['Logistics',2,4,['miner'],'Belts load and unload machines and chests','Hatches'],routes:['Logistics',2,5,['hatch'],'Splitters and mergers for belts','Splitting belts'],sorting:['Logistics',3,4,['routes'],'Sorters, filter hatches and priority mergers','Sorting'],orerig:['Logistics',2,6,['hatch'],'Rigs that mine an ore patch for you','Ore mining'],under:['Logistics',2,4,['routes'],'Lines can cross under each other','Underground belts'],belt2:['Logistics',2,4,['hatch'],'Belts and hatches move twice as much','Belts Mk II'],belt3:['Logistics',3,5,['belt2'],'Four times as much, made with alloy','Belts Mk III'],belt4:['Logistics',4,5,['belt3'],'Eight times as much','Belts Mk IV'],pad:['Logistics',1,8,[],'Trade with Earth, and the shop','Landing pad'],
cargo:['Logistics',2,5,['pad'],'A hopper through the wall','Cargo airlock'],hop2:['Logistics',3,4,['cargo'],'32 hopper slots','Bigger hopper'],
window:['Base',1,2,[],'A view of space','Windows'],tube:['Base',1,2,[],'Narrow corridors with bends and crossings. With Greenhouse also in glass','Tubes'],shapes:['Base',1,3,['tube'],'Rounded, half round and round rooms, from the same Base room. With Greenhouse also a round greenhouse','Round rooms'],floors:['Base',1,2,[],'Six more floors: hexagons, moss, grating, carpet, terrazzo and starry glass','Fine floors'],beacon:['Base',1,2,[],'Find your way home','Beacons'],screens:['Base',2,3,['pad'],'The shop on any wall','Wall screen'],
atmo:['Base',2,2,[],'Details in the Atmosphere window: the oxygen that comes in and leaks away, the gases in your tanks, and how they change. Warnings about your air never need it','Atmosphere Monitor'],
garage:['Base',2,6,['beacon','bat2'],'A buggy for long trips, and a place to build and charge it','Hangar'],
// Tier 4, because it drives on hydrogen and is made of the materials of the gas furnace
gasbuggy:['Base',4,6,['garage','alloys'],'A buggy that drives on hydrogen: almost twice as far, and with twice the trunk. Its own hangar fills it from your gas tanks, and a canister does it anywhere','Gas buggy'],
scout:['Base',4,8,['gasbuggy'],'A gas vehicle for very long trips, with a small trunk. Its scanner shows on the map how much ore lies far around you. You can also put your own beacons on the map','Scout'],
computing:['Digital',2,4,[],'An AI computer for your research station. Tier 3 and 4 projects need it, and Tiers 1 and 2 go 25% faster','Computing'],digital:['Digital',3,6,['silo','sorting','press'],'One searchable stock on data drives, for every terminal','Digital storage'],dataio:['Digital',3,4,['digital'],'Belts bring items to the drives and take them out','Data ports'],dlink:['Digital',3,6,['dataio'],'Printers and machines take from the drives and send back what they make','Data links'],asks:['Digital',3,8,['dlink'],'Ask a terminal for an item and a linked printer makes it','Print requests'],stock:['Digital',3,8,['asks'],'Linked machines keep the storage filled with what you choose, parts included','Keep in stock'],density4:['Digital',3,5,['digital'],'Drives that hold 4,096 items','4K drives'],density16:['Digital',4,4,['density4','centrifuge'],'Drives that hold 16,384 items','16K drives'],density64:['Digital',4,6,['density16'],'Drives that hold 65,536 items','64K drives']};

export const PACKS=['sci1','sci2','sci3','sci4'],// what a base uses a lot of. An export port without a choice gives these first
BULK=[...MATS,'ice',...KEYS,...SEEDS,...PACKS,...BELTS,'cable','pipe','gpipe','dcable','hin','hout','fout','wpass','split','merge','pmerge','sort','under','pole'],costOf=id=>{const [,t,n]=TECH[id];return t>1?{['sci'+(t-1)]:n,['sci'+t]:n}:{sci1:n};},openTech=id=>TECH[id][3].every(k=>gm.S.tech[k]),
// the coins a project costs on top of its packs, by tier. The first two tiers stay free, so that nobody needs a sale to get going
COINS=[0,0,0,250,1000],coinsOf=id=>COINS[TECH[id][1]];

// the project an item needs, or a list when it needs them all
export const GATE={gasbay:'gasbuggy',canister:'gasbuggy',gtank:'gas',gtankl:'gas',gtanks:'alloys',lining:'alloys',panes:['alloys','bigdome'],gvalve:'gas',gpump:'gas',electrolyser:'electro',fuelcell:'fuelcell',liquefier:'cryo',scrubber:'co2',injector:'co2',injectora:'co2b',cryotank:'cryo',cryotankl:'cryo',gvent:'electro',gfilter:'gasmix',gmixer:'gasmix',xgasfurnace:'gasfurnace',steel:'alloys',ceramic:'alloys',rglass:'alloys',gpipe:'gas',xcompost:'compost',xkitchen:'kitchen',xseed:'collectSeeds',breeder:'breeding',aicomp:'computing',gtube:['green','tube'],shelter:'never',slim:'beds',pot:'beds',deepbed:'carrot',treebed:'apple',support:'tomato',dlink:'dlink',dctrl:'digital',dcable:'digital',drack:'digital',dterm:'digital',din:'dataio',dout:'dataio',disk1:'digital',disk4:'density4',disk16:'density16',disk64:'density64',wbeacon:'beacon',term:'pad',belt:'miner',hin:'hatch',hout:'hatch',wpass:'hatch',split:'routes',merge:'routes',sort:'sorting',fout:'sorting',pmerge:'sorting',wterm:'screens',sci2:'potato',sci3:'strawberry',sci4:'centrifuge',xfurnace:'factory',xgrinder:'factory',xpress:'factory',xcentrifuge:'factory',xprinter:'factory'};

// made for a project that is not in the tree yet: only the dev window hands these out
export const gatesOf=id=>[GATE[id]||(TECH[id]?id:[])].flat(),unreleased=k=>!!GATE[k]&&GATE[k]!=='never'&&gatesOf(k).some(t=>!TECH[t]);
// The first garden bed needs no research: Garden beds costs field packs, and those need lettuce from a bed
const noBed=()=>!made('bed')&&Array.from({length:beds()},(_,i)=>'p'+i).every(k=>gm.S.off[k]);
export const known=id=>{if(id==='beds'&&!gm.S.tech.beds)return noBed();return gatesOf(id).every(t=>gm.S.tech[t]);},recipeName=id=>TECH[id]?TECH[id][5]:RECIPES.find(r=>r[0]===id)[1];

// is this point in a greenhouse of any shape? Whatever grows asks with its middle
export const greenAt=(x,y)=>isGreen(gm.KM.get(gxOf(x)+','+gyOf(y))),inGreen=i=>{const {r}=spot(i);return greenAt(r.x+r.w/2,r.y+r.h/2);};
// how many times as fast a place grows by day: ordinary glass, or a large dome with reinforced panes (gm.PN, see remap())
export const GLASS=1.5,PANES=1.75,glassAt=(x,y)=>gm.PN.has(gxOf(x)+','+gyOf(y))?PANES:greenAt(x,y)?GLASS:1,sunOf=q=>{const {r,t}=spot(q);return Math.max(t.tree?GLASS:1,glassAt(r.x+r.w/2,r.y+r.h/2));};

export const rtgNow=()=>gm.S.objs.reduce((a,o)=>a+((o.k==='rtg'||o.k==='shelter')&&gm.LINK.has('g'+o.id)?genOf(o,1):0),0);

export const jobP=(j=gm.S.job)=>{return j?((j.done||0)+(1-Math.min(1,Math.max(0,j.t/8))))/(j.n||1):0;},jobLeft=(j=gm.S.job)=>{return j?Math.max(0,Math.ceil(j.t))+8*Math.max(0,(j.n||1)-(j.done||0)-1):0;};
// a formatted drive (disk@17) has no entry of its own: its name comes from its record
export const ITEMN=new Proxy({...Object.fromEntries(KEYS.map(k=>[seedOf(k),(CROPS[k].one||CROPS[k].n)+' seeds'])),xcompost:'Compost bin',...Object.fromEntries(Object.keys(COZY).map(k=>[k,COZY[k].n])),xseed:'Seed table',breeder:'Breeding table',picker:'Automatic picker',sower:'Automatic sower',farmcart:'Farm rover',farmpc:'Farm computer',gaspc:'Gas computer',plantfood:'Plant food',wrecycle:'Water recycler',gtank:'Gas tank',gtankl:'Large gas tank',gtanks:'Steel gas tank',lining:'Furnace lining',panes:'Reinforced panes',gvalve:'Gas valve',gpump:'Gas pump',electrolyser:'Electrolyser',fuelcell:'Fuel cell',liquefier:'Liquefier',scrubber:'CO2 scrubber',injector:'Greenhouse injector',injectora:'Advanced injector',cryotank:'Cryogenic tank',cryotankl:'Large cryogenic tank',gvent:'Oxygen vent',gfilter:'Gas filter',gmixer:'Gas mixer',xgasfurnace:'Gas furnace',gpipe:'Gas pipe',xkitchen:'Kitchen',jam:'Strawberry jam',juice:'Grape juice',sauce:'Tomato sauce',flour:'Wheat flour',support:'Plant support',glight:'Shared grow light',tomato:'Tomato',grapes:'Grapes',slim:'Slim planter',pot:'Plant pot',deepbed:'Deep bed',treebed:'Tree bed',apple:'Apple',gshelf:'Growing shelf',watertray:'Water tray',dlink:'Data link',dctrl:'Data controller',dcable:'Data cable',drack:'Drive rack',dterm:'Storage terminal',din:'Import port',dout:'Export port',disk1:'Blank 1K drive',disk4:'Blank 4K drive',disk16:'Blank 16K drive',disk64:'Blank 64K drive',"xfurnace":"Furnace machine","xgrinder":"Grinder machine","xpress":"Press machine","xcentrifuge":"Centrifuge machine","xprinter":"3D printer unit","chest": "Small chest", "locker": "Storage chest", "vault": "Large chest", "silo": "Industrial chest",shelter:'Starter shelter',sci1:'Field pack',sci2:'Tech pack',sci3:'Advanced pack',sci4:'Deep space pack',pad:'Landing pad',drip:'Drip irrigation',drip2:'Water saver',miner:'Ice mining rig',orerig:'Ore rig',belt:'Belt',belt2:'Belt Mk II',belt3:'Belt Mk III',belt4:'Belt Mk IV',hin:'Input hatch',hout:'Output hatch',wpass:'Wall pass',split:'Splitter',merge:'Merger',sort:'Sorter',under:'Underground belt',fout:'Filter hatch',pmerge:'Priority merger',brush:'Panel brushes',cargo:'Cargo airlock',hop2:'Bigger hopper',lettuce:'Lettuce',potato:'Potato',strawberry:'Strawberry',herbs:'Herbs',carrot:'Carrot',wheat:'Wheat',ice:'Ice',iron:'Iron ore',silicon:'Silicon',copper:'Copper ore',titanium:'Titanium',uranium:'Uranium',cable:'Cable',pole:'Cable pole',solar:'Solar panel',solar2:'Large solar panel',bat:'Battery',bat2:'Large battery',rtg:'RTG',rtg2:'Large RTG',room:'Base room',tube:'Tube',gtube:'Glass corridor',green:'Greenhouse room',bigdome:'Large glass dome',printer:'3D printer',airtank:'Bigger air tank',ipick:'Iron pick',boots:'Springy boots',pack:'Bigger backpack',pack2:'Large backpack',term:'Shop terminal',melt:'Ice melter',cot:'Bed',shelf:'Shelf',bike:'Exercise bike',lab:'Research station',aicomp:'AI computer',rug:'Woven rug',bed:'Garden bed',door:'Airlock',cat:'Moon cat',lights:'Fairy lights',quartz:'Quartz',window:'Window',wterm:'Wall shop screen',beacon:'Beacon',garage:'Hangar',gasbay:'Gas hangar',canister:'Empty canister',canisterh:'Hydrogen canister',wbeacon:'Wall beacon',ironbar:'Iron plate',copperbar:'Copper ingot',qsand:'Quartz sand',glass:'Glass',wtank:'Water tank',o2gen:'Oxygen generator',pipe:'Pipe',wafer:'Silicon wafer',tipow:'Titanium powder',talloy:'Titanium alloy',upow:'Uranium powder',uenr:'Enriched uranium',pellet:'Fuel pellet',steel:'Hardened steel',ceramic:'Industrial ceramics',rglass:'Reinforced glass',press:'Press',centrifuge:'Centrifuge',furnace:'Furnace',grinder:'Grinder'},{get:(o,k)=>o[k]??(isDrive(k)?driveName(k):undefined)}),ALL=Object.keys(ITEMN),// everything that may be stored on a data drive: every item but a drive with a number, which is no entry of ALL
STOCK=[...BULK,...ALL.filter(k=>!BULK.includes(k))],canStore=k=>ALL.includes(k),hopN=()=>usedCells(gm.S.hop),hopCap=()=>up('hop2')?32:16;

export const RGRP=[['Storage',["chest", "locker", "vault", "silo"]],['Digital storage',['dctrl','dcable','drack','dterm','din','dout','dlink','disk1','disk4','disk16','disk64']],['First base',['room','door','wtank','o2gen','melt','cot']],['Science',['sci1','sci2','sci3','sci4']],['Farming',['slim','pot','deepbed','treebed','gshelf','watertray','support','glight','drip','drip2','xcompost','wrecycle','xseed','breeder','picker','sower','xkitchen','farmcart','farmpc']],['Trade',['pad','term','bike']],['Belts and mining',['miner','orerig','belt','belt2','belt3','belt4','hout','hin','wpass','split','merge','sort','fout','pmerge','under']],['Machines',['furnace','grinder','press','centrifuge','lab','aicomp','xfurnace','xgrinder','xpress','xcentrifuge','xprinter']],['Gas',['gtank','gtankl','gtanks','gvalve','gpump','gpipe','electrolyser','gvent','gfilter','gmixer','gaspc','xgasfurnace','lining','scrubber','injector','injectora','liquefier','cryotank','cryotankl','canister']],['Power',['solar','solar2','bat','bat2','rtg','rtg2','fuelcell','cable','pole']],['Base',['pipe','tube','garage','gasbay','green','gtube','bigdome','panes','cargo','hop2','window','beds']],['Gear and gadgets',['airtank','ipick','brush','beacon','wbeacon','wterm']]];
// The category of an item in the Build window. It follows from the group of its recipe above, so something new only needs a place in RGRP;
// a new group can point to a category here, or becomes one of its own. PART_OF is for items that belong elsewhere than their group
export const BUILD_CATS=['Farming','Storage','Data','Power','Logistics','Gas','Machines','Rooms','Air and water','Extras'];
const GROUP_IN={'Digital storage':'Data','First base':'Air and water',Trade:'Extras','Belts and mining':'Logistics',Base:'Rooms','Gear and gadgets':'Extras'},
PART_OF={room:'Rooms',door:'Rooms',shelter:'Rooms',cot:'Extras',pad:'Logistics',miner:'Machines',orerig:'Machines',printer:'Machines',brush:'Power',pipe:'Air and water',bed:'Farming'};
export const buildCat=k=>{const g=PART_OF[k]?null:RGRP.find(g=>g[1].includes(k));return PART_OF[k]||(g?GROUP_IN[g[0]]||g[0]:'Extras');};

// What is made of more than one ingredient, by its product: cost for one piece, and t in seconds. A gas furnace makes them in its high heat, see mixes in XDEF.
// Its uses in the 3D printer are counted back to raw ore through this table too (rawOf in ui.js).
// The player sets a furnace to one of them (o.pick holds the product), and then it takes only these ingredients, each in a slot of its own
export const MIXES={
 steel:{cost:{ironbar:2,titanium:1},t:8},
 ceramic:{cost:{quartz:3,ice:1},t:6},
 rglass:{cost:{glass:2,titanium:1},t:8}
};
// refined material: the raw ore it starts as, and how
export const FROM={ironbar:['iron','Smelt iron ore in the furnace'],copperbar:['copper','Smelt copper ore in the furnace'],glass:['quartz','Grind quartz, then fire the sand'],wafer:['silicon','Smelt silicon in the furnace'],talloy:['titanium','Grind titanium, then press the powder'],pellet:['uranium','Grind, centrifuge (2 to 1), then press',2]};

// seconds in each machine for one of each refined material
// seconds for one piece in each machine. The furnace is the electric one, as in MACH.furnace and XDEF.xfurnace: change the three together
export const STEPS={ironbar:{furnace:16},copperbar:{furnace:16},wafer:{furnace:16},glass:{grinder:5,furnace:16},talloy:{grinder:5,press:10},steel:{furnace:32,xgasfurnace:MIXES.steel.t},ceramic:{xgasfurnace:MIXES.ceramic.t},rglass:{grinder:10,furnace:32,xgasfurnace:MIXES.rglass.t},pellet:{grinder:10,centrifuge:15,press:10}},PRE={glass:['qsand'],talloy:['tipow'],pellet:['uenr','upow']};

export const WHERE={...Object.fromEntries(Object.keys(MIXES).map(k=>[k,'Set a gas furnace to it'])),...Object.fromEntries(SEEDS.map(k=>[k,'Take seeds from a ripe plant, or use a Seed table'])),lettuce:'Grow it in a bed and store it',potato:'Grow it in a bed and store it',strawberry:'Grow it in a bed and store it',herbs:'Grow it in a bed, planter or pot',carrot:'Grow it in a bed and store it',tomato:'Grow it in a bed, planter or pot',grapes:'Grow them on a plant support',wheat:'Grow it in a bed, planter or pot',apple:'Grow them in a tree bed',iron:'Mine it to the east',silicon:'Purple crystals to the south',copper:'Mine it a bit further out',titanium:'Mine it far out',uranium:'Mine it furthest out'};

export const recIcon=id=>ic(id==='beds'?'bed':id==='brush'?'gear':id);

export function recState(r){const [id,,,c]=r,l=lvl(id),j=station().job;return l>=c.length?['done','Done']:!j&&wanted(station())?.id===id?['busy',linkState(printLink(station())).on?'Fetching':'Waiting']:j&&j.id===id?['busy',(j.n||1)>1?`Printing ${(j.done||0)+1}/${j.n}`:'Printing']:elsewhere(id,station())?['busy','Elsewhere']:canPay(c[l])?['ok','Ready']:['no','Missing'];}

export const TAG={statue:'Statue',gasbay:'Gas hangar',canister:'Canister',canisterh:'Canister',gtankl:'Big gas tank',gtanks:'Steel tank',lining:'Lining',panes:'Panes',wrecycle:'Recycler',glight:'Grow light',picker:'Picker',sower:'Sower',farmcart:'Farm rover',farmpc:'Farm PC',gaspc:'Gas PC',dlink:'Data link',dctrl:'Controller',drack:'Drive rack',dterm:'Terminal',din:'Import',dout:'Export',dcable:'Data cable',under:'Underground',hin:'Input',hout:'Output',wpass:'Wall pass',miner:'Ice rig',orerig:'Ore rig',wtank:'Water tank',o2gen:'O2 gen',press:'Press',centrifuge:'Centrifuge',furnace:'Furnace',grinder:'Grinder',beacon:'Beacon',wbeacon:'Wall beacon',printer:'Printer',solar2:'Big solar',bat2:'Big battery',rtg:'RTG',rtg2:'Big RTG',green:'Greenhouse',garage:'Hangar',solar:'Solar',bat:'Battery',pole:'Pole',room:'Room',tube:'Tube'};

export const PART={...Object.fromEntries(Object.keys(COZY).map(k=>[k,COZY[k].n])),gtank:'Gas tank',gtankl:'Large gas tank',gtanks:'Steel gas tank',gvalve:'Gas valve',gpump:'Gas pump',electrolyser:'Electrolyser',fuelcell:'Fuel cell',liquefier:'Liquefier',scrubber:'CO2 scrubber',injector:'Greenhouse injector',injectora:'Advanced injector',cryotank:'Cryogenic tank',cryotankl:'Large cryogenic tank',gvent:'Oxygen vent',gfilter:'Gas filter',gmixer:'Gas mixer',xgasfurnace:'Gas furnace',wrecycle:'Water recycler',glight:'Shared grow light',picker:'Automatic picker',sower:'Automatic sower',farmcart:'Farm rover',farmpc:'Farm computer',gaspc:'Gas computer',slim:'Slim planter',pot:'Plant pot',deepbed:'Deep bed',treebed:'Tree bed',gshelf:'Growing shelf',watertray:'Water tray',dlink:'Data link',dctrl:'Data controller',drack:'Drive rack',dterm:'Storage terminal',din:'Import port',dout:'Export port',pad:'Landing pad',wtank:'Water tank',hin:'Input hatch',hout:'Output hatch',wpass:'Wall pass',split:'Splitter',merge:'Merger',sort:'Sorter',under:'Underground belt',fout:'Filter hatch',pmerge:'Priority merger',"xfurnace":"Furnace","xgrinder":"Grinder","xpress":"Press","xcentrifuge":"Centrifuge","xprinter":"3D printer",xcompost:'Compost bin',xkitchen:'Kitchen',xseed:'Seed table',breeder:'Breeding table',"chest": "Small chest", "locker": "Storage chest", "vault": "Large chest", "silo": "Industrial chest",shelter:'Shelter',miner:'Ice rig',orerig:'Ore rig',beacon:'Beacon',solar:'Solar panel',bat:'Battery',pole:'Cable pole',room:'Base room',tube:'Tube',gtube:'Glass corridor',solar2:'Large solar panel',bat2:'Large battery',rtg:'RTG',rtg2:'Large RTG',green:'Greenhouse room',bigdome:'Large glass dome',garage:'Hangar',gasbay:'Gas hangar'},SIZE={...Object.fromEntries(Object.keys(COZY).map(k=>[k,[COZY[k].w,COZY[k].h]])),gtank:[14,16],gtankl:[26,16],gtanks:[34,20],liquefier:[24,16],gaspc:[16,16],scrubber:[16,12],injector:[12,10],injectora:[12,10],cryotank:[26,18],cryotankl:[40,24],gvalve:[12,8],gpump:[16,12],electrolyser:[24,16],fuelcell:[24,16],gvent:[12,10],gfilter:[16,12],gmixer:[24,16],xgasfurnace:[24,16],wrecycle:[16,16],glight:[8,8],slim:[24,8],pot:[8,8],deepbed:[24,16],treebed:[24,24],gshelf:[24,8],watertray:[24,16],garage:[64,28],gasbay:[64,28],dctrl:[16,16],drack:[16,16],dterm:[16,12],din:[16,16],dout:[16,16],pad:[88,48],wtank:[14,16],hin:[8,8],hout:[8,8],wpass:[8,8],split:[8,8],merge:[8,8],sort:[8,8],under:[8,8],fout:[8,8],pmerge:[8,8],"xfurnace":[18,13],"xgrinder":[16,13],"xpress":[18,13],"xcentrifuge":[18,13],"xprinter":[20,13],xcompost:[16,16],xseed:[16,16],breeder:[16,16],picker:[16,16],sower:[16,16],xkitchen:[16,16],farmcart:[16,16],farmpc:[16,16],"chest": [16, 10], "locker": [18, 12], "vault": [20, 12], "silo": [22, 14],shelter:[44,20],miner:[16,16],orerig:[16,16],beacon:[8,8],solar:[25,16],bat:[16,14],pole:[6,6],room:[T,T],tube:[T,T],gtube:[T,T],green:[T,T],bigdome:[2*T,2*T],solar2:[40,24],bat2:[26,18],rtg:[16,12],rtg2:[24,16]};

// what is wrong with a bed, and what that does to it
export const WHY={air:'no air',water:'no water',bulb:'no light'};
// rooms only use power for air and lights once the base has air, or is being filled
export const airedRooms=()=>gm.S.bar>=.5||gm.genOn?gm.S.rooms.length:0,lifeUse=()=>airedRooms()*.2/60;
 // ventilation only
// pressure: the oxygen generator tops the base up from the water tank, and the base slowly leaks
export const PNODE=['melt','wtank','o2gen'],LEAK=.004,O2KW=8,O2WATER=1/20;
export const o2Rate=()=>.24/Math.max(1,gm.S.rooms.length),o2Can=()=>waterIn(supplyOf('o2gen'))>1e-6;
// The generator runs only as hard as it has to. o2Need: the part of full speed, 0 to 1, that brings the base from this pressure to its
// setting by the end of a step, with the leak of that step made good. O2KW and O2WATER (water a second) are what it takes at full speed.
export const o2Need=(bar,dt)=>dt>0?Math.max(0,Math.min(1,(gm.S.setbar/(1-LEAK*dt)-bar)/(o2Rate()*dt))):0;
// the pressure after a step in which the generator ran at this part of full speed. Above the setting the base lets air out
export function barAfter(bar,part,dt){const t=gm.S.setbar,b=bar+o2Rate()*part*dt,n=Math.max(0,b-LEAK*b*dt-(b>t+.02?.03*dt:0));return Math.abs(n-t)<1e-9?t:n;}
export const lightUse=()=>airedRooms()*.1/60;
export const MACH={furnace:{box:'furn',in:'fin',out:'fout',kw:1.5,t:16,make:{iron:'ironbar',copper:'copperbar',qsand:'glass',silicon:'wafer'},takes:'iron, copper, silicon or quartz sand'},grinder:{box:'grind',in:'gin',out:'gout',kw:1.5,t:5,make:{quartz:'qsand',titanium:'tipow',uranium:'upow'},takes:'quartz, titanium or uranium'},press:{box:'press',in:'pin',out:'pout',kw:4,t:10,make:{tipow:'talloy',uenr:'pellet'},takes:'titanium powder or enriched uranium'},centrifuge:{box:'cent',in:'cin',out:'cout',kw:6,t:15,need:2,make:{upow:'uenr'},takes:'uranium powder, 2 at a time'}};

// The furnace in the shelter works at its starter speed until the base has a furnace: the fixed one, a loose one or a gas furnace. It also ends after the first PODFURN.first items. Either way it ends for good:
// gm.S.sh.fast counts those (missing: none yet), endQuick() fills it up as soon as a furnace stands in the base, and no text shows it. After that it takes as long as every electric furnace
const baseFurnace=()=>up('furnace')||gm.S.objs.some(o=>o.k==='xfurnace'||o.k==='xgasfurnace');
// while something is being placed it can still be cancelled, so that does not count yet
export const endQuick=()=>{if(!gm.arr&&(gm.S.sh.fast||0)<PODFURN.first&&baseFurnace())gm.S.sh.fast=PODFURN.first;};
export const podQuick=()=>(gm.S.sh.fast||0)<PODFURN.first&&!baseFurnace(),podFurnT=()=>podQuick()?PODFURN.t:MACH.furnace.t;
export const busyWith=(id,s=gm.S)=>{const M=MACH[id];return(s===gm.S?owned(id):id==='furnace'&&!!pod())&&Object.keys(s[M.in]).find(k=>s[M.in][k]>=(M.need||1)&&M.make[k]);};
// power history, saved with the farm: a point every 2s (5 min), 15s (30 min) and 2 min (5 h)
export const PW=[{step:2,keep:150},{step:15,keep:120},{step:120,keep:150}];

export const RANGES=[60,300,600,1800,3600,10800,18000].map(s=>[timeText(s),s]);
