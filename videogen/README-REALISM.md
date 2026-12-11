# Realism pass on the videogen recreation — 20–25 s slice

Deliverable: `limitless-20-25s.mp4` — 1280×720 (picture box 1204×496, matching
the reference), 30 fps, 150 frames / 5.0 s. Renders `src/city.js` t=20–25 with
`sub=6` motion blur, muxed with retimed synthesized audio (`audio.py`,
−13.66 LUFS / −1.47 dBTP) and a mov_text caption track.

## What changed vs. the original videogen (`src/city.js`)

- **Wet road:** road color+roughness pair (puddles smooth, tire-polish tracks,
  cracks, worn paint); instanced elongated reflection streaks under every
  street lamp; per-hero brake-light and police road streaks.
- **Hero vehicles:** the solved heroes in this window were re-timed around the
  21.2/24.2 whip bursts (van looming left at 20.3, police centered at 21.5 and
  pulling away through the Tomas beat, stacked taxi ahead at 24.5) and heroes
  now exit during their burst instead of slabbing past the edges. Taxi/police
  heroes get detail meshes synced in `update()`: checker bands, plate, trunk
  seam, roof-sign frame, antenna, brake-pulse glow; POLICE rear/side lettering,
  light-bar housing, animated red/blue road pools. Paint gets a shared
  roughness-variation map.
- **Cab interior beat:** soft-edged camera-attached foreground (window frame,
  headrest/passenger blobs, blue cast) fading in at 21.9 s and out at 26.8 s,
  so the Tomas/stacked beats read as inside the cab like the reference.
- **Street life:** umbrellas (instanced cone+stick) on ~half the pedestrians.
- **Rebalance (from side-by-side stills):** dimmer shops/signs/zebra, darker
  moody grade (exposure 0.87, contrast 1.16, teal 0.72), focus pull 8→12 m and
  aperture 0.36 across t=20–25.

QA loop used: `node render.mjs --stills ... --sub 2`, then
`python work/montage.py <dir> 20.3,21.5,22.5,24.5` (reference | recreation;
reference downloaded with yt-dlp to `work/`). Six still iterations (v1
baseline → v6).

## Commands

```
npm install
node render.mjs --stills 20.3,21.5,22.5,24.5 --out stills-v6 --sub 2
python work/montage.py stills-v6 20.3,21.5,22.5,24.5 work/compare-v6.png
python audio.py work/audio-mix.wav        # -> work/audio-master.wav
node render.mjs --video work/limitless-20-25-silent.mp4 --from 20 --to 25 --sub 6 --ffmpeg ffmpeg
ffmpeg -y -i work/limitless-20-25-silent.mp4 -i work/audio-master.wav -i work/captions.srt \
  -map 0:v -map 1:a -map 2:s -c:v copy -c:a aac -b:a 320k -c:s mov_text \
  -movflags +faststart limitless-20-25s.mp4
python ..\tools\flashscan.py limitless-20-25s.mp4
```

## Pass-through camera (second pass, same file replaced)

The reference strip (0.2 s steps, `work/strip.py`) shows the camera is
*inside* a car behind the van (20.0–20.8), passes through the van's rear
glass (~20.9), chases the police car filling the frame (21.6–22.4), passes
through its rear window (22.4), rides inside it looking out the windshield
(22.6–23.0), follows a dark sedan (23.4–24.0), passes through its rear glass
(24.2), and ends inside behind the yellow taxi (24.4–25.4). The window was
rebuilt to match:

- Camera `x(t)`/`y(t)` keys (`KX`/`KYF` in `city.js`) ride each hero's axis:
  settle behind it, cross its rear glass, traverse the cabin at seat height,
  exit the windshield, swing to the next car. Heroes re-solved on-axis
  (van lane −1.1, police −0.5, sedan 0.0, taxi ahead −0.3).
- Pass-through cars (`car.pass`) get cabin interiors in their detail groups:
  front/rear seat backs + headrests (camera threads between them), bench,
  dash, mirror, a dim cabin point light, and droplet-textured rear/windshield
  glass planes the camera physically crosses.
- Glass pulse in the grade shader (`main.js`, `GLASS_EV`): radial bulge +
  droplet wobble + slight CA/exposure/bloom lift at each crossing
  (20.85, 22.41, 24.15 entries; 21.08, 22.79, 24.24 exits), tuned subtle.
- Interior soft frame envelope (`ienv` in `City.update`) follows the strip:
  car A → van → brief chase → police → following car → sedan.
- Audio whoosh moved to the police glass entry (abs 22.41 = local 2.41 s);
  master −13.66 LUFS / −1.47 dBTP.

Outside t≈19.8–25.2 the camera path, heroes and grade are the original
videogen's, so `node render.mjs --video full.mp4 --from 0 --to 78 --sub 6
--ffmpeg ffmpeg` still renders the complete recreation (~25 min) with the
pass-through window included.
