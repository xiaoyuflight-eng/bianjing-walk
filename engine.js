/* Native z-up data exported from BianRiver.blend. Coordinates are in metres. */
const vhead=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in ivec4 raw;
uniform vec2 boat[25];
uniform float time;
vec3 position(){
 vec3 p=vec3(raw.xyz)/1024.;
 vec2 b=boat[(raw.w>>8)&255];
 float amp=float(raw.w>>16)/1400.;
 if(amp>0.){
  float phase=dot(p,vec3(2.4,1.72,3.9))-time*3.6;
  p+=amp*(sin(phase)+.34*sin(1.7*phase+time))*vec3(.66,.56,.53);
 }
 if(b.x>-390.){
  float h=time*1.32+.34*b.x+b.y;
  p.z+=.045*sin(h)+.011*sin(h*1.23)*(p.y-b.y)-.004*cos(h)*(p.x-b.x);
 }
 return p;
}
const vec3 light=normalize(vec3(.73,-.63,.47));
const vec3 side=normalize(vec3(.63,.73,0.));
vec3 shadepos(vec3 p){
 p-=vec3(0,26,4);
 return vec3(dot(p,side)/155.,dot(p,cross(light,side))/106.,-dot(p,light)/355.);
}
`;
const vs=vhead+`
uniform vec4 colors[163];
uniform mat3 axes;
uniform vec3 eye;
uniform vec2 proj;
uniform float mirror;
out vec3 wp;
flat out vec4 c;
void main(){
 wp=position();
 c=colors[raw.w&255];
 if(c.a==8. && wp.z>2.25)wp.xy+=vec2(.017,.012)*clamp((wp.z-2.25)*.41,0.,2.)*sin(.61*wp.x+.72*wp.y+1.8*time);
 vec3 q=(wp*vec3(1,1,mirror)-eye)*axes;
 gl_Position=vec4(q.xy*proj,1.00012*q.z-.09,q.z);
}`;
const shadowVS=vhead+`
void main(){gl_Position=vec4(shadepos(position()),1.);}`;
const shared=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
uniform vec3 eye;
uniform mat3 axes;
uniform vec2 proj;
uniform float time, mirror;
uniform sampler2DShadow shades;
const vec3 light=normalize(vec3(.73,-.63,.47));
const vec3 side=normalize(vec3(.63,.73,0.));
float hash(vec2 x){
 vec3 a=fract(x.xyx*vec3(.1031,.103,.0973));
 a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
float noise(vec2 p){
 vec2 i=floor(p),u=fract(p);u=u*u*(3.-2.*u);
 return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
float fbm(vec2 p){return .56*noise(p)+.29*noise(p*2.13)+.15*noise(p*4.47);}
float shade(vec3 p){
 p-=vec3(0,26,4);
 vec3 st=.5+.5*vec3(dot(p,side)/155.,dot(p,cross(light,side))/106.,-dot(p,light)/355.);
 if(min(st.x,st.y)<.002||max(st.x,st.y)>.998)return 1.;
 st.z-=.000076;
 vec2 d=vec2(.63)/vec2(textureSize(shades,0));
 return .25*(texture(shades,st+vec3(d,0.))+texture(shades,st-vec3(d,0.))+texture(shades,st+vec3(d.x,-d.y,0.))+texture(shades,st+vec3(-d.x,d.y,0.)));
}
vec3 air(vec3 c,vec3 d,float z){
 float l=length(d);
 float s=pow(max(0.,dot(d/l,light)),4.);
 vec3 mist=mix(vec3(.69,.72,.77),vec3(1.58,1.21,.89),s);
 return mix(c,mist,1.-exp(-l*(.00062+.0006*s+.000030*l)*exp(-.021*max(z,0.))));
}
vec3 film(vec3 r){
 r=max(vec3(0),r*.78);
 vec3 x=pow(clamp(r*(2.51*r+.03)/(r*(2.43*r+.59)+.14),0.,1.),vec3(.46));
 return mix(vec3(dot(x,vec3(.24,.68,.08))),x,.89)*vec3(.98,.984,.964)+vec3(.015,.02,.03);
}
out vec4 result;
`;
const fs=shared+`
uniform sampler2D wood,earth,wall;
in vec3 wp;
flat in vec4 c;
void main(){
 if(mirror<0.&&wp.z<-.06) discard;
 vec3 v=eye*vec3(1,1,mirror)-wp;
 vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
 if(dot(n,v)<0.)n=-n;
 vec3 an=abs(n);
 bool top=an.z>max(an.x,an.y);
 vec2 uv=top?wp.xy:an.x>an.y?wp.yz:wp.xz;
 vec3 albedo=c.rgb*c.rgb;
 float k=c.w;
 float rough=.7;
 float g=fbm(uv*.41+wp.z*.17);
 if(k==0.||k==9.){
  vec2 st=(top?uv:uv.yx)/1.48;
  if(k==9.) st*=vec2(2,4);
  float l=texture(wood,st).r;
  albedo*=clamp(.38+2.2*l,.39,1.68)*(.66+.66*g);
  rough=.52;
 }else if(k==4.){
  float l=texture(earth,uv*.32).r;
  float tracks=min(abs(abs(wp.x+.1*sin(wp.y*.35))-1.34),abs(abs(wp.x+.11*cos(wp.y*.39))-2.67));
  if(wp.y<23.)tracks=min(abs(abs(wp.y)-19.38+.18*sin(wp.x*.3)),abs(abs(wp.y)-20.87+.15*sin(wp.x*.25)));
  float worn=smoothstep(.035,.17,tracks+.09*(g-.5));
  albedo*=clamp(3.9*l,.22,1.72)*(.49+.95*g)*(.77+.23*worn);
 }else if(k==1.||k==2.||k==3.){
  float l=texture(wall,uv*(k==3.?1.12:.58)).r;
  albedo*=max(.28,l*1.66)*(.66+.67*g);
 }else if(k==7.||k==5.) rough=.265;
 if(k!=8.&&k!=10.)albedo*=.46+.54*smoothstep(.15,.92,wp.z);
 float nd=dot(n,light);
 float sunlight=shade(wp+n*.065);
 vec3 h=normalize(normalize(v)+light);
 float spec=pow(max(0.,dot(n,h)),min(280.,2./pow(rough,4.)))*.012/pow(rough,3.);
 vec3 ambient=mix(vec3(.151,.107,.083),vec3(.36,.45,.609),.46+.53*n.z);
 float occl=shade(wp+n*.285+vec3(0,0,.33));
 ambient*=.65+.35*occl;
 vec3 direct=vec3(2.31,1.82,1.263)*sunlight;
 vec3 col=albedo*(ambient+direct*max(0.,nd))+direct*spec*max(nd,0.);
 if(k==8.||k==6.)col+=albedo*(direct*max(0.,-nd)*.48+.11);
 if(k==10.)col=vec3(4.,1.78,.33);
 if(abs(wp.y)<17.&&wp.z<9.)col+=albedo*vec3(.088,.1,.108)*(.7-.4*n.z);
 result=vec4(film(air(col,-v,wp.z)),1.);
}`;
const skyVS=`#version 300 es
out vec2 clip;
void main(){clip=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(clip,1.,1.);}`;
const skyFS=shared+`
in vec2 clip;
vec3 sky(vec3 r){
 float s=max(0.,dot(light,r)),v=pow(max(r.z,0.),.48);
 vec3 h=mix(vec3(1.51,1.51,1.43),vec3(.153,.335,.611),min(1.,v*1.64));
 vec2 uv=r.xy/(.1+abs(r.z))*vec2(2.6,4.2)+time*.002;
 float cl=smoothstep(.38,.87,fbm(uv*.47+fbm(uv*1.7)*.51)+.132*fbm(uv*7.));
 h=mix(h,vec3(1.68,1.66,1.57),cl*min(1.,2.2*v)*.52);
 return h+vec3(1.,.825,.55)*(.63*pow(s,6.)+1.48*pow(s,60.)+12.*pow(s,720.));
}
void main(){
 vec3 ray=normalize(axes*vec3(clip/proj,1.));ray.z*=mirror;
 result=vec4(film(sky(ray)),1.);
}`;
const riverFS=shared+`
in vec2 clip;
uniform sampler2D reflection;
void main(){
 vec3 ray=axes*vec3(clip/proj,1.);
 float z=-eye.z/ray.z;
 vec3 p=eye+ray*z;
 if(z<.05||z>460.||abs(p.y)>72.)discard;
 gl_FragDepth=1.00006-.045/z;
 vec2 delta=vec2(0);
 float k=2.04;
 vec2 q=p.xy;
 for(int j=0;j<7;j++){
  float t=2.4*float(j)+.18;
  vec2 dir=vec2(cos(t),sin(t));
  float ph=dot(q,dir)*k-time*(sqrt(9.8*k)+.32*k*dir.x);
  delta+=dir*(cos(ph)*.018+.006*sin(ph*2.))*(1.-smoothstep(1000.,5000.,z*k));
  q+=dir*sin(ph)*.19/k;k*=1.62;
 }
 vec3 n=normalize(vec3(delta,1));
 float f=.065+.845*pow(1.-clamp(dot(-normalize(ray),n),0.,1.),4.6);
 vec2 uv=clip*.5+.5+vec2(.35,.66)*delta*min(1.,8./z+.27);
 vec3 m=texture(reflection,uv).xyz;
 float lit=shade(p);
 vec3 water=mix(vec3(.048,.085,.073),vec3(.099,.124,.084),noise(p.xy*.37-time*.028))*(.43+lit*1.12);
 float glint=pow(max(0.,dot(light,reflect(normalize(ray),n))),730.)*lit;
 result=vec4(mix(film(air(water,p-eye,0.)),m,f)+vec3(1.,.82,.57)*glint,1.);
}`;
const pickFS=`#version 300 es
precision highp float;
out vec4 result;
void main(){
 float t=1./gl_FragCoord.w*4096.;
 result=vec4(floor(t/65536.),mod(floor(t/256.),256.),mod(floor(t),256.),255.)/255.;
}`;
const shadowFS=`#version 300 es
precision highp float;
void main(){}`;
export function renderer(el){
 const gl=el.getContext('webgl2',{alpha:false,antialias:true,powerPreference:'high-performance'});
 if(!gl||!window.DecompressionStream)throw Error('需要 WebGL 2 和流式解压支持');
 const G=gl,bind=(n,t)=>{G.activeTexture(G.TEXTURE0+n);G.bindTexture(G.TEXTURE_2D,t)};
 function program(v,f){
  const p=G.createProgram();
  for(const [src,type] of [[v,G.VERTEX_SHADER],[f,G.FRAGMENT_SHADER]]){
   let a=G.createShader(type);G.shaderSource(a,src);G.compileShader(a);
   if(!G.getShaderParameter(a,G.COMPILE_STATUS))throw Error(G.getShaderInfoLog(a));
   G.attachShader(p,a);G.deleteShader(a);
  }
  G.linkProgram(p);
  if(!G.getProgramParameter(p,G.LINK_STATUS))throw Error(G.getProgramInfoLog(p));
  const u={};for(let i=0;i<G.getProgramParameter(p,G.ACTIVE_UNIFORMS);i++){
    let key=G.getActiveUniform(p,i).name;u[key.split('[')[0]]=G.getUniformLocation(p,key);
  }
  G.useProgram(p);
  ['shades','reflection','wood','earth','wall'].forEach((k,i)=>{if(u[k])G.uniform1i(u[k],i)});
  return {p,u};
 }
 const main=program(vs,fs),shadow=program(shadowVS,shadowFS),sky=program(skyVS,skyFS),river=program(skyVS,riverFS),pick=program(vs,pickFS);
 const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<760;
 const limit=G.getParameter(G.MAX_TEXTURE_SIZE);
 const res=Math.min(limit,mobile?2048:4096);
 const cells=[];
 function tex(n,repeat=false){
   const t=G.createTexture();bind(n,t);
   for(let par of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,par,G.LINEAR);
   if(!repeat)for(let par of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,par,G.CLAMP_TO_EDGE);
   return t;
 }
 const suntex=tex(0);
 G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT24,res,res,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_COMPARE_MODE,G.COMPARE_REF_TO_TEXTURE);
 const sunfb=G.createFramebuffer();
 G.bindFramebuffer(G.FRAMEBUFFER,sunfb);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,suntex,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 if(G.checkFramebufferStatus(G.FRAMEBUFFER)!==G.FRAMEBUFFER_COMPLETE)throw Error('阴影缓冲不可用');
 const mirror=tex(1),refl=G.createFramebuffer(),depth=G.createRenderbuffer();
 G.bindFramebuffer(G.FRAMEBUFFER,refl);G.framebufferTexture2D(G.FRAMEBUFFER,G.COLOR_ATTACHMENT0,G.TEXTURE_2D,mirror,0);
 G.bindRenderbuffer(G.RENDERBUFFER,depth);G.framebufferRenderbuffer(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.RENDERBUFFER,depth);
 G.bindFramebuffer(G.FRAMEBUFFER,null);
 const grounds=['wood','earth','wall'].map((name,i)=>{
  const t=tex(i+2,true);
  G.texImage2D(G.TEXTURE_2D,0,G.RGBA,1,1,0,G.RGBA,G.UNSIGNED_BYTE,new Uint8Array([[76,74,152][i],100,80,255]));
  const im=new Image();im.onload=()=>{
   bind(i+2,t);G.texImage2D(G.TEXTURE_2D,0,G.RGBA,G.RGBA,G.UNSIGNED_BYTE,im);
   G.generateMipmap(G.TEXTURE_2D);G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.LINEAR_MIPMAP_LINEAR);
  };im.src=asset(name+'.jpg');return t;
 });
 let w=0,h=0,rw=0,rh=0,dirty=true,active=null,mirrorTime=-10;
 G.enable(G.DEPTH_TEST);G.depthFunc(G.LEQUAL);
 function resize(scale=1){
  const px=Math.min(devicePixelRatio,Math.sqrt((mobile?1200000:2500000)/(innerWidth*innerHeight)))*scale;
  const W=Math.max(1,Math.round(innerWidth*px)),H=Math.max(1,Math.round(innerHeight*px));
  if(w==W&&h==H)return;
  el.width=w=W;el.height=h=H;
  rw=Math.ceil(w*.48);rh=Math.ceil(h*.48);
  bind(1,mirror);G.texImage2D(G.TEXTURE_2D,0,G.RGBA,rw,rh,0,G.RGBA,G.UNSIGNED_BYTE,null);
  G.bindRenderbuffer(G.RENDERBUFFER,depth);G.renderbufferStorage(G.RENDERBUFFER,G.DEPTH_COMPONENT16,rw,rh);
  if(G.getError()!==G.NO_ERROR)throw Error('显存不足');
 }
 function use(obj,cam,m,t){
  let u=obj.u;
  G.useProgram(obj.p);
  if(u.eye)G.uniform3fv(u.eye,cam.eye);
  if(u.axes)G.uniformMatrix3fv(u.axes,false,cam.axes);
  if(u.proj)G.uniform2fv(u.proj,cam.proj);
  if(u.mirror)G.uniform1f(u.mirror,m);
  if(u.time)G.uniform1f(u.time,t);
 }
 function draw(cam,m,t,kind,level){
  use(kind,cam,m,t);
  for(let cell of cells){
    if(cell.level>level)continue;
    if(cam){
      let a=cam.axes,dx=cell.x-cam.eye[0],dy=cell.y-cam.eye[1],dz=m*cell.z-cam.eye[2];
      let dep=dx*a[6]+dy*a[7]+dz*a[8],r=cell.r;
      if(dep< -r||dep>r+[320,148,62,96][cell.level]||Math.abs(dx*a[0]+dy*a[1])>dep/cam.proj[0]+r*(1+1/cam.proj[0])||Math.abs(dx*a[3]+dy*a[4]+dz*a[5])>dep/cam.proj[1]+r*1.6)continue;
    }
    G.bindVertexArray(cell.va);G.drawElements(G.TRIANGLES,cell.n,G.UNSIGNED_INT,0);
  }
  G.bindVertexArray(null);
 }
 function layer(cam,m,t,level){
  G.bindFramebuffer(G.FRAMEBUFFER,m<0?refl:null);
  G.viewport(0,0,m<0?rw:w,m<0?rh:h);
  G.clear(G.DEPTH_BUFFER_BIT);
  draw(cam,m,t,main,level);
  use(sky,cam,m,t);G.drawArrays(G.TRIANGLES,0,3);
  if(m>0){use(river,cam,1,t);G.drawArrays(G.TRIANGLES,0,3)}
 }
 function frame(cam,t,moving=false,hd=true,scale=1){
  resize(scale);active={cam,t};
  if(dirty){
    G.bindFramebuffer(G.FRAMEBUFFER,sunfb);G.viewport(0,0,res,res);G.clear(G.DEPTH_BUFFER_BIT);
    draw(null,1,0,shadow,2);dirty=false;
  }
  if(moving||t-mirrorTime>.19||mirrorTime<0){layer(cam,-1,t,mobile?0:1);mirrorTime=t}
  layer(cam,1,t,hd?3:2);
 }
 function hit(x,y){
  if(!active)return 0;
  const {cam,t}=active,pixel=new Uint8Array(4);
  const xx=Math.max(0,Math.min(w-1,Math.floor(x*w/innerWidth))),yy=Math.max(0,Math.min(h-1,h-1-Math.floor(y*h/innerHeight)));
  G.bindFramebuffer(G.FRAMEBUFFER,null);G.viewport(0,0,w,h);G.enable(G.SCISSOR_TEST);G.scissor(xx,yy,1,1);
  G.clearColor(0,0,0,1);G.clear(G.COLOR_BUFFER_BIT|G.DEPTH_BUFFER_BIT);draw(cam,1,t,pick,2);
  G.readPixels(xx,yy,1,1,G.RGBA,G.UNSIGNED_BYTE,pixel);G.disable(G.SCISSOR_TEST);
  return ((pixel[0]<<16)+(pixel[1]<<8)+pixel[2])/4096;
 }
 async function load(level,progress){
   if(level===0){
    const m=await (await fetch(asset('ink.json'))).json();
    for(let {p,u} of [main,shadow,pick]){
      G.useProgram(p);
      if(u.boat)G.uniform2fv(u.boat,m.boats.flat());
      if(u.colors)G.uniform4fv(u.colors,m.palette.flat().map((n,i)=>i%4==3?n:n/255));
    }
   }
   const res=await fetch(asset('bank'+level+'.bin'));
   if(!res.ok)throw Error('分区读取失败');
   let ab=await res.arrayBuffer();
   if(new Uint8Array(ab)[0]===31&&new Uint8Array(ab)[1]===139)ab=await new Response(new Blob([ab]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
   let off=0,last=performance.now();
   const src=new Uint8Array(ab);
   function buffer(n,d,kind){
     const data=new Int32Array(n*d),bytes=new Uint8Array(data.buffer);
     for(let i=0;i<4*d;i++)for(let j=i;j<data.byteLength;j+=d*4)bytes[j]=src[off++];
     for(let i=0;i<data.length;i++){let val=data[i];data[i]=((val>>>1)^-(val&1))+(i<d?0:data[i-d])}
     const b=G.createBuffer();G.bindBuffer(kind,b);G.bufferData(kind,data,G.STATIC_DRAW);
   }
   while(off<ab.byteLength){
     const [nv,n]=new Uint32Array(ab,off,2);
     const [x,y,z,X,Y,Z]=new Float32Array(ab,off+8,6);off+=32;
     if(!nv||!n||off+16*nv+4*n>ab.byteLength)throw Error('分区格式不符');
     const va=G.createVertexArray();G.bindVertexArray(va);buffer(nv,4,G.ARRAY_BUFFER);
     G.enableVertexAttribArray(0);G.vertexAttribIPointer(0,4,G.INT,16,0);
     buffer(n,1,G.ELEMENT_ARRAY_BUFFER);G.bindVertexArray(null);
     cells.push({va,n,x:(x+X)/2,y:(y+Y)/2,z:(z+Z)/2,r:Math.hypot(X-x,Y-y,Z-z)*.5+.6,level});
     if(performance.now()-last>18){progress(off/ab.byteLength);await new Promise(requestAnimationFrame);last=performance.now()}
   }
   dirty=true;
 }
 return {frame,hit,load,mobile};
}
