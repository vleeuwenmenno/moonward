// The same 20 x 14 floor and five pixels of headroom as the original bench.
export function paintLab(R,{x,y},powered,installed,left,work,clock){
  const box=(i,j,w,h,c)=>R(x+i,y+j-5,w,h,c);
  const ink='#302d49',shadow='#514967',steel='#8590ac',rim='#bbc8dc',white='#edf6ff',
    glass='#193349',ice='#83ebff',mint='#9ffff0',lilac='#d7afff',gold='#ffbf64';
  const busy=powered&&work>0,fast=busy&&installed&&work===2;
  const phase=Math.floor(clock*5),signal=fast?lilac:mint;

  // Recessed bays and central drawers
  box(0,11,20,8,ink);
  for(const a of [0,14]){
    box(a,13,6,5,shadow);box(a,13,1,5,steel);
    box(a+2,14,3,1,ink);box(a+2,16,3,1,ink);
    box(a+2,14,1,1,rim);
  }
  for(const b of [13,16]){
    box(7,b,6,2,steel);box(7,b,6,1,rim);box(9,b,2,1,shadow);
  }
  box(0,9,20,3,rim);box(0,10,20,1,white);box(0,12,20,1,steel);
  box(6,10,8,2,shadow);
  for(let i=7;i<14;i+=2)box(i,10,1,1,white);
  box(8,11,4,1,steel);

  // Microscope, stage and brass focus wheel
  box(0,8,6,2,shadow);box(1,8,4,1,rim);
  box(1,3,2,5,shadow);box(1,3,1,4,rim);box(0,5,2,1,gold);
  box(2,1,2,2,ink);box(1,1,2,1,steel);
  box(2,3,3,2,white);box(4,5,1,2,ink);box(3,5,2,1,steel);
  box(3,7,3,1,busy?signal:'#538eb6');

  // Monitor on a short pedestal, moving traces only as research advances
  box(9,8,3,2,shadow);box(8,9,5,1,steel);
  box(6,0,9,8,ink);box(7,0,7,1,rim);box(6,1,1,6,steel);
  box(7,1,7,6,powered?glass:'#383951');
  if(powered){
    box(7,1,7,1,fast?'#8564cc':'#3487ae');
    if(busy){
      for(let i=0;i<5;i++){
        const h=1+(i*3+phase)%4;
        box(8+i,6-h,1,h,i===phase%5?white:signal);
      }
    }else{
      box(8,3,2,1,ice);box(9,4,2,1,ice);box(8,5,2,1,ice);
      box(11,5,2,1,phase%8<5?mint:'#42748e');
    }
    box(13,7,1,1,signal);
  }

  // Task light and two reagent bottles
  box(19,2,1,7,shadow);box(17,1,3,1,steel);
  box(16,2,3,1,gold);box(16,3,3,1,powered?'#fff9bd':shadow);
  for(const [i,j,c] of [[15,5,'#56c8ba'],[18,6,'#ed839f']]){
    box(i,j,1,2,white);box(i,j,1,1,shadow);
    box(i,j+2,2,2,white);box(i,j+3,2,7-j,c);
  }

  if(!installed)return;
  const a=left?0:14,port=left?6:13;
  box(a,11,6,8,ink);box(a,11,6,1,lilac);box(a,12,1,6,steel);
  box(a+1,12,4,1,shadow);box(a+1,13,4,4,'#25283f');
  const blade=fast&&phase%2?1:0;
  for(let i=0;i<4;i++){
    const u=1+blade,v=0;
    const [dx,dy]=[[u,v],[3-v,u],[3-u,3-v],[v,3-u]][i];
    box(a+1+dx,13+dy,1,1,fast?lilac:steel);
  }
  box(a+2,14,2,2,fast?white:rim);
  box(a+1,17,2,1,powered?lilac:shadow);
  box(a+4,17,1,1,fast&&phase%3?mint:shadow);
  box(port,13,1,3,'#8f73cc');box(left?5:13,15,2,1,'#8f73cc');box(port,13,1,1,gold);
}
