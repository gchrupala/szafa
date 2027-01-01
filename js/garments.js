// Cuts and sews garments onto a posed body. Every garment is either a "shell" (cloth that follows
// the body, trimmed to a neckline, hem, sleeves or legs), a "skirt" (cloth that hangs from the
// waist), or both. All of them share the flat pattern space (u, v) the editor draws in.
import { T, RJ, LAND, LEG_LEN, ARM_LEN, bodyAt, section, clamp, mix, smooth, normalsOf, along, V } from './body.js';

const PI = Math.PI;
const prof = (p, t) => { // piecewise-linear lookup in [[t, value], ...]
  if (typeof p === 'number') return p;
  if (t <= p[0][0]) return p[0][1];
  for (let i = 1; i < p.length; i++) if (t <= p[i][0]) return mix(p[i - 1][1], p[i][1], (t - p[i - 1][0]) / (p[i][0] - p[i - 1][0]));
  return p[p.length - 1][1];
};

// ---------------------------------------------------------------- where the cloth is cut (>0 inside), in dm
const SH = RJ.upperarm_l, NECK_Y = 5.62;
function neckline(n, x, y, side) {
  const ax = Math.abs(x), f = smooth(-.25, .25, side), w = n.w ?? .78, deep = n.deep ?? .55, back = n.back ?? .18;
  const ring = ry => y >= NECK_Y ? ax - w - (y - NECK_Y) * .9 : (Math.hypot(ax / w, (NECK_Y - y) / ry) - 1) * Math.min(w, ry);
  switch (n.type) {
    case 'high': return (n.top ?? 6.15) - y;
    case 'v': { const d = mix(ring(back), Math.max(NECK_Y - deep + ax * (deep / w) - y, ax - w) * .8, f); return d; }
    case 'square': return mix(ring(back), Math.max(ax - w, NECK_Y - deep - y), f);
    case 'strapless': { const top = (n.top ?? 4.25) + (n.sweet ? .28 * Math.exp(-(((ax - .8) / .5) ** 2)) - .1 : 0) * f; return top - y; }
    case 'straps': { const top = (n.top ?? 4.3) + .25 * Math.exp(-(((ax - .85) / .5) ** 2)) * f, sx = n.at ?? 1.05, sw = (n.strap ?? .09) + .2 * f * (1 - f); return Math.max(top - y, Math.min(sw - Math.abs(ax - sx - .1 * f * smooth(5.5, 5, y)), y - 3)); }
    case 'bra': { // cups in front, a band behind, straps that can lean in, meet or cross at the back
      const hump = Math.exp(-(((ax - .85) / .5) ** 2)), front = n.tri ? Math.max(n.band, n.tri - Math.abs(ax - .85) * 1.7) : (n.top ?? 4.2) + (n.hump ?? .25) * hump - (n.dip ?? .15) * Math.exp(-((ax / (n.dipW ?? .4)) ** 2));
      const sx = n.at ?? 1, sw = (n.strap ?? .09) + .2 * f * (1 - f), down = Math.max(0, 5.5 - y), behind = n.cross ? Math.abs(sx - down * n.cross) : Math.max(n.meet ?? 0, sx - down * (n.lean ?? .1));
      const body = mix(n.back ?? 3.55, front, f) - y; if (n.bare) return body;
      return Math.max(body, Math.min(sw - Math.abs(ax - mix(behind, sx - .1 * smooth(5.5, 5, y), f)), y - 3)); }
    case 'halter': { const top = mix(3.9, 4.35, f), sx = mix(1.1, .5, clamp((y - 4) / 1.7)); return Math.max(top - y, Math.min(.22 - Math.abs(ax - sx), f - .3, 5.95 - y), Math.min(y - 5.75, 5.95 - y)); }
    case 'off': return (n.top ?? 4.55) - y;
    case 'one': return 4.75 + x * .55 - y;
    default: return mix(ring(back), ring(deep), f);
  }
}
/** Signed cut distance of measured point i for garment spec s. */
export function cutAt(s, at, i) {
  const x = at.x[i], y = at.y[i], side = at.side[i], arm = at.arm[i], leg = at.leg[i], isArm = at.aw[i] > .5;
  let d = 9;
  if (s.top) {
    const t = s.top, bare = ['strapless', 'straps', 'halter', 'one', 'bra'].includes(t.neck.type);
    const sl = t.sleeve;
    if (t.neck.type === 'off') d = isArm || Math.abs(x) > SH[0] ? Math.min(4.75 - y + .1, (sl - arm) * ARM_LEN) : neckline(t.neck, x, y, side);
    else {
      d = neckline(t.neck, x, y, side);
      if (bare) d = Math.min(d, t.neck.type === 'one' && x > 0 && sl != null ? (sl - arm) * ARM_LEN : (-.08 - arm) * ARM_LEN);
      else if (sl == null) d = Math.min(d, ((t.hole ?? -.06) - arm) * ARM_LEN);
      else d = Math.min(d, (sl - arm) * ARM_LEN);
    }
    if (!isArm && !s.legs) d = Math.min(d, y - (t.hem + (t.dip || 0) * side * -.5 + (t.hemV ? -t.hemV * Math.max(0, 1 - Math.abs(x)) * (side > 0) : 0)));
    if (isArm && !s.legs && y < t.hem && arm < .1) d = Math.min(d, y - t.hem);
  }
  if (s.legs) {
    const l = s.legs;
    if (!s.top) d = isArm ? -1 : Math.min(d, l.waist - y);
    if (l.brief) d = Math.min(d, (y - (LAND.crotch - .12) - Math.max(0, Math.abs(x) - .28) * l.brief) * .7);
    else d = Math.min(d, (l.end - leg) * LEG_LEN);
  }
  if (s.band) { const [a, b] = s.band.r; d = s.band.on === 'arm' ? (at.aw[i] > .5 ? Math.min(arm - a, b - arm) * ARM_LEN : -1) : at.lw[i] > .3 || y < 0 ? Math.min((leg - a) * LEG_LEN, (b - leg) * LEG_LEN) : -1; if (s.band.only && x * s.band.only < 0) d = -1; }
  if (s.pump) d = at.lw[i] > .3 && y < RJ.foot_l[1] + 1.2 ? s.pump[1] + s.pump[0] * (at.z[i] - RJ.foot_l[2]) - (y + 8.3) : -1;
  if (s.belt) d = isArm ? -1 : Math.min(s.belt[1] - y, y - s.belt[0]);
  if (s.open != null && side > 0 && !isArm) d = Math.min(d, Math.abs(x) - (s.open + (s.openWide || 0) * smooth(3, 6, y)));
  return d;
}

// ---------------------------------------------------------------- clipping along the cut, with a folded edge
const ST = 13; // x y z  nx ny nz  u v  side  d  rx ry rz
function clip(pos, nrm, d, thick) {
  const at = T.at, out = [], tri = [], map = new Map(), vert = i => {
    let k = map.get(i); if (k != null) return k;
    k = out.length / ST; map.set(i, k);
    out.push(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2], nrm[i * 3], nrm[i * 3 + 1], nrm[i * 3 + 2], at.u[i], at.v[i], at.side[i], d[i], at.x[i], at.y[i], at.z[i]);
    return k;
  }, edge = (i, j) => {
    const key = i < j ? i * 65536 + j : j * 65536 + i; let k = map.get('e' + key); if (k != null) return k;
    const a = vert(i) * ST, b = vert(j) * ST, t = d[i] / (d[i] - d[j]); k = out.length / ST; map.set('e' + key, k);
    for (let c = 0; c < ST; c++) out.push(mix(out[a + c], out[b + c], t));
    return k;
  };
  const rim = [];
  for (let f = 0; f < T.tri.length; f += 3) {
    const v = [T.tri[f], T.tri[f + 1], T.tri[f + 2]], s = v.map(i => d[i] > 0), n = s[0] + s[1] + s[2];
    if (!n) continue;
    if (n === 3) { tri.push(vert(v[0]), vert(v[1]), vert(v[2])); continue; }
    const k = n === 1 ? s.indexOf(true) : s.indexOf(false), a = v[k], b = v[(k + 1) % 3], c = v[(k + 2) % 3], ab = edge(a, b), ac = edge(a, c);
    let p, q;
    if (n === 1) { tri.push(vert(a), ab, ac); p = ab; q = ac; }
    else { const B = vert(b), C = vert(c); tri.push(ab, B, C, ab, C, ac); p = ac; q = ab; }
    rim.push([p, q]);
  }
  // the folded edge faces away from the cloth, so it needs normals of its own
  const face = new Map(), lip = new Map(), vec = (k, o) => [out[k * ST + o], out[k * ST + o + 1], out[k * ST + o + 2]];
  for (const [p, q] of rim) { const t = V.sub(vec(q, 0), vec(p, 0)); for (const k of [p, q]) { const w = V.cross(t, vec(k, 3)), s = face.get(k) || [0, 0, 0]; face.set(k, s.map((x, c) => x + w[c])); } }
  const fold = k => {
    let q = lip.get(k); if (q != null) return q; q = out.length / ST; lip.set(k, q); const w = V.norm(face.get(k));
    for (const th of [0, thick]) for (let c = 0; c < ST; c++) out.push(c < 3 ? out[k * ST + c] - out[k * ST + 3 + c] * th : c < 6 ? w[c - 3] : c === 9 ? 0 : out[k * ST + c]);
    return q;
  };
  for (const [p, q] of rim) { const a = fold(p), b = fold(q); tri.push(a, a + 1, b, b, a + 1, b + 1); }
  return { v: out, tri, rim };
}

// how much each point belongs to the place where the legs meet
const CROTCH = Float32Array.from({ length: T.n }, (_, i) => { const at = T.at, w = smooth(.62, .2, Math.abs(at.x[i])) * smooth(LAND.crotch - .8, LAND.crotch - .3, at.y[i]) * smooth(LAND.crotch + .6, LAND.crotch + .1, at.y[i]); return at.aw[i] < .1 && w > .01 ? w : 0; });
const CROTCH_LOW = CROTCH.map((w, i) => w * smooth(.4, .1, T.at.y[i] - LAND.crotch)); // briefs: only the underside

// ---------------------------------------------------------------- outfit context: one posed body, dressed from the inside out
export class Fitting {
  constructor(body) {
    this.body = body; this.J = body.J;
    this.N = normalsOf(body.tights, T.tri);
    this.clear = new Float32Array(T.n).fill(.012);   // how far out the cloth already worn sits
    this.base = Float32Array.from(body.tights);
    const J = body.J, m = (a, b) => (J[a + '_l'][1] + J[a + '_r'][1]) / 2;
    this.yMap = [[-8.35, .02 + body.heel], [RJ.foot_l[1], m('foot')], [RJ.calf_l[1], m('calf')], [RJ.thigh_l[1], m('thigh')], [RJ.spine_02[1], J.spine_02[1]], [RJ.spine_03[1], J.spine_03[1]], [RJ.clavicle_l[1], m('clavicle')], [RJ.head[1], J.head[1]]];
    this.chains = {}; for (const s of 'lr') { this.chains['a' + s] = ['upperarm', 'lowerarm', 'hand'].map(b => J[b + '_' + s]); this.chains['l' + s] = ['thigh', 'calf', 'foot'].map(b => J[b + '_' + s]); }
  }
  y(ref) { return prof(this.yMap, ref); }
  outer(i) { const c = this.clear[i], t = this.base, n = this.N; return [t[i * 3] + n[i * 3] * c, t[i * 3 + 1] + n[i * 3 + 1] * c, t[i * 3 + 2] + n[i * 3 + 2] * c]; }

  /** Thickness of what is underneath, widened and blurred so waistbands don't print through. */
  soft(near) {
    const { st, l } = T.nb; let a = Float32Array.from(this.clear);
    for (let q = 0; q < 7; q++) { const b = Float32Array.from(a); for (let i = 0; i < T.n; i++) if (near[i]) { let m = 0, s = 0; for (let j = st[i]; j < st[i + 1]; j++) { const v = b[l[j]]; s += v; if (v > m) m = v; } s /= st[i + 1] - st[i]; a[i] = q < 2 ? Math.max(b[i], m * .9) : Math.max(this.clear[i], (b[i] + s) / 2); } }
    return a;
  }

  /** Cloth following the body. Returns an interleaved mesh. */
  shell(s, d) {
    const at = T.at, n = T.n, N = this.N, base = this.base, ease = s.ease ?? .05, gap = s.gap ?? .03;
    const thin = ['straps', 'bra'].includes(s.top?.neck.type), hold = new Float32Array(T.n).fill(gap); if (thin) for (let i = 0; i < T.n; i++) hold[i] += .015 * smooth(4.2, 4.6, at.y[i]); // narrow straps lie on top of the shoulder, or skin would show through them
    const near = new Uint8Array(n); for (let i = 0; i < n; i++) near[i] = d[i] > -.7;
    const off = new Float32Array(n), P = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      // less ease where cloth rests on the shoulders or is held by a band
      const rest = at.aw[i] < .5 ? 1 - .7 * smooth(4.4, 5.2, at.y[i]) : mix(.35, 1, smooth(0, .8, at.arm[i]));
      off[i] = this.clear[i] + hold[i] + ease * rest;
      for (let c = 0; c < 3; c++) P[i * 3 + c] = base[i * 3 + c] + N[i * 3 + c] * off[i];
    }
    const { st, l } = T.nb, cl = this.soft(near), relax = (it, k = .6) => {
      for (let q = 0; q < it; q++) {
        const B = Float32Array.from(P);
        for (let i = 0; i < n; i++) if (near[i]) {
          let x = 0, y = 0, z = 0; const a = st[i], b = st[i + 1]; if (b - a < 4) continue;
          for (let j = a; j < b; j++) { const v = l[j] * 3; x += B[v]; y += B[v + 1]; z += B[v + 2]; }
          const w = k / (b - a); P[i * 3] += x * w - B[i * 3] * k; P[i * 3 + 1] += y * w - B[i * 3 + 1] * k; P[i * 3 + 2] += z * w - B[i * 3 + 2] * k;
        }
      }
    };
    relax(s.loose ?? 4);
    // hang: below the bust and seat, cloth falls from the widest point above
    const box = s.box ?? 0, TH = 48, RW = 44;
    if (box) {
      const yTop = this.y(4.9), yLow = this.y(Math.min(s.top?.hem ?? 0, 0) - .8), cx = this.J.spine_02[0], cz = (this.J.spine_02[2] + this.J.spine_03[2]) / 2 + .15, g = new Float32Array(TH * RW);
      const row = y => clamp((yTop - y) / (yTop - yLow) * (RW - 1), 0, RW - 1.001), col = (x, z) => (Math.atan2(x - cx, z - cz) / 2 / PI + 1) % 1 * TH;
      for (let i = 0; i < n; i++) if (at.aw[i] < .35) {
        const y = P[i * 3 + 1]; if (y > yTop + .1 || y < yLow) continue;
        const r = Math.hypot(P[i * 3] - cx, P[i * 3 + 2] - cz), k = Math.round(row(y)) * TH + Math.floor(col(P[i * 3], P[i * 3 + 2])) % TH; g[k] = Math.max(g[k], r);
      }
      for (let r = 0; r < RW; r++) { // fill gaps, then let each row hang from the one above
        for (let t = 0; t < TH; t++) { const k = r * TH + t; if (!g[k]) { const a = g[r * TH + (t + 1) % TH], b = g[r * TH + (t + TH - 1) % TH]; g[k] = a && b ? (a + b) / 2 : a || b || (r ? g[k - TH] : 1.3); } }
        if (r) for (let t = 0; t < TH; t++) { const k = r * TH + t; g[k] = Math.max(g[k], g[k - TH] - .004); }
      }
      for (let q = 0; q < 3; q++) { const b = Float32Array.from(g); for (let r = 0; r < RW; r++) for (let t = 0; t < TH; t++) g[r * TH + t] = (b[r * TH + t] * 2 + b[r * TH + (t + 1) % TH] + b[r * TH + (t + TH - 1) % TH] + b[Math.max(0, r - 1) * TH + t] + b[Math.min(RW - 1, r + 1) * TH + t]) / 6; }
      for (let i = 0; i < n; i++) if (near[i] && at.aw[i] < .5) {
        const y = P[i * 3 + 1]; if (y > yTop || y < yLow - .3) continue;
        const x = P[i * 3] - cx, z = P[i * 3 + 2] - cz, r = Math.hypot(x, z), R = row(y), r0 = R | 0, C = (col(P[i * 3], P[i * 3 + 2]) - .5 + TH) % TH, c0 = C | 0, c1 = (c0 + 1) % TH, ft = C - c0, fr = R - r0;
        const want = mix(mix(g[r0 * TH + c0], g[r0 * TH + c1], ft), mix(g[(r0 + 1) * TH + c0], g[(r0 + 1) * TH + c1], ft), fr) * (1 - Math.max(0, .03));
        const fade = smooth(yTop, yTop - 1, y) * (1 - smooth(.15, .5, at.aw[i])), nip = s.cinch ? 1 - .75 * Math.exp(-(((at.y[i] - s.cinch) / .45) ** 2)) : 1;
        const k = 1 + Math.max(0, want - r) / Math.max(r, .3) * box * fade * nip; P[i * 3] = cx + x * k; P[i * 3 + 2] = cz + z * k;
      }
      relax(2);
    }
    // sleeves and legs fuller than the limb
    const widen = (chain, W, min, sel) => {
      const ch = this.chains; for (let i = 0; i < n; i++) {
        if (!near[i] || !sel(i)) continue;
        const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], a = along(p, ch[chain + (at.x[i] > 0 ? 'l' : 'r')]); if (a.t < min) continue;
        const w = prof(W, a.t); if (a.r >= w || a.r < .01) continue;
        const f = smooth(min, min + (chain === 'a' ? .75 : .35), a.t) * (chain === 'a' ? smooth(.4, .9, at.aw[i]) : 1), k = 1 + (w / a.r - 1) * f;
        for (let c = 0; c < 3; c++) P[i * 3 + c] = a.c[c] + (p[c] - a.c[c]) * k;
        if (chain === 'l') { const mid = .03, sgn = Math.sign(at.x[i]), cxx = (this.J.thigh_l[0] + this.J.thigh_r[0]) / 2; if (Math.abs(this.J.calf_l[2] - this.J.calf_r[2]) < .8 && (P[i * 3] - cxx) * sgn < mid) P[i * 3] = cxx + mid * sgn; }
      }
    };
    if (s.sleeveW) widen('a', s.sleeveW, .05, i => at.aw[i] > .4);
    if (s.legW) widen('l', s.legW, .12, i => at.aw[i] < .5 && at.y[i] < LAND.crotch + .3);
    if (s.sleeveW || s.legW) relax(1, .5);
    for (let i = 0; i < n; i++) if (near[i]) { // never let cloth sink into what is underneath
      const q = i * 3, h = (P[q] - base[q]) * N[q] + (P[q + 1] - base[q + 1]) * N[q + 1] + (P[q + 2] - base[q + 2]) * N[q + 2], m = cl[i] + hold[i];
      if (h < m) for (let c = 0; c < 3; c++) P[q + c] += N[q + c] * (m - h);
      if (P[q + 1] < .015) P[q + 1] = .015;
    }
    if (s.legs) { // where the legs meet, ease the cloth into a smooth arch; the skin there is out of sight
      const w = s.legs.brief ? CROTCH_LOW : CROTCH, mid = (this.J.thigh_l[0] + this.J.thigh_r[0]) / 2;
      for (let q = 0; q < 24; q++) {
        const B = Float32Array.from(P);
        for (let i = 0; i < n; i++) if (w[i]) for (let c = 0; c < 3; c++) { let m = 0; for (let j = st[i]; j < st[i + 1]; j++) m += B[l[j] * 3 + c]; P[i * 3 + c] += (m / (st[i + 1] - st[i]) - B[i * 3 + c]) * w[i] * .7; }
        for (let i = 0; i < n; i++) if (w[i] && at.lw[i] > .5 && Math.abs(at.x[i]) > .02) { const g = Math.sign(at.x[i]); const least = Math.min(.012, (base[i * 3] - mid) * g - off[i]); if ((P[i * 3] - mid) * g < least) P[i * 3] = mid + least * g; } // broad thighs may cross the middle
      }
      for (let i = 0; i < n; i++) if (w[i]) { // further down the thigh the skin can be seen, so the cloth has to clear it again
        const q = i * 3, h = (P[q] - base[q]) * N[q] + (P[q + 1] - base[q + 1]) * N[q + 1] + (P[q + 2] - base[q + 2]) * N[q + 2], m = (cl[i] + gap - h) * smooth(LAND.crotch - .2, LAND.crotch - .5, at.y[i]);
        if (m > 0) for (let c = 0; c < 3; c++) P[q + c] += N[q + c] * m;
      }
    }
    const nr = normalsOf(P, T.tri), mesh = clip(P, nr, d, s.thick ?? .05);
    for (let i = 0; i < n; i++) if (d[i] > -.12) {
      const q = i * 3; this.clear[i] = Math.max(this.clear[i], Math.min(1.2, (P[q] - base[q]) * N[q] + (P[q + 1] - base[q + 1]) * N[q + 1] + (P[q + 2] - base[q + 2]) * N[q + 2]));
    }
    this.last = { P, d };
    return mesh;
  }

  /** Radius of everything worn so far around the pelvis axis, at real height y, towards angle th. */
  hulls(ys, cx, cz, TH) {
    const at = T.at, pts = ys.map(() => []), y0 = ys[0], dy = ys[1] - ys[0];
    for (let i = 0; i < T.n; i++) if (at.aw[i] < .4) { const p = this.outer(i), k = (p[1] - y0) / dy; for (const r of [Math.floor(k), Math.ceil(k)]) if (r >= 0 && r < ys.length) pts[r].push([p[0] - cx, p[2] - cz]); }
    for (let r = pts.length - 1; r > 0; r--) pts[r].push(...pts[r - 1]);
    return pts.map(a => {
      const out = new Float32Array(TH); if (a.length < 3) return null;
      a.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
      const half = l => { const h = []; for (const p of l) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (p[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (p[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
      const H = [...half(a), ...half([...a].reverse())];
      for (let t = 0; t < TH; t++) {
        const th = t / TH * 2 * PI, dx = Math.sin(th), dz = Math.cos(th);
        for (let i = 0; i < H.length; i++) {
          const p = H[i], q = H[(i + 1) % H.length], ex = q[0] - p[0], ez = q[1] - p[1], D = dx * ez - dz * ex; if (Math.abs(D) < 1e-9) continue;
          const r = (p[0] * ez - p[1] * ex) / D, k = (p[0] * dz - p[1] * dx) / D; if (r > 0 && k >= -1e-6 && k <= 1 + 1e-6) out[t] = Math.max(out[t], r);
        }
      }
      return out;
    });
  }

  /** Cloth hanging from the waist. k: {top, hem, flare, cling, folds, amp, high, slit, tiers, puff, gap} in reference heights */
  skirt(k) {
    const TH = 128, RW = 44, top = k.top ?? 2.2, J = this.J, cx = (J.thigh_l[0] + J.thigh_r[0]) / 2, cz = (J.pelvis[2] + J.spine_02[2]) / 2 + .1;
    const yr = [], ys = []; const yA = this.y(top), yB = Math.max(.05, this.y(k.hem));
    for (let r = 0; r < RW; r++) { const s = r / (RW - 1); ys.push(mix(yA, yB, s)); yr.push(mix(top, k.hem, s)); }
    const H = this.hulls(ys, cx, cz, TH); for (let q = 0; q < 4; q++) { const b = H.map(h => h && Float32Array.from(h)); for (let r = 1; r < RW - 1; r++) if (b[r - 1] && b[r] && b[r + 1]) for (let t = 0; t < TH; t++) H[r][t] = (b[r - 1][t] + b[r][t] * 2 + b[r + 1][t]) / 4; }
    const R = new Float32Array(RW * TH), gap = (k.gap ?? .045), fl = k.flare ?? .6, cling = k.cling ?? 0, hipS = clamp((top - .3) / (top - k.hem));
    const lift = k.lift || 0;
    for (let r = 0; r < RW; r++) for (let t = 0; t < TH; t++) {
      const i = r * TH + t, sup = (H[r] ? H[r][t] : 0) + gap, up = r ? R[i - TH] : 0;
      R[i] = r ? Math.max(sup, up - cling * .09) : sup;
    }
    for (let q = 0; q < 6; q++) { const b = Float32Array.from(R); for (let r = 1; r < RW; r++) for (let t = 0; t < TH; t++) { const i = r * TH + t; R[i] = Math.max(b[i] * .5 + (b[r * TH + (t + 1) % TH] + b[r * TH + (t + TH - 1) % TH]) * .25, (H[r] ? H[r][t] : 0) + gap); } }
    const v = [], tri = [], nF = k.folds ?? 11, am = (k.amp ?? .06) * (k.cling ? 1 : 1.7), sh = k.pleat;
    const W0 = section(Math.max(top, 1)).w, hw = s => Math.max(section(mix(top, k.hem, s) > LAND.crotch ? mix(top, k.hem, s) : .2).w, W0) * 1.05 + fl * .75 * Math.pow(s, k.pow ?? 1);
    const s0 = k.cover == null ? 0 : clamp((top - k.cover) / (top - k.hem), 0, .8);
    for (let r = 0; r < RW; r++) for (let t = 0; t <= TH; t++) {
      const s1 = r / (RW - 1), t0 = t % TH, th = t / TH * 2 * PI - PI, src = (t0 + TH / 2) % TH, back = (1 - Math.cos(th)) / 2;
      const s = k.cover == null ? s1 : Math.max(0, (s1 - s0) / (1 - s0)); // stays flat under a jumper, then swings out
      const w = sh ? (Math.abs((t * nF / TH) % 1 - .5) * 4 - 1) : Math.sin(th * nF + 1.3 * Math.sin(th * 2 + 1)) * (.75 + .25 * Math.sin(th * 3 + 2));
      const tier = k.tiers ? .16 * ((s * k.tiers) % 1) * (s > .02) : 0;
      let rad = R[r * TH + src] + fl * Math.pow(s, k.pow ?? 1) + (k.puff || 0) * Math.sin(Math.min(1, s * 1.02) * PI) + am * w * smooth(k.pleat ? 0 : .05, k.pleat ? .25 : .9, s) * (1 + fl * .5) + tier + (k.ruffle || 0) * smooth(.82, 1, s) * Math.sin(th * 26) * .5;
      const hemLift = (k.high || 0) * (1 - back) * s + (k.hanky || 0) * Math.abs(Math.sin(th * 2.5)) * s;
      let y = mix(ys[r], ys[0], clamp(hemLift)) + lift * s * s;
      if (k.peplum) y = ys[r];
      const a = Math.abs(th), f = a < PI / 2, fold = (f ? a : PI - a) / (PI / 2);
      let d = Math.min((1 - s1) * (ys[0] - ys[RW - 1]) + .001, k.join ? 9 : s1 * (ys[0] - ys[RW - 1]) + .001);
      if (k.open != null && f) d = Math.min(d, Math.abs(Math.sin(th)) * rad - k.open - (k.openFlare || 0) * s);
      if (k.slit) { const sd = Math.abs(th - (k.slitAt ?? .5)) * rad; if (s > 1 - k.slit) d = Math.min(d, sd - (s - 1 + k.slit) * .7); }
      v.push(cx + Math.sin(th) * rad, y, cz + Math.cos(th) * rad, 0, 0, 0, Math.sign(th) * hw(s1) * fold, yr[r], Math.cos(th), d, Math.sin(th) * 2.6, yr[r] * .35, Math.cos(th) * 2.6);
    }
    const C = TH + 1, on = i => v[i * ST + 9] > 0;
    for (let r = 0; r < RW - 1; r++) for (let t = 0; t < TH; t++) { const a = r * C + t, b = a + 1, c = a + C, e = c + 1; if (on(a) || on(b) || on(c) || on(e)) tri.push(a, c, b, b, c, e); }
    const P = new Float32Array(v.length / ST * 3); for (let i = 0; i < P.length / 3; i++) for (let c = 0; c < 3; c++) P[i * 3 + c] = v[i * ST + c];
    const nr = normalsOf(P, tri);
    for (let r = 0; r < RW; r++) { const a = r * C * 3, b = a + TH * 3; for (let c = 0; c < 3; c++) { const m = nr[a + c] + nr[b + c]; nr[a + c] = nr[b + c] = m / 2; } }
    for (let i = 0; i < P.length / 3; i++) for (let c = 0; c < 3; c++) v[i * ST + 3 + c] = nr[i * 3 + c];
    // layers worn later must clear the top of the skirt
    for (let i = 0; i < T.n; i++) if (T.at.aw[i] < .4) { const p = this.outer(i); if (p[1] < yA && p[1] > this.y(Math.max(k.hem, -.4))) { const r = clamp(Math.round((yA - p[1]) / (yA - yB) * (RW - 1)), 0, RW - 1), x = p[0] - cx, z = p[2] - cz, t = Math.round((Math.atan2(x, z) / 2 / PI + 1) * TH) % TH, q = R[r * TH + t] + fl * Math.pow(r / RW, k.pow ?? 1) + am; this.clear[i] += clamp(q - Math.hypot(x, z), 0, .5); } }
    return { v, tri, rim: [] };
  }

  /** Point on the outermost cloth at flat-pattern position (u, v). */
  surf(u, v, front = true, lift = .03) {
    const at = T.at, t = T.tri; let best = null, bd = 1e9;
    for (let f = 0; f < t.length; f += 3) {
      const a = t[f], b = t[f + 1], c = t[f + 2]; if ((at.side[a] > 0) !== front || Math.abs(at.v[a] - v) > .7 || Math.abs(at.u[a] - u) > .7) continue;
      const x1 = at.u[b] - at.u[a], y1 = at.v[b] - at.v[a], x2 = at.u[c] - at.u[a], y2 = at.v[c] - at.v[a], D = x1 * y2 - x2 * y1; if (Math.abs(D) < 1e-7) continue;
      const px = u - at.u[a], py = v - at.v[a], k = (px * y2 - x2 * py) / D, m = (x1 * py - px * y1) / D, q = Math.max(-k, -m, k + m - 1, 0);
      if (q < bd) { bd = q; best = [a, b, c, 1 - k - m, k, m]; if (!q) break; }
    }
    if (!best) return { p: [0, this.y(v), 1], n: [0, 0, 1] };
    const p = [0, 0, 0], n = [0, 0, 0];
    for (let i = 0; i < 3; i++) { const o = this.outer(best[i]), w = best[i + 3]; for (let c = 0; c < 3; c++) { p[c] += o[c] * w; n[c] += this.N[best[i] * 3 + c] * w; } }
    const nn = V.norm(n); return { p: p.map((x, c) => x + nn[c] * lift), n: nn };
  }

  /** The neckline edge as an ordered ring of points with outward normals (angle 0 = front). */
  neckRing(mesh, count = 64) {
    const J = this.J, c = [J.neck_01[0], 0, J.neck_01[2] + .12], bins = Array.from({ length: count }, () => []);
    for (const e of mesh.rim) for (const k of e) { const q = k * ST, v = mesh.v; if (v[q + 11] < 3 || Math.abs(v[q + 10]) > SH[0] + .1) continue; const th = Math.atan2(v[q] - c[0], v[q + 2] - c[2]); bins[Math.round((th / 2 / PI + 1) * count) % count].push([v[q], v[q + 1], v[q + 2]]); }
    const P = bins.map(b => b.length ? b.reduce((s, p) => [s[0] + p[0] / b.length, s[1] + p[1] / b.length, s[2] + p[2] / b.length], [0, 0, 0]) : null);
    if (P.filter(Boolean).length < 8) return null;
    for (let i = 0; i < count; i++) if (!P[i]) { let a = 1, b = 1; while (!bins[(i - a + count) % count].length) a++; while (!bins[(i + b) % count].length) b++; const p = P[(i - a + count) % count], q = P[(i + b) % count]; P[i] = p.map((x, k) => mix(x, q[k], a / (a + b))); }
    for (let q = 0; q < 2; q++) { const B = P.map(p => [...p]); for (let i = 0; i < count; i++) for (let k = 0; k < 3; k++) P[i][k] = (B[i][k] * 2 + B[(i + 1) % count][k] + B[(i + count - 1) % count][k]) / 4; }
    return P.map((p, i) => ({ p, th: i / count * 2 * PI, o: V.norm([p[0] - c[0], 0, p[2] - c[2]]) }));
  }
}

export const STRIDE = ST;
/** Cut distances for a spec over the cloth mesh and the body skin. */
export const cutAll = s => { const d = new Float32Array(T.n); for (let i = 0; i < T.n; i++) d[i] = cutAt(s, T.at, i); return d; };
export const cutBody = s => { const d = new Float32Array(bodyAt.n); for (let i = 0; i < bodyAt.n; i++) d[i] = cutAt(s, bodyAt, i); return d; };
export const hasShell = s => !!(s.top || s.legs || s.band || s.belt || s.pump);
