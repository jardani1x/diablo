// Shared GLSL. Every surface in the game is lit by the same three things:
//  1. one shadow-casting key light (moon outdoors, your lantern underground, the sun during a Dawn)
//  2. the light field: a world-space texture holding the colour and mean direction of every other light
//  3. hemispheric ambient, whose *lower* half is warm, because the ground is.
export const UNI = /* glsl */`
uniform sampler2D uLF; uniform sampler2D uLD; uniform sampler2D uVis; uniform vec4 uRect;
uniform vec3 uAmbUp; uniform vec3 uAmbDn; uniform vec3 uKeyPos; uniform vec3 uKeyDir; uniform vec3 uKeyCol; uniform float uKeyRange; uniform float uKeySpot;
uniform mat4 uShM; uniform highp sampler2DShadow uShT; uniform vec2 uShS; uniform vec3 uCam; uniform float uTime; uniform float uMinVis; uniform sampler2D uGrunge; uniform float uWet;
`;
export const NOISE = /* glsl */`
float h12(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h12(i),h12(i+vec2(1,0)),f.x),mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),f.x),f.y); }
float fb(vec2 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.03+17.; a*=.5; } return s; }
`;
export const LIGHT = /* glsl */`
vec2 lfUV(vec2 xz){ return (xz-uRect.xy)*uRect.zw; }
float keyShadow(vec3 W, vec3 N){
  vec3 L = uKeySpot>.5 ? normalize(uKeyPos-W) : uKeyDir; float nl=clamp(dot(N,L),0.,1.);
  vec4 c = uShM*vec4(W+N*(.035+.05*(1.-nl)),1.); if(c.w<=0.) return 1.; vec3 p=c.xyz/c.w*.5+.5; if(p.x<.002||p.y<.002||p.x>.998||p.y>.998||p.z>1.) return uKeySpot>.5?0.:1.;
  float a=h12(gl_FragCoord.xy)*6.2831; float s=0.; p.z-=.0006;
  for(int i=0;i<SHADOW_TAPS;i++){ float r=sqrt((float(i)+.5)/float(SHADOW_TAPS)); float t=a+float(i)*2.39996; s+=texture(uShT,vec3(p.xy+vec2(cos(t),sin(t))*r*uShS.x*uShS.y,p.z)); }
  return s/float(SHADOW_TAPS);
}
vec3 ggx(vec3 N, vec3 V, vec3 L, vec3 F0, float r){ vec3 H=normalize(V+L); float a=r*r; float nh=clamp(dot(N,H),0.,1.); float d=nh*nh*(a*a-1.)+1.; float D=a*a/(3.1416*d*d); return F0*min(D*(.25*r+.25)*clamp(dot(N,L),0.,1.),1.7); }
struct Surf { vec3 alb; float ao; vec3 N; float rough; float metal; float glow; };
/* base: world xz used for the light field lookup */
vec3 shade(Surf s, vec3 W, vec3 V, vec2 base, float hAtt, float wrap){
  vec3 F0=mix(vec3(.04),s.alb,s.metal); vec3 dif=s.alb*(1.-s.metal); vec3 col=vec3(0.);
  vec3 L; float at=1.; if(uKeySpot>.5){ vec3 d=uKeyPos-W; float l=length(d); L=d/l; float q=clamp(1.-pow(l/uKeyRange,2.),0.,1.); at=q*q/(1.+.022*l*l); } else L=uKeyDir;
  float nl=dot(s.N,L); float sh=keyShadow(W,s.N); vec3 kc=uKeyCol*at*sh; col+=kc*(dif*clamp((nl+wrap)/(1.+wrap),0.,1.)+ggx(s.N,V,L,F0,s.rough))*mix(1.,s.ao,.45);
  vec2 uv=lfUV(base+s.N.xz*.42); vec3 lc=texture(uLF,uv).rgb; vec4 ld=texture(uLD,uv); vec3 d=vec3(ld.x,ld.z*.9+.02*ld.w,ld.y)/max(ld.w,1e-3); float dl=length(d); vec3 L2=dl>1e-3?d/dl:vec3(0.,1.,0.); float foc=clamp(dl*1.35,0.,1.);
  float n2=dot(s.N,L2); float w2=mix(.9,.28,foc); float df=clamp((n2+w2)/(1.+w2),0.,1.); col+=lc*hAtt*(dif*df+ggx(s.N,V,L2,F0,max(s.rough,.3))*foc)*mix(1.,s.ao,.6);
  float up=s.N.y*.5+.5; vec3 amb=mix(uAmbDn,uAmbUp,up)+lc*.10; vec3 R=reflect(-V,s.N); float rl=dot(R,L2)*.5+.5; float band=smoothstep(-.35,.55,R.y); vec3 env=mix(uAmbDn,uAmbUp,band)*(1.6-s.rough)*mix(1.,.25+1.5*band*band,s.metal)+lc*(1.-s.rough)*rl*rl*rl*mix(.45,1.1,s.metal); col+=(amb*dif+env*F0*2.)*s.ao;
  return col;
}
float visAt(vec2 xz){ return mix(uMinVis,1.,texture(uVis,lfUV(xz)).r); }
`;
/** Bump from a scalar height using screen derivatives. */
export const BUMP = /* glsl */`
vec3 bump(vec3 W, vec3 N, float h, float k){ vec3 sx=dFdx(W), sy=dFdy(W); vec3 r1=cross(sy,N), r2=cross(N,sx); float det=dot(sx,r1); vec3 g=sign(det)*(dFdx(h)*r1+dFdy(h)*r2)*k; vec3 q=abs(det)*N-g; float l=dot(q,q); return l>1e-24?q*inversesqrt(l):N; }
vec4 tri(sampler2D t, vec3 p, vec3 n, float s){ vec3 b=pow(abs(n),vec3(4.)); b/=b.x+b.y+b.z; return texture(t,p.zy*s)*b.x+texture(t,p.xz*s)*b.y+texture(t,p.xy*s)*b.z; }
`;
