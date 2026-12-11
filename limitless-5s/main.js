// Limitless (2011) opening credits, reference 20-25 s — the inside-cab crawl.
// Built by porting the original world-turtle-3js systems (../web):
//   beats.json solved clock (tools/timeline.py pattern, 120 Hz) -> clock.js
//   reversed depth, texel-snapped shadow fit, 1/125 shutter Halton accumulation
//   with adaptive spp (web/main.js pattern)
//   raymarched street air (web/air.js pattern), shutter-streak fx (web/fx.js pattern)
//   the original post chain verbatim (web/post.js): 7-mip bloom, anamorphic
//   streaks, wet-lens droplets, ACES, CA, grain, vignette
//   offline baked textures + corridor-cleared placement (tools/terrain.py / scatter.py pattern)
// Staging (reference beats): SUV rear close left at t0 (single-name credit),
// taxi ahead filling the windshield by mid-shot, stacked names at the end,
// enclosed dark street — no sky sightline, no jumbotron.
import * as THREE from 'three';
import { rt, Pass, clamp, smooth, lerp, rng } from './lib.js';
import { makeClock } from './clock.js';
import { G } from './common.js';
import { makeAir } from './air.js';
import { makePost } from './post.js';
import { makeFX } from './fx.js';

const qs = new URLSearchParams(location.search);
const W = +(qs.get('w') || 1280), H = Math.round(W * 9 / 16);
const FPS = 24, DUR = 5, N = FPS * DUR;
const SPP = +(qs.get('spp') || 4);
const SHUTTER = 1 / 125;
const look = { expo: +(qs.get('expo') || 1), wet: +(qs.get('wet') || 1), bloom: +(qs.get('bloom') || 1), streak: +(qs.get('streak') || 1) };

const canvas = document.getElementById('c');
canvas.width = W; canvas.height = H;
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance', alpha: false, reversedDepthBuffer: true });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.autoClear = false;
renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // one texel-snapped update per frame, like web/main.js shadows()

G.uRes.value.set(W, H);

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.05, ...o });
function box(w, h, d, mat, x = 0, y = 0, z = 0) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; return m; }
function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}
const R = rng(2011);

// ---------------------------------------------------------------- boot: clock + solved assets
async function boot() {
  const clock = await makeClock();
  const A = await (await fetch('/assets/assets.json')).json();
  const texLoader = new THREE.TextureLoader();
  const loadTex = (url) => new Promise((res, rej) => texLoader.load(url, res, undefined, rej));
  const roadTex = await loadTex('/assets/road.png');
  roadTex.wrapS = roadTex.wrapT = THREE.RepeatWrapping; roadTex.repeat.set(2, 12); roadTex.anisotropy = 8; roadTex.colorSpace = THREE.SRGBColorSpace;
  const facadeTex = await loadTex('/assets/facade.png');
  facadeTex.wrapS = facadeTex.wrapT = THREE.RepeatWrapping; facadeTex.anisotropy = 8; facadeTex.colorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x070b12, 0.0038);
  const camera = new THREE.PerspectiveCamera(54, W / H, 0.1, 4000);
  camera._reversedDepth = true;

  const rtSolid = rt(W, H, { depthTex: true, depth: true });
  const rtComp = rt(W, H);
  const rtAcc = rt(W, H);
  const rtDOF = rt(W, H);
  const depthU = { value: rtSolid.depthTexture };

  const air = makeAir(W, H);
  air.setVents(new THREE.Vector3(A.steam[0].x, 0, A.steam[0].z), new THREE.Vector3(A.steam[1].x, 0, A.steam[1].z));
  const post = makePost(W, H);
  const fx = await makeFX({ clock, W, H, uT: G.uT, depthU });
  fx.setDepth(rtSolid.depthTexture);

  const copyAdd = new Pass(`uniform sampler2D t; uniform float k; in vec2 vUv; layout(location=0) out vec4 O;
    void main(){ vec3 v=textureLod(t,vUv,0.).rgb; if(!(v.r+v.g+v.b>=0.&&v.r+v.g+v.b<1e5)) v=vec3(0.); O=vec4(v*k,1.); }`,
    { t: { value: null }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });

  // DOF (the street shot's focus pull; reconstructed through invVP like web/air.js)
  const dof = new Pass(`uniform sampler2D tSrc, tDepth; uniform mat4 uInvVP; uniform vec3 uCam;
    uniform float uFocus, uK; uniform vec2 uRes; in vec2 vUv; layout(location=0) out vec4 O;
    void main(){
      vec3 sharp = textureLod(tSrc, vUv, 0.).rgb;
      float d = textureLod(tDepth, vUv, 0.).r;
      vec4 pw = uInvVP*vec4(vUv*2.-1., d, 1.);
      float dist = length(pw.xyz/pw.w - uCam);
      float coc = clamp(abs(1./max(dist,.05) - 1./uFocus) * uK, 0., 30.);
      vec3 col = sharp;
      if (coc > 1.5) {
        float m = clamp((coc-1.5)/7., 0., 1.) * .94;
        vec3 s = sharp; float ws = 1.;
        for (int i = 0; i < 24; i++) {
          float a = float(i)*2.39996;
          float rr = sqrt((float(i)+.5)/24.);
          vec2 off = vec2(cos(a), sin(a)) * rr * coc / uRes;
          s += textureLod(tSrc, vUv+off, 0.).rgb * (1.-rr*.3); ws += 1.-rr*.3;
        }
        col = mix(sharp, s/ws, m);
      }
      O = vec4(col, 1.);
    }`, { tSrc: { value: null }, tDepth: { value: null }, uInvVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() },
           uFocus: { value: 8 }, uK: { value: 40 }, uRes: { value: new THREE.Vector2(W, H) } });

  // ---------------------------------------------------------------- shared textures/helpers
  const glowTex = canvasTex(128, 128, (g) => {
    const gr = g.createRadialGradient(64, 64, 2, 64, 64, 62);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  });
  function glowSprite(color, scale, opacity = 0.5) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    s.scale.set(scale, scale, 1); return s;
  }
  function roadGlow(x, z, w, l, color, opacity = 0.3) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.MeshBasicMaterial({ map: glowTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, 0.05, z); m.renderOrder = 2; return m;
  }

  const SIGN_WORDS = ['TITAN', 'ATM · 24H', 'HOTEL', '5TH AVENUE', 'NOODLE BAR', 'DELI · COFFEE', 'JAZZ CLUB', 'PHOTO 1H', 'BAR · LIVE', 'CANAL ST', '24H', 'SALE 50%'];
  const SIGN_COLS = [['#c2245e', '#f5e9e4'], ['#0d7ea6', '#e8f6ff'], ['#c96a00', '#fff2dd'], ['#128a58', '#e6fff2'], ['#c9a227', '#fffbe8'], ['#5a3fd6', '#efeaff']];
  function signTexture(variant) {
    return canvasTex(512, 160, (g, w, h) => {
      const [bg, fg] = SIGN_COLS[variant % SIGN_COLS.length];
      g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(255,255,255,.14)'; g.fillRect(0, 0, w, 16);
      g.font = 'bold 58px Arial'; g.fillStyle = fg; g.textAlign = 'center';
      g.fillText(SIGN_WORDS[variant % SIGN_WORDS.length], w / 2, 76);
      g.font = 'bold 27px Arial'; g.fillStyle = fg;
      g.fillText(['OPEN ALL NIGHT', 'EST. 1974', '2 FOR 1', 'DOWNTOWN', 'SINCE .ONCE'][variant % 5], w / 2, 122);
      const rr = rng(variant * 7 + 3);
      g.globalCompositeOperation = 'source-atop';
      for (let i = 0; i < 220; i++) { g.fillStyle = `rgba(0,0,0,${rr() * 0.34})`; g.fillRect(rr() * w, rr() * h, 4, 2); }
      const vg = g.createLinearGradient(0, h * 0.55, 0, h);
      vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,.38)');
      g.fillStyle = vg; g.fillRect(0, 0, w, h);
      g.globalCompositeOperation = 'source-over';
    });
  }
  function storefrontTexture(variant) {
    return canvasTex(512, 256, (g, w, h) => {
      const rr = rng(variant * 13 + 5);
      g.fillStyle = '#101216'; g.fillRect(0, 0, w, h);
      g.fillStyle = SIGN_COLS[variant % 6][0]; g.fillRect(0, 0, w, 50);
      g.font = 'bold 32px Arial'; g.fillStyle = '#fff'; g.textAlign = 'center';
      g.fillText(SIGN_WORDS[variant % SIGN_WORDS.length], w / 2, 36);
      for (let i = 0; i < 3; i++) {
        const x = 18 + i * 166;
        const gr = g.createLinearGradient(0, 60, 0, 240); gr.addColorStop(0, '#e8c88f'); gr.addColorStop(1, '#6e5133');
        g.fillStyle = gr; g.fillRect(x, 66, 146, 166);
        g.fillStyle = 'rgba(20,14,8,.85)';
        for (let s = 0; s < 4; s++) g.fillRect(x + 8, 96 + s * 36, 130, 6);
        for (let k = 0; k < 14; k++) g.fillRect(x + 12 + rr() * 118, 74 + rr() * 148, 10 + rr() * 22, 15);
      }
    });
  }
  function textTexture(lines, opts = {}) {
    const { w = 1024, h = 320, size = 118, small = 52, color = '#f3e9d2', font = 'Georgia, serif', distress = true } = opts;
    return canvasTex(w, h, (g) => {
      g.clearRect(0, 0, w, h);
      g.textAlign = 'center'; g.fillStyle = color;
      const name = lines.length > 1 ? lines.slice(1) : lines;
      if (lines.length > 1 && small) { g.font = `700 ${small}px ${font}`; g.fillText(lines[0], w / 2, h * 0.32); }
      g.font = `700 ${size}px ${font}`;
      name.forEach((ln, i) => g.fillText(ln, w / 2, h * (lines.length > 1 ? 0.62 : 0.56) + i * size * 1.02));
      if (distress) {
        const rr = rng(lines.join('').length * 31 + 7);
        g.globalCompositeOperation = 'destination-out';
        for (let i = 0; i < 420; i++) g.fillRect(rr() * w, rr() * h, 3 + rr() * 8, 1.5);
        g.globalCompositeOperation = 'source-over';
      }
    });
  }

  // ---------------------------------------------------------------- sky: near-black night (never a pale trapezoid)
  const skyUni = { uTime: { value: 0 } };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyUni,
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `precision highp float; varying vec3 vD; uniform float uTime;
      float hash(vec3 p){ p = fract(p*.3183099 + vec3(.1,.2,.3)); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      void main(){
        float up = clamp(vD.y, -1., 1.);
        vec3 col = mix(vec3(.030,.040,.062), vec3(.004,.006,.014), smoothstep(-.05,.5,up));
        float glowDir = pow(max(dot(normalize(vec3(vD.x,0.,vD.z)), vec3(0.,0.,-1.)), 0.), 2.);
        col += vec3(1.,.55,.22) * .028 * glowDir * smoothstep(.35,-.05,abs(up-.02)); // city glow far down the canyon
        float s = step(.9985, hash(floor(vD*260.))) * smoothstep(.18,.5,up);
        col += vec3(.7,.8,1.) * s * .5;
        gl_FragColor = vec4(col, 1.);
      }`,
  }));
  sky.frustumCulled = false; scene.add(sky);

  // dark city-glow environment for paint/glass/wet-road reflections
  {
    const envTex = canvasTex(1024, 512, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#060b16'); gr.addColorStop(0.42, '#14263e'); gr.addColorStop(0.52, '#6e4a2c');
      gr.addColorStop(0.56, '#2c2118'); gr.addColorStop(0.62, '#0d0b09'); gr.addColorStop(1, '#050504');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      const rr = rng(4);
      for (let i = 0; i < 420; i++) {
        const y = h * (0.44 + rr() * 0.16);
        g.fillStyle = `rgba(${190 + rr() * 55 | 0},${130 + rr() * 70 | 0},${55 + rr() * 55 | 0},${0.3 + rr() * 0.55})`;
        g.fillRect(rr() * w, y, 2 + rr() * 5, 1.5 + rr() * 3);
      }
    });
    envTex.mapping = THREE.EquirectangularReflectionMapping;
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromEquirectangular(envTex).texture;
    scene.environmentIntensity = 0.42;
  }

  // ---------------------------------------------------------------- lights
  scene.add(new THREE.HemisphereLight(0x2e4059, 0x1a130c, 0.6));
  const keyLight = new THREE.DirectionalLight(0x8fb0e8, 1.15);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -40; keyLight.shadow.camera.right = 40;
  keyLight.shadow.camera.top = 40; keyLight.shadow.camera.bottom = -40;
  keyLight.shadow.camera.near = 20; keyLight.shadow.camera.far = 320;
  keyLight.shadow.bias = -0.0004; keyLight.shadow.normalBias = 0.03;
  scene.add(keyLight, keyLight.target);
  const streetSpot = new THREE.SpotLight(0xffc98a, 120, 70, 0.95, 0.65, 1.7);
  streetSpot.position.set(15, 10.5, -24);
  streetSpot.target.position.set(0, 0, -34);
  streetSpot.castShadow = true;
  streetSpot.shadow.mapSize.set(1024, 1024);
  streetSpot.shadow.bias = -0.0004; streetSpot.shadow.normalBias = 0.03;
  scene.add(streetSpot, streetSpot.target);
  const fillLight = new THREE.DirectionalLight(0x5a6f8f, 0.35); // cool bounce from behind the cab: lifts rear faces + end facade
  fillLight.position.set(30, 60, 80); fillLight.target.position.set(0, 0, -40);
  scene.add(fillLight, fillLight.target);

  // ---------------------------------------------------------------- street from solved placement
  const street = new THREE.Group(); scene.add(street);
  {
    const road = new THREE.Mesh(new THREE.PlaneGeometry(48, 150), new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.4, metalness: 0.4, envMapIntensity: 1.25 }));
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0, -48); road.receiveShadow = true; street.add(road);
    for (const s of [-1, 1]) {
      const walk = box(4.6, 0.18, 150, std(0x232830, { roughness: 0.8 }), s * 21.9, 0.09, -48);
      walk.castShadow = false; street.add(walk);
      // baked AO strip where curb meets buildings (long gradient, like the terrain-paint pattern)
      const aoTex = canvasTex(64, 256, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, w, 0);
        gr.addColorStop(0, 'rgba(0,0,0,.62)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
      });
      const ao = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 150), new THREE.MeshBasicMaterial({ map: aoTex, transparent: true, depthWrite: false }));
      ao.rotation.x = -Math.PI / 2; ao.rotation.z = s > 0 ? 0 : Math.PI;
      ao.position.set(s * 21.4, 0.20, -48); street.add(ao);
    }
    // worn lane dashes
    const dashMat = std(0x59626e, { roughness: 0.9 });
    const dashes = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.3, 3.4), dashMat, 90);
    const d0 = new THREE.Object3D(); let di = 0;
    for (let i = 0; i < 15; i++) for (const lx of [-3, 3]) {
      d0.position.set(lx, 0.03, 6 - i * 7); d0.rotation.set(-Math.PI / 2, 0, 0); d0.scale.set(1, 1, 1); d0.updateMatrix();
      if (di < 90) dashes.setMatrixAt(di++, d0.matrix);
    }
    dashes.receiveShadow = true; street.add(dashes);
    // one crosswalk ahead (end of the driven block, before the closing facade)
    for (let i = 0; i < 9; i++) {
      const s = box(2.0, 0.03, 11, std(0x9aa2ac, { roughness: 0.9 }), -12 + i * 3, 0.02, -66);
      s.castShadow = false; street.add(s);
    }
  }
  // buildings: tinted massing + baked facade planes + sparse HDR window instances
  {
    const d = new THREE.Object3D(), c = new THREE.Color();
    const bMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.94, metalness: 0.02 }), A.buildings.length);
    bMesh.castShadow = true; bMesh.receiveShadow = true;
    const winSpots = [];
    A.buildings.forEach((b, i) => {
      d.position.set(b.x, b.y, b.z); d.rotation.set(0, 0, 0); d.scale.set(b.sx, b.sy, b.sz); d.updateMatrix();
      bMesh.setMatrixAt(i, d.matrix); bMesh.setColorAt(i, c.setHex(b.tint));
      const cols = Math.floor(b.segLen / 3.1), rows = Math.floor(b.faceH / 3.2);
      for (let rI = 0; rI < rows; rI++) for (let cI = 0; cI < cols; cI++) {
        if (R() < 0.78) continue;
        winSpots.push({ x: b.faceX - b.side * 0.16, y: 3.2 + rI * 3.2, z: b.cz - b.segLen / 2 + (cI + 0.5) * (b.segLen / cols), ry: b.side < 0 ? Math.PI / 2 : -Math.PI / 2, warm: R() < 0.78 });
      }
    });
    street.add(bMesh);
    const facadeMat = new THREE.MeshStandardMaterial({ map: facadeTex, color: 0xb6bfcc, roughness: 0.94, metalness: 0.03 });
    for (const b of A.buildings) {
      const geo = new THREE.PlaneGeometry(b.segLen - 2, b.faceH - 1.5);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (b.segLen / 16), uv.getY(i) * (b.faceH / 16));
      const p = new THREE.Mesh(geo, facadeMat);
      p.position.set(b.faceX - b.side * 0.08, b.faceH / 2, b.cz);
      p.rotation.y = b.side < 0 ? Math.PI / 2 : -Math.PI / 2;
      p.receiveShadow = true; street.add(p);
      // dark AO base band where the wall meets the sidewalk
      const base = box(b.sz * 0 + 0.12, 2.6, b.segLen - 2, std(0x14181f, { roughness: 1 }), b.faceX - b.side * 0.04, 1.3, b.cz);
      base.castShadow = false; street.add(base);
    }
    const wMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.15, 1.5), new THREE.MeshBasicMaterial({ color: 0xffffff }), winSpots.length);
    winSpots.forEach((w, i) => {
      d.position.set(w.x, w.y, w.z); d.rotation.set(0, w.ry, 0); d.scale.set(1, 1, 1); d.updateMatrix(); wMesh.setMatrixAt(i, d.matrix);
      if (w.warm) { const k = 0.8 + R() * 1.1; wMesh.setColorAt(i, c.setRGB(0.85 * k, 0.55 * k, 0.28 * k)); }
      else { const k = 0.5 + R() * 0.7; wMesh.setColorAt(i, c.setRGB(0.36 * k, 0.47 * k, 0.66 * k)); }
    });
    street.add(wMesh);
    // the closing facade across the end of the street — this is what kills the sky sightline
    const ef = A.endFacade;
    const efMesh = box(ef.sx, ef.sy, ef.sz, std(ef.tint, { roughness: 0.95 }), ef.x, ef.y, ef.z);
    street.add(efMesh);
    const efGeo = new THREE.PlaneGeometry(ef.sx - 2, ef.sy - 2);
    const efuv = efGeo.attributes.uv;
    for (let i = 0; i < efuv.count; i++) efuv.setXY(i, efuv.getX(i) * 6, efuv.getY(i) * 3);
    const efMat = new THREE.MeshStandardMaterial({ map: facadeTex, color: 0xd6dde8, roughness: 0.94, emissive: 0x77879c, emissiveMap: facadeTex, emissiveIntensity: 1.4 });
    const efFace = new THREE.Mesh(efGeo, efMat);
    efFace.position.set(ef.x, ef.y, ef.z + ef.sz / 2 + 0.08); efFace.receiveShadow = true; street.add(efFace);
    for (const [sx, sy, v, w2] of [[-16, 17, 2, 15], [16, 19, 4, 17], [26, 14, 0, 12]]) {
      const sm = new THREE.MeshBasicMaterial({ map: signTexture(v) });
      sm.color.setRGB(1.0, 0.98, 0.95);
      const spCab = box(w2 + 0.4, w2 * 0.31 + 0.35, 0.3, std(0x11141a, { roughness: 0.85 }), sx, sy, ef.z + ef.sz / 2 + 0.18);
      spCab.castShadow = false; street.add(spCab);
      const sp = new THREE.Mesh(new THREE.PlaneGeometry(w2, w2 * 0.31), sm);
      sp.position.set(sx, sy, ef.z + ef.sz / 2 + 0.36); street.add(sp);
      const gl = glowSprite(new THREE.Color(SIGN_COLS[v % 6][0]).getHex(), w2 * 0.9, 0.16);
      gl.position.set(sx, sy, ef.z + ef.sz / 2 + 0.8); street.add(gl);
    }
  }
  // storefronts (solved spots, warm interiors at both curbs)
  function makeStorefront(variant) {
    const g = new THREE.Group();
    const back = new THREE.Mesh(new THREE.PlaneGeometry(11, 3.8), new THREE.MeshBasicMaterial({ map: storefrontTexture(variant) }));
    back.material.color.setRGB(1.0, 0.95, 0.88);
    back.position.set(0, 2.0, -1.7); g.add(back);
    const frameM = std(0x14161a, { roughness: 0.85 });
    const f1 = box(0.35, 4.4, 2.2, frameM, -5.7, 2.2, -0.8); const f2 = box(0.35, 4.4, 2.2, frameM, 5.7, 2.2, -0.8);
    const f3 = box(11.8, 0.5, 2.2, frameM, 0, 4.0, -0.8);
    g.add(f1, f2, f3);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(11, 1.5), new THREE.MeshBasicMaterial({ map: signTexture(variant + 2) }));
    sign.material.color.setRGB(1.05, 1.0, 0.98);
    sign.position.set(0, 4.55, 0.35); g.add(sign);
    const awning = box(11.6, 0.12, 1.5, std([0x5e1a1a, 0x173d2c, 0x1c2c4a][variant % 3], { roughness: 0.75 }), 0, 3.55, 0.75);
    awning.rotation.x = 0.35; g.add(awning);
    return g;
  }
  for (const sf of A.storefronts) {
    const shop = makeStorefront(sf.v);
    shop.position.set(sf.x, 0.18, sf.z); shop.rotation.y = sf.ry; street.add(shop);
  }
  // blade signs + lamp pools
  for (const sg of A.signs) {
    const sm = new THREE.MeshBasicMaterial({ map: signTexture(sg.v), side: THREE.DoubleSide });
    sm.color.setRGB(1.0, 0.98, 0.95);
    const cab = box(5.35, 1.78, 0.16, std(0x11141a, { roughness: 0.8 }), sg.x, sg.y, sg.z);
    cab.rotation.y = sg.ry; street.add(cab);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 1.65), sm);
    m.position.set(sg.x, sg.y, sg.z + 0.1); m.rotation.y = sg.ry; street.add(m);
    const armSign = box(3.6, 0.14, 0.14, std(0x14181f), sg.x + (sg.x > 0 ? 1.8 : -1.8), sg.y + 1.15, sg.z);
    armSign.castShadow = false; street.add(armSign);
    const gl = glowSprite(new THREE.Color(SIGN_COLS[sg.v % 6][0]).getHex(), 4.5, 0.08);
    gl.position.copy(m.position); street.add(gl);
    street.add(roadGlow(sg.x * 0.82, sg.z + 2, 7, 13, new THREE.Color(SIGN_COLS[sg.v % 6][0]).getHex(), 0.07));
  }
  for (const lp of A.lamps) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 7.2, 6), std(0x1a2029, { roughness: 0.8 }));
    pole.position.set(lp.x, 3.6, lp.z); pole.castShadow = true; street.add(pole);
    const arm = box(2.6, 0.12, 0.12, std(0x1a2029), lp.x - lp.side * 1.2, 7.05, lp.z); street.add(arm);
    const headMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.3, 1.6, 0.85) });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), headMat);
    head.position.set(lp.x - lp.side * 2.4, 6.95, lp.z); street.add(head);
    const gl = glowSprite(0xffc98a, 3.4, 0.4); gl.position.copy(head.position); street.add(gl);
    street.add(roadGlow(lp.x - lp.side * 2.4, lp.z, 6.5, 11, 0xffbe78, 0.16));
  }
  // props on the sidewalks (corridor already cleared by the generator)
  {
    const hydM = std(0x8c1d1d, { roughness: 0.55, metalness: 0.3 });
    const bagMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 8, 6), std(0x0c0e12, { roughness: 0.65 }), 12);
    const pd = new THREE.Object3D(); let bi = 0;
    const newsTex = canvasTex(256, 256, (gg, w, h) => { gg.fillStyle = '#20242c'; gg.fillRect(0, 0, w, h); const rr = rng(3); for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { gg.fillStyle = `hsl(${rr() * 360},40%,${38 + rr() * 24}%)`; gg.fillRect(10 + c * 62, 12 + r * 62, 50, 50); } });
    for (const pr of A.props) {
      if (pr.kind === 'hydrant') {
        const hy = new THREE.Group();
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.55, 8), hydM); b.position.y = 0.28; hy.add(b);
        const tp = new THREE.Mesh(new THREE.SphereGeometry(0.17, 8, 6), hydM); tp.position.y = 0.62; hy.add(tp);
        hy.position.set(pr.x, 0.18, pr.z); street.add(hy);
      } else if (pr.kind === 'newsstand') {
        const ns = new THREE.Group();
        ns.add(box(3.2, 1.1, 1.1, std(0x1c2027), 0, 0.55, 0));
        const rack = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.9), new THREE.MeshStandardMaterial({ map: newsTex, roughness: 0.75 }));
        rack.position.set(0, 1.7, -0.2); rack.rotation.x = -0.25; ns.add(rack);
        ns.add(box(3.4, 0.12, 1.5, std(0x14161a), 0, 2.75, 0));
        ns.position.set(pr.x, 0.18, pr.z); ns.rotation.y = pr.x < 0 ? 0.4 : -0.4; street.add(ns);
      } else {
        pd.position.set(pr.x, 0.5, pr.z); pd.scale.set(1, 0.75, 1); pd.rotation.set(0, R() * 3, 0); pd.updateMatrix();
        if (bi < 12) bagMesh.setMatrixAt(bi++, pd.matrix);
      }
    }
    street.add(bagMesh);
    for (const sv of A.steam) street.add(box(2.2, 0.08, 2.2, std(0x14171c), sv.x, 0.04, sv.z));
  }

  // ---------------------------------------------------------------- vehicles (rear-first detail)
  const checkerTex = canvasTex(256, 32, (g, w, h) => {
    for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) { g.fillStyle = (x + y) % 2 ? '#141414' : '#b7bab2'; g.fillRect(x * 16, y * 16, 16, 16); }
  });
  checkerTex.wrapS = THREE.RepeatWrapping;
  const taxiSignTex = canvasTex(256, 96, (g, w, h) => { g.fillStyle = '#ffe9a8'; g.fillRect(0, 0, w, h); g.font = 'bold 52px Arial'; g.fillStyle = '#141414'; g.textAlign = 'center'; g.fillText('TAXI', w / 2, 66); });
  const plateTex = canvasTex(128, 40, (g, w, h) => { g.fillStyle = '#dfe3e8'; g.fillRect(0, 0, w, h); g.font = 'bold 24px Arial'; g.fillStyle = '#26303c'; g.textAlign = 'center'; g.fillText('NYC · 7X42', w / 2, 28); });

  function carBodyGeo(profile, width) {
    const s = new THREE.Shape(); s.moveTo(profile[0][0], profile[0][1]);
    for (let i = 1; i < profile.length; i++) s.lineTo(profile[i][0], profile[i][1]);
    s.closePath();
    const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 2, steps: 1 });
    geo.translate(0, 0, -width / 2);
    return geo;
  }
  const sedanBodyGeo = carBodyGeo([[-2.35, 0.28], [-2.38, 0.62], [-1.95, 0.8], [-0.9, 0.92], [1.2, 0.94], [2.05, 0.9], [2.38, 0.72], [2.35, 0.28]], 1.68);
  const sedanGlassGeo = carBodyGeo([[-0.92, 0.88], [-0.48, 1.36], [0.72, 1.4], [1.22, 0.94]], 1.5);
  const suvBodyGeo = carBodyGeo([[-2.4, 0.3], [-2.42, 0.95], [-2.2, 1.72], [1.85, 1.8], [2.36, 1.66], [2.4, 0.95], [2.35, 0.3]], 1.92);

  function rearDetails(g, o) {
    const dark = std(0x0b0e13, { roughness: 0.92 });
    g.add(box(1.9, 0.24, 0.16, dark, 0, 0.4, 2.43));                       // rear bumper
    g.add(box(1.7, 0.03, 0.05, dark, 0, 0.97, 2.47));                      // trunk seam
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.17), new THREE.MeshBasicMaterial({ map: plateTex }));
    plate.material.color.setRGB(0.45, 0.45, 0.45);
    plate.position.set(0, 0.6, 2.5); g.add(plate);
    for (const s of [-1, 1]) {
      const tl = box(0.52, 0.13, 0.06, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.13, 0.18) }), s * 0.58, 0.78, 2.47);
      tl.castShadow = false; g.add(tl);
      const gl = glowSprite(new THREE.Color(1.5, 0.22, 0.26), 0.85, 0.25); gl.position.set(s * 0.58, 0.78, 2.6); g.add(gl);
      const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.22, 8), std(0x59616b, { metalness: 0.8, roughness: 0.45 }));
      ex.rotation.x = Math.PI / 2; ex.position.set(s * 0.62, 0.22, 2.42); g.add(ex);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.6, 1.15) }));
      hl.position.set(s * 0.6, 0.72, -2.36); g.add(hl);
    }
  }
  function wheels(g, y, r, track, zf, zb) {
    const dark = std(0x0a0c10, { roughness: 0.95 });
    const hubM = std(0x7d8794, { metalness: 0.75, roughness: 0.4 });
    for (const sx of [-1, 1]) for (const sz of [zf, zb]) {
      const wh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.24, 14), dark);
      wh.rotation.z = Math.PI / 2; wh.position.set(sx * track, y, sz); wh.castShadow = true; g.add(wh);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.48, r * 0.48, 0.26, 10), hubM);
      hub.rotation.z = Math.PI / 2; hub.position.copy(wh.position); g.add(hub);
    }
  }
  function makeTaxi(color = 0xda9208) {
    const g = new THREE.Group();
    const body = std(color, { roughness: 0.34, metalness: 0.6, emissive: color, emissiveIntensity: 0.05, envMapIntensity: 1.25 });
    const glassM = std(0x141f2a, { roughness: 0.08, metalness: 0.85, envMapIntensity: 1.5 });
    const bm = new THREE.Mesh(sedanBodyGeo, body); bm.rotation.y = -Math.PI / 2; bm.castShadow = true; bm.receiveShadow = true; g.add(bm);
    const gm = new THREE.Mesh(sedanGlassGeo, glassM); gm.rotation.y = -Math.PI / 2; gm.castShadow = true; g.add(gm);
    wheels(g, 0.34, 0.34, 0.88, -1.55, 1.55);
    rearDetails(g, {});
    // checker bands (sides + rear) — unlit so the pattern reads under headlights
    const chk = new THREE.MeshBasicMaterial({ map: checkerTex });
    chk.color.setRGB(0.52, 0.52, 0.5);
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 0.22), chk);
    rear.position.set(0, 0.64, 2.48); g.add(rear);
    for (const s of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.22), chk);
      side.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2; side.position.set(s * 0.99, 0.64, 0); g.add(side);
    }
    // lit roof sign, readable front and rear
    const signMat = new THREE.MeshBasicMaterial({ map: taxiSignTex });
    signMat.color.setRGB(1.45, 1.35, 1.05);
    const darkM = std(0x141414);
    const sign = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.36, 0.42), [darkM, darkM, darkM, darkM, signMat, signMat]);
    sign.position.set(0, 1.62, 0.1); sign.castShadow = true; g.add(sign);
    const gl = glowSprite(new THREE.Color(1.5, 1.2, 0.7), 1.15, 0.35); gl.position.set(0, 1.62, 0.34); g.add(gl);
    const rearPanel = box(1.5, 0.4, 0.04, std(0xb97a05, { roughness: 0.42, metalness: 0.5, envMapIntensity: 1.1 }), 0, 0.8, 2.44);
    rearPanel.castShadow = false; g.add(rearPanel);
    const pool = roadGlow(0, 3.4, 3.4, 5, 0xff3b30, 0.22); g.add(pool); // brake-light pool trailing the rear
    return g;
  }
  function makeSUV(color = 0x1a232f) {
    const g = new THREE.Group();
    const body = std(color, { roughness: 0.38, metalness: 0.55, emissive: color, emissiveIntensity: 0.04, envMapIntensity: 1.15 });
    const bm = new THREE.Mesh(suvBodyGeo, body); bm.rotation.y = -Math.PI / 2; bm.castShadow = true; bm.receiveShadow = true; g.add(bm);
    const glassM = std(0x1c2836, { roughness: 0.06, metalness: 0.9, envMapIntensity: 2.0 });
    g.add(box(1.62, 0.72, 1.9, glassM, 0, 1.42, -0.15));                 // glasshouse band
    const rearWin = box(1.66, 0.66, 0.05, glassM, 0, 1.38, 2.48); g.add(rearWin);
    for (const s of [-1, 1]) {
      g.add(box(0.07, 0.07, 3.6, std(0x2a323c, { metalness: 0.6, roughness: 0.4 }), s * 0.72, 1.92, 0)); // roof rails
      const tl = box(0.15, 0.58, 0.06, new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.13, 0.18) }), s * 0.84, 1.05, 2.49);
      tl.castShadow = false; g.add(tl);
      const gl = glowSprite(new THREE.Color(1.4, 0.2, 0.24), 0.8, 0.25); gl.position.set(s * 0.84, 1.05, 2.63); g.add(gl);
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.6, 1.15) }));
      hl.position.set(s * 0.72, 0.85, -2.4); g.add(hl);
    }
    const wiper = box(0.7, 0.04, 0.03, std(0x0b0e13), 0.2, 1.12, 2.53); wiper.rotation.z = 0.5; g.add(wiper);
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.17), new THREE.MeshBasicMaterial({ map: plateTex }));
    plate.material.color.setRGB(0.45, 0.45, 0.45); plate.position.set(0, 0.72, 2.52); g.add(plate);
    g.add(box(2.0, 0.26, 0.16, std(0x0b0e13, { roughness: 0.92 }), 0, 0.42, 2.44));
    wheels(g, 0.42, 0.42, 0.95, -1.6, 1.6);
    const pool = roadGlow(0, 3.6, 3.8, 6, 0xff3b30, 0.2); g.add(pool);
    return g;
  }
  function makeSedan(color) {
    const g = new THREE.Group();
    const body = std(color, { roughness: 0.36, metalness: 0.6, emissive: color, emissiveIntensity: 0.05, envMapIntensity: 1.2 });
    const glassM = std(0x141f2a, { roughness: 0.08, metalness: 0.85, envMapIntensity: 1.5 });
    const bm = new THREE.Mesh(sedanBodyGeo, body); bm.rotation.y = -Math.PI / 2; bm.castShadow = true; bm.receiveShadow = true; g.add(bm);
    const gm = new THREE.Mesh(sedanGlassGeo, glassM); gm.rotation.y = -Math.PI / 2; gm.castShadow = true; g.add(gm);
    wheels(g, 0.34, 0.34, 0.88, -1.55, 1.55);
    rearDetails(g, {});
    return g;
  }
  function makePolice() {
    const g = makeSedan(0xd8dee6);
    const stripe = box(1.74, 0.3, 4.7, std(0x11151c, { roughness: 0.5 }), 0, 0.62, 0); stripe.castShadow = false; g.add(stripe);
    const polTex = canvasTex(512, 128, (gg, w, h) => { gg.clearRect(0, 0, w, h); gg.font = 'bold 84px Arial'; gg.textAlign = 'center'; gg.fillStyle = '#101418'; gg.fillText('POLICE', w / 2, 92); });
    const pol = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: polTex, transparent: true }));
    pol.position.set(0, 0.86, 2.5); g.add(pol);
    const barBase = box(1.15, 0.1, 0.42, std(0x11151c), 0, 1.5, 0.1); g.add(barBase);
    const rMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 0.15, 0.2) });
    const bMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.3, 2.6) });
    const rBox = box(0.5, 0.2, 0.36, rMat, 0.3, 1.62, 0.1); rBox.castShadow = false; g.add(rBox);
    const bBox = box(0.5, 0.2, 0.36, bMat, -0.3, 1.62, 0.1); bBox.castShadow = false; g.add(bBox);
    const rGlow = glowSprite(new THREE.Color(2.2, 0.25, 0.3), 4.4, 0.55); rGlow.position.set(0.3, 1.62, 0.35); g.add(rGlow);
    const bGlow = glowSprite(new THREE.Color(0.3, 0.45, 2.2), 4.4, 0.55); bGlow.position.set(-0.3, 1.62, 0.35); g.add(bGlow);
    const rLight = new THREE.PointLight(0xff2233, 30, 30, 1.8); rLight.position.set(0.3, 1.8, 0.4); g.add(rLight);
    const bLight = new THREE.PointLight(0x2255ff, 30, 30, 1.8); bLight.position.set(-0.3, 1.8, 0.4); g.add(bLight);
    g.userData.police = { rMat, bMat, rGlow, bGlow, rLight, bLight };
    return g;
  }

  const taxi1 = makeTaxi(); scene.add(taxi1);
  const suv = makeSUV(); scene.add(suv);
  const taxi2 = makeTaxi(); taxi2.position.x = 1.05; scene.add(taxi2);
  const sedan = makeSedan(0x39445a); sedan.position.x = -1.7; scene.add(sedan);
  const cop = makePolice(); cop.position.x = 4.8; scene.add(cop);
  const copPools = [];
  {
    const pr = roadGlow(0, 3.2, 5.5, 10, 0xff2233, 0.2); const pb = roadGlow(0, 4.4, 5.5, 10, 0x2255ff, 0.2);
    cop.add(pr); cop.add(pb);
    copPools.push(pr, pb);
  }

  // distant oncoming headlights (left lanes, beyond the queue)
  const oncoming = [];
  for (let i = 0; i < 4; i++) {
    const gp = new THREE.Group();
    for (const s of [-0.55, 0.55]) {
      const hl = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.5, 1.05) }));
      hl.position.set(s, 0.72, 0); gp.add(hl);
    }
    const gl = glowSprite(new THREE.Color(1.6, 1.4, 1.0), 2.6, 0.4); gl.position.set(0, 0.72, 0.2); gp.add(gl);
    gp.position.set(i % 2 ? -9.6 : -11.4, 0, -55 - i * 14);
    scene.add(gp); oncoming.push({ gp, z0: gp.position.z, sp: 11 + i * 2 });
  }

  // pedestrians on the sidewalks (generator cleared the driving corridor)
  const PEDN = A.pedestrians.length;
  const pedTorso = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.21, 0.55, 3, 8), std(0xffffff, { roughness: 1 }), PEDN);
  const pedHead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 10, 8), std(0xffffff, { roughness: 0.8 }), PEDN);
  const pedLegL = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.085, 0.6, 3, 8), std(0x111318, { roughness: 1 }), PEDN);
  const pedLegR = new THREE.InstancedMesh(new THREE.CapsuleGeometry(0.085, 0.6, 3, 8), std(0x111318, { roughness: 1 }), PEDN);
  pedTorso.geometry.translate(0, 0, 0);
  const legGeoL = pedLegL.geometry; legGeoL.translate(0, -0.37, 0);
  const legGeoR = pedLegR.geometry; legGeoR.translate(0, -0.37, 0);
  const coats = [0x232a36, 0x141a24, 0x32261a, 0x10141c, 0x2c2434, 0x1a2c22, 0x3a1f1f];
  const skins = [0xc9a689, 0x9a6f4e, 0xe0bfa0, 0x6e4a33];
  const cc = new THREE.Color(); const prng = rng(99);
  A.pedestrians.forEach((p, i) => {
    pedTorso.setColorAt(i, cc.setHex(coats[(prng() * coats.length) | 0]));
    pedHead.setColorAt(i, cc.setHex(skins[(prng() * skins.length) | 0]));
  });
  pedTorso.castShadow = pedHead.castShadow = true;
  scene.add(pedTorso, pedHead, pedLegL, pedLegR);
  const dummy = new THREE.Object3D(); dummy.rotation.order = 'YXZ';
  const pedWrap = (z) => { let v = (z + 92) % 104; if (v < 0) v += 104; return v - 92; };
  function updatePedestrians(t) {
    A.pedestrians.forEach((p, i) => {
      const z = pedWrap(p.z + t * p.vz);
      const yaw = p.vz > 0 ? 0 : Math.PI;
      const sw = Math.sin(t * 4.4 + p.ph) * 0.45 * p.s;
      const bob = Math.abs(Math.sin(t * 4.4 + p.ph)) * 0.04;
      const set = (mesh, lx, ly, lz, rx) => {
        const cy = Math.cos(yaw), sy = Math.sin(yaw);
        dummy.position.set(p.x + (lx * cy + lz * sy) * p.s, ly * p.s + 0.18 + bob, z + (-lx * sy + lz * cy) * p.s);
        dummy.rotation.set(rx, yaw, 0); dummy.scale.set(p.s, p.s, p.s); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix);
      };
      set(pedTorso, 0, 1.12, 0, 0); set(pedHead, 0, 1.66, 0.02, 0);
      set(pedLegL, -0.11, 0.82, 0, sw); set(pedLegR, 0.11, 0.82, 0, -sw);
    });
    for (const m of [pedTorso, pedHead, pedLegL, pedLegR]) m.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- cab interior (camera-locked, edge framing only)
  const interiorGroup = new THREE.Group(); scene.add(interiorGroup);
  {
    const trim = new THREE.MeshBasicMaterial({ color: 0x0a0c0f });
    const trim2 = new THREE.MeshBasicMaterial({ color: 0x07080a });
    const dark = (m) => { m.castShadow = false; m.receiveShadow = false; return m; };
    interiorGroup.add(dark(box(2.6, 0.32, 0.8, trim2, 0, -0.78, -1.2)));            // dash top edge
    for (const s of [-1, 1]) {
      const pil = dark(box(0.07, 1.35, 0.16, trim, s * 1.0, 0.02, -1.08)); pil.rotation.z = -s * 0.3; interiorGroup.add(pil);
      interiorGroup.add(dark(box(0.52, 0.36, 0.16, trim2, s * 0.57, -0.46, -0.78))); // headrest tops, cropped by frame
      interiorGroup.add(dark(box(0.6, 0.5, 0.1, trim2, s * 0.57, -0.76, -0.74)));    // seatback tops
    }
    interiorGroup.add(dark(box(2.2, 0.1, 1.3, trim, 0, 0.6, -0.9)));                 // roof liner edge
    interiorGroup.add(dark(box(0.54, 0.16, 0.04, new THREE.MeshBasicMaterial({ color: 0x131a21 }), 0.03, 0.41, -0.98))); // rearview mirror
    interiorGroup.add(dark(box(0.05, 0.22, 0.03, trim, 0.03, 0.56, -0.95)));
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.024, 8, 20), trim);
    wheel.position.set(-0.44, -0.42, -0.85); wheel.rotation.x = -0.45; interiorGroup.add(wheel);
    const scratchTex = canvasTex(512, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h); const rr = rng(21);
      g.strokeStyle = 'rgba(255,255,255,.30)'; g.lineWidth = 1;
      for (let i = 0; i < 20; i++) { g.beginPath(); const x = rr() * w, y = rr() * h; g.moveTo(x, y); g.lineTo(x + (rr() - .5) * 80, y + (rr() - .5) * 24); g.stroke(); }
      for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(rr() * w, rr() * h, 1 + rr() * 2.2, 0, 7); g.stroke(); }
    });
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 0.85), new THREE.MeshBasicMaterial({ map: scratchTex, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.set(0, 0.02, -1.3); glass.renderOrder = 3; interiorGroup.add(glass);
  }
  // our own headlights ride with the cab and light the taxi's rear
  const headGroup = new THREE.Group(); interiorGroup.add(headGroup);
  for (const s of [-1, 1]) {
    const sp = new THREE.SpotLight(0xffe2b0, 9, 34, 0.62, 0.55, 1.7);
    sp.position.set(s * 0.55, -0.32, -0.4);
    sp.target.position.set(s * 0.75, -0.25, -16);
    headGroup.add(sp, sp.target);
  }

  // ---------------------------------------------------------------- overlay: scope bars + credit cards
  const overlayScene = new THREE.Scene();
  const overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1, 1);
  {
    const barMat = new THREE.MeshBasicMaterial({ color: 0x000000, depthTest: false, depthWrite: false });
    for (const s of [-1, 1]) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(2, 0.256), barMat);
      bar.position.set(0, s * 0.872, 0); bar.renderOrder = 8; overlayScene.add(bar);
    }
  }
  const overlayCredits = [];
  function overlayCredit(lines, widthFrac, texAspect, cy, t0, t1, opts = {}) {
    const wNdc = widthFrac * 2, hNdc = wNdc * (W / H) / texAspect;
    const cw = 2048, ch = Math.round(cw / texAspect);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(wNdc, hNdc),
      new THREE.MeshBasicMaterial({ map: textTexture(lines, { w: cw, h: ch, ...opts }), transparent: true, depthWrite: false, depthTest: false }));
    m.position.set(0, cy, 0); m.renderOrder = 10; m.visible = false;
    overlayScene.add(m);
    overlayCredits.push({ m, t0, t1 });
    return m;
  }
  overlayCredit(['JANE DOE'], 0.42, 4, -0.16, 0.25, 1.95, { size: 300 });
  overlayCredit(['JOHN SMITH'], 0.42, 4, -0.16, 2.05, 3.35, { size: 300 });
  overlayCredit(['STARRING', 'ALEX CARTER', 'SAM REYES', 'JORDAN LEE'], 0.40, 2, -0.01, 3.45, 5.2, { size: 150, small: 64 });

  // ---------------------------------------------------------------- per-frame placement (web/main.js pattern)
  const invVP = new THREE.Matrix4();
  const tmpE = new THREE.Euler(), tmpQ = new THREE.Quaternion();
  function place(t, jx, jy) {
    const s = clock.at(t);
    camera.position.copy(s.camP); camera.quaternion.copy(s.camQ); camera.fov = s.fov;
    if (s.shake > .001) { // idle cab shake, same construction as the flight shake, scaled down
      const a = s.shake * .0035;
      const nx = Math.sin(t * 31.7) * .55 + Math.sin(t * 53.3 + 1.7) * .3 + Math.sin(t * 13.1 + 4.2) * .35;
      const ny = Math.sin(t * 37.9 + 2.1) * .5 + Math.sin(t * 61.1) * .28 + Math.sin(t * 11.3 + 1.2) * .4;
      const nz = Math.sin(t * 23.2 + .7) * .6 + Math.sin(t * 43.7) * .3;
      camera.quaternion.multiply(tmpQ.setFromEuler(tmpE.set(ny * a, nx * a, nz * a * 1.4)));
    }
    camera.updateProjectionMatrix();
    camera.projectionMatrix.elements[8] += jx * 2 / W; camera.projectionMatrix.elements[9] += jy * 2 / H;
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    camera.updateMatrixWorld(true);
    G.uT.value = t;
    G.uCam.value.copy(camera.position);
    G.uPoliceR.value = s.policeR; G.uPoliceB.value = s.policeB;
    G.uCopPos.value.set(cop.position.x, 1.3, s.copz);
    interiorGroup.position.copy(camera.position);
    interiorGroup.quaternion.copy(camera.quaternion);
    sky.position.copy(camera.position);
    skyUni.uTime.value = t;
    return s;
  }

  const _focus = new THREE.Vector3(), _dir = new THREE.Vector3(-0.42, 0.78, -0.34).normalize();
  function fitShadow(s) {
    // texel-snapped shadow fit (web/main.js fit()): move the light only in whole texels
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(s.camQ);
    _focus.copy(s.camP).addScaledVector(fwd, 24); _focus.y = 0;
    keyLight.target.position.copy(_focus);
    keyLight.position.copy(_focus).addScaledVector(_dir, 150);
    keyLight.target.updateMatrixWorld(true);
    keyLight.updateMatrixWorld(true);
    const cam = keyLight.shadow.camera;
    const texel = (cam.right - cam.left) / 2048;
    const e = keyLight.matrixWorld.elements;
    const rx = new THREE.Vector3(e[0], e[1], e[2]), ry = new THREE.Vector3(e[4], e[5], e[6]);
    const dx = _focus.dot(rx), dy = _focus.dot(ry);
    keyLight.position.addScaledVector(rx, Math.round(dx / texel) * texel - dx).addScaledVector(ry, Math.round(dy / texel) * texel - dy);
    keyLight.updateMatrixWorld(true);
  }

  function updateVehicles(t, s) {
    taxi1.position.set(s.taxi1x, 0, s.taxi1z);
    suv.position.set(s.suv_x, 0, s.suvz);
    taxi2.position.z = s.taxi2z;
    sedan.position.z = s.sedanz;
    cop.position.z = s.copz;
    const P = cop.userData.police;
    P.rMat.color.setRGB(0.25 + 2.6 * s.policeR, 0.06 + 0.25 * s.policeR, 0.08 + 0.3 * s.policeR);
    P.bMat.color.setRGB(0.06 + 0.25 * s.policeB, 0.1 + 0.35 * s.policeB, 0.25 + 2.6 * s.policeB);
    P.rGlow.material.opacity = 0.08 + 0.5 * s.policeR;
    P.bGlow.material.opacity = 0.08 + 0.5 * s.policeB;
    P.rLight.intensity = 55 * s.policeR;
    P.bLight.intensity = 55 * s.policeB;
    copPools[0].material.opacity = 0.05 + 0.3 * s.policeR;
    copPools[1].material.opacity = 0.05 + 0.3 * s.policeB;
  }
  function updateTraffic(t) {
    updatePedestrians(t);
    for (const oc of oncoming) {
      let z = oc.z0 + t * oc.sp;
      z = -95 + ((z + 95) % 70 + 70) % 70;
      oc.gp.position.z = z;
    }
  }

  function sample(t, jx, jy, seed) {
    const s = place(t, jx, jy);
    updateVehicles(t, s);
    updateTraffic(t);
    fx.update(t, camera);
    fx.setCam(camera.position);
    fx.setSprayBases(
      new THREE.Vector3(s.taxi1x, 0.3, s.taxi1z + 2.3),
      new THREE.Vector3(s.suv_x, 0.3, s.suvz + 2.3));
    renderer.setRenderTarget(rtSolid);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    invVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    fx.setInvVP(invVP);
    air.render(renderer, rtSolid, rtComp, invVP, seed);
    renderer.setRenderTarget(rtComp);
    renderer.render(fx.group, camera);
    return s;
  }

  const halton = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
  function motionPx(tc) {
    const a = clock.at(tc - SHUTTER / 2), b = clock.at(tc + SHUTTER / 2);
    const rot = a.camQ.angleTo(b.camQ) * H / 2 / Math.tan(a.fov * Math.PI / 360);
    const move = a.camP.distanceTo(b.camP) / Math.max(3, a.gap) * H / 2 / Math.tan(a.fov * Math.PI / 360);
    return Math.max(rot, move);
  }

  function showFrame(f) {
    f = clamp(Math.round(f), 0, N - 1);
    const t = f / FPS;
    let spp = SPP;
    if (spp >= 4) spp = Math.round(clamp(motionPx(t) / 3.0, spp, spp + 4));
    const s0 = place(t, 0, 0);
    fitShadow(s0);
    renderer.shadowMap.needsUpdate = true;
    renderer.setRenderTarget(rtAcc);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, false, false);
    for (let k = 0; k < spp; k++) {
      const tt = t + (spp > 1 ? ((k + .5) / spp - .5) * SHUTTER : 0);
      const j = spp > 1 ? [halton(k + 1, 2) - .5, halton(k + 1, 3) - .5] : [0, 0];
      sample(tt, j[0], j[1], (f * 7 + k * 3) % 64);
      copyAdd.uniforms.t.value = rtComp.texture; copyAdd.uniforms.k.value = 1 / spp;
      copyAdd.render(renderer, rtAcc);
    }
    const s = place(t, 0, 0);
    invVP.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).invert();
    dof.uniforms.tSrc.value = rtAcc.texture;
    dof.uniforms.tDepth.value = rtSolid.depthTexture;
    dof.uniforms.uInvVP.value.copy(invVP);
    dof.uniforms.uCam.value.copy(camera.position);
    dof.uniforms.uFocus.value = s.focus;
    dof.uniforms.uK.value = s.dofNear * 1.35;
    dof.render(renderer, rtDOF);
    const picFade = smooth(0, 0.45, t) * (1 - smooth(4.55, 5.0, t));
    const u = post.uniforms;
    u.uExpo.value = look.expo * s.expo;
    u.uBloom.value = look.bloom * s.bloom;
    u.uWet.value = look.wet * s.wet;
    u.uTime.value = t;
    u.uSeed.value = (f % 997) + 1;
    u.uCA.value = 0.004 + 0.006 * s.shake;
    u.uStreak.value = 0.34 * look.streak;
    u.uSat.value = 1.07;
    u.uRed.value = 0;
    u.uFlash.value = 0;
    u.uFade.value = 1 - picFade;
    u.uSunVis.value = 0;
    u.uTintLo.value.set(-0.006, 0.002, 0.014);
    u.uTintHi.value.set(0.97, 1.0, 1.05);
    post.render(renderer, rtDOF, { smear: 0 });
    for (const oc of overlayCredits) {
      const o = smooth(oc.t0, oc.t0 + 0.35, t) * (1 - smooth(oc.t1 - 0.35, oc.t1, t)) * picFade;
      oc.m.material.opacity = o * 0.92;
      oc.m.visible = o > 0.01;
      const settle = 1 + 0.04 * (1 - smooth(oc.t0, oc.t0 + 0.5, t));
      oc.m.scale.set(settle, settle, 1);
    }
    renderer.render(overlayScene, overlayCam);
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
  return { N, W, H, FPS, clock, showFrame, send, renderer, camera, scene, post, G, look, A };
}

window.filmReady = boot().then(async film => {
  window.film = film;
  if (qs.has('t')) film.showFrame(Math.round(+qs.get('t') * film.FPS));
  if (qs.has('play')) {
    const t0 = performance.now(), from = +(qs.get('from') || 0);
    const tick = () => {
      const t = from + (performance.now() - t0) / 1000;
      film.showFrame(Math.min(Math.round(t * film.FPS), film.N - 1));
      if (t < DUR) requestAnimationFrame(tick);
    };
    tick();
  }
  return true;
}).catch(e => { console.error(e && e.stack || e); window.filmError = String(e && e.stack || e); throw e; });
