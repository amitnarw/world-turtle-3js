"""Render the 30 s fractal-zoom film: headless Chrome/Edge via Playwright,
raw frames piped into ffmpeg (must be on PATH).
  python render.py OUT.mp4 [--w 1920] [--start 0] [--end 1800] [--crf 12] [--fps 60]
Resumable chunks are not used here (single 30 s film); a partial .part.mp4 is
kept only on success (os.replace)."""
import sys, os, argparse, subprocess, time, traceback
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import serve

ap = argparse.ArgumentParser()
ap.add_argument('out')
ap.add_argument('--w', type=int, default=1920)
ap.add_argument('--start', type=int, default=0)
ap.add_argument('--end', type=int, default=1800)
ap.add_argument('--fps', type=int, default=60)
ap.add_argument('--crf', type=int, default=12)
ap.add_argument('--spp', type=int, default=2)
a = ap.parse_args()

H = a.w * 9 // 16
tmp = a.out + '.part.mp4'
state = {'ff': None, 'n': 0}
def sink(path, data):
    state['ff'].stdin.write(data)
    state['n'] += 1
    if state['n'] % 120 == 0:
        print('[render] frame %d/%d' % (state['n'], a.end - a.start), flush=True)

srv, url = serve.start(sink)
from playwright.sync_api import sync_playwright
cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgba',
       '-s', '%dx%d' % (a.w, H), '-framerate', str(a.fps), '-i', '-',
       '-vf', 'vflip,scale=in_range=full:out_color_matrix=bt709:out_range=tv,format=yuv420p',
       '-c:v', 'libx264', '-preset', 'fast', '-crf', str(a.crf), '-g', str(a.fps), '-bf', '2',
       '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', tmp]
state['ff'] = subprocess.Popen(cmd, stdin=subprocess.PIPE)
t0 = time.time()
try:
    with sync_playwright() as p:
        b, pg = serve.open_film(p, url, a.w, q='spp=%d' % a.spp)
        for f in range(a.start, a.end):
            pg.evaluate("([f, u]) => film.send(f, u)", [f, url + 'frame/%d' % f])
        b.close()
    state['ff'].stdin.close(); state['ff'].wait()
    if state['n'] != a.end - a.start or state['ff'].returncode != 0:
        raise RuntimeError('frames %d != %d, ffmpeg rc %s' % (state['n'], a.end - a.start, state['ff'].returncode))
    os.replace(tmp, a.out)
    print('done %s  %.2f s/frame  total %.0f s' % (a.out, (time.time() - t0) / max(1, state['n']), time.time() - t0), flush=True)
except Exception:
    traceback.print_exc()
    try:
        state['ff'].stdin.close(); state['ff'].kill()
    except Exception:
        pass
    raise
finally:
    srv.shutdown()
