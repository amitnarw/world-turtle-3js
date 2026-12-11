"""Render chosen moments to PNG stills through the real page (Playwright fallback;
primary QA path is the web-mcp browser).  python stills.py 0,6.2,18.5,22,27 --w 1280"""
import argparse, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import serve
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser()
ap.add_argument('times')
ap.add_argument('--w', type=int, default=1280)
ap.add_argument('--out', default='stills')
a = ap.parse_args()
os.makedirs(a.out, exist_ok=True)
srv, url = serve.start()
with sync_playwright() as p:
    b, pg = serve.open_film(p, url, a.w, q='spp=1')
    for ts in a.times.split(','):
        t = float(ts)
        pg.evaluate("(tt) => film.showFrame(Math.round(tt*film.FPS))", t)
        pg.wait_for_timeout(120)
        pg.screenshot(path=os.path.join(a.out, 't%05.1f.png' % t))
        print('still', t, flush=True)
    b.close()
srv.shutdown()
print('done ->', a.out)
