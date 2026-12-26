// js/farm-art.js - Little Moon Farm: pictures for the water tray and the compost bin, and for the water recycler that is not in the game yet.
// data.js adds the icons of the water tray, the compost bin and plant food to SPR. Add the last one there when its item ships.
export const farmSprites = {
  watertray: ['.....G..','..GGgg..','...gd...','lttttttl','tCclccCt','tCCCCCCt','ttlllltt','.j....j.'],
  xcompost: ['..jjjj..','eEEEEEEe','deeeeeed','.Bbnnbn.','.BbuGbn.','.Bbdgbn.','.bbnnnn.','.j....j.'],
  plantfood: ['..yyyy..','...nn...','..Bwyy..','.Bwwwwy.','.yGwwgy.','.yggggB.','.BygdBB.','..BBBB..'],
  wrecycle: ['.lttttl.','.tjjjjt.','.tcljet.','CtcCjEtC','CtCCjetC','.tjjjjt.','.ltttEt.','.j....j.'],
};

const edge='#39364e', shade='#636681', steel='#9aa3c4', light='#d9f7ff';
const sea='#28689a', blue='#4aa3d8', foam='#8fdcf2', mint='#a8f0d4';
const local = (r,R) => (x,y,w,h,c) => R(r.x+x,r.y+y,w,h,c);

// Called by paintPlanter in plots.js with the ground of the tray as it stands, flat or turned.
// One collar, so one plant: it returns the place, the same as GROW.watertray.
export function paintWaterTray(r,R,wet=true) {
  const q=local(r,R), {w,h}=r, x=w/2, y=h/2-1;
  q(1,1,w-2,h-1,edge);
  q(0,2,w,h-4,edge);
  q(1,2,w-2,h-5,steel);
  q(2,1,w-4,1,light);
  q(2,3,w-4,h-7,wet?sea:shade);
  q(2,4,w-5,h-9,wet?blue:edge);
  q(2,h-4,w-4,1,light);
  q(2,h-3,w-4,2,shade);
  q(4,h-3,w-8,2,wet?sea:edge);
  if(wet) {
    q(4,5,3,1,foam);
    q(w-6,h-7,2,1,light);
    q(4,h-3,w-9,1,foam);
    q(5,h-3,2,1,light);
  }
  q(x-4,y-1,8,3,shade);
  q(x-3,y-2,6,5,steel);
  q(x-3,y-2,6,1,light);
  q(x-2,y-1,4,3,edge);
  return [[x,y]];
}

// Machine callers pass the footprint, render.R and {active,blackout,clock}.
// clock is seconds (gm.clock). Only progress should set active.
export function paintCompost(r,R,{active=false,blackout=false,clock=0}={}) {
  const q=local(r,R), lift=active&&!blackout&&clock%2<.4?2:0;
  q(2,4,12,12,edge);
  q(3,5,10,9,'#7a5030');
  for(let x=3;x<12;x+=3) q(x,6,2,8,'#b07a45');
  q(3,6,1,8,'#d9a968');
  q(3,4,10,2,'#513844');
  q(5,4,3,1,'#86cf62');
  q(9,4,2,1,'#ffb347');
  q(5,7,6,6,'#2f604e');
  q(6,8,2,2,mint);
  q(9,8,1,2,'#86cf62');
  q(7,10,2,1,'#86cf62');
  q(8,11,1,1,mint);
  q(5,2-lift,6,2,edge);
  q(1,3-lift,14,3,edge);
  q(2,3-lift,12,1,mint);
  q(2,4-lift,12,1,'#3fae8c');
}

export function paintRecycler(r,R,{active=false,blackout=false,clock=0}={}) {
  const q=local(r,R), run=active&&!blackout;
  // Blue couplings meet the pipe layer at the left and right edges.
  q(0,6,16,5,edge);
  q(0,7,16,3,blue);
  q(0,7,16,1,foam);
  q(2,2,12,13,edge);
  q(3,1,10,1,edge);
  q(3,2,10,11,steel);
  q(3,2,9,1,light);
  q(3,13,10,1,shade);
  q(4,4,8,8,edge);
  q(5,5,4,6,sea);
  q(5,7,4,4,blue);
  q(5,7,3,1,foam);
  q(5,5,1,2,light);
  q(10,5,1,6,blackout?shade:'#3fae8c');
  if(!blackout) q(10,run?5+Math.floor(clock*4)%5:10,1,run?2:1,run?mint:'#ffe08a');
  if(run) q(7,10-Math.floor(clock*4)%5,1,1,light);
}
