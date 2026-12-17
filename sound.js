let ctx,master,subFilter,comp,engine,sub,engFilter,lfo,lfoGain,motor,rain,rainBody,wind,windHowl,windHowlFilter,airHiss,wash,creak,wiper,noise,rumble,shaperCurve,evRoar,evFilter,enabled=false,paused=false,inCabin=true
function hiss(type,freq,level,duration,q=1){
 const node=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
 node.buffer=noise;node.loop=true;node.playbackRate.value=.8+Math.random()*.4
 filter.type=type;filter.frequency.value=freq;filter.Q.value=q;gain.gain.value=level
 node.connect(filter).connect(gain).connect(master);node.start()
 if(duration){
  node.stop(ctx.currentTime+duration)
  node.onended=()=>{node.disconnect();filter.disconnect();gain.disconnect()}
 }
 return gain.gain
}
function jaggedCurve(len,peaks,flutter){
 const c=new Float32Array(len)
 let f1=0,f2=0
 const p1=Math.random()*6.28,p2=Math.random()*6.28
 for(let i=1;i<len-1;i++){
  const u=i/(len-1)
  let sum=0
  for(const [pos,amp,atk,dec] of peaks){
   const d=u-pos
   if(d>=0)sum+=amp*Math.exp(-d/dec)
   else if(-d<atk)sum+=amp*(1+d/atk)
  }
  f1=f1*.78+(Math.random()*2-1)*.22
  f2=Math.sin(u*37+p1)*.5+Math.sin(u*83+p2)*.5
  const mod=Math.max(.18,1+flutter*(f1*1.8+f2*.45))
  const edge=Math.min(1,u*28)*Math.min(1,(1-u)*8)
  c[i]=Math.max(0,Math.min(1.4,sum*mod*edge))
 }
 return c
}
function thunderLayer({buf,start,dur,f0,f1,q,type,curve,saturate}){
 const node=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
 node.buffer=buf;node.loop=true;node.playbackRate.value=.72+Math.random()*.32
 filter.type=type;filter.Q.value=q
 filter.frequency.setValueAtTime(Math.max(20,f0),start)
 filter.frequency.exponentialRampToValueAtTime(Math.max(20,f1),start+dur)
 gain.gain.value=0
 gain.gain.setValueCurveAtTime(curve,start,dur)
 let tail=filter,shaper
 if(saturate){
  shaper=ctx.createWaveShaper();shaper.curve=shaperCurve
  filter.connect(shaper);tail=shaper
 }
 node.connect(filter)
 tail.connect(gain).connect(master)
 node.start(start,Math.random()*Math.max(.1,buf.duration-1))
 node.stop(start+dur+.06)
 node.onended=()=>{node.disconnect();filter.disconnect();shaper?.disconnect();gain.disconnect()}
}
function sync(){
 if(!ctx)return
 master.gain.setTargetAtTime(enabled&&!paused?.85:0,ctx.currentTime,.08)
}
export function audio(on){
 enabled=!!on
 if(!ctx){
  const AC=window.AudioContext||window.webkitAudioContext
  ctx=new AC()
  comp=ctx.createDynamicsCompressor()
  comp.threshold.value=-12;comp.knee.value=18;comp.ratio.value=4;comp.attack.value=.005;comp.release.value=.25
  subFilter=ctx.createBiquadFilter();subFilter.type='lowpass';subFilter.frequency.value=20000;subFilter.Q.value=.65
  master=ctx.createGain();master.gain.value=0;master.connect(subFilter);subFilter.connect(comp);comp.connect(ctx.destination)
  noise=ctx.createBuffer(1,ctx.sampleRate*5,ctx.sampleRate)
  let a=noise.getChannelData(0)
  for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1
  rumble=ctx.createBuffer(1,ctx.sampleRate*8,ctx.sampleRate)
  let r=rumble.getChannelData(0),b0=0,b1=0,peak=0
  for(let i=0;i<r.length;i++){
   const w=Math.random()*2-1
   b0=.997*b0+w*.055;b1=.96*b1+w*.18
   r[i]=Math.tanh((b0*2.6+b1*1.1)*.9)
   if(Math.abs(r[i])>peak)peak=Math.abs(r[i])
  }
  if(peak>0)for(let i=0;i<r.length;i++)r[i]*=.95/peak
  shaperCurve=new Float32Array(256)
  for(let i=0;i<256;i++)shaperCurve[i]=Math.tanh((i/127.5-1)*1.9)
  engine=ctx.createOscillator();engine.type='sawtooth'
  sub=ctx.createOscillator();sub.type='triangle'
  engFilter=ctx.createBiquadFilter();engFilter.type='lowpass';engFilter.frequency.value=240
  motor=ctx.createGain();motor.gain.value=.13
  lfo=ctx.createOscillator();lfo.frequency.value=6.5
  lfoGain=ctx.createGain();lfoGain.gain.value=.03
  lfo.connect(lfoGain).connect(motor.gain)
  engine.connect(engFilter);sub.connect(engFilter)
  engFilter.connect(motor).connect(master)
  engine.start();sub.start();lfo.start()
  rain=hiss('highpass',1200,.06)
  rainBody=hiss('bandpass',760,0,0,.75)
  wind=hiss('lowpass',540,.21)
  {
   const node=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
   node.buffer=noise;node.loop=true;node.playbackRate.value=.9
   filter.type='bandpass';filter.frequency.value=460;filter.Q.value=5.2;gain.gain.value=0
   node.connect(filter).connect(gain).connect(master);node.start()
   windHowl=gain.gain;windHowlFilter=filter.frequency
  }
  airHiss=hiss('bandpass',2200,.039)
  wash=hiss('bandpass',440,0,0,.9)
  creak=hiss('bandpass',195,0,0,7.5)
  wiper=hiss('bandpass',980,0,0,2.4)
  const evSrc=ctx.createBufferSource()
  evSrc.buffer=rumble;evSrc.loop=true
  evFilter=ctx.createBiquadFilter();evFilter.type='lowpass';evFilter.frequency.value=180;evFilter.Q.value=.85
  evRoar=ctx.createGain();evRoar.gain.value=0
  evSrc.connect(evFilter).connect(evRoar).connect(master);evSrc.start()
 }
 ctx.resume().then(sync).catch(()=>{})
 sync()
}
export function resumeAudio(){
 if(ctx&&enabled&&!paused&&ctx.state!=='running')ctx.resume().then(sync).catch(()=>{})
}
export function pauseAudio(state){
 paused=!!state
 sync()
}
export function boom(thunder=false,dist=Math.random()){
 if(!ctx||!enabled||paused)return
 const t0=ctx.currentTime+.01,close=1-Math.max(0,Math.min(1,dist)),muff=inCabin?.74:1
 if(thunder){
  if(close>.35){
   const s=(close-.35)/.65,d1=.24+Math.random()*.18
   thunderLayer({buf:noise,start:t0,dur:d1,f0:1900*muff,f1:340*muff,q:.65,type:'bandpass',
    curve:jaggedCurve(96,[[.02,.52*s,.015,.08],[.12,.38*s,.015,.09],[.24,.24*s,.02,.12]],.65),saturate:false})
  }
  const d2=3.2+Math.random()*1.4,bScale=.72+.45*close
  const p2=[[.02,.82*bScale,.012,.14],[.09+Math.random()*.07,(.65+Math.random()*.35)*bScale,.018,.22],
   [.21+Math.random()*.12,(.55+Math.random()*.42)*bScale,.022,.34],[.38+Math.random()*.15,(.34+Math.random()*.28)*bScale,.028,.42]]
  if(Math.random()>.35)p2.push([.56+Math.random()*.14,.26*bScale,.03,.48])
  thunderLayer({buf:rumble,start:t0,dur:d2,f0:(520+780*close)*muff,f1:95*muff,q:.75,type:'lowpass',
   curve:jaggedCurve(256,p2,.55),saturate:true})
  const d3=4.6+Math.random()*2.0,rScale=.78+.38*close
  const p3=[[.04,.75*rScale,.03,.35],[.19+Math.random()*.09,.88*rScale,.05,.55],
   [.42+Math.random()*.14,.52*rScale,.06,.75],[.66+Math.random()*.12,.28*rScale,.07,.85]]
  thunderLayer({buf:rumble,start:t0+.08+dist*.18,dur:d3,f0:(175+95*close)*muff,f1:62,q:1.05,type:'lowpass',
   curve:jaggedCurve(256,p3,.45),saturate:false})
 }else{
  thunderLayer({buf:rumble,start:t0,dur:1.15,f0:380*muff,f1:95*muff,q:.8,type:'lowpass',
   curve:jaggedCurve(128,[[.03,.88,.025,.28],[.18,.42,.04,.35]],.35),saturate:true})
  thunderLayer({buf:noise,start:t0+.01,dur:.55,f0:750*muff,f1:260*muff,q:.85,type:'bandpass',
   curve:jaggedCurve(96,[[.04,inCabin?.12:.26,.02,.16]],.45),saturate:false})
 }
}
export function eventAlert(kind=1){
 if(!ctx||!enabled||paused)return
 const tones=kind===1?[660,520]:[440,390]
 tones.forEach((f,i)=>{
  const t0=ctx.currentTime+.02+i*.22,osc=ctx.createOscillator(),gain=ctx.createGain()
  osc.type=i?'triangle':'sine';osc.frequency.value=f
  gain.gain.setValueAtTime(.0001,t0)
  gain.gain.linearRampToValueAtTime(.13,t0+.03)
  gain.gain.exponentialRampToValueAtTime(.0001,t0+.26)
  osc.connect(gain).connect(master)
  osc.start(t0);osc.stop(t0+.28)
  osc.onended=()=>{osc.disconnect();gain.disconnect()}
 })
}
export function engineSound(b,inside,env={rain:1,windScale:1,wiper:1}){
 inCabin=!!inside
 if(!ctx)return
 let v=Math.abs(b.throttle),t=ctx.currentTime
 const ws=env?.windScale??env?.wind??1,rn=env?.rain??1,wp=env?.wiper??1,uw=env?.submerge??0
 if(subFilter)subFilter.frequency.setTargetAtTime(uw>.01?310+(1-uw)*(1-uw)*19690:20000,t,.08)
 sub.frequency.setTargetAtTime(28+38*v,t,.11)
 engine.frequency.setTargetAtTime(48+66*v+Math.sin(16*b.t)*.9,t,.11)
 engFilter.frequency.setTargetAtTime((inside?185:240)+270*v,t,.12)
 lfo.frequency.setTargetAtTime(6.5+13*v,t,.11)
 lfoGain.gain.setTargetAtTime(.03+.035*v,t,.11)
 motor.gain.setTargetAtTime((inside?.15:.13)+.14*v,t,.1)
 const wGain=(.22+.78*ws)*(1-uw*.85)
 const gale=Math.max(0,(ws-.52)/.48)
 const gust=Math.pow(.5+.5*Math.sin(b.t*.58+Math.sin(b.t*.27)*1.3),1.7)
 wind.setTargetAtTime((inside?.21:.44)*wGain*(1+.48*gale*gust)+.04*ws*Math.sin(.91*b.t)*(1-uw*.85),t,.1)
 if(windHowl){
  windHowl.setTargetAtTime((inside?.055:.115)*gale*gale*(.28+.72*gust)*(1-uw*.92),t,.14)
  windHowlFilter.setTargetAtTime(390+300*gust*gale,t,.18)
 }
 airHiss.setTargetAtTime(.039*wGain,t,.12)
 rain.setTargetAtTime((inside?.105:.21)*rn*(.75+.35*ws)*(1-uw*.9),t,.12)
 rainBody.setTargetAtTime((inside?.095:.155)*rn*rn*(1-uw*.9),t,.12)
 const rush=Math.min(1,Math.abs(b.speed)*.095+Math.max(0,b.bow)*.28)
 wash.setTargetAtTime(Math.max((inside?.045:.145)*rush,uw*.12),t,.12)
 const strain=Math.min(1,(Math.abs(b.vr)+Math.abs(b.vp))*.85)
 creak.setTargetAtTime((inside?.065:.018)*strain*strain,t,.14)
 const swish=inside?wp*Math.pow(Math.abs(Math.sin(b.t*3.9)),1.8)*.045:0
 wiper.setTargetAtTime(swish,t,.05)
 const evAmt=env?.eventRoar??0
 evRoar.gain.setTargetAtTime((inside?.32:.55)*evAmt,t,.15)
 evFilter.frequency.setTargetAtTime(150+210*evAmt,t,.15)
}

