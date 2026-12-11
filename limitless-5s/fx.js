// everything small that moves: tire spray, steam, drizzle — drawn as streaks over the shutter
// (pattern ported from ../web/fx.js: emit() stretches each particle along its screen-space
//  velocity over the shutter interval; soft-kill against the depth buffer)
import * as THREE from 'three';
import { mat, rng, NOISE } from './lib.js';

const PVS = `
in vec3 position;      // x across -1..1, y along 0 or 1
in vec4 aSeed;
uniform float uT;
uniform vec3 uCam, uCamVel, uFwd;
uniform vec2 uRes;
uniform float uK, uTrail;
out vec2 vL; out float vLen, vRad; out vec4 vCol; out vec2 vSeed; out vec3 vW;
void emit(vec3 P, vec3 vel, float r, vec4 col, float shutter){
  vec3 Q=P-(vel-uCamVel*uTrail)*shutter;
  vec4 a=viewMatrix*vec4(P,1.), b=viewMatrix*vec4(Q,1.);
  vW=P;
  if(a.z>-0.8 || b.z>-0.8 || col.a<=.002){ gl_Position=vec4(2.,2.,2.,1.); return; }
  vec4 pa=projectionMatrix*a, pb=projectionMatrix*b;
  vec2 sa=pa.xy/pa.w*.5*uRes, sb=pb.xy/pb.w*.5*uRes;
  float rpx=r*projectionMatrix[1][1]*.5*uRes.y/(-a.z);
  float rr=clamp(rpx,.8,420.);
  col.a*=min(1.,rpx/rr);
  vec2 d=sb-sa; float L0=length(d); vec2 dir=L0>.5? d/max(L0,1e-4) : vec2(1.,0.);
  float L=min(L0,260.);
  col.a*=(2.*rr+3.)/(2.*rr+3.+L*.55);
  float along=position.y>.5? L+rr : -rr;
  vec2 s=sa+dir*along+vec2(-dir.y,dir.x)*position.x*rr;
  float w=position.y>.5? pb.w : pa.w, z=position.y>.5? pb.z/pb.w : pa.z/pa.w;
  gl_Position=vec4(s/(.5*uRes)*w, z*w, w);
  vL=vec2(along, position.x*rr); vLen=L; vRad=rr; vCol=col; vSeed=aSeed.xy;
}
vec3 around(vec3 p, vec3 box, float lead, out float edge){
  vec3 c=uCam+uFwd*lead;
  vec3 rel=mod(p-c, box)-box*.5;
  vec3 k=abs(rel)/box;
  edge=smoothstep(.5,.36,max(k.x,max(k.y,k.z)));
  return c+rel;
}
`;

const PFS = `
${NOISE}
uniform sampler2D uDepth;
uniform mat4 uInvVP;
uniform vec3 uCam;
uniform vec2 uRes;
uniform float uAdd, uSoft, uPuff, uT;
in vec2 vL; in float vLen, vRad; in vec4 vCol; in vec2 vSeed; in vec3 vW;
layout(location=0) out vec4 O;
void main(){
  float d=texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r;
  vec2 ndc=gl_FragCoord.xy/uRes*2.-1.;
  vec4 pw=uInvVP*vec4(ndc,d,1.);
  vec3 wp=pw.xyz/pw.w;
  float zs=length(wp-uCam);
  float soft=clamp((zs-length(vW-uCam))/uSoft, 0., 1.);
  if(soft<=0.) discard;
  float x=max(max(-vL.x, vL.x-vLen), 0.);
  float q=length(vec2(x, vL.y))/vRad;
  float m=smoothstep(1.,.12,q);
  vec3 c=vCol.rgb;
  if(uPuff>0.){
    vec2 uv=vec2(vL.x,vL.y)/vRad;
    float n=vn(uv*1.7+vSeed*13.+vec2(0.,-uT*.015))*.65+vn(uv*4.1+vSeed.yx*7.)*.35;
    m=clamp((1.-q*q)*1.7-1.35+n*1.9, 0., 1.)*smoothstep(1.,.7,q);
    c*=.72+.55*n+.2*uv.y;
  }
  float a=vCol.a*m*soft;
  if(a<.002) discard;
  O=vec4(c*a, a*(1.-uAdd));
}`;

const quad = (() => {
  const pos = new Float32Array([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0]);
  return { pos, idx: [0, 1, 2, 2, 1, 3] };
})();

const CAMVEL = { value: new THREE.Vector3() }, FWD = { value: new THREE.Vector3() }, RES = { value: new THREE.Vector2() };
const CAMU = { value: new THREE.Vector3() };
const DEPTHU = { value: null };
const INVVP = { value: new THREE.Matrix4() };

function particles(ctx, count, seed, body, { add = 0, soft = 3, puff = 0, order = 0, trail = 1 } = {}) {
  const r = rng(seed);
  const s = new Float32Array(count * 4);
  for (let i = 0; i < s.length; i++) s[i] = r();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(quad.pos, 3));
  g.setIndex(quad.idx);
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4));
  g.instanceCount = count;
  const uK = { value: 0 };
  const m = mat(PVS + body, PFS, {
    uT: ctx.uT, uCam: CAMU, uCamVel: CAMVEL, uFwd: FWD, uRes: RES, uK, uTrail: { value: trail },
    uDepth: DEPTHU, uInvVP: INVVP, uAdd: { value: add }, uSoft: { value: soft }, uPuff: { value: puff },
  }, {
    transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  const o = new THREE.Mesh(g, m);
  o.frustumCulled = false; o.renderOrder = order;
  return { o, uK, set(k) { uK.value = k; o.visible = k > .002; } };
}

// tire spray boiling off the rear wheels (base follows the hero cars, set from main)
const SPRAY = `
uniform vec3 uBase;
void main(){
  float life=1.1+aSeed.w*1.1;
  float age=fract(uT/life+aSeed.x);
  float a=age*life;
  vec3 P=uBase+vec3((aSeed.z-.5)*1.7, (aSeed.y-.5)*.35, (aSeed.x-.5)*.8);
  P+=vec3((aSeed.y-.5)*.8, 1.1*aSeed.w*aSeed.w, 2.2)*a*(1.-age*.4);
  P+=vec3(0.,-.35*a*a,0.);
  float r=.22+age*(1.1+.8*aSeed.z);
  vec3 c=vec3(.09,.10,.12);
  emit(P, vec3(0.), r, vec4(c, uK*.12*smoothstep(0.,.12,age)*pow(1.-age,1.3)*smoothstep(4.,9.,length(P-uCam))), 0.);
}`;

// steam at the vents
const STEAM = `
uniform vec3 uBase;
void main(){
  float life=2.4+aSeed.w*2.0;
  float age=fract(uT/life+aSeed.x);
  float a=age*life;
  float th=aSeed.y*6.2831;
  vec3 P=uBase+vec3(cos(th)*aSeed.z*1.1, 0., sin(th)*aSeed.z*1.1);
  P+=vec3(.5+aSeed.y*.8, 1.5+aSeed.w, .3)*a*.55;
  float r=.5+age*(2.4+1.6*aSeed.z);
  vec3 c=vec3(.13,.14,.16);
  emit(P, vec3(.4,1.2,.2), r, vec4(c, uK*.17*smoothstep(0.,.1,age)*pow(1.-age,1.2)*smoothstep(3.,9.,length(P-uCam))), .02);
}`;

// drizzle: faint shutter streaks, invisible near the lens (no dust specks)
const DROPS = `
void main(){
  vec3 box=vec3(52.,11.,64.);
  vec3 v=vec3(.4,-9.,-1.5);
  float e; vec3 P=around(aSeed.xyz*box+v*uT*(.7+.6*aSeed.w), box, 18., e);
  vec3 c=vec3(.34,.42,.52);
  emit(P, v, .012+.03*aSeed.w*aSeed.w, vec4(c, uK*e*.5*smoothstep(4.5,11.,length(P-uCam))), 1./80.);
}`;

export async function makeFX(ctx) {
  const group = new THREE.Group();
  RES.value.set(ctx.W, ctx.H);
  const sprayA = particles(ctx, 240, 7, SPRAY, { soft: 2.5, puff: 1, order: 2 });
  sprayA.o.material.uniforms.uBase = { value: new THREE.Vector3(0.55, 0.3, -3.5) };
  const sprayB = particles(ctx, 200, 8, SPRAY, { soft: 2.5, puff: 1, order: 2 });
  sprayB.o.material.uniforms.uBase = { value: new THREE.Vector3(-2.6, 0.3, -3.4) };
  const steamA = particles(ctx, 260, 9, STEAM, { soft: 4, puff: 1, order: 2 });
  steamA.o.material.uniforms.uBase = { value: new THREE.Vector3(-10, 0.1, -24) };
  const steamB = particles(ctx, 260, 10, STEAM, { soft: 4, puff: 1, order: 2 });
  steamB.o.material.uniforms.uBase = { value: new THREE.Vector3(9, 0.1, -54) };
  const drops = particles(ctx, 800, 26, DROPS, { add: .35, soft: 1.2, order: 3, trail: .3 });
  group.add(sprayA.o, sprayB.o, steamA.o, steamB.o, drops.o);
  const a = new THREE.Vector3(), b = new THREE.Vector3();
  return {
    group,
    setDepth(tex) { DEPTHU.value = tex; },
    setInvVP(m) { INVVP.value.copy(m); },
    setCam(p) { CAMU.value.copy(p); },
    setSprayBases(pa, pb) { sprayA.o.material.uniforms.uBase.value.copy(pa); sprayB.o.material.uniforms.uBase.value.copy(pb); },
    update(t, camera) {
      a.copy(ctx.clock.at(Math.max(0, t - .008)).camP); b.copy(ctx.clock.at(Math.min(5, t + .008)).camP);
      CAMVEL.value.subVectors(b, a).multiplyScalar(1 / .016);
      FWD.value.set(0, 0, -1).applyQuaternion(camera.quaternion);
      sprayA.set(1); sprayB.set(1); steamA.set(1); steamB.set(1); drops.set(1);
    },
  };
}
