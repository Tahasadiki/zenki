"""SŌRAN — the edit. Each shot: duration + a render function (t in seconds within the shot, global frame f).
python film.py [--from S] [--to S] [--fps 24] [--scale 1.0] [--out film.mp4] [--stills t1,t2,...]"""
import sys, math, argparse, subprocess, os
import numpy as np, cv2
from comp import *
import audio as AU

SHOTS = []
def shot(name, dur):
    def deco(fn): SHOTS.append((name, dur, fn)); return fn
    return deco

def mv(t, dur, a, b, e=ease_io):
    u = e(min(1, max(0, t / dur)))
    return tuple(lerp(x, y, u) for x, y in zip(a, b)) if isinstance(a, tuple) else lerp(a, b, u)

def shake(t, t0, k, decay=7, f=0):
    if t < t0: return (0, 0)
    a = k * math.exp(-(t - t0) * decay)
    r = rng(int(t * 48) + 13)
    return (r.uniform(-a, a), r.uniform(-a, a))

def on_twos(t): return math.floor(t * 12) / 12

DUSK = dict(lift=(0.01, 0.0, 0.025), gain=(1.02, 0.98, 1.0), sat=1.05, contrast=1.04)
STORM = dict(lift=(0.0, 0.0, 0.03), gain=(0.88, 0.92, 1.08), sat=0.92, contrast=1.1)

# ===================================================================== ACT I — the meeting
@shot('s01_establish', 4.6)
def _(t, f):
    D = 4.6
    img = camera('s01_establish', zoom=mv(t, D, 1.0, 1.12), cx=0.5, cy=mv(t, D, 0.42, 0.5), par=(mv(t, D, -0.012, 0.012), 0.0), dolly=mv(t, D, 0.0, 0.06))
    img = petals_fast(img, t, seed=1, n=70, k=1.0)
    return grade(img, **DUSK)

@shot('s02_hayate_back', 3.0)
def _(t, f):
    D = 3.0
    img = camera('s02_hayate_back', zoom=mv(t, D, 1.04, 1.16), cx=mv(t, D, 0.47, 0.5), cy=0.55, par=(mv(t, D, 0.01, -0.012), 0))
    img = petals_fast(img, t + 3, seed=2, n=50, k=0.9, big=1.3)
    return grade(img, **DUSK)

@shot('s03_hayate_eyes', 2.6)
def _(t, f):
    D = 2.6
    opened = t > 0.75
    name = 's03_hayate_eyes' if opened or not os.path.exists(os.path.join(ROOT, 'out', 's03_closed.png')) else 's03_closed'
    z = mv(t, D, 1.18, 1.05, ease_o)
    img = camera(name, zoom=z, cx=0.53, cy=0.42, par=(mv(t, D, -0.006, 0.006), 0))
    if opened:
        k = math.exp(-(t - 0.75) * 5)
        img = flash(img, k * 0.35)
        lay = np.zeros_like(img)
        img = img + glow(lay, 10, 1.0)
    return grade(img, **DUSK)

@shot('s04_kurenai_face', 2.4)
def _(t, f):
    D = 2.4
    img = camera('s04_kurenai_face', zoom=mv(t, D, 1.05, 1.15), cx=0.5, cy=0.42, par=(mv(t, D, 0.008, -0.008), 0))
    lay = embers(np.zeros_like(img), t, seed=4, n=70, k=0.9, rise=220)
    img = img + glow(lay, 6, 0.8)
    return grade(img, **DUSK)

@shot('s05_flame_blade', 2.6)
def _(t, f):
    D = 2.6
    img = camera('s05_flame_blade', boil=True, t=t, zoom=mv(t, D, 1.0, 1.1), cx=0.5, cy=0.5, rot=mv(t, D, -1.5, 0.5))
    ign = sstep(0.35, 0.6, t)
    d = depth('s05_flame_blade')
    warm = cv2.resize(((load('s05_flame_blade')[..., 0] - load('s05_flame_blade')[..., 2]) > 0.35).astype(np.float32), (W, H))
    warm = cv2.GaussianBlur(warm, (0, 0), 25)
    img = heat_haze(img, t, k=3.0 * ign, mask=warm)
    img = img * (0.55 + 0.45 * ign)  # flames light up the frame
    lay = embers(np.zeros_like(img), t, seed=5, n=120, k=ign, rise=300)
    img = img + glow(lay, 8, 1.0) + warm[..., None] * np.array([0.5, 0.18, 0.03]) * ign * 0.6
    if 0.35 < t < 0.55: img = flash(img, 0.4 * (1 - (t - 0.35) / 0.2))
    return grade(img, **DUSK)

@shot('s06_standoff', 3.3)
def _(t, f):
    D = 3.3
    img = camera('s06_standoff', zoom=mv(t, D, 1.0, 1.06), cx=0.5, cy=0.52, par=(0, mv(t, D, 0.004, -0.004)), dolly=mv(t, D, 0, 0.05))
    img = petals_fast(img, t + 9, seed=6, n=110, k=1.0, wind=(-260, 90))
    return grade(img, **DUSK)

# ===================================================================== ACT II — clash
@shot('s07_hayate_dash', 1.3)
def _(t, f):
    D = 1.3
    tt = on_twos(t)
    img = camera('s07_hayate_dash', boil=True, t=t, zoom=mv(tt, D, 1.08, 1.22, ease_i), cx=mv(tt, D, 0.46, 0.54), cy=0.52, par=(mv(tt, D, 0.02, -0.03), 0))
    img = streak_lines(img, f, angle=180, k=0.85, n=70, seed=7)
    return grade(img, **DUSK)

@shot('s08_kurenai_dash', 1.3)
def _(t, f):
    D = 1.3
    tt = on_twos(t)
    img = camera('s08_kurenai_dash', boil=True, t=t, zoom=mv(tt, D, 1.08, 1.25, ease_i), cx=mv(tt, D, 0.54, 0.46), cy=0.52, par=(mv(tt, D, -0.02, 0.03), 0))
    img = streak_lines(img, f, angle=0, k=0.85, n=70, seed=8)
    lay = embers(np.zeros_like(img), t, seed=8, n=80, k=1.0, rise=-600)
    return grade(img + glow(lay, 5, 0.6), **DUSK)

CLASH_SPARKS = Sparks(W * 0.33, H * 0.63, n=420, speed=(800, 3200), seed=91)
@shot('s09_clash', 3.2)
def _(t, f):
    D = 3.2
    # impact frames first, then slow push with sparks
    if t < 0.08: return impact_frame(camera('s09_clash', zoom=1.12), 0)
    if t < 0.14: return impact_frame(camera('s09_clash', zoom=1.1), 1)
    te = t - 0.14
    sh = shake(te, 0, 26, 5)
    img = camera('s09_clash', boil=True, t=t, zoom=mv(te, D, 1.1, 1.18, ease_o), cx=0.5, cy=0.48, par=(mv(te, D, -0.01, 0.01), 0), shake=sh)
    img = shockwave(img, W * 0.33, H * 0.63, te * 1900, width=55, k=22, ring=0.5 * max(0, 1 - te * 1.3))
    lay = CLASH_SPARKS.draw(np.zeros_like(img), te * 0.6)
    img = img + glow(lay, 6, 0.9)
    img = flash(img, 0.6 * math.exp(-te * 7))
    img = speed_lines(img, f, W * 0.33, H * 0.63, k=0.55 * max(0, 1 - te * 0.8), inner=0.3, seed=9)
    return grade(img, **DUSK)

@shot('s10a_slash', 1.1)
def _(t, f):
    D = 1.1; tt = on_twos(t)
    img = camera('s10a_slash', zoom=mv(tt, D, 1.2, 1.08, ease_o), cx=0.5, cy=0.5, rot=mv(tt, D, 4, -2, ease_o), shake=shake(t, 0.05, 18, 8))
    img = motion_blur(img, 0, 30 * max(0, 1 - t * 4))
    img = speed_lines(img, f, W * 0.5, H * 0.5, k=0.5, seed=10)
    return grade(img, **DUSK)

PARRY_SPARKS = Sparks(W * 0.52, H * 0.42, n=260, seed=111)
@shot('s10b_parry', 1.0)
def _(t, f):
    D = 1.0; tt = on_twos(t)
    img = camera('s10b_parry', boil=True, t=t, zoom=mv(tt, D, 1.12, 1.2), cx=0.5, cy=0.48, shake=shake(t, 0.12, 22, 7))
    lay = PARRY_SPARKS.draw(np.zeros_like(img), t - 0.12)
    img = img + glow(lay, 6, 0.9)
    if 0.12 < t < 0.2: img = flash(img, 0.5)
    return grade(img, **DUSK)

@shot('s10c_kick', 1.2)
def _(t, f):
    D = 1.2; tt = on_twos(t)
    img = camera('s10c_kick', zoom=mv(tt, D, 1.05, 1.18, ease_o), cx=mv(tt, D, 0.45, 0.55), cy=0.5, rot=mv(tt, D, -3, 3), shake=shake(t, 0.35, 30, 6))
    img = radial_blur(img, W * 0.5, H * 0.5, 0.05 * max(0, 1 - t * 2), 6)
    if 0.35 < t < 0.4: return impact_frame(img, 0)
    img = speed_lines(img, f, W * 0.5, H * 0.5, k=0.6 * sstep(0.3, 0.4, t), seed=11)
    return grade(img, **DUSK)

@shot('s11_firewave', 2.5)
def _(t, f):
    D = 2.5
    img = camera('s11_firewave', boil=True, t=t, zoom=mv(t, D, 1.0, 1.15, ease_o), cx=0.5, cy=0.5, par=(mv(t, D, 0.0, -0.02), 0), shake=shake(t, 0.2, 18, 2.5))
    img = heat_haze(img, t, k=4.0)
    lay = embers(np.zeros_like(img), t, seed=12, n=160, k=1.0, rise=400)
    img = img + glow(lay, 6, 0.8)
    img = flash(img, 0.45 * math.exp(-max(0, t - 0.2) * 6) * (t > 0.2))
    return grade(img, **DUSK)

# ===================================================================== ACT III — storm
@shot('s12_leap', 2.3)
def _(t, f):
    D = 2.3
    img = camera('s12_leap', zoom=mv(t, D, 1.2, 1.0, ease_o), cx=0.5, cy=mv(t, D, 0.6, 0.45, ease_o), par=(0, mv(t, D, 0.02, -0.01)))
    img = petals_fast(img, t + 20, seed=13, n=40, k=0.7, wind=(-60, 300))
    return grade(img, **STORM)

@shot('s13_lightning', 2.9)
def _(t, f):
    D = 2.9
    strike = 0.55
    img = camera('s13_lightning', boil=True, t=t, zoom=mv(t, D, 1.0, 1.1), cx=0.5, cy=0.45, shake=shake(t, strike, 30, 4))
    img = img * (0.6 + 0.4 * sstep(strike, strike + 0.05, t))
    lay = np.zeros_like(img)
    if strike - 0.02 < t < strike + 0.5:
        k = 1.0 if t < strike + 0.15 else 1 - (t - strike - 0.15) / 0.35
        lightning(lay, (W * 0.78, -50), (W * 0.88, H * 0.42), seed=int(t * 30) + 3, width=6, k=k, branches=4)
    if t > strike:
        for i in range(3):
            lightning(lay, (W * (0.88 - 0.1 * i), H * (0.42 + 0.07 * i)), (W * (0.66 - 0.06 * i) + 30 * math.sin(t * 9 + i), H * (0.62 + 0.08 * math.cos(t * 7 + i))), seed=int(t * 24) * 7 + i, width=2, k=0.8, branches=1)
    img = img + glow(lay, 8, 1.2)
    if strike < t < strike + 0.06: return impact_frame(img, 0)
    img = flash(img, 0.55 * math.exp(-max(0, t - strike) * 5) * (t > strike))
    return grade(img, **STORM)

@shot('s14_fire_tornado', 2.6)
def _(t, f):
    D = 2.6
    img = camera('s14_fire_tornado', boil=True, t=t, zoom=mv(t, D, 1.15, 1.02), cx=0.5, cy=mv(t, D, 0.55, 0.45), par=(mv(t, D, 0.015, -0.015), 0), shake=shake(t, 0.0, 6, 0.5))
    img = heat_haze(img, t, k=4.5)
    lay = embers(np.zeros_like(img), t, seed=14, n=220, k=1.2, rise=600)
    img = img + glow(lay, 6, 0.8)
    return grade(img, **STORM)

@shot('s15a_eye_h', 0.9)
def _(t, f):
    img = camera('s15a_eye_h', zoom=mv(t, 0.9, 1.25, 1.1, ease_o), cx=0.5, cy=0.5)
    lay = np.zeros_like(img)
    lightning(lay, (W * 0.1, H * 0.2), (W * 0.35, H * 0.5), seed=int(t * 24), width=2, k=0.7, branches=1)
    return grade(img + glow(lay, 6, 1.0), **STORM)

@shot('s15b_eye_k', 0.9)
def _(t, f):
    img = camera('s15b_eye_k', zoom=mv(t, 0.9, 1.25, 1.1, ease_o), cx=0.5, cy=0.5)
    img = heat_haze(img, t, k=2.5)
    lay = embers(np.zeros_like(img), t, seed=15, n=80, k=1.0, rise=500)
    return grade(img + glow(lay, 5, 0.8), **STORM)

@shot('s16a_dive', 1.0)
def _(t, f):
    tt = on_twos(t)
    img = camera('s16a_dive', boil=True, t=t, zoom=mv(tt, 1.0, 1.0, 1.3, ease_i), cx=0.5, cy=0.5, rot=mv(tt, 1.0, -4, 4))
    img = radial_blur(img, W / 2, H / 2, 0.06, 6)
    img = speed_lines(img, f, W / 2, H / 2, k=0.75, seed=16)
    return grade(img, **STORM)

@shot('s16b_rise', 1.0)
def _(t, f):
    tt = on_twos(t)
    img = camera('s16b_rise', boil=True, t=t, zoom=mv(tt, 1.0, 1.0, 1.3, ease_i), cx=0.5, cy=0.5, rot=mv(tt, 1.0, 4, -4))
    img = radial_blur(img, W / 2, H / 2, 0.06, 6)
    img = speed_lines(img, f, W / 2, H / 2, k=0.75, seed=17, color=(1.0, 0.85, 0.7))
    return grade(img, **STORM)

COL_SPARKS = Sparks(W * 0.42, H * 0.33, n=700, speed=(1200, 4200), seed=211, colors=((1, 1, 1), (.6, .85, 1), (1, .6, .25)), grav=300, life=(0.4, 1.4))
@shot('s17_collision', 2.8)
def _(t, f):
    D = 2.8
    seq = [(0.0, 0.06, 0), (0.06, 0.12, 1), (0.12, 0.18, 0), (0.18, 0.24, 1)]
    for a, b, m in seq:
        if a <= t < b: return impact_frame(camera('s17_collision', zoom=1.2 - a), m)
    te = t - 0.24
    img = camera('s17_collision', boil=True, t=t, zoom=mv(te, D, 1.15, 1.0, ease_o), cx=0.5, cy=0.5, shake=shake(te, 0, 40, 2.2))
    img = shockwave(img, W * 0.42, H * 0.33, te * 1500, width=80, k=30, ring=0.6 * max(0, 1 - te))
    lay = COL_SPARKS.draw(np.zeros_like(img), te * 0.7)
    lay2 = np.zeros_like(img)
    for i in range(6):
        a = i / 6 * 2 * math.pi + 0.4
        if te < 0.6: lightning(lay2, (W * 0.42, H * 0.33), (W * 0.42 + math.cos(a) * 900, H * 0.33 + math.sin(a) * 500), seed=int(te * 30) * 11 + i, width=3, k=1 - te / 0.6)
    img = img + glow(lay + lay2, 8, 1.0)
    img = flash(img, min(1, 0.95 * math.exp(-te * 1.4) + sstep(1.9, 2.5, te) * 0.0))
    return grade(img, **STORM)

# ===================================================================== ACT IV — one cut
@shot('s18_aftermath', 3.9)
def _(t, f):
    D = 3.9
    img = camera('s18_aftermath', zoom=mv(t, D, 1.12, 1.0, ease_o), cx=0.5, cy=0.5, par=(mv(t, D, -0.01, 0.01), 0), dolly=mv(t, D, 0.05, 0))
    img = flash(img, 0.85 * math.exp(-t * 2.2))
    img = petals_fast(img, t + 40, seed=18, n=40, k=sstep(1.5, 3.0, t), wind=(-80, 40))
    return grade(img, **DUSK)

@shot('s18b_sheath', 2.6)
def _(t, f):
    D = 2.6
    img = camera('s18b_sheath', zoom=mv(t, D, 1.04, 1.12), cx=0.5, cy=0.45, par=(mv(t, D, 0.006, -0.006), 0))
    click = 2.0
    if t > click: img = flash(img, 0.25 * math.exp(-(t - click) * 10))
    return grade(img, **DUSK)

BREAK_SPARKS = Sparks(W * 0.55, H * 0.45, n=120, seed=241, speed=(300, 1200))
@shot('s19_broken', 2.7)
def _(t, f):
    D = 2.7
    img = camera('s19_broken', zoom=mv(t, D, 1.0, 1.1), cx=0.5, cy=0.45, par=(mv(t, D, -0.006, 0.006), 0), shake=shake(t, 0.1, 8, 6))
    lay = BREAK_SPARKS.draw(np.zeros_like(img), t - 0.1)
    return grade(img + glow(lay, 5, 0.7), **DUSK)

@shot('s20_torii_cut', 2.9)
def _(t, f):
    D = 2.9
    img = camera('s20_torii_cut', zoom=mv(t, D, 1.0, 1.08), cx=0.5, cy=mv(t, D, 0.42, 0.5), shake=shake(t, 1.6, 14, 3))
    return grade(img, **DUSK)

@shot('s21_final', 5.2)
def _(t, f):
    D = 5.2
    img = camera('s21_final', zoom=mv(t, D, 1.12, 1.0), cx=0.5, cy=mv(t, D, 0.55, 0.48), par=(mv(t, D, 0.01, -0.01), 0), dolly=mv(t, D, 0.05, 0.0))
    img = petals_fast(img, t + 60, seed=21, n=90, k=1.0)
    img = fade(img, sstep(3.9, 5.1, t))
    return grade(img, **DUSK)

# ===================================================================== timeline
def timeline():
    out, t = [], 0.0
    for name, dur, fn in SHOTS:
        out.append((t, t + dur, name, fn)); t += dur
    return out, t

def title_overlay(img, T):
    """Opening title and end card, drawn with PIL in a CJK serif."""
    from PIL import Image, ImageDraw, ImageFont
    def card(alpha, lines):
        if alpha <= 0: return img
        pil = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
        ov = Image.new('RGBA', pil.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
        for text, size, y, col in lines:
            fnt = ImageFont.truetype(FONT if any(ord(c) > 0x2E80 for c in text) else LATIN, size)
            w = d.textlength(text, font=fnt)
            for dx, dy in ((0, 3), (2, 2)):
                d.text(((W - w) / 2 + dx, y + dy), text, font=fnt, fill=(0, 0, 0, int(120 * alpha)))
            w = d.textlength(text, font=fnt)
            d.text(((W - w) / 2, y), text, font=fnt, fill=col + (int(255 * alpha),))
        pil = Image.alpha_composite(pil.convert('RGBA'), ov).convert('RGB')
        return np.asarray(pil).astype(np.float32) / 255
    a = sstep(1.0, 1.8, T) * (1 - sstep(3.6, 4.4, T))
    img = card(a, [('双嵐', 190, 230, (248, 242, 234)), ('S Ō R A N', 36, 470, (248, 242, 234))])
    S = {n: t0 for t0, t1, n, _ in timeline()[0]}
    img = namecard(img, T - S['s03_hayate_eyes'] - 0.9, '疾風', 'HAYATE', 'THE GALE  ·  LIGHTNING SCHOOL', left=True, accent=(140, 210, 255))
    img = namecard(img, T - S['s04_kurenai_face'] - 0.35, '紅', 'KURENAI', 'THE CRIMSON  ·  FLAME SCHOOL', left=False, accent=(255, 140, 60))
    tl = timeline()[1]
    a2 = sstep(tl - 4.6, tl - 3.6, T) * (1 - sstep(tl - 1.2, tl - 0.3, T))
    img = card(a2, [('双嵐', 170, 240, (248, 242, 234)), ('SŌRAN  ·  TWIN STORMS', 34, 455, (238, 232, 226))])
    return img

def namecard(img, t, kanji, name, epithet, left=True, accent=(255, 255, 255), dur=1.6):
    """Anime-style character introduction: vertical kanji, name, epithet, accent rule; slides in."""
    if t < 0 or t > dur: return img
    from PIL import Image, ImageDraw, ImageFont
    a = sstep(0, 0.18, t) * (1 - sstep(dur - 0.25, dur, t))
    slide = (1 - ease_o(min(1, t / 0.3))) * 60 * (-1 if left else 1)
    pil = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).convert('RGBA')
    ov = Image.new('RGBA', pil.size, (0, 0, 0, 0)); d = ImageDraw.Draw(ov)
    fk, fn, fe = ImageFont.truetype(FONT, 120), ImageFont.truetype(FONT, 46), ImageFont.truetype(LATIN, 19)
    x0 = (110 if left else W - 110 - 130) + slide
    for i, ch in enumerate(kanji):
        for dx, dy, c in ((3, 4, (0, 0, 0, int(140 * a))), (0, 0, (250, 246, 240, int(255 * a)))):
            d.text((x0 + dx, 110 + i * 128 + dy), ch, font=fk, fill=c)
    tx = x0 + 150 if left else x0 - 20
    for text, fnt, y, c in ((name, fn, 128, (250, 246, 240)), (epithet, fe, 192, (220, 214, 222))):
        w = d.textlength(text, font=fnt)
        x = tx if left else tx - w
        d.text((x + 2, y + 3), text, font=fnt, fill=(0, 0, 0, int(140 * a)))
        d.text((x, y), text, font=fnt, fill=c + (int(255 * a),))
    rl = 120 * ease_o(min(1, t / 0.4))
    rx = tx if left else tx - rl
    d.rectangle([rx, 232, rx + rl, 235], fill=accent + (int(255 * a),))
    return np.asarray(Image.alpha_composite(pil, ov).convert('RGB')).astype(np.float32) / 255

FONT = os.path.join(ROOT, 'fonts', 'ShipporiMinchoB1-ExtraBold.ttf')
LATIN = '/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf'

def render_frame(T, f):
    for t0, t1, name, fn in timeline()[0]:
        if t0 <= T < t1:
            img = fn(T - t0, f); break
    else:
        img = np.zeros((H, W, 3), np.float32)
    img = vignette(img, 0.3)
    img = chroma(img, 1.2)
    img = title_overlay(img, T)
    img = grain(img, f, 0.025)
    img = img * (1 - sstep(0.0, 0.0001, 0) * 0)  # placeholder
    return np.clip(img, 0, 1)

# ===================================================================== sound
def build_audio(path):
    tl, D = timeline()
    S = {name: t0 for t0, t1, name, fn in tl}
    m = AU.Mix(D + 0.5)
    A1, A2, E3, A3, C4, D4, E4, F4, Bb3, A4, Bb4, D5, E5, Cs4, Fs4 = 55, 110, 164.8, 220, 261.6, 293.7, 329.6, 349.2, 233.1, 440, 466.2, 587.3, 659.3, 277.2, 370
    m.noise_bed(0, D, lambda t: 0.05 + 0.03 * math.sin(t * 0.6) + (0.07 if S['s12_leap'] <= t < S['s17_collision'] else 0), 250, 900, v=0.6)
    m.pad(0, S['s07_hayate_dash'], [A2, E3, A3], lambda t: sstep(0, 4, t) * 0.7 + sstep(S['s06_standoff'], S['s07_hayate_dash'], t) * 0.5, 800)
    m.pad(S['s09_clash'], S['s12_leap'], [A1, A2, E3, A3, C4], lambda t: 0.8, 1300)
    m.pad(S['s12_leap'], S['s17_collision'], [A2, Bb3, E3, A3, E4], lambda t: 0.4 + sstep(S['s12_leap'], S['s17_collision'], t) * 0.9, 1500)
    m.pad(S['s18_aftermath'], S['s20_torii_cut'], [A4, E5], lambda t: 0.25, 3000, saw=False)
    m.pad(S['s21_final'] - 1, D, [A2, Cs4, E4, Fs4, A3], lambda t: sstep(S['s21_final'] - 1, S['s21_final'] + 1, t) * (1 - sstep(D - 1.5, D, t)), 1300)
    for t, d, fr in [(1.0, 1.4, E4), (2.5, 0.5, F4), (3.1, 2.0, E4), (5.2, 0.6, D4), (5.8, 0.5, E4), (6.4, 2.4, A4), (9.0, 0.5, Bb4), (9.5, 1.2, A4), (10.8, 0.5, F4), (11.3, 1.8, E4)]:
        m.flute(t, d, fr)
    for t, d, fr in [(S['s21_final'] + 0.4, 1.4, E5), (S['s21_final'] + 1.9, 0.6, D5), (S['s21_final'] + 2.5, 2.4, A4)]:
        m.flute(t, d, fr, 0.15)
    s6 = S['s06_standoff']
    for i, t in enumerate([s6, s6 + 1.0, s6 + 1.8, s6 + 2.3, s6 + 2.7, s6 + 3.0]): m.taiko(t, 0.6 + i * 0.08, 70)
    m.whoosh(S['s07_hayate_dash'], 1.0, 300, 2000, 0.5, -0.4); m.whoosh(S['s08_kurenai_dash'], 1.0, 300, 2400, 0.5, 0.4)
    m.splash(S['s07_hayate_dash'] + 0.1, 0.35); m.splash(S['s08_kurenai_dash'] + 0.1, 0.35)
    tc = S['s09_clash']
    m.clash(tc, 1.1); m.clash(tc + 0.02, 0.7, 0.5, 5); m.boom(tc, 0.6); m.taiko(tc, 1.4, 46); m.splash(tc + 0.2, 0.5, 1.6)
    m.whoosh(S['s10a_slash'] - 0.15, 0.3, 800, 4000, 0.4); m.clash(S['s10a_slash'] + 0.08, 0.7, 1.1, 0.7, -0.3)
    m.clash(S['s10b_parry'] + 0.12, 0.8, 0.9, 0.8, 0.3); m.taiko(S['s10b_parry'] + 0.12, 0.6, 80)
    m.whoosh(S['s10c_kick'], 0.35, 200, 1500, 0.5); m.taiko(S['s10c_kick'] + 0.35, 1.2, 44); m.boom(S['s10c_kick'] + 0.35, 0.3)
    for i in range(10): m.taiko(S['s10a_slash'] + i * 0.33, 0.5 if i % 2 else 0.8, 80 if i % 2 else 60)
    m.whoosh(S['s11_firewave'], 1.2, 120, 600, 0.7); m.boom(S['s11_firewave'] + 0.2, 0.4)
    m.noise_bed(S['s05_flame_blade'] + 0.3, S['s06_standoff'], lambda t: 0.25, 100, 700, v=0.8, brown=True)
    m.noise_bed(S['s11_firewave'], S['s12_leap'] + 0.5, lambda t: 0.4 * (1 - sstep(S['s12_leap'] - 0.3, S['s12_leap'] + 0.5, t)), 80, 600, v=1.0, brown=True)
    m.whoosh(S['s12_leap'], 1.4, 200, 1200, 0.5)
    for t in (S['s12_leap'] + 0.4, S['s12_leap'] + 1.6): m.thunder(t, 0.4, near=False)
    ts = S['s13_lightning'] + 0.55
    m.thunder(ts, 1.1); m.boom(ts, 0.5); m.crackle(ts, S['s17_collision'], 0.12, 35)
    m.noise_bed(S['s14_fire_tornado'], S['s16a_dive'], lambda t: 0.5, 60, 500, v=1.0, brown=True)
    for i in range(14): m.taiko(S['s15a_eye_h'] + i * 0.13, 0.5 + i * 0.04, 72)
    m.whoosh(S['s16a_dive'], 1.0, 400, 4000, 0.6, -0.3); m.whoosh(S['s16b_rise'], 1.0, 300, 3500, 0.6, 0.3)
    tcol = S['s17_collision']
    m.boom(tcol, 1.2); m.clash(tcol, 1.2, 0.7, 2); m.clash(tcol + 0.02, 0.8, 0.35, 7); m.thunder(tcol + 0.05, 0.9); m.taiko(tcol, 1.6, 40)
    m.splash(tcol + 0.6, 0.6, 2.5)
    m.click(S['s18b_sheath'] + 2.0, 0.9)
    m.clash(S['s19_broken'] + 0.1, 0.35, 2.8, 0.6); m.splash(S['s19_broken'] + 0.6, 0.25, 0.7)
    m.thunder(S['s20_torii_cut'] + 0.3, 0.35, near=False); m.boom(S['s20_torii_cut'] + 1.6, 0.6); m.splash(S['s20_torii_cut'] + 1.65, 0.8, 2.2)
    m.taiko(S['s21_final'] + 0.4, 0.7, 52)
    m.render(path)

# ===================================================================== main
if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='t0', type=float, default=0); ap.add_argument('--to', dest='t1', type=float, default=None)
    ap.add_argument('--fps', type=int, default=FPS); ap.add_argument('--out', default='soran.mp4')
    ap.add_argument('--stills', default=None); ap.add_argument('--noaudio', action='store_true')
    a = ap.parse_args()
    tl, D = timeline()
    if a.stills:
        os.makedirs('stills', exist_ok=True)
        for s in a.stills.split(','):
            T = float(s); img = render_frame(T, int(T * FPS))
            cv2.imwrite(f'stills/{T:05.2f}.jpg', (img[..., ::-1] * 255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 90])
        sys.exit()
    t1 = a.t1 or D
    if not a.noaudio: build_audio('soran.wav')
    cmd = ['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(a.fps), '-i', '-']
    if not a.noaudio: cmd += ['-ss', str(a.t0), '-i', 'soran.wav']
    cmd += ['-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
    if not a.noaudio: cmd += ['-c:a', 'aac', '-b:a', '192k', '-shortest']
    p = subprocess.Popen(cmd + [a.out], stdin=subprocess.PIPE)
    n = int((t1 - a.t0) * a.fps)
    for i in range(n):
        T = a.t0 + i / a.fps
        img = render_frame(T, int(T * FPS))
        p.stdin.write((img * 255).astype(np.uint8).tobytes())
        if i % 48 == 0: print(f'{T:6.2f}s / {t1:.1f}', flush=True)
    p.stdin.close(); p.wait()
    print('wrote', a.out)
