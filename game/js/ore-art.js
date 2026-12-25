// World deposits only. Each piece has its own lit face and disappears in one dig.
import { over } from './core.js';
import { grounded } from './relief-art.js';
import { gm } from './state.js';
import { leftOf, P } from './sim.js';
import { MCOL } from './data.js';

// # outline, s shaded face, m material, l lit face, * glint. Each layout lists
// the left edge and bottom row of each piece, from the back towards the player.
const iron = [
  ['..###..','.#***l#','#*llll#','#llmmm#','#lmmms#','#mssms#','.#mss#.','..###..'],
  ['.###.','#**l#','#*lm#','#mms#','.###.'],
  ['.####.','#***l#','#*llm#','#lmms#','.#ss#.','..##..']
];
const silicon = [
  ['.....##','....#*#','...#*l#','..#*lm#','..#llm#','.#llms#','.#lmms#','#lmms#.','#mms#..','#ss#...','.##....'],
  ['...##','..#*#','.#*l#','.#*m#','#llm#','#lms#','#ms#.','.##..'],
  ['...##','..#*#','.#*m#','#lls#','#ms#.','.##..']
];
const quartz = [
  ['..##..','.#**#.','#*llm#','#*lms#','#*lms#','#llms#','#llms#','#lmms#','#lmms#','#mmss#','.#ss#.','..##..'],
  ['..#..','.#*#.','#*lm#','#*ms#','#lms#','#lms#','#mss#','.###.'],
  ['..#..','.#*#.','#*lm#','#lms#','#mms#','.###.']
];
const copper = [
  ['...####..','..#***l#.','.#*lmmlm#','#*lmsmlm#','#lmsllms#','#lmmmms#.','.#####...'],
  ['..##.','.#*l#','#*lm#','#ms#.','###..'],
  ['..###.','.#**l#','#*lmm#','#lmsm#','#mml#.','.###..']
];
const titanium = [
  ['..########.','.#*****lll#','#llllmmmmm#','#mmmmmsss#.','.########..'],
  ['..#######','.#****lm#','#lllmmm#.','#mmsss#..','.#####...'],
  ['.#####.','#***ll#','#lmmms#','.#####.']
];
const uranium = [
  ['..#####','.#****#','#lllls#','#*lmms#','#llmms#','#lmmms#','#lmmms#','#mmmss#','#msss#.','#####..'],
  ['.####','#**l#','#llm#','#mms#','####.'],
  ['.####.','#**ll#','#llmm#','#lmms#','#mms#.','####..']
];
const ice = [
  ['.###...','.#**##.','.#*lll#','.#*lmm#','.#llmm#','.#lmms#','#*lmms#','#llmss#','#lmss#.','#mss#..','.###...'],
  ['##....','#*##..','#*ll#.','.#*lm#','.#llm#','.#lms#','..#ms#','...##.'],
  ['....##','..##*#','.#*ll#','#*llm#','#llms#','#lms#.','.###..']
];

const deposits = {
  iron: ['#733847','#e98552',iron,[
    [[4,6,0],[0,9,2],[11,7,1],[5,11,1],[10,11,1]],
    [[7,7,0],[2,6,1],[0,11,1],[9,11,2],[4,11,1]],
    [[2,7,0],[9,7,2],[5,11,1],[0,10,1],[10,11,1]]
  ]],
  silicon: ['#533d91','#b39af6',silicon,[
    [[5,8,0],[1,8,1],[11,8,2],[7,11,2],[2,11,2]],
    [[2,8,0],[8,7,1],[11,10,2],[5,11,2],[0,11,2]],
    [[7,8,0],[3,7,1],[0,9,2],[10,11,2],[5,11,2]]
  ]],
  quartz: ['#a64e91','#ffcae0',quartz,[
    [[5,9,0],[0,8,1],[11,9,1],[3,11,2],[8,11,2]],
    [[3,9,0],[9,7,1],[0,10,2],[11,11,2],[6,11,1]],
    [[7,9,0],[2,7,1],[11,10,2],[0,11,2],[5,11,2]]
  ]],
  copper: ['#216060','#65e3b4',copper,[
    [[3,7,0],[0,8,1],[10,8,2],[3,11,2],[9,11,1]],
    [[1,7,0],[9,7,2],[11,11,1],[5,11,2],[0,11,1]],
    [[6,7,0],[1,8,2],[0,11,1],[10,11,2],[5,11,1]]
  ]],
  titanium: ['#657299','#e2edff',titanium,[
    [[3,5,0],[0,8,1],[9,8,2],[7,11,1],[0,11,2]],
    [[1,5,0],[7,8,1],[0,8,2],[0,11,1],[9,11,2]],
    [[4,4,0],[0,7,1],[8,8,2],[0,11,2],[7,11,1]]
  ]],
  uranium: ['#38723e','#aff655',uranium,[
    [[5,7,0],[0,8,2],[11,7,1],[5,11,1],[10,11,1]],
    [[2,8,0],[9,7,2],[0,11,1],[10,11,1],[5,10,1]],
    [[8,8,0],[3,6,1],[0,10,1],[6,11,2],[11,11,1]]
  ]],
  ice: ['#3574aa','#99e4ff',ice,[
    [[5,8,0],[0,9,1],[10,9,2],[5,11,2]],
    [[7,8,0],[1,8,1],[10,11,2],[3,11,1]],
    [[3,8,0],[9,9,2],[0,11,1],[6,11,2]]
  ]]
};

const bed = [
  '....########....',
  '..##llmmssmm##..',
  '.#lmss####ssml#.',
  '#lmss######ssms#',
  '#ms##sssss##sss#',
  '.##mmlmmllmm###.',
  '...#########....'
];

// The outline is a deeper tone of the material itself, light on the side of the sun, so a deposit belongs to the ground.
const mix = (a,b,t) => '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-t)+parseInt(b.slice(i,i+2),16)*t).toString(16).padStart(2,'0')).join('');
const lit = (rows,i,j) => /[^#.]/.test((rows[j+1]?.[i]??'.')+(rows[j][i+1]??'.')+(rows[j+1]?.[i+1]??'.'));

function stamp(g, rows, x, bottom, palette) {
  for (let j=0; j<rows.length; j++) {
    const row=rows[j];
    for (let i=0; i<row.length; i++) {
      if (row[i]==='.') continue;
      g.fillStyle=palette[row[i]==='#' && lit(rows,i,j) ? '+' : row[i]];
      g.fillRect(x+i,bottom+1-rows.length+j,1,1);
    }
  }
}

function sprite(k, variant, left) {
  const c=document.createElement('canvas');
  // Rasterize at the initial integer scale so steady frames are simple copies.
  // Other zoom levels still sample the same pixel grid with smoothing off.
  const scale=gm.SC||1;
  c.width=19*scale;
  c.height=15*scale;
  const g=c.getContext('2d');
  g.scale(scale,scale);
  g.translate(0,2);
  const [s,l,pieces,layouts]=deposits[k], [m,hi]=MCOL[k];
  const edge=mix(s,'#3a3150',.45), rim=mix(s,'#8c869e',.3);
  stamp(g,bed,0,11,{'#':'#5d5574','+':'#6a627f',s:'#49415e',m:'#746982',l:left?'#a499a9':m});
  const palette={'#':edge,'+':rim,s,m,l,'*':k==='iron'?'#ffdbaf':hi};
  const layout=layouts[variant];
  // With only one or two layers left, the plates settle into the pit.
  const drop=k==='titanium' ? Math.max(0,3-left)*2 : 0;
  for (let i=0; i<left; i++) {
    const [x,y,p]=layout[i];
    stamp(g,pieces[p],x,y+drop,palette);
  }
  // First exposed face of the tallest piece.
  const [x,y,p]=layout[0], rows=pieces[p], crest=rows[1], start=crest.indexOf('*');
  return {c:grounded(c,19,14), x:x+start, y:y+drop+2-rows.length, w:crest.lastIndexOf('*')-start+1};
}

// Region and node number survive reloads and meteor strikes. No terrain RNG.
// Cache by artwork, never by world position (at most 123 frames).
const cache = {};
function frame(node, left) {
  const {id,k}=node;
  let hash=0;
  for (let i=0; i<id.length; i++) hash=(hash*31+id.charCodeAt(i))|0;
  const variant=(hash>>>0)%3, index=variant*6+left;
  const frames=cache[k]??=[];
  return frames[index]??=sprite(k,variant,left);
}

export function drawOre(g, node, left) {
  const {c}=frame(node,left);
  g.drawImage(c,node.x,node.y-2);
}

// The night shade covers the ground and the player alike. Restore only
// exposed edges, leaving the astronaut's own lamp and ice rigs unobstructed.
export function oreGlints(g, ores, night) {
  g.globalAlpha=.65*night;
  for (const n of ores) {
    if (n.k==='uranium' || (Math.abs(n.x+8-P.x)<17 && Math.abs(n.y+16-P.y)<20)) continue;
    const left=leftOf(n);
    if (!left) continue;
    if (n.k==='ice' && gm.S.objs.some(o=>o.k==='miner' && over(n,o))) continue;
    g.fillStyle=MCOL[n.k][1];
    const f=frame(n,left);
    g.fillRect(n.x+f.x,n.y+f.y,f.w,1);
  }
  g.globalAlpha=1;
}
