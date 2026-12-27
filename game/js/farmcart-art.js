// F9 drawing hooks only. Register these rows in data.SPR when the items ship.
export const farmcartSprites = {
  farmcart:['.jj..jj.','jyyyyyyj','joGRGRlj','joRGGRlj','joooooTj','jttttttj','.jj..jj.','........'],
  farmpc:['.tttttt.','tjjjjjjt','tjEjEejt','tjjEjejt','tjjejGjt','.tttttt.','..jttj..','.tTTTTt.'],
};

const ink='#322e49', shade='#636681', steel='#9aa3c4', white='#d9f7ff';
const gold='#ffb347', yellow='#ffe08a', green='#3fae8c', mint='#a8f0d4', red='#ff7d78';
const local=(r,R)=>(x,y,w,h,c)=>R(r.x+x,r.y+y,w,h,c);

// All origins are top left, 16x16 world units. Draw the dock at the building,
// then the rover at its own interpolated origin (same origin while docked).
export function paintDock(r,R,{docked,blocked,blackout}={}) {
  const q=local(r,R), lamp=blackout?shade:blocked?red:docked?mint:yellow;
  q(0,1,16,14,ink);
  q(1,2,14,12,shade);
  q(3,3,10,10,ink);
  for(const x of [0,13]) {
    q(x,0,3,16,ink);
    q(x+1,1,1,14,steel);
    for(const y of [2,12]) q(x, y,3,2,lamp);
  }
  for(const y of [4,9]) {
    q(5,y,6,1,shade);
    q(6,y+1,4,1,steel);
    q(7,y+2,2,1,steel);
  }
}

// Heading 0/1/2/3 = east/south/west/north. Clock in seconds. Load is
// the count, or an ordered array of up to eight crop highlight colours.
export function paintFarmcart(r,R,{heading=0,load=0,moving,clock=0,docked,blocked,blackout}={}) {
  const q=local(r,R);
  // Keep the same 8x8 chassis centred in the dock frame even on open floor.
  function body(x,y,w,h,c) {
    for(let i=0;i<heading;i++) [x,y,w,h]=[8-y-h,x,h,w];
    q(4+x,4+y,w,h,c);
  }
  const roll=moving&&!blocked&&!blackout&&!docked;
  const tick=roll?Math.floor(clock*10)%3:0;
  for(const y of [0,7]) {
    body(1,y,6,1,ink);
    for(const x of [1,4]) body(x+tick,y,1,1,steel);
  }
  body(0,1,7,6,ink);
  body(1,1,5,6,gold);
  body(1,1,5,1,yellow);
  body(1,6,5,1,'#d97b2d');
  body(1,2,5,4,ink);
  body(7,2,1,4,ink);
  body(6,2,1,4,blackout?shade:blocked?red:docked?mint:white);
  body(7,3,1,2,blackout?steel:blocked?red:yellow);
  if(blocked&&!blackout) body(6,4,2,1,ink);
  for(let i=0;i<8;i++) {
    const crop=Array.isArray(load)?load[i]:i<load?[red,yellow,'#86cf62'][i%3]:null;
    body(1+i%4,i<4?5:3,1,1,crop||shade);
  }
}

// Sower selection display only. Pass the selected crop's accent colour or
// null for none, and available stock as a fraction of the target (0..1).
export function paintFarmpc(r,R,{crop,stock=0,blackout}={}) {
  const q=local(r,R);
  q(5,10,6,5,ink);
  q(6,11,4,3,shade);
  q(2,13,12,3,ink);
  q(3,14,10,1,steel);
  q(1,0,14,12,ink);
  q(0,1,16,10,ink);
  q(1,1,14,9,steel);
  q(2,1,11,1,white);
  q(2,2,12,7,ink);
  q(3,10,5,1,shade);
  if(blackout) return;
  q(12,10,2,1,mint);
  q(3,3,10,5,'#224557');
  if(!crop) { q(5,5,6,1,steel); return; }
  q(4,4,2,1,mint);
  q(5,5,2,1,green);
  q(7,3,2,1,mint);
  q(7,4,1,2,green);
  q(6,6,2,2,crop);
  for(let i=0;i<3;i++) q(10,7-i*2,2,1,i<stock*3?mint:stock===0&&i===0?red:shade);
}
