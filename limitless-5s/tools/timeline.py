"""Solved 120 Hz clock for the 5 s cab shot -> beats.json (pattern ported from
../..//tools/timeline.py: Pchip keys, Gaussian easing in time, clearance lift so
the camera never enters a vehicle, aim smoothing, bank roll, FOV/focus keys,
event scalars). NumPy only (no scipy on this machine).  python tools/timeline.py"""
import os, json
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

DUR = 5.0
HZ = 120
t = np.arange(int(round(DUR * HZ)) + 1) / HZ


def pchip(xs, ys):
    """Fritsch-Carlson monotone cubic (same construction as the JS helper in the old main.js)."""
    xs = np.asarray(xs, float); ys = np.asarray(ys, float)
    n = len(xs)
    h = np.diff(xs); d = np.diff(ys) / h
    m = np.zeros(n)
    m[0] = d[0]; m[-1] = d[-1]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] <= 0:
            m[i] = 0.0
        else:
            w1 = 2 * h[i] + h[i - 1]; w2 = h[i] + 2 * h[i - 1]
            m[i] = (w1 + w2) / (w1 / d[i - 1] + w2 / d[i])

    def f(x):
        x = np.asarray(x, float)
        idx = np.clip(np.searchsorted(xs, x) - 1, 0, n - 2)
        hh = h[idx]; u = (x - xs[idx]) / hh
        u2 = u * u; u3 = u2 * u
        return ((2 * u3 - 3 * u2 + 1) * ys[idx] + (u3 - 2 * u2 + u) * hh * m[idx]
                + (-2 * u3 + 3 * u2) * ys[idx + 1] + (u3 - u2) * hh * m[idx + 1])
    return f


def gauss(x, sigma_samples, axis=0):
    if sigma_samples <= 0:
        return x
    r = max(1, int(4 * sigma_samples))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma_samples) ** 2)
    k /= k.sum()
    pad = [(0, 0)] * x.ndim
    pad[axis] = (r, r)
    xp = np.pad(x, pad, mode='edge')
    return np.apply_along_axis(lambda v: np.convolve(v, k, mode='valid'), axis, xp)


def ss(a, b, x):
    u = np.clip((x - a) / (b - a), 0, 1)
    return u * u * (3 - 2 * u)


def smooth_keys(keys, sigma_t=0.16):
    ks = np.array(keys, float)
    out = np.stack([pchip(ks[:, 0], ks[:, i])(t) for i in range(1, ks.shape[1])], -1)
    return gauss(out, sigma_t * HZ, axis=0)


# ---------------------------------------------------------------- camera: slow crawl inside the cab
cam_keys = [  # t, x, y, z  (shot-local: street runs toward -z, camera near origin)
    (0.00, 0.00, 1.35,  0.00),
    (1.25, 0.06, 1.34, -0.55),
    (2.50, 0.15, 1.33, -1.15),
    (3.75, 0.24, 1.32, -1.75),
    (5.00, 0.34, 1.31, -2.40),
]
pos = smooth_keys(cam_keys, 0.20)
# second wider easing pass blended mid-shot, like the original's pos_a/pos_b blend
pos_b = smooth_keys(cam_keys, 0.55)
wide = ss(0.0, 1.2, t) * (1 - ss(3.8, 5.0, t)) * 0.5
pos = pos * (1 - wide[:, None]) + pos_b * wide[:, None]

# ---------------------------------------------------------------- vehicles ahead (creeping queue)
taxi1_keys = [(0, -5.9), (2.5, -7.4), (5, -9.0)]          # hero taxi, rear ~3.5 m ahead at t=0
suv_keys   = [(0, -6.0), (1.0, -9.0), (2.0, -14.0), (3.0, -20.0), (5, -30.0)]  # close left, pulls away
suvx_keys  = [(0, -2.6), (1.2, -3.4), (2.5, -4.2), (5, -5.0)]
taxi2_keys = [(0, -14.5), (5, -17.5)]
sedan_keys = [(0, -19.0), (5, -23.0)]
cop_keys   = [(0, -21.0), (5, -24.0)]

taxi1z = gauss(pchip([k[0] for k in taxi1_keys], [k[1] for k in taxi1_keys])(t), 0.25 * HZ)
suvz   = gauss(pchip([k[0] for k in suv_keys], [k[1] for k in suv_keys])(t), 0.25 * HZ)
suvx   = gauss(pchip([k[0] for k in suvx_keys], [k[1] for k in suvx_keys])(t), 0.25 * HZ)
taxi2z = gauss(pchip([k[0] for k in taxi2_keys], [k[1] for k in taxi2_keys])(t), 0.25 * HZ)
sedanz = gauss(pchip([k[0] for k in sedan_keys], [k[1] for k in sedan_keys])(t), 0.25 * HZ)
copz   = gauss(pchip([k[0] for k in cop_keys], [k[1] for k in cop_keys])(t), 0.25 * HZ)

# clearance lift (the anti-clip pass): never closer than 3.0 m to the taxi's rear / 2.6 m to the SUV's
REAR = 2.45
need = np.maximum(3.0 - (pos[:, 2] - (taxi1z + REAR)), 0.0)
push = np.maximum.accumulate(need)
push = gauss(push, 0.18 * HZ)
taxi1z -= push
gap_taxi = pos[:, 2] - (taxi1z + REAR)
overlap = np.abs(suvx - pos[:, 0]) < 2.4
need_s = np.where(overlap, np.maximum(2.6 - (pos[:, 2] - (suvz + 2.6)), 0.0), 0.0)
push_s = gauss(np.maximum.accumulate(need_s), 0.18 * HZ)
suvz -= push_s
gap_suv = pos[:, 2] - (suvz + 2.6)
print('largest taxi clearance push %.2f m; min gap taxi %.2f m, suv %.2f m' % (push.max(), gap_taxi.min(), gap_suv.min()))

# ---------------------------------------------------------------- aim, bank, quaternions
def nz(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

aim_target = np.array([0.55, 0.95, -42.0])
fwd = nz(aim_target[None, :] - pos)
fwd = nz(gauss(fwd, 0.17 * HZ, axis=0))

yaw = np.unwrap(np.arctan2(fwd[:, 0], -fwd[:, 2]))
yawrate = gauss(np.gradient(yaw, 1 / HZ), 0.3 * HZ)
roll = np.clip(yawrate * 0.55, -0.05, 0.05) + 0.012 * np.sin(t * 0.8) + 0.01 * ss(0, 1.5, t) * (1 - ss(4.2, 5, t))


def quat_from(f, roll_):
    up0 = np.broadcast_to([0., 1., 0.], f.shape)
    r = nz(np.cross(f, up0)); u = np.cross(r, f)
    c, s = np.cos(roll_)[:, None], np.sin(roll_)[:, None]
    r2 = r * c + u * s; u2 = u * c - r * s
    out = np.zeros((len(f), 4))
    for i in range(len(f)):
        m = np.stack([r2[i], u2[i], -f[i]], -1)  # columns x=r, y=u, z=-fwd
        tr = np.trace(m)
        if tr > 0:
            s_ = np.sqrt(tr + 1) * 2
            out[i] = [(m[2, 1] - m[1, 2]) / s_, (m[0, 2] - m[2, 0]) / s_, (m[1, 0] - m[0, 1]) / s_, 0.25 * s_]
        elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
            s_ = np.sqrt(1 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
            out[i] = [0.25 * s_, (m[0, 1] + m[1, 0]) / s_, (m[0, 2] + m[2, 0]) / s_, (m[2, 1] - m[1, 2]) / s_]
        elif m[1, 1] > m[2, 2]:
            s_ = np.sqrt(1 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
            out[i] = [(m[0, 1] + m[1, 0]) / s_, 0.25 * s_, (m[1, 2] + m[2, 1]) / s_, (m[0, 2] - m[2, 0]) / s_]
        else:
            s_ = np.sqrt(1 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
            out[i] = [(m[0, 2] + m[2, 0]) / s_, (m[1, 2] + m[2, 1]) / s_, 0.25 * s_, (m[1, 0] - m[0, 1]) / s_]
    for i in range(1, len(out)):
        if np.dot(out[i], out[i - 1]) < 0:
            out[i] = -out[i]
    return out


quat = quat_from(fwd, roll)
fov = pchip([0, 1.25, 2.5, 3.75, 5], [54, 54.5, 55, 55.5, 56])(t)

# ---------------------------------------------------------------- scalars: focus / exposure / police / shake
focus = gauss(pchip([0, 1.5, 3.0, 5], [6.5, 8.0, 10.0, 12.0])(t), 0.2 * HZ)
dof_near = pchip([0, 5], [30, 26])(t)
dof_far = pchip([0, 5], [12, 10])(t)
expo = pchip([0, 2.5, 5], [1.0, 0.97, 0.95])(t)
bloom = pchip([0, 5], [0.42, 0.46])(t)
wet = pchip([0, 5], [0.34, 0.42])(t)
shake = 0.16 + 0.05 * np.sin(t * 0.9) + 0.10 * np.exp(-((t - 0.7) / 0.3) ** 2) + 0.10 * np.exp(-((t - 3.6) / 0.3) ** 2)
ph = t * 2 * np.pi * 1.6
policeR = gauss(np.clip(0.5 + 0.62 * np.sin(ph), 0, 1), 0.03 * HZ)
policeB = gauss(np.clip(0.5 + 0.62 * np.sin(ph + np.pi), 0, 1), 0.03 * HZ)
speed = np.linalg.norm(np.gradient(pos, 1 / HZ, axis=0), axis=1)
gap = gap_taxi

def rnd(a, n=3):
    return np.round(np.asarray(a, float), n).tolist()


track = dict(camx=rnd(pos[:, 0], 3), camy=rnd(pos[:, 1], 3), camz=rnd(pos[:, 2], 3),
             qx=rnd(quat[:, 0], 6), qy=rnd(quat[:, 1], 6), qz=rnd(quat[:, 2], 6), qw=rnd(quat[:, 3], 6),
             fov=rnd(fov, 2), speed=rnd(speed, 3), focus=rnd(focus, 2), dofNear=rnd(dof_near, 1), dofFar=rnd(dof_far, 1),
             expo=rnd(expo, 3), bloom=rnd(bloom, 3), wet=rnd(wet, 3), shake=rnd(shake, 3),
             policeR=rnd(policeR, 3), policeB=rnd(policeB, 3),
             taxi1z=rnd(taxi1z, 3), taxi1x=rnd(np.full_like(t, 0.55), 3),
             suvz=rnd(suvz, 3), suv_x=rnd(suvx, 3), taxi2z=rnd(taxi2z, 3), sedanz=rnd(sedanz, 3),
             copz=rnd(copz, 3), gap=rnd(gap, 2))

out = dict(dur=DUR, fps=24, n=int(DUR * 24), hz=HZ, t0=0.0, track=track)
os.makedirs(os.path.join(ROOT, 'assets'), exist_ok=True)
json.dump(out, open(os.path.join(ROOT, 'beats.json'), 'w'))
print('wrote beats.json  samples=%d  cam z %.2f -> %.2f  taxi gap %.2f -> %.2f m' %
      (len(t), pos[0, 2], pos[-1, 2], gap[0], gap[-1]))
for q in (0, 1.25, 2.5, 3.75, 5.0):
    i = int(round(q * HZ))
    print('t=%4.2f pos %5.2f %4.2f %6.2f  fov %.0f focus %4.1f taxi_z %6.2f suv_z %6.2f suv_x %5.2f' %
          (q, pos[i, 0], pos[i, 1], pos[i, 2], fov[i], focus[i], taxi1z[i], suvz[i], suvx[i]))
