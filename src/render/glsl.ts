// Shared GLSL. Every surface in the game is lit by the same three things:
//  1. one shadow-casting key light (moon outdoors, your lantern underground, the sun during a Dawn)
//  2. the light field: a world-space texture holding the colour and mean direction of every other light
//  3. hemispheric ambient, whose *lower* half is warm, because the ground is.
export const UNI = /* glsl */ `
uniform sampler2D uLF; uniform sampler2D uLD; uniform sampler2D uVis; uniform vec4 uRect;
uniform vec3 uAmbUp; uniform vec3 uAmbDn; uniform vec3 uKeyPos; uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform float uKeyRange; uniform float uKeySpot;
uniform mat4 uShM; uniform highp sampler2DShadow uShT; uniform vec2 uShS; uniform vec3 uCam; uniform float uTime; uniform float uMinVis; uniform sampler2D uGrunge; uniform float uWet; uniform sampler2D uEnv; uniform float uEnvK;
`;
export const NOISE = /* glsl */ `
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;
export const LIGHT = /* glsl */ `
vec2 lfUV(vec2 xz){ return (xz-uRect.xy)*uRect.zw; }
float keyShadow(vec3 W, vec3 N){
  vec3 L = uKeySpot>.5 ? normalize(uKeyPos-W) : uKeyDir; float nl=clamp(dot(N,L),0.,1.);
  vec4 c = uShM*vec4(W+N*(.035+.05*(1.-nl)),1.); if(c.w<=0.) return 1.; vec3 p=c.xyz/c.w*.5+.5; if(p.x<.002||p.y<.002||p.x>.998||p.y>.998||p.z>1.) return uKeySpot>.5?0.:1.;
  float a=h12(gl_FragCoord.xy)*6.2831; float s=0.; p.z-=.0006;
  for(int i=0;i<SHADOW_TAPS;i++){ float r=sqrt((float(i)+.5)/float(SHADOW_TAPS)); float t=a+float(i)*2.39996; s+=texture(uShT,vec3(p.xy+vec2(cos(t),sin(t))*r*uShS.x*uShS.y,p.z)); }
  return s/float(SHADOW_TAPS);
}
/* Trowbridge-Reitz with Smith shadowing and Schlick's rise at the rim, on the scale the diffuse light uses (which leaves out the pi) */
vec3 ggx(vec3 N, vec3 V, vec3 L, vec3 F0, float r){ vec3 H=normalize(V+L); float a=max(r*r,.012), nh=clamp(dot(N,H),0.,1.), nl=clamp(dot(N,L),0.,1.), nv=clamp(dot(N,V),.04,1.), vh=clamp(dot(V,H),0.,1.); float d=nh*nh*(a*a-1.)+1.; float D=a*a/(d*d); float G=.5/mix(2.*nl*nv,nl+nv,a); vec3 F=F0+(1.-F0)*pow(1.-vh,5.); return F*min(D*G*nl,7.); }
struct Surf { vec3 alb; float ao; vec3 N; float rough; float metal; float glow; };
/* base: world xz used for the light field lookup */
vec3 shade(Surf s, vec3 W, vec3 V, vec2 base, float hAtt, float wrap){
  vec3 F0=mix(vec3(.04),s.alb,s.metal); vec3 dif=s.alb*(1.-s.metal); vec3 col=vec3(0.);
  vec3 L; float at=1.; if(uKeySpot>.5){ vec3 d=uKeyPos-W; float l=length(d); L=d/l; float q=clamp(1.-pow(l/uKeyRange,2.),0.,1.); at=q*q/(1.+.022*l*l); } else L=uKeyDir;
  float nl=dot(s.N,L); float sh=keyShadow(W,s.N); vec3 kc=uKeyCol*at*sh; col+=kc*(dif*clamp((nl+wrap)/(1.+wrap),0.,1.)+ggx(s.N,V,L,F0,s.rough))*mix(1.,s.ao,.45);
  vec2 uv=lfUV(base+s.N.xz*.42); vec3 lc=texture(uLF,uv).rgb*(uKeySpot>.5?mix(.8,1.,sh):mix(.62,1.,sh)); vec4 ld=texture(uLD,uv); vec3 d=vec3(ld.x,ld.z*.6+.02*ld.w,ld.y)/max(ld.w,1e-3); float dl=length(d); vec3 L2=dl>1e-3?d/dl:vec3(0.,1.,0.); float foc=clamp(dl*1.35,0.,1.);
  float n2=dot(s.N,L2); float w2=mix(.55,.1,foc); float df=clamp((n2+w2)/(1.+w2),0.,1.); col+=lc*hAtt*(dif*df+ggx(s.N,V,L2,F0,max(s.rough,.3))*foc)*mix(1.,s.ao,.6);
  float up=s.N.y*.5+.5; vec3 amb=mix(uAmbDn,uAmbUp,up)+lc*.10; vec3 R=reflect(-V,s.N); float rl=dot(R,L2)*.5+.5, nv=clamp(dot(s.N,V),0.,1.);
  /* what it mirrors: a small picture of a night with a fire in it, blurred as the surface is rough. Red is sky, green is flame */
  vec4 e=textureLod(uEnv,vec2(atan(R.z,R.x)*.15915+.5,acos(clamp(R.y,-1.,1.))*.31831),s.rough*5.5); vec3 env=mix(uAmbDn,uAmbUp,smoothstep(-.3,.4,R.y))*(e.r*3.2*uEnvK)+lc*(e.g*1.9+.22*rl*rl*rl); vec3 Fr=F0+(max(vec3(1.-s.rough),F0)-F0)*pow(1.-nv,5.); float so=clamp(pow(nv+s.ao,exp2(-16.*s.rough-1.))-1.+s.ao,0.,1.);
#ifdef PERSON
  /* people are never left quite in the dark: a little cool light from above and behind the watcher */
  amb+=vec3(.040,.046,.058)*(.55+.45*up)+uAmbUp*.5; env+=vec3(.030,.036,.048)*smoothstep(-.2,.6,R.y);
#endif
  col+=amb*dif*s.ao+env*Fr*so;
  return col;
}
float visAt(vec2 xz){ return mix(uMinVis,1.,texture(uLF,lfUV(xz)).a); }
`;
/** Bump from a scalar height using screen derivatives. */
export const BUMP = /* glsl */ `
vec3 bump(vec3 W, vec3 N, float h, float k){ vec3 sx=dFdx(W), sy=dFdy(W); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*k; vec3 q=abs(det)*N-g; float l=dot(q,q); return l>1e-24?q*inversesqrt(l):N; }
vec3 bumpD(vec3 W, vec3 N, float hx, float hy){ vec3 sx=dFdx(W), sy=dFdy(W); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); vec3 q=abs(det)*N-sign(det)*(hx*r1+hy*r2); float l=dot(q,q); return l>1e-24?q*inversesqrt(l):N; }
vec4 tri(sampler2D t, vec3 p, vec3 n, float s){ vec3 b=pow(abs(n),vec3(4.)); b/=b.x+b.y+b.z; return texture(t,p.zy*s)*b.x+texture(t,p.xz*s)*b.y+texture(t,p.xy*s)*b.z; }
`;
/** The sixteen stuffs made in Blender (tools/blender/stuffs.py), laid on from three sides. Needs the point and the normal in the space the thing was modelled in, in metres. */
export const STUFF = /* glsl */ `
precision highp sampler2DArray; uniform sampler2DArray uStA, uStN;
const float ST[16]=float[16](1.,.8,.3,.62,.42,.5,.42,.5,1.25,.7,1.9,1.1,.95,.8,1.1,2.4); /* metres to one picture */
const float SK[16]=float[16](.8,.75,1.,1.1,1.,.9,1.,1.,1.1,1.,1.15,1.1,1.,.8,1.,1.); /* how deep */
struct Det { vec3 tint; float h; vec3 g; float rough; float ao; };
void side(vec2 u, vec2 ux, vec2 uy, float l, float w, inout vec4 A, inout vec2 r, out vec2 e){ A+=w*textureGrad(uStA,vec3(u,l),ux,uy); vec4 q=textureGrad(uStN,vec3(u,l),ux,uy); vec2 n=q.xy*2.-1.; e=-n/max(sqrt(max(1.-dot(n,n),0.)),.3)*w; r+=w*q.zw; }
/* grain runs up a thing, or along x (32) or z (64) */
vec3 turn(vec3 v, float a){ return a<.5?v:a<1.5?v.yxz:v.xzy; }
Det stuff(vec3 p, vec3 n, float kind, vec3 px, vec3 py){ float tu=floor(kind/32.); kind-=tu*32.; p=turn(p,tu); n=turn(n,tu); px=turn(px,tu); py=turn(py,tu);
  int k=clamp(int(kind+.5),0,15); float s=1./ST[k], l=float(k); p*=s; px*=s; py*=s; vec3 b=pow(abs(n),vec3(5.)); b/=b.x+b.y+b.z; b=max(b-.07,0.); b/=b.x+b.y+b.z;
  vec4 A=vec4(0.); vec2 r=vec2(0.), e; vec3 g=vec3(0.);
  if(b.x>0.){ side(p.zy+.31,px.zy,py.zy,l,b.x,A,r,e); g.zy+=e; } if(b.y>0.){ side(p.xz+.17,px.xz,py.xz,l,b.y,A,r,e); g.xz+=e; } if(b.z>0.){ side(p.xy,px.xy,py.xy,l,b.z,A,r,e); g.xy+=e; }
  return Det(pow(A.rgb,vec3(2.2))*4.,A.a,turn(g*SK[k],tu),r.x,r.y); }
`;
/** Rime on everything outside the warm circle (xy: middle, z: radius, w: how much; 0 where no frost lies). It is thickest where it stops, thinner and patchier far off. */
export const RIME = /* glsl */ `
uniform vec4 uWarm;
float rime(vec2 p, float n, float f){ if(uWarm.w<=0.) return 0.; float d=distance(p,uWarm.xy)-uWarm.z+(n-.5)*1.3; float far=smoothstep(3.,30.,d); return uWarm.w*smoothstep(-.12,.4,d)*mix(1.,smoothstep(.42,.72,n+(f-.5)*.3)*.75,far); }
const vec3 RIMEC=vec3(.27,.32,.41);
`;
