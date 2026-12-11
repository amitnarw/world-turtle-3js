# Limitless Intro v2 — "fractal zoom" credits homage (built from the reference frames)

A 78-second, 1920×1080, 30 fps, **silent** procedural three.js recreation of the
*Limitless* (2011) opening-credits sequence, reverse-engineered frame-by-frame
from the reference video: mirrored kaleidoscope aerial drop → rolled street
rush with giant in-scene **LIMITLESS** letters → taxi-front close-up with
integrated credit → through cabs → police-car rear credit → wet-street stacked
names → sidewalk commerce → Times Square → screen morphs into a fiery brain
interior → satellite Manhattan reveal → rooftop dive into a blown-out sky with
the director credit.

Everything is code: procedural canvas textures (facades, asphalt, signage,
storefronts, satellite map), modeled vehicles, a domain-warped FBM brain
shader, a mirrored-kaleidoscope + colour-grade post pass, and in-scene
typography. No film footage, no actor likenesses, no video-generation model.
Credit names are placeholders — replace them in `main.js` (`textPlane` calls)
with your own.

## Render

```
pip install playwright numpy pillow   # + Chrome/Edge + ffmpeg on PATH
$env:FILM_ANGLE='d3d11'               # Windows: Vulkan backend showed point-sprite artifacts
python -I stills.py 13,22,57,70 --w 1280
python -I render.py renders/limitless-intro-v2-1920.mp4 --w 1920 --end 2340 --fps 30 --crf 14
python -I serve.py 8013               # preview: /?w=1280&t=22&play=1
```

Exported film: `renders/limitless-intro-v2-1920.mp4` (2340 frames, 78.0 s).
Verified with ffprobe and the parent repo's `tools/flashscan.py`
(OK — transition flashes at 53.3 s and 67.8 s, max 1/second-sustained).

## Honest limitations

This is a faithful *structural/compositional* recreation, not photorealism:
the original composites real RED-camera NYC footage (20-person VFX team,
~9 weeks). Procedural geometry/textures cannot match live-action detail;
the result reads as a stylized neon-city version of the same sequence.
The finale (last 6 s) was re-rendered after a timing fix and spliced
(losslessly, same encoder settings) into the full render.

## Reuse notes (from parent repo)

Kept: deterministic frame→picture clock, hand-rolled render-target/pass
plumbing (`lib.js`), raw-frame POST sink + ffmpeg pipeline (`serve.py`/
`render.py`, modelled on `tools/`). Replaced the heavy multi-pass bloom
post with a single grade pass (mirror/CA/grade/grain/flash) for render
speed. three.js r180 referenced from `../web/vendor`.
