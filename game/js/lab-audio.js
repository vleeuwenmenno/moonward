import {benchView} from './bench.js';
import {gm} from './state.js';
import {P} from './sim.js';
import {LAB, indoors} from './world.js';
import {rectDist} from './core.js';
import {tone,hiss} from './audio.js';

let farm, project, power, motor, output, lastRelay=-Infinity;
function stop(){
  if(!motor)return;
  const t=gm.AC.currentTime;
  motor.level.gain.setTargetAtTime(0,t,.016);
  motor.hum.stop(t+.09);
  motor.fan?.stop(t+.09);
  motor=null;
}
export function resetLabSound(){
  stop();
  output?.disconnect();
  output=farm=project=null;
  lastRelay=-Infinity;
}
document.addEventListener('visibilitychange',resetLabSound);

function run(fast,assisted){
  if(motor?.fast===fast&&motor.assisted===assisted)return;
  stop();
  const ac=gm.AC,level=ac.createGain(),hum=ac.createOscillator();
  level.gain.value=0;
  level.gain.setTargetAtTime(.018,ac.currentTime,.12);
  level.connect(output);
  hum.frequency.value=fast?154:128;
  hum.connect(level);
  hum.start();
  motor={level,hum,fast,assisted};
  if(assisted){
    const fan=ac.createBufferSource(),filter=ac.createBiquadFilter();
    fan.buffer=gm.noiseB;
    fan.loop=true;
    filter.type='bandpass';
    filter.frequency.value=680;
    filter.Q.value=.75;
    fan.connect(filter);
    filter.connect(level);
    fan.start();
    motor.fan=fan;
  }
}

// Compare the same project either side of a live update. Catch-up never calls this.
export function labFrame(before,remaining){
  const s=gm.S,ac=gm.AC,on=!gm.lampsOff,r=s?.res;
  if(!gm.paused)gm.labWork=on&&r&&before===r&&r.t<remaining?(r.ai===1&&s.up.aicomp===1?2:1):0;
  if(!gm.started||gm.paused||gm.away||document.hidden||ac?.state!=='running'||
    !s.up.lab||s.ma||!s.sv||s.air<.5||!indoors(P.x,P.y))return resetLabSound();
  const v=1-rectDist(LAB,P.x,P.y)/110;
  if(v<=0)return resetLabSound();
  if(farm!==s)resetLabSound();
  const t=ac.currentTime;
  if(!output){
    output=ac.createGain();
    output.gain.value=v;
    output.connect(gm.sfxG);
  }else output.gain.setTargetAtTime(v,t,.04);
  if(before&&!r&&s.tech[before.id]){
    tone(700,t,.21,.055,'sine',output,1160);
  }else if(farm&&power!==on&&t-lastRelay>.5){
    hiss(t,.08,.05,950,'bandpass',output);
    tone(on?230:390,t,.14,.035,'triangle',output,on?390:145);
    lastRelay=t;
  }else if(farm&&!project&&gm.labWork){
    tone(310,t,.12,.04,'sine',output,515);
  }
  if(gm.labWork)run(gm.labWork===2,gm.labWork===2||benchView().boost);
  else stop();
  farm=s;
  project=r;
  power=on;
}
