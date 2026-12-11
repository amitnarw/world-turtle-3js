// Limitless credits-intro homage: a 30 s "fractal zoom" in the manner of the
// film's opening titles — rooftop drop, street-canyon rush, through a chain of
// taxis, into a Times Square screen, inside a firing brain, out to a bird's-eye
// Manhattan grid, ending on a rooftop looking at the sky.
// Original procedural three.js scene (no film footage, likenesses, or dialogue).
// Reuses this repo's engine patterns: deterministic clock (pure f(frame)),
// hand-rolled post stack (lib.js/post.js copied from ../web), raw-frame render sink.
import * as THREE from 'three';
import { rt, clamp, smooth, lerp, rng } from './lib.js';
import { makePost } from './post.js';

const qs = new URLSearchParams(location.search);
const W = +(qs.get('w') || 1280), H = Math.round(W * 9 / 16);
const FPS = 60, DUR = 30, N = FPS * DUR;
const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;

const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const post = makePost(W, H);
const rtAcc = rt(W, H, { samples: 4 });
const camera = new THREE.PerspectiveCamera(62, W / H, 0.08, 9000);
const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x16233d, 0.0011);

const R = rng(2011); // deterministic world generation

// ---------------------------------------------------------------- helpers
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function box(w, h, d, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); return m;
}
const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
const basic = (color, o = {}) => new THREE.MeshBasicMaterial({ color, ...o });

// monotone cubic (PCHIP-style) interpolation for the camera clock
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
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const hh = h[i], u = (x - xs[i]) / hh, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * ys[i] + (u3 - 2 * u2 + u) * hh * m[i] + (-2 * u3 + 3 * u2) * ys[i + 1] + (u3 - u2) * hh * m[i + 1];
  };
}
const keyed = (pairs, idx) => pchip(pairs.map(p => p[0]), pairs.map(p => p[idx]));

// ---------------------------------------------------------------- camera clock
// z runs down the avenue, through the taxi gates (-605/-685/-765) and the
// screen plane (-1000), then pulls back/up for the overhead grid reveal.
const zAt = keyed([[0, 240], [1.2, 110], [2.5, -40], [4, -190], [6, -340], [8, -475], [9.5, -555], [11, -640], [12.5, -725], [14, -810], [16, -888], [17.5, -958], [19, -1018], [21, -1125], [23, -1245], [25, -1335], [27, -1085], [28.3, -1245], [29.2, -1372], [30, -1382]], 1);
const yAt = keyed([[0, 105], [1.2, 58], [2.5, 20], [4, 8], [6, 5.5], [8, 4.2], [9.5, 2.1], [11, 1.55], [12.5, 1.55], [14, 1.9], [16, 4.2], [17.5, 9], [19, 16], [21, 26], [23, 34], [25, 44], [27, 285], [28.3, 130], [29.2, 24], [30, 28]], 1);
const fovAt = keyed([[0, 58], [2.5, 68], [6, 76], [10, 82], [14, 84], [17.5, 74], [19, 66], [23, 70], [25, 62], [27, 52], [28.3, 60], [30, 66]], 1);
const lookX = keyed([[0, 0], [6, 0], [14, 0], [21, 0], [25, 0], [27, 0], [28.3, 0], [30, 0]], 1);
const lookY = keyed([[0, 15], [2.5, 6], [6, 6], [10, 3], [14, 4], [17.5, 18], [19, 20], [21, 24], [23, 10], [25, -25], [27, -40], [28.3, 0], [29.2, 38], [30, 58]], 1);
const lookZ = keyed([[0, -150], [2.5, -250], [6, -500], [10, -700], [14, -905], [17.5, -1010], [19, -1200], [21, -1420], [23, -1500], [25, -1420], [27, -1400], [28.3, -1405], [29.2, -1470], [30, -1510]], 1);

function pathAt(t) {
  const taxiLock = 1 - smooth(9.6, 10.4, t) * (1 - smooth(13.8, 15.2, t)); // centred while passing through cabs
  const amp = taxiLock * (1 - 0.7 * smooth(18, 19.5, t)) * (1 - smooth(24, 26, t));
  const x = (3.0 * Math.sin(t * 0.45) + 1.4 * Math.sin(t * 1.13 + 1.7)) * amp + 4 * Math.sin(t * 0.6) * smooth(19.5, 22, t) * (1 - smooth(24.5, 26.5, t));
  return {
    pos: new THREE.Vector3(x, yAt(t), zAt(t)),
    look: new THREE.Vector3(lookX(t) + x * 0.3, lookY(t), lookZ(t)),
    fov: fovAt(t),
    roll: 0.035 * Math.sin(t * 0.9) * amp + 0.10 * Math.sin(t * 0.8) * smooth(20, 22, t) * (1 - smooth(26, 28, t)),
  };
}

// ---------------------------------------------------------------- sky dome
const skyUni = { uTime: { value: 0 }, uBrain: { value: 0 } };
const sky = new THREE.Mesh(new THREE.SphereGeometry(4200, 32, 16), new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUni,
  vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `precision highp float; varying vec3 vD; uniform float uTime, uBrain;
    float hash(vec3 p){ p = fract(p*.3183099 + vec3(.1,.2,.3)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    void main(){
      float up = clamp(vD.y, -1., 1.);
      vec3 dusk = mix(vec3(.98,.55,.28), vec3(.16,.24,.48), smoothstep(-.02,.28,up));
      dusk = mix(dusk, vec3(.015,.03,.10), smoothstep(.25,.75,up));
      vec3 brain = mix(vec3(.01,.05,.13), vec3(.002,.008,.03), smoothstep(-.1,.6,up));
      vec3 col = mix(dusk, brain, uBrain);
      vec3 cell = floor(vD * 220.);
      float s = step(.9975, hash(cell)) * smoothstep(.05,.4,up);
      col += vec3(.8,.9,1.) * s * (.5+.5*sin(uTime*2.+hash(cell.zyx)*40.)) * (0.4+0.6*uBrain);
      col += vec3(1.,.6,.3) * pow(max(dot(normalize(vec3(vD.x,0.,vD.z)), normalize(vec3(-.7,0.,-.7))),0.), 6.) * pow(1.-abs(up),3.) * (1.-uBrain) * .8;
      gl_FragColor = vec4(col, 1.);
    }`,
}));
sky.frustumCulled = false; scene.add(sky);

scene.add(new THREE.HemisphereLight(0x8fa3cc, 0x2a2118, 1.55));
const sun = new THREE.DirectionalLight(0xffc490, 1.5); sun.position.set(-300, 400, -600); scene.add(sun);
const fill = new THREE.DirectionalLight(0x5f7fc0, 0.6); fill.position.set(200, 100, 300); scene.add(fill);

// ---------------------------------------------------------------- city group
const city = new THREE.Group(); scene.add(city);
const CITY_Z0 = 240, CITY_Z1 = -985;

// street + sidewalks + lane dashes
{
  const road = box(38, 0.1, 1250, std(0x11151d, { roughness: 0.45, metalness: 0.25 }), 0, -0.05, -380);
  city.add(road);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(5000, 5000), std(0x0d1220, { roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.4, -400); city.add(ground); // kills sky-void below the horizon
  const plaza = box(190, 0.12, 220, std(0x121722, { roughness: 0.6 }), 0, -0.02, -1010); city.add(plaza);
  for (const s of [-1, 1]) city.add(box(6, 0.28, 1250, std(0x232833), s * 21, 0.14, -380));
  const dashGeo = new THREE.PlaneGeometry(0.35, 4);
  const dashes = new THREE.InstancedMesh(dashGeo, basic(0xd8dde6), 240);
  const d = new THREE.Object3D(); let di = 0;
  for (let i = 0; i < 120; i++) for (const lx of [-6, 6]) {
    d.position.set(lx, 0.03, 220 - i * 10); d.rotation.set(-Math.PI / 2, 0, 0); d.scale.set(1, 1, 1); d.updateMatrix();
    dashes.setMatrixAt(di++, d.matrix);
  }
  city.add(dashes);
}

// buildings (instanced) + facade windows (instanced planes)
const buildingTints = [0x4a5568, 0x576276, 0x42506a, 0x5c5266, 0x4c5e5e, 0x655741];
{
  const mats = [], wins = [];
  let z = CITY_Z0;
  while (z > CITY_Z1 + 40) {
    const segLen = 30 + R() * 22;
    const isGap = (Math.abs(((z / 185) % 1 + 1) % 1) < 0.09); // cross-street gaps
    for (const side of [-1, 1]) {
      if (!isGap && R() > 0.08) {
        const thick = 14 + R() * 16, inner = side * (24.5 + R() * 5);
        const hgt = (z < -700 ? 55 + R() * 60 : 28 + R() * 55) * (0.7 + R() * 0.6);
        const cx = inner + side * thick / 2, cz = z - segLen / 2;
        mats.push({ x: cx, y: hgt / 2, z: cz, sx: thick, sy: hgt, sz: segLen - 2, tint: buildingTints[(R() * buildingTints.length) | 0] });
        // windows on the street facade
        const cols = Math.floor(segLen / 3.0), rows = Math.floor(hgt / 3.0);
        for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
          if (R() < 0.32) continue;
          const warm = R() < 0.72;
          wins.push({
            x: inner - side * 0.15, y: 3 + rI * 3.0, z: cz - segLen / 2 + (cI + 0.5) * (segLen / cols),
            ry: side < 0 ? Math.PI / 2 : -Math.PI / 2,
            col: warm ? [1.0, 0.78 + R() * 0.18, 0.5] : [0.62, 0.78, 1.0],
            glow: R() < 0.06,
          });
        }
      }
      // second-row skyline silhouettes (depth behind gaps/above front row)
      if (R() > 0.25) {
        const thick = 20 + R() * 20, inner = side * (58 + R() * 30);
        const hgt = 60 + R() * 110;
        mats.push({ x: inner + side * thick / 2, y: hgt / 2, z: z - segLen / 2, sx: thick, sy: hgt, sz: segLen - 4, tint: 0x2c3850 });
      }
      // distant skyline ring (fills the horizon at the opening drop)
      if (R() > 0.35) {
        const thick2 = 24 + R() * 26, inner2 = side * (115 + R() * 80), hgt2 = 80 + R() * 130;
        mats.push({ x: inner2 + side * thick2 / 2, y: hgt2 / 2, z: z - segLen / 2, sx: thick2, sy: hgt2, sz: 34 + R() * 20, tint: 0x33405c });
      }
    }
    z -= segLen + (isGap ? 16 : 0);
  }
  const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.9 }), mats.length);
  const d = new THREE.Object3D(), c = new THREE.Color();
  mats.forEach((b, i) => { d.position.set(b.x, b.y, b.z); d.rotation.set(0, 0, 0); d.scale.set(b.sx, b.sy, b.sz); d.updateMatrix(); bMesh.setMatrixAt(i, d.matrix); bMesh.setColorAt(i, c.setHex(b.tint)); });
  city.add(bMesh);
  const wMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), wins.length);
  wins.forEach((w, i) => {
    d.position.set(w.x, w.y, w.z); d.rotation.set(0, w.ry, 0); const s = w.glow ? 1.7 : 1; d.scale.set(s, s, 1); d.updateMatrix();
    wMesh.setMatrixAt(i, d.matrix); wMesh.setColorAt(i, c.setRGB(w.col[0], w.col[1], w.col[2]));
  });
  city.add(wMesh);
  // street lamps
  const lampGlow = new THREE.InstancedMesh(new THREE.SphereGeometry(0.32, 8, 6), basic(0xffd9a0), 90);
  const poleGeo = new THREE.CylinderGeometry(0.09, 0.12, 7, 6);
  const poles = new THREE.InstancedMesh(poleGeo, std(0x14181f), 90);
  for (let i = 0; i < 90; i++) {
    const side = i % 2 ? 1 : -1, lz = 210 - (i >> 1) * 27;
    d.rotation.set(0, 0, 0); d.scale.set(1, 1, 1);
    d.position.set(side * 19, 3.5, lz); d.updateMatrix(); poles.setMatrixAt(i, d.matrix);
    d.position.set(side * 18.2, 7.1, lz); d.updateMatrix(); lampGlow.setMatrixAt(i, d.matrix);
  }
  city.add(poles, lampGlow);
}

// billboards / signs (canvas-painted abstract ads + tickers)
function adTexture(variant) {
  return canvasTex(512, 256, (g, w, h) => {
    const grads = [['#ff2e88', '#3a0ca3'], ['#00c2ff', '#073b4c'], ['#ff9e00', '#7a1c00'], ['#7Cfc9a', '#053b2a'], ['#b388ff', '#12002e']];
    const [a, b] = grads[variant % grads.length];
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, a); gr.addColorStop(1, b);
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.9)';
    if (variant % 3 === 0) { g.beginPath(); g.arc(w * .7, h * .45, 62, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.arc(w * .7, h * .45, 34, 0, 7); g.fill(); }
    if (variant % 3 === 1) for (let i = 0; i < 5; i++) g.fillRect(40, 34 + i * 34, 120 + ((i * 67 + variant * 31) % 180), 13);
    if (variant % 3 === 2) { g.save(); g.translate(w * .5, h * .5); g.rotate(-.4); g.fillRect(-190, -26, 380, 52); g.restore(); }
    g.font = 'bold 44px monospace'; g.fillStyle = 'rgba(255,255,255,.95)';
    g.fillText(['386.12 ▲', 'NZT-48', '99.4 %', '▲ 2.718', '24H ∞'][variant % 5], 26, h - 24);
    g.fillStyle = 'rgba(255,255,255,.18)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
  });
}
{
  const adMats = [];
  for (let i = 0; i < 14; i++) {
    const side = i % 2 ? 1 : -1;
    // blade signs projecting over the sidewalk — face the approaching camera
    const m = new THREE.Mesh(new THREE.PlaneGeometry(13, 5.2), new THREE.MeshBasicMaterial({ map: adTexture(i), side: THREE.DoubleSide }));
    m.position.set(side * 20.5, 9.5 + (i % 4) * 5, 160 - i * 78 - (i * 13 % 40));
    city.add(m); adMats.push(m);
    const strut = box(4.5, 0.18, 0.18, std(0x14181f), side * 23.5, m.position.y + 2.4, m.position.z); city.add(strut);
    // wet-road glow patch under each sign
    const patch = new THREE.Mesh(new THREE.PlaneGeometry(8, 18), new THREE.MeshBasicMaterial({ color: [0xff2e88, 0x00c2ff, 0xff9e00][i % 3], transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending, depthWrite: false }));
    patch.rotation.x = -Math.PI / 2; patch.position.set(side * 15, 0.06, m.position.z); city.add(patch);
  }
}

// scaffolding portals overhead
function scaffold(zPos) {
  const g = new THREE.Group(); const pole = std(0x3a4152), plank = std(0x4a3b28);
  for (const sx of [-8, 8]) for (const sz of [-2.5, 2.5]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 9, 6), pole); p.position.set(sx, 4.5, sz); g.add(p);
  }
  for (const py of [5.2, 7.4]) g.add(box(17.5, 0.18, 5.6, plank, 0, py, 0));
  const brace = box(0.12, 10.5, 0.12, pole, -7.9, 4.6, 0); brace.rotation.z = 0.5; g.add(brace);
  const brace2 = box(0.12, 10.5, 0.12, pole, 7.9, 4.6, 0); brace2.rotation.z = -0.5; g.add(brace2);
  g.position.z = zPos; city.add(g);
}
scaffold(-180); scaffold(-430); scaffold(-830);

// taxis the camera passes THROUGH (hollow cabin, centred aisle — front is -z)
const emergencyMats = [];
function makeGateTaxi(bodyColor, emergency = false, signColor = 0xffe9a8) {
  const g = new THREE.Group();
  const body = std(bodyColor, { roughness: 0.35, metalness: 0.4 });
  const dark = std(0x0c0f14, { roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fd4ff, transparent: true, opacity: 0.13, roughness: 0.1, side: THREE.DoubleSide, depthWrite: false });
  g.add(box(1.9, 0.5, 4.9, body, 0, 0.52, 0));                       // lower body
  g.add(box(1.7, 0.06, 3.5, dark, 0, 0.8, 0.1));                     // dark cabin floor (camera sees this, not the body colour)
  g.add(box(1.94, 0.1, 3.5, body, 0, 1.94, 0.1));                    // roof
  for (const px of [-0.9, 0.9]) for (const pz of [-1.75, 1.75]) g.add(box(0.14, 1.15, 0.14, body, px, 1.35, pz)); // pillars
  g.add(box(1.9, 0.16, 0.1, body, 0, 1.82, 1.78)); g.add(box(1.9, 0.16, 0.1, body, 0, 1.82, -1.78));
  for (const s of [-1, 1]) { // split benches leave the centre aisle clear for the camera
    g.add(box(0.78, 0.45, 0.6, dark, s * 0.48, 0.95, 0.75));         // rear bench
    g.add(box(0.5, 0.38, 0.16, dark, s * 0.48, 1.32, 1.02));         // rear headrests
    g.add(box(0.78, 0.55, 0.14, dark, s * 0.48, 1.18, -0.55));       // front seat backs
    g.add(box(0.5, 0.3, 0.14, dark, s * 0.48, 1.55, -0.45));         // front headrests
  }
  const rearWin = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.8), glass); rearWin.position.set(0, 1.38, 1.82); g.add(rearWin);
  const frontWin = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.8), glass); frontWin.position.set(0, 1.38, -1.82); g.add(frontWin);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry(3.3, 0.72), glass); sw.rotation.y = Math.PI / 2; sw.position.set(s * 0.94, 1.4, 0); g.add(sw);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.22, 12), dark);
    wheel.rotation.z = Math.PI / 2; wheel.position.set(s * 0.92, 0.34, -1.65); g.add(wheel);
    const wheel2 = wheel.clone(); wheel2.position.z = 1.65; g.add(wheel2);
  }
  // driver silhouette (offset right — never in the camera's path)
  const drv = new THREE.Mesh(new THREE.CapsuleGeometry(0.26, 0.55, 3, 8), std(0x05070a));
  drv.position.set(0.48, 1.25, -0.85); g.add(drv);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), std(0x11141c)); head.position.set(0.48, 1.78, -0.85); g.add(head);
  // meter glow on the dash
  const meter = box(0.28, 0.1, 0.05, basic(0x7dffce), 0.55, 0.98, -1.7); g.add(meter);
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), basic(0xfff2c8)); hl.position.set(s * 0.62, 0.72, -2.47); g.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), basic(0xff2038)); tl.position.set(s * 0.62, 0.72, 2.47); g.add(tl);
  }
  if (emergency) {
    for (const [lx, col] of [[-0.45, 0x2288ff], [0.45, 0xff2233]]) {
      const lm = basic(col); emergencyMats.push({ m: lm, col, phase: lx < 0 ? 0 : Math.PI });
      g.add(box(0.34, 0.16, 0.5, lm, lx, 2.08, 0.1));
    }
  } else {
    g.add(box(0.62, 0.3, 0.9, basic(signColor), 0, 2.14, 0.1));     // roof sign
  }
  return g;
}
for (const [gz, col, em] of [[-605, 0xf7b500, false], [-685, 0xe8b13c, false], [-765, 0x27324a, true]]) {
  const taxi = makeGateTaxi(col, em); taxi.position.set(0, 0, gz); city.add(taxi);
}

// ordinary traffic in side lanes (simple solid cars)
const sideCars = [];
function makeCar(color) {
  const g = new THREE.Group(); const body = std(color, { roughness: 0.35, metalness: 0.4 });
  g.add(box(1.85, 0.55, 4.4, body, 0, 0.55, 0));
  g.add(box(1.65, 0.5, 2.2, std(0x101722, { roughness: 0.2 }), 0, 1.05, 0.2));
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 5), basic(0xfff2c8)); hl.position.set(s * 0.6, 0.62, -2.22); g.add(hl);
    const tl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 5), basic(0xff2038)); tl.position.set(s * 0.6, 0.62, 2.22); g.add(tl);
  }
  return g;
}
for (let i = 0; i < 10; i++) {
  const car = makeCar([0xf7b500, 0xb8c0cc, 0x30405c, 0x5c1f24][i % 4]);
  const dir = i % 2 ? -1 : 1;
  car.position.set(dir < 0 ? -9 - (i % 3) * 3 : 9 + (i % 3) * 3, 0, 150 - i * 120);
  if (dir > 0) car.rotation.y = Math.PI;
  city.add(car); sideCars.push({ car, dir, speed: 9 + (i * 37 % 9), z0: car.position.z });
}

// light trails + pedestrian silhouettes (updated deterministically per frame)
const TRAILS = 130;
const trailMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.2, 1), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false }), TRAILS);
const trailData = [];
{
  const c = new THREE.Color();
  for (let i = 0; i < TRAILS; i++) {
    const dir = R() < 0.55 ? -1 : 1;
    trailData.push({ x: dir < 0 ? -3 - R() * 12 : 3 + R() * 12, y: 0.5 + R() * 0.4, z: 220 - R() * 1180, dir, speed: 14 + R() * 22, len: 5 + R() * 12 });
    c.set(dir < 0 ? (R() < 0.7 ? 0xfff3cf : 0xbfe0ff) : 0xff3040); trailMesh.setColorAt(i, c);
  }
}
city.add(trailMesh);
const PEDS = 170;
const pedMesh = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.3, 0.85, 3, 8), std(0x0a0d13, { roughness: 1 }), PEDS);
const pedData = [];
for (let i = 0; i < PEDS; i++) {
  const crosser = R() < 0.3;
  pedData.push({
    x: crosser ? -16 + R() * 32 : (R() < 0.5 ? -1 : 1) * (19.5 + R() * 3),
    z: 200 - R() * 1150, vx: crosser ? (0.7 + R() * 0.8) * (R() < 0.5 ? 1 : -1) : 0,
    vz: crosser ? 0 : (R() < 0.5 ? 1 : -1) * (0.5 + R() * 0.9), ph: R() * 7, s: 0.9 + R() * 0.25,
  });
}
city.add(pedMesh);
const dummy = new THREE.Object3D();
const wrapZ = (z) => { const L = 1200; let v = (z + 980) % L; if (v < 0) v += L; return v - 980; };
function updateTraffic(t) {
  trailData.forEach((tr, i) => {
    dummy.position.set(tr.x, tr.y, wrapZ(tr.z + tr.dir * t * tr.speed));
    dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, tr.len); dummy.updateMatrix(); trailMesh.setMatrixAt(i, dummy.matrix);
  });
  trailMesh.instanceMatrix.needsUpdate = true;
  pedData.forEach((p, i) => {
    const x = p.vx ? -16 + ((p.x + 16 + t * p.vx) % 32 + 32) % 32 : p.x;
    dummy.position.set(x, 0.95 * p.s + Math.abs(Math.sin(t * 5 + p.ph)) * 0.05, wrapZ(p.z + t * p.vz));
    dummy.rotation.set(0, p.vx ? Math.PI / 2 : 0, 0); dummy.scale.set(p.s, p.s, p.s); dummy.updateMatrix(); pedMesh.setMatrixAt(i, dummy.matrix);
  });
  pedMesh.instanceMatrix.needsUpdate = true;
  for (const sc of sideCars) sc.car.position.z = wrapZ(sc.z0 + sc.dir * t * sc.speed);
  for (const e of emergencyMats) { const k = (Math.sin(t * 9 + e.phase) > 0) ? 1 : 0.12; e.m.color.setHex(e.col).multiplyScalar(k); }
}

// ---------------------------------------------------------------- Jumbotron
const screenUni = { uTime: { value: 0 }, uMorph: { value: 0 }, uOpacity: { value: 1 } };
{
  const facade = box(110, 72, 8, std(0x2b364c), 0, 29, -1012); city.add(facade);
  for (const s of [-1, 1]) { // skyline towers either side of the screen building
    const tw = box(26, 95, 20, std(0x141c2c), s * 78, 47, -1030); city.add(tw);
  }
  const frameMat = basic(0x66d9ff);
  for (const [w, h, x, y] of [[68, 1.2, 0, 44.5], [68, 1.2, 0, 5.5], [1.2, 40, -33.5, 25], [1.2, 40, 33.5, 25]]) city.add(box(w, h, 1.2, frameMat, x, y, -1007));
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
        // --- the ad: saturated panels, a ring logo, pseudo text rows, ticker
        vec3 ad = mix(vec3(.85,.12,.45), vec3(.05,.25,.85), p.x*.7 + p.y*.3);
        ad = mix(ad, vec3(1.,.75,.1), step(.62,p.y)*step(p.x,.3));                    // gold block, top-left
        ad = mix(ad, vec3(.05,.85,.9), step(.30,p.y)*step(.86,p.x));                 // cyan panel, right edge
        ad = mix(ad, vec3(.1,.9,.45), step(.18,p.y)*step(p.y,.26)*step(.55,p.x)*step(p.x,.82)); // green band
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
        ad = mix(ad, vec3(1.), step(abs(p.y-.075),.006));
        ad *= 1.15 + .12*sin(uTime*2.4);
        // --- the brain scan it morphs into: dark field, a ridged bright mass, ring artefact
        vec2 c = (p-vec2(.5,.48))*vec2(1.25,1.5);
        float d = length(c);
        float gyr = fbm(p*vec2(9.,13.) + vec2(uTime*.02,0.));
        float mass = smoothstep(.62,.38,d + (gyr-.5)*.55);
        vec3 brainCol = mix(vec3(.008,.02,.05), vec3(.05,.28,.38), mass);
        float edge = smoothstep(.06,.0,abs(d-(0.34+(gyr-.5)*.18)));
        brainCol += vec3(.4,.9,1.)*edge*1.6;
        brainCol += vec3(.2,.7,.9)* smoothstep(.62,.8,gyr)*mass*1.3;
        brainCol += vec3(.7,.95,1.)*pow(max(0.,sin(d*46.-uTime*3.)),8.)*.35;
        float m = smoothstep(.1,.85,uMorph);
        vec3 col = mix(ad, brainCol, m);
        float wipeRing = smoothstep(.05,.0,abs(length(c)-uMorph*.85)) * step(.01,uMorph)*step(uMorph,.99);
        col += vec3(.7,.95,1.)*wipeRing*2.;
        col *= .92+.08*sin(p.y*900.);
        gl_FragColor = vec4(col, uOpacity);
      }`,
  }));
  screen.position.set(0, 25, -1006); city.add(screen);
}

// ---------------------------------------------------------------- brain group
const brain = new THREE.Group(); brain.visible = false; scene.add(brain);
const brainUni = { uTime: { value: 0 }, uMorph: { value: 0 }, uScale: { value: H * 0.9 } };
{
  const NN = 2600;
  const pos = new Float32Array(NN * 3), grid = new Float32Array(NN * 3), seed = new Float32Array(NN);
  const blobMat = new THREE.MeshBasicMaterial({ color: 0x0e4d66, transparent: true, opacity: 0.16, depthWrite: false });
  brain.userData.blobMat = blobMat;
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  for (let i = 0; i < 46; i++) {
    const b = new THREE.Mesh(blobGeo, blobMat);
    const ang = R() * Math.PI * 2, rad = 26 + R() * 75;
    b.position.set(Math.cos(ang) * rad, 22 + Math.sin(ang) * rad * 0.55 + (R() - .5) * 20, -1080 - R() * 430);
    const s = 7 + R() * 20; b.scale.set(s, s * (0.6 + R() * 0.5), s); b.rotation.set(R() * 3, R() * 3, R() * 3);
    brain.add(b);
  }
  // neuron nodes in a tunnel volume along the flight path
  for (let i = 0; i < NN; i++) {
    const ang = R() * Math.PI * 2, rad = 14 + Math.pow(R(), 0.7) * 88; // ring tunnel: keep the axis clear
    pos[i * 3] = Math.cos(ang) * rad + (R() - .5) * 8;
    pos[i * 3 + 1] = 24 + Math.sin(ang) * rad * 0.62 + (R() - .5) * 10;
    pos[i * 3 + 2] = -1075 - R() * 450;
    seed[i] = R();
  }
  // grid targets: points along a Manhattan-like street lattice (the reveal)
  const gridPts = [];
  for (let gx = -240; gx <= 240; gx += 24) for (let gz = -1660; gz <= -1160; gz += 8) {
    const edge = Math.pow(Math.abs(gx / 260), 3) + Math.pow(Math.abs((gz + 1410) / 270), 3);
    if (edge < 1 && R() > 0.12) gridPts.push([gx + (R() - .5) * 5, -34, gz + (R() - .5) * 5]);
  }
  for (let gz = -1660; gz <= -1160; gz += 28) for (let gx = -240; gx <= 240; gx += 7) {
    const edge = Math.pow(Math.abs(gx / 260), 3) + Math.pow(Math.abs((gz + 1410) / 270), 3);
    if (edge < 1 && R() > 0.12) gridPts.push([gx + (R() - .5) * 4, -34, gz + (R() - .5) * 4]);
  }
  for (let i = 0; i < NN; i++) {
    const gp = gridPts[(R() * gridPts.length) | 0];
    grid[i * 3] = gp[0]; grid[i * 3 + 1] = gp[1]; grid[i * 3 + 2] = gp[2];
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aGrid', new THREE.BufferAttribute(grid, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
  const pts = new THREE.Points(geo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: brainUni,
    vertexShader: `attribute vec3 aGrid; attribute float aSeed;
      uniform float uTime, uMorph, uScale; varying float vSeed, vM, vPulse;
      void main(){
        float m = smoothstep(aSeed*.45, aSeed*.45+.55, uMorph);
        vec3 sway = vec3(sin(uTime*.7+aSeed*40.), cos(uTime*.6+aSeed*31.), sin(uTime*.5+aSeed*20.)) * 1.4;
        vec3 p = mix(position + sway*(1.-m), aGrid, m);
        vec4 mv = modelViewMatrix * vec4(p,1.);
        vSeed = aSeed; vM = m; vPulse = .6+.4*sin(uTime*3.+aSeed*80.);
        gl_PointSize = clamp(uScale * (0.015+0.009*vPulse) * (140. / -mv.z), 1.0, 22.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `precision highp float; varying float vSeed, vM, vPulse;
      void main(){
        float d = length(gl_PointCoord-.5); if(d>.5) discard;
        float a = smoothstep(.5,.05,d);
        vec3 col = mix(vec3(.25,.75,1.), vec3(1.,.85,.6), vM) * (0.38+0.5*vPulse);
        gl_FragColor = vec4(col * a, a);
      }`,
  }));
  pts.frustumCulled = false; brain.add(pts);
  // synaptic connections (fade out as the morph takes over)
  const linePos = [];
  let tries = 0;
  while (linePos.length / 9 < 6500 && tries < 60000) {
    tries++;
    const a = (R() * NN) | 0, b = (R() * NN) | 0;
    const dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2];
    if (dx * dx + dy * dy + dz * dz < 55 * 55) linePos.push(pos[a * 3], pos[a * 3 + 1], pos[a * 3 + 2], pos[b * 3], pos[b * 3 + 1], pos[b * 3 + 2]);
  }
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(linePos, 3));
  const lines = new THREE.LineSegments(lineGeo, new THREE.LineBasicMaterial({ color: 0x2e7fb8, transparent: true, opacity: 0.26, blending: THREE.AdditiveBlending, depthWrite: false }));
  lines.frustumCulled = false; brain.add(lines); brain.userData.lines = lines;
  // pulses travelling along connections
  const NP = 700, pPos = new Float32Array(NP * 3), pEnd = new Float32Array(NP * 3), pSeed = new Float32Array(NP);
  for (let i = 0; i < NP; i++) {
    const si = (R() * (linePos.length / 6)) | 0;
    pPos.set(linePos.slice(si * 6, si * 6 + 3), i * 3); pEnd.set(linePos.slice(si * 6 + 3, si * 6 + 6), i * 3); pSeed[i] = R();
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('aEnd', new THREE.BufferAttribute(pEnd, 3));
  pGeo.setAttribute('aSeed', new THREE.BufferAttribute(pSeed, 1));
  const pulses = new THREE.Points(pGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: brainUni,
    vertexShader: `attribute vec3 aEnd; attribute float aSeed; uniform float uTime, uMorph, uScale; varying float vA;
      void main(){
        float f = fract(uTime*(0.25+aSeed*0.5)+aSeed*7.);
        vec3 p = mix(position, aEnd, f);
        vec4 mv = modelViewMatrix * vec4(p,1.);
        vA = (1.-uMorph)*(1.-abs(f-.5)*2.);
        gl_PointSize = clamp(uScale*0.028*(120./-mv.z), 1.0, 20.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `precision highp float; varying float vA;
      void main(){ float d=length(gl_PointCoord-.5); if(d>.5) discard; float a=smoothstep(.5,.02,d)*vA;
        gl_FragColor = vec4(vec3(.55,.9,1.)*a*1.6, a); }`,
  }));
  pulses.frustumCulled = false; brain.add(pulses);

  // aerial street-grid plane the neurons resolve into
  const aerialTex = canvasTex(1024, 1024, (g, w, h) => {
    const R2 = rng(77);
    g.clearRect(0, 0, w, h);
    // irregular island silhouette (alpha-clipped) so the map has no hard rectangle edge
    const isl = new Path2D();
    isl.moveTo(w * .44, h * .015); isl.lineTo(w * .60, h * .04); isl.lineTo(w * .78, h * .20);
    isl.lineTo(w * .72, h * .46); isl.lineTo(w * .84, h * .72); isl.lineTo(w * .68, h * .96);
    isl.lineTo(w * .46, h * .99); isl.lineTo(w * .22, h * .80); isl.lineTo(w * .14, h * .5);
    isl.lineTo(w * .22, h * .20); isl.closePath();
    g.save(); g.clip(isl);
    g.fillStyle = '#04070f'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${120 + R2() * 120 | 0},${170 + R2() * 60 | 0},255,${0.25 + R2() * 0.5})`; g.fillRect(R2() * w, R2() * h, 2.5, 2.5); }
    g.strokeStyle = 'rgba(150,210,255,.8)'; g.lineWidth = 3;
    for (let x = w * .14; x < w * .86; x += 42) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (R2() - .5) * 20, h); g.stroke(); }
    for (let y = 24; y < h; y += 34) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + (R2() - .5) * 14); g.stroke(); }
    g.strokeStyle = 'rgba(255,190,90,.75)'; g.lineWidth = 5;
    g.beginPath(); g.moveTo(w * .1, h * .72); g.lineTo(w * .88, h * .6); g.stroke();
    g.beginPath(); g.moveTo(w * .46, 0); g.lineTo(w * .54, h); g.stroke();
    g.restore();
    // feather the island edge into the void
    g.globalCompositeOperation = 'destination-out';
    const fade = g.createRadialGradient(w / 2, h / 2, h * .3, w / 2, h / 2, h * .58);
    fade.addColorStop(0, 'rgba(0,0,0,0)'); fade.addColorStop(1, 'rgba(0,0,0,1)');
    g.fillStyle = fade; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  });
  const aerialMat = new THREE.MeshBasicMaterial({ map: aerialTex, transparent: true, opacity: 0, depthWrite: false });
  const aerial = new THREE.Mesh(new THREE.PlaneGeometry(640, 640), aerialMat);
  aerial.rotation.x = -Math.PI / 2; aerial.position.set(0, -38, -1410); brain.add(aerial);
  const voidGround = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshBasicMaterial({ color: 0x02040a }));
  voidGround.rotation.x = -Math.PI / 2; voidGround.position.set(0, -46, -1410); brain.add(voidGround);
  brain.userData.aerialMat = aerialMat;
  // hero rooftop the final dive settles over (centred on the camera axis):
  // dark slab with a glowing perimeter trim, rising out of the grid at the reveal
  const roof = box(95, 7, 115, std(0x232c3e, { roughness: 0.7 }), 0, -13, -1442); brain.add(roof);
  const roofMeshes = [roof];
  const trimMat = basic(0xffc06a, { transparent: true, opacity: 0 });
  brain.userData.trimMat = trimMat;
  for (const [w, d, x, z] of [[96, 2.6, 0, -1442 - 56.5], [96, 2.6, 0, -1442 + 56.5], [2.6, 116, -46.5, -1442], [2.6, 116, 46.5, -1442]]) {
    const trim = box(w, 0.55, d, trimMat, x, -9.3, z); brain.add(trim); roofMeshes.push(trim);
  }
  for (const m of roofMeshes) m.userData.baseY = m.position.y;
  brain.userData.roofMeshes = roofMeshes;
}

// ---------------------------------------------------------------- per-frame
const fogCity = new THREE.Color(0x16233d), fogBrain = new THREE.Color(0x03081c), fogSky = new THREE.Color(0x27334e);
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
  const brainF = smooth(18.8, 20.5, t);
  skyUni.uBrain.value = brainF * (1 - 0.75 * smooth(28.3, 29.6, t));

  city.visible = t < 19.05;
  brain.visible = t >= 18.55 && t < 29.95;
  if (city.visible) updateTraffic(t);
  screenUni.uTime.value = t;
  screenUni.uMorph.value = smooth(17.8, 19.2, t);
  screenUni.uOpacity.value = 1 - smooth(18.35, 18.85, t) * 0.96;

  const morph = smooth(24.2, 26.8, t);
  brainUni.uTime.value = t; brainUni.uMorph.value = morph;
  if (brain.visible) {
    brain.userData.lines.material.opacity = 0.26 * (1 - morph);
    brain.userData.blobMat.opacity = 0.16 * (1 - smooth(23.5, 26, t));
    brain.userData.aerialMat.opacity = smooth(24.5, 26.5, t) * 0.95;
    const roofRise = smooth(25.2, 27.2, t);
    brain.userData.trimMat.opacity = roofRise;
    for (const rm of brain.userData.roofMeshes) { rm.visible = t > 24.6; rm.position.y = rm.userData.baseY - (1 - roofRise) * 20; }
  }
  // fog mood: dusk avenue -> brain void -> dusk sky finale
  const fogC = fogCity.clone().lerp(fogBrain, brainF).lerp(fogSky, smooth(28.3, 29.6, t) * 0.8);
  scene.fog.color.copy(fogC);
  scene.fog.density = lerp(0.0011, 0.0026, brainF) * (1 - 0.65 * smooth(25, 27.5, t)) + 0.0004 * smooth(28, 30, t);

  const u = post.uniforms;
  u.uBloom.value = 0.10 + 0.16 * brainF;
  u.uFade.value = smooth(29.55, 30, t) * (t > 29.55 ? 1 : 0); // gentle end fade (frame clamp keeps t<30)
  u.uFlash.value = 0; u.uWet.value = 0; u.uRed.value = 0;
  u.uSat.value = 1.12;
  u.uExpo.value = 1.05;
  u.uCA.value = 0.004 + 0.006 * smooth(17.5, 19, t) * (1 - smooth(20, 22, t));
  u.uSeed.value = (f % 997) + 1; u.uTime.value = t;

  renderer.setRenderTarget(rtAcc);
  renderer.render(scene, camera);
  post.render(renderer, rtAcc, { smear: 0, smearC: new THREE.Vector2(0.5, 0.5) });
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
window.film = { N, W, H, FPS, showFrame, send, renderer, camera, scene, brain, city };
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
