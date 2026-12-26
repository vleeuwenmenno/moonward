// Both benches have five pixels of headroom. Keep details on the world pixel grid.
export function paintLab(R,{r:{x,y,w},bays,side,ai,boost},powered,work,clock){
  const slot=bays[side],bay=slot.w,left=side==="left";
  const box=(i,j,width,h,c)=>R(x+i,y+j-5,width,h,c);
  const ink='#302d49',shadow='#514967',steel='#8590ac',rim='#bbc8dc',white='#edf6ff',
    glass='#193349',ice='#83ebff',mint='#9ffff0',lilac='#d7afff',gold='#ffbf64';
  const wide=w===30,mid=w/2,busy=powered&&work>0;
  const phase=Math.floor(clock*5),advanced=busy&&work===2,signal=advanced?lilac:mint;

  // Worktop, keyboard and drawers between the mounting rails.
  box(0,9,w,10,ink);
  box(0,9,w,3,rim);box(0,10,w,1,white);box(0,12,w,1,steel);
  box(bay,10,w-2*bay,2,shadow);
  for(let i=bay+1;i<w-bay;i+=2)box(i,10,1,1,white);
  box(mid-2,11,4,1,steel);
  for(const b of [13,16]){
    box(bay+1,b,w-2*bay-2,2,steel);box(bay+1,b,w-2*bay-2,1,rim);
    box(mid-1,b,2,1,shadow);
  }
  for(const a of [0,w-bay]){
    box(a,12,bay,7,ink);box(a+1,13,bay-2,4,'#171b32');
    box(a,13,1,5,steel);box(a+bay-1,13,1,5,shadow);
    box(a+1,17,bay-2,1,rim);
    for(let i=1;i<bay-1;i+=2)box(a+i,13,1,2,gold);
    box(a+1,16,1,1,steel);box(a+bay-2,16,1,1,steel);
  }

  // Microscope, stage and brass focus wheel.
  const a=wide?2:0;
  box(a,8,6,2,shadow);box(a+1,8,4,1,rim);
  box(a+1,3,2,5,shadow);box(a+1,3,1,4,rim);box(a,5,2,1,gold);
  box(a+2,1,2,2,ink);box(a+1,1,2,1,steel);
  box(a+2,3,3,2,white);box(a+4,5,1,2,ink);box(a+3,5,2,1,steel);
  box(a+3,7,3,1,busy?signal:'#538eb6');

  // Trace display and standby prompt.
  const l=bay+1,n=w-2*bay-2;
  box(mid-1,8,2,2,shadow);box(mid-2,9,4,1,steel);
  box(bay,0,n+2,8,ink);box(l,0,n,1,rim);box(bay,1,1,6,steel);
  box(l,1,n,6,powered?glass:'#383951');
  if(powered){
    box(l,1,n,1,advanced?'#8564cc':'#3487ae');
    if(busy){
      for(let i=0;i<n;i++){
        const h=1+(i*3+phase)%4;
        box(l+i,6-h,1,h,i===phase%n?white:signal);
      }
    }else{
      box(mid-2,3,2,1,ice);box(mid-1,4,2,1,ice);box(mid-2,5,2,1,ice);
      box(mid+1,5,2,1,phase%8<5?mint:'#42748e');
    }
    box(l+n-1,7,1,1,signal);
  }

  // Lamp and sample rack.
  box(w-1,2,1,7,shadow);box(w-4,1,4,1,steel);
  box(w-5,2,4,1,gold);box(w-5,3,4,1,powered?'#fff9bd':shadow);
  const samples=['#ed839f','#56c8ba','#ab83eb'];
  for(let i=0;i<(wide?3:2);i++){
    const p=w-2-i*3,j=i===1?4:5;
    box(p,j,1,2,white);box(p,j,1,1,shadow);
    box(p,j+2,2,2,white);box(p,j+3,2,7-j,samples[i]);
  }

  if(!ai)return;
  // Full-height violet chassis, twin intake fans and a plug into the console.
  const start=slot.x-x,port=left?bay:w-bay-1;
  box(start,1,bay,18,ink);box(start+1,1,bay-2,1,lilac);
  box(start,2,1,16,'#9575cb');box(start+1,2,bay-2,1,'#68529e');
  box(start+1,3,bay-2,14,'#191933');
  const size=bay-2,fan=advanced||(busy&&boost),blade=fan?Math.floor(clock*(advanced?9:5))%2:0;
  for(const top of [4,11]){
    const f=start+1;
    box(f,top,size,size,shadow);
    box(f+1,top,size-2,size,ink);box(f,top+1,size,size-2,ink);
    for(let i=0;i<size/2;i++){
      const u=size/2-1+blade,v=size-1-i;
      for(const [dx,dy] of [[u,i],[v,u],[size-1-u,v],[i,size-1-u]])
        box(f+dx,top+dy,1,1,fan?signal:steel);
    }
    box(f+size/2-1,top+size/2-1,2,2,fan?white:rim);
  }
  box(start+1,17,bay-2,1,'#68529e');
  box(start+1,17,2,1,powered?lilac:shadow);
  box(start+bay-2,17,1,1,fan&&phase%3?mint:ink);
  box(left?port-1:port,13,2,3,'#9575cb');box(port,14,1,1,gold);
}
