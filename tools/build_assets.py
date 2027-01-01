#!/usr/bin/env python3
"""Bakes MakeHuman data into the compact files Szafa loads (assets/model.js, assets/tex/*).

Usage: python3 tools/build_assets.py <makehuman>/data
The data comes from the Ubuntu package makehuman-data 1.1.1-1. Needs numpy and Pillow.
You only need this if you want to change the body morphs, hairstyles or eyebrows.
"""
import base64, json, os, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from even_skin import even_skin, close_seams

D = sys.argv[1].rstrip('/') + '/'
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
os.makedirs(OUT + '/tex', exist_ok=True)
NV = 19158

def load_obj(path):
    z = np.load(path)
    s = z['fgstr'].tobytes().decode('latin1')
    idx = list(z['fgidx']) + [len(s)]
    names = [s[idx[i]:idx[i + 1]] for i in range(len(z['fgidx']))]
    return z['coord'].astype(float), z['fvert'].astype(int), z['texco'], z['fuvs'].astype(int), z['group'], names

base, F, T, FT, G, names = load_obj(D + '3dobjs/base.npz')
targets = np.load(D + 'targets.npz')
def delta(*terms):
    out = np.zeros((NV, 3))
    for name, k in terms:
        out[targets['targets/' + name + '.index']] += targets['targets/' + name + '.vector'] * 1e-3 * k
    return out

# ---------- skeleton: the 53-bone game rig, weights collapsed from the detailed rig
rig = json.load(open(D + 'rigs/game_engine.mhskel'))
full = json.load(open(D + 'rigs/default.mhskel'))['bones']
dw = json.load(open(D + 'rigs/default_weights.mhw'))['weights']
bones = []
def visit(p):
    for k, v in rig['bones'].items():
        if v['parent'] == p:
            bones.append(k); visit(k)
visit(None)
owner = {}
for b, v in rig['bones'].items():
    for r in (v.get('weights_reference') or v.get('reference') or []):
        owner[r] = b
def own(b):
    while b and b not in owner: b = full[b]['parent']
    return owner.get(b, 'pelvis')
W = np.zeros((NV, len(bones)))
for b, lst in dw.items():
    k = bones.index(own(b))
    for v, w in lst: W[v, k] += w
empty = W.sum(1) < 1e-6
W[empty, bones.index('pelvis')] = 1
W /= W.sum(1, keepdims=True)
top = np.argsort(-W, 1)[:, :4]
tw = np.take_along_axis(W, top, 1); tw /= tw.sum(1, keepdims=True)
J = np.zeros((len(bones), NV))
for i, b in enumerate(bones):
    vs = rig['joints'][rig['bones'][b]['head']]
    J[i, vs] = 1 / len(vs)

# ---------- morphs
eth = ('african', 'asian', 'caucasian')
def macro(g):
    a = f'{g}-young-averagemuscle-averageweight'
    m = [(f'macrodetails/{e}-{g}-young', 1 / 3) for e in eth]
    return m + [(f'macrodetails/proportions/{a}-idealproportions', .35)]
M = {'F': delta(*macro('female')), 'M': delta(*macro('male'))}
for g, k in (('female', 'F'), ('male', 'M')):
    for h in ('max', 'min'):
        M[k + 'h' + h] = delta((f'macrodetails/height/{g}-young-averagemuscle-averageweight-{h}height', 1))
        M[k + 'w' + h] = delta((f'macrodetails/universal-{g}-young-averagemuscle-{h}weight', 1))
    M[k + 'mus'] = delta((f'macrodetails/universal-{g}-young-maxmuscle-averageweight', 1))
    M[k + 'soft'] = delta((f'macrodetails/universal-{g}-young-minmuscle-averageweight', 1))
def both(n): return [(n, 1), (n.replace('/l-', '/r-'), 1)]
for s in ('oval', 'round', 'square', 'rectangular', 'triangular', 'invertedtriangular', 'diamond'):
    M['shape_' + s] = delta(('head/head-' + s, 1))
pairs = {  # slider: (minus, plus)
    'headWidth': ('head/head-scale-horiz-decr', 'head/head-scale-horiz-incr'),
    'headLength': ('head/head-scale-vert-decr', 'head/head-scale-vert-incr'),
    'forehead': ('forehead/forehead-scale-vert-decr', 'forehead/forehead-scale-vert-incr'),
    'cheekbones': ('cheek/l-cheek-bones-decr', 'cheek/l-cheek-bones-incr'),
    'cheeks': ('cheek/l-cheek-volume-decr', 'cheek/l-cheek-volume-incr'),
    'jaw': ('chin/chin-bones-decr', 'chin/chin-bones-incr'),
    'chinWidth': ('chin/chin-width-decr', 'chin/chin-width-incr'),
    'chinHeight': ('chin/chin-height-decr', 'chin/chin-height-incr'),
    'chinOut': ('chin/chin-prominent-decr', 'chin/chin-prominent-incr'),
    'eyeSize': ('eyes/l-eye-scale-decr', 'eyes/l-eye-scale-incr'),
    'eyeSpace': ('eyes/l-eye-trans-in', 'eyes/l-eye-trans-out'),
    'eyeTilt': ('eyes/l-eye-corner2-down', 'eyes/l-eye-corner2-up'),
    'eyeOpen': ('eyes/l-eye-height2-decr', 'eyes/l-eye-height2-incr'),
    'eyeFold': ('eyes/l-eye-eyefold-up', 'eyes/l-eye-eyefold-down'),
    'browHeight': ('eyebrows/eyebrows-trans-down', 'eyebrows/eyebrows-trans-up'),
    'browAngle': ('eyebrows/eyebrows-angle-down', 'eyebrows/eyebrows-angle-up'),
    'noseWidth': ('nose/nose-scale-horiz-decr', 'nose/nose-scale-horiz-incr'),
    'noseLength': ('nose/nose-scale-vert-decr', 'nose/nose-scale-vert-incr'),
    'noseOut': ('nose/nose-scale-depth-decr', 'nose/nose-scale-depth-incr'),
    'noseBridge': ('nose/nose-curve-concave', 'nose/nose-curve-convex'),
    'noseTip': ('nose/nose-point-down', 'nose/nose-point-up'),
    'nostrils': ('nose/nose-flaring-decr', 'nose/nose-flaring-incr'),
    'mouthWidth': ('mouth/mouth-scale-horiz-decr', 'mouth/mouth-scale-horiz-incr'),
    'upperLip': ('mouth/mouth-upperlip-volume-decr', 'mouth/mouth-upperlip-volume-incr'),
    'lowerLip': ('mouth/mouth-lowerlip-volume-decr', 'mouth/mouth-lowerlip-volume-incr'),
    'mouthHeight': ('mouth/mouth-trans-down', 'mouth/mouth-trans-up'),
    'earSize': ('ears/l-ear-scale-decr', 'ears/l-ear-scale-incr'),
    'earOut': ('ears/l-ear-wing-decr', 'ears/l-ear-wing-incr'),
    'neckWidth': ('neck/neck-scale-horiz-decr', 'neck/neck-scale-horiz-incr'),
}
for k, (a, b) in pairs.items():
    for s, n in (('-', a), ('+', b)):
        M[k + s] = delta(*(both(n) if '/l-' in n else [(n, 1)]))
# figure sliders, each on its own part of the body (how far they go is set in js/body.js)
cup = 'breast/female-young-averagemuscle-averageweight-'
for k, a, b in (('shoulders', 'measure/measure-shoulder-dist-decr', 'measure/measure-shoulder-dist-incr'),
                ('breasts', cup + 'mincup-averagefirmness', cup + 'maxcup-averagefirmness'),
                ('hips', 'hip/hip-scale-horiz-decr', 'hip/hip-scale-horiz-incr'),
                ('buttocks', 'buttocks/buttocks-volume-decr', 'buttocks/buttocks-volume-incr')):
    M[k + '-'], M[k + '+'] = delta((a, 1)), delta((b, 1))
# MakeHuman's waist mostly changes depth, so the sides move too, fading out above and below and leaving the arms alone
mid = base + .5 * (M['F'] + M['M'])
limb = W[:, [i for i, b in enumerate(bones) if b.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')]].sum(1)
side = np.zeros((NV, 3)); side[:, 0] = mid[:, 0] * np.exp(-((mid[:, 1] - 2.3) / .65) ** 2) * (1 - limb)
M['waist-'] = delta(('measure/measure-waist-circ-decr', 1)) - .15 * side
M['waist+'] = delta(('measure/measure-waist-circ-incr', 1)) + .14 * side
M['bulge'] = delta(('pelvis/bulge-incr', 1))   # a smooth, plain contour for male bodies
# a friendlier resting face than MakeHuman's neutral one
expr = 'expression/units/caucasian/'
M['calm'] = delta((expr + 'mouth-corner-puller', .42), (expr + 'eyebrows-left-inner-up', .5), (expr + 'eyebrows-right-inner-up', .5))
def lr(n, k): return [(f'{expr}{n % s}', k) for s in ('left', 'right')]
puller = expr + 'mouth-corner-puller'
# moods, each on top of 'calm'
M['expr_smile'] = delta((puller, .45), *lr('eye-%s-slit', .12), *lr('eyebrows-%s-inner-up', .45))
M['expr_happy'] = delta((puller, .68), *lr('eye-%s-slit', .25), *lr('eyebrows-%s-up', .35), *lr('eyebrows-%s-inner-up', .5))
M['expr_surprised'] = delta(*lr('eyebrows-%s-up', .9), *lr('eyebrows-%s-inner-up', 1), *lr('eye-%s-opened-up', .7), (puller, -.3))
M['expr_sad'] = delta(*lr('eyebrows-%s-inner-up', 1.4), (puller, -.42), (expr + 'mouth-depression', .6))
M['expr_serious'] = delta(*lr('eyebrows-%s-inner-up', -.5), *lr('eyebrows-%s-down', .35), (puller, -.42))
M['earPoint+'] = delta(*both('ears/l-ear-shape-pointed'))

ref = base + .5 * (M['F'] + M['M'])      # the in-between body garments are measured on
RJ = J @ ref
jt = {b: RJ[i] for i, b in enumerate(bones)}

# ---------- which skin is always drawn. What the built-in underwear covers goes in 'gap', drawn only for the bare body.
gi = {n: i for i, n in enumerate(names)}
body = F[G == gi['body']]; bodyT = FT[G == gi['body']]
arm = W[:, [i for i, b in enumerate(bones) if b.split('_')[0] in ('upperarm', 'lowerarm', 'hand', 'index', 'middle', 'ring', 'pinky', 'thumb')]].sum(1)
crotch = ref[F[G == gi['helper-tights']]].reshape(-1, 3)
crotch = crotch[np.abs(crotch[:, 0]) < .02][:, 1].min()
waist = jt['spine_02'][1]; shoulder = jt['upperarm_l'][1]
LAND = dict(crotch=float(crotch), chestTop=float(shoulder - .62), chestBottom=float(shoulder - 2.35),
            pantTop=float(crotch + 1.75), pantHem=float(crotch - .7))
y = ref[:, 1]; m = .1
torso = arm < .25
hid = torso & (((y < LAND['chestTop'] - m) & (y > LAND['chestBottom'] + m)) | ((y < LAND['pantTop'] - m) & ((y - (LAND['crotch'] - .12) - (np.abs(ref[:, 0]) - .28) * 1.15) * .7 > .12)))
keep = ~hid[body].all(1)
gap, gapT = body[~keep], bodyT[~keep]
body, bodyT = body[keep], bodyT[keep]

# ---------- packing
blobs = []; meta = {}; off = 0
def put(name, a, kind):
    global off
    a = np.asarray(a); info = {'o': off, 'n': int(a.size), 't': kind}
    if kind == 'q16':
        s = float(np.abs(a).max() or 1) / 32767; info['s'] = s
        raw = np.round(a / s).astype('<i2').tobytes()
    else:
        raw = a.astype({'u16': '<u2', 'u8': 'u1', 'i8': 'i1'}[kind]).tobytes()
    raw += b'\0' * (-len(raw) % 4)
    blobs.append(raw); off += len(raw); meta[name] = info
def tris(q):
    t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    return t[(t[:, 0] != t[:, 1]) & (t[:, 1] != t[:, 2]) & (t[:, 0] != t[:, 2])]
def mesh(name, fv, ft, tx):
    pairs_, inv = np.unique(np.stack([fv.ravel(), ft.ravel()], 1), axis=0, return_inverse=True)
    put(name + '.v', pairs_[:, 0], 'u16'); put(name + '.uv', tx[pairs_[:, 1]], 'q16')
    put(name + '.f', tris(inv.reshape(fv.shape)), 'u16')

put('base', base, 'q16'); put('ref', ref, 'q16')
put('skinI', top, 'u8'); put('skinW', tw, 'q16')
mesh('body', body, bodyT, T)
mesh('gap', gap, gapT, T)
put('tights', F[G == gi['helper-tights']], 'u16')
morphs = []
for k, d in M.items():
    nz = np.where(np.abs(d).max(1) > 2e-4)[0]
    if len(nz) > NV * .8: put('m.' + k, d, 'q16'); morphs.append([k, 0])
    else: put('mi.' + k, nz, 'u16'); put('m.' + k, d[nz], 'q16'); morphs.append([k, 1])

def proxy(name, folder, fn):
    lines = open(f'{D}{folder}/{fn}.mhclo', errors='ignore').read().split('\n')
    scale = {}; rows = []; inv = False
    for l in lines:
        p = l.split()
        if not p or p[0] == '#': continue
        if p[0] in ('x_scale', 'y_scale', 'z_scale'): scale[p[0][0]] = [int(p[1]), int(p[2]), float(p[3])]
        elif p[0] == 'verts': inv = True
        elif p[0] == 'delete_verts': inv = False
        elif inv and p[0].lstrip('-').isdigit():
            rows.append([int(p[0]), 0, 0, 1, 0, 0, 0, 0, 0] if len(p) == 1 else [int(x) for x in p[:3]] + [float(x) for x in p[3:9]])
    R = np.array(rows, float)
    c, f, t, ft, g, n = load_obj(f'{D}{folder}/{fn}.npz')
    assert len(R) == len(c), (name, len(R), len(c))
    put(name + '.r', R[:, :3], 'u16'); put(name + '.w', R[:, 3:6], 'q16'); put(name + '.d', R[:, 6:9], 'q16')
    mesh(name, f, ft, t)
    return {'scale': [scale.get(a, [0, 1, 0]) for a in 'xyz']}

pool = ThreadPoolExecutor(8); jobs = []
def tex(*a): jobs.append(pool.submit(_tex, *a))
def _tex(src, dst, size, grey=True, q=82):
    if os.path.exists(f'{OUT}/tex/{dst}.webp'): return   # delete a texture to rebuild it
    im = Image.open(D + src).convert('RGBA').resize((size, size), Image.LANCZOS)
    if grey:   # colour is applied in the app, so keep brightness only, centred on mid grey
        a = np.asarray(im).astype(float); al = a[..., 3:] / 255
        l = (a[..., :3] @ [.3, .59, .11])[..., None]
        mean = (l * al).sum() / al.sum(); sd = np.sqrt((((l - mean) ** 2) * al).sum() / al.sum())
        l = np.clip(150 + (l - mean) * 42 / max(sd, 1), 0, 255)
        l = l * (al > .02) + 150 * (al <= .02)
        im = Image.fromarray(np.concatenate([l, l, l, a[..., 3:]], 2).astype('uint8'), 'RGBA')
    im.save(f'{OUT}/tex/{dst}.webp', quality=q, method=6)

hairs = ['afro01', 'bob01', 'bob02', 'braid01', 'long01', 'ponytail01', 'short01', 'short02', 'short03', 'short04']
prox = {}
for h in hairs:
    prox['hair.' + h] = proxy('hair.' + h, 'hair/' + h, h)
    png = [x for x in os.listdir(D + 'hair/' + h) if x.endswith('diffuse.png')][0]
    tex(f'hair/{h}/{png}', h, 1024)
for i in range(1, 13):
    b = f'eyebrow{i:03d}'
    prox['brow.' + b] = proxy('brow.' + b, 'eyebrows/' + b, b); tex(f'eyebrows/{b}/{b}.png', b, 256)
prox['lash'] = proxy('lash', 'eyelashes/eyelashes02', 'eyelashes02'); tex('eyelashes/eyelashes02/eyelashes02.png', 'lash', 256)
prox['eyes'] = proxy('eyes', 'eyes/high-poly', 'high-poly')
for e in ('brown', 'brownlight', 'blue', 'green', 'grey', 'deepblue', 'bluegreen'):
    tex(f'eyes/materials/{e}_eye.png', 'eye_' + e, 512, False)
for s in ('shoes01', 'shoes02', 'shoes03'):
    prox[s] = proxy(s, 'clothes/' + s, s)
    tex(f'clothes/{s}/{s}_diffuse.png', s, 512)

# ---------- skin: detail relative to the average tone; texels of the gap are left plain
def skin(src, dst, S=2048):
    if os.path.exists(f'{OUT}/tex/{dst}.webp'): return
    im = Image.open(f'{D}skins/textures/{src}.png').convert('RGB').resize((S, S), Image.LANCZOS)
    mk = Image.new('L', (S, S)); d = ImageDraw.Draw(mk)
    for q in bodyT: d.polygon([(T[i, 0] * S, (1 - T[i, 1]) * S) for i in q], fill=255)
    mk = mk.filter(ImageFilter.MaxFilter(9))
    a = np.asarray(im).astype(float); k = np.asarray(mk) > 0
    mean = np.median(a[k], 0)
    # even out the photo's large blotches (legs redder than arms) but keep lips, creases and pores
    def blur(x):
        sm = [np.asarray(Image.fromarray(x[..., c].astype('float32')).resize((256, 256), Image.BOX)) for c in range(x.shape[2])]
        q = np.stack(sm, 2)
        for ax in (0, 1):
            ker = np.exp(-np.linspace(-2, 2, 49) ** 2); ker /= ker.sum()
            q = np.apply_along_axis(lambda v: np.convolve(v, ker, 'same'), ax, q)
        return np.stack([np.asarray(Image.fromarray(q[..., c].astype('float32')).resize((S, S), Image.BICUBIC)) for c in range(x.shape[2])], 2)
    m3 = k[..., None].astype(float); low = blur(a * m3) / np.maximum(blur(m3), 1e-3)
    a = a / (np.maximum(low, 1) / mean) ** .85
    r = np.clip(a / mean * 170, 0, 255); r[~k] = 170
    def area(quads):
        g = Image.new('L', (S, S)); d = ImageDraw.Draw(g)
        for q in quads: d.polygon([(T[i, 0] * S, (1 - T[i, 1]) * S) for i in q], fill=255)
        return np.asarray(g) > 0
    r = even_skin(r, area(bodyT), area(gapT))
    vert = np.zeros(len(T), int); allF, allT = np.concatenate([body, gap]), np.concatenate([bodyT, gapT]); vert[allT.ravel()] = allF.ravel()
    face = (base[vert, 1] > 6.6) & (base[vert, 2] > 0)
    r = close_seams(r, np.stack([T[:, 0] * S, (1 - T[:, 1]) * S], 1), tris(allT), vert, face)
    Image.fromarray(r.astype('uint8')).save(f'{OUT}/tex/{dst}.webp', quality=84, method=6)
skin('young_lightskinned_female_diffuse', 'skinF')
skin('young_lightskinned_male_diffuse', 'skinM')

for j in jobs: j.result()
info = dict(arrays=meta, morphs=morphs, proxies=prox, land=LAND,
            bones=[[b, bones.index(rig['bones'][b]['parent']) if rig['bones'][b]['parent'] else -1,
                    rig['joints'][rig['bones'][b]['head']]] for b in bones])
with open(OUT + '/model.js', 'w') as f:
    f.write('// Generated by tools/build_assets.py from MakeHuman data. See CREDITS.md.\n')
    f.write('export const info = ' + json.dumps(info, separators=(',', ':')) + ';\n')
    f.write('export const data = "' + base64.b64encode(b''.join(blobs)).decode() + '";\n')
print(LAND, 'faces', len(body), 'bin MB', off / 1e6, {b: RJ[i].round(2).tolist() for i, b in enumerate(bones) if '_0' not in b or 'spine' in b})
