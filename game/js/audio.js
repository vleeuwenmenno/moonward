// js/audio.js - Little Moon Farm: generated music and sound effects
import { hasRoom, supplyOf } from './water.js';
import { playCue, stopCue } from './ui-audio.js';
import { miningSound } from './mining-audio.js';
import { gm } from './state.js';
import { clamp, rectDist, rnd } from './core.js';
import { daylight, live, up } from './data.js';
import { MELT, PRINT, inLock, indoors } from './world.js';
import { P } from './sim.js';


export function audio(){if(gm.AC){gm.AC.resume();return;}const A=window.AudioContext||window.webkitAudioContext;if(!A)return;gm.AC=new A();const comp=gm.AC.createDynamicsCompressor();comp.connect(gm.AC.destination);
gm.mus=gm.AC.createGain();gm.sfxG=gm.AC.createGain();const lp=gm.AC.createBiquadFilter();lp.frequency.value=2300;gm.mus.connect(lp);lp.connect(comp);gm.lpM=lp;gm.lpS=gm.AC.createBiquadFilter();gm.lpS.frequency.value=12000;gm.sfxG.connect(gm.lpS);gm.lpS.connect(comp);
gm.noiseB=gm.AC.createBuffer(1,gm.AC.sampleRate*2,gm.AC.sampleRate);const nd=gm.noiseB.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
const ir=gm.AC.createBuffer(2,gm.AC.sampleRate*2.6,gm.AC.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3.2);}
gm.wet=gm.AC.createConvolver();gm.wet.buffer=ir;const wg=gm.AC.createGain();wg.gain.value=.24;gm.wet.connect(wg);wg.connect(gm.mus);
const cb=gm.AC.createBuffer(1,gm.AC.sampleRate*5,gm.AC.sampleRate),cd=cb.getChannelData(0);for(let i=0;i<70;i++){const p=Math.random()*(cd.length-60)|0,v=rnd(.1,.5);for(let k=0;k<30;k++)cd[p+k]=(Math.random()*2-1)*v*(1-k/30);}const cs=gm.AC.createBufferSource(),cg=gm.AC.createGain();cs.buffer=cb;cs.loop=true;cg.gain.value=.012;cs.connect(cg);cg.connect(gm.mus);cs.start();
vol();setInterval(schedule,90);}

export function vol(){if(!gm.AC)return;if(gm.S.ma||!gm.S.sv)gm.introRocket=null;gm.mus.gain.setTargetAtTime(gm.S.ma||gm.S.mm?0:gm.S.mv*.75,gm.AC.currentTime,.05);gm.sfxG.gain.setTargetAtTime(gm.S.ma?0:gm.S.sv*.7,gm.AC.currentTime,.05);}

export function tone(f,t,d,v,type,out,slide,att=.008){const o=gm.AC.createOscillator(),a=gm.AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(v,t+att);a.gain.exponentialRampToValueAtTime(.0001,t+Math.max(d,att+.02));o.connect(a);a.connect(out);if(out===gm.mus)a.connect(gm.wet);o.start(t);o.stop(t+d+.05);}

export function hiss(t,d,v,fr,type,out){const s=gm.AC.createBufferSource(),f=gm.AC.createBiquadFilter(),a=gm.AC.createGain();s.buffer=gm.noiseB;f.type=type;f.frequency.value=fr;a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(a);a.connect(out);s.start(t,Math.random());s.stop(t+d+.05);}

export const mf=m=>440*Math.pow(2,(m-69)/12);

// Each track: tempo, eight chords (bass first), melody notes, and how it is played.
export const TRACKS={
in:[
{name:'Warm Lamps',bpm:74,swing:.16,color:'felt',drums:'lofi',
 lines:[[[0,2],[3,4],[5,3],[9,1],[12,2]],[[1,0],[4,2],[7,4],[10,3],[14,1]]],
 notes:[72,74,76,79,81,84],prog:[[41,57,60,64,67],[40,55,59,62,67],[38,57,60,65,69],[36,55,59,64,67],[41,57,60,64,69],[43,57,60,62,65],[40,55,59,62,64],[45,55,60,64,67]]},
{name:'Seedlings',bpm:82,swing:.12,color:'wood',drums:'soft',
 lines:[[[1,1],[3,3],[4,2],[8,0],[11,1],[13,3]],[[0,4],[3,3],[6,1],[10,2],[12,0]]],
 notes:[74,76,78,81,83,86],prog:[[38,57,61,66,69],[43,59,62,66,69],[40,59,62,67,71],[45,57,61,64,67],[38,57,61,66,69],[35,57,62,66,69],[43,59,62,66,71],[45,59,61,64,69]]},
{name:'Night Shift Tea',bpm:66,swing:.2,color:'reed',drums:'brush',
 lines:[[[2,3],[5,2],[8,4],[13,1]],[[0,2],[4,1],[7,0],[11,3],[14,2]]],
 notes:[70,72,75,77,79,82],prog:[[39,55,58,62,65],[44,55,60,63,67],[41,56,60,63,67],[46,56,58,62,65],[39,55,58,62,67],[36,55,58,63,65],[41,56,60,63,65],[46,53,56,62,65]]},
{name:'Greenhouse Waltz',bpm:90,swing:0,meter:6,color:'felt',drums:'waltz',
 lines:[[[0,1],[2,3],[5,4],[7,2],[10,1]],[[1,0],[4,2],[6,4],[9,3],[11,1]]],
 notes:[71,74,76,78,81,83],prog:[[43,59,62,66,69],[36,59,64,67,71],[45,60,64,67,71],[38,57,60,66,69],[40,59,62,67,71],[36,60,64,67,71],[45,60,64,67,69],[38,57,62,66,72]]}],
out:[
{name:'Regolith',bpm:56,swing:0,color:'veil',drums:'none',
 lines:[[[2,2],[7,0],[12,1]],[[0,3],[5,2],[11,0]]],
 notes:[76,79,81,83,86,88],prog:[[33,57,60,64,71],[29,57,60,64,67],[36,55,62,64,67],[31,55,59,62,69],[33,57,60,64,71],[29,57,64,67,72],[26,57,60,65,69],[28,55,59,62,66]]},
{name:'Earthrise',bpm:60,swing:0,color:'felt',drums:'pulse',
 lines:[[[0,1],[3,3],[7,2],[10,0]],[[2,2],[6,4],[9,3],[14,1]]],
 notes:[72,77,79,81,84,89],prog:[[29,57,60,65,69],[36,55,60,64,67],[34,58,62,65,69],[29,57,60,65,72],[26,57,62,65,69],[34,58,62,65,70],[31,58,62,65,67],[36,55,58,64,67]]},
{name:'Far Side',bpm:50,swing:0,color:'reed',drums:'none',
 lines:[[[3,3],[9,1],[13,2]],[[1,0],[6,2],[12,1]]],
 notes:[73,75,78,80,82,85],prog:[[30,58,61,65,68],[35,58,63,66,70],[32,56,59,63,66],[25,56,61,65,68],[30,58,61,65,70],[27,58,61,63,66],[35,59,63,66,70],[37,56,59,65,68]]}]};

// two decks, indoors and out: both keep playing while one fades into the other
export const DECKS={};

export function deck(w){if(DECKS[w])return DECKS[w];const gain=gm.AC.createGain();gain.gain.value=0;gain.connect(gm.mus);const send=gm.AC.createGain();send.gain.value=1;send.connect(gm.wet);const sendG=gm.AC.createGain();sendG.gain.value=0;send.disconnect();send.connect(sendG);sendG.connect(gm.wet);
return DECKS[w]={gain,send,sendG,i:Math.random()*TRACKS[w].length|0,step:0,next:0};}

// Harmonic partials, shared across voices. The bass stays centered and dry.
const colors={
  felt:[1,.27,.105,.035,.014], wood:[1,.12,.24,.025,.04],
  reed:[1,.19,.11,.06,.02,.012], veil:[1,.14,.04], bass:[1,.36,.12,.045]
};
const waves=new WeakMap();
function voice(d,color,n,t,len,v,attack,pan=0,cents=0){
  const ac=gm.AC,o=ac.createOscillator(),a=ac.createGain();
  let bank=waves.get(ac);
  if(!bank)waves.set(ac,bank={});
  if(!bank[color]){
    const partials=[0,...colors[color]];
    bank[color]=ac.createPeriodicWave(new Float32Array(partials.length),new Float32Array(partials));
  }
  o.setPeriodicWave(bank[color]);
  o.frequency.value=mf(n);
  o.detune.value=cents;
  const peak=v*rnd(.91,1.05);
  a.gain.setValueAtTime(0,t);
  a.gain.linearRampToValueAtTime(peak,t+attack);
  a.gain.exponentialRampToValueAtTime(peak*.32,t+attack+(len-attack)*.42);
  a.gain.exponentialRampToValueAtTime(.0001,t+len);
  a.gain.linearRampToValueAtTime(0,t+len+.025);
  o.connect(a);
  let output=a;
  if(pan && ac.createStereoPanner){
    output=ac.createStereoPanner();
    output.pan.value=pan;
    a.connect(output);
  }
  output.connect(d.gain);
  if(color!=='bass')output.connect(d.send);
  o.start(t);
  o.stop(t+len+.03);
}

// Two short lines per piece, written as eighth-note offsets and scale degrees.
// Answer the opening in a different register, leave a verse to the accompaniment,
// then return with a shorter cadence. Each line has room for a pickup.
function phrase(d,T,bar,k,pass,out,night,t,e,v){
  if(pass===2 || (night && bar%4===3))return;
  const line=T.lines[(Math.floor(bar/2)+pass)%2];
  const at=(bar%2)*(T.meter||8)+k;
  const index=line.findIndex(([beat])=>beat===at);
  if(index<0 || (pass===3 && index%2 && bar>=4))return;
  const degree=line[index][1];
  const pitch=T.notes[degree]-12+(bar>=4 && pass===1 && degree<2?12:0);
  const level=v*(index===0?1:.82)*(pitch>72?.76:1);
  voice(d,T.color,pitch,t,e*(out?5:3.1),level,out?.19:.035,.19);
  if(out && index===line.length-1)
    voice(d,'veil',pitch,t+e*1.55,e*4,level*.29,.28,-.42);
}

export function playStep(d,w,night){
  const T=TRACKS[w][d.i],m=T.meter||8,out=w==='out',e=30/(T.bpm-(night?8:0));
  const bar=Math.floor(d.step/m)%8,k=d.step%m,pass=Math.floor(d.step/(8*m));
  const t=d.next+(k%2?e*T.swing:0),c=T.prog[bar];
  const v=(night?.78:1)*[.93,1,.82,.96][pass]*(bar===7?.82:1);
  if(out){
    if(!k){
      voice(d,'bass',c[0],t,e*10,.073*v,.72);
      for(let i=1;i<c.length;i++){
        const start=t+i*.105,pan=(i%2?1:-1)*.34;
        voice(d,'veil',c[i],start,e*11,.022*v,1.08,pan);
        voice(d,'reed',c[i],start+.13,e*10,.009*v,1.36,-pan,i%2?5:-5);
      }
    }
    if(T.drums==='pulse' && (!k || (k===4 && !night)))
      voice(d,'wood',c[0]+24,t,e*2,.021*v,.065,-.1);
    if(pass===2 && k===3 && bar%2===0)
      voice(d,'felt',c[3],t,e*6,.026*v,.14,.28);
  }else{
    const waltz=m===6,answer=waltz?4:(bar%2?5:6);
    if(!k){
      voice(d,'bass',c[0],t,e*4.6,.096*v,.035);
      if(!night && bar!==7)tone(91,t,.31,.075*v,'sine',d.gain,49,.015);
    }
    if(!k || (k===answer && !night && bar%4!==3)){
      const notes=c.slice(1);
      if((pass+bar)%2)notes.reverse();
      if(k)notes.length=2;
      notes.forEach((n,i)=>voice(d,'felt',n,t+i*(waltz?.042:.024),e*(k?2.8:5),
        (k?.016:.029)*v,.033,(i-1.5)*.19));
    }
    if(!night && k===answer && bar%2===0)
      voice(d,'bass',c[0]+7,t,e*1.9,.042*v,.04);
    if(!night && bar!==7){
      const brush=T.drums==='brush';
      if(k===2 || k===(waltz?4:6))
        hiss(t,brush?.36:.18,(brush?.014:.019)*v,brush?820:1150,'bandpass',d.gain);
      if(T.drums==='soft' && k===3)
        voice(d,'wood',c[2],t,e*2,.017*v,.025,-.32);
      if(T.drums==='lofi' && k===5 && bar%2===0)
        tone(83,t,.23,.045*v,'sine',d.gain,48,.014);
    }
  }
  phrase(d,T,bar,k,pass,out,night,t,e,v*(out?.026:.036));
  d.step++;
  d.next+=e;
  if(d.step>=m*8*4){
    d.i=(d.i+1+Math.floor(Math.random()*(TRACKS[w].length-1)))%TRACKS[w].length;
    d.step=0;
    d.next+=e*4;
  }
}

// The jukebox: the next piece of the base starts now. Gives its name, or why there is nothing to hear
export function nextSong(){
  if(gm.S.ma||gm.S.mm||!gm.S.mv||!gm.AC)return 'The music is off';
  const d=deck('in');
  d.i=(d.i+1)%TRACKS.in.length;d.step=0;d.next=gm.AC.currentTime+.6;
  return TRACKS.in[d.i].name;
}

export function schedule(){if(!gm.AC||gm.AC.state!=='running')return;const t=gm.AC.currentTime,night=daylight()<.5;
// cross over once you are through the airlock, not while standing in it
const out=inLock(P.x,P.y)?gm.musicOut??P.suit===4:!indoors(P.x,P.y);
if(out!==gm.musicOut){gm.musicOut=out;for(const w of ['in','out']){const d=deck(w),on=(w==='out')===out;d.gain.gain.cancelScheduledValues(t);d.gain.gain.setTargetAtTime(on?1:0,t,1.3);d.sendG.gain.cancelScheduledValues(t);d.sendG.gain.setTargetAtTime(on?1:0,t,1.3);d.until=on?Infinity:t+6;}}
for(const w of ['in','out']){const d=deck(w);if(t>(d.until??0))continue;if(d.next<t-1||d.next===0)d.next=t+.05;while(d.next<t+.3)playStep(d,w,night);}}


const audible=()=>gm.S.sv && !gm.S.ma && !gm.away && !document.hidden && gm.AC.state==='running';
const nearby=rect=>gm.started && !gm.paused && !gm.lampsOff && audible() &&
  gm.S.air>=.5 && indoors(P.x,P.y) ? clamp(1.1-rectDist(rect,P.x,P.y)/130,.12,1) : 0;

// A stroke only starts when the previous one has finished on the audio clock.
// No loop runs while idle and elapsed simulation time never queues catch-up strokes.
function machine(key,bus,v){
  if(!v){
    stopCue(gm.AC,key);
    if(key==='melter')stopCue(gm.AC,'drain');
    return;
  }
  if(gm[bus]?.context!==gm.AC){
    gm[bus]=gm.AC.createGain();
    gm[bus].gain.value=v;
    gm[bus].connect(gm.sfxG);
  }
  gm[bus].gain.setTargetAtTime(v,gm.AC.currentTime,.04);
  playCue(gm.AC,gm[bus],key);
}

export function printerSound(){
  if(!gm.AC)return;
  machine('printer','priG',gm.S.job && up('printer') && nearby(PRINT));
}

export function melterSound(){
  if(!gm.AC)return;
  const v=gm.S.ice>0 && live('melt') && hasRoom(supplyOf('melt'),2) && nearby(MELT);
  machine('melter','melG',v);
  if(v && gm.S.melt<gm.lastMelt)playCue(gm.AC,gm.melG,'drain');
  gm.lastMelt=v?gm.S.melt:0;
}

// A padded contact followed by loose dust. Cache four short mono takes per context.
let contactContext, contacts, lastContact, take;
function destination(ac,out){
  if(!gm.started||gm.paused||gm.away||document.hidden||!gm.S.sv||ac.state!=='running')return;
  if(contactContext!==ac){
    contactContext=ac;
    contacts=[];
    lastContact=-Infinity;
    take=0;
  }
  const now=ac.currentTime;
  if(now-lastContact<.095)return;
  lastContact=now;
  take=(take+1+Math.floor(Math.random()*3))%4;
  if(!contacts[take]){
    const rate=ac.sampleRate, b=ac.createBuffer(1,Math.ceil(.082*rate),rate);
    const data=b.getChannelData(0), speed=.955+.03*take;
    const pole=hz=>1-Math.exp(-2*Math.PI*hz*speed/rate);
    const soft=pole(480), fine=pole(1900);
    let grain=0, pad=0, body=0, peak=0;
    for(let i=0;i<data.length;i++){
      const t=i*speed/rate;
      grain+=fine*(Math.random()*2-1-grain);
      pad+=soft*(grain-pad);
      body+=soft*(pad-body);
      const dust=Math.max(0,t-.008);
      data[i]=(body*t*350*Math.exp(-185*t)
        +(grain-pad)*dust*14*Math.exp(-95*dust))*Math.min(1,(data.length-1-i)/(.012*rate));
      peak=Math.max(peak,Math.abs(data[i]));
    }
    const gain=(.036+.001*take)/Math.max(.001,peak);
    for(let i=0;i<data.length;i++)data[i]*=gain;
    contacts[take]=b;
  }
  const voice=ac.createBufferSource();
  voice.buffer=contacts[take];
  voice.connect(out);
  voice.onended=()=>voice.disconnect();
  voice.start();
}

const warningTimes=new WeakMap();
const intervals=new Map([['step',.06],['air',.65],['heart',.45],['thud',1.5]]);
export function sfx(k,ore){
  if(!gm.AC||gm.S.ma)return;
  const t=gm.AC.currentTime,o=gm.sfxG;
  if(k==='mine'||k==='breakOre')return miningSound(gm.AC,o,ore,k==='breakOre');
  if(!audible())return;
  if(k==='move')return destination(gm.AC,o);
  if(gm.paused && !['tap','switch','no','buy','drop','spend','tink'].includes(k))return;
  const rate=k==='motor'?1+.26*clamp((gm.buggyV||0)/165,0,1):1;
  if(playCue(gm.AC,o,k,rate))return;
  if(!intervals.has(k))return;
  let times=warningTimes.get(gm.AC);
  if(!times)warningTimes.set(gm.AC,times=new Map());
  if(t<(times.get(k)??0))return;
  times.set(k,t+intervals.get(k));
  if(k==='step')hiss(t,.045,.035,indoors(P.x,P.y)?700:320,'lowpass',o);
  if(k==='thud'){hiss(t,1.5,.24,170,'lowpass',o);tone(46,t,1.1,.2,'sine',o,28);tone(95,t,.3,.12,'triangle',o,38);hiss(t+.04,.5,.08,2600,'bandpass',o);}
  if(k==='heart'){tone(62,t,.16,.5,'sine',o,40);tone(55,t+.22,.18,.38,'sine',o,36);}
  if(k==='air'){hiss(t,1.1,.13,3200,'bandpass',o);hiss(t,.8,.06,700,'lowpass',o);}
}
