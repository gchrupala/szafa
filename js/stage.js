// Everything three.js: lights, materials, and the Doll that assembles body, hair and clothes.
import * as THREE from '../vendor/three.module.js';
import { arr, info, T, LAND, bodyAt, buildBody, fitProxy, normalsOf, clamp, smooth, hasPart, loadPart } from './body.js';
import { fuzz, GROWN } from './fuzz.js';
import { Fitting, STRIDE, cutAll, cutBody, hasShell } from './garments.js';
import { paintSide, blend } from './textures.js';
import { CUTS, resolve } from './cuts.js';
import { EXTRAS } from './extras.js';

const loader = new THREE.TextureLoader(), texCache = new Map();
const base = new URL('../assets/tex/', import.meta.url);
export const pending = new Set();
function tex(name) {
  if (!texCache.has(name)) {
    const p = new Promise(r => { const t = loader.load(new URL(name + '.webp', base).href, () => r(), undefined, () => r()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; texCache.set(name, t); });
    pending.add(p); p.then(() => { pending.delete(p); window.dispatchEvent(new Event('tex')); });
  }
  return texCache.get(name);
}
export const texturesReady = async () => { while (pending.size) await Promise.all(pending); };

// fabric: roughness, metalness, weave size (threads per dm), weave depth, wrinkle depth, sheen
export const FABRICS = {
  cotton: { name: 'Cotton', r: .85, m: 0, w: 42, d: .5, f: 1 }, denim: { name: 'Denim', r: .82, m: 0, w: 26, d: 1.2, f: 1.15, twill: 1 },
  knit: { name: 'Knit', r: .95, m: 0, w: 9, d: 3, f: .5, knit: 1 }, silk: { name: 'Silk', r: .47, m: .02, w: 0, d: 0, f: .95 },
  leather: { name: 'Leather', r: .52, m: .02, w: 15, d: .5, f: 1.2, grain: 1 }, velvet: { name: 'Velvet', r: 1, m: 0, w: 60, d: .3, f: .8, sheen: 1 },
  wool: { name: 'Wool', r: 1, m: 0, w: 16, d: 1.4, f: .6, twill: 1 }, sequin: { name: 'Sequins', r: .22, m: .75, w: 8, d: 0, f: .3, sequin: 1 },
  nylon: { name: 'Nylon', r: .45, m: 0, w: 0, d: 0, f: .7 },
  metal: { name: 'Metallic', r: .3, m: .85, w: 0, d: 0, f: .35 }, fur: { name: 'Fluffy', r: 1, m: 0, w: 7, d: 6, f: .3, sheen: 1, grain: 1 },
  latex: { name: 'Shiny', r: .16, m: 0, w: 0, d: 0, f: .7 }, sheer: { name: 'Sheer', r: .6, m: 0, w: 30, d: .4, f: .9, alpha: .55 },
};
const VERT = `attribute vec2 aUv; attribute vec2 aInfo; attribute vec3 aRef; varying vec2 vPat; varying vec2 vInfo; varying vec3 vRef;
`;
const FRAG = `varying vec2 vPat; varying vec2 vInfo; varying vec3 vRef;
uniform sampler2D mapF, mapB; uniform vec3 win, trimC; uniform float trimW, weave, weaveD, fold, stitch, mode;
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
float folds(vec3 p){vec3 q=p+.8*vec3(n3(p*.9+3.),n3(p*.9+7.),n3(p*.9+11.));float a=n3(q*vec3(1.5,.75,1.5)),b=n3(q*vec3(2.6,1.9,2.6)+5.);return (smoothstep(.25,.8,a)*.7+b*.3);}
float cloth(){float h=fold*.14*folds(vRef);
 float px=max(fwidth(vPat.x),fwidth(vPat.y));
 if(weave>0.){vec2 w=vPat*weave;float k=smoothstep(.2,.06,px*weave);if(k>0.){float t;
  if(mode>.5&&mode<1.5)t=.5+.5*sin((w.x+w.y)*6.283);
  else if(mode>1.5&&mode<2.5){float c=abs(fract(w.x)-.5);t=.5+.5*sin((w.y-c*1.4)*6.283);t*=1.-pow(c*2.,4.);}
  else if(mode>2.5&&mode<3.5)t=n3(vec3(w,1.));
  else t=.5+.25*sin(w.x*6.283)+.25*sin(w.y*6.283);
  h+=k*t*weaveD*.006;}}
 if(stitch>0.)h-=.004*smoothstep(.04,0.,abs(vInfo.y-stitch));
 if(trimW>0.)h+=.014*smoothstep(trimW+.04,trimW-.04,vInfo.y);
 return h;}
`;
const blank = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
function clothMaterial({ fabric = 'cotton', color, mapF, mapB, win, trim, trimW = 0, stitch = 0, raw }) {
  let f = FABRICS[fabric] || FABRICS.cotton; if (raw) { f = { ...f, d: 0, f: .25 }; stitch = 0; } // a design still on the table: no weave, folds or stitching yet
  const P = f.sheen ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial;
  const m = new P({ color: mapF ? 0xffffff : color, roughness: f.r, metalness: f.m, side: THREE.DoubleSide });
  if (f.sheen) { m.sheen = .8; m.sheenRoughness = .45; m.sheenColor = new THREE.Color(color || '#ffffff').lerp(new THREE.Color('#fff'), .5); }
  if (f.alpha) { m.transparent = true; m.opacity = f.alpha; m.depthWrite = false; }
  const mode = f.sequin ? 4 : f.twill ? 1 : f.knit ? 2 : f.grain ? 3 : 0;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, { mapF: { value: mapF || blank }, mapB: { value: mapB || blank }, win: { value: new THREE.Vector3(win?.cx || 0, win?.cy || 0, win?.size || 1) }, trimC: { value: new THREE.Color(trim || '#fff') }, trimW: { value: trim ? trimW : 0 }, weave: { value: f.w }, weaveD: { value: f.d }, fold: { value: f.f }, stitch: { value: stitch }, mode: { value: mode } });
    s.vertexShader = VERT + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvPat=aUv;vInfo=aInfo;vRef=aRef;');
    s.fragmentShader = FRAG + s.fragmentShader
      .replace('#include <map_fragment>', `
        if(vInfo.y<-.002)discard;vec2 q=(vPat-win.xy)/win.z;vec3 cf=texture2D(mapF,q+.5).rgb,cb=texture2D(mapB,vec2(.5-q.x,q.y+.5)).rgb;
        float aa=fwidth(vInfo.x)+1e-5;diffuseColor.rgb*=mix(cb,cf,smoothstep(-aa,aa,vInfo.x));
        if(trimW>0.)diffuseColor.rgb=mix(trimC,diffuseColor.rgb,smoothstep(trimW-.012,trimW+.012,vInfo.y));
        if(stitch>0.){float e=fwidth(vInfo.y);float on=step(.4,fract((vPat.x+vPat.y*1.37)*7.));diffuseColor.rgb*=1.-.22*on*smoothstep(.014+e,.006,abs(vInfo.y-stitch));}
        diffuseColor.rgb*=vInfo.y>1e-4?.72+.28*smoothstep(0.,.05,vInfo.y):.92;
        ${f.sequin ? 'vec2 sq=vPat*14.;sq.x+=.5*mod(floor(sq.y),2.);vec2 id=floor(sq),c=fract(sq)-.5;float sp=h21(id);diffuseColor.rgb*=mix(.5,1.5,sp)*smoothstep(.52,.4,length(c))+.15;' : ''}
        if(!gl_FrontFacing)diffuseColor.rgb*=${mapF ? '.62' : '.92'};`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {float h=cloth();vec3 sx=dFdx(vViewPosition),sy=dFdy(vViewPosition);vec3 dp=vec3(dFdx(h),dFdy(h),0.); // outside any branch: derivatives need the neighbouring pixels
         if(!gl_FrontFacing)normal=-normal; // light comes through cloth, so its inside is lit like its outside, only dimmer
         else if(vInfo.y>.006){float fd=gl_FrontFacing?1.:-1.;
         vec3 R1=cross(sy,normal),R2=cross(normal,sx);float det=dot(sx,R1)*fd;vec3 g=sign(det)*(dp.x*R1+dp.y*R2);normal=normalize(abs(det)*normal-g*fd*-1.*-1.);
         ${f.sequin ? 'vec2 sq=vPat*14.;sq.x+=.5*mod(floor(sq.y),2.);vec2 id=floor(sq);normal=normalize(normal+.55*(vec3(h21(id),h21(id+7.),h21(id+13.))-.5));' : ''}}}`);
  };
  m.customProgramCacheKey = () => 'cloth' + mode + (f.sheen ? 's' : '') + !!mapF;
  return m;
}
/** Interleaved garment mesh → geometry */
export function geometry(mesh) {
  const n = mesh.v.length / STRIDE, g = new THREE.BufferGeometry(), b = new THREE.InterleavedBuffer(Float32Array.from(mesh.v), STRIDE);
  const a = (name, size, o) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(b, size, o));
  a('position', 3, 0); a('normal', 3, 3); a('aUv', 2, 6); a('aInfo', 2, 8); a('aRef', 3, 10); a('uv', 2, 6);
  g.setIndex(new THREE.BufferAttribute(n > 65535 ? Uint32Array.from(mesh.tri) : Uint16Array.from(mesh.tri), 1));
  return g;
}
export function windowOf(meshes) { // the square of pattern space a garment needs
  let x = .5, y0 = 9, y1 = -9;
  for (const m of meshes) for (let i = 0; i < m.v.length; i += STRIDE) { x = Math.max(x, Math.abs(m.v[i + 6])); y0 = Math.min(y0, m.v[i + 7]); y1 = Math.max(y1, m.v[i + 7]); }
  return { cx: 0, cy: (y0 + y1) / 2, size: Math.max(x * 2, y1 - y0) * 1.04, y: [y1, y0] };
}
const canvasTex = (d, cut, win, back, S) => { const c = document.createElement('canvas'); c.width = c.height = S; paintSide(c, d, cut, win, back); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export const HAIR_COLORS = { Black: '#17120f', 'Dark brown': '#35221a', Brown: '#5a3826', Chestnut: '#7a4426', Auburn: '#8a3a1e', Ginger: '#c0622a', 'Dark blonde': '#a8824f', Blonde: '#d9b676', Platinum: '#ece0c4', Grey: '#9a9a9c', White: '#f1eff0', Pink: '#ee83ac', Red: '#c61f2e', Purple: '#7c49b8', Blue: '#2f63c9', Teal: '#1e9c9b', Green: '#3f9a51' };
const disposeOf = o => o.traverse(c => { c.geometry?.dispose(); const m = c.material; if (m) { for (const u of m.userData.own || []) u.dispose(); m.dispose(); } });

const join = (A, a, b, k = 0) => { const o = new A(a.length + b.length); o.set(a); for (let i = 0; i < b.length; i++) o[a.length + i] = b[i] + k; return o; };
let skinAll; const wholeSkin = () => skinAll ||= { v: join(Uint16Array, arr('body.v'), arr('gap.v')), uv: join(Float32Array, arr('body.uv'), arr('gap.uv')), f: join(Uint32Array, arr('body.f'), arr('gap.f'), arr('body.v').length) };
const between = i => Math.abs(bodyAt.x[i]) < .6 && Math.abs(bodyAt.y[i] - LAND.crotch - .1) < .55; // where briefs are smoother than the skin under them
/** Facial hair: what each style is made of. */
export const BEARDS = { stubble: ['stubble'], pencil: ['pencil'], moustache: ['moustache'], handlebar: ['handlebar'], walrus: ['walrus'], goatee: ['goatee'], circle: ['circle'], sideburns: ['sideburns'], chinstrap: ['chinstrap'], short: ['short'], full: ['full'], long: ['short', 'longbeard'], viking: ['short', 'viking'] };
export class Doll {
  constructor({ texSize = 1024, mannequin = false } = {}) { this.group = new THREE.Group(); this.S = texSize; this.mannequin = mannequin; this.meshes = []; }
  clear() { disposeOf(this.group); this.group.clear(); }
  add(geo, mat, name, shadow = true) { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = shadow; m.receiveShadow = true; this.group.add(m); return m; }

  /** outfit: list of designs. opts: {pose, tuck, bare: true for no underwear either, 'underwear' for a plain set of it} */
  build(av, outfit, opts = {}) {
    this.clear(); this.parts = {};
    const items = outfit.map(d => ({ d, cut: resolve(d) })).filter(x => x.cut).sort((a, b) => this.layer(a, opts, outfit) - this.layer(b, opts, outfit));
    const heel = Math.max(0, ...items.map(x => x.cut.heel || 0));
    const body = this.body = buildBody(av, opts.pose, heel), fit = this.fit = new Fitting(body);
    const topOn = items.some(x => x.cut.slot !== 'outer' && (x.cut.top || x.cut.skirt?.top > 4));
    const under = { fabric: 'cotton', color: this.mannequin ? '#e9e4de' : '#f3efe9', ease: .012, gap: .006, loose: 1, thick: .02 };
    const tank = { ...under, top: { neck: { type: 'scoop', w: .95, deep: 1.25, back: .7 }, hem: 1.05, sleeve: null, hole: -.1 } };
    const brief = items.find(x => x.cut.legs?.brief);
    const short = Math.min(.47, ...items.filter(x => x.cut.legs?.end != null).map(x => x.cut.legs.end - .07)); // never longer than what is worn over them
    const shorts = { ...under, legs: { waist: LAND.pantTop, end: short } };
    const plain = { color: '#aaa4a8' }, band = { ...under, top: { neck: { type: 'strapless', top: LAND.chestTop }, hem: LAND.chestBottom, sleeve: null, hole: -.1 } };
    const set = opts.bare !== 'underwear' ? [] : [{ cut: { ...under, legs: { waist: LAND.pantTop, brief: 1.15 } }, d: plain, under: 1 }, ...(av.gender < .75 || av.figure?.breasts > .2 ? [{ cut: band, d: plain, under: 1 }] : [])];
    // worn underwear takes the place of the built-in shorts and vest; nothing is added at the chest that was not chosen
    const low = items.some(x => x.cut.slot === 'under'), up = items.some(x => x.cut.slot === 'undertop');
    const rest = low || up ? (low || brief ? [] : [{ cut: { ...under, legs: { waist: LAND.pantTop, brief: 1.15 } }, d: { color: under.color }, under: 1 }]) : null;
    const layers = rest ? [...rest, ...items] : opts.bare ? [...set, ...items] : [...(brief ? [] : [{ cut: shorts, d: { color: under.color }, under: 1 }]), ...(topOn ? [] : [{ cut: tank, d: { color: under.color }, under: 1 }]), ...items];
    // sheer skirts and trousers would show shorts nobody chose: those take the colour of the skin
    const airy = x => x.cut.slot !== 'socks' && (x.cut.legs || x.cut.skirt) && FABRICS[x.d.fabric || x.cut.fabric || 'cotton']?.alpha;
    if (!this.mannequin && !opts.bare && items.some(airy)) for (const l of layers) if (l.under && l.cut.legs) Object.assign(l, { cut: { ...l.cut, ease: .004, gap: .004, thick: .002 }, d: { color: av.skin }, lining: 1 });
    for (const l of layers) if (hasShell(l.cut)) l.cd = cutAll(l.cut);
    const solid = l => l.cd && !FABRICS[l.d.fabric || l.cut.fabric || 'cotton']?.alpha && !l.cut.net;
    layers.forEach((l, i) => { // trim away cloth that is fully hidden under another layer
      if (!l.cd) return; const over = layers.slice(i + 1).filter(solid);
      l.hide = new Uint8Array(T.n); for (const o of over) for (let k = 0; k < T.n; k++) if (o.cd[k] > .3) l.hide[k] = 1;
    });
    const out = [];
    for (const l of layers) {
      const c = l.cut, ms = [];
      if (l.cd) { const m = fit.shell(c, l.cd), cut = m.tri; this.cull(m, l); m.kind = 'main'; ms.push(m); l.mesh = m; if (l.under) { ms.length = 0; if (cut.length) ms.push(m); } }
      if (c.skirt) { const over = c.slot === 'bottom' ? layers.slice(layers.indexOf(l) + 1).filter(o => o.cut.top && !o.cut.skirt && o.cut.top.hem != null).map(o => o.cut.top.hem - .12).filter(y => y > c.skirt.hem + .3) : []; const m = fit.skirt(over.length ? { ...c.skirt, cover: Math.min(...over) } : c.skirt); m.kind = 'main'; ms.push(m); l.skirt = m; for (const k of c.skirt.more || []) { const q = fit.skirt({ ...c.skirt, more: null, ...k }); q.kind = k.kind || 'main'; ms.push(q); } }
      for (const x of c.extras || []) { const [k, o] = Array.isArray(x) ? x : [x, {}]; try { ms.push(...[EXTRAS[k](fit, { ...o, color: l.d.color, color2: l.d.color2 || '#fff' }, l, this)].flat().filter(Boolean)); } catch (e) { console.warn('extra', k, e); } }
      out.push([l, ms]);
    }
    this.out = out;
    for (const [l, ms] of out) this.dress(l, ms);
    if (!this.mannequin) this.skin(av, body, layers.filter(solid)); else this.dummy(body, layers.filter(solid));
    const head = items.find(x => x.cut.hat);
    if (!this.mannequin || opts.head) this.head(av, body, head?.cut.hat, items.some(x => x.cut.extras?.some(([k, o]) => k === 'beard' || k === 'mask' && o.part === 'face')));
    return this;
  }
  layer(x, { tuck }, outfit) { const c = x.cut, L = c.layer ?? 3; if (c.slot === 'top' && !c.over) { const skirt = outfit.some(d => CUTS[d.cut]?.slot === 'bottom' && CUTS[d.cut].skirt && !CUTS[d.cut].top); if (tuck || (tuck == null && skirt)) return 1.5; } return L; }
  cull(m, l) {
    if (!l.hide.some(x => x)) return;
    const at = T.at, key = new Map(); for (let i = 0; i < T.n; i++) if (l.hide[i]) key.set(at.u[i] + '|' + at.v[i] + '|' + at.side[i], 1);
    const n = m.v.length / STRIDE, h = new Uint8Array(n); for (let i = 0; i < n; i++) h[i] = key.has(m.v[i * STRIDE + 6] + '|' + m.v[i * STRIDE + 7] + '|' + m.v[i * STRIDE + 8]) ? 1 : 0;
    const t = []; for (let i = 0; i < m.tri.length; i += 3) if (!(h[m.tri[i]] && h[m.tri[i + 1]] && h[m.tri[i + 2]])) t.push(m.tri[i], m.tri[i + 1], m.tri[i + 2]); m.tri = t;
  }
  dress(l, ms) {
    if (!ms.length) return; const { d, cut } = l, main = ms.filter(m => m.kind === 'main' && m.tri.length);
    let mat;
    if (main.length) {
      const fab = d.fabric || cut.fabric || 'cotton';
      if (l.lining) mat = new THREE.MeshPhysicalMaterial({ color: d.color, roughness: .56, sheen: .12, sheenRoughness: .5, sheenColor: new THREE.Color(d.color).lerp(new THREE.Color('#ff9a7a'), .4) });
      else if (l.under) mat = clothMaterial({ fabric: 'cotton', color: d.color });
      else {
        const win = l.win = windowOf(main); win.neck = cut.top ? 5.62 - (cut.top.neck.deep ?? .55) : win.y[0];
        const a = canvasTex(d, cut, win, false, this.S), b = canvasTex(d, cut, win, true, this.S);
        mat = clothMaterial({ raw: d.raw, fabric: fab, color: d.color, mapF: a, mapB: b, win, trim: cut.trim ? (cut.trim === true ? d.color2 || blend(d.color, '#000000', .22) : cut.trim === 'self' ? blend(d.color, '#000000', .12) : cut.trim) : null, trimW: cut.trimW ?? .22, stitch: cut.trim || cut.noStitch ? 0 : .16 });
        mat.userData.own = [a, b]; l.tex = [a, b];
      }
      l.mat = mat; this.parts[d.id || 'x'] = l;
      for (const m of main) this.add(geometry(m), mat, l.under ? 'under' : 'cloth');
    }
    for (const m of ms) if (m.kind !== 'main' && m.tri.length) {
      const mm = m.mat ? this.solidMat(m.mat) : clothMaterial({ fabric: m.fabric || d.fabric || cut.fabric || 'cotton', color: m.color || (m.kind === 'accent' ? d.color2 || d.color : d.color) });
      this.add(geometry(m), mm, 'extra');
    }
  }
  solidMat({ map, ...p }) { if (map) { p.map = tex(map); p.color = new THREE.Color(p.color).multiplyScalar(1 / .36); } const m = new THREE.MeshStandardMaterial({ roughness: .5, side: THREE.DoubleSide, ...p }); return m; }
  /** Repaints one design without re-sewing it (used live in the editor). */
  repaint(design) { const l = this.parts[design.id || 'x']; if (!l?.tex) return false; l.d = design; l.tex.forEach((t, i) => { paintSide(t.image, design, resolve(design), l.win, !!i); t.needsUpdate = true; }); return true; }

  /** Skin well inside the cloth is left out. It carries on some way past every edge, as an armhole gapes when the arm moves. */
  hidden(layers, edge = .35) { const h = new Uint8Array(bodyAt.n), sink = h.sink = new Float32Array(bodyAt.n); for (const l of layers) { const d = cutBody(l.cut), thin = /straps|bra/.test(l.cut.top?.neck.type), m = l.cut.sleeveW || l.cut.legW || l.cut.top ? .45 : .14; for (let i = 0; i < h.length; i++) { sink[i] = Math.max(sink[i], l.cut.top && bodyAt.y[i] > 4.5 ? Math.min(.008 + (thin ? 0 : .052) * smooth(.9, 1.2, Math.abs(bodyAt.x[i])), d[i] + .02) : Math.min(.035, (d[i] + .06) * .4) + (l.cut.top && bodyAt.aw[i] < .5 ? .14 * (l.cut.top.neck.tri ? smooth(.3, .5, d[i]) : smooth(.1, .25, d[i])) * smooth(.3, .55, Math.abs(bodyAt.x[i])) : 0)); if (d[i] > (l.cut.legs && /^under/.test(l.cut.slot) && between(i) || l.cut.legs?.brief && between(i) ? .06 : l.under || /^under/.test(l.cut.slot) ? edge : m)) h[i] = 1; } } return h; }
  /** The skin, less what is well covered. Under cloth it is drawn in a little, so that it can't poke through. */
  bodyGeo(body, layers) {
    const { v, uv, f } = wholeSkin(), h = this.hidden(layers), ix = []; const P = new Float32Array(v.length * 3), N = new Float32Array(v.length * 3);
    const bt = this.bt ||= Uint32Array.from(f, i => v[i]), n = normalsOf(body.Q, bt);
    for (let i = 0; i < v.length; i++) for (let c = 0; c < 3; c++) { N[i * 3 + c] = n[v[i] * 3 + c]; P[i * 3 + c] = body.Q[v[i] * 3 + c] - N[i * 3 + c] * h.sink[v[i]]; }
    for (let i = 0; i < f.length; i += 3) if (!(h[v[f[i]]] && h[v[f[i + 1]]] && h[v[f[i + 2]]])) ix.push(f[i], f[i + 1], f[i + 2]);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(ix); return g;
  }
  dummy(body, layers) { this.add(this.bodyGeo(body, layers), new THREE.MeshStandardMaterial({ color: '#d9d2ca', roughness: .9 }), 'body'); }
  skin(av, body, layers) {
    const c = new THREE.Color(av.skin), k = 1 / .402; c.multiplyScalar(k);
    const m = new THREE.MeshPhysicalMaterial({ map: tex(av.gender < .5 ? 'skinF' : 'skinM'), roughness: .56, sheen: .12, sheenRoughness: .5, sheenColor: new THREE.Color(av.skin).lerp(new THREE.Color('#ff9a7a'), .4) }); m.color = c;
    this.add(this.bodyGeo(body, layers), m, 'body');
  }
  proxy(name, body) {
    const P = fitProxy(name, body), v = arr(name + '.v'), uv = arr(name + '.uv'), f = arr(name + '.f'), g = new THREE.BufferGeometry(), p = new Float32Array(v.length * 3);
    const t = new Uint32Array(f.length); for (let i = 0; i < f.length; i++) t[i] = v[f[i]]; const n = normalsOf(P, t), N = new Float32Array(v.length * 3);
    for (let i = 0; i < v.length; i++) for (let c = 0; c < 3; c++) { p[i * 3 + c] = P[v[i] * 3 + c]; N[i * 3 + c] = n[v[i] * 3 + c]; }
    g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(f, 1)); return g;
  }
  head(av, body, hat, covered) {
    this.add(this.proxy('eyes', body), new THREE.MeshPhysicalMaterial({ map: tex('eye_' + (av.eyes || 'brown')), roughness: .25, clearcoat: 1, clearcoatRoughness: .04, transparent: true, alphaTest: .01 }), 'eyes', false);
    const two = (name, t, color, cut, clipPlane, rough = .55) => {
      const g = this.proxy(name, body), mk = o => new THREE.MeshStandardMaterial({ map: tex(t), color, roughness: rough, side: THREE.DoubleSide, clippingPlanes: clipPlane ? [clipPlane] : null, ...o });
      this.add(g, mk({ alphaTest: cut }), name); const s = this.add(g, mk({ transparent: true, depthWrite: false, alphaTest: .02 }), name, false); s.renderOrder = 2;
    };
    const later = (name, draw) => { // some styles are fetched when first worn
      if (hasPart(name)) return draw(); const on = this.body, p = loadPart(name).then(() => { if (this.body === on) draw(); }, () => 0);
      pending.add(p); p.then(() => { pending.delete(p); window.dispatchEvent(new Event('tex')); });
    };
    const hc = new THREE.Color(av.hairColor || '#35221a').multiplyScalar(1 / .305), bc = new THREE.Color(av.browColor || av.hairColor || '#35221a').multiplyScalar(.75 / .305);
    two('lash', 'lash', '#0b0808', .6);
    if (av.brows) two('brow.' + av.brows, av.brows, bc, .4);
    const bh = new THREE.Color(av.beardColor || av.hairColor || '#35221a');
    for (const b of covered ? [] : BEARDS[av.beard] || []) if (GROWN[b]) fuzz(this, body, b, bh); else later('hair.' + b, () => two('hair.' + b, b, bh.clone().multiplyScalar(1 / .305), .4, null, .7));
    let plane = null;
    if (hat && hat.clip !== false) { const q = EXTRAS.headFrame(this.fit), n = new THREE.Vector3(...q.up).negate(); const o = new THREE.Vector3(...q.at([0, hat.hairLine ?? .0, 0])); plane = new THREE.Plane().setFromNormalAndCoplanarPoint(n, o); }
    if (/^(afro01|curls)$/.test(av.hair) && !hat?.hideHair) this.curls(body, hc, av.hair === 'curls' ? .26 : hat && hat.clip !== false ? .45 : .95, plane);
    else if (GROWN[av.hair]) { if (!hat?.hideHair) fuzz(this, body, av.hair, new THREE.Color(av.hairColor || '#35221a'), plane); }
    else if (av.hair && !hat?.hideHair) { const id = av.hair; later('hair.' + id, () => two('hair.' + id, id, hc, .45, plane, .62)); } // the choice may change while a style is being fetched
    if (av.hair && hat?.hideHair) return;
    if (plane && /short|afro/.test(av.hair || '')) return;
  }
}

/** Coily hair: the scalp is drawn many times, a little further out each time, and noise cuts every layer into coils. */
Doll.prototype.curls = function (body, color, len, plane) {
  const g = this.proxy('hair.afro01', body), n = len > .3 ? 22 : 12, r = g.boundingSphere || (g.computeBoundingSphere(), g.boundingSphere);
  for (let k = 0; k <= n; k++) {
    const t = k / n, m = new THREE.MeshStandardMaterial({ color: color.clone().multiplyScalar(.24 * (.55 + .75 * t)), roughness: .95, side: THREE.DoubleSide, clippingPlanes: plane ? [plane] : null });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, { layer: { value: t }, reach: { value: len }, mid: { value: r.center } });
      s.vertexShader = 'uniform float layer,reach;uniform vec3 mid;varying vec3 vB;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vB=position;vec3 away=normalize(position-mid+vec3(0.,.25,0.));vec3 dir=normalize(mix(normal,away,.7));
        float up=smoothstep(-.75,.35,position.y-mid.y);float face=smoothstep(.25,.75,(position.z-mid.z)/1.1)*smoothstep(.9,.2,position.y-mid.y);
        transformed+=dir*layer*reach*mix(.45,1.,up)*(1.-.6*face)+.03*sin(vec3(1.,1.7,1.3)*layer*26.+position.yzx*19.)*layer;`);
      s.fragmentShader = `uniform float layer;varying vec3 vB;
        float h3(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
        float nz(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
        ` + s.fragmentShader.replace('#include <map_fragment>', `float c=nz(vB*17.)*.65+nz(vB*34.+5.)*.35;if(layer>.01&&c<.2+.42*layer*layer+.08*layer)discard;diffuseColor.rgb*=.6+.8*c;`);
    };
    m.customProgramCacheKey = () => 'curls'; const q = this.add(g, m, 'hair.curls', k === n || k === n >> 1);
  }
};
// ---------------------------------------------------------------- light
export function lightRoom(renderer, scene, lite = false) {
  const room = new THREE.Scene(), box = (c, i, p, s) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i) })); m.position.set(...p); room.add(m); };
  const shell = new THREE.Mesh(new THREE.BoxGeometry(20, 20, 20), new THREE.MeshBasicMaterial({ color: '#8d8a92', side: THREE.BackSide })); room.add(shell);
  box('#fff4e2', 9, [0, 9.4, 2], [9, .3, 6]); box('#ffffff', 7, [-9.4, 2, 5], [.3, 8, 5]); box('#e6ecff', 4.5, [9.4, 2, 3], [.3, 9, 4]); box('#ffffff', 3, [0, 3, -9.4], [5, 8, .3]); box('#6c6470', .7, [0, -9.6, 0], [18, .3, 18]);
  const relight = () => { const p = new THREE.PMREMGenerator(renderer); scene.environment = p.fromScene(room, .03).texture; p.dispose(); }; relight(); scene.environmentIntensity = .55; // again after the graphics chip was reset
  const key = new THREE.DirectionalLight("#fff1df", 1.55); key.position.set(-7, 24, 16); key.target.position.set(0, 9, 0); key.castShadow = true;
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 12, bottom: -12, near: 4, far: 50 }); key.shadow.mapSize.setScalar(lite ? 1024 : 2048); key.shadow.bias = -.0004; key.shadow.normalBias = .035; key.shadow.radius = 5;
  const rim = new THREE.DirectionalLight('#dfe8ff', .9); rim.position.set(9, 14, -12);
  scene.add(key, key.target, rim); return { key, relight };
}
export function makeRenderer(canvas, { shadows = true, alpha = true, lite = false } = {}) {
  const r = new THREE.WebGLRenderer({ canvas, antialias: !lite, powerPreference: lite ? 'low-power' : 'default', alpha, preserveDrawingBuffer: !canvas }); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.15 // keeps clothes the colour they were painted
 ; r.shadowMap.enabled = shadows; r.shadowMap.type = THREE.PCFShadowMap; r.localClippingEnabled = true; return r;
}
export { THREE };
