// Items are stored on each placed object, never in the shared base inventory.
import { gm } from './state.js';
export const capacities={chest:8,locker:16,vault:32,silo:64};
export const isChest=o=>!!o && Object.hasOwn(capacities,o.k);
export const currentChest=()=>gm.S.objs.find(o=>o.id===gm.chestId&&isChest(o));
export const chestBox={
 o:()=>currentChest()?.items||{}, get l(){return 'chestGrid'+gm.chestId;},
 w:()=>capacities[currentChest()?.k]>=32?8:4,
 n:()=>capacities[currentChest()?.k]||0,ok:()=>!!currentChest()
};
export function bindChest(o){
 gm.chestId=o.id; o.items??={};
 const el=document.getElementById('chestName');
 el.value=o.label||'';el.placeholder='Chest '+o.id;
}

// All four lids start three pixels above the footprint (see topOf).
// The lamp on the latch is dark when the container is empty.
const boxes = {
  chest: {
    enamel: ['#ffe4a0','#eda855','#b56838'],
    rows: [
      '..############..',
      '.#wwwwwwwwwwaa#.',
      '#watbbbbbbbbtaa#',
      '#aatbbbbbbbbtab#',
      '#bbtcccccccctbc#',
      '######mmmm######',
      '#tbbbc#ll#cbbbt#',
      '#mbbbc#ww#cbbbm#',
      '#mbbbc####cbbbm#',
      '#mccccccccccccm#',
      '#tmmmmmmmmmmmmk#',
      '.##############.',
      '.###........###.'
    ]
  },
  locker: {
    enamel: ['#aff4ff','#55bfdf','#317da8'],
    rows: [
      '.################.',
      '#wwwwwwwwwwwwwwtt#',
      '#tbaaaaaamaaaaaab#',
      '#mbbbbbbbmbbbbbbc#',
      '#tmmmmmmmmmmmmmmk#',
      '##################',
      '#tabbbbb##bbbbbbm#',
      '#mbcccbb##bbcccbk#',
      '#mbbbb#tllm#bbbbk#',
      '#mbbbb#w##t#bbbbk#',
      '#mbbbb#t##m#bbbbk#',
      '#mbbbbc####cbbbbk#',
      '#mcccccc##cccccck#',
      '#ttmmmmmmmmmmmmmk#',
      '.####........####.'
    ]
  },
  vault: {
    enamel: ['#c9f595','#85c763','#40785a'],
    rows: [
      '..################..',
      '.#wwwwwwwwwwwwwwtt#.',
      '#twtaaaaaaaaaaaatwt#',
      '#tmtbbccccccccbbtmt#',
      '#mmmbbbbbbbbbbbbmmm#',
      '#tmmccccmmmmcccctmk#',
      '#######mttttm#######',
      '#tabbb#twmmwt#bbbat#',
      '#mmcb#tm#ll#mt#bcmm#',
      '#tbbb#tm#ww#mt#bbbt#',
      '#mmcb#km####mk#bcmm#',
      '#mbbbc#kmmmmk#cbbbm#',
      '#tccccckkkkkkccccct#',
      '#mmmmmmmmmmmmmmmmmk#',
      '.#####........#####.'
    ]
  },
  silo: {
    enamel: ['#e0caff','#a184e6','#654894'],
    rows: [
      '...################...',
      '..#wwwwwwwwwwwwwwtt#..',
      '.#ttaabbbbbbbbbbaatt#.',
      '#tmtbbckkkkkkkkcbbtmt#',
      '#tmtbbcttttttttcbbtmt#',
      '#mmmaaaaaaaaaaaaaammm#',
      '#tmtbbbbbbbbbbbbbbtmt#',
      '######################',
      '#tmtbaaaa####aaaabtmt#',
      '#mkmcbbb#tllt#bbbcmkm#',
      '#tmtcbbb#mwwm#bbbctmt#',
      '#mkmcccc#mmmm#ccccmkm#',
      '#tmtbbbb######bbbbtmt#',
      '#mkmccccccccccccccmkm#',
      '#tmtmmmmmmmmmmmmmmtmt#',
      '.#mkkkmmmmmmmmmmkkkm#.',
      '..####..........####..'
    ]
  }
};

const pictures = new Map();
export function paintChest(o,g) {
  const filled = Object.values(o.items||{}).some(Boolean);
  const key = o.k + filled;
  let c = pictures.get(key);
  if(!c) {
    const {enamel:[a,b,shade],rows} = boxes[o.k];
    const colors = {'#':'#241f36',k:'#413951',m:'#716e8b',t:'#afb9d1',
      w:'#fff4da',a,b,c:shade,l:filled?'#ffe284':'#3c354e'};
    c = document.createElement('canvas');
    c.width = o.w;
    c.height = o.h+3;
    const ctx = c.getContext('2d');
    rows.forEach((row,y)=>[...row].forEach((ch,x)=>{
      if(ch==='.') return;
      ctx.fillStyle = colors[ch];
      ctx.fillRect(x,y,1,1);
    }));
    pictures.set(key,c);
  }
  g.drawImage(c,Math.round(o.x),Math.round(o.y)-3);
}
