"""Evens out the skin texture of the trunk, used by build_assets.py."""
import numpy as np
from PIL import Image, ImageDraw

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
