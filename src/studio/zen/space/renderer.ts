/**
 * Space scene renderer: the galaxy wallpaper drawn from particles with raw WebGL2 (no Three.js, no
 * polygons). Every part is soft points ("splats") added up in high dynamic range, then bloom and a
 * film grade, the way Flint Engine's Ley Lands is lit. See docs/plans/particle-galaxy.md.
 *
 *  - spiral galaxy: stars on real orbits (inner ones faster) light up as they pass through the pink
 *    arms (a density wave), with gas streaming in along the arms, a bulge and a jet
 *  - smoke: a GPU simulation (transform feedback); puffs leave small sources and ride a curl-noise
 *    flow, so the gas river and the nebula really trail
 *  - meteors: a hot head, a streak, a lingering train and embers that cool from white to pink
 *  - black hole: a Doppler-bright accretion disc whose far side a lens pass bends over the shadow
 *  - eclipsed planet, its moon and a dark world: discs with a backlit atmosphere rim
 *  - asteroids: faceted rocks made of opaque splats, lit by the galaxy
 *
 * Cost: the deep sky is drawn at half size every couple of seconds and reused, smoke puffs draw at
 * half size, rock points facing away are skipped, and the whole scene draws below screen size
 * (QUALITY.scale) with the runner's frame cap on top. Loaded with `import()` only when shown.
 */
const TAU = Math.PI * 2;
type V3 = [number, number, number];
const FOV = 38;
const TANH = Math.tan((FOV * Math.PI) / 360);
const DIST = 12;
const ASPECT = 16 / 9;

export type SpaceQuality = "low" | "balanced" | "high";

export interface SpaceOptions {
  /** 0 to 2: how fast everything moves. */
  motion: number;
  /** 0 to 2: how many meteors fall. */
  meteors: number;
  /** 0 or 1: stars twinkle. */
  stars: number;
  /** Brightness of the whole scene before the film curve. */
  exposure: number;
  /** How much the brightest parts glow. */
  bloom: number;
}

export const DEFAULT_SPACE: SpaceOptions = { motion: 1, meteors: 1, stars: 1, exposure: 0.9, bloom: 0.3 };

export interface SpaceRendererOptions {
  quality?: SpaceQuality;
  /** Keep the last frame readable (thumbnails and screenshots). */
  preserve?: boolean;
}

export const QUALITY: Record<SpaceQuality, { scale: number; gal: number; smoke: number; stars: number; rock: number; bloom: number }> = {
  low: { scale: 0.5, gal: 45000, smoke: 5000, stars: 2500, rock: 0.55, bloom: 4 },
  balanced: { scale: 0.7, gal: 110000, smoke: 11000, stars: 5000, rock: 1, bloom: 5 },
  high: { scale: 1, gal: 200000, smoke: 18000, stars: 8000, rock: 1.5, bloom: 6 },
};

/** World point that lands at screen (sx, sy) in -1..1 (16:9 frame) at depth z. */
export function P(sx: number, sy: number, z: number): V3 {
  const d = DIST - z;
  return [sx * TANH * ASPECT * d, sy * TANH * d, z];
}

function rng(a: number): () => number {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const gauss = (r: () => number) => {
  const u = Math.max(1e-9, r()), v = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
};
const norm = (v: number[]): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a: number[], b: number[]): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** 3x3 rotation (column-major) from position angle `pa` (about z) after inclination `inc` (about x). */
function discBasis(inc: number, pa: number) {
  const ci = Math.cos(inc), si = Math.sin(inc), cp = Math.cos(pa), sp = Math.sin(pa);
  // Rz(pa) * Rx(inc)
  const X = [cp, sp, 0];
  const Y = [-sp * ci, cp * ci, si];
  const Z = [sp * si, -cp * si, ci];
  return new Float32Array([...X, ...Y, ...Z]);
}

/* ---------------------------------------------------------------- layout */
const GAL = { c: P(0.02, 0.12, 0), R: 1.95, inc: 0.6, pa: 0.36 };
const BH = { c: P(-0.83, 0.71, -5), R: 1.25, inc: 0.2, pa: 0.46, shadow: 0.27 };
const PLANET = { c: P(-0.38, 0.72, -4), r: 1.08 };
const DARKWORLD = { c: P(0.44, -0.33, -2), r: 0.36 };

/* ---------------------------------------------------------------- shaders */
const H = `#version 300 es
precision highp float;precision highp int;
#define TAU 6.2831853
`;
const NOISE = `
float hash1(float n){return fract(sin(n)*43758.5453123);}
vec3 hash3(vec3 p){p=vec3(dot(p,vec3(127.1,311.7,74.7)),dot(p,vec3(269.5,183.3,246.1)),dot(p,vec3(113.5,271.9,124.6)));return fract(sin(p)*43758.5453123)*2.-1.;}
float gnoise(vec3 p){vec3 i=floor(p),f=fract(p),u=f*f*(3.-2.*f);
 return mix(mix(mix(dot(hash3(i),f),dot(hash3(i+vec3(1,0,0)),f-vec3(1,0,0)),u.x),mix(dot(hash3(i+vec3(0,1,0)),f-vec3(0,1,0)),dot(hash3(i+vec3(1,1,0)),f-vec3(1,1,0)),u.x),u.y),
  mix(mix(dot(hash3(i+vec3(0,0,1)),f-vec3(0,0,1)),dot(hash3(i+vec3(1,0,1)),f-vec3(1,0,1)),u.x),mix(dot(hash3(i+vec3(0,1,1)),f-vec3(0,1,1)),dot(hash3(i+vec3(1,1,1)),f-vec3(1,1,1)),u.x),u.y),u.z);}
`;
const FS_V = H + `out vec2 vU;void main(){vec2 p=vec2(float(gl_VertexID&1)*4.-1.,float(gl_VertexID>>1)*4.-1.);vU=p;gl_Position=vec4(p,0.,1.);}`;

/* point size with energy kept for sub-pixel points; returns brightness factor */
const PSIZE = `
uniform float uPx,uMaxPt;
float psize(float worldSize,float w){float s=worldSize*uPx/max(w,.05);float k=1.;if(s<1.6){k=(s*s)/(1.6*1.6);s=1.6;}gl_PointSize=min(s,uMaxPt);return k;}
`;

/* Splat fragment: mode 0 = star-like core+halo, 1 = sparkle cross, 2 = soft gaussian puff */
const SPLAT_F = H + `in vec4 vC;in float vM;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a;
 if(vM<.5)a=exp(-r*7.)*.75+exp(-r*36.)*1.4;
 else if(vM<1.5){float x=abs(q.x),y=abs(q.y);a=(exp(-x*26.)*exp(-y*2.6)+exp(-y*26.)*exp(-x*2.6))*.9+exp(-r*40.)*2.2;a*=1.-r;}
 else a=exp(-r*4.2)*(1.-r);
 o=vec4(vC.rgb*a,1.);}`;

const SKY_F = H + NOISE + `in vec2 vU;out vec4 o;uniform vec2 uGal,uBH,uNeb,uAsp;uniform float uT;
float fbm(vec3 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*gnoise(p);p=p*2.03+vec3(1.7,9.2,4.1);a*=.5;}return s;}
void main(){vec2 p=vU*uAsp;
 vec3 c=mix(vec3(.0035,.004,.016),vec3(.012,.006,.03),smoothstep(-1.2,1.,vU.y*.6-vU.x*.3));
 float d=fbm(vec3(p*1.3,uT*.004))*.5+.5,d2=fbm(vec3(p*3.1+7.,uT*.006))*.5+.5;
 c+=vec3(.007,.005,.022)*smoothstep(.45,.85,d)+vec3(.008,.004,.016)*smoothstep(.55,.9,d2)*d;
 vec2 g=(vU-uGal)*uAsp;c+=vec3(.03,.006,.03)*exp(-dot(g,g)*6.)+vec3(.006,.002,.01)*exp(-dot(g,g)*1.2);
 vec2 b=(vU-uBH)*uAsp;c+=vec3(.05,.018,.004)*exp(-dot(b,b)*9.)+vec3(.012,.004,.001)*exp(-dot(b,b)*2.);
 vec2 n=(vU-uNeb)*uAsp*vec2(.7,1.);c+=vec3(.008,.009,.03)*exp(-dot(n,n)*1.2);
 o=vec4(c,1.);}`;

/* --- galaxy --- */
const GAL_V = H + PSIZE + `layout(location=0)in vec4 aA;layout(location=1)in vec4 aB;
uniform mat4 uVP;uniform mat3 uGR;uniform vec3 uGC;uniform float uT,uBr;out vec4 vC;out float vM;
vec3 discPal(float a,float s){
 vec3 c=mix(vec3(1.,.8,.92)*1.4,vec3(1.,.3,.74)*1.2,smoothstep(.04,.35,a));
 c=mix(c,vec3(.72,.14,.9),smoothstep(.5,1.1,a));
 c=mix(c,vec3(.38,.36,1.),smoothstep(1.1,1.9,a));
 return c*(.75+.5*s);}
float omega(float a){return TAU/(26.+150.*a);}
void main(){
 float a=aA.x,ph=aA.y,h=aA.z,ty=aA.w,sd=aB.x,sz=aB.z;float t=uT;vec3 lp;vec3 col;float br=uBr;vM=0.;
 float pat=t*TAU/420.;
 if(ty<1.5){
  float e=.3*smoothstep(.04,.45,a)-.08*smoothstep(1.,1.9,a)+aB.y;
  float th=a*2.35+pat;float f=ph+omega(a)*t;
  vec2 q=vec2(a*cos(f),a*(1.-e)*sin(f));float c=cos(th),s=sin(th);q=vec2(c*q.x-s*q.y,s*q.x+c*q.y);
  lp=vec3(q.x,h*(.04+.16*exp(-a*3.)),q.y);
  float pa=atan(q.y,q.x),aa=log(max(a,.06)/.16)*4.3+pat*1.4;
  float wv=.5+.5*cos(2.*(pa-aa));float arm=pow(wv,9.)*smoothstep(.1,.35,a);
  float lane=pow(.5+.5*cos(2.*(pa-aa+.42)),10.)*smoothstep(.2,.5,a);
  br*=clamp(a*2.2,.18,1.)*(1.-.75*lane);
  col=discPal(a,aB.w);col=mix(col,vec3(1.,.18,.62)*1.2,arm*.8);br*=.16+arm*1.9;
  if(ty>.5){col=vec3(1.,.35,.75)*2.6;br*=6.*arm;vM=2.;}
  else if(fract(sd*13.)>.93){vM=2.;col=mix(vec3(1.,.3,.75),vec3(.6,.25,1.),smoothstep(.6,1.6,a));br*=.05+arm*1.1;}
 }else if(ty<2.5){
  float f=ph+TAU/40.*t;vec3 d=normalize(vec3(cos(f)*aB.y,h,sin(f)*aB.y)+1e-4);lp=d*a;lp.y*=.62;
  col=mix(vec3(1.,.92,.96)*3.,vec3(1.,.35,.72),smoothstep(0.,.12,a));br*=.5;
 }else if(ty<3.5){
  float L=40.+25.*aB.y,k=fract(sd+t/L);float r=a*(1.-.7*k)+.1;
  float th=ph+log(r/.16)*4.3+pat*1.4+.15;
  vec3 side=vec3(-sin(th),0.,cos(th));lp=vec3(cos(th)*r,h*.03,sin(th)*r)+side*h*.05;
  col=mix(vec3(1.,.22,.66),vec3(1.,.55,.88),aB.w)*1.3;br*=sin(3.1416*k)*1.1;vM=aB.w>.8?0.:2.;
 }else{
  float L=5.5+3.*aB.y,k=fract(sd+t/L);float y=.12+k*(1.9+.6*aB.w);float rr=.012+k*k*.16;float an=ph+k*9.;
  lp=vec3(cos(an)*rr,y,sin(an)*rr);
  col=mix(vec3(1.,.85,1.)*2.6,vec3(.95,.25,.85),smoothstep(0.,.5,k));br*=pow(1.-k,1.4)*1.6;vM=2.;
 }
 vec3 w=uGC+uGR*lp;vec4 cp=uVP*vec4(w,1.);gl_Position=cp;
 br*=psize(vM>1.5&&ty<.5?sz*9.:sz,cp.w);vC=vec4(col*br,1.);}`;

/* --- stars and dust motes --- */
const STAR_V = H + PSIZE + `layout(location=0)in vec4 aA;layout(location=1)in vec4 aB;
uniform mat4 uVP;uniform float uT,uTw;out vec4 vC;out float vM;
vec3 temp(float k){return mix(mix(vec3(.6,.7,1.),vec3(1.,.95,1.),smoothstep(0.,.5,k)),vec3(1.,.65,.85),smoothstep(.6,1.,k));}
void main(){vec3 p=aA.xyz;float sd=aB.x;
 float tw=1.-uTw*.45*(.5+.5*sin(uT*(.7+sd*2.3)+sd*61.))*step(.3,fract(sd*7.));
 vec4 cp=uVP*vec4(p,1.);gl_Position=cp;vM=aB.z;
 float br=aB.w*tw*psize(aA.w,cp.w);vC=vec4(temp(aB.y)*br,1.);}`;

/* --- meteors (stateless) --- */
const MET_V = H + NOISE + PSIZE + `layout(location=0)in vec4 aA;
uniform mat4 uVP;uniform float uT,uAmt;out vec4 vC;out float vM;
float h(float n){return fract(sin(n*91.345+7.13)*43758.5453);}
void main(){float m=aA.x,kind=aA.y,i=aA.z,sd=aA.w;
 float C=5.+h(m)*7.;float tt=uT+h(m+3.)*C;float cyc=floor(tt/C);float tau=tt-cyc*C;float dur=1.9+h(m*7.+cyc)*1.2;
 float hc=h(m*13.+cyc*1.7);
 vec3 S=vec3(mix(-6.,6.,h(m*3.1+cyc*2.3)),mix(1.5,4.2,hc),mix(-1.,3.,h(cyc*5.1+m)));
 vec3 V=normalize(vec3(mix(.08,.45,h(cyc+m*9.)),-1.,mix(-.1,.25,h(cyc*3.+m))));float sp=3.+h(m+cyc*4.)*1.8;
 float on=step(m+.5,uAmt*4.+.01);
 vec3 pos;vec3 col;float br,ws;vM=0.;
 float life=smoothstep(0.,.25,tau)*(1.-smoothstep(dur*.75,dur,tau));
 if(kind<.5){pos=S+V*sp*tau;col=vec3(1.,.9,1.);br=7.*life;ws=.06;
 }else if(kind<1.5){float lag=i*.0045;float ta=tau-lag;pos=S+V*sp*max(ta,0.);float u=i/96.;
  col=mix(vec3(1.,.85,1.),mix(vec3(1.,.3,.75),vec3(.55,.25,1.),smoothstep(.35,1.,u)),smoothstep(0.,.25,u));
  br=4.*pow(1.-u,1.7)*life*step(0.,ta);ws=.035+u*.03;
 }else if(kind<2.5){float lag=i*.014;float ta=tau-lag;float u=i/40.;float age=lag;pos=S+V*sp*max(ta,0.)+vec3(gnoise(vec3(i*.3,m,cyc))*.15*u,gnoise(vec3(m,i*.3,cyc))*.1*u,0.);
  col=mix(vec3(.75,.35,1.),vec3(.35,.25,.9),u);br=.35*(1.-u)*smoothstep(0.,.3,tau)*(1.-smoothstep(dur,dur+1.8,tau))*step(0.,ta);ws=.12+u*.25;vM=2.;
 }else{float t0=sd*dur;float age=tau-t0;float L=.9+h(sd*31.)*1.;
  vec3 dv=normalize(hash3(vec3(sd*17.,m,cyc)))*.35;pos=S+V*sp*t0+(dv+V*sp*.25)*age+vec3(0.,-.12,0.)*age*age;
  float k=age/L;col=mix(mix(vec3(1.,.95,1.),vec3(1.,.4,.7),smoothstep(0.,.3,k)),vec3(.5,.15,.6),smoothstep(.3,1.,k));
  br=5.*(1.-k)*step(0.,age)*step(age,L)*(.6+.4*sin(age*40.+sd*90.));ws=.026;
 }
 vec4 cp=uVP*vec4(pos,1.);gl_Position=cp;br*=on*psize(ws,cp.w);vC=vec4(col*br,1.);}`;

/* --- black hole accretion disc --- */
const BHD_V = H + PSIZE + `layout(location=0)in vec4 aA;
uniform mat4 uVP;uniform mat3 uBR;uniform vec3 uBC,uCam;uniform float uT,uSide,uBr;out vec4 vC;out float vM;
void main(){float r=aA.x,ph=aA.y,hh=aA.z,sd=aA.w;vM=0.;
 float om=1.25/pow(r,1.5);float f=ph+om*uT;vec3 lp=vec3(cos(f)*r,hh,sin(f)*r);
 vec3 w=uBC+uBR*lp;vec3 tv=uBR*vec3(-sin(f),0.,cos(f));
 float side=dot(w-uBC,normalize(uCam-uBC));
 float dop=dot(tv,normalize(uCam-w));float beam=pow(1.+.55*dop,3.);
 float x=clamp((r-.36)/.9,0.,1.);
 vec3 col=mix(vec3(1.,.88,.62)*3.2,vec3(1.,.42,.1)*1.4,smoothstep(0.,.35,x));col=mix(col,vec3(.55,.1,.04),smoothstep(.45,1.,x));
 float br=uBr*beam*(.55+.45*sin(f*3.+sd*40.+uT*.3));
 if(sd>.985){vM=2.;br*=.12;col=vec3(1.,.45,.15);}
 vec4 cp=uVP*vec4(w,1.);gl_Position=(side*uSide<0.)?vec4(2.,2.,2.,1.):cp;
 br*=psize(sd>.985?.18:.02,cp.w);vC=vec4(col*br,1.);}`;

/* --- smoke simulation (transform feedback) --- */
const SMK_COMMON = NOISE + `
uniform vec3 uE0,uE1a,uE1b,uR0,uR1,uR2,uR3,uJ0,uJ1;
vec3 cat(vec3 a,vec3 b,vec3 c,vec3 d,float t){float t2=t*t,t3=t2*t;return .5*((2.*b)+(-a+c)*t+(2.*a-5.*b+4.*c-d)*t2+(-a+3.*b-3.*c+d)*t3);}
vec3 river(float s){s=clamp(s,0.,1.)*3.;if(s<1.)return cat(uR0,uR0,uR1,uR2,s);if(s<2.)return cat(uR0,uR1,uR2,uR3,s-1.);return cat(uR1,uR2,uR3,uR3,s-2.);}
vec3 hrand(float a,float b){return hash3(vec3(a*13.1,b*7.7,a+b*3.3));}
/* where a puff of emitter e sits on its path at age fraction k (before turbulence) */
vec3 base(float e,float sd,float g,float k){
 vec3 r=hrand(sd,g);
 if(e<.5){if(fract(sd*7.31)<.4){vec3 rs=normalize(r+1e-3)*pow(abs(hrand(g,sd).y),.4);return uE0+vec3(.5,.25,0.)+rs*vec3(2.5,1.2,1.)+vec3(-.25,-.05,0.)*k;}
  float j=floor(sd*24.);vec3 src=uE0+hash3(vec3(j,3.,7.))*vec3(2.5,1.15,1.)+vec3(.6,.25,0.);return src+r*.2+vec3(-.4,-.08,0.)*k;}
 if(e<1.5){vec3 p=mix(uE1a,uE1b,k);p.y+=sin(k*3.1416)*.35;return p+r*vec3(.25,.18,.2)*(.3+k);}
 if(e<2.5){vec3 p=river(k);vec3 sdv=normalize(vec3(-.6,.8,0.));float lane=floor(sd*5.)/4.-.5;return p+sdv*(lane*.5*(.2+k)+r.x*.04)+r*.03;}
 vec3 p=mix(uJ0,uJ1,k);return p+r*vec3(.2,.2,.2)*(.2+k);
}`;
const SMK_U = H + SMK_COMMON + `layout(location=0)in vec4 aP;layout(location=1)in vec4 aM;out vec4 oP;out vec4 oM;
uniform float uT,uDt;
vec3 curl(vec3 p){float e=.1;
 vec3 dx=vec3(e,0,0),dy=vec3(0,e,0),dz=vec3(0,0,e);
 float n1=gnoise(p+dy+31.)-gnoise(p-dy+31.),n2=gnoise(p+dz+71.)-gnoise(p-dz+71.),n3=gnoise(p+dz)-gnoise(p-dz),n4=gnoise(p+dx+71.)-gnoise(p-dx+71.),n5=gnoise(p+dx+31.)-gnoise(p-dx+31.),n6=gnoise(p+dy)-gnoise(p-dy);
 return vec3(n1-n2,n3-n4,n5-n6)/(2.*e);}
void main(){vec3 off=aP.xyz;float age=aP.w+uDt;float sd=aM.x,L=aM.y,e=aM.z,g=aM.w;
 if(age>L){age-=L;g+=1.;off=vec3(0.);}
 float k=age/L;vec3 w=base(e,sd,g,k)+off;
 float amp=e<.5?.2:(e<2.5?.3:.1),fr=e<.5?.38:.6;
 off+=curl(w*fr+vec3(0.,0.,uT*.01))*amp*uDt*(.25+k);
 oP=vec4(off,age);oM=vec4(sd,L,e,g);}`;
const SMK_V = H + SMK_COMMON + PSIZE + `layout(location=0)in vec4 aP;layout(location=1)in vec4 aM;
uniform mat4 uVP;uniform float uBr,uGrain;out vec4 vC;out float vM;
void main(){float age=aP.w,sd=aM.x,L=aM.y,e=aM.z,g=aM.w;float k=age/L;vec3 w=base(e,sd,g,k)+aP.xyz;
 float fade=smoothstep(0.,.15,k)*(1.-smoothstep(.55,1.,k));
 vec3 rr=hrand(sd,g);float core=1.-clamp(length(rr*vec3(1.,1.3,1.)),0.,1.);
 vec3 col;float sz;
 if(e<.5){col=mix(mix(vec3(.32,.16,.72),vec3(.5,.55,1.),smoothstep(.0,.4,core)),vec3(1.,.94,1.)*2.6,smoothstep(.45,.9,core));
  col=mix(col,vec3(.95,.45,.85),.25*smoothstep(.6,.95,abs(hrand(g,sd*3.).y)));sz=(.18+.3*abs(rr.y))*(1.+2.2*k);}
 else if(e<1.5){col=mix(vec3(.75,.55,1.),vec3(1.,.6,.9),k);sz=.16+.18*k;}
 else if(e<2.5){float edge=step(.72,abs(hrand(sd*5.,g).x));col=mix(vec3(.42,.12,.7),vec3(.85,.7,1.)*1.5,edge);col=mix(col,vec3(.75,.2,.7),.3*(1.-k));sz=.2+.42*k;}
 else{col=vec3(1.,.4,.8);sz=.12+.2*k;}
 vec4 cp=uVP*vec4(w,1.);gl_Position=cp;
 if(uGrain>.5){vM=0.;float b=psize(.02,cp.w)*fade*.35*step(.7,fract(sd*17.));vC=vec4(mix(col,vec3(1.),.35)*b,1.);}
 else{vM=2.;float b=psize(sz*(e>.5?(.7+.6*k):1.),cp.w)*fade*uBr*(e<.5?.7:1.);vC=vec4(col*b,1.);}}`;

/* --- asteroids: opaque faceted splats --- */
const ROCK_V = H + PSIZE + `layout(location=0)in vec4 aL;layout(location=1)in vec4 aN;layout(location=2)in vec4 aR;layout(location=3)in vec4 aS;
uniform mat4 uVP;uniform vec3 uGC,uCam;uniform float uT;out vec3 vCol;out float vD;
mat3 rot(vec3 ax,float a){ax=normalize(ax);float c=cos(a),s=sin(a),t=1.-c;
 return mat3(t*ax.x*ax.x+c,t*ax.x*ax.y+s*ax.z,t*ax.x*ax.z-s*ax.y, t*ax.x*ax.y-s*ax.z,t*ax.y*ax.y+c,t*ax.y*ax.z+s*ax.x, t*ax.x*ax.z+s*ax.y,t*ax.y*ax.z-s*ax.x,t*ax.z*ax.z+c);}
void main(){vec3 ax=vec3(sin(aS.x*17.),cos(aS.x*29.),sin(aS.x*41.)+.3);mat3 R=rot(ax,aS.y*uT+aS.x*9.);
 vec3 c=aR.xyz+vec3(sin(uT*.11+aS.z*20.)*.06,sin(uT*.09+aS.z*31.)*.08,0.);
 vec3 w=c+R*(aL.xyz*aR.w);vec3 n=normalize(R*aN.xyz);
 vec3 L=normalize(uGC-w);float dk=max(dot(n,L),0.);float fall=1./(1.+.05*dot(uGC-w,uGC-w));
 vec3 Ln=normalize(vec3(.6,.55,-.3));float rim=max(dot(n,Ln),0.);
 vec3 V=normalize(uCam-w);float fres=pow(1.-max(dot(n,V),0.),3.);
 vec3 base=mix(vec3(.05,.055,.15),vec3(.08,.07,.17),aS.w);
 vec3 base2=base*.45;vCol=base2+vec3(.55,.4,1.)*pow(dk,2.5)*fall*.7+vec3(.12,.16,.5)*pow(rim,2.)*.3+vec3(.3,.22,.7)*fres*.1*(dk+rim);
 vec4 cp=uVP*vec4(w,1.);gl_Position=dot(n,V)<-.2?vec4(2.,2.,2.,1.):cp;vD=aN.w;
 gl_PointSize=clamp(aL.w*aR.w*uPx/max(cp.w,.05),1.,uMaxPt);}`;
const ROCK_F = H + `in vec3 vCol;in float vD;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;o=vec4(vCol*(1.-.15*r)*(.96+.08*vD),1.);}`;

/* --- planets: backlit spheres on billboards --- */
const PLAN_V = H + `layout(location=0)in vec2 aQ;uniform mat4 uVP;uniform vec3 uC,uRt,uUp;uniform float uR,uK;out vec2 vQ;
void main(){vQ=aQ*uK;vec3 w=uC+(uRt*aQ.x+uUp*aQ.y)*uR*uK;gl_Position=uVP*vec4(w,1.);}`;
const PLAN_F = H + NOISE + `in vec2 vQ;out vec4 o;uniform vec3 uL,uAtm,uLit;uniform float uT,uSeed,uHalo;
void main(){float r2=dot(vQ,vQ);
 vec3 L=normalize(uL);
 if(r2<1.){vec3 n=vec3(vQ,sqrt(1.-r2));float nl=dot(n,L);
  float band=gnoise(vec3(n.x*2.,n.y*9.+uSeed,uT*.01+uSeed))*.5+.5;
  vec3 c=vec3(.006,.007,.02)*(.6+.8*band);
  float lim=pow(1.-n.z,5.);float wrap=smoothstep(-.25,.15,nl);
  c+=uAtm*lim*(.25+2.2*wrap);
  c+=uLit*smoothstep(0.,.12,nl)*pow(1.-n.z,1.6)*1.4;
  o=vec4(c,1.);
 }else{float r=sqrt(r2);vec2 d=vQ/r;float fw=max(dot(d,normalize(L.xy)),0.);
  float g=exp(-(r-1.)*28.)*(.35+1.6*pow(fw,3.))+exp(-(r-1.)*6.)*.18*(.3+fw);
  vec3 c=uAtm*g*uHalo;
  if(r>uHaloEdge())discard;
  o=vec4(c,0.);gl_FragDepth=1.;return;}
 gl_FragDepth=gl_FragCoord.z;}`.replace("uHaloEdge()", "1.9");

/* --- post --- */
const LENS_F = H + `in vec2 vU;out vec4 o;uniform sampler2D uS;uniform vec2 uC;uniform float uRe,uRs,uAsp;
void main(){vec2 uv=vU*.5+.5;vec2 d=(vU-uC)*vec2(uAsp,1.);float r=length(d);
 if(r>uRe*5.){o=texture(uS,uv);return;}
 if(r<uRs){o=vec4(0.,0.,0.,1.);return;}
 vec2 src=d-d*(uRe*uRe)/(r*r);vec2 suv=(uC+src/vec2(uAsp,1.))*.5+.5;
 vec3 c=texture(uS,suv).rgb;
 float ring=exp(-pow((r-uRs*1.04)/(uRs*.05),2.));c+=vec3(1.,.65,.35)*ring*1.6;
 c*=smoothstep(uRs,uRs*1.02,r);
 o=vec4(c,1.);}`;
const DOWN_F = H + `in vec2 vU;out vec4 o;uniform sampler2D uS;uniform vec2 uTx;uniform float uTh;
void main(){vec2 uv=vU*.5+.5;vec3 c=texture(uS,uv).rgb*4.+texture(uS,uv+uTx).rgb+texture(uS,uv-uTx).rgb+texture(uS,uv+vec2(uTx.x,-uTx.y)).rgb+texture(uS,uv-vec2(uTx.x,-uTx.y)).rgb;c*=.125;
 if(uTh>0.){float l=max(c.r,max(c.g,c.b));if(!(l<1e4))c=vec3(0.);c*=smoothstep(uTh,uTh*2.5,l);c=min(c,vec3(30.));}
 o=vec4(c,1.);}`;
const UP_F = H + `in vec2 vU;out vec4 o;uniform sampler2D uS;uniform vec2 uTx;uniform float uK;
void main(){vec2 uv=vU*.5+.5,a=uTx*2.;vec3 c=texture(uS,uv+vec2(a.x,0.)).rgb+texture(uS,uv-vec2(a.x,0.)).rgb+texture(uS,uv+vec2(0.,a.y)).rgb+texture(uS,uv-vec2(0.,a.y)).rgb;
 c+=2.*(texture(uS,uv+uTx).rgb+texture(uS,uv-uTx).rgb+texture(uS,uv+vec2(uTx.x,-uTx.y)).rgb+texture(uS,uv-vec2(uTx.x,-uTx.y)).rgb);o=vec4(c/12.*uK,1.);}`;
const BLIT_F = H + `in vec2 vU;out vec4 o;uniform sampler2D uS;void main(){o=vec4(texture(uS,vU*.5+.5).rgb,1.);}`;
const FIN_F = H + `in vec2 vU;out vec4 o;uniform sampler2D uS,uB;uniform float uT,uExp,uBloom;
vec3 tm(vec3 x){x*=uExp;x=clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14),0.,1.);return pow(x,vec3(.4545));}
void main(){vec2 uv=vU*.5+.5;vec3 c=texture(uS,uv).rgb+texture(uB,uv).rgb*uBloom;
 c=tm(c);c=mix(vec3(dot(c,vec3(.25,.6,.15))),c,1.12);
 c*=1.-.32*smoothstep(.55,1.55,length(vU*vec2(.85,1.)));
 c+=(fract(sin(dot(gl_FragCoord.xy+fract(uT)*71.,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;
 o=vec4(c,1.);}`;

/* ---------------------------------------------------------------- geometry */
function buildGalaxy(n: number, seed: number) {
  const r = rng(seed);
  const A = new Float32Array(n * 4),
    B = new Float32Array(n * 4);
  const counts = { disc: 0.74, knot: 0.03, bulge: 0.06, fil: 0.14, jet: 0.03 };
  let i = 0;
  const put = (a: number, ph: number, h: number, ty: number, sd: number, ev: number, sz: number, cs: number) => {
    A.set([a, ph, h, ty], i * 4);
    B.set([sd, ev, sz, cs], i * 4);
    i++;
  };
  const nd = Math.round(n * counts.disc), nk = Math.round(n * counts.knot), nb = Math.round(n * counts.bulge), nf = Math.round(n * counts.fil);
  for (let k = 0; k < nd; k++) {
    const a = r() < 0.55 ? 0.12 + Math.pow(r(), 0.8) * (GAL.R - 0.12) : Math.min(GAL.R, 0.04 + -Math.log(1 - r() * 0.985) * 0.4);
    put(a, r() * TAU, gauss(r), 0, r(), (r() - 0.5) * 0.04, 0.012 + r() * 0.012, r());
  }
  for (let k = 0; k < nk; k++) put(0.35 + r() * 1.25, r() * TAU, gauss(r) * 0.3, 1, r(), 0, 0.01 + r() * 0.012, r());
  for (let k = 0; k < nb; k++) put(Math.abs(gauss(r)) * 0.17, r() * TAU, gauss(r), 2, r(), 0.4 + r() * 0.6, 0.011 + r() * 0.01, r());
  for (let k = 0; k < nf; k++) {
    const arm = k % 2;
    put(0.7 + r() * 1.9, arm * Math.PI + gauss(r) * 0.09, gauss(r), 3, r(), r(), 0.012 + r() * 0.014, r());
  }
  while (i < n) put(0, r() * TAU, 0, 4, r(), r(), 0.02 + r() * 0.02, r());
  return { A, B, n };
}

function buildStars(n: number, seed: number) {
  const r = rng(seed);
  const A = new Float32Array(n * 4),
    B = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const far = r() < 0.85;
    const z = far ? -30 - r() * 25 : -6 + r() * 14;
    const p = P(r() * 2.5 - 1.25, r() * 2.5 - 1.25, z);
    const big = r();
    const sparkle = big > 0.985 ? 1 : 0;
    const size = sparkle ? 0.11 + r() * 0.14 : (far ? 0.03 : 0.012) * (0.6 + big * 1.2);
    const br = sparkle ? 1.6 + r() * 2 : far ? 0.5 + Math.pow(big, 6) * 4 : 0.25 + r() * 0.5;
    A.set([...p, size * (far ? (DIST - z) / 20 : 1)], i * 4);
    B.set([r(), r(), sparkle, br], i * 4);
  }
  return { A, B, n };
}

function buildMeteors() {
  const v: number[] = [];
  for (let m = 0; m < 8; m++) {
    v.push(m, 0, 0, 0);
    for (let i = 0; i < 96; i++) v.push(m, 1, i, 0);
    for (let i = 0; i < 40; i++) v.push(m, 2, i, 0);
    for (let i = 0; i < 26; i++) v.push(m, 3, i, (i + 0.5) / 26);
  }
  return new Float32Array(v);
}

function buildDisc(n: number, seed: number) {
  const r = rng(seed);
  const A = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = Math.pow(r(), 1.6);
    A.set([0.36 + x * 0.95, r() * TAU, gauss(r) * 0.006 * (1 + x * 3), r()], i * 4);
  }
  return A;
}

function buildSmoke(n: number, seed: number) {
  const r = rng(seed);
  const P0 = new Float32Array(n * 4), M = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const u = r();
    const e = u < 0.5 ? 0 : u < 0.6 ? 1 : u < 0.93 ? 2 : 3;
    const L = e === 0 ? 11 + r() * 9 : e === 2 ? 12 + r() * 8 : 7 + r() * 5;
    P0.set([0, 0, 0, r() * L], i * 4);
    M.set([r(), L, e, Math.floor(r() * 1000)], i * 4);
  }
  return { P0, M, n };
}

/** A faceted rock: points on a convex hull of random planes, each with its face normal. */
type RockPoint = [number, number, number, V3, number];
function buildRock(r: () => number, pts: number): RockPoint[] {
  const planes: [V3, number][] = [];
  const np = 9 + Math.floor(r() * 6);
  const sq = [1, 0.55 + r() * 0.35, 0.7 + r() * 0.3];
  for (let k = 0; k < np; k++) planes.push([norm([gauss(r), gauss(r), gauss(r)]), 0.72 + r() * 0.28]);
  const out: RockPoint[] = [];
  for (let k = 0; k < pts; k++) {
    const d = norm([gauss(r), gauss(r), gauss(r)]);
    let best = 9,
      bn: V3 = d;
    for (const [n, h] of planes) {
      const c = dot(d, n);
      if (c > 0.05) {
        const t = h / c;
        if (t < best) { best = t; bn = n; }
      }
    }
    best = Math.min(best, 1.25);
    out.push([d[0] * best * sq[0], d[1] * best * sq[1], d[2] * best * sq[2], norm([bn[0] / sq[0], bn[1] / sq[1], bn[2] / sq[2]]), r()]);
  }
  return out;
}

function buildRocks(qr: number, seed: number) {
  const r = rng(seed);
  const rocks: [V3, number][] = [];
  // left belt: a band sweeping from the left edge toward the galaxy
  for (let k = 0; k < 70; k++) {
    const s = r();
    const sx = -1.12 + s * 0.95, sy = 0.24 - s * 0.02 + gauss(r) * 0.09 + Math.sin(s * 5) * 0.03;
    const z = -2 + r() * 3.5;
    const sc = (0.05 + Math.pow(r(), 3) * 0.22) * (1.15 - s * 0.6);
    rocks.push([P(sx, sy, z), sc]);
  }
  for (let k = 0; k < 5; k++) rocks.push([P(-1.02 + r() * 0.25, 0.0 + r() * 0.12, 1.5 + r()), 0.22 + r() * 0.18]);
  // right belt: big near rocks low right, smaller ones climbing toward the dark world
  for (let k = 0; k < 18; k++) rocks.push([P(0.62 + r() * 0.5, -0.55 - r() * 0.45, 2 + r() * 2.2), 0.2 + r() * 0.32]);
  for (let k = 0; k < 36; k++) {
    const s = r();
    rocks.push([P(0.48 + s * 0.55 + gauss(r) * 0.04, -0.12 - s * 0.38 + gauss(r) * 0.06, -1 + r() * 2), 0.05 + Math.pow(r(), 2) * 0.12]);
  }
  for (let k = 0; k < 22; k++) rocks.push([P(0.15 + r() * 0.35, -0.02 - r() * 0.12, -2 + r() * 2), 0.03 + r() * 0.05]);
  const L: number[] = [],
    N: number[] = [],
    R: number[] = [],
    S: number[] = [];
  for (const [c, sc] of rocks) {
    const pts = Math.max(50, Math.round(Math.min(2000, 700 * sc * sc * 40) * qr));
    const pr = buildRock(r, pts);
    const ws = 3.3 / Math.sqrt(pts);
    const sd = [r(), (r() - 0.5) * 0.12, r(), r()];
    for (const [x, y, z, n, v] of pr) {
      L.push(x, y, z, ws);
      N.push(n[0], n[1], n[2], v);
      R.push(c[0], c[1], c[2], sc);
      S.push(...sd);
    }
  }
  return { L: new Float32Array(L), N: new Float32Array(N), R: new Float32Array(R), S: new Float32Array(S), n: L.length / 4 };
}

/* ---------------------------------------------------------------- renderer */
type Prog = { p: WebGLProgram; u: Record<string, WebGLUniformLocation | null> };
type Target = { t: WebGLTexture; f: WebGLFramebuffer; rb: WebGLRenderbuffer | null; w: number; h: number };
type Attr = { data?: Float32Array; buf?: WebGLBuffer; size?: number };
type Mesh = { v: WebGLVertexArrayObject; n: number };
type Body = { c: V3; r: number };

export class SpaceRenderer {
  /** Resolves once the first frame can draw (kept for the Studio, which waits on it). */
  readonly ready: Promise<void> = Promise.resolve();
  /** Turn parts off for measuring (tools/parity/space). */
  skip: Partial<Record<"stars" | "rocks" | "smoke" | "grain" | "gal", boolean>> = {};
  private canvas: HTMLCanvasElement;
  private gl: WebGL2RenderingContext;
  private q: (typeof QUALITY)[SpaceQuality];
  private opts: SpaceOptions = { ...DEFAULT_SPACE };
  private hdr: boolean;
  private maxPt: number;
  private time = 0;
  private lastT: number | null = null;
  private res: (() => void)[] = [];
  private fbs: Target[] = [];
  private P!: Record<string, Prog>;
  private gal!: Mesh;
  private stars!: Mesh;
  private met!: Mesh;
  private disc!: Mesh;
  private rocks!: Mesh;
  private quad!: { v: WebGLVertexArrayObject };
  private empty!: WebGLVertexArrayObject;
  private smoke!: { n: number; i: number; set: { v: WebGLVertexArrayObject; tf: WebGLTransformFeedback }[] };
  private smokeWarm = false;
  private galR!: Float32Array;
  private bhR!: Float32Array;
  private A!: Target;
  private B!: Target;
  private S!: Target;
  private K!: Target;
  private bl: Target[] = [];
  private skyAge = 1e9;
  private W = 1;
  private H = 1;
  private VP = new Float32Array(16);
  private eye: V3 = [0, 0, DIST];
  private camR: V3 = [1, 0, 0];
  private camU: V3 = [0, 1, 0];
  private px = 1;
  private view = { yaw: 0, pitch: 0, zoom: 1 };
  private scaleK = 1;
  private size = { w: 1, h: 1, dpr: 1 };

  constructor(canvas: HTMLCanvasElement, opts: SpaceRendererOptions = {}) {
    this.canvas = canvas;
    this.q = QUALITY[opts.quality ?? "balanced"] ?? QUALITY.balanced;
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      alpha: false,
      depth: true,
      premultipliedAlpha: false,
      preserveDrawingBuffer: !!opts.preserve,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("WebGL2 is not available");
    this.gl = gl;
    this.hdr = !!gl.getExtension("EXT_color_buffer_float");
    gl.getExtension("EXT_color_buffer_half_float");
    this.maxPt = (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array)[1];
    this.build();
  }

  private prog(vs: string, fs: string, tf?: string[]): Prog {
    const gl = this.gl;
    const sh = (t: number, s: string) => {
      const o = gl.createShader(t)!;
      gl.shaderSource(o, s);
      gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(String(gl.getShaderInfoLog(o)));
      return o;
    };
    const p = gl.createProgram()!;
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    if (tf) gl.transformFeedbackVaryings(p, tf, gl.SEPARATE_ATTRIBS);
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(String(gl.getProgramInfoLog(p)));
    const u: Prog["u"] = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i)!.name;
      u[name] = gl.getUniformLocation(p, name);
    }
    this.res.push(() => gl.deleteProgram(p));
    return { p, u };
  }

  private vao(attrs: Attr[]) {
    const gl = this.gl;
    const v = gl.createVertexArray()!;
    gl.bindVertexArray(v);
    const bufs: WebGLBuffer[] = [];
    attrs.forEach((a, i) => {
      const b = a.buf ?? gl.createBuffer()!;
      if (!a.buf) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, a.data!, gl.STATIC_DRAW);
        this.res.push(() => gl.deleteBuffer(b));
      } else gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, a.size || 4, gl.FLOAT, false, 0, 0);
      bufs.push(b);
    });
    gl.bindVertexArray(null);
    this.res.push(() => gl.deleteVertexArray(v));
    return { v, bufs };
  }

  private build() {
    const gl = this.gl, q = this.q;
    this.P = {
      sky: this.prog(FS_V, SKY_F),
      gal: this.prog(GAL_V, SPLAT_F),
      star: this.prog(STAR_V, SPLAT_F),
      met: this.prog(MET_V, SPLAT_F),
      bhd: this.prog(BHD_V, SPLAT_F),
      smkU: this.prog(SMK_U, `#version 300 es\nprecision highp float;out vec4 o;void main(){o=vec4(0.);}`, ["oP", "oM"]),
      smk: this.prog(SMK_V, SPLAT_F),
      rock: this.prog(ROCK_V, ROCK_F),
      plan: this.prog(PLAN_V, PLAN_F),
      lens: this.prog(FS_V, LENS_F),
      down: this.prog(FS_V, DOWN_F),
      up: this.prog(FS_V, UP_F),
      blit: this.prog(FS_V, BLIT_F),
      fin: this.prog(FS_V, FIN_F),
    };
    const g = buildGalaxy(q.gal, 7);
    this.gal = { ...this.vao([{ data: g.A }, { data: g.B }]), n: g.n };
    const s = buildStars(q.stars, 11);
    this.stars = { ...this.vao([{ data: s.A }, { data: s.B }]), n: s.n };
    const m = buildMeteors();
    this.met = { ...this.vao([{ data: m }]), n: m.length / 4 };
    const d = buildDisc(Math.round(q.gal * 0.22), 5);
    this.disc = { ...this.vao([{ data: d }]), n: d.length / 4 };
    const rk = buildRocks(q.rock, 23);
    this.rocks = { ...this.vao([{ data: rk.L }, { data: rk.N }, { data: rk.R }, { data: rk.S }]), n: rk.n };
    this.quad = this.vao([{ data: new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), size: 2 }]);
    const empty = gl.createVertexArray()!;
    this.empty = empty;
    this.res.push(() => gl.deleteVertexArray(empty));
    // smoke ping-pong
    const sm = buildSmoke(q.smoke, 3);
    this.smoke = { n: sm.n, i: 0, set: [] };
    for (let k = 0; k < 2; k++) {
      const bp = gl.createBuffer()!,
        bm = gl.createBuffer()!;
      for (const [b, data] of [
        [bp, sm.P0],
        [bm, sm.M],
      ] as const) {
        gl.bindBuffer(gl.ARRAY_BUFFER, b);
        gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_COPY);
        this.res.push(() => gl.deleteBuffer(b));
      }
      const v = this.vao([{ buf: bp }, { buf: bm }]);
      const tf = gl.createTransformFeedback()!;
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, tf);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 0, bp);
      gl.bindBufferBase(gl.TRANSFORM_FEEDBACK_BUFFER, 1, bm);
      gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
      this.res.push(() => gl.deleteTransformFeedback(tf));
      this.smoke.set.push({ v: v.v, tf });
    }
    this.galR = discBasis(GAL.inc, GAL.pa);
    this.bhR = discBasis(BH.inc, BH.pa);
  }

  private target(w: number, h: number, depth: boolean): Target {
    const gl = this.gl;
    const t = gl.createTexture()!;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, this.hdr ? gl.RGBA16F : gl.RGBA8, w, h, 0, gl.RGBA, this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const f = gl.createFramebuffer()!;
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    let rb: WebGLRenderbuffer | null = null;
    if (depth) {
      rb = gl.createRenderbuffer()!;
      gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    }
    return { t, f, rb, w, h };
  }

  private freeTargets() {
    const gl = this.gl;
    for (const x of this.fbs) {
      gl.deleteTexture(x.t);
      gl.deleteFramebuffer(x.f);
      if (x.rb) gl.deleteRenderbuffer(x.rb);
    }
    this.fbs = [];
  }

  /** Size in CSS pixels; the scene draws at `QUALITY.scale` of the device pixels (times the budget step). */
  resize(w: number, h: number, dpr: number) {
    this.size = { w, h, dpr };
    const s = this.q.scale * dpr * this.scaleK;
    const W = Math.max(64, Math.round(w * s)), Hh = Math.max(36, Math.round(h * s));
    this.canvas.width = W;
    this.canvas.height = Hh;
    this.W = W;
    this.H = Hh;
    this.freeTargets();
    this.A = this.target(W, Hh, true);
    this.B = this.target(W, Hh, false);
    this.S = this.target(Math.max(32, W >> 1), Math.max(18, Hh >> 1), false);
    this.K = this.target(Math.max(32, W >> 1), Math.max(18, Hh >> 1), false);
    this.skyAge = 1e9;
    this.bl = [];
    let bw = W, bh = Hh;
    for (let i = 0; i < this.q.bloom; i++) {
      bw = Math.max(2, bw >> 1);
      bh = Math.max(2, bh >> 1);
      this.bl.push(this.target(bw, bh, false));
    }
    this.fbs = [this.A, this.B, this.S, this.K, ...this.bl];
  }

  setOptions(o: Partial<SpaceOptions>) {
    Object.assign(this.opts, o);
  }

  /** Lower (or raise) the drawing size for the frame budget: 0.5 to 1 of the quality's own size. */
  setBudgetScale(k: number) {
    const next = Math.max(0.5, Math.min(1, k));
    if (Math.abs(next - this.scaleK) < 0.01) return;
    this.scaleK = next;
    this.resize(this.size.w, this.size.h, this.size.dpr);
  }

  /** Look around in the Studio: yaw and pitch -1..1, zoom about 1. */
  setView(yaw: number, pitch: number, zoom: number) {
    this.view = { yaw, pitch, zoom };
  }

  private camera(t: number) {
    const w = TAU / 120;
    const v = this.view;
    const d = DIST / Math.max(0.5, v.zoom);
    const eye: V3 = [Math.sin(t * w) * 0.9 + v.yaw * 4, Math.sin(t * w * 2) * 0.32 + 0.05 - v.pitch * 2.5, d + Math.sin(t * w * 0.5) * 0.4];
    const tgt: V3 = [eye[0] * 0.25, 0.1 + eye[1] * 0.2, 0];
    const F = norm([tgt[0] - eye[0], tgt[1] - eye[1], tgt[2] - eye[2]]);
    const R = norm(cross(F, [0, 1, 0]));
    const U = cross(R, F);
    const asp = this.W / this.H;
    // keep the 16:9 composition: on narrower screens widen the view so the sides stay in frame
    const th = asp >= ASPECT ? TANH : (TANH * ASPECT) / asp;
    const n = 0.1, fa = 200;
    const Pm = [1 / (th * asp), 0, 0, 0, 0, 1 / th, 0, 0, 0, 0, (fa + n) / (n - fa), -1, 0, 0, (2 * fa * n) / (n - fa), 0];
    const V = [R[0], U[0], -F[0], 0, R[1], U[1], -F[1], 0, R[2], U[2], -F[2], 0, -dot(R, eye), -dot(U, eye), dot(F, eye), 1];
    const VP = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) VP[c * 4 + r] = Pm[r] * V[c * 4] + Pm[4 + r] * V[c * 4 + 1] + Pm[8 + r] * V[c * 4 + 2] + Pm[12 + r] * V[c * 4 + 3];
    this.VP = VP;
    this.eye = eye;
    this.camR = R;
    this.camU = U;
    this.px = this.H / (2 * th);
  }

  private project(p: number[]): V3 {
    const m = this.VP;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15];
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w, (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w, w];
  }

  private use(p: Prog) {
    const gl = this.gl, u = p.u;
    gl.useProgram(p.p);
    if (u.uVP) gl.uniformMatrix4fv(u.uVP, false, this.VP);
    if (u.uT) gl.uniform1f(u.uT, this.time);
    if (u.uPx) gl.uniform1f(u.uPx, this.px);
    if (u.uMaxPt) gl.uniform1f(u.uMaxPt, this.maxPt);
    if (u.uCam) gl.uniform3fv(u.uCam, this.eye);
    return u;
  }

  private smokeUniforms(u: Prog["u"]) {
    const gl = this.gl;
    const set = (k: string, v: V3) => u[k] && gl.uniform3fv(u[k], v);
    set("uE0", P(0.66, 0.62, -3.5));
    set("uE1a", P(0.33, 0.55, -2.8));
    set("uE1b", P(0.1, 0.3, -1));
    set("uR0", P(-0.06, 0.02, 0));
    set("uR1", P(-0.3, -0.32, 0.8));
    set("uR2", P(-0.62, -0.6, 1.4));
    set("uR3", P(-1.1, -0.82, 1.2));
    set("uJ0", P(0.1, 0.2, 0));
    set("uJ1", P(0.42, 0.42, -1));
  }

  private stepSmoke(dt: number) {
    const gl = this.gl, S = this.smoke;
    const u = this.use(this.P.smkU);
    this.smokeUniforms(u);
    gl.uniform1f(u.uDt, dt);
    gl.bindBuffer(gl.ARRAY_BUFFER, null);
    gl.enable(gl.RASTERIZER_DISCARD);
    const src = S.set[S.i], dst = S.set[1 - S.i];
    gl.bindVertexArray(src.v);
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, dst.tf);
    gl.beginTransformFeedback(gl.POINTS);
    gl.drawArrays(gl.POINTS, 0, S.n);
    gl.endTransformFeedback();
    gl.bindTransformFeedback(gl.TRANSFORM_FEEDBACK, null);
    gl.disable(gl.RASTERIZER_DISCARD);
    gl.bindVertexArray(null);
    S.i = 1 - S.i;
  }

  private tri() {
    this.gl.bindVertexArray(this.empty);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
  }
  private tex(unit: number, t: WebGLTexture) {
    const gl = this.gl;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
  }

  private planet(pl: Body, L: V3, atm: V3, lit: V3, seed: number, halo: number) {
    const gl = this.gl;
    const u = this.use(this.P.plan);
    gl.uniform3fv(u.uC, pl.c);
    gl.uniform3fv(u.uRt, this.camR);
    gl.uniform3fv(u.uUp, this.camU);
    gl.uniform1f(u.uR, pl.r);
    gl.uniform1f(u.uK, 2);
    gl.uniform3fv(u.uL, L);
    gl.uniform3fv(u.uAtm, atm);
    gl.uniform3fv(u.uLit, lit);
    gl.uniform1f(u.uSeed, seed);
    gl.uniform1f(u.uHalo, halo);
    gl.bindVertexArray(this.quad.v);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /** Draw one frame at clock time `t` seconds. The scene's own time runs at the Motion setting. */
  render(t: number) {
    const gl = this.gl,
      o = this.opts;
    if (gl.isContextLost()) return;
    const dt = this.lastT === null ? 0 : Math.max(0, Math.min(0.1, t - this.lastT));
    if (this.lastT === null) this.time = t * o.motion;
    else this.time += dt * o.motion;
    this.lastT = t;
    this.camera(this.time);
    if (!this.smokeWarm) {
      // run the simulation forward so the first frame already shows trails, not an empty sky
      this.smokeWarm = true;
      const T0 = this.time;
      for (let k = 0; k < 90; k++) { this.time = T0 - 18 + k * 0.2; this.stepSmoke(0.2); }
      this.time = T0;
    } else if (dt > 0 && o.motion > 0) this.stepSmoke(dt * o.motion);

    const A = this.A;
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    const asp = this.W / this.H;
    const gS = this.project(GAL.c), bS = this.project(BH.c), nS = this.project(P(0.66, 0.62, -3.5));
    let u: Prog["u"];
    // the deep sky barely changes: draw it at half size every couple of seconds and reuse it
    if (this.skyAge++ > 48) {
      this.skyAge = 0;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.K.f);
      gl.viewport(0, 0, this.K.w, this.K.h);
      u = this.use(this.P.sky);
      gl.uniform2f(u.uGal, gS[0], gS[1]);
      gl.uniform2f(u.uBH, bS[0], bS[1]);
      gl.uniform2f(u.uNeb, nS[0], nS[1]);
      gl.uniform2f(u.uAsp, asp, 1);
      this.tri();
    }
    // smoke puffs are soft: draw them at half size too
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.S.f);
    gl.viewport(0, 0, this.S.w, this.S.h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    const sv = this.smoke.set[this.smoke.i].v;
    u = this.use(this.P.smk);
    gl.uniform1f(u.uPx, this.px * 0.5);
    this.smokeUniforms(u);
    gl.uniform1f(u.uBr, 0.05 * (11000 / this.smoke.n));
    gl.uniform1f(u.uGrain, 0);
    gl.bindVertexArray(sv);
    if (!this.skip.smoke) gl.drawArrays(gl.POINTS, 0, this.smoke.n);
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, A.f);
    gl.viewport(0, 0, A.w, A.h);
    gl.clearDepth(1);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    u = this.use(this.P.blit);
    this.tex(0, this.K.t);
    gl.uniform1i(u.uS, 0);
    this.tri();

    // stars first (far), additive, then the planets cover the ones behind them
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    u = this.use(this.P.star);
    gl.uniform1f(u.uTw, o.stars);
    gl.bindVertexArray(this.stars.v);
    if (!this.skip.stars) gl.drawArrays(gl.POINTS, 0, this.stars.n);

    // planets: opaque discs with a glowing rim (premultiplied: halo adds, disc covers)
    gl.depthMask(true);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthFunc(gl.LEQUAL);
    const sun = norm([0.45, -0.32, -1]);
    this.planet(PLANET, sun, [0.32, 0.36, 1.0], [1.0, 0.78, 0.6], 1.3, 1);
    const ma = this.time * (TAU / 160);
    const moon: Body = { c: [PLANET.c[0] + Math.cos(ma) * 1.75, PLANET.c[1] + Math.sin(ma) * 0.42, PLANET.c[2] + Math.sin(ma) * 1.2], r: 0.2 };
    this.planet(moon, sun, [0.4, 0.38, 0.9], [0.9, 0.85, 1.0], 4.1, 0.6);
    this.planet(DARKWORLD, norm([-0.2, 0.5, -1]), [0.35, 0.42, 1.0], [0.75, 0.8, 1.0], 8.7, 0.8);

    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE);
    u = this.use(this.P.blit);
    this.tex(0, this.S.t);
    gl.uniform1i(u.uS, 0);
    this.tri();
    gl.enable(gl.DEPTH_TEST);

    // rocks: opaque splats
    gl.disable(gl.BLEND);
    u = this.use(this.P.rock);
    gl.uniform3fv(u.uGC, GAL.c);
    gl.bindVertexArray(this.rocks.v);
    if (!this.skip.rocks) gl.drawArrays(gl.POINTS, 0, this.rocks.n);

    // everything that glows
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.depthMask(false);
    u = this.use(this.P.smk);
    this.smokeUniforms(u);
    gl.bindVertexArray(sv);
    gl.uniform1f(u.uGrain, 1);
    if (!this.skip.grain) gl.drawArrays(gl.POINTS, 0, this.smoke.n);

    u = this.use(this.P.gal);
    gl.uniformMatrix3fv(u.uGR, false, this.galR);
    gl.uniform3fv(u.uGC, GAL.c);
    gl.uniform1f(u.uBr, 0.42 * Math.sqrt(110000 / this.gal.n));
    gl.bindVertexArray(this.gal.v);
    if (!this.skip.gal) gl.drawArrays(gl.POINTS, 0, this.gal.n);

    const disc = () => {
      u = this.use(this.P.bhd);
      gl.uniformMatrix3fv(u.uBR, false, this.bhR);
      gl.uniform3fv(u.uBC, BH.c);
      gl.uniform1f(u.uBr, 0.55 * Math.sqrt(24000 / this.disc.n));
      gl.bindVertexArray(this.disc.v);
    };
    disc();
    gl.uniform1f(u.uSide, -1);
    gl.drawArrays(gl.POINTS, 0, this.disc.n);

    u = this.use(this.P.met);
    gl.uniform1f(u.uAmt, o.meteors);
    gl.bindVertexArray(this.met.v);
    gl.drawArrays(gl.POINTS, 0, this.met.n);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);

    // black hole lens: bend the picture round the shadow, then draw the near half of the disc
    const B = this.B;
    gl.bindFramebuffer(gl.FRAMEBUFFER, B.f);
    gl.viewport(0, 0, B.w, B.h);
    u = this.use(this.P.lens);
    this.tex(0, A.t);
    gl.uniform1i(u.uS, 0);
    const edge = this.project([BH.c[0] + this.camU[0] * BH.shadow, BH.c[1] + this.camU[1] * BH.shadow, BH.c[2] + this.camU[2] * BH.shadow]);
    const rs = Math.abs(edge[1] - bS[1]) || 0.01;
    gl.uniform2f(u.uC, bS[0], bS[1]);
    gl.uniform1f(u.uRs, rs);
    gl.uniform1f(u.uRe, rs * 1.55);
    gl.uniform1f(u.uAsp, asp);
    this.tri();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    disc();
    gl.uniform1f(u.uSide, 1);
    gl.drawArrays(gl.POINTS, 0, this.disc.n);
    gl.disable(gl.BLEND);

    // bloom
    let s = B;
    this.bl.forEach((d, i) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.f);
      gl.viewport(0, 0, d.w, d.h);
      u = this.use(this.P.down);
      gl.uniform2f(u.uTx, 1 / s.w, 1 / s.h);
      gl.uniform1f(u.uTh, i ? 0 : 1.1);
      this.tex(0, s.t);
      gl.uniform1i(u.uS, 0);
      this.tri();
      s = d;
    });
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = this.bl.length - 1; i > 0; i--) {
      const a = this.bl[i], d = this.bl[i - 1];
      gl.bindFramebuffer(gl.FRAMEBUFFER, d.f);
      gl.viewport(0, 0, d.w, d.h);
      u = this.use(this.P.up);
      gl.uniform2f(u.uTx, 0.5 / a.w, 0.5 / a.h);
      gl.uniform1f(u.uK, 0.8);
      this.tex(0, a.t);
      gl.uniform1i(u.uS, 0);
      this.tri();
    }
    gl.disable(gl.BLEND);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.W, this.H);
    u = this.use(this.P.fin);
    this.tex(0, B.t);
    this.tex(1, this.bl[0].t);
    gl.uniform1i(u.uS, 0);
    gl.uniform1i(u.uB, 1);
    gl.uniform1f(u.uExp, o.exposure);
    gl.uniform1f(u.uBloom, o.bloom);
    this.tri();
  }

  dispose() {
    this.freeTargets();
    for (const f of this.res) f();
    this.res = [];
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }
}
