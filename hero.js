import {head,rightHand} from './hero-anatomy.js?v=666212fed0';

// The Wanderer. All measurements in metres, Z up, rest pose looking down +Y.
// One indexed surface buffer for the body and one translucent pass for wakes and contact.
const vert=`#version 300 es
precision highp float;
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 texcoord;
layout(location=3) in vec4 albedo;
layout(location=4) in vec4 skin;
uniform mat4 joint[20];
uniform mat3 axes,actorFrame;
uniform vec3 base,eye;
uniform vec2 proj;
uniform vec4 motion,stance,legs,knees;
uniform vec3 wake[5];
uniform float time;
out vec3 world;
out vec3 N;
out vec2 uv;
out vec4 color;
out float wet,opacity;
void main(){
 float phase=motion.x,run=motion.y,move=motion.z,air=motion.w;
 float swim=stance.x,fly=stance.y,lean=stance.z,travel=stance.w;
 int deform=int(skin.w+.5);
 vec3 p=pos,n=normal;
 float breeze=sin(time*1.7+.8*p.x);
 mat4 a=joint[int(skin.x+.5)],b=joint[int(skin.y+.5)];
 mat4 m=a*(1.-skin.z)+b*skin.z;
 opacity=1.;
 if(deform>=9&&deform<=12){
  // Eyelid edges follow the eyeball surface. Fold the upper lid more than the lower.
  float f=mod(time+.22*sin(.86*time)+.34*sin(.41*time),4.28);
  float blink=smoothstep(1.2,1.266,f)*(1.-smoothstep(1.284,1.404,f));
  float u=clamp((abs(p.x)-.0158)/.0327,0.,1.);
  float weight=blink*sin(u*3.141593);
  float mobile=deform==11?1.:1.-smoothstep(.0,.84,texcoord.y);
  if(deform==12)p.y-=.004*blink;
  else{
   p.z+=(deform==10?.0021:-.00626)*weight*mobile;
   p.y+=weight*mobile*.00097;
  }
 }
 if(deform==1||deform==2){
  // Separate left/right panels respond to their own knee, with a delayed trailing hem.
  float q=clamp((1.00-p.z)/.82,0.,1.);
  float side=smoothstep(-.058,.058,p.x);
  float f=mix(legs.x,legs.y,side),h=mix(legs.z,legs.w,side);
  float flap=sin(phase-2.8*q+p.x*7.)*move;
  float amp=(.008+.042*move+.054*fly+.031*air);
  float k=(deform==2?1.35:1.);
  p.y+=q*(.77*f+.036*flap)+q*q*(amp*k*sin(p.x*13.+q*2.6-time*3.35)-.084*run-.34*fly-.15*air);
  if(swim<.999){
   // The front of the silk clears the moving knees. A broad response envelope
   // preserves the small interleaved pleats instead of clamping them flat.
   float protect=mix(knees.x,knees.y,side);
   float peak=mix(knees.z,knees.w,side);
   float nearKnee=smoothstep(.025,max(.21,(.967-peak)/.9),q);
   float front=smoothstep(-.012,.173,pos.y);
   float foot=smoothstep(.39,.90,q);
   float correction=max(0.,mix(protect,f,foot)-.77*f*q-.054+.064*run+.163*air+.14*fly);
   p.y+=nearKnee*front*correction*(1.-swim);
   p.x+=(side*2.-1.)*.035*nearKnee*(1.-front*.5)*(.34*move+.68*air);
  }
  p.x+=q*q*(.036*breeze+.05*flap-.105*lean*k);
  p.z+=q*(.74*h+.036*move*abs(flap))+q*q*(.062*run+.108*fly+.063*air+.018*breeze);
  n.z+=q*amp*3.*n.y;
 }
 vec3 local=(m*vec4(p,1.)).xyz;
 n=mat3(m)*n;
 if(deform==3||deform==4||deform==5){
  float q=clamp(texcoord.y,0.,1.);
  float w=q*q;
  float k=deform==3?.42:(deform==4?1.:.74);
  float gust=sin(3.48*time-4.6*q+pos.x*18.2);
  float wave=cos(5.2*time-6.*q+pos.x*16.);
  local.x+=w*k*(.039*breeze+(.061+.095*fly)*gust+.043*move*sin(phase-2.*q)+.22*lean);
  local.y+=w*k*(-.024-.032*wave-.21*move-.056*run-(.59+.21*travel)*fly-.14*air-.36*swim);
  local.z+=w*k*(.022*gust+.077*run+(.271+.166*travel+.063*wave)*fly+.105*air+.12*swim);
  if(deform==5)local.z-=swim*(.108+.31*q);
  n.x+=.23*k*wave*w;
 }
 if(deform==6){
  // A wind-borne trail, animated independently of the jade platform.
  float q=texcoord.y;
  local.x+=q*.085*sin(time*4.7-5.*q+pos.x*4.);
  local.y-=q*travel*.57;
  local.z+=q*(.103*sin(time*3.3-7.*q+pos.x*11.)-.075);
  float v=4.*min(1.,max(0.,-local.y/3.));
  int idx=min(3,int(v));
  local+=mix(wake[idx],wake[idx+1],v-float(idx));
 }
 if(deform==7){
  // Flecks of entrained air follow the shoulders. The river shader handles the wave train.
  float age=fract(time*1.51+texcoord.y);
  local.x+=sign(local.x)*age*(.054+.106*travel);
  local.y-=age*(.16+.59*travel);
  local.z+=sin(age*3.141593)*.022;
  opacity=.31*swim*sin(age*3.141593);
 }
 if(deform==8){
  float age=fract(time*.91+pos.y*2.);
  local.z+=age*.43;
  local.y-=age*1.56;
  local.x+=sin(age*5.+pos.y)*.064;
  float v=4.*min(1.,max(0.,-local.y/3.));
  int idx=min(3,int(v));
  local+=mix(wake[idx],wake[idx+1],v-float(idx));
  opacity=sin(age*3.14159265);
 }
 world=base+actorFrame*local;
 N=actorFrame*n;
 color=albedo;
 uv=texcoord;
 wet=swim;
 vec3 q=(world-eye)*axes;
 gl_Position=vec4(q.xy*proj,1.00012*q.z-.09,q.z);
}`;
const frag=`#version 300 es
precision highp float;
precision highp sampler2DShadow;
in vec3 world,N;
in vec4 color;
in vec2 uv;
in float wet,opacity;
uniform vec3 eye;
uniform float time,season;
uniform sampler2DShadow shades;
out vec4 result;
vec3 sunDir(){
 return normalize(season<.5?vec3(.73,-.63,.47):season<1.5?vec3(-.54,-.40,.92):season<2.5?vec3(-.81,.22,.33):vec3(.47,-.79,.28));
}
float shadow(vec3 p){
 vec3 light=sunDir(),side=normalize(vec3(-light.y,light.x,0.));
 p-=vec3(0,26,4);
 vec3 st=.5+.5*vec3(dot(p,side)/163.,dot(p,cross(light,side))/145.,-dot(p,light)/355.);
 if(min(st.x,st.y)<.002||max(st.x,st.y)>.998)return 1.;
 st.z-=.000083;
 vec2 d=.55/vec2(textureSize(shades,0));
 return .25*(texture(shades,st+vec3(d,0.))+texture(shades,st-vec3(d,0.))+texture(shades,st+vec3(d.x,-d.y,0.))+texture(shades,st+vec3(-d.x,d.y,0.)));
}
vec3 film(vec3 r){
 r=max(vec3(0),r*.78);
 vec3 x=pow(clamp(r*(2.51*r+.03)/(r*(2.43*r+.59)+.14),0.,1.),vec3(.46));
 return mix(vec3(dot(x,vec3(.24,.68,.08))),x,.89)*vec3(.98,.984,.964)+vec3(.015,.02,.03);
}
float hash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
void main(){
 int k=int(color.a+.5);
 if(k==8){
  float d=length(uv-.5)*2.;
  result=vec4(.048,.048,.039,color.r*pow(max(0.,1.-d*d),2.));
  return;
 }
 if(k==9){
  float a=sin(uv.x*3.141593)*sin(uv.y*3.141593)*opacity;
  result=vec4(color.rgb,.139*max(0.,a)*smoothstep(.12,.42,uv.y));return;
 }
 if(k==10){result=vec4(color.rgb,opacity*max(0.,sin(uv.x*3.14159)));return;}
 if(k==11){result=vec4(color.rgb,.54*opacity*max(0.,1.-2.*length(uv-.5)));return;}
 vec3 v=normalize(eye-world);
 vec3 n=normalize(N);if(dot(n,v)<0.)n=-n;
 float facing=clamp(dot(n,v),0.,1.);
 vec3 c=color.rgb;
 float metallic=0.,sheen=.041,shine=36.,s=.013;
 float weave=hash(floor(uv*vec2(620.,390.)));
 float grain=hash(floor(uv*vec2(270.,145.)));
 if(k==0||k==1||k==7){
  c*=.982+.021*weave+.016*grain;
  if(k==1){
   // Tone-on-tone woven cloud and lozenge patterns.
   vec2 g=uv*vec2(21.,10.);
   float angle=sin(g.x*6.283+sin(g.y*6.283)*1.28)*sin(g.y*6.283+sin(g.x*6.283)*1.28);
   float thread=smoothstep(.58,.88,angle);
   float resolve=1.-smoothstep(.16,.71,length(fwidth(g)));
   c*=.968+.12*thread*resolve;s=.014+.015*thread*resolve;
  }
  if(k==7){sheen=.04;s=.014;}
 }else if(k==2){metallic=.59;shine=76.;s=.27;sheen=.09;c*=.949+.081*grain;}
 else if(k==3){
  float fine=sin(uv.x*502.+1.8*sin(uv.y*13.));
  c*=.94+.082*fine+.118*grain;
  sheen=.023;shine=56.;s=.035+.009*fine;
 }else if(k==4){s=.027;sheen=.022;c*=.994+.012*grain;}
 else if(k==5){shine=56.;s=.054;sheen=.032;}
 else if(k==6){result=vec4(mix(color.rgb,vec3(1.),.047+.18*pow(1.-facing,2.)),1.);return;}
 if(wet>.5){c*=mix(.65,.94,smoothstep(0.,.22,world.z));s*=1.75;}
 vec3 light=sunDir();
 float lit=shadow(world+n*.024);
 float nd=max(0.,dot(light,n));
 vec3 l=vec3(2.31,1.82,1.263);
 vec3 amb=mix(vec3(.165,.123,.089),vec3(.364,.451,.605),n.z*.47+.52);
 if(season>2.5){l=vec3(2.33,2.04,1.77);amb+=vec3(.135,.151,.142);}
 else if(season>1.5){l=vec3(3.35,1.72,.74);amb*=vec3(1.06,.86,.85);}
 else if(season>.5){l=vec3(2.02,1.93,1.79);amb*=vec3(.89,1.,1.07);}
 if(k==4)nd=.79*nd+.21*max(.0,dot(n,light)*.53+.47);
 float spec=pow(max(.0,dot(normalize(v+light),n)),shine);
 float edge=pow(1.-facing,3.2);
 vec3 r=c*c*(amb+nd*lit*l);
 r+=mix(vec3(1),c,metallic)*(s*spec*l*lit+sheen*edge*(.34+.66*lit));
 if(k==2)r+=c*.038;
 if(k==3)r+=vec3(.029,.025,.023)*pow(max(.0,n.z),3.)*(.66+.34*lit);
 result=vec4(film(r),1.);
}`;

const TAU=Math.PI*2, {cos,sin,sqrt,abs,min,max,hypot}=Math;
const sat=x=>max(0,min(1,x)), lerp=(a,b,t)=>a+(b-a)*t;
const add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,t)=>a.map(x=>x*t);
const mix=(a,b,t)=>a.map((x,i)=>lerp(x,b[i],t));
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>mul(a,1/(hypot(...a)||1));
const X=[1,0,0],Y=[0,1,0],Z=[0,0,1],O=[0,0,0];
const colors={};
function col(s){if(typeof s!=='string')return s;return colors[s]||=(s.match(/../g)||[]).map(x=>parseInt(x,16)/255);}
const dark='1e2a36',jade='305564',teal='2d4955',ink='253746',lake='3b5a61',lining='c5d8cf',silver='dedcc5',
 gold='947244',pale='b09668',rope='794532',wine='733d36',garnet='552e34',ebony='201b1b',hair='231e20',skinTone='d6a47f',boot='251f26';
const S=[-1,1];
function curve(points,t){
 t=sat(t)*(points.length-1);
 const i=min(points.length-2,Math.floor(t)),u=t-i;
 const a=points[max(0,i-1)],b=points[i],c=points[i+1],d=points[min(points.length-1,i+2)];
 return b.map((x,j)=>x+.5*u*((c[j]-a[j])+u*(2*a[j]-5*x+4*c[j]-d[j]+u*(3*x-3*c[j]+d[j]-a[j]))));
}
function rig(id,deform=0,to=id,w=0){return [id,to,w,deform];}
function tailor(head,rightHand){
 const V=[],I=[];
 const vertex=(p,n,u,v,c,k,bind)=>{
  V.push(...p,...n,u,v,...col(c),k,...bind);
 };
 function patch(n,m,F,c,k,b,wrap=false,tex=null){
  const start=V.length/16,pts=[];
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++)pts.push(F(i/n,j/m));
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
   const u=i/n,v=j/m,l=j*(n+1)+i;
   const dx=sub(pts[i<n?l+1:wrap?l-n+1:l],pts[i?l-1:wrap?l+n-1:l]);
   const dy=sub(pts[j<m?l+n+1:l],pts[j?l-n-1:l]);
   const normal=unit(cross(dy,dx));
   const st=tex?tex(u,v):[u,v];
   vertex(pts[l],normal,...st,typeof c==='function'?c(u,v):c,k,typeof b==='function'?b(u,v,pts[l]):b);
   if(i*j){const a=start+l;I.push(a-n-2,a-n-1,a,a-n-2,a,a-1);}
  }
 }
 function oval(p,r,c,k,b,n=16,m=10,turn=0){
  patch(n,m,(u,v)=>{
   const a=u*TAU,t=(v-.5)*3.133,x=r[0]*cos(t)*sin(a),z=r[2]*sin(t);
   return add(p,[x*cos(turn)+z*sin(turn),r[1]*cos(t)*cos(a),z*cos(turn)-x*sin(turn)]);
  },c,k,b,true);
 }
 function tube(path,r,c,k,b,n=8,m=0){
  const at=typeof path==='function'?path:t=>curve(path,t);
  let old=null;
  const frames=[];
  m=m||(typeof path==='function'?15:max(2,(path.length-1)*3));
  for(let j=0;j<=m;j++){
   const t=j/m,f=unit(sub(at(min(1,t+.005)),at(max(0,t-.005))));
   let previous=old||((abs(f[0])<.87)?X:Y);
   let axis=unit(sub(previous,mul(f,dot(f,previous))));
   if(hypot(...axis)<.001)axis=unit(cross(f,Z));
   old=axis;frames.push([at(t),axis,cross(f,axis)]);
  }
  patch(n,m,(u,v)=>{
   const [p,A,B]=frames[Math.round(v*m)];
   const rr=typeof r==='function'?r(v):r;
   return add(p,add(mul(A,cos(u*TAU)*(rr[0]??rr)),mul(B,sin(u*TAU)*(rr[1]??rr))));
  },c,k,b,true);
 }
 function ring(p,x,y,r,c,k,b,n=32){
  tube(t=>[p[0]+x*sin(t*TAU),p[1]+y*cos(t*TAU),p[2]],r,c,k,b,6,n)
 }
 function shape(rows,c,k,b,fold=0,n=32,m=0){
  const F=(u,v)=>{
   const [x,y,z,ra,rb]=curve(rows,v),a=u*TAU,f=1+fold*(.61*sin(9*a+1.1*v)+.39*sin(15*a-3*v));
   return [x+ra*f*sin(a),y+rb*f*cos(a),z];
  };
  patch(n,m||((rows.length-1)*2),F,c,k,b,true);return F;
 }
 function anatomy(src,center,sign,b){
  if(!src?.p?.length)return false;
  const {p,n,i,c}=src,start=V.length/16;
  for(let j=0;j<p.length;j+=3){
   const curl=src===rightHand?sat((-p[j+2]-.084)/.10):.0;
   const xyz=add(center,[sign*(p[j]-.043*curl*curl),p[j+1]-.009*curl,p[j+2]+.019*curl*curl]);
   const normal=n?[sign*n[j],n[j+1],n[j+2]]:unit(sub(xyz,center));
   let clr=c?[c[j],c[j+1],c[j+2]]:col(skinTone);
   if(src===head&&p[j+1]>.048){
    const ax=abs(p[j]),z=p[j+2];
    const gauss=(cx,cz,sx,sz)=>Math.exp(-((ax-cx)**2/(sx*sx)+(z-cz)**2/(sz*sz)));
    const blush=.3*gauss(.045,.065,.025,.023)+.22*gauss(.004,.069,.014,.009);
    clr=mix(clr,col('c16c56'),blush);
    clr=mix(clr,col('70473a'),.52*gauss(.035,.106,.026,.012));
    clr=mix(clr,col('50342d'),.61*gauss(.009,.055,.006,.004));
    clr=mix(clr,col('765544'),.15*gauss(.032,.012,.034,.022));
   }
   vertex(xyz,normal,p[j],p[j+2],clr,4,b)
  }
  for(let j=0;j<i.length;j+=3)I.push(start+i[j],start+i[j+(sign>0?1:2)],start+i[j+(sign>0?2:1)]);
  return true;
 }
 const trunk=rig(0),hip=rig(2),skirt=rig(2,1);
 const upperBind=(u,v,p)=>rig(2,0,0,sat((p[2]-1.025)/.22));
 const neck=[0,.008,1.55];
 // A close-fitting cross-collared gown, with an ivory facing and a wide brocade sash.
 const core=shape([[0,0,.931,.159,.105],[0,0,1.023,.148,.102],[0,0,1.081,.158,.108],[0,.005,1.189,.166,.115],[0,.009,1.315,.181,.13],[0,.006,1.405,.187,.114],[0,.004,1.456,.144,.093],[0,0,1.493,.085,.072]],ink,1,upperBind,.034,56,23);
 shape([[0,.006,1.423,.084,.074],[0,.006,1.505,.067,.067],[0,.006,1.549,.061,.062],[0,.012,1.606,.063,.061]],skinTone,4,trunk,.0,28);
 function frontBand(path,w,c,k,offset){
  patch(4,25,(u,v)=>{
   const [x,z]=curve(path,v),a=curve(path,max(0,v-.01)),b=curve(path,min(1,v+.01));
   const dir=unit([b[1]-a[1],0,a[0]-b[0]]);
   const xx=x+(u-.5)*w*dir[0],zz=z+(u-.5)*w*dir[2];
   const yy=.007+(.126-.051*sat((zz-1.376)/.12))*sqrt(max(0,1-(xx/.207)**2));
   return [xx,yy+offset+.003*sin(u*Math.PI),zz];
  },c,k,upperBind);
 }
 for(let s of S){
  frontBand([[s*.066,1.496],[s*.049,1.456],[s*.021,1.398],[-s*.012,1.323]],.037,lining,0,.015);
  if(s===-1){
   frontBand([[-.094,1.486],[-.083,1.423],[-.037,1.344],[.008,1.295]],.058,jade,1,.017);
   frontBand([[-.068,1.479],[-.063,1.423],[-.017,1.345],[.012,1.307]],.007,pale,2,.022);
   continue;
  }
  frontBand([[s*.094,1.486],[s*.083,1.423],[s*.037,1.344],[-s*.045,1.235],[-s*.109,1.147],[-s*.127,1.061]],.057,jade,1,.022+s*.004);
  frontBand([[s*.068,1.479],[s*.063,1.423],[s*.017,1.345],[-s*.058,1.24],[-s*.129,1.139],[-s*.139,1.071]],.007,pale,2,.029+s*.004);
 }
 shape([[0,0,1.45,.091,.09],[0,0,1.497,.094,.084],[0,.003,1.527,.082,.079],[0,.003,1.536,.076,.073]],lining,0,trunk);
 ring([0,.003,1.533],.079,.075,.0035,gold,2,trunk);
 // Sinuous cloud mantle. The two concentric scalloped panels drape over the sleeve caps.
 function mantle(u,v,layer=0,shift=0){
  const a=u*TAU,x=sin(a),y=cos(a);
  const fall=.068+.139*abs(x)**1.9+.053*max(0.,-y)+.012*cos(a*6.);
  const R=.011*layer+shift;
  return [(.081+.177*v+R)*x,(.086+.065*v+R)*y+.002,
   1.503+.011*layer-fall*(v**(1.73+layer*.12))-.012*v+.003*abs(x)*sin(Math.PI*v)+.004*sin(a*12.)*v];
 }
 for(let l=0;l<2;l++){
  const end=l?.825:1;
  const cape=(u,v)=>mantle(u,v*end,l);
  patch(72,12,cape,l?teal:dark,1,trunk,true);
  for(let r of [.991,.928]){
   tube(t=>mantle(t,r*end,l,.001),r>.95?.0046:.00175,l?pale:gold,2,trunk,5,80);
  }
  for(let i=0;i<18;i++){
   const v0=(i+.5)/18;
   const path=t=>mantle(v0+.0215*cos(TAU*t),(.745+.127*sin(TAU*t)*(1+.37*cos(2*TAU*t)))*end,l,.0018);
   tube(path,.0019,l?'9b9568':'786134',2,trunk,4,11);
  }
 }
 // Trim moves with the same pleats as the silk, including at the overlapping vents.
 function gown(a,q,l){
  let x=sin(a),y=cos(a);
  const fold=(.006+.018*q)*(.52*sin(11*a+q*.71)+.35*sin(16*a-q*.89)+.24*sin(24*a+q*.56));
  const r=(.16+.094*sqrt(q+.001)+.054*q*q)+fold;
  const z=1.017-(.824-.13*max(y,0)**3-.05*x*x+.027*cos(4*a)+.021*sin(a*5))*(q**.94);
  return [(r+l)*x,(r*.82+l+.043*q)*y-.058*q+.033*q*q*max(0,y),z];
 }
 function robe(lo,hi,l,mat,q0,q1,m=22,n=54){
  const at=(u,v)=>gown(lerp(lo,hi,u),lerp(q0,q1,v),l);
  patch(n,m,at,mat,1,skirt,false);
  for(let f of [0,1]){
   tube(t=>at(f,t),.0034,pale,2,skirt,5,25);
  }
  for(let v of [.945,.994]){
   tube(t=>at(t,v),v>.97?.0052:.0022,v>.97?pale:gold,2,skirt,5,n);
  }
 }
 robe(-2.18,2.18,-.022,'819995',0,.964,23,75);
 robe(.20,TAU-.25,-.012,ink,0,1,25,98);
 robe(.72,3.06,.011,teal,0,.956,24,53);
 robe(3.22,TAU-.72,.011,teal,0,.956,24,53);
 robe(-.31,.61,.002,'2c4652',0,.891,18,22);
 for(let s of S){
  // Curvilinear embroidery in the lower quarter of the two over-robe panels.
  for(let j=0;j<5;j++){
   const path=t=>{
    let a=3.14159+s*(.2+.415*j+.345*t);
    return gown(a,.824-.058*sin(t*Math.PI)-.014*cos(t*TAU*1.75),.015);
   };
   tube(path,t=>.0008+.0022*sin(t*Math.PI),'9f9b6b',2,skirt,5,16);
   tube(t=>gown(3.14159+s*(.37+.415*j+.059*cos(TAU*t)),.82+.027*sin(TAU*t),.016),.0018,pale,2,skirt,4,13);
  }
  // Two long folded hem ribbons, crossing at the hip and separating at the back.
  for(let l=0;l<2;l++){
   const F=(u,v)=>{
    const w=(l?.033:.048)*(.92+.12*cos(v*7.5));
    const z=1.035-v*(l?.562:.752)+.026*abs(u-.48)*v+.015*s*v;
    const g=gown(Math.PI-s*(l?.805:.515),v*(l?.71:.895),.027+l*.013);
    return [g[0]+(u-.5)*w*1.4+s*.027*sin(v*7.),g[1]-.027-.011*sin(2.9*v+u*3.),z];
   };
   patch(7,27,F,l?garnet:lake,1,rig(2,5));
   for(let t of [0,1])patch(1,26,(u,v)=>add(F(t+(u-.5)*.083,v),[0,-.0012,0]),l?gold:pale,2,rig(2,5));
  }
 }
 // Wide mounted belt, woven ties, inset burnished metal plaques and pendants.
 shape([[0,0,.974,.18,.128],[0,0,.992,.175,.126],[0,0,1.049,.169,.123],[0,0,1.09,.163,.115]],wine,1,hip,.013,44);
 shape([[0,0,.996,.178,.129],[0,0,1.014,.176,.13],[0,0,1.061,.175,.126]],boot,5,hip,.0,46);
 for(let h of [.978,1.005,1.059,1.087])ring([0,0,h],h>1.07?.165:.178,h>1.07?.117:.128,.0036,h>1.07?rope:gold,2,hip);
 for(let i=0;i<18;i++){
  const a=i*TAU/18,at=(r,h)=>[(.18+r)*sin(a),(.13+r)*cos(a),h];
  oval(at(0,1.031),[.010,.009,.018],gold,2,hip,8,5);
  oval(at(.006,1.031),[.006,.006,.01],dark,2,hip,7,4);
 }
 for(let s of S){
  const y=s*.136;
  oval([0,y,1.031],[.050,.013,.041],gold,2,hip);
  oval([0,y+s*.009,1.031],[.036,.009,.031],ink,2,hip);
  oval([0,y+s*.014,1.031],[.019,.008,.022],'73c2a4',2,hip);
  for(let j=0;j<8;j++)oval([.037*cos(j*Math.PI/4),y+s*.012,1.031+.032*sin(j*Math.PI/4)],[.0045,.004,.0047],pale,2,hip,6,4);
 }
 const pendant=rig(2,2);
 tube([[.147,-.09,1.037],[.202,-.13,.984],[.222,-.167,.864],[.243,-.196,.822]],.0043,wine,0,pendant);
 oval([.247,-.194,.807],[.022,.016,.036],'76b69b',2,pendant);
 for(let i=0;i<6;i++){
  const a=i/6*TAU;
  tube([[.247,-.198,.79],[.255+.005*sin(a),-.212+.006*cos(a),.754],[.257+.014*sin(a),-.216+.013*cos(a),.645]],.0045,i%2?wine:garnet,0,pendant,5,6);
 }
 // Sleeve construction in rest space. Upper arm, elbow and wrist have separate centres.
 for(let s of S){
  const arm=s<0?3:6,leg=s<0?9:12;
  const upper=rig(arm),lower=rig(arm+1),hand=rig(arm+2);
  const bind=(u,v,p)=>rig(arm,0,arm+1,sat((1.174-p[2])/.14));
  const sleeve=shape([[.159*s,0,1.433,.015,.03],[.17*s,0,1.407,.043,.061],[.182*s,0,1.37,.061,.076],[.193*s,0,1.323,.064,.079],[.208*s,-.005,1.25,.062,.074],[.23*s,-.019,1.132,.07,.084],[.242*s,-.024,1.075,.07,.079],[.26*s,.001,1.028,.061,.069],[.271*s,.024,.982,.066,.072],[.278*s,.033,.956,.054,.057]],teal,1,bind,.079,32,28);
  for(let v of [.31,.62,.744,.78,.818,.865]){
   tube(t=>sleeve(t,v),v<.74?.0027:.004,v===.78||v===.865?gold:ink,v===.78||v===.865?2:1,bind,5,32);
  }
  shape([[.272*s,.025,.999,.066,.069],[.277*s,.035,.969,.065,.065],[.286*s,.055,.891,.049,.053],[.29*s,.067,.839,.048,.049]],boot,5,lower,.013,24,8);
  for(let h of [.842,.861,.919,.967,.994]){
   const f=(h-.84)/.16;
   ring([s*(.29-.018*f),.067-.042*f,h],.048+.02*f,.049+.02*f,.004,h===.919?garnet:gold,h===.919?0:2,lower,20);
  }
  for(let j=0;j<4;j++){
   let f=j/3;
   oval([(s*(.288-.008*f)),.017-.06*f,.876+.074*f],[.008,.006,.008],pale,2,lower,6,4)
  }
  const wrist=[s*.29,.067,.843];
  if(!anatomy(rightHand,wrist,s,hand)){
   oval(add(wrist,[0,.008,-.048]),[.030,.048,.063],skinTone,4,hand);
   for(let i=0;i<4;i++)tube([[.293*s,.033+.021*i,.767],[.29*s,.036+.021*i,.714],[.274*s,.041+.02*i,.689+.005*abs(i-2)]],v=>.011-.004*v,skinTone,4,hand,8,6);
   oval([.275*s,.05+.074,.777],[.017,.019,.044],skinTone,4,hand);
  }
  const a=.102*s,legbind=(u,v,p)=>rig(leg,0,leg+1,sat((.55-p[2])/.115));
  shape([[a,0,.94,.079,.103],[a,0,.817,.099,.107],[a,.009,.678,.089,.092],[a,.026,.518,.079,.072],[a,.024,.428,.082,.096],[a,.015,.344,.066,.068]],dark,1,legbind,.057,22,14);
  shape([[a,.021,.425,.073,.085],[a,.02,.389,.073,.087],[a,.014,.316,.067,.075],[a,0,.148,.057,.062],[a,0,.075,.057,.064]],boot,5,rig(leg+1),.041,22,12);
  for(let h of [.133,.16,.333,.359,.416])ring([a,.022*(h-.13)/.28,h],h>.3?.073:.059,h>.3?.085:.068,.006,h===.416?gold:'543d32',5,rig(leg+1),20);
  const foot=rig(leg+2);
  for(let low of [true,false]){
   patch(24,19,(u,v)=>{
    const [y,w,h,r]=curve(low?[[-.08,.003,.027,.011],[-.057,.053,.026,.021],[.039,.057,.025,.021],[.14,.063,.027,.024],[.188,.049,.041,.025],[.209,.002,.064,.01]]:[[-.077,.003,.065,.021],[-.049,.053,.089,.061],[.011,.056,.1,.065],[.072,.056,.073,.046],[.155,.06,.068,.047],[.19,.047,.075,.04],[.208,.005,.083,.012]],v);
    return [a+w*sin(u*TAU),y,h+r*cos(u*TAU)]
   },low?'534434':boot,5,foot,true);
  }
 }

 const skull=rig(1),H=(x,y,z)=>[x,.008+y,1.55+z];
 if(!anatomy(head,neck,1,skull))oval(H(0,.012,.099),[.077,.096,.124],skinTone,4,skull,32,24);
 // Project fine marks onto the actual scanned face so the brows follow its curvature.
 function facial(x,z,offset=.0007){
  let y=-1;
  if(head?.i)for(let j=0;j<head.i.length;j+=3){
   const p=head.p,a=head.i[j]*3,b=head.i[j+1]*3,c=head.i[j+2]*3;
   if(p[a+1]<.038&&p[b+1]<.038&&p[c+1]<.038)continue;
   const dx=x-p[a],dz=z-p[a+2],u=p[b]-p[a],v=p[b+2]-p[a+2],w=p[c]-p[a],l=p[c+2]-p[a+2];
   const det=u*l-w*v;
   if(abs(det)<1e-11)continue;
   const i=(dx*l-w*dz)/det,k=(u*dz-v*dx)/det;
   if(min(i,k,1-i-k)>=-.0001)y=max(y,p[a+1]*(1-i-k)+p[b+1]*i+p[c+1]*k);
  }
  return H(x,(y<0?.095:y)+offset,z);
 }
 for(let s of S){
  oval(H(s*.032,.0853,.102),[.0139,.0137,.0139],'c8c0af',4,skull,20,13);
  for(let dir of [-1,1]){
   const eyeLid=(u,v)=>{
    let x=.0158+.0327*u,arc=sin(u*Math.PI);
    const z=.099+.00355*u+dir*(dir===1?.00435:.00373)*arc+v*dir*(.004+.0085*arc);
    const edge=facial(s*x,z,.00036-.00165*v*v);
    const sphere=.0853+sqrt(max(.0,.000197-(x-.032)**2-(z-.102)**2));
    edge[1]=max(edge[1],.008+sphere+.0017);
    return edge;
   };
   patch(23,8,eyeLid,(u,v)=>mix(col(dir>0?'8e604d':'ae7c62'),col('ba886c'),sat(v*1.65)),4,rig(1,dir>0?9:10));
   if(dir>0)tube(Array.from({length:23},(_,i)=>add(eyeLid(i/22,0),[0,.00045,0])),t=>.00018+.00087*sin(Math.PI*t),ebony,3,rig(1,11),5,22);
  }
  oval(H(s*.0317,.0991,.102),[.0056,.00129,.0057],'342522',5,rig(1,12),18,10);
  oval(H(s*.0317,.1001,.102),[.00285,.00071,.0031],'100f14',5,rig(1,12),14,8);
  oval(H(s*.0317+.0017,.10096,.1042),[.0008,.0004,.0008],'fdf6df',6,rig(1,12),6,4);
  patch(22,3,(u,v)=>{
   const x=.012+u*.044;
   const z=.1158+.0072*sin(u*2.38)-.0024*u+.003*sin(u*3.9)-.0061*(v-.5)*(.56+.44*sin(u*4.))*sat((1-u)*5.);
   return facial(s*x,z,.00086);
  },hair,3,skull);

 }
 patch(28,6,(u,v)=>{
  const x=.023*(u*2-1),c=sin(u*Math.PI),h=(v-.5)*(.011+.004*sin(3*u*Math.PI)**2)*c;
  return facial(x,.022+.0015*abs(x/.023)+h,.00056);
 },(u,v)=>v<.47?'b17562':'914e44',4,skull);
 tube(Array.from({length:19},(_,i)=>facial((i-9)*.0025,.022+.0009*abs(i-9)/9,.00114)),v=>.00082*sin(Math.PI*v),'64382e',4,skull,5,20);
 // Brushed-back hair, swept crown and pin. Hair cords are separate from cloth.
 function scalp(u,v){
  const a=u*TAU,front=max(0,cos(a));
  const lat=lerp(-.745+1.13*front**.76+.232*abs(sin(a))-.083*cos(5*a)*front,1.5703,v);
  return H(.0863*cos(lat)*sin(a),.006+(.1141+.018*max(0,-cos(a)))*cos(lat)*cos(a),.112+.123*sin(lat));
 }
 patch(66,24,scalp,hair,3,skull,true);
 for(let i=0;i<35;i++){
  const f=i/35;
  tube(t=>scalp(f+.019*sin(t*Math.PI)*sin(11*f),.009+.948*t),t=>.0005+.0017*sin(Math.PI*t),i%5?'272126':'15141a',3,skull,5,12);
 }
 for(let s of S){
  for(let i=0;i<4;i++){
   const a=.0043*i;
   tube([H(s*(.034+a),.087,.196),H(s*(.065+a),.072-a,.156),H(s*(.069+a),.06,.111),H(s*(.069+a),.046,.062),H(s*(.058+a),.049,.007),H(s*(.069+a),.076,-.075+.016*i)],
    t=>.00065+.0064*(1-t)**.77,i===2?'312427':hair,3,rig(1,3),7,18);
  }
  tube([H(s*.06,.058,.15),H(s*.079,.039,.121),H(s*.073,.013,.064),H(s*.064,-.032,.004),H(s*.062,-.074,-.05)],t=>.004+.013*sin(t*Math.PI),ebony,3,skull,9,14);
 }
 const crown=H(0,-.08,.187);
 oval(crown,[.059,.054,.052],hair,3,skull,27,22);
 for(let i=-4;i<=4;i++){
  tube(t=>add(crown,[i*.009,.054*cos(TAU*t)*sqrt(1-i*i*.02),.052*sin(TAU*t)*sqrt(1-i*i*.02)]),.0035,i%2?ebony:'34272a',3,skull,5,18);
 }
 for(let h of [.146,.155,.163]){
  ring(H(0,-.084,h),.054,.048,.0052,h===.155?wine:gold,h===.155?0:2,skull,24);
 }
 tube([H(-.124,-.085,.173),H(-.001,-.085,.185),H(.135,-.085,.198)],t=>.0044+.0028*t,gold,2,skull,10,5);
 for(let j of [0,1,2])oval(H(.11+j*.013,-.085,.196+j*.001),[.009,.009,.011],j===1?'86cfb8':gold,2,skull,10,6);
 for(let j=-5;j<=5;j++){
  const x=j*.0095;
  tube([H(x*.45,-.107,.151),H(x*.78,-.125,.106),H(x,-.128,.027),H(x*1.17,-.167,-.078),
    H(x*1.24+.012,-.194,-.163),H(x*.9+.004,-.178,-.271),H(x*1.07+.02,-.174,-.38-.066*cos(j*.44))],
    t=>[(.012+.002*cos(j))*(1-.89*t**4),(.017+.004*sin(j))*(1-.91*t**3)],
    j%4===0?'34272a':j%2===0?hair:ebony,3,rig(1,3,0,.11),8,25);
 }
 for(let s of S){
  patch(5,26,(u,v)=>H(s*(.038+.059*sin(v*2.55))+.013*sin(10.*v)+(.5-u)*.026,-.132-.09*v+.014*sin(6.*v+u*3),.145-v*(.465+.053*s)+.011*abs(u-.55)),s>0?wine:'aa5142',0,rig(1,4));
 }
 // A split swallowtail yoke curves around the back of the robe. Its edging
 // and gold thread remain on the same surface through the shoulder turn.
 function yoke(s,u,v,w=.0){
  const x=s*(.033+.124*u)*(1-.3*v)+s*.021*v;
  const z=1.399-.037*u-.038*sin(u*Math.PI)-(.112+.067*sin(u*Math.PI))*v;
  const y=-.136*sqrt(max(.04,1-(x/.19)**2))-.005-.009*sin(Math.PI*v)+.003*cos(16*u);
  return [x,y-w,z];
 }
 for(const s of S){
  patch(24,13,(u,v)=>yoke(s,u,v),dark,1,trunk);
  for(let edge of [.92,1]){
   tube(t=>yoke(s,t,edge,.001),edge===1?.0031:.0014,edge===1?gold:pale,2,trunk,4,20);
  }
  for(let j=0;j<4;j++){
   const stroke=t=>yoke(s,.21+t*.55+.039*j,.41+.089*j-.139*sin(3.1415*t)-.03*cos(t*TAU),.0017);
   tube(stroke,t=>.0008+.00135*sin(Math.PI*t),j%2?'948051':'bca469',2,trunk,4,14);
  }
  tube(t=>yoke(s,.424+.296*cos(t*TAU),.525+.225*sin(t*TAU),.0024),.0014,gold,2,trunk,4,27);
 }
 const opaque=I.length;
 // Celestial mount: a floating, translucent jade spindle in a spindle-shaped halo.
 const sail=rig(19);
 const spindle=(u,v,scale=1)=>{
  const a=TAU*u,r=(.024+.116*sin(v*Math.PI)**.6)*scale*(.64+.36*sat((1-v)*4.));
  return [r*sin(a),-.996+2.412*v,-.046+r*.319*cos(a)];
 };
 patch(12,38,(u,v)=>spindle(u,v),(u,v)=>u>.38&&u<.63?'247485':u<.12||u>.88?'73cbc5':u<.2||u>.8?'315461':'469ca1',6,sail,true);
 for(let s of S){
  tube(t=>spindle(s>0?.25:.75,t),t=>.002+.009*sin(t*Math.PI),'e9d7a2',6,sail,5,30);
  tube(t=>[s*(.096+.1*sin(t*Math.PI)),-.46+1.096*t,-.031+.04*sin(TAU*t)],.006,'fbf2c1',6,sail,5,24);
 }
 for(let j=0;j<2;j++){
  const r=.215+j*.05;
  tube(t=>[r*sin(t*TAU),-.682+.43*r*cos(t*TAU),-.019+.052*sin(t*TAU)],.006,j?'63d9da':'fff0bf',6,sail,6,30);
 }
 const solid=I.length;
 function plane(x,y,w,h,b,k,c){
  patch(1,1,(u,v)=>[x+(u-.5)*w,y+(v-.5)*h,.012],c,k,b);
 }
 plane(0,0,1.05,.91,rig(15),8,[.27,0,0]);
 for(let j=0;j<2;j++)plane(0,.04,.31,.495,rig(16+j),8,[.49,0,0]);
 const shadowEnd=I.length;
 for(let j=0;j<51;j++){
  const x=(j%2?1:-1)*(.194+.205*sin(j*9.31)**2),y=.041+.16*cos(j*2.7);
  patch(4,3,(u,v)=>[x+(u-.5)*(.008+.027*sin(j*3.33)**2),y+(v-.5)*(.024+.031*cos(1.4*j)**2),.007],
   j%2?'b0dacf':'d1ecdf',10,rig(18,7),false,(u,v)=>[u,j/51.]);
 }
 const waterEnd=I.length;
 for(let j=-2;j<=2;j++){
  patch(7,35,(u,v)=>[j*.075+(u-.5)*(.15+.175*v)+.036*sin(v*8.+j),-.05-v*(2.35-.179*abs(j)),-.048-.029*v+.024*j],
   j===0?'feffe0':abs(j)===1?'65f1dd':'5bccde',9,rig(19,6));
 }
 for(let j=0;j<30;j++){
  const r=.019+.025*(j%6)/5.,x=.25*sin(j*14.3),y=-.39-.14*(j%13),z=.008+.048*cos(j*11.32);
  patch(1,1,(u,v)=>[x+(u-.5)*r,y,z+(v-.5)*r],j%3?'a8fbf2':'fff1b4',11,rig(19,8));
 }
 return {v:new Float32Array(V),i:new Uint32Array(I),opaque,solid,shadowEnd,waterEnd};
}

// Joint maps are affine transforms from the tailored rest state, not screen-space warps.
const frame=(x,y,z)=>[x,y,z];
const apply=(F,p)=>[0,1,2].map(i=>F[0][i]*p[0]+F[1][i]*p[1]+F[2][i]*p[2]);
function rotation(a,b,c){
 const x=cos(a),y=sin(a),f=cos(b),g=sin(b),u=cos(c),v=sin(c);
 return frame([u*f,v*f,-g],[u*g*y-v*x,v*g*y+u*x,f*y],[u*g*x+v*y,v*g*x-u*y,f*x]);
}
function setJoint(B,id,F,rest,world){
 const p=sub(world,apply(F,rest)),j=id*16;
 for(let k=0;k<3;k++){
  const i=j+k*4;B[i]=F[k][0];B[i+1]=F[k][1];B[i+2]=F[k][2];B[i+3]=0;
 }
 B[j+12]=p[0];B[j+13]=p[1];B[j+14]=p[2];B[j+15]=1;
}
function segment(B,id,p,q,P,Q){
 const a=sub(q,p),b=sub(Q,P),d=unit(a),f=unit(b);
 let axis=cross(d,f),c=dot(d,f);
 if(c<-.99995){axis=unit(cross(X,d));c=-1}
 const t=hypot(...b)/max(1e-5,hypot(...a))-1;
 const F=[X,Y,Z].map(v=>{
  const z=c<-.99995?sub(mul(axis,2*dot(axis,v)),v):add(v,add(cross(axis,v),mul(cross(axis,cross(axis,v)),1/max(.00001,1+c))));
  return add(z,mul(f,t*dot(d,v)));
 });
 setJoint(B,id,F,p,P);return F;
}
function bend(A,D,pole,a,b){
 const delta=sub(D,A),d=max(.001,hypot(...delta)),f=unit(delta);
 const w=unit(sub(pole,mul(f,dot(pole,f))));
 const mid=(a*a-b*b+d*d)/(2*d);
 const off=sqrt(max(.0001,a*a-mid*mid));
 return add(A,add(mul(f,mid),mul(w,off)));
}
function animate(R,t,p){
 const dt=min(.085,max(.0,t-(R.time??t))),speed=hypot(p.vx||0,p.vy||0);
 const {yaw}=p,fly=+!!p.flying;
 // The vertical boost on climbing out starts a few frames before the physics flag switches.
 // Blend joint targets and angles, so arm and leg lengths survive the change of pose.
 const wetTarget=+!!(p.swimming&&!(p.vz>.21&&p.z>-1.303));
 const transition=dt/.20;
 R.wet=R.wet===undefined||t-R.time>.36?wetTarget:max(0,min(1,R.wet+(wetTarget?transition:-transition)));
 const swim=R.wet*R.wet*(3-2*R.wet);
 const air=(1-swim)*+(!fly&&!p.grounded);
 const velX=cos(yaw)*p.vx-sin(yaw)*p.vy,velY=sin(yaw)*p.vx+cos(yaw)*p.vy;
 const dirX=(velX||0)/max(.12,speed),dirY=(velY||0)/max(.12,speed);
 const target=sat(speed/1.36);
 const damp=1.-Math.exp(-dt*13.);
 R.time=t;
 R.move=lerp(R.move??target,target,damp);
 R.run=lerp(R.run??0,sat((speed-2.04)/2.1),damp);
 const dYaw=Math.atan2(sin(yaw-(R.lastYaw??yaw)),cos(yaw-(R.lastYaw??yaw)));
 R.lean=lerp(R.lean??0,max(-1,min(1,dYaw/max(.012,dt)*.19)),1-Math.exp(-dt*6));
 R.lastYaw=yaw;
 R.phase=((R.phase||0)+dt*lerp(fly?1.6:air?2.:TAU*speed/(1.53+1.01*R.run),2.5+1.6*target,swim))%TAU;
 const B=R.bones,phase=R.phase,lean=R.lean;
 const move=R.move*(1-air)*(1-swim)*(1-fly),run=R.run*move;
 const swing=sin(phase),pulse=sin(2*phase+.45);
 const bob=.014*move*pulse+.023*run*pulse+.0027*sin(t*2.64)+.006*fly*sin(t*2.32);
 const root=[0,0,.891],base=mix([.025*move*cos(phase),0,.891+bob-.023*move-.032*run-.061*air-.036*fly],[.016*sin(phase),-.426,-.195+.019*sin(phase*2)],swim);
 const twist=.172*move*swing*dirY+.12*air+.175*swim*sin(phase)-.22*fly;
 const tilt=lerp(-(.016+.067*move+.153*run)*dirY-.104*air-.124*fly,-1.164,swim);
 const roll=.129*lean+.108*dirX*move+.016*move*cos(phase)+.179*fly*lean+.18*swim*cos(phase);
 const trunk=rotation(tilt,roll,twist);
 const hip=rotation(lerp(-.03*run,-1.235,swim),.041*lean,-.09*move*swing);
 const toBody=p=>add(base,apply(trunk,sub(p,root)));
 const headRest=[0,.008,1.55],neck=toBody(headRest);
 setJoint(B,0,trunk,root,base);
 setJoint(B,2,hip,root,base);
 const headPose=rotation(.026*sin(2.1*t)-.055*run-.082*swim,.043*lean+.018*sin(t*1.67),-.143*lean+.031*sin(t*1.24)+.092*swim*sin(phase));
 setJoint(B,1,headPose,headRest,neck);
 const strides=[0,0,0,0],knees=[0,0,0,0];
 for(let i=0;i<2;i++){
  const s=i?1:-1,a=phase+i*Math.PI,ord=i?12:9;
  const H=[s*.102,0,.891],K=[s*.102,.026,.477],A=[s*.102,0,.106];
  const P=add(base,apply(hip,sub(H,root)));
  const cycle=(a/TAU+.75)%1,plant=.5-.174*run,flight=sat((cycle-plant)/(1-plant));
  let step=cycle<plant?1-2*cycle/plant:-cos(flight*Math.PI);
  const lift=sin(Math.PI*flight)**2*move;
  step*=move*(.382+.034*run);
  let Q=[s*(.102-.032*fly+.015*air)+dirX*step*.72,dirY*step+.197*s*fly+.139*s*air,.106+lift*(.112+.161*run)+air*(.097+.04*s)];
  const foot=rotation(lerp(-lift*(.24+.59*run)*cos(flight*2.14),-1.28,swim),.04*swim,lerp(-s*.108+fly*(.31-.39*s),.06*s,swim));
  if(swim){
   const dest=[s*.112,-1.14,-.37+.12*cos(a)];
   const dir=unit(mix(sub(Q,P),sub(dest,P),swim));
   Q=add(P,mul(dir,lerp(hypot(...sub(Q,P)),hypot(...sub(dest,P)),swim)));
  }
  const knee=mix(bend(P,Q,[.06*s,1,.027],.415,.395),add(mix(P,Q,.5),[s*.012,.005,-.103+.049*sin(a)]),swim);
  segment(B,ord,H,K,P,knee);
  segment(B,ord+1,K,A,knee,Q);
  setJoint(B,ord+2,foot,A,Q);
  setJoint(B,16+i,rotation(0,0,0),O,[Q[0],Q[1],.001]);
  knees[i]=knee[1];knees[i+2]=knee[2];
  strides[i]=(1-swim)*Q[1];
  strides[i+2]=(1-swim)*(Q[2]-.106);

  const j=i?6:3,shoulder=[s*.174,0,1.39],elbow=[s*.231,-.017,1.132],wrist=[s*.29,.067,.843];
  const shoulderAt=toBody(shoulder);
  const opp=-sin(a-.118)*move*(dirY<0?-1:1),h=opp*(.33+.35*run);
  const spread=.053+.037*move+.437*air+(.494+s*.166)*fly+.019*cos(2*t+s);
  const fore=h+.286+.559*run+.33*air+.19*s*fly;
  let upper=[s*(.04+.263*spread),.274*sin(h-.137-.237*run-.281*fly),-.274*cos(h-.137-.237*run-.281*fly)*cos(spread)];
  let lower=[s*(.032+.195*spread),.286*sin(fore),-.286*cos(fore)*cos(spread)];
  if(swim){
   const reach=cos(a),back=sin(a),recovery=max(0,back);
   upper=mul(unit(mix(unit(upper),unit([s*(.63-.19*reach),.92*reach+.24,.93*back]),swim)),lerp(hypot(...upper),.286,swim));
   lower=mul(unit(mix(unit(lower),unit([s*(.11-.47*recovery),.64*reach+.39,-.55+.24*back]),swim)),lerp(hypot(...lower),.301,swim));
  }
  const E=add(shoulderAt,upper),W=add(E,lower);
  segment(B,j,shoulder,elbow,shoulderAt,E);
  const hand=segment(B,j+1,elbow,wrist,E,W);
  setJoint(B,j+2,hand,wrist,W);
 }
 const ident=rotation(0,0,0);
 setJoint(B,15,ident,O,O);
 setJoint(B,18,ident,O,O);
 setJoint(B,19,rotation(0,lean*.15,-.03*lean),O,O);
 return {motion:[phase,run,move,air],stance:[swim,fly,lean,sat(speed/6)],legs:strides,knees};
}
const caches=new WeakMap();
let mesh;
// Advect the wake through the last three metres of actual flight. Storing the
// samples in world space makes a bank leave a curved streak over its old path.
function advanceWake(R,actor,t,c,s){
 const samples=R.samples,offset=R.offset;
 const {x,y,z}=actor;
 const last=samples[0];
 if(last&&(t-last.t>.45||t<last.t||hypot(last.x-x,last.y-y,last.z-z)>3.25))samples.length=0;
 samples.unshift({x,y,z,t});
 while(samples.length>55||t-samples[samples.length-1].t>.62)samples.pop();
 offset.fill(0);
 let d=0,j=1;
 const k=sat(hypot(actor.vx,actor.vy)/5.8);
 for(let i=1;i<samples.length&&j<=4;i++){
  const a=samples[i-1],b=samples[i];
  const len=hypot(b.x-a.x,b.y-a.y);
  while(len>.00001&&d+len>=j*.75&&j<=4){
   const h=(j*.75-d)/len;
   const dx=lerp(a.x,b.x,h)-x,dy=lerp(a.y,b.y,h)-y;
   const smooth=k;
   offset[3*j]=smooth*(c*dx-s*dy);
   offset[3*j+1]=smooth*(s*dx+c*dy+j*.75);
   offset[3*j+2]=smooth*max(-1.25,min(1.25,lerp(a.z,b.z,h)-z));
   j++;
  }
  d+=len;
 }
 for(;j<=4;j++)for(let i=0;i<3;i++)offset[3*j+i]=offset[3*j+i-3];
 return offset;
}
function prepare(G){
 const m=mesh??=tailor(head,rightHand);
 const program=G.createProgram();
 for(const [type,src] of [[G.VERTEX_SHADER,vert],[G.FRAGMENT_SHADER,frag]]){
  const s=G.createShader(type);
  G.shaderSource(s,src);G.compileShader(s);
  if(!G.getShaderParameter(s,G.COMPILE_STATUS))throw Error('hero shader: '+G.getShaderInfoLog(s));
  G.attachShader(program,s);G.deleteShader(s);
 }
 G.linkProgram(program);
 if(!G.getProgramParameter(program,G.LINK_STATUS))throw Error(G.getProgramInfoLog(program));
 const uniforms={};
 for(let a of ['axes','eye','base','actorFrame','joint[0]','proj','time','season','motion','stance','legs','knees','shades','wake[0]'])uniforms[a]=G.getUniformLocation(program,a);
 const vao=G.createVertexArray();
 G.bindVertexArray(vao);
 G.bindBuffer(G.ARRAY_BUFFER,G.createBuffer());G.bufferData(G.ARRAY_BUFFER,m.v,G.STATIC_DRAW);
 G.bindBuffer(G.ELEMENT_ARRAY_BUFFER,G.createBuffer());G.bufferData(G.ELEMENT_ARRAY_BUFFER,m.i,G.STATIC_DRAW);
 let offset=0;
 [3,3,2,4,4].forEach((n,i)=>{
  G.enableVertexAttribArray(i);G.vertexAttribPointer(i,n,G.FLOAT,false,64,offset);offset+=n*4;
 });
 const state={program,vao,u:uniforms,bones:new Float32Array(20*16),samples:[],offset:new Float32Array(15)};
 caches.set(G,state);return state;
}
export function drawHero(G,cam,t,season,actor){
 if(!actor?.visible)return;
 const oldProgram=G.getParameter(G.CURRENT_PROGRAM),oldVao=G.getParameter(G.VERTEX_ARRAY_BINDING);
 const oldBuffer=G.getParameter(G.ARRAY_BUFFER_BINDING);
 const blending=G.isEnabled(G.BLEND),culling=G.isEnabled(G.CULL_FACE),write=G.getParameter(G.DEPTH_WRITEMASK);
 const blend=[G.BLEND_SRC_RGB,G.BLEND_DST_RGB,G.BLEND_SRC_ALPHA,G.BLEND_DST_ALPHA].map(k=>G.getParameter(k));
 try{
  const R=caches.get(G)||prepare(G),{u}=R;
  const a=animate(R,t,actor),s=sin(actor.yaw),c=cos(actor.yaw);
  G.useProgram(R.program);G.bindVertexArray(R.vao);
  G.disable(G.CULL_FACE);G.disable(G.BLEND);G.depthMask(true);
  G.uniform1i(u.shades,0);
  G.uniform3fv(u.eye,cam.eye);G.uniformMatrix3fv(u.axes,false,cam.axes);G.uniform2fv(u.proj,cam.proj);
  G.uniform3f(u.base,actor.x,actor.y,actor.z*(1-a.stance[0]));
  G.uniform1f(u.time,t);G.uniform1f(u.season,season||0);
  G.uniformMatrix3fv(u.actorFrame,false,[c,-s,0,s,c,0,0,0,1]);
  G.uniformMatrix4fv(u['joint[0]'],false,R.bones);
  G.uniform4fv(u.motion,a.motion);G.uniform4fv(u.stance,a.stance);G.uniform4fv(u.legs,a.legs);G.uniform4fv(u.knees,a.knees);
  if(actor.flying)G.uniform3fv(u['wake[0]'],advanceWake(R,actor,t,c,s));
  else R.samples.length=0;
  const draw=(from,end)=>G.drawElements(G.TRIANGLES,end-from,G.UNSIGNED_INT,from*4);
  draw(0,actor.flying?mesh.solid:mesh.opaque);
  G.enable(G.BLEND);G.depthMask(false);G.blendFuncSeparate(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA,G.ONE,G.ONE_MINUS_SRC_ALPHA);
  if(actor.swimming)draw(mesh.shadowEnd,mesh.waterEnd);
  else if(actor.flying){G.blendFuncSeparate(G.SRC_ALPHA,G.ONE,G.ZERO,G.ONE);draw(mesh.waterEnd,mesh.i.length)}
  else if(actor.grounded)draw(mesh.solid,mesh.shadowEnd);
 }finally{
  G.depthMask(write);G.blendFuncSeparate(...blend);
  if(!blending)G.disable(G.BLEND);if(culling)G.enable(G.CULL_FACE);
  G.bindVertexArray(oldVao);G.bindBuffer(G.ARRAY_BUFFER,oldBuffer);G.useProgram(oldProgram);
 }
}
