// js/kitchen-art.js - Little Moon Farm: the pictures of wheat, the kitchen and what it makes. data.js puts these 8×8 icons in SPR
export const kitchenSprites = {
  wheat:    ['...y....','.y.oy.y.','.oyyo.o.','.yoBooy.','..BoBo..','...yy...','..gBGg..','.G.B..G.'],
  xkitchen: ['...jj...','.llllll.','jOooooOj','.OyoooO.','ttwwwwtt','wjrrjjEw','wjoojjjw','.j....j.'],
  jam:      ['........','.yyyyyy.','..bbbb..','.qQQqqs.','.sQfffj.','.sQwwfj.','.sfffjj.','..jjjj..'],
  juice:    ['...ee...','...ll...','..lTlc..','.lTyyyc.','.cToooC.','.cwwGwC.','.coooOC.','..cccC..'],
  sauce:    ['...gg...','...RR...','..Rwrn..','..Rwrn..','.Rwrrrn.','.rywwyn.','.rrrrrn.','..nnnn..'],
  flour:    ['..wyyw..','...bb...','..wTTw..','.wTTwwy.','.wTwbwy.','.wwbobB.','.ywwwwB.','..BBBB..'],
};

// One wheat plant, called by drawCrop() in render.js, which leaves it out of the shift for places 8 wide. Q draws from the foot of
// the plant and tints a wilting one; s is the stage (0..3, or -1 for a withered plant) and b the ripe bob. Bounds x=-3..2, y=-11..0.
export function drawWheat(Q,s,b=0) {
  if(s<0) {
    Q(-1,-4,1,5,'#89623c'); Q(-3,-4,2,1,'#bb8852'); Q(-3,-3,1,2,'#89623c');
    Q(1,-2,1,3,'#71482f'); Q(2,-3,1,1,'#bb8852'); Q(2,-2,1,2,'#89623c');
    Q(-2,0,5,1,'#71482f');
    return;
  }
  const ripe=s===3, stem=ripe?'#cc8436':'#438342', leaf=ripe?'#ffc453':'#91db58';
  Q(-1,-1,3,2,stem); Q(-2,-2,2,1,leaf); Q(1,-3,2,1,leaf); Q(1,-2,1,1,stem);
  if(!s)return;
  Q(0,-5,1,5,leaf); Q(-2,-4,1,3,stem); Q(-3,-5,1,2,leaf);
  Q(2,-5,1,4,stem); Q(2,-5,1,1,leaf);
  if(s===1)return;
  const tip=ripe?'#fff1a4':'#d0ee7e';
  for(const [x,y] of [[-2,-7],[2,-8],[0,-10]]) {
    Q(x,y+b,1,6,stem);
    Q(x,y+b,1,1,tip); Q(x-1,y+b+1,2,1,leaf);
    Q(x===2?x:x+1,y+b+2,1,1,tip); Q(x-1,y+b+3,2,1,leaf);
  }
}

// Loose machine, 16×16, top left r.x,r.y. paintXMachine supplies the shadow.
// active means actually cooking. clock is in seconds. Steam reaches y=-4.
export function paintKitchen(r,R,{active=false,blackout=false,clock=0}={}) {
  const q=(x,y,w,h,c)=>R(r.x+x,r.y+y,w,h,c);
  const hot=active&&!blackout, edge='#39364e', steel='#9aa3c4', white='#d9f7ff';
  // Enamel stove, recessed oven and pilot.
  q(2,14,12,2,edge); q(5,15,6,1,steel);
  q(1,8,14,6,steel); q(1,8,13,5,white); q(0,7,16,2,steel);
  q(2,9,9,5,edge); q(3,10,7,1,steel);
  q(3,11,7,2,hot?'#d8434e':'#595775');
  q(12,10,2,2,blackout?edge:hot?'#45bf85':'#ffb347');
  if(hot) {
    q(4,12,5,1,'#ffb347'); q(5+Math.round(Math.sin(clock*8)),11,2,2,'#ffe08a');
    q(3,7,10,1,'#ff8542');
    for(const x of [5,10]) {
      const t=(clock*.8+x*.5)%1;
      q(x+Math.round(Math.sin(t*6)),1-Math.floor(t*6),1,2,t<.6?'#effbffad':'#effbff55');
    }
  }
  // Copper stockpot with dark ears and a stepped steel lid.
  q(1,3,14,2,edge); q(3,3,10,4,'#a54832'); q(4,3,8,3,'#ed813e');
  q(5,4,1,2,'#ffe08a'); q(6,0,4,2,edge); q(4,1,8,1,steel);
  q(2,2,12,1,white); q(4,3,8,1,'#ffb347');
}
