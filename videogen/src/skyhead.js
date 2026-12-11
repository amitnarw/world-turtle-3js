// 47.0 – 49.5 s : skyline billboard -> window mosaic -> MRI head -> zoom into brain
import * as THREE from 'three';
import { NOISE, BRAIN } from './glsl.js';
import { smooth, lerp, clamp, ASPECT } from './util.js';

const FS_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export { FS_VERT };

const FRAG = /* glsl */`
varying vec2 vUv;
uniform float uAspect, uZoom, uLit, uHead, uCell, uWin, uSharp, uBack, uHeadScale;
uniform vec2 uZoomC;
uniform vec3 uSky, uBld;
${NOISE}
${BRAIN}
float bldH(float x, float w, float seed, float lo, float hi){
  float id = floor(x/w);
  float h = lo + hash11(id*7.13+seed)*(hi-lo);
  if(hash11(id*3.1+seed) > 0.86) h += 0.12;               // towers
  return h;
}
void main(){
  vec2 p = (vUv-.5)*vec2(uAspect,1.);
  p = uZoomC + (p-uZoomC)/uZoom;
  float px = 1.0/496.0/uZoom;
  // sky
  vec3 col = uSky*(0.75+0.55*(p.y+0.5));
  // back skyline
  float hb = bldH(p.x+0.37, 0.085, 11.0, -0.25, 0.22);
  float inB = smoothstep(px, -px, p.y-hb);
  col = mix(col, mix(uSky*0.55, uBld, 0.6), inB*uBack);
  // front skyline
  float hf = bldH(p.x, 0.135, 3.0, -0.38, 0.12);
  float spire = step(abs(fract(p.x/0.135)-0.5), 0.04) * step(hash11(floor(p.x/0.135)*5.3), 0.25)*0.07;
  float inF = smoothstep(px, -px, p.y-(hf+spire));
  col = mix(col, uBld, inF);
  // window / mosaic grid
  vec2 cid = floor(p/uCell);
  vec2 cf = fract(p/uCell);
  vec2 cc = (cid+0.5)*uCell;
  float wr = 0.5*uWin;
  float inWin = step(abs(cf.x-0.5), wr*0.85) * step(abs(cf.y-0.5), wr);
  float hfc = bldH(cc.x, 0.135, 3.0, -0.38, 0.12);
  float lit = step(hash21(cid*1.37), uLit) * step(cc.y, hfc - uCell*0.5);
  vec3 wcol = mix(vec3(1.0,0.72,0.25), vec3(1.0,0.88,0.6), hash21(cid+4.2))*1.4;
  vec4 hc = headCol(cc/uHeadScale, 0.002);
  float hl = hc.a*dot(hc.rgb, vec3(0.3,0.5,0.2));
  float L = mix(lit, clamp(hl*1.6,0.,1.), uHead);
  vec3 mc = mix(wcol, hc.rgb*1.3, uHead);
  col = mix(col, mc*L, inWin*step(0.001,L)) ;
  // sharp head
  vec4 hs = headCol(p/uHeadScale, px/uHeadScale);
  vec3 sharp = hs.rgb*hs.a;
  col = mix(col, sharp, uSharp);
  gl_FragColor = vec4(col, 1.0);
}`;

export class SkyHead {
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uAspect: { value: ASPECT }, uZoom: { value: 1 }, uZoomC: { value: new THREE.Vector2() },
        uLit: { value: 0.3 }, uHead: { value: 0 }, uCell: { value: 0.0155 }, uWin: { value: 0.55 },
        uSharp: { value: 0 }, uBack: { value: 1 }, uSky: { value: new THREE.Color() }, uBld: { value: new THREE.Color() },
        uHeadScale: { value: 0.86 },
      },
    });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.grade = { exposure: 0.8, tone: 0.6, sat: 1.2, contrast: 1.1, teal: 0.1, grain: 0.055, vig: 0.5, bloom: 0.35, bloomTh: 0.9 };
  }
  set(t) {
    const u = t - 47.0, U = this.mat.uniforms;
    // sky colour: pale billboard sky -> saturated yellow -> black
    const pale = [0.5, 0.45, 0.3], yel = [0.85, 0.42, 0.03], dark = [0, 0, 0];
    const a = smooth(-0.1, 0.38, u), b = smooth(0.38, 0.8, u);
    U.uSky.value.setRGB(...pale.map((v, i) => lerp(lerp(v, yel[i], a), dark[i], b)));
    const bg = [0.22, 0.21, 0.18], bd = [0.008, 0.006, 0.004];
    U.uBld.value.setRGB(...bg.map((v, i) => lerp(v, bd[i], smooth(0.0, 0.3, u))));
    U.uBack.value = 1 - smooth(0.2, 0.6, u);
    U.uLit.value = lerp(0.22, 0.55, smooth(0.0, 0.6, u));
    U.uHead.value = smooth(0.45, 0.95, u);
    const shrink = smooth(0.95, 1.32, u);
    U.uCell.value = 0.0155 * Math.pow(1 / 14, shrink);
    U.uWin.value = lerp(0.55, 1.0, smooth(0.75, 1.15, u));
    U.uSharp.value = smooth(1.2, 1.4, u);
    let zoom = 1 + 0.12 * clamp(u, 0, 1.4);
    if (u > 1.4) zoom *= Math.exp(2.7 * Math.pow(u - 1.4, 1.35));
    U.uZoom.value = zoom;
    const bc = [0.05 * 0.86, 0.12 * 0.86];
    const k = smooth(1.25, 1.9, u);
    U.uZoomC.value.set(bc[0] * k, bc[1] * k);
  }
  render(renderer, t, target) {
    this.set(t);
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }
}
