// 73.3 – 78 s : cream "Directed by" card, then sky with a building corner
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { FS_VERT } from './skyhead.js';
import { smooth, ASPECT } from './util.js';

const FRAG = /* glsl */`
varying vec2 vUv;
uniform float uAspect, uSky, uT, uBright;
${NOISE}
void main(){
  vec2 p = (vUv-.5)*vec2(uAspect,1.);
  vec3 cream = vec3(0.824,0.780,0.659);
  float m = fbm4(p*3.0 + uT*0.05) - 0.5;
  vec3 c = cream*(1.0 + m*0.035);
  c *= 1.0 - 0.05*dot(p,p);
  // sky + building edge at the end
  vec3 sky = vec3(0.80,0.80,0.78) + vec3(-0.02,0.0,0.03)*p.y;
  float a = uSky;
  vec2 q = p - vec2(-1.25 + 0.15*a, -0.62 + 0.2*a);
  float bld = step(sdBox(rot2(-0.5)*(p - vec2(-1.36 + 0.14*a, -0.66 + 0.1*a)), vec2(0.15, 0.45)), 0.0);
  sky = mix(sky, vec3(0.42,0.42,0.43) + 0.04*vnoise(p*40.), bld*smoothstep(0.3,0.9,a));
  c = mix(c, sky, a);
  c = mix(c, vec3(0.97,0.96,0.92), uBright);
  gl_FragColor = vec4(srgb2lin(c), 1.0);
}`;

export class EndCard {
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: { uAspect: { value: ASPECT }, uSky: { value: 0 }, uT: { value: 0 }, uBright: { value: 0 } },
    });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.grade = { exposure: 1.0, tone: 0.0, sat: 1.0, contrast: 1.0, teal: 0.0, grain: 0.035, vig: 0.15, bloom: 0.0, bloomTh: 1.0 };
  }
  render(renderer, t, target) {
    const U = this.mat.uniforms;
    U.uT.value = t;
    U.uSky.value = smooth(76.9, 77.7, t);
    U.uBright.value = 1 - smooth(73.3, 74.0, t);
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }
}
