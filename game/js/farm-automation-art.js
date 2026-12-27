// Farm automation art. The picker sends crops out, the sower takes seeds in.
export const automationSprites = {
  picker: ['.jyyyyj.', 'joOjjOo.', 'j.j..jo.', '.....jo.', '.lllltt.', 'jooojyjT', 'jOOOjjyj', '.jjjjjj.'],
  sower: ['.EEEEEE.', '.jcyccj.', '..jcyj..', '...ee...', '.llttee.', 'jTjjeeej', 'jyjjgggj', '.jjjjjj.'],
};

const ink='#322e49', shade='#636681', steel='#9aa3c4', white='#d9f7ff';
const gold='#ffb347', yellow='#ffe08a', green='#3fae8c', mint='#a8f0d4';

// Pass render.R and elapsed powered cycle time in seconds. No simulation state here.
function machine(r,R,{active,blocked,blackout,progress,clock=0},picker) {
  const q=(x,y,w,h,c)=>R(r.x+x,r.y+y,w,h,c);
  const running=active&&!blocked&&!blackout;
  // Live pickers keep the claw in place while power or output is blocked.
  const phase=progress ?? (running?clock%4/4:0);
  const trim=picker?gold:green, shine=picker?yellow:mint;
  q(1,8,14,8,ink);
  q(0,9,16,6,ink);
  q(1,9,14,5,shade);
  q(2,8,12,2,steel);
  q(2,8,10,1,white);
  q(2,10,12,4,ink);
  q(3,14,10,1,steel);

  if(picker) {
    // Sliding beam, telescoping claw and fixed right-hand pivot.
    const x=2+Math.round(5*phase), y=Math.round(3*Math.sin(Math.PI*phase));
    q(10,1,5,8,ink);
    q(11,2,3,6,gold);
    q(11,3,1,4,yellow);
    q(x,0,14-x,4,ink);
    q(x+1,1,12-x,2,gold);
    q(x+1,1,10-x,1,yellow);
    q(12,2,1,1,white);
    q(x+1,3,3,y+1,ink);
    q(x+2,3,1,y+1,steel);
    q(x-1,y+4,7,1,ink);
    for(const i of [x-1,x+4]) {
      q(i,y+4,2,3,ink);
      q(i,y+4,1,2,white);
    }
    if(running&&phase>.45) q(x+1,y+5,2,2,'#ff7d78');
  } else {
    // Glass hopper tapers to a brass seed gate above the chute.
    q(2,0,12,5,ink);
    q(1,0,14,2,ink);
    q(2,0,12,1,mint);
    q(3,2,10,3,'#28689a');
    q(4,2,1,2,white);
    q(4,5,8,2,ink);
    q(5,5,6,1,green);
    for(const [x,y] of [[6,3],[9,2],[11,4],[8,4]]) q(x,y,1,1,yellow);
    q(6,6,4,4,ink);
    q(7,6,2,4,shade);
    q(5,6,6,1,green);
    if(running||phase>0) q(7,6+Math.min(3,Math.floor(phase*4)),2,1,yellow);
  }

  // Arrow exits the right edge or enters from the left.
  const port=picker?10:1;
  q(port,10,5,5,ink);
  q(port,12,5,1,shine);
  q(port+3,11,1,3,shine);
  q(port+2,10,1,1,shine);
  q(port+2,14,1,1,shine);
  const panel=picker?2:7;
  q(panel,11,7,3,trim);
  q(panel,11,7,1,shine);
  if(blackout) {
    q(panel,11,7,3,shade);
    q(panel+2,12,3,1,ink);
  } else if(blocked) {
    q(panel,10,7,5,'#bc354c');
    q(panel+3,10,1,3,'#fff6e0');
    q(panel+3,14,1,1,'#fff6e0');
  } else if(running) {
    q(panel,12,Math.min(7,1+Math.floor(phase*7)),2,white);
  } else q(panel+1,12,1,1,ink);
}

export function paintPicker(r,R,state={}) { machine(r,R,state,true); }
export function paintSower(r,R,state={}) { machine(r,R,state,false); }

// Placement only. Caller supplies candidate bed rectangles after room/type checks.
// Return covered rectangles for the preview count. Exact center ties are in range.
export function paintAutomationRange(r,R,beds,radius=60) {
  const x=r.x+r.w/2, y=r.y+r.h/2, color='#a8f0d4';
  for(let i=0;i<96;i++) {
    const angle=i*Math.PI/48;
    const dx=Math.round(radius*Math.cos(angle)), dy=Math.round(radius*Math.sin(angle));
    R(x+dx-1,y+dy-1,3,3,'#322e4977');
    R(x+dx,y+dy,1,1,color);
  }
  const covered=beds.filter(b=>(b.x+b.w/2-x)**2+(b.y+b.h/2-y)**2<=radius**2);
  for(const b of covered) {
    for(const sx of [0,1]) for(const sy of [0,1]) {
      const left=b.x+sx*(b.w-1), top=b.y+sy*(b.h-1);
      R(left-3*sx,top,4,1,color);
      R(left,top-3*sy,1,4,color);
    }
  }
  return covered;
}
