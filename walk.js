// A metric, z-up character controller. Cells contain ground, solid top and soffit
// in centimetres. Stream 16 rows at a time so sparse streets and water take
// very little memory, especially when the phone is also drawing the city.
export async function loadTerrain(url,maskURL,airURL){
 const res=await fetch(url);
 if(!res.ok)throw Error('无法下载街道碰撞数据');
 const bytes=new Uint8Array(await res.arrayBuffer());
 const body=new Blob([bytes]).stream();
 const reader=(bytes[0]===31&&bytes[1]===139?body.pipeThrough(new DecompressionStream('gzip')):body).getReader();
 const width=3160,height=2740,cols=Math.ceil(width/16),rows=Math.ceil(height/16);
 const tiles=Array(cols*rows*3);
 let n=0,offset=0;
 const stripe=new Uint8Array(width*2*16), values=new Uint16Array(stripe.buffer);
 while(true){
  const {done,value}=await reader.read();
  if(done)break;
  let p=0;
  while(p<value.length){
   if(n>=rows*3)throw Error('街道数据溢出');
   const h=Math.min(16,height-(n%rows)*16);
   const len=width*2*h, size=Math.min(len-offset,value.length-p);
   stripe.set(value.subarray(p,p+size),offset);p+=size;offset+=size;
   if(offset<len)continue;
   for(let i=0;i<cols;i++){
    const x=i*16,w=Math.min(16,width-x),v=values[x];
    let flat=true;
    for(let j=0;j<h&&flat;j++)for(let k=0;k<w;k++)if(values[x+j*width+k]!==v){flat=false;break}
    if(flat)tiles[n*cols+i]=v;
    else{
     const a=new Uint16Array(256);
     for(let j=0;j<h;j++)a.set(values.subarray(j*width+x,j*width+x+w),j*16);
     tiles[n*cols+i]=a;
    }
   }
   offset=0;n++;
  }
 }
 if(n!==rows*3||offset)throw Error('街道数据不完整');
 const grid=(x,y,plane)=>{
  if(x<0||y<0||x>=width||y>=height)return 0;
  const v=tiles[(plane*rows+(y>>4))*cols+(x>>4)];
  return typeof v==='number'?v:v[((y&15)<<4)+(x&15)];
 };
 if(maskURL){
  const r=await fetch(maskURL);
  if(!r.ok)throw Error('无法下载步行连通区域');
  let mask=new Uint8Array(await r.arrayBuffer());
  if(mask[0]===31&&mask[1]===139)
   mask=new Uint8Array(await new Response(new Blob([mask]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(mask.length!==Math.ceil(width*height/8))throw Error('连通区域不完整');
  grid.connected=(x,y)=>{
   if(x<0||y<0||x>=width||y>=height)return false;
   const i=y*width+x;return !!(mask[i>>3]&(1<<(i&7)));
  };
 }

 if(airURL){
  // Columns are deduplicated. Stored heights resolve beams across an open
  // arch and the roof above a shop independently of the ground below it.
  const r=await fetch(airURL);
  if(!r.ok)throw Error('无法下载空中与水面碰撞数据');
  let b=new Uint8Array(await r.arrayBuffer());
  if(b[0]===31&&b[1]===139)b=new Uint8Array(await new Response(
    new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const data=new Uint32Array(b.buffer),W=1580,H=1370,base=4+4*data[3];
  if(data[0]!==0x4249414e||data[1]!==W||data[2]!==H||data.length!==base+W*H)
   throw Error('空中碰撞数据不完整');
  grid.air=(i,j,bottom,top,hullOnly=false)=>{
   if(i<0||i>=W||j<0||j>=H)return true;
   const off=4+data[base+i+j*W]*4;
   if(hullOnly)return !!(data[off+3]&0x80000000);
   const a=Math.max(0,Math.floor(bottom*4)),z=Math.min(126,Math.floor(top*4));
   if(a>z)return false;
   const first=a>>5,last=z>>5,left=-1<<(a&31),right=0xffffffff>>>(31-(z&31));
   if(first===last)return !!(data[off+first]&left&right);
   if((data[off+first]&left)||(data[off+last]&right))return true;
   for(let n=first+1;n<last;n++)if(data[off+n])return true;
   return false;
  };

  // Separate navigable water from pockets between a moored vessel and its
  // quay. Erode against pilings, decks and boarding planks before flooding
  // out from the main channel. This uses the same cells as the flight field.
  const low=245,high=805,n=(high-low)*W,raw=new Uint8Array(n),water=new Uint8Array(n);
  for(let j=low;j<high;j++)for(let i=1;i<W-1;i++){
   const g=grid(2*i+1,2*j+1,0);
   if(g&&!(Math.abs(i-789.5)<22&&Math.abs(j-524.5)<64))continue;
   if(!grid.air(i,j,0,1.30)&&!grid.air(i,j,0,1,true))
    raw[(j-low)*W+i]=1;
  }
  const margin=[];
  for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)margin.push(j*W+i);
  for(let a=0;a<n;a++)if(raw[a]){
   let clear=true;
   for(let i=0;i<margin.length;i++)if(!raw[a+margin[i]]){clear=false;break}
   if(clear)water[a]=1;
  }
  const queue=new Int32Array(n),origin=(545-low)*W+790;
  let front=0,back=0;
  queue[back++]=origin;water[origin]=2;
  const steps=[-W,W,-1,1];
  while(front<back){
   const a=queue[front++];
   for(let d=0;d<4;d++){
    const b=a+steps[d];
    if(water[b]===1){water[b]=2;queue[back++]=b}
   }
  }
  grid.channel=(x,y)=>water[(Math.floor((y+105)*5)-low)*W+Math.floor((x+158)*5)]===2;
 }
 return grid;
}
export function createWalker(grid,reduced=false){
 const R=.275,H=1.76,EYE=1.62,STEP=.275,GRAVITY=9.81;
 const state={x:0,y:0,z:0,eyeZ:0,grounded:true,flying:false,swimming:false,landing:false,vx:0,vy:0,vz:0};
 let floor=0,roof=0,nx=0,ny=0,buffer=0,grace=0,phase=0,bob=0,smooth=0,kick=0;
 // The full disk is tested against every neighbouring cell. Up/down slopes
 // are followed at the centre of the foot, independently of solid props.
 function probe(x,y,z,step){
  const u=(x+158)*10,v=(y+105)*10,r=R*10;
  const base=grid(Math.floor(u),Math.floor(v),0)/100;
  if(!base){
   nx=ny=0;
   if(!liquid(x,y))return false;
   floor=SWIM;roof=100;return true;
  }
  let ground=base,cap=100;
  const limit=z+step+.0001;
  for(let j=Math.floor(v-r);j<=v+r;j++){
   const dy=v-Math.max(j,Math.min(v,j+1)),q=Math.sqrt(Math.max(0,r*r-dy*dy));
   for(let i=Math.floor(u-q);i<=u+q;i++){
    const g=grid(i,j,0)/100,s=grid(i,j,1)/100,c=grid(i,j,2)/100;
    const slopeAllowance=(g<=base+.13&&base<=limit+.035) ? .14 : 0;
    if(!g&&air&&bounded(x,y)){
     if(base<1.48&&Math.abs(y)<14.09&&grid.channel&&!grid.channel(x,Math.sign(y)*13.5)){
      nx=0;ny=dy;return false;
     }
     continue;
    }
    if(!g||g>limit+slopeAllowance||s>Math.max(limit,g+.04)||(c&&c<Math.max(z,base)+H-.0001)){
     nx=u-Math.max(i,Math.min(u,i+1));ny=dy;return false;
    }
    // Take a short tread on the leading edge. Two consecutive stone risers
    // can otherwise meet the foot at once when the heel is still below.
    if(g>base+.13&&g>ground)ground=g;
    if(s>g+.04&&s>ground)ground=s;
    if(c&&c<cap)cap=c;
   }
  }
  if(ground+H>cap+.0001){nx=ny=0;return false}
  floor=ground;roof=cap;return true;
 }
 function halt(){state.vx=state.vy=buffer=0}
 function spawn(x,y){
  function tryAt(a,b){
   const i=Math.floor((a+158)*10),j=Math.floor((b+105)*10);
   if(grid.connected&&!grid.connected(i,j))return false;
   const z=grid(i,j,0)/100;
   if(!z||!probe(a,b,z,.16)||floor>z+.12)return false;
   setPose(a,b,floor,false,false);return true;
  }
  if(Number.isFinite(x)&&Number.isFinite(y)){
   x=Math.max(-157.6,Math.min(157.6,x));y=Math.max(-104.6,Math.min(168.6,y));
   if(tryAt(x,y))return true;
   // Find safe footing when switching from a roof, barge or water.
   for(let i=1;i<=96;i++){
    const r=i*.25,n=Math.ceil(6.2832*r/.25);
    for(let j=0;j<n;j++){
     const a=2*Math.PI*j/n;
     if(tryAt(x+r*Math.sin(a),y+r*Math.cos(a)))return true;
    }
   }
  }
  return tryAt(0,0);
 }

 // Independent vertical occupancy permits swimming under a walkable bridge.
 const p=state,air=grid.air,SWIM=-1.32,MAX_ALT=62;
 const ix=x=>Math.floor((x+158)*10),iy=y=>Math.floor((y+105)*10);
 const groundAt=(x,y)=>grid(ix(x),iy(y),0)*.01;
 const bounded=(x,y)=>x>-157.67&&x<157.67&&y>-104.67&&y<168.67;
 const belowBridge=(x,y)=>Math.abs(x)<4.43&&Math.abs(y)<12.8;
 let ascent=0,landing=null,climb=null,swell=0,release=0;
 const trail=[];
 // Test a swept vertical disk against the packed 20 cm horizontal cells.
 function collision(x,y,bottom,top,r=.255,hull=false){
  if(!air)return false;
  const u=(x+158)*5,v=(y+105)*5,q=r*5;
  for(let j=Math.floor(v-q);j<=v+q;j++){
   const dy=v-Math.max(j,Math.min(v,j+1)),s=Math.sqrt(Math.max(0,q*q-dy*dy));
   for(let i=Math.floor(u-s);i<=u+s;i++)if(air(i,j,bottom,top,hull))return true;
  }
  return false;
 }
 function liquid(x,y){
  if(!air||!bounded(x,y)||groundAt(x,y)&&!belowBridge(x,y))return false;
  if(grid.channel&&!grid.channel(x,y))return false;
  if(collision(x,y,0,1,.29,true))return false;
  // Shore stones and the submerged parts of landing posts.
  if(collision(x,y,.035,.48,.19))return false;
  return true;
 }
 function room(x,y,z,upper=z+H){
  if(!bounded(x,y)||z>MAX_ALT)return false;
  const g=groundAt(x,y);
  if(g&&g>z+.04&&!(belowBridge(x,y)&&z+H<g-.8))return false;
  if(!air){
   const i=ix(x),j=iy(y),cap=grid(i,j,2)*.01;
   return z>=grid(i,j,1)*.01&&(!cap||upper<cap||z>=cap+4);
  }
  return !collision(x,y,Math.max(z+.05,g&&g<=z+.04?g+.26:.02),upper);
 }
 function cameraDistance(a,b){
  const x=b[0]-a[0],y=b[1]-a[1],z=b[2]-a[2],d=Math.hypot(x,y,z);
  if(!Number.isFinite(d)||d<1e-5)return 0;
  const n=Math.ceil(d/.075);
  for(let i=1;i<=n;i++){
   const t=i/n,u=a[0]+t*x,v=a[1]+t*y,h=a[2]+t*z;
   const g=groundAt(u,v),under=belowBridge(u,v)&&h<g-.8;
   let hit=h<.105||!under&&h<g+.10;
   if(!hit&&air)hit=collision(u,v,h-.11,h+.11,.10);
   if(!hit&&!air){
    const q=ix(u),r=iy(v),cap=grid(q,r,2)*.01;
    hit=h<grid(q,r,1)*.01+.1||cap&&h+.10>cap&&h<cap+3.6;
   }
   if(hit)return Math.min(d,Math.max(.025,d*t-.16));
  }
  return d;
 }
 function footing(x,y){
  const i=ix(x),j=iy(y),z=grid(i,j,0)*.01;
  if(!z||grid.connected&&!grid.connected(i,j)||!probe(x,y,z,.16)||floor>z+.12)return null;
  return {x,y,z:floor};
 }
 function setPose(x,y,z,fly,swim){
  Object.assign(p,{x,y,z,eyeZ:z+EYE,flying:fly,swimming:swim,
     landing:false,grounded:!fly&&!swim,vz:0});
  halt();trail.length=0;landing=climb=null;ascent=release=swell=phase=bob=kick=0;
  smooth=z;grace=p.grounded ? .085 : 0;
 }
 function relocate(x,y,z,mode='walk'){
  if(!Number.isFinite(x)||!Number.isFinite(y))return false;
  if(mode==='swim'&&air){
   if(liquid(x,y)){setPose(x,y,SWIM,false,true);return true}
   for(let i=1;i<=40;i++){
    const r=i*.25,n=i*7;
    for(let j=0;j<n;j++){
     const a=j*2*Math.PI/n,u=x+r*Math.cos(a),v=y+r*Math.sin(a);
     if(liquid(u,v)){setPose(u,v,SWIM,false,true);return true}
    }
   }
  }
  if(mode==='fly'&&bounded(x,y)&&Number.isFinite(z)){
   z=Math.max(.29,Math.min(MAX_ALT,z));
   for(let h=z;h<=MAX_ALT;h+=.25)if(room(x,y,h)){
    setPose(x,y,h,true,false);
    // A share may point inside a closed upper storey. Resolve such a
    // stale location to open air above it so landing remains possible.
    const exit=planLanding();
    if(exit){trail.push({x,y,z:h,exit});return true}
   }
  }
  return spawn(x,y);
 }
 function jump(){if(!p.flying&&!p.swimming&&!climb)buffer=.125}
 const approach=(v,target,amount)=>v+Math.min(amount,Math.max(target-v,-amount));
 function clearSegment(x,y,z,u,v,w){
  const n=Math.ceil(Math.hypot(x-u,y-v,z-w)/.13);
  for(let i=1;i<=n;i++){
   const a=i/n;
   if(!room(x+(u-x)*a,y+(v-y)*a,z+(w-z)*a))return false;
  }
  return true;
 }
 function destination(x,y,z){
  let target=null;
  if(liquid(x,y)&&(!groundAt(x,y)||z<groundAt(x,y)-.8))target={x,y,z:SWIM,wet:true};
  else target=footing(x,y);
  if(!target||target.z>z+.04)return null;
  if(!room(x,y,target.z,z+H))return null;
  return target;
 }
 function approachLanding(level){
  const home=destination(p.x,p.y,level);
  if(home)return home;
  for(let i=1;i<=52;i++){
   let r=i*.48,n=Math.ceil(r*5.7);
   for(let j=0;j<n;j++){
    const angle=Math.PI*2*j/n,u=p.x+Math.cos(angle)*r,v=p.y+Math.sin(angle)*r;
    const target=destination(u,v,level);
    if(target&&clearSegment(p.x,p.y,level,u,v,level))return target;
   }
  }
  return null;
 }
 function planLanding(){
  // A straight glide works in open streets. Clear the eaves before
  // moving sideways if the fall line would hit a roof ridge or a hull.
  let target=approachLanding(p.z);
  if(target)return target;
  for(const lift of [1.5,4,9,18,32]){
   const h=p.z+lift;
   if(h>MAX_ALT||!room(p.x,p.y,p.z,h+H))break;
   target=approachLanding(h);
   if(target){target.via=[{x:p.x,y:p.y,z:h}];return target}
  }
  // In a confined passage, follow the recent approach in reverse
  // until there is enough clearance to touch down.
  for(let i=trail.length-1;i>=0;i--){
   const k=trail[i];
   target=k.exit||destination(k.x,k.y,k.z);
   if(!target)continue;
   const via=trail.slice(i).reverse();
   return {...target,via:via.concat(target.via||[])};
  }
  return null;
 }
 function toggleFlight(){
  if(p.landing){
   p.landing=false;landing=null;halt();p.vz=0;
   if(p.z<.32)ascent=.88;
   return true;
  }
  if(p.flying){
   landing=planLanding();
   if(!landing)return false;
   p.landing=true;ascent=0;halt();p.vz=0;return true;
  }
  if(climb||!room(p.x,p.y,p.z,p.z+H+.09))return false;
  trail.length=0;
  const exit=planLanding();
  if(!exit)return false;
  trail.push({x:p.x,y:p.y,z:p.z,exit});
  p.flying=true;p.grounded=p.swimming=false;
  ascent=Math.min(MAX_ALT,Math.max(.88,p.z+1.55));
  p.vz=grace=buffer=0;
  return true;
 }
 function drift(dx,dy,clear){
  if(clear(p.x+dx,p.y+dy)){p.x+=dx;p.y+=dy;return}
  if(dx&&clear(p.x+dx,p.y))p.x+=dx;else p.vx=0;
  if(dy&&clear(p.x,p.y+dy))p.y+=dy;else p.vy=0;
 }
 function accelerate(h,x,y,a){
  const u=x-p.vx,v=y-p.vy,t=Math.min(1,h*a/Math.max(.0001,Math.hypot(u,v)));
  p.vx+=u*t;p.vy+=v*t;
 }
 function flight(h,x,y,sprint,up,down){
  if(landing?.via?.length){
   const v=landing.via[0],dx=v.x-p.x,dy=v.y-p.y,dz=v.z-p.z;
   const dist=Math.hypot(dx,dy,dz);
   const scale=Math.min(1,7*h/Math.max(.00001,dist));
   p.vx=dx*scale/h;p.vy=dy*scale/h;p.vz=dz*scale/h;
   p.x+=p.vx*h;p.y+=p.vy*h;p.z+=p.vz*h;
   if(scale===1)landing.via.shift();
  }else if(landing){
   const dx=landing.x-p.x,dy=landing.y-p.y,d=Math.hypot(dx,dy);
   if(d>.002){
    let step=Math.min(d,Math.max(.4,Math.min(7,d*6))*h);
    p.vx=step*dx/(d*h);p.vy=step*dy/(d*h);p.vz=0;
    p.x+=p.vx*h;p.y+=p.vy*h;
   }else{
    p.vx=p.vy=0;
    const gap=p.z-landing.z;
    let next=approach(p.z,landing.z,h*Math.max(.5,Math.min(10,gap*4.1)));
    p.vz=(next-p.z)/h;p.z=next;
    if(Math.abs(p.z-landing.z)<.002){
     setPose(landing.x,landing.y,landing.z,false,!!landing.wet);
     return;
    }
   }
  }else{
   const speed=sprint?16.5:7.8;
   accelerate(h,x*speed,y*speed,x||y?31:46);
   drift(p.vx*h,p.vy*h,(a,b)=>room(a,b,p.z));
   if((up||down)&&p.z>.33)ascent=0;
   let target=ascent?Math.max(.58,Math.min(5.5,(ascent-p.z)*6)):(+up-+down)*(sprint?11:6.5);
   p.vz=approach(p.vz,target,h*29);
   let next=Math.min(MAX_ALT,Math.max(Math.min(.32,p.z),p.z+p.vz*h));
   if(next===p.z)p.vz=0;
   if(ascent&&next>=ascent){next=ascent;ascent=p.vz=0}
   if(room(p.x,p.y,next))p.z=next;
   else ascent=p.vz=0;
   const k=trail[trail.length-1];
   if(!k||Math.hypot(p.x-k.x,p.y-k.y,p.z-k.z)>.105){
    const v={x:p.x,y:p.y,z:p.z};
    if(trail.length>600&&destination(v.x,v.y,v.z))trail.length=0;
    trail.push(v);
   }
  }
  smooth=p.z;p.eyeZ=p.z+EYE;
 }

 function enterRiver(dx,dy){
  // Step off the lip of a bank or a pier. Select the first patch of open
  // water along the player's input, allowing for a projecting mooring post.
  const a=Math.atan2(dy,dx);
  for(const turn of [0,.22,-.22,.44,-.44,.68,-.68,.95,-.95,1.14,-1.14,1.32,-1.32]){
   const u=Math.cos(a+turn),v=Math.sin(a+turn);
   for(let r=.35;r<3;r+=.105){
    const x=p.x+u*r,y=p.y+v*r;
    if(collision(x,y,0,1,.18,true))break;
    if(!liquid(x,y))continue;
    // A step off a sloping bank must carry the body beyond the foreshore.
    if(p.z>1.88&&Math.abs(y)>14.3&&Math.abs(x)<108&&r<1.65)continue;
    const span=p.z-SWIM,time=(p.vz+Math.sqrt(p.vz*p.vz+2*GRAVITY*span))/GRAVITY;
    climb={x:p.x,y:p.y,z:p.z,v:p.vz,dive:true,t:0,goal:{x,y},duration:Math.max(time,.48)};
    p.grounded=false;buffer=grace=0;
    return true;
   }
  }
  return false;
 }
 function embark(dx,dy){
  if(!dx&&!dy)return false;
  const a=Math.atan2(dy,dx);
  for(const turn of [0,.39,-.39,.73,-.73]){
   const vx=Math.cos(a+turn),vy=Math.sin(a+turn);
   for(let r=.2;r<2.85;r+=.14){
    const x=p.x+vx*r,y=p.y+vy*r;
    if(collision(x,y,0,1,.17,true))break;
    const z=groundAt(x,y);
    if(z>2.28)break;
    if(!z)continue;
    const goal=footing(x,y);
    if(!goal)continue;
    climb={x:p.x,y:p.y,t:0,goal,duration:.54+.105*r};return true;
   }
  }
  return false;
 }
 function swim(h,x,y,sprint){
  if(climb){
   const a=climb,r=a.goal;
   a.t+=h;
   const t=Math.min(1,a.t/a.duration);
   if(a.dive){
    p.vx=(r.x-a.x)/a.duration;p.vy=(r.y-a.y)/a.duration;
    p.x=a.x+(r.x-a.x)*t;p.y=a.y+(r.y-a.y)*t;
    p.z=a.z+a.v*a.t-.5*GRAVITY*a.t*a.t;
    p.vz=a.v-GRAVITY*a.t;
    p.swimming=p.z<-.72;p.eyeZ=p.z+EYE;
    if(t>=1)setPose(r.x,r.y,SWIM,false,true);
    return;
   }
   const u=t*t*(3-2*t),b=Math.max(0,(t-.33)/.67),w=b*b*(3-2*b);
   let tx=a.x+(r.x-a.x)*w,ty=a.y+(r.y-a.y)*w;
   p.vx=(tx-p.x)/h;p.vy=(ty-p.y)/h;p.x=tx;p.y=ty;
   const target=SWIM+(r.z-SWIM)*u+.47*Math.sin(Math.PI*t);
   p.vz=(target-p.z)/h;p.z=target;p.swimming=t<.31;
   if(t>=1){setPose(r.x,r.y,r.z,false,false);return}
  }else{
   const speed=sprint?2.43:1.31;
   accelerate(h,x*speed,y*speed,5.6);
   const dx=p.vx*h,dy=p.vy*h;
   if(!liquid(p.x+dx,p.y+dy)&&(x||y)&&embark(x,y))return;
   drift(dx,dy,liquid);
   swell+=h*(2.21+Math.hypot(p.vx,p.vy)*1.93);
   p.z=SWIM+(reduced?0:.024*Math.sin(swell));p.vz=0;
  }
  smooth=p.z;p.eyeZ=p.z+EYE;
 }

 function advance(dt,side,forward,yaw,sprint,rise=false,descend=false){
  if(!Number.isFinite(dt)||dt<=0)return false;
  let oldX=p.x,oldY=p.y,oldEye=p.eyeZ,mode=p.flying,wet=p.swimming;
  const len=Math.max(1,Math.hypot(side,forward));
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const ux=(side*c+forward*s)/len,uy=(forward*c-side*s)/len;
  const speed=(sprint?4.55:1.92)*(forward<0 ? .84 : 1),tx=ux*speed,ty=uy*speed;
  const count=Math.max(1,Math.ceil(Math.min(dt,.12)*(p.flying?200:120))),h=Math.min(.12,dt)/count;
  for(let t=0;t<count;t++){
   if(p.flying){flight(h,ux,uy,sprint,rise,descend);continue}
   if(p.swimming||climb){swim(h,ux,uy,sprint);continue}
   const ax=tx-p.vx,ay=ty-p.vy;
   const amount=Math.min(1,h*(p.grounded?(side||forward?17:23):6.8)/Math.max(.0001,Math.hypot(ax,ay)));
   p.vx+=ax*amount;p.vy+=ay*amount;
   if(buffer>0&&grace>0){
    p.vz=3.38;p.grounded=false;buffer=grace=0;
   }
   buffer=Math.max(0,buffer-h);grace=Math.max(0,grace-h);
   const step=p.grounded?STEP:.012;
   let dx=p.vx*h,dy=p.vy*h;
   release=Math.max(0,release-h);
   if(air&&!release&&(dx||dy)&&p.z<3.1&&groundAt(p.x,p.y)&&!groundAt(p.x+dx,p.y+dy)){
    if(enterRiver(dx,dy))continue;
    release=.14;
   }
   function test(x,y){return probe(p.x+x,p.y+y,p.z,step)}
   if(dx||dy){
    if(test(dx,dy)){p.x+=dx;p.y+=dy}
    else{
     // Preserve the component tangent to a wall. Prefer axial motion on
     // straight walls, and only round a corner if the new disk fits.
     const ax=nx,ay=ny,d=ax*ax+ay*ay;
     const dot=Math.min(0,ax*dx+ay*dy)/Math.max(.00001,d);
     const sx=dx-ax*dot,sy=dy-ay*dot;
     const canX=!!dx&&test(dx,0),canY=!!dy&&test(0,dy);
     if(canX&&(!canY||Math.abs(dx)>Math.abs(dy))){p.x+=dx;p.vy=0}
     else if(canY){p.y+=dy;p.vx=0}
     else if(d>.01&&Math.abs(dx*ay-dy*ax)>.32*Math.sqrt((dx*dx+dy*dy)*d)&&test(sx,sy)){
      p.x+=sx;p.y+=sy;p.vx=sx/h;p.vy=sy/h;
     }else p.vx=p.vy=0;
     test(0,0);
    }
   }else test(0,0);
   if(p.grounded&&floor>=p.z-.26){
    p.z=floor;p.vz=0;grace=.085;
   }else{
    p.grounded=false;
    p.z+=p.vz*h-.5*GRAVITY*h*h;p.vz-=GRAVITY*h;
    if(p.z>roof-H){p.z=roof-H;p.vz=Math.min(p.vz,0)}
    if(p.z<=floor+.0001&&p.vz<=0){
     if(floor===SWIM){
      setPose(p.x,p.y,SWIM,false,true);continue;
     }
     kick=reduced?0:Math.min(.043,Math.max(0,-p.vz-1.8)*.022);
     p.z=floor;p.vz=0;p.grounded=true;grace=.085;
    }
   }
   const rate=Math.hypot(p.vx,p.vy);
   if(p.grounded&&rate>.05)phase+=h*rate*2*Math.PI/(.74+.09*Math.max(0,rate-2));
   bob=approach(bob,p.grounded&&!reduced?Math.min(1,rate/1.75):0,h*8);
   smooth=p.grounded?smooth+(p.z-smooth)*(1-Math.exp(-h*16)):p.z;
   kick*=Math.exp(-h*13);
   p.eyeZ=Math.min(roof-.095,smooth+EYE+Math.sin(phase)*.014*bob-kick);
   if(Math.abs(p.eyeZ-(p.z+EYE))<.00005&&!bob&&p.grounded){smooth=p.z;p.eyeZ=p.z+EYE}
  }
  return p.x!==oldX||p.y!==oldY||p.eyeZ!==oldEye||p.flying!==mode||p.swimming!==wet;
 }
 return {state,advance,jump,spawn,halt,toggleFlight,relocate,cameraDistance};
}
