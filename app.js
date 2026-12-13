import {readPart} from './parts.js?v=370a84769e';
import {drawHero} from './hero.js?v=370a84769e';
import {renderer} from './engine.js?v=370a84769e';
import {createWalker,loadTerrain} from './walk.js?v=370a84769e';
const $=id=>document.getElementById(id), all=s=>[...document.querySelectorAll(s)], clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), on=(id,fn)=>$(id).addEventListener('click',fn);
const paths={
 bud:'M12 22V11M12 15C5 15 2 12 2 6C9 6 12 9 12 15M12 11Q12 2 22 2Q22 11 12 11',
 sun:'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 1V4M12 20V23M1 12H4M20 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',
 leaf:'M6 18C0 7 16 7 20 2C23 16 16 23 6 18ZM3 22L15 11',
 snow:'M12 2V22M3 7L21 17M3 17L21 7M9 4L12 7L15 4M9 20L12 17L15 20M3 10L7 9L6 5M21 14L17 15L18 19M6 19L7 15L3 14M18 5L17 9L21 10',
 person:'M16 7a4 4 0 1 1-8 0a4 4 0 1 1 8 0M4 21C4 10 20 10 20 21Z',
 soar:'M3 18L21 3L16 20L10 15L3 18ZM10 15L21 3M5 21L9 19',
 wave:'M2 8Q5 5 8 8T14 8T22 8M2 13Q5 10 8 13T14 13T22 13M2 18Q5 15 8 18T14 18T22 18',
 down:'M12 2V16M5 10L12 17L19 10M4 21H20',
 mute:'M11 4L5 9H2V15H5L11 20Z M16 9L22 15 M22 9L16 15',
 sound:'M11 4L5 9H2V15H5L11 20Z M15 8Q19 12 15 16 M18 4Q26 12 18 20',
 pin:'M20 10C20 16 12 22 12 22S4 16 4 10A8 8 0 1 1 20 10Z M15 10a3 3 0 1 0-6 0a3 3 0 1 0 6 0',
 share:'M8 11L16 6 M8 13L16 18 M8.5 12a3 3 0 1 1-6 0a3 3 0 1 1 6 0 M22 5a3 3 0 1 1-6 0a3 3 0 1 1 6 0 M22 19a3 3 0 1 1-6 0a3 3 0 1 1 6 0',
 help:'M22 12a10 10 0 1 1-20 0a10 10 0 1 1 20 0 M9 9C9 5 15 5 15 9C15 12 12 11 12 14M12 17v.4',
 full:'M3 9V3H9 M15 3H21V9 M21 15V21H15 M9 21H3V15',small:'M9 3V9H3 M15 3V9H21 M3 15H9V21 M15 21V15H21',
 map:'M2 5L9 2 15 5 22 2V19L15 22 9 19 2 22Z M9 2V19 M15 5V22',
 cube:'M2.5 6.5L12 1.5 21.5 6.5V17.5L12 22.5 2.5 17.5Z M2.5 6.5L12 12 21.5 6.5 M12 12V22',
 walk:'M15.5 3.5a1.8 1.8 0 1 1-3.6 0a1.8 1.8 0 1 1 3.6 0 M5 13L7 9 12 7 16 12 20 13 M12 7L10 14 14 16 16 22 M10 14L8 19 4 22',
 reset:'M5 6.5A9 9 0 1 1 3.5 15 M5 2V7H10',
 plus:'M12 4V20 M4 12H20',minus:'M4 12H20',
 enlarge:'M14 3H21V10 M21 3L14 10 M10 21H3V14 M3 21L10 14',
 grid:'M3 3H10V10H3Z M14 3H21V10H14Z M3 14H10V21H3Z M14 14H21V21H14Z',
 close:'M5 5L19 19 M5 19L19 5',eye:'M1 12Q12-4 23 12Q12 28 1 12 M16 12a4 4 0 1 1-8 0a4 4 0 1 1 8 0',
 search:'M18 10a8 8 0 1 1-16 0a8 8 0 1 1 16 0 M16 16L22 22'
};
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>';
all('[data-icon]').forEach(b=>b.insertAdjacentHTML('afterbegin',icon(b.dataset.icon)));
const coarse=matchMedia('(pointer:coarse) and (hover:none)');
const isHandheld=()=>coarse.matches||!!navigator.userAgentData?.mobile||(navigator.maxTouchPoints>1&&/iPhone|iPad|Android|Macintosh/.test(navigator.userAgent));
let touch=isHandheld();
const noMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
const places=await readPart(asset('places.json'),true);
const byId=Object.fromEntries(places.map(o=>[o.id,o]));
byId.sunyang.detail='横街上的二层酒楼门面很宽，门前竹木搭成的彩楼缀满绢花和成对的灯笼。青红两条长幡分列两旁，门边方灯箱上还写着「正店」。';
byId.sunyang.tip='绕到侧面看看灯箱上的题字';
let graph,ready=false,failure=false,level=-1,downloading=false,mode='orbit',selected=null,labels=true,moving=false,elapsed=0;
const world=$('world'),stage=$('stage'),splash=$('splash'),story=$('story'),ortho=$('ortho'),pressed={},pointer=new Map();
const elements={};let gesture=null,startAt=0,lastTap=null,changed=true,toastTimer,joy=[0,0],sprinting=false,overdrive=false,buttonLook=null,blend=null,scrollTarget=null;
let walker,spots,terrainError=false,walkHintTimer,walkReturn=null;
const terrain=Promise.all([loadTerrain(asset('walk.bin'),asset('access.bin'),asset('air.bin')),readPart(asset('walkspots.json'),true)])
 .then(([grid,coords])=>{walker=createWalker(grid,noMotion);spots=coords})
 .catch(error=>{terrainError=true;console.error(error)});
const width=()=>innerWidth,height=()=>innerHeight,portrait=()=>width()<height()*.85;
function tell(text,ms=2600){clearTimeout(toastTimer);$('toast').textContent=text;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,ms)}
function toggleIcon(id,key,title){$(id).innerHTML=icon(key);$(id).setAttribute('aria-label',title);$(id).title=title}
function from(p,f){
 const [x,y,z]=f,d=x-p[0],e=y-p[1],h=p[2]-z;
 return {x,y,z,r:Math.hypot(d,e,h),a:Math.atan2(d,e),b:Math.atan2(h,Math.hypot(d,e))};
}
function start(){const v=from([34,-16,19],[0,3,3]);if(portrait()){v.r*=1.47;v.b=.75;v.a=-1.22}return v}
let view=start(),plan={x:0,y:19,k:1},cam;
function vector(v){
 let s=Math.sin(v.a),c=Math.cos(v.a),t=Math.sin(v.b),u=Math.cos(v.b);
 let axes=[c,-s,0,s*t,c*t,u,s*u,c*u,-t];
 let eye=[v.x-axes[6]*v.r,v.y-axes[7]*v.r,v.z-axes[8]*v.r];
 const fov=mode==='walk'?(portrait()?77:clamp(104-width()/height()*26,55,68)):(portrait()?62:48);
 let lens=1/Math.tan(fov*Math.PI/360);
 return {eye,axes,proj:[lens*height()/width(),lens]};
}
let third=true,season=0,bodyYaw=0,camRange=Infinity,camTime=0,actor=null,lastJump=-Infinity,heldSince=Infinity,tilt=0,camShort=false,roomToEase=false,seenTravel='',lastPosition=null,radarStamp=-1;
const seasons=all('[data-season]'),chart=$('radarMap').getContext('2d'),smallMap=$('minimap').querySelector('img');
for(const img of [ortho,smallMap])img.addEventListener('load',()=>{radarStamp=-100;drawRadar()});
function chooseSeason(n){
 if(!Number.isInteger(n)||n<0||n>3)return;
 season=n;seasons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===n)));changed=true;
}
seasons.forEach((b,i)=>b.onclick=()=>{chooseSeason(i);interrupt()});
function changeView(){
 if(mode!=='walk')return;
 third=!third;camRange=Infinity;interrupt();setEye();
}
function changeFlight(){
 lastJump=-Infinity;
 if(mode!=='walk')return;
 if(!walker.toggleFlight()){tell(walker.state.flying?'请移至开阔处降落':'请到开阔处起飞');return}
 $('walkHint').hidden=true;interrupt();setEye();
 if(walker.state.landing)$('toast').hidden=true;
 if(walker.state.flying&&!walker.state.landing&&!touch)tell('长按空格上升　·　Q 下降　·　双击空格降落',2800);
}
function tapJump(){
 const now=performance.now();heldSince=now;
 if(now-lastJump<=345){lastJump=-Infinity;changeFlight();return}
 lastJump=now;
 if(!walker.state.flying&&!walker.state.swimming)walker.jump();
}
on('fly',changeFlight);on('perspective',changeView);on('radar',()=>goMode('plan'));
function follow(){
 actor=null;
 if(mode!=='walk'||!walker)return;
 const p=walker.state,now=performance.now(),dt=clamp((now-camTime)/1000,0,.1);camTime=now;
 const afloat=p.swimming,air=p.flying;
 let visible=third;
 if(third){
  // Stop before a wall immediately, ease back out once the obstruction passes.
  const wet=clamp((.35-p.z)/1.65,0,1),target=Math.max(.26,p.eyeZ-.51+.47*wet),distance=(air?4.15:3.3-wet*.4)*(portrait()?.87:1);
  const riverSide=Math.sign(p.y),shore=clamp((Math.abs(p.y)-10.8)/2.65,0,1)*clamp((2.08-p.z)/2.4,0,1)*clamp((18-Math.abs(p.y))/2,0,1);
  // Keep the camera's pivot above the quay while stepping into deep water.
  const shift=clamp((Math.abs(p.y)-10.4)/2.65,0,1)*clamp((Math.abs(p.x)-4.4)/2.2,0,1)*Math.max(0,2.49-target);
  const b0=clamp(view.b+(afloat?.195:air?.235:.108),afloat?-.035:air?-.95:-.26,1.43);
  const lookIn=clamp(.36-riverSide*Math.cos(view.a),0,1);
  const base=Math.max(b0,shore*lookIn*.72+(1-shore*lookIn)*b0);
  const pivot=[p.x,p.y,target+shift],v={x:p.x,y:pivot[1],z:pivot[2],b:base,a:view.a,r:distance};
  if(!Number.isFinite(camRange)){tilt=0;camShort=false}
  const clear=angle=>walker.cameraDistance(pivot,vector({...v,b:angle}).eye);
  let safe=clear(base),extra=0;
  // Prefer a lifted boom at a quay instead of switching between two viewpoints.
  if(safe<distance-.08){
   let score=safe;
   for(let q=base+.115;q<=1.54;q+=.115){
    const room=clear(Math.min(q,1.43)),cost=room-(q-base)*.86;
    if(cost>score+.06){extra=Math.min(q,1.43)-base;score=cost}
    if(room>=distance-.04)break;
   }
  }
  const rate=extra>tilt?12:5;
  tilt+=(extra-tilt)*(1-Math.exp(-dt*rate));
  if(Math.abs(extra-tilt)<.003)tilt=extra;
  v.b=Math.min(1.43,base+tilt);
  if(tilt>0)safe=clear(v.b);
  if(safe<1.38&&extra>tilt&&clear(base+extra)>1.6){
   tilt=extra;v.b=base+extra;safe=clear(v.b);
  }
  camRange=Math.min(safe,camRange+.22*dt+Math.max(0,safe-camRange)*(1-Math.exp(-dt*7)));
  roomToEase=tilt!==extra||safe-camRange>.001;
  camShort=camRange<(camShort?(afloat?1.1:1.44):(afloat?.68:.96));
  visible=!camShort;
  if(visible){
   cam=vector({...v,r:camRange});
   if(shift>.001){
    const aim=from(cam.eye,[p.x,p.y,target]);
    const corrected=vector(aim);
    cam.axes=corrected.axes;
   }
  }
 }else {camRange=Infinity;roomToEase=false}
 actor={...p,yaw:bodyYaw,visible};cam.drawHero=drawHero;
 lastPosition=[p.x,p.y,p.z];
 const state=String(third)+air+afloat+p.landing;
 if(seenTravel!==state){
  seenTravel=state;
  if(air||afloat)$('walkHint').hidden=true;
  $('who').textContent=third?'第三人称':'第一人称';
  $('perspective').title=third?'切换至第一人称 · V':'切换至第三人称 · V';
  $('perspective').setAttribute('aria-pressed',String(third));
  $('perspective').querySelector('svg').outerHTML=icon(third?'person':'eye');
  $('flyText').textContent=p.landing?'悬停':air?'降落':'御剑';
  $('fly').setAttribute('aria-pressed',String(air));
  $('fly').title=p.landing?'停止降落':air?'就近降落 · 双击空格':'御剑飞行 · 双击空格';
  $('fly').setAttribute('aria-label',$('fly').title);
  $('jumpText').textContent=air?'上升':afloat?'双击御剑':'跳跃';
  $('jump').setAttribute('aria-label',air?'按住上升，双击降落':afloat?'双击御剑起飞':'跳跃，双击御剑起飞');
  $('descend').hidden=!air;$('actionState').hidden=!air&&!afloat;
 }
 const status=air?(p.landing?'正在降落':'御剑')+'  ·  '+Math.max(0,Math.round(p.z))+' 米':afloat?'游泳中':'';
 if($('actionState').textContent!==status)$('actionState').textContent=status;
}
function drawRadar(){
 if(!actor||mode!=='walk'||!chart)return;
 const now=performance.now();
 if(now-radarStamp<30)return;radarStamp=now;
 const {x,y,z,flying,swimming}=actor,R=192,scale=R/(flying?clamp(43+1.6*z,43,108):37);
 const c=chart,img=ortho.complete&&ortho.naturalWidth?ortho:smallMap;
 c.save();c.translate(R,R);c.fillStyle='#66796c';c.fillRect(-R,-R,384,384);
 if(img.naturalWidth)c.drawImage(img,(-160-x)*scale,(y-172)*scale,320*scale,280*scale);
 c.fillStyle='#1237332b';c.fillRect(-R,-R,384,384);
 let name=swimming?'汴河':Math.abs(x)<5.5&&Math.abs(y)<18?'虹桥':Math.abs(y)<15?'汴河':y>88?'城内街巷':y>74?'城门楼':y>17?(x<-50?'柳岸村舍':'北岸街市'):'南岸街市';
 let nearest=8.2;
 for(const item of places){
  const dx=item.focus[0]-x,dy=y-item.focus[1],d=Math.hypot(dx,dy);
  if(d<nearest&&!swimming&&name!=='虹桥'&&item.id!=='barge'){name=item.name;nearest=d}
  if(d*scale>177||d*scale<33)continue;
  c.beginPath();c.arc(dx*scale,dy*scale,6.2,0,2*Math.PI);c.fillStyle='#ffe8a5';c.fill();c.strokeStyle='#453625';c.lineWidth=3.2;c.stroke();
 }
 if($('locality').textContent!==name)$('locality').textContent=name;
 c.rotate(view.a);
 const grad=c.createRadialGradient(0,0,2,0,0,R);
 grad.addColorStop(0,'#fffad6e5');grad.addColorStop(1,'#ffefb800');
 c.fillStyle=grad;c.beginPath();c.moveTo(0,0);c.arc(0,0,R,-2.14,-1.002);c.closePath();c.fill();
 c.shadowColor='#352311';c.shadowBlur=9;
 c.beginPath();c.moveTo(0,-32);c.lineTo(22,22);c.lineTo(0,13);c.lineTo(-22,22);c.closePath();
 c.fillStyle='#c3442b';c.strokeStyle='#fff8df';c.lineJoin='round';c.lineWidth=5;c.fill();c.stroke();c.restore();
}

function fix(){
 view.a%=Math.PI*2;view.r=clamp(view.r,.42,175);
 view.b=clamp(view.b,-1.37,1.557);
 if(mode!=='walk'){view.x=clamp(view.x,-158,158);view.y=clamp(view.y,-105,169)}
 view.z=clamp(view.z,-3,82);
 if(mode!='walk')view.b=Math.max(view.b,Math.asin(clamp((.52-view.z)/view.r,-.99,.99)));
 cam=vector(view);
 const minimum=mode==='walk'?.13:.48;if(cam.eye[2]<minimum){view.z+=minimum-cam.eye[2];cam=vector(view)}
 if(cam.eye[2]>172){view.z-=cam.eye[2]-172;cam=vector(view)}
 follow();changed=true;
}
fix();
const spacing=()=>Math.max(width()/320,height()/280);
function mapFix(){
 plan.k=clamp(plan.k,.5,15);const px=spacing()*plan.k;
 const X=Math.max(0,160-width()/(2*px)),Y=Math.max(0,140-height()/(2*px));
 plan.x=clamp(plan.x,-X,X);plan.y=clamp(plan.y,32-Y,32+Y);
 ortho.style.width=320*px+'px';ortho.style.height=280*px+'px';
 ortho.style.transform='translate3d('+(width()/2-(160+plan.x)*px)+'px,'+(height()/2-(172-plan.y)*px)+'px,0)';changed=true;
}
function mapAt(x,y){return [plan.x+(x-width()/2)/(spacing()*plan.k),plan.y-(y-height()/2)/(spacing()*plan.k)]}
function pinAt(f){
 if(mode==='plan')return [width()/2+(f[0]-plan.x)*spacing()*plan.k,height()/2-(f[1]-plan.y)*spacing()*plan.k,1];
 let p=cam.eye,m=cam.axes,x=f[0]-p[0],y=f[1]-p[1],z=f[2]-p[2],dot=i=>x*m[i]+y*m[i+1]+z*m[i+2],d=dot(6);
 return [width()/2*(1+cam.proj[0]*dot(0)/d),height()/2*(1-cam.proj[1]*dot(3)/d),d];
}
function update(){
 if(!changed)return;changed=false;
 let used=[],visible=0;
 const here=mode==='plan'&&lastPosition&&!storyOpen();
 $('you').hidden=!here;
 if(here){
  const [x,y]=pinAt(lastPosition);
  $('you').style.left=x+'px';$('you').style.top=y+'px';used.push([x,y+20]);
 }
 drawRadar();
 for(let item of places){
  let f=item.focus.slice();if(item.id==='bridge')f[2]=7.67;
  let [x,y,d]=pinAt(f),e=elements[item.id].pin;
  let allowed=labels&&!storyOpen()&&mode!=='walk'&&d>0&&x>53&&x<width()-53&&y>(width()<=820?175:149)&&y<height()-(width()<=820?120:135);
  if(mode!='plan'&&(d<2.4||d>Math.max(view.r*2.5,39)||(!['bridge','barge','tea','inn','gate','wharf','country'].includes(item.id)&&d>32)))allowed=false;
  if(mode!=='plan'&&selected===item&&d<14)allowed=false;
  if(mode==='plan'&&(item.id==='stalls'||item.id==='porcelain'||item.id==='lane')&&plan.k<2.1)allowed=false;
  if(allowed&&used.some(([a,b])=>Math.abs(a-x)<111&&Math.abs(b-y)<60))allowed=false;
  if(visible>=(mode==='plan'?12:portrait()?3:6))allowed=false;
  if(allowed){
   e.style.transform='translate3d('+Math.round(x)+'px,'+Math.round(y)+'px,0) translate(-50%,-100%)';
   visible++;used.push([x,y]);
  }
  e.hidden=!allowed;
 }
 $('needle').style.transform='rotate('+(-view.a)+'rad)';
 const ov=$('cone').parentElement,ww=ov.clientWidth,hh=ov.clientHeight;
 $('cone').style.left=clamp((cam.eye[0]+160)*ww/320,5,ww-5)+'px';
 $('cone').style.top=clamp((172-cam.eye[1])*ww/320-(ww*.875-hh)*.56,5,hh-5)+'px';
 $('cone').style.transform='translate(-50%,-50%) rotate('+view.a+'rad)';
}
function interrupt(){blend=null;scrollTarget=null;moving=true;startAt=performance.now();$('hint').style.opacity=0}
function glide(dest,ms=900){
 if(noMotion||!ready){view=dest;fix();return}
 const origin={...view},off=dest.a-origin.a;
 dest.a=origin.a+Math.atan2(Math.sin(off),Math.cos(off));
 blend={origin,dest,time:performance.now(),ms};scrollTarget=null;
}
function storyOpen(){return !story.hidden}
function compact(){return width()<=820||height()<=580}
function ui(){
 const isMap=mode==='plan',street=mode==='walk',open=storyOpen();
 document.body.classList.toggle('reading',open);document.body.classList.toggle('planMode',isMap);
 ['orbit','plan','walk'].forEach(id=>$(id).setAttribute('aria-pressed',id===mode));
 $('dock').hidden=street||open;$('minimap').hidden=isMap||open||street;
 $('trayCompact').hidden=!(street||open);
 document.body.classList.toggle('walkMode',street);
 document.body.classList.toggle('touchMode',touch);
 $('touchPad').hidden=!street||!touch;
 $('radar').hidden=!street||open;
 $('actionState').hidden=!street||!(walker?.state.flying||walker?.state.swimming);
 if((isMap||street)&&!ortho.dataset.started){ortho.src=asset('map.webp');ortho.dataset.started='1'}
 if(street)radarStamp=-100;
 if(!street){
  $('walkHint').hidden=true;
  if(document.pointerLockElement===stage)document.exitPointerLock();
 }
 world.setAttribute('aria-label',street?'步行视角。拖动环顾，方向键移动，Shift 加速，空格跳跃。':'三维场景。拖动旋转，滚动缩放，双击查看细节。');
 $('aerial').hidden=!isMap;$('north').hidden=isMap;
 world.hidden=isMap;splash.hidden=isMap||ready;
 $('hint').textContent=isMap?(failure?'当前设备使用高清俯瞰地图，可缩放并点选地标':'拖动平移　·　双击进入三维场景'):touch?'单指环绕　·　双指缩放及平移　·　双击靠近':'拖动环绕　·　滚轮缩放　·　右键平移　·　双击靠近';
 $('hint').style.opacity=1;
 if(isMap){if(!ortho.dataset.started){ortho.src=asset('map.webp');ortho.dataset.started='1'}mapFix()}
 if(ready||failure)$('loading').hidden=true;
 changed=true;update();
}
function setEye(){
 const p=walker.state,{a,b}=view,r=2.7,k=r*Math.cos(b);
 view={x:p.x+k*Math.sin(a),y:p.y+k*Math.cos(a),z:p.eyeZ-r*Math.sin(b),r,a,b};fix();
}
function walkHint(){
 clearTimeout(walkHintTimer);if(walker.state.flying||walker.state.swimming){$('walkHint').hidden=true;return}$('walkHint').hidden=false;
 walkHintTimer=setTimeout(()=>$('walkHint').hidden=true,6400);
}
function land(x,y,spot){
 $('toast').hidden=true;
 if(spot)[x,y]=spot;
 if(!walker.spawn(x,y))throw Error('附近没有可行走的地面');
 const p=walker.state;
 if(spot){
  const dx=spot[2]-p.x,dy=spot[3]-p.y;
  view.a=Math.atan2(dx,dy);
  view.b=clamp(Math.atan2(p.eyeZ-spot[4],Math.hypot(dx,dy)),-.54,.53);
 }
 bodyYaw=view.a;camRange=Infinity;setEye();walkHint();
}
function hideStory(){story.hidden=true;ui()}
function goMode(m,keep=false){
 if(m!=='plan'&&!ready){tell(failure?'此浏览器无法使用三维加速，请在地图上点选地点':'三维场景正在加载，请稍候');return}
 if(m==='walk'&&!walker){tell(terrainError?'步行地图未能加载，请刷新重试':'正在准备步行地图，请稍候');return}
 $('toast').hidden=true;
 const old=mode,at=selected,reading=storyOpen(),prevEye=cam.eye;
 const lastWalk=old==='walk'?{...view}:null;
 const canReturn=m==='walk'&&walkReturn&&!reading&&walkReturn.key===hash().split('&')[0];
 cleanKeys();
 if(!keep){story.hidden=true;selected=null}
 mode=m;blend=null;scrollTarget=null;
 if(m==='plan'&&old!=='plan'){
  plan.x=old==='walk'?walker.state.x:view.x;plan.y=old==='walk'?walker.state.y:view.y;
  plan.k=clamp(height()/Math.max(85,view.r*3)/spacing(),1.1,4.3);
 }else if(old==='plan'&&m!=='plan'){
  view={x:plan.x,y:plan.y,z:3,r:clamp(44/plan.k,9,68),a:0,b:.74};
 }
 if(m==='walk'&&old!=='walk'){
  const {x,y}=view;
  const nearby=old!=='plan'&&prevEye[2]<8&&view.r<14;
  const home=old==='orbit'&&Math.abs(x)<1.8&&Math.abs(y-3)<3&&view.r>20;
  const site=at&&(keep||reading||Math.hypot(x-at.focus[0],y-at.focus[1])<.25);
  view.b=.05;
  if(canReturn){
   view=walkReturn.view;setEye();walkHint();
  }else{
   land(nearby?prevEye[0]:x,nearby?prevEye[1]:y,site?spots[at.id]:home?spots.default:null);
  }
  walkReturn=null;
  if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
 }
 if(m==='orbit'&&old==='walk'){
  view.b=clamp(view.b,.33,1.05);view.r=6.3;view.z=Math.max(2,walker.state.z+1.4)
 }
 fix();ui();
 if(lastWalk&&m!=='walk')walkReturn={key:hash().split('&')[0],view:lastWalk};
}
function reset(){
 cleanKeys();walkReturn=null;lastPosition=null;
 selected=null;story.hidden=true;blend=null;scrollTarget=null;
 if(mode==='plan'){plan={x:0,y:18,k:1};mapFix()}
 else {mode='orbit';glide(start())}
 all('.short').forEach(e=>e.setAttribute('aria-pressed','false'));ui();
}
function visit(item,show=true){
 cleanKeys();walkReturn=null;
 if($('list').open)$('list').close();
 selected=item;story.hidden=!show;$('category').textContent=item.type+'　/　汴京';$('place').textContent=item.name;
 $('detail').textContent=item.detail;$('tip').textContent=item.tip;$('photo').src=asset('poi/'+item.id+'.jpg');$('photo').alt=item.name;
 if(ready&&mode!=='plan'){
   mode='orbit';let dest=from(item.eye,item.focus);
   if(portrait()&&dest.r>20)dest.r*=1.31;
   glide(dest,800);
 }else if(ready||failure||mode==='plan'){
   goMode('plan',true);plan.x=item.focus[0];plan.y=item.focus[1];plan.k=Math.max(plan.k,3.7);mapFix();
 }
 all('.short').forEach(e=>e.setAttribute('aria-pressed',e.dataset.id===item.id));
 $('visit').disabled=failure;
 $('visit').innerHTML=icon(mode==='plan'?'cube':'eye')+(mode==='plan'?'进入三维':'在此漫游');
 story.scrollTop=0;ui();
}
for(const p of places){
 const pin=document.createElement('button');pin.className='pin'+(p.id==='bridge'?' prime':'');pin.hidden=true;
 pin.innerHTML='<b>'+p.name+'</b><i></i>';pin.onclick=()=>visit(p);
 $('labels').append(pin);elements[p.id]={pin};
 const e=document.createElement('button');e.className='entry';e.innerHTML='<img loading="lazy" alt="" src="'+asset('poi/'+p.id+'.jpg')+'"><span>'+p.name+'</span>';
 e.onclick=()=>visit(p);$('catalog').append(e);elements[p.id].entry=e;
}
for(const id of ['bridge','barge','stalls','tea','inn','gate']){
 const p=byId[id],e=document.createElement('button');e.className='short';e.dataset.id=p.id;
 e.innerHTML='<img alt="" src="'+asset('poi/'+p.id+'.jpg')+'">'+p.name;
 e.onclick=()=>visit(p);$('quick').append(e);
}
function find(){
 let n=0,q=$('search').value.trim().toLowerCase();
 for(let p of places){let yes=!q||[p.name,p.type,p.detail,p.tip,p.id].join(' ').includes(q);elements[p.id].entry.hidden=!yes;n+=Number(yes)}
 $('nothing').hidden=!!n;
}
$('search').oninput=find;
function catalog(){cleanKeys();$('journeys').hidden=!ready||!walker;$('search').value='';find();$('list').showModal();$('list').scrollTop=0;if(touch)$('search').blur()}
function journey(travel){
 if(!ready||!walker)return;
 cleanKeys();$('list').close();story.hidden=true;selected=null;walkReturn=null;interrupt();
 mode='walk';third=true;camRange=Infinity;
 if(travel==='walk')land(0,0,spots.default);
 else{
  const fly=travel==='fly',spot=fly?[32,-8,13]:[-12,4,-1.32];
  view.a=bodyYaw=fly?-1.22:Math.PI/2;view.b=fly?.12:.04;
  if(walker.relocate(...spot,travel))setEye();else land(0,0,spots.default);
  $('walkHint').hidden=true;
  tell(fly?(touch?'按住上升或下降 · 双击上升降落':'空格上升 · Q 下降 · 双击空格降落'):(touch?'推动摇杆游泳 · 靠近空旷岸边上岸':'方向键游泳 · 靠近空旷岸边上岸'),2500)
 }
 ui();if(document.activeElement instanceof HTMLButtonElement)document.activeElement.blur();
}
on('onBridge',()=>journey('walk'));on('onRiver',()=>journey('swim'));on('onCloud',()=>journey('fly'));
on('browse',catalog);on('allSmall',catalog);on('help',()=>{cleanKeys();$('guide').showModal()});
all('dialog').forEach(d=>{d.querySelector('.dismiss').onclick=()=>d.close();d.addEventListener('click',e=>{if(e.target===d)d.close()})});
on('closeStory',hideStory);
on('next',()=>visit(places[(places.indexOf(selected)+1)%places.length]));
on('visit',()=>{if(!ready)return tell('三维场景正在加载，请稍候');story.hidden=true;if(mode==='plan'){mode='orbit';glide(from(selected.eye,selected.focus),650)}else goMode('walk',true);ui()});
on('brand',()=>{if(ready)mode='orbit';reset()});on('reset',reset);
on('minimap',()=>goMode('plan'));
for(let id of ['plan','walk','orbit'])on(id,()=>{if(id!==mode)goMode(id)});
on('north',()=>{if(mode==='walk')look(-view.a,0);else glide({...view,a:0},470)});
on('tags',()=>{labels=!labels;$('tags').setAttribute('aria-pressed',labels);toggleIcon('tags','pin',labels?'隐藏地标':'显示地标');changed=true;update()});
on('sound',async()=>{const a=$('river');if(!a.paused)a.pause();else try{await a.play()}catch{tell('浏览器未能播放环境声')}});
for(const ev of ['playing','pause'])$('river').addEventListener(ev,()=>{const on=!$('river').paused;toggleIcon('sound',on?'sound':'mute',on?'关闭环境声':'打开环境声');$('sound').setAttribute('aria-pressed',String(on))});
$('full').hidden=!document.fullscreenEnabled;
on('full',async()=>{try{document.fullscreenElement?await document.exitFullscreen():await document.documentElement.requestFullscreen()}catch{tell('当前窗口不支持全屏')}});
document.addEventListener('fullscreenchange',()=>toggleIcon('full',document.fullscreenElement?'small':'full',document.fullscreenElement?'退出全屏':'全屏'));
function hash(){
 const v=mode==='plan'?[plan.x,plan.y,plan.k]:[view.x,view.y,view.z,view.a,view.b,view.r];
 const p=mode==='walk'&&walker?.state;
 const location=p?'&view='+(third?'3':'1')+'&travel='+(p.flying?'fly':p.swimming?'swim':'walk')+'&pos='+[p.x,p.y,p.z].map(n=>+n.toFixed(4)).join(',')+'&face='+bodyYaw.toFixed(4):'';
 return '#'+mode+'='+v.map(n=>+n.toFixed(4)).join(',')+'&season='+season+location+(storyOpen()&&selected?'&at='+selected.id:'');
}
on('share',async()=>{
 cleanKeys();
 if(location.protocol==='file:')return tell('离线版可直接分享整个 HTML 文件');
 const url=location.href.split('#')[0]+hash();
 try{await navigator.clipboard.writeText(url);tell('当前视角的链接已复制')}catch{$('link').value=url;$('linkBox').showModal();$('link').select()}
});
function restore(){
 let p=new URLSearchParams(location.hash.slice(1)),m=['plan','orbit','walk'].find(k=>p.has(k));if(!m)return;
 let nums=p.get(m).split(',').map(Number);
 if(nums.some(n=>!Number.isFinite(n))||nums.length!==(m==='plan'?3:6))return;
 if(m==='walk'&&(!ready||!walker))return;
 cleanKeys();blend=null;scrollTarget=null;walkReturn=null;
 selected=null;story.hidden=true;
 if(p.has('season'))chooseSeason(Number(p.get('season')));
 if(m==='plan'||ready)mode=m;
 if(mode==='plan'&&m==='plan'){const [x,y,k]=nums;plan={x,y,k};mapFix()}
 if(m!=='plan'){
  const [x,y,z,a,b,r]=nums;view={x,y,z,a,b,r};fix();
  if(m==='walk'){
   third=p.get('view')!=='1';
   const pos=(p.get('pos')||'').split(',').map(Number),eye=vector(view).eye;
   if(pos.length===3&&pos.every(Number.isFinite)&&walker.relocate(...pos,p.get('travel'))){
    bodyYaw=p.has('face')&&Number.isFinite(+p.get('face'))?Number(p.get('face')):view.a;
    camRange=Infinity;setEye();if(!walker.state.flying&&!walker.state.swimming)walkHint();else $('walkHint').hidden=true;
   }else land(eye[0],eye[1]);
  }
 }
 const point=places.find(o=>o.id===p.get('at'));if(point&&ready){const original={...view};visit(point);view=original;fix();blend=null}
 ui();
}
window.addEventListener('hashchange',restore);
function worldAt(x,y){
 const [a,b]=cam.proj,m=cam.axes,p=cam.eye;
 const dx=(2*x/width()-1)/a,dy=(1-2*y/height())/b;
 const ray=[0,1,2].map(i=>m[i]*dx+m[i+3]*dy+m[i+6]);
 let d=graph.hit(x,y);
 const water=-p[2]/ray[2];
 if(water>0&&Math.abs(p[1]+water*ray[1])<16&&(!d||d>water))d=water;
 if(!d||d>260)d=view.r;
 return [p.map((v,i)=>v+d*ray[i]),d];
}
function focusAt(x,y){
 story.hidden=true;selected=null;
 if(mode==='plan'){
  const [a,b]=mapAt(x,y);plan.x=a;plan.y=b;mapFix();if(ready)goMode('orbit');else zoom(.5,width()/2,height()/2);return;
 }
 if(!ready)return;
 const [[X,Y,Z],d]=worldAt(x,y);mode='orbit';glide({x:X,y:Y,z:Math.max(.05,Z),a:view.a,b:Math.max(.14,view.b),r:clamp(d*.44,1.35,55)},520);ui();
}
function dragLook(x,y){
 const dir=$('dragScene').checked?-1:1;
 look(x*dir,y*dir);
}
function look(da,db){
 view.a+=da;view.b=clamp(view.b+db,-1.37,mode==='walk'?1.36:1.49);
 if(mode==='walk'){view.b=clamp(view.b,third&&actor?.swimming?-.24:third&&!actor?.flying?-.43:-1.37,1.36);setEye()}else fix();
}
function pan(dx,dy){
 if(mode==='walk')return;
 if(mode==='plan'){plan.x-=dx/(spacing()*plan.k);plan.y+=dy/(spacing()*plan.k);mapFix();return}
 let factor=2*view.r/(height()*cam.proj[1]);
 const c=Math.cos(view.a),s=Math.sin(view.a);
 view.x+=factor*(-dx*c+dy*s);view.y+=factor*(dx*s+dy*c);fix();
}
function zoom(k,x=width()/2,y=height()/2){
 interrupt();
 if(mode==='plan'){
  const before=mapAt(x,y);plan.k=clamp(plan.k/k,.5,15);let after=mapAt(x,y);plan.x+=before[0]-after[0];plan.y+=before[1]-after[1];mapFix();return;
 }
 if(!ready)return;
 if(mode==='walk')return;
 if(k<1&&view.r<.7){move(0,(1-k)*1.5,0)}
 view.r=clamp(view.r*k,.5,175);fix();
}
on('inc',()=>zoom(.72));on('dec',()=>zoom(1.39));
stage.addEventListener('wheel',e=>{
 e.preventDefault();
 if(mode==='walk'){
  if(!e.ctrlKey){const k=e.deltaMode?.027:.0025;interrupt();dragLook(clamp(e.deltaX*k,-.28,.28),clamp(e.deltaY*k,-.25,.25))}
  return;
 }
 zoom(Math.exp(clamp(e.deltaY*(e.deltaMode?16:1)*(e.ctrlKey?.007:.0018),-.56,.56)),e.clientX,e.clientY);
},{passive:false});
stage.oncontextmenu=e=>e.preventDefault();
function metrics(){
 let [a,b]=[...pointer.values()];return b?[(a.x+b.x)/2,(a.y+b.y)/2,Math.max(5,Math.hypot(a.x-b.x,a.y-b.y))]:[a.x,a.y,0];
}
stage.onpointerdown=e=>{
 if(document.pointerLockElement===stage)return;
 if(e.target.closest('button')||e.button>2)return;
 stage.setPointerCapture(e.pointerId);
 pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});gesture={last:metrics(),pan:e.button!==0||e.shiftKey,drag:pointer.size>1,t:performance.now(),sx:e.clientX,sy:e.clientY};
};
stage.onpointermove=e=>{
 if(mode==='walk'&&document.pointerLockElement===stage){
  interrupt();dragLook(clamp(e.movementX,-180,180)*.0025,clamp(e.movementY,-180,180)*.0025);return;
 }
 if(!pointer.has(e.pointerId)||!gesture)return;
 pointer.set(e.pointerId,{x:e.clientX,y:e.clientY});const [x,y,z]=metrics(),[lx,ly,lz]=gesture.last;
 if(!gesture.drag&&Math.hypot(x-gesture.sx,y-gesture.sy)<3)return;
 gesture.drag=true;interrupt();if(storyOpen()&&compact())hideStory();
 let dx=x-lx,dy=y-ly;
 if(mode==='walk'){
  const k=e.pointerType==='touch'?clamp(2.6/Math.min(width(),height()),.004,.0085):.0041;
  dragLook(dx*k,dy*k*.86);
 }
 else if(z&&lz){zoom(lz/z,x,y);pan(dx,dy)}
 else if(gesture.pan||mode==='plan')pan(dx,dy);
 else look(-dx*.005,-dy*.004);
 gesture.last=[x,y,z];update();
};
function release(e){
 if(!pointer.has(e.pointerId))return;
 pointer.delete(e.pointerId);
 if(pointer.size){gesture.last=metrics();gesture.drag=true;return}
 if(!gesture.drag&&!gesture.pan&&e.type==='pointerup'){
  let now=performance.now();
  if(lastTap&&now-lastTap.t<360&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<30){
   if(mode==='walk'){
    if(e.pointerType==='mouse'&&stage.requestPointerLock&&!touch){
     try{stage.requestPointerLock()?.catch(()=>tell('拖动鼠标也可以环顾四周'))}catch{tell('拖动鼠标也可以环顾四周')}
    }
   }else focusAt(e.clientX,e.clientY);
   lastTap=null
  }
  else lastTap={t:now,x:e.clientX,y:e.clientY};
 }
 gesture=null;
}
stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=release;
function move(x,y,z){
 if(mode==='walk')return;
 if(mode==='plan'){pan(-x*spacing()*plan.k,y*spacing()*plan.k);return}
 const c=Math.cos(view.a),s=Math.sin(view.a);
 view.x+=x*c+y*s;view.y+=y*c-x*s;view.z+=z;fix();
}
const stick=$('stick'),thumb=stick.querySelector('span');
const finger={stick:null,sprint:null,jump:null,descend:null};
function stickmove(e){
 const r=stick.getBoundingClientRect(),x=e.clientX-r.x-r.width/2,y=e.clientY-r.y-r.height/2;
 const dist=Math.hypot(x,y),radius=r.width*.32,amount=clamp((dist/radius-.105)/.895,0,1);
 joy=[x*amount/(dist||1),-y*amount/(dist||1)];
 overdrive=dist>r.width*(overdrive?.43:.52);
 $('sprint').classList.toggle('held',sprinting||overdrive);
 thumb.style.transform='translate3d('+joy[0]*radius+'px,'+(-joy[1]*radius)+'px,0)';
}
function endFinger(id){
 finger[id]=null;$(id).classList.remove('held');
 if(id==='stick'){joy=[0,0];thumb.style.transform='';overdrive=false}
 if(id==='sprint'){sprinting=false;buttonLook=null}
 $('sprint').classList.toggle('held',sprinting||overdrive);
}
for(let id of Object.keys(finger)){
 const b=$(id);b.oncontextmenu=e=>e.preventDefault();
 b.onpointerdown=e=>{
  if(mode!=='walk'||finger[id]!=null)return;
  e.preventDefault();b.setPointerCapture(e.pointerId);finger[id]=e.pointerId;b.classList.add('held');
  if(id==='stick')stickmove(e);
  else if(id==='jump')tapJump();
  else if(id==='sprint'){sprinting=true;buttonLook=[e.clientX,e.clientY]}
 };
 b.onpointermove=e=>{
  if(e.pointerId!==finger[id])return;
  if(id==='stick')stickmove(e);
  if(id==='sprint'&&buttonLook){
   const dx=e.clientX-buttonLook[0],dy=e.clientY-buttonLook[1];
   if(dx*dx+dy*dy<4)return;
   const k=clamp(2.6/Math.min(width(),height()),.004,.0085);
   dragLook(dx*k,dy*k*.86);interrupt();buttonLook=[e.clientX,e.clientY];
  }
 };
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>{if(e.pointerId===finger[id])endFinger(id)};
}
function cleanKeys(){
 for(const k in pressed)delete pressed[k];
 for(const id in finger)endFinger(id);
 pointer.clear();gesture=null;lastTap=null;lastJump=-Infinity;heldSince=Infinity;walker?.halt();
}
coarse.addEventListener('change',()=>{touch=isHandheld();cleanKeys();ui()});
window.addEventListener('blur',cleanKeys);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanKeys()});
document.addEventListener('pointerlockchange',()=>{
 cleanKeys();if(document.pointerLockElement===stage)tell('移动鼠标环顾 · Esc 释放鼠标');
});
function keyOf(e){
 if(e.code==='ShiftLeft'||e.code==='ShiftRight')return e.code;
 if(/^Key[WASDQEHRV]$/.test(e.code))return e.code.slice(3).toLowerCase();
 return e.key.toLowerCase();
}
window.addEventListener('keydown',e=>{
 if(document.querySelector('dialog[open]')||e.altKey||e.metaKey||e.ctrlKey||e.target instanceof HTMLInputElement)return;
 const k=keyOf(e);
 if(k==='escape'){
  if(document.pointerLockElement){document.exitPointerLock();return}
  if(document.body.classList.contains('clean')){document.body.classList.remove('clean');return}
  if(storyOpen())hideStory();else if(mode==='walk')goMode('orbit');return
 }
 if(k==='h'&&!e.repeat){if(storyOpen())hideStory();document.body.classList.toggle('clean');if(document.body.classList.contains('clean'))tell('按 H 或 Esc 恢复界面');return}
 if(mode==='walk'&&k==='v'&&!e.repeat){changeView();return}
 if(mode==='walk'&&(e.code==='Space'||k===' ')){
  e.preventDefault();if(!e.repeat&&!pressed.space){tapJump();pressed.space=1}return;
 }
 if(k==='='||k==='+')zoom(.76);if(k==='-')zoom(1.31);if(k==='r'&&!e.repeat)reset();
 if(['w','a','s','d','q','e','shift','ShiftLeft','ShiftRight','arrowup','arrowdown','arrowleft','arrowright'].includes(k)){
  e.preventDefault();pressed[k]=1
 }
});
window.addEventListener('keyup',e=>{
 delete pressed[keyOf(e)];if(e.code==='Space'||e.key===' ')delete pressed.space;
});
window.addEventListener('resize',()=>{fix();mapFix();update()});
function tick(dt,now){
 let x=(pressed.d||pressed.arrowright||0)-(pressed.a||pressed.arrowleft||0)+joy[0],y=(pressed.w||pressed.arrowup||0)-(pressed.s||pressed.arrowdown||0)+joy[1],z=(pressed.e||0)-(pressed.q||0);
 const fast=pressed.ShiftLeft||pressed.ShiftRight||pressed.shift;
 if(mode==='walk'){
  const moved=walker.advance(dt,x,y,view.a,fast||sprinting||overdrive,now-heldSince>135&&(!!pressed.space||finger.jump!=null),!!pressed.q||finger.descend!=null);
  const p=walker.state;
  if(Math.hypot(p.vx,p.vy)>.08){
   const diff=Math.atan2(p.vx,p.vy)-bodyYaw;
   bodyYaw+=Math.atan2(Math.sin(diff),Math.cos(diff))*(1-Math.exp(-dt*14));
   bodyYaw%=Math.PI*2;
  }
  if(moved){interrupt();setEye()}
  else if(third&&roomToEase)fix();
 }else if(x||y||z){
  interrupt();let v=(mode==='plan'?210/(plan.k*spacing()):Math.max(view.r*.65,3))*dt*(fast?2.6:1);
  move(v*x,v*y,v*z);
 }
 if(blend){
  let {origin,dest,ms,time}=blend;
  let f=clamp((now-time)/ms,0,1);f=f*f*(3-2*f);
  for(let k in view)view[k]=origin[k]*(1-f)+dest[k]*f;
  let distance=Math.hypot(origin.x-dest.x,origin.y-dest.y);
  if(distance>20)view.z+=Math.sin(f*Math.PI)*Math.min(23,distance*.17);
  fix();if(f>=1)blend=null;
 }
 moving=!!blend||now-startAt<200;
 if(changed){update();last=-2000}
}
let prev=0,last=0,walkScale=1,windowTime=0,frameCount=0;
// Change render resolution only after sustained pressure. A single decode,
// tab switch or jump should never cause a quality change.
function walkingResolution(dt){
 if(mode!=='walk'||!moving){windowTime=frameCount=0;return mode==='walk'?walkScale:1}
 if(!document.hidden&&dt>0&&dt<.1){windowTime+=dt;frameCount++}
 if(windowTime>1.3){
  const rate=frameCount/windowTime;
  if(rate<32)walkScale=Math.max(.65,walkScale-.175);
  if(rate>53)walkScale=Math.min(1,walkScale+.175);
  windowTime=frameCount=0;
 }
 return walkScale;
}
function loop(t){
 const dt=Math.min(.1,Math.max(0,(t-prev)/1000));prev=t;elapsed+=dt;
 tick(dt,t);
 if(ready&&mode!=='plan'&&(last<0||moving||(!noMotion&&t-last>(mode==='walk'?35:65)))){
  graph.frame(cam,elapsed,moving,$('hd').checked,walkingResolution(dt),season,mode==='walk'?actor:null);last=t;
 }
 requestAnimationFrame(loop);
}
function fallback(){
 ready=false;failure=true;mode='plan';$('loading').hidden=true;
 for(let k of ['orbit','walk','hd'])$(k).disabled=true;
 plan.k=1.46;ui();tell('三维加速不可用，已打开高清地图和场景图集',4800);
}
world.addEventListener('webglcontextlost',e=>{e.preventDefault();fallback()});
async function higher(silent=false){
 if(level!==2||downloading||!$('hd').checked||failure)return;
 downloading=true;if(!silent)tell('正在加载细密植被');
 try{await graph.load(3,()=>{});level=3;changed=true;if(!silent)tell('植被细节已加载')}catch{$('hd').checked=false;tell('细密植被暂未加载')}
 downloading=false;
}
$('hd').onchange=()=>{changed=true;higher()};
function progress(k){$('percent').textContent=Math.floor(k*100)+'%';$('fill').style.width=k*100+'%'}
ui();restore();requestAnimationFrame(loop);
try{
 graph=renderer(world);
 progress(.12);
 await graph.load(0,p=>progress(.14+p*.76));
 await terrain;fix();graph.frame(cam,0,true,true,1,season,null);ready=true;restore();ui();
 $('loading').classList.add('fineLoad');$('loading').hidden=false;
 for(let i=1;i<=2;i++){
  $('note').textContent=i===1?'载入屋宇与舟楫':'载入器物与招幌';
  progress((i-1)/2);await graph.load(i,p=>progress((i-1+p)/2));
  level=i;changed=true;
 }
 $('loading').hidden=true;
 if(!graph.mobile&&!navigator.connection?.saveData){$('hd').checked=true;await higher(true)}
}catch(err){console.error(err);if(!ready)fallback();else{$('loading').hidden=true;tell('部分细节未加载，可刷新重试')}}
