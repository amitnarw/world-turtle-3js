# Limitless — 5-second cab shot, rebuilt on the original repo's systems

A 5-second, 1920×1080, 24 fps, 2.39:1-scope recreation of ONE segment of the
*Limitless* (2011) opening credits (the reference's 20–25s), rebuilt by porting
the systems of the original `world-turtle-3js` repo (`../web`, `../tools`)
rather than approximating them:

- **Solved timeline** — `tools/timeline.py` (120 Hz, Pchip keys, Gaussian
  easing, clearance checks so the cab never enters the taxi ahead, aim/roll
  smoothing, FOV/focus/exposure/police scalars) → `beats.json`, read by
  `clock.js` (pattern from `../web/timeline.py` + `../web/clock.js`).
- **Offline assets** — `tools/gen_assets.py`: baked road/facade textures
  (tire polish, cracks, puddles, window-recess AO packed per texel) and
  placement solved against the camera corridor (pedestrians/props never
  intrude on the driven lane) → `assets/`. `beats.json` and `assets/` are
  generated files (gitignored, like the original's) — regenerate below.
- **Renderer** — `main.js` follows `../web/main.js`: reversed depth buffer,
  texel-snapped shadow fit (`fitShadow`), **1/125 shutter with Halton-jitter
  subframe accumulation and adaptive spp by measured motion**, one shadow
  update per frame, projection-jitter per sample.
- **Air** — `air.js` ports `../web/air.js`: half-res raymarched volume
  (48 steps, jittered march, transmittance) with depth-aware composite;
  density/light models are the street's (night haze, steam vents, police tint).
- **FX** — `fx.js` ports `../web/fx.js`: particles drawn as shutter streaks
  (tire spray at the hero cars' wheels, steam at vents, faint drizzle that
  fades out near the lens).
- **Post** — `post.js` is the original `../web/post.js` verbatim: 7-mip HDR
  bloom, anamorphic streaks, smear pass, **wet-lens droplet refraction**
  (the rain-on-windshield), ACES, radial CA, grain + dither, vignette.
  DOF with focus pull sits just before it (reconstructed through invVP).

## Staging (reference beats, checked against stills before rendering)

1. **0–2s** — dark SUV rear close on the left, pulling away; single-name
   credit over the street (placeholder `JANE DOE`).
2. **2–3.4s** — inside-cab view: taxi ahead filling the windshield (checker
   band, lit roof sign, brake-light pool), queue beyond it, police glow
   pulsing ahead-right; second single-name credit (`JOHN SMITH`).
3. **3.4–5s** — taxi still centred as the cab creeps forward; stacked names
   over the street (`STARRING / ALEX CARTER / SAM REYES / JORDAN LEE`).

The street is enclosed — side buildings plus a closing facade across the end
at ~92 m — so there is no sky sightline and no jumbotron (both were tells in
the previous version). Interior foreground is thin, near-black trim at the
frame edges (pillars, dash edge, mirror, headrest tops), blurred by the
focus pull (focus 6.5 m → 12 m; interior at ~1 m stays soft throughout).
Credit names are placeholders in the `overlayCredit(...)` calls in `main.js`.

## Sound (100% synthesized, `audio.py`, NumPy only)

Score hits synced to the credit changes, muffled interior traffic bed, tire
spray, rain patter, SUV pass whoosh panned L→R, indicator ticks, police
siren wail with doppler fall held to the right (the cop is ahead-right).
Two-pass loudnorm master: **−13.84 LUFS integrated, −1.51 dBTP**
(`renders/audio-master.wav`). Delivery: H.264 + AAC 320k + mov_text
sound-description subtitle track, faststart. Flashscan: OK.

Deliverable: `renders/limitless-5s-full-experience.mp4` (5.0 s, 120 frames).
Silent picture master: `renders/limitless-5s-1920.mp4`.

## Regenerate / re-render

```
pip install playwright numpy pillow   # + Chrome/Edge + ffmpeg on PATH
python tools/timeline.py              # -> beats.json (120 Hz solved clock)
python tools/gen_assets.py            # -> assets/*.png + assets/assets.json
$env:FILM_ANGLE='d3d11'
python -I stills.py 0.3,1.5,2.8,4.6 --w 1280
python -I render.py renders/limitless-5s-1920.mp4 --w 1920 --end 120 --fps 24 --crf 14 --spp 4
python -I audio.py renders/audio-mix.wav
python -I serve.py 8013               # preview: /?w=1280&t=2&play=1
```

QA overrides: `?expo=`, `?wet=`, `?bloom=`, `?streak=` multiply the solved
look scalars. Camera/vehicle/focus keys live in `tools/timeline.py`; look
staging (shadows, accumulation, post uniforms) in `main.js`.
