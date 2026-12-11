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
const rtAcc = rt(W, H, { samples: 4 });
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

scene.add(new THREE.HemisphereLight(0x8fa3cc, 0x3a2d1e, 2.6));
const sunL = new THREE.DirectionalLight(0xffc490, 3.2); sunL.position.set(-300, 420, -500); scene.add(sunL);
const fillL = new THREE.DirectionalLight(0x5f7fc0, 1.3); fillL.position.set(200, 120, 300); scene.add(fillL); // fill from behind camera lights car fronts/rears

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

// storefronts on the left buildings (sidewalk segment, z -520..-700) + a few right
for (let i = 0; i < 9; i++) {
  const left = i < 6;
  const p = new THREE.Mesh(new THREE.PlaneGeometry(26, 5.2), new THREE.MeshStandardMaterial({ map: storefrontTexture(i), roughness: 0.6 }));
  p.position.set(left ? -23.9 : 23.9, 2.6, -535 - (i % 6) * 27 - (left ? 0 : 90));
  p.rotation.y = left ? Math.PI / 2 : -Math.PI / 2;
  city.add(p);
}
// blade signs + facade clutter signs
{
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 2.6), new THREE.MeshBasicMaterial({ map: signTexture(i), side: THREE.DoubleSide }));
    m.position.set(side * 20.5, 11 + (i % 4) * 4, 190 - i * 66 - (i * 17 % 38));
    city.add(m);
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
  const body = std(color, { roughness: 0.34, metalness: 0.15, emissive: color, emissiveIntensity: 0.38 }); // no envmap: keep metalness low or paint goes black
  const glassM = std(0x18242f, { roughness: 0.18, metalness: 0.3 });
  const dark = std(0x0b0e13, { roughness: 0.9 });
  g.add(box(1.86, 0.58, 4.6, body, 0, 0.62, 0));
  const hood = box(1.8, 0.16, 1.1, body, 0, 0.88, -1.95); hood.rotation.x = 0.16; g.add(hood);
  g.add(box(1.66, 0.52, 2.25, glassM, 0, 1.16, 0.18));
  g.add(box(1.7, 0.1, 2.3, body, 0, 1.44, 0.18));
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
}
// hollow gate taxis the camera passes through (rear window in, windshield out)
const emergencyMats = [];
function makeGateTaxi(bodyColor, emergency = false) {
  const g = new THREE.Group();
  const body = std(bodyColor, { roughness: 0.38, metalness: 0.15, emissive: bodyColor, emissiveIntensity: 0.18 });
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
const PEDS = 200;
const pedMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.85, 3, 8), std(0x0a0d13, { roughness: 1 }), PEDS);
const pedData = [];
for (let i = 0; i < PEDS; i++) {
  const crosser = R() < 0.3;
  pedData.push({ x: crosser ? -16 + R() * 32 : (R() < 0.5 ? -1 : 1) * (19.5 + R() * 3), z: 240 - R() * 1250, vx: crosser ? (0.7 + R() * 0.8) * (R() < 0.5 ? 1 : -1) : 0, vz: crosser ? 0 : (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.9), ph: R() * 7, s: 0.9 + R() * 0.25 });
}
city.add(pedMesh);
const dummy = new THREE.Object3D();
const wrapZ = (z) => { const L = 1320; let v = (z + 1020) % L; if (v < 0) v += L; return v - 1020; };
function updateTraffic(t) {
  trailData.forEach((tr, i) => { dummy.position.set(tr.x, tr.y, wrapZ(tr.z + tr.dir * t * tr.speed)); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, tr.len); dummy.updateMatrix(); trailMesh.setMatrixAt(i, dummy.matrix); });
  trailMesh.instanceMatrix.needsUpdate = true;
  pedData.forEach((p, i) => {
    const x = p.vx ? -16 + ((p.x + 16 + t * p.vx) % 32 + 32) % 32 : p.x;
    dummy.position.set(x, 0.95 * p.s + Math.abs(Math.sin(t * 5 + p.ph)) * 0.05, wrapZ(p.z + t * p.vz));
    dummy.rotation.set(0, p.vx ? Math.PI / 2 : 0, 0); dummy.scale.set(p.s, p.s, p.s); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix);
  });
  pedMesh.instanceMatrix.needsUpdate = true;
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
      float fbm(vec3 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p=p*2.07+vec3(3.1); a*=.5; } return s; }
      void main(){
        vec3 p = vW * 0.016 + vec3(0., 0., uTime*0.012);
        vec3 warp = vec3(fbm(p*1.4), fbm(p*1.4+7.3), fbm(p*1.4+2.9));
        float w1 = fbm(p + warp*1.6);
        float w2 = fbm(p*3.1 - warp*1.2 + uTime*0.02);
        vec3 col = mix(vec3(.16,.01,0.), vec3(.78,.13,.005), smoothstep(.28,.6,w1));
        col = mix(col, vec3(1.,.45,.04), smoothstep(.5,.82,w2)*smoothstep(.3,.65,w1));
        col += vec3(1.,.82,.3) * pow(max(0.,1.-abs(w1-.52)*4.5),3.) * .8;
        col += vec3(1.,.7,.2) * smoothstep(.78,.95,w1*w2*1.6) * .7;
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
let satMat;
{
  const voidG = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), new THREE.MeshBasicMaterial({ color: 0x10181d }));
  voidG.rotation.x = -Math.PI / 2; voidG.position.set(0, -46, -1410); satGroup.add(voidG);
  satMat = new THREE.MeshBasicMaterial({ map: satTex, transparent: true, opacity: 0, fog: false });
  const map = new THREE.Mesh(new THREE.PlaneGeometry(980, 980), satMat);
  map.rotation.x = -Math.PI / 2; map.position.set(0, -40, -1410); satGroup.add(map);
  const bc = textPlane(['BASED UPON A NOVEL BY', 'THE AUTHOR'], 300, 76, { w: 2048, h: 512, size: 200, small: 110 });
  bc.rotation.x = -Math.PI / 2;
  bc.position.set(0, -36.5, -1460); bc.material.opacity = 0; satGroup.add(bc);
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
  tSrc: { value: null }, uTime: { value: 0 }, uMirror: { value: 0 }, uTemp: { value: -0.2 },
  uSat: { value: 1.08 }, uLift: { value: 0.03 }, uExpo: { value: 1.06 }, uWhite: { value: 0 },
  uFlash: { value: 0 }, uCA: { value: 0.004 }, uRes: { value: new THREE.Vector2(W, H) },
};
const gradePass = new Pass(`uniform sampler2D tSrc; uniform float uTime, uMirror, uTemp, uSat, uLift, uExpo, uWhite, uFlash, uCA;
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
    vec3 col;
    col.r = textureLod(tSrc, muv + caOff, 0.).r;
    col.g = textureLod(tSrc, muv, 0.).g;
    col.b = textureLod(tSrc, muv - caOff, 0.).b;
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
function showFrame(f) {
  f = clamp(Math.round(f), 0, N - 1);
  const t = f / FPS;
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
  if (satGroup.visible) satMat.opacity = smooth(67.8, 68.8, t) * (1 - smooth(73.2, 74.4, t));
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

  renderer.setRenderTarget(rtAcc);
  if (!city.visible && !brain.visible && !satGroup.visible && !finale.visible) renderer.setClearColor(0x000000, 1);
  renderer.render(scene, camera);
  g.tSrc.value = rtAcc.texture;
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
