# Syntezuje efekty dźwiękowe gry (własne, bez zewnętrznych licencji).
import numpy as np, wave, os, subprocess
SR = 32000
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'audio')
os.makedirs(OUT, exist_ok=True)
R = np.random.default_rng(9)

def spec(x, fn):
    X = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); X *= fn(f); return np.fft.irfft(X, len(x))
def lp(x, c, o=4): return spec(x, lambda f: 1 / (1 + (f / c) ** o))
def hp(x, c, o=4): return spec(x, lambda f: 1 / (1 + (c / (f + 1e-3)) ** o))
def bp(x, lo, hi): return hp(lp(x, hi), lo)
def env(n, a, d, curve=2.0):
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-np.maximum(0, t - a) / d * curve / 2); return e
def noise(sec): return R.standard_normal(int(sec * SR))
def tone(freqs, sec, kind='saw'):
    n = int(sec * SR); f = np.interp(np.arange(n), np.linspace(0, n, len(freqs)), freqs); ph = np.cumsum(f) / SR
    return (2 * (ph % 1) - 1) if kind == 'saw' else np.sin(2 * np.pi * ph)
def save(name, x, loop=False):
    x = np.asarray(x, np.float64); x = x / (np.max(np.abs(x)) + 1e-9) * 0.9
    if not loop:
        fade = min(len(x), int(0.02 * SR)); x[-fade:] *= np.linspace(1, 0, fade)
    p = os.path.join(OUT, name + '.wav')
    w = wave.open(p, 'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR); w.writeframes((x * 32767).astype('<i2').tobytes()); w.close()
    o = os.path.join(OUT, name + '.ogg')
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', p, '-c:a', 'libvorbis', '-q:a', '4', o], check=True); os.remove(p)
    print('saved', name)

def formant(x, fs, bw=120):
    return sum(bp(x, f - bw, f + bw) * g for f, g in fs)

# ciężki krok
n = noise(1.6); s = lp(n, 120) * env(len(n), 0.005, 0.5) * 3 + lp(n, 900) * env(len(n), 0.002, 0.08) * 0.6
t = np.arange(len(n)) / SR; s += np.sin(2 * np.pi * (38 - 10 * t) * t) * env(len(n), 0.004, 0.6) * 1.5
save('step', s)

# eksplozje
def explosion(sec, low, seed):
    r = np.random.default_rng(seed); n = r.standard_normal(int(sec * SR)); t = np.arange(len(n)) / SR
    body = lp(n, low) * np.exp(-t / (sec * 0.35)) * 2.5
    crack = hp(n, 1500) * np.exp(-t / 0.05) * 0.8
    mid = bp(n, 200, 2500) * np.exp(-t / (sec * 0.15)) * 0.9
    rumble = lp(r.standard_normal(len(n)), 60) * np.exp(-t / (sec * 0.5)) * 3
    return body + crack + mid + rumble
save('explosion', explosion(3.0, 260, 1))
save('boom_small', explosion(1.2, 600, 2))

# zawalenie budynku – długi grzmot z trzaskami
n = noise(6.0); t = np.arange(len(n)) / SR
e = np.minimum(1, t / 0.4) * np.exp(-np.maximum(0, t - 1.5) / 1.8)
s = lp(n, 90) * 4 * e + bp(n, 300, 3000) * 0.5 * e * (0.5 + 0.5 * np.abs(lp(noise(6.0), 6)) * 3)
for k in range(60):
    i = R.integers(0, int(4.5 * SR)); m = int(0.08 * SR); s[i:i + m] += hp(noise(0.08), 800) * np.exp(-np.arange(m) / SR / 0.015) * R.random() * 1.2
save('collapse', s)
n = noise(1.0); s = bp(n, 150, 4000) * env(len(n), 0.003, 0.25) + lp(n, 120) * env(len(n), 0.005, 0.4) * 2
save('crumble', s)
# szkło
s = np.zeros(int(1.2 * SR))
for k in range(40):
    i = R.integers(0, int(0.6 * SR)); f = R.uniform(2500, 7000); m = int(0.25 * SR); tt = np.arange(m) / SR
    s[i:i + m] += np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.04) * R.random()
s += hp(noise(1.2), 3000) * env(len(s), 0.001, 0.15) * 0.6
save('glass', s)

# ryki potworów
def roar(sec, f0, f1, fs, grit, seed, wob=5.0):
    r = np.random.default_rng(seed); n = int(sec * SR); t = np.arange(n) / SR
    f = np.interp(t, [0, sec * 0.25, sec * 0.7, sec], [f0 * 0.8, f0, f1, f1 * 0.7]) * (1 + 0.03 * np.sin(2 * np.pi * wob * t))
    ph = np.cumsum(f) / SR; src = 2 * (ph % 1) - 1
    src = src * (1 + grit * lp(r.standard_normal(n), 300)) + lp(r.standard_normal(n), 3000) * grit * 0.5
    out = formant(src, fs, 150); e = np.minimum(1, t / 0.15) * np.minimum(1, (sec - t) / 0.6)
    return out * e
save('roar_titan', roar(3.2, 70, 55, [(350, 1.0), (900, 0.7), (2400, 0.3)], 1.2, 1) + lp(noise(3.2), 80) * 0.4 * env(int(3.2 * SR), 0.2, 2.5))
s = roar(2.8, 110, 80, [(500, 1.0), (1500, 0.8), (3200, 0.5)], 0.3, 2, 9) + np.sign(np.sin(2 * np.pi * np.cumsum(np.full(int(2.8 * SR), 55.0)) / SR)) * 0.3 * env(int(2.8 * SR), 0.1, 2.0)
save('roar_mech', s)
save('roar_beast', roar(2.6, 90, 65, [(450, 1.0), (1100, 0.8), (2000, 0.3)], 1.6, 3, 7))
save('roar_xeno', roar(2.0, 420, 900, [(1400, 1.0), (3000, 0.9), (5200, 0.5)], 0.8, 4, 13))

# uderzenie / świst
n = noise(0.7); t = np.arange(len(n)) / SR
save('punch', lp(n, 200) * np.exp(-t / 0.12) * 3 + bp(n, 500, 3000) * np.exp(-t / 0.05))
w = bp(noise(0.6), 400, 2500) * np.sin(np.pi * np.linspace(0, 1, int(0.6 * SR))) ** 2
save('whoosh', w)

# promień energii (pętla)
sec = 2.0; n = int(sec * SR); t = np.arange(n) / SR
s = np.sin(2 * np.pi * 110 * t) * 0.6 + np.sin(2 * np.pi * 220 * t + np.sin(2 * np.pi * 3 * t)) * 0.3 + (2 * ((t * 55) % 1) - 1) * 0.3
s += bp(R.standard_normal(n), 800, 6000) * 0.35
save('beam', s, loop=True)
# laser
s = np.sin(2 * np.pi * np.cumsum(np.linspace(2400, 300, int(0.4 * SR))) / SR) * env(int(0.4 * SR), 0.002, 0.3)
save('laser', s)
# kwas / plucie
save('spit', bp(noise(0.6), 300, 2500) * env(int(0.6 * SR), 0.01, 0.3) + np.sin(2 * np.pi * np.cumsum(np.linspace(300, 120, int(0.6 * SR))) / SR) * env(int(0.6 * SR), 0.01, 0.2) * 0.5)

# wojsko
n = noise(1.0); t = np.arange(len(n)) / SR
save('cannon', lp(n, 400) * np.exp(-t / 0.15) * 3 + hp(n, 1200) * np.exp(-t / 0.02) * 1.2)
s = np.zeros(int(0.9 * SR))
for k in range(9):
    i = int(k * 0.09 * SR); m = int(0.08 * SR); tt = np.arange(m) / SR
    s[i:i + m] += (bp(noise(0.08), 300, 5000) * np.exp(-tt / 0.012)) * 1.0
save('mg', s)
sec = 1.0; n = int(sec * SR); t = np.arange(n) / SR
blade = (np.sin(2 * np.pi * 14 * t) > 0.6).astype(float)
s = lp(R.standard_normal(n), 400) * (0.3 + blade * 1.2) + lp(R.standard_normal(n), 120) * 0.6
save('heli', s, loop=True)
sec = 3.5; n = int(sec * SR); t = np.arange(n) / SR
dop = np.interp(t, [0, 1.6, 1.9, sec], [1.3, 1.15, 0.85, 0.75])
s = bp(R.standard_normal(n), 300, 5000) * np.exp(-((t - 1.75) / 0.8) ** 2) + np.sin(2 * np.pi * np.cumsum(900 * dop) / SR) * 0.15 * np.exp(-((t - 1.75) / 0.6) ** 2)
save('jet', s)
s = np.zeros(int(1.3 * SR)); t = np.arange(len(s)) / SR
s = bp(R.standard_normal(len(s)), 200, 3000) * np.minimum(1, t / 0.05) * np.exp(-t / 0.8) + np.sin(2 * np.pi * np.cumsum(np.linspace(200, 700, len(s))) / SR) * 0.2 * np.exp(-t / 0.6)
save('missile', s)
# syrena (pętla 4 s)
sec = 4.0; n = int(sec * SR); t = np.arange(n) / SR
f = 600 + 350 * (0.5 - 0.5 * np.cos(2 * np.pi * t / sec))
s = np.sin(2 * np.pi * np.cumsum(f) / SR) + 0.3 * np.sin(4 * np.pi * np.cumsum(f) / SR)
save('siren', s, loop=True)
# alarm interfejsu i klik
save('ui_move', np.sin(2 * np.pi * 880 * np.arange(int(0.06 * SR)) / SR) * env(int(0.06 * SR), 0.002, 0.04))
save('ui_select', np.sin(2 * np.pi * np.cumsum(np.linspace(660, 1320, int(0.15 * SR))) / SR) * env(int(0.15 * SR), 0.003, 0.12))
s = np.zeros(int(1.6 * SR))
for k, f in enumerate([523, 659, 784, 1046]):
    i = int(k * 0.12 * SR); m = int(0.8 * SR); tt = np.arange(m) / SR; s[i:i + m] += np.sin(2 * np.pi * f * tt) * np.exp(-tt / 0.3)
save('achievement', s)
# woda
save('splash', bp(noise(1.5), 200, 5000) * env(int(1.5 * SR), 0.01, 0.6) + lp(noise(1.5), 150) * env(int(1.5 * SR), 0.01, 0.4))
# piorun
n = noise(5.0); t = np.arange(len(n)) / SR
save('thunder', hp(n, 800) * np.exp(-t / 0.08) * 1.5 + lp(n, 150) * np.minimum(1, t / 0.3) * np.exp(-t / 1.6) * 4)
# deszcz (pętla)
save('rain', bp(noise(3.0), 1500, 9000) * 0.5 + lp(noise(3.0), 400) * 0.2, loop=True)
