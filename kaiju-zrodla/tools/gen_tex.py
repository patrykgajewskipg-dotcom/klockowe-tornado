# Generuje wszystkie tekstury gry (własne, bez zewnętrznych licencji).
import numpy as np, os
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'textures')
os.makedirs(OUT, exist_ok=True)
N = 512
rng = np.random.default_rng(7)
yy, xx = np.mgrid[0:N, 0:N].astype(np.float32) / N

def tile_noise(freq, seed, octaves=4):
    r = np.random.default_rng(seed); out = np.zeros((N, N), np.float32); amp = 1.0; tot = 0
    for o in range(octaves):
        f = freq * 2 ** o
        g = r.random((f, f)).astype(np.float32)
        # bicubic-ish tileable upsample
        im = Image.fromarray((g * 255).astype(np.uint8)).resize((N, N), Image.BICUBIC)
        big = np.tile(g, (3, 3)); im = Image.fromarray((big * 255).astype(np.uint8)).resize((N * 3, N * 3), Image.BICUBIC)
        a = np.asarray(im, np.float32)[N:2 * N, N:2 * N] / 255
        out += a * amp; tot += amp; amp *= 0.5
    return out / tot

def normal_from_height(h, strength):
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * strength
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * strength
    n = np.stack([-dx, -dy, np.ones_like(h)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return ((n * 0.5 + 0.5) * 255).astype(np.uint8)

def save(name, arr, mode=None):
    Image.fromarray(arr, mode).save(os.path.join(OUT, name)); print('saved', name)

def voronoi(cells, seed, jitter=0.8):
    r = np.random.default_rng(seed)
    pts = []
    for j in range(cells):
        for i in range(cells):
            pts.append(((i + 0.5 + (r.random() - 0.5) * jitter) / cells, (j + 0.5 + (r.random() - 0.5) * jitter) / cells))
    pts = np.array(pts, np.float32)
    d1 = np.full((N, N), 9.0, np.float32); d2 = np.full((N, N), 9.0, np.float32); idx = np.zeros((N, N), np.int32)
    for k, (px, py) in enumerate(pts):
        for ox in (-1, 0, 1):
            for oy in (-1, 0, 1):
                d = np.sqrt((xx - px - ox) ** 2 + (yy - py - oy) ** 2)
                m = d < d1
                d2 = np.where(m, d1, np.minimum(d2, d)); idx = np.where(m, k, idx); d1 = np.where(m, d, d1)
    return d1, d2, idx

# 1) łuski gada – rzędy przesuniętych łusek
def scales():
    rows = 16
    v = yy * rows; row = np.floor(v); fy = v - row
    u = xx * rows + (row % 2) * 0.5; fx = u - np.floor(u)
    cx = fx - 0.5; cy = fy - 0.15
    d = np.sqrt(cx ** 2 * 1.1 + np.maximum(cy, 0) ** 2 * 0.9 + np.minimum(cy, 0) ** 2 * 4)
    h = np.clip(1 - d * 1.6, 0, 1) ** 0.7
    h = h + tile_noise(32, 3, 3) * 0.25
    return h
h = scales()
save('scales_n.png', normal_from_height(h, 6))
save('scales_ao.png', (np.clip(0.55 + h * 0.6, 0, 1) * 255).astype(np.uint8))

# 2) metal – płyty pancerza, szwy i nity
def metal():
    n = tile_noise(8, 11, 3)
    px = (xx * 4) % 1; py = (yy * 3 + (np.floor(xx * 4) % 2) * 0.5) % 1
    seam = np.minimum(np.minimum(px, 1 - px), np.minimum(py, 1 - py))
    h = np.clip(seam * 40, 0, 1) * 0.8 + n * 0.08
    for cx in (0.06, 0.94):
        for cy in np.linspace(0.08, 0.92, 6):
            d = np.sqrt((px - cx) ** 2 + (py - cy) ** 2); h += np.clip(1 - d * 60, 0, 1) * 0.6
    return h
save('metal_n.png', normal_from_height(metal(), 5))

# 3) sierść – pasma
def fur():
    r = np.random.default_rng(5); h = np.zeros((N, N), np.float32)
    base = tile_noise(64, 21, 2)
    for k in range(5000):
        x0, y0 = r.integers(0, N, 2); L = r.integers(8, 22); a = r.random() * 0.4 - 0.2
        for t in range(L):
            x = int(x0 + np.sin(a) * t) % N; y = int(y0 + np.cos(a) * t) % N
            h[y, x] += (1 - t / L)
    from PIL import ImageFilter
    im = Image.fromarray(np.clip(h * 120, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    return np.asarray(im, np.float32) / 255 * 0.8 + base * 0.2
save('fur_n.png', normal_from_height(fur(), 4))

# 4) pancerz obcego – komórki
d1, d2, idx = voronoi(10, 31)
edge = np.clip((d2 - d1) * 18, 0, 1)
h = edge ** 0.5 * 0.9 + tile_noise(32, 32, 3) * 0.15
save('chitin_n.png', normal_from_height(h, 5))

# 5) beton / gruz – albedo i normalna
n1 = tile_noise(16, 41, 5); n2 = tile_noise(64, 42, 3)
d1, d2, _ = voronoi(7, 43)
crack = np.clip(1 - (d2 - d1) * 70, 0, 1) ** 3
conc = np.clip(0.55 + (n1 - 0.5) * 0.5 + (n2 - 0.5) * 0.25 - crack * 0.35, 0, 1)
alb = np.stack([conc * 0.62, conc * 0.6, conc * 0.56], -1)
save('concrete_a.png', (alb * 255).astype(np.uint8))
save('concrete_n.png', normal_from_height(n1 * 0.6 + n2 * 0.3 - crack * 0.6, 4))

# 6) szum do shaderów (R: niska częst., G: średnia, B: wysoka, A: plamy)
noise = np.stack([tile_noise(4, 51, 5), tile_noise(16, 52, 4), tile_noise(64, 53, 3), tile_noise(8, 54, 4)], -1)
save('noise.png', (noise * 255).astype(np.uint8), 'RGBA')

# 7) sprite'y efektów 128 px
M = 128; y, x = np.mgrid[0:M, 0:M].astype(np.float32) / M - 0.5
rr = np.sqrt(x ** 2 + y ** 2) * 2
def tn(f, s):
    r = np.random.default_rng(s); g = r.random((f, f)).astype(np.float32)
    return np.asarray(Image.fromarray((g * 255).astype(np.uint8)).resize((M, M), Image.BICUBIC), np.float32) / 255
puff = np.clip(1 - rr, 0, 1) ** 1.2 * (0.55 + 0.45 * (tn(6, 61) * 0.6 + tn(14, 62) * 0.4))
puff = np.clip((puff - 0.08) * 1.6, 0, 1)
img = np.zeros((M, M, 4), np.uint8); img[..., :3] = 255; img[..., 3] = (puff * 255).astype(np.uint8)
Image.fromarray(img, 'RGBA').save(os.path.join(OUT, 'smoke.png')); print('saved smoke.png')
glow = np.clip(1 - rr, 0, 1) ** 2.2
img = np.zeros((M, M, 4), np.uint8); img[..., :3] = 255; img[..., 3] = (glow * 255).astype(np.uint8)
Image.fromarray(img, 'RGBA').save(os.path.join(OUT, 'glow.png')); print('saved glow.png')
fl = np.clip(1 - rr * (1 + 0.6 * tn(8, 71)), 0, 1) ** 1.4
img = np.zeros((M, M, 4), np.uint8); img[..., :3] = 255; img[..., 3] = (fl * 255).astype(np.uint8)
Image.fromarray(img, 'RGBA').save(os.path.join(OUT, 'flame.png')); print('saved flame.png')
