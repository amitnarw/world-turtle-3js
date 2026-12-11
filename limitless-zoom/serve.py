"""Static server for the Limitless-zoom page (this folder) + three.js vendor
from ../web/vendor, with an optional sink for POSTed raw frames.
Run directly: python serve.py 8011  ->  http://127.0.0.1:8011/?t=12&play=1"""
import http.server, os, threading, sys

ROOT = os.path.dirname(os.path.abspath(__file__))
VENDOR = os.path.normpath(os.path.join(ROOT, '..', 'web', 'vendor'))
TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript',
         '.json': 'application/json', '.png': 'image/png', '.css': 'text/css'}


class Handler(http.server.BaseHTTPRequestHandler):
    sink = None
    protocol_version = 'HTTP/1.1'

    def log_message(self, *a):
        pass

    def do_GET(self):
        path = self.path.split('?')[0]
        if path == '/':
            path = '/index.html'
        if path == '/favicon.ico':
            self.send_response(204); self.send_header('Content-Length', '0'); self.end_headers(); return
        if path.startswith('/vendor/'):
            base, rel = VENDOR, path[8:]
        else:
            base, rel = ROOT, path[1:]
        full = os.path.normpath(os.path.join(base, rel))
        if not full.startswith(base) or not os.path.isfile(full):
            self.send_response(404); self.send_header('Content-Length', '0'); self.end_headers(); return
        with open(full, 'rb') as f:
            body = f.read()
        self.send_response(200)
        self.send_header('Content-Type', TYPES.get(os.path.splitext(full)[1], 'application/octet-stream'))
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        n = int(self.headers['Content-Length'])
        data = bytearray(n)
        view = memoryview(data); got = 0
        while got < n:
            r = self.rfile.readinto(view[got:])
            if r == 0:
                break
            got += r
        ok = got == n and self.sink is not None
        if ok:
            self.sink(self.path, data)
        self.send_response(200 if ok else 500); self.send_header('Content-Length', '0'); self.end_headers()


def start(sink=None, port=0):
    cls = type('Handler', (Handler,), {'sink': staticmethod(sink) if sink else None})
    s = http.server.ThreadingHTTPServer(('127.0.0.1', port), cls)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s, 'http://127.0.0.1:%d/' % s.server_address[1]


def launch(pw):
    import os as _os
    want = _os.environ.get('FILM_BROWSER')
    angle = _os.environ.get('FILM_ANGLE', 'vulkan')
    args = ['--ignore-gpu-blocklist', '--disable-background-timer-throttling',
            '--disable-renderer-backgrounding', '--force-color-profile=srgb']
    if angle != 'default':
        args += ['--use-angle=' + angle]
    if angle == 'vulkan':
        args += ['--enable-features=Vulkan']
    for chan in ([want] if want else ['msedge', 'chrome', 'chromium']):
        try:
            return pw.chromium.launch(channel=None if chan == 'chromium' else chan, headless=True, args=args)
        except Exception as e:
            last = e
    raise SystemExit('no browser could be started (%s). Install Chrome or Edge, or: playwright install chromium' % str(last).splitlines()[0])


def open_film(pw, url, w, log=True, q=''):
    b = launch(pw)
    pg = b.new_page(viewport={'width': 960, 'height': 540})
    pg.on('console', lambda m: print('[page]', m.text[:2600]) if log and m.type in ('error', 'warning') else None)
    pg.on('pageerror', lambda e: print('[pageerror]', str(e)[:2000]))
    pg.goto(url + '?w=%d' % w + (('&' + q) if q else ''))
    pg.wait_for_function('window.film || window.filmError || document.querySelector("canvas") && window.filmReady', timeout=120000)
    err = pg.evaluate('window.filmError || null')
    if err:
        raise SystemExit('page failed: ' + err)
    return b, pg


if __name__ == '__main__':
    s, url = start(port=int(sys.argv[1]) if len(sys.argv) > 1 else 8011)
    print(url, flush=True)
    try:
        threading.Event().wait()
    except KeyboardInterrupt:
        pass
