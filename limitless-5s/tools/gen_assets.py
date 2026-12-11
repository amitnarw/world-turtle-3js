"""Offline street assets (pattern ported from ../../tools/terrain.py + scatter.py):
baked road/facade textures with AO and grime baked per texel, and placement
solved against the camera corridor (nothing intrudes on the driven lane).
NumPy + PIL only.  python tools/gen_assets.py  ->  assets/*.png + assets/assets.json"""
import os, json
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
AST = os.path.join(ROOT, 'assets')
os.makedirs(AST, exist_ok=True)
rng = np.random.default_rng(2011)


def soft_blur(img, r):
    return img.filter(ImageFilter.GaussianBlur(r))


def noise_layer(w, h, base, amp, scale=6):
    small = rng.random((h // scale + 2, w // scale + 2)).astype(np.float32)
    im = Image.fromarray((small * 255).astype(np.uint8), 'L').resize((w, h), Image.BICUBIC)
    a = np.asarray(im, np.float32) / 255.0 - 0.5
    return np.clip(base + a * amp, 0, 255)


# ---------------------------------------------------------------- road tile (baked AO, tire polish, cracks, puddles)
def road_tile():
    W = H = 1024
    lum = noise_layer(W, H, 30, 22, 5) + noise_layer(W, H, 0, 14, 2)
    rgb = np.stack([lum * 0.92, lum * 0.98, lum * 1.12], -1)
    im = Image.fromarray(rgb.astype(np.uint8), 'RGB')
    dr = ImageDraw.Draw(im, 'RGBA')
    # tire-polish bands aligned to the four wheel tracks of the driven lanes (tile spans 23 m, repeats x2)
    for (u0, u1) in [(0.210, 0.312), (0.688, 0.790)]:
        for x in range(int(u0 * W), int(u1 * W)):
            k = 1 - abs((x / W - (u0 + u1) / 2) / ((u1 - u0) / 2))
            dr.line([(x, 0), (x, H)], fill=(8, 9, 12, int(70 * max(k, 0))))
    # repair patches + oil stains (baked shadow patches)
    for _ in range(26):
        x, y = rng.random() * W, rng.random() * H
        w, h = 40 + rng.random() * 160, 25 + rng.random() * 90
        dr.rectangle([x, y, x + w, y + h], fill=(10, 11, 14, int(40 + rng.random() * 70)))
    for _ in range(40):
        x, y = rng.random() * W, rng.random() * H
        r = 12 + rng.random() * 55
        dr.ellipse([x - r, y - r * 0.5, x + r, y + r * 0.5], fill=(6, 7, 9, int(50 + rng.random() * 80)))
    # cracks: random walks
    for _ in range(22):
        x, y = rng.random() * W, rng.random() * H
        pts = [(x, y)]
        for _i in range(14):
            x += (rng.random() - 0.5) * 90; y += (rng.random() - 0.5) * 90
            pts.append((x, y))
        dr.line(pts, fill=(5, 6, 8, 150), width=2)
    im = soft_blur(im, 0.8)
    # puddles: reflective patches composited after a blur pass (wet sheen, baked)
    pud = Image.new('RGB', (W, H), (0, 0, 0))
    dp = ImageDraw.Draw(pud)
    for _ in range(16):
        x, y = rng.random() * W, rng.random() * H
        rw, rh = 50 + rng.random() * 170, 22 + rng.random() * 70
        v = int(34 + rng.random() * 38)
        dp.ellipse([x - rw, y - rh, x + rw, y + rh], fill=(int(v * 0.75), int(v * 0.9), int(v * 1.25)))
    pud = soft_blur(pud, 5)
    arr = np.asarray(im, np.float32)
    parr = np.asarray(pud, np.float32)
    mask = (parr.max(-1, keepdims=True) / 255.0) * 0.42
    out = np.clip(arr * (1 - mask) + parr * mask * 1.35, 0, 255).astype(np.uint8)
    # roughness companion baked into alpha: puddles smooth (dark in alpha = low roughness), asphalt mid
    alpha = np.clip(200 - mask[..., 0] * 260, 40, 220).astype(np.uint8)
    rgba = np.dstack([out, alpha])
    Image.fromarray(rgba, 'RGBA').save(os.path.join(AST, 'road.png'))
    img = Image.fromarray(rgba, 'RGBA')
    img.save(os.path.join(AST, 'road.png'))


# ---------------------------------------------------------------- facade tile (window recess AO packed in alpha)
def facade_tile():
    W = H = 1024
    lum = noise_layer(W, H, 62, 26, 7) + noise_layer(W, H, 0, 12, 2)
    rgb = np.stack([lum * 0.94, lum * 1.0, lum * 1.10], -1)
    ao = np.full((H, W), 235, np.float32)
    im = Image.fromarray(rgb.astype(np.uint8), 'RGB')
    dr = ImageDraw.Draw(im, 'RGBA')
    dao = ImageDraw.Draw(Image.fromarray(ao.astype(np.uint8), 'Lconverter') if False else im, 'RGBA')
    cols, rows = 8, 9
    ao_img = Image.new('L', (W, H), 235)
    da = ImageDraw.Draw(ao_img)
    for cx in range(cols):
        for cy in range(rows):
            x = 14 + cx * (W // cols); y = 14 + cy * (H // rows)
            ww = W // cols - 28; hh = H // rows - 28
            # recess: dark frame + sill shadow = baked AO, also packed into the alpha channel
            dr.rectangle([x - 5, y - 5, x + ww + 5, y + hh + 5], fill=(16, 19, 24, 255))
            dr.rectangle([x - 2, y + hh + 2, x + ww + 2, y + hh + 7], fill=(10, 12, 15, 200))
            da.rectangle([x - 5, y - 5, x + ww + 5, y + hh + 5], fill=110)
            r = rng.random()
            if r < 0.30:
                warm = rng.random() < 0.82
                c = (168, 118, 66) if warm else (104, 126, 148)
                c = tuple(int(v * (0.45 + rng.random() * 0.4)) for v in c)
                dr.rectangle([x, y, x + ww, y + hh], fill=c + (255,))
                if rng.random() < 0.5:  # blinds
                    dr.rectangle([x, y, x + ww, y + hh * (0.3 + rng.random() * 0.4)], fill=(30, 30, 34, 170))
                da.rectangle([x, y, x + ww, y + hh], fill=180)
            else:
                v = int(26 + rng.random() * 30)
                dr.rectangle([x, y, x + ww, y + hh], fill=(v, int(v * 1.12), int(v * 1.35), 255))
                da.rectangle([x, y, x + ww, y + hh], fill=150)
            dr.line([(x, y), (x + ww, y)], fill=(210, 220, 235, 60), width=2)  # top light edge
    # grime streaks running down from random windows
    for _ in range(60):
        x = rng.random() * W; y = rng.random() * H * 0.7
        ln = 60 + rng.random() * 260
        dr.line([(x, y), (x + (rng.random() - 0.5) * 8, y + ln)], fill=(12, 13, 16, int(50 + rng.random() * 90)), width=int(2 + rng.random() * 5))
        da.line([(x, y), (x, y + ln)], fill=150, width=4)
    rgba = np.dstack([np.asarray(im), np.asarray(ao_img)])
    Image.fromarray(rgba, 'RGBA').save(os.path.join(AST, 'facade.png'))
    print('facade.png written, lit-window fraction ~0.30')


# ---------------------------------------------------------------- placement solved against the camera corridor
def placements():
    B = []
    tints = [0x39424f, 0x424b59, 0x343e4c, 0x3d4450, 0x36424a, 0x454038]
    for side in (-1, 1):
        z = 16.0
        while z > -92:
            seg = 17 + rng.random() * 13
            h = (30 + rng.random() * 22) if z > -40 else (22 + rng.random() * 26)
            thick = 13 + rng.random() * 9
            inner = side * (24.0 + rng.random() * 2.5)
            B.append(dict(side=side, x=float(inner + side * thick / 2), y=float(h / 2), z=float(z - seg / 2),
                          sx=float(thick), sy=float(h), sz=float(seg - 1.5), tint=int(tints[rng.integers(0, len(tints))]),
                          faceX=float(inner), faceH=float(h), cz=float(z - seg / 2), segLen=float(seg)))
            z -= seg
    end = dict(x=0.0, y=24.0, z=-97.0, sx=98.0, sy=48.0, sz=10.0, tint=0x2c3542)
    storefronts = []
    for (sx, sz, v) in [(23.2, -14, 3), (23.2, -32, 5), (23.2, -52, 1), (-23.2, -21, 2), (-23.2, -41, 4), (-23.2, -62, 0)]:
        storefronts.append(dict(x=float(sx), z=float(sz), v=int(v), ry=float(np.pi / 2 if sx < 0 else -np.pi / 2)))
    signs = []
    for i in range(12):
        side = 1 if i % 2 else -1
        # blade faces point along the street (+z toward the cab) on BOTH sides, so traffic reads them unmirrored
        signs.append(dict(x=float(side * 22.6), y=float(6.5 + (i % 4) * 2.2), z=float(-8 - i * 7.5 - (i * 37 % 5)),
                            ry=0.0, v=int(i)))
    lamps = []
    for i in range(11):
        side = 1 if i % 2 == 0 else -1
        lamps.append(dict(x=float(side * 19.6), z=float(-6 - i * 8.5), side=int(side)))
    peds = []
    for i in range(44):
        side = 1 if rng.random() < 0.55 else -1
        lane_x = side * (20.1 + rng.random() * 2.4)   # sidewalk only: corridor (|x| < 17) stays clear
        peds.append(dict(x=float(lane_x), z=float(4 - rng.random() * 84),
                         vz=float((0.45 + rng.random() * 0.6) * (1 if rng.random() < 0.5 else -1)),
                         ph=float(rng.random() * 7), s=float(0.9 + rng.random() * 0.22)))
    props = [dict(kind='hydrant', x=-20.2, z=-26), dict(kind='hydrant', x=20.2, z=-58),
             dict(kind='newsstand', x=20.6, z=-44), dict(kind='newsstand', x=-20.6, z=-66)]
    for i in range(10):
        side = 1 if i % 2 else -1
        props.append(dict(kind='bag', x=float(side * (19.4 + rng.random() * 2.2)), z=float(-10 - rng.random() * 70)))
    steam = [dict(x=-10.0, z=-24.0), dict(x=9.0, z=-54.0)]
    return dict(buildings=B, endFacade=end, storefronts=storefronts, signs=signs, lamps=lamps,
                pedestrians=peds, props=props, steam=steam)


if __name__ == '__main__':
    road_tile()
    facade_tile()
    P = placements()
    bad = [p for p in P['pedestrians'] if abs(p['x']) < 17]
    assert not bad, bad
    json.dump(P, open(os.path.join(AST, 'assets.json'), 'w'), indent=1)
    print('assets.json: %d buildings, %d storefronts, %d signs, %d lamps, %d peds, %d props; corridor clear'
          % (len(P['buildings']), len(P['storefronts']), len(P['signs']), len(P['lamps']),
             len(P['pedestrians']), len(P['props'])))
    print('wrote', sorted(os.listdir(AST)))
