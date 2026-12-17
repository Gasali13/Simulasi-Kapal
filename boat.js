import * as T from './vendor/three.module.min.js'
import {cctvMaterial,waveTexture} from './world.js'
const tau=Math.PI*2
const steel=0x687d82, dark=0x13232c, black=0x09151e, paint=0xdce1d9, trim=0xe45117, rubber=0x0a1015
const mats=new Map()
function canvasTex(canvas,srgb=false){
 const tex=new T.CanvasTexture(canvas)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.anisotropy=4
 if(srgb)tex.colorSpace=T.SRGBColorSpace
 return tex
}
function normalFromHeight(h,size,strength){
 const data=new Uint8Array(size*size*4)
 const mask=size-1
 const at=(x,y)=>h[(x&mask)+(y&mask)*size]
 for(let y=0;y<size;y++)for(let x=0;x<size;x++){
  const tl=at(x-1,y-1),t=at(x,y-1),tr=at(x+1,y-1)
  const l=at(x-1,y),r=at(x+1,y)
  const bl=at(x-1,y+1),b=at(x,y+1),br=at(x+1,y+1)
  const dx=(tr+2*r+br-tl-2*l-bl)*strength
  const dy=(bl+2*b+br-tl-2*t-tr)*strength
  const inv=1/Math.hypot(dx,dy,1)
  const i=(x+y*size)*4
  data[i]=128-dx*inv*127
  data[i+1]=128-dy*inv*127
  data[i+2]=128+inv*127
  data[i+3]=255
 }
 const tex=new T.DataTexture(data,size,size,T.RGBAFormat)
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.generateMipmaps=true
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter
 tex.anisotropy=4
 tex.needsUpdate=true
 return tex
}
function makeSurface(seedInit,nStrength,nScale,draw){
 let seed=seedInit
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const nSize=256,size=512
 const h=new Float32Array(nSize*nSize)
 const base=document.createElement('canvas'),rough=document.createElement('canvas')
 base.width=base.height=rough.width=rough.height=size
 const c=base.getContext('2d'),r=rough.getContext('2d')
 draw({h,nSize,c,r,size,rand})
 return {
  map:canvasTex(base,true),
  normalMap:normalFromHeight(h,nSize,nStrength),
  roughnessMap:canvasTex(rough,false),
  normalScale:new T.Vector2(nScale,nScale)
 }
}
const deckTex=makeSurface(91321,1.35,1.15,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#cdd2d4';c.fillRect(0,0,size,size)
 r.fillStyle='#9c9c9c';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const ix=x>>3,iy=y>>3,fx=(x&7)/8-.5,fy=(y&7)/8-.5
  const s=((ix+iy)&1)?.7071:-.7071
  const u=fx*.7071+fy*s,v=fy*.7071-fx*s
  const stud=Math.max(0,1-Math.abs(u)/.3-Math.abs(v)/.15)
  const oil=.14*Math.sin(x*tau/nSize)*Math.sin(y*tau/nSize)
  const seam=(x<2||y<2)?-.45:0
  h[x+y*nSize]=stud*.58+oil+seam+(rand()-.5)*.06
 }
 for(let i=0;i<1800;i++){
  const x=rand()*size,y=rand()*size,a=rand()*34+5,b=a*.38
  c.fillStyle=i%2?'#444b4d12':'#ffffff16'
  c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fill()
  r.fillStyle=rand()<.55?'#18181822':'#fafafa1a'
  r.beginPath();r.ellipse(x,y,a,b,0,0,tau);r.fill()
 }
 for(let k=0;k<24;k++){
  const x=rand()*size,y=rand()*size,rx=18+rand()*56,ry=18+rand()*56,ang=rand()*Math.PI
  r.fillStyle=k%2?'#2c2c2c34':'#3a3a3a3c'
  r.beginPath();r.ellipse(x,y,rx,ry,ang,0,tau);r.fill()
 }
 for(let iy=0;iy<32;iy++)for(let ix=0;ix<32;ix++){
  const cx=ix*16+8,cy=iy*16+8,ang=((ix+iy)&1)?Math.PI/4:-Math.PI/4
  c.fillStyle='#242c324a';c.beginPath();c.ellipse(cx+1,cy+1,4.8,2.1,ang,0,tau);c.fill()
  c.fillStyle='#ffffff4a';c.beginPath();c.ellipse(cx,cy,4.2,1.7,ang,0,tau);c.fill()
  r.fillStyle='#50505028';r.beginPath();r.ellipse(cx,cy,4.2,1.7,ang,0,tau);r.fill()
 }
 for(let p of [0,256]){
  c.fillStyle='#4a362888';c.fillRect(p,0,3,size);c.fillRect(0,p,size,3)
  c.fillStyle='#eceee855';c.fillRect(p+3,0,1,size);c.fillRect(0,p+3,size,1)
 }
})
const hullTex=makeSurface(44817,1.2,1.0,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#d8dbda';c.fillRect(0,0,size,size)
 r.fillStyle='#a4a4a4';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const strake=y===0||y===128?.28:(y===2||y===130?-.24:0)
  const vSeam=(y<128?x<2:Math.abs(x-128)<2)?-.22:0
  const oil=.16*Math.sin(x*tau/128)*Math.sin(y*tau/128)
  const rivet=(y===7||y===135)&&((x&15)<3)?.32:0
  h[x+y*nSize]=strake+vSeam+oil+rivet+(rand()-.5)*.07
 }
 for(let i=0;i<1900;i++){
  const x=rand()*size,y=rand()*size,a=rand()*28+4,b=a*1.75
  c.fillStyle=i%2?'#424a4d11':'#fffef816'
  c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fill()
  r.fillStyle=rand()<.55?'#1a1a1a22':'#fcfcfc18'
  r.beginPath();r.ellipse(x,y,a,b,0,0,tau);r.fill()
 }
 for(let k=0;k<30;k++){
  let x=rand()*size,y=(k%2)*256+12
  for(let j=0;j<10;j++){
   const grad=c.createLinearGradient(0,y,0,y+rand()*210)
   grad.addColorStop(0,'#7e331582');grad.addColorStop(1,'#8f4a2200')
   c.fillStyle=grad;c.fillRect(x+rand()*8,y,1+rand()*3,215)
   r.fillStyle='#30303026';r.fillRect(x+rand()*10,y,1+rand()*4,180)
  }
 }
 for(let y of [0,256]){
  c.fillStyle='#3438388a';c.fillRect(0,y,size,3)
  c.fillStyle='#f6f2df7a';c.fillRect(0,y+3,size,1)
  for(let x=6;x<size;x+=32){
   c.fillStyle='#1f2629a8';c.fillRect(x,y+8,4,4)
   c.fillStyle='#ffffff9a';c.fillRect(x,y+7,4,1)
  }
 }
})
const paintTex=makeSurface(61509,.85,.85,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#e5e7e4';c.fillRect(0,0,size,size)
 r.fillStyle='#a6a6a6';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const peel=.08*Math.sin(x*.43+y*.27)*Math.cos(y*.39-x*.21)
  const seam=(x<2||y===0)?-.25:0
  h[x+y*nSize]=peel+seam+(rand()-.5)*.08
 }
 for(let i=0;i<1600;i++){
  const x=rand()*size,y=rand()*size,a=rand()*24+4,b=a*1.2
  c.fillStyle=i%2?'#4f56580c':'#ffffff14'
  c.beginPath();c.ellipse(x,y,a,b,0,0,tau);c.fill()
  r.fillStyle=rand()<.5?'#2222221c':'#f4f4f418'
  r.beginPath();r.ellipse(x,y,a,b,0,0,tau);r.fill()
 }
 for(let i=0;i<4500;i++){
  c.fillStyle=i%3?'#2a35381c':'#ffffff30'
  c.fillRect(rand()*size,rand()*size,1+rand()*2,.8)
 }
 for(let p of [0,256]){
  c.fillStyle='#3d42455c';c.fillRect(p,0,2,size)
  c.fillStyle='#ffffff66';c.fillRect(p+2,0,1,size)
 }
})
const steelTex=makeSurface(72811,.9,.8,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#dcdfe0';c.fillRect(0,0,size,size)
 r.fillStyle='#6e6e6e';r.fillRect(0,0,size,size)
 const row=new Float32Array(nSize)
 for(let y=0;y<nSize;y++)row[y]=(rand()-.5)*.35
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  h[x+y*nSize]=row[y]+.08*Math.sin(x*tau/nSize*3+y*.2)+(rand()-.5)*.08
 }
 for(let i=0;i<3600;i++){
  const x=rand()*size,y=rand()*size,len=14+rand()*70
  c.fillStyle=i%2?'#ffffff3a':'#3e494f26';c.fillRect(x,y,len,1)
  r.fillStyle=i%2?'#28282824':'#dcdcdc1c';r.fillRect(x,y,len,1.2)
 }
})
const ropeTex=makeSurface(19305,1.85,1.4,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#cbb591';c.fillRect(0,0,size,size)
 r.fillStyle='#dcdcdc';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const s=(x*3+y*2)/nSize*4*tau
  const strand=Math.pow(Math.abs(Math.sin(s*.5)),.65)
  const fiber=.16*Math.sin((x*18-y*12)*tau/nSize)
  h[x+y*nSize]=strand*.75+fiber+(rand()-.5)*.1
 }
 for(let y=0;y<size;y+=2)for(let x=0;x<size;x+=2){
  const s=(x*3+y*2)/size*4*tau
  const v=Math.pow(Math.abs(Math.sin(s*.5)),.65)
  const f=.5+.5*Math.sin((x*18-y*12)*tau/size)
  const shade=Math.round(108+124*v+20*f)
  c.fillStyle=`rgb(${shade},${Math.round(shade*.91)},${Math.round(shade*.77)})`
  c.fillRect(x,y,2,2)
 }
})
const netTex=makeSurface(55219,1.95,1.45,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#42524e';c.fillRect(0,0,size,size)
 r.fillStyle='#bcbcbc';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const u=(x+y)/32,v=(x-y)/32
  const du=Math.abs(u-Math.floor(u)-.5),dv=Math.abs(v-Math.floor(v)-.5)
  const cord=Math.max(0,1-Math.min(du,dv)/.14)
  const knot=Math.max(0,1-Math.hypot(du,dv)/.18)*.42
  h[x+y*nSize]=cord*.7+knot+(rand()-.5)*.08
 }
 for(let y=0;y<size;y+=2)for(let x=0;x<size;x+=2){
  const u=(x+y)/64,v=(x-y)/64
  const du=Math.abs(u-Math.floor(u)-.5),dv=Math.abs(v-Math.floor(v)-.5)
  const cord=Math.max(0,1-Math.min(du,dv)/.15)
  const knot=Math.max(0,1-Math.hypot(du,dv)/.19)*.35
  const lum=Math.round(58+168*Math.min(1,cord+knot))
  c.fillStyle=`rgb(${lum},${Math.min(255,lum+10)},${lum})`
  c.fillRect(x,y,2,2)
 }
})
const rubberTex=makeSurface(31187,1.45,1.15,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#cfcfcf';c.fillRect(0,0,size,size)
 r.fillStyle='#dadada';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const chev=Math.abs(((y&63)-32))/32
  const rib=Math.sin((x/nSize*8+chev)*tau)>.15?.45:0
  h[x+y*nSize]=rib+(rand()-.5)*.14
 }
 for(let i=0;i<2200;i++){
  c.fillStyle=i%2?'#44444428':'#ffffff1e'
  c.fillRect(rand()*size,rand()*size,2+rand()*8,1+rand()*3)
 }
})
const castTex=makeSurface(82411,.75,.75,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#d6dadc';c.fillRect(0,0,size,size)
 r.fillStyle='#b4b4b4';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  h[x+y*nSize]=(rand()-.5)*.22+.06*Math.sin(x*.4)*Math.cos(y*.4)
 }
 for(let i=0;i<2400;i++){
  c.fillStyle=i%2?'#2c343822':'#ffffff20'
  c.fillRect(rand()*size,rand()*size,2+rand()*3,2+rand()*3)
 }
})
const woodTex=makeSurface(14923,.85,.85,({h,nSize,c,r,size,rand})=>{
 c.fillStyle='#e8d2b4';c.fillRect(0,0,size,size)
 r.fillStyle='#848484';r.fillRect(0,0,size,size)
 for(let y=0;y<nSize;y++)for(let x=0;x<nSize;x++){
  const g=Math.sin(.35*y+2.5*Math.sin(x*tau/nSize*2+y*.03))
  h[x+y*nSize]=g*.28+(rand()-.5)*.12
 }
 for(let y=0;y<size;y+=2){
  const g=.5+.5*Math.sin(.18*y+2*Math.sin(y*.04))
  c.fillStyle=g>.55?'#9b633838':'#fff2dc2c'
  c.fillRect(0,y,size,2)
 }
 for(let i=0;i<700;i++){
  c.fillStyle=i%3?'#4d2e1830':'#fff6e644'
  c.fillRect(rand()*size,rand()*size,8+rand()*54,1.2)
 }
})
// A low-resolution HDR environment for roughness-filtered reflections on the vessel.
// The direction of the dawn opening agrees with the ocean sky.
function environment(scene,renderer){
 const w=256,h=128,buf=new Float32Array(w*h*4)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const alt=(y/h-.5)*Math.PI,az=(x/w-.5)*tau
  const sky=Math.max(0,Math.sin(alt))
  const strip=Math.exp(-Math.abs(alt-.06)*7)
  const softbox=1.26*Math.exp(-((az+1.89)**2)*3.1-((alt-.18)**2)*24)
  const i=4*(y*w+x)
  buf[i]=.022+sky*.085+strip*.21+softbox
  buf[i+1]=.036+sky*.115+strip*.25+softbox*.85
  buf[i+2]=.046+sky*.147+strip*.29+softbox*.78
  buf[i+3]=1
 }
 const source=new T.DataTexture(buf,w,h,T.RGBAFormat,T.FloatType)
 source.mapping=T.EquirectangularReflectionMapping;source.needsUpdate=true
 const generator=new T.PMREMGenerator(renderer)
 scene.environment=generator.fromEquirectangular(source).texture
 scene.environmentIntensity=.42
 generator.dispose();source.dispose()
}
const deckFinish=0x596568
const wetU={uTime:{value:0},uSplash:{value:0},uRainWet:{value:1},uLamp:{value:1},uSubmerge:{value:0},uCaustic:{value:0},uTilt:{value:new T.Vector2()},uBoatInv:{value:new T.Matrix4()}}
const ropes=[0x9c8460,0xae956d,0xab9061,0xb49f7c]
function material(color){
 if(color.isMaterial)return color
 if(!mats.has(color)){
  const wood=color===0x392419||color===0x955c34
  const deck=color===deckFinish
  const hull=[0x376580,0x962f22,0x4e2a25,0x244558].includes(color)
  const metal=color===steel||color===0xb8843b,rubberMat=color===rubber,cast=color===dark||color===black
  const rope=ropes.includes(color),net=color===0x34635b
  const tex=deck?deckTex:hull?hullTex:metal?steelTex:rope?ropeTex:net?netTex:rubberMat?rubberTex:cast?castTex:wood?woodTex:paintTex
  const mat=new T.MeshPhysicalMaterial({
   color,map:tex.map,normalMap:tex.normalMap,normalScale:tex.normalScale,roughnessMap:tex.roughnessMap,
   roughness:metal?.32:wood?.52:rope?.94:net?.88:rubberMat?.92:cast?.76:deck?.66:hull?.72:.76,
   metalness:metal?.86:deck?.20:hull?.18:rope||net||wood||rubberMat?0:cast?.16:.10,
   clearcoat:wood?.08:rope||net?.15:.6,
   clearcoatRoughness:wood?.4:rope||net?.38:.22,
   side:T.DoubleSide
  })
  if(!wood){
   mat.customProgramCacheKey=()=>'wet-boat-v2'
   mat.onBeforeCompile=shader=>{
    shader.uniforms.uTime=wetU.uTime
    shader.uniforms.uSplash=wetU.uSplash
    shader.uniforms.uRainWet=wetU.uRainWet
    shader.uniforms.uLamp=wetU.uLamp
    shader.uniforms.uSubmerge=wetU.uSubmerge
    shader.uniforms.uCaustic=wetU.uCaustic
    shader.uniforms.uTilt=wetU.uTilt
    shader.uniforms.uBoatInv=wetU.uBoatInv
    shader.vertexShader=shader.vertexShader
     .replace('#include <common>',`#include <common>
     uniform mat4 uBoatInv;
     varying vec3 vBoatPos;
     varying vec3 vBoatNorm;`)
     .replace('#include <begin_vertex>',`#include <begin_vertex>
     vBoatPos=(uBoatInv*modelMatrix*vec4(transformed,1.)).xyz;
     vBoatNorm=normalize((uBoatInv*vec4(mat3(modelMatrix)*objectNormal,0.)).xyz);`)
    shader.fragmentShader=shader.fragmentShader
     .replace('#include <common>',`#include <common>
     uniform float uTime,uSplash,uRainWet,uLamp,uSubmerge,uCaustic;
     uniform vec2 uTilt;
     varying vec3 vBoatPos;
     varying vec3 vBoatNorm;
     float wHash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
     float wNoise(vec2 p){
      vec2 i=floor(p),f=fract(p);
      f=f*f*(3.-2.*f);
      return mix(mix(wHash(i),wHash(i+vec2(1.,0.)),f.x),mix(wHash(i+vec2(0.,1.)),wHash(i+vec2(1.,1.)),f.x),f.y);
     }
     float wFbm(vec2 p){return .56*wNoise(p)+.29*wNoise(p*2.17+3.1)+.15*wNoise(p*4.53+7.4);}
     vec2 wRipple(vec2 p,float tm){
      vec2 n=vec2(0.);
      for(int l=0;l<2;l++){
       float fl=float(l);
       vec2 gp=p*(1.+fl*.45)+vec2(fl*3.7,fl*6.1);
       vec2 id=floor(gp),f=fract(gp)-.5;
       float h=wHash(id+fl*19.3);
       float cy=fract(tm*(.95+.65*h)+h*11.7);
       vec2 d=f-vec2(wHash(id+7.1+fl)-.5,wHash(id+13.9+fl)-.5)*.42;
       float r=length(d),rad=.05+.38*cy;
       float band=exp(-pow((r-rad)/.045,2.))*(1.-cy)*step(.32,h);
       n+=(d/max(.01,r))*sin((r-rad)*34.)*band;
      }
      return n;
     }`)
     .replace('#include <clearcoat_normal_fragment_maps>',`#include <clearcoat_normal_fragment_maps>
     float inCabin=step(abs(vBoatPos.x),2.12)*step(-2.80,vBoatPos.z)*step(vBoatPos.z,2.92)*step(2.45,vBoatPos.y)*step(vBoatPos.y,4.90);
     float ext=1.-inCabin;
     float up=clamp(vBoatNorm.y,0.,1.);
     float side=1.-abs(vBoatNorm.y);
     float wWave=.16*sin(vBoatPos.z*1.1-uTime*2.1)+.09*sin(vBoatPos.x*2.4+uTime*1.7);
     float waterline=(1.-smoothstep(1.15+uSplash*.55+wWave,1.88+uSplash*.95+wWave,vBoatPos.y))*smoothstep(.55,.15,up);
     vec2 dp=vBoatPos.xz;
     float flow=dot(dp,uTilt)*.45;
     float pBase=wFbm(dp*.65+vec2(.3,.7));
     float pDetail=wNoise(dp*2.4-uTilt*uTime*.35);
     float puddle=smoothstep(.46-uSplash*.15,.70-uSplash*.15,pBase+.16*pDetail+.05*sin(flow+uTime*1.4));
     float uCoord=abs(vBoatNorm.x)>.5?vBoatPos.z:vBoatPos.x;
     float col=uCoord*6.5+wNoise(vec2(uCoord*2.2,vBoatPos.y*.8))*.9;
     float streakSeed=wHash(vec2(floor(col),3.7));
     float dropFlow=vBoatPos.y*2.8+uTime*(.9+streakSeed*1.35)+streakSeed*17.;
     float dropHead=smoothstep(.25,.92,sin(dropFlow))*smoothstep(0.,.5,fract(dropFlow/6.283));
     float lane=1.-smoothstep(.08,.38,abs(fract(col)-.5));
     float rivulet=lane*(.42+.58*dropHead)*smoothstep(.15,.75,side);
     float bowZone=smoothstep(-2.5,-8.5,vBoatPos.z)*smoothstep(1.1,3.2,vBoatPos.y);
     float bowSoak=uSplash*(.55+.45*bowZone);
     #ifdef USE_CLEARCOAT
     float ripX=sin(vBoatPos.x*14.+vBoatPos.z*9.+uTime*5.2)*cos(vBoatPos.z*11.-uTime*4.1);
     float ripY=sin(vBoatPos.y*16.+uTime*7.5+col*3.1);
     vec2 deckRip=wRipple(vBoatPos.xz*2.1,uTime)*uRainWet*(.35+.65*puddle);
     vec2 wPerturb=ext*(up*deckRip*.085+up*puddle*.014*vec2(ripX,cos(vBoatPos.x*13.-uTime*4.7))+side*rivulet*clamp(uRainWet+uSplash*.85,0.,1.)*.062*vec2(cos(col*6.28),ripY));
     clearcoatNormal=normalize(clearcoatNormal+vec3(wPerturb.x,wPerturb.y,0.));
     #endif`)
     .replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
     float deckY=mix(1.42,2.25,smoothstep(-3.0,-9.5,vBoatPos.z));
     float footAO=mix(.64,1.,smoothstep(0.,.42,abs(vBoatPos.y-deckY)));
     float eaveAO=mix(.74,1.,smoothstep(4.52,5.08,vBoatPos.y)+up*.8+step(2.9,abs(vBoatPos.z)));
     float patina=mix(.84,1.06,wFbm(vBoatPos.xz*.75+vBoatPos.y*.45));
     float saltBand=smoothstep(1.55,1.82,vBoatPos.y)*(1.-smoothstep(1.88,2.20,vBoatPos.y))*side*wNoise(vBoatPos.xz*2.6);
     float algaeBand=(1.-smoothstep(.95,1.52,vBoatPos.y))*side;
     diffuseColor.rgb*=mix(1.,footAO*min(1.,eaveAO)*patina*(1.-.21*algaeBand),ext);
     diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.60,.62),.16*saltBand*ext);
     vec3 pPort=vBoatPos-vec3(-2.42,5.48,-1.9),pStbd=vBoatPos-vec3(2.42,5.48,-1.9),pAft=vec3(abs(vBoatPos.x)-1.7,vBoatPos.y-4.8,vBoatPos.z-3.46);
     vec3 bounce=vec3(.95,.16,.08)*(.18/(1.+dot(pPort,pPort)*1.3))+vec3(.12,.92,.58)*(.18/(1.+dot(pStbd,pStbd)*1.3))+vec3(.95,.62,.24)*(.24/(1.+dot(pAft,pAft)*.35));
     totalEmissiveRadiance+=ext*bounce*uLamp*diffuseColor.rgb;
     if(uCaustic>.002){
      float cZone=1.-smoothstep(.25,1.15,vBoatPos.y);
      float flank=smoothstep(-.85,.25,vBoatNorm.y+.45*(1.-abs(vBoatNorm.y)));
      vec2 cuv=vBoatPos.xz*2.1+vec2(vBoatPos.y*.55,uTime*.72);
      float c1=abs(sin(cuv.x*4.2+sin(cuv.y*3.5-uTime*1.6))+cos(cuv.y*4.6-sin(cuv.x*3.1+uTime*1.3)));
      float c2=abs(sin(cuv.x*7.1-cuv.y*5.4+uTime*2.1));
      float caus=(pow(clamp(1.-c1*.48,0.,1.),4.2)*.65+pow(clamp(1.-c2*.6,0.,1.),5.)*.35)*cZone*flank*uCaustic;
      totalEmissiveRadiance+=vec3(.09,.26,.32)*caus*(.10+.26*diffuseColor.rgb);
     }`)
     .replace('#include <lights_physical_fragment>',`#include <lights_physical_fragment>
     float rw=uRainWet;
     float wetSpot=clamp((.72*puddle*up+.75*rivulet)*rw+.82*waterline+.55*bowSoak,0.,1.);
     float damp=ext*(.22*rw+.54*wetSpot);
     material.diffuseColor*=mix(1.,.74,damp);
     material.roughness=max(.14,material.roughness*mix(1.,.36,ext*wetSpot));
     #ifdef USE_CLEARCOAT
     material.clearcoat=ext*(.14*rw+.52*wetSpot);
     material.clearcoatRoughness=mix(.34,.09,wetSpot);
     material.clearcoatF0=vec3(.02);
     material.clearcoatF90=.55;
     #endif`)
   }
  }
  mats.set(color,mat)
 }
 return mats.get(color)
}
const plains=new Map()
function plain(color){
 if(!plains.has(color))plains.set(color,new T.MeshBasicMaterial({color,toneMapped:false}))
 return plains.get(color)
}
function group(parent,x=0,y=0,z=0){
 const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g
}
function mesh(parent,geometry,c,x,y,z){
 let m=new T.Mesh(geometry,material(c));parent.add(m);m.position.set(x,y,z);return m
}
function box(g,c,x,y,z,w,h,d){
 const geo=new T.BoxGeometry(w,h,d),uv=geo.attributes.uv
 const s=.62,scales=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]]
 for(let f=0;f<6;f++)for(let k=0;k<4;k++){
  const idx=f*4+k
  uv.setXY(idx,uv.getX(idx)*scales[f][0]*s,uv.getY(idx)*scales[f][1]*s)
 }
 return mesh(g,geo,c,x,y,z)
}
function tube(g,c,a,b,r,r2=r,n=10){
 let v=new T.Vector3(...a),w=new T.Vector3(...b),p=v.clone().lerp(w,.5),len=v.distanceTo(w)
 const geo=new T.CylinderGeometry(r2,r,len,n),uv=geo.attributes.uv
 const rope=ropes.includes(c)
 const uScale=Math.max(1,Math.round(tau*(r+r2)*.5*1.4)),vScale=len*(rope?2.2:.75)
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*uScale,uv.getY(i)*vScale)
 let m=mesh(g,geo,c,...p)
 m.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),w.sub(v).normalize())
 return m
}
function ring(g,c,x,y,z,r,d){
 const geo=new T.TorusGeometry(r,d,10,48),uv=geo.attributes.uv
 const rope=ropes.includes(c)
 const uScale=Math.max(2,Math.round(tau*r*(rope?3.2:2.2))),vScale=Math.max(1,Math.round(tau*d*4.5))
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*uScale,uv.getY(i)*vScale)
 return mesh(g,geo,c,x,y,z)
}
function screen(g,m,x,y,z,w,h){
 return mesh(g,new T.PlaneGeometry(w,h),m,x,y,z)
}
function panel(w,h){
 let el=document.createElement('canvas');el.width=w;el.height=h
 let ctx=el.getContext('2d'),map=new T.CanvasTexture(el)
 map.colorSpace=T.SRGBColorSpace
 map.anisotropy=4
 let mat=new T.MeshBasicMaterial({map,toneMapped:false})
 return {ctx,map,mat}
}
function drawLabel({ctx,map},text,color,bg){
 ctx.fillStyle=bg;ctx.fillRect(0,0,512,96)
 ctx.font='bold 68px Arial';ctx.textAlign='center';ctx.fillStyle=color;ctx.fillText(text,256,73,480)
 map.needsUpdate=true
}
function label(g,text,x,y,z,w,h,color='#ecede3',bg='#17212a'){
 const p=panel(512,96)
 drawLabel(p,text,color,bg)
 return screen(g,p.mat,x,y,z,w,h)
}
// Bake the hundreds of static fittings into one draw per finish.
function bake(g){
 g.updateMatrixWorld(true)
 let data=new Map()
 g.traverse(m=>{
  if(!m.isMesh)return
  const a=m.geometry.index?m.geometry.toNonIndexed():m.geometry
  a.applyMatrix4(m.matrixWorld)
  if(!data.has(m.material))data.set(m.material,{position:[],normal:[],uv:[]})
  const d=data.get(m.material)
  for(const k in d)d[k].push(...a.attributes[k].array)
  a.dispose();m.geometry.dispose()
 })
 g.clear()
 for(let [c,d] of data){
  const geo=new T.BufferGeometry()
  for(let k in d)geo.setAttribute(k,new T.Float32BufferAttribute(d[k],k==='uv'?2:3))
  const m=mesh(g,geo,c,0,0,0)
  if(c.isMeshPhysicalMaterial && !c.transparent){
   m.castShadow=true
   m.receiveShadow=true
  }else if(c.isMeshPhysicalMaterial && c.transparent){
   m.renderOrder=4
  }
 }
}
const ribs=[[-10,0,2.42],[-9.42,.92,2.25],[-8.4,1.72,2.02],[-7.2,2.32,1.8],[-6,2.7,1.68],[-3,3,1.53],[3,3.08,1.42],[6.8,3,1.44],[8.1,2.89,1.47],[8.6,2.78,1.49],[8.87,2.61,1.5],[9,2.35,1.5]]
function hull(g){
 const bands=[ [1,0],[1,-.15],[.99,-.29],[.96,-1.42],[.947,-1.57],[.78,-2.61],[0,-3.15]]
 const colors=[dark,paint,0x376580,trim,0x962f22,0x4e2a25]
 function at(i,j,s){let [z,x,y]=ribs[i];return [s*x*bands[j][0],y+bands[j][1],z]}
 function quad(a,b,c,d,m){
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d],3))
  const deck=m===deckFinish
  const side=Math.abs(a[2]-b[2])>.01
  const uv=[a,b,c,a,c,d].flatMap(([x,y,z])=>deck?[x*.68,z*.68]:[side?z*.31:x*.31,.34+(y-1.57)*.66])
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.computeVertexNormals();mesh(g,geo,m,0,0,0)
 }
 for(let s of [-1,1]){
  for(let i=0;i<ribs.length-1;i++){
   let a=at(i,0,s),b=at(i+1,0,s)
   quad(a,b,[0,b[1],b[2]],[0,a[1],a[2]],deckFinish)
   for(let j=0;j<6;j++)quad(at(i,j,s),at(i+1,j,s),at(i+1,j+1,s),at(i,j+1,s),colors[j])
   for(let k=0;k<3;k++){
    let h=k*.43+.05
    tube(g,k===0?paint:steel,[a[0],a[1]+h,a[2]],[b[0],b[1]+h,b[2]],k===0?.066:.026)
   }
   const posts=Math.ceil((b[2]-a[2])/1.45)
   for(let j=0;j<posts;j++){
    const p=a.map((v,k)=>v+(b[k]-v)*j/posts)
    tube(g,steel,p,[p[0],p[1]+.93,p[2]],.031)
    tube(g,steel,p,[p[0],p[1]+.14,p[2]],.062,.045)
    tube(g,steel,[p[0],p[1]+.37,p[2]],[p[0],p[1]+.51,p[2]],.043)
   }
   tube(g,rubber,[a[0],a[1]-.34,a[2]],[b[0],b[1]-.34,b[2]],.079)
  }
  for(let j=0;j<6;j++){
   let a=at(ribs.length-1,j,s),b=at(ribs.length-1,j+1,s)
   quad(a,b,[0,b[1],9],[0,a[1],9],colors[j])
  }
  if(s>0){
   box(g,0x4e2a25,0,-1.84,1.2,.24,.44,13.6)
   box(g,0x4e2a25,0,-1.84,8.6,.18,.68,2.2)
   tube(g,steel,[0,-1.65,7.4],[0,-1.72,9.35],.078)
  }
  for(let i=0;i<3;i++)box(g,rubber,s*(.41+i*.86),1.486,6.76,.017,.028,4.36)
  for(let z of [-4,1,5,7.7]){
   ring(g,rubber,3.02*s,1.08,z,.35,.13).rotation.y=Math.PI/2
   tube(g,0xb49f7c,[s*2.94,2,z],[s*3.06,1.4,z],.033)
  }
  // Bollards, anchor windlass and mooring lines
  for(let z of [-7.35,-5,8]){
   let x=(z===-7.35?1.48:2.38)*s,y=z===-7.35?1.93:1.62
   tube(g,dark,[x,y-.13,z],[x,y+.33,z],.12)
   tube(g,steel,[x,y+.33,z],[x,y+.38,z],.17)
  }
  tube(g,0xae956d,[1.46*s,2.08,-7.4],[s*2.3,1.78,-4.8],.045)
  for(let i=0;i<5;i++)ring(g,0xab9061,1.56*s,1.76+.048*i,-5.4,.41,.032).rotation.x=Math.PI/2
 }
 box(g,dark,0,1.89,-6.8,1.32,.34,.94)
 tube(g,steel,[-.61,2.17,-6.8],[.61,2.17,-6.8],.26)
 for(let x of [-.58,-.24,.24,.58])tube(g,dark,[x,2.17,-6.8],[x+.06,2.17,-6.8],.37)
 tube(g,paint,[0,2.32,-9.84],[0,3.95,-9.84],.042,.021)
 tube(g,plain(0xffedbd),[0,3.89,-9.84],[0,4,-9.84],.064)
 for(let i=0;i<5;i++)tube(g,i%2?paint:trim,[0,3.63-i*.085,-9.84],[0,3.72-i*.085,-9.84],.047)
 // Stern and trawling gantry
 box(g,0x244558,0,1.79,8.95,4.86,.68,.16)
 box(g,steel,0,2.14,8.95,4.92,.056,.19)
 box(g,rubber,0,1.19,9,4.82,.141,.12)
 label(g,'KM  ARUNIKA',0,1.866,9.04,2.14,.31,'#e6e2ce','#152d38')
 label(g,'M A K A S S A R',0,1.596,9.04,1.31,.14,'#cdd7d4','#152d38')
 for(let s of [-1,1]){
  tube(g,trim,[2.45*s,1.46,6.3],[2.15*s,5.34,7.5],.135)
  tube(g,trim,[2.45*s,1.46,8.4],[2.15*s,5.34,7.5],.095)
  tube(g,dark,[2.15*s,5.34,7.5],[.88*s,7.46,.3],.022)
  tube(g,black,[s*1.66,5.28,7.48],[s*1.66,2,5.32],.028)
  for(let i=0;i<3;i++){
   const z=3.63+i*.84
   box(g,i===1?0xda5716:0x127681,2*s,1.81,z,.98,.68,.8)
   for(let k=0;k<4;k++)box(g,dark,2*s,1.59+k*.16,z,1,.044,.82)
  }
  for(let z of [8.8]){
   const x=s*(z>4?1.98:1.66),y=z>4?1.86:2.81
   ring(g,trim,x,y,z+.35,.35,.103)
   for(let j=0;j<4;j++){
    let a=j*tau/4+.65
    box(g,paint,x+.35*Math.cos(a),y+.35*Math.sin(a),z+.35,.214,.124,.216).rotation.z=a
   }
  }
 }
 tube(g,trim,[-2.3,5.34,7.5],[2.3,5.34,7.5],.14)
 tube(g,steel,[-1.34,2.04,5.25],[1.34,2.04,5.25],.39)
 for(let i=-12;i<=12;i++)ring(g,0x34635b,i*.083,2.04,5.25,.49,.086).rotation.y=Math.PI/2
 for(let s of [-1,1]){
  box(g,dark,1.2*s,1.81,5.25,.21,1.21,1.54)
  tube(g,trim,[1.09*s,2.04,5.25],[1.2*s,2.04,5.25],.69)
 }
}

// The deck triangles lie on linear segments of the ship's rib profile.
// Impact ripples and micro-droplet splashes cover foredeck, aft deck, walkways and roof.
function deckRain(root,small){
 const count=small?260:500
 const events=new Float32Array(count*4)
 const zones=new Float32Array(count)
 const rand=Math.random
 for(let i=0;i<count;i++){
  const r=rand()
  let x=0,z=0,zone=0
  if(r<.36){
   z=-3.26-rand()*6.05
   const w=Math.min(2.54,(z+10)*.86)
   x=(rand()*2-1)*Math.max(.12,w-.22)
   if(Math.abs(x)<.92&&Math.abs(z+6.8)<.74)x=(x>=0?1:-1)*Math.min(Math.max(.12,w-.24),.96+rand()*.65)
  }else if(r<.66){
   z=3.36+rand()*5.34
   x=(rand()*2-1)*2.46
   if(Math.abs(x)<1.46&&Math.abs(z-5.25)<.84)z=6.16+rand()*2.54
   if(Math.abs(x)>1.40&&z<5.80)z=5.92+rand()*2.76
   if(Math.abs(z-7.39)<.88&&Math.abs(x)<1.04&&(Math.abs(x)>.62||Math.abs(z-7.39)>.48))x=(x>=0?1:-1)*1.12
  }else if(r<.90){
   zone=1
   x=(rand()*2-1)*2.32
   z=(rand()*2-1)*3.10
   const rib=Math.round(x/.555)*.555
   if(Math.abs(x-rib)<.075)x+=x>=rib?.09:-.09
   if(Math.abs(x)<.40&&Math.abs(z+1.61)<.40)x=(x>=0?1:-1)*(.45+rand()*.7)
   if(Math.abs(x)<.34&&Math.abs(z-.28)<.34)x=(x>=0?1:-1)*(.39+rand()*.7)
   if(Math.abs(x)<.44&&Math.abs(z-1.94)<.38)zone=2
   else if(Math.abs(x)<.84&&Math.abs(z-1.94)<.70)z=-2.85+rand()*3.8
  }else{
   x=(rand()>.5?1:-1)*(2.36+rand()*.45)
   z=(rand()*2-1)*2.92
  }
  events.set([x,z,rand(),rand()],i*4)
  zones[i]=zone
 }
 const seeds=new T.InstancedBufferAttribute(events,4)
 const zoneAttr=new T.InstancedBufferAttribute(zones,1)
 const uniforms={
  clock:{value:0},flash:{value:0},rain:{value:1},
  uNight:{value:0},uLamp:{value:1},uWind:{value:1},
  uSunCol:{value:new T.Color(.42,.31,.19)},uHorizon:{value:new T.Color(.23,.31,.37)}
 }
 const rainEvent=`
 uniform float clock,flash,uWind;
 attribute vec4 spot;
 attribute float zone;
 varying vec2 coord;
 varying vec3 vBoatPos;
 varying float age,power;
 float floorY(vec2 p){
  float z=p.y;
  float y=1.42;
  ${ribs.slice(1).map(([z,,y],i)=>{
    const [z0,,y0]=ribs[i]
    return 'if(z>='+z0.toFixed(3)+')y=mix('+y0.toFixed(3)+','+y.toFixed(3)+',clamp((z-('+z0.toFixed(3)+'))/'+(z-z0).toFixed(3)+',0.,1.));'
  }).join('\n')}
  if(abs(p.x)<.68&&abs(p.y-7.39)<.535)y=1.547;
  return y;
 }
 float surfaceY(vec2 p){
  if(zone>1.5)return 5.369;
  if(zone>.5)return 5.260;
  return floorY(p);
 }
 void impact(){
  age=fract(clock*(.84+.93*spot.z)+spot.w*19.);
  power=.44+.56*spot.w;
  coord=position.xy;
 }`
 const rainLight=`
 uniform float flash,rain,uNight,uLamp;
 uniform vec3 uSunCol,uHorizon;
 varying vec3 vBoatPos;
 vec3 rainTone(){
  vec3 skyLit=mix(uHorizon*1.05+uSunCol*.52+vec3(.08),vec3(.14,.21,.30),uNight*.82);
  vec3 pAft=vBoatPos-vec3(0.,4.62,3.85);
  vec3 pBow=vBoatPos-vec3(0.,3.92,-9.65);
  vec3 pPort=vBoatPos-vec3(-2.42,5.48,-1.9);
  vec3 pStbd=vBoatPos-vec3(2.42,5.48,-1.9);
  vec3 lampCol=uLamp*(vec3(1.,.68,.32)*(.85/(1.+dot(pAft,pAft)*.16)+.55/(1.+dot(pBow,pBow)*.20))+vec3(.95,.20,.10)*(.28/(1.+dot(pPort,pPort)*.7))+vec3(.16,.95,.60)*(.28/(1.+dot(pStbd,pStbd)*.7)));
  return skyLit+lampCol+flash*vec3(.75,.86,1.);
 }`
 const splat=new T.InstancedBufferGeometry()
 splat.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 splat.setIndex([0,1,2,0,2,3]);splat.setAttribute('spot',seeds);splat.setAttribute('zone',zoneAttr)
 const mark=new T.Mesh(splat,new T.ShaderMaterial({
  transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,uniforms,
  polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
  vertexShader:rainEvent+`
  void main(){
   impact();
   vec2 xz=spot.xy+position.xy*.152*power;
   vec3 p=vec3(xz.x,surfaceY(xz)+.003,xz.y);
   vBoatPos=p;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
  }`,
  fragmentShader:rainLight+`
   varying vec2 coord;
   varying float age,power;
   void main(){
    float d=length(coord)+.014*sin(13.*coord.x+age*3.)*cos(coord.y*9.);
    float radius=.04+.90*(1.-pow(1.-age,2.1));
    float band=d-radius;
    float crest=1.-smoothstep(.0,.055,abs(band));
    float inner=1.-smoothstep(.0,.032,abs(band+.21));
    float ripple3=1.-smoothstep(.0,.024,abs(band+.39));
    float shine=.42+.58*abs(dot(coord,vec2(.48,.88))/max(.001,d));
    float rings=(crest+.54*inner+.26*ripple3)*pow(1.-age,1.55)*shine;
    float crown=(1.-smoothstep(.035,.21,d))*(1.-smoothstep(0.,.13,age));
    float wet=(1.-smoothstep(.06,.50,d))*(1.-age);
    vec3 litCol=rainTone();
    vec3 darkWet=litCol*.14+vec3(.01,.02,.03);
    vec3 color=mix(darkWet,litCol*1.12+vec3(.08)*(1.-uNight*.75),clamp(1.85*rings+2.8*crown,0.,1.));
    gl_FragColor=vec4(color,clamp(power*(.32*wet+.85*rings+.82*crown)*rain,0.,1.));
   }`}))
 mark.renderOrder=1;mark.frustumCulled=false;root.add(mark)
 const bPos=[],bIdx=[]
 for(let d=0;d<5;d++){
  const o=d*4
  bPos.push(-1,-1,d,1,-1,d,1,1,d,-1,1,d)
  bIdx.push(o,o+1,o+2,o,o+2,o+3)
 }
 const burst=new T.InstancedBufferGeometry()
 burst.setAttribute('spot',seeds);burst.setAttribute('zone',zoneAttr)
 burst.setAttribute('position',new T.Float32BufferAttribute(bPos,3))
 burst.setIndex(bIdx)
 const splash=new T.Mesh(burst,new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
 vertexShader:rainEvent+`
 varying float fade;
 void main(){
  impact();
  float did=position.z;
  float isJet=step(3.5,did);
  float a=spot.z*52.+did*1.5708+spot.w*2.3;
  float phase=age/(.84+.93*spot.z);
  float vy=mix(power*(.66+.34*cos(spot.w*9.+did)),power*.78,isJet);
  float h=phase*(vy-4.905*phase);
  float drift=mix(.42,.08,isJet);
  vec2 xz=spot.xy+phase*(vec2(cos(a)*drift,sin(a)*drift)+uWind*vec2(.08,.11));
  vec3 baseP=vec3(xz.x,surfaceY(spot.xy)+max(.0,h),xz.y);
  vBoatPos=baseP;
  vec4 p=modelViewMatrix*vec4(baseP,1.);
  vec2 sz=mix(vec2(.0082,.0170),vec2(.0058,.0220),isJet)*power;
  p.xy+=coord*sz;
  fade=h<=.0?0.:min(1.,h*120.)*(1.-smoothstep(mix(.06,.04,isJet),mix(.25,.17,isJet),phase));
  gl_Position=projectionMatrix*p;
 }`,fragmentShader:rainLight+`
 varying vec2 coord;
 varying float fade,power;
 void main(){
  vec2 qc=vec2(coord.x,coord.y*(coord.y>0.?.82:1.15));
  float mask=1.-smoothstep(.22,.92,length(qc));
  float glint=exp(-10.*dot(qc-vec2(-.22,.25),qc-vec2(-.22,.25)));
  vec3 litCol=rainTone();
  vec3 col=mix(litCol*.55,litCol*1.18+vec3(.08)*(1.-uNight*.75),clamp(.35+glint*.7,0.,1.));
  gl_FragColor=vec4(col,mask*fade*power*.92*rain);
 }`}))
  splash.renderOrder=2;splash.frustumCulled=false;root.add(splash)

  // Air yang terbawa ombak dikumpulkan di dek terbuka. Ini sengaja dibuat
  // sebagai lapisan visual: air tidak menambah massa kapal atau gaya apung.
  // Follow the same ribs as the hull. Separate strips share one draw call.
  const pos=[],sheet=[],indices=[]
  for(const side of [0,-1,1]){
   const first=pos.length/3
   for(const [z,w,y] of ribs){
    const i=pos.length/3
    if(side)pos.push(side*w,y,z,side*w,y,z)
    else pos.push(-w,y,z,w,y,z)
    sheet.push(side,0,w, side,1,w)
    if(i>first)indices.push(i-2,i-1,i,i,i-1,i+1)
   }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('sheet',new T.Float32BufferAttribute(sheet,3))
  geo.setIndex(indices)
  const water={...uniforms,pattern:{value:waveTexture()},load:{value:0},
   slope:{value:new T.Vector2()},flow:{value:new T.Vector2()},
   sky:{value:new T.Color()},sunDir:{value:new T.Vector3()},tint:{value:new T.Color()}}
  const film=new T.Mesh(geo,new T.ShaderMaterial({
   uniforms:water,transparent:true,side:T.DoubleSide,forceSinglePass:true,depthWrite:false,
   vertexShader:`
    attribute vec3 sheet;
    uniform float load;
    uniform vec2 slope;
    varying vec3 strip,localPos,worldPos;
    void main(){
     strip=sheet;
     vec3 p=position;
     float spill=smoothstep(.22,.95,load-sheet.x*slope.x*.55);
     p.y+=.004+.055*load;
     if(sheet.x!=0.){
      p.x+=sheet.x*sheet.y*(.24+.46*spill);
      p.y-=sheet.y*(.28+1.65*spill);
     }
     localPos=p;
     worldPos=(modelMatrix*vec4(p,1.)).xyz;
     gl_Position=projectionMatrix*viewMatrix*vec4(worldPos,1.);
    }`,
   fragmentShader:`
    uniform sampler2D pattern;
    uniform float clock,load,flash,uLamp,rain;
    uniform vec2 flow,slope;
    uniform vec3 sky,sunDir,tint,uHorizon,uSunCol;
    uniform mat4 modelMatrix;
    varying vec3 strip,localPos,worldPos;
    void main(){
     vec2 p=localPos.xz;
     bool falling=abs(strip.x)>.5;
     if(!falling && abs(p.x)<2.31 && abs(p.y)<3.12)discard;
     vec2 uv=falling?vec2(p.y*1.4,strip.y*.26-clock*.72):p*.29-flow;
     vec4 a=texture2D(pattern,uv+vec2(.018,-.04)*clock);
     vec4 b=texture2D(pattern,uv.yx*1.91+vec2(.055,.024)*clock+a.gb*.038);
     vec2 ripple=(a.gb-.5)+.48*(b.bg-.5);
     float grain=a.a*.57+b.a*.43;
     float low=clamp(-dot(p*vec2(.33,.11),slope),-1.,1.);
     float wet=load*(.84+.62*low+.56*ripple.x)+.085*ripple.y;
     float edge=1.-smoothstep(.02,.52,strip.z-abs(p.x));
     float mask=smoothstep(.05,.21,wet);
     if(falling){
      float spill=smoothstep(.22,.95,load-strip.x*slope.x*.55);
      mask=spill*(1.-smoothstep(.12,1.,strip.y))*smoothstep(.24,.63,grain+.23*ripple.x);
     }
     if(mask<.005)discard;
     vec3 n=falling?vec3(strip.x,.32+ripple.y,ripple.x):vec3(ripple.x*(.13+.18*load),1.,ripple.y*(.16+.17*rain));
     n=normalize(mat3(modelMatrix)*n);
     vec3 viewDir=normalize(cameraPosition-worldPos);
     vec3 r=reflect(-viewDir,n);
     float fresnel=.025+.975*pow(1.-clamp(abs(dot(n,viewDir)),0.,1.),5.);
     vec3 reflection=mix(uHorizon,sky,smoothstep(.0,.85,r.y));
     reflection+=uSunCol*pow(max(0.,dot(r,sunDir)),110.)*3.5;
     vec3 lamp=vec3(0.,3.9,p.y<0.?-9.65:3.85)-localPos;
     float glint=pow(max(0.,dot(r,normalize(mat3(modelMatrix)*lamp))),42.);
     reflection+=vec3(1.,.56,.23)*uLamp*glint*2.;
     float foam=smoothstep(.42,.83,grain+.16*edge)*smoothstep(.21,.85,wet);
     if(falling)foam=.25+.65*grain;
     vec3 col=mix(tint,reflection,.27+.73*fresnel);
     col=mix(col,uHorizon*1.2+uSunCol*.29+.035,foam)+flash*.65;
     gl_FragColor=vec4(col,mask*clamp(.13+.24*wet+.52*fresnel+.5*foam+.32*glint,0.,.94));
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }`
  }))
  film.visible=false;film.renderOrder=0;root.add(film)
  let previous=0
  return (t,light,rain=1,env=null,b=null,deckWater=true)=>{
   mark.visible=splash.visible=rain>.01
   uniforms.clock.value=t;uniforms.flash.value=light;uniforms.rain.value=rain
   uniforms.uNight.value=env?.night??0;uniforms.uLamp.value=env?.lamp??1;uniforms.uWind.value=env?.windScale??1
   if(env?.sunCol)uniforms.uSunCol.value.copy(env.sunCol)
   if(env?.horizon)uniforms.uHorizon.value.copy(env.horizon)

   const dt=Math.min(.12,t-previous);previous=t
   if(!deckWater||!b||b.flip){film.visible=false;water.load.value=0;return}
   const amount=Math.min(1,Math.max(rain*.18,b.impact*.85+Math.max(0,b.bow-.6)*.43))
   water.load.value+=(amount-water.load.value)*(1-Math.exp(-dt*(amount>water.load.value?9:.86)))
   film.visible=water.load.value>.035
   if(!film.visible)return
   water.slope.value.set(Math.sin(b.roll)*3,-Math.sin(b.pitch)*3)
   water.flow.value.addScaledVector(water.slope.value,-dt*.28)
   water.sky.value.copy(env.skyTop);water.tint.value.copy(env.waterLit)
   water.sunDir.value.copy(env.sunDir)
  }
}

function fittings(g){
 const rope=0x9c8460
 // Weatherproof engine uptakes, outlet and grab ladder
 tube(g,steel,[-1.58,1.41,3.43],[-1.58,5.84,3.43],.158)
 tube(g,black,[-1.58,5.78,3.43],[-1.58,6.24,3.58],.112)
 tube(g,rubber,[-1.58,6.24,3.58],[-1.58,6.25,3.583],.097)
 for(let y of [2.31,3.58,4.97,5.64]){
  tube(g,dark,[-1.58,y,3.43],[-1.58,y+.07,3.43],.18)
  box(g,steel,-1.58,y,3.24,.105,.1,.36)
 }
 for(let x of [.96,1.4])tube(g,steel,[x,1.44,3.48],[x,5.67,3.48],.029)
 for(let i=0;i<12;i++)tube(g,steel,[.96,1.71+i*.318,3.48],[1.4,1.71+i*.318,3.48],.026)
 for(let y of [2.7,3.95])box(g,steel,-.475,y,3.252,.19,.095,.04)
 // Flanged supports and hauling blocks, each with a suspended cable
 for(let s of [-1,1]){
  for(let z of [6.33,8.37]){
   box(g,dark,2.42*s,1.53,z,.49,.14,.54)
   tube(g,steel,[2.42*s,1.54,z],[2.42*s,1.82,z],.18,.152)
   for(let a of [-1,1])box(g,steel,2.42*s+a*.177,1.611,z,.058,.042,.056)
  }
  tube(g,steel,[2.21*s,4.46,7.23],[1.42*s,5.34,7.5],.067)
  tube(g,steel,[s*1.6,5.34,7.5],[s*1.9,5.34,7.5],.181)
  ring(g,steel,1.7*s,4.99,7.48,.161,.046)
  tube(g,black,[1.7*s,5.31,7.5],[1.7*s,5.06,7.5],.061)
  tube(g,rope,[1.7*s,4.84,7.5],[1.44*s,1.62,7.11],.023)
  box(g,dark,2.36*s,1.76,8.84,.135,.74,.28)
  for(let y of [.48,.62,.76,.9,1.04])box(g,paint,1.94*s,y,9.022,.15,.025,.025)
  // Chocks and freespool handles
  tube(g,steel,[s*.97,1.71,5.25],[s*.97,2.66,5.25],.058)
  box(g,dark,1.17*s,1.5,5.24,.57,.11,1.84)
  for(let i=0;i<6;i++){
   const angle=tau*i/6
   tube(g,steel,[1.22*s,2.04,5.25],[1.22*s,2.04+.56*Math.sin(angle),5.25+.56*Math.cos(angle)],.029)
  }
  // Coiled rope on cleats and floats
  for(let n=0;n<9;n++){
   let coil=ring(g,rope,1.45*s+.03*Math.sin(n),1.509+.046*n,7.03,.403+n*.006,.036)
   coil.rotation.x=Math.PI*.5+.043*Math.cos(n)
   coil.scale.x=.73
  }
  for(let i=0;i<3;i++){
   const x=s*(1.22+i*.269)
   mesh(g,new T.SphereGeometry(.148,12,7),i===1?paint:0xdf7128,x,1.62,7.82+.12*Math.cos(i))
  }
 }
 // Recessed deck service cover
 box(g,rubber,0,1.493,7.39,1.78,.042,1.49)
 box(g,deckFinish,0,1.524,7.39,1.69,.042,1.4)
 for(let s of [-1,1]){
  box(g,steel,s*.65,1.56,7.32,.09,.041,.36)
  box(g,black,s*.65,1.583,7.32,.04,.016,.21)
 }
}
function contactShadows(g){
 const {ctx,map}=panel(128,128)
 const grad=ctx.createRadialGradient(64,64,4,64,64,64)
 grad.addColorStop(0,'#000000e6');grad.addColorStop(.55,'#0000009b');grad.addColorStop(1,'#00000000')
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 const mat=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,toneMapped:false})
 function shadow(x,y,z,w,h){
  const m=screen(g,mat,x,y,z,w,h)
  m.rotation.x=-tau/4
 }
 shadow(0,1.464,5.31,4.66,2.96)
 shadow(0,1.444,3.16,6.34,1.45)
 shadow(0,1.765,-6.8,1.9,1.5)
 for(let s of [-1,1]){
  shadow(s*1.48,1.491,7.1,1.6,1.57)
  shadow(s*2.31,1.464,6.32,1.13,1.18)
  shadow(s*2.31,1.488,8.37,1.15,1.15)
  shadow(s*2.0,1.435,4.47,1.45,2.85)
  shadow(s*1.56,1.655,-5.4,1.35,1.35)
  shadow(s*1.05,3.45,-1.65,1.34,.91)
 }
}
function bridgeFittings(g){
 // An overhead VHF microphone and helical lead close to the port mullion
 const radio=group(g,-1.25,4.09,-2.57)
 radio.rotation.z=-.09
 box(radio,steel,0,.05,-.147,.079,.196,.284)
 box(radio,black,0,0,0,.173,.3,.099)
 box(radio,dark,0,0,.048,.155,.277,.038)
 box(radio,rubber,0,.012,.071,.137,.106,.018)
 label(radio,'VHF',0,.097,.07,.092,.035)
 for(let i=0;i<5;i++)box(radio,steel,0,-.025+i*.017,.084,.113,.004,.008)
 box(radio,trim,-.09,.042,0,.018,.075,.073)
 for(let s of [-1,1])box(radio,black,.037*s,-.094,.073,.049,.048,.014)
 tube(g,rubber,[-1.27,4.22,-2.56],[-1.29,4.34,-2.56],.019,.012)
 const points=[]
 for(let k=0;k<145;k++){
  const a=tau*k/9
  points.push(new T.Vector3(-1.29+.031*Math.cos(a),4.34+.0031*k,-2.56+.031*Math.sin(a)))
 }
 mesh(g,new T.TubeGeometry(new T.CatmullRomCurve3(points),160,.009,5,false),black,0,0,0)
 // Hinged steel window clips with a rubber seal
 for(let s of [-1,1]){
  for(let x of [1.188,1.292])box(g,rubber,x*s,4,-2.88,.016,1.53,.045)
  for(let y of [3.36,4.56]){
   box(g,steel,s*1.248,y,-2.855,.134,.063,.032)
   tube(g,black,[s*1.248,y,-2.831],[s*1.248,y,-2.813],.024,.024,6)
  }

 }
}
function cabin(g){
 box(g,paint,0,1.91,0,4.62,1.18,6.24)
 box(g,dark,0,2.51,0,4.48,.12,6.12)
 box(g,dark,0,4.99,0,5.08,.25,6.68)
 box(g,paint,0,5.12,0,5.12,.14,6.7)
 box(g,trim,0,5.22,0,5.13,.07,6.72)
 // Roof seams, inspection hatch and raised hatch dogs
 for(let j=-4;j<=4;j++)box(g,trim,j*.555,5.258,0,.031,.038,6.59)
 box(g,dark,0,5.292,1.94,1.49,.08,1.19)
 box(g,steel,0,5.344,1.94,1.37,.044,1.09)
 for(let x of [-.52,.52])box(g,black,x,5.39,1.93,.056,.069,.33)
 for(let s of [-1,1]){
  for(let z of [-3,-1,1,3]){
   box(g,paint,2.22*s,4,z,.18,1.92,.16)
   box(g,dark,2.14*s,4,z,.07,1.9,.23)
  }
  for(let z of [-3,3]){
   box(g,dark,0,2.84,z,4.56,.76,.23)
   box(g,dark,0,4.79,z,4.65,.19,.22)
   box(g,black,s*1.24,4,z,.137,1.68,.19)
   box(g,steel,s*1.24,4,z-Math.sign(z)*.1,.064,1.64,.022)
   for(let y of [3.33,4.02,4.67])box(g,dark,s*1.24,y,z-Math.sign(z)*.114,.034,.034,.012)
  }
  for(let y of [4.79,3.19])box(g,dark,s*2.2,y,0,.21,.14,6.1)
  box(g,dark,s*2.2,2.82,0,.17,.7,6.13)
  box(g,paint,s*2.42,5.39,-1.9,.24,.28,.46)
  box(g,plain(s===1?0x42ffb7:0xff402b),s*2.42,5.48,-1.9,.26,.14,.48)
  box(g,black,s*1.7,4.82,3.34,.96,.17,.22)
  box(g,plain(0xffce80),s*1.7,4.8,3.46,.86,.108,.024)
  for(let j=0;j<5;j++)box(g,dark,s*1.7+j*.16-.32,4.8,3.483,.019,.139,.021)
  // Stainless grab rails on either side of the wheelhouse entrance
  tube(g,steel,[s*.658,2.07,3.38],[s*.658,3.95,3.38],.029)
  for(let y of [2.08,3.92])tube(g,steel,[s*.658,y,3.08],[s*.658,y,3.38],.033)
  tube(g,steel,[s*1.55,5.22,1],[s*1.68,8.1,1],.046,.011)
  tube(g,dark,[s*1.55,5.22,1],[s*1.59,5.95,1],.082,.072)
  box(g,black,s*1.76,3.29,-.13,.72,.21,1.5)
  box(g,dark,s*1.76,3.54,.55,.72,.7,.17)
 }
 box(g,paint,0,3.02,3.14,1,2.58,.18)
 box(g,black,0,3.55,3.244,.78,.96,.04)
 box(g,0x294355,0,3.55,3.28,.69,.85,.03)
 box(g,black,.364,2.68,3.26,.084,.23,.05)
 box(g,steel,.31,2.68,3.31,.19,.04,.054)
 box(g,dark,0,4,2.86,1.17,1.67,.19)
 label(g,'ARUNIKA   /   07',0,4.24,2.97,.88,.14)
 for(let x of [-1.6,1.6]){
  box(g,black,x,3.67,2.77,.63,.53,.23)
  for(let i=0;i<6;i++)box(g,steel,x,3.51+i*.066,2.64,.56,.024,.04)
 }
 tube(g,paint,[0,5.18,.28],[0,8.33,.28],.17,.08)
 tube(g,dark,[0,8.3,.28],[0,9.14,.28],.038)
 tube(g,plain(0xffcb85),[0,8.34,.28],[0,8.52,.28],.111)
 box(g,steel,0,6.65,.28,3.26,.12,.23)
 for(let s of [-1,1]){
  tube(g,paint,[0,5.56,.28],[s*1.35,6.65,.28],.054)
  tube(g,dark,[s*1.34,6.65,.28],[s*1.34,7.53,.28],.03)
  tube(g,black,[s*.62,6.68,.28],[s*.62,7.8,.28],.022)
  box(g,plain(0xffe9c2),s*1.14,6.75,.31,.33,.16,.24)
 }
 tube(g,paint,[0,5.2,-1.61],[0,5.73,-1.61],.27)
 box(g,paint,0,5.84,-1.61,2.25,.2,.34)
 box(g,trim,0,5.83,-1.61,2.27,.042,.36)
}

function ensign(root){
 const {ctx,map}=panel(64,40)
 map.colorSpace=T.SRGBColorSpace
 ctx.fillStyle='#d73621';ctx.fillRect(0,0,64,20)
 ctx.fillStyle='#e6e2ce';ctx.fillRect(0,20,64,20)
 map.needsUpdate=true
 const geo=new T.PlaneGeometry(.96,.60,12,4)
 geo.translate(.48,0,0)
 const base=Float32Array.from(geo.attributes.position.array)
 const mat=new T.MeshStandardMaterial({map,side:T.DoubleSide,roughness:.74,metalness:.02})
 const pivot=group(root,.04,7.81,.28)
 const flag=new T.Mesh(geo,mat)
 flag.castShadow=false
 pivot.add(flag)
 return (t,b,windScale=1)=>{
  const w=Math.max(.08,windScale),sy=Math.sin(b.yaw),cy=Math.cos(b.yaw)
  const locX=(5.2*cy-6.4*sy)*w-(b.sway||0)
  const locZ=(5.2*sy+6.4*cy)*w+b.speed
  const spd=Math.hypot(locX,locZ)
  const targetRot=spd>.2?Math.atan2(-locZ,locX):0
  const dRot=Math.atan2(Math.sin(targetRot-pivot.rotation.y),Math.cos(targetRot-pivot.rotation.y))
  pivot.rotation.y+=dRot*.18
  const eff=Math.min(1.4,spd/8.5)
  const freq=3.8+12.5*eff,amp=.025+.115*eff,droop=.18*(1-Math.min(1,eff))
  const pos=geo.attributes.position
  for(let i=0;i<pos.count;i++){
   const bx=base[i*3],by=base[i*3+1],u=bx/.96
   const wave=Math.sin(u*5.4-t*freq)+.38*Math.sin(u*11.2-t*freq*1.65+by*2.5)
   pos.setXYZ(i,bx*(1-.04*eff*wave*wave),by-droop*u*u,amp*u*Math.pow(u,.25)*wave)
  }
  pos.needsUpdate=true
  geo.computeVertexNormals()
 }
}

function instruments(c,b){
 c.fillStyle='#07151c';c.fillRect(0,0,1024,384)
 const text=(v,x,y,size,col='#cbf6ed')=>{
  c.fillStyle=col;c.font='bold '+size+'px monospace';c.textAlign='center';c.fillText(v,x,y)
 }
 let heading=Math.round((-b.yaw*180/Math.PI%360+360)%360)%360
 for(let i=0;i<2;i++){
  let x=169+i*686
  c.save();c.translate(x,182)
  for(let [r,col] of [[159,'#55616a'],[151,'#080e14'],[142,'#1b2b32'],[138,'#101b23']]){
   c.fillStyle=col;c.beginPath();c.arc(0,0,r,0,tau);c.fill()
  }
  for(let j=0;j<=50;j++){
   c.save();c.rotate(-2.35+j*.094);c.fillStyle=j>42?'#ff693e':'#d5ecea'
   c.fillRect(-1,-131,j%5?2:4,j%5?9:20)
   c.restore()
   let a=j*.094-2.35
   if(!(j%5))text(j*(i?.5: .4),Math.sin(a)*96,-Math.cos(a)*96+7,19)
  }
  let v=i?(1.1+Math.abs(b.throttle)*3.35):Math.abs(b.speed*1.94384)/5
  text(i?'RPM × 100':'KNOT',0,77,18)
  c.rotate(-2.35+v*(i?.94:1.175));c.fillStyle='#ff7333';c.fillRect(-3,-116,6,146)
  c.beginPath();c.arc(0,0,15,0,tau);c.fillStyle='#aab9ae';c.fill()
  c.restore()
 }
 text('HALUAN',512,60,23,'#7facae')
 text(String(heading).padStart(3,'0')+'°',512,136,74,'#ffc470')
 text((b.speed*1.944).toFixed(1)+' kn',512,192,37)
 text('GAS   '+Math.round(b.throttle*100)+'%',512,242,28)
 for(let i=0;i<31;i++){
  c.fillStyle=(i-15)*b.rudder>=0 && Math.abs(i-15)<=Math.abs(b.rudder)*15?'#ffa357':'#315055'
  c.fillRect(360+i*10,286,6,i===15?26:16)
 }
}
function sonar(c,t,label='BADAI',b=null,ev=null){
 c.fillStyle='#071b21';c.fillRect(0,0,512,320)
 c.save();c.translate(168,161)
 c.strokeStyle='#26514a';c.lineWidth=1.8
 for(let i=1;i<=4;i++){c.beginPath();c.arc(0,0,i*36,0,tau);c.stroke()}
 for(let i=0;i<12;i++){c.rotate(tau/12);c.fillStyle='#284c48';c.fillRect(0,0,1,145);c.fillRect(-1,136,3,9)}
 for(let i=0;i<460;i++){
  let r=14+98*Math.sin(i*267.55)**2
  c.fillStyle=i%4?'#368064':'#aeeb90'
  c.fillRect(Math.sin(i)*r,Math.cos(i)*r,1.8,2)
 }
 c.rotate(t*1.5)
 for(let j=0;j<64;j++){
  c.rotate(.014);c.fillStyle='rgba(78,251,161,'+j*.004+')';c.fillRect(-1,-143,2,143)
 }
 c.fillStyle='#83ffc3';c.fillRect(-1,-146,2,146);c.restore()
 const hasEv=b&&ev&&ev.type>0&&ev.amp>.02
 if(hasEv){
  c.save();c.translate(168,161)
  c.beginPath();c.arc(0,0,141,0,tau);c.clip()
  const dx=ev.cx-b.x,dz=ev.cz-b.z,s=Math.sin(b.yaw),co=Math.cos(b.yaw)
  const relR=dx*co-dz*s,relF=-dx*s-dz*co
  const scale=136/260,pulse=.55+.45*Math.sin(t*7)
  let px=relR*scale,py=-relF*scale
  if(ev.type===1){
   const dR=ev.dx*co-ev.dz*s,dF=-ev.dx*s-ev.dz*co
   const tx=-dF,ty=-dR
   c.strokeStyle='rgba(255,148,72,'+(pulse*.88)+')'
   c.lineWidth=14
   c.beginPath()
   c.moveTo(px-tx*180,py-ty*180)
   c.lineTo(px+tx*180,py+ty*180)
   c.stroke()
   c.strokeStyle='#ffd6a3'
   c.lineWidth=3.5
   c.stroke()
  }else{
   const mag=Math.hypot(px,py)
   if(mag>134){px*=134/mag;py*=134/mag}
   c.strokeStyle='rgba(255,104,76,'+(pulse*.9)+')'
   c.lineWidth=3
   c.beginPath();c.arc(px,py,9+5*pulse,0,tau);c.stroke()
   c.fillStyle='#ffe2bd'
   c.beginPath();c.arc(px,py,4.5,0,tau);c.fill()
  }
  c.restore()
 }
 c.textAlign='left';c.font='bold 18px monospace'
 const evRow=hasEv?(ev.type===1?'TSUNAMI':'PUSARAN'):'GAIN 72'
 const distRow=hasEv?Math.round(ev.dist)+' M':'LAUT 48'
 for(let [i,s] of ['RADAR','0.75 NM',label,'AUTO',evRow,distRow].entries()){
  c.fillStyle=hasEv&&i>=4?'#ff864b':(i%2?'#f9be62':'#71d8ac')
  c.fillText(s,344,43+i*36)
 }
 for(let i=0;i<78;i++){
  c.fillStyle=i<62?'#7ff0ba':'#407e75';c.fillRect(343+i*1.8,298,1, -22-19*Math.sin(i*58.4+t))
 }
}
function lampHalos(root){
 const {ctx,map}=panel(128,128)
 const grad=ctx.createRadialGradient(64,64,0,64,64,64)
 for(let [offset,color] of [[0,'#ffffffff'],[.13,'#ffffff87'],[.4,'#ffffff34'],[1,'#ffffff00']])grad.addColorStop(offset,color)
 ctx.fillStyle=grad;ctx.fillRect(0,0,128,128)
 const sprites=[]
 function halo(x,y,z,w,h,color){
  const m=new T.SpriteMaterial({map,color,blending:T.AdditiveBlending,depthWrite:false,opacity:.74,toneMapped:false})
  const light=new T.Sprite(m)
  light.position.set(x,y,z);light.scale.set(w,h,1)
  root.add(light);sprites.push(light)
 }
 halo(0,3.95,-9.74,.88,.88,0xffbd69)
 halo(0,8.45,.37,.82,.82,0xff995e)
 for(let s of [-1,1]){
  halo(1.70*s,4.81,3.53,2.8,1.3,0xffac4f)
  halo(2.42*s,5.54,-1.58,.95,.94,s===1?0x48ffd1:0xff3720)
 }
 return lamp=>{for(const sp of sprites){sp.visible=lamp>.02;sp.material.opacity=.74*lamp}}
}
export function boat(scene,feeds,renderer,small=false){
 if(renderer.extensions.has("EXT_color_buffer_float"))environment(scene,renderer)
 const root=group(scene),g=group(root)
 const rainOnDeck=deckRain(root,small)
 hull(g);cabin(g);fittings(g);bridgeFittings(g);contactShadows(g)
 const updateFlag=ensign(root)
 const setHalos=lampHalos(root)
 const gauges=panel(1024,384),radar=panel(512,320)
 box(g,dark,0,2.91,-1.72,4.36,.98,.6)
 box(g,black,0,3.408,-1.72,4.4,.08,.71)
 box(g,0x955c34,0,3.414,-1.36,4.43,.043,.026)
 box(g,rubber,0,3.098,-1.395,1.05,.57,.147)
 screen(g,gauges.mat,0,3.207,-1.316,.99,.374)
 // Recessed vents, teak edging and fasteners on the instrument console
 for(let i=-14;i<=14;i++){
  box(g,rubber,i*.032,3.449,-1.85,.017,.003,.185)
  box(g,steel,i*.032,3.452,-1.755,.017,.003,.005)
 }
 for(let x of [-.457,-.205,.205,.457]){
  tube(g,steel,[x,3.414,-1.345],[x,3.414,-1.337],.009)
  box(g,dark,x,3.414,-1.331,.013,.002,.005)
 }
 for(let y of [3.39,3.437])box(g,steel,0,y,-1.347,4.42,.004,.005)
 label(g,'KM ARUNIKA     /     07',0,3.414,-1.34,.29,.039,'#d4cab6','#342a26')
 const targets=[],cctvMats=[]
 for(let s of [-1,1]){
  const x=s*1.05
  box(g,black,x,3.531,-1.34,1.01,.026,.2)
  box(g,steel,x,3.539,-1.237,.98,.004,.006)
  for(let j of [-1,1]){
   const left=x+j*.463
   for(let y of [2.91,3.475]){
    tube(g,steel,[left,y,-1.32],[left,y,-1.302],.012)
    box(g,dark,left,y,-1.299,.016,.003,.005)
   }
   tube(g,steel,[x+.418*j,2.875,-1.32],[x+.418*j,2.875,-1.294],.033)
   tube(g,black,[x+.418*j,2.875,-1.294],[x+.418*j,2.875,-1.26],.028)
   box(g,paint,x+.418*j,2.891,-1.257,.004,.019,.007)
  }
  box(g,black,x,3.185,-1.452,.977,.683,.268)
  box(g,steel,x,3.2,-1.311,.916,.591,.02)
  box(g,rubber,x,3.2,-1.30,.9,.578,.014)
  if(s<0)screen(g,radar.mat,x,3.203,-1.29,.865,.547)
  else for(let i=0;i<4;i++){
   let cx=x+(i%2-.5)*.439,cy=3.195+(i<2?.138:-.138)
   const cm=cctvMaterial(feeds[i].texture,i,false)
   cctvMats.push(cm)
   let m=screen(root,cm,cx,cy,-1.288,.431,.269)
   m.userData.index=i;targets.push(m)
   label(g,['01 DEPAN','02 BELAKANG','03 KIRI','04 KANAN'][i],cx-.103,cy+.109,-1.285,.205,.045)
  }
  for(let j=0;j<10;j++){
   let a=j*.075
   box(g,j===9?plain(0x6bffbc):steel,x-.34+a,2.878,-1.306,.044,.016,.024)
  }
  for(let i=0;i<3;i++)for(let j=0;j<6;j++){
   box(g,black,s*(1.67+i*.144),3.33-j*.107,-1.363,.103,.08,.104)
   box(g,plain(j%3?0x62c9c0:0xff8834),s*(1.67+i*.144),3.35-j*.107,-1.309,.058,.009,.012)
  }
 }
 // Upper radio bank and compass
 const clockPanel=panel(512,96),wxPanel=panel(512,96)
 let lastTime='',lastAuto
 box(g,plain(0xa34b16),0,4.68,-1.15,4.45,.009,.024)
 box(g,black,0,4.83,-1.53,4.5,.30,.77)
 for(let i=-2;i<=2;i++){
  box(g,dark,i*.79,4.79,-1.12,.73,.244,.079)
  if(i===2||i===-1)screen(g,(i===2?clockPanel:wxPanel).mat,i*.79,4.79,-1.07,.438,.115)
  else label(g,['VHF   16','KM   ARUNIKA','CH   09'][i===-2?0:i+1],i*.79,4.79,-1.07,.438,.115,i?'#f6ac56':'#e0e6e7','#061218')
  for(let s of [-1,1])tube(g,black,[i*.79+.296*s,4.79,-1.1],[i*.79+.296*s,4.79,-1.02],.057)
 }
 tube(g,black,[0,2.73,-1.4],[0,2.73,-.96],.113)
 const wheel=group(root,0,2.75,-1.02)
 wheel.rotation.x=-.45
 ring(wheel,0x392419,0,0,0,.364,.039)
 ring(wheel,steel,0,0,0,.331,.009)
 ring(wheel,steel,0,0,.036,.364,.004)
 for(let i=0;i<5;i++){
  let a=i*tau/5
  tube(wheel,steel,[0,0,0],[.355*Math.sin(a),.355*Math.cos(a),0],.024,.014)
  for(let j of [-1,1]){
   const q=a+j*.109
   ring(wheel,steel,.364*Math.sin(q),.364*Math.cos(q),0,.039,.004).rotation.set(0,Math.PI/2,-q,'ZYX')
  }
 }
 tube(wheel,steel,[0,0,-.05],[0,0,.06],.103,.093,28)
 tube(wheel,black,[0,0,.06],[0,0,.073],.074,.073,28)
 box(wheel,trim,0,.363,0,.039,.083,.082)
 const wipers=[]
 for(let s of [-1,1]){
  const w=group(root,s*.89,3.217,-2.84)
  wipers.push(w)
  tube(w,black,[0,0,0],[0,1.32,0],.017,.011)
  box(w,rubber,0,1.07,0,.038,.79,.04)
  box(w,steel,.013,1.07,.022,.008,.68,.011)
  tube(g,black,[s*.89,3.225,-2.92],[s*.89,3.225,-2.77],.068)
 }
 bake(g)
 const prop=group(root,0,-1.72,9.38)
 tube(prop,0xb8843b,[0,0,-.10],[0,0,.16],.13,.09,16)
 for(let i=0;i<3;i++){
  const blade=group(prop,0,0,0)
  blade.rotation.z=i*tau/3
  const tilt=group(blade,0,.29,0)
  tilt.rotation.y=.52
  box(tilt,0xb8843b,0,0,0,.22,.46,.028)
 }
 const rudderBlade=group(root,0,-1.62,10.02)
 tube(rudderBlade,steel,[0,.55,0],[0,-.65,0],.058,.052,12)
 box(rudderBlade,0x962f22,0,-.12,.14,.10,1.08,.74)
 let last=-1,lastT=0,soak=0,wiperMix=1,lastLabel='BADAI',lastEv=0
 return {root,targets,rainOnDeck,update(b,light=0,env,ev=null,cctv=null){
  const time=env?.clock??'06.00',automatic=env?.autoWeather??true
  if(lastTime!==time){
   lastTime=time
   drawLabel(clockPanel,time.replace('.',' : '),'#f6ac56','#061218')
  }
  if(lastAuto!==automatic){
   lastAuto=automatic
   drawLabel(wxPanel,automatic?'AUTO   WX':'MAN   WX','#f6ac56','#061218')
  }
  const dt=Math.min(.12,Math.max(0,b.t-lastT));lastT=b.t
  soak=Math.max(soak*Math.exp(-dt*.16),Math.min(1,b.impact*1.45+Math.max(0,b.bow-.1)*.95+Math.max(0,Math.abs(b.roll)-.3)*.8))
  const rainWet=env?.wetness??1,lamp=env?.lamp??1,envBase=env?.envIntensity??.42,rain=env?.rain??1,sub=env?.submerge??0
  const label=env?.label??'BADAI',wiperOn=env?.wiper??(rainWet>.1||soak>.35?1:0)
  wetU.uTime.value=b.t
  wetU.uSplash.value=soak
  wetU.uRainWet.value=rainWet
  wetU.uLamp.value=lamp
  wetU.uSubmerge.value=sub
  wetU.uCaustic.value=sub*(1-(env?.night??0)*.85)*(1-(env?.cloudDark??1)*.45)
  wetU.uTilt.value.set(Math.sin(b.roll),Math.sin(b.pitch))
  wetU.uBoatInv.value.copy(root.matrixWorld).invert()
  prop.rotation.z+=dt*(b.throttle*18+b.speed*1.6)
  rudderBlade.rotation.y=-b.rudder*.62
  updateFlag(b.t,b,env?.windScale??1)
  if(cctv){
   for(let i=0;i<4;i++){
    const u=cctvMats[i].uniforms,st=cctv[i]
    u.uTime.value=b.t;u.uRain.value=rain;u.uWet.value=st.wet;u.uSplash.value=st.splash
    u.uBurstAge.value=st.burstAge;u.uBurstSeed.value.copy(st.burstSeed);u.uTilt.value=st.tilt
    u.uFlash.value=light;u.uNight.value=env?.night??0;u.uLamp.value=lamp
    if(env?.sunCol)u.uSunCol.value.copy(env.sunCol)
    if(env?.horizon)u.uHorizon.value.copy(env.horizon)
   }
  }
  setHalos(lamp)
  if(scene.environment)scene.environmentIntensity=envBase+light*.72+soak*.08
  const evType=ev?.type??0
  if(b.t-last>.09 || label!==lastLabel || evType!==lastEv){
   instruments(gauges.ctx,b);sonar(radar.ctx,b.t,label,b,ev)
   gauges.map.needsUpdate=radar.map.needsUpdate=true
   last=b.t;lastLabel=label;lastEv=evType
  }
  wheel.rotation.z=-b.rudder*2.6
  wiperMix+=(wiperOn-wiperMix)*(1-Math.exp(-dt*4.5))
  const sweep=Math.cos(b.t*3.9)*wiperMix+(1-wiperMix)
  wipers.forEach((w,i)=>w.rotation.z=(i?1:-1)*(-.34+.91*sweep))
 }}
}











