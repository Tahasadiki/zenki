"""Anime compositing toolkit: 2.5D multiplane camera over still key drawings + hand-tuned anime FX.
All effects are deterministic functions of (shot time, frame index)."""
import os, math, functools
import numpy as np, cv2

W, H, FPS = 1920, 800, 24
ROOT = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- assets
@functools.lru_cache(maxsize=64)
def load(name):
    p = name if os.path.isabs(name) else os.path.join(ROOT, 'out', name + '.png')
    img = cv2.imread(p, cv2.IMREAD_COLOR)[:, :, ::-1].astype(np.float32) / 255.0
    return img

_depth_model = None
@functools.lru_cache(maxsize=64)
def depth(name):
    """Relative depth, 1 = near, 0 = far. Cached to disk."""
    cache = os.path.join(ROOT, 'depth', name + '.npy')
    if os.path.exists(cache):
        return np.load(cache)
    global _depth_model
    import torch
    from transformers import AutoImageProcessor, AutoModelForDepthEstimation
    if _depth_model is None:
        _depth_model = (AutoImageProcessor.from_pretrained(os.path.join(ROOT, 'models/depth')),
                        AutoModelForDepthEstimation.from_pretrained(os.path.join(ROOT, 'models/depth')).eval())
    proc, model = _depth_model
    img = load(name)
    from PIL import Image
    pil = Image.fromarray((img * 255).astype(np.uint8))
    with torch.inference_mode():
        out = model(**proc(images=pil, return_tensors='pt')).predicted_depth[0].numpy()
    d = cv2.resize(out, (img.shape[1], img.shape[0]), interpolation=cv2.INTER_CUBIC)
    d = (d - np.percentile(d, 2)) / (np.percentile(d, 98) - np.percentile(d, 2) + 1e-6)
    d = cv2.GaussianBlur(np.clip(d, 0, 1), (0, 0), 3).astype(np.float32)
    os.makedirs(os.path.dirname(cache), exist_ok=True)
    np.save(cache, d)
    return d

# ---------------------------------------------------------------- math
def sstep(a, b, x):
    t = min(1.0, max(0.0, (x - a) / (b - a)))
    return t * t * (3 - 2 * t)
def lerp(a, b, t): return a + (b - a) * t
def ease_io(t): return 4 * t ** 3 if t < 0.5 else 1 - (-2 * t + 2) ** 3 / 2
def ease_o(t): return 1 - (1 - t) ** 3
def ease_i(t): return t ** 3
def rng(seed): return np.random.default_rng(seed)

_grid = None
def grid():
    global _grid
    if _grid is None:
        ys, xs = np.mgrid[0:H, 0:W].astype(np.float32)
        _grid = (xs, ys)
    return _grid

# ---------------------------------------------------------------- camera
def camera(name, zoom=1.0, cx=0.5, cy=0.5, rot=0.0, par=(0.0, 0.0), dolly=0.0, shake=(0.0, 0.0), boil=None, t=0.0, boil_fps=8):
    """Render a still with a virtual camera.
    zoom: >1 pushes in. cx,cy: centre of view in image UV. rot: degrees.
    par: parallax shift (fraction of width) applied proportionally to (depth-0.5): near layers move more.
    dolly: depth-dependent extra zoom (near grows faster) -> multiplane push."""
    d = depth(name)
    if boil:
        opts = [name] + [f'{name}_b{k}' for k in (1, 2) if os.path.exists(os.path.join(ROOT, 'out', f'{name}_b{k}.png'))]
        name = opts[int(t * boil_fps) % len(opts)]
    img = load(name)
    ih, iw = img.shape[:2]
    xs, ys = grid()
    # base scale so the image covers the frame
    base = max(W / iw, H / ih)
    s = base * zoom
    nx = (xs - W / 2 - shake[0]) / s
    ny = (ys - H / 2 - shake[1]) / s
    if rot:
        c, sn = math.cos(math.radians(rot)), math.sin(math.radians(rot))
        nx, ny = c * nx + sn * ny, -sn * nx + c * ny
    u = cx * iw + nx
    v = cy * ih + ny
    if par[0] or par[1] or dolly:
        dd = cv2.remap(d, u, v, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE) - 0.5
        u = u - par[0] * iw * dd + dolly * dd * nx
        v = v - par[1] * ih * dd + dolly * dd * ny
    return cv2.remap(img, u, v, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)

# ---------------------------------------------------------------- compositing helpers
def add(base, layer, k=1.0): return base + layer * k
def screen(a, b): return 1 - (1 - a) * (1 - b)
def glow(layer, r=12, k=1.0):
    return layer + cv2.GaussianBlur(layer, (0, 0), r) * k + cv2.GaussianBlur(layer, (0, 0), r * 3) * k * 0.6

def grade(img, lift=(0, 0, 0), gain=(1, 1, 1), sat=1.0, contrast=1.0):
    l = img @ np.array([0.299, 0.587, 0.114], np.float32)
    img = l[..., None] + (img - l[..., None]) * sat
    img = (img - 0.5) * contrast + 0.5
    return img * np.array(gain, np.float32) + np.array(lift, np.float32)

def vignette(img, k=0.35):
    xs, ys = grid()
    r = ((xs / W - 0.5) * 1.0) ** 2 + ((ys / H - 0.5) * 1.3) ** 2
    return img * (1 - k * r[..., None] * 2.2)

def chroma(img, k=2.0):
    if k <= 0: return img
    xs, ys = grid()
    dx, dy = (xs - W / 2) / W, (ys - H / 2) / H
    out = img.copy()
    out[..., 0] = cv2.remap(img[..., 0], xs - dx * k * 4, ys - dy * k * 4, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    out[..., 2] = cv2.remap(img[..., 2], xs + dx * k * 4, ys + dy * k * 4, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return out

def grain(img, f, k=0.035):
    n = rng(f * 7 + 3).standard_normal((H // 2, W // 2)).astype(np.float32)
    n = cv2.resize(n, (W, H), interpolation=cv2.INTER_LINEAR)
    return img + n[..., None] * k

def motion_blur(img, angle_deg, length):
    if length < 2: return img
    L = int(length) | 1
    k = np.zeros((L, L), np.float32); k[L // 2, :] = 1.0 / L
    M = cv2.getRotationMatrix2D((L / 2 - 0.5, L / 2 - 0.5), angle_deg, 1.0)
    k = cv2.warpAffine(k, M, (L, L)); k /= k.sum() + 1e-6
    return cv2.filter2D(img, -1, k)

def radial_blur(img, cx, cy, k=0.04, n=8):
    acc = img.copy()
    for i in range(1, n):
        s = 1 + k * i / n
        M = np.float32([[s, 0, cx * (1 - s)], [0, s, cy * (1 - s)]])
        acc += cv2.warpAffine(img, M, (W, H), borderMode=cv2.BORDER_REFLECT)
    return acc / n

# ---------------------------------------------------------------- anime FX
def speed_lines(img, f, cx=W / 2, cy=H / 2, k=1.0, inner=0.28, color=(1, 1, 1), n=110, seed=0, hold=2):
    """Radial focus lines (shuchusen), redrawn on twos."""
    if k <= 0: return img
    r = rng(seed * 1000 + f // hold)
    m = np.zeros((H, W), np.float32)
    R = math.hypot(W, H)
    for _ in range(n):
        a = r.uniform(0, 2 * math.pi)
        w = r.uniform(0.002, 0.012)
        r0 = R * r.uniform(inner, inner + 0.25)
        pts = np.array([[cx + math.cos(a - w) * R, cy + math.sin(a - w) * R], [cx + math.cos(a + w) * R, cy + math.sin(a + w) * R],
                        [cx + math.cos(a) * r0, cy + math.sin(a) * r0]], np.int32)
        cv2.fillConvexPoly(m, pts, 1.0, cv2.LINE_AA)
    m = m[..., None] * k
    return img * (1 - m) + np.array(color, np.float32) * m

def streak_lines(img, f, angle=0.0, k=1.0, n=60, seed=0, color=(1, 1, 1), hold=2):
    """Parallel speed streaks for dashes."""
    if k <= 0: return img
    r = rng(seed * 991 + f // hold)
    m = np.zeros((H, W), np.float32)
    ca, sa = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    for _ in range(n):
        x, y = r.uniform(-W * 0.2, W * 1.2), r.uniform(0, H)
        L, th = r.uniform(200, 900), r.uniform(1, 4)
        cv2.line(m, (int(x), int(y)), (int(x + ca * L), int(y + sa * L)), 1.0, int(th), cv2.LINE_AA)
    m = cv2.GaussianBlur(m, (0, 0), 1.0)[..., None] * k * 0.8
    return img * (1 - m) + np.array(color, np.float32) * m

class Sparks:
    """Screen-space spark burst: streaks with gravity, additive glow."""
    def __init__(self, x, y, n=220, speed=(600, 2600), seed=1, colors=((1, .85, .5), (.6, .9, 1), (1, .5, .2)), life=(0.25, 0.9), grav=900, spread=(0, 2 * math.pi)):
        r = rng(seed)
        a = r.uniform(*spread, n)
        sp = r.uniform(*speed, n) * r.uniform(0.3, 1, n)
        self.x, self.y = x, y
        self.vx, self.vy = np.cos(a) * sp, np.sin(a) * sp
        self.life = r.uniform(*life, n)
        self.col = np.array(colors, np.float32)[r.integers(0, len(colors), n)]
        self.grav = grav
    def draw(self, layer, t):
        for i in np.nonzero((t > 0) & (t < self.life))[0]:
            def pos(tt): return self.x + self.vx[i] * tt * (1 - 0.6 * tt), self.y + self.vy[i] * tt * (1 - 0.6 * tt) + 0.5 * self.grav * tt * tt
            x1, y1 = pos(t); x0, y0 = pos(max(0, t - 0.03))
            fade = 1 - t / self.life[i]
            cv2.line(layer, (int(x0), int(y0)), (int(x1), int(y1)), (self.col[i] * fade * 1.4).tolist(), 2, cv2.LINE_AA)
        return layer

def bolt_points(p0, p1, seed, jag=0.18, depth_=6):
    r = rng(seed)
    pts = [np.array(p0, np.float32), np.array(p1, np.float32)]
    amp = np.linalg.norm(pts[1] - pts[0]) * jag
    for _ in range(depth_):
        new = [pts[0]]
        for a, b in zip(pts[:-1], pts[1:]):
            m = (a + b) / 2
            d = b - a
            nrm = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-6)
            new += [m + nrm * r.uniform(-amp, amp), b]
        pts, amp = new, amp * 0.55
    return np.array(pts, np.int32)

def lightning(layer, p0, p1, seed, width=3, color=(0.75, 0.9, 1.0), branches=3, k=1.0):
    pts = bolt_points(p0, p1, seed)
    cv2.polylines(layer, [pts], False, [c * k for c in color], width, cv2.LINE_AA)
    cv2.polylines(layer, [pts], False, [k, k, k], max(1, width // 2), cv2.LINE_AA)
    r = rng(seed + 77)
    for b in range(branches):
        i = r.integers(len(pts) // 5, len(pts) * 4 // 5)
        q0 = pts[i]
        q1 = q0 + (np.array(p1) - np.array(p0)) * r.uniform(0.15, 0.35) + r.normal(0, 60, 2)
        bp = bolt_points(q0, q1, seed + b * 13, 0.25, 4)
        cv2.polylines(layer, [bp], False, [c * k * 0.7 for c in color], max(1, width - 1), cv2.LINE_AA)
    return layer

class Petals:
    def __init__(self, n=140, seed=5, wind=(-120, 60)):
        r = rng(seed)
        self.p = r.uniform(0, 1, (n, 2)) * [W, H]
        self.v = np.array(wind, np.float32) * r.uniform(0.6, 1.4, (n, 1))
        self.s = r.uniform(4, 11, n); self.ph = r.uniform(0, 6.28, n)
    def draw(self, img, t, k=1.0, depth_scale=1.0):
        for i in range(len(self.s)):
            x = (self.p[i, 0] + self.v[i, 0] * t + math.sin(t * 2 + self.ph[i]) * 25) % (W + 40) - 20
            y = (self.p[i, 1] + self.v[i, 1] * t + math.cos(t * 1.6 + self.ph[i]) * 15) % (H + 40) - 20
            a = (t * 90 + self.ph[i] * 60) % 180
            sz = self.s[i] * depth_scale
            col = (1.0, 0.72, 0.8) if i % 3 else (1.0, 0.85, 0.9)
            ov = img.copy()
            cv2.ellipse(ov, (int(x), int(y)), (int(sz), int(sz * 0.55)), a, 0, 360, col, -1, cv2.LINE_AA)
            img = img * (1 - 0.85 * k) + ov * 0.85 * k if False else cv2.addWeighted(ov, 0.85 * k, img, 1 - 0.85 * k, 0)
        return img

def petals_fast(img, t, seed=5, n=120, k=1.0, wind=(-140, 70), big=1.0):
    r = rng(seed)
    p = r.uniform(0, 1, (n, 2)) * [W, H]
    vv = r.uniform(0.6, 1.4, n)
    s = r.uniform(4, 12, n) * big
    ph = r.uniform(0, 6.28, n)
    ov = img.copy()
    mask = np.zeros((H, W), np.float32)
    for i in range(n):
        x = (p[i, 0] + wind[0] * vv[i] * t + math.sin(t * 2 + ph[i]) * 25) % (W + 40) - 20
        y = (p[i, 1] + wind[1] * vv[i] * t + math.cos(t * 1.6 + ph[i]) * 15) % (H + 40) - 20
        a = (t * 90 + ph[i] * 60) % 180
        col = (1.0, 0.7, 0.78) if i % 3 else (1.0, 0.88, 0.92)
        cv2.ellipse(ov, (int(x), int(y)), (int(s[i]), max(1, int(s[i] * 0.5))), a, 0, 360, col, -1, cv2.LINE_AA)
        cv2.ellipse(mask, (int(x), int(y)), (int(s[i]), max(1, int(s[i] * 0.5))), a, 0, 360, 1.0, -1, cv2.LINE_AA)
    m = mask[..., None] * 0.9 * k
    return img * (1 - m) + ov * m

def embers(layer, t, seed=9, n=90, k=1.0, area=(0, 0, W, H), rise=180, color=(1.0, 0.55, 0.15)):
    r = rng(seed)
    x0, y0, x1, y1 = area
    p = np.stack([r.uniform(x0, x1, n), r.uniform(y0, y1, n)], 1)
    ph = r.uniform(0, 6.28, n); sp = r.uniform(0.5, 1.5, n); sz = r.uniform(1.5, 4, n)
    for i in range(n):
        y = y1 - ((y1 - p[i, 1]) + rise * sp[i] * t) % (y1 - y0 + 1)
        x = p[i, 0] + math.sin(t * 2.3 * sp[i] + ph[i]) * 30
        fl = 0.6 + 0.4 * math.sin(t * 13 + ph[i] * 5)
        cv2.circle(layer, (int(x), int(y)), int(sz[i]), [c * k * fl * 1.5 for c in color], -1, cv2.LINE_AA)
    return layer

def impact_frame(img, mode=0):
    """Anime impact frame: posterised, inverted ink. mode 0 = white ink on black, 1 = red/black."""
    l = img @ np.array([0.299, 0.587, 0.114], np.float32)
    l = cv2.GaussianBlur(l, (0, 0), 1.2)
    edges = cv2.Canny((np.clip(l, 0, 1) * 255).astype(np.uint8), 40, 120).astype(np.float32) / 255
    ink = (l > np.percentile(l, 55)).astype(np.float32)
    ink = np.clip(ink + cv2.dilate(edges, np.ones((2, 2))) , 0, 1)
    if mode == 0:
        v = 1 - ink
        return np.stack([v, v, v], -1)
    out = np.zeros_like(img)
    out[..., 0] = 0.9 * (1 - ink) + 0.05
    out[..., 1] = 0.05 * (1 - ink)
    out[..., 2] = 0.08 * (1 - ink)
    return out

def shockwave(img, cx, cy, radius, width=40, k=18, ring=0.6):
    if radius <= 0: return img
    xs, ys = grid()
    dx, dy = xs - cx, ys - cy
    d = np.sqrt(dx * dx + dy * dy) + 1e-3
    prof = np.exp(-((d - radius) / width) ** 2)
    disp = prof * k
    out = cv2.remap(img, xs - dx / d * disp, ys - dy / d * disp, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return out + prof[..., None] * ring

def heat_haze(img, t, k=3.0, mask=None, freq=0.03):
    xs, ys = grid()
    dx = np.sin(ys * freq + t * 9) * k + np.sin(xs * freq * 1.7 - t * 7) * k * 0.5
    dy = np.cos(xs * freq + t * 8) * k * 0.6
    if mask is not None: dx, dy = dx * mask, dy * mask
    return cv2.remap(img, xs + dx, ys + dy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)

def fire_overlay(img, t, area_mask, k=1.0, seed=3):
    """Animated licking flames: scrolling noise thresholded into flame tongues, warm additive."""
    r = rng(seed)
    base = r.random((64, 128)).astype(np.float32)
    n = 0
    for o, s in ((1, 1.0), (2, 0.5), (4, 0.25)):
        tile = cv2.resize(base, (W * o // 4 + 1, H * o // 4 + 1))
        off = int(t * 260 * s) % (H // 2)
        tile = np.roll(tile, -off * o // 2, axis=0)
        n = n + cv2.resize(tile, (W, H)) * s
    n = n / 1.75
    f = np.clip((n * area_mask - 0.35) * 3.0, 0, 1)
    col = np.stack([f * 1.6, f * f * 0.9, f ** 3 * 0.35], -1)
    return img + col * k

def flash(img, k): return img * (1 - k) + k
def fade(img, k): return img * (1 - k)
