# Continue on another laptop

This repo contains the original `world-turtle-3js` project (`web/`, `tools/`)
plus several *Limitless* (2011) intro recreations built on top of it. The
current/best version is `videogen/` (5s pass-through slice, final MP4
committed). `limitless-5s/` is the earlier ported-systems version (final MP4
committed). `limitless-zoom*` are superseded experiments, kept for reference.

## Setup (per machine)

- Git, Node.js 20+, Python 3.11+, ffmpeg on PATH, Microsoft Edge (videogen
  renderer hardcodes the Edge path in `videogen/render.mjs`).
- Python: `pip install playwright numpy pillow yt-dlp`
- videogen deps: `cd videogen && npm install`
- No `node_modules/`, stills, intermediate renders, generated assets, or the
  reference video are in git (all regenerable; see below).

## videogen/ — current version

```
cd videogen
npm install
node render.mjs --stills 20.3,21.5,22.5,24.5 --out stills --sub 2
python work/montage.py stills 20.3,21.5,22.5,24.5   # needs work/reference.* (see below)
python audio.py work/audio-mix.wav                  # -> work/audio-master.wav
node render.mjs --video work/limitless-20-25-silent.mp4 --from 20 --to 25 --sub 6 --ffmpeg ffmpeg
```

Full 78s: `--from 0 --to 78` (~25 min). Details: `videogen/PROCESS.md`
(original method) and `videogen/README-REALISM.md` (realism + pass-through
camera passes, QA loop). Reference video for side-by-side QA (not in git):
`yt-dlp -f "bv[height<=720]+ba/b[height<=720]/b" -o work/reference.mp4 "https://www.youtube.com/watch?v=uy_NJjRT3zk"`
then rename the merged `.mkv` output is fine — `work/montage.py` globs it.

## limitless-5s/ — earlier ported version

Generated files (`beats.json` is committed; `assets/` is not):

```
cd limitless-5s
python tools/gen_assets.py        # -> assets/ (road/facade textures + placement)
$env:FILM_ANGLE='d3d11'           # Windows headless GPU rendering
python -I stills.py 0.3,1.5,2.8,4.6 --w 1280
python -I render.py renders/limitless-5s-1920.mp4 --w 1920 --end 120 --fps 24 --crf 14 --spp 4
```

Details: `limitless-5s/README.md`.

## limitless-zoom/, limitless-zoom-v2/, limitless-zoom-v3/

Superseded 30s/78s attempts (v3 is the most complete of the three). Sources
only in git; renders/stills regenerate with each folder's `render.py` /
`stills.py` (`$env:FILM_ANGLE='d3d11'` on Windows).

## QA

- `python tools/flashscan.py <video.mp4>` — broadcast flash check.
- Side-by-side montages are the main visual gate (see videogen README).
