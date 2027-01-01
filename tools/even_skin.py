"""Evens out the skin texture of the trunk, used by build_assets.py."""
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

def _blur(x, sigma):
    r = int(sigma * 3); k = np.exp(-(np.arange(-r, r + 1) / sigma) ** 2 / 2); k /= k.sum()
    for ax in (0, 1):
        n = x.shape[ax] + 2 * r; f = np.fft.rfft(k, n).reshape((-1, 1, 1) if ax == 0 else (1, -1, 1))
        x = np.fft.irfft(np.fft.rfft(x, n, axis=ax) * f, n, axis=ax)
        x = np.take(x, range(r, n - r), axis=ax)
    return x

def even_skin(a, drawn, gap):
    """a: float image centred on 170. drawn, gap: where the texture has skin and where it was left plain.
    The bake's wide blur let other parts of the image tint the edges of the trunk, which shows along the spine.
    Here the trunk is levelled using only its own pixels, and the plain area takes the tone around it."""
    S = a.shape[0]; u = S / 900
    island = Image.fromarray(((drawn | gap) * 255).astype('uint8')).copy(); ImageDraw.floodfill(island, (int(343 * u), int(400 * u)), 128)
    trunk = np.asarray(island) == 128
    half = lambda x: x.reshape(S // 4, 4, S // 4, 4, -1).mean((1, 3))      # the tone is smooth, so a quarter of the size will do
    full = lambda x: np.stack([np.asarray(Image.fromarray(x[..., c].astype('float32')).resize((S, S), Image.BICUBIC)) for c in range(x.shape[2])], 2)
    def tone(a, mask):      # the average around each point, reaching further where there is nothing near
        m, c = half(mask[..., None].astype(float)), half(a * mask[..., None])
        near, far = 14 * u / 4, 50 * u / 4
        return full((_blur(c, near) + .002 * _blur(c, far)) / np.maximum(_blur(m, near) + .002 * _blur(m, far), 1e-7))
    known = trunk & drawn & ~gap
    low = tone(a, known)
    y = np.arange(S) / u; w = np.clip(np.interp(y, [190, 250, 425, 480], [0, 1, 1, 0]), 0, 1)[:, None, None] * trunk[..., None]
    out = a * (1 + w * (170 / np.maximum(low, 1) - 1))
    fill = tone(out, known)
    soft = np.clip(_blur(half(gap[..., None].astype(float)), 1.5), 0, 1); soft = np.maximum(full(soft) * 2 - 1, gap[..., None])
    return np.clip(out * (1 - soft) + fill * soft, 0, 255)

def close_seams(a, uv, tris, vert, skip):
    """Makes the skin tone meet where pieces of the texture are joined, such as down the spine.
    a: image centred on 170. uv: texture points in pixels, tris: triangles of them, vert: the body point each one belongs to.
    skip: texture points whose seams are left alone (eyes, mouth)."""
    S = a.shape[0]; H = S // 2; p = uv / 2; u = H / 1024
    b = a.reshape(H, 2, H, 2, 3).mean((1, 3))
    up = np.arange(len(uv))      # which piece every texture point is in
    while True:
        m = up[tris].min(1); new = up.copy()
        for c in range(3): np.minimum.at(new, tris[:, c], m)
        if (new == up).all(): break
        up = new
    sides = {}
    for t in tris:
        for c in range(3):
            i, j, k = t[c], t[(c + 1) % 3], t[(c + 2) % 3]
            if vert[i] > vert[j]: i, j = j, i
            sides.setdefault((vert[i], vert[j]), []).append((i, j, k))
    seams = [s for s in sides.values() if len(s) == 2 and s[0][:2] != s[1][:2] and not skip[list(s[0][:2])].any()]
    def near(label, reach):      # 1 on the seams of a piece, 0 at `reach` pixels from them
        im = Image.new('L', (H, H)); d = ImageDraw.Draw(im); n = 24
        ends = [(tuple(p[i]), tuple(p[j])) for s in seams for i, j, _ in s if up[i] == label]
        for q in range(n):
            r = reach * (1 - q / n); f = int(255 * (1 - np.cos(np.pi * (q + 1) / n)) / 2)
            for e in ends:
                d.line(e, fill=f, width=max(1, round(2 * r)))
                for x, y in e: d.ellipse((x - r, y - r, x + r, y + r), fill=f)
        return np.asarray(im)[..., None] / 255
    pieces = {}
    for l in {up[i] for s in seams for i, _, _ in s}:
        im = Image.new('L', (H, H)); d = ImageDraw.Draw(im)
        for t in tris[up[tris[:, 0]] == l]: d.polygon([tuple(p[i]) for i in t], fill=255)
        pieces[l] = np.asarray(im)[..., None] / 255, np.asarray(im.filter(ImageFilter.MaxFilter(5)))[..., None] / 255
    def tone(x, m, s): return (_blur(x * m, s) + 1e-4 * _blur(x * m, s * 5)) / np.maximum(_blur(m, s) + 1e-4 * _blur(m, s * 5), 1e-9)
    add = np.zeros_like(b)
    for l, (m, wide) in pieces.items():      # first the discoloured rim beside a seam
        w = near(l, 16 * u); add += np.clip(tone(b, m * (1 - w) + 1e-3 * m, 22 * u) - tone(b, m, 3 * u), -25, 25) * w * wide
    c = b + add; tones = {l: tone(c, m, 4 * u) for l, (m, _) in pieces.items()}
    want = {l: [] for l in pieces}      # then what is left of the step between both sides
    for s in seams:
        for t in np.linspace(0, 1, 6):
            q = []
            for i, j, k in s:
                x = p[i] * (1 - t) + p[j] * t; g = p[k] - x; x = x + g / max(1, np.hypot(*g)) * 2
                x = np.clip(x.astype(int), 0, H - 1); q.append((up[i], x, tones[up[i]][x[1], x[0]]))
            for (l, x, v), (_, _, o) in (q, q[::-1]): want[l].append((x, (o - v) / 2))
    for l, pts in want.items():
        v, n = np.zeros_like(b), np.zeros((H, H, 1))
        for x, d in pts: v[x[1], x[0]] += np.clip(d, -25, 25); n[x[1], x[0]] += 1
        add += tone(v / np.maximum(n, 1), n, 5 * u) * near(l, 60 * u) * pieces[l][1]
    add = np.stack([np.asarray(Image.fromarray(add[..., i].astype('float32')).resize((S, S), Image.BICUBIC)) for i in range(3)], 2)
    return np.clip(a + add, 0, 255)
