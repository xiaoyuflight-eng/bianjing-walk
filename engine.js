/* World-space seasonal lighting. Coordinates are Blender metres, Z up. */
const bianLight=[
 // direction to the sun, direct radiance, ambient, horizon, zenith, extinction
 [[.73,-.63,.47],[2.31,1.82,1.263],[.36,.45,.6],[1.20,1.23,1.23],[.132,.347,.65],.92],
 [[-.54,-.40,.92],[2.02,1.93,1.79],[.31,.45,.65],[1.03,1.23,1.41],[.057,.24,.60],.68],
 [[-.81,.22,.33],[3.35,1.72,.74],[.38,.36,.48],[1.62,1.08,.67],[.139,.265,.488],1.01],
 [[.47,-.79,.28],[2.33,2.04,1.77],[.54,.62,.79],[1.08,1.21,1.415],[.217,.319,.495],1.48]
].map(([dir,direct,up,horizon,zenith,fog])=>{
 const unit=a=>a.map(v=>v/Math.hypot(...a));
 return {light:unit(dir),side:unit([-dir[1],dir[0],0]),direct,up,horizon,zenith,fog};
});
const bianSpace=`
uniform int season;
uniform vec3 light,side;
vec3 shadepos(vec3 p){
 p-=vec3(0,26,4);
 return vec3(dot(p,side)/163.,dot(p,cross(light,side))/145.,-dot(p,light)/355.);
}
vec2 roofUV(vec3 p){return (p.xy-vec2(0,32))/vec2(352,320)+.5;}
`;
const vhead=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in ivec4 raw;
uniform vec2 boat[25];
uniform float time;
`+bianSpace+`
vec3 position(){
 vec3 p=vec3(raw.xyz)/1024.;
 int id=raw.w&255;
 if(id>=126&&id<=141&&p.z>2.25){
  float phase=.61*p.x+.72*p.y+1.74*time;
  float sway=sin(phase)+.39*sin(2.76*phase+time)+.13*sin(p.z*3.1+3.2*time);
  p.xy+=vec2(.03,.014)*clamp((p.z-2.25)*.39,0.,2.)*sway;
 }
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
 vec3 q=(wp*vec3(1,1,mirror)-eye)*axes;
 gl_Position=vec4(q.xy*proj,1.00012*q.z-.09,q.z);
}`;
const shadowVS=vhead+`
uniform float overhead;
void main(){
 vec3 p=position();
 int id=raw.w&255;
 bool leaf=id>=126&&id<=141;
 gl_Position=vec4(overhead>0.?vec3(2.*roofUV(p)-1.,-p.z/40.):shadepos(p),1.);
 if(leaf&&(season==3||overhead>0.))gl_Position=vec4(2,2,2,1);
}`;
const shared=`#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
uniform vec3 eye;
uniform mat3 axes;
uniform vec2 proj;
uniform float time,mirror,fog;
uniform vec3 direct,up,horizon,zenith;
uniform vec4 visitor,velocity;
uniform sampler2DShadow shades;
uniform highp sampler2D canopy;
`+bianSpace+`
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
 vec3 st=.5+.5*shadepos(p);
 if(min(st.x,st.y)<.001||max(st.x,st.y)>.999)return 1.;
 float edge=smoothstep(.0005,.026,min(min(st.x,st.y),min(1.-st.x,1.-st.y)));
 st.z-=.000071;
 vec2 d=vec2(.66)/vec2(textureSize(shades,0));
 float v=.25*(texture(shades,st+vec3(d,0.))+texture(shades,st-vec3(d,0.))+texture(shades,st+vec3(d.x,-d.y,0.))+texture(shades,st+vec3(-d.x,d.y,0.)));
 return mix(1.,v,edge);
}
float topZ(vec3 p){return (1.-2.*textureLod(canopy,roofUV(p),0.).r)*40.;}
vec3 air(vec3 c,vec3 d,float z){
 float l=max(.001,length(d));
 float s=pow(max(0.,dot(d/l,light)),4.);
 float low=exp(-.061*max(z-1.,0.));
 float height=.58+.42*low;
 vec3 mist=mix(horizon*.55,light.z*up+.64*direct,s);
 float depth=l*fog*(.00061+.00079*s+.000024*l)*height;
 return mix(c,mist,1.-exp(-depth));
}
vec3 film(vec3 r){
 r=max(vec3(0),r*.766);
 vec3 x=pow(clamp(r*(2.51*r+.03)/(r*(2.43*r+.59)+.14),0.,1.),vec3(.46));
 return mix(vec3(dot(x,vec3(.24,.68,.08))),x,.92)*vec3(.98,.984,.97)+vec3(.012,.016,.023);
}
out vec4 result;
`;
const fs=shared+`
uniform sampler2D wood,earth,wall;
in vec3 wp;
flat in vec4 c;
vec3 stamped(vec3 N,vec3 P,float h){
 vec3 u=dFdx(P),v=dFdy(P);
 vec3 a=cross(v,N),b=cross(N,u);
 float d=dot(u,a);
 vec3 g=(a*dFdx(h)+b*dFdy(h))*sign(d);
 g/=max(.00000001,abs(d));
 return normalize(N-g*inversesqrt(1.+3.5*dot(g,g)));
}
float characterShadow(vec3 p){
 // Project head and torso from the actor onto nearby sun-facing receivers.
 vec3 q=p-visitor.xyz;
 vec2 travel=-light.xy/light.z;
 float h=clamp(dot(q.xy+q.z*travel,travel)/dot(travel,travel),.04,1.53);
 h=max(h,q.z);
 float radius=mix(.275,.153,smoothstep(1.18,1.60,h));
 float penumbra=.045+.069*max(h-q.z,0.);
 return (1.-smoothstep(radius-penumbra,radius+penumbra,length(q.xy-(h-q.z)*travel)))*(1.-smoothstep(1.47,1.7,q.z));
}
void main(){
 if(mirror<0.&&wp.z<-.06) discard;
 vec3 v=eye*vec3(1,1,mirror)-wp;
 vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
 if(dot(n,v)<0.)n=-n;
 vec3 N=n,an=abs(n);
 bool top=an.z>max(an.x,an.y);
 vec2 uv=top?wp.xy:an.x>an.y?wp.yz:wp.xz;
 vec3 albedo=c.rgb*c.rgb;
 float k=c.w;
 float rough=.7,relief=0.;
 float g=fbm(uv*.41+wp.z*.17);
 float nearL=1.-smoothstep(9.,46.,length(v));
 float soil=0.;
 if(k==0.||k==9.){
  vec2 st=(top?uv:uv.yx)/1.52;
  if(k==9.) st*=vec2(2,4);
  float l=texture(wood,st).r;
  float grain=noise(st*vec2(14.,146.)+g*2.3);
  albedo*=clamp(.245+2.43*l,.27,1.71)*(.52+.87*g)*mix(1.,.75+.44*grain,nearL);
  relief=.017*l+.0015*grain;
  rough=.44+.23*g;
  if(abs(wp.x)<4.36&&abs(wp.y)<24.92&&top){
   float tracks=abs(abs(wp.x+.048*sin(wp.y*.56))-1.15);
   albedo*=.84+.16*smoothstep(.015,.18,tracks+.054*g);
  }
 }else if(k==4.){
  float l=texture(earth,uv*.32).r;
  float tracks=min(abs(abs(wp.x+.1*sin(wp.y*.35))-1.34),abs(abs(wp.x+.11*cos(wp.y*.39))-2.67));
  if(wp.y<23.)tracks=min(abs(abs(wp.y)-19.38+.18*sin(wp.x*.3)),abs(abs(wp.y)-20.87+.15*sin(wp.x*.25)));
  float worn=smoothstep(.035,.17,tracks+.09*(g-.5));
  float blot=noise(uv*.217+g);
  float wet=1.-smoothstep(.23,.47,.72*g+.28*blot);
  albedo*=clamp(3.28*l,.22,1.54)*(.39+1.15*g)*(.75+.25*worn)*mix(vec3(1.),vec3(.46,.42,.39),wet);
  if(c.r<.56&&c.g>.4&&season==1)albedo*=vec3(.52,1.22,.66);
  relief=.039*l+.008*worn;
  rough=.82-.47*wet;
  soil=worn;
 }else if(k==1.||k==2.||k==3.){
  float l=texture(wall,uv*(k==3.?1.12:.58)).r;
  if(k==1.)l=.54*l+.46*texture(wall,uv*1.61+vec2(.32,.18)).r;
  albedo*=clamp(l*1.67,.22,1.8)*(.54+.86*g);
  relief=(k==1.?.029:.009)*l;
  if(k==3.){rough=.45+.2*g;albedo*=vec3(.85,.884,.91);}
  if(k==2.)albedo*=.61+.39*smoothstep(2.,2.64,wp.z+.18*g);
 }else if(k==7.||k==5.){
  rough=k==7.?.236:.32;
  albedo*=.79+.39*g;
 }else if(k==6.){
  float weave=noise(uv*260.);
  albedo*=.825+.26*g+.084*weave;
  rough=.77;
 }else if(k==8.){
  // Season comes from the individual tree's crown and the original leaf tint.
  float a=noise(.24*wp.xy+.094*wp.z);
  float c1=clamp((c.g-.25)*1.73+.34*a,0.,1.);
  if(season==3&&wp.z>2.23&&a>.285)discard;
  if(season==0) albedo=mix(vec3(.039,.098,.018),vec3(.31,.43,.068),c1);
  if(season==1) albedo=mix(vec3(.011,.056,.014),vec3(.136,.317,.05),c1);
  if(season==2) albedo=mix(vec3(.29,.048,.008),vec3(.67,.301,.042),c1)*(.55+.64*a);
  if(season==3) albedo=mix(vec3(.118,.094,.048),vec3(.37,.31,.217),c1);
  albedo*=.55+.90*g;
 }
 vec3 nn=stamped(n,wp,relief);
 if(relief>0.)n=normalize(mix(N,nn,nearL));
 if(k!=8.&&k!=10.)albedo*=.46+.54*smoothstep(.15,.92,wp.z);
 // Snow tests the actual topmost geometry. Sheltered shop floors stay dry.
 float above=topZ(wp)-wp.z;
 float outdoor=1.-smoothstep(.14,.78,above);
 // Neighbouring top-surface elevations identify a curb, hull, timber foot
 // or the roots of a tree. Distant overhead beams do not darken the ground.
 float contact=0.;
 if(N.z>.16&&mirror>0.&&(nearL>.01||season==3)){
  float open=0.;
  vec2 offset=vec2(.186,.066);
  for(int i=0;i<4;i++){
   float h=topZ(wp+vec3(offset,0.))-wp.z;
   contact+=smoothstep(.065,.29,h)*(1.-smoothstep(.73,1.72,h));
   open+=1.-smoothstep(.19,.72,h+.14*g);
   offset=vec2(offset.y,-offset.x);
  }
  contact*=.25*nearL*N.z;
  outdoor=mix(outdoor,.25*open,.54);
 }
 float cover=0.;
 if(season==3 && N.z>.21&&wp.z>.16&&k!=10.){
  float dust=noise(wp.xy*4.3);
  float path=(k==4.?soil*.17-.23:0.);
  if(k==0.&&abs(wp.x)<4.32&&abs(wp.y)<25.)path-=.275*(1.-smoothstep(.8,2.69,abs(wp.x)));
  float pack=.51*g+.25*dust+.48*N.z+path;
  cover=outdoor*smoothstep(.31,.71,pack)*smoothstep(.25,.78,N.z);
  if(k==5.||k==7.||k==6.)cover*=.54;
  albedo=mix(albedo,vec3(.745,.817,.9)*(.8+.25*dust),cover);
  rough=mix(rough,.758,cover);
 }
 float nd=dot(n,light);
 float sunlight=shade(wp+N*.061);
 vec3 h=normalize(normalize(v)+light);
 float spec=pow(max(0.,dot(n,h)),min(370.,2./pow(rough,4.)))*.011/pow(rough,3.);
 vec3 ambient=mix(vec3(.148,.113,.079),up,.46+.53*n.z);
 float occl=shade(wp+N*.286+vec3(0,0,.347));
 ambient*=(.72+.28*occl)*mix(.75,1.,outdoor);
 if(velocity.w>0.&&distance(visitor.xyz,wp)<8.){
  sunlight*=1.-.92*characterShadow(wp);
  ambient*=1.-.45*exp(-12.*dot(wp.xy-visitor.xy,wp.xy-visitor.xy)-4.*abs(wp.z-visitor.z));
 }
 vec3 sunlit=direct*sunlight;
 vec3 col=(albedo*(ambient+sunlit*max(0.,nd))+sunlit*spec*max(nd,0.))*(1.-.37*contact);
 if(k==8.||k==6.)col+=albedo*(sunlit*max(0.,-nd)*.53+.093);
 if(abs(wp.y)<17.&&wp.z<9.)col+=albedo*vec3(.092,.116,.119)*(.73-.42*n.z);
 if(wp.z<5.5){
  vec3 heater=(wp.x<0.?vec3(-11,23,2.6):vec3(5.4,43,2.61))-wp;
  float glow=(1.+.14*sin(6.7*time)+.08*sin(10.3*time))/(.11+2.8*dot(heater,heater));
  col+=albedo*vec3(1.2,.351,.099)*glow*max(0.,dot(n,normalize(heater))+.16);
 }
 if(k==10.)col=vec3(4.,1.78,.33)*(1.+.073*sin(7.*time+wp.x));
 result=vec4(film(air(col,-v,wp.z)),1.);
}`;
const skyVS=`#version 300 es
out vec2 clip;
void main(){clip=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);gl_Position=vec4(clip,1.,1.);}`;
const skyFS=shared+`
in vec2 clip;
vec3 sky(vec3 r){
 float s=max(0.,dot(light,r)),v=pow(max(r.z,0.),.50);
 vec3 h=mix(horizon,zenith,min(1.,v*1.45));
 vec2 uv=r.xy/(.135+abs(r.z))*vec2(1.98,3.84)+time*vec2(.003,.0011);
 float cl=fbm(uv*.68+.48*fbm(uv*1.7))+.12*fbm(uv*6.9);
 float cover=smoothstep(season==3?.30:season==1?.55:.41,.872,cl);
 vec3 cloud=mix(horizon*.68,horizon*1.53,smoothstep(.39,.85,cl));
 h=mix(h,cloud,cover*min(1.,2.15*v)*(season==2?.53:.78));
 float glare=.32*pow(s,5.)+1.21*pow(s,49.)+6.1*pow(s,700.)+27.*pow(s,26000.);
 return h+direct*.45*glare*(1.-.58*cover);
}
void main(){
 vec3 ray=normalize(axes*vec3(clip/proj,1.));ray.z*=mirror;
 result=vec4(film(sky(ray)),1.);
}`;
const riverFS=shared+`
in vec2 clip;
uniform sampler2D reflection;
uniform vec4 swells[6];
void main(){
 vec3 ray=axes*vec3(clip/proj,1.);
 float z=-eye.z/ray.z;
 vec3 p=eye+ray*z;
 if(z<.05||z>460.||abs(p.y)>78.)discard;
 gl_FragDepth=1.00006-.045/z;
 vec2 delta=vec2(0);
 float k=1.88;
 vec2 q=p.xy;
 for(int j=0;j<8;j++){
  float t=2.4*float(j)+.18;
  vec2 dir=vec2(cos(t),sin(t));
  float ph=dot(q,dir)*k-time*(sqrt(9.8*k)+.32*k*dir.x);
  delta+=dir*vec2(.76,1.3)*(cos(ph)*.017+.006*sin(ph*2.))*(1.-smoothstep(1000.,5000.,z*k));
  q+=dir*sin(ph)*.19/k;k*=1.61;
 }
 float foam=0.;
 if(distance(p.xy,visitor.xy)<10.){
  // Each impulse stays where it was emitted, even after the swimmer turns.
  for(int j=0;j<6;j++){
   vec4 pulse=swells[j];
   float a=time-pulse.z;
   if(a<0.||a>2.35)continue;
   vec2 off=p.xy-pulse.xy;
   float r=max(.02,length(off));
   float d=r-.18-1.32*a+.059*sin(4.4*off.y+1.37*off.x+time*1.78)+.038*sin(6.48*off.x+time*1.22);
   float envelope=pulse.w*exp(-d*d*14.)*smoothstep(0.,.15,a)*(1.-smoothstep(1.,2.35,a));
   delta+=off/r*.093*sin(d*19.)*envelope;
   float breaker=smoothstep(.315,.772,noise(p.xy*6.4-vec2(time*.41,.11)));
   foam+=envelope*exp(-d*d*610.)*(.008+.095*breaker);
  }
  if(visitor.w>.5){
   vec2 off=p.xy-visitor.xy;
   float radius=max(.025,length(off));
   float fade=exp(-3.8*radius);
   delta+=.41*fade*off/radius*sin(27.*radius-9.*time);
   foam+=.49*fade*noise(p.xy*9.6+time*.92);
  }
 }
 vec3 n=normalize(vec3(delta,1));
 float f=.118+.817*pow(1.-clamp(dot(-normalize(ray),n),0.,1.),4.42);
 vec2 screen=clip*.5+.5;
 vec2 uv=screen+vec2(.319,.651)*delta*min(1.,6./z+.24);
 vec2 radius=vec2(.83,1.31)/vec2(textureSize(reflection,0));
 vec3 m=texture(reflection,uv).rgb*.56+.22*(texture(reflection,uv+radius).rgb+texture(reflection,uv-radius).rgb);
 float lit=shade(p+.064*n);
 float s=fbm(p.xy*.292-time*.024);
 vec3 green=mix(vec3(.024,.087,.087),vec3(.085,.117,.061),s);
 if(season==1)green*=vec3(.82,1.035,1.095);
 if(season==2)green*=vec3(1.31,.902,.73);
 if(season==3)green=mix(green,vec3(.081,.136,.18),.63);
 vec3 water=green*(.358+lit*1.03)*(.92+.24*s);
 vec3 ref=reflect(normalize(ray),n);
 float glint=pow(max(0.,dot(light,ref)),705.)*lit*.83;
 water+=lit*direct*.012*pow(max(0.,dot(light,ref)),11.);
 water+=foam*(.51+.36*noise(4.*p.xy));
 result=vec4(mix(film(air(water,p-eye,0.)),m,f)+direct*.62*glint,1.);
}`;
const bianWeatherVS=`#version 300 es
precision highp float;
precision highp int;
uniform vec3 eye;
uniform mat3 axes;
uniform vec2 proj;
uniform int season;
uniform float time,screenH;
uniform highp sampler2D canopy;
out vec4 tint;
out vec2 angle;
float rnd(float x){x=fract(.1031*x);x*=x+33.33;x*=x+x;return fract(x);}
void main(){
 float i=float(gl_VertexID);
 float a=rnd(i*1.218+84.),b=rnd(i*.7703+6.),c=rnd(i*4.31+3.);
 float f=rnd(i*1.867+41.),speed=.65+.53*f;
 float span=season==3?34.:31.;
 vec3 size=vec3(span,span,19.);
 vec3 p=vec3(a,b,c)*size;
 float wave=time*speed+f*13.;
 float fall=season==3?1.04:season==1?.035:season==0?.37:.69;
 p+=vec3(.44*time+.84*sin(wave)+.25*sin(2.61*wave),.12*time+.54*cos(1.31*wave),-fall*speed*time+.28*cos(wave));
 p=mod(p-eye+.5*size,size)-.5*size;
 vec3 q=p*axes;
 float dist=length(p);
 vec3 worldPos=p+eye;
 float roof=(1.-2.*textureLod(canopy,(worldPos.xy-vec2(0,32))/vec2(352,320)+.5,0.).r)*40.;
 float fade=(1.-smoothstep(span*.35,span*.5,length(p.xy)))*(1.-smoothstep(6.8,9.5,abs(p.z)))*smoothstep(.36,1.82,dist);
 fade*=smoothstep(max(0.,roof),max(0.,roof)+.18,worldPos.z);
 vec3 col=season==0?mix(vec3(1.,.69,.66),vec3(1.,.968,.866),f):season==1?vec3(1.,.906,.53):season==2?mix(vec3(.63,.205,.038),vec3(1.,.719,.16),f):vec3(.973,.992,1.);
 tint=vec4(col,fade*(season==1?.46:.86));
 angle=vec2(cos(wave*2.42),sin(wave*2.42));
 float scale=season==3?.047:season==2?.108:season==1?.021:.066;
 gl_PointSize=clamp(screenH*proj.y*.5*scale*speed/max(.3,q.z),1.28,26.);
 gl_Position=vec4(q.xy*proj,1.00012*q.z-.09,q.z);
 if(fade<.01||q.z<.15)gl_Position=vec4(2,2,2,1);
}`;
const bianWeatherFS=`#version 300 es
precision highp float;
precision highp int;
uniform int season;
in vec4 tint;
in vec2 angle;
out vec4 result;
void main(){
 vec2 p=gl_PointCoord*2.-1.;
 vec2 t=mat2(angle.x,angle.y,-angle.y,angle.x)*p;
 if(season==0||season==2)t.x*=1.64+.81*abs(angle.y);
 float r=dot(t,t);
 float f=1.-smoothstep(season==3?.04:.26,.97,r);
 result=vec4(tint.rgb,tint.a*f);
}`;
// New growth attached to sampled vertices of the actual willow branches.
// Each instance is a sprig of five individual tapered, wind-driven blades.
const sprigVS=`#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 shape;
layout(location=1) in vec3 origin;
uniform vec3 eye;
uniform mat3 axes;
uniform vec2 proj;
uniform float time,mirror;
`+bianSpace+`
out vec3 wp;
flat out vec4 c;
float randS(vec2 p){
 vec3 a=fract(p.xyx*vec3(.1041,.101,.0993));
 a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);
}
void main(){
 vec3 p=origin;
 float r=randS(p.xy+vec2(.31,1.7)*p.z);
 float t=randS(p.yz*vec2(1.3,1.06)+shape.x);
 float twig=sin(p.x*.43+p.z*.2)+sin(p.y*.58);
 bool blossom=season==0&&twig>.72&&r>.15;
 float phase=.61*p.x+.72*p.y+1.74*time;
 p.xy+=vec2(.03,.014)*clamp((p.z-2.25)*.39,0.,2.)*(sin(phase)+.39*sin(2.76*phase+time)+.13*sin(p.z*3.1+3.2*time));
 float a=r*6.283+shape.x*(blossom?1.257:2.39996);
 vec3 axis=vec3(cos(a),sin(a),0.);
 float flutter=sin(phase*2.7+a*.79);
 float len=(blossom?.083:season==1?.235:season==2?.171:.154)*(.67+.68*r);
 float width=blossom?.54:.171+.065*t;
 vec3 bend=axis*(.66+.24*t);
 bend.z=(blossom?.83*t-.3:-.52-.33*t)+.156*flutter;
 vec3 edge=vec3(-axis.y,axis.x,.32*flutter);
 wp=p+len*(shape.y*bend+shape.z*width*edge);
 vec3 q=(wp*vec3(1,1,mirror)-eye)*axes;
 gl_Position=vec4(q.xy*proj,1.00012*q.z-.09,q.z);
 vec3 lo=season==0?vec3(.21,.36,.093):season==1?vec3(.079,.216,.072):vec3(.56,.175,.031);
 vec3 hi=season==0?vec3(.57,.68,.245):season==1?vec3(.38,.59,.135):vec3(.944,.571,.074);
 if(blossom){lo=vec3(.935,.443,.511);hi=vec3(1.,.928,.844);}
 c=vec4(mix(lo,hi,.53*t+.47*r),blossom?13.:14.);
}`;
const sprigFS=shared+`
in vec3 wp;
flat in vec4 c;
void main(){
 vec3 n=normalize(cross(dFdx(wp),dFdy(wp)));
 vec3 v=wp-eye*vec3(1.,1.,mirror);
 vec3 color=c.rgb*c.rgb;
 float nl=abs(dot(n,light));
 float skyAccess=smoothstep(2.5,8.7,wp.z);
 float directHit=texture(shades,.5+.5*shadepos(wp+vec3(0,0,.081))-vec3(0,0,.00008));
 vec3 radiance=color*(up*(.57+.42*skyAccess)+direct*(.13+.66*nl)*directHit);
 result=vec4(film(air(radiance,v,wp.z)),1.);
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
  ['shades','reflection','wood','earth','wall','canopy','beauty','sceneDepth'].forEach((k,i)=>{if(u[k])G.uniform1i(u[k],i)});
  return {p,u};
 }
 const main=program(vs,fs),shadow=program(shadowVS,shadowFS),sky=program(skyVS,skyFS),river=program(skyVS,riverFS),pick=program(vs,pickFS);
 const mobile=matchMedia('(pointer:coarse)').matches||innerWidth<760;
 const limit=G.getParameter(G.MAX_TEXTURE_SIZE);
 const res=Math.min(limit,mobile?2048:4096);
 const cells=[];
 const weather=program(bianWeatherVS,bianWeatherFS),sprig=program(sprigVS,sprigFS);
 const blade=G.createBuffer();G.bindBuffer(G.ARRAY_BUFFER,blade);
 const bladeForm=[];
 for(let i=0;i<5;i++)for(let [x,y] of [[0,0],[.43,-1],[1,0],[0,0],[1,0],[.43,1]])bladeForm.push(i,x,y);
 G.bufferData(G.ARRAY_BUFFER,new Float32Array(bladeForm),G.STATIC_DRAW);
 const foliage=[];
 const roofs=Math.min(limit,mobile?1024:2048);
 let season=0,actor=null,skyDirty=true,overhead=false,stamp=-5,index=0;
 const pulses=new Float32Array(24);
 for(let j=2;j<24;j+=4)pulses[j]=-10;
 function tex(n,repeat=false){
   const t=G.createTexture();bind(n,t);
   for(let par of [G.TEXTURE_MIN_FILTER,G.TEXTURE_MAG_FILTER])G.texParameteri(G.TEXTURE_2D,par,G.LINEAR);
   if(!repeat)for(let par of [G.TEXTURE_WRAP_S,G.TEXTURE_WRAP_T])G.texParameteri(G.TEXTURE_2D,par,G.CLAMP_TO_EDGE);
   return t;
 }
 const canopy=tex(5);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MIN_FILTER,G.NEAREST);
 G.texParameteri(G.TEXTURE_2D,G.TEXTURE_MAG_FILTER,G.NEAREST);
 G.texImage2D(G.TEXTURE_2D,0,G.DEPTH_COMPONENT24,roofs,roofs,0,G.DEPTH_COMPONENT,G.UNSIGNED_INT,null);
 const roofFB=G.createFramebuffer();
 G.bindFramebuffer(G.FRAMEBUFFER,roofFB);
 G.framebufferTexture2D(G.FRAMEBUFFER,G.DEPTH_ATTACHMENT,G.TEXTURE_2D,canopy,0);
 G.drawBuffers([G.NONE]);G.readBuffer(G.NONE);
 if(G.checkFramebufferStatus(G.FRAMEBUFFER)!==G.FRAMEBUFFER_COMPLETE)throw Error('屋面缓冲不可用');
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
  const env=bianLight[season];
  for(const k of ['light','side','direct','up','horizon','zenith'])if(u[k])G.uniform3fv(u[k],env[k]);
  if(u.season)G.uniform1i(u.season,season);
  if(u.fog)G.uniform1f(u.fog,env.fog);
  if(u.overhead)G.uniform1f(u.overhead,overhead?1:0);
  if(u.screenH)G.uniform1f(u.screenH,h);
  if(u.visitor)G.uniform4f(u.visitor,actor?.x??-1000,actor?.y??0,actor?.z??0,actor?.swimming?1:0);
  if(u.velocity)G.uniform4f(u.velocity,actor?.vx??0,actor?.vy??0,actor?.vz??0,actor?.visible&&!actor?.swimming?1:0);
  if(u.swells)G.uniform4fv(u.swells,pulses);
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
  if(season!==3&&(m>0||!mobile)){
   use(sprig,cam,m,t);
   const distance=m<0?69:mobile?77:109;
   for(const item of foliage){
    if(item.level>level)continue;
    const d=cam.axes,x=item.x-cam.eye[0],y=item.y-cam.eye[1];
    if(x*x+y*y>distance*distance||x*d[6]+y*d[7]+(6*m-cam.eye[2])*d[8]<-24)continue;
    G.bindVertexArray(item.va);
    G.drawArraysInstanced(G.TRIANGLES,0,season===1||season===0?30:18,item.count);
   }
   G.bindVertexArray(null);
  }
  use(sky,cam,m,t);G.drawArrays(G.TRIANGLES,0,3);
  if(m>0){
   use(river,cam,1,t);G.drawArrays(G.TRIANGLES,0,3);
   cam.drawHero?.(G,cam,t,season,actor);
   G.bindVertexArray(null);
   use(weather,cam,1,t);
   G.enable(G.BLEND);G.blendFunc(G.SRC_ALPHA,G.ONE_MINUS_SRC_ALPHA);G.depthMask(false);
   G.drawArrays(G.POINTS,0,[720,420,610,3630][season]);
   G.disable(G.BLEND);G.depthMask(true);
  }
 }
 function frame(cam,t,moving=false,hd=true,scale=1,nextSeason=0,nextActor=null){
  if(season!==nextSeason){season=nextSeason&3;dirty=true;mirrorTime=-10}
  actor=nextActor;
  if(actor?.swimming && (t-stamp>.379||t<stamp)){
   stamp=t;
   pulses.set([actor.x,actor.y,t,.51+.44*Math.min(1,Math.hypot(actor.vx||0,actor.vy||0))],4*index);
   index=(index+1)%6;
  }
  resize(scale);active={cam,t};
  if(skyDirty){
    G.bindFramebuffer(G.FRAMEBUFFER,roofFB);G.viewport(0,0,roofs,roofs);G.clear(G.DEPTH_BUFFER_BIT);
    overhead=true;draw(null,1,0,shadow,1);overhead=false;skyDirty=false;
  }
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
     const b=G.createBuffer();G.bindBuffer(kind,b);G.bufferData(kind,data,G.STATIC_DRAW);return data;
   }
   while(off<ab.byteLength){
     const [nv,n]=new Uint32Array(ab,off,2);
     const [x,y,z,X,Y,Z]=new Float32Array(ab,off+8,6);off+=32;
     if(!nv||!n||off+16*nv+4*n>ab.byteLength)throw Error('分区格式不符');
     const va=G.createVertexArray();G.bindVertexArray(va);const vertices=buffer(nv,4,G.ARRAY_BUFFER);
     G.enableVertexAttribArray(0);G.vertexAttribIPointer(0,4,G.INT,16,0);
     buffer(n,1,G.ELEMENT_ARRAY_BUFFER);G.bindVertexArray(null);
     if(level===0||level===1){
       const buds=[];
       const stride=mobile?25:14;
       for(let j=0;j<vertices.length;j+=stride*4){
         const id=vertices[j+3]&255;
         if(id>=126&&id<=141&&vertices[j+2]>2500)
           buds.push(vertices[j]/1024,vertices[j+1]/1024,vertices[j+2]/1024);
       }
       if(buds.length){
        const vao=G.createVertexArray();
        G.bindVertexArray(vao);G.bindBuffer(G.ARRAY_BUFFER,blade);
        G.enableVertexAttribArray(0);G.vertexAttribPointer(0,3,G.FLOAT,false,12,0);
        G.bindBuffer(G.ARRAY_BUFFER,G.createBuffer());G.bufferData(G.ARRAY_BUFFER,new Float32Array(buds),G.STATIC_DRAW);
        G.enableVertexAttribArray(1);G.vertexAttribPointer(1,3,G.FLOAT,false,12,0);G.vertexAttribDivisor(1,1);
        G.bindVertexArray(null);
        foliage.push({va:vao,level,x:(x+X)/2,y:(y+Y)/2,count:buds.length/3});
       }
     }
     cells.push({va,n,x:(x+X)/2,y:(y+Y)/2,z:(z+Z)/2,r:Math.hypot(X-x,Y-y,Z-z)*.5+.6,level});
     if(performance.now()-last>18){progress(off/ab.byteLength);await new Promise(requestAnimationFrame);last=performance.now()}
   }
   dirty=true;skyDirty=true;mirrorTime=-10;
 }
 return {frame,hit,load,mobile};
}
