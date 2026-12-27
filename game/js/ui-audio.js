import { worldTakes } from './world-audio.js';
import { workTakes } from './work-audio.js';

// Duration in ms, peak before the effects bus, then contacts:
// delay, strength, body frequency, decay in ms, surface brightness, friction.
const cues = new Map([
  ['tap', [55,.046, [0,1,425,7,1850,.58], [9,.22,310,6,850,.5]]],
  ['switch', [95,.075, [0,.62,620,6,3200,.65], [26,1,248,12,1480,.45]]],
  ['drop', [136,.118, [0,1,134,22,630,.37], [23,.32,348,10,1650,.7]]],
  // A blocked latch rattles twice, with a strong midrange for small speakers.
  ['no', [204,.134, [0,1,296,21,1150,.38], [81,.93,296,20,1150,.38]]],
  ['spend', [128,.068, [0,.65,810,12,2800,1.6], [42,1,328,13,1250,.8]]],
  ['tink', [90,.056, [0,1,1020,13,3400,.52], [15,.28,937,8,2600,.7]]],
  // A clasp opens and small metal pieces settle against the tray.
  ['buy', [228,.105, [0,1,216,18,1280,.55], [32,.57,924,23,3200,.46],
    [48,.41,1093,21,2800,.44], [84,.28,907,24,3100,.61]]]
]);

function render(ac, [ms,level,...hits], speed) {
  const rate=ac.sampleRate, buffer=ac.createBuffer(1,Math.ceil(rate*ms/1000),rate);
  const data=buffer.getChannelData(0);
  for(const [delay,weight,hz,decay,edge,rough] of hits){
    const start=Math.round(delay*rate/1000), length=Math.min(data.length-start,Math.ceil(rate*decay*.006));
    const pole=1-Math.exp(-2*Math.PI*edge/rate), fall=Math.exp(-1000/(rate*decay));
    const step=2*Math.PI*hz*speed/rate;
    let grain=0, env=1;
    for(let j=0;j<length;j++){
      grain+=pole*(Math.random()*2-1-grain);
      const x=j*step, fade=Math.min(1,j*1450/rate,(length-j-1)*250/rate);
      // A yielding body and two shorter, inharmonic shell resonances.
      const body=Math.sin(x+.7*(1-env*env*env))+.51*env*Math.sin(2.37*x)+.27*env*Math.sin(3.81*x);
      data[start+j]+=weight*fade*env*(body+rough*grain*(1+env));
      env*=fall;
    }
  }
  let peak=0;
  for(const v of data)peak=Math.max(peak,Math.abs(v));
  for(let i=0;i<data.length;i++)data[i]*=level/peak;
  return buffer;
}

const banks=new WeakMap();
export function playCue(ac,out,key,rate=1){
  const cue=cues.get(key), work=workTakes.get(key) || worldTakes.get(key);
  if(!cue && !work)return false;
  // Each key owns one voice, including a reserved one for warnings.
  let bank=banks.get(ac);
  if(!bank)banks.set(ac,bank=new Map());
  let slot=bank.get(key);
  if(!slot)bank.set(key,slot={until:0,next:0,takes:[]});
  if(ac.currentTime<slot.until)return true;
  const i=slot.next;
  slot.next=(i+1)%3;
  const voice=ac.createBufferSource();
  const speed=.975+i*.025;
  voice.buffer=slot.takes[i]??=(cue ? render(ac,cue,speed) : work(ac,speed));
  voice.playbackRate.value=rate;
  slot.voice=voice;
  voice.connect(out);
  voice.onended=()=>{voice.disconnect();if(slot.voice===voice)slot.voice=null;};
  voice.start();
  slot.until=ac.currentTime+voice.buffer.duration/rate;
  return true;
}

export function stopCue(ac,key){
  const slot=banks.get(ac)?.get(key);
  if(!slot?.voice)return;
  // A new farm can begin before the previous landing would have ended.
  if(key==='rocket')slot.until=0;
  slot.voice.stop();
  slot.voice=null;
}

export function stopWorld(ac){
  for(const key of worldTakes.keys())stopCue(ac,key);
}
