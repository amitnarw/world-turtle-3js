// street air: raymarched night haze + steam in the canyon, composited against depth
// (pattern ported from ../web/air.js: depth reconstruction, jittered march,
//  transmittance accumulation, half-size volume brought up without bleeding
//  across silhouettes). Density/light models are the street's own.
import * as THREE from 'three';
import { Pass, rt } from './lib.js';
import { G, STREET } from './common.js';

const AIR = `
${STREET}
uniform sampler2D tDepth;
uniform mat4 uInvVP;
uniform float uSeed;
uniform vec3 uVentA, uVentB;
in vec2 vUv; layout(location=0) out vec4 O;

float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
vec2 boxHit(vec3 ro, vec3 rd, vec3 b0, vec3 b1){
  vec3 t0=(b0-ro)/rd, t1=(b1-ro)/rd;
  vec3 tsm=min(t0,t1), tbg=max(t0,t1);
  return vec2(max(max(tsm.x,tsm.y),tsm.z), min(min(tbg.x,tbg.y),tbg.z));
}
float fbm3(vec3 p){
  float s=0., a=.5;
  for(int i=0;i<4;i++){ s+=a*vn3(p); p=p*2.07+vec3(3.1); a*=.5; }
  return s;
}
float density(vec3 p){
  float haze = 0.0055*exp(-max(p.y,0.)/5.5);
  float n = fbm3(p*vec3(.055,.11,.055) + vec3(uT*.012, -uT*.02, uT*.008));
  haze *= 0.7 + 0.7*n;
  float d = haze;
  // steam vents boiling up off the asphalt
  vec3 va=p-uVentA, vb=p-uVentB;
  float sa = exp(-dot(va.xz,va.xz)/7.)*exp(-max(va.y,0.)/2.6);
  float sb = exp(-dot(vb.xz,vb.xz)/7.)*exp(-max(vb.y,0.)/2.6);
  float sn = 0.45+0.9*vn3(p*vec3(.16,.3,.16)+vec3(0.,-uT*.22,0.));
  d += (sa+sb)*0.03*sn;
  return d;
}
void main(){
  vec2 ndc=vUv*2.-1.;
  float depth=textureLod(tDepth,vUv,0.).r;
  vec4 pn=uInvVP*vec4(ndc,1.,1.);
  vec3 near=pn.xyz/pn.w;
  vec3 rd=normalize(near-uCam);
  float tHit=1e9;
  if(depth>0.){ vec4 w=uInvVP*vec4(ndc,depth,1.); tHit=length(w.xyz/w.w-uCam); }
  vec3 L=vec3(0.); float T=1.;
  vec2 sp=boxHit(uCam, rd, vec3(-30.,0.,-96.), vec3(30.,17.,6.));
  float t0=max(sp.x,0.), t1=min(sp.y,tHit);
  if(t1>t0){
    const int N=48;
    float len=t1-t0;
    float jit=fract(ign(gl_FragCoord.xy)+uSeed*.61803);
    for(int i=0;i<N;i++){
      float u=(float(i)+jit)/float(N);
      float t=t0+len*u;
      vec3 p=uCam+rd*t;
      float sig=density(p);
      if(sig<1e-5) continue;
      float ds=len/float(N);
      // lamp light pools near the ground and along the canyon; sky-glow ambient on top
      vec3 amb = uSkyCol*vec3(.8,1.05,1.5);
      vec3 lamp = uLampCol*(0.22*exp(-max(p.y,0.)/7.)+0.04);
      float copd = length(p-uCopPos);
      vec3 cop = (vec3(1.,.12,.18)*uPoliceR + vec3(.15,.3,1.)*uPoliceB) * exp(-copd*copd/260.) * 0.9;
      vec3 S = amb + lamp + cop + uLampCol*0.04*exp(-abs(p.x)/22.);
      float a=exp(-sig*ds);
      L+=T*(1.-a)*S;
      T*=a;
      if(T<.02) break;
    }
  }
  O=vec4(L,T);
}
`;

const COMP = `
${STREET}
uniform sampler2D tColor, tDepth, tAir;
in vec2 vUv; layout(location=0) out vec4 O;
void main(){
  vec3 col=textureLod(tColor,vUv,0.).rgb;
  // bring the half-size air up without bleeding across silhouettes (pattern from ../web/air.js)
  vec2 hs=vec2(textureSize(tAir,0));
  vec2 p=vUv*hs-.5, f=fract(p), i=floor(p);
  vec4 acc=vec4(0.); float wsum=0.;
  float zc=textureLod(tDepth,vUv,0.).r;
  for(int y=0;y<2;y++) for(int x=0;x<2;x++){
    vec2 uv=(i+vec2(x,y)+.5)/hs;
    float z=textureLod(tDepth,uv,0.).r;
    float w=(x==0?1.-f.x:f.x)*(y==0?1.-f.y:f.y);
    float rel=abs(z-zc)/max(max(z,zc),1e-9);
    w*=1./(1.+rel*rel*60.)+1e-4;
    acc+=textureLod(tAir,uv,0.)*w; wsum+=w;
  }
  acc/=wsum;
  col=col*acc.a+acc.rgb;
  if(!(col.r+col.g+col.b<1e6)) col=vec3(0.);
  O=vec4(max(col,0.),1.);
}
`;

export function makeAir(W, H) {
  const rtAir = rt(W >> 1, H >> 1);
  const air = new Pass(AIR, Object.assign({
    tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uSeed: { value: 0 },
    uVentA: { value: new THREE.Vector3(-10, 0, -24) }, uVentB: { value: new THREE.Vector3(9, 0, -54) },
  }, G));
  const comp = new Pass(COMP, Object.assign({
    tColor: { value: null }, tDepth: { value: null }, tAir: { value: rtAir.texture },
  }, G));
  return {
    setVents(a, b) { air.uniforms.uVentA.value.copy(a); air.uniforms.uVentB.value.copy(b); },
    render(renderer, solid, out, invVP, seed) {
      air.uniforms.tDepth.value = solid.depthTexture; air.uniforms.uInvVP.value.copy(invVP); air.uniforms.uSeed.value = seed;
      air.render(renderer, rtAir);
      comp.uniforms.tColor.value = solid.texture; comp.uniforms.tDepth.value = solid.depthTexture;
      comp.render(renderer, out);
    },
  };
}
