import * as T from './vendor/three.module.min.js'
import {wakeField} from './wake.js'
import {waves,sea,limitStart,limitRange,clamp} from './physics.mjs'
const shared=`
uniform float t,flash,waveScale,uRain,uWind,uCloudCover,uCloudDark,uFog,uFoam,uLamp,uNight,uSubmerge,uCamDepth,uDrift;
uniform vec3 uSunDir,uMoonDir,uSkyTop,uHorizon,uSunCol,uWaterDeep,uWaterLit;
uniform sampler2D tex;
varying vec3 wp;
float noise(vec2 uv){return texture2D(tex,uv/256.).r;}
float fb(vec2 p){
 return .52*noise(p)+.26*noise(p*2.13)+.14*noise(p*4.39)+.08*noise(p*9.2);
}
float fb2(vec2 p){return .65*noise(p)+.35*noise(p*2.37);}
vec2 shellUV(vec3 d,float alt){
 float r=64.,b=r*max(0.,d.y);
 return d.xz*(sqrt(b*b+2.*r*alt+alt*alt)-b);
}
float starHash(vec2 p){
 return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);
}
// Match Three's built-in material output. Offscreen feeds retain linear light.
vec4 sceneColor(vec3 radiance){
 radiance=max(vec3(0.),radiance);
 #ifdef TONE_MAPPING
  radiance=toneMapping(radiance);
 #endif
 return linearToOutputTexel(vec4(radiance,1.));
}
float solar(){return smoothstep(-.155,.09,uSunDir.y);}
float twilight(){return exp(-pow((uSunDir.y-.04)/.19,2.))*(1.-.82*uCloudDark);}
vec3 horizon(vec3 d){
 float mu=dot(d,uSunDir);
 float sol=solar(),tw=twilight();
 float sunGlow=pow(max(.0001,mu),5.5)*sol;
 float moonGlow=pow(max(.0001,dot(d,uMoonDir)),9.);
 vec3 col=uHorizon;
 col+=uSunCol*sunGlow*(.62-.42*uCloudDark);
 col+=vec3(.62,.23,.09)*tw*pow(max(.0001,mu*.5+.5),3.0)*.48*sol;
 col+=vec3(.19,.10,.18)*tw*pow(max(.0001,-mu),2.4)*.26*sol;
 col+=vec3(.022,.034,.054)*moonGlow*uNight*(1.-.75*uCloudDark);
 col+=flash*vec3(.68,.82,1.);
 return col;
}
vec3 skyBackdrop(vec3 d,bool detail){
 float h=clamp(d.y,.0001,1.);
 float mu=dot(d,uSunDir);
 float sol=solar(),tw=twilight();
 vec3 hor=horizon(d);
 vec3 midSky=mix(uSkyTop*vec3(1.15,1.34,1.18)+uHorizon*.22,uHorizon*.74+uSkyTop*.26,uCloudDark*.68);
 midSky+=vec3(.32,.14,.16)*tw*pow(max(.0001,mu*.5+.5),2.0)*.25;
 vec3 skyCol=mix(hor,midSky,smoothstep(0.,mix(.22,.40,uCloudDark),pow(h,.72)));
 skyCol=mix(skyCol,uSkyTop,pow(h,mix(.52,.82,uCloudDark)));
 float clearSky=1.-.84*uCloudDark;
 float mieBroad=pow(max(.0001,mu),10.)*.34*clearSky;
 float mieTight=pow(max(.0001,mu),88.)*.92*(1.-.90*uCloudDark);
 float disc=smoothstep(.9990,.99965,mu)*(1.-.96*uCloudDark)*(1.-uNight);
 skyCol+=uSunCol*(mieBroad+mieTight+disc*11.)*sol;
 if(uNight>.01){
  float mDot=dot(d,uMoonDir);
  float mClear=1.-.85*uCloudDark;
  float mHalo=pow(max(.0001,mDot),26.)*.085*mClear*uNight+pow(max(.0001,mDot),140.)*.22*mClear*uNight;
  float mDisc=smoothstep(.99905,.99965,mDot)*(1.-.92*uCloudDark)*uNight;
  float maria=detail&&mDisc>.01?mix(.76,1.04,noise(d.xz*190.+d.y*120.)):1.;
  skyCol+=vec3(.42,.56,.78)*mHalo+vec3(.92,.95,1.)*mDisc*maria*1.55;
  if(detail && d.y>.02){
   float stVis=uNight*(1.-.95*uCloudDark)*smoothstep(.02,.24,d.y);
   vec2 sp1=d.xz/(d.y+.36)*150.;
   vec2 id1=floor(sp1),gv1=fract(sp1)-.5;
   float s0=starHash(id1),s1=starHash(id1+19.3),s2=starHash(id1+47.1);
   float st1=step(.984,s0)*(1.-smoothstep(.035,.19,length(gv1-(vec2(s0,s1)-.5)*.48)));
   vec3 stCol=mix(vec3(1.,.86,.72),vec3(.74,.86,1.),s2);
   float tw1=.72+.28*sin(t*2.6+s1*42.);
   vec2 sp2=d.xz/(d.y+.36)*290.+31.7;
   vec2 id2=floor(sp2),gv2=fract(sp2)-.5;
   float f0=starHash(id2),f1=starHash(id2+11.7);
   float st2=step(.989,f0)*(1.-smoothstep(.03,.17,length(gv2-(vec2(f0,f1)-.5)*.45)));
   skyCol+=(stCol*st1*tw1*1.15+vec3(.72,.82,1.)*st2*.42)*stVis;
  }
 }
 return skyCol;
}
// Sculpted multi-octave FBM clouds with a heavy low storm scud layer in Hujan/Badai.
// Zero raymarch dither grain and 3-tap reflection path to preserve 60 FPS.
float cloudField(vec2 p,vec2 wind,bool detail,float covEff,float dark){
 if(!detail){
  float c1=fb2(p*.50);
  float c2=noise(p*1.60+(c1-.5)*.85+.2*wind);
  float d0=clamp(((c1*.68+c2*.32)-.31)/.38,0.,1.);
  float th=1.-covEff;
  return smoothstep(mix(.04,.48,th*th),mix(.44,.94,th),d0);
 }
 vec2 warp=vec2(noise(p*.72+4.1),noise(p*.72+vec2(37.4,19.2)))-.5;
 vec2 q=p+warp*.55;
 float macro=clamp((fb2(q*.50)-.31)/.38,0.,1.);
 float mid=clamp((fb2(q*1.85-wind*.35)-.31)/.38,0.,1.);
 float fine=clamp((fb2(q*5.8+vec2(macro,mid)*.6)-.29)/.42,0.,1.);
 float wisp=clamp((noise(q*14.-wind*.6)-.25)/.50,0.,1.);
 float base=macro*.58+mid*.28+fine*.14;
 float erode=(1.-fine)*.14+(1.-wisp)*.08;
 float th=1.-covEff;
 float lo=mix(.02,.48,th*th);
 float hi=mix(mix(.70,.36,dark),mix(.96,.76,dark),th);
 return smoothstep(lo,hi,base-erode*(1.-.62*covEff));
}
vec3 clouds(vec3 d,bool detail){
 float h=max(.001,d.y);
 vec3 sky=skyBackdrop(d,detail);
 vec2 wind=vec2(.045,-.12)*t*(.35+.65*uWind);
 float tw=twilight(),sol=solar();
 float covEff=clamp(uCloudCover+uCloudDark*.15,0.,1.);
 if(detail && uCloudDark<.84 && h>.015){
  vec2 cuv=shellUV(d,2.85)*vec2(.48,1.45)+wind*.85;
  float cw=noise(cuv*2.1)-.5;
  float cStr=clamp((fb2(cuv*vec2(4.2,1.15)+cw*.65)-.35)/.30,0.,1.);
  float cPatch=smoothstep(.38,.70,clamp((noise(cuv*.72+1.3)-.32)/.36,0.,1.));
  float cMask=smoothstep(.40,.88,cStr)*cPatch*smoothstep(.015,.22,h)*(1.-smoothstep(.48,.84,uCloudDark));
  vec3 cSun=mix(uHorizon*.85+uSunCol*.52,uSunCol*1.25+vec3(.36,.13,.17),tw)*(.38+.62*sol);
  sky=mix(sky,cSun+vec3(.045,.07,.12)*uNight,cMask*.32);
 }
 vec2 p=shellUV(d,mix(1.02,.76,uCloudDark))*mix(1.62,1.42,uCloudDark)+wind*2.0;
 float raw=cloudField(p,wind,detail,covEff,uCloudDark);
 float scud=0.;
 if(detail && uCloudDark>.20 && h>.004){
  vec2 pLow=shellUV(d,mix(.84,.44,uCloudDark))*1.55+wind*2.95;
  float s1=clamp((fb2(pLow*.60)-.31)/.38,0.,1.);
  float s2=clamp((noise(pLow*2.30+vec2(s1,-.5*s1)*1.05-wind*.55)-.26)/.48,0.,1.);
  scud=smoothstep(mix(.52,.18,uCloudDark),mix(.86,.58,uCloudDark),s1*.66+s2*.34)*smoothstep(.20,.65,uCloudDark);
 }
 float cloudline=smoothstep(.003,mix(.13,.045,uCloudDark),h);
 float cov=max(raw,scud*.92)*cloudline;
 if(cov<=.002)return sky;
 float mu=dot(d,uSunDir);
 float beer=.55,litEdge=.55,thickness=raw;
 if(detail){
  vec2 sunHor=length(uSunDir.xz)>.01?normalize(uSunDir.xz):vec2(.7,-.7);
  float stepLen=mix(.42,.85,1.-abs(uSunDir.y));
  vec2 pSun=p+sunHor*stepLen;
  float dSun=cloudField(pSun,wind,false,covEff,uCloudDark);
  float sunOcc=clamp((dSun-raw*.28)*mix(1.45,2.40,uCloudDark)+raw*mix(.48,.78,uCloudDark)+scud*.55,0.,1.9);
  beer=exp(-sunOcc*mix(1.45,2.55,uCloudDark));
  litEdge=clamp((raw-dSun)*2.1+.42-scud*.35,0.,1.);
  thickness=clamp(raw*.62+dSun*.26+scud*.46,0.,1.15);
 }else{
  litEdge=clamp(.36+.44*(mu*.5+.5)+(1.-raw)*.20,0.,1.);
  beer=exp(-raw*mix(1.00,2.10,uCloudDark));
 }
 float hg=.24+.64*pow(max(.0001,mu*.5+.5),3.5)+1.15*pow(max(.0001,mu),11.);
 float powder=1.-.62*exp(-raw*3.0);
 vec3 ambTop=mix(uSkyTop*.56+uHorizon*.48,uHorizon*.58+uSkyTop*.16,uCloudDark);
 vec3 ambBot=mix(uSkyTop*.30+uHorizon*.22+uWaterLit*.16,uSkyTop*.075+uHorizon*.070,uCloudDark);
 vec3 cloudCol=mix(ambBot,ambTop,clamp(litEdge*.62+(1.-thickness)*.36,0.,1.));
 vec3 directSun=uSunCol*mix(1.18,.26,uCloudDark)*sol;
 float directAmt=mix(.18,1.0,beer*litEdge)*(.68+.42*powder);
 float silver=hg*(1.-min(1.,thickness)*.72)*mix(.36,.13,uCloudDark)*sol;
 cloudCol+=directSun*(directAmt+silver);
 cloudCol+=vec3(.66,.22,.09)*tw*sol*(1.-min(1.,thickness)*.55)*(.28+.72*pow(max(.0001,mu*.5+.5),2.2))*.38;
 if(uNight>.01){
  float mDot=dot(d,uMoonDir);
  float mLit=.25+.75*pow(max(.0001,mDot*.5+.5),3.);
  float mSilver=pow(max(.0001,mDot),12.)*(1.-min(1.,thickness)*.7);
  cloudCol+=vec3(.16,.23,.35)*(mLit*.42+mSilver*.65)*uNight*(1.-.78*uCloudDark);
 }
 if(flash>.001){
  float fAng=floor(t*.35)*2.39996;
  vec2 fDir=vec2(cos(fAng),sin(fAng));
  float flashCell=.30+.70*pow(max(.0001,dot(normalize(d.xz+vec2(.0001)),fDir)*.5+.5),3.0);
  cloudCol+=flash*vec3(.82,.98,1.26)*flashCell*(.26+.92*(1.-scud*.62));
 }
 cloudCol=mix(horizon(d),cloudCol,smoothstep(.005,mix(.22,.10,uCloudDark),h));
 return mix(sky,cloudCol,cov);
}
vec3 underwaterAbyss(vec3 d){
 float dayVis=(1.-uNight)*mix(1.,.58,uCloudDark*.72);
 float depthAtt=exp(-uCamDepth*.028);
 vec3 abyss=mix(vec3(.001,.003,.006),vec3(.004,.022,.043),dayVis)*depthAtt;
 vec3 mid=mix(vec3(.002,.008,.014),vec3(.012,.068,.104),dayVis)*depthAtt;
 vec3 top=mix(vec3(.008,.022,.031),vec3(.088,.28,.32),dayVis)*depthAtt;
 vec3 c=mix(abyss,mid,smoothstep(-.52,.04,d.y));
 c=mix(c,top,smoothstep(.02,.56,d.y));
 vec3 lDir=uNight>.5?uMoonDir:uSunDir;
 vec3 raySrc=normalize(mix(vec3(0.,1.,0.),vec3(lDir.x,max(.18,lDir.y),lDir.z),.52));
 float glow=pow(max(.0001,dot(d,raySrc)),5.5);
 vec3 sunTint=mix(vec3(.21,.49,.55),uSunCol*.23+vec3(.14,.42,.48),.35);
 c+=sunTint*glow*(.21*dayVis+.022*uNight*(1.-.6*uCloudDark))*depthAtt+flash*vec3(.16,.36,.46)*(.45+.55*smoothstep(-.2,.6,d.y));
 return c;
}
`
const sky=`
void main(){
 vec3 d=normalize(wp-cameraPosition);
 vec3 c=clouds(d,true);
 if(uRain>.01 && d.y>-.02 && d.y<.24){
  vec2 dirH=length(d.xz)>.01?normalize(d.xz):vec2(0.,-1.);
  vec2 ruv=dirH*2.6+vec2(d.y*1.4-t*.045,d.y*2.8);
  float sh1=clamp((fb2(ruv)-.30)/.40,0.,1.);
  float sh2=clamp((noise(ruv*3.4-vec2(0.,t*.18))-.25)/.50,0.,1.);
  float curtain=smoothstep(.26,.82,sh1*.76+sh2*.24)*smoothstep(-.01,.035,d.y)*(1.-smoothstep(.04,.22,d.y));
  vec3 rainCol=mix(uSkyTop*.22+uHorizon*.44,uHorizon*.68,smoothstep(.0,.12,d.y))+flash*vec3(.30,.40,.52);
  c=mix(c,rainCol,uRain*curtain*.38);
 }
 c=mix(c,uWaterDeep*.7,1.-smoothstep(-.08,-.01,d.y));
 if(uSubmerge>.001)c=mix(c,underwaterAbyss(d),uSubmerge);
 gl_FragColor=sceneColor(c);
}`
const wakeGLSL=`
uniform float uWakeDeform,uThrottle,uWakeContact,uVel,uWakeSpan;
uniform vec2 uShipXZ,uShipYaw,uWakeCenter;
uniform vec3 uContact;
uniform sampler2D uTrack;
vec4 historyAt(vec2 p){
 vec2 uv=(p-uWakeCenter)/uWakeSpan;
 float edge=max(abs(uv.x),abs(uv.y));
 if(edge>=.5)return vec4(0.);
 return texture2D(uTrack,uv+.5)*(1.-smoothstep(.39,.49,edge));
}
// Local water displacement ends at the hull. The rest lives in world space.
vec3 nearWake(vec2 p,float time){
 vec2 rel=p-uShipXZ;
 vec2 q=vec2(rel.x*uShipYaw.y-rel.y*uShipYaw.x,dot(rel,uShipYaw));
 if(abs(q.x)>10.||abs(q.y)>17.)return vec3(0.);
 float fw=clamp(uVel/7.,0.,1.2),rv=clamp(-uVel/4.6,0.,1.);
 float x=abs(q.x),z=q.y;
 float halfBeam=3.03*(1.-pow(clamp((-z-3.)/7.2,0.,1.),2.7))-.46*smoothstep(7.,9.,z);
 float edge=x-halfBeam;
 float fore=smoothstep(-10.8,-9.6,z)*(1.-smoothstep(-6.8,-2.4,z));
 float aft=smoothstep(5.,8.2,z)*(1.-smoothstep(9.1,11.9,z));
 float bow=fore*(fw*uContact.x+uContact.z*.87);
 float stern=aft*rv*uContact.y;
 float crest=edge-.18-.24*fore;
 float trough=crest-1.35;
 float lift=(bow+stern)*(.45*exp(-crest*crest*1.6)-.13*exp(-trough*trough*1.3));
 float sides=smoothstep(-9.,-5.,z)*(1.-smoothstep(7.,9.,z));
 float along=sides*mix(uContact.x,uContact.y,smoothstep(-6.,8.,z));
 float foam=(bow+stern)*exp(-crest*crest*2.7)+along*(fw+.76*rv)*.36*exp(-edge*edge*3.);
 float jet=exp(-q.x*q.x*.56-(z-10.)*(z-10.)*.65)*abs(uThrottle)*uContact.y;
 lift+=jet*(.12+.12*sin(z*2.8-time*6.2)*cos(q.x*3.+time*2.));
 return vec3(lift,foam,jet);
}
float wakeHeight(vec2 p,float time){
 vec4 w=historyAt(p);
 return nearWake(p,time).x+.39*(w.b-w.a);
}
`
const eventGLSL=`
uniform float uEvType,uEvAmp,uEvHeight;
uniform vec2 uEvPos,uEvDir;
vec3 eventData(vec2 wpXZ,float time){
 if(uEvType<.5||uEvAmp<=.002)return vec3(0.);
 vec2 r=wpXZ-uEvPos;
 if(uEvType<1.5){
  float s=dot(r,uEvDir);
  if(s<-160.||s>160.)return vec3(0.);
  float u=-r.x*uEvDir.y+r.y*uEvDir.x;
  float lat=exp(-(u*u)/78400.);
  if(lat<.005)return vec3(0.);
  float w=s>0.?20.:36.;
  float wall=exp(-(s*s)/(w*w));
  float rip=1.+.06*sin(u*.045+time*.7)+.04*cos(u*.11-time*1.1);
  float tr=-.23*exp(-((s-36.)*(s-36.))/441.);
  float dh=uEvAmp*uEvHeight*lat*(wall*rip+tr);
  float lip=exp(-((s-4.)*(s-4.))/56.)*lat*uEvAmp*.76;
  float trail=exp(-((s+12.)*(s+12.))/240.)*lat*uEvAmp*.24;
  return vec3(dh,lip+trail,0.);
 }
 float r2=dot(r,r);
 if(r2>8100.)return vec3(0.);
 float d=sqrt(r2);
 float funnel=-uEvHeight*exp(-r2/361.);
 float rim=.95*exp(-pow((d-25.)/10.,2.));
 float ang=atan(r.y,r.x+(d<.01?.00001:0.));
 float spWave=sin(4.*ang+d*.36-time*2.8);
 float spiral=.42*spWave*exp(-d/32.)*smoothstep(2.5,11.,d);
 float spFoam=pow(.5+.5*spWave,2.2)*exp(-d/29.)*smoothstep(3.5,10.5,d)*uEvAmp*1.15;
 float eye=exp(-r2/110.)*uEvAmp;
 return vec3(uEvAmp*(funnel+rim+spiral),spFoam,eye);
}
`
const vertex=`
uniform float t,g,waveScale;
varying vec3 wp;
varying vec3 N;
varying float froth;
varying float breaker;

void main(){
 vec3 p=(modelMatrix*vec4(position,1.)).xyz;
 vec2 slope=vec2(0.);
 float peak=0.;
 float spill=0.;
 ${waves.map(([x,z,w,a,b,shape],i)=>`{
 vec2 k=vec2(${x},${z});
 float h=dot(p.xz,k)-t*${w}+${b.toFixed(3)};
 float s=sin(h), amp=${a}*waveScale*${i<3?'g':'1.'};
 p.y+=amp*(s+${shape}*(2.*s*s-1.));
 slope+=amp*k*cos(h)*(1.+${4*shape}*s);
 peak+=amp*length(k)*(s+${2*shape}*s*s);
 ${i===2?`
 // Same soft crest limit as sea(). The derivative is scale cubed.
 float extra=max(0.,p.y-${limitStart.toFixed(2)});
 float scale=inversesqrt(1.+pow(extra/${limitRange},2.));
 p.y+=extra*(scale-1.);
 slope*=scale*scale*scale;
 spill=smoothstep(.05,1.7,extra);
 `:''}
 ${i===4?`
 // Evaluate crest steepness before adding the short capillary detail.
 float steep=length(slope);
 float lip=smoothstep(.03,.32,peak);
 breaker=max(spill,lip*smoothstep(.18,.43,steep+.42*max(0.,peak)));
 `:''}
 }`).join('')}
 wp=p;
 if(uWakeDeform>.5){
  float base=wakeHeight(p.xz,t);
  float dx=wakeHeight(p.xz+vec2(.38,0.),t);
  float dz=wakeHeight(p.xz+vec2(0.,.38),t);
  wp.y+=base;
  slope+=vec2(dx-base,dz-base)/.38;
 }
 if(uEvType>.5&&uEvAmp>.002){
  vec3 e0=eventData(p.xz,t);
  vec3 ex=eventData(p.xz+vec2(.75,0.),t);
  vec3 ez=eventData(p.xz+vec2(0.,.75),t);
  wp.y+=e0.x;
  slope+=vec2((ex.x-e0.x)/.75,(ez.x-e0.x)/.75);
  breaker=max(breaker,clamp(e0.y*.85,0.,1.));
  peak+=clamp(e0.y*.6,0.,1.);
 }
 N=vec3(-slope.x,1.,-slope.y);
 froth=peak;
 gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);
}`
const ocean=`
varying vec3 N;
varying float froth;
varying float breaker;

uniform mat4 local,uShadowMatrix;
uniform float uWaterShadow;
uniform sampler2D uShadowMap;
uniform vec2 uShadowSize;
const vec4 kUnpack4=vec4(255./256.,255./65536.,255./16777216.,1./16777216.);
float shadowTap(vec2 uv,float cmp){
 return step(cmp,dot(texture2D(uShadowMap,uv),kUnpack4));
}
float sampleWaterShadow(vec3 worldPos,vec2 ripple){
 vec4 sc=uShadowMatrix*vec4(worldPos,1.);
 vec3 p=sc.xyz/sc.w;
 if(p.x<=.002||p.x>=.998||p.y<=.002||p.y>=.998||p.z<=0.||p.z>=1.)return 1.;
 vec2 texel=1.6/uShadowSize;
 vec2 uv=p.xy+ripple*.0022;
 float cmp=p.z-.0012;
 float sum=shadowTap(uv,cmp)+shadowTap(uv+vec2(-texel.x,-texel.y),cmp)+shadowTap(uv+vec2(texel.x,-texel.y),cmp)+shadowTap(uv+vec2(-texel.x,texel.y),cmp)+shadowTap(uv+vec2(texel.x,texel.y),cmp);
 float edge=smoothstep(.0,.06,p.x)*(1.-smoothstep(.94,1.,p.x))*smoothstep(.0,.06,p.y)*(1.-smoothstep(.94,1.,p.y));
 return mix(1.,sum*.2,edge);
}
// Independent world-space impact clocks. Use integer hashes here because
// mipmapped texture noise at discontinuous coordinates tends towards 0.5.
uint scramble(uint h){
 h=(h^(h>>16u))*0x7feb352du;
 h=(h^(h>>15u))*0x846ca68bu;
 return h^(h>>16u);
}
vec2 unpackRain(uint bits){
 return vec2(bits&65535u,bits>>16u)*(1./65536.);
}
// Only four neighbouring buckets can reach this sample. Every event
// fades before radius 0.45, so changing the group at 0.5 is seamless.
vec3 impacts(vec2 p,float footprint,uint salt){
 vec2 base=floor(p-.5);
 vec3 result=vec3(0.);
 for(int k=0;k<4;k++){
  vec2 id=base+vec2(k%2,k/2);
  uvec2 key=uvec2(ivec2(id));
  uint seed=scramble((key.x*0x9e3779b9u)^(key.y*0x85ebca6bu)^salt);
  vec2 timing=unpackRain(seed);
  float phase=t*(1.26+timing.x*1.08)+timing.y;
  uint eventKey=scramble(seed+uint(floor(phase))*0x27d4eb2du);
  vec2 properties=unpackRain(scramble(eventKey^0xb5297a4du));
  float duration=.46+.46*properties.y;
  float age=(fract(phase)-(1.-duration)*fract(properties.x*61.3))/duration;
  if(age<=0. || age>=1.)continue;
  vec2 delta=(p-id)-unpackRain(eventKey);
  float r2=dot(delta,delta);
  if(r2>.2025)continue;
  float r=sqrt(r2);
  float size=properties.x;
  float radius=(.155+.17*size)*age*(1.45-.45*age);
  float width=.012+.008*size+min(.029,footprint*.31);
  float x=(r-radius)/width;
  float rim=1.-smoothstep(.04,1.64,abs(x));
  float inside=1.-smoothstep(.0,1.3,abs(x+2.25));
  float energy=smoothstep(.0,.11,age)*(1.-age*age)*(.43+.57*size);
  vec2 direction=delta/max(.016,r);
  result+=energy*vec3(direction*(rim-.58*inside),rim+.19*inside);
 }
 return result;
}
float hitBox(vec3 ro,vec3 invRd,vec3 mn,vec3 mx){
 vec3 t1=(mn-ro)*invRd,t2=(mx-ro)*invRd;
 vec3 tmin=min(t1,t2),tmax=max(t1,t2);
 float tn=max(tmin.x,max(tmin.y,tmin.z)),tf=min(tmax.x,min(tmax.y,tmax.z));
 return tf>max(0.,tn)?tn:-1.;
}
vec4 reflectShip(vec3 ro,vec3 rd){
 vec3 safeRd=mix(vec3(1e-4),rd,step(1e-4,abs(rd)));
 vec3 invRd=1./safeRd;
 float bestT=1e5,lit=mix(.05,.82,1.-uNight*.92)*mix(1.,.38,uCloudDark)+flash*.28;
 vec3 hitCol=vec3(0.);
 float th=hitBox(ro,invRd,vec3(-2.45,1.55,-3.22),vec3(2.45,5.22,3.22));
 if(th>0.&&th<bestT){
  bestT=th;
  vec3 hp=ro+rd*th;
  hitCol=(hp.y>4.96?vec3(.06,.02,.01):vec3(.16,.18,.18))*lit;
  if(hp.y>3.15&&hp.y<4.70&&(abs(hp.x)<2.1||abs(hp.z)<2.75)){
   hitCol=vec3(.010,.020,.028)*lit+vec3(.26,.12,.032)*uLamp*(.2+.8*uNight);
  }
 }
 float hbT=hitBox(ro,invRd,vec3(-2.95,-.25,-9.85),vec3(2.95,1.62,9.0));
 if(hbT>0.&&hbT<bestT){
  vec3 hp=ro+rd*hbT;
  float hb=3.05*(1.-pow(clamp((-hp.z-3.)/7.2,0.,1.),2.7));
  if(abs(hp.x)<=hb){
   bestT=hbT;
   bool stripe=abs(hp.x)>hb-.14&&hp.y>1.24&&hp.y<1.38;
   hitCol=(hp.y<-.16?vec3(.004,.004,.005):stripe?vec3(.16,.028,.007):vec3(.008,.026,.046))*lit;
  }
 }
 float tm=hitBox(ro,invRd,vec3(-1.55,5.22,.12),vec3(1.55,8.2,.46));
 if(tm>0.&&tm<bestT){
  vec3 hp=ro+rd*tm;
  if(abs(hp.x)<.32||(hp.y>6.45&&hp.y<6.90)){
   bestT=tm;
   hitCol=(hp.y>7.5?vec3(.22,.03,.02):vec3(.18,.20,.20))*lit;
  }
 }
 return vec4(hitCol,bestT<9e4?1.:0.);
}
void main(){
 vec3 boat=(local*vec4(wp,1.)).xyz;
 if(abs(boat.x)<2.23 && abs(boat.z)<3.2 && boat.y<4.85 && boat.y>.7)discard;
 vec3 ray=wp-cameraPosition;
 float dist=length(ray);
 vec3 d=ray/dist;
 vec2 p=wp.xz;
 vec2 u=p*vec2(1.6,2.5)-vec2(t*.38,t*1.55);
 float f=.55*noise(u*.6)+.30*noise(u*1.28)+.15*noise(u*2.72);
 float q=noise(u*4.+f*4.);
 float nearR=1.-smoothstep(32.,48.,dist);
 float r=nearR>.002?mix(.5,noise(u*9.+f*3.),nearR):.5;
 vec2 eddy=vec2(f,noise(u*.62+f*2.))-.5;
 float windAmp=.34+.72*clamp(uWind,0.,1.25);
 mat2 r1=mat2(.877,.480,-.480,.877),r1t=mat2(.877,-.480,.480,.877);
 mat2 r2=mat2(-.537,.843,-.843,-.537),r2t=mat2(-.537,-.843,.843,-.537);
 vec2 uv1=(r1*p)*.115-uDrift*vec2(.031,.089);
 vec2 uv2=(r2*p)*.275-uDrift*vec2(.118,-.054);
 vec2 uv3=p*vec2(.62,.74)+uDrift*vec2(.19,.27);
 vec3 a=texture2D(tex,uv1+eddy*.034).gba;
 vec3 b=texture2D(tex,uv2+eddy*.026).gba;
 float nearM3=1.-smoothstep(22.,34.,dist);
 vec2 m3=nearM3>.002?texture2D(tex,uv3+eddy*.018).gb:vec2(.5);
 vec2 micro=(r1t*(a.xy-.5))*(.28*windAmp)+(r2t*(b.xy-.5))*(.19*windAmp)+(m3-.5)*(.13*windAmp*nearM3/(1.+dist*.045))+eddy*(.18*windAmp);
 float footprint=length(fwidth(p));
 float fade=(1.-smoothstep(10.,30.,dist))*(1.-smoothstep(.065,.24,footprint));
 vec3 hit=vec3(0.);
 if(fade>.001 && uRain>.01){
  // A few millimetres of distortion from the existing wind ripples.
  vec2 rainXZ=p+eddy*.031;
  hit=impacts(rainXZ*1.86,footprint*1.86,0x93a650bdu);
  // Overlapping layers of different scale and orientation break up spacing.
  mat2 turn=mat2(.8,.6,-.6,.8);
  vec3 other=impacts(turn*rainXZ*1.47,footprint*1.47,0x1f123bb5u);
  hit+=vec3(other.xy*turn,other.z);
  hit*=fade*uRain*(.49+.66*f+.21*q);
 }
 micro+=hit.xy*.255;
 float ripple=min(1.38,hit.z*1.28);
 vec3 fresh=nearWake(p,t);
 vec2 relW=abs(p-uWakeCenter);
 vec4 track=vec4(0.);
 if(max(relW.x,relW.y)<uWakeSpan*.5+2.){
  vec2 drift=vec2(noise(p*.41+t*.17),noise(p.yx*.41-t*.14))-.5;
  track=historyAt(p+drift*1.02+eddy*.62);
 }
 float agitation=clamp(track.g+.68*track.r+fresh.y+fresh.z,0.,1.);
 if(uWakeDeform>.5){
  micro+=agitation*(eddy*.32+vec2(sin(p.x*5.2-p.y*3.8-t*4.1),cos(p.x*4.1+p.y*4.9-t*3.5))*.12);
 }
 vec3 evd=(uEvType>.5&&uEvAmp>.002)?eventData(p,t):vec3(0.);
 if(evd.y>.01)micro+=evd.y*eddy*.28;
 float distFade=1./(1.+dist*.014+footprint*1.8);
 float distRough=clamp(1.-distFade,0.,.88);
 float windRough=clamp((uWind-.18)*.75,0.,.85);
 vec3 n=normalize(N+vec3(micro.x*distFade,0.,micro.y*distFade));
 vec3 nGlint=normalize(N+vec3(micro.x/(1.+dist*.006),0.,micro.y/(1.+dist*.006)));
 vec3 ref=reflect(d,n);
 vec3 refG=reflect(d,nGlint);
 float viewCos=clamp(dot(-d,n),0.,1.);
 float fres=.02+.98*pow(max(.0001,1.-viewCos),5.0);
 float refSkyMix=smoothstep(-.22,.14,ref.y);
 vec3 refSky=refSkyMix>.002?clouds(normalize(vec3(ref.x,max(.012,ref.y),ref.z)),false):vec3(0.);
 vec3 reflected=mix(uWaterDeep*.58+uHorizon*.03,refSky,refSkyMix);
 if(gl_FrontFacing&&dist<80.&&abs(boat.x)<20.&&abs(boat.z)<24.&&boat.y>-2.2&&ref.y>.02&&uWakeContact>.02){
  vec3 refLoc=normalize((local*vec4(ref,0.)).xyz);
  if(refLoc.y>.01){
   vec4 shRef=reflectShip(boat,refLoc);
   if(shRef.a>.5){
    float refAir=exp(-max(0.,-boat.y)*.95)*uWakeContact*uWakeContact;
    float rVis=(1.-smoothstep(10.,22.,length(boat.xz)))*(1.-smoothstep(45.,80.,dist))*refAir*mix(.68,.28,clamp(uWind+uCloudDark*.3,0.,1.));
    reflected=mix(reflected,shRef.rgb,rVis);
   }
  }
 }
 vec3 lightDir=normalize(mix(uSunDir,uMoonDir,smoothstep(.55,.95,uNight)));
 float back=pow(max(.0001,dot(d,normalize(vec3(lightDir.x,-.18,lightDir.z)))),3.);
 float facing=clamp(dot(n,lightDir),0.,1.);
 float lit=clamp(.26+.10*wp.y+froth*.36+.34*facing+.23*back,0.,1.);
 vec3 c=mix(uWaterDeep,uWaterLit,lit);
 float troughAO=mix(.48,1.,smoothstep(-2.4*max(.25,waveScale),1.1*max(.25,waveScale),wp.y));
 c*=troughAO;
 float shipShadow=uWaterShadow>.5?sampleWaterShadow(wp,micro):1.;
 vec3 sssCol=mix(vec3(.008,.058,.064),vec3(.018,.28,.23),1.-uCloudDark*.82)*(1.-uNight*.92)*(.35+.65*solar());
 float crestThin=smoothstep(-.15,1.85*max(.25,waveScale),wp.y)*clamp(.28+froth*.95+breaker*.65,0.,1.6);
 float sssFwd=pow(max(.0001,dot(d,normalize(vec3(lightDir.x,-.14,lightDir.z)))),4.2);
 float sssSide=pow(max(0.,1.-abs(n.y)),1.6)*(.22+.78*sssFwd);
 c+=sssCol*crestThin*(sssFwd*.85+sssSide*.32)*mix(.45,1.,shipShadow);
 c+=uWaterLit*.45*breaker*(.32+back);
 c+=uWaterLit*.55*evd.y;
 c*=1.-.78*clamp(evd.z,0.,1.);
 c=mix(c,reflected,clamp(fres*.92,0.,.94));
 float selfShadow=uWaterShadow>.5?mix(.78,1.,smoothstep(-.26,.38,dot(n,uNight>.5?uMoonDir:uSunDir)+.04*wp.y)):1.;
 float rTot=clamp(windRough*.55+distRough*.65,0.,.95);
 float sunCoreG=pow(max(.0001,dot(refG,uSunDir)),mix(850.,240.,windRough))*(1.-.94*uCloudDark);
 float sunBroadG=pow(max(.0001,dot(ref,uSunDir)),mix(54.,16.,rTot))*(1.-.78*uCloudDark);
 float moonCoreG=pow(max(.0001,dot(refG,uMoonDir)),mix(520.,160.,windRough))*(1.-.90*uCloudDark)*uNight;
 float moonBroadG=pow(max(.0001,dot(ref,uMoonDir)),mix(42.,14.,rTot))*(1.-.72*uCloudDark)*uNight;
 float stormSheen=pow(max(.0001,dot(ref,normalize(vec3(lightDir.x*.4,.88,lightDir.z*.4)))),12.)*uCloudDark*(1.-uNight*.75)*.055;
 c+=(uSunCol*(sunCoreG*13.5+sunBroadG*.46)*solar()+vec3(.28,.36,.52)*(moonCoreG*3.2+moonBroadG*.24))*shipShadow*(.12+.88*fres);
 c+=uHorizon*stormSheen*(.25+.75*fres)*mix(.6,1.,shipShadow);
 c+=flash*vec3(.067,.097,.131)+ripple*vec3(.028,.038,.044)*mix(.17,1.,1.-uNight);
 float crest=smoothstep(.53,1.02,froth+(f-.5)*.75+.12*q);
 float cells=.58*a.z+.42*b.z;
 float lace=(breaker>.005||evd.y>.005||agitation>.002)?fb(p*.62-vec2(.19,.77)*t+.95*eddy):.5;
 float breakingFoam=breaker*smoothstep(.29,.77,.64*lace+.38*f+.11*q+.15*cells);
 float trail=max(0.,boat.z-7.);
 float nearHull=exp(-.21*max(0.,abs(boat.x)-1.))*exp(-.095*max(0.,abs(boat.z)-7.));
 float contact=1.-smoothstep(.1,2.25,abs(boat.y));
 c*=1.-.61*nearHull*contact*uWakeContact;
 float wake=0.,bubbles=0.;
 if(agitation>.002){
  // Stretch fresh foam in the direction of the hull flow. In the detached
  // wake, use only water coordinates, so old streaks never pivot with yaw.
  vec2 stream=vec2(boat.x*2.3,boat.z*.53-t*.44*clamp(uVel,-1.,1.));
  float strands=fb(stream+eddy*1.8+vec2(q,f)*.7);
  vec2 uv=p*.68-t*vec2(.051,.078);
  vec2 curl=vec2(noise(uv+eddy*.47+t*.11),noise(uv.yx-eddy*.63-t*.12))-.5;
  float swirl=2.8*sin(uv.y*1.9+uv.x*1.2-t*.72+curl.x*3.4);
  vec2 sw=uv+mat2(cos(swirl),sin(swirl),-sin(swirl),cos(swirl))*curl*.82+eddy*.26;
  float filaments=fb(sw*2.65+vec2(f,q)*1.25);
  float veins=1.-smoothstep(.015,.21,abs(filaments-.51));
  float broken=clamp(.37+.78*veins+(lace-.5)*1.67+(cells-.5)*.54+(q-.5)*.39,0.,1.32);
  float flank=fresh.y*contact*clamp(.88+(strands-.5)*2.75+(cells-.5)*.52,.06,1.4);
  float churn=fresh.z*(.69+.48*sin(t*5.8+boat.z*3.+boat.x*1.8+f*5.));
  wake=max(flank,track.r*broken)+churn*.54;
  bubbles=clamp(track.g*(.72+.32*veins+(f-.5)*.47)+flank*.35+churn*.35,0.,1.);
  // A diffuse blue-green plume persists under the broken surface film.
  c+=bubbles*(uWaterLit*vec3(2.4,1.68,1.24)+vec3(.008,.018,.019)*(1.-uNight));
 }
 float shadowAmt=mix(.60,.36,uCloudDark)*mix(1.,.72,uNight)*(1.-clamp(flash*.5,0.,.5));
 float waterLight=uWaterShadow>.5?mix(1.-shadowAmt,1.,shipShadow)*selfShadow:1.;
 c*=waterLight;
 // Broken reflection of the working lights abaft the wheelhouse and navigation lights.
 float lampAir=max(0.,-boat.y-.35);
 float airFade=exp(-lampAir*.48)*mix(.12,1.,uWakeContact);
 float spread=1.+lampAir*.34;
 float amber=smoothstep(7.,10.,boat.z)*exp(-.18*trail/spread-1.36*abs(boat.x+micro.x*7.)/spread)*uLamp*airFade;
 c+=vec3(.24,.125,.052)*amber*(.16+.84*fres+q*.28);
 float navZ=exp(-pow((boat.z+1.9+micro.y*2.8)/(4.8*spread),2.));
 float portOut=1.-smoothstep(-3.1,-1.55,boat.x);
 float stbdOut=smoothstep(1.55,3.1,boat.x);
 float navPort=navZ*exp(-pow((boat.x+3.15+micro.x*2.4)/(2.5*spread),2.))*portOut;
 float navStbd=navZ*exp(-pow((boat.x-3.15+micro.x*2.4)/(2.5*spread),2.))*stbdOut;
 float navBow=(1.-smoothstep(-10.8,-7.8,boat.z))*exp(-.18*max(0.,-boat.z-10.2)/spread-.34*abs(boat.x+micro.x*3.6)/spread);
 c+=(vec3(.22,.020,.008)*navPort+vec3(.012,.20,.10)*navStbd+vec3(.16,.095,.036)*navBow)*uLamp*airFade*(.12+.88*fres);
 float evFoam=uEvType<1.5?evd.y*(.28+.72*smoothstep(.22,.80,lace*.6+cells*.4)):evd.y*(.72+.45*lace);
 float cover=max(crest*.55,breakingFoam*.74)*uFoam+evFoam;
 float pockets=(cells-.48)*.45+(f-.51)*.59+(q-.49)*.27+(r-.5)*.19;
 float wavePatch=smoothstep(.01,.18,cover);
 float crestFoam=smoothstep(.15,.70,cover+pockets*wavePatch)*wavePatch;
 float film=smoothstep(.07,.91,wake)*(.53+.39*cells+.17*r);
 float langFactor=smoothstep(.38,.95,uWind)*uFoam*(1.-smoothstep(115.,150.,dist));
 float langmuir=langFactor>.002?pow(smoothstep(.46,.88,fb(p*vec2(.09,.34)+uDrift*vec2(.02,-.14))),2.2)*langFactor*.36*(.4+.6*cells):0.;
 float hw=3.03*(1.-pow(clamp((-boat.z-3.)/7.2,0.,1.),2.7))-.46*smoothstep(7.,9.,boat.z);
 float hullAct=clamp(abs(uVel)/2.2+clamp(uWind-.22,0.,1.)*1.2+clamp(froth,0.,1.)*.55,0.,1.);
 float collar=(1.-smoothstep(.0,.62,abs(abs(boat.x)-hw)))*smoothstep(-10.2,-9.2,boat.z)*(1.-smoothstep(8.2,9.3,boat.z))*contact*uWakeContact*exp(-max(0.,-boat.y)*1.4)*(.38+.42*cells)*hullAct;
 float foam=max(max(crestFoam,min(.97,film)),min(.78,langmuir+collar*.55));
 float aero=smoothstep(.035,.34,cover+pockets*wavePatch*.65+film*.55+collar*.6)*(1.-foam);
 c+=aero*(uWaterLit*vec3(1.15,2.05,1.80)+vec3(.004,.014,.013)*(1.-uNight))*mix(.55,1.,shipShadow);
 vec3 foamTone=mix(vec3(.036,.047,.058),mix(vec3(1.,1.08,1.12),vec3(.32,.39,.44),uCloudDark),1.-uNight);
 foamTone+=uSunCol*(.38*facing*(1.-uCloudDark)*solar());
 vec3 white=(foamTone*(.50+.19*r+.18*cells+.22*lit)+flash*vec3(.8,.94,1.))*(uWaterShadow>.5?mix(1.-shadowAmt*.82,1.,shipShadow)*mix(.86,1.,selfShadow):1.);
 c=mix(c,white,foam);
 float beamAir=exp(-lampAir*.32)*mix(.18,1.,uWakeContact);
 float beam=smoothstep(3.,8.,-boat.z)*exp(-.069*abs(boat.z+3.)/spread)*exp(-abs(boat.x)*.18/spread)*uLamp*beamAir;
 c+=beam*vec3(.089,.061,.034)*(.42+foam);
 if(!gl_FrontFacing){
  vec2 uwMicro=micro/(1.+dist*.055);
  vec3 un=normalize(vec3(-N.x-uwMicro.x*1.15,-max(.24,N.y),-N.z-uwMicro.y*1.15));
  float vCos=clamp(dot(-d,un),0.,1.);
  vec3 refr=refract(d,un,1.333);
  float sin2T=(1.333*1.333)*max(0.,1.-vCos*vCos);
  float hasRefr=1.-smoothstep(.82,1.02,sin2T);
  float snell=hasRefr*smoothstep(.26,.64,vCos+(uwMicro.x+uwMicro.y)*.12);
  vec3 lDir=uNight>.5?uMoonDir:uSunDir;
  vec3 raySrc=normalize(mix(vec3(0.,1.,0.),vec3(lDir.x,max(.18,lDir.y),lDir.z),.52));
  vec3 skyDir=hasRefr>.05?normalize(refr):normalize(vec3(d.x,max(.28,d.y),d.z));
  float dayVis=(1.-uNight)*mix(1.,.56,uCloudDark*.72);
  vec3 refrSky=clouds(skyDir,false);
  float sunCone=pow(max(.0001,dot(skyDir,raySrc)),6.);
  float sunCore=pow(max(.0001,dot(skyDir,raySrc)),22.);
  float zenithPow=pow(clamp(d.y,0.,1.),1.25);
  vec3 winBase=mix(vec3(.008,.021,.031),vec3(.096,.31,.37),dayVis);
  vec3 winCol=mix(winBase,refrSky*vec3(.55,.86,.91)+winBase*.34,.54);
  vec3 sunBloom=mix(vec3(.53,.76,.84),uSunCol*.31+vec3(.43,.64,.65),.35);
  winCol+=sunBloom*(sunCone*.47+sunCore*1.32)*(dayVis+.032*uNight*(1.-.6*uCloudDark));
  winCol+=vec3(.14,.32,.40)*zenithPow*.23*dayVis+flash*vec3(.55,.82,.96);
  vec3 tirRef=reflect(d,un);
  vec3 tirCol=underwaterAbyss(normalize(vec3(tirRef.x,min(-.06,tirRef.y),tirRef.z)));
  float facet=pow(max(.0001,dot(un,-raySrc)),3.5)*smoothstep(.08,.75,vCos);
  float rippleGlint=pow(max(.0001,dot(normalize(un+vec3(uwMicro.x*.6,0.,uwMicro.y*.6)),-raySrc)),8.)/(1.+dist*.04);
  tirCol+=vec3(.027,.103,.129)*facet*(.09+.91*dayVis)+vec3(.21,.45,.49)*rippleGlint*(.36*dayVis+.02*uNight);
  vec3 uc=mix(tirCol,winCol,snell);
  uc=mix(uc,mix(vec3(.012,.024,.038),vec3(.48,.75,.78),dayVis),foam*.58);
  vec3 shipLampThru=(vec3(.42,.21,.075)*amber+vec3(.36,.032,.012)*navPort+vec3(.020,.34,.16)*navStbd+vec3(.30,.17,.065)*navBow+vec3(.24,.15,.065)*beam)*uLamp;
  uc+=shipLampThru*mix(.26,1.,snell)*(1.-foam*.45)*vec3(.78,.94,1.02);
  uc*=mix(.54,1.,shipShadow);
  float uwFog=1.-exp(-dist*(.020+.009*uCloudDark+.006*uNight));
  uc=mix(uc,underwaterAbyss(d),clamp(uwFog,0.,1.));
  gl_FragColor=sceneColor(uc);
  return;
 }
 // Clear air leaves the distant sea darker than the sky at grazing angles.
 float fogScale=mix(.048,.9,uFog*uFog);
 c=mix(c,horizon(d),1.-exp((-.003*dist-.000014*dist*dist)*fogScale));
 float alpha=1.;
 if(uSubmerge<.15&&boat.y>-1.2&&boat.y<1.2&&abs(boat.x)<4.0&&boat.z>-10.8&&boat.z<9.8&&uWakeContact>.05){
  vec3 rLoc=refract(normalize((local*vec4(d,0.)).xyz),normalize((local*vec4(n,0.)).xyz),.75);
  float hDepth=9.;
  for(int i=0;i<4;i++){
   float sd=.25+.60*float(i);
   vec3 hp=boat+rLoc*sd;
   float hb=2.68*(1.-pow(clamp((-hp.z-3.)/7.2,0.,1.),2.6))*smoothstep(-1.85,-.05,hp.y);
   if(hp.z>-9.6&&hp.z<8.85&&hp.y>-1.85&&hp.y<.35&&abs(hp.x)<hb){hDepth=sd;break;}
  }
  if(hDepth<4.){
   float clarity=(1.-uCloudDark*.76)*(1.-uNight*.92);
   float trans=exp(-hDepth*mix(2.9,.95,clarity))*clarity*(1.-fres)*(1.-foam)*(1.-clamp(bubbles*1.5,0.,1.))*uWakeContact;
   alpha=clamp(1.-trans*.72,.28,1.);
  }
 }
 gl_FragColor=vec4(sceneColor(c).rgb,alpha);
}`
// Periodic wind ripples and foam cells, generated once. R = noise,
// GB = surface gradient, A = distance to the nearest cell edge.
let sharedWaveTexture
export function waveTexture(small=true){
 if(sharedWaveTexture)return sharedWaveTexture
 const sz=small?256:512,data=new Uint8Array(sz*sz*4)
 let seed=340657
 const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
 const rBase=new Float32Array(256*256)
 for(let i=0;i<rBase.length;i++)rBase[i]=rand()*256
 const cells=Array.from({length:256},()=>[rand(),rand()])
 const slopes=[[2,6],[4,9],[-4,11],[6,13],[-9,17],[16,5],[-17,21],[13,28],[8,36],[-6,46],[23,-19],[-29,14],[31,27],[-22,-35],[41,-11],[-15,49],[53,18],[-44,-33]]
 const cell=sz/16,scale=Math.PI*2/sz
 for(let y=0;y<sz;y++)for(let x=0;x<sz;x++){
  let dx=0,dy=0
  const offset=4*(x+y*sz)
  for(let j=0;j<slopes.length;j++){
   const [a,b]=slopes[j],h=Math.sin((x*a+y*b)*scale+j*2.094)/Math.hypot(a,b)
   dx+=h*a;dy+=h*b
  }
  let d1=5,d2=5
  const u=x/cell,v=y/cell,ix=Math.floor(u),iy=Math.floor(v)
  for(let j=iy-1;j<=iy+1;j++)for(let i=ix-1;i<=ix+1;i++){
   const [cx,cy]=cells[(i&15)+(j&15)*16]
   const d=(cx+i-u)**2+(cy+j-v)**2
   if(d<d1){d2=d1;d1=d}else if(d<d2)d2=d
  }
  let rv
  if(sz===256)rv=rBase[x+(y<<8)]
  else{
   const rx=x*.5,ry=y*.5,x0=rx|0,y0=ry|0,fx=rx-x0,fy=ry-y0,x1=(x0+1)&255,y1=(y0+1)&255
   const r0=rBase[x0+(y0<<8)]*(1-fx)+rBase[x1+(y0<<8)]*fx
   const r1=rBase[x0+(y1<<8)]*(1-fx)+rBase[x1+(y1<<8)]*fx
   rv=r0*(1-fy)+r1*fy
  }
  data[offset]=rv
  data[offset+1]=128+126*Math.tanh(dx*.27)
  data[offset+2]=128+126*Math.tanh(dy*.22)
  data[offset+3]=255*Math.exp(-3.75*(Math.sqrt(d2)-Math.sqrt(d1)))
 }
 const tex=new T.DataTexture(data,sz,sz,T.RGBAFormat)
 tex.generateMipmaps=true
 tex.minFilter=T.LinearMipmapLinearFilter
 tex.magFilter=T.LinearFilter
 tex.anisotropy=4
 tex.wrapS=tex.wrapT=T.RepeatWrapping
 tex.needsUpdate=true
 sharedWaveTexture=tex
 return tex
}
export function world(scene,small,sun){
 const tex=waveTexture(small),track=wakeField(small)
 const blankShadow=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1,T.RGBAFormat)
 blankShadow.needsUpdate=true
 const un={
  t:{value:0},g:{value:1},waveScale:{value:1},flash:{value:0},tex:{value:tex},
  local:{value:new T.Matrix4()},uVel:{value:0},velocity:{value:new T.Vector3()},
  uRain:{value:1},uWind:{value:1},uCloudCover:{value:1},uCloudDark:{value:1},
  uFog:{value:1},uFoam:{value:1},uLamp:{value:1},uNight:{value:0},uSubmerge:{value:0},uCamDepth:{value:0},uDrift:{value:0},
  uWakeDeform:{value:1},uWaterShadow:{value:1},
  uShipXZ:{value:new T.Vector2()},uShipYaw:{value:new T.Vector2(0,1)},
  uTrack:{value:track.texture},uWakeCenter:{value:track.center},uWakeSpan:{value:track.span},
  uContact:{value:track.contact},uThrottle:{value:0},uWakeContact:{value:1},
  uShadowMap:{value:blankShadow},uShadowMatrix:{value:new T.Matrix4()},
  uShadowSize:{value:new T.Vector2(small?1024:2048,small?1024:2048)},
  uEvType:{value:0},uEvAmp:{value:0},uEvHeight:{value:12.5},
  uEvPos:{value:new T.Vector2()},uEvDir:{value:new T.Vector2(0,1)},
  uSunDir:{value:new T.Vector3(-.32,.04,-1).normalize()},
  uMoonDir:{value:new T.Vector3(.32,.45,1).normalize()},
  uSkyTop:{value:new T.Color(.04,.07,.12)},
  uHorizon:{value:new T.Color(.234,.305,.373)},
  uSunCol:{value:new T.Color(.42,.309,.193)},
  uWaterDeep:{value:new T.Color(.004,.029,.060)},
  uWaterLit:{value:new T.Color(.018,.157,.197)}
 }
 const sprayUpdate=spray(scene,un,small)
 const dome=new T.Mesh(new T.SphereGeometry(870,32,16),new T.ShaderMaterial({
 uniforms:un,side:T.BackSide,depthWrite:false,
 vertexShader:'varying vec3 wp; void main(){wp=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(wp,1.);}',
 fragmentShader:shared+sky}))
 dome.renderOrder=3
 const div=small?128:208
 const grid=new T.PlaneGeometry(2,2,div,div)
 grid.rotateX(-Math.PI/2)
 let points=grid.attributes.position
 const stretch=x=>x*(24+475*x**4)
 for(let i=0;i<points.count;i++)points.setXYZ(i,stretch(points.getX(i)),0,stretch(points.getZ(i)))
 const water=new T.Mesh(grid,new T.ShaderMaterial({side:T.DoubleSide,transparent:true,depthWrite:true,uniforms:un,vertexShader:wakeGLSL+eventGLSL+vertex,fragmentShader:shared+wakeGLSL+eventGLSL+ocean}))
 water.frustumCulled=false
 water.castShadow=false
 water.renderOrder=-1
 water.onBeforeRender=()=>{
  if(sun && sun.castShadow && sun.shadow.map && un.uWaterShadow.value>.5){
   un.uShadowMap.value=sun.shadow.map.texture
   un.uShadowMatrix.value.copy(sun.shadow.matrix)
   un.uShadowSize.value.copy(sun.shadow.mapSize)
  }else{
   un.uShadowMap.value=blankShadow
  }
 }
 const rain=stormRain(scene,un,small),sheets=stormSheets(scene,un,small),windFx=windMist(scene,un,small),drips=runoff(scene,un,small),underPts=underwaterParticles(scene,un,small)
 scene.add(dome,water)
 let wakeContact=1,lastT=0,waveDrift=0
 return (ship,b,g,flash,env,gfx,ev,sub=0,camDepth=0)=>{
  const dt=Math.min(.12,Math.max(0,b.t-lastT));lastT=b.t
  const ws=env?.waveScale??1,wind=env?.windScale??1,rn=env?.rain??1
  waveDrift+=dt*(.28+.72*wind);un.uDrift.value=waveDrift
  un.waveScale.value=ws;un.uRain.value=rn;un.uWind.value=wind
  un.uCloudCover.value=env?.cloudCover??1;un.uCloudDark.value=env?.cloudDark??1
  un.uFog.value=env?.fog??1;un.uFoam.value=env?.foam??1
  un.uLamp.value=env?.lamp??1;un.uNight.value=env?.night??0
  un.uSubmerge.value=sub;un.uCamDepth.value=camDepth
  un.uWakeDeform.value=gfx?.wakeDeform===false?0:1
  un.uWaterShadow.value=gfx?.waterShadow===false?0:1
  un.uShipXZ.value.set(b.x,b.z)
  un.uShipYaw.value.set(Math.sin(b.yaw),Math.cos(b.yaw))
  track.update(ship,b,g,ws,ev,un.uWakeDeform.value>.5)
  un.uThrottle.value=b.throttle
  un.uVel.value=b.speed
  const air=Math.max(b.air??0,b.y-sea(b.x,b.z,b.t,g,ws,ev))
  const tAir=clamp((air-.25)/.85,0,1)
  const targetContact=1-tAir*tAir*(3-2*tAir)
  wakeContact+=(targetContact-wakeContact)*(1-Math.exp(-dt*(targetContact<wakeContact?18:8)))
  un.uWakeContact.value=wakeContact
  un.uEvType.value=ev?.type??0
  un.uEvAmp.value=ev?.amp??0
  un.uEvHeight.value=ev?.height??12.5
  if(ev){un.uEvPos.value.set(ev.cx,ev.cz);un.uEvDir.value.set(ev.dx,ev.dz)}
  if(env?.sunDir)un.uSunDir.value.copy(env.sunDir)
  if(env?.moonDir)un.uMoonDir.value.copy(env.moonDir)
  if(env?.skyTop)un.uSkyTop.value.copy(env.skyTop)
  if(env?.horizon)un.uHorizon.value.copy(env.horizon)
  if(env?.sunCol)un.uSunCol.value.copy(env.sunCol)
  if(env?.waterDeep)un.uWaterDeep.value.copy(env.waterDeep)
  if(env?.waterLit)un.uWaterLit.value.copy(env.waterLit)
  rain.visible=rn>.01&&sub<.55;sheets.visible=rn>.12&&sub<.55;windFx.visible=wind>.52&&sub<.55
  sprayUpdate(ship,b,g,ws,wind,ev)
  drips(ship,b,sub<.55?rn:0,wind)
  underPts(ship,b,g,ws,ev,sub)
  un.velocity.value.set(-Math.sin(b.yaw)*b.speed+Math.cos(b.yaw)*(b.sway||0),b.vy,-Math.cos(b.yaw)*b.speed-Math.sin(b.yaw)*(b.sway||0))
  dome.position.set(b.x,0,b.z)
  water.position.set(Math.round(b.x),0,Math.round(b.z))
  un.t.value=b.t;un.g.value=g;un.flash.value=flash
  un.local.value.copy(ship.matrixWorld).invert()
 }
}



// One mesh for all panes, so even a corner view only copies the scene once.
// Normals face the helmsman. UV distances are in metres on each window.
function cabinPanes(){
 const geometry=new T.BufferGeometry(),pos=[],normals=[],coords=[],info=[]
 function pane(x,y,z,nx,nz,w,h,seed){
  for(const i of [0,1,2,2,1,3]){
   const u=((i&1)-.5)*w,v=((i>>1)-.5)*h
   pos.push(x+u*nz,y+v,z-u*nx)
   normals.push(nx,0,nz)
   coords.push(u,v)
   info.push(w*.5,h*.5,seed)
  }
 }
 pane(0,3.977,-2.90,0,1,4.38,1.55,0)
 for(const s of [-1,1]){
  pane(s*2.215,3.96,0,-s,0,5.95,1.48,2+s)
  pane(s*1.38,3.96,3.018,0,-1,1.64,1.48,6+s)
 }
 geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3))
 geometry.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
 geometry.setAttribute('uv',new T.Float32BufferAttribute(coords,2))
 geometry.setAttribute('paneInfo',new T.Float32BufferAttribute(info,3))
 return geometry
}
export function windshield(root,small){
 const uniforms={
  travel:{value:new T.Vector3()},flow:{value:new T.Vector3(0,-1,0)},
  t:{value:0},wet:{value:0},rain:{value:1},flash:{value:0},night:{value:0},lamp:{value:1},
  inside:{value:1},wiper:{value:1},background:{value:null},pixels:{value:new T.Vector2()},
  sunCol:{value:new T.Color(.42,.31,.19)},horizon:{value:new T.Color(.23,.31,.37)}
 }
 const m=new T.ShaderMaterial({uniforms,transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,
 vertexShader:`
 attribute vec3 paneInfo;
 uniform vec3 travel,flow;
 varying vec3 pane;
 varying vec4 drift;
 varying vec4 axes;
 varying vec2 v;
 varying vec3 vWorldPos,vWorldNorm;
 void main(){
  pane=paneInfo;
  vec3 right=vec3(normal.z,0.,-normal.x);
  axes=vec4((mat3(modelViewMatrix)*right).xy,modelViewMatrix[1].xy);
  drift=vec4(dot(travel,right),-travel.y,dot(flow,right),-flow.y);
  v=uv+vec2(0.,.76);
  vec4 wp4=modelMatrix*vec4(position,1.);
  vWorldPos=wp4.xyz;
  vWorldNorm=normalize(mat3(modelMatrix)*normal);
  gl_Position=projectionMatrix*viewMatrix*wp4;
 }`,
 fragmentShader:`
 varying vec3 pane;
 varying vec4 drift,axes;
 varying vec2 v;
 varying vec3 vWorldPos,vWorldNorm;
 uniform float t,wet,rain,flash,night,lamp,inside,wiper;
 uniform sampler2D background;
 uniform vec2 pixels;
 uniform vec3 sunCol,horizon;
 float hash(vec2 p){return fract(sin(dot(p,vec2(74.36,15.9)))*4172.53);}
 float wiped(vec2 p){
  float a=atan(p.x,p.y);
  float phase=acos(clamp((a-.34)/-.91,-1.,1.));
  float since=min(mod(t*3.9-phase,6.283),mod(t*3.9+phase,6.283));
  return step(-.57,a)*step(a,1.25)*step(.67,length(p))*step(length(p),1.47)*(1.-smoothstep(.02,2.7,since));
 }
 float rimArc(vec2 p){
  float a=atan(p.x,p.y);
  return exp(-pow((length(p)-1.46)/.042,2.))*step(-.56,a)*step(a,1.23);
 }
 vec4 dropLayer(vec2 p,float speed,float off){
  float col=floor(p.x);
  float h=hash(vec2(col,off+7.));
  float phase=p.y+h*38.+drift.y*speed*(.45+.75*h)+.18*sin(drift.y*speed*2.3+h*19.);
  vec2 fp=vec2(p.x,phase);
  vec2 id=floor(fp);
  float size=hash(id+off);
  vec2 q=fract(fp)-.5+vec2(.42*(size-.5),.44*(hash(id+off+9.)-.5));
  q.x+=.022*sin(q.y*9.+t+h*6.28);
  vec2 qt=vec2(q.x,q.y*(q.y>0.?.70:1.20));
  float rad=.105+.095*hash(id+off+4.);
  float mask=(1.-smoothstep(rad*.68,rad,length(qt)))*step(.55,size);
  vec2 tq=vec2(q.x,fract(fp.y*3.2)-.5);
  float trail=(1.-smoothstep(.045,.11,length(tq)))*step(.78,size)*smoothstep(.05,.45,q.y)*(1.-smoothstep(.3,.95,q.y))*.65;
  float drop=max(mask,trail);
  vec2 nrm=mask*qt/max(.004,rad)+trail*tq*6.;
  float glint=smoothstep(.0,.085,-qt.y+.24*qt.x)+.36*smoothstep(.06,.12,qt.y);
  return vec4(drop,mask*glint,nrm.x,nrm.y);
 }
 void main(){
  vec2 p=vec2(abs(v.x)-.89,v.y);
  float front=1.-step(.5,pane.z);
  float wipOn=front*smoothstep(.05,.25,wiper);
  float clear=wiped(p)*wipOn*step(.05,rain+wet);
  float arcRim=rimArc(p)*wipOn*min(1.,rain+wet);
  // Keep the beads attached to the glass. Larger drops run faster.
  vec2 uvGlass=v+vec2(2.731,1.389)*pane.z;
  vec2 v1=uvGlass+vec2(.004*sin(uvGlass.y*14.+uvGlass.x*9.+t*1.3)-drift.x*.052,.0);
  vec4 d1=dropLayer(v1*vec2(16.,10.),.58,0.);
  vec4 d2=dropLayer((uvGlass-vec2(drift.x*.007,0.))*vec2(34.,24.),.18,17.)*.75;
  vec4 d3=dropLayer((uvGlass-vec2(drift.x*.001,0.))*vec2(64.,46.),.05,41.)*.45;
  float dropMask=clamp(d1.x+d2.x+d3.x,0.,1.);
  float dropGlint=clamp(d1.y+d2.y*.7+d3.y*.35,0.,1.);
  vec2 dropNorm=d1.zw+d2.zw*.65+d3.zw*.35;
  float lane=v1.x+.28*drift.z*drift.w*(v.y-.76);
  float streamPhase=lane*79.+2.*sin(v1.y*12.+3.4*drift.y+lane*105.);
  float rivulet=pow(.5+.5*sin(streamPhase),16.)*smoothstep(.36,.92,sin(11.*lane+v1.y*3.6+drift.y*1.9));
  float rivNormX=cos(streamPhase)*rivulet;
  float str=sin(v1.x*48.+v.y*8.+t*6.5)+sin(121.*v1.x-3.*v.y+t*3.)+sin(v.y*16.+t*12.+v.x*10.);
  float wash=smoothstep(.08,.78,wet*front*(1.15+.22*str-.20*v.y));
  vec2 washNorm=vec2(cos(v1.x*48.+v.y*8.+t*6.5),sin(v.y*16.+t*12.+v.x*10.));
  float edgeDist=max(abs(v.x)/pane.x,abs(v.y-.76)/pane.y);
  float edgeFog=smoothstep(.66,.99,edgeDist)*min(1.,rain*.58+front*wet*.48)*(1.-.85*clear);
  vec3 vDir=normalize(vWorldPos-cameraPosition);
  float fres=pow(max(0.,1.-abs(dot(normalize(vWorldNorm),vDir))),3.2);
  vec3 skyRef=sqrt(max(vec3(0.),horizon+sunCol*.26*(1.-night)))+flash*vec3(.65,.78,.92)+vec3(.14,.09,.04)*lamp*night;
  vec3 nightDim=mix(vec3(.24,.30,.38),vec3(1.),1.-night*.72);
  if(inside<.5){
   float wetPat=min(1.,(dropMask*.4+rivulet*.5+arcRim*.4)*rain+wash*.75)*(1.-.82*clear);
   vec3 extCol=mix(vec3(.03,.08,.12),skyRef,.32+.62*fres)+skyRef*wetPat*.35;
   float extA=clamp(.20+.54*fres+wetPat*.24+edgeFog*.18,.18,.86);
   gl_FragColor=vec4(extCol,extA);
   return;
  }
  float wetFilm=(1.-.94*clear)*min(1.,(dropMask+.70*rivulet+arcRim*.45)*rain+wash*.95);
  vec3 mistCol=mix(vec3(.06,.12,.16),horizon*.75+.16,1.-night*.65);
  vec3 c=mix(skyRef*.48,skyRef*1.12+vec3(.12),dropGlint)*nightDim;
  float a=.024+.14*fres+edgeFog*.42+wetFilm*.56;
  ${small?'':`
  if(rain>.01||wet>.02){
   vec2 lens=((dropNorm*24.+vec2(rivNormX,str*rivulet)*8.)*rain+washNorm*wash*14.)*(1.-.94*clear);
   lens=(axes.xy*lens.x+axes.zw*lens.y)*clamp(pixels.y/675.,.5,2.);
   vec3 bent=texture2D(background,clamp((gl_FragCoord.xy+lens)/pixels,.001,.999)).rgb;
   bent+=skyRef*(dropGlint*.42*rain+wash*.20+arcRim*.16*rain)*(1.-.94*clear);
   bent=mix(bent,skyRef,.14*fres);
   c=mix(mix(skyRef*nightDim,mistCol,edgeFog*.52),bent,clamp(wetFilm*1.2,0.,1.));
   a=max(.024+.14*fres+edgeFog*.44,.94*wetFilm);
  }
  `}
  c=mix(c,mistCol,edgeFog*.35*(1.-wetFilm));
  gl_FragColor=vec4(c,min(1.,a));
 }`})
 const glass=new T.Mesh(cabinPanes(),m)
 let atHelm=false,lastTime=0
 const inverse=new T.Quaternion(),air=new T.Vector3()
 glass.renderOrder=5
 glass.onBeforeRender=renderer=>{
  uniforms.inside.value=atHelm&&!renderer.getRenderTarget()?1:0
  // Only the main eye needs a scene copy when moisture or splashes are active.
  if(small||uniforms.inside.value<.5||(uniforms.rain.value<=.01&&uniforms.wet.value<=.02))return
  const size=renderer.getDrawingBufferSize(uniforms.pixels.value)
  const old=uniforms.background.value
  if(!old || old.image.width!==size.x || old.image.height!==size.y){
   old?.dispose()
   uniforms.background.value=new T.FramebufferTexture(size.x,size.y)
  }
  renderer.copyFramebufferToTexture(uniforms.background.value)
 }
 root.add(glass)
 return (t,wet,inside,rain=1,flash=0,env=null,ship=null)=>{
  // Project gravity and a small fraction of relative wind onto each pane.
  // Integrating velocity keeps beads from sliding when the boat rolls.
  const dt=clamp(t-lastTime,0,.12),gust=Math.sin(t*1.16)+.45*Math.sin(t*2.4)
  lastTime=t
  inverse.copy(root.quaternion).invert()
  const yaw=ship?.yaw??0,speed=ship?.speed??0,sway=ship?.sway??0,wind=env?.windScale??1
  air.set((3.65+1.35*gust)*wind+Math.sin(yaw)*speed-Math.cos(yaw)*sway,0,
          (4.8+1.7*gust)*wind+Math.cos(yaw)*speed+Math.sin(yaw)*sway)
  const flow=uniforms.flow.value
  flow.set(0,-1,0).addScaledVector(air,.012).applyQuaternion(inverse)
  uniforms.travel.value.addScaledVector(flow,dt)
  atHelm=inside
  uniforms.t.value=t;uniforms.wet.value=wet;uniforms.rain.value=rain
  uniforms.flash.value=flash
  uniforms.night.value=env?.night??0;uniforms.lamp.value=env?.lamp??1
  uniforms.wiper.value=env?.wiper??(rain>.05||wet>.18?1:0)
  if(env?.sunCol)uniforms.sunCol.value.copy(env.sunCol)
  if(env?.horizon)uniforms.horizon.value.copy(env.horizon)
 }
}




// Ballistic hull spray: bow flare, midships/quarter hull slap, and stern wake splashes.
function spray(scene,un,small){
 const count=small?360:1200
 const geo=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(count*3),3)
 const state=new T.BufferAttribute(new Float32Array(count*2),2)
 geo.setAttribute('position',pos);geo.setAttribute('life',state)
 const material=new T.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{flash:un.flash,uNight:un.uNight,uSunCol:un.uSunCol},
 vertexShader:`attribute vec2 life;varying float alpha;
 void main(){
 vec4 v=modelViewMatrix*vec4(position,1.);
 gl_Position=projectionMatrix*v;
 gl_PointSize=clamp(life.y*700./max(1.,-v.z),1.,88.);
 alpha=life.x*smoothstep(.7,3.,-v.z);
 }`,fragmentShader:`uniform float flash,uNight;uniform vec3 uSunCol;varying float alpha;
 void main(){
 float d=length(gl_PointCoord-.5);
 vec3 col=mix(vec3(.78,.87,.91),vec3(.26,.34,.42),uNight*.75)+uSunCol*(.18*(1.-uNight))+flash*.35;
 gl_FragColor=vec4(col,alpha*pow(1.-smoothstep(0.,.5,d),1.4));
 }`})
 const foam=new T.Points(geo,material)
 foam.frustumCulled=false;foam.renderOrder=4
 scene.add(foam)
 const particles=Array.from({length:count},()=>({age:4,life:0}))
 const src=new T.Vector3()
 let last=0,index=0,budget=0
 return (ship,b,g,seaScale=1,windScale=1,ev=null)=>{
  const dt=Math.min(.12,b.t-last)
  last=b.t
  const contact=un.uContact.value
  const slam=contact.z
  const power=Math.min(1,.128*Math.abs(b.speed)+.85*slam)*(b.speed<0?contact.y:contact.x)
  const rollSplash=Math.min(1,Math.abs(b.vr)*.9+Math.max(0,Math.abs(b.roll)-.22)*.6)
  const propSplash=Math.min(1,Math.abs(b.throttle)*.82+Math.abs(b.speed)*.034)*contact.y
  const evBoost=ev?.type===1&&ev.amp>.3&&ev.dist<45?1.6*ev.amp:0
  const rand=Math.random,rev=b.speed<-.35
  const sinY=Math.sin(b.yaw),cosY=Math.cos(b.yaw)
  const shipVx=-sinY*b.speed+cosY*(b.sway||0)
  const shipVz=-cosY*b.speed-sinY*(b.sway||0)
  if(!b.flip)budget+=count*dt*(power*.48+slam*1.65+rollSplash*.32+propSplash*.21+evBoost)
  while(budget>=1){
   budget--
   const zone=rand(),side=rand()>.5?1:-1
   let x,z
   if(zone<.44){
    if(rev){z=7.4+rand()*2.1;x=(rand()*2-1)*2.45}
    else{z=-9.65+rand()*5.2;x=side*Math.max(.22,2.71-.62*Math.max(-z-5.8,0))}
   }else if(zone<.72){
    z=-4.2+rand()*11.4
    x=side*(2.86-(z>6?(z-6)*.12:0))
   }else{
    z=8.75+rand()*1.7
    x=(rand()*2-1)*1.35
   }
   src.set(x,0,z).applyMatrix4(ship.matrixWorld)
   const level=sea(src.x,src.z,b.t,g,seaScale,ev)
   if(src.y-level>1.45 || level-src.y>3.1)continue
   const p=particles[index]
   pos.setXYZ(index,src.x,level+.12,src.z)
   if(zone<.44){
    const out=1.1+power*(1.2+rand()*3.6)+slam*(1.8+rand()*2.4)
    p.age=0;p.life=.48+rand()*.72
    if(rev){
     const aft=1.1+power*(1.2+rand()*2.8)
     p.vx=shipVx*.45+sinY*aft+cosY*side*(.8+rand()*2.2)
     p.vz=shipVz*.45+cosY*aft-sinY*side*(.8+rand()*2.2)
     p.vy=1.1+power*rand()*2.8+propSplash*1.6
    }else{
     p.vx=shipVx*.55+cosY*side*out+(rand()-.2)*1.2*windScale
     p.vz=shipVz*.55-sinY*side*out+rand()*1.6*windScale
     p.vy=1.5+power*rand()*4.2+(3.8+rand()*3.4)*slam
    }
   }else if(zone<.72){
    const out=.8+(power+rollSplash)*(1.0+rand()*2.1)+slam*1.2
    p.age=0;p.life=.38+rand()*.56
    p.vx=shipVx*.4+cosY*side*out+(rand()-.5)*.9
    p.vz=shipVz*.4-sinY*side*out+(rand()-.5)*.9
    p.vy=.9+(power+rollSplash)*rand()*2.4+1.8*slam
   }else{
    const dir=Math.sign(b.throttle||b.speed||1)
    const back=(1.2+propSplash*(1.8+rand()*2.8)+power*1.2)*dir
    const fan=(rand()-.5)*2.4*(.5+propSplash)
    p.age=0;p.life=.42+rand()*.65
    p.vx=shipVx*.25+sinY*back+cosY*fan
    p.vz=shipVz*.25+cosY*back-sinY*fan
    p.vy=.85+propSplash*rand()*2.5+power*1.15
   }
   const mist=rand()<(zone>=.72?.19:.22+.21*slam)
   p.size=mist?(.22+rand()*(.38+.34*slam)):(.024+rand()*.074)
   p.opacity=mist?.11+rand()*.07+slam*.05:.60
   index=(index+1)%count
  }
  const drag=Math.exp(-dt*.85)
  for(let i=0;i<count;i++){
   const p=particles[i]
   if(p.age>=p.life)continue
   p.age+=dt
   p.vy-=dt*9.81;p.vx+=dt*3.4*windScale;p.vz+=dt*4.6*windScale
   p.vx*=drag;p.vz*=drag
   pos.setXYZ(i,pos.getX(i)+p.vx*dt,pos.getY(i)+p.vy*dt,pos.getZ(i)+p.vz*dt)
   state.setXY(i,p.opacity*Math.max(0,1-p.age/p.life),p.size*(1+p.age*1.7))
  }
  pos.needsUpdate=state.needsUpdate=true
 }
}


// World-space drops. A quad spans one short exposure, with width in screen
// space and direction from the relative wind projected onto the camera.
function stormRain(scene,un,small){
 const count=small?6200:14500
 const geo=new T.InstancedBufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,0,0,1,0,0,1,1,0,-1,1,0],3))
 geo.setIndex([0,1,2,0,2,3])
 const seeds=new Float32Array(count*4)
 for(let i=0;i<seeds.length;i++)seeds[i]=Math.random()
 geo.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
 const fall=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,uniforms:un,
 vertexShader:`
 attribute vec4 seed;
 uniform float t,flash,uRain,uWind,uNight,uLamp;
 uniform mat4 local;
 uniform vec3 velocity,uHorizon,uSkyTop,uSunCol;
 varying vec2 st;
 varying float opacity;
 varying vec3 tone;
 void main(){
  bool farZone=seed.w>.65;
  float mass=.22+.78*fract(seed.w*3.713);
  float speed=(7.2+6.4*mass)*(.84+.36*uWind);
  float gale=smoothstep(.65,1.,uWind);
  float gAmp=1.+.75*gale;
  float gust=sin(t*1.16)+.45*sin(t*2.4)+.55*gale*sin(t*.62);
  vec3 air=vec3((5.2+2.3*gAmp*gust)*uWind,-speed,(6.4+2.6*gAmp*gust)*uWind);
  float jitter=sin(t*2.7+seed.z*82.);
  air.x+=.55*jitter*uWind;
  float shift=-cos(t*1.16)/1.16-.1875*cos(t*2.4)-(.55/.62)*gale*cos(t*.62);
  vec3 offset=vec3((5.2*t+2.3*gAmp*shift-.204*cos(t*2.7+seed.z*82.))*uWind,-speed*t,(6.4*t+2.6*gAmp*shift)*uWind);
  vec3 span=farZone?vec3(50.,24.,50.):vec3(20.,16.,20.);
  vec3 delta=mod(seed.xyz*span+offset-cameraPosition,span)-.5*span;
  vec3 world=cameraPosition+delta;
  vec3 b=(local*vec4(world,1.)).xyz;
  float dist=length(delta);
  float light=exp(-.15*dot(b-vec3(0.,4.5,3.8),b-vec3(0.,4.5,3.8)))*uLamp;
  float bowG=exp(-.16*dot(b-vec3(0.,3.92,-9.65),b-vec3(0.,3.92,-9.65)))*uLamp*.8;
  float portG=exp(-.36*dot(b-vec3(-2.42,5.48,-1.9),b-vec3(-2.42,5.48,-1.9)))*uLamp;
  float stbdG=exp(-.36*dot(b-vec3(2.42,5.48,-1.9),b-vec3(2.42,5.48,-1.9)))*uLamp;
  float exposure=(.015+.021*seed.x)*(.82+.48*uWind);
  vec3 v=(viewMatrix*vec4(world,1.)).xyz;
  vec3 move=mat3(viewMatrix)*(air-velocity)*exposure;
  vec2 dv=move.xy+v.xy*move.z/max(.1,-v.z);
  vec2 side=normalize(vec2(-dv.y,dv.x)+vec2(.000001));
  float width=((.0028+.0054*mass*mass)+.00135*dist)*(.88+.26*uRain);
  v-=position.y*move;
  v.xy+=side*position.x*width;
  st=position.xy;
  float dFade=farZone?(smoothstep(4.5,10.,dist)*(1.-smoothstep(22.,38.,dist))):(smoothstep(.75,1.8,dist)*(1.-smoothstep(7.5,14.,dist)));
  opacity=uRain*(.21+.40*mass*mass)*(.82+.36*uWind)*dFade;
  opacity*=.86+.18*gust+1.05*(light+bowG+(portG+stbdG)*.65)+flash*.85;
  if(abs(b.x)<2.57&&abs(b.z)<3.39&&b.y<5.25)opacity=0.;
  vec3 amb=uHorizon*1.15+uSkyTop*.40+uSunCol*.26*(1.-uNight)+vec3(.012,.018,.028)*uNight;
  vec3 lampLit=vec3(1.55,.88,.36)*(light+bowG)+vec3(1.45,.16,.06)*portG+vec3(.14,1.35,.62)*stbdG;
  tone=amb+lampLit+flash*vec3(1.25,1.50,1.85);
  gl_Position=projectionMatrix*vec4(v,1.);
 }`,fragmentShader:`
 varying vec2 st;
 varying float opacity;
 varying vec3 tone;
 void main(){
  float taper=smoothstep(0.,.14,st.y)*(1.-smoothstep(.30,1.,st.y));
  float blur=exp(-3.4*st.x*st.x);
  vec3 col=max(vec3(0.),tone);
  #ifdef TONE_MAPPING
   col=toneMapping(col);
  #endif
  gl_FragColor=vec4(linearToOutputTexel(vec4(col,1.)).rgb,clamp(opacity,0.,1.)*taper*blur);
 }`}))
 fall.frustumCulled=false
 fall.renderOrder=2
 scene.add(fall)
 return fall
}

// Translucent wind-driven rain squall sheets sweeping around the vessel during heavy weather.
function stormSheets(scene,un,small){
 const count=small?20:34
 const geo=new T.InstancedBufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 geo.setIndex([0,1,2,0,2,3])
 const seeds=new Float32Array(count*4)
 for(let i=0;i<seeds.length;i++)seeds[i]=Math.random()
 geo.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
 const sheetMesh=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:un,
 vertexShader:`
 attribute vec4 seed;
 uniform float t,uWind;
 uniform mat4 local;
 varying vec2 vUv;
 varying vec4 vSeed;
 varying vec3 vBoat;
 varying float vDist,vGust;
 void main(){
  float gust=sin(t*1.12+seed.x*6.28)+.45*sin(t*2.25+seed.y*5.1);
  vec3 air=vec3((4.8+2.1*gust)*uWind,-8.5,(6.0+2.4*gust)*uWind);
  vec3 offset=vec3(4.8*t*uWind,-3.2*t,6.0*t*uWind);
  vec3 span=vec3(44.,18.,44.);
  vec3 delta=mod(seed.xyz*span+offset-cameraPosition,span)-.5*span;
  vec3 center=cameraPosition+delta;
  center.y=max(center.y,-1.0);
  vec2 toCam=cameraPosition.xz-center.xz;
  vec2 fwd=length(toCam)>.01?normalize(toCam):vec2(0.,1.);
  vec3 right=vec3(-fwd.y,0.,fwd.x);
  vec2 sz=vec2(3.4+3.6*seed.w,4.8+4.2*fract(seed.w*3.17));
  vec3 world=center+right*(position.x*sz.x)+vec3(0.,position.y*sz.y,0.)+air*(position.y*.06);
  vUv=position.xy;
  vSeed=seed;
  vBoat=(local*vec4(world,1.)).xyz;
  vDist=length(world-cameraPosition);
  vGust=gust;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,fragmentShader:`
 uniform float t,flash,uRain,uWind,uNight,uLamp;
 uniform vec3 uHorizon,uSkyTop,uSunCol;
 uniform sampler2D tex;
 varying vec2 vUv;
 varying vec4 vSeed;
 varying vec3 vBoat;
 varying float vDist,vGust;
 void main(){
  if(abs(vBoat.x)<2.65&&abs(vBoat.z)<3.45&&vBoat.y<5.35)discard;
  float radial=1.-smoothstep(.18,1.,length(vUv));
  if(radial<=.002)discard;
  float slant=(.24+.32*uWind)*(.8+.2*vGust);
  vec2 st1=(vec2(vUv.x*(16.+8.*vSeed.z)+vUv.y*slant*22.,vUv.y*2.4)+vec2(vSeed.x*64.,-t*(28.+16.*uWind)))/256.;
  vec2 st2=(vec2(vUv.x*(36.+14.*vSeed.w)+vUv.y*slant*38.,vUv.y*4.2)+vec2(vSeed.y*96.,-t*(42.+22.*uWind)))/256.;
  float r1=texture2D(tex,st1).r;
  float r2=texture2D(tex,st2).r;
  float streaks=smoothstep(.34,.78,r1*.60+r2*.40);
  float dFade=smoothstep(3.5,9.5,vDist)*(1.-smoothstep(19.,32.,vDist));
  float alpha=radial*(.28+.72*streaks)*dFade*uRain*uRain*(.48+.52*uWind)*(.095+.045*max(0.,vGust)+.11*flash);
  if(alpha<=.002)discard;
  float light=exp(-.13*dot(vBoat-vec3(0.,4.5,3.8),vBoat-vec3(0.,4.5,3.8)))*uLamp;
  float bowG=exp(-.14*dot(vBoat-vec3(0.,3.92,-9.65),vBoat-vec3(0.,3.92,-9.65)))*uLamp*.8;
  float portG=exp(-.32*dot(vBoat-vec3(-2.42,5.48,-1.9),vBoat-vec3(-2.42,5.48,-1.9)))*uLamp;
  float stbdG=exp(-.32*dot(vBoat-vec3(2.42,5.48,-1.9),vBoat-vec3(2.42,5.48,-1.9)))*uLamp;
  vec3 amb=uHorizon*.95+uSkyTop*.35+uSunCol*.16*(1.-uNight)+vec3(.008,.012,.018)*uNight;
  vec3 lampLit=vec3(1.15,.66,.28)*(light+bowG)+vec3(.95,.12,.05)*portG+vec3(.10,.90,.42)*stbdG;
  vec3 col=max(vec3(0.),amb+lampLit+flash*vec3(.95,1.15,1.42));
  #ifdef TONE_MAPPING
   col=toneMapping(col);
  #endif
  gl_FragColor=vec4(linearToOutputTexel(vec4(col,1.)).rgb,clamp(alpha,0.,.22));
 }`}))
 sheetMesh.frustumCulled=false
 sheetMesh.renderOrder=2
 scene.add(sheetMesh)
 return sheetMesh
}

// Soft low-skimming sea-spray spindrift mist hugging wave crests in heavy wind (lighter in Hujan, stronger in Badai).
function windMist(scene,un,small){
 const count=small?24:42
 const geo=new T.InstancedBufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute([-1,-1,0,1,-1,0,1,1,0,-1,1,0],3))
 geo.setIndex([0,1,2,0,2,3])
 const seeds=new Float32Array(count*4)
 for(let i=0;i<seeds.length;i++)seeds[i]=Math.random()
 geo.setAttribute('seed',new T.InstancedBufferAttribute(seeds,4))
 const mistMesh=new T.Mesh(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,side:T.DoubleSide,uniforms:un,
 vertexShader:`
 attribute vec4 seed;
 uniform float t,uWind;
 uniform mat4 local;
 varying vec2 vUv;
 varying vec4 vSeed;
 varying vec3 vBoat;
 varying float vDist,vGust;
 void main(){
  float gEnv=.52+.48*sin(t*.92+seed.x*6.28)*sin(t*.39+seed.y*4.7);
  vec3 offset=vec3(9.2*uWind*t+1.4*sin(t*.55+seed.x*6.28),0.,11.2*uWind*t+1.6*cos(t*.5+seed.y*5.1));
  vec3 span=vec3(54.,6.,54.);
  vec3 delta=mod(seed.xyz*span+offset-cameraPosition,span)-.5*span;
  vec3 center=cameraPosition+delta;
  center.y=mix(max(-.2,cameraPosition.y-7.5),max(3.8,cameraPosition.y-1.5),seed.y*seed.y)+.4*sin(t*.9+seed.z*10.);
  vec2 toCam=cameraPosition.xz-center.xz;
  vec2 fwd=length(toCam)>.01?normalize(toCam):vec2(0.,1.);
  vec3 right=vec3(-fwd.y,0.,fwd.x);
  float wPow=smoothstep(.52,1.,uWind);
  float wSz=(5.8+6.4*seed.w)*(.75+.35*wPow);
  float hSz=1.9+2.2*fract(seed.w*4.3);
  vec3 world=center+right*(position.x*wSz)+vec3(0.,position.y*hSz,0.);
  vUv=position.xy;
  vSeed=seed;
  vBoat=(local*vec4(world,1.)).xyz;
  vDist=length(world-cameraPosition);
  vGust=gEnv;
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
 }`,fragmentShader:`
 uniform float t,flash,uWind,uNight,uLamp;
 uniform vec3 uHorizon,uSkyTop,uSunCol;
 uniform sampler2D tex;
 varying vec2 vUv;
 varying vec4 vSeed;
 varying vec3 vBoat;
 varying float vDist,vGust;
 void main(){
  if(abs(vBoat.x)<2.65&&abs(vBoat.z)<3.45&&vBoat.y<5.35)discard;
  float radial=1.-smoothstep(.08,1.,length(vUv));
  float wPow=smoothstep(.52,1.,uWind);
  float wCurve=wPow*(.28+.72*wPow);
  if(radial<=.002||wCurve<=.002)discard;
  vec2 m1=(vec2(vUv.x*8.-t*(5.+4.*uWind),vUv.y*5.5)+vec2(vSeed.x*80.,vSeed.y*80.))/256.;
  vec2 m2=(vec2(vUv.x*17.-t*(8.+5.5*uWind),vUv.y*11.)+vec2(vSeed.z*110.,vSeed.w*110.))/256.;
  float cloud=smoothstep(.26,.76,texture2D(tex,m1).r*.64+texture2D(tex,m2).r*.36);
  float dFade=smoothstep(4.,11.,vDist)*(1.-smoothstep(26.,44.,vDist));
  float alpha=radial*radial*(.20+.80*cloud)*dFade*wCurve*(.085+.055*vGust+.08*flash);
  if(alpha<=.002)discard;
  float light=exp(-.13*dot(vBoat-vec3(0.,4.5,3.8),vBoat-vec3(0.,4.5,3.8)))*uLamp;
  float bowG=exp(-.14*dot(vBoat-vec3(0.,3.92,-9.65),vBoat-vec3(0.,3.92,-9.65)))*uLamp*.8;
  float portG=exp(-.32*dot(vBoat-vec3(-2.42,5.48,-1.9),vBoat-vec3(-2.42,5.48,-1.9)))*uLamp;
  float stbdG=exp(-.32*dot(vBoat-vec3(2.42,5.48,-1.9),vBoat-vec3(2.42,5.48,-1.9)))*uLamp;
  vec3 amb=uHorizon*.98+uSkyTop*.30+uSunCol*.18*(1.-uNight)+vec3(.010,.016,.024)*uNight;
  vec3 lampLit=vec3(1.18,.68,.28)*(light+bowG)+vec3(.95,.12,.05)*portG+vec3(.10,.90,.42)*stbdG;
  vec3 col=max(vec3(0.),amb+lampLit+flash*vec3(.95,1.15,1.42));
  #ifdef TONE_MAPPING
   col=toneMapping(col);
  #endif
  gl_FragColor=vec4(linearToOutputTexel(vec4(col,1.)).rgb,clamp(alpha,0.,.19));
 }`}))
 mistMesh.frustumCulled=false
 mistMesh.renderOrder=2
 scene.add(mistMesh)
 return mistMesh
}

// Beads gather on the lower edges of the roof, window lip and hand rails.
// At detachment the water inherits the actual velocity of its attachment.
function runoff(scene,un,small){
 const count=small?64:148
 const geo=new T.BufferGeometry()
 const pos=new T.BufferAttribute(new Float32Array(count*3),3)
 const info=new T.BufferAttribute(new Float32Array(count*3),3)
 geo.setAttribute('position',pos);geo.setAttribute('info',info)
 const drops=new T.Points(geo,new T.ShaderMaterial({transparent:true,depthWrite:false,
 uniforms:{flash:un.flash,uNight:un.uNight,uLamp:un.uLamp,uHorizon:un.uHorizon,uSunCol:un.uSunCol,local:un.local},
 vertexShader:`
 attribute vec3 info;
 uniform mat4 local;
 varying float opacity,stretch;
 varying vec3 vBoat;
 void main(){
  vec4 v=modelViewMatrix*vec4(position,1.);
  vBoat=(local*vec4(position,1.)).xyz;
  gl_Position=projectionMatrix*v;
  gl_PointSize=clamp(info.x*700./max(.1,-v.z),1.,18.);
  opacity=info.y;stretch=info.z;
 }`,fragmentShader:`
 uniform float flash,uNight,uLamp;
 uniform vec3 uHorizon,uSunCol;
 varying float opacity,stretch;
 varying vec3 vBoat;
 void main(){
  vec2 uv=gl_PointCoord-.5;
  uv.x*=stretch;
  float edge=length(uv);
  float glint=exp(-24.*dot(uv-vec2(-.09,-.21),uv-vec2(-.09,-.21)));
  vec3 sky=mix(uHorizon*.95+uSunCol*.45+vec3(.08),vec3(.14,.20,.28),uNight*.78);
  vec3 dAft=vBoat-vec3(0.,4.62,3.85),dBow=vBoat-vec3(0.,3.92,-9.65);
  float lAft=exp(-.09*dot(dAft,dAft)),lBow=exp(-.12*dot(dBow,dBow));
  vec3 lit=sky+vec3(.95,.64,.30)*uLamp*(lAft*.85+lBow*.55)+flash*.45;
  vec3 c=mix(lit*.26,lit*1.18+vec3(.08)*(1.-uNight*.7),clamp(.30+glint+.28*smoothstep(.14,.38,edge),0.,1.));
  gl_FragColor=vec4(c,opacity*(1.-smoothstep(.29,.49,edge)));
 }`}))
 scene.add(drops)
 drops.frustumCulled=false;drops.renderOrder=3
 const rnd=Math.random
 const sources=Array.from({length:count},(_,i)=>{
  const side=rnd()>.5?1:-1
  const x=(rnd()-.5)*4.62
  let origin
  if(i%3===0){
   origin=new T.Vector3(x,4.77,-3.38)
  }else if(i%3===1){
   origin=new T.Vector3(x,4.91,3.39)
  }else if(rnd()>.4){
   const k=rnd()
   origin=new T.Vector3(side*2.7+side*.3*k,2.56-.15*k,-6+k*3)
  }else origin=new T.Vector3(side*2.52,4.915,rnd()*6-3)
  return {origin,age:-rnd(),period:.84+rnd()*1.35,
   size:.48+.52*rnd(),p:new T.Vector3(),v:new T.Vector3(),detached:false}
 })
 const prev=new T.Matrix4(),temp=new T.Vector3()
 let last=0
 return (ship,b,rain=1,windScale=1)=>{
  drops.visible=rain>.01
  if(!drops.visible)return
  const dt=Math.max(.001,Math.min(.12,b.t-last));last=b.t
  for(let i=0;i<count;i++){
   const o=sources[i],{origin,v,p,size}=o
   o.age+=dt
   if(o.age>o.period){o.age=0;o.detached=false}
   let age=o.age-o.period*.48
   if(!o.detached){
    p.copy(origin).applyMatrix4(ship.matrixWorld)
    if(age>=0){
     v.copy(p).sub(temp.copy(origin).applyMatrix4(prev)).divideScalar(dt)
     o.detached=true
    }
   }else{
    v.y-=dt*9.81;v.x+=dt*1.15*windScale;v.z+=dt*1.85*windScale
    p.addScaledVector(v,dt)
   }
   const life=1-Math.max(0,age-.24)/.54
   const alpha=(o.age<0?0:Math.max(0,life)*(.42+.41*size))*rain
   const diameter=(origin.z<0?.024:.042)*size
   const amount=age<0?.35+.65*o.age/(.48*o.period):1
   pos.setXYZ(i,p.x,p.y,p.z)
   info.setXYZ(i,diameter*amount,alpha,age<=0?1.12:1.42+Math.max(0,age)*2.)
  }
  prev.copy(ship.matrixWorld)
  pos.needsUpdate=info.needsUpdate=true
 }
}

// Refractive rain droplets and wave-splash bursts for CCTV camera domes.
export function cctvMaterial(feedTex,camIndex=0,isFull=false){
 const uniforms={
  uFeed:{value:feedTex},uTime:{value:0},uRain:{value:1},uWet:{value:0},uSplash:{value:0},
  uBurstAge:{value:10},uBurstSeed:{value:new T.Vector3(0,.15,1)},uTilt:{value:0},
  uAspect:{value:1.6},uCam:{value:camIndex},uFull:{value:isFull?1:0},
  uFlash:{value:0},uNight:{value:0},uLamp:{value:1},
  uSunCol:{value:new T.Color(.42,.31,.19)},uHorizon:{value:new T.Color(.23,.31,.37)}
 }
 return new T.ShaderMaterial({
  uniforms,toneMapped:!isFull,depthTest:!isFull,depthWrite:!isFull,
  vertexShader:`
  varying vec2 vUv;
  void main(){
   vUv=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`
  varying vec2 vUv;
  uniform sampler2D uFeed;
  // The fullscreen lens already samples the final display image.
  vec3 readFeed(vec2 uv){
   vec3 light=texture2D(uFeed,uv).rgb;
   #ifdef TONE_MAPPING
    return linearToOutputTexel(vec4(toneMapping(light),1.)).rgb;
   #else
    return light;
   #endif
  }
  uniform float uTime,uRain,uWet,uSplash,uBurstAge,uTilt,uAspect,uCam,uFull,uFlash,uNight,uLamp;
  uniform vec3 uBurstSeed,uSunCol,uHorizon;
  float cHash(vec2 p){return fract(sin(dot(p,vec2(74.36,15.9)))*4172.53);}
  vec4 cDrop(vec2 p,float spd,float off){
   float col=floor(p.x);
   float h=cHash(vec2(col,off+7.));
   float phase=p.y+h*38.+uTime*spd*(.42+.78*h)+.16*sin(uTime*spd*2.2+h*19.);
   vec2 fp=vec2(p.x,phase);
   vec2 id=floor(fp);
   float sz=cHash(id+off);
   vec2 q=fract(fp)-.5+vec2(.40*(sz-.5),.42*(cHash(id+off+9.)-.5));
   q.x+=.024*sin(q.y*9.+uTime+h*6.28);
   vec2 qt=vec2(q.x,q.y*(q.y>0.?.70:1.22));
   float rad=.115+.095*cHash(id+off+4.);
   float mask=(1.-smoothstep(rad*.64,rad,length(qt)))*step(.54,sz);
   vec2 tq=vec2(q.x,fract(fp.y*3.1)-.5);
   float trail=(1.-smoothstep(.045,.115,length(tq)))*step(.76,sz)*smoothstep(.05,.45,q.y)*(1.-smoothstep(.3,.95,q.y))*.68;
   float drop=max(mask,trail);
   vec2 nrm=mask*qt/max(.004,rad)+trail*tq*5.;
   float glint=smoothstep(.0,.085,-qt.y+.24*qt.x)+.36*smoothstep(.06,.12,qt.y);
   return vec4(drop,mask*glint,nrm.x,nrm.y);
  }
  void main(){
   vec2 ap=(vUv-.5)*vec2(uAspect,1.);
   float vig=1.-.05*dot(ap,ap)*uFull;
   if(uRain<=.01&&uWet<=.015&&uSplash<=.015){
    gl_FragColor=vec4(readFeed(vUv)*vig,1.);
    return;
   }
   float ct=cos(uTilt*.42),st=sin(uTilt*.42);
   vec2 gp=mat2(ct,-st,st,ct)*ap;
   float wetAmt=clamp(max(uRain*.92,uWet*.95),0.,1.);
   vec4 d1=cDrop(gp*vec2(5.2,3.8)+vec2(uCam*3.7,uCam*2.1),.38,uCam*11.);
   vec4 d2=cDrop(gp*vec2(10.5,8.0)+vec2(uCam*5.3,1.4),.14,19.+uCam*7.)*.82;
   vec4 d3=cDrop(gp*vec2(20.,15.)+vec2(uCam*8.1,4.2),.03,43.+uCam*13.)*(.45+.25*uFull);
   float dropMask=clamp((d1.x+d2.x+d3.x)*wetAmt,0.,1.);
   float dropGlint=clamp((d1.y+d2.y*.72+d3.y*.38)*wetAmt,0.,1.);
   vec2 dropNorm=d1.zw+d2.zw*.65+d3.zw*.35;
   float bEnv=uSplash*smoothstep(0.,.15,uBurstAge)*(1.-smoothstep(2.4,5.2,uBurstAge));
   float spread=mix(.45,1.,smoothstep(0.,.22,uBurstAge));
   float slump=uBurstAge*.068+uBurstAge*uBurstAge*.034;
   float sMask=0.,sGlint=0.,sTrail=0.;
   vec2 sNorm=vec2(0.);
   if(bEnv>.004){
    for(int k=0;k<9;k++){
     float fk=float(k);
     float h1=cHash(vec2(fk,uBurstSeed.z+uCam*5.));
     float h2=cHash(vec2(uBurstSeed.z+7.,fk+13.1));
     float h3=cHash(vec2(fk*3.1,uBurstSeed.z+29.7));
     vec2 dir=vec2(cos(h1*6.283+uCam*1.7),sin(h1*6.283+uCam*1.7));
     vec2 org=uBurstSeed.xy+dir*(.07+.44*h2)*spread;
     vec2 pos=org-vec2(0.,slump*(.65+.7*h3));
     vec2 dq=gp-pos;
     dq.x+=.008*sin(dq.y*22.+uTime*2.+fk);
     float r=.042+.068*h3;
     float sy=1./(1.+uBurstAge*.48);
     vec2 dqs=vec2(dq.x,dq.y*(dq.y>0.?.78*sy:1.18*sy));
     float dd=length(dqs)/r;
     float bm=(1.-smoothstep(.58,1.,dd))*bEnv;
     sMask=max(sMask,bm);
     sNorm+=bm*dqs/max(.02,length(dqs));
     sGlint=max(sGlint,bm*(smoothstep(0.,.07,-dqs.y+.25*dqs.x)+.4*smoothstep(.52,.92,dd)));
     float wY=org.y-pos.y;
     if(dq.y>0.&&dq.y<wY+.05&&abs(dq.x)<r*.46){
      float tr=smoothstep(0.,.04,dq.y)*(1.-smoothstep(wY*.4,wY+.05,dq.y))*(1.-smoothstep(.15,.46,abs(dq.x)/r));
      sTrail=max(sTrail,tr*bEnv*.65);
     }
    }
   }
   float shArg=(gp.x-uBurstSeed.x)*8.+sin(gp.y*6.+uBurstAge*2.8)*.9;
   float sheet=bEnv*pow(.5+.5*sin(shArg),3.5)*smoothstep(.65,.02,length(gp-uBurstSeed.xy+vec2(0.,slump*.5)));
   vec2 sheetNorm=vec2(cos(shArg),-.35)*sheet;
   float totMask=clamp(dropMask+sMask*1.15+sTrail*.7+sheet*.65,0.,1.);
   vec2 offUv=(dropNorm*.044*wetAmt+sNorm*.068+sheetNorm*.022)*vec2(1./uAspect,1.);
   vec2 uvR=clamp(vUv+offUv,vec2(.002),vec2(.998));
   float br=(.0042+.0095*clamp(sMask+sheet,0.,1.))*mix(.75,1.,uFull);
   vec3 dryCol=readFeed(vUv);
   float shift=.0018*clamp(dropMask+sMask,0.,1.);
   vec3 blur=(
    readFeed(clamp(uvR+vec2(br+shift,0.),vec2(.002),vec2(.998)))+
    readFeed(clamp(uvR-vec2(br+shift,0.),vec2(.002),vec2(.998)))+
    readFeed(clamp(uvR+vec2(0.,br),vec2(.002),vec2(.998)))+
    readFeed(clamp(uvR-vec2(0.,br),vec2(.002),vec2(.998)))+
    readFeed(uvR)
   )*.2;
   vec3 col=mix(dryCol,blur,smoothstep(.04,.55,totMask));
   float rimFog=smoothstep(.42,.95,length(ap))*clamp(uWet*.34+bEnv*.36,0.,.52);
   vec3 specLin=mix(uHorizon*.85+uSunCol*.48,vec3(.09,.13,.19),uNight*.76)+uFlash*vec3(.75,.88,1.)+vec3(.42,.26,.11)*uLamp*(.28+.72*uNight);
   vec3 specCol=pow(max(specLin,vec3(0.)),vec3(.56));
   col=mix(col,mix(col*.72+specCol*.38,specCol,.45),rimFog);
   float gl=clamp(dropGlint*.62+sGlint*.85,0.,1.);
   col+=specCol*gl*.62*(1.-.42*uNight);
   float men=smoothstep(.25,.85,totMask)*clamp(-sNorm.y*.5-dropNorm.y*.4,0.,1.);
   col*=1.-.14*men;
   gl_FragColor=vec4(clamp(col*vig,0.,1.),1.);
  }`
 })
}

export function cctvLens(small){
 const postCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const postScene=new T.Scene()
 const mat=cctvMaterial(null,0,true)
 postScene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 const pixels=new T.Vector2()
 let fb=null
 return (renderer,camIdx,st,rain,t,light,env,aspect)=>{
  if(rain<=.01&&st.wet<=.015&&st.splash<=.015)return
  const u=mat.uniforms
  u.uTime.value=t;u.uRain.value=rain;u.uWet.value=st.wet;u.uSplash.value=st.splash
  u.uBurstAge.value=st.burstAge;u.uBurstSeed.value.copy(st.burstSeed)
  u.uTilt.value=st.tilt;u.uAspect.value=aspect;u.uCam.value=camIdx
  u.uFlash.value=light;u.uNight.value=env?.night??0;u.uLamp.value=env?.lamp??1
  if(env?.sunCol)u.uSunCol.value.copy(env.sunCol)
  if(env?.horizon)u.uHorizon.value.copy(env.horizon)
  const size=renderer.getDrawingBufferSize(pixels)
  if(!fb||fb.image.width!==size.x||fb.image.height!==size.y){
   fb?.dispose()
   fb=new T.FramebufferTexture(size.x,size.y)
  }
  renderer.copyFramebufferToTexture(fb)
  u.uFeed.value=fb
  const prevAuto=renderer.autoClear
  renderer.autoClear=false
  renderer.render(postScene,postCam)
  renderer.autoClear=prevAuto
 }
}

// Ambient underwater marine snow plus buoyant propeller & bow cavitation bubbles.
function underwaterParticles(scene,un,small){
 const snowCount=small?260:620
 const snowGeo=new T.BufferGeometry()
 const sPos=new Float32Array(snowCount*3),sSeed=new Float32Array(snowCount*3)
 for(let i=0;i<snowCount;i++){
  sPos[i*3]=Math.random();sPos[i*3+1]=Math.random();sPos[i*3+2]=Math.random()
  sSeed[i*3]=Math.random();sSeed[i*3+1]=.4+.8*Math.random();sSeed[i*3+2]=Math.random()*6.283
 }
 snowGeo.setAttribute('position',new T.BufferAttribute(sPos,3))
 snowGeo.setAttribute('aSeed',new T.BufferAttribute(sSeed,3))
 const snow=new T.Points(snowGeo,new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{t:un.t,flash:un.flash,uNight:un.uNight,uCloudDark:un.uCloudDark,uSubmerge:un.uSubmerge},
  vertexShader:`
  attribute vec3 aSeed;
  uniform float t,uSubmerge;
  varying float vAlpha;
  void main(){
   vec3 span=vec3(32.,20.,32.);
   vec3 drift=vec3(sin(t*.25+aSeed.z)*.8,t*(.18+.22*aSeed.x),cos(t*.22+aSeed.z)*.8);
   vec3 rel=mod(position*span+drift-cameraPosition,span)-.5*span;
   vec3 wp=cameraPosition+rel;
   float dist=length(rel);
   vec4 v=viewMatrix*vec4(wp,1.);
   gl_Position=projectionMatrix*v;
   gl_PointSize=clamp(aSeed.y*28./max(1.,-v.z),1.2,7.5);
   float underSurf=1.-smoothstep(-1.4,.15,wp.y);
   vAlpha=uSubmerge*underSurf*smoothstep(.9,2.8,dist)*(1.-smoothstep(9.,16.,dist))*(.22+.32*aSeed.x);
  }`,
  fragmentShader:`
  uniform float flash,uNight,uCloudDark;
  varying float vAlpha;
  void main(){
   float d=length(gl_PointCoord-.5);
   float mask=1.-smoothstep(.15,.49,d);
   float dayVis=(1.-uNight)*mix(1.,.55,uCloudDark*.7);
   vec3 col=mix(vec3(.16,.44,.56),vec3(.56,.90,.98),dayVis)+flash*.45;
   gl_FragColor=vec4(col,vAlpha*mask);
  }`
 }))
 snow.frustumCulled=false;snow.renderOrder=4
 scene.add(snow)
 const bCount=small?180:420
 const bGeo=new T.BufferGeometry()
 const bPos=new T.BufferAttribute(new Float32Array(bCount*3),3)
 const bInfo=new T.BufferAttribute(new Float32Array(bCount*2),2)
 bGeo.setAttribute('position',bPos);bGeo.setAttribute('aInfo',bInfo)
 const bubbles=new T.Points(bGeo,new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  uniforms:{flash:un.flash,uNight:un.uNight,uCloudDark:un.uCloudDark,uSubmerge:un.uSubmerge},
  vertexShader:`
  attribute vec2 aInfo;
  uniform float uSubmerge;
  varying float vAlpha;
  void main(){
   vec4 v=modelViewMatrix*vec4(position,1.);
   gl_Position=projectionMatrix*v;
   gl_PointSize=clamp(aInfo.y*480./max(1.,-v.z),1.5,18.);
   vAlpha=aInfo.x*uSubmerge*smoothstep(.6,2.2,-v.z);
  }`,
  fragmentShader:`
  uniform float flash,uNight,uCloudDark;
  varying float vAlpha;
  void main(){
   vec2 uv=gl_PointCoord-.5;
   float r=length(uv);
   float rim=smoothstep(.18,.44,r)*(1.-smoothstep(.42,.5,r));
   float core=1.-smoothstep(.0,.48,r);
   float glint=exp(-22.*dot(uv-vec2(-.12,-.16),uv-vec2(-.12,-.16)));
   float dayVis=(1.-uNight)*mix(1.,.6,uCloudDark*.65);
   vec3 col=mix(vec3(.18,.52,.66),vec3(.78,.97,1.),clamp(dayVis*.75+rim*.65+glint,0.,1.))+flash*.45;
   gl_FragColor=vec4(col,vAlpha*(core*.34+rim*.68+glint*.55));
  }`
 }))
 bubbles.frustumCulled=false;bubbles.renderOrder=5
 scene.add(bubbles)
 const pool=Array.from({length:bCount},()=>({age:9,life:1,x:0,y:-99,z:0,vx:0,vy:0,vz:0,sz:.04}))
 const src=new T.Vector3()
 let last=0,idx=0,budget=0
 return (ship,b,g,ws,ev,sub)=>{
  const active=sub>.005
  snow.visible=bubbles.visible=active
  if(!active){last=b.t;return}
  const dt=Math.max(.001,Math.min(.12,b.t-last));last=b.t
  const prop=Math.min(1,Math.abs(b.throttle)*1.1+Math.abs(b.speed)*.09)
  const slam=Math.max(b.impact,Math.max(0,b.bow-.15)*.8)
  budget+=bCount*dt*(.14+prop*1.15+slam*1.8)
  const sinY=Math.sin(b.yaw),cosY=Math.cos(b.yaw)
  const rand=Math.random
  while(budget>=1){
   budget--
   const p=pool[idx];idx=(idx+1)%bCount
   const atProp=rand()<(.72-slam*.3)
   if(atProp){
    src.set((rand()-.5)*.9,-1.72+(rand()-.5)*.42,9.5+rand()*1.3).applyMatrix4(ship.matrixWorld)
    const dir=b.throttle<-.08?-1:1
    const jet=(.9+prop*3.2)*dir
    p.vx=sinY*jet+(rand()-.5)*1.1
    p.vz=cosY*jet+(rand()-.5)*1.1
    p.vy=(rand()-.3)*.7
    p.sz=.025+rand()*.065
   }else{
    const side=rand()>.5?1:-1
    src.set(side*(.3+rand()*2.1),-1.2+rand()*1.4,-9.0+rand()*12.0).applyMatrix4(ship.matrixWorld)
    p.vx=(rand()-.5)*1.2;p.vz=(rand()-.5)*1.2;p.vy=-.5-rand()*1.4
    p.sz=.03+rand()*.08
   }
   p.x=src.x;p.y=src.y;p.z=src.z;p.age=0;p.life=1.2+rand()*2.2
  }
  for(let i=0;i<bCount;i++){
   const p=pool[i]
   p.age+=dt
   if(p.age<p.life){
    p.vy+=(1.35-p.vy)*Math.min(1,dt*1.6)
    p.vx*=Math.exp(-dt*1.2);p.vz*=Math.exp(-dt*1.2)
    p.x+=p.vx*dt+Math.sin(b.t*3.5+i)*.18*dt
    p.y+=p.vy*dt
    p.z+=p.vz*dt+Math.cos(b.t*3.1+i)*.18*dt
    const surf=sea(p.x,p.z,b.t,g,ws,ev)
    if(p.y>surf-.08)p.age=p.life
   }
   const alive=p.age<p.life
   const fade=alive?Math.min(1,p.age*5)*(1-p.age/p.life):0
   bPos.setXYZ(i,p.x,p.y,p.z)
   bInfo.setXY(i,fade*.82,p.sz)
  }
  bPos.needsUpdate=bInfo.needsUpdate=true
 }
}

// Volumetric underwater god rays, depth absorption, ship shadow column, and surfacing lens drain.
export function underwaterLens(small){
 const postCam=new T.OrthographicCamera(-1,1,1,-1,0,1)
 const postScene=new T.Scene()
 const uniforms={
  uFeed:{value:null},uTime:{value:0},uSubmerge:{value:0},uCamDepth:{value:0},uSurfWet:{value:0},
  uAspect:{value:1.6},uTanHalf:{value:.62},uFlash:{value:0},uNight:{value:0},uCloudDark:{value:1},uLamp:{value:1},
  uCamPos:{value:new T.Vector3()},uCamFwd:{value:new T.Vector3(0,0,-1)},
  uCamRight:{value:new T.Vector3(1,0,0)},uCamUp:{value:new T.Vector3(0,1,0)},
  uSunDir:{value:new T.Vector3(0,1,0)},uMoonDir:{value:new T.Vector3(0,1,0)},
  uSunCol:{value:new T.Color(1,.94,.82)},uShipPos:{value:new T.Vector3()},
  uLampAft:{value:new T.Vector3()},uLampBow:{value:new T.Vector3()},
  uLampPort:{value:new T.Vector3()},uLampStbd:{value:new T.Vector3()}
 }
 const mat=new T.ShaderMaterial({
  uniforms,toneMapped:false,depthTest:false,depthWrite:false,
  vertexShader:`
  varying vec2 vUv;
  void main(){
   vUv=uv;
   gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
  }`,
  fragmentShader:`
  varying vec2 vUv;
  uniform sampler2D uFeed;
  uniform float uTime,uSubmerge,uCamDepth,uSurfWet,uAspect,uTanHalf,uFlash,uNight,uCloudDark,uLamp;
  uniform vec3 uCamPos,uCamFwd,uCamRight,uCamUp,uSunDir,uMoonDir,uSunCol,uShipPos,uLampAft,uLampBow,uLampPort,uLampStbd;
  vec3 lampShaft(vec3 rd,vec3 camPos,vec3 lPos,vec3 tint,float str){
   vec3 rel=lPos-camPos;
   float d2=dot(rel,rel);
   if(d2>6400.)return vec3(0.);
   float dist=sqrt(d2);
   vec3 dir=rel/max(.001,dist);
   float al=dot(rd,dir);
   if(al<0.)return vec3(0.);
   float halo=pow(max(.0001,al),26.)*.52+pow(max(.0001,al),90.)*1.05;
   vec3 pMin=camPos+rd*max(0.,dot(rel,rd));
   float dLine=length(pMin-vec3(lPos.x,min(lPos.y-1.6,pMin.y),lPos.z));
   float colCone=exp(-dLine*.48)*smoothstep(-.35,.65,al)*smoothstep(-.75,.35,rd.y);
   float rip=.84+.16*sin(rd.x*24.+rd.z*21.+uTime*2.6);
   float att=exp(-uCamDepth*.055)*exp(-dist*.036);
   return tint*str*att*rip*(halo*.85+colCone*.55);
  }
  void main(){
   vec2 ndc=vUv*2.-1.;
   vec3 rd=normalize(uCamFwd+uCamRight*(ndc.x*uAspect*uTanHalf)+uCamUp*(ndc.y*uTanHalf));
   vec2 wob=vec2(sin(vUv.y*13.+uTime*2.1),cos(vUv.x*11.-uTime*1.8))*.0024*(uSubmerge*uSubmerge);
   float drainW=uSurfWet*(1.-uSubmerge);
   vec2 dOff=vec2(0.);
   float dGlint=0.,dMask=0.;
   if(drainW>.01){
    float wFade=smoothstep(.01,.35,drainW)*drainW;
    float lineY=mix(-.15,.82,pow(drainW,.75))+sin(vUv.x*7.5+uTime*2.4)*.03+sin(vUv.x*17.-uTime*3.1)*.012;
    float sheet=1.-smoothstep(lineY-.08,lineY+.04,vUv.y);
    float rim=exp(-pow((vUv.y-lineY)/.035,2.))*wFade;
    vec2 sc=vec2(vUv.x*uAspect,vUv.y);
    vec2 g1=sc*vec2(7.5,5.2)+vec2(0.,uTime*.55+(1.-drainW)*2.4);
    vec2 id1=floor(g1),gv1=fract(g1)-.5;
    float h1=fract(sin(dot(id1,vec2(127.1,311.7)))*43758.5453);
    float h2=fract(sin(dot(id1,vec2(269.5,183.3)))*43758.5453);
    vec2 dp1=gv1-vec2((h1-.5)*.45,(h2-.5)*.38);
    dp1.y*=1.35;
    float r1=length(dp1);
    float drop1=(1.-smoothstep(.08,.24,r1))*step(.46,h1)*wFade;
    vec2 g2=sc*vec2(14.,10.)+vec2(3.1,uTime*.85+(1.-drainW)*3.6);
    vec2 id2=floor(g2),gv2=fract(g2)-.5;
    float h3=fract(sin(dot(id2,vec2(113.5,271.9)))*43758.5453);
    vec2 dp2=gv2-vec2((h3-.5)*.42,0.);
    dp2.y*=1.55;
    float r2=length(dp2);
    float drop2=(1.-smoothstep(.06,.19,r2))*step(.58,h3)*wFade;
    float edgeBias=.35+.65*smoothstep(.15,.85,length(ndc*vec2(.9,1.)));
    dMask=clamp((drop1+drop2*.7)*edgeBias+rim*.45,0.,1.);
    dOff=(dp1*drop1*.048+dp2*drop2*.032)*edgeBias+vec2(cos(vUv.x*11.+uTime*2.6),-.65)*sheet*wFade*.0055;
    dGlint=(pow(max(0.,1.-r1*4.2),2.)*drop1+pow(max(0.,1.-r2*5.2),2.)*drop2*.6)*edgeBias+rim*.32;
   }
   vec3 col=texture2D(uFeed,clamp(vUv+wob+dOff,vec2(.002),vec2(.998))).rgb;
   if(uSubmerge>.002){
    float dAtt=clamp(uCamDepth/18.,0.,1.);
    float dayVis=(1.-uNight)*mix(1.,.54,uCloudDark*.74);
    float rayEnergy=(dayVis+uNight*mix(.24,.10,uCloudDark)+uFlash*.95)*exp(-uCamDepth*.034);
    vec3 lDir=uNight>.5?uMoonDir:uSunDir;
    vec3 raySrc=normalize(mix(vec3(0.,1.,0.),vec3(lDir.x,max(.18,lDir.y),lDir.z),.52));
    vec3 upRef=abs(raySrc.z)<.9?vec3(0.,0.,1.):vec3(1.,0.,0.);
    vec3 rx=normalize(cross(upRef,raySrc));
    vec3 ry=cross(raySrc,rx);
    vec2 fan=vec2(dot(rd,rx),dot(rd,ry));
    float ang=atan(fan.y,fan.x);
    float radial=length(fan);
    float align=dot(rd,raySrc);
    float w1=sin(ang*7.+sin(ang*3.-uTime*.34)*1.25+uTime*.26);
    float w2=sin(ang*13.-uTime*.40+cos(ang*5.+uTime*.22)*1.1);
    float w3=sin(ang*23.+uTime*.54-sin(ang*9.-uTime*.29)*.8);
    float w4=sin(ang*37.-uTime*.70);
    float shafts=pow(.5+.5*w1,2.2)*.42+pow(.5+.5*w2,2.8)*.30+pow(.5+.5*w3,3.6)*.18+pow(.5+.5*w4,4.2)*.10;
    float cone=exp(-radial*radial*1.35)*smoothstep(-.42,.52,align);
    float reach=smoothstep(-.82,.28,rd.y);
    vec3 toShip=uShipPos-uCamPos;
    float shipDist=length(toShip);
    vec3 shipDir=toShip/max(.001,shipDist);
    float shipHoriz=length((rd-shipDir*dot(rd,shipDir))*vec3(1.,.24,1.));
    float underShip=(1.-smoothstep(.08,.44,shipHoriz))*smoothstep(-.25,.85,dot(rd,shipDir))*(1.-smoothstep(6.,52.,shipDist));
    float rayMask=shafts*cone*reach*(1.-.70*underShip);
    float sunHalo=pow(max(0.,align),5.0)*.44+pow(max(0.,align),18.)*.78;
    vec3 rayCol=mix(vec3(.25,.56,.63),vec3(.82,.98,1.),clamp(.38+.48*sunHalo,0.,1.));
    rayCol=mix(rayCol,uSunCol*.42+vec3(.40,.80,.88),.22*(1.-uNight));
    col*=mix(vec3(1.),vec3(.83-.12*dAtt,.97,1.),uSubmerge*.62);
    vec3 abyssTint=mix(vec3(.008,.027,.042),vec3(.032,.134,.178),dayVis);
    float edgeDark=smoothstep(.20,1.30,length(ndc))*uSubmerge*.34;
    col=mix(col,abyssTint,edgeDark*(1.-smoothstep(.15,.75,rd.y)));
    col+=(1.-col)*rayCol*(rayMask*.48+sunHalo*.29)*rayEnergy*(uSubmerge*uSubmerge);
    if(uLamp>.02){
     vec3 lampGlow=lampShaft(rd,uCamPos,uLampAft,vec3(1.,.64,.28),.62)
      +lampShaft(rd,uCamPos,uLampBow,vec3(1.,.78,.44),.42)
      +lampShaft(rd,uCamPos,uLampPort,vec3(1.,.22,.12),.30)
      +lampShaft(rd,uCamPos,uLampStbd,vec3(.18,1.,.66),.30);
     col+=(1.-col)*lampGlow*vec3(.72,.94,1.)*uLamp*(uSubmerge*uSubmerge);
    }
   }
   if(drainW>.01){
    vec3 glintCol=mix(vec3(.55,.72,.82),uSunCol*.5+vec3(.45,.60,.68),.4*(1.-uNight));
    col+=glintCol*dGlint*.14*(1.-.65*uNight)*(1.-col*.45);
   }
   gl_FragColor=vec4(clamp(col,0.,1.),1.);
  }`
 })
 postScene.add(new T.Mesh(new T.PlaneGeometry(2,2),mat))
 const pixels=new T.Vector2(),fwd=new T.Vector3(),right=new T.Vector3(),up=new T.Vector3()
 let fb=null
 return (renderer,cam,sub,camDepth,surfWet,t,light,env,shipObj)=>{
  if(sub<=.002&&surfWet<=.01)return
  const u=mat.uniforms
  cam.matrixWorld.extractBasis(right,up,fwd)
  fwd.negate()
  u.uTime.value=t;u.uSubmerge.value=sub;u.uCamDepth.value=camDepth;u.uSurfWet.value=surfWet
  u.uAspect.value=cam.aspect;u.uTanHalf.value=Math.tan(cam.fov*Math.PI/360)
  u.uFlash.value=light;u.uNight.value=env?.night??0;u.uCloudDark.value=env?.cloudDark??1;u.uLamp.value=env?.lamp??1
  u.uCamPos.value.copy(cam.position)
  u.uCamFwd.value.copy(fwd);u.uCamRight.value.copy(right);u.uCamUp.value.copy(up)
  if(env?.sunDir)u.uSunDir.value.copy(env.sunDir)
  if(env?.moonDir)u.uMoonDir.value.copy(env.moonDir)
  if(env?.sunCol)u.uSunCol.value.copy(env.sunCol)
  if(shipObj?.matrixWorld){
   u.uLampAft.value.set(0,4.5,3.8).applyMatrix4(shipObj.matrixWorld)
   u.uLampBow.value.set(0,3.92,-9.65).applyMatrix4(shipObj.matrixWorld)
   u.uLampPort.value.set(-2.42,5.48,-1.9).applyMatrix4(shipObj.matrixWorld)
   u.uLampStbd.value.set(2.42,5.48,-1.9).applyMatrix4(shipObj.matrixWorld)
   u.uShipPos.value.copy(shipObj.position)
  }else if(shipObj){
   u.uShipPos.value.copy(shipObj)
   u.uLampAft.value.copy(shipObj).add({x:0,y:4.5,z:3.8})
   u.uLampBow.value.copy(shipObj).add({x:0,y:3.92,z:-9.65})
   u.uLampPort.value.copy(shipObj).add({x:-2.42,y:5.48,z:-1.9})
   u.uLampStbd.value.copy(shipObj).add({x:2.42,y:5.48,z:-1.9})
  }
  const size=renderer.getDrawingBufferSize(pixels)
  if(!fb||fb.image.width!==size.x||fb.image.height!==size.y){
   fb?.dispose()
   fb=new T.FramebufferTexture(size.x,size.y)
  }
  renderer.copyFramebufferToTexture(fb)
  u.uFeed.value=fb
  const prevAuto=renderer.autoClear
  renderer.autoClear=false
  renderer.render(postScene,postCam)
  renderer.autoClear=prevAuto
 }
}

