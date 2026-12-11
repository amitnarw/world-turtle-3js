// Limitless intro v2 — faithful-code homage to the film's credits sequence.
// 78 s structure sampled frame-by-frame from the reference: mirrored aerial drop,
// street rush with in-scene LIMITLESS letters, taxi/police close-ups with integrated
// credit text, wet-street and sidewalk-commerce segments, Times Square, a fiery
// brain interior, a satellite Manhattan reveal, and a blown-out sky finale.
// Everything is procedural three.js (canvas-generated textures, no footage/models).
import * as THREE from 'three';
import { rt, Pass, clamp, smooth, lerp, rng } from './lib.js';

const qs = new URLSearchParams(location.search);
const W = +(qs.get('w') || 1280), H = Math.round(W * 9 / 16);
const FPS = 30, DUR = 78, N = FPS * DUR;
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x182640, 0.0012);
const camera = new THREE.PerspectiveCamera(62, W / H, 0.08, 12000);
const SPPQ = +(qs.get('spp') || 2);
const rtScene = rt(W, H, { samples: 4, depthTex: true });
const rtAcc = rt(W, H, {});
const copyAdd = new Pass(`uniform sampler2D t; uniform float k; in vec2 vUv; layout(location=0) out vec4 O;
  void main(){ vec3 v=textureLod(t,vUv,0.).rgb; if(!(v.r+v.g+v.b>=0.&&v.r+v.g+v.b<1e5)) v=vec3(0.); O=vec4(v*k,1.); }`,
  { t: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
const R = rng(2011);

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// monotone-cubic clock helpers (camera path keys, sampled from the reference beats)
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) {
    if (d[i - 1] * d[i] <= 0) { m[i] = 0; continue; }
    const w1 = 2 * h[i] + h[i - 1], w2 = h[i] + 2 * h[i - 1];
    m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i]);
  }
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const hh = h[i], u = (x - xs[i]) / hh, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * hh * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * hh * m[i + 1];
  };
}
const keyed = (pairs, idx = 1) => pchip(pairs.map(p => p[0]), pairs.map(p => p[idx]));
const zAt = keyed([[0,190],[4,120],[8,30],[12,-60],[16,-135],[18,-178],[20,-204],[22,-218],[24,-238],[26,-285],[27,-330],[29,-345],[31,-390],[33,-465],[36,-540],[40,-615],[44,-700],[48,-795],[52,-905],[54,-1005],[58,-1125],[62,-1245],[68,-1350],[70,-1230],[73,-1410],[75,-1330],[78,-1385]]);
const yAt = keyed([[0,95],[4,68],[8,44],[12,16],[16,8],[20,2.4],[22,2.0],[24,1.9],[26,1.5],[27,1.8],[28,2.2],[30,2.4],[32,1.6],[33,1.55],[36,2.0],[40,1.9],[44,2.6],[48,6],[52,12],[54,18],[58,25],[62,29],[68,32],[70,385],[73,300],[75,95],[78,34]]);
const xAt = keyed([[0,0],[8,3],[12,0],[16,1],[20,3],[22,3],[24,2],[26,0],[27,0.5],[28,2.5],[30,6],[32,0],[34,0],[36,-15],[40,-17],[44,-12],[48,4],[52,0],[78,1]]);
const lookXAt = keyed([[0,0],[34,0],[38,-13],[42,-13],[46,0],[78,0]]);
const lookYAt = keyed([[0,-70],[4,-35],[8,-5],[12,7],[16,9],[20,4],[24,3],[28,5],[32,5],[36,3],[40,3],[44,4],[48,14],[52,20],[54,22],[58,26],[62,24],[68,20],[70,-40],[73,-40],[75,12],[78,120]]);
const lookZAt = keyed([[0,-40],[4,-90],[8,-250],[12,-300],[16,-350],[20,-450],[24,-500],[28,-650],[32,-750],[36,-800],[40,-850],[44,-950],[48,-1010],[52,-1150],[54,-1300],[58,-1400],[62,-1450],[68,-1500],[70,-1410],[73,-1430],[75,-1450],[78,-1520]]);
const fovAt = keyed([[0,55],[4,60],[8,68],[12,74],[16,78],[20,86],[24,84],[28,78],[32,72],[36,64],[40,64],[44,70],[48,72],[52,64],[54,62],[62,68],[68,66],[70,50],[73,54],[75,62],[78,66]]);
const rollAt = keyed([[0,0],[6,-0.15],[9,-0.48],[12,-0.35],[15,-0.05],[18,0],[36,0.06],[44,0],[54,0.1],[68,0],[78,0]]);

// ---------------------------------------------------------------- sky
const skyUni = { uTime: { value: 0 }, uBrain: { value: 0 }, uBlow: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(5000, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUni,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `precision highp float; varying vec3 vD; uniform float uTime, uBrain, uBlow;
    float hash(vec3 p){ p = fract(p*.3183099 + vec3(.1,.2,.3)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){
      float up = clamp(vD.y, -1., 1.);
      vec3 dusk = mix(vec3(.95,.52,.26), vec3(.14,.22,.46), smoothstep(-.02,.28,up));
      dusk = mix(dusk, vec3(.012,.025,.09), smoothstep(.25,.75,up));
      vec3 brain = mix(vec3(.12,.03,.02), vec3(.01,.005,.02), smoothstep(-.1,.6,up));
      vec3 col = mix(dusk, brain, uBrain);
      vec3 cell = floor(vD * 220.);
      float s = step(.9975, hash(cell)) * smoothstep(.05,.4,up);
      col += vec3(.8,.9,1.) * s * (0.3+0.7*uBrain);
      vec3 blown = mix(vec3(.96,.93,.84), vec3(.82,.86,.86), smoothstep(0.,.6,up));
      col = mix(col, blown, uBlow);
      gl_FragColor = vec4(col, 1.);
    }`,
}));
sky.frustumCulled = false; scene.add(sky);

// procedural city-glow HDRI for PBR reflections (car paint, glass, wet road sheen)
{
  const envTex = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#101c38'); gr.addColorStop(0.42, '#2c4a72'); gr.addColorStop(0.52, '#c97e42');
    gr.addColorStop(0.56, '#5a4632'); gr.addColorStop(0.62, '#191512'); gr.addColorStop(1, '#0a0908');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    const rr = rng(4);
    for (let i = 0; i < 500; i++) { // city light dots along the horizon band
      const y = h * (0.44 + rr() * 0.16);
      g.fillStyle = `rgba(${210 + rr() * 45 | 0},${150 + rr() * 70 | 0},${60 + rr() * 60 | 0},${0.35 + rr() * 0.6})`;
      g.fillRect(rr() * w, y, 2 + rr() * 5, 1.5 + rr() * 3);
    }
    const sunG = g.createRadialGradient(w * 0.3, h * 0.5, 4, w * 0.3, h * 0.5, 190);
    sunG.addColorStop(0, 'rgba(255,214,160,.95)'); sunG.addColorStop(1, 'rgba(255,214,160,0)');
    g.fillStyle = sunG; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26; i++) { // bright billboard blocks
      g.fillStyle = `rgba(${180 + rr() * 70 | 0},${120 + rr() * 90 | 0},${90 + rr() * 90 | 0},.8)`;
      g.fillRect(rr() * w, h * (0.4 + rr() * 0.14), 8 + rr() * 26, 5 + rr() * 12);
    }
  });
  envTex.mapping = THREE.EquirectangularReflectionMapping;
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromEquirectangular(envTex).texture;
  scene.environmentIntensity = 0.55;
}
scene.add(new THREE.HemisphereLight(0x8fa3cc, 0x3a2d1e, 2.6));
const sunL = new THREE.DirectionalLight(0xffc490, 3.2); sunL.position.set(-300, 420, -500); scene.add(sunL);
const fillL = new THREE.DirectionalLight(0x5f7fc0, 2.2); fillL.position.set(200, 120, 300); scene.add(fillL); // fill from behind camera lights car fronts/rears

// glow sprite texture (headlights, lamps, police bar)
const glowTex = canvasTex(128, 128, (g) => {
  const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
});
function glowSprite(color, scale, opacity = 0.55) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(scale, scale, 1); return s;
}
// wet-asphalt reflection pool (additive radial smear lying on the road)
function roadGlow(x, z, w, l, color, opacity = 0.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.06, z); m.renderOrder = 2; return m;
}

// ---------------------------------------------------------------- procedural textures
let facadeTex;
function makeFacadeTex() {
  facadeTex = canvasTex(512, 512, (g, w, h) => {
    const rr = rng(42);
    g.fillStyle = '#565e68'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 70 + rr() * 46; g.fillStyle = `rgba(${v},${v + 5},${v + 12},.25)`; g.fillRect(rr() * w, rr() * h, 3, 3); }
    for (let x = 0; x < w; x += 64) { const gr = g.createLinearGradient(x, 0, x + 14, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.5, 'rgba(0,0,0,.3)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x, 0, 14, h); } // grime streaks
    const cols = 8, rows = 9;
    for (let cx = 0; cx < cols; cx++) for (let cy = 0; cy < rows; cy++) {
      const x = 12 + cx * (w / cols), y = 12 + cy * (h / rows), ww = w / cols - 24, hh = h / rows - 24;
      g.fillStyle = '#141922'; g.fillRect(x - 3, y - 3, ww + 6, hh + 6);
      const lit = rr();
      g.fillStyle = lit < 0.62 ? '#263242' : (rr() < 0.8 ? '#c9a86a' : '#8fa8bc');
      g.fillRect(x, y, ww, hh);
      if (rr() < 0.55) { g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(x, y, ww, hh * (0.25 + rr() * 0.45)); } // blinds
      g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, ww, 4);
    }
  });
  facadeTex.wrapS = facadeTex.wrapT = THREE.RepeatWrapping;
}
makeFacadeTex();

const asphaltTex = canvasTex(512, 512, (g, w, h) => {
  const rr = rng(9);
  g.fillStyle = '#171a20'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 9000; i++) { const v = 22 + rr() * 42; g.fillStyle = `rgb(${v},${v + 2},${v + 7})`; g.fillRect(rr() * w, rr() * h, 2, 2); }
  g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 2;
  for (let i = 0; i < 7; i++) { g.beginPath(); let x = rr() * w, y = rr() * h; g.moveTo(x, y); for (let s = 0; s < 6; s++) { x += (rr() - .5) * 90; y += (rr() - .5) * 90; g.lineTo(x, y); } g.stroke(); }
});
asphaltTex.wrapS = asphaltTex.wrapT = THREE.RepeatWrapping; asphaltTex.repeat.set(3, 80);

const SIGN_WORDS = ['TITAN', 'ATM · 24H', 'HOTEL', '5TH AVENUE', 'NOODLE BAR', 'DELI · COFFEE', 'JAZZ CLUB', 'PHOTO 1H', 'BAR · LIVE', 'CANAL ST', '24H', 'SALE 50%'];
const SIGN_COLS = [['#ff2e88', '#ffffff'], ['#00a8d8', '#012a3a'], ['#ff9e00', '#331a00'], ['#19c37d', '#04231a'], ['#ffd23e', '#231a00'], ['#7a5cff', '#ffffff']];
function signTexture(variant) {
  return canvasTex(512, 160, (g, w, h) => {
    const [bg, fg] = SIGN_COLS[variant % SIGN_COLS.length];
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.16)'; g.fillRect(0, 0, w, 18);
    g.font = 'bold 62px Arial'; g.fillStyle = fg; g.textAlign = 'center';
    g.fillText(SIGN_WORDS[variant % SIGN_WORDS.length], w / 2, 78);
    g.font = 'bold 30px Arial'; g.fillStyle = fg;
    g.fillText(['OPEN ALL NIGHT', 'EST. 1974', '2 FOR 1', 'DOWNTOWN', 'SINCE .ONCE'][variant % 5], w / 2, 126);
    if (variant % 4 === 0) { g.beginPath(); g.arc(52, 80, 26, 0, 7); g.fill(); g.fillStyle = bg; g.beginPath(); g.arc(52, 80, 13, 0, 7); g.fill(); }
    const rr = rng(variant * 7 + 3);
    g.globalCompositeOperation = 'source-atop';
    for (let i = 0; i < 120; i++) { g.fillStyle = `rgba(0,0,0,${rr() * 0.25})`; g.fillRect(rr() * w, rr() * h, 4, 2); }
    g.globalCompositeOperation = 'source-over';
  });
}
function storefrontTexture(variant) {
  return canvasTex(512, 256, (g, w, h) => {
    const rr = rng(variant * 13 + 5);
    g.fillStyle = '#101216'; g.fillRect(0, 0, w, h);
    g.fillStyle = SIGN_COLS[variant % 6][0]; g.fillRect(0, 0, w, 52);
    g.font = 'bold 34px Arial'; g.fillStyle = '#fff'; g.textAlign = 'center';
    g.fillText(SIGN_WORDS[variant % SIGN_WORDS.length], w / 2, 37);
    for (let i = 0; i < 3; i++) { // glowing shop windows with shelf clutter
      const x = 18 + i * 166;
      const gr = g.createLinearGradient(0, 60, 0, 240); gr.addColorStop(0, '#f7dcb0'); gr.addColorStop(1, '#8a6a44');
      g.fillStyle = gr; g.fillRect(x, 66, 146, 168);
      g.fillStyle = 'rgba(20,14,8,.85)';
      for (let s = 0; s < 4; s++) g.fillRect(x + 8, 96 + s * 38, 130, 6);
      for (let k = 0; k < 16; k++) g.fillRect(x + 12 + rr() * 118, 74 + rr() * 150, 10 + rr() * 22, 16);
    }
  });
}
function textTexture(lines, opts = {}) {
  const { w = 1024, h = 320, size = 118, small = 52, color = '#f3e9d2', font = 'Georgia, serif', distress = true } = opts;
  return canvasTex(w, h, (g) => {
    g.clearRect(0, 0, w, h);
    g.textAlign = 'center'; g.fillStyle = color;
    const role = lines[0], name = lines.slice(1);
    if (lines.length > 1 && small) { g.font = `700 ${small}px ${font}`; g.fillText(role, w / 2, h * 0.34); }
    g.font = `700 ${size}px ${font}`;
    name.forEach((ln, i) => g.fillText(ln, w / 2, h * (lines.length > 1 ? 0.62 : 0.55) + i * size * 1.02));
    if (distress) {
      const rr = rng(lines.join('').length * 31 + 7);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 500; i++) g.fillRect(rr() * w, rr() * h, 3 + rr() * 8, 1.5);
      g.globalCompositeOperation = 'source-over';
    }
  });
}
function textPlane(lines, w, h, opts = {}) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map: textTexture(lines, opts), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 5;
  if (opts.backdrop) {
    const bd = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.18, h * 1.35),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide }));
    bd.position.z = -0.06; bd.renderOrder = 4; m.add(bd);
  }
  return m;
}

// ---------------------------------------------------------------- city group (street/Times Square, t < ~54)
const city = new THREE.Group(); scene.add(city);
const CITY_Z0 = 300, CITY_Z1 = -1005;
{
  const road = new THREE.Mesh(new THREE.PlaneGeometry(38, 1350), std(0xffffff, { map: asphaltTex, roughness: 0.5, metalness: 0.2 }));
  road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -380); city.add(road);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), std(0x11151f, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.5, -400); city.add(ground);
  const plaza = box(210, 0.12, 240, std(0x141925, { roughness: 0.6 }), 0, -0.02, -980); city.add(plaza);
  for (const s of [-1, 1]) city.add(box(6, 0.28, 1350, std(0x2a303c), s * 21, 0.14, -380));
  // lane dashes
  const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.35, 4), basic(0xd8dde6), 260);
  const d = new THREE.Object3D(); let di = 0;
  for (let i = 0; i < 130; i++) for (const lx of [-6, 6]) {
    d.position.set(lx, 0.04, 290 - i * 10); d.rotation.set(-Math.PI / 2, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix();
    if (di < 260) dashes.setMatrixAt(di++, d.matrix);
  }
  city.add(dashes);
  // crosswalks
  for (const cz of [-170, -390, -660]) {
    const cw = new THREE.Group();
    for (let i = 0; i < 9; i++) { const s = box(2.2, 0.04, 13, basic(0xcfd4da), -12 + i * 3, 0.03, 0); cw.add(s); }
    cw.position.z = cz; city.add(cw);
  }
}

const buildingTints = [0x9aa4b4, 0xa8b2c2, 0x8d99ac, 0xa79fb0, 0x93aaa4, 0xb0a08a];
{
  const mats = [], wins = [], details = [];
  let z = CITY_Z0;
  while (z > CITY_Z1 + 45) {
    const segLen = 30 + R() * 22;
    const isGap = (Math.abs(((z / 190) % 1 + 1) % 1) < 0.085);
    for (const side of [-1, 1]) {
      if (!isGap && R() > 0.08) {
        const thick = 14 + R() * 16, inner = side * (24.5 + R() * 5);
        const hgt = (z < -700 ? 55 + R() * 65 : 28 + R() * 55) * (0.7 + R() * 0.6);
        const cx = inner + side * thick / 2, cz = z - segLen / 2;
        mats.push({ x: cx, y: hgt / 2, z: cz, sx: thick, sy: hgt, sz: segLen - 2, tint: buildingTints[(R() * buildingTints.length) | 0] });
        details.push({ side, inner, hgt, cz, segLen });
        const cols = Math.floor(segLen / 3.0), rows = Math.floor(hgt / 3.0);
        for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
          if (R() < 0.34) continue;
          const warm = R() < 0.72;
          wins.push({ x: inner - side * 0.22, y: 3 + rI * 3.0, z: cz - segLen / 2 + (cI + 0.5) * (segLen / cols), ry: side < 0 ? Math.PI / 2 : -Math.PI / 2, col: warm ? [1.0, 0.78 + R() * 0.18, 0.5] : [0.62, 0.78, 1.0], glow: R() < 0.06 });
        }
      }
      if (R() > 0.25) {
        const thick = 20 + R() * 20, inner = side * (58 + R() * 30), hgt = 60 + R() * 110;
        mats.push({ x: inner + side * thick / 2, y: hgt / 2, z: z - segLen / 2, sx: thick, sy: hgt, sz: segLen - 4, tint: 0x55647c });
        details.push({ side, inner, hgt, cz: z - segLen / 2, segLen }); // textured faces for the aerial opening
      }
      if (R() > 0.4) {
        const thick2 = 24 + R() * 26, inner2 = side * (115 + R() * 80), hgt2 = 80 + R() * 130;
        mats.push({ x: inner2 + side * thick2 / 2, y: hgt2 / 2, z: z - segLen / 2, sx: thick2, sy: hgt2, sz: 34 + R() * 20, tint: 0x46536c });
      }
      if (R() > 0.45) { // far skyline ring so the aerial opening is dense to the horizon
        const thick3 = 30 + R() * 30, inner3 = side * (205 + R() * 110), hgt3 = 70 + R() * 130;
        mats.push({ x: inner3 + side * thick3 / 2, y: hgt3 / 2, z: z - segLen / 2, sx: thick3, sy: hgt3, sz: 36 + R() * 22, tint: 0x3d4a61 });
      }
    }
    z -= segLen + (isGap ? 16 : 0);
  }
  const d = new THREE.Object3D(), c = new THREE.Color();
  const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.92 }), mats.length);
  mats.forEach((b, i) => { d.position.set(b.x, b.y, b.z); d.rotation.set(0, 0, 0); d.scale.set(b.sx, b.sy, b.sz); d.updateMatrix(); bMesh.setMatrixAt(i, d.matrix); bMesh.setColorAt(i, c.setHex(b.tint)); });
  city.add(bMesh);
  const wMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), wins.length);
  wins.forEach((w, i) => { d.position.set(w.x, w.y, w.z); d.rotation.set(0, w.ry, 0); const s = w.glow ? 1.7 : 1; d.scale.set(s, s, 1); d.updateMatrix(); wMesh.setMatrixAt(i, d.matrix); wMesh.setColorAt(i, c.setRGB(w.col[0], w.col[1], w.col[2])); });
  city.add(wMesh);
  // facade detail planes (shared tile texture, per-building UV scale)
  const detailMat = new THREE.MeshStandardMaterial({ map: facadeTex, color: 0xaeb4bc, roughness: 0.92 });
  for (const b of details) {
    const geo = new THREE.PlaneGeometry(b.segLen - 3, b.hgt - 2);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b.segLen / 17), uv.getY(i) * (b.hgt / 17));
    const p = new THREE.Mesh(geo, detailMat);
    p.position.set(b.inner - b.side * 0.10, b.hgt / 2, b.cz);
    p.rotation.y = b.side < 0 ? Math.PI / 2 : -Math.PI / 2;
    city.add(p);
  }
  // lamps
  const lampGlow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.24, 8, 6), basic(0xffd9a0), 90);
  const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.09, 0.12, 7, 6), std(0x1a2029), 90);
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1, lz = 270 - (i >> 1) * 27;
    d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    d.position.set(side * 19, 3.5, lz); d.updateMatrix(); poles.setMatrixAt(i, d.matrix);
    d.position.set(side * 18.2, 7.1, lz); d.updateMatrix(); lampGlow.setMatrixAt(i, d.matrix);
  }
  city.add(poles, lampGlow);
}

// storefronts with real interior depth (sidewalk segment, z -520..-700) + a few right
function makeStorefront(variant) {
  const g = new THREE.Group();
  const back = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.8), new THREE.MeshBasicMaterial({ map: storefrontTexture(variant) }));
  back.position.set(0, 2.0, -1.7); g.add(back);
  const frameM = std(0x14161a, { roughness: 0.8 });
  g.add(box(0.35, 4.4, 2.2, frameM, -5.7, 2.2, -0.8)); g.add(box(0.35, 4.4, 2.2, frameM, 5.7, 2.2, -0.8));
  g.add(box(11.8, 0.5, 2.2, frameM, 0, 4.0, -0.8));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.5), new THREE.MeshBasicMaterial({ map: signTexture(variant + 2) }));
  sign.position.set(0, 4.55, 0.35); g.add(sign);
  const awning = box(11.6, 0.12, 1.5, std([0x7a2020, 0x1f4d3a, 0x24365e][variant % 3], { roughness: 0.7 }), 0, 3.55, 0.75); awning.rotation.x = 0.35; g.add(awning);
  g.add(box(10, 0.9, 0.7, std(0x2a2118), 0, 0.45, -0.9));
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.4), new THREE.MeshStandardMaterial({ color: 0xbfe0ff, transparent: true, opacity: 0.10, roughness: 0.05, metalness: 0.4, depthWrite: false }));
  glass.position.set(0, 2.0, 0.45); g.add(glass);
  return g;
}
for (let i = 0; i < 9; i++) {
  const left = i < 6;
  const shop = makeStorefront(i);
  shop.position.set(left ? -23.2 : 23.2, 0, -535 - (i % 6) * 27 - (left ? 0 : 90));
  shop.rotation.y = left ? Math.PI / 2 : -Math.PI / 2;
  city.add(shop);
}
// blade signs + facade clutter signs
{
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 2.6), new THREE.MeshBasicMaterial({ map: signTexture(i), side: THREE.DoubleSide }));
    m.position.set(side * 20.5, 11 + (i % 4) * 4, 190 - i * 66 - (i * 17 % 38));
    city.add(m);
    city.add(roadGlow(side * 17.5, m.position.z + 9, 9, 20, new THREE.Color(SIGN_COLS[i % 6][0]).getHex(), 0.15));
    city.add(box(4.5, 0.18, 0.18, std(0x14181f), side * 23.5, m.position.y + 1.8, m.position.z));
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(7 + (i % 3) * 4, 2.4 + (i % 2) * 1.6), new THREE.MeshBasicMaterial({ map: signTexture(i + 3) }));
    m.position.set(side * 23.7, 8 + (i * 29 % 26), 220 - i * 46);
    m.rotation.y = side < 0 ? Math.PI / 2 : -Math.PI / 2;
    city.add(m);
  }
}
// scaffolding portals + traffic lights
function scaffold(zPos) {
  const g = new THREE.Group(); const pole = std(0x48536a), plank = std(0x5a4932);
  for (const sx of [-8, 8]) for (const sz of [-2.5, 2.5]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 9, 6), pole); p.position.set(sx, 4.5, sz); g.add(p); }
  for (const py of [5.2, 7.4]) g.add(box(17.5, 0.18, 5.6, plank, 0, py, 0));
  const b1 = box(0.12, 10.5, 0.12, pole, -7.9, 4.6, 0); b1.rotation.z = 0.5; g.add(b1);
  const b2 = box(0.12, 10.5, 0.12, pole, 7.9, 4.6, 0); b2.rotation.z = -0.5; g.add(b2);
  g.position.z = zPos; city.add(g);
}
scaffold(-180); scaffold(-470); scaffold(-830);
// street props: hydrants, trash bags, newsstands
{
  const hydM = std(0xb02020, { roughness: 0.5, metalness: 0.3 });
  for (const [hx, hz] of [[-20, -300], [20, -430], [-20, -560], [20, -700], [-20, -760]]) {
    const hy = new THREE.Group();
    const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.55, 8), hydM); b.position.y = 0.28; hy.add(b);
    const tp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), hydM); tp.position.y = 0.62; hy.add(tp);
    hy.position.set(hx, 0.25, hz); city.add(hy);
  }
  const bagMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 6), std(0x0c0e12, { roughness: 0.6 }), 18);
  const pd = new THREE.Object3D();
  for (let i = 0; i < 18; i++) { const s = i % 2 ? 1 : -1; pd.position.set(s * (18.5 + R() * 2), 0.35, 180 - R() * 1150); pd.scale.set(1, 0.75 + R() * 0.3, 1); pd.rotation.set(0, R() * 3, 0); pd.updateMatrix(); bagMesh.setMatrixAt(i, pd.matrix); }
  city.add(bagMesh);
  const newsTex = canvasTex(256, 256, (gg, w, h) => { gg.fillStyle = '#20242c'; gg.fillRect(0, 0, w, h); const rr = rng(3); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { gg.fillStyle = `hsl(${rr() * 360},45%,${45 + rr() * 25}%)`; gg.fillRect(10 + c * 62, 12 + r * 62, 50, 50); } });
  for (const [nx, nz, ry] of [[-19.5, -575, 0.4], [19.5, -660, -0.4]]) {
    const ns = new THREE.Group();
    ns.add(box(3.2, 1.1, 1.1, std(0x1c2027), 0, 0.55, 0));
    const rack = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.9), new THREE.MeshStandardMaterial({ map: newsTex, roughness: 0.7 }));
    rack.position.set(0, 1.7, -0.2); rack.rotation.x = -0.25; ns.add(rack);
    ns.add(box(3.4, 0.12, 1.5, std(0x14161a), 0, 2.75, 0));
    ns.position.set(nx, 0.25, nz); ns.rotation.y = ry; city.add(ns);
  }
}
// steam vents (deterministic rising points)
const steamSystems = [];
for (const [sx, sz] of [[-4, -265], [6, -520], [-7, -745]]) {
  city.add(box(2.2, 0.08, 2.2, std(0x14171c), sx, 0.05, sz));
  const N = 34, pos = new Float32Array(N * 3), seeds = [];
  for (let i = 0; i < N; i++) seeds.push(R());
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const pts = new THREE.Points(geo, new THREE.PointsMaterial({ map: glowTex, color: 0xcfd8dd, size: 3.2, transparent: true, opacity: 0.32, depthWrite: false }));
  pts.position.set(sx, 0.2, sz); pts.frustumCulled = false; city.add(pts);
  steamSystems.push({ pts, pos, seeds });
}
const trafficLights = [];
for (const lz of [-170, -390, -660]) {
  const g = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.5, 6), std(0x14181f)); pole.position.set(-17.5, 3.25, lz); g.add(pole);
  g.add(box(7, 0.14, 0.14, std(0x14181f), -14.2, 6.3, lz));
  const sig = box(0.55, 1.6, 0.45, std(0x0a0c10), -11, 5.3, lz); g.add(sig);
  const cols = [0xff2a30, 0xffb020, 0x2aff66];
  cols.forEach((col, ci) => {
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.17, 12), basic(col));
    lamp.position.set(-11, 5.85 - ci * 0.52, lz + 0.24); g.add(lamp);
    if (ci === 2) { const gl = glowSprite(col, 2.4, 0.4); gl.position.copy(lamp.position); g.add(gl); }
  });
  city.add(g); trafficLights.push(g);
}

// ---------------------------------------------------------------- vehicles
function makeCarV2(color, opts = {}) {
  const g = new THREE.Group();
  const body = std(color, { roughness: 0.3, metalness: 0.55, emissive: color, emissiveIntensity: 0.28, envMapIntensity: 1.15 });
  const glassM = std(0x18242f, { roughness: 0.08, metalness: 0.85, envMapIntensity: 1.4 });
  const dark = std(0x0b0e13, { roughness: 0.9 });
  // extruded sedan profile (shape: x = length with front at -x, y = up), cached geometry
  if (!makeCarV2._bodyGeo) {
    const prof = (pts, width) => {
      const s = new THREE.Shape(); s.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) s.lineTo(pts[i][0], pts[i][1]);
      s.closePath();
      const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 2, steps: 1 });
      geo.translate(0, 0, -width / 2);
      return geo;
    };
    makeCarV2._bodyGeo = prof([[-2.35,0.28],[-2.38,0.62],[-1.95,0.8],[-0.9,0.92],[1.2,0.94],[2.05,0.9],[2.38,0.72],[2.35,0.28]], 1.68);
    makeCarV2._glassGeo = prof([[-0.92,0.88],[-0.48,1.36],[0.72,1.4],[1.22,0.94]], 1.5);
  }
  const bodyMesh = new THREE.Mesh(makeCarV2._bodyGeo, body); bodyMesh.rotation.y = -Math.PI / 2; g.add(bodyMesh);
  const glassMesh = new THREE.Mesh(makeCarV2._glassGeo, glassM); glassMesh.rotation.y = -Math.PI / 2; g.add(glassMesh);
  g.add(box(1.66, 0.09, 1.5, body, 0, 1.43, 0.12));
  g.add(box(1.9, 0.22, 0.18, dark, 0, 0.42, -2.32)); g.add(box(1.9, 0.22, 0.18, dark, 0, 0.44, 2.32));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), dark);
    wh.rotation.z = Math.PI / 2; wh.position.set(sx * 0.88, 0.34, sz * 1.55); g.add(wh);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.26, 10), std(0x8a939e, { metalness: 0.7, roughness: 0.4 }));
    hub.rotation.z = Math.PI / 2; hub.position.copy(wh.position); g.add(hub);
  }
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), basic(0xfff2c8)); hl.position.set(s * 0.6, 0.72, -2.33); g.add(hl);
    const hg = glowSprite(0xffedb8, 1.5, 0.5); hg.position.set(s * 0.6, 0.72, -2.5); g.add(hg);
    const tl = box(0.34, 0.12, 0.06, basic(0xff2038), s * 0.62, 0.74, 2.33); g.add(tl);
  }
  if (opts.taxi) {
    const signTex = canvasTex(256, 96, (gg, w, h) => { gg.fillStyle = '#ffe9a8'; gg.fillRect(0, 0, w, h); gg.font = 'bold 54px Arial'; gg.fillStyle = '#141414'; gg.textAlign = 'center'; gg.fillText('TAXI', w / 2, 66); });
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.34, 0.4), new THREE.MeshBasicMaterial({ map: signTex }));
    sign.position.set(0, 1.68, 0.1); g.add(sign);
    g.add(box(1.88, 0.14, 4.62, std(0x141414), 0, 0.68, 0));
  }
  if (opts.police) {
    const barMats = [];
    for (const [lx, col] of [[-0.42, 0x2266ff], [0.42, 0xff2233]]) {
      const lm = basic(col); barMats.push({ m: lm, col, ph: lx < 0 ? 0 : Math.PI });
      g.add(box(0.62, 0.2, 0.5, lm, lx, 1.62, 0.15));
      const gl = glowSprite(col, 2.2, 0.35); gl.position.set(lx, 1.62, 0.15); g.add(gl); barMats.push({ m: gl.material, col, ph: lx < 0 ? 0 : Math.PI, sprite: true });
    }
    g.userData.barMats = barMats;
    const polTex = canvasTex(512, 128, (gg, w, h) => { gg.clearRect(0, 0, w, h); gg.font = 'bold 82px Arial'; gg.textAlign = 'center'; gg.fillStyle = '#101418'; gg.fillText('POLICE', w / 2, 92); });
    const pol = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.42), new THREE.MeshBasicMaterial({ map: polTex, transparent: true }));
    pol.position.set(0, 1.02, 2.36); g.add(pol);
  }
  return g;
}
// hero taxi facing the camera (its front, +z after rotation) with integrated credit
{
  const taxi = makeCarV2(0xf7b500, { taxi: true });
  taxi.position.set(5.8, 0, -224); taxi.rotation.y = Math.PI;
  city.add(taxi);
  const credit = textPlane(['FEATURING', 'JANE DOE'], 3.6, 1.15, { size: 150 });
  credit.position.set(0, 0.78, -2.42); credit.rotation.y = Math.PI;
  taxi.add(credit);
  city.add(roadGlow(5.8, -228, 4.5, 9, 0xffb84d, 0.3));
  // a second taxi in the left lane heading away
  const t2 = makeCarV2(0xf7b500, { taxi: true }); t2.position.set(-8, 0, -300); city.add(t2);
}
// hero police car, rear to camera, credit worked over its POLICE lettering
const policeBarMats = [];
{
  const cop = makeCarV2(0xdfe5ec, { police: true });
  cop.position.set(1.2, 0, -362);
  city.add(cop);
  policeBarMats.push(...cop.userData.barMats);
  const credit = textPlane(['WITH', 'JOHN SMITH'], 3.4, 1.05, { size: 140 });
  credit.position.set(0, 0.82, 2.44);
  cop.add(credit);
  city.add(roadGlow(1.2, -357, 4.5, 8, 0x9fc0ff, 0.2));
  city.add(roadGlow(1.2, -359, 4, 6, 0xff5566, 0.16));
}
// hollow gate taxis the camera passes through (rear window in, windshield out)
const emergencyMats = [];
function makeGateTaxi(bodyColor, emergency = false) {
  const g = new THREE.Group();
  const body = std(bodyColor, { roughness: 0.36, metalness: 0.5, emissive: bodyColor, emissiveIntensity: 0.08, envMapIntensity: 1.1 });
  const dark = std(0x0c0f14, { roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.13, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  g.add(box(1.9, 0.5, 4.9, body, 0, 0.52, 0));
  g.add(box(1.7, 0.06, 3.5, dark, 0, 0.8, 0.1));
  g.add(box(1.94, 0.1, 3.5, body, 0, 1.94, 0.1));
  for (const px of [-0.9, 0.9]) for (const pz of [-1.75, 1.75]) g.add(box(0.14, 1.15, 0.14, body, px, 1.35, pz));
  for (const s of [-1, 1]) {
    g.add(box(0.78, 0.45, 0.6, dark, s * 0.48, 0.95, 0.75));
    g.add(box(0.5, 0.38, 0.16, dark, s * 0.48, 1.32, 1.02));
    g.add(box(0.78, 0.55, 0.14, dark, s * 0.48, 1.18, -0.55));
    g.add(box(0.5, 0.3, 0.14, dark, s * 0.48, 1.55, -0.45));
  }
  const rearWin = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.8), glass); rearWin.position.set(0, 1.38, 1.82); g.add(rearWin);
  const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.8), glass); frontWin.position.set(0, 1.38, -1.82); g.add(frontWin);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.72), glass); sw.rotation.y = Math.PI / 2; sw.position.set(s * 0.94, 1.4, 0); g.add(sw);
    for (const sz of [-1.65, 1.65]) { const wh = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), dark); wh.rotation.z = Math.PI / 2; wh.position.set(s * 0.92, 0.34, sz); g.add(wh); }
  }
  const drv = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.55, 3, 8), std(0x05070a)); drv.position.set(0.48, 1.25, -0.85); g.add(drv);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), std(0x11141c)); head.position.set(0.48, 1.78, -0.85); g.add(head);
  g.add(box(0.28, 0.1, 0.05, basic(0x7dffce), 0.55, 0.98, -1.7));
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), basic(0xfff2c8)); hl.position.set(s * 0.62, 0.72, -2.47); g.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), basic(0xff2038)); tl.position.set(s * 0.62, 0.72, 2.47); g.add(tl);
  }
  if (emergency) {
    for (const [lx, col] of [[-0.45, 0x2288ff], [0.45, 0xff2233]]) {
      const lm = basic(col); emergencyMats.push({ m: lm, col, ph: lx < 0 ? 0 : Math.PI });
      g.add(box(0.34, 0.16, 0.5, lm, lx, 2.08, 0.1));
    }
  } else g.add(box(0.62, 0.3, 0.9, basic(0xffe9a8), 0, 2.14, 0.1));
  return g;
}
for (const [gz, col, em] of [[-308, 0xf7b500, false], [-462, 0x27324a, true]]) {
  const taxi = makeGateTaxi(col, em); taxi.position.set(0, 0, gz); city.add(taxi);
}
// ordinary traffic
const sideCars = [];
for (let i = 0; i < 12; i++) {
  const car = makeCarV2([0xf7b500, 0xb8c0cc, 0x30405c, 0x5c1f24, 0xe8ecf2][i % 5], { taxi: i % 4 === 0 });
  const dir = i % 2 ? -1 : 1;
  car.position.set(dir < 0 ? -9 - (i % 3) * 3 : 9 + (i % 3) * 3, 0, 180 - i * 95);
  if (dir > 0) car.rotation.y = Math.PI;
  city.add(car); sideCars.push({ car, dir, speed: 16 + (i * 37 % 14), z0: car.position.z });
}
// light trails + pedestrians
const TRAILS = 150;
const trailMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.2, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }), TRAILS);
const trailData = [];
{
  const c = new THREE.Color();
  for (let i = 0; i < TRAILS; i++) {
    const dir = R() < 0.55 ? -1 : 1;
    trailData.push({ x: dir < 0 ? -3 - R() * 12 : 3 + R() * 12, y: 0.4 + R() * 0.3, z: 280 - R() * 1280, dir, speed: 18 + R() * 26, len: 4 + R() * 9 });
    c.set(dir < 0 ? (R() < 0.7 ? 0xfff3cf : 0xbfe0ff) : 0xff3040); trailMesh.setColorAt(i, c);
  }
}
city.add(trailMesh);
const PEDS = 156;
const pedTorsoGeo = new THREE.CapsuleGeometry(0.21, 0.55, 3, 8);
const pedHeadGeo = new THREE.SphereGeometry(0.16, 10, 8);
const pedLegGeo = new THREE.CapsuleGeometry(0.085, 0.6, 3, 8); pedLegGeo.translate(0, -0.37, 0);
const pedArmGeo = new THREE.CapsuleGeometry(0.07, 0.5, 3, 8); pedArmGeo.translate(0, -0.3, 0);
const pedTorso = new THREE.InstancedMesh(pedTorsoGeo, std(0xffffff, { roughness: 1 }), PEDS);
const pedHead = new THREE.InstancedMesh(pedHeadGeo, std(0xffffff, { roughness: 0.8 }), PEDS);
const pedLegL = new THREE.InstancedMesh(pedLegGeo, std(0x111318, { roughness: 1 }), PEDS);
const pedLegR = new THREE.InstancedMesh(pedLegGeo, std(0x111318, { roughness: 1 }), PEDS);
const pedArmL = new THREE.InstancedMesh(pedArmGeo, std(0xffffff, { roughness: 1 }), PEDS);
const pedArmR = new THREE.InstancedMesh(pedArmGeo, std(0xffffff, { roughness: 1 }), PEDS);
const pedData = [];
{
  const coats = [0x232a36, 0x141a24, 0x32261a, 0x10141c, 0x2c2434, 0x1a2c22, 0x3a1f1f];
  const skins = [0xc9a689, 0x9a6f4e, 0xe0bfa0, 0x6e4a33];
  const cc = new THREE.Color();
  for (let i = 0; i < PEDS; i++) {
    const segPed = i >= 110; // extra density on the sidewalk segment (z -500..-730)
    const crosser = !segPed && R() < 0.3;
    pedData.push({
      x: segPed ? (R() < 0.6 ? -1 : 1) * (19.3 + R() * 3) : (crosser ? -16 + R() * 32 : (R() < 0.5 ? -1 : 1) * (19.5 + R() * 3)),
      z: segPed ? -500 - R() * 230 : 240 - R() * 1250,
      vx: crosser ? (0.7 + R() * 0.8) * (R() < 0.5 ? 1 : -1) : 0,
      vz: segPed ? -(0.7 + R() * 0.7) : (crosser ? 0 : (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.9)),
      ph: R() * 7, s: 0.9 + R() * 0.25,
    });
    const coat = coats[(R() * coats.length) | 0];
    pedTorso.setColorAt(i, cc.setHex(coat)); pedArmL.setColorAt(i, cc.setHex(coat)); pedArmR.setColorAt(i, cc.setHex(coat));
    pedHead.setColorAt(i, cc.setHex(skins[(R() * skins.length) | 0]));
  }
}
city.add(pedTorso, pedHead, pedLegL, pedLegR, pedArmL, pedArmR);
const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
const wrapZ = (z) => { const L = 1320; let v = (z + 1020) % L; if (v < 0) v += L; return v - 1020; };
function updateTraffic(t) {
  trailData.forEach((tr, i) => { dummy.position.set(tr.x, tr.y, wrapZ(tr.z + tr.dir * t * tr.speed)); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, tr.len); dummy.updateMatrix(); trailMesh.setMatrixAt(i, dummy.matrix); });
  trailMesh.instanceMatrix.needsUpdate = true;
  pedData.forEach((p, i) => {
    const x = p.vx ? -16 + ((p.x + 16 + t * p.vx) % 32 + 32) % 32 : p.x;
    const z = wrapZ(p.z + t * p.vz);
    const sp = Math.hypot(p.vx, p.vz) || 1;
    const yaw = Math.atan2(p.vx || 0, p.vz || (p.vx > 0 ? 1 : -1));
    const sw = Math.sin(t * 4.2 * sp + p.ph) * 0.55;
    const bob = Math.abs(Math.sin(t * 4.2 * sp + p.ph)) * 0.045;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const setPart = (mesh, lx, ly, lz, rx) => {
      dummy.position.set(x + (lx * cy + lz * sy) * p.s, ly * p.s + bob, z + (-lx * sy + lz * cy) * p.s);
      dummy.rotation.set(rx, yaw, 0); dummy.scale.set(p.s, p.s, p.s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
    };
    setPart(pedTorso, 0, 1.12, 0, 0); setPart(pedHead, 0, 1.66, 0.02, 0);
    setPart(pedLegL, -0.11, 0.82, 0, sw); setPart(pedLegR, 0.11, 0.82, 0, -sw);
    setPart(pedArmL, -0.28, 1.38, 0, -sw * 0.75); setPart(pedArmR, 0.28, 1.38, 0, sw * 0.75);
  });
  for (const m of [pedTorso, pedHead, pedLegL, pedLegR, pedArmL, pedArmR]) m.instanceMatrix.needsUpdate = true;
  for (const st of steamSystems) {
    st.seeds.forEach((sd, idx) => {
      const life = (sd + t * 0.11 * (0.7 + sd * 0.6)) % 1;
      st.pos[idx * 3] = Math.sin(sd * 40 + life * 5) * (0.3 + life * 1.6);
      st.pos[idx * 3 + 1] = life * 7;
      st.pos[idx * 3 + 2] = Math.cos(sd * 31 + life * 4) * (0.3 + life * 1.6);
    });
    st.pts.geometry.attributes.position.needsUpdate = true;
  }
  for (const sc of sideCars) sc.car.position.z = wrapZ(sc.z0 + sc.dir * t * sc.speed);
  const blink = (m, ph) => { const on = Math.sin(t * 9 + ph) > 0; if (m.sprite) m.opacity = on ? 0.5 : 0.05; else m.color.setHex(m.col).multiplyScalar(on ? 1 : 0.12); };
  for (const e of [...emergencyMats, ...policeBarMats]) blink(e.m, e.ph);
}

// ---------------------------------------------------------------- in-scene typography
const credits = []; // {mesh, mat, t0, t1}
function addCredit(lines, w, h, pos, rotY, t0, t1, opts) {
  const m = textPlane(lines, w, h, opts);
  m.position.copy(pos); m.rotation.y = rotY;
  m.material.opacity = 0;
  credits.push({ mesh: m, mat: m.material, t0, t1 });
  return m;
}
// giant LIMITLESS letters standing across the street
const titleMat = new THREE.MeshBasicMaterial({
  map: canvasTex(2048, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = '700 330px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.fillStyle = '#f3e9d2';
    try { g.letterSpacing = '26px'; } catch (e) {}
    g.fillText('LIMITLESS', w / 2, h * 0.68);
    const rr = rng(5); g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 1400; i++) g.fillRect(rr() * w, rr() * h, 2 + rr() * 9, 1.5);
    g.globalCompositeOperation = 'source-over';
  }),
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
});
const titleMesh = new THREE.Mesh(new THREE.PlaneGeometry(72, 18), titleMat);
titleMesh.position.set(0, 16, -168); titleMesh.rotation.x = -0.1; titleMesh.renderOrder = 4;
city.add(titleMesh);
// wet-street stacked names (floating over the avenue, ~28-34 s)
city.add(addCredit(['STARRING', 'ALICE MERCER', 'BRIAN COLE', 'ROBERTA DENNIS'], 44, 14, new THREE.Vector3(0, 5.5, -445), 0, 28, 31.5, { size: 92, small: 64, backdrop: true }));
// sidewalk + Times Square cards
city.add(addCredit(['MUSIC BY', 'PAUL MORGAN'], 26, 6.5, new THREE.Vector3(-21, 3.4, -625), Math.PI / 2.6, 35, 40.5, {}));
city.add(addCredit(['PRODUCTION DESIGNER', 'ELENA VOSS'], 34, 7, new THREE.Vector3(0, 10, -860), 0, 44, 49, { size: 96, small: 58 }));

// ---------------------------------------------------------------- Jumbotron (screen morphs to fiery brain)
const screenUni = { uTime: { value: 0 }, uMorph: { value: 0 }, uOpacity: { value: 1 } };
{
  city.add(box(120, 76, 8, std(0x39465e, { roughness: 0.9 }), 0, 30, -1014));
  for (const s of [-1, 1]) city.add(box(26, 100, 20, std(0x222e44), s * 82, 50, -1032));
  const frameMat = basic(0x66d9ff);
  for (const [w, h, x, y] of [[68, 1.2, 0, 44.5], [68, 1.2, 0, 5.5], [1.2, 40, -33.5, 25], [1.2, 40, 33.5, 25]]) city.add(box(w, h, 1.2, frameMat, x, y, -1009));
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(66, 38), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: screenUni,
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `precision highp float; varying vec2 vUv; uniform float uTime, uMorph, uOpacity;
      float hash(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x), f.y); }
      float fbm(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.03; a*=.5; } return s; }
      void main(){
        vec2 p = vUv;
        vec3 ad = mix(vec3(.85,.12,.45), vec3(.05,.25,.85), p.x*.7 + p.y*.3);
        ad = mix(ad, vec3(1.,.75,.1), step(.62,p.y)*step(p.x,.3));
        ad = mix(ad, vec3(.05,.85,.9), step(.30,p.y)*step(.86,p.x));
        ad = mix(ad, vec3(.1,.9,.45), step(.18,p.y)*step(p.y,.26)*step(.55,p.x)*step(p.x,.82));
        float ring = smoothstep(.028,.0,abs(length((p-vec2(.70,.58))*vec2(1.,1.5))-.16));
        ad = mix(ad, vec3(1.), ring*.95);
        float disk = smoothstep(.02,.0,abs(length((p-vec2(.70,.58))*vec2(1.,1.5))-.055));
        ad = mix(ad, vec3(1.,.8,.15), disk);
        for(int r=0;r<5;r++){ float y0=.84-float(r)*.105; float w0=.07+.03*float((r*37)%4); float wdt=.15+.07*float((r*53)%5);
          float row = step(abs(p.y-y0),.016) * step(w0,p.x) * step(p.x,w0+wdt);
          ad = mix(ad, vec3(1.), row*.92); }
        float cell = floor(p.x*16.);
        float tickSeg = step(.5, fract(cell*.37)) * step(p.y,.075) * step(.015,p.y);
        ad = mix(ad, (fract(cell*.37)>.5? vec3(1.,.9,.2):vec3(.2,.9,1.)), tickSeg * .85);
        ad *= 1.15 + .12*sin(uTime*2.4);
        // fiery neural tissue it morphs into
        vec2 q = p*vec2(7.,5.) + vec2(uTime*.03, 0.);
        float w1 = fbm(q + .7*vec2(fbm(q*1.3-uTime*.02), fbm(q*1.3+4.7)));
        float w2 = fbm(q*2.7 - uTime*.015);
        vec3 brainCol = mix(vec3(.22,.015,.0), vec3(.85,.16,.01), smoothstep(.3,.62,w1));
        brainCol = mix(brainCol, vec3(1.,.62,.08), smoothstep(.55,.85,w2)*smoothstep(.35,.7,w1));
        brainCol += vec3(1.,.85,.35) * pow(max(0.,1.-abs(w1-.5)*5.),3.) * .55; // synaptic veins
        float m = smoothstep(.1,.85,uMorph);
        vec3 col = mix(ad, brainCol, m);
        float wipeRing = smoothstep(.05,.0,abs(length(p-.5)-uMorph*.8)) * step(.01,uMorph)*step(uMorph,.99);
        col += vec3(1.,.8,.5)*wipeRing*2.;
        col *= .93+.07*sin(p.y*900.);
        gl_FragColor = vec4(col, uOpacity);
      }`,
  }));
  screen.position.set(0, 25, -1008); city.add(screen);
}

// ---------------------------------------------------------------- brain interior (53.5-68 s): fiery cellular tunnel
const brain = new THREE.Group(); brain.visible = false; scene.add(brain);
const brainUni = { uTime: { value: 0 } };
{
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(520, 40, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: brainUni,
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position,1.); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `precision highp float; varying vec3 vW; uniform float uTime;
      float hash(vec3 p){ p = fract(p*.3183099 + vec3(.1,.2,.3)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float vn(vec3 p){ vec3 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<5;i++){ s+=a*vn(p); p=p*2.07+vec3(3.1); a*=.5; } return s; }
      vec2 hash2(vec3 p){ return fract(sin(vec3(dot(p.xy,vec2(127.1,311.7)),dot(p.yz,vec2(269.5,183.3)),dot(p.zx,vec2(419.2,371.9))))*43758.5453).xy; }
      void main(){
        vec3 p = vW * 0.016 + vec3(0., 0., uTime*0.012);
        vec3 warp = vec3(fbm(p*1.4), fbm(p*1.4+7.3), fbm(p*1.4+2.9));
        float w1 = fbm(p + warp*1.6);
        float w2 = fbm(p*3.1 - warp*1.2 + uTime*0.02);
        vec3 col = mix(vec3(.16,.01,0.), vec3(.78,.13,.005), smoothstep(.28,.6,w1));
        col = mix(col, vec3(1.,.45,.04), smoothstep(.5,.82,w2)*smoothstep(.3,.65,w1));
        col += vec3(1.,.82,.3) * pow(max(0.,1.-abs(w1-.52)*4.5),3.) * .8;
        col += vec3(1.,.7,.2) * smoothstep(.78,.95,w1*w2*1.6) * .7;
        // cellular synapse-web layer
        vec3 vp = p*2.6 + warp*1.4;
        vec3 vi = floor(vp); float f1 = 8., f2 = 8.;
        for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++) for(int k=-1;k<=1;k++){
          vec3 g = vec3(float(i),float(j),float(k));
          vec3 o = vec3(hash2(vi+g), hash2(vi+g+9.7).x);
          vec3 r = g + o - fract(vp);
          float dd = dot(r,r);
          if(dd < f1){ f2 = f1; f1 = dd; } else if(dd < f2){ f2 = dd; }
        }
        float edge = 1. - clamp((sqrt(f2) - sqrt(f1)) * 5., 0., 1.);
        float pulse = .6 + .4*sin(uTime*1.7 + vp.x*2. + vp.y*1.7);
        col += vec3(1.,.55,.18) * pow(edge, 2.2) * .5 * pulse;
        col += vec3(1.,.85,.4) * smoothstep(.95,.6,length(fract(vp)-.5)) * .06;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  sphere.position.set(0, 25, -1400); sphere.frustumCulled = false; brain.add(sphere);
  // dark organic silhouettes drifting at the tunnel edges
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x2a0408, transparent: true, opacity: 0.38, depthWrite: false });
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 26; i++) {
    const b = new THREE.Mesh(blobGeo, blobMat);
    const ang = R() * Math.PI * 2, rad = 115 + R() * 120;
    b.position.set(Math.cos(ang) * rad, 25 + Math.sin(ang) * rad * 0.5, -1080 - R() * 420);
    const s = 18 + R() * 42; b.scale.set(s, s * (0.55 + R() * 0.5), s); b.rotation.set(R() * 3, R() * 3, R() * 3);
    brain.add(b);
  }
  // ember/synapse sparks
  const NP = 700, pp = new Float32Array(NP * 3);
  for (let i = 0; i < NP; i++) {
    const ang = R() * Math.PI * 2, rad = 12 + R() * 150;
    pp[i * 3] = Math.cos(ang) * rad; pp[i * 3 + 1] = 25 + Math.sin(ang) * rad * 0.55; pp[i * 3 + 2] = -1050 - R() * 480;
  }
  const pGeo = new THREE.BufferGeometry(); pGeo.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const embers = new THREE.Points(pGeo, new THREE.PointsMaterial({ color: 0xffab4d, size: 1.7, sizeAttenuation: true, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }));
  embers.frustumCulled = false; brain.add(embers); brain.userData.embers = embers;
  // in-brain credit cards the camera drifts past
  const bc1 = textPlane(['EXECUTIVE PRODUCER', 'ALEX CARTER'], 54, 13, { size: 110, small: 60, backdrop: true });
  bc1.position.set(0, 21, -1200); bc1.material.opacity = 0; brain.add(bc1); credits.push({ mesh: bc1, mat: bc1.material, t0: 55, t1: 58.5 });
  const bc2 = textPlane(['PRODUCED BY', 'SAM REYES', 'JORDAN LEE'], 58, 16, { size: 104, small: 58, backdrop: true });
  bc2.position.set(0, 23, -1310); bc2.material.opacity = 0; brain.add(bc2); credits.push({ mesh: bc2, mat: bc2.material, t0: 60.5, t1: 64 });
}

// ---------------------------------------------------------------- satellite reveal (68-74 s) + finale (73-78 s)
const satTex = canvasTex(2048, 2048, (g, w, h) => {
  const rr = rng(2024);
  g.fillStyle = '#20262a'; g.fillRect(0, 0, w, h);
  // street network (avenues vertical, streets horizontal)
  const ave = [], str = [];
  for (let x = 110; x < w; x += 150) ave.push(x);
  for (let y = 50; y < h; y += 80) str.push(y);
  // city blocks: building footprints with rooftop shades + cast shadows
  const block = (x0, y0, x1, y1) => {
    let y = y0 + 4;
    while (y < y1 - 12) {
      const bh = 10 + rr() * 20; let x = x0 + 4;
      while (x < x1 - 12) {
        const bw = 14 + rr() * 34;
        const pal = ['#4a4c4a', '#3f4442', '#5a5348', '#474f4d', '#59524a', '#52504c', '#43464a'];
        g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(x + 5, y + 6, Math.min(bw, x1 - x - 4), bh); // shadow SE
        g.fillStyle = pal[(rr() * pal.length) | 0];
        g.fillRect(x, y, Math.min(bw, x1 - x - 4), bh);
        g.fillStyle = 'rgba(255,255,255,.07)'; g.fillRect(x, y, Math.min(bw, x1 - x - 4), 3);
        if (rr() < 0.12) { g.fillStyle = 'rgba(24,26,28,.35)'; g.fillRect(x + bw * .38, y + bh * .38, bw * .22, bh * .22); } // rooftop plant (subtle)
        x += bw + 5;
      }
      y += bh + 5;
    }
  };
  for (let i = 0; i < ave.length - 1; i++) for (let j = 0; j < str.length - 1; j++) {
    if (rr() < 0.04) continue; // park/open lots
    block(ave[i] + 14, str[j] + 12, ave[i + 1] - 4, str[j + 1] - 4);
  }
  g.fillStyle = '#555a57';
  for (const x of ave) g.fillRect(x, 0, 17, h);
  for (const y of str) g.fillRect(0, y, w, 10);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${rr() < .5 ? '0,0,0' : '255,255,255'},${0.03 + rr() * 0.05})`; g.fillRect(rr() * w, rr() * h, 3, 3); }
  // diagonal highway
  g.strokeStyle = '#45494c'; g.lineWidth = 74; g.beginPath(); g.moveTo(120, h); g.lineTo(1560, 0); g.stroke();
  g.strokeStyle = 'rgba(240,240,230,.8)'; g.lineWidth = 4; g.setLineDash([26, 22]);
  g.beginPath(); g.moveTo(120, h); g.lineTo(1560, 0); g.stroke(); g.setLineDash([]);
  // green squares + baseball diamond
  g.fillStyle = '#243f27'; g.fillRect(560, 420, 210, 150); g.fillRect(1350, 1250, 260, 190);
  g.save(); g.translate(760, 1640); g.fillStyle = '#2c5230'; g.beginPath(); g.arc(0, 0, 95, 0, 7); g.fill();
  g.fillStyle = '#c9b18a'; g.beginPath(); g.moveTo(0, 40); g.lineTo(62, -38); g.lineTo(-62, -38); g.closePath(); g.fill(); g.restore();
  // river edges
  g.fillStyle = '#31424c'; g.fillRect(0, 0, 90, h); g.fillRect(w - 110, 0, 110, h);
});
const satGroup = new THREE.Group(); satGroup.visible = false; scene.add(satGroup);
let satMat, satBMat, satCars;
{
  const voidG = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshBasicMaterial({ color: 0x10181d }));
  voidG.rotation.x = -Math.PI / 2; voidG.position.set(0, -46, -1410); satGroup.add(voidG);
  // street-network ground texture (buildings are real 3D boxes above it)
  const streetTex = canvasTex(1024, 1024, (g, w, h) => {
    const rr = rng(31);
    g.fillStyle = '#23272a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { g.fillStyle = `rgba(${rr() < .5 ? '0,0,0' : '255,255,255'},${0.03 + rr() * 0.05})`; g.fillRect(rr() * w, rr() * h, 2, 2); }
    g.fillStyle = '#4a4f4c';
    for (let x = 55; x < w; x += 64) g.fillRect(x, 0, 11, h);
    for (let y = 25; y < h; y += 40) g.fillRect(0, y, w, 7);
    g.fillStyle = '#22371f'; g.fillRect(280, 210, 105, 75); g.fillRect(675, 625, 130, 95);
    g.strokeStyle = '#3c4042'; g.lineWidth = 34; g.beginPath(); g.moveTo(60, h); g.lineTo(780, 0); g.stroke();
    g.strokeStyle = 'rgba(240,240,230,.75)'; g.lineWidth = 2; g.setLineDash([13, 11]);
    g.beginPath(); g.moveTo(60, h); g.lineTo(780, 0); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#2c3e46'; g.fillRect(0, 0, 45, h); g.fillRect(w - 55, 0, 55, h);
  });
  satMat = new THREE.MeshBasicMaterial({ map: streetTex, transparent: true, opacity: 0, fog: false });
  const map = new THREE.Mesh(new THREE.PlaneGeometry(980, 980), satMat);
  map.rotation.x = -Math.PI / 2; map.position.set(0, -40, -1410); satGroup.add(map);
  // instanced rooftop blocks (parallax + shadows-side faces when viewed obliquely)
  const roofTex = canvasTex(256, 256, (g, w, h) => {
    const rr = rng(8);
    g.fillStyle = '#83807a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { const v = 95 + rr() * 70; g.fillStyle = `rgba(${v},${v},${v - 6},.5)`; g.fillRect(rr() * w, rr() * h, 2, 2); }
    for (let i = 0; i < 3; i++) { g.fillStyle = 'rgba(70,70,72,.5)'; g.fillRect(rr() * w * .8, rr() * h * .8, 8 + rr() * 14, 6 + rr() * 10); }
  });
  satBMat = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95, transparent: true, opacity: 0 });
  const bGeo = new THREE.BoxGeometry(1, 1, 1); bGeo.translate(0, 0.5, 0);
  const blocks = [];
  const RR = rng(555);
  const toWorld = (cx, cy) => [(cx / 2048 - 0.5) * 980, -1410 - (cy / 2048 - 0.5) * 980];
  const ave = [], str = [];
  for (let x = 110; x < 2048; x += 150) ave.push(x);
  for (let y = 50; y < 2048; y += 80) str.push(y);
  // highway diagonal in world XZ: canvas (120,2048)->(1560,0)
  const hwA = toWorld(120, 2048), hwB = toWorld(1560, 0);
  const distToHw = (x, z) => {
    const vx = hwB[0] - hwA[0], vz = hwB[1] - hwA[1], wx = x - hwA[0], wz = z - hwA[1];
    const u = Math.max(0, Math.min(1, (wx * vx + wz * vz) / (vx * vx + vz * vz)));
    return Math.hypot(wx - u * vx, wz - u * vz);
  };
  for (let i = 0; i < ave.length - 1; i++) for (let j = 0; j < str.length - 1; j++) {
    let y = str[j] + 14;
    while (y < str[j + 1] - 16) {
      const bh = 24 + RR() * 44; let x = ave[i] + 14;
      while (x < ave[i + 1] - 16) {
        const bw = 26 + RR() * 52;
        const [wx, wz] = toWorld(x + bw / 2, y + bh / 2);
        const inPark = (x > 540 && x < 790 && y > 400 && y < 590) || (x > 1330 && x < 1630 && y > 1230 && y < 1460);
        if (!inPark && distToHw(wx, wz) > 34) blocks.push({ x: wx, z: wz, w: bw / 2048 * 980, d: bh / 2048 * 980, h: 3 + Math.pow(RR(), 1.5) * 13 });
        x += bw + 9;
      }
      y += bh + 9;
    }
  }
  const satMesh = new THREE.InstancedMesh(bGeo, satBMat, blocks.length);
  {
    const d = new THREE.Object3D(), c = new THREE.Color();
    const tints = [0xb0a89c, 0x9aa0a0, 0xb5aa9a, 0x8f979c, 0xa89a88, 0x99938c];
    blocks.forEach((b, i) => {
      d.position.set(b.x, -40, b.z); d.rotation.set(0, 0, 0); d.scale.set(b.w, b.h, b.d); d.updateMatrix();
      satMesh.setMatrixAt(i, d.matrix); satMesh.setColorAt(i, c.setHex(tints[(RR() * tints.length) | 0]));
    });
  }
  satGroup.add(satMesh);
  // moving highway light cars along the diagonal
  satCars = new THREE.InstancedMesh(new THREE.BoxGeometry(2.4, 1.1, 5), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 }), 36);
  {
    const d = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < 36; i++) { d.position.set(0, -38, 0); d.updateMatrix(); satCars.setMatrixAt(i, d.matrix); satCars.setColorAt(i, c.setHex(i % 3 ? 0xfff2cf : 0xff4455)); }
  }
  satCars.userData.hwA = hwA; satCars.userData.hwB = hwB;
  satGroup.add(satCars);
  const bc = textPlane(['BASED UPON A NOVEL BY', 'THE AUTHOR'], 300, 76, { w: 2048, h: 512, size: 200, small: 110 });
  bc.rotation.x = -Math.PI / 2;
  bc.position.set(0, 2, -1460); bc.material.opacity = 0; satGroup.add(bc);
  credits.push({ mesh: bc, mat: bc.material, t0: 68.5, t1: 73.5 });
}
const finale = new THREE.Group(); finale.visible = false; scene.add(finale);
{
  finale.add(box(130, 10, 150, std(0x2b3446, { roughness: 0.8 }), 0, -18, -1452));
  for (const [w, d, x, z] of [[130, 2.5, 0, -1525], [130, 2.5, 0, -1379], [2.5, 150, -63, -1452], [2.5, 150, 63, -1452]])
    finale.add(box(w, 2.2, d, std(0x1c2432), x, -12, z));
  // lamp post the camera settles beside, silhouetted against the blown sky
  const poleM = std(0x11141a, { roughness: 0.6, metalness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 88, 8), poleM); pole.position.set(4.5, 31, -1408); finale.add(pole);
  finale.add(box(6, 0.3, 0.3, poleM, 2.2, 70, -1408));
  const lampHead = new THREE.Mesh(new THREE.SphereGeometry(0.65, 10, 8), basic(0xfff3da)); lampHead.position.set(0.2, 69.4, -1408); finale.add(lampHead);
  const lg = glowSprite(0xfff3da, 8, 0.45); lg.position.copy(lampHead.position); finale.add(lg);
  const dc = textPlane(['DIRECTED BY', 'YOUR DIRECTOR'], 74, 18, { w: 2048, h: 512, size: 170, small: 84, color: '#232b36', distress: false });
  dc.position.set(0, 46, -1490); dc.material.opacity = 0; finale.add(dc);
  credits.push({ mesh: dc, mat: dc.material, t0: 74.5, t1: 78.5 });
}

// ---------------------------------------------------------------- final grade pass (mirror/grade/grain/CA/flash)
const gradeUni = {
  tSrc: { value: null }, tDepth: { value: null }, uTime: { value: 0 }, uMirror: { value: 0 }, uTemp: { value: -0.2 },
  uSat: { value: 1.08 }, uLift: { value: 0.03 }, uExpo: { value: 1.06 }, uWhite: { value: 0 },
  uFlash: { value: 0 }, uCA: { value: 0.005 }, uRes: { value: new THREE.Vector2(W, H) },
  uFocusDist: { value: 200 }, uDOFPx: { value: 0 }, uNear: { value: 0.08 }, uFar: { value: 12000 },
};
const gradePass = new Pass(`uniform sampler2D tSrc; uniform sampler2D tDepth;
  uniform float uTime, uMirror, uTemp, uSat, uLift, uExpo, uWhite, uFlash, uCA, uFocusDist, uDOFPx, uNear, uFar;
  uniform vec2 uRes; in vec2 vUv; layout(location=0) out vec4 O;
  ${''}
  float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  float hash13(vec3 q){ vec3 p3 = fract(q*.1031); p3 += dot(p3,p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
  vec3 aces(vec3 x){ const mat3 i=mat3(.59719,.07600,.02840, .35458,.90834,.13383, .04823,.01566,.83777);
    const mat3 o=mat3(1.60475,-.10208,-.00327, -.53108,1.10813,-.07276, -.07371,-.00605,1.07602);
    vec3 v=i*x; vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(v+.238081); return clamp(o*(a/b),0.,1.); }
  void main(){
    vec2 uv = vUv;
    float mx = uv.x < .5 ? uv.x : 1.-uv.x;
    float my = uv.y < .5 ? uv.y : 1.-uv.y;
    vec2 muv = mix(uv, vec2(mx, mix(uv.y, my, .55)), uMirror);
    vec2 q = uv - .5;
    vec2 caOff = q * uCA;
    vec3 sharp;
    sharp.r = textureLod(tSrc, muv + caOff, 0.).r;
    sharp.g = textureLod(tSrc, muv, 0.).g;
    sharp.b = textureLod(tSrc, muv - caOff, 0.).b;
    vec3 col = sharp;
    if (uDOFPx > 0.5) {
      float dpth = textureLod(tDepth, uv, 0.).r;
      float viewZ = (uNear * uFar) / ((uFar - uNear) * dpth - uFar);
      float dist = clamp(-viewZ, 0., 4000.);
      float coc = clamp(abs(dist - uFocusDist) / max(uFocusDist * 1.15 + 4., 1.), 0., 1.) * uDOFPx;
      if (coc > 0.75) {
        vec3 bl = sharp;
        for (int i = 0; i < 18; i++) {
          float a = float(i) * 2.39996;
          float rr2 = sqrt((float(i) + .5) / 18.);
          vec2 off = vec2(cos(a), sin(a)) * rr2 * coc / uRes;
          bl += textureLod(tSrc, muv + off, 0.).rgb;
        }
        bl /= 19.;
        col = mix(sharp, bl, clamp((coc - 0.75) / 3., 0., 1.) * 0.88);
      }
    }
    col *= vec3(1.+uTemp*.28, 1., 1.-uTemp*.28);
    float l = dot(col, vec3(.2126,.7152,.0722));
    col = mix(vec3(l), col, uSat);
    col = mix(col, vec3(.52,.57,.6), uLift);
    col *= uExpo;
    col = aces(col*1.05);
    col = mix(col, vec3(.97,.94,.88), uWhite);
    col += vec3(1.,.95,.87) * uFlash;
    float vig = 1. - .22*smoothstep(.06,.62,dot(q,q)*2.2);
    col *= vig;
    float n = hash12(gl_FragCoord.xy + fract(uTime*7.31)*913.) - .5;
    col += n * .028 * (1.-.5*abs(l*2.-1.));
    col += (hash13(vec3(gl_FragCoord.yx, fract(uTime)*997.))-.5)/255.;
    O = vec4(clamp(col,0.,1.), 1.);
  }`, gradeUni);

// ---------------------------------------------------------------- per-frame
function pathAt(t) {
  return {
    pos: new THREE.Vector3(xAt(t), yAt(t), zAt(t)),
    look: new THREE.Vector3(lookXAt(t), lookYAt(t), lookZAt(t)),
    fov: fovAt(t), roll: rollAt(t),
  };
}
const fogCity = new THREE.Color(0x182640), fogDay = new THREE.Color(0x707d84), fogBrain = new THREE.Color(0x20060a), fogFinale = new THREE.Color(0xb9bda9);
const tmpC = new THREE.Color();
function pose(t) {
  const p = pathAt(t);
  camera.position.copy(p.pos);
  camera.up.set(0, 1, 0);
  camera.lookAt(p.look);
  camera.rotateZ(p.roll);
  camera.fov = p.fov; camera.updateProjectionMatrix();
  sky.position.copy(camera.position);
  skyUni.uTime.value = t;
  skyUni.uBrain.value = smooth(53, 56, t) * (1 - smooth(67, 69, t));
  skyUni.uBlow.value = smooth(72.5, 76, t);

  city.visible = t < 54.4;
  brain.visible = t >= 53.4 && t < 68.4;
  satGroup.visible = t >= 67.6 && t < 74.6;
  finale.visible = t >= 72.8;
  if (city.visible) updateTraffic(t);
  brainUni.uTime.value = t;
  if (brain.visible) brain.userData.embers.rotation.y = t * 0.012;
  screenUni.uTime.value = t;
  screenUni.uMorph.value = smooth(51.5, 53.8, t);
  screenUni.uOpacity.value = 1 - smooth(53.2, 53.9, t) * 0.97;
  if (satGroup.visible) {
    satMat.opacity = smooth(67.8, 68.8, t) * (1 - smooth(73.2, 74.4, t));
    satBMat.opacity = satMat.opacity;
    satCars.material.opacity = satMat.opacity;
    const { hwA, hwB } = satCars.userData;
    const d = dummy;
    for (let i = 0; i < 36; i++) {
      const lane = (i % 2 ? 7 : -7), u = ((i * 0.618) + t * (i % 2 ? 0.018 : -0.014)) % 1;
      const uu = u < 0 ? u + 1 : u;
      const px = hwA[0] + (hwB[0] - hwA[0]) * uu, pz = hwA[1] + (hwB[1] - hwA[1]) * uu;
      const ang = Math.atan2(hwB[0] - hwA[0], hwB[1] - hwA[1]);
      d.position.set(px + Math.cos(ang) * lane, -38.5, pz - Math.sin(ang) * lane);
      d.rotation.set(0, ang + (i % 2 ? 0 : Math.PI), 0); d.scale.set(1, 1, 1); d.updateMatrix();
      satCars.setMatrixAt(i, d.matrix);
    }
    satCars.instanceMatrix.needsUpdate = true;
  }
  titleMat.opacity = smooth(9.5, 12, t) * (1 - smooth(17, 19, t));
  for (const cr of credits) {
    const fade = 0.9;
    cr.mat.opacity = smooth(cr.t0, cr.t0 + fade, t) * (1 - smooth(cr.t1 - fade, cr.t1, t));
    cr.mesh.visible = cr.mat.opacity > 0.01;
  }
  // fog mood by segment
  tmpC.copy(fogCity);
  tmpC.lerp(fogDay, smooth(43, 49, t) * (1 - smooth(52, 55, t)));
  tmpC.lerp(fogBrain, smooth(53, 56, t) * (1 - smooth(67, 69, t)));
  tmpC.lerp(fogFinale, smooth(72.5, 76, t));
  scene.fog.color.copy(tmpC);
  scene.fog.density = 0.0012 * (1 - 0.4 * smooth(43, 49, t) * (1 - smooth(52, 55, t))) + 0.0016 * smooth(53, 56, t) * (1 - smooth(67, 69, t)) + 0.0006 * smooth(72.5, 76, t);

  // grade by segment
  const g = gradeUni;
  g.uTime.value = t;
  g.uMirror.value = 1.0 * (1 - smooth(4.5, 8.5, t));
  g.uTemp.value = -0.22
    + 0.6 * smooth(25, 29, t) * (1 - smooth(34, 40, t))          // wet red street
    + 0.45 * smooth(53, 56, t) * (1 - smooth(67, 70, t))       // fiery brain
    - 0.1 * smooth(72.5, 76, t);                               // pale finale
  g.uSat.value = 1.1 - 0.42 * smooth(43, 49, t) * (1 - smooth(52, 55, t) + smooth(67, 70, t) * (1 - smooth(72, 74, t))) + 0.22 * smooth(53, 56, t) * (1 - smooth(67, 70, t));
  g.uLift.value = 0.03 + 0.18 * smooth(43, 49, t) * (1 - smooth(52, 55, t));
  g.uExpo.value = 1.06 + 0.1 * smooth(43, 49, t) * (1 - smooth(52, 55, t));
  g.uWhite.value = smooth(73, 76.5, t) * 0.8;
  const flashAt = (c, wdt, amp) => { const u = (t - c) / wdt; return Math.exp(-u * u) * amp; };
  g.uFlash.value = flashAt(53.8, 0.45, 0.85) + flashAt(68.2, 0.4, 0.9) + flashAt(73.2, 0.5, 0.35);
  g.uCA.value = 0.005 + 0.003 * smooth(51, 53.5, t) * (1 - smooth(54, 56, t));

}
function sppAt(t) { return (t > 9 && t < 54) ? SPPQ : 1; }
const focusAt = keyed([[0,320],[8,200],[12,95],[16,70],[20,14],[22,5.5],[26,25],[29,8],[33,70],[39,45],[46,160],[54,150],[68,220],[70,480],[78,220]]);
const dofAt = keyed([[0,0],[8,0],[12,2],[16,2.5],[20,4],[22,5],[26,3],[29,4.5],[33,3],[39,3],[46,2],[54,0],[68,0],[70,0],[78,2]]);
function showFrame(f) {
  f = clamp(Math.round(f), 0, N - 1);
  const t = f / FPS;
  const spp = sppAt(t);
  renderer.setRenderTarget(rtAcc);
  renderer.setClearColor(0x000000, 1);
  renderer.clear(true, false, false);
  for (let k = 0; k < spp; k++) {
    const tt = t + (spp > 1 ? ((k + 0.5) / spp - 0.5) / FPS : 0);
    pose(Math.max(0, tt));
    renderer.setRenderTarget(rtScene);
    renderer.render(scene, camera);
    copyAdd.uniforms.t.value = rtScene.texture;
    copyAdd.uniforms.k.value = 1 / spp;
    copyAdd.render(renderer, rtAcc);
  }
  const g = gradeUni;
  g.tSrc.value = rtAcc.texture;
  g.tDepth.value = rtScene.depthTexture;
  g.uFocusDist.value = focusAt(t);
  g.uDOFPx.value = dofAt(t);
  gradePass.render(renderer, null);
  return f;
}

const gl = renderer.getContext();
const pixels = new Uint8Array(W * H * 4);
async function send(f, url) {
  showFrame(f);
  renderer.setRenderTarget(null);
  gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  const res = await fetch(url, { method: 'POST', body: pixels });
  if (!res.ok) throw new Error('frame rejected ' + res.status);
}

showFrame(0);
window.film = { N, W, H, FPS, showFrame, send, renderer, camera, scene };
window.filmReady = Promise.resolve(true);
if (qs.has('t')) showFrame(Math.round(+qs.get('t') * FPS));
if (qs.has('play')) {
  const t0 = performance.now(), from = +(qs.get('from') || 0);
  const tick = () => {
    const tt = from + (performance.now() - t0) / 1000;
    showFrame(Math.min(tt * FPS, N - 1));
    if (tt < DUR) requestAnimationFrame(tick);
  };
  tick();
}
