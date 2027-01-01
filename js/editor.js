// The sewing table: pick a garment, draw on its front and back, then have it finished neatly.
import { CUTS, STUDIO, resolve } from './cuts.js';
import { ITEMS } from './catalog.js';
import { PATTERNS, FONTS, paintSide, drawArt, blend } from './textures.js';
import { STICKERS, stickerThumb } from './stickers.js';
import { FABRICS } from './stage.js';
import { STRIDE } from './garments.js';
import { sprite } from './thumbs.js';
import { icon, hedgehog } from './art.js';
import { h, swatches, slider, toast, ask } from './app.js';

const S = 1000, CLOTH = ['cotton', 'denim', 'knit', 'silk', 'leather', 'velvet', 'wool', 'sequin', 'metal', 'fur', 'latex', 'sheer'];
const KINDS = { Tops: 'tee', Jackets: 'denimjacket', Pants: 'jeans', Skirts: 'circle', Dresses: 'sundress', 'One-pieces': 'overalls', Underwear: 'boxers', 'Socks & boots': 'hightops' };
const sample = cut => { const i = ITEMS.find(i => i.cut === cut); return i ? sprite(i.id) : {}; };
const cv = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; };

/** Silhouette of a garment laid flat, as a white shape on a transparent canvas. */
function silhouette(meshes, win, back) {
  const c = cv(), g = c.getContext('2d'), k = S / win.size; g.fillStyle = g.strokeStyle = '#fff'; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath();
  for (const { v, tri } of meshes) for (let i = 0; i < tri.length; i += 3) {
    const q = [tri[i] * STRIDE, tri[i + 1] * STRIDE, tri[i + 2] * STRIDE], side = v[q[0] + 8] + v[q[1] + 8] + v[q[2] + 8]; if (back ? side > .01 : side < -.01) continue; if (q.every(o => v[o + 9] < 0)) continue;
    const p = q.map(o => [S / 2 + ((back ? -v[o + 6] : v[o + 6]) - win.cx) * k, S / 2 - (v[o + 7] - win.cy) * k]); g.moveTo(...p[0]); g.lineTo(...p[1]); g.lineTo(...p[2]); g.closePath();
  }
  g.fill('nonzero'); g.stroke(); return soften(soften(c, 9), 5);
}
/** Rounds off small notches in an outline: blur, then keep the half that is more inside than out. */
function soften(c, r) {
  const o = cv(), g = o.getContext('2d', { willReadFrequently: true }), t = cv(), q = t.getContext('2d'); q.drawImage(c, 0, 0);
  for (let i = 0; i < 2; i++) { g.clearRect(0, 0, S, S); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 / 24; for (let k = 0; k < 24; k++) { const a = k * 2.4, d = r * Math.sqrt((k + .5) / 24); g.drawImage(t, Math.cos(a) * d, Math.sin(a) * d); } g.globalAlpha = 1; q.clearRect(0, 0, S, S); q.drawImage(o, 0, 0); }
  const m = g.getImageData(0, 0, S, S), d = m.data; for (let i = 0; i < d.length; i += 4) { d[i] = d[i + 1] = d[i + 2] = 255; d[i + 3] = Math.max(0, Math.min(255, (d[i + 3] - 118) * 14)); } g.globalCompositeOperation = 'source-over'; g.putImageData(m, 0, 0); return o;
}
const dist = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / (x * x + y * y || 1))); return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t); };
const thin = (p, e) => { if (p.length < 3) return p; let m = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const d = dist(p[i], p[0], p[p.length - 1]); if (d > m) { m = d; k = i; } } return m < e ? [p[0], p[p.length - 1]] : [...thin(p.slice(0, k + 1), e).slice(0, -1), ...thin(p.slice(k), e)]; };
const round = (p, closed) => { for (let n = 0; n < 3; n++) { const o = closed ? [] : [p[0]]; for (let i = 0; i < p.length - (closed ? 0 : 1); i++) { const a = p[i], b = p[(i + 1) % p.length]; o.push([a[0] * .75 + b[0] * .25, a[1] * .75 + b[1] * .25], [a[0] * .25 + b[0] * .75, a[1] * .25 + b[1] * .75]); } if (!closed) o.push(p[p.length - 1]); p = o; } return p; };
/** Tidies a design without changing what was drawn: steadier lines, embroidery and patch edges, things nearly centred or nearly straight made so. */
export function finish(d) {
  const o = structuredClone(d); delete o.raw;
  o.art = (o.art || []).map(a => {
    if (a.t === 'stroke') {
      if (a.erase) return { ...a }; const p = a.p; if (p.length < 3) return { ...a, stitched: true };
      const [s, e] = [p[0], p[p.length - 1]], len = p.reduce((l, q, i) => i ? l + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0), shut = a.fill || Math.hypot(s[0] - e[0], s[1] - e[1]) < Math.min(.35, len * .12);
      let q; if (shut) { let far = 0, k = 0; p.forEach((v, i) => { const t = Math.hypot(v[0] - s[0], v[1] - s[1]); if (t > far) { far = t; k = i; } }); q = [...thin(p.slice(0, k + 1), .035).slice(0, -1), ...thin(p.slice(k), .035)]; if (q.length > 3) q.pop(); q = round(q, true); q.push(q[0]); } else q = round(thin(p, .035), false);
      return { ...a, p: q.map(v => [+v[0].toFixed(3), +v[1].toFixed(3)]), stitched: true };
    }
    const r = a.r || 0, q = Math.round(r / (Math.PI / 4)) * Math.PI / 4; return { ...a, x: Math.abs(a.x) < .14 ? 0 : a.x, r: Math.abs(r - q) < .1 ? q : r, stitched: true };
  });
  return o;
}

export class Studio {
  constructor(root, ctx) { this.root = root; this.ctx = ctx; this.brush = { c: '#f0442c', w: .12, mode: 'pen', glow: false, twin: false }; this.stick = { k: null, c: null, group: null }; this.word = { text: '', font: 'block', c: '#1b1a1f' }; this.tab = 'colour'; this.patC = '#fafaf7'; }
  open(design) { this.ctx.enter(); if (design) { this.was = design; const d = structuredClone(design.draft || design); delete d.draft; delete d.thumb; d.id = design.id; d.name = design.name; d.raw = true; this.begin(d); } else { this.was = null; this.ctx.show([]); this.pickKind(); } }
  bar(title, back, ...more) { return h('header', { class: 'bar' }, h('button', { class: 'round', 'aria-label': 'Back', onclick: back, html: icon.back }), h('h1', { tabindex: -1 }, title), ...more); }
  screen(cls, ...k) { this.root.className = cls; this.ctx.stageClass?.(cls); this.root.replaceChildren(...k); document.querySelector('#app').dataset.step = cls; this.root.querySelector('h1')?.focus({ preventScroll: true }); }

  pickKind() { this.screen('pick', this.bar('What are you making?', () => this.ctx.leave()), h('div', { class: 'kinds' }, Object.keys(STUDIO).map(k => h('button', { class: 'item big', onclick: () => this.pickType(k) }, h('i', { style: sample(KINDS[k]) }), h('span', {}, k))))); }
  pickType(kind) { this.screen('pick', this.bar(`What type of ${kind.toLowerCase()}?`, () => this.pickKind()), h('div', { class: 'kinds types' }, STUDIO[kind].map(([cut, name]) => h('button', { class: 'item big', onclick: () => this.begin({ id: 'my-' + Date.now().toString(36) + (Math.random() * 1296 | 0).toString(36), name: '', cut, kindName: name, color: '#fafaf7', color2: '#2f6fd0', art: [], raw: true }) }, h('i', { style: sample(cut) }), h('span', {}, name))))); }

  begin(d) {
    this.d = d; d.art ||= []; this.hist = [JSON.stringify(d)]; this.at = 0; this.back = false; this.sel = null; this.hold = null; this.ctx.show([d]); this.ctx.build(); this.ctx.turn(-.25); this.remeasure(); this.layout();
  }
  remeasure() { const l = this.ctx.part(this.d); this.win = l.win; const main = [l.mesh, l.skirt].filter(Boolean); if (l.skirt && resolve(this.d).skirt?.more?.length && !l.mesh) { /* the top layer is enough for the outline */ } this.mask = [silhouette(main, l.win, false), silhouette(main, l.win, true)]; this.base = null; }
  get cut() { return resolve(this.d); }

  layout() {
    const c = this.canvas = h('canvas', { id: 'flat', width: S, height: S, tabindex: 0, 'aria-label': 'Your design laid flat. Draw here.' });
    c.onpointerdown = e => this.down(e); c.onpointermove = e => this.move(e); c.onpointerup = e => this.up(e); c.onpointercancel = e => this.up(e);
    c.onkeydown = e => { const a = this.d.art[this.sel]; if (!a) return; const s = .08, K = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (K) { a.x += K[0]; a.y += K[1]; } else if (e.key === 'Delete' || e.key === 'Backspace') { this.remove(); } else if (e.key === 'Escape') { this.sel = null; e.stopPropagation(); this.draw(); return; } else return; e.preventDefault(); this.commit(); };
    const tabs = [['colour', 'fill', 'Colour'], ['pattern', 'pattern', 'Pattern'], ['draw', 'pen', 'Draw'], ['sticker', 'star', 'Stickers'], ['words', 'text', 'Words']];
    this.tabs = h('div', { class: 'tooltabs', role: 'group', 'aria-label': 'Tools' }, tabs.map(([k, i, n]) => h('button', { class: 'tool', 'aria-pressed': k === this.tab, onclick: () => { this.tab = k; for (const b of this.tabs.children) b.setAttribute('aria-pressed', b.dataset.k === k); if (k === 'draw') this.sel = null; this.tool(); this.draw(); }, 'data-k': k }, h('span', { html: icon[i] }), h('b', {}, n))));
    this.opts = h('div', { class: 'opts' }); this.selBar = h('div', { class: 'selbar', hidden: true });
    this.sideB = h('div', { class: 'seg side', role: 'group', 'aria-label': 'Side' }, ['Front', 'Back'].map((n, i) => h('button', { 'aria-pressed': !!i === this.back, onclick: () => { this.back = !!i; this.sel = null; for (const [j, b] of [...this.sideB.children].entries()) b.setAttribute('aria-pressed', j === i); this.base = null; this.ctx.turn(i ? Math.PI - .25 : -.25); this.draw(); } }, n)));
    this.undoB = h('button', { class: 'round', 'aria-label': 'Undo', onclick: () => this.step(-1), html: icon.undo }); this.redoB = h('button', { class: 'round', 'aria-label': 'Redo', onclick: () => this.step(1), html: icon.redo });
    const wipe = h('button', { class: 'round', 'aria-label': 'Start over', onclick: () => ask('Wipe everything off this design?', 'Wipe it', () => { Object.assign(this.d, { art: [], pattern: undefined, color: '#fafaf7' }); this.sel = null; this.commit(true); this.tool(); }), html: icon.trash });
    this.screen('design', this.bar(this.was ? `Changing ${this.was.name}` : (this.d.kindName || 'Your design'), () => this.hist.length > 1 ? ask('Leave without saving this design?', 'Leave', () => this.ctx.leave()) : this.was ? this.ctx.leave('wardrobe') : this.pickKind(), h('button', { class: 'btn main', id: 'done', onclick: () => this.done() }, 'I’m done')),
      h('div', { class: 'tablemat' }, h('div', { class: 'flatbox' }, c), h('div', { class: 'matbar' }, this.sideB, this.undoB, this.redoB, wipe), this.selBar), h('div', { class: 'tools' }, this.tabs, this.opts));
    this.tool(); this.draw(); this.hint();
    // on small screens the live preview floats over an empty corner of the table: low beside tops, high beside skirts and trousers
    const box = this.root.querySelector('.flatbox'), v = document.querySelector('#view'), low = this.low = this.cut.top && !this.cut.skirt && !this.cut.legs; this.ro?.disconnect(); this.ro = new ResizeObserver(() => { const r = box.getBoundingClientRect(), m = r.bottom - v.offsetHeight - 4; v.style.setProperty('--peek', (low ? m : r.top + 6) + 'px'); }); this.ro.observe(box);
  }
  hint() { this.undoB.disabled = this.at < 1; this.redoB.disabled = this.at >= this.hist.length - 1; }

  // ---------- history
  commit(rebuild) { this.hist.length = this.at + 1; this.hist.push(JSON.stringify(this.d)); if (this.hist.length > 80) this.hist.shift(); this.at = this.hist.length - 1; this.sync(rebuild); }
  later(rebuild) { this.sync(rebuild); clearTimeout(this.t); this.t = setTimeout(() => this.commit(false), 350); }
  sync(rebuild) { this.base = null; this.draw(); this.hint(); this.re ||= rebuild; if (!this.q) this.q = requestAnimationFrame(() => { this.q = 0; const r = this.re; this.re = false; if (!this.d?.raw) return; if (r || !this.ctx.repaint(this.d)) this.ctx.show([this.d]); }); }
  step(n) { const t = this.hist[this.at + n]; if (!t) return; clearTimeout(this.t); this.at += n; this.d = JSON.parse(t); this.sel = null; this.sync(true); this.tool(); }

  // ---------- drawing surface
  toDm(e) { const r = this.canvas.getBoundingClientRect(), w = this.win; return [((e.clientX - r.left) / r.width - .5) * w.size + w.cx, w.cy - ((e.clientY - r.top) / r.height - .5) * w.size]; }
  paint(g) { const k = S / this.win.size; g.setTransform(k, 0, 0, -k, S / 2 - this.win.cx * k, S / 2 + this.win.cy * k); return k; }
  draw() {
    if (!this.canvas || this.fr) return; this.fr = requestAnimationFrame(() => { this.fr = 0; this.render(); });
  }
  render() {
    const g = this.canvas.getContext('2d'), i = +this.back; if (!this.base) { this.base = this.baseC ||= cv(); paintSide(this.base, this.d, this.cut, this.win, this.back); }
    const t = this.tmp ||= cv(), q = t.getContext('2d'); q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'source-over'; q.drawImage(this.base, 0, 0);
    if (this.live) for (const a of this.live) { q.save(); const k = this.paint(q); drawArt(q, a, this.d.color, k); q.restore(); }
    q.globalCompositeOperation = 'destination-in'; q.drawImage(this.mask[i], 0, 0);
    if (this.dark !== this.mask[i]) { this.dark = this.mask[i]; const d = this.edge ||= cv(), e = d.getContext('2d'); e.clearRect(0, 0, S, S); e.globalCompositeOperation = 'source-over'; for (let a = 0; a < 16; a++) e.drawImage(this.mask[i], Math.cos(a / 16 * 6.283) * 4, Math.sin(a / 16 * 6.283) * 4); e.globalCompositeOperation = 'source-in'; e.fillStyle = '#2a1a3a'; e.fillRect(0, 0, S, S); }
    g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, S, S); g.save(); g.shadowColor = 'rgba(42,26,58,.35)'; g.shadowBlur = 22; g.shadowOffsetY = 10; g.drawImage(this.edge, 0, 0); g.restore(); g.drawImage(t, 0, 0);
    const a = this.d.art[this.sel]; this.selBar.hidden = !a; document.querySelector('#view').classList.toggle('lift', !!a && !!this.low); if (a) { const [w, hh] = this.half(a), k = this.paint(g); g.translate(a.x, a.y); g.rotate(-(a.r || 0)); g.strokeStyle = '#2f7fd6'; g.lineWidth = 3 / k; g.setLineDash([12 / k, 8 / k]); g.strokeRect(-w, -hh, 2 * w, 2 * hh); g.setLineDash([]); g.fillStyle = '#fff'; g.beginPath(); g.arc(w, -hh, 15 / k, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#2f7fd6'; g.beginPath(); g.arc(w, -hh, 7 / k, 0, 7); g.fill(); }
  }
  half(a) { if (a.t !== 'text') return [a.s * 1.05, a.s * 1.05]; const g = (this.meas ||= document.createElement('canvas').getContext('2d')); g.font = FONTS[a.font].css.replace(/([\d.]+)px/, (_, n) => n * 100 + 'px'); const L = a.text.split('\n'); return [Math.max(...L.map(l => g.measureText(l).width)) / 200 * a.s + .05, L.length * .55 * a.s + .04]; }
  local(a, p) { const r = a.r || 0, x = p[0] - a.x, y = p[1] - a.y; return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)]; }
  hit(p) { const px = this.win.size / this.canvas.clientWidth, a = this.d.art[this.sel]; if (a) { const q = this.local(a, p), [w, hh] = this.half(a); if (Math.hypot(q[0] - w, q[1] + hh) < 22 * px) return [this.sel, 'grip']; } for (let i = this.d.art.length - 1; i >= 0; i--) { const b = this.d.art[i]; if (b.t === 'stroke' || !!b.back !== this.back) continue; const q = this.local(b, p), [w, hh] = this.half(b), m = 8 * px; if (Math.abs(q[0]) < w + m && Math.abs(q[1]) < hh + m) return [i, 'body']; } return null; }
  down(e) {
    if (this.hold) return; e.preventDefault(); this.canvas.focus({ preventScroll: true }); this.canvas.setPointerCapture(e.pointerId); const p = this.toDm(e);
    if (this.tab === 'draw') { const b = this.brush, s = { t: 'stroke', p: [p], c: b.c, w: b.w, ...(b.mode === 'erase' && { erase: true }), ...(b.mode === 'fill' && { fill: true, w: .03 }), ...(b.mode === 'glow' && { glow: true }), ...(this.back && { back: true }) }; this.live = b.twin ? [s, { ...s, p: [[-p[0], p[1]]] }] : [s]; this.hold = { id: e.pointerId, kind: 'stroke' }; this.draw(); return; }
    const t = this.hit(p); if (t) { this.sel = t[0]; const a = this.d.art[t[0]]; this.hold = { id: e.pointerId, kind: t[1], p, a0: { ...a } }; if (t[1] === 'grip') { this.hold.d0 = Math.hypot(p[0] - a.x, p[1] - a.y); this.hold.r0 = Math.atan2(p[1] - a.y, p[0] - a.x); } this.selTool(); this.draw(); return; }
    if (this.tab === 'sticker' && this.stick.k) { this.place({ t: 'sticker', k: this.stick.k, c: this.stick.c || undefined, x: p[0], y: p[1], s: .5, r: 0 }); return; }
    if (this.sel != null) { this.sel = null; this.draw(); }
  }
  move(e) {
    const H = this.hold; if (!H || H.id !== e.pointerId) return; 
    if (H.kind === 'stroke') { for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { const p = this.toDm(q).map(v => +v.toFixed(3)), l = this.live[0].p, o = l[l.length - 1]; if (Math.hypot(p[0] - o[0], p[1] - o[1]) < .015) continue; l.push(p); this.live[1]?.p.push([-p[0], p[1]]); } this.draw(); return; }
    const p = this.toDm(e), a = this.d.art[this.sel]; if (!a) return; H.moved = true;
    if (H.kind === 'body') { a.x = H.a0.x + p[0] - H.p[0]; a.y = H.a0.y + p[1] - H.p[1]; if (Math.abs(a.x) < .05) a.x = 0; } else { a.s = Math.max(.1, Math.min(4, H.a0.s * Math.hypot(p[0] - a.x, p[1] - a.y) / H.d0)); a.r = (H.a0.r || 0) - (Math.atan2(p[1] - a.y, p[0] - a.x) - H.r0); }
    this.base = null; this.draw();
  }
  up(e) { const H = this.hold; if (!H || H.id !== e.pointerId) return; this.hold = null; if (H.kind === 'stroke') { this.d.art.push(...this.live); this.live = null; this.commit(); } else if (H.moved) this.commit(); }
  place(a) { if (this.back) a.back = true; this.d.art.push(a); this.sel = this.d.art.length - 1; this.selTool(); this.commit(); }
  remove() { this.d.art.splice(this.sel, 1); this.sel = null; this.commit(); }
  selTool() {
    const a = () => this.d.art[this.sel], b = (ic, label, fn) => h('button', { class: 'round', 'aria-label': label, title: label, onclick: () => { fn(a()); this.commit(); }, html: icon[ic] }), t = (x, label, fn) => h('button', { class: 'round txt', 'aria-label': label, title: label, onclick: () => { fn(a()); this.commit(); } }, x);
    this.selBar.replaceChildren(t('−', 'Smaller', a => a.s = Math.max(.1, a.s / 1.15)), t('+', 'Bigger', a => a.s = Math.min(4, a.s * 1.15)), t('↺', 'Turn left', a => a.r = (a.r || 0) - Math.PI / 12), t('↻', 'Turn right', a => a.r = (a.r || 0) + Math.PI / 12), ...(a().t === 'sticker' ? [b('flip', 'Flip', a => a.flip = !a.flip)] : []), h('button', { class: 'round', 'aria-label': 'Make a copy', title: 'Make a copy', onclick: () => { const c = structuredClone(a()); c.x += .3; c.y -= .3; this.place(c); }, html: icon.plus }), h('button', { class: 'round', 'aria-label': 'Delete', title: 'Delete', onclick: () => this.remove(), html: icon.trash }));
  }

  // ---------- tool options
  tool() {
    const d = this.d, o = this.opts, f = (t, ...k) => h('section', { class: 'group' }, h('h2', {}, t), ...k), press = (g, b) => { for (const x of g.children) x.setAttribute('aria-pressed', x === b); };
    if (this.tab === 'colour') {
      const g = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Fabric' }, CLOTH.map(k => h('button', { class: 'chip', 'aria-pressed': (d.fabric || this.cut.fabric || 'cotton') === k, onclick: e => { this.d.fabric = k; press(g, e.target); this.commit(true); } }, FABRICS[k].name)));
      o.replaceChildren(f('Whole thing', swatches(d.color, c => { this.d.color = c; this.later(true); })), f('Trims and details', swatches(d.color2, c => { this.d.color2 = c; this.later(true); })), f('Fabric', g));
    }
    if (this.tab === 'pattern') {
      const none = h('button', { class: 'pat', 'aria-pressed': !d.pattern, 'aria-label': 'No pattern', title: 'No pattern', onclick: () => { this.d.pattern = undefined; press(g, none); this.commit(); } }, h('span', {}, 'None')), g = h('div', { class: 'pats' }, none);
      for (const [k, p] of Object.entries(PATTERNS)) { const c = document.createElement('canvas'); c.width = c.height = 72; const b = h('button', { class: 'pat', 'aria-pressed': d.pattern?.type === k, 'aria-label': p.name, title: p.name, onclick: () => { this.d.pattern = { type: k, color: this.patC, scale: this.d.pattern?.scale || 1, tint: k.startsWith('s:') ? false : undefined }; press(g, b); this.commit(); } }, c); g.append(b); paintSide(c, { color: '#f3d9df', pattern: { type: k, color: '#d3303f', scale: 1, tint: k.startsWith('s:') ? false : undefined } }, {}, { cx: 0, cy: 0, size: 2, y: [1, -1] }, false); }
      const need = fn => v => { if (!this.d.pattern) return toast('Pick a pattern first.'); fn(v); this.later(); };
      o.replaceChildren(f('Pattern', g), f('Pattern colour', swatches(d.pattern?.color || this.patC, c => { this.patC = c; need(v => this.d.pattern = { ...this.d.pattern, color: v, tint: this.d.pattern.type.startsWith('s:') || undefined })(c); })), f('Size', slider('Small to big', d.pattern?.scale || 1, need(v => this.d.pattern = { ...this.d.pattern, scale: v }), { min: .35, max: 3, step: .05 })));
    }
    if (this.tab === 'draw') {
      const b = this.brush, g = h('div', { class: 'seg', role: 'group', 'aria-label': 'Brush' }, [['pen', 'Pen'], ['fill', 'Shape'], ['glow', 'Glow'], ['erase', 'Eraser']].map(([k, n]) => h('button', { 'aria-pressed': b.mode === k, onclick: e => { b.mode = k; press(g, e.target); note.hidden = k !== 'fill'; } }, n))), note = h('p', { class: 'hint', hidden: b.mode !== 'fill' }, 'Draw an outline and it fills itself in.');
      const z = h('div', { class: 'sizes', role: 'group', 'aria-label': 'Thickness' }, [[.05, 'Thin'], [.12, 'Medium'], [.24, 'Thick'], [.45, 'Very thick'], [.9, 'Huge']].map(([w, n], i) => h('button', { 'aria-pressed': b.w === w, 'aria-label': n, title: n, onclick: e => { b.w = w; press(z, e.currentTarget); } }, h('i', { style: { width: 6 + i * 6 + 'px', height: 6 + i * 6 + 'px' } }))));
      const tw = h('button', { class: 'btn small toggle', 'aria-pressed': b.twin, onclick: () => { b.twin = !b.twin; tw.setAttribute('aria-pressed', b.twin); } }, h('span', { html: icon.mirror }), 'Draw both sides at once');
      o.replaceChildren(f('Brush', g, note), f('Thickness', z), f('Colour', swatches(b.c, c => b.c = c)), tw);
    }
    if (this.tab === 'sticker') {
      const s = this.stick, groups = [...new Set(Object.values(STICKERS).map(x => x.group))]; s.group ||= groups[0];
      const g = h('div', { class: 'pats stickers' }), fill = () => g.replaceChildren(...Object.entries(STICKERS).filter(([, x]) => x.group === s.group).map(([k]) => { const b = h('button', { class: 'pat', 'aria-label': k, title: k, 'aria-pressed': s.k === k, onclick: () => { s.k = k; s.c = null; press(g, b); this.place({ t: 'sticker', k, r: 0, ...this.spot(.6) }); } }, stickerThumb(k, 88)); return b; }));
      const t = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Sticker kinds' }, groups.map(n => h('button', { class: 'chip', 'aria-pressed': n === s.group, onclick: e => { s.group = n; press(t, e.target); fill(); } }, n))); fill();
      o.replaceChildren(f('Stickers', h('p', { class: 'hint' }, 'Tap a sticker to add it. Drag it where you like; pull the blue dot to resize and turn.'), t, g), f('Sticker colour', swatches(null, c => { const a = this.d.art[this.sel]; if (a?.t !== 'sticker') return toast('Tap a sticker on your design first.'); a.c = s.c = c; this.later(); })));
    }
    if (this.tab === 'words') {
      const w = this.word, sel = () => this.d.art[this.sel]?.t === 'text' ? this.d.art[this.sel] : null, apply = (k, v) => { w[k] = v; const a = sel(); if (a) { a[k] = v; this.later(); } };
      const i = h('textarea', { rows: 2, maxlength: 60, id: 'words', placeholder: 'Type something', 'aria-label': 'Words', oninput: () => { w.text = i.value; const a = sel(); if (a && i.value.trim()) { a.text = i.value; this.later(); } } }); i.value = sel()?.text || w.text;
      const g = h('div', { class: 'chips wrap', role: 'group', 'aria-label': 'Lettering' }, Object.entries(FONTS).map(([k, x]) => h('button', { class: 'chip', style: { font: x.css.replace(/[\d.]+px/, '18px') }, 'aria-pressed': w.font === k, onclick: e => { press(g, e.target); apply('font', k); } }, x.name)));
      o.replaceChildren(f('Words', i, h('button', { class: 'btn main small', onclick: () => { if (!i.value.trim()) { i.focus(); return toast('Type something first.'); } this.place({ t: 'text', text: i.value.trim(), font: w.font, c: w.c, r: 0, ...this.spot(Math.min(.6, 2.1 / Math.max(...i.value.trim().split('\n').map(l => l.length)))) }); } }, 'Add to my design')), f('Lettering', g), f('Colour', swatches(w.c, c => apply('c', c))));
    }
    o.scrollTop = 0;
  }
/** A good place for something new: in the middle of a solid stretch of cloth, not across an opening. */
  spot(size) {
    const c = this.cut, [top, bot] = this.win.y, n = this.d.art.filter(a => a.t !== 'stroke' && !!a.back === this.back).length % 4, k = S / this.win.size;
    const y = (c.top ? Math.min(3.9, top - 1.1) : c.skirt ? (top + bot) / 2 : c.legs ? top - (top - bot) * (c.legs.waist > 0 ? .2 : .4) : this.win.cy) - n * .25, row = this.mask[+this.back].getContext('2d', { willReadFrequently: true }).getImageData(0, Math.max(0, Math.min(S - 1, Math.round(S / 2 - (y - this.win.cy) * k))), S, 1).data;
    const on = x => row[Math.round(S / 2 + x * k) * 4 + 3] > 128; let a = 0; if (c.legs && !c.top) a = .2; else if (on(-.3) && on(-.1) && on(0) && on(.1) && on(.3)) return { x: 0, y, s: size };
    while (a < this.win.size / 2 && !on(a)) a += .03; let b = a; while (b < this.win.size / 2 && on(b)) b += .03; return b - a < .1 ? { x: 0, y, s: size } : { x: (a + b) / 2, y, s: Math.min(size, (b - a) * .42) };
  }

  // ---------- finishing
  done() {
    clearTimeout(this.t); const mine = structuredClone(this.d), neat = finish(mine); mine.raw = true; let keep = 'neat'; this.sel = null;
    const show = k => { keep = k; for (const b of seg.children) b.setAttribute('aria-pressed', b.dataset.k === k); this.ctx.show([k === 'neat' ? neat : mine]); }, plain = { ...mine }; delete plain.raw;
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Version' }, [['raw', 'As I made it'], ['neat', 'Finished by Pins']].map(([k, n]) => h('button', { 'data-k': k, 'aria-pressed': k === keep, onclick: () => show(k) }, n)));
    const name = h('input', { type: 'text', id: 'name', maxlength: 40, value: mine.name || '', placeholder: `My ${(mine.kindName || 'design').toLowerCase()}`, 'aria-label': 'Name' });
    const store = async put => {
      for (const b of this.root.querySelectorAll('.btn')) b.disabled = true; const d = keep === 'neat' ? neat : plain; d.name = name.value.trim() || `My ${(mine.kindName || 'design').toLowerCase()}`; const draft = structuredClone(mine); delete draft.raw; delete draft.draft; d.draft = draft; d.thumb = await this.ctx.thumbURL(d);
      this.ctx.save(d, put); this.ctx.leave(put ? 'home' : 'wardrobe'); toast(`${d.name} is hanging in your wardrobe.`);
    };
    this.screen('finish', this.bar('All sewn up', () => { this.ctx.show([this.d]); this.ctx.turn(-.25); this.layout(); }), h('div', { class: 'form' }, h('div', { class: 'says' }, h('span', { html: hedgehog() }), h('p', { class: 'lead' }, 'I steadied your lines, stitched everything down and hemmed the edges. It’s still your design.')), seg, h('label', { class: 'named' }, h('span', {}, 'Give it a name'), name), h('div', { class: 'stack' }, h('button', { class: 'btn main', onclick: () => store(true) }, 'Save and wear it'), h('button', { class: 'btn', onclick: () => store(false) }, 'Save to wardrobe'))));
    show('neat'); this.ctx.turn(-.25); 
  }
}
