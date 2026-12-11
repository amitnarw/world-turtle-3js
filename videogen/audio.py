"""Synthesized film sound for the videogen 20-25 s slice (local t = abs t - 20):

score hits at the credit changes (TOMAS ARANA 1.2 s, stacked names 4.2 s), whip-burst

whoosh at 21.2, police siren swell/pull-away doppler. NumPy only, two-pass loudnorm.

Two-pass ffmpeg loudnorm to -14 LUFS / -1.5 dBTP.  Output: renders/audio-master.wav

Usage: python audio.py [out.wav]"""

import json, subprocess, sys, wave

import numpy as np



SR = 48000

DUR = 5.0

N = int(SR * DUR)

t = np.arange(N) / SR

rng = np.random.default_rng(11)



def smoothstep(a, b, x):

    u = np.clip((x - a) / (b - a), 0, 1)

    return u * u * (3 - 2 * u)



def fft_filter(x, kind, fc, fc2=None):

    """Zero-phase spectral shaping on mono signal."""

    X = np.fft.rfft(x)

    f = np.fft.rfftfreq(len(x), 1 / SR)

    if kind == 'low':

        H = 1 / (1 + (f / fc) ** 4)

    elif kind == 'high':

        H = 1 / (1 + (fc / np.maximum(f, 1)) ** 4)

    elif kind == 'band':

        H = (1 / (1 + (fc / np.maximum(f, 1)) ** 4)) * (1 / (1 + (f / fc2) ** 4))

    elif kind == 'pink':

        H = 1 / np.sqrt(np.maximum(f, 20) / 20)

    else:

        H = np.ones_like(f)

    return np.fft.irfft(X * H, len(x))



def stereo(mono, pan_l=1.0, pan_r=1.0):

    return np.stack([mono * pan_l, mono * pan_r])



def saw(freq, detune=1.0):

    x = np.zeros(N)

    for k in range(1, 9):

        x += np.sin(2 * np.pi * freq * detune * k * t) / k

    return x



# ---------------------------------------------------------------- score

score = np.zeros((2, N))

pad_env = 0.55 + 0.45 * smoothstep(0.2, 1.4, t)

pad_env *= 1 + 0.5 * np.exp(-((t - 4.3) ** 2) / (2 * 0.8 ** 2))  # swell under stacked credit

pad_env *= 1 - 0.25 * smoothstep(4.4, 5.0, t)

for freq in [55.0, 110.0, 164.81, 220.0, 246.94]:  # Am(add9) objects: A E A B + sub root

    for ch, det in [(0, 1.003), (1, 0.997)]:

        score[ch] += fft_filter(saw(freq, det), 'low', 700) * pad_env * (0.05 if freq > 100 else 0.09)

# heartbeat bass pulse every 0.5 s from 0.3 s

for start in np.arange(0.3, 5.0, 0.5):

    idx = (t >= start) & (t < start + 0.4)

    tt = t[idx] - start

    f = 53 * np.exp(-tt * 2.2) + 38

    ph = np.cumsum(2 * np.pi * f) / SR

    env = np.exp(-tt * 9) * 0.5

    score[0, idx] += np.sin(ph) * env

    score[1, idx] += np.sin(ph) * env

# credit-hit thumps at card changes: gentle entry, TOMAS ARANA (abs 21.2), stacked names (abs 24.2)

for start, gain in [(0.15, 0.3), (1.2, 0.5), (4.2, 0.65)]:

    idx = (t >= start) & (t < start + 0.5)

    tt = t[idx] - start

    ph = np.cumsum(2 * np.pi * (62 * np.exp(-tt * 3) + 40)) / SR

    env = np.exp(-tt * 7) * gain

    score[0, idx] += np.sin(ph) * env + rng.normal(0, 0.12, idx.sum()) * np.exp(-tt * 40) * gain

    score[1, idx] += np.sin(ph) * env + rng.normal(0, 0.12, idx.sum()) * np.exp(-tt * 40) * gain



# ---------------------------------------------------------------- ambience (muffled interior perspective)

noise = rng.normal(0, 1, N)

traffic = fft_filter(fft_filter(noise, 'pink', 0), 'low', 650)

traffic *= 0.30 * (0.85 + 0.3 * np.sin(2 * np.pi * 0.13 * t + 1.3))

amb = stereo(traffic)

spray_src = rng.normal(0, 1, N)

spray = fft_filter(spray_src, 'band', 1200, 3200) * 0.05 * (0.7 + 0.3 * np.sin(2 * np.pi * 0.21 * t))

amb += stereo(spray)

rain_src = rng.normal(0, 1, N)

rain = fft_filter(rain_src, 'high', 4500)

burst = np.convolve(rng.random(N // 4800 + 2), np.ones(4800) / 4800)

burst = np.repeat(burst[:N // 4800 + 1], 4800)[:N]

amb += stereo(rain * 0.012 * (0.4 + burst))



# ---------------------------------------------------------------- events

# glass-crossing whoosh at the police rear-window entry (abs 22.41 = local 2.41 s), panning L->R

whoosh_src = rng.normal(0, 1, N)

whoosh_env = np.exp(-((t - 2.41) ** 2) / (2 * 0.24 ** 2))

whoosh = fft_filter(whoosh_src * whoosh_env, 'low', 2400) * 0.5

pan = np.clip((t - 2.0) / 0.8, 0, 1)

amb[0] += whoosh * np.cos(pan * np.pi / 2)

amb[1] += whoosh * np.sin(pan * np.pi / 2)

# faint indicator tick every 0.85 s (interior)

for start in np.arange(0.35, 5.0, 0.85):

    idx = (t >= start) & (t < start + 0.05)

    tt = t[idx] - start

    tick = np.sin(2 * np.pi * 1800 * tt) * np.exp(-tt * 130) * 0.05

    amb[0, idx] += tick; amb[1, idx] += tick

# police siren: hero cop ahead after the burst (local 1.55), pulls away — swell, doppler down, fade

siren_t = t - 1.5

freq = 800 + 280 * np.sin(2 * np.pi * 0.28 * np.clip(siren_t, 0, None) - np.pi / 2)

dopp = 1 - 0.06 * smoothstep(2.0, 4.0, t)

freq = freq * dopp

phase = np.cumsum(2 * np.pi * freq) / SR

siren = (np.sin(phase) + 0.3 * np.sin(2 * phase)) * smoothstep(1.5, 2.2, t) * (1 - smoothstep(3.6, 4.4, t)) * 0.10

siren = fft_filter(siren, 'low', 1800)

span = 0.55 + 0.20 * smoothstep(1.5, 3.0, t)  # ahead center-right, drifting right as it pulls away

amb[0] += siren * np.cos(span * np.pi / 2)

amb[1] += siren * np.sin(span * np.pi / 2)



# ---------------------------------------------------------------- mix + fades (match picture fades)

mix = score + amb

fade = smoothstep(0, 0.45, t) * (1 - smoothstep(4.55, 5.0, t))

mix *= fade

peak = np.max(np.abs(mix)) + 1e-9

mix *= 0.85 / peak



out_mix = sys.argv[1] if len(sys.argv) > 1 else 'renders/audio-mix.wav'

import os

os.makedirs(os.path.dirname(out_mix) or '.', exist_ok=True)

pcm = np.clip(mix * 32767, -32768, 32767).astype('<i2')

with wave.open(out_mix, 'wb') as w:

    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)

    w.writeframes(pcm.T.tobytes())

print('wrote', out_mix, 'peak', round(float(peak), 3))



# two-pass loudnorm to -14 LUFS / -1.5 dBTP

def run(cmd):

    r = subprocess.run(cmd, capture_output=True, text=True)

    return r.stderr

err = run(['ffmpeg', '-y', '-i', out_mix, '-af', 'loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json', '-f', 'null', '-'])

jstart = err.rfind('{')

measured = json.loads(err[jstart:err.rfind('}') + 1])

print('measured', measured)

master = out_mix.replace('audio-mix.wav', 'audio-master.wav')

af = (f"loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={measured['input_i']}:measured_TP={measured['input_tp']}"

      f":measured_LRA={measured['input_lra']}:measured_thresh={measured['input_thresh']}:offset={measured['target_offset']}:linear=true")

run(['ffmpeg', '-y', '-i', out_mix, '-af', af, '-ar', '48000', master])

print('master ->', master)

err2 = run(['ffmpeg', '-i', master, '-af', 'loudnorm=print_format=json', '-f', 'null', '-'])

m2 = json.loads(err2[err2.rfind('{'):err2.rfind('}') + 1])

print('final loudnorm check:', {k: m2[k] for k in ('input_i', 'input_tp', 'input_lra')})

