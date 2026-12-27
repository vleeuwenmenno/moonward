// Integration: add seedSprites to SPR before the first spr() lookup. Map the
// packet keys below to inventory ids as needed. For apples add another packet
// with a PAL seam colour and four 4-pixel rows on cream (w) paper.
export const packet=(c,...label)=>['.yyyyyB.','.'+c.repeat(6)+'.',
  ...label.map(row=>'.w'+row+'B.'),'.wwwwwB.','.BBBBBb.'];

export const seedSprites={
  seedLettuce:    packet('G','wGGw','Gugu','gGug','wddw'),
  seedPotato:     packet('b','wwBb','wByB','Bybb','bbnw'),
  seedStrawberry: packet('q','gGgg','rRyr','wrrw','wrww'),
  seedHerbs:      packet('e','wwge','edgw','wdew','wdww'),
  seedCarrot:     packet('o','wwgG','wooO','woOw','Owww'),
  seedTomato:     packet('r','wggw','rRrr','rrrr','wrrw'),
  seedGrapes:     packet('s','wgdG','sfsf','wsfw','wfww'),
  seedWheat:      packet('O','wOww','Boyo','wBob','wwbw'),
  // Research projects, table items and improvement badges respectively.
  collectSeeds:['.yB..yB.','.Bb..Bb.','...yB...','...Bb...','wwwwwwwB','.ByyyyB.','..BbbB..','...bb...'],
  breeding:    ['Gg....qs','.gG..qs.','..gwws..','...gs...','..swwg..','.sq..Gg.','sq....Gg','........'],
  xseed:       ['wwww....','.Byb..GG','..b..gg.','tttttttt','wwjjjjtw','wEjyBjtw','tttttttt','.j....j.'],
  breeder:     ['.SSSSSS.','.fqqqqf.','.f....f.','.fGg.qf.','.f.dgSf.','wwwwwwww','tsEjjjst','.j....j.'],
  seedSpeed:   ['........','yy..yy..','.yo..yo.','..yo..yo','..oO..oO','.oO..oO.','oO..oO..','........'],
  seedWater:   ['...c....','...c....','..clc...','.clccc..','.clcccC.','.ccccCC.','..cCCC..','...CC...'],
};

// Same contract as paintKitchen. Caller supplies the shadow and top left
// corner r.x,r.y. Pass actual work as active and elapsed seconds as clock.
// Both tables stay inside 16×16. Blackout overrides active and stops motion.
export function paintSeedTable(r,R,state={}) {
  paintTable(r,R,state,false);
}
export function paintBreeder(r,R,state={}) {
  paintTable(r,R,state,true);
}

function paintTable(r,R,{active=false,blackout=false,clock=0},breed) {
  const q=(x,y,w,h,c)=>R(r.x+x,r.y+y,w,h,c);
  const edge='#39364e',steel='#9aa3c4',white='#d9f7ff',gold='#ffe08a';
  const on=active&&!blackout, frame=Math.floor(clock*6)%8;
  const trim=breed?'#8f7ad6':'#b07a45';
  q(2,13,12,3,edge); q(5,14,6,2,steel);
  q(1,9,14,5,steel); q(1,9,13,4,white);
  q(0,8,16,2,trim); q(0,8,16,1,white);
  q(2,10,3,3,edge); q(2,10,2,2,blackout?edge:on?'#45bf85':'#ffb347');
  q(6,10,7,3,edge);
  if(breed) {
    // Violet grow hood over two cuttings and a moving scan line.
    q(1,1,14,7,edge); q(2,2,12,6,on?'#655091':'#4b4767');
    q(2,0,12,2,trim); q(3,0,10,1,'#d8ccff');
    q(3,2,10,1,blackout?edge:on?'#fff0f8':'#f0a8d0');
    for(const x of [5,10]) {
      q(x,5,1,3,'#86cf62'); q(x-2,4,2,2,x===5?'#86cf62':'#f0a8d0');
      q(x+1,5,2,1,'#45bf85'); q(x-1,7,3,1,'#d9a968');
    }
    if(on)q(3+frame,3,1,5,'#fff0f8bb');
    q(7,11,on?1+frame%5:5,1,on?'#a8f0d4':blackout?edge:trim);
  } else {
    // Brass hopper, falling kernels and a sealed packet in the tray.
    q(1,1,8,2,trim); q(2,3,6,2,'#d9a968'); q(3,4,4,1,trim);
    q(4,5,2,1,edge); q(1,0,8,1,white); q(2,1,5,1,gold);
    if(on)q(4,6+frame%2,1,1,gold);
    q(9,3,5,5,'#d9a968'); q(9,3,4,4,'#fff6e0');
    q(9,3,5,1,'#4f9a4a'); q(10,5,2,1,'#86cf62'); q(11,6,1,1,'#2f6b3d');
    q(7+(on?frame%4:1),11,3,1,gold);
  }
}
