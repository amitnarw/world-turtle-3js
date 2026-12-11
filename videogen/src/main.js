import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { TexturePass } from 'three/addons/postprocessing/TexturePass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { W, H, smooth } from './util.js';
import { City } from './city.js';
import { SkyHead, FS_VERT } from './skyhead.js';
import { Neuro } from './neuro.js';
import { MapScene } from './map.js';
import { EndCard } from './endcard.js';
import { drawCredits, initCredits } from './credits.js';

const params = new URLSearchParams(location.search);
const SUB = +(params.get('sub') || 6);         // motion-blur sub-frames
const SHUTTER = 0.5 / 30;
const GLASS_EV = [[20.85, 1, 0.09], [21.08, 0.5, 0.08], [22.41, 1, 0.13], [22.79, 0.5, 0.09], [24.15, 1, 0.09], [24.24, 0.45, 0.07]]; // [t, amp, width] glass crossings                       // 180° shutter

await document.fonts.load('700 100px RC');
await document.fonts.load('400 100px RC');
await document.fonts.load('300 100px RC');

const canvas = document.getElementById('gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H, false);
renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;

const tmpRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
const accRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });

const accMat = new THREE.ShaderMaterial({
  vertexShader: FS_VERT,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tex; uniform float w; void main(){ gl_FragColor = vec4(texture2D(tex, vUv).rgb*w, 1.0); }`,
  uniforms: { tex: { value: null }, w: { value: 1 } },
  blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation,
  depthTest: false, depthWrite: false, transparent: true,
});
const accScene = new THREE.Scene();
accScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), accMat));
const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

// segments
const sky = new SkyHead();
const map = new MapScene();
const city = new City(renderer, sky);
const neuro = new Neuro(renderer, map);
const end = new EndCard();

function layers(t) {
  const L = [];
  const x1 = smooth(47.22, 47.38, t), x2 = smooth(49.0, 49.45, t), x3 = smooth(63.85, 64.25, t), x4 = smooth(73.3, 73.75, t);
  const add = (s, w) => { if (w > 0.002) L.push([s, w]); };
  add(city, 1 - x1); add(sky, x1 * (1 - x2)); add(neuro, x2 * (1 - x3)); add(map, x3 * (1 - x4)); add(end, x4);
  return L;
}

// post: bloom + grade
const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }));
composer.setPixelRatio(1); composer.setSize(W, H);
const texPass = new TexturePass(accRT.texture);
composer.addPass(texPass);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.8, 0.55, 0.6);
composer.addPass(bloom);
const grade = new ShaderPass({
  uniforms: {
    tDiffuse: { value: null }, uExposure: { value: 1 }, uTone: { value: 0.6 }, uSat: { value: 1.1 }, uContrast: { value: 1.08 },
    uTeal: { value: 0.5 }, uGrain: { value: 0.05 }, uVig: { value: 0.5 }, uSeed: { value: 0 }, uGlass: { value: 0 }, uRes: { value: new THREE.Vector2(W, H) },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: /* glsl */`
    varying vec2 vUv; uniform sampler2D tDiffuse;
    uniform float uExposure, uTone, uSat, uContrast, uTeal, uGrain, uVig, uSeed, uGlass; uniform vec2 uRes;
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.,1.); }
    vec3 toSRGB(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c,vec3(1./2.4))-0.055, step(0.0031308,c)); }
    float h(vec2 p){ vec3 p3=fract(vec3(p.xyx)*.1031); p3+=dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
    void main(){
      vec2 uv = vUv;
      float gl = clamp(uGlass, 0., 1.2);
      vec2 q2 = (vUv-.5)*vec2(1.35,1.);
      if(gl > 0.001){
        uv += q2 * gl * 0.05 * smoothstep(0.95, 0.12, length(q2));
        uv += (vec2(h(vUv*uRes+7.1), h(vUv*uRes+3.3))-.5) * gl * 0.003;
      }
      vec3 c0 = texture2D(tDiffuse, uv).rgb;
      if(gl > 0.001){
        c0.r = texture2D(tDiffuse, uv + q2*gl*0.0025).r;
        c0.b = texture2D(tDiffuse, uv - q2*gl*0.0025).b;
      }
      vec3 c = c0*uExposure*(1.0+gl*0.12);
      c = mix(clamp(c,0.,1.), aces(c*1.3), uTone);
      c = toSRGB(c);
      float l = dot(c, vec3(.2126,.7152,.0722));
      c = mix(vec3(l), c, uSat);
      c += (vec3(-0.035,0.015,0.05)*(1.-smoothstep(0.,.55,l)) + vec3(0.045,0.012,-0.045)*smoothstep(.35,1.,l))*uTeal;
      c = (c-.5)*uContrast+.5;
      vec2 q = (vUv-.5)*vec2(1.5,1.);
      c *= mix(1., smoothstep(1.15, .25, length(q)), uVig);
      float g = h(vUv*uRes + uSeed*17.13) + h(vUv*uRes*0.5 + uSeed*3.7) - 1.0;
      c += g*uGrain*(0.6+0.4*(1.-l));
      gl_FragColor = vec4(clamp(c,0.,1.), 1.);
    }`,
});
composer.addPass(grade);

const ov = document.getElementById('ov').getContext('2d');
initCredits(ov);

const GKEYS = ['exposure', 'tone', 'sat', 'contrast', 'teal', 'grain', 'vig', 'bloom', 'bloomTh'];
function renderFrame(t) {
  renderer.setRenderTarget(accRT);
  renderer.setClearColor(0x000000, 1);
  renderer.clear();
  for (let s = 0; s < SUB; s++) {
    const ts = t + ((s + 0.5) / SUB - 0.5) * SHUTTER;
    for (const [seg, w] of layers(ts)) {
      seg.render(renderer, ts, tmpRT);
      accMat.uniforms.tex.value = tmpRT.texture;
      accMat.uniforms.w.value = w / SUB;
      renderer.setRenderTarget(accRT);
      renderer.render(accScene, orthoCam);
    }
  }
  // blended grade
  const g = Object.fromEntries(GKEYS.map((k) => [k, 0]));
  for (const [seg, w] of layers(t)) for (const k of GKEYS) g[k] += seg.grade[k] * w;
  const U = grade.uniforms;
  U.uExposure.value = g.exposure; U.uTone.value = g.tone; U.uSat.value = g.sat; U.uContrast.value = g.contrast;
  U.uTeal.value = g.teal; U.uGrain.value = g.grain; U.uVig.value = g.vig; U.uSeed.value = Math.round(t * 30) % 997;
  bloom.strength = g.bloom; bloom.threshold = g.bloomTh; bloom.radius = 0.55;
  let glass = 0; for (const [te, amp, w] of GLASS_EV) { const d = (t - te) / w; glass += amp * Math.exp(-d * d); }
  grade.uniforms.uGlass.value = Math.min(glass, 1.2);
  bloom.strength *= (1 + 0.2 * Math.min(glass, 1.2));
  renderer.setRenderTarget(null);
  composer.render();
  drawCredits(ov, t);
  renderer.getContext().finish();
}

window.renderFrame = (t) => { renderFrame(t); return true; };
window.ready = true;
document.title = 'ready';
if (params.get('t')) renderFrame(+params.get('t'));
