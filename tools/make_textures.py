#!/usr/bin/env python3
"""
make_textures.py - procedural PBR texture maps for the pocket-watch three.js scene
(ETA/Unitas 6497-1 style movement in a gold open-face case).

Everything is generated analytically at 2x resolution (SS = 2) and downsampled with
LANCZOS, so edges are antialiased and fine grain is band-limited instead of aliased.

Conventions
  * images map u -> +x (right), v -> +y (up); row 0 is the TOP of the image (v = 1),
    which is what three.js expects with the default texture.flipY = true.
  * normal maps are tangent-space, OpenGL convention: R = +X (right), G = +Y (up),
    B = +Z (out of the surface); flat = (128, 128, 255).
  * roughness maps are 8-bit grey, 0 = mirror, 255 = fully rough.
  * all lengths in the code are millimetres; heights are physical and converted to
    normals from the real texel size, so "normalScale = 1" means physically-sized relief.

Usage
  python tools/make_textures.py                # build everything
  python tools/make_textures.py dial cotes     # build a subset
  targets: dial cotes perlage sunburst graining guilloche brushed
"""
import math
import os
import sys
import time

import numpy as np
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, "assets", "tex")
FONTS = os.path.join(ROOT, "assets", "fonts")
GARAMOND = os.path.join(FONTS, "EBGaramond[wght].ttf")
CINZEL = os.path.join(FONTS, "Cinzel[wght].ttf")

SS = 2                                   # supersampling factor
LANCZOS = Image.Resampling.LANCZOS
BICUBIC = Image.Resampling.BICUBIC
TAU = 2.0 * math.pi


def log(msg):
    print(f"[{time.strftime('%H:%M:%S')}] {msg}", flush=True)


# --------------------------------------------------------------------------- helpers
def coords(n, ext, y0=0, y1=None):
    """Pixel-centre coordinates (mm) for an n x n image spanning [-ext, +ext].
    Returns x (1, n), y (rows, 1) with +y up (row 0 = top), and the pixel size."""
    y1 = n if y1 is None else y1
    p = 2.0 * ext / n
    c = (np.arange(n, dtype=np.float32) + 0.5) * np.float32(p) - np.float32(ext)
    return c[None, :], (-c[y0:y1])[:, None], p


def render_bands(n, fn, band=512):
    """Evaluate fn(y0, y1) -> float32 (y1-y0, n) in horizontal bands (keeps memory low)."""
    out = np.empty((n, n), np.float32)
    for y0 in range(0, n, band):
        y1 = min(n, y0 + band)
        out[y0:y1] = fn(y0, y1)
    return out


def resize_f(a, n):
    """LANCZOS resize of a float32 array to n x n."""
    im = Image.fromarray(np.ascontiguousarray(a, dtype=np.float32))
    return np.array(im.resize((n, n), LANCZOS), dtype=np.float32)


def resize_u8(a, n):
    return np.array(Image.fromarray(a).resize((n, n), LANCZOS))


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def gauss1d(sigma, radius=None):
    radius = radius or int(math.ceil(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-radius, radius + 1) / sigma) ** 2)
    return (k / k.sum()).astype(np.float32)


def blur_rows_periodic(v, sigma):
    """Periodic 1-D Gaussian blur of a vector (via FFT)."""
    n = v.size
    k = np.zeros(n, np.float32)
    g = gauss1d(sigma)
    r = g.size // 2
    for i, w in enumerate(g):
        k[(i - r) % n] += w
    return np.real(np.fft.ifft(np.fft.fft(v) * np.fft.fft(k))).astype(np.float32)


def periodic_table(knots_amp, seed, samples_per_knot=4):
    """1-D periodic noise table: sum of bicubic-upsampled random knot sets.
    knots_amp = [(knots, amplitude), ...]. Normalised to unit RMS."""
    rng = np.random.default_rng(seed)
    n = max(k for k, _ in knots_amp) * samples_per_knot
    out = np.zeros(n, np.float32)
    for knots, amp in knots_amp:
        v = rng.standard_normal(knots).astype(np.float32)
        row = np.tile(v, 3)[None, :]
        im = Image.fromarray(row).resize((3 * n, 1), BICUBIC)
        out += amp * np.asarray(im, np.float32)[0, n:2 * n]
    return out / (out.std() + 1e-9)


def sparse_table(knots, density, seed, samples_per_knot=4, sigma=1.0):
    """1-D periodic table of sparse, smooth spikes (isolated deeper scratches)."""
    rng = np.random.default_rng(seed)
    n = knots * samples_per_knot
    v = np.zeros(n, np.float32)
    idx = rng.random(n) < density / samples_per_knot
    v[idx] = rng.standard_normal(idx.sum()).astype(np.float32)
    v = blur_rows_periodic(v, sigma * samples_per_knot)
    return v / (v.std() + 1e-9)


def sample_table(tab, f, period):
    """Sample a periodic table at coordinate f (mm) where the table spans `period` mm."""
    u = np.mod(f / np.float32(period), 1.0) * tab.size
    i0 = u.astype(np.int64)
    fr = (u - i0).astype(np.float32)
    i0 %= tab.size
    i1 = (i0 + 1) % tab.size
    return tab[i0] * (1.0 - fr) + tab[i1] * fr


def noise2d(h, w, cells, seed, tile=False):
    rng = np.random.default_rng(seed)
    g = rng.standard_normal((cells, cells)).astype(np.float32)
    if tile:
        g3 = np.tile(g, (3, 3))
        im = Image.fromarray(g3).resize((3 * w, 3 * h), BICUBIC)
        return np.asarray(im, np.float32)[h:2 * h, w:2 * w]
    gp = np.pad(g, 2, mode="reflect")
    cw, ch = cells + 4, cells + 4
    big = Image.fromarray(gp).resize((int(round(w * cw / cells)), int(round(h * ch / cells))), BICUBIC)
    a = np.asarray(big, np.float32)
    ox = (a.shape[1] - w) // 2
    oy = (a.shape[0] - h) // 2
    return np.ascontiguousarray(a[oy:oy + h, ox:ox + w])


def fbm2d(n, base_cells, octaves, seed, tile=False, gain=0.5):
    out = np.zeros((n, n), np.float32)
    amp, cells = 1.0, base_cells
    for o in range(octaves):
        out += amp * noise2d(n, n, cells, seed + 17 * o, tile)
        amp *= gain
        cells *= 2
    return out / (out.std() + 1e-9)


def white2d(n, seed, sigma=0.0, tile=False):
    """Unit-RMS white noise, optionally gaussian-filtered (separable, periodic if tile)."""
    rng = np.random.default_rng(seed)
    a = rng.standard_normal((n, n)).astype(np.float32)
    if sigma > 0:
        g = gauss1d(sigma)
        mode = "wrap" if tile else "reflect"
        r = g.size // 2
        ap = np.pad(a, ((r, r), (r, r)), mode=mode)
        tmp = np.zeros_like(a)
        for i, wgt in enumerate(g):
            tmp += wgt * ap[r:r + n, i:i + n]
        tp = np.pad(tmp, ((r, r), (0, 0)), mode=mode)
        a = np.zeros_like(a)
        for i, wgt in enumerate(g):
            a += wgt * tp[i:i + n, :]
    return a / (a.std() + 1e-9)


def to_normal(h, p, periodic=False):
    """Height (mm) -> tangent-space OpenGL normal map (uint8 RGB). p = texel size in mm."""
    if periodic:
        gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * p)
        gr = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * p)
    else:
        gr, gx = np.gradient(h, p)
    nx = -gx
    ny = gr            # rows run downwards, so d/drow = -d/dy ; ny = -dh/dy = +d/drow
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + 1.0)
    rgb = np.empty(h.shape + (3,), np.uint8)
    rgb[..., 0] = np.clip((nx * inv * 0.5 + 0.5) * 255.0 + 0.5, 0, 255)
    rgb[..., 1] = np.clip((ny * inv * 0.5 + 0.5) * 255.0 + 0.5, 0, 255)
    rgb[..., 2] = np.clip((inv * 0.5 + 0.5) * 255.0 + 0.5, 0, 255)
    return rgb


def save_rgb(arr, name):
    path = os.path.join(TEX, name)
    Image.fromarray(arr).save(path, optimize=True)
    log(f"wrote {name}  {arr.shape[1]}x{arr.shape[0]}  {os.path.getsize(path) / 1e6:.1f} MB")


def save_gray(arr, name):
    path = os.path.join(TEX, name)
    Image.fromarray(np.clip(arr + 0.5, 0, 255).astype(np.uint8)).save(path, optimize=True)
    log(f"wrote {name}  {arr.shape[1]}x{arr.shape[0]}  {os.path.getsize(path) / 1e6:.1f} MB")


# --------------------------------------------------------------------------- text
_FONT_CACHE = {}


def font_for_cap(path, wght, cap_px):
    """A font instance whose capital H is cap_px pixels tall."""
    key = (path, wght, int(round(cap_px)))
    if key in _FONT_CACHE:
        return _FONT_CACHE[key]
    probe = ImageFont.truetype(path, 400)
    probe.set_variation_by_axes([wght])
    cap = -probe.getbbox("H", anchor="ls")[1]
    size = max(4, int(round(400 * cap_px / cap)))
    f = ImageFont.truetype(path, size)
    f.set_variation_by_axes([wght])
    _FONT_CACHE[key] = f
    return f


def text_mask(text, path, wght, cap_px, tracking=0.0, condense=1.0):
    """Render text to an 'L' array. tracking is in units of cap height.
    Returns (array, cx, cy): the centre of the ink horizontally and of the cap box vertically."""
    f = font_for_cap(path, wght, cap_px)
    cap = -f.getbbox("H", anchor="ls")[1]
    adv = [f.getlength(ch) for ch in text]
    trk = tracking * cap_px
    total = sum(adv) + trk * (len(text) - 1)
    pad = int(cap_px * 0.6) + 6
    W = int(total) + 2 * pad
    H = int(cap) + 2 * pad
    im = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(im)
    xpos, base = float(pad), pad + cap
    for ch, a in zip(text, adv):
        d.text((xpos, base), ch, font=f, fill=255, anchor="ls")
        xpos += a + trk
    if condense != 1.0:
        im = im.resize((max(1, int(round(W * condense))), H), LANCZOS)
    arr = np.asarray(im)
    cols = np.where(arr.max(0) > 0)[0]
    rows = np.where(arr.max(1) > 0)[0]
    x0, x1 = int(cols[0]), int(cols[-1]) + 1
    y0, y1 = int(rows[0]), int(rows[-1]) + 1
    y0 = min(y0, pad)                     # keep the cap box inside the crop
    y1 = max(y1, pad + int(cap) + 1)
    crop = np.ascontiguousarray(arr[y0:y1, x0:x1])
    cx = (x1 - x0) / 2.0
    cy = (pad + cap / 2.0) - y0
    return crop, cx, cy


def stamp(canvas, arr, cx, cy, px, py, angle=0.0):
    """Max-composite an 'L' array onto canvas with its reference point (cx, cy) at (px, py),
    rotated by `angle` degrees counter-clockwise about the reference point."""
    if angle:
        im = Image.fromarray(arr)
        S = int(2 * max(cx, arr.shape[1] - cx, cy, arr.shape[0] - cy)) + 6
        sq = Image.new("L", (S, S), 0)
        sq.paste(im, (int(round(S / 2 - cx)), int(round(S / 2 - cy))))
        im = sq.rotate(angle, resample=BICUBIC, expand=True)
        arr = np.asarray(im)
        cx, cy = im.width / 2.0, im.height / 2.0
    h, w = arr.shape
    x0 = int(round(px - cx))
    y0 = int(round(py - cy))
    H, W = canvas.shape
    sx0, sy0 = max(0, -x0), max(0, -y0)
    ex, ey = min(w, W - x0), min(h, H - y0)
    if ex <= sx0 or ey <= sy0:
        return
    region = canvas[y0 + sy0:y0 + ey, x0 + sx0:x0 + ex]
    np.maximum(region, arr[sy0:ey, sx0:ex], out=region)


# --------------------------------------------------------------------------- 1. dial
def build_dial():
    n = 4096
    ext = 19.4
    N = n * SS
    p = 2 * ext / n
    ppm2 = N / (2 * ext)
    SUBX, SUBY, SUBR = 0.0, -10.01, 4.75
    INK = np.array([20, 18, 16], np.float32)        # #141210
    RED = np.array([179, 38, 30], np.float32)       # #b3261e
    ENAMEL0 = np.array([244, 239, 228], np.float32)  # #f4efe4
    ENAMEL1 = np.array([247, 243, 234], np.float32)  # #f7f3ea

    def mm2px(x, y):
        return (x + ext) * ppm2, (ext - y) * ppm2

    # ---- analytic printing (rings / ticks) at 1x, exact pixel coverage
    log("dial: analytic track")
    x, y, _ = coords(n, ext)
    r = np.sqrt(x * x + y * y)
    th = np.degrees(np.arctan2(x, y))                  # clockwise from 12 o'clock
    rs = np.sqrt((x - SUBX) ** 2 + (y - SUBY) ** 2)    # radius about the seconds sub-dial
    ths = np.degrees(np.arctan2(x - SUBX, y - SUBY))
    outside_sub = np.clip((rs - (SUBR + 0.12)) / p + 0.5, 0, 1)

    def ring(rad, rc, w):
        return np.clip((w / 2 - np.abs(rad - rc)) / p + 0.5, 0, 1)

    def ticks(ang, rad, step, r1, r2, w_minor, w_major, major_every):
        m = ang / step
        k = np.round(m)
        d = rad * np.abs(np.sin(np.radians((m - k) * step)))
        w = np.where(np.mod(k, major_every) == 0, w_major, w_minor).astype(np.float32)
        along = np.clip(np.minimum(rad - r1, r2 - rad) / p + 0.5, 0, 1)
        return np.clip((w / 2 - d) / p + 0.5, 0, 1) * along

    ink = ring(r, 18.35, 0.09)
    ink = np.maximum(ink, ring(r, 17.40, 0.09))
    ink = np.maximum(ink, ticks(th, r, 6.0, 17.40, 18.35, 0.09, 0.17, 5))
    ink = np.maximum(ink, ring(r, 13.20, 0.06) * outside_sub)
    ink = np.maximum(ink, ring(rs, 4.55, 0.065))
    ink = np.maximum(ink, ring(rs, 3.85, 0.065))
    ink = np.maximum(ink, ticks(ths, rs, 6.0, 3.85, 4.55, 0.05, 0.11, 10))
    del th, ths

    # ---- text at 2x
    log("dial: text")
    ink2 = np.zeros((N, N), np.uint8)
    red2 = np.zeros((N, N), np.uint8)
    cap = lambda mm: mm * ppm2

    # Roman hours, radial (bottoms to the centre), IIII for four, no VI (sub-dial)
    romans = {1: "I", 2: "II", 3: "III", 4: "IIII", 5: "V", 7: "VII", 8: "VIII",
              9: "IX", 10: "X", 11: "XI", 12: "XII"}
    for h, txt in romans.items():
        arr, cx, cy = text_mask(txt, GARAMOND, 560, cap(2.9), tracking=-0.03, condense=0.80)
        phi = h * 30.0
        px, py = mm2px(15.0 * math.sin(math.radians(phi)), 15.0 * math.cos(math.radians(phi)))
        stamp(ink2, arr, cx, cy, px, py, angle=-phi)

    # red five-minute numerals outside the track, upright
    for i in range(1, 13):
        txt = str(i * 5)
        arr, cx, cy = text_mask(txt, GARAMOND, 640, cap(0.75), tracking=0.0)
        phi = i * 30.0
        px, py = mm2px(18.85 * math.sin(math.radians(phi)), 18.85 * math.cos(math.radians(phi)))
        stamp(red2, arr, cx, cy, px, py)

    # sub-dial numerals, upright
    for i in range(1, 7):
        txt = str(i * 10)
        arr, cx, cy = text_mask(txt, GARAMOND, 600, cap(0.85), tracking=0.0)
        phi = i * 60.0
        px, py = mm2px(SUBX + 2.75 * math.sin(math.radians(phi)), SUBY + 2.75 * math.cos(math.radians(phi)))
        stamp(ink2, arr, cx, cy, px, py)

    arr, cx, cy = text_mask("SEVENTEEN JEWELS", GARAMOND, 520, cap(0.75), tracking=0.22)
    stamp(ink2, arr, cx, cy, *mm2px(0.0, 7.4))
    arr, cx, cy = text_mask("SWISS", GARAMOND, 560, cap(0.5), tracking=0.14)
    stamp(ink2, arr, cx, cy, *mm2px(-3.2, -14.0))
    arr, cx, cy = text_mask("MADE", GARAMOND, 560, cap(0.5), tracking=0.14)
    stamp(ink2, arr, cx, cy, *mm2px(3.2, -14.0))

    ink = np.maximum(ink, resize_u8(ink2, n).astype(np.float32) / 255.0)
    red = resize_u8(red2, n).astype(np.float32) / 255.0
    del ink2, red2
    # a touch of print-edge raggedness so the print does not look vector-perfect
    rag = white2d(n, 11, sigma=0.8)
    ink = np.clip(ink + 0.10 * rag * ink * (1 - ink), 0, 1)
    red = np.clip(red + 0.10 * rag * red * (1 - red), 0, 1)
    del rag

    # ---- enamel
    log("dial: enamel")
    lo = fbm2d(n, 5, 3, 101)
    t = np.clip(0.5 + 0.22 * lo, 0, 1)
    fine = white2d(n, 102, sigma=1.2)
    edge = 1.0 - 0.055 * smoothstep(18.9, 19.4, r) - 0.012 * smoothstep(17.0, 19.4, r)
    snail_tab = periodic_table([(4096, 1.0), (16384, 0.5)], 103)
    snail = sample_table(snail_tab, rs, 4096 * 0.035)
    inside_sub = 1.0 - smoothstep(SUBR - 0.02, SUBR + 0.02, rs)
    sub_mult = (1.0 + 0.008 * snail - 0.022 * smoothstep(SUBR - 0.35, SUBR, rs)) * inside_sub + (1.0 - inside_sub)
    mult = (edge * sub_mult * (1.0 + 0.004 * fine)).astype(np.float32)
    del lo, fine, edge

    alb = np.empty((n, n, 3), np.float32)
    inkvar = 1.0 + 0.05 * white2d(n, 104, sigma=2.0)
    for c in range(3):
        base = (ENAMEL0[c] + (ENAMEL1[c] - ENAMEL0[c]) * t) * mult
        base = base * (1 - ink) + (INK[c] * inkvar) * ink
        base = base * (1 - red) + (RED[c] * inkvar) * red
        alb[..., c] = base
    del t, mult, inkvar
    save_rgb(np.clip(alb + 0.5, 0, 255).astype(np.uint8), "dial_albedo.png")
    del alb

    # ---- roughness / normal at 2048
    log("dial: rough + normal")
    m = 2048
    pm = 2 * ext / m
    print_m = resize_f(np.maximum(ink, red), m)
    rs_m = resize_f(rs, m)
    snail_m = sample_table(snail_tab, rs_m, 4096 * 0.035)
    inside_m = 1.0 - smoothstep(SUBR - 0.02, SUBR + 0.02, rs_m)
    rough = 70.0 + 40.0 * print_m + 2.5 * white2d(m, 105, sigma=1.0) + 3.0 * fbm2d(m, 6, 3, 106)
    rough += inside_m * (9.0 + 5.0 * snail_m)
    save_gray(rough, "dial_rough.png")

    h = 0.0045 * print_m                                      # raised fired print, ~4.5 um
    h += 0.0009 * fbm2d(m, 40, 3, 107)                        # gentle enamel waviness
    h += 0.00015 * white2d(m, 108, sigma=1.0)                 # micro orange-peel
    h += inside_m * 0.0006 * snail_m                          # snailing in the recessed seconds
    save_rgb(to_normal(h, pm), "dial_normal.png")


# --------------------------------------------------------------------------- 2a. cotes de geneve
def build_cotes():
    n, ext = 2048, 20.0
    N = n * SS
    p = 2 * ext / n
    alpha = math.radians(30.0)
    W = 2.1                 # stripe width
    R = 12.0                # wheel (arc) radius
    d_off = 0.55 * R        # wheel centre line offset from the stripe centre
    A = 0.038               # scallop depth across a stripe (mm) -> ~4 deg max tilt
    pitch = 0.08            # fine arc grain pitch
    a_grain = 0.0019
    tab = periodic_table([(4096, 1.0), (16384, 0.6)], 201)
    tab_sp = sparse_table(4096, 0.06, 202, sigma=0.8)
    ca, sa = math.cos(alpha), math.sin(alpha)

    def band(y0, y1):
        x, y, _ = coords(N, ext, y0, y1)
        s = x * ca + y * sa
        t = -x * sa + y * ca
        k = np.round(t / W)
        tl = t - k * W
        u = 2.0 * tl / W
        h = A * (u * u + 0.25 * u)                      # scalloped, slightly asymmetric
        tc = k * W + d_off
        f = s - np.sqrt(np.maximum(R * R - (t - tc) ** 2, 0.0))
        g = sample_table(tab, f, 4096 * pitch) + 0.5 * sample_table(tab_sp, f, 4096 * pitch * 2.0)
        return (h + a_grain * g).astype(np.float32)

    log("cotes: height")
    h2 = render_bands(N, band)
    h = resize_f(h2, n)
    del h2
    h += 0.0025 * fbm2d(n, 4, 3, 203)
    save_rgb(to_normal(h, p), "cotes_n.png")

    log("cotes: rough")
    x, y, _ = coords(n, ext)
    s = x * ca + y * sa
    t = -x * sa + y * ca
    k = np.round(t / W)
    tc = k * W + d_off
    f = s - np.sqrt(np.maximum(R * R - (t - tc) ** 2, 0.0))
    g = sample_table(tab, f, 4096 * pitch)
    rough = 75.0 + 7.0 * g + 4.0 * fbm2d(n, 5, 3, 204) + 2.0 * white2d(n, 205, sigma=0.8)
    save_gray(np.clip(rough, 58, 92), "cotes_r.png")


# --------------------------------------------------------------------------- 2b. perlage (tileable)
def build_perlage():
    n, T = 2048, 9.2
    N = n * SS
    ppm = N / T
    sp, r0 = 1.15, 0.80
    rows = cols = 8
    margin = 1.0
    M = int(margin * ppm)
    C = N + 2 * M
    h = np.zeros((C, C), np.float32)
    rough = np.full((C, C), 110.0, np.float32)
    rng = np.random.default_rng(301)
    jit = rng.uniform(-0.035, 0.035, (rows, cols, 2))
    depth = 0.009 * rng.uniform(0.75, 1.25, (rows, cols))
    tilt = rng.normal(0.0, 0.0018, (rows, cols, 2))
    rvar = rng.uniform(-7.0, 7.0, (rows, cols))
    phase = rng.uniform(0, 100, (rows, cols))
    tabs = [periodic_table([(512, 1.0), (2048, 0.55)], 310 + i) for i in range(6)]
    sp_tab = sparse_table(512, 0.05, 320, sigma=0.7)
    pitch = 0.021
    a_grain = 0.00042
    Rpx = int(r0 * ppm) + 3

    log("perlage: spots")
    for gi in range(-1, rows + 1):
        for gj in range(-1, cols + 1):
            ii, jj = gi % rows, gj % cols
            cx = gj * sp + (0.5 * sp if (gi % 2) else 0.0) + jit[ii, jj, 0]
            cy = gi * sp + jit[ii, jj, 1]
            X = (cx + margin) * ppm
            Y = (cy + margin) * ppm
            x0, x1 = int(X) - Rpx, int(X) + Rpx + 1
            y0, y1 = int(Y) - Rpx, int(Y) + Rpx + 1
            if x1 <= 0 or y1 <= 0 or x0 >= C or y0 >= C:
                continue
            x0c, x1c, y0c, y1c = max(0, x0), min(C, x1), max(0, y0), min(C, y1)
            xs = (np.arange(x0c, x1c, dtype=np.float32) + 0.5 - X) / ppm
            ys = (np.arange(y0c, y1c, dtype=np.float32) + 0.5 - Y) / ppm
            dx, dy = xs[None, :], ys[:, None]
            rho = np.sqrt(dx * dx + dy * dy)
            cov = np.clip((r0 - rho) * ppm + 0.5, 0, 1)
            if cov.max() <= 0:
                continue
            ang = np.arctan2(dy, dx)
            tab = tabs[(ii * cols + jj) % len(tabs)]
            g = sample_table(tab, rho + phase[ii, jj], 512 * pitch)
            g += 0.6 * sample_table(sp_tab, rho + phase[ii, jj] * 0.37, 512 * pitch * 2.5)
            g *= 1.0 + 0.35 * np.sin(3.0 * ang + phase[ii, jj])      # swirl sheen
            hs = (-depth[ii, jj] * (1.0 - (rho / r0) ** 2) + a_grain * g
                  + tilt[ii, jj, 0] * dx + tilt[ii, jj, 1] * dy)
            rs = 110.0 + rvar[ii, jj] + 6.0 * g
            reg = h[y0c:y1c, x0c:x1c]
            reg *= (1 - cov)
            reg += cov * hs
            regr = rough[y0c:y1c, x0c:x1c]
            regr *= (1 - cov)
            regr += cov * rs

    log("perlage: maps")
    h = resize_f(h[M:M + N, M:M + N], n)
    rough = resize_f(rough[M:M + N, M:M + N], n)
    h += 0.0012 * fbm2d(n, 3, 3, 330, tile=True)
    rough += 2.5 * white2d(n, 331, sigma=0.8, tile=True)
    save_rgb(to_normal(h, T / n, periodic=True), "perlage_n.png")
    save_gray(np.clip(rough, 88, 132), "perlage_r.png")


# --------------------------------------------------------------------------- 2c. sunburst
def radial_grain(N, ext, pitch, seed, sparse=False, jmin=6, jmax=16):
    """Radial scratch field with ~constant pitch (mm) regardless of radius: blend between
    angular noise tables of increasing resolution as r grows."""
    tabs = {}
    for j in range(jmin, jmax + 2):
        if sparse:
            tabs[j] = sparse_table(2 ** j, 0.08, seed + j, sigma=0.8)
        else:
            tabs[j] = periodic_table([(2 ** j, 1.0)], seed + j, samples_per_knot=4)

    def band(y0, y1):
        x, y, _ = coords(N, ext, y0, y1)
        r = np.sqrt(x * x + y * y)
        th = np.arctan2(y, x) / TAU + 0.5          # cycles
        jf = np.log2(np.maximum(TAU * r / pitch, 2.0))
        jf = np.clip(jf, jmin, jmax + 0.999)
        j0 = np.floor(jf).astype(np.int32)
        w = (jf - j0).astype(np.float32)
        out = np.zeros_like(r)
        for j in range(jmin, jmax + 1):
            m = j0 == j
            if not m.any():
                continue
            a = sample_table(tabs[j], th[m], 1.0)
            b = sample_table(tabs[j + 1], th[m], 1.0)
            out[m] = a * (1 - w[m]) + b * w[m]
        return out
    return band


def build_sunburst():
    n, ext = 2048, 8.0
    N = n * SS
    p = 2 * ext / n
    fine = radial_grain(N, ext, 0.032, 401)
    coarse = radial_grain(N, ext, 0.16, 420, sparse=True)
    log("sunburst: height")
    h2 = render_bands(N, lambda a, b: 0.00085 * fine(a, b) + 0.0009 * coarse(a, b))
    h = resize_f(h2, n)
    del h2
    h += 0.0015 * fbm2d(n, 3, 3, 430)
    save_rgb(to_normal(h, p), "sunburst_n.png")
    log("sunburst: rough")
    g = resize_f(render_bands(N, fine), n)
    rough = 70.0 + 5.5 * g + 3.0 * fbm2d(n, 4, 3, 431) + 1.5 * white2d(n, 432, sigma=0.8)
    save_gray(np.clip(rough, 58, 84), "sunburst_r.png")


# --------------------------------------------------------------------------- 2d. circular graining
def build_graining():
    n, ext = 2048, 7.0
    N = n * SS
    p = 2 * ext / n
    pitch = 0.028
    tab = periodic_table([(4096, 1.0), (16384, 0.55)], 501)
    tab_sp = sparse_table(2048, 0.05, 502, sigma=0.8)
    amp_mod2 = fbm2d(N, 6, 3, 503)          # low-frequency amplitude modulation (cutter chatter)

    def band(y0, y1):
        x, y, _ = coords(N, ext, y0, y1)
        r = np.sqrt(x * x + y * y)
        th = np.arctan2(y, x)
        rr = r + 0.004 * np.sin(5.0 * th)   # the rings are very slightly out of round
        g = sample_table(tab, rr, 4096 * pitch) * (1.0 + 0.35 * amp_mod2[y0:y1])
        g += 0.7 * sample_table(tab_sp, rr, 2048 * pitch * 6.0)
        return (0.0005 * g).astype(np.float32)

    log("graining: height")
    h2 = render_bands(N, band)
    del amp_mod2
    h = resize_f(h2, n)
    del h2
    h += 0.0012 * fbm2d(n, 3, 3, 504)
    save_rgb(to_normal(h, p), "graining_n.png")
    log("graining: rough")
    x, y, _ = coords(n, ext)
    r = np.sqrt(x * x + y * y)
    g = sample_table(tab, r, 4096 * pitch)
    rough = 70.0 + 5.0 * g + 3.0 * fbm2d(n, 4, 3, 505) + 1.5 * white2d(n, 506, sigma=0.8)
    save_gray(np.clip(rough, 58, 82), "graining_r.png")


# --------------------------------------------------------------------------- 2e. guilloche caseback
def build_guilloche():
    n, ext = 4096, 23.0
    N = n * SS
    p = 2 * ext / n
    RB = 19.5            # polished border starts here
    RC = 0.9             # polished centre dot
    RS0, RS1 = 4.6, 5.0  # separator ring between rosette and barleycorn
    p1, n1, A1 = 0.38, 12, 0.20      # rosette: coherent waves
    p2, n2, A2 = 0.42, 24, 0.16      # barleycorn: alternating-phase waves
    D = 0.05                         # groove depth
    STEP = 0.015                     # border sits slightly proud of the turned field
    chat = periodic_table([(384, 1.0), (1536, 0.35)], 601)

    def band(y0, y1):
        x, y, _ = coords(N, ext, y0, y1)
        r = np.sqrt(x * x + y * y)
        th = np.arctan2(y, x)
        rsafe = np.maximum(r, 0.25)
        # rosette (coherent wave lines)
        a1 = A1 * smoothstep(RC, 3.2, r)
        w1 = a1 * np.cos(n1 * th)
        q = r - w1
        d1 = np.abs(q - p1 * np.round(q / p1))
        d1 /= np.sqrt(1.0 + (a1 * n1 * np.abs(np.sin(n1 * th)) / rsafe) ** 2)
        h1 = -D * np.clip(1.0 - d1 / (p1 * 0.5), 0, 1)
        # barleycorn (two families, phase alternating ring to ring)
        a2 = A2 * smoothstep(RS1, RS1 + 1.6, r)
        w2 = a2 * np.sin(n2 * th)
        ke = 2.0 * np.round((r - w2) / (2 * p2))
        de = np.abs(r - w2 - ke * p2)
        ko = 2.0 * np.round((r + w2 - p2) / (2 * p2)) + 1.0
        do = np.abs(r + w2 - ko * p2)
        d2 = np.minimum(de, do)
        d2 /= np.sqrt(1.0 + (a2 * n2 * np.abs(np.cos(n2 * th)) / rsafe) ** 2)
        hw2 = (p2 + 2.0 * A2) * 0.5
        h2 = -D * np.clip(1.0 - d2 / hw2, 0, 1)
        # cutter chatter along the grooves (tiny depth modulation)
        c = 1.0 + 0.025 * sample_table(chat, th / TAU + r * 0.11, 1.0)
        h1 *= c
        h2 *= c
        # zones
        z_ros = smoothstep(RC - 0.01, RC + 0.01, r) * (1 - smoothstep(RS0 - 0.01, RS0 + 0.01, r))
        z_bar = smoothstep(RS1 - 0.01, RS1 + 0.01, r) * (1 - smoothstep(RB - 0.01, RB + 0.01, r))
        h = h1 * z_ros + h2 * z_bar
        # incised fine rings at the zone edges, border step
        for rc in (RC, RS0, RS1):
            h -= 0.012 * np.clip(1.0 - np.abs(r - rc) / 0.035, 0, 1)
        h += STEP * smoothstep(RB - 0.02, RB + 0.02, r)
        return h.astype(np.float32)

    log("guilloche: height (8192^2, banded)")
    h2 = render_bands(N, band, band=256)
    h = resize_f(h2, n)
    del h2
    h += 0.004 * fbm2d(n, 3, 3, 602)
    save_rgb(to_normal(h, p), "guilloche_n.png")

    log("guilloche: rough")
    x, y, _ = coords(n, ext)
    r = np.sqrt(x * x + y * y)
    depth = np.clip(-h / D, 0, 1)                          # 0 at crest, 1 at groove bottom
    flank = 1.0 - (2.0 * depth - 1.0) ** 2
    field = 54.0 + 13.0 * flank + 1.5 * white2d(n, 603, sigma=1.3) + 2.5 * fbm2d(n, 6, 3, 604)
    border = 25.0 + 2.0 * fbm2d(n, 5, 3, 605) + 1.0 * white2d(n, 606, sigma=1.0)
    in_border = smoothstep(RB - 0.02, RB + 0.02, r)
    centre = (1 - smoothstep(RC - 0.02, RC + 0.02, r)) + smoothstep(RS0, RS0 + 0.01, r) * (1 - smoothstep(RS1 - 0.01, RS1, r))
    rough = field * (1 - in_border) + border * in_border
    rough = rough * (1 - centre) + (28.0 + 2.0 * fbm2d(n, 8, 2, 607)) * centre
    save_gray(rough, "guilloche_r.png")


# --------------------------------------------------------------------------- 2f. brushed steel (tileable)
def build_brushed():
    n, T = 1024, 4.0
    N = n * SS
    ppm = N / T
    rng = np.random.default_rng(701)
    # per-row scratch profile (periodic in v by construction)
    prof = rng.standard_normal(N).astype(np.float32)
    prof = blur_rows_periodic(prof, 1.6)
    prof /= prof.std()
    deep = np.zeros(N, np.float32)
    idx = rng.random(N) < 0.012
    deep[idx] = -np.abs(rng.standard_normal(idx.sum())).astype(np.float32)
    deep = blur_rows_periodic(deep, 2.2)
    deep /= deep.std()
    mod = 1.0 + 0.30 * fbm2d(N, 6, 3, 702, tile=True)
    h2 = (0.00030 * prof[:, None] + 0.00035 * deep[:, None]) * mod
    # isolated long scratches of finite length (wrapping in u)
    xs = np.arange(N, dtype=np.float32)
    for _ in range(70):
        row = rng.uniform(0, N)
        start = rng.uniform(0, N)
        length = rng.uniform(0.25, 2.5) * ppm
        d = rng.uniform(0.0003, 0.0010)
        sig = rng.uniform(1.0, 2.5)
        rr = np.arange(int(row) - 8, int(row) + 9)
        prof_r = np.exp(-0.5 * ((rr - row) / sig) ** 2).astype(np.float32)
        du = np.mod(xs - start, N)
        along = np.clip(np.minimum(du, length - du) / (0.15 * ppm), 0, 1)
        h2[rr % N, :] -= d * prof_r[:, None] * along[None, :]
    log("brushed: maps")
    h = resize_f(h2, n)
    h += 0.0008 * fbm2d(n, 3, 3, 703, tile=True)
    save_rgb(to_normal(h, T / n, periodic=True), "brushed_n.png")
    g = resize_f(np.repeat(prof[:, None], N, axis=1) * mod, n)
    rough = 86.0 + 7.0 * g + 3.0 * fbm2d(n, 5, 3, 704, tile=True) + 2.0 * white2d(n, 705, sigma=0.8, tile=True)
    save_gray(np.clip(rough, 70, 104), "brushed_r.png")


# --------------------------------------------------------------------------- main
BUILDERS = {
    "dial": build_dial,
    "cotes": build_cotes,
    "perlage": build_perlage,
    "sunburst": build_sunburst,
    "graining": build_graining,
    "guilloche": build_guilloche,
    "brushed": build_brushed,
}


def main(argv):
    os.makedirs(TEX, exist_ok=True)
    targets = [a for a in argv if a in BUILDERS] or list(BUILDERS)
    unknown = [a for a in argv if a not in BUILDERS]
    if unknown:
        print("unknown targets:", unknown, "- choose from", list(BUILDERS))
        return 2
    for t in targets:
        t0 = time.time()
        log(f"== {t}")
        BUILDERS[t]()
        log(f"== {t} done in {time.time() - t0:.1f}s")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
