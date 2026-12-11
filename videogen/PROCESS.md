# How the *Limitless* intro recreation was made

This documents, end to end, how `limitless_intro_recreation.mp4` was produced. It is a code-only recreation of the opening title sequence of the film *Limitless* (2011), as uploaded at <https://www.youtube.com/watch?v=uy_NJjRT3zk>.

**Ground rule:** no image-generation or video-generation models were used. Every pixel comes from code: 3D geometry, GLSL shaders, procedurally drawn canvas textures and canvas text. The source video was used only as a *reference to study*; none of its frames are used in the output.

---

## 1. Overview of the pipeline

```
 ┌──────────────┐   ┌───────────────┐   ┌───────────────────┐   ┌──────────────┐   ┌──────────┐
 │ 1. Analyse   │ → │ 2. Build the  │ → │ 3. Render frame t │ → │ 4. Capture   │ → │ 5. Encode│
 │ the original │   │ scenes in code│   │ in headless Edge  │   │ as PNG       │   │ to MP4   │
 │ (yt-dlp,     │   │ (Three.js,    │   │ (WebGL on the GPU)│   │ (Playwright) │   │ (ffmpeg) │
 │ ffmpeg, PIL) │   │ GLSL, canvas) │   │                   │   │              │   │          │
 └──────────────┘   └───────────────┘   └───────────────────┘   └──────────────┘   └──────────┘
          ↑                                                                               │
          └────────────── 6. Compare stills side by side with the original, fix, repeat ◄─┘
```

The video is not "played back" in real time. A web page exposes a function `renderFrame(t)` that draws exactly what the picture should look like at time `t` seconds. A Node script calls it for t = 0, 1/30, 2/30, … 78 s, screenshots each frame, and pipes the frames into ffmpeg. Because every frame is a pure function of `t`, rendering is fully deterministic and repeatable.

---

## 2. Tools used

| Tool | Purpose |
|---|---|
| **yt-dlp** (Python) | Download the reference video (1280×720, 30 fps) and its metadata/chapters |
| **ffmpeg** (via `imageio-ffmpeg`) | Extract reference frames, build contact sheets, encode the final MP4 (H.264) |
| **Python + Pillow + NumPy** | Measure letterbox bounds and colours, build comparison montages |
| **Three.js 0.170** | 3D scene graph, cameras, materials, post-processing (bloom) |
| **GLSL shaders** | Fire, brain, head, skyline mosaic, satellite map, end card, compositing, colour grading |
| **HTML canvas 2D** | Procedural textures (windows, shops, billboards, neurons, signs) and all credit typography |
| **Roboto Condensed** (`@fontsource`) | Free condensed typeface standing in for the film's credit font |
| **Playwright-core + Microsoft Edge (headless)** | Run the page on the GPU and capture each frame |
| **Node.js** | Local static server + render driver (`render.mjs`) |

Install (already done in this folder):

```bash
npm install three@0.170.0 playwright-core @fontsource/roboto-condensed
pip install yt-dlp imageio-ffmpeg pillow numpy   # analysis + ffmpeg binary
```

---

## 3. Step 1: Analysing the original

### 3.1 Download and metadata
`yt-dlp` fetched the 720p stream and the info JSON. Key facts: **78 s, 1280×720, 30 fps**, title "Limitless Intro [HD]".

### 3.2 Frame extraction
ffmpeg pulled frames at several densities:

- **1 fps contact sheets** (5×4 tiles with timestamps) for a first overview of all 78 s.
- **3 fps contact sheets** (6×5 tiles) to time every transition and every credit to about ±0.17 s.
- **Full-resolution single frames** at key moments (2, 7, 9, 13, 25, 33, 47, 48, 53, 62, 66, 69, 75 s) to study typography and detail.

```bash
ffmpeg -i video.mp4 -vf "fps=3,scale=256:-1,drawtext=text='%{pts\:hms}':...,tile=6x5" sheet_%02d.png
```

### 3.3 Measurements (NumPy on the full frames)
- **Picture area:** x 38–1241, y 96–591, i.e. **1204×496** inside the 1280×720 frame (about 2.43:1 with black bars all round). The renderer draws exactly this box.
- **Credit text colour:** about RGB (219, 209, 187), a warm cream.
- **End-card background:** about RGB (210, 199, 168).
- **Credit geometry:** "ANDREW HOWARD" spans about 472 px wide, names sit on a baseline near y ≈ 520, and role lines are about 0.64× the name size.
- **"DIRECTED BY NEIL BURGER":** dark text, regular weight, baseline y ≈ 377, centred near x ≈ 652.

### 3.4 Scene-by-scene breakdown (the "shot list")

| Time (s) | What happens in the original | Built as |
|---|---|---|
| 0–4.6 | Looking straight down into a night-time skyscraper canyon, descending | `city.js`: top-down camera dive |
| 4.6–9.4 | Skims a taxi roof, camera rolls ~90° and swoops down to street level; letters fly in | `city.js`: swoop path + 3D letters |
| 9–12 | **LIMITLESS** title sits over the avenue, then fades | `city.js`: extruded letters |
| 12–27 | Riding fast through traffic: taxis, white van, police car, red tail-light bokeh | `city.js`: traffic + glow/bokeh points |
| 27–36 | Sidewalk: shopfronts, scaffolding tunnel, pedestrians | `city.js`: shops, scaffolding, crowds |
| 36–40 | Darker street, silhouettes | `city.js`: "dark zone" |
| 40–45 | Times Square-like plaza, billboards, crowds | `city.js`: plaza zone |
| 45–47.4 | Push into a billboard showing a skyline | `city.js` billboard textured live from `skyhead.js` |
| 47–49.5 | Skyline windows → mosaic in the shape of a head → MRI-style head → zoom into the brain | `skyhead.js` |
| 49–64 | Fiery brain tissue, dark voids, glowing neurons, a brain inside a cell body, a brain in a glass orb | `neuro.js` |
| 63–73.5 | Orb reveals an orange map → turns into a satellite view → zoom down to a white rooftop | `map.js` |
| 73.3–78 | White-out → cream "Directed by" card → sky with a building corner | `endcard.js` |

All 20 credit cards and their in/out times were transcribed into `src/credits.js`.

---

## 4. Step 2: Building the scenes

### 4.1 Project layout

```
videogen/
├── render.mjs          # static server + headless browser + ffmpeg driver
├── src/
│   ├── index.html      # 1280×720 page: WebGL canvas in the picture box + 2D overlay canvas
│   ├── main.js         # timeline, motion blur, crossfades, bloom, colour grade, credits
│   ├── util.js         # seeded RNG, easing, splines, canvas-texture helper
│   ├── glsl.js         # shared shader code: noise, fbm, SDFs, brain/head drawing
│   ├── city.js         # 0–47.4 s   procedural night city
│   ├── skyhead.js      # 47–49.5 s  skyline → head mosaic → MRI head
│   ├── neuro.js        # 49–64 s    fire, neurons, brain-in-soma, brain orb
│   ├── map.js          # 63–73.8 s  procedural satellite map with infinite zoom
│   ├── endcard.js      # 73.3–78 s  cream card + sky
│   └── credits.js      # credit list, timing and typography
└── limitless_intro_recreation.mp4
```

Every random choice goes through a **seeded RNG** (`mulberry32`), so the city, traffic, neurons, etc. come out identical on every run.

### 4.2 The procedural city (`city.js`)

**Camera path.** The camera path is the backbone of the shot.
- **0–9.4 s:** keyframed height (interpolated in log space for a smooth exponential dive), z, pitch and roll, using Catmull-Rom/Hermite splines. Roll goes 0° → −85° → 0° to reproduce the original's barrel-roll swoop.
- **After 9.4 s:** forward motion is defined by a **speed function**, integrated numerically into a position table at 1 ms steps:
  - base cruising speed (11 m/s on the road, ~4.6 m/s on the sidewalk, ~5 m/s in the plaza);
  - Gaussian **speed bursts** at each scene change (15.2, 18.2, 21.2 … 42.6 s). Each burst jumps 18–55 m in about 0.2 s; with motion blur this gives the "whip-zoom" transitions of the original.
- **Lateral and height moves:** the camera moves from the road (x = 0) to the right sidewalk (x = 12.8) at 27.3 s, then into the plaza at 39.7 s. A small sinusoidal yaw/roll sway adds a hand-held feel.
- **45.3–47.36 s:** the camera blends into a `lookAt` toward the skyline billboard and stops at the exact distance where the board fills the frame:

  d = h / (2·tan(fov/2))

**World layout.** One avenue runs along −z, 22 m of road with 6 m sidewalks, and cross streets every 80 m. World **zones** (sidewalk, scaffolding, dark street, plaza) are derived from the camera table, e.g. `Z_SCAF0 = zAt(30.32)`, so each set piece appears exactly when its credits are on screen.

**Buildings.** Lots of 7–22 m are packed along every block, with heights that depend on the zone: towers in the opening, 4–8 storey tenements along the sidewalk, tall in the plaza. All walls are generated into one merged geometry per facade style (5 draw calls for hundreds of buildings).
- Facade textures are drawn on canvas: a 16×32 grid of windows, randomly lit in warm, white, cool or fluorescent tones, with blinds and silhouettes.
- Each texture has a colour map and an **emissive map**, so lit windows glow at night. The UVs are scaled per face, so a window is always 2.4 × 3.4 m, with random offsets for variety.

**Storefronts, signs, billboards.** Generated as canvas texture **atlases**, then mapped onto quads:
- 16 shop variants (lit interiors, shelves of goods, sign bands with generic words such as "DELI" and "PHARMACY", and closed shutters for the dark zone);
- 8 vertical neon blade signs;
- 16 colourful plaza billboards.

**Traffic.** Five car types (sedan, taxi, police, van, SUV) are built from boxes and cylinders with vertex colours.
- Each type is one `InstancedMesh` for the body and one for the emissive lights, so hundreds of cars cost about 10 draw calls.
- Paint colour comes from per-instance colour. A small procedural environment map gives the paint and glass reflections.
- Background cars are given a lane, a starting position and a speed slower than the camera, so we overtake them.
- "Hero" cars (the white van, the taxis ahead, the police car) get their speed solved from two desired positions relative to the camera at two times. That guarantees they sit in frame during their credits while still moving physically. Background cars that would collide with a hero car are removed.

**Pedestrians.** Instanced capsules and heads with dark coat colours walk along the sidewalks, plus a dense crowd in the plaza, with a walking bob. They are kept out of the camera's path.

**Lights, glow and bokeh.** Every light source (street lamps, traffic signals, shop glow, window sparkle, tail lights, taxi roof signs, police light bar) is a point in a custom `THREE.Points` shader:
- The **circle of confusion** is computed per point (`aperture · |1/d − 1/focus|`), so out-of-focus lights grow into soft discs (bokeh) and in-focus lights stay small glows.
- Brightness is divided by the disc area, so the total energy stays constant.
- Distance fog is applied by hand.

This is how the "shallow depth of field, red tail-light bokeh" look is produced without an expensive depth-of-field pass. The 10 nearest street lamps also drive real `PointLight`s that light the cars and the road.

**The LIMITLESS title.** Each letter is drawn on a canvas in bold condensed type. Nine stacked, progressively darker planes give each letter a solid, extruded look.
- The letters are upright in the world and strung along the world X axis, anchored in front of the camera.
- Because the camera is rolled about 90° during the swoop, the word reads vertically on screen, exactly like the original.
- Each letter starts with a random offset and rotation that eases to zero by about 8.6 s, so the word assembles itself. It fades out at 11.3–11.95 s.

### 4.3 Skyline → head mosaic (`skyhead.js`)
A single full-screen fragment shader. Time drives these uniforms:
1. **Skyline:** two layers of building silhouettes from 1-D hashed column heights, with a sky that goes pale (billboard look) → saturated yellow → black.
2. **Windows grid:** the screen is divided into cells, and a cell is a lit window if it lies inside a building and passes a random hash.
3. **Morph to a head:** each cell's brightness is blended from "lit window" to the brightness of an **MRI-style head drawn with signed-distance functions** (SDFs), sampled at the cell centre. The skyline's windows therefore reorganise into a head made of lights.
4. **Resolve:** the cell size shrinks about 14× and then cross-fades to the sharp head image.
5. **Zoom:** exponential zoom toward the brain's centre.

The head and brain shapes in `glsl.js` are unions of ellipse and box SDFs (skull, face, jaw, nose, lips, neck, cerebrum, cerebellum, brain stem) blended with smooth-min. The brain's folds (gyri) are **contour lines of domain-warped fractal noise**: `fract(fbm(warped p) * 7)` thresholded into thin dark lines.

The same shader also renders *into a texture* that the city's billboard displays. The board you zoom into therefore already shows the first frame of this scene, which makes the hand-off seamless.

### 4.4 Fire, neurons and the brain orb (`neuro.js`)
- **Infinite-zoom fire.** A shader plane is fixed in front of the camera. It uses an "infinite zoom" fractal noise: seven noise octaves whose screen frequency is `2^(j − zoom)`, each weighted by a smooth window, so octaves fade in at one end and out at the other as `zoom` grows. You can zoom forever without the detail running out.
- **Colouring.** Two levels of domain warping are mapped through a colour ramp (black → dark red → red → orange → yellow → white).
- **Timed controls.** Uniforms bring in dark voids (50–52 s), smooth the red, and add tiny bright "cells".
- **Neurons.** Seven sprite textures are drawn on canvas: a glossy cell body (radial gradient) plus 5–8 dendrites grown by a recursive random-walk branching algorithm, with tapering width and a glow. About 100 of them are scattered in two clusters along the camera's path, and they fade with distance into the red.
- **Brain in the cell body (55.6 s).** A large "hero" neuron sits on the camera path, and its cell body carries a disc drawn with the brain shader. The camera flies into it and through it.
- **Brain orb (61–64 s).** A sphere shader shows a brain behind a glass rim with a highlight. From 62.6 s the map scene is rendered into a texture, and the orb samples it **in screen space**. When the orb fills the frame, its contents are pixel-identical to the full-screen map, so the cut is invisible.

### 4.5 Satellite map with infinite zoom (`map.js`)
A single full-screen shader where each pixel is converted to **world metres**: `p = centre + rotate(θ) · screenPos · scale`. The zoom is a log-space spline from 60 km of view height down to about 20 m.

- **Coastlines (signed distance, + = land).** An elongated island with a varying half-width (Manhattan-like), a wide river to the west and a narrower one to the east, a bay to the south, two small islands, meandering inland rivers, an outer bay and an ocean edge. Fractal noise roughens every shoreline, and rectangular **piers** are cut along the main shores.
- **Street grid.** On the island, a regular grid is used (long blocks of 262 × 80 m, 30 m avenues, 18 m streets). Elsewhere, noise-distorted "neighbourhood" cells each pick a random grid angle and block size.
- **Lots and roofs.**
  - **Lots:** blocks are subdivided into lots, each with a hashed height and a roof material (tar, gravel, concrete, white membrane, beige). Lot edges are drawn as parapet lines, and small rooftop units appear at close range.
  - **Parks:** a large central park and some random green blocks.
  - **Street detail:** sidewalks, plus cars (including yellow cabs) in the streets once each car is a few pixels wide.
- **Shadows.** Five samples are taken toward the sun. If a taller lot is found closer than its height allows, the pixel is shadowed, so buildings cast real shadows that depend on height.
- **Level of detail and anti-aliasing.** Each feature fades by its size in *pixels* (`px = metres per pixel`):
  - far away: a noise texture that reads as dense city fabric;
  - mid zoom: blocks with anti-aliased streets;
  - closer: individual lots and shadows;
  - closest: rooftop units and cars.

  This stops the image shimmering at any zoom level.
- **Colour.** An "orange" uniform maps the image into a fiery palette while it is seen through the brain orb, then releases it to natural colours (64.3–65.5 s). A "white" uniform whites out the rooftop at 72.9–73.6 s.

### 4.6 End card (`endcard.js`)
A cream colour matched to the measured RGB, with subtle fractal-noise mottling and a faint vignette. From 76.9 s it blends to a grey-blue sky with a rotated rectangle (the building corner) sliding in at the bottom-left, like the source's final frames.

### 4.7 Credits (`credits.js`)
Drawn every frame on a 2D canvas overlay, clipped to the picture box.
- **Calibration:** at start-up the font size is set so that "ANDREW HOWARD" measures 472 px, matching the original. Role lines are 0.64× the name size.
- **Layout:** blocks are laid out bottom-up from a fixed baseline, with measured line pitch and role-to-name gap.
- **Look:** a soft dark drop shadow, a brown offset copy for a shallow extruded edge, and a vertical cream gradient on the face of the letters.
- **Motion:** each card fades in and out over about 0.24 s, cross-fading with the next one. It slowly scales 0.95 → 1.08 during its life, imitating the original's camera push.
- **Final card:** "DIRECTED BY" small and "NEIL BURGER" large, dark ink, regular weight and wide letter spacing, positioned on the measured baseline.

---

## 5. Step 3: Compositing and the "film look" (`main.js`)

For every output frame at time `t`:

1. **Timeline crossfades.** `layers(t)` returns which scene modules are visible and their weights, e.g. the city fades into the skyline at 47.22–47.38 s, neuro → map at 63.85–64.25 s, and map → end card at 73.3–73.75 s.
2. **Motion blur by sub-frame accumulation.** The frame is rendered **6 times** at times spread across a 180° shutter (1/60 s). Each render goes to a 4× MSAA half-float target and is added into an accumulation buffer with weight `layerWeight / 6`. Fast camera bursts therefore smear naturally, like a real camera.
3. **Bloom.** Three.js `UnrealBloomPass` (strength and threshold set per scene) makes lights, neon and fire glow.
4. **Colour grade** (a custom shader):
   - exposure, then a blend of linear and ACES filmic tone mapping;
   - conversion to sRGB;
   - saturation and contrast;
   - **teal shadows / orange highlights** split-toning (the film's signature grade);
   - vignette;
   - **film grain** that changes every frame.

   Each scene supplies its own grade settings, and they are cross-blended with the layer weights. The city is moody teal/orange, the brain is saturated and hot, the end card is ungraded.
5. **Credits** are drawn on top.

---

## 6. Step 4 and 5: Rendering to MP4 (`render.mjs`)

1. Start a tiny static HTTP server on the project folder (ES modules and fonts need HTTP, not `file://`).
2. Launch **Microsoft Edge headless** through Playwright with GPU flags (`--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`), so WebGL runs on the real GPU (Intel Iris Xe here).
3. Load `src/index.html?sub=6`. Wait for fonts, textures and geometry to be built (`window.ready`).
4. For each frame `i` in 0…2339, call `renderFrame(i/30)` in the page, then take a 1280×720 PNG **screenshot**. It includes the WebGL canvas, the black bars and the credits overlay.
5. Stream each PNG straight into **ffmpeg** (`-f image2pipe`), which encodes **H.264, CRF 15, yuv420p, faststart**.

Commands:

```bash
# Full video (≈25 min on this laptop)
node render.mjs --video limitless_intro_recreation.mp4 --ffmpeg "<path to ffmpeg.exe>" --sub 6

# Part of the timeline only
node render.mjs --video part.mp4 --ffmpeg "<ffmpeg>" --from 45 --to 65

# Individual stills for checking (fast; --sub 2 = less motion blur)
node render.mjs --stills 2,9,13,48.4,55.5,70 --out stills --sub 2
```

In this setup the ffmpeg binary lives inside the `imageio-ffmpeg` Python package (`site-packages/imageio_ffmpeg/binaries/ffmpeg-win-x86_64-*.exe`). Any ffmpeg on your PATH works too.

---

## 7. Step 6: The iteration loop (how it was tuned)

The look was not right first time. The loop was:

1. Render 10–25 **stills** at chosen timestamps.
2. Build a **montage** with Pillow, and later a **side-by-side contact sheet** (original | recreation, every 2 s) with ffmpeg `hstack` + `tile`.
3. Compare with the reference and fix the biggest problems first.

Problems found and fixed along the way:

| Problem seen in stills | Cause | Fix |
|---|---|---|
| Street scenes blown out to beige | Point lights 10× too strong; bokeh discs too big and too bright; bloom too strong | Rebalanced light intensities, aperture, minimum disc brightness, bloom threshold, exposure |
| Streets looked empty | Shop and billboard quads were wound the wrong way, so their back faces were culled | Reversed vertex order for those quads |
| Title too small and hidden behind the van | Letters depth-tested against the scene | Larger cap height; letters drawn on top |
| Letters invisible during the swoop | Anchored where the camera of 9.4 s would look | Re-anchored in front of the *current* camera, upright in world space, so they read vertically while rolled |
| Brain section washed to white | Additive neuron sprites plus too-bright fire ramp | Normal blending, darker ramp, lower exposure |
| Head mosaic showed only an outline | Brain folds sampled at mosaic cell size became solid | Sample the head at fine detail inside each cell |
| Map completely black | Sign error made the "ocean" term flood all land | Fixed the inequality |
| Map flat grey at mid zoom; glowing disk | Detail faded in too late; a target-roof highlight bloomed | Earlier, anti-aliased street detail, city-fabric noise, removed the highlight |

---

## 8. What is (and is not) an exact match

- **Matches closely:** frame and letterbox geometry, the full credit list and its timing, credit layout and fades, end-card colour and layout, scene order and transition times, the colour palette of each section, the continuous-zoom structure, and the flying title.
- **Stylized by necessity:** the original's city, people and satellite imagery are live-action and photoreal CG. With code alone and no generative models, these are procedural stand-ins: box-built cars and buildings, capsule pedestrians, and a made-up Manhattan-like map.
- **Font:** the film uses a commercial condensed typeface. Roboto Condensed is the closest free substitute, so letter shapes differ slightly.
- **No audio** yet.

---

## 9. How to change things

| Want to change… | Edit |
|---|---|
| Credit names, timing, size | `src/credits.js`: the `CREDITS` array and the `NAME`/`ROLE` calibration |
| Camera speed or burst timing in the city | `src/city.js`: `vel()` and the `BURSTS` list; swoop keyframes in `SW` |
| City density, colours, lights | `src/city.js`: `build()`, `facadeTextures()`, light intensities |
| Brain/fire colours, zoom speed | `src/neuro.js`: `ramp()` and `F.uZoom` in `set()` |
| Map zoom path or geography | `src/map.js`: the `ZOOM` keys, `landDist()`, `gridFrame()` |
| Scene cross-fade times | `src/main.js`: `layers()` |
| Overall grade (contrast, teal/orange, grain) | each module's `this.grade` object, and the grade shader in `main.js` |
| Motion-blur quality vs speed | `--sub N` on the render command (6 = final, 2 = quick previews) |

To make a **different** video with the same method, keep `render.mjs`, `main.js` (compositor and grade) and `util.js`, and replace the scene modules. Each scene only needs a `render(renderer, t, target)` method and a `grade` object, plus an entry in `layers()`.
