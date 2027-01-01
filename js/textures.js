// Paints garments: fabric colour, patterns, seams and pockets, stickers and freehand drawing.
// Everything is placed in the flat pattern space (decimetres), one canvas for the front and one for the back.
import { drawSticker, STICKERS } from './stickers.js';
const TAU = Math.PI * 2;
export const rng = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export const hex = c => { const n = parseInt(c.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
export const toHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
export const blend = (a, b, t) => { const x = hex(a), y = hex(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
export const lum = c => { const [r, g, b] = hex(c); return (r * .3 + g * .59 + b * .11) / 255; };
export const shade = (c, t) => t < 0 ? blend(c, '#000000', -t) : blend(c, '#ffffff', t);

// tile(size in dm, painter(ctx, n)) → repeating pattern
const tile = (w, h, f) => ({ w, h, f });
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const blob = (g, r, x, y, s, c) => { g.fillStyle = c; g.beginPath(); const n = 7, p = Array.from({ length: n }, (_, i) => { const a = i / n * TAU, q = s * (.65 + r() * .6); return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }); for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? g.quadraticCurveTo(a[0], a[1], m[0], m[1]) : g.moveTo(m[0], m[1]); } g.quadraticCurveTo(p[0][0], p[0][1], (p[0][0] + p[1][0]) / 2, (p[0][1] + p[1][1]) / 2); g.fill(); };
const wrap = (w, h, x, y, s, f) => { for (const a of [-w, 0, w]) for (const b of [-h, 0, h]) if (x + a > -s && x + a < w + s && y + b > -s && y + b < h + s) f(x + a, y + b); };
const P = {
  stripes: ['Stripes', c => tile(.6, .6, g => rect(g, c, 0, 0, .6, .3))],
  breton: ['Breton', c => tile(1, .5, g => rect(g, c, 0, 0, 1, .14))],
  vertical: ['Vertical stripes', c => tile(.6, .6, g => rect(g, c, 0, 0, .3, .6))],
  pinstripe: ['Pinstripe', c => tile(.32, 1, g => rect(g, c, 0, 0, .03, 1))],
  diagonal: ['Diagonal', c => tile(.6, .6, g => { g.fillStyle = c; g.beginPath(); g.moveTo(0, 0); g.lineTo(.3, 0); g.lineTo(0, .3); g.moveTo(.6, 0); g.lineTo(.6, .3); g.lineTo(.3, .6); g.lineTo(0, .6); g.fill(); })],
  multistripe: ['Rainbow stripes', () => tile(1, 2.1, g => ['#e8394d', '#ff9f31', '#ffe04a', '#45b562', '#3d7fe0', '#8d55c9', '#f48fb1'].forEach((k, i) => rect(g, k, 0, i * .3, 1, .3)))],
  gingham: ['Gingham', c => tile(.4, .4, g => { g.globalAlpha = .5; rect(g, c, 0, 0, .2, .4); rect(g, c, 0, 0, .4, .2); })],
  plaid: ['Plaid', c => tile(1.5, 1.5, g => { g.globalAlpha = .45; rect(g, c, 0, 0, .6, 1.5); rect(g, c, 0, 0, 1.5, .6); g.globalAlpha = .8; rect(g, '#1b1420', .27, 0, .05, 1.5); rect(g, '#1b1420', 0, .27, 1.5, .05); rect(g, '#f4e9c8', 1.02, 0, .035, 1.5); rect(g, '#f4e9c8', 0, 1.02, 1.5, .035); })],
  tartan: ['Tartan', c => tile(1.8, 1.8, g => { for (const [o, w, k, a] of [[0, .7, c, .5], [.9, .18, '#16305a', .6], [1.25, .18, '#16305a', .6], [.34, .05, '#ffe28a', .8], [1.12, .04, '#fff', .7]]) { g.globalAlpha = a; rect(g, k, o, 0, w, 1.8); rect(g, k, 0, o, 1.8, w); } })],
  checker: ['Checkers', c => tile(.7, .7, g => { rect(g, c, 0, 0, .35, .35); rect(g, c, .35, .35, .35, .35); })],
  houndstooth: ['Houndstooth', c => tile(.48, .48, g => { const s = .12; g.fillStyle = c; rect(g, c, 0, 0, 2 * s, 2 * s); g.beginPath(); g.moveTo(2 * s, 0); g.lineTo(3 * s, 0); g.lineTo(2 * s, s); g.moveTo(2 * s, 2 * s); g.lineTo(2 * s, s); g.lineTo(4 * s, -s); g.lineTo(4 * s, 0); g.moveTo(0, 2 * s); g.lineTo(s, 2 * s); g.lineTo(0, 3 * s); g.moveTo(s, 2 * s); g.lineTo(2 * s, 2 * s); g.lineTo(0, 4 * s); g.lineTo(-s, 4 * s); g.moveTo(4 * s, s); g.lineTo(4 * s, 2 * s); g.lineTo(2 * s, 4 * s); g.lineTo(s, 4 * s); g.fill(); })],
  argyle: ['Argyle', c => tile(1, 1.6, g => { g.fillStyle = c; g.beginPath(); g.moveTo(.5, 0); g.lineTo(1, .8); g.lineTo(.5, 1.6); g.lineTo(0, .8); g.fill(); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = .025; g.setLineDash([.08, .05]); g.beginPath(); g.moveTo(0, 0); g.lineTo(1, 1.6); g.moveTo(1, 0); g.lineTo(0, 1.6); g.stroke(); })],
  polka: ['Polka dots', c => tile(.7, .7, g => { g.fillStyle = c; for (const [x, y] of [[.175, .175], [.525, .525]]) { g.beginPath(); g.arc(x, y, .11, 0, TAU); g.fill(); } })],
  bigdots: ['Big dots', c => tile(1.5, 1.5, g => { g.fillStyle = c; for (const [x, y] of [[.375, .375], [1.125, 1.125]]) { g.beginPath(); g.arc(x, y, .3, 0, TAU); g.fill(); } })],
  pindots: ['Pin dots', c => tile(.28, .28, g => { g.fillStyle = c; for (const [x, y] of [[.07, .07], [.21, .21]]) { g.beginPath(); g.arc(x, y, .024, 0, TAU); g.fill(); } })],
  chevron: ['Chevron', c => tile(.8, .5, g => { g.strokeStyle = c; g.lineWidth = .2; for (const y of [-.5, 0, .5]) { g.beginPath(); g.moveTo(-.1, y + .35); g.lineTo(.4, y - .05); g.lineTo(.9, y + .35); g.stroke(); } })],
  waves: ['Waves', c => tile(.8, .5, g => { g.strokeStyle = c; g.lineWidth = .1; g.beginPath(); for (let x = -.1; x <= .9; x += .02) g.lineTo(x, .25 + Math.sin(x / .8 * TAU) * .1); g.stroke(); })],
  scales: ['Scales', c => tile(.6, .6, g => { for (const [x, y] of [[0, -.3], [.6, -.3], [.3, 0], [0, .3], [.6, .3]]) { const q = g.createRadialGradient(x, y, .05, x, y, .32); q.addColorStop(0, shade(c, .35)); q.addColorStop(.8, c); q.addColorStop(1, shade(c, -.35)); g.fillStyle = q; g.beginPath(); g.arc(x, y, .3, 0, Math.PI); g.fill(); } })],
  hex: ['Honeycomb', c => tile(.52, .9, g => { g.strokeStyle = c; g.lineWidth = .05; const h = (x, y) => { g.beginPath(); for (let i = 0; i < 7; i++) g.lineTo(x + Math.sin(i * TAU / 6) * .3, y + Math.cos(i * TAU / 6) * .3); g.stroke(); }; h(0, 0); h(.52, 0); h(.26, .45); h(0, .9); h(.52, .9); })],
  geo: ['Triangles', c => tile(1.2, 1.04, g => { const q = [c, shade(c, .4), shade(c, -.3)]; for (let y = 0; y < 2; y++) for (let x = -1; x < 3; x++) { const a = x * .6 + (y % 2) * .3; g.fillStyle = q[(x + y + 3) % 3]; g.beginPath(); g.moveTo(a, y * .52 + .52); g.lineTo(a + .3, y * .52); g.lineTo(a + .6, y * .52 + .52); g.fill(); } })],
  leopard: ['Leopard', c => tile(2, 2, g => { const r = rng(4); for (let i = 0; i < 46; i++) { const x = (i % 7 + r() * .7) * .29, y = (Math.floor(i / 7) + r() * .7) * .3, s = .07 + r() * .05; wrap(2, 2, x, y, .2, (X, Y) => { const q = rng(i + 9); blob(g, q, X, Y, s * 1.5, c); blob(g, q, X + .01, Y, s * .75, 'rgba(190,120,50,.85)'); }); } })],
  zebra: ['Zebra', c => tile(2, 1.6, g => { const r = rng(7); g.fillStyle = c; for (let i = 0; i < 8; i++) { const y = i * .2, w = .05 + r() * .03; for (const o of [-1.6, 0, 1.6]) { g.beginPath(); for (let x = 0; x <= 2.01; x += .05) g.lineTo(x, y + o + Math.sin(x / 2 * TAU + i * 1.3) * .09 - w * (.6 + .4 * Math.sin(x / 2 * TAU * 2 + i))); for (let x = 2; x >= -.01; x -= .05) g.lineTo(x, y + o + Math.sin(x / 2 * TAU + i * 1.3) * .09 + w * (.6 + .4 * Math.sin(x / 2 * TAU + i * 2))); g.fill(); } } })],
  cow: ['Cow', c => tile(3, 3, g => { const r = rng(21); for (let i = 0; i < 13; i++) { const x = r() * 3, y = r() * 3, s = .18 + r() * .3; wrap(3, 3, x, y, .7, (X, Y) => blob(g, rng(i * 7 + 1), X, Y, s, c)); } })],
  camo: ['Camo', c => tile(3, 3, g => { [shade(c, -.35), shade(c, .25), shade(c, -.62)].forEach((k, j) => { const r = rng(j * 31 + 5); for (let i = 0; i < 12; i++) { const x = r() * 3, y = r() * 3, s = .2 + r() * .32; wrap(3, 3, x, y, .8, (X, Y) => { blob(g, rng(i + j * 50), X, Y, s, k); blob(g, rng(i + j * 50 + 9), X + s * .9, Y + s * .25, s * .7, k); }); } }); })],
  terrazzo: ['Terrazzo', c => tile(2.4, 2.4, g => { const r = rng(3), k = [c, '#f2b84b', '#5aa9a0', '#ef8a7a', '#47506e']; for (let i = 0; i < 54; i++) { const x = r() * 2.4, y = r() * 2.4, s = .04 + r() * .09; wrap(2.4, 2.4, x, y, .2, (X, Y) => blob(g, rng(i), X, Y, s, k[i % 5])); } })],
  confetti: ['Confetti', c => tile(2, 2, g => { const r = rng(12), k = [c, '#ffce3a', '#3d9be0', '#45b562', '#f48fb1']; for (let i = 0; i < 50; i++) { const x = r() * 2, y = r() * 2, a = r() * TAU; wrap(2, 2, x, y, .1, (X, Y) => { g.save(); g.translate(X, Y); g.rotate(a); rect(g, k[i % 5], -.06, -.02, .12, .04); g.restore(); }); } })],
  splatter: ['Paint splatter', c => tile(4, 4, g => { const r = rng(8), k = [c, '#ffce3a', '#3d9be0', '#45b562', '#e8394d', '#f7f4ee']; for (let i = 0; i < 130; i++) { const x = r() * 4, y = r() * 4, s = Math.pow(r(), 4) * .28 + .015; wrap(4, 4, x, y, .5, (X, Y) => blob(g, rng(i), X, Y, s, k[i % 6])); } })],
  speckle: ['Speckles', c => tile(1.5, 1.5, g => { const r = rng(5); g.fillStyle = c; for (let i = 0; i < 130; i++) { g.globalAlpha = .3 + r() * .7; g.beginPath(); g.arc(r() * 1.5, r() * 1.5, .008 + r() * .018, 0, TAU); g.fill(); } })],
  nordic: ['Nordic knit', c => tile(1.2, 2.4, g => { const M = ['..x.x.x.x...', '.x.x.x.x.x..', 'x.x.xxx.x.x.', '.x.xx.xx.x..', 'x.xx.x.xx.x.', '.x.xx.xx.x..', 'x.x.xxx.x.x.', '.x.x.x.x.x..', '..x.x.x.x...', '............', 'xxxxxxxxxxxx', '............', 'x...x...x...', 'xx.xxx.xxx.x', 'x...x...x...', '............', 'xxxxxxxxxxxx', '............']; M.forEach((r, j) => [...r].forEach((q, i) => q === 'x' && rect(g, c, i * .1, j * .1 + .15, .095, .095))); })],
  bricks: ['Patchwork', c => tile(2.4, 2.4, g => { const k = [c, shade(c, .45), '#f2b84b', '#5a8fc0', '#ef8a7a', '#7aa66b', '#efe6d4']; for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) { rect(g, k[(i * 3 + j * 5) % 7], i * .8, j * .8, .8, .8); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = .025; g.setLineDash([.06, .04]); g.strokeRect(i * .8 + .06, j * .8 + .06, .68, .68); } })],
  floral: ['Small flowers', c => tile(1.6, 1.6, g => { const r = rng(2); for (let i = 0; i < 9; i++) { const x = (i % 3 + .2 + r() * .5) * .533, y = (Math.floor(i / 3) + .2 + r() * .5) * .533, a = r() * 6; wrap(1.6, 1.6, x, y, .3, (X, Y) => { for (const q of [0, 2.3]) { g.save(); g.translate(X, Y); g.rotate(a + q); g.translate(.2, 0); g.scale(.1, .05); drawSticker(g, 'leaf', '#5d9160'); g.restore(); } g.save(); g.translate(X, Y); g.rotate(a); g.scale(.15, .15); drawSticker(g, 'flower', i % 3 ? c : shade(c, .5)); g.restore(); }); } })],
  blooms: ['Big blooms', c => tile(3, 3, g => { const r = rng(6); for (let i = 0; i < 9; i++) { const x = (i % 3 + .2 + r() * .6), y = (Math.floor(i / 3) + .2 + r() * .6), a = r() * 6, s = .3 + r() * .14; wrap(3, 3, x, y, .9, (X, Y) => { for (const q of [.4, 2.5, 4.4]) { g.save(); g.translate(X, Y); g.rotate(a + q); g.translate(s * 1.15, 0); g.rotate(1); g.scale(s * .55, s * .55); drawSticker(g, 'leaf', i % 2 ? '#3f7f55' : '#6aa06d'); g.restore(); } g.save(); g.translate(X, Y); g.rotate(a); g.scale(s, s); drawSticker(g, ['rose', 'flower', 'daisy'][i % 3], i % 3 === 2 ? '#fff6ec' : i % 2 ? c : shade(c, .35)); g.restore(); }); } })],
  tropical: ['Tropical', c => tile(3.2, 3.2, g => { const r = rng(14); for (let i = 0; i < 16; i++) { const x = (i % 4 + r() * .7) * .8, y = (Math.floor(i / 4) + r() * .7) * .8, a = r() * TAU, s = .42 + r() * .2, k = i % 5 === 0 ? 'flower' : 'leaf'; wrap(3.2, 3.2, x, y, .9, (X, Y) => { g.save(); g.translate(X, Y); g.rotate(a); g.scale(s * (k === 'leaf' ? .7 : .55), s * (k === 'leaf' ? 1 : .55)); drawSticker(g, k, k === 'flower' ? '#f2647c' : i % 2 ? c : shade(c, -.3)); g.restore(); }); } })],
  galaxy: ['Galaxy', c => tile(5, 5, g => { rect(g, '#15102e', 0, 0, 5, 5); const r = rng(17); for (let i = 0; i < 16; i++) { const x = r() * 5, y = r() * 5, s = .6 + r() * 1, k = [c, '#3f5bd8', '#c23f9c', '#2aa6b8'][i % 4]; wrap(5, 5, x, y, 1.8, (X, Y) => { const q = g.createRadialGradient(X, Y, 0, X, Y, s); q.addColorStop(0, k + '88'); q.addColorStop(1, k + '00'); g.fillStyle = q; g.fillRect(X - s, Y - s, s * 2, s * 2); }); } for (let i = 0; i < 260; i++) { g.globalAlpha = .4 + r() * .6; g.fillStyle = '#fff'; g.beginPath(); g.arc(r() * 5, r() * 5, .006 + Math.pow(r(), 6) * .05, 0, TAU); g.fill(); } })],
  lace: ['Lace', c => tile(.7, .7, g => { g.strokeStyle = c; g.lineWidth = .025; for (const [x, y] of [[.35, .35], [0, 0], [.7, 0], [0, .7], [.7, .7]]) { for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; g.beginPath(); g.ellipse(x + Math.cos(a) * .13, y + Math.sin(a) * .13, .12, .06, a, 0, TAU); g.stroke(); } } })],
  // these fill the garment rather than repeat
  ombre: ['Ombré', null], tiedye: ['Tie-dye', null], split: ['Half and half', null], sunset: ['Sunset', null], block: ['Colour block', null], spots: ['Chest band', null],
};
for (const [k, n] of Object.entries({ star: 'Stars', heart: 'Hearts', moon: 'Moons', cloud: 'Clouds', bolt: 'Lightning', daisy: 'Daisies', cherry: 'Cherries', strawberry: 'Strawberries', lemon: 'Lemons', butterfly: 'Butterflies', snowflake: 'Snowflakes', pumpkin: 'Pumpkins', bat: 'Bats', paw: 'Paw prints', mushroom: 'Mushrooms', bow: 'Bows', smiley: 'Smileys', watermelon: 'Watermelon', fish: 'Fish', avocado: 'Avocados' }))
  P['s:' + k] = [n, (c, tint) => tile(1.5, 1.5, g => { for (const [x, y, a] of [[.375, .375, -.25], [1.125, 1.125, .25]]) { g.save(); g.translate(x, y); g.rotate(a); g.scale(.26, .26); drawSticker(g, k, tint ? c : undefined); g.restore(); } })];
export const PATTERNS = Object.fromEntries(Object.entries(P).map(([k, [name, make]]) => [k, { name, make }]));

function paintPattern(g, win, S, p, color, back, sharp) {
  const def = PATTERNS[p.type]; if (!def) return; const c2 = p.color || '#ffffff', k = p.scale || 1, px = S / win.size;
  const full = f => { g.save(); f(); g.restore(); }, x0 = win.cx - win.size / 2, y1 = win.cy + win.size / 2, Y = v => (y1 - v) * px, [top, bot] = win.y;
  if (def.make) {
    const t = def.make(c2, p.tint !== false), R = Math.min(px * k * (sharp ? 2 : 1), 1500 / Math.max(t.w, t.h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(t.w * R)); c.height = Math.max(1, Math.round(t.h * R));
    const q = c.getContext('2d'); q.scale(c.width / t.w, c.height / t.h); t.f(q);
    const pt = g.createPattern(c, 'repeat'), s = px * k * t.w / c.width; pt.setTransform(new DOMMatrix([s, 0, 0, s, S / 2, Y(top)])); g.fillStyle = pt; g.fillRect(0, 0, S, S);
  } else full(() => {
    const H = Y(bot) - Y(top);
    if (p.type === 'ombre') { const q = g.createLinearGradient(0, Y(top) + H * .15, 0, Y(bot)); q.addColorStop(0, c2 + '00'); q.addColorStop(1, c2); g.fillStyle = q; g.fillRect(0, 0, S, S); }
    if (p.type === 'sunset') { const q = g.createLinearGradient(0, Y(top), 0, Y(bot)); ['#3b2a6b', '#a63d7a', '#ee6352', '#f9a03f', '#fbe28a'].forEach((h, i) => q.addColorStop(i / 4, h)); g.fillStyle = q; g.fillRect(0, 0, S, S); }
    if (p.type === 'split') { g.fillStyle = c2; back ? g.fillRect(0, 0, S / 2, S) : g.fillRect(S / 2, 0, S / 2, S); }
    if (p.type === 'block') { g.fillStyle = c2; g.fillRect(0, Y(top) + H * .52, S, S); g.fillStyle = blend(c2, '#ffffff', .75); g.fillRect(0, Y(top) + H * .46, S, H * .07); }
    if (p.type === 'spots') { g.fillStyle = c2; g.fillRect(0, Y(top) + H * .38, S, H * .2); }
    if (p.type === 'tiedye') { const cx = S / 2, cy = Y(top) + H * .42, K = [c2, color, shade(c2, .5), blend(color, c2, .5)], im = g.getImageData(0, 0, S, S), C = K.map(hex), d = im.data; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = (x - cx) / px, dy = (y - cy) / px, r = Math.hypot(dx, dy), a = Math.atan2(dy, dx), w = ((a / TAU * 4 + r * .9 / k + Math.sin(a * 11 + r * 5) * .11 + Math.sin(a * 23) * .05) % 4 + 4) % 4, i = w | 0, f = Math.pow(w - i, 2), o = (y * S + x) * 4; for (let q = 0; q < 3; q++) d[o + q] = C[i][q] + (C[(i + 1) % 4][q] - C[i][q]) * f; } g.putImageData(im, 0, 0); }
  });
}

// ---------------------------------------------------------------- tailoring drawn on the cloth
// g is scaled to dm with y up; s = 1 front, -1 back
const seam = (g, pts, o) => { const l = () => { g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }; g.lineCap = 'butt'; g.setLineDash([]); g.strokeStyle = o.dark; g.lineWidth = .03; l(); if (o.stitch) { g.save(); g.translate(.045, 0); g.strokeStyle = o.stitch; g.lineWidth = .022; g.setLineDash([.07, .045]); l(); g.restore(); } };
const mirror = (pts, f) => { f(pts); f(pts.map(([x, y]) => [-x, y])); };
const btn = (g, x, y, r, c) => { g.fillStyle = 'rgba(0,0,0,.3)'; g.beginPath(); g.arc(x + .012, y - .02, r * 1.08, 0, TAU); g.fill(); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.strokeStyle = 'rgba(255,255,255,.4)'; g.lineWidth = r * .18; g.beginPath(); g.arc(x, y, r * .78, .6, 3); g.stroke(); g.fillStyle = 'rgba(0,0,0,.45)'; for (const [a, b] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) { g.beginPath(); g.arc(x + a * r * .26, y + b * r * .26, r * .12, 0, TAU); g.fill(); } };
const box = (g, x, y, w, h, o, fill) => { g.fillStyle = fill || 'rgba(0,0,0,.05)'; g.fillRect(x, y - h, w, h); seam(g, [[x, y], [x, y - h * .85], [x + w / 2, y - h], [x + w, y - h * .85], [x + w, y], [x, y]], o); };
const poly = (g, pts, f) => { g.fillStyle = f; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.fill(); };
export const DETAILS = {
  placket: (g, o) => { if (o.back) return; seam(g, [[-.14, o.top], [-.14, o.bot]], o); seam(g, [[.14, o.top], [.14, o.bot]], o); },
  buttons: (g, o) => { if (o.back) return; for (let y = o.neck - .12; y > o.bot + .25; y -= .78) btn(g, 0, y, .065, o.accent); },
  dbuttons: (g, o) => { if (o.back) return; for (let y = 3.6; y > .6; y -= .9) { btn(g, -.42, y, .1, o.accent); btn(g, .42, y, .1, o.accent); } },
  henley: (g, o) => { if (o.back) return; seam(g, [[-.12, o.neck], [-.12, o.neck - .9], [.12, o.neck - .9], [.12, o.neck]], o); for (let i = 0; i < 3; i++) btn(g, 0, o.neck - .15 - i * .28, .05, o.accent); },
  zip: (g, o) => { if (o.back) return; g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(-.09, o.bot, .18, o.top - o.bot); g.fillStyle = '#c9ccd4'; for (let y = o.bot; y < o.neck + .3; y += .06) { g.fillRect(-.05, y, .05, .03); g.fillRect(0, y + .03, .05, .03); } g.fillRect(-.05, o.neck - .1, .1, .22); },
  chest: (g, o) => { if (!o.back) box(g, .55, 4.05, .78, .9, o); },
  chest2: (g, o) => { if (o.back) return; for (const x of [.5, -1.3]) { box(g, x, 4.0, .8, .85, o); poly(g, [[x - .03, 4.03], [x + .83, 4.03], [x + .83, 3.8], [x + .4, 3.68], [x - .03, 3.8]], 'rgba(0,0,0,.10)'); btn(g, x + .4, 3.78, .045, o.accent); } },
  hip: (g, o) => { if (!o.back) mirror([[.55, .95], [1.35, .95], [1.35, .75], [.55, .75], [.55, .95]], p => { poly(g, p, 'rgba(0,0,0,.09)'); seam(g, p, o); }); },
  kangaroo: (g, o) => { if (o.back) return; const p = [[-.75, 1.85], [.75, 1.85], [1.15, 1.05], [1.15, .55], [-1.15, .55], [-1.15, 1.05], [-.75, 1.85]]; poly(g, p, 'rgba(0,0,0,.045)'); seam(g, p, o); },
  strings: (g, o) => { if (o.back) return; for (const s of [-1, 1]) { g.strokeStyle = o.accent; g.lineWidth = .065; g.setLineDash([]); g.beginPath(); g.moveTo(s * .3, o.neck + .05); g.quadraticCurveTo(s * .42, 4.4, s * .3, 3.9); g.stroke(); g.fillStyle = '#d8d8de'; g.fillRect(s * .3 - .04, 3.75, .08, .2); } },
  raglan: (g, o) => { mirror([[.7, 5.7], [1.15, 4.9], [1.55, 4.1]], p => seam(g, p, o)); },
  sleeves: (g, o) => { for (const s of [-1, 1]) poly(g, [[s * .72, 5.9], [s * 1.5, 4.0], [s * 2.2, 2.2], [s * 6, -1], [s * 7, 4], [s * 2, 6]], o.accent); },
  jeans: (g, o) => { if (o.back) { mirror([[.25, 1.0], [1.2, 1.0], [1.15, .05], [.72, -.2], [.3, .05], [.25, 1.0]], p => { poly(g, p, 'rgba(0,0,0,.06)'); seam(g, p, o); }); seam(g, [[-1.5, 1.35], [0, 1.05], [1.5, 1.35]], o); seam(g, [[0, 2], [0, -.3]], o); return; }
    g.strokeStyle = o.stitch || o.dark; for (const s of [-1, 1]) { for (const q of [0, .07]) { g.lineWidth = .022; g.setLineDash([.07, .045]); g.beginPath(); g.moveTo(s * (.62 - q), 1.75); g.quadraticCurveTo(s * (.68 - q), 1.05 - q, s * 1.7, .95 - q); g.stroke(); } g.setLineDash([]); btn(g, s * .66, 1.5, .035, '#c58a4a'); } seam(g, [[0, 2], [0, -.3]], o); g.setLineDash([.07, .045]); g.strokeStyle = o.stitch || o.dark; g.lineWidth = .022; g.beginPath(); g.moveTo(.3, 1.75); g.lineTo(.3, .9); g.quadraticCurveTo(.28, .5, 0, .35); g.stroke(); g.setLineDash([]); },
  waist: (g, o) => { const y = o.top - .36; seam(g, [[-3, y], [3, y]], o); for (const x of [-1, -.45, .45, 1]) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(x - .05, y - .03, .12, .42); g.fillStyle = o.color; g.fillRect(x - .04, y - .02, .1, .4); } if (!o.back) btn(g, .06, y + .18, .08, o.metal || '#c58a4a'); },
  fade: (g, o) => { for (const s of [-1, 1]) for (const [y, r] of [[-1.7, 1.5], [-5, 1]]) { const q = g.createRadialGradient(s * 1.3, y, 0, s * 1.3, y, r); q.addColorStop(0, 'rgba(255,255,255,.15)'); q.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = q; g.save(); g.translate(s * 1.3, y); g.scale(.5, 1.2); g.translate(-s * 1.3, -y); g.fillRect(s * 1.3 - 2, y - 2, 4, 4); g.restore(); } },
  ripped: (g, o) => { if (o.back) return; const r = rng(3); for (const [x, y, w] of [[1.35, -3.2, .5], [-1.3, -2.1, .42], [-1.45, -3.6, .46], [1.25, -1.5, .36]]) { g.fillStyle = 'rgba(225,232,240,.95)'; g.beginPath(); g.ellipse(x, y, w, .17, 0, 0, TAU); g.fill(); g.strokeStyle = 'rgba(80,100,130,.7)'; g.lineWidth = .014; for (let i = 0; i < 9; i++) { const yy = y - .15 + i * .035; g.beginPath(); g.moveTo(x - w, yy); g.quadraticCurveTo(x, yy + (r() - .5) * .12, x + w, yy); g.stroke(); } } },
  sidestripe: (g, o) => { for (const s of [-1, 1]) for (const q of o.top > 3 ? [] : [0, .17]) { g.strokeStyle = o.accent; g.lineWidth = .085; g.setLineDash([]); g.beginPath(); g.moveTo(s * (1.62 - q), 1.8); g.lineTo(s * (1.88 - q), 0); g.lineTo(s * (2.05 - q), -3.3); g.lineTo(s * (2.25 - q), -8); g.stroke(); } },
  cargo: (g, o) => { if (!o.back) for (const s of [-1, 1]) { const x = s * 1.5 - .38; box(g, x, -1.7, .76, 1, o); poly(g, [[x - .03, -1.67], [x + .79, -1.67], [x + .79, -1.95], [x - .03, -1.95]], 'rgba(0,0,0,.14)'); btn(g, x + .38, -1.87, .045, o.accent); } },
  crease: (g, o) => { for (const s of [-1, 1]) { g.strokeStyle = 'rgba(0,0,0,.16)'; g.lineWidth = .03; g.beginPath(); g.moveTo(s * .8, 1.4); g.lineTo(s * 1.3, -3.3); g.lineTo(s * 1.75, -8); g.stroke(); g.strokeStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.moveTo(s * .8 - .035, 1.4); g.lineTo(s * 1.3 - .035, -3.3); g.lineTo(s * 1.75 - .035, -8); g.stroke(); } },
  lapels: (g, o) => { if (o.back) return; mirror([[.12, 2.3], [1.0, 4.35], [.72, 4.5], [1.02, 4.8], [.8, 5.65], [.62, 5.6]], p => { g.save(); g.shadowColor = 'rgba(0,0,0,.45)'; g.shadowBlur = 9; poly(g, p, o.lapel || shade(o.color, lum(o.color) < .25 ? .1 : -.07)); g.restore(); g.strokeStyle = o.dark; g.lineWidth = .025; g.setLineDash([]); g.beginPath(); p.slice(0, 5).forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }); btn(g, 0, 2.05, .09, o.accent); btn(g, 0, 1.3, .09, o.accent); mirror([[.1, 2.3], [.05, 0], [.35, -.5]], p => seam(g, p, { dark: o.dark })); },
  bib: (g, o) => { if (o.back) return; box(g, -.5, 3.6, 1, .8, o); },
  corset: (g, o) => { for (const x of [.35, .8, 1.2]) mirror([[x * 1.25, 5], [x * .9, 2.1], [x * 1.2, .6]], p => seam(g, p, o)); if (!o.back) { g.strokeStyle = o.accent; g.lineWidth = .05; for (let y = 1.3; y < 4; y += .36) { g.beginPath(); g.moveTo(-.16, y); g.lineTo(.16, y + .3); g.moveTo(.16, y); g.lineTo(-.16, y + .3); g.stroke(); } } },
  cups: (g, o) => { if (o.back) return; g.globalAlpha = .45; for (const s of [-1, 1]) { const p = [], q = []; for (let a = 0; a <= 16; a++) { const t = Math.PI * (1 + a / 16); p.push([s * (.85 + Math.cos(t) * .72), 3.75 + Math.sin(t) * .85]); } for (let a = 0; a <= 8; a++) q.push([s * (.2 + a * .17), 3.62 + Math.sin(a / 8 * Math.PI) * .12]); seam(g, p, o); seam(g, q, o); } g.globalAlpha = 1; },
  boning: (g, o) => { g.globalAlpha = .5; for (const x of o.back ? [.5, 1.1] : [.3, .85, 1.4]) mirror([[x, 2.85], [x * .95, 1.95]], p => seam(g, p, o)); g.globalAlpha = 1; },
  ribs: (g, o) => { g.strokeStyle = 'rgba(0,0,0,.13)'; g.lineWidth = .04; for (let x = -7; x < 7; x += .13) { g.beginPath(); g.moveTo(x, -9); g.lineTo(x, 7); g.stroke(); } },
  cables: (g, o) => { for (const x of [-1.05, -.35, .35, 1.05]) for (const q of [0, Math.PI]) { g.lineWidth = .1; for (const [k, dx] of [['rgba(0,0,0,.16)', .03], [shade(o.color, .18), 0]]) { g.strokeStyle = k; g.beginPath(); for (let y = -1; y < 6; y += .04) g.lineTo(x + dx + Math.sin(y * 5 + q) * .12, y); g.stroke(); } } },
  puffs: (g, o) => { for (let y = -2; y < 7; y += .72) { const q = g.createLinearGradient(0, y, 0, y + .72); q.addColorStop(0, 'rgba(0,0,0,.34)'); q.addColorStop(.18, 'rgba(0,0,0,.05)'); q.addColorStop(.65, 'rgba(255,255,255,.2)'); q.addColorStop(1, 'rgba(0,0,0,.3)'); g.fillStyle = q; g.fillRect(-8, y, 16, .72); } },
  quilt: (g, o) => { g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = .03; for (let i = -16; i < 16; i += .6) { g.beginPath(); g.moveTo(i, -9); g.lineTo(i + 16, 7); g.moveTo(i, 7); g.lineTo(i + 16, -9); g.stroke(); } },
  sailor: (g, o) => { if (o.back) { poly(g, [[-1, 5.8], [1, 5.8], [1.15, 4.2], [-1.15, 4.2]], o.accent); g.strokeStyle = '#fff'; g.lineWidth = .05; g.strokeRect(-1.05, 4.3, 2.1, 2); return; } mirror([[.5, 5.9], [1.0, 5.8], [.9, 4.6], [0, 3.6], [0, 3.95]], p => { poly(g, p, o.accent); g.strokeStyle = '#fff'; g.lineWidth = .05; g.beginPath(); g.moveTo(Math.sign(p[1][0]) * .93, 5.8); g.lineTo(Math.sign(p[1][0]) * .82, 4.66); g.lineTo(0, 3.74); g.stroke(); }); },
  bones: (g, o) => { const c = '#f3f0e4'; g.strokeStyle = c; g.lineCap = 'round'; g.fillStyle = c; const L = (a, w) => { g.lineWidth = w; g.beginPath(); a.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }; for (let y = 1.5; y < 5.3; y += .32) { g.fillRect(-.13, y, .26, .2); } for (let i = 0; i < 6; i++) { const y = 4.75 - i * .38, w = [.75, .95, 1.02, 1, .85, .6][i]; for (const s of [-1, 1]) { g.lineWidth = .11; g.beginPath(); g.moveTo(s * .15, y); g.bezierCurveTo(s * w * .8, y + .22, s * w * 1.15, y - .1, s * w, y - .4); if (!o.back) g.quadraticCurveTo(s * w * .7, y - .5, s * .2, y - .25); g.stroke(); } } for (const s of [-1, 1]) { L([[s * .2, 5.3], [s * 1.5, 5.25]], .12); g.beginPath(); g.ellipse(s * .5, 1, .5, .36, s * .4, 0, TAU); g.fill(); L([[s * 1.05, .2], [s * 1.35, -3.1]], .2); L([[s * 1.4, -3.55], [s * 1.7, -7.2]], .15); L([[s * 1.85, 4.6], [s * 3.1, 3.0]], .15); L([[s * 3.25, 2.8], [s * 4.5, 1.25]], .11); for (const [x, y] of [[1.05, .2], [1.35, -3.15], [1.4, -3.5], [1.7, -7.2]]) { g.beginPath(); g.arc(s * x, y, .17, 0, TAU); g.fill(); } } },
  mummy: (g, o) => { const r = rng(9); for (let y = -9; y < 7; y += .26) { const t = (r() - .5) * .5; poly(g, [[-7, y + t], [7, y - t], [7, y + .24 - t], [-7, y + .24 + t]], shade(o.color, -r() * .1)); g.strokeStyle = 'rgba(90,70,40,.4)'; g.lineWidth = .025; g.beginPath(); g.moveTo(-7, y + t); g.lineTo(7, y - t); g.stroke(); } },
  belly: (g, o) => { if (o.back) return; g.fillStyle = o.accent; g.beginPath(); g.ellipse(0, 2.6, .98, 2, 0, 0, TAU); g.fill(); },
  space: (g, o) => { seam(g, [[-4, 2.2], [4, 2.2]], { dark: o.dark }); if (o.back) { box(g, -.9, 4.8, 1.8, 2.3, { dark: o.dark }, shade(o.color, -.08)); return; } box(g, -.6, 4.0, 1.2, .95, { dark: o.dark }, '#3b4252'); ['#e8394d', '#ffce3a', '#45b562'].forEach((c, i) => btn(g, -.35 + i * .35, 3.78, .09, c)); poly(g, [[-.4, 3.5], [.4, 3.5], [.4, 3.2], [-.4, 3.2]], '#9ad7f0'); g.fillStyle = o.accent; g.fillRect(-5, 2.1, 10, .1); },
  hero: (g, o) => { if (!o.back) { poly(g, [[-.8, 4.75], [.8, 4.75], [1, 4.25], [0, 3.05], [-1, 4.25]], o.accent); poly(g, [[-.66, 4.62], [.66, 4.62], [.82, 4.23], [0, 3.25], [-.82, 4.23]], '#ffd23f'); g.save(); g.translate(0, 4.08); g.scale(.42, -.42); drawSticker(g, o.emblem || 'star', o.accent); g.restore(); } poly(g, [[-3, LANDc], [3, LANDc], [3, 1.3], [-3, 1.3]].map(([x, y]) => [x, y]), o.accent); g.fillStyle = '#ffd23f'; g.fillRect(-3, 1.3, 6, .24); },
  armor: (g, o) => { const q = g.createLinearGradient(-2, 0, 2, 0); [0, .2, .5, .75, 1].forEach((t, i) => q.addColorStop(t, i % 2 ? 'rgba(255,255,255,.38)' : 'rgba(0,0,0,.24)')); g.fillStyle = q; g.fillRect(-8, -9, 16, 16); for (const y of [2.6, 2.1, 1.6, 1.1, .6]) { g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = .045; g.beginPath(); g.moveTo(-2.5, y + .15); g.quadraticCurveTo(0, y - .15, 2.5, y + .15); g.stroke(); } if (!o.back) { g.strokeStyle = 'rgba(0,0,0,.4)'; g.beginPath(); g.moveTo(0, 5.3); g.lineTo(0, 2.7); g.stroke(); } for (const s of [-1, 1]) for (const y of [4.9, 3.3]) btn(g, s * 1.15, y, .05, '#e9d9a8'); },
  tux: (g, o) => { if (o.back) return; poly(g, [[-.85, 5.9], [.85, 5.9], [.12, 2.2], [-.12, 2.2]], '#fbfbf8'); for (const x of [-.2, -.1, .1, .2]) { g.strokeStyle = 'rgba(0,0,0,.12)'; g.lineWidth = .02; g.beginPath(); g.moveTo(x, 5.6); g.lineTo(x, 3.1); g.stroke(); } for (let y = 4.9; y > 2.6; y -= .55) btn(g, 0, y, .05, '#22202a'); },
  chef: (g, o) => { if (o.back) return; seam(g, [[-.75, 5.4], [-.65, 0]], { dark: o.dark }); for (let y = 4.6; y > 1; y -= .8) { btn(g, -.45, y, .1, o.accent); btn(g, .45, y, .1, o.accent); } },
  soldier: (g, o) => { if (o.back) return; for (let y = 4.9; y > 2; y -= .5) { g.strokeStyle = '#f2c14e'; g.lineWidth = .08; g.beginPath(); g.moveTo(-.9 + (4.9 - y) * .1, y + .1); g.quadraticCurveTo(0, y - .15, .9 - (4.9 - y) * .1, y + .1); g.stroke(); for (const s of [-1, 0, 1]) btn(g, s * (.9 - (4.9 - y) * .1), y + (s ? .1 : -.02), .075, '#f2c14e'); } },
  reflect: (g, o) => { for (const y of [3.2, 1.3]) { g.fillStyle = '#ffe24a'; g.fillRect(-8, y - .2, 16, .5); g.fillStyle = '#e6e9ee'; g.fillRect(-8, y - .06, 16, .22); } for (const y of [-5.6]) { g.fillStyle = '#ffe24a'; g.fillRect(-8, y - .2, 16, .5); g.fillStyle = '#e6e9ee'; g.fillRect(-8, y - .06, 16, .22); } },
  kimono: (g, o) => { if (o.back) return; poly(g, [[-.95, 5.9], [-.6, 5.9], [.62, 2.4], [.3, 2.2]], o.accent); poly(g, [[.95, 5.9], [.6, 5.9], [-.15, 3.7], [.05, 3.15]], o.accent); g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = .03; g.beginPath(); g.moveTo(-.95, 5.9); g.lineTo(.3, 2.2); g.stroke(); },
  number: (g, o) => { g.save(); g.scale(1, -1); g.fillStyle = o.accent; g.textAlign = 'center'; g.font = `900 ${o.back ? 1.9 : 1.1}px Impact, "Arial Narrow", sans-serif`; g.fillText(o.num || '7', 0, o.back ? -2.6 : -3.1); g.restore(); },
  letter: (g, o) => { if (o.back) return; g.save(); g.scale(1, -1); g.textAlign = 'center'; g.font = '900 1.05px Rockwell, Georgia, serif'; g.lineWidth = .1; g.strokeStyle = '#fff'; g.strokeText(o.num || 'S', .85, -3.35); g.fillStyle = o.accent; g.fillText(o.num || 'S', .85, -3.35); g.restore(); },
};
const LANDc = -.9;

/** Paints one side of a design. win: {cx, cy, size, y:[top,bottom], neck} */
export function paintSide(canvas, design, cut, win, back, { strokesOnly = false, skipArt = false } = {}) {
  const S = canvas.width, g = canvas.getContext('2d', { willReadFrequently: design.pattern?.type === 'tiedye' }), px = S / win.size, color = design.color;
  g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.fillStyle = color; g.fillRect(0, 0, S, S);
  for (const p of [cut.pattern2, design.pattern].filter(Boolean)) { g.save(); paintPattern(g, win, S, p, color, back); g.restore(); }
  const toDm = () => g.setTransform(px, 0, 0, -px, S / 2 - win.cx * px, S / 2 + win.cy * px);
  const L = lum(color), o = { back, color, accent: design.color2 || '#ffffff', dark: L < .2 ? 'rgba(0,0,0,.6)' : 'rgba(0,0,0,.28)', stitch: cut.stitch ? (cut.stitch === true ? (L < .35 ? 'rgba(255,255,255,.34)' : 'rgba(0,0,0,.28)') : cut.stitch) : null, top: win.y[0], bot: win.y[1], neck: win.neck, metal: cut.metal, emblem: cut.emblem || design.emblem, num: design.num, lapel: cut.satinLapel ? shade(color, .16) : null };
  for (const d of cut.details || []) { g.save(); toDm(); DETAILS[d]?.(g, o); g.restore(); }
  if (!skipArt) for (const a of design.art || []) if (!!a.back === back) { g.save(); toDm(); drawArt(g, a, color, px); g.restore(); }
}
function patch(g, a, px) {
  const n = Math.ceil(a.s * px * 2.7), c = document.createElement('canvas'); if (n < 4) return; c.width = c.height = n; const q = c.getContext('2d'), k = a.s * px;
  q.translate(n / 2, n / 2); q.scale(k, k); drawSticker(q, a.k, a.c); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#fffdf8'; q.fillRect(0, 0, n, n);
  const r = Math.min(.055, .1 * a.s) / a.s, h = n / 2 / k; g.save(); g.shadowColor = 'rgba(0,0,0,.4)'; g.shadowBlur = .05 * px; g.shadowOffsetY = .02 * px;
  for (let i = 0; i < 20; i++) { g.drawImage(c, -h + Math.cos(i / 20 * TAU) * r, -h + Math.sin(i / 20 * TAU) * r, 2 * h, 2 * h); g.shadowColor = 'transparent'; } g.restore();
}
/** Embroidery: fine threads laid across a drawn line. */
function satin(g, p, w, c) {
  const L = lum(c), d = L > .5 ? 'rgba(0,0,0,.17)' : 'rgba(255,255,255,.2)', e = L > .5 ? 'rgba(255,255,255,.45)' : 'rgba(0,0,0,.3)'; let left = 0; g.lineCap = 'butt'; g.lineWidth = .014;
  for (const [col, off] of [[d, 0], [e, .02]]) { g.strokeStyle = col; g.beginPath(); left = off; for (let i = 1; i < p.length; i++) { const [x0, y0] = p[i - 1], [x1, y1] = p[i], l = Math.hypot(x1 - x0, y1 - y0); if (!l) continue; const ux = (x1 - x0) / l, uy = (y1 - y0) / l; for (; left < l; left += .04) { const x = x0 + ux * left, y = y0 + uy * left, h = w * .46; g.moveTo(x - uy * h - ux * h * .35, y + ux * h - uy * h * .35); g.lineTo(x + uy * h + ux * h * .35, y - ux * h + uy * h * .35); } left -= l; } g.stroke(); }
}
/** Draws one piece of art. g is in decimetres with y up. */
export function drawArt(g, a, color, px) {
  if (a.t === 'stroke') {
    g.strokeStyle = a.erase ? color : a.c; g.fillStyle = g.strokeStyle; g.lineWidth = a.w; g.lineCap = g.lineJoin = 'round'; g.globalAlpha = a.a ?? 1;
    const p = a.p; g.beginPath();
    if (p.length === 1) { g.arc(p[0][0], p[0][1], a.w / 2, 0, TAU); g.fill(); return; }
    g.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length - 1; i++) g.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2); g.lineTo(...p[p.length - 1]);
    if (a.glow) { g.shadowColor = a.c; g.shadowBlur = a.w * px * 1.3; }
    if (a.fill) { g.closePath(); g.fill(); } else g.stroke();
    if (a.stitched) { g.shadowBlur = 0; g.globalAlpha = 1; if (a.fill || a.w < .05) { g.strokeStyle = a.fill ? shade(a.c, -.28) : a.c; g.lineWidth = a.fill ? .045 : a.w; g.setLineDash(a.fill ? [.09, .05] : []); g.stroke(); } else satin(g, p, a.w, a.c); }
    return;
  }
  g.translate(a.x, a.y); g.rotate(-(a.r || 0)); g.scale(a.s * (a.flip ? -1 : 1), -a.s);
  if (a.stitched && a.t === 'sticker') patch(g, a, px); // a sewn-on patch: raised border and a soft shadow
  else if (a.stitched) { g.shadowColor = 'rgba(0,0,0,.35)'; g.shadowBlur = .03 * px; g.shadowOffsetY = .015 * px; }
  if (a.t === 'text') { g.fillStyle = a.c; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${FONTS[a.font]?.css || FONTS.block.css}`; const L = a.text.split('\n'); L.forEach((l, i) => g.fillText(l, 0, (i - (L.length - 1) / 2) * 1.05)); }
  else drawSticker(g, a.k, a.c);
}
export const FONTS = {
  block: { name: 'Block', css: '900 1px "Archivo Black", Impact, sans-serif' },
  round: { name: 'Round', css: '700 1px Fredoka, "Arial Rounded MT Bold", sans-serif' },
  script: { name: 'Script', css: '700 1.1px Pacifico, "Brush Script MT", cursive' },
  hand: { name: 'Marker', css: '400 1px "Permanent Marker", "Comic Sans MS", cursive' },
  serif: { name: 'Classic', css: '700 1px Georgia, serif' },
};
