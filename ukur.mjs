import {waves,sea,Ship,swell} from './physics.mjs'
// Mean zero-upcrossing interval and trough-to-crest ranges at a fixed point and underway.
for(const speed of [0,5]){
 let prev=0,lo=0,hi=0,last=0,intervals=[],ranges=[]
 for(let i=0;i<=600*60;i++){
  const t=i/60,y=sea(0,-speed*t,t)
  if(prev<0 && y>=0){
   if(last>0){intervals.push(t-last);ranges.push(hi-lo)}
   last=t;hi=lo=0
  }
  hi=Math.max(y,hi);lo=Math.min(y,lo);prev=y
 }
 const mean=a=>a.reduce((x,y)=>x+y,0)/a.length
 console.log({speed,period:mean(intervals),meanHeight:mean(ranges),maxHeight:Math.max(...ranges)})
}
for(const yaw of [0,Math.PI/2]){
 const ship=new Ship(yaw)
 let hits=0,last=-5,peak=0,slope=0,heel=0
 for(let i=0;i<120*300;i++){
  ship.step(1/120)
  if(ship.impact>.31 && ship.t-last>2.8){hits++;last=ship.t}
  peak=Math.max(peak,Math.abs(ship.pitch))
  if(!ship.flip)heel=Math.max(heel,Math.abs(ship.roll))
  if(swell(ship.t)>1.32)slope=Math.max(slope,Math.abs(sea(0,2.2,ship.t)-sea(0,-2.2,ship.t))/4.4)
 }
 console.log({yaw,hits,peak:peak*57.296,slope,heel:heel*57.296,flips:ship.flips})
}
console.table(waves.slice(0,3).map(([x,z,w,a])=>({length:2*Math.PI/Math.hypot(x,z),period:2*Math.PI/w,height:2*a,extreme:2*a*swell(12.5)})))

// Approximate hull clearance at bow, amidships and stern, straight ahead.
for(const power of [.7,1]){
 const b=new Ship()
 b.throttle=power
 let dry=0
 for(let i=0;i<36000;i++){
  b.step(1/120)
  if(b.y-sea(b.x,b.z,b.t)>1.6 && b.bow< -1.6 &&
     b.y-7*Math.sin(b.pitch)-sea(b.x,b.z+7,b.t)>1.6)dry++
 }
 console.log('Gas',power*100,'%, tiga sampel > 1,6 m di atas air',dry/360,'%')
}
