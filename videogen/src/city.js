// 0 – 47.4 s : procedural night city. Top-down canyon dive, swoop to street level, ride through
// traffic, sidewalks, scaffolding tunnel, dark street, a Times-Square-like plaza, push into a billboard.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, clamp, lerp, smooth, spline, keys, gauss, canvasTex, ASPECT, W, H } from './util.js';

const DEG = Math.PI / 180;
const FOV = 40;

// ------------------------------------------------------------------ camera path
const SW = {
  t: [0, 2, 3.5, 4.3, 4.7, 5.0, 5.4, 6.3, 7.3, 8.3, 9.4],
  y: [430, 285, 125, 38, 13, 6.0, 4.3, 3.5, 2.8, 2.0, 1.42],
  z: [0, -3, -8, -14, -20, -27, -33, -42, -51, -60, -70],
  pitch: [-66, -71, -78, -84, -87, -74, -58, -40, -22, -8, -2],
  roll: [0, 0, 0, 0, -8, -45, -85, -70, -40, -13, 0],
};
const kz = (arr) => SW.t.map((t, i) => [t, arr[i]]);
const KY = kz(SW.y.map(Math.log)), KZ = kz(SW.z), KP = kz(SW.pitch), KR = kz(SW.roll);

const BURSTS = [[15.2, 32], [18.2, 18], [21.2, 32], [24.2, 28], [27.3, 42], [30.3, 24], [33.55, 24], [36.6, 30], [39.65, 55], [42.62, 24]];
function vel(t) {
  let v = lerp(9, 11, smooth(9.4, 10.8, t));
  v = lerp(v, 4.6, smooth(27.1, 27.7, t));
  v = lerp(v, 5.2, smooth(39.4, 39.9, t));
  for (const [tc, d] of BURSTS) v += d * gauss(t - tc, 0.075);
  return v;
}
const ZT0 = 9.4, ZDT = 1 / 1000, ZN = Math.ceil((48 - ZT0) / ZDT) + 2;
const ZTAB = new Float32Array(ZN);
{ let z = -70; for (let i = 0; i < ZN; i++) { ZTAB[i] = z; z -= vel(ZT0 + i * ZDT) * ZDT; } }
export function zAt(t) {
  if (t <= ZT0) return spline(KZ, t);
  const f = (t - ZT0) / ZDT, i = Math.min(ZN - 2, Math.floor(f));
  return lerp(ZTAB[i], ZTAB[i + 1], f - i);
}
const KX = [[9.4, 0], [19.8, -0.55], [20.3, -0.55], [20.85, -1.1], [21.1, -1.1], [21.5, -0.15], [22.2, -0.5], [22.6, -0.5], [23.1, -0.25], [23.8, 0], [24.2, 0], [24.6, -0.15], [25.2, -0.3], [27.15, 0], [27.5, 12.8], [39.55, 12.8], [39.85, 4.0]];
const KYF = [[9.4, 1.42], [19.8, 1.32], [20.3, 1.34], [20.85, 1.29], [21.1, 1.27], [21.5, 1.33], [22.2, 1.3], [22.6, 1.27], [23.1, 1.32], [23.8, 1.33], [24.2, 1.29], [24.6, 1.28], [25.2, 1.28], [27.15, 1.42], [27.5, 1.62], [39.55, 1.62], [39.85, 1.7]];

const TB0 = 45.3, TB1 = 47.36;
const BILL_W = 20, BILL_H = BILL_W / ASPECT;
const BILL = new THREE.Vector3(0, 22, zAt(TB0) - 75);
const BILL_END = BILL_H / (2 * Math.tan(FOV / 2 * DEG)) * 0.97;

// zones (world z)
const Z_ROAD_END = zAt(27.3);
const Z_SIDE = zAt(27.45);
const Z_SCAF0 = zAt(30.32), Z_SCAF1 = zAt(33.52);
const Z_DARK0 = zAt(36.6), Z_DARK1 = zAt(39.62);
const Z_TS0 = zAt(39.62);
const Z_END = BILL.z - 60;

const _e = new THREE.Euler(0, 0, 0, 'YXZ');
function forwardPose(t, pos, quat) {
  let yaw = 0, pitch, roll;
  if (t <= ZT0) {
    pos.set(0, Math.exp(spline(KY, t)), spline(KZ, t));
    pitch = spline(KP, t) * DEG; roll = spline(KR, t) * DEG;
  } else {
    pos.set(keys(KX, t), keys(KYF, t), zAt(t));
    yaw = 0.02 * Math.sin(t * 0.7) + 0.012 * Math.sin(t * 1.9) - 0.07 * smooth(27.2, 27.6, t) * (1 - smooth(39.5, 39.8, t));
    pitch = (-2 + 0.5 * Math.sin(t * 0.8)) * DEG + 0.04 * smooth(39.7, 41, t);
    roll = 0.6 * DEG * Math.sin(t * 0.9);
  }
  _e.set(pitch, yaw, roll, 'YXZ');
  quat.setFromEuler(_e);
}
const _p0 = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _q1 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const BILL_POS_END = new THREE.Vector3(BILL.x, BILL.y, BILL.z + BILL_END);
export function camPose(t, pos, quat) {
  forwardPose(t, pos, quat);
  if (t > TB0) {
    const u = clamp((t - TB0) / (TB1 - TB0));
    pos.lerp(BILL_POS_END, Math.pow(u, 1.45));
    _m.lookAt(pos, BILL, new THREE.Vector3(0, 1, 0));
    _q1.setFromRotationMatrix(_m);
    quat.slerp(_q1, smooth(0, 0.6, u));
  }
}

// ------------------------------------------------------------------ textures
const WIN_COLS = 16, WIN_ROWS = 32, WIN_W = 2.4, WIN_H = 3.4;
function facadeTextures(style, seed) {
  const R = rng(seed);
  const S = {
    glass: { wall: [24, 32, 42], frame: [12, 16, 22], ww: 0.9, wh: 0.82, lit: 0.2, pal: [[200, 225, 255], [255, 240, 210], [170, 210, 255], [255, 220, 160]] },
    brick: { wall: [70, 40, 30], frame: [40, 26, 20], ww: 0.46, wh: 0.58, lit: 0.22, pal: [[255, 190, 110], [255, 210, 150], [255, 170, 90], [240, 230, 200]] },
    stone: { wall: [88, 82, 72], frame: [50, 46, 40], ww: 0.5, wh: 0.6, lit: 0.2, pal: [[255, 200, 130], [255, 225, 170], [220, 235, 255], [255, 180, 100]] },
    dark: { wall: [20, 21, 25], frame: [10, 10, 12], ww: 0.7, wh: 0.7, lit: 0.08, pal: [[255, 220, 170], [200, 230, 255], [140, 255, 190]] },
    ts: { wall: [22, 22, 28], frame: [10, 10, 14], ww: 0.8, wh: 0.7, lit: 0.3, pal: [[255, 255, 255], [200, 230, 255], [255, 220, 170]] },
  }[style];
  const cw = 1024 / WIN_COLS, ch = 1024 / WIN_ROWS;
  const lit = [];
  for (let r = 0; r < WIN_ROWS; r++) for (let c = 0; c < WIN_COLS; c++) {
    const cluster = Math.sin(c * 0.7 + R() * 0.5) * 0.1 + Math.sin(r * 0.9) * 0.08;
    lit.push(R() < S.lit + cluster ? S.pal[(R() * S.pal.length) | 0] : null);
  }
  const rgb = (a, k = 1) => `rgb(${a[0] * k | 0},${a[1] * k | 0},${a[2] * k | 0})`;
  const map = canvasTex(1024, 1024, (g) => {
    g.fillStyle = rgb(S.wall); g.fillRect(0, 0, 1024, 1024);
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${R() * 0.05})`; g.fillRect(R() * 1024, R() * 1024, 4 + R() * 30, 2 + R() * 6); }
    for (let r = 0; r < WIN_ROWS; r++) for (let c = 0; c < WIN_COLS; c++) {
      const x = c * cw + cw * (1 - S.ww) / 2, y = r * ch + ch * (1 - S.wh) / 2, w = cw * S.ww, h = ch * S.wh;
      g.fillStyle = rgb(S.frame); g.fillRect(x - 2, y - 2, w + 4, h + 4);
      const L = lit[r * WIN_COLS + c];
      g.fillStyle = L ? rgb(L, 0.55) : `rgb(${8 + R() * 10 | 0},${10 + R() * 12 | 0},${16 + R() * 14 | 0})`;
      g.fillRect(x, y, w, h);
    }
  }, { repeat: true });
  const emi = canvasTex(1024, 1024, (g) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024);
    for (let r = 0; r < WIN_ROWS; r++) for (let c = 0; c < WIN_COLS; c++) {
      const L = lit[r * WIN_COLS + c]; if (!L) continue;
      const x = c * cw + cw * (1 - S.ww) / 2, y = r * ch + ch * (1 - S.wh) / 2, w = cw * S.ww, h = ch * S.wh;
      const k = 0.45 + R() * 0.6;
      const gr = g.createLinearGradient(x, y, x, y + h);
      gr.addColorStop(0, rgb(L, k * 0.7)); gr.addColorStop(1, rgb(L, k));
      g.fillStyle = gr; g.fillRect(x, y, w, h);
      if (R() < 0.35) { g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(x, y, w, h * (0.2 + R() * 0.6)); }   // blinds
      if (R() < 0.2) { g.fillStyle = 'rgba(0,0,0,0.6)'; g.fillRect(x + w * R(), y, w * 0.15, h); }       // silhouette
    }
  }, { repeat: true });
  return { map, emi };
}

const SHOP_WORDS = ['DELI', 'PHARMACY', 'PIZZA', 'NAILS', 'BEAUTY SUPPLY', 'CELL PHONES', '99¢ STORE', 'LIQUORS', 'GROCERY', 'SHOES',
  'BARBER', 'DINER', 'LAUNDROMAT', 'FASHION', 'JEWELRY', 'HAIR BRAIDING', 'ELECTRONICS', 'BAGELS', 'CHECK CASHING', 'FURNITURE', 'BAKERY', 'OPTICAL'];
function shopAtlas(seed) {
  const R = rng(seed);
  return canvasTex(2048, 1024, (g) => {
    for (let cy = 0; cy < 4; cy++) for (let cx = 0; cx < 4; cx++) {
      const x0 = cx * 512, y0 = cy * 256;
      const dark = cy === 3;
      g.save(); g.beginPath(); g.rect(x0, y0, 512, 256); g.clip();
      // interior
      const warm = R() < 0.5;
      const top = dark ? '#1a1a1c' : (warm ? '#fff1cf' : '#e8fbff');
      const bot = dark ? '#0c0c0e' : (warm ? '#f2b465' : '#9fd8e0');
      const gr = g.createLinearGradient(0, y0 + 60, 0, y0 + 256);
      gr.addColorStop(0, top); gr.addColorStop(1, bot);
      g.fillStyle = gr; g.fillRect(x0, y0, 512, 256);
      if (!dark) {
        // shelves with goods
        for (let s = 0; s < 4; s++) {
          const sy = y0 + 90 + s * 40;
          g.fillStyle = 'rgba(60,50,40,0.6)'; g.fillRect(x0, sy + 30, 512, 4);
          for (let k = 0; k < 40; k++) {
            g.fillStyle = `hsl(${R() * 360},${50 + R() * 40}%,${35 + R() * 40}%)`;
            g.fillRect(x0 + R() * 512, sy + 8 + R() * 10, 6 + R() * 12, 12 + R() * 12);
          }
        }
        // people inside
        for (let k = 0; k < 2; k++) { g.fillStyle = 'rgba(30,25,25,0.75)'; const px = x0 + 60 + R() * 380; g.fillRect(px, y0 + 120, 22, 110); g.beginPath(); g.arc(px + 11, y0 + 110, 12, 0, 7); g.fill(); }
      } else {
        // roll-down shutter
        for (let s = 0; s < 40; s++) { g.fillStyle = s % 2 ? '#2a2b2e' : '#202124'; g.fillRect(x0, y0 + 60 + s * 5, 512, 5); }
        if (R() < 0.6) { g.fillStyle = `hsla(${R() * 360},60%,45%,0.5)`; g.font = 'bold 60px RC'; g.fillText('~', x0 + 100, y0 + 180); }
      }
      // mullions + door
      g.fillStyle = '#111'; for (let m = 0; m <= 4; m++) g.fillRect(x0 + m * 128 - 4, y0 + 56, 8, 200);
      g.fillRect(x0, y0 + 56, 512, 8);
      // sign band
      const hue = R() * 360;
      g.fillStyle = dark ? `hsl(${hue},25%,14%)` : `hsl(${hue},${60 + R() * 35}%,${30 + R() * 25}%)`;
      g.fillRect(x0, y0, 512, 56);
      g.fillStyle = dark ? '#777' : (R() < 0.5 ? '#fff' : '#ffe14a');
      g.font = 'bold 40px RC'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(SHOP_WORDS[(R() * SHOP_WORDS.length) | 0], x0 + 256, y0 + 30);
      g.restore();
    }
  });
}
const BB_WORDS = ['SALE', 'NEW', 'LIVE', 'TONIGHT', 'SHOW', 'MUSIC', '24/7', 'OPEN', 'PLAY', 'FILM', 'WOW', 'BIG', 'NOW', 'STAR', 'CITY', 'GO'];
function billboardAtlas(seed) {
  const R = rng(seed);
  return canvasTex(2048, 2048, (g) => {
    for (let i = 0; i < 16; i++) {
      const x0 = (i % 4) * 512, y0 = (i / 4 | 0) * 512;
      g.save(); g.beginPath(); g.rect(x0, y0, 512, 512); g.clip();
      const h = R() * 360;
      const gr = g.createLinearGradient(x0, y0, x0 + 512, y0 + 512);
      gr.addColorStop(0, `hsl(${h},90%,${45 + R() * 20}%)`); gr.addColorStop(1, `hsl(${(h + 40 + R() * 80) % 360},90%,${25 + R() * 30}%)`);
      g.fillStyle = gr; g.fillRect(x0, y0, 512, 512);
      for (let k = 0; k < 4; k++) { g.fillStyle = `hsla(${R() * 360},90%,70%,${0.3 + R() * 0.5})`; g.beginPath(); g.arc(x0 + R() * 512, y0 + R() * 512, 30 + R() * 150, 0, 7); g.fill(); }
      g.fillStyle = R() < 0.5 ? '#fff' : '#111'; g.font = `bold ${120 + R() * 80}px RC`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(BB_WORDS[i], x0 + 256, y0 + 256 + (R() - 0.5) * 120);
      g.restore();
    }
  });
}
const SIGN_WORDS = ['HOTEL', 'PARKING', 'THEATRE', 'BAR', 'OPEN', 'GRILL', 'DANCE', 'PAWN'];
function signAtlas(seed) {
  const R = rng(seed);
  return canvasTex(2048, 512, (g) => {
    for (let i = 0; i < 8; i++) {
      const x0 = i * 256;
      g.fillStyle = '#0b0b0d'; g.fillRect(x0, 0, 256, 512);
      const word = SIGN_WORDS[i];
      const col = `hsl(${R() * 360},100%,65%)`;
      g.fillStyle = col; g.shadowColor = col; g.shadowBlur = 20;
      g.font = `bold ${Math.min(90, 470 / word.length)}px RC`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let k = 0; k < word.length; k++) g.fillText(word[k], x0 + 128, 40 + (k + 0.5) * (430 / word.length));
      g.shadowBlur = 0;
    }
  });
}
function roadTex() {
  const R = rng(9);
  const X = (x) => (x + 11) / 22 * 512;
  const puddles = [];
  for (let i = 0; i < 26; i++) puddles.push({ x: R() * 512, y: R() * 1024, rx: 18 + R() * 70, ry: 10 + R() * 38, rot: R() * 3 });
  const tracks = [];
  for (const lc of [-5.8, -2.3, 2.3, 5.8]) for (const off of [-0.75, 0.75]) tracks.push(X(lc + off));
  const drawPuddles = (g, style) => { g.fillStyle = style; for (const q of puddles) { g.beginPath(); g.ellipse(q.x, q.y, q.rx, q.ry, q.rot, 0, 7); g.fill(); } };
  const drawTracks = (g, style) => { g.fillStyle = style; for (const tx of tracks) g.fillRect(tx - 5, 0, 10, 1024); };
  const drawPaint = (g, style) => {
    g.fillStyle = style;
    for (const lx of [0, -4.05, 4.05]) for (let d = 0; d < 1024; d += 256) g.fillRect(X(lx) - 3, d + 40, 6, 110);
    for (const lx of [-7.3, 7.3]) g.fillRect(X(lx) - 3, 0, 6, 1024);
  };
  const map = canvasTex(512, 1024, (g) => {
    g.fillStyle = '#222326'; g.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 9000; i++) { const v = 20 + R() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v + 3},0.5)`; g.fillRect(R() * 512, R() * 1024, 2, 2); }
    drawTracks(g, 'rgba(0,0,0,0.20)');
    drawPuddles(g, 'rgba(9,12,17,0.60)');
    for (let i = 0; i < 14; i++) { // cracks
      g.strokeStyle = `rgba(0,0,0,${0.25 + R() * 0.3})`; g.lineWidth = 1.5; g.beginPath();
      let x = R() * 512, y = R() * 1024; g.moveTo(x, y);
      for (let k = 0; k < 5; k++) { x += (R() - 0.5) * 60; y += R() * 40; g.lineTo(x, y); }
      g.stroke();
    }
    drawPaint(g, 'rgba(188,188,178,0.38)');
  }, { repeat: true });
  const rough = canvasTex(512, 1024, (g) => {
    g.fillStyle = '#767676'; g.fillRect(0, 0, 512, 1024);
    for (let i = 0; i < 5000; i++) { const v = 90 + R() * 70 | 0; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(R() * 512, R() * 1024, 3, 3); }
    drawTracks(g, 'rgba(66,66,66,0.8)');
    drawPuddles(g, '#141414');
    drawPaint(g, 'rgba(150,150,150,0.8)');
  }, { repeat: true });
  return { map, rough };
}
function zebraTex() {
  return canvasTex(512, 64, (g) => {
    g.clearRect(0, 0, 512, 64);
    g.fillStyle = 'rgba(235,235,228,0.85)';
    for (let i = 0; i < 22; i++) g.fillRect(i * 512 / 22 + 4, 0, 512 / 44, 64);
  });
}
function sidewalkTex() {
  const R = rng(4);
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#4a4946'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) { const v = 50 + R() * 40 | 0; g.fillStyle = `rgba(${v},${v},${v - 4},0.4)`; g.fillRect(R() * 256, R() * 256, 2, 2); }
    g.strokeStyle = 'rgba(20,20,20,0.6)'; g.lineWidth = 2;
    for (let i = 0; i <= 256; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); }
  }, { repeat: true });
}
function roofTex() {
  const R = rng(12);
  return canvasTex(256, 256, (g) => {
    g.fillStyle = '#1d1d20'; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 30; i++) { g.fillStyle = `rgba(${60 + R() * 60 | 0},${60 + R() * 60 | 0},${60 + R() * 60 | 0},0.6)`; g.fillRect(R() * 256, R() * 256, 8 + R() * 30, 8 + R() * 30); }
  }, { repeat: true });
}
function glowSprite() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  return new THREE.CanvasTexture(c);
}
// elongated wet-road reflection streak: bright at canvas top (v=1) fading down, noise-broken
function streakTex() {
  const R = rng(123);
  return canvasTex(128, 512, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 512);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)');
    gr.addColorStop(0.3, 'rgba(255,255,255,0.5)');
    gr.addColorStop(0.75, 'rgba(255,255,255,0.16)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 512);
    const side = g.createLinearGradient(0, 0, 128, 0); // feather side edges
    side.addColorStop(0, 'rgba(0,0,0,1)'); side.addColorStop(0.25, 'rgba(0,0,0,0)');
    side.addColorStop(0.75, 'rgba(0,0,0,0)'); side.addColorStop(1, 'rgba(0,0,0,1)');
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = side; g.fillRect(0, 0, 128, 512);
    for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(0,0,0,${0.15 + R() * 0.4})`; g.fillRect(R() * 128, R() * 512, 1 + R() * 3, 8 + R() * 60); }
    g.globalCompositeOperation = 'source-over';
  });
}

// ------------------------------------------------------------------ geometry helpers
class GB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.i = []; }
  quad(a, b, c, d, n, uv) {   // a=bl b=br c=tr d=tl ; uv=[u0,v0,u1,v1]
    const o = this.p.length / 3;
    this.p.push(...a, ...b, ...c, ...d);
    for (let k = 0; k < 4; k++) this.n.push(...n);
    const [u0, v0, u1, v1] = uv;
    this.uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    this.i.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.i);
    g.computeBoundingSphere();
    return g;
  }
}
function wallUV(R, width, h) {
  const ou = Math.floor(R() * WIN_COLS) / WIN_COLS, ov = Math.floor(R() * WIN_ROWS) / WIN_ROWS;
  return [ou, ov, ou + width / WIN_W / WIN_COLS, ov + h / WIN_H / WIN_ROWS];
}
function addBuilding(gb, roof, R, x0, x1, z0, z1, h) {
  // z0 < z1
  gb.quad([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], [1, 0, 0], wallUV(R, z1 - z0, h));
  gb.quad([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], [-1, 0, 0], wallUV(R, z1 - z0, h));
  gb.quad([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], [0, 0, 1], wallUV(R, x1 - x0, h));
  gb.quad([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], [0, 0, -1], wallUV(R, x1 - x0, h));
  roof.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], [0, 1, 0], [x0 / 20, z0 / 20, x1 / 20, z1 / 20]);
}
function colored(g, col) {
  const n = g.attributes.position.count, c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.set(col, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const boxG = (w, h, l, x, y, z, col) => colored(new THREE.BoxGeometry(w, h, l).translate(x, y, z), col);
const wheelG = (r, w, x, y, z) => colored(new THREE.CylinderGeometry(r, r, w, 14).rotateZ(Math.PI / 2).translate(x, y, z), [0.015, 0.015, 0.015]);

const CAR_TYPES = {
  sedan: { L: 4.8, W: 1.85, H: 1.45 }, taxi: { L: 4.9, W: 1.9, H: 1.5 }, police: { L: 4.9, W: 1.9, H: 1.5 },
  van: { L: 5.6, W: 2.0, H: 2.35 }, suv: { L: 5.0, W: 1.95, H: 1.8 },
};
function carGeometry(type) {
  const { L, W: Wd, H: Ht } = CAR_TYPES[type];
  const P = [1, 1, 1], G = [0.025, 0.03, 0.04], D = [0.04, 0.04, 0.04];
  const body = [], lights = [];
  const wx = Wd / 2 - 0.08, wz = L / 2 - 0.85;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) body.push(wheelG(0.34, 0.26, sx * wx, 0.34, sz * wz));
  if (type === 'van') {
    body.push(boxG(Wd, 1.95, L, 0, 1.33, 0, P));
    body.push(boxG(Wd * 0.94, 0.75, 0.05, 0, 1.75, -L / 2 - 0.01, G));          // windshield
    body.push(boxG(Wd + 0.02, 0.6, 1.2, 0, 1.75, -L / 2 + 0.9, G));             // front side windows
    body.push(boxG(Wd * 0.8, 0.55, 0.03, 0, 1.75, L / 2 + 0.01, G));            // rear windows
    body.push(boxG(Wd + 0.04, 0.2, 0.25, 0, 0.42, L / 2, D)); body.push(boxG(Wd + 0.04, 0.2, 0.25, 0, 0.42, -L / 2, D));
    for (const sx of [-1, 1]) lights.push(boxG(0.16, 0.45, 0.04, sx * (Wd / 2 - 0.1), 1.0, L / 2 + 0.02, [2.2, 0.1, 0.05]));
    for (const sx of [-1, 1]) lights.push(boxG(0.3, 0.15, 0.04, sx * (Wd / 2 - 0.25), 0.85, -L / 2 - 0.02, [3, 3, 2.6]));
  } else {
    const cabH = type === 'suv' ? 0.75 : 0.5, low = type === 'suv' ? 0.75 : 0.62;
    body.push(boxG(Wd, low, L, 0, 0.32 + low / 2, 0, P));
    body.push(boxG(Wd * 0.86, cabH, L * (type === 'suv' ? 0.62 : 0.47), 0, 0.32 + low + cabH / 2, type === 'suv' ? 0.3 : 0.2, G));
    body.push(boxG(Wd * 0.8, 0.05, L * (type === 'suv' ? 0.58 : 0.42), 0, 0.32 + low + cabH + 0.02, type === 'suv' ? 0.3 : 0.2, P));
    body.push(boxG(Wd + 0.04, 0.18, 0.22, 0, 0.42, L / 2, D)); body.push(boxG(Wd + 0.04, 0.18, 0.22, 0, 0.42, -L / 2, D));
    for (const sx of [-1, 1]) lights.push(boxG(0.34, 0.14, 0.04, sx * (Wd / 2 - 0.22), 0.32 + low - 0.12, L / 2 + 0.02, [4, 0.12, 0.06]));
    for (const sx of [-1, 1]) lights.push(boxG(0.3, 0.14, 0.04, sx * (Wd / 2 - 0.25), 0.75, -L / 2 - 0.02, [3, 3, 2.6]));
    if (type === 'taxi') lights.push(boxG(0.8, 0.3, 0.3, 0, 0.32 + low + cabH + 0.2, 0.25, [2.6, 2.4, 1.8]));
    if (type === 'police') {
      body.push(boxG(Wd + 0.02, 0.12, L * 0.75, 0, 0.72, 0, [0.04, 0.08, 0.5]));
      lights.push(boxG(0.6, 0.12, 0.25, -0.3, 0.32 + low + cabH + 0.1, 0.2, [0.2, 0.4, 5]));
      lights.push(boxG(0.6, 0.12, 0.25, 0.3, 0.32 + low + cabH + 0.1, 0.2, [5, 0.2, 0.2]));
    }
  }
  return { body: mergeGeometries(body), lights: mergeGeometries(lights) };
}

// ------------------------------------------------------------------ glow points (lights + bokeh)
const GLOW_VERT = /* glsl */`
attribute float size; attribute vec3 color;
uniform float uScale, uFocus, uAperture, uFog;
varying vec3 vC; varying float vA; varying float vDisk;
void main(){
  vec4 mv = modelViewMatrix*vec4(position,1.);
  float d = max(-mv.z, 0.05);
  float s = size*uScale/d;
  float coc = uAperture*abs(1./d - 1./uFocus)*uScale;
  float ps = clamp(max(s, coc), 1.5, 160.);
  vA = clamp((s*s+2.0)/(ps*ps), 0.02, 1.0) * exp(-d*uFog);
  vDisk = smoothstep(1.0, 2.5, coc/max(s,0.5));
  vC = color;
  gl_PointSize = ps;
  gl_Position = projectionMatrix*mv;
}`;
const GLOW_FRAG = /* glsl */`
varying vec3 vC; varying float vA; varying float vDisk;
void main(){
  float r = length(gl_PointCoord-.5)*2.;
  float glow = exp(-r*r*5.0);
  float disk = smoothstep(1.0, 0.82, r)*(0.75+0.25*smoothstep(0.5,0.95,r));
  float a = mix(glow, disk, vDisk);
  if(a < 0.003) discard;
  gl_FragColor = vec4(vC*a*vA, 1.0);
}`;
function glowMaterial() {
  return new THREE.ShaderMaterial({
    vertexShader: GLOW_VERT, fragmentShader: GLOW_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: H / (2 * Math.tan(FOV / 2 * DEG)) }, uFocus: { value: 10 }, uAperture: { value: 0.6 }, uFog: { value: 0.004 } },
  });
}
function makePoints(list, mat) {
  const n = list.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  list.forEach((g, i) => { pos.set(g.p, i * 3); col.set(g.c, i * 3); size[i] = g.s; });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  return pts;
}

// ------------------------------------------------------------------ City
export class City {
  constructor(renderer, sky) {
    this.sky = sky;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x04060b);
    scene.fog = new THREE.FogExp2(0x070a12, 0.004);
    this.cam = new THREE.PerspectiveCamera(FOV, ASPECT, 0.1, 4000);
    scene.add(this.cam);
    this.hemi = new THREE.HemisphereLight(0x40506e, 0x1a120a, 0.3);
    scene.add(this.hemi);
    // environment for car paint / glass reflections
    const envTex = canvasTex(512, 256, (g) => {
      const R = rng(77);
      const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#05070d'); gr.addColorStop(0.5, '#1d2230'); gr.addColorStop(1, '#0a0806');
      g.fillStyle = gr; g.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 400; i++) { g.fillStyle = `hsla(${20 + R() * 40},90%,${60 + R() * 30}%,${R()})`; g.fillRect(R() * 512, 70 + R() * 70, 2 + R() * 4, 2 + R() * 6); }
      g.fillStyle = 'rgba(255,200,140,0.5)'; g.fillRect(0, 120, 512, 6);
    });
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromEquirectangular(envTex).texture;

    this.build();
    this.billRT = new THREE.WebGLRenderTarget(1204, 496, { type: THREE.HalfFloatType });
    const bb = new THREE.Mesh(new THREE.PlaneGeometry(BILL_W, BILL_H), new THREE.MeshBasicMaterial({ map: this.billRT.texture, fog: false }));
    bb.position.copy(BILL); bb.position.z += 0.05;
    scene.add(bb);
    this.grade = { exposure: 0.87, tone: 0.72, sat: 1.16, contrast: 1.16, teal: 0.72, grain: 0.06, vig: 0.62, bloom: 0.45, bloomTh: 0.8 };
  }

  build() {
    const R = rng(1234);
    const scene = this.scene;
    // ---------- materials
    const styles = ['glass', 'brick', 'stone', 'dark', 'ts'];
    const facades = styles.map((s, i) => facadeTextures(s, 50 + i));
    const wallMats = this.wallMats = facades.map((f) => new THREE.MeshLambertMaterial({ map: f.map, emissiveMap: f.emi, emissive: 0xffffff, emissiveIntensity: 0.6 }));
    const gbs = styles.map(() => new GB());
    const roofGB = new GB();
    const shopGB = new GB(), signGB = new GB(), bbGB = new GB();
    const glows = [];
    this.lamps = [];

    const zTop = 260, zBot = Z_END;
    const crossZ = [];
    for (let k = Math.ceil(zTop / 80); k * 80 > zBot - 80; k--) crossZ.push(k * 80);
    const inTS = (z) => z < Z_TS0 + 5 && z > BILL.z - 5;
    const inDark = (z) => z < Z_DARK0 && z > Z_DARK1;
    const inSide = (z) => z < Z_SIDE + 40 && z > Z_TS0;
    const opening = (z) => z > -250;

    const pickStyle = (z, front) => {
      if (inTS(z)) return 4;
      if (front && inSide(z)) return R() < 0.7 ? 1 : 2;
      const r = R(); return opening(z) ? (r < 0.45 ? 0 : r < 0.7 ? 3 : r < 0.85 ? 2 : 1) : (r < 0.3 ? 0 : r < 0.55 ? 1 : r < 0.8 ? 2 : 3);
    };
    const frontHeight = (z) => {
      if (inTS(z)) return 40 + R() * 110;
      if (inSide(z)) return 12 + R() * 28;
      if (opening(z)) return 25 + Math.pow(R(), 1.5) * 170;
      return 16 + Math.pow(R(), 1.6) * 90;
    };
    // ---------- blocks
    for (let bi = 0; bi < crossZ.length - 1; bi++) {
      const zA = crossZ[bi] - 9, zB = crossZ[bi + 1] + 9;      // block spans [zB, zA]
      for (const side of [-1, 1]) {
        // main avenue frontage lots
        let z = zA;
        while (z > zB + 3) {
          let w = 7 + R() * 15; if (z - w < zB + 4) w = z - zB;
          const z1 = z, z0 = z - w;
          const zm = (z0 + z1) / 2;
          const depth = 18 + R() * 25;
          const h = frontHeight(zm);
          const st = pickStyle(zm, true);
          const x0 = side > 0 ? 17 : -17 - depth, x1 = side > 0 ? 17 + depth : -17;
          addBuilding(gbs[st], roofGB, R, x0, x1, z0 + 0.15, z1 - 0.15, h);
          // storefronts
          const n = Math.max(1, Math.round(w / 9));
          for (let s = 0; s < n; s++) {
            const sz0 = z0 + s * w / n + 0.3, sz1 = z0 + (s + 1) * w / n - 0.3;
            const dark = inDark(zm) ? R() < 0.75 : (R() < 0.1);
            const cx = (R() * 4) | 0, cy = dark ? 3 : (R() * 3) | 0;
            const uv = [cx / 4, 1 - (cy + 1) / 4, (cx + 1) / 4, 1 - cy / 4];
            const xf = side > 0 ? 16.96 : -16.96, sh = 4.6;
            if (side > 0) shopGB.quad([xf, 0, sz0], [xf, 0, sz1], [xf, sh, sz1], [xf, sh, sz0], [-1, 0, 0], uv);
            else shopGB.quad([xf, 0, sz1], [xf, 0, sz0], [xf, sh, sz0], [xf, sh, sz1], [1, 0, 0], uv);
            if (!dark && !inTS(zm)) glows.push({ p: [side * 15.5, 2.2, (sz0 + sz1) / 2], c: [1.0, 0.85, 0.6].map((v) => v * 0.25), s: 1.8 });
          }
          // blade signs
          if (!opening(zm) && R() < 0.3) {
            const sz = zm, k = (R() * 8) | 0, y0 = 5 + R() * 4;
            const xo = side * 17, xi = side * 15.6;
            const uv = [k / 8, 0, (k + 1) / 8, 1];
            signGB.quad([xi, y0, sz], [xo, y0, sz], [xo, y0 + 6, sz], [xi, y0 + 6, sz], [0, 0, 1], side > 0 ? uv : [uv[2], 0, uv[0], 1]);
            glows.push({ p: [side * 16.3, y0 + 3, sz], c: [1.0, 0.5, 0.4], s: 3.5 });
          }
          z = z0;
        }
        // block interior fill
        const xs = side > 0 ? [62, 119] : [-119, -62];
        for (let zz = zA; zz > zB + 4;) {
          const w = 12 + R() * 22, z0 = Math.max(zB, zz - w);
          const h = opening((z0 + zz) / 2) ? 40 + Math.pow(R(), 1.3) * 230 : 20 + R() * 80;
          addBuilding(gbs[pickStyle(zz, false)], roofGB, R, xs[0] + R() * 4, xs[1] - R() * 4, z0 + 0.5, zz - 0.5, h);
          zz = z0;
        }
        // outer block columns (visible from above in the opening & as distant skyline)
        for (const col of [1, 2]) {
          const xc = side * (130 * col + 65);
          if (zA < -420) continue;
          for (let zz = zA; zz > zB + 4;) {
            const w = 15 + R() * 25, z0 = Math.max(zB, zz - w);
            const h = 40 + Math.pow(R(), 1.3) * 240;
            const hw = 27 + R() * 22;
            addBuilding(gbs[pickStyle(zz, false)], roofGB, R, xc - hw, xc + hw, z0 + 0.5, zz - 0.5, h);
            zz = z0;
          }
        }
      }
    }
    // distant skyline beyond the end / sides for depth
    for (let i = 0; i < 160; i++) {
      const x = (R() - 0.5) * 1600, z = zBot - 100 - R() * 900;
      const w = 20 + R() * 40, h = 60 + Math.pow(R(), 1.5) * 300;
      addBuilding(gbs[(R() * 4) | 0], roofGB, R, x - w / 2, x + w / 2, z - w / 2, z + w / 2, h);
    }
    // end building behind the billboard
    addBuilding(gbs[4], roofGB, R, -45, 45, BILL.z - 40, BILL.z - 0.2, 120);

    // Times Square billboards on facades
    for (let z = Z_TS0 + 10; z > BILL.z + 5;) {
      for (const side of [-1, 1]) {
        const w = 8 + R() * 16, h = 6 + R() * 14, y0 = 5 + R() * 25;
        const k = (R() * 16) | 0, cx = k % 4, cy = k / 4 | 0;
        const uv = [cx / 4, 1 - (cy + 1) / 4, (cx + 1) / 4, 1 - cy / 4];
        const xf = side * 16.8, z0 = z - w, z1 = z;
        if (side > 0) bbGB.quad([xf, y0, z0], [xf, y0, z1], [xf, y0 + h, z1], [xf, y0 + h, z0], [-1, 0, 0], uv);
        else bbGB.quad([xf, y0, z1], [xf, y0, z0], [xf, y0 + h, z0], [xf, y0 + h, z1], [1, 0, 0], uv);
        glows.push({ p: [side * 15.5, y0 + h / 2, z - w / 2], c: [1, 1, 1].map(() => 0.1 + R() * 0.2), s: Math.max(w, h) * 0.6 });
      }
      z -= 9 + R() * 8;
    }
    // billboards around the skyline board on the end building
    for (let i = 0; i < 6; i++) {
      const k = (R() * 16) | 0, cx = k % 4, cy = k / 4 | 0;
      const uv = [cx / 4, 1 - (cy + 1) / 4, (cx + 1) / 4, 1 - cy / 4];
      const x0 = -40 + i * 14, y0 = i % 2 ? 36 : 8;
      if (Math.abs(x0 + 6) < 14 && y0 === 36) continue;
      bbGB.quad([x0, y0, BILL.z], [x0 + 12, y0, BILL.z], [x0 + 12, y0 + 10, BILL.z], [x0, y0 + 10, BILL.z], [0, 0, 1], uv);
    }

    wallMats.forEach((m, i) => { const mesh = new THREE.Mesh(gbs[i].build(), m); scene.add(mesh); });
    scene.add(new THREE.Mesh(roofGB.build(), new THREE.MeshLambertMaterial({ map: roofTex(), color: 0x777777 })));
    scene.add(new THREE.Mesh(shopGB.build(), new THREE.MeshBasicMaterial({ map: shopAtlas(31), color: new THREE.Color(0.6, 0.58, 0.55) })));
    scene.add(new THREE.Mesh(signGB.build(), new THREE.MeshBasicMaterial({ map: signAtlas(8), side: THREE.DoubleSide, color: new THREE.Color(1.25, 1.25, 1.25) })));
    scene.add(new THREE.Mesh(bbGB.build(), new THREE.MeshBasicMaterial({ map: billboardAtlas(17), color: new THREE.Color(0.95, 0.95, 0.95), fog: false })));

    // ---------- ground, road, sidewalks, crosswalks
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.6 }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(0, -0.02, -400); scene.add(ground);
    const { map: rt, rough: rrt } = roadTex(); const roadLen = zTop - zBot;
    rt.repeat.set(1, roadLen / 24); rrt.repeat.set(1, roadLen / 24);
    const road = new THREE.Mesh(new THREE.PlaneGeometry(22, roadLen), new THREE.MeshStandardMaterial({ map: rt, roughnessMap: rrt, roughness: 1.0, bumpMap: rrt, bumpScale: 0.15, metalness: 0.04, envMapIntensity: 0.95 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.0, (zTop + zBot) / 2); scene.add(road);
    const swGB = new GB(), zebGB = new GB();
    for (let bi = 0; bi < crossZ.length - 1; bi++) {
      const zA = crossZ[bi] - 9, zB = crossZ[bi + 1] + 9;
      for (const side of [-1, 1]) {
        const x0 = side > 0 ? 11 : -17, x1 = side > 0 ? 17 : -11;
        swGB.quad([x0, 0.15, zA], [x1, 0.15, zA], [x1, 0.15, zB], [x0, 0.15, zB], [0, 1, 0], [x0 / 3, zB / 3, x1 / 3, zA / 3]);
        const xc = side * 11;
        swGB.quad([xc, 0, side > 0 ? zA : zB], [xc, 0, side > 0 ? zB : zA], [xc, 0.15, side > 0 ? zB : zA], [xc, 0.15, side > 0 ? zA : zB], [-side, 0, 0], [0, 0, 0.1, 0.1]);
      }
      for (const zc of [crossZ[bi] - 6.5, crossZ[bi] + 6.5]) zebGB.quad([-11, 0.01, zc + 1.8], [11, 0.01, zc + 1.8], [11, 0.01, zc - 1.8], [-11, 0.01, zc - 1.8], [0, 1, 0], [0, 0, 1, 1]);
    }
    scene.add(new THREE.Mesh(swGB.build(), new THREE.MeshStandardMaterial({ map: sidewalkTex(), roughness: 0.7 })));
    scene.add(new THREE.Mesh(zebGB.build(), new THREE.MeshStandardMaterial({ map: zebraTex(), transparent: true, roughness: 0.65, color: 0x6e6e6e })));

    // ---------- street lamps & traffic lights
    const poleParts = [], headParts = [];
    for (let z = zTop; z > zBot; z -= 32) {
      for (const side of [-1, 1]) {
        const zz = z + (side > 0 ? 0 : 16);
        if (inTS(zz) && R() < 0.5) continue;
        const dark = inDark(zz);
        if (dark && R() < 0.5) continue;
        poleParts.push(new THREE.BoxGeometry(0.18, 9, 0.18).translate(side * 11.6, 4.5, zz));
        poleParts.push(new THREE.BoxGeometry(2.4, 0.12, 0.12).translate(side * 10.4, 9, zz));
        headParts.push(new THREE.BoxGeometry(0.7, 0.18, 0.38).translate(side * 9.3, 8.9, zz));
        this.lamps.push(new THREE.Vector3(side * 9.3, 8.6, zz));
        glows.push({ p: [side * 9.3, 8.75, zz], c: [1.2, 0.75, 0.4], s: 1.2 });
      }
    }
    for (const zc of crossZ) {
      for (const side of [-1, 1]) {
        const zz = zc + side * 9.5;
        poleParts.push(new THREE.BoxGeometry(0.2, 6, 0.2).translate(side * 11.3, 3, zz));
        poleParts.push(new THREE.BoxGeometry(0.4, 1.2, 0.4).translate(side * 11.3, 5.2, zz));
        const green = R() < 0.6;
        glows.push({ p: [side * 11.3, green ? 4.85 : 5.55, zz + 0.25], c: green ? [0.2, 1.4, 0.7] : [1.6, 0.15, 0.1], s: 0.45 });
      }
    }
    const poleMesh = new THREE.Mesh(mergeGeometries(poleParts), new THREE.MeshLambertMaterial({ color: 0x15161a }));
    scene.add(poleMesh);
    scene.add(new THREE.Mesh(mergeGeometries(headParts), new THREE.MeshBasicMaterial({ color: new THREE.Color(2, 1.4, 0.9) })));

    // ---------- scaffolding tunnel over the right sidewalk
    const scP = [], scL = [];
    for (let z = Z_SCAF0 + 6; z > Z_SCAF1 - 8; z -= 2.6) {
      scP.push(new THREE.BoxGeometry(0.14, 3.8, 0.14).translate(11.4, 1.9, z));
      scP.push(new THREE.BoxGeometry(0.14, 3.8, 0.14).translate(16.7, 1.9, z));
      scP.push(new THREE.BoxGeometry(5.4, 0.12, 0.12).translate(14.05, 3.75, z));
      if (((z / 2.6) | 0) % 3 !== 0) scP.push(new THREE.BoxGeometry(0.05, 2.5, 2.5).translate(11.35, 1.25, z - 1.3));
      if (((z / 2.6) | 0) % 2 === 0) {
        scL.push(new THREE.BoxGeometry(0.18, 0.06, 1.1).translate(14.0, 3.68, z - 1.3));
        glows.push({ p: [14.0, 3.6, z - 1.3], c: [0.9, 1.3, 1.0], s: 0.9 });
      }
    }
    const zs0 = Z_SCAF0 + 6, zs1 = Z_SCAF1 - 8;
    scP.push(new THREE.BoxGeometry(5.6, 0.08, zs0 - zs1).translate(14.05, 3.85, (zs0 + zs1) / 2));
    scene.add(new THREE.Mesh(mergeGeometries(scP), new THREE.MeshLambertMaterial({ color: 0x0f3a22 })));
    scene.add(new THREE.Mesh(mergeGeometries(scL), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 3, 2.4) })));

    // ---------- distant city lights & window bokeh (adds depth to the street)
    for (let i = 0; i < 1100; i++) {
      const side = R() < 0.5 ? -1 : 1;
      const z = zTop - R() * (zTop - zBot);
      const x = side * (17 + R() * 2), y = 6 + R() * 60;
      const c = R() < 0.5 ? [1.0, 0.75, 0.45] : (R() < 0.5 ? [0.7, 0.85, 1.0] : [1.0, 0.95, 0.85]);
      glows.push({ p: [x, y, z], c: c.map((v) => v * (0.05 + R() * 0.12)), s: 0.8 });
    }
    for (let i = 0; i < 500; i++) {   // far-street lights (cars/lamps far ahead)
      const z = zBot - 50 - R() * 500, x = (R() - 0.5) * 24;
      glows.push({ p: [x, 0.5 + R() * 8, z], c: R() < 0.5 ? [0.5, 0.06, 0.03] : [0.4, 0.3, 0.2], s: 0.6 });
    }
    // Times Square sparkle
    for (let i = 0; i < 260; i++) {
      const side = R() < 0.5 ? -1 : 1;
      const z = Z_TS0 - R() * (Z_TS0 - BILL.z);
      glows.push({ p: [side * (16.5 - R() * 1.5), 4 + R() * 40, z], c: [R() * 0.4 + 0.1, R() * 0.4 + 0.1, R() * 0.4 + 0.1], s: 0.6 + R() * 0.6 });
    }
    this.glowMat = glowMaterial();
    this.staticGlow = makePoints(glows, this.glowMat);
    scene.add(this.staticGlow);
    { // wet-road reflection streaks under lamps: elongated +z toward approaching traffic
      const sg = new THREE.PlaneGeometry(1.5, 11); sg.rotateX(-Math.PI / 2);
      const sm = new THREE.MeshBasicMaterial({ map: streakTex(), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false });
      const inst = new THREE.InstancedMesh(sg, sm, this.lamps.length);
      const dummy = new THREE.Object3D(); const warm = new THREE.Color();
      this.lamps.forEach((L, i) => {
        dummy.position.set(L.x, 0.03, L.z + 5.5);
        dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1, 0.75 + R() * 0.6); dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
        const k = 0.35 + R() * 0.4; inst.setColorAt(i, warm.setRGB(0.62 * k, 0.4 * k, 0.17 * k));
      });
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      inst.renderOrder = 2; inst.frustumCulled = false; scene.add(inst);
    }

    // street lamp point lights (pool follows the camera)
    this.plights = [];
    for (let i = 0; i < 10; i++) {
      const L = new THREE.PointLight(0xffb36b, 22, 32, 2);
      scene.add(L); this.plights.push(L);
    }

    this.buildCars(R);
    this.buildHeroDetails(R);
    this.buildInterior();
    this.buildPeople(R);
    this.buildTitle();
  }

  buildCars(R) {
    const types = Object.keys(CAR_TYPES);
    this.carMeshes = {};
    const paintRough = canvasTex(256, 256, (g) => { const RR = rng(41); g.fillStyle = '#8c8c8c'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 2600; i++) { const v = 115 + RR() * 55 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(RR() * 256, RR() * 256, 3 + RR() * 14, 2 + RR() * 5); } }, { repeat: true });
    const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughnessMap: paintRough, roughness: 0.62, metalness: 0.55, envMapIntensity: 1.05 });
    const lightMat = new THREE.MeshBasicMaterial({ vertexColors: true });
    const cars = [];
    const add = (type, x, z0, v, color, extra = {}) => { const c = { type, x, z0, v, color: new THREE.Color(...color), ...extra }; cars.push(c); return c; };
    const yellow = [0.95, 0.55, 0.02];
    const paint = [[0.02, 0.02, 0.02], [0.07, 0.07, 0.08], [0.4, 0.4, 0.42], [0.75, 0.75, 0.74], [0.02, 0.035, 0.1], [0.22, 0.02, 0.02], [0.05, 0.05, 0.05]];
    // hero cars: [type, lane, t1, rel1, t2, rel2, color]
    const heroes = [
      ['van', -2.3, 10.6, -9, 15.0, 1.5, [0.8, 0.8, 0.78]],
      ['taxi', 2.3, 15.3, -9, 18.1, -6.5, yellow],
      ['taxi', 2.3, 18.3, -13, 21.1, -9, yellow],
      ['van', -1.1, 20.3, -6.0, 21.0, -1.5, [0.78, 0.78, 0.76]],
      ['police', -0.5, 21.4, -7.5, 23.2, 3.5, [0.85, 0.85, 0.85]],
      ['taxi', 0.0, 23.4, -9, 24.6, 25, yellow],
      ['taxi', -0.3, 24.5, -7.0, 27.1, -5.5, yellow],
    ];
    const heroCars = [];
    for (const [type, x, t1, r1, t2, r2, col] of heroes) {
      const Z1 = zAt(t1) + r1, Z2 = zAt(t2) + r2;
      const v = -(Z2 - Z1) / (t2 - t1);
      const z0 = Z1 + v * t1;
      const car = add(type, x, z0, v, col); car.hero = true; car.heroT2 = t2;
      car.pass = (t1 === 20.3 || t1 === 21.4 || t1 === 23.4); // pass-through heroes: van, police, sedan
      heroCars.push({ x, z0, v, t1, t2, type, car });
    }
    // the taxi we skim over during the swoop + its neighbours stopped at a light
    add('taxi', 2.3, -31, 0, yellow); add('taxi', -2.3, -36, 0, yellow); add('sedan', 5.8, -29, 0, paint[0]); add('taxi', -5.8, -41, 0, yellow);
    const conflict = (x, z0, v) => heroCars.some((h) => {
      if (Math.abs(h.x - x) > 0.5) return false;
      for (let t = h.t1 - 3; t < h.t2 + 3; t += 0.25) if (Math.abs((z0 - v * t) - (h.z0 - h.v * t)) < 9) return true;
      return false;
    });
    for (const x of [-5.8, -2.3, 2.3, 5.8]) {
      for (let z = 250; z > -1300; z -= 9 + R() * 22) {
        const v = 5.5 + R() * 3.5;
        if (conflict(x, z, v)) continue;
        if (z0near(z, v)) continue;
        const r = R();
        const type = r < 0.42 ? 'taxi' : r < 0.72 ? 'sedan' : r < 0.86 ? 'suv' : r < 0.95 ? 'van' : 'police';
        add(type, x, z, v, type === 'taxi' ? yellow : type === 'police' ? [0.85, 0.85, 0.85] : type === 'van' ? [0.8, 0.8, 0.78] : paint[(R() * paint.length) | 0]);
      }
    }
    function z0near(z, v) {   // keep the swoop landing area clear of moving cars at t≈4..9
      for (let t = 4; t <= 9.5; t += 0.5) { const zz = z - v * t; if (zz > -50 && zz < -20) return true; }
      return false;
    }
    for (const x of [-8.6, 8.6]) {
      for (let z = 250; z > BILL.z; z -= 5.5 + R() * 6) {
        if (R() < 0.25) continue;
        if (z < Z_TS0 + 5) continue;
        const zmod = ((z % 80) + 80) % 80;
        if (zmod < 12 || zmod > 68) continue;               // keep intersections clear
        const r = R();
        const type = r < 0.25 ? 'taxi' : r < 0.7 ? 'sedan' : r < 0.9 ? 'suv' : 'van';
        add(type, x, z, 0, type === 'taxi' ? yellow : type === 'van' ? [0.8, 0.8, 0.78] : paint[(R() * paint.length) | 0]);
      }
    }
    // cross traffic (along x) at intersections
    this.crossCars = [];
    for (let k = 3; k > -12; k--) {
      for (let i = 0; i < 6; i++) {
        const dir = i % 2 ? 1 : -1;
        const type = R() < 0.6 ? 'taxi' : 'sedan';
        const c = { type, cross: true, zc: k * 80 + (dir > 0 ? 3 : -3), x0: (R() - 0.5) * 300, v: dir * (6 + R() * 5), color: new THREE.Color(...(type === 'taxi' ? yellow : paint[(R() * paint.length) | 0])) };
        cars.push(c);
      }
    }
    this.cars = cars;
    for (const type of types) {
      const g = carGeometry(type);
      const n = cars.filter((c) => c.type === type).length;
      const body = new THREE.InstancedMesh(g.body, bodyMat, n);
      const lights = new THREE.InstancedMesh(g.lights, lightMat, n);
      body.frustumCulled = lights.frustumCulled = false;
      this.scene.add(body, lights);
      this.carMeshes[type] = { body, lights, i: 0 };
    }
    for (const c of cars) { const m = this.carMeshes[c.type]; c.idx = m.i++; m.body.setColorAt(c.idx, c.color); }
    for (const type of types) this.carMeshes[type].body.instanceColor.needsUpdate = true;
    this.heroCars = heroCars;
    // dynamic glow buffer for car lights
    const maxG = cars.length * 3;
    this.dynGlow = makePoints(new Array(maxG).fill(0).map(() => ({ p: [0, -100, 0], c: [0, 0, 0], s: 0 })), this.glowMat);
    this.scene.add(this.dynGlow);
  }

  buildHeroDetails(R) {
    // detail meshes for the solved hero taxi/police cars (background cars stay instanced boxes)
    const checkerRear = canvasTex(256, 32, (g) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#141414' : '#c9c9c2'; g.fillRect(x * 16, y * 16, 16, 16); } });
    const checkerSide = canvasTex(512, 32, (g) => { for (let x = 0; x < 32; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#141414' : '#c9c9c2'; g.fillRect(x * 16, y * 16, 16, 16); } });
    const plateTex = canvasTex(256, 80, (g) => {
      g.fillStyle = '#c9cdc6'; g.fillRect(0, 0, 256, 80);
      g.strokeStyle = '#2b3a55'; g.lineWidth = 6; g.strokeRect(4, 4, 248, 72);
      g.fillStyle = '#1d2f52'; g.font = '700 40px RC'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('TAXI', 128, 42);
    });
    const policeTex = canvasTex(512, 128, (g) => {
      g.clearRect(0, 0, 512, 128);
      g.fillStyle = '#14305e'; g.font = '700 88px RC'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('POLICE', 256, 68);
    });
    const dropletTex = canvasTex(256, 128, (g) => {
      const RR = rng(7); g.clearRect(0, 0, 256, 128);
      for (let i = 0; i < 260; i++) { const x = RR() * 256, y = RR() * 128, r = 1 + RR() * 3.2; g.fillStyle = `rgba(190,215,235,${0.10 + RR() * 0.30})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
      for (let i = 0; i < 40; i++) { g.strokeStyle = `rgba(170,200,225,${0.08 + RR() * 0.16})`; g.lineWidth = 1 + RR() * 2; const x = RR() * 256, y = RR() * 128; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (RR() - 0.5) * 10, y + 12 + RR() * 30); g.stroke(); }
    });
    const chkMatR = new THREE.MeshBasicMaterial({ map: checkerRear }); chkMatR.color.setRGB(0.62, 0.62, 0.6);
    const chkMatS = new THREE.MeshBasicMaterial({ map: checkerSide }); chkMatS.color.setRGB(0.62, 0.62, 0.6);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex }); plateMat.color.setRGB(0.8, 0.8, 0.8);
    const polMat = new THREE.MeshBasicMaterial({ map: policeTex, transparent: true }); polMat.color.setRGB(0.85, 0.85, 0.85);
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.6, metalness: 0.3 });
    const streakT = streakTex();
    const streakGeo = (w, len) => new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2);
    const mkStreak = (w, len, color, opacity, x, z) => {
      const m = new THREE.Mesh(streakGeo(w, len), new THREE.MeshBasicMaterial({ map: streakT, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
      m.position.set(x, 0.03, z); m.renderOrder = 3; return m;
    };
    this.heroDetails = [];
    for (const h of this.heroCars || []) {
      if (h.type !== 'taxi' && h.type !== 'police' && h.type !== 'van') continue;
      const { L, W: Wd } = CAR_TYPES[h.type];
      const g = new THREE.Group(); const entry = { car: h.car, group: g, brakeMats: null, police: null };
      const addBox = (w2, h2, d2, mat, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w2, h2, d2), mat); m.position.set(x, y, z); g.add(m); return m; };
      if (h.car.pass) {
        // cabin interior the camera flies through: seats, headrests, dash, mirror, droplet glass planes
        const fabric = new THREE.MeshStandardMaterial({ color: 0x272d38, roughness: 0.92, metalness: 0.0, emissive: 0x06080c });
        const il = new THREE.PointLight(0x93a7c4, 0.7, 5, 1.6); il.position.set(0, 1.5, 0.6); g.add(il);
        const glassMat = new THREE.MeshBasicMaterial({ map: dropletTex, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
        const glassMatF = new THREE.MeshBasicMaterial({ map: dropletTex, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide });
        const isVan = h.type === 'van';
        const seatZ = isVan ? -1.6 : -0.55, dashZ = isVan ? -2.35 : -1.55;
        const rearGlassZ = isVan ? 2.86 : 1.38, shieldZ = isVan ? -2.82 : -0.98;
        for (const s2 of [-1, 1]) {
          addBox(0.55, 0.55, 0.18, fabric, s2 * 0.38, 0.88, seatZ);
          addBox(0.3, 0.24, 0.16, fabric, s2 * 0.38, 1.3, seatZ - 0.1);
          addBox(0.3, 0.22, 0.15, fabric, s2 * 0.38, 1.34, isVan ? 1.9 : 0.85);
        }
        addBox(1.5, 0.5, 0.2, fabric, 0, 0.92, isVan ? 1.95 : 0.82);
        addBox(1.62, 0.28, 0.5, fabric, 0, 0.9, dashZ);
        addBox(0.34, 0.11, 0.04, trimMat, 0, 1.4, dashZ + 0.12);
        const rg = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.58), glassMat);
        rg.position.set(0, 1.34, rearGlassZ); rg.renderOrder = 4; g.add(rg);
        const fg = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.6), glassMatF);
        fg.position.set(0, 1.34, shieldZ); fg.renderOrder = 4; g.add(fg);
      }
      if (h.type === 'taxi') {
        const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.2), chkMatR); rear.position.set(0, 0.62, L / 2 + 0.035); g.add(rear);
        for (const s of [-1, 1]) {
          const side = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.66, 0.18), chkMatS);
          side.position.set(s * (Wd / 2 + 0.015), 0.62, -0.1); side.rotation.y = s * Math.PI / 2; g.add(side);
          addBox(0.44, 0.22, 0.03, trimMat, s * 0.73, 0.82, L / 2 + 0.015); // taillight housing
        }
        addBox(1.6, 0.035, 0.02, trimMat, 0, 0.97, L / 2 + 0.02);          // trunk seam
        const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.16), plateMat); plate.position.set(0, 0.47, L / 2 + 0.04); g.add(plate);
        addBox(0.9, 0.38, 0.06, trimMat, 0, 1.64, 0.43);                   // roof-sign frame
        addBox(0.03, 0.5, 0.03, trimMat, -0.82, 1.2, L / 2 - 0.35);        // antenna
        entry.brakeMats = [];
        for (const s of [-1, 1]) {
          const st = mkStreak(0.55, 6, 0xff2a18, 0.18, s * (Wd / 2 - 0.22), L / 2 + 3);
          st.material.userData.base = 0.18; entry.brakeMats.push(st.material); g.add(st);
        }
        g.add(mkStreak(1.3, 6, 0xffd9a0, 0.15, 0, L / 2 + 3));             // roof-sign wash on wet road
      } else if (h.type === 'police') {
        const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.32), polMat); rear.position.set(0, 0.97, L / 2 + 0.035); g.add(rear);
        for (const s of [-1, 1]) {
          const side = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.42), polMat);
          side.position.set(s * (Wd / 2 + 0.015), 0.82, 0); side.rotation.y = s * Math.PI / 2; g.add(side);
        }
        addBox(1.35, 0.16, 0.34, trimMat, 0, 1.5, 0.22);                   // light-bar housing
        const rS = mkStreak(0.7, 8, 0xff2233, 0.3, 0.3, L / 2 + 4);
        const bS = mkStreak(0.7, 8, 0x2255ff, 0.05, -0.3, L / 2 + 4);
        g.add(rS, bS); entry.police = { r: rS.material, b: bS.material };
      }
      g.position.set(h.x, 0, -999); this.scene.add(g);
      this.heroDetails.push(entry);
    }
  }

  buildPeople(R) {
    const ppl = [];
    const exclude = (x, z) => {
      if (z < Z_SIDE + 20 && z > Z_TS0 - 5 && x > 11.8 && x < 13.8) return true;
      if (z < Z_TS0 + 5 && x > 2.8 && x < 5.2) return true;
      return false;
    };
    for (const side of [-1, 1]) {
      for (let z = 20; z > BILL.z; z -= 1.2 + R() * 3.2) {
        const x = side * (11.7 + R() * 4.6);
        if (exclude(x, z)) continue;
        ppl.push({ x, z0: z, dir: R() < 0.5 ? 1 : -1, sp: 1.1 + R() * 0.5, ph: R() * 6, h: 0.92 + R() * 0.16, umb: R() < 0.5 });
      }
    }
    for (let z = Z_TS0; z > BILL.z + 4; z -= 0.35) {
      const x = (R() - 0.5) * 21;
      if (exclude(x, z)) continue;
      ppl.push({ x, z0: z, dir: R() < 0.5 ? 1 : -1, sp: 0.8 + R() * 0.7, ph: R() * 6, h: 0.92 + R() * 0.16, xdrift: (R() - 0.5) * 0.6, umb: R() < 0.35 });
    }
    this.people = ppl;
    const bodyG = new THREE.CapsuleGeometry(0.21, 1.0, 4, 8).translate(0, 0.78, 0);
    const legG = new THREE.BoxGeometry(0.3, 0.6, 0.18).translate(0, 0.3, 0);
    const headG = new THREE.SphereGeometry(0.115, 10, 8).translate(0, 1.6, 0);
    bodyG.deleteAttribute('uv'); legG.deleteAttribute('uv');
    const pg = mergeGeometries([bodyG, legG]);
    this.pBody = new THREE.InstancedMesh(pg, new THREE.MeshLambertMaterial({ color: 0xffffff }), ppl.length);
    this.pHead = new THREE.InstancedMesh(headG, new THREE.MeshLambertMaterial({ color: 0x3a2a22 }), ppl.length);
    this.pBody.frustumCulled = this.pHead.frustumCulled = false;
    const coats = [[0.03, 0.03, 0.035], [0.06, 0.05, 0.045], [0.12, 0.1, 0.08], [0.02, 0.03, 0.06], [0.2, 0.18, 0.15], [0.3, 0.05, 0.04], [0.5, 0.45, 0.4]];
    ppl.forEach((p, i) => this.pBody.setColorAt(i, new THREE.Color(...coats[(R() * coats.length) | 0])));
    this.pBody.instanceColor.needsUpdate = true;
    this.scene.add(this.pBody, this.pHead);
    { const uList = ppl.filter((p) => p.umb);
      const coneG = new THREE.ConeGeometry(0.62, 0.24, 10, 1, true).translate(0, 2.04, 0);
      const stickG = new THREE.CylinderGeometry(0.016, 0.016, 0.9, 6).translate(0, 1.58, 0);
      coneG.deleteAttribute('uv'); stickG.deleteAttribute('uv');
      const ug = mergeGeometries([coneG, stickG]);
      this.pUmb = new THREE.InstancedMesh(ug, new THREE.MeshLambertMaterial({ color: 0xffffff }), uList.length);
      this.pUmb.frustumCulled = false;
      const ucols = [[0.02, 0.02, 0.03], [0.05, 0.05, 0.09], [0.25, 0.03, 0.03], [0.1, 0.1, 0.1], [0.02, 0.07, 0.05]];
      uList.forEach((p, i) => this.pUmb.setColorAt(i, new THREE.Color(...ucols[(R() * ucols.length) | 0])));
      if (this.pUmb.instanceColor) this.pUmb.instanceColor.needsUpdate = true;
      this.scene.add(this.pUmb);
    }
  }

  buildInterior() {
    // Soft-edged cab foreground (window frame + headrest silhouettes + blue cast), camera-attached.
    // Fades in at the 21.2 whip burst so the Tomas Arana beat reads as inside the cab.
    const winTex = canvasTex(512, 256, (g) => {
      g.fillStyle = 'rgba(2,4,7,0.98)'; g.fillRect(0, 0, 512, 256);
      g.globalCompositeOperation = 'destination-out';
      const gr = g.createRadialGradient(256, 128, 20, 256, 128, 185);
      gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.6, 'rgba(0,0,0,0.97)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      g.save(); g.translate(256, 128); g.scale(1, 0.5); g.translate(-256, -128);
      g.fillStyle = gr; g.fillRect(-256, -256, 1024, 768); g.restore();
    });
    const blobTex = canvasTex(128, 128, (g) => {
      const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
      gr.addColorStop(0, 'rgba(2,3,6,0.98)'); gr.addColorStop(0.7, 'rgba(2,3,6,0.85)'); gr.addColorStop(1, 'rgba(2,3,6,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    });
    const grp = new THREE.Group(); this.interiorMats = [];
    const mk = (tex, w, h, x, y, z, op, col = 0xffffff) => {
      const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0, depthTest: false, depthWrite: false, color: col, fog: false });
      m.userData.max = op; this.interiorMats.push(m);
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
      mesh.position.set(x, y, z); mesh.renderOrder = 60; mesh.frustumCulled = false; grp.add(mesh); return mesh;
    };
    mk(null, 1.35, 0.68, 0, 0, -0.74, 0.2, 0x0d2138);
    mk(winTex, 1.35, 0.68, 0, 0, -0.72, 0.85);
    mk(blobTex, 0.46, 0.3, 0.4, -0.18, -0.68, 0.95);
    mk(blobTex, 0.4, 0.48, 0.52, 0.04, -0.7, 0.78);
    mk(blobTex, 0.36, 0.24, -0.48, -0.2, -0.68, 0.85);
    grp.visible = false;
    this.cam.add(grp); this.interior = grp;
  }

  buildTitle() {
    const word = 'LIMITLESS';
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = '700 400px RC';
    const capM = 1.08;                // cap height in metres
    const pxToM = capM / (400 * 0.711);
    const track = 0.3;
    const adv = [...word].map((ch) => ctx.measureText(ch).width * pxToM + track);
    const total = adv.reduce((a, b) => a + b, 0) - track;
    this.letters = [];
    const R = rng(99);
    let x = -total / 2;
    for (let i = 0; i < word.length; i++) {
      const ch = word[i];
      const tex = canvasTex(256, 512, (g) => {
        g.font = '700 400px RC'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        g.fillText(ch, 128, 400);
      });
      const pw = 256 / 400 * 0.711 * 0 + 256 * pxToM, ph = 512 * pxToM;
      const grp = new THREE.Group();
      const layers = 9;
      for (let k = 0; k < layers; k++) {
        const f = k === 0 ? 0.72 : 0.26 - k * 0.015;
        const m = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({
          map: tex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, fog: false, depthTest: false,
          color: new THREE.Color(1.55 * f, 1.47 * f, 1.3 * f),
        }));
        // glyph baseline at canvas y=400 -> offset so that baseline sits at y=0
        m.position.set(0, ph / 2 - (400 / 512) * ph + capM / 2, -k * 0.028);
        m.renderOrder = 10 + (layers - k);
        grp.add(m);
      }
      const cx = x + (adv[i] - track) / 2;
      x += adv[i];
      grp.userData = {
        local: new THREE.Vector3(cx, 0.55, -9.5),
        off: new THREE.Vector3((R() - 0.5) * 7, (R() - 0.5) * 6, (R() - 0.2) * 9),
        rot: new THREE.Euler((R() - 0.5) * 3, (R() - 0.5) * 3, (R() - 0.5) * 3),
      };
      this.scene.add(grp);
      this.letters.push(grp);
    }
    this.c9p = new THREE.Vector3(); this.c9q = new THREE.Quaternion();
    forwardPose(9.4, this.c9p, this.c9q);
  }

  update(t) {
    const cam = this.cam;
    camPose(t, cam.position, cam.quaternion);
    cam.updateMatrixWorld(true);
    const cz = cam.position.z, cx = cam.position.x;
    // fog / focus / light levels per zone
    this.scene.fog.density = t < 4.5 ? lerp(0.0011, 0.004, smooth(2.5, 4.6, t)) : lerp(0.0045, 0.006, smooth(27, 28, t)) * (1 - 0.4 * smooth(39.5, 40.5, t));
    this.glowMat.uniforms.uFog.value = this.scene.fog.density * 0.8;
    const winFocus = t >= 19.8 && t <= 25.2;
    this.glowMat.uniforms.uFocus.value = t < 9 ? 15 : (t > 45.3 ? 40 : winFocus ? lerp(8, 12, clamp((t - 20) / 5)) : 9);
    this.glowMat.uniforms.uAperture.value = t < 4.5 ? 0.06 : (t > 45.5 ? 0.1 : winFocus ? 0.36 : 0.32);
    let ienv = 0.8 * (1 - smooth(20.85, 21.0, t)) * smooth(19.7, 20.1, t)          // car A, behind the van
      + 1.0 * smooth(20.92, 21.05, t) * (1 - smooth(21.12, 21.3, t))              // inside the van
      + 0.3 * smooth(21.25, 21.45, t) * (1 - smooth(22.3, 22.45, t))              // chase behind police
      + 1.0 * smooth(22.42, 22.58, t) * (1 - smooth(23.02, 23.18, t))             // inside police
      + 0.8 * smooth(23.25, 23.45, t) * (1 - smooth(24.05, 24.2, t))              // car behind the sedan
      + 0.95 * smooth(24.18, 24.35, t);                                           // sedan interior to clip end
    this.hemi.intensity = 0.3 + 0.5 * smooth(39.5, 41, t) + 0.5 * (1 - smooth(3.5, 5, t)) + 0.28 * Math.min(Math.max(ienv, 0), 1);
    const ifade = Math.min(Math.max(ienv, 0), 1) * (1 - smooth(26.8, 27.25, t));
    if (this.interiorMats) for (const m of this.interiorMats) m.opacity = m.userData.max * ifade;
    if (this.interior) this.interior.visible = ifade > 0.002;
    this.wallMats.forEach((m) => { m.emissiveIntensity = lerp(0.34, 0.62, smooth(2.5, 5.0, t)); });
    // point light pool
    const ls = this.lamps.map((p) => [p.distanceToSquared(cam.position), p]).sort((a, b) => a[0] - b[0]);
    this.plights.forEach((L, i) => { L.position.copy(ls[i][1]); L.intensity = t < 3.8 ? 0 : 22; });
    // cars
    const tmp = new THREE.Object3D();
    const gp = this.dynGlow.geometry.attributes.position, gc = this.dynGlow.geometry.attributes.color, gs = this.dynGlow.geometry.attributes.size;
    let gi = 0;
    const pushG = (x, y, z, r, g, b, s) => { gp.setXYZ(gi, x, y, z); gc.setXYZ(gi, r, g, b); gs.setX(gi, s); gi++; };
    for (const c of this.cars) {
      const m = this.carMeshes[c.type];
      let x, z, ry = 0;
      if (c.cross) {
        x = ((c.x0 + c.v * t) % 300 + 450) % 300 - 150; z = c.zc; ry = c.v > 0 ? -Math.PI / 2 : Math.PI / 2;
        if (Math.abs(x) < 12 && t > 9.5) x = 999;                      // don't block the avenue during the ride
      } else { x = c.x; z = c.z0 - c.v * t; }
      let vis = z < cz + 40 && z > cz - 400 && Math.abs(x) < 600;
      if (c.heroT2 && t > c.heroT2 + 0.25) vis = false; // hero exits during its whip burst
      if (!c.cross && c.v > 0 && z < Z_TS0 + 3) vis = false;             // plaza: no moving traffic
      if (vis) {
        tmp.position.set(x, 0, z); tmp.rotation.set(0, ry, 0); tmp.scale.set(1, 1, 1);
      } else { tmp.position.set(0, -50, 0); tmp.scale.set(0, 0, 0); }
      tmp.updateMatrix();
      m.body.setMatrixAt(c.idx, tmp.matrix); m.lights.setMatrixAt(c.idx, tmp.matrix);
      if (vis && !c.cross && gi < gp.count - 3) {
        const { L, W: Wd } = CAR_TYPES[c.type];
        const ty = c.type === 'van' ? 1.0 : (c.type === 'suv' ? 0.95 : 0.82);
        const bf = c.hero ? 0.85 + 0.35 * Math.sin(t * 1.7 + (c.x > 0 ? 2 : 0)) : 1;
        pushG(x - Wd / 2 + 0.22, ty, z + L / 2 + 0.05, 1.6 * bf, 0.06 * bf, 0.03 * bf, 0.32);
        pushG(x + Wd / 2 - 0.22, ty, z + L / 2 + 0.05, 1.6 * bf, 0.06 * bf, 0.03 * bf, 0.32);
        if (c.type === 'taxi') { const sf = c.hero ? 1.7 : 1; pushG(x, 1.75, z + 0.25, 0.9 * sf, 0.85 * sf, 0.6 * sf, 0.55 * sf); }
        if (c.type === 'police') { const f = Math.sin(t * 18) > 0; pushG(x + (f ? 0.3 : -0.3), 1.6, z + 0.2, f ? 2 : 0.1, 0.1, f ? 0.1 : 2.5, 0.6); }
      }
    }
    for (const d of this.heroDetails || []) {
      const c = d.car, hz = c.z0 - c.v * t;
      d.group.visible = hz < cz + 40 && hz > cz - 400 && !(c.heroT2 && t > c.heroT2 + 0.25);
      if (d.group.visible) d.group.position.set(c.x, 0, hz);
      if (d.police) { const f = Math.sin(t * 18) > 0; d.police.r.opacity = f ? 0.22 : 0.02; d.police.b.opacity = f ? 0.02 : 0.22; }
      if (d.brakeMats) { const bf2 = 0.85 + 0.3 * Math.sin(t * 1.7 + (c.x > 0 ? 2 : 0)); for (const m of d.brakeMats) m.opacity = m.userData.base * bf2; }
    }
    for (; gi < gp.count; gi++) { gs.setX(gi, 0); gp.setXYZ(gi, 0, -100, 0); }
    gp.needsUpdate = gc.needsUpdate = gs.needsUpdate = true;
    for (const k in this.carMeshes) { this.carMeshes[k].body.instanceMatrix.needsUpdate = true; this.carMeshes[k].lights.instanceMatrix.needsUpdate = true; }
    // people
    let ui = 0;
    this.people.forEach((p, i) => {
      const z = p.z0 + p.dir * p.sp * t;
      const vis = z < cz + 30 && z > cz - 250;
      if (vis) {
        tmp.position.set(p.x + (p.xdrift || 0) * Math.sin(t * 0.3 + p.ph), Math.abs(Math.sin(t * 5.5 + p.ph)) * 0.04, z);
        tmp.rotation.set(0, p.dir > 0 ? Math.PI : 0, 0);
        tmp.scale.set(1, p.h, 1);
      } else { tmp.position.set(0, -50, 0); tmp.scale.set(0, 0, 0); }
      tmp.updateMatrix();
      this.pBody.setMatrixAt(i, tmp.matrix); this.pHead.setMatrixAt(i, tmp.matrix);
      if (p.umb && this.pUmb) {
        if (vis) tmp.rotation.z = 0.13;
        tmp.updateMatrix(); this.pUmb.setMatrixAt(ui++, tmp.matrix); tmp.rotation.z = 0;
      }
    });
    this.pBody.instanceMatrix.needsUpdate = this.pHead.instanceMatrix.needsUpdate = true;
    if (this.pUmb) this.pUmb.instanceMatrix.needsUpdate = true;
    // LIMITLESS letters
    // Letters are world-upright and strung along world X; the anchor rides in front of the camera,
    // so while the camera is rolled ~90° in the swoop the word reads vertically, like the source.
    const show = t > 4.75 && t < 12.2;
    const fade = (1 - smooth(11.25, 11.95, t)) * smooth(4.75, 5.05, t);
    const asm = smooth(4.8, 8.6, t);
    const d = lerp(6.5, 9.5, smooth(4.8, 9.4, t)) - 0.35 * Math.max(0, t - 9.4);
    const anchor = new THREE.Vector3(0, 0.2, -d).applyQuaternion(cam.quaternion).add(cam.position);
    const yaw = new THREE.Euler().setFromQuaternion(cam.quaternion, 'YXZ').y;
    for (const L of this.letters) {
      L.visible = show;
      if (!show) continue;
      const { local, off, rot } = L.userData;
      const k = 1 - asm;
      L.position.set(anchor.x + local.x + off.x * k, anchor.y + off.y * k, anchor.z + off.z * k * 0.5);
      L.rotation.set(rot.x * k, yaw + rot.y * k, rot.z * k);
      L.children.forEach((m) => { m.material.opacity = fade; m.material.transparent = true; });
    }
  }

  render(renderer, t, target) {
    if (t > TB0 - 0.3) this.sky.render(renderer, t, this.billRT);
    this.update(t);
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x04060b, 1); renderer.clear();
    renderer.render(this.scene, this.cam);
  }
}
