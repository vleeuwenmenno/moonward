// js/audio.js - Little Moon Farm: generated music and sound effects
import { hasRoom, supplyOf } from './water.js';
import { miningSound } from './mining-audio.js';
import { gm } from './state.js';
import { clamp, rectDist, rnd } from './core.js';
import { daylight, live, up } from './data.js';
import { MELT, PRINT, inLock, indoors } from './world.js';
import { P, piped } from './sim.js';


export function audio(){if(gm.AC){gm.AC.resume();return;}const A=window.AudioContext||window.webkitAudioContext;if(!A)return;gm.AC=new A();const comp=gm.AC.createDynamicsCompressor();comp.connect(gm.AC.destination);
gm.mus=gm.AC.createGain();gm.sfxG=gm.AC.createGain();const lp=gm.AC.createBiquadFilter();lp.frequency.value=2300;gm.mus.connect(lp);lp.connect(comp);gm.lpM=lp;gm.lpS=gm.AC.createBiquadFilter();gm.lpS.frequency.value=12000;gm.sfxG.connect(gm.lpS);gm.lpS.connect(comp);
gm.noiseB=gm.AC.createBuffer(1,gm.AC.sampleRate*2,gm.AC.sampleRate);const nd=gm.noiseB.getChannelData(0);for(let i=0;i<nd.length;i++)nd[i]=Math.random()*2-1;
const ir=gm.AC.createBuffer(2,gm.AC.sampleRate*2.6,gm.AC.sampleRate);for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<d.length;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/d.length,3.2);}
gm.wet=gm.AC.createConvolver();gm.wet.buffer=ir;const wg=gm.AC.createGain();wg.gain.value=.24;gm.wet.connect(wg);wg.connect(gm.mus);
const cb=gm.AC.createBuffer(1,gm.AC.sampleRate*5,gm.AC.sampleRate),cd=cb.getChannelData(0);for(let i=0;i<70;i++){const p=Math.random()*(cd.length-60)|0,v=rnd(.1,.5);for(let k=0;k<30;k++)cd[p+k]=(Math.random()*2-1)*v*(1-k/30);}const cs=gm.AC.createBufferSource(),cg=gm.AC.createGain();cs.buffer=cb;cs.loop=true;cg.gain.value=.05;cs.connect(cg);cg.connect(gm.mus);cs.start();
vol();setInterval(schedule,90);}

export function vol(){if(!gm.AC)return;gm.mus.gain.setTargetAtTime(gm.S.ma||gm.S.mm?0:gm.S.mv*.75,gm.AC.currentTime,.05);gm.sfxG.gain.setTargetAtTime(gm.S.ma?0:gm.S.sv*.7,gm.AC.currentTime,.05);}

export function tone(f,t,d,v,type,out,slide,att=.008){const o=gm.AC.createOscillator(),a=gm.AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);if(slide)o.frequency.exponentialRampToValueAtTime(slide,t+d);a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(v,t+att);a.gain.exponentialRampToValueAtTime(.0001,t+Math.max(d,att+.02));o.connect(a);a.connect(out);if(out===gm.mus)a.connect(gm.wet);o.start(t);o.stop(t+d+.05);}

export function hiss(t,d,v,fr,type,out){const s=gm.AC.createBufferSource(),f=gm.AC.createBiquadFilter(),a=gm.AC.createGain();s.buffer=gm.noiseB;f.type=type;f.frequency.value=fr;a.gain.setValueAtTime(v,t);a.gain.exponentialRampToValueAtTime(.0001,t+d);s.connect(f);f.connect(a);a.connect(out);s.start(t,Math.random());s.stop(t+d+.05);}

export const mf=m=>440*Math.pow(2,(m-69)/12);

// Each track: tempo, eight chords (bass first), melody notes, and how it is played.
export const TRACKS={
in:[
{name:'Warm Lamps',bpm:74,swing:.16,lead:'triangle',drums:'lofi',chance:.36,notes:[72,74,76,79,81,84],prog:[[41,57,60,64,67],[40,55,59,62,67],[38,57,60,65,69],[36,55,59,64,67],[41,57,60,64,69],[43,57,60,62,65],[40,55,59,62,64],[45,55,60,64,67]]},
{name:'Seedlings',bpm:82,swing:.12,lead:'sine',drums:'soft',chance:.42,notes:[74,76,78,81,83,86],prog:[[38,57,61,66,69],[43,59,62,66,69],[40,59,62,67,71],[45,57,61,64,67],[38,57,61,66,69],[35,57,62,66,69],[43,59,62,66,71],[45,59,61,64,69]]},
{name:'Night Shift Tea',bpm:66,swing:.2,lead:'triangle',drums:'brush',chance:.3,notes:[70,72,75,77,79,82],prog:[[39,55,58,62,65],[44,55,60,63,67],[41,56,60,63,67],[46,56,58,62,65],[39,55,58,62,67],[36,55,58,63,65],[41,56,60,63,65],[46,53,56,62,65]]},
{name:'Greenhouse Waltz',bpm:90,swing:0,meter:6,lead:'sine',drums:'waltz',chance:.34,notes:[71,74,76,78,81,83],prog:[[43,59,62,66,69],[36,59,64,67,71],[45,60,64,67,71],[38,57,60,66,69],[40,59,62,67,71],[36,60,64,67,71],[45,60,64,67,69],[38,57,62,66,72]]}],
out:[
{name:'Regolith',bpm:56,swing:0,lead:'sine',drums:'none',chance:.2,notes:[76,79,81,83,86,88],prog:[[33,57,60,64,71],[29,57,60,64,67],[36,55,62,64,67],[31,55,59,62,69],[33,57,60,64,71],[29,57,64,67,72],[26,57,60,65,69],[28,55,59,62,66]]},
{name:'Earthrise',bpm:60,swing:0,lead:'triangle',drums:'pulse',chance:.24,notes:[72,77,79,81,84,89],prog:[[29,57,60,65,69],[36,55,60,64,67],[34,58,62,65,69],[29,57,60,65,72],[26,57,62,65,69],[34,58,62,65,70],[31,58,62,65,67],[36,55,58,64,67]]},
{name:'Far Side',bpm:50,swing:0,lead:'sine',drums:'none',chance:.16,notes:[73,75,78,80,82,85],prog:[[30,58,61,65,68],[35,58,63,66,70],[32,56,59,63,66],[25,56,61,65,68],[30,58,61,65,70],[27,58,61,63,66],[35,59,63,66,70],[37,56,59,65,68]]}]};

// two decks, indoors and out: both keep playing while one fades into the other
export const DECKS={};

export function deck(w){if(DECKS[w])return DECKS[w];const gain=gm.AC.createGain();gain.gain.value=0;gain.connect(gm.mus);const send=gm.AC.createGain();send.gain.value=1;send.connect(gm.wet);const sendG=gm.AC.createGain();sendG.gain.value=0;send.disconnect();send.connect(sendG);sendG.connect(gm.wet);
return DECKS[w]={gain,send,sendG,i:Math.random()*TRACKS[w].length|0,step:0,next:0,motif:[]};}

export function newMotif(d,T){let p=2;d.motif=[];for(let i=0;i<16;i++){if(Math.random()<T.chance*(d===DECKS.in?.5:1)){p=clamp(p+(Math.random()*5|0)-2,0,T.notes.length-1);d.motif.push(T.notes[p]);}else d.motif.push(0);}}

export function note(d,f,t,len,v,type,att,air){const o=gm.AC.createOscillator(),a=gm.AC.createGain();o.type=type;o.frequency.setValueAtTime(f,t);a.gain.setValueAtTime(.0001,t);a.gain.linearRampToValueAtTime(v,t+att);a.gain.exponentialRampToValueAtTime(.0001,t+Math.max(len,att+.02));o.connect(a);a.connect(d.gain);if(air)a.connect(d.send);o.start(t);o.stop(t+len+.05);}

export function playStep(d,w,night){const T=TRACKS[w][d.i],m=T.meter||8,out=w==='out',e=60/(T.bpm-(night?8:0))/2,b=(d.step/m|0)%8,k=d.step%m,t=d.next+(k%2?e*T.swing:0),c=T.prog[b],half=m===6?3:5;
if(d.step%(m*8)===0)newMotif(d,T);
if(out){ // long, slow pads and a deep drone: lots of space between the notes
if(k===0){c.slice(1).forEach((n,i)=>{note(d,mf(n),t+i*.14,e*11,.026,'sine',1.3,true);note(d,mf(n)*1.004,t+i*.14,e*10,.011,'triangle',1.6,true);});note(d,mf(c[0]),t,e*10,.11,'sine',.8,false);note(d,mf(c[0]+12),t,e*9,.03,'triangle',1.2,false);}
if(T.drums==='pulse'&&(k===0||k===4)){note(d,mf(c[0]+24),t,e*1.6,.035,'sine',.02,true);}}
else{
if(k===0||(k===half&&!night))c.slice(1).forEach((n,i)=>{const s=t+i*.025;note(d,mf(n),s,e*(k?2.6:6),k?.028:.05,'sine',.02,true);});
if(k===0)note(d,mf(c[0]),t,e*3.4,.15,'triangle',.02,true);if(k===half)note(d,mf(c[0]),t,e*1.8,.085,'triangle',.02,true);
if(!night){const kick=()=>tone(115,t,.22,.17,'sine',d.gain,44),snap=v=>hiss(t,.13,v,1500,'bandpass',d.gain),hat=v=>hiss(t,.045,v,5200,'highpass',d.gain);
if(T.drums==='lofi'){if(k===0||k===5)kick();if(k===2||k===6)snap(.036);hat(k%2?.012:.007);}
if(T.drums==='soft'){if(k===0||k===3||k===6)kick();if(k===4)snap(.028);if(k%2)hat(.011);}
if(T.drums==='brush'){if(k===0)kick();if(k===2||k===6)hiss(t,.3,.018,1100,'bandpass',d.gain);hat(.004);}
if(T.drums==='waltz'){if(k===0)kick();if(k===2||k===4)snap(.022);hat(k%2?.009:.005);}}
else if(k===4)hiss(t,.4,.01,900,'bandpass',d.gain);}
const n=d.motif[d.step%16];if(n&&(d.step/(m*4)|0)%3!==2&&(!night||Math.random()<.65)){if(out){note(d,mf(n),t,e*7,.028,T.lead,.08,true);note(d,mf(n),t+e*1.5,e*5,.009,'sine',.1,true);}else{note(d,mf(n-12),t,e*3.6,.03,'sine',.05,true);}}
d.step++;d.next+=e;
if(d.step>=m*8*4){d.i=(d.i+1+(Math.random()*(TRACKS[w].length-1)|0))%TRACKS[w].length;d.step=0;d.next+=e*4;}} // a breath, then another track

export function schedule(){if(!gm.AC||gm.AC.state!=='running')return;const t=gm.AC.currentTime,night=daylight()<.5;
// cross over once you are through the airlock, not while standing in it
const out=inLock(P.x,P.y)?gm.musicOut??P.suit===4:!indoors(P.x,P.y);
if(out!==gm.musicOut){gm.musicOut=out;for(const w of ['in','out']){const d=deck(w),on=(w==='out')===out;d.gain.gain.cancelScheduledValues(t);d.gain.gain.setTargetAtTime(on?1:0,t,1.3);d.sendG.gain.cancelScheduledValues(t);d.sendG.gain.setTargetAtTime(on?1:0,t,1.3);d.until=on?Infinity:t+6;}}
for(const w of ['in','out']){const d=deck(w);if(t>(d.until??0))continue;if(d.next<t-1||d.next===0)d.next=t+.05;while(d.next<t+.3)playStep(d,w,night);}}


export function printerSound(dt){if(!gm.AC)return;const t=gm.AC.currentTime;
if(!gm.priG){gm.priG=gm.AC.createGain();gm.priG.gain.value=0;gm.priG.connect(gm.sfxG);const lp=gm.AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=900;lp.connect(gm.priG);
for(const [f,v,type] of [[196,.026,'triangle'],[294,.012,'sine']]){const o=gm.AC.createOscillator(),a=gm.AC.createGain();o.type=type;o.frequency.value=f;a.gain.value=v;o.connect(a);a.connect(lp);o.start();gm.priO.push([o,f]);}
const n=gm.AC.createBufferSource(),bp=gm.AC.createBiquadFilter(),a=gm.AC.createGain();n.buffer=gm.noiseB;n.loop=true;bp.type='bandpass';bp.frequency.value=1500;bp.Q.value=.9;a.gain.value=.008;n.connect(bp);bp.connect(a);a.connect(gm.priG);n.start();}
const on=gm.started&&gm.S.job&&up('printer')&&!gm.lampsOff,hear=indoors(P.x,P.y)&&gm.S.air>=.5,v=on&&hear?clamp(1.1-rectDist(PRINT,P.x,P.y)/130,.12,1):0;
gm.priG.gain.setTargetAtTime(v,t,.2);
if(v>0){gm.priT-=dt;if(gm.priT<=0){gm.priT=rnd(.45,.95);gm.priUp=!gm.priUp;const k=gm.priUp?rnd(1.1,1.3):rnd(.88,1);for(const [o,f] of gm.priO)o.frequency.setTargetAtTime(f*k,t,.04);hiss(t,.03,.03,2400,'bandpass',gm.priG);}}}


export function melterSound(dt){if(!gm.AC)return;const t=gm.AC.currentTime;
if(!gm.melG){gm.melG=gm.AC.createGain();gm.melG.gain.value=0;gm.melG.connect(gm.sfxG);const lp=gm.AC.createBiquadFilter();lp.type='lowpass';lp.frequency.value=420;lp.connect(gm.melG);
for(const [f,v,type] of [[110,.05,'triangle'],[165.6,.022,'sine']]){const o=gm.AC.createOscillator(),a=gm.AC.createGain();o.type=type;o.frequency.value=f;a.gain.value=v;o.connect(a);a.connect(lp);o.start();}
const n=gm.AC.createBufferSource(),bp=gm.AC.createBiquadFilter(),a=gm.AC.createGain();n.buffer=gm.noiseB;n.loop=true;bp.type='bandpass';bp.frequency.value=850;bp.Q.value=1.2;a.gain.value=.014;n.connect(bp);bp.connect(a);a.connect(gm.melG);n.start();}
const on=gm.started&&piped('melt','wtank')&&gm.S.ice>0&&hasRoom(supplyOf('melt'),2)&&live('melt')&&!gm.lampsOff,hear=indoors(P.x,P.y)&&gm.S.air>=.5,d=rectDist(MELT,P.x,P.y),v=on&&hear?clamp(1.1-d/130,.12,1):0;
gm.melG.gain.setTargetAtTime(v,t,.35);
if(v>0){gm.bubT-=dt;if(gm.bubT<=0){gm.bubT=rnd(.35,1.3);const f=rnd(260,520);tone(f,t,.09,.04,'sine',gm.melG,f*1.7);}if(gm.S.melt<gm.lastMelt){tone(880,t,.12,.045,'sine',gm.melG,1250);tone(1175,t+.09,.16,.03,'sine',gm.melG,1500);}}
gm.lastMelt=gm.S.melt;}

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

export function sfx(k,ore){if(!gm.AC||gm.S.ma)return;const t=gm.AC.currentTime,o=gm.sfxG,p=rnd(.94,1.07);
if(k==='move')destination(gm.AC,o);
if(k==='tap')tone(520*p,t,.05,.05,'triangle',o);
if(k==='step')hiss(t,.045,.035,indoors(P.x,P.y)?700:320,'lowpass',o);
if(k==='motor'){const v=Math.min(1,(gm.buggyV||0)/165);tone((62+46*v)*p,t,.14,.045,'triangle',o,(58+44*v)*p);hiss(t,.12,.012+.014*v,420,'lowpass',o);}
if(k==='plant'){tone(210*p,t,.1,.17,'sine',o,120);tone(500*p,t+.07,.1,.09,'triangle',o,680);}
if(k==='water')for(let i=0;i<5;i++)tone(rnd(650,1250),t+i*.055,.07,.06,'sine',o,rnd(1200,1700));
if(k==='pick'){[523,659,784].forEach((f,i)=>tone(f*p,t+i*.055,.16,.1,'triangle',o));hiss(t,.07,.07,2400,'bandpass',o);}
if(k==='mine'||k==='breakOre')miningSound(gm.AC,o,ore,k==='breakOre');
if(k==='ice')[1050,1400,1760].forEach((f,i)=>tone(f*p,t+i*.05,.24,.055,'sine',o));
if(k==='drop')tone(170,t,.13,.18,'sine',o,85);
if(k==='coin')[784,988,1318].forEach((f,i)=>tone(f,t+i*.08,.24,.075,'triangle',o));
if(k==='rocket'){hiss(t,2.2,.13,280,'lowpass',o);tone(65,t,1.8,.07,'triangle',o,170,.4);}
if(k==='thud'){hiss(t,1.5,.24,170,'lowpass',o);tone(46,t,1.1,.2,'sine',o,28);tone(95,t,.3,.12,'triangle',o,38);hiss(t+.04,.5,.08,2600,'bandpass',o);}
if(k==='buy')[392,523,659,784].forEach((f,i)=>tone(f,t+i*.075,.3,.085,'triangle',o));
if(k==='no')tone(220,t,.16,.07,'triangle',o,170);
if(k==='door'){hiss(t,.25,.06,1300,'bandpass',o);tone(330,t+.05,.1,.035,'sine',o,440);}
if(k==='heart'){tone(62,t,.16,.5,'sine',o,40);tone(55,t+.22,.18,.38,'sine',o,36);}
if(k==='zip'){hiss(t,.16,.07,2600,'bandpass',o);tone(300*p,t+.1,.06,.06,'triangle',o,420);}
if(k==='helmet'){tone(190,t,.09,.15,'sine',o,120);tone(900,t+.08,.05,.05,'triangle',o);}
if(k==='air'){hiss(t,1.1,.13,3200,'bandpass',o);hiss(t,.8,.06,700,'lowpass',o);}
if(k==='brush')hiss(t,.16,.08,1700,'bandpass',o);
if(k==='pedal'){tone(260*p,t,.05,.05,'triangle',o);hiss(t,.12,.025,900,'bandpass',o);}
if(k==='switch'){tone(420,t,.04,.08,'triangle',o,260);}
if(k==='spend'){tone(1100*p,t,.09,.05,'triangle',o,760*p);tone(740*p,t+.07,.12,.05,'triangle',o,500*p);}
if(k==='fall'){tone(900,t,1.5,.035,'sine',o,240,.6);hiss(t+.5,1.1,.04,1800,'bandpass',o);}
if(k==='impact'){tone(90*p,t,.7,.28,'sine',o,35);hiss(t,.5,.2,420,'lowpass',o);hiss(t+.08,.35,.08,1600,'bandpass',o);}
if(k==='tink')tone(1320*p,t,.12,.07,'triangle',o,1760*p);
if(k==='meow'){tone(560*p,t,.13,.06,'triangle',o,850*p,.03);tone(850*p,t+.12,.26,.06,'triangle',o,430*p);for(let i=0;i<16;i++)hiss(t+.5+i*.055,.045,.06,170,'lowpass',o);}
}

