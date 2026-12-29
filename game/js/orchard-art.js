// Register orchardSprites in SPR before the first spr() lookup.
import { packet } from './seed-art.js';

export const orchardSprites = {
  bigdome: ['..llll..','.lTcccl.','lTlccClC','lclcCCcC','lclcCCcC','CGEGGGgC','.egggde.','..dddd..'],
  panes: ['jjjjjjj.','jTlcclj.','jlccljjj','jcclTjlj','jclTljcj','jjjjjjcj','..jlcclj','..jjjjjj'],
  orchard: ['...GGg..','.GGruGg.','GuGggGrg','grggugdd','.ddnbd..','...Bb...','..gnbg..','.dGgggd.'],
  treebed: ['.BBBBBB.','BnnGGnnB','BnGgbnnB','BngnbnnB','BnnnbnnB','BnnnbnnB','byBBBByb','.nnnnnn.'],
  apple: ['....nGG.','...bng..','.RRrRrr.','RRwRrrrr','RrRrrrrr','rrrrrrrn','.rrrrrn.','..rnrr..'],
  seedApple: packet('R','wnGG','RrRr','rrrr','wrwr'),
};

// In base-art paintRoom after clipping d<0, set(x,y,domePixel(s.turn,u,v,d,at(x,y,false),s.panes))
// panes: reinforced glass, with half as many ribs, steel edges and brighter light on the floor
// and continue. Keep the later door and night passes. Use one floor throughout.
// Turns NW NE SE SW = 0 1 2 3 (sides wwnn, q=56, full inner corner).
// u,v are integer pixel indices, d is the existing shapeDepth at the pixel centre.
export function domePixel(turn,u,v,d,floor,panes) {
  const x=u+.5-(turn===0||turn===3?56:0), y=v+.5-(turn<2?56:0);
  const light=-(x+y)/80;
  if(d>=7) {
    // Paired crescent reflections fade into the floor, underneath all plants.
    const shine=x<-9&&y<-10&&((d>12&&d<14)||(d>16&&d<17&&x<-22));
    const f=d<10?.82:shine?panes?1.3:1.17:x>10&&y>8&&d>12&&d<14?.92:1;
    return f===1?floor:floor.map(c=>c*f);
  }
  // 24 panes around a common centre. The doubled ribs straddle quarter seams.
  const p=Math.floor((Math.atan2(y,x)/Math.PI+1)*168)%(panes?28:14);
  if(d>=5) return d<6?[47,99,91]:[58,75,85];
  if(panes) {
    if(d<1) return [255,255,255];
    if(d<2||!p||p===27) return p&&p!==27?[150,170,196]:[70,84,112];
    if((p+Math.floor(d))%14===7) return [240,255,255];
    return [120+light*30,205+light*25,226+light*18];
  }
  if(d<1) return [245,255,248];
  if(d<2||p===13) return [177,208,213].map(c=>c+light*22);
  if(!p) return [104,137,157];
  const glint=p+Math.floor(d);
  if(glint===7||glint===8) return [226,255,250];
  return [86+light*35,168+light*28,192+light*20];
}

// Call in the object pass with the world's R and the 24x24 top-left.
// Omit stage for an empty bed or placement ghost. After picking use 'bare'.
export function paintTreeBed({x,y},R,{stage,wet=false}={}) {
  const rect=(a,b,w,h,c)=>R(x+a,y+b,w,h,c);
  rect(1,1,22,23,'#493344');
  rect(0,0,24,22,'#996044');
  rect(1,0,22,21,'#e0a566');
  rect(2,2,20,17,wet?'#4c3330':'#7b5644');
  for(let j=4;j<19;j+=4) rect(3,j,18,1,wet?'#39262c':'#684738');
  for(const i of [0,20]) {
    rect(i,19,4,4,'#607287');
    rect(i,19,4,2,'#c3d8d8');
    rect(i+1,20,1,1,'#536377');
  }
  rect(4,19,16,1,'#ffda91');
  if(!stage) return;
  const wood='#87492f', bark='#d69550';
  rect(7,16,10,2,'#39262c');
  rect(9,15,6,2,wood);
  rect(10,10,4,6,wood);
  rect(11,10,2,6,bark);
  if(stage==='sapling') {
    rect(7,9,4,2,'#85cf55'); rect(9,11,3,1,'#42854a');
    rect(12,7,4,3,'#53a747'); rect(14,7,3,1,'#bfeb73');
    return;
  }
  for(const [a,b,w,h] of [[7,10,10,2],[6,7,2,4],[16,8,2,3],[12,5,2,6],[9,4,4,2]])
    rect(a,b,w,h,wood);
  rect(7,10,9,1,bark); rect(12,6,1,5,bark);
  rect(6,7,1,4,bark); rect(16,8,1,3,bark); rect(9,4,4,1,bark);
  if(stage==='bare') return;
  if(stage==='withered') {
    for(const [a,b] of [[5,7],[9,4],[16,8],[6,15],[18,16]]) {
      rect(a,b,3,1,'#d49b4c'); rect(a+1,b+1,2,2,'#995035');
    }
    return;
  }
  for(const [a,b] of [[3,5],[12,5],[7,0]]) {
    rect(a+2,b,5,9,'#215544'); rect(a,b+2,9,5,'#215544');
    rect(a+1,b+2,7,5,'#428b41'); rect(a+2,b+1,5,4,'#72b746');
    rect(a+2,b+2,2,1,'#caef75'); rect(a+6,b+5,2,1,'#63ab41');
  }
  for(const [a,b] of [[6,9],[12,4],[16,10]]) {
    if(stage==='blossom') {
      rect(a-1,b,3,1,'#ffb5cf'); rect(a,b-1,1,3,'#fff3ee'); rect(a,b,1,1,'#ffbe52');
    } else if(stage==='ripe') {
      rect(a,b-2,1,2,wood); rect(a-1,b,3,4,'#95283e');
      rect(a-2,b,5,3,'#ed3943'); rect(a-1,b,1,1,'#ffe2ac');
    }
  }
}
