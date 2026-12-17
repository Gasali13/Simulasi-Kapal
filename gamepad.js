// Standard Gamepad mapping. Require centered triggers after reconnection.
export function gamepad({ship,change,select,getChannel,look,zoom,center,notify,paused}){
 let index=-1,prev=[],armed=false,ownsGas=false,blocked=false
 const axis=v=>Math.sign(v)*Math.max(0,(Math.abs(v)-.15)/.85)
 function release(){
  if(ownsGas)ship.throttle=0
  ownsGas=armed=false
  prev=[]
 }
 function disconnect(){
  if(index!==-1)notify('Gamepad terputus')
  index=-1
  release()
 }
 window.addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index===index)disconnect()})
 window.addEventListener('blur',()=>{blocked=true;release()})
 window.addEventListener('focus',()=>{blocked=false})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)release()})
 return dt=>{
  if(blocked||document.hidden||paused()){release();return 0}
  let list
  try{list=navigator.getGamepads?.()||[]}catch{release();return 0}
  const pad=list[index]||Array.from(list).find(p=>p?.connected && p.mapping==='standard')
  if(!pad?.connected){if(index!==-1)disconnect();return 0}
  const buttons=pad.buttons.map(k=>k.pressed)
  if(index!==pad.index){
   release();index=pad.index
   notify('Gamepad aktif · A kamera · B CCTV · LB/RB zoom')
   prev=buttons
  }
  const trigger=i=>Math.max(0,((pad.buttons[i]?.value||0)-.045)/.955)
  const rt=trigger(7),lt=trigger(6)
  const steer=axis(pad.axes[0]||0),x=axis(pad.axes[2]||0),y=axis(pad.axes[3]||0)
  if(!armed){
   prev=buttons
   if(!rt&&!lt&&!steer&&!x&&!y)armed=true
   return 0
  }
  const press=i=>buttons[i]&&!prev[i]

  if(rt||lt||ownsGas){
   ship.throttle=rt-lt
   ownsGas=!!(rt||lt)
  }
  if(x||y)look(-x*dt*2.1,-y*dt*1.48)
  const zoomDir=(+!!buttons[4])-(+!!buttons[5])
  if(zoomDir&&zoom)zoom(zoomDir*dt*.85)
  if(press(11))center()
  if(press(0))change()
  if(press(1))select(getChannel()<0?0:-1)
  if(press(2))select(getChannel()<0?3:(getChannel()+3)%4)
  if(press(3))select((getChannel()+1)%4)
  for(let i=0;i<4;i++)if(press(12+i))select(i)
  prev=buttons
  return steer
 }
}

