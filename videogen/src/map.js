// 63.4 – 73.8 s : procedural satellite map of a Manhattan-like island, infinite zoom to a rooftop
import * as THREE from 'three';
import { NOISE } from './glsl.js';
import { FS_VERT } from './skyhead.js';
import { spline, smooth, lerp, ASPECT, H } from './util.js';

const FRAG = /* glsl */`
varying vec2 vUv;
uniform float uAspect, uScale, uRot, uOrange, uWhite, uPxBase;
uniform vec2 uCenter, uTarget;
${NOISE}

float hwM(float y){
  float w = 1050.*smoothstep(-350., 1400., y);
  w += 650.*smoothstep(700.,2600.,y)*(1.-smoothstep(3300.,6200.,y));
  w += 120.*smoothstep(5000., 9000., y);
  w -= 380.*smoothstep(14500., 20500., y);
  return w;
}
float cxM(float y){ return 260.*sin(y/5200.); }

// signed: + land, - water (metres)
float landDist(vec2 p){
  float y=p.y, x=p.x-cxM(y);
  float man = min(min(hwM(y)-abs(x), y+300.), 21800.-y);
  float hud = 1350. + 220.*sin(y/3300.);
  float nj = -(x + hwM(max(y,2200.)) + hud);
  float er = 640. + 260.*sin(y/2100.+1.);
  float bk = x - (hwM(clamp(y,1600.,14000.)) + er);
  float land = max(man, max(nj, bk));
  float bay = (length((p-vec2(-1500.,-5600.))/vec2(1.0,1.2)) - 4400.);
  land = min(land, bay);
  float gov = -sdEl(p, vec2(1450.,-1500.), vec2(560.,420.));
  land = max(land, gov);
  float rv = -sdBox(vec2(x-(hwM(y)+er*0.5), y-8500.), vec2(70.,1900.));
  land = max(land, rv);
  float xr = -8600. + 900.*sin(y/2600.) + 380.*sin(y/870.+2.);
  land = min(land, abs(p.x-xr)-150.);
  float xr2 = -12800. + 700.*sin(y/3100.+1.) + 250.*sin(y/650.);
  land = min(land, abs(p.x-xr2)-120.);
  land = min(land, (length((p-vec2(-11200.,-7000.))/vec2(1.,3.2))-1900.));
  land = min(land, (p.y+15500.) + 1500.*sin(p.x/4000.));
  // creeks
  float ck = abs(p.y - 26000. - 600.*sin(p.x/1800.)) - 90.;
  land = min(land, ck);
  land += (fbm4(p/800.)-.5)*300. + (vnoise(p/110.)-.5)*50.;
  // piers
  float pierZone = step(-300., y)*step(y, 12500.)*step(abs(abs(x)-hwM(y)-200.), 400.);
  float stripe = step(fract(y/165.), 0.26);
  float plen = 110. + 160.*hash11(floor(y/165.));
  if(land<0. && land>-plen && pierZone>0. && stripe>0.) land = 3.;
  return land;
}

void gridFrame(vec2 p, out vec2 g, out vec2 sp, out vec2 sw, out float base){
  float y=p.y, x=p.x-cxM(y);
  bool man = abs(x) < hwM(y)+300. && y>-400. && y<21900.;
  if(man && y>3300.){
    g = vec2(x+40., y); sp = vec2(262., 80.); sw = vec2(30., 18.);
    base = 22. + 80.*smoothstep(6500.,7800.,y)*(1.-smoothstep(9700.,10400.,y));
    return;
  }
  vec2 pp = p + (vec2(vnoise(p/650.), vnoise(p/650.+7.))-.5)*600.;
  vec2 rc = floor(pp/1800.);
  float ang = (hash21(rc)-.5)*1.5;
  g = rot2(ang)*p;
  sp = vec2(85.+hash21(rc+1.)*95., 58.+hash21(rc+2.)*45.);
  sw = vec2(15.,11.);
  base = man ? (y<1900. ? 95. : 26.) : 11.;
}

// lot evaluation
float lotAt(vec2 p, out vec3 rc, out float street, out vec2 lf, out vec2 lsz, out float lid, out vec2 sdist){
  vec2 g, sp, sw; float base;
  gridFrame(p, g, sp, sw, base);
  vec2 bid = floor(g/sp);
  vec2 bf = g - bid*sp;
  vec2 b = bf - sw;
  vec2 inner = sp - sw;
  sdist = min(bf, sp-bf+0.) ; sdist = vec2(min(bf.x, 1e4), min(bf.y,1e4));
  street = (b.x < 0. || b.y < 0.) ? 1. : 0.;
  float bh = hash21(bid);
  float lw = 7. + bh*13.;
  bool alongX = inner.x > inner.y;
  vec2 bb = alongX ? b : b.yx; vec2 bi = alongX ? inner : inner.yx;
  float li = floor(bb.x/lw);
  float nl = max(1., floor(bi.x/lw));
  li = min(li, nl-1.);
  float lwx = bi.x/nl;
  float hlf = bi.y > 40. ? step(bi.y*0.5, bb.y) : 0.;
  float hy = bi.y > 40. ? bi.y*0.5 : bi.y;
  vec2 lpos = vec2(bb.x - li*lwx, bb.y - hlf*hy);
  lf = lpos; lsz = vec2(lwx, hy);
  lid = hash21(bid*13.1 + vec2(li, hlf)*7.7);
  float h = base*(0.25 + 1.9*lid*lid);
  if(hash21(bid+vec2(li,hlf)+0.5) > 0.93) h *= 2.2;
  // roof palette
  float r2 = hash21(bid*3.3 + vec2(li,hlf));
  vec3 c = vec3(0.47,0.46,0.44);
  if(r2 < 0.18) c = vec3(0.20,0.20,0.21);
  else if(r2 < 0.38) c = vec3(0.62,0.60,0.56);
  else if(r2 < 0.52) c = vec3(0.86,0.84,0.79);
  else if(r2 < 0.70) c = vec3(0.58,0.52,0.44);
  else if(r2 < 0.78) c = vec3(0.40,0.36,0.33);
  c *= 0.9 + 0.2*hash21(bid+vec2(li*3.,hlf));
  // parks
  if(bh < 0.025) { c = vec3(0.24,0.33,0.18); h = 0.; }
  float y = p.y, x = p.x - cxM(y);
  if(abs(x+40.) < 400. && y > 9900. && y < 13900.) { c = vec3(0.22,0.32,0.17); h = 0.; street = 0.; }
  rc = c;
  return street > 0.5 ? 0. : h;
}

vec3 coarseCol(vec2 p){
  float n = fbm4(p/900.);
  vec3 urban = mix(vec3(0.43,0.42,0.39), vec3(0.55,0.53,0.48), n);
  float far = smoothstep(7000., 16000., length(p-vec2(0.,8000.)));
  vec3 green = mix(vec3(0.27,0.33,0.2), vec3(0.42,0.44,0.3), fbm4(p/1500.+3.));
  return mix(urban, green, 0.55*far*smoothstep(0.45,0.7,fbm4(p/2500.)));
}

void main(){
  vec2 s = (vUv-.5)*vec2(uAspect,1.)*uScale;
  vec2 p = uCenter + rot2(uRot)*s;
  float px = uScale/uPxBase;
  float land = landDist(p);
  vec3 water = vec3(0.045,0.06,0.07) + 0.03*fbm4(p/300.);
  vec3 col = coarseCol(p);
  // urban grain so mid zoom reads as dense city fabric
  float gs = max(px*1.4, 12.);
  float grain = vnoise(p/gs)*0.6 + vnoise(p/(gs*0.5)+3.)*0.4;
  col *= 0.72 + 0.56*grain;
  float det = smoothstep(32., 11., px);
  if(det > 0.0){
    vec3 rc; float street; vec2 lf, lsz, sd; float lid;
    float h0 = lotAt(p, rc, street, lf, lsz, lid, sd);
    vec2 g0, sp0, sw0; float base0; gridFrame(p, g0, sp0, sw0, base0);
    vec2 bf0 = g0 - floor(g0/sp0)*sp0;
    float aa = px*0.75;
    float scov = max(smoothstep(sw0.x+aa, sw0.x-aa, bf0.x), smoothstep(sw0.y+aa, sw0.y-aa, bf0.y));
    if(rc.g > rc.r*1.2) scov = street;            // parks keep their own mask
    vec3 blockAvg = vec3(0.52,0.505,0.47)*(0.8+0.4*hash21(floor(g0/sp0)));
    blockAvg *= 0.75 + 0.5*vnoise(p/max(px*1.3, 3.));
    vec3 lotC = mix(blockAvg,rc*(0.92 + 0.16*vnoise(p*0.7)), smoothstep(7., 2.2, px));
    vec3 dc;
    {
      dc = vec3(0.30,0.30,0.30);
      // cars along streets at close range
      if(px < 0.5){
        vec2 g, sp, sw; float base; gridFrame(p, g, sp, sw, base);
        vec2 bf = g - floor(g/sp)*sp;
        bool av = bf.x < sw.x;
        float along = av ? g.y : g.x; float across = av ? bf.x : bf.y; float wid = av ? sw.x : sw.y;
        float lane = floor(across/3.2);
        float slot = floor(along/7.5);
        float hh = hash21(vec2(slot, lane + (av?0.:50.)) + floor(g/sp));
        float inCar = step(abs(fract(along/7.5)-0.5), 0.31)*step(abs(fract(across/3.2)-0.5),0.3)*step(hh,0.22)*step(across, wid-1.);
        vec3 cc = hh < 0.08 ? vec3(0.95,0.72,0.08) : (hh < 0.14 ? vec3(0.9) : vec3(0.08));
        dc = mix(dc, cc, inCar);
      }
      // sidewalk band
      vec2 g, sp, sw; float base; gridFrame(p, g, sp, sw, base);
      vec2 bf = g - floor(g/sp)*sp;
      float sideW = 3.5;
      float sdw = max(step(sw.x-sideW, bf.x)*step(bf.x, sw.x), step(sw.y-sideW, bf.y)*step(bf.y, sw.y));
      sdw = max(sdw, max(step(bf.x, sideW)*step(sw.y, bf.y), step(bf.y, sideW)*step(sw.x, bf.x)));
      dc = mix(dc, vec3(0.55,0.54,0.51), sdw*smoothstep(3., 0.6, px));
    }
    vec3 streetC = dc;
    {
      dc = lotC;
      // parapet edge
      float e = min(min(lf.x, lsz.x-lf.x), min(lf.y, lsz.y-lf.y));
      dc *= 1.0 - 0.35*smoothstep(1.0, 0.2, e/max(px*1.5,0.4))*smoothstep(4., 1., px);
      // rooftop details
      if(px < 0.8){
        vec2 cid = floor(lf/5.);
        vec2 cf = fract(lf/5.);
        float hu = hash21(cid + lid*91.);
        float unit = step(hu, 0.22) * step(abs(cf.x-0.5), 0.25+0.15*hu) * step(abs(cf.y-0.5), 0.2+0.2*hu);
        dc = mix(dc, vec3(0.75,0.75,0.73), unit*smoothstep(0.8,0.2,px));
        float ush = step(hu, 0.22)*step(abs(cf.x-0.38), 0.25+0.15*hu)*step(abs(cf.y-0.38), 0.2+0.2*hu)*(1.-unit);
        dc *= 1.0 - 0.45*ush*smoothstep(0.8,0.2,px);
      }
    }
    dc = mix(dc, streetC, scov);
    // shadows (sun from upper-right in map space)
    vec2 sdir = normalize(vec2(0.55, 0.83));
    float sh = 0.;
    if(px < 6.) for(int k=0;k<5;k++){
      float d = (k==0)?3.:(k==1)?8.:(k==2)?16.:(k==3)?30.:55.;
      vec3 r; float st; vec2 a,b2,c2; float l2;
      float hq = lotAt(p + sdir*d, r, st, a, b2, l2, c2);
      sh = max(sh, step(h0 + d*1.15, hq));
    }
    dc *= 1.0 - 0.62*sh*smoothstep(6., 2., px);
    // white target roof (only once it is a few pixels wide)
    col = mix(col, dc, det);
  }
  float wm = smoothstep(-px*1.2, px*1.2, land);
  col = mix(water, col, wm);
  // orange "inside the brain" tint
  float l = dot(col, vec3(0.3,0.55,0.15));
  vec3 org = mix(vec3(0.35,0.05,0.0), vec3(1.0,0.62,0.12), smoothstep(0.05,0.55,l)) * (0.6 + 1.1*l);
  org = mix(org, vec3(0.28,0.04,0.0), (1.-wm)*0.8);
  col = mix(col, org, uOrange);
  col = mix(col, vec3(0.95,0.93,0.87), uWhite);
  gl_FragColor = vec4(srgb2lin(col), 1.0);
}`;

const ZOOM = [
  [62.8, 60000], [63.4, 52000], [64.3, 36000], [65.3, 23000], [66.3, 14500], [67.3, 8200], [68.3, 4300],
  [69.3, 2200], [70.3, 1050], [71.3, 500], [72.3, 215], [73.0, 95], [73.6, 38], [74.2, 18],
].map(([t, v]) => [t, Math.log(v)]);

export class MapScene {
  constructor() {
    this.mat = new THREE.ShaderMaterial({
      vertexShader: FS_VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false,
      uniforms: {
        uAspect: { value: ASPECT }, uScale: { value: 50000 }, uRot: { value: 0 }, uOrange: { value: 1 }, uWhite: { value: 0 },
        uCenter: { value: new THREE.Vector2() }, uTarget: { value: new THREE.Vector2(-160, 2930) }, uPxBase: { value: H },
      },
    });
    this.scene = new THREE.Scene();
    this.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat));
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.grade = { exposure: 1.0, tone: 0.25, sat: 1.0, contrast: 1.12, teal: 0.18, grain: 0.05, vig: 0.45, bloom: 0.12, bloomTh: 1.0 };
  }
  set(t, pxBase = H) {
    const U = this.mat.uniforms;
    const S = Math.exp(spline(ZOOM, t));
    U.uScale.value = S;
    U.uPxBase.value = pxBase;
    const T = U.uTarget.value;
    const k = Math.pow(Math.min(1, S / 52000), 0.75);
    U.uCenter.value.set(T.x + (-900 - T.x) * k, T.y + (6500 - T.y) * k);
    U.uRot.value = 0.62 - 0.45 * (1 - Math.log(S / 18) / Math.log(60000 / 18));
    U.uOrange.value = 1 - smooth(64.25, 65.5, t);
    U.uWhite.value = smooth(72.85, 73.6, t);
  }
  render(renderer, t, target, pxBase) {
    this.set(t, pxBase);
    renderer.setRenderTarget(target);
    renderer.render(this.scene, this.cam);
  }
}
