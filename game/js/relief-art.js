// js/relief-art.js - Little Moon Farm: shaped shadows under rocks and ores, and rocks that are half buried
// Bake the silhouette once per sprite. Stack the rows on the ground
// plane, extending the highest row furthest down and to the right.
export function grounded(sprite,width,height,{rock=false,buried=false}={}){
  const c=document.createElement('canvas');
  const sink=buried?Math.floor(height*.4):0;
  c.width=width+height;
  c.height=height*2;
  const g=c.getContext('2d'),scale=sprite.width/width;
  g.imageSmoothingEnabled=false;
  for(let y=sink;y<height;y++){
    const up=(height-y-1)*(rock ? .8 : .62);
    g.drawImage(sprite,0,(y-sink)*scale,sprite.width,scale,Math.round(up*.72),height-2+Math.round(up*.48),width,2);
  }
  g.globalCompositeOperation='source-in';
  g.fillStyle='#22193777';
  g.fillRect(0,0,c.width,c.height);
  g.globalCompositeOperation='source-over';
  if(rock){
    for(let y=sink;y<height;y++){
      g.drawImage(sprite,0,y-sink,width,1,0,y+1,width,1);
      g.drawImage(sprite,0,y-sink,width,1,1,y,width,1);
      g.drawImage(sprite,0,y-sink,width,1,-1,y,width,1);
      if(y)g.drawImage(sprite,0,y-sink,width,1,0,y-1,width,1);
    }
    g.globalCompositeOperation='source-atop';
    g.fillStyle='#322840aa';
    g.fillRect(0,0,width,height+1);
    g.globalCompositeOperation='source-over';
  }
  if(!buried){
    g.drawImage(sprite,0,0,sprite.width,height*scale,0,0,width,height);
    return c;
  }
  // An uneven edge of dust covers the lower part of a buried rock.
  for(let x=0;x<width;x++){
    const h=height-sink-((x*7>>4)%3);
    g.drawImage(sprite,x*scale,0,scale,h*scale,x,sink,1,h);
  }
  return c;
}
