import * as T from './vendor/three.module.min.js'
import {Ship,clamp,mix,swell,sea} from './physics.mjs'
import {gamepad} from './gamepad.js'
import {world,windshield,cctvLens,underwaterLens} from './world.js'
import {boat} from './boat.js'
import {audio,boom,engineSound,eventAlert,pauseAudio,resumeAudio} from './sound.js'

const $=s=>document.querySelector(s)
const small=matchMedia('(pointer:coarse)').matches||innerWidth<760
const canvas=$('#game'),dialog=$('dialog')
const gfx={wakeDeform:true,waterShadow:true,deckWater:true,showFps:true,autoEvent:true,preset:'sedang'}
try{
 const saved=JSON.parse(localStorage.getItem('arunika_gfx')||'null')
 if(saved&&typeof saved==='object'){
  if(typeof saved.wakeDeform==='boolean')gfx.wakeDeform=saved.wakeDeform
   if(typeof saved.waterShadow==='boolean')gfx.waterShadow=saved.waterShadow
   if(typeof saved.deckWater==='boolean')gfx.deckWater=saved.deckWater
   if(typeof saved.showFps==='boolean')gfx.showFps=saved.showFps
  if(typeof saved.autoEvent==='boolean')gfx.autoEvent=saved.autoEvent
  if(saved.preset==='ringan'||saved.preset==='sedang'||saved.preset==='tinggi')gfx.preset=saved.preset
 }
}catch{}
const renderer=new T.WebGLRenderer({canvas,antialias:!small,powerPreference:'high-performance'})
// All scene lighting, including the ocean and sky, is in linear sRGB.
renderer.outputColorSpace=T.SRGBColorSpace
renderer.toneMapping=T.AgXToneMapping
renderer.toneMappingExposure=1
renderer.shadowMap.enabled=gfx.waterShadow
renderer.shadowMap.type=T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate=false
const scene=new T.Scene(),cam=new T.PerspectiveCamera(64,1,.055,1300)
const uwFog=new T.FogExp2(0x042b4f,0)
scene.fog=uwFog
const b=new Ship()
const sun=new T.DirectionalLight(0xb8d7ff,.54),ambient=new T.HemisphereLight(0xb8d4ff,0x40587d,.53)
sun.position.set(-40,52,-78)
scene.add(ambient,sun,sun.target)
sun.castShadow=gfx.waterShadow
const shadowRes=small?768:1024
sun.shadow.mapSize.set(shadowRes,shadowRes)
sun.shadow.camera.left=-46;sun.shadow.camera.right=46
sun.shadow.camera.top=46;sun.shadow.camera.bottom=-46
sun.shadow.camera.near=6;sun.shadow.camera.far=175
sun.shadow.camera.updateProjectionMatrix()
sun.shadow.bias=-.0005
sun.shadow.normalBias=.045
sun.shadow.radius=2
const weather=world(scene,small,sun)
// Keep highlights until the final pass on the bridge monitor.
const feedType=renderer.extensions.has('EXT_color_buffer_float')?T.HalfFloatType:T.UnsignedByteType
const feeds=Array.from({length:4},()=>new T.WebGLRenderTarget(small?144:256,small?90:160,{type:feedType,colorSpace:T.LinearSRGBColorSpace}))
const ship=boat(scene,feeds,renderer,small)
const glass=windshield(ship.root,small)
const cctvOverlay=cctvLens(small)
const underwaterOverlay=underwaterLens(small)
const cctvState=Array.from({length:4},(_,i)=>({
 wet:0,splash:0,burstAge:10,burstSeed:new T.Vector3(0,.15,i*13.7+1),tilt:0,nextSpray:.65+i*.85
}))
function splashCctv(i,str){
 const s=cctvState[i],v=clamp(str,0,1)
 if(v<.12)return
 s.wet=Math.max(s.wet,Math.min(1,v*.92))
 if(v>s.splash*.75||s.burstAge>1.25){
  s.splash=Math.max(s.splash,v)
  s.burstAge=0
  s.burstSeed.set((Math.random()-.5)*.95,(Math.random()-.5)*.42+.14,Math.random()*50+i*17.3)
 }
}
const deck=new T.PointLight(0xffc48c,13,8,1.5)
deck.position.set(0,4.62,3.85)
const cabin=new T.PointLight(0xffbf83,.68,3.8)
cabin.position.set(-.25,4.25,-.08)
const bowLight=new T.PointLight(0xffcf84,3.8,7.5,1.6)
bowLight.position.set(0,3.92,-9.65)
ship.root.add(deck,cabin,bowLight)
const security=[
 [0,4.71,-3.37,0],[0,4.69,3.54,Math.PI],[-2.46,4.37,-.6,Math.PI/2],[2.46,4.37,-.6,-Math.PI/2]
].map(([x,y,z,a])=>{
 const c=new T.PerspectiveCamera(84,1.6,.09,1200)
 c.position.set(x,y,z);c.rotation.set(-.29,a,0,'YXZ')
 ship.root.add(c);return c
})
let view=0,channel=-1,look=0,tilt=0,tx=0,ty=0,baseFov=65,extZoom=1,zoomTarget=1,cabinZoom=1,cabinZoomTarget=1,cctvZoom=1,cctvZoomTarget=1,submerge=0,camDepth=0,surfWet=0,wasUnder=false,sound=false,started=false,quality=1
const compass=$('#heading').getContext('2d')
const qualBudgets={ringan:[480000,850000],sedang:[680000,1440000],tinggi:[820000,2073600]}
const qualDescs={ringan:'Prioritas FPS tinggi · hemat GPU',sedang:'Seimbang · tajam & lancar',tinggi:'Detail penuh · resolusi maks'}
function resize(){
 const aspect=innerWidth/innerHeight
 const [smPx,lgPx]=qualBudgets[gfx.preset]||qualBudgets.sedang
 renderer.setPixelRatio(Math.min(devicePixelRatio,Math.sqrt((small?smPx:lgPx)/(innerWidth*innerHeight)))*quality)
 renderer.setSize(innerWidth,innerHeight,false)
 baseFov=clamp(71-aspect*4,56,77)
 cam.aspect=aspect;cam.fov=baseFov*(view||channel>=0?1:cabinZoom)
 cam.updateProjectionMatrix()
}
addEventListener('resize',resize);resize()
const modes=['Depan','Belakang','Kiri','Kanan']
function select(i){
 channel=i;wasUnder=false;cctvZoomTarget=1;$('#views').hidden=i<0
 $('#mode span').textContent=i<0?(view?'Kamera luar':'Ruang kemudi'):'CCTV · '+modes[i]
 $('#cctv').classList.toggle('active',i>=0)
 document.querySelectorAll('#views button').forEach((el,j)=>el.classList.toggle('active',i===j))
}
function change(){
 view=1-view;select(-1);tx=ty=0;zoomTarget=1;cabinZoomTarget=1
}
function applyZoom(delta){
 if(channel>=0)cctvZoomTarget=clamp(cctvZoomTarget+delta,.42,1.15)
 else if(view)zoomTarget=clamp(zoomTarget+delta,.52,1.80)
 else cabinZoomTarget=clamp(cabinZoomTarget+delta,.42,1.18)
}
function enable(on){
 started=true;sound=on;audio(on)
 $('#sound').classList.toggle('active',on)
}
function help(){
 if(!dialog.open)toggleMenu(false)
 dialog.open?dialog.close():dialog.showModal()
 pauseAudio(dialog.open||document.hidden)
}
dialog.addEventListener('close',()=>pauseAudio(document.hidden))
document.addEventListener('visibilitychange',()=>pauseAudio(dialog.open||document.hidden))
function toggleMenu(open){
 const menu=$('#navMenu')
 const next=open===undefined?menu.hidden:!!open
 menu.hidden=!next
 const btn=$('#menuBtn')
 btn.classList.toggle('active',next)
 btn.setAttribute('aria-expanded',String(next))
 if(next && !$('#env').hidden)toggleEnv(false)
}
function toggleEnv(open){
 const panel=$('#env')
 const next=open===undefined?panel.hidden:open
 panel.hidden=!next
 $('#envBtn').classList.toggle('active',next)
 if(next)toggleMenu(false)
}
let uiHidden=false
function setCleanUI(hidden){
 uiHidden=!!hidden
 document.body.classList.toggle('clean',uiHidden)
 if(uiHidden){toggleMenu(false);toggleEnv(false)}
 else{hud();syncEventUI()}
}
$('#menuBtn').onclick=()=>toggleMenu()
$('#envClose').onclick=()=>toggleEnv(false)
$('#help').onclick=$('#close').onclick=$('#resume').onclick=help
$('#envBtn').onclick=()=>toggleEnv()
$('#sound').onclick=()=>{enable(!sound);toggleMenu(false)}
$('#camera').onclick=()=>{change();toggleMenu(false)}
$('#hideUi').onclick=()=>setCleanUI(true)
$('#showUi').onclick=()=>setCleanUI(false)
$('#cctv').onclick=()=>{select(channel<0?0:-1);toggleMenu(false)}
document.querySelectorAll('#views button').forEach((el,i)=>el.onclick=()=>select(i===4?-1:i))
$('#full').onclick=async()=>{
 toggleMenu(false)
 try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{}
}
if(!document.fullscreenEnabled)$('#full').hidden=true
const keys=new Set()
let steering=0,drag
addEventListener('keydown',e=>{
 if(dialog.open||e.repeat)return
 if(e.code==='Space')e.preventDefault()
 if(!started && e.code!=='KeyM')enable(true)
 else if(sound)resumeAudio()
 keys.add(e.code)
 if(e.code==='KeyC')change()
 if(e.code==='KeyM')enable(!sound)
 if(e.code==='KeyV')$('#cctv').click()
 if(e.code==='KeyH'){if(uiHidden)setCleanUI(false);help()}
 if(e.code==='KeyT'){if(uiHidden)setCleanUI(false);toggleEnv()}
 if(e.code==='KeyU')setCleanUI(!uiHidden)
 if(e.code==='Escape'){if(uiHidden)setCleanUI(false);else if(!$('#navMenu').hidden)toggleMenu(false);else if(!$('#env').hidden)toggleEnv(false);else select(-1)}
 if(e.code==='Space')b.throttle=0
 if(/^Digit[1-4]$/.test(e.code))select(Number(e.code.at(-1))-1)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();steering=0;drag=null})
function dismissMenu(e){
 if(!$('#navMenu').hidden && !e.target?.closest?.('nav'))toggleMenu(false)
}
addEventListener('pointerdown',dismissMenu,true)
function unlock(e){
 if(e?.target?.closest?.('#env,#navMenu'))return
 if(!started && !e?.target?.closest?.('button'))enable(true)
 else if(sound)resumeAudio()
}
addEventListener('pointerdown',unlock)
addEventListener('click',unlock)
addEventListener('touchend',unlock)
function handle(el,fn,finish){
 el.onpointerdown=e=>{el.setPointerCapture(e.pointerId);fn(e,true)}
 el.onpointermove=e=>{if(el.hasPointerCapture(e.pointerId))fn(e,false)}
 el.onlostpointercapture=e=>finish?.(e)
}
handle($('#steer'),e=>{steering=clamp((e.clientX-$('#steer').getBoundingClientRect().left-74)/49,-1,1)},()=>steering=0)
handle($('#lever'),e=>{
 const rect=$('#lever').getBoundingClientRect()
 let a=clamp((rect.top+rect.height*.5-e.clientY)/(rect.height*.5-20),-1,1)
 b.throttle=Math.abs(a)<.08?0:a
})
let lastTap=-1
handle(canvas,(e,start)=>{
 if(start)drag={x:e.clientX,y:e.clientY,tx,ty,id:e.pointerId}
 if(!drag||e.pointerId!==drag.id)return
 tx=drag.tx+(e.clientX-drag.x)*3.65/innerWidth
 ty=clamp(drag.ty+(e.clientY-drag.y)*2.4/innerHeight,-1.25,1.0)
},e=>{
 if(!drag)return
 if(Math.hypot(drag.x-e.clientX,drag.y-e.clientY)<7){
  if(channel<0 && !view){
   const ray=new T.Raycaster()
   ray.setFromCamera({x:2*drag.x/innerWidth-1,y:1-2*drag.y/innerHeight},cam)
   let hit=ray.intersectObjects(ship.targets)[0]
   if(hit)select(hit.object.userData.index)
  }
  if(b.t-lastTap<.35){tx=ty=0;zoomTarget=1;cabinZoomTarget=1;cctvZoomTarget=1}
  lastTap=b.t
 }
 drag=null
})
canvas.addEventListener('wheel',e=>{
 if(!dialog.open){
  e.preventDefault()
  applyZoom(Math.sign(e.deltaY)*.1)
 }
},{passive:false})
function hud(){
 const hd=(-b.yaw*180/Math.PI%360+360)%360
 const c=compass
 c.clearRect(0,0,780,110)
 c.textAlign='center'
 for(let j=Math.floor(hd/5)-15;j<=hd/5+15;j++){
  let x=390+(j*5-hd)*5
  c.globalAlpha=clamp((390-Math.abs(x-390))/105,0,1)
  c.fillStyle='#edf7ff'
  c.fillRect(x,16,2,j%3?10:19)
  if(!(j%3)&&Math.abs(x-390)>62){
   c.font='bold 23px Arial'
   c.fillText(['U','TL','T','TG','S','BD','B','BL'][(j/9+8)%8]??(j*5+360)%360,x,67)
  }
 }
 c.globalAlpha=1;c.fillStyle='#ff9d46'
 c.beginPath();c.moveTo(379,1);c.lineTo(401,1);c.lineTo(390,19);c.fill()
 c.font='bold 32px Arial';c.fillStyle='#fff'
 c.fillText(String(Math.round(hd)%360).padStart(3,'0')+'°',390,72)
 $('#kn').textContent=(Math.abs(b.speed)<.05?0:b.speed*1.944).toFixed(1)
 $('#power').textContent=Math.round(b.throttle*100)+'%'
 $('em').style.left=Math.min(50,50+b.throttle*50)+'%'
 $('em').style.width=Math.abs(b.throttle)*50+'%'
 $('#steer i').style.transform='translateX('+steering*48+'px)'
 $('#lever i').style.transform='translateY('+(-b.throttle*(Math.min(innerHeight*.42,180)*.5-20))+'px)'
}
const presets={
 cerah:{label:'CERAH',desc:'Langit cerah · ombak tenang',waveScale:.26,windScale:.24,rain:0,wetness:0,cloudCover:.38,cloudDark:.04,fog:.18,foam:.04,lightning:0},
 mendung:{label:'MENDUNG',desc:'Berawan tebal · alun sedang',waveScale:.48,windScale:.50,rain:0,wetness:0,cloudCover:.80,cloudDark:.50,fog:.48,foam:.36,lightning:0},
 hujan:{label:'HUJAN',desc:'Hujan deras · ombak tinggi',waveScale:.74,windScale:.76,rain:.82,wetness:.88,cloudCover:.95,cloudDark:.85,fog:.78,foam:.78,lightning:0},
 badai:{label:'BADAI',desc:'Badai · gelombang besar',waveScale:1,windScale:1,rain:1,wetness:1,cloudCover:1,cloudDark:1,fog:1,foam:1,lightning:1}
}
// Each new voyage starts at dawn. Manual overrides apply only to this session.
let weatherKey='badai',hour=6,autoTime=true,autoWeather=true,lastClock=''
const weatherCycle=['badai','hujan','mendung','cerah','mendung','hujan']
const weatherInterval=60
let weatherIndex=0,weatherElapsed=0
const cur={...presets.badai}
const sunDir=new T.Vector3(),moonDir=new T.Vector3()
const cSkyNight=new T.Color(.0028,.0062,.015),cSkyTw=new T.Color(.022,.052,.155),cSkyDay=new T.Color(.018,.125,.48)
const cSkyStormN=new T.Color(.0025,.0045,.008),cSkyStormD=new T.Color(.022,.038,.062)
const cHorNight=new T.Color(.011,.021,.038),cHorTw=new T.Color(.58,.27,.14),cHorDay=new T.Color(.26,.58,.96)
const cHorStormN=new T.Color(.010,.016,.024),cHorStormDawn=new T.Color(.055,.082,.114),cHorStormDay=new T.Color(.16,.22,.28)
const cSunTw=new T.Color(1.68,.62,.20),cSunDay=new T.Color(1.38,1.24,1.02),cSunStorm=new T.Color(.182,.123,.081)
const cWDeepN=new T.Color(.002,.004,.006),cWDeepC=new T.Color(.006,.027,.047),cWDeepS=new T.Color(.0028,.006,.010)
const cWLitN=new T.Color(.009,.017,.022),cWLitC=new T.Color(.012,.086,.121),cWLitS=new T.Color(.012,.035,.042)
const cLightDay=new T.Color(0xfff3e1),cLightTw=new T.Color(0xffb478),cLightStorm=new T.Color(0xd3deec),cLightMoon=new T.Color(0x96b0ca)
const cHemiSkyC=new T.Color(0xb4d4f1),cHemiSkyS=new T.Color(0xcedbed),cHemiSkyN=new T.Color(0x586e89)
const cHemiGndC=new T.Color(0x7498a7),cHemiGndS=new T.Color(0x84939e),cHemiGndN=new T.Color(0x324250)
const atm={
 sunDir,moonDir,skyTop:new T.Color(),horizon:new T.Color(),sunCol:new T.Color(),
 waterDeep:new T.Color(),waterLit:new T.Color(),sunLightCol:new T.Color(),
 hemiSky:new T.Color(),hemiGround:new T.Color(),
 sunIntensity:.54,hemiIntensity:.53,envIntensity:.42,lamp:1,day:.45,night:0,
 waveScale:1,windScale:1,rain:1,wetness:1,cloudCover:1,cloudDark:1,fog:1,foam:1,
 label:'BADAI',wiper:1
}
function formatHour(h){
 const total=Math.round(((h%24)+24)%24*60)%1440
 return String(Math.floor(total/60)).padStart(2,'0')+'.'+String(total%60).padStart(2,'0')
}
function updateClockUI(){
 const s=formatHour(hour)
 if(s===lastClock)return
 lastClock=s
 atm.clock=s
 $('#clock').innerHTML=s+' <small>WITA</small>'
 $('#timeLabel').textContent=s+' WITA'
 $('#timeRange').value=hour.toFixed(2)
 document.querySelectorAll('[data-hour]').forEach(btn=>btn.classList.toggle('active',Math.abs(Number(btn.dataset.hour)-hour)<.15))
}
function setToggle(id,on){
 const btn=$(id)
 btn.classList.toggle('active',on)
 btn.setAttribute('aria-pressed',String(on))
 const badge=btn.querySelector('b')
 if(badge)badge.textContent=on?'ON':'OFF'
}
function syncWeather(){
 setToggle('#autoWeather',autoWeather)
 atm.autoWeather=autoWeather
 atm.label=presets[weatherKey].label
 $('#weatherDesc').textContent=presets[weatherKey].desc
 document.querySelectorAll('[data-weather]').forEach(btn=>btn.classList.toggle('active',btn.dataset.weather===weatherKey))
}
document.querySelectorAll('[data-weather]').forEach(btn=>btn.onclick=()=>{
 autoWeather=false
 weatherKey=btn.dataset.weather
 weatherIndex=weatherCycle.indexOf(weatherKey)
 weatherElapsed=0
 syncWeather()
})
$('#autoWeather').onclick=()=>{
 autoWeather=!autoWeather
 syncWeather()
}
function setHour(value){
 hour=Number(value)
 autoTime=false
 setToggle('#autoTime',autoTime)
 updateClockUI()
}
document.querySelectorAll('[data-hour]').forEach(btn=>btn.onclick=()=>setHour(btn.dataset.hour))
$('#timeRange').oninput=e=>setHour(e.target.value)
$('#autoTime').onclick=()=>{
 autoTime=!autoTime
 setToggle('#autoTime',autoTime)
}
function advanceEnvironment(dt){
 if(autoTime){hour=(hour+dt/30)%24;updateClockUI()}
 if(autoWeather){
  weatherElapsed+=dt
  if(weatherElapsed>=weatherInterval){
   weatherElapsed-=weatherInterval
   weatherIndex=(weatherIndex+1)%weatherCycle.length
   weatherKey=weatherCycle[weatherIndex]
   syncWeather()
  }
 }
 // Keep the original fast response for manual choices. Automatic changes
 // approach the next preset over about 15 seconds, including the sea state.
 const tgt=presets[weatherKey],k=1-Math.exp(-dt*(autoWeather ? .2 : 1.4))
 for(const key of ['waveScale','windScale','rain','wetness','cloudCover','cloudDark','fog','foam','lightning']){
  cur[key]+=(tgt[key]-cur[key])*k
 }
 b.seaScale=cur.waveScale;b.windScale=cur.windScale
}
function syncGfx(){
 sun.castShadow=gfx.waterShadow
 renderer.shadowMap.enabled=gfx.waterShadow
 renderer.shadowMap.needsUpdate=gfx.waterShadow
  setToggle('#togWake',gfx.wakeDeform)
  setToggle('#togShadow',gfx.waterShadow)
  setToggle('#togDeckWater',gfx.deckWater)
  setToggle('#togFps',gfx.showFps)
  $('#fps').hidden=!gfx.showFps
  setToggle('#autoEvent',gfx.autoEvent)
  document.querySelectorAll('[data-qual]').forEach(el=>el.classList.toggle('active',el.dataset.qual===gfx.preset))
  const qd=$('#qualDesc')
  if(qd)qd.textContent=qualDescs[gfx.preset]||qualDescs.sedang
  $('#gfxDesc').textContent=gfx.wakeDeform&&gfx.waterShadow&&gfx.deckWater?'Deformasi, air & bayangan aktif':gfx.deckWater?'Air dek aktif':gfx.wakeDeform&&gfx.waterShadow?'Deformasi & bayangan aktif':gfx.wakeDeform?'Hanya deformasi buih':gfx.waterShadow?'Hanya bayangan air':'Mode ringan (efek mati)'
  resize()
 try{localStorage.setItem('arunika_gfx',JSON.stringify(gfx))}catch{}
}
const seaEvent={type:0,amp:0,cx:0,cz:0,dx:0,dz:1,vx:0,vz:0,radius:24,height:12.5,age:0,dur:34,dist:999,label:'',hint:'',next:45}
const evKeys=['none','tsunami','whirlpool']
const smooth01=u=>{const x=clamp(u,0,1);return x*x*(3-2*x)}
let lastTsunamiBoom=-10,lastAlertKey=''
function syncEventUI(){
 const curKey=evKeys[seaEvent.type]||'none'
 document.querySelectorAll('[data-event]').forEach(el=>el.classList.toggle('active',el.dataset.event===curKey && curKey!=='none'))
 const active=seaEvent.type>0 && seaEvent.amp>.01
 const dm=Math.round(seaEvent.dist)
 const key=active?`${seaEvent.type}:${dm}:${gfx.autoEvent}`:`0:${gfx.autoEvent}`
 if(key===lastAlertKey)return
 lastAlertKey=key
 $('#alert').hidden=!active
 if(active){
  $('#alertTitle').textContent=seaEvent.label+' · '+dm+' M'
  $('#alertDetail').textContent=seaEvent.hint
  $('#eventDesc').textContent=seaEvent.label+' ('+dm+' m)'
 }else{
  $('#eventDesc').textContent=gfx.autoEvent?'Siap · kejadian acak aktif':'Siap · pilih pemicu manual'
 }
}
function triggerEvent(kind){
 if(kind==='none'){
  if(seaEvent.type>0 && seaEvent.age<seaEvent.dur-2.4)seaEvent.age=seaEvent.dur-2.4
  syncEventUI()
  return
 }
 const fwdX=-Math.sin(b.yaw),fwdZ=-Math.cos(b.yaw)
 const rightX=Math.cos(b.yaw),rightZ=-Math.sin(b.yaw)
 seaEvent.age=0;seaEvent.amp=.08
 if(kind==='tsunami'){
  const ang=b.yaw+(Math.random()-.5)*.28
  seaEvent.type=1
  seaEvent.dx=Math.sin(ang);seaEvent.dz=Math.cos(ang)
  seaEvent.cx=b.x-seaEvent.dx*220;seaEvent.cz=b.z-seaEvent.dz*220
  seaEvent.vx=seaEvent.dx*15;seaEvent.vz=seaEvent.dz*15
  seaEvent.height=18;seaEvent.dur=35
  seaEvent.label='GELOMBANG TSUNAMI';seaEvent.hint='Hadapkan haluan ke ombak!'
  eventAlert(1)
 }else if(kind==='whirlpool'){
  const lat=(Math.random()-.5)*26
  seaEvent.type=2
  seaEvent.cx=b.x+fwdX*82+rightX*lat;seaEvent.cz=b.z+fwdZ*82+rightZ*lat
  seaEvent.dx=0;seaEvent.dz=1
  seaEvent.vx=rightX*.5;seaEvent.vz=rightZ*.5
  seaEvent.height=5.2;seaEvent.dur=36
  seaEvent.label='PUSARAN AIR LAUT';seaEvent.hint='Tambah gas untuk keluar!'
  eventAlert(2)
 }
 seaEvent.dist=Math.hypot(seaEvent.cx-b.x,seaEvent.cz-b.z)
 syncEventUI()
}
function updateEvent(dt){
 if(seaEvent.type===0){
  if(gfx.autoEvent){
   seaEvent.next-=dt
   if(seaEvent.next<=0){
    const pool=['tsunami','tsunami','whirlpool']
    triggerEvent(pool[Math.floor(Math.random()*pool.length)])
    seaEvent.next=50+Math.random()*30
   }
  }
  atm.eventRoar=0;atm.eventType=0
  return
 }
 seaEvent.age+=dt
 seaEvent.cx+=seaEvent.vx*dt
 seaEvent.cz+=seaEvent.vz*dt
 seaEvent.amp=smooth01((seaEvent.age+.18)/2.2)*smooth01((seaEvent.dur-seaEvent.age)/3.0)
 seaEvent.dist=Math.hypot(seaEvent.cx-b.x,seaEvent.cz-b.z)
 if(seaEvent.type===1){
  const sd=(b.x-seaEvent.cx)*seaEvent.dx+(b.z-seaEvent.cz)*seaEvent.dz
  if(Math.abs(sd)<16 && seaEvent.amp>.45 && b.t-lastTsunamiBoom>6){
   lastTsunamiBoom=b.t;boom(false);wet=Math.max(wet,1)
  }
 }
 atm.eventType=seaEvent.type
 atm.eventRoar=seaEvent.amp*clamp(1-seaEvent.dist/195,0,1)
 if(seaEvent.age>=seaEvent.dur){
  seaEvent.type=0;seaEvent.amp=0;seaEvent.dist=999
  seaEvent.next=50+Math.random()*30
  atm.eventRoar=0;atm.eventType=0
 }
}
$('#togWake').onclick=()=>{gfx.wakeDeform=!gfx.wakeDeform;syncGfx()}
$('#togShadow').onclick=()=>{gfx.waterShadow=!gfx.waterShadow;syncGfx()}
$('#togDeckWater').onclick=()=>{gfx.deckWater=!gfx.deckWater;syncGfx()}
$('#togFps').onclick=()=>{gfx.showFps=!gfx.showFps;syncGfx()}
$('#autoEvent').onclick=()=>{gfx.autoEvent=!gfx.autoEvent;syncGfx();syncEventUI()}
document.querySelectorAll('[data-qual]').forEach(btn=>btn.onclick=()=>{gfx.preset=btn.dataset.qual;quality=1;syncGfx()})
document.querySelectorAll('[data-event]').forEach(btn=>btn.onclick=()=>triggerEvent(btn.dataset.event))
syncGfx()
syncEventUI()
syncWeather()
setToggle('#autoTime',autoTime)
updateClockUI()
function computeAtmosphere(){
 const th=(hour-6)/24*Math.PI*2
 sunDir.set(-.32-.42*Math.sin(th*.5),Math.sin(th)*.94+.04,-Math.cos(th)*.92).normalize()
 moonDir.set(-sunDir.x*.55+.28,Math.max(.18,-sunDir.y*.85+.22),-sunDir.z*.82).normalize()
 const day=clamp((sunDir.y+.14)/.40,0,1),night=1-day,tw=Math.exp(-(((sunDir.y-.04)/.17)**2)),cd=cur.cloudDark
 const stormD=clamp(day/.45,0,1)
 atm.skyTop.copy(cSkyNight).lerp(cSkyDay,day).lerp(cSkyTw,tw*.75).lerp(cSkyStormN.clone().lerp(cSkyStormD,stormD),cd)
 atm.horizon.copy(cHorNight).lerp(cHorDay,day).lerp(cHorTw,tw*.85).lerp(
  day<.45?cHorStormN.clone().lerp(cHorStormDawn,stormD):cHorStormDawn.clone().lerp(cHorStormDay,(day-.45)/.55),cd
 )
 atm.sunCol.copy(cSunDay).lerp(cSunTw,tw).lerp(cSunStorm,cd*(.55+.45*tw))
 const waterDay=mix(day,stormD,cd)
 atm.waterDeep.copy(cWDeepC).lerp(cWDeepS,cd).lerp(cWDeepN,1-waterDay)
 atm.waterLit.copy(cWLitC).lerp(cWLitS,cd).lerp(cWLitN,1-waterDay)
 atm.sunLightCol.copy(cLightMoon).lerp(cLightDay.clone().lerp(cLightTw,tw*.72),day).lerp(cLightStorm,cd*stormD)
 atm.hemiSky.copy(cHemiSkyN).lerp(cHemiSkyC,day).lerp(cHemiSkyS,cd*day)
 atm.hemiGround.copy(cHemiGndN).lerp(cHemiGndC,day).lerp(cHemiGndS,cd*day)
 atm.sunIntensity=mix(.26,mix(2.65,.46,cd),day)*(1-.15*tw*cd)
 atm.hemiIntensity=mix(.45,mix(1.5,.93,cd),day)
 atm.envIntensity=mix(.14,mix(1.05,.50,cd),day)
 atm.lamp=clamp(1.05-day*(1-cd*.68)*.90,.12,1.15)
 atm.day=day;atm.night=night
 atm.waveScale=cur.waveScale;atm.windScale=cur.windScale;atm.rain=cur.rain
 atm.wetness=cur.wetness;atm.cloudCover=cur.cloudCover;atm.cloudDark=cd
 atm.fog=cur.fog;atm.foam=cur.foam;atm.wiper=cur.rain>.05||wet>.18?1:0
}
const head=new T.Quaternion(),eye=new T.Vector3(),euler=new T.Euler(),target=new T.Vector3(),shadowDir=new T.Vector3()
let aftY=9,flash=0,light=0,strike=3.5,strikeDist=.3,thunder=0,lastHit=-5,wet=0
function motion(dt){
 const t=b.t
 computeAtmosphere()
 const g=mix(1,swell(t),cur.waveScale)
 ship.root.position.set(b.x,b.y,b.z)
 ship.root.rotation.set(b.pitch,b.yaw,b.roll,'YXZ')
 ship.root.updateMatrixWorld(true)
 if(cur.lightning>.4 && t>strike){
  strikeDist=Math.random()
  flash=(.68+(1-strikeDist)*.45)*cur.lightning
  strike=t+5+Math.random()*8
  thunder=t+.06+strikeDist*.95
 }else if(cur.lightning<=.4 && t>strike)strike=t+2
 if(thunder&&t>=thunder){boom(true,strikeDist);thunder=0}
 flash*=Math.exp(-dt*6)
 light=flash*(.65+.35*Math.cos(flash*24))
 shadowDir.copy(sunDir.y>-.05?sunDir:moonDir)
 if(shadowDir.y<.26){shadowDir.y=.26;shadowDir.normalize()}
 sun.target.position.set(b.x,b.y,b.z)
 sun.position.set(b.x+shadowDir.x*48,b.y+shadowDir.y*48,b.z+shadowDir.z*48)
 sun.target.updateMatrixWorld()
 sun.color.copy(atm.sunLightCol)
 sun.intensity=atm.sunIntensity+light*5
 ambient.color.copy(atm.hemiSky);ambient.groundColor.copy(atm.hemiGround)
 ambient.intensity=atm.hemiIntensity+light*3.8
 deck.intensity=13*atm.lamp;bowLight.intensity=3.8*atm.lamp;cabin.intensity=.68*atm.lamp
 updateEvent(dt)
 look+=(tx-look)*(1-Math.exp(-12*dt))
 tilt+=(ty-tilt)*(1-Math.exp(-12*dt))
 head.slerp(ship.root.quaternion,1-Math.exp(-14*dt))
 cabinZoom+=(cabinZoomTarget-cabinZoom)*(1-Math.exp(-dt*8))
 cctvZoom+=(cctvZoomTarget-cctvZoom)*(1-Math.exp(-dt*8))
 const desiredFov=!view&&channel<0?baseFov*cabinZoom:baseFov
 if(Math.abs(cam.fov-desiredFov)>.01){cam.fov=desiredFov;cam.updateProjectionMatrix()}
 if(!view){
  eye.set(0,3.94,.17).applyMatrix4(ship.root.matrixWorld)
  cam.position.copy(eye)
  cam.quaternion.copy(head).multiply(targetQ.setFromEuler(euler.set(-.158+clamp(tilt,-.68,.75)+.015*b.impact,look,0,'YXZ')))
 }else{
  extZoom+=(zoomTarget-extZoom)*(1-Math.exp(-dt*8))
  const az=b.yaw+look+.155,el=clamp(.275+tilt*.82,-.66,1.25)
  const d=clamp(35/cam.aspect,20.8,42)*extZoom
  cam.position.set(b.x+Math.sin(az)*d*Math.cos(el),0,b.z+Math.cos(az)*d*Math.cos(el))
  const diveIntent=clamp((.06-el)/.14,0,1),diveSmooth=diveIntent*diveIntent*(3-2*diveIntent)
  const rawY=b.y+mix(2.4,.2,diveSmooth)+Math.sin(el)*d
  aftY+=(rawY-aftY)*(1-Math.exp(-dt*4.5))
  const camWaveY=sea(cam.position.x,cam.position.z,t,g,cur.waveScale,seaEvent)
  const surfaceLift=Math.max(aftY,camWaveY+1.65)
  cam.position.y=Math.max(b.y-32,mix(surfaceLift,aftY,diveSmooth))
  cam.lookAt(target.set(b.x,b.y*.82+mix(2.1,-1.6,diveSmooth),b.z))
 }
 const isExt=view&&channel<0
 const camWave=isExt?sea(cam.position.x,cam.position.z,t,g,cur.waveScale,seaEvent):-99
 camDepth=isExt?Math.max(0,camWave-cam.position.y):0
 submerge=isExt?clamp((camWave-cam.position.y+.06)/.34,0,1):0
 surfWet=submerge>.35?1:(isExt?surfWet*Math.exp(-dt*.95):0)
 if(isExt&&submerge<.35&&cur.windScale>.55){
  const gale=clamp((cur.windScale-.55)/.45,0,1)
  const gust=.52+.48*Math.sin(t*1.25)*Math.sin(t*.48+1.1)
  const buf=gale*gale*gust*(1-submerge/.35)
  cam.position.x+=(Math.sin(t*9.7)*.032+Math.sin(t*17.3)*.015)*buf
  cam.position.y+=(Math.sin(t*11.1+1.3)*.024+Math.cos(t*19.7)*.012)*buf
  cam.position.z+=(Math.cos(t*8.9+.7)*.030)*buf
 }
 atm.submerge=submerge
 const dayVis=(1-atm.night)*mix(1,.56,cur.cloudDark*.72)
 uwFog.color.setRGB(mix(.002,.012,dayVis),mix(.009,.068,dayVis),mix(.014,.104,dayVis))
 uwFog.density=submerge*(.020+.007*cur.cloudDark+.005*atm.night)
 const isUnder=isExt&&submerge>.45
 if(isUnder!==wasUnder){
  wasUnder=isUnder
  if(channel<0)$('#mode span').textContent=view?(isUnder?'Kamera luar · Bawah laut':'Kamera luar'):'Ruang kemudi'
 }
 const rainBase=cur.rain>.01?Math.min(1,cur.rain*(.70+.30*cur.windScale)):0
 for(let i=0;i<4;i++){
  const s=cctvState[i]
  s.wet=Math.max(s.wet*Math.exp(-dt*(cur.rain>.01?.14:.85)),rainBase)
  s.splash*=Math.exp(-dt*(cur.rain>.01?.36:.85))
  s.burstAge=Math.min(10,s.burstAge+dt)
  if(cur.rain>.25||cur.waveScale>.68){
   s.nextSpray-=dt*(.58+Math.abs(b.speed)*.10+cur.waveScale*.70)
   if(s.nextSpray<=0){
    splashCctv(i,.45+Math.random()*.45)
    s.nextSpray=2.2+Math.random()*3.8
   }
  }
 }
 cctvState[0].tilt=b.roll;cctvState[1].tilt=-b.roll;cctvState[2].tilt=b.pitch;cctvState[3].tilt=-b.pitch
 if(b.impact>.26||(cur.waveScale>.62&&b.bow>.26)){
  splashCctv(0,.48+b.impact*1.45+Math.max(0,b.bow)*.95)
  if(b.impact>.28){splashCctv(2,.36+b.impact*.85);splashCctv(3,.36+b.impact*.85)}
 }
 if(((b.speed<-.6||b.throttle<-.25)&&(cur.waveScale>.62||b.impact>.26))||(cur.waveScale>.62&&b.pitch>.12)){
  if(cctvState[1].burstAge>1.4)splashCctv(1,.46+Math.abs(b.speed)*.10+cur.waveScale*.35)
 }
 if(cur.waveScale>.64){
  if(b.roll>.18&&cctvState[2].burstAge>1.6)splashCctv(2,.46+(b.roll-.15)*1.8)
  if(b.roll<-.18&&cctvState[3].burstAge>1.6)splashCctv(3,.46+(-b.roll-.15)*1.8)
 }
 if(seaEvent.type===1&&seaEvent.amp>.25&&seaEvent.dist<40){
  const evS=clamp(.78+seaEvent.amp*.22,0,1)
  if(cctvState[0].burstAge>1.1)splashCctv(0,evS)
  if(cctvState[2].burstAge>1.25)splashCctv(2,evS*.92)
  if(cctvState[3].burstAge>1.25)splashCctv(3,evS*.92)
  if(seaEvent.dist<22&&cctvState[1].burstAge>1.25)splashCctv(1,evS*.88)
 }else if(seaEvent.type===2&&seaEvent.amp>.3&&seaEvent.dist<28){
  for(let i=0;i<4;i++)if(cctvState[i].burstAge>1.9+i*.25)splashCctv(i,.55+seaEvent.amp*.4)
 }
 ship.update(b,light,atm,seaEvent,cctvState)
  ship.rainOnDeck(t,light,cur.rain,atm,b,gfx.deckWater)
 weather(ship.root,b,g,light,atm,gfx,seaEvent,submerge,camDepth)
 if(b.impact>.31&&t-lastHit>2.8){
  lastHit=t;boom();wet=.96
 }
 wet*=Math.exp(-dt*.95)
 glass(t,wet,!view&&channel<0,cur.rain,light,atm,b)
 engineSound(b,!view&&channel<0,atm)
}
let timeout
const poll=gamepad({ship:b,change,select,getChannel:()=>channel,paused:()=>dialog.open,
 look:(x,y)=>{tx+=x;ty=clamp(ty+y,-1.25,1.0)},zoom:applyZoom,center:()=>{tx=ty=0;zoomTarget=1;cabinZoomTarget=1;cctvZoomTarget=1},

 notify:msg=>{
  const toast=$("#toast")
  toast.textContent=msg;toast.hidden=false;clearTimeout(timeout)
  timeout=setTimeout(()=>toast.hidden=true,2600)
 }
})
const targetQ=new T.Quaternion()
const fpsEl=$('#fps'),fpsVal=$('#fpsVal'),fpsMs=$('#fpsMs')
let hudPower=0,prev=0,acc=0,lastFeed=-1,idx=0,lastHud=-1,frames=0,since=0,fpsFrames=0,fpsSince=0
function frame(now){
 requestAnimationFrame(frame)
 const dt=Math.min(.12,(now-prev)/1000)
 prev=now
 const padSteer=poll(dt)
 if(dialog.open||document.hidden){keys.clear();fpsSince=0;fpsFrames=0;return}
 advanceEnvironment(dt)
 acc+=dt
 while(acc>=1/120){
  b.step(1/120,+keys.has('KeyW')-keys.has('KeyS'),steering||padSteer||(+keys.has('KeyD')-keys.has('KeyA')),seaEvent)
  acc-=1/120
 }
 motion(dt)
 if(gfx.waterShadow)renderer.shadowMap.needsUpdate=true
 if(!uiHidden && (b.t-lastHud>.043 || hudPower!==b.throttle)){hud();syncEventUI();lastHud=b.t;hudPower=b.throttle}
 const feedStep=gfx.preset==='ringan'?(small?.14:.085):gfx.preset==='tinggi'?(small?.076:.036):(small?.10:.055)
 if(!view && channel<0 && b.t-lastFeed>feedStep/quality){
  lastFeed=b.t
  ship.targets.forEach(m=>m.visible=false)
  renderer.setRenderTarget(feeds[idx])
  renderer.render(scene,security[idx])
  renderer.setRenderTarget(null)
  ship.targets.forEach(m=>m.visible=true)
  idx=(idx+1)%4
 }
 if(channel>=0){
  const c=security[channel]
  c.fov=84*cctvZoom;c.aspect=cam.aspect;c.updateProjectionMatrix()
  renderer.render(scene,c)
  cctvOverlay(renderer,channel,cctvState[channel],cur.rain,b.t,light,atm,cam.aspect)
  c.fov=84;c.aspect=1.6;c.updateProjectionMatrix()
 }else{
  renderer.render(scene,cam)
  if(view)underwaterOverlay(renderer,cam,submerge,camDepth,surfWet,b.t,light,atm,ship.root)
 }
 if(now-since>3500){
  if(since&&frames*1000/(now-since)<29&&quality>.61){quality*=.8;resize()}
  since=now;frames=0
 }
 frames++
 if(!fpsSince){fpsSince=now;fpsFrames=0}
 else{
  fpsFrames++
  const dtFps=now-fpsSince
  if(dtFps>=400){
   if(gfx.showFps && !uiHidden){
    const fps=Math.round(fpsFrames*1000/dtFps)
    fpsVal.textContent=String(fps)
    fpsMs.textContent=(dtFps/Math.max(1,fpsFrames)).toFixed(1)+' ms'
    fpsEl.classList.toggle('mid',fps<50&&fps>=30)
    fpsEl.classList.toggle('low',fps<30)
   }
   fpsSince=now;fpsFrames=0
  }
 }
}
requestAnimationFrame(frame)






