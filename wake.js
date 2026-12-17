import * as T from './vendor/three.module.min.js'
import {clamp,sea} from './physics.mjs'

// Each sample remembers the position, heading and energy AT RELEASE.
// Only the raster window follows the boat, in whole texel increments.
export function wakeField(small){
 const n=small?176:320,span=128,scale=n/span,interval=small ? .16 : .10
 const bytes=new Uint8ClampedArray(n*n*4)
 const texture=new T.DataTexture(new Uint8Array(bytes.buffer),n,n,T.RGBAFormat)
 texture.minFilter=texture.magFilter=T.LinearFilter
 texture.generateMipmaps=false
 const center=new T.Vector2(),contact=new T.Vector3(),point=new T.Vector3()
 const samples=Array.from({length:Math.ceil(12/interval)+2},()=>({time:-99}))
 let head=0,next=0,previous=0,ox=0,oz=0
 // R surface froth, G entrained bubbles, B/A positive and negative pressure.
 function deposit(x,z,radius,foam,bubbles,height){
  const cx=(x-ox)*scale-.5,cz=(z-oz)*scale-.5,r=radius*scale
  const minX=Math.max(0,Math.ceil(cx-r)),maxX=Math.min(n-1,Math.floor(cx+r))
  const minZ=Math.max(0,Math.ceil(cz-r)),maxZ=Math.min(n-1,Math.floor(cz+r))
  const inv=1/(r*r)
  for(let j=minZ;j<=maxZ;j++){
   const y=1-(j-cz)*(j-cz)*inv
   let k=4*(j*n+minX)
   for(let i=minX;i<=maxX;i++,k+=4){
    const w=y-(i-cx)*(i-cx)*inv
    if(w<=0)continue
    const f=w*w
    bytes[k]+=foam*f
    bytes[k+1]+=bubbles*f
    const h=height*f*(3.8*w-2.8)
    if(h>0)bytes[k+2]+=h
    else bytes[k+3]-=h
   }
  }
 }
 function release(b,time){
  const p=samples[head]
  head=(head+1)%samples.length
  p.time=time
  p.s=Math.sin(b.yaw);p.c=Math.cos(b.yaw)
  const v=Math.abs(b.speed),dir=b.speed<0?-1:1
  p.v=v;p.dir=dir
  // Interpolate back to the emission time even on a low frame rate.
  p.x=b.x+(b.t-time)*(p.s*b.speed-p.c*b.sway)
  p.z=b.z+(b.t-time)*(p.c*b.speed+p.s*b.sway)
  p.turn=b.turn
  p.bow=contact.x;p.stern=contact.y;p.slam=contact.z
  p.power=b.throttle
  p.wind=b.windScale
 }
 function spread(p,age,detail){
  const v=p.v,dir=p.dir,run=Math.min(1,v/(dir>0?6.8:4.6))
  const phase=p.time*3.9+age*1.38,swirl=Math.sin(phase)
  const x=p.x+age*.062*p.wind,z=p.z+age*.093*p.wind
  const fade=clamp((12-age)/3,0,1)
  const duration=Math.min(age,interval)
  const travel=duration*Math.max(.42,v)
  const hull=run*(dir>0?p.bow:p.stern)
  const energy=hull+.72*p.slam
  const rise=1-Math.exp(-age*2)
  for(const side of [-1,1]){
   // Water pushed aside at the shoulders. The outer wave outruns its foam.
   const along=dir>0?-5.7:8.1
   const cross=side*(dir>0?2.72:2.55)
   const sx=x+p.s*along+p.c*cross,sz=z+p.c*along-p.s*cross
   if(detail && energy>.015 && age<9){
    const reach=side*(.44+age*(.62+.235*v)+.52*rise)
    const radius=2.05+.21*age
    const h=energy*Math.exp(-age*.29)*Math.min(1,9-age)*travel/radius
    deposit(sx+p.c*reach,sz-p.s*reach,radius,h*21,0,h*208)
    if(!small && age>.55 && age<6){
     const inner=reach-side*(1.7+.22*age)
     const response=Math.min(1,(age-.55)*2,6-age)
     deposit(sx+p.c*inner,sz-p.s*inner,radius*.74,0,0,h*response*68)
    }
   }
   if(energy>.012 && age<7){
    const out=side*(.16+rise*(.58+.78*p.slam)+age*.14+.26*rise*Math.sin(phase+side*2))
    const radius=1.04+age*.36
    const h=energy*(.83+.17*Math.sin(phase*1.6+side))*Math.exp(-age*.44)*Math.min(1,7-age)*travel/radius
    deposit(sx+p.c*out,sz-p.s*out,radius,h*229,h*143,0)
   }
   // Counter-rotating vortices shed from the two trailing corners.
   const tail=dir>0?p.stern:p.bow
   if(run*tail>.01){
    const a=phase*side+side*1.3
    const outer=side*((dir>0?2.56:1.55)+.19*age)+(.18+.52*rise)*Math.sin(a)
    const aft=dir*(8.65+rise*.69*Math.cos(a))
    const radius=1.36+.34*age
    const h=tail*run*fade*travel/radius*Math.exp(-age*.25)*(.86+.14*Math.sin(phase+side))
    deposit(x+p.c*outer+p.s*aft,z-p.s*outer+p.c*aft,radius,h*158,h*178,h*25*swirl)
   }
  }
  // Propeller jet originates at the stern even while reversing.
  const drive=Math.abs(p.power)
  const jet=p.stern*(.85*drive+.26*run)
  if(jet<.012)return
  const push=1-Math.exp(-age*1.27)
  const out=push*(swirl*(.33+.10*age)-p.turn*3.2)
  const aft=9.18+push*p.power*3.25
  const radius=1.62+push*.82+age*(.40+.14*run)
  const flux=travel+duration*(.75+drive*3.6*(1-push))
  const h=jet*fade*flux/radius*(.91+.09*Math.cos(phase*1.88))
  deposit(x+p.s*aft+p.c*out,z+p.c*aft-p.s*out,radius,
   h*211*Math.exp(-age*.26),h*242*Math.exp(-age*.14),h*82*swirl*Math.exp(-age*.7))
 }
 function update(ship,b,g,ws,ev,detail){
  const dt=clamp(b.t-previous,0,.12)
  previous=b.t
  const upright=b.flip?0:clamp((Math.cos(b.roll)-.1)*1.32,0,1)
  function immersion(z){
   point.set(0,0,z).applyMatrix4(ship.matrixWorld)
   const depth=sea(point.x,point.z,b.t,g,ws,ev)-point.y
   return upright*clamp((depth+1.35)/1.06,0,1)*clamp((3.4-depth)/1.4,0,1)
  }
  const bow=immersion(-7.7),stern=immersion(8.65)
  const approach=(b.waterSpeed[8]+b.waterSpeed[9])*.5-b.vy-7*b.vp
  const slam=bow*clamp((approach-.85)*.19+b.impact*.64,0,1)
  contact.set(bow,stern,Math.max(slam,contact.z*Math.exp(-dt*4)*upright))
  if(next<b.t-.25)next=b.t
  while(next<=b.t){
   if(upright>.01&&(Math.abs(b.speed)>.08||Math.abs(b.throttle)>.02||contact.z>.02))release(b,next)
   next+=interval
  }
  center.set(Math.round(b.x*scale)/scale,Math.round(b.z*scale)/scale)
  ox=center.x-span/2;oz=center.y-span/2
  bytes.fill(0)
  for(const p of samples){
   const age=b.t-p.time
   if(age>=0 && age<12)spread(p,age,detail)
  }
  texture.needsUpdate=true
 }
 return {texture,center,span,contact,update}
}
