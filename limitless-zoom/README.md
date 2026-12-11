# Limitless — credits-intro homage ("fractal zoom")

A 30-second, 1920×1080, 60 fps, **silent** procedural three.js homage to the
opening-titles sequence of *Limitless* (2011): a continuous impossible zoom —
rooftop drop over a dusk city → street-canyon rush past blade signs,
scaffolding and light trails → **through a chain of taxis** (back window in,
windshield out) → into a Times Square Jumbotron → the ad morphs into a brain
scan → inside a firing neuron network → neurons resolve into a bird's-eye
Manhattan street grid → dive to a rooftop, tilt up to the sky.

This is an original procedural scene inspired by that sequence. It contains no
film footage, actor likenesses, logos, or dialogue. Add your own music/titles
in an editor (suggested credit beats: title card over the final fade at
~29.5 s; any names over the street rush at ~4 s, ~12 s, ~18 s).

## How it reuses the parent repo

Forked from `world-turtle-3js` keeping the engine, replacing the content:

- **Kept:** the deterministic "pure function of frame number" render loop,
  `lib.js`/`post.js` (hand-rolled render targets, bloom/anamorphic streaks/
  ACES/grain), the headless-browser → raw-frames → ffmpeg pipeline
  (`serve.py`, `render.py`, modelled on `tools/serve.py`/`tools/render.py`).
- **Adapted:** `fx.js`-style shutter-streak particles → vehicle light trails;
  instanced scatter → instanced buildings/windows/lamps/pedestrians;
  spline camera clock → PCHIP camera keys in `main.js:pathAt`.
- **Discarded:** turtle/biomes/terrain/black-hole content and the dome
  assumption in `common.js`.
- three.js r180 is referenced from `../web/vendor` (no copy).

## Run / render

```
python -I serve.py 8011            # http://127.0.0.1:8011/?w=1280&t=12&play=1
python -I stills.py 0,10.4,17.7,22,26.5,29.2 --w 1280
python -I render.py renders/limitless-zoom.mp4 --w 1920 --crf 12
```

Needs Python + Playwright (`pip install playwright`), Chrome or Edge, and
ffmpeg on PATH. A recent GPU with WebGL2 is recommended; the scene is far
cheaper per frame than the turtle film (no ray-traced black hole, no
220k-instance vegetation, rendered at spp 1 for the original's crisp look —
the parent repo's shutter-accumulation is intentionally not used here).

On Windows, render with the D3D11 ANGLE backend
(`$env:FILM_ANGLE='d3d11'; python render.py ...`): the Vulkan backend shows
point-sprite crescent artifacts in the brain segment on some drivers.

## Shot list (30 s)

| Time | Beat |
|---|---|
| 0.0–2.5 s | Rooftop drop over the avenue toward the Jumbotron |
| 2.5–9.5 s | Street-level fractal zoom: signs, scaffolding, trails, silhouettes |
| 9.5–14 s | Through three taxis (the third is an emergency vehicle, lights flashing) |
| 14–19 s | Plaza approach; Jumbotron ad morphs to a brain scan; camera enters the screen |
| 19–24.5 s | Inside the brain: neuron tunnel, synaptic connections and pulses |
| 24.5–27 s | Neurons morph into the overhead Manhattan street grid |
| 27–30 s | Dive to the hero rooftop, tilt up to dusk sky, fade to black |
