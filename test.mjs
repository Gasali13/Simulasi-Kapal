import assert from 'node:assert/strict'
import {Ship} from './physics.mjs'
const dt=1/120
function sample(yaw){
 const b=new Ship(yaw)
 let p=0,r=0,n=0,max=0,first=0,inverted=0,done=0,drift=0
 let start
 for(let i=0;i<300/dt;i++){
  b.step(dt)
  if(!b.cool || b.cool<0){
   p+=b.pitch**2;r+=b.roll**2;n++
  }
  if(b.flip&&!first){first=b.t;start=[b.x,b.z]}
  if(Math.abs(b.roll)>Math.PI && !inverted)inverted=b.t
  if(first&&!b.flip&&!done){
   done=b.t
   drift=Math.hypot(start[0]-b.x,start[1]-b.z)
  }
  if(done&&b.t-done>2&&b.t-done<5)max=Math.max(max,Math.abs(b.roll))
 }
 return {pitch:Math.sqrt(p/n)*180/Math.PI,roll:Math.sqrt(r/n)*180/Math.PI,flips:b.flips,first,inverted,done,drift,maxAfter:max*180/Math.PI}
}
const front=sample(0),side=sample(Math.PI/2)
console.table({front,side})
assert(front.pitch>side.pitch*1.5 && side.roll>front.roll*1.5)
assert(side.first>0 && side.inverted>side.first && side.done>side.inverted)
assert(side.drift<1 && side.maxAfter<35)
const b=new Ship()
for(let i=0;i<10/dt;i++)b.step(dt,1)
assert(b.speed>3)
b.throttle=0
b.step(dt)
assert(b.speed>3)
for(let i=0;i<20/dt;i++)b.step(dt,-1)
assert(b.speed<0)
for(let i=0;i<1800/dt;i++){
 b.step(dt,Math.cos(i*.0008),Math.sin(i*.0016))
 assert(Number.isFinite(b.x+b.y+b.z+b.roll+b.pitch+b.yaw))
 assert(Math.abs(b.speed)<12 && Math.abs(b.y)<25 && Math.abs(b.roll)<Math.PI*2)
}
console.log('Stabil selama 1.800 detik dengan gas dan kemudi berubah. Jumlah putaran penuh',b.flips)

// Exercise the browser controller mapping without a physical device.
const {gamepad}=await import('./gamepad.js')
const pad={index:0,connected:true,mapping:'standard',buttons:Array.from({length:17},()=>({pressed:false,value:0})),axes:[0,0,0,0]}
globalThis.window=new EventTarget()
globalThis.document=new EventTarget()
Object.defineProperty(navigator,'getGamepads',{value:()=>pad.connected?[pad]:[]})
let x=0,y=0,channel=-1,cam=0
const ship=new Ship()
const poll=gamepad({ship,change:()=>cam++,select:v=>channel=v,getChannel:()=>channel,
 look:(a,b)=>{x+=a;y+=b},center:()=>x=y=0,notify:()=>{},paused:()=>false})
poll(dt)
pad.axes=[.1,0,-.1,.1]
assert.equal(poll(dt),0)
assert.equal(x+y,0)
pad.axes=[.8,0,-.85,.55]
pad.buttons[7].value=.8
pad.buttons[0].pressed=true
const steer=poll(dt)
assert(steer>0 && steer<1 && x>0 && y<0 && ship.throttle>.75)
poll(dt)
assert.equal(cam,1)
window.dispatchEvent(new Event('blur'))
assert.equal(ship.throttle,0)
window.dispatchEvent(new Event('focus'))
assert.equal(poll(dt),0)
pad.axes.fill(0);pad.buttons[7].value=0
poll(dt)
pad.buttons[6].value=1
pad.buttons[11].pressed=true
poll(dt)
assert.equal(x+y,0)
assert.equal(ship.throttle,-1)
pad.connected=false
poll(dt)
assert.equal(ship.throttle,0)
pad.connected=true;pad.buttons[6].value=0
poll(dt)
for(let j=0;j<4;j++){
 pad.buttons[12+j].pressed=true
 poll(dt); assert.equal(channel,j)
}
console.log('Gamepad virtual lulus')

// Construct the real geometry on the CPU. Canvas drawing calls are stubbed here,
// since real textures and shader compilation are checked separately in Chrome.
const ctx=new Proxy({}, {get:(_,key)=>key==='createImageData'
 ?(w,h)=>({data:new Uint8ClampedArray(w*h*4)}):()=>ctx})
document.createElement=()=>({getContext:()=>ctx})
const T=await import('./vendor/three.module.min.js')
const {boat}=await import('./boat.js')
const model=boat(new T.Scene(),Array.from({length:4},()=>new T.WebGLRenderTarget(32,32)),{extensions:{has:()=>false}})
assert.equal(model.targets.length,4)
model.root.traverse(node=>{
 if(!node.isMesh)return
 const {position,uv}=node.geometry.attributes
 if(uv)assert.equal(position.count,uv.count)
 assert(position.array.every(Number.isFinite))
})
console.log('Geometri kapal dan 4 monitor lulus')

// A helm change must not rotate the already detached track. Use flat water
// to isolate the wake, then cut thrust and check that only old foam remains.
const {wakeField}=await import('./wake.js')
for(const mobile of [false,true]){
 const b=new Ship(),root=new T.Group(),field=wakeField(mobile)
 Object.assign(b,{y:0,speed:6,throttle:1,windScale:0})
 const pixels=field.texture.image.data
 const step=()=>{
  b.t+=.05
  root.position.set(b.x,b.y,b.z)
  root.rotation.set(b.pitch,b.yaw,b.roll,'YXZ')
  root.updateMatrixWorld()
  field.update(root,b,1,0,null,true)
 }
 for(let i=0;i<120;i++){b.z-=.3;step()}
 const energy=()=>pixels.reduce((s,x,i)=>s+(i%4<2?x:0),0)
 const before=energy()
 assert.ok(before>0 && pixels.some((x,i)=>i%4>=2&&x))
 const saved=pixels.slice()
 b.yaw=Math.PI/2
 field.update(root,b,1,0,null,true)
 assert.deepEqual(pixels,saved)
 b.speed=b.throttle=0
 for(let i=0;i<75;i++)step()
 assert.ok(energy()>0 && energy()<before)
 for(let i=0;i<170;i++)step()
 assert.ok(!pixels.some(Boolean))
 b.flip=1;b.roll=Math.PI;b.throttle=1
 for(let i=0;i<20;i++)step()
 assert.ok(!pixels.some(Boolean))
 b.flip=0;b.roll=0;b.yaw=0;b.speed=-3;b.throttle=-1
 for(let i=0;i<80;i++){b.z+=.15;step()}
 assert.ok(energy()>0)
}
console.log('Jejak buih di komputer dan HP lulus saat berputar, berhenti, terbalik dan mundur')

