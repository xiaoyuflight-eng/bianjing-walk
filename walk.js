// A metric, z-up character controller. Cells contain ground, solid top and soffit
// in centimetres. Stream 16 rows at a time so sparse streets and water take
// very little memory, especially when the phone is also drawing the city.
export async function loadTerrain(url,maskURL){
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
 return grid;
}
export function createWalker(grid,reduced=false){
 const R=.275,H=1.76,EYE=1.62,STEP=.275,GRAVITY=9.81;
 const state={x:0,y:0,z:0,eyeZ:0,grounded:true,vx:0,vy:0,vz:0};
 let floor=0,roof=0,nx=0,ny=0,buffer=0,grace=0,phase=0,bob=0,smooth=0,kick=0;
 // The full disk is tested against every neighbouring cell. Up/down slopes
 // are followed at the centre of the foot, independently of solid props.
 function probe(x,y,z,step){
  const u=(x+158)*10,v=(y+105)*10,r=R*10;
  const base=grid(Math.floor(u),Math.floor(v),0)/100;
  if(!base){nx=ny=0;return false}
  let ground=base,cap=100;
  const limit=z+step+.0001;
  for(let j=Math.floor(v-r);j<=v+r;j++){
   const dy=v-Math.max(j,Math.min(v,j+1)),q=Math.sqrt(Math.max(0,r*r-dy*dy));
   for(let i=Math.floor(u-q);i<=u+q;i++){
    const g=grid(i,j,0)/100,s=grid(i,j,1)/100,c=grid(i,j,2)/100;
    const slopeAllowance=(g<=base+.13&&base<=limit+.035) ? .14 : 0;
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
   Object.assign(state,{x:a,y:b,z:floor,eyeZ:floor+EYE,grounded:true,vz:0});
   halt();phase=bob=kick=0;smooth=floor;grace=.085;return true;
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
 function jump(){buffer=.125}
 const approach=(v,target,amount)=>v+Math.min(amount,Math.max(target-v,-amount));
 function advance(dt,side,forward,yaw,sprint){
  const p=state;
  let oldX=p.x,oldY=p.y,oldEye=p.eyeZ;
  const len=Math.max(1,Math.hypot(side,forward));
  const speed=(sprint?4.55:1.92)/len*(forward<0 ? .84 : 1);
  const c=Math.cos(yaw),s=Math.sin(yaw),tx=(side*c+forward*s)*speed,ty=(forward*c-side*s)*speed;
  // No substep can travel more than half a 10 cm cell, even at a sprint.
  const count=Math.max(1,Math.ceil(Math.min(dt,.12)*120)),h=Math.min(.12,dt)/count;
  for(let t=0;t<count;t++){
   const ax=tx-p.vx,ay=ty-p.vy;
   const amount=Math.min(1,h*(p.grounded?(side||forward?17:23):6.8)/Math.max(.0001,Math.hypot(ax,ay)));
   p.vx+=ax*amount;p.vy+=ay*amount;
   if(buffer>0&&grace>0){
    p.vz=3.38;p.grounded=false;buffer=grace=0;
   }
   buffer=Math.max(0,buffer-h);grace=Math.max(0,grace-h);
   const step=p.grounded?STEP:.012;
   let dx=p.vx*h,dy=p.vy*h;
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
  return p.x!==oldX||p.y!==oldY||p.eyeZ!==oldEye;
 }
 return {state,advance,jump,spawn,halt};
}
