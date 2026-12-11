// 49.0 – 64.3 s : fiery brain tissue, neurons, brain-in-soma, brain orb revealing the map
import * as THREE from 'three';
import { NOISE, BRAIN } from './glsl.js';
import { rng, spline, smooth, lerp, clamp, canvasTex, ASPECT, W, H } from './util.js';

const FIRE_FRAG = /* glsl */`
varying vec2 vUv;
uniform float uZoom, uHoles, uDetail, uBright, uAspect, uDots, uRed;
${NOISE}
float izf(vec2 uv, float z, float seed){
  float s=0., ws=0.;
  float j0=floor(z);
  for(int i=0;i<7;i++){
    float j=j0+float(i);
    float x=j-z;
    float w = smoothstep(-0.05,0.9,x)*smoothstep(6.,3.8,x)*exp2(-0.6*x);
    s += w*vnoise(uv*exp2(x)*1.6 + hash11(j*1.7+seed)*97.);
    ws += w;
  }
  return s/ws;
}
vec3 ramp(float v){
  vec3 c = mix(vec3(0.10,0.0,0.0), vec3(0.55,0.025,0.0), smoothstep(0.0,0.3,v));
  c = mix(c, vec3(0.95,0.16,0.0), smoothstep(0.3,0.55,v));
  c = mix(c, vec3(1.0,0.48,0.04), smoothstep(0.55,0.75,v));
  c = mix(c, vec3(1.0,0.80,0.30), smoothstep(0.75,0.9,v));
  c = mix(c, vec3(1.3,1.05,0.7), smoothstep(0.9,1.0,v));
  return c;
}
void main(){
  vec2 uv = (vUv-.5)*vec2(uAspect,1.)*2.2;
  float z = uZoom;
  vec2 q = vec2(izf(uv, z, 1.), izf(uv+5.2, z, 2.));
  float v = izf(uv + (q-.5)*2.2, z, 3.);
  v = smoothstep(0.25, 0.85, v)*0.82;
  float smoothRed = 0.45 + 0.25*(izf(uv*0.35, z-1.5, 7.)-.5)*2.;
  v = mix(smoothRed, v, uDetail);
  v = v*uBright + uRed;
  vec3 c = ramp(clamp(v,0.,1.));
  float holes = smoothstep(0.47, 0.36, izf(uv*0.7+9., z, 5.));
  c *= 1.0 - holes*uHoles;
  // tiny bright cells
  if(uDots > 0.){
    vec2 g = uv*exp2(fract(z))*9.;
    vec2 id = floor(g); vec2 f = fract(g)-.5;
    vec2 o = (hash22(id+floor(z)*13.)-.5)*0.6;
    float d = length(f-o);
    float on = step(0.72, hash21(id+floor(z)*7.));
    c += vec3(1.0,0.75,0.35)*on*smoothstep(0.12,0.0,d)*uDots*2.;
  }
  gl_FragColor = vec4(c, 1.0);
}`;

const ORB_FRAG = /* glsl */`
varying vec2 vUv;
uniform float uMapMix, uOpacity, uRes;
uniform sampler2D uMap;
uniform vec2 uScreen;
${NOISE}
${BRAIN}
void main(){
  vec2 q = vUv-.5;
  float r = length(q);
  float px = fwidth(r);
  float inside = smoothstep(0.5, 0.5-px*1.5, r);
  if(inside <= 0.) discard;
  // brain inside the glass
  vec4 b = brainCol(q*1.18 + vec2(0.0,-0.02), px*1.18);
  vec3 bg = mix(vec3(0.55,0.04,0.0), vec3(1.0,0.35,0.02), smoothstep(0.5,0.0,r));
  vec3 c = mix(bg, b.rgb*1.15, b.a);
  // map seen through the orb (screen-space so it lines up with the full-frame map)
  vec3 m = texture2D(uMap, gl_FragCoord.xy/uScreen).rgb;
  c = mix(c, m, uMapMix);
  // glass rim & highlight
  float rim = smoothstep(0.36, 0.5, r);
  c = mix(c, vec3(1.0,0.55,0.08)*1.4, rim*0.75*(1.-uMapMix*0.6));
  c += vec3(1.0,0.9,0.7)*smoothstep(0.1,0.0,length(q-vec2(-0.17,0.2)))*0.6;
  gl_FragColor = vec4(c, inside*uOpacity);
}`;

function makeNeuronTex(seed, somaFrac = 0.07, size = 1024) {
  const R = rng(seed);
  return canvasTex(size, size, (g, w, h) => {
    g.translate(w / 2, h / 2);
    g.lineCap = 'round';
    const branch = (x, y, ang, len, width, depth) => {
      let px = x, py = y;
      const steps = 14;
      for (let i = 0; i < steps; i++) {
        ang += (R() - 0.5) * 0.45;
        const nx = px + Math.cos(ang) * len / steps, ny = py + Math.sin(ang) * len / steps;
        const wd = width * (1 - i / steps * 0.75);
        g.strokeStyle = `rgba(255,${190 + 40 * R() | 0},${90 + 40 * R() | 0},1)`;
        g.lineWidth = wd;
        g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
        if (depth < 3 && R() < 0.12) branch(nx, ny, ang + (R() < 0.5 ? -1 : 1) * (0.4 + R() * 0.6), len * (0.35 + R() * 0.3), wd * 0.6, depth + 1);
        px = nx; py = ny;
      }
      if (depth < 3) {
        branch(px, py, ang - 0.4 - R() * 0.3, len * 0.5, width * 0.35, depth + 1);
        branch(px, py, ang + 0.4 + R() * 0.3, len * 0.5, width * 0.35, depth + 1);
      }
    };
    const soma = w * somaFrac;
    g.shadowColor = 'rgba(255,150,40,0.9)'; g.shadowBlur = 14;
    const n = 5 + (R() * 4 | 0);
    for (let i = 0; i < n; i++) {
      const a = i / n * Math.PI * 2 + R() * 0.6;
      branch(Math.cos(a) * soma * 0.7, Math.sin(a) * soma * 0.7, a, w * (0.16 + R() * 0.2), soma * 0.45, 0);
    }
    g.shadowBlur = 30;
    const gr = g.createRadialGradient(-soma * 0.2, -soma * 0.25, soma * 0.05, 0, 0, soma);
    gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.5, 'rgba(255,215,110,1)'); gr.addColorStop(1, 'rgba(255,150,40,1)');
    g.fillStyle = gr;
    g.beginPath(); g.ellipse(0, 0, soma, soma * 0.82, R() * 3, 0, Math.PI * 2); g.fill();
  });
}

const CAMZ = [[48.8, 6], [49, 0], [52, -55], [55.6, -132], [58, -178], [61, -238], [63.5, -290], [64.4, -308]];

export class Neuro {
  constructor(renderer, map) {
    this.map = map;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(40, ASPECT, 0.05, 1000);
    this.scene.add(this.cam);
    // fire backdrop attached to camera
    this.fire = new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: FIRE_FRAG, depthWrite: false,
      uniforms: { uZoom: { value: 0 }, uHoles: { value: 0 }, uDetail: { value: 1 }, uBright: { value: 1 }, uAspect: { value: ASPECT }, uDots: { value: 0 }, uRed: { value: 0 } },
    });
    const d = 250, hh = 2 * d * Math.tan(20 * Math.PI / 180) * 1.05;
    const fp = new THREE.Mesh(new THREE.PlaneGeometry(hh * ASPECT, hh), this.fire);
    fp.position.z = -d; fp.renderOrder = -1;
    this.cam.add(fp);
    // neurons
    this.texs = [];
    for (let i = 0; i < 7; i++) this.texs.push(makeNeuronTex(100 + i));
    const heroTex = makeNeuronTex(777, 0.05);
    this.neurons = [];
    const R = rng(5);
    const addN = (x, y, z, s, tex, op = 1) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({
        map: tex, transparent: true, depthWrite: false, color: new THREE.Color(1.15, 0.78, 0.42),
      }));
      m.position.set(x, y, z); m.rotation.z = R() * Math.PI * 2;
      this.scene.add(m); this.neurons.push({ m, base: op });
      return m;
    };
    const cluster = (z0, z1, n, smin, smax, spread, hole) => {
      for (let i = 0; i < n; i++) {
        let x = (R() - 0.5) * spread * 2.4, y = (R() - 0.5) * spread;
        const z = lerp(z0, z1, R());
        if (hole && Math.abs(x) < 9 && Math.abs(y) < 5) { x += Math.sign(x || 1) * 9; }
        addN(x, y, z, lerp(smin, smax, R()), this.texs[(R() * this.texs.length) | 0]);
      }
    };
    cluster(-70, -132, 38, 9, 20, 26, true);
    cluster(-195, -262, 60, 6, 14, 24, false);
    // hero neuron with a brain in its soma
    this.hero = addN(0.3, -0.2, -136.5, 60, heroTex);
    this.hero.rotation.z = 0.4;
    this.orbMat = (opacity) => new THREE.ShaderMaterial({
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
      fragmentShader: ORB_FRAG, transparent: true, depthWrite: false,
      uniforms: { uMapMix: { value: 0 }, uOpacity: { value: opacity }, uMap: { value: null }, uScreen: { value: new THREE.Vector2(W, H) }, uRes: { value: H } },
    });
    this.heroBrain = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 6.2), this.orbMat(1));
    this.heroBrain.position.set(0.3, -0.2, -136.45);
    this.scene.add(this.heroBrain);
    // final orb
    this.orb = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 6.4), this.orbMat(1));
    this.orb.position.set(0, 0, -303.5);
    this.scene.add(this.orb);
    this.mapRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
    this.orb.material.uniforms.uMap.value = this.mapRT.texture;
    this.grade = { exposure: 0.78, tone: 0.6, sat: 1.25, contrast: 1.12, teal: 0.0, grain: 0.055, vig: 0.55, bloom: 0.3, bloomTh: 0.95 };
  }
  set(t) {
    const z = spline(CAMZ, t);
    this.cam.position.set(Math.sin(t * 0.6) * 0.3, Math.cos(t * 0.5) * 0.2, z);
    this.cam.rotation.set(0, 0, Math.sin(t * 0.35) * 0.06 + (t - 49) * 0.012);
    this.cam.updateMatrixWorld(true);
    const F = this.fire.uniforms;
    // zoom (log2 scale) – keeps rushing forward
    F.uZoom.value = (t - 49) * 0.95 + 3.0 * smooth(55.3, 56.1, t) + 2.0 * smooth(57.8, 58.4, t) + 1.5 * smooth(63.0, 64.0, t);
    F.uHoles.value = smooth(49.6, 50.4, t) * (1 - smooth(51.9, 52.6, t)) + 0.5 * smooth(56.6, 57.2, t) * (1 - smooth(57.8, 58.3, t));
    F.uDetail.value = lerp(1.0, 0.45, smooth(52.0, 52.8, t) * (1 - smooth(55.4, 55.9, t))) * lerp(1, 0.5, smooth(59.5, 61, t));
    F.uBright.value = lerp(1.15, 0.95, smooth(49.0, 49.8, t)) * lerp(1, 0.85, smooth(60, 62, t));
    F.uRed.value = 0.12 * smooth(59.5, 61, t);
    F.uDots.value = smooth(57.9, 58.6, t) * (1 - smooth(60.2, 61.0, t));
    const camPos = this.cam.position;
    for (const n of this.neurons) {
      const dist = camPos.z - n.m.position.z;
      n.m.visible = dist > 0.2 && dist < 90;
      n.m.material.opacity = n.base * smooth(80, 40, dist) * smooth(0.3, 3.0, dist);
    }
    // hero brain-in-soma fades as we pass through it
    const hd = camPos.z - this.heroBrain.position.z;
    this.heroBrain.visible = hd > 0.15 && hd < 90;
    this.heroBrain.material.uniforms.uOpacity.value = smooth(80, 40, hd) * smooth(0.3, 1.6, hd);
    const od = camPos.z - this.orb.position.z;
    this.orb.visible = od > 0.1;
    this.orb.material.uniforms.uOpacity.value = smooth(70, 45, od);
    this.orb.material.uniforms.uMapMix.value = smooth(62.6, 63.6, t);
  }
  render(renderer, t, target) {
    this.set(t);
    if (t > 62.4) {
      this.map.render(renderer, t, this.mapRT);
    }
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1); renderer.clear();
    renderer.render(this.scene, this.cam);
  }
}
