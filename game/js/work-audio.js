// One mono take per gesture. Times are milliseconds, cutoffs in Hz.
const rate=24000;
const between=(a,b)=>a+Math.random()*(b-a);

export function render(ac, [ms,peak,gesture], speed){
  const buffer=ac.createBuffer(1,ms*24,rate), data=buffer.getChannelData(0);
  // A band of friction with a soft attack and a falling pressure envelope.
  function rub(at,len,weight,low,high,attack=.2){
    const start=Math.round(at*24), n=Math.min(Math.round(len*24),data.length-start);
    const a=1-Math.exp(-2*Math.PI*low/rate), b=1-Math.exp(-2*Math.PI*high/rate);
    let slow=0,fast=0;
    for(let i=0;i<n;i++){
      fast+=b*(Math.random()*2-1-fast);
      slow+=a*(fast-slow);
      const t=i/n, pressure=Math.min(t/attack,(1-t)/(1-attack));
      data[start+i]+=weight*pressure*(fast-slow);
    }
  }
  // Damped shell modes. A contracting air bubble rises briefly as it bursts.
  function ring(at,hz,weight,decay,rise=0){
    const step=2*Math.PI*speed*hz/rate, start=Math.round(at*24);
    const n=Math.min(Math.ceil(decay*144),data.length-start), fall=Math.exp(-1/(24*decay));
    let phase=0,env=1;
    for(let i=0;i<n;i++){
      data[start+i]+=Math.sin(phase)*weight*env*Math.min(1,i/12,(n-i-1)/96);
      phase+=step*(1+rise*(1-env));
      env*=fall;
    }
  }
  gesture(rub,ring,data,speed);
  let max=0;
  for(const v of data)max=Math.max(max,Math.abs(v));
  for(let i=0;i<data.length;i++)data[i]*=peak/max;
  return buffer;
}

export const workTakes=new Map([
  ['plant',[214,.115,(rub,ring)=>{
    // Press into damp soil, loose grains tumble back.
    rub(0,128,1.6,100,980);
    ring(16,142,.38,24);
    ring(18,337,.17,13);
    for(let i=0;i<18;i++)rub(between(35,181),between(6,28),between(.13,.49),450,2350);
  }]],
  ['pick',[195,.119,(rub,ring)=>{
    rub(0,93,.56,1150,5200,.65);
    for(const at of [48,57,61]){
      rub(at,14,1.2,450,4100,.07);
      ring(at,between(480,840),.27,6);
    }
    ring(62,266,.46,14);
    rub(67,125,.66,780,3700);
  }]],
  ['water',[288,.087,(rub,ring)=>{
    rub(0,252,.87,260,2900,.36);
    for(let i=0;i<32;i++){
      const at=between(16,230), hz=between(320,1960);
      ring(at,hz,between(.08,.27),between(4,11),.46);
      rub(at,19,.29,940,4900);
    }
    ring(224,395,.25,13,.38);
  }]],
  ['ice',[182,.104,(rub,ring)=>{
    // Cable ferrule seats after the shared switch click.
    rub(8,57,.61,300,1650,.68);
    rub(53,24,.9,590,4900,.05);
    ring(53,213,.46,19);
    ring(54,743,.29,14);
    ring(54,1782,.12,21);
    ring(76,981,.13,9);
  }]],
  ['pedal',[166,.038,(rub,ring)=>{
    rub(0,146,.68,145,1240,.43);
    ring(25,167,.26,22);
    for(const at of [42,64,89]){
      rub(at,14,.44,740,3200);
      ring(at,865,.088,6);
    }
  }]],
  ['brush',[242,.024,(rub)=>{
    rub(0,233,.84,420,2100,.48);
    for(let i=0;i<13;i++)rub(between(22,172),between(23,64),.18,1700,5200);
  }]]
].map(([key,cue])=>[key,(ac,speed)=>render(ac,cue,speed)]));
