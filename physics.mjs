const {sin,cos,abs,PI,exp}=Math
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export const mix=(a,b,k)=>a+(b-a)*k
const smoothstep=(a,b,x)=>{const u=clamp((x-a)/(b-a),0,1);return u*u*(3-2*u)}
// Direction from the bow, wavelength, amplitude, phase. Deep water dispersion.
export const waves=[
 [12,116,2.15,0.3],[-14,78,1.02,2.2],[39,54,.64,3.4],
 [-57,24,.54,5.7],[18,14,.37,4.2],[74,9,.21,.2],[-24,5.8,.145,1.9],
 [40,3.4,.082,4],[-54,2.1,.053,2],[7,1.3,.035,1]
].map(([d,l,a,p],i)=>{
 let k=2*PI/l
 return [k*sin(d*PI/180),k*cos(d*PI/180),Math.sqrt(9.81*k),a,p,i<3?.065:.14]
})
// Limit only the combined swell. Wind waves and ripples ride on top of it.
export const limitStart=3
export const limitRange=2.15
export function swell(t){
 const cycle=(t+29)%83-41.5
 return 1+.62*exp(-((cycle/6.5)**2))
}
export function eventWave(x,z,t,ev){
 if(!ev||!ev.type||ev.amp<=.002)return 0
 const rx=x-ev.cx,rz=z-ev.cz
 if(ev.type===1){
  const sd=rx*ev.dx+rz*ev.dz
  if(sd<-160||sd>160)return 0
  const u=-rx*ev.dz+rz*ev.dx
  const lat=exp(-(u*u)/78400)
  if(lat<.005)return 0
  const w=sd>0?20:36
  const wall=exp(-(sd*sd)/(w*w))
  const rip=1+.06*sin(u*.045+t*.7)+.04*cos(u*.11-t*1.1)
  const tr=-.23*exp(-((sd-36)*(sd-36))/441)
  return ev.amp*ev.height*lat*(wall*rip+tr)
 }
 const r2=rx*rx+rz*rz
 if(r2>8100)return 0
 const r=Math.sqrt(r2)
 if(ev.type===2){
  const funnel=-ev.height*exp(-r2/361)
  const rim=.95*exp(-((r-25)*(r-25))/100)
  const ang=Math.atan2(rz,rx+(r<.01?1e-5:0))
  const spiral=.42*sin(4*ang+r*.36-t*2.8)*exp(-r/32)*smoothstep(2.5,11,r)
  return ev.amp*(funnel+rim+spiral)
 }
 return 0
}
export function sea(x,z,t,g=swell(t),scale=1,ev=null){
 let y=0
 for(let i=0;i<waves.length;i++){
  const [kx,kz,w,a,p,shape]=waves[i]
  const s=sin(x*kx+z*kz-t*w+p)
  y+=a*scale*(i<3?g:1)*(s+shape*(2*s*s-1))
  if(i===2 && y>limitStart){
   const extra=y-limitStart
   y=limitStart+extra/Math.sqrt(1+(extra/limitRange)**2)
  }
 }
 if(ev)y+=eventWave(x,z,t,ev)
 return y
}
const stations=[[-7,1.9],[-3.5,2.48],[0,2.52],[3.5,2.35],[7,1.35]]
const tau=PI*2
export class Ship {
 constructor(yaw=0){
  this.lastSea=new Float64Array(10)
  this.waterSpeed=new Float64Array(10)
  Object.assign(this,{x:0,z:0,y:sea(0,0,0),yaw,pitch:0,roll:0,speed:0,throttle:0,rudder:0,turn:0,vy:0,vp:0,vr:0,t:0,flip:0,flips:0,cool:0,impact:0,bow:0,sway:0,air:0,seaScale:1,windScale:1})
 }
 step(dt,gas=0,steer=0,ev=null){
  this.t+=dt
  const sc=this.seaScale,ws=this.windScale
  const g=mix(1,swell(this.t),sc),s=sin(this.yaw),c=cos(this.yaw)
  this.throttle=clamp(this.throttle+gas*dt*.55,-1,1)
  this.rudder=mix(this.rudder,steer,1-exp(-dt*2.7))
  let v=this.speed
  const thrust=this.throttle*(this.throttle>0?1.56:.84)
  const power=this.flip?0:Math.max(0,cos(this.roll))
  v+=dt*(thrust*power-v*(.064+.017*abs(v)+.07*abs(this.rudder)+(this.flip?1.5:0))-.36*sin(this.pitch)*power)
  this.speed=v
  this.turn=mix(this.turn,-this.rudder*(.034*v+.054*this.throttle)*power,1-exp(-dt*1.1))
  this.yaw+=dt*this.turn
  this.x-=s*v*dt
  this.z-=c*v*dt
  this.x+=c*this.sway*dt
  this.z-=s*this.sway*dt
  let lift=0,mp=0,mr=0,height=0,cross=0,end=0,bow=0,index=0
  // Ten pontoons. Immersion measured from the equilibrium waterline.
  for(const [f,b] of stations)for(const r of [-b,b]){
   let y=sea(this.x+c*r-s*f,this.z-s*r-c*f,this.t,g,sc,ev)
   let depth=y-this.y-f*sin(this.pitch)-r*sin(this.roll)
   // Relative damping follows the swell. Filter out the velocity spikes from ripples.
   if(this.t>dt){
    const localSpeed=(y-this.lastSea[index])/dt
    this.waterSpeed[index]+=dt/(.16+dt)*(localSpeed-this.waterSpeed[index])
   }
   this.lastSea[index]=y
   const wsp=this.waterSpeed[index++]
   let u=this.vy+this.vp*f+this.vr*r-.50*wsp
   let buoyancy=depth<-.5?0:clamp(9.81+8.3*depth-u*2.45,0,56)
   lift+=buoyancy/10
   mp+=f*buoyancy/10
   mr+=r*buoyancy/10
   height+=y*.1
   cross+=r*y/10
   end+=f*y/10
   if(f===7)bow+=depth*.5
  }
  this.bow=bow
  const prevAir=this.air
  this.vy+=dt*(lift-9.81-.16*this.vy)
  this.y+=dt*this.vy
  this.air=Math.max(0,this.y-height)
  const splashdown=prevAir>1.4 && this.air<=.9 && this.vy<-3.5?clamp(-this.vy/8,.55,1):0
  this.impact=Math.max(this.impact*exp(-dt*3.4),clamp((lift-16)/11,0,1),clamp((bow-1.02-.06*abs(v))*.54,0,1),splashdown)
  this.vp+=dt*(mp/21-.48*this.vp-.65*this.pitch+.014*v)
  this.pitch=clamp(this.pitch+dt*this.vp,-1.12,1.12)
  this.cool-=dt
  const slope=cross/4.66
  const crossWind=(.52*c-.854*s)*ws
  const swayForce=this.flip?0:((.24+.16*g)*crossWind-.52*slope-.22*this.turn*v)*power
  this.sway+=dt*(swayForce-this.sway*(this.flip?3.2:1.35))
  const underway=clamp(abs(v)/3,0,1)
  if(!this.flip && underway>0){
   const broach=clamp(slope*(end/24.5)*1.4,-.35,.35)
   this.turn+=dt*(broach+.045*crossWind)*underway*power
  }
  // A breaking broadside crest supplies the overturning moment.
  // Require a steep face across the beam, an elevated weather side
  // and a hull already heeling in the direction of the breaking wave.
  let tsunamiHit=false
  if(!this.flip && ev && ev.type && ev.amp>.02){
   const rx=this.x-ev.cx,rz=this.z-ev.cz
   if(ev.type===1){
    const sd=rx*ev.dx+rz*ev.dz,u=-rx*ev.dz+rz*ev.dx
    if(abs(sd)<34 && abs(u)<280){
     const surge=ev.amp*exp(-(sd*sd)/450)*2.8*exp(-(u*u)/78400)
     this.x+=ev.dx*surge*dt;this.z+=ev.dz*surge*dt
     tsunamiHit=ev.amp>.5 && abs(sd)<28
    }
   }else if(ev.type===2){
    const r2=rx*rx+rz*rz
    if(r2<9025){
     const r=Math.sqrt(r2),nx=rx/Math.max(2,r),nz=rz/Math.max(2,r)
     const p=ev.amp*exp(-r2/1024)*smoothstep(2,10,r)
     this.x+=(-nx*3.6-nz*4.4)*p*dt;this.z+=(-nz*3.6+nx*4.4)*p*dt
     this.turn+=.42*p*dt
    }
   }
  }
  const broadside=abs(slope)>.40 && abs(end/24.5)<.26
  if(!this.flip && ((sc>.85 && g>1.44)||tsunamiHit) && this.cool<=0 && broadside &&
     height+2.2*abs(slope)>1.45 && this.roll*Math.sign(slope)>.24){
   this.flip=Math.sign(slope)
   this.flips++
   this.cool=38
  }
  if(this.flip){
   const a=this.roll*this.flip
   const goal=clamp((tau-a)*1.25,.78,2.02)
   this.vr+=(this.flip*goal-this.vr)*dt*3
   if(a>=tau-.48){
    this.roll-=tau*this.flip
    this.flip=0
   }
  }else{
   this.vr+=dt*(mr/4.45-.54*this.vr-1.23*this.roll+.36*this.turn*v+.055*crossWind*g)
  }
  this.roll+=dt*this.vr
 }
}



