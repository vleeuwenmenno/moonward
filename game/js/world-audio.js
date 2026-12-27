// Short friction bands and damped contacts share the work renderer (milliseconds).
import { render } from './work-audio.js';

const gestures=new Map([
  ['door',[402,.073,(rub,ring)=>{
    ring(0,174,.58,23);
    rub(0,38,1,390,2400,.08);
    rub(18,287,.61,520,2500,.28);
    rub(45,265,1.4,65,385,.55);
    ring(286,118,.64,26);
    ring(291,351,.23,11);
    rub(285,55,1,210,1560,.09);
  }]],
  ['helmet',[236,.137,(rub,ring)=>{
    rub(0,158,.8,440,2980,.12);
    ring(9,132,.72,28,-.32);
    for(const at of [109,136]){
      rub(at,22,1,580,3840,.06);
      ring(at,270,.54,14);
      ring(at,745,.19,9);
    }
  }]],
  ['zip',[195,.071,(rub,ring)=>{
    rub(0,161,.48,900,4900,.62);
    for(let t=6;t<144;t+=11-t*.04)rub(t,6,1,650,3500);
    ring(151,518,.35,9);
    rub(150,29,.94,550,2910,.1);
  }]],
  ['motor',[108,.047,(rub,ring)=>{
    rub(0,108,2,32,240,.38);
    rub(7,97,.32,210,1140,.5);
    for(let i=0;i<6;i++)rub(Math.random()*82,21,.26,340,1620);
    ring(5,84,.14,21);
  }]],
  ['rocket',[2200,.112,(rub)=>{
    rub(0,2200,3,24,194,.19);
    rub(70,1830,.48,265,1340,.32);
    for(let t=0;t<1860;t+=24+Math.random()*60)
      rub(t,235,1.4*(1-t/2200),44,385);
  }]],
  ['fall',[1550,.081,(rub)=>{
    // Narrowing bands of rushing air as the meteor approaches.
    for(let i=0;i<24;i++){
      const f=1700-61*i;
      rub(i*54,300,.42+i*.034,f*.7,f*1.45,.5);
    }
    rub(450,1100,1.4,63,410,.74);
  }]],
  ['impact',[725,.27,(rub,ring)=>{
    ring(0,95,.85,97,-.61);
    rub(0,527,2.4,32,353,.03);
    rub(12,250,.67,410,2180,.06);
    for(let i=0;i<29;i++){
      const t=42+Math.random()*580;
      rub(t,47,.59*(1-t/695),320,3120,.08);
    }
  }]],
  ['meow',[1390,.058,(rub,ring,data,speed)=>{
    // One continuous voiced breath with a nasal resonance, then a fluttering purr.
    rub(0,405,.19,380,2580,.28);
    let phase=0;
    for(let i=0;i<10800;i++){
      const t=i/10800, hz=422+253*Math.sin(3.65*t)+9*Math.sin(41*t);
      phase+=2*Math.PI*hz*speed/24000;
      data[i]+=Math.min(1,t*7,(1-t)*2.1)*(.44*Math.sin(phase)
        +(.12+.18*t)*Math.sin(2*phase)+.14*(1-t)*Math.sin(3*phase));
    }
    for(let t=480;t<1340;t+=43+Math.random()*7){
      rub(t,48,.94,48,312,.34);
      ring(t,97,.095,10);
    }
  }]],
  ['printer',[638,.047,(rub,ring)=>{
    rub(0,595,1.8,70,490,.31);
    rub(51,493,.52,615,2360,.62);
    for(let t=24;t<520;t+=16)rub(t,15,.35,350,1280);
    rub(529,46,.92,510,2380,.08);
    ring(530,219,.29,14);
  }]],
  ['melter',[927,.056,(rub,ring)=>{
    rub(0,927,2,37,330,.49);
    rub(40,813,.46,450,1700,.29);
    for(let i=0;i<12;i++){
      const t=90+Math.random()*710;
      ring(t,200+Math.random()*400,.14,10,.58);
      rub(t,35,.36,210,1760);
    }
  }]],
  ['drain',[285,.084,(rub,ring)=>{
    rub(0,278,1,160,1860,.25);
    for(const t of [13,42,84,122])ring(t,170+Math.random()*125,.32,18,.54);
  }]]
]);

export const worldTakes=new Map([...gestures].map(([key,cue])=>
  [key,(ac,speed)=>render(ac,cue,speed)]));
