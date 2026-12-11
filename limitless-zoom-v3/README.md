# Limitless Intro v3 — max-realism procedural recreation

78 s, 1920×1080, 30 fps, silent. A code-only (three.js/WebGL2, no video model,
no footage) recreation of the *Limitless* (2011) opening-credits sequence,
reverse-engineered from the reference frames: mirrored kaleidoscope aerial
drop → rolled street rush past giant in-scene **LIMITLESS** letters →
taxi-front and police-rear close-ups with integrated credits → through-cab
pass → wet street stacked names → sidewalk commerce with storefront interiors
and articulated pedestrians → Times Square → Jumbotron morphs into a fiery
voronoi-veined brain interior → 3D satellite Manhattan reveal → rooftop dive
into a blown-out sky with the director credit.

Upgrades over v2 (`../limitless-zoom-v2`): procedural HDRI environment lighting
(PMREM) for car paint/glass, extruded-profile vehicles, true depth-of-field
post pass with animated focus pulls, subframe motion-blur accumulation on
street segments, wet-road reflection pools, articulated instanced pedestrians,
storefront interiors with depth, street props + steam, a real 3D top-down
city for the satellite beat, and a cellular brain shader.

## Render

```
pip install playwright numpy pillow   # + Chrome/Edge + ffmpeg on PATH
$env:FILM_ANGLE='d3d11'               # Windows: Vulkan backend had point-sprite artifacts
python -I stills.py 13,22,39,57,70 --w 1280
python -I render.py renders/limitless-intro-v3-1920.mp4 --w 1920 --end 2340 --fps 30 --crf 14 --spp 2
python -I serve.py 8013               # preview: /?w=1280&t=22&play=1
```

Exported film: `renders/limitless-intro-v3-1920.mp4` (2340 frames, 78.0 s,
~0.99 s/frame on the build machine). Verified with ffprobe and the parent
repo's `tools/flashscan.py` (OK; transition flashes at 53.3 s / 67.8 s).

Credit names are placeholders (`textPlane` calls in `main.js`) — replace with
your own. All textures are canvas-generated at runtime; three.js r180 is
referenced from `../web/vendor`.

## Honest limitation

Structure, camera moves, typography placement, colour script, and motion are
matched beat-for-beat to the reference. Surface realism (live-action detail:
real signage typography, pedestrian clothing/faces, wet-street micro-reflections)
cannot be fully matched by procedural generation — the original is composited
RED footage by a 20-person VFX team. This is the closest achievable
photoreal-style recreation in pure code.
