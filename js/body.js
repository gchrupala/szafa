// The avatar's body: loads the baked model, applies shape morphs and the pose, and
// measures every point in "garment coordinates" so clothes can be cut to fit any body.
import { info, data } from '../assets/model.js';

const unpack = data => Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer, main = unpack(data);
const cache = {};
export function arr(name) {
  if (cache[name]) return cache[name];
  const m = info.arrays[name];
  if (!m) throw new Error('No model array ' + name);
  const bin = m.bin || main;
  if (m.t === 'u16') return cache[name] = new Uint16Array(bin, m.o, m.n);
  if (m.t === 'u8') return cache[name] = new Uint8Array(bin, m.o, m.n);
  const q = new Int16Array(bin, m.o, m.n), f = new Float32Array(m.n);
  for (let i = 0; i < m.n; i++) f[i] = q[i] * m.s;
  return cache[name] = f;
}
/** Hairstyles that come in a file of their own, fetched when first worn. */
export const hasPart = name => !!info.proxies[name];
export async function loadPart(name) {
  if (hasPart(name)) return; const x = await import(`../assets/hair/${name.replace('hair.', '')}.js`), bin = unpack(x.data);
  for (const [k, m] of Object.entries(x.info.arrays)) info.arrays[k] = { ...m, bin }; Object.assign(info.proxies, x.info.proxies);
}
export { info };
export const LAND = info.land;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const mix = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const NV = arr('base').length / 3;
const boneIdx = Object.fromEntries(info.bones.map((b, i) => [b[0], i]));
const jointOf = (P, i) => {
  const vs = info.bones[i][2], o = [0, 0, 0];
  for (const v of vs) for (let k = 0; k < 3; k++) o[k] += P[v * 3 + k] / vs.length;
  return o;
};
const ref = arr('ref');
export const RJ = Object.fromEntries(info.bones.map((b, i) => [b[0], jointOf(ref, i)]));

// ---------------------------------------------------------------- tights mesh, subdivided once
function subdivide(quads) {
  const faces = [];
  for (let i = 0; i < quads.length; i += 4) faces.push([...new Set(quads.subarray(i, i + 4))]);
  const ids = [...new Set(faces.flat())], at = new Map(ids.map((v, i) => [v, i]));
  const n = ids.length, edges = new Map(), vf = ids.map(() => []), ve = ids.map(() => []);
  faces.forEach((f, fi) => f.forEach((v, k) => {
    const w = f[(k + 1) % f.length], key = v < w ? v * 65536 + w : w * 65536 + v;
    vf[at.get(v)].push(fi);
    if (!edges.has(key)) { const e = { a: v, b: w, f: [], i: 0 }; edges.set(key, e); ve[at.get(v)].push(e); ve[at.get(w)].push(e); }
    edges.get(key).f.push(fi);
  }));
  const rows = [], add = (r, v, w) => r.set(v, (r.get(v) || 0) + w);
  const face = (r, fi, w) => faces[fi].forEach(v => add(r, v, w / faces[fi].length));
  ids.forEach((v, i) => {
    const r = new Map(), be = ve[i].filter(e => e.f.length === 1);
    if (be.length) { add(r, v, .75); be.forEach(e => add(r, e.a === v ? e.b : e.a, .25 / be.length)); }
    else {
      const k = vf[i].length;
      add(r, v, (k - 3) / k);
      vf[i].forEach(f => face(r, f, 1 / k / k));
      ve[i].forEach(e => { add(r, e.a, 1 / k / k); add(r, e.b, 1 / k / k); });
    }
    rows.push(r);
  });
  let c = n;
  for (const e of edges.values()) {
    const r = new Map();
    if (e.f.length === 2) { add(r, e.a, .25); add(r, e.b, .25); e.f.forEach(f => face(r, f, .25)); }
    else { add(r, e.a, .5); add(r, e.b, .5); }
    rows.push(r); e.i = c++;
  }
  const tri = [];
  faces.forEach((f, fi) => {
    const r = new Map(); face(r, fi, 1); rows.push(r); const m = c++;
    f.forEach((v, k) => {
      const w = f[(k + 1) % f.length], u = f[(k + f.length - 1) % f.length];
      const E = (a, b) => edges.get(a < b ? a * 65536 + b : b * 65536 + a).i;
      const A = at.get(v), B = E(v, w), C = E(u, v);
      tri.push(A, B, m, A, m, C);
    });
  });
  const start = new Uint32Array(rows.length + 1), idx = [], w = [];
  rows.forEach((r, i) => { for (const [v, x] of r) { idx.push(v); w.push(x); } start[i + 1] = idx.length; });
  const near = rows.map(r => { let b = 0, q = -1; for (const [v, x] of r) if (x > q) { q = x; b = v; } return b; });
  return { n: rows.length, start, idx: Uint16Array.from(idx), w: Float32Array.from(w), tri: Uint32Array.from(tri), near };
}
export const T = subdivide(arr('tights'));
export function stencil(src) {
  const out = new Float32Array(T.n * 3);
  for (let i = 0; i < T.n; i++) for (let j = T.start[i]; j < T.start[i + 1]; j++) {
    const v = T.idx[j] * 3, w = T.w[j];
    out[i * 3] += src[v] * w; out[i * 3 + 1] += src[v + 1] * w; out[i * 3 + 2] += src[v + 2] * w;
  }
  return out;
}
// neighbour lists, for smoothing cloth
T.nb = (() => {
  const s = Array.from({ length: T.n }, () => new Set());
  for (let i = 0; i < T.tri.length; i += 3) {
    const [a, b, c] = T.tri.subarray(i, i + 3);
    s[a].add(b).add(c); s[b].add(a).add(c); s[c].add(a).add(b);
  }
  const st = new Uint32Array(T.n + 1), l = [];
  s.forEach((x, i) => { l.push(...x); st[i + 1] = l.length; });
  return { st, l: Uint16Array.from(l) };
})();

// ---------------------------------------------------------------- garment coordinates
const armBones = /upperarm|lowerarm|hand|index|middle|ring|pinky|thumb/, legBones = /thigh|calf|foot|ball/;
function limbWeights(re) {
  const I = arr('skinI'), W = arr('skinW'), on = info.bones.map(b => re.test(b[0])), o = new Float32Array(NV * 3);
  for (let v = 0; v < NV; v++) for (let k = 0; k < 4; k++) if (on[I[v * 4 + k]]) o[v * 3] += W[v * 4 + k];
  return o;
}
const AW = limbWeights(armBones), LW = limbWeights(legBones);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const len = a => Math.hypot(...a), norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const V = { sub, dot, len, norm, cross };

// position of p along a joint chain (0 first joint, 1 second, ...), its distance from the axis and the axis point
export function along(p, chain) {
  let best = null;
  for (let i = 0; i < chain.length - 1; i++) {
    const a = chain[i], d = sub(chain[i + 1], a), L = len(d);
    let t = dot(sub(p, a), d) / L / L;
    const tc = clamp(t, i ? 0 : -9, i === chain.length - 2 ? 9 : 1);
    const c = [a[0] + d[0] * tc, a[1] + d[1] * tc, a[2] + d[2] * tc], r = len(sub(p, c));
    if (!best || r < best.r) best = { t: i + tc, r, c, d: [d[0] / L, d[1] / L, d[2] / L], L };
  }
  return best;
}
const AC = [RJ.upperarm_l, RJ.lowerarm_l, RJ.hand_l], LC = [RJ.thigh_l, RJ.calf_l, RJ.foot_l];
export const ARM_LEN = len(sub(AC[1], AC[0])), LEG_LEN = len(sub(LC[1], LC[0]));
// torso cross-section table, measured on the reference body
const TR = stencil(ref), TA = stencil(AW), TL = stencil(LW);
const ROWS = 80, Y0 = -9, DY = .2;
const sec = Array.from({ length: ROWS }, () => ({ w: 0, f: -9, b: 9 }));
for (let i = 0; i < T.n; i++) {
  const x = Math.abs(TR[i * 3]), y = TR[i * 3 + 1], z = TR[i * 3 + 2], r = sec[clamp(Math.round((y - Y0) / DY), 0, ROWS - 1)];
  if (TA[i * 3] < .5) { r.w = Math.max(r.w, x); if (x < .7 || y < LAND.crotch) { r.f = Math.max(r.f, z); r.b = Math.min(r.b, z); } }
}
for (let i = ROWS - 2; i >= 0; i--) if (!sec[i].w) sec[i] = sec[i + 1];
for (let i = 1; i < ROWS; i++) if (!sec[i].w) sec[i] = sec[i - 1];
export function section(y) {
  const f = clamp((y - Y0) / DY, 0, ROWS - 1.001), i = f | 0, t = f - i, a = sec[i], b = sec[i + 1];
  return { w: mix(a.w, b.w, t), f: mix(a.f, b.f, t), b: mix(a.b, b.b, t) };
}
const FLAT = norm([.62, -.78, 0]), FB = [.78, .62, 0];
/** Measures reference points. Fields: x y arm(0 shoulder 1 elbow 2 wrist) aw leg(0 hip 1 knee 2 ankle) lw side(+front) u v(flat pattern) */
function measure(R, A, L, n) {
  const o = { n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), arm: new Float32Array(n), aw: new Float32Array(n), leg: new Float32Array(n), lw: new Float32Array(n), side: new Float32Array(n), u: new Float32Array(n), v: new Float32Array(n) };
  for (let i = 0; i < n; i++) {
    const s = R[i * 3] < 0 ? -1 : 1, p = [Math.abs(R[i * 3]), R[i * 3 + 1], R[i * 3 + 2]], aw = A[i * 3], lw = L[i * 3];
    const S = section(p[1]), zc = (S.f + S.b) / 2, hd = Math.max(.3, (S.f - S.b) / 2);
    const th = Math.atan2(p[0] / Math.max(S.w, .3), Math.abs(p[2] - zc) / hd) / (Math.PI / 2);
    let u = mix(p[0], S.w * th * 1.08, .6), v = p[1], side = (p[2] - zc) / hd;
    const a = along(p, AC), up = dot(sub(p, AC[0]), a.d) / ARM_LEN;
    const wa = smooth(.25, .75, aw), ti = (p[0] - AC[0][0]) / ARM_LEN - 2 * smooth(3, 1.5, p[1]);
    o.arm[i] = mix(Math.min(ti, .02), a.t < 0 ? up : a.t, wa);
    if (wa > 0) {
      const nn = norm(sub([0, 0, 1], a.d.map(c => c * a.d[2]))), lat = cross(nn, a.d), q = sub(p, a.c);
      const th2 = Math.atan2(dot(q, lat), Math.abs(dot(q, nn))) / (Math.PI / 2) * a.r * 1.3;
      const D = (a.t < 1 ? a.t * ARM_LEN : ARM_LEN + (a.t - 1) * len(sub(AC[2], AC[1])));
      u = mix(u, AC[0][0] + FLAT[0] * D + FB[0] * th2, wa); v = mix(v, AC[0][1] + FLAT[1] * D + FB[1] * th2, wa);
      side = mix(side, dot(q, nn) / Math.max(a.r, .1), wa);
    }
    const l = along(p, LC), wl = smooth(.3, .9, lw) * smooth(LAND.crotch + .6, LAND.crotch - .5, p[1]);
    o.leg[i] = l.t;
    if (wl > 0) {
      const q = sub(p, l.c), th3 = Math.atan2(q[0], Math.abs(q[2])) / (Math.PI / 2) * Math.hypot(q[0], q[2]) * 1.25;
      u = mix(u, l.c[0] + th3, wl); side = mix(side, q[2] / Math.max(l.r, .1), wl);
      if (p[1] < RJ.foot_l[1]) side = mix(side, 1, smooth(0, .3, p[2] - RJ.foot_l[2] - .3));
    }
    o.x[i] = p[0] * s; o.y[i] = p[1]; o.z[i] = p[2]; o.aw[i] = aw; o.lw[i] = lw; o.side[i] = side; o.u[i] = u * s; o.v[i] = v;
  }
  return o;
}
T.at = measure(TR, TA, TL, T.n);
export const bodyAt = measure(ref, AW, LW, 13380);

// ---------------------------------------------------------------- poses: target directions for each limb
const L = (ua, fa, ha, th, ca, ft) => ({ ua, fa, ha, th, ca, ft });
export const POSES = {
  relaxed: { name: 'Relaxed', l: L([.2, -1, -.06], [.1, -1, .22], [.03, -1, .2], [.055, -1, .02], [.02, -1, -.06], 10), r: L([.2, -1, -.06], [.1, -1, .22], [.03, -1, .2], [.055, -1, .02], [.02, -1, -.06], 10) },
  hip: { name: 'Hand on hip', lean: -3, l: L([.62, -1, -.28], [-.78, -.66, .28], [-.9, -.3, .5], [.13, -1, .14], [.13, -1, -.1], 22), r: L([.2, -1, -.02], [.12, -1, .2], [.03, -1, .15], [-.01, -1, 0], [-.02, -1, -.05], 4) },
  wave: { name: 'Waving', lean: 2, l: L([.2, -1, -.05], [.1, -1, .25], [.03, -1, .2], [.055, -1, .02], [.02, -1, -.06], 10), r: L([1, -.22, .12], [.28, 1, .3], [.05, 1, .22], [.055, -1, .02], [.02, -1, -.06], 10) },
  walk: { name: 'Stepping out', l: L([.16, -1, -.3], [.08, -1, .05], [.02, -1, .1], [.05, -1, .28], [.03, -1, .02], 4), r: L([.16, -1, .26], [.05, -1, .55], [.02, -1, .5], [.05, -1, -.16], [.03, -1, -.42], 4) },
  show: { name: 'Arms out', l: L([.75, -1, .02], [.7, -.9, .3], [.8, -.6, .4], [.16, -1, .02], [.13, -1, -.06], 12), r: L([.75, -1, .02], [.7, -.9, .3], [.8, -.6, .4], [.16, -1, .02], [.13, -1, -.06], 12) },
};
function rotBetween(a, b) { // minimal rotation matrix (row-major 3x3) taking unit a to unit b
  const v = cross(a, b), c = dot(a, b), k = 1 / (1 + c);
  return [v[0] * v[0] * k + c, v[0] * v[1] * k - v[2], v[0] * v[2] * k + v[1], v[0] * v[1] * k + v[2], v[1] * v[1] * k + c, v[1] * v[2] * k - v[0], v[0] * v[2] * k - v[1], v[1] * v[2] * k + v[0], v[2] * v[2] * k + c];
}
const mulV = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
const mulM = (a, b) => { const o = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) o.push(a[i * 3] * b[j] + a[i * 3 + 1] * b[j + 3] + a[i * 3 + 2] * b[j + 6]); return o; };
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const rotY = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c, 0, s, 0, 1, 0, -s, 0, c]; };
const rotZ = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [c, -s, 0, s, c, 0, 0, 0, 1]; };
const rotX = d => { const a = d * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, -s, 0, s, c]; };

// ---------------------------------------------------------------- morph + pose
function addMorph(P, k, w) {
  if (!w) return;
  const m = info.morphs.find(x => x[0] === k); if (!m) return;
  const d = arr('m.' + k);
  if (!m[1]) for (let i = 0; i < d.length; i++) P[i] += d[i] * w;
  else { const ix = arr('mi.' + k); for (let j = 0; j < ix.length; j++) { const v = ix[j] * 3; P[v] += d[j * 3] * w; P[v + 1] += d[j * 3 + 1] * w; P[v + 2] += d[j * 3 + 2] * w; } }
}
const topV = (() => { let b = 0; for (let v = 0; v < 13380; v++) if (ref[v * 3 + 1] > ref[b * 3 + 1]) b = v; return b; })();
const lowV = (() => { let b = 0; for (let v = 0; v < 13380; v++) if (ref[v * 3 + 1] < ref[b * 3 + 1]) b = v; return b; })();
export const FACE_SHAPES = ['oval', 'round', 'square', 'rectangular', 'triangular', 'invertedtriangular', 'diamond'];

/** How far each figure slider goes: morph strength at -1 and at +1. */
export const FIGURE = { shoulders: [2.2, 1.9], breasts: [1, 1], waist: [1, 1], hips: [.8, 1.1], buttocks: [1.2, 1.5] };
/** Ends of the build and muscle sliders. Past 1 the morphs are stretched beyond what they were drawn for. */
export const BUILD = [-1.6, 2.4], MUSCLE = [-1, 1.5];

const swing = (d, a) => a ? [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[1] * Math.cos(a) + d[0] * Math.sin(a), d[2]] : d; // turns a limb away from the body
// skin points of the hands and lower arms, of whatever moves with an arm, and of the hips and thighs
const HANDS = { l: [], r: [] }, ARMS = [], TRUNK = [];
{
  const I = arr('skinI'), W = arr('skinW');
  for (let v = 0; v < NV; v++) {
    let arm = 0, low = 0, left = 0;
    for (let c = 0; c < 4; c++) { const b = info.bones[I[v * 4 + c]][0], w = W[v * 4 + c]; if (/^(upperarm|lowerarm|hand|index|middle|ring|pinky|thumb)/.test(b)) { arm += w; if (b.endsWith('_l')) left += w; if (!/^upperarm/.test(b)) low += w; } }
    if (arm > 0) ARMS.push(v); if (v >= 13380) continue;
    if (low > .9) HANDS[left > arm / 2 ? 'l' : 'r'].push(v); else if (!arm && ref[v * 3 + 1] < 3 && ref[v * 3 + 1] > -4) TRUNK.push(v);
  }
}

/** avatar: {gender 0..1, height cm, build, muscle, figure:{shoulders, breasts, waist, hips, buttocks: -1..1}, shape, mood, face:{slider:-1..1}}, heel in dm */
export function buildBody(av, poseName = 'relaxed', heel = 0) {
  const P = Float32Array.from(arr('base')), g = av.gender, f = 1 - g;
  addMorph(P, 'F', f); addMorph(P, 'M', g);
  const b = av.build || 0, bk = b > 0 ? 'wmax' : 'wmin';
  addMorph(P, 'F' + bk, f * Math.abs(b)); addMorph(P, 'M' + bk, g * Math.abs(b));
  const mu = av.muscle || 0, mk = mu < 0 ? 'soft' : 'mus';
  addMorph(P, 'F' + mk, f * Math.abs(mu)); addMorph(P, 'M' + mk, g * Math.abs(mu));
  // less can only be taken away where there is something: a male chest is flat already, and a slim one has lost some
  const bust = f * (1 + .3 * Math.min(0, b));
  for (const [s, [lo, hi]] of Object.entries(FIGURE)) { const v = av.figure?.[s] || 0; addMorph(P, s + (v < 0 ? '-' : '+'), v < 0 ? -v * lo * (s === 'breasts' ? bust : 1) : v * hi); }
  addMorph(P, 'bulge', g * 2); // a smooth, plain contour at the front of a male pelvis
  const tall = () => P[topV * 3 + 1] - P[lowV * 3 + 1], h0 = tall(), want = av.height / 10, dir = want > h0 ? 'hmax' : 'hmin';
  addMorph(P, 'F' + dir, f * .05); addMorph(P, 'M' + dir, g * .05);
  const per = (tall() - h0) / .05, k = clamp((want - h0) / per, 0, 1);
  addMorph(P, 'F' + dir, f * (k - .05)); addMorph(P, 'M' + dir, g * (k - .05));
  addMorph(P, 'calm', 1); if (av.mood) addMorph(P, 'expr_' + av.mood, 1);
  if (av.shape) addMorph(P, 'shape_' + av.shape, .75);
  for (const [s, v] of Object.entries(av.face || {})) addMorph(P, s + (v < 0 ? '-' : '+'), Math.abs(v));

  // pose
  const pose = POSES[poseName] || POSES.relaxed, nb = info.bones.length, j = info.bones.map((_, i) => jointOf(P, i));
  const out = { l: 0, r: 0 }, hp = Math.asin(clamp(heel / 2.1, 0, .8)) * 180 / Math.PI;
  const mir = s => s === 'l' ? 1 : -1;
  let R, O, TT; const turn = () => { R = []; O = []; for (let i = 0; i < nb; i++) {
    const [name, par] = info.bones[i], sd = name.slice(-1), base = name.slice(0, -2), q = pose[sd];
    const PR = par < 0 ? ID : R[par], aim = (child, d) => {
      const rest = norm(mulV(PR, sub(j[boneIdx[child + '_' + sd]], j[i])));
      return mulM(rotBetween(rest, norm([d[0] * mir(sd), d[1], d[2]])), PR);
    };
    let r = PR;
    if (q && base === 'clavicle') { const a = norm(q.ua); r = mulM(rotZ(mir(sd) * 13 * smooth(-.85, .1, a[1])), PR); } // the shoulder rises with a lifted arm
    else if (q && base === 'upperarm') r = aim('lowerarm', swing(q.ua, out[sd]));
    else if (q && base === 'lowerarm') r = aim('hand', swing(q.fa, out[sd]));
    else if (q && base === 'hand') r = aim('middle_01', q.ha);
    else if (q && base === 'thigh') r = aim('calf', q.th);
    else if (q && base === 'calf') r = aim('foot', q.ca);
    else if (q && base === 'foot') r = mulM(rotY(mir(sd) * (q.ft - 6)), rotX(hp));
    else if (q && base === 'ball') r = rotY(mir(sd) * (q.ft - 6));
    else if (/spine_02/.test(name) && pose.lean) r = mulM(rotZ(pose.lean), PR);
    else if (name === 'head') r = mulM(rotZ(-(pose.lean || 0) * .6), PR);
    R[i] = r;
    O[i] = par < 0 ? [0, 0, 0] : (() => { const d = mulV(R[par], sub(j[i], j[par])), o = O[par].w; return { w: [o[0] + d[0], o[1] + d[1], o[2] + d[2]] }; })();
    if (par < 0) O[i] = { w: j[i] };
  }
  TT = R.map((r, i) => { const a = mulV(r, j[i]); return [O[i].w[0] - a[0], O[i].w[1] - a[1], O[i].w[2] - a[2]]; }); };
  const Q = new Float32Array(NV * 3), I = arr('skinI'), W = arr('skinW');
  const place = v => {
    const x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2]; let X = 0, Y = 0, Z = 0;
    for (let c = 0; c < 4; c++) {
      const w = W[v * 4 + c]; if (!w) continue; const b = I[v * 4 + c], m = R[b], t = TT[b];
      X += w * (m[0] * x + m[1] * y + m[2] * z + t[0]); Y += w * (m[3] * x + m[4] * y + m[5] * z + t[1]); Z += w * (m[6] * x + m[7] * y + m[8] * z + t[2]);
    }
    Q[v * 3] = X; Q[v * 3 + 1] = Y; Q[v * 3 + 2] = Z;
  };
  turn(); for (let v = 0; v < NV; v++) place(v);
  for (let q = 0; q < 4; q++) { // swing the arms out until the hands clear the hips
    const wide = new Map(), key = v => Math.round(Q[v * 3 + 1] * 5) * 1000 + Math.round(Q[v * 3 + 2] * 5), deep = { l: 0, r: 0 };
    for (const v of TRUNK) for (const k of [key(v), key(v) + 1, key(v) - 1]) { const x = Q[v * 3], w = wide.get(k) || [0, 0], s = x < 0 ? 1 : 0; w[s] = Math.max(w[s], Math.abs(x)); wide.set(k, w); }
    for (const sd of ['l', 'r']) for (const v of HANDS[sd]) { const w = wide.get(key(v))?.[sd === 'l' ? 0 : 1]; if (w) deep[sd] = Math.max(deep[sd], w + .09 - Q[v * 3] * mir(sd)); }
    if (deep.l < .01 && deep.r < .01) break;
    for (const sd of ['l', 'r']) out[sd] = Math.min(.6, out[sd] + Math.max(0, deep[sd]) / 5);
    turn(); for (const v of ARMS) place(v);
  }
  let lo = 1e9; for (let v = 0; v < 13380; v++) lo = Math.min(lo, Q[v * 3 + 1]);
  const J = {};
  for (let v = 0; v < NV; v++) Q[v * 3 + 1] -= lo;
  info.bones.forEach((b, i) => { const w = O[i].w; J[b[0]] = [w[0], w[1] - lo, w[2]]; });
  const hi = boneIdx.head, hr = R[hi];
  return { P, Q, J, heel, floor: 0, tights: clearSkin(stencil(Q), Q), headR: hr, headT: [TT[hi][0], TT[hi][1] - lo, TT[hi][2]], height: av.height, mulV };
}
// Cloth is built on the tights mesh, and strong morphs can push the skin through it. Every tights point
// knows the skin points next to it, and moves out until none of them is above it.
const NEAR = 6, skinNear = (() => {
  const C = .25, key = (x, y, z) => (Math.floor(x / C) + 200) * 160000 + (Math.floor(y / C) + 200) * 400 + Math.floor(z / C) + 200, grid = new Map(), out = new Int32Array(T.n * NEAR).fill(-1);
  for (const v of new Set([...arr('body.v'), ...arr('gap.v')])) { const k = key(ref[v * 3], ref[v * 3 + 1], ref[v * 3 + 2]); grid.has(k) ? grid.get(k).push(v) : grid.set(k, [v]); }
  for (let i = 0; i < T.n; i++) {
    const x = TR[i * 3], y = TR[i * 3 + 1], z = TR[i * 3 + 2], l = [];
    for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (let c = -1; c < 2; c++) for (const v of grid.get(key(x + a * C, y + b * C, z + c * C)) || []) { const d = Math.hypot(ref[v * 3] - x, ref[v * 3 + 1] - y, ref[v * 3 + 2] - z); if (d < C) l.push([d, v]); }
    l.sort((p, q) => p[0] - q[0]).slice(0, NEAR).forEach((p, k) => out[i * NEAR + k] = p[1]);
  }
  return out;
})();
function clearSkin(t, Q) {
  const N = normalsOf(t, T.tri), { st, l } = T.nb; let up = new Float32Array(T.n);
  for (let i = 0; i < T.n; i++) for (let k = i * NEAR; k < (i + 1) * NEAR && skinNear[k] >= 0; k++) {
    const v = skinNear[k] * 3, x = Q[v] - t[i * 3], y = Q[v + 1] - t[i * 3 + 1], z = Q[v + 2] - t[i * 3 + 2], h = x * N[i * 3] + y * N[i * 3 + 1] + z * N[i * 3 + 2];
    if (h > up[i] && h > .5 * Math.hypot(x - h * N[i * 3], y - h * N[i * 3 + 1], z - h * N[i * 3 + 2])) up[i] = Math.min(h, .3); // only points above it, not ones further along a curve
  }
  for (let q = 0; q < 2; q++) { const b = up.slice(); for (let i = 0; i < T.n; i++) { let s = 0; for (let j = st[i]; j < st[i + 1]; j++) s += b[l[j]]; up[i] = Math.max(b[i], s / (st[i + 1] - st[i])); } }
  // around the collarbone the tights bridge the hollows, which would leave straps in the air: let them down onto the skin
  let down = new Float32Array(T.n);
  for (let i = 0; i < T.n; i++) {
    const w = smooth(.5, .2, T.at.aw[i]) * smooth(4.2, 4.6, T.at.y[i]); if (!w || up[i] || skinNear[i * NEAR + 2] < 0) continue;
    let h = -1; for (let k = i * NEAR; k < (i + 1) * NEAR && skinNear[k] >= 0; k++) { const v = skinNear[k] * 3; h = Math.max(h, (Q[v] - t[i * 3]) * N[i * 3] + (Q[v + 1] - t[i * 3 + 1]) * N[i * 3 + 1] + (Q[v + 2] - t[i * 3 + 2]) * N[i * 3 + 2]); }
    down[i] = Math.min(.25, Math.max(0, -h)) * w;
  }
  for (let q = 0; q < 1; q++) { const b = down.slice(); for (let i = 0; i < T.n; i++) { let s = 0; for (let j = st[i]; j < st[i + 1]; j++) s += b[l[j]]; down[i] = Math.min(b[i], s / (st[i + 1] - st[i])); } }
  for (let i = 0; i < T.n; i++) for (let c = 0; c < 3; c++) t[i * 3 + c] += N[i * 3 + c] * (up[i] - down[i]);
  return t;
}
/** Vertices of a fitted part (hair, brows, lashes, eyes, shoes) on the posed body. */
export function fitProxy(name, body, scaleOf) {
  const r = arr(name + '.r'), w = arr(name + '.w'), d = arr(name + '.d'), n = r.length / 3, o = new Float32Array(n * 3), Q = body.Q;
  const s = info.proxies[name].scale.map(([a, b, den], k) => a || b ? Math.abs(body.P[a * 3 + k] - body.P[b * 3 + k]) / den : 1);
  for (let i = 0; i < n; i++) {
    for (let k = 0; k < 3; k++) { const v = r[i * 3 + k] * 3, a = w[i * 3 + k]; o[i * 3] += Q[v] * a; o[i * 3 + 1] += Q[v + 1] * a; o[i * 3 + 2] += Q[v + 2] * a; }
    for (let k = 0; k < 3; k++) o[i * 3 + k] += d[i * 3 + k] * s[k];
  }
  return o;
}
export function normalsOf(pos, tri, out = new Float32Array(pos.length)) {
  out.fill(0);
  for (let i = 0; i < tri.length; i += 3) {
    const a = tri[i] * 3, b = tri[i + 1] * 3, c = tri[i + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const p of [a, b, c]) { out[p] += x; out[p + 1] += y; out[p + 2] += z; }
  }
  for (let i = 0; i < out.length; i += 3) { const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1; out[i] /= l; out[i + 1] /= l; out[i + 2] /= l; }
  return out;
}
